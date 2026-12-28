// Remove fundo liso (branco, cinza, uma cor só) sem IA: preenche a partir das bordas.
import { $, html, icon, toast, slug } from '../util.js';
import { dialog, closeDialog } from '../ui.js';
import { ensure } from '../media.js';

export function removeBackground(src, tol) {
  const k = Math.min(1, 1600 / Math.max(src.width, src.height)), W = Math.round(src.width * k), H = Math.round(src.height * k), c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, W, H); const im = x.getImageData(0, 0, W, H), d = im.data, n = W * H;
  const edge = []; for (let i = 0; i < W; i++) edge.push(i, (H - 1) * W + i); for (let j = 1; j < H - 1; j++) edge.push(j * W, j * W + W - 1);
  const med = (o) => { const v = edge.map((p) => d[p * 4 + o]).sort((a, b) => a - b); return v[v.length >> 1]; }, ref = [med(0), med(1), med(2)];
  const far = (p) => Math.hypot(d[p * 4] - ref[0], d[p * 4 + 1] - ref[1], d[p * 4 + 2] - ref[2]), step = (a, b) => Math.hypot(d[a * 4] - d[b * 4], d[a * 4 + 1] - d[b * 4 + 1], d[a * 4 + 2] - d[b * 4 + 2]);
  const out = new Uint8Array(n), q = new Int32Array(n); let h = 0, t = 0; const push = (p) => { out[p] = 1; q[t++] = p; };
  for (const p of edge) if (!out[p] && (d[p * 4 + 3] < 40 || far(p) < tol)) push(p);
  while (h < t) { const p = q[h++], px = p % W; for (const r of [px ? p - 1 : -1, px < W - 1 ? p + 1 : -1, p - W, p + W]) if (r >= 0 && r < n && !out[r] && (d[r * 4 + 3] < 40 || far(r) < tol || (far(r) < tol * 1.9 && step(p, r) < tol * .12))) push(r); }
  let a = W, b = H, e = 0, f = 0;
  for (let p = 0; p < n; p++) { const px = p % W, py = (p / W) | 0; if (out[p]) { d[p * 4 + 3] = 0; continue; } const near = (px && out[p - 1]) + (px < W - 1 && out[p + 1]) + (py && out[p - W]) + (py < H - 1 && out[p + W]); if (near) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * (near > 1 ? .35 : .65)); if (px < a) a = px; if (px > e) e = px; if (py < b) b = py; if (py > f) f = py; }
  x.putImageData(im, 0, 0); const removed = t / n; if (e <= a || f <= b) return { canvas: c, removed };
  const o = document.createElement('canvas'); o.width = e - a + 1; o.height = f - b + 1; o.getContext('2d').drawImage(c, -a, -b); return { canvas: o, removed };
}
export async function openCutout(m, done) {
  const e = await ensure(m); if (!e?.src) return toast('Não consegui abrir esta foto.'); let res = null;
  dialog(html`<form class="dlg cut" id="cut"><h2>Remover fundo liso</h2><canvas id="cut-cv" role="img" aria-label="Foto sem o fundo"></canvas><label class="rng"><span>Sensibilidade</span><output id="cut-o">30</output><input type="range" id="cut-t" min="5" max="110" value="30"></label><p class="hint" id="cut-h">Funciona melhor com fundo branco ou de uma cor só. A foto original continua guardada.</p><div class="row end"><button type="button" class="btn line" data-act="close">Cancelar</button><button class="btn y" id="cut-go">${icon('check', 18)} Usar assim</button></div></form>`);
  const run = () => { const t = +$('#cut-t').value; $('#cut-o').textContent = t; res = removeBackground(e.src, t); const c = $('#cut-cv'); c.width = res.canvas.width; c.height = res.canvas.height; c.getContext('2d').drawImage(res.canvas, 0, 0); $('#cut-h').textContent = res.removed < .03 ? 'Quase nada saiu. Aumente a sensibilidade; se o fundo tiver muitos detalhes, este recurso não resolve.' : res.removed > .93 ? 'Saiu quase tudo. Diminua a sensibilidade.' : 'Funciona melhor com fundo branco ou de uma cor só. A foto original continua guardada.'; };
  run(); let T; $('#cut-t').oninput = () => { clearTimeout(T); T = setTimeout(run, 60); };
  $('#cut').onsubmit = async (ev) => { ev.preventDefault(); clearTimeout(T); run(); $('#cut-go').disabled = true; try { const b = await new Promise((r) => res.canvas.toBlob(r, 'image/png')); await done(new File([b], slug(m.name.replace(/\.\w+$/, '')) + '-sem-fundo.png', { type: 'image/png' })); closeDialog(); toast('Fundo removido.'); } catch (x) { toast(x.message || 'Não consegui salvar a foto.'); if ($('#cut-go')) $('#cut-go').disabled = false; } };
}
