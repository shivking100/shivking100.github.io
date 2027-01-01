// Draws 3D objects with real materials: photographed surfaces, one lamp with soft shadows, and highlights
// that follow the light. It shares the hidden GL canvas and the shapes of engine.js.
import { gl, program, noiseTex, blankVao, size, unit, mul, persp, look, I } from './engine.js?v=4';

const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
const VS = `${HEAD}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec2 aM;
uniform mat4 uV,uP,uW,uS;out vec3 vP,vN;out vec2 vU;out float vA;out vec4 vS;flat out int vM;
void main(){vec4 w=uW*vec4(aP,1.);vP=w.xyz;vN=mat3(uW)*aN;vU=aU;vA=aM.y;vM=int(aM.x+.5);vS=uS*vec4(w.xyz+normalize(vN)*.006,1.);gl_Position=uP*(uV*w);}`;
const DARK = `${HEAD}layout(location=0) in vec3 aP;uniform mat4 uW,uS;void main(){gl_Position=uS*(uW*vec4(aP,1.));}`;
// uA: tint, metal. uB: roughness, size of the surface, depth of its bumps, which surface (0 stone, 1 iron, 2 plain)
const FS = `${HEAD}precision highp sampler2DShadow;
in vec3 vP,vN;in vec2 vU;in float vA;in vec4 vS;flat in int vM;out vec4 o;
uniform vec4 uA[20],uB[20];uniform vec3 uEye,uLamp,uLc,uAmb,uRim,uRimC;uniform float uShade,uGain;
uniform sampler2D uC0,uN0,uC1,uN1;uniform sampler2DShadow uSh;
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float shade(){
  if(uShade<.5)return 1.;
  vec3 q=vS.xyz/vS.w*.5+.5;if(q.x<0.||q.y<0.||q.x>1.||q.y>1.)return 1.;
  float a=ign(gl_FragCoord.xy)*6.2832,s=0.;
  for(int i=0;i<16;i++){float r=sqrt((float(i)+.5)/16.),t=float(i)*2.39996+a;s+=texture(uSh,vec3(q.xy+vec2(cos(t),sin(t))*r*.0042,q.z-.0009));}
  return s/16.*mix(.16,1.,smoothstep(.43,.1,length((q.xy-.5)*vec2(1.,1.08)))); // the lamp throws a pool of light
}
float D(float h,float a){float d=h*h*(a*a-1.)+1.;return a*a/(3.14159*d*d);}
vec3 film(vec3 x){x*=uGain;return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
  vec4 A=uA[vM],B=uB[vM];
  vec2 uv=B.w<.5?vU:vU*B.y;
  vec3 dx=dFdx(vP),dy=dFdy(vP);vec2 ux=dFdx(uv),uy=dFdy(uv);
  vec3 c0=texture(uC0,uv).rgb,b0=texture(uN0,uv).rgb,c1=texture(uC1,uv).rgb,b1=texture(uN1,uv).rgb;
  vec3 alb=B.w<.5?c0:B.w<1.5?c1:vec3(1.),bp=B.w<.5?b0:B.w<1.5?b1:vec3(.5,.5,.8);
  vec3 N=normalize(vN),V=normalize(uEye-vP);if(dot(N,V)<0.)N=-N;
  vec3 T=dx*uy.y-dy*ux.y,Bt=dy*ux.x-dx*uy.x;float m=max(dot(T,T),dot(Bt,Bt));
  vec2 k=(bp.xy*2.-1.)*B.z;
  if(m>1e-14&&B.w<1.5){float s=sign(ux.x*uy.y-ux.y*uy.x)/sqrt(m);N=normalize(N*sqrt(max(.05,1.-dot(k,k)))+T*s*k.x+Bt*s*k.y);}
  float rough=clamp(bp.z*B.x,.16,1.),metal=A.a;
  if(B.w>.5&&B.w<1.5){float l=dot(alb,vec3(.33));metal*=smoothstep(.95,.45,rough);alb=mix(vec3(l)*.95,alb,.36);}
  alb*=A.rgb;
  float a=rough*rough;
  vec3 F0=mix(vec3(.04),alb*1.6+.06,metal),df=alb*(1.-metal);
  vec3 Lv=uLamp-vP;float d2=dot(Lv,Lv);vec3 L=Lv/sqrt(d2),H=normalize(L+V);
  float nl=max(dot(N,L),0.),nv=max(dot(N,V),.02),nh=max(dot(N,H),0.),vh=max(dot(V,H),0.);
  vec3 F=F0+(1.-F0)*pow(1.-vh,5.);float g=.5/mix(2.*nl*nv,nl+nv,a);
  float sh=nl>0.?shade():0.;
  vec3 c=(df+F*D(nh,a)*g*.8)*nl*sh*uLc*(9./d2);
  // the rest of the room: a little light from above, a faint reflection of the lamp's side, and a rim from behind
  vec3 R=reflect(-V,N);
  c+=df*uAmb*(.55+.45*N.y)*vA;
  c+=(F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough)*.6)*uAmb*(.35+1.7*smoothstep(-.2,1.,R.y)+uLc*.9*pow(max(dot(R,L),0.),mix(14.,2.,rough))*(.35+.65*sh))*vA;
  c+=uRimC*pow(clamp(1.-nv,0.,1.),2.2)*max(dot(N,uRim),0.)*(.4+metal);
  c*=mix(.55,1.,vA);
  o=vec4(pow(film(c),vec3(1./2.2)),1.);
  o.rgb+=(ign(gl_FragCoord.xy+7.)-.5)/200.;
}`;

let P, S, fbo, col, dep, fw = 0, fh = 0, shF, shT;
const N = 1024;
export const ready = () => {
  if (P || !gl) return;
  P = program(VS, FS);
  S = program(DARK, `${HEAD}void main(){}`);
  shT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, shT);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, N, N);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
  shF = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, shF);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, shT, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
};

// A picture file as a texture. srgb: it holds colour (not bumps or depth); alpha: keep it premultiplied; tile: it repeats.
export const picture = async (url, { srgb = false, alpha = false, tile = false } = {}) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  const im = await createImageBitmap(await res.blob(), { imageOrientation: tile ? 'flipY' : 'none', premultiplyAlpha: alpha ? 'premultiply' : 'none', colorSpaceConversion: 'none' });
  const t = gl.createTexture(), any = gl.getExtension('EXT_texture_filter_anisotropic');
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, im);
  gl.generateMipmap(gl.TEXTURE_2D);
  const wrap = tile ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, wrap], [gl.TEXTURE_WRAP_T, wrap]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
  if (any && tile) gl.texParameterf(gl.TEXTURE_2D, any.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  im.close();
  return t;
};

export const target = (w, h) => {
  if (w <= fw && h <= fh) return;
  fw = Math.max(w, fw); fh = Math.max(h, fh);
  if (!fbo) fbo = gl.createFramebuffer();
  [col, dep].forEach((r) => r && gl.deleteRenderbuffer(r));
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  const s = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
  [col, dep] = [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]].map(([f, at]) => {
    const r = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, r);
    gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, f, fw, fh);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r);
    return r;
  });
};
export const bind = (loc, unit0, tex) => { gl.activeTexture(gl.TEXTURE0 + unit0); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(loc, unit0); };
export const buffer = () => fbo;
const each = (list, u) => list.forEach((d) => { gl.bindVertexArray(d.vao); gl.uniformMatrix4fv(u.uW, false, d.W || I); gl.drawElements(gl.TRIANGLES, d.part.count, gl.UNSIGNED_INT, d.part.first * 4); });

// Draw `list` of { vao, part, W } into the lower-left w x h pixels of the GL canvas, on nothing.
// o: { mats: [{ tint, metal, rough, size, bump, kind }], tex: { stone: [colour, bumps], iron: [...] }, lamp, light, room, rim, rimLight, gain, shadow }
export const render = (w, h, cam, list, o) => {
  ready();
  size(w, h); target(w, h);
  gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.SCISSOR_TEST);
  let sm = I;
  if (o.shadow) {
    sm = mul(persp(o.shadow, 1, 1, 9), look(o.lamp, o.aim || [0, 0, 0]));
    gl.bindFramebuffer(gl.FRAMEBUFFER, shF); gl.viewport(0, 0, N, N); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(S.p); gl.uniformMatrix4fv(S.u.uS, false, sm);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2); each(list, S.u); gl.disable(gl.POLYGON_OFFSET_FILL);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo); gl.viewport(0, 0, w, h);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  const { p, u } = P, a = new Float32Array(80), b = new Float32Array(80);
  o.mats.forEach((m, i) => { if (!m) return; a.set([...m.tint, m.metal || 0], i * 4); b.set([m.rough ?? 1, m.size ?? 1, m.bump ?? 1, m.kind ?? 2], i * 4); });
  gl.useProgram(p);
  gl.uniformMatrix4fv(u.uV, false, cam.V); gl.uniformMatrix4fv(u.uP, false, cam.P); gl.uniformMatrix4fv(u.uS, false, sm);
  gl.uniform3fv(u.uEye, cam.eye); gl.uniform4fv(u.uA, a); gl.uniform4fv(u.uB, b);
  gl.uniform3fv(u.uLamp, o.lamp); gl.uniform3fv(u.uLc, o.light); gl.uniform3fv(u.uAmb, o.room);
  gl.uniform3fv(u.uRim, unit(o.rim || [0, 1, -1])); gl.uniform3fv(u.uRimC, o.rimLight || [0, 0, 0]);
  gl.uniform1f(u.uShade, o.shadow ? 1 : 0); gl.uniform1f(u.uGain, o.gain ?? 1);
  const none = noiseTex(), { stone = [none, none], iron = [none, none] } = o.tex || {};
  bind(u.uC0, 0, stone[0]); bind(u.uN0, 1, stone[1]); bind(u.uC1, 2, iron[0]); bind(u.uN1, 3, iron[1]); bind(u.uSh, 4, shT);
  each(list, u);
  gl.disable(gl.DEPTH_TEST);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, fbo); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
};
// Fill the lower-left w x h pixels with a full-screen shader
export const flat = (w, h, prog, set) => {
  size(w, h);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h);
  gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.disable(gl.SCISSOR_TEST);
  gl.useProgram(prog.p); gl.bindVertexArray(blankVao()); set(prog.u, bind);
  gl.drawArrays(gl.TRIANGLES, 0, 3); gl.activeTexture(gl.TEXTURE0);
};
