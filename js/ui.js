// Peças de interface reutilizadas: pintura de miniaturas, diálogos e avisos de integração.
import { $, $$, html, raw, icon, toast, clone } from './util.js';
import { render } from './render.js';
import { ensureAll } from './media.js';
import { SERVICES, preview } from './services/index.js';
import { format, FORMATS } from './config.js';

export const temp = new Map(); // peças temporárias (amostras de estilo), por chave
export const thumb = (project, piece, w = 320, slide = 0) => {
  const f = format(piece.formatId), k = project.id + '/' + piece.id + '/' + slide; temp.set(k, { project, piece, slide });
  return html`<canvas data-thumb="${k}" data-w="${w}" width="${w}" height="${Math.round(w * f.h / f.w)}" style="aspect-ratio:${f.w}/${f.h}" role="img" aria-label="Prévia: ${piece.name} de ${project.brief.produto || 'produto sem nome'}"></canvas>`;
};
export async function paint(root = document) {
  await fonts;
  for (const c of $$('canvas[data-thumb]', root)) {
    const e = temp.get(c.dataset.thumb); if (!e) continue;
    const draw = () => c.isConnected && render(c, e.piece, { slide: e.slide, width: +c.dataset.w * Math.min(2, devicePixelRatio || 1) });
    draw(); ensureAll(e.project.media).then(draw);
  }
}
export let fonts = Promise.resolve();
export function loadFonts(list) {
  const all = Promise.all(list.map((s) => document.fonts.load(s, 'Aç1').catch(() => null)));
  return fonts = Promise.race([all, new Promise((r) => setTimeout(r, 5000))]);
}

export function dialog(content, { wide } = {}) {
  const d = $('#dlg'); d.className = wide ? 'wide' : ''; d.innerHTML = String(content);
  if (!d.open) d.showModal(); return d;
}
export const closeDialog = () => $('#dlg').open && $('#dlg').close();
export function confirmBox(title, text, yes) {
  return new Promise((ok) => {
    const d = dialog(html`<form method="dialog" class="dlg"><h2>${title}</h2><p>${text}</p><div class="row end"><button class="btn line" value="no">Cancelar</button><button class="btn danger" value="yes">${yes}</button></div></form>`);
    d.returnValue = ''; d.addEventListener('close', () => ok(d.returnValue === 'yes'), { once: true });
  });
}
export const tag = (id) => html`<span class="tag" title="${SERVICES[id].needs}">${icon('plug', 15)} Requer ${SERVICES[id].name}</span>`;
export const askBtn = (service, task, label, cls = 'btn line') => html`<button class="${cls}" type="button" data-act="ask" data-service="${service}" data-task="${task}">${icon('plug', 18)} ${label}</button>`;

/** Mostra o que falta conectar e o pedido real que será enviado. Nunca simula resposta. */
export function showRequest(service, task, project, piece) {
  const s = SERVICES[service], body = JSON.stringify(preview(service, task, clone(project), piece && clone(piece)), null, 2);
  dialog(html`<div class="dlg"><div class="row between"><h2>${s.tasks[task]}</h2><button class="ib" data-act="close" aria-label="Fechar">${icon('close')}</button></div>
    ${s.connected ? html`<p>É isto que o estúdio envia, junto com as fotos do produto e as regras para não inventar informações:</p>` : html`<p class="notice">${icon('plug')} <span><b>${s.name} não está conectado.</b> Nada foi gerado. Para ativar: ${s.needs.charAt(0).toLowerCase() + s.needs.slice(1)}.</span></p>
    <p>Este é o pedido que o estúdio já monta com os dados desta campanha:</p>`}
    <pre tabindex="0">${body}</pre>
    <div class="row end"><button class="btn line" data-act="copyreq">${icon('copy', 18)} Copiar pedido</button><button class="btn" data-act="close">Entendi</button></div></div>`, { wide: true });
  $('#dlg').dataset.copy = body;
}
export async function copyText(t) { try { await navigator.clipboard.writeText(t); toast('Copiado.'); } catch { toast('O navegador bloqueou a cópia. Selecione o texto e copie.'); } }
export const formatIcon = (f) => raw(`<span class="ratio" style="aspect-ratio:${f.w}/${f.h}"></span>`);
export const options = (list, cur) => list.map((o) => html`<option value="${o.id}" ${raw(o.id === cur ? 'selected' : '')}>${o.name}</option>`);
export { FORMATS };
