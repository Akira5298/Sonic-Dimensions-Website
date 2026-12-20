// Shared type definitions for the world registry.
// Adding a new world = add a WorldConfig entry + a renderer module exporting `createRenderer`.

export type RenderTech =
  | 'glsl-raymarch'
  | 'glsl-2.5d'
  | 'gpu-fluid'
  | 'three-hybrid'
  | 'video+glsl';

/** One environment of a world's journey (a world has up to six, laid out along its path). */
export interface WorldScene {
  id: string;
  name: string;
  /** Short description of what the visitor travels through. */
  desc?: string;
  /** Style used by the scene transition manager when moving INTO this scene. */
  transition?: TransitionStyle;
}

export type TransitionStyle = 'dissolve' | 'glitch' | 'ink' | 'warp' | 'lightleak' | 'flash' | 'portal';

export interface AudioReactivity {
  /** Gains for each analysed feature (0 = ignore). Renderers read the shaped values. */
  sub: number;
  bass: number;
  mid: number;
  high: number;
  kick: number;
  snare: number;
  hat: number;
  melody: number;
  build: number;
  drop: number;
  /** Envelope smoothing: 0 = snappy, 1 = very smooth. */
  smoothing: number;
  /** Text description of what the world does with the audio (shown in docs / settings). */
  notes: string;
}

export interface WorldDefaults {
  /** Multipliers applied on top of user settings. 1 = neutral. */
  bloom: number;
  bloomThreshold: number;
  exposure: number;
  saturation: number;
  contrast: number;
  chroma: number;
  grain: number;
  vignette: number;
  /** Seconds the journey spends in one environment before travelling on. */
  sceneDuration: number;
  /** Filmic split-tone grade: colour pushed into shadows and highlights (linear RGB, ~1 = neutral). */
  shadowTint: [number, number, number];
  highlightTint: [number, number, number];
}

export interface CameraBehaviour {
  /** How the journey moves (for documentation / UI). */
  style: 'drive' | 'flight' | 'walk' | 'space' | 'ride' | 'descent' | 'train' | 'orbit';
  /** One-line description of the journey. */
  journey: string;
}

export interface TransitionConfig {
  /** Style used when entering this world from another world. */
  enter: 'wormhole' | 'portal' | 'fold' | 'shatter';
  tint: [number, number, number];
}

/** One externally produced visual loop (Blender, TouchDesigner, ZGameEditor, AI video...). */
export interface VisualAsset {
  /** Expected path relative to /public, e.g. assets/worlds/nostalgia/highway.webm */
  file: string;
  /** Optional MP4 fallback for Safari/iOS. */
  fallback?: string;
  /** Optional poster still. */
  poster?: string;
  scene: string;
  role: 'environment' | 'overlay';
  blend: 'normal' | 'screen' | 'add' | 'multiply';
  opacity: number;
  /** Set true once the file has been produced and placed in /public. Prevents 404 requests. */
  available: boolean;
  source: 'blender' | 'touchdesigner' | 'zgameeditor' | 'ai-video' | 'cinematic-video';
  spec: string;
}

export interface WorldConfig {
  id: string;
  index: number;
  name: string;
  genres: string[];
  tagline: string;
  palette: string[]; // hex, 4 colours
  /** Spotify playlist URL. null = placeholder (see src/config/spotify.ts). */
  spotifyPlaylistUrl: string | null;
  technology: { preferred: string; implemented: RenderTech; notes: string };
  scenes: WorldScene[];
  /** v10: the one environment of the renderer module this world shows (fixed at shader compile time). */
  env?: number;
  assets: VisualAsset[];
  defaults: WorldDefaults;
  audio: AudioReactivity;
  camera: CameraBehaviour;
  transition: TransitionConfig;
  /** Cinematic travel profile for the shared camera rig. */
  journey: import('../engine/Journey').JourneyProfile;
  /** Lazy loader for the renderer module – keeps each world in its own JS chunk. */
  load: () => Promise<{ createRenderer: import('../engine/types').RendererFactory }>;
}
