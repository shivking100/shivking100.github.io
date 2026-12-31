// The moving staircases: one landing and door per job, flights that swing into place, a small wizard who climbs.
import { Geo, curve, rng, mix, clamp, ease, at, M, I, T, S, RX, RY, RZ, TAU } from './engine.js?v=1';
import { m } from './relics.js?v=1';

const PI = Math.PI, N = 5, RISE = 1.22, LAND = 2.7, RUN = 5 - LAND, STEPS = 8;
const STONE = 0, TRIM = 1, DOOR = 2, LIGHT = 3, RUG = 4, RAIL = 5, FRAME = 6, DARK = 7, ROBE = 8, SKIN = 9, HAT = 10, BEARD = 11, STAFF = 12, FAR = 13, SITTER = 14;
export const MATS = [m(3, '#b59a8c', 0, 1.1), m(0, '#c4aa98'), m(11, '#8f5a34', 0, 5, { deep: .75, dim: .35 }), m(6, 'line', 1), m(1, '#b5362c', 0, 1, { deep: .85 }), m(0, '#7d4a2c', .3), m(1, '#b48a4a', .4), m(6, 'bg'),
  m(1, '#2a2427', .1, 1, { deep: .95, dim: .45 }), m(0, '#dcb592', 0, 1, { deep: .85, dim: .6 }), m(1, '#4a382b', .1, 1, { deep: .95, dim: .45 }), m(1, '#efe6d4', 0, 1, { deep: .8 }), m(1, '#a9743f', .2), m(3, '#8a5a52', 0, 1.1), m(0, '#a98673', 0, 1, { deep: .75, dim: .6 })];

export const X = (i) => (i - (N - 1) / 2) * 5, Y = (i) => i * RISE;
const arch = (s, w, h, out = 0) => { // pointed doorway from the left foot over the tip to the right foot
  const k = s < .5 ? -1 : 1, u = s < .5 ? s * 2 : 2 - s * 2, sp = h * .6, a = clamp((u - .55) / .45);
  return [k * (u < .55 ? w + out : (w + out) * (1 - a ** 1.9)), u < .55 ? u / .55 * sp : sp + (h - sp + out * 1.3) * a, 0];
};

const flight = (g, mat, rail) => {
  const dx = RUN / STEPS, dy = RISE / STEPS;
  for (let k = 0; k < STEPS; k++) {
    g.put(T((k + .5) * dx, (k + 1) * dy - .2, 0)).box(dx, .4, 1.3, mat, { low: .5 });
    if (rail) g.put(T((k + .5) * dx, (k + 1) * dy + .012, 0)).box(dx + .01, .03, .66, RUG);
    if (rail) [-.6, .6].forEach((z) => g.put(T((k + .5) * dx, (k + 1) * dy, z)).lathe([[.035, 0], [.05, .12], [.026, .24], [.04, .4], [.03, .56]], { seg: 7, mat: RAIL }));
  }
  g.put(I);
  if (rail) [-.6, .6].forEach((z) => g.tube([[-.02, .58, z], [RUN + .02, RISE + .58, z]], .055, { sides: 7, mat: RAIL }));
};

const model = () => {
  const g = new Geo(), r = rng(23);
  // landing: slab, moulding and the corbel that carries it
  g.put(T(0, -.16, 0)).box(LAND, .32, 2.5, STONE).put(T(0, -.38, 0)).box(LAND - .14, .14, 2.36, TRIM, { aux: .8 });
  [[2.2, -.68, .46], [1.6, -1.1, .4], [.95, -1.46, .34]].forEach(([w, y, h]) => g.put(T(0, y, -.1)).box(w, h, w * .8, STONE, { taper: 1.12, aux: .72, low: .6 }));
  g.put(T(0, -1.62, -.1)).lathe([[.02, -.5], [.18, -.26], [.3, 0]], { seg: 10, mat: TRIM, aux: () => .6 });
  g.put(T(0, .012, .1)).box(LAND - .5, .03, .9, RUG);
  [-1, 1].forEach((k) => { g.put(T(k * (LAND / 2 - .1), 0, 1.12)).lathe([[.12, 0], [.12, .1], [.07, .16], [.06, .62], [.1, .68], [.1, .76], [.04, .8]], { seg: 10, mat: RAIL }).put(T(k * (LAND / 2 - .1), .88, 1.12)).ball(.1, { mat: RAIL, seg: 12, rings: 8 }); });
  g.put(I);
  g.tube([[-LAND / 2 + .1, .6, 1.12], [-.6, .38, 1.12], [0, .32, 1.12], [.6, .38, 1.12], [LAND / 2 - .1, .6, 1.12]], .03, { sides: 7, mat: RUG });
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
  [.45, 1.15].forEach((y) => g.put(T(w - .12, y, .06)).box(.72, .07, .03, FRAME)); g.put(T(w + .34, .85, .08)).ball(.05, { mat: FRAME, seg: 10, rings: 6 });
  const leaf = g.put(I).part();
  flight(g, STONE, true);
  const stairs = g.part();
  flight(g, FAR, false);
  g.put(T(-.7, -.2, 0)).box(1.4, .4, 1.3, FAR).put(T(RUN + .7, RISE - .2, 0)).box(1.4, .4, 1.3, FAR);
  const far = g.put(I).part();
  // a framed portrait whose sitter turns to look
  const fw = 1.05, fh = 1.35;
  [[0, fh / 2, fw + .3, .17], [0, -fh / 2, fw + .3, .17], [fw / 2 + .06, 0, .17, fh], [-fw / 2 - .06, 0, .17, fh]].forEach(([x, y, a, b]) => g.put(T(x, y, .08)).box(a, b, .16, FRAME));
  g.put(I).poly([[-fw / 2, -fh / 2, 0], [fw / 2, -fh / 2, 0], [fw / 2, fh / 2, 0], [-fw / 2, fh / 2, 0]], DARK);
  const frame = g.part();
  g.put(M(T(0, .12, .02), S(1, 1.18, .5))).ball(.21, { mat: SITTER, seg: 16, rings: 10 }).put(T(0, .1, .1)).ball(.035, { mat: SITTER, seg: 6, rings: 4 });
  const heads = [0, 1, 2].map((k) => {
    if (k) g.put(M(T(0, .12, .02), S(1, 1.18, .5))).ball(.21, { mat: SITTER, seg: 16, rings: 10 }).put(T(0, .1, .1)).ball(.035, { mat: SITTER, seg: 6, rings: 4 });
    if (k === 0) g.put(M(T(0, .28, .02), S(1, 1, .55))).lathe([[.36, 0], [.36, .03], [.2, .05], [.12, .24], [.02, .42]], { seg: 14, mat: HAT });
    if (k === 1) g.put(M(T(0, -.06, .06), S(1, 1, .5))).lathe([[.02, -.34], [.13, -.14], [.17, .06]], { seg: 12, mat: BEARD });
    if (k === 2) g.put(M(T(0, .2, 0), S(1, 1, .5))).lathe(curve([[.24, -.22], [.27, 0], [.2, .16], [0, .2]], 4), { seg: 14, mat: DOOR });
    [-.075, .075].forEach((x) => g.put(T(x, .15, .1)).ball(.024, { mat: DARK, seg: 6, rings: 4 }));
    return g.put(I).part();
  });
  g.put(M(T(0, -.66, 0), S(1, 1, .3))).lathe(curve([[.5, 0], [.46, .26], [.28, .42], [.1, .5]], 4), { seg: 18, mat: ROBE });
  const bust = g.put(I).part();
  // the wizard
  g.lathe(curve([[.34, .02], [.31, .16], [.22, .5], [.17, .78], [.1, .9]], 5), { seg: 22, mat: ROBE });
  g.tube(curve([[-.02, .76, .13], [.14, .6, .24], [.32, .62, .2]], 5), (t) => .075 + .03 * t, { sides: 8, mat: ROBE }).put(T(.34, .63, .2)).ball(.05, { mat: SKIN, seg: 8, rings: 6 }).put(I);
  g.tube([[.36, .02, .2], [.36, 1.22, .2]], .024, { sides: 6, mat: STAFF }).put(T(.36, 1.27, .2)).ball(.07, { mat: LIGHT, seg: 10, rings: 8 });
  g.put(T(0, 1, 0)).ball(.14, { mat: SKIN, seg: 14, rings: 10 }).put(T(.14, .98, 0)).ball(.03, { mat: SKIN, seg: 6, rings: 4 });
  g.put(M(T(.06, .92, 0), S(1, 1, .9))).lathe(curve([[.01, -.42], [.09, -.2], [.13, .02]], 4), { seg: 12, mat: BEARD });
  g.put(M(T(-.01, 1.07, 0), RZ(.12))).lathe([[.28, 0], [.29, .025], [.15, .05], [.11, .22], [.05, .4], [.005, .58]], { seg: 18, mat: HAT });
  const wizard = g.put(I).part();
  return { geo: g, landing, leaf, stairs, far, frame, heads, bust, wizard };
};

export const scene = (upload) => {
  const c = model(), vao = upload(c.geo), D = 30, r = rng(8);
  const portraits = [[-11.3, 4.4], [-8.2, 6.1], [-4.9, 7.2], [-1.6, 7.35], [4, -1.1], [7.4, .3], [10.8, 1.3]].map(([x, y], i) => ({ x, y, z: -3.4, k: 1.05 + r() * .35, a: (r() - .5) * .12, h: i % 3 }));
  const drift = [[-9, 7.6, -13, .05, 1], [7, -2.4, -11, -.06, 2.2], [0, 9.4, -17, .045, 4], [-13, -1.5, -15, .05, .4], [13, 7.6, -16, -.05, 5]];
  // pitch: pixels between two landings; focus: landing (may be a fraction) to centre on phones, or null
  const camera = (w, h, { pitch, focus = null, base = 0, dx = 0, dy = 0 }) => {
    const f = pitch * D / 5, ex = dx, ey = 4.4 + dy, X0 = focus === null ? 0 : X(focus), Y0 = focus === null ? 0 : Y(focus) - .2;
    const cx = w / 2 - f * (X0 - ex) / D, cy = base - f * (Y0 - ey) / D, n = 1, far = 80;
    return { f, cx, cy, eye: [ex, ey, D], far, V: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, -ex, -ey, -D, 1], P: [2 * f / w, 0, 0, 0, 0, 2 * f / h, 0, 0, 1 - 2 * cx / w, 1 - 2 * cy / h, (far + n) / (n - far), -1, 0, 0, 2 * far * n / (n - far), 0] };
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
    drift.forEach(([x, y, z, v, a]) => out.push({ part: c.far, W: M(T(x, y, z), RY(a + t * v), T(-RUN / 2, 0, 0), S(1.5)) }));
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
export const DOOR_MATS = [m(11, '#8a5836', 0, 1.7, { deep: .72, dim: .3 }), m(0, '#8d8f92', .5), m(1, '#6d4327', .2, 1, { deep: .7 })];
export const leaf = (w, h, off = 0) => {
  const g = new Geo(), k = Math.min(w, h), rows = Math.max(2, Math.round(h / w * 1.6) + 1);
  g.put(T(w / 2, h / 2, 0)).box(w, h, .16 * k, off);
  [[w / 2, .05 * k, w, .1 * k], [w / 2, h - .05 * k, w, .1 * k], [.05 * k, h / 2, .1 * k, h], [w - .05 * k, h / 2, .1 * k, h]].forEach(([x, y, a, b]) => g.put(T(x, y, .09 * k)).box(a, b, .06 * k, off + 2));
  for (let i = 0; i < rows; i++) {
    const y = h * (i + .5) / rows;
    g.put(T(w * .42, y, .105 * k)).box(w * .84, .075 * k, .03 * k, off + 1);
    g.put(M(T(w * .86, y, .11 * k), RX(PI / 2))).ringOf(.055 * k, .02 * k, { mat: off + 1, seg: 18 });
    for (let j = 0; j < 7; j++) g.put(T(w * (.06 + j * .125), y, .125 * k)).ball(.02 * k, { mat: off + 1, seg: 8, rings: 6 });
  }
  g.put(M(T(w - .17 * k, h * .47, .13 * k), RX(PI / 2))).ringOf(.085 * k, .016 * k, { mat: off + 1, seg: 28 }).put(T(w - .17 * k, h * .47 + .1 * k, .13 * k)).ball(.035 * k, { mat: off + 1, seg: 10, rings: 8 });
  const all = g.put(I).part();
  return { geo: g, all };
};
