// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import { PLACES, placeAt } from './world.js';
import { $, G } from './state.js';
import { crew, me, renderer } from './stage.js';
import { open } from './panels.js';
import { draw } from './main.js';

// ---- postcards ----
export let shot = null,
  downloads = null;
export async function postcard() {
  draw();
  const src = renderer.domElement,
    w = 1500,
    h = 1000,
    m = 44,
    foot = 96,
    cv = document.createElement('canvas');
  cv.width = w;
  cv.height = h;
  const g = cv.getContext('2d'),
    iw = w - m * 2,
    ih = h - m - foot,
    k = Math.max(iw / src.width, ih / src.height),
    sw = iw / k,
    sh = ih / k;
  g.fillStyle = '#fff5df';
  g.fillRect(0, 0, w, h);
  g.drawImage(src, (src.width - sw) / 2, (src.height - sh) * 0.5, sw, sh, m, m, iw, ih);
  g.fillStyle = '#073544';
  g.textBaseline = 'middle';
  g.font = '800 40px "Sour Gummy", sans-serif';
  const id = placeAt(me.pos.x, me.pos.z),
    n = crew().length;
  g.fillText(id ? PLACES[id].name : me.pos.y < -30 ? 'Somewhere deep' : 'Somewhere out at sea', m, h - foot / 2 + 2);
  g.textAlign = 'right';
  g.font = '600 30px "Sour Gummy", sans-serif';
  g.fillStyle = '#27707d';
  g.fillText(n ? `Puddle and ${n === 1 ? crew()[0].def.name : `${n} friends`}` : 'Puddle at Sea', w - m, h - foot / 2 + 2);
  shot = await new Promise(r => cv.toBlob(r, 'image/jpeg', 0.92));
  if (!shot) return;
  const img = $('shot');
  if (img.src) URL.revokeObjectURL(img.src);
  img.src = URL.createObjectURL(shot);
  $('shotnote').textContent = downloads ? '' : 'To keep it, right-click the picture, or press and hold it on a phone.';
  $('saveshot').hidden = !downloads;
  open('photo');
}
$('b-photo').addEventListener('click', () => {
  if (G.mode === 'play') postcard();
});
$('saveshot').addEventListener('click', async () => {
  if (!shot || !downloads) return;
  try {
    await downloads.save({ filename: 'puddle-postcard.jpg', data: shot });
    $('shotnote').textContent = 'Saved.';
  } catch (e) {
    if (e?.code !== 'declined')
      $('shotnote').textContent = 'That didn’t save. You can right-click the picture, or press and hold it, to keep it.';
  }
});
(async () => {
  try {
    downloads = (await window.claude?.use?.('downloads')) ?? null;
  } catch {
    downloads = null;
  }
})();
