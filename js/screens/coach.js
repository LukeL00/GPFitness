import { store } from '../store.js';
import { rerender, go } from '../nav.js';
import { esc, icon, toast, todayISO, niceDate, $ } from '../ui.js';
import { fmtPace, fmtTime, trainingPaces, estimateVdot, RACE_LABEL, RACE_DIST, predictTime, missedWorkouts, nextFreeDay, reschedule, scaleWeek, mondayOf, iso, TYPE_META, addDays, parseISO } from '../engine.js';
import { weekTotals, currentWeek, sortedRuns, completion, currentVdot, daysTo, weekStreak } from '../stats.js';
import { todaysWorkout } from './home.js';
import { rebuildPlan } from './plan.js';

const SUGGEST = ['How should I improve my 5K time?', 'Why am I struggling with my long runs?', 'What pace should I run today?', 'Can you adjust my training plan?', 'How should I taper before race day?'];
let busy = false;

export function coachContext(s) {
  const p = s.profile, plan = s.plan, wk = currentWeek(plan);
  const vdot = Math.max(currentVdot(s.runs, p)?.vdot || 0, plan?.vdot || estimateVdot(p, s.runs));
  const P = trainingPaces(vdot);
  const recent = sortedRuns(s.runs).slice(0, 10);
  const weeks = weekTotals(s.runs, 6);
  const tw = todaysWorkout(plan);
  return [
    `Runner: ${p.name}${p.age ? `, age ${p.age}` : ''}${p.gender ? `, ${p.gender}` : ''}. Ability: ${p.ability}; experience: ${p.experience}. Location: ${p.location}. Injuries/limitations: ${p.injuries || 'none'}.`,
    `Goal: ${p.goal}${plan?.raceKey ? `, ${RACE_LABEL[plan.raceKey]}${p.raceName ? ` (${p.raceName})` : ''} on ${plan.raceDate} — ${daysTo(plan.raceDate)} days away` : ''}${p.targetTime ? `, target ${fmtTime(p.targetTime)}` : ''}.`,
    `Fitness (VDOT) ≈ ${vdot.toFixed(1)}. Predicted: 5K ${fmtTime(predictTime(vdot, 5000))}, 10K ${fmtTime(predictTime(vdot, 10000))}, half ${fmtTime(predictTime(vdot, 21097.5))}, marathon ${fmtTime(predictTime(vdot, 42195))}.`,
    `Training paces per km: easy ${fmtPace(P.easy[0])}–${fmtPace(P.easy[1])}, long ${fmtPace(P.long[0])}–${fmtPace(P.long[1])}, marathon ${fmtPace(P.marathon[0])}–${fmtPace(P.marathon[1])}, threshold ${fmtPace(P.threshold[0])}–${fmtPace(P.threshold[1])}, interval ${fmtPace(P.interval[0])}–${fmtPace(P.interval[1])}.`,
    plan ? `Plan: ${plan.weeks.length} weeks${wk ? `, currently week ${wk.index} (${wk.phase}, target ${wk.targetKm} km)` : ''}. Runs per week: ${p.daysPerWeek}. Completion rate so far: ${completion(plan).rate == null ? 'n/a' : Math.round(completion(plan).rate * 100) + '%'}. Missed & unresolved: ${missedWorkouts(plan).length}.` : 'No plan yet.',
    `Today: ${tw ? `${tw.name} (${tw.distanceKm} km, ${tw.status})` : 'rest day'}. Upcoming: ${plan ? plan.workouts.filter(w => w.date > todayISO() && w.status === 'planned').slice(0, 4).map(w => `${w.date} ${w.name} ${w.distanceKm} km`).join('; ') : 'none'}.`,
    `Last 6 weeks km: ${weeks.map(w => w.km.toFixed(0)).join(', ')} (oldest→newest). Week streak: ${weekStreak(s.runs)}.`,
    `Recent runs: ${recent.map(r => `${r.date.slice(0, 10)} ${r.type} ${r.km.toFixed(1)} km @ ${fmtPace(r.sec / r.km)}/km${r.hr ? ` HR ${r.hr}` : ''}${r.rpe ? ` RPE ${r.rpe}` : ''}`).join('; ') || 'none'}.`,
  ].join('\n');
}

const ACTIONS = {
  ease_week: ['Make this week 20% easier', s => { const wk = currentWeek(s.plan); if (!wk) throw new Error('No current plan week.'); scaleWeek(s.plan, wk.start, 0.8); return 'Done — this week’s remaining runs are 20% shorter.'; }],
  reschedule_missed: ['Reschedule missed sessions', s => { let n = 0; for (const w of missedWorkouts(s.plan)) { const d = nextFreeDay(s.plan, w); if (d && w.type !== 'strength') { reschedule(s.plan, w.id, d); n++; } else w.status = 'skipped'; } return n ? `Moved ${n} session${n > 1 ? 's' : ''} into free days this week.` : 'No free days this week, so I marked them as skipped — don’t chase lost miles.'; }],
  rebuild_plan: ['Rebuild plan from latest fitness', () => null],
  skip_today: ['Swap today for rest', s => { const w = todaysWorkout(s.plan); if (!w || w.status !== 'planned') throw new Error('There’s no planned session today.'); w.status = 'skipped'; return `${w.name} skipped. Rest up and go again tomorrow.`; }],
  open_race: ['Open race prep', null],
  open_prefs: ['Change training days or goal', null],
};

function runAction(key) {
  if (key === 'open_race') return go('#/race');
  if (key === 'open_prefs') return go('#/prefs');
  try {
    let msg;
    if (key === 'rebuild_plan') { rebuildPlan(); msg = 'Plan rebuilt from your latest runs — paces and volume are updated.'; }
    else store.update(s => { msg = ACTIONS[key][1](s); });
    store.update(s => s.coachChat.push({ role: 'assistant', text: `✅ ${msg}`, at: Date.now() }));
    toast(msg, 'ok'); rerender();
  } catch (e) { toast(e.message, 'err'); }
}

// ---------- built-in coach ----------
function localReply(q, s) {
  const t = q.toLowerCase(), p = s.profile, plan = s.plan;
  const vdot = Math.max(currentVdot(s.runs, p)?.vdot || 0, plan?.vdot || estimateVdot(p, s.runs));
  const P = trainingPaces(vdot), rng = r => `${fmtPace(r[0])}–${fmtPace(r[1])}/km`;
  const wks = weekTotals(s.runs, 5), last = wks[3].km, prev = wks.slice(0, 3).reduce((a, w) => a + w.km, 0) / 3;
  const runs = sortedRuns(s.runs);

  if (/pain|injur|hurt|sore|niggle|ache/.test(t)) return { text: `Sorry to hear that. A few rules I’d follow:\n\n• **Sharp, localised or worsening pain** — stop running and see a physio or doctor. Don’t run through it.\n• **General muscle soreness** — easy days or rest for 48 h, gentle mobility, sleep and protein.\n• When you return, run easy at ${rng(P.easy)} on flat, soft ground and skip intervals and hills until you’ve had 3 pain-free runs.\n\nI can lighten this week for you right now.`, actions: ['ease_week', 'skip_today'] };
  if (/tired|fatigue|exhaust|sick|ill|cold|flu|sleep/.test(t)) return { text: `Fatigue is a signal, not a weakness. ${last > prev * 1.2 && prev > 0 ? `Your volume last week (${last.toFixed(0)} km) was well above your recent average (${prev.toFixed(0)} km) — that alone can explain it. ` : ''}\n\n• If you’re ill **above the neck** (mild cold), an easy short run is OK. **Below the neck** (chest, fever, aches) — rest completely.\n• Prioritise 8+ hours of sleep and carbohydrate around runs.\n• Missing a couple of sessions won’t cost fitness; running tired often does.`, actions: ['skip_today', 'ease_week'] };
  if (/5k|faster|speed|improve|quicker|pb|pr\b/.test(t)) {
    const p5 = predictTime(vdot, 5000);
    return { text: `Your current 5K estimate is **${fmtTime(p5)}** (${fmtPace(p5 / 5)}/km). To get faster:\n\n1. **One interval session a week** — e.g. 5–6 × 800 m–1 km at ${rng(P.interval)} with 2 min jog recoveries.\n2. **One threshold run** — 20–25 min at ${rng(P.threshold)}. This raises the pace you can hold before fatigue builds.\n3. **Keep 80% easy** at ${rng(P.easy)}. Most runners improve by running their easy runs *slower*.\n4. **Strides** twice a week — 6 × 20 s fast and relaxed after easy runs.\n5. Add hill sprints and strength work for power.\n\nGive it 6–8 weeks of consistency and re-test. A realistic next target: **${fmtTime(p5 * 0.96)}**.`, actions: p.goal !== 'faster' && p.goal !== '5k' ? ['open_prefs'] : [] };
  }
  if (/long run|long-run|longrun|struggl|hit the wall|bonk/.test(t)) {
    const longs = runs.filter(r => r.type === 'long' || r.km >= 14).slice(0, 4);
    const lp = longs.length ? longs.reduce((a, r) => a + r.sec / r.km, 0) / longs.length : null;
    const tooFast = lp && lp < P.long[0] - 5;
    return { text: `${longs.length ? `Your last ${longs.length} long run${longs.length > 1 ? 's' : ''} averaged **${fmtPace(lp)}/km**. Your long-run pace should be ${rng(P.long)}. ${tooFast ? '**You’re running them too fast** — that’s the most common reason long runs feel hard. Slow down by 20–40 s/km; it will feel too easy for the first half, and that’s the point.' : 'Your pacing looks right, so let’s look at the other usual suspects.'}\n\n` : ''}Common causes:\n• **Fuelling** — take 30–60 g carbs per hour after the first 45 min (a gel or a few sweets every 30–40 min), and eat a carb-rich meal the night before.\n• **Hydration** — sip to thirst; in warm weather plan 400–700 ml/h.\n• **Too much the day before** — avoid hard sessions or sport in the 24 h before.\n• **Volume jumps** — ${last > prev * 1.15 && prev > 0 ? `your last week (${last.toFixed(0)} km) jumped well above your 3-week average (${prev.toFixed(0)} km).` : 'keep weekly increases around 10%.'}\n• **Sleep and stress** — long runs reveal accumulated fatigue.`, actions: last > prev * 1.15 && prev > 0 ? ['ease_week'] : [] };
  }
  if (/pace.*today|today.*pace|what pace|how fast/.test(t)) {
    const w = todaysWorkout(plan);
    if (!w) return { text: `Today is a **rest day** in your plan. If you feel great and want to move, a 20–30 min recovery jog at ${rng(P.recovery)} is fine — or walk, stretch and recharge.`, actions: [] };
    if (w.status === 'done') return { text: `You’ve already done today’s **${w.name}** — nice work. Recovery now: eat, hydrate and sleep well.`, actions: [] };
    return { text: `Today is **${w.name}** (${w.distanceKm ? w.distanceKm + ' km' : w.durationMin + ' min'}).\n\n${w.pace ? `Target pace: **${rng(w.pace)}**. ` : ''}${['easy', 'recovery', 'long'].includes(w.type) ? 'If it’s hot, hilly or you slept badly, run by feel — conversational effort beats hitting a number.' : 'Warm up properly first; the target applies to the hard efforts, not the warm-up.'}\n\n${w.main}`, actions: [] };
  }
  if (/taper|race week|before race|race day|pacing strategy/.test(t)) {
    if (!plan?.raceKey) return { text: 'You don’t have a target race in your plan yet. Add one and I’ll build a taper into your final weeks.', actions: ['open_prefs'] };
    const tw = plan.weeks.filter(w => w.phase === 'Taper' || w.phase === 'Race week');
    return { text: `Your race is **${niceDate(plan.raceDate, { full: true })}** — ${daysTo(plan.raceDate)} days away.\n\nYour taper:\n${tw.map(w => `• Week ${w.index} (${w.phase}): ~${w.targetKm} km`).join('\n')}\n\nKey taper rules:\n• **Cut volume, keep intensity** — short race-pace efforts keep you sharp.\n• Don’t try to squeeze in extra fitness; it can only make you tired now.\n• Sleep more, keep carbs normal, and ${plan.raceKey === 'marathon' || plan.raceKey === 'half' ? 'carb-load (8–10 g per kg per day) for the final 36–48 hours' : 'eat a normal carb-rich dinner the night before'}.\n• Feeling sluggish or “phantom niggles” in taper is normal.`, actions: ['open_race'] };
  }
  if (/adjust|change|move|resched|plan|busy|miss/.test(t)) {
    const missed = plan ? missedWorkouts(plan).length : 0;
    return { text: `Happy to adjust. Here’s what I can do right now:\n\n• **Reschedule missed sessions** into free days this week${missed ? ` (you have ${missed})` : ''}.\n• **Make this week 20% easier** if you’re tired, busy or coming back from a niggle.\n• **Rebuild your plan** using your latest runs, so paces and volume match your current fitness.\n• **Change your training days, goal or race date** in plan settings.\n\nYou can also move or edit any single session from the Plan tab.`, actions: [missed ? 'reschedule_missed' : null, 'ease_week', 'rebuild_plan', 'open_prefs'].filter(Boolean) };
  }
  if (/fuel|gel|eat|nutrition|carb|hydrat|drink/.test(t)) return { text: `Fuelling basics:\n\n• **Runs under 60 min** — no fuel needed; water if hot.\n• **60–90 min** — optional 30 g carbs.\n• **90 min+** — 30–60 g carbs per hour (marathon racers can train up to 60–90 g/h), starting at 40–45 min.\n• **Before** — a carb-based snack 1–3 h before (toast with honey, banana, porridge).\n• **After** — carbs + 20–30 g protein within an hour.\n\nPractise race-day fuel on long runs so your gut is trained.`, actions: ['open_race'] };
  if (/hr|heart rate|zone/.test(t)) return { text: `Your plan uses five zones. ${p.age || p.maxHr ? '' : 'Add your age in your profile for personalised heart-rate ranges. '}Easy and long runs sit in **Zone 2** — you should be able to hold a conversation. Tempo is **Zone 4**, intervals **Zone 5**. Wrist HR can lag on intervals; judge those by pace and effort.`, actions: [] };
  // default overview
  const wk = currentWeek(plan), comp = completion(plan);
  return { text: `Here’s where you are, ${p.name}:\n\n• ${wk ? `Week ${wk.index} of ${plan.weeks.length} — **${wk.phase}** phase, ~${wk.targetKm} km planned.` : 'No active plan week.'}\n• Last week you ran **${last.toFixed(1)} km**; 3-week average ${prev.toFixed(1)} km.\n• Plan completion: ${comp.rate == null ? 'nothing due yet' : Math.round(comp.rate * 100) + '%'}.\n• Easy pace ${rng(P.easy)}, threshold ${rng(P.threshold)}.\n\nAsk me about pacing, a session, long runs, taper, fuelling, niggles — or to adjust your plan.`, actions: [] };
}

// ---------- Claude API coach ----------
async function claudeReply(q, s) {
  const { coachKey, coachModel } = s.settings;
  const system = `You are GPFitness Coach, an expert, warm and practical running coach inside a training app. Use the athlete data below to personalise every answer. Be concise (under 220 words), use short bullets where helpful, and give specific paces from their training paces. Prioritise injury prevention and sensible recovery; advise seeing a professional for sharp or persistent pain. When it would genuinely help, offer app actions by ending your reply with tokens on their own line, chosen only from: [[ease_week]] [[reschedule_missed]] [[rebuild_plan]] [[skip_today]] [[open_race]] [[open_prefs]].\n\nATHLETE DATA\n${coachContext(s)}`;
  const history = s.coachChat.filter(m => !m.text.startsWith('✅')).slice(-12).map(m => ({ role: m.role, content: m.text }));
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': coachKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model: coachModel || 'claude-sonnet-5-5', max_tokens: 700, system, messages: [...history, { role: 'user', content: q }] }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(res.status === 401 ? 'Your API key was rejected — check it in Settings.' : body?.error?.message || `Coach service error (${res.status}).`);
  }
  const data = await res.json();
  let text = (data.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
  const actions = [...text.matchAll(/\[\[(\w+)\]\]/g)].map(m => m[1]).filter(a => ACTIONS[a]);
  text = text.replace(/\[\[\w+\]\]/g, '').trim();
  return { text, actions };
}

const md = t => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

export const coach = {
  tab: 'explore',
  render() {
    const s = store.get(), chat = s.coachChat;
    const usingAI = !!s.settings.coachKey;
    return `<div class="screen">
      <div class="topbar"><button class="iconbtn" onclick="history.back()">${icon('back')}</button><div class="grow"><h2>Coach</h2><div class="small muted">${usingAI ? 'AI coach · knows your training' : 'Built-in coach · uses your training data'}</div></div>
        ${chat.length ? `<button class="iconbtn" id="clear" aria-label="Clear chat">${icon('trash', 18)}</button>` : ''}</div>
      <div class="chat" id="chat">
        <div class="msg ai">Hi ${esc(s.profile.name)} 👋 I’m your coach. I can see your plan, recent runs and paces. What would you like to know?${usingAI ? '' : '\n\n<span class="small muted">Tip: add an Anthropic API key in Settings → AI coach for free-form AI answers.</span>'}</div>
        ${chat.map(m => `<div class="msg ${m.role === 'user' ? 'me' : 'ai'}">${md(m.text)}${m.actions?.length ? `<div class="acts">${m.actions.map(a => `<button class="btn sm ${a.startsWith('open') ? 'ghost' : 'blue'}" data-act="${a}">${ACTIONS[a][0]}</button>`).join('')}</div>` : ''}</div>`).join('')}
        ${busy ? '<div class="msg ai typing"><span></span><span></span><span></span></div>' : ''}
      </div>
      <div class="composer-wrap" style="position:fixed;left:0;right:0;bottom:calc(var(--safe-b) + 150px);z-index:24;pointer-events:none"><div style="max-width:560px;margin:0 auto;padding:0 18px;pointer-events:auto"><div class="suggest">${SUGGEST.map(q => `<button data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div></div></div>
      <form class="composer" id="cf"><input id="ci" placeholder="Ask your coach…" autocomplete="off" ${busy ? 'disabled' : ''}><button aria-label="Send" ${busy ? 'disabled' : ''}>${icon('send', 18)}</button></form>
    </div>`;
  },
  mount(root) {
    const chat = $('#chat', root);
    chat.style.paddingBottom = '150px';
    window.scrollTo(0, document.body.scrollHeight);
    const send = async q => {
      q = q.trim(); if (!q || busy) return;
      store.update(s => { s.coachChat.push({ role: 'user', text: q, at: Date.now() }); if (s.coachChat.length > 80) s.coachChat.splice(0, s.coachChat.length - 80); });
      busy = true; rerender();
      const s = store.get();
      let reply;
      try {
        reply = s.settings.coachKey ? await claudeReply(q, s) : await new Promise(r => setTimeout(() => r(localReply(q, s)), 500));
      } catch (e) {
        const fb = localReply(q, s);
        reply = { text: `⚠️ ${e.message} Here’s my built-in answer instead:\n\n${fb.text}`, actions: fb.actions };
      }
      busy = false;
      store.update(st => st.coachChat.push({ role: 'assistant', text: reply.text, actions: reply.actions, at: Date.now() }));
      if (location.hash.startsWith('#/coach')) rerender();
    };
    $('#cf', root).onsubmit = e => { e.preventDefault(); const i = $('#ci', root); const v = i.value; i.value = ''; send(v); };
    root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => send(b.dataset.q));
    root.querySelectorAll('[data-act]').forEach(b => b.onclick = () => runAction(b.dataset.act));
    const c = $('#clear', root); if (c) c.onclick = () => { store.update(s => { s.coachChat = []; }); rerender(); };
  },
};
void mondayOf; void iso; void TYPE_META; void addDays; void parseISO; void RACE_DIST;
