import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 12 — HAVOC (Bass House / Bass Trap)
// A slow, heavy glide through an underground megastructure of steel and concrete, lit only by
// volumetric lasers in drifting haze. Six connected halls along one path:
//   0 laser cathedral · 1 truss tunnel · 2 monolith array · 3 ring reactor · 4 mirror floor · 5 scaffold tower
// Lasers are analytic lines: each ray finds its closest approach to every beam, so beams read as
// crisp shafts of light through haze, and the same beams light the surrounding surfaces.
// Strobe-free mode keeps every intensity change slow.

const FRAG = /* glsl */ `
uniform float uSweep;   // accumulated laser sweep phase (kicks advance it)
uniform float uFan;     // fan spread
uniform float uGlow;    // smoothed laser intensity

float px(float s){ return 3.*sin(s*.018) + 1.5*sin(s*.045 + 1.); }
float py(float s){ return EP(s, 4.5, 4.2, 3., 5., 2.2, 18.); }
vec3 camPath(float s){ return vec3(px(s), py(s) + .15*sin(s*.07), -s); }
${CINECAM}

int gMat; vec3 gQ;

float sdSeg(vec3 p, vec3 a, vec3 b, float r){
  vec3 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba)/dot(ba, ba), 0., 1.);
  return length(pa - ba*h) - r;
}

float floorY(float s){ return EP(s, 0., 0., 0., -40., 0., -60.); }

float map(vec3 p){
  float s = -p.z;
  vec3 c = camPath(s);
  vec3 q = vec3(p.x - c.x, p.y, -s);
  float d = 1e3; gMat = 0;
  // floor (absent where the halls open into shafts)
  float fl = p.y - floorY(s);
  if(fl < d){ d = fl; gMat = 1; gQ = p; }

  // 0 · laser cathedral: a vaulted hall with columns and rib arches
  vec2 r0 = envRange(0);
  float s0 = sdRange(s, r0);
  if(s0 < 40.){
    float lz = mod(s, 14.) - 7.;
    float x = abs(q.x);
    float hall = 18. - length(vec2(x, max(q.y - 14., 0.)));
    float rib = max(abs(lz) - .6, 17. - length(vec2(x, max(q.y - 14., 0.)))); // arches
    rib = max(rib, 13. - q.y);
    float col = length(vec2(x - 13.5, lz)) - 1.1 + .06*sin(atan(lz, x - 13.5)*16.);
    col = max(col, q.y - 16.);
    float base = sdBox(vec3(x - 13.5, q.y - .6, lz), vec3(1.6, .6, 1.6));
    float t = min(min(hall, rib), min(col, base));
    t = max(t, s0);
    if(t < d){ d = t; gMat = 2; gQ = vec3(x, q.y, lz); }
  }

  // 1 · truss tunnel
  vec2 r1 = envRange(1);
  float s1 = sdRange(s, r1);
  if(s1 < 20.){
    float cell = 6.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float sg = mod(ci, 2.) < 1. ? 1. : -1.;
    vec3 k = vec3(abs(q.x), q.y, lz);
    float t = sdSeg(k, vec3(6., .3, -3.), vec3(6., .3, 3.), .18);           // lower chord
    t = min(t, sdSeg(k, vec3(6., 9.7, -3.), vec3(6., 9.7, 3.), .18));       // upper chord
    t = min(t, sdSeg(k, vec3(6., .3, -3.), vec3(6., 9.7, -3.), .22));       // post
    t = min(t, sdSeg(k, vec3(6., .3, -3.*sg), vec3(6., 9.7, 3.*sg), .12));  // diagonal
    t = min(t, sdSeg(k, vec3(0., 9.7, -3.), vec3(6., 9.7, -3.), .18));      // cross beam
    t = min(t, sdSeg(k, vec3(0., 9.7, -3.*sg), vec3(6., 9.7, 3.*sg), .1));
    t = min(t, sdBox(vec3(k.x - 7.5, k.y - 5., k.z), vec3(.3, 6., 3.2)));  // outer wall
    t = min(t, max(cell*.5 - abs(lz), 0.) + .3);
    t = max(t, s1);
    if(t < d){ d = t; gMat = 3; gQ = k; }
  }

  // 2 · monolith array
  vec2 r2 = envRange(2);
  float s2 = sdRange(s, r2);
  if(s2 < 30.){
    vec2 cs = vec2(9., 12.);
    vec2 g = vec2(q.x, s);
    vec2 id = floor(g/cs);
    vec2 f = g - (id + .5)*cs;
    float h = hash12(id);
    vec2 o = (hash22(id + 3.) - .5)*vec2(4., 5.);
    float H = 6. + 18.*h*h;
    vec3 m = vec3(f.x - o.x, q.y - H*.5, f.y - o.y);
    m.xz *= rot(h*1.2);
    float t = sdBox(m, vec3(.7, H*.5, 2.2 + h)) - .02;
    if(abs(q.x - 0.) < 6. && abs((id.x + .5)*cs.x + o.x) < 7.) t = 1e3;   // keep the path clear
    t = min(t, max(min(cs.x*.5 - abs(f.x), cs.y*.5 - abs(f.y)), 0.) + .3);
    t = max(t, s2);
    if(t < d){ d = t; gMat = 4; gQ = vec3(m.x, q.y, m.z); }
  }

  // 3 · ring reactor: rotating ring sets threaded by the path, over an open pit
  vec2 r3 = envRange(3);
  float s3 = sdRange(s, r3);
  if(s3 < 40.){
    float sk = floor(s/70. + .5)*70.;
    vec3 cc = camPath(sk);
    vec3 k = vec3(p.xy - cc.xy, -(s - sk));
    float t = 1e3;
    for(int i=0;i<3;i++){
      float fi = float(i);
      vec3 kk = k;
      kk.xy *= rot(uSweep*.05*(fi - 1.) + fi);
      kk.yz *= rot(.25*sin(uSweep*.03 + fi*2.)*(fi > 0. ? 1. : 0.));
      float R = 11. + fi*3.5;
      float sec = sdBox2(vec2(length(kk.xy) - R, kk.z), vec2(.5 + fi*.15, 1.4 - fi*.3)) - .05;
      t = min(t, sec);
    }
    t = min(t, max(35. - abs(s - sk), 0.) + .5);
    t = max(t, s3);
    if(t < d){ d = t; gMat = 5; gQ = k; }
  }

  // 4 · mirror floor hall: sparse black pillars, a low slotted ceiling
  vec2 r4 = envRange(4);
  float s4 = sdRange(s, r4);
  if(s4 < 30.){
    float lz = mod(s, 20.) - 10.;
    float x = abs(q.x);
    float pil = sdBox(vec3(x - 12., q.y - 7., lz), vec3(.8, 7., .8));
    float ceil_ = 13. - q.y;
    float t = min(pil, ceil_);
    t = max(t, s4);
    if(t < d){ d = t; gMat = 6; gQ = vec3(x, q.y, lz); }
  }

  // 5 · scaffold tower: a lattice of pipes and platforms, risen through
  vec2 r5 = envRange(5);
  float s5 = sdRange(s, r5);
  if(s5 < 30.){
    vec3 g = vec3(q.x, q.y, s);
    vec3 f = mod(g, 4.) - 2.;
    float pipes = min(min(length(f.xy), length(f.yz)), length(f.xz)) - .07;
    vec3 f2 = vec3(f.x, mod(q.y, 12.) - 6., f.z);
    float plat = sdBox(f2, vec3(2.05, .06, 2.05));
    float hole = step(.8, hash12(floor(g.xz/4.) + floor(q.y/12.)*7.));
    float t = min(pipes, hole > 0. ? plat : 1e3);
    t = max(t, 4.5 - length(vec2(q.x, q.y - py(s))));
    t = max(t, s5);
    if(t < d){ d = t; gMat = 7; gQ = g; }
  }
  return d;
}

// ── lasers: beam anchors every 30 m along the path ──
vec3 envBeamCol(int e, float i){
  vec3 a = pk3(e, vec3(1.,.9,.75), vec3(1.,.12,.08), vec3(1.,.6,.2), vec3(1.,.1,.12), vec3(.75,.85,1.), vec3(1.,.45,.1));
  vec3 b = pk3(e, vec3(1.,.15,.1), vec3(1.,.5,.2), vec3(1.,.95,.85), vec3(.6,.15,1.), vec3(1.,.2,.25), vec3(1.,.15,.1));
  vec3 c = mod(i, 2.) < 1. ? a : b;
  if(e == 0){
    // the cathedral's light show changes colour slowly as you move down the nave
    float ph = uDist*.0011;
    vec3 alt1 = mod(i, 2.) < 1. ? vec3(.2,1.,.45) : vec3(.2,.6,1.);
    vec3 alt2 = mod(i, 2.) < 1. ? vec3(.75,.2,1.) : vec3(1.,.25,.6);
    c = mix(c, alt1, smoothstep(.3, .9, sin(ph)));
    c = mix(c, alt2, smoothstep(.3, .9, sin(ph - 2.5)));
  }
  return c;
}
int envAt(float s){ return envT(s) < .5 ? uEnvA : uEnvB; }

void beam(float sc, int e, float fi, out vec3 o, out vec3 dir){
  float side = mod(fi, 2.)*2. - 1.;
  float a = uSweep*.5 + fi*.55;
  vec3 c = camPath(sc);
  float fs = floorY(sc);
  float fan = uFan;
  if(e == 0){
    // each 30 m bay of the nave has its own rig: side fans, ceiling rain, or a cross-fire down the nave
    float pat = hash11(floor(sc/30.)*3.7);
    if(pat < .45){
      o = vec3(c.x + side*13.5, 16., -sc);
      dir = vec3(-side*(.6 + .4*cos(a)), -.35 - .3*sin(a*1.3)*fan, .6*sin(a*.8)*fan);
    } else if(pat < .75){
      o = vec3(c.x + (fi - 2.)*3.5, 24., -sc + 4.*sin(fi*1.7));
      dir = vec3(.35*sin(a)*fan, -1., .35*cos(a*1.2)*fan);
    } else {
      o = vec3(c.x + side*9., 3. + 2.*fi, -sc);
      dir = vec3(-side*.35*(1. + .5*sin(a)), .08*cos(a*1.4), -1.);
    }
  } else if(e == 1){
    o = vec3(c.x + side*5., 1.5 + 7.*step(1.5, mod(fi, 4.)), -sc);
    dir = vec3(-side*.12*sin(a)*fan, .05*cos(a*1.7), -1.);
  } else if(e == 2){
    o = vec3(c.x + side*(6. + 3.*fi), 30., -sc + 6.*sin(fi));
    dir = vec3(.5*sin(a)*fan, -1., .5*cos(a*1.2)*fan);
  } else if(e == 3){
    float th = fi*1.2566 + uSweep*.2;
    o = vec3(c.x + cos(th)*14., c.y + sin(th)*14., -sc);
    dir = vec3(-cos(th + .6*sin(a)*fan), -sin(th + .6*sin(a)*fan), -.3*cos(a));
  } else if(e == 4){
    o = vec3(c.x + side*12., 1.2 + .5*fi, -sc);
    dir = vec3(-side, 0., .7*sin(a)*fan);
  } else {
    o = vec3(c.x + side*(3. + fi), fs + 2., -sc + 4.*cos(fi*2.));
    dir = vec3(.25*sin(a)*fan, 1., .25*cos(a*1.1)*fan);
  }
  dir = normalize(dir);
}

// glow of all beams seen along a ray segment [0, tMax]
vec3 lasers(vec3 ro, vec3 rd, float tMax, float sRef){
  vec3 acc = vec3(0.);
  float base = floor(sRef/30.);
  int NB = uQuality < 2 ? 4 : 5;
  for(int j=-1;j<3;j++){
    float sc = (base + float(j))*30. + 15.;
    int e = envAt(sc);
    if(envW(e, sc) < .3) continue;
    for(int i=0;i<5;i++){
      if(i >= NB) break;
      float fi = float(i);
      vec3 o, dir;
      beam(sc, e, fi, o, dir);
      vec3 w = ro - o;
      float b = dot(rd, dir);
      float dd = dot(rd, w), ee = dot(dir, w);
      float den = 1. - b*b;
      if(den < 1e-4) continue;
      float t = (b*ee - dd)/den;
      float sb = (ee - b*dd)/den;
      if(t < 0. || t > tMax || sb < 0.) continue;
      vec3 pr = ro + rd*t;
      float dist = length(pr - (o + dir*sb));
      float smoke = .35 + .9*n3(pr*.05 + vec3(0., uTime*.015, 0.));
      vec3 col = envBeamCol(e, fi);
      float fall = exp(-sb*.012);
      acc += col*(.0011/(dist*dist + .0004) + .03*exp(-dist*2.))*smoke*fall;
    }
  }
  return acc*uGlow;
}
// isotropic light from the beams at a point in the haze
vec3 beamGlow(vec3 p, float sRef){
  vec3 acc = vec3(0.);
  float base = floor(sRef/30.);
  for(int j=-1;j<3;j++){
    float sc = (base + float(j))*30. + 15.;
    int e = envAt(sc);
    if(envW(e, sc) < .3) continue;
    for(int i=0;i<5;i++){
      float fi = float(i);
      vec3 o, dir;
      beam(sc, e, fi, o, dir);
      float sb = max(dot(p - o, dir), 0.);
      float dist = length(o + dir*sb - p);
      acc += envBeamCol(e, fi)/(1. + dist*dist*.15)*exp(-sb*.012);
    }
  }
  return acc*uGlow;
}
// light that beams cast on a surface point
vec3 beamLight(vec3 p, vec3 n, float sRef){
  vec3 acc = vec3(0.);
  float base = floor(sRef/30.);
  for(int j=-1;j<3;j++){
    float sc = (base + float(j))*30. + 15.;
    int e = envAt(sc);
    if(envW(e, sc) < .3) continue;
    for(int i=0;i<5;i++){
      float fi = float(i);
      vec3 o, dir;
      beam(sc, e, fi, o, dir);
      float sb = max(dot(p - o, dir), 0.);
      vec3 cp = o + dir*sb;
      vec3 v = cp - p;
      float dist = length(v);
      acc += envBeamCol(e, fi)*max(dot(n, v/dist), 0.)*1.5/(1. + dist*dist*.5)*exp(-sb*.012);
    }
  }
  return acc*uGlow;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  vec3 ro;
  mat3 cam = cineCam(s0, 8., 1., ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.35)));

  float t = .05; bool hit = false;
  int N = uQuality < 2 ? 110 : 150;
  for(int i=0;i<150;i++){
    if(i >= N) break;
    float d = map(ro + rd*t);
    if(d < .0015*t){ hit = true; break; }
    t += d*.8;
    if(t > 160.) break;
  }
  vec3 haze = EP3(s0, vec3(.03,.02,.024), vec3(.03,.012,.012), vec3(.03,.022,.02), vec3(.035,.012,.02), vec3(.016,.018,.03), vec3(.035,.02,.012))*(1. + uBass*.6);
  vec3 col = haze;
  float tm = hit ? t : 160.;
  if(hit){
    vec3 p = ro + rd*t;
    map(p);
    int mat = gMat; vec3 lq = gQ;
    vec2 e = vec2(.003 + .001*t, 0.);
    vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
    float s = -p.z;
    vec3 L = beamLight(p + n*.1, n, s0);
    float fre = pow(1. - max(dot(-rd, n), 0.), 5.);
    vec3 amb = haze*4.*(.5 + .5*n.y) + haze*2.*fre;
    vec3 alb = vec3(.06);
    vec3 em = vec3(0.);
    float refl = .0;
    if(mat == 1){
      vec2 g = abs(fract(p.xz*.25) - .5);
      float seam = smoothstep(.47, .5, max(g.x, g.y));
      alb = vec3(.05,.048,.046)*(.7 + .5*vnoise(p.xz*.7))*(1. - .5*seam);
      refl = mix(.25, 1., envW(4, s));
    } else if(mat == 2){
      alb = vec3(.09,.085,.08)*(.7 + .5*n3(p*.08));
    } else if(mat == 3){
      alb = vec3(.07,.065,.06);
      em = vec3(1.,.15,.08)*smoothstep(.12, .0, abs(lq.y - 9.7))*step(lq.x, 6.3)*.05;
    } else if(mat == 4){
      alb = vec3(.03);
      float strip = smoothstep(.0, .02, abs(fract(lq.y*.25 - uSweep*.05) - .5) - .48);
      em = vec3(1.,.5,.2)*strip*.4*uGlow;
      refl = .6;
    } else if(mat == 5){
      alb = vec3(.16,.15,.15);
      float sp = pow(max(dot(reflect(rd, n), vec3(0., -1., 0.)), 0.), 6.);
      L += vec3(1.,.35,.1)*(max(-n.y, 0.)*.6 + .05) + vec3(1.,.4,.15)*sp*.5;
      float rr = length(lq.xy);
      float lines = smoothstep(.06, .0, abs(fract(rr*.5) - .5) - .45)*0. + smoothstep(.0, .02, abs(fract(atan(lq.y, lq.x)*24./TAU) - .5) - .47);
      em += vec3(1.,.3,.12)*lines*.5*uGlow;
      float run = pow(.5 + .5*sin(atan(lq.y, lq.x)*6. - uSweep), 8.);
      em = vec3(1.,.12,.1)*run*smoothstep(.3, .0, abs(abs(lq.z) - .9))*.4*uGlow;
    } else if(mat == 6){
      alb = vec3(.04);
      float slot = smoothstep(.04, .0, abs(fract(p.z*.1) - .5) - .03)*step(12.9, lq.y)*step(lq.x, 9.);
      em = vec3(.8,.85,1.)*slot*.6;
    } else if(mat == 7){
      alb = vec3(.12,.1,.08);
      // sodium work lamps under some platforms light the lattice from below
      float under = step(n.y, -.5)*step(.6, hash12(floor(lq.xz/4.) + floor(lq.y/12.)));
      em = vec3(1.,.6,.25)*under*.9;
      L += vec3(1.,.55,.25)*(.12 + .1*max(n.y, 0.));
    }
    vec3 c = alb*(L*6. + amb) + em + L*fre*.4;
    if(refl > 0.){
      // polished surfaces mirror the beams and the haze
      vec3 rf = reflect(rd, n);
      vec3 rl = lasers(p + n*.05, rf, 80., s0);
      c += (rl*.8 + haze)*mix(.04, 1., fre)*refl;
    }
    col = c;
  }
  // haze in front of surfaces, lit by the beams
  float fog = 1. - exp(-tm*.016*uAtmos);
  col = mix(col, haze*(1.4 + 2.*uEnergy), fog);
  // in-scattering: haze around the beams glows with their light
  {
    vec3 sc = vec3(0.);
    float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    float tl = min(tm, 90.);
    for(int k=0;k<6;k++){
      float tt = (float(k) + jit)/6.*tl;
      vec3 pp = ro + rd*tt;
      float dens = .5 + n3(pp*.04 + vec3(0., uTime*.01, 0.));
      sc += beamGlow(pp, s0)*dens;
    }
    col += sc*tl/6.*.0035*uAtmos*(1. + uEnergy*.5);
  }
  col += lasers(ro, rd, tm, s0)*(.85 + uIntensity*.25);
  col *= .95 + .1*uIntensity;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uSweep: { value: 0 }, uFan: { value: 0.5 }, uGlow: { value: 1 } });
  let sweep = 0, fan = 0.5, glow = 1;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    const sf = ctx.strobeFree ? 1 : 0;
    const dt = Math.min(ctx.realDelta, 0.1);
    // kicks advance the sweep in steps → choreographed fan formations
    sweep += dt * (0.35 + a.kick * (sf ? 0.8 : 2.2) + a.drop * 1.2);
    fan += (0.4 + a.kick * 0.4 + a.build * 0.4 + a.drop * 0.3 - fan) * Math.min(1, dt * 4);
    const target = 0.75 + a.bass * 0.35 + a.kick * (sf ? 0.05 : 0.3) + a.drop * 0.4;
    glow += (target - glow) * Math.min(1, dt * (sf ? 1.5 : 8));
    u.uSweep.value = sweep;
    u.uFan.value = fan;
    u.uGlow.value = glow;
  };
  return w;
};
