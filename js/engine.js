// Training science: VDOT pacing, race prediction and plan generation.

export const RACE_DIST = { '5k': 5000, '10k': 10000, half: 21097.5, marathon: 42195 };
export const RACE_LABEL = { '5k': '5K', '10k': '10K', half: 'Half marathon', marathon: 'Marathon' };
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const TYPE_META = {
  easy: { label: 'Easy run', zone: 2, color: '#2B4BFF' },
  recovery: { label: 'Recovery run', zone: 1, color: '#7C8CFF' },
  long: { label: 'Long run', zone: 2, color: '#0B0B0C' },
  tempo: { label: 'Tempo run', zone: 4, color: '#FF6B2C' },
  intervals: { label: 'Intervals', zone: 5, color: '#E0245E' },
  hills: { label: 'Hill session', zone: 5, color: '#8A4DFF' },
  racepace: { label: 'Race-pace run', zone: 3, color: '#0FA37F' },
  fartlek: { label: 'Fartlek', zone: 4, color: '#FF9F1C' },
  strength: { label: 'Strength & conditioning', zone: 0, color: '#5B6170' },
  race: { label: 'Race day', zone: 4, color: '#C8F94A' },
  rest: { label: 'Rest day', zone: 0, color: '#B9BBC2' },
};

// ---------- dates ----------
export const iso = d => {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
};
export const parseISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (d, n) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
export const dow = d => (new Date(d).getDay() + 6) % 7; // 0 = Monday
export const mondayOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return addDays(x, -dow(x)); };
export const daysBetween = (a, b) => Math.round((parseISO(iso(b)) - parseISO(iso(a))) / 864e5);

// ---------- VDOT (Daniels & Gilbert) ----------
export function vdotFrom(meters, seconds) {
  const t = seconds / 60, v = meters / t;
  const vo2 = -4.6 + 0.182258 * v + 0.000104 * v * v;
  const pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
  return vo2 / pct;
}
export function predictTime(vdot, meters) {
  let lo = meters / 1000 * 100, hi = meters / 1000 * 1200;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFrom(meters, mid) > vdot) lo = mid; else hi = mid;
  }
  return Math.round((lo + hi) / 2);
}
function velocityAt(vo2) { // metres per minute
  const a = 0.000104, b = 0.182258, c = -(4.6 + vo2);
  return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
}
const secPerKmAt = (vdot, f) => 60000 / velocityAt(vdot * f);

export function trainingPaces(vdot) {
  const mp = predictTime(vdot, 42195) / 42.195;
  const hp = predictTime(vdot, 21097.5) / 21.0975;
  const out = {
    recovery: [secPerKmAt(vdot, 0.6), secPerKmAt(vdot, 0.64)],
    easy: [secPerKmAt(vdot, 0.66), secPerKmAt(vdot, 0.74)],
    long: [secPerKmAt(vdot, 0.65), secPerKmAt(vdot, 0.74)],
    marathon: [mp - 4, mp + 4],
    half: [hp - 3, hp + 3],
    threshold: [secPerKmAt(vdot, 0.88) - 3, secPerKmAt(vdot, 0.88) + 4],
    interval: [secPerKmAt(vdot, 0.975) - 3, secPerKmAt(vdot, 0.975) + 3],
    rep: [secPerKmAt(vdot, 1.05) - 3, secPerKmAt(vdot, 1.05) + 3],
  };
  for (const k in out) out[k].sort((a, b) => a - b); // [fast, slow]
  return out;
}

const ABILITY_VDOT = { new: 28, beginner: 32, intermediate: 40, advanced: 48, elite: 56 };
const ABILITY_KM = { new: 0, beginner: 10, intermediate: 25, advanced: 45, elite: 70 };

export function estimateVdot(profile, runs = []) {
  const vals = [];
  for (const [k, sec] of Object.entries(profile.bestTimes || {})) if (sec > 0 && RACE_DIST[k]) vals.push(vdotFrom(RACE_DIST[k], sec));
  // Recent hard-ish efforts (last 120 days, >= 3 km) also count, at a discount for being training runs.
  const cutoff = addDays(new Date(), -120);
  for (const r of runs) {
    if (r.km >= 3 && parseISO(r.date) >= cutoff && r.sec > 0) vals.push(vdotFrom(r.km * 1000, r.sec) * 0.97 + 0.5);
  }
  if (!vals.length) return ABILITY_VDOT[profile.ability] || 36;
  return Math.max(...vals);
}

export function zoneHr(profile, zone) {
  const max = profile.maxHr || (profile.age ? Math.round(208 - 0.7 * profile.age) : null);
  if (!max || !zone) return null;
  const b = [[0.5, 0.6], [0.6, 0.7], [0.7, 0.8], [0.8, 0.9], [0.9, 1.0]][zone - 1];
  return [Math.round(max * b[0]), Math.round(max * b[1])];
}

// ---------- plan generation ----------
const round05 = x => Math.max(0, Math.round(x * 2) / 2);
let seq = 0;
const uid = () => Date.now().toString(36) + (seq++).toString(36) + Math.random().toString(36).slice(2, 6);

export function raceKey(profile) {
  if (RACE_DIST[profile.goal]) return profile.goal;
  if (profile.goal === 'faster') return profile.raceDistance || '10k';
  return profile.raceDistance && profile.raceDate ? profile.raceDistance : null;
}

export function goalPace(profile, vdot) {
  const rk = raceKey(profile);
  if (!rk) return null;
  const km = RACE_DIST[rk] / 1000;
  if (profile.targetTime > 0) return profile.targetTime / km;
  return predictTime(vdot, RACE_DIST[rk]) / km;
}

function planLength(profile, start) {
  const defaults = { '5k': 8, '10k': 10, half: 12, marathon: 16, fitter: 8, faster: 10 };
  if (profile.raceDate) {
    const w = Math.floor(daysBetween(start, parseISO(profile.raceDate)) / 7) + 1;
    return Math.max(1, Math.min(w, 30));
  }
  return defaults[profile.goal] || 10;
}

export function generatePlan(profile, runs = [], opts = {}) {
  const today = opts.today ? new Date(opts.today) : new Date();
  today.setHours(0, 0, 0, 0);
  const start = mondayOf(today);
  const rk = raceKey(profile);
  const nWeeks = planLength(profile, start);
  const vdot = estimateVdot(profile, runs);
  const P = trainingPaces(vdot);
  const gp = goalPace(profile, vdot);
  const injured = !!(profile.injuries && profile.injuries.trim()) || (profile.limitations || []).length > 0;
  const kneeIssue = /knee|achilles|calf|shin|plantar|it ?band/i.test(profile.injuries || '');
  const newRunner = profile.ability === 'new' || profile.experience === 'none';

  const days = [...(profile.preferredDays || [1, 3, 5])].sort((a, b) => a - b);
  const nDays = Math.max(2, Math.min(7, profile.daysPerWeek || days.length));
  while (days.length < nDays) { for (const d of [5, 6, 1, 3, 0, 2, 4]) if (!days.includes(d) && days.length < nDays) days.push(d); days.sort((a, b) => a - b); }
  const runDays = days.slice(0, nDays);
  const longDay = runDays.includes(profile.longRunDay) ? profile.longRunDay : (runDays.includes(6) ? 6 : runDays.includes(5) ? 5 : runDays[runDays.length - 1]);

  const taperWeeks = { marathon: 3, half: 2, '10k': 1, '5k': 1 }[rk] || 0;
  const raceWeek = !!rk;
  const effTaper = Math.min(taperWeeks, Math.max(0, nWeeks - 2));
  const buildWeeks = nWeeks - effTaper;
  const baseEnd = Math.max(1, Math.round(buildWeeks * 0.4));
  const peakStart = Math.max(baseEnd, buildWeeks - Math.min(3, Math.round(buildWeeks * 0.25)));

  // Current volume: what you said at setup, or what you've actually logged over the last 4 weeks if that's higher.
  const since = iso(addDays(today, -28));
  const loggedKm = runs.filter(r => r.date.slice(0, 10) >= since && r.date.slice(0, 10) < iso(today)).reduce((a, r) => a + r.km, 0) / 4;
  const startKm = Math.max(newRunner ? 8 : 10, profile.weeklyKm ?? ABILITY_KM[profile.ability] ?? 15, loggedKm, nDays * (newRunner ? 2 : 3));
  const peakGoal = { '5k': 28, '10k': 38, half: 48, marathon: 66 }[rk] || startKm * 1.2;
  const growth = injured ? 1.07 : 1.1;
  const minPeak = { marathon: 40, half: 26, '10k': 18, '5k': 12 }[rk] || 0;
  const peakKm = Math.max(Math.min(Math.max(startKm * 1.15, peakGoal * (nDays / 5) ** 0.5), startKm * growth ** Math.max(1, buildWeeks * 0.7), 140), Math.min(minPeak, startKm * 1.12 ** Math.max(1, buildWeeks * 0.8)));
  const longCap = { '5k': 12, '10k': 16, half: 21, marathon: newRunner ? 30 : 32 }[rk] || 14;
  const longPeak = { '5k': newRunner ? 7 : 10, '10k': newRunner ? 11 : 14, half: newRunner ? 18 : 19, marathon: newRunner ? 29 : 32 }[rk] || 12;
  const longStart = Math.min(longPeak, Math.max(newRunner ? 3 : 6, (profile.longestRecentKm || startKm * 0.4)));
  const longFrac = { 2: 0.5, 3: 0.42, 4: 0.36, 5: 0.32, 6: 0.28, 7: 0.26 }[nDays];

  const weeks = [], workouts = [];
  for (let w = 0; w < nWeeks; w++) {
    const wkStart = addDays(start, w * 7);
    const isTaper = w >= buildWeeks;
    const isRaceWeek = raceWeek && w === nWeeks - 1;
    const phase = isRaceWeek ? 'Race week' : isTaper ? 'Taper' : w < baseEnd ? 'Base' : w < peakStart ? 'Build' : 'Peak';
    let vol;
    if (!isTaper) {
      const t = buildWeeks > 1 ? w / (buildWeeks - 1) : 1;
      vol = startKm + (peakKm - startKm) * t;
      if ((w + 1) % 4 === 0 && w < buildWeeks - 1) vol *= 0.8; // cutback week
    } else {
      const k = w - buildWeeks, tw = nWeeks - buildWeeks;
      const f = tw === 3 ? [0.75, 0.6, 0.45][k] : tw === 2 ? [0.7, 0.45][k] : 0.55;
      vol = peakKm * f;
    }
    vol = round05(vol);
    weeks.push({ index: w + 1, start: iso(wkStart), phase, targetKm: vol, cutback: !isTaper && (w + 1) % 4 === 0 && w < buildWeeks - 1 });

    const sessions = []; // {day,type,km}
    if (isRaceWeek) {
      const raceDay = profile.raceDate ? dow(parseISO(profile.raceDate)) : longDay;
      const others = runDays.filter(d => d < raceDay - 1 || (d < raceDay && runDays.length <= 2));
      others.slice(-3).forEach((d, i, arr) => sessions.push({ day: d, type: i === 0 && arr.length > 1 ? 'racepace' : 'easy', km: i === 0 && arr.length > 1 ? ({ marathon: 8, half: 7 }[rk] || 6) : round05(Math.max(4, Math.min(8, vol * 0.25))) }));
      sessions.push({ day: raceDay, type: 'race', km: RACE_DIST[rk] / 1000 });
    } else {
      let nQ = nDays >= 4 ? 2 : nDays >= 3 ? 1 : 0;
      if (phase === 'Base') nQ = Math.min(nQ, 1);
      if ((rk === 'marathon' || rk === 'half') && nDays <= 4) nQ = Math.min(nQ, 1); // keep ~80% easy
      if (phase === 'Taper') nQ = Math.min(nQ, 1);
      if (newRunner && w < 2) nQ = 0;
      const t = buildWeeks > 1 ? Math.min(1, w / Math.max(1, peakStart + 1)) : 1;
      let longTarget = longStart + (longPeak - longStart) * t;
      if (weeks[w].cutback) longTarget *= 0.8;
      if (isTaper) longTarget = longPeak * (vol / peakKm) * 0.9;
      const longKm = round05(Math.min(longCap, vol * 0.55, Math.max(newRunner ? 3 : 5, vol * longFrac, longTarget)));
      sessions.push({ day: longDay, type: 'long', km: longKm });
      const others = runDays.filter(d => d !== longDay);
      const dist = d => Math.min(Math.abs(d - longDay), 7 - Math.abs(d - longDay));
      const qDays = [...others].sort((a, b) => dist(b) - dist(a)).slice(0, nQ).sort((a, b) => a - b);
      const qTypes = newRunner ? ['fartlek'] : qualityTypes(phase, rk, w, kneeIssue);
      qDays.forEach((d, i) => sessions.push({ day: d, type: qTypes[(i + (nQ === 1 ? w : 0)) % qTypes.length], km: round05(Math.max(newRunner ? 4 : 6, vol * 0.2)) }));
      const easyDays = others.filter(d => !qDays.includes(d));
      easyDays.forEach(d => sessions.push({ day: d, type: (d - longDay + 7) % 7 === 1 && nDays >= 5 ? 'recovery' : 'easy', km: 0, fill: true }));
    }
    if (profile.strength && !isRaceWeek) {
      const free = [0, 1, 2, 3, 4, 5, 6].filter(d => !sessions.some(s => s.day === d) && d !== (longDay + 6) % 7);
      const pick = (free.length ? free : [0, 1, 2, 3, 4, 5, 6].filter(d => !sessions.some(s => s.day === d && s.type === 'long'))).slice(0, 1); // one strength session a week
      pick.forEach(d => sessions.push({ day: d, type: 'strength', km: 0 }));
    }
    const ctx = { week: w + 1, phase, P, gp, profile, rk, progress: buildWeeks > 1 ? Math.min(1, w / (buildWeeks - 1)) : 1, kneeIssue, newRunner };
    const built = sessions.filter(s => !s.fill).map(s => ({ s, wo: buildWorkout({ ...ctx, type: s.type, km: s.km, date: iso(addDays(wkStart, s.day)) }) }));
    const fills = sessions.filter(s => s.fill);
    if (fills.length) {
      const used = built.filter(b => b.s.type !== 'race').reduce((a, b) => a + b.wo.distanceKm, 0);
      const each = Math.max(newRunner ? 2.5 : 4, (vol - used) / fills.length);
      for (const s of fills) built.push({ s, wo: buildWorkout({ ...ctx, type: s.type, km: round05(s.type === 'recovery' ? each * 0.75 : each), date: iso(addDays(wkStart, s.day)) }) });
    }
    if (isRaceWeek) { const r = built.find(b => b.s.type === 'race'); weeks[w].raceDate = r.wo.date; }
    for (const { wo } of built) if (parseISO(wo.date) >= today) workouts.push(wo);
  }
  workouts.sort((a, b) => a.date.localeCompare(b.date));
  // Fix each week's distance target at creation; later edits to sessions or runs never move it.
  for (const wk of weeks) {
    const km = workouts.filter(x => x.week === wk.index && x.type !== 'race').reduce((a, x) => a + (x.distanceKm || 0), 0);
    wk.plannedKm = round05(km || wk.targetKm);
  }
  return {
    id: uid(), createdAt: new Date().toISOString(), start: iso(start), vdot: +vdot.toFixed(1), raceKey: rk,
    raceDate: profile.raceDate || weeks[weeks.length - 1].raceDate || iso(addDays(start, nWeeks * 7 - 1)), weeks, workouts,
  };
}

function qualityTypes(phase, rk, w, kneeIssue) {
  const hills = kneeIssue ? 'fartlek' : 'hills';
  if (phase === 'Base') return [w % 2 ? 'fartlek' : hills];
  if (phase === 'Taper') return [rk ? 'racepace' : 'tempo'];
  const short = rk === '5k' || rk === '10k';
  if (phase === 'Build') return short ? ['intervals', 'tempo'] : ['tempo', w % 2 ? 'intervals' : hills];
  return short ? ['intervals', 'racepace'] : ['racepace', 'tempo'];
}

const mid = r => (r[0] + r[1]) / 2;

export function buildWorkout({ type, km, date, week, phase, P, gp, profile, rk, progress = 0.5, kneeIssue, newRunner }) {
  const tm = profile.location === 'treadmill';
  const trail = profile.location === 'trail';
  const w = { id: uid(), date, week, phase, type, status: 'planned', name: TYPE_META[type].label, zone: TYPE_META[type].zone };
  const wuKm = newRunner ? 1 : 2, cdKm = newRunner ? 1 : 1.5;
  let segs = []; // [km, paceRange]
  switch (type) {
    case 'easy':
      w.pace = P.easy;
      w.warmup = newRunner ? '5 min brisk walk, then ease into a gentle jog.' : '5 min very gentle jog, a few leg swings.';
      w.main = newRunner
        ? `Cover ${km} km alternating 3 min easy running with 1 min walking. Keep it conversational — you should be able to speak in full sentences.`
        : `Run ${km} km at a relaxed, conversational effort${trail ? ' on trail — run by effort, not pace, on climbs' : ''}. Finish with 4 × 20 s relaxed strides.`;
      w.cooldown = 'Walk 3–5 min, then calves, hamstrings and hip flexor stretches.';
      segs = [[km, P.easy]];
      break;
    case 'recovery':
      w.pace = P.recovery;
      w.warmup = 'Start with 3 min walking.';
      w.main = `Run ${km} km very easy to flush the legs after your long run. Slower than you think — this run's job is recovery.`;
      w.cooldown = 'Walk 5 min and do some gentle mobility work.';
      segs = [[km, P.recovery]];
      break;
    case 'long': {
      w.pace = P.long;
      const mpKm = rk === 'marathon' && phase === 'Peak' ? round05(km * 0.3) : rk === 'half' && phase === 'Peak' ? round05(km * 0.25) : 0;
      w.warmup = 'Start the first 2 km slower than target pace and let your body settle in.';
      w.main = mpKm
        ? `Run ${km} km: ${round05(km - mpKm)} km steady, then finish the last ${mpKm} km at goal race pace (${fmtPace(gp)}/km). Practise race fuelling: take a gel or 30–60 g carbohydrate every 40–45 min.`
        : `Run ${km} km at an easy, steady effort. ${km >= 16 ? 'Carry water and take 30–60 g carbohydrate per hour after the first 45 min.' : 'Keep the effort comfortable throughout.'}`;
      w.cooldown = 'Walk 5 min, then refuel with carbs and protein within 30–60 min.';
      w.name = mpKm ? 'Long run with race-pace finish' : 'Long run';
      segs = mpKm ? [[km - mpKm, P.long], [mpKm, [gp - 3, gp + 3]]] : [[km, P.long]];
      break;
    }
    case 'tempo': {
      w.pace = P.threshold;
      const mins = Math.round(15 + 15 * progress);
      const tKm = round05(mins * 60 / mid(P.threshold));
      w.warmup = `${wuKm} km easy jog + 4 × 20 s strides.`;
      w.main = progress > 0.5 && mins >= 24
        ? `2 × ${Math.round(mins / 2)} min at tempo pace (comfortably hard, ~threshold), 2 min easy jog between.`
        : `${mins} min continuous at tempo pace — comfortably hard, you could say a few words but not chat.`;
      w.cooldown = `${cdKm} km easy jog, then stretch.`;
      segs = [[wuKm, P.easy], [tKm, P.threshold], [cdKm, P.easy]];
      break;
    }
    case 'intervals': {
      w.pace = P.interval;
      const short = rk === '5k' || rk === '10k';
      const [reps, len] = newRunner ? [progress < 0.5 ? 6 : 8, 0.4] : short ? (progress < 0.35 ? [6, 0.8] : progress < 0.7 ? [5, 1] : [6, 1]) : (progress < 0.5 ? [5, 1] : [4, 1.6]);
      const rec = len <= 0.4 ? '90 s walk/jog' : len <= 0.8 ? '90 s' : '2 min';
      w.warmup = `${wuKm} km easy jog, dynamic drills, 4 × 20 s strides.`;
      w.main = tm
        ? `${reps} × ${len * 1000} m on the treadmill at interval pace (set 1% incline), ${rec} walk or jog recovery.`
        : `${reps} × ${len * 1000} m at interval pace (hard but controlled, ~3–5K effort), ${rec} easy jog recovery.`;
      w.cooldown = `${cdKm} km easy jog, then stretch.`;
      segs = [[wuKm, P.easy], [reps * len, P.interval], [reps * len * 0.3, P.recovery], [cdKm, P.easy]];
      w.name = `Intervals · ${reps} × ${len * 1000} m`;
      break;
    }
    case 'hills': {
      w.pace = null;
      const reps = Math.round(6 + 4 * progress);
      w.warmup = `${wuKm} km easy jog to a moderate hill (4–8%).`;
      w.main = tm
        ? `${reps} × 75 s at 6% incline, hard effort (8/10). Drop to 1% and walk/jog 90 s between reps.`
        : `${reps} × 60–75 s uphill at hard effort (8/10), driving the arms and staying tall. Jog back down to recover.`;
      w.cooldown = `${cdKm} km easy jog on the flat.`;
      segs = [[wuKm, P.easy], [reps * 0.3, P.threshold], [reps * 0.25, P.recovery], [cdKm, P.easy]];
      w.name = `Hill repeats · ${reps} × 75 s`;
      break;
    }
    case 'fartlek': {
      w.pace = null;
      const reps = Math.round(6 + 4 * progress);
      w.warmup = `${wuKm} km easy jog.`;
      w.main = `${reps} × 1 min brisk (7/10 effort) / 1 min easy, run continuously.`;
      w.cooldown = `${cdKm} km easy jog.`;
      segs = [[wuKm, P.easy], [reps * 0.2, P.threshold], [reps * 0.17, P.easy], [cdKm, P.easy]];
      w.name = `Fartlek · ${reps} × 1 min`;
      break;
    }
    case 'racepace': {
      const pace = gp || mid(P.threshold);
      w.pace = [pace - 3, pace + 3];
      const rpKm = round05(Math.max(2, km - wuKm - 1));
      w.warmup = `${wuKm} km easy jog + 3 strides.`;
      w.main = phase === 'Race week' || phase === 'Taper'
        ? `${Math.max(2, Math.min(5, rpKm))} km at goal race pace (${fmtPace(pace)}/km) to sharpen — it should feel controlled.`
        : `${rpKm} km at goal race pace (${fmtPace(pace)}/km). Lock into the rhythm you'll use on race day.`;
      w.cooldown = '1 km easy jog.';
      segs = [[wuKm, P.easy], [phase === 'Race week' || phase === 'Taper' ? Math.max(2, Math.min(5, rpKm)) : rpKm, w.pace], [1, P.easy]];
      break;
    }
    case 'race': {
      const pace = gp;
      w.pace = [pace - 2, pace + 2];
      w.name = profile.raceName || (profile.raceDate ? `${RACE_LABEL[rk]} race` : `${RACE_LABEL[rk]} time trial`);
      w.warmup = rk === 'marathon' || rk === 'half' ? '5–10 min very gentle jog + a few strides 20 min before the start.' : '10–15 min easy jog, drills and 4 strides.';
      w.main = `Race ${RACE_LABEL[rk]} at ${fmtPace(pace)}/km${profile.targetTime ? ` — goal ${fmtTime(profile.targetTime)}` : ''}. Start controlled, settle into goal pace, and save your effort for the final third.`;
      w.cooldown = 'Walk, rehydrate, refuel and celebrate.';
      segs = [[km, w.pace]];
      break;
    }
    case 'strength':
      w.pace = null;
      w.warmup = '5 min mobility: leg swings, hip circles, glute activation.';
      w.main = (kneeIssue
        ? '3 rounds: 12 glute bridges · 10 step-ups (low box) · 15 calf raises (slow lower) · 10 side-lying leg raises each side · 40 s plank · 30 s side plank each side.'
        : '3 rounds: 12 goblet squats · 10 reverse lunges each leg · 10 single-leg RDLs each leg · 15 single-leg calf raises · 12 glute bridges · 45 s plank · 30 s side plank each side.');
      w.cooldown = '5 min stretching: hips, hamstrings, calves.';
      w.durationMin = 35;
      break;
  }
  w.distanceKm = type === 'strength' ? 0 : round05(segs.reduce((s, x) => s + x[0], 0)) || km;
  if (type !== 'strength') w.durationMin = Math.round(segs.reduce((s, [k, p]) => s + k * mid(p), 0) / 60 + (type === 'race' ? 0 : 3));
  if (injuredNote(profile) && type !== 'strength') w.cooldown += ' Check in with your injury — stop if you feel sharp pain.';
  return w;
}
const injuredNote = p => !!(p.injuries && p.injuries.trim());

// ---------- formatting ----------
export function fmtPace(secPerKm, units = 'km') {
  if (!secPerKm || !isFinite(secPerKm)) return '–';
  const s = units === 'mi' ? secPerKm * 1.609344 : secPerKm;
  const m = Math.floor(s / 60), r = Math.round(s % 60);
  return r === 60 ? `${m + 1}:00` : `${m}:${String(r).padStart(2, '0')}`;
}
export function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return '–';
  sec = Math.round(sec);
  const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), s = sec % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}
export function parseTime(str) {
  if (!str) return 0;
  const t = String(str).trim();
  if (/^\d{3,6}$/.test(t)) { // typed without separators: 5530 → 55:30, 14500 → 1:45:00
    const sec = +t.slice(-2), min = +t.slice(-4, -2), hr = +(t.slice(0, -4) || 0);
    return sec < 60 && min < 60 ? hr * 3600 + min * 60 + sec : 0;
  }
  const p = t.split(/\s*[:.,]\s*|\s+/).filter(x => x !== '').map(Number);
  if (p.some(isNaN)) return 0;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 60;
}

// ---------- plan editing helpers ----------
export function reschedule(plan, id, newDate) {
  const w = plan.workouts.find(x => x.id === id);
  if (!w) return;
  w.date = newDate; w.status = 'planned';
  plan.workouts.sort((a, b) => a.date.localeCompare(b.date));
}
export function missedWorkouts(plan, today = new Date()) {
  const t = iso(today);
  return plan.workouts.filter(w => w.status === 'planned' && w.date < t && w.type !== 'race');
}
// Next free day in the same training week, from today onwards.
export function nextFreeDay(plan, w, today = new Date()) {
  const wkEnd = iso(addDays(mondayOf(today), 6));
  for (let d = new Date(today); iso(d) <= wkEnd; d = addDays(d, 1)) {
    if (!plan.workouts.some(x => x.date === iso(d) && x.type !== 'strength' && x.id !== w.id)) return iso(d);
  }
  return null;
}
export function scaleWeek(plan, weekStartIso, factor) {
  const end = iso(addDays(parseISO(weekStartIso), 6));
  for (const w of plan.workouts) {
    if (w.date >= weekStartIso && w.date <= end && w.status === 'planned' && w.distanceKm && w.type !== 'race') {
      const ratio = round05(w.distanceKm * factor) / w.distanceKm;
      w.distanceKm = round05(w.distanceKm * factor);
      w.durationMin = Math.round(w.durationMin * ratio);
      w.main = w.main.replace(/(\d+(?:\.\d+)?) km/, (m, n) => `${round05(+n * factor)} km`);
    }
  }
}

// The week's fixed distance target (set when the plan was built).
export const weekTarget = wk => wk ? (wk.plannedKm ?? wk.targetKm ?? 0) : 0;
