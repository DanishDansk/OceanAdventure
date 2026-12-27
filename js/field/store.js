// What the field season remembers on this device. It has its own save, apart from the other two games.
export const KEY = 'field-season';
const fresh = () => ({
  day: 1,
  part: 0, // 0 morning, 1 midday, 2 afternoon: three dives fit in a day
  funds: 1500,
  cert: 18, // the deepest you are cleared to dive, in metres
  clean: 0, // clean dives since the last step up
  dives: 0,
  log: [], // the dive log, newest first
  kit: {}, // what you have bought
  gas: 0.21, // share of oxygen in the tank
  cat: {}, // the photo catalogue: for each kind of animal, a list of known individuals
  counts: [], // fish counts
  jobs: [],
  told: {}, // tips and notes already shown
  tis: null, // nitrogen left in the body from the last dive of the day
  site: 'lagoon',
  clock: 3, // how fast the dive computer's clock runs
  mute: false,
  feel: 1,
  flip: false,
  quality: 'auto',
  reads: 0, // photo matches made, and how many the second reader agreed with
  right: 0,
  serial: 1,
  tags: [], // satellite tags and the tracks they have sent
  heard: [], // hydrophone sessions
  drops: [], // baited camera drops
  casts: [], // CTD casts and their DNA samples
  inbox: [], // what came in overnight
  rov: [], // ROV dives
  saved: 0, // animals cut out of nets
  radio: 0, // the last day a call for help could have come in
});
export const S = (() => {
  try {
    return { ...fresh(), ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return fresh();
  }
})();
export const keep = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(S));
  } catch {
    // The pictures in the catalogue are the heavy part. If the device is full, let the oldest ones go.
    for (const list of Object.values(S.cat)) for (const a of list.slice(0, Math.ceil(list.length / 2))) a.img = '';
    try {
      localStorage.setItem(KEY, JSON.stringify(S));
    } catch {
      /* private window: nothing is kept */
    }
  }
};
export const reset = () => {
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, fresh());
  keep();
};
export const PARTS = ['morning', 'midday', 'afternoon'];
export const money = n => (n < 0 ? '-$' : '$') + Math.abs(Math.round(n)).toLocaleString('en-US');
export const $ = id => document.getElementById(id);
// a small element, for the lists and cards
export function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
