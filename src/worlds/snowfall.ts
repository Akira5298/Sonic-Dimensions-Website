import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD 18 — SNOWFALL (Chillstep / Nostalgic Bass)
// A slow winter night glide:
//   0 frozen lake · 1 pine forest · 2 old station · 3 moonlit ridge
// Aurora over cracked ice, snow falling between pines, warm lamps on an empty platform and
// a long ridge under a full moon.

const FRAG = /* glsl */ `
float px(float s){ return 7.*sin(s*.007) + 3.*sin(s*.019 + 1.5); }
float ridgeH(vec2 xz, float dx){
  float n = 0., a = 1., f = .012;
  vec2 p = xz;
  for(int i=0;i<5;i++){ n += a*(1. - abs(vnoise(p*f)*2. - 1.)); a *= .5; f *= 2.1; p = rot(.7)*p; }
  return n*22.*smoothstep(4., 60., abs(dx)) - 1.;
}
vec3 camPath(float s){ return vec3(px(s), E4(s, 2.2, 2.4, 2.1, 3.) + uLift*.4 + .05*sin(s*.4), -s); }
${KIT_PRE}

vec3 MOON;
void setup(){ SUN = normalize(vec3(.35, .32, -.88)); MOON = vec3(.78,.76,1.); }

float pine(vec3 q, float h){
  float d = max(length(q.xz) - .18, max(-q.y, q.y - h));
  for(int k=0;k<4;k++){
    float y0 = h*(.25 + .19*float(k));
    float r = (1.3 - .25*float(k))*h*.16;
    d = min(d, sdCone(q - vec3(0., y0, 0.), r, h*.33));
  }
  return d;
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  vec3 q = vec3(dx, p.y, p.z);
  gMat = 0; gId = vec3(0.);
  float w0 = envW(0, s), w3 = envW(3, s);
  float g = .25*vnoise(p.xz*.15)*(1. - w0) + w3*ridgeH(p.xz, dx) + (1. - w3)*(1. - w0)*smoothstep(8., 40., abs(dx))*5.*vnoise(p.xz*.03);
  g += w0*smoothstep(60., 120., abs(dx))*30.*vnoise(p.xz*.01);
  float d = (p.y - g)*.6;
  float dd;

  // 1 · pine forest (also a few around the lake shore and station)
  float r1 = sdRange(s, envRange(1));
  float r2 = sdRange(s, envRange(2));
  if(min(r1, r2) < 30.){
    vec2 id = floor(vec2(dx, p.z)/5. + .5);
    vec3 m = vec3(dx, p.y, p.z); m.xz -= id*5.;
    float h = hash12(id);
    float zs = -id.y*5.;
    bool on = (inEnv(1, zs) && abs(id.x) >= 1.) || (inEnv(2, zs) && id.x <= -2.);
    // leave a clearing around each cabin
    float cci = floor(zs/220.);
    float cside = hash11(cci*3.3) < .5 ? -1. : 1.;
    if(abs(zs - (cci + .5)*220.) < 12. && abs(id.x*5. - cside*12.) < 9.) on = false;
    if(on && h > .2){
      m.xz += (hash22(id) - .5)*2.5;
      float th = 6. + 8.*hash12(id*1.9);
      dd = pine(m - vec3(0., g - .2, 0.), th);
      if(dd < d){ d = dd; gMat = 1; gId = vec3(id, h); }
    }
  }

  // 2 · old station: platform, canopy, lamps, benches
  if(r2 < 30.){
    vec3 c = q - vec3(4.2, 0., 0.);
    float plat = sdBox(c - vec3(1.8, .5, 0.), vec3(2., .5, 1e4));
    vec3 k = c; float kid = cellZ(k, 10.);
    float post_ = sdBox(k - vec3(2.8, 2.7, 0.), vec3(.1, 2.2, .1));
    float roof = sdBox(vec3(c.x - 2.2, c.y - 5.05, 0.), vec3(2.6, .08, 1e4));
    roof = max(roof, -(c.y - 5.05 + (c.x - 2.2)*.12));
    float bench = sdBox(k - vec3(3.3, 1.35, 4.), vec3(.3, .05, 1.1));
    bench = min(bench, sdBox(k - vec3(3.55, 1.7, 4.), vec3(.05, .3, 1.1)));
    float lamp = sdBox(k - vec3(.6, 2.5, -2.), vec3(.06, 1.5, .06));
    float body = max(min(min(min(plat, post_), roof), min(bench, lamp)), r2);
    if(body < d){ d = body; gMat = 2; }
    vec3 lh = k - vec3(.6, 4.05, -2.);
    dd = max(sdSph(lh, .2), r2);
    if(dd < d){ d = dd; gMat = 3; }
    glow(dd, .025, vec3(1., .7, .4));
    // rails beside the platform
    float rail = max(sdBox(vec3(abs(c.x + 1.8) - .7, c.y - .08, 0.), vec3(.05, .08, 1e4)), r2);
    if(rail < d){ d = rail; gMat = 4; }
  }

  // 0 · frozen lake: frozen reeds and a few rocks at the shore
  float r0 = sdRange(s, envRange(0));
  if(r0 < 30.){
    vec2 id = floor(vec2(dx, p.z)/11. + .5);
    vec3 m = vec3(dx, p.y, p.z); m.xz -= id*11.;
    float h = hash12(id + 5.);
    if(abs(id.x) >= 1. && h > .6 && inEnv(0, -id.y*11.)){
      dd = length(m*vec3(1., 1.8, 1.)) - 1.4*h;
      dd = (dd + .2*vnoise(m.xz*2.))*.55;
      if(dd < d){ d = dd; gMat = 5; }
    }
  }
  // 1 · log cabins in clearings, windows glowing, smoke curling from the chimney
  if(r1 < 30.){
    float ci = floor(s/220.);
    float lz = s - (ci + .5)*220.;
    float side = hash11(ci*3.3) < .5 ? -1. : 1.;
    vec3 cq = vec3(dx - side*12., p.y - .2, lz);
    cq.xz *= rot(.3*side);
    float body = sdBox(cq - vec3(0., 1.4, 0.), vec3(2.6, 1.4, 3.4));
    vec3 rq = cq - vec3(0., 2.8, 0.); rq.x = abs(rq.x);
    float roof = sdBox(vec3(rq.x*.7071 + rq.y*.7071 - 1.6, -rq.x*.7071 + rq.y*.7071, rq.z), vec3(.15, 2.2, 3.7));
    roof = max(roof, -rq.y);
    float chim = sdBox(cq - vec3(1.2, 4.2, -1.5), vec3(.35, 1., .35));
    dd = max(min(min(body, roof), chim), r1);
    dd = min(dd, max(100. - abs(lz), 0.) + 1.);
    if(dd < d){ d = dd; gMat = 6; gId = vec3(cq.x, cq.y, cq.z); }
  }
  return d;
}

vec3 aurora(vec3 rd){
  vec3 c = vec3(0.);
  if(rd.y < .02) return c;
  for(int i=0;i<5;i++){
    float h = .25 + float(i)*.06;
    vec2 pp = rd.xz/rd.y*h + vec2(uTime*.01, uDist*.0008);
    float band = sin(pp.x*3. + 2.*vnoise(pp*2.) + uTime*.1)*.5 + .5;
    float a = smoothstep(.85, 1., band)*smoothstep(.0, .3, rd.y)*(1. - smoothstep(.5, .9, rd.y));
    c += mix(vec3(.15, 1., .55), vec3(.6, .35, 1.), float(i)/4.)*a*.25;
  }
  return c;
}
vec3 sky(vec3 rd, vec3 ro){
  float y = max(rd.y, 0.);
  vec3 c = mix(vec3(.12,.16,.3), vec3(.01,.02,.06), pow(y, .45));
  vec2 sp = vec2(atan(rd.x, -rd.z), rd.y)*200.;
  vec2 id = floor(sp);
  c += vec3(.9,.95,1.)*step(.988, hash12(id))*smoothstep(.15, 0., length(fract(sp) - .5))*smoothstep(0., .15, rd.y)*(.6 + .4*sin(uTime*3. + hash12(id)*30.));
  float clr = envW(1, uDist)*smoothstep(.2, .8, sin(uDist*.0013 + 2.5));
  c += aurora(rd)*1.5*(.6 + .8*uGlow)*(E4(uDist, 1.3, .6, .5, 1.) + clr*1.2);
  float m = dot(rd, SUN);
  c += vec3(1., .98, .92)*smoothstep(.99955, .9997, m)*4. + MOON*pow(max(m, 0.), 60.)*.25;
  return c;
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  float dif = max(dot(n, SUN), 0.);
  vec3 amb = vec3(.1,.17,.42)*(.5 + .5*n.y);
  vec3 alb = vec3(.9,.93,1.); vec3 em = vec3(0.);
  float w0 = envW(0, s);
  if(gMat==0){
    // snow; on the lake: dark ice with cracks that mirrors the aurora
    float sp = step(.995, hash12(floor(p.xz*40.)))*pow(max(dot(reflect(rd, n), SUN), 0.), 4.);
    alb = vec3(.85,.9,1.)*(.9 + .1*vnoise(p.xz*2.));
    em = vec3(1.)*sp*2.;
    if(w0 > .01){
      float cr = smoothstep(.04, .0, abs(vnoise(p.xz*.4) - .5))*.6 + smoothstep(.02, .0, abs(vnoise(p.xz*1.3 + 7.) - .5))*.4;
      vec3 r = reflect(rd, vec3(0., 1., 0.));
      vec3 ice = sky(r, p)*.8 + vec3(.05,.12,.18) + vec3(.6,.8,1.)*cr*.4;
      vec3 snow = alb*(amb + MOON*dif*sh*.8) + em;
      return mix(snow, ice, w0*smoothstep(.1, .6, vnoise(p.xz*.05) + .4));
    }
  } else if(gMat==1){
    alb = mix(vec3(.05,.12,.08), vec3(.9,.93,1.), smoothstep(.2, .7, n.y + .3*vnoise(p.xz*4. + p.y*3.)));
  } else if(gMat==2){ alb = vec3(.25,.22,.2); if(n.y > .7) alb = vec3(.85,.88,.95); }
  else if(gMat==3){ alb = vec3(0.); em = vec3(3., 2., 1.1); }
  else if(gMat==4) alb = vec3(.3);
  else if(gMat==6){
    // cabin: dark logs, snow on the roof, warm windows
    vec3 cq = gId;
    alb = vec3(.22,.14,.09)*(.8 + .2*step(.5, fract(cq.y*2.5)));
    if(n.y > .5 && cq.y > 2.6) alb = vec3(.88,.9,.98);
    vec2 wp = abs(vec2(abs(cq.z) - 1.6, cq.y - 1.5));
    float win = step(wp.x, .55)*step(wp.y, .45)*step(2.55, abs(cq.x));
    vec2 wp2 = abs(vec2(cq.x, cq.y - 1.4));
    win = max(win, step(wp2.x, .6)*step(wp2.y, .5)*step(3.35, abs(cq.z)));
    em = vec3(1.5, .85, .4)*win*(.9 + .1*sin(uTime*3. + cq.z));
  }
  else if(gMat==5){ alb = mix(vec3(.2,.2,.22), vec3(.9,.93,1.), smoothstep(.3, .8, n.y)); }
  // warm lamp light on the platform
  vec3 lamp = vec3(1., .65, .35)*envW(2, s)*1.2*exp(-abs(fract((p.z)/10.) - .3)*3.)*smoothstep(10., 3., abs(p.x - px(s) - 5.));
  // warm light spilling from the cabin windows onto the snow
  float cz = (floor(s/220.) + .5)*220.;
  float cside = hash11(floor(s/220.)*3.3) < .5 ? -1. : 1.;
  vec3 cp = vec3(px(cz) + cside*12., 1.4, -cz);
  float cdist = length(p - cp);
  lamp += vec3(1., .6, .3)*envW(1, s)*6./(1. + cdist*cdist*.15)*smoothstep(1., 4., cdist);
  // v25: moonlit rims when looking toward the moon, and cold blue in the shadows
  float rim = pow(1. - max(dot(-rd, n), 0.), 3.)*pow(max(dot(rd, SUN), 0.), 2.);
  vec3 c = alb*(amb*ao*vec3(.85,.95,1.15) + MOON*dif*sh*.95 + lamp*ao) + em;
  c += MOON*rim*.5*ao;
  return c;
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  // v25: moon-lit haze; brighter and silvery toward the moon, deep blue-violet away from it
  float mt = max(dot(rd, SUN), 0.);
  vec3 fogC = mix(vec3(.05,.07,.17), vec3(.3,.38,.58), pow(mt, 4.)*.9 + .1);
  fogC += vec3(.35,.4,.55)*pow(mt, 30.)*.6;
  fogC = mix(fogC, vec3(.1,.06,.2), smoothstep(.0, -.5, dot(rd.xz, SUN.xz))*.5);
  float fog = 1. - exp(-t*E4(s, .006, .018, .015, .007)*uAtmos);
  if(!hit) fog *= .45 + .55*smoothstep(.25, .0, rd.y);
  col = mix(col, fogC, fog);
  col += gGlowC*.6;
  // falling snow in three depth layers
  float clear = envW(1, s)*smoothstep(.2, .8, sin(s*.0013 + 2.5));
  float amt = E4(s, .4, 1., .9, .5)*(.7 + .5*uBass)*uAtmos*(1.2 - clear);
  for(int i=0;i<3;i++){
    float sc = 6. + float(i)*7.;
    vec2 g = uv*sc + vec2(sin(uTime*.3 + float(i))*.5, uTime*(1.2 - float(i)*.25));
    vec2 id = floor(g); vec2 f = fract(g) - .5;
    vec2 o = (hash22(id + float(i)*17.) - .5)*.7;
    float r = .045 - .01*float(i);
    float flake = smoothstep(r, r*.3, length(f - o))*step(.55, hash12(id*1.3 + float(i)));
    col += vec3(.9,.95,1.)*flake*amt*(.9 - .2*float(i));
  }
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '180.' }, 2);
