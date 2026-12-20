import type * as THREE from 'three';
import type { WorldConfig } from '../config/types';
import type { JourneyFrame } from './Journey';

/** Shaped audio features delivered to every renderer each frame (0..1 ranges unless noted). */
export interface AudioFrame {
  sub: number;
  bass: number;
  mid: number;
  high: number;
  loudness: number;
  /** Decaying envelopes triggered by detected events. */
  kick: number;
  snare: number;
  hat: number;
  /** Melodic / vocal energy estimate. */
  melody: number;
  /** 0..1 build-up intensity. */
  build: number;
  /** Decaying envelope fired on a detected drop (1 at the drop, decays over ~4s). */
  drop: number;
  /** Beat phase 0..1 and tempo. */
  beat: number;
  bpm: number;
  /** true when a real audio source drives the values (Local Audio Mode). */
  live: boolean;
}

export interface QualityInfo {
  /** 0 low, 1 medium, 2 high, 3 ultra */
  level: number;
  particleDensity: number;
}

export interface FrameContext {
  time: number; // seconds (scaled by animation speed)
  delta: number; // seconds (scaled)
  realDelta: number;
  width: number; // render target pixels
  height: number;
  mouse: THREE.Vector2; // -1..1, smoothed
  audio: AudioFrame;
  /** visual intensity 0..2 */
  intensity: number;
  /** camera movement amount 0..2 */
  cameraMove: number;
  /** motion effects 0..1 (trails, shake, chroma) – 0 in reduced motion */
  motion: number;
  /** strobe-free: renderers must avoid full-frame flashes */
  strobeFree: boolean;
  quality: QualityInfo;
  scene: number;
  /** Shared cinematic travel state (distance, speed, environment boundary, musical descriptors). */
  journey: JourneyFrame;
}

export interface RendererInit {
  renderer: THREE.WebGLRenderer;
  world: WorldConfig;
  width: number;
  height: number;
  quality: QualityInfo;
  scene: number;
}

/** A world renderer draws one HDR frame into `target`. Post-processing is handled by the engine. */
export interface WorldRenderer {
  resize(width: number, height: number): void;
  setScene(index: number): void;
  setQuality(q: QualityInfo): void;
  render(ctx: FrameContext, target: THREE.WebGLRenderTarget): void;
  /** Optional: receive pointer interaction (uv 0..1). */
  pointer?(x: number, y: number, dx: number, dy: number, down: boolean): void;
  dispose(): void;
}

export type RendererFactory = (init: RendererInit) => WorldRenderer | Promise<WorldRenderer>;
