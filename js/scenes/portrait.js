// The headmaster's portrait in the hall: a carved frame with a study behind it, and Dumbledore in his chair.
// He is modelled here from the books' description (long silver beard, half-moon spectacles, crooked nose).
// Units: the frame's front face is z = 0, its middle is the origin.
import { Geo, curve, rng, mix, clamp, ease, M, I, T, S, RX, RY, RZ, TAU, upload } from './engine.js?v=4';
import { of, show } from './matter.js?v=5';

const PI = Math.PI, OW = 3.2, OH = 4.1, RIM = .5, SILL = [0, -1, 0, OH / 2];
export const SIZE = [OW + RIM * 2, OH + RIM * 2];
const GILT = 0, PANEL = 1, RED = 2, TAN = 3, INK = 4, SKIN = 5, WHITE = 6, IRIS = 7, PUPIL = 8, SILVER = 9, UNDER = 10, ROBE = 11, HAT = 12, TRIM = 13, WIRE = 14, LENS = 15, LEATHER = 16, OAK = 17, LID = 18, CARVED = 19, LINING = 20;
const MATS = [
  of('plain', [.3, .195, .085], { metal: .8, rough: .6, size: .3 }), of('upright', [.06, .031, .015], { rough: .55, size: .9 }), of('leather', [.11, .018, .012], { rough: .5, size: .4 }), of('leather', [.14, .082, .04], { rough: .55, size: .4 }), of('leather', [.035, .03, .027], { rough: .5, size: .4 }),
  of('cloth', [.45, .28, .2], { rough: .56, size: 3.4, bump: .12 }), of('plain', [.4, .36, .3], { rough: .16 }), of('plain', [.1, .125, .13], { rough: .1 }), of('plain', [.004, .004, .004], { rough: .08 }),
  of('strand', [.43, .405, .365], { rough: .62, size: 1.6 }), of('strand', [.19, .175, .155], { rough: .8, size: 1.6 }), of('cloth', [.041, .031, .035], { rough: .92, size: 1.6, bump: 1.2 }), of('cloth', [.037, .028, .032], { rough: .92, size: 1.4, bump: 1.4 }),
  of('plain', [.3, .2, .09], { metal: .6, rough: .6, size: .2 }), of('plain', [.62, .42, .17], { metal: 1, rough: .24 }), of('glass', [.8, .8, .78]), of('leather', [.085, .026, .018], { rough: .5, size: .5 }), of('turned', [.11, .055, .026], { rough: .42, size: .5 }), of('cloth', [.4, .23, .165], { rough: .52, size: 2, bump: .12 }),
  of('sawn', [.1, .052, .025], { rough: .44, size: .7, bump: .8 }), of('cloth', [.05, .0085, .007], { rough: .9, size: 1.4, bump: 1.2 })];

/* ---------- the face: a ball pushed about until somebody looks back ---------- */
const bell = (x, w) => Math.exp(-(x * x) / (w * w));
const EX = .34, EY = .15;
const bent = (y) => .034 * Math.sin(y * 10.5 + .9) * bell(y + .02, .36); // the nose has been broken, twice
const relief = (x, y, z) => {
  const f = ease(z * 1.7), a = Math.abs(x), n = x - bent(y), d = Math.hypot((a - EX) / 1.25, y - EY);
  const len = clamp((.34 - y) / .6), ridge = ease((.38 - y) / .2) * ease((y + .34) / .09);
  const out = .1 * bell(y - .36, .085) * bell(a - .3, .27) - .21 * bell(a - EX, .17) * bell(y - EY, .13)
    + bell(n, mix(.07, .125, len ** 2)) * ridge * (.17 + .34 * len ** 1.2 + .05 * bell(y - .1, .07)) + .11 * bell(Math.abs(n) - .125, .05) * bell(y + .25, .055)
    + .05 * bell(d - .2, .035) * ease((EY - y) * 8) - .035 * bell(d - .265, .02) * ease((EY - y) * 8)
    + .1 * bell(a - .54, .17) * bell(y + .03, .13) - .12 * bell(a - .5, .17) * bell(y + .42, .2) - .055 * bell(a - (.2 + .55 * (-.2 - y)), .035) * ease((-.14 - y) * 9) * ease((y + .6) * 6)
    - .07 * bell(a - .82, .2) * bell(y - .34, .25) + .016 * Math.sin(y * 62 + Math.cos(x * 5) * .8) * bell(y - .6, .17) * bell(x, .5)
    + .016 * Math.sin(Math.atan2(y - EY, a - EX) * 15) * bell(d - .36, .07) * ease((a - .44) * 8) - .02 * bell(a - .07, .022) * bell(y - .36, .08)
    - .05 * bell(y + .45, .025) * bell(x, .24) + .05 * bell(y + .52, .045) * bell(x, .17);
  return out * f;
};
const sculpt = ([x, y, z]) => [x * (1 - .27 * clamp(-y) ** 1.5) * .93, y * 1.3, z * (1 - .08 * clamp(-y)) + relief(x, y, z)];
// How much daylight reaches a spot of the face: less in the sockets, under the nose and under the hat
const cave = (y, ang, r) => {
  const x = r * Math.sin(ang), z = r * Math.cos(ang), a = Math.abs(x);
  return z < 0 ? .5 : clamp(1 - .5 * bell(a - EX, .16) * bell(y - EY - .03, .11) - .4 * bell(y + .33, .06) * bell(x, .2) - .55 * ease((y - .42) / .24) - .35 * bell(y + .45, .03) * bell(x, .24) - .4 * ease((a - .7) * 4), .15);
};
const skinAt = (x, y, lift = 0) => { const z = Math.sqrt(Math.max(.02, 1 - x * x - y * y)), p = sculpt([x, y, z]); return [p[0] + x * lift, p[1] + y * lift * .5, p[2] + z * lift]; };

/* ---------- hair: every lock is its own tapering, wavering tube ---------- */
const lock = (g, r, pts, thick, { wave = .05, mat = SILVER, n = 5, hairs = 5, lo = .55, hi = 1, tip = .12 } = {}) => {
  const ph = r() * TAU, k = 5 + r() * 5, path = curve(pts, n), N = path.length - 1, tone = mix(lo, hi, r());
  path.forEach((p, i) => { const t = i / N, w = wave * ease(t * 2.2); p[0] += Math.sin(t * k + ph) * w; p[2] += Math.cos(t * k * 1.2 + ph) * w * .6; });
  for (let h = 0; h < hairs; h++) {
    const a = h * 2.4 + ph, d = hairs > 1 ? thick * (.35 + .9 * r()) : 0, end = Math.round(N * mix(.78, 1, r())), q = (Math.floor(clamp(tone + (r() - .5) * .22, .4) * 96) + .5) / 97, sway = r() * TAU;
    g.tube(path.slice(0, end + 1).map(([x, y, z], i) => { const t = i / N, f = d * (1 - .75 * t ** 2) * (1 + .35 * Math.sin(t * 9 + sway)); return [x + Math.cos(a) * f, y, z + Math.sin(a) * f]; }), (t) => thick * (hairs > 1 ? .42 : 1) * (t < .1 ? mix(.5, 1, t / .1) : mix(1, tip, ((t - .1) / .9) ** 1.5)), { sides: 3, mat, aux: () => q, caps: false });
  }
};

// A moulding swept round the opening: profile of [distance from the opening, z], mitred at the corners
const sweep = (g, prof, w, h, mat, aux) => {
  const P = curve(prof, 4), N = P.length - 1, pick = (t) => { const x = t * N, i = Math.min(N - 1, Math.floor(x)), q = x - i; return [mix(P[i][0], P[i + 1][0], q), mix(P[i][1], P[i + 1][1], q)]; };
  for (let k = 0; k < 4; k++) {
    const flat = k % 2 === 0, L = (flat ? w : h) / 2, H = (flat ? h : w) / 2;
    g.put(RZ(k * PI / 2)).sheet((s, t) => { const [d, z] = pick(t); return [(s * 2 - 1) * (L + d), H + d, z]; }, 1, N * 2, mat, { su: L * 2, sv: 1, aux: (s, t) => aux(pick(t)[0]) });
  }
  g.put(I);
};
const rosette = (g, x, y, z, R, petals, mat) => g.put(T(x, y, z)).sheet((s, t) => { const a = s * TAU, c = Math.cos(a * petals), q = R * t * (1 + .1 * c * t); return [Math.cos(a) * q, Math.sin(a) * q, R * (.42 * (1 - t ** 2.2) + .16 * c * Math.sin(PI * t) - .22 * bell(t - .36, .08))]; }, petals * 10, 12, mat, { su: 3, aux: (s, t) => .55 + .45 * (1 - t) + .2 * Math.cos(s * TAU * petals) * t });
const scroll = (g, m, mat) => { // a C-scroll that runs out into a leaf
  const p = Array.from({ length: 40 }, (_, i) => { const t = i / 39, a = mix(-4.6 * PI / 2, PI / 2, t), r = mix(.02, .17, t); return [Math.cos(a) * r, Math.sin(a) * r, .05 * (1 - t)]; }), e = p[p.length - 1];
  g.put(m).tube([...p, [e[0] - .16, e[1] + .035, 0], [e[0] - .36, e[1] + .02, -.01], [e[0] - .6, e[1] - .05, -.02], [e[0] - .82, e[1] - .05, -.03]], (t) => (.018 + .034 * bell(t - .72, .2)) * Math.sqrt(clamp((1 - t) * 6, .01)), { sides: 8, mat });
};

const model = (rich) => {
  const few = (n) => Math.round(n * rich), g = new Geo(), r = rng(41), R = (a, b) => mix(a, b, r());
  /* the frame */
  sweep(g, [[0, -.34], [0, -.16], [.05, -.12], [.1, -.17], [.15, -.15], [.2, -.05], [.28, -.01], [.35, -.05], [.38, -.1], [.42, -.06], [.47, -.07], [.5, -.13], [.5, -.34]], OW, OH, CARVED, (d) => .55 + .45 * bell(d - .27, .1) + .3 * bell(d - .45, .03));
  for (let k = 0; k < 4; k++) { const flat = k % 2 === 0, L = flat ? OW : OH, H = (flat ? OH : OW) / 2 + .1, n = Math.round(L / .11); for (let i = 0; i <= n; i++) g.put(M(RZ(k * PI / 2), T((i / n - .5) * (L + .16), H, -.13))).ball(.036, { mat: GILT, seg: 9, rings: 6 }); }
  [-1, 1].forEach((x) => [-1, 1].forEach((y) => {
    const cx = x * (OW / 2 + .25), cy = y * (OH / 2 + .25);
    rosette(g, cx, cy, -.03, .3, 8, GILT); g.put(T(cx, cy, .1)).ball(.06, { mat: GILT, seg: 16, rings: 10 });
    scroll(g, M(T(cx - x * .5, cy + y * .02, 0), S(x, y, 1)), GILT); scroll(g, M(T(cx + x * .02, cy - y * .5, 0), S(x, y, 1), RZ(PI / 2), S(1, -1, 1)), GILT);
  }));
  rosette(g, 0, OH / 2 + .27, -.03, .27, 7, GILT); g.put(T(0, OH / 2 + .27, .08)).ball(.055, { mat: GILT, seg: 16, rings: 10 });
  [-1, 1].forEach((k) => { rosette(g, k * (OW / 2 + .26), 0, -.03, .2, 6, GILT); scroll(g, M(T(k * .46, OH / 2 + .28, 0), S(k, 1, 1)), GILT); });
  g.put(T(0, -OH / 2 - .25, .005)).slab(1.56, .3, .07, GILT, { edge: .03 }).put(T(0, -OH / 2 - .25, .045)).slab(1.44, .2, .02, INK, { edge: .008 });
  [-1, 1].forEach((k) => g.put(T(k * .67, -OH / 2 - .25, .058)).ball(.018, { mat: GILT, seg: 10, rings: 8 }));
  const frame = g.put(I).part();

  /* the study behind it */
  const Z = -2.7, X = OW / 2 + .02, Y = OH / 2 + .02;
  g.put(T(0, 0, Z)).slab(OW + .4, OH + .4, .1, PANEL, { edge: .01, aux: .5 });
  [-1, 1].forEach((k) => g.put(M(T(k * (X + .05), 0, (Z - .3) / 2), RY(PI / 2))).slab(-Z - .2, OH + .3, .1, PANEL, { edge: .01, aux: .4 }));
  [-1, 1].forEach((k) => g.put(T(0, k * (Y + .05), (Z - .3) / 2)).slab(OW + .3, .1, -Z - .2, OAK, { edge: .01, aux: .4 }));
  [1.12, .1, -.92].forEach((y, row) => {
    g.put(T(0, y, Z + .3)).slab(OW, .07, .56, OAK, { edge: .012, aux: .75 });
    for (let x = -X + .08; x < X - .1;) {
      const w = R(.09, .2), h = R(.5, .8) * (row ? 1 : .92), lean = r() < .12 ? R(.06, .16) : 0, mat = [RED, TAN, INK, TAN, LEATHER][Math.floor(r() * 5)];
      if (r() < .93) {
        g.put(M(T(x + w / 2, y + .035 + h / 2, Z + .28 + R(0, .05)), RZ(-lean))).slab(w * .94, h, .42, mat, { edge: .025, aux: .8 });
        if (r() < .6) [.16, .8].forEach((q) => g.put(M(T(x + w / 2, y + .035 + h / 2, Z + .31), RZ(-lean), T(0, h * (q - .5), 0))).slab(w * .96, .018, .44, TRIM, { edge: .004, aux: .8 }));
      }
      x += w + .006 + lean * .4;
    }
  });
  /* his chair */
  const back = (s, t) => { const a = PI * s, h = .72 + .58 * Math.sin(a) ** .8; return [Math.cos(a) * 1.02 * t, mix(-2.2, h, t), -1.72 - .05 * t * t]; };
  g.put(I).sheet(back, 48, 8, LEATHER, { su: 4, sv: 3, aux: () => .8 });
  g.tube(Array.from({ length: 41 }, (_, i) => { const p = back(i / 40, 1); return [p[0] * 1.03, p[1] + .03, p[2] + .03]; }), .07, { sides: 10, mat: OAK, aux: () => .8 });
  [-1, 1].forEach((k) => g.put(T(k * 1.05, -2.3, -1.69)).lathe(curve([[.08, 0], [.08, 2.6], [.11, 2.7], [.06, 2.82], [.08, 2.95], [.13, 3.08], [.07, 3.24], [0, 3.34]], 4), { seg: 20, mat: OAK, aux: () => .85 }));
  const study = g.put(I).part();

  /* robes: shoulders, folds, a standing collar and two bands of gold thread */
  const body = curve([[1.6, -2.45], [1.55, -1.95], [1.43, -1.45], [1.14, -1.02], [.72, -.8], [.42, -.66], [.34, -.5]], 6);
  const fold = ([x, y, z]) => { const a = Math.atan2(x, z), d = clamp((-.7 - y) / 1.1), k = 1 + d * (.05 * Math.sin(a * 11 + Math.sin(y * 2.2) * 1.2) + .03 * Math.sin(a * 23 + y * 3)); return [x * k, y, z * k]; };
  g.put(M(T(0, 0, -1.08), S(1, 1, .44)), fold).lathe(body, { seg: 120, mat: ROBE, aux: (y, a) => .62 + .38 * clamp(Math.sin(a * 11 + Math.sin(y * 2.2) * 1.2) * .5 + .6) });
  const wide = (y) => { for (let i = 1; i < body.length; i++) if (y <= body[i][1]) return mix(body[i - 1][0], body[i][0], clamp((y - body[i - 1][1]) / (body[i][1] - body[i - 1][1]))); return .34; };
  [-1, 1].forEach((k) => {
    const band = (o, rad) => g.put(I).tube(Array.from({ length: 24 }, (_, i) => { const y = mix(-.62, -2.4, i / 23), x = k * (o + .26 * ease(i / 12)), w = wide(y), q = fold([x, y, Math.sqrt(Math.max(.01, w * w - x * x))]); return [q[0], y, -1.072 + .44 * q[2]]; }), rad, { sides: 8, mat: TRIM });
    band(.5, .016); band(.6, .016);
  });
  g.put(M(T(0, -.62, -1.06), RX(.1))).lathe(curve([[.5, -.14], [.47, .05], [.52, .26], [.6, .38], [.58, .39], [.49, .26]], 4), { seg: 60, mat: LINING, a0: 1.05, a1: TAU - 1.05, aux: () => .8 });
  const robe = g.put(I).part();

  /* the head, in units of its own half-height */
  g.put(I, sculpt).ball(1, { mat: SKIN, seg: 150, rings: 120, aux: cave });
  [-1, 1].forEach((k) => g.put(M(T(k * EX * .93, EY * 1.3, .665), S(1, .94, 1))).sheet((s, t) => { const a = mix(-1.45, 1.45, s), b = mix(-.34, -2, t); return [.178 * Math.sin(a), .178 * Math.cos(a) * Math.sin(b), .178 * Math.cos(a) * Math.cos(b)]; }, 20, 8, LID, { aux: (s, t) => .75 - .3 * t }));
  g.put(T(0, .1, -.32)).ball(.97, { mat: UNDER, seg: 30, rings: 20, aux: () => .4 }); // dark behind the hair; it turns with the head, or it would show through the face
  const skull = g.put(I).part();
  g.ball(.16, { mat: WHITE, seg: 24, rings: 16, aux: (y) => .78 - .3 * clamp(y / .16) });
  [[.162, .46, IRIS], [.164, .2, PUPIL]].forEach(([q, a, mat]) => g.sheet((s, t) => { const u = s * TAU, v = a * t; return [q * Math.sin(v) * Math.cos(u), q * Math.sin(v) * Math.sin(u), q * Math.cos(v)]; }, 24, 4, mat, { aux: (s, t) => (mat === IRIS ? 1 - .55 * ease((t - .7) / .3) : 1) }));
  const eye = g.part();
  g.sheet((s, t) => { const a = mix(-1.5, 1.5, s), b = t * 2; return [.18 * Math.sin(a), .18 * Math.cos(a) * Math.sin(b), .18 * Math.cos(a) * Math.cos(b)]; }, 24, 12, LID, { aux: (s, t) => .62 + .25 * (1 - t) });
  g.tube(Array.from({ length: 13 }, (_, i) => { const a = mix(-1.3, 1.3, i / 12); return [.183 * Math.sin(a), 0, .183 * Math.cos(a)]; }), .008, { sides: 5, mat: UNDER });
  const lid = g.part();

  /* half-moon spectacles, low on the nose */
  const LY = -.02, LZ = 1.12, LR = .25;
  [-1, 1].forEach((k) => {
    const x0 = k * .36, half = Array.from({ length: 21 }, (_, i) => { const a = PI + PI * i / 20, x = x0 + Math.cos(a) * LR; return [x, LY + Math.sin(a) * LR * .92, LZ - .1 * x * x]; });
    g.put(I).tube([...half, half[0], half[1]], .0135, { sides: 7, mat: WIRE, caps: false });
    g.tube([[k * (.36 + LR), LY, half[k > 0 ? 20 : 0][2]], [k * .78, LY + .04, .82], [k * .93, LY + .08, .3], [k * .95, LY + .05, 0]], .012, { sides: 6, mat: WIRE });
  });
  g.tube(curve([[-.11, LY, LZ], [-.09, LY + .07, LZ + .12], [0, LY + .11, LZ + .245], [.09, LY + .07, LZ + .12], [.11, LY, LZ]], 5), .0135, { sides: 7, mat: WIRE });
  const specs = g.part();
  [-1, 1].forEach((k) => g.put(T(k * .36, LY, LZ - .02)).sheet((s, t) => { const a = PI + PI * s; return [Math.cos(a) * LR * t, Math.sin(a) * LR * .92 * t, .03 * (1 - t * t)]; }, 24, 4, LENS));
  const lenses = g.put(I).part();

  /* brows, moustache and the short beard along the jaw: these move with the face */
  [-1, 1].forEach((k) => {
    for (let i = 0; i < 40; i++) {
      const q = i / 39, x = k * mix(.1, .66, q), y = .3 + .07 * Math.sin(q * 2.6) + R(-.03, .035), a = skinAt(x, y, -.01), L = mix(.15, .3, Math.sin(q * 2.4)) * R(.8, 1.2);
      lock(g, r, [a, [a[0] + k * L * .45, a[1] + L * .28, a[2] + .07], [a[0] + k * L * .95, a[1] + L * .12 - q * .07, a[2] + .05 - q * .07]], .024, { wave: .008, n: 4, hairs: 4, lo: .6 });
    }
    for (let i = 0; i < few(64); i++) {
      const q = Math.sqrt(r()), y0 = -.335 - .05 * q, a = skinAt(k * mix(.015, .3, q), y0), d = R(.9, 1.15), f = R(-.04, .07);
      lock(g, r, [a, [k * mix(.06, .42, q), y0 * 1.3 - .09, a[2] + .1 + f], [k * mix(.12, .58, q), -.86 * d, 1.08 + f - q * .1], [k * mix(.16, .66, q), -1.4 * d, 1.02 + f], [k * mix(.14, .58, q), -2 * d, 1.04 + f]], R(.026, .04), { wave: .06, hairs: 6, lo: .66 });
    }
  });
  for (let i = 0; i < few(230); i++) {
    const u = R(-1, 1), a = u * 1.38, yr = mix(-.6, -.02, Math.abs(u) ** 1.7) + R(-.13, .05), c = Math.sqrt(1 - yr * yr), s = skinAt(Math.sin(a) * c, yr, -.02), L = R(.6, 1.25), sd = Math.sin(a), cd = Math.cos(a);
    lock(g, r, [s, [s[0] + sd * .1, s[1] - .2 * L, s[2] + cd * .1], [sd * .84, s[1] - .6 * L, .2 + cd * .74], [sd * .7, s[1] - 1.15 * L, .42 + cd * .5]], R(.026, .042), { wave: .07, hairs: 4, lo: .5 });
  }
  const whiskers = g.part();

  /* the long beard and the hair: they follow more slowly */
  const fall = (s, t) => { const u = s * 2 - 1, y = mix(-.5, -4.6, t), w = mix(.74, .4, ease(t * 1.1)); return [Math.sin(u * 1.35) * w, y, .18 + Math.cos(u * 1.35) * mix(.66, .74, t) + .62 * ease(t * 1.7)]; };
  g.sheet(fall, 30, 20, UNDER, { su: 4, sv: 10, aux: () => .5 });
  for (let i = 0; i < few(300); i++) {
    const u = R(-1, 1), front = r(), L = R(2.4, 4.4), w = mix(.84, 1.02, front), y0 = R(-.5, -1.5), p = (t) => { const y = y0 - L * t, b = fall(u * .5 + .5, clamp((-.5 - y) / 4.1)); return [b[0] * w, y, b[2] + .03 + .1 * front]; };
    lock(g, r, [p(0), p(.25), p(.5), p(.75), p(1)], R(.03, .055), { wave: .1, n: 5, hairs: 5, lo: mix(.4, .66, front), tip: .1 });
  }
  const beard = g.part();
  [-1, 1].forEach((k) => {
    for (let i = 0; i < few(120); i++) {
      const q = r(), a = mix(1.12, 2.5, q), y0 = R(.25, .75), d = R(.96, 1.14), sx = Math.sin(a), cz = Math.cos(a), L = R(.85, 1.15);
      lock(g, r, [[k * sx * .9, y0, cz * .9], [k * (sx * 1.02 + .03) * d, y0 - .6, cz * .94], [k * (.98 + .1 * q) * d, -1.05 * L, .18 - .5 * q], [k * mix(.95, 1.3, r()) * d, -1.85 * L, .8 - .55 * q], [k * mix(.86, 1.3, r()), -3 * L, 1.05 - .5 * q]], R(.034, .058), { wave: .1, n: 5, hairs: 5, lo: .36, hi: .9 });
    }
  });
  const hair = g.put(I).part();

  /* the hat: a wide, tired brim and a crown that has started to fold */
  const slump = ([x, y, z]) => {
    const h = clamp((y - .1) / 2.1), a = Math.atan2(x, z), c = 1 + .085 * clamp(h * 3) * Math.sin(y * 12 + Math.sin(a * 2 + y * 2) * 1.6) + .045 * Math.sin(a * 3 + y * 4) * clamp(h * 4), edge = y < .25 ? clamp((Math.hypot(x, z) - 1.02) / .75) : 0;
    return [x * c + .62 * h ** 2.2 + .1 * Math.sin(h * 7) * h, y - .42 * h ** 3 + edge * (.09 * Math.sin(a * 2 + .7) + .05 * Math.sin(a * 5) - .1 * edge), z * c - .5 * h ** 1.6];
  };
  const HM = M(T(0, .8, -.06), RX(-.17), RZ(.05));
  g.put(HM, slump).lathe(curve([[.9, -.02], [1.35, -.05], [1.74, -.03], [1.77, 0], [1.74, .03], [1.35, .03], [1.06, .07], [1, .2], [.92, .5], [.74, .95], [.52, 1.4], [.3, 1.85], [.12, 2.2], [0, 2.34]], 7), { seg: 96, mat: HAT, aux: (y, a, q) => (y < 0 && q < 1.7 ? .45 : .9) });
  g.put(HM, slump).lathe(curve([[1.05, .1], [1.075, .12], [1.06, .24], [1.02, .36], [1, .38]], 3), { seg: 96, mat: LINING });
  const hat = g.put(I).part();
  return { geo: g, frame, study, robe, skull, eye, lid, specs, lenses, whiskers, beard, hair, hat };
};

/* ---------- drawing him ---------- */
// The view goes through the frame as through a window: what is at z = 0 lands on the same pixels wherever the eye is.
// q: pixels per unit at the frame; (ex, ey): where the reader's eye is, sideways from the middle
export const portrait = (rich = 1) => {
  const c = model(rich), vao = upload(c.geo), D = 11, near = 2, far = 40, HEAD = [0, .33, -1.1], K = .585;
  const view = (w, h, q, ex, ey) => {
    const f = q * D, cx = w / 2 + q * ex, cy = h / 2 + q * ey;
    return { eye: [ex, ey, D], far, V: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -ex, -ey, -D, 1], P: [2 * f / w, 0, 0, 0, 0, 2 * f / h, 0, 0, 1 - 2 * cx / w, 1 - 2 * cy / h, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0] };
  };
  // s: { wake 0..1, yaw, pitch, ex, ey: where the eyes point beyond the head, blink 0..1, nod, talk 0..1 }
  const list = (t, s) => {
    const nap = 1 - ease(s.wake), breath = Math.sin(t * mix(1.5, 1.15, nap)), yaw = s.yaw * (1 - nap), pitch = mix(s.pitch, .22, nap) + breath * mix(.006, .022, nap) + s.nod * .2 + s.talk * Math.sin(t * 7.3) * .012, roll = nap * .13 + yaw * -.06;
    const pose = (k) => M(T(HEAD[0], HEAD[1] - .62, HEAD[2] - .1), RY(yaw * k), RX(pitch * k), RZ(roll * k), T(0, .62 - nap * .05, .1), S(K)), W = pose(1), slow = pose(.5), rise = M(T(0, -2, 0), S(1, 1 + breath * .004, 1 + breath * .008), T(0, 2, 0));
    const open = (1 - s.blink) * ease(s.wake * 1.4 - .2), out = [{ part: c.study }, { part: c.robe, W: rise, clip: SILL }, { part: c.hair, W: slow, clip: SILL }, { part: c.beard, W: M(slow, T(0, breath * .01, breath * .012)), clip: SILL }, { part: c.skull, W }, { part: c.hat, W }, { part: c.specs, W }, { part: c.whiskers, W: M(W, T(0, s.talk * Math.sin(t * 11) * .012, 0)) }];
    [-1, 1].forEach((k) => { const E = M(W, T(k * EX * .93, EY * 1.3, .665)); out.push({ part: c.eye, W: M(E, RY(s.ex + k * -.03), RX(s.ey)) }, { part: c.lid, W: M(E, S(1, .94, 1), RX(mix(.42, -.25, open) + s.ey * .4 * open)) }); });
    out.push({ part: c.lenses, W, pass: 3 }, { part: c.frame });
    return out.map((d) => ({ vao, ...d }));
  };
  const draw = (w, h, q, t, s, { ex = 0, ey = 0, gain = 1, lamp = [-5.2, 5.6, 8.5] } = {}) => show(w, h, view(w, h, q, ex, ey), list(t, s), {
    mats: MATS, lamp, aim: [0, 0, -1], reach: 3.3, map: 2048, soft: .012, t, gain, light: [2.75, 2.3, 1.78], room: [.15, .128, .115], spot: 5, spotAt: [-.1, .35, -.7] });
  return { draw };
};
