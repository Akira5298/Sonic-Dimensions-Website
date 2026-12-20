// Visual settings manager: global preferences + optional per-world overrides, persisted locally.

export type QualityPreset = 'low' | 'medium' | 'high' | 'ultra' | 'adaptive';

export interface VisualSettings {
  intensity: number; // 0..2
  speed: number; // 0..2
  brightness: number; // 0.5..1.5
  contrast: number; // 0.5..1.5
  bloom: number; // 0..2
  particles: number; // 0..2
  camera: number; // 0..2
  motion: number; // 0..1 (trails, shake, chroma)
  reactivity: number; // 0..2 (Local Audio Mode)
  saturation: number; // 0..2
  transition: number; // seconds 0.5..6
  rotation: number; // seconds between auto scene changes, 0 = off
  resolution: number; // 0.4..1 render scale multiplier
  quality: QualityPreset;
  reducedMotion: boolean;
  strobeFree: boolean;
  look: number; // 0..2 camera sensitivity (limited mouse look)
  atmosphere: number; // 0..2 fog, rain, haze, clouds
}

export const DEFAULT_SETTINGS: VisualSettings = {
  intensity: 1,
  speed: 1,
  brightness: 1,
  contrast: 1,
  bloom: 1,
  particles: 1,
  camera: 1,
  motion: 1,
  reactivity: 1,
  saturation: 1,
  transition: 8, // seconds spent travelling through an environment blend
  rotation: 0, // seconds per environment, 0 = the world's own rhythm
  resolution: 1,
  quality: 'adaptive',
  reducedMotion: false,
  strobeFree: true,
  look: 1,
  atmosphere: 1,
};

export const QUALITY_PRESETS: Record<Exclude<QualityPreset, 'adaptive'>, { level: number; dprCap: number; pixelBudget: number; particles: number }> = {
  low: { level: 0, dprCap: 1, pixelBudget: 0.45e6, particles: 0.4 },
  medium: { level: 1, dprCap: 1, pixelBudget: 0.8e6, particles: 0.7 },
  high: { level: 2, dprCap: 1.5, pixelBudget: 2.1e6, particles: 1 },
  ultra: { level: 3, dprCap: 2, pixelBudget: 3.7e6, particles: 1.3 },
};

type Listener = (s: VisualSettings) => void;
const KEY = 'sd.settings.v3';

interface Stored {
  global: Partial<VisualSettings>;
  worlds: Record<string, Partial<VisualSettings>>;
  autoRotate: boolean;
}

export class SettingsManager {
  private data!: Stored;
  private listeners = new Set<Listener>();
  worldId = '';
  /** When true, edits apply only to the current world. */
  scopeWorld = false;

  constructor() {
    this.data = this.read();
  }

  /** Re-read from storage (used by the output window to mirror the main window). */
  reload() {
    this.data = this.read();
    this.emit();
  }

  private read(): Stored {
    let d: Stored = { global: {}, worlds: {}, autoRotate: true };
    // v13: no settings panel; every visitor gets the tuned defaults (old saved tweaks are dropped).
    try {
      localStorage.removeItem(KEY);
    } catch {
      /* ignore */
    }
    // honour OS-level reduced-motion on first visit
    if (d.global.reducedMotion === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches) {
      d.global.reducedMotion = true;
    }
    return d;
  }

  get autoRotate() {
    return this.data.autoRotate;
  }
  set autoRotate(v: boolean) {
    this.data.autoRotate = v;
    this.save();
  }

  /** Effective settings for the active world. */
  get(): VisualSettings {
    return { ...DEFAULT_SETTINGS, ...this.data.global, ...(this.data.worlds[this.worldId] || {}) };
  }

  hasWorldOverrides(id = this.worldId) {
    return Object.keys(this.data.worlds[id] || {}).length > 0;
  }

  set<K extends keyof VisualSettings>(key: K, value: VisualSettings[K]) {
    if (this.scopeWorld && this.worldId) {
      this.data.worlds[this.worldId] = { ...(this.data.worlds[this.worldId] || {}), [key]: value };
    } else {
      this.data.global[key] = value;
      // a global edit of this key should be visible even if this world had an override for it
      const w = this.data.worlds[this.worldId];
      if (w && key in w) delete w[key];
    }
    this.save();
    this.emit();
  }

  setWorld(id: string) {
    this.worldId = id;
    this.emit();
  }

  resetAll() {
    this.data = { global: {}, worlds: {}, autoRotate: true };
    this.save();
    this.emit();
  }

  resetWorld() {
    delete this.data.worlds[this.worldId];
    this.save();
    this.emit();
  }

  subscribe(fn: Listener) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emit() {
    const s = this.get();
    this.listeners.forEach((l) => l(s));
  }

  private save() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch {
      /* storage full / private mode */
    }
  }
}

export const settings = new SettingsManager();
