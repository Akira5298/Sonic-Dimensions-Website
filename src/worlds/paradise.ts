import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 05 — PARADISE (Tropical House / Deep House)
// A low cinematic flight over tropical water. The ocean is a raymarched multi-octave
// exponential-sine surface (Fresnel reflections, subsurface turquoise, foam, sun glints);
// land is a second heightfield whose shape follows the environment laid out along the path:
//   0 tropical coast · 1 open ocean · 2 archipelago · 3 waterfall canyon · 4 hidden lagoon · 5 golden beach
// Shallow water shows the sand beneath it, shores get foam, cliffs carry waterfalls and mist,
// jungle canopy and sand are shaded with soft sun shadows and aerial perspective.

const FRAG = /* glsl */ `
uniform float uSwell;
uniform float uLift;

float px(float s){ return 34.*sin(s*.0017) + 12.*sin(s*.0043 + 2.); }
vec3 camPath(float s){
  float alt = EP(s, 7., 6., 9., 12., 5., 6.5) + 1.6*sin(s*.006) + uLift;
  return vec3(px(s), alt, -s);
}
${CINECAM}

vec3 SUN; vec3 SUNC;

float ocean(vec2 p, int it){
  float t = uTime*.9;
  float h = 0., w = 1., ws = 0., f = .2, ang = .6;
  for(int i=0;i<28;i++){
    if(i >= it) break;
    vec2 d = vec2(sin(ang), cos(ang));
    float x = dot(d, p)*f + t*sqrt(f)*1.6;
    float wv = exp(sin(x) - 1.);
    float dx = wv*cos(x);
    p -= d*dx*w*.42/f*.18;
    h += wv*w; ws += w;
    w *= .8; f *= 1.19; ang += 1.93;
  }
  return h/ws*uSwell - uSwell*.5;
}

float islandField(vec2 xz, float s){
  vec2 c = vec2(xz.x - px(s), xz.y);
  vec2 id = floor(c/170.);
  float h = -30.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g = id + vec2(i, j);
    vec2 o = hash22(g);
    vec2 ctr = (g + .2 + .6*o)*170.;
    if(abs(ctr.x) < 70.) ctr.x += sign(ctr.x + .01)*70.;
    float r = 30. + 45.*hash12(g*1.7);
    float d = length(c - ctr)/r;
    float peak = 12. + 38.*hash12(g*3.1);
    h = max(h, peak*(1. - d*d)*(.8 + .4*vnoise(c*.03 + g)) - 2.);
  }
  return h;
}

float landH(vec2 xz){
  float s = -xz.y;
  float dx = xz.x - px(s);
  float h = -40.;
  float w0 = envW(0, s), w2 = envW(2, s), w3 = envW(3, s), w4 = envW(4, s), w5 = envW(5, s);
  float n = vnoise(xz*.02)*.6 + vnoise(xz*.07)*.3 + vnoise(xz*.21)*.1;
  if(w0 > .001){
    float e = dx - (80. + 25.*sin(s*.007));
    float hh = clamp(e*.35, -8., 4.) + smoothstep(0., 140., e)*(22. + 25.*n);
    h = max(h, mix(-40., hh, w0));
  }
  if(w2 > .001) h = max(h, mix(-40., islandField(xz, s), w2));
  if(w3 > .001){
    float e = abs(dx) - (34. + 6.*sin(s*.02));
    float hh = e > 0. ? min(e*1.15, 55.)*(.8 + .4*n) + 3.*vnoise(xz*.12) : -10.;
    h = max(h, mix(-40., hh, w3));
  }
  if(w4 > .001){
    float sb = -1.6 + 1.3*smoothstep(.55, .75, vnoise(xz*.012 + 3.)) + .4*vnoise(xz*.1);
    float islet = islandField(xz*1.7, s)*.25;
    h = max(h, mix(-40., max(sb, islet), w4));
  }
  if(w5 > .001){
    float e = -dx - (60. + 15.*sin(s*.005));
    float hh = clamp(e*.08, -6., 2.5) + smoothstep(30., 200., e)*(9. + 14.*n);
    h = max(h, mix(-40., hh, w5));
  }
  return h;
}

float canopy(vec2 xz, float h){
  float veg = smoothstep(2.5, 6., h)*(1. - .85*envW(3, -xz.y));
  if(veg <= 0.) return 0.;
  vec2 c = xz*.35;
  vec2 id = floor(c), f = fract(c) - .5;
  vec2 o = hash22(id) - .5;
  float d = length(f - o*.5);
  return veg*smoothstep(.5, .1, d)*(2.5 + 2.*hash12(id));
}
float landFull(vec2 xz){ float h = landH(xz); return h + canopy(xz, h); }

vec3 sky(vec3 rd){
  float y = max(rd.y, 0.);
  float s = uDist;
  vec3 hor = EP3(s, vec3(1.15,.85,.62), vec3(.7,.9,1.05), vec3(1.15,.72,.5), vec3(.78,.88,.95), vec3(.72,.95,1.05), vec3(1.3,.45,.3));
  vec3 zen = EP3(s, vec3(.1,.3,.66), vec3(.06,.3,.85), vec3(.12,.24,.55), vec3(.1,.28,.55), vec3(.05,.35,.9), vec3(.2,.1,.32));
  vec3 c = mix(hor, zen, pow(y, .35));
  float sd = max(dot(rd, SUN), 0.);
  c += SUNC*(pow(sd, 6.)*.35 + pow(sd, 64.)*1.);
  c += SUNC*smoothstep(.9994, .9997, sd)*12.;
  vec2 cp = rd.xz/(rd.y + .06)*.55 + vec2(uTime*.006, -uDist*.0012);
  float cn = fbm2(cp*.35);
  float cl = smoothstep(.48, .78, cn)*smoothstep(.0, .18, rd.y);
  float lit = .65 + .55*pow(sd, 3.);
  vec3 cc = mix(hor*.95, vec3(1.), .5)*lit;
  cc = mix(cc, hor*.6, smoothstep(.7, .95, cn)*.5);
  c = mix(c, cc, cl*.75);
  return c;
}

vec3 landShade(vec3 p, vec3 rd, float t){
  vec2 e = vec2(.15 + t*.002, 0.);
  float h = landFull(p.xz);
  vec3 n = normalize(vec3(h - landFull(p.xz + e.xy), e.x, h - landFull(p.xz + e.yx)));
  float lh = landH(p.xz);
  float slope = 1. - n.y;
  vec3 sand = vec3(.92,.84,.68);
  vec3 grass = vec3(.16,.32,.1);
  vec3 jungle = vec3(.05,.17,.06);
  vec3 rock = vec3(.38,.33,.3);
  vec3 alb = mix(sand, grass, smoothstep(1.2, 3.5, lh));
  alb = mix(alb, jungle*(.8 + .5*hash12(floor(p.xz*.35))), smoothstep(.1, 1., canopy(p.xz, lh)));
  alb = mix(alb, rock, smoothstep(.35, .7, slope)*smoothstep(3., 6., lh));
  alb *= .85 + .3*vnoise(p.xz*.8);
  alb *= mix(1., .8 + .25*vnoise(vec2(p.y*.35, -p.z*.02)), smoothstep(.4, .8, slope));
  float sh = 1., st = 1.;
  for(int k=0;k<10;k++){
    vec3 q = p + SUN*st;
    float d = q.y - landFull(q.xz);
    sh = min(sh, 6.*d/st);
    st += max(1.5, d*.6);
    if(sh < .02 || st > 160.) break;
  }
  sh = clamp(sh, 0., 1.);
  float dif = max(dot(n, SUN), 0.);
  vec3 skyA = sky(vec3(0., 1., 0.))*.35;
  vec3 c = alb*(SUNC*dif*sh*1.4 + skyA*(.5 + .5*n.y));
  float w3 = envW(3, -p.z);
  if(w3 > .01 && slope > .4){
    float side = sign(p.x - px(-p.z));
    float along = -p.z*.05 + side*17.;
    float col = smoothstep(.78, .86, vnoise(vec2(along, 3.)))*smoothstep(2., 8., p.y);
    float flow = .55 + .45*vnoise(vec2(along*30., p.y*.5 + uTime*5.));
    c = mix(c, vec3(.9,.95,1.)*(.55 + .5*flow)*(.6 + .6*dif), col*w3);
  }
  return c;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  // golden beach: the sun hovers between golden hour and touching the sea, slowly, forever
  float gold = .5 + .5*sin(s0*.0012 + 1.);
  float sunEl = EP(s0, .2, .55, .16, .3, .45, .015 + .13*gold);
  float sunAz = EP(s0, .25, -.3, .4, -.2, -.35, .1);
  SUN = normalize(vec3(sunAz, sunEl, -1.));
  SUNC = EP3(s0, vec3(1.,.75,.48), vec3(1.,.95,.86), vec3(1.,.68,.42), vec3(1.,.85,.7), vec3(1.,.96,.88), mix(vec3(1.,.42,.25), vec3(1.,.7,.42), gold));

  vec3 ro;
  mat3 cam = cineCam(s0, 14., 1.6, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.6)));

  vec3 col = sky(rd);
  float tHit = 1e9;

  float wl = 0.;
  for(int i=0;i<4;i++) wl = max(wl, 1. - envW(1, s0 + float(i)*200.));
  float tLand = 1e9;
  if(wl > .01 && rd.y < .25){
    float t = 1.;
    float k = EP(s0 + 150., .5, .5, .45, .25, .5, .5);
    int N = uQuality < 2 ? 90 : 130;
    for(int i=0;i<130;i++){
      if(i >= N) break;
      vec3 p = ro + rd*t;
      float d = p.y - landFull(p.xz);
      if(d < .003*t){ tLand = t; break; }
      t += max(.25, d*k);
      if(t > 1400. || (p.y > 90. && rd.y > 0.)) break;
    }
  }

  float tSea = 1e9;
  if(rd.y < 0.){
    float tTop = (uSwell*.6 - ro.y)/rd.y;
    float t = max(tTop, 0.);
    float tMax = min((-uSwell*.6 - ro.y)/rd.y + 2., 1400.);
    int coarse = uQuality == 0 ? 7 : uQuality == 1 ? 9 : 11;
    for(int i=0;i<80;i++){
      vec3 p = ro + rd*t;
      float d = p.y - ocean(p.xz, coarse);
      if(d < .002*t) break;
      t += d*.8;
      if(t > tMax) break;
    }
    tSea = min(t, 1400.);
  }

  if(tLand < tSea && tLand < 1e8){
    vec3 p = ro + rd*tLand;
    col = landShade(p, rd, tLand);
    tHit = tLand;
  } else if(tSea < 1e8 && rd.y < 0.){
    vec3 p = ro + rd*tSea;
    int fine = uQuality == 0 ? 14 : uQuality == 1 ? 18 : 24;
    vec2 e = vec2(.02*(1. + tSea*.02), 0.);
    float hc = ocean(p.xz, fine);
    vec3 n = normalize(vec3(hc - ocean(p.xz + e.xy, fine), e.x, hc - ocean(p.xz + e.yx, fine)));
    float depth = -landH(p.xz);
    float calmW = smoothstep(4., .5, depth);
    n = normalize(mix(n, vec3(0,1,0), max(smoothstep(60., 400., tSea), calmW*.6)));
    float fres = .02 + .98*pow(1. - max(dot(-rd, n), 0.), 5.);
    vec3 rf = reflect(rd, n); rf.y = abs(rf.y);
    vec3 refl = sky(rf);
    float hn = hc/uSwell + .5;
    vec3 deep = EP3(-p.z, vec3(.0,.09,.16), vec3(.0,.12,.24), vec3(.0,.1,.18), vec3(.0,.1,.13), vec3(.0,.18,.26), vec3(.03,.05,.13));
    vec3 shallow = vec3(.02,.62,.58);
    float sss = pow(max(dot(rd, SUN)*.5 + .5, 0.), 2.)*max(hn, 0.);
    vec3 water = deep + shallow*sss*.6 + shallow*.08*hn;
    if(depth < 8.){
      vec3 bed = vec3(.85,.8,.62)*(.75 + .25*vnoise(p.xz*.4));
      float caust = pow(vnoise(p.xz*.7 + uTime*.4)*vnoise(p.xz*.9 - uTime*.3 + 7.), 1.5)*2.;
      bed *= SUNC*(.7 + caust*.8);
      float k = exp(-max(depth, 0.)*.45);
      water = mix(water, bed*vec3(.45,.95,.9), k);
    }
    col = mix(water, refl, fres);
    col += SUNC*pow(max(dot(reflect(rd, n), SUN), 0.), 600.)*(14. + uHat*20.);
    float foam = smoothstep(.72, .95, hn)*smoothstep(.45, .7, fbm2(p.xz*.3 + uTime*.05));
    foam += smoothstep(1.2, 0., abs(depth))*(.6 + .4*sin(uTime*1.5 + p.x*.3 + p.z*.2));
    col = mix(col, vec3(.95,.97,.95)*(.55 + .45*max(dot(n, SUN), 0.))*SUNC, clamp(foam, 0., 1.)*.6*smoothstep(160., 20., tSea));
    tHit = tSea;
  }

  if(tHit < 1e8){
    vec3 haze = sky(normalize(vec3(rd.x, .02, rd.z)));
    float fog = 1. - exp(-tHit*.0009*uAtmos);
    vec3 p = ro + rd*tHit;
    fog = max(fog, envW(3, -p.z)*smoothstep(10., 0., p.y)*.35*uAtmos);
    col = mix(col, haze, clamp(fog, 0., 1.));
  }
  col += SUNC*pow(max(dot(rd, SUN), 0.), 4.)*.12;
  // golden beach: sailboats far out at sea and gulls gliding overhead
  float w5 = envW(5, s0);
  if(w5 > .01){
    mat3 ic = transpose(cam);
    float fo = cineFocal(1.6);
    for(int k=0;k<5;k++){
      float fk = float(k);
      float sb = (floor(s0/300.) + fk*.7)*300. + 150. + 220.*hash11(fk + floor(s0/300.));
      vec3 P = vec3(px(sb) + 90. + 160.*hash11(fk*3.3 + floor(s0/300.)), 0., -sb - 260.);
      vec3 l = ic*(P - ro);
      if(l.z <= 1.) continue;
      vec2 sp = l.xy/l.z*fo;
      float sz = 14./l.z;
      vec2 d = (uv - sp)/sz;
      float sail = step(0., d.y)*step(d.y, 1.)*step(0., d.x + .05)*step(d.x, (1. - d.y)*.55);
      float sail2 = step(0., d.y)*step(d.y, .8)*step(d.x, -.06)*step(-(.8 - d.y)*.4, d.x);
      float hull = step(-.12, d.y)*step(d.y, 0.)*step(abs(d.x + .05), .45 + d.y*1.5);
      vec3 sc = mix(vec3(1.,.95,.9), SUNC*1.2, .5);
      col = mix(col, sc*(.6 + .4*step(0., d.x)), max(sail, sail2)*w5);
      col = mix(col, vec3(.05,.04,.05), hull*w5);
    }
    for(int k=0;k<7;k++){
      float fk = float(k);
      vec3 P = ro + vec3(-25. + 12.*sin(uTime*.05 + fk*1.7) + fk*4., 16. + 5.*sin(fk*2.1 + uTime*.1), -70. - 12.*fk + 10.*sin(uTime*.07 + fk));
      vec3 l = ic*(P - ro);
      vec2 sp = l.xy/l.z*fo;
      float sz = 1.4/l.z;
      vec2 d = (uv - sp)/sz;
      float flap = .35*sin(uTime*(5. + fk) + fk*3.);
      float wing = abs(abs(d.x)*(.45 + flap) - d.y + .1*d.x*d.x);
      float bird = smoothstep(.09, .03, wing)*step(abs(d.x), 1.);
      col = mix(col, vec3(.08,.06,.07), bird*w5*.9);
    }
  }
  col *= .9 + .12*uIntensity + uSurge*.12;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uSwell: { value: 1 }, uLift: { value: 0 } });
  let swell = 1, lift = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio, j = ctx.journey;
    const target = 0.9 + a.sub * 0.6 + a.bass * 0.4 + j.surge * 0.3;
    swell += (target - swell) * Math.min(1, ctx.realDelta * 1.2);
    // build-ups lift the flight, breakdowns bring it down close to the water
    const liftT = j.energy * 4 + j.surge * 3 - j.calm * 2.5;
    lift += (liftT - lift) * Math.min(1, ctx.realDelta * 0.35);
    u.uSwell.value = swell * (0.6 + 0.4 * ctx.intensity);
    u.uLift.value = lift * ctx.cameraMove;
  };
  return w;
};
