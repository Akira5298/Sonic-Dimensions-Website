import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 13 — EUPHORIA (Progressive House / NCS)
// An expansive flight just above a volumetric sea of cloud (3D-noise raymarch with sun
// self-shadowing, powder effect and silver lining). Environments along the flight:
//   0 sunrise · 1 mountain range · 2 floating islands · 3 celestial portals · 4 cloud canyon · 5 aurora
// Ridged peaks pierce the clouds, islands drift with their own shadows, monumental rings of
// light span the path and are flown through, cloud walls tower in the canyon, and at the end
// the sky turns to night with aurora curtains and moonlit cloud tops.

const FRAG = /* glsl */ `
uniform float uLift;
uniform float uRings;

float px(float s){ return 9.*sin(s*.011) + 4.*sin(s*.027 + 1.); }
vec3 camPath(float s){
  float alt = EP(s, 3.2, 5.5, 6., 7., 2.4, 4.) + .6*sin(s*.02) + uLift*2.5;
  return vec3(px(s), alt, -s);
}
${CINECAM}

vec3 SUN; vec3 SUNC; float NIGHT;
float NM, GM; // mountain range: night with aurora, and golden evening light, coming and going along the flight

vec3 sky(vec3 rd){
  float y = rd.y;
  float s = uDist;
  vec3 hor = EP3(s, vec3(1.3,.72,.42), vec3(1.15,.85,.62), vec3(.9,.92,1.), vec3(1.25,.85,.5), vec3(1.,.8,.7), vec3(.05,.09,.16));
  vec3 mid = EP3(s, vec3(.5,.55,.9), vec3(.45,.6,.95), vec3(.38,.6,1.), vec3(.55,.55,.95), vec3(.5,.55,.85), vec3(.02,.04,.1));
  vec3 zen = EP3(s, vec3(.18,.3,.75), vec3(.15,.32,.8), vec3(.1,.3,.85), vec3(.25,.25,.7), vec3(.2,.28,.7), vec3(.005,.01,.035));
  hor = mix(mix(hor, vec3(1.35,.55,.3), GM), vec3(.05,.09,.16), NM);
  mid = mix(mix(mid, vec3(.6,.4,.7), GM), vec3(.02,.04,.1), NM);
  zen = mix(mix(zen, vec3(.15,.18,.5), GM), vec3(.005,.01,.035), NM);
  vec3 c = mix(hor, mid, smoothstep(-.02, .18, y));
  c = mix(c, zen, smoothstep(.15, .7, y));
  float sd = max(dot(rd, SUN), 0.);
  c += SUNC*(pow(sd, 6.)*.4 + pow(sd, 60.)*1.1)*(1. - NIGHT*.7);
  c += SUNC*smoothstep(mix(.9993, .99988, NIGHT), mix(.9996, .99993, NIGHT), sd)*(14.*(1. + uBuild*.4))*(1. - NIGHT*.6);
  if(NIGHT > .01 && y > 0.){
    // stars
    vec2 sp = vec2(atan(rd.x, -rd.z)*150., y*190.);
    vec2 id = floor(sp); float h = hash12(id);
    c += vec3(.9,.92,1.)*step(.985, h)*smoothstep(.45, .0, length(fract(sp) - .5))*NIGHT*smoothstep(.02, .3, y);
    // aurora curtains
    vec2 ap = rd.xz/(y + .08);
    float a = 0.;
    for(int k=0;k<3;k++){
      float fk = float(k);
      float band = sin(ap.x*.35 + fk*2.1 + uTime*.05 + 1.6*vnoise(vec2(ap.y*.3 + fk, uTime*.03)));
      float curtain = exp(-pow((ap.y*.25 + fk*.8 - 1.6 - band*.6), 2.)*3.);
      float rays = .6 + .4*vnoise(vec2(ap.x*3. + fk*9., uTime*.2));
      a += curtain*rays;
    }
    a *= smoothstep(.02, .25, y)*smoothstep(.95, .4, y);
    c += mix(vec3(.1,1.,.55), vec3(.6,.3,1.), smoothstep(.15, .6, y))*a*.35*NIGHT*(1. + uMelody*.5);
  }
  return c;
}

float terrain(vec2 p){
  float s = -p.y;
  float w = EP(s, .25, 1., .2, .15, .05, .3);
  float mask = smoothstep(.4, .8, vnoise(p*.012 + 3.7));
  float h = 0., a = 1., f = .035;
  for(int i=0;i<5;i++){
    float n = tnoise(p*f);
    n = 1. - abs(n*2. - 1.);
    h += n*n*a; a *= .45; f *= 2.2;
  }
  float valley = smoothstep(10., 40., abs(p.x - px(s)));
  return -8. + w*mask*valley*h*16.;
}

float island(vec3 p){
  float s = -p.z;
  if(envW(2, s) < .5) return 1e9;
  vec3 q = p; vec2 id = floor(q.xz/26. + .5); q.xz -= id*26.;
  float h = hash12(id);
  if(h < .35 || abs(id.x*26. - px(s)) < 8.) return 1e9;
  q.xz += (hash22(id) - .5)*10.;
  q.y -= 4. + h*6. + sin(uTime*.2 + h*9.)*.4;
  float r = 2. + h*2.5;
  float top = max(length(q.xz) - r, abs(q.y) - .35);
  float cone = max(length(q.xz) - r*(1. + q.y*.35), -q.y - r*1.8);
  cone = max(cone, q.y);
  float d = min(top, cone*.7);
  d += (n3(p*.08) - .5)*.8;
  return d;
}

// celestial portal rings spaced along the path (flown through)
float portalS(float s){ return floor(s/180.)*180. + 120.; }
float portal(vec3 p, out float sR){
  sR = portalS(-p.z + 60.);
  if(envW(3, sR) < .5) return 1e9;
  vec3 c = camPath(sR) + vec3(0., 1.5, 0.);
  vec3 q = p - c;
  float R = 9. + uSurge*1.5;
  return sdTorus(q.xzy, vec2(R, .32));
}

float cloudTop(vec3 p){
  float dx = abs(p.x - px(-p.z));
  return .8 + envW(4, -p.z)*smoothstep(10., 34., dx)*24.;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  float cyc = sin(s0*.001 - 1.5);
  NM = envW(1, s0)*smoothstep(.45, .95, cyc);
  GM = envW(1, s0)*smoothstep(-.3, .35, cyc)*(1. - NM);
  NIGHT = envW(5, s0) + NM;
  SUN = normalize(EP3(s0, vec3(.2,.08,-1.), vec3(-.3,.2,-1.), vec3(.4,.45,-1.), vec3(0.,.12,-1.), vec3(.3,.25,-1.), vec3(-.4,.18,-1.)));
  SUNC = EP3(s0, vec3(1.,.72,.42), vec3(1.,.82,.6), vec3(1.,.95,.88), vec3(1.,.78,.45), vec3(1.,.88,.75), vec3(.35,.45,.7));
  SUN = normalize(mix(SUN, vec3(-.25, .05, -1.), GM));
  SUNC = mix(mix(SUNC, vec3(1.,.5,.28), GM), vec3(.35,.45,.7), NM);

  vec3 ro;
  mat3 cam = cineCam(s0, 6., 1.2, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.5)));

  vec3 col = sky(rd);
  float tHit = 1e9;

  // solid geometry: peaks / islands / portals
  {
    float t = .5; bool hit = false; int mat = 0; float sR = 0.;
    for(int i=0;i<100;i++){
      vec3 p = ro + rd*t;
      float d = (p.y - terrain(p.xz))*.45; mat = 0;
      float di = island(p); if(di < d){ d = di; mat = 1; }
      float sr; float dp = portal(p, sr); if(dp < d){ d = dp; mat = 2; sR = sr; }
      if(d < .004*t){ hit = true; break; }
      t += max(d, .02);
      if(t > 220.) break;
    }
    if(hit){
      vec3 p = ro + rd*t;
      vec2 e = vec2(.05, 0.);
      vec3 n; float tmp;
      if(mat==0) n = normalize(vec3(terrain(p.xz - e.xy) - terrain(p.xz + e.xy), 2.*e.x, terrain(p.xz - e.yx) - terrain(p.xz + e.yx)));
      else if(mat==1) n = normalize(vec3(island(p+e.xyy)-island(p-e.xyy), island(p+e.yxy)-island(p-e.yxy), island(p+e.yyx)-island(p-e.yyx)));
      else n = normalize(vec3(portal(p+e.xyy,tmp)-portal(p-e.xyy,tmp), portal(p+e.yxy,tmp)-portal(p-e.yxy,tmp), portal(p+e.yyx,tmp)-portal(p-e.yyx,tmp)));
      float dif = max(dot(n, SUN), 0.);
      vec3 amb = mix(vec3(.3,.35,.55), vec3(.05,.08,.15), NIGHT);
      vec3 c;
      if(mat==0){
        float snow = smoothstep(.55, .8, n.y)*smoothstep(-1., 2., p.y);
        c = mix(vec3(.32,.3,.36), vec3(1.,.97,.95), snow);
        c = c*(amb*.6 + SUNC*dif*1.6);
      } else if(mat==1){
        float grass = smoothstep(.6, .9, n.y);
        c = mix(vec3(.38,.32,.3), vec3(.45,.75,.38), grass)*(amb*.6 + SUNC*dif*1.5);
        // waterfalls of mist off the island rims
      } else {
        c = vec3(1.,.8,.45)*(2.6 + uSurge*3. + uEnergy*1.5) + vec3(.8,.7,1.)*dif;
      }
      float fog = 1. - exp(-t*.006*uAtmos);
      if(mat==2){
        fog *= .4;
        // engraved bands of light along the ring
        float a = atan(p.y - ro.y, p.x - ro.x);
        c *= .8 + .6*smoothstep(.3, .9, sin(a*24. + uTime*.5));
      }
      c = mix(c, sky(vec3(rd.x, .02, rd.z))*.95, fog);
      col = c; tHit = t;
    }
  }

  // portal membranes: luminous discs with drifting light, and energy rings expanding from them
  {
    float sR = portalS(s0 + 4.);
    for(int k=0;k<2;k++){
      float sk = sR + float(k)*180.;
      if(envW(3, sk) < .5) continue;
      vec3 c = camPath(sk) + vec3(0., 1.5, 0.);
      float tp = (c.z - ro.z)/rd.z;
      if(tp > 0. && tp < tHit){
        vec3 pp = ro + rd*tp;
        vec2 q = pp.xy - c.xy;
        float R = 9. + uSurge*1.5;
        float r = length(q)/R;
        if(r < 1.){
          float a = atan(q.y, q.x);
          float swirl = fbm2(vec2(a*2. + uTime*.1, r*3. - uTime*.3));
          vec3 m = mix(vec3(.75,.65,1.), vec3(1.,.9,.6), swirl)*(.25 + .5*uEnergy + uSurge);
          m += vec3(1.)*pow(1. - r, 6.)*(.3 + uSurge*2.);
          float near = smoothstep(0., 30., tp); // fade as we pass through
          col = mix(col, col*.7 + m, smoothstep(1., .9, r)*.6*near);
        }
        for(int j=0;j<3;j++){
          float ph = fract(uRings - float(j)*.33);
          float rr = length(q)/R;
          col += vec3(1.,.85,.55)*exp(-pow((rr - 1. - ph*2.)*12., 2.))*(1. - ph)*.5*smoothstep(0., 40., tp);
        }
      }
    }
  }

  // volumetric cloud sea
  {
    float y0 = -4., y1 = .8 + 25.*max(envW(4, s0), envW(4, s0 + 120.));
    float tA = (y1 - ro.y)/rd.y, tB = (y0 - ro.y)/rd.y;
    float tin = max(min(tA, tB), 0.), tout = min(max(tA, tB), min(tHit, 240.));
    if(ro.y < y1 && ro.y > y0){ tin = 0.; tout = min(rd.y > 0. ? tA : tB, min(tHit, 240.)); }
    if(tout > tin){
      int STEPS = uQuality==0 ? 22 : uQuality==1 ? 30 : uQuality==2 ? 42 : 60;
      float dt = (tout - tin)/float(STEPS);
      float trans = 1.; vec3 acc = vec3(0.);
      float jitter = hash12(gl_FragCoord.xy + fract(uTime)*10.);
      vec3 drift = vec3(uTime*.002, 0., uTime*.004);
      vec3 sunL = mix(SUNC*2.4, vec3(.5,.65,1.)*.9, NIGHT);
      vec3 ambL = mix(vec3(.3,.36,.6), vec3(.03,.06,.12), NIGHT);
      for(int i=0;i<60;i++){
        if(i >= STEPS || trans < .02) break;
        float t = tin + (float(i) + jitter)*dt;
        vec3 p = ro + rd*t;
        float top = cloudTop(p);
        if(p.y > top) continue;
        vec3 q = p*.012 + drift;
        float base = n3(q);
        float wor = w3(q*2.5);
        float h = (p.y - y0)/(top - y0);
        float shape = smoothstep(0., .25, h)*smoothstep(1., .55, h);
        float den = clamp((base*.65 + wor*.45 - .48 + .1*envW(4, -p.z))*3., 0., 1.)*shape*(.8 + .4*uAtmos);
        if(den > .01){
          vec3 ls = (p + SUN*3.)*.012 + drift;
          float denL = clamp((n3(ls)*.65 + w3(ls*2.5)*.45 - .48)*3., 0., 1.);
          float shadow = exp(-denL*2.2);
          float powder = 1. - exp(-den*4.);
          vec3 lc = sunL*shadow*powder + ambL*(.15 + h*.55);
          float a = den*dt*.35;
          acc += trans*lc*a;
          trans *= exp(-a*1.2);
        }
      }
      float fogc = 1. - exp(-tin*.006);
      acc = mix(acc, sky(vec3(rd.x, .01, rd.z))*(1. - trans), fogc);
      col = col*trans + acc;
    }
  }
  float sd = max(dot(rd, SUN), 0.);
  col += SUNC*pow(sd, 3.)*.08*(1. + uEnergy)*(1. - NIGHT);
  col *= .9 + .12*uIntensity + uSurge*.12;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uLift: { value: 0 }, uRings: { value: 0 } });
  let lift = 0, rings = 0;
  w.onFrame = (ctx, u) => {
    const j = ctx.journey;
    // build-ups lift the flight above the clouds; breakdowns sink into them
    const lt = j.energy * 1.2 + j.surge * 0.8 - j.calm * 0.6;
    lift += (lt - lift) * Math.min(1, ctx.realDelta * 0.4);
    rings += ctx.delta * (0.25 + j.energy * 0.3 + j.surge * 0.5);
    u.uLift.value = lift * ctx.cameraMove;
    u.uRings.value = rings;
  };
  return w;
};
