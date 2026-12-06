// Persistence for the single on-device profile.

// Single-user app: one profile on this device, no login.
const DATA = id => `gpf:data:${id}`;
const ME = 'gpf:me';

function readJSON(key, fallback) {
  try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
}
function writeJSON(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); return true; }
  catch (e) {
    if (e && (e.name === 'QuotaExceededError' || e.code === 22)) throw new Error('Storage is full. Export a backup and delete some old GPS routes.');
    throw new Error('Could not save — your browser is blocking storage (private mode?).');
  }
}
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

// Which storage slot holds this device's data. Reuses data from the earlier account-based version if present.
export function localId() {
  let id = localStorage.getItem(ME);
  if (!id) {
    const session = readJSON('gpf:session', null), users = readJSON('gpf:users', []);
    id = session?.id || users[0]?.id || 'me';
    try { localStorage.setItem(ME, id); localStorage.removeItem('gpf:session'); localStorage.removeItem('gpf:users'); } catch { /* ignore */ }
  }
  return id;
}
export function resetAll() {
  const id = localId();
  localStorage.removeItem(DATA(id));
  localStorage.removeItem('gpf:active-run');
  store.load(id);
}

export function emptyData(name) {
  return {
    version: 1,
    profile: { name, onboarded: false, units: 'km' },
    plan: null,
    runs: [],
    settings: { notifications: false, reminderTime: '07:00', coachKey: '', coachModel: 'claude-sonnet-5-5', splitUnit: 'km' },
    raceChecklist: {},
    coachChat: [],
    devices: { garminImported: false },
  };
}

// Reactive-ish store for the signed-in user.
let state = null, uid = null;
const listeners = new Set();
export const store = {
  load(userId) {
    uid = userId;
    state = readJSON(DATA(userId), null) || emptyData('');
    const d = emptyData(state.profile?.name || '');
    for (const k of Object.keys(d)) if (state[k] === undefined) state[k] = d[k];
    state.settings = { ...d.settings, ...state.settings };
    return state;
  },
  get: () => state,
  save() { if (uid) writeJSON(DATA(uid), state); listeners.forEach(f => f(state)); },
  update(fn) { fn(state); this.save(); },
  subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
  exportJSON() { return JSON.stringify({ app: 'GPFitness', exported: new Date().toISOString(), data: state }, null, 1); },
  importJSON(text) {
    const obj = JSON.parse(text);
    const data = obj.data || obj;
    if (!data.profile || !Array.isArray(data.runs)) throw new Error('That file isn’t a GPFitness backup.');
    const d = emptyData(data.profile.name);
    state = { ...d, ...data, settings: { ...d.settings, ...data.settings } };
    this.save();
  },
};
export { newId };
