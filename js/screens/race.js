import { store } from '../store.js';
import { rerender } from '../nav.js';
import { esc, icon, niceDate, workoutRow, U, $ } from '../ui.js';
import { fmtTime, fmtPace, parseTime, RACE_DIST, RACE_LABEL, predictTime, estimateVdot, parseISO, addDays, iso } from '../engine.js';
import { currentVdot, daysTo } from '../stats.js';

let strategy = 'even';
const calc = { dist: 'marathon', custom: 15, time: '', pace: '' };

const CHECKLIST = [
  ['logistics', 'Confirm start time, wave and how you’re getting there'],
  ['logistics', 'Collect race number / check bib and timing chip'],
  ['kit', 'Lay out race kit — nothing new on race day'],
  ['kit', 'Pin bib to the front of your top'],
  ['kit', 'Charge watch and phone; set race screen'],
  ['kit', 'Anti-chafe on feet, thighs and underarms'],
  ['fuel', 'Pack gels/fuel you’ve practised with'],
  ['fuel', 'Plan breakfast 2.5–3 h before the start'],
  ['fuel', 'Carb-load meal the night before'],
  ['body', 'Two easy shake-out runs only this week'],
  ['body', 'Aim for 8+ hours sleep two nights before'],
  ['body', 'Check the forecast and adjust layers'],
  ['plan', 'Write your target splits on your arm or set pace alerts'],
  ['plan', 'Agree a meeting point with supporters'],
];

export const race = {
  tab: 'explore',
  render() {
    const s = store.get(), p = s.profile, plan = s.plan;
    const rk = plan?.raceKey;
    const vdot = Math.max(currentVdot(s.runs, p)?.vdot || 0, plan?.vdot || estimateVdot(p, s.runs));
    const days = rk ? daysTo(plan.raceDate) : null;
    const pred = rk ? predictTime(vdot, RACE_DIST[rk]) : null;
    const goal = p.targetTime || pred;
    return `<div class="screen">
      <div class="topbar"><button class="iconbtn" onclick="history.back()">${icon('back')}</button><h2>Race prep</h2></div>
      ${rk ? `
      <div class="card ink"><div class="tiny" style="color:#A9ABB3">${esc(p.raceName || RACE_LABEL[rk])} · ${esc(niceDate(plan.raceDate, { full: true, year: true }))}</div>
        <div class="countdown" style="margin:10px 0 4px"><span class="big-num" style="font-size:64px;color:var(--lime)">${Math.max(0, days)}</span><b style="font-size:20px">day${days === 1 ? '' : 's'} to go</b></div>
        <div class="grid2" style="margin-top:14px"><div><div class="muted small">Predicted today</div><b style="font-size:22px">${fmtTime(pred)}</b></div><div><div class="muted small">Goal</div><b style="font-size:22px">${p.targetTime ? fmtTime(p.targetTime) : '—'}</b></div></div>
        ${p.targetTime ? `<p class="small muted" style="margin:10px 0 0">${pred <= p.targetTime ? '✅ Your current fitness supports your goal. Trust the taper.' : `Your goal is ${fmtTime(pred - p.targetTime)} faster than current fitness predicts. Keep stacking quality sessions — or start at predicted pace and push late.`}</p>` : ''}</div>

      <div class="section-title"><h3>Race-day pacing</h3></div>
      <div class="card"><div class="seg" id="strat">${[['even', 'Even pace'], ['neg', 'Negative split'], ['cons', 'Conservative']].map(([k, l]) => `<button data-s="${k}" class="${strategy === k ? 'on' : ''}">${l}</button>`).join('')}</div>
        <p class="small muted" style="margin:12px 0 6px">${{ even: 'Same pace from start to finish — the most efficient strategy for most runners.', neg: 'Start ~1.5% slower and finish ~1.5% faster. Ideal if you tend to go out too fast.', cons: 'First third 2–3% slower to bank energy, then settle to goal pace and push the final stretch.' }[strategy]}</p>
        ${pacingTable(rk, goal)}</div>

      ${taperView(plan)}

      <div class="section-title"><h3>Race-week checklist</h3><span class="small muted" id="ckc"></span></div>
      <div class="card">${CHECKLIST.map(([g, t], i) => `<label class="checkrow"><input type="checkbox" data-ck="${i}" ${s.raceChecklist[i] ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</div>

      <div class="section-title"><h3>Fuel & hydration</h3></div>
      ${fuelCard(rk, goal, p)}
      ` : `<div class="card empty"><div class="em">🏁</div><h3>No target race yet</h3><p class="muted">Add a race and date to get a countdown, pacing strategy, taper and race-week checklist.</p><a class="btn" href="#/prefs">Add a race</a></div>`}

      <div class="section-title"><h3>Goal pace calculator</h3></div>
      <div class="card" id="calc">
        <div class="seg" style="margin-bottom:14px">${['5k', '10k', 'half', 'marathon', 'custom'].map(k => `<button data-d="${k}" class="${calc.dist === k ? 'on' : ''}">${k === 'custom' ? 'Other' : k === 'half' ? 'Half' : k === 'marathon' ? 'Full' : RACE_LABEL[k]}</button>`).join('')}</div>
        ${calc.dist === 'custom' ? `<label class="field"><span>Distance (km)</span><input class="input" id="cDist" type="number" inputmode="decimal" value="${calc.custom}"></label>` : ''}
        <div class="grid2"><label class="field"><span>Finish time</span><input class="input time-in" autocomplete="off" autocorrect="off" spellcheck="false" inputmode="text" id="cTime" placeholder="h:mm:ss" value="${esc(calc.time)}"></label>
        <label class="field"><span>Pace per ${U()}</span><input class="input time-in" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" id="cPace" placeholder="m:ss" value="${esc(calc.pace)}"></label></div>
        <div id="cOut" class="note-box">Enter a finish time or a pace.</div>
      </div>
    </div>`;
  },
  mount(root) {
    root.querySelectorAll('[data-s]').forEach(b => b.onclick = () => { strategy = b.dataset.s; rerender(); });
    const ckUpd = () => { const n = Object.values(store.get().raceChecklist).filter(Boolean).length; const el = $('#ckc', root); if (el) el.textContent = `${n}/${CHECKLIST.length} done`; };
    root.querySelectorAll('[data-ck]').forEach(c => c.onchange = () => { store.update(s => { s.raceChecklist[c.dataset.ck] = c.checked; }); ckUpd(); });
    ckUpd();
    root.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { calc.dist = b.dataset.d; rerender(); });
    const km = () => calc.dist === 'custom' ? +calc.custom : RACE_DIST[calc.dist] / 1000;
    const out = $('#cOut', root), tI = $('#cTime', root), pI = $('#cPace', root), dI = $('#cDist', root);
    const unitKm = U() === 'mi' ? 1.609344 : 1;
    const show = from => {
      const d = km();
      if (!(d > 0)) return out.textContent = 'Enter a distance.';
      if (from === 'time') {
        const t = parseTime(calc.time); if (!t) return out.textContent = 'Enter a finish time like 3:45:00.';
        const pc = t / d * unitKm; calc.pace = fmtPace(t / d, U()); pI.value = calc.pace;
        out.innerHTML = `Pace <b>${fmtPace(t / d, U())}/${U()}</b> · ${(d / t * 3600 / unitKm).toFixed(2)} ${U()}/h<br><span class="small">Every 5 km: ${fmtTime(t / d * 5)} · Halfway: ${fmtTime(t / 2)}</span>`; void pc;
      } else {
        const ps = parseTime(calc.pace); if (!ps) return out.textContent = 'Enter a pace like 5:20.';
        const perKm = ps / unitKm, t = perKm * d; calc.time = fmtTime(t); tI.value = calc.time;
        out.innerHTML = `Finish time <b>${fmtTime(t)}</b> · ${(3600 / ps).toFixed(2)} ${U()}/h<br><span class="small">Every 5 km: ${fmtTime(perKm * 5)} · Halfway: ${fmtTime(t / 2)}</span>`;
      }
    };
    tI.oninput = () => { calc.time = tI.value; show('time'); };
    pI.oninput = () => { calc.pace = pI.value; show('pace'); };
    if (dI) dI.oninput = () => { calc.custom = dI.value; calc.time ? show('time') : calc.pace && show('pace'); };
    if (calc.time) show('time'); else if (calc.pace) show('pace');
  },
};

function pacingTable(rk, goal) {
  const D = RACE_DIST[rk] / 1000, step = D > 15 ? 5 : 1;
  const base = goal / D;
  const paceAt = k => {
    if (strategy === 'even') return base;
    if (strategy === 'neg') return k <= D / 2 ? base * 1.015 : base * 0.985;
    return k <= D / 3 ? base * 1.025 : k <= D * 0.85 ? base * 0.995 : base * 0.97;
  };
  // normalise so total equals goal
  let raw = 0; const segs = [];
  for (let k = 0; k < D; k += step) { const len = Math.min(step, D - k); const pc = paceAt(k + len / 2); segs.push([k + len, len, pc]); raw += len * pc; }
  const f = goal / raw; let cum = 0;
  return `<table class="t"><thead><tr><th>${U() === 'mi' ? 'Km' : 'Km'}</th><th>Pace</th><th>Split</th><th>Clock</th></tr></thead><tbody>${segs.map(([at, len, pc]) => { cum += len * pc * f; return `<tr><td>${+at.toFixed(1)}</td><td>${fmtPace(pc * f, U())}</td><td>${fmtTime(len * pc * f)}</td><td><b>${fmtTime(cum)}</b></td></tr>`; }).join('')}</tbody></table>`;
}

function taperView(plan) {
  const tw = plan.weeks.filter(w => w.phase === 'Taper' || w.phase === 'Race week');
  if (!tw.length) return '';
  return `<div class="section-title"><h3>Your taper</h3></div>
    <div class="card"><p class="small muted" style="margin-top:0">Volume drops while short race-pace efforts keep you sharp. You’ll arrive fresh, not unfit.</p>
    ${tw.map(w => { const ws = plan.workouts.filter(x => x.date >= w.start && x.date <= iso(addDays(parseISO(w.start), 6))); return `<div style="margin-top:12px"><div class="row between"><b>Week ${w.index} · ${w.phase}</b><span class="pill gray">~${w.targetKm} km</span></div><div style="margin-top:8px">${ws.map(x => workoutRow(x)).join('') || '<p class="muted small">No sessions</p>'}</div></div>`; }).join('')}</div>`;
}

function fuelCard(rk, goal, p) {
  const mins = goal / 60, kg = p.weightKg;
  const long = mins > 75;
  const gels = long ? Math.max(1, Math.ceil((mins - 40) / 35)) : 0;
  const carbs = mins > 150 ? '60–90 g' : mins > 75 ? '30–60 g' : '0–30 g';
  return `<div class="card">
    <div class="kv"><span>Night before</span><b>${long ? 'Carb-rich dinner, low fibre' : 'Normal balanced dinner'}</b></div>
    ${rk === 'marathon' || rk === 'half' ? `<div class="kv"><span>Carb-load (36–48 h)</span><b>${kg ? `${Math.round(kg * 8)}–${Math.round(kg * 10)} g/day` : '8–10 g per kg/day'}</b></div>` : ''}
    <div class="kv"><span>Breakfast</span><b>${kg ? `${Math.round(kg * 1.5)}–${Math.round(kg * 2.5)} g carbs` : '1.5–2.5 g carbs/kg'}, 2.5–3 h before</b></div>
    <div class="kv"><span>During the race</span><b>${carbs} carbs/hour</b></div>
    ${gels ? `<div class="kv"><span>Gels (~25 g each)</span><b>${gels} — first at 40 min, then every 30–40 min</b></div>` : ''}
    <div class="kv"><span>Fluids</span><b>${long ? '400–800 ml/h, to thirst' : 'Sip at water stations if hot'}</b></div>
    <div class="kv"><span>Electrolytes</span><b>${mins > 120 ? 'Add sodium (300–600 mg/h)' : 'Optional'}</b></div>
    <p class="small muted" style="margin:12px 0 0">Only use fuel you’ve practised with in training. Predicted race duration: ${fmtTime(goal)}.</p></div>`;
}
