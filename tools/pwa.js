// Só no app instalável: funciona sem internet e oferece o botão Instalar.
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch((e) => console.warn(e)));
navigator.storage?.persist?.().catch(() => { });
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault(); window.mmsInstall = async () => { await e.prompt(); await e.userChoice; delete window.mmsInstall; const b = document.getElementById('inst'); if (b) b.hidden = true; };
  const b = document.getElementById('inst'); if (b) b.hidden = false;
});
