import { $, $$, html, raw, icon, logo, toast, clone, uid } from './util.js';
import { store } from './store.js';
import { hydrate, makePiece } from './compose.js';
import { loadFonts, closeDialog, confirmBox, showRequest, copyText, fonts } from './ui.js';
import { format } from './config.js';
import { animated } from './render.js';
import { home } from './views/home.js';
import { dashboard } from './views/dashboard.js';
import { wizard, draft, loadDraft, resetDraft } from './views/wizard.js';
import { photos } from './views/photos.js';
import { project } from './views/project.js';
import { editor, latest } from './views/editor.js';
import { library } from './views/library.js';
import { integrations } from './views/integrations.js';
import { SERVICES } from './services/index.js';
import { backupActions } from './backup.js';
import { openExport, saveFile, shareFiles } from './views/export.js';
import { openLaunch, launchActions } from './views/launch.js';
import { sync, cleanCode } from './sync.js';
import { syncActions, syncStatus, askConnect } from './views/sync.js';

const NAV = [['inicio', 'Início', 'home'], ['painel', 'Painel', 'grid'], ['fotos', 'Usar minhas fotos', 'image'], ['nova', 'Nova campanha', 'plus'], ['imagens', 'Editor de imagens', 'edit'], ['videos', 'Editor de vídeos', 'film'], ['biblioteca', 'Biblioteca', 'library'], ['integracoes', 'Ajustes e backup', 'plug']];
const VIEWS = { inicio: home, painel: dashboard, nova: wizard, fotos: photos, biblioteca: library, integracoes: integrations };
let cur = null, curHash = '';

function resolve() {
  const h = location.hash.slice(1) || 'inicio';
  if (h.startsWith('projeto-')) return { v: project, a: [h.slice(8)], nav: 'painel' };
  if (h.startsWith('peca-')) { store.list().forEach(hydrate); const id = h.slice(5), f = store.byPiece(id); return { v: editor, a: [id, f && animated(f.piece) ? 'videos' : 'imagens'], nav: f && animated(f.piece) ? 'videos' : 'imagens' }; }
  if (h === 'imagens' || h === 'videos') return { v: editor, a: [latest(h === 'videos')?.id, h], nav: h };
  return { v: VIEWS[h] || home, a: [], nav: VIEWS[h] ? h : 'inicio' };
}
function route(keepScroll) {
  const r = resolve(); cur?.unmount?.(); cur = r.v; closeDialog(); document.body.classList.remove('open');
  const m = $('#main'); m.innerHTML = String(cur.view(...r.a)); m.className = r.v === editor ? 'full' : '';
  nav(r.nav); cur.mount?.(m); if (!keepScroll) { scrollTo(0, 0); if (curHash) m.focus({ preventScroll: true }); } curHash = location.hash || '#inicio';
}
function nav(on) {
  $('#side').innerHTML = String(html`<a class="brand" href="#inicio">${logo(40)}<span>Mundo Mágico<b>Studio</b></span></a><nav>${NAV.map(([h, n, i]) => html`<a href="#${h}" ${raw(h === on ? 'aria-current="page"' : '')}>${icon(i, 22)}<span>${n}</span></a>`)}</nav><div class="host"><claude-share></claude-share><claude-comment></claude-comment></div><button class="btn y sm" id="inst" data-act="install" ${raw(window.mmsInstall ? '' : 'hidden')}>${icon('download', 18)} Instalar app</button><p class="save" id="save"></p>`);
  $('#top').innerHTML = String(html`<button class="ib" data-act="menu" aria-label="Abrir menu">${icon('menu', 24)}</button><a class="brand" href="#inicio">${logo(30)}<span>Mundo Mágico <b>Studio</b></span></a>`); saveState();
}
let saving = false;
function saveState(why) { if (why) saving = why === 'saving'; const s = $('#save'); if (!s) return; s.innerHTML = String(store.failed ? html`<b>${store.failed}</b>${store.adapter && html`<button data-act="retry">Tentar de novo</button>`}` : saving ? 'Salvando…' : store.adapter?.label || 'Conectando…'); }

const actions = {
  ...backupActions, ...syncActions, ...launchActions, launch: (el) => { store.list().forEach(hydrate); openLaunch(el.dataset.id); }, exshare: shareFiles, install: () => window.mmsInstall?.(),
  skip: (el, e) => { e.preventDefault(); $('#main').focus(); },
  menu: () => document.body.classList.toggle('open'), close: closeDialog,
  copyreq: () => copyText($('#dlg').dataset.copy),
  ask(el) { const c = cur.context?.(); if (!c?.project) return toast('Crie uma campanha para ver o pedido.'); showRequest(el.dataset.service, el.dataset.task, c.project, c.piece); },
  startformat(el) { if (!draft.d) loadDraft(); if (draft.d.editId) resetDraft(); draft.d.formats = [el.dataset.id]; },
  export: (el) => { store.list().forEach(hydrate); openExport(el.dataset.id); }, exsave: (el) => saveFile(+el.dataset.i),
  retry: () => { const p = store.list()[0]; if (p) store.save(p, { touch: false }); },
  async delproject(el) { const p = store.get(el.dataset.id); if (!p) return; if (await confirmBox('Excluir campanha?', `“${p.brief.produto}” e suas peças serão apagadas. Não dá para desfazer.`, 'Excluir')) { try { await store.remove(p); toast('Campanha excluída.'); } catch { toast('Não consegui excluir. Tente de novo.'); } route(true); } },
  async duppiece(el) { const f = store.byPiece(el.dataset.id), x = clone(f.piece); x.id = uid('p'); x.name += ' (cópia)'; x.updatedAt = Date.now(); f.project.pieces.push(x); store.save(f.project); route(true); toast('Peça duplicada.'); },
  async delpiece(el) { const f = store.byPiece(el.dataset.id); if (await confirmBox('Excluir peça?', `“${f.piece.name}” de ${f.project.brief.produto} será apagada. Não dá para desfazer.`, 'Excluir')) { f.project.pieces = f.project.pieces.filter((x) => x !== f.piece); store.save(f.project); route(true); toast('Peça excluída.'); } },
};
document.addEventListener('click', (e) => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; const a = el.dataset.act; (cur?.actions?.[a] || actions[a])?.(el, e); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') document.body.classList.remove('open'); });

async function start(saved) {
  loadDraft(saved?.draft); store.on((w) => { if (w === 'sync') return syncStatus(); saveState(w); if (w === 'ready' && cur && ![wizard, photos].includes(cur) && !(cur === editor && editor.current()?.undo.length)) route(true); });
  store.boot();
  SERVICES.claude.init().then(() => { if (cur && [project, integrations, dashboard].includes(cur) && !document.activeElement?.matches('input,textarea,select')) route(true); else if (cur === project) $('#direction') && route(true); });
  addEventListener('mms:redraw', () => route(true));
  await loadFonts(['500 40px "Bodoni Moda"', '400 40px Jost', '500 40px Jost', '700 40px Jost', '800 40px "Red Hat Display"', '400 40px "Red Hat Text"', '500 40px "Red Hat Text"', '600 40px "Red Hat Text"', '700 40px "Red Hat Text"', '400 40px Anton', '500 40px Fraunces', '400 40px "Instrument Serif"', '400 40px "Archivo Black"']);
  addEventListener('hashchange', () => invited() || route()); if (!invited()) route();
  // A nuvem só troca uma campanha quando ninguém está mexendo nela.
  const idle = () => !$('#dlg').open && !document.activeElement?.matches('input,textarea,select');
  const shown = (id) => cur === editor ? editor.current()?.project.id === id : cur === project && location.hash === '#projeto-' + id;
  sync.free = (id) => !$('#dlg').open && !(shown(id) && (!idle() || (cur === editor && (editor.current().undo.length || editor.current().playing))));
  sync.changed = (id) => { if (id ? shown(id) : [home, dashboard, library].includes(cur) && idle()) route(true); };
  sync.start();
}
/** Link ou QR code de outro aparelho: #sync-CÓDIGO. O código sai da barra de endereço na hora. */
function invited() {
  if (!location.hash.startsWith('#sync-')) return false;
  const code = cleanCode(location.hash); history.replaceState(null, '', '#integracoes'); route(); if (sync.available) askConnect(code); return true;
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ draft: draft.d }));
document.addEventListener('change', (e) => { if (e.target.id === 'bk-file') { const f = e.target.files[0]; e.target.value = ''; if (f) backupActions.bkimport(f); } });
hot?.ready ? hot.ready(start) : start(hot?.data);
