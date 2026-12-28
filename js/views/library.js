import { $, $$, html, raw, icon, plural } from '../util.js';
import { FORMATS } from '../config.js';
import { store } from '../store.js';
import { hydrate } from '../compose.js';
import { ensure } from '../media.js';
import { paint, options } from '../ui.js';
import { pieceCard } from './project.js';

const f = { tab: 'pecas', q: '', fmt: '', pid: '' };
const all = () => store.list().map(hydrate);
const list = () => {
  if (f.tab === 'midias') { const ms = all().flatMap((p) => p.media.map((m) => ({ m, p }))).filter(({ m, p }) => (!f.pid || p.id === f.pid) && m.name.toLowerCase().includes(f.q.toLowerCase())); return ms.length ? ms.map(({ m, p }) => html`<article class="card media"><canvas data-lm="${m.id}" width="300" height="300"></canvas><div class="meta"><div><h3>${m.name}</h3><small>${p.brief.produto} · ${m.type === 'video' ? 'vídeo' : 'foto'} ${m.w}×${m.h}</small></div></div></article>`) : none(); }
  const ps = all().flatMap((p) => p.pieces.map((x) => ({ p, x }))).filter(({ p, x }) => (!f.fmt || x.formatId === f.fmt) && (!f.pid || p.id === f.pid) && (x.name + ' ' + p.brief.produto).toLowerCase().includes(f.q.toLowerCase())).sort((a, b) => b.x.updatedAt - a.x.updatedAt);
  return ps.length ? ps.map(({ p, x }) => pieceCard(p, x, true)) : none();
};
const none = () => html`<div class="empty"><h3>Nada encontrado</h3><p>Ajuste os filtros ou crie uma nova campanha.</p><a class="btn" href="#nova">Nova campanha</a></div>`;
export const library = {
  title: 'Biblioteca',
  view: () => html`<header class="band"><div><h1>Biblioteca de criações</h1><p>${plural(all().flatMap((p) => p.pieces).length, 'peça pronta', 'peças prontas')} para editar ou exportar</p></div><a class="btn y" href="#nova">${icon('plus')} Nova campanha</a></header>
    <section class="pad"><div class="filters"><div class="chips" role="group" aria-label="Tipo"><button data-act="ltab" data-id="pecas" aria-pressed="${f.tab === 'pecas'}">Peças</button><button data-act="ltab" data-id="midias" aria-pressed="${f.tab === 'midias'}">Fotos e vídeos</button></div>
    <label class="field search"><span>Buscar</span><input id="l-q" type="search" value="${f.q}" placeholder="Nome da peça ou produto"></label><label class="field" id="l-fw" ${raw(f.tab === 'midias' ? 'hidden' : '')}><span>Formato</span><select id="l-f"><option value="">Todos</option>${options(FORMATS, f.fmt)}</select></label><label class="field"><span>Campanha</span><select id="l-p"><option value="">Todas</option>${options(all().map((p) => ({ id: p.id, name: p.brief.produto })), f.pid)}</select></label></div>
    <div class="cards four" id="l-list">${list()}</div></section>`,
  mount(root) {
    this.up(); $('#l-q').oninput = (e) => { f.q = e.target.value; this.up(); }; $('#l-f').onchange = (e) => { f.fmt = e.target.value; this.up(); }; $('#l-p').onchange = (e) => { f.pid = e.target.value; this.up(); };
  },
  up() {
    const el = $('#l-list'); el.innerHTML = String(html`${list()}`); paint(el); const ms = all().flatMap((p) => p.media);
    $$('canvas[data-lm]', el).forEach((c) => ensure(ms.find((m) => m.id === c.dataset.lm)).then((e) => { if (!e?.src) return; const k = Math.min(280 / e.w, 280 / e.h); c.getContext('2d').drawImage(e.src, 150 - e.w * k / 2, 150 - e.h * k / 2, e.w * k, e.h * k); }));
  },
  actions: { ltab(el) { f.tab = el.dataset.id; $$('[data-act=ltab]').forEach((b) => b.setAttribute('aria-pressed', b === el)); $('#l-fw').hidden = f.tab === 'midias'; library.up(); } },
};
