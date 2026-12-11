// Dawnline: main screen, sheets, settings and first launch.
import { METHODS, HIGH_LAT_RULES, REGION_DEFAULTS, CONTINENT_DEFAULTS, RULES_UPDATED } from "./data/methods.js";
import { TZ_RULES_UPDATED, COUNTRY_ZONES } from "./data/timezones.js";
import { EXPLAIN, PRAYERS_GUIDE } from "./data/explain.js";
import { sunDay, methodTimes, PRAYERS, PRAYER_NAMES, sunMoments, timesAtAltitude, nightThirds, thirdAt } from "./prayer.js";
import { hhmm, offsetAt, offsetLabel, localParts, zonedToUtc, hijriLabel, ymdOf } from "./tz.js";
import { yearSeries, turningPoints, yearlyExtremes, around, daylightYear } from "./year.js";
import { sunAltitude } from "./astro.js";
import { drawGraph, drawSun, drawAxis, drawNight, drawBars, drawMoments, drawPrayerDiagram, drawYearChart, drawIslamicDayChart, placeNowLine, WINDOW_COLORS, xOf, tOf, drawDayBars, moonBig, moonSmall } from "./graph.js";
import { moonAt, lunation, moonRiseSet, phaseName, phaseInstant, PHASES, crescent } from "./moon.js";
import { skyFor } from "./sky.js";
import { loadGeo, describePlace, zoneFor } from "./geo.js";
import { mountMap } from "./map.js";

const KEY = "dawnline-settings";
const MIN = 60000;
const DAY = 86400000;
const GRAPH_H = 250;
const AXIS_H = 40;
const NIGHT_H = 62;
const $ = (id) => document.getElementById(id);
const byId = Object.fromEntries(METHODS.map((m) => [m.id, m]));
const darkQuery = matchMedia("(prefers-color-scheme: dark)");

// ---------- settings (place, favourite, summer rule, time-zone override) ----------
function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    if (s && s.place && byId[s.fav]) return { highLat: "method", tz: "auto", ...s };
  } catch {}
  return { place: null, fav: "france12", highLat: "method", tz: "auto" };
}
function saveSettings() {
  try {
    const { place, fav, highLat, tz } = state.settings;
    localStorage.setItem(KEY, JSON.stringify({ place, fav, highLat, tz }));
  } catch {}
}

const state = {
  settings: loadSettings(),
  live: true,
  cursor: Date.now(),
  ymd: null,
  day: null,
  rows: [],
  hits: [],
  names: [],
  moments: [],
  markers: [],
  labels: [],
  width: 0,
};

function spec() {
  const { tz, place } = state.settings;
  if (tz && tz.startsWith("zone:")) return { zone: tz.slice(5) };
  if (tz && tz.startsWith("fixed:")) return { fixed: +tz.slice(6) };
  if (place && place.zone) return place.zone;
  return { zone: "UTC" };
}
const fmt = (t) => hhmm(spec(), t);

// ---------- days ----------
const addDays = (ymd, n) => {
  const d = new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d + n, 12));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
};
const sameYmd = (a, b) => a && b && a.y === b.y && a.m === b.m && a.d === b.d;

// The day whose window (solar midnight to solar midnight) holds instant t.
function dayFor(t) {
  const p = localParts(spec(), t);
  let ymd = { y: p.y, m: p.m, d: p.d };
  let day = sunDay(state.settings.place, ymd, spec());
  if (t < day.start) { ymd = addDays(ymd, -1); day = sunDay(state.settings.place, ymd, spec()); }
  else if (t >= day.end) { ymd = addDays(ymd, 1); day = sunDay(state.settings.place, ymd, spec()); }
  return day;
}
function timesFor(day) {
  return METHODS.map((m) => ({ method: m, times: methodTimes(m, day, state.settings.highLat) }));
}
function orderRows(rows) {
  const fav = rows.find((r) => r.method.id === state.settings.fav);
  const first = ["morocco", "france12", "france15", "gmp"];
  const rest = rows.filter((r) => r !== fav).sort((a, b) => {
    const ia = first.indexOf(a.method.id), ib = first.indexOf(b.method.id);
    return (ia < 0 ? 9 + METHODS.indexOf(a.method) : ia) - (ib < 0 ? 9 + METHODS.indexOf(b.method) : ib);
  });
  return [{ ...fav, fav: true }, ...rest];
}

// ---------- formatting ----------
function dur(ms) {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 1) return "less than a minute";
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
}
// To the second when short: "51 s", "2 min 8 s", "16 h 10 min".
function durS(ms) {
  const s = Math.round(Math.abs(ms) / 1000);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  return m < 60 ? `${m} min ${s % 60} s` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
function deg(v, dp = 4) {
  return Math.abs(v).toFixed(dp);
}
function coordsText(p) {
  return `${deg(p.lat)}° ${p.lat >= 0 ? "N" : "S"} · ${deg(p.lon)}° ${p.lon >= 0 ? "E" : "W"}`;
}
const dateFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const dateLong = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const ymdText = (ymd) => dateFmt.format(new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d, 12)));
const dayMonthFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const weekdayFmt = new Intl.DateTimeFormat("en-GB", { weekday: "short", timeZone: "UTC" });
// "Sun 19": weekday and day of the month.
const weekdayDay = (ymd) => `${weekdayFmt.format(new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d, 12)))} ${ymd.d}`;
// An Islamic day's length as 24 h plus or minus the difference.
const islLen = (ms) => {
  const d = ms - DAY;
  return Math.round(Math.abs(d) / 1000) === 0 ? "24 h" : `24 h ${d > 0 ? "+" : "−"} ${durS(d)}`;
};
const dayMonth = (ymd) => dayMonthFmt.format(new Date(Date.UTC(ymd.y, ymd.m - 1, ymd.d, 12)));
const ymdIso = (ymd) => `${ymd.y}-${String(ymd.m).padStart(2, "0")}-${String(ymd.d).padStart(2, "0")}`;
function methodSummary(m) {
  const parts = [`Fajr ${m.fajr}°${m.offsets && m.offsets.fajr ? ` + ${m.offsets.fajr} min` : ""}`];
  if (m.ishaInterval) {
    const after = m.ishaInterval + ((m.offsets && m.offsets.maghrib) || 0);
    parts.push(`Isha ${after} min after sunset${m.ishaIntervalRamadan ? ` (${m.ishaIntervalRamadan} in Ramadan)` : ""}`);
  } else parts.push(`Isha ${m.isha}°`);
  return parts.join(" · ");
}

// ---------- rendering ----------
function rebuild() {
  if (!state.settings.place) return;
  const t = state.live ? Date.now() : state.cursor;
  if (state.live || !state.ymd) {
    state.day = dayFor(t);
    state.ymd = state.day.ymd;
  } else {
    state.day = sunDay(state.settings.place, state.ymd, spec());
  }
  state.cursor = Math.max(state.day.start, Math.min(state.day.end, t));
  state.rows = orderRows(timesFor(state.day));
  renderStatic();
  renderCursor();
  renderCountdown();
}

function renderStatic() {
  const { place } = state.settings;
  const day = state.day;
  $("placeName").textContent = place.name;
  const off = offsetAt(spec(), day.noon);
  const zoneName = spec().zone ? ` · ${spec().zone}` : "";
  $("coords").textContent = `${coordsText(place)} · ${offsetLabel(off)}${zoneName}`;
  const plot = $("plot");
  const W = (state.width = plot.clientWidth);
  const fav = state.rows[0].method;
  const favAngles = [fav.fajr, fav.ishaInterval ? null : fav.isha].filter((a) => a != null);
  const g = drawGraph($("graph"), day, { width: W, height: GRAPH_H, favAngles });
  state.labels = g.labels;
  state.moments = sunMoments(day);
  state.markers = drawMoments($("graph"), day, state.moments, { width: W, height: GRAPH_H, favAngles });
  // The day before and after: yesterday's Maghrib and Isha, tomorrow's Fajr.
  const hl = state.settings.highLat;
  const prevDay = sunDay(place, addDays(day.ymd, -1), spec()), nextDay = sunDay(place, addDays(day.ymd, 1), spec());
  state.prevTimes = Object.fromEntries(METHODS.map((m) => [m.id, methodTimes(m, prevDay, hl)]));
  state.nextTimes = Object.fromEntries(METHODS.map((m) => [m.id, methodTimes(m, nextDay, hl)]));
  const favT = state.rows[0].times;
  state.nights = [nightThirds(state.prevTimes[fav.id].maghrib, favT.fajr), nightThirds(favT.maghrib, state.nextTimes[fav.id].fajr)];
  drawAxis($("axis"), day, spec(), { width: W, height: AXIS_H, caption: `NIGHT IN THIRDS · ★ ${fav.short.toUpperCase()}` });
  const n = drawNight($("night"), day, state.nights, { width: W, height: NIGHT_H, caption: "METHODS · TAP A MARK", fmt });
  state.nightSegs = n.segs;
  state.nightHits = n.hits;
  const b = drawBars($("bars"), day, state.rows, { width: W, fmt });
  state.barsHeight = b.height;
  state.hits = b.hits;
  state.names = b.names;
  $("graph").setAttribute("aria-label", `Sun altitude through ${ymdText(day.ymd)} at ${place.name}`);
  renderMoments();
  renderMoonStatic();
  hidePop();
}

function renderCursor() {
  const day = state.day;
  const t = state.cursor;
  const { lat, lon } = state.settings.place;
  const alt = drawSun($("graph"), day, t, { width: state.width, height: GRAPH_H });
  const rising = sunAltitude(t + MIN, lat, lon) > alt;
  $("angleNow").textContent = `${alt < 0 ? "−" : ""}${Math.abs(alt).toFixed(1)}°`;
  $("trend").textContent = rising ? "rising" : "setting";
  // Name the moment the cursor sits on: a prayer of the favourite first,
  // otherwise a named sun moment (sunrise, nautical dawn...).
  const favRow = state.rows[0];
  const k = PRAYERS.find((p) => Number.isFinite(favRow.times[p]) && Math.abs(favRow.times[p] - t) < 20000);
  const near = state.moments.find((m) => Math.abs(m.t - t) < 20000);
  const third = (state.nights || []).flatMap((b) => (b ? [[b[1], "2nd third of the night"], [b[2], "Last third of the night"]] : [])).find(([v]) => Math.abs(v - t) < 20000);
  $("momentName").textContent = k ? `${PRAYER_NAMES[k]} · ${favRow.method.short}` : third ? third[1] : near ? near.name : "";
  $("clock").textContent = fmt(t);
  $("dateLabel").textContent = ymdText(day.ymd);
  $("dateInput").value = ymdIso(day.ymd);
  const nowB = $("nowBtn");
  nowB.classList.toggle("off", state.live);
  nowB.tabIndex = state.live ? -1 : 0;
  nowB.setAttribute("aria-hidden", String(state.live));
  const x = xOf(day, t, state.width);
  placeNowLine($("graph"), x, GRAPH_H, !state.live);
  placeNowLine($("axis"), x, AXIS_H, !state.live);
  placeNowLine($("night"), x, NIGHT_H, !state.live);
  for (const s of state.nightSegs || []) {
    const on = t >= s.from && t < s.to;
    s.rect.classList.toggle("now", on);
    if (s.txt) s.txt.classList.toggle("now", on);
  }
  placeNowLine($("bars"), x, state.barsHeight || 0, !state.live);
  paintSky(alt);
  renderStatus(t);
  // The Moon card only while it is on screen (it is out of view while the
  // graph is dragged): otherwise it catches up when it comes into view.
  if (moonSeen) renderMoonCursor(t);
  else if (state.moon) state.moon.stale = true;
}

function paintSky(alt) {
  const s = skyFor(alt, darkQuery.matches);
  const r = document.documentElement.style;
  r.setProperty("--sky-top", s.top);
  r.setProperty("--sky-mid", s.mid);
  r.setProperty("--sky-bot", s.bot);
  r.setProperty("--glass", s.glass);
  r.setProperty("--glass-strong", s.glassStrong);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", s.top);
}

// ---------- the Fajr, Isha and night panel, for the time shown ----------
// Fajr and Isha: how many methods are in that prayer's time, and what comes
// next. Night: which third (Maghrib to Fajr of the favourite) holds the time.
function renderStatus(t) {
  const day = state.day, rows = state.rows, n = rows.length;
  const box = $("status");
  box.replaceChildren();
  if (!Number.isFinite(day.sunrise) || !Number.isFinite(day.sunset)) {
    box.append(para(day.maxAlt < 0 ? "The sun does not rise here on this day, so no method can place Fajr or Isha from its angle." : "The sun does not set here on this day, so no method can place Fajr or Isha from its angle.", "status-note"));
    return;
  }
  const prev = state.prevTimes, next = state.nextTimes, fav = rows[0];
  const phase = t < day.sunrise ? "morning" : t < day.sunset ? "day" : "evening";
  // Fajr lasts until sunrise; Isha from its start until the next Fajr.
  const fajrOn = (r) => r.times.fajr <= t && t < day.sunrise;
  const ishaOn = (r) => (prev[r.method.id].isha <= t && t < r.times.fajr) || (r.times.isha <= t && t < next[r.method.id].fajr);
  const nf = rows.filter(fajrOn).length, ni = rows.filter(ishaOn).length;
  const upcoming = (key) => rows.filter((r) => Number.isFinite(r.times[key]) && r.times[key] > t).sort((p, q) => p.times[key] - q.times[key])[0];
  // Keep "1 h 42 min" and "★ 07:12" on one line.
  const nb = (x) => x.replace(/ /g, "\u00a0");
  const star = (v) => nb(`★ ${fmt(v)}`);
  // Seconds under a minute ("in 40 s"): "less than a minute" made the line
  // wrap onto a third line at 320 px and moved the graph.
  const left = (ms) => nb(ms < MIN ? `${Math.min(59, Math.max(1, Math.round(ms / 1000)))} s` : dur(ms));
  const soon = (r, key) => (r ? `${r.method.short} ${fmt(r.times[key])}, in ${left(r.times[key] - t)}.` : "—");
  const spread = (list) => { const v = list.filter(Number.isFinite); return v.length ? `${fmt(Math.min(...v))} to ${fmt(Math.max(...v))}` : "—"; };

  let fajr, isha;
  if (phase === "morning") {
    fajr = nf === n ? `Begun for all; ends at sunrise, ${fmt(day.sunrise)}.` : `${nf ? "Next" : "Not yet. First"}: ${soon(upcoming("fajr"), "fajr")}`;
    isha = ni === n ? "Still Isha time: it lasts until Fajr." : ni === 0 ? "Over: Fajr has begun for every method." : "Over for the methods whose Fajr began.";
  } else if (phase === "day") {
    fajr = `Ended at sunrise, ${fmt(day.sunrise)}.`;
    isha = `Not yet: ${spread(rows.map((r) => r.times.isha))} by method, ${star(fav.times.isha)}.`;
  } else {
    fajr = `Tomorrow: ${spread(rows.map((r) => next[r.method.id].fajr))}, ${star(next[fav.method.id].fajr)}.`;
    isha = ni === n ? "Begun for all; it lasts until Fajr." : `${ni ? "Next" : "Not yet. First"}: ${soon(upcoming("isha"), "isha")}`;
  }

  const row = (label, badge, txt) => {
    const r = document.createElement("div");
    r.className = "status-row";
    const head = document.createElement("div");
    head.className = "status-head";
    const k = document.createElement("span");
    k.className = "status-k";
    k.textContent = label;
    head.append(k, badge);
    const v = document.createElement("div");
    v.className = "status-v";
    v.append(txt);
    r.append(head, v);
    box.append(r);
    return v;
  };
  const count = (c) => {
    const b = document.createElement("b");
    b.className = `status-n${c ? " on" : ""}`;
    b.textContent = `${c}/${n}`;
    b.setAttribute("aria-label", `${c} of ${n} methods`);
    return b;
  };
  // One chip per method, with its time, for Fajr before sunrise and for Isha
  // after it; filled once begun. Same text either way, so the panel keeps
  // its height while the graph is dragged.
  const pills = (key, on) => {
    const w = document.createElement("div");
    w.className = "pills";
    for (const r of rows) {
      const p = document.createElement("span");
      const yes = on(r);
      p.className = `pill${yes ? " on" : ""}${r.fav ? " fav" : ""}`;
      p.textContent = `${r.method.short} ${fmt(r.times[key])}`;
      w.append(p);
    }
    box.append(w);
  };

  row("Fajr", count(nf), fajr);
  if (phase === "morning") pills("fajr", fajrOn);
  row("Isha", count(ni), isha);
  if (phase !== "morning") pills("isha", ishaOn);

  // The night: which third, from what to what, and how long is left.
  const th = thirdAt(t, state.nights || []);
  const mini = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  mini.setAttribute("class", "thirds-mini");
  mini.setAttribute("viewBox", "0 0 40 8");
  for (let k = 0; k < 3; k++) {
    const rc = document.createElementNS("http://www.w3.org/2000/svg", "rect");
    rc.setAttribute("x", k * 14);
    rc.setAttribute("y", 0);
    rc.setAttribute("width", 12);
    rc.setAttribute("height", 8);
    rc.setAttribute("rx", 2);
    if (th && th.third === k + 1) rc.setAttribute("class", "now");
    mini.append(rc);
  }
  mini.setAttribute("role", "img");
  mini.setAttribute("aria-label", th ? `Third ${th.third} of 3` : "Not night");
  let night;
  if (th) {
    night = th.third === 1 ? `1st third · ${nb(`Maghrib ${fmt(th.from)}`)} → ${fmt(th.to)}`
      : th.third === 2 ? `2nd third · ${fmt(th.from)} → ${fmt(th.to)}`
      : `Last third · ${fmt(th.from)} → Fajr\u00a0${star(th.to)}`;
  } else {
    const before = state.nights[0], tonight = state.nights[1];
    night = before && t >= before[3] && t < day.sunrise ? `Ended at Fajr ${star(before[3])}.`
      : tonight ? `Daytime. Night from Maghrib ${star(tonight[0])}.` : "No night to divide here on this day.";
  }
  row("Night", mini, night);

  // The fast of the day shown, for the favourite (owner's request): Fajr to
  // Maghrib, its length as the times are written, and how far the time shown
  // is into it. Length and times on the first line, where the time shown is
  // on the second; below 375 px the first line wraps, and the row keeps room
  // for three lines there, so the panel keeps its height.
  const f0 = fav.times.fajr, f1 = fav.times.maghrib;
  if (Number.isFinite(f0) && Number.isFinite(f1) && f1 > f0) {
    const len = (Math.round(f1 / MIN) - Math.round(f0 / MIN)) * MIN;
    const est = fav.times.est && fav.times.est.fajr ? "≈\u00a0" : "";
    const frac = Math.min(1, Math.max(0, (t - f0) / (f1 - f0)));
    const bar = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    bar.setAttribute("class", "fast-mini");
    bar.setAttribute("viewBox", "0 0 40 8");
    const rect = (w, cls) => {
      const rc = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rc.setAttribute("width", w);
      rc.setAttribute("height", 8);
      rc.setAttribute("rx", 2);
      if (cls) rc.setAttribute("class", cls);
      bar.append(rc);
    };
    rect(40);
    if (t >= f1) rect(40, "done");
    else if (t >= f0) rect(Math.max(2, 40 * frac), "now");
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", t < f0 ? "Not begun" : t < f1 ? `${Math.round(frac * 100)}% done` : "Ended");
    const where = t < f0 ? `Starts in ${left(f0 - t)}.` : t < f1 ? `${left(f1 - t)} to Maghrib.` : "Ended at Maghrib.";
    const txt = strong("", est + nb(dur(len)), `, ${nb(`★ ${fmt(f0)} → ${fmt(f1)}`)}`);
    txt.append(document.createElement("br"), text(where));
    row("Fast", bar, txt).classList.add("status-fast");
  }
}
function text(s) { return document.createTextNode(s); }
function strong(a, b, c) {
  const f = document.createDocumentFragment();
  f.append(text(a));
  const e = document.createElement("b");
  e.textContent = b;
  f.append(e, text(c));
  return f;
}

function renderMoments() {
  const d = state.day;
  const box = $("moments");
  box.replaceChildren();
  const polarDay = !Number.isFinite(d.sunrise) && d.maxAlt > 0;
  const polarNight = !Number.isFinite(d.sunrise) && d.maxAlt <= 0;
  const timeBtn = (t) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "tbtn";
    b.textContent = fmt(t);
    b.setAttribute("aria-label", `Go to ${fmt(t)}`);
    b.addEventListener("click", () => jumpTo(t, { scroll: true }));
    return b;
  };
  const row = (k, val, small, info) => {
    const r = document.createElement("div");
    r.className = "moment-row";
    const kk = document.createElement("span");
    kk.className = "k";
    kk.textContent = k;
    if (small) { const s = document.createElement("small"); s.textContent = small; kk.append(s); }
    if (info) { kk.append(" "); kk.append(infoBtn(info)); }
    const vv = document.createElement("span");
    vv.className = "v";
    if (Array.isArray(val)) val.forEach((t, i) => { if (i) vv.append(text(" – ")); vv.append(timeBtn(t)); });
    else vv.textContent = val;
    r.append(kk, vv);
    box.appendChild(r);
  };
  const range = (a, angle) => {
    if (Number.isFinite(a[0]) && Number.isFinite(a[1])) return a;
    if (d.minAlt > -angle) return "All night";
    if (d.maxAlt < -angle) return "Never ends";
    return "—";
  };
  const title = document.createElement("div");
  title.className = "card-title";
  title.textContent = "Key moments · tap a time to go there";
  box.appendChild(title);
  const none = polarDay ? "None · midnight sun" : polarNight ? "None · polar night" : "—";
  row("Solar noon", [d.noon]);
  // The solar midnights that begin and end the day shown (its graph's edges),
  // with the weekday when the clock date differs from the day shown.
  {
    const r = document.createElement("div");
    r.className = "moment-row";
    const kk = document.createElement("span");
    kk.className = "k";
    kk.textContent = "Solar midnight";
    const vv = document.createElement("span");
    vv.className = "v";
    [d.start, d.end].forEach((t, i) => {
      const b = timeBtn(t);
      const p = localParts(spec(), t);
      if (p.y !== d.ymd.y || p.m !== d.ymd.m || p.d !== d.ymd.d) b.textContent = `${weekdayFmt.format(new Date(Date.UTC(p.y, p.m - 1, p.d, 12)))} ${fmt(t)}`;
      if (i) vv.append(text(" · "));
      vv.append(b);
    });
    r.append(kk, vv);
    box.appendChild(r);
  }
  row("Sunrise", Number.isFinite(d.sunrise) ? [d.sunrise] : none, "", "refraction");
  row("Sunset", Number.isFinite(d.sunset) ? [d.sunset] : none);
  row("Day length", Number.isFinite(d.sunrise) && Number.isFinite(d.sunset) ? dur(d.sunset - d.sunrise) : polarDay ? "24 h" : polarNight ? "0 min" : "—");
  row("Civil twilight", range(d.civil, 6), "6°");
  row("Nautical twilight", range(d.nautical, 12), "12°");
  row("Astronomical twilight", range(d.astronomical, 18), "18°");
  row("Sun's height at noon", `${d.maxAlt.toFixed(1)}°`);
  const more = document.createElement("button");
  more.type = "button";
  more.className = "more-link moments-more";
  more.textContent = "Longest and shortest days, through the year →";
  more.addEventListener("click", openDayNight);
  box.appendChild(more);
  box.appendChild(moreLink("Every day of the year, as bars →", openDayByDay, "moments-more"));
}
function moreLink(text, onClick, cls = "") {
  const b = document.createElement("button");
  b.type = "button";
  b.className = `more-link ${cls}`.trim();
  b.textContent = text;
  b.addEventListener("click", onClick);
  return b;
}

// ---------- the Moon card ----------
// A summary on the main screen: the moon at the time shown as seen from the
// place (up is overhead, so the lit side leans towards the sun; faint below
// the horizon), its phase, share lit and age, its height, the day's moonrise
// and moonset, the day's crescent verdict on the days it applies, the next
// phase, and a link to the "Lunar month" page. Computed by js/moon.js.
const RAD = Math.PI / 180;
const COMPASS = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"];
const MOON_R = 50;
const SVG_NS = "http://www.w3.org/2000/svg";
// Share of the disc lit, never rounded up to a full or empty moon.
function litText(f) {
  const p = f * 100;
  if (p >= 99.995) return "100%";
  const dp = p < 1 ? 2 : 1;
  return `${(Math.floor(p * 10 ** dp) / 10 ** dp).toFixed(dp)}%`;
}
function ageText(ms) {
  const h = Math.floor(ms / 3600000);
  return h < 24 ? `${h} h ${Math.floor((ms % 3600000) / MIN)} min` : `${Math.floor(h / 24)} d ${h % 24} h`;
}
// Screen rotation of the bright limb (clockwise from the right) from its
// angle counterclockwise from up.
const limbRot = (tilt) => Math.atan2(-Math.cos(tilt * RAD), -Math.sin(tilt * RAD)) / RAD;
const moonUp = (m) => m.alt + 34 / 60 + m.semi > 0; // upper edge above the horizon, with refraction
const heightText = (m, below = "below the horizon") => `${degText(m.alt)} · ${moonUp(m) ? COMPASS[Math.round(m.az / 22.5) % 16] : below}`;
function mk(tag, cls, txt) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (txt != null) e.textContent = txt;
  return e;
}
function timeButton(t, onClick) {
  const b = mk("button", "tbtn", fmt(t));
  b.type = "button";
  b.setAttribute("aria-label", `Go to ${fmt(t)}`);
  b.addEventListener("click", onClick);
  return b;
}
// A row "label … value" appended to box; returns the value's element.
function kvRow(box, k, cls) {
  const r = mk("div", `moment-row${cls ? ` ${cls}` : ""}`);
  const v = mk("span", "v");
  r.append(mk("span", "k", k), v);
  box.appendChild(r);
  return v;
}
// Moonrise and moonset of a day (solar midnight to solar midnight) into v:
// "10:51 · 18:44", "none · 18:44", "Up all day", "Below all day".
function riseSetInto(v, day, onTime, which) {
  const { lat, lon } = state.settings.place;
  const ev = moonRiseSet(day.start, day.end, lat, lon);
  v.replaceChildren();
  if (!ev.length) { v.textContent = moonUp(moonAt(day.noon, lat, lon)) ? "Up all day" : "Below all day"; return; }
  const add = (rise) => {
    const ts = ev.filter((e) => e.rise === rise).map((e) => e.t);
    if (!ts.length) v.append(text(which == null ? "none" : "None this day"));
    ts.forEach((t, i) => { if (i) v.append(text(", ")); v.append(timeButton(t, () => onTime(t))); });
  };
  if (which == null) { add(true); v.append(text(" · ")); add(false); } else add(which);
}

function renderMoonStatic() {
  const box = $("moonCard");
  box.replaceChildren();
  const d = state.day;
  const L = lunation(d.noon);
  const tt = mk("span");
  const title = mk("div", "card-title");
  title.append(tt, infoBtn("moon"));
  const svg = document.createElementNS(SVG_NS, "svg");
  svg.setAttribute("class", "moon-big");
  svg.setAttribute("role", "img");
  const big = moonBig(svg, MOON_R);
  const name = mk("div", "moon-name"), pct = mk("div", "moon-pct"), age = mk("div", "moon-age");
  const facts = mk("div", "moon-facts");
  facts.append(name, pct, age);
  const top = mk("div", "moon-top");
  top.append(svg, facts);
  box.append(title, top);
  const altV = kvRow(box, "Height");
  riseSetInto(kvRow(box, "Moonrise · moonset"), d, (t) => jumpTo(t));
  // The crescent on this day's evening or morning, when it is one of those
  // the Lunar month page lists (the first evenings after a new moon, the
  // last mornings before one).
  const lists = [[L.newMoon, false], [L.newMoon, true], [L.nextNew, false], [L.nextNew, true]];
  for (const [conj, evening] of lists) {
    const c = crescentDays(conj, evening).find((e) => sameYmd(e.ymd, d.ymd));
    if (!c) continue;
    const [v, detail] = crescentVerdict(c, evening, (t) => goToInstant(t));
    if (c.kind === "odeh") detail[0].textContent = `${evening ? "After sunset" : "Before sunrise"} · best time `;
    const r = mk("div", "moment-row moon-cres");
    r.append(mk("span", "k", "Crescent"), mk("span", "v", v));
    if (detail.length) { const dd = mk("span", "d"); dd.append(...detail); r.append(dd); }
    box.append(r);
  }
  const nextV = kvRow(box, "Next phase");
  box.appendChild(moreLink("Lunar month and crescent\u00a0→", () => openMoon(), "moments-more"));
  state.moon = { L, svg, big, name, pct, age, altV, tt, nextV, nextT: null, stale: true };
}
let moonSeen = typeof IntersectionObserver === "undefined";
function watchMoonCard() {
  if (moonSeen) return;
  new IntersectionObserver((entries) => {
    moonSeen = entries[entries.length - 1].isIntersecting;
    if (moonSeen && state.moon && state.moon.stale && state.day) renderMoonCursor(state.cursor);
  }, { rootMargin: "400px 0px" }).observe($("moonCard"));
}
function renderMoonCursor(t) {
  const M = state.moon;
  if (!M) return;
  const { lat, lon } = state.settings.place;
  const m = moonAt(t, lat, lon);
  const up = moonUp(m);
  M.big.set(Math.cos(m.phaseAngle * RAD), limbRot(m.tilt));
  M.svg.classList.toggle("below", !up);
  const L = t >= M.L.newMoon && t < M.L.nextNew ? M.L : lunation(t);
  const nm = phaseName(t, L);
  M.name.textContent = nm;
  M.pct.replaceChildren(text(litText(m.lit)), mk("small", "", "lit"));
  M.age.textContent = `Age ${ageText(t - L.newMoon)}`;
  M.altV.textContent = heightText(m);
  M.svg.setAttribute("aria-label", `${nm}, ${litText(m.lit)} lit${up ? "" : ", below the horizon"}`);
  M.tt.textContent = `The moon at ${fmt(t)}`;
  // The next principal phase after the time shown.
  let next = null;
  for (let Lx = M.L; !next; Lx = lunation(Lx.nextNew + 1000)) {
    const hit = PHASES.find(([key]) => Lx[key] > t);
    if (hit) next = [hit[1], Lx[hit[0]]];
  }
  if (next[1] !== M.nextT) {
    M.nextT = next[1];
    const tn = next[1];
    const tail = mk("span", "nowrap"); // "17 Dec · 06:43" stays together
    tail.append(text(`${dayMonth(ymdOf(spec(), tn))} · `), timeButton(tn, () => goToInstant(tn)));
    M.nextV.replaceChildren(text(`${next[0]} · `), tail);
  }
  M.stale = false;
}

// Seeing the crescent here (Odeh's criterion, js/moon.js): on the evenings
// after the new moon at conj, or the mornings before it, up to the first one
// where the naked eye can see it (at most four).
const CRES_ZONE = { A: "Naked eye", B: "Optical aid, maybe naked\u00a0eye", C: "Optical aid only", D: "Not visible" };
const cresCache = new Map(); // the same lists serve every day of a lunation
function crescentDays(conj, evening) {
  const place = state.settings.place;
  const key = `${place.lat},${place.lon},${JSON.stringify(spec())},${conj},${evening}`;
  if (cresCache.has(key)) return cresCache.get(key);
  const out = [];
  const c0 = ymdOf(spec(), conj);
  for (let i = 0; out.length < 4 && Math.abs(i) < 6; i += evening ? 1 : -1) {
    const ymd = addDays(c0, i);
    const day = sunDay(place, ymd, spec());
    const c = crescent(evening ? day.sunset : day.sunrise, conj, place.lat, place.lon, evening);
    if (c.kind === "conj") continue; // that sunset comes before the new moon (that sunrise after it)
    out.push({ ymd, ...c });
    if (c.zone === "A" || c.kind === "nosun") break;
  }
  if (!evening) out.reverse();
  if (cresCache.size > 32) cresCache.clear();
  cresCache.set(key, out);
  return out;
}
// The verdict ("Naked eye") and its detail ("Best time 17:43 · moonset
// 18:44", "The moon sets 10 min before the sun").
function crescentVerdict(c, evening, onTime) {
  if (c.kind === "odeh") {
    return [CRES_ZONE[c.zone], [text("Best time "), timeButton(c.best, () => onTime(c.best)), text(` · ${evening ? "moonset" : "moonrise"}\u00a0${fmt(c.moon)}`)]];
  }
  let v, d = "";
  if (c.kind === "below") {
    v = "Not visible";
    d = c.moon == null ? "The moon stays below the horizon"
      : `The moon ${evening ? "sets" : "rises"} ${dur(Math.abs(c.sun - c.moon))} ${evening ? "before" : "after"} the sun`;
  } else if (c.kind === "up") {
    v = "Not assessed";
    d = "The moon is up all night";
  } else v = evening ? "No sunset" : "No sunrise";
  return [v, d ? [text(d)] : []];
}
// The list under a new moon (evenings) or above it (mornings), the day hi in
// gold; onTime(t) for a tapped best time.
function crescentRows(conj, evening, hi, onTime) {
  const box = mk("div", "cres");
  const cap = mk("div", "cres-cap");
  cap.append(mk("span", "", evening ? "First crescent · after sunset" : "Last crescent · before sunrise"), infoBtn("crescent"));
  box.append(cap);
  for (const c of crescentDays(conj, evening)) {
    const r = mk("div", `cres-row${sameYmd(c.ymd, hi) ? " cres-now" : ""}`);
    const [v, detail] = crescentVerdict(c, evening, onTime);
    r.append(mk("span", "k", ymdText(c.ymd)), mk("span", "v", v));
    if (detail.length) { const d = mk("span", "d"); d.append(...detail); r.append(d); }
    box.append(r);
  }
  return box;
}

// ---------- "Lunar month": one lunation at a time ----------
// From a new moon's date to the next one's, named after its Islamic month
// (Umm al-Qura); ‹ › go to the lunation before or after. A readout of the
// moon at the instant read (at first the time shown), the month a day at a
// time at the same clock time, then the phases with the first and last
// crescent. Taps stay on the page; "Show on the main screen" goes there.
function openMoon() {
  const place = state.settings.place, { lat, lon } = place;
  const south = lat < 0;
  const k0 = lunation(state.day.noon).k;
  // ‹ › stop at 1901 and 2099 (the day shown's month is always reachable).
  const kMin = Math.min(k0, lunation(Date.UTC(1901, 0, 15)).k + 1), kMax = Math.max(k0, lunation(Date.UTC(2099, 11, 15)).k - 1);
  let k = k0, pt = state.cursor;
  openSheet(({ title, body }) => {
    title.textContent = "Lunar month";
    const today = ymdOf(spec(), Date.now());
    // The place, and a way back to the month of the day shown.
    const topRow = mk("div", "lm-top");
    const back = mk("button", "chip chip-now", `Back to ${dayMonth(state.day.ymd)} · ${fmt(state.cursor)}`);
    back.type = "button";
    back.addEventListener("click", () => { k = k0; build(); pick(state.cursor); });
    const syncBack = () => {
      const away = k !== k0 || pt !== state.cursor;
      back.classList.toggle("off", !away);
      back.tabIndex = away ? 0 : -1;
      back.setAttribute("aria-hidden", String(!away));
    };
    topRow.append(mk("span", "lm-place", place.name), back);
    // ‹ the month › with its Islamic name and its dates.
    const nav = mk("div", "lm-nav");
    const arrow = (txt, label, delta) => {
      const b = mk("button", "", txt);
      b.type = "button";
      b.setAttribute("aria-label", label);
      b.addEventListener("click", () => toCycle(k + delta));
      return b;
    };
    const prevB = arrow("‹", "Previous lunar month", -1), nextB = arrow("›", "Next lunar month", 1);
    const lab = mk("div", "lm-label"), l1 = mk("div", "lm-l1"), l2 = mk("div", "lm-l2");
    lab.setAttribute("aria-live", "polite");
    lab.append(l1, l2);
    nav.append(prevB, lab, nextB);
    // The readout: the moon at the instant read, fixed height.
    const ro = mk("div", "lm-readout");
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("class", "moon-mid");
    svg.setAttribute("role", "img");
    const disc = moonBig(svg, MOON_R);
    const rDate = mk("div", "lm-date"), rName = mk("div", "lm-name"), rLit = mk("div", "lm-lit");
    const rFacts = mk("div", "lm-facts");
    rFacts.append(rDate, rName, rLit);
    const rTop = mk("div", "lm-ro-top");
    rTop.append(svg, rFacts);
    const kv = mk("div", "lm-kv");
    const [vH, vA, vR, vS] = ["Height", "Angle to the sun", "Moonrise", "Moonset"].map((label) => {
      const c = mk("div");
      const v = mk("span", "v");
      c.append(mk("span", "k", label), v);
      kv.append(c);
      return v;
    });
    const go = moreLink("Show on the main screen →", () => { closeSheet(); goToInstant(pt); }, "lm-go");
    ro.append(rTop, kv, go);
    const gridT = h3("");
    const grid = mk("div", "moon-grid");
    grid.setAttribute("role", "group");
    grid.setAttribute("aria-label", "The lunar month, a day at a time");
    const phT = h3("Phases");
    const ph = mk("div", "lm-phases");
    body.append(topRow, nav, ro, gridT, grid, phT, ph);

    let L = null, cells = [], clockKey = "";
    // The clock time of t, and the instant at that clock time on another day
    // (a time after midnight stays at the end of that day's night, as ‹ › on
    // the main screen).
    const clockOf = (t) => {
      const p = localParts(spec(), t);
      return { shift: dayDiff(p, dayFor(t).ymd), hh: p.hh, mm: p.mm, ss: p.ss };
    };
    const atClock = (ymd, c) => {
      const dd = addDays(ymd, c.shift);
      return zonedToUtc(spec(), dd.y, dd.m, dd.d, c.hh, c.mm) + c.ss * 1000;
    };
    const utcYmd = (ms) => { const u = new Date(ms); return { y: u.getUTCFullYear(), m: u.getUTCMonth() + 1, d: u.getUTCDate() }; };
    // The month's structure: labels, the grid's days.
    const build = () => {
      L = lunation(phaseInstant(k) + 1000);
      const first = ymdOf(spec(), L.newMoon), last = ymdOf(spec(), L.nextNew);
      const hij = hijriLabel(utcYmd(L.newMoon + 3 * DAY)).replace(/^\d+\s+/, "");
      const span = first.y === last.y ? `${dayMonth(first)} – ${dayMonth(last)} ${last.y}` : `${dayMonth(first)} ${first.y} – ${dayMonth(last)} ${last.y}`;
      l1.textContent = hij || span;
      l2.textContent = hij ? span : "";
      prevB.disabled = k <= kMin;
      nextB.disabled = k >= kMax;
      grid.replaceChildren();
      for (const w of ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]) grid.append(mk("span", "moon-wd", w));
      const lead = (new Date(Date.UTC(first.y, first.m - 1, first.d)).getUTCDay() + 6) % 7;
      for (let i = 0; i < lead; i++) grid.append(mk("span"));
      cells = [];
      for (let i = 0, n = dayDiff(last, first); i <= n; i++) {
        const ymd = addDays(first, i);
        const b = mk("button", "moon-cell");
        b.type = "button";
        const s = document.createElementNS(SVG_NS, "svg");
        s.setAttribute("aria-hidden", "true");
        const d = moonSmall(s, 11);
        b.append(s, mk("span", "moon-num", i === 0 || ymd.d === 1 ? dayMonth(ymd) : String(ymd.d)));
        if (sameYmd(ymd, today)) b.classList.add("today");
        b.addEventListener("click", () => pick(atClock(ymd, clockOf(pt))));
        grid.append(b);
        cells.push({ ymd, disc: d, b, label: ymdText(ymd), lit: "" });
      }
      clockKey = "";
    };
    // Each day's moon at the clock time c, lit side to the right while
    // waxing (to the left south of the equator).
    const drawCells = (c) => {
      for (const cell of cells) {
        const cm = moonAt(atClock(cell.ymd, c), lat, lon);
        cell.disc.set(Math.cos(cm.phaseAngle * RAD), cm.waxing !== south ? 0 : 180);
        const lit = litText(cm.lit);
        if (lit !== cell.lit) { cell.lit = lit; cell.b.setAttribute("aria-label", `${cell.label}: ${lit} lit`); }
      }
    };
    // A time tapped lower down: read it and bring the readout into view.
    const onTime = (t) => {
      pick(t);
      ro.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
    };
    // Read the instant t (a day of this month).
    const pick = (t) => {
      pt = t;
      const day = dayFor(t), c = clockOf(t);
      const ck = `${c.shift} ${c.hh} ${c.mm} ${c.ss}`;
      if (ck !== clockKey) { clockKey = ck; drawCells(c); gridT.textContent = `Each day at ${fmt(t)}`; }
      for (const cell of cells) {
        const on = sameYmd(cell.ymd, day.ymd);
        cell.b.classList.toggle("on", on);
        if (on) cell.b.setAttribute("aria-current", "date"); else cell.b.removeAttribute("aria-current");
      }
      const m = moonAt(t, lat, lon), up = moonUp(m);
      disc.set(Math.cos(m.phaseAngle * RAD), limbRot(m.tilt));
      svg.classList.toggle("below", !up);
      const Lp = t >= L.newMoon && t < L.nextNew ? L : lunation(t);
      const nm = phaseName(t, Lp);
      rDate.textContent = `${ymdText(day.ymd)} · ${fmt(t)}`;
      rName.textContent = nm;
      rLit.textContent = `${litText(m.lit)} lit · Age ${ageText(t - Lp.newMoon)}`;
      svg.setAttribute("aria-label", `${nm}, ${litText(m.lit)} lit${up ? "" : ", below the horizon"}`);
      vH.textContent = heightText(m, "below");
      vA.textContent = `${m.elong.toFixed(1)}°`;
      riseSetInto(vR, day, pick, true);
      riseSetInto(vS, day, pick, false);
      // The phases, and the crescent under the new moon and above the next.
      ph.replaceChildren();
      for (const [key, label] of PHASES) {
        if (key === "nextNew") ph.append(crescentRows(L.nextNew, false, day.ymd, onTime));
        const tp = L[key];
        const v = kvRow(ph, label, tp >= day.start && tp < day.end ? "moon-phase-now" : "");
        v.append(text(`${ymdText(ymdOf(spec(), tp))} · `), timeButton(tp, () => onTime(tp)));
        if (key === "newMoon") ph.append(crescentRows(L.newMoon, true, day.ymd, onTime));
      }
      const len = L.nextNew - L.newMoon, h = Math.floor(len / 3600000);
      ph.append(para(`From new moon to new moon: ${Math.floor(h / 24)} d ${h % 24} h ${Math.floor((len % 3600000) / MIN)} min.`, "note lm-len"));
      syncBack();
    };
    // Another lunation, on the same day of it (counted from its new moon's
    // date) at the same clock time.
    const toCycle = (kk) => {
      if (kk < kMin || kk > kMax) return;
      const i = dayDiff(dayFor(pt).ymd, ymdOf(spec(), L.newMoon)), c = clockOf(pt);
      k = kk;
      build();
      const n = cells.length - 1;
      pick(atClock(cells[Math.max(0, Math.min(n, i))].ymd, c));
    };
    build();
    pick(pt);
  });
}

// ---------- "Day and night": the yearly cycle, by the sun and the Islamic day ----------
function openDayNight() {
  const place = state.settings.place;
  const fav = byId[state.settings.fav];
  const center = state.day.ymd;
  const series = yearSeries(place, center, spec(), fav, state.settings.highLat);
  const c = series.findIndex((e) => e.i === 0);
  const today = series[c], yest = series[c - 1];
  const H24 = 86400000;
  const dateOf = (i) => {
    const s = ymdText(series[i].ymd);
    return series[i].ymd.y === center.y ? s : `${s} ${series[i].ymd.y}`;
  };
  const rel = (i) => {
    const n = i - c;
    return n === 0 ? "today" : n === 1 ? "tomorrow" : n === -1 ? "yesterday" : n > 0 ? `in ${n} days` : `${-n} days ago`;
  };
  const stat = (parent, label, value, sub) => {
    const r = document.createElement("div");
    r.className = "stat";
    const top = document.createElement("div");
    top.className = "stat-top";
    const k = document.createElement("span");
    k.className = "k";
    k.textContent = label;
    const v = document.createElement("b");
    v.textContent = value;
    top.append(k, v);
    r.append(top);
    if (sub) { const s = document.createElement("div"); s.className = "stat-sub"; s.textContent = sub; r.append(s); }
    parent.append(r);
  };
  const trend = (key, noun) => {
    const d = today[key] - yest[key];
    if (!Number.isFinite(d)) return "";
    if (Math.abs(d) < 1000) return `About as long as yesterday's ${noun}.`;
    return `${d > 0 ? "Longer" : "Shorter"} than yesterday's ${noun} by ${durS(d)}.`;
  };
  // A bar from the last turning point to the next one, with today on it.
  const progress = (parent, mx, mn, maxLabel, minLabel) => {
    const past = [mx.past && { g: mx.past, label: maxLabel }, mn.past && { g: mn.past, label: minLabel }].filter(Boolean).sort((a, b) => b.g.to - a.g.to)[0];
    const next = [mx.next && { g: mx.next, label: maxLabel }, mn.next && { g: mn.next, label: minLabel }].filter(Boolean).sort((a, b) => a.g.from - b.g.from)[0];
    if (!past || !next || mx.at || mn.at) return;
    const f = (c - past.g.to) / (next.g.from - past.g.to);
    const wrap = document.createElement("div");
    wrap.className = "cycle";
    const bar = document.createElement("div");
    bar.className = "cycle-bar";
    const fill = document.createElement("div");
    fill.className = "cycle-fill";
    fill.style.width = `${(f * 100).toFixed(1)}%`;
    const dot = document.createElement("div");
    dot.className = "cycle-dot";
    dot.style.left = `${(f * 100).toFixed(1)}%`;
    bar.append(fill, dot);
    const labels = document.createElement("div");
    labels.className = "cycle-labels";
    const a = document.createElement("span");
    a.textContent = `${past.label} · ${dateOf(past.g.to)}`;
    const b = document.createElement("span");
    b.textContent = `${next.label} · ${dateOf(next.g.from)}`;
    labels.append(a, b);
    const pct = document.createElement("div");
    pct.className = "stat-sub";
    pct.textContent = `${Math.round(f * 100)}% of the way from one to the other.`;
    wrap.append(labels, bar, pct);
    parent.append(wrap);
  };
  // One turning point as a stat row: today, the next one, and the last one.
  const turning = (parent, a, label, describe) => {
    const g = a.at || a.next;
    if (!g) return;
    const span = g.from !== g.to;
    if (typeof label === "function") label = label(g, span);
    const when = a.at ? (span ? `now, until ${dateOf(g.to)}` : "today") : span ? `${dateOf(g.from)} → ${dateOf(g.to)}` : dateOf(g.from);
    const value = a.at ? when : `${when} · ${rel(g.from)}`;
    let sub = describe(g);
    if (!a.at && a.past) sub += ` Last one ${span ? `began ${dateOf(a.past.from)}` : `${dateOf(a.past.from)}, ${rel(a.past.from)}`}.`;
    stat(parent, label, value, sub);
  };
  // The next turning point first.
  const soon = (a) => (a.at ? c : a.next ? a.next.from : Infinity);
  const chart = (label, draw) => {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "yr-chart");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", label);
    requestAnimationFrame(() => draw(svg, series, c, { width: Math.max(260, svg.getBoundingClientRect().width || 300) }));
    return svg;
  };

  openSheet(({ title, body }) => {
    title.textContent = "Day and night";
    body.append(para(`${place.name} · ${ymdText(center)}${state.live ? " (today)" : ""}. The figures follow the day shown on the main screen.`, "note"));

    // --- the sun: sunrise to sunset ---
    body.append(h3("By the sun · sunrise to sunset"));
    body.append(chart("Length of the day through the year", drawYearChart));
    body.append(moreLink("Every day of the year, as bars →", openDayByDay));
    const sun = document.createElement("div");
    sun.className = "stats";
    body.append(sun);
    stat(sun, "This day", `Day ${dur(today.dayLen)} · night ${dur(today.nightLen)}`, trend("dayLen", "day"));
    const sMx = around(turningPoints(series, "dayLen", "max"), c), sMn = around(turningPoints(series, "dayLen", "min"), c);
    progress(sun, sMx, sMn, "Longest day", "Shortest day");
    const isMidnightSun = (g) => series[g.from].dayLen >= H24;
    const isPolarNight = (g) => series[g.from].dayLen <= 0;
    [
      [sMn, (g, span) => (span ? "Polar night" : "Shortest day"), (g) => isPolarNight(g) ? "Polar night: the sun does not rise." : `Day ${dur(series[g.from].dayLen)}; the night after it, ${dur(series[g.from].nightLen)}, is the longest.`],
      [sMx, (g, span) => (span ? "Midnight sun" : "Longest day"), (g) => isMidnightSun(g) ? "Midnight sun: the sun does not set." : `Day ${dur(series[g.from].dayLen)}; the night after it, ${dur(series[g.from].nightLen)}, is the shortest.`],
    ].sort((p, q) => soon(p[0]) - soon(q[0])).forEach(([a, label, describe]) => turning(sun, a, label, describe));

    // --- the Islamic day: Maghrib to Maghrib ---
    body.append(h3("Islamic day · Maghrib to Maghrib"));
    body.append(para("An Islamic day runs from one Maghrib to the next. It lasts 24 hours, plus the seconds or minutes by which sunset comes later than the evening before (minus, if earlier). Maghrib is sunset plus fixed minutes in every method, so the lengths are the same for all. Clock changes don't count."));
    body.append(chart("Length of the Islamic day through the year, compared with 24 hours", drawIslamicDayChart));
    const isl = document.createElement("div");
    isl.className = "stats";
    body.append(isl);
    const iMx = around(yearlyExtremes(series, "islDay", "max"), c), iMn = around(yearlyExtremes(series, "islDay", "min"), c);
    const prevMaghrib = yest.times.maghrib, maghrib = today.times.maghrib;
    let sub = Number.isFinite(prevMaghrib) && Number.isFinite(maghrib)
      ? `From Maghrib ${dateOf(c - 1)} at ${fmt(prevMaghrib)} to Maghrib ${dateOf(c)} at ${fmt(maghrib)} (★ ${fav.short}).`
      : "No sunset here on this day or the evening before, so no Maghrib to count from.";
    sub += " Umm al-Qura calendar; a local moon sighting can put it a day apart.";
    if (state.live && Number.isFinite(maghrib) && Date.now() >= maghrib) sub += ` Since Maghrib it is already ${hijriLabel(series[c + 1].ymd)}.`;
    stat(isl, "This Islamic day", hijriLabel(center) || ymdText(center), sub);
    if (Number.isFinite(today.islDay)) {
      const which = iMx.at ? "The longest of the year. " : iMn.at ? "The shortest of the year. " : "";
      stat(isl, "Its length", islLen(today.islDay), which + trend("islDay", "Islamic day"));
    }
    progress(isl, iMx, iMn, "Longest", "Shortest");
    // Near its peak the length hardly moves: say which days are within a second of it.
    const describeIsl = (g) => {
      const i = g.from, v = series[i].islDay;
      let a = i, b = i;
      while (a > 0 && Math.abs(series[a - 1].islDay - v) < 1000) a--;
      while (b < series.length - 1 && Math.abs(series[b + 1].islDay - v) < 1000) b++;
      const hij = hijriLabel(series[i].ymd);
      const ya = series[a].ymd, yb = series[b].ymd;
      const range = ya.m === yb.m ? `${ya.d} to ${dayMonth(yb)}` : `${dayMonth(ya)} to ${dayMonth(yb)}`;
      let s = `${islLen(v)}, from Maghrib on ${ymdText(series[i - 1].ymd)} to Maghrib on ${ymdText(series[i].ymd)}${hij ? ` (${hij})` : ""}.`;
      if (b > a) s += ` Every Islamic day from ${range} is within a second of it.`;
      return s;
    };
    [
      [iMx, "Longest", describeIsl],
      [iMn, "Shortest", describeIsl],
    ].sort((p, q) => soon(p[0]) - soon(q[0])).forEach(([a, label, describe]) => turning(isl, a, label, describe));

    // --- earliest and latest prayer times in the year around this day ---
    body.append(h3(`The next 12 months · ★ ${fav.short}`));
    const ext = document.createElement("div");
    ext.className = "stats";
    body.append(ext);
    const i0 = c, i1 = Math.min(series.length - 1, c + 364);
    // Clock time on the prayer's own date: after midnight counts as 24:xx.
    const clock = (ms, ymd) => {
      const p = localParts(spec(), ms);
      const days = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(ymd.y, ymd.m - 1, ymd.d)) / H24);
      return days * 1440 + p.hh * 60 + p.mm;
    };
    for (const k of ["fajr", "maghrib", "isha"]) {
      let lo = null, hi = null;
      for (let i = i0; i <= i1; i++) {
        const v = series[i].times[k];
        if (!Number.isFinite(v)) continue;
        const m = clock(v, series[i].ymd);
        if (!lo || m < lo.m) lo = { m, i, v };
        if (!hi || m > hi.m) hi = { m, i, v };
      }
      if (lo && hi) stat(ext, PRAYER_NAMES[k], `${fmt(lo.v)} → ${fmt(hi.v)}`, `Earliest ${dateOf(lo.i)}, latest ${dateOf(hi.i)} (clock time, over the next 12 months).`);
    }
  });
}

// ---------- "Day by day": one bar per day of the year, 00:00 to 24:00 ----------
// The owner's request: "a bar graph in which I can see the day length through
// the days of the year. Each bar is from 00:00 to 23:59 and shows two colours,
// one for the night and the other for the day (sunrise to sunset)."
function openDayByDay() {
  const place = state.settings.place;
  const fav = byId[state.settings.fav];
  const shown = state.day.ymd;
  const today = ymdOf(spec(), Date.now());
  let year = shown.y, days = [], base = 0, sel = 0, mark = -1, geo = null;
  const len = (ms) => (!(ms > 30000) ? "0 min" : ms >= DAY - 30000 ? "24 h" : dur(ms));
  // Clock minutes after the day's midnight as "hh:mm", "(next day)" past 24:00.
  const clock = (min) => {
    if (!Number.isFinite(min)) return null;
    const m = Math.round(min), r = ((m % 1440) + 1440) % 1440;
    const t = `${String(Math.floor(r / 60)).padStart(2, "0")}:${String(r % 60).padStart(2, "0")}`;
    return m >= 1440 ? `${t} (next day)` : m < 0 ? `${t} (day before)` : t;
  };
  // How far the clock is ahead of the bars: "+1 h", "+30 min", "+1 h 30".
  const ahead = (min) => { const h = Math.floor(min / 60), m = min % 60; return `+${h ? `${h} h` : ""}${h && m ? ` ${m}` : m ? `${m} min` : ""}`; };
  const dm = (i) => dayMonth(days[i].ymd);
  const span = (a, b) => (a === b ? dm(a) : days[a].ymd.m === days[b].ymd.m ? `${days[a].ymd.d}–${dm(b)}` : `${dm(a)} – ${dm(b)}`);

  openSheet(({ title, body }) => {
    title.textContent = "Day by day";
    body.append(para("One bar per day, 00:00 at the top to 24:00 at the bottom, gold while the sun is up. Under the bars, each date's Islamic day: from the Maghrib before it to its own. Drag or use ‹ › to read a day.", "note"));
    // The place, the year picked from a list, then ‹ › one day back or on
    // (into the year before or after at the ends). The arrows used to change
    // the year; the owner took them for day arrows, so day arrows they are.
    const yr = document.createElement("div");
    yr.className = "dbd-year";
    const yl = document.createElement("span");
    yl.className = "dbd-year-label";
    const placeEl = document.createElement("span");
    placeEl.className = "dbd-place";
    placeEl.textContent = place.name;
    const pick = document.createElement("span");
    pick.className = "dbd-year-pick";
    const ysel = document.createElement("select");
    ysel.setAttribute("aria-label", "Year");
    for (let y = 1901; y <= 2099; y++) {
      const o = document.createElement("option");
      o.value = o.textContent = String(y);
      ysel.append(o);
    }
    ysel.addEventListener("change", () => load(Number(ysel.value), days[sel].ymd));
    pick.append(ysel);
    yl.append(placeEl, pick);
    const dayBtn = (text, label, delta) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = text;
      b.setAttribute("aria-label", label);
      b.addEventListener("click", () => step(delta));
      return b;
    };
    const prevB = dayBtn("‹", "Previous day", -1), nextB = dayBtn("›", "Next day", 1);
    yr.append(yl, prevB, nextB);
    const ro = document.createElement("div");
    ro.className = "dbd-readout";
    ro.setAttribute("aria-live", "polite");
    const lines = ["l1", "l2", "l3", "l4", "l5", "l6"].map((c) => { const e = document.createElement("div"); e.className = c; ro.append(e); return e; });
    const wrap = document.createElement("div");
    wrap.className = "dbd-chart";
    const cv = document.createElement("canvas");
    cv.tabIndex = 0;
    cv.setAttribute("role", "img");
    wrap.append(cv);
    const caption = para("", "note dbd-caption");
    const statsH = h3("");
    const stats = document.createElement("div");
    stats.className = "stats";
    body.append(yr, ro, wrap, caption, statsH, stats);

    const font = getComputedStyle(document.body).fontFamily;
    const draw = () => {
      const w = Math.floor(wrap.getBoundingClientRect().width);
      if (w > 0) geo = drawDayBars(cv, days, { width: w, sel, mark, font });
    };
    const readout = () => {
      const d = days[sel], e = d.entry, dl = e.dayLen;
      // No year here: it is on the line just above, and the clock tag needs the room at 320 px.
      lines[0].textContent = `${ymdText(d.ymd)}${sameYmd(d.ymd, today) ? " · today" : ""}`;
      if (d.off !== base) {
        const tag = document.createElement("span");
        tag.className = "dbd-tag";
        tag.textContent = ` · clock ${ahead(d.off - base)}`;
        lines[0].append(tag);
      }
      const r = clock(d.rise), st = clock(d.set);
      lines[1].textContent = r && st ? `Sunrise ${r} · Sunset ${st}` : r ? `Sunrise ${r} · no sunset` : st ? `No sunrise · Sunset ${st}` : dl >= DAY - 30000 ? "The sun does not set." : "The sun does not rise.";
      lines[2].textContent = `Day ${len(dl)} · Night ${len(e.nightLen)}`;
      const diff = dl - d.prev.dayLen;
      lines[3].textContent = !Number.isFinite(diff) ? "" : Math.abs(diff) < 1000 ? "About as long as the day before." : `${durS(diff)} ${diff > 0 ? "longer" : "shorter"} than the day before.`;
      // The Islamic day of this date: from the Maghrib of the evening before
      // (Monday 20 begins at Sunday 19's Maghrib), in real time.
      const m0 = d.prev.times.maghrib, m1 = e.times.maghrib;
      const at = (ms) => `${weekdayDay(ymdOf(spec(), ms))} at ${hhmm(spec(), ms)}`;
      if (Number.isFinite(e.islDay) && Number.isFinite(m0) && Number.isFinite(m1)) {
        lines[4].textContent = `Maghrib to Maghrib: ${islLen(e.islDay)}`;
        lines[5].textContent = `${at(m0)} → ${at(m1)}`;
      } else {
        const none = [!Number.isFinite(d.prev.day.sunset) && weekdayDay(d.prev.ymd), !Number.isFinite(e.day.sunset) && weekdayDay(d.ymd)].filter(Boolean);
        lines[4].textContent = "Maghrib to Maghrib: none";
        lines[5].textContent = `No sunset on ${none.join(" or ")}, so no Maghrib.`;
      }
      prevB.disabled = year <= 1901 && sel === 0;
      nextB.disabled = year >= 2099 && sel === days.length - 1;
    };
    const select = (i) => {
      if (i === sel || i < 0 || i >= days.length) return;
      sel = i;
      draw();
      readout();
    };
    // One day back or on; past 31 December or before 1 January, the next or previous year.
    const step = (delta) => {
      const i = sel + delta;
      if (i >= 0 && i < days.length) select(i);
      else if (year + delta >= 1901 && year + delta <= 2099) load(year + delta, delta > 0 ? { m: 1, d: 1 } : { m: 12, d: 31 });
    };
    // The year's extremes; each one puts its day in the readout.
    const renderStats = () => {
      statsH.textContent = `In ${year}`;
      stats.replaceChildren();
      const add = (label, value, i) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "stat stat-btn";
        const top = document.createElement("span");
        top.className = "stat-top";
        const k = document.createElement("span");
        k.className = "k";
        k.textContent = label;
        const v = document.createElement("b");
        v.textContent = value;
        top.append(k, v);
        b.append(top);
        b.addEventListener("click", () => {
          select(i);
          ro.scrollIntoView({ block: "nearest", behavior: reduceMotion() ? "auto" : "smooth" });
        });
        stats.append(b);
      };
      const runs = (test) => {
        const out = [];
        let a = -1;
        for (let i = 0; i <= days.length; i++) {
          const ok = i < days.length && test(days[i]);
          if (ok && a < 0) a = i;
          if (!ok && a >= 0) { out.push([a, i - 1]); a = -1; }
        }
        return out;
      };
      const best = (key, more) => {
        let b = -1;
        for (let i = 0; i < days.length; i++) {
          const v = key(days[i]);
          if (Number.isFinite(v) && (b < 0 || (more ? v > key(days[b]) : v < key(days[b])))) b = i;
        }
        return b;
      };
      const dayLen = (d) => d.entry.dayLen;
      const full = runs((d) => dayLen(d) >= DAY - 30000), none = runs((d) => !(dayLen(d) > 30000));
      if (full.length) add("Midnight sun", full.map(([a, b]) => span(a, b)).join(" · "), full[0][0]);
      else { const i = best(dayLen, true); add("Longest day", `${dm(i)} · ${len(dayLen(days[i]))}`, i); }
      if (none.length) add("Polar night", none.map(([a, b]) => span(a, b)).join(" · "), none[0][0]);
      else { const i = best(dayLen, false); add("Shortest day", `${dm(i)} · ${len(dayLen(days[i]))}`, i); }
      // By the clock: the run of days sharing the extreme minute.
      for (const [label, key, more] of [["Earliest sunrise", "rise", false], ["Latest sunrise", "rise", true], ["Earliest sunset", "set", false], ["Latest sunset", "set", true]]) {
        const i = best((d) => d[key], more);
        if (i < 0) continue;
        const m = Math.round(days[i][key]);
        let a = i, b = i;
        while (a > 0 && Math.round(days[a - 1][key]) === m) a--;
        while (b < days.length - 1 && Math.round(days[b + 1][key]) === m) b++;
        add(label, `${span(a, b)} · ${clock(days[i][key])}`, i);
      }
    };
    const load = (y, keep) => {
      year = Math.max(1901, Math.min(2099, y));
      ({ base, days } = daylightYear(place, year, spec(), fav, state.settings.highLat));
      // The bars leave out clock changes (owner's request); say so when there are any.
      const most = Math.max(...days.map((d) => d.off - base));
      caption.hidden = !most;
      caption.textContent = most ? `Clock changes are left out so the curve stays smooth: the bars keep to ${offsetLabel(base)} all year. The times written are the clock's, marked “clock ${ahead(most)}” on the days it is ahead. Maghrib to Maghrib counts real time, so a clock change does not add or take away an hour.` : "";
      const want = keep || shown;
      const i = days.findIndex((d) => d.ymd.m === want.m && d.ymd.d === want.d);
      sel = i >= 0 ? i : days.findIndex((d) => d.ymd.m === want.m && d.ymd.d === want.d - 1);
      if (sel < 0) sel = 0;
      mark = days.findIndex((d) => sameYmd(d.ymd, shown));
      ysel.value = String(year);
      cv.setAttribute("aria-label", `One bar per day of ${year}, gold from sunrise to sunset, and under them each day's length from Maghrib to Maghrib. Left and right arrow keys move from day to day.`);
      renderStats();
      readout();
      draw();
    };

    // A tap picks a day; a sideways drag runs through the days. Up and down
    // still scroll the page.
    let down = null;
    const at = (ev) => (geo ? geo.pick(ev.clientX - cv.getBoundingClientRect().left) : sel);
    cv.addEventListener("pointerdown", (ev) => { down = { x: ev.clientX, y: ev.clientY, drag: false }; });
    cv.addEventListener("pointermove", (ev) => {
      if (!down) return;
      const dx = Math.abs(ev.clientX - down.x), dy = Math.abs(ev.clientY - down.y);
      if (!down.drag && dx > 6 && dx > dy) {
        down.drag = true;
        try { cv.setPointerCapture(ev.pointerId); } catch {}
      }
      if (down.drag) select(at(ev));
    });
    cv.addEventListener("pointerup", (ev) => { if (down && !down.drag) select(at(ev)); down = null; });
    cv.addEventListener("pointercancel", () => { down = null; });
    // Quick taps on the bars must not zoom the page (iPhone double-tap).
    cv.addEventListener("touchend", (ev) => { if (ev.cancelable) ev.preventDefault(); }, { passive: false });
    cv.addEventListener("keydown", (ev) => {
      const step = { ArrowLeft: -1, ArrowRight: 1, PageUp: -30, PageDown: 30 }[ev.key];
      if (ev.key === "Home") select(0);
      else if (ev.key === "End") select(days.length - 1);
      else if (step) select(Math.max(0, Math.min(days.length - 1, sel + step)));
      else return;
      ev.preventDefault();
    });

    load(year);
    requestAnimationFrame(draw);
    const onResize = () => draw();
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  });
}

function infoBtn(topic) {
  const b = document.createElement("button");
  b.className = "info";
  b.type = "button";
  b.textContent = "i";
  b.setAttribute("aria-label", `About: ${EXPLAIN[topic].title}`);
  b.addEventListener("click", (e) => { e.stopPropagation(); explain(topic); });
  return b;
}

// Countdown to the favourite's next prayer, always for the real "now".
function renderCountdown() {
  const now = Date.now();
  const fav = byId[state.settings.fav];
  const day = dayFor(now);
  let times = methodTimes(fav, day, state.settings.highLat);
  const order = ["fajr", "sunrise", "dhuhr", "asr", "maghrib", "isha"];
  let next = order.map((k) => [k, times[k]]).find(([, v]) => Number.isFinite(v) && v > now);
  if (!next) {
    const tomorrow = sunDay(state.settings.place, addDays(day.ymd, 1), spec());
    times = methodTimes(fav, tomorrow, state.settings.highLat);
    next = ["fajr", times.fajr];
  }
  const el = $("next");
  el.replaceChildren();
  if (!next || !Number.isFinite(next[1])) { el.textContent = "No prayer times can be placed from the sun today."; return; }
  const [k, v] = next;
  const b = document.createElement("b");
  b.textContent = k === "sunrise" ? "Sunrise" : PRAYER_NAMES[k];
  const favEl = document.createElement("span");
  favEl.className = "fav";
  favEl.textContent = `★ ${fav.short}`;
  el.append(b, text(` in ${dur(v - now)} · ${fmt(v)}${k === "sunrise" ? " (end of Fajr)" : ""} `), favEl);
}

// ---------- tapping marks ----------
function showPop(hit) {
  const pop = $("pop");
  const r = hit.row;
  const favRow = state.rows[0];
  pop.replaceChildren();
  const name = hit.key === "asrHanafi" ? "Asr (Hanafi)" : PRAYER_NAMES[hit.key];
  const head = document.createElement("div");
  head.innerHTML = "";
  const t1 = document.createElement("b");
  t1.textContent = `${r.fav ? "★ " : ""}${r.method.short} · ${name}`;
  const t2 = document.createElement("div");
  t2.className = "pop-time";
  t2.textContent = fmt(hit.value);
  head.append(t1, t2);
  pop.append(head);
  const line = (s) => { const d = document.createElement("div"); d.textContent = s; pop.append(d); return d; };
  if (hit.key === "asrHanafi") {
    line(`${dur(hit.value - r.times.asr)} after the standard Asr (${fmt(r.times.asr)}).`);
  } else if (!r.fav) {
    const f = favRow.times[hit.key];
    if (Number.isFinite(f)) {
      const d = Math.round((hit.value - f) / MIN);
      line(d === 0 ? `Same minute as ${favRow.method.short}.` : `${Math.abs(d)} min ${d < 0 ? "earlier" : "later"} than ${favRow.method.short} (${fmt(f)}).`);
    }
  }
  if (hit.est) {
    const rule = HIGH_LAT_RULES[hit.est.rule].short.toLowerCase();
    const share = { angle: `${hit.est.angle}/60`, seventh: "1/7", middle: "1/2", third: "1/3" }[hit.est.rule];
    const where = hit.key === "fajr" ? "before sunrise" : "after sunset";
    if (hit.est.why === "nosign") line(`Estimated: the sun doesn't get ${hit.est.angle}° below the horizon that night, so the ${rule} rule puts it ${share} of the night ${where}.`);
    else line(`Estimated: at ${hit.est.angle}° it would be ${fmt(hit.est.raw)}; the ${rule} rule caps it at ${share} of the night ${where}.`);
  }
  const go = document.createElement("button");
  go.className = "pop-more";
  go.textContent = "Go to this moment";
  go.addEventListener("click", () => jumpTo(hit.value));
  pop.append(go);
  const topic = hit.key === "asrHanafi" || hit.key === "asr" ? "asr" : hit.est ? "summer" : r.method.explain;
  const more = document.createElement("button");
  more.className = "pop-more";
  more.textContent = `About: ${EXPLAIN[topic].title} →`;
  more.addEventListener("click", () => { hidePop(); explain(topic); });
  pop.append(more);
  pop.hidden = false;
  const plot = $("plot");
  const barsTop = $("bars").getBoundingClientRect().top - plot.getBoundingClientRect().top;
  const pw = Math.min(270, plot.clientWidth - 8);
  pop.style.width = `${pw}px`;
  const x = Math.max(4, Math.min(plot.clientWidth - pw - 4, hit.x - pw / 2));
  pop.style.left = `${x}px`;
  const ph = pop.offsetHeight;
  const yMark = barsTop + hit.y;
  pop.style.top = `${yMark - ph - 12 > 0 ? yMark - ph - 12 : yMark + 14}px`;
}
function hidePop() { const p = $("pop"); if (p) p.hidden = true; }

// A tap on the night band: near a boundary (Maghrib, a third, Fajr) jumps
// exactly to it, anywhere else goes to that time.
function onNightClick(e) {
  const r = $("night").getBoundingClientRect();
  const x = e.clientX - r.left;
  let best = null, bd = 22;
  for (const h of state.nightHits || []) {
    const d = Math.abs(h.x - x);
    if (d < bd) { bd = d; best = h; }
  }
  jumpTo(best ? best.t : tOf(state.day, Math.max(0, Math.min(r.width, x)), r.width));
}

function onBarsClick(e) {
  const r = $("bars").getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  const n = state.names.find((n) => y >= n.y0 && y <= n.y1 && x <= n.x1);
  if (n) { hidePop(); explain(n.row.method.explain); return; }
  let best = null, bd = 22;
  for (const h of state.hits) {
    if (Math.abs(h.y - y) > 16) continue;
    const d = Math.abs(h.x - x);
    if (d < bd) { bd = d; best = h; }
  }
  if (best) showPop(best);
  else hidePop();
}

// ---------- scrubbing ----------
function setupScrub() {
  const g = $("graph");
  let drag = null;
  const pos = (e) => {
    const r = g.getBoundingClientRect();
    return { x: Math.max(0, Math.min(r.width, e.clientX - r.left)), y: e.clientY - r.top, w: r.width };
  };
  g.addEventListener("pointerdown", (e) => {
    g.setPointerCapture(e.pointerId);
    const p = pos(e);
    drag = { id: e.pointerId, x0: p.x, moved: false };
  });
  g.addEventListener("pointermove", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const p = pos(e);
    if (!drag.moved && Math.abs(p.x - drag.x0) < 5) return;
    drag.moved = true;
    state.live = false;
    state.cursor = tOf(state.day, p.x, p.w);
    hidePop();
    renderCursor();
  });
  g.addEventListener("pointerup", (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    const wasDrag = drag.moved;
    drag = null;
    if (!wasDrag) onGraphTap(pos(e));
  });
  g.addEventListener("pointercancel", () => { drag = null; });
  g.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    state.live = false;
    state.cursor = Math.max(state.day.start, Math.min(state.day.end, state.cursor + (e.key === "ArrowRight" ? 10 : -10) * MIN));
    renderCursor();
  });
}

// A tap on the graph: an angle label jumps to that angle, a marker on the
// curve jumps exactly to its moment, anywhere else goes to that time.
function onGraphTap({ x, y, w }) {
  if (x > w - 48) {
    const lab = state.labels.find((l) => Math.abs(l.y - y) <= 9);
    if (lab) { jumpToAngle(lab.angle); return; }
  }
  let best = null, bd = 22;
  for (const m of state.markers) {
    const d = Math.hypot(m.x - x, m.y - y);
    if (d < bd) { bd = d; best = m; }
  }
  if (best) { jumpTo(best.m.t); return; }
  jumpTo(tOf(state.day, x, w));
}

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function jumpTo(t, { scroll = false } = {}) {
  state.live = false;
  state.cursor = Math.max(state.day.start, Math.min(state.day.end, t));
  hidePop();
  renderCursor();
  if (scroll) $("plot").scrollIntoView({ behavior: reduceMotion() ? "auto" : "smooth", block: "start" });
}

// The next time (after the cursor) the sun is `angle`° below the horizon.
function jumpToAngle(angle) {
  const { rising, setting } = timesAtAltitude(state.day, -angle);
  const found = [rising, setting].filter(Number.isFinite);
  if (!found.length) { toast(`The sun doesn't get ${angle}° below the horizon on this day.`); return; }
  jumpTo(found.find((x) => x > state.cursor + 30000) ?? found[0]);
}

const degText = (v) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(1)}°`;

// Type an angle, see when the sun is there (rising and setting), jump.
// Or pick a prayer of the favourite: its angle is set and the view jumps there.
function openAngleSheet() {
  const day = state.day;
  const { lat, lon } = state.settings.place;
  const now = sunAltitude(state.cursor, lat, lon);
  // Twilight angles are what people type, so "below the horizon" is the
  // default; the current angle is prefilled only when the sun is below.
  let below = true;
  openSheet(({ title, body, setDone }) => {
    title.textContent = "Go to an angle";
    body.append(para("Type the sun's angle, pick a prayer, or choose a time of day below."));
    const row = document.createElement("div");
    row.className = "angle-input-row";
    const input = document.createElement("input");
    input.type = "text";
    input.inputMode = "decimal";
    input.enterKeyHint = "go";
    input.autocomplete = "off";
    input.className = "angle-input";
    input.setAttribute("aria-label", "Angle in degrees");
    input.value = now < 0 ? Math.abs(now).toFixed(1) : "";
    input.placeholder = "18";
    const unit = document.createElement("span");
    unit.className = "angle-unit";
    unit.textContent = "°";
    row.append(input, unit);
    const seg = document.createElement("div");
    seg.className = "seg";
    seg.setAttribute("role", "radiogroup");
    const segBtn = (label, val) => {
      const b = document.createElement("button");
      b.type = "button";
      b.setAttribute("role", "radio");
      b.textContent = label;
      b.addEventListener("click", () => { below = val; update(); });
      seg.appendChild(b);
      return b;
    };
    const bBelow = segBtn("Below the horizon", true);
    const bAbove = segBtn("Above the horizon", false);
    const results = document.createElement("div");
    results.className = "angle-results";
    const note = para("", "note");

    const quick = document.createElement("div");
    quick.className = "quick";
    for (const [label, v] of [["Sunrise · sunset", 0.833], ["6°", 6], ["12°", 12], ["15°", 15], ["17°", 17], ["18°", 18], ["19.5°", 19.5]]) {
      const c = document.createElement("button");
      c.type = "button";
      c.className = "chip";
      c.textContent = label;
      c.addEventListener("click", () => { input.value = String(v); below = true; update(); });
      quick.appendChild(c);
    }

    // Prayers of the favourite: name, time and the sun's angle at that time.
    const fav = state.rows[0];
    const grid = document.createElement("div");
    grid.className = "prayer-grid";
    for (const k of PRAYERS) {
      const tm = fav.times[k];
      if (!Number.isFinite(tm)) continue;
      const a = sunAltitude(tm, lat, lon);
      const b = document.createElement("button");
      b.type = "button";
      b.className = "prayer-cell";
      b.setAttribute("aria-label", `${PRAYER_NAMES[k]}, ${fmt(tm)}, sun at ${degText(a)}`);
      const n = document.createElement("b");
      n.textContent = PRAYER_NAMES[k];
      const tt = document.createElement("span");
      tt.textContent = fmt(tm);
      const aa = document.createElement("small");
      aa.textContent = degText(a) + (fav.times.est && fav.times.est[k] ? " · est." : "");
      b.append(n, tt, aa);
      b.addEventListener("click", () => {
        input.value = Math.abs(a).toFixed(1);
        below = a < 0;
        update();
        closeSheet();
        jumpTo(tm);
      });
      grid.appendChild(b);
    }

    // A time of day (owner's request): that clock time within the day shown,
    // so a time after midnight is the end of its night. The top-right button
    // goes to whichever was changed last, the angle or the time.
    const trow = document.createElement("div");
    trow.className = "time-row";
    const tin = document.createElement("input");
    tin.type = "time";
    tin.step = "60";
    tin.className = "time-input";
    tin.setAttribute("aria-label", "Time of day");
    tin.value = fmt(state.cursor);
    const tday = document.createElement("span");
    tday.className = "time-day";
    trow.append(tin, tday);
    const tres = document.createElement("div");
    tres.className = "angle-results";
    const timeIn = (hh, mm) => {
      const at = (ymd) => zonedToUtc(spec(), ymd.y, ymd.m, ymd.d, hh, mm);
      let t = at(day.ymd);
      if (t < day.start) t = at(addDays(day.ymd, 1));
      else if (t >= day.end) t = at(addDays(day.ymd, -1));
      return Math.max(day.start, Math.min(day.end, t));
    };
    function updateTime(apply) {
      tres.replaceChildren();
      const m = /^(\d{1,2}):(\d{2})/.exec(tin.value);
      if (!m) { tday.textContent = ""; if (apply) update(); return; } // cleared: the angle has the button again
      const t = timeIn(Number(m[1]), Number(m[2]));
      const a = sunAltitude(t, lat, lon), up = sunAltitude(t + MIN, lat, lon) > a;
      tday.textContent = ymdText(ymdOf(spec(), t));
      const b = document.createElement("button");
      b.type = "button";
      b.className = apply ? "result result-default" : "result";
      const l = document.createElement("span");
      l.textContent = `Sun at ${degText(a)}, ${up ? "rising" : "setting"}`;
      const tm = document.createElement("b");
      tm.textContent = fmt(t);
      b.append(l, tm);
      b.addEventListener("click", () => { closeSheet(); jumpTo(t); });
      tres.appendChild(b);
      if (apply) {
        results.querySelectorAll(".result-default").forEach((e) => e.classList.remove("result-default"));
        setDone(`Go to ${fmt(t)}`, () => jumpTo(t));
      }
    }
    tin.addEventListener("input", () => updateTime(true));
    tin.addEventListener("change", () => updateTime(true));

    body.append(row, seg, results, note, h3("Angles"), quick, h3(`Prayers · ★ ${fav.method.short}`), grid, h3("Time of day"), trow, tres);

    const value = () => {
      const s = input.value.trim().replace(",", ".").replace("−", "-");
      if (s.startsWith("-")) below = true;
      const v = Math.abs(parseFloat(s));
      return Number.isFinite(v) ? Math.min(90, v) : null;
    };
    let found = [];
    const nearest = (list) => list.reduce((a, b) => (Math.abs(b - state.cursor) < Math.abs(a - state.cursor) ? b : a));
    function update() {
      // The angle (typed, a chip, below/above) takes the top-right button back from the time.
      tres.querySelectorAll(".result-default").forEach((e) => e.classList.remove("result-default"));
      bBelow.setAttribute("aria-checked", String(below));
      bAbove.setAttribute("aria-checked", String(!below));
      results.replaceChildren();
      found = [];
      const v = value();
      const range = `from ${degText(day.minAlt)} to ${degText(day.maxAlt)}`;
      if (v === null) {
        setDone(null, null);
        note.textContent = `Type a number between 0 and 90. On ${ymdText(day.ymd)} the sun goes ${range} here.`;
        return;
      }
      const { rising, setting } = timesAtAltitude(day, below ? -v : v);
      const both = [rising, setting].filter(Number.isFinite);
      // The top-right button goes to the crossing nearest the time shown.
      const target = both.length ? nearest(both) : null;
      if (target !== null) setDone(`Go to ${fmt(target)}`, () => jumpTo(target));
      else setDone(null, null);
      for (const [label, t] of [["Rising · morning", rising], ["Setting · evening", setting]]) {
        if (!Number.isFinite(t)) continue;
        found.push(t);
        const b = document.createElement("button");
        b.type = "button";
        b.className = t === target ? "result result-default" : "result";
        const l = document.createElement("span");
        l.textContent = label;
        const tm = document.createElement("b");
        tm.textContent = fmt(t);
        b.append(l, tm);
        b.addEventListener("click", () => { closeSheet(); jumpTo(t); });
        results.appendChild(b);
      }
      note.textContent = found.length
        ? `On ${ymdText(day.ymd)} the sun goes ${range} here.`
        : `On ${ymdText(day.ymd)} the sun never gets ${v}° ${below ? "below" : "above"} the horizon here: it goes ${range}.`;
    }
    input.addEventListener("input", update);
    input.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      e.preventDefault();
      if (!found.length) return;
      const t = nearest(found);
      closeSheet();
      jumpTo(t);
    });
    update();
    updateTime(false);
  });
}

// "How prayer times work": the five windows on today's curve, then the logic.
function openPrayersGuide() {
  const G = PRAYERS_GUIDE;
  openSheet(({ title, body }) => {
    title.textContent = G.title;
    body.append(para(G.intro));
    const day = state.day;
    if (day && Number.isFinite(day.sunrise) && Number.isFinite(day.sunset)) {
      const fav = byId[state.settings.fav];
      const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
      svg.setAttribute("class", "diagram");
      svg.setAttribute("role", "img");
      svg.setAttribute("aria-label", "The five prayer windows on today's sun curve");
      body.append(svg, para(`${ymdText(day.ymd)} at ${state.settings.place.name}, with ${fav.short}. A timetable gives the moment each window opens.`, "note"));
      const times = methodTimes(fav, day, state.settings.highLat);
      const draw = () => drawPrayerDiagram(svg, day, times, { width: Math.max(260, svg.clientWidth || body.clientWidth - 32), fmt });
      requestAnimationFrame(draw);
    }
    for (const s of G.sections) {
      const h = document.createElement("h3");
      h.className = "guide-h";
      if (s.key) {
        const dot = document.createElement("span");
        dot.className = "guide-dot";
        dot.style.background = WINDOW_COLORS[s.key];
        h.appendChild(dot);
      }
      h.append(text(s.title));
      body.append(h);
      for (const p of s.text) body.append(para(p));
      if (s.more) {
        const more = document.createElement("button");
        more.type = "button";
        more.className = "more-link";
        more.textContent = `More: ${EXPLAIN[s.more].title} →`;
        more.addEventListener("click", () => explain(s.more));
        body.append(more);
      }
    }
    const ul = document.createElement("ul");
    ul.className = "links";
    for (const [label, url] of G.links) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = label;
      li.appendChild(a); ul.appendChild(li);
    }
    body.append(ul);
  });
}

function goLive() {
  state.live = true;
  state.ymd = null;
  rebuild();
}

// ‹ › on the main screen: the day before or after, at the same clock time
// (the end of the night, after midnight, stays the end of the night).
function stepDay(n) {
  if (!state.day) return;
  const ymd = addDays(state.day.ymd, n);
  const t = sameClockOn(ymd);
  state.live = false;
  state.ymd = ymd;
  state.day = sunDay(state.settings.place, ymd, spec());
  state.cursor = Math.max(state.day.start, Math.min(state.day.end, t));
  state.rows = orderRows(timesFor(state.day));
  hidePop();
  renderStatic();
  renderCursor();
}

// The cursor's clock time on the day `ymd` (as ‹ › go: a time after midnight
// stays at the end of that day's night).
function sameClockOn(ymd) {
  const p = localParts(spec(), state.cursor);
  const off = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(state.day.ymd.y, state.day.ymd.m - 1, state.day.ymd.d)) / DAY);
  const c = addDays(ymd, off);
  return zonedToUtc(spec(), c.y, c.m, c.d, p.hh, p.mm) + p.ss * 1000;
}
const dayDiff = (a, b) => Math.round((Date.UTC(a.y, a.m - 1, a.d) - Date.UTC(b.y, b.m - 1, b.d)) / DAY);

// Any instant, on whichever day holds it (the Moon card's phases).
function goToInstant(t) {
  if (t >= state.day.start && t < state.day.end) { jumpTo(t); return; }
  state.live = false;
  state.day = dayFor(t);
  state.ymd = state.day.ymd;
  state.cursor = Math.max(state.day.start, Math.min(state.day.end, t));
  state.rows = orderRows(timesFor(state.day));
  hidePop();
  renderStatic();
  renderCursor();
}

function onDatePicked(v) {
  if (!v) return;
  const [y, m, d] = v.split("-").map(Number);
  const now = localParts(spec(), Date.now());
  state.live = false;
  state.ymd = { y, m, d };
  state.day = sunDay(state.settings.place, state.ymd, spec());
  const t = zonedToUtc(spec(), y, m, d, now.hh, now.mm);
  state.cursor = Math.max(state.day.start, Math.min(state.day.end, t));
  state.rows = orderRows(timesFor(state.day));
  renderStatic();
  renderCursor();
}

// ---------- sheets ----------
const stack = [];
function openSheet(build, { replace = false, closable = true } = {}) {
  const dlg = $("sheet");
  if (replace) stack.pop();
  else if (stack.length && dlg.open) stack[stack.length - 1].scroll = dlg.querySelector(".sheet-body")?.scrollTop || 0;
  stack.push({ build, closable });
  renderSheet();
  if (!dlg.open) dlg.showModal();
}
function renderSheet() {
  const dlg = $("sheet");
  const top = stack[stack.length - 1];
  dlg.replaceChildren();
  const inner = document.createElement("div");
  inner.className = "sheet-inner";
  dlg.appendChild(inner);
  const head = document.createElement("div");
  head.className = "sheet-head";
  const h = document.createElement("h2");
  head.appendChild(h);
  let done = null;
  top.doneAction = null;
  if (top.closable) {
    done = document.createElement("button");
    done.className = "chip";
    done.textContent = stack.length > 1 ? "Back" : "Done";
    done.addEventListener("click", () => {
      const act = top.doneAction;
      closeSheet();
      if (act) act();
    });
    head.appendChild(done);
  }
  inner.appendChild(head);
  const body = document.createElement("div");
  body.className = "sheet-body";
  inner.appendChild(body);
  // A sheet can turn its top-right button into its main action
  // (e.g. "Go to 06:34"); with no action it just closes.
  const setDone = (label, action) => {
    top.doneAction = action || null;
    if (!done) return;
    done.textContent = label || (stack.length > 1 ? "Back" : "Done");
    done.classList.toggle("chip-now", !!action);
  };
  top.cleanup = top.build({ title: h, body, inner, head, setDone });
}
function closeSheet() {
  const dlg = $("sheet");
  const top = stack.pop();
  if (top && typeof top.cleanup === "function") top.cleanup();
  if (stack.length) {
    renderSheet();
    // Back where the sheet below was scrolled to (e.g. after an (i)).
    const under = stack[stack.length - 1], b = dlg.querySelector(".sheet-body");
    if (under.scroll && b) b.scrollTop = under.scroll;
  } else dlg.close();
}

function explain(topic) {
  const x = EXPLAIN[topic];
  openSheet(({ title, body }) => {
    title.textContent = x.title;
    for (const p of x.body) { const e = document.createElement("p"); e.textContent = p; body.appendChild(e); }
    const ul = document.createElement("ul");
    ul.className = "links";
    for (const [label, url] of x.links) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = label;
      li.appendChild(a); ul.appendChild(li);
    }
    body.appendChild(ul);
  });
}

function choice(label, sub, checked, onPick, info) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "choice";
  b.setAttribute("role", "radio");
  b.setAttribute("aria-checked", String(checked));
  const dot = document.createElement("span");
  dot.className = "dot";
  const t = document.createElement("span");
  t.className = "t";
  const bb = document.createElement("b");
  bb.textContent = label;
  t.appendChild(bb);
  if (sub) { const s = document.createElement("span"); s.textContent = sub; t.appendChild(s); }
  b.append(dot, t);
  if (info) b.appendChild(infoBtn(info));
  b.addEventListener("click", onPick);
  return b;
}
function h3(t) { const e = document.createElement("h3"); e.textContent = t; return e; }
function para(t, cls) { const e = document.createElement("p"); e.textContent = t; if (cls) e.className = cls; return e; }
function button(label, cls, onClick) {
  const b = document.createElement("button");
  b.type = "button"; b.className = `btn ${cls || ""}`; b.textContent = label;
  b.addEventListener("click", onClick);
  return b;
}

function openSettings() {
  openSheet(({ title, body }) => {
    title.textContent = "Settings";
    const s = state.settings;
    body.append(h3("Favourite method"));
    const favBox = document.createElement("div");
    favBox.setAttribute("role", "radiogroup");
    for (const m of METHODS) {
      favBox.appendChild(choice(m.name, methodSummary(m), s.fav === m.id, () => {
        s.fav = m.id; saveSettings(); rebuild(); renderSheet();
      }, m.explain));
    }
    body.append(favBox);

    body.append(h3("Place"));
    body.append(para(`${s.place.name} · ${coordsText(s.place)}`));
    body.append(button("Change place", "", () => openPlace()));

    body.append(h3("Summer rule"));
    const hl = document.createElement("div");
    hl.setAttribute("role", "radiogroup");
    for (const [id, r] of Object.entries(HIGH_LAT_RULES)) {
      hl.appendChild(choice(r.label, id === "method" ? "One third for Istanbul 2021, angle-based for the others" : "", s.highLat === id, () => {
        s.highLat = id; saveSettings(); rebuild(); renderSheet();
      }, id === "method" ? "summer" : null));
    }
    body.append(hl);

    body.append(h3("Time zone"));
    const sel = document.createElement("select");
    sel.className = "select";
    sel.setAttribute("aria-label", "Time zone");
    const auto = s.place.zone;
    const autoLabel = auto.zone ? auto.zone : offsetLabel(auto.fixed);
    const opt = (v, l, parent = sel) => { const o = document.createElement("option"); o.value = v; o.textContent = l; parent.appendChild(o); };
    opt("auto", `Automatic · ${autoLabel}`);
    const gFixed = document.createElement("optgroup");
    gFixed.label = "Fixed offset";
    const offs = [];
    for (let h = -12; h <= 14; h++) offs.push(h * 60);
    offs.push(-210, 210, 270, 330, 345, 390, 570, 630);
    offs.sort((a, b) => a - b).forEach((o) => opt(`fixed:${o}`, offsetLabel(o), gFixed));
    sel.appendChild(gFixed);
    const gZones = document.createElement("optgroup");
    gZones.label = "Time zones";
    let zones = [];
    try { zones = Intl.supportedValuesOf("timeZone"); } catch { zones = [...new Set(Object.values(COUNTRY_ZONES).flat().map((z) => z[0]))].sort(); }
    zones.forEach((z) => opt(`zone:${z}`, z.replace(/_/g, " "), gZones));
    sel.appendChild(gZones);
    sel.value = s.tz || "auto";
    sel.addEventListener("change", () => { s.tz = sel.value; saveSettings(); rebuild(); });
    const tzRow = document.createElement("div");
    tzRow.style.display = "flex";
    tzRow.style.gap = "10px";
    tzRow.style.alignItems = "center";
    tzRow.append(sel, infoBtn("timezone"));
    body.append(tzRow);

    body.append(h3("Rules"));
    const updated = [RULES_UPDATED, TZ_RULES_UPDATED].sort().pop();
    const [y, m, d] = updated.split("-").map(Number);
    body.append(para(`Methods and time-zone rules last updated on ${dateLong.format(new Date(Date.UTC(y, m - 1, d, 12)))}. The times themselves are computed on this phone for any day.`));

    body.append(h3("How prayer times work"));
    body.append(button("Read the guide", "", () => openPrayersGuide()));

    body.append(h3("About"));
    body.append(para("Nothing you enter leaves this phone. Your place, favourite, summer rule and time zone are kept on this phone only. Works offline once opened."));
    const ul = document.createElement("ul");
    ul.className = "links";
    for (const [label, url] of [
      ["Borders: Natural Earth (public domain)", "https://www.naturalearthdata.com/"],
      ["Towns in France and Morocco: GeoNames (CC BY 4.0)", "https://www.geonames.org/"],
      ["Formulas: PrayTimes and Jean Meeus", "https://praytimes.org/calculation"],
    ]) {
      const li = document.createElement("li");
      const a = document.createElement("a");
      a.href = url; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = label;
      li.appendChild(a); ul.appendChild(li);
    }
    body.append(ul);
  });
}

// ---------- place ----------
async function setPlace(p, { keepFav = true } = {}) {
  await loadGeo();
  const d = describePlace(p.lat, p.lon);
  const place = { name: p.name || d.name, lat: +p.lat.toFixed(4), lon: +p.lon.toFixed(4), cc: d.cc, cont: d.cont, country: d.country };
  place.zone = zoneFor(place.lat, place.lon, place.cc);
  state.settings.place = place;
  if (!keepFav) state.settings.fav = regionalDefault(place);
  saveSettings();
  state.live = true; state.ymd = null;
  rebuild();
  return place;
}
function regionalDefault(place) {
  return REGION_DEFAULTS[place.cc] || CONTINENT_DEFAULTS[place.cont] || "mwl";
}

function locate() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) { reject(new Error("unsupported")); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      (err) => reject(err),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 }
    );
  });
}
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast";
  t.setAttribute("role", "status");
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 3500);
}

// The map sheet. onDone(point) is called with the chosen point.
function openPlace(onDone) {
  openSheet(({ title, body, inner }) => {
    title.textContent = "Place";
    body.remove();
    const tools = document.createElement("div");
    tools.className = "map-tools";
    const search = document.createElement("input");
    search.className = "map-search";
    search.type = "search";
    search.placeholder = "Find a town (offline)";
    search.setAttribute("aria-label", "Find a town");
    search.autocomplete = "off";
    const gps = document.createElement("button");
    gps.className = "chip";
    gps.type = "button";
    gps.textContent = "Locate me";
    tools.append(search, gps);
    const wrap = document.createElement("div");
    wrap.className = "map-wrap";
    const results = document.createElement("div");
    results.className = "results";
    results.hidden = true;
    const zoom = document.createElement("div");
    zoom.className = "map-zoom";
    const zin = document.createElement("button"); zin.textContent = "+"; zin.setAttribute("aria-label", "Zoom in");
    const zout = document.createElement("button"); zout.textContent = "−"; zout.setAttribute("aria-label", "Zoom out");
    zoom.append(zin, zout);
    wrap.append(results, zoom);
    const foot = document.createElement("div");
    foot.className = "map-foot";
    const coords = document.createElement("div");
    coords.className = "map-coords";
    coords.textContent = "Tap the map to choose a point.";
    const use = button("Use this place", "btn-primary", () => {});
    use.disabled = true;
    use.style.opacity = "0.5";
    foot.append(coords, use);
    inner.append(tools, wrap, foot);

    let picked = null;
    let map = null;
    const cur = state.settings.place;
    const show = (p) => {
      picked = p;
      coords.replaceChildren();
      const b = document.createElement("b");
      b.textContent = p.name;
      coords.append(b, text(`${coordsText(p)}${p.country && p.country !== p.name ? ` · ${p.country}` : ""}`));
      use.disabled = false;
      use.style.opacity = "1";
    };
    loadGeo().then(() => {
      map = mountMap(wrap, { lat: cur ? cur.lat : undefined, lon: cur ? cur.lon : undefined, picked: !!cur, onChange: show });
      if (cur) show({ lat: cur.lat, lon: cur.lon, ...describePlace(cur.lat, cur.lon), name: cur.name });
    });
    zin.addEventListener("click", () => map && map.zoom(2));
    zout.addEventListener("click", () => map && map.zoom(0.5));
    search.addEventListener("input", () => {
      const list = map ? map.search(search.value) : [];
      results.replaceChildren();
      results.hidden = !list.length;
      for (const t of list) {
        const b = document.createElement("button");
        b.type = "button";
        b.append(text(t.name));
        const sm = document.createElement("small");
        sm.textContent = t.cc;
        b.append(sm);
        b.addEventListener("click", () => {
          results.hidden = true; search.value = t.name; search.blur();
          map.goTo(t.lat, t.lon, 90);
        });
        results.appendChild(b);
      }
    });
    gps.addEventListener("click", async () => {
      gps.textContent = "Locating…";
      try {
        const p = await locate();
        map && map.goTo(p.lat, p.lon, 120);
      } catch (e) {
        toast(e && e.code === 1 ? "Location was not allowed. Pick the place on the map instead." : "Couldn't get your location. Pick the place on the map instead.");
      }
      gps.textContent = "Locate me";
    });
    use.addEventListener("click", async () => {
      if (!picked) return;
      const keep = !!state.settings.place;
      await setPlace({ lat: picked.lat, lon: picked.lon, name: picked.name }, { keepFav: true });
      if (onDone) onDone(state.settings.place, keep);
      else closeSheet();
    });
    return () => map && map.destroy();
  }, { closable: !!state.settings.place });
}

// ---------- first launch ----------
function onboarding() {
  openSheet(({ title, body }) => {
    title.textContent = "";
    const icon = document.createElement("img");
    icon.src = "icons/icon-192.png"; icon.alt = ""; icon.className = "welcome-icon";
    const h = document.createElement("h1");
    h.className = "welcome-title"; h.textContent = "Dawnline";
    body.append(icon, h);
    body.append(para("Where the sun is, and what each calculation method gives for every prayer of the day."));
    body.append(para("First, the place. Your position is used only when you tap “Locate me”, and stays on this phone."));
    body.append(button("Locate me", "btn-primary", async (e) => {
      e.target.textContent = "Locating…";
      try {
        const p = await locate();
        await setPlace(p, { keepFav: false });
        chooseConvention();
      } catch (err) {
        e.target.textContent = "Locate me";
        toast(err && err.code === 1 ? "Location was not allowed. Pick the place on the map instead." : "Couldn't get your location. Pick the place on the map instead.");
      }
    }));
    body.append(button("Pick on the map", "", () => openPlace(() => { state.settings.fav = regionalDefault(state.settings.place); saveSettings(); rebuild(); chooseConvention(true); })));
  }, { closable: false });
}

function chooseConvention(fromMap) {
  const place = state.settings.place;
  openSheet(({ title, body }) => {
    title.textContent = place.name;
    const finish = () => { saveSettings(); rebuild(); while (stack.length) stack.pop(); $("sheet").close(); };
    if (place.cc === "FR") {
      body.append(para("Which convention does your mosque use? You can change it any time in Settings."));
      const opts = [
        ["france12", "12° · Musulmans de France", "The most widespread French calendar"],
        ["france15", "15°", "Used by some mosques"],
        ["gmp", "Grande Mosquée de Paris", "Its own timetable: Isha 1 h 30 after sunset"],
        ["istanbul", "Istanbul 2021", "Diyanet and the European Council for Fatwa"],
      ];
      for (const [id, l, sub] of opts) body.append(choice(l, sub, false, () => { state.settings.fav = id; finish(); }));
      body.append(choice("Not sure", "Starts with 12°, the most widespread French calendar", false, () => {
        state.settings.fav = "france12"; finish(); toast("12° preselected: the most widespread French calendar.");
      }));
      const why = document.createElement("button");
      why.type = "button"; why.className = "inline-info";
      why.append(infoBtn("france"), text("Why France has 12°, 15° and 18°"));
      why.addEventListener("click", () => explain("france"));
      body.append(why);
    } else {
      const m = byId[state.settings.fav];
      body.append(para(place.cc === "MA" || place.cc === "EH"
        ? "Morocco's official method (Ministry of Habous) is your favourite."
        : `Suggested for ${place.country || "this place"}: ${m.name}. You can pick another one now or later in Settings.`));
      for (const mm of METHODS) {
        body.append(choice(mm.name, methodSummary(mm), mm.id === state.settings.fav, () => { state.settings.fav = mm.id; finish(); }));
      }
      body.append(button("Continue", "btn-primary", finish));
    }
  }, { replace: !!fromMap, closable: false });
}

// ---------- start ----------
function tick() {
  if (!state.settings.place) return;
  if (state.live) {
    const now = Date.now();
    if (!state.day || now >= state.day.end || now < state.day.start) rebuild();
    else { state.cursor = now; renderCursor(); }
  }
  renderCountdown();
}

function init() {
  $("settingsBtn").addEventListener("click", openSettings);
  $("guideBtn").addEventListener("click", openPrayersGuide);
  $("angleBtn").addEventListener("click", () => state.day && openAngleSheet());
  $("placeBtn").addEventListener("click", () => openPlace());
  $("nowBtn").addEventListener("click", goLive);
  $("dateInput").addEventListener("change", (e) => onDatePicked(e.target.value));
  $("prevDay").addEventListener("click", () => stepDay(-1));
  $("nextDay").addEventListener("click", () => stepDay(1));
  $("bars").addEventListener("click", onBarsClick);
  $("night").addEventListener("click", onNightClick);
  $("nightInfo").appendChild(infoBtn("thirds"));
  $("graphInfo").appendChild(infoBtn("dawn"));
  $("barsInfo").appendChild(infoBtn("summer"));
  document.addEventListener("click", (e) => { if (!e.target.closest("#pop") && !e.target.closest("#bars")) hidePop(); });
  $("sheet").addEventListener("cancel", (e) => { e.preventDefault(); if (stack.length && stack[stack.length - 1].closable) closeSheet(); });
  setupScrub();
  watchMoonCard();
  darkQuery.addEventListener("change", () => state.day && renderCursor());
  let lastW = 0;
  new ResizeObserver(() => {
    const w = $("plot").clientWidth;
    if (state.day && Math.abs(w - lastW) > 1) { lastW = w; renderStatic(); renderCursor(); }
  }).observe($("plot"));
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  setInterval(tick, 15000);
  $("main").hidden = false;
  if (state.settings.place) rebuild();
  else { paintSky(-14); onboarding(); }
  if ("serviceWorker" in navigator) {
    // When an update (new cache version) takes over, reload once to show it.
    // Not on the very first visit, when there was no worker before.
    const hadWorker = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register("sw.js").catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (hadWorker && !reloaded) { reloaded = true; location.reload(); } });
  }
}
init();
