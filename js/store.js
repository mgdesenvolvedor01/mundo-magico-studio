/**
 * Armazenamento. A tela só conhece este módulo; troque os adaptadores
 * abaixo para usar outro backend.
 *   nuvem: dados privados da conta de quem usa (db + assets do artefato)
 *   local: IndexedDB deste navegador, quando a nuvem não está disponível
 */
import { SAMPLES } from './config.js';
import { clone, uid } from './util.js';

function idb() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('mundo-magico-studio', 1);
    r.onupgradeneeded = () => { r.result.createObjectStore('projects', { keyPath: 'id' }); r.result.createObjectStore('media'); };
    r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error);
  });
}
const req = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });

async function localAdapter() {
  const db = await idb(); const st = (n, m = 'readonly') => db.transaction(n, m).objectStore(n);
  return {
    kind: 'local', label: 'Salvo neste aparelho',
    list: () => req(st('projects').getAll()),
    put: (p) => req(st('projects', 'readwrite').put(p)),
    del: (id) => req(st('projects', 'readwrite').delete(id)),
    upload: async (file) => { const id = uid('m'); await req(st('media', 'readwrite').put(file, id)); return { id }; },
    url: async (id) => { const b = await req(st('media').get(id)); return b ? URL.createObjectURL(b) : null; },
    blob: (id) => req(st('media').get(id)),
    // Usados pela sincronização, que mantém o mesmo id nos dois aparelhos.
    putMedia: (id, b) => req(st('media', 'readwrite').put(b, id)), keys: () => req(st('media').getAllKeys()),
  };
}
function memoryAdapter() {
  const p = new Map(), m = new Map();
  return { kind: 'memory', label: 'Não será salvo ao fechar', list: async () => [...p.values()], put: async (x) => { p.set(x.id, clone(x)); }, del: async (id) => { p.delete(id); },
    upload: async (f) => { const id = uid('m'); m.set(id, f); return { id }; }, url: async (id) => m.has(id) ? URL.createObjectURL(m.get(id)) : null, blob: async (id) => m.get(id) };
}
async function cloudAdapter() {
  if (!window.claude?.use) return null;
  const all = Promise.all(['db', 'assets', 'user'].map((n) => window.claude.use(n)));
  const got = await Promise.race([all, new Promise((r) => setTimeout(() => r(null), 10000))]);
  if (!got || got.some((x) => !x)) return null;
  const [db, assets, user] = got; const me = await user.id(); if (!me) return null;
  const col = db.collection('data/users/' + me);
  return {
    kind: 'cloud', label: 'Salvo na sua conta',
    list: async () => (await col.get()).docs.map((d) => clone(d.data())).filter((x) => x && x.id),
    put: (p) => db.doc(`data/users/${me}/${p.id}`).set(p),
    del: (id) => db.doc(`data/users/${me}/${id}`).delete(),
    upload: async (f) => { const a = await assets.upload(f); return { id: a.id }; },
    url: async (id) => '/_blob/' + id,
    blob: async (id) => { const r = await fetch('/_blob/' + id); if (!r.ok) throw new Error('mídia'); return r.blob(); },
  };
}

const listeners = new Set();
export const store = {
  adapter: null, projects: [], ready: null, failed: '',
  on(f) { listeners.add(f); return () => listeners.delete(f); },
  emit(why) { listeners.forEach((f) => f(why)); },
  boot() {
    this.projects = SAMPLES.map(clone);
    this.ready = (async () => {
      let a = null;
      try { a = await cloudAdapter(); } catch (e) { console.warn('nuvem indisponível', e); }
      if (!a) try { a = await localAdapter(); } catch { a = memoryAdapter(); }
      let rows = [];
      try { rows = await a.list(); } catch (e) { console.warn(e); this.failed = 'Não consegui ler seus projetos salvos. Recarregue a página para tentar de novo.'; }
      this.adapter = a;
      const seen = new Set(rows.map((r) => r.id));
      const pend = this.projects.filter((p) => p.touched && !seen.has(p.id));
      this.projects = [...rows, ...pend, ...SAMPLES.filter((s) => !seen.has(s.id) && !pend.some((p) => p.id === s.id)).map(clone)];
      this.emit('ready');
    })();
    return this.ready;
  },
  list() { return this.projects.filter((p) => !p.deleted).sort((a, b) => b.updatedAt - a.updatedAt); },
  get(id) { return this.projects.find((p) => p.id === id && !p.deleted); },
  byPiece(pid) { for (const p of this.projects) { if (p.deleted) continue; const piece = p.pieces?.find((x) => x.id === pid); if (piece) return { project: p, piece }; } return null; },
  queue: new Map(), busy: new Map(),
  /** Grava o projeto. Uma escrita por vez por documento; a última sempre vence. */
  async save(p, { touch = true } = {}) {
    if (touch) p.updatedAt = Date.now();
    p.touched = true;
    const i = this.projects.findIndex((x) => x.id === p.id); if (i < 0) this.projects.unshift(p); else this.projects[i] = p;
    this.queue.set(p.id, clone(p));
    if (this.busy.get(p.id)) return this.busy.get(p.id);
    const work = (async () => {
      await this.ready;
      while (this.queue.has(p.id)) {
        const doc = this.queue.get(p.id); this.queue.delete(p.id); this.emit('saving');
        try { await this.adapter.put(doc); this.failed = ''; this.emit('saved'); }
        catch (e) { console.warn(e); this.failed = 'A última alteração não foi salva.'; this.emit('failed'); }
      }
    })().finally(() => this.busy.delete(p.id));
    this.busy.set(p.id, work); return work;
  },
  async remove(p) {
    if (p.sample) return this.save({ id: p.id, deleted: true, updatedAt: Date.now() });
    this.onremove?.(p.id); await this.drop(p.id); this.emit('removed');
  },
  /** Tira só deste aparelho. */
  async drop(id) { this.projects = this.projects.filter((x) => x.id !== id); await this.busy.get(id); await this.ready; await this.adapter.del(id); },
  async upload(file) { await this.ready; return this.adapter.upload(file); },
  /** Arquivo original, usado no som do vídeo e no backup. */
  async mediaBlob(m) { if (m.url) return (await fetch(m.url)).blob(); await this.ready; return this.adapter.blob(m.id); },
  async mediaUrl(m) { if (m.url) return m.url; await this.ready; return this.adapter.url(m.id); },
};
