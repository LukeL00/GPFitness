import { auth, store } from '../store.js';
import { esc, icon, toast, $, $$ } from '../ui.js';
import { generatePlan, parseTime, fmtTime, RACE_LABEL, RACE_DIST, DAY_NAMES, DAY_LONG, predictTime, parseISO, daysBetween, iso, addDays } from '../engine.js';

// ---------- welcome / auth ----------
export const welcome = {
  full: true, tabs: false,
  render: () => `<div class="hero screen">
    <div class="brand"><img src="./icon-192.png" alt=""> GPFitness</div>
    <div>
      <p class="tiny" style="margin-bottom:12px">Your running coach</p>
      <h1>Train smarter.<br>Run <em>faster.</em></h1>
      <p class="muted" style="font-size:17px;margin:16px 0 0">Personalised plans for every distance, GPS run tracking, real analytics and a coach that knows your training.</p>
    </div>
    <div class="stack">
      <a class="btn block lime" href="#/signup">Create account</a>
      <a class="btn block ghost" href="#/login">I already have an account</a>
    </div></div>`,
};

function authForm(mode) {
  const signup = mode === 'signup';
  return {
    full: true, tabs: false,
    render: () => `<div class="screen">
      <div class="topbar"><a class="iconbtn" href="#/welcome" aria-label="Back">${icon('back')}</a></div>
      <h1>${signup ? 'Create your account' : 'Welcome back'}</h1>
      <p class="muted" style="margin:8px 0 24px">${signup ? 'Your plan, runs and progress are saved to this account on this device.' : 'Log in to pick up your training where you left off.'}</p>
      <form id="af" novalidate>
        ${signup ? '<label class="field"><span>Name</span><input class="input" name="name" autocomplete="given-name" required></label>' : ''}
        <label class="field"><span>Email</span><input class="input" name="email" type="email" autocomplete="email" inputmode="email" required></label>
        <label class="field"><span>Password</span><input class="input" name="password" type="password" autocomplete="${signup ? 'new-password' : 'current-password'}" minlength="6" required></label>
        <p class="err" id="aerr"></p>
        <button class="btn block" type="submit">${signup ? 'Continue' : 'Log in'}</button>
      </form>
      <p class="center small muted" style="margin-top:18px">${signup ? 'Already have an account? <a class="linkbtn" href="#/login">Log in</a>' : 'New here? <a class="linkbtn" href="#/signup">Create an account</a>'}</p>
    </div>`,
    mount(root) {
      const f = $('#af', root);
      f.onsubmit = async e => {
        e.preventDefault();
        const btn = f.querySelector('button'); btn.disabled = true; btn.textContent = signup ? 'Creating…' : 'Logging in…';
        try {
          const data = Object.fromEntries(new FormData(f));
          const u = signup ? await auth.signUp(data) : await auth.logIn(data);
          store.load(u.id);
          location.hash = store.get().profile.onboarded ? '#/home' : '#/onboarding';
        } catch (err) {
          $('#aerr', root).textContent = err.message; btn.disabled = false; btn.textContent = signup ? 'Continue' : 'Log in';
        }
      };
    },
  };
}
export const login = authForm('login');
export const signup = authForm('signup');

// ---------- onboarding ----------
let draft = null, step = 0;
const freshDraft = () => {
  const p = store.get().profile;
  return {
    name: p.name || '', age: p.age || '', gender: p.gender || '', ability: p.ability || '', experience: p.experience || '',
    weeklyKm: p.weeklyKm ?? 15, kmTouched: p.weeklyKm != null, longestRecentKm: p.longestRecentKm ?? '', bestTimes: { ...(p.bestTimes || {}) },
    goal: p.goal || '', raceName: p.raceName || '', raceDistance: p.raceDistance || '10k', raceDate: p.raceDate || '', targetTime: p.targetTime || 0,
    daysPerWeek: p.daysPerWeek || 4, preferredDays: p.preferredDays || [1, 3, 5, 6], longRunDay: p.longRunDay ?? 6,
    location: p.location || 'road', strength: p.strength ?? true, injuries: p.injuryNotes ?? '', limitations: p.limitations || [], weightKg: p.weightKg || '',
  };
};

const opt = (key, val, title, sub = '') =>
  `<button type="button" class="opt ${draft[key] === val ? 'on' : ''}" data-set="${key}" data-val="${esc(val)}"><span class="grow"><b>${esc(title)}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span><span class="tick">${icon('check', 14)}</span></button>`;

const needsRace = () => ['5k', '10k', 'half', 'marathon', 'faster'].includes(draft.goal);

const STEPS = [
  { id: 'about', title: 'Let’s get to know you', lead: 'Your coach uses this to set heart-rate zones and personalise advice. Age and gender are optional.',
    body: () => `<label class="field"><span>First name</span><input class="input" data-in="name" value="${esc(draft.name)}" autocomplete="given-name"></label>
      <div class="grid2"><label class="field"><span>Age (optional)</span><input class="input" data-in="age" type="number" inputmode="numeric" min="10" max="99" value="${esc(draft.age)}"></label>
      <label class="field"><span>Gender (optional)</span><select class="input" data-in="gender">${['', 'Female', 'Male', 'Non-binary', 'Prefer not to say'].map(g => `<option ${draft.gender === g ? 'selected' : ''} value="${g}">${g || '—'}</option>`).join('')}</select></label></div>
      <label class="field"><span>Weight in kg (optional, for calories &amp; fuelling)</span><input class="input" data-in="weightKg" type="number" inputmode="decimal" value="${esc(draft.weightKg)}"></label>`,
    valid: () => draft.name.trim() ? '' : 'Please add your name.' },
  { id: 'ability', title: 'How would you describe your running right now?', lead: 'Be honest — we’ll build from where you are.',
    body: () => opt('ability', 'new', 'Brand new', 'I’m just starting out') + opt('ability', 'beginner', 'Beginner', 'I can run 20–30 minutes') + opt('ability', 'intermediate', 'Intermediate', 'I run regularly, 5K–10K comfortably') + opt('ability', 'advanced', 'Advanced', 'I train consistently and race') + opt('ability', 'elite', 'Highly competitive', 'Structured training, fast race times'),
    valid: () => draft.ability ? '' : 'Choose the option closest to you.' },
  { id: 'experience', title: 'How long have you been running?', lead: '',
    body: () => opt('experience', 'none', 'Not yet', '') + opt('experience', 'lt1', 'Less than a year', '') + opt('experience', '1to3', '1–3 years', '') + opt('experience', 'gt3', 'More than 3 years', ''),
    valid: () => draft.experience ? '' : 'Choose one option.' },
  { id: 'volume', title: 'How much are you running per week?', lead: 'An average over the last month is perfect.',
    body: () => `<div class="card center"><div class="big-num" id="wkv">${draft.weeklyKm}</div><div class="muted">km per week</div>
      <input type="range" min="0" max="120" step="1" value="${draft.weeklyKm}" data-in="weeklyKm" style="width:100%;margin-top:18px;accent-color:#0B0B0C"></div>
      <label class="field"><span>Longest run in the last month (km, optional)</span><input class="input" type="number" inputmode="decimal" data-in="longestRecentKm" value="${esc(draft.longestRecentKm)}"></label>`,
    valid: () => '' },
  { id: 'times', title: 'Any recent race or time-trial results?', lead: 'From the last 6 months. Use h:mm:ss or mm:ss. Skip any you don’t have — we’ll estimate.',
    body: () => ['5k', '10k', 'half', 'marathon'].map(k => `<label class="field"><span>${RACE_LABEL[k]}</span><input class="input" data-time="${k}" placeholder="${{ '5k': 'e.g. 27:30', '10k': 'e.g. 55:00', half: 'e.g. 1:59:00', marathon: 'e.g. 4:15:00' }[k]}" value="${draft.bestTimes[k] ? fmtTime(draft.bestTimes[k]) : ''}" inputmode="numeric"></label>`).join(''),
    valid: () => {
      for (const [k, s] of Object.entries(draft.bestTimes)) {
        if (!s) continue;
        const pace = s / (RACE_DIST[k] / 1000);
        if (pace < 150 || pace > 720) return `That ${RACE_LABEL[k]} time doesn’t look right — check the format (h:mm:ss).`;
      }
      return '';
    } },
  { id: 'goal', title: 'What’s your main goal?', lead: 'You can change this any time.',
    body: () => opt('goal', 'fitter', 'Get fitter', 'Build a consistent running habit') + opt('goal', 'faster', 'Run faster', 'Improve my time over a distance') + opt('goal', '5k', 'Complete a 5K', '') + opt('goal', '10k', 'Complete a 10K', '') + opt('goal', 'half', 'Complete a half marathon', '') + opt('goal', 'marathon', 'Complete a marathon', ''),
    valid: () => draft.goal ? '' : 'Choose a goal.' },
  { id: 'race', skip: () => !needsRace(), title: 'Do you have a target race?', lead: 'Add a date and we’ll build your plan to peak on race day. Leave it blank for a standard-length plan.',
    body: () => `${draft.goal === 'faster' ? `<label class="field"><span>Distance to get faster at</span><div class="seg" id="rdseg">${['5k', '10k', 'half', 'marathon'].map(k => `<button type="button" data-rd="${k}" class="${draft.raceDistance === k ? 'on' : ''}">${k === 'half' ? 'Half' : k === 'marathon' ? 'Full' : RACE_LABEL[k]}</button>`).join('')}</div></label>` : ''}
      <label class="field"><span>Race name (optional)</span><input class="input" data-in="raceName" placeholder="e.g. London Marathon" value="${esc(draft.raceName)}"></label>
      <label class="field"><span>Race date</span><input class="input" type="date" data-in="raceDate" min="${iso(addDays(new Date(), 7))}" value="${esc(draft.raceDate)}"></label>
      <label class="field"><span>Target finish time (optional)</span><input class="input" data-target placeholder="h:mm:ss" value="${draft.targetTime ? fmtTime(draft.targetTime) : ''}" inputmode="numeric"></label>
      <div id="raceHint"></div>`,
    valid: () => {
      if (draft.raceDate) {
        const d = daysBetween(new Date(), parseISO(draft.raceDate));
        if (d < 7) return 'Race date must be at least a week away.';
      }
      if (draft.targetTime) {
        const rk = draft.goal === 'faster' ? draft.raceDistance : draft.goal;
        const p = draft.targetTime / (RACE_DIST[rk] / 1000);
        if (p < 150 || p > 900) return 'That target time doesn’t look right for the distance.';
      }
      return '';
    } },
  { id: 'days', title: 'When can you train?', lead: 'Pick the days you can run. Your long run goes on the day you choose below.',
    body: () => `<label class="field"><span>Running days per week</span><div class="seg" id="dpw">${[2, 3, 4, 5, 6].map(n => `<button type="button" data-n="${n}" class="${draft.daysPerWeek === n ? 'on' : ''}">${n}</button>`).join('')}</div></label>
      <label class="field"><span>Preferred days (${draft.preferredDays.length}/${draft.daysPerWeek})</span><div class="daypick" id="pd">${DAY_NAMES.map((d, i) => `<button type="button" data-d="${i}" class="${draft.preferredDays.includes(i) ? 'on' : ''}">${d[0]}${d[1]}</button>`).join('')}</div></label>
      <label class="field"><span>Long run day</span><select class="input" data-in="longRunDay">${draft.preferredDays.slice().sort().map(i => `<option value="${i}" ${+draft.longRunDay === i ? 'selected' : ''}>${DAY_LONG[i]}</option>`).join('')}</select></label>`,
    valid: () => draft.preferredDays.length !== draft.daysPerWeek ? `Pick exactly ${draft.daysPerWeek} days.` : '' },
  { id: 'where', title: 'Where will you train?', lead: '',
    body: () => opt('location', 'road', 'Road', 'Pavements, parks and paths') + opt('location', 'trail', 'Trail', 'Off-road and hills') + opt('location', 'treadmill', 'Treadmill', 'Indoors') + opt('location', 'mixed', 'Mixed', 'A bit of everything') +
      `<div class="card row between" style="margin-top:8px"><div><b>Include strength sessions</b><div class="small muted">Two short sessions a week to stay injury-free</div></div><label class="switch"><input type="checkbox" data-chk="strength" ${draft.strength ? 'checked' : ''}><i></i></label></div>`,
    valid: () => '' },
  { id: 'injury', title: 'Any injuries or limitations?', lead: 'We’ll go gentler on volume and swap out high-impact sessions where needed.',
    body: () => `<div class="row wrap gap-s" style="margin-bottom:14px">${['Knee', 'Shin splints', 'Achilles', 'Calf', 'Plantar fasciitis', 'Hip', 'Lower back', 'Returning from injury'].map(x => `<button type="button" class="fchip ${draft.limitations.includes(x) ? 'on' : ''}" data-lim="${x}">${x}</button>`).join('')}</div>
      <label class="field"><span>Anything else your coach should know?</span><textarea class="input" data-in="injuries" placeholder="e.g. left knee niggle on downhills; football on Saturdays">${esc(draft.injuries)}</textarea></label>`,
    valid: () => '' },
];

function visibleSteps() { return STEPS.filter(s => !s.skip || !s.skip()); }

export const onboarding = {
  full: true, tabs: false,
  render() {
    if (!draft) { draft = freshDraft(); step = 0; }
    const steps = visibleSteps();
    if (step >= steps.length) return buildingView();
    const s = steps[step];
    return `<div class="ob screen">
      <div class="ob-top">${step > 0 ? `<button class="iconbtn" id="obBack" aria-label="Back">${icon('back')}</button>` : `<span style="width:40px"></span>`}
        <div class="ob-prog bar"><i style="width:${(step + 1) / (steps.length + 1) * 100}%;background:var(--ink)"></i></div>
        <span class="small muted">${step + 1}/${steps.length}</span></div>
      <div class="ob-body"><h1>${esc(s.title)}</h1>${s.lead ? `<p class="lead">${esc(s.lead)}</p>` : ''}${s.body()}</div>
      <div class="ob-foot"><p class="err" id="oberr"></p><button class="btn block" id="obNext">${step === steps.length - 1 ? 'Build my plan' : 'Continue'}</button></div>
    </div>`;
  },
  mount(root) {
    const steps = visibleSteps();
    if (step >= steps.length) return runBuild(root);
    const rerender = () => { root.innerHTML = this.render(); this.mount(root); };
    $$('[data-set]', root).forEach(b => b.onclick = () => {
      draft[b.dataset.set] = b.dataset.val;
      if (b.dataset.set === 'ability' && !draft.kmTouched) draft.weeklyKm = { new: 0, beginner: 10, intermediate: 25, advanced: 45, elite: 70 }[b.dataset.val];
      $$(`[data-set="${b.dataset.set}"]`, root).forEach(x => x.classList.toggle('on', x === b));
    });
    $$('[data-in]', root).forEach(i => i.oninput = () => {
      const k = i.dataset.in;
      draft[k] = i.type === 'number' || i.type === 'range' ? (i.value === '' ? '' : +i.value) : i.value;
      if (k === 'weeklyKm') { $('#wkv', root).textContent = i.value; draft.kmTouched = true; }
      if (k === 'raceDate') raceHint(root);
    });
    $$('[data-time]', root).forEach(i => i.oninput = () => { const s = parseTime(i.value); if (s) draft.bestTimes[i.dataset.time] = s; else delete draft.bestTimes[i.dataset.time]; });
    const tgt = $('[data-target]', root); if (tgt) tgt.oninput = () => { draft.targetTime = parseTime(tgt.value); };
    $$('[data-chk]', root).forEach(i => i.onchange = () => { draft[i.dataset.chk] = i.checked; });
    $$('[data-rd]', root).forEach(b => b.onclick = () => { draft.raceDistance = b.dataset.rd; rerender(); });
    $$('[data-n]', root).forEach(b => b.onclick = () => {
      draft.daysPerWeek = +b.dataset.n;
      const order = [6, 1, 3, 5, 2, 4, 0];
      while (draft.preferredDays.length > draft.daysPerWeek) draft.preferredDays.splice(draft.preferredDays.findIndex(d => d !== +draft.longRunDay), 1);
      for (const d of order) if (draft.preferredDays.length < draft.daysPerWeek && !draft.preferredDays.includes(d)) draft.preferredDays.push(d);
      if (!draft.preferredDays.includes(+draft.longRunDay)) draft.longRunDay = draft.preferredDays.includes(6) ? 6 : draft.preferredDays[0];
      rerender();
    });
    $$('[data-d]', root).forEach(b => b.onclick = () => {
      const d = +b.dataset.d, i = draft.preferredDays.indexOf(d);
      if (i >= 0) draft.preferredDays.splice(i, 1); else draft.preferredDays.push(d);
      if (!draft.preferredDays.includes(+draft.longRunDay) && draft.preferredDays.length) draft.longRunDay = Math.max(...draft.preferredDays);
      rerender();
    });
    $$('[data-lim]', root).forEach(b => b.onclick = () => { const x = b.dataset.lim, i = draft.limitations.indexOf(x); i >= 0 ? draft.limitations.splice(i, 1) : draft.limitations.push(x); b.classList.toggle('on'); });
    const back = $('#obBack', root); if (back) back.onclick = () => { step--; rerender(); };
    $('#obNext', root).onclick = () => {
      const err = steps[step].valid();
      if (err) { $('#oberr', root).textContent = err; return; }
      step++; rerender(); window.scrollTo(0, 0);
    };
    raceHint(root);
  },
};

function raceHint(root) {
  const el = $('#raceHint', root); if (!el || !draft.raceDate) { if (el) el.innerHTML = ''; return; }
  const days = daysBetween(new Date(), parseISO(draft.raceDate));
  const wk = Math.floor(days / 7);
  const min = { '5k': 4, '10k': 6, half: 8, marathon: 12, faster: 4 }[draft.goal] || 4;
  el.innerHTML = days > 0 ? (wk < min
    ? `<div class="warn-box">That’s ${wk} weeks away — shorter than ideal for this goal. We’ll build a compressed plan and keep the volume conservative.</div>`
    : `<div class="note-box">${wk} weeks to race day — a great runway. ${wk > 30 ? 'Your plan will start with an extended base phase.' : ''}</div>`) : '';
}

function buildingView() {
  return `<div class="ob screen" style="justify-content:center;align-items:center;text-align:center">
    <div style="width:84px;height:84px;border-radius:50%;background:var(--lime);display:grid;place-items:center;margin:0 auto 20px" id="spin">${icon('spark', 40)}</div>
    <h1 id="bt">Building your plan…</h1><p class="muted" id="bs">Analysing your fitness</p></div>`;
}

async function runBuild(root) {
  const msgs = ['Analysing your fitness', 'Setting your training paces', 'Structuring your phases', 'Scheduling your sessions'];
  for (const m of msgs) { $('#bs', root).textContent = m; await new Promise(r => setTimeout(r, 450)); }
  const st = store.get();
  const { kmTouched, ...answers } = draft; void kmTouched;
  const profile = {
    ...st.profile, ...answers, onboarded: true,
    age: draft.age ? +draft.age : null, weightKg: draft.weightKg ? +draft.weightKg : null,
    longestRecentKm: draft.longestRecentKm ? +draft.longestRecentKm : null,
    longRunDay: +draft.longRunDay, raceDistance: draft.goal === 'faster' ? draft.raceDistance : (RACE_DIST[draft.goal] ? draft.goal : null),
    injuryNotes: draft.injuries, injuries: [draft.limitations.join(', '), draft.injuries].filter(Boolean).join('. '),
  };
  if (!needsRace()) { profile.raceDate = ''; profile.raceName = ''; profile.targetTime = 0; }
  let plan;
  try { plan = generatePlan(profile, st.runs); }
  catch (e) { console.error(e); toast('Something went wrong building your plan. Please try again.', 'err'); step--; root.innerHTML = onboarding.render(); onboarding.mount(root); return; }
  store.update(s => { s.profile = profile; s.plan = plan; });
  draft = null; step = 0;
  root.innerHTML = summaryView(profile, plan);
  $('#go', root).onclick = () => { location.hash = '#/home'; };
}

function summaryView(p, plan) {
  const peak = Math.max(...plan.weeks.map(w => w.targetKm));
  const phases = [...new Set(plan.weeks.map(w => w.phase))];
  const rk = plan.raceKey;
  const pred = rk ? predictTime(plan.vdot, RACE_DIST[rk]) : null;
  return `<div class="screen">
    <p class="tiny" style="margin-top:20px">Your plan is ready</p>
    <h1 style="margin:8px 0 18px">${esc(p.name)}, here’s your ${plan.weeks.length}-week plan</h1>
    <div class="card ink"><div class="grid3">
      <div><div class="muted small">Weeks</div><div class="big-num" style="font-size:34px">${plan.weeks.length}</div></div>
      <div><div class="muted small">Runs / week</div><div class="big-num" style="font-size:34px">${p.daysPerWeek}</div></div>
      <div><div class="muted small">Peak km</div><div class="big-num" style="font-size:34px">${Math.round(peak)}</div></div></div>
      ${rk ? `<hr class="sep" style="border-color:rgba(255,255,255,.12)"><div class="row between"><span class="muted">${p.targetTime ? 'Goal time' : 'Predicted today'} · ${RACE_LABEL[rk]}</span><b style="font-size:20px">${fmtTime(p.targetTime || pred)}</b></div>` : ''}
    </div>
    <div class="card"><h3>Training phases</h3>${phases.map(ph => { const n = plan.weeks.filter(w => w.phase === ph).length; return `<div class="kv"><span>${ph}</span><b>${n} week${n > 1 ? 's' : ''}</b></div>`; }).join('')}</div>
    ${rk === 'marathon' && (p.weeklyKm ?? 0) < 20 ? `<div class="warn-box" style="margin-bottom:14px">You’re starting from a low weekly volume for a marathon. The plan builds gradually to protect you from injury — if a week feels too much, use “Make this week easier” and keep going.</div>` : ''}
    ${p.targetTime && pred && p.targetTime < pred * 0.93 ? `<div class="warn-box" style="margin-bottom:14px">Your goal is ambitious — about ${Math.round((1 - p.targetTime / pred) * 100)}% faster than your current predicted time. Race-pace sessions use your goal pace; easy runs stay at your current fitness so you recover properly.</div>` : ''}
    <button class="btn block lime" id="go">Start training</button></div>`;
}

export function resetOnboarding() { draft = null; step = 0; }
