// Offline support, plus an "Install app" button that appears only in Google Chrome.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

const button = document.getElementById('install');
const isChrome = navigator.userAgentData?.brands.some(b => b.brand === 'Google Chrome');
let prompt;
addEventListener('beforeinstallprompt', e => {
  if (!isChrome) return;
  e.preventDefault();
  prompt = e;
  button.hidden = false;
});
button.onclick = async () => {
  button.hidden = true;
  await prompt?.prompt();
  prompt = null;
};
addEventListener('appinstalled', () => { button.hidden = true; });
