import { $, html, raw, icon, when, plural } from '../util.js';
import { FORMATS, STYLES, SAMPLES } from '../config.js';
import { hydrate, makePiece } from '../compose.js';
import { store } from '../store.js';
import { ensureAll } from '../media.js';
import { render, total } from '../render.js';
import { addPhotos } from './photos.js';
import { thumb, formatIcon, paint, fonts } from '../ui.js';

const demo = structuredClone(SAMPLES[0]); let cur = 'luxo', raf = 0, set = null;
const build = () => { set = { story: makePiece({ ...demo, styleId: cur, palette: 0 }, 'video'), arte: makePiece({ ...demo, styleId: cur, palette: 0 }, 'arte'), banner: makePiece({ ...demo, styleId: cur, palette: 0 }, 'banner'), car: makePiece({ ...demo, styleId: cur, palette: 0 }, 'carrossel') }; };

export const home = {
  title: 'Início',
  view() {
    const recent = store.list().slice(0, 3).map(hydrate);
    return html`
    <section class="hero">
      <div class="copy">
        <h1>Mundo Mágico Studio</h1>
        <p class="big">Coloque as suas fotos, escolha o formato e baixe a peça pronta para publicar.</p>
        <div class="row"><label class="btn y xl up">${icon('image')} Escolher fotos da galeria<input type="file" id="h-files" accept="image/*,video/*" multiple></label><a class="btn dark xl" href="#nova">Campanha com briefing</a></div>
      </div>
      <div class="desk" aria-label="Demonstração com produto fictício">
        <div class="plates"><canvas id="h-story" width="540" height="960"></canvas><div><canvas id="h-banner" width="720" height="405"></canvas><canvas id="h-arte" width="480" height="600"></canvas><canvas id="h-car" width="400" height="500"></canvas></div></div>
        <div class="chips" role="group" aria-label="Estilo da demonstração">${STYLES.map((s) => html`<button data-act="hstyle" data-id="${s.id}" aria-pressed="${s.id === cur}">${s.short}</button>`)}</div>
        <p class="cap">Troque o estilo e veja a campanha inteira mudar. Produto fictício de exemplo.</p>
      </div>
    </section>
    <section class="pad">
      <h2>Comece por um formato</h2>
      <div class="formats">${FORMATS.map((f) => html`<a class="fmt" href="#nova" data-act="startformat" data-id="${f.id}">${formatIcon(f)}<span><b>${f.name}</b><small>${f.desc}</small></span></a>`)}</div>
    </section>
    <section class="pad">
      <div class="row between"><h2>Continue de onde parou</h2><a class="link" href="#painel">Ver todas as campanhas</a></div>
      <div class="cards three">${recent.map(projectCard)}</div>
    </section>
    `;
  },
  async mount(root) {
    $('#h-files').onchange = (e) => { const l = [...e.target.files]; if (l.length) { addPhotos(l); location.hash = 'fotos'; } };
    build(); await fonts; await ensureAll(demo.media); build();
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches; let last = 0; const t0 = performance.now();
    const stat = () => { render($('#h-arte'), set.arte, { width: 480 }); render($('#h-banner'), set.banner, { width: 720 }); render($('#h-car'), set.car, { slide: 1, width: 400 }); };
    if (!$('#h-arte')) return; stat(); home.stat = stat;
    const tick = (n) => {
      const c = $('#h-story'); if (!c) return;
      if (n - last > 32) { last = n; still ? render(c, set.story, { slide: 0, width: 540 }) : render(c, set.story, { t: ((n - t0) / 1000) % total(set.story), width: 540 }); }
      raf = requestAnimationFrame(tick);
    };
    cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); paint(root);
  },
  unmount() { cancelAnimationFrame(raf); },
  actions: {
    hstyle(el) { cur = el.dataset.id; build(); home.stat?.(); el.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === el)); },
  },
};
export const projectCard = (p) => { hydrate(p); return html`
  <article class="card proj"><a class="shots" href="#projeto-${p.id}" aria-label="Abrir ${p.brief.produto}">${p.pieces.length ? p.pieces.slice(0, 3).map((x) => thumb(p, x, 220)) : html`<span class="none">Nenhuma peça ainda</span>`}</a>
    <div class="meta"><div><h3><a href="#projeto-${p.id}">${p.brief.produto || 'Sem nome'}</a></h3><small>${plural(p.pieces.length, 'peça', 'peças')} · ${p.sample && !p.touched ? 'projeto de exemplo' : 'editado ' + when(p.updatedAt)}</small></div>
    <button class="ib" data-act="delproject" data-id="${p.id}" aria-label="Excluir ${p.brief.produto}">${icon('trash')}</button></div></article>`; };
