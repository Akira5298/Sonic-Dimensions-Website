import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 09 — ANNIHILATION (Dubstep / Riddim)
// A continuous descent down an immense industrial shaft that keeps transforming. Six levels,
// physically connected as the visitor sinks through them:
//   0 gear hall · 1 piston works · 2 pipe galleries · 3 the forge · 4 reactor core · 5 the abyss
// The path drops steadily (the camera looks down into what comes next); bass turns the gears and
// drives the pistons, energy deepens the furnace light, drops plunge into the next level.

const FRAG = /* glsl */ `
uniform float uGear;    // accumulated gear rotation
uniform float uPump;    // accumulated piston phase

float c_x(float s);
float px(float s){ return 2.5*sin(s*.021) + 1.2*sin(s*.053 + 2.); }
float py(float s){ return -s*.32 + 1.5*sin(s*.03); }
vec3 camPath(float s){ return vec3(px(s), py(s), -s); }
float c_x(float s){ return px(s); }
float x_of(vec3 p){ return abs(p.x - px(-p.z)) - 9.; }
${CINECAM}

int gMat; vec3 gQ; float gId;

float sdCyl(vec3 p, float r, float h){ vec2 d = vec2(length(p.xz) - r, abs(p.y) - h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }

float gear(vec3 p, float R, float ang, float teeth){
  // gear in the yz plane, axis along x
  vec2 g = p.yz*mat2(cos(ang), -sin(ang), sin(ang), cos(ang));
  float r = length(g);
  float a = atan(g.y, g.x);
  float tooth = smoothstep(.15, .35, abs(fract(a/TAU*teeth) - .5))*.9;
  float disk = max(abs(p.x) - .45, r - R - tooth);
  float hub = max(abs(p.x) - .9, r - R*.22);
  float holes = R*.55;
  float spokeCut = length(vec2(r - holes, 0.)) - R*.2;
  float sa = mod(a + TAU/12., TAU/6.) - TAU/12.;
  vec2 hc = vec2(cos(sa), sin(sa))*r - vec2(holes, 0.);
  disk = max(disk, -(length(hc) - R*.18));
  return min(disk, hub);
}

float map(vec3 p){
  float s = -p.z;
  vec3 c = camPath(s);
  vec3 q = p - c;
  float x = abs(q.x);
  float d = 1e3; gMat = 0;

  // shaft walls (levels 0–3), panelled with buttresses
  float wW = EP(s, 12., 11., 9.5, 13., 15., 80.);
  float wall = wW - x;
  float lzB = mod(s, 12.) - 6.;
  float butt = sdBox(vec3(x - wW + .6, 0., lzB), vec3(1.2, 1e3, .8));
  wall = min(wall, butt);
  float inAbyss = sdRange(s, envRange(5));
  wall = max(wall, -inAbyss - 20.);
  if(wall < d){ d = wall; gMat = 1; gQ = vec3(x, q.y, s); }

  // 0 · gears turning in the walls
  vec2 r0 = envRange(0);
  if(sdRange(s, r0) < 20.){
    float cell = 22.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float side = q.x < 0. ? -1. : 1.;
    float h = hash12(vec2(ci, side));
    float R = 5. + 3.5*h;
    float yc = (h - .5)*10.;
    float dir = mod(ci + (side > 0. ? 1. : 0.), 2.) < 1. ? 1. : -1.;
    vec3 gp = vec3(x - wW + 1.4, q.y - yc, lz);
    float g = gear(gp, R, uGear*dir/R*6. + h*6., floor(10. + R*2.));
    // a second, smaller meshing gear
    float R2 = R*.5;
    vec3 gp2 = vec3(x - wW + 2.4, q.y - yc - (R + R2)*.72, lz - (R + R2)*.66);
    g = min(g, gear(gp2, R2, -uGear*dir/R2*6. + .2, floor(10. + R2*2.)));
    g = max(g, sdRange(s, r0));
    g = min(g, max(cell*.5 - abs(lz), 0.) + .4);
    if(g < d){ d = g; gMat = 2; gQ = gp; gId = h; }
  }

  // 1 · pistons driving in and out of the walls
  vec2 r1 = envRange(1);
  if(sdRange(s, r1) < 20.){
    vec2 cs = vec2(7., 6.);
    vec2 g = vec2(s, q.y + s*.32);   // stay fixed to the wall as we sink
    vec2 id = floor(g/cs);
    vec2 f = g - (id + .5)*cs;
    float side = q.x < 0. ? -1. : 1.;
    float h = hash12(id + side*17.);
    float ph = uPump + h*TAU;
    float ext = (1.5 + 3.*h)*(.5 + .5*sin(ph));
    float xh = wW - ext;
    vec3 pp = vec3(x - xh, f.y, f.x);
    float rod = max(length(pp.yz) - .45, max(-(x - xh), x - wW));
    float head = sdBox(pp - vec3(-.6, 0., 0.), vec3(.6, 1.4, 1.4)) - .08;
    float sleeve = max(length(pp.yz) - 1.2, max(-(x - wW + 1.2), x - wW));
    float t = min(min(rod, head), sleeve);
    if(h < .4) t = 1e3;
    t = max(t, sdRange(s, r1));
    t = min(t, max(min(cs.x*.5 - abs(f.x), cs.y*.5 - abs(f.y)), 0.) + .4);
    if(t < d){ d = t; gMat = 3; gQ = pp; gId = h; }
    // cross beams with hazard stripes, spanning the shaft above and below the path
    float bc = 26.;
    float bi = floor(s/bc);
    float zc = (bi + .5)*bc;
    float yc = py(zc) + (mod(bi, 2.) < 1. ? 6.5 : -7.5) + 2.*hash11(bi);
    vec3 bq = vec3(q.x + c.x - px(zc), p.y - yc, s - zc);
    float beam = sdBox(bq, vec3(wW, .9, .9)) - .05;
    // flywheel hub on some beams
    float hb = hash11(bi*3.1);
    if(hb > .5){ vec3 fq = bq - vec3((hb - .75)*10., 0., 0.); beam = min(beam, max(length(fq.yz) - 2.6, abs(fq.x) - .5)); }
    beam = max(beam, sdRange(s, r1));
    beam = min(beam, max(bc*.5 - abs(s - zc), 0.) + .5);
    if(beam < d){ d = beam; gMat = 8; gQ = bq; gId = hb; }
  }

  // 2 · pipe galleries: bundles along the walls, cross pipes spanning the shaft
  vec2 r2 = envRange(2);
  if(sdRange(s, r2) < 20.){
    vec2 cs = vec2(1.1, 1.1);
    vec2 w = vec2(x - wW + 2.2, q.y + s*.32);
    vec2 id = floor(w/cs);
    vec2 f = w - (id + .5)*cs;
    float rr = .22 + .22*hash12(id + 3.);
    float bun = length(f) - rr;
    float lzf = mod(s + hash12(id)*5., 5.) - 2.5;
    bun = min(bun, max(length(f) - rr - .08, abs(lzf) - .12));
    if(hash12(id + 9.) < .3) bun = max(bun, .3);
    bun = max(bun, abs(w.x) - 2.);
    bun = min(bun, max(cs.x*.5 - abs(f.x), 0.) + .2);
    // cross pipes
    float cell = 15.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float yb = (hash11(ci*3.1) - .5)*16.;
    if(abs(yb) < 4.) yb += 8.*sign(yb + .01);
    float cross_ = length(vec2(q.y - yb, lz)) - (1. + hash11(ci)*.8);
    float flange = max(length(vec2(q.y - yb, lz)) - (1.5 + hash11(ci)*.8), abs(mod(q.x, 4.) - 2.) - .2);
    cross_ = min(cross_, flange);
    cross_ = min(cross_, max(cell*.5 - abs(lz), 0.) + .4);
    float t = min(bun, cross_);
    t = max(t, sdRange(s, r2));
    if(t < d){ d = t; gMat = 4; gQ = vec3(f, lz); gId = hash12(id); }
  }

  // 3 · the forge: molten channels in stepped floors below, crucibles on chains
  vec2 r3 = envRange(3);
  if(sdRange(s, r3) < 30.){
    float lv = 14.;
    float yl = mod(q.y + s*.32, lv);  // terraces fixed in the world
    float terr = max(yl - lv*.5 - .5, -(yl - lv*.5 + 1.5));
    float ledge = max(terr, x - (wW - 3.5)*0. - 1e3);
    float shelf = max(abs(yl - lv*.5) - .6, wW - 4.5 - x);
    float t = shelf;
    float cell = 26.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float hc = hash11(ci*1.7);
    vec3 cp = vec3(q.x - (hc - .5)*10., q.y + 6. + 3.*hc - (s - ci*cell)*0., lz);
    float cru = max(sdCyl(cp, 2.4, 1.6), -sdCyl(cp - vec3(0., .4, 0.), 2., 1.6));
    cru = min(cru, max(length(cp.xz) - .12, -cp.y));
    cru = max(cru, -inAbyss - 1e3);
    t = min(t, cru);
    t = min(t, max(cell*.5 - abs(lz), 0.) + .4);
    t = max(t, sdRange(s, r3));
    if(t < d){ d = t; gMat = 5; gQ = vec3(x, yl, lz); gId = step(.0, cru - shelf); }
  }

  // 4 · reactor hall: walls of vertical fuel rods glowing Cherenkov blue
  vec2 r4 = envRange(4);
  if(sdRange(s, r4) < 30.){
    vec2 cs = vec2(2.4, 2.4);
    vec2 w = vec2(x - 9., s);
    vec2 id = floor(w/cs);
    vec2 f = w - (id + .5)*cs;
    float rod = length(f) - .55;
    rod = max(rod, -(w.x + .2));          // rods only from x = 9 outward
    float cage = max(abs(mod(p.y, 12.) - 6.) - .25, -(x - 8.5));  // grating floors every 12 m
    cage = max(cage, abs(f.x) - 1.3);
    float t = min(rod, cage);
    t = min(t, max(cs.y*.5 - abs(f.y), 0.) + .2);
    t = max(t, sdRange(s, r4));
    if(t < d){ d = t; gMat = 6; gQ = vec3(f, p.y); gId = step(rod, cage); }
  }

  // 5 · the abyss: colossal pylons vanishing into the deep
  vec2 r5 = envRange(5);
  if(sdRange(s, r5) < 40.){
    float cell = 60.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float side = mod(ci, 2.) < 1. ? 1. : -1.;
    float h = hash11(ci*5.3);
    vec3 pp = vec3(q.x - side*(26. + 20.*h), p.y, lz);
    float py_ = sdBox(pp, vec3(4. + 3.*h, 1e3, 4. + 3.*h));
    // horizontal girders between pylons
    float gy = mod(p.y, 40.) - 20.;
    float gird = sdBox(vec3(q.x - side*(13. + 10.*h), gy, lz), vec3(13. + 10.*h, 1., 1.2));
    float t = min(py_, gird);
    t = min(t, max(cell*.5 - abs(lz), 0.) + .5);
    t = max(t, sdRange(s, r5));
    if(t < d){ d = t; gMat = 7; gQ = pp; }
  }
  return d;
}
`;

const FRAG_MAIN = /* glsl */ `
vec3 heat(float k){ return mix(vec3(1.,.25,.03), vec3(1.,.75,.35), k); }

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  vec3 ro;
  mat3 cam = cineCam(s0, 10., 1., ro);
  // the shaft is viewed turned 90 degrees: pistons pound from above and below, beams stand upright
  vec3 rd = normalize(cam*vec3(vec2(-uv.y, uv.x), cineFocal(1.3)));

  float t = .05; bool hit = false;
  int N = uQuality < 2 ? 110 : 150;
  for(int i=0;i<150;i++){
    if(i >= N) break;
    float d = map(ro + rd*t);
    if(d < .0015*t){ hit = true; break; }
    t += d*.75;
    if(t > 220.) break;
  }
  // depth colour of the shaft: furnace light far below
  vec3 deepC = EP3(s0, vec3(.09,.05,.03), vec3(.3,.11,.035), vec3(.06,.06,.05), vec3(.3,.08,.015), vec3(.04,.1,.16), vec3(.35,.05,.02));
  float down = smoothstep(.2, -.9, rd.y);
  vec3 bg = deepC*(.1 + 1.6*down*down)*(1. + uEnergy*.6 + uSurge);
  vec3 col = bg;
  float glowE = .8 + .6*uEnergy + uSurge*.8*(1. - .6*uStrobeFree);
  if(hit){
    vec3 p = ro + rd*t;
    map(p);
    int mat = gMat; vec3 lq = gQ; float id = gId;
    vec2 e = vec2(.003 + .0008*t, 0.);
    vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
    float s = -p.z;
    vec3 q = p - camPath(s);
    // lighting: warm work lamps travel down the walls with us; furnace light from below; cold top light
    vec3 lampP = camPath(s0 + 8.) + vec3(0., 4., 0.);
    vec3 lv = lampP - p; float ld = length(lv); lv /= ld;
    float lamp = max(dot(n, lv), 0.)*22./(1. + ld*ld*.08);
    vec3 below = heat(.2)*max(-n.y, 0.)*EP(s, .25, .25, .2, 1.1, .1, .5)*glowE;
    vec3 top = vec3(.35,.5,.9)*max(n.y*.8 + .2, 0.)*.9; // v25: cold steel light from above
    // sconce lamps on every buttress, at fixed world heights
    float wWs = EP(s, 12., 11., 9.5, 13., 15., 80.);
    vec3 sc = vec3(c_x(s) + sign(q.x)*(wWs - 1.6), floor(p.y/9. + .5)*9., -((floor(s/12.) + .5)*12.));
    vec3 sv = sc - p; float sdd = length(sv); sv /= sdd;
    float scon = max(dot(n, sv), 0.)*6./(1. + sdd*sdd*.12)*EP(s, 1., 1., 1., .6, .3, 0.);
    float ao = clamp(map(p + n*1.2)/1.2, 0., 1.);
    vec3 alb = vec3(.2,.19,.18);
    vec3 em = vec3(0.);
    float rust = n3(p*.05)*.6 + n3(p*.3)*.4;
    if(mat == 1){
      vec2 pn = abs(fract(vec2(lq.z/4., lq.y/3.)) - .5);
      float seam = smoothstep(.47, .5, max(pn.x, pn.y));
      alb = mix(vec3(.16,.15,.14), vec3(.22,.12,.07), smoothstep(.5, .75, rust))*(1. - seam*.6);
      // hazard light slits at intervals
      float slit = smoothstep(.0, .02, abs(fract(lq.y*.08 + .5) - .5) - .48)*step(lq.x, EP(s, 12., 11., 9.5, 13., 15., 80.) - .05);
      em = heat(.4)*slit*.3*glowE*EP(s, 1., 1., 1., 1.5, 0., .5);
    } else if(mat == 2){
      alb = mix(vec3(.3,.28,.25), vec3(.35,.2,.1), smoothstep(.45, .8, rust));
      float edge = smoothstep(.2, .0, abs(n.x)) ;
      em = heat(.6)*edge*.05*glowE;
    } else if(mat == 3){
      alb = vec3(.16,.15,.15)*(.8 + .4*rust);
      // head face: dark steel with a glowing rim
      float face = step(abs(lq.x + 1.2), .1);
      float rim = smoothstep(.15, .0, 1.35 - max(abs(lq.y), abs(lq.z)))*step(lq.x, -.5);
      em += heat(.35)*rim*.5*glowE;
      float chrome = step(length(lq.yz), .46);
      alb = mix(alb, vec3(.6), chrome);
      float hot = smoothstep(.6, .0, abs(lq.x + .6))*step(length(lq.yz), 1.5);
      float ext = .5 + .5*sin(uPump + id*TAU);
      // heads glow white-hot as they slam home; a ring of lights on every sleeve
      em += heat(.3 + .5*ext)*hot*(.08 + 1.4*pow(ext, 6.))*glowE;
      float ring = smoothstep(.08, .0, abs(length(lq.yz) - 1.25));
      em += vec3(1.,.5,.1)*ring*.25*step(.6, fract(id*7.));
    } else if(mat == 4){
      vec3 pc = mix(vec3(.2,.19,.18), vec3(.26,.14,.08), step(.6, id));
      pc = mix(pc, vec3(.35,.28,.1), step(.92, id));
      alb = pc*(.8 + .4*rust);
      alb *= .85 + .3*smoothstep(.0, .2, abs(fract(lq.z*.25) - .5) - .3);
    } else if(mat == 5){
      alb = vec3(.12,.1,.09);
      // molten channels along the terrace edges and inside the crucibles
      float molten = smoothstep(.3, .0, abs(lq.y - 7.) - .45)*step(.5, n.y)*(1. - id);
      float cru = id*smoothstep(.0, .5, n.y)*step(lq.y, 9.);
      float flow = .6 + .4*n3(vec3(p.xz*.1, uTime*.05));
      em = heat(flow)*(molten*2.5 + cru*3.)*glowE;
      below *= 2.;
    } else if(mat == 6){
      // fuel rods: cold blue-white light pulsing upward
      float band = pow(.5 + .5*sin(p.y*.25 + uTime*1.2 + uPump + hash12(floor(vec2(x_of(p), s)/2.4))*6.), 6.);
      float isRod = id;
      alb = vec3(.12,.14,.17);
      float clad = smoothstep(.0, .05, abs(fract(p.y*.5) - .5) - .44);
      em = vec3(.3,.6,1.)*isRod*(.12 + band*1.1)*(1. - clad*.7)*glowE;
      below = vec3(.3,.6,1.)*.5*(1. - isRod);
    } else if(mat == 8){
      // beams: hazard stripes, rivets, a beacon blinking underneath
      float stripe = step(.5, fract((lq.x + lq.y)*.35));
      alb = mix(vec3(.55,.42,.06), vec3(.05), stripe)*(.7 + .3*rust);
      if(length(lq.yz) < 2.7 && abs(lq.x - (id - .75)*10.) < .6) alb = vec3(.25,.24,.23);
      float bl = step(.5, fract(uTime*.8 + id*3.))*smoothstep(.5, .0, length(vec2(mod(lq.x, 8.) - 4., lq.z)))*step(lq.y, -.85);
      em = vec3(1.,.1,.05)*bl*3.;
    } else if(mat == 7){
      alb = vec3(.1,.09,.09);
      em = vec3(1.,.2,.06)*smoothstep(.0, .03, abs(fract(p.y*.05) - .5) - .48)*.4*glowE;
    }
    vec3 lampC = vec3(.8,.82,.95); // v25: neutral-cold work light so the furnace glow reads hot against steel
    float spc = pow(max(dot(reflect(rd, n), lv), 0.), 24.)*lamp*.15;
    col = alb*(lampC*(lamp + scon)*ao + below + top*ao + deepC*.4) + em + lampC*spc*ao;
    // v25: metal edges catch the cold top light
    col += vec3(.4,.55,.9)*pow(max(dot(reflect(rd, n), vec3(0., 1., 0.)), 0.), 16.)*.25*ao*(.4 + .6*smoothstep(.4, .7, rust));
    // depth haze
    float fd = EP(s, .02, .022, .02, .025, .018, .012)*uAtmos*.7;
    col = mix(col, bg, 1. - exp(-t*fd));
  }
  // visible sconce bulbs (small soft glows on the walls ahead)
  {
    float sb = floor(s0/12.);
    for(int k=0;k<4;k++){
      float sk = (sb + float(k) + .5)*12.;
      float wWs = EP(sk, 12., 11., 9.5, 13., 15., 80.)*(1. - envW(5, sk));
      if(wWs < 1.) continue;
      for(int sd=0; sd<2; sd++){
        float sg = sd == 0 ? -1. : 1.;
        for(int lv=-1; lv<2; lv++){
          vec3 L = vec3(c_x(sk) + sg*(wWs - 1.6), floor(ro.y/9. + .5)*9. + float(lv)*9., -sk);
          vec3 v = L - ro; float tl = dot(v, rd);
          if(tl < 0. || (hit && tl > t + .5)) continue;
          float dd = length(v - rd*tl);
          col += vec3(1.,.72,.42)*(.0016/(dd*dd + .0012))*exp(-tl*.02)*EP(sk, 1., 1., 1., .6, .3, 0.);
        }
      }
    }
  }
  // Cherenkov glow hanging in the reactor hall
  col += vec3(.2,.45,1.)*.05*envW(4, s0 + 10.)*glowE*uAtmos;
  // forge heat glow & embers drifting up (soft, few)
  float wF = envW(3, s0 + 10.);
  if(wF > .01){
    col += heat(.3)*down*.08*wF*glowE;
  }
  // v25: haze lit by the work lamp ahead, and embers rising through the shaft
  {
    vec3 lp = camPath(s0 + 8.) + vec3(0., 4., 0.);
    vec3 v = lp - ro; float tl = max(dot(v, rd), 0.);
    if(!hit || tl < t){ float dd = length(v - rd*tl); col += vec3(1.,.7,.4)*.05/(dd*.25 + .1)*.12*uAtmos; }
    for(int i=0;i<2;i++){
      float fi = float(i);
      vec2 g = uv*(9. + fi*7.) + vec2(sin(uTime*.7 + fi)*.4, -uTime*(1.2 + fi*.4));
      vec2 gi = floor(g); vec2 f = fract(g) - .5 - (hash22(gi + fi*9.) - .5)*.6;
      float e = step(.9, hash12(gi*1.7 + fi))*smoothstep(.06, .0, length(f));
      col += heat(.5)*e*(.8 - fi*.3)*(.6 + .6*sin(uTime*6. + gi.x));
    }
  }
  col *= .95 + .1*uIntensity;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG + FRAG_MAIN, { uGear: { value: 0 }, uPump: { value: 0 } });
  let gear = 0, pump = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    const dt = Math.min(ctx.realDelta, 0.1);
    gear += dt * (0.25 + a.bass * 1.2 + a.sub * 0.6 + a.drop * 0.8);
    pump += dt * (0.8 + a.kick * 4 + a.bass * 1.5);
    u.uGear.value = gear;
    u.uPump.value = pump;
  };
  return w;
};
