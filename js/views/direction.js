// Direção criativa: pede ao Claude, mostra as rotas e aplica a escolhida às peças.
import { $, html, raw, icon, toast, clone, when } from '../util.js';
import { style, goal } from '../config.js';
import { store } from '../store.js';
import { makePiece } from '../compose.js';
import { ensureAll } from '../media.js';
import { dialog, askBtn, fonts } from '../ui.js';
import { run } from '../services/index.js';
import { claude, ROLES, parseDirection, strayNumbers, explain, permanent } from '../services/claude.js';

const jobs = new Map(); // por campanha: continua mesmo se a pessoa mudar de tela
const sig = (p) => { const { conceito, titulo, cta, cenario, ...b } = p.brief; return JSON.stringify([b, p.mode, p.media.map((m) => m.id)]); };
const secs = (n) => `${String(n).replace('.', ',')} s`;
const total = (r) => Math.round((r.abertura + r.fechamento + r.cenas.reduce((a, c) => a + c.duracao, 0)) * 10) / 10;

export function directionView(p) {
  const d = p.direcao, j = jobs.get(p.id);
  const head = html`<div class="row between"><h2>Direção criativa</h2><span class="tag">${icon(claude.connected ? 'check' : 'plug', 15)} ${claude.connected ? 'Claude conectado' : claude.checking ? 'Conectando ao Claude' : 'Claude indisponível aqui'}</span></div>`;
  if (j?.running) return html`${head}<div class="think" role="status"><progress></progress><p><b id="dir-st">${j.stage}</b></p><p class="hint">Costuma levar de meio minuto a dois minutos. Você pode usar o resto do estúdio enquanto isso.</p><button class="btn line" data-act="dstop">Parar</button></div>`;
  const err = j?.error && html`<p class="err" role="alert">${j.error}</p>`;
  if (!d) return html`${head}<p class="lead">O Claude lê o briefing, olha as fotos do produto e devolve três rotas: conceito, título, chamadas e roteiro cena a cena. Você escolhe qual aplicar.</p>${err}
    <ul class="roles">${ROLES.map((r) => html`<li><b>${r.name}</b><small>${r.out}</small></li>`)}</ul>
    ${claude.connected ? html`<div class="row"><button class="btn y" data-act="dgo">${icon('spark')} Criar direção criativa</button>${askBtn('claude', 'direcao', 'Ver o pedido', 'link')}</div><small>Usa a sua conta do Claude. O briefing e até três fotos são enviados.</small>` : !claude.checking && html`<p class="notice">${icon('plug')} <span>Abra o estúdio no claude.ai com a sua conta para usar este motor.</span></p>${askBtn('claude', 'direcao', 'Ver o pedido')}`}`;
  return html`${head}<p class="lead">${d.leitura}</p>${sig(p) !== d.sig && html`<p class="notice">${icon('edit')} <span>O briefing mudou depois desta direção. Peça uma nova para atualizar.</span></p>`}${err}
    <div class="routes">${d.rotas.map((r, i) => { const odd = strayNumbers(r, p), on = p.rota === i; return html`<article class="${on ? 'on' : ''}"><div class="row between"><h3>${r.nome}</h3>${on && html`<span class="used">Aplicada</span>`}</div>
      <p class="ttl">${r.titulo}</p><p>${r.conceito}</p><dl><dt>Chamada</dt><dd>${r.chamada || goal(p.brief.objetivo).cta}</dd><dt>Estilo</dt><dd>${style(r.estilo).name}</dd><dt>Por quê</dt><dd>${r.motivo}</dd>${p.mode === 'criativo' && r.cenario && html`<dt>Cenário</dt><dd>${r.cenario}</dd>`}</dl>
      <details><summary>Roteiro, ${r.cenas.length + 2} cenas em ${secs(total(r))}</summary><ol class="script"><li><b>${r.titulo}</b><small>Abertura, ${secs(r.abertura)}</small></li>${r.cenas.map((c) => html`<li><b>${c.texto}</b><small>${secs(c.duracao)}. ${c.direcao}</small></li>`)}<li><b>${[p.brief.preco, r.chamada].filter(Boolean).join(', ')}</b><small>Fechamento, ${secs(r.fechamento)}</small></li></ol></details>
      ${r.alternativas.length > 0 && html`<details><summary>Outros títulos</summary><ul class="alts">${r.alternativas.map((t) => html`<li>${t}</li>`)}</ul></details>`}
      ${odd.length > 0 && html`<p class="err">Confira: ${odd.join(', ')} não está no seu briefing.</p>`}
      <button class="btn ${on ? 'line' : 'y'}" data-act="dapply" data-i="${i}">${on ? 'Aplicar de novo' : 'Aplicar esta rota'}</button></article>`; })}</div>
    <details class="team"><summary>O que cada papel decidiu</summary><ul class="roles">${ROLES.map((r) => d.equipe[r.id] && html`<li><b>${r.name}</b><small>${d.equipe[r.id]}</small></li>`)}</ul></details>
    ${d.faltou.length > 0 && html`<p class="notice">${icon('spark')} <span><b>Deixaria a campanha mais forte:</b> ${d.faltou.join(' ')}</span><button class="link" data-act="pedit">Completar briefing</button></p>`}
    <div class="again"><label class="field"><span>O que mudar na próxima versão?</span><input id="d-adj" placeholder="Ex.: mais humor, foco em presente, frases mais curtas" autocomplete="off"></label><button class="btn" data-act="dgo" ${raw(claude.connected ? '' : 'disabled')}>${icon('spark')} Criar outras rotas</button>${p.antes && html`<button class="btn line" data-act="dundo">${icon('undo', 18)} Voltar às peças anteriores</button>`}</div><small>Criada ${when(d.at)}. Cada pedido usa a sua conta do Claude.</small>`;
}
const show = (id) => { const el = $('#direction'), p = store.get(id); if (el?.dataset.id === id && p) el.innerHTML = String(directionView(p)); };

async function generate(id) {
  const p = store.get(id); if (!p || jobs.get(id)?.running) return;
  const ajuste = $('#d-adj')?.value.trim(), ctl = new AbortController(), j = { running: true, stage: 'O Claude está lendo o briefing…', ctl }; jobs.set(id, j); show(id);
  const stamp = sig(p), extra = { ...(ajuste ? { ajuste_pedido: ajuste } : {}), ...(p.direcao ? { rotas_anteriores: p.direcao.rotas.map((r) => `${r.nome}: ${r.titulo}`) } : {}) };
  try {
    const res = await run('claude', 'direcao', { project: clone(p), signal: ctl.signal, onText: ({ text }) => { const n = (text.match(/"nome"\s*:/g) || []).length; j.stage = n ? `Escrevendo a rota ${Math.min(n, 3)} de 3…` : 'Definindo o caminho da campanha…'; const s = $('#direction')?.dataset.id === id && $('#dir-st'); if (s) s.textContent = j.stage; } }, extra);
    const d = parseDirection(res, p), now = store.get(id); if (!now) return;
    now.direcao = { ...d, at: Date.now(), sig: stamp }; delete now.rota; jobs.delete(id); store.save(now); toast(`Direção criativa de ${now.brief.produto} pronta.`);
  } catch (e) {
    if (permanent(e)) claude.off();
    e.code === 'cancelled' ? jobs.delete(id) : jobs.set(id, { error: explain(e) }); if (e.code !== 'cancelled') console.warn('claude', e.code || e);
  }
  show(id);
}
function apply(id, i, done) {
  const p = store.get(id), r = p.direcao.rotas[i], other = r.estilo !== p.styleId;
  const ck = (k, l, s) => html`<label class="check"><input type="checkbox" id="ap-${k}" checked><span>${l}<small>${s}</small></span></label>`;
  const d = dialog(html`<form method="dialog" class="dlg"><h2>Aplicar “${r.nome}”</h2><label class="field"><span>Título</span><select id="ap-t">${[r.titulo, ...r.alternativas].map((t) => html`<option>${t}</option>`)}${p.brief.titulo && html`<option value="__keep">Manter: ${p.brief.titulo}</option>`}</select></label>
    ${r.chamada && ck('cta', 'Chamada do botão', r.chamada)}${r.cenas.length > 0 && ck('rot', 'Roteiro', 'Cenas do vídeo e páginas do carrossel')}${other && ck('st', 'Estilo', style(r.estilo).name)}
    <p class="hint">As peças desta campanha serão refeitas. Dá para voltar às anteriores depois.</p><div class="row end"><button class="btn line" value="no">Cancelar</button><button class="btn y" value="ok">Aplicar</button></div></form>`);
  d.returnValue = ''; d.addEventListener('close', async () => {
    if (d.returnValue !== 'ok') return; const on = (k) => $('#ap-' + k)?.checked, t = $('#ap-t').value;
    const antes = clone({ brief: p.brief, styleId: p.styleId, palette: p.palette, roteiro: p.roteiro || null, rota: p.rota ?? null, pieces: p.pieces });
    if (t !== '__keep') p.brief.titulo = t; if (on('cta')) p.brief.cta = r.chamada; p.brief.conceito = r.conceito;
    if (on('rot')) p.roteiro = { abertura: r.abertura, fechamento: r.fechamento, cenas: r.cenas };
    const restyle = on('st'); if (restyle) { p.styleId = r.estilo; if (p.palette !== 'foto') p.palette = 0; }
    if (p.mode === 'criativo' && !p.brief.cenario.trim()) p.brief.cenario = r.cenario;
    await fonts; await ensureAll(p.media);
    p.pieces = p.pieces.map((x) => { const sid = restyle ? p.styleId : x.styleId, n = makePiece(p, x.formatId, sid); return { ...n, id: x.id, name: x.name, photo: x.photo, ...(sid === x.styleId ? { palette: x.palette, motion: x.motion } : {}) }; });
    p.antes = antes; p.rota = i; store.save(p); done(); toast('Rota aplicada às peças.');
  }, { once: true });
}
export const directionActions = (cur, redraw) => ({
  dgo: () => generate(cur().id), dstop: () => jobs.get(cur().id)?.ctl.abort(), dapply: (el) => apply(cur().id, +el.dataset.i, redraw),
  dundo() { const p = cur(), a = p.antes; Object.assign(p, { brief: a.brief, styleId: a.styleId, palette: a.palette, pieces: a.pieces }); a.roteiro ? p.roteiro = a.roteiro : delete p.roteiro; a.rota == null ? delete p.rota : p.rota = a.rota; delete p.antes; store.save(p); redraw(); toast('Peças anteriores de volta.'); },
});
