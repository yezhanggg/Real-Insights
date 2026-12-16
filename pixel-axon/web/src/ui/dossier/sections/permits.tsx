// Permits, safety and certificates (moved unchanged from ui/BuildingCard.tsx).
import { tidyUse as tidy } from "../../../model/format";
import { type DetailRec, has, term } from "../../../model/detail";
import { num, day, type Ctx, Chip, Row, Missing, H } from "./common";

export function Permits({ r, c }: { r: DetailRec; c: Ctx }) {
  const d = c.d!;
  const p = has(r, "permits");
  const v = has(r, "violations");
  const kinds = p?.by_kind?.slice(0, 5) ?? [];
  const maxK = Math.max(1, ...kinds.map(([, n]) => n));
  const unsafe = v?.unsafe;
  const idg = v?.imminently_dangerous;
  return (
    <>
      {(unsafe?.current || idg?.current) && (
        <p className="bc-alert" role="status">
          {idg?.current ? "On the City's imminently dangerous list" : "On the City's unsafe structures list"} (as of the fetch).{" "}
          <Chip c={c} k="violations" f={idg?.current ? "imminently_dangerous" : "unsafe"} />
        </p>
      )}
      <H>Permits · L&amp;I</H>
      {p ? (
        <>
          <dl className="bc-rows">
            <Row label="On record" c={c} k="permits" f="permits">{`${num(p.permits ?? 0)} since ${day(p.first_date).slice(-4) || "2007"} · ${num(p.last_5y ?? 0)} in 5 years`}</Row>
            <Row label="Latest" c={c} k="permits" f="latest_date">{day(p.latest_date)}</Row>
            {p.has_new_construction_permit && <Row label="New build" c={c} k="permits" f="has_new_construction_permit">{`permit ${day(p.new_construction_date)}`}</Row>}
            {p.has_demolition_permit && <Row label="Demolition" c={c} k="permits" f="has_demolition_permit">{`permit ${day(p.demolition_date)}`}</Row>}
          </dl>
          {kinds.length > 0 && (
            <ul className="bc-bars" aria-label="Permits by kind">
              {kinds.map(([k, n]) => (
                <li key={String(k)}>
                  <span className="bc-bar-l" title={term(d, k)}>
                    {term(d, k)}
                  </span>
                  <span className="bc-bar" style={{ width: `${(n / maxK) * 100}%` }} />
                  <span className="bc-num">{num(n)}</span>
                </li>
              ))}
            </ul>
          )}
          {p.recent && p.recent.length > 0 && (
            <ul className="bc-list">
              {p.recent.map(([date, type, scope, status, no]) => (
                <li key={no}>
                  <span className="bc-date">{day(date)}</span>
                  <span>
                    <b>{term(d, type)}</b> · {term(d, status)?.toLowerCase()}
                    {scope && <span className="bc-sub">{scope.charAt(0) + scope.slice(1).toLowerCase()}</span>}
                    <span className="bc-sub">{no}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Missing why={r.permits?._m} k="permits" c={c} />
      )}
      <H>Certificates of occupancy</H>
      {has(r, "certificates") ? (
        <Certificates r={r} c={c} />
      ) : (
        <Missing why={r.certificates?._m} k="certificates" c={c} />
      )}
      <H>Violations and inspections</H>
      {v ? (
        <>
          <dl className="bc-rows">
            <Row label="Open" c={c} k="violations" f="violations_open">
              <span className={v.violations_open ? "bc-hot" : undefined}>{num(v.violations_open ?? 0)}</span>
              {` of ${num(v.violations_total ?? 0)} on record`}
            </Row>
            <Row label="Last 5 years" c={c} k="violations" f="violations_5y">{num(v.violations_5y ?? 0)}</Row>
            {v.investigations_latest && (
              <Row label="Inspected" c={c} k="violations" f="investigations_latest">
                {`${day(v.investigations_latest.date)} · ${(v.investigations_latest.outcome ?? "").toLowerCase()}`}
              </Row>
            )}
            {unsafe && !unsafe.current && <Row label="Unsafe" c={c} k="violations" f="unsafe">{`cited ${day(unsafe.latest)} (${(unsafe.status ?? "").toLowerCase()}); not on the current list`}</Row>}
            {idg && !idg.current && <Row label="Dangerous" c={c} k="violations" f="imminently_dangerous">{`cited ${day(idg.latest)} (${(idg.status ?? "").toLowerCase()}); not on the current list`}</Row>}
          </dl>
          {v.violations_recent && v.violations_recent.length > 0 && (
            <ul className="bc-list">
              {v.violations_recent.map(([date, code, title, status], i) => (
                <li key={i}>
                  <span className="bc-date">{day(date)}</span>
                  <span>
                    {tidy(term(d, title))} · <span className={term(d, status) === "OPEN" ? "bc-hot" : undefined}>{term(d, status)?.toLowerCase()}</span>
                    <span className="bc-sub">{term(d, code)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <Missing why={r.violations?._m} k="violations" c={c} />
      )}
    </>
  );
}

export const DOC = "https://eclipse.phila.gov/phillylmsprod/pub/ws/DocumentDownload/download?documentId=";
export function Certificates({ r, c }: { r: DetailRec; c: Ctx }) {
  const x = has(r, "certificates")!;
  return (
    <dl className="bc-rows">
      <Row label="Certificates" c={c} k="certificates" f="co">
        {x.co ? `${num(x.co)} since ${day(x.co_first).slice(-4)}${x.tco ? ` · ${num(x.tco)} temporary` : ""}` : x.tco ? `${num(x.tco)} temporary` : null}
      </Row>
      {x.co_latest && (
        <Row label="Latest" c={c} k="certificates" f="co_latest">
          {day(x.co_latest)}
          {x.co_latest_doc ? (
            <>
              {" · "}
              <a href={DOC + x.co_latest_doc} target="_blank" rel="noreferrer">
                {x.co_latest_permit ?? "PDF"}
              </a>
            </>
          ) : x.co_latest_permit ? ` · ${x.co_latest_permit}` : null}
        </Row>
      )}
      {x.variances ? <Row label="Variances" c={c} k="certificates" f="variances">{`${num(x.variances)}, latest ${day(x.latest_variance)}`}</Row> : null}
      {x.denials ? <Row label="Refusals" c={c} k="certificates" f="denials">{num(x.denials)}</Row> : null}
    </dl>
  );
}
