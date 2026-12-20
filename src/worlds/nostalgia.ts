import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 01 — NOSTALGIA (Synthwave / Vaporwave)
// An endless drive along a gently curving retro-futuristic highway. Six environments are laid
// out along the road and blend physically as you drive into them:
//   0 coastal highway · 1 neon city · 2 mountain pass · 3 light tunnel · 4 future desert · 5 sunset mirage
// Techniques: analytic layers (façades, palms, tunnel, road) are intersected in a sheared
// "road space" that follows the curve, a heightfield march for mountains and dunes, wet
// asphalt / sea reflections with Fresnel, layered silhouettes, a slit synth sun, chrome
// sculptures, mild VHS texture.

const FRAG = /* glsl */ `
uniform float uSpinN;
uniform float uNeon;

// ── road centre line (world x as a function of z) ──
float rc(float z){ return 26.*sin(z*.0016) + 6.*sin(z*.0043 + 1.); }
float rcd(float z){ return 26.*.0016*cos(z*.0016) + 6.*.0043*cos(z*.0043 + 1.); }

vec3 camPath(float s){
  float z = -s;
  return vec3(rc(z) - 1.6 + .9*sin(s*.0029), 1.35 + .12*sin(s*.0041) + .55*envW(2, s), z);
}
${CINECAM}

float wCoast(float s){ return envW(0, s); }
float wCity(float s){ return envW(1, s); }
float wPass(float s){ return envW(2, s); }
float wTun(float s){ return envW(3, s); }
float wDes(float s){ return envW(4, s); }
float wMir(float s){ return envW(5, s); }

vec3 SUN;
float SUNSZ;
float PH; // neon city: slow cycle from endless sunset into violet night and back
vec3 skyCol(vec3 rd){
  float s = uDist;
  vec3 hor = EP3(s, vec3(1.45,.48,.2), vec3(1.2,.22,.45), vec3(1.05,.25,.52), vec3(1.05,.25,.52), vec3(.95,.32,.16), vec3(1.25,.55,.5));
  vec3 mid = EP3(s, vec3(.5,.06,.38), vec3(.36,.03,.42), vec3(.26,.04,.38), vec3(.26,.04,.38), vec3(.13,.03,.26), vec3(.6,.22,.5));
  vec3 top = EP3(s, vec3(.05,.0,.13), vec3(.03,.0,.1), vec3(.02,.0,.08), vec3(.02,.0,.08), vec3(.005,.0,.04), vec3(.25,.12,.4));
  hor = mix(hor, vec3(.45,.12,.95), PH); mid = mix(mid, vec3(.1,.02,.3), PH); top = mix(top, vec3(.0,.0,.03), PH);
  float y = rd.y;
  vec3 c = mix(hor, mid, smoothstep(-.02, .2, y));
  c = mix(c, top, smoothstep(.15, .7, y));
  c += vec3(.5,.12,.45)*exp(-pow((y-.04)*22., 2.))*.22;
  vec2 cp = rd.xz/(rd.y + .15)*1.2 + vec2(0., uDist*.0008);
  float cl = smoothstep(.5, .9, fbm2(cp*.18))*smoothstep(.02, .25, y)*(1. - .7*wDes(s));
  c = mix(c, hor*.9 + vec3(.2,.0,.2), cl*.35);
  float sw = EP(s, 0., .05, .35, .35, 1., .0) + PH;
  if(sw > .01 && y > 0.){
    vec2 sp = vec2(atan(rd.x, -rd.z)*120., y*160.);
    vec2 id = floor(sp); float h = hash12(id);
    float st = step(.988, h)*smoothstep(.45, .0, length(fract(sp) - .5));
    c += vec3(.85,.8,1.)*st*sw*smoothstep(.04, .3, y)*(.6 + .4*sin(uTime*2. + h*60.));
  }
  return c;
}

vec3 sunCol(vec3 rd){
  vec3 sd = SUN;
  float sz = SUNSZ;
  if(rd.z > 0.) return vec3(0.);
  vec2 q = rd.xy/-rd.z - sd.xy/-sd.z;
  float r = length(q)/sz;
  float yy = q.y/sz;
  float slits = 1.;
  if(yy < .3){
    float f = fract(yy*5.5 + uTime*.12 + uDist*.0004);
    float w = mix(.03, .55, smoothstep(.3, -1., yy));
    slits = smoothstep(w, w + .05, f);
  }
  float disc = smoothstep(1., .985, r)*slits;
  float night = wDes(uDist);
  vec3 c1 = mix(vec3(1.9,1.1,.28), vec3(1.6,.65,.35), night);
  vec3 c2 = mix(vec3(1.6,.08,.55), vec3(1.,.05,.25), night);
  vec3 c = mix(c2, c1, smoothstep(-1., .9, yy));
  vec3 glow = c2*.45*exp(-max(r - 1., 0.)*2.2)*(1. + uNeon*.5);
  return c*disc*(1. + uNeon*.3) + glow*(1. - disc);
}

vec4 backdrop(vec3 rd){
  float sF = uDist + 450.;
  float a = atan(rd.x, -rd.z);
  float y = rd.y;
  float wS = min(wCity(sF) + wCity(uDist)*.5, 1.);
  float wM = min(wPass(sF) + wTun(sF) + wPass(uDist)*.6, 1.);
  float wD = min(wDes(sF) + wDes(uDist)*.5, 1.);
  float cell = floor(a*70.);
  float hS = (.012 + pow(hash11(cell*1.7), 3.)*.075 + step(.93, hash11(cell*3.1))*.05)*wS;
  float hM = (.02 + .11*fbm2(vec2(a*.9, 3.)) - .03)*wM;
  float m = fbm2(vec2(a*.6, 7.));
  float hD = (smoothstep(.45, .6, m)*.03*(.7 + .3*fbm2(vec2(a*6., 2.))) + .004)*wD;
  float h = max(hS, max(hM, hD));
  if(y > h || y < -.003) return vec4(0.);
  vec3 c = vec3(.04,.008,.08);
  if(hS >= h - 1e-4 && wS > 0.){
    vec2 w = vec2(fract(a*280.), fract(y*300.));
    float lit = step(.62, hash12(vec2(floor(a*280.), floor(y*300.))))*step(.3, w.x)*step(.4, w.y);
    c += mix(vec3(1.,.35,.8), vec3(.25,.9,1.), hash11(cell))*lit*.5*(1. + uNeon);
  } else if(hM >= h - 1e-4){
    c = mix(vec3(.09,.02,.13), vec3(.03,.0,.06), smoothstep(h, 0., y));
    c += vec3(1.,.3,.6)*smoothstep(.004, .0, h - y)*.6;
  } else {
    c = vec3(.12,.03,.08)*(1. - smoothstep(0., h, y)*.4);
    c += vec3(1.,.4,.2)*smoothstep(.003, .0, h - y)*.4;
  }
  return vec4(c, 1.);
}

vec4 facade(vec3 ro, vec3 rd, float X, float side, float seed, out float tOut){
  tOut = 1e9;
  if(rd.x*side <= 0.) return vec4(0.);
  float t = (side*X - ro.x)/rd.x;
  if(t <= 0.) return vec4(0.);
  vec3 p = ro + rd*t;
  float s = -p.z;
  float w = wCity(s);
  float W = 9. + seed*3.;
  float z = p.z + seed*37.;
  float cid = floor(z/W);
  float u = fract(z/W);
  float hs = hash11(cid*1.31 + seed*7.);
  if(hs*1.25 > w) return vec4(0.);
  float H = 10. + pow(hash11(cid*2.7 + seed), 1.5)*40.*(.4 + .6*w);
  if(u < .06 || u > .94 || p.y > H || p.y < 0.) return vec4(0.);
  tOut = t;
  vec3 c = vec3(.012,.004,.024);
  c *= .8 + .4*step(.5, fract(z*.5));
  vec2 wq = vec2(fract(z*1.1), fract(p.y*.75));
  vec2 wid = vec2(floor(z*1.1), floor(p.y*.75));
  float win = step(.25, wq.x)*step(wq.x, .8)*step(.3, wq.y)*step(wq.y, .85);
  float lit = step(.58, hash12(wid + cid));
  vec3 wc = mix(vec3(1.,.55,.3), vec3(.3,.8,1.), hash12(wid*.7));
  wc = mix(wc, vec3(1.,.25,.8), step(.82, hash12(wid*1.3)));
  c += wc*win*lit*(.5 + uNeon*.5 + PH*.6);
  // rooftop beacons and a crown of neon on the tallest towers
  c += vec3(1.,.15,.6)*smoothstep(.35, .0, abs(p.y - H + .6))*step(30., H)*(.6 + .8*PH);
  float hasSign = step(.45, hash11(cid*5.1 + seed));
  float su = abs(u - (.2 + .6*hash11(cid*9.)));
  if(hasSign > 0. && su < .045){
    float sy0 = H*(.25 + .2*hash11(cid)), sy1 = sy0 + 6. + hash11(cid*3.)*8.;
    if(p.y > sy0 && p.y < sy1){
      vec2 g = vec2(su/.045, fract((p.y - sy0)*.6));
      float gid = floor((p.y - sy0)*.6);
      vec2 gc = floor(vec2(g.x*1.5 + .5, g.y*3.));
      float stroke = step(.45, hash12(gc + gid*3.1 + cid));
      float frame = step(.85, g.x) + step(g.y, .08);
      vec3 nc = mix(vec3(1.,.15,.65), vec3(.1,.95,1.), step(.5, hash11(cid*1.7)));
      c = mix(c, nc*(1.4 + uNeon*1.6), clamp(stroke*step(g.y, .9) + frame*.5, 0., 1.)*.9);
    }
  }
  c += vec3(1.,.3,.7)*smoothstep(.25, .0, H - p.y)*.7;
  float fog = 1. - exp(-t*.007*uAtmos);
  c = mix(c, vec3(.3,.04,.26), fog*.7);
  return vec4(c, 1.);
}

float palmSDF(vec2 q, float seed){
  float H = 8.5 + seed*3.;
  float bend = (seed - .5)*2.;
  float tx = bend*pow(clamp(q.y/H, 0., 1.), 2.)*1.5;
  float trunk = abs(q.x - tx) - mix(.28, .14, clamp(q.y/H, 0., 1.));
  trunk = max(trunk, max(-q.y, q.y - H));
  vec2 top = vec2(bend*1.5, H);
  float d = trunk;
  for(int i=0;i<7;i++){
    float fi = float(i);
    float ang = -2.6 + fi*.87 + sin(uTime*.6 + fi + seed*9.)*.05;
    vec2 dir = vec2(cos(ang), sin(ang)*.5 + .35);
    float L = 4. + hash11(fi + seed*13.)*1.5;
    float best = 1e9;
    vec2 prev = top;
    for(int k=1;k<6;k++){
      float sv = float(k)/5.;
      vec2 pp = top + dir*sv*L + vec2(0., -sv*sv*2.6);
      vec2 pa = q - prev, ba = pp - prev;
      float hh = clamp(dot(pa, ba)/dot(ba, ba), 0., 1.);
      float sAt = (float(k-1) + hh)/5.;
      float w = .4*pow(1. - sAt, .7)*(.85 + .15*sin(sAt*45.)) + .02;
      best = min(best, length(pa - ba*hh) - w);
      prev = pp;
    }
    d = min(d, best);
  }
  return d;
}

float sculpt(vec3 p, float k){
  p.yz *= rot(.35 + k);
  p.xz *= rot(uSpinN*.3 + k*3.);
  float R = 3.2 + uBass*.3;
  vec2 q = vec2(length(p.xz) - R, p.y);
  float a = atan(p.z, p.x);
  q *= rot(a*1.5 + uSpinN);
  float d = sdBox2(q, vec2(.95, .32)) - .12;
  vec3 sp = vec3(cos(uSpinN*1.3)*R, sin(uSpinN*1.3)*.6, sin(uSpinN*1.3)*R);
  d = min(d, length(p - sp) - .55);
  return d*.8;
}

float terrainH(vec2 xz){
  float s = -xz.y;
  float dx = abs(xz.x - rc(xz.y));
  float wm = wPass(s) + wTun(s)*.9, wd = wDes(s);
  if(wm + wd < .001) return -1.;
  float edge = smoothstep(10., 34., dx);
  float h = 0.;
  if(wm > .001){
    vec2 p = xz*.0045;
    float r = 0., a = .6, f = 1.;
    for(int i=0;i<4;i++){ float n = 1. - abs(vnoise(p*f)*2. - 1.); r += a*n*n; a *= .45; f *= 2.07; p += vec2(3.1, 1.7); }
    float far = smoothstep(18., 140., dx);
    h += wm*(r*r*150.*far + 6.*smoothstep(10., 40., dx)*vnoise(xz*.05) - 4.)*edge;
  }
  if(wd > .001){
    vec2 p = xz*vec2(.02, .008);
    float dn = sin(p.x*6. + 2.*tnoise(p*30.))*.5 + .5;
    h += wd*(dn*dn*7. + tnoise(xz*.05)*5. - 1.)*edge;
  }
  return h;
}

vec3 envRefl(vec3 rd){
  vec3 c = skyCol(rd) + sunCol(rd);
  vec4 b = backdrop(rd); c = mix(c, b.rgb, b.a);
  if(rd.y < 0.) c = vec3(.03,.0,.06);
  return c;
}

float tunnelHit(vec3 ro, vec3 rd){
  float R = 10.;
  float A = rd.x*rd.x + rd.y*rd.y;
  float B = 2.*(ro.x*rd.x + ro.y*rd.y);
  float C = ro.x*ro.x + ro.y*ro.y - R*R;
  float D = B*B - 4.*A*C;
  if(D < 0. || A < 1e-6) return 1e9;
  float t = (-B + sqrt(D))/(2.*A);
  return t > 0. ? t : 1e9;
}
vec3 tunnelShade(vec3 p, float t){
  float s = -p.z;
  float ang = atan(p.y, p.x);
  vec3 c = vec3(.02,.012,.035);
  vec2 pg = vec2(ang*8., s*.25);
  vec2 f = abs(fract(pg) - .5);
  c *= .7 + .5*step(max(f.x, f.y), .46);
  float ring = smoothstep(.0, .025, abs(fract(s/14.) - .5) - .47);
  float ringPhase = .6 + .4*sin(s*.3 - uTime*6.);
  c += mix(vec3(1.,.25,.75), vec3(.2,.85,1.), step(.5, fract(s/28.)))*ring*(.8 + uKick*.5 + uNeon*.8)*ringPhase;
  float strip = smoothstep(.0, .03, abs(fract(ang*2.546) - .5) - .46);
  c += vec3(1.,.55,.3)*strip*.35;
  // soft bounce light from the rings onto the panels
  c += vec3(.5,.15,.45)*.12*(.6 + .4*cos(s/14.*TAU));
  float fog = 1. - exp(-t*.01*uAtmos);
  return mix(c, vec3(.15,.03,.18), fog*.6);
}

vec3 groundShade(vec3 ro, vec3 rd, float t, vec3 roR, vec3 rdR){
  vec3 p = ro + rd*t;
  float s = -p.z;
  float dx = p.x - rc(p.z);
  float x = abs(dx);
  float road = step(x, 4.6);
  float coast = wCoast(s);
  bool sea = coast > .5 && dx < -7.5;
  vec2 nn = (vec2(tnoise(p.xz*vec2(1.5,.25)), tnoise(p.xz*vec2(1.5,.25) + 40.)) - .5)*(.025 + .06*(1. - road));
  if(sea){
    float tt = uTime*.6;
    nn = vec2(sin(p.x*.3 + tt) + sin(p.z*.21 + tt*1.3), sin(p.z*.27 - tt) + sin(p.x*.19 + p.z*.1))*.035 + (vec2(tnoise(p.xz*.8 + tt), tnoise(p.xz*.8 - tt + 19.)) - .5)*.08;
  }
  vec3 n = normalize(vec3(nn.x, 1., nn.y));
  vec3 rf = reflect(rd, n);
  vec3 refl = envRefl(rf);
  vec3 pR = roR + rdR*t;
  vec3 rfR = reflect(rdR, n);
  if(wCity(s) > .05){
    for(int k=0;k<2;k++){
      float side = k==0 ? -1. : 1.;
      float tf; vec4 f = facade(pR + vec3(0,.01,0), rfR, 18., side, 0., tf);
      if(f.a > 0.) refl = f.rgb;
    }
  }
  if(wTun(s) > .5){
    float tt = tunnelHit(pR + vec3(0,.01,0), rfR);
    if(tt < 1e8) refl = tunnelShade(pR + rfR*tt, t + tt);
  }
  float fres = .04 + .96*pow(1. - max(dot(-rd, n), 0.), 5.);
  vec3 c;
  if(sea){
    vec3 deep = vec3(.03,.01,.08);
    c = deep + refl*mix(.15, 1., fres);
    c += vec3(2.,.9,.5)*pow(max(dot(rf, SUN), 0.), 300.)*6.;
    float shore = smoothstep(1.5, 0., abs(dx + 7.8));
    c += vec3(.8,.4,.7)*shore*.25;
  } else if(road > 0.){
    c = vec3(.012,.006,.02);
    c += refl*mix(.22, .9, fres);
    float dash = step(.45, fract(p.z*.08))*smoothstep(.12, .06, x);
    float edge = smoothstep(.1, .0, abs(x - 4.2));
    c += vec3(1.,.85,.6)*dash*.85 + vec3(1.,.2,.7)*edge*(1.1 + uKick*.6);
  } else {
    c = vec3(.01,.0,.02) + refl*fres*.45;
    float gridW = coast + wCity(s) + wMir(s) + wPass(s)*.3;
    if(gridW > .01){
      vec2 g = vec2(dx, p.z)/2.;
      vec2 fw = fwidth(g) + .001;
      vec2 dl = .5 - abs(fract(g) - .5);
      vec2 gl = smoothstep(fw*1.5, vec2(0.), dl)*clamp(.6/(fw*8.), 0., 1.);
      float grid = max(gl.x, gl.y);
      vec3 gcol = mix(vec3(.1,.85,1.), vec3(1.,.15,.8), smoothstep(5., 40., x));
      c += gcol*grid*(.7 + uKick*1.)*exp(-t*.012)*min(gridW, 1.);
    }
    float mw = wMir(s);
    c = mix(c, refl*.7 + vec3(.03,.01,.04), mw*(1. - road));
    float dw = wDes(s) + wPass(s)*.7;
    if(dw > .01){
      float dif = .35 + .65*clamp(.5 + nn.x*4., 0., 1.);
      vec3 sand = mix(vec3(.05,.015,.07), vec3(.3,.12,.1), wDes(s))*dif*(.85 + .3*tnoise(p.xz*vec2(.6, 2.)));
      c = mix(c, sand + refl*fres*.08, min(dw, 1.));
    }
  }
  float fog = 1. - exp(-t*.006*uAtmos);
  vec3 hz = EP3(s, vec3(.8,.18,.35), vec3(.55,.08,.4), vec3(.4,.08,.42), vec3(.25,.05,.3), vec3(.3,.1,.18), vec3(1.,.55,.6));
  return mix(c, hz, fog);
}

vec3 terrainShade(vec3 p, vec3 rd, float t){
  float s = -p.z;
  vec2 e = vec2(.25 + t*.004, 0.);
  float h = terrainH(p.xz);
  vec3 n = normalize(vec3(h - terrainH(p.xz + e.xy), e.x, h - terrainH(p.xz + e.yx)));
  float wd = wDes(s);
  float dif = max(dot(n, normalize(SUN + vec3(0., .25, 0.))), 0.);
  vec3 rock = mix(vec3(.06,.015,.09), vec3(.32,.12,.1), wd);
  vec3 c = rock*(.25 + dif*1.2);
  float rim = pow(1. - max(dot(-rd, n), 0.), 4.);
  c += mix(vec3(1.,.25,.7), vec3(1.,.5,.25), wd)*rim*.6;
  // sand ripples / snow line
  c *= 1. + wd*.15*sin(p.x*1.3 + tnoise(p.xz*.4)*6.);
  c = mix(c, vec3(.55,.35,.65)*(.4 + dif), smoothstep(70., 110., p.y)*(1. - wd)*smoothstep(.5, .9, n.y));
  float cl = smoothstep(.0, .03, abs(fract(p.y*.1) - .5) - .465)*(1. - wd)*exp(-t*.004)*smoothstep(8., 30., p.y);
  c += vec3(.25,.6,1.)*cl*.18;
  float fog = 1. - exp(-t*.0055*uAtmos);
  vec3 hz = mix(vec3(.4,.08,.42), vec3(.55,.18,.2), wd);
  fog = max(fog, smoothstep(6., -4., p.y)*.6*uAtmos);
  return mix(c, hz, clamp(fog, 0., 1.));
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  float band = smoothstep(.04, .0, abs(fract(uTime*.05) - fc.y/uRes.y));
  fc.x += (hash11(floor(fc.y*.5) + floor(uTime*24.)) - .5)*(.3 + band*2.5)*uMotion;
  vec2 uv = (fc - .5*uRes)/uRes.y;

  PH = wCity(uDist)*smoothstep(.1, .9, .5 - .5*cos(uDist*.0009));
  float sun0 = EP(uDist, .10, .12, .07, .07, .035, .15) - .2*PH;
  SUN = normalize(vec3(0., sun0, -1.));
  SUNSZ = EP(uDist, .25, .24, .29, .29, .22, .36);

  vec3 ro;
  mat3 cam = cineCam(uDist, 10., 1.4, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.45)));

  // road space: shear so the road at the camera is straight along -z
  float m = rcd(ro.z);
  vec3 roR = vec3(ro.x - rc(ro.z), ro.y, ro.z);
  vec3 rdR = vec3(rd.x - m*rd.z, rd.y, rd.z);

  vec3 col = skyCol(rd) + sunCol(rd);
  vec4 bk = backdrop(rd); col = mix(col, bk.rgb, bk.a);
  float tNear = 1e9;

  float wT = 0.;
  for(int i=0;i<4;i++){ float ss = uDist + float(i)*160.; wT = max(wT, wPass(ss) + wTun(ss) + wDes(ss)); }
  if(wT > .01){
    float t = 2.;
    int N = uQuality < 2 ? 70 : 100;
    for(int i=0;i<100;i++){
      if(i >= N) break;
      vec3 p = ro + rd*t;
      float h = terrainH(p.xz);
      float d = p.y - h;
      if(d < .01*t){ tNear = t; break; }
      t += max(.5, d*.45);
      if(t > 700. || p.y > 120.) break;
    }
    if(tNear < 1e8) col = terrainShade(ro + rd*tNear, rd, tNear);
  }

  float wCv = max(max(wCity(uDist), wCity(uDist + 120.)), wCity(uDist + 300.));
  if(wCv > .01){
    for(int L=1; L>=0; L--){
      float X = L==0 ? 18. : 34.;
      for(int k=0;k<2;k++){
        float side = k==0 ? -1. : 1.;
        float tf; vec4 f = facade(roR, rdR, X, side, float(L)*.5 + float(k)*.25, tf);
        if(f.a > 0. && tf < tNear){ col = f.rgb; tNear = tf; }
      }
    }
  }

  if(rd.y < 0.){
    float tg = -ro.y/rd.y;
    if(tg < tNear){ col = groundShade(ro, rd, tg, roR, rdR); tNear = tg; }
  }

  float tt = tunnelHit(roR, rdR);
  if(tt < tNear){
    vec3 pR = roR + rdR*tt;
    if(wTun(-pR.z) > .5 && pR.y > 0.){ col = tunnelShade(pR, tt); tNear = tt; }
  }

  float pz0 = floor(-roR.z/16.);
  for(int i=0;i<9;i++){
    for(int k=0;k<2;k++){
      float side = k==0 ? -1. : 1.;
      float cz = pz0 + float(i);
      float zz = -(cz*16. + (side > 0. ? 8. : 0.));
      float s = -zz;
      float dens = wCoast(s)*(side > 0. ? 1. : .0) + wCity(s)*.6 + wMir(s)*.45 + wDes(s)*.12;
      float seed = hash11(cz*3.1 + side);
      if(seed > dens || wTun(s) > .5) continue;
      vec3 base = vec3(side*(7.5 + seed*2.), 0., zz);
      float tp = (zz - roR.z)/rdR.z;
      if(tp <= 0. || tp > tNear) continue;
      vec3 p = roR + rdR*tp;
      vec2 q = vec2((p.x - base.x)*side, p.y);
      if(abs(q.x) > 7. || q.y > 13.) continue;
      float d = palmSDF(q, seed);
      float aa = fwidth(d)*1.2 + .02;
      float a = smoothstep(aa, -aa, d);
      if(a > .01){
        vec3 pc = vec3(.02,.0,.04);
        float rim = smoothstep(.1, .0, abs(d + .03))*smoothstep(5., 11., q.y);
        pc += vec3(1.,.3,.6)*rim*.7;
        float fog = 1. - exp(-tp*.01*uAtmos);
        pc = mix(pc, vec3(.3,.05,.22), fog*.5);
        col = mix(col, pc, a);
        if(a > .5) tNear = tp;
      }
    }
  }

  if(max(wMir(uDist), wMir(uDist + 200.)) > .01){
    float c0 = floor(uDist/90.);
    for(int i=0;i<4;i++){
      float ci = c0 + float(i);
      float s = ci*90. + 45.;
      if(wMir(s) < .5) continue;
      float side = hash11(ci*7.3) > .5 ? 1. : -1.;
      vec3 cpos = vec3(side*(16. + hash11(ci)*14.), 6. + sin(uTime*.5 + ci)*.5, -s);
      vec3 rdn = normalize(rdR); float sc = length(rdR);
      vec3 oc = roR - cpos;
      float b = dot(oc, rdn), cc = dot(oc, oc) - 30.;
      float hd = b*b - cc;
      if(hd <= 0.) continue;
      float t = max(-b - sqrt(hd), 0.);
      for(int j=0;j<64;j++){
        vec3 p = roR + rdn*t - cpos;
        float d = sculpt(p, ci);
        if(d < .002*t){
          vec2 e = vec2(.003, 0.);
          vec3 n = normalize(vec3(sculpt(p+e.xyy,ci)-sculpt(p-e.xyy,ci), sculpt(p+e.yxy,ci)-sculpt(p-e.yxy,ci), sculpt(p+e.yyx,ci)-sculpt(p-e.yyx,ci)));
          vec3 rf = reflect(rdn, n);
          float fres = .6 + .4*pow(1. - max(dot(-rdn, n), 0.), 3.);
          vec3 c = envRefl(rf)*fres;
          c *= .9 + .2*cos(TAU*(dot(n, rdn)*1.5 + vec3(0., .33, .67)));
          if(t/sc < tNear){ col = c; tNear = t/sc; }
          break;
        }
        t += d;
        if(t > -b + 6.) break;
      }
    }
  }

  col *= 1. - .05*sin(fc.y*3.14159*.5)*uMotion;
  col += (hash12(fc*.5 + floor(uTime*24.)) - .5)*.02*uMotion;
  col = mix(col, col*vec3(1.05,.95,1.08), .5);
  col += band*.05*uMotion*vec3(.6,.6,1.);
  col *= .9 + .1*uIntensity + uSurge*.15;
  outColor = vec4(max(col, 0.), 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uSpinN: { value: 0 }, uNeon: { value: 0 } });
  let spin = 0, neon = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    spin += ctx.delta * (0.25 + a.mid * 0.3 + ctx.journey.surge * 0.6);
    neon += (ctx.journey.surge * 1.2 + ctx.journey.energy * 0.5 - neon) * Math.min(1, ctx.realDelta * 2);
    u.uSpinN.value = spin;
    u.uNeon.value = neon * ctx.intensity;
  };
  return w;
};
