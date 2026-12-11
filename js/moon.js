// The moon: where it is, how much of it is lit, which way the lit side faces
// from a place on Earth, when it rises and sets, and the instants of its phases.
// Algorithms: Jean Meeus, "Astronomical Algorithms", 2nd ed. (1998):
// ch. 47, the moon's position (main terms of ELP-2000/82: about 10" in
// longitude, 4" in latitude); ch. 25, the sun (about 0.01°); ch. 22, nutation;
// ch. 12, sidereal time; ch. 40, the place seen from the observer (parallax);
// ch. 48, the illuminated fraction and the bright limb; ch. 14, the
// parallactic angle; ch. 49, the instants of the phases (a few seconds).
// ΔT (Terrestrial Time minus Universal Time): yearly values observed by the
// IERS from 1986 to 2026, Espenak & Meeus polynomials before.
// Times are Unix milliseconds (UTC). Angles are degrees. Distances are km.

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;
const MIN = 60000;
const DAY = 86400000;
const EARTH_KM = 6378.14;
const AU_KM = 149597870.7;
const MOON_K = 0.272481; // the moon's radius in Earth radii

const mod = (a, n) => ((a % n) + n) % n;
const sin = (d) => Math.sin(d * RAD);
const cos = (d) => Math.cos(d * RAD);

// ---------- ΔT ----------
// 1 January of each year, 1986 to 2026 (IERS), in seconds.
const DT_OBS = [
  54.87, 55.32, 55.82, 56.30, 56.86, 57.57, 58.31, 59.12, 59.98, 60.78,
  61.63, 62.29, 62.97, 63.47, 63.83, 64.09, 64.30, 64.47, 64.57, 64.69,
  64.85, 65.15, 65.46, 65.78, 66.07, 66.32, 66.60, 66.91, 67.28, 67.64,
  68.10, 68.59, 68.97, 69.22, 69.36, 69.36, 69.29, 69.20, 69.18, 69.14, 69.10,
];
const DT_FIRST = 1986;
const DT_LAST = DT_FIRST + DT_OBS.length - 1;

// ΔT in seconds at an instant.
export function deltaT(ms) {
  const y = 1970 + ms / (365.2425 * DAY);
  if (y >= DT_FIRST && y < DT_LAST) {
    const i = Math.floor(y - DT_FIRST), f = y - DT_FIRST - i;
    return DT_OBS[i] + f * (DT_OBS[i + 1] - DT_OBS[i]);
  }
  if (y >= DT_LAST) {
    // Not known yet: a slow rise, as the long-term trend expects.
    const t = y - DT_LAST;
    return DT_OBS[DT_OBS.length - 1] + 0.3 * t + 0.0103 * t * t;
  }
  // Espenak & Meeus (NASA eclipse pages).
  let t;
  if (y >= 1961) { t = y - 1975; return 45.45 + 1.067 * t - t * t / 260 - t ** 3 / 718; }
  if (y >= 1941) { t = y - 1950; return 29.07 + 0.407 * t - t * t / 233 + t ** 3 / 2547; }
  if (y >= 1920) { t = y - 1920; return 21.2 + 0.84493 * t - 0.0761 * t * t + 0.0020936 * t ** 3; }
  if (y >= 1900) { t = y - 1900; return -2.79 + 1.494119 * t - 0.0598939 * t * t + 0.0061966 * t ** 3 - 0.000197 * t ** 4; }
  if (y >= 1860) { t = y - 1860; return 7.62 + 0.5737 * t - 0.251754 * t * t + 0.01680668 * t ** 3 - 0.0004473624 * t ** 4 + t ** 5 / 233174; }
  if (y >= 1800) {
    t = y - 1800;
    return 13.72 - 0.332447 * t + 0.0068612 * t * t + 0.0041116 * t ** 3 - 0.00037436 * t ** 4 +
      0.0000121272 * t ** 5 - 0.0000001699 * t ** 6 + 0.000000000875 * t ** 7;
  }
  if (y >= 1700) { t = y - 1700; return 8.83 + 0.1603 * t - 0.0059285 * t * t + 0.00013336 * t ** 3 - t ** 4 / 1174000; }
  if (y >= 1600) { t = y - 1600; return 120 - 0.9808 * t - 0.01532 * t * t + t ** 3 / 7129; }
  const u = (y - 1820) / 100;
  return -20 + 32 * u * u;
}

const jdUT = (ms) => ms / DAY + 2440587.5;
const jdeOf = (ms) => jdUT(ms) + deltaT(ms) / 86400;

// ---------- nutation and obliquity (Meeus ch. 22, about 0.5") ----------
function nutation(T) {
  const om = 125.04452 + T * (-1934.136261 + T * (0.0020708 + T / 450000));
  const L = 280.4665 + 36000.7698 * T;
  const Lm = 218.3165 + 481267.8813 * T;
  const dpsi = (-17.2 * sin(om) - 1.32 * sin(2 * L) - 0.23 * sin(2 * Lm) + 0.21 * sin(2 * om)) / 3600;
  const deps = (9.2 * cos(om) + 0.57 * cos(2 * L) + 0.1 * cos(2 * Lm) - 0.09 * cos(2 * om)) / 3600;
  const eps0 = 23.43929111111 - (T * (46.815 + T * (0.00059 - T * 0.001813))) / 3600;
  return { dpsi, eps: eps0 + deps };
}

// Ecliptic (λ, β) to equatorial (α, δ), degrees.
function toEquator(lambda, beta, eps) {
  const ra = Math.atan2(sin(lambda) * cos(eps) - Math.tan(beta * RAD) * sin(eps), cos(lambda)) * DEG;
  const dec = Math.asin(sin(beta) * cos(eps) + cos(beta) * sin(eps) * sin(lambda)) * DEG;
  return { ra: mod(ra, 360), dec };
}

// ---------- the moon (Meeus ch. 47) ----------
// Table 47.A: D, M, M', F, then Σl (0.000001°) and Σr (0.001 km).
const LR = [
  0, 0, 1, 0, 6288774, -20905355,
  2, 0, -1, 0, 1274027, -3699111,
  2, 0, 0, 0, 658314, -2955968,
  0, 0, 2, 0, 213618, -569925,
  0, 1, 0, 0, -185116, 48888,
  0, 0, 0, 2, -114332, -3149,
  2, 0, -2, 0, 58793, 246158,
  2, -1, -1, 0, 57066, -152138,
  2, 0, 1, 0, 53322, -170733,
  2, -1, 0, 0, 45758, -204586,
  0, 1, -1, 0, -40923, -129620,
  1, 0, 0, 0, -34720, 108743,
  0, 1, 1, 0, -30383, 104755,
  2, 0, 0, -2, 15327, 10321,
  0, 0, 1, 2, -12528, 0,
  0, 0, 1, -2, 10980, 79661,
  4, 0, -1, 0, 10675, -34782,
  0, 0, 3, 0, 10034, -23210,
  4, 0, -2, 0, 8548, -21636,
  2, 1, -1, 0, -7888, 24208,
  2, 1, 0, 0, -6766, 30824,
  1, 0, -1, 0, -5163, -8379,
  1, 1, 0, 0, 4987, -16675,
  2, -1, 1, 0, 4036, -12831,
  2, 0, 2, 0, 3994, -10445,
  4, 0, 0, 0, 3861, -11650,
  2, 0, -3, 0, 3665, 14403,
  0, 1, -2, 0, -2689, -7003,
  2, 0, -1, 2, -2602, 0,
  2, -1, -2, 0, 2390, 10056,
  1, 0, 1, 0, -2348, 6322,
  2, -2, 0, 0, 2236, -9884,
  0, 1, 2, 0, -2120, 5751,
  0, 2, 0, 0, -2069, 0,
  2, -2, -1, 0, 2048, -4950,
  2, 0, 1, -2, -1773, 4130,
  2, 0, 0, 2, -1595, 0,
  4, -1, -1, 0, 1215, -3958,
  0, 0, 2, 2, -1110, 0,
  3, 0, -1, 0, -892, 3258,
  2, 1, 1, 0, -810, 2616,
  4, -1, -2, 0, 759, -1897,
  0, 2, -1, 0, -713, -2117,
  2, 2, -1, 0, -700, 2354,
  2, 1, -2, 0, 691, 0,
  2, -1, 0, -2, 596, 0,
  4, 0, 1, 0, 549, -1423,
  0, 0, 4, 0, 537, -1117,
  4, -1, 0, 0, 520, -1571,
  1, 0, -2, 0, -487, -1739,
  2, 1, 0, -2, -399, 0,
  0, 0, 2, -2, -381, -4421,
  1, 1, 1, 0, 351, 0,
  3, 0, -2, 0, -340, 0,
  4, 0, -3, 0, 330, 0,
  2, -1, 2, 0, 327, 0,
  0, 2, 1, 0, -323, 1165,
  1, 1, -1, 0, 299, 0,
  2, 0, 3, 0, 294, 0,
  2, 0, -1, -2, 0, 8752,
];
// Table 47.B: D, M, M', F, then Σb (0.000001°).
const B = [
  0, 0, 0, 1, 5128122,
  0, 0, 1, 1, 280602,
  0, 0, 1, -1, 277693,
  2, 0, 0, -1, 173237,
  2, 0, -1, 1, 55413,
  2, 0, -1, -1, 46271,
  2, 0, 0, 1, 32573,
  0, 0, 2, 1, 17198,
  2, 0, 1, -1, 9266,
  0, 0, 2, -1, 8822,
  2, -1, 0, -1, 8216,
  2, 0, -2, -1, 4324,
  2, 0, 1, 1, 4200,
  2, 1, 0, -1, -3359,
  2, -1, -1, 1, 2463,
  2, -1, 0, 1, 2211,
  2, -1, -1, -1, 2065,
  0, 1, -1, -1, -1870,
  4, 0, -1, -1, 1828,
  0, 1, 0, 1, -1794,
  0, 0, 0, 3, -1749,
  0, 1, -1, 1, -1565,
  1, 0, 0, 1, -1491,
  0, 1, 1, 1, -1475,
  0, 1, 1, -1, -1410,
  0, 1, 0, -1, -1344,
  1, 0, 0, -1, -1335,
  0, 0, 3, 1, 1107,
  4, 0, 0, -1, 1021,
  4, 0, -1, 1, 833,
  0, 0, 1, -3, 777,
  4, 0, -2, 1, 671,
  2, 0, 0, -3, 607,
  2, 0, 2, -1, 596,
  2, -1, 1, -1, 491,
  2, 0, -2, 1, -451,
  0, 0, 3, -1, 439,
  2, 0, 2, 1, 422,
  2, 0, -3, -1, 421,
  2, 1, -1, 1, -366,
  2, 1, 0, 1, -351,
  4, 0, 0, 1, 331,
  2, -1, 1, 1, 315,
  2, -2, 0, -1, 302,
  0, 0, 1, 3, -283,
  2, 1, 1, -1, -229,
  1, 1, 0, -1, 223,
  1, 1, 0, 1, 223,
  0, 1, -2, -1, -220,
  2, 1, -1, -1, -220,
  1, 0, 1, 1, -185,
  2, -1, -2, -1, 181,
  0, 1, 2, 1, -177,
  4, 0, -2, -1, 176,
  4, -1, -1, -1, 166,
  1, 0, 1, -1, -164,
  4, 0, 1, -1, 132,
  1, 0, -1, -1, -119,
  4, -1, 0, -1, 115,
  2, -2, 0, 1, 107,
];

// The moon's geometric ecliptic place (mean equinox of date) at a Julian
// Ephemeris Day: λ, β in degrees and the distance Δ in km (Earth's centre to
// the moon's centre), with the sums of Meeus's example 47.a for checking.
export function moonEcliptic(jde) {
  const T = (jde - 2451545) / 36525;
  const Lp = mod(218.3164477 + T * (481267.88123421 + T * (-0.0015786 + T * (1 / 538841 - T / 65194000))), 360);
  const D = mod(297.8501921 + T * (445267.1114034 + T * (-0.0018819 + T * (1 / 545868 - T / 113065000))), 360);
  const M = mod(357.5291092 + T * (35999.0502909 + T * (-0.0001536 + T / 24490000)), 360);
  const Mp = mod(134.9633964 + T * (477198.8675055 + T * (0.0087414 + T * (1 / 69699 - T / 14712000))), 360);
  const F = mod(93.272095 + T * (483202.0175233 + T * (-0.0036539 + T * (-1 / 3526000 + T / 863310000))), 360);
  const A1 = 119.75 + 131.849 * T;
  const A2 = 53.09 + 479264.29 * T;
  const A3 = 313.45 + 481266.484 * T;
  const E = 1 - T * (0.002516 + 0.0000074 * T);
  const ef = (m) => (m === 0 ? 1 : m === 1 || m === -1 ? E : E * E);
  let sl = 0, sr = 0, sb = 0;
  for (let j = 0; j < LR.length; j += 6) {
    const a = (LR[j] * D + LR[j + 1] * M + LR[j + 2] * Mp + LR[j + 3] * F) * RAD;
    const e = ef(LR[j + 1]);
    sl += e * LR[j + 4] * Math.sin(a);
    sr += e * LR[j + 5] * Math.cos(a);
  }
  for (let j = 0; j < B.length; j += 5) {
    const a = (B[j] * D + B[j + 1] * M + B[j + 2] * Mp + B[j + 3] * F) * RAD;
    sb += ef(B[j + 1]) * B[j + 4] * Math.sin(a);
  }
  sl += 3958 * sin(A1) + 1962 * sin(Lp - F) + 318 * sin(A2);
  sb += -2235 * sin(Lp) + 382 * sin(A3) + 175 * sin(A1 - F) + 175 * sin(A1 + F) + 127 * sin(Lp - Mp) - 115 * sin(Lp + Mp);
  return { lambda: mod(Lp + sl / 1e6, 360), beta: sb / 1e6, dist: 385000.56 + sr / 1000, T, sums: { sl, sb, sr } };
}

// Apparent geocentric place of the moon: ecliptic and equatorial (true
// equinox of date), distance, and the nutation used.
export function moonPosition(ms) {
  const m = moonEcliptic(jdeOf(ms));
  const { dpsi, eps } = nutation(m.T);
  const lambda = mod(m.lambda + dpsi, 360);
  const { ra, dec } = toEquator(lambda, m.beta, eps);
  return { lambda, beta: m.beta, dist: m.dist, ra, dec, dpsi, eps, T: m.T };
}

// ---------- the sun (Meeus ch. 25, low accuracy) ----------
// Apparent geocentric place and distance (km).
export function sunPosition(ms) {
  const T = (jdeOf(ms) - 2451545) / 36525;
  const L0 = 280.46646 + T * (36000.76983 + 0.0003032 * T);
  const M = 357.52911 + T * (35999.05029 - 0.0001537 * T);
  const e = 0.016708634 - T * (0.000042037 + 0.0000001267 * T);
  const C = (1.914602 - T * (0.004817 + 0.000014 * T)) * sin(M) + (0.019993 - 0.000101 * T) * sin(2 * M) + 0.000289 * sin(3 * M);
  const R = (1.000001018 * (1 - e * e)) / (1 + e * cos(M + C)); // AU
  const { dpsi, eps } = nutation(T);
  const lambda = mod(L0 + C + dpsi - 20.4898 / 3600 / R, 360); // nutation and aberration
  const { ra, dec } = toEquator(lambda, 0, eps);
  return { lambda, ra, dec, dist: R * AU_KM };
}

// Apparent sidereal time at Greenwich, degrees (Meeus 12.4 and ch. 12).
function sidereal(ms, dpsi, eps) {
  const d = jdUT(ms) - 2451545;
  const T = d / 36525;
  return mod(280.46061837 + 360.98564736629 * d + T * T * (0.000387933 - T / 38710000) + dpsi * cos(eps), 360);
}

const vec = (ra, dec, r) => [r * cos(dec) * cos(ra), r * cos(dec) * sin(ra), r * sin(dec)];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const norm = (a) => Math.hypot(a[0], a[1], a[2]);
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(a, b) / (norm(a) * norm(b))))) * DEG;

// The moon seen from a place (latitude, longitude east, sea level) at an
// instant. Everything is topocentric (from the place, not the Earth's centre:
// this moves the moon by up to a degree, which matters for a thin crescent).
//   alt, az: altitude of the centre (no refraction) and azimuth from north;
//   dist (km), semi: apparent radius (degrees);
//   phaseAngle: sun-moon-observer angle; lit: illuminated fraction (0 to 1);
//   elong: angle between the moon and the sun in the sky;
//   chi: position angle of the bright limb's midpoint, from north through
//   east; q: parallactic angle; tilt = chi - q: the same angle measured from
//   the zenith (up), counterclockwise as seen in the sky;
//   lonDiff: the moon's ecliptic longitude minus the sun's (0 new, 90 first
//   quarter, 180 full, 270 last quarter, geocentric as for the phases);
//   waxing: lonDiff below 180; sunAlt, sunAz: the sun from the same place.
export function moonAt(ms, lat, lon) {
  const m = moonPosition(ms);
  const s = sunPosition(ms);
  const th = sidereal(ms, m.dpsi, m.eps) + lon; // local apparent sidereal time
  const u = Math.atan(0.99664719 * Math.tan(lat * RAD));
  const obs = [EARTH_KM * Math.cos(u) * cos(th), EARTH_KM * Math.cos(u) * sin(th), EARTH_KM * 0.99664719 * Math.sin(u)];
  const moonG = vec(m.ra, m.dec, m.dist);
  const sunG = vec(s.ra, s.dec, s.dist);
  const moonT = sub(moonG, obs), sunT = sub(sunG, obs);
  const dist = norm(moonT);
  const ra = mod(Math.atan2(moonT[1], moonT[0]) * DEG, 360);
  const dec = Math.asin(moonT[2] / dist) * DEG;
  const sra = Math.atan2(sunT[1], sunT[0]) * DEG;
  const sdec = Math.asin(sunT[2] / norm(sunT)) * DEG;
  const H = th - ra;
  const la = Math.max(-89.9999, Math.min(89.9999, lat));
  const { alt, az } = horizontal(H, dec, la);
  const sun = horizontal(th - sra, sdec, la);
  const q = Math.atan2(sin(H), Math.tan(la * RAD) * cos(dec) - sin(dec) * cos(H)) * DEG;
  const phaseAngle = angle(sub(sunG, moonG), sub(obs, moonG));
  const chi = mod(Math.atan2(cos(sdec) * sin(sra - ra), sin(sdec) * cos(dec) - cos(sdec) * sin(dec) * cos(sra - ra)) * DEG, 360);
  const lonDiff = mod(m.lambda - s.lambda, 360);
  return {
    alt, az, ra, dec, dist,
    semi: Math.asin((MOON_K * EARTH_KM) / dist) * DEG,
    phaseAngle,
    lit: (1 + cos(phaseAngle)) / 2,
    elong: angle(sunT, moonT),
    chi, q, tilt: mod(chi - q, 360),
    lonDiff, waxing: lonDiff < 180,
    sunAlt: sun.alt, sunAz: sun.az,
  };
}
// Altitude (no refraction) and azimuth from north through east, for an hour
// angle and declination seen from latitude lat.
function horizontal(H, dec, lat) {
  const alt = Math.asin(Math.max(-1, Math.min(1, sin(lat) * sin(dec) + cos(lat) * cos(dec) * cos(H)))) * DEG;
  const az = mod(Math.atan2(-cos(dec) * sin(H), sin(dec) * cos(lat) - cos(dec) * sin(lat) * cos(H)) * DEG, 360);
  return { alt, az };
}

// Moonrise and moonset between t0 and t1: the instants when the moon's upper
// edge meets the horizon, with 34' of refraction (as for published tables).
// Returns [{ t, rise: true|false }] in order.
export function moonRiseSet(t0, t1, lat, lon) {
  const f = moonEdge(lat, lon);
  const out = [];
  let a = t0, fa = f(a);
  while (a < t1) {
    const b = Math.min(t1, a + STEP), fb = f(b);
    if (fa <= 0 !== fb <= 0) out.push({ t: refine(f, a, b, fa, fb), rise: fb > 0 });
    a = b; fa = fb;
  }
  return out;
}
// Height of the moon's upper edge above the horizon, with 34' of refraction.
const moonEdge = (lat, lon) => (t) => { const m = moonAt(t, lat, lon); return m.alt + 34 / 60 + m.semi; };
const STEP = 10 * MIN;
// The instant between a and b (either order) where f changes sign: regula
// falsi (Illinois) to about half a second.
function refine(f, a, b, fa, fb) {
  let lo = a, hi = b, flo = fa, fhi = fb, side = 0;
  for (let n = 0; n < 40 && Math.abs(hi - lo) > 500; n++) {
    const t = hi - (fhi * (hi - lo)) / (fhi - flo);
    const ft = f(t);
    if (ft <= 0 === fhi <= 0) { hi = t; fhi = ft; if (side === -1) flo /= 2; side = -1; }
    else { lo = t; flo = ft; if (side === 1) fhi /= 2; side = 1; }
  }
  return Math.round((lo + hi) / 2);
}
// The first sign change of f after t0 (dir 1) or before it (dir -1), within
// span; null if none.
function crossing(f, t0, dir, span) {
  let a = t0, fa = f(a);
  for (let s = STEP; s < span + STEP; s += STEP) {
    const b = t0 + dir * Math.min(span, s), fb = f(b);
    if (fa <= 0 !== fb <= 0) return refine(f, a, b, fa, fb);
    a = b; fa = fb;
  }
  return null;
}

// ---------- seeing the crescent ----------
// Odeh's criterion (M. Odeh, "New criterion for lunar crescent visibility",
// Experimental Astronomy 18: 39-64, 2004), fitted on 737 observations and
// used by the International Astronomical Center (ICOP). At the best time to
// look (sunset plus 4/9 of the time until moonset, Yallop 1997; in the
// morning, sunrise minus 4/9 of the time since moonrise):
//   V = ARCV - (-0.1018 W³ + 0.7319 W² - 6.3226 W + 7.1651)
// ARCV: the moon's altitude minus the sun's (centres, from the place, no
// refraction), degrees; W: the crescent's width from the place, arc minutes,
// semi-diameter × (1 - cos(angle between moon and sun)).
//   A, V ≥ 5.65: visible to the naked eye; B, 2 ≤ V < 5.65: visible with
//   optical aid, may be seen with the naked eye; C, -0.96 ≤ V < 2: optical
//   aid only; D, V < -0.96: not visible even with optical aid.
export const odehV = (arcv, w) => arcv - (-0.1018 * w ** 3 + 0.7319 * w * w - 6.3226 * w + 7.1651);
export const odehZone = (v) => (v >= 5.65 ? "A" : v >= 2 ? "B" : v >= -0.96 ? "C" : "D");

// The crescent at a sunset (evening: the new crescent, after the new moon
// at instant conj) or a sunrise (morning: the old crescent, before it).
// sun: the sunset or sunrise instant (NaN when there is none). Returns
// { kind } with kind:
//   "nosun": no sunset (sunrise) that day;
//   "conj": the sunset comes before the new moon (the sunrise after it);
//   "below": the moon sets before the sun (rises after it); moon: when;
//   "up": the moon does not set within 12 hours after sunset (rise before);
//   "odeh": sun, moon (moonset or moonrise), best, arcv, arcl (the angle
//   between moon and sun), w, v and zone, all at the best time.
export function crescent(sun, conj, lat, lon, evening) {
  if (!Number.isFinite(sun)) return { kind: "nosun" };
  const dir = evening ? 1 : -1;
  if ((sun - conj) * dir <= 0) return { kind: "conj", sun };
  const edge = moonEdge(lat, lon);
  if (edge(sun) <= 0) return { kind: "below", sun, moon: crossing(edge, sun, -dir, 12 * 3600000) };
  const moon = crossing(edge, sun, dir, 12 * 3600000);
  if (moon == null) return { kind: "up", sun };
  const best = Math.round(sun + ((moon - sun) * 4) / 9);
  const m = moonAt(best, lat, lon);
  const arcv = m.alt - m.sunAlt;
  const w = m.semi * 60 * (1 - cos(m.elong));
  const v = odehV(arcv, w);
  return { kind: "odeh", sun, moon, best, arcv, arcl: m.elong, w, v, zone: odehZone(v) };
}

// ---------- the phases (Meeus ch. 49) ----------
// Instant (Unix ms, UT) of the phase number k: an integer for a new moon,
// k + 0.25 first quarter, + 0.5 full moon, + 0.75 last quarter; k = 0 is the
// new moon of 6 January 2000.
export function phaseJde(k) {
  const T = k / 1236.85;
  const T2 = T * T;
  const jde = 2451550.09766 + 29.530588861 * k + T2 * (0.00015437 + T * (-0.00000015 + T * 0.00000000073));
  const E = 1 - T * (0.002516 + 0.0000074 * T);
  const M = 2.5534 + 29.1053567 * k - T2 * (0.0000014 + 0.00000011 * T);
  const Mp = 201.5643 + 385.81693528 * k + T2 * (0.0107582 + T * (0.00001238 - 0.000000058 * T));
  const F = 160.7108 + 390.67050284 * k - T2 * (0.0016118 + T * (0.00000227 - 0.000000011 * T));
  const Om = 124.7746 - 1.56375588 * k + T2 * (0.0020672 + 0.00000215 * T);
  const s = sin;
  const phase = mod(Math.round(k * 4), 4); // 0 new, 1 first quarter, 2 full, 3 last quarter
  let c;
  if (phase === 0 || phase === 2) {
    const n = phase === 0;
    c = (n ? -0.4072 : -0.40614) * s(Mp) + (n ? 0.17241 : 0.17302) * E * s(M) + (n ? 0.01608 : 0.01614) * s(2 * Mp) +
      (n ? 0.01039 : 0.01043) * s(2 * F) + (n ? 0.00739 : 0.00734) * E * s(Mp - M) - (n ? 0.00514 : 0.00515) * E * s(Mp + M) +
      (n ? 0.00208 : 0.00209) * E * E * s(2 * M) - 0.00111 * s(Mp - 2 * F) - 0.00057 * s(Mp + 2 * F) +
      0.00056 * E * s(2 * Mp + M) - 0.00042 * s(3 * Mp) + 0.00042 * E * s(M + 2 * F) + 0.00038 * E * s(M - 2 * F) -
      0.00024 * E * s(2 * Mp - M) - 0.00017 * s(Om) - 0.00007 * s(Mp + 2 * M) + 0.00004 * s(2 * Mp - 2 * F) +
      0.00004 * s(3 * M) + 0.00003 * s(Mp + M - 2 * F) + 0.00003 * s(2 * Mp + 2 * F) - 0.00003 * s(Mp + M + 2 * F) +
      0.00003 * s(Mp - M + 2 * F) - 0.00002 * s(Mp - M - 2 * F) - 0.00002 * s(3 * Mp + M) + 0.00002 * s(4 * Mp);
  } else {
    c = -0.62801 * s(Mp) + 0.17172 * E * s(M) - 0.01183 * E * s(Mp + M) + 0.00862 * s(2 * Mp) + 0.00804 * s(2 * F) +
      0.00454 * E * s(Mp - M) + 0.00204 * E * E * s(2 * M) - 0.0018 * s(Mp - 2 * F) - 0.0007 * s(Mp + 2 * F) -
      0.0004 * s(3 * Mp) - 0.00034 * E * s(2 * Mp - M) + 0.00032 * E * s(M + 2 * F) + 0.00032 * E * s(M - 2 * F) -
      0.00028 * E * E * s(Mp + 2 * M) + 0.00027 * E * s(2 * Mp + M) - 0.00017 * s(Om) - 0.00005 * s(Mp - M - 2 * F) +
      0.00004 * s(2 * Mp + 2 * F) - 0.00004 * s(Mp + M + 2 * F) + 0.00004 * s(Mp - 2 * M) + 0.00003 * s(Mp + M - 2 * F) +
      0.00003 * s(3 * M) + 0.00002 * s(2 * Mp - 2 * F) + 0.00002 * s(Mp - M + 2 * F) - 0.00002 * s(3 * Mp + M);
    const W = 0.00306 - 0.00038 * E * cos(M) + 0.00026 * cos(Mp) - 0.00002 * cos(Mp - M) + 0.00002 * cos(Mp + M) + 0.00002 * cos(2 * F);
    c += phase === 1 ? W : -W;
  }
  const add = 0.000325 * s(299.77 + 0.107408 * k - 0.009173 * T2) + 0.000165 * s(251.88 + 0.016321 * k) +
    0.000164 * s(251.83 + 26.651886 * k) + 0.000126 * s(349.42 + 36.412478 * k) + 0.00011 * s(84.66 + 18.206239 * k) +
    0.000062 * s(141.74 + 53.303771 * k) + 0.00006 * s(207.14 + 2.453732 * k) + 0.000056 * s(154.84 + 7.30686 * k) +
    0.000047 * s(34.52 + 27.261239 * k) + 0.000042 * s(207.19 + 0.121824 * k) + 0.00004 * s(291.34 + 1.844379 * k) +
    0.000037 * s(161.72 + 24.198154 * k) + 0.000035 * s(239.56 + 25.513099 * k) + 0.000023 * s(331.55 + 3.592518 * k);
  return jde + c + add;
}
export function phaseInstant(k) {
  const jde = phaseJde(k);
  let ms = (jde - 2440587.5) * DAY;
  for (let i = 0; i < 2; i++) ms = (jde - 2440587.5) * DAY - deltaT(ms) * 1000;
  return Math.round(ms);
}

// The lunation holding the instant ms: its new moon (k), first quarter, full
// moon, last quarter and the next new moon.
export function lunation(ms) {
  const y = 1970 + ms / (365.2425 * DAY);
  let k = Math.floor((y - 2000) * 12.3685);
  while (phaseInstant(k) > ms) k--;
  while (phaseInstant(k + 1) <= ms) k++;
  return {
    k,
    newMoon: phaseInstant(k),
    firstQuarter: phaseInstant(k + 0.25),
    fullMoon: phaseInstant(k + 0.5),
    lastQuarter: phaseInstant(k + 0.75),
    nextNew: phaseInstant(k + 1),
  };
}

export const PHASES = [
  ["newMoon", "New moon"],
  ["firstQuarter", "First quarter"],
  ["fullMoon", "Full moon"],
  ["lastQuarter", "Last quarter"],
  ["nextNew", "New moon"],
];

// The phase's name at ms within lunation L: a principal phase within 12 hours
// of its instant, otherwise crescent or gibbous, waxing or waning.
export function phaseName(ms, L) {
  for (const [key, name] of PHASES) if (Math.abs(ms - L[key]) < 12 * 3600000) return name;
  if (ms < L.firstQuarter) return "Waxing crescent";
  if (ms < L.fullMoon) return "Waxing gibbous";
  if (ms < L.lastQuarter) return "Waning gibbous";
  return "Waning crescent";
}
