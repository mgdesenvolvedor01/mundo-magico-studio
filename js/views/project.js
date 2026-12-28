import { $, html, raw, icon, toast, debounce, plural } from '../util.js';
import { FORMATS, MODES, format, style, goal } from '../config.js';
import { store } from '../store.js';
import { hydrate, makePiece } from '../compose.js';
import { ensureAll } from '../media.js';
import { paint, thumb, options, fonts } from '../ui.js';
import { prefs } from '../prefs.js';
import { directionView, directionActions } from './direction.js';
import { editProject } from './wizard.js';
import { canLaunch } from './launch.js';

let P = null;
const redraw = () => dispatchEvent(new CustomEvent('mms:redraw'));
export const pieceCard = (p, x, showProject) => html`<article class="card piece"><a class="art" href="#peca-${x.id}" aria-label="Editar ${x.name}">${thumb(p, x, 300)}${x.slides.length > 1 && html`<em>${plural(x.slides.length, x.formatId === 'carrossel' ? 'página' : 'cena', x.formatId === 'carrossel' ? 'páginas' : 'cenas')}</em>`}</a>
  <div class="meta"><div><h3><a href="#peca-${x.id}">${x.name}</a></h3><small>${showProject ? p.brief.produto + ' · ' : ''}${style(x.styleId).short} · ${format(x.formatId).w}×${format(x.formatId).h}</small></div></div>
  <div class="row acts"><a class="btn sm" href="#peca-${x.id}">${icon('edit', 18)} Editar</a>${canLaunch && html`<button class="ib" data-act="launch" data-id="${x.id}" aria-label="Lançar ${x.name} nas redes" title="Lançar nas redes">${icon('send')}</button>`}<button class="ib" data-act="export" data-id="${x.id}" aria-label="Exportar ${x.name}" title="Exportar">${icon('download')}</button><button class="ib" data-act="duppiece" data-id="${x.id}" aria-label="Duplicar ${x.name}" title="Duplicar">${icon('copy')}</button><button class="ib" data-act="delpiece" data-id="${x.id}" aria-label="Excluir ${x.name}" title="Excluir">${icon('trash')}</button></div></article>`;

export const project = {
  title: 'Campanha',
  view(id) {
    P = store.get(id); if (!P) return html`<div class="empty pad"><h1>Campanha não encontrada</h1><p>Ela pode ter sido excluída ou estar salva em outro navegador.</p><a class="btn" href="#painel">Ir para o painel</a></div>`;
    hydrate(P); const b = P.brief, row = (k, v) => v && html`<div><dt>${k}</dt><dd>${v}</dd></div>`;
    return html`<header class="band"><div><h1>${b.produto}</h1>${b.titulo && html`<p>${b.titulo}</p>`}</div><div class="row"><button class="btn dark" data-act="pedit">${icon('edit')} Editar briefing</button><button class="btn y" data-act="padd">${icon('plus')} Nova peça</button></div></header>
    <section class="pad"><h2>Peças</h2><div class="cards four">${P.pieces.length ? P.pieces.map((x) => pieceCard(P, x)) : html`<div class="empty"><h3>Nenhuma peça nesta campanha</h3><button class="btn" data-act="padd">Nova peça</button></div>`}</div></section>
    ${prefs.ia && html`<section class="dirsec"><div class="pad" id="direction" data-id="${P.id}">${directionView(P)}</div></section>`}
    <section class="pad split">${prefs.ia && html`<div><h2>Conceito da campanha</h2><label class="field"><span class="vh">Conceito</span><textarea id="p-conceito" rows="5" placeholder="A ideia central em uma ou duas frases">${b.conceito}</textarea><small>Preenchido pela rota aplicada. Você pode editar, e ele segue nos próximos pedidos.</small></label></div>`}
      <div><h2>Briefing</h2><dl class="review plain">${row('Textos obrigatórios', b.textos)}${row('Preço', b.preco)}${row('Condições', b.condicoes)}${row('Benefícios', b.beneficios.filter(Boolean).join(', '))}${row('Público-alvo', b.publico)}${row('Objetivo', goal(b.objetivo).name)}${row('Estilo', style(P.styleId).name)}${row('Tratamento', MODES.find((m) => m.id === P.mode).name)}${row('Cenário pedido', P.mode === 'criativo' && b.cenario)}${row('Mídia', P.media.map((m) => m.name).join(', ') || 'Nenhum arquivo')}</dl></div></section>`;
  },
  mount(root) { paint(root); const p = P, t = $('#p-conceito'); if (t) { const s = debounce(() => store.save(p), 700); t.oninput = () => { p.brief.conceito = t.value; s(); }; } },
  context: () => ({ project: P }),
  actions: {
    ...directionActions(() => P, () => redraw()),
    pedit: () => { editProject(P); location.hash = 'nova'; },
    async padd() {
      const { dialog } = await import('../ui.js');
      const d = dialog(html`<form method="dialog" class="dlg"><h2>Nova peça</h2><label class="field"><span>Formato</span><select id="np-f">${options(FORMATS, 'story')}</select></label><div class="row end"><button class="btn line" value="">Cancelar</button><button class="btn" value="ok">Criar e editar</button></div></form>`);
      d.returnValue = ''; d.addEventListener('close', async () => { if (d.returnValue !== 'ok') return; await fonts; await ensureAll(P.media); const x = makePiece(P, $('#np-f').value); P.pieces.push(x); if (!P.formats.includes(x.formatId)) P.formats.push(x.formatId); store.save(P); location.hash = 'peca-' + x.id; }, { once: true });
    },
  },
};
