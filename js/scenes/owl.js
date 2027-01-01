// The owl that carries the post: a barn owl built feather by feather. Forward is +z, up is +y; the right wing lies
// along +x and the left one is its mirror image. Nothing here is a copy of anyone's owl.
import { Geo, rng, mix, clamp, ease, unit, cross, M, I, T, S, RX, RY, RZ, TAU } from './engine.js?v=4';
import { of } from './matter.js?v=5';

const PI = Math.PI;
const CREAM = 0, TAN = 1, BROWN = 2, DARK = 3, DISC = 4, EYE = 5, HORN = 6, PAPER = 7, WAX = 8, FOLD = 9;
const plume = (tint, size = .05) => of('strand', tint, { rough: .85, size });
export const MATS = [
  plume([.62, .54, .42]), plume([.4, .24, .1]), plume([.24, .135, .058]), plume([.1, .058, .03]), plume([.7, .6, .46], .03),
  of('plain', [.012, .008, .006], { rough: .1 }), of('plain', [.34, .25, .15], { rough: .4 }), of('paper', [.62, .48, .29], { rough: .9, size: 0 }),
  of('plain', [.17, .012, .01], { rough: .3, size: .5 }), of('paper', [.3, .2, .1], { rough: .95, size: 0 }),
];

// A tone for the strand material: kept in the middle of a step, so that one feather is one colour
const tone = (x) => (Math.floor(clamp(x, .05, 1) * 96) + .5) / 97;
// One feather, from its root along +z, lying flat with its back up
const feather = (g, m, len, wid, mat, x, { bend = .08, cup = .22, n = 6 } = {}) => {
  const q = tone(x);
  g.put(m).sheet((s, t) => {
    const a = s * 2 - 1, w = wid * (t < .8 ? mix(.5, 1, ease(t / .4)) : Math.sqrt(Math.max(.0004, 1 - ((t - .8) / .2) ** 2)));
    return [a * w, -cup * wid * a * a - bend * len * t * t, t * len];
  }, 2, n, mat, { su: wid * 2, sv: len, aux: () => q });
};
// A frame on a surface: its back along the normal `n`, its length along `d`
const on = (p, n, d) => { const x = unit(cross(n, d)), z = cross(x, n); return [...x, 0, ...n, 0, ...z, 0, ...p, 1]; };

const wing = (g, r) => {
  // a row of feathers from x0 to x1: `a` is how far each leans outwards, from straight back to along the wing
  const row = (n, x0, x1, z, y, a0, a1, l0, l1, w, mat, o) => {
    for (let i = 0; i < n; i++) {
      const t = n > 1 ? i / (n - 1) : 0, a = mix(a0, a1, t) + (r() - .5) * .04, m = typeof mat === 'function' ? mat(t) : mat;
      feather(g, M(T(mix(x0, x1, t), y + i * .0016, z), RY(PI - a), RZ(.1)), mix(l0, l1, t) * (.96 + r() * .08), w, m, .45 + r() * .5, o);
    }
  };
  // small feathers wrapped round the front edge, so that no bone shows
  const edge = (n, line, q, len) => {
    const at = (t) => { const x = t * (line.length - 1), i = Math.min(line.length - 2, Math.floor(x)); return line[i].map((v, k) => mix(v, line[i + 1][k], x - i)); };
    for (let i = 0; i < n; i++) for (const b of [-1.15, -.5, .1, .7, 1.3]) { const p = at((i + .5) / n), c = Math.cos(b), h = Math.sin(b); feather(g, M(on([p[0], p[1] + h * q, p[2] + c * q], unit([0, h, c]), unit([.5, h > 0 ? .25 : -.25, -1])), RX(-.1)), len * (.9 + r() * .25), .03, b < 0 ? CREAM : mottle(), .5 + r() * .5, { n: 3, cup: .3 }); }
  };
  const mottle = () => (r() < .24 ? DARK : r() < .5 ? BROWN : TAN);
  // from the shoulder to the wrist
  row(10, .0, .62, -.02, -.016, -.06, .26, .56, .62, .062, CREAM, { bend: .1 });
  row(10, .01, .63, -.02, .0, -.06, .26, .55, .61, .062, (t) => (t * 10 % 2 < 1 ? TAN : BROWN), { bend: .1 });
  row(12, -.02, .62, .0, .022, -.05, .22, .34, .36, .05, mottle); row(13, -.02, .62, .05, .036, 0, .2, .22, .23, .044, mottle); row(14, -.02, .63, .1, .04, .05, .2, .15, .15, .038, () => (r() < .6 ? TAN : BROWN));
  row(12, 0, .62, .02, -.03, 0, .2, .3, .32, .05, CREAM); row(13, 0, .62, .08, -.036, 0, .2, .18, .18, .042, CREAM);
  g.put(I).tube([[-.06, .004, .02], [.2, .012, .09], [.42, .012, .12], [.64, .004, .1]], (t) => mix(.042, .022, t), { sides: 8, mat: BROWN, aux: () => tone(.8) });
  edge(22, [[-.06, .004, .02], [.2, .012, .09], [.42, .012, .12], [.64, .004, .1]], .036, .1);
  const arm = g.part();
  // the hand: its feathers open like a fan
  row(10, .0, .3, -.03, -.014, .3, 1.36, .66, .74, .056, CREAM, { bend: .07 });
  row(10, .0, .31, -.03, .0, .3, 1.36, .65, .75, .056, (t) => (t > .72 ? DARK : t * 10 % 2 < 1 ? BROWN : TAN), { bend: .07 });
  row(9, 0, .3, -.005, .02, .28, 1.25, .34, .34, .046, mottle); row(9, 0, .3, .03, .034, .3, 1.2, .2, .19, .04, mottle);
  row(9, 0, .3, .0, -.03, .28, 1.2, .3, .3, .046, CREAM);
  g.put(I).tube([[-.03, .004, .09], [.14, .006, .08], [.32, .002, .02]], (t) => mix(.022, .009, t), { sides: 7, mat: BROWN, aux: () => tone(.8) });
  edge(13, [[-.03, .004, .09], [.14, .006, .08], [.32, .002, .02]], .02, .085);
  return { arm, hand: g.part() };
};

const GIRTH = [[-.62, .03], [-.5, .1], [-.34, .19], [-.12, .27], [.1, .3], [.28, .27], [.42, .21], [.52, .16]];
const girth = (z) => { for (let i = 1; i < GIRTH.length; i++) if (z <= GIRTH[i][0]) { const [a, b] = [GIRTH[i - 1], GIRTH[i]]; return mix(a[1], b[1], ease((z - a[0]) / (b[0] - a[0]))); } return .16; };

const trunk = (g, r) => {
  g.put(RX(PI / 2)).lathe(GIRTH.map(([z, q]) => [q * .97, z]), { seg: 28, mat: CREAM, aux: () => tone(.4) });
  for (let j = 0; j < 19; j++) {
    const z = mix(.46, -.56, j / 18), q = girth(z), n = Math.round(9 + q * 62);
    for (let i = 0; i < n; i++) {
      const a = (i + (j % 2) / 2 + (r() - .5) * .3) / n * TAU, c = Math.cos(a), s = Math.sin(a), slope = (girth(z + .03) - girth(z - .03)) / .06, back = s > .3 + (r() - .5) * .3;
      const nn = unit([c, s, -slope]), mat = back ? (r() < .2 ? DARK : r() < .5 ? BROWN : TAN) : r() < .04 ? TAN : CREAM;
      feather(g, M(on([c * q, s * q * .96, z], nn, [0, 0, -1]), RX(-.13 + (r() - .5) * .1)), .15 + .05 * r(), .046 + .014 * r(), mat, .5 + r() * .5, { n: 4, cup: .3, bend: .12 });
    }
  }
  return g.part();
};

const tail = (g, r) => {
  for (const [y, k, mat, l] of [[-.012, 1, CREAM, .44], [.0, 1, TAN, .43], [.016, .8, BROWN, .24]]) for (let i = 0; i < 9; i++) {
    const u = i / 4 - 1;
    feather(g, M(T(u * .05, y - Math.abs(u) * .012, -.5), RY(PI - u * .5 * k)), l * (1 - .1 * Math.abs(u)), .054, mat === TAN && i % 2 ? BROWN : mat, .5 + r() * .45, { bend: .05 });
  }
  return g.part();
};

// The face is a heart-shaped dish: a dip at the brow, a point at the chin, a ridge down to the beak
const bell = (x, w) => Math.exp(-((x / w) ** 2));
const heart = (a) => .245 * (1 - .2 * bell(Math.atan2(Math.sin(a - PI / 2), Math.cos(a - PI / 2)), .3) + .05 * bell(Math.atan2(Math.sin(a + PI / 2), Math.cos(a + PI / 2)), .5) + .04 * Math.abs(Math.cos(a)));
const dish = (x, y, q) => .175 + .065 * q ** 2.4 - .05 * (bell(x - .088, .06) + bell(x + .088, .06)) * bell(y - .015, .07) + .055 * bell(x, .03) * clamp(1 - q * .7) * ease((y + .2) / .14);
const head = (g, r) => {
  g.put(T(0, 0, -.055)).ball(.205, { mat: BROWN, seg: 26, rings: 18, aux: () => tone(.4) });
  for (let j = 0; j < 12; j++) { // the back of the head, in rows that run from the face to the neck
    const b = mix(.98, 2.75, j / 11), n = Math.round(8 + 22 * Math.sin(b));
    for (let i = 0; i < n; i++) {
      const a = (i + (j % 2) / 2) / n * TAU, p = [Math.sin(b) * Math.cos(a), Math.sin(b) * Math.sin(a), Math.cos(b)], low = p[1] < -.45, d = [Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), -Math.sin(b)];
      feather(g, M(on(p.map((v) => v * .25), p, d), RX(-.16)), .1 + .03 * r(), .036 + .01 * r(), low ? CREAM : r() < .25 ? DARK : r() < .55 ? BROWN : TAN, .5 + r() * .5, { n: 3, cup: .3 });
    }
  }
  g.put(I).sheet((s, t) => { const a = s * TAU, q = t * heart(a), x = Math.cos(a) * q, y = Math.sin(a) * q; return [x, y, dish(x, y, t)]; }, 72, 16, DISC, { su: 3.4, sv: .24, aux: (s, t) => { const a = s * TAU, q = t * heart(a), x = Math.abs(Math.cos(a) * q), y = Math.sin(a) * q; return .97 - .5 * bell(x - .088, .045) * bell(y - .015, .05); } });
  for (let i = 0; i < 62; i++) { // and a dark frill round it
    const a = (i + r() * .4) / 62 * TAU, q = heart(a), c = Math.cos(a), s = Math.sin(a), n = unit([c * .5, s * .5, .8]);
    feather(g, M(on([c * q * .96, s * q * .96, .225], n, unit([c, s, -.75]))), .07, .02, i % 3 ? TAN : DARK, .5 + r() * .5, { n: 3 });
  }
  [-1, 1].forEach((k) => g.put(T(k * .088, .015, .15)).ball(.05, { mat: EYE, seg: 20, rings: 14, aux: () => .9 }));
  g.put(I).tube([[0, .0, .225], [0, -.035, .258], [0, -.07, .262], [0, -.1, .245]], (t) => mix(.023, .005, t ** 1.4), { sides: 9, mat: HORN, aux: () => .9 });
  return g.part();
};

const legs = (g) => {
  [-1, 1].forEach((k) => {
    g.put(I).tube([[k * .1, -.2, -.06], [k * .1, -.3, -.02], [k * .1, -.37, .0]], (t) => mix(.06, .024, t), { sides: 9, mat: CREAM, aux: () => tone(.8) });
    [-.035, 0, .035].forEach((x) => g.put(I).tube([[k * .1, -.36, .005], [k * .1 + x, -.385, .035], [k * .1 + x * 1.2, -.425, .034], [k * .1 + x * 1.2, -.455, .018]], (t) => mix(.0135, .004, t), { sides: 6, mat: HORN, aux: () => .8 }));
  });
  return g.part();
};
const letter = (g) => {
  const w = .58, h = .37;
  g.put(T(0, -h / 2, 0)).slab(w, h, .022, PAPER, { edge: .006 });
  const line = (a, b) => g.put(I).tube([a, b], .0032, { sides: 4, mat: FOLD });
  line([-w / 2 + .01, -.008, .0115], [0, -.2, .0125]); line([w / 2 - .01, -.008, .0115], [0, -.2, .0125]); line([-w / 2 + .01, -h + .01, .0115], [-.07, -.155, .0115]); line([w / 2 - .01, -h + .01, .0115], [.07, -.155, .0115]);
  g.put(M(T(0, -.2, .01), RX(PI / 2))).lathe([[.058, 0], [.064, .008], [.058, .02], [.044, .022], [.04, .015], [0, .016]], { seg: 24, mat: WAX });
  return g.part();
};

export const owl = () => {
  const g = new Geo(), r = rng(41), w = wing(g, r), c = { trunk: trunk(g, r), tail: tail(g, r), head: head(g, r), legs: legs(g), letter: letter(g) };
  // s: { beat: where the wings are in their stroke, glide 0..1, way: -1..1 left or right, climb, bank, mail }
  const list = (s) => {
    const up = mix(.1 + .62 * Math.sin(s.beat), .2, s.glide), tip = mix(-.12 + .52 * Math.sin(s.beat - 1.15), .1, s.glide), fold = mix(.16 * (1 + Math.cos(s.beat)), .05, s.glide);
    const B = M(RX(.2), RZ(-s.bank), RY(s.way * .86), RX(-.16 - s.climb), T(0, -.05 * Math.sin(s.beat) * (1 - s.glide), 0)), out = [];
    out.push({ part: c.trunk, W: B }, { part: c.tail, W: M(B, T(0, .02, 0), RX(.05 + .08 * Math.sin(s.beat - .6))) }, { part: c.head, W: M(B, T(0, .13, .5), RY(-s.way * .5), RX(.16 + s.climb * .8)) }, { part: c.legs, W: B });
    if (s.mail) out.push({ part: c.letter, W: M(B, T(0, -.4, .018), RY(-s.way * .34), RX(.12 * Math.sin(s.beat - 1.6))) });
    for (const k of [1, -1]) { const A = M(B, S(k, 1, 1), T(.17, .12, .16), RZ(up), RY(fold)); out.push({ part: w.arm, W: A }, { part: w.hand, W: M(A, T(.62, 0, .02), RZ(tip), RY(-fold * .6)) }); }
    return out;
  };
  return { geo: g, list };
};
