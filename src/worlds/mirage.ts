import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD 15 — MIRAGE (Arabic Trap / Moombahton)
// A low night glide, like a flying carpet:
//   0 dune sea · 1 lantern souk · 2 palace arches · 3 oasis
// Moonlight on the sand, lanterns swinging to the kick, marble colonnades over reflecting
// pools, palms around still water.

const FRAG = /* glsl */ `
float px(float s){ return 9.*sin(s*.008) + 4.*sin(s*.021 + 2.); }
float duneH(vec2 xz){
  float a = xz.x*.06 + xz.y*.025 + .8*vnoise(xz*.02);
  float r = 1. - abs(sin(a*3.14159));
  return 3.2*r*r*(.6 + .6*vnoise(xz*.013)) + .6*vnoise(xz*.1);
}
vec3 camPath(float s){
  float x = px(s);
  float g = duneH(vec2(x, -s))*envW(0, s);
  return vec3(x, E4(s, 3.6, 2.4, 2.6, 2.8) + g*.7 + uLift*.5 + .15*sin(s*.09), -s);
}
${KIT_PRE}

vec3 MOONC;
void setup(){
  SUN = normalize(vec3(-.45, .42, -.8));
  MOONC = vec3(.55, .65, 1.)*.9;
}
float sdPArch(vec2 p, float w, float hb){
  if(p.y > hb) return max(length(p - vec2(-w, hb)) - 2.*w, length(p - vec2(w, hb)) - 2.*w);
  return sdBox2(p - vec2(0., hb*.5), vec2(w, hb*.5));
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  vec3 q = vec3(dx, p.y, p.z);
  gMat = 0; gId = vec3(0.);
  float w0 = envW(0, s), w3 = envW(3, s);
  float g = duneH(p.xz);
  float ground = g*w0 + w3*smoothstep(10., 26., abs(dx))*g*1.2;
  float d = (p.y - ground)*.7;
  // v31: the pool down the middle is one water surface all the way to the horizon
  bool inPool = envW(2, s) > .5 && w3 < .5 && abs(dx) < 2.3;
  if(inPool){ d = p.y + .12; gMat = 9; }
  // 3 · oasis water: a shallow lake around the path
  if(w3 > .01){
    float lake = p.y - .05 - (1. - smoothstep(9., 14., abs(dx)))*1e3*0.;
    float wsurf = p.y - .02;
    if(abs(dx) < 11. + 2.*sin(p.z*.05)) { float dd = wsurf; if(dd < d){ d = dd; gMat = 9; } }
  }
  float dd;

  // 1 · lantern souk: arcaded walls with pointed arches, lanterns overhead
  float r1 = sdRange(s, envRange(1));
  if(r1 < 25.){
    vec3 c = q; c.x = abs(c.x);
    vec3 a = c; float aid = cellZ(a, 4.);
    float slab = sdBox(vec3(c.x - 5.2, c.y - 4.5, 0.), vec3(.6, 4.5, 1e4));
    float hole = sdPArch(vec2(a.z, c.y), 1.25, 2.6);
    float wall = max(max(slab, -max(hole, abs(c.x - 5.2) - .8)), r1);
    if(wall < d){ d = wall; gMat = 1; }
    float back = max(sdBox(vec3(c.x - 9., c.y - 4., 0.), vec3(.3, 4., 1e4)), r1);
    if(back < d){ d = back; gMat = 2; gId = vec3(aid, 0., 0.); }
    // lanterns: a few per cell, swinging
    vec3 l = q; float lid = cellZ(l, 3.);
    float h = hash11(lid*1.3);
    vec3 lp = vec3((h - .5)*5.5, 4.6 + .6*hash11(lid*2.1), 0.);
    float sw = sin(uTime*1.3 + lid)*.15 + uPulse*.12;
    vec3 lq = l - lp; lq.xy *= rot(sw);
    float lan = max(sdOct(lq*vec3(1., .7, 1.), .32), r1);
    if(lan < d){ d = lan; gMat = 3; gId = vec3(lid, h, 0.); }
    float rope = max(max(length(lq.xz) - .015, -lq.y), max(lq.y - 3., r1));
    if(rope < d){ d = rope; gMat = 4; }
    glow(lan, .015*(.8 + uPulse), mix(vec3(1., .55, .15), vec3(.2, .9, .8), step(.7, h)));
  }

  // 2 · palace arches: colonnade, arcade above, reflecting pool down the middle
  float r2 = sdRange(s, envRange(2));
  if(r2 < 30.){
    vec3 c = q; c.x = abs(c.x);
    vec3 cl = c; float cid = cellZ(cl, 5.);
    float col = sdCyl(cl - vec3(6.5, 3., 0.), .42, 3.);
    col = min(col, sdBox(cl - vec3(6.5, .2, 0.), vec3(.7, .2, .7)));
    float arc = sdBox(vec3(c.x - 6.5, c.y - 7.9, 0.), vec3(.5, 1.9, 1e4));
    arc = max(arc, -sdPArch(vec2(2.5 - abs(cl.z), c.y), 1.95, 4.9)); // pointed arches between the columns
    arc = min(arc, sdBox(vec3(c.x - 6.5, c.y - 9.95, 0.), vec3(.75, .15, 1e4)));   // cornice
    float pal = max(min(col, arc), r2);
    // pool edge
    float pool = max(sdBox(vec3(dx, p.y + .25, 0.), vec3(2.4, .3, 1e4)), r2);
    float rim = max(max(sdBox(vec3(dx, p.y - .05, 0.), vec3(2.6, .1, 1e4)), -sdBox(vec3(dx, p.y, 0.), vec3(2.3, 1., 1e4))), r2);
    if(pal < d){ d = pal; gMat = 5; }
    if(rim < d){ d = rim; gMat = 5; }
    if(!inPool) d = max(d, -pool);
    // fountains in the pool every 40 m: a basin and a jet of moonlit water
    vec3 fq = vec3(dx, p.y, p.z); float fid = cellZ(fq, 40.);
    float basin = max(sdCyl(fq - vec3(0., .25, 0.), 1.3, .25), -sdCyl(fq - vec3(0., .45, 0.), 1.1, .25));
    float jetH = 2.8 + .8*uPulse + .3*sin(uTime*2. + fid);
    float jet = sdCapsule(fq, vec3(0., .3, 0.), vec3(0., jetH, 0.), .07);
    float bowl = sdCone((fq - vec3(0., jetH*.55, 0.))*vec3(1., -1., 1.), .7, .35);
    basin = max(min(basin, bowl), r2);
    if(basin < d){ d = basin; gMat = 5; }
    jet = max(jet, r2);
    glow(jet, .02*(.7 + uPulse), vec3(.5, .8, 1.));
    // falling spray: a soft ring of droplets around the jet
    float spray = abs(length(fq.xz) - .4 - .35*clamp((jetH - fq.y)/jetH, 0., 1.)) - .02;
    glow(max(max(spray, fq.y - jetH), max(-fq.y + .4, r2)), .006, vec3(.6, .85, 1.));
    // torches on the columns
    vec3 tq = cl - vec3(5.95, 3.8, 0.);
    glow(length(tq) - .1, .02*(.7 + .3*sin(uTime*7. + cid) + uPulse*.5), vec3(1., .5, .15));
    // coloured glass lanterns hanging in every other arch, swinging to the beat
    vec3 lq = vec3(c.x - 6.5, c.y - 5.2, cl.z - 2.5);
    lq.yz *= rot(.12*sin(uTime*1.4 + cid) + .1*uPulse);
    float lan = max(sdOct(lq - vec3(0., -.9, 0.), .55), r2);
    float lid = mod(cid + (q.x > 0. ? 1. : 0.), 3.);
    vec3 lc = lid < 1. ? vec3(1., .35, .1) : lid < 2. ? vec3(.2, .8, .7) : vec3(.9, .2, .5);
    if(lan < d){ d = lan; gMat = 3; gId = vec3(cid, lid > 1.5 ? .9 : lid > .5 ? .8 : 0., 0.); }
    glow(lan, .03*(.8 + .5*uPulse), lc);
    // domes and minarets rising beyond the colonnade
    vec3 bq = c; float bid = cellZ(bq, 64.);
    float hb = hash11(bid*5.3);
    vec3 dq = bq - vec3(18. + 10.*hb, 0., 0.);
    float rad = 4. + 3.*hb;
    float drum = sdCyl(dq - vec3(0., 4., 0.), rad, 4.);
    float dome = max(length((dq - vec3(0., 8., 0.))*vec3(1., .8, 1.)) - rad*1.05, -(dq.y - 8.));
    float spire = sdCone(dq - vec3(0., 8. + rad*1.35, 0.), .25, 1.6);
    vec3 mq = dq - vec3(rad + 5., 0., (hb - .5)*10.);
    float min_ = min(sdCyl(mq - vec3(0., 10., 0.), .9, 10.), sdCone(mq - vec3(0., 22., 0.), 1.1, 2.5));
    min_ = min(min_, sdCyl(mq - vec3(0., 15., 0.), 1.4, .25));
    float bld = max(min(min(drum, dome), min(spire, min_)), r2);
    bld = min(bld, max(32. - abs(bq.z), 0.) + 1.);
    if(bld < d){ d = bld; gMat = 10; gId = vec3(bid, hb, 0.); }
  }

  // 3 · oasis palms
  if(w3 > .01 || sdRange(s, envRange(3)) < 30.){
    vec3 c = q; float pid = cellZ(c, 7.);
    float side = hash11(pid*1.7) > .5 ? 1. : -1.;
    vec3 b = c - vec3(side*(6. + 5.*hash11(pid*3.1)), 0., (hash11(pid) - .5)*3.);
    if(inEnv(3, -pid*7.)){
      float lean = .25*side;
      vec3 tp = b; tp.x -= lean*tp.y*tp.y*.05;
      float trunk = max(length(tp.xz) - .22 + .04*sin(tp.y*6.), max(-tp.y, tp.y - 7.));
      if(trunk < d){ d = trunk; gMat = 6; }
      vec3 top = b - vec3(lean*2.4, 7., 0.);
      float fr = 1e9;
      for(int k=0;k<7;k++){
        float a = float(k)*.8976 + pid;
        vec3 f = top; f.xz *= rot(a);
        f.y += .25*f.x*f.x*.12 - .1;
        fr = min(fr, sdBox(f - vec3(1.6, 0., 0.), vec3(1.6, .03, .32 - .08*abs(f.x - 1.6))));
      }
      if(fr*.8 < d){ d = fr*.8; gMat = 7; }
    }
  }
  return d;
}

vec3 starField(vec3 rd){
  vec3 c = vec3(0.);
  vec2 sp = vec2(atan(rd.x, -rd.z), rd.y)*180.;
  vec2 id = floor(sp); vec2 f = fract(sp) - .5;
  float h = hash12(id);
  c += vec3(1., .95, .85)*smoothstep(.12, .0, length(f))*step(.985, h)*(.5 + .5*sin(uTime*2. + h*40.));
  return c*smoothstep(.0, .2, rd.y);
}
vec3 sky(vec3 rd, vec3 ro){
  float y = max(rd.y, 0.);
  vec3 c = mix(vec3(.12,.12,.28), vec3(.015,.025,.08), pow(y, .5));
  c += vec3(.9,.45,.2)*pow(max(0., 1. - y*7.), 3.)*.25;
  c += starField(rd);
  // crescent moon
  float m = dot(rd, SUN);
  float disc = smoothstep(.9994, .9996, m);
  float cut = smoothstep(.9994, .9996, dot(rd, normalize(SUN + vec3(.012, .006, 0.))));
  c += vec3(1., .95, .8)*max(disc - cut, 0.)*3. + MOONC*pow(max(m, 0.), 300.)*.4;
  return c;
}

vec3 surf(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  float dx = p.x - px(s);
  float dif = max(dot(n, SUN), 0.);
  vec3 amb = vec3(.08,.09,.18)*(.6 + .4*n.y);
  vec3 warm = vec3(1., .55, .2)*E4(s, .05, .6, .45, .15)*(.8 + .4*uPulse);
  vec3 alb = vec3(.5); vec3 em = vec3(0.); float spec = 0.;
  if(gMat==0){
    alb = mix(vec3(.75,.55,.35), vec3(.9,.72,.5), vnoise(p.xz*.3));
    alb *= .9 + .1*sin(p.x*3. + p.z*1.3 + vnoise(p.xz*.5)*4.);
    vec2 tl = abs(fract(p.xz*.5) - .5);
    // zellige: eight-point star tiles in turquoise, ochre and white
    vec2 zp = fract(p.xz*.5) - .5;
    vec2 zr = abs(zp*rot(.7854));
    float star = min(max(abs(zp.x), abs(zp.y)), max(zr.x, zr.y));
    vec3 zc = mix(vec3(.85,.82,.75), mix(vec3(.1,.5,.55), vec3(.8,.55,.2), step(.5, hash12(floor(p.xz*.5)))), smoothstep(.27, .25, star));
    zc *= .85 + .15*smoothstep(.0, .02, abs(star - .3));
    alb = mix(alb, zc*(.9 + .1*step(.46, max(tl.x, tl.y))), envW(2, s));
    spec = .5*envW(2, s);
  } else if(gMat==1) alb = vec3(.72,.55,.42)*(.85 + .15*fbm2(p.zy*.4));
  else if(gMat==2){ alb = vec3(.3); em = mix(vec3(1., .5, .2), vec3(.25, .7, .8), step(.75, hash11(gId.x)))*.35; }
  else if(gMat==3){ alb = vec3(0.); em = mix(vec3(2.5, 1.2, .35), vec3(.4, 1.8, 1.6), step(.7, gId.y))*(1. + uPulse); }
  else if(gMat==4) alb = vec3(.05);
  else if(gMat==5){
    // v60: warm ivory marble with soft veins, gilded bands at the column base and capital
    float vein = smoothstep(.55, .5, abs(fbm2(p.xy*1.3 + p.z*.4) - .5)*2.);
    alb = mix(vec3(.96,.88,.76), vec3(.86,.8,.74), vein*.5)*(.9 + .1*fbm2(p.xy*.8 + p.z*.3));
    float cy = p.y;
    float gold = (step(5.75, cy)*step(cy, 6.15) + step(.38, cy)*step(cy, .55) + step(9.78, cy)*step(cy, 10.1))*step(4.5, abs(dx));
    alb = mix(alb, vec3(.95,.68,.28), gold);
    spec = .4 + .8*gold;
  }
  else if(gMat==6) alb = vec3(.35,.25,.16)*(.8 + .2*step(.5, fract(p.y*3.)));
  else if(gMat==7) alb = vec3(.12,.3,.1);
  else if(gMat==10){
    // palace domes: pale marble, gold-tipped, lit windows on drums and minarets
    alb = vec3(.85,.82,.78)*(.85 + .15*fbm2(p.xy*.3));
    alb = mix(alb, vec3(.9,.65,.25), step(.9, fract(p.y*.08 + gId.y)));
    vec2 wq = vec2(atan(p.z, p.x)*6., p.y*.8);
    float win = step(.7, fract(wq.x*2.))*step(.4, fract(wq.y))*step(fract(wq.y), .8)*step(p.y, 7.5);
    em = vec3(1., .6, .25)*win*step(.4, hash12(floor(wq*2.) + gId.x))*1.6 + vec3(.25,.22,.3)*smoothstep(.0, .6, n.y);
    spec = .3;
  }
  // v60: torchlight on the colonnade: warm pools of light from the torches on every column
  vec3 torch = vec3(0.);
  float w2 = envW(2, s);
  if(w2 > .01){
    float side = sign(dx);
    for(int k=-1;k<=1;k++){
      float tz = (floor(p.z/5. + .5) + float(k))*5.;
      vec3 L = vec3(px(-tz) + side*5.95, 3.8, tz) - p;
      float ld = length(L); L /= ld;
      torch += vec3(1., .55, .22)*max(dot(n, L), 0.)*2.2/(1. + ld*ld*.35);
    }
    torch *= w2*(.85 + .15*sin(uTime*7.) + .3*uPulse);
  }
  vec3 c = alb*(amb*ao + MOONC*dif*sh*.55 + warm*ao*(.5 + .5*max(n.y, 0.)) + torch*ao) + em;
  c += MOONC*pow(max(dot(reflect(rd, n), SUN), 0.), 40.)*spec*sh;
  return c;
}

vec3 nrmM(vec3 p){
  vec2 e = vec2(.01, 0.);
  return normalize(vec3(map(p + e.xyy) - map(p - e.xyy), map(p + e.yxy) - map(p - e.yxy), map(p + e.yyx) - map(p - e.yyx)));
}
vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  if(gMat != 9) return surf(p, n, rd, t, sh, ao);
  // v60: the pools mirror the arches, lanterns and stars (a second, short march)
  float s = -p.z;
  vec3 wn = normalize(vec3(0., 1., 0.) + .015*vec3(sin(p.x*3. + uTime), 0., cos(p.z*2. + uTime*1.3)));
  vec3 r = reflect(rd, wn);
  vec3 ro2 = p + vec3(0., .03, 0.);
  vec3 sg = gGlowC; gGlowC = vec3(0.); gAcc = true;
  float t2 = .05; bool h2 = false;
  int N = uQuality <= 0 ? 40 : 64;
  for(int i=0;i<64;i++){
    if(i >= N) break;
    float d = map(ro2 + r*t2);
    if(d < .002*t2 + .002){ h2 = true; break; }
    t2 += d*.95;
    if(t2 > 120.) break;
  }
  gAcc = false;
  vec3 rg = gGlowC; gGlowC = sg;
  vec3 rc;
  if(h2){
    vec3 q = ro2 + r*t2;
    vec3 qn = nrmM(q);
    map(q);
    rc = gMat == 9 ? vec3(.02,.03,.06) : surf(q, qn, r, t2, 1., .8);
    vec3 fogC = vec3(.08,.08,.2);
    rc = mix(rc, fogC, 1. - exp(-t2*.012*uAtmos));
  } else rc = sky(r, ro2);
  rc += rg*.6;
  float fr = .25 + .75*pow(1. - max(dot(-rd, wn), 0.), 4.);
  vec3 warm = vec3(1., .55, .2)*E4(s, .05, .6, .45, .15);
  return mix(vec3(.01,.025,.045), rc*vec3(.95,1.,1.1), fr) + warm*.04;
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  vec3 fogC = mix(vec3(.08,.08,.2), vec3(.35,.2,.15), pow(max(0., 1. - abs(rd.y)*4.), 3.));
  float fog = 1. - exp(-t*E4(s, .012, .02, .0075, .014)*uAtmos);
  col = mix(col, fogC, fog);
  col += gGlowC*.6;
  // drifting sand on drops
  float sand = fbm2(uv*vec2(3., 8.) + vec2(uTime*.6, 0.));
  col += vec3(.6,.45,.3)*smoothstep(.55, .9, sand)*(.05 + .3*uGlow*.5)*envW(0, s);
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '240.', STEPS: 170, STEPK: '.95' });
