---
title: Institutional buyers and owners
approved: true
approved_by: Ye Zhang (author), 2026-12-08
weights: none
summary: Who buys and who owns homes in Philadelphia and Allegheny County, from the counties' own parcel and deed records. Buyers and owners are sorted into people, companies, institutional owners (companies with 10 or more residential parcels in the county; 100 or more for large ones), lenders, and public or non-profit bodies; shares are of market sales of homes in 1–4 unit buildings and of those homes on the current roll.
---

# Institutional buyers and owners

**Status: approved by the author on 2026-12-08**, together with naming companies (never people) in the top-owners list.

**To publish:**
1. Set `approved: true` above.
2. Run `npm run content`.
3. Rebuild the release with `python pipeline/build_release.py`.

To look at the figures before approving, build a scratch release:
`python pipeline/build_release.py --states pa --release zz-owners --draft institutional-buyers`. A release built with
`--draft` says so, and `pipeline/publish_release.py` refuses to publish it.

## Where it applies

Philadelphia (city and county), Allegheny County (Pittsburgh), and the towns, ZIP codes and census tracts in them.
A ZIP code with less than half its land in one of the two counties gets no figures; one partly outside says how much
of its land the figures cover. Other places leave these values out.

## Sources

- **Philadelphia:** the Office of Property Assessment roll (owner names, mailing address, category, building code,
  location) and the Real Estate Transfer Tax records of deeds (grantees, grantors, consideration, deed and recording
  dates, OPA account), both from OpenDataPhilly through the city's Carto SQL API.
- **Allegheny County:** the Office of Property Assessments roll (owner class, tax status, use, mailing address for
  change notices) and the property sale transactions (every recorded deed with the assessor's sale validity code),
  both from WPRDC, with WPRDC's parcel centroids (March 2025) to place each parcel. The county leaves owner names out
  of its open data (County Ordinance 3478-07); see the Allegheny notes below.

Each parcel is placed in its tract, ZIP code (ZCTA) and town by its point.

## Homes counted

- **Homes in 1–4 unit buildings:** Philadelphia categories Single family and Multi family (condominium units
  included), leaving out multi-family parcels coded as apartment buildings of 5 or more units; Allegheny County uses
  Single family, Two, Three and Four family, Townhouse, Rowhouse and Condominium. Every share of sales and of the
  stock is of these.
- **Residential parcels** (for an owner's portfolio): the homes above plus apartment buildings and homes over shops
  (Philadelphia categories Mixed use and Apartments > 4 units; Allegheny apartment use codes and Office/apartments
  over).

## Market sales

A sale is one parcel in one deed. Counted:
- **Philadelphia:** documents of type Deed with a consideration of at least $1,000, leaving out transfers between
  related parties: the same name (or the same company name in another legal form) on both sides, or people sharing a
  surname at under half the assessed value. Miscellaneous deeds, deeds of the estate of the deceased, land bank,
  condemnation and adverse possession deeds are not sales. Deeds are matched to parcels by OPA account, else by
  address and unit (94% matched).
- **Allegheny County:** deeds with a price of at least $1,000 that the assessor codes as a valid sale, a multi-parcel
  sale, a sale with too short or long a time on the market, a new building not yet assessed, an estate sale, a bank's
  sale of a foreclosed home or a short sale (codes 0, 14, H, 16, 37, AA, DT, 27, 6, 19, BK, 33, 34). Family transfers,
  quit claims, corrective deeds, transfers between related companies, government, court and tax sales are not.
- **Sheriff's sales** (Philadelphia Sheriff's deeds; Allegheny sale code 1 or a sheriff deed) are counted apart and
  never in the market shares.

Dates are the date on the deed (the recording date when the deed date is missing or implausible). **The past 12
months** end a month before the last month of recordings that looks complete (at least 60% of the median month of
the year before), so deeds signed in the window have had time to be recorded. **Since 2021** runs from January 1,
2021 to the same end. The yearly series are calendar years from 2018 to the last full year, then the past 12 months.

## Who buys and who owns

Each owner and buyer is one of:
- **Public or non-profit:** governments and their agencies (city, county, Commonwealth, United States, housing and
  redevelopment authorities, land banks, school districts), churches and other religious bodies, universities,
  hospitals, foundations, community development corporations and land trusts.
- **Lender:** banks, mortgage companies and servicers, credit unions, Fannie Mae, Freddie Mac, HUD and VA (which take
  foreclosed homes), and trustees of mortgage trusts.
- **Company:** an LLC, corporation, partnership, limited company, business trust or a name with a business word
  (Holdings, Properties, Realty, Investments, Ventures, Capital, Group, Rentals, Homes, Apartments…) or a number. A
  self-directed retirement account held by a trust company counts as a company.
- **Person:** everyone else, including a decedent's estate, heirs, and a household's own trust (a trust named only for
  people, "Smith Family Trust", "John Smith Revocable Trust").

The order matters: lender and public words are checked before company words (a bank is also a corporation). A
name with LLC, LP or Ltd is a company even with a non-profit word in it. Names are written last name first, so in a
two-word name a listed word counts only in last place ("Grace Church", "Citizens Bank"; not "Church Allyson", a
person). The word lists are in `pipeline/realinsights/release/owners_names.py`. Philadelphia's roll cuts long names at 25 or 40
characters; a cut last word that begins a listed word is completed ("Housing Auth" → "Housing Authority"). A deed with
several grantees takes the type of its non-person grantee (public before lender before company when there are several).

**Owner groups.** A company's names are taken together when they match apart from punctuation and legal form (ABC
Homes LLC, ABC Homes Inc.), and when they share a main mailing address (the address on most of the name's parcels).
Each name links only through its own main address, so groups don't chain from address to address. An address that is
the main address of more than 25 names, holding fewer than 10 parcels per name on average, is treated as an agent's,
accountant's or manager's office and links nobody; registered-agent offices in Delaware never link anyone.

**Institutional owner:** a company group holding **10 or more residential parcels** in the county on the current roll,
or (Philadelphia) having bought 10 or more since 2018. **Large institutional owner: 100 or more.** A buyer is
institutional when its group is institutional now, so an investor that has since sold everything is not counted.

## The values

- Sales: market sales of 1–4 unit homes over the past 12 months and since 2021; sheriff's sales over the past 12
  months.
- Buyer shares (past 12 months and since 2021): bought by companies (any size); by institutional owners; by large
  institutional owners (since 2021); by private buyers, meaning people and companies under 10 parcels.
- Ownership of the 1–4 unit homes on the roll: by companies, by institutional owners, by large institutional owners.
- Absentee owners: the share of those homes whose mailing address on the roll is outside the county (Philadelphia: a
  ZIP code outside 191; Allegheny: a ZIP code with less than half its land in the county, other than Pittsburgh's
  152), and outside Pennsylvania.
- The largest institutional owners in Philadelphia, by residential parcels, with the names they hold them under and
  their purchases. **Naming rule (approved by the author):** only companies are named, as they appear on the public
  roll; a group whose name reads as a person's is skipped, and the site drops any list entry not marked as a company,
  so a person is never named. Allegheny County's owners are not named (its open data has no names).

**Thin data.** A share resting on fewer than 10 sales or homes is not given (too few cases). A share resting on fewer
than 30 sales (50 homes for ownership shares) is shown with a note to read it with care and is left out of screens and
rankings.

## Allegheny County notes

- Owner type is the county's own owner class: a "Regular" owner is a person; a "Corporation" is a company, or public
  or non-profit when the parcel is tax-exempt or mailed to the City-County Building. Banks and other lenders can't be
  told apart from other companies, so they count as companies.
- Without names, owner groups are companies sharing a mailing address (with its suite or mailbox number).
- Without buyer names, a sale's buyer type is the owner class on the **first county roll that records the sale** (the
  roll whose latest recording date or sale date for the parcel is that sale's). The rolls are the county's archived
  monthly rolls on WPRDC (2019-08 to 2019-11; 2020-01, -02, -03, -07, -08, -11), then today's. A sale no roll records
  (the parcel changed hands again before the next roll) takes today's owner only if nothing was recorded since;
  otherwise its buyer type is unknown. Typed this way: 95% of 2018 sales, 99% of 2019, 93% of 2020, then 76–94% for
  2021–2025 (no archived rolls after 2020-11) and 99% for the latest 12 months. 2018 sales wait up to 18 months for the
  first roll (2019-08), so quick resales are the ones missed there.
- A share whose sales were typed for under 95% says what part was, and a share for which that is under 75% is not given. The sales
  left untyped are mostly quick resales, often bought by investors, so company shares may read a little low where
  coverage is lowest (2021–2022).
- An owner group's size is the most residential parcels it held on any of these rolls, so an investor that held 10 or
  more in 2019–2020 and has since sold counts as institutional, like Philadelphia's "bought 10 or more since 2018".

## Limits

- Names are matched by rule, not by hand: some companies read as people and the reverse. A company's LLCs at different
  addresses under unrelated names stay separate, so the largest owners can be larger than shown.
- A property manager's address shared by many small owners is excluded from linking only when it serves more than 25
  of them; smaller management offices can join their clients into one group.
- Condominium units are separate parcels, so a building held as condos counts each unit.
