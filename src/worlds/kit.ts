import { CINECAM } from '../engine/glsl/common';
import { ShaderWorld } from '../engine/ShaderPass';
import type { RendererFactory } from '../engine/types';

// Shared raymarching kit for the v9 worlds (14–25).
// A world supplies, in this order:
//   float px(float s);            path meander (x offset at path distance s)
//   vec3 camPath(float s);        camera path (travels toward -z)
//   ${KIT_PRE}                    (camera, material globals, SDF helpers)
//   void setup();                 per-pixel globals (sun direction, colours…)
//   float map(vec3 p);            scene SDF, sets gMat / gId
//   vec3 sky(vec3 rd, vec3 ro);   background
//   vec3 shade(vec3 p, vec3 n, vec3 rd, float t, float sh, float ao);
//   vec3 post(vec3 col, vec3 ro, vec3 rd, float t, bool hit, vec2 uv);  fog, glow, particles, grade
//   ${KIT_MAIN}
// Tuning defines (pass through ShaderWorld defines): STEPS, MAXT, STEPK, LOOK, BANK, FOCAL, SHADOW (0/1).
// Worlds in this set have four environments; E4/E43 pick a value per environment along the path.

export const KIT_PRE = /* glsl */ `
${CINECAM}
int gMat; vec3 gId;
vec3 SUN;
/** Glow accumulated along the primary ray (map() adds to it only while gAcc is true). */
float gGlow = 0.; vec3 gGlowC = vec3(0.); bool gAcc = false;
void glow(float d, float k, vec3 c){ if(gAcc){ float g = k/(1. + d*d*40.); gGlow += g; gGlowC += c*g; } }
/** true when path distance zs lies inside environment k */
bool inEnv(int k, float zs){ return sdRange(zs, envRange(k)) < 0.; }
/** near(k, s, m): environment k is within m metres of path distance s */
bool near(int k, float s, float m){ return sdRange(s, envRange(k)) < m; }
float sdCapsule(vec3 p, vec3 a, vec3 b, float r){ vec3 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba)/dot(ba, ba), 0., 1.); return length(pa - ba*h) - r; }
float sdCyl(vec3 p, float r, float h){ vec2 d = abs(vec2(length(p.xz), p.y)) - vec2(r, h); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
float sdCone(vec3 p, float r, float h){ float q = length(p.xz); float k = r/h; return max((q - r*(1. - p.y/h))/sqrt(1. + k*k), max(-p.y, p.y - h)); }
float sdSph(vec3 p, float r){ return length(p) - r; }
float sdOct(vec3 p, float s){ p = abs(p); return (p.x + p.y + p.z - s)*.57735027; }
float sdHex(vec3 p, vec2 h){ const vec3 k = vec3(-.8660254, .5, .57735); p = abs(p); p.xy -= 2.*min(dot(k.xy, p.xy), 0.)*k.xy; vec2 d = vec2(length(p.xy - vec2(clamp(p.x, -k.z*h.x, k.z*h.x), h.x))*sign(p.y - h.x), p.z - h.y); return min(max(d.x, d.y), 0.) + length(max(d, 0.)); }
/** cell index of repetition along z with period P (cells centred on multiples of P) */
float cellZ(inout vec3 q, float P){ float id = floor(q.z/P + .5); q.z -= id*P; return id; }
vec3 hsv(float h, float s, float v){ return v*mix(vec3(1.), clamp(abs(fract(h + vec3(0., 2./3., 1./3.))*6. - 3.) - 1., 0., 1.), s); }
`;

export const KIT_MAIN = /* glsl */ `
vec3 calcN(vec3 p, float t){
  vec2 e = vec2(1., -1.)*.0015*(1. + t*.02);
  return normalize(e.xyy*map(p + e.xyy) + e.yyx*map(p + e.yyx) + e.yxy*map(p + e.yxy) + e.xxx*map(p + e.xxx));
}
float softSh(vec3 p, vec3 L){
  float r = 1., t = .05;
  int n = uQuality < 2 ? 14 : 24;
  for(int i=0;i<24;i++){ if(i >= n) break; float h = map(p + L*t); r = min(r, 9.*h/t); t += clamp(h, .06, .8); if(r < .02 || t > 30.) break; }
  return clamp(r, 0., 1.);
}
float calcAO(vec3 p, vec3 n){
  float o = 0., k = 1.;
  for(int i=0;i<5;i++){ float h = .03 + .14*float(i); o += (h - map(p + n*h))*k; k *= .7; }
  return clamp(1. - 2.2*o, 0., 1.);
}
void main(){
  vec2 uv = (gl_FragCoord.xy - .5*uRes)/uRes.y;
  setup();
  vec3 ro;
  mat3 cam = cineCam(uDist, LOOK, BANK, ro);
  vec3 rd = normalize(cam*vec3(uv, cineFocal(FOCAL)));
  float t = .05; bool hit = false;
  int steps = uQuality <= 0 ? STEPS*2/3 : uQuality == 1 ? STEPS*5/6 : STEPS;
  gAcc = true;
  for(int i=0;i<STEPS;i++){
    if(i >= steps) break;
    float d = map(ro + rd*t);
    if(abs(d) < .0006*t + .0008){ hit = true; break; }
    t += d*STEPK;
    if(t > MAXT) break;
  }
  gAcc = false;
  vec3 col;
  if(hit){
    vec3 p = ro + rd*t;
    vec3 n = calcN(p, t);
    map(p); int m = gMat; vec3 id = gId;
    float sh = 1.;
    #if SHADOW
    if(uQuality > 0) sh = softSh(p + n*.02, SUN);
    #endif
    float ao = calcAO(p, n);
    gMat = m; gId = id;
    col = shade(p, n, rd, t, sh, ao);
  } else {
    col = sky(rd, ro);
    t = MAXT;
  }
  col = post(col, ro, rd, t, hit, uv);
  col *= .9 + .12*uIntensity;
  outColor = vec4(max(col, 0.), 1.);
}
`;

export const KIT_DEFAULTS = { STEPS: 110, MAXT: '140.', STEPK: '.85', LOOK: '4.', BANK: '.8', FOCAL: '1.5', SHADOW: 1 };

/**
 * Standard renderer for kit worlds. Extra uniforms every kit world gets:
 *   uPulse  smoothed kick/bass pulse (0..1)
 *   uGlow   musical energy + drop surge (0..~1.5)
 *   uLift   slow camera lift from build-ups (m)
 *   uPhase  accumulated beat phase (for wobbles / strobes that stay in time)
 */
export function kitWorld(frag: string, defines: Partial<typeof KIT_DEFAULTS> & Record<string, string | number> = {}, liftAmount = 3): RendererFactory {
  return (init) => {
    const w = new ShaderWorld(init, KIT_PRE_HEADER + frag, { uPulse: { value: 0 }, uGlow: { value: 0 }, uLift: { value: 0 }, uPhase: { value: 0 } }, { ...KIT_DEFAULTS, ...defines });
    let pulse = 0, glow = 0, lift = 0, phase = 0;
    w.onFrame = (ctx, u) => {
      const a = ctx.audio, j = ctx.journey, dt = ctx.realDelta;
      const pt = Math.max(a.kick, a.bass * 0.7);
      pulse = pt > pulse ? pulse + (pt - pulse) * Math.min(1, dt * 18) : pulse + (pt - pulse) * Math.min(1, dt * 4);
      glow += (j.energy + j.surge * 0.8 + a.build * 0.3 - glow) * Math.min(1, dt * 1.5);
      lift += ((j.energy * 1.2 + j.surge - j.calm * 0.8) * liftAmount - lift) * Math.min(1, dt * 0.35);
      phase += dt * (a.bpm || 120) / 60;
      u.uPulse.value = pulse * ctx.intensity;
      u.uGlow.value = glow;
      u.uLift.value = lift * ctx.cameraMove;
      u.uPhase.value = phase;
    };
    return w;
  };
}
const KIT_PRE_HEADER = `uniform float uPulse, uGlow, uLift, uPhase;
float E4(float s, float a, float b, float c, float d){ return EP(s, a, b, c, d, a, b); }
vec3 E43(float s, vec3 a, vec3 b, vec3 c, vec3 d){ return EP3(s, a, b, c, d, a, b); }
`;
