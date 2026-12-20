import * as THREE from 'three';
import { ShaderPass, makeTarget } from './ShaderPass';
import type { TransitionStyle } from '../config/types';

const SCENE_STYLES: Record<TransitionStyle, number> = { dissolve: 0, glitch: 1, ink: 2, warp: 3, lightleak: 4, flash: 5, portal: 6 };
const WORLD_STYLES = { wormhole: 0, portal: 1, fold: 2, shatter: 3 } as const;

const HASH = /* glsl */ `
float h12(vec2 p){ vec3 p3 = fract(vec3(p.xyx)*.1031); p3 += dot(p3, p3.yzx+33.33); return fract((p3.x+p3.y)*p3.z); }
float vn(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.-2.*f);
  return mix(mix(h12(i),h12(i+vec2(1,0)),u.x), mix(h12(i+vec2(0,1)),h12(i+vec2(1,1)),u.x), u.y); }
float fb(vec2 p){ float s=0., a=.5; for(int i=0;i<4;i++){ s+=a*vn(p); p*=2.03; a*=.5;} return s; }
`;

/** Pre pass: scene snapshot blending + motion trails (HDR). */
const PRE = /* glsl */ `
uniform sampler2D tHDR, tSnap, tPrev;
uniform vec2 uRes; uniform float uBlend; uniform int uStyle; uniform float uTrail; uniform float uTime;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  vec3 live = texture(tHDR, uv).rgb;
  vec3 col = live;
  if(uBlend < 1.0){
    float t = uBlend; float e = t*t*(3.-2.*t);
    vec2 suv = uv; vec2 c = uv-.5;
    float m;
    if(uStyle==1){ // glitch: blocks swap with jitter
      vec2 blk = floor(uv*vec2(24.,14.)); float r = h12(blk+floor(uTime*20.));
      m = step(r, e*1.15 - .05);
      suv.x += (h12(vec2(blk.y, floor(uTime*30.)))-.5)*.08*(1.-e);
    } else if(uStyle==2){ // ink: fbm mask blooming from centre
      float n = fb(uv*4.+uTime*.1)*.8 + length(c)*.9;
      m = smoothstep(e*1.9-.25, e*1.9, n) ; m = 1.-m;
    } else if(uStyle==3){ // warp: old frame zooms away
      suv = .5 + c*(1.-.35*e); m = e;
    } else if(uStyle==4){ // light leak: luminous crossfade
      m = smoothstep(0., 1., e + (fb(uv*2.+uTime*.2)-.5)*.6*(1.-abs(2.*e-1.)));
    } else if(uStyle==5){ // flash (soft, strobe-safe ramp)
      m = e;
    } else if(uStyle==6){ // portal: the old reality streams outward past the camera while the
      // new one opens from the centre through a soft, luminous iris
      vec2 ca = c; ca.x *= uRes.x/uRes.y;
      float r = length(ca);
      suv = .5 + c/(1. + e*e*2.2);
      float rad = e*e*1.25;
      float n = fb(vec2(atan(ca.y, ca.x)*2., uTime*.6))*.08;
      m = smoothstep(rad + .04, rad - .04, r + n);
    } else { // dissolve with noisy edge
      float n = fb(uv*6.);
      m = smoothstep(n-.15, n+.15, e*1.3-.15);
    }
    vec3 snap = texture(tSnap, suv).rgb;
    col = mix(snap, live, sat(m));
    if(uStyle==4) col += vec3(1.,.75,.5)*sin(e*3.1416)*.35*fb(uv*3.-uTime*.3);
    if(uStyle==5) col += vec3(1.)*sin(e*3.1416)*.25;
    if(uStyle==6){
      vec2 ca = c; ca.x *= uRes.x/uRes.y;
      float rim = exp(-abs(length(ca) - e*e*1.25)*28.)*sin(e*3.1416);
      col += mix(vec3(1.,.85,.7), live, .5)*rim*.6;
    }
    if(uStyle==1){ float lines = step(.5, fract(uv.y*uRes.y*.25)); col.r = mix(col.r, texture(tSnap, suv+vec2(.01,0)).r, (1.-e)*lines*.5); }
  }
  if(uTrail > 0.0){
    vec3 prev = texture(tPrev, uv).rgb;
    col = max(col, prev*uTrail);
  }
  outColor = vec4(col, 1.);
}
`.replace(/sat\(/g, 'clamp01(');

const PRE_FULL = 'float clamp01(float x){return clamp(x,0.,1.);}\n' + HASH + PRE;

const PREFILTER = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform float uThreshold; uniform vec2 uRes;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  vec3 c = texture(tSrc, uv + uTexel*vec2(-.5,-.5)).rgb + texture(tSrc, uv + uTexel*vec2(.5,-.5)).rgb
         + texture(tSrc, uv + uTexel*vec2(-.5,.5)).rgb + texture(tSrc, uv + uTexel*vec2(.5,.5)).rgb;
  c *= .25;
  c = min(c, vec3(40.));
  float br = max(c.r, max(c.g, c.b));
  float knee = uThreshold*.5;
  float soft = clamp(br - uThreshold + knee, 0., 2.*knee); soft = soft*soft/(4.*knee+1e-4);
  float contrib = max(soft, br-uThreshold)/max(br, 1e-4);
  outColor = vec4(c*contrib, 1.);
}`;

const DOWN = /* glsl */ `
uniform sampler2D tSrc; uniform vec2 uTexel; uniform vec2 uRes;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes; vec2 o = uTexel;
  vec3 s = texture(tSrc, uv).rgb*4.;
  s += texture(tSrc, uv-o).rgb; s += texture(tSrc, uv+o).rgb;
  s += texture(tSrc, uv+vec2(o.x,-o.y)).rgb; s += texture(tSrc, uv-vec2(o.x,-o.y)).rgb;
  outColor = vec4(s/8., 1.);
}`;

const UP = /* glsl */ `
uniform sampler2D tSrc, tBase; uniform vec2 uTexel; uniform vec2 uRes; uniform float uRadius;
void main(){
  vec2 uv = gl_FragCoord.xy/uRes; vec2 o = uTexel*uRadius;
  vec3 s = texture(tSrc, uv+vec2(-o.x*2.,0.)).rgb + texture(tSrc, uv+vec2(o.x*2.,0.)).rgb
         + texture(tSrc, uv+vec2(0.,-o.y*2.)).rgb + texture(tSrc, uv+vec2(0.,o.y*2.)).rgb;
  s += (texture(tSrc, uv+vec2(-o.x,o.y)).rgb + texture(tSrc, uv+vec2(o.x,o.y)).rgb
      + texture(tSrc, uv+vec2(-o.x,-o.y)).rgb + texture(tSrc, uv+vec2(o.x,-o.y)).rgb)*2.;
  outColor = vec4(s/12. + texture(tBase, uv).rgb, 1.);
}`;

const COMPOSITE = /* glsl */ `
uniform sampler2D tPre, tBloom;
uniform vec2 uRes, uShake;
uniform float uTime, uExposure, uBloom, uSat, uContrast, uBright, uChroma, uGrain, uVignette;
uniform vec3 uShadowTint, uHighTint;
uniform float uTrans; uniform int uTransStyle; uniform vec3 uTint; uniform float uFade;
uniform vec4 uShock[4]; // v35 touch shockwaves: xy = centre (uv), z = age 0..1, w = strength
vec2 shockUV(vec2 uv, out float ring){
  ring = 0.;
  float asp = uRes.x/uRes.y;
  for(int i=0;i<4;i++){
    vec4 s = uShock[i];
    if(s.w<=0. || s.z>=1.) continue;
    vec2 d = uv - s.xy; d.x *= asp;
    float r = length(d);
    float R = s.z*.62;                       // ring radius grows outwards
    float w = .045 + s.z*.06;                // and softens
    float fall = (1.-s.z); fall *= fall;
    float k = exp(-pow((r-R)/w, 2.)) * fall * s.w;
    vec2 dir = r>1e-4 ? d/r : vec2(0.);
    dir.x /= asp;
    uv -= dir * k * .028;                    // push the picture outward, like a bass hit
    ring += k;
  }
  return uv;
}
vec3 acesFit(vec3 v){
  const mat3 i = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
  const mat3 o = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
  v = i*v; vec3 a = v*(v+0.0245786)-0.000090537; vec3 b = v*(0.983729*v+0.4329510)+0.238081; return o*(a/b);
}
vec3 toSRGB(vec3 c){ c = clamp(c,0.,1.); return mix(c*12.92, 1.055*pow(c, vec3(1./2.4))-.055, step(.0031308, c)); }

vec2 transUV(vec2 uv, out float tunnel){
  tunnel = 0.;
  float a = abs(uTrans); if(a<=0.) return uv;
  vec2 c = uv-.5; c.x *= uRes.x/uRes.y;
  float r = length(c); float ang = atan(c.y,c.x);
  float k = smoothstep(0.,1.,a);
  if(uTransStyle==0){ // wormhole: swirl + zoom into the centre
    float sw = k*k*6.*(1.-r);
    ang += sw*sign(uTrans);
    r = mix(r, pow(r, 1.+k*2.)*(1.+k*3.), k);
    tunnel = k;
  } else if(uTransStyle==1){ // portal: iris ring
    r *= 1. + k*k*2.5; ang += k*.6;
    tunnel = k;
  } else if(uTransStyle==2){ // fold: soft lens blur-like ripple
    r += sin(r*30. - uTime*6.)*.02*k; tunnel = k;
  } else { // shatter: voronoi-ish shard offsets
    vec2 cell = floor(uv*vec2(9.,6.)+ fb(uv*3.)*2.);
    vec2 off = (vec2(h12(cell), h12(cell+7.))-.5)*.25*k*k;
    tunnel = k;
    vec2 q = uv + off; return q;
  }
  c = vec2(cos(ang), sin(ang))*r; c.x /= uRes.x/uRes.y;
  return c+.5;
}

void main(){
  vec2 uv = gl_FragCoord.xy/uRes;
  float tunnel; vec2 tuv = transUV(uv + uShake, tunnel);
  float shock; tuv = shockUV(tuv, shock);
  vec2 cc = tuv-.5;
  float ca = uChroma*(.0015 + dot(cc,cc)*.012) + tunnel*.02 + shock*.035;
  vec3 hdr;
  hdr.r = texture(tPre, tuv + cc*ca*1.).r;
  hdr.g = texture(tPre, tuv).g;
  hdr.b = texture(tPre, tuv - cc*ca*1.).b;
  vec3 bl = texture(tBloom, tuv).rgb;
  vec3 col = hdr + bl*uBloom;

  // world transition overlay: tunnel of streaks tinted by destination
  if(tunnel>0.){
    vec2 c = uv-.5; c.x *= uRes.x/uRes.y; float r = length(c); float a = atan(c.y,c.x);
    float streak = pow(vn(vec2(a*12., 1./(r+.05) + uTime*6.)), 6.) * smoothstep(.0,.5,r);
    vec3 tcol = uTint*(streak*4. + .15/(r+.08)*.3);
    float peak = smoothstep(.2,1.,tunnel);
    col = mix(col, col*.4 + tcol, peak*.85);
    col += uTint*peak*peak*1.2*smoothstep(.6,.0,r);
  }

  col *= uExposure;
  col = acesFit(col*0.85);
  // grade
  float l = dot(col, vec3(.2126,.7152,.0722));
  col = mix(vec3(l), col, uSat);
  // filmic split-tone: tint shadows and highlights separately
  float lw = smoothstep(.05, .75, l);
  col *= mix(uShadowTint, uHighTint, lw);
  col = (col-.5)*uContrast+.5 + (uBright-1.)*.25;
  col = clamp(col, 0., 1.);
  // vignette
  vec2 v = uv-.5; v.x *= uRes.x/uRes.y*.8;
  col *= mix(1., smoothstep(.95, .2, length(v)), uVignette);
  col = toSRGB(col);
  // film grain (applied in display space, luminance weighted)
  float g = h12(gl_FragCoord.xy + fract(uTime*7.31)*vec2(113.,71.)) - .5;
  col += g*uGrain*(1.-l*.6);
  col *= uFade;
  outColor = vec4(col, 1.);
}`;

export interface PostSettings {
  exposure: number;
  bloom: number;
  bloomThreshold: number;
  saturation: number;
  contrast: number;
  brightness: number;
  chroma: number;
  grain: number;
  vignette: number;
  trails: number;
  shake: [number, number];
  shadowTint?: [number, number, number];
  highlightTint?: [number, number, number];
  fade: number;
}

export class PostFX {
  renderer: THREE.WebGLRenderer;
  pre: ShaderPass;
  prefilter: ShaderPass;
  down: ShaderPass;
  up: ShaderPass;
  composite: ShaderPass;
  preA!: THREE.WebGLRenderTarget;
  preB!: THREE.WebGLRenderTarget;
  snap!: THREE.WebGLRenderTarget;
  mips: THREE.WebGLRenderTarget[] = [];
  ups: THREE.WebGLRenderTarget[] = [];
  w = 1;
  h = 1;
  sceneBlend = 1;
  sceneBlendDur = 1.5;
  sceneStyle = 0;
  trans = 0;
  transStyle = 0;
  tint = new THREE.Vector3(1, 1, 1);
  bloomLevels = 5;

  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    const tex = (): THREE.IUniform => ({ value: null });
    this.pre = new ShaderPass(PRE_FULL, {
      tHDR: tex(), tSnap: tex(), tPrev: tex(), uRes: { value: new THREE.Vector2() }, uBlend: { value: 1 },
      uStyle: { value: 0 }, uTrail: { value: 0 }, uTime: { value: 0 },
    }, { common: false });
    this.prefilter = new ShaderPass(PREFILTER, { tSrc: tex(), uTexel: { value: new THREE.Vector2() }, uThreshold: { value: 1 }, uRes: { value: new THREE.Vector2() } }, { common: false });
    this.down = new ShaderPass(DOWN, { tSrc: tex(), uTexel: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() } }, { common: false });
    this.up = new ShaderPass(UP, { tSrc: tex(), tBase: tex(), uTexel: { value: new THREE.Vector2() }, uRes: { value: new THREE.Vector2() }, uRadius: { value: 1 } }, { common: false });
    this.composite = new ShaderPass(HASH + COMPOSITE, {
      tPre: tex(), tBloom: tex(), uRes: { value: new THREE.Vector2() }, uShake: { value: new THREE.Vector2() },
      uTime: { value: 0 }, uExposure: { value: 1 }, uBloom: { value: 1 }, uSat: { value: 1 }, uContrast: { value: 1 },
      uBright: { value: 1 }, uChroma: { value: 0 }, uGrain: { value: 0 }, uVignette: { value: 0 },
      uShadowTint: { value: new THREE.Vector3(1, 1, 1) }, uHighTint: { value: new THREE.Vector3(1, 1, 1) },
      uTrans: { value: 0 }, uTransStyle: { value: 0 }, uTint: { value: this.tint }, uFade: { value: 1 },
      uShock: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 1, 0)) },
    }, { common: false });
    this.setSize(2, 2);
  }

  setSize(w: number, h: number) {
    this.w = w;
    this.h = h;
    [this.preA, this.preB, this.snap, ...this.mips, ...this.ups].forEach((t) => t?.dispose());
    this.preA = makeTarget(w, h);
    this.preB = makeTarget(w, h);
    this.snap = makeTarget(w, h);
    this.mips = [];
    this.ups = [];
    let mw = Math.max(1, w >> 1), mh = Math.max(1, h >> 1);
    for (let i = 0; i < this.bloomLevels; i++) {
      this.mips.push(makeTarget(mw, mh));
      this.ups.push(makeTarget(mw, mh));
      mw = Math.max(1, mw >> 1);
      mh = Math.max(1, mh >> 1);
    }
  }

  /** Freeze the current frame so the next scene can blend out of it. */
  beginSceneBlend(style: TransitionStyle, duration: number) {
    // copy last pre output into snap
    const last = this.preA;
    this.down.uniforms.tSrc.value = last.texture;
    this.down.uniforms.uTexel.value.set(0, 0);
    this.down.uniforms.uRes.value.set(this.w, this.h);
    this.down.render(this.renderer, this.snap);
    this.sceneStyle = SCENE_STYLES[style] ?? 0;
    this.sceneBlend = 0;
    this.sceneBlendDur = Math.max(0.05, duration);
  }

  /** v35: a short outward shockwave from a tap / click (x, y in 0..1, y up). */
  private shocks: { x: number; y: number; t0: number }[] = [];
  addShock(x: number, y: number) {
    this.shocks.push({ x, y, t0: performance.now() });
    if (this.shocks.length > 4) this.shocks.shift();
  }

  setWorldTransition(value: number, style: keyof typeof WORLD_STYLES, tint: [number, number, number]) {
    this.trans = value;
    this.transStyle = WORLD_STYLES[style] ?? 0;
    this.tint.set(...tint);
  }

  render(hdr: THREE.WebGLRenderTarget, s: PostSettings, time: number, dt: number) {
    const r = this.renderer;
    if (this.sceneBlend < 1) this.sceneBlend = Math.min(1, this.sceneBlend + dt / this.sceneBlendDur);

    // 1. pre (scene blend + trails) → preB, then swap so preA holds the newest
    const pu = this.pre.uniforms;
    pu.tHDR.value = hdr.texture;
    pu.tSnap.value = this.snap.texture;
    pu.tPrev.value = this.preA.texture;
    pu.uRes.value.set(this.w, this.h);
    pu.uBlend.value = this.sceneBlend;
    pu.uStyle.value = this.sceneStyle;
    pu.uTrail.value = s.trails;
    pu.uTime.value = time;
    this.pre.render(r, this.preB);
    [this.preA, this.preB] = [this.preB, this.preA];

    // 2. bloom
    let src: THREE.WebGLRenderTarget = this.preA;
    const useBloom = s.bloom > 0.001;
    if (useBloom) {
      const pf = this.prefilter.uniforms;
      pf.tSrc.value = src.texture;
      pf.uTexel.value.set(1 / src.width, 1 / src.height);
      pf.uThreshold.value = s.bloomThreshold;
      pf.uRes.value.set(this.mips[0].width, this.mips[0].height);
      this.prefilter.render(r, this.mips[0]);
      for (let i = 1; i < this.mips.length; i++) {
        const d = this.down.uniforms;
        d.tSrc.value = this.mips[i - 1].texture;
        d.uTexel.value.set(1 / this.mips[i - 1].width, 1 / this.mips[i - 1].height);
        d.uRes.value.set(this.mips[i].width, this.mips[i].height);
        this.down.render(r, this.mips[i]);
      }
      // upsample: ups[n-1] = mips[n-1]; ups[i] = up(ups[i+1]) + mips[i]
      let prev = this.mips[this.mips.length - 1];
      for (let i = this.mips.length - 2; i >= 0; i--) {
        const u = this.up.uniforms;
        u.tSrc.value = prev.texture;
        u.tBase.value = this.mips[i].texture;
        u.uTexel.value.set(1 / prev.width, 1 / prev.height);
        u.uRes.value.set(this.ups[i].width, this.ups[i].height);
        u.uRadius.value = 1;
        this.up.render(r, this.ups[i]);
        prev = this.ups[i];
      }
    }

    // 3. composite to screen
    const c = this.composite.uniforms;
    c.tPre.value = this.preA.texture;
    c.tBloom.value = this.ups[0].texture;
    const db = r.getDrawingBufferSize(new THREE.Vector2());
    c.uRes.value.copy(db);
    c.uShake.value.set(s.shake[0], s.shake[1]);
    c.uTime.value = time;
    c.uExposure.value = s.exposure;
    c.uBloom.value = useBloom ? s.bloom * 0.13 : 0;
    c.uSat.value = s.saturation;
    c.uContrast.value = s.contrast;
    c.uBright.value = s.brightness;
    c.uChroma.value = s.chroma;
    c.uShadowTint.value.set(...(s.shadowTint || [1, 1, 1]));
    c.uHighTint.value.set(...(s.highlightTint || [1, 1, 1]));
    c.uGrain.value = s.grain;
    c.uVignette.value = s.vignette;
    c.uTrans.value = this.trans;
    c.uTransStyle.value = this.transStyle;
    c.uFade.value = s.fade;
    const now = performance.now();
    this.shocks = this.shocks.filter((k) => now - k.t0 < 900);
    (c.uShock.value as THREE.Vector4[]).forEach((v, i) => {
      const k = this.shocks[i];
      if (k) v.set(k.x, k.y, (now - k.t0) / 900, 1); else v.set(0, 0, 1, 0);
    });
    this.composite.render(r, null);
  }

  dispose() {
    [this.preA, this.preB, this.snap, ...this.mips, ...this.ups].forEach((t) => t.dispose());
    [this.pre, this.prefilter, this.down, this.up, this.composite].forEach((p) => p.dispose());
  }
}
