import { store } from '../store.js';
import { genie } from '../motion.js';
import { rerender, go } from '../nav.js';
import { esc, icon, dist, dur, paceRange, typeChip, sheet, closeSheet, toast, todayISO, niceDate, $ } from '../ui.js';
import { LIBRARY, GOALS, LEVELS } from '../library.js';
import { trainingPaces, estimateVdot, TYPE_META, iso, addDays } from '../engine.js';
import { addWorkoutFromTemplate } from './plan.js';

const F = { type: 'all', dist: 'any', level: 0, dur: 'any', goal: 'any' };
const TYPES = [['all', 'All'], ['easy', 'Easy'], ['intervals', 'Intervals'], ['tempo', 'Tempo'], ['long', 'Long'], ['hills', 'Hills'], ['treadmill', 'Treadmill'], ['recovery', 'Recovery'], ['strength', 'Strength']];

function filtered() {
  return LIBRARY.filter(w =>
    (F.type === 'all' || (F.type === 'treadmill' ? w.treadmill : F.type === 'intervals' ? ['intervals', 'fartlek'].includes(w.type) : F.type === 'tempo' ? ['tempo', 'racepace'].includes(w.type) : w.type === F.type)) &&
    (F.dist === 'any' || (F.dist === 's' ? w.km < 6 : F.dist === 'm' ? w.km >= 6 && w.km <= 10 : F.dist === 'l' ? w.km > 10 && w.km <= 20 : w.km > 20)) &&
    (!F.level || w.level === F.level) &&
    (F.dur === 'any' || (F.dur === 's' ? w.min < 30 : F.dur === 'm' ? w.min >= 30 && w.min <= 60 : w.min > 60)) &&
    (F.goal === 'any' || w.goal === F.goal));
}
const pacesFor = () => { const s = store.get(); return trainingPaces(s.plan?.vdot || estimateVdot(s.profile, s.runs)); };
const dots = n => `<span class="dots">${[1, 2, 3, 4, 5].map(i => `<i class="${i <= n ? 'on' : ''}"></i>`).join('')}</span>`;

export const explore = {
  tab: 'explore',
  render() {
    const list = filtered(), P = pacesFor();
    const nF = (F.dist !== 'any') + (!!F.level) + (F.dur !== 'any') + (F.goal !== 'any');
    return `<div class="screen">
      <div class="topbar"><h2>Explore</h2></div>
      <div class="grid2" style="margin-bottom:6px">
        <a class="card ink" href="#/coach" style="margin:0"><span style="color:var(--lime)">${icon('coach', 26)}</span><h3 style="color:#fff;margin-top:10px">AI coach</h3><p class="muted small" style="margin:4px 0 0">Ask anything about your training</p></a>
        <a class="card lime" href="#/race" style="margin:0">${icon('flag', 26)}<h3 style="margin-top:10px">Race prep</h3><p class="small" style="margin:4px 0 0">Pacing, taper, fuelling, checklist</p></a>
      </div>
      <div class="section-title"><h3>Workout library</h3><button class="linkbtn row gap-s" id="flt">${icon('filter', 16)} Filters${nF ? ` (${nF})` : ''}</button></div>
      <div class="chips" style="margin-bottom:14px">${TYPES.map(([k, l]) => `<button class="fchip ${F.type === k ? 'on' : ''}" data-ty="${k}">${l}</button>`).join('')}</div>
      ${list.length ? list.map(w => {
        const pr = w.paceKey ? P[w.paceKey] : null;
        return `<a class="lib-card" href="#/library/${w.id}"><span class="lvl">${dots(w.level)}</span>${typeChip(w.type)}
          <h3>${esc(w.name)}</h3><div class="small muted">${w.km ? dist(w.km, 0) + ' · ' : ''}${dur(w.min)}${pr ? ' · ' + paceRange(pr) : ''} · ${GOALS[w.goal]}${w.treadmill ? ' · Treadmill' : ''}</div></a>`;
      }).join('') : `<div class="card empty"><h3>No workouts match</h3><p class="muted">Try removing a filter.</p><button class="btn sm" id="clr">Clear filters</button></div>`}
    </div>`;
  },
  mount(root) {
    root.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { F.type = b.dataset.ty; rerender(); });
    const clr = $('#clr', root); if (clr) clr.onclick = () => { Object.assign(F, { type: 'all', dist: 'any', level: 0, dur: 'any', goal: 'any' }); rerender(); };
    $('#flt', root).onclick = () => {
      const grp = (key, opts) => `<div class="row wrap gap-s" style="margin-bottom:16px">${opts.map(([v, l]) => `<button class="fchip ${String(F[key]) === String(v) ? 'on' : ''}" data-k="${key}" data-v="${v}">${l}</button>`).join('')}</div>`;
      sheet(`<h3>Filter workouts</h3>
        <div class="tiny" style="margin:14px 0 8px">Distance</div>${grp('dist', [['any', 'Any'], ['s', '< 6 km'], ['m', '6–10 km'], ['l', '10–20 km'], ['xl', '20 km+']])}
        <div class="tiny" style="margin-bottom:8px">Duration</div>${grp('dur', [['any', 'Any'], ['s', '< 30 min'], ['m', '30–60 min'], ['l', '60 min+']])}
        <div class="tiny" style="margin-bottom:8px">Difficulty</div>${grp('level', [[0, 'Any'], ...LEVELS.map((l, i) => [i + 1, l])])}
        <div class="tiny" style="margin-bottom:8px">Objective</div>${grp('goal', [['any', 'Any'], ...Object.entries(GOALS)])}
        <button class="btn block" data-close id="apply">Show results</button>`, {
        onMount(el) {
          el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => {
            const k = b.dataset.k; F[k] = k === 'level' ? +b.dataset.v : b.dataset.v;
            el.querySelectorAll(`[data-k="${k}"]`).forEach(x => x.classList.toggle('on', x === b));
          });
          el.querySelector('#apply').addEventListener('click', () => { genie(el, $('#flt', root)); el.style.visibility = 'hidden'; setTimeout(rerender, 420); });
        },
      });
    };
  },
};

export const libraryDetail = {
  tab: 'explore',
  render({ id }) {
    const w = LIBRARY.find(x => x.id === id);
    if (!w) return `<div class="screen"><div class="topbar"><a class="iconbtn" href="#/explore">${icon('back')}</a></div><div class="card empty"><h3>Workout not found</h3></div></div>`;
    const pr = w.paceKey ? pacesFor()[w.paceKey] : null;
    return `<div class="screen">
      <div class="topbar"><button class="iconbtn" onclick="history.back()">${icon('back')}</button></div>
      <div class="wd-hero" style="--c:${TYPE_META[w.type].color}">${typeChip(w.type)}<h1>${esc(w.name)}</h1>
        <div class="wd-stats"><div><span>Distance</span><b>${w.km ? dist(w.km, 0) : '—'}</b></div><div><span>Duration</span><b>${dur(w.min)}</b></div><div><span>Level</span><b>${LEVELS[w.level - 1]}</b></div></div></div>
      ${pr ? `<div class="card row between"><div><div class="tiny">Your target pace</div><b>${paceRange(pr)}</b></div><span class="pill blue">${GOALS[w.goal]}</span></div>` : ''}
      <div class="card">
        <div class="phase-step"><span class="n">1</span><div><b>Warm-up</b><p>${esc(w.warmup)}</p></div></div>
        <div class="phase-step"><span class="n" style="background:var(--lime)">2</span><div><b>Main set</b><p>${esc(w.main)}</p></div></div>
        <div class="phase-step"><span class="n">3</span><div><b>Cool-down</b><p>${esc(w.cooldown)}</p></div></div></div>
      <button class="btn block" id="add">Add to my plan</button>
    </div>`;
  },
  mount(root, { id }) {
    const w = LIBRARY.find(x => x.id === id); if (!w) return;
    $('#add', root).onclick = () => {
      const days = Array.from({ length: 10 }, (_, i) => iso(addDays(new Date(), i)));
      const plan = store.get().plan;
      sheet(`<h3>Add “${esc(w.name)}”</h3><p class="small muted">Choose a day</p>${days.map(d => { const busy = plan?.workouts.filter(x => x.date === d) || []; return `<button class="opt" data-d="${d}"><span class="grow"><b>${esc(niceDate(d))}</b><small>${busy.length ? esc(busy.map(b => b.name).join(', ')) : 'Rest day'}</small></span></button>`; }).join('')}`, {
        onMount(el) {
          el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
            const P = pacesFor();
            addWorkoutFromTemplate({ type: w.type, km: w.km, date: b.dataset.d, override: { name: w.name, warmup: w.warmup, main: w.main, cooldown: w.cooldown, distanceKm: w.km, durationMin: w.min, pace: w.paceKey ? P[w.paceKey] : null } });
            closeSheet(); toast(`Added to ${niceDate(b.dataset.d).toLowerCase()}.`, 'ok'); go('#/plan');
          });
        },
      });
    };
  },
};
void todayISO;
