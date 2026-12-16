"""Verify research dossiers (update plan B6): gate 1 mechanical, gate 2 review queue.

    /opt/anaconda3/envs/geospatial/bin/python research/verify.py --all
    /opt/anaconda3/envs/geospatial/bin/python research/verify.py --ids 1500384,1472622 [--force] [--refetch-failed]

Reads   data/<site>/research/raw/<id>.json (never changed), packets/<id>.json, index.json
Writes  data/<site>/research/verified/<id>.json   the dossier with failing claims removed, plus every claim's result
        data/<site>/research/pages/               fetch cache (<sha1>.json meta, .txt text, .body.gz the page as served)
        data/<site>/research/rejected.jsonl       every removed claim with its reason (rebuilt from verified/ each run)
        data/<site>/research/verify_queue.jsonl   gate 2: one line per kept claim still waiting for a judgment
Reads   data/<site>/research/verify_judgments.jsonl  gate 2 answers: {"key", "verdict", "note"}; verdict is one of
        supported | not_supported | wrong_building | privacy. Anything but "supported" removes the claim.

Gate 1 (mechanical), per claim (a claim is one sourced item: a name, a Num, a use-mix row, a sale, a renovation, a
history event, a conflict, a floor-plan link; identity and history may carry several sources, and a source that fails
is dropped, the claim only when none is left):
  - schema (one mechanical repair: unknown keys dropped, missing keys filled empty, then validated again);
  - blocked domain (the prompt's list plus costar, booking and parking portals, people-search sites);
  - our own fetch of src.url (generic client name, robots.txt honoured, one request per host every 2 s or the
    host's crawl-delay, HTML and PDF text) and the quote found in it (normalised tokens, >= 90% of the quote's
    tokens inside one window of the page);
  - every Num value written in its quote (digits; "1.5 million" style scales and number words up to ninety-nine count);
  - person screen: every run of capitalised words that reads as a person's name must be someone in people_named
    (all schema roles are allowed roles), or a short list of long-dead public figures. Strong hits remove the claim
    (in the summary or identity note: the sentence); weak hits go to the queue as "possible person".
Gate 2 (model verifier) is not run here: no model key is configured for this pipeline, so each kept claim goes to
verify_queue.jsonl with the facts, the claim and 600 characters of page text around the quote, for a Claude Code
review pass that writes verify_judgments.jsonl. Re-running verify.py applies the judgments.

Idempotent and resumable: an id is skipped when its verified file was made from the same raw file, by the same
verifier version, with the same judgments, unless --force.
"""

from __future__ import annotations

import argparse
import copy
import datetime as dt
import gzip
import hashlib
import json
import os
import re
import subprocess
import sys
import tempfile
import threading
import time
import unicodedata
import urllib.parse
import urllib.robotparser
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from bs4 import BeautifulSoup
from jsonschema import Draft202012Validator

VERSION = "verify-1"
SITE = os.environ.get("SITE", "center-city")
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
RES = ROOT / "data" / SITE / "research"
RAW, PACKETS, VERIFIED, PAGES = RES / "raw", RES / "packets", RES / "verified", RES / "pages"
REJECTED, QUEUE, JUDGMENTS = RES / "rejected.jsonl", RES / "verify_queue.jsonl", RES / "verify_judgments.jsonl"
SCHEMA = json.loads((HERE / "schema.json").read_text())
VALIDATOR = Draft202012Validator(SCHEMA)

USER_AGENT = "CLM-research-verifier/1.0 (building-history quote checker)"
HOST_GAP_S = 2.0
MAX_BYTES = 25_000_000
QUOTE_MIN = 0.90
CONTEXT_CHARS = 600
TODAY = dt.date.today()

# ------------------------------------------------------------------ blocked domains
# prompt.md's list, plus costar, booking / hotel-reservation and parking portals and people-search sites
BLOCKED = {
    "zillow.com", "redfin.com", "realtor.com", "trulia.com", "apartments.com", "rent.com", "zumper.com",
    "hotpads.com", "loopnet.com", "costar.com", "crexi.com", "propertyshark.com", "blockshopper.com",
    "apartmentlist.com", "homes.com", "streeteasy.com", "commercialcafe.com", "showcase.com", "cityfeet.com",
    "officespace.com", "42floors.com", "rentcafe.com", "apartmentguide.com",
    # booking and hotel-reservation portals
    "booking.com", "expedia.com", "hotels.com", "tripadvisor.com", "kayak.com", "priceline.com", "agoda.com",
    "trivago.com", "orbitz.com", "travelocity.com", "hotwire.com", "airbnb.com", "vrbo.com",
    # parking portals
    "spothero.com", "parkwhiz.com", "parkme.com", "bestparking.com", "parkopedia.com", "parkmobile.io",
    # people-search
    "whitepages.com", "spokeo.com", "beenverified.com", "truepeoplesearch.com", "fastpeoplesearch.com",
    "radaris.com", "intelius.com", "peoplefinders.com", "mylife.com", "instantcheckmate.com", "zabasearch.com",
    "truthfinder.com", "peekyou.com", "thatsthem.com", "clustrmaps.com", "nuwber.com", "familytreenow.com",
    # social media and forums
    "facebook.com", "instagram.com", "x.com", "twitter.com", "tiktok.com", "reddit.com", "linkedin.com",
    "quora.com", "pinterest.com", "nextdoor.com",
}


def blocked(url: str) -> str | None:
    host = (urllib.parse.urlsplit(url).hostname or "").lower().rstrip(".")
    for d in BLOCKED:
        if host == d or host.endswith("." + d):
            return d
    return None


# ------------------------------------------------------------------ text normalisation and quote matching
TOKEN = re.compile(r"[0-9a-zß-ɏ]+")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFKC", s).casefold()
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c))


def tokens(s: str) -> list[str]:
    return TOKEN.findall(norm(s))


class Page:
    """A fetched page's text, tokenised with each token's character offset (for the context window)."""

    def __init__(self, text: str):
        self.text = text
        self.toks: list[str] = []
        self.offs: list[int] = []
        n = norm(text)
        # norm() keeps length for nearly all text; fall back to proportional offsets when it does not
        scale = len(text) / max(1, len(n))
        for m in TOKEN.finditer(n):
            self.toks.append(m.group())
            self.offs.append(int(m.start() * scale) if len(n) != len(text) else m.start())
        self.pos: dict[str, list[int]] = defaultdict(list)
        for i, t in enumerate(self.toks):
            self.pos[t].append(i)
        self.joined = " " + " ".join(self.toks) + " "

    def match(self, quote: str) -> tuple[float, int | None]:
        """Share of the quote's tokens found inside the best window of the page, and that window's start token."""
        q = tokens(quote)
        if not q or not self.toks:
            return 0.0, None
        jq = " " + " ".join(q) + " "
        k = self.joined.find(jq)
        if k >= 0:
            return 1.0, self.joined.count(" ", 0, k)
        n = len(q)
        anchors = Counter()
        for j, t in enumerate(q):
            for i in self.pos.get(t, ())[:400]:
                anchors[i - j] += 1
        best, at = 0.0, None
        need = Counter(q)
        for a, _ in anchors.most_common(25):
            lo, hi = max(0, a - 3), min(len(self.toks), a + n + 3)
            have = Counter(self.toks[lo:hi])
            got = sum(min(c, have[t]) for t, c in need.items())
            if got / n > best:
                best, at = got / n, max(0, a)
        return best, at

    def context(self, start_tok: int | None, quote: str) -> str:
        if start_tok is None or not self.offs:
            return ""
        c0 = self.offs[min(start_tok, len(self.offs) - 1)]
        mid = c0 + len(quote) // 2
        a = max(0, mid - CONTEXT_CHARS // 2)
        return re.sub(r"\s+", " ", self.text[a:a + CONTEXT_CHARS]).strip()


# ------------------------------------------------------------------ numbers in quotes
WORDS = {w: i for i, w in enumerate(
    "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen "
    "seventeen eighteen nineteen".split())}
TENS = {w: 10 * i for i, w in enumerate("_ _ twenty thirty forty fifty sixty seventy eighty ninety".split()) if w != "_"}
SCALE = {"thousand": 1e3, "k": 1e3, "million": 1e6, "m": 1e6, "mm": 1e6, "mil": 1e6, "billion": 1e9, "bn": 1e9,
         "b": 1e9, "hundred": 1e2, "dozen": 12}
NUM = re.compile(r"(\d[\d,]*(?:\.\d+)?|\.\d+)\s*(thousand|million|billion|mil|bn|mm|k|m|b)?\b", re.I)


def numbers_in(quote: str) -> list[float]:
    out: list[float] = []
    q = quote.replace(" ", " ").replace(" ", " ")
    for m in NUM.finditer(q):
        raw = m.group(1).replace(",", "")
        try:
            v = float(raw)
        except ValueError:
            continue
        out.append(v)
        if m.group(2):
            out.append(v * SCALE[m.group(2).lower()])
    ws = re.findall(r"[a-z]+", norm(q))
    for i, w in enumerate(ws):
        if w in TENS:
            v = TENS[w]
            if i + 1 < len(ws) and ws[i + 1] in WORDS and 0 < WORDS[ws[i + 1]] < 10:
                v += WORDS[ws[i + 1]]
            out.append(float(v))
        elif w in WORDS:
            out.append(float(WORDS[w]))
        elif w == "dozen":
            out.append(12.0)
        if w in ("hundred", "thousand", "million", "billion") and out:
            out.append(out[-1] * SCALE[w] if w != "hundred" else out[-1] * 100)
    # hyphenated tens ("twenty-two") are split by the regex above; already handled
    return out


def value_in_quote(value: float, quote: str) -> bool:
    for x in numbers_in(quote):
        if abs(x - value) <= 1e-6 * max(1.0, abs(value)):
            return True
    return False


# ------------------------------------------------------------------ person screen
# patterns after personal_name in model3d/enrich/osm.py: titles, credentials, the "First [M.] Last" shape
TITLES = {"mr", "mrs", "ms", "miss", "dr", "doctor", "rev", "reverend", "col", "gen", "capt", "judge", "mayor",
          "senator", "sen", "gov", "governor", "father", "sister", "brother", "bishop", "sir", "lady", "president"}
SUFFIX = {"jr", "jr.", "sr", "sr.", "ii", "iii", "iv", "esq", "esq."}
GIVEN = set("""
aaron abraham adam adolph albert alexander alfred alice allen alvin amos andrew ann anna anne anthony archibald
arthur august augustus barbara benjamin bernard bertha betty brian bruce caleb carl caroline carol catherine charles
charlotte christian christopher clara clarence clement cornelius cyrus daniel david dennis donald dorothy douglas
earl edgar edith edmund edward edwin elias elijah elizabeth ella ellen emily emma eric ernest esther eugene evelyn
ezra florence frances francis frank franklin frederick gary george gerald gertrude gilbert grace gregory hannah
harold harriet harry helen henry herbert horace howard hugh isaac jacob james jane janet jasper jean jeffrey jennifer
jeremiah jesse joan john jonathan joseph joshua josiah julia julius karen kenneth larry laura lawrence leon leonard
lewis lillian linda louis louise lucy lydia margaret maria marie mark martha martin mary matthew michael morris moses
nancy nathan nathaniel nicholas oliver oscar patricia patrick paul peter philip rachel ralph raymond rebecca richard
robert roger ronald rose ruth samuel sarah stephen steven susan theodore thomas timothy victor walter warren wayne
william wilson zachary paula linda deborah donna sandra kathleen sharon cynthia amy angela melissa michelle kimberly
jessica stephanie nicole heather christine rachel kevin jason ryan justin brandon scott eric jose juan carlos luis
jeffrey keith kyle adrian alan albert ann ben bill bob dan dave don ed fred greg jack jim jimmy joe johnny jon ken
larry matt mike nick pat pete phil ray rick rob ron sam steve ted tim tom tony vince
""".split())
# a word inside or right after a capitalised run that makes it a place, building, organisation or thing
THING = set("""
street st avenue ave boulevard blvd road rd lane way place pl parkway pkwy square sq plaza court ct alley row
drive highway expressway bridge river creek park garden gardens hill
building buildings bldg tower towers hall house hotel inn center centre centers plaza mall market station terminal
arcade block lot site pavilion annex wing court courthouse library museum gallery theater theatre church cathedral
chapel synagogue temple meetinghouse school college university academy institute hospital clinic office offices
bank trust fund foundation society association club company co corp corporation inc incorporated llc llp lp ltd
group partners partnership associates brothers bros sons studio studios architects architecture engineers
engineering builders construction contractors development developers properties realty capital management holdings
ventures commission council committee board department dept authority agency administration bureau service
services survey register registry archives archive records record collection collections press news times
inquirer journal magazine review post daily gazette encyclopedia history historical heritage project
national federal state city county commonwealth municipal public united american pennsylvania philadelphia
philly penn center-city rittenhouse logan chestnut walnut market broad arch race spruce locust pine sansom
statue statues monument memorial fountain sculpture mural window windows award awards prize style revival empire
gothic renaissance colonial victorian federal beaux arts art deco moderne modern international brutalist
north south east west northeast northwest southeast southwest upper lower old new great first second third
fourth fifth sixth seventh eighth ninth tenth
january february march april may june july august september october november december
monday tuesday wednesday thursday friday saturday sunday
drawing drawings
data sheet sheets habs haer nrhp nps loc wikipedia wikidata google
floor floors ground level levels spaces parking keys rooms units blog newswire wire medal gold silver platinum leed
funeral home homes bookshop bookstore books shop shops store stores restaurant bar cafe tavern bakery
salon pharmacy tailor tailors clothiers jewelers diner grill kitchen pub
yearbook archipedia historians worldwide hospitality express mutual life insurance innovation award san los
york francisco angeles chicago boston baltimore pittsburgh jersey delaware camden
""".split())
# sentence words that start a capitalised run without being part of a name
STOP = set("""
the a an of and in on at for from by with to as after before during when while this that these those its it his
her their our original present current former note see also fig figure page plate photo photograph both each
then since until under over between among per via but or nor not no yes was were is are has had have
""".split())
# long-dead public figures that Philadelphia building histories name all the time (all died before 1975)
HISTORIC_ALLOW = {"william penn", "benjamin franklin", "george washington", "thomas jefferson", "abraham lincoln",
                  "john wanamaker", "stephen girard", "alexander milne calder", "alexander stirling calder",
                  "thomas holme", "john adams", "betsy ross", "robert morris",
                  # architects of record of the period, long dead (people_named should list them; these are safe)
                  "frank furness", "horace trumbauer", "paul cret", "paul philippe cret", "wilson eyre",
                  "thomas u. walter", "william strickland", "john haviland", "addison hutton", "willis g. hale",
                  "daniel burnham", "daniel h. burnham", "benjamin latrobe", "john mcarthur jr.", "john mcarthur",
                  "john f. kennedy", "john f kennedy", "john fitzgerald kennedy", "martin luther king"}
DEATH = re.compile(r"(?:died|d\.|death|†|-|–)\s*(?:in\s*)?(1[0-9]{3})")


def surname(name: str) -> str | None:
    ws = [w.strip(".,").lower() for w in re.findall(r"[\w'’\-\.]+", name)]
    ws = [w for w in ws if w and w not in SUFFIX and len(w.strip(".")) > 1]
    return ws[-1] if ws else None


def cap_runs(text: str):
    """Runs of capitalised words (with initials and Jr./Sr.), as (start, end, [words])."""
    words = list(re.finditer(r"[^\W\d_][\w'’\.\-]*", text))
    run: list[re.Match] = []

    def flush():
        if len(run) >= 2:
            yield run[0].start(), run[-1].end(), [m.group() for m in run], (words.index(run[-1]) + 1)

    for k, m in enumerate(words):
        w = m.group()
        cap = w[0].isupper()
        gap = text[run[-1].end():m.start()] if run else ""
        prev = run[-1].group() if run else ""
        ends_sentence = prev.endswith(".") and not (re.fullmatch(r"(?:[A-Z]\.)+", prev)
                                                    or prev.strip(".").lower() in TITLES | SUFFIX)
        joins = run and not ends_sentence and (
            gap.strip() == "" or (gap.strip() == "," and w.strip(".").lower() in SUFFIX))
        if cap and (not run or joins):
            run.append(m)
            continue
        yield from flush()
        run = [m] if cap else []
    yield from flush()


def screen_text(text: str, allowed: tuple[set[str], set[str]], masks: list[str]) -> list[dict]:
    """Person-name hits in one text: {"name", "strength": strong|weak}."""
    if not text:
        return []
    t = text
    for mk in masks:  # building and organisation names known for this building
        if mk and len(mk) > 3:
            t = re.sub(re.escape(mk), lambda m: "x" * len(m.group()), t, flags=re.I)
    words_all = list(re.finditer(r"[^\W\d_][\w'’\.\-]*", t))
    hits = []
    for a, b, ws, next_i in cap_runs(t):
        low = [w.strip(".,").lower().replace("’s", "").replace("'s", "") for w in ws]
        # drop leading sentence words and titles (remember a title)
        titled = False
        while low and (low[0] in STOP or low[0] in THING or low[0] in TITLES):
            titled = titled or low[0] in TITLES
            low, ws = low[1:], ws[1:]
        if len(low) < (1 if titled else 2):
            continue
        nxt = words_all[next_i].group().strip(".,").lower() if next_i < len(words_all) else ""
        if any(w in THING for w in low) or nxt in THING:
            continue
        name = " ".join(ws).strip(" ,")
        if name.lower().replace(",", "") in HISTORIC_ALLOW or " ".join(low) in HISTORIC_ALLOW:
            continue
        # someone in people_named: the surname, any of their surnames inside the run, or only their name's words
        surnames, words = allowed
        sn = surname(name)
        mine = [w.strip(".,") for w in low if len(w.strip(".,")) > 1 and w not in SUFFIX]
        if (sn and sn in surnames) or any(w in surnames for w in mine) or (mine and all(w in words for w in mine)):
            continue
        # initials alone ("L.F. Driscoll", a builder's firm) stay weak: the reviewer decides
        # a long run is a firm of several surnames ("Francis Cauffman Foley Hoffman"), a run ending on an initial
        # is cut off: both stay weak
        name_words = [w for w in ws if not re.fullmatch(r"(?:[A-Z]\.)+", w)]
        strong = (titled or low[0] in GIVEN or any(w in SUFFIX for w in low)) and len(name_words) <= 3 \
            and not re.fullmatch(r"(?:[A-Z]\.)+", ws[-1])
        hits.append({"name": name, "strength": "strong" if strong else "weak"})
    return hits


# ------------------------------------------------------------------ fetching (cache, robots, politeness)
class Fetcher:
    def __init__(self, refetch_failed: bool = False):
        PAGES.mkdir(parents=True, exist_ok=True)
        self.session = requests.Session()
        self.session.headers.update({"User-Agent": USER_AGENT, "Accept-Language": "en",
                                     "Accept": "text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5"})
        self.refetch_failed = refetch_failed
        self.robots: dict[str, tuple[urllib.robotparser.RobotFileParser | None, float, str]] = {}
        self.host_locks: dict[str, threading.Lock] = defaultdict(threading.Lock)
        self.last: dict[str, float] = {}
        self.lock = threading.Lock()
        self.pages: dict[str, Page] = {}

    @staticmethod
    def key(url: str) -> str:
        return hashlib.sha1(urllib.parse.urldefrag(url)[0].encode()).hexdigest()

    def meta(self, url: str) -> dict | None:
        f = PAGES / f"{self.key(url)}.json"
        return json.loads(f.read_text()) if f.exists() else None

    def page(self, url: str) -> Page | None:
        k = self.key(url)
        if k in self.pages:
            return self.pages[k]
        f = PAGES / f"{k}.txt"
        if not f.exists():
            return None
        p = Page(f.read_text())
        self.pages[k] = p
        return p

    def _wait(self, host: str, gap: float) -> None:
        dt_ = self.last.get(host, 0) + gap - time.time()
        if dt_ > 0:
            time.sleep(dt_)
        self.last[host] = time.time()

    def _robots(self, scheme: str, host: str):
        with self.lock:
            have = self.robots.get(host)
        if have:
            return have
        rp, delay, note = urllib.robotparser.RobotFileParser(), HOST_GAP_S, "ok"
        try:
            self._wait(host, HOST_GAP_S)
            r = self.session.get(f"{scheme}://{host}/robots.txt", timeout=20)
            if r.status_code >= 500:
                rp, note = None, f"robots.txt {r.status_code}: treated as disallow"
            elif r.status_code >= 400:
                rp.parse([])
                note = f"robots.txt {r.status_code}: allow all"
            else:
                rp.parse(r.text.splitlines())
                cd = rp.crawl_delay(USER_AGENT) or rp.crawl_delay("*")
                if cd:
                    delay = max(HOST_GAP_S, min(float(cd), 30.0))
        except requests.RequestException as e:
            rp.parse([])
            note = f"robots.txt unreachable ({type(e).__name__}): allow"
        with self.lock:
            self.robots[host] = (rp, delay, note)
        return rp, delay, note

    @staticmethod
    def _extract_into(meta: dict, body: bytes, tf: Path) -> None:
        meta.pop("reason", None)
        meta["ok"] = False
        meta["extract"] = EXTRACT_VERSION
        text = extract(body, meta.get("content_type", ""), meta["url"])
        if text is None:
            meta.update(reason="unsupported_content")
        elif len(text.strip()) < 200:
            meta.update(reason="no_text", chars=len(text))
            tf.write_text(text)
        else:
            tf.write_text(text)
            meta.update(ok=True, chars=len(text))

    def fetch(self, url: str) -> dict:
        """Fetch once into the cache; returns the meta record."""
        k = self.key(url)
        mf, tf = PAGES / f"{k}.json", PAGES / f"{k}.txt"
        bf = PAGES / f"{k}.body.gz"
        if mf.exists():
            m = json.loads(mf.read_text())
            if m.get("status") == 200 and m.get("extract", 1) < EXTRACT_VERSION and bf.exists():
                self._extract_into(m, gzip.decompress(bf.read_bytes()), tf)
                mf.write_text(json.dumps(m, indent=1))
                return m
            if m.get("status") == 200 and m.get("extract", 1) < EXTRACT_VERSION:
                pass  # no saved body: fetch again below
            elif m.get("ok") or not self.refetch_failed or m.get("reason") == "robots_disallow":
                return m
        u = urllib.parse.urldefrag(url)[0]
        sp = urllib.parse.urlsplit(u)
        host = (sp.hostname or "").lower()
        meta = {"url": u, "fetched": dt.datetime.now().isoformat(timespec="seconds"), "ok": False}
        with self.host_locks[host]:
            rp, delay, note = self._robots(sp.scheme or "https", host)
            meta["robots"] = note
            if rp is None or not rp.can_fetch(USER_AGENT, u):
                meta.update(reason="robots_disallow")
            else:
                self._wait(host, delay)
                try:
                    r = self.session.get(u, timeout=40, stream=True, allow_redirects=True)
                    body = b""
                    for chunk in r.iter_content(65536):
                        body += chunk
                        if len(body) > MAX_BYTES:
                            break
                    meta.update(status=r.status_code, final_url=r.url, content_type=r.headers.get("content-type", ""))
                    if r.status_code != 200:
                        meta.update(reason=f"http_{r.status_code}")
                    else:
                        bf.write_bytes(gzip.compress(body))
                        self._extract_into(meta, body, tf)
                except requests.RequestException as e:
                    meta.update(reason=f"network:{type(e).__name__}")
        mf.write_text(json.dumps(meta, indent=1))
        return meta


INLINE = ["sup", "sub", "a", "b", "i", "em", "strong", "span", "small", "abbr", "cite", "u", "font", "mark", "bdi"]
EXTRACT_VERSION = 2  # pages fetched with an older text extraction are re-extracted from their saved body


def extract(body: bytes, ctype: str, url: str) -> str | None:
    ct = ctype.lower()
    if "pdf" in ct or body[:5] == b"%PDF-":
        with tempfile.TemporaryDirectory() as d:
            p = Path(d) / "x.pdf"
            p.write_bytes(body)
            try:
                out = subprocess.run(["pdftotext", "-enc", "UTF-8", str(p), "-"], capture_output=True, timeout=120)
            except (OSError, subprocess.TimeoutExpired):
                return None
            text = out.stdout.decode("utf-8", "replace")
            return re.sub(r"(\w)-\n(\w)", r"\1\2", text)  # words broken over lines
    if "html" in ct or "xml" in ct or body.lstrip()[:1] == b"<":
        soup = BeautifulSoup(body, "html.parser")
        for t in soup(["script", "style", "noscript", "svg", "template"]):
            t.decompose()
        # inline tags joined to their neighbours, so "m<sup>2</sup>" reads "m2" and not "m 2"
        for t in soup(INLINE):
            t.unwrap()
        soup.smooth()
        return soup.get_text(" ")
    if ct.startswith("text/"):
        return body.decode("utf-8", "replace")
    return None


# ------------------------------------------------------------------ claims
def srcs_of(x) -> list[dict]:
    return [x] if isinstance(x, dict) else list(x or [])


def claims_of(d: dict):
    """Every claim: (path, kind, statement, sources, nums) where nums is [(value, src)] to find in quotes."""
    out = []
    ident = d.get("identity") or {}
    if ident.get("src"):
        out.append(("identity", "identity", f"identity ({ident.get('matched_by')}): {ident.get('note', '')}",
                    srcs_of(ident["src"]), []))
    for i, n in enumerate(d.get("names") or []):
        yrs = "-".join(str(y) for y in (n.get("from_year"), n.get("to_year")) if y)
        out.append((f"names/{i}", "name", f"{n['kind']} name '{n['name']}'" + (f" ({yrs})" if yrs else ""),
                    [n["src"]], []))
    sp = d.get("space") or {}
    for f in ("gfa", "rentable_area", "floors_above", "floors_below", "units", "hotel_keys", "parking_spaces",
              "typical_plate", "floor_to_floor"):
        v = sp.get(f)
        if v:
            out.append((f"space/{f}", "num", f"{f} = {v['value']} {v['unit']}" + (f" (as of {v['as_of']})" if v.get('as_of') else ""),
                        [v["src"]], [(v["value"], v["src"])]))
    for i, u in enumerate(sp.get("use_mix") or []):
        nums = [(u["area"]["value"], u["area"]["src"])] if u.get("area") else []
        s = [u["src"]] + ([u["area"]["src"]] if u.get("area") else [])
        out.append((f"space/use_mix/{i}", "use_mix",
                    f"use {u['use']} on floors {u['floors']}" + (f", {u['area']['value']} {u['area']['unit']}" if u.get('area') else ""),
                    s, nums))
    for i, fp in enumerate(d.get("floor_plans") or []):
        out.append((f"floor_plans/{i}", "floor_plan", f"floor plan ({fp['kind']}, floors {fp['floors_shown']}) by {fp['publisher']}",
                    [{"url": fp["url"], "publisher": fp["publisher"], "accessed": fp["accessed"], "quote": "",
                      "confidence": "medium"}], []))
    pr = d.get("price") or {}
    if pr.get("construction_cost"):
        v = pr["construction_cost"]
        out.append(("price/construction_cost", "num", f"construction cost {v['value']} {v['unit']}" + (f" ({v['as_of']})" if v.get('as_of') else ""),
                    [v["src"]], [(v["value"], v["src"])]))
    for i, s in enumerate(pr.get("sales") or []):
        out.append((f"price/sales/{i}", "sale", f"sale {s['date']}: {s['price']['value']} {s['price']['unit']} ({s['scope']})",
                    [s["src"], s["price"]["src"]], [(s["price"]["value"], s["price"]["src"])]))
    for i, a in enumerate(pr.get("asking_rent") or []):
        out.append((f"price/asking_rent/{i}", "rent", f"asking rent {a['what']}: {a['rent']['value']} {a['rent']['unit']}",
                    [a["src"], a["rent"]["src"]], [(a["rent"]["value"], a["rent"]["src"])]))
    ds = d.get("dates") or {}
    for f in ("construction_start", "completed", "opened"):
        v = ds.get(f)
        if v:
            out.append((f"dates/{f}", "num", f"{f} = {v['value']} {v['unit']}", [v["src"]], [(v["value"], v["src"])]))
    for i, r in enumerate(ds.get("renovations") or []):
        out.append((f"dates/renovations/{i}", "renovation", f"{r['year']}: {r['what']}", [r["src"]], []))
    for i, h in enumerate(d.get("history") or []):
        yrs = "-".join(str(y) for y in (h.get("year"), h.get("year_end")) if y)
        out.append((f"history/{i}", "history", f"{h['kind']} {yrs}: {h['text']}", srcs_of(h["src"]), []))
    for i, c in enumerate(d.get("conflicts") or []):
        out.append((f"conflicts/{i}", "conflict", f"{c['field']}: ours {c['ours']} ({c['ours_source']}) vs web {c['web']}",
                    [c["src"]], []))
    return out


def claim_texts(d: dict, path: str) -> list[str]:
    """The free text a claim carries (screened for person names), besides its quotes and publishers."""
    node = get_path(d, path)
    if path == "identity":
        return []  # the note is screened sentence by sentence, like the summary
    keys = {"history": ["text"], "dates/renovations": ["what"], "space/use_mix": ["floors"],
            "floor_plans": ["note", "floors_shown", "publisher"], "price/asking_rent": ["what"],
            "conflicts": ["web", "ours"]}
    for pre, ks in keys.items():
        if path.startswith(pre + "/"):
            return [str(node.get(k) or "") for k in ks]
    return []


def get_path(d, path: str):
    node = d
    for p in path.split("/"):
        node = node[int(p)] if isinstance(node, list) else node[p]
    return node


def claim_key(bid: str, path: str, srcs: list[dict]) -> str:
    h = hashlib.sha1("|".join((s.get("url", "") + "#" + s.get("quote", "")) for s in srcs).encode()).hexdigest()[:10]
    return f"{bid}:{path}:{h}"


# ------------------------------------------------------------------ schema repair
def repair(d: dict) -> dict:
    """One mechanical repair: drop unknown keys, fill missing required keys with empty values, clip long quotes."""
    d = copy.deepcopy(d)
    defs = SCHEMA.get("$defs", {})

    def empty(sch):
        if "$ref" in sch:
            sch = defs[sch["$ref"].split("/")[-1]]
        t = sch.get("type")
        ts = t if isinstance(t, list) else [t]
        if "null" in ts:
            return None
        if "array" in ts:
            return []
        if "object" in ts:
            return {k: empty(sch["properties"][k]) for k in sch.get("required", [])}
        if "string" in ts:
            return ""
        if "integer" in ts or "number" in ts:
            return 0
        if "enum" in sch:
            return sch["enum"][-1]
        return None

    def fix(obj, sch):
        if "$ref" in sch:
            sch = defs[sch["$ref"].split("/")[-1]]
        if isinstance(obj, dict) and "properties" in sch:
            for k in list(obj):
                if k not in sch["properties"]:
                    del obj[k]
            for k in sch.get("required", []):
                if k not in obj:
                    obj[k] = empty(sch["properties"][k])
            for k, v in obj.items():
                fix(v, sch["properties"][k])
        elif isinstance(obj, list) and "items" in sch:
            for v in obj:
                fix(v, sch["items"])
    fix(d, SCHEMA)

    def clip(o):
        if isinstance(o, dict):
            if isinstance(o.get("quote"), str) and len(o["quote"]) > 200:
                o["quote"] = o["quote"][:200]
            for v in o.values():
                clip(v)
        elif isinstance(o, list):
            for v in o:
                clip(v)
    clip(d)
    return d


# ------------------------------------------------------------------ one dossier
def sentences(text: str) -> list[str]:
    # not after an initial or a common abbreviation ("Samuel M.V. Hamilton", "St. Mark's", "Jr.")
    pat = (r"(?<=[.!?])(?<!\b[A-Z]\.)(?<!\bSt\.)(?<!\bMr\.)(?<!\bDr\.)(?<!\bJr\.)(?<!\bSr\.)(?<!\bNo\.)"
           r"(?<!\bMt\.)(?<!\bCo\.)\s+(?=[A-Z0-9\"'(])")
    return [s for s in re.split(pat, text or "") if s.strip()]


def facts_digest(packet: dict | None) -> dict:
    if not packet:
        return {}
    idn, mod, f = packet.get("identity", {}), packet.get("model", {}), packet.get("facts", {})
    wd, opa, hi, en = f.get("wikidata") or {}, f.get("opa") or {}, f.get("historic") or {}, f.get("energy") or {}
    out = {"name": idn.get("name"), "other_names": idn.get("other_names"), "address": idn.get("address"),
           "lat": idn.get("lat"), "lon": idn.get("lon"), "height_m": mod.get("height_m"), "stories": mod.get("stories"),
           "year_built_opa": opa.get("year_built"), "year_built_wikidata": wd.get("built_year"),
           "use": mod.get("use"), "livable_area_sqft_opa": opa.get("livable_area_sqft"),
           "floor_area_ft2_benchmarking": en.get("floor_area_ft2"), "nrhp_name": hi.get("nrhp_name"),
           "architects_wikidata": wd.get("architects"), "checks": packet.get("checks")}
    return {k: v for k, v in out.items() if v not in (None, [], "")}


def masks_for(d: dict, packet: dict | None) -> list[str]:
    ms = [n["name"] for n in d.get("names") or []]
    if packet:
        idn = packet.get("identity", {})
        ms += [idn.get("name") or ""] + list(idn.get("other_names") or [])
        f = packet.get("facts", {})
        ms += [(f.get("wikidata") or {}).get("label") or "", (f.get("osm") or {}).get("osm_name") or "",
               (f.get("historic") or {}).get("nrhp_name") or "", (f.get("energy") or {}).get("property_name") or ""]
    # the publisher names of sources are organisations, mostly; masking them keeps "X Y Company" from splitting
    return sorted({m for m in ms if m}, key=len, reverse=True)


def verify_one(bid: str, fetcher: Fetcher, judgments: dict[str, dict], packet: dict | None, tier: str | None) -> dict:
    raw_bytes = (RAW / f"{bid}.json").read_bytes()
    raw = json.loads(raw_bytes)
    errs = list(VALIDATOR.iter_errors(raw))
    repaired = False
    if errs:
        raw = repair(raw)
        errs = list(VALIDATOR.iter_errors(raw))
        repaired = True
    base = {"schema": "clm.verified.v1", "id": bid, "tier": tier, "raw_sha1": hashlib.sha1(raw_bytes).hexdigest(),
            "verifier": VERSION, "verified_at": dt.datetime.now().isoformat(timespec="seconds"),
            "judgments_sha1": judg_hash(judgments, bid)}
    if errs:
        return {**base, "status": "failed", "reason": "schema: " + "; ".join(
            f"{'/'.join(map(str, e.path))}: {e.message[:120]}" for e in errs[:5]), "dossier": None,
            "claims": [], "rejected": [], "queue": [], "person_hits": []}

    d = copy.deepcopy(raw)
    people = d.get("people_named") or []
    allowed = ({s for p in people if (s := surname(p["name"]))},
               {w.strip(".,()").lower() for p in people for w in p["name"].split() if len(w.strip(".,()")) > 1})
    masks = masks_for(d, packet)
    facts = facts_digest(packet)
    claims, rejected, queue, person_hits = [], [], [], []
    drop_paths: set[str] = set()
    drop_srcs: dict[str, set[int]] = defaultdict(set)

    for path, kind, statement, srcs, nums in claims_of(d):
        key = claim_key(bid, path, srcs)
        reasons: list[dict] = []
        src_res = []
        for si, s in enumerate(srcs):
            r = {"url": s["url"], "ok": True, "reasons": []}
            b = blocked(s["url"])
            if b:
                r["reasons"].append({"reason": "blocked_domain", "detail": b})
            else:
                m = fetcher.fetch(s["url"])
                r["fetch"] = m.get("reason") or "ok"
                if kind == "floor_plan":
                    if not m.get("ok") and not str(m.get("reason", "")).startswith(("no_text", "unsupported")):
                        r["reasons"].append({"reason": "link_unreachable", "detail": m.get("reason")})
                elif not m.get("ok"):
                    r["reasons"].append({"reason": "fetch_failed", "detail": m.get("reason")})
                else:
                    page = fetcher.page(s["url"])
                    score, at = page.match(s.get("quote", "")) if page else (0.0, None)
                    r["match"] = round(score, 3)
                    if score < QUOTE_MIN:
                        r["reasons"].append({"reason": "quote_not_found", "detail": f"best token match {score:.2f}"})
                    else:
                        r["context"] = page.context(at, s["quote"])
            try:
                acc = dt.date.fromisoformat(s.get("accessed", ""))
                if acc > TODAY:
                    r["reasons"].append({"reason": "accessed_in_future", "detail": s["accessed"]})
            except ValueError:
                r["reasons"].append({"reason": "bad_access_date", "detail": s.get("accessed")})
            for field in ("quote", "publisher"):
                for h in screen_text(s.get(field, ""), allowed, masks):
                    h.update(path=path, field=f"src.{field}")
                    person_hits.append(h)
                    if h["strength"] == "strong":
                        r["reasons"].append({"reason": "person_screen", "detail": f"{h['name']} (in {field})"})
            r["ok"] = not r["reasons"]
            src_res.append(r)
        # numbers: each Num value must be written in its own quote
        for value, s in nums:
            if not value_in_quote(value, s.get("quote", "")):
                reasons.append({"reason": "number_not_in_quote", "detail": f"{value} not in \"{s.get('quote', '')[:80]}\""})
        for txt in claim_texts(d, path):
            for h in screen_text(txt, allowed, masks):
                h.update(path=path, field="text")
                person_hits.append(h)
                if h["strength"] == "strong":
                    reasons.append({"reason": "person_screen", "detail": h["name"]})
        multi = kind in ("identity", "history")
        if multi:
            good = [i for i, r in enumerate(src_res) if r["ok"]]
            for i, r in enumerate(src_res):
                if not r["ok"]:
                    drop_srcs[path].add(i)
            if not good:
                reasons += [x for r in src_res for x in r["reasons"]]
        else:
            reasons += [x for r in src_res for x in r["reasons"]]
        status = "rejected" if reasons else "kept"
        j = judgments.get(key)
        if status == "kept" and j and j.get("verdict") != "supported":
            status = "rejected"
            reasons.append({"reason": f"gate2_{j.get('verdict')}", "detail": j.get("note", "")})
        c = {"key": key, "path": path, "kind": kind, "status": status,
             "gate2": (j or {}).get("verdict") if status == "kept" or j else None,
             "sources": [{k: v for k, v in r.items() if k != "context"} for r in src_res],
             "reasons": reasons}
        claims.append(c)
        if status == "rejected":
            if kind != "identity":
                drop_paths.add(path)
            rejected.append({"id": bid, "key": key, "path": path, "kind": kind, "statement": statement[:300],
                             "urls": [s["url"] for s in srcs], "reasons": reasons})
        elif not j:
            ctx = [{"url": s["url"], "publisher": s["publisher"], "quote": s["quote"], "context": r.get("context", "")}
                   for s, r in zip(srcs, src_res) if r["ok"]]
            flags = heuristics(kind, path, d, statement, srcs, src_res, packet, fetcher)
            queue.append({"key": key, "id": bid, "tier": tier, "path": path, "kind": kind, "claim": statement[:600],
                          "sources": ctx, "flags": flags})
        # partial source drops of multi-source claims are logged too
        if multi and status == "kept":
            for i in sorted(drop_srcs.get(path, ())):
                rejected.append({"id": bid, "key": key + f"#src{i}", "path": f"{path}/src/{i}", "kind": "source",
                                 "statement": statement[:300], "urls": [srcs[i]["url"]], "reasons": src_res[i]["reasons"]})

    # summary and identity note: sentences with a strong person hit are cut
    def cut(text: str, path: str) -> str:
        keep = []
        for snt in sentences(text):
            hs = screen_text(snt, allowed, masks)
            for h in hs:
                h.update(path=path, field="text")
            person_hits.extend(hs)
            strong = [h for h in hs if h["strength"] == "strong"]
            if strong:
                rejected.append({"id": bid, "key": f"{bid}:{path}:sentence", "path": path, "kind": "sentence",
                                 "statement": snt[:300], "urls": [],
                                 "reasons": [{"reason": "person_screen", "detail": ", ".join(h["name"] for h in strong)}]})
            else:
                keep.append(snt)
        return " ".join(keep)

    out = clean(d, drop_paths, drop_srcs)
    out["summary"] = cut(d.get("summary") or "", "summary")
    if out.get("identity"):
        out["identity"]["note"] = cut(d["identity"].get("note") or "", "identity/note")
        if all(c["status"] == "rejected" for c in claims if c["path"] == "identity"):
            out["identity"]["src"] = [] if any(c["path"] == "identity" for c in claims) else out["identity"]["src"]

    # people_named: a historic figure needs a death year before 1975 in its basis
    for p in people:
        if p["role"] == "historic_figure":
            ys = [int(y) for y in DEATH.findall(p.get("basis", ""))]
            if not ys or min(ys) >= 1975:
                queue.append({"key": f"{bid}:people/{p['name']}", "id": bid, "tier": tier, "path": "people_named",
                              "kind": "person", "claim": f"historic figure {p['name']}: {p.get('basis', '')}",
                              "sources": [], "flags": ["privacy: no death year before 1975 in basis"]})
    # summary: the gate 2 reviewer reads it for privacy and for numbers no kept claim carries
    if out["summary"] and not judgments.get(f"{bid}:summary"):
        kept_quotes = " ".join(s["quote"] for _, _, _, ss, _ in claims_of(out) for s in ss)
        kept_nums = set(numbers_in(kept_quotes)) | {v for v in facts.values() if isinstance(v, (int, float))}
        loose = [x for x in numbers_in(out["summary"]) if x not in kept_nums and not (1000 < x < 2100 and str(int(x)) in json.dumps(facts))]
        flags = [f"numbers not in any kept quote: {sorted(set(loose))[:8]}"] if loose else []
        flags += [f"possible person: {h['name']}" for h in person_hits if h["path"] == "summary" and h["strength"] == "weak"]
        queue.append({"key": f"{bid}:summary", "id": bid, "tier": tier, "path": "summary", "kind": "summary",
                      "claim": out["summary"], "sources": [], "flags": flags})
    elif judgments.get(f"{bid}:summary", {}).get("verdict") not in (None, "supported"):
        rejected.append({"id": bid, "key": f"{bid}:summary", "path": "summary", "kind": "summary",
                         "statement": out["summary"][:300], "urls": [],
                         "reasons": [{"reason": f"gate2_{judgments[f'{bid}:summary']['verdict']}",
                                      "detail": judgments[f'{bid}:summary'].get('note', '')}]})
        out["summary"] = ""
    for q in queue:
        q["facts"] = facts
    n_kept = sum(c["status"] == "kept" for c in claims)
    g2 = sum(1 for c in claims if any(r["reason"].startswith("gate2_") for r in c["reasons"]))
    pending = len(queue)
    status = "verified" if pending == 0 else "gate2_pending"
    return {**base, "status": status, "repaired": repaired,
            "gate1": {"claims": len(claims), "rejected": sum(c["status"] == "rejected" for c in claims) - g2,
                      "kept": n_kept + g2},
            "gate2": {"pending": pending, "judged": sum(1 for c in claims if c["gate2"]), "removed": g2},
            "kept": n_kept, "dossier": out, "claims": claims, "rejected": rejected, "queue": queue,
            "person_hits": person_hits}


def heuristics(kind, path, d, statement, srcs, src_res, packet, fetcher) -> list[str]:
    """Cheap pre-checks that point the gate 2 reviewer at likely problems (never decide on their own)."""
    flags = []
    idn = (packet or {}).get("identity", {})
    addr = (idn.get("address") or "").lower()
    num = re.match(r"(\d+)", addr)
    names = [n.lower() for n in [idn.get("name")] + list(idn.get("other_names") or []) if n]
    names += [n["name"].lower() for n in d.get("names") or []]
    street = " ".join(re.findall(r"[a-z]+", addr)[:1])
    for s, r in zip(srcs, src_res):
        if not r["ok"]:
            continue
        page = fetcher.page(s["url"])
        txt = page.joined if page else ""
        tied = any(" " + " ".join(tokens(n)) + " " in txt for n in names if tokens(n)) or (
            num and street and f" {num.group(1)} " in txt and f" {street} " in txt)
        if not tied:
            flags.append(f"wrong building? page names neither the address nor a known name: {s['url']}")
        if s.get("confidence") == "low" or "wikipedia.org" in s["url"]:
            flags.append("low confidence / Wikipedia source")
    if kind == "rent":
        flags.append("asking rent: allowed only from the building's own site or a public agency")
    if kind == "name":
        n = get_path(d, path)["name"]
        if not any(" " + " ".join(tokens(n)) + " " in " " + " ".join(tokens(s["quote"])) + " " for s in srcs):
            flags.append("name not written in its quote")
    if kind in ("renovation", "history"):
        node = get_path(d, path)
        y = node.get("year")
        if y and not any(str(y) in s["quote"] for s in srcs):
            flags.append(f"year {y} not in quote")
    return flags


def clean(d: dict, drop_paths: set[str], drop_srcs: dict[str, set[int]]) -> dict:
    out = copy.deepcopy(d)
    for path, idx in drop_srcs.items():
        if path in drop_paths:
            continue
        node = get_path(out, path)
        node["src"] = [s for i, s in enumerate(node["src"]) if i not in idx]
    # lists: remove from the end so indexes stay valid
    lists = defaultdict(list)
    for p in drop_paths:
        head, _, last = p.rpartition("/")
        if last.isdigit():
            lists[head].append(int(last))
        else:  # a Num field
            get_path(out, head)[last] = None
    for head, ids in lists.items():
        arr = get_path(out, head)
        for i in sorted(ids, reverse=True):
            del arr[i]
    return out


# ------------------------------------------------------------------ run
def load_judgments() -> dict[str, dict]:
    out = {}
    if JUDGMENTS.exists():
        for line in JUDGMENTS.read_text().splitlines():
            if line.strip():
                try:
                    j = json.loads(line)
                    out[j["key"]] = j
                except (json.JSONDecodeError, KeyError):
                    pass
    return out


def judg_hash(j: dict[str, dict], bid: str) -> str:
    mine = sorted((k, v.get("verdict")) for k, v in j.items() if k.startswith(bid + ":"))
    return hashlib.sha1(json.dumps(mine).encode()).hexdigest()[:12]


def rebuild_logs() -> dict:
    rej, que = [], []
    for f in sorted(VERIFIED.glob("*.json")):
        if " " in f.stem:
            continue
        v = json.loads(f.read_text())
        rej += v.get("rejected", [])
        que += v.get("queue", [])
        if v.get("status") == "failed":
            rej.append({"id": v["id"], "key": f"{v['id']}:dossier", "path": "", "kind": "dossier", "statement": "",
                        "urls": [], "reasons": [{"reason": "schema", "detail": v.get("reason")}]})
    REJECTED.write_text("".join(json.dumps(r) + "\n" for r in rej))
    QUEUE.write_text("".join(json.dumps(q) + "\n" for q in que))
    return {"rejected": len(rej), "queue": len(que)}


def report(ids: list[str]) -> None:
    vs = [json.loads((VERIFIED / f"{i}.json").read_text()) for i in ids if (VERIFIED / f"{i}.json").exists()]
    claims = [c for v in vs for c in v.get("claims", [])]
    srcs = [s for c in claims for s in c["sources"] if "match" in s]
    matched = sum(s["match"] >= QUOTE_MIN for s in srcs)
    fetched = [s for c in claims for s in c["sources"] if s.get("fetch")]
    reasons = Counter(r["reason"] for v in vs for x in v.get("rejected", []) for r in x["reasons"][:1])
    allr = Counter(r["reason"] for v in vs for x in v.get("rejected", []) for r in x["reasons"])
    status = Counter(v["status"] for v in vs)
    hits = [h for v in vs for h in v.get("person_hits", [])]
    print(f"dossiers {len(vs)} {dict(status)}")
    print(f"claims {len(claims)}: kept {sum(c['status'] == 'kept' for c in claims)}, "
          f"rejected {sum(c['status'] == 'rejected' for c in claims)}")
    print(f"sources fetched {len(fetched)}, fetch ok {len(srcs)}; quote match >= {QUOTE_MIN:.0%}: {matched}/{len(srcs)}"
          f" ({matched / max(1, len(srcs)):.0%} of fetched), {matched / max(1, len(fetched)):.0%} of all fetched-or-tried")
    print("rejections by first reason:", dict(reasons.most_common()))
    print("all reasons:", dict(allr.most_common()))
    print("fetch failures:", dict(Counter(s["fetch"] for s in fetched if s["fetch"] != "ok").most_common()))
    print(f"person hits: strong {sum(h['strength'] == 'strong' for h in hits)}, weak {sum(h['strength'] == 'weak' for h in hits)}")
    for h in hits:
        print(f"   {h['strength']:6} {h['name']!r} at {h['path']} {h['field']}")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--ids", help="comma- or space-separated ids")
    g.add_argument("--all", action="store_true", help="every raw/<id>.json that exists now")
    ap.add_argument("--force", action="store_true", help="verify again even when nothing changed")
    ap.add_argument("--refetch-failed", action="store_true", help="fetch again the pages that failed before")
    ap.add_argument("--workers", type=int, default=6, help="pages fetched at once (one per host at a time)")
    a = ap.parse_args()
    VERIFIED.mkdir(parents=True, exist_ok=True)
    if a.all:
        ids = sorted(f.stem for f in RAW.glob("*.json") if " " not in f.stem)  # never the iCloud "x 2.json" copies
    else:
        ids = [x for x in re.split(r"[,\s]+", a.ids) if x]
    tiers = {}
    if (RES / "index.json").exists():
        tiers = {r["id"]: r.get("tier") for r in json.loads((RES / "index.json").read_text())}
    judgments = load_judgments()
    fetcher = Fetcher(a.refetch_failed)

    todo, raws = [], {}
    for bid in ids:
        f = RAW / f"{bid}.json"
        if not f.exists():
            print(f"  {bid}: no raw file")
            continue
        try:
            raws[bid] = json.loads(f.read_bytes())
        except json.JSONDecodeError:
            print(f"  {bid}: raw file incomplete (being written?), skipped")
            continue
        vf = VERIFIED / f"{bid}.json"
        if vf.exists() and not a.force and not a.refetch_failed:
            v = json.loads(vf.read_text())
            if (v.get("raw_sha1") == hashlib.sha1(f.read_bytes()).hexdigest() and v.get("verifier") == VERSION
                    and v.get("judgments_sha1") == judg_hash(judgments, bid)):
                continue
        todo.append(bid)
    # fetch every needed page first, many hosts at once
    urls = set()
    for bid in todo:
        try:
            for _, _, _, srcs, _ in claims_of(raws[bid]):
                urls |= {s["url"] for s in srcs if not blocked(s["url"])}
        except (KeyError, TypeError):
            pass  # a broken dossier: verify_one reports it
    print(f"{len(todo)} of {len(ids)} dossiers to verify; {len(urls)} distinct source URLs")
    t0 = time.time()
    with ThreadPoolExecutor(a.workers) as ex:
        for k, _ in enumerate(ex.map(fetcher.fetch, sorted(urls, key=lambda u: urllib.parse.urlsplit(u).hostname or ""))):
            if k % 25 == 24:
                print(f"  fetched {k + 1}/{len(urls)} {time.time() - t0:.0f} s")
    for bid in todo:
        packet = None
        pf = PACKETS / f"{bid}.json"
        if pf.exists():
            packet = json.loads(pf.read_text())
        try:
            v = verify_one(bid, fetcher, judgments, packet, tiers.get(bid) or (packet or {}).get("tier"))
        except (KeyError, TypeError, ValueError) as e:
            v = {"schema": "clm.verified.v1", "id": bid, "status": "failed", "reason": f"{type(e).__name__}: {e}",
                 "verifier": VERSION, "dossier": None, "claims": [], "rejected": [], "queue": [], "person_hits": []}
        (VERIFIED / f"{bid}.json").write_text(json.dumps(v, indent=1, ensure_ascii=False))
        print(f"  {bid} {v['status']}: kept {v.get('kept', 0)}, rejected {len(v.get('rejected', []))}, "
              f"queue {len(v.get('queue', []))}")
    logs = rebuild_logs()
    print(f"rejected.jsonl {logs['rejected']} lines, verify_queue.jsonl {logs['queue']} lines")
    report(ids)


if __name__ == "__main__":
    main()
