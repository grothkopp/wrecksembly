import '@fontsource/big-shoulders-stencil/latin-900.css';
import '@fontsource/big-shoulders/latin-900.css';
import '@fontsource/barlow-condensed/latin-600.css';
import '@fontsource/barlow-condensed/latin-700.css';
import './ui/style.css';
import { L } from './i18n';
import { App } from './ui/app';

async function boot() {
  // Schrift zuerst, sie landet auch auf Deck und Lack.
  await Promise.race([Promise.all([document.fonts.load('900 20px "Big Shoulders Stencil"'), document.fonts.load('900 20px "Big Shoulders"'), document.fonts.load('600 16px "Barlow Condensed"')]), new Promise((r) => setTimeout(r, 2500))]);
  try { (window as unknown as { wr: App }).wr = new App(); }
  catch (e) { console.error(e); document.getElementById('ui')!.innerHTML = '<div class="sheet"><h1>' + L('Kein Bild', 'No picture') + '</h1><p>' + L('Dieser Browser zeigt kein WebGL 2. Mit aktuellem Chrome, Safari oder Firefox läuft das Spiel.', 'This browser has no WebGL 2. The game runs in current versions of Chrome, Safari or Firefox.') + '</p></div>'; }
}
void boot();
if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => undefined);
