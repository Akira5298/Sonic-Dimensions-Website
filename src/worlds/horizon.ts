import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD 19 — HORIZON (Post Rock / Atmospheric)
// A slow, wide flight across vast places:
//   0 salt flats · 1 sea cliffs · 2 lighthouse · 3 sunbeam valley
// A perfect mirror of sky, cliffs over a slow grey sea, a lighthouse beam sweeping a storm,
// and light breaking through cloud over a green valley. Build-ups lift the flight.

const FRAG = /* glsl */ `
float px(float s){ return 20.*sin(s*.003) + 8.*sin(s*.011); }
vec3 camPath(float s){ return vec3(px(s), E4(s, 2.2, 9., 7., 16.) + uLift + .5*sin(s*.01), -s); }
${KIT_PRE}

vec3 SUNC;
void setup(){
  SUN = normalize(E43(uDist, vec3(.3, .12, -1.), vec3(-.5, .25, -.8), vec3(.2, .3, -.9), vec3(.1, .45, -.9)));
  SUNC = E43(uDist, vec3(1.05, .75, .5), vec3(1., .9, .8), vec3(.35, .4, .5), vec3(1.25, 1.05, .8));
}

float seaH(vec2 p){
  float t = uTime*.6;
  return .35*sin(p.x*.15 + t) * sin(p.y*.11 + t*.8) + .2*vnoise(p*.25 + t*.2) + .08*vnoise(p*1.1 - t*.3);
}
float landH(vec2 xz, float s, float dx){
  float w1 = envW(1, s), w2 = envW(2, s), w3 = envW(3, s);
  float n = fbm2(xz*.004)*1.4 + .3*vnoise(xz*.05);
  float h = -20.;
  // cliffs on the left
  float e = -dx - (35. + 10.*sin(s*.01));
  h = max(h, mix(-20., e > 0. ? min(e*2., 50.)*(.7 + .5*n) + 4.*vnoise(xz*.08) : -6., w1));
  // rocky islet every so often, with the lighthouse
  float cell = floor(s/120. + .5);
  vec2 ic = vec2(px(cell*120.) + 26., -cell*120.);
  float id_ = length(xz - ic);
  h = max(h, mix(-20., 7.*(1. - smoothstep(6., 22., id_)) + 2.*vnoise(xz*.2) - 1., w2));
  h = max(h, mix(-20., -dx*0. + 24.*smoothstep(25., 120., abs(dx))*(.6 + .6*n) + 3.*n - 2., w3));
  return h;
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  gMat = 0; gId = vec3(0.);
  float w0 = envW(0, s);
  float sea = p.y - (w0 > .99 ? 0. : seaH(p.xz)*(1. - w0)*(1. + envW(2, s)*1.5));
  float d = sea;
  float land = (p.y - landH(p.xz, s, dx))*.55;
  if(land < d){ d = land; gMat = 1; }
  if(w0 > .5){ d = p.y; gMat = 0; }
  // the lighthouse
  float r2 = sdRange(s, envRange(2));
  if(r2 < 120.){
    float cell = floor(s/120. + .5);
    vec3 c = p - vec3(px(cell*120.) + 26., 5., -cell*120.);
    if(inEnv(2, cell*120.)){
      float tower = sdCone(c, 2.2, 22.);
      tower = max(tower, c.y - 17.);
      float top = sdCyl(c - vec3(0., 18.2, 0.), 1.1, 1.2);
      float cap = sdCone(c - vec3(0., 19.3, 0.), 1.4, 1.6);
      float house = sdBox(c - vec3(4., 1.5, 1.), vec3(2.5, 1.5, 2.));
      float l = min(min(tower, cap), house);
      if(l < d){ d = l; gMat = 2; gId = vec3(c.y, 0., 0.); }
      if(top < d){ d = top; gMat = 3; }
    }
  }
  return d;
}

vec3 clouds(vec3 rd, float cover){
  if(rd.y < .01) return vec3(0.);
  vec2 cp = rd.xz/(rd.y + .12)*.9 + vec2(uTime*.01, -uDist*.002);
  float c = fbm2(cp*.08);
  return vec3(smoothstep(1. - cover, 1.15 - cover*.5, c)*smoothstep(.01, .08, rd.y));
}
vec3 sky(vec3 rd, vec3 ro){
  float s = uDist;
  float y = max(rd.y, 0.);
  vec3 hor = E43(s, vec3(1.15, .62, .36), vec3(.85, .88, .9), vec3(.22, .27, .33), vec3(.95, .9, .8));
  vec3 zen = E43(s, vec3(.22, .38, .78), vec3(.42, .55, .7), vec3(.05, .09, .15), vec3(.35, .55, .85));
  vec3 c = mix(hor, zen, smoothstep(0., .55, y));
  c = mix(c, hor*1.15, exp(-y*14.)*.5);
  float sd = max(dot(rd, SUN), 0.);
  c += SUNC*(pow(sd, 8.)*.18 + pow(sd, 600.)*2.2);
  float cover = E4(s, .62, .6, .85, .58);
  float cl = clouds(rd, cover).x;
  vec3 cc = mix(E43(s, vec3(1., .85, .75), vec3(.95), vec3(.22, .24, .28), vec3(1.)), SUNC, pow(sd, 6.)*.6);
  c = mix(c, cc, cl*.85);
  return c;
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  float dif = max(dot(n, SUN), 0.);
  vec3 amb = mix(vec3(.3,.35,.45), vec3(.5,.55,.65), .5 + .5*n.y)*E4(s, .7, .8, .5, .8);
  if(gMat==0){
    float w0 = envW(0, s);
    vec2 h = abs(fract(p.xz*.35*vec2(1., 1.15) + vec2(.5*floor(p.z*.4), 0.)) - .5);
    float crack = smoothstep(.02, .0, abs(max(h.x*1.7, h.y) - .45));
    vec3 r = reflect(rd, vec3(0., 1., 0.));
    if(w0 > .5){
      vec3 mir = sky(r, p);
      return mix(mir*.92, vec3(.95, .9, .85)*(amb + SUNC*.3), .12 + crack*.35);
    }
    // sea
    float fr = .02 + .98*pow(1. - max(dot(-rd, n), 0.), 5.);
    vec3 deep = E43(s, vec3(.05,.1,.12), vec3(.04,.08,.1), vec3(.01,.055,.07), vec3(.05,.1,.1));
    vec3 c = mix(deep, sky(reflect(rd, n), p), fr);
    c += SUNC*pow(max(dot(reflect(rd, n), SUN), 0.), 120.)*2.;
    return c;
  }
  vec3 alb;
  if(gMat==1){
    float w3 = envW(3, s);
    vec3 rock = mix(vec3(.35,.32,.3), vec3(.5,.47,.42), fbm2(p.xz*.05 + p.y*.02));
    vec3 grass = mix(vec3(.18,.32,.12), vec3(.35,.45,.18), vnoise(p.xz*.03));
    alb = mix(rock, grass, smoothstep(.6, .85, n.y)*(.4 + .6*w3));
  } else if(gMat==2){ alb = mix(vec3(.9,.9,.88), vec3(.7,.12,.1), step(.5, fract(gId.x*.18))); }
  else { return vec3(3., 2.6, 1.8)*(.8 + .4*uGlow); }
  return alb*(amb*ao + SUNC*dif*sh);
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  vec3 haze = sky(normalize(vec3(rd.x, .03, rd.z)), ro);
  float fog = 1. - exp(-t*E4(s, .0007, .0018, .006, .0014)*uAtmos);
  col = mix(col, haze, fog);
  // v25: in the storm a thin break of warm light sits on the horizon under the clouds
  if(!hit || t > 300.) col += vec3(1.,.55,.3)*exp(-abs(rd.y - .02)*45.)*(.2 + .8*pow(max(dot(rd, SUN), 0.), 2.))*.3*envW(2, s);
  // god rays in the valley: soft beams from the sun direction
  float w3 = envW(3, s);
  if(w3 > .01){
    vec3 sd = normalize(SUN);
    float a = atan(dot(rd, cross(sd, vec3(0., 1., 0.))), dot(rd, vec3(0., 1., 0.)));
    float rays = pow(vnoise(vec2(a*14., uTime*.05)), 3.)*pow(max(dot(rd, sd), 0.), 2.);
    col += SUNC*rays*.5*w3*(.6 + .6*uGlow);
  }
  // lighthouse beam sweeping (volumetric)
  float w2 = envW(2, s);
  if(w2 > .01){
    float cell = floor(s/120. + .5) + 1.;
    vec3 lp = vec3(px(cell*120.) + 26., 23.2, -cell*120.);
    float a = uTime*.7;
    vec3 bd = normalize(vec3(cos(a), -.06, sin(a)));
    vec3 w = ro - lp;
    vec3 cr = cross(rd, bd);
    float dist = abs(dot(w, cr))/max(length(cr), 1e-3);
    float along = dot(lp - ro, rd);
    float beam = exp(-dist*.5)*step(0., along)*.35;
    col += vec3(1., .95, .8)*beam*w2;
    // v25: warm glow around the lantern room
    { vec3 v = lp - ro; float tl = dot(v, rd); if(tl > 0. && (!hit || tl < t + 2.)){ float dd = length(v - rd*tl); col += vec3(1.,.75,.4)*(.5/(dd*dd*.15 + .4) + .15*exp(-dd*.25))*.3*w2*exp(-tl*.002); } }
    // the storm comes and goes: heavier rain and lightning, then calmer stretches
    float storm = .35 + .65*smoothstep(-.3, .6, sin(s*.0012 + .5));
    vec2 g = uv*vec2(170., 5.) + vec2(uv.y*14., uTime*14.);
    col += vec3(.6,.65,.7)*step(1. - .04*storm*1.6, hash12(floor(g)))*smoothstep(.5, .1, abs(fract(g.x) - .5))*.1*w2*uAtmos;
    // lightning: a flash over the whole sky and a forked bolt in the distance
    float lc = floor(uTime/5.5), lt = fract(uTime/5.5)*5.5;
    if(hash11(lc) < .6*storm){
      float fl = exp(-lt*6.)*(1. + .6*step(.12, lt)*exp(-(lt - .12)*8.));
      col += vec3(.7,.75,.9)*fl*.35*w2*(hit ? .4 : 1.);
      if(!hit){
        float bx = (hash11(lc*3.) - .5)*1.4;
        float yy = uv.y;
        float jag = bx + .06*sin(yy*23. + lc) + .03*sin(yy*57. + lc*2.) + .015*(hash11(floor(yy*30.) + lc) - .5);
        float bolt = smoothstep(.006, .0, abs(uv.x - jag))*step(-.05, yy)*step(yy, .5);
        col += vec3(.85,.9,1.)*bolt*fl*4.*w2;
      }
    }
    // ships far out at sea, their lights bobbing on the swell
    for(int k=0;k<3;k++){
      float fk = float(k);
      float sz = -s - 180. - mod(fk*130. + uTime*3., 400.);
      vec3 P = vec3(px(-sz) - 40. - 60.*hash11(fk + 2.), 1.2 + .3*sin(uTime + fk*2.), sz);
      float tl = dot(P - ro, rd);
      if(tl < 0. || (hit && tl > t)) continue;
      float dd = length(ro + rd*tl - P);
      col += mix(vec3(1.,.8,.5), vec3(1.,.2,.15), step(1.5, fk))*(.02/(dd*dd + .02))*.6*w2;
    }
  }
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '400.', STEPS: 120, STEPK: '.8' }, 4);
