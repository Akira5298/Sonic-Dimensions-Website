import * as THREE from 'three';
import { FULLSCREEN_VERT, HEADER, NOISE } from './glsl/common';
import { getNoise2D, getNoise3D } from './noise';
import type { FrameContext, RendererInit, WorldRenderer, QualityInfo } from './types';

const TRI = (() => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  return g;
})();
const ORTHO = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

export function commonUniforms() {
  return {
    uRes: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uMouse: { value: new THREE.Vector2() },
    uSub: { value: 0 }, uBass: { value: 0 }, uMid: { value: 0 }, uHigh: { value: 0 }, uLoud: { value: 0 },
    uKick: { value: 0 }, uSnare: { value: 0 }, uHat: { value: 0 }, uMelody: { value: 0 }, uBuild: { value: 0 },
    uDrop: { value: 0 }, uBeat: { value: 0 }, uBpm: { value: 120 },
    uIntensity: { value: 1 }, uCam: { value: 1 }, uMotion: { value: 1 }, uStrobeFree: { value: 1 },
    uQuality: { value: 2 }, uDensity: { value: 1 }, uScene: { value: 0 },
    uDist: { value: 0 }, uSpeed: { value: 0 }, uEnvA: { value: 0 }, uEnvB: { value: 0 }, uEnvZ: { value: -1e6 }, uEnvL: { value: 1 },
    uEnergy: { value: 0 }, uCalm: { value: 0 }, uSurge: { value: 0 }, uLook: { value: new THREE.Vector2() }, uAtmos: { value: 1 },
    uNoise: { value: getNoise2D() },
    uNoise3: { value: getNoise3D() },
  } as Record<string, THREE.IUniform>;
}

/** A fullscreen GLSL pass. `body` must define `void main()` and write `outColor`. */
export class ShaderPass {
  material: THREE.RawShaderMaterial;
  mesh: THREE.Mesh;
  scene = new THREE.Scene();
  uniforms: Record<string, THREE.IUniform>;

  constructor(body: string, extraUniforms: Record<string, THREE.IUniform> = {}, opts: { common?: boolean; defines?: Record<string, string | number> } = {}) {
    const common = opts.common !== false;
    this.uniforms = { ...(common ? commonUniforms() : {}), ...extraUniforms };
    const defs = Object.entries(opts.defines || {}).map(([k, v]) => `#define ${k} ${v}`).join('\n');
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: defs + '\n' + (common ? HEADER + NOISE : 'precision highp float;\nout vec4 outColor;\n') + body,
      uniforms: this.uniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.mesh = new THREE.Mesh(TRI, this.material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  /** Copies standard per-frame values into the common uniforms. */
  setFrame(ctx: FrameContext, w: number, h: number) {
    const u = this.uniforms;
    u.uRes.value.set(w, h);
    u.uTime.value = ctx.time;
    u.uMouse.value.copy(ctx.mouse);
    const a = ctx.audio;
    u.uSub.value = a.sub; u.uBass.value = a.bass; u.uMid.value = a.mid; u.uHigh.value = a.high; u.uLoud.value = a.loudness;
    u.uKick.value = a.kick; u.uSnare.value = a.snare; u.uHat.value = a.hat; u.uMelody.value = a.melody;
    u.uBuild.value = a.build; u.uDrop.value = a.drop; u.uBeat.value = a.beat; u.uBpm.value = a.bpm;
    u.uIntensity.value = ctx.intensity; u.uCam.value = ctx.cameraMove; u.uMotion.value = ctx.motion;
    u.uStrobeFree.value = ctx.strobeFree ? 1 : 0; u.uQuality.value = ctx.quality.level;
    u.uDensity.value = ctx.quality.particleDensity;
    const j = ctx.journey;
    if (j && u.uDist) {
      u.uDist.value = j.dist; u.uSpeed.value = j.speed;
      u.uEnvA.value = j.envA; u.uEnvB.value = j.envB; u.uEnvZ.value = j.envZ; u.uEnvL.value = j.envL;
      u.uEnergy.value = j.energy; u.uCalm.value = j.calm; u.uSurge.value = j.surge;
      u.uLook.value.copy(j.look); u.uAtmos.value = j.atmos;
    }
  }

  render(renderer: THREE.WebGLRenderer, target: THREE.WebGLRenderTarget | null) {
    renderer.setRenderTarget(target);
    renderer.render(this.scene, ORTHO);
  }

  dispose() {
    this.material.dispose();
  }
}

export function makeTarget(w: number, h: number, opts: Partial<THREE.RenderTargetOptions> = {}) {
  return new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
    ...opts,
  });
}

/**
 * Base class for single-pass GLSL worlds. Scenes are handled by the shader via `uScene`
 * plus smoothly interpolated per-scene parameters (`uSceneMix`).
 */
export class ShaderWorld implements WorldRenderer {
  pass: ShaderPass;
  renderer: THREE.WebGLRenderer;
  scene: number;
  sceneMix = 0;
  /** Optional per-frame hook for worlds that keep CPU-side state (e.g. accumulated phases). */
  onFrame?: (ctx: FrameContext, u: Record<string, THREE.IUniform>) => void;

  constructor(init: RendererInit, body: string, extra: Record<string, THREE.IUniform> = {}, defines: Record<string, string | number> = {}) {
    this.renderer = init.renderer;
    this.scene = init.scene;
    const env = init.world.env;
    this.pass = new ShaderPass(body, extra, { defines: env === undefined ? defines : { FIX_ENV: env, ...defines } });
    this.pass.uniforms.uScene.value = init.scene;
  }
  resize(_w: number, _h: number) {}
  setScene(i: number) {
    this.scene = i;
    this.pass.uniforms.uScene.value = i;
  }
  setQuality(_q: QualityInfo) {}
  render(ctx: FrameContext, target: THREE.WebGLRenderTarget) {
    this.pass.setFrame(ctx, target.width, target.height);
    this.onFrame?.(ctx, this.pass.uniforms);
    this.pass.render(this.renderer, target);
  }
  dispose() {
    this.pass.dispose();
  }
}

export { TRI as FULLSCREEN_TRIANGLE, ORTHO as FULLSCREEN_CAMERA };
