// Offline support, plus an "Install app" button in every browser.
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

const button = document.getElementById('install');
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
let prompt;

// Chromium browsers (Chrome, Edge, Brave, Opera, Samsung Internet) can offer a one-click install.
addEventListener('beforeinstallprompt', e => {
  e.preventDefault();
  prompt = e;
});

// Other browsers have no install call a page can use, so show the steps instead.
function steps() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'Tap the Share button, then "Add to Home Screen".';
  if (/Android/.test(ua)) return 'Open the browser menu, then choose "Install app" or "Add to Home screen".';
  if (/Firefox/.test(ua)) return 'Look for the web app button in the address bar. If there is none, open this site in Edge or Chrome to install it.';
  if (/Safari/.test(ua) && !/Chrome|Chromium|Edg|OPR/.test(ua)) return 'In the menu bar choose File, then "Add to Dock".';
  return 'Open the browser menu and look for "Install app", or the install icon in the address bar.';
}

button.hidden = !!installed;
button.onclick = async () => {
  if (!prompt) return alert(steps());
  const event = prompt;
  prompt = null; // a prompt can be used only once
  await event.prompt();
};
addEventListener('appinstalled', () => { button.hidden = true; });
