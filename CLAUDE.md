# Dawnline: notes for future sessions

## What it is

A home-screen web app for the owner's iPhone. For any exact position it shows where the sun is, the solar facts that Islamic prayer-time conventions rely on, and what each Sunni calculation method gives for every prayer of the day, with the owner's favourite method highlighted. Morocco and France matter most. Main action: open the app and see today's sun curve and each method's times.

Live at https://hichamabd.github.io/Dawnline/ (single branch `gh-pages`).

The owner is not a developer and works from an iPhone. Write to him in short, plain messages, and give a link for every fact about what a phone or GitHub allows.

## Decisions already made (do not ask again)

- **Name** Dawnline. **Language** English. Prayer names: Fajr, Sunrise, Dhuhr, Asr, Maghrib, Isha.
- **Look "Sky"**: the page background is the real sky colour for the sun's angle at the time shown (`js/sky.js`), a little dimmer when the phone is in dark mode; frosted cards, white type, one gold accent (`#ffd27a`), system font (SF). Icon: the sun's wave crossing the horizon, gold dot on the first dashed twilight line (`icons/icon.svg`).
- **Main screen, top to bottom**: place name + coordinates + time zone; countdown to the favourite's next prayer (always for the real now); one card with the live readout (sun's angle, rising or setting, then the moment's name on its own line, kept even when empty so landing on a moment never moves the graph), the Fajr / Isha / Night panel, the sun graph, the hour axis, the night-in-thirds band, then the method bars **directly under the graph** so one vertical "now" line runs through all of them (owner chose this over his first order); then the key-moments card.
- **Fajr / Isha / Night panel** (owner's request, 2026-12-06: "a specific area where you display the info about isha and fajr whether they started or not"), between the readout and the graph so it stays in view while scrubbing (`renderStatus` in `js/app.js`). One row each: a count of methods begun ("3/11", gold when above 0) and a short line. Fajr is on from its time until sunrise; Isha from its time until the next Fajr (so in the morning it is still on where Fajr has not begun). Lines: "Not yet. First: Egypt 06:24, in 54 min." / "Begun for all; ends at sunrise, 08:29." / "Tomorrow: 06:25 to 07:13, ★ 07:13."; Isha likewise ("Still Isha time: it lasts until Fajr.", "Not yet: 18:11 to 18:49 by method, ★ 18:11."). Pills with every method's time (gold once begun, favourite outlined) under Fajr in the morning and under Isha the rest of the day. The Night row has a three-block badge and the third holding the time shown ("Last third · 02:26 → Fajr ★ 07:12"). Every line fits in two lines at 320 px and the pills are always there, so the panel never changes height while dragging (the graph would jump under the finger); check with a stepped drag at 320 px after any wording change. Polar day or night: one note instead.
- **Night in thirds** (same request: "a visual way to show the three thirds of the night, in which third are we"): a band under the hour axis (`drawNight` in `js/graph.js`, 62 px SVG). The night runs from the favourite's Maghrib to its next Fajr (`nightThirds`, `thirdAt` in `js/prayer.js`): on the left the end of the night before (yesterday's Maghrib → today's Fajr), on the right the start of the night after (today's Maghrib → tomorrow's Fajr). Thirds in three shades, the one holding the time shown in gold, labels "1st third / 2nd / Last" when wide enough, the times where one third meets the next under it. A tap within 22 px of a boundary jumps exactly to it (the readout says "Last third of the night"), elsewhere goes to that time. Caption "NIGHT IN THIRDS · ★ favourite" in the axis SVG; explanation `thirds` in `js/data/explain.js` (hadith of the last third, Bukhari 1145; methods differ because Fajr does).
- **Graph**: x axis runs from solar midnight to solar midnight, so every prayer of the day fits (the day shown switches at solar midnight, not at 00:00). Smooth vertical scale with the twilight zone magnified (`js/scale.js`). Dashed lines at 12, 15, 17, 17.5, 18, 18.5, 19, 19.5°, labels placed without overlap, favourite's angles in gold.
- **Bars**: favourite first (starred, its six times written), then Morocco, France 12°, France 15°, Paris Mosque, then the rest in `METHODS` order. Tapping a mark shows its time and gap from the favourite; tapping a method name opens its explanation. Hollow marks = estimated (summer rule changed them). Faint dashed mark = Hanafi Asr on the favourite's bar.
- **Scrubbing**: drag along the graph; a date picker; "Now" returns to live.
- **Jumping to exact moments** (added at the owner's request): small markers on the curve at solar noon, the two solar midnights (the ends of the day shown, added 2026-12-06), sunrise, sunset and every crossing of 6° and the method angles (`sunMoments` in `js/prayer.js`); a tap within 22 px of a marker jumps exactly to it, a tap on an angle label on the right edge jumps to that angle's next crossing, a tap elsewhere goes to that time; dragging is free. The readout then names the moment ("Nautical dawn · 12°"). The times in Key moments and "Go to this moment" in a mark's popover jump too. Key moments has a "Solar midnight" row right after Solar noon with both ends of the day ("00:41 · Mon 00:42": the weekday is added when the local date is not the day shown).
- **Typing an angle**: tap the big angle readout (keyboard icon) → "Go to an angle" sheet: a number (no autofocus, so everything stays visible), below (default) or above the horizon, the morning and evening times it gives (`timesAtAltitude`) right under the field, a note when the sun never gets there that day, quick angle chips (sunrise/sunset 0.833, 6, 12, 15, 17, 18, 19.5), and a grid of the favourite's six prayers with time and the sun's angle at that time: tapping one sets that angle and jumps there. Once a valid angle is typed, the top-right button becomes "Go to hh:mm" (gold) and jumps to the crossing nearest the time shown, outlined in gold in the list; the iPhone number pad has no Enter key, and the owner expected that button to apply the angle (`setDone` in `renderSheet`). The readout then names it ("Fajr · Morocco"); otherwise it names the sun moment.
- **The "now" line** is drawn inside the graph, hour-axis, night and bars SVGs (`placeNowLine`), which are stacked with no gap so it reads as one line. It used to be an absolutely positioned HTML div with a zero-width border, which did not show on the owner's iPhone (Safari); keep it in the SVGs. Captions live inside the SVGs for the same reason: the night caption in the axis SVG, "Methods · tap a mark" at the bottom of the night SVG. The (i) buttons over the plot sit at fixed tops (`.night-info` 268 px, `.bars-info` 330 px): move them if a height above changes.
- **"Day and night"** page (owner's request; button at the bottom of Key moments, "Longest and shortest days, through the year"): for the day shown, **by the sun**: a year chart of sunrise→sunset (today dashed), day and night length, trend vs yesterday, a bar from the last turning point to the next ("85% of the way"), then the next turning point first, the other after it (polar night / midnight sun as date ranges); then the **Islamic day, Maghrib to Maghrib** (the owner's question: "a day starting from Maghrib to Maghrib: what is the longest and shortest day of the year?"; he did NOT want the fasting-day Fajr→Maghrib angle, removed 2026-11-24): its length is 24 h plus how much later sunset comes than the evening before, the same for every method (Maghrib = sunset + fixed minutes) and in real time (clock changes don't count). Chart of the gap from 24 h through the year (gold, "24 h" line, today dashed); this Islamic day (Hijri date, Umm al-Qura via the browser, its Maghrib-to-Maghrib span with the favourite's times; "since Maghrib it is already…" when live), its length ("24 h − 51 s") and trend, the bar between the last and next yearly extremes, then Longest and Shortest (date, length, Maghrib span, Hijri date, "every Islamic day from 2 to 17 Feb is within a second of it" because the peak is flat, last one). Paris: longest ≈ 9 Feb (24 h + 1 min 39 s), shortest ≈ 20 Sep (24 h − 2 min 8 s); Casablanca 28 Jan / 20 Sep. Casablanca and Makkah have a second, lower peak in May, so the yearly extremes are the best day within ±182 days (`yearlyExtremes`), not local turning points. Finally earliest and latest Fajr, Maghrib and Isha by clock over the next 12 months (forward, so past clock changes such as Morocco's do not distort it; times after midnight count as 24:xx of their own date). Code: `js/year.js` (`yearSeries` over ±560 days with `dayLen`, `nightLen`, `islDay`; `dayLength` handles the days the midnight sun begins and ends; `turningPoints` with plateaus; `yearlyExtremes`; `around`), `drawYearChart` and `drawIslamicDayChart` in `js/graph.js`.
- **"Day by day"** page (owner's request, 2026-12-06: "a bar graph in which I can see the day length through the days of the year. Each bar is from 00:00 to 23:59 and shows two colours, one for the night and the other for the day, sunrise to sunset; daily bars, so that I can see the evolution"). Links "Every day of the year, as bars →" at the bottom of Key moments and under the year chart of Day and night. The calendar year of the day shown, ‹ › for other years (1901–2099). One bar per civil day, 00:00 at the top, 24:00 at the bottom, gold while the sun is up, dark navy at night, in clock time so clock changes show as jumps (France late March and late October; Casablanca 2026: Ramadan and 20 Sep). Drawn on a canvas (`drawDayBars` in `js/graph.js`) so each bar sits on whole device pixels: 3 px a day on 375–430 px iPhones (a 2 px bar and a 1 px gap; the gap is a shade of the bar's own colours, otherwise the gold looks dull); where fewer than 2 px a day fit (320 px at 2×) or whole pixels would use under 80 % of the width, the bars touch. A sunset after midnight (Iceland in June) shows as a sliver at the top of the next bar; midnight sun = a full bar, polar night = an empty one (`daylightYear` and `daylight` in `js/year.js`). Above the chart a four-line readout of the bar picked, fixed height so the chart never moves: date ("· today"), sunrise and sunset ("00:04 (next day)"), day and night length as on Day and night, the change from the day before. Tap a bar or drag sideways (`touch-action: pan-y`, so up and down still scroll; arrow keys too); a white outline and triangle on the bar read, a gold triangle on the day shown. Below: the year's longest and shortest day (or the midnight sun and polar night as date ranges) and the earliest and latest sunrise and sunset by the clock, with the run of days sharing that minute ("15–17 Jun · 05:46"); tapping one reads that day.
- **"How prayer times work"** page (book icon in the header, and in Settings): today's five prayer windows drawn on the sun curve for the favourite, then the logic of each prayer, neutral and sourced (`PRAYERS_GUIDE` in `js/data/explain.js`).
- **Place**: "Locate me" (GPS, only when tapped) or the offline map (`js/map.js`, canvas, Natural Earth borders + towns, offline town search). No online map, no search server.
- **Explanations**: `js/data/explain.js`, short and neutral, each with source links.
- **Settings**: favourite, place, summer rule, time-zone override, rules-updated date, credits.
- **First launch**: place (GPS or map). Morocco → Morocco method; France → asks 12° / 15° / Grande Mosquée / Istanbul 2021 / Not sure (→ 12°, said in a toast); elsewhere → regional default (`REGION_DEFAULTS`, `CONTINENT_DEFAULTS`).
- **Remembers, on the phone only**: place, favourite, summer rule, time-zone override. One localStorage key: `dawnline-settings`. Nothing else.
- **Not wanted**: prayer alerts, custom methods, a saved-places list, online maps.

## The conventions (owner-approved, with evidence)

| Method | Rule |
|---|---|
| Morocco (Habous) | 19° / 17°, sunrise −3, Dhuhr +5, Maghrib +5, standard Asr. Casablanca's whole November 2026 timetable matches within a minute for all six times (tested). |
| France 12° (Musulmans de France) | 12° / 12° |
| France 15° | 15° / 15° |
| Grande Mosquée de Paris | Its own timetables (owner chose this over plain 18°/18°, which is the Karachi bar), fitted on Ramadan 2026 (30 days) and November 2026 (30 days): Fajr 16° (no published angle; within 3 min on all 60 days, while 18° + 10 min drifted up to 6), Dhuhr +5, standard Asr, Maghrib +3, Isha = sunset + 90 (Maghrib + 87). Sunrise to Isha within 1 min on all 60 days. Its Ramadan timetable also shows Imsak = Fajr − 10. |
| Istanbul 2021 | 18° / 17°, one third of the night. Diyanet's own French tables do NOT follow it (Isha ≈ 16° all year; an unpublished summer pull-in north of ~48° from late April to mid-August). Could not be reproduced; said in the bar's explanation. The 5-hour minimum (only above ~60°) is not modelled. |
| MWL | 18° / 17° |
| Umm al-Qura | 18.5° / Isha = Maghrib + 90 (120 in Ramadan, detected with the browser's islamic-umalqura calendar) |
| ISNA | 15° / 15° |
| Egypt | 19.5° / 17.5° |
| Karachi | 18° / 18° |
| Diyanet (Turkey) | 18° / 17°, sunrise −7, Dhuhr +5, Asr +4, Maghrib +7, Isha 0: fitted on Diyanet's full 2026 Kütahya table (every day within 2 min; Isha +1 or +2 made it worse) |

Shared rules: sunrise/sunset at −0.833° (sun's upper edge, refraction); Dhuhr = solar noon + offset; Maghrib = sunset + offset; Asr shadow = noon shadow + 1 × height (Hanafi 2 ×). Summer / high latitude: each method's own rule (one third for Istanbul 2021, angle-based = angle ÷ 60 of the night for the others), applied when the angle time doesn't exist or falls beyond that share; a time is "estimated" only when the rule changed it. Night = sunset to next sunrise (Isha) or previous sunset to sunrise (Fajr). Settings can force angle-based, one seventh, middle of the night or one third for all methods.

Time zones: France = Europe/Paris from the phone's data. Morocco and Western Sahara = UTC+0 from 2026-09-20T01:00Z (02:00 local, decree 2.26.530), hard-coded in `TZ_OVERRIDES` because phones may still carry the old rule. Elsewhere: the country's zone from IANA `zone.tab`; for countries with several zones, the zone whose reference city is nearest. Overseas France handled. Manual override: any IANA zone or a fixed offset.

## Where the rules live (update only these, the explanations and the tests)

- `js/data/methods.js`: angles, offsets, intervals, summer rules, regional defaults, `RULES_UPDATED` (date shown in Settings).
- `js/data/timezones.js`: `TZ_OVERRIDES` (dated rules that win over the phone's data; keep old entries, add new ones with their start date), `COUNTRY_ZONES`, `TZ_RULES_UPDATED`.
- `js/data/explain.js`: the explanation sheets.
- `tests/`: reference timetables.

After any rule change: run the tests, update `RULES_UPDATED` / `TZ_RULES_UPDATED`, bump `CACHE` in `sw.js` (so installed copies update the next time they open online), add a dated line to the log at the bottom, publish.

## Code map

- `index.html`, `css/app.css`, `js/app.js` (screens, sheets, settings, first launch)
- `js/astro.js` (sun position, NOAA/Meeus), `js/prayer.js` (one day, all methods; `sunMoments`, `nightThirds`, `thirdAt`), `js/year.js` (the year's day lengths, Islamic day lengths and their turning points; `daylightYear` for Day by day), `js/tz.js` (time zones + overrides), `js/scale.js`, `js/graph.js` (SVG graph, night band, bars, year charts; the Day by day canvas), `js/sky.js`, `js/geo.js` (borders, towns, country and zone lookup), `js/map.js`
- `data/world.json`: Natural Earth 1:50m countries, public domain, simplified and delta-encoded. `data/places.json`: GeoNames towns (France ≥ 5,000 people, all of Morocco; CC BY 4.0, credited in Settings and README) + Natural Earth populated places elsewhere.
- `sw.js`: offline cache (`dawnline-vN`, cache-first). Bump on every change.

## Tests (`npm test`, Node 20+; all must pass before publishing)

From the owner, ±1 min unless noted:
- Morocco, 16 Nov 2026, UTC+0, Fajr Dhuhr Asr Maghrib Isha: Casablanca (33.5731, −7.5898) 05:32 12:20 15:07 17:32 18:49; Marrakech (31.6295, −7.9811) 05:31 12:22 15:12 17:38 18:52; Fès (34.0331, −5.0003) 05:22 12:10 14:55 17:21 18:37.
- France 12°, Paris (48.8534, 2.3488), 27 Oct 2026, UTC+1: Fajr 06:20, Sunrise 07:29, Dhuhr 12:34, Asr 15:11, Maghrib 17:39, Isha 18:48.
- Paris, 15 Jul 2026, UTC+2: 12° gives Fajr 04:27, Isha 23:25. 18° gives 03:04 / 00:46 raw, 03:35 / 00:18 with the angle-based rule (estimated).
- Makkah (21.4225, 39.8262), 6 Nov 2026, UTC+3, Umm al-Qura: Fajr 05:08, Sunrise 06:26, Dhuhr 12:04, Asr 15:19 (Hanafi 16:06), Maghrib 17:42, Isha 19:12.
- Diyanet, Kütahya (39.4167, 29.9833), 27 Jul 2026, UTC+3, ±2 min: 04:06 05:48 13:12 17:05 20:25 22:01.
- Diyanet, L'Aigle (48.7656, 0.6286), 28 Jul 2026: Diyanet publishes 04:33 06:19 14:09 18:16 21:50 23:18; not reproducible, Istanbul 2021 bar gives 03:53 / 00:00 (tested).

Added: Diyanet's whole 2026 Kütahya year (±2), the Grande Mosquée's Ramadan and November 2026 timetables (±1, Fajr ±3), Casablanca's whole November 2026 timetable (±1, all six), no 18° twilight in Paris 12–30 June and Lille 28 May–16 July, Umm al-Qura Ramadan interval, midnight sun (Tromsø), time-zone overrides, yearly turning points (Paris, Sydney, Tromsø incl. the days the midnight sun begins and ends), the Islamic day Maghrib to Maghrib (same for every method, real time across a clock change, longest and shortest in Paris, Casablanca with its second peak, Tromsø), solar midnight (ends of the day shown, the sun at its lowest, one day ending where the next begins), the night in thirds (Paris, France 12°, 6 Dec 2026: equal thirds, 05:30 in the last, noon in none, MWL's thirds earlier; none under the midnight sun), day by day (Paris 2026: one bar a day matching sunrise and sunset, the summer-time jumps of about an hour, 366 bars in 2028; Casablanca's clock going back on 20 Sep 2026; Reykjavík's sunset after midnight; Tromsø's midnight sun and polar night).

Also check in a headless browser at 390 px and 320 px, light and dark, before publishing (Playwright is preinstalled in sessions).

## House rules

- Light and dark follow the phone's setting; no manual switch.
- No tracking, no accounts, no outside servers. Fonts, icons, data and code stay in the repo. The content security policy in `index.html` allows only the app's own files: keep it (style changes go through CSS or `element.style`, never inline `style=""` attributes).
- Local only; works offline once opened.
- Public repo: nothing personal in code, data or commit messages.
- All the owner's web apps share one web address: storage keys and cache names start with `dawnline-`.
- Plain HTML, CSS and JavaScript, no build step, relative links only. `package.json` exists only for the tests.
- iPhone fit: safe areas, 16 px+ text in fields, 44 px touch targets, reduced motion respected.

## How it is published

Single branch `gh-pages`, pushed straight (standing permission). Before saying it is live: `gh api repos/hichamAbd/Dawnline --jq .has_pages` is true and the latest "pages build and deployment" run in `gh api repos/hichamAbd/Dawnline/actions/runs` succeeded. It is listed on the owner's Shelf (repo `hichamAbd/Shelf`, `js/apps.js`, icon `icons/apps/dawnline.svg`); update that entry if the name, purpose or address changes.

## Monthly maintenance

A scheduled task ("Dawnline monthly rules check", 1st of each month, 04:34 Paris time) wakes one dedicated cloud session, also called "Dawnline monthly rules check", which was created with this repository as its source so it can push to `gh-pages` (a fresh session per run could not: the git proxy only gives push access to a session's own sources). The session keeps its memory between runs. Each run:
1. Brings its checkout up to date with `origin/gh-pages` and re-reads this file.
2. Time zones: checks the IANA releases (https://www.iana.org/time-zones/releases, https://github.com/eggert/tz/blob/main/NEWS) and https://www.timeanddate.com/news/time/ for announced changes affecting France, Morocco or any country in `COUNTRY_ZONES`; adds them to `TZ_OVERRIDES` with their start date, keeping older entries.
3. Conventions: compares the coming month's computed times with the latest published ones, official sources first (Habous, Musulmans de France via bladi.net, Grande Mosquée de Paris, Diyanet, Umm al-Qura); if a body changed its angles or minutes, or announced a change, updates that method, its explanation and its tests.
4. If something changed: all tests, a dated line below, `RULES_UPDATED` / `TZ_RULES_UPDATED`, bump `CACHE` in `sw.js`, push to `gh-pages`, confirm the Pages build, push notification to the owner (what, why, source link).
5. If nothing changed: no commit, no notification, a one-line report.
6. Never changes anything else (design, features); if something needs a decision, it notifies the owner instead.

If that session is ever archived or lost, create a new one with this repository (branch `gh-pages`) as its source in the same cloud environment, and point the scheduled task at it.

## Maintenance log

- 2026-11-20: first version. Morocco back on UTC+0 since 2026-09-20 (IANA tzdata 2026c+). Paris Mosque rule from its Ramadan 2026 timetable. Diyanet offsets from its 2026 Kütahya table.
- 2026-11-20 (later): first monthly-check test run found the Paris Mosque's November 2026 timetable and Casablanca's sunrise off by a few minutes. Paris Mosque refitted on its Ramadan + November timetables (Fajr 16°, standard Asr); Morocco sunrise −3. Monthly check moved to a dedicated session with push access. Cache `dawnline-v2`.
- 2026-11-20 (evening): added typing an angle, tap-to-jump moments on the graph and in Key moments, and the "How prayer times work" page. Cache `dawnline-v4`. No rule changed. Typing an angle defaults to "below the horizon".
- 2026-11-21: "now" line redrawn inside the SVGs (it did not show in Safari); prayer shortcuts in "Go to an angle". Cache `dawnline-v5`. No rule changed.
- 2026-11-21 (later): the top-right button of "Go to an angle" now applies the typed angle ("Go to hh:mm"). Cache `dawnline-v6`. No rule changed.
- 2026-11-23: added the "Day and night" page (yearly cycle by the sun and by Islamic counting, Hijri date with its Maghrib boundary). Cache `dawnline-v7`. No rule changed.
- 2026-11-24: Islamic part of "Day and night" reworked at the owner's request: the longest and shortest Maghrib-to-Maghrib day of the year (fasting-day figures removed), with its own chart. Fixed the days the midnight sun begins or ends counting as polar night (fake "shortest day" at Tromsø in summer) and the next-12-months Maghrib range near the polar night. Cache `dawnline-v8`. No rule changed.
- 2026-12-01: monthly check. Greenland (America/Nuuk, America/Scoresbysund) falls back two hours on 2027-10-31 01:00 UTC to -03/-02, keeping EU summer time (IANA NEWS, unreleased; timeanddate 24 Nov 2026): transitions to 2037 in `TZ_OVERRIDES`, with a test. Conventions unchanged: December tables for Paris 12° (bladi.net) and Diyanet Kütahya match within 1 min; Paris Mosque Sunrise–Isha within 1 min, its Fajr 3–4 min after 16° (fits 15.5° this month, 16° in Ramadan and November; watch). Not reachable this month: Casablanca (horaire-de-priere.ma down, Habous site in maintenance), Umm al-Qura (its times service did not answer); Musulmans de France site now shows unrelated content. `TZ_RULES_UPDATED` 2026-12-01, cache `dawnline-v9`.
- 2026-12-06: added, at the owner's request, the Fajr / Isha / Night panel above the graph, the night-in-thirds band under the hours, and solar midnight in Key moments and on the graph. The moment's name now has its own line in the readout (it used to wrap and push the graph down). Cache `dawnline-v10` (v9 was taken by the 2026-12-01 check). No rule changed.
- 2026-12-06 (later): added the "Day by day" page at the owner's request: one bar per day of the year from 00:00 to 24:00, gold from sunrise to sunset, with a readout, year arrows and the year's extremes. Cache `dawnline-v11`. No rule changed.
