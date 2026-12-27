/* One set of calls, two databases: Firestore when config.js has the settings, a pretend one in this browser when it does not. */
import cfg from './config.js';
export const practice = !cfg.firebase;
export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

async function live() {
  const F = await import('./vendor/firebase.js'), app = F.initializeApp(cfg.firebase), auth = F.getAuth(app);
  const db = F.initializeFirestore(app, { localCache: F.persistentLocalCache({ tabManager: F.persistentMultipleTabManager() }) }); // keeps working in the walk-in cooler
  return {
    onUser: cb => F.onAuthStateChanged(auth, async u => {
      if (!u) return cb(null);
      try { const s = await F.getDoc(F.doc(db, 'users', u.uid)), d = s.exists() && s.data(); cb(d && d.active ? { uid: u.uid, name: d.name || u.email, stores: d.stores || [], role: d.role } : { uid: u.uid, blocked: true }); } catch (e) { cb({ uid: u.uid, blocked: true }); }
    }),
    signIn: (e, p) => F.signInWithEmailAndPassword(auth, e, p), signOut: () => F.signOut(auth), reset: e => F.sendPasswordResetEmail(auth, e),
    async catalog(store) { const s = await F.getDocs(F.collection(db, 'catalog', store, 'parts')); if (s.empty) return { items: [] }; const p = s.docs.map(d => d.data()).sort((a, b) => a.n - b.n); return { items: p.flatMap(x => JSON.parse(x.items)), updated: p[0].updated }; },
    watch: (store, cb, bad) => F.onSnapshot(F.query(F.collection(db, 'changes'), F.where('store', '==', store), F.where('status', '==', 'open')), { includeMetadataChanges: true }, s => cb(s.docs.map(d => ({ id: d.id, ...d.data({ serverTimestamps: 'estimate' }), at: d.data({ serverTimestamps: 'estimate' }).at?.toMillis?.() || Date.now(), waiting: d.metadata.hasPendingWrites }))), bad),
    add(c) { F.addDoc(F.collection(db, 'changes'), { ...c, by: auth.currentUser.uid, at: F.serverTimestamp(), day: localDay(), status: 'open', usedNote: '' }).catch(e => dispatchEvent(new CustomEvent('dberror', { detail: e }))); return Promise.resolve(); }, // saved on the phone at once, sent when there is signal
    cancel: id => { F.updateDoc(F.doc(db, 'changes', id), { status: 'cancelled' }).catch(e => dispatchEvent(new CustomEvent('dberror', { detail: e }))); return Promise.resolve(); }
  };
}

function pretend() {
  const K = 'storder.practice.v1', U = 'storder.practice.user', get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch (e) { return d; } }, put = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  const people = { 'owner@example.com': { uid: 'u1', name: 'Owner', role: 'admin', stores: ['76', '73', '74', '75'] }, 'clerk@example.com': { uid: 'u2', name: 'Store clerk', role: 'staff', stores: ['76'] } };
  let rows = get(K, []), user = people[get(U)] || null, uc, w; const tell = () => w && w.cb(rows.filter(r => r.store === w.store && r.status === 'open'));
  return {
    onUser(cb) { uc = cb; cb(user); },
    async signIn(e) { const u = people[e.trim().toLowerCase()]; if (!u) throw { code: 'auth/invalid-credential' }; user = u; put(U, e.trim().toLowerCase()); uc(u); },
    async signOut() { user = null; put(U, null); uc(null); }, async reset() {},
    async catalog(s) { const r = await fetch(`items_${s}.json`); if (!r.ok) throw Error('items'); return r.json(); },
    watch(store, cb) { w = { store, cb }; tell(); return () => { w = null; }; },
    async add(c) { rows.push({ id: 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), ...c, by: user.uid, at: Date.now(), day: localDay(), status: 'open', usedNote: '' }); put(K, rows); tell(); },
    async cancel(id) { rows = rows.map(r => r.id === id ? { ...r, status: 'cancelled' } : r); put(K, rows); tell(); }
  };
}
export const connect = () => practice ? pretend() : live();
