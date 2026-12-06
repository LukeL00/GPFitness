// Derived analytics from runs and plan.
import { iso, parseISO, addDays, mondayOf, vdotFrom, predictTime, RACE_DIST, daysBetween } from './engine.js';

export const sortedRuns = runs => [...runs].sort((a, b) => b.date.localeCompare(a.date));

export function weekTotals(runs, nWeeks = 12, end = new Date()) {
  const lastMon = mondayOf(end), out = [];
  for (let i = nWeeks - 1; i >= 0; i--) {
    const s = addDays(lastMon, -7 * i), e = addDays(s, 6), si = iso(s), ei = iso(e);
    const rs = runs.filter(r => r.date.slice(0, 10) >= si && r.date.slice(0, 10) <= ei);
    out.push({ start: si, km: rs.reduce((a, r) => a + r.km, 0), sec: rs.reduce((a, r) => a + r.sec, 0), count: rs.length });
  }
  return out;
}

export function monthTotals(runs, nMonths = 6, end = new Date()) {
  const out = [];
  for (let i = nMonths - 1; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const rs = runs.filter(r => r.date.startsWith(key));
    out.push({ key, label: d.toLocaleDateString('en-GB', { month: 'short' }), km: rs.reduce((a, r) => a + r.km, 0), count: rs.length });
  }
  return out;
}

export function weekStreak(runs, today = new Date()) {
  const weeks = weekTotals(runs, 104, today);
  let n = 0, i = weeks.length - 1;
  if (weeks[i].count === 0) i--; // current week still in progress
  for (; i >= 0 && weeks[i].count > 0; i--) n++;
  return n;
}

const PB_DISTS = [['1K', 1], ['5K', 5], ['10K', 10], ['Half', 21.0975], ['Marathon', 42.195]];
export function personalBests(runs) {
  const out = [];
  for (const [label, d] of PB_DISTS) {
    let best = null;
    for (const r of runs) {
      let t = null;
      if (r.splits?.length >= Math.floor(d) && d >= 1 && Number.isInteger(d)) {
        for (let i = 0; i + d <= r.splits.length; i++) {
          const s = r.splits.slice(i, i + d).reduce((a, b) => a + b, 0);
          if (t == null || s < t) t = s;
        }
      } else if (r.km >= d * 0.985 && r.km <= d * 1.06) t = r.sec * d / r.km;
      if (t && (!best || t < best.sec)) best = { sec: Math.round(t), run: r };
    }
    out.push({ label, km: d, best });
  }
  return out;
}

export function currentVdot(runs, profile) {
  const cutoff = iso(addDays(new Date(), -90));
  let v = 0, src = null;
  for (const r of runs) if (r.date >= cutoff && r.km >= 3 && r.sec > 0) {
    const x = vdotFrom(r.km * 1000, r.sec);
    if (x > v) { v = x; src = r; }
  }
  for (const [k, sec] of Object.entries(profile.bestTimes || {})) if (sec && RACE_DIST[k]) {
    const x = vdotFrom(RACE_DIST[k], sec); if (x > v) { v = x; src = { name: `Your ${k} time`, date: '' }; }
  }
  return v ? { vdot: v, src } : null;
}

export function racePredictions(vdot) {
  return Object.entries(RACE_DIST).map(([k, m]) => ({ key: k, sec: predictTime(vdot, m), pace: predictTime(vdot, m) / (m / 1000) }));
}

export function completion(plan, today = new Date()) {
  if (!plan) return { rate: null, done: 0, total: 0 };
  const t = iso(today);
  const past = plan.workouts.filter(w => w.date < t || w.status !== 'planned');
  const done = past.filter(w => w.status === 'done').length;
  return { rate: past.length ? done / past.length : null, done, total: past.length };
}

export function paceDistribution(runs) {
  const buckets = new Map();
  for (const r of runs) {
    if (!r.km || !r.sec) continue;
    const p = r.sec / r.km, b = Math.floor(p / 15) * 15;
    buckets.set(b, (buckets.get(b) || 0) + r.km);
  }
  return [...buckets.entries()].sort((a, b) => a[0] - b[0]).filter(([b]) => b >= 150 && b <= 600).map(([b, km]) => ({ sec: b, km }));
}

export function heatCells(runs, nWeeks = 12, today = new Date()) {
  const start = addDays(mondayOf(today), -7 * (nWeeks - 1)), cells = [];
  const byDay = new Map();
  for (const r of runs) byDay.set(r.date.slice(0, 10), (byDay.get(r.date.slice(0, 10)) || 0) + r.km);
  for (let i = 0; i < nWeeks * 7; i++) {
    const d = iso(addDays(start, i)), km = byDay.get(d) || 0;
    cells.push({ date: d, km, future: d > iso(today), label: `${parseISO(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${km ? km.toFixed(1) + ' km' : 'rest'}` });
  }
  return cells;
}

export function consistency(runs, nWeeks = 12) {
  const w = weekTotals(runs, nWeeks);
  return w.filter(x => x.count > 0).length / nWeeks;
}

export function totals(runs) {
  return {
    km: runs.reduce((a, r) => a + r.km, 0),
    sec: runs.reduce((a, r) => a + r.sec, 0),
    count: runs.length,
    longest: runs.reduce((a, r) => Math.max(a, r.km), 0),
  };
}

export function currentWeek(plan, today = new Date()) {
  if (!plan) return null;
  const t = iso(today);
  return plan.weeks.find(w => w.start <= t && iso(addDays(parseISO(w.start), 6)) >= t) || null;
}
export const daysTo = date => daysBetween(new Date(), parseISO(date));
