import { auth, store } from './store.js';
import { setRenderer } from './nav.js';
import { icon, setUnitsSource, toast, todayISO } from './ui.js';
import { welcome, login, signup, onboarding } from './screens/onboarding.js';
import { home, todaysWorkout } from './screens/home.js';
import { planScreen, workoutScreen } from './screens/plan.js';
import { tracker, manual, activity } from './screens/run.js';
import { progress, historyScreen } from './screens/progress.js';
import { explore, libraryDetail } from './screens/explore.js';
import { coach } from './screens/coach.js';
import { race } from './screens/race.js';
import { profile, editProfile, prefs, devices, notifications, coachSettings, subscription, showNotification } from './screens/profile.js';

const ROUTES = [
  ['/welcome', welcome, true], ['/login', login, true], ['/signup', signup, true],
  ['/onboarding', onboarding], ['/home', home], ['/plan', planScreen], ['/workout/:id', workoutScreen],
  ['/run', tracker], ['/run/:wid', tracker], ['/manual', manual], ['/manual/:wid', manual], ['/activity/:id', activity],
  ['/progress', progress], ['/history', historyScreen], ['/explore', explore], ['/library/:id', libraryDetail],
  ['/coach', coach], ['/race', race], ['/profile', profile], ['/profile/edit', editProfile], ['/prefs', prefs],
  ['/devices', devices], ['/notifications', notifications], ['/coach-settings', coachSettings], ['/subscription', subscription],
];
const TABS = [['home', 'Home', '#/home'], ['plan', 'Plan', '#/plan'], ['explore', 'Explore', '#/explore'], ['progress', 'Progress', '#/progress'], ['profile', 'Profile', '#/profile']];

const app = document.getElementById('app');
const nav = document.getElementById('tabs');
nav.innerHTML = TABS.map(([k, l, h]) => `<a href="${h}" data-tab="${k}">${icon(k, 22)}<span>${l}</span></a>`).join('');
setUnitsSource(() => store.get()?.profile?.units || 'km');

function match(path) {
  for (const [pat, screen, pub] of ROUTES) {
    const pp = pat.split('/'), xp = path.split('/');
    if (pp.length !== xp.length) continue;
    const params = {};
    if (pp.every((seg, i) => seg.startsWith(':') ? (params[seg.slice(1)] = decodeURIComponent(xp[i]), true) : seg === xp[i])) return { screen, params, pub };
  }
  return null;
}

let current = null;
function render() {
  const path = (location.hash.slice(1) || '/home').split('?')[0];
  const user = auth.current();
  if (user && (!store.get() || store.get() === null)) store.load(user.id);
  let m = match(path);
  if (!m) { location.replace('#/home'); return; }
  if (!user && !m.pub) { location.replace('#/welcome'); return; }
  if (user && m.pub) { location.replace('#/home'); return; }
  if (user && !store.get().profile.onboarded && m.screen !== onboarding) { location.replace('#/onboarding'); return; }
  if (current?.unmount && current !== m.screen) { try { current.unmount(); } catch { /* ignore */ } }
  current = m.screen;
  try {
    app.innerHTML = m.screen.render(m.params);
    app.classList.toggle('full', !!m.screen.full);
    nav.classList.toggle('hide', m.screen.tabs === false);
    nav.querySelectorAll('a').forEach(a => a.classList.toggle('on', a.dataset.tab === m.screen.tab));
    m.screen.mount && m.screen.mount(app, m.params);
  } catch (e) {
    console.error(e);
    app.innerHTML = `<div class="card empty" style="margin-top:40px"><div class="em">😵</div><h3>Something went wrong</h3><p class="muted">${String(e.message || e).replace(/</g, '&lt;')}</p><a class="btn" href="#/home" onclick="setTimeout(()=>location.reload(),50)">Back to home</a></div>`;
  }
}
setRenderer(() => { const y = scrollY; render(); scrollTo(0, y); });

let lastPath = null;
window.addEventListener('hashchange', () => {
  const p = location.hash.split('?')[0];
  render();
  if (p !== lastPath && !p.startsWith('#/coach')) scrollTo(0, 0);
  lastPath = p;
});

// Tap-to-reveal chart tooltips
const tip = document.createElement('div'); tip.id = 'tip'; document.body.appendChild(tip);
let tipT;
document.addEventListener('click', e => {
  const t = e.target.closest('[data-tip]');
  if (!t) { tip.classList.remove('show'); return; }
  const r = t.getBoundingClientRect();
  tip.textContent = t.dataset.tip;
  tip.style.left = Math.max(80, Math.min(innerWidth - 80, r.left + r.width / 2)) + 'px';
  tip.style.top = r.top + 'px';
  tip.classList.add('show');
  clearTimeout(tipT); tipT = setTimeout(() => tip.classList.remove('show'), 2500);
});
window.addEventListener('scroll', () => tip.classList.remove('show'), { passive: true });

window.addEventListener('error', e => { if (e.message && !/ResizeObserver/.test(e.message)) toast('Something went wrong: ' + e.message, 'err'); });
window.addEventListener('unhandledrejection', e => toast(e.reason?.message || 'Something went wrong.', 'err'));

// Boot
const u = auth.current();
if (u) store.load(u.id);
render();
lastPath = location.hash.split('?')[0];

// Reminder: shown on open after the reminder time if today's run isn't done.
(function remind() {
  const s = u && store.get(); if (!s || !s.settings.notifications || !('Notification' in window) || Notification.permission !== 'granted') return;
  const key = 'gpf:reminded'; if (localStorage.getItem(key) === todayISO()) return;
  const [h, m] = s.settings.reminderTime.split(':').map(Number), now = new Date();
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return;
  const w = todaysWorkout(s.plan); if (!w || w.status !== 'planned') return;
  localStorage.setItem(key, todayISO());
  showNotification(`Today: ${w.name}`, `${w.distanceKm ? w.distanceKm + ' km · ' : ''}${w.durationMin} min. You’ve got this.`);
})();

if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('./sw.js').catch(() => {});
