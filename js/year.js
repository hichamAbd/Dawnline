// Day and night through the year at one place: each civil day's sunrise to
// sunset, and the Islamic day (Maghrib to Maghrib), plus their yearly
// turning points.
import { sunDay, methodTimes } from "./prayer.js";
import { sunAltitude, RISE_SET_ALT } from "./astro.js";
import { zonedToUtc, offsetAt } from "./tz.js";

const DAY = 86400000;

export function addDays(ymd, n) {
  const d = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + n, 12));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}

// Sunrise to sunset. On the days the midnight sun begins and ends only one of
// the two exists: a sunrise that is never followed by a sunset opens the
// midnight sun (a full day); the first sunset after it closes it (the day ran
// from the solar midnight). At the edge of the polar night, where the sun only
// peeps out around noon, the half that exists is mirrored about noon.
function dayLength(day) {
  const { sunrise, sunset, start, end, noon, place } = day;
  const rise = Number.isFinite(sunrise), set = Number.isFinite(sunset);
  if (rise && set) return sunset - sunrise;
  const up = (t) => sunAltitude(t, place.lat, place.lon) > RISE_SET_ALT;
  if (rise) return up(end) ? DAY : Math.max(0, 2 * (noon - sunrise));
  if (set) return up(start) ? sunset - start : Math.max(0, 2 * (sunset - noon));
  return day.minAlt > RISE_SET_ALT ? DAY : 0; // midnight sun or polar night
}

// One entry per civil day from center - span to center + span (a year and a
// half each way, so the last and next yearly extremes are always in reach).
// dayLen: sunrise -> sunset (24 h under midnight sun, 0 in polar night).
// nightLen: sunset -> next sunrise.
// islDay: the Islamic day that ends at this day's Maghrib, counted from the
// evening before's Maghrib (real time elapsed, clock changes do not count).
// Every method puts Maghrib a fixed number of minutes after sunset, so this
// is sunset to sunset and the same for all of them. NaN without a sunset.
export function yearSeries(place, center, spec, method, highLat = "method", span = 560) {
  const out = [];
  let prevSunset = NaN;
  for (let i = -span - 1; i <= span; i++) {
    const ymd = addDays(center, i);
    const day = sunDay(place, ymd, spec);
    const t = methodTimes(method, day, highLat);
    const dayLen = dayLength(day);
    const nightLen = Number.isFinite(day.nightAfter) ? day.nightAfter : DAY - dayLen;
    const islDay = day.sunset - prevSunset;
    if (i >= -span) out.push({ i, ymd, day, times: t, dayLen, nightLen, islDay });
    prevSunset = day.sunset;
  }
  return out;
}

// Yearly turning points of series[key]: local maxima ("max") or minima
// ("min") over +-25 days, with ties and plateaus (midnight sun) merged into
// { from, to } index ranges. Points too close to the ends are dropped.
export function turningPoints(series, key, kind) {
  const v = series.map((s) => s[key]);
  const W = 25;
  const beats = kind === "max" ? (a, b) => a > b : (a, b) => a < b;
  const hits = [];
  for (let i = W; i < v.length - W; i++) {
    if (!Number.isFinite(v[i])) continue;
    let ok = true;
    for (let j = i - W; j <= i + W && ok; j++) if (j !== i && Number.isFinite(v[j]) && beats(v[j], v[i])) ok = false;
    if (ok) hits.push(i);
  }
  const groups = [];
  for (const i of hits) {
    const g = groups[groups.length - 1];
    if (g && i - g.to <= 1) g.to = i;
    else groups.push({ from: i, to: i });
  }
  // A real turning point stands out from the days just outside it; a flat
  // stretch inside the midnight sun or the polar night does not.
  const worse = (a, b) => Number.isFinite(a) && Number.isFinite(b) && beats(b, a);
  return groups.filter((g) => worse(v[g.from - 1], v[g.from]) && worse(v[g.to + 1], v[g.to]));
}

// The yearly extremes of series[key]: days whose value beats every other day
// within half a year either side (ties go to the earlier day), as { from, to }
// like turningPoints. Unlike day length, the Islamic day's length can have two
// peaks a year; this keeps only the year's real longest or shortest, and days
// next to a gap (no sunset) still count.
export function yearlyExtremes(series, key, kind, half = 182) {
  const v = series.map((s) => s[key]);
  const beats = kind === "max" ? (a, b) => a > b : (a, b) => a < b;
  const out = [];
  for (let i = half; i < v.length - half; i++) {
    if (!Number.isFinite(v[i])) continue;
    let ok = true;
    for (let j = i - half; j <= i + half && ok; j++) {
      if (j === i || !Number.isFinite(v[j])) continue;
      if (beats(v[j], v[i]) || (v[j] === v[i] && j < i)) ok = false;
    }
    if (ok) out.push({ from: i, to: i });
  }
  return out;
}

// The turning point covering index c (today), the last one before, the next after.
export function around(groups, c) {
  return {
    at: groups.find((g) => g.from <= c && c <= g.to) || null,
    past: [...groups].reverse().find((g) => g.to < c) || null,
    next: groups.find((g) => g.from > c) || null,
  };
}

// When the sun is up during one solar day (solar midnight to solar midnight),
// as [from, to] instants; null in the polar night. The same cases as
// dayLength: on the day the midnight sun begins the sun stays up to the end,
// on the day it ends it was up from the start, and at the edge of the polar
// night the half that exists is mirrored about noon.
export function daylight(day) {
  const { sunrise, sunset, start, end, noon, place } = day;
  const rise = Number.isFinite(sunrise), set = Number.isFinite(sunset);
  if (rise && set) return [sunrise, sunset];
  const up = (t) => sunAltitude(t, place.lat, place.lon) > RISE_SET_ALT;
  if (rise) return [sunrise, up(end) ? end : Math.max(sunrise, 2 * noon - sunrise)];
  if (set) return [up(start) ? start : Math.min(sunset, 2 * noon - sunset), sunset];
  return day.minAlt > RISE_SET_ALT ? [start, end] : null;
}

const isLeap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;

// Every civil day of a calendar year as a bar from 00:00 to 24:00 (the "Day
// by day" page). The bars are drawn at one offset for the whole year, the
// smallest the zone uses that year (its standard or winter time): the owner
// asked for clock changes such as summer time to be left out, as their jumps
// broke the curve. Returns { base, days } with base that offset (minutes east
// of UTC) and, for each day: segs, the minutes after midnight at the base
// offset when the sun is up, as [from, to] pairs (two when the sunset of the
// evening before comes after midnight, as in Iceland in June; [0, 1440] under
// the midnight sun; none in the polar night); rise and set, that date's sunrise
// and sunset on the real clock, in clock minutes (NaN when missing, above 1440
// when after midnight); off, the clock's offset that day; entry and prev, the
// yearSeries entries of the day and the day before (dayLen, nightLen...).
export function daylightYear(place, year, spec, method, highLat = "method") {
  const series = yearSeries(place, { y: year, m: 7, d: 2 }, spec, method, highLat, 185);
  const first = series.findIndex((e) => e.ymd.y === year && e.ymd.m === 1 && e.ymd.d === 1);
  const n = isLeap(year) ? 366 : 365;
  const offs = [];
  for (let k = 0; k < n; k++) {
    const { y, m, d } = series[first + k].ymd;
    offs.push(offsetAt(spec, zonedToUtc(spec, y, m, d, 12)));
  }
  const base = Math.min(...offs);
  const days = [];
  for (let k = 0; k < n; k++) {
    const i = first + k, e = series[i], { y, m, d } = e.ymd;
    const wall0 = Date.UTC(y, m - 1, d);
    const t0 = wall0 - base * 60000, t1 = t0 + DAY;
    const clock = (t) => (Number.isFinite(t) ? (t + offsetAt(spec, t) * 60000 - wall0) / 60000 : NaN);
    const segs = [];
    for (const j of [i - 1, i, i + 1]) {
      const iv = daylight(series[j].day);
      if (!iv) continue;
      const a = Math.max(iv[0], t0), b = Math.min(iv[1], t1);
      if (b > a) segs.push([(a - t0) / 60000, (b - t0) / 60000]);
    }
    // Neighbouring solar days meet at solar midnight: join what touches.
    segs.sort((p, q) => p[0] - q[0]);
    const merged = [];
    for (const g of segs) {
      const last = merged[merged.length - 1];
      if (last && g[0] - last[1] < 2) last[1] = Math.max(last[1], g[1]);
      else merged.push(g);
    }
    days.push({ ymd: e.ymd, entry: e, prev: series[i - 1], segs: merged, rise: clock(e.day.sunrise), set: clock(e.day.sunset), off: offs[k] });
  }
  return { base, days };
}
