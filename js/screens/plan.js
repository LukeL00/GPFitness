import { store, newId } from '../store.js';
import { rerender, go } from '../nav.js';
import { esc, icon, dist, dur, paceRange, workoutRow, niceDate, typeChip, toast, sheet, closeSheet, confirmSheet, zoneLabel, todayISO, $ } from '../ui.js';
import { barChart } from '../charts.js';
import { iso, addDays, parseISO, mondayOf, DAY_LONG, TYPE_META, reschedule, missedWorkouts, nextFreeDay, scaleWeek, zoneHr, generatePlan, weekTarget } from '../engine.js';
import { currentWeek } from '../stats.js';

let viewWeek = null;

export const planScreen = {
  tab: 'plan',
  render() {
    const s = store.get(), plan = s.plan;
    if (!plan) return `<div class="screen"><div class="topbar"><h2>Plan</h2></div><div class="card empty"><div class="em">🗓️</div><h3>No plan yet</h3><p class="muted">Tell us about your running and goal and we’ll build a plan for you.</p><a class="btn" href="#/onboarding">Build my plan</a></div></div>`;
    const cw = currentWeek(plan);
    if (viewWeek == null || viewWeek > plan.weeks.length) viewWeek = cw ? cw.index : (todayISO() < plan.start ? 1 : plan.weeks.length);
    const wk = plan.weeks[viewWeek - 1];
    const start = parseISO(wk.start), t = todayISO();
    const wws = plan.workouts.filter(w => w.date >= wk.start && w.date <= iso(addDays(start, 6)));
    const doneKm = s.runs.filter(r => r.date.slice(0, 10) >= wk.start && r.date.slice(0, 10) <= iso(addDays(start, 6))).reduce((a, r) => a + r.km, 0);
    const runKm = weekTarget(wk), hit = runKm > 0 && doneKm >= runKm - 0.05;
    const missed = missedWorkouts(plan);

    const days = [0, 1, 2, 3, 4, 5, 6].map(i => {
      const d = iso(addDays(start, i));
      const ws = wws.filter(w => w.date === d);
      return `<div style="margin-top:14px"><div class="tiny" style="margin:0 2px 8px;${d === t ? 'color:var(--accent)' : ''}">${DAY_LONG[i]} · ${parseISO(d).getDate()} ${parseISO(d).toLocaleDateString('en-GB', { month: 'short' })}${d === t ? ' · Today' : ''}</div>
        ${ws.length ? ws.map(w => workoutRow(w, { showDate: false })).join('') : `<div class="rest-row">${icon('clock', 16)} Rest day <button class="linkbtn" style="margin-left:auto" data-add="${d}">+ Add</button></div>`}</div>`;
    }).join('');

    const overview = barChart(plan.weeks.map(w => ({ label: String(w.index), value: weekTarget(w), tip: `Week ${w.index} · ${w.phase} · ${weekTarget(w)} km`, color: w.index === viewWeek ? 'var(--ink)' : w.phase === 'Taper' || w.phase === 'Race week' ? 'var(--lime-d)' : w.cutback ? '#AFC0FF' : 'var(--accent)' })), { height: 110, highlightLast: false });

    return `<div class="screen">
      <div class="topbar"><h2>Training plan</h2><a class="iconbtn" href="#/prefs" aria-label="Plan settings">${icon('gear', 20)}</a></div>
      <div class="card"><div class="row between"><b>${plan.weeks.length}-week plan</b><span class="small muted">Tap a week</span></div>
        <div id="ov" style="margin-top:10px">${overview}</div>
        <div class="row gap-s wrap small muted" style="margin-top:6px"><span class="chip" style="--c:var(--accent)"><i></i>Build</span><span class="chip" style="--c:#AFC0FF"><i></i>Cutback</span><span class="chip" style="--c:var(--lime-d)"><i></i>Taper</span></div></div>

      <div class="row between" style="margin:18px 0 4px">
        <button class="iconbtn" id="prevW" ${viewWeek <= 1 ? 'disabled style="opacity:.3"' : ''} aria-label="Previous week">${icon('back', 18)}</button>
        <div class="center"><div class="tiny">${esc(wk.phase)}${wk.cutback ? ' · Cutback' : ''}</div><h3>Week ${wk.index} · ${parseISO(wk.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</h3></div>
        <button class="iconbtn" id="nextW" ${viewWeek >= plan.weeks.length ? 'disabled style="opacity:.3"' : ''} aria-label="Next week">${icon('chev', 18)}</button>
      </div>
      <div class="card flat" style="margin-top:10px"><div class="row between small"><span>${dist(doneKm)} run</span>${hit ? `<span style="color:var(--ok);font-weight:700">✓ Target ${dist(runKm, 0)} hit${doneKm - runKm >= 0.5 ? ` · +${dist(doneKm - runKm)}` : ''}</span>` : `<span class="muted">target ${dist(runKm, 0)}</span>`}</div>
        <div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, doneKm / (runKm || 1) * 100)}%"></i></div></div>

      ${missed.length && cw && wk.index === cw.index ? `<button class="btn soft block sm" id="resched" style="margin-bottom:6px">Reschedule ${missed.length} missed session${missed.length > 1 ? 's' : ''}</button>` : ''}
      ${days}
      <div class="row gap" style="margin-top:16px">
        <button class="btn ghost grow sm" id="ease">Make this week easier</button>
        <button class="btn ghost grow sm" id="regen">Rebuild plan</button>
      </div>
      <button class="btn ghost block sm" id="addRace" style="margin-top:10px">+ Add a tune-up race</button>
    </div>`;
  },
  mount(root) {
    const s = store.get(); if (!s.plan) return;
    $('#prevW', root).onclick = () => { viewWeek--; rerender(); };
    $('#nextW', root).onclick = () => { viewWeek++; rerender(); };
    root.querySelectorAll('#ov .tap').forEach((g, i) => g.addEventListener('click', () => { viewWeek = i + 1; setTimeout(rerender, 350); }));
    const rs = $('#resched', root);
    if (rs) rs.onclick = () => {
      let moved = 0;
      store.update(st => { for (const w of missedWorkouts(st.plan)) { const d = nextFreeDay(st.plan, w); if (d && w.type !== 'strength') { reschedule(st.plan, w.id, d); moved++; } else w.status = 'skipped'; } });
      toast(moved ? `Moved ${moved} session${moved > 1 ? 's' : ''} into free days this week.` : 'No free days left — missed sessions skipped.', 'ok'); rerender();
    };
    $('#ease', root).onclick = async () => {
      const wk = s.plan.weeks[viewWeek - 1];
      if (await confirmSheet('Make this week easier?', 'All remaining runs this week will be cut by 20%. Great if you’re tired, ill or busy.', 'Reduce by 20%')) {
        store.update(st => scaleWeek(st.plan, wk.start, 0.8)); toast('Week eased by 20%.', 'ok'); rerender();
      }
    };
    $('#regen', root).onclick = async () => {
      if (await confirmSheet('Rebuild your plan?', 'Future sessions will be regenerated from your latest runs and fitness. Completed sessions are kept.', 'Rebuild')) {
        rebuildPlan(); toast('Plan rebuilt from your latest fitness.', 'ok'); rerender();
      }
    };
    root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => addSessionSheet(b.dataset.add));
    $('#addRace', root).onclick = () => sheet(`<h3>Add a tune-up race</h3><p class="small muted">A half marathon or shorter race before your goal race. Races of 15 km+ replace that week’s long run.</p>
      <label class="field"><span>Date</span><input class="input" type="date" id="trD" min="${todayISO()}" max="${s.plan.raceDate}"></label>
      <label class="field"><span>Distance</span><div class="seg" id="trK">${[[5, '5K'], [10, '10K'], [16.1, '10 mi'], [21.1, 'Half']].map(([k, l], i) => `<button data-k="${k}" class="${i === 3 ? 'on' : ''}">${l}</button>`).join('')}</div></label>
      <p class="err" id="trE"></p><button class="btn block" id="trGo">Add race</button>`, {
      onMount(el) {
        let km = 21.1;
        el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { km = +b.dataset.k; el.querySelectorAll('[data-k]').forEach(x => x.classList.toggle('on', x === b)); });
        el.querySelector('#trGo').onclick = () => { const d = el.querySelector('#trD').value; if (!d) return el.querySelector('#trE').textContent = 'Choose the race date.'; addTuneUpRace(d, km); closeSheet(); rerender(); };
      },
    });
  },
};

export function rebuildPlan() {
  store.update(st => {
    const t = todayISO();
    const kept = st.plan ? st.plan.workouts.filter(w => w.date < t || w.status !== 'planned') : [];
    const fresh = generatePlan(st.profile, st.runs);
    const old = new Map((st.plan?.weeks || []).map(w => [w.start, weekTarget(w)])), thisMon = iso(mondayOf(new Date()));
    for (const w of fresh.weeks) if (w.start <= thisMon && old.has(w.start)) w.plannedKm = old.get(w.start);
    const keepIds = new Set(kept.map(w => w.date + w.type));
    fresh.workouts = [...kept, ...fresh.workouts.filter(w => !keepIds.has(w.date + w.type))].sort((a, b) => a.date.localeCompare(b.date));
    st.plan = fresh;
  });
  viewWeek = null;
}

function addSessionSheet(date) {
  const types = ['easy', 'recovery', 'long', 'tempo', 'intervals', 'hills', 'race', 'strength'];
  sheet(`<h3>Add a session · ${esc(niceDate(date, { full: true }))}</h3>
    <div class="row wrap gap-s" style="margin:10px 0 14px">${types.map((t, i) => `<button class="fchip ${i === 0 ? 'on' : ''}" data-t="${t}">${t === 'race' ? 'Tune-up race' : TYPE_META[t].label}</button>`).join('')}</div>
    <label class="field" id="kmf"><span>Distance (km)</span><input class="input" id="addKm" type="number" inputmode="decimal" value="6" min="1" max="60" step="0.5"></label>
    <button class="btn block" id="addGo">Add to plan</button>
    <p class="small muted center">Or browse the <a class="linkbtn" href="#/explore" data-close>workout library</a></p>`, {
    onMount(el) {
      let type = 'easy';
      el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { type = b.dataset.t; el.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); el.querySelector('#kmf').style.display = type === 'strength' ? 'none' : ''; });
      el.querySelector('#addGo').onclick = () => {
        const km = +el.querySelector('#addKm').value;
        if (type !== 'strength' && !(km > 0 && km <= 80)) return toast('Enter a distance between 1 and 80 km.', 'err');
        if (type === 'race') { addTuneUpRace(date, km); closeSheet(); rerender(); return; }
        addWorkoutFromTemplate({ type, km, date });
        closeSheet(); toast('Session added.', 'ok'); rerender();
      };
    },
  });
}

import { buildWorkout, trainingPaces, goalPace, estimateVdot, raceKey } from '../engine.js';
export function addWorkoutFromTemplate({ type, km, date, override }) {
  store.update(st => {
    const p = st.profile, vdot = st.plan?.vdot || estimateVdot(p, st.runs);
    const P = trainingPaces(vdot);
    const w = buildWorkout({ type, km, date, week: null, phase: 'Custom', P, gp: goalPace(p, vdot), profile: p, rk: raceKey(p), progress: 0.5 });
    if (override) Object.assign(w, override);
    w.custom = true;
    if (!st.plan) st.plan = { id: newId(), weeks: [], workouts: [], start: date, raceDate: date, vdot, raceKey: null };
    const wk = st.plan.weeks.find(x => x.start <= date && iso(addDays(parseISO(x.start), 6)) >= date);
    w.week = wk ? wk.index : null; w.phase = wk ? wk.phase : 'Custom';
    st.plan.workouts.push(w); st.plan.workouts.sort((a, b) => a.date.localeCompare(b.date));
  });
}

// ---------- workout detail ----------
export const workoutScreen = {
  tab: 'plan',
  render({ id }) {
    const s = store.get(), w = s.plan?.workouts.find(x => x.id === id);
    if (!w) return `<div class="screen"><div class="topbar"><a class="iconbtn" href="#/plan">${icon('back')}</a></div><div class="card empty"><h3>Session not found</h3><p class="muted">It may have been removed when your plan was rebuilt.</p><a class="btn" href="#/plan">Back to plan</a></div></div>`;
    const m = TYPE_META[w.type], hr = zoneHr(s.profile, w.zone);
    const run = w.runId && s.runs.find(r => r.id === w.runId);
    const isRun = w.type !== 'strength';
    return `<div class="screen">
      <div class="topbar"><button class="iconbtn" onclick="history.back()" aria-label="Back">${icon('back')}</button><span class="grow"></span>
        <button class="iconbtn" id="more" aria-label="More options">•••</button></div>
      <div class="wd-hero" style="--c:${m.color}">
        <div class="row gap-s">${typeChip(w.type)}<span class="chip">${esc(niceDate(w.date))}</span>${w.status !== 'planned' ? `<span class="pill">${w.status === 'done' ? 'Completed' : 'Skipped'}</span>` : ''}</div>
        <h1>${esc(w.name)}</h1>
        <div class="wd-stats">
          <div><span>Distance</span><b>${w.distanceKm ? dist(w.distanceKm) : '—'}</b></div>
          <div><span>Duration</span><b>${dur(w.durationMin)}</b></div>
          <div><span>Pace</span><b style="font-size:${w.pace ? 15 : 18}px">${w.pace ? paceRange(w.pace) : 'Effort'}</b></div></div>
      </div>
      ${isRun ? `<div class="card row gap"><div class="grow"><div class="tiny">Target effort</div><b>${zoneLabel(w.zone)}</b></div>${hr ? `<div style="text-align:right"><div class="tiny">Heart rate</div><b>${hr[0]}–${hr[1]} bpm</b></div>` : `<a class="small linkbtn" href="#/profile/edit">Add age for HR zones</a>`}</div>` : ''}
      <div class="card">
        <div class="phase-step"><span class="n">1</span><div><b>Warm-up</b><p>${esc(w.warmup)}</p></div></div>
        <div class="phase-step"><span class="n" style="background:var(--lime)">2</span><div><b>Main set</b><p>${esc(w.main)}</p></div></div>
        <div class="phase-step"><span class="n">3</span><div><b>Cool-down</b><p>${esc(w.cooldown)}</p></div></div>
      </div>
      ${run ? `<a class="card row gap" href="#/activity/${run.id}"><span class="iconbtn" style="background:var(--lime);box-shadow:none">${icon('check', 18)}</span><div class="grow"><b>${dist(run.km, 2)} in ${fmtT(run.sec)}</b><div class="small muted">View run summary</div></div>${icon('chev')}</a>` : ''}
      ${w.status === 'planned' ? `
        ${isRun ? `<button class="start-run" id="go"><span class="dot">${icon('play', 18)}</span>START THIS RUN</button>` : ''}
        <div class="row gap">
          <button class="btn ghost grow sm" id="manual">${isRun ? 'Log manually' : 'Mark complete'}</button>
          <button class="btn ghost grow sm" id="move">Move</button>
          <button class="btn ghost grow sm" id="skip">Skip</button>
        </div>` : `<button class="btn ghost block" id="undo">${w.status === 'done' ? 'Mark as not done' : 'Restore session'}</button>`}
    </div>`;
  },
  mount(root, { id }) {
    const s = store.get(), w = s.plan?.workouts.find(x => x.id === id); if (!w) return;
    const go1 = $('#go', root); if (go1) go1.onclick = () => go(`#/run/${w.id}`);
    const man = $('#manual', root);
    if (man) man.onclick = () => {
      if (w.type === 'strength') { store.update(st => { st.plan.workouts.find(x => x.id === id).status = 'done'; }); toast('Nice work — session complete.', 'ok'); rerender(); }
      else go(`#/manual/${w.id}`);
    };
    const mv = $('#move', root); if (mv) mv.onclick = () => moveSheet(w);
    const sk = $('#skip', root);
    if (sk) sk.onclick = async () => { if (await confirmSheet('Skip this session?', 'It’ll be marked as skipped. Skipping the odd session is fine — consistency over weeks is what counts.', 'Skip')) { store.update(st => { st.plan.workouts.find(x => x.id === id).status = 'skipped'; }); rerender(); } };
    const un = $('#undo', root);
    if (un) un.onclick = () => { store.update(st => { const x = st.plan.workouts.find(y => y.id === id); x.status = 'planned'; }); rerender(); };
    $('#more', root).onclick = () => sheet(`<h3>${esc(w.name)}</h3>
      ${w.type !== 'strength' && w.type !== 'race' ? `<label class="field"><span>Distance (km)</span><input class="input" id="edKm" type="number" step="0.5" inputmode="decimal" value="${w.distanceKm}"></label><button class="btn block" id="edSave">Save distance</button><hr class="sep">` : ''}
      ${w.type !== 'strength' && w.type !== 'race' ? '<button class="btn ghost block" id="tyB">Change session type</button>' : ''}
      <button class="btn ghost block" id="mvB" style="margin-top:10px">Move to another day</button>
      <button class="btn block danger" id="delB" style="margin-top:10px">Delete session</button>`, {
      onMount(el) {
        const sv = el.querySelector('#edSave');
        if (sv) sv.onclick = () => {
          const km = +el.querySelector('#edKm').value;
          if (!(km > 0 && km <= 100)) return toast('Enter a distance between 0.5 and 100 km.', 'err');
          store.update(st => { const x = st.plan.workouts.find(y => y.id === id); const r = km / x.distanceKm; x.durationMin = Math.round(x.durationMin * r); x.main = x.main.replace(/\d+(?:\.\d+)? km/, `${km} km`); x.distanceKm = km; });
          closeSheet(); toast('Session updated.', 'ok'); rerender();
        };
        el.querySelector('#mvB').onclick = () => { closeSheet(); setTimeout(() => moveSheet(w), 260); };
        const ty = el.querySelector('#tyB');
        if (ty) ty.onclick = () => { closeSheet(); setTimeout(() => typeSheet(w.type, t => { changeSessionType(w.id, t); toast(`Changed to ${TYPE_META[t].label.toLowerCase()}.`, 'ok'); rerender(); }), 260); };
        el.querySelector('#delB').onclick = async () => {
          closeSheet();
          if (await confirmSheet('Delete this session?', 'This removes it from your plan.', 'Delete', true)) { store.update(st => { st.plan.workouts = st.plan.workouts.filter(x => x.id !== id); }); toast('Session deleted.'); go('#/plan'); }
        };
      },
    });
  },
};
const fmtT = sec => { const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = Math.round(sec % 60); return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`; };

function moveSheet(w) {
  const base = mondayOf(parseISO(w.date) < new Date() ? new Date() : parseISO(w.date));
  const opts = Array.from({ length: 14 }, (_, i) => iso(addDays(base, i))).filter(d => d >= todayISO());
  const plan = store.get().plan;
  sheet(`<h3>Move session</h3><p class="muted small">Pick a new day. Days that already have a run are marked.</p>
    <div style="max-height:50dvh;overflow:auto">${opts.map(d => { const busy = plan.workouts.filter(x => x.date === d && x.id !== w.id && x.type !== 'strength'); return `<button class="opt" data-d="${d}"><span class="grow"><b>${esc(niceDate(d, { full: true }))}</b>${busy.length ? `<small>${esc(busy.map(b => b.name).join(', '))}</small>` : '<small>Free</small>'}</span>${d === w.date ? '<span class="pill gray">Current</span>' : ''}</button>`; }).join('')}</div>
    <label class="field" style="margin-top:8px"><span>Or choose a date</span><input type="date" class="input" id="mvDate" min="${todayISO()}"></label>`, {
    onMount(el) {
      const doMove = d => {
        const busy = plan.workouts.some(x => x.date === d && x.id !== w.id && (x.type === 'long' || x.type === 'race'));
        store.update(st => reschedule(st.plan, w.id, d));
        closeSheet(); toast(`Moved to ${niceDate(d, { full: true })}${busy ? ' — heads up, that’s also a big session day' : ''}.`, busy ? '' : 'ok'); rerender();
      };
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => doMove(b.dataset.d));
      el.querySelector('#mvDate').onchange = e => e.target.value && doMove(e.target.value);
    },
  });
}

// A tune-up race (e.g. a half marathon) replaces that week's long run.
function addTuneUpRace(date, km) {
  const st = store.get(), vdot = st.plan?.vdot || estimateVdot(st.profile, st.runs);
  const t = predictTime(vdot, km * 1000), main = st.plan?.raceKey === 'marathon' && km >= 15
    ? `Race ${km} km as a hard but controlled effort — around ${fmtTime(t)} at your current fitness. Treat it as a long-run substitute and a fitness check; don’t empty the tank.`
    : `Race ${km} km — predicted ${fmtTime(t)} at your current fitness. Start controlled and finish strong.`;
  addWorkoutFromTemplate({ type: 'long', km, date, override: { type: 'race', name: km >= 21 && km <= 21.2 ? 'Half marathon (tune-up)' : `${km} km race (tune-up)`, pace: [t / km - 3, t / km + 3], zone: 4, distanceKm: km, durationMin: Math.round(t / 60), warmup: '10 min easy jog with a few strides; less if it’s a half or longer.', main, cooldown: 'Walk and jog 10 min, refuel and rehydrate. Easy running only for the next 2–3 days.' } });
  let removed = null;
  if (km >= 15) store.update(s => {
    const mon = iso(mondayOf(parseISO(date))), sun = iso(addDays(mondayOf(parseISO(date)), 6));
    const lr = s.plan.workouts.find(w => w.type === 'long' && w.status === 'planned' && w.date >= mon && w.date <= sun);
    if (lr) { removed = lr.name; s.plan.workouts = s.plan.workouts.filter(w => w !== lr); }
  });
  toast(removed ? 'Race added — it replaces that week’s long run.' : 'Race added.', 'ok');
}
import { predictTime, fmtTime } from '../engine.js';

// ---------- change a session's type ----------
export const RUN_TYPES = ['easy', 'recovery', 'long', 'tempo', 'intervals', 'hills', 'fartlek', 'racepace'];
export function typeSheet(current, onPick) {
  sheet(`<h3>What kind of session?</h3>${RUN_TYPES.map(t => `<button class="opt ${t === current ? 'on' : ''}" data-ty="${t}"><span class="wbar" style="background:${TYPE_META[t].color};width:5px;height:28px;border-radius:4px"></span><b class="grow">${TYPE_META[t].label}</b><span class="tick">${icon('check', 14)}</span></button>`).join('')}`, {
    onMount(el) { el.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { closeSheet(); if (b.dataset.ty !== current) onPick(b.dataset.ty); }); },
  });
}
// Rebuild a planned session as a different type, keeping its date, status, distance and any linked run.
export function changeSessionType(id, type, km) {
  store.update(st => {
    const i = st.plan?.workouts.findIndex(x => x.id === id); if (i == null || i < 0) return;
    const old = st.plan.workouts[i], p = st.profile, vdot = st.plan.vdot || estimateVdot(p, st.runs);
    const nw = buildWorkout({ type, km: km || old.distanceKm || 6, date: old.date, week: old.week, phase: old.phase, P: trainingPaces(vdot), gp: goalPace(p, vdot), profile: p, rk: raceKey(p), progress: 0.5 });
    if (km) { nw.distanceKm = km; }
    st.plan.workouts[i] = { ...nw, id: old.id, status: old.status, runId: old.runId, custom: old.custom };
    const run = old.runId && st.runs.find(r => r.id === old.runId);
    if (run) { if (run.name === old.name || run.name === TYPE_META[run.type]?.label) run.name = nw.name; run.type = type; }
  });
}
