import { store, newId } from '../store.js';
import { swapIcon, roll, still } from '../motion.js';
import { rerender, go } from '../nav.js';
import { esc, icon, dist, distNum, pace, paceRange, U, dur, niceDate, toast, confirmSheet, todayISO, typeChip, sheet, closeSheet, $ } from '../ui.js';
import { routeSvg, lineChart, barChart } from '../charts.js';
import { fmtTime, fmtPace, parseTime, TYPE_META, iso, addDays } from '../engine.js';
import { personalBests, sortedRuns } from '../stats.js';
import { typeSheet, changeSessionType } from './plan.js';

const ACTIVE = 'gpf:active-run';
const hav = (a, b) => {
  const R = 6371000, r = Math.PI / 180;
  const dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};

// ---------- tracker state ----------
let T = null; // active session
function newSession(workoutId) {
  return { id: newId(), workoutId, state: 'ready', startedAt: null, acc: 0, resumedAt: null, dist: 0, track: [], last: null, splits: [], splitMark: 0, lastSplitT: 0, gps: 'searching', accuracy: null, recent: [], speak: true, error: null };
}
const unitM = () => U() === 'mi' ? 1609.344 : 1000;
const elapsed = () => T ? T.acc + (T.state === 'running' ? (Date.now() - T.resumedAt) / 1000 : 0) : 0;

let watchId = null, ticker = null, wakeLock = null;
async function keepAwake() {
  try { if ('wakeLock' in navigator && T?.state === 'running') wakeLock = await navigator.wakeLock.request('screen'); } catch { /* not supported */ }
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') keepAwake(); });

function startGps() {
  if (!('geolocation' in navigator)) { T.gps = 'unavailable'; T.error = 'GPS isn’t available on this device or browser.'; return; }
  watchId = navigator.geolocation.watchPosition(onPos, err => {
    T.gps = 'bad';
    T.error = err.code === 1 ? 'Location permission was denied. Allow location for this site in Settings → Safari → Location (or your browser settings), then try again.' : err.code === 3 ? 'Still searching for GPS — head outside with a clear view of the sky.' : 'GPS signal lost. Your run is still being timed.';
    paint();
  }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 });
}
function stopGps() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; }

function onPos(pos) {
  if (!T) return;
  const { latitude: lat, longitude: lon, accuracy } = pos.coords;
  T.accuracy = Math.round(accuracy); T.error = null;
  T.gps = accuracy <= 20 ? 'good' : accuracy <= 40 ? 'ok' : 'weak';
  const pt = [lat, lon, pos.timestamp];
  if (T.state !== 'running') { T.last = pt; paint(); return; }
  if (accuracy > 40) { paint(); return; }
  if (!T.last) { T.last = pt; T.track.push([lat, lon]); paint(); return; }
  const d = hav(T.last, pt), dt = (pt[2] - T.last[2]) / 1000;
  if (d < Math.max(3, accuracy * 0.25)) return; // jitter
  if (dt > 0 && d / dt > 10) { T.last = pt; return; } // implausible jump (>36 km/h)
  T.dist += d; T.last = pt;
  const tNow = elapsed();
  T.track.push([+lat.toFixed(6), +lon.toFixed(6)]);
  T.recent.push([tNow, T.dist]); while (T.recent.length > 2 && tNow - T.recent[0][0] > 30) T.recent.shift();
  while (T.dist >= (T.splitMark + 1) * unitM()) {
    T.splitMark++;
    const over = T.dist - T.splitMark * unitM();
    const tAt = tNow - (over / Math.max(d, 1)) * Math.max(dt, 0);
    T.splits.push(Math.round(tAt - T.lastSplitT)); T.lastSplitT = tAt;
    announce(`${T.splitMark} ${U() === 'mi' ? 'mile' : 'kilometre'}${T.splitMark > 1 ? 's' : ''}. Last split ${spoken(T.splits.at(-1))}.`);
  }
  snapshot(); paint();
}
const spoken = sec => `${Math.floor(sec / 60)} minutes ${Math.round(sec % 60)} seconds`;
function announce(text) {
  try { navigator.vibrate?.([120, 80, 120]); } catch { /* ignore */ }
  if (T?.speak && 'speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(text); u.rate = 1.05; speechSynthesis.speak(u); }
}
function snapshot() { try { localStorage.setItem(ACTIVE, JSON.stringify({ ...T, acc: elapsed(), state: 'paused', savedAt: Date.now() })); } catch { /* full */ } }
const livePace = () => {
  if (T.recent.length < 2) return null;
  const [t0, d0] = T.recent[0], [t1, d1] = T.recent.at(-1);
  return d1 - d0 > 15 ? (t1 - t0) / ((d1 - d0) / 1000) : null;
};

// ---------- tracker screen ----------
export const tracker = {
  full: true, tabs: false,
  render({ wid } = {}) {
    if (!T) {
      const saved = (() => { try { return JSON.parse(localStorage.getItem(ACTIVE)); } catch { return null; } })();
      if (saved && Date.now() - saved.savedAt < 6 * 3600e3) { T = saved; T.recovered = true; T.recent = []; }
      else T = newSession(wid || null);
    }
    return `<div class="tracker" id="trk"></div>`;
  },
  mount() {
    startGps(); paint();
    clearInterval(ticker); ticker = setInterval(paint, 1000);
  },
  unmount() { clearInterval(ticker); if (T && (T.state === 'ready')) { stopGps(); T = null; } },
};

function workoutOf(id) { return id ? store.get().plan?.workouts.find(w => w.id === id) : null; }

function paint() {
  const el = document.getElementById('trk'); if (!el || !T) return;
  const w = workoutOf(T.workoutId);
  const e = elapsed(), km = T.dist / 1000;
  const avg = km > 0.05 ? e / km : null, lp = livePace();
  const speed = lp ? 3600 / lp : avg ? 3600 / avg : 0;
  const kcal = Math.round((store.get().profile.weightKg || 70) * km * 1.03);
  const gpsTxt = { searching: 'Finding GPS…', good: `GPS strong · ±${T.accuracy} m`, ok: `GPS ok · ±${T.accuracy} m`, weak: `GPS weak · ±${T.accuracy} m`, bad: 'GPS problem', unavailable: 'No GPS' }[T.gps];
  let band = '';
  if (w?.pace && lp && T.state === 'running') {
    const [lo, hi] = w.pace, st = lp < lo - 5 ? ['fast', 'Ease off — too fast'] : lp > hi + 5 ? ['slow', 'Pick it up a little'] : ['ok', 'On target'];
    band = `<div class="target-band"><span>Target ${paceRange(w.pace)}</span><b class="${st[0]}">${st[1]}</b></div>`;
  } else if (w) band = `<div class="target-band"><span>${esc(w.name)}</span><b>${w.distanceKm ? dist(w.distanceKm) : ''}</b></div>`;

  if (T.state === 'ready') {
    el.innerHTML = `<div class="row between"><button class="iconbtn" style="background:rgba(255,255,255,.1);color:#fff" id="trBack">${icon('close')}</button><span class="gps-status ${T.gps === 'good' || T.gps === 'ok' ? 'good' : T.gps === 'bad' || T.gps === 'unavailable' ? 'bad' : ''}"><i></i>${gpsTxt}</span></div>
      <div style="margin:30px 0 10px">${w ? typeChip(w.type) : '<span class="chip">Free run</span>'}<h1 style="color:#fff;margin:12px 0 8px">${esc(w ? w.name : 'Ready to run?')}</h1>
      <p class="muted">${w ? esc(w.main) : 'Distance, pace and splits are tracked by GPS. Keep the app open with the screen on for the best accuracy.'}</p></div>
      ${T.error ? `<div class="warn-box" style="margin-bottom:12px">${esc(T.error)}</div>` : ''}
      ${w?.pace ? `<div class="target-band"><span>Target pace</span><b>${paceRange(w.pace)}</b></div>` : ''}
      <label class="row between" style="margin-top:14px;font-size:15px"><span>Voice split announcements</span><span class="switch"><input type="checkbox" id="spk" ${T.speak ? 'checked' : ''}><i></i></span></label>
      <div class="tr-ctrl" style="flex-direction:column;gap:14px">
        <button class="main" id="trStart" aria-label="Start">${icon('play', 34)}</button>
        <span class="muted small">${T.gps === 'searching' ? 'You can start now — distance begins when GPS locks on' : 'Tap to start'}</span>
        <a class="btn ghost sm" style="color:#fff;box-shadow:inset 0 0 0 1.5px rgba(255,255,255,.2)" href="#/manual${w ? '/' + w.id : ''}">No GPS? Log manually</a>
      </div>`;
    $('#trBack', el).onclick = () => { stopGps(); T = null; history.length > 1 ? history.back() : go('#/home'); };
    $('#spk', el).onchange = e => { T.speak = e.target.checked; };
    $('#trStart', el).onclick = countdown;
    return;
  }
  if (T.state === 'countdown') return;
  const lastSplit = T.splits.at(-1), was = el.dataset.state, wasKm = $('.tr-main .big-num', el)?.textContent;
  el.innerHTML = `<div class="row between"><span class="tiny" style="color:#A9ABB3">${T.state === 'paused' ? 'PAUSED' : w ? esc(w.name) : 'Free run'}</span><span class="gps-status ${T.gps === 'good' || T.gps === 'ok' ? 'good' : T.gps === 'bad' ? 'bad' : ''}"><i></i>${gpsTxt}</span></div>
    ${T.recovered ? '<div class="warn-box" style="margin-top:10px">We restored your unfinished run. Resume or finish it.</div>' : ''}
    <div class="tr-main"><div class="big-num">${distNum(km).toFixed(2)}</div><div class="muted">${U() === 'mi' ? 'miles' : 'kilometres'}</div></div>
    <div class="tr-grid">
      <div><span>Time</span><b>${fmtTime(e)}</b></div>
      <div><span>Live pace</span><b>${lp ? fmtPace(lp, U()) : '–:––'}</b></div>
      <div><span>Avg pace</span><b>${avg ? fmtPace(avg, U()) : '–:––'}</b></div>
      <div><span>Speed</span><b>${speed ? distNum(speed).toFixed(1) : '0.0'}<small style="font-size:13px"> ${U()}/h</small></b></div>
      <div><span>Calories</span><b>${kcal}</b></div>
      <div><span>Last split</span><b>${lastSplit ? fmtTime(lastSplit) : '–:––'}</b></div>
    </div>
    ${band}
    <div style="margin-top:12px">${routeSvg(T.track, { height: 170, live: true })}</div>
    <div class="tr-ctrl">
      ${T.state === 'running'
        ? `<button class="main" id="trPause" aria-label="Pause">${icon('pause', 32)}</button>`
        : `<button class="stop" id="trStop" aria-label="Finish">${icon('stop', 28)}</button><button class="main" id="trResume" aria-label="Resume">${icon('play', 32)}</button>`}
    </div>`;
  el.dataset.state = T.state;
  if (was !== T.state) { swapIcon($('.tr-ctrl .main', el), T.state === 'paused' ? -50 : 0); swapIcon($('#trStop', el), 50); }
  const kmEl = $('.tr-main .big-num', el); if (wasKm && wasKm !== kmEl.textContent) roll(kmEl, kmEl.textContent, wasKm);
  const p = $('#trPause', el); if (p) p.onclick = () => { T.acc = elapsed(); T.state = 'paused'; T.recovered = false; snapshot(); try { wakeLock?.release(); } catch { /* */ } paint(); };
  const r = $('#trResume', el); if (r) r.onclick = () => { T.resumedAt = Date.now(); T.state = 'running'; T.recovered = false; T.recent = []; T.last = null; if (watchId == null) startGps(); keepAwake(); paint(); };
  const s = $('#trStop', el); if (s) s.onclick = finish;
}

function countdown() {
  const el = document.getElementById('trk');
  T.state = 'countdown';
  let n = 3;
  const show = () => { el.innerHTML = `<div style="flex:1;display:grid;place-items:center"><div class="big-num" style="font-size:160px;color:var(--lime)">${n}</div></div>`; if (!still()) $('.big-num', el).animate([{ transform: 'scale(1.7)', opacity: 0, filter: 'blur(12px)' }, { transform: 'scale(.94)', opacity: 1, filter: 'blur(0)', offset: 0.3 }, { transform: 'none', offset: 0.4 }, { transform: 'none', offset: 0.85 }, { transform: 'scale(.7)', opacity: 0 }], { duration: 900, easing: 'ease-out' }); };
  show();
  // iOS only speaks after a user gesture: prime speech here.
  if (T.speak && 'speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance('Starting'));
  const iv = setInterval(() => {
    n--;
    if (n > 0) return show();
    clearInterval(iv);
    T.state = 'running'; T.startedAt = new Date().toISOString(); T.resumedAt = Date.now(); T.acc = 0; T.last = null;
    keepAwake(); snapshot(); paint();
  }, 900);
}

async function finish() {
  const km = T.dist / 1000, sec = Math.round(elapsed());
  if (km < 0.1) {
    if (await confirmSheet('Discard this run?', 'Less than 100 m was recorded, so there isn’t enough to save. If GPS failed, log the run manually instead.', 'Discard', true)) {
      cleanup(); go('#/home');
    }
    return;
  }
  if (!(await confirmSheet('Finish run?', `${dist(km, 2)} in ${fmtTime(sec)}. Save it to your training log?`, 'Save run'))) return;
  const w = workoutOf(T.workoutId);
  // pace series from splits plus partial final split
  const lastPartial = T.dist - T.splitMark * unitM();

  const run = {
    id: T.id, date: (T.startedAt || new Date().toISOString()).slice(0, 10) + 'T' + new Date(T.startedAt || Date.now()).toTimeString().slice(0, 5),
    source: 'gps', type: w ? (w.type === 'race' ? 'race' : w.type) : 'easy', name: w ? w.name : autoName(),
    km: +km.toFixed(3), sec, calories: Math.round((store.get().profile.weightKg || 70) * km * 1.03),
    splits: U() === 'mi' ? [] : T.splits, splitsMi: U() === 'mi' ? T.splits : [], partial: lastPartial > 50 ? { m: Math.round(lastPartial), sec: Math.round(sec - T.lastSplitT) } : null,
    track: downsample(T.track, 600), workoutId: w ? w.id : null, rpe: null, notes: '',
  };
  store.update(st => {
    st.runs.push(run);
    if (w) { const x = st.plan.workouts.find(y => y.id === w.id); x.status = 'done'; x.runId = run.id; }
    else autoLink(st, run);
  });
  cleanup();
  go(`#/activity/${run.id}?new=1`);
}
function cleanup() { stopGps(); clearInterval(ticker); try { wakeLock?.release(); } catch { /* */ } T = null; localStorage.removeItem(ACTIVE); }
function downsample(arr, max) { if (arr.length <= max) return arr; const step = arr.length / max; return Array.from({ length: max }, (_, i) => arr[Math.floor(i * step)]).concat([arr.at(-1)]); }
function autoName() { const h = new Date().getHours(); return `${h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'} run`; }
// A free run on a day with an unfinished planned run counts towards it if it's at least 60% of the distance.
function autoLink(st, run) {
  const d = run.date.slice(0, 10);
  const w = st.plan?.workouts.find(x => x.date === d && x.status === 'planned' && x.type !== 'strength' && run.km >= x.distanceKm * 0.6);
  if (w) { w.status = 'done'; w.runId = run.id; run.workoutId = w.id; run.type = w.type; run.name = w.name; }
}

// ---------- manual entry ----------
export const manual = {
  tab: 'plan',
  render({ wid } = {}) {
    const w = workoutOf(wid);
    const types = ['easy', 'recovery', 'long', 'tempo', 'intervals', 'hills', 'racepace', 'fartlek', 'race'];
    return `<div class="screen">
      <div class="topbar"><button class="iconbtn" onclick="history.back()">${icon('back')}</button><h2>Log a run</h2></div>
      ${w ? `<div class="card flat row gap">${typeChip(w.type)}<b class="grow">${esc(w.name)}</b></div>` : ''}
      <form id="mf" novalidate>
        <div class="grid2"><label class="field"><span>Date</span><input class="input" type="date" name="date" max="${todayISO()}" value="${w && w.date <= todayISO() ? w.date : todayISO()}"></label>
        <label class="field"><span>Start time</span><input class="input" type="time" name="time" value="${new Date().toTimeString().slice(0, 5)}"></label></div>
        <div class="grid2"><label class="field"><span>Distance (${U()})</span><input class="input" name="dist" type="number" inputmode="decimal" step="0.01" min="0" value="${w?.distanceKm ? +distNum(w.distanceKm).toFixed(2) : ''}" placeholder="e.g. 5"></label>
        <label class="field"><span>Duration</span><input class="input time-in" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" name="dur" placeholder="e.g. 52:30 or 1:45:00"></label></div>
        <label class="field"><span>Run type</span><select class="input" name="type">${types.map(t => `<option value="${t}" ${(w ? w.type : 'easy') === t ? 'selected' : ''}>${TYPE_META[t].label}</option>`).join('')}</select></label>
        <div class="grid2"><label class="field"><span>Avg heart rate (optional)</span><input class="input" name="hr" type="number" inputmode="numeric" min="60" max="230"></label>
        <label class="field"><span>Effort 1–10 (optional)</span><input class="input" name="rpe" type="number" inputmode="numeric" min="1" max="10"></label></div>
        <label class="field"><span>Name</span><input class="input" name="name" value="${esc(w ? w.name : 'Run')}"></label>
        <label class="field"><span>Notes</span><textarea class="input" name="notes" placeholder="How did it feel?"></textarea></label>
        <p class="err" id="merr"></p>
        <div id="mprev" class="small muted center" style="margin-bottom:10px"></div>
        <button class="btn block" type="submit">Save run</button>
      </form></div>`;
  },
  mount(root, { wid } = {}) {
    const f = $('#mf', root);
    const preview = () => {
      const d = +f.dist.value, s = parseTime(f.dur.value);
      $('#mprev', root).textContent = d > 0 && s > 0 ? `Average pace ${fmtPace(s / (U() === 'mi' ? d * 1.609344 : d), U())}/${U()}` : '';
    };
    f.dist.oninput = preview; f.dur.oninput = preview;
    f.onsubmit = e => {
      e.preventDefault();
      const d = +f.dist.value, sec = parseTime(f.dur.value), err = $('#merr', root);
      const km = U() === 'mi' ? d * 1.609344 : d;
      if (!(km > 0 && km <= 250)) return err.textContent = 'Enter a distance greater than 0.';
      if (!(sec > 0)) return err.textContent = 'Enter a duration like 32:15 or 1:05:00.';
      const p = sec / km;
      if (p < 140) return err.textContent = 'That pace is faster than the world record — check the distance and time.';
      if (p > 1200) return err.textContent = 'That’s slower than 20 min per km — check the distance and time.';
      if (!f.date.value || f.date.value > todayISO()) return err.textContent = 'Choose a date that isn’t in the future.';
      const run = {
        id: newId(), date: `${f.date.value}T${f.time.value || '12:00'}`, source: 'manual', type: f.type.value, name: f.name.value.trim() || 'Run',
        km: +km.toFixed(3), sec, hr: f.hr.value ? +f.hr.value : null, rpe: f.rpe.value ? Math.min(10, Math.max(1, +f.rpe.value)) : null,
        notes: f.notes.value.trim(), calories: Math.round((store.get().profile.weightKg || 70) * km * 1.03), workoutId: wid || null, splits: [], track: [],
      };
      store.update(st => {
        st.runs.push(run);
        if (wid) { const x = st.plan?.workouts.find(y => y.id === wid); if (x) { x.status = 'done'; x.runId = run.id; } }
        else autoLink(st, run);
      });
      toast('Run saved.', 'ok');
      go(`#/activity/${run.id}?new=1`);
    };
  },
};

// ---------- activity summary ----------
export const activity = {
  tab: 'progress',
  render({ id }) {
    const s = store.get(), r = s.runs.find(x => x.id === id);
    if (!r) return `<div class="screen"><div class="topbar"><a class="iconbtn" href="#/progress">${icon('back')}</a></div><div class="card empty"><h3>Run not found</h3><a class="btn" href="#/history">Training history</a></div></div>`;
    const w = r.workoutId && s.plan?.workouts.find(x => x.id === r.workoutId);
    const splits = r.splits?.length ? r.splits : [];
    const avgPace = r.sec / r.km;
    const isNew = location.hash.includes('new=1');
    const ins = insights(r, w, s);
    const series = splits.map((sp, i) => ({ label: `${i + 1}`, value: sp, tip: `Km ${i + 1}: ${fmtPace(sp)}/km` }));
    const fastest = splits.length ? Math.min(...splits) : null;
    return `<div class="screen">
      <div class="topbar"><button class="iconbtn" id="back" aria-label="Back">${icon('back')}</button><span class="grow"></span><button class="iconbtn" id="editRun" aria-label="Edit run">${icon('edit', 18)}</button><button class="iconbtn" id="del" aria-label="Delete run">${icon('trash', 18)}</button></div>
      ${isNew ? `<div class="card lime center"><div style="font-size:34px">🎉</div><h2>Run complete!</h2><p style="margin:6px 0 0">${w ? `${esc(w.name)} — ticked off your plan.` : 'Saved to your training log.'}</p></div>` : ''}
      <div class="tiny">${esc(niceDate(r.date.slice(0, 10), { full: true, year: true }))}${r.date.length > 10 ? ' · ' + r.date.slice(11, 16) : ''} · ${r.source === 'gps' ? 'GPS' : r.source === 'import' ? 'Imported' : 'Manual'}</div>
      <h1 style="margin:6px 0 10px">${esc(r.name)}</h1>
      <div class="row gap" style="margin-bottom:16px">${typeChip(r.type)}<button class="linkbtn" id="chType">Change session type</button><button class="linkbtn" id="editRun2">Edit time &amp; distance</button></div>
      ${r.track?.length > 1 ? `<div class="card" style="padding:8px">${routeSvg(r.track)}</div>` : ''}
      <div class="grid3" style="margin-bottom:14px">
        <div class="stat"><span>Distance</span><b>${distNum(r.km).toFixed(2)}</b><span>${U()}</span></div>
        <div class="stat"><span>Time</span><b>${fmtTime(r.sec)}</b></div>
        <div class="stat"><span>Avg pace</span><b>${fmtPace(avgPace, U())}</b><span>/${U()}</span></div>
        <div class="stat"><span>Speed</span><b>${distNum(r.km / r.sec * 3600).toFixed(1)}</b><span>${U()}/h</span></div>
        <div class="stat"><span>Calories</span><b>${r.calories || Math.round(70 * r.km)}</b><span>est.</span></div>
        <div class="stat"><span>${r.hr ? 'Avg HR' : 'Effort'}</span><b>${r.hr || r.rpe || '–'}</b><span>${r.hr ? 'bpm' : r.rpe ? '/10' : ''}</span></div>
      </div>
      <div class="card"><h3>Insights</h3>${ins.map(i => `<div class="row gap" style="align-items:flex-start;margin-top:12px"><span style="font-size:18px">${i[0]}</span><p style="margin:0">${i[1]}</p></div>`).join('')}</div>
      ${splits.length >= 2 ? `<div class="card"><h3>Pace per km</h3><div style="margin-top:10px">${lineChart(series, { invert: true, fmt: v => fmtPace(v), height: 150 })}</div></div>` : ''}
      ${splits.length ? `<div class="card"><h3>Splits</h3><table class="t" style="margin-top:6px"><thead><tr><th>Km</th><th>Pace</th><th style="width:45%"></th></tr></thead><tbody>
        ${splits.map((sp, i) => `<tr><td>${i + 1}</td><td><b>${fmtPace(sp)}</b>${sp === fastest ? ' ⚡' : ''}</td><td><span class="splitbar" style="width:${Math.max(15, Math.min(100, fastest / sp * 100))}%;background:${sp === fastest ? 'var(--lime-d)' : 'var(--accent)'}"></span></td></tr>`).join('')}
        ${r.partial ? `<tr><td class="muted">${(r.partial.m / 1000).toFixed(2)}</td><td class="muted">${fmtPace(r.partial.sec / (r.partial.m / 1000))}</td><td></td></tr>` : ''}</tbody></table></div>`
        : r.source === 'gps' && r.splitsMi?.length ? `<div class="card"><h3>Mile splits</h3>${r.splitsMi.map((sp, i) => `<div class="kv"><span>Mile ${i + 1}</span><b>${fmtTime(sp)}</b></div>`).join('')}</div>` : ''}
      <div class="card"><h3>How did it feel?</h3>
        <label class="field" style="margin-top:10px"><span>Effort (1 = very easy, 10 = max)</span><div class="row gap-s wrap" id="rpe">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(n => `<button class="fchip ${r.rpe === n ? 'on' : ''}" data-r="${n}" style="padding:9px 12px">${n}</button>`).join('')}</div></label>
        <label class="field"><span>Notes</span><textarea class="input" id="notes" placeholder="Legs felt…">${esc(r.notes || '')}</textarea></label>
        <button class="btn sm" id="saveN">Save</button></div>
      ${w ? `<a class="card row gap" href="#/workout/${w.id}">${typeChip(w.type)}<b class="grow">Planned: ${esc(w.name)}</b>${icon('chev')}</a>` : ''}
    </div>`;
  },
  mount(root, { id }) {
    $('#back', root).onclick = () => location.hash.includes('new=1') ? go('#/home') : history.back();
    $('#chType', root).onclick = () => {
      const r = store.get().runs.find(x => x.id === id);
      typeSheet(r.type, t => {
        const linked = r.workoutId && store.get().plan?.workouts.find(w => w.id === r.workoutId);
        if (linked) changeSessionType(linked.id, t, +r.km.toFixed(1));
        else store.update(st => { const x = st.runs.find(y => y.id === id); if (x.name === TYPE_META[x.type]?.label) x.name = TYPE_META[t].label; x.type = t; });
        toast(`Changed to ${TYPE_META[t].label.toLowerCase()}.`, 'ok'); rerender();
      });
    };
    let rpe = store.get().runs.find(x => x.id === id)?.rpe;
    root.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { rpe = +b.dataset.r; root.querySelectorAll('[data-r]').forEach(x => x.classList.toggle('on', x === b)); });
    const sv = $('#saveN', root);
    if (sv) sv.onclick = () => { store.update(st => { const r = st.runs.find(x => x.id === id); r.rpe = rpe || null; r.notes = $('#notes', root).value.trim(); }); toast('Saved.', 'ok'); };
    const openEdit = () => editRunSheet(id);
    $('#editRun', root).onclick = openEdit; $('#editRun2', root).onclick = openEdit;
    $('#del', root).onclick = async () => {
      if (await confirmSheet('Delete this run?', 'It will be removed from your history and analytics. This can’t be undone.', 'Delete', true)) {
        store.update(st => { st.runs = st.runs.filter(x => x.id !== id); st.plan?.workouts.forEach(w => { if (w.runId === id) { w.status = 'planned'; delete w.runId; } }); });
        toast('Run deleted.'); go('#/history');
      }
    };
  },
};

function insights(r, w, s) {
  const out = [], sp = r.splits || [], avg = r.sec / r.km;
  if (sp.length >= 4) {
    const h = Math.floor(sp.length / 2), a = sp.slice(0, h).reduce((x, y) => x + y, 0) / h, b = sp.slice(h).reduce((x, y) => x + y, 0) / (sp.length - h);
    if (b < a - 3) out.push(['📈', `<b>Negative split</b> — your second half was ${Math.round(a - b)} s/km faster than the first. That’s textbook pacing.`]);
    else if (b > a + 8) out.push(['📉', `You slowed by ${Math.round(b - a)} s/km in the second half. Try starting a touch more conservatively next time.`]);
    else out.push(['⚖️', '<b>Even pacing</b> — your splits stayed consistent throughout.']);
    const f = sp.indexOf(Math.min(...sp)); out.push(['⚡', `Fastest km was km ${f + 1} at ${fmtPace(sp[f])}/km.`]);
  }
  if (w?.pace) {
    const [lo, hi] = w.pace;
    if (w.type === 'easy' || w.type === 'recovery' || w.type === 'long') {
      if (avg < lo - 10) out.push(['🧘', `You ran ${fmtPace(avg)}/km — faster than your ${TYPE_META[w.type].label.toLowerCase()} target (${paceRange(w.pace)}). Easy runs build your aerobic engine best when they stay easy.`]);
      else out.push(['✅', `Right in the zone — average ${fmtPace(avg)}/km against a ${paceRange(w.pace)} target.`]);
    } else if (w.type === 'race') out.push(['🏁', `Race pace target was ${paceRange(w.pace)}; you averaged ${fmtPace(avg)}/km.`]);
    else out.push(['🎯', `Session target was ${paceRange(w.pace)} for the work efforts; overall average incl. warm-up was ${fmtPace(avg)}/km.`]);
    if (w.distanceKm && r.km < w.distanceKm * 0.85) out.push(['📏', `You covered ${Math.round(r.km / w.distanceKm * 100)}% of the planned ${dist(w.distanceKm)}. No stress — just don’t try to make it up later in the week.`]);
  }
  const pbs = personalBests(s.runs).filter(p => p.best?.run.id === r.id);
  for (const p of pbs) out.push(['🏆', `<b>New best ${p.label}</b>: ${fmtTime(p.best.sec)}.`]);
  const recent = sortedRuns(s.runs).filter(x => x.id !== r.id && x.type === r.type).slice(0, 8);
  if (recent.length >= 3) {
    const ra = recent.reduce((a, x) => a + x.sec / x.km, 0) / recent.length;
    if (Math.abs(ra - avg) > 5) out.push([avg < ra ? '🚀' : '🐢', `That’s ${Math.round(Math.abs(ra - avg))} s/km ${avg < ra ? 'faster' : 'slower'} than your recent ${TYPE_META[r.type]?.label.toLowerCase() || 'run'} average of ${fmtPace(ra)}/km.`]);
  }
  if (!out.length) out.push(['👏', `Solid work — ${dist(r.km)} at ${fmtPace(avg)}/km. Every run counts towards your fitness.`]);
  return out;
}

// Edit a completed run's distance, time, date and heart rate.
function editRunSheet(id) {
  const r = store.get().runs.find(x => x.id === id); if (!r) return;
  sheet(`<h3>Edit run</h3><form id="ef" novalidate>
    <label class="field"><span>Name</span><input class="input" name="name" value="${esc(r.name)}"></label>
    <div class="grid2"><label class="field"><span>Distance (${U()})</span><input class="input" name="dist" type="number" inputmode="decimal" step="0.01" value="${+distNum(r.km).toFixed(2)}"></label>
    <label class="field"><span>Time</span><input class="input time-in" name="dur" inputmode="text" autocomplete="off" autocorrect="off" spellcheck="false" value="${fmtTime(r.sec)}"></label></div>
    <div class="grid2"><label class="field"><span>Date</span><input class="input" type="date" name="date" max="${todayISO()}" value="${r.date.slice(0, 10)}"></label>
    <label class="field"><span>Avg heart rate</span><input class="input" name="hr" type="number" inputmode="numeric" value="${r.hr || ''}"></label></div>
    <p class="small muted center" id="epace"></p><p class="err" id="eerr"></p>
    <button class="btn block" type="submit">Save changes</button></form>`, {
    onMount(el) {
      const f = el.querySelector('#ef'), prev = () => { const d = +f.dist.value, s = parseTime(f.dur.value), km = U() === 'mi' ? d * 1.609344 : d; el.querySelector('#epace').textContent = km > 0 && s > 0 ? `Average pace ${fmtPace(s / km, U())}/${U()}` : ''; };
      f.dist.oninput = prev; f.dur.oninput = prev; prev();
      f.onsubmit = e => {
        e.preventDefault();
        const err = el.querySelector('#eerr'), d = +f.dist.value, sec = parseTime(f.dur.value), km = U() === 'mi' ? d * 1.609344 : d;
        if (!(km > 0 && km <= 250)) return err.textContent = 'Enter a distance greater than 0.';
        if (!(sec > 0)) return err.textContent = 'Enter a time like 46:30 or 1:45:00.';
        const p = sec / km;
        if (p < 140 || p > 1200) return err.textContent = 'That pace doesn’t look right — check the distance and time.';
        if (!f.date.value || f.date.value > todayISO()) return err.textContent = 'Choose a date that isn’t in the future.';
        store.update(st => {
          const x = st.runs.find(y => y.id === id);
          const kmChanged = Math.abs(x.km - km) > 0.005;
          x.name = f.name.value.trim() || x.name; x.km = +km.toFixed(3); x.sec = sec; x.hr = f.hr.value ? +f.hr.value : null;
          x.date = f.date.value + (x.date.length > 10 ? x.date.slice(10) : '');
          x.calories = Math.round((st.profile.weightKg || 70) * km * 1.03);
          if (kmChanged) { x.splits = []; x.partial = null; } // old GPS splits no longer match
        });
        closeSheet(); toast('Run updated.', 'ok'); rerender();
      };
    },
  });
}
