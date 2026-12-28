/**
 * Lançar nas redes: gera o arquivo, copia a legenda e entrega ao WhatsApp, Instagram ou Facebook.
 * No celular abre o compartilhamento do aparelho; no computador baixa o arquivo e abre o site da rede.
 * A pessoa sempre confirma a publicação dentro da rede.
 */
import { $, $$, html, raw, icon, toast, slug, plural } from '../util.js';
import { format } from '../config.js';
import { store } from '../store.js';
import { ensureAll } from '../media.js';
import { animated } from '../render.js';
import { still, gif, mp4, mp4Sizes, save, canShare } from '../exporter.js';
import { dialog, thumb, paint, fonts, copyText } from '../ui.js';

export const canLaunch = !window.claude;
const NETS = [
  { id: 'whats', name: 'WhatsApp', site: 'https://web.whatsapp.com/', cel: 'Escolha WhatsApp e depois Meu status ou uma conversa.', pc: 'No WhatsApp Web, anexe o arquivo em uma conversa ou no Status.', legenda: true },
  { id: 'insta', name: 'Instagram', site: 'https://www.instagram.com/', cel: 'Escolha Instagram e depois Stories ou Feed. Cole a legenda no Feed.', pc: 'No Instagram, clique em Criar e escolha o arquivo. Story só dá para postar pelo celular.' },
  { id: 'face', name: 'Facebook', site: 'https://www.facebook.com/stories/create', cel: 'Escolha Facebook e depois Seu story ou Feed.', pc: 'O Facebook abre em Criar story. Escolha o arquivo baixado.' },
];
let files = [], ctl = null;
const caption = (p) => { const b = p.brief; return [b.titulo || b.produto, b.titulo && b.produto, [b.preco, b.condicoes].filter(Boolean).join(' '), b.beneficios?.filter(Boolean).map((x) => '• ' + x).join('\n'), b.cta].filter(Boolean).join('\n\n'); };

export async function openLaunch(id) {
  const f = store.byPiece(id); if (!f) return; const { project: P, piece: x } = f, fm = format(x.formatId), an = animated(x); files = [];
  dialog(html`<div class="dlg exp"><div class="row between"><h2>Lançar ${x.name}</h2><button class="ib" data-act="close" aria-label="Fechar">${icon('close')}</button></div>
    <div class="exg"><div class="exthumb">${thumb(P, x, 260)}<small>${P.brief.produto}, ${fm.w}×${fm.h}</small></div><div>
    <label class="field"><span>Legenda</span><textarea id="la-t" rows="6">${caption(P)}</textarea></label>
    <div id="la-st" aria-live="polite"><progress id="la-p" max="1" value="0"></progress><p class="hint">Preparando o arquivo no seu aparelho…</p></div>
    <div class="nets">${NETS.map((n) => html`<button class="btn y" data-act="lanet" data-id="${n.id}" disabled>${icon('send', 18)} ${n.name}</button>`)}</div><p class="notice" id="la-h" hidden></p></div></div></div>`, { wide: true });
  paint($('#dlg')); ctl?.abort(); const my = ctl = new AbortController(), out = $('#la-st'), onProgress = (v) => { const p = $('#la-p'); if (p && out.isConnected) p.value = v; };
  $('#dlg').addEventListener('close', () => my.abort(), { once: true });
  try {
    await fonts; await ensureAll(P.media); const base = slug(P.brief.produto + ' ' + x.name); let made = [], som = '';
    if (an) { const vs = await mp4Sizes(fm); if (vs.length) { const r = await mp4(x, P, { width: vs[0], onProgress, signal: my.signal }); som = r.som; made = [[base + '.mp4', r.blob]]; } else made = [[base + '.gif', await gif(x, { width: 480, onProgress, signal: my.signal })]]; }
    else for (let i = 0; i < x.slides.length; i++) { made.push([`${base}${x.slides.length > 1 ? '-' + (i + 1) : ''}.jpg`, await still(x, { slide: i, type: 'image/jpeg' })]); onProgress((i + 1) / x.slides.length); }
    if (my.signal.aborted || !out.isConnected) return; files = made; const phone = canShare(files);
    out.innerHTML = String(html`<p><b>${plural(files.length, 'arquivo pronto', 'arquivos prontos')}.</b> ${phone ? 'Toque na rede: a legenda é copiada e o aparelho abre a lista de aplicativos.' : 'Clique na rede: o arquivo é baixado, a legenda é copiada e o site abre.'}</p>${som === 'perdido' && html`<p class="notice"><span>O vídeo saiu sem som: este navegador não conseguiu ler ou gravar o áudio.</span></p>`}${an && files[0][0].endsWith('.gif') && html`<p class="notice"><span>Este navegador não gera MP4, então a peça saiu em GIF. O Instagram pode mostrar o GIF parado.</span></p>`}`);
    $$('.nets button').forEach((b) => { b.disabled = false; });
  } catch (e) { if (e.name !== 'AbortError' && out.isConnected) out.innerHTML = String(html`<p class="err" role="alert">${e.message}</p>`); }
}
export const launchActions = {
  async lanet(el) {
    const n = NETS.find((x) => x.id === el.dataset.id), text = $('#la-t').value.trim(), h = $('#la-h'), phone = canShare(files); if (!files.length) return;
    h.hidden = false; h.innerHTML = String(html`<span>${phone ? n.cel : n.pc}</span>`);
    // Nada pode esperar antes do share: o navegador só aceita logo depois do toque.
    if (text) copyText(text);
    if (phone) { try { await navigator.share({ files: files.map(([a, b]) => new File([b], a, { type: b.type })), ...(n.legenda && text ? { text } : {}) }); } catch (e) { if (e.name !== 'AbortError') toast('Não consegui abrir o compartilhamento. Use Exportar e Baixar.'); } return; }
    window.open(n.site, '_blank', 'noopener'); for (const f of files) { await save(...f); await new Promise((r) => setTimeout(r, 300)); }
  },
};
export const launchSection = () => canLaunch && html`<section class="pad"><h2>Lançar nas redes</h2><p class="hint">Em cada peça, o botão ${icon('send', 16)} Lançar prepara o arquivo e a legenda e abre o WhatsApp, o Instagram ou o Facebook. Você confere e publica por lá.</p></section>`;
