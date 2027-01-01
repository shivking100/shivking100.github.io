// The wizard's things, modelled from simple turned and bent shapes and made of the materials in matter.js.
// All designs are original. Each entry builds once and returns { geo, mats, draw(t, s, W), fit, yaw, pitch, spin, base }.
import { Geo, curve, rng, mix, clamp, ease, unit, add, sub, at, M, I, T, S, RX, RY, RZ, TAU } from './engine.js?v=4';
import { of } from './matter.js?v=5';

const PI = Math.PI;
const wood = (tint, size = .5, o) => of('turned', tint, { rough: .46, size, bump: .8, ...o });
const brass = (o) => of('plain', [.62, .41, .17], { metal: 1, rough: .3, size: .5, ...o });
const paper = (rows = 0, o) => of('paper', [.55, .41, .235], { rough: .92, size: rows, ...o });
const glass = (o) => of('glass', [.13, .105, .08], { rough: 1, ...o });
const sand = of('sand', [.5, .31, .135], { rough: .95, size: 1 });
const OAK = [.34, .18, .083], EBONY = [.14, .07, .036], HAZEL = [.27, .142, .064], CORK = [.3, .17, .078], CORD = [.3, .19, .1];
const line = (hex) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2); // a page colour as light

const radiusAt = (pts, y) => { for (let i = 1; i < pts.length; i++) if (pts[i][1] >= y && pts[i][1] > pts[i - 1][1]) return mix(pts[i - 1][0], pts[i][0], clamp((y - pts[i - 1][1]) / (pts[i][1] - pts[i - 1][1]))); return pts[pts.length - 1][0]; };

/* ---------- where things stand ---------- */
// The page itself only catches their shadow. In the pictures there is an oak table, a stone wall and old books.
export const TABLE = 20, WALL = 21, PAGE = 22, FLAT = 23;
export const setMats = (() => {
  const a = [];
  a[14] = paper(0, { tint: [.5, .38, .22] }); a[15] = brass({ rough: .42 });
  [[.055, .0115, .008], [.075, .037, .016], [.035, .026, .02], [.1, .058, .027]].forEach((c, i) => { a[16 + i] = of('leather', c, { rough: .5, size: .4 }); });
  a[TABLE] = of('planks', [.19, .1, .047], { rough: .46, size: 1, bump: 1 }); a[WALL] = of('masonry', [.5, .44, .38], { rough: 1, size: 3.3, bump: 1.4 }); a[PAGE] = of('shade', [0, 0, 0], { size: .42 }); a[FLAT] = of('shade', [0, 0, 0], { size: 0 });
  return a;
})();
export const room = () => {
  const g = new Geo(), r = rng(31);
  g.poly([[-9, 0, 7], [9, 0, 7], [9, 0, -2.7], [-9, 0, -2.7]], TABLE, { dir: [1, 0, 0] });
  const table = g.part();
  g.sheet((s, t) => [(s - .5) * 18, t * 9 - .3, -2.7], 1, 1, WALL, { aux: (s, t) => 1 - .5 * t });
  const wall = g.part();
  for (let x = -3.9, i = 0; x < 3.9; i++) { // a row of old books against the wall, some of them leaning
    const w = .24 + r() * .3, h = 1.5 + r() * .75, d = .95 + r() * .3, tilt = i % 5 === 4 ? .09 : 0, c = 16 + Math.floor(r() * 4), m = M(T(x + w / 2 + tilt * .8, h / 2 + .01, -2.1), RZ(tilt));
    g.put(m).slab(w, h, d, c, { edge: .05 }).put(M(m, T(0, .02, -.02))).box(w * .7, h + .012, d * .9, 14);
    [-.36, -.18, .2, .36].forEach((y) => g.put(M(m, T(0, y * h, d / 2 - .01))).slab(w + .016, .035, .06, c, { edge: .015 }));
    g.put(M(m, T(0, .02 * h, d / 2 + .004))).box(w * .66, .012, .008, 15).put(M(m, T(0, .3 * h, d / 2 + .004))).box(w * .6, .05, .006, 15);
    x += w + .015 + tilt * 1.7;
  }
  const books = g.put(I).part();
  // the page under a thing, and the page behind it
  g.sheet((s, t) => [(s - .5) * 2, 0, (.5 - t) * 2], 1, 1, PAGE, { uv: (p) => [p[0], p[2]] });
  const under = g.part();
  g.sheet((s, t) => [(s - .5) * 2, (t - .5) * 2, 0], 1, 1, FLAT, { uv: (p) => [p[0], p[1]] });
  const behind = g.part();
  return { geo: g, table, wall, books, under, behind };
};

/* ---------- potions ---------- */
const lip = (r, y) => [[r, y], [r + .07, y + .03], [r + .08, y + .08], [r + .05, y + .12], [r - .02, y + .12]];
const BOTTLES = {
  round: { body: curve([[.4, -1.02], [.74, -.9], [.96, -.52], [.92, -.12], [.62, .22], [.3, .4], [.2, .56]], 6), neck: .2, top: 1, level: .06, label: [-.72, -.14] },
  cone: { body: [...curve([[.8, -1.02], [.95, -.95], [.92, -.78]], 4), ...curve([[.9, -.74], [.4, .28], [.24, .5], [.2, .62]], 6)], neck: .2, top: 1.02, level: -.1, label: [-.72, -.3] },
  jar: { body: [[.5, -1.12], [.6, -1.08], [.62, -1], ...curve([[.62, -.98], [.62, .3], [.52, .52], [.36, .6]], 6)], neck: .34, top: .72, level: .18, label: [-.66, .02], wide: 1 },
  prism: { body: [[.66, -1.04], [.76, -.94], [.76, .04], [.56, .34], [.25, .46]], neck: .22, top: .98, level: -.06, label: null, seg: 8, facet: true },
  gourd: { body: curve([[.42, -1.06], [.74, -.9], [.84, -.58], [.64, -.24], [.36, -.06], [.44, .12], [.5, .3], [.36, .52], [.18, .66]], 6), neck: .17, top: 1.04, level: .26, label: [-.78, -.36] },
  squat: { body: curve([[.86, -.8], [1.04, -.68], [1.08, -.36], [.9, -.02], [.5, .16], [.3, .28]], 6), neck: .28, top: .66, level: -.12, label: [-.58, -.16], wide: 1 },
};
export const potion = (kind, tint) => () => {
  const b = BOTTLES[kind], g = new Geo(), seg = b.seg || 56, o = { seg, facet: !!b.facet }, end = b.body[b.body.length - 1][1], foot = b.body[0][1];
  const outer = [[0, foot], ...b.body, [b.neck, end + .06], [b.neck, b.top + .02]];
  g.lathe([...outer, ...lip(b.neck, b.top)], { ...o, mat: 0 });
  const shell = g.part();
  g.lathe([[0, foot + .07], ...b.body.map(([r, y]) => [Math.max(.05, r - .05), y + .05])], { ...o, mat: 1 });
  const liquid = g.part(), cr = b.neck - .015;
  g.put(T(0, b.top - .1)).lathe([[0, 0], [cr, 0], [cr + .02, .22], [cr + .045, .36], [cr + .02, .4], [0, .4]], { seg: 28, mat: 2 }).put(I);
  const cork = g.part();
  [[.02, .024, -.06], [.022, .022, -.1], [.02, .024, -.14]].forEach(([d, r, y]) => g.put(T(0, b.top + y)).ringOf(b.neck + d, r, { mat: 3, seg: 30 }));
  g.put(I).tube(curve([[b.neck * .7, b.top - .1, b.neck * .8], [b.neck * .9, b.top - .26, b.neck * 1.25], [b.neck * 1.1, b.top - .44, b.neck * 1.2]], 4), .018, { mat: 3, sides: 6 });
  if (b.label) g.sheet((s, t) => { const y = mix(b.label[0], b.label[1], t), a = (s - .5) * 1.5, r = radiusAt(b.body, y) + .012 + .02 * Math.max(0, Math.abs(s - .5) * 2 - .86) * 4; return [r * Math.sin(a), y, r * Math.cos(a)]; }, 24, 8, 4);
  const trim = g.part();
  return {
    geo: g, fit: 1.42, pitch: .16, yaw: -.35, y: -.08, base: foot, mouth: b.top + .12, tint: line(tint), glassy: [0, foot + .5, 0],
    mats: [glass(), of('liquid', line(tint), { rough: 1.05 }), of('cut', CORK, { rough: .9, size: .3, bump: 1.4 }), of('strand', CORD, { rough: .9, size: .05 }), paper(4)],
    // s.tip: 0 upright .. 1 pouring, s.pop: cork off, s.fill: 0..1, s.wave: slosh
    draw: (t, s, W) => {
      const tip = ease(s.tip || 0) * 2.05, up = ease(s.tip || 0), P = M(W, T(.1 * up, .5 * up, 0), RZ(tip + (s.wave || 0) * .05)), c = at(P, [0, 0, 0]);
      const lv = mix(foot + .12, b.level, s.fill ?? 1) - up * .2, n = unit([(s.wave || 0) * .24, 1, Math.sin(t * 2.1) * .012]), q = ease(s.pop || 0);
      return [
        { part: shell, W: P, cull: 'front', pass: 1 }, { part: shell, W: P, cull: 'back', pass: 3 },
        { part: liquid, W: P, pass: 2, clip: [...n, n[0] * c[0] + n[1] * (c[1] + lv) + n[2] * c[2]] },
        { part: trim, W: P }, { part: cork, W: M(P, T(.42 * q, .5 * Math.sin(q * PI * .7), 0), RZ(-1.2 * q)) },
      ];
    },
  };
};

/* ---------- wand ---------- */
export const wand = () => {
  const g = new Geo(), warp = (p) => [p[0] + .03 * Math.sin(p[1] * 2.1 + .5), p[1], p[2] + .02 * Math.sin(p[1] * 3.3)];
  g.put(I, warp).lathe([[0, -1.74], [.05, -1.73], ...curve([[.09, -1.67], [.095, -1.6], [.05, -1.52]], 4), [.05, -1.5], [.085, -1.47], [.085, -1.42], [.055, -1.39]], { seg: 24, mat: 0 });
  g.lathe(curve([[.055, -1.39], [.078, -1.28], [.098, -1.08], [.092, -.88], [.066, -.7], [.056, -.64]], 5), { seg: 24, mat: 1 });
  g.lathe([[.056, -.64], [.095, -.62], [.1, -.585], [.095, -.55], [.06, -.53], [.06, -.5], [.082, -.485], [.082, -.45], [.056, -.43]], { seg: 24, mat: 0 });
  g.lathe(curve([[.056, -.43], [.05, -.2], [.05, .12], [.04, .16], [.043, .22], [.036, .7], [.032, .74], [.033, .79], [.026, 1.2], [.016, 1.66], [0, 1.72]], 4), { seg: 20, mat: 1 });
  [0, PI].forEach((k) => g.tube(Array.from({ length: 60 }, (_, i) => { const y = mix(-1.37, -.67, i / 59), a = i * .21 + k, r = .012 + .094 * Math.sin(clamp((y + 1.5) / .98) * PI) ** .6; return [r * Math.sin(a), y, r * Math.cos(a)]; }), .014, { sides: 6, mat: 0 }));
  const all = g.put(I).part();
  return { geo: g, fit: 1.86, yaw: 0, pitch: 0, roll: -.95, spin: .5, lie: -.24, mats: [wood(EBONY, .3, { rough: .3 }), wood(HAZEL, .26, { rough: .38 })], draw: (t, s, W) => [{ part: all, W }] };
};

/* ---------- broom ---------- */
export const broom = () => {
  const g = new Geo(), r = rng(11), bend = (x) => .1 * Math.sin(x * 1.5 + .4) - .03 * x;
  g.tube(Array.from({ length: 44 }, (_, i) => { const x = mix(-1.95, .62, i / 43); return [x, bend(x), .02 * Math.sin(x * 4)]; }), (t) => .05 + .012 * t + .008 * Math.sin(t * 23) * Math.sin(t * 7), { sides: 16, mat: 0 });
  for (let i = 0; i < 190; i++) {
    const a = r() * TAU, k = Math.sqrt(r()), L = 1.3 + r() * .3 - k * .12, wig = (r() - .5) * .09, x0 = .5 + r() * .06, tw = (r() - .5) * .16;
    g.tube(Array.from({ length: 9 }, (_, j) => { const q = j / 8, R = k * (.075 + .29 * Math.sin(Math.min(1, q * 1.15) * PI * .62) ** 1.2 - .1 * q * q) + wig * q * q, x = x0 + q * L, b = a + tw * q; return [x, bend(Math.min(x, .7)) * (1 - q * .4) + Math.sin(b) * R - q * q * .07, Math.cos(b) * R]; }), (q) => .0155 * (1 - q * .66), { sides: 5, mat: 1, caps: false, aux: (q) => (.3 + .7 * k) * (q < .1 ? .6 : 1) });
  }
  const wrap = M(T(.62, bend(.62)), RZ(-PI / 2));
  for (let k = 0; k < 9; k++) g.put(M(wrap, T(0, -.13 + k * .03))).ringOf(.088 + .03 * Math.sin(k / 8 * PI * .6), .018, { mat: 2, seg: 26 });
  for (let k = 0; k < 3; k++) g.put(M(wrap, T(0, .24 + k * .03))).ringOf(.172 + k * .008, .017, { mat: 2, seg: 32 });
  g.put(I);
  [-1, 1].forEach((z) => g.tube(curve([[.22, bend(.22) - .03, .03 * z], [.36, -.16, .1 * z], [.56, -.28, .17 * z], [.84, -.27, .18 * z]], 5), .014, { sides: 8, mat: 3 }));
  const all = g.part();
  return { geo: g, fit: 1.2, wide: 2.12, yaw: -.5, pitch: .22, roll: .2, lie: -.62, mats: [wood(HAZEL, .34, { rough: .42 }), of('strand', [.42, .26, .1], { rough: .8, size: .12 }), of('strand', [.16, .09, .045], { rough: .9, size: .05 }), of('iron', [.5, .46, .42], { metal: .9, rough: .7, size: .6 })], draw: (t, s, W) => [{ part: all, W: M(W, T(0, .1 + Math.sin(t * 1.7) * .05, 0), RZ(Math.sin(t * 1.2) * .04)) }] };
};

/* ---------- the stone ---------- */
export const stone = () => {
  const g = new Geo(), r = rng(5), N = 9;
  const rings = [[.1, -1.02], [.5, -.68], [.86, -.24], [.93, .06], [.74, .5], [.42, .78]].map(([R, y], j) => Array.from({ length: N }, (_, k) => { const a = (k + (j % 2) * .5) * TAU / N + (r() - .5) * .22, q = R * (.9 + r() * .2); return [q * Math.sin(a), y + (r() - .5) * .1, q * Math.cos(a)]; }));
  const face = (a, b, c) => g.poly([a, b, c], 0);
  for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < N; k++) {
    const A = rings[j], B = rings[j + 1], n = (k + 1) % N;
    if (j % 2) { face(A[k], A[n], B[n]); face(A[k], B[n], B[k]); } else { face(A[k], A[n], B[k]); face(A[n], B[n], B[k]); }
  }
  g.poly(rings[rings.length - 1], 0, {}); g.poly([...rings[0]].reverse(), 0, {});
  const all = g.part();
  return { geo: g, fit: 1.34, yaw: .3, pitch: .12, spin: .22, base: -1.1, tint: [.3, .02, .012], glassy: [0, -.5, 0], mats: [of('gem', [.34, .016, .012])], draw: (t, s, W) => [{ part: all, W: M(W, T(0, .06 + Math.sin(t * 1.3) * .05, 0), RY(t * .22)) }] };
};

/* ---------- spell book ---------- */
export const book = (tint = [.085, .013, .0085]) => () => {
  const g = new Geo(), W = 1.5, H = 2.06, D = .5;
  const star = (n, R, q, z, mat) => { for (let k = 0; k < n * 2; k++) { const p = (j) => { const a = j * PI / n, d = j % 2 ? q : R; return [Math.sin(a) * d, Math.cos(a) * d, 0]; }; g.poly([[0, 0, z], p(k + 1), p(k)], mat, { dir: p(k) }); } };
  const board = (z) => { // leather board with a raised frame, corners and a star
    const s = z < 0 ? -1 : 1, turn = s < 0 ? RY(PI) : I;
    g.put(T(W / 2, 0, z)).slab(W + .05, H + .06, .07, 0, { edge: .022 });
    [[0, H / 2 - .13, W - .26, .026], [0, -H / 2 + .13, W - .26, .026], [W / 2 - .13, 0, .026, H - .26], [-W / 2 + .13, 0, .026, H - .26]].forEach(([x, y, w, h]) => g.put(T(W / 2 + x, y, z + s * .036)).slab(w, h, .02, 2, { edge: .008 }));
    g.put(M(T(W / 2, .08, z + s * .036), turn)); star(8, .34, .12, .045, 2);
    g.put(M(T(W / 2, .08, z + s * .037), RX(PI / 2))).ringOf(.45, .017, { mat: 2, seg: 50 });
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => { g.put(M(T(W / 2, 0, z), turn, T(a * (W / 2 - .07), b * (H / 2 - .07), .03))).slab(.24, .24, .03, 2, { edge: .01 }).put(M(T(W / 2, 0, z), turn, T(a * (W / 2 - .07), b * (H / 2 - .07), .045))).ball(.035, { mat: 2, seg: 14, rings: 8 }); });
  };
  board(-D / 2);
  const x0 = .03, x1 = W - .05, y = H / 2 - .05, z = D / 2 - .035;
  g.put(I).poly([[x1, -y, z], [x1, -y, -z], [x1, y, -z], [x1, y, z]], 1, { dir: [0, 0, 1] }).poly([[x0, y, z], [x1, y, z], [x1, y, -z], [x0, y, -z]], 1, { dir: [0, 0, 1] }).poly([[x0, -y, -z], [x1, -y, -z], [x1, -y, z], [x0, -y, z]], 1, { dir: [0, 0, 1] });
  g.sheet((s, t) => [mix(x0, x1, s), mix(-y, y, t), z], 1, 1, 3);
  g.lathe([[D / 2 + .035, -H / 2 - .03], [D / 2 + .035, H / 2 + .03]], { a0: -PI, a1: 0, seg: 24, mat: 0 });
  [-.72, -.3, .3, .72].forEach((h) => g.put(T(0, h)).lathe(curve([[D / 2 + .035, -.07], [D / 2 + .065, -.04], [D / 2 + .08, 0], [D / 2 + .065, .04], [D / 2 + .035, .07]], 3), { a0: -PI, a1: 0, seg: 24, mat: 0 }));
  [-.5, .5].forEach((h) => g.put(T(W + .035, h, 0)).slab(.03, .2, D + .1, 2, { edge: .01 }));
  const base = g.put(I).part();
  board(.0);
  [-.5, .5].forEach((h) => g.put(T(W - .08, h, .045)).slab(.26, .2, .03, 2, { edge: .01 }));
  const cover = g.put(I).part();
  g.sheet((s, t) => [s * (W - .06), mix(-y, y, t), .09 * Math.sin(s * PI)], 14, 1, 3);
  const leaf = g.part();
  return {
    geo: g, fit: 1.42, yaw: -.52, pitch: .24, base: -H / 2 - .04, mats: [of('leather', tint, { rough: .46, size: .6, bump: 1.2 }), of('strand', [.6, .47, .29], { rough: .95, size: .03 }), brass({ rough: .34 }), paper(17)],
    draw: (t, s, R) => {
      const o = ease(s.open || 0), W0 = M(R, T(-W / 2 + o * .5, 0, 0)), h = T(0, 0, D / 2);
      return [{ part: base, W: W0 }, { part: cover, W: M(W0, h, RY(-o * 2.5)) },
        ...(o > .01 ? [0, 1, 2, 3].map((k) => ({ part: leaf, W: M(W0, T(0, 0, z + .004), RY(-ease(o * 1.5 - .12 * k) * (2.32 - k * .5) - o * .05 * Math.sin(t * 2.2 + k))) })) : [])];
    },
  };
};

/* ---------- cauldron, stirring itself ---------- */
export const cauldron = (tint = [.33, .12, .035]) => () => {
  const g = new Geo();
  g.lathe([...curve([[.02, -.86], [.5, -.8], [.92, -.48], [1.08, -.06], [.98, .32], [.8, .5]], 6), [.79, .56], ...curve([[.9, .6], [.95, .66], [.92, .74], [.84, .75], [.78, .68]], 3)], { mat: 0, seg: 64 });
  g.lathe(curve([[.78, .68], [.76, .5], [.9, .28]], 4), { mat: 0, seg: 48, aux: () => .5 });
  g.put(T(0, .3)).ringOf(.985, .022, { mat: 0, seg: 60 }).put(I);
  [0, 1, 2].forEach((k) => g.tube([[0, 0, .62], [0, -.24, .74], [0, -.42, .78]].map((p) => at(M(RY(k * TAU / 3 + .5), T(0, -.62, 0)), p)), (t) => .1 - .035 * t + .03 * (t > .9), { sides: 12, mat: 0 }));
  [-1, 1].forEach((k) => { g.put(M(T(k * 1.05, .26, 0), RZ(k * .35), RX(PI / 2))).ringOf(.19, .034, { mat: 1, seg: 30, sides: 10 }).put(M(T(k * .95, .43, 0), RZ(PI / 2))).lathe([[0, -.07], [.06, -.07], [.06, .07], [0, .07]], { mat: 0, seg: 14 }); });
  const pot = g.put(I).part();
  g.sheet((s, t) => [Math.sin(s * TAU) * t * .84, .46, Math.cos(s * TAU) * t * .84], 44, 8, 2, { aux: (s, t) => 1.05 - t * .4 });
  const brew = g.part();
  g.ball(1, { mat: 3, seg: 20, rings: 12 });
  const bubble = g.part();
  g.tube([[.3, .1, 0], [.42, .6, 0], [.66, 1.3, 0]], (t) => .05 - .012 * t, { sides: 12, mat: 4 }).put(T(.67, 1.33, 0)).ball(.065, { mat: 4, seg: 14, rings: 10 }).put(I);
  const spoon = g.part();
  return {
    geo: g, fit: 1.5, pitch: .4, yaw: .2, y: -.1, base: -1.05, steam: [0, .75, 0],
    mats: [of('iron', [.34, .31, .29], { metal: .75, rough: .8, size: 1.3, bump: 1.3 }), of('iron', [.5, .46, .42], { metal: .9, rough: .7, size: .5 }), of('brew', tint, { rough: .14 }), of('plain', tint.map((x) => x * 1.3), { rough: .1, size: 2 }), wood(HAZEL, .4)],
    draw: (t, s, W) => [{ part: pot, W }, { part: brew, W: M(W, RY(-t * .9)) }, { part: spoon, W: M(W, RY(-t * (s.hot ? 3 : 1.3))) },
      ...[0, 1, 2, 3, 4].map((k) => { const q = (t * (.35 + .07 * k) * (s.hot ? 2 : 1) + k * .37) % 1, a = k * 2.4 + Math.floor(t * (.35 + .07 * k) + k * .37) * 1.7, r = .2 + .42 * ((k * .618) % 1), z = .11 * Math.sin(Math.min(1, q * 1.2) * PI * .5) * (q > .92 ? 0 : 1); return { part: bubble, W: M(W, T(Math.sin(a) * r, .44 + z * .3, Math.cos(a) * r), S(Math.max(.001, z))) }; })],
  };
};

/* ---------- crystal ball ---------- */
export const orb = () => {
  const g = new Geo(), Y = .3;
  g.put(T(0, 0)).ball(.9, { mat: 0, seg: 56, rings: 32 }).put(I);
  const mist = g.part();
  g.lathe([[0, -1.12], [.78, -1.12], [.84, -1.07], [.82, -1], ...curve([[.7, -.96], [.42, -.86], [.32, -.74], [.44, -.62], [.62, -.54]], 5), [.66, -.5], [.66, -.44], [.6, -.42]], { mat: 1, seg: 56 });
  [0, 1, 2, 3, 4].forEach((k) => g.put(RY(k * TAU / 5 + .3)).tube(curve([[0, -.92, .56], [0, -.72, .74], [0, -.44, .74], [0, -.2, .82], [0, -.06, .86]], 4), (t) => .06 - .035 * t, { sides: 10, mat: 1 }).put(M(RY(k * TAU / 5 + .3), T(0, -.03, .87))).ball(.045, { mat: 1, seg: 12, rings: 8 }));
  const stand = g.put(I).part();
  g.ball(.93, { mat: 2, seg: 56, rings: 32 });
  const front = g.part();
  return { geo: g, fit: 1.4, pitch: .2, yaw: 0, base: -1.13, mats: [of('smoke', [.5, .42, .34]), brass({ rough: .33 }), glass({ rough: 2 })], draw: (t, s, W) => [{ part: mist, W: M(W, T(0, Y), RY(t * (s.hot ? 1.6 : .25))) }, { part: stand, W }, { part: front, W: M(W, T(0, Y)), cull: 'back', pass: 3 }] };
};

/* ---------- armillary sphere ---------- */
export const armillary = () => {
  const g = new Geo(), band = (R, w, d, mat) => g.lathe([[R - d, -w / 2 + .008], [R - d + .008, -w / 2], [R - .008, -w / 2], [R, -w / 2 + .008], [R, w / 2 - .008], [R - .008, w / 2], [R - d + .008, w / 2], [R - d, w / 2 - .008], [R - d, -w / 2 + .008]], { mat, seg: 84 });
  const rings = [[1.02, .13, 0], [.9, .1, 1], [.79, .1, 0], [.68, .08, 1]].map(([R, w, k]) => { band(R, w, .035, k); for (let j = 0; j < 36; j++) g.put(M(RY(j * TAU / 36), T(0, 0, R + .002))).box(.006, w * (j % 3 ? .4 : .8), .004, 3); g.put(I); return g.part(); });
  g.ball(.27, { mat: 2, seg: 36, rings: 22 });
  const globe = g.part();
  g.tube([[0, -1, 0], [0, 1, 0]], .018, { mat: 1, sides: 10 }).put(T(0, 1.02)).ball(.045, { mat: 1, seg: 16, rings: 10 }).put(I);
  const axis = g.part();
  g.ball(.075, { mat: 1, seg: 20, rings: 12 });
  const planet = g.part();
  g.put(T(0, -.12)).lathe([[0, -1.42], [.6, -1.42], [.64, -1.36], [.6, -1.3], [.3, -1.24], ...curve([[.2, -1.2], [.1, -1.12], [.14, -1.04], [.07, -.98]], 4), [.07, -.94]], { mat: 0, seg: 48 }).put(M(T(0, .0), RX(PI / 2))).lathe([[1.06, -.05], [1.12, -.05], [1.12, .05], [1.06, .05], [1.06, -.05]], { a0: PI * .5, a1: PI * 1.5, mat: 0, seg: 48 }).put(I);
  const stand = g.part();
  return {
    geo: g, fit: 1.62, y: .2, pitch: .2, yaw: .5, base: -1.55, mats: [brass(), brass({ tint: [.44, .25, .1], rough: .36 }), of('globe', [.11, .022, .014], { rough: .34 }), of('plain', [.05, .035, .02], { rough: .7 })],
    draw: (t, s, W) => { const C = M(W, RZ(.38)), q = t * (s.hot ? 2.4 : 1); return [{ part: stand, W }, { part: axis, W: C }, { part: globe, W: M(C, RY(q * .5)) }, { part: rings[0], W: M(C, RX(PI / 2), RZ(.0)) }, { part: rings[1], W: M(C, RY(q * .35), RX(PI / 2)) }, { part: rings[2], W: M(C, RY(-q * .22), RX(1.15)) }, { part: rings[3], W: M(C, RY(q * .6), RX(.41)) }, ...[0, 1, 2].map((k) => ({ part: planet, W: M(C, [RY(q * .35), RY(-q * .22), RY(q * .6)][k], RX([PI / 2, 1.15, .41][k]), RY(q * (.7 + k * .3) + k * 2), T(0, 0, [.88, .77, .66][k]), S(1 - k * .18)) }))]; },
  };
};

/* ---------- hourglass ---------- */
export const hourglass = () => {
  const g = new Geo(), bulb = curve([[.52, -.92], [.62, -.72], [.6, -.44], [.34, -.16], [.055, 0], [.34, .16], [.6, .44], [.62, .72], [.52, .92]], 6);
  g.lathe(bulb, { mat: 0, seg: 52 });
  const shell = g.part(), half = (k) => bulb.filter(([, y]) => y * k > .02).map(([r, y]) => [Math.max(.012, r - .05), y + (k < 0 ? .03 : 0)]), low = half(-1), up = half(1);
  g.lathe([[0, low[0][1]], ...low], { mat: 1, seg: 44 });
  const sandLow = g.part();
  g.lathe(up, { mat: 1, seg: 44 });
  const sandUp = g.part();
  g.sheet((s, t) => [Math.sin(s * TAU) * t, 1 - t, Math.cos(s * TAU) * t], 44, 10, 1, { su: 3, sv: 1 });
  const heap = g.part();
  g.tube([[0, .04, 0], [0, -.86, 0]], .013, { mat: 1, sides: 6 });
  const fall = g.part();
  [-1, 1].forEach((k) => g.put(T(0, k * 1.02)).lathe([[0, -.09], [.78, -.09], [.83, -.075], [.86, -.045], [.86, .015], [.83, .04], [.76, .07], [0, .09]], { mat: 2, seg: 52 }));
  [0, 1, 2].forEach((k) => g.put(M(RY(k * TAU / 3 + .55), T(0, 0, .74))).lathe(curve([[.05, -.94], [.075, -.8], [.045, -.6], [.06, -.3], [.085, 0], [.06, .3], [.045, .6], [.075, .8], [.05, .94]], 5), { mat: 3, seg: 18 }));
  [-1, 1].forEach((k) => g.put(T(0, k * .92)).ringOf(.54, .03, { mat: 4, seg: 44 }));
  const frame = g.put(I).part();
  return {
    geo: g, fit: 1.4, pitch: .2, yaw: .1, base: -1.13, mats: [glass(), sand, of('solid', EBONY, { rough: .36, size: .5, bump: .7 }), wood(EBONY, .32, { rough: .32 }), brass()],
    // runs for 9 s, then turns over
    draw: (t, s, W) => {
      const q = (s.run ?? t) % 10.4, f = clamp(q / 9), turn = ease((q - 9) / 1.3) * PI, P = M(W, RZ(turn)), c = at(P, [0, 0, 0]), spinning = turn > .01, y0 = mix(-.9, -.42, f ** .8), y1 = mix(.5, .05, f ** 1.3), k0 = clamp(f * 5), r0 = radiusAt(low, y0), r1 = radiusAt(up, y1);
      const upAxis = unit(sub(at(W, [0, 1, 0]), at(W, [0, 0, 0]))), clip = (y) => (spinning ? undefined : [...upAxis, upAxis[0] * at(W, [0, y, 0])[0] + upAxis[1] * at(W, [0, y, 0])[1] + upAxis[2] * at(W, [0, y, 0])[2]]);
      return [{ part: shell, W: P, cull: 'front', pass: 1 }, { part: shell, W: P, cull: 'back', pass: 3 }, { part: frame, W: P },
        { part: sandLow, W: P, clip: clip(y0) }, ...(spinning ? [] : [{ part: heap, W: M(P, T(0, y0, 0), S(r0, .24 * k0 * r0 + .004, r0)) }]),
        ...(f < .99 ? [{ part: sandUp, W: P, clip: clip(y1) }, { part: heap, W: M(P, T(0, y1, 0), S(r1, -.3 * r1 * clamp(f * 8), r1)) }, { part: fall, W: P, ghost: 1 }] : [])];
    },
  };
};

/* ---------- pointed hat ---------- */
export const hat = () => {
  const g = new Geo(), lean = (p) => { const k = clamp((p[1] + .35) / 1.75), b = k ** 2.4; return [p[0] + b * .72 - .1 * Math.sin(k * PI), p[1] - b * k * .42, p[2] + .06 * Math.sin(k * 5)]; };
  const fold = (r, y, a) => r * (1 + (.05 * Math.sin(a * 3 + y * 4) + .03 * Math.sin(y * 17 + Math.sin(a * 2) * 2.5)) * clamp((y + .5) * 1.4));
  g.put(I, (p) => { const r = Math.hypot(p[0], p[2]), a = Math.atan2(p[0], p[2]), q = fold(r, p[1], a) / (r || 1); return lean([p[0] * q, p[1], p[2] * q]); });
  g.lathe(curve([[.66, -.5], [.62, -.36], [.5, -.02], [.4, .3], [.34, .42], [.27, .72], [.2, .92], [.14, 1.14], [.06, 1.36], [.0, 1.44]], 8), { mat: 0, seg: 64 });
  g.put(I, (p) => { const r = Math.hypot(p[0], p[2]), a = Math.atan2(p[0], p[2]); return [p[0], p[1] + (r - .62) * (.16 * Math.sin(2 * a + .4) + .09 * Math.sin(3 * a)), p[2]]; });
  g.lathe([[.64, -.5], ...curve([[.7, -.55], [1, -.6], [1.34, -.56]], 5), [1.37, -.54], [1.34, -.52], ...curve([[1.33, -.52], [1, -.55], [.66, -.49]], 5)], { mat: 0, seg: 72 });
  g.put(I).lathe([[.675, -.48], [.69, -.46], [.665, -.28], [.64, -.27]], { mat: 1, seg: 56 });
  [[0, .1, .26, .04], [0, -.1, .26, .04], [.12, 0, .04, .22], [-.12, 0, .04, .22], [.02, 0, .15, .03]].forEach(([x, y, w, h]) => g.put(M(T(x, -.37 + y, .695), RX(-.12))).slab(w, h, .05, 2, { edge: .012 }));
  const all = g.put(I).part();
  return { geo: g, fit: 1.32, y: -.32, wide: 1.55, pitch: .26, yaw: -.35, base: -.64, mats: [of('cloth', [.02, .0155, .016], { rough: .95, size: .5, bump: 1.3 }), of('leather', [.095, .015, .01], { rough: .5, size: .4 }), brass()], draw: (t, s, W) => [{ part: all, W: M(W, RZ(Math.sin(t * 1.1) * .02)) }] };
};

/* ---------- quill that writes by itself ---------- */
export const quill = () => {
  const g = new Geo(), W = 1.9, H = 2.2;
  g.put(RX(-PI / 2)).sheet((s, t) => { const y = (t - .5) * H, e = Math.abs(t - .5) * 2, c = Math.max(0, e - .9) / .1; return [(s - .5) * W, y * (1 - .02 * c), .03 + .016 * Math.sin(s * 5 + t * 3) + c * c * .12]; }, 16, 32, 0);
  [-1, 1].forEach((k) => g.put(T(0, .09, -k * H * .485)).tube([[-W / 2 - .02, 0, 0], [W / 2 + .02, 0, 0]], .085, { sides: 18, mat: 1 }));
  const page = g.put(I).part();
  // feather: rachis along +y, tip at the origin
  g.tube(curve([[0, 0, 0], [.02, .5, 0], [.1, 1.1, 0], [.3, 1.75, 0]], 6), (t) => .022 - .015 * t, { sides: 8, mat: 2 });
  for (const k of [-1, 1]) for (let i = 0; i < 64; i++) { // barbs, a few of them parted
    const q = i / 63, y = mix(.42, 1.78, q), x = .02 + .27 * ((y - .42) / 1.33) ** 1.7, w = (k > 0 ? .2 : .3) * Math.sin(PI * clamp(q * .96 + .04) ** .72) * (1 - .22 * Math.max(0, Math.sin(q * 24 + k))), d = .013;
    g.sheet((s, t) => [x + k * w * s, y + s * .2 + (t - .5) * d * 2.2, .05 * s * s * k + Math.sin(i * 2.3) * .004], 4, 1, 3, { su: .3, sv: .1, aux: () => .78 + .22 * Math.sin(i * 12.9) });
  }
  const feather = g.part();
  g.lathe([[0, -.0], [.2, 0], [.25, .05], ...curve([[.26, .1], [.24, .24], [.13, .33]], 5), [.12, .38], [.16, .4], [.165, .425], [.16, .45], [.1, .45], [.1, .36]], { mat: 4, seg: 36 });
  const pot = g.part();
  return {
    geo: g, fit: 1.72, y: -.5, wide: 1.72, x: -.16, pitch: .62, yaw: -.38, base: 0, mats: [paper(8, { tint: [.62, .47, .28] }), paper(0), of('plain', [.6, .5, .36], { rough: .4 }), of('strand', [.55, .48, .38], { rough: .8, size: .2 }), of('plain', [.016, .013, .013], { rough: .12 })],
    draw: (t, s, R) => {
      const rows = 8, q = (t * .55 * (s.hot ? 2 : 1)) % (rows + 1.6), r = Math.min(rows, Math.floor(q)), f = q > rows ? 1 : clamp((q - r) / .82), y = 1 + r, x = .07 + .84 * f, back = clamp((q - r - .82) / .18), u = q > rows ? .9 : mix(x, .07, ease(back) * (q - r > .82 ? 1 : 0));
      const p = [(u - .5) * W, .05 + .05 * Math.sin(back * PI), ((y + .5 + back) / 10 - .5) * H + .03 * Math.sin(t * 17) * (back ? 0 : 1)];
      return [{ part: page, W: R, amt: Math.min(.99, (r + Math.min(.99, x)) / 10) }, { part: feather, W: M(R, T(...p), RZ(-.5 + .05 * Math.sin(t * 13)), RX(-.42), RY(-.5)) }, { part: pot, W: M(R, T(W * .68, 0, .55)) }];
    },
  };
};

/* ---------- shelf under the potions: runs past both sides, so neighbours join up ---------- */
export const plank = () => {
  const g = new Geo();
  g.put(T(0, -.1, .1)).box(14, .2, 1.9, 19).put(T(0, -.235, 1)).slab(14, .09, .14, 19, { edge: .03 }).put(T(0, .012, 1.0)).slab(14, .03, .12, 19, { edge: .014 }).put(I);
  return { geo: g, all: g.part(), mats: [of('solid', [.15, .076, .035], { rough: .46, size: 1.3, bump: .6 })] };
};
