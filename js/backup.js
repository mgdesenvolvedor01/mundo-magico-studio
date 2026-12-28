// Backup em um arquivo só: campanhas, fotos e vídeos. Serve para levar tudo de um aparelho a outro.
import { $, toast, plural, clone } from './util.js';
import { store } from './store.js';
import { hydrate } from './compose.js';
import { save } from './exporter.js';

const say = (t) => { const e = $('#bk-st'); if (e) e.textContent = t; };
const b64 = (b) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(r.error); r.readAsDataURL(b); });
const unb64 = (s) => { const m = /^data:((?:image|video)\/[\w.+-]+)[^,]*;base64,(.*)$/s.exec(s); if (!m) return null; const t = atob(m[2]), u = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) u[i] = t.charCodeAt(i); return new Blob([u], { type: m[1] }); };

export async function makeBackup() {
  await store.ready; const ps = store.list().filter((p) => !p.sample || p.touched).map((p) => { const c = clone(hydrate(p)); delete c.antes; return c; }), media = new Map(), lost = [];
  for (const p of ps) for (const m of p.media) if (!m.url) media.set(m.id, m);
  // Primeira linha: campanhas e a posição de cada mídia. Depois, uma mídia por linha. Assim nada precisa caber inteiro na memória.
  const parts = [], index = {}; let n = 0, pos = 0;
  for (const [id, m] of media) { say(`Guardando ${++n} de ${media.size}…`); try { const f = await store.mediaBlob(m); if (!f) throw 0; const line = new Blob([await b64(f), '\n']); index[id] = [pos, line.size - 1]; pos += line.size; parts.push(line); } catch { lost.push(m.name); } }
  return { blob: new Blob([JSON.stringify({ app: 'mundo-magico-studio', v: 1, projects: ps, media: index }), '\n', ...parts], { type: 'application/json' }), count: ps.length, lost };
}
async function header(file) {
  const parts = []; for (let i = 0; i < Math.min(file.size, 64e6); i += 1e6) { const u = new Uint8Array(await file.slice(i, i + 1e6).arrayBuffer()), k = u.indexOf(10); parts.push(k < 0 ? u : u.subarray(0, k)); if (k >= 0) return { d: JSON.parse(await new Blob(parts).text()), base: i + k + 1 }; }
  throw 0;
}
export async function readBackup(file) {
  let d, base; try { ({ d, base } = await header(file)); } catch { throw new Error('Este arquivo não é um backup do Mundo Mágico Studio.'); }
  if (d?.app !== 'mundo-magico-studio' || !Array.isArray(d.projects)) throw new Error('Este arquivo não é um backup do Mundo Mágico Studio.');
  await store.ready; let added = 0, kept = 0; const map = new Map();
  for (const p of d.projects) {
    if (!p?.id || !p.brief || !Array.isArray(p.media) || !Array.isArray(p.pieces)) continue;
    const old = store.get(p.id); if (old && (!old.sample || old.touched) && old.updatedAt >= p.updatedAt) { kept++; continue; }
    for (const m of p.media) if (!m.url && !map.has(m.id)) { say(`Abrindo ${m.name}…`); const at = d.media?.[m.id], b = Array.isArray(at) && unb64(await file.slice(base + at[0], base + at[0] + at[1]).text()); if (b) map.set(m.id, (await store.upload(new File([b], m.name, { type: b.type }))).id); }
    let s = JSON.stringify(p); for (const [a, b] of map) s = s.split(JSON.stringify(a)).join(JSON.stringify(b));
    await store.save(JSON.parse(s), { touch: false }); if (store.failed) throw new Error('Não consegui salvar neste aparelho. Veja se há espaço livre.'); added++;
  }
  return { added, kept };
}
let busy = false;
const guard = async (f) => { if (busy) return; busy = true; try { await f(); } catch (e) { say(''); toast(e.code === 'declined' ? 'Você cancelou o download.' : e.message && !e.code ? e.message : 'Não consegui baixar o backup nesta visualização.'); } finally { busy = false; } };
export const backupActions = {
  bkexport: () => guard(async () => { const { blob, count, lost } = await makeBackup(); if (!count) { say('Você ainda não tem campanhas para guardar.'); return; } const d = new Date(), z = (n) => String(n).padStart(2, '0'); await save(`mundo-magico-backup-${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}.json`, blob); say(`Backup com ${plural(count, 'campanha', 'campanhas')} (${(blob.size / 1048576).toFixed(1).replace('.', ',')} MB).${lost.length ? ` Não consegui incluir: ${lost.join(', ')}.` : ''}`); }),
  bkimport: (file) => guard(async () => { const { added, kept } = await readBackup(file); say(`${plural(added, 'campanha adicionada', 'campanhas adicionadas')}.${kept ? ` ${plural(kept, 'já estava atualizada', 'já estavam atualizadas')} aqui.` : ''}`); }),
};
