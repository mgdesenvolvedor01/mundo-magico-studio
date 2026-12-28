/**
 * Editor de imagens e editor de vídeos. É a mesma mesa: a peça animada
 * ganha linha do tempo, duração de cena e movimento.
 */
import { $, $$, html, raw, icon, toast, debounce, clone, uid, clamp, slug, plural } from '../util.js';
import { FONTS, STYLES, MOTIONS, format, style } from '../config.js';
import { store } from '../store.js';
import { hydrate, compose, paletteFor, hasPhotoPalette } from '../compose.js';
import { openCutout } from './cutout.js';
import { canLaunch } from './launch.js';
import { ensureAll, ingest, mediaOf, clip, seekVideos, followVideos, pauseVideos } from '../media.js';
import { render, total, startOf, animated, locate, color, layoutText, mediaIds } from '../render.js';
import { prefs } from '../prefs.js';
import { run } from '../services/index.js';
import { claude, explain, permanent } from '../services/claude.js';
import { paint, thumb, fonts, options, askBtn } from '../ui.js';

let E = null, raf = 0;
const isVid = (x) => animated(x);
const slide = () => E.piece.slides[E.slide];
const sel = () => slide().layers.find((l) => l.id === E.sel);
const persist = debounce(() => E && store.save(E.project), 500);
addEventListener('pagehide', () => { if (E?.undo.length) store.save(E.project); });

function commit() {
  const now = JSON.stringify(E.piece); if (now === E.base) return;
  E.undo.push(E.base); if (E.undo.length > 60) E.undo.shift(); E.redo = []; E.base = now; E.piece.updatedAt = Date.now(); persist(); topbar();
}
function restore(json) { Object.assign(E.piece, JSON.parse(json)); E.base = JSON.stringify(E.piece); E.slide = clamp(E.slide, 0, E.piece.slides.length - 1); if (!sel()) E.sel = null; persist(); refresh(); }

function draw() {
  const c = $('#ed-cv'); if (!c) return; E.boxes = [];
  const w = Math.min(1080, Math.max(480, c.clientWidth * (devicePixelRatio || 1)));
  if (E.playing || E.scrub) { const r = render(c, E.piece, { t: E.t, width: w }); if (r.slide !== E.slide) { E.slide = r.slide; marks(); } }
  else render(c, E.piece, { slide: E.slide, width: w, boxes: E.boxes });
  overlay();
}
function overlay() {
  const o = $('#ed-sel'), b = !E.playing && !E.scrub && E.boxes.find((x) => x.id === E.sel), c = $('#ed-cv'); if (!o) return;
  o.hidden = !b; if (!b) return; const k = c.clientWidth / c.width;
  o.style.cssText = `left:${b.x * k}px;top:${b.y * k}px;width:${b.w * k}px;height:${b.h * k}px;transform:rotate(${b.rot}deg)`;
}
function fit() {
  const box = $('#ed-stage'), c = $('#ed-cv'); if (!box) return; const f = format(E.piece.formatId), W = box.clientWidth - 32, H = box.clientHeight - 32, k = Math.min(W / f.w, H / f.h);
  $('#ed-frame').style.width = f.w * k + 'px'; $('#ed-frame').style.height = f.h * k + 'px'; draw();
}

// ---------- painéis ----------
const swatches = (id, cur, none) => html`<div class="sw" role="group" aria-label="Cor">${none && html`<button type="button" data-act="setc" data-k="${id}" data-v="" aria-pressed="${!cur}" aria-label="Sem cor" class="no"></button>`}${['ink', 'accent', 'bg', 'bg2', 'onAccent'].map((c, i) => html`<button type="button" data-act="setc" data-k="${id}" data-v="${c}" aria-pressed="${cur === c}" aria-label="${['Texto', 'Destaque', 'Fundo', 'Fundo 2', 'Contraste do destaque'][i]}" title="${['Texto', 'Destaque', 'Fundo', 'Fundo 2', 'Contraste do destaque'][i]}" style="background:${color(E.piece.palette, c)}"></button>`)}<input type="color" id="c-${id}" data-k="${id}" aria-label="Outra cor" value="${color(E.piece.palette, cur || 'ink')}"></div>`;
const rng = (k, label, v, min, max, step = 1, suf = '') => html`<label class="rng"><span>${label}</span><output>${String(Math.round(v * 100) / 100).replace('.', ',')}${suf}</output><input type="range" id="r-${k}" data-k="${k}" data-suf="${suf}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
const seg = (k, cur, list) => html`<div class="seg" role="group">${list.map(([v, n]) => html`<button type="button" data-act="setv" data-k="${k}" data-v="${v}" aria-pressed="${String(cur) === v}">${n}</button>`)}</div>`;

function layerProps(l) {
  const tools = html`<div class="row tools"><button class="ib" data-act="lup" title="Trazer para frente" aria-label="Trazer para frente">${icon('up')}</button><button class="ib" data-act="ldown" title="Enviar para trás" aria-label="Enviar para trás">${icon('down')}</button><button class="ib" data-act="ldup" title="Duplicar camada" aria-label="Duplicar camada">${icon('copy')}</button><button class="ib" data-act="ldel" title="Excluir camada" aria-label="Excluir camada">${icon('trash')}</button></div>`;
  const common = html`${rng('rot', 'Rotação', l.rot || 0, -45, 45, 1, '°')}${rng('opacity', 'Opacidade', (l.opacity ?? 1) * 100, 0, 100, 1, '%')}`;
  if (l.type === 'text') return html`<div class="props"><div class="row between"><h3>Texto</h3>${tools}</div><textarea id="p-text" data-k="text" rows="3" aria-label="Conteúdo do texto">${l.text}</textarea>${sugg(l)}
    <label class="field"><span>Fonte</span><select id="p-font" data-k="font">${options(FONTS.map((f) => ({ id: f, name: f })), l.font)}</select></label>${rng('size', 'Tamanho', l.size, 14, 420)}${rng('wPct', 'Largura', l.w * 100, 10, 100, 1, '%')}
    <div class="field"><span>Peso e caixa</span>${seg('weight', l.weight >= 600 ? '700' : '400', [['400', 'Normal'], ['700', 'Forte']])}${seg('upper', !!l.upper, [['false', 'Aa'], ['true', 'AA']])}</div>
    <div class="field"><span>Alinhamento</span>${seg('align', l.align || 'left', [['left', 'Esquerda'], ['center', 'Centro'], ['right', 'Direita']])}</div>
    <div class="field"><span>Cor do texto</span>${swatches('color', l.color)}</div><div class="field"><span>Fundo do texto</span>${swatches('boxfill', l.box?.fill, true)}</div>${common}</div>`;
  const vd = l.type === 'photo' && mediaOf(l.mediaId)?.m.type === 'video' && mediaOf(l.mediaId).duration;
  if (l.type === 'photo') return html`<div class="props"><div class="row between"><h3>Foto ou vídeo</h3>${tools}</div>
    <label class="btn y up">${icon('image', 18)} Trocar por foto da galeria<input type="file" id="p-up" accept="image/*,video/*"></label>${E.project.media.length > 1 && html`<label class="field"><span>Ou use uma já enviada</span><select id="p-media" data-k="mediaId"><option value="">Sem foto</option>${options(E.project.media, l.mediaId)}</select></label>`}
    ${vd && html`<div class="field"><span>Cortar o vídeo</span>${rng('ini', 'Começa em', l.ini || 0, 0, Math.floor(vd * 10) / 10, .1, ' s')}${rng('fim', 'Termina em', Math.min(l.fim || vd, vd), .3, Math.ceil(vd * 10) / 10, .1, ' s')}<button class="link" data-act="fitclip">Ajustar a cena a este trecho</button></div><div class="field"><span>Velocidade</span>${seg('vel', l.vel || 1, [['0.5', '0,5×'], ['1', '1×'], ['1.5', '1,5×'], ['2', '2×']])}</div><div class="field"><span>Som do vídeo</span>${seg('mudo', !!l.mudo, [['false', 'Com som'], ['true', 'Sem som']])}</div>`}${!vd && l.mediaId && html`<button class="btn line" data-act="cutbg">${icon('shape', 18)} Remover fundo liso</button>`}
    <div class="field"><span>Enquadramento</span>${seg('fit', l.fit, [['cover', 'Preencher'], ['contain', 'Inteira']])}</div><div class="field"><span>Recorte</span>${seg('mask', l.mask || 'rect', [['rect', 'Retângulo'], ['arch', 'Arco'], ['circle', 'Oval']])}</div>
    ${rng('zoom', 'Zoom', (l.zoom || 1) * 100, 50, 300, 1, '%')}${rng('panX', 'Mover na horizontal', l.panX || 0, -100, 100)}${rng('panY', 'Mover na vertical', l.panY || 0, -100, 100)}${common}</div>`;
  return html`<div class="props"><div class="row between"><h3>Forma</h3>${tools}</div>${l.shape !== 'scrim' && html`<div class="field"><span>Tipo</span>${seg('shape', l.shape, [['rect', 'Retângulo'], ['circle', 'Oval'], ['arch', 'Arco'], ['burst', 'Selo']])}</div>`}
    <div class="field"><span>Preenchimento</span>${swatches('fill', l.fill, l.shape !== 'scrim')}</div>${l.shape !== 'scrim' && html`<div class="field"><span>Contorno</span>${swatches('stroke', l.stroke, true)}</div>`}${common}</div>`;
}
// Variações de texto pelo Claude. Preço, condições e textos obrigatórios ficam de fora: são fatos do briefing.
let S = null;
const fixed = (t) => { const b = E.project.brief, n = (x) => x.replace(/\s+/g, ' ').trim(); return [b.preco, b.condicoes, b.textos, b.produto].filter((x) => x.trim()).some((x) => n(t).includes(n(x))); };
function sugg(l) {
  if (!prefs.ia || !claude.connected || fixed(l.text)) return '';
  const s = S?.id === l.id ? S : null;
  return html`<div class="sug">${s?.running ? html`<p role="status">Escrevendo variações…</p><button class="link" data-act="vstop">Parar</button>` : html`<button class="btn sm line" data-act="vgo">${icon('spark', 18)} ${s?.list ? 'Outras variações' : 'Sugerir variações'}</button>`}${s?.error && html`<p class="err" role="alert">${s.error}</p>`}${s?.list && html`<ul>${s.list.map((t, i) => html`<li><button data-act="vuse" data-i="${i}" aria-pressed="${t === l.text}">${t}</button></li>`)}</ul>`}</div>`;
}
const icn = { text: 'text', photo: 'image', shape: 'shape' };
const TABS = [['camadas', 'Camadas'], ['estilo', 'Estilo'], ['foto', 'Foto'], ['mov', 'Movimento']];
function panel() {
  const P = E.piece, l = sel(), el = $('#ed-panel'); if (!el) return; const tabs = TABS.filter(([t]) => t !== 'mov' || isVid(P));
  let b;
  if (E.tab === 'camadas') b = html`<div class="row"><button class="btn sm line" data-act="addt">${icon('text', 18)} Texto</button><label class="btn sm y up">${icon('image', 18)} Foto da galeria<input type="file" id="p-add" accept="image/*,video/*" multiple></label><button class="btn sm line" data-act="adds">${icon('shape', 18)} Forma</button></div>
    ${l && layerProps(l)}<ul class="lay" aria-label="Camadas, da frente para trás">${[...slide().layers].reverse().map((x) => html`<li class="${x.id === E.sel ? 'on' : ''}"><button data-act="lsel" data-id="${x.id}" aria-pressed="${x.id === E.sel}">${icon(icn[x.type], 18)}<span>${x.type === 'text' ? x.text : x.name}</span></button><button class="ib" data-act="lhide" data-id="${x.id}" aria-label="${x.hidden ? 'Mostrar' : 'Ocultar'} ${x.name}">${icon(x.hidden ? 'eyeoff' : 'eye', 18)}</button></li>`)}</ul>${!l && html`<p class="hint">Toque em um elemento da peça para mover, redimensionar e editar.</p>`}`;
  else if (E.tab === 'estilo') {
    const pals = style(P.styleId).palettes.map((p, i) => [i, p]); if (hasPhotoPalette(E.project)) pals.push(['foto', paletteFor({ ...E.project, palette: 'foto' })]);
    b = html`<div class="field"><span>Estilo da peça</span><div class="vlist">${STYLES.map((s) => html`<button data-act="restyle" data-id="${s.id}" aria-pressed="${s.id === P.styleId}"><b>${s.name}</b><small>${s.desc}</small></button>`)}</div><small>Trocar o estilo remonta a peça com o briefing. Dá para desfazer.</small></div>
    <div class="field"><span>Paletas prontas</span><div class="pick pal">${pals.map(([i, p]) => html`<button data-act="setpal" data-id="${i}" aria-pressed="${p.bg === P.palette.bg && p.accent === P.palette.accent}"><i>${[p.bg, p.bg2, p.ink, p.accent].map((c) => raw(`<u style="background:${c}"></u>`))}</i><b>${p.name}</b></button>`)}</div></div>
    <div class="field"><span>Cores da peça</span><div class="cols">${[['bg', 'Fundo'], ['bg2', 'Fundo 2'], ['ink', 'Texto'], ['accent', 'Destaque']].map(([k, n]) => html`<label><input type="color" id="pc-${k}" data-pal="${k}" value="${P.palette[k]}">${n}</label>`)}</div></div>`;
  } else if (E.tab === 'foto') { const t = P.photo, vid = mediaIds(P).some((i) => mediaOf(i)?.m.type === 'video'); b = html`<div class="field"><span>Luz e cor</span>${rng('ph-brilho', 'Brilho', t.brilho, -60, 60)}${rng('ph-contraste', 'Contraste', t.contraste, -60, 60)}${rng('ph-saturacao', 'Saturação', t.saturacao, -100, 100)}${rng('ph-calor', 'Temperatura', t.calor, -60, 60)}<button class="link" data-act="phreset">Voltar à foto original</button><small>O arquivo original nunca é alterado.${vid ? ' Estes ajustes valem só para fotos.' : ''}</small></div>
    ${prefs.ia && html`<div class="field ext"><span>Com integração</span>${askBtn('images', 'cenario', 'Gerar cenário')}</div>`}`; }
  else b = html`<div class="field"><span>Movimento de entrada</span><div class="vlist">${MOTIONS.map((m) => html`<button data-act="setmo" data-id="${m.id}" aria-pressed="${m.id === P.motion}"><b>${m.name}</b></button>`)}</div></div>${rng('dur', `Duração de “${slide().name}”`, slide().duration, .6, Math.max(15, slide().duration), .1, ' s')}
    ${slide().nota && html`<div class="field"><span>Direção desta cena</span><p>${slide().nota}</p></div>`}${prefs.ia && html`<a class="link" href="#projeto-${E.project.id}">Pedir roteiro ao Claude na campanha</a>`}`;
  el.innerHTML = String(html`<div class="tabs" role="tablist">${tabs.map(([t, n]) => html`<button role="tab" data-act="etab" data-id="${t}" aria-selected="${t === E.tab}">${n}</button>`)}</div><div class="pbody">${b}</div>`);
}
function strip() {
  const el = $('#ed-strip'); if (!el) return; const P = E.piece, multi = format(P.formatId).kind !== 'imagem'; el.hidden = !multi; if (!multi) return;
  const v = isVid(P), w = v ? 'cena' : 'página';
  el.innerHTML = String(html`<div class="row nowrap ctl">${v && html`<button class="btn y sm" data-act="play" id="ed-play">${icon(E.playing ? 'pause' : 'play', 18)} <span>${E.playing ? 'Pausar' : 'Reproduzir'}</span></button><output id="ed-time"></output>`}<span class="grow"></span>
    <button class="ib" data-act="sleft" aria-label="Mover ${w} para antes" title="Mover para antes">${icon('left')}</button><button class="ib" data-act="sright" aria-label="Mover ${w} para depois" title="Mover para depois">${icon('right')}</button><button class="ib" data-act="sdup" aria-label="Duplicar ${w}" title="Duplicar">${icon('copy')}</button><button class="ib" data-act="sdel" aria-label="Excluir ${w}" title="Excluir">${icon('trash')}</button></div>
    ${v && html`<input type="range" id="ed-seek" min="0" max="${total(P).toFixed(2)}" step="0.02" value="${E.t}" aria-label="Posição no tempo">`}
    <ol class="${v ? 'time' : 'pages'}">${P.slides.map((s, i) => html`<li ${raw(v ? `style="flex:${+s.duration} 0 92px"` : '')}><button data-act="sgo" data-i="${i}" aria-pressed="${i === E.slide}">${thumb(E.project, P, 72, i)}<span><b>${s.name}</b>${v && html`<small>${s.duration.toFixed(1).replace('.', ',')} s</small>`}</span></button></li>`)}</ol>`);
  paint(el); clock();
}
const marks = () => { $$('#ed-strip [data-act=sgo]').forEach((b, i) => b.setAttribute('aria-pressed', i === E.slide)); };
const clock = () => { const o = $('#ed-time'); if (o) o.textContent = `${E.t.toFixed(1).replace('.', ',')} de ${total(E.piece).toFixed(1).replace('.', ',')} s`; const s = $('#ed-seek'); if (s && document.activeElement !== s) s.value = E.t; };
function topbar() { const u = $('#ed-undo'); if (!u) return; u.disabled = !E.undo.length; $('#ed-redo').disabled = !E.redo.length; }
function refresh() { panel(); strip(); topbar(); fit(); }
const thumbsLater = debounce(() => $('#ed-strip') && paint($('#ed-strip')), 300);

function stop() { cancelAnimationFrame(raf); if (!E) return; E.playing = false; pauseVideos(E.piece); const b = $('#ed-play'); if (b) b.innerHTML = String(html`${icon('play', 18)} <span>Reproduzir</span>`); }
function play() {
  E.playing = true; E.scrub = false; E.sel = null; const T = total(E.piece); if (E.t >= T - .05) E.t = 0; let last = performance.now();
  $('#ed-play').innerHTML = String(html`${icon('pause', 18)} <span>Pausar</span>`); panel();
  const tick = (n) => { if (!E?.playing || !$('#ed-cv')) return; E.t += (n - last) / 1000; last = n; if (E.t >= T) { if (E.piece.formatId === 'gif') E.t %= T; else { E.t = 0; stop(); E.slide = 0; marks(); clock(); draw(); return; } } const w = locate(E.piece, E.t); followVideos(E.piece, w.slide, w.local); draw(); clock(); raf = requestAnimationFrame(tick); };
  raf = requestAnimationFrame(tick);
}
function goSlide(i) { stop(); E.scrub = false; E.slide = clamp(i, 0, E.piece.slides.length - 1); E.t = startOf(E.piece, E.slide); E.sel = null; panel(); marks(); clock(); draw(); frame(0); }
/** Mostra o quadro certo dos vídeos com a peça parada. */
async function frame(t) { const ed = E, i = E.slide; await seekVideos(E.piece, i, t); if (E === ed && !E.playing && E.slide === i) draw(); }

function setProp(k, v) {
  const P = E.piece, l = sel();
  if (k.startsWith('ph-')) { P.photo[k.slice(3)] = +v; return; }
  if (k === 'dur') { slide().duration = +v; return; }
  if (!l) return;
  if (k === 'wPct') l.w = +v / 100;
  else if (k === 'opacity' || k === 'zoom') l[k] = +v / 100;
  else if (['size', 'rot', 'panX', 'panY', 'weight'].includes(k)) l[k] = +v;
  else if (k === 'mudo') l.mudo = v === 'true';
  else if (k === 'vel') l.vel = +v;
  else if (k === 'ini' || k === 'fim') { const d = mediaOf(l.mediaId)?.duration || 0; l[k] = +v; if (k === 'ini' && (l.fim || d) < l.ini + .3) l.fim = Math.min(d, l.ini + .3); if (k === 'fim' && l.fim < (l.ini || 0) + .3) l.ini = Math.max(0, l.fim - .3); }
  else if (k === 'upper') l.upper = v === 'true';
  else if (k === 'boxfill') { if (v) l.box = { radius: 12, ...l.box, fill: v }; else delete l.box; }
  else if (k === 'fill' || k === 'stroke') l[k] = v || undefined;
  else if (k === 'mediaId') { l.mediaId = v || null; const m = E.project.media.find((x) => x.id === v); if (m) { l.shadow = !!m.cutout; l.fit = m.cutout ? 'contain' : 'cover'; } }
  else l[k] = v;
}

function pointer() {
  const fr = $('#ed-frame'), cv = $('#ed-cv'); let g = null;
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  fr.onpointerdown = (e) => {
    if (e.button) return; if (E.playing || E.scrub) { stop(); E.scrub = false; draw(); }
    const [x, y] = at(e), W = cv.width, H = cv.height, rs = e.target.id === 'ed-h'; let hit = E.sel;
    if (!rs) { const big = (b) => b.w * b.h > W * H * .8; const inn = (b) => { const a = -b.rot * Math.PI / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2, dx = x * W - cx, dy = y * H - cy, px = cx + dx * Math.cos(a) - dy * Math.sin(a), py = cy + dx * Math.sin(a) + dy * Math.cos(a); return px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h; };
      const c = [...E.boxes].reverse().filter(inn); const L = (b) => slide().layers.find((l) => l.id === b.id); hit = (c.find((b) => !big(b) && L(b).type === 'text') || c.find((b) => L(b).type === 'photo' && !big(b)) || c.find((b) => !big(b)) || c.find((b) => L(b).type === 'photo'))?.id || null; }
    if (hit !== E.sel) { E.sel = hit; if (hit) E.tab = 'camadas'; panel(); overlay(); }
    const l = sel(); if (!l) return; g = { rs, x, y, l0: { x: l.x, y: l.y, w: l.w, h: l.h, size: l.size } }; fr.setPointerCapture(e.pointerId); e.preventDefault();
  };
  fr.onpointermove = (e) => {
    const l = g && sel(); if (!l) return; const [x, y] = at(e); let dx = x - g.x, dy = y - g.y; const o = g.l0;
    if (g.rs) { const k = clamp(1 + dx / Math.max(.05, o.w), .15, 6); l.w = clamp(o.w * k, .03, 1.6); if (l.type === 'text') l.size = Math.round(clamp(o.size * k, 12, 420)); else l.h = clamp(e.shiftKey || l.type === 'shape' ? o.h + dy : o.h * k, .005, 1.6); }
    else { l.x = o.x + dx; l.y = o.y + dy; const c = l.x + l.w / 2; E.snap = Math.abs(c - .5) < .012; if (E.snap) l.x = .5 - l.w / 2; $('#ed-guide').hidden = !E.snap; }
    draw();
  };
  fr.onpointerup = fr.onpointercancel = () => { if (!g) return; g = null; $('#ed-guide').hidden = true; if (JSON.stringify(E.piece) !== E.base) { commit(); panel(); thumbsLater(); } };
}
function keys(e) {
  if (!E || !$('#ed-cv') || $('#dlg').open) return; const typing = /INPUT|TEXTAREA|SELECT/.test(e.target.tagName) && e.target.type !== 'range';
  if ((e.ctrlKey || e.metaKey) && !typing && e.key.toLowerCase() === 'z') { e.preventDefault(); editor.actions[e.shiftKey ? 'redo' : 'undo'](); return; }
  if (typing || e.target.type === 'range') return; const l = sel();
  if (e.key === ' ' && e.target === document.body && isVid(E.piece)) { e.preventDefault(); editor.actions.play(); }
  if (!l) return; const d = e.shiftKey ? .02 : .004, mv = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] }[e.key];
  if (mv && !e.target.closest('.seg,.tabs')) { e.preventDefault(); l.x += mv[0]; l.y += mv[1]; draw(); nudge(); }
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); editor.actions.ldel(); }
  if (e.key === 'Escape') { E.sel = null; panel(); draw(); }
}
const nudge = debounce(() => { commit(); thumbsLater(); }, 400);
let ro;

export const latest = (video) => { let b = null; for (const p of store.list()) { hydrate(p); for (const x of p.pieces) if (animated(x) === video && (!b || x.updatedAt > b.updatedAt)) b = x; } return b; };
export const editor = {
  title: 'Editor',
  view(id, mode) {
    const f = store.byPiece(id) || (store.list().forEach(hydrate), store.byPiece(id));
    if (!f) return html`<div class="empty pad"><h1>${mode === 'videos' ? 'Editor de vídeos' : 'Editor de imagens'}</h1><p>${id ? 'Esta peça não existe mais.' : 'Você ainda não tem peças deste tipo. Crie uma campanha para começar.'}</p><a class="btn" href="#nova">Nova campanha</a></div>`;
    if (E?.piece !== f.piece) E = { ...f, slide: 0, sel: null, tab: 'camadas', t: 0, undo: [], redo: [], base: JSON.stringify(f.piece), boxes: [] };
    E.playing = false; E.scrub = false;
    const v = isVid(f.piece), sib = store.list().map(hydrate).flatMap((p) => p.pieces.filter((x) => animated(x) === v).map((x) => ({ id: x.id, name: `${p.brief.produto}: ${x.name}` })));
    return html`<div class="ed"><header class="edtop"><h1>${v ? 'Editor de vídeos' : 'Editor de imagens'}</h1><label class="field"><span class="vh">Peça aberta</span><select id="ed-pick">${options(sib, f.piece.id)}</select></label>
      <div class="row nowrap"><button class="ib" id="ed-undo" data-act="undo" aria-label="Desfazer" title="Desfazer (Ctrl+Z)">${icon('undo')}</button><button class="ib" id="ed-redo" data-act="redo" aria-label="Refazer" title="Refazer (Ctrl+Shift+Z)">${icon('redo')}</button><a class="btn sm line hidesm" href="#projeto-${f.project.id}">Campanha</a>${canLaunch && html`<button class="btn sm y" data-act="launch" data-id="${f.piece.id}">${icon('send', 18)} Lançar</button>`}<button class="btn sm ${canLaunch ? 'line' : 'y'}" data-act="export" data-id="${f.piece.id}">${icon('download', 18)} Exportar</button></div></header>
      <div id="ed-stage"><div id="ed-frame"><canvas id="ed-cv" aria-label="Peça em edição"></canvas><div id="ed-guide" hidden></div><div id="ed-sel" hidden><i id="ed-h"></i></div></div></div>
      <div id="ed-strip"></div><aside id="ed-panel" aria-label="Propriedades"></aside></div>`;
  },
  async mount(root) {
    if (!$('#ed-cv')) return; const me = E; refresh(); pointer();
    ro?.disconnect(); ro = new ResizeObserver(() => fit()); ro.observe($('#ed-stage'));
    $('#ed-pick').onchange = (e) => { location.hash = 'peca-' + e.target.value; };
    const pn = $('#ed-panel');
    pn.oninput = (e) => {
      const t = e.target; if (t.type === 'file') return;
      if (t.dataset.pal) E.piece.palette[t.dataset.pal] = t.value; else if (t.dataset.k) setProp(t.dataset.k, t.value);
      const o = t.closest('.rng')?.querySelector('output'); if (o) o.textContent = String(Math.round(t.value * 100) / 100).replace('.', ',') + (t.dataset.suf || '');
      draw(); if (t.dataset.k === 'ini') frame(0); if (t.dataset.k === 'fim') frame(((sel().fim - (sel().ini || 0)) - .05) / (sel().vel || 1));
    };
    pn.onchange = async (e) => {
      const t = e.target;
      if (t.id === 'p-add') { const fs = [...t.files]; t.value = ''; await addFiles(fs); return; }
      if (t.id === 'p-up') { const f = t.files[0], l = sel(), ed = E; if (!f || !l) return; toast('Enviando arquivo…'); try { const m = await ingest(f); ed.project.media.push(m); if (E !== ed) { store.save(ed.project); return; } E.sel = l.id; setProp('mediaId', m.id); commit(); store.save(E.project); refresh(); toast('Arquivo adicionado à campanha.'); } catch (x) { toast(x.message || 'O envio falhou. Tente de novo.'); } return; }
      if (t.dataset.k === 'ini' || t.dataset.k === 'fim') { frame(0); panel(); }
      commit(); if (t.dataset.k === 'dur') strip(); else thumbsLater(); if (t.tagName === 'SELECT' || t.type === 'color') panel(); if (t.id === 'p-text') { const s = $(`.lay button[data-id="${E.sel}"] span`); if (s) s.textContent = t.value; }
    };
    $('#ed-strip').oninput = (e) => { if (e.target.id !== 'ed-seek') return; stop(); E.scrub = true; E.sel = null; E.t = +e.target.value; const w = locate(E.piece, E.t); E.slide = w.slide; frame(w.local); draw(); clock(); marks(); };
    $('#ed-strip').onchange = (e) => { if (e.target.id === 'ed-seek') { E.slide = locate(E.piece, E.t).slide; panel(); marks(); } };
    removeEventListener('keydown', keys); addEventListener('keydown', keys);
    await fonts; await ensureAll(E.project.media); if (E === me && $('#ed-cv')) { draw(); if (E.tab !== 'camadas') panel(); }
  },
  unmount() { stop(); ro?.disconnect(); removeEventListener('keydown', keys); if (E) { commit(); if (E.undo.length || store.projects.includes(E.project)) store.save(E.project, { touch: E.undo.length > 0 }); } }, // sem edição e já trocada pela sincronização: não regrava a versão antiga
  context: () => E && { project: E.project, piece: E.piece },
  current: () => E,
  actions: {
    async vgo() {
      const l = sel(), ed = E, ctl = new AbortController(), me = S = { id: l.id, running: true, ctl }; panel();
      try {
        const r = await run('claude', 'variacoes', { project: clone(ed.project), piece: ed.piece, signal: ctl.signal }, { texto_atual: l.text, funcao: l.name, conceito: ed.project.brief.conceito || undefined });
        me.list = (Array.isArray(r?.opcoes) ? r.opcoes : []).filter((t) => typeof t === 'string' && t.trim()).map((t) => t.trim().slice(0, 160)).slice(0, 6); if (!me.list.length) { delete me.list; me.error = explain({ code: 'invalid_json' }); }
      } catch (e) { if (permanent(e)) claude.off(); if (e.code !== 'cancelled') me.error = explain(e); }
      me.running = false; if (S === me && E === ed && E.sel === me.id && $('#ed-panel') && document.activeElement?.id !== 'p-text') panel();
    },
    vstop() { S?.ctl.abort(); }, vuse(el) { sel().text = S.list[+el.dataset.i]; after(); },
    undo() { if (!E.undo.length) return; E.redo.push(E.base); const u = E.undo.pop(); restore(u); }, redo() { if (!E.redo.length) return; E.undo.push(E.base); const r = E.redo.pop(); restore(r); },
    etab(el) { E.tab = el.dataset.id; panel(); $(`[data-act=etab][data-id=${E.tab}]`).focus(); },
    lsel(el) { stop(); E.scrub = false; E.sel = E.sel === el.dataset.id ? null : el.dataset.id; panel(); draw(); },
    lhide(el) { const l = slide().layers.find((x) => x.id === el.dataset.id); l.hidden = !l.hidden; commit(); panel(); draw(); thumbsLater(); },
    lup() { mvLayer(1); }, ldown() { mvLayer(-1); },
    ldup() { const l = sel(), n = { ...clone(l), id: uid('l'), x: l.x + .03, y: l.y + .03 }; slide().layers.push(n); E.sel = n.id; after(); },
    ldel() { if (!sel()) return; slide().layers = slide().layers.filter((x) => x.id !== E.sel); E.sel = null; after(); },
    addt() { const s = style(E.piece.styleId); add({ type: 'text', name: 'Texto', text: 'Novo texto', x: .1, y: .45, w: .8, size: 72, font: s.head, weight: s.hw, color: 'ink', align: 'center', lh: 1.1 }); },
    adds() { add({ type: 'shape', name: 'Forma', shape: 'rect', x: .3, y: .4, w: .4, h: .15, fill: 'accent', radius: 12 }); },
    setc(el) { setProp(el.dataset.k, el.dataset.v); after(); }, setv(el) { setProp(el.dataset.k, el.dataset.v); after(); },
    restyle(el) { const P = E.piece, id = el.dataset.id; P.styleId = id; P.palette = paletteFor({ ...E.project, palette: 0 }, id); P.motion = style(id).motion; P.slides = compose(E.project, P.formatId, id, true); E.slide = 0; E.t = 0; E.sel = null; after(); toast(`Peça remontada no estilo ${style(id).short}. Você pode desfazer.`); },
    setpal(el) { const id = el.dataset.id; E.piece.palette = paletteFor({ ...E.project, palette: id === 'foto' ? 'foto' : +id }, E.piece.styleId); after(); },
    phreset() { E.piece.photo = { brilho: 0, contraste: 0, saturacao: 0, calor: 0 }; after(); },
    fitclip() { const l = sel(), { a, b, vel } = clip(l, mediaOf(l.mediaId).duration); slide().duration = clamp(Math.round((b - a) / vel * 10) / 10, .6, 60); after(); },
    cutbg() { const l = sel(), ed = E; openCutout(ed.project.media.find((m) => m.id === l.mediaId), async (file) => { const m = await ingest(file); ed.project.media.push(m); l.mediaId = m.id; l.fit = 'contain'; l.shadow = false; store.save(ed.project); if (E === ed) after(); }); },
    setmo(el) { E.piece.motion = el.dataset.id; commit(); goSlide(E.slide); play(); },
    play() { if (E.playing) { stop(); E.scrub = true; panel(); } else play(); },
    sgo(el) { goSlide(+el.dataset.i); },
    sdup() { const s = clone(slide()); s.id = uid('s'); s.name += ' (cópia)'; s.layers.forEach((l) => { l.id = uid('l'); }); E.piece.slides.splice(E.slide + 1, 0, s); E.slide++; after(); goSlide(E.slide); },
    sdel() { if (E.piece.slides.length < 2) return toast('A peça precisa de ao menos uma cena.'); E.piece.slides.splice(E.slide, 1); E.slide = Math.max(0, E.slide - 1); after(); goSlide(E.slide); },
    sleft() { mvSlide(-1); }, sright() { mvSlide(1); },
  },
};
/** Põe fotos da galeria na cena aberta, cada uma como camada própria e na proporção original. */
async function addFiles(files) {
  const ed = E, sl = slide(), f = format(ed.piece.formatId); let n = 0; toast('Carregando…'); let err = '';
  for (const file of files) {
    try {
      const m = await ingest(file); ed.project.media.push(m); if (!ed.piece.slides.includes(sl)) continue;
      const k = Math.min(.6 * f.w / m.w, .5 * f.h / m.h), w = m.w * k / f.w, h = m.h * k / f.h, o = (n++ % 5) * .04;
      const l = { id: uid('l'), type: 'photo', name: m.name, mediaId: m.id, x: (1 - w) / 2 + o, y: (1 - h) / 2 + o, w, h, fit: m.cutout ? 'contain' : 'cover', shadow: m.cutout, mask: 'rect', zoom: 1, panX: 0, panY: 0 };
      sl.layers.push(l); if (E === ed) ed.sel = l.id;
    } catch (x) { err = x.message || 'O envio falhou. Tente de novo.'; }
  }
  if (E === ed && $('#ed-cv')) { stop(); E.scrub = false; E.tab = 'camadas'; if (n) after(); } if (n || files.length) store.save(ed.project);
  toast(err || `${plural(n, 'foto colocada', 'fotos colocadas')}. Arraste para posicionar.`);
}
function after() { commit(); refresh(); }
function add(l) { stop(); E.scrub = false; l.id = uid('l'); slide().layers.push(l); E.sel = l.id; E.tab = 'camadas'; after(); }
function mvLayer(d) { const a = slide().layers, i = a.findIndex((x) => x.id === E.sel), j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; after(); }
function mvSlide(d) { const a = E.piece.slides, i = E.slide, j = i + d; if (j < 0 || j >= a.length) return;[a[i], a[j]] = [a[j], a[i]]; E.slide = j; after(); goSlide(j); }
