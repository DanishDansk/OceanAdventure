// The logbook: everything there is to see out there, and what you have seen so far.
import { SPECIES } from './species.js';
import { KNOWN } from './traffic.js';
import { FISH } from './life.js';
import { PLACES } from './encounters.js';
import { $, met, open } from './state.js';

const PEOPLE = ['dinghy', 'diver', 'yacht', 'trawler', 'research', 'cargo', 'brig', 'submarine', 'submersible', 'wreck'],
  WILD = ['turtle', 'manta', 'sealion', 'seal', 'walrus', 'bear', 'jelly', 'atolla', 'squid', 'snailfish', 'gull'];
// each page: its heading, then name, fact, whether you have seen it, and what to say if you have not
const pages = () => [
  ['Sharks, whales and dolphins', SPECIES.filter(s => s.kind !== 'extinct').map(s => [s.name, s.fact, met.has(s.id), 'You have not met this one in the sea yet.'])],
  ['Giants of the past', SPECIES.filter(s => s.kind === 'extinct').map(s => [open.has(s.id) ? s.name : 'Not found yet', s.fact, open.has(s.id), 'Find its fossil on the deep sea floor. The arrow at the bottom of the screen points to the nearest one.'])],
  ['Schools of fish', Object.entries(FISH).map(([id, f]) => [f.name, f.fact, met.has('~' + id), 'Swim up to a school of them and look at it.'])],
  ['Other sea life', WILD.map(id => [KNOWN[id][0], KNOWN[id][1], met.has('+' + id), 'You have not come across it yet.'])],
  ['People and ships', PEOPLE.map(id => [KNOWN[id][0], KNOWN[id][1], met.has('+' + id), 'You have not come across it yet.'])],
  ['Places and events', Object.entries(PLACES).map(([id, p]) => [p[0], p[1], met.has('!' + id), p[2]])],
];
export function logbook() {
  const body = $('logbody'),
    say = (head, text) => {
      const b = document.createElement('b');
      b.textContent = head;
      $('logfact').replaceChildren(b, text);
    };
  body.textContent = '';
  let seen = 0,
    all = 0;
  for (const [head, list] of pages()) {
    const h = document.createElement('h3'),
      n = document.createElement('small'),
      ul = document.createElement('ul');
    n.textContent = `${list.filter(e => e[2]).length} of ${list.length}`;
    h.append(head, n);
    for (const [name, fact, got, hint] of list) {
      const li = document.createElement('li'),
        b = document.createElement('button');
      b.textContent = name;
      if (!got) b.className = 'no';
      b.onclick = () => say(name, got ? fact : hint);
      li.append(b);
      ul.append(li);
      all++;
      if (got) seen++;
    }
    body.append(h, ul);
  }
  $('logsum').textContent = `You have seen ${seen} of ${all} things. Tap a name to read about it.`;
  say(seen ? 'Keep exploring' : 'Nothing yet', seen ? 'Names in a dim outline are still out there to find.' : 'Swim up to an animal, a ship or a school of fish and keep it in view for a moment. It is written down here.');
  $('log').showModal();
}
$('logshut').onclick = () => $('log').close();
