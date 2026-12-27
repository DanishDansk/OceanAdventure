// The job board: what the lab, the park and the university want done this week.
import { IDS, estimate, known } from './id.js';
import { SITES, where } from './sites.js';
import { S } from './store.js';
import { TAGS, reading } from './tags.js';
import { DEEP, DEPTH } from './rov.js';

export const WHERE = { whaleshark: ['alley'], humpback: ['alley'], bottlenose: ['lagoon', 'gardens'], turtle: ['lagoon'], manta: ['bommie'], greatwhite: ['rocks'], sevengill: ['forest', 'rocks'], orca: ['bank'] };
export const PAIRS = { coral: ['gardens', 'fishers'], kelp: ['forest', 'flats'] };
// how deep the work is at a site: open water is dived in the top fifteen metres
export const depthOf = id => (SITES[id].blue ? 15 : Math.round(where(id).floor));
export const allowed = id => depthOf(id) <= S.cert + 1;
// work done from the boat, with nobody in the water
export const BOAT = { listen: 1, bait: 1, cast: 1, rov: 1 };
const pick = list => list[Math.floor(Math.random() * list.length)];

function photo(sp, site) {
  const i = IDS[sp],
    n = known(sp).length,
    need = sp === 'bottlenose' || sp === 'orca' ? 3 : 2;
  return { type: 'photo', sp, site, need, got: 0, pay: 120 * need + (SITES[site].blue ? 80 : 0), title: `Photo ID: ${i.name.toLowerCase()}s`, text: `${n ? `The catalogue holds ${n} so far.` : 'Nobody has catalogued them here yet.'} Bring back clear photographs of ${need} different animals. ${i.how}` };
}
function count(site) {
  const s = SITES[site];
  return { type: 'count', site, pay: 260, title: `Fish count at ${s.name}`, text: `Swim the 50 m tape and tally every fish within 2.5 m of it. ${s.zone === 'fished' ? 'The park wants numbers from outside the reserve to set against those inside.' : 'The park wants to know what ten years without fishing has done.'}` };
}
// fill the board for a new day, keeping what is still open
export function deal() {
  const sea = SITES[S.site].sea;
  if (!S.told.checkout) {
    S.jobs = [{ type: 'check', site: 'gardens', pay: 150, title: 'Check-out dive', text: 'Before any science, the dive officer wants to see you dive. Go down the line to the bottom, come back up slowly, wait out a three minute safety stop at five metres and climb aboard with at least 50 bar.' }];
    return;
  }
  const keepers = S.jobs.filter(j => !j.done && SITES[j.site].sea === sea && j.type !== 'check' && (j.type !== 'rescue' || j.day === S.day)),
    have = t => keepers.filter(j => j.type === t);
  if (!have('count').length) {
    const [a, b] = PAIRS[sea],
      na = S.counts.filter(c => c.site === a).length,
      nb = S.counts.filter(c => c.site === b).length;
    keepers.push(count(na <= nb ? a : b));
  }
  const kinds = Object.keys(IDS).filter(sp => IDS[sp].sea === sea);
  for (let tries = 0; have('photo').length < 3 && tries < 20; tries++) {
    const sp = pick(kinds);
    if (keepers.some(j => j.sp === sp)) continue;
    keepers.push(photo(sp, pick(WHERE[sp])));
  }
  // one job for each instrument you own
  const sites = Object.keys(SITES).filter(id => SITES[id].sea === sea),
    extra = (type, make) => {
      if (have(type).length) return;
      const j = make();
      if (j) keepers.push({ type, ...j });
    };
  if (S.kit.pole)
    extra('tag', () => {
      const sps = Object.keys(TAGS).filter(sp => IDS[sp].sea === sea && S.tags.filter(t => t.sp === sp && !t.off).length < 2);
      if (!sps.length) return null;
      const sp = pick(sps);
      return { sp, site: pick(WHERE[sp]), pay: 450, title: `Tag a ${IDS[sp].name.toLowerCase()}`, text: `The lab has sent one satellite tag. ${TAGS[sp].how} Photograph the animal first, so the track has a name.` };
    });
  if (S.kit.phone)
    extra('listen', () => {
      const site = pick(sites);
      return { site, pay: 180, title: `Listen at ${SITES[site].name}`, text: 'Hang the hydrophone under the boat, record half a minute and put a name to every noise in it.' };
    });
  if (S.kit.bruv)
    extra('bait', () => {
      const [a, b] = PAIRS[sea],
        site = S.drops.filter(d => d.site === a).length <= S.drops.filter(d => d.site === b).length ? a : b;
      return { site, pay: 240, title: `Baited camera at ${SITES[site].name}`, text: `Drop the camera on the bottom for an hour and read the tape for sharks. ${SITES[site].zone === 'fished' ? 'This reef is fished. An empty tape still counts.' : 'This reef is inside the reserve.'}` };
    });
  if (S.kit.ctd)
    extra('cast', () => {
      const site = pick(sites);
      return { site, pay: 200, title: `Water at ${SITES[site].name}`, text: 'Lower the CTD to read the water from top to bottom, then close a bottle for the DNA lab.' };
    });
  // the research ship lends its ROV, one dive at a time
  if (S.told.ship)
    extra('rov', () => {
      const what = S.rov.filter(r => r.sea === sea && r.what === 'fall').length <= S.rov.filter(r => r.sea === sea && r.what === 'vent').length ? 'fall' : 'vent';
      return { what, sea, deep: DEPTH[sea][what], site: S.site, pay: 520, title: `ROV dive to ${DEEP[what].name}`, text: what === 'fall' ? 'A dead whale lies on the deep sea floor offshore. Fly the robot to it and film what lives on the bones.' : 'Deeper still, hot water pours out of the sea bed. Fly the robot to the chimneys, film them, and take the temperature of the smoke.' };
    });
  // now and then somebody radios in an animal in trouble
  const call = S.radio !== S.day && S.day > 1;
  S.radio = S.day;
  if (sea === 'coral' && call && Math.random() < 0.25) keepers.push({ type: 'rescue', day: S.day, site: pick(['lagoon', 'gardens', 'fishers']), pay: 320, title: 'A turtle in a net', text: 'A fisherman has radioed in a green turtle tangled in a drifting piece of net. It cannot get up to breathe, and it will not last the day. Take the shears.' });
  S.jobs = keepers;
}
// the long jobs that run in the background, and pay once when they are done
export function milestones() {
  const out = [];
  for (const sp of Object.keys(IDS)) {
    const e = estimate(sp);
    if (!S.told['est-' + sp] && e.est && e.hi / e.lo < 2.2 && e.again >= 6) {
      S.told['est-' + sp] = S.day;
      S.funds += 900;
      out.push([`Population estimate: ${IDS[sp].name.toLowerCase()}s`, `Your resightings have narrowed it down: about ${e.est} animals use these waters (95% range ${e.lo} to ${e.hi}). The journal took the paper. Grant extended by $900.`]);
    }
  }
  for (const [sea, [a, b]] of Object.entries(PAIRS)) {
    const na = S.counts.filter(c => c.site === a).length,
      nb = S.counts.filter(c => c.site === b).length;
    if (!S.told['reserve-' + sea] && na >= 2 && nb >= 2) {
      S.told['reserve-' + sea] = S.day;
      S.funds += 700;
      out.push(['Reserve report', `Two counts inside the reserve and two outside: enough to compare. Open the Data page to see what your numbers say. The park paid $700 for the report.`]);
    }
  }
  for (const t of S.tags)
    if (!S.told['track-' + t.sp] && t.pts.length > 10) {
      S.told['track-' + t.sp] = S.day;
      S.funds += 800;
      out.push([`Tracking paper: ${IDS[t.sp].name.toLowerCase()}s`, `Ten days of positions from one animal. ${reading(t)} ${TAGS[t.sp].fact} The grant grew by $800.`]);
    }
  for (const [sea, [a, b]] of Object.entries(PAIRS)) {
    if (!S.told['sharks-' + sea] && S.drops.filter(d => d.site === a).length >= 2 && S.drops.filter(d => d.site === b).length >= 2) {
      S.told['sharks-' + sea] = S.day;
      S.funds += 600;
      out.push(['Shark survey', 'Two camera drops inside the reserve and two outside. Open the Data page to see how the two reefs compare. The park paid $600 for the survey.']);
    }
    if (!S.told['sound-' + sea] && S.heard.filter(h => SITES[h.site].sea === sea).length >= 4) {
      S.told['sound-' + sea] = S.day;
      S.funds += 400;
      out.push(['Soundscape report', 'Four recordings on this coast: enough for a first map of who calls where, and how much boat noise they call through. The university paid $400.']);
    }
  }
  if (!S.told.dna && S.casts.filter(c => c.ready <= S.day).length >= 2) {
    S.told.dna = S.day;
    S.funds += 400;
    out.push(['DNA survey', 'Two water samples sequenced. Set beside your counts and photographs, they show what divers miss. The lab paid $400 for the comparison.']);
  }
  // the dive officer clears you deeper once you have shown you can dive cleanly
  if (S.cert === 18 && S.clean >= 4) {
    S.cert = 30;
    S.clean = 0;
    out.push(['Cleared to 30 metres', 'Four clean dives in a row. The dive officer has signed you off for deeper work: The Drop-off and Seal Rocks are open to you.']);
  } else if (S.cert === 30 && S.clean >= 5) {
    S.cert = 40;
    S.clean = 0;
    out.push(['Cleared to 40 metres', 'That is as deep as a scientific diver goes on air. Below it, nitrogen makes fools of people.']);
  }
  if (!S.told.ship && S.dives >= 6) {
    S.told.ship = S.day;
    out.push(['Ship time', 'The university\u2019s research ship is working offshore this season, and its crew have offered you time on their ROV: a robot on a cable that can go two kilometres down. ROV dives will appear on the board.']);
  }
  if (!S.told.kelp && S.dives >= 5) {
    S.told.kelp = S.day;
    out.push(['A second station', 'The university has a boat on the Kelp coast and wants you there too. You can sail between the two from the Jobs page. The crossing takes the rest of the day.']);
  }
  return out;
}
