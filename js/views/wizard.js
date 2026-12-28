import { $, $$, html, raw, icon, toast, uid, debounce, clone, plural } from '../util.js';
import { FORMATS, STYLES, MODES, GOALS, format, style, goal, newDraft } from '../config.js';
import { prefs } from '../prefs.js';
import { store } from '../store.js';
import { makePiece, paletteFor, hasPhotoPalette, hydrate } from '../compose.js';
import { LIMIT, ingest, ensureAll } from '../media.js';
import { render } from '../render.js';
import { thumb, paint, formatIcon, options, fonts, askBtn, tag } from '../ui.js';

const KEY = 'mms.rascunho';
const STEPS = ['Produto e mídia', 'Briefing', 'Formato e estilo', 'Revisão'];
export const draft = { d: null };
export function loadDraft(saved) { try { draft.d = saved || JSON.parse(localStorage.getItem(KEY)) || newDraft(); } catch { draft.d = newDraft(); } }
const write = () => { if (draft.d) try { localStorage.setItem(KEY, JSON.stringify(draft.d)); } catch { } };
const keep = debounce(write, 300);
addEventListener('pagehide', write);
export function resetDraft(d = newDraft()) { draft.d = d; keep(); }
export function editProject(p) { resetDraft({ ...newDraft(), ...clone({ mode: p.mode, styleId: p.styleId, palette: p.palette, formats: p.formats, media: p.media, brief: p.brief }), editId: p.id, redo: true, step: 0 }); }

let busy = 0, errors = [], pv = null;
const asProject = () => ({ id: 'rascunho', ...draft.d });
const inp = (id, label, ph, o = {}) => { const v = draft.d.brief[id]; return html`<label class="field ${o.cls || ''}"><span>${label}</span>${o.area ? html`<textarea id="b-${id}" data-b="${id}" rows="${o.area}" placeholder="${ph}">${v}</textarea>` : html`<input id="b-${id}" data-b="${id}" value="${v}" placeholder="${ph}" autocomplete="off">`}${o.hint && html`<small>${o.hint}</small>`}</label>`; };

const mediaList = () => html`${draft.d.media.map((m, i) => html`<li><canvas data-m="${m.id}" width="180" height="180"></canvas><span><b>${m.name}</b><small>${m.type === 'video' ? 'Vídeo' : 'Foto'} · ${m.w}×${m.h}${m.duration ? ` · ${String(m.duration).replace('.', ',')} s` : ''}${m.cutout ? ' · fundo transparente' : ''}</small></span>
  ${i > 0 && html`<button class="ib" type="button" data-act="mfirst" data-i="${i}" aria-label="Usar ${m.name} como principal" title="Usar como principal">${icon('up')}</button>`}<button class="ib" type="button" data-act="mdel" data-i="${i}" aria-label="Remover ${m.name}">${icon('trash')}</button></li>`)}`;
const body = () => {
  const d = draft.d, b = d.brief;
  if (d.step === 0) return html`<h2>O que vamos anunciar?</h2>
    ${inp('produto', 'Nome do produto', 'Ex.: Café Serra Alta 500 g')}
    <div class="field"><span>Fotos e vídeos</span><label class="drop" id="drop">${icon('upload', 30)}<b>Solte os arquivos aqui ou toque para escolher</b><small>JPG, PNG, WebP, MP4 ou WebM, até ${LIMIT} MB cada. PNG com fundo transparente rende as melhores composições.</small><input id="w-files" type="file" accept="image/*,video/*" multiple></label>
    <p class="err" id="w-err" role="alert">${errors.join(' ')}</p><p id="w-busy" class="hint">${busy ? `Enviando ${plural(busy, 'arquivo', 'arquivos')}…` : ''}</p><ul class="mlist" id="w-media">${mediaList()}</ul></div>
    ${(prefs.ia || d.mode === 'criativo') && html`<fieldset class="field"><legend>Tratamento das imagens</legend><div class="pick two">${MODES.map((m) => html`<label><input type="radio" name="mode" id="mode-${m.id}" value="${m.id}" ${raw(d.mode === m.id ? 'checked' : '')}><span><b>${m.name}</b><small>${m.desc}</small>${m.id === 'criativo' && tag('images')}</span></label>`)}</div></fieldset>`}
    ${d.mode === 'criativo' && html`${inp('cenario', 'Cenário desejado', 'Ex.: bancada de mármore ao amanhecer, com vapor e grãos espalhados', { area: 3, hint: 'Fica guardado no projeto. Até a geração de imagens ser conectada, as peças usam a foto original.' })}${askBtn('images', 'cenario', 'Ver pedido de cenário')}`}`;
  if (d.step === 1) return html`<h2>Briefing da campanha</h2><p class="hint">O estúdio só usa o que você escrever aqui. Nada é inventado.</p>
    <div class="g2">${inp('titulo', 'Título da propaganda', 'A frase que precisa ser lida primeiro', { cls: 'full' })}${inp('textos', 'Textos obrigatórios', 'Ex.: peso, slogan, aviso legal', { area: 2, cls: 'full' })}
    ${inp('preco', 'Preço', 'Ex.: R$ 34,90')}${inp('condicoes', 'Condições', 'Ex.: em até 3x, válido até 31/01')}
    <fieldset class="field full"><legend>Benefícios do produto</legend>${b.beneficios.map((v, i) => html`<div class="row nowrap"><input id="ben-${i}" data-ben="${i}" value="${v}" aria-label="Benefício ${i + 1}" placeholder="Benefício ${i + 1}">${b.beneficios.length > 1 && html`<button class="ib" type="button" data-act="bdel" data-i="${i}" aria-label="Remover benefício ${i + 1}">${icon('close')}</button>`}</div>`)}${b.beneficios.length < 6 && html`<button class="link" type="button" data-act="badd">Adicionar benefício</button>`}<small>Viram as páginas do carrossel e as cenas do vídeo (os três primeiros).</small></fieldset>
    ${inp('publico', 'Público-alvo', 'Quem compra, idade, hábitos', { area: 2, cls: 'full' })}
    <label class="field"><span>Objetivo da campanha</span><select id="b-objetivo" data-b="objetivo">${options(GOALS, b.objetivo)}</select></label>${inp('cta', 'Chamada do botão', goal(b.objetivo).cta, { hint: 'Vazio usa a sugestão do objetivo.' })}</div>`;
  if (d.step === 2) return html`<h2>Formato e estilo</h2>
    <fieldset class="field"><legend>Formatos de publicação</legend><div class="pick fm">${FORMATS.map((f) => html`<label><input type="checkbox" id="f-${f.id}" value="${f.id}" data-fmt ${raw(d.formats.includes(f.id) ? 'checked' : '')}><span>${formatIcon(f)}<b>${f.name}</b><small>${f.w}×${f.h}</small></span></label>`)}</div></fieldset>
    <fieldset class="field"><legend>Estilo visual</legend><div class="pick st">${STYLES.map((s) => { const pj = { ...asProject(), id: 'estilo', styleId: s.id, palette: 0 }; return html`<label><input type="radio" name="style" id="s-${s.id}" value="${s.id}" ${raw(d.styleId === s.id ? 'checked' : '')}><span>${thumb(pj, { ...makePiece(pj, 'arte'), id: s.id }, 200)}<b>${s.name}</b><small>${s.desc}</small></span></label>`; })}</div></fieldset>
    <fieldset class="field"><legend>Cores das peças</legend><div class="pick pal" id="w-pal">${pals()}</div></fieldset>`;
  const miss = [!b.produto.trim() && ['Falta o nome do produto', 0], !d.media.length && ['Sem fotos: as peças saem com um espaço reservado', 0], !b.titulo.trim() && ['Sem título: usaremos o nome do produto', 1], !d.formats.length && ['Escolha ao menos um formato', 2]].filter(Boolean);
  const r = (k, v, s) => html`<div><dt>${k}</dt><dd>${v || 'Não informado'}</dd><button class="link" type="button" data-act="wstep" data-i="${s}">Editar</button></div>`;
  return html`<h2>Tudo certo para montar?</h2>${miss.map(([t, s]) => html`<p class="notice">${icon('edit')} <span>${t}.</span> <button class="link" type="button" data-act="wstep" data-i="${s}">Resolver</button></p>`)}
    <dl class="review">${r('Produto', b.produto, 0)}${r('Mídia', d.media.length ? plural(d.media.length, 'arquivo', 'arquivos') : '', 0)}${r('Tratamento', MODES.find((m) => m.id === d.mode).name, 0)}${r('Título', b.titulo, 1)}${r('Preço e condições', [b.preco, b.condicoes].filter(Boolean).join(', '), 1)}${r('Público', b.publico, 1)}${r('Objetivo', goal(b.objetivo).name, 1)}${r('Formatos', d.formats.map((f) => format(f).name).join(', '), 2)}${r('Estilo', style(d.styleId).name, 2)}</dl>
    ${d.editId && html`<label class="check"><input type="checkbox" id="w-redo" ${raw(d.redo ? 'checked' : '')}><span>Refazer as peças existentes com este briefing<small>Desmarque para manter suas edições e criar só os formatos novos.</small></span></label>`}
    <p class="notice">${icon('spark')} <span>As peças são montadas com as suas fotos e os seus textos. Você pode ajustar tudo no editor.${prefs.ia ? ' Na campanha, dá para pedir ideias ao Claude.' : ''}</span></p>`;
};
const pals = () => { const d = draft.d, l = style(d.styleId).palettes.map((p, i) => ({ v: i, p })); if (hasPhotoPalette(d)) l.push({ v: 'foto', p: paletteFor({ ...d, palette: 'foto' }) }); return html`${l.map(({ v, p }) => html`<label><input type="radio" name="pal" id="pal-${v}" value="${v}" ${raw(String(d.palette) === String(v) ? 'checked' : '')}><span><i>${[p.bg, p.bg2, p.ink, p.accent].map((c) => raw(`<u style="background:${c}"></u>`))}</i><b>${p.name}</b></span></label>`)}`; };

function drawMedia() { ensureAll(draft.d.media).then((es) => es.forEach((e) => { const c = $(`canvas[data-m="${e.m.id}"]`); if (!c || !e.src) return; const x = c.getContext('2d'), k = Math.min(180 / e.w, 180 / e.h); x.clearRect(0, 0, 180, 180); x.drawImage(e.src, (180 - e.w * k) / 2, (180 - e.h * k) / 2, e.w * k, e.h * k); })); }
const live = debounce(async () => {
  const c = $('#w-prev'); if (!c) return; const d = draft.d; await fonts; await ensureAll(d.media);
  if (!d.formats.includes(pv)) pv = d.formats[0] || 'arte';
  const f = format(pv), piece = makePiece(asProject(), pv); c.style.aspectRatio = `${f.w}/${f.h}`; c.dataset.fit = f.w > f.h ? 'w' : 'h';
  render(c, piece, { slide: 0, width: f.w > f.h ? 960 : 640 });
  $('#w-tabs').innerHTML = String(html`${d.formats.map((id) => html`<button type="button" data-act="pvf" data-id="${id}" aria-pressed="${id === pv}">${format(id).name}</button>`)}`);
}, 120);
const refresh = (focus) => {
  const d = draft.d; $('#w-body').innerHTML = String(body()); $('#w-steps').innerHTML = String(steps());
  $('#w-back').hidden = d.step === 0; $('#w-next').innerHTML = String(d.step === 3 ? html`${icon('check')} ${d.editId ? 'Salvar campanha' : 'Montar peças'}` : html`Continuar ${icon('right')}`);
  $('#w-next').className = d.step === 3 ? 'btn y' : 'btn'; paint($('#w-body')); drawMedia(); live(); keep();
  if (focus) { $('#main').scrollTo?.(0, 0); scrollTo(0, 0); const h = $('#w-body h2'); h.tabIndex = -1; h.focus({ preventScroll: true }); }
};
const steps = () => html`${STEPS.map((s, i) => html`<li><button type="button" data-act="wstep" data-i="${i}" ${raw(i === draft.d.step ? 'aria-current="step"' : '')}><i>${i < draft.d.step ? icon('check', 16) : i + 1}</i>${s}</button></li>`)}`;

async function addFiles(files) {
  const list = [...files]; if (!list.length) return; const d = draft.d; errors = []; busy += list.length;
  const st = () => { if ($('#w-busy')) { $('#w-busy').textContent = busy ? `Enviando ${plural(busy, 'arquivo', 'arquivos')}…` : ''; $('#w-err').textContent = errors.join(' '); } }; st();
  for (const f of list) {
    try { d.media.push(await ingest(f)); } catch (e) { errors.push(e.message || `${f.name}: o envio falhou. Tente de novo.`); }
    busy--; st(); keep(); if ($('#w-media') && draft.d === d) { $('#w-media').innerHTML = String(mediaList()); drawMedia(); live(); }
  }
}

export const wizard = {
  title: 'Nova campanha',
  view() {
    if (!draft.d) loadDraft();
    return html`<header class="band slim"><div><h1>${draft.d.editId ? 'Editar campanha' : 'Nova campanha'}</h1></div><button class="btn dark" data-act="wclear">${draft.d.editId ? 'Cancelar edição' : 'Limpar tudo'}</button></header>
    <div class="wiz"><form id="w-form" novalidate><ol class="steps" id="w-steps"></ol><div id="w-body"></div>
      <div class="bar"><button type="button" class="btn line" id="w-back" data-act="wback">${icon('left')} Voltar</button><button type="submit" class="btn" id="w-next"></button></div></form>
      <aside class="prev" aria-label="Pré-visualização"><div class="chips" id="w-tabs"></div><div class="stagebox"><canvas id="w-prev" width="640" height="800"></canvas></div><p>Prévia ao vivo com os seus dados</p></aside></div>`;
  },
  mount(root) {
    refresh();
    const form = $('#w-form');
    form.oninput = (e) => {
      const t = e.target, d = draft.d;
      if (t.dataset.b) { d.brief[t.dataset.b] = t.value; if (t.id === 'b-objetivo') $('#b-cta').placeholder = goal(t.value).cta; }
      else if (t.dataset.ben) d.brief.beneficios[+t.dataset.ben] = t.value;
      else if (t.name === 'mode') { d.mode = t.value; refresh(); $('#mode-' + t.value).focus(); }
      else if ('fmt' in t.dataset) { d.formats = $$('[data-fmt]').filter((x) => x.checked).map((x) => x.value); if (t.checked) pv = t.value; }
      else if (t.name === 'style') { d.styleId = t.value; d.palette = 0; $('#w-pal').innerHTML = String(pals()); }
      else if (t.name === 'pal') d.palette = t.value === 'foto' ? 'foto' : +t.value;
      else if (t.id === 'w-redo') d.redo = t.checked;
      else if (t.id === 'w-files') { addFiles(t.files); t.value = ''; return; }
      keep(); live();
    };
    form.onsubmit = (e) => { e.preventDefault(); draft.d.step < 3 ? go(draft.d.step + 1) : finish(); };
    form.ondragover = (e) => { if (e.target.closest('#drop')) { e.preventDefault(); $('#drop').classList.add('over'); } };
    form.ondragleave = () => $('#drop')?.classList.remove('over');
    form.ondrop = (e) => { if (e.target.closest('#drop')) { e.preventDefault(); $('#drop').classList.remove('over'); addFiles(e.dataTransfer.files); } };
  },
  context: () => ({ project: asProject() }),
  actions: {
    wstep: (el) => go(+el.dataset.i), wback: () => go(draft.d.step - 1),
    pvf: (el) => { pv = el.dataset.id; live(); },
    badd: () => { draft.d.brief.beneficios.push(''); refresh(); $('#ben-' + (draft.d.brief.beneficios.length - 1)).focus(); },
    bdel: (el) => { draft.d.brief.beneficios.splice(+el.dataset.i, 1); refresh(); },
    mdel: (el) => { draft.d.media.splice(+el.dataset.i, 1); refresh(); },
    mfirst: (el) => { const m = draft.d.media; m.unshift(...m.splice(+el.dataset.i, 1)); refresh(); },
    wclear: () => { const id = draft.d.editId; resetDraft(); if (id) location.hash = 'projeto-' + id; else { refresh(); toast('Rascunho limpo.'); } },
  },
};
function go(i) { draft.d.step = Math.max(0, Math.min(3, i)); refresh(true); }
async function finish() {
  const d = draft.d;
  if (busy) return toast('Espere o envio dos arquivos terminar.');
  if (!d.brief.produto.trim()) { go(0); $('#b-produto').focus(); return toast('Dê um nome ao produto para salvar a campanha.'); }
  if (!d.formats.length) { go(2); return toast('Escolha ao menos um formato.'); }
  await fonts; await ensureAll(d.media);
  const old = d.editId && store.get(d.editId);
  const { step, editId, redo, ...data } = clone(d);
  const p = old ? { ...hydrate(old), ...data, touched: true } : { id: uid('c'), createdAt: Date.now(), ...data, pieces: [] };
  if (old && redo) delete p.antes;
  delete p.livre;
  if (old && redo) p.pieces = p.pieces.filter((x) => p.formats.includes(x.formatId)).map((x) => ({ ...makePiece(p, x.formatId), id: x.id, name: x.name }));
  for (const f of p.formats) if (!p.pieces.some((x) => x.formatId === f)) p.pieces.push(makePiece(p, f));
  store.save(p); resetDraft(); location.hash = 'projeto-' + p.id; toast(old ? 'Campanha atualizada.' : `${plural(p.pieces.length, 'peça montada', 'peças montadas')}.`);
}
