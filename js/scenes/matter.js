// Draws the objects on the page as if photographed by a window: wood, stone, iron, brass, leather, paper, sand,
// glass and what is in it. Wood, leather and paper are computed, so they stay sharp and cost no download.
import { gl, program, noiseTex, size, mul, persp, look, I } from './engine.js?v=4';
import { target, buffer, bind, picture } from './real.js?v=4';

// What a surface is made of. size: how many units one repeat covers, smaller is finer; bump: how deep it is.
const K = { iron: 1, plain: 2, masonry: 3, turned: 4, sawn: 5, planks: 6, cut: 7, leather: 8, paper: 9, strand: 10, sand: 11, gem: 12, canvas: 13, smoke: 14, shade: 15, pale: 16, globe: 17, cloth: 18, solid: 19, glass: 20, liquid: 21, brew: 22, upright: 23 };
export const of = (kind, tint, o = {}) => ({ kind: K[kind], tint, metal: 0, rough: .6, size: 1, bump: 1, ...o });

const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
const VS = `${HEAD}
layout(location=0) in vec3 aP;layout(location=1) in vec3 aN;layout(location=2) in vec2 aU;layout(location=3) in vec2 aM;
uniform mat4 uV,uP,uW,uS;uniform float uSkin;
out vec3 vP,vN,vL,vG;out vec2 vU;out float vA;out vec4 vS;flat out int vM;
void main(){vec4 w=uW*vec4(aP,1.);vP=w.xyz;vN=mat3(uW)*aN;vL=aP;vG=aN;vU=aU;vA=aM.y;vM=int(aM.x+.5);vS=uS*vec4(w.xyz+normalize(vN)*uSkin,1.);gl_Position=uP*(uV*w);}`;
const DARK_V = `${HEAD}layout(location=0) in vec3 aP;uniform mat4 uW,uS;out vec3 vP;void main(){vec4 w=uW*vec4(aP,1.);vP=w.xyz;gl_Position=uS*w;}`;
const DARK_F = `${HEAD}in vec3 vP;uniform vec4 uClip;void main(){if(dot(uClip.xyz,vP)>uClip.w)discard;}`;
const FS = `${HEAD}precision highp sampler2DShadow;
in vec3 vP,vN,vL,vG;in vec2 vU;in float vA;in vec4 vS;flat in int vM;out vec4 o;
uniform vec4 uA[24],uB[24],uClip,uPool;uniform vec3 uEye,uLamp,uLc,uAmb,uFogC,uPoolC;uniform vec2 uFog,uShift,uRes;
uniform float uShade,uGain,uT,uAmt,uReach,uSoft,uMap,uVig;uniform vec4 uSpot;
uniform sampler2D uC0,uN0,uC1,uN1,uNz;uniform sampler2DShadow uSh,uSh2;uniform mat4 uS2;uniform vec4 uWand;uniform vec3 uWandC;
float nz(vec2 p){return texture(uNz,p).r;}
float hash(float n){return fract(sin(n*91.345)*4375.85);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
vec3 film(vec3 x){x*=uGain;return pow(clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.),vec3(1./2.2));}
float shade(){
  if(uShade<.5)return 1.;
  vec3 q=vS.xyz/vS.w*.5+.5;vec2 e=smoothstep(vec2(.5),vec2(.46),abs(q.xy-.5));
  if(e.x*e.y<=0.||q.z>1.)return 1.;
  float a=ign(gl_FragCoord.xy)*6.2832,s=0.;
  for(int i=0;i<20;i++){float r=sqrt((float(i)+.5)/20.),t=float(i)*2.39996+a;s+=texture(uSh,vec3((q.xy+vec2(cos(t),sin(t))*r*uSoft)*uMap,q.z-.0006));}
  return mix(1.,s/20.,e.x*e.y);
}
// The second light, carried by the pointer: it casts shadows of its own
float shade2(){
  vec4 s4=uS2*vec4(vP,1.);if(s4.w<=.2)return 1.;
  vec3 q=s4.xyz/s4.w*.5+.5;if(q.x<=.01||q.y<=.01||q.x>=.99||q.y>=.99)return 1.;
  float a=ign(gl_FragCoord.xy+3.)*6.2832,s=0.;
  for(int i=0;i<12;i++){float r=sqrt((float(i)+.5)/12.),t=float(i)*2.39996+a;s+=texture(uSh2,vec3(q.xy+vec2(cos(t),sin(t))*r*.0055,q.z-.0007));}
  return s/12.;
}
// What shiny things reflect: a dark room with a tall leaded window on the left and a faint one on the right
float pane(vec3 R,vec3 C,vec2 s,float b){
  vec3 U=normalize(cross(vec3(0.,1.,0.),C)),W=cross(C,U);float z=dot(R,C);if(z<.03)return 0.;
  vec2 q=vec2(dot(R,U),dot(R,W))/z,e=smoothstep(s+b,s-b,abs(q)),g=abs(fract(q/s*vec2(1.,1.5)+vec2(0.,.5))-.5)*s/vec2(1.,1.5);
  return e.x*e.y*mix(1.,smoothstep(.006,.03,min(g.x,g.y)),smoothstep(.3,.08,b));
}
vec3 env(vec3 R,float r){
  float b=.05+r*1.5,k=1./(1.+r*r*9.);vec3 c=uAmb*mix(vec3(.3,.22,.16),vec3(1.5),smoothstep(-.7,1.,R.y));
  return c+uLc*(pane(R,normalize(vec3(-.66,.52,.55)),vec2(.38,.62),b)*.85+pane(R,normalize(vec3(.86,.2,.42)),vec2(.2,.5),b)*.16)*k;
}
// x tone, y height, z pores. p.x runs with the grain
vec3 wood(vec2 p){
  float w=nz(vec2(p.x*.05,p.y*.13)),q=p.y+(nz(vec2(p.x*.075,p.y*.16)+.37)-.5)*.62;
  float ring=.5+.5*sin(q*31.+nz(vec2(p.x*.16,p.y*.9))*5.),fib=nz(vec2(p.x*.31,q*4.7)),pore=smoothstep(.57,.78,nz(vec2(p.x*.31+nz(p*.11+.2)*1.7,q*15.)+.5))*smoothstep(.9,.25,fwidth(q)*15.);
  return vec3(.3*w+.3*pow(ring,1.6)+.5*fib,fib*.7+ring*.14-pore*.28,pore);
}
vec3 dent(vec3 N,float h,float k){vec3 x=dFdx(vP),y=dFdy(vP),a=cross(y,N),b=cross(N,x);float d=dot(x,a);return normalize(abs(d)*N-k*sign(d)*(dFdx(h)*a+dFdy(h)*b));}
vec3 tangent(vec3 N,vec2 uv,vec2 k){
  vec3 x=dFdx(vP),y=dFdy(vP);vec2 a=dFdx(uv),b=dFdy(uv);vec3 T=x*b.y-y*a.y,B=y*a.x-x*b.x;float m=max(dot(T,T),dot(B,B));
  return m<1e-14?N:normalize(N*sqrt(max(.05,1.-dot(k,k)))+(T*k.x+B*k.y)*sign(a.x*b.y-a.y*b.x)/sqrt(m));
}
void main(){
  if(dot(uClip.xyz,vP)>uClip.w)discard;
  vec4 A=uA[vM],B=uB[vM];int k=int(B.w+.5);vec3 tint=A.rgb,V=normalize(uEye-vP),N=normalize(vN);
  bool cap=!gl_FrontFacing&&k==21;
  if(cap)N=uClip.xyz;else if(dot(N,V)<0.)N=-N;
  vec3 Lv=uLamp-vP,L=normalize(Lv);float sun=uReach*uReach/dot(Lv,Lv);if(uSpot.w>0.)sun*=mix(.1,1.,smoothstep(1.,.35,length((vP-uSpot.xyz)*vec3(1.,.8,1.))/uSpot.w));
  if(k==15){ // only the shadow that falls on the page
    vec2 q=vU;float d=length(q),s=dot(N,L)>0.?1.-shade():1.,a=max(s*.66*smoothstep(1.,.35,d),B.y*exp(-d*d*16.));
    vec2 e=min(gl_FragCoord.xy,uRes-gl_FragCoord.xy)/uRes.y;a*=smoothstep(0.,.16,min(e.x,e.y)); // never cut off by the edge of the canvas
    o=vec4(vec3(.1,.05,.02)*a,a);return;
  }
  if(k==20){ // glass: clear in front, dark where it turns away, and the window in it
    float nv=max(dot(N,V),0.),e=pow(1.-nv,2.6),f=.05+.95*pow(1.-nv,5.);vec3 R=reflect(-V,N);
    vec3 s=film(env(R,.015)*f*1.5+env(reflect(-V,normalize(N*vec3(-.8,.9,1.)+.02)),.05)*.028*B.x),g=film(tint*uAmb*(.35+1.1*nv)+tint*uLc*.02);
    float a=clamp(.02+e*.8,0.,.8);vec3 c=g*a+s*(1.-a*.4);
    o=vec4(c,max(a,max(c.r,max(c.g,c.b))));o.rgb=min(o.rgb,o.a);return;
  }
  if(k==21){ // what is in the glass: light goes through it and gathers on the far side
    float nv=max(dot(N,V),0.),len=cap?.35:.25+1.5*nv;vec3 T=exp(log(max(tint,.004))*len*B.x),Q=normalize(vec3(-L.x,-L.y*.75,.35));
    float far=pow(max(dot(N,Q),0.),2.2),mist=nz(vL.xy*.5+vec2(uT*.01,uT*-.017))*.5+nz(vL.yx*1.3+uT*.013)*.5;
    vec3 c=T*(uAmb*2.+uLc*(.03+.5*far*(cap?0.:1.)+(cap?.12:0.)))*(.72+.56*mist);
    c+=env(reflect(-V,N),.03)*(.03+.97*pow(1.-nv,5.))*(cap?1.:.35);
    o=vec4(film(c),1.);o*=.965;return;
  }
  float rough=B.x,metal=A.a,h=0.,hk=0.,thin=0.;vec3 alb=tint;vec2 uv=vU/B.y+uShift;
  if(k==1){vec3 c=texture(uC1,uv).rgb,b=texture(uN1,uv).rgb;rough=clamp(b.z*B.x,.16,1.);float l=dot(c,vec3(.33));metal*=smoothstep(.95,.45,rough);alb*=mix(vec3(l)*.95,c,.36);N=tangent(N,uv,(b.xy*2.-1.)*B.z);}
  else if(k==3){vec3 g=abs(vG);uv=(g.z>=g.x&&g.z>=g.y?vL.xy:g.y>=g.x?vL.xz:vL.zy)/B.y+uShift;vec3 c=texture(uC0,uv).rgb,b=texture(uN0,uv).rgb;rough=clamp(b.z*B.x,.3,1.);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,.42);alb*=c*(.5+1.*nz(uv*.23))*(.82+.36*nz(uv*.07+.4));N=tangent(N,uv,(b.xy*2.-1.)*B.z);}
  else if(k==4||k==5||k==6||k==19||k==23){ // turned: grain along the axis; solid: along x; upright: boards side by side
    vec2 p=(k==4?vU.yx:k==19?vec2(vL.x,vL.z+vL.y*.8):k==23?vec2(vL.y,vL.x+vL.z*.6):vU)/B.y+uShift;float gap=1.;
    if(k==6||k==23){float y=p.y/.62,i=floor(y);p+=vec2(hash(i)*9.,hash(i+.5)*3.);y=fract(y);gap=smoothstep(0.,.022,min(y,1.-y));alb*=.78+.44*hash(i+.2);}
    vec3 w=wood(p);alb*=mix(.36,1.3,w.x)*(1.-.3*w.z)*mix(.1,1.,gap);h=w.y*B.y*.05+gap*.02;hk=B.z;rough=clamp(B.x+(.5-w.x)*.25+w.z*.25,.2,1.);
  }
  else if(k==7){float a=nz(uv*.21),b=nz(uv*.9+.3),c=nz(uv*3.1);alb*=.62+.45*a+.34*b;h=(b*.6+c*.4)*.03;hk=B.z;rough=clamp(B.x+(b-.5)*.3,.18,1.);}
  else if(k==8){float a=nz(uv*.35),b=nz(uv*4.2),c=nz(uv*1.3+.4);alb*=.5+.55*a+.3*c;alb*=mix(1.25,.9,smoothstep(.35,.6,b));h=b*.0045+c*.006;hk=B.z;rough=clamp(B.x+(c-.5)*.45,.22,1.);}
  else if(k==9){ // a page, written on in rows if it has any
    float f=nz(vU*.9+.1),g=nz(vU*4.3);vec2 e=min(vU,1.-vU);alb*=(.8+.24*f+.1*g)*mix(.62,1.,smoothstep(0.,.13+.05*g,min(e.x,e.y)));h=(f*.6+nz(vU*2.1)*.4)*.05;hk=.5;
    if(B.y>1.){
      float y=(1.-vU.y)*(B.y+2.)-1.,r=floor(y),q=fract(y)-.52,x=vU.x,end=r<0.||r>=B.y?0.:.9-.42*step(.72,hash(r+B.y))*hash(r*3.1);
      float word=smoothstep(.34,.4,nz(vec2(x*2.6+r*.37,r*.13))),wave=sin(x*330.+r*9.+sin(x*97.)*2.4)*.12+sin(x*131.+r*5.)*.12*step(.55,nz(vec2(x*9.,r*.3)));
      float ink=word*smoothstep(.13,.03,abs(q-wave))*step(.09,x)*step(x,end)*step((r+x)/(B.y+2.),uAmt);alb=mix(alb,vec3(.03,.018,.012),ink*.8);
    }
  }
  else if(k==10){float f=nz(vU*vec2(2.,.4)/B.y),i=hash(floor(vA*97.));alb*=(.55+.8*f)*(.72+.5*i);rough=B.x;}
  else if(k==11){float g=nz(vU*23.),f=nz(vU*3.1);alb*=.62+.5*g+.25*f;h=g*.006+f*.012;hk=.8;}
  else if(k==13){float f=nz(vU*.8),g=nz(vU*3.);alb*=.5+.7*f+.4*g;h=g*.02;hk=.7;}
  else if(k==17){float l=nz(vU*.42+.13);alb=mix(alb,vec3(.33,.22,.1),smoothstep(.52,.56,l));alb*=.75+.5*nz(vU*2.);vec2 g=abs(fract(vU*3.)-.5);alb*=.72+.28*smoothstep(.0,.05,.5-max(g.x,g.y));}
  else if(k==18){float a=nz(uv*.4),b=nz(uv*vec2(7.,7.));alb*=.66+.5*a+.22*b;h=b*.006;hk=B.z;}
  else if(k==22){ // thick, slowly turning
    float r=length(vL.xz),s=sin(r*2.6),c=cos(r*2.6);vec2 q=mat2(c,-s,s,c)*vL.xz;float a=nz(q*.34+.2),b=nz(q*1.1+uT*.006),m=smoothstep(.5,.72,a*.6+b*.4);
    alb=mix(alb*.35,alb*1.5,m);h=m*.03+b*.02;hk=.8;rough=mix(.1,.34,m);
  }
  else if(k==2){rough=clamp(B.x+(nz(uv*1.3)-.5)*.16,.1,1.);alb*=.9+.2*nz(uv*.5);}
  if(hk>0.)N=dent(N,h,hk);
  float nv=max(dot(N,V),.02);vec3 R=reflect(-V,N);
  if(k==16){float d=length(vL.xy*vec2(1.25,.8)-vec2(0.,.34));o=vec4(film(tint*B.y*(.05+1.15*exp(-d*d*2.6))),1.);return;} // light from a room beyond
  if(k==12){ // a cut stone: each facet shows the room through a different path
    vec3 j=normalize(vec3(hash(vG.x*7.+vG.y*3.),hash(vG.y*5.+vG.z*11.),hash(vG.z*9.+vG.x))-.5),r=refract(-V,N,.56),a=reflect(r,j),b=reflect(a,normalize(j.yzx+vec3(0.,.3,0.)));
    vec3 T=exp(log(max(tint,.004))*1.5);float deep=.35+.65*hash(vG.x*31.+vG.y*17.+vG.z*23.);vec3 c=T*deep*(env(a,.12)*.75+env(b,.2)*.6+uAmb*.7+uLc*.07*pow(max(dot(-N,L)*.5+.5,0.),3.))+env(R,.02)*(.1+.9*pow(1.-nv,5.));
    o=vec4(film(c),1.);return;
  }
  if(k==14){ // smoke turning in a ball
    vec2 q=vec2(atan(vL.x,vL.z)*.16,vL.y*.34);float a=nz(q+vec2(uT*.012,0.)),b=nz(q*2.3+vec2(-uT*.021,a*.35)),c=nz(q*5.1+vec2(b*.3,uT*.02)),m=smoothstep(.3,.82,a*.45+b*.38+c*.22);
    float w=max(dot(N,L)*.5+.5,0.);vec3 c3=mix(vec3(.012,.011,.012),tint,m*m)*(uAmb*2.+uLc*(.06+.26*w*w));c3*=.35+.65*nv;
    o=vec4(film(c3),1.);return;
  }
  float nl=dot(N,L);if(k==10||k==18)nl=(nl+.25)/1.25;nl=max(nl,0.);
  float sh=nl>0.?shade():0.,a2=pow(max(rough,.16),4.);vec3 H=normalize(L+V);float nh=max(dot(N,H),0.),vh=max(dot(V,H),0.),D=nh*nh*(a2-1.)+1.;
  vec3 F0=mix(vec3(.04),alb,metal),df=alb*(1.-metal),F=F0+(1.-F0)*pow(1.-nv,5.)*(1.-rough*.9);
  vec3 c=df*(nl*sh*uLc*sun+uAmb*(.62+.38*N.y)*vA*1.15+uAmb*vec3(.34,.22,.13)*max(-N.y,0.)*vA);
  float g=.5/mix(2.*nl*nv,nl+nv,rough*rough);
  c+=min(F0*a2/(3.14159*D*D)*g,vec3(6.))*nl*sh*uLc*sun*smoothstep(.16,.5,rough)*.6;
  c+=env(R,rough)*F*mix(.35,1.,vA)*(k==10||k==18||k==3?.3:1.)*mix(.45+.55*sh,1.,.4);
  if(uPool.w>0.){vec3 q=(vP-uPool.xyz)/uPool.w;c+=df*uPoolC*exp(-dot(q,q)*2.2)*(1.-sh*.75);} // light that has come through a coloured bottle
  if(uWand.w>0.){
    vec3 q=uWand.xyz-vP;float d=dot(q,q),x=d/(uWand.w*uWand.w);vec3 l=q*inversesqrt(d);float m=dot(N,l);if(k==10||k==18)m=(m+.25)/1.25;
    if(m>0.&&x<1.){float y=(1.-x)*(1.-x)/(.3+x*3.2)*shade2();vec3 h2=normalize(l+V);float n2=max(dot(N,h2),0.),D2=n2*n2*(a2-1.)+1.;
      c+=uWandC*m*y*(df+min(F0*a2/(3.14159*D2*D2)*.25/max(nv+m*(1.-nv),.1),vec3(4.))*smoothstep(.12,.5,rough)*.6);}
  }
  c*=mix(.5,1.,vA);
  c=mix(c,uFogC,smoothstep(uFog.x,uFog.y,length(uEye-vP)));
  vec2 e=gl_FragCoord.xy/uRes-.5;c*=1.-uVig*dot(e,e);
  o=vec4(film(c)+(ign(gl_FragCoord.xy+7.)-.5)/160.,1.);
}`;

const N = 2048, WIDE = [0, 1, 0, 1e6];
let P, S, shF, shT, shF2, shT2, tex = null, loading = null;
const ready = () => {
  if (P) return;
  P = program(VS, FS); S = program(DARK_V, DARK_F);
  [shT, shF] = depth(N);
};
const depth = (n) => { // a square to draw shadows into
  const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
  [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([a, b]) => gl.texParameteri(gl.TEXTURE_2D, a, b));
  gl.bindFramebuffer(gl.FRAMEBUFFER, f);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return [t, f];
};
// The photographed stone and iron, shared by every scene
export const surfaces = () => (loading ||= (async () => {
  const get = (n, srgb) => picture(new URL(`../../img/${n}.webp?v=1`, import.meta.url), { srgb, tile: true });
  const [a, b, c, d] = await Promise.all([get('stone', true), get('stone-bump'), get('iron', true), get('iron-bump')]);
  return (tex = { stone: [a, b], iron: [c, d] });
})());
export const loaded = () => !!tex;
// One flat colour, for stone and iron whose photographs did not arrive
let bare = null;
const plain = (...c) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([...c, 255])); [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST)); return t; };

// Draw `list` of { vao, part, W, pass, cull, clip, amt, ghost } into the lower-left w x h pixels of the GL canvas.
// pass: 0 solid, 1 glass behind, 2 liquid, 3 glass in front; ghost: casts no shadow.
// o: { mats, lamp, aim, reach, light, room, gain, t, soft, map, fog, fogC, pool, poolC, shift, vig, wand }; wand: a second light with shadows, { at, r: how far it reaches, c: colour }; reach: how far round `aim` shadows are cast
export const show = (w, h, cam, list, o) => {
  ready();
  size(w, h); target(w, h);
  const aim = o.aim || [0, 0, 0], r = o.reach || 2.4, far = Math.hypot(...o.lamp.map((x, i) => x - aim[i])), sm = mul(persp(2 * Math.asin(Math.min(.9, r / far)), 1, Math.max(.2, far - r * 1.5), far + r * 1.5), look(o.lamp, aim)), m = o.map || 1024;
  const all = [0, 1, 2, 3].flatMap((k) => list.filter((d) => (d.pass || 0) === k));
  gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.SCISSOR_TEST);
  const cast = (f, n, mat) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, n, n); gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, n, n); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
    gl.useProgram(S.p); gl.uniformMatrix4fv(S.u.uS, false, mat); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3);
    all.forEach((d) => { if (d.ghost || d.pass === 1 || d.pass === 3) return; gl.bindVertexArray(d.vao); gl.uniformMatrix4fv(S.u.uW, false, d.W || I); gl.uniform4fv(S.u.uClip, d.clip || WIDE); gl.drawElements(gl.TRIANGLES, d.part.count, gl.UNSIGNED_INT, d.part.first * 4); });
    gl.disable(gl.POLYGON_OFFSET_FILL);
  };
  cast(shF, m, sm);
  const wd = o.wand, wm = wd && mul(persp(2.1, 1, .4, wd.r * 2), look(wd.at, [wd.at[0], wd.at[1], wd.at[2] - 9]));
  if (wd) { if (!shT2) [shT2, shF2] = depth(1024); cast(shF2, 1024, wm); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, buffer()); gl.viewport(0, 0, w, h);
  gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, w, h); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.disable(gl.SCISSOR_TEST);
  const { p, u } = P, a = new Float32Array(96), b = new Float32Array(96);
  o.mats.forEach((x, i) => { if (!x) return; a.set([...x.tint, x.metal], i * 4); b.set([x.rough, x.size, x.bump, x.kind], i * 4); });
  gl.useProgram(p);
  gl.uniformMatrix4fv(u.uV, false, cam.V); gl.uniformMatrix4fv(u.uP, false, cam.P); gl.uniformMatrix4fv(u.uS, false, sm);
  gl.uniform3fv(u.uEye, cam.eye); gl.uniform4fv(u.uA, a); gl.uniform4fv(u.uB, b);
  gl.uniform3fv(u.uLamp, o.lamp); gl.uniform3fv(u.uLc, o.light || [2.15, 1.94, 1.66]); gl.uniform3fv(u.uAmb, o.room || [.2, .185, .17]);
  gl.uniform1f(u.uReach, far); gl.uniform1f(u.uSkin, r * .006); gl.uniform1f(u.uSoft, o.soft || .011); gl.uniform1f(u.uMap, m / N); gl.uniform1f(u.uShade, 1);
  gl.uniform4fv(u.uSpot, o.spot ? [...(o.spotAt || aim), o.spot] : [0, 0, 0, 0]); gl.uniform1f(u.uGain, o.gain ?? 1); gl.uniform1f(u.uT, o.t || 0); gl.uniform1f(u.uVig, o.vig || 0); gl.uniform2f(u.uRes, w, h);
  gl.uniform2fv(u.uFog, o.fog || [1e4, 2e4]); gl.uniform3fv(u.uFogC, o.fogC || [0, 0, 0]);
  gl.uniform4fv(u.uPool, o.pool || [0, 0, 0, 0]); gl.uniform3fv(u.uPoolC, o.poolC || [0, 0, 0]);
  const { stone, iron } = tex || (bare ||= { stone: [plain(120, 108, 94), plain(128, 128, 225)], iron: [plain(84, 76, 70), plain(128, 128, 170)] });
  bind(u.uC0, 0, stone[0]); bind(u.uN0, 1, stone[1]); bind(u.uC1, 2, iron[0]); bind(u.uN1, 3, iron[1]); bind(u.uSh, 4, shT); bind(u.uNz, 5, noiseTex()); bind(u.uSh2, 6, shT2 || shT);
  gl.uniform4fv(u.uWand, wd ? [...wd.at, wd.r] : [0, 0, 0, 0]); if (wd) { gl.uniform3fv(u.uWandC, wd.c); gl.uniformMatrix4fv(u.uS2, false, wm); }
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  all.forEach((d) => {
    if (d.pass || d.veil) gl.enable(gl.BLEND); else gl.disable(gl.BLEND);
    gl.depthMask(!(d.pass === 1 || d.pass === 3 || d.veil));
    if (d.cull) { gl.enable(gl.CULL_FACE); gl.cullFace(d.cull === 'front' ? gl.FRONT : gl.BACK); } else gl.disable(gl.CULL_FACE);
    gl.bindVertexArray(d.vao); gl.uniformMatrix4fv(u.uW, false, d.W || I); gl.uniform4fv(u.uClip, d.clip || WIDE); gl.uniform1f(u.uAmt, d.amt ?? 1); gl.uniform2fv(u.uShift, d.shift || [0, 0]);
    gl.drawElements(gl.TRIANGLES, d.part.count, gl.UNSIGNED_INT, d.part.first * 4);
  });
  gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE); gl.disable(gl.DEPTH_TEST); gl.depthMask(true);
  gl.bindFramebuffer(gl.READ_FRAMEBUFFER, buffer()); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
  gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE0);
};
