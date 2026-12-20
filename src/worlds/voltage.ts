import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD 17 — VOLTAGE (Future House / Electro House)
// A fast, clean hover run:
//   0 glass megacity · 1 pulse grid · 2 neon rings · 3 skybridge
// White towers traced with cyan, a tile floor that lights on the kick, a tunnel of coloured
// rings, and an elevated track above a sea of city light.

const FRAG = /* glsl */ `
float px(float s){ return 5.*sin(s*.006) + 2.*sin(s*.017); }
// v11: the run now rides a glowing maglev skyway 24 m up, between and over the glass towers
vec3 camPath(float s){ return vec3(px(s), 25.6 + .25*sin(s*.05) + 1.5*sin(s*.004) + uLift*.6, -s); }
${KIT_PRE}

float NIGHT, DUSK;
void setup(){
  // the megacity runs through a slow day: bright noon, electric dusk, neon night, and back
  float cyc = sin(uDist*.0009 - .35);
  DUSK = max(smoothstep(-.6, .1, cyc)*(1. - smoothstep(.5, .9, cyc)) + smoothstep(.5, .9, cyc)*.3, .3);
  NIGHT = smoothstep(.25, .85, cyc);
  float el = mix(.55, .1, max(DUSK, NIGHT));
  SUN = normalize(vec3(.5, el, -.75));
}
vec3 C1 = vec3(0., .9, 1.), C2 = vec3(1., .18, .58), C3 = vec3(.49, .3, 1.);

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  vec3 q = vec3(dx, p.y, p.z);
  gMat = 0; gId = vec3(0.);
  float w3 = envW(3, s);
  float d = w3 > .5 ? 1e9 : p.y;
  float dd;
  // 3 · skybridge: an elevated track with pylons; the ground is far below
  if(w3 > .01){
    float deck = sdBox(vec3(dx, p.y + .2, 0.), vec3(2.2, .2, 1e4));
    vec3 pq = q; cellZ(pq, 30.);
    float pylon = sdBox(pq - vec3(0., -20., 0.), vec3(.8, 20., .8));
    float side = sdBox(vec3(abs(dx) - 2.2, p.y - .35, 0.), vec3(.05, .35, 1e4));
    dd = min(min(deck, pylon), side);
    if(dd < d){ d = dd; gMat = 7; }
    glow(sdBox(vec3(abs(dx) - 2.2, p.y - .72, 0.), vec3(.02, .02, 1e4)), .004, C1);
  }

  // 0 · glass megacity
  float r0 = sdRange(s, envRange(0));
  if(r0 < 60.){
    vec3 c = q; vec2 id = floor(vec2(c.x, c.z)/14. + .5);
    vec3 m = c; m.xz -= id*14.;
    float h = hash12(id);
    if(abs(id.x) >= 1. && inEnv(0, -id.y*14.)){
      float tall = 12. + 50.*h*h + 10.*abs(id.x);
      float wdt = 3. + 2.5*hash12(id*1.7);
      vec3 mm = m;
      float kind = hash12(id + 31.);
      if(kind > .7) mm.xz *= rot(mm.y*.025*(kind - .85)*8.);          // twisted
      float taper = kind < .25 ? 1. - .35*clamp(mm.y/tall, 0., 1.) : 1.;  // tapered
      dd = sdBox(mm - vec3(0., tall*.5, 0.), vec3(wdt*taper, tall*.5, wdt*taper))*.8;
      dd = min(dd, sdBox(m - vec3(0., tall + 4., 0.), vec3(wdt*.6*taper, 4., wdt*.6*taper)));
      if(dd < d){ d = dd; gMat = 1; gId = vec3(id, h); }
      float ant = sdBox(m - vec3(0., tall + 8. + 3.*h, 0.), vec3(.08, 3. + 3.*h, .08));
      if(ant < d){ d = ant; gMat = 2; }
      glow(length(m - vec3(0., tall + 11. + 6.*h, 0.)) - .15, .02*NIGHT*step(.5, fract(uTime*.7 + h*5.)), vec3(1., .15, .1));
    }
    // road edge rails far below
    dd = max(sdBox(vec3(abs(dx) - 4., p.y - .1, 0.), vec3(.1, .1, 1e4)), r0);
    if(dd < d){ d = dd; gMat = 2; }
    // the skyway: a slim deck on pylons, glowing edges
    float sy = 24. + 1.5*sin(s*.004);
    float deck = sdBox(vec3(dx, p.y - sy, 0.), vec3(2.2, .18, 1e4));
    vec3 pq = q; cellZ(pq, 40.);
    float pylon = sdBox(pq - vec3(0., sy*.5, 0.), vec3(.7, sy*.5, .7));
    float side = sdBox(vec3(abs(dx) - 2.2, p.y - sy - .35, 0.), vec3(.05, .35, 1e4));
    dd = max(min(min(deck, pylon), side), r0);
    if(dd < d){ d = dd; gMat = 7; }
    glow(max(sdBox(vec3(abs(dx) - 2.2, p.y - sy - .72, 0.), vec3(.02, .02, 1e4)), r0), .004, C1);
  }

  // 1 · pulse grid: floating cubes over the tiles
  float r1 = sdRange(s, envRange(1));
  if(r1 < 40.){
    vec3 c = q; vec2 id = floor(vec2(c.x, c.z)/7. + .5);
    vec3 m = c; m.xz -= id*7.;
    float h = hash12(id + 7.);
    if(abs(id.x) >= 1. && h > .55 && inEnv(1, -id.y*7.)){
      m.y -= 1.5 + 3.*hash12(id*2.) + sin(uTime + h*10.)*.4;
      m.xz *= rot(uTime*.4 + h*6.); m.xy *= rot(uTime*.3);
      dd = sdBox(m, vec3(.8)) - .05;
      if(dd < d){ d = dd; gMat = 3; gId = vec3(id, h); }
    }
  }

  // 2 · neon rings in a black tunnel
  float r2 = sdRange(s, envRange(2));
  if(r2 < 40.){
    vec3 c = vec3(dx, p.y - 2.5, p.z);
    float rid = cellZ(c, 8.);
    float rr = length(c.xy);
    float ring = max(max(length(vec2(rr - 6., c.z)) - .2, r2), 0.);
    ring = max(length(vec2(rr - 6., c.z)) - .2, r2);
    if(ring < d){ d = ring; gMat = 4; gId = vec3(rid, 0., 0.); }
    vec3 col = mod(rid, 3.) < 1. ? C1 : mod(rid, 3.) < 2. ? C2 : C3;
    glow(ring, .02*(.6 + uPulse*1.5), col);
    float tube = max(rr - 9., -9.);
    tube = max(max(9. - rr, -100.), r2);
    if(tube < d){ d = tube; gMat = 5; }
  }
  return d;
}

vec3 sky(vec3 rd, vec3 ro){
  float s = uDist;
  float y = rd.y;
  vec3 day = mix(vec3(.62,.76,.98), vec3(.1,.3,.8), smoothstep(-.02, .3, y));
  vec3 dusk = mix(vec3(1., .45, .6), vec3(.15,.1,.35), smoothstep(-.05, .45, y));
  vec3 duskS = mix(vec3(1., .5, .35), vec3(.35,.18,.55), smoothstep(-.05, .4, y));
  vec3 nightS = mix(vec3(.12,.06,.22), vec3(.01,.01,.05), smoothstep(-.05, .4, y));
  vec2 sg = floor(vec2(atan(rd.x, -rd.z), rd.y)*200.);
  nightS += vec3(.8,.9,1.)*step(.997, hash12(sg))*smoothstep(.05, .3, y);
  vec3 day0 = mix(mix(day, duskS, DUSK), nightS, NIGHT);
  day0 += mix(vec3(1.,.9,.7), vec3(1.,.5,.3), DUSK)*pow(max(dot(rd, SUN), 0.), 60.)*(1. - NIGHT)*1.5;
  vec3 c = E43(s, day0, dusk*.6, vec3(.0), dusk);
  if(envW(3, s) > .01 && y < 0.){
    // city light sea far below the skybridge
    vec2 g = rd.xz/(-y + .02)*.6 + vec2(0., uDist*.02);
    vec2 id = floor(g*3.);
    float lights = step(.7, hash12(id))*smoothstep(.4, .1, length(fract(g*3.) - .5));
    vec3 city = mix(C2, C1, hash12(id*1.3))*lights*1.5 + vec3(.3,.1,.35)*.4;
    c = mix(c, city, envW(3, s)*smoothstep(0., -.08, y));
  }
  return c;
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  float dx = p.x - px(s);
  float dif = max(dot(n, SUN), 0.);
  vec3 sunC = E43(s, mix(vec3(1.,.97,.92), vec3(1.,.6,.4), DUSK)*(1. - .85*NIGHT), vec3(.6,.5,.8), vec3(.3), vec3(1.,.6,.7));
  vec3 amb = E43(s, mix(mix(vec3(.4,.46,.58), vec3(.35,.25,.4), DUSK), vec3(.05,.05,.12), NIGHT), vec3(.12,.1,.2), vec3(.02), vec3(.3,.2,.4));
  vec3 alb = vec3(.8); vec3 em = vec3(0.); float gloss = .0;
  if(gMat==0){
    float w1 = envW(1, s);
    alb = vec3(.85); gloss = .3;
    float lane = smoothstep(.06, .0, abs(abs(dx) - 1.8))*step(.5, fract(p.z*.25));
    em = C1*lane*1.5*envW(0, s);
    alb = mix(alb, vec3(.5,.52,.56), envW(0, s));
    vec2 tid = floor(p.xz/2.);
    vec2 tf = abs(fract(p.xz/2.) - .5);
    float on = step(.6, hash12(tid + floor(uPhase)));
    vec3 tc = mix(C1, C2, hash12(tid*1.7));
    alb = mix(alb, vec3(.05), w1);
    em += w1*(tc*on*(.4 + 2.5*uPulse) + C3*.6*smoothstep(.46, .5, max(tf.x, tf.y)));
    gloss = mix(gloss, .8, w1);
  } else if(gMat==1){
    alb = vec3(.86,.88,.92);
    vec3 a = abs(n);
    vec2 f = a.y > .5 ? p.xz : a.x > .5 ? p.zy : p.xy;
    vec2 g = abs(fract(f*vec2(.5, .33)) - .5);
    float win = step(.08, min(g.x, g.y));
    alb = mix(vec3(.82,.84,.9), vec3(.06,.1,.2), win);
    gloss = .9*win;
    // neon bands cycle through the palette, brighter after dark; lit windows at night
    float band = smoothstep(.47, .49, abs(fract(p.y*.0625) - .5));
    float bk = mod(floor(p.y*.0625) + gId.x + gId.y, 3.);
    vec3 bc = bk < 1. ? C1 : bk < 2. ? C2 : C3;
    em = bc*band*(1.5 + 2.*NIGHT);
    vec2 wi = floor(f*vec2(.5, .33));
    float lit = step(.68, hash12(wi + gId.xy*13.))*win;
    em += mix(vec3(1.,.8,.55), vec3(.6,.9,1.), step(.7, hash12(wi + 4.)))*lit*(DUSK*.3 + NIGHT*1.1);
  } else if(gMat==2){ alb = vec3(.1); em = C1*2.; }
  else if(gMat==3){ alb = vec3(.95); em = mix(C1, C2, gId.z)*(.2 + 1.5*uPulse); gloss = .5; }
  else if(gMat==4){ alb = vec3(0.); float k = mod(gId.x, 3.); em = (k < 1. ? C1 : k < 2. ? C2 : C3)*(2. + 4.*uPulse); }
  else if(gMat==5){ alb = vec3(.02); gloss = .4; }
  else if(gMat==7){ alb = vec3(.9); gloss = .3; em = C1*smoothstep(.05, .0, abs(abs(dx) - 1.9))*1.5; }
  vec3 c = alb*(amb*ao + sunC*dif*sh) + em;
  if(gloss > 0.){
    vec3 r = reflect(rd, n);
    float fr = .04 + .96*pow(1. - max(dot(-rd, n), 0.), 5.);
    c += sky(r, p)*fr*gloss;
  }
  return c;
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  vec3 fogC = E43(s, mix(mix(vec3(.55,.68,.92), vec3(.9,.45,.5), DUSK), vec3(.06,.04,.12), NIGHT), vec3(.1,.06,.18), vec3(0.), vec3(.6,.35,.55));
  float fog = 1. - exp(-t*E4(s, .0022, .02, .01, .0025)*uAtmos);
  fogC *= mix(vec3(.9,.95,1.05), vec3(1.15,.95,.8), pow(max(dot(rd, SUN), 0.), 3.)*(1. - NIGHT)*envW(0, s));
  col = mix(col, fogC, fog);
  col += gGlowC*.6;
  // flying traffic lanes above the avenue
  if(envW(0, s) > .01){
    for(int k=0;k<4;k++){
      float fk = float(k);
      vec2 L = vec2(px(s) + (k < 2 ? -1. : 1.)*(5. + 2.5*mod(fk, 2.)), 18. + 6.*mod(fk, 2.) + 9.*float(k/2));
      vec2 rxy = rd.xy;
      float tl = dot(L - ro.xy, rxy)/max(dot(rxy, rxy), 1e-4);
      if(tl < 0. || (hit && tl > t)) continue;
      vec3 pp = ro + rd*tl;
      float dd = length(pp.xy - L);
      float dir = k < 2 ? 1. : -1.;
      float dash = smoothstep(.75, 1., fract((pp.z*dir + uTime*35.)*.03 + fk*.37));
      vec3 lc = k < 2 ? vec3(1., .25, .2) : vec3(1., .95, .85);
      col += lc*dash*2.*(.08/(dd*dd*1.5 + .08))*exp(-tl*.012)*(.5 + NIGHT + DUSK*.5)*envW(0, s);
    }
  }
  // speed lines
  float sp = smoothstep(.985, 1., fract(atan(uv.y, uv.x)*12.7 + hash11(floor(atan(uv.y, uv.x)*40.))*9. + uTime*0.))*smoothstep(.3, .9, length(uv));
  col += vec3(.8,.95,1.)*sp*.15*clamp(uSpeed/30., 0., 1.);
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '200.', LOOK: '6.' });
