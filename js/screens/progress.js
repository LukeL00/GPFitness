import { store } from '../store.js';
import { rerender } from '../nav.js';
import { esc, icon, dist, distNum, U, niceDate, $ } from '../ui.js';
import { barChart, lineChart, ring, heatmap } from '../charts.js';
import { fmtTime, fmtPace, parseISO, RACE_LABEL, TYPE_META } from '../engine.js';
import { weekTotals, monthTotals, personalBests, currentVdot, racePredictions, completion, paceDistribution, heatCells, consistency, totals, weekStreak, sortedRuns } from '../stats.js';

let range = 12;

export const progress = {
  tab: 'progress',
  render() {
    const s = store.get(), runs = s.runs;
    if (!runs.length) return `<div class="screen"><div class="topbar"><h2>Progress</h2></div>
      <div class="card empty"><div class="em">📊</div><h3>No runs yet</h3><p class="muted">Track or log your first run and your analytics will appear here.</p>
      <div class="row gap" style="justify-content:center"><a class="btn" href="#/run">Start a run</a><a class="btn ghost" href="#/manual">Log manually</a></div>
      <p class="small muted" style="margin-top:16px">Have Garmin history? <a class="linkbtn" href="#/devices">Import it</a></p></div></div>`;

    const wk = weekTotals(runs, range);
    const inRange = runs.filter(r => r.date.slice(0, 10) >= wk[0].start);
    const tt = totals(inRange);
    const months = monthTotals(runs, range <= 12 ? 6 : 12);
    let cum = 0;
    const cumPts = wk.map(w => { cum += w.km; return { label: parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: distNum(cum), tip: `Total to w/c ${parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${dist(cum, 0)}` }; });
    const pacePts = wk.filter(w => w.km > 0).map(w => ({ label: parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), value: w.sec / w.km, tip: `w/c ${parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${fmtPace(w.sec / w.km, U())}/${U()}` }));
    const pbs = personalBests(runs);
    const cv = currentVdot(runs, s.profile);
    const preds = cv ? racePredictions(cv.vdot) : [];
    const comp = completion(s.plan);
    const pdist = paceDistribution(inRange);
    const cons = consistency(runs, range);
    const plannedByWeek = s.plan ? Object.fromEntries(s.plan.weeks.map(w => [w.start, w.targetKm])) : {};

    return `<div class="screen">
      <div class="topbar"><h2>Progress</h2><a class="iconbtn" href="#/history" aria-label="Training history">${icon('clock', 20)}</a></div>
      <div class="seg" id="rng" style="margin-bottom:16px">${[[4, '4 wk'], [12, '12 wk'], [26, '6 mo'], [52, '1 yr']].map(([n, l]) => `<button data-n="${n}" class="${range === n ? 'on' : ''}">${l}</button>`).join('')}</div>

      <div class="grid3" style="margin-bottom:14px">
        <div class="stat"><span>Distance</span><b>${distNum(tt.km).toFixed(0)}</b><span>${U()}</span></div>
        <div class="stat"><span>Runs</span><b>${tt.count}</b><span>${(tt.count / range).toFixed(1)}/wk</span></div>
        <div class="stat"><span>Time</span><b>${Math.round(tt.sec / 3600)}</b><span>hours</span></div>
      </div>

      <div class="card"><div class="row between"><h3>Weekly distance</h3><span class="small muted">avg ${dist(tt.km / range, 1)}</span></div>
        <div style="margin-top:12px">${barChart(wk.map(w => ({ label: parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' }), value: distNum(w.km), tip: `w/c ${parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}: ${dist(w.km)} · ${w.count} run${w.count === 1 ? '' : 's'}${plannedByWeek[w.start] ? ` · plan ${dist(plannedByWeek[w.start], 0)}` : ''}` })), { height: 160 })}</div></div>

      <div class="card"><h3>Monthly distance</h3><div style="margin-top:12px">${barChart(months.map(m => ({ label: m.label, value: distNum(m.km), tip: `${m.label}: ${dist(m.km, 0)} · ${m.count} runs` })), { height: 130, color: '#AFC0FF' })}</div></div>

      <div class="card"><h3>Distance progression</h3><p class="small muted" style="margin:4px 0 8px">Cumulative ${U()} over the period</p>${lineChart(cumPts, { fmt: v => v.toFixed(0) })}</div>

      <div class="card"><h3>Average pace trend</h3><p class="small muted" style="margin:4px 0 8px">Weekly average across all runs · higher is faster</p>${lineChart(pacePts, { invert: true, fmt: v => fmtPace(v, U()), color: '#0FA37F' })}</div>

      <div class="grid2">
        <div class="card center" style="margin:0"><div class="tiny" style="margin-bottom:8px">Plan completion</div>${ring(comp.rate ?? 0, { size: 104, label: comp.rate == null ? '–' : Math.round(comp.rate * 100) + '%', sub: `${comp.done}/${comp.total} done` })}</div>
        <div class="card center" style="margin:0"><div class="tiny" style="margin-bottom:8px">Consistency</div>${ring(cons, { size: 104, label: Math.round(cons * 100) + '%', sub: 'weeks active' })}</div>
      </div>

      <div class="card" style="margin-top:14px"><div class="row between"><h3>Training calendar</h3><span class="pill">${weekStreak(runs)}-week streak</span></div><div style="margin-top:12px">${heatmap(heatCells(runs, Math.min(range, 16)))}</div></div>

      <div class="card"><h3>Running frequency</h3><div style="margin-top:12px">${barChart(wk.map(w => ({ label: parseISO(w.start).toLocaleDateString('en-GB', { day: 'numeric', month: 'numeric' }), value: w.count, tip: `${w.count} run${w.count === 1 ? '' : 's'}` })), { height: 110, color: 'var(--lime-d)' })}</div></div>

      <div class="card"><h3>Pace distribution</h3><p class="small muted" style="margin:4px 0 8px">Distance run in each pace band (per km)</p>${barChart(pdist.map(b => ({ label: fmtPace(b.sec), value: b.km, tip: `${fmtPace(b.sec)}–${fmtPace(b.sec + 15)}/km: ${b.km.toFixed(1)} km` })), { height: 130, highlightLast: false, color: '#8A4DFF' })}</div>

      <div class="section-title"><h3>Personal bests</h3></div>
      <div class="list">${pbs.map(p => p.best ? `<a class="li" href="#/activity/${p.best.run.id}"><span class="ic">🏆</span><span class="tx"><b>${p.label}</b><small>${esc(niceDate(p.best.run.date.slice(0, 10), { full: true, year: true }))}</small></span><b>${fmtTime(p.best.sec)}</b></a>` : `<div class="li"><span class="ic">·</span><span class="tx"><b>${p.label}</b><small>No effort yet</small></span><span class="muted">–</span></div>`).join('')}</div>

      <div class="card ink"><h3 style="color:#fff">Estimated race performance</h3>
        ${cv ? `<p class="muted small" style="margin:4px 0 10px">Based on ${esc(cv.src?.name || 'your best recent effort')}${cv.src?.date ? ` (${esc(niceDate(cv.src.date.slice(0, 10), { full: true }))})` : ''} · fitness score ${cv.vdot.toFixed(1)}</p>
        ${preds.map(p => `<div class="kv" style="border-color:rgba(255,255,255,.1)"><span>${RACE_LABEL[p.key]}</span><span><b>${fmtTime(p.sec)}</b> <span class="muted small">${fmtPace(p.pace, U())}/${U()}</span></span></div>`).join('')}`
        : '<p class="muted">Log a run of 3 km or more to see predictions.</p>'}</div>
    </div>`;
  },
  mount(root) {
    root.querySelectorAll('#rng [data-n]').forEach(b => b.onclick = () => { range = +b.dataset.n; rerender(); });
  },
};

export const historyScreen = {
  tab: 'profile',
  render() {
    const runs = sortedRuns(store.get().runs);
    const byMonth = new Map();
    for (const r of runs) { const k = r.date.slice(0, 7); if (!byMonth.has(k)) byMonth.set(k, []); byMonth.get(k).push(r); }
    return `<div class="screen"><div class="topbar"><button class="iconbtn" onclick="history.back()">${icon('back')}</button><h2>Training history</h2><a class="iconbtn" href="#/manual" aria-label="Log a run">${icon('plus', 20)}</a></div>
      ${!runs.length ? `<div class="card empty"><div class="em">🏃</div><h3>No runs logged</h3><p class="muted">Your completed runs will show up here.</p><a class="btn" href="#/manual">Log a run</a></div>` : ''}
      ${[...byMonth.entries()].map(([k, rs]) => `<div class="section-title"><h3>${parseISO(k + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}</h3><span class="small muted">${dist(rs.reduce((a, r) => a + r.km, 0), 0)} · ${rs.length} runs</span></div>
        ${rs.map(r => `<a class="wrow" href="#/activity/${r.id}"><span class="wbar" style="background:${(TYPE_META[r.type] || TYPE_META.easy).color}"></span><div class="wbody"><div class="wdate">${esc(niceDate(r.date.slice(0, 10)))}</div><div class="wname">${esc(r.name)}</div><div class="wmeta">${dist(r.km, 2)} · ${fmtTime(r.sec)} · ${fmtPace(r.sec / r.km, U())}/${U()}${r.hr ? ` · ${r.hr} bpm` : ''}</div></div>${icon('chev', 18)}</a>`).join('')}`).join('')}
    </div>`;
  },
};

