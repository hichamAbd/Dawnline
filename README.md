# Dawnline

Where the sun is, and what each Islamic prayer-time convention gives for every prayer of the day, side by side.

**Open it:** https://hichamabd.github.io/Dawnline/

**On an iPhone:** open the link in Safari, tap Share, then Add to Home Screen.

## What it does

- A sun graph for any place and day: the sun's height through the day, the horizon, and dashed lines at every twilight angle the methods use (12° to 19.5°). Drag along it to move through the day; tap a marker (sunrise, sunset, noon, solar midnight, each twilight angle) or an angle label to jump exactly there; type an angle or a time of day to see where the sun is; pick any date, or step a day back or on with the arrows; tap Now to go back.
- "Day and night": how far today is from the longest and shortest days, whether days are getting longer or shorter, and the longest and shortest Islamic days of the year (each counted from one Maghrib to the next: 24 hours, plus or minus how much sunset moves from one evening to the next), with the Hijri date and the earliest and latest Fajr, Maghrib and Isha of the coming year.
- "Day by day": one bar per day of the year, from 00:00 at the top to 24:00 at the bottom, gold from sunrise to sunset and dark at night, so you can watch the days grow and shrink through the year (summer time and other clock changes are left out so the curve stays smooth; the times written are the clock's). Under the bars, each date's Islamic day, from the Maghrib of the evening before to its own, compared with 24 hours. Tap, drag or step with the arrows to read any day, and pick the year from a list; with the year's longest and shortest days and its earliest and latest sunrise and sunset.
- "How prayer times work": the five prayer windows on today's sun curve, and what marks the start and end of each prayer, with sources.
- The sun's angle at that moment, and a panel that says whether Fajr and Isha have begun (how many methods, and when the next one starts), which third of the night it is, and the day's fast by your favourite method: from Fajr to Maghrib, how long it lasts and how much is left.
- The night from Maghrib to Fajr in three equal thirds, drawn under the hours, with the current third highlighted; tap where one third meets the next to go there.
- One bar per method on the same time axis: Morocco (Habous), France 12° (Musulmans de France), France 15°, Grande Mosquée de Paris, Istanbul 2021, Muslim World League, Umm al-Qura, ISNA, Egypt, Karachi and Diyanet. Your favourite comes first with its times written; tap any mark for its time and its gap from your favourite.
- The moon at the time shown, drawn as it looks from the place (its lit side turned to the sun, faint when it is below the horizon): its phase, how much of it is lit, its age since the new moon, its height and direction, moonrise and moonset, and the next phase. A "Lunar month" page goes from one lunar month to the next (named after its Islamic month): the moon at any moment of it, each day's moon at the same time of day, the times of the new moon, quarters and full moon, and, under each new moon, whether the crescent can be seen from the place on the first evenings after it (and the last mornings before it): by naked eye, with optical aid only, or not at all, with the best time to look (Odeh's criterion, as used for the International Astronomical Center's crescent maps). Computed on the phone with Jean Meeus's methods.
- Key moments: solar noon, solar midnight, sunrise, sunset, day length, civil, nautical and astronomical twilight.
- Short explanations with sources: true and false dawn, red and white twilight, the Asr shadow rule, the French angles, summer rules, refraction and more.
- Pick the place with GPS (only when you tap "Locate me") or on an offline map.

## What it stores

Only four things, in this browser's storage on your phone: the place, your favourite method, the summer rule and the time-zone override. Nothing is sent anywhere: no account, no tracking, no outside server. It works offline once opened.

## Credits

- Sun position: NOAA / Jean Meeus, *Astronomical Algorithms*. Moon: the same book, chapters 47 to 49 (position, phase, bright limb, phases). Prayer-time formulas: [PrayTimes](https://praytimes.org/calculation).
- Country borders and towns outside France and Morocco: [Natural Earth](https://www.naturalearthdata.com/) (public domain).
- Towns in France and Morocco: [GeoNames](https://www.geonames.org/) (CC BY 4.0), via the all-the-cities data file.
- Time zones: the [IANA time zone database](https://www.iana.org/time-zones).

## For developers

Plain HTML, CSS and JavaScript, no build step. Tests: `npm test` (Node 20+). Notes for future changes are in `CLAUDE.md`.
