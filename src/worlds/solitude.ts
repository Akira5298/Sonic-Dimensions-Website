import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 06 — SOLITUDE (Lo-fi Hip Hop / Chill Beats)
// A peaceful evening walk home through rainy Japanese streets. Raymarched SDF streets with
// warm shopfronts, paper lanterns, vending machines, overhead wires, a level crossing, café
// interiors behind rain-streaked glass and a canal; wet asphalt reflections (secondary march),
// light halos in the drizzle and falling rain layers.
//   0 shopping street · 1 back alley · 2 rail crossing · 3 café windows · 4 riverside · 5 almost home

const FRAG = /* glsl */ `
uniform float uWarm;

float px(float s){ return .8*sin(s*.05) + .4*sin(s*.13); }
vec3 camPath(float s){ return vec3(px(s) + .3, 1.6 + sin(s*3.2)*.018, -s); }
${CINECAM}

int gMat; vec3 gId;

// street half-width per environment
float halfW(float s){ return EP(s, 4., 1.9, 4.5, 4.2, 3., 3.2); }

float sdCapS(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba)/dot(ba, ba), 0., 1.); return length(pa - ba*h) - r; }
float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  float W = halfW(s);
  gMat = 0;
  float d = p.y;
  float dd;
  float wRiv = envW(4, s);
  // canal on the left at the riverside
  if(wRiv > .5 && dx < -W){ d = p.y + 2.2; gMat = 9; }

  // buildings both sides (not on the canal side, not at the crossing)
  float wCross = envW(2, s);
  vec3 q = vec3(dx, p.y, p.z);
  float side = sign(q.x);
  float ax = abs(q.x);
  float cw = EP(s, 5., 4., 7., 6., 6., 8.);
  float id = floor(q.z/cw);
  float lz = q.z - (id + .5)*cw;
  float h1 = hash11(id*3.7 + side*11.);
  float H = EP(s, 7., 9., 6., 6.5, 5., 6.) + 4.*h1;
  bool skip = (wRiv > .5 && side < 0.) || (wCross > .5 && abs(fract(s/60.) - .5) < .15);
  if(!skip){
    dd = sdBox(vec3(ax - W - 4., p.y - H*.5, lz), vec3(4., H*.5, cw*.5 - .05));
    if(dd < d){ d = dd; gMat = 1; gId = vec3(id, side, h1); }
    // awnings / eaves
    dd = sdBox(vec3(ax - W - .5, p.y - 2.7 - .2*(ax - W), lz), vec3(.6, .04, cw*.5 - .1));
    if(dd < d){ d = dd; gMat = 2; gId = vec3(id, side, h1); }
  }
  d = min(d, max(cw*.5 - abs(lz), 0.) + .3);
  // arcade roof (0)
  vec2 r0 = envRange(0);
  if(sdRange(s, r0) < 4.){
    vec3 rq = vec3(dx, p.y - 6.2 - .4*cos(dx/W*1.4), 0.);
    dd = max(sdBox(rq, vec3(W + .5, .05, 1e3)), sdRange(s, r0));
    if(dd < d){ d = dd; gMat = 3; }
  }
  // paper lanterns hanging along the shopping street and café street
  float wl = envW(0, s) + envW(3, s)*.5;
  if(wl > .5){
    vec3 lq = vec3(ax - W + .4, p.y - 2.35, s); lq.z = mod(lq.z, 2.5) - 1.25;
    dd = length(lq*vec3(1., .75, 1.)) - .2;
    if(dd < d){ d = dd; gMat = 4; gId = vec3(floor(s/2.5), side, 0.); }
  }
  // vending machines in the alley and at home
  float wv = envW(1, s) + envW(5, s);
  if(wv > .5){
    vec3 vq = vec3(ax - W + .4, p.y - .9, s); float vid = floor(vq.z/9.); vq.z = mod(vq.z, 9.) - 4.5;
    dd = sdBox(vq, vec3(.35, .9, .5));
    if(hash11(vid + side*3.) < .45) dd = 1e9;
    if(dd < d){ d = dd; gMat = 5; gId = vec3(vid, side, hash11(vid*7. + side)); }
  }
  // almost home: bicycles leaning by the doors
  if(envW(5, s) > .5){
    vec3 bq = vec3(ax - W + .55, p.y, s); float bid = floor(bq.z/13.); bq.z = mod(bq.z, 13.) - 6.5;
    if(hash11(bid*2.3 + side) > .5){
      bq.xy *= rot(.12);
      vec3 wq = bq - vec3(0., .34, 0.);
      float wh = min(sdTorus(vec3(wq.x, wq.y, wq.z - .55).yxz, vec2(.32, .02)), sdTorus(vec3(wq.x, wq.y, wq.z + .55).yxz, vec2(.32, .02)));
      float fr = min(sdCapS(bq, vec3(0., .34, -.55), vec3(0., .75, .1), .025), sdCapS(bq, vec3(0., .75, .1), vec3(0., .34, .55), .025));
      fr = min(fr, sdCapS(bq, vec3(0., .75, .1), vec3(0., .95, .5), .02));
      fr = min(fr, sdCapS(bq, vec3(-.25, .98, .5), vec3(.25, .98, .5), .02));
      dd = min(wh, fr);
      if(dd < d){ d = dd; gMat = 6; }
    }
  }
  // level crossing (2): barriers, signal posts, rails across the road
  vec2 r2 = envRange(2);
  if(sdRange(s, r2) < 10.){
    float cs = (floor(s/60.) + .5)*60.;
    vec3 cq = vec3(dx, p.y, s - cs);
    float post = sdBox(vec3(ax - W + .3, p.y - 1.7, cq.z - 3.5*side), vec3(.07, 1.7, .07));
    float lamp = length(vec3(ax - W + .3, p.y - 2.9, cq.z - 3.5*side) - vec3(0., 0., 0.)) - .14;
    float bar = sdBox(vec3(cq.x + W*.0, p.y - 1.05, cq.z - 3.3*side), vec3(W*.8, .04, .04));
    float rails = sdBox(vec3(0., p.y - .04, abs(cq.z) - .7), vec3(1e3, .05, .04));
    dd = max(min(min(post, bar), rails), sdRange(s, r2));
    if(dd < d){ d = dd; gMat = 6; }
    lamp = max(lamp, sdRange(s, r2));
    if(lamp < d){ d = lamp; gMat = 7; gId = vec3(side, 0., 0.); }
  }
  // riverside railing and trees (4)
  vec2 r4 = envRange(4);
  if(sdRange(s, r4) < 10.){
    vec3 rq = vec3(dx + W, p.y - .5, s); rq.z = mod(rq.z, 2.) - 1.;
    float rail = min(sdBox(rq, vec3(.03, .5, .03)), sdBox(vec3(dx + W, p.y - 1., 0.), vec3(.03, .03, 1e3)));
    vec3 tq = vec3(dx + W + 1.2, p.y, s); float tid = floor(tq.z/8.); tq.z = mod(tq.z, 8.) - 4.;
    float trunk = max(length(tq.xz) - .15, p.y - 3.);
    float crown = length((tq - vec3(0., 3.8, 0.))*vec3(1., 1.4, 1.)) - 2.2 - .4*vnoise(p.xz*2. + p.y);
    dd = max(min(rail, trunk), sdRange(s, r4));
    if(dd < d){ d = dd; gMat = 6; }
    crown = max(crown, sdRange(s, r4));
    if(crown < d){ d = crown; gMat = 8; }
  }
  // utility poles (everywhere but the arcade)
  if(envW(0, s) < .5){
    vec3 pq = vec3(ax - W - .2, p.y, s); pq.z = mod(pq.z, 18.) - 9.;
    dd = max(length(pq.xz) - .13, p.y - 8.);
    dd = min(dd, sdBox(pq - vec3(0., 7.3, 0.), vec3(.6, .05, .05)));
    if(dd < d){ d = dd; gMat = 6; }
  }
  return d;
}

vec3 shade(vec3 ro, vec3 rd, out float tOut, bool refl){
  float t = .02; bool hit = false;
  int N = refl ? 60 : 160;
  for(int i=0;i<160;i++){
    if(i >= N) break;
    float d = map(ro + rd*t);
    if(d < .0007*t + .0007){ hit = true; break; }
    t += d*.7;
    if(t > 140.) break;
  }
  tOut = hit ? t : 140.;
  vec3 skyC = vec3(.035,.04,.065) + vec3(.12,.08,.07)*exp(-max(rd.y, 0.)*5.);
  if(!hit) return skyC;
  vec3 p = ro + rd*t;
  vec2 e = vec2(.002, 0.);
  vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
  map(p);
  float s = -p.z;
  float dx = p.x - px(s);
  vec3 amb = vec3(.05,.055,.08)*(.6 + .4*n.y);
  vec3 c;
  // warm spill from shopfronts / windows onto nearby surfaces
  vec3 spill = vec3(1.,.6,.3)*.08*(1. + uWarm*.5)*smoothstep(3., 0., p.y);
  if(gMat==1){
    // façades: ground-floor shopfront (lit or shuttered), upper windows
    float side = gId.y;
    vec2 f = vec2(p.z*side, p.y);
    vec3 wall = mix(vec3(.16,.15,.14), vec3(.22,.2,.18), gId.z)*(.8 + .2*vnoise(f*3.));
    c = wall*amb*3.;
    float facing = abs(n.x);
    if(facing > .5){
      float shop = step(p.y, 2.5)*step(.3, p.y);
      float isLit = step(.25, gId.z);
      float cafe = envW(3, s);
      vec3 shopC = gId.z < .55 ? vec3(1.,.55,.22) : gId.z < .7 ? vec3(1.,.35,.55) : gId.z < .8 ? vec3(.45,1.,.7) : vec3(.6,.85,1.); // v25: more varied shop light
      // shutter ribs vs glowing glass
      float rib = .5 + .5*step(.5, fract(p.y*10.));
      // glass bays with mullions, an interior that falls off with height, shelves and noren
      float bay = fract(p.z*.8);
      float mull = step(.06, bay)*step(bay, .94)*step(.4, p.y)*step(p.y, 2.35);
      float shelf = .75 + .25*step(.5, fract(p.y*3.2 + hash11(floor(p.z*.8))*.5));
      float noren = step(2., p.y)*step(.3, hash11(floor(p.z*.8) + gId.x))*step(.5, fract(p.z*4.));
      vec3 inside = shopC*(.55 + cafe*.8)*mix(1., .55, smoothstep(.5, 2.3, p.y))*shelf*(.85 + .3*vnoise(vec2(p.z*3., p.y*5.)));
      inside = mix(inside, vec3(.5,.08,.06)*(.6 + .4*shopC), noren*.85);
      vec3 front = isLit > .5 ? mix(vec3(.05,.045,.04), inside, mull) : vec3(.12,.12,.13)*rib*amb*3.;
      // café interiors: warm, with silhouettes of tables and pendant lamps
      if(cafe > .5 && isLit > .5){
        float pend = smoothstep(.15, .0, length(vec2(fract(p.z*.5) - .5, p.y - 2.1)));
        float table = step(abs(p.y - .8), .05) + step(abs(fract(p.z*.5) - .5), .03)*step(p.y, .8);
        front = vec3(1.,.6,.3)*(1.1 + uWarm) + vec3(1.,.8,.5)*pend*3.;
        front *= 1. - table*.7;
      }
      c = mix(c, front, shop*facing);
      // upper floor windows
      float fu = abs(n.x) > .5 ? p.z : p.x;
      vec2 wf = fract(vec2(fu*.6, (p.y - 3.)*.45));
      vec2 wid = floor(vec2(fu*.6, (p.y - 3.)*.45));
      float win = step(p.y, 2.6) < .5 ? step(.2, wf.x)*step(wf.x, .8)*step(.25, wf.y)*step(wf.y, .75) : 0.;
      float wl = step(.6, hash12(wid + gId.x*7.));
      c += vec3(1.,.72,.45)*win*wl*.7*facing;
      // vertical signs
      float sg = step(.3, hash11(gId.x*9. + side));
      float su = abs(fract(p.z*side/6.) - .2);
      if(sg > .5 && su < .06 && p.y > 3. && p.y < 7.){
        float sk = hash11(gId.x*4.);
        vec3 sc = sk < .35 ? vec3(1.,.2,.35) : sk < .7 ? vec3(.2,.9,1.) : vec3(1.,.7,.2);
        float glyph = step(.45, hash12(floor(vec2(su*40., p.y*3.)) + gId.x));
        c = mix(c, sc*(.8 + .8*glyph), .9);
      }
    }
  } else if(gMat==2) c = vec3(.1,.08,.07)*amb*3. + spill*.2;
  else if(gMat==3) c = vec3(.15,.16,.18)*amb*2. + vec3(1.,.95,.85)*.25*step(.85, fract(p.z*.25));
  else if(gMat==4){
    float rr = hash11(gId.x + gId.y*3.);
    c = mix(vec3(1.,.3,.12), vec3(1.,.8,.5), step(.7, rr))*(1.6 + uWarm*.8);
    c *= .8 + .2*step(.5, fract(p.y*8.));
  } else if(gMat==5){
    float front = step(.5, abs(n.x));
    vec3 vc = mix(vec3(.9,.95,1.), vec3(1.,.4,.35), step(.6, gId.z));
    c = mix(vec3(.2,.22,.25)*amb*3., vc*1.6*(.6 + .4*step(.3, fract(p.y*3.)))*(.7 + .3*step(abs(fract(p.z*4.) - .5), .35)), front);
  } else if(gMat==6) c = vec3(.15,.15,.16)*amb*3. + spill*.3;
  else if(gMat==7){
    float blink = step(.5, fract(uTime*.9 + (gId.x > 0. ? .5 : 0.)));
    c = vec3(1.,.08,.04)*(.2 + 2.5*blink);
  } else if(gMat==8) c = mix(vec3(.15,.05,.08), vec3(.35,.12,.18), vnoise(p.xz*3. + p.y))*amb*4. + vec3(.12,.04,.06);
  else if(gMat==9) c = vec3(.005,.008,.012);
  else {
    // wet asphalt, gutters, manholes
    vec2 g = p.xz;
    c = vec3(.025,.025,.028)*(.8 + .4*vnoise(g*2.));
    float line = smoothstep(.04, .0, abs(abs(dx) - halfW(s) + .35))*.4;
    c += vec3(.5,.5,.45)*line*amb*4.;
    // painted crossing markings
    float cs = abs(fract(s/60.) - .5)*60.;
    if(envW(2, s) > .5 && cs < 2.2) c += vec3(.25)*step(.5, fract(dx*1.2))*amb*4.;
    c += spill*.4;
  }
  c += spill*.3*step(.5, n.y);
  return c;
}

float halo(vec3 ro, vec3 rd, float tMax, float X, float Y, float period, float sideMask){
  float g = 0.;
  float c0 = floor(uDist/period);
  for(int k=0;k<6;k++){
    float sc = (c0 + float(k) + .5)*period;
    for(int j=0;j<2;j++){
      float side = j==0 ? -1. : 1.;
      if(sideMask != 0. && side != sideMask) continue;
      vec3 L = vec3(px(sc) + side*(halfW(sc) - X), Y, -sc);
      vec3 oc = L - ro;
      float tc = clamp(dot(oc, rd), 0., tMax);
      float d = length(oc - rd*tc);
      g += exp(-d*4.)*.7/(1. + tc*.15);
    }
  }
  return g;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  vec3 ro;
  mat3 cam = cineCam(uDist, 4., .5, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.45)));
  float t;
  vec3 col = shade(ro, rd, t, false);
  vec3 p = ro + rd*t;
  map(p);
  int m = gMat;
  if((m == 0 || m == 9) && p.y < .05){
    float puddle = smoothstep(.4, .65, vnoise(p.xz*.6));
    vec2 rip = vec2(0.);
    for(int k=0;k<2;k++){
      vec2 cell = floor(p.xz*3. + float(k)*.5);
      vec2 f = fract(p.xz*3. + float(k)*.5) - .5;
      float ph = fract(uTime*.8 + hash12(cell));
      float r = length(f);
      rip += f/max(r, 1e-3)*sin((r - ph*.5)*60.)*exp(-r*8.)*(1. - ph)*.15;
    }
    vec3 n = normalize(vec3(rip.x + (vnoise(p.xz*4.) - .5)*.08*(1. - puddle), 1., rip.y));
    vec3 rr = reflect(rd, n);
    float t2;
    vec3 rc = shade(p + n*.01, rr, t2, true);
    float fres = .15 + .85*pow(1. - max(dot(-rd, n), 0.), 4.);
    col += rc*fres*mix(.45, 1., max(puddle, m==9 ? 1. : 0.));
  }
  float s0 = uDist;
  vec3 fogC = vec3(.05,.055,.08) + vec3(.1,.06,.04)*EP(s0, 1., .5, .6, 1., .4, .6);
  // v25: neon spill in the rain haze: magenta on one side, cyan on the other, sodium low down
  fogC += mix(vec3(.16,.03,.12), vec3(.02,.12,.16), smoothstep(-.4, .4, rd.x))*smoothstep(.6, .0, abs(rd.y - .05))*.45;
  fogC += vec3(.12,.06,.02)*smoothstep(.1, -.1, rd.y)*.2;
  col = mix(col, fogC, 1. - exp(-t*.025*uAtmos));
  // halos: lanterns, vending machines, crossing lamps, street lamps
  float hl = 0.;
  hl += halo(ro, rd, t, .4, 2.35, 2.5, 0.)*(envW(0, s0) + .5*envW(3, s0));
  hl += halo(ro, rd, t, .2, 7.3, 18., 1.)*(1. - envW(0, s0))*.5;
  hl += halo(ro, rd, t, .4, 1.2, 9., 0.)*(envW(1, s0) + envW(5, s0))*.6;
  col += vec3(1.,.62,.35)*hl*.16*uAtmos;
  // rain
  float rain = 0.;
  for(int k=0;k<3;k++){
    float fk = float(k);
    vec2 q = uv*vec2(70. + fk*40., 2.5 + fk);
    q.y += uTime*(3.5 + fk*1.5);
    q.x += q.y*.05;
    vec2 id = floor(q);
    float h = hash12(id + fk*17.);
    float f = fract(q.y);
    rain += step(.94, h)*smoothstep(.0, .3, f)*smoothstep(1., .6, f)*smoothstep(.2, .0, abs(fract(q.x) - .5 - (h - .5)*.6))*(.2 - fk*.05);
  }
  // almost home: the weather drifts; now and then the rain softens into falling snow
  float snow = envW(5, s0)*smoothstep(.35, .8, sin(s0*.0014 - 1.5));
  col += vec3(.55,.6,.7)*rain*uAtmos*.35*(1. + uHat*.5)*(1. - snow);
  if(snow > .01){
    for(int k=0;k<3;k++){
      float fk = float(k);
      float sc = 9. + fk*7.;
      vec2 g = uv*sc + vec2(sin(uTime*.3 + fk)*.8 + uTime*.15, uTime*(.5 + fk*.25));
      vec2 gi = floor(g);
      vec2 o = hash22(gi + fk*9.) - .5;
      float fl = step(.6, hash12(gi + fk*3.))*smoothstep(.09 - fk*.02, .0, length(fract(g) - .5 - o*.6 - vec2(.12*sin(uTime + gi.y), 0.)));
      col += vec3(.85,.88,.95)*fl*(.7 - fk*.15)*snow*uAtmos;
    }
    // snow settles: a pale dusting on ground and roofs facing up
    col = mix(col, col + vec3(.12,.13,.16), snow*.5*smoothstep(-.2, -.6, rd.y)*(1. - exp(-t*.1)));
  }
  col *= .92 + .1*uIntensity + uSurge*.06;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uWarm: { value: 0 } });
  let warm = 0;
  w.onFrame = (ctx, u) => {
    warm += (ctx.audio.melody - warm) * Math.min(1, ctx.realDelta * 0.8);
    u.uWarm.value = warm;
  };
  return w;
};
