// node tools/build-pwa.mjs <saida>: monta o app instalável (Android e PC) a partir do mesmo código.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const src = path.resolve(import.meta.dirname, '..'), out = path.resolve(process.argv[2] || 'dist');
fs.mkdirSync(out, { recursive: true });
for (const d of ['assets', 'css', 'fonts', 'js', 'vendor', 'icons']) fs.cpSync(path.join(src, d), path.join(out, d), { recursive: true });
fs.copyFileSync(path.join(src, 'tools/pwa.js'), path.join(out, 'pwa.js'));
fs.writeFileSync(path.join(out, 'index.html'), fs.readFileSync(path.join(src, 'index.html'), 'utf8').replace(/<meta name="claude:search"[^>]*>\n/, '').replace('</head>', '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icons/icon-192.png">\n<link rel="apple-touch-icon" href="icons/icon-192.png">\n<meta name="theme-color" content="#060C0C">\n<meta name="robots" content="noindex">\n<script src="pwa.js"></script>\n</head>'));
const icon = (s, p) => ({ src: `icons/icon-${p === 'maskable' ? 'mask-' : ''}${s}.png`, sizes: `${s}x${s}`, type: 'image/png', purpose: p });
fs.writeFileSync(path.join(out, 'manifest.webmanifest'), JSON.stringify({ name: 'Mundo Mágico Studio', short_name: 'Mundo Mágico', description: 'Monte stories, banners e vídeos com as suas fotos.', lang: 'pt-BR', id: './', start_url: './', scope: './', display: 'standalone', background_color: '#060C0C', theme_color: '#060C0C', icons: [icon(192, 'any'), icon(512, 'any'), icon(512, 'maskable')], shortcuts: [{ name: 'Usar minhas fotos', url: './#fotos' }] }, null, 1));
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const files = walk(out).map((f) => path.relative(out, f).replaceAll('\\', '/')).filter((f) => f !== 'sw.js').sort(), h = crypto.createHash('sha256'); for (const f of files) h.update(f).update(fs.readFileSync(path.join(out, f)));
fs.writeFileSync(path.join(out, 'sw.js'), `const V='mms-${h.digest('hex').slice(0, 12)}',F=${JSON.stringify(['./', ...files.filter((f) => f !== 'index.html')])};
addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(u=>new Request(u,{cache:'reload'})))).then(()=>skipWaiting())));
addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('mms-')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim())));
addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin)return;e.respondWith(caches.open(V).then(async c=>(await c.match(r.mode==='navigate'?'./':r,{ignoreSearch:true}))||fetch(r)))});
`);
console.log(files.length + 1, 'arquivos em', out);
