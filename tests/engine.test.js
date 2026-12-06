// Run with: node --test tests/
// Reference timetables (see CLAUDE.md). Tolerance ±1 minute unless noted.
import { test } from "node:test";
import assert from "node:assert/strict";
import { METHODS } from "../js/data/methods.js";
import { sunDay, methodTimes } from "../js/prayer.js";
import { hhmm, offsetAt, builtinOffset } from "../js/tz.js";

const M = Object.fromEntries(METHODS.map((m) => [m.id, m]));
const toMin = (s) => { const [h, m] = s.split(":").map(Number); return h * 60 + m; };
function near(actual, expected, tol, label) {
  let d = toMin(actual) - toMin(expected);
  if (d > 720) d -= 1440;
  if (d < -720) d += 1440;
  assert.ok(Math.abs(d) <= tol, `${label}: got ${actual}, expected ${expected} (±${tol})`);
}
function times(methodId, lat, lon, y, m, d, spec, highLat = "method") {
  const day = sunDay({ lat, lon }, { y, m, d }, spec);
  const t = methodTimes(M[methodId], day, highLat);
  return { t, day, f: (k) => hhmm(spec, t[k]) };
}

const MOROCCO = { zone: "Africa/Casablanca" };
const morocco = [
  ["Casablanca", 33.5731, -7.5898, ["05:32", "12:20", "15:07", "17:32", "18:49"]],
  ["Marrakech", 31.6295, -7.9811, ["05:31", "12:22", "15:12", "17:38", "18:52"]],
  ["Fès", 34.0331, -5.0003, ["05:22", "12:10", "14:55", "17:21", "18:37"]],
];
for (const [city, lat, lon, exp] of morocco) {
  test(`Morocco, ${city}, 16 Nov 2026`, () => {
    const { f } = times("morocco", lat, lon, 2026, 11, 16, MOROCCO);
    ["fajr", "dhuhr", "asr", "maghrib", "isha"].forEach((k, i) => near(f(k), exp[i], 1, `${city} ${k}`));
  });
}

test("Morocco is UTC+0 after 20 Sep 2026 02:00, whatever the phone's data says", () => {
  assert.equal(offsetAt(MOROCCO, Date.parse("2026-11-16T12:00:00Z")), 0);
  assert.equal(offsetAt(MOROCCO, Date.parse("2026-09-20T01:00:00Z")), 0);
});

const PARIS = { zone: "Europe/Paris" };
test("France 12°, Paris, 27 Oct 2026 (UTC+1)", () => {
  const { f } = times("france12", 48.8534, 2.3488, 2026, 10, 27, PARIS);
  const exp = { fajr: "06:20", sunrise: "07:29", dhuhr: "12:34", asr: "15:11", maghrib: "17:39", isha: "18:48" };
  for (const k in exp) near(f(k), exp[k], 1, k);
});

test("Paris, 15 Jul 2026 (UTC+2): 12° and 18° with the angle-based rule", () => {
  const a = times("france12", 48.8534, 2.3488, 2026, 7, 15, PARIS);
  near(a.f("fajr"), "04:27", 1, "12° fajr");
  near(a.f("isha"), "23:25", 1, "12° isha");
  const b = times("karachi", 48.8534, 2.3488, 2026, 7, 15, PARIS);
  near(hhmm(PARIS, b.t.est.fajr.raw), "03:04", 1, "18° raw fajr");
  near(hhmm(PARIS, b.t.est.isha.raw), "00:46", 1, "18° raw isha");
  near(b.f("fajr"), "03:35", 1, "18° angle-based fajr");
  near(b.f("isha"), "00:18", 1, "18° angle-based isha");
  assert.ok(b.t.est.fajr && b.t.est.isha, "both marked estimated");
});

test("Umm al-Qura, Makkah, 6 Nov 2026 (UTC+3)", () => {
  const { f, t } = times("ummalqura", 21.4225, 39.8262, 2026, 11, 6, { zone: "Asia/Riyadh" });
  const exp = { fajr: "05:08", sunrise: "06:26", dhuhr: "12:04", asr: "15:19", maghrib: "17:42", isha: "19:12" };
  for (const k in exp) near(f(k), exp[k], 1, k);
  near(hhmm({ zone: "Asia/Riyadh" }, t.asrHanafi), "16:06", 1, "hanafi asr");
});

test("Diyanet, Kütahya, 27 Jul 2026 (UTC+3), ±2 min", () => {
  const { f } = times("diyanet", 39.4167, 29.9833, 2026, 7, 27, { zone: "Europe/Istanbul" });
  const exp = ["04:06", "05:48", "13:12", "17:05", "20:25", "22:01"];
  ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"].forEach((k, i) => near(f(k), exp[i], 2, k));
});

// ---------- longer checks against whole published timetables ----------
import fs from "node:fs";
import * as A from "../js/astro.js";
const fixture = (f) => JSON.parse(fs.readFileSync(new URL(`./data/${f}`, import.meta.url)));

test("Diyanet, Kütahya: every day of 2026 within 2 minutes", () => {
  const data = fixture("diyanet-kutahya-2026.json");
  const spec = { zone: "Europe/Istanbul" };
  for (const r of data.rows) {
    const [dd, mm, yy] = r[0].split(".").map(Number);
    const t = methodTimes(M.diyanet, sunDay(data.place, { y: yy, m: mm, d: dd }, spec));
    ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"].forEach((k, i) => near(hhmm(spec, t[k]), r[i + 1], 2, `${r[0]} ${k}`));
  }
});

for (const f of ["gmp-ramadan-2026.json", "gmp-november-2026.json"]) {
  test(`Grande Mosquée de Paris, its own timetable (${f})`, () => {
    const data = fixture(f);
    for (const r of data.rows) {
      const [y, m, d] = r.date.split("-").map(Number);
      const t = methodTimes(M.gmp, sunDay(data.place, { y, m, d }, PARIS));
      for (const k of ["sunrise", "dhuhr", "asr", "maghrib", "isha"]) near(hhmm(PARIS, t[k]), r[k], 1, `${r.date} ${k}`);
      // No published Fajr angle: 16° fits both timetables within 3 minutes.
      near(hhmm(PARIS, t.fajr), r.fajr, 3, `${r.date} fajr`);
    }
  });
}

test("Morocco, Casablanca, whole November 2026 timetable (all six times)", () => {
  const data = fixture("morocco-casablanca-2026-11.json");
  for (const r of data.rows) {
    const [y, m, d] = r.date.split("-").map(Number);
    const t = methodTimes(M.morocco, sunDay(data.place, { y, m, d }, MOROCCO));
    for (const k of ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"]) near(hhmm(MOROCCO, t[k]), r[k], 1, `${r.date} ${k}`);
  }
});

test("No 18° twilight: Paris 12-30 June 2026, Lille 28 May-16 July", () => {
  const no18 = (lat, lon, y, m, d, dir) => {
    const day = sunDay({ lat, lon }, { y, m, d }, PARIS);
    return !Number.isFinite(A.timeAtAltitude(day.noon, -18, lat, lon, dir));
  };
  // Paris: evenings 12-29 June have no 18° dusk, mornings 13-30 June no 18° dawn.
  assert.ok(!no18(48.8566, 2.3522, 2026, 6, 11, 1) && no18(48.8566, 2.3522, 2026, 6, 12, 1));
  assert.ok(no18(48.8566, 2.3522, 2026, 6, 30, -1) && !no18(48.8566, 2.3522, 2026, 7, 1, -1));
  // Lille: mornings 28 May-16 July have no 18° dawn.
  assert.ok(!no18(50.6292, 3.0573, 2026, 5, 27, -1) && no18(50.6292, 3.0573, 2026, 5, 28, -1));
  assert.ok(no18(50.6292, 3.0573, 2026, 7, 16, -1) && !no18(50.6292, 3.0573, 2026, 7, 17, -1));
});

test("Umm al-Qura: Isha 120 min after Maghrib in Ramadan (20 Feb 2027)", () => {
  const { t } = times("ummalqura", 21.4225, 39.8262, 2027, 2, 20, { zone: "Asia/Riyadh" });
  assert.equal(t.ishaFixed, 120);
  const { t: t2 } = times("ummalqura", 21.4225, 39.8262, 2026, 11, 6, { zone: "Asia/Riyadh" });
  assert.equal(t2.ishaFixed, 90);
});

test("Istanbul 2021 keeps the one-third rule (L'Aigle, 28 Jul 2026)", () => {
  const { f, t } = times("istanbul", 48.7656, 0.6286, 2026, 7, 28, PARIS);
  near(f("fajr"), "03:53", 1, "fajr");
  near(f("isha"), "00:00", 1, "isha");
  assert.equal(t.est.fajr, null);
  const june = times("istanbul", 48.8534, 2.3488, 2026, 6, 21, PARIS);
  assert.equal(june.t.est.fajr.rule, "third");
});

test("Midnight sun: Tromsø, 21 June, no crash and no Fajr or Isha", () => {
  const { t } = times("mwl", 69.6496, 18.956, 2026, 6, 21, { zone: "Europe/Oslo" });
  assert.ok(t.polar);
  assert.ok(Number.isFinite(t.dhuhr));
});

test("A fixed time-zone override wins over the zone's own data", () => {
  assert.equal(offsetAt({ fixed: 180 }, Date.parse("2026-11-20T12:00:00Z")), 180);
  assert.equal(offsetAt({ zone: "Europe/Paris" }, Date.parse("2026-07-15T12:00:00Z")), 120);
  assert.equal(offsetAt({ zone: "Europe/Paris" }, Date.parse("2026-11-20T12:00:00Z")), 60);
});

test("Greenland moves to -03/-02 on 31 Oct 2027 (01:00 UTC), keeping EU summer time", () => {
  const at = (z, s) => offsetAt({ zone: z }, Date.parse(s));
  for (const z of ["America/Nuuk", "America/Scoresbysund"]) {
    assert.equal(at(z, "2027-10-31T00:59:00Z"), builtinOffset(z, Date.parse("2027-10-31T00:59:00Z")), `${z} before: phone data`);
    assert.equal(at(z, "2027-10-31T01:00:00Z"), -180, z);
    assert.equal(at(z, "2028-03-26T00:59:00Z"), -180, z);
    assert.equal(at(z, "2028-03-26T01:00:00Z"), -120, z);
    assert.equal(at(z, "2028-10-29T01:00:00Z"), -180, z);
    assert.equal(at(z, "2037-07-01T12:00:00Z"), -120, z);
  }
  assert.equal(at("America/Thule", "2028-01-15T12:00:00Z"), builtinOffset("America/Thule", Date.parse("2028-01-15T12:00:00Z")));
});

// ---------- named moments and typed angles ----------
import { sunMoments, timesAtAltitude } from "../js/prayer.js";

test("Named moments: sunrise and sunset match the day, every crossing is at its angle", () => {
  const day = sunDay({ lat: 48.8534, lon: 2.3488 }, { y: 2026, m: 10, d: 27 }, PARIS);
  const ms = sunMoments(day);
  const find = (name) => ms.find((m) => m.name === name);
  assert.equal(find("Sunrise").t, day.sunrise);
  assert.equal(find("Sunset").t, day.sunset);
  assert.equal(find("Solar noon").t, day.noon);
  for (const m of ms.filter((m) => m.angle && m.angle !== 0.833)) {
    const alt = A.sunAltitude(m.t, 48.8534, 2.3488);
    assert.ok(Math.abs(alt + m.angle) < 0.02, `${m.name}: ${alt}`);
  }
  // in time order, morning crossings before noon, evening ones after
  for (let i = 1; i < ms.length; i++) assert.ok(ms[i].t >= ms[i - 1].t);
  near(hhmm(PARIS, find("Nautical dawn · 12°").t), "06:20", 1, "12° dawn = France 12° Fajr");
});

test("Typed angle: rising and setting times, and unreachable angles", () => {
  const day = sunDay({ lat: 48.8566, lon: 2.3522 }, { y: 2026, m: 6, d: 21 }, PARIS);
  const below18 = timesAtAltitude(day, -18);
  assert.ok(!Number.isFinite(below18.rising) && !Number.isFinite(below18.setting), "Paris never reaches -18° on 21 June");
  const above60 = timesAtAltitude(day, 60);
  assert.ok(Number.isFinite(above60.rising) && Number.isFinite(above60.setting) && above60.rising < above60.setting);
  const above70 = timesAtAltitude(day, 70);
  assert.ok(!Number.isFinite(above70.rising), "the sun stays below 70°");
});

// ---------- day and night through the year ----------
import { yearSeries, turningPoints, yearlyExtremes, around } from "../js/year.js";

test("Year turning points: solstices in Paris, Sydney reversed, Tromsø midnight sun and polar night", () => {
  const ymdStr = (s, i) => `${s[i].ymd.y}-${s[i].ymd.m}-${s[i].ymd.d}`;
  const check = (lat, lon, zone, ymd, expect) => {
    const s = yearSeries({ lat, lon }, ymd, { zone }, M.mwl);
    const c = s.findIndex((e) => e.i === 0);
    const mx = around(turningPoints(s, "dayLen", "max"), c), mn = around(turningPoints(s, "dayLen", "min"), c);
    return { s, c, mx, mn, str: (g) => g && (g.from === g.to ? ymdStr(s, g.from) : `${ymdStr(s, g.from)}..${ymdStr(s, g.to)}`) };
  };
  let r = check(48.8566, 2.3522, "Europe/Paris", { y: 2026, m: 11, d: 23 });
  assert.equal(r.str(r.mx.past), "2026-6-21");
  assert.equal(r.str(r.mn.next), "2026-12-21");
  assert.ok(r.s[r.c].dayLen < r.s[r.c - 1].dayLen, "days shrinking in November");
  r = check(48.8566, 2.3522, "Europe/Paris", { y: 2026, m: 12, d: 21 });
  assert.equal(r.str(r.mn.at), "2026-12-21", "21 December is the shortest day");
  r = check(-33.8688, 151.2093, "Australia/Sydney", { y: 2026, m: 11, d: 23 });
  assert.equal(r.str(r.mx.next), "2026-12-22");
  r = check(69.6496, 18.956, "Europe/Oslo", { y: 2026, m: 11, d: 23 });
  assert.equal(r.str(r.mx.past), "2026-5-18..2026-7-25", "midnight sun");
  assert.equal(r.str(r.mn.next), "2026-11-28..2027-1-14", "polar night (on 27 Nov the sun still peeps out at noon)");
  // The days the midnight sun begins and ends are not turning points of their own.
  r = check(69.6496, 18.956, "Europe/Oslo", { y: 2027, m: 6, d: 15 });
  assert.equal(r.str(r.mx.at), "2027-5-18..2027-7-25", "midnight sun now");
  assert.equal(r.str(r.mn.next), "2027-11-28..2028-1-14", "next shortest day: the polar night, not the end of the midnight sun");
  const jul26 = r.s.find((e) => e.ymd.m === 7 && e.ymd.d === 26 && e.ymd.y === 2027);
  assert.ok(jul26.dayLen > 23 * 3600000 && jul26.dayLen < 86400000, "first sunset after the midnight sun: almost a full day");
});

test("Islamic day: Maghrib to Maghrib, the same for every method, real time across a clock change", () => {
  const P = { lat: 48.8566, lon: 2.3522 }, ymd = { y: 2026, m: 11, d: 24 }, zone = { zone: "Europe/Paris" };
  const a = yearSeries(P, ymd, zone, M.france12), b = yearSeries(P, ymd, zone, M.gmp), d = yearSeries(P, ymd, zone, M.morocco);
  const c = a.findIndex((e) => e.i === 0);
  for (const s of [a, b, d]) assert.ok(Math.abs(s[c].islDay - (s[c].times.maghrib - s[c - 1].times.maghrib)) < 1, "Maghrib to Maghrib");
  assert.ok(Math.abs(a[c].islDay - b[c].islDay) < 1 && Math.abs(a[c].islDay - d[c].islDay) < 1, "same length for every method");
  const dev = (e) => (e.islDay - 86400000) / 1000;
  assert.ok(Math.abs(dev(a[c]) + 51.4) < 1, `24 Nov 2026: 24 h - 51 s (got ${dev(a[c])})`);
  const dst = a.find((e) => e.ymd.y === 2027 && e.ymd.m === 3 && e.ymd.d === 28);
  assert.ok(Math.abs(dev(dst) - 90) < 2, `clocks go forward on 28 Mar 2027, the Islamic day still lasts 24 h + 1.5 min (got ${dev(dst)} s)`);
});

test("Islamic day: longest and shortest of the year (Paris, Casablanca with two peaks, Tromsø)", () => {
  const ymdStr = (s, g) => g && `${s[g.from].ymd.y}-${s[g.from].ymd.m}-${s[g.from].ymd.d}`;
  const dev = (s, g) => (s[g.from].islDay - 86400000) / 1000;
  const run = (lat, lon, zone, ymd) => {
    const s = yearSeries({ lat, lon }, ymd, { zone }, M.mwl);
    const c = s.findIndex((e) => e.i === 0);
    return { s, c, mx: around(yearlyExtremes(s, "islDay", "max"), c), mn: around(yearlyExtremes(s, "islDay", "min"), c) };
  };
  let r = run(48.8566, 2.3522, "Europe/Paris", { y: 2026, m: 11, d: 24 });
  assert.equal(ymdStr(r.s, r.mx.next), "2027-2-9");
  assert.ok(Math.abs(dev(r.s, r.mx.next) - 99.4) < 1, "longest: 24 h + 1 min 39 s");
  assert.equal(ymdStr(r.s, r.mn.next), "2027-9-20");
  assert.ok(Math.abs(dev(r.s, r.mn.next) + 128) < 1, "shortest: 24 h - 2 min 8 s");
  assert.equal(ymdStr(r.s, r.mn.past), "2026-9-20");
  // The day after the peak: the next one is a year away, not tomorrow.
  r = run(48.8566, 2.3522, "Europe/Paris", { y: 2027, m: 2, d: 10 });
  assert.equal(ymdStr(r.s, r.mx.past), "2027-2-9");
  assert.equal(ymdStr(r.s, r.mx.next), "2028-2-9");
  r = run(48.8566, 2.3522, "Europe/Paris", { y: 2027, m: 2, d: 9 });
  assert.equal(ymdStr(r.s, r.mx.at), "2027-2-9", "today is the longest");
  // Casablanca has a second, lower peak in May: only January's counts.
  r = run(33.5731, -7.5898, "Africa/Casablanca", { y: 2026, m: 11, d: 24 });
  assert.equal(turningPoints(r.s, "islDay", "max").filter((g) => g.from > r.c && g.from <= r.c + 365).length, 2, "two peaks a year");
  assert.equal(ymdStr(r.s, r.mx.next), "2027-1-28");
  assert.ok(Math.abs(dev(r.s, r.mx.next) - 58.6) < 1);
  assert.equal(ymdStr(r.s, r.mn.next), "2027-9-20");
  // Tromsø: no Maghrib under the midnight sun or the polar night, the extremes sit at their edges.
  r = run(69.6496, 18.956, "Europe/Oslo", { y: 2026, m: 11, d: 24 });
  assert.ok(r.s.filter((e) => e.ymd.y === 2027 && e.ymd.m === 6).every((e) => !Number.isFinite(e.islDay)), "no Maghrib in June");
  assert.equal(ymdStr(r.s, r.mx.next), "2027-5-17");
  assert.ok(dev(r.s, r.mx.next) > 15 * 60, "the last sunsets before the midnight sun come much later each evening");
});

// ---------- solar midnight and the night in thirds ----------
import { nightThirds, thirdAt } from "../js/prayer.js";

test("Solar midnight: the two ends of the day shown, the sun at its lowest, days touching", () => {
  const place = { lat: 48.8534, lon: 2.3488 };
  const day = sunDay(place, { y: 2026, m: 12, d: 6 }, PARIS);
  const ms = sunMoments(day);
  assert.equal(ms[0].name, "Solar midnight");
  assert.equal(ms[0].t, day.start);
  assert.equal(ms[ms.length - 1].name, "Solar midnight");
  assert.equal(ms[ms.length - 1].t, day.end);
  for (const t of [day.start, day.end]) {
    const alt = A.sunAltitude(t, place.lat, place.lon);
    for (const dt of [-20, 20]) assert.ok(A.sunAltitude(t + dt * 60000, place.lat, place.lon) > alt - 0.001, "lowest point");
  }
  near(hhmm(PARIS, day.start), "00:41", 1, "Paris solar midnight, 6 Dec");
  const next = sunDay(place, { y: 2026, m: 12, d: 7 }, PARIS);
  assert.ok(Math.abs(next.start - day.end) < 60000, "one day ends where the next begins");
});

test("Night in thirds: Maghrib to Fajr in three equal parts (Paris, France 12°, 6 Dec 2026)", () => {
  const place = { lat: 48.8534, lon: 2.3488 };
  const prev = methodTimes(M.france12, sunDay(place, { y: 2026, m: 12, d: 5 }, PARIS));
  const today = methodTimes(M.france12, sunDay(place, { y: 2026, m: 12, d: 6 }, PARIS));
  const b = nightThirds(prev.maghrib, today.fajr);
  assert.equal(b.length, 4);
  assert.equal(b[0], prev.maghrib);
  assert.equal(b[3], today.fajr);
  assert.ok(Math.abs((b[1] - b[0]) - (b[2] - b[1])) < 1 && Math.abs((b[3] - b[2]) - (b[2] - b[1])) < 1, "equal thirds");
  const at = (s) => { // local time on 6 Dec (UTC+1)
    const [h, m] = s.split(":").map(Number);
    return Date.UTC(2026, 11, 6, h - 1, m);
  };
  const nights = [b, nightThirds(today.maghrib, NaN)];
  assert.equal(thirdAt(at("05:30"), nights).third, 3);
  assert.equal(thirdAt(at("00:30"), nights).third, 2);
  assert.equal(thirdAt(b[0], nights).third, 1, "Maghrib opens the 1st third");
  assert.equal(thirdAt(at("12:00"), nights), null, "daytime");
  assert.equal(thirdAt(today.fajr, nights), null, "the night ends at Fajr");
  // A deeper Fajr angle (MWL 18°) ends the night earlier, so every third comes earlier.
  const mwl = nightThirds(methodTimes(M.mwl, sunDay(place, { y: 2026, m: 12, d: 5 }, PARIS)).maghrib,
    methodTimes(M.mwl, sunDay(place, { y: 2026, m: 12, d: 6 }, PARIS)).fajr);
  for (const k of [1, 2, 3]) assert.ok(mwl[k] < b[k], `boundary ${k} earlier with 18°`);
  assert.equal(nightThirds(NaN, today.fajr), null);
  assert.equal(nightThirds(today.fajr, prev.maghrib), null, "no night when Fajr is not after Maghrib");
});

test("Night in thirds: none under the midnight sun (Tromsø, 21 June)", () => {
  const place = { lat: 69.6496, lon: 18.956 };
  const spec = { zone: "Europe/Oslo" };
  const t = methodTimes(M.mwl, sunDay(place, { y: 2026, m: 6, d: 21 }, spec));
  const t2 = methodTimes(M.mwl, sunDay(place, { y: 2026, m: 6, d: 22 }, spec));
  assert.equal(nightThirds(t.maghrib, t2.fajr), null);
});

// ---------- day by day: one bar per day, 00:00 to 24:00 ----------
import { daylightYear } from "../js/year.js";

const clockOf = (min) => `${String(Math.floor(Math.round(min) / 60) % 24).padStart(2, "0")}:${String(Math.round(min) % 60).padStart(2, "0")}`;

test("Day by day: Paris 2026, one bar a day at UTC+1 all year, smooth across the clock changes", () => {
  const { base, days: ys } = daylightYear({ lat: 48.8534, lon: 2.3488 }, 2026, PARIS, M.france12);
  assert.equal(base, 60, "drawn at winter time");
  assert.equal(ys.length, 365);
  assert.deepEqual(ys[0].ymd, { y: 2026, m: 1, d: 1 });
  assert.deepEqual(ys[364].ymd, { y: 2026, m: 12, d: 31 });
  for (const x of ys) {
    assert.equal(x.segs.length, 1, `${x.ymd.m}/${x.ymd.d}`);
    near(clockOf(x.segs[0][0]), hhmm({ fixed: 60 }, x.entry.day.sunrise), 1, `${x.ymd.m}/${x.ymd.d} sunrise`);
    near(clockOf(x.segs[0][1]), hhmm({ fixed: 60 }, x.entry.day.sunset), 1, `${x.ymd.m}/${x.ymd.d} sunset`);
    near(clockOf(x.rise), hhmm(PARIS, x.entry.day.sunrise), 1, `${x.ymd.m}/${x.ymd.d} sunrise on the clock`);
  }
  const at = (m, d) => ys.findIndex((x) => x.ymd.m === m && x.ymd.d === d);
  // The bars never jump, clock changes included...
  for (let i = 1; i < ys.length; i++) {
    for (const k of [0, 1]) assert.ok(Math.abs(ys[i].segs[0][k] - ys[i - 1].segs[0][k]) < 4, `${ys[i].ymd.m}/${ys[i].ymd.d}`);
  }
  // ...while the times written follow the clock: forward on 29 March, back on 25 October.
  const jump = (m, d) => ys[at(m, d)].rise - ys[at(m, d) - 1].rise;
  assert.ok(jump(3, 29) > 55 && jump(3, 29) < 60, `29 Mar: ${jump(3, 29)}`);
  assert.ok(jump(10, 25) < -57 && jump(10, 25) > -62, `25 Oct: ${jump(10, 25)}`);
  assert.equal(ys[at(3, 28)].off, 60);
  assert.equal(ys[at(3, 29)].off, 120);
  assert.equal(ys[at(10, 24)].off, 120);
  assert.equal(ys[at(10, 25)].off, 60);
  assert.equal(daylightYear({ lat: 48.8534, lon: 2.3488 }, 2028, PARIS, M.france12).days.length, 366, "leap year");
});

test("Day by day: Casablanca 2026 drawn at UTC+0, smooth through Ramadan and 20 Sep", () => {
  const { base, days: ys } = daylightYear({ lat: 33.5731, lon: -7.5898 }, 2026, MOROCCO, M.morocco);
  assert.equal(base, 0);
  for (let i = 1; i < ys.length; i++) {
    for (const k of [0, 1]) assert.ok(Math.abs(ys[i].segs[0][k] - ys[i - 1].segs[0][k]) < 3, `${ys[i].ymd.m}/${ys[i].ymd.d}`);
  }
  const i = ys.findIndex((x) => x.ymd.m === 9 && x.ymd.d === 20);
  // Morocco's clock goes back an hour on 20 Sep 2026: the written sunrise jumps.
  const d = ys[i].rise - ys[i - 1].rise;
  assert.ok(d < -58 && d > -61, `sunrise moved ${d} min`);
  near(clockOf(ys[i].rise), "06:17", 1, "sunrise 20 Sep");
  assert.equal(ys[i - 1].off, 60);
  assert.equal(ys[i].off, 0);
});

test("Day by day: each date's Islamic day runs from the Maghrib before it to its own (Paris 2026)", () => {
  const DAY = 86400000;
  const { days } = daylightYear({ lat: 48.8534, lon: 2.3488 }, 2026, PARIS, M.france12);
  const at = (m, d) => days.find((x) => x.ymd.m === m && x.ymd.d === d);
  // Monday 20 April begins at Sunday 19 April's Maghrib and ends at its own.
  const mon = at(4, 20);
  assert.equal(mon.prev.ymd.d, 19);
  assert.equal(mon.entry.islDay, mon.entry.times.maghrib - mon.prev.times.maghrib);
  assert.equal(mon.entry.islDay, mon.entry.day.sunset - mon.prev.day.sunset, "the same for every method");
  // 1 January counts from 31 December of the year before.
  assert.ok(Number.isFinite(days[0].entry.islDay) && Math.abs(days[0].entry.islDay - DAY) < 60000);
  // Real time across the clock change: about 24 h + 1.5 min, not 25 h.
  const mar29 = at(3, 29).entry.islDay - DAY;
  assert.ok(mar29 > 60000 && mar29 < 120000, `29 Mar: ${mar29 / 1000} s`);
  // The year's shortest and longest, as on the Day and night page.
  let lo = days[0], hi = days[0];
  for (const x of days) {
    if (x.entry.islDay < lo.entry.islDay) lo = x;
    if (x.entry.islDay > hi.entry.islDay) hi = x;
  }
  assert.deepEqual([lo.ymd.m, lo.ymd.d], [9, 20], "shortest on 20 Sep");
  assert.ok(Math.abs(lo.entry.islDay - (DAY - 128000)) < 1500, `shortest ${(lo.entry.islDay - DAY) / 1000} s`);
  assert.ok(hi.ymd.m === 2 && hi.ymd.d >= 2 && hi.ymd.d <= 17, `longest on ${hi.ymd.d}/${hi.ymd.m}`);
  assert.ok(Math.abs(hi.entry.islDay - (DAY + 99000)) < 1500, `longest +${(hi.entry.islDay - DAY) / 1000} s`);
});

test("Day by day: sunset after midnight (Reykjavík, June), midnight sun and polar night (Tromsø)", () => {
  const rk = daylightYear({ lat: 64.1466, lon: -21.9426 }, 2026, { zone: "Atlantic/Reykjavik" }, M.mwl).days;
  const jun21 = rk.find((x) => x.ymd.m === 6 && x.ymd.d === 21);
  assert.equal(jun21.segs.length, 2, "the evening before's sunset, then the day's sunrise");
  assert.equal(jun21.segs[0][0], 0);
  assert.ok(jun21.segs[0][1] > 0 && jun21.segs[0][1] < 15, `${jun21.segs[0][1]}`);
  assert.equal(jun21.segs[1][1], 1440);
  assert.ok(jun21.set > 1440, "its own sunset comes after midnight");
  const tr = daylightYear({ lat: 69.6496, lon: 18.956 }, 2026, { zone: "Europe/Oslo" }, M.mwl).days;
  const day = (m, d) => tr.find((x) => x.ymd.m === m && x.ymd.d === d);
  assert.deepEqual(day(6, 21).segs, [[0, 1440]], "midnight sun: a full bar");
  assert.deepEqual(day(12, 21).segs, [], "polar night: no daylight");
  assert.ok(day(1, 20).segs.length === 1 && day(1, 20).segs[0][1] - day(1, 20).segs[0][0] < 180, "the sun back for a little while around noon");
  for (const x of tr) for (const [a, b] of x.segs) assert.ok(a >= 0 && b <= 1440 && b > a, `${x.ymd.m}/${x.ymd.d}`);
});
