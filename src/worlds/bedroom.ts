import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD 25 — BEDROOM (Jazz Hop / Bedroom Jazz)
// A slow late-night walk through a lo-fi city:
//   0 rainy street · 1 cosy room · 2 rooftops · 3 late train
// Wet pavement and warm windows in soft rain, a huge desk under a warm lamp with plants and
// books, rooftops with water towers and city lights, and a quiet carriage with the city
// streaming past. Warm and grainy, with a gentle walking rhythm.

const FRAG = /* glsl */ `
float px(float s){ return 1.2*sin(s*.02) + .6*sin(s*.047); }
vec3 camPath(float s){ return vec3(px(s), E4(s, 1.7, 1.2, 1.7, 1.6) + .03*sin(s*2.6) + uLift*.2, -s); }
${KIT_PRE}

#ifdef GROOVE
vec3 WARM = vec3(1., .62, .12);
vec3 GA = vec3(.56, .27, 1.), GB = vec3(.18, .77, .71), GC = vec3(1., .82, .25);
#else
vec3 WARM = vec3(1., .66, .38);
#endif
// what passes outside the train windows, changing every ~35 s: city, tunnel, river bridge, station
vec3 outside(vec2 w, float y){
  float tt = uTime/35.;
  float ch = mod(floor(tt), 4.), f = smoothstep(.85, 1., fract(tt));
  float scroll = w.x + uTime*60.;
  vec3 o[2];
  for(int k=0;k<2;k++){
    float c = mod(ch + float(k), 4.);
    vec3 r;
    if(c < .5){ // city lights at many depths
      vec2 g = vec2(scroll*2., y*8.);
      float l = step(.85, hash12(floor(g*vec2(.05, 1.))))*.8;
      r = vec3(.03,.03,.06) + mix(WARM, vec3(.6,.8,1.), step(.6, hash12(floor(g*vec2(.05, 1.)) + 2.)))*l;
    } else if(c < 1.5){ // tunnel: dark wall, lamps rushing past, cables
      float lamp = smoothstep(.06, .0, abs(fract(scroll*.012) - .5))*smoothstep(.25, .0, abs(y - 1.95));
      float cab = smoothstep(.015, .0, abs(y - 1.35 - .02*sin(scroll*.05)));
      r = vec3(.015,.014,.02) + vec3(1., .75, .4)*lamp*1.6 + vec3(.05)*cab;
    } else if(c < 2.5){ // river bridge: dusk sky, skyline, water with reflections, girders flicking past
      float h = .12*hash11(floor(scroll*.004)) + .06*hash11(floor(scroll*.02));
      float yy = (y - 1.55)*1.1;
      vec3 skyc = mix(vec3(.25,.12,.2), vec3(.05,.05,.14), smoothstep(-.1, .45, yy));
      float bld = step(yy, h)*step(-.05, yy);
      float win = step(.8, hash12(floor(vec2(scroll*.15, yy*40.))))*bld;
      vec3 water = vec3(.02,.03,.06) + WARM*step(.9, hash12(floor(vec2(scroll*.15, yy*60.))))*.3*smoothstep(-.4, -.05, yy);
      r = yy < -.05 ? water : mix(skyc, vec3(.03,.02,.05) + WARM*win*.9, bld);
      float gird = smoothstep(.04, .0, abs(fract(scroll*.03) - .5));
      r = mix(r, vec3(.02), gird*.9);
    } else { // station: lit platform, pillars and waiting figures
      float pil = step(.88, fract(scroll*.02));
      float fig = step(.93, hash11(floor(scroll*.12)))*step(abs(y - 1.3), .35);
      r = mix(vec3(.55,.5,.4)*smoothstep(1.1, 2.1, y), vec3(.85,.8,.65), smoothstep(1.9, 2.1, y)*.6);
      r = mix(r, vec3(.08), max(pil, fig*.9));
    }
    o[k] = r;
  }
  return mix(o[0], o[1], f);
}
void setup(){ SUN = normalize(vec3(-.3, .8, -.4)); }

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  vec3 q = vec3(dx, p.y, p.z);
  gMat = 0; gId = vec3(0.);
  float w2 = envW(2, s);
  float d = p.y;
  float dd;

  // 0 · rainy street: sidewalks, buildings, lamps
  float r0 = sdRange(s, envRange(0));
  if(r0 < 30.){
    vec3 c = q; c.x = abs(c.x);
    float curb = max(sdBox(vec3(c.x - 5.5, p.y - .08, 0.), vec3(2.5, .08, 1e4)), r0);
    if(curb < d){ d = curb; gMat = 1; }
    vec3 b = c; float bid = cellZ(b, 9.);
    float h = hash11(bid + (q.x > 0. ? 5. : 0.));
    float bld = max(sdBox(b - vec3(12., 6. + 5.*h, 0.), vec3(4., 6. + 5.*h, 4.4)), r0);
    if(bld < d){ d = bld; gMat = 2; gId = vec3(bid, h, sign(q.x)); }
    vec3 l = c; float lid = cellZ(l, 12.);
    float pole = max(sdCyl(l - vec3(7.4, 2.2, 0.), .06, 2.2), r0);
    float arm = max(sdBox(l - vec3(7.0, 4.35, 0.), vec3(.4, .04, .04)), r0);
    if(min(pole, arm) < d){ d = min(pole, arm); gMat = 3; }
    float bulb = max(sdSph(l - vec3(6.65, 4.2, 0.), .14), r0);
    if(bulb < d){ d = bulb; gMat = 4; }
    glow(bulb, .03, WARM);
  }
  // 1 · cosy room: a giant desk you walk across
  float r1 = sdRange(s, envRange(1));
  if(r1 < 30.){
    vec3 k = q; float kid = cellZ(k, 22.);
    float h = hash11(kid);
    // books
    vec3 bq = k - vec3(-4.5, 0., 3.);
    float books = 1e9;
    for(int i=0;i<4;i++){ float fi = float(i); books = min(books, sdBox(bq - vec3(sin(fi*2.)*.3, .35 + fi*.72, 0.), vec3(2.2 - .15*fi, .34, 1.5))); }
    if(books < d && inEnv(1, -kid*22.)){ d = books; gMat = 5; gId = vec3(kid, floor(bq.y/.72), 0.); }
    // mug
    vec3 mq = k - vec3(4.2, 0., -4.);
    float mug = max(sdCyl(mq - vec3(0., 1.4, 0.), 1.1, 1.4), -sdCyl(mq - vec3(0., 1.6, 0.), .95, 1.4));
    mug = min(mug, sdTorus((mq - vec3(1.2, 1.4, 0.)).xzy, vec2(.6, .14)));
    if(mug < d && inEnv(1, -kid*22.)){ d = mug; gMat = 6; }
    // desk lamp
    vec3 lq = k - vec3(5., 0., 7.);
    float lamp = min(sdCyl(lq - vec3(0., .15, 0.), 1.4, .15), sdCapsule(lq, vec3(0., .2, 0.), vec3(-1.5, 6., 0.), .14));
    lamp = min(lamp, sdCapsule(lq, vec3(-1.5, 6., 0.), vec3(-3.5, 7.5, 0.), .12));
    vec3 sh = lq - vec3(-3.5, 6.4, 0.);
    float shade_ = max(abs(sdCone(sh, 1.6, 1.8)) - .05, -sh.y + .0);
    lamp = min(lamp, shade_);
    if(lamp < d && inEnv(1, -kid*22.)){ d = lamp; gMat = 7; }
    float bulb = sdSph(sh - vec3(0., .5, 0.), .45);
    if(bulb < d && inEnv(1, -kid*22.)){ d = bulb; gMat = 4; }
    if(inEnv(1, -kid*22.)) glow(bulb, .05, WARM);
    // plant: pot and leaves
    vec3 pq = k - vec3(-4., 0., -8.);
    float pot = sdCone((pq - vec3(0., 2., 0.))*vec3(1., -1., 1.) + vec3(0., 2., 0.), 1.6, 2.4);
    pot = max(sdCyl(pq - vec3(0., 1.1, 0.), 1.2 + .2*clamp(pq.y*.5, 0., 1.), 1.1), 0.);
    float leaves = 1e9;
    for(int i=0;i<6;i++){
      float a = float(i)*1.047 + kid;
      vec3 lf = pq - vec3(0., 2.2, 0.); lf.xz *= rot(a); lf.xy *= rot(.7 + .2*sin(uTime*.5 + float(i)));
      leaves = min(leaves, length((lf - vec3(1.6, 0., 0.))*vec3(.5, 4., 1.3)) - .9);
    }
    leaves *= .25;
    if(pot < d && inEnv(1, -kid*22.)){ d = pot; gMat = 8; }
    // record player with a spinning record, and a stack of cassette tapes
    vec3 rq = k - vec3(-4.6, 0., -2.2);
    float deck = sdBox(rq - vec3(0., .3, 0.), vec3(1.7, .3, 1.5)) - .05;
    float rec = sdCyl(rq - vec3(-.2, .66, 0.), 1.25, .03);
    float arm = sdCapsule(rq, vec3(1.3, .75, 1.1), vec3(.5, .72, .1), .04);
    if(min(deck, arm) < d && inEnv(1, -kid*22.)){ d = min(deck, arm); gMat = 7; }
    if(rec < d && inEnv(1, -kid*22.)){ d = rec; gMat = 14; gId = rq - vec3(-.2, .66, 0.); }
    vec3 cq = k - vec3(3.6, 0., 2.6);
    float tapes = 1e9;
    for(int i=0;i<4;i++){ float fi = float(i); vec3 tq = cq - vec3(.1*sin(fi*3.), .12 + fi*.24, 0.); tq.xz *= rot(.3*sin(fi*5. + kid)); tapes = min(tapes, sdBox(tq, vec3(.55, .11, .35))); }
    if(tapes < d && inEnv(1, -kid*22.)){ d = tapes; gMat = 5; gId = vec3(kid + 7., floor(cq.y/.24) + 3., 0.); }
    if(leaves < d && inEnv(1, -kid*22.)){ d = leaves; gMat = 9; }
    // the window wall far behind
    float wall = max(-(dx + 0.) + 30., -100.);
    wall = max(30. - abs(dx), r1);
    if(wall < d){ d = wall; gMat = 10; }
  }
  // 2 · rooftops: the street is far below; walk along parapets and roofs
  float r2 = sdRange(s, envRange(2));
  if(r2 < 40.){
    if(w2 > .5) d = 1e9;
    vec3 k = q; float kid = cellZ(k, 14.);
    float h = hash11(kid);
    float roof = sdBox(k - vec3(0., -.5 - 1.5*floor(h*3.)*.0, 0.), vec3(6. + 3.*h, .5, 6.8));
    float par = sdBox(vec3(abs(k.x) - 6. - 3.*h, k.y - .5, k.z), vec3(.2, .5, 6.8));
    vec3 tq = k - vec3(-(4. + 2.*h), 0., 2.);
    float tower = sdCyl(tq - vec3(0., 4.2, 0.), 1.4, 1.4);
    tower = min(tower, sdCone(tq - vec3(0., 5.6, 0.), 1.6, 1.));
    vec3 lg = tq; lg.xz = abs(lg.xz) - .9;
    tower = min(tower, sdBox(lg - vec3(0., 1.4, 0.), vec3(.08, 1.4, .08)));
    float ant = sdBox(k - vec3(4., 2.5, -3.), vec3(.04, 2.5, .04));
    dd = max(min(min(roof, par), min(tower, ant)), r2);
    if(dd < d){ d = dd; gMat = 11; }
    // other buildings around, lower down
    vec2 id = floor(vec2(dx, p.z)/12. + .5);
    vec3 m = vec3(dx, p.y, p.z); m.xz -= id*12.;
    if(abs(id.x) >= 2.){
      float hh = 10. + 25.*hash12(id) - 14.;
      dd = max(sdBox(m - vec3(0., hh*.5 - 20., 0.), vec3(4.5, hh*.5 + 20., 4.5)), r2);
      if(dd < d){ d = dd; gMat = 2; gId = vec3(id.y, hash12(id), id.x); }
    }
  }
  // 3 · late train: a long carriage
  float r3 = sdRange(s, envRange(3));
  if(r3 < 30.){
    vec3 c = vec3(dx, p.y, p.z);
    float shell = -sdBox(c - vec3(0., 1.3, 0.), vec3(1.5, 1.3, 1e4));
    vec3 w = c; float wid = cellZ(w, 2.4);
    float win = sdBox(vec3(abs(w.x) - 1.5, w.y - 1.55, w.z), vec3(.3, .45, .85));
    shell = max(shell, -win);
    vec3 st = w; st.x = abs(st.x);
    float seat = sdBox(st - vec3(1.2, .45, 0.), vec3(.3, .1, .9));
    seat = min(seat, sdBox(st - vec3(1.42, .8, 0.), vec3(.08, .4, .9)));
    float rail = length(vec2(abs(w.x) - .9, w.y - 2.15)) - .02;
    float pole = sdCyl(st - vec3(.9, 1.1, .9), .02, 1.1);
    // gangway door between carriages every 24 m, and hand straps swaying with the ride
    float cz = mod(p.z, 24.) - 12.;
    float door = max(sdBox(vec3(dx, p.y - 1.3, cz), vec3(1.5, 1.3, .12)), -sdBox(vec3(dx, p.y - 1.05, cz), vec3(.5, 1.05, 1.)));
    vec3 sq = vec3(abs(dx) - .9, p.y - 1.95, mod(p.z, .8) - .4);
    sq.xy *= rot(.12*sin(uTime*1.3 + floor(p.z/.8)*.7));
    float strap = sdTorus(sq.xzy*vec3(1., 1., 1.) - vec3(0., 0., -.0), vec2(.06, .012));
    strap = min(strap, sdBox(sq - vec3(0., .1, 0.), vec3(.008, .1, .008)));
    dd = max(min(min(min(shell, seat), min(rail, pole)), min(door, strap)), r3);
    if(dd < d){ d = dd; gMat = 12; gId = vec3(wid, 0., 0.); }
    if(seat < d + .001 && seat < shell) gMat = 13;
  }
  return d;
}

vec3 cityNight(vec3 rd){
  vec3 c = mix(vec3(.2,.12,.22), vec3(.03,.03,.08), smoothstep(-.1, .5, rd.y));
  vec2 g = vec2(atan(rd.x, -rd.z)*30., rd.y*60.);
  vec2 id = floor(g);
  float bh = .1 + .25*hash11(floor(g.x*.25));
  float win = step(.65, hash12(id))*step(rd.y, bh)*step(-.2, rd.y);
  c = mix(c, vec3(.05,.04,.07), step(rd.y, bh)*step(-.2, rd.y));
  c += WARM*win*.6*smoothstep(.45, .1, max(abs(fract(g.x) - .5), abs(fract(g.y) - .5)));
  return c;
}
vec3 sky(vec3 rd, vec3 ro){
  float s = uDist;
  vec3 c = cityNight(rd);
  vec3 room = vec3(.12,.08,.1);
  return mix(c, room, envW(1, s));
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  float dx = p.x - px(s);
  float dif = max(dot(n, SUN), 0.);
  vec3 amb = vec3(.14,.12,.2)*(.6 + .4*n.y);
  vec3 alb = vec3(.4); vec3 em = vec3(0.); float wet = 0.;
  // nearest warm light (street lamps / desk lamp / train ceiling)
  float lz = fract(p.z/12.);
  vec3 warm = WARM*E4(s, .9*exp(-pow((lz - .5)*12., 2.)*.02)*smoothstep(10., 2., abs(abs(dx) - 6.6)) + .15, 1.2, .25, 1.3)*(.8 + .3*uMelody);
  if(gMat==0){
    float w0 = envW(0, s), w1 = envW(1, s);
    alb = vec3(.1,.1,.12); wet = .8*w0;
    // desk wood
    alb = mix(alb, mix(vec3(.42,.26,.14), vec3(.55,.35,.2), .5 + .5*sin(p.x*1.5 + vnoise(p.xz*vec2(.3, 3.))*6.)), w1);
    alb = mix(alb, vec3(.12,.1,.14), envW(3, s));
    wet = mix(wet, .15, w1);
  } else if(gMat==1){ alb = vec3(.3,.29,.3); wet = .5; }
  else if(gMat==2){
    alb = mix(vec3(.35,.2,.18), vec3(.25,.25,.3), gId.y);
    vec2 wp = vec2(abs(n.x) > .5 ? p.z : p.x, p.y);
    vec2 g = abs(fract(wp*vec2(.4, .33)) - .5);
    float win = step(g.x, .28)*step(g.y, .3)*step(1., p.y);
    float on = step(.45, hash12(floor(wp*vec2(.4, .33)) + gId.x*7. + gId.z));
    em = mix(WARM, vec3(.55,.8,.7), step(.8, hash12(floor(wp*vec2(.4, .33)) + 3.)))*win*on*.9;
    alb *= 1. - win*.8;
  } else if(gMat==3) alb = vec3(.05);
  else if(gMat==4){ alb = vec3(0.); em = WARM*4.; }
  else if(gMat==5){ alb = mix(vec3(.6,.25,.2), mix(vec3(.2,.35,.5), vec3(.85,.75,.55), step(.5, hash11(gId.y + gId.x))), step(.33, hash11(gId.y*1.7 + gId.x))); }
  else if(gMat==6){ alb = vec3(.85,.85,.8); }
  else if(gMat==7){ alb = vec3(.2,.35,.3); }
  else if(gMat==8){ alb = vec3(.75,.42,.3); }
  else if(gMat==9){ alb = vec3(.15,.35,.15); }
  else if(gMat==10){
    // the big window: rain on glass over the night city
    vec2 wp = vec2(p.z, p.y)*.05;
    vec2 g = abs(fract(wp + .5) - .5);
    float frame = step(.47, max(g.x, g.y));
    vec3 wd = normalize(vec3(sign(dx), (p.y - 6.)*.02, fract(wp.x)*2. - 1.));
    vec3 city = cityNight(wd);
    // the night outside slowly turns to a pale dawn, and back again
    float dawn = smoothstep(.4, .95, sin(uDist*.0016 - 1.7));
    vec3 dc = mix(vec3(1.,.62,.45), vec3(.45,.55,.8), smoothstep(-.1, .4, wd.y));
    city = mix(city, dc*.7 + city*.3*step(wd.y, .1), dawn);
    float drops = step(.94, hash12(floor(vec2(p.z*2., p.y*2. + uTime*3.))));
    return mix(city*1.2 + vec3(.6,.7,.8)*drops*.2, vec3(.08,.05,.05), frame);
  } else if(gMat==11){ alb = vec3(.3,.28,.3); }
  else if(gMat==14){
    // vinyl: black grooves with a sheen that turns, a coloured label
    vec3 rq = gId;
    float r = length(rq.xz);
    float a = atan(rq.z, rq.x) + uTime*3.5;
    alb = r < .4 ? mix(vec3(.85,.3,.2), vec3(.95,.85,.4), step(.5, fract(a/6.283*2.))) : vec3(.02)*(1. + .3*sin(r*120.));
    em = vec3(.25,.2,.18)*pow(abs(sin(a)), 30.)*step(.4, r);
  }
  else if(gMat==12){
    alb = vec3(.75,.75,.7);
    if(p.y > 2.5) em = vec3(1., .95, .85)*smoothstep(.15, .0, abs(dx))*1.5;
    // windows: city streams past outside
    if(abs(abs(dx) - 1.5) < .35 && abs(p.y - 1.55) < .46){
      vec3 o = outside(vec2(p.z*sign(dx), 0.), p.y);
#ifdef GROOVE
      o = mix(o, o.zxy*vec3(1.1,.8,1.2), .45);
#endif
      return o;
    }
#ifdef GROOVE
    // gold and magenta panels, ceiling strip cycling with the beat, mirror-ball spots sweeping the walls
    alb = mix(vec3(.35,.14,.4), vec3(.9,.7,.35), step(2.2, p.y));
    float bt = uPhase*.25;
    vec3 cyc = mix(mix(GA, GB, .5 + .5*sin(bt*6.283)), GC, .5 + .5*sin(bt*3.14 + 1.));
    if(p.y > 2.5) em = cyc*smoothstep(.2, .0, abs(dx))*(1.6 + 1.2*uPulse);
    vec2 sp = vec2(p.z*1.3 + uTime*.9*(1. + .3*uGlow), p.y*1.6 + dx*1.3);
    vec2 si = floor(sp);
    float spot = smoothstep(.22, .05, length(fract(sp) - .5))*step(.45, hash12(si));
    vec3 sc = hash12(si + 3.) < .33 ? GA : hash12(si + 3.) < .66 ? GB : GC;
    em += sc*spot*(.5 + .8*uPulse);
#endif
  } else if(gMat==13){
#ifdef GROOVE
    alb = vec3(.7,.12,.7);
#else
    alb = vec3(.35,.18,.35);
#endif
  }
  vec3 c = alb*(amb*ao + vec3(.3,.32,.45)*dif*sh*.4 + warm*ao) + em;
  // v25: the room is lit two ways: warm lamp light and cool blue city light from the big windows
  float w1c = envW(1, s);
  if(w1c > .01 && gMat != 10){
    vec3 wl = normalize(vec3(sign(dx), .1, 0.));
    float cool = max(dot(n, wl), 0.);
    c += alb*vec3(.25,.35,.75)*cool*.7*(1. - abs(n.y))*ao*w1c;
    c *= mix(1., .88, w1c);
    float rim = pow(1. - max(dot(-rd, n), 0.), 3.);
    c += vec3(.35,.45,.9)*rim*.12*ao*w1c;
    // warm pool of light under each desk lamp
    vec3 kq = vec3(dx, p.y, p.z); float kid2 = floor(kq.z/22. + .5); kq.z -= kid2*22.;
    vec3 L = vec3(1.5, 6.6, 7.) - kq; float ld = length(L); L /= ld;
    float cone = smoothstep(.2, .8, L.y);
    c += alb*WARM*4.*max(dot(n, L), 0.)*cone*12./(1. + ld*ld*.25)*sh*w1c;
    wet = max(wet, .22*w1c*step(.5, n.y)*float(gMat==0));
  }
  if(wet > 0.){
    vec3 r = reflect(rd, n + vec3(.02*sin(p.x*20. + uTime*3.), 0., .02*cos(p.z*18. + uTime*2.)));
    float fr = .05 + .95*pow(1. - max(dot(-rd, n), 0.), 5.);
    c += mix(cityNight(r), vec3(.04,.03,.06) + WARM*.5*pow(max(r.y, 0.), 2.), w1c)*wet*fr*1.5;
    c += WARM*.4*wet*fr*smoothstep(.6, .0, abs(r.x));
  }
  return c;
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  vec3 fogC = E43(s, vec3(.18,.12,.18), vec3(.09,.06,.13), vec3(.16,.1,.16), vec3(.05,.05,.07));
  float fog = 1. - exp(-t*E4(s, .025, .012, .018, .02)*uAtmos);
  col = mix(col, fogC, fog);
  col += gGlowC*.6;
  // rain streaks (street and rooftops), more in quiet passages
  float rain = (envW(0, s) + envW(2, s))*(.6 + .5*uCalm)*uAtmos;
  vec2 g = uv*vec2(80., 5.) + vec2(uv.y*6., uTime*12.);
  col += vec3(.6,.65,.75)*step(.975, hash12(floor(g)))*.12*rain;
  // fairy lights strung along the room's window wall
  if(envW(1, s) > .01){
    for(int k=0;k<2;k++){
      float side = k == 0 ? -1. : 1.;
      float X = px(s) + side*29.6;
      if(rd.x*side > .01){
        float tw = (X - ro.x)/rd.x;
        vec3 pw = ro + rd*tw;
        float sag = 6. - 1.*pow(sin(pw.z*.15), 2.);
        float zc = fract(pw.z*.5) - .5;
        float bulb = exp(-(zc*zc*60. + pow(pw.y - sag, 2.)*60.));
        vec3 bc = mix(vec3(1.,.75,.4), vec3(1.,.45,.6), step(.6, hash11(floor(pw.z*.5))));
        col += bc*bulb*(.6 + .4*sin(uTime*2. + floor(pw.z*.5)))*envW(1, s)*step(tw, t + .5);
      }
    }
  }
#ifdef GROOVE
  col = mix(col, col*vec3(1.1,.95,1.05), .5);
#else
  // warm lo-fi grade
  col = mix(col, col*vec3(1.08,.98,.88), .6);
#endif
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '120.' }, 1);
/** Groove (world 19) rides the same late train, recoloured in disco gold, magenta and teal. */
export const createGrooveRenderer = kitWorld(FRAG, { MAXT: '120.', GROOVE: 1 }, 1);
