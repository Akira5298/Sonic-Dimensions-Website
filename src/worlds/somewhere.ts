import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 10 — SOMEWHERE (Midwest Emo / Dreamcore)
// An endless, slow walk through places you half remember. Raymarched SDF environments with
// soft shadows and an analog film treatment (gate weave, halation, faded blacks, light leaks):
//   0 empty suburb · 1 endless field · 2 school corridor · 3 country road · 4 impossible place · 5 above the clouds
// Each environment occupies a stretch of the path; the next one is physically ahead of you —
// you walk into the school building through its doorway, or step off the road onto the clouds.

const FRAG = /* glsl */ `
uniform float uOpen;    // door light (melody)
uniform float uShift;   // drop: reality shift

float px(float s){ return 1.2*sin(s*.012) + .6*sin(s*.031); }
vec3 camPath(float s){
  float bob = sin(s*2.4)*.025; // a gentle walking rhythm, not a shake
  return vec3(px(s), 1.62 + bob + .35*envW(5, s), -s);
}
${CINECAM}

int gMat; vec3 gId;
vec3 SUN;

vec3 sky(vec3 rd){
  float s = uDist;
  float y = max(rd.y, 0.);
  vec3 hor = EP3(s, vec3(1.,.84,.64), vec3(.93,.91,.86), vec3(.95,.95,.92), vec3(1.05,.78,.55), vec3(1.,.82,.86), vec3(1.1,.78,.62));
  vec3 zen = EP3(s, vec3(.38,.58,.88), vec3(.32,.58,.95), vec3(.45,.65,.92), vec3(.35,.45,.8), vec3(.55,.6,.95), vec3(.25,.42,.9));
  float gold = envW(1, s)*(.5 + .5*sin(uDist*.0016 + 1.2));
  hor = mix(hor, vec3(1.08,.8,.58), gold*.85);
  zen = mix(zen, vec3(.25,.45,.9), envW(1, s)*.6);
  vec3 c = mix(hor, zen, pow(y, EP(s, .6, .3, .6, .6, .6, .4)));
  float sd = max(dot(rd, SUN), 0.);
  c += vec3(1.,.9,.7)*pow(sd, 12.)*.35 + vec3(1.,.95,.85)*pow(sd, 300.)*2.;
  vec2 cp = rd.xz/(rd.y + .12) + vec2(0., -uDist*.01);
  float cl = smoothstep(.55, .85, fbm2(cp*.1 + uTime*.003));
  // v25: clouds catch warm light on the sun side
  vec3 clc = mix(vec3(.82,.84,.95), vec3(1.08,.9,.75), pow(sd, 2.));
  c = mix(c, clc, cl*.6*smoothstep(0., .15, rd.y));
  // deeper blue overhead, warm glow low around the sun
  c = mix(c, c*vec3(.62,.8,1.12), smoothstep(.02, .45, y));
  c += vec3(1.,.6,.3)*pow(sd, 4.)*.22*smoothstep(.35, .0, y);
  return c;
}

float door(vec3 p){
  float frame = sdBox(p, vec3(.55, 1.05, .06));
  return max(frame, -sdBox(p, vec3(.45, .95, .2)));
}
float house(vec3 p, float h){
  float b = sdBox(p - vec3(0., 1.3, 0.), vec3(3.2, 1.3, 2.8));
  vec3 q = p - vec3(0., 2.6, 0.);
  float roof = max(abs(q.x)*.7 + q.y - 1.7, abs(q.z) - 3.);
  roof = max(roof, -q.y);
  float chim = sdBox(p - vec3(1.5, 3.6, .8), vec3(.25, .7, .25));
  return min(min(b, roof), chim);
}
float cloudGround(vec3 p){
  return p.y + .6 - 1.4*fbm2(p.xz*.025 + vec2(0., uTime*.004)) - .25*vnoise(p.xz*.25);
}
float sdCap(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba)/dot(ba, ba), 0., 1.); return length(pa - ba*h) - r; }
float hills(vec2 xz){
  float dx = abs(xz.x - px(-xz.y));
  return smoothstep(6., 40., dx)*(6.*vnoise(xz*.02) + 2.*vnoise(xz*.07));
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  gMat = 0;
  // ground (varies per environment)
  float w3 = envW(3, s), w5 = envW(5, s), w1 = envW(1, s);
  float d = p.y - hills(p.xz)*(w3 + w1);
  if(w5 > .5){ d = cloudGround(p); gMat = 7; }
  float dd;

  // 0 · suburb: houses, poles, trees
  vec2 r0 = envRange(0);
  if(sdRange(s, r0) < 20.){
    vec3 q = vec3(dx, p.y, p.z);
    float id = floor(q.z/16. + .5); q.z -= id*16.;
    float side = sign(q.x);
    q.x = abs(q.x) - 13.;
    float zs = -(id*16.);
    if(sdRange(zs, r0) < 0.){
      dd = house(q, hash11(id + side*7.));
      if(dd < d){ d = dd; gMat = 3; gId = vec3(id, side, hash11(id + side*7.)); }
      vec3 tq = vec3(abs(dx) - 7.5, p.y, p.z); float tid = floor(tq.z/16.); tq.z -= tid*16. + 8.;
      if(hash11(tid + 3.) > .4){
        dd = min(length(tq - vec3(0., 4.2, 0.)) - 2.2 - .3*vnoise(p.xz*1.5 + p.y), max(length(tq.xz) - .18, tq.y - 3.));
        if(dd < d){ d = dd; gMat = 8; }
      }
    }
    vec3 pq = vec3(dx - 5., p.y, p.z); pq.z = mod(pq.z, 24.) - 12.;
    float pole = max(length(pq.xz) - .12, pq.y - 7.);
    pole = min(pole, sdBox(pq - vec3(0., 6.6, 0.), vec3(.9, .06, .06)));
    pole = max(pole, sdRange(s, r0));
    if(pole < d){ d = pole; gMat = 5; }
  }

  // 1 & 4 · field / impossible place: floating doors
  vec2 r1 = envRange(1), r4 = envRange(4);
  if(min(sdRange(s, r1), sdRange(s, r4)) < 20.){
    vec3 q = vec3(dx, p.y, p.z); vec2 id = floor(q.xz/11. + .5);
    q.xz -= id*11.;
    float h = hash12(id);
    float zs = -id.y*11.;
    bool inZone = sdRange(zs, r1) < 0. || sdRange(zs, r4) < 0.;
    if(h > (sdRange(zs, r1) < 0. ? .72 : .42) && abs(id.x) > .5 && inZone){
      q.xz += (hash22(id) - .5)*4.;
      q.y -= 1.4 + sin(uTime*.3 + h*10.)*.25 + h*1.6;
      q.xz *= rot(h*6.28 + uTime*.03);
      q.xy *= rot(sin(uTime*.2 + h*5.)*.08);
      dd = door(q);
      if(dd < d){ d = dd; gMat = 1; gId = vec3(id, h); }
      dd = sdBox(q, vec3(.45, .95, .01));
      if(dd < d){ d = dd; gMat = 6; gId = vec3(id, h); }
    }
  }
  // 1 · endless field: lone trees on the hills, a leaning white fence, a line of power poles
  if(sdRange(s, r1) < 20.){
    float rr = sdRange(s, r1);
    float ci = floor(s/38.); float lz = s - (ci + .5)*38.;
    float h = hash11(ci*4.1 + 2.);
    float X = (h < .5 ? -1. : 1.)*(10. + 22.*fract(h*7.));
    float zc = (ci + .5)*38.;
    float gh = hills(vec2(px(zc) + X, -zc));
    vec3 tq = vec3(dx - X, p.y - gh, lz);
    float sc = .8 + .8*fract(h*13.);
    float trunk = sdCap(tq, vec3(0.), vec3(.4*sc, 3.4*sc, 0.), .22*sc);
    float crown = (length((tq - vec3(.4*sc, 4.9*sc, 0.))*vec3(1., 1.3, 1.)) - 2.5*sc + 1.1*sc*n3(p*.18))*.6;
    crown = min(crown, (length(tq - vec3(-1.2*sc, 4.*sc, .6)) - 1.5*sc + .8*sc*n3(p*.22 + 3.))*.6);
    trunk = max(min(trunk, 1e3), rr); crown = max(crown, rr);
    float bound = max(19. - abs(lz), 0.) + .5;
    trunk = min(trunk, bound); crown = min(crown, bound);
    if(trunk < d){ d = trunk; gMat = 5; }
    if(crown < d){ d = crown; gMat = 8; }
    // fence
    float seg = floor(p.z/2.5); float hf = hash11(seg*1.7);
    vec3 fq = vec3(dx - 3.8, p.y, mod(p.z, 2.5) - 1.25);
    fq.xy *= rot((hf - .5)*.14);
    float post = sdBox(fq - vec3(0., .6, 0.), vec3(.06, .6, .06));
    float rail = sdBox(vec3(fq.x, abs(fq.y - .72) - .22, fq.z), vec3(.025, .045, 1.25));
    float fence = (hf < .18 || hash11(floor(p.z/40.)) < .3) ? 1e3 : min(post, rail);
    fence = max(fence, rr);
    if(fence < d){ d = fence; gMat = 9; }
    // power poles (the wires are drawn analytically)
    vec3 pq = vec3(dx + 14., p.y, mod(p.z + 30., 30.) - 15.);
    float pole = max(length(pq.xz) - .14, pq.y - 7.4);
    pole = min(pole, sdBox(pq - vec3(0., 7., 0.), vec3(1.1, .07, .07)));
    pole = max(pole, rr);
    if(pole < d){ d = pole; gMat = 5; }
  }
  // 4 · impossible: floating stairs and a lone wall with a window
  if(sdRange(s, r4) < 30.){
    vec3 q = vec3(dx, p.y, p.z); float id = floor(q.z/40. + .5); q.z -= id*40.;
    float zs = -id*40.;
    if(sdRange(zs, r4) < 0.){
      float side = hash11(id) > .5 ? 1. : -1.;
      vec3 sq = q - vec3(side*7., 2.5, 0.);
      sq.xz *= rot(.6*side);
      float st = 1e9;
      for(int k=0;k<6;k++){ st = min(st, sdBox(sq - vec3(0., float(k)*.35, float(k)*.45), vec3(.9, .08, .22))); }
      if(st < d){ d = st; gMat = 9; }
      vec3 wq = q - vec3(-side*9., 2., 8.);
      float wall = max(sdBox(wq, vec3(3., 2., .15)), -sdBox(wq - vec3(0., .3, 0.), vec3(.8, .7, .3)));
      if(wall < d){ d = wall; gMat = 9; }
      // sunken pool
      vec3 pq = q - vec3(side*-1.5, 0., -14.);
      float hole = sdBox(pq, vec3(3., 2.2, 5.));
      d = max(d, -hole);
      if(-hole > d - .001 && hole < .1) gMat = 2;
    }
  }

  // 2 · school corridor: a long building with a hollow corridor you walk through
  vec2 r2 = envRange(2);
  float sr = sdRange(s, r2);
  if(sr < 40.){
    vec3 q = vec3(dx, p.y, p.z);
    float bld = max(sdBox(vec3(q.x + 13.7, q.y - 4., 0.), vec3(16.3, 4., 1e3)), sr);
    float hollow = sdBox(vec3(q.x, q.y - 1.5, 0.), vec3(2.2, 1.5, 1e3));
    // windows on the right wall
    vec3 wq = q; wq.z = mod(wq.z, 4.) - 2.;
    float win = sdBox(wq - vec3(2.4, 1.7, 0.), vec3(.4, .75, 1.4));
    dd = max(bld, -min(hollow, win));
    if(dd < d){ d = dd; gMat = 10; }
    // lockers along the left wall
    vec3 lq = q - vec3(-2.1, 1., 0.); lq.z = mod(lq.z, .6) - .3;
    dd = max(sdBox(lq, vec3(.12, .95, .28)), sr);
    if(dd < d){ d = dd; gMat = 11; gId = vec3(floor(q.z/.6), 0., 0.); }
    // ceiling light panels
    vec3 cq = q - vec3(0., 2.98, 0.); cq.z = mod(cq.z, 4.) - 2.;
    dd = max(sdBox(cq, vec3(.35, .03, .9)), sr);
    if(dd < d){ d = dd; gMat = 12; }
  }

  // 3 · country road: wooden poles and fence posts
  vec2 r3 = envRange(3);
  if(sdRange(s, r3) < 20.){
    vec3 pq = vec3(dx + 4.5, p.y, p.z); pq.z = mod(pq.z, 30.) - 15.;
    float pole = max(length(pq.xz) - .14, pq.y - 7.5);
    pole = min(pole, sdBox(pq - vec3(0., 7., 0.), vec3(1.1, .07, .07)));
    vec3 fq = vec3(dx - 4., p.y, p.z); fq.z = mod(fq.z, 3.) - 1.5;
    float fence = sdBox(fq - vec3(0., .55, 0.), vec3(.06, .55, .06));
    fence = min(fence, sdBox(vec3(fq.x, p.y - .85, 0.), vec3(.03, .035, 1e3)));
    dd = max(min(pole, fence), sdRange(s, r3));
    if(dd < d){ d = dd; gMat = 5; }
  }

  // 5 · clouds: a lone house and doors on the cloud tops
  vec2 r5 = envRange(5);
  if(sdRange(s, r5) < 30.){
    vec3 q = vec3(dx, p.y, p.z); float id = floor(q.z/60. + .5); q.z -= id*60.;
    float zs = -id*60.;
    if(sdRange(zs, r5) < 0.){
      float side = hash11(id*3.) > .5 ? 1. : -1.;
      dd = house(q - vec3(side*14., -.3, 0.), .5);
      if(dd < d){ d = dd; gMat = 3; gId = vec3(id, side, .8); }
      vec3 dq = q - vec3(-side*4.5, 1.3 + sin(uTime*.4)*.15, 20.);
      dd = door(dq);
      if(dd < d){ d = dd; gMat = 1; gId = vec3(id, 0., .3); }
      dd = sdBox(dq, vec3(.45, .95, .01));
      if(dd < d){ d = dd; gMat = 6; gId = vec3(id, 0., .3); }
    }
  }
  return d;
}

// power lines: catenaries between poles (suburb at x=5, country road at x=-4.5), drawn by
// intersecting the view ray with the vertical plane of each wire
float wires(vec3 ro, vec3 rd, float tMax){
  float best = 1e9;
  for(int g=0; g<2; g++){
    bool fld = envW(1, uDist) > .5;
    float X = g==0 ? 5. : fld ? -14. : -4.5;
    float L = g==0 ? 24. : 30.;
    float top = g==0 ? 6.6 : fld ? 7.4 : 7.;
    for(int k=0;k<3;k++){
      float xo = X + (float(k) - 1.)*.7;
      if(abs(rd.x) < 1e-4) continue;
      float t = (xo + px(uDist) - ro.x)/rd.x;
      vec3 p = ro + rd*t;
      t = (xo + px(-p.z) - ro.x)/rd.x; // refine for the path meander
      if(t <= .5 || t > tMax) continue;
      p = ro + rd*t;
      float s = -p.z;
      bool on = g==0 ? sdRange(s, envRange(0)) < 0. : (sdRange(s, envRange(3)) < 0. || (fld && sdRange(s, envRange(1)) < 0.));
      if(!on) continue;
      float u = fract((p.z + (g==0 ? 12. : 15.))/L) - .5;
      float y = top - .05 - 1.6*(.25 - u*u);
      best = min(best, abs(p.y - y)/t);
    }
  }
  return best;
}

void main(){
  vec2 fc = gl_FragCoord.xy;
  fc += vec2(sin(uTime*7.3), cos(uTime*5.1))*.4*uMotion; // gate weave
  vec2 uv = (fc - .5*uRes)/uRes.y;
  SUN = normalize(EP3(uDist, vec3(-.7,.3,-.5), vec3(-.4,.5,-.6), vec3(.8,.35,-.4), vec3(-.3,.12,-1.), vec3(-.5,.35,-.6), vec3(-.3,.22,-1.)));

  vec3 ro;
  mat3 cam = cineCam(uDist, 4., .8, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.55)));

  vec3 col = sky(rd);
  float t = 0.; bool hit = false;
  for(int i=0;i<140;i++){
    float d = map(ro + rd*t);
    if(d < .0008*t + .0008){ hit = true; break; }
    t += d*.9;
    if(t > 160.) break;
  }
  bool inside = sdRange(uDist, envRange(2)) < 0.;
  if(hit){
    vec3 p = ro + rd*t;
    vec2 e = vec2(.002, 0.);
    vec3 n = normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
    map(p);
    int mat = gMat; vec3 mid = gId;
    float s = -p.z;
    vec3 L = SUN;
    float dif = max(dot(n, L), 0.);
    float sh = 1., st = .05;
    for(int k=0;k<28;k++){ float h = map(p + n*.01 + L*st); sh = min(sh, 10.*h/st); st += clamp(h, .05, .6); if(sh < .01 || st > 25.) break; }
    sh = clamp(sh, 0., 1.);
    // ambient occlusion (5 taps)
    float ao = 0., sc = 1.;
    for(int k=0;k<5;k++){ float hh = .02 + .12*float(k); ao += (hh - map(p + n*hh))*sc; sc *= .7; }
    ao = clamp(1. - 2.5*ao, 0., 1.);
    gMat = mat; gId = mid;
    vec3 amb = vec3(.55,.6,.72)*(.5 + .5*n.y);
    vec3 sunC = EP3(s, vec3(1.,.8,.6), vec3(1.,.95,.85), vec3(1.,.95,.85), vec3(1.,.7,.45), vec3(1.,.85,.85), vec3(1.,.9,.8));
    float dx = p.x - px(s);
    vec3 alb;
    if(gMat==0){
      float g = fbm2(p.xz*.4);
      vec3 grass = mix(vec3(.45,.62,.32), vec3(.62,.72,.4), g);
      grass = mix(grass, vec3(.7,.62,.75), envW(4, s)*.35);
      float blades = tnoise(p.xz*vec2(60., 8.))*tnoise(p.xz*vec2(8., 60.));
      grass *= .85 + .3*blades;
      // endless field: golden patches and wildflowers
      float w1g = envW(1, s);
      grass = mix(grass, vec3(.74,.66,.36)*(.85 + .3*blades), smoothstep(.45, .8, vnoise(p.xz*.025 + 3.))*w1g*.8);
      vec2 fg = p.xz*1.8; vec2 fi = floor(fg);
      float fl = step(.86, hash12(fi))*smoothstep(.3, .08, length(fract(fg) - .5));
      float fh = hash12(fi + 5.);
      vec3 fcol = fh < .5 ? vec3(1.,1.,.95) : fh < .8 ? vec3(1.,.82,.25) : vec3(1.,.55,.72);
      grass = mix(grass, fcol, fl*w1g*smoothstep(30., 6., t)*smoothstep(.3, .7, vnoise(p.xz*.05)));
      alb = grass;
      float w0 = envW(0, s), w3 = envW(3, s), w2 = envW(2, s);
      float ax = abs(dx);
      if(w0 > .01){
        vec3 street = ax < 3.5 ? vec3(.42,.42,.44)*(.9 + .1*g) : ax < 5. ? vec3(.8,.78,.72) : grass;
        if(ax < .08 && fract(p.z*.1) > .5) street = vec3(.85,.8,.55);
        alb = mix(alb, street, w0);
      }
      if(w3 > .01){
        vec3 road = ax < 2.6 ? vec3(.35,.34,.33)*(.9 + .15*vnoise(p.xz*3.)) : grass*vec3(1.05,.95,.75);
        alb = mix(alb, road, w3);
      }
      if(w2 > .5 && abs(dx) < 2.2){
        vec2 f = abs(fract(p.xz*1.25) - .5);
        alb = mix(vec3(.75,.74,.7), vec3(.55,.62,.6), step(.5, fract(floor(p.x*1.25) + floor(p.z*1.25))*.5 + .25))*(.95 + .05*step(.47, max(f.x, f.y)));
      }
    } else if(gMat==1) alb = vec3(.95,.93,.9);
    else if(gMat==2){
      vec2 tp = abs(n.y) > .5 ? p.xz : abs(n.x) > .5 ? p.zy : p.xy;
      vec2 f = abs(fract(tp*3.) - .5);
      alb = mix(vec3(.62,.82,.9), vec3(.85,.9,.92), smoothstep(.46, .49, max(f.x, f.y)));
    } else if(gMat==3){
      alb = mix(vec3(.85,.8,.7), mix(vec3(.62,.72,.8), vec3(.85,.7,.68), gId.z), .6);
      if(n.y > .3) alb = vec3(.4,.32,.3);
      vec2 wp = vec2(abs(n.x) > .5 ? p.z : p.x, p.y);
      vec2 f = abs(fract(wp*vec2(.5, .8)) - .5);
      float win = step(max(f.x - .2, f.y - .22), 0.)*step(.5, p.y)*step(p.y, 2.3);
      alb = mix(alb, vec3(.25,.3,.35), win);
    } else if(gMat==5) alb = vec3(.32,.27,.24);
    else if(gMat==7) alb = vec3(1.,.97,.96);
    else if(gMat==8) alb = vec3(.22,.38,.16)*(.8 + .4*vnoise(p.xz*4. + p.y));
    else if(gMat==9) alb = vec3(.88,.84,.8);
    else if(gMat==10){ alb = vec3(.86,.84,.78); if(p.y < 1.) alb = vec3(.55,.62,.58); }
    else if(gMat==11){ alb = mix(vec3(.35,.5,.58), vec3(.45,.55,.6), hash11(gId.x))*(.85 + .15*step(.5, fract(p.y*8.))); }
    else alb = vec3(1.);

    vec3 c;
    bool interior = gMat >= 10 || (gMat==0 && envW(2, s) > .5 && abs(dx) < 2.3);
    if(interior){
      // corridor: fluorescent panels + daylight from windows
      float lz = fract(p.z/4.);
      vec3 fl = vec3(1.,.98,.92)*(.55 + .45*smoothstep(.5, .0, abs(lz - .5)))*(.7 + .3*n.y*-1.);
      vec3 day = vec3(.9,.95,1.)*max(0., -n.x)*.6;
      c = alb*(fl*.9 + day + amb*.2)*ao;
      if(gMat==12) c = vec3(2.2,2.15,2.);
    } else {
      c = alb*(amb*.42 + sunC*dif*sh*1.4)*mix(1., ao, .7);
      if(gMat==7){
        // clouds: bright, soft, scattered light rather than hard lambert
        float hgt = smoothstep(-.6, .8, p.y);
        c = mix(vec3(.5,.55,.75), vec3(1.05,.98,.94)*sunC, clamp(dif*.85 + .1, 0., 1.))*(.75 + .25*hgt);
        c += vec3(1.,.85,.8)*pow(1. - max(dot(-rd, n), 0.), 3.)*.3;
      }
    }
    if(gMat==6){
      float k = fract(gId.z*7.);
      vec2 sp = vec2(dot(rd, cam[0]), dot(rd, cam[1]));
      vec3 a1 = k < .33 ? vec3(1.,.55,.35) : k < .66 ? vec3(.05,.07,.2) : vec3(1.,.75,.85);
      vec3 a2 = k < .33 ? vec3(.5,.3,.7) : k < .66 ? vec3(.2,.3,.6) : vec3(.6,.85,1.);
      c = mix(a1, a2, smoothstep(-.3, .4, sp.y))*(1.3 + uOpen*1.5);
      if(k >= .33 && k < .66) c += vec3(1.)*step(.985, hash12(floor(sp*300.)))*.8;
    }
    // windows seen from inside the corridor glow with daylight
    if(gMat==10 && n.x < -.5 && p.y > .95 && p.y < 2.45) c = mix(c, sky(normalize(vec3(1., .1, 0.)))*1.3, .0);
    float fogD = EP(s, .0065, .0035, .01, .005, .008, .009)*uAtmos*.6;
    float fog = 1. - exp(-t*fogD);
    // v25: sun-side haze, so distance glows warm and the far side stays cool
    float sdf = max(dot(rd, SUN), 0.);
    vec3 fogc = sky(normalize(vec3(rd.x, .05, rd.z)))*mix(vec3(.9,.95,1.05), vec3(1.12,.95,.8), pow(sdf, 3.));
    col = mix(c, fogc, fog);
    // soft sky reflection on paved ground, like a warm afternoon after rain
    if(gMat==0 && n.y > .9 && abs(p.x - px(s)) < 3.5){
      float fr = .03 + .3*pow(1. - max(dot(-rd, n), 0.), 5.);
      col = mix(col, sky(reflect(rd, n)), fr*(1. - fog)*.6);
    }
  } else if(inside) {
    // looking out through a window from the corridor
    col *= 1.15;
  }
  // power lines
  float wl = wires(ro, rd, hit ? t : 160.);
  col = mix(col, vec3(.12,.12,.15), smoothstep(.0025, .0, wl)*.8);

  // film grade
  col = mix(vec3(.05,.05,.08), col, .96);
  { float lg = luma(col); col = mix(vec3(lg), col, 1.12); }
  float l = luma(col);
  col += vec3(1.,.4,.3)*smoothstep(.7, 1.2, l)*.1;
  float leak = smoothstep(.9, .0, length(uv - vec2(-.9 + sin(uTime*.05)*.2, .4)))*(.2 + uShift*.5);
  col += vec3(1.,.5,.3)*leak*.3;
  col = mix(col, col.gbr*vec3(1.,.95,1.05), uShift*.22);
  col *= .92 + .1*uIntensity;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uOpen: { value: 0 }, uShift: { value: 0 } });
  let open = 0, shift = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    open += (a.melody - open) * Math.min(1, ctx.realDelta * 1.5);
    shift += (ctx.journey.surge - shift) * Math.min(1, ctx.realDelta * 0.7);
    u.uOpen.value = open;
    u.uShift.value = shift;
  };
  return w;
};
