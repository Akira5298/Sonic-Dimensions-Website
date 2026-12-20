import { KIT_PRE, KIT_MAIN, kitWorld } from './kit';

// WORLD — VELOCITY (Drumstep / Drum & Bass)
// Lava River Run: a low, fast flight down one endless canyon with a river of lava.
// The place stays the same; the detail varies: black basalt columns of different heights,
// lava falls pouring over the rim, thin trickles down the walls, dark crust plates and small
// rock islands drifting in the molten river, and a volcano smoking on the horizon.
// Kicks pump the lava's glow; drops make the volcano erupt and its plume flash with lightning.

const FRAG = /* glsl */ `
float px(float s){ return 12.*sin(s*.0023) + 5.*sin(s*.0071 + 1.); }
vec3 camPath(float s){
  return vec3(px(s), 6.5 + 1.2*sin(s*.009) + uLift*1.2, -s);
}
${KIT_PRE}

float BLUE, ERUPT;
vec3 LAVA, HOTL;
float phC(float s){ return 0.; }   // (no caves: one consistent canyon)
float phO(float s){ return .3; }   // a few small rock islands in the river
float riverW(float s){ return 17. + 3.*sin(s*.0043); }

void setup(){
  SUN = normalize(vec3(0., 1., 0.));
  BLUE = 0.;
  ERUPT = clamp(.55 + .7*uSurge + .25*uGlow, 0., 1.6);
  LAVA = mix(vec3(1., .2, .02), vec3(.06, .3, 1.), BLUE);
  HOTL = mix(vec3(1., .62, .16), vec3(.45, .8, 1.), BLUE);
}

// terrain height: river bed (lava), basalt walls with column steps, crust islands in the delta
float terrain(vec2 xz, out float bank, out float isl){
  float s = -xz.y;
  float dx = xz.x - px(s);
  float a = abs(dx);
  float W = riverW(s);
  bank = smoothstep(W*.5, W*1.6, a);
  // v60: real mountains: jagged ridged peaks with sharp crests and gullies, rising in layers
  float side = sign(dx);
  float u = max(a - W*.5, 0.);
  vec2 m = vec2(s*.016 + side*13., u*.03);
  float r1 = 1. - abs(2.*vnoise(m) - 1.);
  float r2 = 1. - abs(2.*vnoise(m*2.4 + 5.3) - 1.);
  float r3 = 1. - abs(2.*vnoise(m*5.7 + 11.1) - 1.);
  float ridge = r1*r1*.62 + r2*r2*.26 + r3*.12;
  float wall = (9. + 26.*ridge)*(.75 + .5*vnoise(vec2(s*.004, side*7.)));
  float rise = smoothstep(0., 26., u);
  float gul = vnoise(vec2(s*.3, u*.05))*vnoise(vec2(s*.11 + 7., u*.08));
  float bould = vnoise(xz*.45)*.7 + vnoise(xz*1.3)*.25;
  float h = bank*(wall*(.3 + .7*rise) - gul*3. + bould);
  // a taller, sharper range behind, standing out against the glowing ash sky
  vec2 fm = vec2(s*.011 + side*31., a*.022);
  float rf = 1. - abs(2.*vnoise(fm) - 1.);
  float rf2 = 1. - abs(2.*vnoise(fm*2.6 + 9.) - 1.);
  float rf3 = 1. - abs(2.*vnoise(fm*6.1 + 3.) - 1.);
  float far = smoothstep(W*1.6, W*3.2, a)*(14. + 38.*rf*rf + 12.*rf2*rf2 + 3.*rf3);
  h = max(h, far);
  // braided delta: low black crust islands
  isl = smoothstep(.56, .74, vnoise(vec2(dx*.05, s*.025)))*phO(s)*smoothstep(4., 9., a)*(1. - bank);
  h += isl*(1.6 + .6*vnoise(xz*.4));
  // the lava itself: slow heavy swell moving downstream
  h += (1. - bank)*(1. - isl)*.28*vnoise(vec2(dx*.25, s*.22 + uTime*1.4));
  return h - .3;
}

float map(vec3 p){
  float s = -p.z;
  float dx = p.x - px(s);
  float bank, isl;
  float h = terrain(p.xz, bank, isl);
  float d = (p.y - h)*mix(.85, .42, bank);
  gMat = 0; gId = vec3(bank, isl, 0.);
  // lava falls pouring over the canyon rim
  vec3 q = vec3(dx, p.y, p.z);
  float fid = cellZ(q, 110.);
  float fh = hash11(fid*3.7);
  float sF = fid*110.;
  if(false){
    float side = fh > .65 ? 1. : -1.;
    float W = riverW(-p.z);
    float x0 = side*W*1.;
    vec3 fq = q - vec3(x0, 6.5, 0.);
    float wz = 2.2 + 3.*fract(fh*5.);
    float fall = sdBox(fq, vec3(.6, 7.5, wz)) - .4 + .5*vnoise(vec2(fq.z*.8, fq.y*.15 + uTime*.6));
    fall = max(fall, length(fq.xz*vec2(.6, 1.)) - wz - .5);
    if(fall < d){ d = fall; gMat = 1; gId = vec3(fh, side, 0.); }
    glow(fall, .05*(.6 + uGlow), LAVA);
  }
  return d;
}

vec3 sky(vec3 rd, vec3 ro){
  float y = rd.y;
  // ash clouds, lit orange from the lava below and from the volcano
  vec2 cp = rd.xz/(max(y, .02) + .15)*1.6 + vec2(0., uTime*.02);
  float cl = fbm2(cp*.08);
  vec3 c = mix(LAVA*.22 + vec3(.04, .02, .02), vec3(.02, .015, .02), smoothstep(-.02, .35, y));
  c = mix(c, LAVA*.12*(1. - smoothstep(0., .5, y)) + vec3(.05, .03, .03), smoothstep(.45, .75, cl)*.8);
  // a few stars through gaps high up
  vec2 sp = vec2(atan(rd.x, -rd.z), y)*240.;
  c += vec3(.8, .8, 1.)*step(.997, hash12(floor(sp)))*smoothstep(.35, .7, y)*smoothstep(.55, .35, cl);
  // the volcano on the horizon
  float az = atan(rd.x, -rd.z) - .05;
  float prof = .17 - abs(az)*.42 + .012*vnoise(vec2(az*40., 1.));
  prof = max(prof, .02 + .01*vnoise(vec2(az*12., 3.)));
  if(y < 0.){
    // far down the river (beyond the march): the glowing lava haze
    c = mix(LAVA*.75 + HOTL*.15, LAVA*.25, smoothstep(0., -.12, y));
  } else if(y < prof){
    vec3 m = vec3(.025, .02, .022);
    // lava streams running down its flanks
    float stream = smoothstep(.04, 0., abs(fract(az*9. + vnoise(vec2(y*30., az*5.))*.6) - .5))*smoothstep(.0, .14, y)*step(abs(az), .3);
    m += LAVA*stream*(.4 + .8*ERUPT)*smoothstep(prof - .09, prof, y);
    m += LAVA*.15*smoothstep(prof - .02, prof, y)*ERUPT;
    c = m;
  } else {
    // eruption: glowing fountain at the summit and a rising ash plume
    vec2 pq = vec2(az, y - .17);
    float wide = .015 + pq.y*.45;
    float plume = smoothstep(wide, wide*.3, abs(pq.x + .05*sin(pq.y*12. + uTime*.3)))*step(0., pq.y)*smoothstep(.7, .2, pq.y);
    float pf = fbm2(vec2(pq.x*6., pq.y*5. - uTime*.05));
    c = mix(c, vec3(.06, .04, .04) + LAVA*.5*exp(-pq.y*9.)*ERUPT, plume*smoothstep(.25, .6, pf));
    float fountain = exp(-length(pq*vec2(14., 7.))*3.)*ERUPT;
    c += HOTL*fountain*1.6;
    // volcanic lightning in the plume on drops
    float bolt = smoothstep(.004, 0., abs(pq.x - .03 - (vnoise(vec2(pq.y*25., floor(uPhase)))-.5)*.05))*step(.02, pq.y)*step(pq.y, .3);
    c += vec3(.75, .8, 1.)*bolt*uSurge*2.5;
  }
  return c;
}

vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao){
  float s = -p.z;
  float dx = p.x - px(s);
  if(gMat == 1){
    // lava fall: bright streaks racing down the sheet
    // lava fall: long streaks racing down the sheet, crusting darker at the edges
    float st = vnoise(vec2(p.z*1.6 + p.x*.8, p.y*.06 + uTime*1.8));
    float st2 = vnoise(vec2(p.z*4.5 + p.x*2., p.y*.15 + uTime*3.));
    float k = smoothstep(.3, .85, st*.65 + st2*.35);
    vec3 c = mix(LAVA*.5, mix(LAVA*1.4, HOTL*1.9, k), smoothstep(.2, .45, k));
    c *= .55 + .45*max(dot(n, -rd), 0.);
    return c*(1. + .6*uPulse);
  }
  // basalt shared by walls and the cave ceiling
  // v26: irregular cracks in the rock instead of a block grid
  float seam = smoothstep(.93, .99, 1. - abs(2.*vnoise(vec2(s*.6, p.y*.35 + dx*.2)) - 1.));
  // v60: layered basalt: dark strata bands, grainy rock, pale ash settling on the ledges
  float strata = .5 + .5*sin(p.y*1.3 + 3.*vnoise(vec2(s*.04, p.y*.15)) + dx*.04);
  vec3 rock = mix(vec3(.014, .012, .014), vec3(.05, .036, .033), strata*.7)*(.55 + .9*vnoise(p.xz*.7 + p.y*.3));
  rock = mix(rock, vec3(.075, .068, .068), smoothstep(.62, .92, n.y)*smoothstep(6., 18., p.y)*.8);
  seam *= 1. - smoothstep(.5, .9, n.y);
  rock *= 1. - .5*seam;
  if(gMat == 2){
    // lava-tube ceiling: lit from the river below, drips glowing at their tips
    vec3 c = rock + LAVA*.22*max(-n.y, 0.)*(.6 + .4*uPulse);
    c += mix(LAVA, HOTL, .5)*pow(gId.x, 16.)*2.5*(.7 + .5*sin(uTime*3. + gId.y*20.));
    return c*ao;
  }
  float bank = gId.x, isl = gId.y;
  float lava = (1. - smoothstep(.0, .1, bank))*(1. - smoothstep(.1, .4, isl));
  // walls and islands: lit by the lava from below, faint ash light from above
  float toRiver = clamp(dot(n, normalize(vec3(-sign(dx), -.25, 0.)))*.5 + .5, 0., 1.);
  float lavaLight = exp(-max(p.y, 0.)*.3);
  vec3 c = rock*ao;
  c += LAVA*lavaLight*(.012 + .6*toRiver*toRiver*toRiver)*(.8 + .4*uPulse);
  c += vec3(.02, .016, .022)*max(n.y, 0.)*smoothstep(4., 20., p.y);  // faint ash-sky light on the upper slopes
  c += LAVA*seam*lavaLight*.3;  // heat glowing in the rock cracks near the river
  // v60: glowing rim along the crests, backlit by the volcano and the lava haze
  float rim = pow(1. - max(dot(n, -rd), 0.), 3.)*smoothstep(8., 30., p.y);
  c += mix(LAVA, HOTL, .25)*rim*(.12 + .1*ERUPT)*max(-n.z*.5 + .5, .25);
  c += vec3(.03, .022, .024)*max(n.y, 0.)*(1. - phC(s));
  // glowing lava veins in the rock face
  // thin lava trickles running down the walls
  float tc = s*.07;
  float tr = smoothstep(.06, 0., abs(fract(tc + .25*vnoise(vec2(p.y*.12, s*.05))) - .5))*step(.8, hash11(floor(tc + .5)));
  tr *= (1. - smoothstep(.45, .85, n.y))*smoothstep(26., 4., p.y)*step(.15, bank);
  c += mix(LAVA, HOTL, .35)*tr*1.6*(.8 + .4*sin(p.y*.6 + uTime*4.));
  // v26: lava falls pour down the wall face and follow its shape (no flat slabs)
  {
    float fid = floor(s/110. + .5), fh = hash11(fid*3.7);
    float side = fh > .65 ? 1. : -1.;
    float zc = (fid*110.) - s;
    float wz = 2. + 2.5*fract(fh*5.);
    float wob = 1.2*sin(p.y*.25 + fid) + .8*vnoise(vec2(p.y*.15, fid));
    float fw = smoothstep(wz, wz*.3, abs(zc + wob))*step(.3, fh)*step(0., dx*side)*step(.12, bank);
    fw *= smoothstep(30., 18., p.y);
    float st = vnoise(vec2((zc + wob)*1.8, p.y*.08 + uTime*1.6))*.65 + vnoise(vec2((zc + wob)*5., p.y*.2 + uTime*2.6))*.35;
    vec3 fc = mix(LAVA*.7, HOTL*1.8, smoothstep(.35, .8, st));
    c = mix(c, fc*(1. + .5*uPulse), fw*(1. - smoothstep(.55, .9, n.y)*.5));
  }
  if(lava > .001){
    // molten river: dark crust floes drifting downstream, bright lava in between, glowing cracks
    vec2 fp = vec2(dx*.05, (s + uTime*7.)*.022);
    float fl = fbm2(fp*.6);
    float floe = smoothstep(.48, .68, fbm2(fp*.9 + 4.) + .08*vnoise(fp*12.));
    float crack = 1. - abs(2.*fbm2(fp*3.2 + 9.) - 1.);
    crack = smoothstep(.82, .97, crack);
    vec3 L = mix(LAVA*.8, HOTL*1.15, smoothstep(.45, .85, fl));
    L *= 1. + .6*uPulse;
    vec3 cr = vec3(.035, .022, .02) + LAVA*1.1*crack + LAVA*.35*smoothstep(.62, .45, fbm2(fp*.9 + 4.));
    vec3 molten = mix(L, cr, floe*.9);
    c = mix(c, molten, lava);
  }
  return c;
}

vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv){
  float s = uDist;
  float cave = phC(s + 20.);
  // smoky heat haze: orange in the open, dark red in the caves
  vec3 fogC = mix(LAVA*.11 + vec3(.025, .015, .015), LAVA*.06, cave);
  // v60: the haze hangs low over the lava, so the mountains above it keep their dark, sharp shapes
  vec3 hp = ro + rd*t;
  float hf = .3 + .7*exp(-max(hp.y, 0.)*.09);
  if(hit) col = mix(col, fogC, (1. - exp(-t*mix(.0035, .008, cave)*uAtmos))*hf);
  col += gGlowC*.6;
  // embers rising past at speed
  for(int i=0;i<3;i++){
    float fi = float(i);
    float z = fract(fi*.33 - uDist*.004);
    vec2 g = uv*mix(34., 4., z) + vec2(fi*5.7, uTime*(.3 + fi*.2));
    vec2 gi = floor(g);
    vec2 fq = fract(g) - .5; fq.y *= .35;
    float e = step(.94, hash12(gi))*smoothstep(.03 + .05*z, 0., length(fq));
    col += HOTL*e*smoothstep(0., .3, z)*smoothstep(1., .7, z)*1.2;
  }
  // drops: a hot flash from below
  col += LAVA*uSurge*.18*smoothstep(.2, -.4, rd.y);
  return col;
}
${KIT_MAIN}
`;

export const createRenderer = kitWorld(FRAG, { MAXT: '300.', STEPS: 130, STEPK: '.9', LOOK: '9.', BANK: '.7', SHADOW: 0 }, 2);
