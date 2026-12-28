# Mundo Mágico Studio

Editor de stories, banners, carrosséis e vídeos de propaganda com as suas próprias fotos. É um app web instalável (PWA) para Android e PC. Os projetos ficam no aparelho; a sincronização entre aparelhos é opcional, cifrada no navegador e passa pela função `sync` do Supabase (`supabase/`).

- `main`: código-fonte.
- `gh-pages`: versão pronta para publicar, gerada por `node tools/build-pwa.mjs <pasta-de-saida>`. Não edite essa branch à mão.
