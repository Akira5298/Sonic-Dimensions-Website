import * as THREE from 'three';
import { ShaderPass } from './ShaderPass';
import type { VisualAsset, WorldConfig } from '../config/types';

/**
 * Cinematic asset manager (Layer 1). Plays pre-rendered loops from the asset registry and
 * composites them with the real-time world output. Assets flagged `available: false`
 * are never requested, so no broken URLs are hit before the files exist.
 */
const BLEND = { normal: 0, screen: 1, add: 2, multiply: 3 } as const;

export class VideoLayer {
  video: HTMLVideoElement | null = null;
  texture: THREE.VideoTexture | null = null;
  asset: VisualAsset | null = null;
  ready = false;
  pass: ShaderPass;

  constructor() {
    this.pass = new ShaderPass(
      /* glsl */ `
      uniform sampler2D tWorld, tVideo; uniform vec2 uResV; uniform float uOpacity; uniform int uBlend; uniform int uRole;
      uniform vec2 uVideoAspect;
      vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
      void main(){
        vec2 uv = gl_FragCoord.xy/uResV;
        vec3 w = texture(tWorld, uv).rgb;
        // cover-fit the video
        float sa = uResV.x/uResV.y, va = uVideoAspect.x/uVideoAspect.y;
        vec2 vuv = uv - .5; if(sa > va) vuv.y *= va/sa; else vuv.x *= sa/va; vuv += .5;
        vec3 v = lin(texture(tVideo, vuv).rgb);
        vec3 o;
        if(uRole==0){ // environment: video is the base plate; real-time layer keeps its highlights
          o = mix(w, v + max(w - .6, 0.)*.8, uOpacity);
        } else if(uBlend==1) o = mix(w, 1.-(1.-clamp(w,0.,1.))*(1.-v) + max(w-1.,0.), uOpacity);
        else if(uBlend==2) o = w + v*uOpacity;
        else if(uBlend==3) o = mix(w, w*v, uOpacity);
        else o = mix(w, v, uOpacity);
        outColor = vec4(o, 1.);
      }`,
      {
        tWorld: { value: null }, tVideo: { value: null }, uResV: { value: new THREE.Vector2() },
        uOpacity: { value: 1 }, uBlend: { value: 0 }, uRole: { value: 0 }, uVideoAspect: { value: new THREE.Vector2(16, 9) },
      },
      { common: false },
    );
  }

  /** Select the first available asset for the given scene of a world (or none). */
  select(world: WorldConfig, sceneIndex: number) {
    const sceneId = world.scenes[sceneIndex]?.id;
    const a = world.assets.find((x) => x.available && x.scene === sceneId) || null;
    if (a === this.asset) return;
    this.clear();
    if (!a) return;
    this.asset = a;
    const v = document.createElement('video');
    v.muted = true;
    v.loop = true;
    v.playsInline = true;
    v.crossOrigin = 'anonymous';
    v.preload = 'auto';
    const base = import.meta.env.BASE_URL;
    const webm = v.canPlayType('video/webm; codecs="vp9"');
    v.src = base + (webm || !a.fallback ? a.file : a.fallback);
    if (a.poster) v.poster = base + a.poster;
    v.addEventListener('canplay', () => {
      this.ready = true;
      this.pass.uniforms.uVideoAspect.value.set(v.videoWidth || 16, v.videoHeight || 9);
    });
    v.addEventListener('error', () => {
      console.warn('[VideoLayer] asset failed, using procedural visuals:', v.src);
      this.clear();
    });
    v.play().catch(() => {
      /* autoplay of muted video normally allowed; ignore */
    });
    this.video = v;
    this.texture = new THREE.VideoTexture(v);
    this.texture.colorSpace = THREE.NoColorSpace;
  }

  get active() {
    return !!(this.asset && this.ready && this.texture);
  }

  apply(renderer: THREE.WebGLRenderer, src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget) {
    if (!this.asset || !this.texture) return;
    const u = this.pass.uniforms;
    u.tWorld.value = src.texture;
    u.tVideo.value = this.texture;
    u.uResV.value.set(dst.width, dst.height);
    u.uOpacity.value = this.asset.opacity;
    u.uBlend.value = BLEND[this.asset.blend];
    u.uRole.value = this.asset.role === 'environment' ? 0 : 1;
    this.pass.render(renderer, dst);
  }

  pause() {
    this.video?.pause();
  }
  resume() {
    this.video?.play().catch(() => {});
  }

  clear() {
    this.ready = false;
    this.asset = null;
    if (this.video) {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
    }
    this.video = null;
    this.texture?.dispose();
    this.texture = null;
  }

  dispose() {
    this.clear();
    this.pass.dispose();
  }
}
