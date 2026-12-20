import { QUALITY_PRESETS, type QualityPreset, type VisualSettings } from '../settings/Settings';

/**
 * Performance manager: device-pixel-ratio capping, pixel budgets per quality preset and
 * adaptive resolution / quality scaling driven by measured frame times.
 */
const PERF_KEY = 'sd.perf.v1';

export class PerformanceManager {
  fps = 60;
  /** adaptive render scale multiplier (0.35..1) */
  scale = 0.9;
  // v10: start light (medium) and step up only once the device proves it keeps 60 fps
  private adaptiveLevel = 1;
  private acc = 0;
  private frames = 0;
  private slowStreak = 0;
  private fastStreak = 0;
  private isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && window.innerWidth < 1100);

  /** Upward steps need this many fast samples in a row; quicker while the device is new to us. */
  private upNeed = 3;

  /** v52: older / low-power phones (few CPU cores or little memory) start lighter and may go lower. */
  private lowEnd = this.isMobile && (((navigator.hardwareConcurrency || 8) <= 4) || (((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 3) || (window.devicePixelRatio || 1) < 2);
  /** v52: the heaviest worlds get a smaller pixel budget on phones */
  private weight = 1;
  private static WEIGHTS: Record<string, number> = { daydream: 0.7, eclipse: 0.75, mirage: 0.8, afterhours: 0.85, voltage: 0.85, velocity: 0.85, havoc: 0.85 };
  setWorld(id: string) {
    this.weight = this.isMobile ? PerformanceManager.WEIGHTS[id] ?? 1 : 1;
  }

  constructor() {
    if (this.isMobile) {
      this.adaptiveLevel = this.lowEnd ? 0 : 1;
      this.scale = this.lowEnd ? 0.7 : 0.8;
    }
    // v13: remember what this device handled last time, so a returning visitor starts at
    // their best quality straight away instead of climbing up from medium again.
    try {
      const m = JSON.parse(localStorage.getItem(PERF_KEY) || 'null');
      if (m && typeof m.level === 'number' && typeof m.scale === 'number') {
        this.adaptiveLevel = Math.max(0, Math.min(this.lowEnd ? 1 : 2, m.level | 0));
        this.scale = Math.max(this.floor, Math.min(1, m.scale * 0.92));
        this.upNeed = 4;
      }
    } catch {
      /* ignore */
    }
  }

  private get floor() { return this.lowEnd ? 0.4 : this.isMobile ? 0.45 : 0.5; }

  private remember() {
    try {
      localStorage.setItem(PERF_KEY, JSON.stringify({ level: this.adaptiveLevel, scale: +this.scale.toFixed(2) }));
    } catch {
      /* ignore */
    }
  }

  private preset(q: QualityPreset) {
    if (q === 'adaptive') {
      const base = (['low', 'medium', 'high', 'ultra'] as const)[this.adaptiveLevel];
      return QUALITY_PRESETS[base];
    }
    return QUALITY_PRESETS[q];
  }

  level(q: QualityPreset) {
    return this.preset(q).level;
  }

  particleScale(q: QualityPreset) {
    return this.preset(q).particles;
  }

  renderParams(cfg: VisualSettings, cssW: number, cssH: number) {
    const p = this.preset(cfg.quality);
    const dpr = Math.min(window.devicePixelRatio || 1, p.dprCap);
    const px = cssW * cssH * dpr * dpr;
    const budget = p.pixelBudget * (this.lowEnd ? 0.55 : this.isMobile ? 0.7 : 1) * this.weight;
    let scale = Math.min(1, Math.sqrt(budget / px)) * cfg.resolution;
    if (cfg.quality === 'adaptive') scale *= this.scale;
    return { dpr, scale: Math.max(0.25, scale) };
  }

  /** Returns true when the render size should be recomputed. */
  sample(dt: number, cfg: VisualSettings): boolean {
    this.acc += dt;
    this.frames++;
    if (this.acc < 0.6) return false;
    this.fps = this.frames / this.acc;
    this.acc = 0;
    this.frames = 0;
    if (cfg.quality !== 'adaptive') return false;
    if (this.fps < 50) {
      this.slowStreak++;
      this.fastStreak = 0;
    } else if (this.fps > 58) {
      this.fastStreak++;
      this.slowStreak = 0;
    } else {
      this.slowStreak = this.fastStreak = 0;
    }
    // v52: a phone that is really struggling (under ~35 fps) steps down at once, and further
    const bad = this.isMobile && this.fps < 35;
    if (this.slowStreak >= 2 || bad) {
      this.slowStreak = 0;
      this.upNeed = 6; // after a slowdown, be slower to climb again (avoids see-sawing)
      const step = bad ? 0.15 : 0.1;
      if (this.scale > 0.7) this.scale = Math.max(0.7, this.scale - step);
      else if (this.adaptiveLevel > 0) {
        this.adaptiveLevel--;
        this.scale = 0.9;
      } else this.scale = Math.max(this.floor, this.scale - 0.08);
      this.remember();
      return true;
    }
    if (this.fastStreak >= this.upNeed) {
      this.fastStreak = 0;
      if (this.scale < 1) this.scale = Math.min(1, this.scale + 0.08);
      else if (this.adaptiveLevel < (this.lowEnd ? 1 : 2)) {
        this.adaptiveLevel++;
        this.scale = 0.85;
      } else return false;
      this.remember();
      return true;
    }
    return false;
  }
}
