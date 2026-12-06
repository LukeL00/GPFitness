// Persistence and on-device accounts. Everything lives in localStorage, keyed per user.

const USERS = 'gpf:users', SESSION = 'gpf:session', DATA = id => `gpf:data:${id}`;
const enc = new TextEncoder();
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));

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

async function hashPassword(password, salt) {
  if (crypto?.subtle) {
    const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
    return b64(bits);
  }
  // Fallback for insecure contexts (file://): simple non-cryptographic hash.
  let h = 0; for (const c of salt + password) h = (h * 31 + c.charCodeAt(0)) | 0; return 'x' + h;
}
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

export const auth = {
  users: () => readJSON(USERS, []),
  current() {
    const s = readJSON(SESSION, null);
    return s && this.users().find(u => u.id === s.id) || null;
  },
  async signUp({ name, email, password }) {
    email = (email || '').trim().toLowerCase();
    if (!name?.trim()) throw new Error('Please enter your name.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new Error('Please enter a valid email address.');
    if ((password || '').length < 6) throw new Error('Password must be at least 6 characters.');
    const users = this.users();
    if (users.some(u => u.email === email)) throw new Error('An account with that email already exists on this device. Try logging in.');
    const salt = newId();
    const user = { id: newId(), name: name.trim(), email, salt, hash: await hashPassword(password, salt), created: new Date().toISOString() };
    users.push(user); writeJSON(USERS, users);
    writeJSON(SESSION, { id: user.id, at: Date.now() });
    writeJSON(DATA(user.id), emptyData(user.name));
    return user;
  },
  async logIn({ email, password }) {
    email = (email || '').trim().toLowerCase();
    const u = this.users().find(x => x.email === email);
    if (!u || (await hashPassword(password || '', u.salt)) !== u.hash) throw new Error('Email or password is incorrect.');
    writeJSON(SESSION, { id: u.id, at: Date.now() });
    return u;
  },
  async changePassword(oldPw, newPw) {
    const u = this.current();
    if ((await hashPassword(oldPw, u.salt)) !== u.hash) throw new Error('Current password is incorrect.');
    if ((newPw || '').length < 6) throw new Error('New password must be at least 6 characters.');
    const users = this.users(); const me = users.find(x => x.id === u.id);
    me.salt = newId(); me.hash = await hashPassword(newPw, me.salt); writeJSON(USERS, users);
  },
  logOut() { localStorage.removeItem(SESSION); },
  deleteAccount() {
    const u = this.current(); if (!u) return;
    writeJSON(USERS, this.users().filter(x => x.id !== u.id));
    localStorage.removeItem(DATA(u.id)); localStorage.removeItem(SESSION);
  },
};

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
    state = readJSON(DATA(userId), null) || emptyData('Runner');
    const d = emptyData(state.profile?.name || 'Runner');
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
