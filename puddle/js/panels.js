// Puddle at Sea. This file runs the clock: every frame, and carrying a swim across when the page is updated.
import { W } from './util.js';
import { $, G, body, keep, save, sound } from './state.js';
import { chase, crew, drift, friends, input, me, others } from './stage.js';
import { begin, pose } from './title.js';
import { portrait, say, tally } from './crew.js';
import { showPlace } from './places.js';

// ---- buttons and panels ----
export function setDrift(v) {
  G.drifting = v;
  $('b-drift').setAttribute('aria-pressed', v);
  if (v) {
    input.release();
    input.kx = input.ky = 0;
    drift.start(me.pos);
    $('tip').classList.remove('on');
    G.tip = null;
  }
}
export function nextHour() {
  const from = G.hourTo ?? G.hour;
  G.hourTo = Math.floor(from + 1.02);
  if (G.hourTo - G.hour < 0.3) G.hourTo++;
  sound.click();
}
export function open(id) {
  if (G.mode !== 'play' || document.querySelector('dialog[open]')) return;
  input.release();
  input.on = false;
  sound.click();
  $(id).showModal();
}
for (const d of document.querySelectorAll('dialog')) {
  d.addEventListener('close', () => {
    input.on = G.mode === 'play';
    $('sea').focus({ preventScroll: true });
  });
  d.addEventListener('click', e => {
    if (e.target === d) {
      const r = d.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d.close();
    }
  });
  d.querySelector('.x').addEventListener('click', () => d.close());
}
export function listFriends() {
  $('list').replaceChildren(
    ...friends.map(f => {
      const d = f.def,
        met = !!save.met[d.id],
        li = document.createElement('li'),
        im = new Image(),
        t = document.createElement('div'),
        h = document.createElement('h3'),
        k = document.createElement('small'),
        p = document.createElement('p');
      if (!met) li.className = 'new';
      im.alt = met ? `${d.name} the ${d.kind.toLowerCase()}` : 'Someone you haven’t met yet';
      im.src = portrait(d.id);
      h.textContent = met ? d.name : 'Not met yet';
      if (met) {
        k.textContent = d.kind;
        h.append(k);
      }
      p.textContent = met ? d.fact : `${d.hint}.`;
      t.append(h, p);
      if (met && d.at) {
        const b = document.createElement('button'),
          label = () => {
            b.textContent = f.state === 'with' ? 'Send home' : 'Bring along';
          };
        label();
        b.addEventListener('click', () => {
          if (f.state === 'with') {
            f.state = 'leaving';
            save.stay[d.id] = 1;
          } else {
            if (f.state === 'home')
              f.pos.set(me.pos.x - Math.sin(me.yaw) * 24, Math.min(me.pos.y, -2.5), me.pos.z - Math.cos(me.yaw) * 24);
            f.state = 'with';
            f.time = 0;
            f.vel.set(0, 0, 0);
            delete save.stay[d.id];
          }
          keep();
          tally();
          label();
          sound.click();
        });
        t.append(b);
      }
      const pic = document.createElement('figure');
      pic.append(im);
      li.append(pic, t);
      return li;
    }),
  );
}
$('start').addEventListener('click', begin);
for (const b of document.querySelectorAll('#tools button'))
  b.addEventListener('click', () => {
    if (!document.querySelector('dialog[open]')) $('sea').focus({ preventScroll: true });
  }); // so Space goes back to puffing
$('b-friends').addEventListener('click', () => {
  listFriends();
  open('friends');
});
$('b-hour').addEventListener('click', nextHour);
$('b-drift').addEventListener('click', () => {
  sound.click();
  setDrift(!G.drifting);
  if (G.drifting) say('He’ll swim by himself for a while. Steer whenever you want him back.', 4.5);
});
$('b-menu').addEventListener('click', () => {
  $('s-sound').checked = save.sound;
  $('s-music').checked = save.music;
  $('s-flip').checked = save.flip;
  $('together').hidden = !others.room;
  open('menu');
});
$('resume').addEventListener('click', () => $('menu').close());
$('s-sound').addEventListener('change', e => {
  save.sound = e.target.checked;
  sound.setOn(save.sound);
  keep();
});
$('s-music').addEventListener('change', e => {
  save.music = e.target.checked;
  sound.setTunes(save.music);
  keep();
});
$('s-flip').addEventListener('change', e => {
  save.flip = input.flip = e.target.checked;
  keep();
});
$('home').addEventListener('click', () => {
  $('menu').close();
  setDrift(false);
  fadeInto(goHome);
});
$('quit').addEventListener('click', () => {
  $('menu').close();
  setDrift(false);
  fadeInto(toTitle);
});
export function fadeInto(fn) {
  G.halfway = fn;
  G.fades = 1;
}
export function toTitle() {
  goHome();
  G.mode = 'title';
  body.classList.add('title');
  input.on = false;
  G.launch = 0;
  chase.intro = 0;
  for (const id of ['place', 'skips', 'card', 'tip']) $(id).classList.remove('on');
  pose();
  $('start').focus({ preventScroll: true });
}
export function goHome() {
  me.pos.set(W * Math.round(me.pos.x / W), -0.35, W * Math.round(me.pos.z / W) + 3);
  me.vel.set(0, 0, 0);
  me.drift.set(0, 0, 0);
  me.mode = 'water';
  me.yaw = me.frame = chase.yaw = 0;
  me.pitch = chase.pitch = 0;
  for (const f of crew()) f.pos.set(me.pos.x + f.def.at[0] * 1.5, -3, me.pos.z + 40);
  chase.at.set(me.pos.x, 1.4, me.pos.z - 6);
  showPlace('home', true);
}
export function shortcut(e) {
  if (document.querySelector('dialog[open]') || G.mode !== 'play') {
    if (
      G.mode === 'title' &&
      (e.code === 'Enter' || e.code === 'Space') &&
      document.activeElement !== $('start') &&
      !$('start').disabled
    )
      begin();
    return;
  }
  const go = {
    Escape: () => $('b-menu').click(),
    KeyP: () => $('b-photo').click(),
    KeyJ: () => $('b-friends').click(),
    Tab: null,
    KeyT: nextHour,
    KeyG: () => $('b-drift').click(),
    KeyM: () => {
      save.sound = !save.sound;
      sound.setOn(save.sound);
      keep();
      say(save.sound ? 'Sound on' : 'Sound off', 1.5);
    },
    KeyH: () => body.classList.toggle('bare'),
  }[e.code];
  if (go) {
    go();
    e.preventDefault();
  }
}
