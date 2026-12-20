import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 03 — MALFUNCTION (Glitch Hop / Neuro)
// A digital universe that keeps reconstructing itself around the visitor. Everything is built
// from matte blocks; structures ahead are still scattered and settle into place as you arrive.
//   0 assembly line · 1 server canyon · 2 fractal nave · 3 voxel sea · 4 lattice void · 5 data core
// The glitch is structural, not a screen effect: transients displace blocks which snap back,
// kicks run light along thin data traces, drops rebuild the world into the next structure.

const FRAG = /* glsl */ `
uniform float uGlitch;   // decaying displacement from transients
uniform float uTrace;    // accumulated trace phase

float px(float s){ return 5.*sin(s*.009) + 2.*sin(s*.023 + 1.); }
float py(float s){ return EP(s, 5., 6., 6., 7., 6., 6.); }
vec3 camPath(float s){ return vec3(px(s), py(s), -s); }
${CINECAM}

int gMat; vec3 gQ; float gId;
vec3 gRd = vec3(0.);   // ray direction while marching (zero for normals / AO)
int envAt(float s){ return envT(s) < .5 ? uEnvA : uEnvB; }

// blocks ahead are scattered and settle as the camera arrives
float settle(float sc, float h){
  float ahead = sc - uDist;
  return smoothstep(45., 140., ahead)*(h - .3)*28. + uGlitch*step(.93, fract(h*13.7))*3.;
}

float columnH(int e, vec2 cc, float h){
  float s = -cc.y;
  float x = abs(cc.x - px(s));
  if(e == 0){
    if(x < 8.) return -1. + step(.8, h)*1.;
    return 4. + 34.*pow(vnoise(cc*.07), 2.)*smoothstep(8., 14., x) + h*4.;
  }
  if(e == 1){
    if(x < 6.) return -2.;
    return 8. + (x - 6.)*2.5 + h*6. + 20.*vnoise(cc*.05);
  }
  // 3 · voxel sea, quantised swell
  float w = 1.6*sin(cc.x*.18 + uTime*.6) + 1.2*sin(cc.y*.13 - uTime*.45 + cc.x*.05) + .8*sin((cc.x + cc.y)*.31 + uTime*.9);
  return floor(w*2.)*.5 - 1.;
}

float menger(vec3 p){
  float d = sdBox(p, vec3(15.));
  float sc = 1.;
  for(int m=0;m<3;m++){
    vec3 a = mod(p*sc, 2.) - 1.;
    sc *= 3.;
    vec3 r = abs(1. - 3.*abs(a));
    float da = max(r.x, r.y), db = max(r.y, r.z), dc = max(r.z, r.x);
    float c = (min(da, min(db, dc)) - 1.)/sc;
    d = max(d, c);
  }
  return d;
}

float map(vec3 p){
  float s = -p.z;
  vec3 c = camPath(s);
  vec3 q = p - c;
  float d = 1e3; gMat = 0;

  // voxel columns (assembly line, server canyon, voxel sea)
  float sv = min(min(sdRange(s, envRange(0)), sdRange(s, envRange(1))), sdRange(s, envRange(3)));
  if(sv < 10.){
    float cs = 2.;
    vec2 id = floor(p.xz/cs);
    vec2 f = p.xz - (id + .5)*cs;
    vec2 cc = (id + .5)*cs;
    float sc = -cc.y;
    int e = envAt(sc);
    float h = hash12(id);
    float H = (e == 0 || e == 1 || e == 3) ? columnH(e, cc, h) : -60.;
    if(sdRange(sc, envRange(e)) > 0.) H = -60.;
    float off = e == 3 ? 0. : settle(sc, h);
    float top = H + off;
    float bot = -40. + off;
    float b = sdBox(vec3(f.x, p.y - (top + bot)*.5, f.y), vec3(cs*.47, (top - bot)*.5, cs*.47)) - .02;
    // never step past the cell: exact exit distance along the primary ray
    if(dot(gRd, gRd) > 0.){
      vec2 rxz = gRd.xz;
      vec2 tx = (sign(rxz)*cs*.5 - f)/(rxz + sign(rxz)*1e-5 + 1e-7);
      b = min(b, max(min(tx.x, tx.y), 0.) + .03);
    } else {
      b = min(b, max(cs*.5 - max(abs(f.x), abs(f.y)), 0.) + .05);
    }
    // well above every column of this environment: the vertical gap is a safe step
    float maxH = e == 3 ? 3. : e == 0 ? 75. : 150.;
    if(p.y > maxH) b = max(b, p.y - maxH);
    if(b < d){ d = b; gMat = 1; gQ = vec3(f.x, p.y - top, f.y); gId = h; }
  }

  // 3 · voxel sea landmarks: huge render-cubes hovering over the swell, slowly turning
  vec2 r3 = envRange(3);
  float s3 = sdRange(s, r3);
  if(s3 < 20.){
    float cell = 70.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float h = hash11(ci*5.3 + 1.);
    float side = hash11(ci*2.1) < .5 ? -1. : 1.;
    float sz = 2.5 + 4.5*h;
    vec3 k = vec3(q.x - side*(13. + 16.*h), p.y - (9. + 9.*hash11(ci*9.7)), lz);
    k.y += .8*sin(uTime*.4 + h*6.);
    k.xz *= rot(uTime*.07*(h - .4) + h*3.);
    k.xy *= rot(.5 + h);
    float t = sdBox(k, vec3(sz)) - .04;
    // some cubes are hollow frames
    if(h > .55) t = max(t, -min(min(sdBox(k, vec3(sz*.8, sz*.8, sz*2.)), sdBox(k, vec3(sz*2., sz*.8, sz*.8))), sdBox(k, vec3(sz*.8, sz*2., sz*.8))));
    t = min(t, max(cell*.5 - abs(lz), 0.) + .5);
    t = max(t, s3);
    if(t < d){ d = t; gMat = 6; gQ = k/sz; gId = h; }
  }

  // 2 · fractal nave: a Menger cathedral with the path carved through it
  vec2 r2 = envRange(2);
  float s2 = sdRange(s, r2);
  if(s2 < 20.){
    vec3 m = vec3(q.x, q.y - 16., mod(s, 72.) - 36.)/2.4;
    float t = menger(m)*2.4;
    t = max(t, -sdBox(vec3(q.x, q.y - 4., 0.), vec3(5.5, 7., 1e3)));
    t = max(t, s2);
    if(t < d){ d = t; gMat = 2; gQ = m; }
  }

  // 4 · lattice void: floating blocks on a loose grid
  vec2 r4 = envRange(4);
  float s4 = sdRange(s, r4);
  if(s4 < 20.){
    vec3 cs = vec3(10.);
    vec3 g = vec3(q.x, p.y, s);
    vec3 id = floor(g/cs);
    vec3 f = g - (id + .5)*cs;
    float h = hash13(id);
    vec3 o = (hash33(id) - .5)*4.;
    float sz = .6 + 2.2*h*h;
    vec3 k = f - o;
    k.y -= settle((id.z + .5)*cs.z, h)*.4;
    k.xz *= rot(h*6. + uTime*.05*(h - .5));
    float t = sdBox(k, vec3(sz)) - .03;
    if(h < .35 || length(vec2(q.x, q.y - py(s))) < 4.) t = max(t, 2.);
    t = min(t, max(min(min(cs.x*.5 - abs(f.x), cs.y*.5 - abs(f.y)), cs.z*.5 - abs(f.z)), 0.) + .1);
    t = max(t, s4);
    if(t < d){ d = t; gMat = 3; gQ = k; gId = h; }
  }

  // 5 · data core: monoliths built of slabs that shift and re-align
  vec2 r5 = envRange(5);
  float s5 = sdRange(s, r5);
  if(s5 < 20.){
    float cell = 16.;
    float ci = floor(s/cell);
    float lz = s - (ci + .5)*cell;
    float side = q.x < 0. ? -1. : 1.;
    float h = hash12(vec2(ci, side));
    float slab = floor(p.y/2.5);
    float sh = hash12(vec2(ci*3. + side, slab));
    float shift = (sh - .5)*(1.5 + uGlitch*3.)*step(.6, sh) + settle((ci + .5)*cell, sh)*.3;
    vec3 m = vec3(abs(q.x) - 7. - 3.*h - shift, mod(p.y, 2.5) - 1.25, lz);
    float t = sdBox(m, vec3(1.6, 1.15, 4.5));
    t = max(t, p.y - (24. + 30.*h));
    t = min(t, p.y + 1.);   // floor
    t = min(t, max(cell*.5 - abs(lz), 0.) + .2);
    t = min(t, max(1.25 - abs(mod(p.y, 2.5) - 1.25), 0.) + .15);
    t = max(t, s5);
    if(t < d){ d = t; gMat = 4; gQ = vec3(m.x, p.y, lz); gId = h; }
  }
  return d;
}

`;

const FRAG_MAIN = /* glsl */ `
void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  vec3 ro;
  mat3 cam = cineCam(s0, 10., 1.2, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.4)));

  // palette per environment: pale render-void for the open worlds, dark for the interiors
  vec3 fogC = EP3(s0, vec3(.62,.66,.66), vec3(.42,.46,.47), vec3(.05,.06,.065), vec3(.03,.06,.07), vec3(.015,.02,.022), vec3(.04,.05,.055));
  vec3 sky = fogC*(1.05 + .1*rd.y);
  // voxel sea: night render-sky, a pixelated sun with scanlines, a glowing horizon
  float w3s = envW(3, s0);
  vec3 green0 = vec3(.25,1.,.55);
  if(w3s > .01){
    float tod = s0*.0009;
    vec3 vs = mix(mix(vec3(.2,.05,.2), vec3(.03,.1,.12), .5 + .5*sin(tod*1.3)), vec3(.0,.008,.04), smoothstep(0., .4, rd.y));
    vec2 sp = vec2(atan(rd.x, -rd.z) + .25*sin(tod), rd.y - .13);
    vec2 pq = floor(sp*70.)/70.;
    float sun = step(length(pq), .17);
    sun *= mix(1., step(.45, fract(pq.y*28. - uTime*.3)), step(pq.y, .02));
    vec3 sunC = mix(vec3(1.,.22,.42), mix(vec3(1.,.8,.3), green0, .5 + .5*sin(tod*1.7)), smoothstep(-.12, .17, pq.y));
    vs += sunC*sun*1.5;
    vs += mix(vec3(.1,.55,.4), vec3(.6,.15,.4), .5 + .5*sin(tod*1.3))*exp(-abs(rd.y - .01)*12.)*.45;
    // faint pixel stars
    vec2 sg = floor(vec2(atan(rd.x, -rd.z), rd.y)*120.);
    vs += vec3(.6,1.,.8)*step(.996, hash12(sg))*smoothstep(.05, .3, rd.y)*.6;
    sky = mix(sky, vs, w3s);
  }
  vec3 col = sky;
  float fd = EP(s0, .012, .016, .016, .006, .015, .012)*uAtmos;

  float t = .05; bool hit = false;
  int N = uQuality < 2 ? 130 : 170;
  gRd = rd;
  for(int i=0;i<170;i++){
    if(i >= N) break;
    float d = map(ro + rd*t);
    if(d < min(.0012*t, .015)){ hit = true; break; }
    t += d*.85;
    if(t > 260.) break;
  }
  vec3 green = vec3(.25,1.,.55), red = vec3(1.,.2,.28);
  gRd = vec3(0.);
  if(hit){
    vec3 p = ro + rd*t;
    map(p);
    int mat = gMat; vec3 lq = gQ; float id = gId;
    vec2 e = vec2(.002 + .0006*t, 0.);
    vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
    float s = -p.z;
    float ao = clamp(map(p + n*.8)/.8, 0., 1.)*.6 + .4*clamp(map(p + n*3.)/3., 0., 1.);
    vec3 L = normalize(vec3(.4, .8, -.3));
    float dif = max(dot(n, L), 0.);
    float skyL = .5 + .5*n.y;
    float dark = envW(2, s) + envW(4, s) + envW(5, s);
    vec3 alb = vec3(.62,.64,.64);
    vec3 em = vec3(0.);
    float trace = 0.;
    if(mat == 1){
      alb = mix(vec3(.66,.68,.68), vec3(.5,.52,.53), step(.6, id));
      alb = mix(alb, vec3(.09,.11,.15)*(1. + .6*step(.0, lq.y + .3)*n.y), envW(3, s));
      // data traces: thin lines on the faces that light up as pulses pass
      float line = smoothstep(.0, .015, abs(fract(lq.y*.25 + id*3.) - .5) - .48)*(1. - abs(n.y));
      float pulse = pow(.5 + .5*sin(s*.15 - uTrace*2. + id*6.), 12.);
      em += green*line*(.08 + pulse*.8)*step(.5, fract(id*7.));
      if(id > .985) em += red*(.6 + .4*sin(uTime*2. + id*40.))*(1. - abs(n.y))*.6;
      // voxel sea: crests glow, data swells roll toward you, rare red error pixels
      float w3 = envW(3, s);
      if(w3 > .01){
        float top = smoothstep(.5, .9, n.y);
        float crest = smoothstep(.2, 1.6, p.y);
        float swell = pow(.5 + .5*sin(s*.06 + p.x*.02 - uTrace*1.4), 14.);
        vec3 hc = mix(green, vec3(.2,.7,1.), .5 + .5*sin(s*.004 + p.x*.01));
        em += (hc*(crest*.55 + swell*.9) + red*step(.996, id)*1.5)*top*w3;
        // pixel grid lines on top faces
        vec2 gl = abs(fract(p.xz*.5) - .5);
        em += hc*.3*smoothstep(.46, .5, max(gl.x, gl.y))*top*w3;
      }
    } else if(mat == 2){
      alb = vec3(.55,.56,.57);
      float k = smoothstep(.0, .02, abs(fract(lq.y*.333) - .5) - .48);
      em += green*k*.15*pow(.5 + .5*sin(lq.z*.4 - uTrace), 8.);
    } else if(mat == 3){
      alb = mix(vec3(.6), vec3(.2,.21,.22), step(.7, id));
      float sz = .6 + 2.2*id*id;
      vec3 a = abs(lq) - sz;
      // light only along the edges of the faces
      float edge = 1. - smoothstep(.0, .06, min(min(max(abs(a.x), abs(a.y)), max(abs(a.y), abs(a.z))), max(abs(a.z), abs(a.x))));
      em += mix(green, red, step(.92, id))*edge*.5*pow(.5 + .5*sin(id*40. + uTrace), 4.);
    } else if(mat == 6){ // hovering render-cubes: dark glass, glowing edges and a scan line
      alb = vec3(.05,.07,.08);
      vec3 a = abs(lq) - 1.;
      float edge = 1. - smoothstep(.0, .05, min(min(max(abs(a.x), abs(a.y)), max(abs(a.y), abs(a.z))), max(abs(a.z), abs(a.x))));
      vec3 ec = mix(green, vec3(.3,.7,1.), id);
      ec = mix(ec, red, step(.85, id));
      em += ec*edge*(1.2 + uSurge);
      em += ec*.5*smoothstep(.04, .0, abs(fract(lq.y*.5 - uTime*.2) - .5))*(1. - abs(n.y));
    } else if(mat == 4){
      alb = vec3(.4,.41,.42);
      float seam = smoothstep(.06, .0, abs(abs(lq.x) - 1.6));
      float lit = step(.5, hash12(vec2(floor(p.y/2.5), floor(lq.z))));
      float gap = smoothstep(.95, 1.1, abs(mod(p.y, 2.5) - 1.25));
      em += green*.6*lit*gap*pow(.5 + .5*sin(p.y*.2 + uTrace*1.5), 4.)*(1. - abs(n.y));
      em += red*.18*step(.97, hash12(vec2(floor(p.y/2.5), id*50.)))*(1. - abs(n.y));
    }
    // light: soft overhead render light in the open worlds, cool key + glow in the dark ones
    vec3 key = mix(vec3(1.,.98,.95)*.9, vec3(.6,.75,.8)*.6, clamp(dark, 0., 1.));
    vec3 amb = mix(fogC*1.2, vec3(.05,.07,.07), clamp(dark, 0., 1.));
    col = alb*(key*dif*(.5 + .5*ao) + amb*skyL*ao) + em*(1. + uEnergy + uSurge);
    // v25: glossy voxel tops mirror the pixel sun and the glowing horizon
    float w3r = envW(3, s);
    if(w3r > .01 && n.y > .5){
      vec3 r = reflect(rd, n);
      float tod = s0*.0009;
      vec3 sd = normalize(vec3(sin(.25*sin(tod)), .13, -1.));
      float fr = .05 + .6*pow(1. - max(dot(-rd, n), 0.), 4.);
      vec3 refl = vec3(1.,.3,.5)*(pow(max(dot(r, sd), 0.), 8.)*1.1 + pow(max(dot(r, sd), 0.), 60.)*2.) + mix(vec3(.1,.55,.4), vec3(.6,.15,.4), .5 + .5*sin(tod*1.3))*exp(-abs(r.y)*8.)*.5;
      col += refl*fr*w3r*ao;
    }
    col = mix(col, sky, 1. - exp(-t*fd));
  }
  // horizon glow in the dark worlds so silhouettes read
  float dk = envW(2, s0) + envW(4, s0) + envW(5, s0);
  col += vec3(.08,.2,.14)*exp(-abs(rd.y)*6.)*dk*.25*(hit ? 1. - exp(-t*.02) : 1.);
  col *= .95 + .1*uIntensity;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG + FRAG_MAIN, { uGlitch: { value: 0 }, uTrace: { value: 0 } });
  let glitch = 0, trace = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    const dt = Math.min(ctx.realDelta, 0.1);
    const hit = (a.snare + a.hat * 0.5) * (ctx.strobeFree ? 0.3 : 1);
    glitch = Math.max(glitch * Math.exp(-dt * 6), hit);
    trace += dt * (0.5 + a.kick * 3);
    u.uGlitch.value = glitch;
    u.uTrace.value = trace;
  };
  return w;
};
