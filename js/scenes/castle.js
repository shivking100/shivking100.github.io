// The night scene: an original castle on a rock above a lake, a sky of engraved clouds, a rider on a broom
// and a key with wings. World units are roughly three metres.
import { Geo, curve, rng, mix, clamp, ease, unit, add, sub, at, M, I, T, S, RX, RY, RZ, TAU, gl, program, noiseTex, blankVao, size } from './engine.js?v=1';
import { m } from './relics.js?v=1';

const PI = Math.PI, grid = Array.from({ length: 4096 }, rng(31)), BASE = 3.3;
const cell = (x, y) => grid[((x & 63) << 6) | (y & 63)];
const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), s = ease(x - i), t = ease(y - j); return mix(mix(cell(i, j), cell(i + 1, j), s), mix(cell(i, j + 1), cell(i + 1, j + 1), s), t); };
const fbm = (x, y, o = 4) => { let v = 0, a = .5; while (o--) { v += a * noise(x, y); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= .5; } return v; };
const step = (a, b, x) => ease((x - a) / (b - a));

// Material numbers
const WALL = 0, ROOF = 1, LIT = 2, ROCK = 3, PINE = 4, WATER = 5, DARK = 6, WOOD = 7, TRIM = 8, PEAK = 9, ROBE = 10, STICK = 11, STRAW = 12, SKIN = 13, BRASS = 14, WING = 15, SCARF = 16;
export const MATS = [m(3, '#a89c8b'), m(4, '#6a4a42', .15), m(6, 'line', 1), m(8, '#6f655b', 0, .8), m(13, '#4b4138', 0, 1, { edge: .55 }), m(10, '#2c2727', 0, 1, { edge: 0 }), m(6, 'bg'), m(11, '#8a6a4c'), m(0, '#bbae9b'), m(8, '#5c5150', 0, .35),
  m(1, '#1c191b', .1, 1, { deep: .9 }), m(1, '#a9743f', .2), m(13, '#c49a4e', 0, 1, { edge: .4 }), m(0, '#d8b08c'), m(0, '#b79a5a', .6, 1, { deep: .8 }), m(1, '#e2dccd', 0, 1, { deep: .8 }), m(1, '#93302a', 0, 1, { deep: .9 })];

const pane = (w, h) => { const s = h - w * .85, side = [0, .35, .65, .85, 1].map((t) => [w / 2 * (1 - t ** 1.8), s + (h - s) * t, 0]); return [[-w / 2, 0, 0], [w / 2, 0, 0], ...side, ...side.slice(0, 4).reverse().map(([x, y, z]) => [-x, y, z])]; };

const model = () => {
  const g = new Geo(), r = rng(17);
  const cone = (rad, y, h, seg, over = 1.3) => {
    g.lathe([[rad * .96, y - .12], [rad * over, y - .06]], { seg, mat: TRIM, aux: () => .35 });
    g.lathe([[rad * over, y - .06], [rad * 1.1, y + h * .1], [rad * .7, y + h * .36], [rad * .36, y + h * .67], [.015, y + h]], { seg, mat: ROOF });
    g.tube([[0, y + h - .1, 0], [0, y + h + .34, 0]], .02, { sides: 4, mat: TRIM });
  };
  const merlons = (rad, y, n, k = 1) => { const p = g.m; for (let i = 0; i < n; i++) { g.put(M(p, RY(i * TAU / n), T(0, y + .14 * k, rad - .06 * k))); g.box(TAU * rad / n * .55, .28 * k, .14 * k, WALL); } g.put(p); };
  // Round tower: battered foot, corbelled head, then a tall roof or battlements.
  const tower = (x, z, rad, h, roof, { y0 = BASE, seg = 20, rows = 4, lit = .55, head = .82, windows = true, foot = 1.6 } = {}) => {
    const top = y0 + h, P = T(x, 0, z);
    g.put(P).lathe([[rad * 1.2, y0 - foot], [rad * 1.08, y0 + h * .1], [rad, y0 + h * .2], [rad * .97, y0 + h * head]], { seg, mat: WALL, aux: (y) => .62 + .38 * step(y0 - .5, y0 + h * .35, y) });
    g.lathe([[rad * .97, y0 + h * head], [rad * 1.16, y0 + h * (head + .05)]], { seg, mat: TRIM, aux: () => .55 }).lathe([[rad * 1.16, y0 + h * (head + .05)], [rad * 1.16, top]], { seg, mat: WALL });
    [.34, .6].forEach((k) => g.put(M(P, T(0, y0 + h * k))).ringOf(rad * 1.0, .035, { seg, sides: 5, mat: TRIM }));
    g.put(P);
    if (roof) cone(rad * 1.16, top, roof, seg); else { g.lathe([[rad * 1.16, top], [rad * .98, top], [0, top - .02]], { seg, mat: TRIM }); merlons(rad * 1.16, top, Math.round(rad * 11)); }
    if (!windows) return;
    const w = Math.min(.3, rad * .28), hw = w * 2.1;
    for (let j = 0; j < rows; j++) for (let k = -2; k <= 2; k++) {
      const a = k * .72 + (j % 2) * .36 - .12, y = y0 + h * mix(.16, head - .12, rows > 1 ? j / (rows - 1) : .5);
      if (Math.abs(a) < 1.5 && r() < .8) g.put(M(P, T(0, y), RY(a), T(0, 0, rad * 1.02 + .02))).poly(pane(w, hw), r() < lit ? LIT : DARK);
    }
    for (let k = -3; k <= 3; k++) g.put(M(P, T(0, y0 + h * (head + .075)), RY(k * .46), T(0, 0, rad * 1.17 + .01))).poly(pane(w * .72, Math.min(h * .085, w * 1.5)), r() < lit + .15 ? LIT : DARK);
    g.put(I);
  };
  // Turret hanging from a wall on a cone of corbels.
  const turret = (x, y, z, rad, h, roof) => { g.put(T(x, 0, z)).lathe([[.03, y - rad * 2.4], [rad * .6, y - rad * 1.2], [rad, y]], { seg: 12, mat: TRIM, aux: () => .7 }).lathe([[rad, y], [rad, y + h]], { seg: 12, mat: WALL }); cone(rad, y + h, roof, 12); [-.6, .5].forEach((a) => g.put(M(T(x, y + h * .35, z), RY(a), T(0, 0, rad + .015))).poly(pane(rad * .5, h * .42), r() < .6 ? LIT : DARK)); g.put(I); };
  const gable = (x, z, y, w, d, h, over = .18) => {
    const a = w / 2 + over, b = d / 2 + over, k = h * over / (d / 2);
    g.put(T(x, y, z)).poly([[-a, -k, b], [a, -k, b], [a, h, 0], [-a, h, 0]], ROOF, { dir: [1, 0, 0] }).poly([[a, -k, -b], [-a, -k, -b], [-a, h, 0], [a, h, 0]], ROOF, { dir: [1, 0, 0] });
    [-1, 1].forEach((s) => g.poly(s > 0 ? [[w / 2, 0, d / 2], [w / 2, 0, -d / 2], [w / 2, h, 0]] : [[-w / 2, 0, -d / 2], [-w / 2, 0, d / 2], [-w / 2, h, 0]], WALL, { dir: [0, 0, 1] }));
    g.put(M(T(x, y + h, z), RZ(PI / 2))).tube([[0, -a, 0], [0, a, 0]], .05, { sides: 5, mat: TRIM }).put(I);
  };
  const block = (x, z, w, h, d, y0 = BASE, foot = 1.4) => g.put(T(x, y0 + h / 2 - foot / 2, z)).box(w, h + foot, d, WALL, { low: .7 }).put(I);
  const wall = (x0, z0, x1, z1, h, y0 = BASE) => {
    const L = Math.hypot(x1 - x0, z1 - z0), P = M(T(x0, 0, z0), RY(-Math.atan2(z1 - z0, x1 - x0)));
    g.put(M(P, T(L / 2, y0 + h / 2 - .9))).box(L, h + 1.8, .4, WALL, { low: .6 });
    for (let i = 0, n = Math.round(L / .42); i < n; i++) g.put(M(P, T((i + .5) * L / n, y0 + h + .1, .1))).box(L / n * .55, .24, .16, WALL);
    g.put(I);
  };

  /* the great hall */
  const hx = -4.5, hz = .9, hw = 6.8, hh = 3.7, hd = 2.8;
  block(hx, hz, hw, hh, hd); gable(hx, hz, BASE + hh, hw, hd, 2.7);
  for (let i = 0; i < 6; i++) {
    const x = hx - hw / 2 + (i + .5) * hw / 6;
    g.put(T(x, BASE + .75, hz + hd / 2 + .02)).poly(pane(.62, 2.35), LIT);
    [-.1, .1].forEach((k) => g.put(T(x + k, BASE + 1.75, hz + hd / 2 + .05)).box(.035, 2, .04, DARK)); // mullions
    g.put(T(x, BASE + 2.2, hz + hd / 2 + .05)).box(.62, .04, .04, DARK);
    g.put(T(x, BASE + hh + 1.1, hz + .86)).poly(pane(.2, .4), LIT);
  }
  for (let i = 0; i <= 6; i++) { const x = hx - hw / 2 + i * hw / 6; g.put(T(x, BASE + 1.2, hz + hd / 2 + .2)).box(.2, 4.6, .42, WALL, { low: .7 }).put(T(x, BASE + 3.5, hz + hd / 2 + .2)).lathe([[.15, 0], [.1, .2], [0, .75]], { seg: 6, mat: ROOF }); }
  g.put(T(hx, BASE + hh + 2.5, hz)).lathe([[.26, -.3], [.24, .8]], { seg: 8, mat: WALL }); cone(.26, .8, 1.9, 8, 1.35);
  [-.5, .5].forEach((a) => g.put(M(T(hx, BASE + hh + 2.7, hz), RY(a), T(0, 0, .25))).poly(pane(.14, .42), LIT));
  g.put(I);

  /* towers */
  tower(2.3, -1.1, 1.22, 10.4, 4.9, { rows: 6, seg: 24 });
  [-1.15, .35, 1.6].forEach((a) => turret(2.3 + Math.sin(a) * 1.36, BASE + 8.9, -1.1 + Math.cos(a) * 1.36, .33, 1.7, 1.35));
  tower(.85, -.35, .46, 8, 2.1, { rows: 5, seg: 14 });
  tower(5.7, -2.3, .95, 8.3, 3.7, { rows: 5 });
  tower(6.75, -1.6, .42, 6.1, 1.9, { rows: 3, seg: 12 });
  tower(-2.3, -2.7, .86, 8.7, 3.4, { rows: 5 });
  tower(-8.5, -.5, 1.1, 7.2, 0, { rows: 4 });
  tower(-8.1, -.8, .46, 9.1, 1.9, { rows: 0, seg: 14 });
  tower(-6.2, -2.4, .6, 6.7, 2.4, { rows: 4, seg: 16 });
  tower(9.9, .3, .95, 5.7, 3.3, { rows: 3 });
  turret(10.72, BASE + 3.9, .85, .27, 1.2, 1.05);
  block(-.5, -3.4, 2.6, 6.2, 2.4); g.put(T(-.5, BASE + 6.2, -3.4)).box(3, 2.6, 2.8, ROOF, { taper: .04 }).put(I);
  /* right wing */
  block(7.6, .9, 3.8, 2.7, 1.9); gable(7.6, .9, BASE + 2.7, 3.8, 1.9, 1.7);
  for (let i = 0; i < 5; i++) { g.put(T(6.1 + i * .75, BASE + 1.2, 1.87)).poly(pane(.27, .85), r() < .7 ? LIT : DARK); if (i % 2) g.put(T(6.1 + i * .75, BASE + .25, 1.87)).poly(pane(.24, .5), r() < .5 ? LIT : DARK); }
  [6.7, 8.4].forEach((x) => g.put(T(x, BASE + 3.9, .5)).box(.26, 1.5, .26, WALL));
  /* gatehouse */
  block(2, 2.7, 2.2, 3.1, 1.5); merlons(0, 0, 0);
  for (let i = 0; i < 5; i++) g.put(T(1.12 + i * .44, BASE + 3.22, 3.4)).box(.24, .26, .14, WALL);
  g.put(T(2, BASE - .35, 3.47)).poly(pane(1, 1.85), LIT).put(T(2, BASE - .35, 3.5));
  [-.25, 0, .25].forEach((k) => g.put(T(2 + k, BASE + .55, 3.5)).box(.03, 1.6, .03, DARK));
  [.05, .55, 1.05].forEach((k) => g.put(T(2, BASE + k, 3.5)).box(.92, .03, .03, DARK));
  [1.45, 2.05, 2.62].forEach((x) => g.put(T(x, BASE + 2.05, 3.47)).poly(pane(.2, .6), LIT));
  g.put(I);
  tower(.72, 3.2, .52, 4, 2, { rows: 3, seg: 14 }); tower(3.3, 3.2, .52, 4, 2, { rows: 3, seg: 14 });
  /* outer wall */
  tower(-5.3, 3.9, .55, 2.7, 1.8, { rows: 2, seg: 14 }); tower(6.8, 3.7, .6, 3, 1.9, { rows: 2, seg: 14 });
  tower(12, 1.3, .52, 2.7, 1.6, { rows: 2, seg: 14 }); tower(-10.4, 2, .62, 3.2, 1.8, { rows: 2, seg: 14 });
  wall(-10.2, 2.3, -5.6, 3.9, .9); wall(-5, 3.95, .4, 3.6, .9); wall(3.6, 3.5, 6.5, 3.8, .9); wall(7.1, 3.7, 11.8, 1.6, .9);

  /* the bridge */
  const bx = [-20.6, -10.9], n = 5, zf = 1.95, zb = .95, deck = 3.35, spring = 1.5, span = (bx[1] - bx[0]) / n;
  for (let i = 0; i < n; i++) {
    const xa = bx[0] + i * span + .2, xb = bx[0] + (i + 1) * span - .2, arc = (s) => spring + 1.35 * Math.sin(PI * s) ** .62;
    g.sheet((s, t) => [mix(xa, xb, s), mix(arc(s), deck, t), zf], 14, 1, WALL, { su: span, sv: 1.2 });
    g.sheet((s, t) => [mix(xa, xb, s), arc(s), mix(zb, zf, t)], 14, 1, WALL, { su: span, sv: 1, aux: () => .45 });
  }
  for (let i = 0; i <= n; i++) { g.put(T(bx[0] + i * span, .6, (zf + zb) / 2)).box(.42, 5.5, 1.2, WALL, { low: .55, taper: .92 }); }
  g.put(T((bx[0] + bx[1]) / 2, deck + .06, zf)).box(bx[1] - bx[0], .14, .16, TRIM);
  for (let i = 0; i < 24; i++) g.put(T(mix(bx[0], bx[1], (i + .5) / 24), deck + .22, zf)).box(.22, .22, .12, WALL);
  g.put(I);
  tower(-21.4, 1.4, .74, 2.9, 2, { rows: 2, seg: 14, y0: 3.2, foot: 3 });

  /* boathouse */
  g.put(T(12.6, .55, 5.6)).box(1.9, 1.5, 1.3, WOOD).put(T(12.6, -.1, 6.27)).poly(pane(.95, 1.1), DARK).put(T(12.05, .75, 6.27)).poly(pane(.16, .28), LIT).put(I);
  gable(12.6, 5.6, 1.3, 1.9, 1.3, .9, .16);
  const stone = g.part();

  /* rock, banks and trees */
  const ground = (x, z) => {
    const n1 = fbm(x * .42 + 9, z * .42 + 4) - .47, n2 = fbm(x * 1.3 + 3, z * 1.3 + 8, 3) - .44, d = Math.hypot((x - .6) / 13.2, (z + .1) / 6) + n1 * .5;
    const rock = mix(-1.4, BASE - .1 + n2 * .5, 1 - step(.8, 1.12, d)) + (1 - Math.abs(clamp((d - .96) / .22, -1, 1))) * n2 * 2.4;
    const left = mix(-1.4, 3.1 + n1 * 2 + clamp((-24 - x) * .22, 0, 3), step(-19.4, -21.6, x + n1 * 3) * (1 - step(2, 7, z + n1 * 5)));
    const right = mix(-1.4, 1.6 + n1 * 3 + clamp((x - 18) * .2, 0, 3.4), step(13.6, 18.5, x + n1 * 4) * (1 - step(-1, 5.5, z + n1 * 6)));
    return Math.max(rock, left, right) + n2 * .25;
  };
  const shore = (x0, x1, nx) => g.sheet((s, t) => { const x = mix(x0, x1, s), z = mix(-9, 8.6, t); return [x, ground(x, z), z]; }, nx, 44, ROCK, { uv: (p) => [p[0] * 1.1 + p[2] * .25, p[1] * 1.3 + p[2] * .35], aux: (s, t, p) => .55 + .3 * step(-.2, 2.6, p[1]) });
  shore(-46, -13.5, 60); shore(-13.5, 15, 104); shore(15, 48, 60);
  const land = g.part();
  const pine = (x, z, h) => {
    const y = ground(x, z);
    g.put(M(T(x, y - .1, z), RY(r() * 6)));
    for (let k = 0; k < 4; k++) { const b = h * (.1 + k * .22), w = h * (.25 - k * .053); g.lathe([[w * .25, b + h * .04], [w, b], [w * .42, b + h * .17], [.01, b + h * .34]], { seg: 9, mat: PINE, aux: (yy) => .55 + .45 * step(b, b + h * .25, yy) }); }
    g.put(I);
  };
  for (let i = 0; i < 900; i++) {
    const x = (r() - .5) * 74, z = mix(-7, 7, r()), y = ground(x, z), d = Math.hypot((x - .6) / 11.8, (z + .1) / 4.6);
    if (y < .25 || (d < 1 && z < 4.2) || (x > -21.5 && x < -10 && z > 0 && z < 3) || Math.abs(x + 21.4) < 1.1) continue;
    if (r() < (Math.abs(x) > 14 ? .42 : .2)) pine(x, z, .9 + r() * 1.25 + (Math.abs(x) > 16 ? .5 : 0));
  }
  const trees = g.part();
  /* far mountains */
  [[-34, 11, .05, 2], [-52, 17, .033, 9]].forEach(([z, h, f, o]) => g.sheet((s, t) => { const x = mix(-95, 95, s), k = t, rid = fbm(x * f + o, 1.7, 5) * h * (.55 + .6 * Math.abs(Math.sin(x * .021 + o))); return [x, k * rid - .2, z + k * 5 + (fbm(x * .2, k * 4 + o) - .5) * 5]; }, 120, 7, PEAK, { uv: (p) => [p[0] * .7, p[1] * .8], aux: (s, t) => .75 + .25 * t }));
  const peaks = g.part();
  /* lake */
  g.poly([[-120, 0, 40], [120, 0, 40], [120, 0, -60], [-120, 0, -60]], WATER, { dir: [1, 0, 0] });
  const lake = g.part();
  /* a small boat with a lantern on its bow */
  g.sheet((s, t) => { const x = (s - .5) * 1.5, w = .3 * Math.sin(PI * clamp(s * .94 + .03)) ** .55, a = (t - .5) * PI; return [x, .02 - .2 * Math.cos(a) + .24 * (Math.abs(x) / .75) ** 3 + .16, w * Math.sin(a)]; }, 14, 8, WOOD, { su: 1.5, sv: .7 });
  g.tube([[-.1, .1, 0], [-.12, .62, .02]], .085, { sides: 8, mat: ROBE }).put(T(-.12, .7, .02)).ball(.085, { mat: SKIN, seg: 10, rings: 6 }).put(I);
  g.tube([[.6, .28, 0], [.7, .72, 0]], .016, { sides: 5, mat: WOOD }).put(T(.7, .7, 0)).ball(.055, { mat: LIT, seg: 8, rings: 6 }).put(I);
  const boat = g.part();
  return { geo: g, stone, land, trees, peaks, lake, boat };
};

/* ---------- the rider ---------- */
const rider = () => {
  const g = new Geo(), r = rng(4);
  g.tube(curve([[-1.5, .06, 0], [-.7, 0, 0], [.2, .02, 0], [1, .06, 0]], 5), .035, { sides: 8, mat: STICK });
  for (let i = 0; i < 40; i++) { const a = r() * TAU, k = Math.sqrt(r()); g.tube(Array.from({ length: 6 }, (_, j) => { const q = j / 5, R = k * (.04 + .19 * Math.sin(Math.min(1, q * 1.1) * PI * .62)); return [-.98 - q * .95, .03 + Math.sin(a) * R, Math.cos(a) * R]; }), (q) => .017 * (1 - q * .6), { sides: 4, mat: STRAW, caps: false, aux: () => .5 + .5 * k }); }
  g.put(M(T(-.98, .03), RZ(PI / 2))).ringOf(.06, .03, { mat: ROBE, seg: 12 }).put(I);
  // body leaning into the wind, hood, arms, legs tucked behind
  g.tube(curve([[-.42, .14, 0], [-.2, .3, 0], [.1, .52, 0], [.3, .66, 0]], 5), (t) => mix(.21, .13, t), { sides: 12, mat: ROBE });
  g.put(M(T(.43, .8, 0), RZ(-.5), S(1, 1.1, .95))).ball(.15, { mat: SKIN, seg: 16, rings: 10 });
  g.put(M(T(.4, .83, 0), RZ(-.75), S(1, 1.12, 1.02))).lathe(curve([[.185, -.02], [.19, .08], [.13, .19], [.05, .27], [.01, .4]], 4), { seg: 16, mat: ROBE }).put(I);
  [-1, 1].forEach((k) => { g.tube(curve([[.22, .6, .12 * k], [.4, .36, .16 * k], [.68, .1, .05 * k]], 5), (t) => .07 - .02 * t, { sides: 8, mat: ROBE }); g.put(T(.7, .08, .045 * k)).ball(.05, { mat: SKIN, seg: 8, rings: 6 }).put(I); g.tube(curve([[-.32, .14, .1 * k], [-.05, -.08, .16 * k], [-.5, -.24, .14 * k], [-.82, -.2, .12 * k]], 5), (t) => .085 - .03 * t, { sides: 8, mat: ROBE }); });
  const body = g.part();
  // one length of cloak and one of scarf, chained in the wind
  g.sheet((s, t) => [-s * .42, .02 * Math.sin(s * 6), (t - .5) * mix(.42, .62, s)], 4, 6, ROBE, { su: .42, sv: .6 });
  const cloak = g.part();
  g.sheet((s, t) => [-s * .3, 0, (t - .5) * .11], 3, 1, SCARF, { su: .3, sv: .11 });
  const scarf = g.part();
  return { geo: g, body, cloak, scarf };
};
const wingedKey = () => {
  const g = new Geo();
  g.tube([[0, -.95, 0], [0, .3, 0]], .06, { mat: BRASS, sides: 10 });
  [[0, .74, .2], [-.2, .45, .16], [.2, .45, .16]].forEach(([x, y, R]) => g.put(M(T(x, y), RX(PI / 2))).ringOf(R, .05, { mat: BRASS, seg: 22 }));
  g.put(T(.17, -.82)).box(.28, .1, .08, BRASS).put(T(.15, -.62)).box(.24, .1, .08, BRASS).put(I);
  const body = g.part();
  [0, 1, 2, 3, 4].forEach((k) => g.put(M(T(.05 * k, 0, 0), RZ(-.62 - k * .24))).sheet((s, t) => [(s - .5) * .24 * Math.sin(PI * clamp(t * .9 + .1) ** .6), t * (1.2 - k * .15), .03 * Math.sin(t * 3)], 3, 8, WING, { su: .24, sv: 1 }));
  const wing = g.put(I).part();
  return { geo: g, body, wing };
};

/* ---------- sky ---------- */
const SKY = `#version 300 es
precision highp float;
in vec2 vQ;out vec4 o;
uniform vec2 uR;uniform float uT,uSp;uniform vec3 uA,uB,uLine,uM;uniform vec4 uQuiet;uniform sampler2D uNz;
float nz(vec2 p){return texture(uNz,p).r;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float field(vec2 w){return nz(w)*.6+nz(w*2.3+vec2(uT*.0016,.37))*.27+nz(w*5.3+.71)*.13;}
float cut(float c,float t){float w=max(fwidth(c),1e-4),d=abs(c-floor(c+.5));return clamp((t*.5-d)/w+.5,0.,1.)*smoothstep(0.,w,t);}
void main(){
  vec2 p=vQ*uR,q=p/uR.y;float h=q.y,md=length(p-uM.xy)/uM.z;
  vec2 L=(uM.xy-p)/max(length(uM.xy-p),1.);
  vec2 w=q*vec2(.3,.78)+vec2(-uT*.0028,.11);
  float d=field(w),e=field(w+L*vec2(.3,.78)*.045);
  float bias=.035+.045*sin(h*8.+.6)-.03*smoothstep(.7,1.,h);
  float c=smoothstep(.5,.6,d+bias),lit=clamp((d-e)*5.5+.3,0.,1.);
  vec3 bg=mix(uB,uA,smoothstep(.12,.95,h));
  // calm sky: level lines that swell towards the moon and the horizon
  float t0=.07+.34*exp(-md*.42)+.14*smoothstep(.5,.1,h);
  float quiet=1.-uQuiet.z*smoothstep(1.25,.65,length((p-uQuiet.xy)/vec2(uQuiet.w,uQuiet.w*.42)));
  float a=cut(p.y/uSp,t0*quiet*(.75+.5*nz(q*.7)));
  // clouds: lines wrap the puffs and thicken on the side facing the moon
  float near=.35+.65*exp(-md*.16);
  float b=cut(p.y/uSp+d*15.,clamp((lit*.74+.05)*near,0.,.8)*mix(1.,quiet,.7));
  vec3 cb=mix(bg*.8,mix(uB,uLine,.12),lit*near);
  vec3 col=mix(bg,uLine,a*.62);
  // stars with four points
  vec2 g=p/(uSp*15.),id=floor(g),f=(fract(g)-.5)*15.;float r=hash(id);
  vec2 s=abs(f-(vec2(hash(id+3.),hash(id+9.))-.5)*9.);
  float star=step(.72,r)*smoothstep(.35,.0,s.x*s.y*2.2+max(s.x,s.y)*mix(.5,.22,step(.95,r))-.1)*(.55+.45*sin(uT*(1.+r*2.)+r*50.));
  col=mix(col,uLine,star*smoothstep(.25,.6,h)*step(1.6,md));
  // the moon, pale with engraved seas
  float inm=smoothstep(1.,1.-1.5/uM.z,md);
  vec2 mq=(p-uM.xy)/uM.z;float sea=smoothstep(.5,.62,nz(mq*.13+.23)*.7+nz(mq*.37+.6)*.3),z=sqrt(max(0.,1.-dot(mq,mq)));
  float mt=clamp(sea*.42+smoothstep(.2,-.9,dot(vec3(mq,z),normalize(vec3(.4,.5,.3)))-.35)*.75,0.,.8);
  vec3 moon=mix(uLine,uA*1.3,cut((mq.y+mq.x*.35)*uM.z/uSp*1.15+sea*.8,mt)*.85);
  col=mix(col,moon,inm);
  float over=c*mix(1.,.86,inm);
  col=mix(col,mix(cb,uLine,b*.8),over);
  o=vec4(col,1.);
}`;
let skyP;
export const sky = (w, h, o) => {
  if (!skyP) skyP = program('#version 300 es\nprecision highp float;out vec2 vQ;void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(vQ*2.-1.,0.,1.);}', SKY);
  size(w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.useProgram(skyP.p);
  gl.bindVertexArray(blankVao());
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, noiseTex());
  const { u } = skyP;
  gl.uniform1i(u.uNz, 0); gl.uniform2f(u.uR, w, h); gl.uniform1f(u.uT, o.t); gl.uniform1f(u.uSp, o.sp);
  gl.uniform3fv(u.uA, o.top); gl.uniform3fv(u.uB, o.low); gl.uniform3fv(u.uLine, o.line); gl.uniform3fv(u.uM, o.moon); gl.uniform4fv(u.uQuiet, o.quiet || [0, 0, 0, 1]);
  gl.disable(gl.DEPTH_TEST);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, w, h);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.SCISSOR_TEST);
};

/* ---------- the scene ---------- */
export const SPIRE = { x: 2.3, y: BASE + 10.4 + 4.9 + .3 }; // tip of the tallest tower
export const scene = (upload) => {
  const c = model(), rd = rider(), k = wingedKey(), cv = upload(c.geo), rv = upload(rd.geo), kv = upload(k.geo), flip = S(1, -1, 1);
  // Camera from pixels: `x` is where the tallest tower stands, `tip` and `sea` where it ends and where the lake starts (from the top).
  const D = 36, EY = 2.1;
  const camera = (w, h, o) => {
    const f = (o.sea - o.tip) / (SPIRE.y / D + EY * (1 / (D - 6) - 1 / D)), ex = o.dx || 0, ey = EY + (o.dy || 0), ez = D - (o.push || 0) * 12;
    const cx = o.x - f * SPIRE.x / D, cy = h - (o.sea - f * EY / (D - 6)), n = 1, far = 130;
    return { f, cx, cy, eye: [ex, ey, ez], far, V: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -ex, -ey, -ez, 1], P: [2 * f / w, 0, 0, 0, 0, 2 * f / h, 0, 0, 1 - 2 * cx / w, 1 - 2 * cy / h, (far + n) / (n - far), -1, 0, 0, 2 * far * n / (n - far), 0] };
  };
  // Screen point (px from the top left) at depth z in the world, and back
  const unproject = (cam, h, x, y, z) => { const d = cam.eye[2] - z; return [cam.eye[0] + (x - cam.cx) * d / cam.f, cam.eye[1] + (h - y - cam.cy) * d / cam.f, z]; };
  const project = (cam, h, p) => { const d = cam.eye[2] - p[2]; return [cam.cx + cam.f * (p[0] - cam.eye[0]) / d, h - cam.cy - cam.f * (p[1] - cam.eye[1]) / d, cam.f / d]; };
  const list = (t, s = {}) => {
    const out = [{ vao: cv, part: c.lake, flat: 1 }], solid = [{ vao: cv, part: c.stone }, { vao: cv, part: c.land }, { vao: cv, part: c.trees }];
    const boats = [0, 1, 2].map((i) => { const q = ((t * .012 + i * .37 + .16) % 1), x = mix(-17, 15, q); return { vao: cv, part: c.boat, W: M(T(x, Math.sin(t * 1.1 + i * 2) * .03, 10.5 + i * 2.1 + Math.sin(q * 6) * .8), RZ(Math.sin(t * .9 + i) * .04), S(.95)) }; });
    solid.push(...boats);
    const fly = [];
    if (s.rider) {
      const { p, vx = 0, vy = 0, dir = 1, k: size1 = 1 } = s.rider, W = M(T(...p), RY(dir > 0 ? -.25 : PI + .25), RZ(clamp(vy * .5, -.7, .7)), RX(clamp(vx * .15 * dir, -.4, .4)), S(size1));
      fly.push({ vao: rv, part: rd.body, W });
      let C = M(W, T(.24, .72, 0), RZ(.62));
      for (let i = 0; i < 4; i++) { C = M(C, RZ(-.2 + Math.sin(t * 9 - i * 1.1) * .16)); fly.push({ vao: rv, part: rd.cloak, W: C }); C = M(C, T(-.42, 0, 0)); }
      C = M(W, T(.3, .7, .06), RZ(-.1));
      for (let i = 0; i < 4; i++) { C = M(C, RZ(Math.sin(t * 12 - i * 1.3) * .3 + .06), RY(Math.sin(t * 7 - i) * .12)); fly.push({ vao: rv, part: rd.scarf, W: C }); C = M(C, T(-.3, 0, 0)); }
    }
    if (s.key) {
      const W = M(T(...s.key.p), RY(s.key.yaw || 0), RZ(s.key.roll || 0), S(s.key.k || .5)), f = Math.sin(t * 22);
      fly.push({ vao: kv, part: k.body, W }, { vao: kv, part: k.wing, W: M(W, T(.04, .2), RY(-.35 + f * .8)) }, { vao: kv, part: k.wing, W: M(W, T(-.04, .2), RY(PI + .35 - f * .8)) });
    }
    solid.concat(s.low ? fly : []).forEach((d) => out.push({ ...d, W: M(flip, d.W || I), mirror: 1 }));
    out.push({ vao: cv, part: c.peaks }, ...solid, ...fly);
    return out;
  };
  return { camera, project, unproject, list };
};
