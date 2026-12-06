import { auth, store, newId } from '../store.js';
import { rerender, go } from '../nav.js';
import { esc, icon, dist, distNum, U, toast, confirmSheet, sheet, closeSheet, download, pickFile, niceDate, $, $$ } from '../ui.js';
import { fmtTime, parseTime, RACE_LABEL, RACE_DIST, DAY_NAMES, DAY_LONG, iso, addDays, parseISO, fmtPace } from '../engine.js';
import { totals, weekStreak, personalBests } from '../stats.js';
import { rebuildPlan } from './plan.js';

const GOAL_LABEL = { fitter: 'Get fitter', faster: 'Run faster', '5k': 'Complete a 5K', '10k': 'Complete a 10K', half: 'Complete a half marathon', marathon: 'Complete a marathon' };
const back = `<button class="iconbtn" onclick="history.back()" aria-label="Back">${icon('back')}</button>`;

export const profile = {
  tab: 'profile',
  render() {
    const s = store.get(), p = s.profile, u = auth.current(), t = totals(s.runs);
    const li = (href, ic, title, sub = '') => `<a class="li" href="${href}"><span class="ic">${icon(ic, 18)}</span><span class="tx"><b>${title}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>${icon('chev', 18)}</a>`;
    return `<div class="screen">
      <div class="row gap" style="margin:8px 0 20px"><div class="avatar">${esc((p.name || '?')[0].toUpperCase())}</div>
        <div class="grow"><h2>${esc(p.name)}</h2><div class="small muted">${esc(u?.email || '')}</div><div style="margin-top:6px"><span class="pill">${esc(GOAL_LABEL[p.goal] || 'No goal set')}</span></div></div>
        <a class="iconbtn" href="#/profile/edit" aria-label="Edit profile">${icon('edit', 18)}</a></div>
      <div class="grid3" style="margin-bottom:10px">
        <div class="stat"><span>Total</span><b>${distNum(t.km).toFixed(0)}</b><span>${U()}</span></div>
        <div class="stat"><span>Runs</span><b>${t.count}</b><span>logged</span></div>
        <div class="stat"><span>Time</span><b>${Math.round(t.sec / 3600)}</b><span>hours</span></div>
        <div class="stat"><span>Longest</span><b>${distNum(t.longest).toFixed(1)}</b><span>${U()}</span></div>
        <div class="stat"><span>Streak</span><b>${weekStreak(s.runs)}</b><span>weeks</span></div>
        <div class="stat"><span>5K best</span><b style="font-size:20px">${(() => { const b = personalBests(s.runs).find(x => x.label === '5K')?.best; return b ? fmtTime(b.sec) : '–'; })()}</b><span>&nbsp;</span></div>
      </div>
      <div class="section-title"><h3>Training</h3></div>
      <div class="list">${li('#/prefs', 'plan', 'Training preferences', `${p.daysPerWeek || '–'} days/week · ${p.location || 'road'}${p.raceDate ? ' · race ' + niceDate(p.raceDate, { full: true }) : ''}`)}${li('#/history', 'clock', 'Training history', `${t.count} runs`)}${li('#/race', 'flag', 'Race prep')}</div>
      <div class="section-title"><h3>App</h3></div>
      <div class="list">
        ${li('#/devices', 'watch', 'Connected devices & imports', s.devices.garminImported ? 'Garmin history imported' : 'Phone GPS, Garmin, GPX')}
        ${li('#/notifications', 'bell', 'Notifications', s.settings.notifications ? `Daily reminder ${s.settings.reminderTime}` : 'Off')}
        ${li('#/coach-settings', 'coach', 'AI coach', s.settings.coachKey ? 'Claude connected' : 'Built-in coach')}
        <div class="li"><span class="ic">${icon('progress', 18)}</span><span class="tx"><b>Units</b></span><div class="seg" style="width:130px" id="units"><button data-u="km" class="${U() === 'km' ? 'on' : ''}">km</button><button data-u="mi" class="${U() === 'mi' ? 'on' : ''}">mi</button></div></div>
        ${li('#/subscription', 'spark', 'Subscription', 'Personal edition')}
      </div>
      <div class="section-title"><h3>Your data</h3></div>
      <div class="list">
        <button class="li" id="exp"><span class="ic">⬇️</span><span class="tx"><b>Export backup</b><small>Download all your data as a file</small></span></button>
        <button class="li" id="imp"><span class="ic">⬆️</span><span class="tx"><b>Restore from backup</b><small>Replace data on this device</small></span></button>
      </div>
      <div class="section-title"><h3>Account</h3></div>
      <div class="list">
        <button class="li" id="pw"><span class="ic">🔑</span><span class="tx"><b>Change password</b></span></button>
        <button class="li" id="out"><span class="ic">↩️</span><span class="tx"><b>Log out</b></span></button>
        <button class="li" id="delAcc"><span class="ic">🗑️</span><span class="tx"><b style="color:var(--danger)">Delete account</b><small>Removes your account and all data from this device</small></span></button>
      </div>
      <p class="small muted center">GPFitness · data stored on this device · <a class="linkbtn" href="./classic.html">Classic dashboard</a></p>
    </div>`;
  },
  mount(root) {
    $$('[data-u]', root).forEach(b => b.onclick = () => { store.update(s => { s.profile.units = b.dataset.u; }); rerender(); });
    $('#exp', root).onclick = () => { download(`gpfitness-backup-${iso(new Date())}.json`, store.exportJSON()); toast('Backup downloaded.', 'ok'); };
    $('#imp', root).onclick = async () => {
      const f = await pickFile('.json,application/json'); if (!f) return;
      if (!(await confirmSheet('Restore this backup?', 'Your current data on this device will be replaced by the backup.', 'Restore'))) return;
      try { store.importJSON(await f.text()); toast('Backup restored.', 'ok'); go('#/home'); } catch (e) { toast(e.message || 'Could not read that file.', 'err'); }
    };
    $('#out', root).onclick = async () => { if (await confirmSheet('Log out?', 'Your data stays saved on this device.', 'Log out')) { auth.logOut(); go('#/welcome'); } };
    $('#delAcc', root).onclick = async () => { if (await confirmSheet('Delete your account?', 'This permanently deletes your account, plan and every run on this device. Export a backup first if you want to keep anything.', 'Delete everything', true)) { auth.deleteAccount(); toast('Account deleted.'); go('#/welcome'); } };
    $('#pw', root).onclick = () => sheet(`<h3>Change password</h3><label class="field"><span>Current password</span><input class="input" type="password" id="op" autocomplete="current-password"></label><label class="field"><span>New password</span><input class="input" type="password" id="np" autocomplete="new-password"></label><p class="err" id="pe"></p><button class="btn block" id="pgo">Update password</button>`, {
      onMount(el) { el.querySelector('#pgo').onclick = async () => { try { await auth.changePassword(el.querySelector('#op').value, el.querySelector('#np').value); closeSheet(); toast('Password updated.', 'ok'); } catch (e) { el.querySelector('#pe').textContent = e.message; } }; },
    });
  },
};

export const editProfile = {
  tab: 'profile',
  render() {
    const p = store.get().profile;
    return `<div class="screen"><div class="topbar">${back}<h2>Edit profile</h2></div>
      <form id="pf" novalidate>
        <label class="field"><span>Name</span><input class="input" name="name" value="${esc(p.name)}"></label>
        <div class="grid2"><label class="field"><span>Age</span><input class="input" name="age" type="number" inputmode="numeric" value="${p.age || ''}"></label>
        <label class="field"><span>Gender</span><select class="input" name="gender">${['', 'Female', 'Male', 'Non-binary', 'Prefer not to say'].map(g => `<option ${p.gender === g ? 'selected' : ''} value="${g}">${g || '—'}</option>`).join('')}</select></label></div>
        <div class="grid2"><label class="field"><span>Weight (kg)</span><input class="input" name="weightKg" type="number" inputmode="decimal" value="${p.weightKg || ''}"></label>
        <label class="field"><span>Max heart rate</span><input class="input" name="maxHr" type="number" inputmode="numeric" placeholder="${p.age ? Math.round(208 - 0.7 * p.age) + ' (est.)' : 'optional'}" value="${p.maxHr || ''}"></label></div>
        <div class="tiny" style="margin:8px 0 10px">Best recent times</div>
        <div class="grid2">${['5k', '10k', 'half', 'marathon'].map(k => `<label class="field"><span>${RACE_LABEL[k]}</span><input class="input" name="t_${k}" placeholder="h:mm:ss" inputmode="numeric" value="${p.bestTimes?.[k] ? fmtTime(p.bestTimes[k]) : ''}"></label>`).join('')}</div>
        <p class="err" id="pe"></p><button class="btn block">Save</button></form></div>`;
  },
  mount(root) {
    const f = $('#pf', root);
    f.onsubmit = e => {
      e.preventDefault();
      const name = f.name.value.trim(); if (!name) return $('#pe', root).textContent = 'Name can’t be empty.';
      const age = +f.age.value || null; if (age && (age < 10 || age > 100)) return $('#pe', root).textContent = 'Enter a realistic age.';
      const mhr = +f.maxHr.value || null; if (mhr && (mhr < 120 || mhr > 230)) return $('#pe', root).textContent = 'Max heart rate should be between 120 and 230.';
      const bestTimes = {};
      for (const k of ['5k', '10k', 'half', 'marathon']) { const v = parseTime(f['t_' + k].value); if (v) { const pc = v / (RACE_DIST[k] / 1000); if (pc < 150 || pc > 720) return $('#pe', root).textContent = `Check your ${RACE_LABEL[k]} time format (h:mm:ss).`; bestTimes[k] = v; } }
      store.update(s => Object.assign(s.profile, { name, age, gender: f.gender.value, weightKg: +f.weightKg.value || null, maxHr: mhr, bestTimes }));
      toast('Profile saved.', 'ok'); history.back();
    };
  },
};

export const prefs = {
  tab: 'profile',
  render() {
    const p = store.get().profile;
    const goals = Object.entries(GOAL_LABEL);
    const needsRace = g => ['5k', '10k', 'half', 'marathon', 'faster'].includes(g);
    return `<div class="screen"><div class="topbar">${back}<h2>Training preferences</h2></div>
      <form id="tf" novalidate>
        <label class="field"><span>Goal</span><select class="input" name="goal">${goals.map(([k, l]) => `<option value="${k}" ${p.goal === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <div id="raceF" style="${needsRace(p.goal) ? '' : 'display:none'}">
          <label class="field" id="rdF" style="${p.goal === 'faster' ? '' : 'display:none'}"><span>Distance</span><select class="input" name="raceDistance">${['5k', '10k', 'half', 'marathon'].map(k => `<option value="${k}" ${p.raceDistance === k ? 'selected' : ''}>${RACE_LABEL[k]}</option>`).join('')}</select></label>
          <label class="field"><span>Race name</span><input class="input" name="raceName" value="${esc(p.raceName || '')}"></label>
          <div class="grid2"><label class="field"><span>Race date</span><input class="input" name="raceDate" type="date" min="${iso(addDays(new Date(), 7))}" value="${esc(p.raceDate || '')}"></label>
          <label class="field"><span>Target time</span><input class="input" name="targetTime" placeholder="h:mm:ss" value="${p.targetTime ? fmtTime(p.targetTime) : ''}"></label></div></div>
        <div class="grid2"><label class="field"><span>Ability</span><select class="input" name="ability">${[['new', 'Brand new'], ['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced'], ['elite', 'Highly competitive']].map(([k, l]) => `<option value="${k}" ${p.ability === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="field"><span>Current km/week</span><input class="input" name="weeklyKm" type="number" inputmode="numeric" value="${p.weeklyKm ?? ''}"></label></div>
        <label class="field"><span>Running days (${p.daysPerWeek})</span><div class="daypick" id="pd">${DAY_NAMES.map((d, i) => `<button type="button" data-d="${i}" class="${(p.preferredDays || []).includes(i) ? 'on' : ''}">${d.slice(0, 2)}</button>`).join('')}</div></label>
        <label class="field"><span>Long run day</span><select class="input" name="longRunDay">${DAY_LONG.map((d, i) => `<option value="${i}" ${+p.longRunDay === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
        <label class="field"><span>Training location</span><select class="input" name="location">${[['road', 'Road'], ['trail', 'Trail'], ['treadmill', 'Treadmill'], ['mixed', 'Mixed']].map(([k, l]) => `<option value="${k}" ${p.location === k ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="row between card flat" style="margin-bottom:14px"><span><b>Strength sessions</b></span><span class="switch"><input type="checkbox" name="strength" ${p.strength ? 'checked' : ''}><i></i></span></label>
        <label class="field"><span>Injuries & limitations</span><textarea class="input" name="injuries">${esc(p.injuries || '')}</textarea></label>
        <p class="err" id="te"></p>
        <button class="btn block">Save & rebuild plan</button>
        <p class="small muted center">Completed sessions are kept. Future sessions are regenerated.</p></form>
      <button class="btn ghost block" id="redo" style="margin-top:8px">Redo full onboarding</button></div>`;
  },
  mount(root) {
    const f = $('#tf', root);
    let days = [...(store.get().profile.preferredDays || [])];
    f.goal.onchange = () => { const g = f.goal.value; $('#raceF', root).style.display = ['5k', '10k', 'half', 'marathon', 'faster'].includes(g) ? '' : 'none'; $('#rdF', root).style.display = g === 'faster' ? '' : 'none'; };
    $$('[data-d]', root).forEach(b => b.onclick = () => { const d = +b.dataset.d; days = days.includes(d) ? days.filter(x => x !== d) : [...days, d]; b.classList.toggle('on'); b.closest('label').querySelector('span').textContent = `Running days (${days.length})`; });
    f.onsubmit = e => {
      e.preventDefault();
      const err = $('#te', root);
      if (days.length < 2) return err.textContent = 'Choose at least 2 running days.';
      const g = f.goal.value, race = ['5k', '10k', 'half', 'marathon', 'faster'].includes(g);
      if (race && f.raceDate.value && f.raceDate.value < iso(addDays(new Date(), 7))) return err.textContent = 'Race date must be at least a week away.';
      let lr = +f.longRunDay.value; if (!days.includes(lr)) lr = Math.max(...days);
      store.update(s => Object.assign(s.profile, {
        goal: g, raceDistance: g === 'faster' ? f.raceDistance.value : RACE_DIST[g] ? g : null,
        raceName: race ? f.raceName.value.trim() : '', raceDate: race ? f.raceDate.value : '', targetTime: race ? parseTime(f.targetTime.value) : 0,
        ability: f.ability.value, weeklyKm: f.weeklyKm.value === '' ? null : +f.weeklyKm.value, preferredDays: days.sort(), daysPerWeek: days.length, longRunDay: lr,
        location: f.location.value, strength: f.strength.checked, injuries: f.injuries.value.trim(), injuryNotes: f.injuries.value.trim(), limitations: [],
      }));
      rebuildPlan(); toast('Preferences saved — plan rebuilt.', 'ok'); go('#/plan');
    };
    $('#redo', root).onclick = () => go('#/onboarding');
  },
};

// ---------- devices & imports ----------
export const devices = {
  tab: 'profile',
  render() {
    const s = store.get();
    return `<div class="screen"><div class="topbar">${back}<h2>Devices & imports</h2></div>
      <div class="list">
        <div class="li"><span class="ic">${icon('gps', 18)}</span><span class="tx"><b>Phone GPS</b><small id="gpsSt">Checking…</small></span><button class="btn sm ghost" id="gpsT">Test</button></div>
        <div class="li"><span class="ic">${icon('watch', 18)}</span><span class="tx"><b>Garmin history (2026)</b><small>${s.devices.garminImported ? 'Imported ✓' : '37 runs from your Garmin export'}</small></span><button class="btn sm ${s.devices.garminImported ? 'ghost' : ''}" id="garmin" ${s.devices.garminImported ? 'disabled' : ''}>${s.devices.garminImported ? 'Done' : 'Import'}</button></div>
        <div class="li"><span class="ic">📍</span><span class="tx"><b>GPX file</b><small>From Garmin Connect, Coros, Suunto, Apple Watch exports</small></span><button class="btn sm ghost" id="gpx">Choose</button></div>
        <div class="li"><span class="ic">📄</span><span class="tx"><b>Garmin activities CSV</b><small>Garmin Connect → Activities → Export CSV</small></span><button class="btn sm ghost" id="csv">Choose</button></div>
      </div>
      <div class="note-box">Live sync with Garmin, Apple Health or Strava needs a native app or a server-side integration, which this web app doesn’t have. Import files here instead — they feed your analytics, predictions and coach.</div></div>`;
  },
  async mount(root) {
    const st = $('#gpsSt', root);
    try { const r = await navigator.permissions?.query({ name: 'geolocation' }); st.textContent = r ? { granted: 'Location allowed', prompt: 'Will ask when you start a run', denied: 'Location blocked — enable in browser settings' }[r.state] : 'Available'; } catch { st.textContent = 'geolocation' in navigator ? 'Available' : 'Not available'; }
    $('#gpsT', root).onclick = () => {
      st.textContent = 'Locating…';
      navigator.geolocation.getCurrentPosition(p => { st.textContent = `Working · accuracy ±${Math.round(p.coords.accuracy)} m`; toast('GPS is working.', 'ok'); }, e => { st.textContent = e.code === 1 ? 'Permission denied' : 'Couldn’t get a fix'; toast('GPS test failed.', 'err'); }, { enableHighAccuracy: true, timeout: 15000 });
    };
    const g = $('#garmin', root);
    if (g && !g.disabled) g.onclick = async () => {
      g.disabled = true; g.textContent = 'Importing…';
      try {
        const res = await fetch('./data/garmin-2026.json'); if (!res.ok) throw new Error();
        const rows = await res.json();
        const n = addImported(rows.map(r => ({ id: newId(), date: r.date + 'T08:00', source: 'import', type: r.km >= 18 ? 'long' : 'easy', name: r.name, km: r.km, sec: r.sec, hr: r.hr, splits: [], track: [] })));
        store.update(s => { s.devices.garminImported = true; });
        toast(`Imported ${n} runs.`, 'ok'); rerender();
      } catch { g.disabled = false; g.textContent = 'Import'; toast('Couldn’t load the Garmin file. Check your connection and try again.', 'err'); }
    };
    $('#gpx', root).onclick = async () => {
      const f = await pickFile('.gpx,application/gpx+xml'); if (!f) return;
      try { const run = parseGpx(await f.text(), f.name); addImported([run]); toast(`Imported ${run.km.toFixed(2)} km run.`, 'ok'); go(`#/activity/${run.id}`); }
      catch (e) { toast(e.message || 'That GPX file couldn’t be read.', 'err'); }
    };
    $('#csv', root).onclick = async () => {
      const f = await pickFile('.csv,text/csv'); if (!f) return;
      try { const rows = parseCsv(await f.text()); const n = addImported(rows); toast(n ? `Imported ${n} runs.` : 'No new running activities found.', n ? 'ok' : ''); }
      catch (e) { toast(e.message || 'That CSV couldn’t be read.', 'err'); }
    };
  },
};

function addImported(runs) {
  let n = 0;
  store.update(s => {
    const keys = new Set(s.runs.map(r => r.date.slice(0, 10) + Math.round(r.km * 10)));
    for (const r of runs) { const k = r.date.slice(0, 10) + Math.round(r.km * 10); if (!keys.has(k)) { s.runs.push(r); keys.add(k); n++; } }
  });
  return n;
}

const hav = (a, b) => { const R = 6371000, r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r; const x = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); };
function parseGpx(text, fname) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('That file isn’t valid GPX.');
  const pts = [...doc.getElementsByTagName('trkpt')].map(p => [+p.getAttribute('lat'), +p.getAttribute('lon'), Date.parse(p.getElementsByTagName('time')[0]?.textContent || '')]);
  if (pts.length < 2) throw new Error('No track points found in that GPX file.');
  if (pts.some(p => isNaN(p[2]))) throw new Error('This GPX has no timestamps, so pace can’t be calculated.');
  let d = 0, mark = 1, lastT = pts[0][2]; const splits = [];
  for (let i = 1; i < pts.length; i++) {
    d += hav(pts[i - 1], pts[i]);
    if (d >= mark * 1000) { splits.push(Math.round((pts[i][2] - lastT) / 1000)); lastT = pts[i][2]; mark++; }
  }
  const sec = Math.round((pts.at(-1)[2] - pts[0][2]) / 1000), km = d / 1000;
  if (km < 0.2 || sec <= 0) throw new Error('That track is too short to import.');
  const name = doc.getElementsByTagName('name')[0]?.textContent?.trim() || fname.replace(/\.gpx$/i, '');
  const start = new Date(pts[0][2]);
  const step = Math.max(1, Math.floor(pts.length / 600));
  return { id: newId(), date: `${iso(start)}T${start.toTimeString().slice(0, 5)}`, source: 'import', type: km >= 18 ? 'long' : 'easy', name, km: +km.toFixed(3), sec, splits, track: pts.filter((_, i) => i % step === 0).map(p => [+p[0].toFixed(6), +p[1].toFixed(6)]), calories: Math.round((store.get().profile.weightKg || 70) * km * 1.03) };
}

function parseCsv(text) {
  const lines = text.trim().split(/\r?\n/);
  const split = l => { const out = []; let cur = '', q = false; for (const c of l) { if (c === '"') q = !q; else if (c === ',' && !q) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out.map(x => x.trim()); };
  const head = split(lines[0]).map(h => h.toLowerCase());
  const col = (...names) => head.findIndex(h => names.some(n => h === n || h.startsWith(n)));
  const iType = col('activity type'), iDate = col('date'), iDist = col('distance'), iTime = col('time', 'elapsed time', 'moving time'), iHr = col('avg hr', 'average heart rate'), iTitle = col('title', 'activity name');
  if (iDate < 0 || iDist < 0 || iTime < 0) throw new Error('Couldn’t find Date, Distance and Time columns in that CSV.');
  const out = [];
  for (const l of lines.slice(1)) {
    const c = split(l);
    if (iType >= 0 && !/run/i.test(c[iType] || '')) continue;
    const km = parseFloat((c[iDist] || '').replace(/,/g, '')), sec = parseTime((c[iTime] || '').split('.')[0]);
    const date = (c[iDate] || '').replace(' ', 'T').slice(0, 16);
    if (!(km > 0.2) || !sec || !/^\d{4}-\d{2}-\d{2}/.test(date)) continue;
    out.push({ id: newId(), date, source: 'import', type: km >= 18 ? 'long' : 'easy', name: c[iTitle] || 'Run', km, sec, hr: parseInt(c[iHr]) || null, splits: [], track: [] });
  }
  return out;
}

// ---------- notifications ----------
export const notifications = {
  tab: 'profile',
  render() {
    const st = store.get().settings, perm = 'Notification' in window ? Notification.permission : 'unsupported';
    return `<div class="screen"><div class="topbar">${back}<h2>Notifications</h2></div>
      <div class="list">
        <label class="li"><span class="tx"><b>Workout reminders</b><small>A nudge about today’s session</small></span><span class="switch"><input type="checkbox" id="nOn" ${st.notifications ? 'checked' : ''} ${perm === 'unsupported' ? 'disabled' : ''}><i></i></span></label>
        <label class="li"><span class="tx"><b>Reminder time</b></span><input type="time" class="input" style="width:120px;padding:8px" id="nTime" value="${st.reminderTime}"></label>
      </div>
      <button class="btn ghost block" id="nTest" ${perm === 'unsupported' ? 'disabled' : ''}>Send a test notification</button>
      <p class="small muted" style="margin-top:14px">${perm === 'unsupported' ? 'This browser doesn’t support notifications. On iPhone, add GPFitness to your Home Screen first (iOS 16.4+), then open it from there.' : perm === 'denied' ? 'Notifications are blocked for this site — enable them in your browser or iOS settings.' : 'Reminders appear when you open GPFitness after your reminder time and today’s session isn’t done. Background push needs a server, which this app doesn’t use.'}</p></div>`;
  },
  mount(root) {
    $('#nOn', root).onchange = async e => {
      if (e.target.checked) {
        const r = await Notification.requestPermission();
        if (r !== 'granted') { e.target.checked = false; toast('Permission not granted.', 'err'); return; }
      }
      store.update(s => { s.settings.notifications = e.target.checked; }); toast(e.target.checked ? 'Reminders on.' : 'Reminders off.', 'ok');
    };
    $('#nTime', root).onchange = e => store.update(s => { s.settings.reminderTime = e.target.value; });
    $('#nTest', root).onclick = async () => {
      if (Notification.permission !== 'granted' && (await Notification.requestPermission()) !== 'granted') return toast('Permission not granted.', 'err');
      showNotification('GPFitness', 'Notifications are working. See you on the road! 🏃');
    };
  },
};
export async function showNotification(title, body) {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) await reg.showNotification(title, { body, icon: './icon-192.png', badge: './icon-192.png' });
    else new Notification(title, { body, icon: './icon-192.png' });
  } catch { toast(body); }
}

export const coachSettings = {
  tab: 'profile',
  render() {
    const st = store.get().settings;
    return `<div class="screen"><div class="topbar">${back}<h2>AI coach</h2></div>
      <div class="card"><p style="margin-top:0">The built-in coach answers common questions from your training data. For free-form answers, connect Claude with your own Anthropic API key — your plan, recent runs and paces are sent with each question.</p>
      <label class="field"><span>Anthropic API key</span><input class="input" id="k" type="password" placeholder="sk-ant-…" value="${esc(st.coachKey)}" autocomplete="off"></label>
      <label class="field"><span>Model</span><input class="input" id="m" value="${esc(st.coachModel)}"></label>
      <p class="err" id="ke"></p>
      <div class="row gap"><button class="btn grow" id="sv">Save</button>${st.coachKey ? '<button class="btn ghost grow" id="rm">Remove key</button>' : ''}</div></div>
      <p class="small muted">The key is stored only on this device and sent only to api.anthropic.com. Usage is billed to your Anthropic account. Get a key at console.anthropic.com.</p></div>`;
  },
  mount(root) {
    $('#sv', root).onclick = () => {
      const k = $('#k', root).value.trim();
      if (k && !k.startsWith('sk-')) return $('#ke', root).textContent = 'That doesn’t look like an Anthropic API key.';
      store.update(s => { s.settings.coachKey = k; s.settings.coachModel = $('#m', root).value.trim() || 'claude-sonnet-5-5'; });
      toast(k ? 'AI coach connected.' : 'Saved.', 'ok'); history.back();
    };
    const rm = $('#rm', root); if (rm) rm.onclick = () => { store.update(s => { s.settings.coachKey = ''; }); toast('Key removed.'); rerender(); };
  },
};

export const subscription = {
  tab: 'profile',
  render: () => `<div class="screen"><div class="topbar">${back}<h2>Subscription</h2></div>
    <div class="card ink"><span class="pill">Active</span><h2 style="color:#fff;margin:12px 0 6px">GPFitness Personal</h2><p class="muted" style="margin:0">Every feature is unlocked. No subscription, no ads, no payment details.</p></div>
    <div class="card">${['Personalised adaptive training plans', 'GPS run tracking with splits', 'Full analytics and race predictions', 'Workout library', 'Built-in coach + optional Claude AI coach', 'Race prep tools'].map(x => `<div class="kv"><span>${x}</span><b>✓</b></div>`).join('')}</div>
    <p class="small muted center">Your data never leaves this device unless you export it or use the AI coach.</p></div>`,
};
void distNum; void dist; void parseISO; void fmtPace;
