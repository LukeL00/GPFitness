import { store } from '../store.js';
import { rerender } from '../nav.js';
import { esc, icon, dist, dur, paceRange, workoutRow, niceDate, typeChip, toast, todayISO } from '../ui.js';
import { ring } from '../charts.js';
import { iso, addDays, parseISO, mondayOf, missedWorkouts, nextFreeDay, reschedule, RACE_LABEL, RACE_DIST, predictTime, DAY_NAMES, fmtTime, weekTarget } from '../engine.js';
const predictLabel = s => fmtTime(s);
import { weekStreak, currentWeek, daysTo, currentVdot } from '../stats.js';

export function greeting() {
  const h = new Date().getHours();
  return h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

export function todaysWorkout(plan) {
  if (!plan) return null;
  const t = todayISO();
  const ws = plan.workouts.filter(w => w.date === t);
  return ws.find(w => w.type !== 'strength' && w.status === 'planned') || ws.find(w => w.status === 'planned') || ws[0] || null;
}

export const home = {
  tab: 'home',
  render() {
    const s = store.get(), p = s.profile, plan = s.plan;
    const t = todayISO();
    const today = todaysWorkout(plan);
    const wk = currentWeek(plan);
    const mon = iso(mondayOf(new Date())), sun = iso(addDays(mondayOf(new Date()), 6));
    const weekRuns = s.runs.filter(r => r.date.slice(0, 10) >= mon && r.date.slice(0, 10) <= sun);
    const weekKm = weekRuns.reduce((a, r) => a + r.km, 0);
    const weekW = plan ? plan.workouts.filter(w => w.date >= mon && w.date <= sun && w.type !== 'strength') : [];
    const plannedKm = weekTarget(wk) || weekW.filter(w => w.type !== 'race').reduce((a, w) => a + w.distanceKm, 0);
    const hit = plannedKm > 0 && weekKm >= plannedKm - 0.05;
    const doneCount = weekW.filter(w => w.status === 'done').length;
    const missed = plan ? missedWorkouts(plan) : [];
    const upcoming = plan ? plan.workouts.filter(w => w.date > t && w.status === 'planned').slice(0, 3) : [];
    const streak = weekStreak(s.runs);
    const raceDays = plan && plan.raceKey ? daysTo(plan.raceDate) : null;
    const cv = currentVdot(s.runs, p);
    const vdot = Math.max(cv?.vdot || 0, plan?.vdot || 0);
    const pred = plan?.raceKey && vdot ? predictTime(vdot, RACE_DIST[plan.raceKey]) : null;
    const planOver = plan && t > plan.raceDate;

    const strip = DAY_NAMES.map((d, i) => {
      const di = iso(addDays(mondayOf(new Date()), i));
      const ws = weekW.filter(w => w.date === di);
      const ran = weekRuns.some(r => r.date.slice(0, 10) === di);
      const cls = ws.some(w => w.status === 'done') || ran ? 'done' : ws.some(w => w.status === 'planned' && di < t) ? 'missed' : ws.length ? 'has' : '';
      return `<div class="wday">${d[0]}<span class="d ${cls} ${di === t ? 'today' : ''}">${parseISO(di).getDate()}</span></div>`;
    }).join('');

    return `<div class="screen">
      <div class="row between" style="margin:6px 0 18px">
        <div><div class="tiny">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</div>
        <h1 style="font-size:30px;margin-top:4px">${greeting()}, ${esc(p.name)}</h1></div>
        <a href="#/profile" class="avatar" style="width:46px;height:46px;font-size:18px" aria-label="Profile">${esc((p.name || '?')[0].toUpperCase())}</a>
      </div>

      ${!plan ? `<div class="card center"><h3>No training plan yet</h3><p class="muted">Answer a few questions and we’ll build one around your goal.</p><a class="btn" href="#/onboarding">Create my plan</a></div>` : ''}
      ${planOver ? `<div class="card lime"><h3>Plan complete 🎉</h3><p>You’ve reached the end of this block. Set a new goal to build your next plan.</p><a class="btn" href="#/prefs">Set a new goal</a></div>` : ''}

      ${missed.length ? `<div class="card flat row gap" style="background:#FFF4DF;border-color:#FFE2A8">
        <div class="grow"><b>${missed.length} missed session${missed.length > 1 ? 's' : ''}</b><div class="small muted">${esc(missed.map(m => m.name).slice(0, 2).join(', '))}${missed.length > 2 ? '…' : ''}</div></div>
        <button class="btn sm" id="fixMissed">Reschedule</button></div>` : ''}

      ${plan && !planOver ? `<div class="card ink">
        <div class="row between"><span class="chip">${wk ? `${esc(wk.phase)} · Week ${wk.index} of ${plan.weeks.length}` : 'Plan'}</span>${today ? typeChip(today.type) : ''}</div>
        ${today ? `<a href="#/workout/${today.id}" style="display:block;margin-top:14px">
            <div class="muted small">Today${today.status === 'done' ? ' · completed ✓' : ''}</div>
            <h2 style="font-size:26px;margin:4px 0 10px;color:#fff">${esc(today.name)}</h2>
            <div class="row gap wrap small" style="color:#D7D9DF">${today.distanceKm ? `<span>${icon('flag', 15)} ${dist(today.distanceKm)}</span>` : ''}<span>${icon('clock', 15)} ${dur(today.durationMin)}</span>${today.pace ? `<span>${icon('gps', 15)} ${paceRange(today.pace)}</span>` : ''}</div>
          </a>`
        : `<div style="margin-top:14px"><div class="muted small">Today</div><h2 style="font-size:26px;margin:4px 0 6px;color:#fff">Rest day</h2><p class="muted" style="margin:0">Recovery is where the fitness happens. ${upcoming[0] ? `Next up: <b style="color:#fff">${esc(upcoming[0].name)}</b> ${esc(niceDate(upcoming[0].date).toLowerCase())}.` : ''}</p></div>`}
        <div class="weekstrip">${strip}</div>
      </div>` : ''}

      <button class="start-run" id="startRun"><span class="dot">${icon('play', 18)}</span>START RUN</button>

      <div class="grid2">
        <div class="card" style="margin:0;display:flex;align-items:center;gap:12px">
          ${ring(plannedKm ? weekKm / plannedKm : 0, { size: 84, stroke: 9, label: hit ? '✓' : `${Math.round(plannedKm ? weekKm / plannedKm * 100 : 0)}%` })}
          <div><div class="tiny">This week</div><b style="font-size:20px">${dist(weekKm)}</b><div class="small ${hit ? '' : 'muted'}" style="${hit ? 'color:var(--ok);font-weight:700' : ''}">${hit ? (weekKm - plannedKm >= 0.5 ? `Target hit · +${dist(weekKm - plannedKm)}` : 'Target hit') : `of ${dist(plannedKm, 0)}`}</div></div>
        </div>
        <div class="grid2" style="gap:10px">
          <div class="stat"><span>Sessions</span><b>${doneCount}/${weekW.length}</b></div>
          <div class="stat"><span>Streak</span><b>${streak}<small style="font-size:13px;font-weight:600"> wk</small></b></div>
          <div class="stat" style="grid-column:span 2"><span>Runs this week</span><b>${weekRuns.length}</b></div>
        </div>
      </div>

      ${raceDays != null && raceDays >= 0 ? `<a class="card lime" href="#/race" style="display:block;margin-top:14px">
        <div class="row between"><div><div class="tiny" style="color:#3D4A12">${esc(p.raceName || RACE_LABEL[plan.raceKey])}</div>
        <div class="countdown"><span class="big-num">${raceDays}</span><b>day${raceDays === 1 ? '' : 's'} to go</b></div></div>${icon('chev')}</div>
        <div class="row between small" style="margin-top:8px"><span>${esc(niceDate(plan.raceDate, { full: true, year: true }))}</span>${pred ? `<span>Predicted <b>${predictLabel(pred)}</b>${p.targetTime ? ` · goal <b>${predictLabel(p.targetTime)}</b>` : ''}</span>` : ''}</div></a>` : ''}

      ${upcoming.length ? `<div class="section-title"><h3>Up next</h3><a href="#/plan">Full plan</a></div>${upcoming.map(w => workoutRow(w)).join('')}` : ''}

      <a class="card row gap" href="#/coach" style="margin-top:14px">
        <span class="iconbtn" style="background:var(--accent);color:#fff;box-shadow:none">${icon('coach', 20)}</span>
        <div class="grow"><b>Ask your coach</b><div class="small muted">“What pace should I run today?”</div></div>${icon('chev')}</a>
    </div>`;
  },
  mount(root) {
    const s = store.get();
    root.querySelector('#startRun').onclick = () => {
      const w = todaysWorkout(s.plan);
      location.hash = w && w.status === 'planned' && w.type !== 'strength' ? `#/run/${w.id}` : '#/run';
    };
    const fm = root.querySelector('#fixMissed');
    if (fm) fm.onclick = () => {
      let moved = 0, skipped = 0;
      store.update(st => {
        for (const w of missedWorkouts(st.plan)) {
          const d = nextFreeDay(st.plan, w);
          if (d && w.type !== 'strength') { reschedule(st.plan, w.id, d); moved++; } else { w.status = 'skipped'; skipped++; }
        }
      });
      toast(moved ? `Moved ${moved} session${moved > 1 ? 's' : ''} into this week${skipped ? `, skipped ${skipped}` : ''}.` : 'No free days left this week — marked as skipped.', 'ok');
      rerender();
    };
  },
};

