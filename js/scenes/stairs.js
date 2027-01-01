// The moving staircases: one landing and door per job, flights that swing into place, a small wizard who climbs.
import { Geo, curve, rng, mix, clamp, ease, at, M, I, T, S, RX, RY, RZ, TAU } from './engine.js?v=4';
import { of } from './matter.js?v=5';
import { SIZE } from './portrait.js?v=7';

const PI = Math.PI, N = 5, RISE = 1.22, LAND = 2.7, RUN = 5 - LAND, STEPS = 8;
const STONE = 0, TRIM = 1, DOOR = 2, LIGHT = 3, RUG = 4, RAIL = 5, FRAME = 6, DARK = 7, ROBE = 8, SKIN = 9, HAT = 10, BEARD = 11, STAFF = 12, WALL = 13, SITTER = 14, BOSS = 15, HAIR = 16;
export const MATS = [
  of('masonry', [1, .93, .86], { rough: 1, size: 2.3, bump: 1.05 }), of('cut', [.2, .178, .155], { rough: .8, size: .5, bump: .45 }), of('upright', [.13, .066, .031], { rough: .46, size: .6 }), of('pale', [.5, .41, .29], { size: .34 }),
  of('cloth', [.1, .0095, .0075], { rough: .95, size: .5, bump: 1 }), of('turned', [.15, .075, .036], { rough: .38, size: .4 }), of('plain', [.42, .27, .1], { metal: .9, rough: .42, size: .5 }), of('canvas', [.03, .021, .014], { rough: .5 }),
  of('cloth', [.034, .027, .029], { rough: .95, size: .4, bump: 1.2 }), of('plain', [.36, .2, .125], { rough: .6 }), of('cloth', [.036, .028, .03], { rough: .95, size: .4, bump: 1.2 }), of('strand', [.33, .3, .255], { rough: .8, size: .1 }), of('turned', [.24, .13, .06], { rough: .5, size: .3 }),
  of('masonry', [.72, .67, .62], { rough: 1, size: 4.6, bump: 1.25 }), of('canvas', [.17, .1, .058], { rough: .5 }), of('iron', [.34, .31, .29], { metal: .8, rough: .8, size: .6 }), of('strand', [.1, .045, .02], { rough: .6, size: .06 })];

export const X = (i) => (i - (N - 1) / 2) * 5, Y = (i) => i * RISE;
const arch = (s, w, h, out = 0) => { // pointed doorway from the left foot over the tip to the right foot
  const k = s < .5 ? -1 : 1, u = s < .5 ? s * 2 : 2 - s * 2, sp = h * .6, a = clamp((u - .55) / .45);
  return [k * (u < .55 ? w + out : (w + out) * (1 - a ** 1.9)), u < .55 ? u / .55 * sp : sp + (h - sp + out * 1.3) * a, 0];
};

const BALUSTER = curve([[.045, 0], [.045, .05], [.026, .08], [.05, .17], [.028, .3], [.022, .44], [.036, .5], [.036, .56]], 3);
const flight = (g) => {
  const dx = RUN / STEPS, dy = RISE / STEPS;
  for (let k = 0; k < STEPS; k++) {
    const x = (k + .5) * dx, y = (k + 1) * dy;
    g.put(T(x, y - .24, 0)).box(dx + .002, .4, 1.24, STONE, { low: .6 }).put(T(x - .015, y - .025, 0)).slab(dx + .05, .05, 1.36, TRIM, { edge: .018 });
    g.put(T(x - .018, y + .006, 0)).slab(dx + .055, .016, .68, RUG, { edge: .006 }).put(T(x - dx / 2 - .046, y - .075, 0)).slab(.012, dy, .68, RUG, { edge: .004 });
    [-.6, .6].forEach((z) => g.put(T(x, y, z)).lathe(BALUSTER, { seg: 10, mat: RAIL }));
  }
  g.put(I);
  [-.6, .6].forEach((z) => { g.tube([[-.02, .57, z], [RUN + .02, RISE + .57, z]], .05, { sides: 12, mat: RAIL }); g.tube([[0, -.5, z * .9], [RUN, RISE - .5, z * .9]], .07, { sides: 10, mat: TRIM }); });
};

// A face pushed out of a ball of radius 1 that looks along +z: brow, sockets, nose, cheeks, mouth and chin
const bell = (x, w) => Math.exp(-(x * x) / (w * w));
const face = ([x, y, z]) => {
  const f = ease(z * 1.6), a = Math.abs(x), nose = bell(x, .15) * ease((.34 - y) / .5) * ease((y + .26) / .1);
  const out = .1 * bell(y - .38, .1) * bell(x, .62) - .2 * bell(a - .36, .19) * bell(y - .16, .13) + .42 * nose + .07 * bell(a - .46, .2) * bell(y + .14, .2) - .07 * bell(y + .47, .035) * bell(x, .26) + .05 * bell(y + .39, .05) * bell(x, .2) + .05 * bell(y + .56, .05) * bell(x, .18) + .12 * bell(y + .8, .15) * bell(x, .28);
  return [x * (1 - .34 * clamp(-y) ** 1.6), y * 1.24, z * (1 - .1 * clamp(-y)) + out * f];
};
const head = (g, m) => { // skin, eyes under heavy lids, brows
  g.put(m, face).ball(1, { mat: m.mat, seg: 52, rings: 40 });
  [-1, 1].forEach((k) => g.put(M(m, T(k * .36, .2, .8), S(1, .62, .7))).ball(.13, { mat: DARK, seg: 12, rings: 8 }).put(m).tube([[k * .14, .4, 1.04], [k * .36, .52, .98], [k * .62, .4, .76]], (q) => .05 * (1.2 - q), { sides: 6, mat: m.brow }));
  return g.put(I);
};
const model = () => {
  const g = new Geo(), r = rng(23);
  // landing: slab, moulding and the corbel that carries it
  g.put(T(0, -.06, 0)).slab(LAND + .06, .12, 2.56, TRIM, { edge: .03 }).put(T(0, -.24, 0)).box(LAND - .04, .26, 2.44, STONE).put(T(0, -.41, 0)).slab(LAND - .12, .1, 2.36, TRIM, { edge: .03, aux: .8 });
  [[2.2, -.68, .46], [1.6, -1.1, .4], [.95, -1.46, .34]].forEach(([w, y, h]) => g.put(T(0, y, -.1)).box(w, h, w * .8, STONE, { taper: 1.12, aux: .72, low: .6 }));
  g.put(T(0, -1.62, -.1)).lathe([[.02, -.5], [.18, -.26], [.3, 0]], { seg: 10, mat: TRIM, aux: () => .6 });
  g.put(T(0, .012, .1)).slab(LAND - .5, .03, 1, RUG, { edge: .012 });
  [-1, 1].forEach((k) => { g.put(T(k * (LAND / 2 - .1), 0, 1.12)).lathe([[.12, 0], [.12, .1], [.07, .16], [.06, .62], [.1, .68], [.1, .76], [.04, .8]], { seg: 18, mat: RAIL }).put(T(k * (LAND / 2 - .1), .88, 1.12)).ball(.1, { mat: FRAME, seg: 18, rings: 12 }); });
  g.put(I);
  g.tube([[-LAND / 2 + .1, .6, 1.12], [-.6, .38, 1.12], [0, .32, 1.12], [.6, .38, 1.12], [LAND / 2 - .1, .6, 1.12]], .03, { sides: 10, mat: RUG });
  // door case: a wall with a doorway, light behind it
  const w = .5, h = 1.95, z = -.95;
  g.put(T(0, 0, z));
  g.sheet((s, t) => { const a = arch(s, w, h), b = arch(s, w, h, .2); return [mix(a[0], b[0], t), mix(a[1], b[1], t), .14]; }, 36, 2, TRIM, { su: 4, sv: .5 });
  g.sheet((s, t) => { const a = arch(s, w, h); return [a[0], a[1], mix(-.12, .14, t)]; }, 36, 1, TRIM, { su: 4, sv: .5, aux: () => .5 });
  g.sheet((s, t) => { const b = arch(s, w, h, .2); return [b[0], b[1], mix(.14, -.2, t)]; }, 36, 1, TRIM, { su: 4, sv: .5 });
  [-1, 1].forEach((k) => g.put(T(k * .96, 1.2, z - .06)).box(.52, 2.4, .3, STONE).put(T(k * .96, 2.48, z - .06)).box(.62, .14, .4, TRIM).put(T(k * .96, 2.55, z - .06)).lathe([[.16, 0], [.13, .1], [.05, .3], [.09, .38], [0, .52]], { seg: 8, mat: TRIM }));
  g.put(T(0, 2.28, z - .1)).box(1.5, .56, .22, STONE).put(T(0, 2.6, z - .06)).box(1.56, .12, .36, TRIM);
  g.put(T(0, 1.2, z - .3)).box(1.5, 2.4, .2, STONE);
  const fan = Array.from({ length: 25 }, (_, i) => arch(i / 24, w, h)), ring = [...fan, fan[0]];
  g.put(T(0, 0, z - .1));
  for (let i = 0; i < 25; i++) g.poly([[0, h * .4, 0], ring[i + 1], ring[i]], LIGHT);
  const landing = g.put(I).part();
  // door leaf, hinged on its left side
  g.put(T(w, 0, 0));
  for (let i = 0; i < 25; i++) { g.poly([[0, h * .4], ring[i + 1], ring[i]].map(([x, y]) => [x, y, .04]), DOOR, { dir: [1, 0, 0] }); g.poly([[0, h * .4], ring[i], ring[i + 1]].map(([x, y]) => [x, y, -.04]), DOOR, { dir: [1, 0, 0] }); }
  [.35, 1.1].forEach((y) => { g.put(T(w - .12, y, .055)).slab(.74, .075, .03, BOSS, { edge: .01 }); for (let j = 0; j < 5; j++) g.put(T(w - .44 + j * .16, y, .07)).ball(.018, { mat: BOSS, seg: 8, rings: 6 }); }); g.put(M(T(w + .34, .8, .075), RX(PI / 2))).ringOf(.06, .013, { mat: BOSS, seg: 20 });
  const leaf = g.put(I).part();
  flight(g);
  const stairs = g.part();
  // the wall behind: blocks, a string course and round shafts between the landings
  g.sheet((s, t) => [(s - .5) * 60, (t - .5) * 34, 0], 1, 1, WALL);
  const wall = g.part();
  g.lathe([[.34, -12], [.34, 7.2], ...curve([[.42, 7.25], [.44, 7.34], [.36, 7.42], [.5, 7.75], [.62, 7.95]], 4), [.62, 8.2]], { seg: 28, mat: TRIM });
  [-4, .2, 4.4].forEach((y) => g.put(T(0, y)).lathe(curve([[.34, -.14], [.42, -.06], [.44, 0], [.42, .06], [.34, .14]], 3), { seg: 28, mat: TRIM }));
  const shaft = g.put(I).part();
  // a framed portrait whose sitter turns to look
  const fw = 1.05, fh = 1.35;
  [[0, fh / 2, fw + .3, .17], [0, -fh / 2, fw + .3, .17], [fw / 2 + .06, 0, .17, fh], [-fw / 2 - .06, 0, .17, fh]].forEach(([x, y, a, b]) => g.put(T(x, y, .07)).slab(a, b, .14, FRAME, { edge: .035 }).put(T(x, y, .15)).slab(a * (a > b ? .97 : .4), b * (b > a ? .97 : .4), .04, FRAME, { edge: .018 }));
  g.put(I).poly([[-fw / 2, -fh / 2, 0], [fw / 2, -fh / 2, 0], [fw / 2, fh / 2, 0], [-fw / 2, fh / 2, 0]], DARK);
  const frame = g.part();
  const skull = (brow) => Object.assign(M(T(0, .1, .02), S(.205, .205, .125)), { mat: SITTER, brow });
  const heads = [0, 1, 2].map((k) => {
    head(g, skull([HAIR, BEARD, HAIR][k]));
    if (k === 0) g.put(M(T(0, .24, .01), RX(-.1), S(1, 1, .55))).lathe(curve([[.4, -.015], [.39, .015], [.215, .045], [.17, .16], [.1, .3], [.02, .46]], 3), { seg: 36, mat: HAT });
    if (k === 1) { g.put(M(T(0, -.09, .07), S(1, 1, .42))).lathe(curve([[.01, -.44], [.1, -.28], [.17, -.1], [.15, .02], [.06, .05]], 4), { seg: 24, mat: BEARD }); g.put(M(T(0, .1, -.045), S(1, 1, .5))).lathe(curve([[.15, -.2], [.222, -.1], [.226, .02], [.2, .1], [.17, .11]], 4), { seg: 30, mat: BEARD }); }
    if (k === 2) g.put(M(T(0, .1, -.05), S(1, 1, .5))).lathe(curve([[.25, -.42], [.27, -.1], [.26, .14], [.16, .28], [0, .32]], 4), { seg: 30, mat: HAIR });
    return g.put(I).part();
  });
  g.put(M(T(0, -.66, 0), S(1, 1, .3))).lathe(curve([[.5, 0], [.46, .26], [.28, .42], [.1, .5]], 4), { seg: 18, mat: ROBE });
  const bust = g.put(I).part();
  // what the headmaster's portrait (portrait.js) hangs on: it throws the shadow, the picture is laid over it
  g.slab(SIZE[0] - .1, SIZE[1] - .1, .3, DARK, { edge: .03 });
  const board = g.part();
  // the wizard
  g.put(I, (p) => { const a = Math.atan2(p[0], p[2]), k = 1 + .09 * Math.sin(a * 7 + Math.sin(a * 2) * 1.4) * clamp((.8 - p[1]) * 1.3); return [p[0] * k, p[1], p[2] * k]; });
  g.lathe(curve([[.36, .0], [.33, .14], [.24, .46], [.185, .74], [.12, .88], [.06, .92]], 6), { seg: 56, mat: ROBE }).put(I);
  g.tube(curve([[-.02, .76, .13], [.14, .6, .24], [.32, .62, .2]], 5), (t) => .075 + .03 * t, { sides: 8, mat: ROBE }).put(T(.34, .63, .2)).ball(.05, { mat: SKIN, seg: 8, rings: 6 }).put(I);
  g.tube([[.36, .02, .2], [.36, 1.22, .2]], .024, { sides: 6, mat: STAFF }).put(T(.36, 1.27, .2)).ball(.055, { mat: FRAME, seg: 16, rings: 12 });
  head(g, Object.assign(M(T(0, 1, 0), RY(PI / 2), S(.13)), { mat: SKIN, brow: BEARD }));
  g.put(M(T(.06, .92, 0), S(1, 1, .9))).lathe(curve([[.01, -.42], [.09, -.2], [.13, .02]], 4), { seg: 12, mat: BEARD });
  g.put(M(T(-.01, 1.07, 0), RZ(.12))).lathe([[.28, 0], [.29, .025], [.15, .05], [.11, .22], [.05, .4], [.005, .58]], { seg: 18, mat: HAT });
  const wizard = g.put(I).part();
  return { geo: g, landing, leaf, stairs, wall, shaft, frame, heads, bust, board, wizard };
};

const BACK = -3.3;
// Where the headmaster hangs: under the last landing, or on phones beside the last door, where the view starts
export const spot = (slim) => (slim ? { x: 8.22, y: 7.3, z: BACK + .75, k: .4 } : { x: 10, y: .02, z: BACK + .3, k: .9 });
export const scene = (upload) => {
  const c = model(), vao = upload(c.geo), D = 30, r = rng(8);
  const portraits = [[-11.1, 4.3], [-9.2, 5.9], [-5.7, 6.7], [-4.1, 5.2], [-.9, 6.9]].map(([x, y], i) => ({ x, y, z: BACK + .04, k: 1.05 + r() * .35, a: (r() - .5) * .12, h: i % 3 }));
  // pitch: pixels between two landings; focus: landing (may be a fraction) to centre on phones, or null
  const camera = (w, h, { pitch, focus = null, base = 0, dx = 0, dy = 0, lean = null }) => {
    const f = pitch * D / 5, ex = dx, ey = 4.4 + dy, X0 = focus === null ? 0 : X(focus), Y0 = focus === null ? 0 : Y(focus) - .2;
    let f1 = f, cx = w / 2 - f * (X0 - ex) / D, cy = base - f * (Y0 - ey) / D;
    const n = 1, far = 80;
    if (lean) { // closer to one point: lean.at ends up at lean.to (pixels from the lower left), lean.big times its size
      const { at: [x, y, z], to, big, e } = lean, q = 1 / (D - z), a = mix(cx + f * (x - ex) * q, to[0], e), b = mix(cy + f * (y - ey) * q, to[1], e);
      f1 = f * big ** e; cx = a - f1 * (x - ex) * q; cy = b - f1 * (y - ey) * q;
    }
    return { f: f1, cx, cy, eye: [ex, ey, D], far, V: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -ex, -ey, -D, 1], P: [2 * f1 / w, 0, 0, 0, 0, 2 * f1 / h, 0, 0, 1 - 2 * cx / w, 1 - 2 * cy / h, (far + n) / (n - far), -1, 0, 0, 2 * far * n / (n - far), 0] };
  };
  // Where the wizard stands for a position along the climb: whole numbers are landings
  const path = (p) => {
    const i = Math.min(N - 2, Math.floor(p)), q = p - i, a = LAND / 2 / 5, b = 1 - a, x = X(i) + q * 5;
    return [x, q < a ? Y(i) : q > b ? Y(i + 1) : Y(i) + Math.ceil((q - a) / (b - a) * STEPS) / STEPS * RISE, .3 + .35 * (1 - ease(Math.min(q, 1 - q) / a))];
  };
  // s: { at, dir, walk, joined[4], open[5] }
  const list = (t, s) => {
    const out = [], who = path(s.at);
    portraits.forEach((p, i) => {
      if (s.slim && p.y < 2) return; // phones show one landing, so the lower wall is out of view
      const P = M(T(p.x, p.y, p.z), RZ(p.a + Math.sin(t * .5 + i) * .012), S(p.k)), look = clamp(Math.atan2(who[0] - p.x, 6), -1.1, 1.1);
      out.push({ part: c.frame, W: P }, { part: c.bust, W: P }, { part: c.heads[p.h], W: M(P, T(0, 0, .04), RY(look), RZ(Math.sin(t * .8 + i * 2) * .05)) });
    });
    const a = spot(s.slim);
    out.push({ part: c.board, W: M(T(a.x, a.y, a.z), S(a.k), T(0, 0, -.16)) });
    out.push({ part: c.wall, W: T(0, 4, BACK), ghost: 1 });
    for (let i = 0; i <= N; i++) out.push({ part: c.shaft, W: T(X(i) - 2.5, 0, BACK + .1) });
    for (let i = 0; i < N; i++) {
      const L = T(X(i), Y(i), 0);
      out.push({ part: c.landing, W: L }, { part: c.leaf, W: M(L, T(-.5, 0, -.92), RY(-ease(s.open[i]) * 1.95)) });
      if (i < N - 1) {
        const q = s.joined[i], e = q < 1 ? 1 - (1 - q) ** 3 : 1, a = (1 - e) * (i % 2 ? 1.5 : -1.5) + (q < 1 ? 0 : Math.sin(t * .7 + i) * .004);
        out.push({ part: c.stairs, W: M(T(X(i) + LAND / 2, Y(i) + (1 - e) * -.5, 0), RY(a)) });
      }
    }
    const step = s.walk * Math.abs(Math.sin(s.at * 22)) * .07;
    out.push({ part: c.wizard, W: M(T(who[0], who[1] + step + .02, who[2]), RY(s.turn), RZ(s.walk * Math.sin(s.at * 22) * .06), S(1.32)) });
    return out.map((d) => ({ vao, ...d }));
  };
  return { camera, list, path };
};

// One leaf of a great door, w by h, hinged on its left edge at x = 0: planks, iron straps, studs and a ring.
export const DOOR_MATS = [of('upright', [.105, .053, .025], { rough: .5, size: 1.1, bump: .9 }), of('iron', [.36, .33, .31], { metal: .85, rough: .78, size: 1.1, bump: 1.2 }), of('solid', [.08, .039, .018], { rough: .45, size: 1, bump: .8 }), of('upright', [.08, .039, .018], { rough: .45, size: 1.6, bump: .8 })];
export const leaf = (w, h, off = 0) => {
  const g = new Geo(), k = Math.min(w, h), rows = Math.max(2, Math.round(h / w * 1.6) + 1), e = { edge: .018 * k };
  g.put(T(w / 2, h / 2, 0)).box(w, h, .16 * k, off);
  [[w / 2, .05 * k, w, .1 * k, 2], [w / 2, h - .05 * k, w, .1 * k, 2], [.05 * k, h / 2, .1 * k, h, 3], [w - .05 * k, h / 2, .1 * k, h, 3]].forEach(([x, y, a, b, n]) => g.put(T(x, y, .09 * k)).slab(a, b, .06 * k, off + n, e));
  for (let i = 0; i < rows; i++) {
    const y = h * (i + .5) / rows;
    g.put(T(w * .42, y, .1 * k)).slab(w * .84, .07 * k, .03 * k, off + 1, { edge: .008 * k });
    g.put(M(T(w * .86, y, .1 * k), RX(PI / 2))).ringOf(.055 * k, .018 * k, { mat: off + 1, seg: 26, sides: 10 });
    for (let j = 0; j < 7; j++) g.put(T(w * (.06 + j * .125), y, .115 * k)).ball(.018 * k, { mat: off + 1, seg: 12, rings: 8 });
  }
  g.put(M(T(w - .17 * k, h * .47, .125 * k), RX(PI / 2))).ringOf(.085 * k, .014 * k, { mat: off + 1, seg: 36, sides: 10 }).put(T(w - .17 * k, h * .47 + .1 * k, .11 * k)).ball(.032 * k, { mat: off + 1, seg: 14, rings: 10 });
  const all = g.put(I).part();
  return { geo: g, all };
};
