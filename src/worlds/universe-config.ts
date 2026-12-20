import type { WorldConfig } from '../config/types';

/** The entrance hub (not one of the 21 worlds). */
export const UNIVERSE_CONFIG: WorldConfig = {
  id: 'universe',
  index: 0,
  name: 'Sonic Dimensions',
  genres: ['Choose a reality'],
  tagline: 'Different frequencies. Different realities.',
  palette: ['#05060a', '#3a2a6a', '#9fb4ff', '#ffffff'],
  spotifyPlaylistUrl: null,
  technology: { preferred: 'Three.js', implemented: 'three-hybrid', notes: 'Three.js universe with 25 procedural shader planets.' },
  scenes: [{ id: 'universe', name: 'Universe' }],
  assets: [],
  defaults: { bloom: 1.2, bloomThreshold: 0.7, exposure: 1, saturation: 1, contrast: 1, chroma: 0.12, grain: 0.035, vignette: 0.5, sceneDuration: 999, shadowTint: [1, 1, 1], highlightTint: [1, 1, 1] },
  audio: { sub: 0.5, bass: 0.5, mid: 0.5, high: 0.5, kick: 0.4, snare: 0.3, hat: 0.3, melody: 0.5, build: 0.5, drop: 0.5, smoothing: 0.8, notes: 'Planets breathe gently.' },
  camera: { style: 'orbit', journey: 'The entrance: twenty-one planets, one per reality.' },
  journey: { speed: 0, energySpeed: 0, surgeSpeed: 0, calmSlow: 0, lead: 6, blend: 8 },
  transition: { enter: 'wormhole', tint: [0.7, 0.75, 1] },
  load: () => import('./universe'),
};
