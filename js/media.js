// Leitura, análise e cache de fotos e vídeos.
import { store } from './store.js';
import { mix, lum } from './util.js';

const cache = new Map();
/** MB por arquivo: a conta do Claude aceita 32; no app instalado o arquivo fica no aparelho. */
export const LIMIT = window.claude ? 32 : 300;
const MAX = 2160;
export const mediaOf = (id) => cache.get(id);
/** A sincronização chama isto quando a foto que faltava chega. */
export const forget = (id) => cache.delete(id);

function probeImage(src) {
  const s = 64, c = document.createElement('canvas'); c.width = c.height = s;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, s, s);
  const d = x.getImageData(0, 0, s, s).data;
  const at = (i, j) => d[(j * s + i) * 4 + 3];
  const cutout = [at(1, 1), at(s - 2, 1), at(1, s - 2), at(s - 2, s - 2)].filter((a) => a < 40).length >= 3;
  const bins = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const k = (d[i] >> 5) + ',' + (d[i + 1] >> 5) + ',' + (d[i + 2] >> 5);
    const b = bins.get(k) || [0, 0, 0, 0]; b[0]++; b[1] += d[i]; b[2] += d[i + 1]; b[3] += d[i + 2]; bins.set(k, b);
  }
  const hex = (b) => '#' + [1, 2, 3].map((i) => Math.round(b[i] / b[0]).toString(16).padStart(2, '0')).join('');
  const sat = (b) => { const v = [1, 2, 3].map((i) => b[i] / b[0]); return Math.max(...v) - Math.min(...v); };
  const all = [...bins.values()];
  const main = all.slice().sort((a, b) => b[0] - a[0])[0];
  const vivid = all.slice().sort((a, b) => sat(b) * Math.sqrt(b[0]) - sat(a) * Math.sqrt(a[0]))[0];
  return { cutout, main: main ? hex(main) : '#888888', vivid: vivid ? hex(vivid) : '#888888' };
}
/** Paleta de peça montada com as cores reais da foto. */
export function photoPalette(m) {
  const e = cache.get(m?.id); if (!e?.probe) return null;
  const { vivid } = e.probe, dark = lum(vivid) < .35;
  return { name: 'Cores da foto', bg: dark ? mix(vivid, '#ffffff', .86) : mix(vivid, '#000000', .84), bg2: dark ? mix(vivid, '#ffffff', .52) : mix(vivid, '#000000', .58), ink: dark ? mix(vivid, '#000000', .78) : mix(vivid, '#ffffff', .9), accent: dark ? mix(vivid, '#000000', .15) : vivid };
}
const loadImg = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('imagem')); i.src = url; });
const loadVid = (url) => new Promise((ok, no) => {
  const v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.preload = 'auto';
  const t = setTimeout(() => no(new Error('video')), 15000);
  v.onloadeddata = () => { clearTimeout(t); ok(v); }; v.onerror = () => { clearTimeout(t); no(new Error('video')); }; v.src = url; v.load();
});
export async function ensure(m) {
  if (!m) return null;
  const c = cache.get(m.id); if (c) return c.promise;
  const e = { m }; cache.set(m.id, e);
  e.promise = (async () => {
    try {
      const url = await store.mediaUrl(m); if (!url) throw new Error('ausente');
      e.url = url;
      if (m.type === 'video') { const v = await loadVid(url); e.src = v; e.w = v.videoWidth; e.h = v.videoHeight; e.duration = v.duration; }
      else {
        const i = await loadImg(url); const w = i.naturalWidth || m.w || 900, h = i.naturalHeight || m.h || 1200, k = Math.min(1, MAX / Math.max(w, h));
        const cv = document.createElement('canvas'); cv.width = Math.round(w * k); cv.height = Math.round(h * k);
        cv.getContext('2d').drawImage(i, 0, 0, cv.width, cv.height); e.src = cv; e.w = cv.width; e.h = cv.height; e.fullW = w; e.fullH = h;
      }
      e.probe = probeImage(e.src);
    } catch (err) { e.error = err; }
    return e;
  })();
  return e.promise;
}
export const ensureAll = (list) => Promise.all((list || []).map(ensure));

/** Recebe um arquivo do usuário e devolve o registro de mídia do projeto. */
export async function ingest(file) {
  const type = file.type.startsWith('image/') ? 'image' : file.type.startsWith('video/') ? 'video' : null;
  if (!type) throw new Error(`${file.name}: envie uma foto (JPG, PNG, WebP) ou um vídeo (MP4, WebM).`);
  if (file.size > LIMIT * 1048576) throw new Error(`${file.name}: o limite é ${LIMIT} MB por arquivo.`);
  const url = URL.createObjectURL(file);
  try { if (type === 'image') await loadImg(url); else await loadVid(url); }
  catch { throw new Error(`${file.name}: este navegador não consegue abrir o arquivo. Tente JPG, PNG ou MP4.`); }
  const { id } = await store.upload(file);
  const m = { id, type, name: file.name };
  const e = await ensure(m);
  if (e.error) throw new Error(`${file.name}: não consegui ler o arquivo depois do envio.`);
  Object.assign(m, { w: e.fullW || e.w, h: e.fullH || e.h, cutout: e.probe.cutout }); if (e.duration) m.duration = Math.round(e.duration * 10) / 10;
  return m;
}

// ---------- vídeos na cena: corte, velocidade e som ----------
const vids = (piece, i) => (piece.slides[i]?.layers || []).filter((l) => l.type === 'photo' && !l.hidden && cache.get(l.mediaId)?.src instanceof HTMLVideoElement).map((l) => ({ l, v: cache.get(l.mediaId).src }));
/** Trecho usado do vídeo: início, fim e velocidade. */
export function clip(l, dur) { const a = Math.min(l.ini || 0, Math.max(0, dur - .1)), b = l.fim > a + .1 ? Math.min(l.fim, dur) : dur; return { a, b, vel: l.vel || 1 }; }
const at = (l, v, t) => { const { a, b, vel } = clip(l, v.duration); return a + (t * vel) % (b - a); };
const seekTo = (v, t) => new Promise((ok) => { if (Math.abs(v.currentTime - t) < .004 && v.readyState > 1 && !v.seeking) return ok(); const T = setTimeout(ok, 1500); v.onseeked = () => { clearTimeout(T); v.onseeked = null; ok(); }; v.currentTime = t; });
/** Quadro exato, para exportar e para a peça parada. */
export async function seekVideos(piece, i, t) { for (const { l, v } of vids(piece, i)) { if (!v.paused) v.pause(); await seekTo(v, at(l, v, t)); } }
/** Acompanha a reprodução em tempo real no editor. */
export function followVideos(piece, i, t) {
  const now = vids(piece, i), on = new Set(now.map((x) => x.v));
  for (const m of new Set(piece.slides.flatMap((s) => s.layers.map((l) => l.mediaId)))) { const v = cache.get(m)?.src; if (v instanceof HTMLVideoElement && !on.has(v) && !v.paused) v.pause(); }
  for (const { l, v } of now) { const w = at(l, v, t); v.muted = !!l.mudo; if (v.playbackRate !== (l.vel || 1)) v.playbackRate = l.vel || 1; if (Math.abs(v.currentTime - w) > .3 && !v.seeking) v.currentTime = w; if (v.paused) v.play().catch(() => { v.muted = true; v.play().catch(() => { }); }); }
}
export function pauseVideos(piece) { for (const s of piece.slides) for (const l of s.layers) { const v = cache.get(l.mediaId)?.src; if (v instanceof HTMLVideoElement) { v.pause(); v.muted = true; } } }

// Tratamento de luz e cor, por pixel (funciona em todos os navegadores).
const baked = new Map();
export function treated(id, t) {
  const e = cache.get(id); if (!e?.src) return null;
  if (e.m.type === 'video' || !t || !(t.brilho || t.contraste || t.saturacao || t.calor)) return e.src;
  const key = [id, t.brilho | 0, t.contraste | 0, t.saturacao | 0, t.calor | 0].join('|');
  if (baked.has(key)) return baked.get(key);
  const k = Math.min(1, 1300 / Math.max(e.w, e.h)), c = document.createElement('canvas'); c.width = Math.round(e.w * k); c.height = Math.round(e.h * k);
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(e.src, 0, 0, c.width, c.height);
  const im = x.getImageData(0, 0, c.width, c.height), d = im.data;
  const b = (t.brilho || 0) * 1.1, ct = 1 + (t.contraste || 0) / 100, s = 1 + (t.saturacao || 0) / 100, w = (t.calor || 0) * .5;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    let r = (d[i] - 128) * ct + 128 + b + w, g = (d[i + 1] - 128) * ct + 128 + b, u = (d[i + 2] - 128) * ct + 128 + b - w;
    const l = .299 * r + .587 * g + .114 * u; d[i] = l + (r - l) * s; d[i + 1] = l + (g - l) * s; d[i + 2] = l + (u - l) * s;
  }
  x.putImageData(im, 0, 0);
  if (baked.size > 24) baked.delete(baked.keys().next().value);
  baked.set(key, c); return c;
}
