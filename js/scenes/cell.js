// The cell around the portrait: a hewn stone doorway, an iron door on real hinges, a bolt, a key and a
// loose chain. One unit is half the width of the picture frame; z = 0 is the face of the wall and the
// photo stands at -DEEP. The photo itself is never drawn here or changed.
import { Geo, rng, mix, clamp, unit, add, sub, cross, M, I, T, RX, RY, RZ, TAU } from './engine.js?v=4';

export const DEEP = .42, HALF = .84;
// 0 stone, 1 and 2 iron, 3 the dark of the keyhole, 4 and 5 worn steel
const iron = { tint: [.34, .345, .36], metal: .9, rough: .74, size: 1.7, bump: 1.1, kind: 1 }, steel = { tint: [1.05, 1.02, 1], metal: 1, rough: .56, size: 2.6, bump: .8, kind: 1 };
export const MATS = [{ tint: [.6, .6, .63], rough: 1, bump: 1.5, kind: 0 }, iron, iron, { tint: [.004, .004, .004], rough: 1 }, steel, steel];

// Where each block lies in img/stone.webp (left, top, right, bottom, in 700ths): a block of the wall wears one of these
const ROCKS = [[100, 8, 325, 137], [335, 8, 541, 137], [35, 148, 193, 280], [201, 148, 461, 280], [469, 148, 587, 280], [15, 290, 262, 424], [269, 290, 398, 424], [404, 290, 698, 424], [2, 435, 214, 564], [221, 434, 521, 564], [529, 435, 660, 564], [8, 574, 127, 697], [134, 573, 358, 697], [367, 574, 446, 697], [455, 573, 697, 697]];
const lump = (x, y) => Math.sin(x * 11.3 + Math.sin(y * 7.1) * 1.7) * Math.sin(y * 12.7 + Math.sin(x * 8.3) * 1.3);
// A hewn block: outline (any star-shaped polygon), rounded and slightly crooked edges, an uneven face. `up` turns its surface.
const hewn = (g, pts, r, z = 0, up = 0) => {
  const n = pts.length, c = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / n), co = Math.cos(up), si = Math.sin(up), seed = r() * 40, tone = .78 + r() * .22, lip = .026;
  const rim = [];
  pts.forEach((p, i) => { const q = pts[(i + 1) % n], l = Math.hypot(q[0] - p[0], q[1] - p[1]), k = Math.max(1, Math.round(l / .03)); for (let s = 0; s < k; s++) rim.push([mix(p[0], q[0], s / k), mix(p[1], q[1], s / k)]); });
  const loc = ([x, y]) => [(x - c[0]) * co + (y - c[1]) * si, (y - c[1]) * co - (x - c[0]) * si], L = rim.map(loc), box = [0, 1].map((k) => [Math.min(...L.map((p) => p[k])), Math.max(...L.map((p) => p[k]))]);
  let [w, h] = box.map(([a, b]) => b - a), tall = h > w * 1.15; if (tall) [w, h] = [h, w];
  const fit = ROCKS.map((q) => [Math.abs(Math.log((q[2] - q[0]) / (q[3] - q[1]) / (w / h))) + r() * .5, q]).sort((a, b) => a[0] - b[0])[0][1], mir = r() < .5;
  const uv = (p) => { const q = loc(p); let s = (q[0] - box[0][0]) / (box[0][1] - box[0][0]), v = (q[1] - box[1][0]) / (box[1][1] - box[1][0]); if (tall) [s, v] = [v, 1 - s]; if (mir) s = 1 - s; return [mix(fit[0], fit[2], s) / 700, 1 - mix(fit[3], fit[1], v) / 700]; };
  const rings = [0, .02, .045, .08, .14, .24, .38, .56, .76, 1], V = [], K = rim.length;
  rings.forEach((t) => rim.forEach((p) => {
    const d = Math.hypot(c[0] - p[0], c[1] - p[1]), e = t * d, out = .0035 - .004 * lump(p[0] * 3 + seed, p[1] * 3), k = Math.max(0, t + (out / d) * (1 - t)), x = mix(p[0], c[0], k), y = mix(p[1], c[1], k), o = 1 - Math.min(1, e / lip);
    V.push({ p: [x, y, z - lip * (1 - Math.sqrt(Math.max(0, 1 - o * o))) + (lump(x + seed, y) * .007 + lump(x * 2.7, y * 2.7 + seed) * .0035) * (1 - o)], n: [0, 0, 0], a: tone * mix(1, .4, o * o) });
  }));
  const tri = [];
  for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < K; i++) { const a = j * K + i, b = j * K + (i + 1) % K; tri.push([a, b, b + K], [a, b + K, a + K]); }
  tri.forEach((f) => { const [a, b, d] = f.map((i) => V[i].p), m = cross(sub(b, a), sub(d, a)); f.forEach((i) => { V[i].n = add(V[i].n, m); }); });
  const base = g.n; V.forEach((q) => { const m = unit(q.n); g.vert(q.p, m[2] || m[0] || m[1] ? m : [0, 0, 1], ...uv(q.p), 0, q.a); });
  tri.forEach((f) => g.i.push(...f.map((i) => i + base)));
  let len = r(); // the sides, seen in the thickness of the doorway
  for (let i = 0; i < K; i++) {
    const p = V[i].p, q = V[(i + 1) % K].p, l = Math.hypot(q[0] - p[0], q[1] - p[1]), m = [(q[1] - p[1]) / (l || 1), (p[0] - q[0]) / (l || 1), 0], v0 = fit[1] / 700;
    const ids = [[p, p[2], len, .45], [q, q[2], len + l, .45], [q, -DEEP * .5, len + l, .8], [p, -DEEP * .5, len, .8], [q, -DEEP - .02, len + l, .3], [p, -DEEP - .02, len, .3]].map(([s, zz, u, a]) => g.vert([s[0], s[1], zz], m, u * .62, 1 - v0 + zz * .4, 0, a * tone));
    g.quad(ids[0], ids[1], ids[2], ids[3]); g.quad(ids[3], ids[2], ids[4], ids[5]); len += l;
  }
};
// A flat bar with rounded edges along a curve in the plane of the door
const beam = (g, pts, h, d, mat, e = .008) => {
  const ring = [], n = pts.length - 1; let len = 0;
  [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]].forEach(([x, y, q]) => { for (let i = 0; i <= 3; i++) { const a = (q + i / 3) * TAU / 4; ring.push([x * (h / 2 - e) + Math.cos(a) * e, y * (d / 2 - e) + Math.sin(a) * e, Math.cos(a), Math.sin(a)]); } });
  ring.push(ring[0]); const base = g.n, K = ring.length;
  pts.forEach((p, j) => {
    const a = pts[Math.max(0, j - 1)], b = pts[Math.min(n, j + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), N = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]; let round = 0;
    if (j) len += Math.hypot(p[0] - pts[j - 1][0], p[1] - pts[j - 1][1]);
    ring.forEach(([u, v, nu, nv], i) => { if (i) round += Math.hypot(u - ring[i - 1][0], v - ring[i - 1][1]); g.vert([p[0] + N[0] * u, p[1] + N[1] * u, v], [N[0] * nu, N[1] * nu, nv], len, round, mat); });
  });
  for (let j = 0; j < n; j++) for (let i = 0; i < K - 1; i++) { const o = base + j * K + i; g.quad(o, o + 1, o + K + 1, o + K); }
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
    const bow = [1, 2, 3].map((s) => { const x = mix(p.in[0], q.in[0], s / 4); return [x, arc(x)]; }), mx = (p.in[0] + q.in[0]) / 2;
    hewn(g, [p.in, ...bow, q.in, q.out, ...corner, p.out], r, i === 4 ? .03 : 0, -Math.asin(clamp(mx / R * 1.6, -1, 1)));
  }
  [[-1, -.42], [-.42, .3], [.3, 1]].forEach(([x0, x1]) => hewn(g, [[x0, -hy], [x1, -hy], [x1, foot], [x0, foot]], r, .02));
  // iron let into the stone: hinge pins on the left, the keep and a ring on the right
  const hinges = [.52, -.5], lockY = -.5;
  hinges.forEach((y) => { g.put(T(-a - .055, y, .03)).slab(.1, .1, .03, 2).put(I); rivet(g, -a - .075, y + .025, .045, .012); rivet(g, -a - .075, y - .025, .045, .012); });
  g.put(T(a + .055, lockY, .03)).slab(.085, .2, .035, 2).put(T(a + .012, lockY, .032)).slab(.03, .075, .05, 3).put(I);
  [.075, -.075].forEach((y) => rivet(g, a + .06, lockY + y, .047, .012));
  const ring = [a + .075, lockY + .34, .06];
  g.put(M(T(...ring), T(0, 0, -.03))).slab(.05, .05, .04, 2).put(M(T(...ring), T(0, -.035, 0), RX(Math.PI / 2 - .25))).ringOf(.04, .009, { seg: 20, mat: 2 }).put(I);
  const wall = g.part();

  /* the door: x runs from the hinge pin to the lock, y as in the frame */
  const w = 2 * a - .02, X = (x) => x + a, low = foot + .03, bars = [-.575, -.215, .215, .575], shade = [];
  const post = (x, y0, y1, r0) => shade.push([[x, y0, 0], [x, y1, 0], r0]);
  [.035, w - .035].forEach((x) => { const y1 = arc(clamp(x - a, -a + .02, a - .02)) - .02; g.put(T(x, (low + y1) / 2, 0)).slab(.07, y1 - low, .055, 2); post(x, low, y1, .035); });
  for (let i = 0; i < 12; i++) {
    const x0 = -a + .02 + (2 * a - .05) * i / 12, x1 = -a + .02 + (2 * a - .05) * (i + 1) / 12, y0 = arc(x0) - .045, y1 = arc(x1) - .045;
    shade.push([[X(x0), y0, 0], [X(x1), y1, 0], .035]);
  }
  g.put(I); beam(g, Array.from({ length: 41 }, (_, i) => { const x = -a + .02 + (2 * a - .05) * i / 40; return [X(x), arc(x) - .045]; }), .07, .055, 2);
  bars.forEach((x, i) => {
    const y1 = arc(x) - .05, path = Array.from({ length: 25 }, (_, k) => [X(x) + Math.sin(k * .57 + i * 2.1) * .0022, mix(low + .03, y1, k / 24), 0]);
    g.tube(path, (q) => .027 + Math.sin(q * 23 + i * 2) * .0007, { sides: 20, mat: 1, caps: false });
    [lockY + .085, lockY - .085, low + .16, y1 - .02].forEach((y) => g.put(T(X(x), y, 0)).ringOf(.027, .012, { seg: 18, sides: 6, mat: 2 }).put(I));
    post(X(x), low, y1, .029);
  });
  const rail = (y, h) => { g.put(T(w / 2, y, .036)).slab(w - .05, h, .02, 2).put(I); [.035, ...bars.map(X)].forEach((x) => rivet(g, x, y, .046)); shade.push([[0, y, .03], [w, y, .03], h / 2]); };
  rail(lockY, .1); rail(low + .07, .13);
  hinges.forEach((y, i) => { // knuckle and strap
    g.put(T(0, y - .075, .03)).lathe([[0, 0], [.034, 0], [.034, .15], [0, .15]], { seg: 16, mat: 1 }).put(T(0, y + .083, .03)).ball(.026, { rings: 8, seg: 14, mat: 2 }).put(I);
    if (i) return;
    g.put(T(.17, y, .044)).slab(.34, .078, .016, 2).put(M(T(.345, y, .036), RX(Math.PI / 2))).lathe([[.054, 0], [.054, .01], [.047, .017], [0, .018]], { seg: 24, mat: 2 }).put(I);
    rivet(g, .1, y, .052); rivet(g, X(bars[0]) - .01, y, .052); shade.push([[0, y, .05], [.38, y, .05], .036]);
  });
  // lock case with its keyhole
  const lock = [w - .15, lockY, .1];
  g.put(T(lock[0], lock[1], .045)).slab(.27, .33, .03, 2).put(T(lock[0], lock[1], .075)).slab(.21, .27, .055, 1, { edge: .014 }).put(I);
  [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([x, y]) => rivet(g, lock[0] + x * .118, lock[1] + y * .148, .06, .012));
  g.put(M(T(lock[0], lock[1], .102), RX(Math.PI / 2))).lathe([[.052, 0], [.052, .006], [.042, .012], [0, .012]], { seg: 26, mat: 5 }).put(I);
  g.put(M(T(lock[0], lock[1] + .008, .1145), RX(Math.PI / 2))).lathe([[.013, 0], [0, .001]], { seg: 14, mat: 3 }).put(I);
  g.poly([[lock[0] - .006, lock[1], .1155], [lock[0] - .011, lock[1] - .034, .1155], [lock[0] + .011, lock[1] - .034, .1155], [lock[0] + .006, lock[1], .1155]], 3);
  shade.push([[lock[0], lock[1] - .16, .06], [lock[0], lock[1] + .16, .06], .135]);
  const eye = [lock[0] + .03, lock[1] + .185, .085]; // where the chain is made fast
  g.put(M(T(...eye), T(0, -.012, -.035))).slab(.06, .05, .045, 2).put(M(T(...eye), T(0, .006, .004), RY(.4), RX(Math.PI / 2 - .3))).ringOf(.036, .009, { seg: 18, mat: 2 }).put(I);
  const door = g.part();

  g.slab(.17, .06, .036, 4); const bolt = g.part();
  // the key points along -z, bow towards the reader
  g.put(RX(Math.PI / 2)).lathe([[0, 0], [.013, .004], [.013, .24], [.021, .25], [.021, .265], [.013, .275], [.013, .335], [0, .34]], { seg: 18, mat: 4 }).put(I);
  [[.036, .358], [-.036, .358], [0, .412]].forEach(([y, z]) => g.put(M(T(0, y, z), RZ(Math.PI / 2))).ringOf(.03, .0095, { seg: 24, sides: 10, mat: 5 }));
  g.put(T(0, 0, .322)).slab(.022, .03, .018, 5).put(T(0, -.03, .035)).slab(.01, .045, .05, 5).put(I);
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
