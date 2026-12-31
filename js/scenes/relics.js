// The wizard's things, modelled from simple turned and bent shapes. All designs are original.
// Each entry builds once and returns { geo, mats, draw(t, s), fit, yaw, pitch, spin }.
import { Geo, curve, rng, mix, clamp, ease, unit, add, sub, at, M, I, T, S, RX, RY, RZ, TAU } from './engine.js?v=1';

const PI = Math.PI;
// Material: line style (see engine.js), hand tint, gloss, line scale, and optionally: strength of its own
// outlines, pale paper on dark scenes, share of tint on dark scenes (deep), fewer light lines there (dim 0..1)
export const m = (style, tint, gloss = 0, k = 1, o = {}) => ({ style, tint, gloss, k, edge: 1, ...o });
const WOOD = '#a9743f', DARK = '#7a4d2e', CORK = '#c99a63', IRON = '#7b7368', BRASS = '#a98a4e', PAPER = '#efe0bb', STRAW = '#c49a4e', GLASS = '#d3cbb8';

export const shadow = (g, r, y, mat, sx = 1) => g.put(M(T(0, y, 0), S(sx, 1, 1))).sheet((s, t) => [Math.sin(s * TAU) * t * r, 0, Math.cos(s * TAU) * t * r * .8], 40, 6, mat, { su: r * 5, sv: r, aux: (s, t) => 1 - t }).put(I);
const radiusAt = (pts, y) => { for (let i = 1; i < pts.length; i++) if (pts[i][1] >= y && pts[i][1] > pts[i - 1][1]) return mix(pts[i - 1][0], pts[i][0], clamp((y - pts[i - 1][1]) / (pts[i][1] - pts[i - 1][1]))); return pts[pts.length - 1][0]; };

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
  const b = BOTTLES[kind], g = new Geo(), seg = b.seg || 44, o = { seg, facet: !!b.facet };
  const outer = [[0, b.body[0][1]], ...b.body, [b.neck, b.body[b.body.length - 1][1] + .06], [b.neck, b.top + .02]];
  const inner = [[0, b.body[0][1] + .07], ...b.body.map(([r, y]) => [Math.max(.05, r - .065), y + .06])];
  g.lathe(outer, { ...o, mat: 0 });
  const shell = g.part();
  g.lathe(inner, { ...o, mat: 1 });
  const liquid = g.part();
  const cr = b.neck - .015;
  g.put(T(0, b.top - .1)).lathe([[0, 0], [cr, 0], [cr + .02, .22], [cr + .045, .36], [cr + .02, .4], [0, .4]], { seg: 24, mat: 3 }).put(I);
  const cork = g.part();
  g.lathe(lip(b.neck, b.top), { seg: 32, mat: 7 }).put(T(0, b.top - .06)).ringOf(b.neck + .02, .02, { mat: 4, seg: 30 }).put(T(0, b.top - .1)).ringOf(b.neck + .018, .018, { mat: 4, seg: 30 }).put(I);
  if (b.label) g.sheet((s, t) => { const y = mix(b.label[1], b.label[0], t), a = (s - .5) * 1.5, r = radiusAt(b.body, y) + .014; return [r * Math.sin(a), y, r * Math.cos(a)]; }, 20, 6, 6);
  else for (let k = 0; k < 8; k++) g.put(M(RY(k * TAU / 8 + PI / 8), T(0, -.45, .716))).poly([[-.13, -.3, 0], [.13, -.3, 0], [.13, .3, 0], [-.13, .3, 0]], 6, { dir: [1, 0, 0] });
  const trim = g.put(I).part();
  g.lathe(outer, { ...o, mat: 5 });
  const front = g.part();
  shadow(g, 1.25, b.body[0][1] - .01, 23);
  const floor = g.part();
  return {
    geo: g, fit: 1.42, pitch: .16, yaw: -.35, y: -.08, base: b.body[0][1], mouth: b.top + .12,
    mats: [m(0, GLASS, .1), m(12, tint, .5, 1, { deep: .85 }), m(6, tint, 0, 1, { deep: .7 }), m(2, CORK), m(1, DARK), m(5, GLASS, 1), b.label ? m(9, PAPER, 0, 4, { pale: 1 }) : m(2, GLASS), m(0, GLASS, .4)],
    // s.tip: 0 upright .. 1 pouring, s.pop: cork off, s.fill: 0..1, s.wave: slosh
    draw: (t, s, W) => {
      const tip = ease(s.tip || 0) * 2.05, up = ease(s.tip || 0), P = M(W, T(.1 * up, .5 * up, 0), RZ(tip + (s.wave || 0) * .05)), c = at(P, [0, 0, 0]);
      const lv = mix(b.body[0][1] + .12, b.level, s.fill ?? 1) - up * .2, n = unit([(s.wave || 0) * .24, 1, Math.sin(t * 2.1) * .012]);
      return [
        { part: floor, W, flat: 1 }, { part: shell, W: P, cull: 'front' },
        { part: liquid, W: P, clip: [...n, n[1] * (c[1] + lv)], mid: [c[0], c[2]] },
        { part: trim, W: P }, { part: cork, W: M(P, T(.42 * ease(s.pop || 0), .5 * Math.sin(ease(s.pop || 0) * PI * .7), 0), RZ(-1.2 * ease(s.pop || 0))) },
        { part: front, W: P, cull: 'back' },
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
  g.lathe(curve([[.056, -.43], [.05, -.2], [.05, .12], [.04, .16], [.043, .22], [.036, .7], [.032, .74], [.033, .79], [.026, 1.2], [.016, 1.66], [0, 1.72]], 4), { seg: 20, mat: 2 });
  [0, PI].forEach((k) => g.tube(Array.from({ length: 60 }, (_, i) => { const y = mix(-1.37, -.67, i / 59), a = i * .21 + k, r = .012 + .094 * Math.sin(clamp((y + 1.5) / .98) * PI) ** .6; return [r * Math.sin(a), y, r * Math.cos(a)]; }), .014, { sides: 6, mat: 3 }));
  const all = g.put(I).part();
  return { geo: g, fit: 1.86, yaw: 0, pitch: 0, roll: -.95, spin: .5, mats: [m(0, DARK, .3), m(2, WOOD, .3), m(1, WOOD, .3), m(1, DARK)], draw: (t, s, W) => [{ part: all, W }] };
};

/* ---------- broom ---------- */
export const broom = () => {
  const g = new Geo(), r = rng(11), bend = (x) => .1 * Math.sin(x * 1.5 + .4) - .03 * x;
  g.tube(Array.from({ length: 34 }, (_, i) => { const x = mix(-1.95, .62, i / 33); return [x, bend(x), .02 * Math.sin(x * 4)]; }), (t) => .05 + .012 * t + .008 * Math.sin(t * 23) * Math.sin(t * 7), { sides: 12, mat: 0 });
  for (let i = 0; i < 84; i++) {
    const a = r() * TAU, k = Math.sqrt(r()), L = 1.34 + r() * .24 - k * .12, wig = (r() - .5) * .07, x0 = .5 + r() * .06;
    g.tube(Array.from({ length: 9 }, (_, j) => { const q = j / 8, R = k * (.075 + .29 * Math.sin(Math.min(1, q * 1.15) * PI * .62) ** 1.2 - .1 * q * q) + wig * q * q; const x = x0 + q * L; return [x, bend(Math.min(x, .7)) * (1 - q * .4) + Math.sin(a) * R - q * q * .07, Math.cos(a) * R]; }), (q) => .024 * (1 - q * .72), { sides: 4, mat: 1, caps: false, aux: (q) => (.45 + .55 * k) * (q < .1 ? .6 : 1) });
  }
  const wrap = M(T(.62, bend(.62)), RZ(-PI / 2));
  g.put(wrap).lathe([[.06, -.17], [.105, -.15], [.115, 0], [.125, .13], [.1, .16]], { seg: 24, mat: 2 }).put(M(wrap, T(0, .24))).ringOf(.175, .02, { mat: 3, seg: 30 }).put(I);
  [-1, 1].forEach((z) => g.tube(curve([[.22, bend(.22) - .03, .03 * z], [.36, -.16, .1 * z], [.56, -.28, .17 * z], [.84, -.27, .18 * z]], 5), .014, { sides: 6, mat: 3 }));
  const all = g.part();
  return { geo: g, fit: 1.2, wide: 2.12, yaw: -.5, pitch: .22, roll: .2, mats: [m(1, WOOD, .25), m(13, STRAW, 0, 1, { edge: .3 }), m(0, DARK), m(0, IRON, .4)], draw: (t, s, W) => [{ part: all, W: M(W, T(0, .1 + Math.sin(t * 1.7) * .05, 0), RZ(Math.sin(t * 1.2) * .04)) }] };
};

/* ---------- the stone ---------- */
export const stone = () => {
  const g = new Geo(), r = rng(5), N = 7;
  const rings = [[.12, -1.02], [.62, -.56], [.93, -.02], [.74, .5], [.34, .82]].map(([R, y], j) => Array.from({ length: N }, (_, k) => { const a = (k + (j % 2) * .5) * TAU / N + (r() - .5) * .22, q = R * (.88 + r() * .24); return [q * Math.sin(a), y + (r() - .5) * .1, q * Math.cos(a)]; }));
  const face = (a, b, c) => { const e = unit(sub(b, a)); g.poly([a, b, c], 0, { dir: add(e, unit(sub(c, a)), r() * 1.4 - .4), aux: .86 + r() * .2 }); };
  for (let j = 0; j < rings.length - 1; j++) for (let k = 0; k < N; k++) {
    const A = rings[j], B = rings[j + 1], n = (k + 1) % N;
    if (j % 2) { face(A[k], A[n], B[n]); face(A[k], B[n], B[k]); } else { face(A[k], A[n], B[k]); face(A[n], B[n], B[k]); }
  }
  g.poly(rings[4], 0, {}); g.poly([...rings[0]].reverse(), 0, {});
  const all = g.part();
  shadow(g, 1.2, -1.1, 23);
  const floor = g.part();
  return { geo: g, fit: 1.34, yaw: .3, pitch: .12, spin: .22, mats: [m(1, '#a3241c', .7, 1, { deep: .8 })], draw: (t, s, W) => [{ part: floor, W, flat: 1 }, { part: all, W: M(W, T(0, .06 + Math.sin(t * 1.3) * .05, 0), RY(t * .22)) }] };
};

/* ---------- spell book ---------- */
export const book = (tint = '#7c2a21') => () => {
  const g = new Geo(), W = 1.5, H = 2.06, D = .5, star = (n, R, q, z, mat) => { for (let k = 0; k < n * 2; k++) { const p = (j) => { const a = j * PI / n, d = j % 2 ? q : R; return [Math.sin(a) * d, Math.cos(a) * d, 0]; }; g.poly([[0, 0, z], p(k + 1), p(k)], mat, { dir: p(k) }); } };
  const board = (z) => { // leather board with a raised frame, corners and a star
    const s = z < 0 ? -1 : 1;
    g.put(T(W / 2, 0, z)).box(W + .05, H + .06, .06, 0);
    [[0, H / 2 - .12, W - .26, .03], [0, -H / 2 + .12, W - .26, .03], [W / 2 - .13, 0, .03, H - .26], [-W / 2 + .13, 0, .03, H - .26]].forEach(([x, y, w, h]) => g.put(T(W / 2 + x, y, z + s * .035)).box(w, h, .022, 0));
    g.put(M(T(W / 2, .08, z + s * .03), s < 0 ? RY(PI) : I)); star(8, .36, .13, .05, 2);
    g.put(M(T(W / 2, .08, z + s * .035), RX(PI / 2))).ringOf(.45, .022, { mat: 2, seg: 44 });
    [[1, 1], [1, -1], [-1, 1], [-1, -1]].forEach(([a, b]) => { const c = [[a * (W / 2 + .03), b * (H / 2 + .035), .036], [a * (W / 2 - .24), b * (H / 2 + .035), .036], [a * (W / 2 + .03), b * (H / 2 - .24), .036]]; g.put(M(T(W / 2, 0, z), s < 0 ? RY(PI) : I)).poly(a * b > 0 ? c : [c[0], c[2], c[1]], 2, { dir: [1, -1, 0] }); });
  };
  board(-D / 2);
  const x0 = .03, x1 = W - .05, y = H / 2 - .05, z = D / 2 - .035;
  g.put(I).poly([[x1, -y, z], [x1, -y, -z], [x1, y, -z], [x1, y, z]], 1, { dir: [0, 0, 1] }).poly([[x0, y, z], [x1, y, z], [x1, y, -z], [x0, y, -z]], 1, { dir: [0, 0, 1] }).poly([[x0, -y, -z], [x1, -y, -z], [x1, -y, z], [x0, -y, z]], 1, { dir: [0, 0, 1] });
  g.sheet((s, t) => [mix(x0, x1, s), mix(y, -y, t), z], 1, 1, 3);
  g.lathe([[D / 2 + .03, -H / 2 - .03], [D / 2 + .03, H / 2 + .03]], { a0: -PI, a1: 0, seg: 18, mat: 0 });
  [-.72, -.3, .3, .72].forEach((h) => g.put(T(0, h)).lathe([[D / 2 + .03, -.05], [D / 2 + .075, -.03], [D / 2 + .075, .03], [D / 2 + .03, .05]], { a0: -PI, a1: 0, seg: 18, mat: 0 }));
  [-.5, .5].forEach((h) => g.put(T(W + .035, h, 0)).box(.03, .2, D + .1, 2));
  const base = g.put(I).part();
  board(.0);
  [-.5, .5].forEach((h) => g.put(T(W - .08, h, .045)).box(.26, .2, .025, 2));
  const cover = g.put(I).part();
  g.sheet((s, t) => [s * (W - .06), mix(y, -y, t), .09 * Math.sin(s * PI)], 10, 1, 3);
  const leaf = g.part();
  shadow(g, 1.35, -H / 2 - .06, 23);
  const floor = g.part();
  return {
    geo: g, fit: 1.42, yaw: -.52, pitch: .24, mats: [m(2, tint, .25, 1, { deep: .7 }), m(1, PAPER, 0, 1, { pale: 1 }), m(1, BRASS, .5), m(9, PAPER, 0, 17, { pale: 1 })],
    draw: (t, s, R) => {
      const o = ease(s.open || 0), W0 = M(R, T(-W / 2 + o * .5, 0, 0)), h = T(0, 0, D / 2);
      return [{ part: floor, W: M(R, T(o * .1, 0, 0)), flat: 1 }, { part: base, W: W0 }, { part: cover, W: M(W0, h, RY(-o * 2.5)) },
        ...(o > .01 ? [0, 1, 2, 3].map((k) => ({ part: leaf, W: M(W0, T(0, 0, z + .004), RY(-ease(o * 1.5 - .12 * k) * (2.32 - k * .5) - o * .05 * Math.sin(t * 2.2 + k))) })) : [])];
    },
  };
};

/* ---------- cauldron, stirring itself ---------- */
export const cauldron = (tint = '#a0562c') => () => {
  const g = new Geo();
  g.lathe([...curve([[.02, -.86], [.5, -.8], [.92, -.48], [1.08, -.06], [.98, .32], [.8, .5]], 6), [.79, .56], [.9, .6], [.94, .66], [.92, .73], [.84, .74], [.78, .68]], { mat: 0, seg: 48 });
  g.lathe(curve([[.78, .68], [.76, .5], [.9, .28]], 4), { mat: 0, seg: 48 });
  [0, 1, 2].forEach((k) => g.tube([[0, 0, .62], [0, -.24, .74], [0, -.42, .78]].map((p) => at(M(RY(k * TAU / 3 + .5), T(0, -.62, 0)), p)), (t) => .1 - .035 * t + .03 * (t > .9), { sides: 10, mat: 0 }));
  [-1, 1].forEach((k) => { g.put(M(T(k * 1.05, .26, 0), RZ(k * .35), RX(PI / 2))).ringOf(.19, .034, { mat: 1, seg: 26 }).put(M(T(k * .95, .43, 0), RZ(PI / 2))).lathe([[0, -.07], [.06, -.07], [.06, .07], [0, .07]], { mat: 0, seg: 12 }); });
  const pot = g.put(I).part();
  g.sheet((s, t) => [Math.sin(s * TAU) * t * .84, .46, Math.cos(s * TAU) * t * .84], 44, 8, 2, { su: 5, sv: .84, aux: (s, t) => 1.05 - t * .3 });
  const brew = g.part();
  g.ball(1, { mat: 3, seg: 16, rings: 8 });
  const bubble = g.part();
  g.tube([[.3, .1, 0], [.42, .6, 0], [.66, 1.3, 0]], (t) => .05 - .012 * t, { sides: 10, mat: 4 }).put(T(.67, 1.33, 0)).ball(.065, { mat: 4, seg: 12, rings: 8 }).put(I);
  const spoon = g.part();
  shadow(g, 1.45, -1.05, 23);
  const floor = g.part();
  return {
    geo: g, fit: 1.5, pitch: .4, yaw: .2, y: -.1, mats: [m(0, IRON, .5), m(0, IRON, .5), m(0, tint, .3, 1, { deep: .85 }), m(0, tint, .6, 1, { deep: .85 }), m(1, WOOD, .2)], steam: [0, .75, 0],
    draw: (t, s, W) => [{ part: floor, W, flat: 1 }, { part: pot, W }, { part: brew, W: M(W, RY(-t * .9)) }, { part: spoon, W: M(W, RY(-t * (s.hot ? 3 : 1.3))) },
      ...[0, 1, 2, 3, 4].map((k) => { const q = (t * (.35 + .07 * k) * (s.hot ? 2 : 1) + k * .37) % 1, a = k * 2.4 + Math.floor(t * (.35 + .07 * k) + k * .37) * 1.7, r = .2 + .42 * ((k * .618) % 1), z = .11 * Math.sin(Math.min(1, q * 1.2) * PI * .5) * (q > .92 ? 0 : 1); return { part: bubble, W: M(W, T(Math.sin(a) * r, .44 + z * .55, Math.cos(a) * r), S(Math.max(.001, z))) }; })],
  };
};

/* ---------- crystal ball ---------- */
export const orb = () => {
  const g = new Geo(), Y = .3;
  g.put(T(0, Y)).ball(.9, { mat: 0, seg: 48, rings: 26 }).put(I);
  const mist = g.part();
  g.lathe([[0, -1.12], [.78, -1.12], [.84, -1.07], [.82, -1], ...curve([[.7, -.96], [.42, -.86], [.32, -.74], [.44, -.62], [.62, -.54]], 5), [.66, -.5], [.66, -.44], [.6, -.42]], { mat: 1, seg: 44 });
  [0, 1, 2, 3, 4].forEach((k) => g.put(RY(k * TAU / 5 + .3)).tube(curve([[0, -.92, .56], [0, -.72, .74], [0, -.44, .74], [0, -.2, .82], [0, -.06, .86]], 4), (t) => .06 - .035 * t, { sides: 8, mat: 1 }));
  const stand = g.put(I).part();
  g.put(T(0, Y)).ball(.93, { mat: 2, seg: 48, rings: 26 }).put(I);
  const front = g.part();
  shadow(g, 1.3, -1.13, 23);
  const floor = g.part();
  return { geo: g, fit: 1.4, pitch: .14, yaw: 0, mats: [m(7, '#7d7068', .3), m(0, BRASS, .5), m(5, GLASS, 1)], draw: (t, s, W) => [{ part: floor, W, flat: 1 }, { part: mist, W: M(W, T(0, Y), RY(t * (s.hot ? 1.6 : .25)), T(0, -Y)) }, { part: stand, W }, { part: front, W, cull: 'back' }] };
};

/* ---------- armillary sphere ---------- */
export const armillary = () => {
  const g = new Geo(), band = (R, w, d, mat) => g.lathe([[R - d, -w / 2], [R, -w / 2], [R, w / 2], [R - d, w / 2], [R - d, -w / 2]], { mat, seg: 64 });
  const rings = [[1.02, .13, 0], [.9, .1, 1], [.79, .1, 0], [.68, .08, 1]].map(([R, w, k]) => { band(R, w, .035, k); return g.part(); });
  g.ball(.27, { mat: 2, seg: 30, rings: 16 });
  const globe = g.part();
  g.tube([[0, -1, 0], [0, 1, 0]], .018, { mat: 3, sides: 8 }).put(T(0, 1.02)).ball(.045, { mat: 3, seg: 12, rings: 8 }).put(I);
  const axis = g.part();
  g.ball(.075, { mat: 2, seg: 16, rings: 10 });
  const planet = g.part();
  g.put(T(0, -.12)).lathe([[0, -1.42], [.6, -1.42], [.64, -1.36], [.6, -1.3], [.3, -1.24], ...curve([[.2, -1.2], [.1, -1.12], [.14, -1.04], [.07, -.98]], 4), [.07, -.94]], { mat: 0, seg: 36 }).put(M(T(0, .0), RX(PI / 2))).lathe([[1.06, -.05], [1.12, -.05], [1.12, .05], [1.06, .05], [1.06, -.05]], { a0: PI * .5, a1: PI * 1.5, mat: 0, seg: 40 }).put(I);
  const stand = g.part();
  shadow(g, 1.1, -1.55, 23);
  const floor = g.part();
  return {
    geo: g, fit: 1.62, y: .2, pitch: .2, yaw: .5, mats: [m(1, BRASS, .5), m(1, '#8f6a3b', .5), m(0, '#8c3a2c', .5), m(1, IRON, .4)],
    draw: (t, s, W) => { const C = M(W, RZ(.38)), q = t * (s.hot ? 2.4 : 1); return [{ part: floor, W, flat: 1 }, { part: stand, W }, { part: axis, W: C }, { part: globe, W: M(C, RY(q * .5)) }, { part: rings[0], W: M(C, RX(PI / 2), RZ(.0)) }, { part: rings[1], W: M(C, RY(q * .35), RX(PI / 2)) }, { part: rings[2], W: M(C, RY(-q * .22), RX(1.15)) }, { part: rings[3], W: M(C, RY(q * .6), RX(.41)) }, ...[0, 1, 2].map((k) => ({ part: planet, W: M(C, [RY(q * .35), RY(-q * .22), RY(q * .6)][k], RX([PI / 2, 1.15, .41][k]), RY(q * (.7 + k * .3) + k * 2), T(0, 0, [.88, .77, .66][k]), S(1 - k * .18)) }))]; },
  };
};

/* ---------- hourglass ---------- */
export const hourglass = () => {
  const g = new Geo(), bulb = curve([[.52, -.92], [.62, -.72], [.6, -.44], [.34, -.16], [.055, 0], [.34, .16], [.6, .44], [.62, .72], [.52, .92]], 6);
  g.lathe(bulb, { mat: 0 });
  const back = g.part();
  const low = bulb.filter(([, y]) => y < -.02).map(([r, y]) => [r - .05 > .01 ? r - .05 : .012, y + .03]);
  g.lathe([[0, low[0][1]], ...low], { mat: 1, seg: 40 });
  const sandLow = g.part();
  const up = bulb.filter(([, y]) => y > .02).map(([r, y]) => [r - .05 > .01 ? r - .05 : .012, y]);
  g.lathe(up, { mat: 1, seg: 40 });
  const sandUp = g.part();
  g.tube([[0, .04, 0], [0, -.86, 0]], .016, { mat: 2, sides: 6 });
  const fall = g.part();
  [-1, 1].forEach((k) => g.put(T(0, k * 1.02)).lathe([[0, -.09], [.8, -.09], [.86, -.05], [.86, .02], [.76, .07], [0, .09]], { mat: 3, seg: 44 }));
  [0, 1, 2].forEach((k) => g.put(M(RY(k * TAU / 3 + .55), T(0, 0, .74))).lathe(curve([[.05, -.94], [.075, -.8], [.045, -.6], [.06, -.3], [.085, 0], [.06, .3], [.045, .6], [.075, .8], [.05, .94]], 4), { mat: 3, seg: 14 }));
  const frame = g.put(I).part();
  g.lathe(bulb.map(([r, y]) => [r + .01, y]), { mat: 5 });
  const front = g.part();
  shadow(g, 1.2, -1.13, 23);
  const floor = g.part();
  return {
    geo: g, fit: 1.4, pitch: .2, yaw: .1, mats: [m(0, GLASS, .1), m(12, '#b98a4c', 0, 1, { deep: .7 }), m(6, '#b98a4c', 0, 1, { deep: .7 }), m(1, DARK, .3), m(0, DARK), m(5, GLASS, 1)],
    // runs for 9 s, then turns over
    draw: (t, s, W) => {
      const q = (s.run ?? t) % 10.4, f = clamp(q / 9), turn = ease((q - 9) / 1.3) * PI, P = M(W, RZ(turn)), c = at(P, [0, 0, 0]), spinning = turn > .01, mid = [c[0], c[2]];
      return [{ part: floor, W, flat: 1 }, { part: back, W: P, cull: 'front' },
        { part: sandLow, W: P, clip: spinning ? [0, 1, 0, 1e6] : [0, 1, 0, c[1] + mix(-.9, -.34, f ** .8)], mid },
        ...(f < .99 ? [{ part: sandUp, W: P, clip: [0, 1, 0, c[1] + mix(.52, .05, f ** 1.3)], mid }, { part: fall, W: P }] : []),
        { part: frame, W: P }, { part: front, W: P, cull: 'back' }];
    },
  };
};

/* ---------- pointed hat ---------- */
export const hat = () => {
  const g = new Geo(), lean = (p) => { const k = clamp((p[1] + .35) / 1.75), b = k ** 2.4; return [p[0] + b * .72 - .1 * Math.sin(k * PI), p[1] - b * k * .42, p[2] + .06 * Math.sin(k * 5)]; };
  const fold = (r, y, a) => r * (1 + .05 * Math.sin(a * 3 + y * 4) * clamp((y + .5) * 1.4));
  g.put(I, (p) => { const r = Math.hypot(p[0], p[2]), a = Math.atan2(p[0], p[2]), q = fold(r, p[1], a) / (r || 1); return lean([p[0] * q, p[1], p[2] * q]); });
  g.lathe(curve([[.66, -.5], [.62, -.36], [.5, -.02], [.4, .3], [.34, .42], [.27, .72], [.2, .92], [.14, 1.14], [.06, 1.36], [.0, 1.44]], 5), { mat: 0, seg: 48 });
  g.put(I, (p) => { const r = Math.hypot(p[0], p[2]), a = Math.atan2(p[0], p[2]); return [p[0], p[1] + (r - .62) * (.16 * Math.sin(2 * a + .4) + .09 * Math.sin(3 * a)), p[2]]; });
  g.lathe([[.64, -.5], ...curve([[.7, -.55], [1, -.6], [1.34, -.56]], 4), [1.37, -.54], [1.34, -.52], ...curve([[1.33, -.52], [1, -.55], [.66, -.49]], 4)], { mat: 0, seg: 56 });
  g.put(I).lathe([[.675, -.48], [.69, -.46], [.665, -.28], [.64, -.27]], { mat: 1, seg: 44 });
  g.put(T(0, -.37, .69)).box(.24, .035, .04, 2).put(T(0, -.37, .69));
  [[0, .1, .26, .04], [0, -.1, .26, .04], [.12, 0, .04, .22], [-.12, 0, .04, .22]].forEach(([x, y, w, h]) => g.put(M(T(x, -.37 + y, .695), RX(-.12))).box(w, h, .05, 2));
  const all = g.put(I).part();
  shadow(g, 1.6, -.64, 23);
  const floor = g.part();
  return { geo: g, fit: 1.32, y: -.32, wide: 1.55, pitch: .26, yaw: -.35, mats: [m(1, '#3a2f33', .05), m(0, '#7c2a21'), m(1, BRASS, .6)], draw: (t, s, W) => [{ part: floor, W, flat: 1 }, { part: all, W: M(W, RZ(Math.sin(t * 1.1) * .02)) }] };
};

/* ---------- quill that writes by itself ---------- */
export const quill = () => {
  const g = new Geo(), W = 1.9, H = 2.2;
  g.put(RX(-PI / 2 + .06)).sheet((s, t) => { const y = (t - .5) * H, e = Math.abs(t - .5) * 2, c = Math.max(0, e - .9) / .1; return [(s - .5) * W, y * (1 - .02 * c), .02 * Math.sin(s * 5) + c * c * .16]; }, 12, 28, 0);
  [-1, 1].forEach((k) => g.put(T(0, .1, -k * H * .485)).tube([[-W / 2 - .02, 0, 0], [W / 2 + .02, 0, 0]], .085, { sides: 14, mat: 1 }));
  const page = g.put(I).part();
  // feather: rachis along +y, tip at the origin
  g.tube(curve([[0, 0, 0], [.02, .5, 0], [.1, 1.1, 0], [.3, 1.75, 0]], 6), (t) => .022 - .015 * t, { sides: 6, mat: 2 });
  [-1, 1].forEach((k) => g.sheet((s, t) => { const y = mix(.42, 1.86, t), x = .02 + .27 * ((y - .42) / 1.33) ** 1.7, w = (k > 0 ? .2 : .3) * Math.sin(PI * clamp(t * .96 + .04) ** .72) * (1 - .12 * Math.max(0, Math.sin(t * 24 + k)) * s); return [x + k * w * s, y + s * .16, .05 * s * s * (k > 0 ? 1 : -1)]; }, 5, 40, 3, { su: .3, sv: 1.6, aux: (s) => 1 - .25 * s }));
  const feather = g.part();
  g.lathe([[0, -.0], [.2, 0], [.25, .05], ...curve([[.26, .1], [.24, .24], [.13, .33]], 4), [.12, .38], [.16, .4], [.16, .45], [.1, .45], [.1, .36]], { mat: 4, seg: 28 });
  const pot = g.part();
  return {
    geo: g, fit: 1.72, y: -.62, wide: 1.72, x: -.16, pitch: .62, yaw: -.38, mats: [m(9, PAPER, 0, 10, { pale: 1 }), m(1, PAPER, 0, 1, { pale: 1 }), m(1, PAPER, 0, 1, { pale: 1 }), m(0, '#d9d2c2'), m(0, '#2d2828', .8)],
    draw: (t, s, R) => {
      const rows = 8, q = (t * .55 * (s.hot ? 2 : 1)) % (rows + 1.6), r = Math.min(rows, Math.floor(q)), f = q > rows ? 1 : clamp((q - r) / .82), y = 1 + r, x = .07 + .74 * f, back = clamp((q - r - .82) / .18), u = q > rows ? .81 : mix(x, .07, ease(back) * (q - r > .82 ? 1 : 0));
      const p = [(u - .5) * W, .05 + .05 * Math.sin(back * PI), ((y + .5 + back) / 10 - .5) * H + .03 * Math.sin(t * 17) * (back ? 0 : 1)];
      return [{ part: page, W: R, amt: Math.min(.95, (1 + r + Math.min(.99, x)) / 10) }, { part: feather, W: M(R, T(...p), RZ(-.5 + .05 * Math.sin(t * 13)), RX(-.42), RY(-.5)) }, { part: pot, W: M(R, T(W * .64, 0, .55)) }];
    },
  };
};

/* ---------- winged key ---------- */
export const key = () => {
  const g = new Geo();
  g.tube([[0, -.95, 0], [0, .3, 0]], .05, { mat: 0, sides: 12 });
  [[0, .74, .19], [-.19, .45, .15], [.19, .45, .15]].forEach(([x, y, R]) => g.put(M(T(x, y), RX(PI / 2))).ringOf(R, .042, { mat: 0, seg: 28 }));
  [.26, .16, -.62].forEach((y) => g.put(T(0, y)).ringOf(.05, .032, { mat: 0, seg: 18 }));
  g.put(T(.15, -.82)).box(.24, .09, .06, 0).put(T(.13, -.66)).box(.2, .08, .06, 0).put(T(.245, -.74)).box(.05, .09, .06, 0).put(I);
  const body = g.part();
  const feather = (L, w, a, x) => g.put(M(T(x, 0, 0), RZ(a))).sheet((s, t) => [(s - .5) * w * Math.sin(PI * clamp(t * .9 + .1) ** .6), t * L, .03 * Math.sin(t * 3)], 3, 12, 1, { su: w, sv: L });
  [0, 1, 2, 3, 4, 5].forEach((k) => feather(1.12 - k * .13, .2, -.62 - k * .2, .05 * k));
  const wing = g.put(I).part();
  return { geo: g, fit: 1.25, wide: 1.5, yaw: .2, pitch: .1, mats: [m(0, BRASS, .6), m(1, '#ddd6c6')], draw: (t, s, W) => { const f = Math.sin(t * (s.fast || 9)); return [{ part: body, W }, { part: wing, W: M(W, T(.04, .22), RY(-.35 + f * .75)) }, { part: wing, W: M(W, T(-.04, .22), RY(PI + .35 - f * .75)) }]; } };
};

/* ---------- shelf under the potions: runs past both sides, so neighbours join up ---------- */
export const plank = () => {
  const g = new Geo();
  g.put(T(0, -.1, .1)).box(14, .2, 1.9, 0).put(T(0, -.26, .92)).box(14, .12, .1, 1).put(I);
  return { geo: g, all: g.part(), mats: [m(1, '#8a5836', .1, 1, { deep: .7, dim: .3 }), m(0, DARK, 0, 1, { deep: .7 })] };
};
