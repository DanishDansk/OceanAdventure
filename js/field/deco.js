// The dive computer's arithmetic: how much nitrogen a diver's body has taken up, and what that allows.
// This is the Bühlmann ZH-L16C model, the one most real dive computers run, with a gradient factor of 0.85
// for a margin of safety. Sixteen imaginary "tissues" soak up nitrogen at different speeds, from 5 minutes to 635.
export const SURFACE = 1.013, // bar
  PER_M = 0.1006, // bar for each metre of sea water
  VAPOUR = 0.0627, // water vapour in the lungs, bar
  GF = 0.85;
// half-time in minutes, then a (bar) and b, for nitrogen
const ZHL = [
  [5, 1.1696, 0.5578], [8, 1.0, 0.6514], [12.5, 0.8618, 0.7222], [18.5, 0.7562, 0.7825], [27, 0.62, 0.8126], [38.3, 0.5043, 0.8434], [54.3, 0.441, 0.8693], [77, 0.4, 0.891],
  [109, 0.375, 0.9092], [146, 0.35, 0.9222], [187, 0.3295, 0.9319], [239, 0.3065, 0.9403], [305, 0.2835, 0.9477], [390, 0.261, 0.9544], [498, 0.248, 0.9602], [635, 0.2327, 0.9653],
];
export const pressure = depth => SURFACE + Math.max(depth, 0) * PER_M;
const breathed = (depth, o2) => (pressure(depth) - VAPOUR) * (1 - o2);

export class Tissues {
  constructor() {
    this.p = ZHL.map(() => breathed(0, 0.21));
  }
  // minutes at a depth, breathing a gas with this share of oxygen
  soak(depth, mins, o2 = 0.21) {
    const pin = breathed(depth, o2);
    for (let i = 0; i < 16; i++) this.p[i] += (pin - this.p[i]) * (1 - 2 ** (-mins / ZHL[i][0]));
  }
  // the shallowest depth it is safe to come up to right now, in metres. 0 means the surface is open
  ceiling() {
    let most = 0;
    for (let i = 0; i < 16; i++) {
      const [, a, b] = ZHL[i],
        tol = (this.p[i] - a * GF) / (GF / b + 1 - GF);
      most = Math.max(most, (tol - SURFACE) / PER_M);
    }
    return most;
  }
  // minutes that can still be spent at this depth before a stop on the way up becomes necessary
  noStop(depth, o2 = 0.21) {
    if (this.ceiling() > 0) return 0;
    const pin = breathed(depth, o2);
    let least = 999;
    for (let i = 0; i < 16; i++) {
      const [ht, a, b] = ZHL[i],
        limit = SURFACE * (GF / b + 1 - GF) + a * GF; // the most this tissue may hold and still surface
      if (pin > limit && this.p[i] < limit) least = Math.min(least, (-ht / Math.LN2) * Math.log((pin - limit) / (pin - this.p[i])));
    }
    return least;
  }
  // how full the fullest tissue is, 0 to 1, for the bar on the computer
  load() {
    let most = 0;
    for (let i = 0; i < 16; i++) {
      const [, a, b] = ZHL[i],
        limit = SURFACE * (GF / b + 1 - GF) + a * GF,
        rest = breathed(0, 0.21);
      most = Math.max(most, (this.p[i] - rest) / (limit - rest));
    }
    return most;
  }
}
// the deepest a gas may be breathed before its oxygen becomes a danger (1.4 bar of oxygen)
export const deepest = o2 => (1.4 / o2 - SURFACE) / PER_M;
