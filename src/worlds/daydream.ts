import { ShaderWorld } from '../engine/ShaderPass';
import { CINECAM } from '../engine/glsl/common';
import type { RendererFactory } from '../engine/types';

// WORLD 02 — DAYDREAM (Future Bass / Melodic Dubstep)
// Weightless flight through iridescent liquid and crystal in a pastel sky. Six connected places:
//   0 liquid silk · 1 pearl drift · 2 crystal canyon · 3 bubble grotto · 4 mercury sea · 5 crystal bloom
// Surfaces use a thin-film interference model (colour from film thickness and view angle), so the
// iridescence comes from the light, not from a palette cycle. Melody shifts the film thickness,
// bass makes the liquid breathe, build-ups open the flowers.

const FRAG = /* glsl */ `
uniform float uFilm;    // smoothed melody → film thickness shift
uniform float uOpen;    // smoothed build → flowers open

float px(float s){ return 4.*sin(s*.011) + 2.*sin(s*.027 + 1.3); }
float py(float s){ return EP(s, 4., 5., 6., 4., 3.5, 5.) + 1.2*sin(s*.019); }
vec3 camPath(float s){ return vec3(px(s), py(s), -s); }
${CINECAM}

int gMat; vec3 gQ; float gId;
uniform float uPulseD;
float sdOct(vec3 p, float s){ p = abs(p); return (p.x + p.y + p.z - s)*.57735; }
const vec3 SUN = normalize(vec3(.35, .45, -.82));

// thin-film interference: thickness in ~hundreds of nm, cosine of the refraction angle
vec3 film(float th, float c){
  vec3 w = vec3(650., 530., 450.);
  vec3 ph = 2.*1.33*th*c/w*TAU;
  return .5 + .5*cos(ph);
}

vec3 sky(vec3 d){
  float s = uDist;
  float y = d.y;
  vec3 hor = EP3(s, vec3(1.,.8,.82), vec3(1.,.86,.9), vec3(.85,.9,1.), vec3(1.,.86,.8), vec3(.95,.85,.95), vec3(1.,.8,.75));
  vec3 zen = EP3(s, vec3(.42,.42,.9), vec3(.55,.45,.85), vec3(.3,.5,.9), vec3(.4,.6,.8), vec3(.42,.42,.78), vec3(.58,.4,.82));
  // crystal bloom: the light drifts slowly between rose dawn, lilac dusk and gold
  float tod = uDist*.0012;
  vec3 h5 = mix(mix(vec3(1.,.72,.74), vec3(.86,.72,1.), .5 + .5*sin(tod)), vec3(1.,.82,.6), .5 + .5*sin(tod*.63 + 2.));
  vec3 z5 = mix(vec3(.32,.18,.7), vec3(.14,.22,.7), .5 + .5*sin(tod*.8 + 1.)); // v25: deeper sky over the meadow
  float w5 = envW(5, s);
  hor = mix(hor, h5, w5); zen = mix(zen, z5, w5);
  vec3 c = mix(hor, zen, smoothstep(-.05, mix(.6, .4, w5), y));
  c = mix(c, hor*vec3(1.,.95,1.), smoothstep(.0, -.4, y)*.6);
  float sd = max(dot(d, SUN), 0.);
  c += vec3(1.,.92,.85)*(pow(sd, 6.)*.25 + pow(sd, 200.)*.8);
  // soft cloud banks
  if(y > -.2){
    vec2 cu = d.xz/(y + .25)*.6 + vec2(0., -s*.002);
    float cl = smoothstep(.45, .8, fbm2(cu*.35 + uTime*.003));
    c = mix(c, vec3(1.,.97,.99), cl*.5*smoothstep(-.2, .1, y));
  }
  return c;
}

float sdCrystal(vec3 p, float r, float h){
  // hexagonal prism with a pointed tip
  vec3 q = abs(p);
  float hx = max(q.x*.866 + q.z*.5, q.z);
  float body = max(hx - r, max(p.y - h, -p.y - 60.));
  float tipH = r*2.2;
  float cone = max(hx - r*(1. - (p.y - h)/tipH), max(h - p.y, p.y - h - tipH))*.8;
  return min(body, cone);
}

float map(vec3 p){
  float s = -p.z;
  vec3 c = camPath(s);
  vec3 q = p - c;
  float d = 1e3; gMat = 0;

  // 0 · liquid silk: flowing sheets folding above, below and beside the path
  vec2 r0 = envRange(0);
  float s0 = sdRange(s, r0);
  if(s0 < 30.){
    float w1 = 1.8*sin(p.x*.12 + uTime*.25 + s*.03) + 1.2*sin(s*.07 - uTime*.2) + .6*sin(p.x*.3 + s*.11);
    float lower = (q.y + 4.5 - w1*.8)*.6;
    float w2 = 1.6*sin(p.x*.1 - uTime*.2 + s*.05 + 2.) + 1.*sin(s*.09 + uTime*.15);
    float upper = abs(q.y - 7.5 - w2) - .08;
    float w3 = 1.5*sin(q.y*.25 + s*.06 + uTime*.3);
    float side = abs(abs(q.x) - 11. - w3) - .08;
    float t = min(lower, min(upper*.7, side*.7));
    t = max(t, s0);
    if(t < d){ d = t; gMat = 1; gQ = vec3(q.x, q.y, s); }
  }

  // 1 · pearl drift: liquid pearls hanging in the air
  vec2 r1 = envRange(1);
  float s1 = sdRange(s, r1);
  if(s1 < 20.){
    vec3 cs = vec3(9.);
    vec3 g = vec3(q.x + 4.5, p.y + .4*sin(uTime*.3 + s*.02), s);
    vec3 id = floor(g/cs);
    vec3 f = g - (id + .5)*cs;
    float h = hash13(id);
    vec3 o = (hash33(id) - .5)*4.;
    o.y += sin(uTime*.4 + h*6.)*.6;
    float r = .4 + 3.*pow((h - .55)/.45, 2.)*(1. + uBass*.08);
    float t = length(f - o) - r;
    if(h < .55 || length(vec2((id.x + .5)*cs.x - 4.5 + o.x, (id.y + .5)*cs.y + o.y - py(s))) < r + 2.5) t = max(t, 1.);
    t = min(t, max(min(min(cs.x*.5 - abs(f.x), cs.y*.5 - abs(f.y)), cs.z*.5 - abs(f.z)), 0.) + .1);
    t = max(t, s1);
    if(t < d){ d = t; gMat = 2; gQ = f - o; gId = h; }
  }

  // 2 · crystal canyon: faceted spires rising from below and hanging from above
  vec2 r2 = envRange(2);
  float s2 = sdRange(s, r2);
  if(s2 < 20.){
    vec2 cs = vec2(7., 7.);
    vec2 g = vec2(q.x + 3.5, s);
    vec2 id = floor(g/cs);
    vec2 f = g - (id + .5)*cs;
    float h = hash12(id);
    vec2 o = (hash22(id) - .5)*3.;
    float away = abs((id.x + .5)*cs.x - 3.5 + o.x);
    float H = -6. + max(away - 5., 0.)*1.2 + 10.*h;
    vec3 k = vec3(f.x - o.x, p.y, f.y - o.y);
    k.xz *= rot(h*3.);
    k.xy *= rot((h - .5)*.25);
    float t = sdCrystal(k, 1. + 1.4*h, H);
    // hanging crystals from the ceiling
    float h2 = hash12(id + 31.);
    vec3 k2 = vec3(f.x + o.y, -(p.y - 22. + 6.*h2), f.y - o.x);
    k2.xz *= rot(h2*4.);
    t = min(t, sdCrystal(k2, .7 + .9*h2, 6. + 4.*h2));
    if(away < 5.) t = max(t, (p.y - H - 3.));
    t = min(t, max(min(cs.x*.5 - abs(f.x), cs.y*.5 - abs(f.y)), 0.) + .15);
    t = max(t, s2);
    if(t < d){ d = t; gMat = 3; gQ = k; gId = h; }
  }

  // 3 · bubble grotto: soap-film membranes (transparent, handled in the march)
  vec2 r3 = envRange(3);
  float s3 = sdRange(s, r3);
  if(s3 < 20.){
    vec3 cs = vec3(8.);
    vec3 g = vec3(q.x + 4., p.y, s);
    vec3 id = floor(g/cs);
    vec3 f = g - (id + .5)*cs;
    float h = hash13(id + 7.);
    vec3 o = (hash33(id + 2.) - .5)*3.;
    o.y += sin(uTime*.25 + h*6.)*.5;
    float r = 1.2 + 2.2*h;
    float shell = abs(length(f - o) - r) - .015;
    if(h < .25) shell = max(shell, 1.);
    // grotto walls
    float wall = 16. - length(vec2(q.x, (q.y - 3.)*1.3)) + 1.5*n3(p*.05);
    float t = min(shell, max(cs.x*.5 - max(max(abs(f.x), abs(f.y)), abs(f.z)), 0.) + .08);
    t = max(t, s3);
    wall = max(wall, s3);
    if(t < d){ d = t; gMat = 4; gQ = f - o; gId = h; }
    if(wall < d){ d = wall; gMat = 5; gQ = p; }
  }

  // 4 · mercury sea with rising droplets
  vec2 r4 = envRange(4);
  float s4 = sdRange(s, r4);
  if(s4 < 30.){
    float wv = .5*sin(p.x*.25 + uTime*.5) + .4*sin(p.z*.2 - uTime*.4) + .2*sin((p.x - p.z)*.6 + uTime*.9);
    float sea = (p.y + wv*(1. + uBass*.5))*.8;
    vec3 cs = vec3(6., 0., 6.);
    vec2 id = floor(vec2(q.x + 3., s)/6.);
    vec2 f = vec2(q.x + 3., s) - (id + .5)*6.;
    float h = hash12(id + 5.);
    float yy = mod(uTime*(.6 + h*.8) + h*20., 14.) - 1.;
    float drop = length(vec3(f.x, p.y - yy, f.y)) - (.25 + .45*h)*smoothstep(-1., .5, yy);
    if(h < .4) drop = 1e3;
    drop = min(drop, max(3. - max(abs(f.x), abs(f.y)), 0.) + .1);
    float t = min(sea, drop);
    t = max(t, s4);
    if(t < d){ d = t; gMat = 6; gQ = p; }
  }

  // 5 · crystal bloom: a pearl meadow of crystal flowers in two rows, opening as you pass,
  //     giant blooms further out, and clusters of crystal shards in the grass
  vec2 r5 = envRange(5);
  float s5 = sdRange(s, r5);
  if(s5 < 30.){
    float gy = -1.5 + 1.1*sin(p.x*.045 + s*.013)*sin(s*.021) + .5*sin(p.x*.11 - s*.03);
    float ground = (p.y - gy - .5*n3(p*.06))*.8;
    float t = ground;
    int m = 5; vec3 mq = p; float mid = 0.;
    for(int j=0;j<2;j++){
      float fj = float(j);
      float cell = 13. + 11.*fj;
      float off = fj*6.5;
      float ci = floor((s + off)/cell);
      float lz = s + off - (ci + .5)*cell;
      float h = hash11(ci*3.7 + fj*11.);
      float h2 = hash11(ci*7.1 + fj*5.);
      float side = h2 < .5 ? 1. : -1.;
      float sc = j == 0 ? 1.1 + .8*h : 2.6 + 2.*h;
      float X = side*(j == 0 ? 7.5 + 4.*h : 20. + 10.*h);
      float cy = -1. + (j == 0 ? 3. + 2.5*h : 7. + 6.*h)*sc*.5;
      vec3 k = vec3(q.x - X, p.y - cy, lz)/sc;
      k.xz *= rot(h*6.283);
      float open = clamp(.3 + .5*smoothstep(28.*sc, -4., (ci + .5)*cell - off - uDist) + .25*uOpen, 0., 1.);
      float n = 5. + floor(h2*5.);
      float a = atan(k.z, k.x);
      float sa = mod(a + TAU/n*.5, TAU/n) - TAU/n*.5;
      vec3 pp = vec3(cos(sa)*length(k.xz), k.y, sin(sa)*length(k.xz));
      pp.xy *= rot(-(.25 + open*1.)*1.2);
      float pw = 1.1 - .25*fract(h*7.);
      float petal = sdBox(pp - vec3(3.2, 0., 0.), vec3(3., .08 + .12*(1. - pp.x/6.), pw - pp.x*.12)) - .04;
      // inner ring of smaller upright petals
      vec3 ip = pp; ip.xy *= rot(.9 - open*.3);
      petal = min(petal, sdBox(ip - vec3(1.6, .3, 0.), vec3(1.4, .06, .45)) - .03);
      float stem = max(length(k.xz + vec2(.15*sin(k.y*.4), 0.)) - .3, k.y);
      float core = length(k) - .9;
      float f = min(min(petal, stem), core)*sc;
      f = min(f, max(cell*.5 - abs(lz), 0.) + .2);
      if(f < t){ t = f; m = 7; mq = pp; mid = step(core, petal)*step(core, stem) + 2.*floor(fract(h*13.1)*8.); }
    }
    // crystal shard clusters in the meadow (off the path)
    vec2 sg = vec2(q.x, s)/6.;
    vec2 sid = floor(sg);
    float hs = hash12(sid + 9.);
    vec2 so = (sid + .5 + (hash22(sid) - .5)*.6)*6.;
    if(abs(so.x) > 3.5 && hs > .6){
      vec3 c3 = vec3(q.x - so.x, p.y - gy, s - so.y);
      float sh = 1e9;
      for(int i=0;i<3;i++){
        float fi = float(i);
        vec3 cc = c3 - vec3((fi - 1.)*.7, 0., sin(fi*2.3 + hs*9.)*.5);
        cc.xy *= rot((fi - 1.)*.35 + (hs - .7));
        float hh = (.9 + 1.4*fract(hs*17. + fi*.37))*(.7 + .6*hs);
        sh = min(sh, sdOct(cc*vec3(1., .3/hh, 1.), .45)*hh*.8);
      }
      sh = min(sh, max(3. - max(abs(sg.x - sid.x - .5), abs(sg.y - sid.y - .5))*6., 0.) + .3);
      if(sh < t){ t = sh; m = 3; mq = c3; mid = fract(hs*5.3); }
    }
    t = max(t, s5);
    if(t < d){ d = t; gMat = m; gQ = mq; gId = mid; }
  }  return d;
}

vec3 calcN(vec3 p, float t){
  vec2 e = vec2(.002 + .0005*t, 0.);
  return normalize(vec3(map(p+e.xyy)-map(p-e.xyy), map(p+e.yxy)-map(p-e.yxy), map(p+e.yyx)-map(p-e.yyx)));
}

vec3 shade(vec3 p, vec3 rd, vec3 n, int mat, vec3 lq, float id, float t){
  float s = -p.z;
  float cv = max(dot(-rd, n), 0.);
  float fre = pow(1. - cv, 4.);
  vec3 rf = reflect(rd, n);
  vec3 env = sky(rf);
  float dif = max(dot(n, SUN), 0.)*.7 + .3;
  float spec = pow(max(dot(rf, SUN), 0.), 60.);
  float th = 380. + 260.*n3(p*.04 + uTime*.01) + uFilm*120.;
  vec3 fc = film(th, cv*.8 + .2);
  vec3 c = vec3(0.);
  if(mat == 1){        // liquid silk: pearlescent sheets
    vec3 base = mix(vec3(1.,.88,.95), vec3(.85,.85,1.), .5 + .5*sin(lq.z*.02));
    c = base*dif*.75 + fc*(.25 + .6*fre)*env + spec*.8;
  } else if(mat == 2){ // pearls
    vec3 base = mix(vec3(1.,.9,.93), vec3(.9,.92,1.), id);
    c = base*(.75 + .35*dif) + fc*(.15 + fre)*env + spec*1.6 + env*pow(1. - cv, 2.)*.35;
  } else if(mat == 3){ // crystal: reflection + inner glow tinted by the film
    vec3 inner = mix(vec3(.45,.7,1.), vec3(1.,.55,.8), id)*(.25 + .6*pow(1. - abs(dot(rd, n)), 2.));
    float facet = .6 + .4*abs(dot(n, normalize(vec3(.3, .9, .2))));
    c = inner*dif*facet + env*(.1 + .7*fre) + fc*.35*fre + spec*2.;
    // meadow shards glow softly from inside, brighter toward their tips
    c += envW(5, s)*mix(vec3(.75,.55,1.), vec3(.5,.85,1.), id)*(.35 + .5*smoothstep(0., 2., lq.y))*(1. + uPulseD);
  } else if(mat == 5){ // grotto walls / pearl meadow: soft nacre
    vec3 base = mix(vec3(.9,.85,.95), mix(vec3(.38,.42,.72), vec3(.85,.5,.7), n3(p*.02)), envW(5, s));
    c = base*(dif*.6 + .2) + fc*.25*(.3 + fre);
    // v25: the meadow floor mirrors the sky softly, like wet glass
    c += env*fre*.35*envW(5, s);
    c *= .85 + .15*n3(p*.3);
  } else if(mat == 6){ // mercury: soft chrome
    c = env*(.45 + .55*fre)*vec3(.92,.93,1.) + spec*3.;
    c *= (.55 + .3*smoothstep(-.3, .6, rf.y));
    c = mix(c, c*fc*1.4, .2);
  } else if(mat == 7){ // crystal petals, glowing heart
    float hue = floor(id*.5)/8.;
    if(mod(id, 2.) > .5){
      c = mix(vec3(1.,.85,.6), vec3(.75,.9,1.), step(.6, hue))*(1.6 + uEnergy + uSurge);
    } else {
      vec3 tint = .6 + .4*cos(6.283*(hue + vec3(0., .33, .67)));
      vec3 inner = mix(vec3(1.,.45,.75), tint*tint, .6);
      inner = mix(inner, vec3(.7,.75,1.), .3 + .3*sin(lq.x*.6));
      c = inner*(dif*.6 + .25) + env*.4*fre + fc*.5*(.3 + fre) + spec;
      c += vec3(1.,.85,.65)*exp(-lq.x*.5)*.25;
    }
  }
  return c;
}

void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  float s0 = uDist;
  vec3 ro;
  mat3 cam = cineCam(s0, 9., 1.4, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(1.3)));
  vec3 bg = sky(rd);
  vec3 col = vec3(0.);
  float trans = 1.;   // transmittance through soap films

  float t = .05; bool hit = false; int mat = 0; vec3 lq; float id = 0.;
  int N = uQuality < 2 ? 120 : 160;
  int films = 0;
  for(int i=0;i<160;i++){
    if(i >= N) break;
    vec3 p = ro + rd*t;
    float d = map(p);
    if(d < min(.0015*t, .03)){
      if(gMat == 4 && films < 4){
        // soap film: add its reflection and keep going through it
        vec3 n = calcN(p, t);
        float cv = abs(dot(rd, n));
        vec3 fc = film(300. + 500.*n3(p*.08 + uTime*.02) + uFilm*150., cv);
        float r = .06 + .5*pow(1. - cv, 3.);
        col += trans*(fc*sky(reflect(rd, n))*r*1.6 + vec3(1.)*pow(max(dot(reflect(rd, n), SUN), 0.), 80.)*.8);
        trans *= 1. - r*.6;
        films++;
        t += .08;
        continue;
      }
      hit = true; mat = gMat; lq = gQ; id = gId;
      break;
    }
    t += d*.85;
    if(t > 260.) break;
  }
  vec3 fogC = mix(EP3(s0, vec3(1.,.86,.9), vec3(.97,.88,.95), vec3(.82,.88,1.), vec3(.95,.88,.95), vec3(.88,.86,.96), vec3(1.,.86,.86)), bg, .5);
  if(hit){
    vec3 p = ro + rd*t;
    vec3 n = calcN(p, t);
    vec3 c = shade(p, rd, n, mat, lq, id, t);
    float fd = EP(s0, .006, .005, .005, .01, .004, .0025)*uAtmos;
    c = mix(c, fogC, 1. - exp(-t*fd));
    col += trans*c;
  } else {
    col += trans*bg;
  }
  // a soft glow toward the sun, stronger with energy
  col += vec3(1.,.9,.85)*pow(max(dot(rd, SUN), 0.), 4.)*.1*(1. + uEnergy + uSurge)*uAtmos;
  // drifting pollen of light
  if(envW(5, s0) > .01){
    for(int i=0;i<2;i++){
      float sc = 22. + 18.*float(i);
      vec2 g = uv*sc + vec2(sin(uTime*.2 + float(i))*2., uTime*(.25 + .15*float(i)) + s0*.04*float(i + 1));
      vec2 gi = floor(g);
      float pm = step(.93, hash12(gi + float(i)*17.))*smoothstep(.12, .0, length(fract(g) - .5 - (hash22(gi) - .5)*.5));
      col += vec3(1.,.9,.8)*pm*(.35 + .5*uMelody)*envW(5, s0);
    }
  }
  col *= .93 + .1*uIntensity;
  outColor = vec4(col, 1.);
}
`;

export const createRenderer: RendererFactory = (init) => {
  const w = new ShaderWorld(init, FRAG, { uFilm: { value: 0 }, uOpen: { value: 0 }, uPulseD: { value: 0 } });
  let film = 0, open = 0, pulse = 0;
  w.onFrame = (ctx, u) => {
    const a = ctx.audio;
    const dt = Math.min(ctx.realDelta, 0.1);
    film += (a.melody - film) * Math.min(1, dt * 0.8);
    open += (Math.max(a.build, a.drop) - open) * Math.min(1, dt * 0.6);
    u.uFilm.value = film;
    u.uOpen.value = open;
    pulse = Math.max(pulse * Math.exp(-dt * 5), a.kick * ctx.intensity);
    u.uPulseD.value = pulse;
  };
  return w;
};
