import { $, html, raw, icon, plural } from '../util.js';
import { STYLES } from '../config.js';
import { prefs } from '../prefs.js';
import { store } from '../store.js';
import { hydrate } from '../compose.js';
import { paint, options } from '../ui.js';
import { serviceList } from '../services/index.js';
import { projectCard } from './home.js';

const f = { q: '', style: '', sort: 'recentes' };
const rows = () => { let l = store.list().filter((p) => (!f.style || p.styleId === f.style) && (p.brief.produto + ' ' + p.brief.titulo).toLowerCase().includes(f.q.toLowerCase())); if (f.sort === 'nome') l.sort((a, b) => a.brief.produto.localeCompare(b.brief.produto, 'pt')); return l; };
const list = () => { const l = rows(); return l.length ? l.map(projectCard) : html`<div class="empty"><h3>${store.list().length ? 'Nada com esse filtro' : 'Nenhuma campanha ainda'}</h3><p>${store.list().length ? 'Tente outro nome ou estilo.' : 'Crie a primeira com fotos do seu produto.'}</p><a class="btn" href="#nova">Nova campanha</a></div>`; };
export const dashboard = {
  title: 'Painel de controle',
  view() {
    const all = store.list().map(hydrate), pcs = all.flatMap((p) => p.pieces), anim = pcs.filter((p) => ['gif', 'video'].includes(p.formatId)).length, on = serviceList.filter((s) => s.connected).length;
    return html`<header class="band"><div><h1>Painel de controle</h1><p>${plural(all.length, 'campanha', 'campanhas')}, ${plural(pcs.length, 'peça', 'peças')}, ${plural(anim, 'delas animada', 'delas animadas')}</p></div><div class="row"><a class="btn dark" href="#nova">${icon('plus')} Nova campanha</a><a class="btn y" href="#fotos">${icon('image')} Usar minhas fotos</a></div></header>
    <section class="pad">
      ${prefs.ia && html`<a class="strip" href="#integracoes">${icon('plug', 24)}<span><b>${on} de ${serviceList.length} motores conectados.</b> ${on ? 'O Claude já escreve conceito, chamadas e roteiro.' : 'Composição, edição e exportação já funcionam.'} Novos cenários dependem de um serviço de imagens.</span>${icon('right')}</a>`}
      <div class="filters"><label class="field search"><span>Buscar campanha</span><input id="d-q" type="search" value="${f.q}" placeholder="Nome ou título"></label>
        <label class="field"><span>Estilo</span><select id="d-style"><option value="">Todos</option>${options(STYLES, f.style)}</select></label>
        <label class="field"><span>Ordenar</span><select id="d-sort">${options([{ id: 'recentes', name: 'Mais recentes' }, { id: 'nome', name: 'Nome' }], f.sort)}</select></label></div>
      <div class="cards three" id="d-list">${list()}</div>
    </section>`;
  },
  mount(root) {
    paint(root);
    const up = () => { $('#d-list').innerHTML = String(html`${list()}`); paint($('#d-list')); };
    $('#d-q').oninput = (e) => { f.q = e.target.value; up(); }; $('#d-style').onchange = (e) => { f.style = e.target.value; up(); }; $('#d-sort').onchange = (e) => { f.sort = e.target.value; up(); };
  },
};
