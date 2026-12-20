// Shared GLSL chunks. All world shaders are GLSL ES 3.00 (WebGL2) RawShaderMaterials.

export const HEADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
out vec4 outColor;

uniform vec2  uRes;
uniform float uTime;
uniform vec2  uMouse;      // -1..1
uniform float uSub, uBass, uMid, uHigh, uLoud;
uniform float uKick, uSnare, uHat, uMelody, uBuild, uDrop, uBeat, uBpm;
uniform float uIntensity;  // 0..2
uniform float uCam;        // camera movement 0..2
uniform float uMotion;     // 0..1
uniform float uStrobeFree; // 0/1
uniform int   uQuality;    // 0..3
uniform float uDensity;    // particle density 0..2
#ifdef FIX_ENV
const float uScene = float(FIX_ENV);
#else
uniform float uScene;      // current scene index
#endif
uniform sampler2D uNoise;  // 256² rgba noise (g = r offset by (37,17))
uniform sampler3D uNoise3; // 64³ tileable: r = value fbm, g = inverted worley
// ── cinematic journey (shared camera + environment progression, see engine/Journey.ts) ──
uniform float uDist;       // distance travelled along the world's camera path (m)
uniform float uSpeed;      // current travel speed (m/s)
#ifdef FIX_ENV
// v10: every world is one environment, fixed at compile time so the GPU only runs that one
const int uEnvA = FIX_ENV, uEnvB = FIX_ENV;
const float uEnvZ = -1e6, uEnvL = 1.;
#else
uniform int   uEnvA, uEnvB;// environment behind / ahead of the boundary
uniform float uEnvZ;       // path distance of the environment boundary centre
uniform float uEnvL;       // half-length of the boundary blend (m)
#endif
uniform float uEnergy;     // 0..1 smoothed musical energy (build-ups raise it)
uniform float uCalm;       // 0..1 breakdown / quiet sections
uniform float uSurge;      // 0..1 decaying drop envelope (portal moments)
uniform vec2  uLook;       // limited, smoothed mouse look offset
uniform float uAtmos;      // 0..2 atmospheric effects (fog, rain, haze) amount

#define PI 3.14159265359
#define TAU 6.28318530718
#define sat(x) clamp(x, 0.0, 1.0)
`;

export const NOISE = /* glsl */ `
float hash11(float p){ p = fract(p*.1031); p *= p+33.33; p *= p+p; return fract(p); }
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
vec2  hash22(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yzx+33.33); return fract((p3.xx+p3.yz)*p3.zy); }
vec3  hash33(vec3 p3){ p3 = fract(p3*vec3(.1031,.1030,.0973)); p3 += dot(p3, p3.yxz+33.33); return fract((p3.xxy+p3.yxx)*p3.zyx); }
float hash13(vec3 p3){ p3 = fract(p3*.1031); p3 += dot(p3, p3.zyx+31.32); return fract((p3.x+p3.y)*p3.z); }

// Texture-based fast noise
float tnoise(vec2 x){ return texture(uNoise, x/256.).r; }
float tnoise3(vec3 x){
  vec3 p = floor(x); vec3 f = fract(x); f = f*f*(3.-2.*f);
  vec2 uv = (p.xy + vec2(37.,17.)*p.z) + f.xy;
  vec2 rg = textureLod(uNoise, (uv+.5)/256., 0.).xy;
  return mix(rg.x, rg.y, f.z);
}
float vnoise(vec2 p){
  vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.-2.*f);
  return mix(mix(hash12(i), hash12(i+vec2(1,0)), u.x), mix(hash12(i+vec2(0,1)), hash12(i+vec2(1,1)), u.x), u.y);
}
float fbm2(vec2 p){ float a=.5, s=0.; mat2 m = mat2(1.6,1.2,-1.2,1.6); for(int i=0;i<5;i++){ s += a*tnoise(p*4.); p = m*p; a*=.5; } return s; }
float fbm3(vec3 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s += a*tnoise3(p); p = p*2.03 + vec3(1.7,9.2,3.1); a*=.5; } return s; }
float n3(vec3 p){ return texture(uNoise3, p).r; }
float w3(vec3 p){ return texture(uNoise3, p).g; }

mat2 rot(float a){ float c=cos(a), s=sin(a); return mat2(c,-s,s,c); }
float smin(float a, float b, float k){ float h = max(k-abs(a-b),0.)/k; return min(a,b) - h*h*k*.25; }
float smax(float a, float b, float k){ return -smin(-a,-b,k); }
float sdBox(vec3 p, vec3 b){ vec3 q = abs(p)-b; return length(max(q,0.)) + min(max(q.x,max(q.y,q.z)),0.); }
float sdBox2(vec2 p, vec2 b){ vec2 q = abs(p)-b; return length(max(q,0.)) + min(max(q.x,q.y),0.); }
float sdTorus(vec3 p, vec2 t){ vec2 q = vec2(length(p.xz)-t.x, p.y); return length(q)-t.y; }
float sdCappedCyl(vec3 p, float h, float r){ vec2 d = abs(vec2(length(p.xz),p.y)) - vec2(r,h); return min(max(d.x,d.y),0.) + length(max(d,0.)); }

vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
vec3 pal(float t, vec3 a, vec3 b, vec3 c, vec3 d){ return a + b*cos(TAU*(c*t+d)); }
float luma(vec3 c){ return dot(c, vec3(.2126,.7152,.0722)); }

// ── environment progression helpers ──
// Environments are laid out along the path: everything at path distance s < uEnvZ belongs to
// uEnvA, beyond it to uEnvB, with a smooth physical blend of 2*uEnvL metres. The visitor sees
// the next environment appear ahead and travels into it.
float envT(float s){ return smoothstep(uEnvZ - uEnvL, uEnvZ + uEnvL, s); }
float pk(int i, float a, float b, float c, float d, float e, float f){ return i==0?a:i==1?b:i==2?c:i==3?d:i==4?e:f; }
vec3 pk3(int i, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 f){ return i==0?a:i==1?b:i==2?c:i==3?d:i==4?e:f; }
/** Per-environment parameter evaluated at path distance s. */
float EP(float s, float a, float b, float c, float d, float e, float f){ return mix(pk(uEnvA,a,b,c,d,e,f), pk(uEnvB,a,b,c,d,e,f), envT(s)); }
vec3 EP3(float s, vec3 a, vec3 b, vec3 c, vec3 d, vec3 e, vec3 f){ return mix(pk3(uEnvA,a,b,c,d,e,f), pk3(uEnvB,a,b,c,d,e,f), envT(s)); }
/** Presence (0..1) of environment k at path distance s. */
float envW(int k, float s){ float t = envT(s); return (uEnvA==k ? 1.-t : 0.) + (uEnvB==k ? t : 0.); }
/** Path-distance range [lo, hi] occupied by environment k (hard boundary at uEnvZ). */
vec2 envRange(int k){
  bool a = uEnvA==k, b = uEnvB==k;
  if(a && b) return vec2(-1e9, 1e9);
  if(a) return vec2(-1e9, uEnvZ);
  if(b) return vec2(uEnvZ, 1e9);
  return vec2(1e9, -1e9);
}
/** Signed distance along the path to a range (negative inside). */
float sdRange(float s, vec2 r){ return max(r.x - s, s - r.y); }

// Camera helper: returns ray direction for screen uv (-aspect..aspect, -1..1)
mat3 lookAt(vec3 ro, vec3 ta, float roll){
  vec3 f = normalize(ta-ro); vec3 r = normalize(cross(f, vec3(sin(roll),cos(roll),0.)));
  vec3 u = cross(r,f); return mat3(r,u,f);
}
`;

/**
 * Shared cinematic camera. Include AFTER defining `vec3 camPath(float s)` (a smooth path that
 * travels toward -z as s grows). Gives look-ahead framing, gentle banking from path curvature,
 * a slow breathing drift (never shake), limited mouse look and a lens that widens on surges.
 */
export const CINECAM = /* glsl */ `
mat3 cineCam(float s, float lookAhead, float bank, out vec3 ro){
  ro = camPath(s);
  vec3 a = camPath(s + lookAhead), b = camPath(s + lookAhead*2.);
  vec3 fw = normalize(a - ro);
  vec3 fw2 = normalize(b - a);
  float turn = fw.x*fw2.z - fw.z*fw2.x;
  float roll = clamp(turn*bank*uCam, -.22, .22);
  vec2 drift = vec2(sin(uTime*.21) + .5*sin(uTime*.37), sin(uTime*.17 + 1.) + .5*sin(uTime*.29))*.010*uCam;
  vec3 r = normalize(cross(fw, vec3(0., 1., 0.)));
  vec3 u = cross(r, fw);
  fw = normalize(fw + r*(uLook.x + drift.x) + u*(uLook.y + drift.y));
  return lookAt(ro, ro + fw, roll);
}
/** Focal length: slightly wider during surges / high energy for a sense of expansion. */
float cineFocal(float base){ return base*(1. - .06*uEnergy - .14*uSurge); }
`;

export const FULLSCREEN_VERT = /* glsl */ `
in vec3 position;
void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
