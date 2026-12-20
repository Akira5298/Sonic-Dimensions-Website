import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 08 — ASCENSION (Experimental Bass / Oriental)
// A mystical journey through sacred places, rendered as a raymarched SDF world with layered
// mist (height fog + noise), soft sun shadows and an ink-wash grade:
//   0 thousand gates · 1 sea of mist · 2 temple terraces · 3 bamboo forest · 4 ink mountains · 5 celestial gate
// Vermilion torii span the path and are passed through, pagodas and stone lanterns line the
// terraces, bamboo towers in green light, karst peaks rise like brush strokes, and a colossal
// golden gate stands among the clouds.

const FRAG = /* glsl */ `
uniform float uLantern;

float px(float s){ return 3.*sin(s*.013) + 1.5*sin(s*.034 + 1.); }
vec3 camPath(float s){
  float alt = EP(s, 1.9, 9., 2.2, 1.8, 6., 7.);
  return vec3(px(s), alt + .15*sin(s*.05), -s);
}
${CINECAM}

int gMat; float gId;
vec3 SUN; vec3 SUNC;
float DUSK; // thousand gates: the light slowly turns from day to lantern-lit dusk and back

vec3 sky(vec3 rd){
  float s = uDist;
  float y = max(rd.y, 0.);
  vec3 hor = EP3(s, vec3(.95,.88,.78), vec3(.9,.86,.82), vec3(1.,.82,.62), vec3(.75,.85,.7), vec3(.88,.88,.86), vec3(1.2,.6,.32));
  vec3 zen = EP3(s, vec3(.35,.45,.6), vec3(.32,.42,.62), vec3(.3,.4,.62), vec3(.4,.55,.5), vec3(.45,.5,.58), vec3(.18,.16,.4));
  hor = mix(hor, vec3(1.15,.55,.35), DUSK); zen = mix(zen, vec3(.12,.1,.3), DUSK);
  vec3 c = mix(hor, zen, pow(y, .4));
  float sd = max(dot(rd, SUN), 0.);
  c += SUNC*(pow(sd, 8.)*.35 + smoothstep(.9992, .9995, sd)*6.);
  return c;
}

float sdCyl(vec3 p, float r, float h){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }

float torii(vec3 p, float sc){
  p /= sc;
  vec3 q = p; q.x = abs(q.x);
  float pil = sdCyl(q - vec3(1.6, 1.9, 0.), .16 - .02*q.y/3.8, 1.9);
  float nuki = sdBox(p - vec3(0., 3.05, 0.), vec3(2.15, .1, .08));
  // kasagi: a top beam whose ends curve upward
  vec3 k = p - vec3(0., 3.75, 0.);
  k.y -= .06*k.x*k.x;
  float kas = sdBox(k, vec3(2.7, .14, .2)) - .02;
  float shim = sdBox(p - vec3(0., 3.5, 0.), vec3(2.3, .09, .14));
  float gak = sdBox(p - vec3(0., 3.27, 0.), vec3(.16, .25, .05));
  return min(min(pil, nuki), min(min(kas, shim), gak))*sc;
}

float pagoda(vec3 p, float tiers){
  float d = 1e9;
  for(int i=0;i<5;i++){
    float fi = float(i);
    if(fi >= tiers) break;
    float w = 2.6 - fi*.35;
    vec3 q = p - vec3(0., 1. + fi*1.7, 0.);
    float body = sdBox(q, vec3(w*.62, .8, w*.62));
    vec3 r = q - vec3(0., .85, 0.);
    float roofW = w + .6;
    float roof = max(sdBox(r, vec3(roofW, .12, roofW)), -sdBox(r - vec3(0., -.3, 0.), vec3(roofW - .3, .3, roofW - .3)));
    r.y -= .08*(r.x*r.x + r.z*r.z)/(roofW*roofW)*1.5;
    roof = min(roof, sdBox(r, vec3(roofW, .1, roofW)) - .02);
    d = min(d, min(body, roof));
  }
  d = min(d, sdCyl(p - vec3(0., 1. + tiers*1.7 + .5, 0.), .05, .9));
  return d;
}

float lantern(vec3 p){
  float d = sdCyl(p - vec3(0., .45, 0.), .12, .45);
  d = min(d, sdBox(p - vec3(0., 1.05, 0.), vec3(.25, .18, .25)));
  d = min(d, sdBox(p - vec3(0., 1.3, 0.), vec3(.38, .05, .38)) - .03);
  return d;
}

float ground(vec2 xz){
  float s = -xz.y;
  float dx = abs(xz.x - px(s));
  float hill = EP(s, 1., 0., .4, .6, 0., 0.);
  float h = hill*smoothstep(4., 30., dx)*(10. + 8.*vnoise(xz*.03));
  h += EP(s, 0., -30., 0., 0., -2., -30.);
  return h;
}

float karst(vec3 p){
  vec2 c = p.xz/38.;
  vec2 id = floor(c + .5);
  vec2 f = (c - id)*38.;
  vec2 o = (hash22(id) - .5)*20.;
  float r = 5. + 6.*hash12(id + 3.);
  float H = 25. + 45.*hash12(id*1.3);
  float dx = abs(id.x*38. + o.x - px(-p.z));
  if(dx < 16.) return 1e9;
  vec3 q = vec3(f.x - o.x, p.y + 8., f.y - o.y);
  float hn = clamp(q.y/H, 0., 1.);
  float taper = r*(1. - .25*hn)*sqrt(max(1. - pow(hn, 6.), 0.)) + 1.2*vnoise(vec2(q.y*.15, id.x + id.y*7.));
  float d = max(length(q.xz) - taper, max(-q.y, q.y - H));
  return d*.8;
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  gMat = 0;
  float d = (p.y - ground(p.xz))*.7;
  float dd;

  // torii avenue (0) — gates every 5 m, a few sizes
  vec2 r0 = envRange(0);
  if(sdRange(s, r0) < 10.){
    float id = floor(s/5.);
    vec3 q = vec3(dx, p.y, -(s - (id + .5)*5.));
    dd = max(torii(q, 1.), sdRange((id + .5)*5., r0));
    if(dd < d){ d = dd; gMat = 1; gId = id; }
    // stone steps
    vec3 sq = vec3(dx, p.y, s); sq.z = mod(sq.z, 1.2) - .6;
    dd = max(sdBox(sq - vec3(0., .05, 0.), vec3(1.3, .08, .45)), sdRange(s, r0));
    if(dd < d){ d = dd; gMat = 3; }
    // stone lanterns between the gates
    float lid = floor(s/10. + .5);
    vec3 lq = vec3(abs(dx) - 3.4, p.y - ground(p.xz), s - lid*10.);
    dd = max(lantern(lq), sdRange(s, r0));
    if(dd < d){ d = dd; gMat = 5; }
  }
  // floating gates over the mist (1) and the celestial gate (5)
  vec2 r1 = envRange(1);
  if(sdRange(s, r1) < 30.){
    float id = floor(s/45.);
    float zs = (id + .5)*45.;
    float side = hash11(id) > .5 ? 1. : -1.;
    vec3 q = vec3(dx - side*(6. + 6.*hash11(id*3.)), p.y - 4. - sin(uTime*.2 + id)*.4, -(s - zs));
    dd = max(torii(q, 1.6 + hash11(id*7.)), sdRange(zs, r1));
    if(dd < d){ d = dd; gMat = 1; gId = id; }
  }
  vec2 r5 = envRange(5);
  if(sdRange(s, r5) < 80.){
    float id = floor(s/160.);
    float zs = (id + .6)*160.;
    vec3 q = vec3(dx, p.y + 6., -(s - zs));
    dd = max(torii(q, 4.2), sdRange(zs, r5));
    if(dd < d){ d = dd; gMat = 2; }
  }
  // temple terraces (2): pagodas, lanterns, low walls
  vec2 r2 = envRange(2);
  if(sdRange(s, r2) < 20.){
    float id = floor(s/26.);
    float zs = (id + .5)*26.;
    float side = mod(id, 2.) < 1. ? 1. : -1.;
    vec3 q = vec3(dx - side*(11. + 3.*hash11(id)), p.y - ground(p.xz), -(s - zs));
    dd = max(pagoda(q, 3. + floor(hash11(id*5.)*3.)), sdRange(zs, r2));
    if(dd < d){ d = dd; gMat = 4; gId = id; }
    float lid = floor(s/6.);
    vec3 lq = vec3(abs(dx) - 2.6, p.y - ground(p.xz), -(s - (lid + .5)*6.));
    dd = max(lantern(lq), sdRange(s, r2));
    if(dd < d){ d = dd; gMat = 5; }
    vec3 wq = vec3(abs(dx) - 5.5, p.y, 0.);
    dd = max(sdBox(wq - vec3(0., .5, 0.), vec3(.3, .5, 1e3)), sdRange(s, r2));
    if(dd < d){ d = dd; gMat = 3; }
  }
  // bamboo (3)
  vec2 r3 = envRange(3);
  if(sdRange(s, r3) < 10.){
    vec2 c = vec2(dx, p.z)*.9;
    vec2 id = floor(c);
    vec2 f = fract(c) - .5 - (hash22(id) - .5)*.6;
    float keep = step(1.6, abs(id.x/.9));
    float lean = (hash12(id) - .5)*.08;
    f.x -= lean*p.y;
    dd = (length(f) - .07 - .03*hash12(id + 2.))/.9;
    dd = keep > .5 ? max(dd, sdRange(s, r3)) : 1e9;
    if(dd < d){ d = dd; gMat = 6; gId = hash12(id); }
  }
  // karst peaks (4)
  vec2 r4 = envRange(4);
  if(sdRange(s, r4) < 60.){
    dd = max(karst(p), sdRange(s, r4) - 20.);
    if(dd < d){ d = dd; gMat = 7; }
  }
  return d;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  SUN = normalize(EP3(s0, vec3(.5,.35,-1.), vec3(-.4,.25,-1.), vec3(.6,.3,-1.), vec3(-.3,.7,-.6), vec3(.3,.3,-1.), vec3(0.,.08,-1.)));
  DUSK = envW(0, s0)*mix(.6, 1., smoothstep(-.2, .8, sin(s0*.0011 - 1.2)));
  SUN = normalize(mix(SUN, vec3(.5, .06, -1.), DUSK));
  SUNC = EP3(s0, mix(vec3(1.,.88,.7), vec3(1.,.5,.25)*.8, DUSK), vec3(1.,.9,.8), vec3(1.,.75,.5), vec3(.9,1.,.75), vec3(1.,.95,.9), vec3(1.,.62,.3));

  vec3 ro;
  mat3 cam = cineCam(s0, 5., 1., ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.5)));
  vec3 col = sky(rd);

  float t = .05; bool hit = false;
  for(int i=0;i<150;i++){
    vec3 p = ro + rd*t;
    float d = map(p);
    if(d < .0007*t + .0005){ hit = true; break; }
    t += d;
    if(t > 260.) break;
  }
  float tEnd = hit ? t : 260.;
  if(hit){
    vec3 p = ro + rd*t;
    vec2 e = vec2(.003, 0.);
    vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
    map(p);
    int mat = gMat; float mid = gId;
    float s = -p.z;
    float dif = max(dot(n, SUN), 0.);
    float sh = 1., st = .05;
    for(int k=0;k<24;k++){ float h = map(p + n*.01 + SUN*st); sh = min(sh, 8.*h/st); st += clamp(h, .05, 1.); if(sh < .02 || st > 30.) break; }
    sh = clamp(sh, 0., 1.);
    gMat = mat; gId = mid;
    vec3 alb;
    if(gMat==0){
      float moss = vnoise(p.xz*.5);
      alb = mix(vec3(.25,.3,.18), vec3(.4,.38,.32), moss);
      alb = mix(alb, vec3(.55,.52,.46), EP(s, .3, 0., .7, 0., .2, 0.)*smoothstep(3., 1., abs(p.x - px(s))));
      alb = mix(alb, vec3(.3,.35,.22), envW(3, s)*.6);
    } else if(gMat==1) alb = vec3(.9,.1,.04)*(p.y - ground(p.xz) > 3.6 && envW(0, s) > .5 ? .2 : 1.);
    else if(gMat==2) alb = vec3(1.,.75,.3);
    else if(gMat==3) alb = vec3(.5,.48,.44)*(.85 + .3*vnoise(p.xz*3.));
    else if(gMat==4) alb = fract(p.y/1.7 - .6) > .55 ? vec3(.12,.1,.1) : vec3(.62,.2,.12);
    else if(gMat==5) alb = vec3(.55,.53,.5);
    else if(gMat==6) alb = mix(vec3(.35,.5,.18), vec3(.55,.6,.3), gId)*(.8 + .25*step(.9, fract(p.y*.6 + gId*3.)));
    else alb = mix(vec3(.25,.27,.26), vec3(.45,.5,.4), smoothstep(.6, .9, n.y));
    vec3 amb = sky(vec3(0., 1., 0.))*.45*(.6 + .4*n.y);
    vec3 c = alb*(amb + SUNC*dif*sh*1.3);
    if(gMat==2) c += vec3(1.,.7,.3)*(1.4 + uSurge*1.5 + uEnergy*.6);
    if(gMat==5){ // lantern light
      float win = step(abs(p.y - ground(p.xz) - 1.05), .12);
      c += vec3(1.,.6,.25)*win*(1.2 + uLantern*2.)*(1. + 2.5*DUSK);
    }
    // v25: the stone path holds a little water and mirrors the sky and gates
    if(gMat==0 && n.y > .9 && abs(p.x - px(s)) < 2.6){
      float fr = .04 + .5*pow(1. - max(dot(-rd, n), 0.), 5.);
      float wet = smoothstep(.35, .65, vnoise(p.xz*.35));
      c = mix(c, sky(reflect(rd, n))*.9, fr*wet);
    }
    col = c;
  }
  // layered mist: distance fog + height fog with drifting noise
  {
    float s = s0;
    float dens = EP(s, .006, .003, .005, .01, .004, .0015)*uAtmos;
    float fogH = EP(s, 2., 1.5, 1., 3., 4., 1.);
    vec3 fogC = sky(normalize(vec3(rd.x, .02, rd.z)));
    // v25: mist glows with the sun's colour toward the sun
    fogC = mix(fogC*vec3(.82,.85,1.), fogC*SUNC*1.25, pow(max(dot(rd, SUN), 0.), 3.));
    float fd = 1. - exp(-tEnd*dens);
    // height fog integrated along the ray (exponential in y)
    float a = EP(s0, .04, .02, .035, .045, .02, .012)*uAtmos, b = 1./fogH;
    float k = rd.y*b;
    float hf = abs(k) < 1e-4 ? a*exp(-ro.y*b)*tEnd : a*exp(-ro.y*b)*(1. - exp(-tEnd*k))/k;
    float drift = .7 + .6*fbm2((ro.xz + rd.xz*min(tEnd, 60.))*.03 + vec2(uTime*.02, 0.));
    float fog = clamp(1. - exp(-(hf*drift)) + fd, 0., 1.);
    col = mix(col, fogC*(.95 + .1*uMid), fog);
    // sea of mist below the camera in the floating environments
    float sea = EP(s, 0., 1., 0., 0., .6, 1.);
    if(sea > .01 && rd.y < 0.){
      float tm = (ro.y - (sea*1.))/-rd.y;
      if(tm < tEnd){
        vec3 pm = ro + rd*tm;
        float n = fbm2(pm.xz*.02 + vec2(uTime*.01, -uTime*.005));
        vec3 mc = mix(fogC*.9, vec3(1.,.97,.92)*mix(vec3(1.), SUNC, .5), smoothstep(.35, .7, n));
        col = mix(col, mc, sea*smoothstep(0., 1., 1. - exp(-(tEnd - tm)*.08)));
      }
    }
  }
  // god rays toward the sun
  col += SUNC*pow(max(dot(rd, SUN), 0.), 5.)*.12*uAtmos*(1. + uEnergy);
  // ink-wash grade: gentle desaturation, warm paper
  float l = luma(col);
  col = mix(col, vec3(l)*vec3(1.02,.99,.94), .02);
  // drifting blossom petals through the gates
  if(envW(0, s0) > .01){
    for(int i=0;i<3;i++){
      float fi = float(i);
      float sc = 7. + fi*6.;
      vec2 g = uv*sc + vec2(uTime*(.35 + .1*fi) + sin(uTime*.4 + fi)*.5, uTime*(.25 + .08*fi) + s0*.02*(fi + 1.));
      vec2 gi = floor(g);
      vec2 f = fract(g) - .5 - (hash22(gi + fi) - .5)*.6;
      f *= rot(uTime*(1. + hash12(gi)) + hash12(gi)*6.);
      float pe = step(.72, hash12(gi + fi*5.))*smoothstep(.06, .03, length(f*vec2(1., 2.2)));
      col = mix(col, vec3(1.,.72,.8)*(.7 + .5*(1. - DUSK)), pe*(.8 - fi*.15)*envW(0, s0));
    }
  }
  col *= .92 + .1*uIntensity + uSurge*.1;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uLantern: { value: 0 } });
  let lan = 0;
  w.onFrame = (ctx, u) => {
    lan += (ctx.audio.melody - lan) * Math.min(1, ctx.realDelta * 1.5);
    u.uLantern.value = lan;
  };
  return w;
};
