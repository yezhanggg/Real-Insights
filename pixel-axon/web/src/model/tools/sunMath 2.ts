// Solar position and the clock, for the sun and shadow tool (plan.md, Spec F). Pure arithmetic, no three.js:
//  - the sun's azimuth and elevation from the NOAA Solar Calculator equations (Meeus, "Astronomical Algorithms"),
//    with atmospheric refraction, good to about a minute of time and a hundredth of a degree for 1900..2100;
//  - sunrise and sunset (the sun's upper limb on the horizon: zenith 90.833 degrees), as NOAA defines them;
//  - US Eastern time with daylight saving (the federal rule in force since 2007);
//  - the model box's latitude and longitude from its UTM origin (model.json origin_xy, EPSG:269xx or 326xx), and
//    the grid's meridian convergence, so "north" in the model (-Z, grid north) turns to true north.

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

export type Geo = {
  lat: number;
  lon: number;
  /** Meridian convergence, degrees: the angle from true north to grid north, clockwise. A true azimuth A points
   *  along the model's grid at A - convergence. */
  convergence: number;
};

// ------------------------------------------------------------------ where the box is

/** Latitude and longitude of a UTM point (NAD83 or WGS84; the two differ by about a metre, far below what the sun
 *  cares about). zone: 1..60, northern hemisphere. */
export function utmToGeo(easting: number, northing: number, zone: number): Geo {
  const a = 6378137;
  const f = 1 / 298.257222101;
  const k0 = 0.9996;
  const e2 = f * (2 - f);
  const ep2 = e2 / (1 - e2);
  const x = easting - 500000;
  const m = northing / k0;
  const mu = m / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const phi1 =
    mu +
    ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) +
    ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) +
    ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) +
    ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const s = Math.sin(phi1);
  const c = Math.cos(phi1);
  const t1 = Math.tan(phi1) ** 2;
  const c1 = ep2 * c * c;
  const n1 = a / Math.sqrt(1 - e2 * s * s);
  const r1 = (a * (1 - e2)) / (1 - e2 * s * s) ** 1.5;
  const d = x / (n1 * k0);
  const lat =
    phi1 -
    ((n1 * Math.tan(phi1)) / r1) *
      ((d * d) / 2 - ((5 + 3 * t1 + 10 * c1 - 4 * c1 * c1 - 9 * ep2) * d ** 4) / 24 + ((61 + 90 * t1 + 298 * c1 + 45 * t1 * t1 - 252 * ep2 - 3 * c1 * c1) * d ** 6) / 720);
  const lon0 = (zone * 6 - 183) * RAD;
  const lon = lon0 + (d - ((1 + 2 * t1 + c1) * d ** 3) / 6 + ((5 - 2 * c1 + 28 * t1 - 3 * c1 * c1 + 8 * ep2 + 24 * t1 * t1) * d ** 5) / 120) / c;
  const convergence = Math.atan(Math.tan(lon - lon0) * Math.sin(lat)) * DEG;
  return { lat: lat * DEG, lon: lon * DEG, convergence };
}

/** The model box's centre on the globe, from model.json (crs + origin_xy), or null when the crs is not UTM north. */
export function geoOf(info: { crs?: string; origin_xy?: [number, number] }): Geo | null {
  const m = /^EPSG:(?:269|326)(\d\d)$/.exec(info.crs ?? "");
  if (!m || !info.origin_xy) return null;
  const zone = +m[1];
  if (zone < 1 || zone > 60) return null;
  return utmToGeo(info.origin_xy[0], info.origin_xy[1], zone);
}

// ------------------------------------------------------------------ the clock (US Eastern)

/** "2026-06-21" -> [2026, 6, 21] */
export function ymd(date: string): [number, number, number] {
  const [y, m, d] = date.split("-").map(Number);
  return [y, m, d];
}
export const isoDate = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
export const validDate = (s: string | null | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T12:00:00Z"));

/** The nth Sunday of a month (UTC day of month). */
function nthSunday(y: number, m: number, n: number): number {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return 1 + ((7 - first) % 7) + 7 * (n - 1);
}

/** US Eastern UTC offset in minutes (-300 standard, -240 daylight) at a UTC instant. Daylight time runs from 2 AM on
 *  the second Sunday in March to 2 AM on the first Sunday in November. */
export function easternOffset(utcMs: number): number {
  const y = new Date(utcMs).getUTCFullYear();
  const start = Date.UTC(y, 2, nthSunday(y, 3, 2), 7); // 2 AM EST
  const end = Date.UTC(y, 10, nthSunday(y, 11, 1), 6); // 2 AM EDT
  return utcMs >= start && utcMs < end ? -240 : -300;
}

/** The UTC instant of a local clock time (minutes after midnight) on a date. The offset is the one at local noon:
 *  the clock changes at 2 AM, long before sunrise. */
export function localToUtc(date: string, minutes: number): number {
  const [y, m, d] = ymd(date);
  const noon = Date.UTC(y, m - 1, d, 17);
  const off = easternOffset(noon);
  return Date.UTC(y, m - 1, d) + (minutes - off) * 60000;
}

/** Today's date and the clock now, in Eastern time. */
export function easternNow(now = Date.now()): { date: string; minutes: number } {
  const off = easternOffset(now);
  const t = new Date(now + off * 60000);
  return { date: isoDate(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
}

/** Whether a date is in daylight saving time (for the clock label). */
export const isDaylightTime = (date: string) => easternOffset(localToUtc(date, 720)) === -240;

// ------------------------------------------------------------------ the sun (NOAA)

type Ephemeris = { decl: number; eqTime: number }; // degrees, minutes

function ephemeris(utcMs: number): Ephemeris {
  const jd = utcMs / 86400000 + 2440587.5;
  const t = (jd - 2451545) / 36525;
  const l0 = (((280.46646 + t * (36000.76983 + t * 0.0003032)) % 360) + 360) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const c = Math.sin(m * RAD) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m * RAD) * (0.019993 - 0.000101 * t) + Math.sin(3 * m * RAD) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const app = l0 + c - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const obliq0 = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60;
  const obliq = obliq0 + 0.00256 * Math.cos(omega * RAD);
  const decl = Math.asin(Math.sin(obliq * RAD) * Math.sin(app * RAD)) * DEG;
  const y = Math.tan((obliq / 2) * RAD) ** 2;
  const eqTime =
    4 *
    DEG *
    (y * Math.sin(2 * l0 * RAD) -
      2 * e * Math.sin(m * RAD) +
      4 * e * y * Math.sin(m * RAD) * Math.cos(2 * l0 * RAD) -
      0.5 * y * y * Math.sin(4 * l0 * RAD) -
      1.25 * e * e * Math.sin(2 * m * RAD));
  return { decl, eqTime };
}

function refraction(el: number): number {
  if (el > 85) return 0;
  const te = Math.tan(el * RAD);
  const arcsec = el > 5 ? 58.1 / te - 0.07 / te ** 3 + 0.000086 / te ** 5 : el > -0.575 ? 1735 + el * (-518.2 + el * (103.4 + el * (-12.79 + el * 0.711))) : -20.772 / te;
  return arcsec / 3600;
}

export type SunPos = {
  /** Degrees clockwise from true north. */
  az: number;
  /** Degrees above the horizon, with refraction (the sun as seen). */
  el: number;
};

/** The sun as seen from a place at a UTC instant. */
export function solarPosition(utcMs: number, lat: number, lon: number): SunPos {
  const { decl, eqTime } = ephemeris(utcMs);
  const d = new Date(utcMs);
  const utcMin = d.getUTCHours() * 60 + d.getUTCMinutes() + d.getUTCSeconds() / 60 + d.getUTCMilliseconds() / 60000;
  const tst = (((utcMin + eqTime + 4 * lon) % 1440) + 1440) % 1440;
  const ha = tst / 4 < 0 ? tst / 4 + 180 : tst / 4 - 180;
  const cz = Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(ha * RAD);
  const zen = Math.acos(Math.min(1, Math.max(-1, cz))) * DEG;
  const el0 = 90 - zen;
  const den = Math.cos(lat * RAD) * Math.sin(zen * RAD);
  let az: number;
  if (Math.abs(den) < 1e-9) az = 180;
  else {
    const ca = (Math.sin(lat * RAD) * Math.cos(zen * RAD) - Math.sin(decl * RAD)) / den;
    const a = Math.acos(Math.min(1, Math.max(-1, ca))) * DEG;
    az = ha > 0 ? (a + 180) % 360 : (540 - a) % 360;
  }
  return { az, el: el0 + refraction(el0) };
}

export type SunDay = {
  date: string;
  /** Local clock minutes after midnight. NaN when the sun neither rises nor sets (not at these latitudes). */
  sunrise: number;
  sunset: number;
  noon: number;
  /** Hours of daylight, sunrise to sunset. */
  length: number;
  /** The sun's height at solar noon, degrees. */
  noonEl: number;
};

/** Sunrise, solar noon and sunset on a date (NOAA: the upper limb on the horizon, refraction included). */
export function sunDay(date: string, geo: Pick<Geo, "lat" | "lon">): SunDay {
  const { lat, lon } = geo;
  const off = easternOffset(localToUtc(date, 720)) / 60; // hours
  // solar noon, refined once with the ephemeris at noon itself
  let noon = 720 - 4 * lon - ephemeris(localToUtc(date, 720)).eqTime + off * 60;
  const ephNoon = ephemeris(localToUtc(date, noon));
  noon = 720 - 4 * lon - ephNoon.eqTime + off * 60;
  const ha = (eph: Ephemeris) => {
    const x = Math.cos(90.833 * RAD) / (Math.cos(lat * RAD) * Math.cos(eph.decl * RAD)) - Math.tan(lat * RAD) * Math.tan(eph.decl * RAD);
    return x >= 1 || x <= -1 ? NaN : Math.acos(x) * DEG;
  };
  // each event with the ephemeris at its own moment (one refinement)
  const event = (sign: -1 | 1) => {
    const first = noon + sign * 4 * ha(ephNoon);
    if (Number.isNaN(first)) return NaN;
    const eph = ephemeris(localToUtc(date, first));
    return 720 - 4 * lon - eph.eqTime + off * 60 + sign * 4 * ha(eph);
  };
  const sunrise = event(-1);
  const sunset = event(1);
  return { date, sunrise, sunset, noon, length: (sunset - sunrise) / 60, noonEl: solarPosition(localToUtc(date, noon), lat, lon).el };
}

/** The sun at a local clock time on a date. */
export const sunAtClock = (date: string, minutes: number, geo: Pick<Geo, "lat" | "lon">) => solarPosition(localToUtc(date, minutes), geo.lat, geo.lon);

/** Unit vector toward the sun in the model frame (+X east, +Y up, -Z grid north): [x, y, z]. */
export function sunVector(sun: SunPos, geo: Pick<Geo, "convergence">): [number, number, number] {
  const az = (sun.az - geo.convergence) * RAD;
  const el = sun.el * RAD;
  const h = Math.cos(el);
  return [h * Math.sin(az), Math.sin(el), -h * Math.cos(az)];
}

// ------------------------------------------------------------------ words

/** "2:30 PM" from minutes after midnight, to the minute. */
export function clockLabel(minutes: number): string {
  if (!Number.isFinite(minutes)) return "–";
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  const h = Math.floor(m / 60);
  return `${((h + 11) % 12) + 1}:${String(m % 60).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

/** "9 h 25 min", "45 min", "0 h", rounded to the nearest `step` minutes. */
export function hoursLabel(hours: number, step = 5): string {
  if (!Number.isFinite(hours)) return "–";
  const total = Math.max(0, Math.round((hours * 60) / step) * step);
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (!h) return m ? `${m} min` : "0 h";
  return m ? `${h} h ${m} min` : `${h} h`;
}

const COMPASS = ["north", "north-northeast", "northeast", "east-northeast", "east", "east-southeast", "southeast", "south-southeast", "south", "south-southwest", "southwest", "west-southwest", "west", "west-northwest", "northwest", "north-northwest"];
/** The side of the sky an azimuth is on, in words (16 points). */
export const compassWord = (az: number) => COMPASS[Math.round((((az % 360) + 360) % 360) / 22.5) % 16];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** "Jun 21, 2026" */
export function dateLabel(date: string, year = true): string {
  const [y, m, d] = ymd(date);
  return `${MONTHS[m - 1]} ${d}${year ? `, ${y}` : ""}`;
}

/** Where the sun sits on a round dial of radius r: the rim is the horizon, the centre is overhead, north is up. */
export function dialPoint(az: number, el: number, r: number): { x: number; y: number } {
  const d = r * (1 - Math.min(90, Math.max(0, el)) / 90);
  const a = az * RAD;
  return { x: d * Math.sin(a), y: -d * Math.cos(a) };
}
