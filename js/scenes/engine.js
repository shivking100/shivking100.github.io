// A small WebGL2 engine that draws 3D shapes as engravings. Tone is line width: lines follow each
// surface, swell with the shade (or with the light on dark paper) and keep an even spacing at any size.
// One hidden GL canvas renders every scene; each stage copies its frame into its own 2D canvas.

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

/* ---------- shaders ---------- */
const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
const VS = `${HEAD}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec2 aM;
uniform mat4 uV,uP,uW;
out vec3 vP,vN,vO;out vec2 vU;out float vA,vD;flat out int vM;
void main(){
  vec4 w=uW*vec4(aP,1.);
  vP=w.xyz;vO=aP;vN=mat3(uW)*aN;vU=aU;vA=aM.y;vM=int(aM.x+.5);
  vec4 e=uV*w;vD=-e.z;gl_Position=uP*e;
}`;
// Styles: 0 rings, 1 along the length, 2 slanted, 3 stone, 4 roof tiles, 5 front of a glass, 6 plain, 7 mist,
// 8 rock, 9 handwriting, 10 water, 11 planks, 12 liquid, 13 needles and hair, 14 cast shadow
const FS = `${HEAD}
in vec3 vP,vN,vO;in vec2 vU;in float vA,vD;flat in int vM;
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
uniform mat4 uV;uniform vec3 uL,uEye;uniform vec4 uClip,uMt[24];uniform float uSp,uNight,uFar,uT,uAmt,uMir,uSea,uLift;uniform vec3 uGl;uniform vec2 uFog;uniform sampler2D uNz;
float nz(vec2 p){return texture(uNz,p).r-.5;}
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
// One family of cuts. c is a surface coordinate, t the share of ink. Every second line fades in or out as
// the scale changes, so spacing on screen stays near uSp pixels.
float cut(float c,float t){
  float fw=max(length(vec2(dFdx(c),dFdy(c))),1e-5),lod=log2(fw*uSp),l=floor(lod),f=lod-l,s=exp2(l);
  float k=c/s,n=floor(k+.5),d=abs(k-n),px=fw/s,w=t*(mod(n,2.)<.5?1.+f:1.-f)*.5;
  return clamp((w-d)/px+.5,0.,1.)*smoothstep(0.,.5*px,w);
}
void main(){
  vec4 mt=uMt[vM];int st=int(mt.x+.5),id=vM;
  vec3 N=normalize(vN);bool back=!gl_FrontFacing;if(back)N=-N;
  vec3 V=normalize(uEye-vP);
  if(st==12){if(dot(vP,uClip.xyz)>uClip.w)discard;if(back){N=uClip.xyz;id+=1;}}
  if(uMir>.5?vP.y>0.:uSea>.5&&vP.y<0.&&st!=10)discard;
  float lum=smoothstep(-.5,1.,dot(N,uL))*vA;
  float rim=1.-max(dot(N,V),0.);
  lum+=mt.z*pow(max(dot(N,normalize(uL+V)),0.),34.)+.1*rim*rim;
  float n=nz(vO.xy*.31+vO.z*.17);
  lum=clamp(lum+n*.16,0.,1.);
  float t,x;
  bool night=uNight>.5&&mt.w<.5;
  if(uMir>.5){
    float q=gl_FragCoord.y/uSp,r=nz(vec2(gl_FragCoord.x/uSp*.005,q*.05-uT*.02));
    float k=clamp(1.+vP.y*.075,0.,1.);
    float s=st==6?.95*mt.z:lum*.5+.03;
    o0=vec4(cut(q+r*1.5,clamp(s*k*(1.+r*2.2),0.,.86)),5.*8./255.,.8,.45);o1=vec4(.5,.5,.9,0.);return;
  }
  if(night){t=clamp((lum*.92-.07)*uLift*(1.-mt.w*2.),0.,.8);x=clamp((lum-.8)*1.5,0.,.4);}
  else{float d=1.-lum;t=clamp(d*.98-.13,0.,.76);x=clamp((d-.6)*1.5,0.,.55);}
  float w=n*.05,ink=0.,ex=0.;
  vec2 u=vU*mt.y;
  if(st==0)ink=max(cut(u.y+w,t),cut(u.x+w,x));
  else if(st==1||st==13)ink=max(cut(u.x+w*(st==13?3.:1.),t),cut(u.y+w,x));
  else if(st==2)ink=max(cut(u.x*.7+u.y+w,t),cut(u.x*.7-u.y+w,x));
  else if(st==3){
    float h=.2/mt.y,b=.42/mt.y,row=floor(vU.y/h),col=floor(vU.x/b+mod(row,2.)*.5);
    float fw=fwidth(vU.y)/h,near=1.-smoothstep(.08,.22,fw);
    vec2 q=vec2(fract(vU.x/b+mod(row,2.)*.5),fract(vU.y/h));
    float r=hash(vec2(row,col)),jx=smoothstep(1.,0.,min(q.x,1.-q.x)*b/max(fwidth(vU.x),1e-5)),jy=smoothstep(1.,0.,min(q.y,1.-q.y)*h/max(fwidth(vU.y),1e-5));
    ink=max(cut(vU.y+w*.4,t*(.72+.5*r)),cut(vU.x+w,x));
    ink=max(ink,max(jx,jy)*near*step(r,.62)*.9);
  }
  else if(st==4)ink=max(cut(vU.y+abs(fract(vU.x*3.2*mt.y)-.5)*.09/mt.y,t),cut(vU.x,x));
  else if(st==5){
    vec3 nv=mat3(uV)*N;
    float hr=length(nv.xy),ha=atan(nv.y,-nv.x);
    float hx=smoothstep(0.,.02,hr-.64)*smoothstep(0.,.02,.84-hr)*smoothstep(0.,.04,ha+.22)*smoothstep(0.,.04,1.02-ha);
    float e=smoothstep(.62,1.,rim)*(uNight>.5?.5:.62);
    ink=cut(vU.y,e*step(.2,nv.x+.1+n));
    if(hx>.5&&mt.w<.5){id=22;ink=0.;}else if(ink<.35)discard;
  }
  else if(st==6)ink=0.;
  else if(st==7){
    vec2 q=vO.xy*.13+vec2(vO.z*.11,-uT*.012);
    float a=nz(q)+.35*nz(q*1.9+uT*.009),b=nz(q*1.3+.4+a*.3);
    ink=cut(vO.y*.7+a*2.6*mt.y+vO.x*.25,clamp((uNight>.5?.5:.42)+b*1.5+(rim-.4)*.5,.05,.82));
  }
  else if(st==8){
    float a=nz(vU*.11)+.5*nz(vU*.31);
    ink=max(cut(vU.x+vU.y*.35+a*1.2,clamp(t+a*.5,0.,.8)),cut(vU.y*.8-vU.x*.4+a,x));
  }
  else if(st==9){
    float row=vU.y*mt.y,r=floor(row),q=fract(row)-.5,L=.62+.3*hash(vec2(r,3.));
    float on=step(.07,vU.x)*step(vU.x,min(.07+L,.93))*step(r+clamp(vU.x,0.,1.),uAmt*mt.y)*step(.5,r)*step(r,mt.y-1.5);
    float gap=step(-.13,nz(vec2(vU.x*1.1,r*.137)));
    float s=(nz(vec2(vU.x*3.1,r*.21))*.9+nz(vec2(vU.x*7.3,r*.43))*.7)*.55;
    ink=max(cut(vU.x+vU.y,t*.35),on*gap*smoothstep(1.6,.4,abs(q-s)/max(fwidth(row),1e-5)*.75));
  }
  else if(st==10){
    float a=nz(vP.xz*vec2(.045,.13)+vec2(uT*.006,uT*.011))+.6*nz(vP.xz*vec2(.12,.31)-uT*.009);
    float gx=(gl_FragCoord.x-uGl.x)/(uGl.y*(1.6-clamp(vD/60.,0.,1.)));
    float gl=uGl.z*exp(-gx*gx)*smoothstep(-.12,.2,a+nz(vP.xz*vec2(.3,.8)+uT*.02));
    ink=cut(vP.z*1.6+a*.8,clamp(.17+a*.8+gl,0.,.82));
  }
  else if(st==11){
    float p=vU.x*mt.y,g=min(fract(p),1.-fract(p))/max(fwidth(p),1e-5),r=hash(vec2(floor(p),7.));
    float kn=nz(vec2(vU.x*1.3+r,vU.y*.22+r*3.));
    ink=max(cut(vU.x+kn*.34,t*(.7+.6*r)+.05),cut(vU.y+w,x*.7));
    ink=max(ink,smoothstep(1.3,.3,g));
  }
  else if(st==12){
    if(back)ink=cut(length(vP.xz-uW2())*1.2,.26);
    else ink=max(cut(vU.y+w,clamp(t+.12,0.,.8)),cut(vU.x,x*.7));
  }
  else if(st==14){
    float a=vA*(2.-vA)*.8;ink=cut(vO.z,a+nz(vO.xz*.3)*.1);
    if(ink<.3)discard;
    o0=vec4(ink,23./255.*8.,.0,1.);o1=vec4(.5,.5,1.,1.);return;
  }
  float fog=clamp((vD-uFog.x)/(uFog.y-uFog.x),0.,1.);
  vec3 nv=mat3(uV)*N;float dz=clamp(vD/uFar,0.,.9999)*255.;
  o0=vec4(ink,float(id)*8./255.,lum,st==10?.45:1.-fog*.5);
  o1=vec4(nv.xy*.5+.5,floor(dz)/255.,fract(dz));
}`.replace('uW2()', 'uMid').replace('uniform vec2 uFog;', 'uniform vec2 uFog,uMid;');
const QUAD = `${HEAD}out vec2 vQ;void main(){vQ=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(vQ*2.-1.,0.,1.);}`;
// Joins the two buffers: ink outlines where depth, facing or material breaks, then paper, wash and lines.
const COMP = `${HEAD}
in vec2 vQ;out vec4 o;
uniform sampler2D uInk,uGeo,uNz;uniform vec2 uRes,uUse;uniform vec4 uCol[24];uniform vec3 uPaper,uLine,uFogC;uniform float uEdge,uNight,uWash,uPlate,uSp,uT,uDim,uTone;
vec2 lo,hi;
vec4 ink(vec2 q){return texture(uInk,clamp(q,lo,hi));}
vec4 geo(vec2 q){return texture(uGeo,clamp(q,lo,hi));}
float dep(vec4 g){return g.z+g.w/255.;}
vec3 nor(vec4 g){vec2 a=g.xy*2.-1.;return vec3(a,sqrt(max(0.,1.-dot(a,a))));}
float cutp(float c,float t){float d=abs(fract(c)-.5)*2.,w=fwidth(c);return clamp((d-(1.-t))/(2.*w)+.5,0.,1.)*smoothstep(0.,w,t);}
void main(){
  vec2 px=1./uRes;lo=.5*px;hi=uUse-.5*px; // one pixel in buffer units; stay inside this picture
  vec2 p=vQ*uUse;
  vec2 wob=(texture(uNz,vQ*uUse*uRes/uSp*.011).rg-.5)*uEdge*1.3*px;
  vec4 a0=ink(p);
  vec4 g0=geo(p+wob);vec4 m0=ink(p+wob);
  float d0=dep(g0),e=0.,lm=m0.b;
  for(int i=0;i<4;i++){
    float an=float(i)*.7854+.39;vec2 r=vec2(cos(an),sin(an))*uEdge*px;
    vec4 ga=geo(p+wob+r),gb=geo(p+wob-r),ma=ink(p+wob+r),mb=ink(p+wob-r);
    float da=dep(ga),db=dep(gb),dd=abs(da+db-2.*d0)/max(min(min(da,db),d0),.02);
    float ia=ma.a<.1?23.:floor(ma.g*255./8.+.5),ib=mb.a<.1?23.:floor(mb.g*255./8.+.5);
    float me=(ia==ib||ia==22.||ib==22.)?0.:1.;
    float ne=(ia==23.||ib==23.)?0.:smoothstep(.22,.5,1.-dot(nor(ga),nor(gb)));
    e+=max(max(smoothstep(.012,.03,dd),ne*.85)*(ia==ib&&ia<23.?abs(uCol[int(ia)].a):1.),me);
    lm=max(lm,max(ma.b,mb.b));
  }
  e=clamp(e/2.6,0.,1.);
  float mask=step(.1,a0.a);int id=int(a0.g*255./8.+.5);
  bool shade=id==23;if(shade)mask=0.;
  float fog=a0.a>.1&&a0.a>.49?clamp((1.-a0.a)*2.,0.,1.):0.;
  float gr=texture(uNz,vQ*uUse*uRes/uSp*.006).g-.5;
  vec3 col;float al;
  if(uNight>.5){
    vec3 f=uCol[id].rgb*(1.+gr*.25)*mix(1.,.16+1.75*a0.b*a0.b,uTone); // uTone: smooth shading under the lines
    float ed=e*mix(.3,1.,smoothstep(.05,.6,lm));
    bool pale=uCol[id].a<0.;
    col=mix(f,pale?uPaper*.55:uLine,max(a0.r,pale?e:ed)*(pale?1.:uDim));
    col=mix(col,uFogC,fog);al=mask;
    if(mask<.5){col=uLine;al=e*.8*uDim;if(shade){col=vec3(0.);al=a0.r*.5;}}
  }else{
    vec4 b=ink(p+vec2(2.2,1.6)*px*uEdge);float mb=step(.1,b.a);int ib=int(b.g*255./8.+.5);if(ib==23)mb=0.;
    float wa=uWash*(.86+gr*.9);
    vec3 f=mix(uPaper,ib==22?uPaper*1.08:uCol[ib].rgb,mb*wa);if(id==22)f=mix(uPaper,vec3(1.),.35);
    float k=max(a0.r,e);
    if(mask>.5){col=mix(f,uLine,k);al=1.;}
    else{float s=shade?a0.r:0.;float kk=max(s,e),wl=mb*wa*.55;al=kk+wl*(1.-kk);col=al>0.?mix(uCol[ib].rgb,uLine,kk/max(al,1e-4)):uLine;}
    col=mix(col,uFogC,fog*mask);
  }
  if(uPlate>0.&&mask<.5){ // engraved backdrop: a clear halo behind the object, lines gathering towards the corner (reversed on dark)
    vec2 q=vQ-.5;float g=clamp(length(q*vec2(1.05,1.15)+vec2(.08,-.07))*1.5-.3,0.,1.)*uPlate;if(uNight>.5)g=clamp(.86-length(q*vec2(1.5,1.7)),0.,.6)*uPlate;
    float n=texture(uNz,vQ*vec2(.5,.35)).r-.5;
    float l=cutp(vQ.y*uUse.y*uRes.y/uSp+n*3.,g*.7),l2=cutp((vQ.x*uUse.x*uRes.x*.5+vQ.y*uUse.y*uRes.y)/uSp*.8,clamp(g-.55,0.,1.)*.8);
    float q2=max(l,l2)*.8*(1.-e);vec3 pc=uLine;
    col=mix(col,pc,q2*(1.-al)/max(al+q2*(1.-al),1e-4));al=al+q2*(1.-al);
  }
  o=vec4(col*al,al);
}`;

/* ---------- the shared GL canvas ---------- */
const canvas = document.createElement('canvas');
export const gl = canvas.getContext('webgl2', { alpha: true, antialias: false, depth: false, premultipliedAlpha: true, failIfMajorPerformanceCaveat: true });
export const program = (vs, fs) => {
  const p = gl.createProgram();
  [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].forEach(([k, src]) => { const s = gl.createShader(k); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); p[k] = s; });
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(`Engraving shader: ${gl.getShaderInfoLog(p[gl.VERTEX_SHADER]) || ''}${gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]) || ''}${gl.getProgramInfoLog(p) || ''}`);
  const u = {};
  for (let i = 0, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i < n; i++) { const a = gl.getActiveUniform(p, i); u[a.name.replace('[0]', '')] = gl.getUniformLocation(p, a.name); }
  return { p, u };
};

let geoP, compP, noise, blank, fbo, inkT, geoT, depth, fw = 0, fh = 0;
if (gl) {
  geoP = program(VS, FS);
  compP = program(QUAD, COMP);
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

const target = (w, h) => {
  if (w <= fw && h <= fh) return;
  fw = Math.max(w, fw); fh = Math.max(h, fh);
  [inkT, geoT].forEach((t) => t && gl.deleteTexture(t));
  if (depth) gl.deleteRenderbuffer(depth);
  if (!fbo) fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  [inkT, geoT] = [0, 1].map((k) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, fw, fh);
    [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + k, gl.TEXTURE_2D, t, 0);
    return t;
  });
  gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]);
  depth = gl.createRenderbuffer();
  gl.bindRenderbuffer(gl.RENDERBUFFER, depth);
  gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, fw, fh);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, depth);
};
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

// Turn a list of materials into shader arrays for one colour theme { bg, line, night, tint }.
export const paint = (list, th) => {
  const mats = new Float32Array(96), cols = new Float32Array(96);
  for (let k = 0; k < 24; k++) {
    const x = list[k], pale = th.night && x && x.pale;
    mats.set(x ? [x.style, x.k, x.gloss, pale ? 1 : (x.dim || 0) * .5] : [k === 23 ? 14 : 6, 1, 0, 0], k * 4);
    const c = !x || x.tint === 'bg' ? th.bg : x.tint === 'line' ? th.line : th.night ? blend(th.bg, rgb(x.tint), pale ? .82 : x.deep ?? th.tint ?? .45) : rgb(x.tint);
    cols.set([...c, pale ? -x.edge : x ? x.edge : 1], k * 4);
  }
  if (th.night) cols.set(blend(th.bg, th.line, .8), 88);
  return { mats, cols, paper: th.bg, line: th.line, night: th.night };
};
export const rgb = (h) => (Array.isArray(h) ? h : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255));
export const blend = (a, b, t) => a.map((x, i) => mix(x, b[i], t));

// Draw `list` of { vao, part, W, cull, clip, mid, amt, mirror, soft } into the top-left w x h pixels of the GL canvas.
export const engrave = (w, h, cam, list, o) => {
  size(w, h);
  target(w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.viewport(0, 0, w, h);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, w, h);
  gl.enable(gl.DEPTH_TEST);
  gl.depthFunc(gl.LEQUAL);
  gl.depthMask(true);
  gl.disable(gl.BLEND);
  gl.clearBufferfv(gl.COLOR, 0, [0, 0, 0, 0]);
  gl.clearBufferfv(gl.COLOR, 1, [.5, .5, 1, 1]);
  gl.clearBufferfv(gl.DEPTH, 0, [1]);
  let { p, u } = geoP;
  gl.useProgram(p);
  gl.uniformMatrix4fv(u.uV, false, cam.V);
  gl.uniformMatrix4fv(u.uP, false, cam.P);
  gl.uniform3fv(u.uEye, cam.eye);
  gl.uniform3fv(u.uL, unit(o.light || [-.55, .75, .6]));
  gl.uniform4fv(u.uMt, o.mats);
  gl.uniform1f(u.uSp, o.sp); gl.uniform1f(u.uNight, o.night ? 1 : 0); gl.uniform1f(u.uFar, cam.far); gl.uniform1f(u.uT, o.t);
  gl.uniform2fv(u.uFog, o.fog || [1e4, 2e4]);
  gl.uniform1f(u.uSea, o.sea ? 1 : 0);
  gl.uniform1f(u.uLift, o.lift ?? 1);
  gl.uniform3fv(u.uGl, o.glint || [0, 1, 0]);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, noise);
  gl.uniform1i(u.uNz, 0);
  list.forEach((d) => {
    gl.bindVertexArray(d.vao);
    gl.uniformMatrix4fv(u.uW, false, d.W || I);
    gl.uniform4fv(u.uClip, d.clip || [0, 1, 0, 1e6]);
    gl.uniform2fv(u.uMid, d.mid || [0, 0]);
    gl.uniform1f(u.uAmt, d.amt ?? 1);
    gl.uniform1f(u.uMir, d.mirror ? 1 : 0);
    gl.depthMask(!d.flat);
    if (d.cull) { gl.enable(gl.CULL_FACE); gl.cullFace(d.cull === 'front' ? gl.FRONT : gl.BACK); } else gl.disable(gl.CULL_FACE);
    gl.drawElements(gl.TRIANGLES, d.part.count, gl.UNSIGNED_INT, d.part.first * 4);
  });
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, w, h);
  gl.scissor(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  ({ p, u } = compP);
  gl.useProgram(p);
  gl.bindVertexArray(blank);
  [[inkT, u.uInk], [geoT, u.uGeo], [noise, u.uNz]].forEach(([t, l], k) => { gl.activeTexture(gl.TEXTURE0 + k); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(l, k); });
  gl.uniform2f(u.uRes, fw, fh); gl.uniform2f(u.uUse, w / fw, h / fh);
  gl.uniform4fv(u.uCol, o.cols); gl.uniform3fv(u.uPaper, o.paper); gl.uniform3fv(u.uLine, o.line); gl.uniform3fv(u.uFogC, o.fogC || o.paper);
  gl.uniform1f(u.uEdge, o.edge); gl.uniform1f(u.uNight, o.night ? 1 : 0); gl.uniform1f(u.uWash, o.wash ?? .8); gl.uniform1f(u.uPlate, o.plate || 0);
  gl.uniform1f(u.uSp, o.sp); gl.uniform1f(u.uT, o.t); gl.uniform1f(u.uDim, o.dim ?? 1); gl.uniform1f(u.uTone, o.tone || 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.disable(gl.SCISSOR_TEST);
};
// Copy the last frame into a 2D canvas.
export const copy = (ctx, w, h) => { ctx.clearRect(0, 0, w, h); ctx.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h); };
export const surface = canvas;
