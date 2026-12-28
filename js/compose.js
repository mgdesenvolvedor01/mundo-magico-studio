/**
 * Composição por regras: transforma briefing + estilo + formato em cenas e
 * camadas editáveis. Usa SOMENTE os textos informados pela pessoa.
 * A rota escolhida na direção criativa entra por aqui: título e chamada pelo
 * briefing, cenas por `project.roteiro`.
 */
import { format, style, goal } from './config.js';
import { layoutText } from './render.js';
import { mediaOf, photoPalette } from './media.js';
import { uid } from './util.js';

const mctx = document.createElement('canvas').getContext('2d');
const L = (type, name, o) => ({ id: uid('l'), type, name, ...o });
const shape = (kind, name, x, y, w, h, o) => L('shape', name, { shape: kind, x, y, w, h, ...o });

export function content(project) {
  const b = project.brief, cta = b.cta.trim() || (project.livre ? '' : goal(b.objetivo).cta);
  return { title: b.titulo.trim() || (project.livre ? '' : b.produto.trim() || 'Título da propaganda'), product: project.livre ? '' : b.produto.trim(), sub: b.textos.trim(), price: b.preco.trim(), cond: b.condicoes.trim(), benefits: b.beneficios.map((x) => x.trim()).filter(Boolean), cta };
}
/** Empilha textos na área dada, reduzindo todos juntos até caber sem quebrar palavras. */
function stack(items, area, W, H) {
  items = items.filter((i) => i && i.text);
  if (!items.length) return [];
  let k = 1, ls, hs, sum;
  for (; ;) {
    ls = items.map((i) => ({ ...i, size: Math.round(i.size * k), x: area.x, w: area.w, y: 0, align: area.align || 'left' }));
    const m = ls.map((l) => layoutText(mctx, l, W, H)); hs = m.map((x) => x.h / H);
    const gap = items.map((i, n) => n ? (i.gap ?? 22) * k * Math.min(W, H) / 1080 / H : 0);
    sum = hs.reduce((a, h, n) => a + h + gap[n], 0);
    if ((sum <= area.h && !m.some((x) => x.overflow)) || k < .3) { let y = area.y + (area.anchor === 'bottom' ? area.h - sum : area.anchor === 'center' ? (area.h - sum) / 2 : 0); ls.forEach((l, n) => { y += gap[n]; l.y = y; y += hs[n]; }); break; }
    k *= .95;
  }
  return ls.map(({ gap, name, ...l }) => L('text', name, l));
}

/** Montagem livre: só as fotos da pessoa, em tela cheia ou em mosaico, e o texto dela se houver. */
function freeform(project, f, st) {
  const W = f.w, H = f.h, ms = project.media, title = project.brief.titulo.trim(), wide = W > H, g = 12 / 1080, gx = g * Math.min(W, H) / W, gy = g * Math.min(W, H) / H;
  const ph = (m, x, y, w, h, n) => L('photo', n, { mediaId: m?.id || null, x, y, w, h, fit: m?.cutout ? 'contain' : 'cover', mask: 'rect', shadow: !!m?.cutout, zoom: 1, panX: 0, panY: 0 });
  const cells = (n) => { const a = (1 - gx) / 2, b = (1 - gy) / 2; return n < 2 ? [[0, 0, 1, 1]] : n === 2 ? (wide ? [[0, 0, a, 1], [a + gx, 0, a, 1]] : [[0, 0, 1, b], [0, b + gy, 1, b]]) : n === 3 ? (wide ? [[0, 0, a, 1], [a + gx, 0, a, b], [a + gx, b + gy, a, b]] : [[0, 0, 1, b], [0, b + gy, a, b], [a + gx, b + gy, a, b]]) : [[0, 0, a, b], [a + gx, 0, a, b], [0, b + gy, a, b], [a + gx, b + gy, a, b]]; };
  const words = title ? [shape('scrim', 'Sombra', 0, .55, 1, .45, { fill: 'bg' }), ...stack([{ name: 'Título', text: title, size: wide ? 130 : 124, font: st.head, weight: st.hw, color: 'ink', lh: 1.04 }], { x: .07, y: .6, w: .86, h: H / W > 1.6 ? .28 : .33, anchor: 'bottom' }, W, H)] : [];
  const page = (name, list, text, duration) => ({ id: uid('s'), name, duration, bg: { c1: 'bg' }, layers: [...cells(list.length).map((c, i) => ph(list[i], ...c, list.length > 1 ? `Foto ${i + 1}` : 'Foto')), ...(text ? words : [])] });
  if (f.kind === 'imagem') return [page('Peça', ms.slice(0, 4), true, 3)];
  return (ms.length ? ms : [null]).slice(0, 10).map((m, i) => page(`Foto ${i + 1}`, [m], i === 0, f.id === 'gif' ? 1.2 : 2.5));
}

/** styled força o layout do estilo mesmo em montagem livre (troca de estilo no editor). */
export function compose(project, formatId, styleId = project.styleId, styled = false) {
  if (project.livre && (!styled || (format(formatId).kind === 'imagem' && project.media.length > 1))) return freeform(project, format(formatId), style(styleId));
  const f = format(formatId), c = content(project), kinds = [];
  if (f.kind === 'imagem') kinds.push({ kind: 'unica', name: 'Peça' });
  else if (project.livre) project.media.slice(0, 10).forEach((m, i) => kinds.push({ kind: i ? 'beneficio' : 'capa', name: `Foto ${i + 1}`, text: '', i, duration: formatId === 'gif' ? 1.2 : 2.5 }));
  else {
    const ro = project.roteiro, gifs = formatId === 'gif';
    kinds.push({ kind: 'capa', name: 'Capa', duration: gifs ? 1.8 : ro?.abertura || 3 });
    if (ro?.cenas.length) ro.cenas.slice(0, gifs ? 1 : 4).forEach((s, i) => kinds.push({ kind: 'beneficio', name: `Cena ${i + 2}`, text: s.texto, nota: s.direcao, i, duration: gifs ? 1.4 : s.duracao }));
    const max = ro?.cenas.length ? 0 : gifs ? 1 : 3;
    c.benefits.slice(0, max).forEach((b, i) => kinds.push({ kind: 'beneficio', name: `Benefício ${i + 1}`, text: b, i, duration: formatId === 'gif' ? 1.4 : 2.4 }));
    kinds.push({ kind: 'oferta', name: c.price ? 'Oferta' : 'Chamada final', duration: gifs ? 1.8 : ro?.fechamento || 3 });
  }
  return kinds.map((k, i) => ({ id: uid('s'), name: k.name, duration: k.duration || 3, ...(k.nota ? { nota: k.nota } : {}), ...scene(project, f, style(styleId), c, k, i) }));
}

function scene(project, f, st, c, k, idx) {
  const W = f.w, H = f.h, r = W / H, wide = r > 1.2, tall = r < .65, sq = !wide && r > .9;
  const m = project.media.length ? project.media[idx % project.media.length] : null, cut = !!m?.cutout;
  const top = tall ? .1 : .06, bot = tall ? .9 : .94; // área segura do story
  const T = (name, text, size, o) => ({ name, text, size, font: st.body, weight: st.bw, color: 'ink', lh: 1.3, ...o });
  const HD = (text, size, o) => ({ name: 'Título', text, size, font: st.head, weight: st.hw, color: 'ink', lh: 1.04, ...o });
  const photo = (x, y, w, h, o) => L('photo', 'Produto', { mediaId: m?.id || null, x, y, w, h, fit: cut ? 'contain' : 'cover', mask: 'rect', shadow: cut, zoom: 1, panX: 0, panY: 0, anchor: 'bottom', ...o });
  const btn = (text, size, o) => text && T('Botão', text, size, { weight: 700, color: 'onAccent', lh: 1.1, gap: 44, box: { fill: 'accent', radius: 14 }, ...o });
  const main = k.kind === 'beneficio' ? k.text : k.kind === 'oferta' ? (c.price || c.title) : c.title;
  const one = k.kind === 'unica', offer = k.kind === 'oferta', ben = k.kind === 'beneficio';
  const lowRes = sq || f.id === 'arte' || f.id === 'carrossel';
  const std = (sz, sm, o = {}, small = tall ? sm * 1.16 : sm) => [
    !ben && !offer && c.title !== c.product && T('Produto', c.product, small, o.product),
    HD(main, ben ? sz * 1.12 : sz, o.title),
    !ben && T('Texto', offer ? c.cond : c.sub, small, o.sub),
    one && c.price && T('Preço', c.price, small * 1.75, { font: st.head, weight: st.hw, color: 'accent', lh: 1.1, gap: 34, ...o.price }),
    one && T('Condições', c.cond, small * .82, { gap: 6, ...o.sub }),
    (one || offer) && btn(c.cta, small * .95, o.btn),
  ];

  switch (st.id) {
    case 'luxo': {
      const P = wide ? { x: .57, y: .1, w: .32, h: .8 } : tall ? { x: .19, y: .11, w: .62, h: .44 } : { x: .28, y: .06, w: .44, h: .5 };
      const A = wide ? { x: .08, y: .12, w: .42, h: .76, anchor: 'center' } : tall ? { x: .1, y: .585, w: .8, h: .315, align: 'center' } : { x: .08, y: .6, w: .84, h: .35, align: 'center' };
      const g = .018, gy = g * r;
      return { bg: { kind: 'radial', c1: 'bg2', c2: 'bg', cx: P.x + P.w / 2, cy: P.y + P.h / 2 }, layers: [
        cut && shape('arch', 'Nicho', P.x, P.y, P.w, P.h, { fill: 'bg', opacity: .55 }),
        photo(P.x + (cut ? P.w * .14 : 0), P.y + (cut ? P.h * .13 : 0), P.w * (cut ? .72 : 1), P.h * (cut ? .85 : 1), { mask: 'arch' }),
        shape('arch', 'Moldura', P.x - g, P.y - gy, P.w + g * 2, P.h + gy * 2, { stroke: 'accent', lineW: 2.5 }),
        ...stack(std(lowRes ? 74 : wide ? 104 : 100, 33, { product: { color: 'accent' }, btn: { box: { fill: 'accent', radius: 4 }, weight: 500 } }), A, W, H)].filter(Boolean) };
    }
    case 'minimal': {
      const P = wide ? { x: .5, y: cut ? .1 : 0, w: cut ? .42 : .5, h: cut ? .8 : 1 } : { x: cut ? .2 : .09, y: top, w: cut ? .6 : .82, h: tall ? .54 : .55 };
      const A = wide ? { x: .07, y: .12, w: .36, h: .76, anchor: 'bottom' } : { x: .09, y: P.y + P.h + .045, w: .82, h: bot - P.y - P.h - .045, anchor: 'bottom' };
      return { bg: { c1: 'bg' }, layers: [
        cut && !wide && shape('rect', 'Piso', 0, 0, 1, P.y + P.h * .78, { fill: 'bg2' }), cut && wide && shape('rect', 'Piso', .42, 0, .58, 1, { fill: 'bg2' }),
        photo(P.x, P.y, P.w, P.h),
        ...stack(std(lowRes ? 60 : 72, 30, { title: { lh: 1.12 }, price: { size: 40, color: 'ink' }, btn: { box: { fill: 'accent', radius: 0 }, weight: 500 } }), A, W, H)].filter(Boolean) };
    }
    case 'moderno': {
      const flip = idx % 2 === 1 && !wide;
      if (wide) return { bg: { c1: 'bg' }, layers: [shape('rect', 'Bloco', .54, 0, .46, 1, { fill: 'bg2' }), cut ? photo(.55, .07, .44, .86) : photo(.48, .1, .45, .8, { radius: 24 }), ...stack(std(112, 36, { product: { color: 'accent', weight: 700 }, title: { lh: 1 } }), { x: .06, y: .1, w: .39, h: .8, anchor: 'center' }, W, H)] };
      const bh = tall ? .52 : .5;
      return { bg: { c1: 'bg' }, layers: [shape('rect', 'Bloco', 0, flip ? 1 - bh : 0, 1, bh, { fill: 'bg2' }), cut ? photo(.16, flip ? .47 : top, .68, tall ? .45 : .47) : photo(.08, flip ? .47 : top, .84, tall ? .45 : .48, { radius: 24 }),
        ...stack(std(lowRes ? 88 : 116, 36, { product: { color: 'accent', weight: 700 }, title: { lh: 1 } }), flip ? { x: .08, y: top, w: .84, h: .45 - top, anchor: 'center' } : { x: .08, y: tall ? .585 : .575, w: .84, h: bot - (tall ? .585 : .575) }, W, H)] };
    }
    case 'criativo': {
      const t0 = HD(main, wide ? 330 : tall ? 330 : 260, { upper: true, lh: 1.02, color: 'accent' });
      const rest = [!ben && !offer && c.title !== c.product && T('Produto', c.product, 40), !ben && T('Texto', offer ? c.cond : c.sub, 34, { gap: 8 }), one && c.price && T('Preço', c.price, 84, { font: st.head, weight: st.hw, lh: 1.1 }), one && T('Condições', c.cond, 28, { gap: 4 }), (one || offer) && btn(c.cta, 38, { box: { fill: 'ink', radius: 999 }, color: 'bg', gap: 30 })];
      if (wide) return { bg: { c1: 'bg' }, layers: [shape('circle', 'Círculo', .56, .02, .54, .96, { fill: 'bg2' }), ...stack([t0], { x: .05, y: .07, w: .6, h: .56 }, W, H), photo(.58, .06, .38, .88, { rot: cut ? 7 : 3, radius: 20 }), ...stack(rest, { x: .05, y: .66, w: .48, h: .28, anchor: 'bottom' }, W, H)] };
      return { bg: { c1: 'bg' }, layers: [shape('circle', 'Círculo', -.12, tall ? .32 : .26, 1.24, 1.24 * r, { fill: 'bg2' }), ...stack([t0], { x: .06, y: top, w: .88, h: tall ? .36 : .37 }, W, H), photo(tall ? .16 : cut ? .3 : .42, tall ? .355 : cut ? .32 : .43, tall ? .68 : cut ? .66 : .52, tall ? .4 : cut ? .52 : .48, { rot: cut ? 7 : -3, radius: 20 }), ...stack(rest, { x: .06, y: tall ? .74 : .66, w: tall ? .88 : .4, h: tall ? .16 : .29, anchor: 'bottom' }, W, H)] };
    }
    case 'natural': {
      const A = wide ? { x: .06, y: .1, w: .4, h: .8, anchor: 'center' } : cut ? { x: .08, y: top, w: .84, h: tall ? .33 : .37 } : { x: .08, y: tall ? .6 : .56, w: .84, h: bot - (tall ? .6 : .56), anchor: 'bottom' };
      const tx = stack(std(lowRes ? 76 : 100, 34, { title: { lh: 1.08 }, btn: { box: { fill: 'accent', radius: 999 } } }), A, W, H);
      if (!cut) return { bg: { c1: 'bg' }, layers: [photo(0, 0, 1, 1), wide ? shape('scrim', 'Luz', 0, 0, .66, 1, { fill: 'bg', dir: 'left' }) : shape('scrim', 'Luz', 0, .38, 1, .62, { fill: 'bg' }), ...tx] };
      return { bg: { kind: 'v', c1: 'bg', c2: 'bg2' }, layers: [shape('circle', 'Sol', wide ? .56 : .14, wide ? .08 : tall ? .42 : .4, wide ? .4 : .72, (wide ? .4 : .72) * r, { fill: 'bg', opacity: .75 }), shape('circle', 'Chão', wide ? .3 : -.3, .84, wide ? 1 : 1.6, .5, { fill: 'accent', opacity: .28 }), wide ? photo(.55, .08, .42, .82) : photo(.14, tall ? .45 : .44, .72, tall ? .45 : .48), ...tx] };
    }
    case 'editorial': {
      const cap = T('Legenda', !ben && !offer ? c.product : c.title, 28, { color: 'accent' });
      const items = [HD(main, ben ? 150 : tall ? 176 : wide ? 170 : 132, { lh: .98 }), !ben && T('Texto', offer ? c.cond : c.sub, 32), one && T('Preço', [c.price, c.cond].filter(Boolean).join('  ·  '), 32, { color: 'accent', weight: 600, gap: 12 }), (one || offer) && T('Chamada', c.cta, 34, { weight: 600, gap: 30, box: { fill: 'ink', radius: 0 }, color: 'bg' })];
      const A = wide ? { x: .05, y: .3, w: .5, h: .62, anchor: 'bottom' } : { x: .07, y: tall ? .56 : .55, w: .86, h: bot - (tall ? .56 : .55), anchor: 'bottom' };
      return { bg: { kind: 'radial', c1: 'bg2', c2: 'bg', cx: wide ? .72 : .5, cy: .32 }, layers: [
        cut ? wide ? photo(.52, .06, .46, 1.02) : photo(.1, tall ? .12 : .1, .8, tall ? .46 : .46) : photo(0, 0, 1, 1),
        wide ? shape('scrim', 'Sombra', 0, 0, cut ? .7 : .75, 1, { fill: 'bg', dir: 'left' }) : shape('scrim', 'Sombra', 0, cut ? .52 : .34, 1, cut ? .48 : .66, { fill: 'bg', opacity: cut ? .8 : 1 }),
        ...(c.title !== c.product || ben || offer ? stack([cap], { x: A.x, y: top - .015, w: .6, h: .06 }, W, H) : []), ...stack(items, A, W, H)] };
    }
    default: { // promo
      const showP = (one || offer) && c.price;
      const tt = HD(ben ? main : c.title, wide ? 118 : 104, { lh: 1.02, upper: true });
      const seal = (x, y, w) => showP ? [shape('burst', 'Selo', x, y, w, w * r, { fill: 'accent' }), ...stack([T('Preço', c.price, 150, { font: st.head, weight: st.hw, color: 'onAccent', lh: 1 })], { x: x + w * .12, y: y + w * r * .2, w: w * .76, h: w * r * .6, align: 'center', anchor: 'center' }, W, H)] : [];
      const foot = (one || offer) ? btn(c.cta, 50, { box: { fill: 'ink', radius: 16 }, color: 'bg', font: st.head, weight: st.hw, gap: 26 }) : null;
      const sub = T('Texto', ben ? c.product : c.sub, 38), cond = (one || offer) && T('Condições', c.cond, 32, { gap: 14 });
      if (wide) return { bg: { c1: 'bg' }, layers: [shape('circle', 'Fundo', .5, -.2, .62, .62 * r, { fill: 'bg2' }), cut ? photo(.5, .06, .3, .88) : photo(.5, .1, .44, .8, { radius: 24 }), ...seal(cut ? .72 : .78, .3, .25), ...stack([tt, sub, cond, foot], { x: .05, y: .08, w: .43, h: .84, anchor: 'center' }, W, H)] };
      return { bg: { c1: 'bg' }, layers: [shape('circle', 'Fundo', -.1, tall ? .33 : .32, 1.2, 1.2 * r, { fill: 'bg2' }), ...stack([tt, sub], { x: .07, y: top, w: .86, h: tall ? .24 : .27, align: 'center' }, W, H), cut ? photo(showP ? .05 : .2, tall ? .35 : .35, .6, tall ? .4 : showP ? .43 : .56) : photo(.07, tall ? .35 : .35, .86, tall ? .4 : showP ? .42 : .56, { radius: 24 }), ...seal(.54, tall ? .4 : .37, .42), ...stack([cond, foot], { x: .07, y: tall ? .77 : .8, w: .86, h: bot - (tall ? .77 : .8), align: 'center', anchor: 'bottom' }, W, H)] };
    }
  }
}

export function paletteFor(project, styleId = project.styleId) {
  const st = style(styleId);
  if (project.palette === 'foto') { const e = project.media.map(photoPalette).find(Boolean); if (e) return e; }
  return { ...(st.palettes[project.palette] || st.palettes[0]) };
}
export function makePiece(project, formatId, styleId = project.styleId) {
  const f = format(formatId);
  return { id: uid('p'), formatId, styleId, name: f.name, palette: paletteFor(project, styleId), motion: style(styleId).motion, photo: { brilho: 0, contraste: 0, saturacao: 0, calor: 0 }, slides: compose(project, formatId, styleId), updatedAt: Date.now() };
}
/** Os projetos de exemplo guardam só o briefing; as peças nascem aqui, com id estável. */
export function hydrate(p) {
  if (p.pieces || p.deleted) return p;
  p.pieces = p.formats.map((id) => ({ ...makePiece(p, id), id: `${p.id}-${id}`, updatedAt: p.updatedAt }));
  return p;
}
export const hasPhotoPalette = (p) => p.media.some((m) => mediaOf(m.id)?.probe);
