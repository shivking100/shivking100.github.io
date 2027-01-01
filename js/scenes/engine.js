// The ground every scene stands on: matrices, a shape builder and one hidden WebGL2 canvas. Each stage has
// its frame drawn there (real.js, matter.js, keep.js) and copies it into its own 2D canvas.

/* ---------- maths: column-major 4x4 matrices ---------- */
export const TAU = Math.PI * 2;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const ease = (t) => { const x = clamp(t); return x * x * (3 - 2 * x); };
export const mul = (a, b) => {
  const o = new Array(16);
  for (let c = 0; c < 16; c += 4) for (let r = 0; r < 4; r++) o[c + r] = a[r] * b[c] + a[4 + r] * b[c + 1] + a[8 + r] * b[c + 2] + a[12 + r] * b[c + 3];
  return o;
};
export const I = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
export const T = (x, y = 0, z = 0) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
export const S = (x, y = x, z = x) => [x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1];
export const RX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; };
export const RY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; };
export const RZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]; };
export const M = (...ms) => ms.reduce(mul);
export const at = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
export const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, 2 * f * n / (n - f), 0]; };
export const ortho = (hw, hh, n, f) => [1 / hw, 0, 0, 0, 0, 1 / hh, 0, 0, 0, 0, -2 / (f - n), 0, 0, 0, -(f + n) / (f - n), 1];
export const look = (e, c, up = [0, 1, 0]) => {
  const z = unit(sub(e, c)), x = unit(cross(up, z)), y = cross(z, x);
  return [x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1];
};
export const rng = (seed) => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

/* ---------- shapes ---------- */
const CREASE = Math.cos(.6);
// Catmull-Rom through the points of a profile, so a few points give a smooth curve.
export const curve = (pts, n = 6) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
    for (let j = 0; j < n; j++) {
      const f = j / n;
      out.push(p[1].map((_, k) => .5 * (2 * p[1][k] + (p[2][k] - p[0][k]) * f + (2 * p[0][k] - 5 * p[1][k] + 4 * p[2][k] - p[3][k]) * f * f + (3 * p[1][k] - p[0][k] - 3 * p[2][k] + p[3][k]) * f ** 3)));
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};

export class Geo {
  constructor() { this.v = []; this.i = []; this.n = 0; this.m = I; this.fn = null; this.mark = 0; }
  // Place what follows with a matrix, and optionally bend it with fn(point) -> point.
  put(m, fn = null) { this.m = m; this.fn = fn; return this; }
  vert(p, n, u, v, mat, aux = 1) {
    if (this.fn) { // carry the normal through the bend by moving two tangents
      const t = unit(cross(Math.abs(n[1]) < .9 ? [0, 1, 0] : [1, 0, 0], n)), b = cross(n, t), e = 1e-3, q = this.fn(p);
      n = unit(cross(sub(this.fn(add(p, t, e)), q), sub(this.fn(add(p, b, e)), q)));
      p = q;
    }
    const m = this.m, w = at(m, p);
    const k = unit([m[0] * n[0] + m[4] * n[1] + m[8] * n[2], m[1] * n[0] + m[5] * n[1] + m[9] * n[2], m[2] * n[0] + m[6] * n[1] + m[10] * n[2]]);
    this.v.push(w[0], w[1], w[2], k[0], k[1], k[2], u, v, mat, aux);
    return this.n++;
  }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  // Turned shape: profile of [radius, height] from bottom to top.
  lathe(pts, { seg = 40, mat = 0, a0 = 0, a1 = TAU, facet = false, aux = null } = {}) {
    const N = pts.length - 1, R = Math.max(...pts.map((p) => p[0])) * .75, nrm = [];
    for (let j = 0; j < N; j++) { const dr = pts[j + 1][0] - pts[j][0], dy = pts[j + 1][1] - pts[j][1], l = Math.hypot(dr, dy) || 1; nrm.push([dy / l, -dr / l]); }
    const soft = (a, b) => { if (!b || a[0] * b[0] + a[1] * b[1] < CREASE) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
    let len = 0;
    for (let j = 0; j < N; j++) {
      const p = pts[j], q = pts[j + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]);
      if (l < 1e-6) continue;
      const n0 = soft(nrm[j], nrm[j - 1]), n1 = soft(nrm[j], nrm[j + 1]), base = this.n;
      const ring = (k, side) => {
        const a = mix(a0, a1, k / seg), ma = facet ? mix(a0, a1, (k + (side ? -.5 : .5)) / seg) : a, c = Math.cos(a), s = Math.sin(a), mc = Math.cos(ma), ms = Math.sin(ma);
        [[p, n0, len], [q, n1, len + l]].forEach(([o, n, v]) => this.vert([o[0] * s, o[1], o[0] * c], [n[0] * ms, n[1], n[0] * mc], a * R, v, mat, aux ? aux(o[1], a, o[0]) : 1));
      };
      for (let k = 0; k <= seg; k++) { if (facet && k) ring(k, 1); if (!facet || k < seg) ring(k, 0); }
      for (let k = 0; k < seg; k++) { const b = base + (facet ? k * 4 : k * 2); this.quad(b, b + 2, b + 3, b + 1); }
      len += l;
    }
    return this;
  }
  ball(r, o = {}) { const n = o.rings || 18; return this.lathe(Array.from({ length: n + 1 }, (_, j) => [r * Math.sin(Math.PI * j / n), -r * Math.cos(Math.PI * j / n)]), o); }
  ringOf(R, r, { sides = 8, ...o } = {}) { return this.lathe(Array.from({ length: sides + 1 }, (_, j) => [R + r * Math.cos(TAU * j / sides), r * Math.sin(TAU * j / sides)]), o); }
  // Round bar along a path of [x, y, z]; r is a number or a function of 0..1.
  tube(path, r, { sides = 8, mat = 0, aux = null, caps = true } = {}) {
    const N = path.length - 1, rad = typeof r === 'function' ? r : () => r, base = this.n;
    let len = 0, up = null;
    path.forEach((p, j) => {
      const d = unit(sub(path[Math.min(N, j + 1)], path[Math.max(0, j - 1)]));
      up = unit(up ? add(up, d, -dot(up, d)) : cross(d, Math.abs(d[1]) < .9 ? [0, 1, 0] : [1, 0, 0]));
      const b = cross(d, up), R = rad(j / N);
      if (j) len += Math.hypot(...sub(p, path[j - 1]));
      for (let k = 0; k <= sides; k++) {
        const a = TAU * k / sides, n = add(up.map((x) => x * Math.cos(a)), b, Math.sin(a));
        this.vert(add(p, n, R), n, a * (rad(.5) || .01), len, mat, aux ? aux(j / N, k / sides) : 1);
      }
    });
    for (let j = 0; j < N; j++) for (let k = 0; k < sides; k++) { const o = base + j * (sides + 1) + k, q = o + sides + 1; this.quad(o, o + 1, q + 1, q); }
    if (caps) [0, N].forEach((j) => {
      const d = unit(sub(path[j ? N : 0], path[j ? N - 1 : 1])), c = this.vert(path[j], d, 0, 0, mat, 1), o = this.n;
      for (let k = 0; k <= sides; k++) { const s = (base + j * (sides + 1) + k) * 10; this.v.push(this.v[s], this.v[s + 1], this.v[s + 2], this.v[c * 10 + 3], this.v[c * 10 + 4], this.v[c * 10 + 5], 0, 0, mat, 1); this.n++; }
      for (let k = 0; k < sides; k++) if (j) this.i.push(c, o + k, o + k + 1); else this.i.push(c, o + k + 1, o + k);
    });
    return this;
  }
  // Flat polygon (convex), shaded as one facet; its lines run in the direction `dir`.
  poly(pts, mat, { dir = null, aux = 1, u0 = 0 } = {}) {
    const n = unit(cross(sub(pts[1], pts[0]), sub(pts[2], pts[0]))), g = dir ? unit(add(dir, n, -dot(dir, n))) : unit(sub(pts[1], pts[0])), h = cross(n, g);
    const ids = pts.map((p, k) => this.vert(p, n, u0 + dot(p, g), dot(p, h), mat, Array.isArray(aux) ? aux[k] : aux));
    for (let k = 1; k < ids.length - 1; k++) this.i.push(ids[0], ids[k], ids[k + 1]);
    return this;
  }
  box(w, h, d, mat, { taper = 1, aux = 1, low = 1 } = {}) {
    const x = w / 2, y = h / 2, z = d / 2, X = x * taper, Z = z * taper;
    const b = [[-x, -y, z], [x, -y, z], [x, -y, -z], [-x, -y, -z]], t = [[-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]];
    for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; this.poly([b[k], b[j], t[j], t[k]], mat, { dir: sub(b[j], b[k]), aux: [low * aux, low * aux, aux, aux] }); }
    this.poly([t[0], t[1], t[2], t[3]], mat, { dir: [1, 0, 0], aux });
    return this.poly([b[3], b[2], b[1], b[0]], mat, { dir: [1, 0, 0], aux: aux * low });
  }
  // Box with worn, rounded edges, for materials that catch the light
  slab(w, h, d, mat, { edge = .006, aux = 1 } = {}) {
    const H = [w / 2, h / 2, d / 2], e = Math.min(edge, H[0] * .45, H[1] * .45, H[2] * .45), o = this.n * .377, nrm = (k, s) => [0, 1, 2].map((i) => (i === k ? s : 0));
    const spot = (k, s, a, b) => { const p = []; p[k] = s * H[k]; p[(k + 1) % 3] = a * (H[(k + 1) % 3] - e); p[(k + 2) % 3] = b * (H[(k + 2) % 3] - e); return p; };
    const put = (k, s, a, b, u, v) => this.vert(spot(k, s, a, b), nrm(k, s), u + o, v + o * 1.7, mat, aux);
    for (let k = 0; k < 3; k++) {
      const i = (k + 1) % 3, j = (k + 2) % 3;
      [-1, 1].forEach((s) => {
        const f = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => put(k, s, a, b, a * H[i], b * H[j])); this.quad(...f);
        [-1, 1].forEach((t) => this.quad(put(k, s, t, -1, 0, -H[j]), put(k, s, t, 1, 0, H[j]), put(i, t, 1, s, e * 1.4, H[j]), put(i, t, -1, s, e * 1.4, -H[j])));
      });
    }
    for (let q = 0; q < 8; q++) { const [x, y, z] = [q & 1, q & 2, q & 4].map((b) => (b ? 1 : -1)); this.i.push(put(0, x, y, z, 0, 0), put(1, y, z, x, e, 0), put(2, z, x, y, 0, e)); }
    return this;
  }
  // Surface from fn(s, t) -> point, s and t in 0..1; u and v run 0..su and 0..sv.
  sheet(fn, ns, nt, mat, { su = 1, sv = 1, aux = null, uv = null } = {}) {
    const base = this.n, e = 1e-3;
    for (let j = 0; j <= nt; j++) for (let k = 0; k <= ns; k++) {
      const s = k / ns, t = j / nt, p = fn(s, t);
      const a = sub(fn(Math.min(1, s + e), t), fn(Math.max(0, s - e), t)), b = sub(fn(s, Math.min(1, t + e)), fn(s, Math.max(0, t - e)));
      const [u, v] = uv ? uv(p) : [s * su, t * sv];
      this.vert(p, unit(cross(a, b)), u, v, mat, aux ? aux(s, t, p) : 1);
    }
    for (let j = 0; j < nt; j++) for (let k = 0; k < ns; k++) { const o = base + j * (ns + 1) + k; this.quad(o, o + 1, o + ns + 2, o + ns + 1); }
    return this;
  }
  // Everything added since the last call becomes one part that can move on its own.
  part() { const p = { first: this.mark, count: this.i.length - this.mark }; this.mark = this.i.length; return p; }
}

/* ---------- the shared GL canvas ---------- */
const canvas = document.createElement('canvas');
export const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
export const program = (vs, fs) => {
  const p = gl.createProgram();
  [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p[k] = s; });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Shader: ${gl.getShaderInfoLog(p[gl.VERTEX_SHADER]) || ''}${gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]) || ''}${gl.getProgramInfoLog(p) || ''}`);
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  return { p, u };
};

let noise, blank;
if (gl) {
  // Tiling value noise, four octaves, two channels.
  const Z = 256, px = new Uint8Array(Z * Z * 4), rnd = rng(7);
  const oct = [4, 8, 16, 32].map((f) => ({ f, g: Array.from({ length: f * f * 2 }, rnd) }));
  for (let y = 0; y < Z; y++) for (let x = 0; x < Z; x++) for (let c = 0; c < 2; c++) {
    let v = 0, a = .5;
    oct.forEach(({ f, g }) => {
      const X = x * f / Z, Y = y * f / Z, i = Math.floor(X), j = Math.floor(Y), s = ease(X - i), t = ease(Y - j);
      const q = (m, n) => g[((n % f) * f + (m % f)) * 2 + c];
      v += a * mix(mix(q(i, j), q(i + 1, j), s), mix(q(i, j + 1), q(i + 1, j + 1), s), t); a *= .5;
    });
    px[(y * Z + x) * 4 + c] = clamp((v / .9375 - .5) * 1.5 + .5) * 255;
    px[(y * Z + x) * 4 + 3] = 255;
  }
  noise = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, noise);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, Z, Z, 0, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  blank = gl.createVertexArray();
}
export const noiseTex = () => noise;
export const blankVao = () => blank;

export const size = (w, h) => { if (canvas.width < w || canvas.height < h) { canvas.width = Math.max(canvas.width, w); canvas.height = Math.max(canvas.height, h); } };

export const upload = (geo) => {
  const vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, vb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(geo.v), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.i), gl.STATIC_DRAW);
  [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 2, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
  gl.bindVertexArray(null);
  geo.v = geo.i = null;
  return vao;
};

// Copy the last frame into a 2D canvas.
export const copy = (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h); };
export const surface = canvas;
