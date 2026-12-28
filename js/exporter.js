// Exportação local: tudo aqui é renderizado de verdade no navegador.
import { render, total, animated, locate, startOf } from './render.js';
import { mediaOf, seekVideos, followVideos, pauseVideos, clip } from './media.js';
import { store } from './store.js';
import { format } from './config.js';
import { GIFEncoder, quantize, applyPalette } from '../vendor/gifenc.js';

const toBlob = (cv, type, q) => new Promise((ok, no) => cv.toBlob((b) => b ? ok(b) : no(new Error('Não consegui gerar o arquivo.')), type, q));

export async function still(piece, { slide = 0, type = 'image/png', scale = 1 }) {
  const cv = document.createElement('canvas'); render(cv, piece, { slide, width: format(piece.formatId).w * scale });
  return toBlob(cv, type, .92);
}
export async function gif(piece, { width = 480, fps = 12, onProgress, signal }) {
  const cv = document.createElement('canvas'), enc = GIFEncoder(), T = animated(piece) ? total(piece) : piece.slides.length * 2, n = Math.max(1, Math.round(T * fps));
  pauseVideos(piece);
  for (let i = 0; i < n; i++) {
    if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    const t = i / fps, w = locate(piece, t); await seekVideos(piece, w.slide, w.local);
    render(cv, piece, { t, width });
    const { data } = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height);
    const pal = quantize(data, 256); enc.writeFrame(applyPalette(data, pal), cv.width, cv.height, { palette: pal, delay: Math.round(1000 / fps) });
    onProgress?.((i + 1) / n); if (i % 2) await new Promise((r) => setTimeout(r));
  }
  enc.finish(); return new Blob([enc.bytes()], { type: 'image/gif' });
}
export const webmType = () => ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find((t) => window.MediaRecorder?.isTypeSupported?.(t));
/** Gravação em tempo real da prévia  (sem áudio). Reserva para navegadores que não geram MP4. */
export async function webm(piece, { width = 720, onProgress, signal }) {
  const type = webmType(); if (!type) throw new Error('Este navegador não grava WebM. Use o Chrome ou o Edge, ou exporte em GIF.');
  const cv = document.createElement('canvas'); render(cv, piece, { t: 0, width });
  const stream = cv.captureStream(30), rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 6e6 }), parts = [], T = total(piece);
  rec.ondataavailable = (e) => e.data.size && parts.push(e.data);
  await seekVideos(piece, 0, 0);
  const end = new Promise((r) => { rec.onstop = r; }); rec.start(250); const t0 = performance.now();
  try {
    await new Promise((ok, no) => {
      const tick = () => { if (signal?.aborted) return no(new DOMException('Cancelado', 'AbortError')); const t = (performance.now() - t0) / 1000, w = locate(piece, t); followVideos(piece, w.slide, w.local); render(cv, piece, { t: Math.min(t, T), width }); onProgress?.(Math.min(1, t / T)); t >= T ? ok() : setTimeout(tick, 1000 / 32); };
      tick();
    });
  } finally { if (rec.state !== 'inactive') rec.stop(); await end; stream.getTracks().forEach((t) => t.stop()); pauseVideos(piece); }
  return new Blob(parts, { type: 'video/webm' });
}

// ---------- MP4 no próprio aparelho (WebCodecs) ----------
const H264 = ['avc1.640028', 'avc1.4d0028', 'avc1.42e028', 'avc1.42001f'];
async function videoConfig(width, height) {
  if (!window.VideoEncoder) return null;
  for (const codec of H264) { const c = { codec, width, height, bitrate: width * height > 1e6 ? 9e6 : 5e6, framerate: 30, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch { } }
  return null;
}
export const mp4Sizes = async (f) => { const out = []; for (const k of [1, 2 / 3]) { const w = Math.round(f.w * k / 2) * 2, h = Math.round(f.h * k / 2) * 2; if (await videoConfig(w, h)) out.push(w); } return out; };
/** Procura uma faixa de áudio no arquivo (MP4/MOV: 'soun'; WebM: 'A_'), para não confundir vídeo mudo com som que não abriu. */
function hasSound(u) {
  const find = (sig, a, b) => { for (let i = a; i < b - sig.length; i++) { let k = 0; while (k < sig.length && u[i + k] === sig[k]) k++; if (k === sig.length) return true; } return false; };
  const n = u.length, e = 4e6, near = (sig) => find(sig, 0, Math.min(n, e)) || (n > e && find(sig, Math.max(0, n - e), n)); return near([115, 111, 117, 110]) || near([65, 95, 79, 80, 85, 83]) || near([65, 95, 86, 79, 82]);
}
/** Junta o som dos vídeos da pessoa, no trecho e na velocidade de cada cena. */
async function soundtrack(piece, project) {
  const parts = [], bufs = new Map(), rate = 48000; let lost = false;
  for (let i = 0; i < piece.slides.length; i++) for (const l of piece.slides[i].layers) {
    const m = l.type === 'photo' && !l.hidden && !l.mudo && project.media.find((x) => x.id === l.mediaId); if (m?.type !== 'video') continue;
    if (!bufs.has(m.id)) { let b = null; try { const data = await (await store.mediaBlob(m)).arrayBuffer(), has = hasSound(new Uint8Array(data)); b = await new OfflineAudioContext(2, 1, rate).decodeAudioData(data).catch(() => { lost ||= has; return null; }); } catch { lost = true; } bufs.set(m.id, b); }
    if (bufs.get(m.id)) parts.push({ b: bufs.get(m.id), l, at: startOf(piece, i), d: piece.slides[i].duration });
  }
  if (!parts.length) return { buffer: null, lost };
  const ac = new OfflineAudioContext(2, Math.ceil(total(piece) * rate), rate);
  for (const p of parts) {
    const { a, b, vel } = clip(p.l, mediaOf(p.l.mediaId)?.duration || p.b.duration), s = ac.createBufferSource(), g = ac.createGain();
    s.buffer = p.b; s.playbackRate.value = vel; s.loop = true; s.loopStart = a; s.loopEnd = Math.min(b, p.b.duration);
    g.gain.setValueAtTime(0, p.at); g.gain.linearRampToValueAtTime(1, p.at + .04); g.gain.setValueAtTime(1, Math.max(p.at + .04, p.at + p.d - .06)); g.gain.linearRampToValueAtTime(0, p.at + p.d);
    s.connect(g).connect(ac.destination); s.start(p.at, a); s.stop(p.at + p.d);
  }
  return { buffer: await ac.startRendering(), lost };
}
async function audioConfig() {
  if (!window.AudioEncoder) return null;
  for (const [codec, mux] of [['mp4a.40.2', 'aac'], ['opus', 'opus']]) { const c = { codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 }; try { if ((await AudioEncoder.isConfigSupported(c)).supported) return { c, mux }; } catch { } }
  return null;
}
/** Devolve { blob, som }: som é 'com' (AAC), 'opus', 'sem' ou 'perdido'. */
export async function mp4(piece, project, { width = 1080, fps = 30, onProgress, signal }) {
  const { Muxer, ArrayBufferTarget } = await import('../vendor/mp4-muxer.js');
  const f = format(piece.formatId), height = Math.round(width * f.h / f.w / 2) * 2, conf = await videoConfig(width, height);
  if (!conf) throw new Error('Este navegador não gera MP4 neste tamanho. Use o Chrome ou o Edge atualizados.');
  const { buffer, lost } = await soundtrack(piece, project), ac = buffer && await audioConfig(), som = buffer && ac ? (ac.mux === 'aac' ? 'com' : 'opus') : lost || buffer ? 'perdido' : 'sem';
  const mux = new Muxer({ target: new ArrayBufferTarget(), fastStart: 'in-memory', video: { codec: 'avc', width, height, frameRate: fps }, ...(ac ? { audio: { codec: ac.mux, sampleRate: 48000, numberOfChannels: 2 } } : {}) });
  let fail = null; const onErr = (e) => { fail ||= e; }, stop = () => { if (signal?.aborted) throw new DOMException('Cancelado', 'AbortError'); if (fail) throw new Error('O aparelho não conseguiu gerar o vídeo. Tente o tamanho menor.'); };
  const ve = new VideoEncoder({ output: (c, m) => mux.addVideoChunk(c, m), error: onErr }); let ae = null;
  try {
    ve.configure(conf); const cv = document.createElement('canvas'), n = Math.round(total(piece) * fps); pauseVideos(piece);
    for (let i = 0; i < n; i++) {
      stop(); const t = i / fps, w = locate(piece, t); await seekVideos(piece, w.slide, w.local); render(cv, piece, { t, width });
      const fr = new VideoFrame(cv, { timestamp: Math.round(i * 1e6 / fps), duration: Math.round(1e6 / fps) }); ve.encode(fr, { keyFrame: i % 60 === 0 }); fr.close();
      onProgress?.((i + 1) / n * .96); do await new Promise((r) => setTimeout(r)); while (ve.encodeQueueSize > 5 && !fail && !signal?.aborted);
    }
    await ve.flush(); stop();
    if (ac) {
      ae = new AudioEncoder({ output: (c, m) => mux.addAudioChunk(c, m), error: onErr }); ae.configure(ac.c); const L = buffer.getChannelData(0), R = buffer.getChannelData(1), step = 4800;
      for (let i = 0; i < L.length; i += step) { const k = Math.min(step, L.length - i), data = new Float32Array(k * 2); data.set(L.subarray(i, i + k)); data.set(R.subarray(i, i + k), k); const d = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(i / 48000 * 1e6), data }); ae.encode(d); d.close(); }
      await ae.flush(); stop();
    }
    mux.finalize(); onProgress?.(1); return { blob: new Blob([mux.target.buffer], { type: 'video/mp4' }), som };
  } catch (e) { stop(); throw e; } finally { for (const x of [ve, ae]) if (x && x.state !== 'closed') x.close(); }
}

let dl;
export const downloads = () => dl ||= window.claude?.use ? window.claude.use('downloads') : Promise.resolve(null);
export async function save(filename, data) {
  const d = await downloads();
  if (d) return d.save({ filename, data });
  if (window.claude) throw Object.assign(new Error('unavailable'), { code: 'unavailable' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(data); a.download = filename; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Compartilhar direto com outros aplicativos (celular). */
const asFile = ([n, b]) => new File([b], n, { type: b.type });
export const canShare = (files) => { try { return !window.claude && !!navigator.canShare?.({ files: files.map(asFile) }); } catch { return false; } };
export const share = (files) => navigator.share({ files: files.map(asFile) });
