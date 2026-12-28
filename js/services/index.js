/**
 * Motores externos opcionais (MP4, corte de vídeo e recorte de fundo rodam no aparelho: exporter.js, media.js, cutout.js) do Mundo Mágico Studio.
 *
 * O Claude já está conectado (claude.js). Nada aqui finge gerar conteúdo. Enquanto `connected` for false, `run()`
 * lança NotConnectedError e a tela mostra o pedido que seria enviado.
 *
 * Para conectar um motor:
 *   1. crie um endpoint no SEU servidor (chaves de API nunca ficam no navegador);
 *   2. implemente `transport(request, opts)` chamando esse endpoint;
 *   3. mude `connected` para true.
 * As telas não precisam mudar: elas só conhecem buildRequest() e run().
 */
import { claude } from './claude.js';
import { images } from './images.js';

export class NotConnectedError extends Error {
  constructor(service) { super(`${service.name} ainda não está conectado.`); this.name = 'NotConnectedError'; this.service = service; }
}
export const SERVICES = { claude, images };
export const serviceList = Object.values(SERVICES);

/** opts: { project, piece, signal, onText }. extra entra no pedido. */
export async function run(id, task, opts, extra) {
  const s = SERVICES[id];
  const request = s.buildRequest(task, opts.project, opts.piece, extra);
  if (!s.connected) { const e = new NotConnectedError(s); e.request = request; throw e; }
  return s.transport(request, opts);
}
export const preview = (id, task, ...args) => SERVICES[id].buildRequest(task, ...args);
