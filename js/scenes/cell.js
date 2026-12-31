// The cell around the portrait: a hewn stone doorway, an iron door on real hinges, a bolt, a key and a
// loose chain. One unit is half the width of the picture frame; z = 0 is the face of the wall and the
// photo stands at -DEEP. The photo itself is never drawn here or changed.
import { Geo, rng, mix, clamp, unit, add, sub, cross, M, I, T, RX, RY, RZ, TAU } from './engine.js?v=1';
import { m } from './relics.js?v=1';

export const DEEP = .42, HALF = .84;
const IRON = '#5d5852', STEEL = '#a59d92';
export const MATS = [m(2, '#9c8c78', 0, 1, { deep: .5, edge: .8 }), m(1, IRON, 1.5, 1, { deep: .5, edge: .7 }), m(0, IRON, .5, 1, { deep: .42, edge: .75 }), m(6, 'bg', 0, 1, { edge: .4 }), m(1, STEEL, 1.2, 1, { deep: .6 }), m(0, STEEL, 1.1, 1, { deep: .55 }), m(0, '#8a5a3e', .3, 1, { deep: .5 })];

// A hewn block: convex outline (anticlockwise), worn edges and a chiselled face
const hewn = (g, pts, r, z = 0) => {
  const n = pts.length, c = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / n), a = r() * .9 - .45, dir = [Math.cos(a), Math.sin(a), 0], tone = .62 + r() * .42;
  const inn = pts.map((p) => { const d = Math.hypot(c[0] - p[0], c[1] - p[1]), k = Math.min(.3, (.016 + r() * .012) / d); return [mix(p[0], c[0], k), mix(p[1], c[1], k), z + r() * .007]; });
  const mid = [c[0] + (r() - .5) * .06, c[1] + (r() - .5) * .04, z + .004 + r() * .009];
  pts.forEach((p, i) => {
    const j = (i + 1) % n, q = pts[j], f = z - .016;
    g.poly([[...p, -DEEP - .02], [...q, -DEEP - .02], [...q, f], [...p, f]], 0, { dir: [0, 0, 1], aux: [tone * .3, tone * .3, tone * .8, tone * .8] });
    g.poly([[...p, f], [...q, f], inn[j], inn[i]], 0, { dir, aux: tone });
    g.poly([inn[i], inn[j], mid], 0, { dir, aux: tone });
  });
};
const rivet = (g, x, y, z, r = .017) => g.put(M(T(x, y, z), RX(Math.PI / 2))).lathe([[r, 0], [r * .86, r * .5], [r * .45, r * .8], [0, r * .88]], { seg: 10, mat: 2 }).put(I);

// hy: half the height of the frame
export const doorway = (hy) => {
  const g = new Geo(), r = rng(11), a = HALF, top = hy - .15, rise = .2, R = (a * a + rise * rise) / (2 * rise), cy = top - R, spring = top - rise, foot = -hy + .13;
  const arc = (x) => cy + Math.sqrt(R * R - x * x);

  /* the wall */
  const jamb = [foot, -.66, -.27, .02, .4, spring];
  for (let i = 1; i < jamb.length; i++) [-1, 1].forEach((s) => { // worn a little out of line, like old masonry
    const y0 = jamb[i - 1] + (i > 1 ? s * .035 : 0), y1 = jamb[i] + (i < jamb.length - 1 ? s * .035 : 0), x = [s * a, s];
    hewn(g, s < 0 ? [[x[1], y0], [x[0], y0], [x[0], y1], [x[1], y1]] : [[x[0], y0], [x[1], y0], [x[1], y1], [x[0], y1]], r);
  });
  const N = 9, ray = Array.from({ length: N + 1 }, (_, i) => { // joints fan out from the arch
    const x = -a + 2 * a * i / N, y = arc(x), d = [x / R * 2.4, (y - cy) / R];
    const k = Math.min(d[0] ? ((d[0] > 0 ? 1 : -1) - x) / d[0] : 9, (hy - y) / d[1]);
    return { in: [x, y], out: i % N ? [x + d[0] * k, y + d[1] * k] : [Math.sign(x), y] };
  });
  for (let i = 0; i < N; i++) {
    const p = ray[i], q = ray[i + 1], corner = Math.abs(p.out[1] - hy) > 1e-6 !== Math.abs(q.out[1] - hy) > 1e-6 ? [[Math.sign(p.in[0] + q.in[0]), hy]] : [];
    hewn(g, [p.in, q.in, q.out, ...corner, p.out], r, i === 4 ? .03 : 0);
  }
  [[-1, -.42], [-.42, .3], [.3, 1]].forEach(([x0, x1]) => hewn(g, [[x0, -hy], [x1, -hy], [x1, foot], [x0, foot]], r, .02));
  // iron let into the stone: hinge pins on the left, the keep and a ring on the right
  const hinges = [.52, -.5], lockY = -.5;
  hinges.forEach((y) => { g.put(T(-a - .055, y, .03)).box(.1, .1, .03, 2).put(I); rivet(g, -a - .075, y + .025, .045, .012); rivet(g, -a - .075, y - .025, .045, .012); });
  g.put(T(a + .055, lockY, .03)).box(.085, .2, .035, 2).put(T(a + .012, lockY, .032)).box(.03, .075, .05, 3).put(I);
  [.075, -.075].forEach((y) => rivet(g, a + .06, lockY + y, .047, .012));
  const ring = [a + .075, lockY + .34, .06];
  g.put(M(T(...ring), T(0, 0, -.03))).box(.05, .05, .04, 2).put(M(T(...ring), T(0, -.035, 0), RX(Math.PI / 2 - .25))).ringOf(.04, .009, { seg: 20, mat: 2 }).put(I);
  const wall = g.part();

  /* the door: x runs from the hinge pin to the lock, y as in the frame */
  const w = 2 * a - .02, X = (x) => x + a, low = foot + .03, bars = [-.575, -.215, .215, .575], shade = [];
  const post = (x, y0, y1, r0) => shade.push([[x, y0, 0], [x, y1, 0], r0]);
  [.035, w - .035].forEach((x) => { const y1 = arc(clamp(x - a, -a + .02, a - .02)) - .02; g.put(T(x, (low + y1) / 2, 0)).box(.07, y1 - low, .055, 2); post(x, low, y1, .035); });
  for (let i = 0; i < 12; i++) {
    const x0 = -a + .02 + (2 * a - .05) * i / 12, x1 = -a + .02 + (2 * a - .05) * (i + 1) / 12, y0 = arc(x0) - .045, y1 = arc(x1) - .045;
    g.put(M(T(X((x0 + x1) / 2), (y0 + y1) / 2, 0), RZ(Math.atan2(y1 - y0, x1 - x0)))).box(Math.hypot(x1 - x0, y1 - y0) + .012, .07, .055, 2);
    shade.push([[X(x0), y0, 0], [X(x1), y1, 0], .035]);
  }
  g.put(I);
  bars.forEach((x, i) => {
    const y1 = arc(x) - .05, path = Array.from({ length: 9 }, (_, k) => [X(x) + Math.sin(k * 1.7 + i * 2.1) * .0035, mix(low + .03, y1, k / 8), 0]);
    g.tube(path, .027, { sides: 12, mat: 1, caps: false });
    [lockY + .085, lockY - .085, low + .16, y1 - .02].forEach((y) => g.put(T(X(x), y, 0)).ringOf(.027, .012, { seg: 18, sides: 6, mat: 2 }).put(I));
    post(X(x), low, y1, .029);
  });
  const rail = (y, h) => { g.put(T(w / 2, y, .036)).box(w - .05, h, .02, 2).put(I); [.035, ...bars.map(X)].forEach((x) => rivet(g, x, y, .046)); shade.push([[0, y, .03], [w, y, .03], h / 2]); };
  rail(lockY, .1); rail(low + .07, .13);
  hinges.forEach((y, i) => { // knuckle and strap
    g.put(T(0, y - .075, .03)).lathe([[0, 0], [.034, 0], [.034, .15], [0, .15]], { seg: 16, mat: 1 }).put(T(0, y + .083, .03)).ball(.026, { rings: 8, seg: 14, mat: 2 }).put(I);
    if (i) return;
    g.poly([[0, y - .042, .052], [.3, y - .024, .052], [.3, y + .024, .052], [0, y + .042, .052]], 2, { dir: [1, 0, 0] }).poly([[.3, y - .024, .052], [.335, y - .042, .052], [.41, y, .052], [.335, y + .042, .052], [.3, y + .024, .052]], 2, { dir: [1, 0, 0] });
    rivet(g, .1, y, .052); rivet(g, X(bars[0]) - .01, y, .052); shade.push([[0, y, .05], [.38, y, .05], .036]);
  });
  // lock case with its keyhole
  const lock = [w - .15, lockY, .1];
  g.put(T(lock[0], lock[1], .045)).box(.27, .33, .03, 2).put(T(lock[0], lock[1], .075)).box(.21, .27, .055, 1, { taper: .97 }).put(I);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => rivet(g, lock[0] + x * .118, lock[1] + y * .148, .06, .012));
  g.put(M(T(lock[0], lock[1], .102), RX(Math.PI / 2))).lathe([[.052, 0], [.052, .006], [.042, .012], [0, .012]], { seg: 26, mat: 5 }).put(I);
  g.put(M(T(lock[0], lock[1] + .008, .1145), RX(Math.PI / 2))).lathe([[.013, 0], [0, .001]], { seg: 14, mat: 3 }).put(I);
  g.poly([[lock[0] - .006, lock[1], .1155], [lock[0] - .011, lock[1] - .034, .1155], [lock[0] + .011, lock[1] - .034, .1155], [lock[0] + .006, lock[1], .1155]], 3);
  shade.push([[lock[0], lock[1] - .16, .06], [lock[0], lock[1] + .16, .06], .135]);
  const eye = [lock[0] - .02, lock[1] + .24, .06]; // where the chain is made fast
  g.put(M(T(...eye), T(.055, .02, -.03))).box(.05, .05, .05, 2).put(M(T(eye[0] + .055, eye[1] - .015, eye[2]), RY(.4))).ringOf(.036, .009, { seg: 18, mat: 2 }).put(I);
  const door = g.part();

  g.box(.17, .06, .036, 4); const bolt = g.part();
  // the key points along -z, bow towards the reader
  g.put(RX(Math.PI / 2)).lathe([[0, 0], [.013, .004], [.013, .24], [.021, .25], [.021, .265], [.013, .275], [.013, .3]], { seg: 14, mat: 4 }).put(I);
  [0, 1, 2].forEach((k) => { const q = k * TAU / 3 + Math.PI; g.put(M(T(Math.sin(q) * .037, Math.cos(q) * .037, .37), RX(Math.PI / 2))).ringOf(.03, .0095, { seg: 20, mat: 5 }); });
  g.put(T(0, 0, .32)).box(.022, .05, .018, 5).put(T(0, -.03, .035)).box(.01, .045, .05, 5).put(I);
  const key = g.part();
  // one link, along y
  const L = .062, link = Array.from({ length: 21 }, (_, i) => { const q = i * TAU / 20; return [Math.cos(q) * .019, Math.sin(q) * .019 + Math.sign(Math.round(Math.sin(q) * 1e6)) * (L / 2 - .012), 0]; });
  g.tube(link, .0072, { sides: 7, mat: 1, caps: false }); const chain = g.part();
  // the opening, for its shadow
  const hole = [[-a, foot], [a, foot], ...Array.from({ length: 13 }, (_, i) => { const x = a - 2 * a * i / 12; return [x, arc(x)]; })];
  return { geo: g, wall, door, bolt, key, chain, w, L, lock, eye, ring: add(ring, [0, -.075, 0]), shade, hole, pin: [-a, 0, .0], foot };
};
// Matrix for a link hanging from p to q, every other one turned
export const hang = (p, q, i) => {
  const y = unit(sub(q, p)), x = unit(cross(y, i % 2 ? [.25, 0, 1] : [1, 0, -.25])), z = cross(x, y);
  return [x[0], x[1], x[2], 0, y[0], y[1], y[2], 0, z[0], z[1], z[2], 0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1];
};
// Off-centre camera: the face of the wall always fits the frame, and what is deeper slides behind it.
// pad: how far the canvas reaches past the frame [left, right, top, bottom]; e: where the reader's eye is.
export const camera = (hy, pad, e, D = 8.5) => {
  const uw = 2 + pad[0] + pad[1], uh = 2 * hy + pad[2] + pad[3], x0 = (pad[0] - pad[1]) / uw, y0 = (pad[3] - pad[2]) / uh;
  const n = 2, f = 14, fx = 2 * D / uw, fy = 2 * D / uh;
  return { eye: [e[0], e[1], D], far: f, D, V: T(-e[0], -e[1], -D), P: [fx, 0, 0, 0, 0, fy, 0, 0, -x0 - e[0] * 2 / uw, -y0 - e[1] * 2 / uh, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0] };
};
