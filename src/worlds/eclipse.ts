import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 07 — ECLIPSE (Cosmic Phonk / Phonk Wave)
// A journey through dark galaxies. Environments along the flight path:
//   0 dark nebula · 1 event horizon · 2 debris belt · 3 galactic core · 4 anomaly · 5 cosmic highway
// The black hole is rendered by integrating curved light paths (Schwarzschild-like bending)
// with a Doppler-beamed, differentially rotating accretion disk; the visitor flies past it.
// Nebulae are raymarched volumes, the debris belt is SDF rock lit by a distant star, the
// galaxy is a luminous spiral plane below, the anomaly lenses the sky into Einstein rings.

const FRAG = /* glsl */ `
uniform float uSpin;
uniform float uMass;
#define OPT 3

float px(float s){ return 18.*sin(s*.004) + 6.*sin(s*.011 + 1.); }
float py(float s){ return 6.*sin(s*.003 + 2.); }
vec3 camPath(float s){ return vec3(px(s), py(s), -s); }
${CINECAM}

vec3 diskColor(float t){
  vec3 c1 = vec3(.32,.01,.06), c2 = vec3(.62,.05,.22), c3 = vec3(.48,.18,1.), c4 = vec3(1.,.82,1.);
  vec3 c = mix(c1, c2, smoothstep(0., .35, t));
  c = mix(c, c3, smoothstep(.35, .7, t));
  return mix(c, c4, smoothstep(.75, 1., t));
}

vec3 background(vec3 d){
  vec3 col = vec3(0.);
  float n = n3(d*.35 + vec3(.13,.27,.0));
  float n2 = n3(d*.8 + vec3(3.1,.4,1.7));
  float n4 = n3(d*1.9 + vec3(.7,5.,2.));
  float neb = smoothstep(.38, .8, n*.75 + n2*.45);
  vec3 nc = mix(vec3(.10,.01,.20), vec3(.35,.02,.10), smoothstep(.3, .7, n2));
  nc = mix(nc, vec3(.25,.10,.55), smoothstep(.55, .85, n4)*.6);
  col += nc*neb*(.3 + uEnergy*.3)*mix(1., .45, envW(3, uDist));
  col *= .45 + .55*smoothstep(.25, .65, n4);
  for(int i=0;i<2;i++){
    float sc = i==0 ? 60. : 150.;
    vec3 p = d*sc; vec3 id = floor(p); vec3 f = fract(p) - .5;
    float h = hash13(id + float(i)*31.7);
    float th = i==0 ? .965 : .93;
    if(h > th){
      vec3 o = (hash33(id + 3.) - .5)*.5;
      float dd = length(f - o);
      float b = (h - th)/(1. - th);
      float tw = .75 + .25*sin(uTime*(1. + h*3.) + h*40.);
      vec3 sc2 = mix(vec3(.75,.7,1.), vec3(1.,.75,.8), hash13(id + 9.));
      col += sc2*b*b*tw*exp(-dd*dd*(i==0 ? 220. : 500.))*(i==0 ? 3.5 : 1.6);
    }
  }
  return col;
}

// ── black hole placement ──
float bhS(float s){ return floor(s/520.)*520. + 300.; }
vec3 bhPos(float sb){ return camPath(sb) + vec3(42., -6., 0.); }
const float BHK = .3; // world units → black-hole units

// curved-space render of one black hole, in its local frame. Returns colour, writes opacity.
vec3 blackHole(vec3 ro, vec3 rd, out float alpha, out bool absorbed){
  vec3 col = vec3(0.);
  float acc = 0.;
  absorbed = false;
  // tilt the disk for a cinematic angle
  mat3 tilt = mat3(1.,0.,0., 0.,cos(.35),-sin(.35), 0.,sin(.35),cos(.35));
  vec3 pos = tilt*ro, vel = tilt*rd;
  // skip straight to the region where bending matters
  float b = dot(-pos, vel);
  vec3 cp = pos + vel*b;
  if(length(cp) > 60.){ alpha = 0.; return vec3(0.); }
  if(length(pos) > 60.) pos += vel*max(b - sqrt(max(3600. - dot(cp, cp), 0.)), 0.);
  vec3 hv = cross(pos, vel); float h2 = dot(hv, hv);
  int maxS = uQuality==0 ? 110 : uQuality==1 ? 150 : 200;
  float rIn = 2.4, rOut = 13.5;
  float P = 12.;
  float s1 = mod(uSpin, P), s2 = mod(uSpin + P*.5, P);
  float wv = abs(s1/P*2. - 1.);
  vec3 glow = vec3(0.);
  for(int i=0;i<200;i++){
    if(i >= maxS) break;
    float r = length(pos);
    if(r < uMass){ absorbed = true; break; }
    if(r > 62. && dot(pos, vel) > 0.) break;
    float dt = clamp(.075*r, .03, 1.6);
    vec3 a3 = -1.5*uMass*h2*pos/pow(r, 5.);
    vec3 npos = pos + vel*dt;
    vel += a3*dt;
    glow += vec3(.35,.08,.6)*dt*.0035/(r*r*.2 + .08);
    if(pos.y*npos.y < 0.){
      float f = pos.y/(pos.y - npos.y);
      vec3 p = mix(pos, npos, f);
      float rr = length(p.xz);
      if(rr > rIn && rr < rOut){
        float ang = atan(p.z, p.x);
        float om = 1./pow(rr, 1.5);
        vec3 qa = vec3(cos(ang + s1*om*3.), sin(ang + s1*om*3.), 0.)*rr;
        vec3 qb = vec3(cos(ang + s2*om*3.), sin(ang + s2*om*3.), 0.)*rr;
        float na = n3(vec3(qa.xy*.06, rr*.05)) + .5*n3(vec3(qa.xy*.16, .5)) + .25*n3(vec3(qa.xy*.4, .9));
        float nb = n3(vec3(qb.xy*.06, rr*.05 + .37)) + .5*n3(vec3(qb.xy*.16, .2)) + .25*n3(vec3(qb.xy*.4, .3));
        float turb = mix(na, nb, wv)/1.75;
        float rings = .45 + .55*smoothstep(.3, .7, n3(vec3(rr*.35, .1, .7)));
        float T = pow(rIn/rr, .9);
        float dens = smoothstep(rIn, rIn + .6, rr)*smoothstep(rOut, rOut - 5., rr)*(.12 + 2.2*turb*turb*turb*rings);
        vec3 vdir = normalize(vec3(-p.z, 0., p.x));
        float beta = sqrt(.5*uMass/rr);
        float gamma = 1./sqrt(1. - beta*beta);
        float D = 1./(gamma*(1. - beta*dot(vdir, -normalize(vel))));
        float gr = sqrt(max(1. - uMass/rr, .05));
        float boost = clamp(pow(D*gr, 3.), .08, 7.);
        vec3 em = diskColor(clamp(T*D*.9, 0., 1.))*T*T*1.8*boost*(1. + uSurge*1.5 + uEnergy*.4);
        float a = sat(dens);
        col += (1. - acc)*em*a;
        acc += (1. - acc)*a*.88;
      }
    }
    pos = npos;
    if(acc > .985) break;
  }
  col += glow*(.6 + uEnergy*.5);
  // the outgoing direction (bent) is returned through rd for the background
  alpha = acc;
  vel = transpose(tilt)*vel;
  if(!absorbed) col += (1. - acc)*background(normalize(vel));
  alpha = 1.; // the hole region fully replaces the flat background
  return col;
}

// ── debris ──
float rock(vec3 p, out float id){
  vec3 c = p/34.;
  vec3 cid = floor(c);
  vec3 f = (fract(c) - .5)*34.;
  id = hash13(cid);
  vec3 o = (hash33(cid) - .5)*18.;
  vec3 q = f - o;
  float r = 1.5 + 5.*pow(hash13(cid + 4.), 2.);
  q.xz *= rot(uTime*.05*(id - .5) + id*6.);
  q.xy *= rot(uTime*.04*(hash13(cid + 2.) - .5));
  float d = length(q) - r;
  d += (n3(q*.12 + id) - .5)*r*.9 + (n3(q*.4) - .5)*.6;
  float s = -p.z;
  vec3 cpos = camPath(s);
  float corridor = length(p.xy - cpos.xy) - 9.;
  // never step past the cell boundary: neighbours differ
  vec3 bq = 17. - abs(f);
  d = min(d*.6, max(min(bq.x, min(bq.y, bq.z)), 0.) + .4);
  return max(d, -corridor);
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  vec3 ro;
  mat3 cam = cineCam(s0, 10., 1.2, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.55)));

  vec3 col = background(rd);
  float tHit = 1e9;
  // a distant white-gold star lights the debris belt
  {
    float wS = max(envW(2, s0), envW(2, s0 + 150.));
    float sd = max(dot(rd, normalize(vec3(.45, .22, -.86))), 0.);
    col += wS*(vec3(1.,.88,.7)*pow(sd, 6000.)*14. + vec3(1.,.6,.4)*pow(sd, 200.)*.35 + vec3(.9,.5,.4)*pow(sd, 20.)*.1);
  }

  // anomaly: a lens sphere beside the path bends the sky into rings
  {
    float sA = floor(s0/260.)*260. + 200.;
    for(int k=0;k<2;k++){
      float sk = sA + float(k)*260.;
      if(envW(4, sk) < .5) continue;
      vec3 C = camPath(sk) + vec3(-26., 5., 0.);
      vec3 oc = C - ro;
      float tc = dot(oc, rd);
      if(tc < 0.) continue;
      float bimp = length(oc - rd*tc);
      float Rs = 7.*(1. + uSub*.15);
      vec3 toC = normalize(oc - rd*tc + 1e-4*rd);
      float defl = Rs*4./max(bimp, Rs*.5);
      vec3 bent = normalize(rd + toC*defl*.35);
      vec3 lensed = background(bent)*1.2;
      float ring = exp(-pow((bimp - Rs*2.2)*1.3, 2.))*(.6 + .4*sin(uTime*.6));
      float m = smoothstep(Rs*9., Rs*2., bimp);
      col = mix(col, lensed + vec3(.6,.3,1.)*ring*(1. + uEnergy), m);
      if(bimp < Rs){ col = vec3(0.); tHit = tc; }
    }
  }

  // galaxy plane far below
  float wG = max(envW(3, s0), envW(3, s0 + 300.));
  if(wG > .01 && rd.y < 0.){
    float gy = py(s0) - 34.;
    float tg = (gy - ro.y)/rd.y;
    vec3 p = ro + rd*tg;
    float s = -p.z;
    float w = envW(3, s);
    if(w > .01){
      // the core drifts beneath you as you fly, its arms slowly turning and changing colour
      vec2 gc = vec2(px(s0) - 20. + 70.*sin(s0*.0011), -s0 - 260. + 60.*cos(s0*.0007));
      vec2 q = p.xz - gc;
      float r = length(q)*.006;
      float a = atan(q.y, q.x) + uTime*.01 + s0*.0009;
      float arms = pow(.5 + .5*cos(2.*(a - log(r + .05)*2.2)), 3.);
      float dust = smoothstep(.3, .7, vnoise(q*.03));
      float core = exp(-r*3.5)*2.5;
      float ph = .5 + .5*sin(s0*.0008);
      vec3 gcol = mix(mix(vec3(.55,.35,1.), vec3(.2,.75,.9), ph), mix(vec3(1.,.55,.4), vec3(1.,.4,.7), ph), smoothstep(.8, .1, r))*(arms*.8*exp(-r*.5)*(.5 + .5*dust) + core);
      gcol += vec3(.9,.8,1.)*step(.995, hash12(floor(q*.8)))*arms*.6;
      col += gcol*w*exp(-tg*.001)*1.25;
    }
  }

  // the core's sky: a colossal ringworld arcing overhead, a ringed giant and passing comets
  if(wG > .01 && rd.y > -.2){
    // ringed gas giant (slowly swells and recedes as you travel)
    vec3 G = normalize(vec3(-.45 + .15*sin(s0*.0004), .24, -1.));
    float ar = .1 + .03*sin(s0*.0006);
    vec3 gr = normalize(cross(G, vec3(0., 1., 0.))), gu = cross(gr, G);
    vec2 q = vec2(dot(rd, gr), dot(rd, gu))/ar;
    float inDisk = step(length(q), 1.)*step(0., dot(rd, G));
    vec2 rq = q*mat2(cos(.35), -sin(.35), sin(.35), cos(.35));
    float re = length(rq*vec2(1., 3.4));
    float ring = smoothstep(1.35, 1.4, re)*smoothstep(2.25, 2.15, re)*(.6 + .4*sin(re*28.));
    float ph = .5 + .5*sin(s0*.0008);
    vec3 gc1 = mix(vec3(.85,.55,.35), vec3(.35,.6,.9), ph), gc2 = mix(vec3(.45,.2,.15), vec3(.15,.2,.45), ph);
    float lat = q.y + .08*sin(q.x*6. + uTime*.05);
    vec3 planet = mix(gc2, gc1, .5 + .5*sin(lat*14. + 2.*n3(vec3(q*2., 1.))))*(.25 + .75*smoothstep(-1., .6, q.x*.6 + q.y*.4));
    if(rq.y > 0.) col = mix(col, vec3(.9,.8,.75)*.5, ring*.8*wG*step(0., dot(rd, G)));   // ring behind
    col = mix(col, planet, inDisk*wG);
    if(rq.y <= 0.) col = mix(col, vec3(.95,.85,.8)*.6, ring*.9*wG*step(0., dot(rd, G))); // ring in front
    col += gc1*.25*exp(-abs(length(q) - 1.)*12.)*step(0., dot(rd, G))*wG;
    // ringworld: a band of land and light 2000 km across, seen edge-on as an arch
    vec3 N = normalize(vec3(.25, .35, 1.));
    vec3 C = ro + vec3(0., -400., -2600.);
    float dn = dot(rd, N);
    if(abs(dn) > 1e-3){
      float tr = dot(C - ro, N)/dn;
      if(tr > 0.){
        vec3 pr = ro + rd*tr;
        vec3 v = pr - C;
        float r = length(v);
        float R = 2100., W = 70. + 20.*sin(s0*.0005);
        float band = smoothstep(W, W - 6., abs(r - R));
        if(band > 0.){
          float ang = atan(dot(v, normalize(cross(N, vec3(1.,0.,0.)))), v.x);
          float u = (r - R)/W;
          float seg = step(.04, fract(ang*60./6.283));
          vec3 land = mix(vec3(.08,.12,.2), vec3(.2,.32,.25), smoothstep(.3, .7, n3(vec3(ang*20., u*3., 1.))));
          float lights = step(.92, hash12(floor(vec2(ang*900., u*20.))))*smoothstep(.2, -.3, sin(ang*3. + s0*.0003));
          vec3 rc = land*(.4 + .6*smoothstep(-.6, .8, sin(ang*3. + 1.))) + vec3(1.,.8,.5)*lights*.8;
          rc = mix(vec3(.25,.27,.32), rc, step(abs(u), .88))*seg;
          col = mix(col, rc, band*wG*.95);
          col += vec3(.5,.6,1.)*exp(-abs(abs(u) - .9)*30.)*band*.3*wG;
        }
      }
    }
    // comets crossing the sky
    for(int k=0;k<3;k++){
      float fk = float(k);
      float cyc = uTime/(24. + fk*7.) + fk*.37;
      float cf = fract(cyc), ci = floor(cyc);
      vec3 a0 = normalize(vec3(-1.2 + 2.4*hash11(ci + fk), .15 + .4*hash11(ci*3. + fk), -1.));
      vec3 a1 = normalize(vec3(-1.2 + 2.4*hash11(ci*7. + fk), .1 + .35*hash11(ci*5. + fk), -1.));
      vec3 H = normalize(mix(a0, a1, cf));
      vec3 T = normalize(a0 - a1);
      vec3 v = rd - H;
      float al = dot(v, T);
      float pe = length(v - T*al);
      float head = exp(-dot(v, v)*40000.);
      float tail = al > 0. ? exp(-pe*pe*30000./(1. + al*60.) - al*9.) : 0.;
      vec3 cc = mix(vec3(.6,.85,1.), vec3(1.,.8,.6), hash11(ci + fk*9.));
      col += cc*(head*3. + tail*.8)*sin(cf*3.1416)*wG;
    }
  }

  // stars streaming past as you fly through the core (v28: removed; the 3D near stars do this now)
  if(false){
    for(int i=0;i<5;i++){
      float fi = float(i);
      float z = fract(fi*.2 - uDist*.003);
      float sc = mix(26., 1.5, z);
      vec2 g = uv*sc + fi*7.3;
      vec2 gi = floor(g);
      float st = step(.9, hash12(gi + fi))*smoothstep(.04 + .1*z, 0., length(fract(g) - .5));
      vec3 scol = mix(vec3(.75,.8,1.), vec3(1.,.8,.6), hash12(gi*1.3));
      col += scol*st*smoothstep(0., .3, z)*smoothstep(1., .75, z)*wG*.9;
    }
  }

  // debris belt (SDF)
  float wD = max(max(envW(2, s0), envW(2, s0 + 100.)), envW(2, s0 + 220.));
  if(wD > .01){
    float t = 1.; bool hit = false; float id;
    for(int i=0;i<120;i++){
      vec3 p = ro + rd*t;
      float d = rock(p, id);
      if(envW(2, -p.z) < .5) d = max(d, 4.);
      if(d < min(.002*t, .05)){ hit = true; break; }
      t += d*.8;
      if(t > 300.) break;
    }
    if(hit && t < tHit){
      vec3 p = ro + rd*t;
      vec2 e = vec2(.02, 0.); float tmp;
      vec3 n = normalize(vec3(rock(p+e.xyy,tmp)-rock(p-e.xyy,tmp), rock(p+e.yxy,tmp)-rock(p-e.yxy,tmp), rock(p+e.yyx,tmp)-rock(p-e.yyx,tmp)));
      vec3 L = normalize(vec3(.45, .22, -.86));
      float dif = max(dot(n, L), 0.);
      float rim = pow(1. - max(dot(-rd, n), 0.), 3.);
      float ao = clamp(rock(p + n*1.5, tmp)/1.5, 0., 1.);
      vec3 alb = vec3(.34,.29,.27)*(.6 + .8*n3(p*.05));
      vec3 c = alb*(dif*4.5*vec3(1.,.78,.6) + .05*ao*vec3(.4,.3,.8)) + vec3(.55,.25,.95)*rim*.35*ao + vec3(1.,.7,.45)*rim*pow(max(dot(rd, L), 0.), 4.)*1.4;
      col = mix(c, col*.3, 1. - exp(-t*.006));
      tHit = t;
    }
  }

  // black hole
  {
    float sb = bhS(s0 + 150.);
    for(int k=0;k<2;k++){
      float sk = sb - float(k)*520.;
      if(envW(1, sk) < .5) continue;
      vec3 C = bhPos(sk);
      vec3 oc = C - ro;
      float tc = dot(oc, rd);
      float bimp = length(oc - rd*max(tc, 0.));
      if(bimp*BHK < 60. && length(oc) < 700.){
        float a; bool ab;
        vec3 bh = blackHole((ro - C)*BHK, rd, a, ab);
        float fade = smoothstep(60., 40., bimp*BHK);
        if(tc > 0. || length(oc)*BHK < 60.) col = mix(col, bh, fade);
      }
    }
  }

  // dark nebula volumes (in front of everything else)
  float wN = max(envW(0, s0), envW(0, s0 + 120.)) + .12*envW(4, s0); // v26: no blurry gas over the galactic core
  if(wN > .01){
    vec3 acc = vec3(0.); float tr = 1.;
    float jit = fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
    int N = uQuality < 2 ? 24 : 32;
    float tmax = min(tHit, 180.);
    float dtv = tmax/float(N);
    for(int i=0;i<32;i++){
      if(i >= N || tr < .03) break;
      float t = (float(i) + jit)*dtv;
      vec3 p = ro + rd*t;
      float s = -p.z;
      float w = envW(0, s) + .12*envW(4, s);
      if(w < .01) continue;
      vec3 q = p*.012 + vec3(0., 0., uTime*.003);
      float den = smoothstep(.5, .8, n3(q)*.75 + w3(q*1.3)*.35);
      float corridor = .2 + .8*smoothstep(4., 14., length(p.xy - camPath(s).xy));
      den *= corridor*w;
      if(den > .001){
        float lit = n3(q*1.7 + 3.);
        // embedded stars light pockets of gas: magenta, teal and warm rims
        vec3 hue = mix(vec3(.9,.15,.5), vec3(.1,.6,.8), smoothstep(.35, .65, n3(q*.6 + 9.)));
        hue = mix(hue, vec3(1.,.55,.25), smoothstep(.7, .9, lit)*.6);
        float glowP = pow(smoothstep(.45, .85, lit), 2.);
        vec3 em = hue*glowP*(1.2 + uEnergy*.8 + uSurge*1.2);
        vec3 dust = vec3(.004,.002,.006);
        float a = den*dtv*.07;
        acc += tr*(em + dust)*a*4.;
        tr *= exp(-a*3.5);
      }
    }
    col = col*tr + acc;
  }

  // cosmic highway: a lane of light across the void
  float wH = max(envW(5, s0), envW(5, s0 + 100.));
  if(wH > .01 && rd.y < 0.){
    float gy = py(s0) - 3.;
    float tg = (gy - ro.y)/rd.y;
    if(tg > 0. && tg < tHit){
      vec3 p = ro + rd*tg;
      float s = -p.z;
      float w = envW(5, s);
      float x = abs(p.x - px(s));
      if(x < 9. && w > .5){
        vec3 c = vec3(.004,.002,.008);
        float edge = exp(-pow((x - 3.2)*6., 2.))*1.5;
        float dash = step(.5, fract(s*.12))*exp(-pow(x*10., 2.));
        float lanes = exp(-pow((x - 1.6)*14., 2.))*step(.3, fract(s*.25))*.6;
        vec3 lc = mix(vec3(.5,.15,1.), vec3(.9,.1,.3), .5 + .5*sin(s*.01));
        c += lc*(edge + dash*.9 + lanes)*(1.1 + uKick*1.2 + uSurge*2.);
        float zz = fract(s*.04);
        c += vec3(.7,.2,1.)*exp(-pow((x - 4.2)*3., 2.))*exp(-pow((zz - .5)*30., 2.))*2.;
        // reflection of the sky
        c += background(reflect(rd, vec3(0,1,0)))*.3;
        col = mix(col, c, smoothstep(9., 7., x)*exp(-tg*.004));
      }
    }
  }
  // ── path through space (OPT) ──
  float pathY = py(s0) - 2.6;
#if OPT==1
  // A · glass light-highway: a translucent glowing road with lane lines, edge rails and light posts
  if(rd.y < 0.){
    float tg = (pathY - ro.y)/rd.y;
    if(tg > 0. && tg < tHit){
      vec3 p = ro + rd*tg; float s = -p.z; float x = p.x - px(s); float ax = abs(x);
      if(ax < 6.){
        vec3 lc = mix(vec3(.55,.2,1.), vec3(1.,.15,.45), .5 + .5*sin(s*.008));
        vec3 c = vec3(.01,.008,.025) + background(reflect(rd, vec3(0.,1.,0.)))*.45;
        c += lc*exp(-pow((ax - 5.6)*5., 2.))*2.;
        c += vec3(.9,.85,1.)*step(.55, fract(s*.1))*exp(-pow(x*12., 2.))*1.2;
        c += lc*.6*exp(-pow((ax - 2.8)*14., 2.))*step(.35, fract(s*.2));
        vec2 gq = abs(fract(vec2(x*.5, s*.25)) - .5);
        c += lc*.12*smoothstep(.47, .5, max(gq.x, gq.y));
        c += lc*.8*exp(-pow((fract(s*.02) - .5)*40., 2.))*smoothstep(6., 4., ax);
        col = mix(col, c, smoothstep(6., 5.6, ax)*exp(-tg*.003));
        tHit = tg;
      }
    }
  }
  // light posts on both sides
  for(int k=0;k<10;k++){
    float sk = (floor(s0/16.) + float(k) + 1.)*16.;
    for(int sd=0;sd<2;sd++){
      vec3 L = vec3(px(sk) + (sd==0 ? -5.6 : 5.6), py(s0) - 1.2, -sk);
      vec3 v = L - ro; float tl = dot(v, rd); if(tl < 0. || tl > tHit) continue;
      float dd = length(v - rd*tl);
      col += mix(vec3(.6,.3,1.), vec3(1.,.3,.6), float(sd))*(.0025/(dd*dd + .002))*exp(-tl*.01);
    }
  }
#elif OPT==2
  // B · ring gates: huge glowing stargates you fly through every 45 m
  for(int k=0;k<8;k++){
    float sk = (floor(s0/45.) + float(k) + 1.)*45.;
    vec3 C = camPath(sk); C.z = -sk;
    float tz = (ro.z - C.z)/max(-rd.z, 1e-3);
    if(tz < 0. || tz > tHit) continue;
    vec3 p = ro + rd*tz;
    float r = length(p.xy - C.xy);
    float R = 9. + 1.5*sin(sk*.03);
    float band = abs(r - R);
    float a = atan(p.y - C.y, p.x - C.x);
    vec3 lc = mix(vec3(.6,.25,1.), vec3(1.,.2,.5), .5 + .5*sin(sk*.05));
    vec3 c = vec3(.05,.045,.07)*(.6 + .4*step(.5, fract(a*6./6.283)));
    c += lc*exp(-pow((band - .45)*8., 2.))*2.2;
    c += lc*1.5*step(.92, fract(a*16./6.283 + uTime*.4))*step(band, .45);
    float solid = smoothstep(.75, .65, band);
    col = mix(col, c, solid*exp(-tz*.004));
    col += lc*exp(-band*1.2)*.08*exp(-tz*.01);
    if(solid > .5) tHit = tz;
  }
#elif OPT==3
  // C · floating stepping stones: a path of dark rock slabs with glowing cracks and neon edges
  if(rd.y < 0.){
    for(int k=0;k<3;k++){
      float yy = pathY - float(k)*.35;
      float tg = (yy - ro.y)/rd.y;
      if(tg <= 0. || tg > tHit) continue;
      vec3 p = ro + rd*tg; float s = -p.z; float x = p.x - px(s);
      float id = floor(s/3.4); float f = fract(s/3.4);
      float off = (hash11(id) - .5)*1.2;
      float w = 2.1 + .5*hash11(id*3.);
      vec2 b = vec2(abs(x - off) - w, abs(f - .5)*3.4 - 1.25);
      float sd = length(max(b, 0.)) + min(max(b.x, b.y), 0.) + .15*vnoise(p.xz*2.);
      if(sd < 0.){
        vec3 lc = mix(vec3(.2,.8,1.), vec3(.8,.3,1.), hash11(id*7.));
        vec3 c = k == 0 ? vec3(.05,.045,.06)*(.7 + .6*vnoise(p.xz*1.5)) : vec3(.025,.02,.035)*(1. - float(k)*.3);
        float crack = smoothstep(.04, .0, abs(vnoise(p.xz*1.2 + id) - .5));
        c += lc*crack*.8*float(k==0)*exp(-tg*.025);
        c += lc*smoothstep(-.2, 0., sd)*(k == 0 ? 1.6 : .5);
        c += background(reflect(rd, vec3(0.,1.,0.)))*.15;
        col = mix(col, c, exp(-tg*.004));
        tHit = tg; break;
      } else {
        col += mix(vec3(.2,.8,1.), vec3(.8,.3,1.), hash11(id*7.))*exp(-sd*4.)*.12*float(k==0)*exp(-tg*.01);
      }
    }
  }
#elif OPT==4
  // D · neon grid floor: an endless glowing grid stretching to the galaxy, scrolling under you
  if(rd.y < 0.){
    float tg = (pathY - 4. - ro.y)/rd.y;
    if(tg > 0. && tg < tHit){
      vec3 p = ro + rd*tg; float s = -p.z; float x = p.x - px(s);
      vec2 g = vec2(x, s)/4.;
      vec2 gf = abs(fract(g) - .5);
      float fw = .02 + tg*.0012;
      float line = smoothstep(.5 - fw, .5, max(gf.x, gf.y));
      vec3 lc = mix(vec3(.9,.2,.8), vec3(.4,.3,1.), smoothstep(-20., 20., x));
      vec3 c = col*.35 + lc*line*1.6*(1. + uKick*.8);
      c += lc*1.4*exp(-pow(x*1.2, 2.))*step(.5, fract(s*.08));
      col = mix(col, c, exp(-tg*.006));
      tHit = tg;
    }
  }
#endif
  // v28: a few soft nebula clouds drifting past beside the path
  for(int k=0;k<6;k++){
    float ck = floor(s0/70.) + float(k);
    float h = hash11(ck*5.17);
    if(h < .45) continue;
    float sk = ck*70. + 35.;
    float side = hash11(ck*2.3) < .5 ? -1. : 1.;
    vec3 C = vec3(px(sk) + side*(16. + 18.*hash11(ck*7.1)), py(sk) + 2. + 10.*(hash11(ck*3.9) - .3), -sk);
    float R = 9. + 8.*hash11(ck*1.7);
    vec3 v = C - ro; float tl = dot(v, rd);
    if(tl < 0. || tl > tHit) continue;
    vec3 cp = ro + rd*tl;
    float dd = length(cp - C)/R;
    if(dd > 1.4) continue;
    float n = n3(cp*.045 + ck)*.75 + n3(cp*.1 + ck*2.)*.25;
    float a = smoothstep(1.3, .2, dd)*smoothstep(.25, .8, n)*.32*smoothstep(0., 25., tl);
    vec3 cc = mix(vec3(.55,.2,.75), vec3(.15,.45,.7), hash11(ck*9.3));
    col = mix(col, cc*(.6 + .6*n) + col*.3, a);
  }
  // v26: near stars and space dust streaming past, so you can feel yourself flying forward
  {
    const float DZ = 7.;
    float fz = fract(s0/DZ);
    for(int i=0;i<14;i++){
      float tz = (float(i) + 1. - fz)*DZ;          // distance ahead of the camera along -z
      if(-rd.z < .05) break;
      float tt = tz/(-rd.z);
      if(tt > tHit) break;
      vec3 p = ro + rd*tt;
      vec2 rel = p.xy - camPath(-p.z).xy;
      vec2 g = rel/3.2; vec2 gi = floor(g); vec2 f = fract(g) - .5;
      float layer = floor(-p.z/DZ + .5);
      float h = hash12(gi + layer*17.13);
      if(h > .905 && length(rel) > 1.5){
        vec2 o = (hash22(gi + layer*3.7) - .5)*.6;
        float dd = length(f - o)*3.2;
        float near = 1. - float(i)/14.;
        float sz = .018 + .022*near;
        vec3 sc = mix(vec3(.75,.8,1.), vec3(1.,.8,.9), hash12(gi*1.3 + layer));
        col += sc*smoothstep(sz, sz*.35, dd)*(.5 + 1.1*near*near)*(1. + .6*uKick);
      }
    }
  }
  col *= .9 + .2*uIntensity;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uSpin: { value: 0 }, uMass: { value: 1 } });
  let spin = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio, j = ctx.journey;
    spin += ctx.delta * (0.8 + j.surge * 2 + a.bass * 0.4) * ctx.intensity;
    u.uSpin.value = spin;
    u.uMass.value = 1 + a.sub * 0.12 + a.bass * 0.08 + j.surge * 0.08;
  };
  return w;
};
