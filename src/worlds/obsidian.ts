import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD 16 — OBSIDIAN (Mid Tempo / Dark Electro)
// A slow, heavy walk through brutalist darkness lit in red:
//   0 monolith field · 1 red corridor · 2 data cathedral · 3 server abyss
// Wet black ground mirrors the red light; monolith slits and corridor strips breathe with the
// bass; the cathedral flares on drops; the abyss blinks with endless server racks.

const FRAG = /* glsl */ `
float px(float s){ return 2.5*sin(s*.013) + 1.5*sin(s*.031 + 1.); }
vec3 camPath(float s){ return vec3(px(s), 1.75 + .03*sin(s*2.2) + uLift*.3 + 1.2*envW(2, s), -s); }
${KIT_PRE}

vec3 RED; float COOL;
void setup(){
  SUN = normalize(vec3(.2, .6, -.8));
  // the field's light drifts between blood red and, now and then, a cold blue-white phase
  COOL = smoothstep(.55, .95, sin(uDist*.0011 - 2.));
  RED = mix(vec3(1., .1, .12), vec3(.45, .65, 1.), COOL);
}

float pointedArch(vec2 p, float w, float hb){
  if(p.y > hb) return max(length(p - vec2(-w, hb)) - 2.*w, length(p - vec2(w, hb)) - 2.*w);
  return sdBox2(p - vec2(0., hb*.5), vec2(w, hb*.5));
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  vec3 q = vec3(dx, p.y, p.z);
  gMat = 0; gId = vec3(0.);
  float w3 = envW(3, s);
  float d = p.y;
  // 3 · abyss: the ground falls away, leaving a narrow bridge
  if(w3 > .01){
    float bridge = sdBox(vec3(dx, p.y + .25, 0.), vec3(1.3, .25, 1e4));
    float rail = sdBox(vec3(abs(dx) - 1.25, p.y - .55, 0.), vec3(.04, .04, 1e4));
    vec3 pq = q; cellZ(pq, 2.5);
    rail = min(rail, sdBox(vec3(abs(dx) - 1.25, p.y - .28, pq.z), vec3(.04, .3, .04)));
    float b = min(bridge, rail);
    d = mix(d, b, step(.5, w3));
    if(w3 >= .5) glow(sdBox(vec3(abs(dx) - 1.25, p.y - .6, 0.), vec3(.01, .01, 1e4)), .004*(.5 + uPulse), vec3(1., .1, .12));
    if(w3 >= .5) gMat = 8;
  }
  float dd;

  // 0 · monolith field
  float r0 = sdRange(s, envRange(0));
  if(r0 < 40.){
    vec3 c = q; vec2 id = floor(vec2(c.x, c.z)/9. + .5);
    vec3 m = c; m.xz -= id*9.;
    float h = hash12(id);
    if(abs(id.x) > .5 && inEnv(0, -id.y*9.) && h > .25){
      m.xz += (hash22(id) - .5)*3.;
      m.xz *= rot(h*1.7);
      float tall = 5. + 9.*hash12(id*3.1);
      dd = sdBox(m - vec3(0., tall*.5, 0.), vec3(.9, tall*.5, .35));
      if(dd < d){ d = dd; gMat = 1; gId = vec3(id, h); }
      float slit = sdBox(m - vec3(0., tall*.55, -.36), vec3(.05, tall*.35, .02));
      glow(slit, .01*(.5 + uPulse*1.5), RED);
      // some monoliths wear a slowly turning ring
      float kind = hash12(id + 5.);
      if(kind > .55 && kind < .8){
        vec3 rq = m - vec3(0., tall*.6, 0.);
        rq.xy *= rot(.3*sin(uTime*.2 + h*6.)); rq.xz *= rot(uTime*.25 + h*4.);
        float ring = sdTorus(rq, vec2(1.8, .06));
        if(ring < d){ d = ring; gMat = 3; }
        glow(ring, .006*(.5 + uPulse), RED);
      }
    }
    // a colossal monolith every 160 m with a beam of light rising into the sky
    float ci = floor(s/160.); float lz = s - (ci + .5)*160.;
    float hc = hash11(ci*7.3);
    vec3 cq = vec3(dx - (hc < .5 ? -1. : 1.)*(26. + 10.*hc), p.y, lz);
    dd = sdBox(cq - vec3(0., 22., 0.), vec3(3.5, 22., 1.4));
    dd = max(dd, r0);
    dd = min(dd, max(80. - abs(lz), 0.) + 1.);
    if(dd < d){ d = dd; gMat = 1; gId = vec3(ci, 0., hc); }
    glow(max(length(cq.xz) - .15, max(r0, 44. - p.y)), .03*(.6 + uPulse), RED);
    glow(max(sdBox(cq - vec3(0., 22., -1.42), vec3(.12, 18., .02)), r0), .02*(.6 + uPulse), RED);
  }

  // 1 · red corridor: concrete walls, coffered ceiling, light strips
  float r1 = sdRange(s, envRange(1));
  if(r1 < 30.){
    vec3 c = q; c.x = abs(c.x);
    float wall = sdBox(vec3(c.x - 5., c.y - 4., 0.), vec3(1., 4., 1e4));
    float ceil_ = sdBox(vec3(c.x, c.y - 8., 0.), vec3(6., .6, 1e4));
    vec3 k = c; float kid = cellZ(k, 6.);
    float coffer = sdBox(k - vec3(0., 7.5, 0.), vec3(3.2, .6, 2.3));
    float pil = sdBox(k - vec3(3.75, 3.6, 0.), vec3(.4, 3.6, .7));
    float body = max(min(min(wall, max(ceil_, -coffer)), pil), r1);
    if(body < d){ d = body; gMat = 2; }
    float strip = max(sdBox(k - vec3(3.95, 2.6, 1.6), vec3(.03, .04, 1.)), r1);
    strip = min(strip, max(sdBox(k - vec3(0., 6.88, 0.), vec3(2.6, .02, .05)), r1));
    if(strip < d){ d = strip; gMat = 3; gId = vec3(kid, 0., 0.); }
    glow(strip, .008*(.6 + uPulse), vec3(1., .08, .1));
  }

  // 2 · data cathedral: gothic ribs and columns
  float r2 = sdRange(s, envRange(2));
  if(r2 < 40.){
    vec3 c = q; c.x = abs(c.x);
    vec3 k = c; float kid = cellZ(k, 8.);
    float col = sdCyl(k - vec3(8., 8., 0.), .7, 8.);
    float rib = max(sdBox(vec3(c.x, c.y - 10., k.z), vec3(10., 10., .35)), -pointedArch(vec2(c.x, c.y), 7.2, 9.));
    float wall = sdBox(vec3(c.x - 10.5, c.y - 12., 0.), vec3(.5, 12., 1e4));
    vec3 wq = k; wq.x = c.x - 10.;
    float win = pointedArch(vec2(wq.z, wq.y - 6.), 1.4, 3.);
    wall = max(wall, -max(win, abs(c.x - 10.5) - .8));
    float body = max(min(min(col, rib), wall), r2);
    if(body < d){ d = body; gMat = 4; }
    float glass = max(max(win, abs(c.x - 10.7) - .05), r2);
    if(glass < d){ d = glass; gMat = 5; gId = vec3(kid, 0., 0.); }
  }

  // 3 · server abyss: racks rising from the void on both sides
  float r3 = sdRange(s, envRange(3));
  if(r3 < 40.){
    vec3 c = q; c.x = abs(c.x) - 9.;
    vec2 id = floor(vec2(c.x, c.z)/4. + .5);
    vec3 m = c; m.xz -= id*4.;
    if(id.x >= 0. && id.x < 4.){
      float h = hash12(id);
      float top = -1. + 6.*h - id.x*1.5;
      dd = max(sdBox(m - vec3(0., top - 30., 0.), vec3(1.4, 30., 1.4)), r3);
      if(dd < d){ d = dd; gMat = 6; gId = vec3(id, h); }
    }
  }
  return d;
}

vec3 bsDir(){ return normalize(vec3(.25*sin(uDist*.0007), .2, -1.)); }
vec3 sky(vec3 rd, vec3 ro){
  float s = uDist;
  vec3 hor = E43(s, mix(vec3(.35,.03,.04), vec3(.14,.22,.38), COOL), vec3(.05,.01,.01), vec3(.2,.02,.03), vec3(.12,.02,.03));
  vec3 c = mix(hor, vec3(.005), smoothstep(-.1, .35, rd.y));
  c += RED*pow(max(0., 1. - abs(rd.y - .02)*10.), 8.)*.25*envW(0, s)*(1. + uPulse);
  // a black sun low ahead, ringed with light
  vec3 bs = normalize(vec3(.25*sin(uDist*.0007), .2, -1.));
  float ang = acos(clamp(dot(rd, bs), -1., 1.));
  float ringL = exp(-pow((ang - .06)*90., 2.))*1.4 + exp(-(ang - .06)*20.)*step(.06, ang)*.3;
  c = mix(c, vec3(0.), step(ang, .06)*envW(0, s));
  c += RED*ringL*envW(0, s)*(.8 + .5*uPulse);
  // v25: wide corona, faint high stars and a cold band of light above for depth
  float cor = max(dot(rd, bs), 0.);
  c += RED*(pow(cor, 12.)*.55 + pow(cor, 40.)*.4)*step(.06, ang)*envW(0, s)*(1. + .6*uPulse);
  vec2 sp = rd.xz/(rd.y + .35)*60.;
  c += vec3(.8,.75,.8)*step(.985, hash12(floor(sp)))*smoothstep(.15, .5, rd.y)*.6;
  c += vec3(.15,.22,.5)*.45*smoothstep(.15, .7, rd.y)*fbm2(rd.xz/(rd.y + .3)*1.5 + uTime*.01);
  return c;
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  vec3 red = RED;
  float dif = max(dot(n, SUN), 0.);
  vec3 alb = vec3(.1); vec3 em = vec3(0.); float gloss = 0.;
  if(gMat==0){ alb = vec3(.03); gloss = .9; }
  else if(gMat==1){
    alb = vec3(.07); gloss = .6;
    vec3 lp = p; float tall = 5. + 9.*hash12(gId.xy*3.1);
    // v25: thin glowing seams that breathe with the kick
    float seam = smoothstep(.475, .5, abs(fract(p.y*.37 + gId.z*3.) - .5));
    em = red*seam*(.3 + 1.2*uPulse)*smoothstep(0., 3., p.y);
  }
  else if(gMat==2){ alb = vec3(.32,.31,.3)*(.75 + .35*fbm2(p.zy*.3 + p.x*.2)); alb *= .85 + .15*step(.5, fract(p.y*.5)); }
  else if(gMat==3){ alb = vec3(0.); em = red*(2.5 + 4.*uPulse); }
  else if(gMat==4){ alb = vec3(.4,.36,.37)*(.8 + .3*fbm2(p.xy*.5 + p.z*.2)); }
  else if(gMat==5){ alb = vec3(0.); float k = fbm2(p.zy*.8); em = mix(red, vec3(1., .45, .1), k)*(1.2 + 2.5*uGlow + uPulse); }
  else if(gMat==6){
    alb = vec3(.12,.12,.14);
    vec2 g = vec2(p.y*4., (p.z + p.x)*6.);
    vec2 id = floor(g);
    float led = step(.82, hash12(id + gId.xy*13.))*step(.5, fract(uTime*(.5 + hash12(id)*2.) + hash12(id*1.3)));
    vec2 f = abs(fract(g) - .5);
    em = mix(red, vec3(1., .5, .1), step(.6, hash12(id*2.)))*led*smoothstep(.3, .1, max(f.x, f.y))*2.5;
  }
  else if(gMat==8){ alb = vec3(.08); gloss = .3; }
  // red key light from the slits and strips, cold fill from above
  vec3 key = red*E4(s, 1., 1., 1.3, 1.)*(.7 + .6*uPulse);
  float side = max(dot(n, normalize(vec3(-sign(p.x - px(s)), .2, 0.))), 0.);
  vec3 c = alb*(vec3(.2,.16,.18)*ao + vec3(.6,.6,.7)*dif*sh*.5 + key*(.5 + side*1.5)*ao) + em;
  // v25: red rim on edges facing the black sun
  float rim = pow(1. - max(dot(-rd, n), 0.), 3.);
  if(gMat==1) c += vec3(.25,.35,.7)*rim*.18*smoothstep(-.2, .6, n.y + .3)*ao;
  if(gloss > 0.){
    vec3 nn = n;
    if(gMat==0){ nn = normalize(n + vec3(fbm2(p.xz*1.3 + uTime*.15) - .5, 0., fbm2(p.zx*1.1 - uTime*.12) - .5)*.025); }
    vec3 r = reflect(rd, nn);
    vec3 env = sky(r, p) + red*.4*smoothstep(.2, .0, abs(r.y))*E4(s, 1., 1.5, .6, .4)*(.5 + uPulse);
    float fr = .04 + .96*pow(1. - max(dot(-rd, n), 0.), 5.);
    c += env*fr*gloss;
  }
  return c;
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  vec3 fogC = E43(s, mix(vec3(.3,.04,.05), vec3(.12,.18,.32), COOL), vec3(.08,.015,.015), vec3(.22,.03,.04), vec3(.14,.02,.03));
  // v25: fog is dark away from the black sun and burns red toward it
  float toward = max(dot(rd, bsDir()), 0.);
  fogC *= mix(.1, 1.25, pow(toward, 5.)*.85 + .15*smoothstep(.2, -.05, abs(rd.y)));
  fogC += vec3(.05,.07,.2)*smoothstep(.0, .35, rd.y);
  float fog = 1. - exp(-t*E4(s, .022, .02, .018, .02)*uAtmos);
  if(!hit && envW(3, s) > .5 && rd.y < 0.) fog = 1.;
  col = mix(col, fogC, fog);
  col += gGlowC*.7;
  // ground mist
  col += RED*.25*smoothstep(.0, -.3, rd.y)*fbm2(uv*2. + vec2(uTime*.05, 0.))*.15*uAtmos;
  // drifting ash
  vec2 ag = uv*26. + vec2(uTime*.4, uTime*.9 + s*.05);
  vec2 ai = floor(ag);
  col += vec3(.7,.6,.6)*step(.95, hash12(ai))*smoothstep(.1, .0, length(fract(ag) - .5))*.3*envW(0, s);
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '110.' }, 1.5);
