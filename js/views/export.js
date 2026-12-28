import { $, html, raw, icon, toast, slug, plural } from '../util.js';
import { format } from '../config.js';
import { store } from '../store.js';
import { ensureAll } from '../media.js';
import { animated, total } from '../render.js';
import { still, gif, webm, webmType, mp4, mp4Sizes, save, downloads, canShare, share } from '../exporter.js';
import { dialog, thumb, paint, fonts } from '../ui.js';

let ctl = null, files = [];
const msg = (e) => ({ declined: 'Você cancelou o download.', rate_limited: 'Já existe um download aguardando. Espere e tente de novo.', too_large: 'O arquivo ficou grande demais. Escolha um tamanho menor.', host_unavailable: 'Abra o estúdio em um navegador para baixar arquivos.' })[e.code] || (e.code ? 'O download não está disponível nesta visualização.' : e.message);
export async function openExport(id) {
  const f = store.byPiece(id); if (!f) return; const { project: P, piece: x } = f, fm = format(x.formatId), an = animated(x), multi = x.slides.length > 1; files = []; const vs = an ? await mp4Sizes(fm) : [];
  const types = an ? [['mp4', 'Vídeo MP4', vs.length ? 'Para Instagram, WhatsApp e TikTok' : 'Indisponível neste navegador. Use o Chrome ou o Edge'], ['gif', 'GIF animado', 'Repetição automática, sem som'], ['png', 'PNG da cena', 'Imagem parada'], ...(vs.length ? [] : [['webm', 'Vídeo WebM', webmType() ? 'Em 720p, sem som' : 'Indisponível neste navegador']])] : [['png', 'PNG', 'Qualidade máxima'], ['jpg', 'JPG', 'Arquivo mais leve']];
  if (!an && multi) types.push(['gif', 'GIF das páginas', '2 segundos por página']);
  const first = an ? (vs.length ? 'mp4' : 'gif') : 'png';
  dialog(html`<form class="dlg exp" id="ex"><div class="row between"><h2>Exportar ${x.name}</h2><button type="button" class="ib" data-act="close" aria-label="Fechar">${icon('close')}</button></div>
    <div class="exg"><div class="exthumb">${thumb(P, x, 260)}<small>${P.brief.produto}, ${fm.w}×${fm.h}</small></div><div>
    <fieldset class="field"><legend>Tipo de arquivo</legend><div class="pick two">${types.map(([v, n, d], i) => { const off = (v === 'mp4' && !vs.length) || (v === 'webm' && !webmType()); return html`<label><input type="radio" name="t" id="ex-${v}" value="${v}" ${raw(v === first ? 'checked' : '')} ${raw(off ? 'disabled' : '')}><span><b>${n}</b><small>${d}</small></span></label>`; })}</div></fieldset>
    ${multi && html`<label class="field" id="ex-sw"><span>${an ? 'Cena' : 'Página'}</span><select id="ex-s">${!an && html`<option value="all">Todas (${x.slides.length} arquivos)</option>`}${x.slides.map((s, i) => html`<option value="${i}">${i + 1}. ${s.name}</option>`)}</select></label>`}
    <label class="field" id="ex-zw"><span>Tamanho</span><select id="ex-z"></select></label>
    <div id="ex-out" aria-live="polite"></div><div class="row end"><button class="btn y" id="ex-go">${icon('download')} Gerar arquivo</button></div></div></div></form>`, { wide: true });
  paint($('#dlg'));
  const T = () => $('input[name=t]:checked').value, sizes = () => { const t = T(), g = t === 'gif', w = t === 'webm', v4 = t === 'mp4'; if ($('#ex-sw')) $('#ex-sw').hidden = g || w || v4; $('#ex-zw').hidden = w; $('#ex-z').innerHTML = (v4 ? vs.map((w, i) => [w, i ? 'Mais rápido' : 'Alta qualidade']) : g ? [[480, 'Leve'], [360, 'Mínimo'], [720, 'Grande']] : [[1, 'Original'], [.5, 'Metade']]).map(([v, n]) => `<option value="${v}">${n}, ${g || v4 ? v : fm.w * v}×${Math.round(g || v4 ? v * fm.h / fm.w : fm.h * v)}</option>`).join(''); files = []; $('#ex-out').innerHTML = ''; $('#ex-go').hidden = false; };
  sizes(); $('#ex').onchange = sizes; $('#ex-z').onchange = (e) => { e.stopPropagation(); files = []; $('#ex-out').innerHTML = ''; $('#ex-go').hidden = false; }; if ($('#ex-s')) $('#ex-s').onchange = $('#ex-z').onchange;
  $('#ex').onsubmit = async (e) => {
    e.preventDefault(); const t = T(), z = +$('#ex-z').value, base = slug(P.brief.produto + ' ' + x.name), out = $('#ex-out'), go = $('#ex-go'); go.disabled = true; ctl?.abort(); const my = ctl = new AbortController();
    out.innerHTML = '<progress id="ex-p" max="1" value="0"></progress><p class="hint">Gerando no seu aparelho. Deixe esta tela aberta…</p>'; const onProgress = (v) => { const p = $('#ex-p'); if (p) p.value = v; }; let made = [], som = '';
    try {
      await fonts; await ensureAll(P.media);
      if (t === 'gif') made = [[base + '.gif', await gif(x, { width: z, onProgress, signal: my.signal })]];
      else if (t === 'mp4') { const r = await mp4(x, P, { width: z, onProgress, signal: my.signal }); som = r.som; made = [[base + '.mp4', r.blob]]; }
      else if (t === 'webm') made = [[base + '.webm', await webm(x, { onProgress, signal: my.signal })]];
      else { const s = $('#ex-s')?.value ?? '0', list = s === 'all' ? x.slides.map((_, i) => i) : [+s]; for (const i of list) { made.push([`${base}${multi ? '-' + (i + 1) : ''}.${t}`, await still(x, { slide: i, type: t === 'jpg' ? 'image/jpeg' : 'image/png', scale: z })]); onProgress(made.length / list.length); } }
      if (my.signal.aborted || !out.isConnected) return; files = made;
      const can = !window.claude || await downloads();
      out.innerHTML = String(html`<p><b>${plural(files.length, 'arquivo pronto', 'arquivos prontos')}</b></p>${som === 'perdido' && html`<p class="notice"><span>O vídeo saiu sem som: este navegador não conseguiu ler ou gravar o áudio.</span></p>`}${som === 'opus' && html`<p class="notice"><span>Este navegador grava o som em Opus, e alguns aplicativos podem tocar o vídeo mudo. No Chrome do Android ou do Windows o som costuma sair em AAC, o formato mais aceito.</span></p>`}${!can && html`<p class="notice">${icon('download')} <span>O download não está disponível nesta visualização.</span></p>`}<ul class="files">${files.map(([n, b], i) => html`<li><span>${n}<small>${b.size > 1e6 ? (b.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(b.size / 1024)) + ' KB'}</small></span>${can && html`<button type="button" class="btn sm" data-act="exsave" data-i="${i}">${icon('download', 18)} Baixar</button>`}</li>`)}</ul>${canShare(files) && html`<button type="button" class="btn y" data-act="exshare">${icon('upload', 18)} Compartilhar</button>`}`); go.hidden = true;
    } catch (er) { if (er.name !== 'AbortError' && out.isConnected) out.innerHTML = String(html`<p class="err" role="alert">${er.message}</p>`); }
    finally { go.disabled = false; }
  };
  $('#dlg').addEventListener('close', () => ctl?.abort(), { once: true });
}
export async function saveFile(i) { try { await save(...files[i]); toast('Arquivo enviado para download.'); } catch (e) { toast(msg(e)); } }
export async function shareFiles() { try { await share(files); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui abrir o compartilhamento. Use Baixar.'); } }
