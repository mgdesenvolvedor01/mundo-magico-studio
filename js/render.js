/**
 * Renderizador único de peças. Miniaturas, pré-visualização, editor e
 * exportação passam por aqui. A peça é JSON puro (cenas e camadas):
 * x, y, w, h são frações do quadro; tamanhos de texto são px na base 1080.
 */
import { format } from './config.js';
import { mediaOf, treated } from './media.js';
import { readable, rgba, clamp } from './util.js';

export const color = (pal, c) => c === 'onAccent' ? readable(pal.accent) : c === 'onBg2' ? readable(pal.bg2, pal.bg, pal.ink) : pal[c] || c || '#000000';
export const total = (p) => p.slides.reduce((a, s) => a + s.duration, 0);
export const animated = (p) => format(p.formatId).kind === 'animado';

const wrap = (ctx, text, max) => {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) {
      const t = line ? line + ' ' + w : w;
      if (line && ctx.measureText(t).width > max) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
};
/** Mede um bloco de texto. Usado também na composição, para a pilha nunca se sobrepor. */
export function layoutText(ctx, l, W, H) {
  const u = Math.min(W, H) / 1080, px = l.size * u;
  ctx.font = `${l.weight || 400} ${px}px "${l.font}", sans-serif`;
  const pad = l.box ? { x: px * .85, y: px * .5 } : { x: 0, y: 0 };
  const max = l.w * W - pad.x * 2, txt = l.upper ? String(l.text).toUpperCase() : l.text;
  const lines = wrap(ctx, txt, max), lh = px * (l.lh || 1.2);
  const tw = Math.max(...lines.map((s) => ctx.measureText(s).width), 1);
  const w = l.box ? tw + pad.x * 2 : l.w * W, h = lines.length * lh + pad.y * 2;
  const x0 = l.x * W, x = l.box ? (l.align === 'center' ? x0 + (l.w * W - w) / 2 : l.align === 'right' ? x0 + l.w * W - w : x0) : x0;
  return { lines, px, lh, x, y: l.y * H, w, h, pad, overflow: tw > max + 1 };
}
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); };
function path(c, kind, x, y, w, h, r) {
  if (kind === 'circle') { c.beginPath(); c.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, 7); }
  else if (kind === 'arch') { const a = Math.min(w / 2, h); c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + a); c.arc(x + w / 2, y + a, w / 2, Math.PI, 0); c.lineTo(x + w, y + h); c.closePath(); }
  else if (kind === 'burst') { const n = 18; c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = i / n * Math.PI, k = i % 2 ? .9 : 1; c.lineTo(x + w / 2 + Math.cos(a) * w / 2 * k, y + h / 2 + Math.sin(a) * h / 2 * k); } c.closePath(); }
  else rr(c, x, y, w, h, r || 0);
}
function drawPhoto(c, l, piece, x, y, w, h, u, zoomT) {
  const src = l.mediaId && treated(l.mediaId, piece.photo), e = mediaOf(l.mediaId);
  if (!src) {
    c.save(); c.setLineDash([10 * u, 8 * u]); c.lineWidth = 2.5 * u; c.strokeStyle = rgba(color(piece.palette, 'ink'), .45); c.fillStyle = rgba(color(piece.palette, 'bg'), .82);
    path(c, l.mask, x, y, w, h, (l.radius || 0) * u); c.fill(); c.stroke(); c.setLineDash([]);
    c.fillStyle = rgba(color(piece.palette, 'ink'), .7); c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `500 ${30 * u}px "Red Hat Text", sans-serif`;
    c.fillText(e?.error ? 'Mídia indisponível' : 'Sua foto aqui', x + w / 2, y + h / 2); c.restore(); return;
  }
  const sw = src.videoWidth || src.width, sh = src.videoHeight || src.height;
  const z = (l.zoom || 1) * zoomT, k = (l.fit === 'contain' ? Math.min(w / sw, h / sh) : Math.max(w / sw, h / sh)) * z;
  const dw = sw * k, dh = sh * k, fx = (l.panX || 0) / 100, fy = (l.panY || 0) / 100;
  const dx = x + (w - dw) / 2 + fx * w * .5, dy = y + (h - dh) * (l.fit === 'contain' && l.anchor === 'bottom' ? 1 : .5) + fy * h * .5;
  c.save();
  if (l.fit !== 'contain') { path(c, l.mask, x, y, w, h, (l.radius || 0) * u); c.clip(); }
  else if (l.shadow) {
    c.save(); const ew = dw * .92, ey = dy + dh; const g = c.createRadialGradient(0, 0, 0, 0, 0, ew / 2);
    g.addColorStop(0, 'rgba(0,0,0,.42)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.translate(dx + dw / 2, ey - dh * .012); c.scale(1, .09); c.fillStyle = g; c.beginPath(); c.arc(0, 0, ew / 2, 0, 7); c.fill(); c.restore();
  }
  c.imageSmoothingQuality = 'high'; c.drawImage(src, dx, dy, dw, dh); c.restore();
}
const ease = (t) => 1 - (1 - t) ** 3;
const back = (t) => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;

function drawSlide(ctx, piece, i, t, W, H, boxes) {
  const s = piece.slides[i], pal = piece.palette, u = Math.min(W, H) / 1080, b = s.bg || {};
  const c1 = color(pal, b.c1 || 'bg'), c2 = color(pal, b.c2 || 'bg');
  if (b.kind === 'v') { const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; }
  else if (b.kind === 'radial') { const g = ctx.createRadialGradient(W * (b.cx ?? .5), H * (b.cy ?? .4), 0, W * (b.cx ?? .5), H * (b.cy ?? .4), Math.max(W, H) * .72); g.addColorStop(0, c1); g.addColorStop(1, c2); ctx.fillStyle = g; }
  else ctx.fillStyle = c1;
  ctx.fillRect(0, 0, W, H);
  const mo = piece.motion || 'suave', live = t != null && mo !== 'nenhum';
  let n = 0;
  for (const l of s.layers) {
    if (l.hidden) continue;
    let a = l.opacity ?? 1, ox = 0, oy = 0, sc = 1, z = 1;
    if (live) {
      const still = l.type === 'shape' && (l.w > .9 || l.shape === 'scrim');
      const p = still ? 1 : clamp((t - .1 - n * (mo === 'cinema' ? .22 : .12)) / (mo === 'cinema' ? .9 : mo === 'suave' ? .7 : .45), 0, 1);
      if (!still) n++;
      if (mo === 'dinamico') { a *= clamp(p * 2, 0, 1); ox = (ease(p) - 1) * W * .08; }
      else if (mo === 'impacto') { a *= clamp(p * 3, 0, 1); sc = .7 + .3 * (p ? back(p) : 0); }
      else { a *= ease(p); oy = (1 - ease(p)) * H * .025; }
      if (l.type === 'photo') z = 1 + (mo === 'cinema' ? .09 : .045) * (l.fit === 'contain' ? 1 : 1) * t / s.duration;
    }
    let x = l.x * W, y = l.y * H, w = l.w * W, h = (l.h || 0) * H, tl = null;
    if (l.type === 'text') { tl = layoutText(ctx, l, W, H); ({ x, y, w, h } = tl); }
    if (l.type === 'shape' && l.square) h = w;
    boxes?.push({ id: l.id, x, y, w, h, rot: l.rot || 0 });
    if (a <= 0) continue;
    ctx.save(); ctx.globalAlpha *= a;
    ctx.translate(x + w / 2 + ox, y + h / 2 + oy); if (l.rot) ctx.rotate(l.rot * Math.PI / 180); if (sc !== 1) ctx.scale(sc, sc); ctx.translate(-x - w / 2, -y - h / 2);
    if (l.type === 'photo') drawPhoto(ctx, l, piece, x, y, w, h, u, z);
    else if (l.type === 'shape') {
      const col = color(pal, l.fill);
      if (l.shape === 'scrim') { const up = l.dir !== 'down', side = l.dir === 'left'; const g = side ? ctx.createLinearGradient(x, 0, x + w, 0) : up ? ctx.createLinearGradient(0, y + h, 0, y) : ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, rgba(col, .97)); g.addColorStop(.55, rgba(col, .86)); g.addColorStop(1, rgba(col, 0)); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); }
      else { path(ctx, l.shape, x, y, w, h, (l.radius || 0) * u); if (l.fill) { ctx.fillStyle = col; ctx.fill(); } if (l.stroke) { ctx.strokeStyle = color(pal, l.stroke); ctx.lineWidth = (l.lineW || 2) * u; ctx.stroke(); } }
    } else {
      if (l.box) { ctx.fillStyle = color(pal, l.box.fill); rr(ctx, x, y, w, h, (l.box.radius ?? 12) * u); ctx.fill(); }
      ctx.fillStyle = color(pal, l.color); ctx.textBaseline = 'middle';
      const al = l.box ? 'center' : l.align || 'left'; ctx.textAlign = al;
      const tx = al === 'center' ? x + w / 2 : al === 'right' ? x + w : x;
      ctx.font = `${l.weight || 400} ${tl.px}px "${l.font}", sans-serif`;
      tl.lines.forEach((ln, k) => {
        const ty = y + tl.pad.y + tl.lh * (k + .5) + tl.px * .03; ctx.fillText(ln, tx, ty);
        if (l.strike) { const tw = ctx.measureText(ln).width, x0 = al === 'center' ? tx - tw / 2 : al === 'right' ? tx - tw : tx; ctx.fillRect(x0, ty, tw, Math.max(2, tl.px * .06)); }
      });
    }
    ctx.restore();
  }
}
let off;
/** Desenha a peça. opts: { slide } quadro parado; { t } tempo em segundos da peça inteira. */
export function render(cv, piece, { slide = 0, t = null, width, boxes } = {}) {
  const f = format(piece.formatId), W = Math.round(width || f.w), H = Math.round(W * f.h / f.w);
  if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  const ctx = cv.getContext('2d'); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 1;
  if (t == null) { drawSlide(ctx, piece, clamp(slide, 0, piece.slides.length - 1), null, W, H, boxes); return { slide }; }
  const at = locate(piece, t), i = at.slide, lt = at.local;
  if (i > 0 && lt < .3 && piece.motion !== 'nenhum') {
    drawSlide(ctx, piece, i - 1, piece.slides[i - 1].duration, W, H);
    off ||= document.createElement('canvas'); if (off.width !== W || off.height !== H) { off.width = W; off.height = H; }
    const o = off.getContext('2d'); o.globalAlpha = 1; drawSlide(o, piece, i, lt, W, H);
    ctx.globalAlpha = lt / .3; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1;
  } else drawSlide(ctx, piece, i, lt, W, H);
  return { slide: i };
}
export function locate(piece, t) {
  let acc = 0; const T = total(piece); t = clamp(t, 0, T - .001);
  for (let i = 0; i < piece.slides.length; i++) { const d = piece.slides[i].duration; if (t < acc + d) return { slide: i, local: t - acc, start: acc }; acc += d; }
  return { slide: 0, local: 0, start: 0 };
}
export const startOf = (piece, i) => piece.slides.slice(0, i).reduce((a, s) => a + s.duration, 0);
/** Momento em que a cena já está montada: a melhor imagem parada dela. */
export const mediaIds = (piece) => [...new Set(piece.slides.flatMap((s) => s.layers.filter((l) => l.type === 'photo' && l.mediaId).map((l) => l.mediaId)))];
