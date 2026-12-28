import { html, raw, icon } from '../util.js';
import { serviceList } from '../services/index.js';
import { prefs } from '../prefs.js';
import { store } from '../store.js';
import { hydrate } from '../compose.js';
import { askBtn } from '../ui.js';
import { syncSection } from './sync.js';
import { launchSection } from './launch.js';
const NOW = ['Briefing, formatos, estilos e paletas', 'Composição automática por regras de estilo', 'Editor de camadas e editor de cenas', 'Ajuste de luz e cor das fotos', 'Remoção de fundo liso das fotos', 'Corte, velocidade e som dos vídeos', 'Exportação em PNG, JPG, GIF e MP4'];
export const integrations = {
  title: 'Ajustes e backup',
  view: () => html`<header class="band"><div><h1>Ajustes e backup</h1><p>Seus dados e o que o estúdio faz</p></div></header>
    <section class="pad"><h2>O que funciona no seu aparelho, de graça</h2><ul class="ok">${NOW.map((n) => html`<li>${icon('check')} ${n}</li>`)}</ul></section>
    ${syncSection()}${launchSection()}
    <section class="pad"><h2>Backup em arquivo</h2><p class="hint">O backup é um arquivo com suas campanhas, fotos e vídeos. Salve aqui, mande para o outro aparelho e abra lá.</p><div class="row bk"><button class="btn y" data-act="bkexport">${icon('download')} Salvar backup</button><label class="btn line up">${icon('upload')} Abrir backup<input type="file" id="bk-file" accept=".json,application/json"></label></div><p id="bk-st" role="status"></p></section>
    <section class="pad" ${window.claude ? '' : raw('hidden')}><h2>Recursos de IA</h2><div class="notice"><span><b>${prefs.ia ? 'Ligados.' : 'Desligados.'}</b> ${prefs.ia ? 'A campanha mostra a direção criativa e o editor sugere textos.' : 'O estúdio usa só as suas fotos e os seus textos. Nada é enviado ao Claude.'}</span><button class="btn line" data-act="iatoggle">${prefs.ia ? 'Desligar IA' : 'Ligar IA'}</button></div></section>
    <section class="pad" ${prefs.ia ? '' : raw('hidden')}><h2>Motores externos</h2><div class="ints">${serviceList.map((s) => html`<article><div><h3>${s.name}</h3><span class="tag">${icon(s.connected ? 'check' : 'plug', 15)} ${s.connected ? 'Conectado' : s.checking ? 'Conectando' : 'Não conectado'}</span></div><p>${s.what}</p><dl><dt>${s.connected ? 'Como usa' : 'Para ativar'}</dt><dd>${s.connected ? 'A sua conta do Claude, a cada pedido' : s.needs}</dd><dt>Onde aparece</dt><dd>${s.where.join(', ')}</dd></dl>${askBtn(s.id, Object.keys(s.tasks)[0], 'Ver exemplo do pedido')}${s.id === 'claude' && s.connected && html`<a class="link" href="#painel">Escolher uma campanha</a>`}</article>`)}</div></section>`,
  mount() { },
  actions: { iatoggle() { prefs.ia = !prefs.ia; dispatchEvent(new CustomEvent('mms:redraw')); } },
  context: () => { const l = store.list().map(hydrate).filter((p) => p.pieces.length), p = l.find((p) => p.pieces.some((x) => x.formatId === 'video')) || l[0]; return p && { project: p, piece: p.pieces.find((x) => x.formatId === 'video') || p.pieces[0] }; },
};
