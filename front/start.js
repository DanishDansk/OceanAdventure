// The start screen: choose a game, run it in a frame of its own, and come back here to switch.
const GAMES = { 'play-puddle': ['puddle', 'puddle/index.html', 'Puddle at Sea'], 'play-deep-time': ['deep', 'deep.html', 'Deep Time'], 'play-field-season': ['field', 'field.html', 'Field Season'] },
  body = document.body,
  choose = document.getElementById('choose');
let frame = null, // the running game
  now = '',
  room = null,
  state = null, // asks the running game where it had got to
  kept = null, // where it was before this page was swapped for a newer version
  timer = 0;

// A game in a frame cannot reach the page's own features, so they are passed on from here.
const wrap = {
  room(r) {
    const mine = frame;
    room = r;
    return {
      presence: p => (mine === frame ? r.presence(p) : null),
      onPeers: (a, b) => r.onPeers(x => mine === frame && a(x), x => mine === frame && b?.(x)),
    };
  },
  // a file made inside the frame has to become one of this page's own
  downloads: d => ({ save: o => d.save({ ...o, data: o.data?.size >= 0 ? new Blob([o.data], { type: o.data.type }) : o.data }) }),
};
window.bridge = {
  async use(name) {
    const it = (await window.claude?.use?.(name)) ?? null;
    return it && wrap[name] ? wrap[name](it) : it;
  },
  hot: {
    snapshot: f => (state = f),
    ready(go) {
      const k = kept;
      kept = null;
      go(k ?? {});
    },
  },
};

function show() {
  clearTimeout(timer);
  body.classList.add('playing');
  document.getElementById('back')?.remove();
  frame?.focus();
  frame?.contentWindow?.focus();
}
function open(key) {
  if (key === now) return;
  close();
  const [id, src, name] = GAMES[key];
  now = key;
  body.classList.add('going');
  for (const a of choose.querySelectorAll('a')) a.classList.toggle('on', a.id === id);
  choose.querySelector('.on .play').textContent = 'Loading';
  const f = (frame = document.createElement('iframe'));
  f.title = name;
  f.allow = 'autoplay; fullscreen; gamepad';
  f.src = src;
  body.append(f);
  // if a game cannot start, there is still a way back
  timer = setTimeout(() => {
    if (body.classList.contains('playing')) return;
    const b = document.createElement('button');
    b.id = 'back';
    b.textContent = 'Back to both games';
    b.onclick = leave;
    body.append(b);
  }, 9000);
}
function close() {
  clearTimeout(timer);
  document.getElementById('back')?.remove();
  if (!frame) return;
  frame.remove();
  frame = state = null;
  now = '';
  try {
    room?.presence({ swim: null })?.catch?.(() => {});
  } catch {
    /* not connected */
  }
  room = null;
  body.classList.remove('going', 'playing');
  for (const [id, , name] of Object.values(GAMES)) {
    const a = document.getElementById(id);
    a.classList.remove('on');
    a.querySelector('.play').textContent = `Play ${name.replace(' at Sea', '')}`;
  }
}
const leave = () => {
  const was = now && GAMES[now][0];
  location.hash = '';
  close();
  if (was) document.getElementById(was).focus({ preventScroll: true });
};
const route = () => {
  const key = location.hash.slice(1);
  GAMES[key] ? open(key) : close();
};
for (const [key, [id]] of Object.entries(GAMES))
  document.getElementById(id).addEventListener('click', e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    location.hash = key;
    open(key);
  });
addEventListener('hashchange', route);
addEventListener('message', e => {
  if (!frame || e.source !== frame.contentWindow) return;
  if (e.data === 'ready') show();
  else if (e.data === 'switch') leave();
});

const begin = d => {
  kept = d?.game ?? null;
  if (d?.now && GAMES[d.now]) {
    if (location.hash.slice(1) !== d.now) location.hash = d.now;
    open(d.now);
  } else route();
};
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ now, game: state?.() ?? null }));
if (hot?.ready) hot.ready(begin);
else begin(hot?.data);
