# GPFitness · Running coach

A premium, mobile-first running coach that installs on your phone’s home screen. No build step and no dependencies: just static files you can host on GitHub Pages.

## Features

- **Onboarding**: no account needed. The app opens into a 9-step setup: ability, experience, weekly volume, recent race times, goal, target race and date, training days, location, injuries.
- **Adaptive plan generator**: VDOT-based training paces; base, build, peak, taper and race-week phases; cutback weeks every 4th week; easy, recovery, long, tempo, interval, hill, fartlek, race-pace and one strength session a week, each with distance, duration, pace, HR zone, warm-up, main set and cool-down. Injury-aware.
- **Editable schedule**: move, skip, edit or delete sessions, add sessions on rest days, reschedule missed sessions, ease a week by 20%, or rebuild the plan from your latest runs.
- **GPS run tracker**: live and average pace, speed, time, calories, a route trace, auto km splits with voice announcements, and pause/resume. It keeps the screen awake and recovers a run if the app is closed. Manual entry is available when GPS isn’t.
- **Run summary**: route, pace chart, splits, and insights (negative split, target adherence, new PBs, comparison with recent runs).
- **Analytics**: weekly and monthly distance, cumulative distance, pace trend, plan completion, consistency, a training-calendar heatmap, frequency, pace distribution, personal bests and race predictions.
- **Workout library**: 31 sessions you can filter by type, distance, duration, difficulty and objective, then add to your plan.
- **Coach**: a built-in coach that answers from your own data and can take actions (ease week, reschedule, rebuild). It can optionally use Claude with your own Anthropic API key.
- **Race prep**: countdown, predicted vs goal time, even/negative/conservative pacing tables, taper view, race-week checklist, fuelling and hydration plan, and a pace calculator.
- **Profile & settings**: stats, preferences, units (km/mi), notifications, Garmin history/GPX/CSV import, backup export/restore and app reset.

All data is stored on the device (localStorage). Use **Profile → Export backup** regularly.

The previous dashboard is still available at `classic.html`.

## Install on iPhone

1. Turn on GitHub Pages: in the repo, go to Settings → Pages, choose Deploy from a branch, then `main` and the root folder.
2. Open `https://lukel00.github.io/GPFitness/` in Safari.
3. Tap Share, then Add to Home Screen.

## Structure

```
index.html            app shell
css/app.css           design system
js/app.js             router, nav, boot
js/engine.js          VDOT, paces, plan generation, plan editing
js/store.js           accounts + persistence
js/stats.js           analytics
js/charts.js          SVG charts
js/motion.js          transitions (same file as Forge)
js/ui.js              formatting, icons, sheets, toasts
js/library.js         workout library
js/screens/*.js       screens
data/garmin-2026.json Garmin history for optional import
sw.js                 offline cache
```
