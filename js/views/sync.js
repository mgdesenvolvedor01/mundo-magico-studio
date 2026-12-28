// Tela da sincronização: ligar, conectar outro aparelho, acompanhar e desligar.
import { $, html, raw, icon, toast } from '../util.js';
import { sync, cleanCode } from '../sync.js';
import { dialog, closeDialog, confirmBox, copyText } from '../ui.js';

const status = () => sync.text || 'Ligada. As campanhas seguem para os outros aparelhos sozinhas.';
const body = () => sync.code ? html`<p class="hint">Suas campanhas, fotos e vídeos são cifrados neste aparelho antes de ir para a nuvem.</p>
    <p class="notice">${icon(sync.state === 'error' || sync.state === 'wait' ? 'plug' : 'check')} <span id="sy-st" role="status">${status()}</span></p>
    <div class="row bk"><button class="btn y" data-act="syshow">${icon('plus')} Conectar outro aparelho</button><button class="btn line" data-act="synow">${icon('sync')} Sincronizar agora</button><button class="btn line" data-act="syoff">Desligar</button></div>`
  : html`<p class="hint">As mesmas campanhas no celular e no computador, sem mandar arquivo. Ligue em um aparelho e depois conecte o outro com o QR code.</p>
    <div class="row bk"><button class="btn y" data-act="syon">${icon('sync')} Ligar sincronização</button><button class="btn line" data-act="syjoin">Já liguei em outro aparelho</button></div>`;
export const syncSection = () => sync.available && html`<section class="pad" id="sy" data-on="${sync.code ? '1' : ''}"><h2>Sincronizar celular e computador</h2><div id="sy-b">${body()}</div></section>`;
export function syncStatus() { const s = $('#sy'); if (!s) return; const on = sync.code ? '1' : ''; if (s.dataset.on !== on || !$('#sy-st')) { s.dataset.on = on; $('#sy-b').innerHTML = String(body()); } else $('#sy-st').textContent = status(); }

async function connect(code, el) {
  if (el) el.disabled = true;
  try { await sync.connect(code); syncStatus(); if (sync.state === 'ok') toast(code ? 'Aparelho conectado. Suas campanhas estão aqui.' : 'Sincronização ligada.'); return true; }
  catch (e) { toast(e.code === 'key' ? 'Não encontrei esse código. Confira no outro aparelho.' : e.message); return false; }
  finally { if (el) el.disabled = false; }
}
export async function askConnect(code) {
  if (!code) return toast('Este link de conexão está incompleto. Gere outro no primeiro aparelho.');
  if (code === sync.code) return toast('Este aparelho já está conectado.');
  if (await confirmBox('Conectar este aparelho?', 'As campanhas deste aparelho e as do outro ficam juntas nos dois. Continue só se o código veio de um aparelho seu.', 'Conectar')) connect(code);
}
export const syncActions = {
  syon: (el) => connect('', el).then((ok) => ok && syncActions.syshow()),
  synow: () => sync.now(),
  syjoin() {
    const d = dialog(html`<form class="dlg" id="sy-f"><h2>Conectar a outro aparelho</h2><p>No aparelho que já sincroniza, abra Ajustes e backup e toque em Conectar outro aparelho. Leia o QR code com a câmera do celular, ou cole aqui o link ou o código.</p><label class="field"><span>Link ou código</span><input id="sy-c" autocomplete="off" autocapitalize="off" spellcheck="false"></label><p class="err" id="sy-e" role="alert"></p><div class="row end"><button type="button" class="btn line" data-act="close">Cancelar</button><button class="btn">Conectar</button></div></form>`);
    $('#sy-f', d).onsubmit = async (e) => { e.preventDefault(); const c = cleanCode($('#sy-c').value); if (!c) { $('#sy-e').textContent = 'O código tem 27 letras e números. Copie de novo no outro aparelho.'; return; } closeDialog(); connect(c); };
  },
  async syshow() {
    const { default: qrcode } = await import('../../vendor/qrcode.js'), q = qrcode(0, 'M'); q.addData(sync.link); q.make();
    dialog(html`<div class="dlg"><div class="row between"><h2>Conectar outro aparelho</h2><button class="ib" data-act="close" aria-label="Fechar">${icon('close')}</button></div><p>Aponte a câmera do celular para o QR code e abra o link. No computador, use o link copiado.</p><div class="qr" role="img" aria-label="QR code para conectar outro aparelho">${raw(q.createSvgTag({ cellSize: 5, margin: 20, scalable: true }))}</div><p class="hint">Código: <code>${sync.code}</code></p><p class="notice"><span>Quem tiver este link vê e altera todas as suas campanhas. Mande só para você.</span></p><div class="row end"><button class="btn y" data-act="sycopy">${icon('copy', 18)} Copiar link</button></div></div>`);
  },
  sycopy: () => copyText(sync.link),
  syoff() {
    dialog(html`<div class="dlg"><h2>Desligar a sincronização?</h2><p>As campanhas continuam neste aparelho. Você também pode apagar a cópia da nuvem, o que desliga todos os aparelhos.</p><div class="row end"><button class="btn line" data-act="close">Cancelar</button><button class="btn danger" data-act="sywipe">Desligar e apagar da nuvem</button><button class="btn" data-act="syleave">Desligar só aqui</button></div></div>`);
  },
  async syleave() { closeDialog(); await sync.disconnect(); toast('Sincronização desligada neste aparelho.'); },
  async sywipe() { closeDialog(); try { await sync.disconnect(true); toast('Sincronização desligada e nuvem apagada.'); } catch (e) { toast(e.message); } },
};
