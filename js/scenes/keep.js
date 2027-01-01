// The opening: a photograph of a castle, cut into sky and land, given a night, moving clouds and mist, and depth.
// Photo by Cederic Vandenberghe on Unsplash. Its coordinates here run over 1500 x 1001 units.
import { Geo, gl, program, noiseTex, upload, rng, curve, persp, M, I, T, S, RX, RY, RZ, sub, cross, unit, mix, clamp, TAU } from './engine.js?v=4';
import { picture, flat, render } from './real.js?v=4';

export const TIP = [785, 205], SIZE = [1500, 1001]; // where the tallest spire ends
const VS = `#version 300 es
void main(){vec2 q=vec2(gl_VertexID&1,gl_VertexID>>1)*4.-1.;gl_Position=vec4(q,0.,1.);}`;
const HEAD = `#version 300 es
precision highp float;out vec4 o;
uniform vec2 uR,uO,uLook;uniform float uS,uT,uE,uZoom;uniform sampler2D uNz;
float nz(vec2 p){return texture(uNz,p).r;}
float grain(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))+uT*7.13)-.5;}
vec2 spot(){return (vec2(gl_FragCoord.x,uR.y-gl_FragCoord.y)-uO)/uS;}
`;
const SKY = `${HEAD}uniform sampler2D uSky;
vec3 at(vec2 u){u=1.-abs(1.-abs(u));return texture(uSky,u).rgb;}
void main(){
  vec2 P=spot()+uLook*-5.;
  float big=nz(P/1900.+vec2(-uT*.0022,.1)),fine=nz(P/vec2(820.,520.)+vec2(-uT*.0046,.43)),wisp=nz(P/vec2(330.,190.)+vec2(-uT*.0078,.7));
  // the photographed clouds flow: two copies slide along and fade into each other
  vec2 uv=P/vec2(1500.,440.)+vec2(fine-.5,wisp-.5)*vec2(.05,.06),way=vec2(.085,.012)*(.6+big);
  float a=fract(uT/38.),b=fract(uT/38.+.5);
  vec3 c=mix(at(uv-way*(a-.5)),at(uv-way*(b-.5)+vec2(.07,.0)),abs(a*2.-1.));
  float l=dot(c,vec3(.3,.59,.11));
  l=smoothstep(.2,1.02,l*(.74+.3*fine+.2*wisp));
  l=pow(l,2.5)*smoothstep(-300.,330.,P.y);
  vec3 k=mix(vec3(.0046,.0044,.0048),vec3(.2,.18,.165),l)*uE;
  vec2 e=gl_FragCoord.xy/uR-.5;k*=1.-.7*dot(e,e);
  o=vec4(pow(k,vec3(1./2.2))+grain(gl_FragCoord.xy)*.016,1.);
}`;
const LAND = `${HEAD}uniform sampler2D uLand,uDeep;
const vec2 Z=vec2(1500.,1001.),C=vec2(700.,560.);
void main(){
  vec2 P=spot(),q=P;vec2 g=vec2(.4,0.);
  // nearer things move further when the reader looks around or walks up the path
  for(int i=0;i<4;i++){g=texture(uDeep,clamp(abs(q/Z),0.,1.)).rg;q=C+(P-C)/(1.+uZoom*(g.r-.3))-uLook*(g.r-.36);}
  float gust=.45+1.1*nz(vec2(uT*.021,.3)+P/2600.);
  q+=vec2(sin(uT*1.05+q.y*.021+q.x*.008)+.45*sin(uT*2.3+q.x*.05),.35*sin(uT*1.6+q.x*.03))*g.g*2.1*gust*smoothstep(700.,560.,q.y);
  vec2 m=q/Z;m.x=1.-abs(1.-abs(m.x));                         // past the side of the photo it is mirrored, in the dark
  vec4 t=texture(uLand,clamp(m,0.,1.));
  float a=t.a;vec3 c=pow(t.rgb/max(a,.004)/(1.-.37*exp(-abs(q.x)/74.)),vec3(2.2)); // the photo is darker at its left edge
  float l=dot(c,vec3(.2126,.7152,.0722));
  c=mix(vec3(l),c,.3)*vec3(1.07,.985,.89);
  c=c*(.17+.75*l)/(.62+l*.9);                                  // moonlight: dark stone, the mist still pale
  c*=.62+.72*nz(P/1500.+vec2(-uT*.0052,.2));                   // cloud shadows pass over
  c*=uE*mix(1.,.5,smoothstep(.52,1.,g.r));
  // mist drifts between the things in the picture
  float fog=0.;
  for(int i=0;i<3;i++){
    float k=float(i),z=.2+.2*k;vec2 w=P/vec2(1150.-k*170.,430.-k*40.)+vec2(-uT*(.0062+.0035*k),k*.37+uT*.0009);
    float n=nz(w)*.62+nz(w*2.7+vec2(-uT*.004,.2))*.38;
    fog+=(1.-fog)*smoothstep(.4,.86,n)*(1.-smoothstep(z-.06,z+.1,g.r))*smoothstep(330.+70.*k,470.+80.*k,P.y)*(1.-smoothstep(640.+70.*k,860.+50.*k,P.y))*(.62-.1*k);
  }
  c=mix(c,vec3(.098,.089,.082)*uE,fog*a);
  vec2 e=gl_FragCoord.xy/uR-.5;c*=1.-.85*dot(e,e);
  vec3 s=pow(c,vec3(1./2.2))+grain(gl_FragCoord.xy)*.02;
  o=vec4(clamp(s,0.,1.)*a,a);
}`;

let P1, P2, tex;
export const load = async () => {
  const get = (n, o) => picture(new URL(`../../img/${n}.webp?v=1`, import.meta.url), o);
  const [sky, land, deep] = await Promise.all([get('keep-sky'), get('keep', { alpha: true }), get('keep-depth')]);
  P1 = program(VS, SKY); P2 = program(VS, LAND); tex = { sky, land, deep };
};
const common = (u, bind, w, h, o) => {
  gl.uniform2f(u.uR, w, h); gl.uniform2f(u.uO, o.x, o.y); gl.uniform1f(u.uS, o.s); gl.uniform2f(u.uLook, ...o.look);
  gl.uniform1f(u.uT, o.t); gl.uniform1f(u.uE, o.light); gl.uniform1f(u.uZoom, o.zoom); bind(u.uNz, 0, noiseTex());
};
export const sky = (w, h, o) => flat(w, h, P1, (u, bind) => { common(u, bind, w, h, o); bind(u.uSky, 1, tex.sky); });
export const land = (w, h, o) => flat(w, h, P2, (u, bind) => { common(u, bind, w, h, o); bind(u.uLand, 1, tex.land); bind(u.uDeep, 2, tex.deep); });

/* what flies: lit from behind by the sky, so mostly a dark shape with a bright edge */
const cloth = (tint, rough = .9) => ({ tint, rough, kind: 2 });
const MATS = [];
[[10, cloth([.016, .0145, .015], 1)], [11, cloth([.1, .058, .03], .55)], [12, cloth([.075, .052, .03])], [13, cloth([.2, .13, .1], .7)], [14, { tint: [.42, .3, .14], metal: 1, rough: .36, kind: 2 }], [15, cloth([.5, .46, .4], .7)], [16, cloth([.17, .02, .018])]].forEach(([i, m]) => { MATS[i] = m; });
// Someone in a hood on a broom, flying towards +x. Cloth 10, wood 11, twigs 12, skin 13
const person = () => {
  const g = new Geo(), r = rng(4);
  g.tube(curve([[-1.3, .03, 0], [-.5, -.01, 0], [.4, .03, 0], [1.15, .1, 0]], 6), (q) => .03 - .006 * q, { sides: 10, mat: 11 });
  for (let i = 0; i < 90; i++) {
    const a = r() * TAU, k = Math.sqrt(r()), l = .78 + r() * .24, bow = (r() - .5) * .08;
    g.tube(Array.from({ length: 7 }, (_, j) => { const q = j / 6, R = k * (.035 + .15 * Math.sin(Math.min(1, q * 1.25) * Math.PI * .56) - .05 * q * q); return [-.9 - q * l, .02 + Math.sin(a) * R + bow * q * q, Math.cos(a) * R]; }), (q) => .011 * (1 - q * .7), { sides: 4, mat: 12, caps: false, aux: () => .35 + .65 * k });
  }
  [-.93, -1, -1.07].forEach((x) => g.put(M(T(x, .02), RZ(Math.PI / 2))).ringOf(.055 + (-.93 - x) * .25, .014, { mat: 10, seg: 14 }).put(I));
  g.tube(curve([[-.36, .1, 0], [-.3, .3, 0], [-.14, .56, 0], [.04, .8, 0], [.14, .9, 0]], 5), (q) => (q < .75 ? mix(.15, .165, q / .75) : mix(.165, .075, (q - .75) / .25)), { sides: 16, mat: 10 }); // back
  g.put(M(T(.235, 1.0, 0), RZ(-.35), S(1, 1.16, .92))).ball(.105, { mat: 13, seg: 16, rings: 12 });
  g.put(M(T(.16, .9, 0), RZ(-.28), S(1.08, 1, 1))).lathe(curve([[.19, -.12], [.15, -.02], [.145, .09], [.14, .18], [.095, .26], [.03, .295], [0, .3]], 5), { seg: 20, mat: 10 }).put(I); // hood
  [-1, 1].forEach((k) => {
    g.tube(curve([[.03, .8, .13 * k], [.16, .6, .2 * k], [.36, .4, .17 * k], [.66, .1, .035 * k]], 5), (q) => mix(.085, .045, q) + .02 * Math.sin(q * Math.PI) ** 2, { sides: 12, mat: 10 });
    g.put(T(.69, .085, .03 * k)).ball(.042, { mat: 13, seg: 10, rings: 7 }).put(I);
    g.tube(curve([[-.3, .12, .08 * k], [-.06, .02, .15 * k], [.14, -.12, .17 * k], [.06, -.24, .16 * k], [-.24, -.3, .13 * k], [-.5, -.3, .11 * k]], 5), (q) => mix(.1, .045, q), { sides: 12, mat: 10 });
    g.put(M(T(-.58, -.33, .11 * k), RZ(.5), S(1.9, .8, .8))).ball(.055, { mat: 10, seg: 10, rings: 7 }).put(I);
  });
  const part = g.part();
  return { vao: upload(g), part };
};
// The cloak: one cloth hung from the shoulders, its points moved every frame
const NS = 22, NT = 14, K = NT + 1, cloth3 = new Float32Array((NS + 1) * K * 10);
let who, hem;
const cloak = (t, fast) => {
  if (!hem) {
    hem = { vao: gl.createVertexArray(), vb: gl.createBuffer(), part: { first: 0, count: NS * NT * 6 } };
    const ids = []; for (let i = 0; i < NS; i++) for (let j = 0; j < NT; j++) { const a = i * K + j; ids.push(a, a + K, a + K + 1, a, a + K + 1, a + 1); }
    gl.bindVertexArray(hem.vao); gl.bindBuffer(gl.ARRAY_BUFFER, hem.vb); gl.bufferData(gl.ARRAY_BUFFER, cloth3.byteLength, gl.DYNAMIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(ids), gl.STATIC_DRAW);
    [[0, 3, 0], [1, 3, 12], [2, 2, 24], [3, 2, 32]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 40, o); });
  }
  const point = (s, c) => {
    const l = s * (1.5 + .25 * fast - .2 * Math.cos(c * 8 + 1) * s), a = c * mix(1.75, .8, s), R = mix(.17, .58, s ** .8) * (1 + .1 * Math.sin(c * 9 + s * 3) * s), w = s * s * .7 + s * .3;
    const up = Math.sin(t * 6.1 - s * 5.4 + c * 1.1) * .17 * w + Math.sin(t * 10.3 - s * 9.5 - c * 2.3) * .055 * w, y = -(1 - Math.cos(a)) * R * 1.2, z = Math.sin(a) * R, tilt = (.62 + .2 * Math.sin(t * 1.9)) * s;
    return [.1 - l, .93 - .16 * s - (.62 - .5 * fast) * s * s + up + y * Math.cos(tilt) + z * Math.sin(tilt), z * Math.cos(tilt) - y * Math.sin(tilt) + Math.sin(t * 5.1 - s * 4 + c) * .07 * w];
  };
  let o = 0;
  for (let i = 0; i <= NS; i++) for (let j = 0; j <= NT; j++) {
    const s = i / NS, c = j / NT * 2 - 1, p = point(s, c), n = unit(cross(sub(point(s + .01, c), p), sub(point(s, c + .01), p)));
    cloth3.set([...p, ...n, s, c, 10, 1], o); o += 10;
  }
  gl.bindBuffer(gl.ARRAY_BUFFER, hem.vb); gl.bufferSubData(gl.ARRAY_BUFFER, 0, cloth3);
  return hem;
};
// dir: which way it faces, turning smoothly from -1 to 1; vx, vy: its speed
export const rider = (t, { dir, vx, vy }) => {
  who ||= person();
  const W = M(T(.1 * dir, -.35, 0), RY((1 - dir) * Math.PI / 2 - .3 * dir), RZ(clamp(vy * .5 * Math.sign(dir || 1), -.6, .6) * Math.sign(dir || 1) + .05), RX(clamp(vx * .18 * dir, -.35, .35)));
  return [{ ...who, W }, { ...cloak(t, clamp(Math.hypot(vx, vy))), W }];
};
/* the winged key */
const wingedKey = () => {
  const g = new Geo();
  g.tube([[0, -.95, 0], [0, .3, 0]], .06, { mat: 14, sides: 10 });
  [[0, .74, .2], [-.2, .45, .16], [.2, .45, .16]].forEach(([x, y, R]) => g.put(M(T(x, y), RX(Math.PI / 2))).ringOf(R, .05, { mat: 14, seg: 22 }));
  g.put(T(.17, -.82)).box(.28, .1, .08, 14).put(T(.15, -.62)).box(.24, .1, .08, 14).put(I);
  const body = g.part();
  [0, 1, 2, 3, 4].forEach((k) => g.put(M(T(.05 * k, 0, 0), RZ(-.62 - k * .24))).sheet((s, t) => [(s - .5) * .24 * Math.sin(Math.PI * clamp(t * .9 + .1) ** .6), t * (1.2 - k * .15), .03 * Math.sin(t * 3)], 3, 8, 15, { su: .24, sv: 1 }));
  const wing = g.put(I).part();
  return { geo: g, body, wing };
};
let fob;
export const key = (t, yaw, roll) => {
  if (!fob) { const k = wingedKey(); fob = { ...k, vao: upload(k.geo) }; }
  const { vao, body, wing } = fob, W = M(RY(yaw), RZ(roll)), f = Math.sin(t * 22);
  return [{ vao, part: body, W }, { vao, part: wing, W: M(W, T(.04, .2), RY(-.35 + f * .8)) }, { vao, part: wing, W: M(W, T(-.04, .2), RY(Math.PI + .35 - f * .8)) }];
};
// Draw `list` into the lower-left n x n pixels; `half` is how many units reach the edge, `from` the side the light is on
export const flier = (n, list, half, from, gain = 1) => render(n, n, { eye: [0, 0, 16], V: T(0, 0, -16), P: persp(2 * Math.atan(half / 16), 1, 4, 40) }, list, { mats: MATS, lamp: [from[0] * 7, from[1] * 7 + 3, -5], light: [20, 18, 16.2], room: [.14, .13, .125], rim: [from[0], from[1] + .5, -.9], rimLight: [.3, .275, .25], gain });

/* a few rooks wheeling round the spire, drawn flat: they are far away */
export const rooks = (c, x, y, u, t) => {
  c.fillStyle = 'rgb(12 11 12 / .86)';
  for (let i = 0; i < 9; i++) {
    const a = t * (.16 + (i % 3) * .035) + i * 1.9, R = 62 + 26 * (i % 4), px = x + (Math.cos(a) * R + 18 * Math.sin(a * 2.3 + i)) * u, py = y + (Math.sin(a) * R * .26 - 10 - 13 * (i % 5)) * u;
    const near = .72 + .28 * Math.sin(a), s = (2.5 + (i % 3) * .5) * near * u, glide = Math.sin(t * .7 + i * 2.1) > .25, f = glide ? .25 : Math.sin(t * (8 + i % 3) + i) * .85, d = Math.sin(a) > 0 ? -1 : 1, lean = Math.cos(a) * .25;
    c.save(); c.translate(px, py); c.rotate(lean); c.scale(s * d, s);
    c.beginPath(); c.moveTo(1.1, 0); c.quadraticCurveTo(.5, -.22, .1, -.16);
    c.quadraticCurveTo(-.1, -.9 * f - .2, -.75, -1.9 * f - .12); c.quadraticCurveTo(-.55, -.7 * f, -.42, -.05);
    c.lineTo(-1.15, .1); c.lineTo(-.4, .2); c.quadraticCurveTo(.5, .25, 1.1, 0);
    c.moveTo(.25, -.1); c.quadraticCurveTo(.5, -.8 * f - .15, .15, -1.7 * f - .1); c.quadraticCurveTo(-.05, -.7 * f, -.2, 0); c.fill();
    c.restore();
  }
};
