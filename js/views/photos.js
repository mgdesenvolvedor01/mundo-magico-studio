// Caminho direto: a pessoa escolhe fotos da galeria, o formato e já cai no editor. Sem briefing e sem IA.
import { $, html, raw, icon, toast, uid, plural, clone } from '../util.js';
import { FORMATS, emptyBrief } from '../config.js';
import { store } from '../store.js';
import { makePiece } from '../compose.js';
import { LIMIT, ingest, ensureAll } from '../media.js';
import { formatIcon, fonts } from '../ui.js';
import { render } from '../render.js';

const KEY = 'mms.fotos', fresh = () => ({ media: [], format: 'story', texto: '', nome: '' });
let q = fresh(), busy = 0, errors = [], making = false; try { q = { ...q, ...JSON.parse(localStorage.getItem(KEY)) }; } catch { }
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(q)); } catch { } };
const asProject = () => ({ id: 'fotos', livre: true, mode: 'original', styleId: 'editorial', palette: 0, formats: [q.format], media: q.media, brief: { ...emptyBrief(), produto: q.nome.trim() || 'Minhas fotos', titulo: q.texto.trim() } });
const hint = () => q.media.length < 2 ? '' : ['carrossel', 'gif', 'video'].includes(q.format) ? `${plural(Math.min(10, q.media.length), 'foto vira uma página ou cena', 'fotos, uma por página ou cena')}, nesta ordem.` : `As ${Math.min(4, q.media.length)} primeiras entram juntas em uma montagem.`;
const list = () => q.media.map((m, i) => html`<li><canvas data-q="${m.id}" width="240" height="240" role="img" aria-label="${m.name}"></canvas><div class="row nowrap"><button class="ib" type="button" data-act="qmove" data-i="${i}" data-d="-1" aria-label="Mover ${m.name} para antes" ${raw(i ? '' : 'disabled')}>${icon('left')}</button><button class="ib" type="button" data-act="qmove" data-i="${i}" data-d="1" aria-label="Mover ${m.name} para depois" ${raw(i < q.media.length - 1 ? '' : 'disabled')}>${icon('right')}</button><button class="ib" type="button" data-act="qdel" data-i="${i}" aria-label="Remover ${m.name}">${icon('trash')}</button></div></li>`);
let seq = 0;
async function refresh() {
  if (!$('#q-list')) return; keep(); $('#q-list').innerHTML = String(html`${list()}`); $('#q-hint').textContent = hint(); $('#q-busy').textContent = busy ? `Carregando ${plural(busy, 'arquivo', 'arquivos')}…` : ''; $('#q-err').textContent = errors.join(' '); $('#q-go').disabled = !q.media.length || busy > 0;
  $('#q-pick').textContent = q.media.length ? 'Adicionar mais fotos' : 'Escolher fotos da galeria'; $('#q-prevbox').hidden = !q.media.length;
  const n = ++seq, es = await ensureAll(q.media); await fonts; if (n !== seq || !$('#q-prev')) return;
  for (const e of es) { const c = document.querySelector(`canvas[data-q="${e.m.id}"]`); if (!c || !e.src) continue; const k = Math.max(240 / e.w, 240 / e.h); c.getContext('2d').drawImage(e.src, (240 - e.w * k) / 2, (240 - e.h * k) / 2, e.w * k, e.h * k); }
  if (q.media.length) { const p = makePiece(asProject(), q.format); render($('#q-prev'), p, { slide: 0, width: 540 }); $('#q-prev').dataset.fit = q.format === 'banner' ? 'w' : 'h'; }
}
export async function addPhotos(files) {
  const l = [...files]; if (!l.length) return; errors = []; busy += l.length; refresh();
  for (const f of l) { try { q.media.push(await ingest(f)); } catch (e) { errors.push(e.message || `${f.name}: não consegui carregar.`); } busy--; refresh(); }
}
export const photos = {
  title: 'Usar minhas fotos',
  view: () => html`<header class="band slim"><div><h1>Usar minhas fotos</h1><p>Escolha as fotos, escolha o formato e pronto</p></div></header>
    <div class="wiz"><form id="q-form"><div id="q-body">
      <div class="field"><label class="drop" id="q-drop">${icon('image', 34)}<b id="q-pick">Escolher fotos da galeria</b><small>Também aceita vídeos. JPG, PNG, WebP ou MP4, até ${LIMIT} MB cada.</small><input id="q-files" type="file" accept="image/*,video/*" multiple></label><p class="err" id="q-err" role="alert"></p><p class="hint" id="q-busy" role="status"></p><ul class="qlist" id="q-list"></ul></div>
      <fieldset class="field"><legend>Formato</legend><div class="pick fm">${FORMATS.map((f) => html`<label><input type="radio" name="qf" id="qf-${f.id}" value="${f.id}" ${raw(f.id === q.format ? 'checked' : '')}><span>${formatIcon(f)}<b>${f.name}</b></span></label>`)}</div><p class="hint" id="q-hint"></p></fieldset>
      <label class="field"><span>Texto na imagem (opcional)</span><input id="q-texto" value="${q.texto}" placeholder="Deixe vazio para usar só as fotos" autocomplete="off"></label>
      <label class="field"><span>Nome para encontrar depois (opcional)</span><input id="q-nome" value="${q.nome}" placeholder="Minhas fotos" autocomplete="off"></label></div>
      <div class="bar"><button class="btn y" id="q-go">${icon('check')} Montar e editar</button></div></form>
      <aside class="prev" id="q-prevbox" aria-label="Pré-visualização"><div class="stagebox"><canvas id="q-prev" width="540" height="960"></canvas></div><p>Prévia com as suas fotos</p></aside></div>`,
  mount() {
    refresh(); const f = $('#q-form'), drop = $('#q-drop');
    f.oninput = (e) => { const t = e.target; if (t.id === 'q-files') { const l = [...t.files]; t.value = ''; addPhotos(l); return; } if (t.name === 'qf') q.format = t.value; if (t.id === 'q-texto') q.texto = t.value; if (t.id === 'q-nome') q.nome = t.value; refresh(); };
    drop.ondragover = (e) => { e.preventDefault(); drop.classList.add('over'); }; drop.ondragleave = () => drop.classList.remove('over'); drop.ondrop = (e) => { e.preventDefault(); drop.classList.remove('over'); addPhotos(e.dataTransfer.files); };
    f.onsubmit = async (e) => {
      e.preventDefault(); if (making || busy || !q.media.length) return; making = true;
      try { await fonts; await ensureAll(q.media); const p = { ...clone(asProject()), id: uid('c'), createdAt: Date.now(), pieces: [] }; const x = makePiece(p, q.format); p.pieces.push(x); store.save(p); q = fresh(); errors = []; keep(); location.hash = 'peca-' + x.id; toast('Pronto. Toque na foto ou no texto para ajustar.'); } finally { making = false; }
    };
  },
  actions: {
    qdel(el) { q.media.splice(+el.dataset.i, 1); refresh(); },
    qmove(el) { const i = +el.dataset.i, j = i + +el.dataset.d, m = q.media;[m[i], m[j]] = [m[j], m[i]]; refresh(); },
  },
};
