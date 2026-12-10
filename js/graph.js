// The sun graph and the method bars, drawn as SVG on one shared time axis.
import { sunAltitude } from "./astro.js";
import { makeScale } from "./scale.js";
import { localParts } from "./tz.js";
import { PRAYERS } from "./prayer.js";

const NS = "http://www.w3.org/2000/svg";
const MIN = 60000;
export const ANGLES = [12, 15, 17, 17.5, 18, 18.5, 19, 19.5];

function el(name, attrs = {}, parent) {
  const e = document.createElementNS(NS, name);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}

export function xOf(day, t, w) {
  return ((t - day.start) / (day.end - day.start)) * w;
}
export function tOf(day, x, w) {
  return day.start + (x / w) * (day.end - day.start);
}

// Sun graph. opts: { width, height, favAngles: [fajr, isha], now }
export function drawGraph(svg, day, opts) {
  const { width: W, height: H } = opts;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.replaceChildren();
  const frac = makeScale(day.minAlt, day.maxAlt);
  const y = (a) => frac(a) * H;
  const { lat, lon } = day.place;

  const defs = el("defs", {}, svg);
  const g = el("linearGradient", { id: "sg-day", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
  el("stop", { offset: 0, class: "sg-day-top" }, g);
  el("stop", { offset: 1, class: "sg-day-bot" }, g);
  const clipAbove = el("clipPath", { id: "sg-above" }, defs);
  el("rect", { x: 0, y: 0, width: W, height: y(0) }, clipAbove);
  const clipBelow = el("clipPath", { id: "sg-below" }, defs);
  el("rect", { x: 0, y: y(0), width: W, height: H - y(0) }, clipBelow);

  // Twilight bands (civil, nautical, astronomical, night).
  const bands = [[0, -6, "band-civil"], [-6, -12, "band-nautical"], [-12, -18, "band-astro"], [-18, -90, "band-night"]];
  const cy = (a) => Math.max(0, Math.min(H, y(a)));
  for (const [a, b, cls] of bands) {
    const top = cy(a), bot = cy(b);
    if (bot > top) el("rect", { x: 0, y: top, width: W, height: bot - top, class: cls }, svg);
  }
  el("rect", { x: 0, y: 0, width: W, height: cy(0), class: "band-day" }, svg);

  // Dashed angle lines.
  const fav = new Set(opts.favAngles || []);
  for (const a of ANGLES) {
    el("line", { x1: 0, x2: W, y1: y(-a), y2: y(-a), class: fav.has(a) ? "angle angle-fav" : "angle" }, svg);
  }

  // Sun path.
  const pts = [];
  const step = 6 * MIN;
  for (let t = day.start; t <= day.end + 1; t += step) pts.push([xOf(day, t, W), y(sunAltitude(t, lat, lon))]);
  const d = pts.map((p, i) => (i ? "L" : "M") + p[0].toFixed(1) + " " + p[1].toFixed(1)).join("");
  const area = d + `L${W} ${H}L0 ${H}Z`;
  el("path", { d: area, class: "curve-fill", "clip-path": "url(#sg-above)" }, svg);
  el("path", { d, class: "curve curve-night", "clip-path": "url(#sg-below)" }, svg);
  el("path", { d, class: "curve curve-day", "clip-path": "url(#sg-above)" }, svg);

  // Horizon.
  el("line", { x1: 0, x2: W, y1: y(0), y2: y(0), class: "horizon" }, svg);

  // Angle labels on the right. The favourite's angles always get a label
  // (nudged apart if they are close); the others only where there is room.
  const MINGAP = 10;
  const placed = [];
  const labels = [];
  const label = (a, yy, isFav) => {
    placed.push(yy);
    labels.push({ angle: a, y: yy - 6 });
    const t = el("text", { x: W - 4, y: yy - 2.5, class: isFav ? "angle-label angle-label-fav" : "angle-label", "text-anchor": "end", "data-angle": a }, svg);
    t.textContent = `${a}°`;
  };
  const favs = ANGLES.filter((a) => fav.has(a)).sort((a, b) => a - b).map((a) => ({ a, y: y(-a) }));
  for (let i = 1; i < favs.length; i++) {
    const gap = favs[i].y - favs[i - 1].y;
    if (gap < MINGAP) { const mid = (favs[i].y + favs[i - 1].y) / 2; favs[i - 1].y = mid - MINGAP / 2; favs[i].y = mid + MINGAP / 2; }
  }
  favs.forEach((f) => label(f.a, f.y, true));
  const PRIORITY = [18, 15, 12, 19.5, 17, 19, 18.5, 17.5];
  for (const a of [...ANGLES].filter((a) => !fav.has(a)).sort((a, b) => PRIORITY.indexOf(a) - PRIORITY.indexOf(b))) {
    const yy = y(-a);
    if (placed.some((p) => Math.abs(p - yy) < MINGAP)) continue;
    label(a, yy, false);
  }
  const h0 = el("text", { x: W - 4, y: y(0) - 3, class: "angle-label horizon-label", "text-anchor": "end" }, svg);
  h0.textContent = "0°";
  return { y, labels };
}

// Small markers on the curve for each named moment (sunrise, sunset, noon,
// each twilight angle). Returns their positions for tap-to-jump.
export function drawMoments(svg, day, moments, opts) {
  const { width: W, height: H, favAngles = [] } = opts;
  const frac = makeScale(day.minAlt, day.maxAlt);
  svg.querySelector(".moments")?.remove();
  const g = el("g", { class: "moments", "aria-hidden": "true" });
  const sun = svg.querySelector(".sun");
  svg.insertBefore(g, sun || null);
  const fav = new Set(favAngles);
  return moments.map((m) => {
    // The solar midnights sit on the edges: keep their dots inside.
    const x = Math.max(3.5, Math.min(W - 3.5, xOf(day, m.t, W))), y = frac(m.alt) * H;
    const strong = m.key === "noon" || m.key === "mid0" || m.key === "mid1" || m.angle === 0.833 || fav.has(m.angle);
    el("circle", { cx: x, cy: y, r: strong ? 3.4 : 2.4, class: `moment${strong ? " moment-strong" : ""}${fav.has(m.angle) ? " moment-fav" : ""}` }, g);
    return { x, y, m };
  });
}

// The five prayer windows of one method on one day, under a small sun curve
// (used by the "How prayer times work" page).
export const WINDOW_COLORS = { fajr: "#8fb4ff", dhuhr: "#ffd27a", asr: "#ffb26b", maghrib: "#ff8f80", isha: "#b3a6ff" };
export function drawPrayerDiagram(svg, day, times, opts) {
  const { width: W, fmt } = opts;
  const H = 120, TRACK = 128, total = 200;
  svg.setAttribute("viewBox", `0 0 ${W} ${total}`);
  svg.setAttribute("height", total);
  svg.replaceChildren();
  const frac = makeScale(day.minAlt, day.maxAlt);
  const y = (a) => frac(a) * H;
  const { lat, lon } = day.place;
  el("rect", { x: 0, y: y(0), width: W, height: H - y(0), class: "dg-night" }, svg);
  el("line", { x1: 0, x2: W, y1: y(0), y2: y(0), class: "dg-horizon" }, svg);
  const pts = [];
  for (let t = day.start; t <= day.end + 1; t += 10 * 60000) pts.push(`${xOf(day, t, W).toFixed(1)} ${y(sunAltitude(t, lat, lon)).toFixed(1)}`);
  el("path", { d: "M" + pts.join("L"), class: "dg-curve" }, svg);
  const wins = [
    ["fajr", "Fajr", times.fajr, times.sunrise],
    ["dhuhr", "Dhuhr", times.dhuhr, times.asr],
    ["asr", "Asr", times.asr, times.maghrib],
    ["maghrib", "Maghrib", times.maghrib, times.isha],
    ["isha", "Isha", times.isha, day.end],
  ];
  el("line", { x1: 0, x2: W, y1: TRACK + 9, y2: TRACK + 9, class: "dg-track" }, svg);
  wins.forEach(([k, name, a, b], i) => {
    if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return;
    const x0 = xOf(day, a, W), x1 = Math.min(W, xOf(day, b, W));
    el("rect", { x: x0, y: TRACK, width: Math.max(2, x1 - x0), height: 18, rx: 4, fill: WINDOW_COLORS[k], class: "dg-win" }, svg);
    el("line", { x1: x0, x2: x0, y1: y(sunAltitude(a, lat, lon)), y2: TRACK, stroke: WINDOW_COLORS[k], class: "dg-tick" }, svg);
    el("circle", { cx: x0, cy: y(sunAltitude(a, lat, lon)), r: 3.2, fill: WINDOW_COLORS[k] }, svg);
    const lab = el("text", { x: Math.min(x0 + 2, W - 64), y: TRACK + 32 + (i % 3) * 14, class: "dg-label" }, svg);
    lab.textContent = `${name} ${fmt(a)}`;
  });
}


// Sun dot at an instant.
export function drawSun(svg, day, t, opts) {
  const { width: W, height: H } = opts;
  let g = svg.querySelector(".sun");
  if (!g) {
    g = el("g", { class: "sun" }, svg);
    el("circle", { r: 13, class: "sun-glow" }, g);
    el("circle", { r: 6, class: "sun-core" }, g);
  }
  const alt = sunAltitude(t, day.place.lat, day.place.lon);
  const x = xOf(day, t, W), yy = makeScale(day.minAlt, day.maxAlt)(alt) * H;
  g.setAttribute("transform", `translate(${x.toFixed(1)} ${yy.toFixed(1)})`);
  g.classList.toggle("sun-down", alt < -0.833);
  return alt;
}

// Hour ticks along the time axis.
export function drawAxis(svg, day, spec, opts) {
  const { width: W, height: H, caption } = opts;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.replaceChildren();
  // first whole local hour after start
  const p = localParts(spec, day.start);
  let t = day.start + ((60 - p.mm) % 60) * MIN - p.ss * 1000;
  for (; t < day.end; t += 60 * MIN) {
    const lp = localParts(spec, t + 1000);
    if (lp.hh % 3 !== 0) continue;
    const x = xOf(day, t, W);
    if (x < 10 || x > W - 10) continue;
    const tx = el("text", { x, y: 13, class: "axis-label", "text-anchor": "middle" }, svg);
    tx.textContent = String(lp.hh).padStart(2, "0");
  }
  if (caption) {
    const c = el("text", { x: 2, y: H - 7, class: "axis-caption" }, svg);
    c.textContent = caption;
  }
}

// The vertical "now" line, drawn inside each SVG (graph, axis, bars) so it
// renders like the rest of the graph in every browser; stacked SVGs make it
// one unbroken line. Dashed while scrubbing.
export function placeNowLine(svg, x, height, dashed) {
  let l = svg.querySelector("line.nowline-svg");
  if (!l) {
    l = el("line", { class: "nowline-svg" });
    svg.insertBefore(l, svg.querySelector("g.sun"));
  }
  const xs = x.toFixed(1);
  l.setAttribute("x1", xs);
  l.setAttribute("x2", xs);
  l.setAttribute("y1", 0);
  l.setAttribute("y2", height);
  l.classList.toggle("nowline-scrub", dashed);
}

// The night in thirds, Maghrib to Fajr of the favourite, on the graph's time
// axis: the end of the night before on the left, the start of the night
// after on the right. nights: [boundaries | null] from nightThirds. Returns
// the drawn thirds (to light up the one holding the cursor) and the tap
// targets (Maghrib, the two inner boundaries, Fajr).
export function drawNight(svg, day, nights, opts) {
  const { width: W, height: H, caption, fmt } = opts;
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("height", H);
  svg.replaceChildren();
  const Y = 4, BH = 17;
  const long = ["1st third", "2nd third", "Last third"], short = ["1st", "2nd", "Last"];
  const segs = [], hits = [], times = [];
  el("rect", { x: 0, y: Y, width: W, height: BH, rx: 3, class: "night-track" }, svg);
  for (const b of nights) {
    if (!b) continue;
    for (let k = 0; k < 3; k++) {
      const a = Math.max(b[k], day.start), z = Math.min(b[k + 1], day.end);
      if (z <= a) continue;
      const x0 = xOf(day, a, W), x1 = xOf(day, z, W);
      // A hairline gap where one third meets the next.
      const gl = k > 0 && b[k] >= day.start ? 0.75 : 0, gr = k < 2 && b[k + 1] <= day.end ? 0.75 : 0;
      const rect = el("rect", { x: x0 + gl, y: Y, width: Math.max(0, x1 - x0 - gl - gr), height: BH, rx: 3, class: `third third-${k + 1}` }, svg);
      const w = x1 - x0;
      let txt = null;
      if (w >= 30) {
        txt = el("text", { x: (x0 + x1) / 2, y: Y + 12, class: "third-label", "text-anchor": "middle" }, svg);
        txt.textContent = w >= 66 ? long[k] : short[k];
      }
      segs.push({ from: b[k], to: b[k + 1], third: k + 1, rect, txt });
    }
    for (let j = 0; j < 4; j++) {
      if (b[j] < day.start || b[j] > day.end) continue;
      const x = xOf(day, b[j], W);
      hits.push({ x, t: b[j], j });
      if (j === 1 || j === 2) times.push({ x, t: b[j] });
    }
  }
  // The times where one third ends and the next begins, kept apart.
  let last = -Infinity;
  for (const { x, t } of times.sort((p, q) => p.x - q.x)) {
    el("line", { x1: x, x2: x, y1: Y + BH, y2: Y + BH + 4, class: "third-tick" }, svg);
    const tx = Math.max(15, Math.min(W - 15, x));
    if (tx - last < 34) continue;
    last = tx;
    const label = el("text", { x: tx, y: Y + BH + 15, class: "third-time", "text-anchor": "middle" }, svg);
    label.textContent = fmt(t);
  }
  if (!segs.length) {
    const n = el("text", { x: W / 2, y: Y + 12, class: "third-label", "text-anchor": "middle" }, svg);
    n.textContent = "No Maghrib or Fajr from the sun on this day";
  }
  if (caption) {
    const c = el("text", { x: 2, y: H - 7, class: "axis-caption" }, svg);
    c.textContent = caption;
  }
  return { segs, hits };
}

// One bar per method. rows: [{ method, times, fav }]. Returns hit targets
// for the marks and for the method names.
export function drawBars(svg, day, rows, opts) {
  const { width: W } = opts;
  const ROW = 36, FAVROW = 78;
  let yy = 0;
  svg.replaceChildren();
  const hits = [], names = [];
  for (const r of rows) {
    const h = r.fav ? FAVROW : ROW;
    const g = el("g", { class: r.fav ? "bar bar-fav" : "bar", transform: `translate(0 ${yy})` }, svg);
    const label = el("text", { x: 2, y: r.fav ? 13 : 12, class: "bar-name" }, g);
    label.textContent = (r.fav ? "★ " : "") + r.method.short + " ";
    const info = el("tspan", { class: "bar-name-info" }, label);
    info.textContent = "ⓘ";
    names.push({ y0: yy, y1: yy + (r.fav ? 22 : 18), x1: 30 + (r.method.short.length + 3) * 7.2, row: r });
    const ty = r.fav ? 46 : 25;
    el("line", { x1: 0, x2: W, y1: ty, y2: ty, class: "bar-track" }, g);
    const t = r.times;
    if (Number.isFinite(t.fajr) && Number.isFinite(t.isha)) {
      el("line", { x1: xOf(day, t.fajr, W), x2: xOf(day, t.isha, W), y1: ty, y2: ty, class: "bar-span" }, g);
    }
    if (r.fav && Number.isFinite(t.asrHanafi)) {
      const x = xOf(day, t.asrHanafi, W);
      el("circle", { cx: x, cy: ty, r: 3.4, class: "mark mark-hanafi" }, g);
      hits.push({ x, y: yy + ty, key: "asrHanafi", row: r, value: t.asrHanafi, est: null });
    }
    PRAYERS.forEach((k, i) => {
      const v = t[k];
      if (!Number.isFinite(v)) return;
      const x = xOf(day, v, W);
      const est = t.est && t.est[k];
      el("circle", { cx: x, cy: ty, r: r.fav ? 5.2 : 3.8, class: `mark mark-${k}${est ? " mark-est" : ""}` }, g);
      if (r.fav) {
        const up = i % 2 === 0;
        const tx = el("text", { x: Math.max(14, Math.min(W - 14, x)), y: up ? ty - 12 : ty + 21, class: est ? "mark-time mark-time-est" : "mark-time", "text-anchor": "middle" }, g);
        tx.textContent = opts.fmt(v);
      }
      hits.push({ x, y: yy + ty, key: k, row: r, value: v, est });
    });
    yy += h;
  }
  svg.setAttribute("viewBox", `0 0 ${W} ${yy}`);
  svg.setAttribute("height", yy);
  return { hits, names, height: yy };
}

// Shared frame of the year charts: x runs over the year centred on index c of
// a yearSeries, with month initials; both charts line up one above the other.
const YR = { top: 10, bottom: 22, left: 50 };
function yearFrame(svg, series, c, W, H) {
  svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
  svg.setAttribute("height", H);
  svg.replaceChildren();
  const i0 = Math.max(0, c - 182), i1 = Math.min(series.length - 1, c + 182);
  const plotW = W - YR.left - 4, plotH = H - YR.top - YR.bottom;
  const x = (i) => YR.left + ((i - i0) / (i1 - i0)) * plotW;
  const initials = "JFMAMJJASOND";
  for (let i = i0; i <= i1; i++) {
    if (series[i].ymd.d !== 1) continue;
    el("line", { x1: x(i), x2: x(i), y1: YR.top + plotH, y2: YR.top + plotH + 4, class: "yr-tick" }, svg);
    const t = el("text", { x: x(i) + 2, y: H - 6, class: "yr-label" }, svg);
    t.textContent = initials[series[i].ymd.m - 1];
  }
  const grid = (yy, label, edge) => {
    el("line", { x1: YR.left, x2: W - 4, y1: yy, y2: yy, class: edge ? "yr-grid yr-grid-edge" : "yr-grid" }, svg);
    if (label) { const t = el("text", { x: YR.left - 6, y: yy + 3.5, class: "yr-label", "text-anchor": "end" }, svg); t.textContent = label; }
  };
  // The curve of series[key] through y(), broken where a value is missing.
  const segments = (key, y) => {
    const out = [];
    let cur = null;
    for (let i = i0; i <= i1; i++) {
      const v = series[i][key];
      if (!Number.isFinite(v)) { cur = null; continue; }
      if (!cur) out.push((cur = []));
      cur.push([x(i), y(v)]);
    }
    return out;
  };
  const line = (pts) => pts.map(([a, b], k) => `${k ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`).join("");
  const today = (v, y, cls) => {
    el("line", { x1: x(c), x2: x(c), y1: YR.top, y2: YR.top + plotH, class: "yr-today" }, svg);
    if (Number.isFinite(v)) el("circle", { cx: x(c), cy: y(v), r: 4.5, class: cls }, svg);
  };
  return { top: YR.top, plotH, x, grid, segments, line, today };
}

// Day length through the year: sunrise to sunset, hours 0-24, today marked.
export function drawYearChart(svg, series, c, opts) {
  const f = yearFrame(svg, series, c, opts.width, 170);
  const y = (ms) => f.top + (1 - ms / 86400000) * f.plotH;
  for (const h of [0, 6, 12, 18, 24]) f.grid(y(h * 3600000), h % 24 ? `${h} h` : "", h % 24 === 0);
  for (const pts of f.segments("dayLen", y)) {
    const d = f.line(pts);
    el("path", { d: `${d}L${pts[pts.length - 1][0].toFixed(1)} ${y(0)}L${pts[0][0].toFixed(1)} ${y(0)}Z`, class: "yr-fill" }, svg);
    el("path", { d, class: "yr-day" }, svg);
  }
  f.today(series[c].dayLen, y, "yr-dot");
}

// The Islamic day (Maghrib to Maghrib) through the same year, as its gap
// from 24 h: above the "24 h" line it is longer, below it shorter.
export function drawIslamicDayChart(svg, series, c, opts) {
  const f = yearFrame(svg, series, c, opts.width, 150);
  const DAY = 86400000;
  let r = 0;
  for (let i = Math.max(0, c - 182); i <= Math.min(series.length - 1, c + 182); i++) {
    const v = series[i].islDay - DAY;
    if (Number.isFinite(v)) r = Math.max(r, Math.abs(v));
  }
  const R = Math.max(r * 1.12, 20000);
  const step = [10, 20, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200].map((s) => s * 1000).find((s) => Math.floor(R / s) <= 2) || 7200000;
  const unit = (ms) => { const s = ms / 1000; return s < 60 ? `${s} s` : s < 3600 ? `${s / 60} min` : `${s / 3600} h`; };
  const y = (ms) => f.top + (0.5 - (ms - DAY) / (2 * R)) * f.plotH;
  const n = Math.floor(R / step);
  for (let k = -n; k <= n; k++) f.grid(y(DAY + k * step), k ? `${k > 0 ? "+" : "\u2212"}${unit(Math.abs(k) * step)}` : "24 h", k === 0);
  for (const pts of f.segments("islDay", y)) {
    const d = f.line(pts);
    el("path", { d: `${d}L${pts[pts.length - 1][0].toFixed(1)} ${y(DAY).toFixed(1)}L${pts[0][0].toFixed(1)} ${y(DAY).toFixed(1)}Z`, class: "yr-isl-fill" }, svg);
    el("path", { d, class: "yr-isl" }, svg);
  }
  f.today(series[c].islDay, y, "yr-dot yr-dot-gold");
}

// ---------- "Day by day": one bar per day of a year ----------
// Each bar runs from 00:00 (top) to 24:00 (bottom): gold while the sun is up,
// dark at night. Drawn on a canvas so every bar sits on whole device pixels:
// on most iPhones a day is 3 pixels, a 2-pixel bar and a 1-pixel gap. Where
// fewer than 2 pixels a day fit (or whole pixels would leave the width half
// empty), the bars touch and fill the width.
// days: from daylightYear; opts: { width (CSS px), sel and mark (day indexes:
// the bar read out, the day shown on the main screen, -1 for none), font }.
// Returns pick(x) -> day index under x (CSS px from the canvas's left edge).
// The 1-pixel gaps are a shade of the bar's own colours, so the gold stays bright.
// Under the months, a strip of each date's Islamic day (Maghrib to Maghrib)
// against 24 h, in the same columns: islCap for its caption, isl its height.
export const DAYBARS = { top: 13, plot: 312, bottom: 26, islCap: 24, isl: 64, islBottom: 6, night: "#081029", day: "#ffd27a", nightGap: "#121c3f", dayGap: "#c9a45f", islBar: "#dfe6ff", islGap: "#7d89b0" };
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function drawDayBars(canvas, days, opts) {
  const { width: W, sel = -1, mark = -1, font = "sans-serif" } = opts;
  const { top, plot, bottom, islCap, isl } = DAYBARS;
  const S0 = top + plot + bottom + islCap; // top of the Islamic-day strip (CSS px)
  const H = S0 + isl + DAYBARS.islBottom;
  const dpr = Math.min(3, window.devicePixelRatio || 1);
  const cw = Math.round(W * dpr), ch = Math.round(H * dpr);
  if (canvas.width !== cw) canvas.width = cw;
  if (canvas.height !== ch) canvas.height = ch;
  canvas.style.width = `${W}px`;
  canvas.style.height = `${H}px`;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, cw, ch);
  const N = days.length;
  const avail = cw - 2 * Math.round(dpr);
  // Whole pixels a day, unless that would leave much of the width empty.
  let k = Math.floor(avail / N);
  if (k < 2 || N * k < 0.8 * avail) k = 0;
  const plotW = k ? N * k : cw - 2 * Math.round(4 * dpr);
  const x0 = Math.round((cw - plotW) / 2);
  const xl = (i) => (k ? x0 + i * k : x0 + Math.round((i * plotW) / N));
  const xr = (i) => (k ? x0 + i * k + k - 1 : x0 + Math.round(((i + 1) * plotW) / N));
  const T = Math.round(top * dpr), P = Math.round(plot * dpr);
  const y = (min) => T + Math.round((Math.min(1440, Math.max(0, min)) / 1440) * P);
  // device pixels from here
  const paint = (a, w, night, day, segs) => {
    ctx.fillStyle = night;
    ctx.fillRect(a, T, w, P);
    ctx.fillStyle = day;
    for (const [m0, m1] of segs) {
      const ya = y(m0), yb = y(m1);
      if (yb > ya) ctx.fillRect(a, ya, w, yb - ya);
    }
  };
  for (let i = 0; i < N; i++) {
    const a = xl(i);
    if (k) paint(a, k, DAYBARS.nightGap, DAYBARS.dayGap, days[i].segs);
    paint(a, xr(i) - a, DAYBARS.night, DAYBARS.day, days[i].segs);
  }
  const hair = Math.max(1, Math.round(dpr / 2));
  ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
  for (const h of [6, 12, 18]) ctx.fillRect(x0, y(h * 60), plotW, hair);
  // The Islamic day of each date, from the Maghrib before it to its own, as
  // its gap from 24 h: up when longer, down when shorter.
  const D24 = 86400000;
  let r = 0;
  for (const d of days) {
    const v = d.entry.islDay - D24;
    if (Number.isFinite(v)) r = Math.max(r, Math.abs(v));
  }
  const RR = Math.max(r * 1.15, 20000);
  const S = Math.round(S0 * dpr), SH = Math.round(isl * dpr);
  const yi = (ms) => S + Math.round((0.5 - Math.max(-0.5, Math.min(0.5, (ms - D24) / (2 * RR)))) * SH);
  const z = yi(D24);
  ctx.fillStyle = DAYBARS.night;
  ctx.fillRect(x0, S, plotW, SH);
  for (let i = 0; i < N; i++) {
    const v = days[i].entry.islDay;
    if (!Number.isFinite(v)) continue;
    const yv = yi(v), ya = Math.min(z, yv), hh = Math.max(hair, Math.abs(yv - z));
    const a = xl(i);
    if (k) { ctx.fillStyle = DAYBARS.islGap; ctx.fillRect(a, ya, k, hh); }
    ctx.fillStyle = DAYBARS.islBar;
    ctx.fillRect(a, ya, xr(i) - a, hh);
  }
  const step = [10, 20, 30, 60, 120, 300, 600, 900, 1200, 1800, 3600, 7200].map((q) => q * 1000).find((q) => Math.floor(RR / q) <= 1) || 7200000;
  const nSteps = Math.floor(RR / step);
  for (let q = -nSteps; q <= nSteps; q++) {
    ctx.fillStyle = q ? "rgba(255, 255, 255, 0.22)" : "rgba(255, 210, 122, 0.85)";
    ctx.fillRect(x0, yi(D24 + q * step), plotW, hair);
  }
  // CSS pixels from here
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const L = x0 / dpr, R = (x0 + plotW) / dpr, B = top + plot;
  const cx = (i) => (xl(i) + xr(i)) / 2 / dpr;
  // Hour labels inside the left edge, on a dark tab so they read over the gold.
  ctx.font = `600 10px ${font}`;
  ctx.textBaseline = "middle";
  const tab = (t, yy, color = "rgba(255, 255, 255, 0.85)") => {
    const tw = ctx.measureText(t).width;
    ctx.fillStyle = "rgba(6, 11, 30, 0.78)";
    ctx.fillRect(L + 2, yy - 6.5, tw + 6, 13);
    ctx.fillStyle = color;
    ctx.fillText(t, L + 5, yy + 0.5);
  };
  for (const h of [0, 6, 12, 18, 24]) tab(String(h).padStart(2, "0"), h === 0 ? top + 7 : h === 24 ? B - 7 : top + (h / 24) * plot);
  // The strip's scale: "24 h" on its gold line, then the steps either side.
  const unit = (ms) => { const q = ms / 1000; return q < 60 ? `${q} s` : q < 3600 ? `${q / 60} min` : `${q / 3600} h`; };
  for (let q = nSteps; q >= -nSteps; q--) {
    const yy = Math.min(S0 + isl - 7, Math.max(S0 + 7, yi(D24 + q * step) / dpr));
    tab(q ? `${q > 0 ? "+" : "\u2212"}${unit(Math.abs(q) * step)}` : "24 h", yy, q ? "rgba(255, 255, 255, 0.85)" : DAYBARS.day);
  }
  // Months under the bars.
  ctx.font = `500 10.5px ${font}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (let i = 0; i < N; i++) {
    if (days[i].ymd.d !== 1) continue;
    let j = i + 1;
    while (j < N && days[j].ymd.d !== 1) j++;
    ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
    ctx.fillRect(xl(i) / dpr - 0.5, B + 1, 1, 4);
    ctx.fillStyle = "rgba(255, 255, 255, 0.6)";
    const end = j < N ? xl(j) : xr(N - 1);
    ctx.fillText(MONTHS[days[i].ymd.m - 1], (xl(i) + end) / 2 / dpr, B + 17);
  }
  // The strip's caption, between the months and the strip.
  ctx.font = `500 11px ${font}`;
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
  const spaced = "letterSpacing" in ctx;
  if (spaced) ctx.letterSpacing = "0.6px";
  ctx.fillText("ISLAMIC DAY · MAGHRIB TO MAGHRIB", L + 2, S0 - 7);
  if (spaced) ctx.letterSpacing = "0px";
  // Markers above the bars: the day shown on the main screen in gold, the day
  // read out in white, with an outline round its bar.
  const tri = (i, color) => {
    const c = cx(i);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(c - 5, 1.5);
    ctx.lineTo(c + 5, 1.5);
    ctx.lineTo(c, 8);
    ctx.closePath();
    ctx.fill();
  };
  if (mark >= 0 && mark !== sel) tri(mark, DAYBARS.day);
  if (sel >= 0) {
    const a = xl(sel) / dpr, b = xr(sel) / dpr;
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 1.25;
    ctx.strokeRect(a - 1.6, top - 3, b - a + 3.2, plot + 6);
    ctx.strokeRect(a - 1.6, S0 - 3, b - a + 3.2, isl + 6);
    tri(sel, sel === mark ? DAYBARS.day : "#fff");
  }
  return {
    pick(x) {
      const xd = x * dpr - x0;
      const i = k ? Math.floor(xd / k) : Math.floor((xd / plotW) * N);
      return Math.max(0, Math.min(N - 1, i));
    },
    left: L, right: R,
  };
}

// ---------- the moon ----------
// A moon disc centred on (0, 0): a faint dark disc (earthshine) and the lit
// part, bounded by the limb and the terminator, a half-ellipse r·|cos i| wide
// (i: the phase angle; an exact sphere lit by parallel light). set(cosI, rot)
// redraws it with the bright limb turned rot degrees on screen (0: right,
// clockwise).
function moonDisc(parent, r, fill) {
  const g = el("g", {}, parent);
  el("circle", { r, class: "moon-dark" }, g);
  const lit = el("path", { class: fill ? "moon-lit-shaded" : "moon-lit" }, g);
  if (fill) lit.setAttribute("fill", fill);
  return {
    g,
    set(cosI, rot) {
      const rx = (Math.abs(cosI) * r).toFixed(3);
      lit.setAttribute("d", `M0 ${-r}A${r} ${r} 0 0 1 0 ${r}A${rx} ${r} 0 0 ${cosI < 0 ? 0 : 1} 0 ${-r}Z`);
      lit.setAttribute("transform", `rotate(${rot.toFixed(2)})`);
    },
  };
}

// The big moon of the Moon card: a slightly shaded disc.
export function moonBig(svg, r) {
  svg.replaceChildren();
  svg.setAttribute("viewBox", `${-r - 1} ${-r - 1} ${2 * r + 2} ${2 * r + 2}`);
  const defs = el("defs", {}, svg);
  const grad = el("radialGradient", { id: "moon-shade", gradientUnits: "userSpaceOnUse", cx: 0, cy: 0, r }, defs);
  el("stop", { offset: 0, class: "moon-s0" }, grad);
  el("stop", { offset: 0.8, class: "moon-s1" }, grad);
  el("stop", { offset: 1, class: "moon-s2" }, grad);
  return moonDisc(svg, r, "url(#moon-shade)");
}

// A small moon for a day of the lunar month.
export function moonSmall(svg, r) {
  svg.replaceChildren();
  svg.setAttribute("viewBox", `${-r - 1} ${-r - 1} ${2 * r + 2} ${2 * r + 2}`);
  return moonDisc(svg, r, null);
}
