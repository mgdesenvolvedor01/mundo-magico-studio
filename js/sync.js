/**
 * Sincronização entre aparelhos (só no app publicado). Cada aparelho guarda tudo no IndexedDB e troca com a nuvem.
 * O código do grupo gera duas chaves: uma identifica o grupo no servidor, a outra cifra campanhas e fotos aqui, antes do envio.
 */
import { store } from './store.js';
import { clone, uid, plural } from './util.js';
import { forget } from './media.js';

export const ENDPOINT = 'https://drhrtcteduoxgiaxfmur.supabase.co/functions/v1/sync';
const KEY = 'mms.sync', MAX_FILE = 49e6, te = new TextEncoder(), td = new TextDecoder();
const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); };
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
const url64 = (u) => b64(u).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
/** Tira espaços e o começo do link, se a pessoa colou o endereço inteiro. */
export const cleanCode = (s) => { const c = String(s || '').trim().replace(/^.*#sync-/, ''); return /^[\w-]{27}$/.test(c) ? c : ''; };

/** st: { code, base: { id: updatedAt já igual na nuvem }, gone: [ids excluídos aqui] } */
let st = null, keys = null, running = null, again = false, timer = 0;
try { st = JSON.parse(localStorage.getItem(KEY)); } catch { }
if (st && !cleanCode(st.code)) st = null;
const keep = () => { try { st ? localStorage.setItem(KEY, JSON.stringify(st)) : localStorage.removeItem(KEY); } catch { } };

async function derive(code) {
  const root = await crypto.subtle.importKey('raw', te.encode(code), 'HKDF', false, ['deriveBits', 'deriveKey']), alg = (info) => ({ name: 'HKDF', hash: 'SHA-256', salt: te.encode('mundo-magico-studio'), info: te.encode(info) });
  return { code, auth: url64(new Uint8Array(await crypto.subtle.deriveBits(alg('auth'), root, 256))), enc: await crypto.subtle.deriveKey(alg('enc'), root, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']) };
}
// O nome (id) entra na conta da cifra: um pacote não pode ser trocado por outro.
async function seal(data, name) { const iv = crypto.getRandomValues(new Uint8Array(12)), c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: te.encode(name) }, keys.enc, data)), out = new Uint8Array(12 + c.length); out.set(iv); out.set(c, 12); return out; }
const open = async (u, name) => new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: te.encode(name) }, keys.enc, u.subarray(12)));

const fail = (code) => Object.assign(new Error(({ key: 'Este código não vale mais. Ligue de novo com o código de outro aparelho.', full: 'A nuvem do estúdio já está com todos os grupos ocupados.', quota: 'A nuvem grátis encheu. Exclua campanhas antigas com muitas fotos ou vídeos.', net: navigator.onLine === false ? 'Sem internet. Sincronizo quando ela voltar.' : 'A nuvem não respondeu. Tento de novo daqui a pouco.' })[code] || 'A sincronização falhou. Tento de novo daqui a pouco.'), { code });
async function call(op, body = {}, k = keys) {
  let r; try { r = await fetch(ENDPOINT, { method: 'POST', headers: { 'content-type': 'application/json', 'x-sync-key': k.auth }, body: JSON.stringify({ op, ...body }), signal: AbortSignal.timeout(60000) }); } catch { throw fail('net'); }
  if (!r.ok) throw fail((await r.json().catch(() => ({}))).error); return r.json();
}

export const sync = {
  available: !window.claude && !!ENDPOINT && !!globalThis.crypto?.subtle,
  state: 'off', text: '', bytes: 0,
  /** Telas dizem aqui se dá para trocar uma campanha agora (não durante uma edição). */
  free: () => true, changed() { },
  get code() { return st?.code || ''; }, get link() { return st ? location.origin + location.pathname + '#sync-' + st.code : ''; },
  set(state, text) { this.state = state; this.text = text; store.emit('sync'); },
  async connect(code) {
    await store.ready; if (store.adapter.kind !== 'local') throw new Error('Este navegador não está guardando as campanhas (janela anônima?). Abra em uma janela normal.');
    const made = !code, c = code || url64(crypto.getRandomValues(new Uint8Array(20))), k = await derive(c);
    await call(made ? 'create' : 'list', {}, k); await running?.catch(() => { }); st = { code: c, base: {}, gone: [] }; keys = k; keep(); return this.now();
  },
  async disconnect(wipe) { clearTimeout(timer); await running?.catch(() => { }); if (wipe) { keys ||= await derive(st.code); await call('wipe'); } st = keys = null; keep(); this.set('off', ''); },
  soon(ms = 4000) { if (!st || !this.available) return; clearTimeout(timer); timer = setTimeout(() => this.now(), ms); },
  now() {
    if (!st || !this.available) return Promise.resolve(); if (running) { again = true; return running; } clearTimeout(timer);
    const go = () => round().then((r) => this.set('ok', r), (e) => { console.warn(e); this.set(e.code === 'net' ? 'wait' : 'error', e.code ? e.message : 'A sincronização falhou. Tento de novo daqui a pouco.'); });
    this.set('busy', 'Sincronizando…');
    return running = (navigator.locks ? navigator.locks.request('mms-sync', go) : go()).finally(() => { running = null; if (again) { again = false; this.soon(1000); } });
  },
  start() {
    if (!this.available) return;
    store.on((w) => { if (w === 'saved' || w === 'removed') this.soon(); });
    store.onremove = (id) => { if (st && !st.gone.includes(id)) { st.gone.push(id); keep(); } };
    const wake = () => { if (document.visibilityState === 'visible') this.soon(300); };
    document.addEventListener('visibilitychange', wake); addEventListener('online', wake); setInterval(wake, 60000); store.ready.then(wake);
  },
};

const ids = (p) => [...new Set((p.media || []).filter((m) => !m.url).map((m) => m.id))];
const mine = (p) => !p.sample || p.touched || p.deleted;
async function round() {
  await store.ready; if (store.failed || store.adapter.kind !== 'local') throw new Error('armazenamento'); keys = keys?.code === st.code ? keys : await derive(st.code);
  const s = st; let L = await call('list'), touched = false, waiting = 0; const big = new Set();
  const remote = new Map(L.docs.map((d) => [d.id, d])), need = [], push = [], copies = [];
  for (const d of L.docs) {
    const p = store.projects.find((x) => x.id === d.id && mine(x)), b = s.base[d.id];
    if (!p) { if (s.gone.includes(d.id) && d.updated_at === b) { if (!d.deleted) push.push({ id: d.id, prev: d.updated_at, deleted: true }); } else if (!d.deleted) need.push(d); else s.base[d.id] = d.updated_at; continue; }
    if (p.updatedAt === d.updated_at) { s.base[d.id] = d.updated_at; continue; }
    const here = p.updatedAt !== b, there = d.updated_at !== b;
    if (d.deleted) { if (here) push.push({ p, prev: d.updated_at }); else need.push(d); }
    else if (here && there) { if (p.updatedAt > d.updated_at) { copies.push(d); push.push({ p, prev: d.updated_at }); } else { if (store.get(p.id)) copies.push(p); need.push(d); } }
    else if (there) need.push(d); else push.push({ p, prev: d.updated_at });
  }
  for (const p of store.projects) if (mine(p) && !remote.has(p.id)) push.push({ p, prev: null });
  // Excluída aqui, mas editada no outro aparelho depois: a edição volta, em vez de se perder.
  s.gone = s.gone.filter((id) => push.some((x) => x.deleted && x.id === id)); keep();

  const fetchDoc = async (d) => { const [r] = await call('get', { ids: [d.id] }); return { at: r.updated_at, p: JSON.parse(td.decode(await open(unb64(r.body), 'doc/' + d.id))) }; };
  const cloud = new Set(L.files), local = new Set(await store.adapter.keys());
  const down = async (list) => { for (const id of list) if (!local.has(id) && cloud.has(id)) { sync.set('busy', 'Baixando fotos e vídeos…'); const { url } = await call('download', { id }); let u; try { const r = await fetch(url); if (!r.ok) throw 0; u = new Uint8Array(await r.arrayBuffer()); } catch { throw fail('net'); } const x = await open(u, 'media/' + id), n = x[0]; await store.adapter.putMedia(id, new Blob([x.subarray(1 + n)], { type: td.decode(x.subarray(1, 1 + n)) })); local.add(id); forget(id); touched = true; } };
  const up = async (list) => { for (const id of list) if (!cloud.has(id) && local.has(id)) {
    const f = await store.adapter.blob(id); if (!f) continue; if (f.size > MAX_FILE) { big.add(id); continue; } sync.set('busy', 'Enviando fotos e vídeos…');
    const t = te.encode(f.type).slice(0, 255), raw = new Uint8Array(1 + t.length + f.size); raw[0] = t.length; raw.set(t, 1); raw.set(new Uint8Array(await f.arrayBuffer()), 1 + t.length); const x = await seal(raw, 'media/' + id);
    const { url } = await call('upload', { id, size: x.length }); let r; try { r = await fetch(url, { method: 'PUT', headers: { 'content-type': 'application/octet-stream', 'x-upsert': 'true' }, body: x }); } catch { throw fail('net'); } if (!r.ok) throw fail('server'); cloud.add(id);
  } };
  const asCopy = async (p) => { if (!p.brief || p.deleted) return; const c = clone(p); delete c.sample; delete c.antes; c.id = uid('c'); c.updatedAt = Date.now(); c.brief.produto += ' (outra versão)'; c.pieces?.forEach((x) => { x.id = uid('p'); }); await down(ids(c)); await store.save(c, { touch: false }); touched = true; push.push({ p: c, prev: null }); };

  for (const x of copies) await asCopy(x.brief ? x : (await fetchDoc(x)).p);
  for (const d of need) {
    const cur = store.projects.find((x) => x.id === d.id), was = cur?.updatedAt;
    if (cur && !sync.free(d.id)) { waiting++; continue; }
    if (d.deleted) { if (cur) { const gone = store.drop(d.id); sync.changed(d.id); await gone; touched = true; } s.base[d.id] = d.updated_at; keep(); continue; }
    const { at, p } = await fetchDoc(d); if (p?.id !== d.id) throw new Error('pacote'); await down(ids(p));
    // A pessoa pode ter mexido enquanto o arquivo baixava: nesse caso fica para a próxima rodada.
    const now = store.projects.find((x) => x.id === d.id); if (now?.updatedAt !== was || (now && !sync.free(d.id)) || s.gone.includes(d.id)) { waiting++; continue; }
    const saved = store.save(p, { touch: false }); sync.changed(d.id); await saved; if (store.failed) throw new Error('espaço'); s.base[d.id] = at; keep(); touched = true;
  }
  for (const x of push) {
    const p = x.p && clone(x.p), id = x.id || p.id, at = p ? p.updatedAt : Date.now();
    if (p) await up(ids(p));
    try { await call('put', p ? { id, prev: x.prev, updated_at: at, media: ids(p), body: b64(await seal(te.encode(JSON.stringify(p)), 'doc/' + id)) } : { id, prev: x.prev, updated_at: at, deleted: true, media: [] }); }
    catch (e) { if (e.code !== 'conflict') throw e; again = true; continue; }
    s.base[id] = at; if (!p) s.gone = s.gone.filter((g) => g !== id); keep();
  }
  // Completa fotos que ficaram para trás em uma rodada interrompida.
  for (const d of L.docs) { const p = !d.deleted && store.get(d.id); if (p && p.updatedAt === s.base[d.id]) { const l = ids(p); await down(l); await up(l.filter((id) => d.media.includes(id))); } }
  sync.bytes = L.bytes; if (touched) sync.changed(); if (waiting) again = false, sync.soon(15000);
  const z = new Date(); return `Sincronizado às ${String(z.getHours()).padStart(2, '0')}:${String(z.getMinutes()).padStart(2, '0')}.${big.size ? ` ${plural(big.size, 'arquivo passa', 'arquivos passam')} de 49 MB e não ${big.size === 1 ? 'vai' : 'vão'} para a nuvem.` : ''}`;
}
