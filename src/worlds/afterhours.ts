import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 11 — AFTERHOURS (UK Garage / Future Garage)
// The last train through a rain-soaked city at night, seen from the front of the carriage.
// Raymarched SDF city with lit windows, wet reflective streets and water (secondary march),
// lamp halos in the rain, falling rain streaks and beads on the windscreen.
//   0 viaduct · 1 night station · 2 river bridge · 3 terraces · 4 tunnel · 5 rail yards

const FRAG = /* glsl */ `
uniform float uRain;

float px(float s){ return 22.*sin(s*.0021) + 7.*sin(s*.0057 + 2.); }
float trackY(float s){ return EP(s, 11., 0., 7., .5, 0., 0.); }
vec3 camPath(float s){ return vec3(px(s) - .6, trackY(s) + 3.1, -s); }
${CINECAM}

int gMat; vec3 gId;

float sdCyl(vec3 p, float r, float h){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  float ty = trackY(s);
  gMat = 0;
  // street / ground level (water under the bridge)
  float wRiver = envW(2, s);
  float gy = -mix(0., 6., wRiver*smoothstep(10., 18., abs(dx)) + wRiver*.999*step(abs(dx), 10.));
  float d = p.y - gy;
  if(wRiver > .5 && abs(dx) < 120.) gMat = 6;
  float dd;
  // track bed / viaduct deck
  dd = sdBox(vec3(dx, p.y - (ty - .4), 0.), vec3(2.4, .4, 1e4));
  if(ty > .6){
    // viaduct arches and piers
    vec3 q = vec3(dx, p.y, s); q.z = mod(q.z, 14.) - 7.;
    float pier = sdBox(q - vec3(0., (ty - .8)*.5, 0.), vec3(2.4, (ty - .8)*.5, 1.1));
    dd = min(dd, pier);
  }
  if(dd < d){ d = dd; gMat = 1; }
  // rails
  vec3 rq = vec3(abs(dx) - .75, p.y - ty - .08, 0.);
  dd = sdBox(rq, vec3(.04, .07, 1e4));
  if(dd < d){ d = dd; gMat = 2; }

  // city blocks along both sides (not in the tunnel)
  float wTun = envW(4, s);
  float wCity = EP(s, 1., .8, .6, 1., 0., .25);
  if(wCity > .02){
    float terr = envW(3, s);
    float cw = 14.;
    vec3 q = vec3(dx, p.y, p.z);
    float side = sign(q.x);
    q.x = abs(q.x);
    float id = floor(q.z/cw);
    q.z -= (id + .5)*cw;
    float h1 = hash11(id*3.1 + side*7.);
    float set = mix(14., 22., wRiver) + 6.*h1;
    float H = mix(12. + 45.*pow(hash11(id*1.7 + side), 2.), 7., terr);
    float W = mix(6.4, 6.9, terr);
    if(h1 < wCity){
      dd = sdBox(q - vec3(set + 6., H*.5 + gy, 0.), vec3(6., H*.5, W));
      if(terr > .5){
        vec3 rq2 = q - vec3(set + 6., H + gy, 0.);
        dd = min(dd, max(abs(rq2.x)*.6 + rq2.y - 3., abs(rq2.z) - W));
        dd = min(dd, sdBox(rq2 - vec3(-2., 2.5, 3.), vec3(.4, 1.2, .4)));
      }
      if(dd < d){ d = dd; gMat = 3; gId = vec3(id, side, h1); }
    }
    // never step across a cell boundary in one go (neighbouring blocks differ in height)
    d = min(d, max(cw*.5 - abs(q.z), 0.) + .5);
  }
  // station (1): platforms + canopy + pillars
  vec2 r1 = envRange(1);
  if(sdRange(s, r1) < 10.){
    vec3 q = vec3(abs(dx), p.y - ty, s);
    dd = sdBox(q - vec3(4.6, .5, 0.), vec3(2.2, .5, 1e4));
    vec3 pq = q; pq.z = mod(pq.z, 9.) - 4.5;
    dd = min(dd, sdBox(pq - vec3(5.2, 2.8, 0.), vec3(.12, 2.3, .12)));
    dd = min(dd, sdBox(q - vec3(4.6, 5.2, 0.), vec3(2.6, .12, 1e4)));
    vec3 lq = q; lq.z = mod(lq.z, 6.) - 3.;
    float lamp = sdBox(lq - vec3(4.4, 5., 0.), vec3(.08, .04, 1.1));
    dd = max(dd, sdRange(s, r1));
    lamp = max(lamp, sdRange(s, r1));
    if(dd < d){ d = dd; gMat = 4; }
    if(lamp < d){ d = lamp; gMat = 8; }
  }
  // bridge trusses (2)
  vec2 r2 = envRange(2);
  if(sdRange(s, r2) < 10.){
    vec3 q = vec3(abs(dx) - 3.4, p.y - ty, s);
    float chord = min(sdBox(q - vec3(0., 0., 0.), vec3(.2, .25, 1e4)), sdBox(q - vec3(0., 6., 0.), vec3(.2, .25, 1e4)));
    vec3 dq = q; dq.z = mod(dq.z, 6.) - 3.;
    // v26: properly rotated diagonals (the old sheared box broke up into floating dashes)
    vec2 yz = vec2(dq.y - 3., dq.z);
    const float CA = .8944, SA = .4472;
    yz = vec2(CA*yz.x + SA*yz.y, -SA*yz.x + CA*yz.y);
    float diag = sdBox(vec3(dq.x, yz.x, yz.y), vec3(.12, 3.35, .12));
    // v26: verticals and cross beams use their own repetition so they never sit on a cell edge
    vec3 vq = q; vq.z = mod(vq.z + 3., 6.) - 3.;
    float vert = sdBox(vq - vec3(0., 3., 0.), vec3(.12, 3., .12));
    float top = sdBox(vec3(dx, q.y - 6., vq.z), vec3(3.4, .12, .12));
    dd = max(min(min(chord, diag), min(vert, top)), sdRange(s, r2));
    if(dd < d){ d = dd; gMat = 5; }
  }
  // tunnel (4)
  vec2 r4 = envRange(4);
  if(sdRange(s, r4) < 30.){
    vec2 c = vec2(dx, p.y - ty);
    float tube = -(length(vec2(c.x, max(c.y - 1.5, 0.))) - 4.6);
    float portal = sdBox(vec3(dx, p.y - ty - 4., 0.), vec3(30., 8., 1e4));
    dd = max(max(tube, -(-portal)), sdRange(s, r4));
    dd = max(tube, sdRange(s, r4));
    // the hill the tunnel goes into
    float hill = max(p.y - gy - 18., sdRange(s, r4));
    hill = max(hill, -(length(vec2(c.x, max(c.y - 1.5, 0.))) - 4.6));
    dd = min(dd, hill);
    if(dd < d){ d = dd; gMat = 7; }
    vec3 lq = vec3(dx + 4.2, p.y - ty - 3.2, s); lq.z = mod(lq.z, 22.) - 11.;
    float lamp = max(length(lq) - .15, sdRange(s, r4));
    if(lamp < d){ d = lamp; gMat = 8; }
  }
  // rail yards (5): parked wagons, floodlight masts
  vec2 r5 = envRange(5);
  if(sdRange(s, r5) < 20.){
    vec3 q = vec3(dx, p.y - ty, s);
    vec3 wq = q; wq.x = abs(wq.x) - 6.5; float wid = floor(wq.z/17.); wq.z = mod(wq.z, 17.) - 8.5;
    float wag = sdBox(wq - vec3(0., 2., 0.), vec3(1.4, 1.6, 7.6)) - .05;
    if(hash11(wid + sign(q.x)) < .3) wag = 1e9;
    vec3 mq = q; mq.x = abs(mq.x) - 14.; mq.z = mod(mq.z, 70.) - 35.;
    float mast = min(sdCyl(mq - vec3(0., 12., 0.), .3, 12.), sdBox(mq - vec3(0., 24.5, 0.), vec3(1.6, .6, .3)));
    dd = max(min(wag, mast), sdRange(s, r5));
    if(dd < d){ d = dd; gMat = 9; gId = vec3(wid, 0., 0.); }
  }
  return d;
}

// lamp halos (in-scattering in the rain) for repeated lamps: returns glow
float halo(vec3 ro, vec3 rd, float tMax, vec3 lp, float period){
  // nearest lamp cells along the ray
  float g = 0.;
  for(int k=0;k<4;k++){
    float t = 6. + float(k)*14.;
    if(t > tMax) break;
    vec3 p = ro + rd*t;
    float c = floor((-p.z)/period);
    for(int j=0;j<2;j++){
      float sc = (c + float(j) + .5)*period;
      vec3 L = vec3(px(sc) + lp.x, trackY(sc) + lp.y, -sc);
      vec3 oc = L - ro;
      float tc = clamp(dot(oc, rd), 0., tMax);
      float d = length(oc - rd*tc);
      g += exp(-d*1.6)*.6/(1. + tc*.08);
    }
  }
  return g;
}

vec3 shade(vec3 ro, vec3 rd, out float tOut, bool refl){
  float t = .05; bool hit = false;
  int N = refl ? 60 : 170;
  float dl = 1e9;
  for(int i=0;i<170;i++){
    if(i >= N) break;
    float d = map(ro + rd*t);
    dl = d;
    if(d < .001*t + .001){ hit = true; break; }
    t += d*.65;
    if(t > 320.) break;
  }
  // v26: a ray that ran out of steps right next to thin steel counts as a hit (no broken-up beams)
  if(!hit && t < 320. && dl < .03 + .004*t) hit = true;
  tOut = hit ? t : 320.;
  float s0 = uDist;
  vec3 skyC = mix(vec3(.05,.08,.13), vec3(.12,.1,.12), smoothstep(-.1, .3, rd.y)*0.) + vec3(.25,.16,.1)*exp(-max(rd.y, 0.)*8.)*EP(s0, 1., .8, 1.2, .6, .0, 1.4);
  // v11: on the river the rain sometimes clears to a starry sky with a full moon over the water
  float clr = envW(2, s0)*smoothstep(.2, .7, sin(s0*.0013 - 2.));
  if(clr > .01 && rd.y > -.02){
    skyC = mix(skyC, vec3(.02,.035,.08) + vec3(.1,.12,.2)*exp(-max(rd.y, 0.)*6.), clr);
    vec2 sg = floor(vec2(atan(rd.x, -rd.z), rd.y)*240.);
    skyC += vec3(.9,.92,1.)*step(.994, hash12(sg))*smoothstep(.03, .2, rd.y)*clr;
    float m = dot(rd, normalize(vec3(.35, .16, -1.)));
    skyC += vec3(1.,.97,.9)*(smoothstep(.9992, .9994, m)*3. + pow(max(m, 0.), 200.)*.4)*clr;
  }
  if(!hit) return skyC;
  vec3 p = ro + rd*t;
  vec2 e = vec2(.004, 0.);
  vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
  map(p);
  float s = -p.z;
  vec3 c = vec3(0.);
  vec3 amb = vec3(.04,.08,.12)*(.5 + .5*n.y) + vec3(.12,.06,.02)*max(-n.y, 0.);
  if(gMat==3){
    // building: brick/concrete with lit windows
    vec2 fp = abs(n.x) > .5 ? vec2(p.z, p.y) : vec2(p.x, p.y);
    vec2 wc = floor(fp*vec2(.55, .33));
    vec2 wf = fract(fp*vec2(.55, .33));
    float win = step(.2, wf.x)*step(wf.x, .78)*step(.25, wf.y)*step(wf.y, .8);
    float lit = step(.55 - .2*uEnergy, hash12(wc + gId.xy*13.));
    // v60: richer window colours: warm amber, cool white, and the odd neon sign
    float wh = hash12(wc*1.7 + gId.x);
    vec3 warm = wh < .55 ? vec3(1.,.58,.24) : wh < .82 ? vec3(.55,.82,1.) : wh < .92 ? vec3(1.,.25,.6) : vec3(.2,1.,.85);
    vec3 base = mix(vec3(.1,.08,.075), vec3(.12,.12,.13), gId.z);
    // filter the window grid by its screen footprint so distant façades don't alias
    float fw = clamp(t*.012, 0., 1.);
    vec3 em = mix(warm*win*lit, vec3(1.,.72,.45)*.25*(.45 + .2*uEnergy), fw);
    c = base*amb*5. + em*(1.05 + .3*sin(uTime*.3 + wc.x));
    // neon shopfronts along the ground floor
    float gy0 = p.y - (-mix(0., 6., envW(2, s)));
    float shop = smoothstep(2.35, 2.45, gy0)*smoothstep(2.95, 2.85, gy0)*step(.35, hash11(gId.x*7.1 + gId.y))*step(.25, fract(fp.x*.18 + hash11(gId.x)));
    float shopWin = smoothstep(.1, .2, gy0)*smoothstep(2.2, 2.1, gy0)*step(.35, hash11(gId.x*7.1 + gId.y));
    vec3 neon = .55 + .45*cos(6.283*(hash11(gId.x*3.3 + gId.y) + vec3(0., .33, .67)));
    c += (neon*neon*shop*1.3 + vec3(1.,.7,.4)*shopWin*.18)*(1. - fw*.5)*step(n.y, .5);
    if(n.y > .5) c = base*amb*3.;
  } else if(gMat==1 || gMat==4 || gMat==7){
    c = vec3(.12,.12,.13)*amb*3.;
    // v25: wet steel picks up the city glow along its edges
    float rim = pow(1. - max(dot(-rd, n), 0.), 4.);
    c += mix(vec3(.5,.28,.12), vec3(.12,.25,.35), smoothstep(-.2, .5, reflect(rd, n).y))*rim*.35;
  }
  else if(gMat==2) c = vec3(.4,.42,.45)*amb*4. + vec3(1.,.7,.45)*pow(max(dot(reflect(rd, n), normalize(vec3(0., .3, -1.))), 0.), 30.)*.6;
  else if(gMat==5 || gMat==9) c = vec3(.2,.22,.25)*amb*3. + (gMat==5 ? mix(vec3(.6,.3,.12), vec3(.1,.3,.4), smoothstep(-.2, .5, reflect(rd, n).y))*pow(1. - max(dot(-rd, n), 0.), 4.)*.45 : vec3(0.)) + (gMat==9 && p.y - trackY(s) > 23.5 ? vec3(1.,.85,.6)*4. : vec3(0.));
  else if(gMat==8) c = mix(vec3(.9,.95,1.)*3., vec3(1.,.6,.3)*3., envW(4, s));
  else if(gMat==6) c = vec3(.01,.015,.02);
  else {
    // wet asphalt street level with puddles
    c = vec3(.02,.022,.026);
    float puddle = smoothstep(.45, .6, vnoise(p.xz*.15));
    c *= 1. - puddle*.5;
  }
  // v26: sodium lamps on the bridge truss every 12 m light the deck and steel
  float wB = envW(2, s);
  if(wB > .01){
    float lc = (floor(s/12.) + .5)*12.;
    vec3 L = vec3(px(lc), trackY(lc) + 5.6, -lc) - p;
    float ld = length(L); L /= ld;
    c += vec3(1.,.6,.28)*max(dot(n, L), 0.)*.9/(1. + ld*ld*.2)*wB*(gMat==6 ? 0. : 1.);
  }
  // light from the station / yards floodlights / tunnel lamps on nearby surfaces
  float lightZ = EP(s, .0, 1., .1, .1, .4, .8);
  c += vec3(.6,.55,.5)*lightZ*.05*max(n.y, 0.)*smoothstep(25., 0., abs(p.x - px(s)));
  return c;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  vec3 ro;
  mat3 cam = cineCam(uDist, 12., 1.2, ro);
  vec2 uvw = uv;
  // windscreen: beads refract the view slightly
  vec2 bc = uv*14.;
  vec2 bid = floor(bc);
  vec2 bo = hash22(bid) - .5;
  float clr0 = envW(2, uDist)*smoothstep(.2, .7, sin(uDist*.0013 - 2.));
  float bead = smoothstep(.22, .1, length(fract(bc) - .5 - bo*.4))*step(.7, hash12(bid*1.3))*uAtmos*(1. - .85*clr0);
  // sliding drops
  float col_x = floor(uv.x*30.);
  float sl = fract(hash11(col_x)*7. + uTime*(.05 + .1*hash11(col_x*3.)));
  float slide = smoothstep(.02, .0, abs(fract(uv.x*30.) - .5) - .15)*smoothstep(.04, .0, abs(uv.y - (.5 - sl*1.2)))*step(.7, hash11(col_x*5.));
  uvw += (fract(bc) - .5 - bo*.4)*bead*.006;
  vec3 rd = normalize(cam*vec3(uvw, cineFocal(1.35)));

  float t;
  vec3 col = shade(ro, rd, t, false);
  vec3 p = ro + rd*t;
  // reflections on wet streets / water / platforms
  map(p);
  int m = gMat;
  float wetDeck = (m == 1 && p.y > trackY(-p.z) - .05) ? .5 + .45*smoothstep(.4, .65, vnoise(p.xz*.6)) : 0.;
  if(m == 0 || m == 6 || (m == 4 && p.y - trackY(-p.z) < 1.05) || wetDeck > 0.){
    vec2 nn = (vec2(vnoise(p.xz*1.3 + uTime*.3), vnoise(p.xz*1.3 - uTime*.2 + 9.)) - .5)*(m==6 ? .05 : .03);
    vec3 n = normalize(vec3(nn.x, 1., nn.y));
    vec3 rr = reflect(rd, n);
    rr.xz += nn*.5; rr = normalize(rr);
    float t2;
    vec3 rc = shade(p + n*.02, rr, t2, true);
    float fres = .2 + .8*pow(1. - max(dot(-rd, n), 0.), 4.);
    col += rc*fres*(m==6 ? 1.15 : wetDeck > 0. ? wetDeck : .8);
  }
  float s0 = uDist;
  // river bridge: a parallel bridge with a train passing the other way, boats on the river,
  // and now and then fireworks over the far bank
  float wR = envW(2, s0);
  if(wR > .01){
    float ty = trackY(s0);
    float X = px(s0) + 30.;
    if(rd.x > .01){
      float tb = (X - ro.x)/rd.x;
      vec3 pb = ro + rd*tb;
      if(tb < t){
        float yb = pb.y - ty;
        float deck = step(-1., yb)*step(yb, 0.);
        col = mix(col, vec3(.03,.035,.045), deck*wR);
        col += vec3(1.,.75,.45)*step(.85, fract(pb.z*.1))*smoothstep(.15, .0, abs(yb - .1))*.6*wR;
        float head = -s0 - 260. + mod(uTime*38., 700.);
        float zt = pb.z - head;
        if(zt > 0. && zt < 110. && yb > .1 && yb < 3.){
          float car = step(.04, fract(zt/20.));
          float win = step(1.2, yb)*step(yb, 2.2)*step(.15, fract(zt*.5))*step(fract(zt*.5), .85);
          vec3 tc = vec3(.08,.09,.1) + vec3(1.,.92,.78)*win*1.6;
          col = mix(col, tc, car*wR);
        }
      }
    }
    // boats drifting on the river
    if(rd.y < 0.){
      for(int k=0;k<4;k++){
        float fk = float(k);
        float bz = -s0 - 40. - mod(fk*90. + uTime*(2. + fk), 360.);
        vec3 B = vec3(px(-bz) + (hash11(fk) < .5 ? -1. : 1.)*(14. + 20.*hash11(fk*3.)), -5.6, bz);
        float tl = dot(B - ro, rd);
        if(tl < 0. || tl > t + 2.) continue;
        float dd = length(ro + rd*tl - B);
        col += vec3(1.,.55,.25)*(.03/(dd*dd + .03))*.5*wR;
        // reflection streak on the water
        vec3 Br = B - vec3(0., 1.2, 0.);
        float tr = dot(Br - ro, rd);
        vec3 v = ro + rd*tr - Br;
        col += vec3(1.,.55,.25)*exp(-v.x*v.x*30. - v.y*v.y*.8)*.15*wR*step(0., tr);
      }
    }
    // fireworks
    if(t > 300.){
      float cyc = uTime/9.;
      float fi = floor(cyc), ft = fract(cyc);
      if(hash11(fi) > .35){
        vec3 dir = normalize(vec3((hash11(fi*3.) - .5)*1.4, .18 + .15*hash11(fi*7.), -1.));
        dir = normalize(vec3(dir.x, dir.y, dir.z));
        vec3 q = rd - dir;
        float r = length(q);
        float R = .12*sqrt(ft);
        float a = atan(q.y, q.x);
        float sp = smoothstep(.5, 1., cos(a*24.))*exp(-pow((r - R)*90., 2.));
        sp += exp(-pow((r - R*.6)*120., 2.))*smoothstep(.6, 1., cos(a*16. + 1.))*.6;
        vec3 fc = .55 + .45*cos(6.283*(hash11(fi*5.) + vec3(0., .33, .67)));
        col += fc*sp*(1. - ft)*(1. - ft)*2.*wR;
      }
    }
  }
  // fog in the rain
  vec3 fogC = vec3(.06,.08,.1) + vec3(.2,.12,.06)*EP(s0, .5, .3, .5, .2, .0, .6);
  // v25: teal-orange night: sodium city glow low in the haze, cold teal above
  fogC = mix(vec3(.26,.13,.06)*1.1, vec3(.025,.06,.085), smoothstep(-.08, .3, rd.y))*mix(1., .8, clr0) + fogC*.25;
  float fog = 1. - exp(-t*EP(s0, .008, .01, .009, .012, .006, .011)*uAtmos);
  col = mix(col, fogC, fog);
  // lamp halos
  float hl = 0.;
  if(max(envW(1, s0), envW(1, s0 + 60.)) > .01) hl += halo(ro, rd, t, vec3(4.4, 5., 0.), 6.)*.6;
  if(max(envW(2, s0), envW(2, s0 + 60.)) > .01) hl += halo(ro, rd, t, vec3(0., 5.6, 0.), 12.)*.5*envW(2, s0);
  if(max(envW(4, s0), envW(4, s0 + 60.)) > .01) hl += halo(ro, rd, t, vec3(-4.2, 3.2, 0.), 22.);
  if(max(envW(5, s0), envW(5, s0 + 80.)) > .01) hl += halo(ro, rd, t, vec3(14., 24.5, 0.), 70.)*2.;
  hl += halo(ro, rd, t, vec3(9., -6., 0.), 25.)*.5*EP(s0, 1., 0., .0, .5, 0., 0.);
  col += mix(vec3(1.,.7,.4), vec3(.75,.85,1.), envW(1, s0))*hl*.12*uAtmos;
  // rain streaks (three depth layers)
  float rain = 0.;
  for(int k=0;k<3;k++){
    float fk = float(k);
    vec2 q = uv*vec2(60. + fk*35., 3. + fk);
    q.y += uTime*(4. + fk*2.)*(1. + uSpeed*.02);
    q.x += q.y*.12;
    vec2 id = floor(q);
    float h = hash12(id + fk*17.);
    float f = fract(q.y);
    rain += step(.95, h)*smoothstep(.0, .3, f)*smoothstep(1., .6, f)*smoothstep(.25, .0, abs(fract(q.x) - .5 - (h - .5)*.6))*(.22 - fk*.05);
  }
  col += vec3(.6,.7,.8)*rain*uRain*uAtmos*.4*(1. - clr0);
  // windscreen beads catch the city light
  col = mix(col, col*1.2 + vec3(.02,.025,.03), bead*.35);
  col += vec3(.5,.55,.6)*slide*.08*uAtmos;
  // the carriage window frame (dark, soft) for scale
  float fx = smoothstep(.95, .9, abs(uv.x)*uRes.y/uRes.x*2.);
  float fy = smoothstep(.52, .47, abs(uv.y + .02));
  col *= mix(.6, 1., fx*fy);
  col *= .9 + .12*uIntensity + uSurge*.12;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uRain: { value: 1 } });
  let rain = 1;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    rain += (0.8 + a.hat * 0.6 - rain) * Math.min(1, ctx.realDelta * 2);
    u.uRain.value = rain;
  };
  return w;
};
