import type { Engine } from '../engine/Engine';
import { WORLDS, WORLD_BY_ID } from '../config/worlds';

// Visual Journey Mode: an automatic, hands-free route through the worlds.
// Each world plays for its own duration, then a portal carries the visitor into the next one.
// With local audio playing, the switch waits for the next musical section change (a drop or a
// big energy change) after the duration has passed, so worlds change with the music; with
// Spotify (never analysed) or no audio it runs on its own timing.

export interface JourneyPrefs {
  /** Route in order (world ids). */
  route: string[];
  /** Minutes per world, by id (falls back to `minutes`). */
  perWorld: Record<string, number>;
  minutes: number;
  randomEnv: boolean;
  /** Wander: pick the next world at random (never one of the last few) instead of following the route. */
  wander: boolean;
  /** Start the journey by itself when the visitor enters a world. */
  autoStart: boolean;
  /** Worlds that existed when these prefs were saved, so worlds added later join the route. */
  known?: string[];
}

const KEY = 'sd.journey.v3';

export const DEFAULT_JOURNEY: JourneyPrefs = {
  route: WORLDS.map((w) => w.id),
  perWorld: {},
  minutes: 4,
  randomEnv: true,
  wander: true,
  autoStart: true,
  known: WORLDS.map((w) => w.id),
};

export class JourneyDirector {
  prefs: JourneyPrefs;
  active = false;
  private t = 0;
  private waiting = false;
  /** This world's stay in seconds: varied each time so the wandering feels unplanned. */
  private stay = 240;
  private history: string[] = [];
  /** Seconds left in the current Spotify song (Infinity when Spotify isn't playing). */
  songRemaining: () => number = () => Infinity;
  private onChange = new Set<() => void>();

  constructor(private engine: Engine, private isLiveAudio: () => boolean, private playerOwnsRoute: () => boolean) {
    this.prefs = this.read();
    engine.randomEnv = this.prefs.randomEnv;
    engine.on((e) => {
      if (e.type === 'tick') this.tick(e.dt);
      if (e.type === 'drop' && this.waiting) this.advance();
    });
  }

  private read(): JourneyPrefs {
    // v13: the journey has no settings any more; every visitor wanders on the defaults.
    try {
      localStorage.removeItem(KEY);
      const p = null as JourneyPrefs | null;
      if (p && Array.isArray(p.route)) {
        const route = (p.route as string[]).filter((id) => WORLD_BY_ID[id]);
        // prefs saved before v9 have no `known` list: they knew the first 13 worlds
        const known: string[] = Array.isArray(p.known) ? p.known : WORLDS.slice(0, 13).map((w) => w.id);
        for (const w of WORLDS) if (!known.includes(w.id) && !route.includes(w.id)) route.push(w.id);
        return { ...DEFAULT_JOURNEY, ...p, route, known: WORLDS.map((w) => w.id) };
      }
    } catch {
      /* ignore */
    }
    return { ...DEFAULT_JOURNEY, route: [...DEFAULT_JOURNEY.route] };
  }

  save() {
    localStorage.setItem(KEY, JSON.stringify(this.prefs));
    this.engine.randomEnv = this.prefs.randomEnv;
    this.onChange.forEach((f) => f());
  }

  subscribe(f: () => void) {
    this.onChange.add(f);
    return () => this.onChange.delete(f);
  }

  minutesFor(id: string) {
    return this.prefs.perWorld[id] ?? this.prefs.minutes;
  }

  private rollStay() {
    const base = this.minutesFor(this.engine.worldConfig.id) * 60;
    // per-world times set by hand are kept exact; the default varies between 60% and 140%
    const varied = this.prefs.wander && this.prefs.perWorld[this.engine.worldConfig.id] === undefined;
    // 3 to 5 minutes, then the move waits for the current song to end
    this.stay = varied ? base * (0.75 + Math.random() * 0.5) : base;
  }

  get route() {
    return this.prefs.route.length ? this.prefs.route : WORLDS.map((w) => w.id);
  }

  start() {
    this.active = true;
    this.t = 0;
    this.waiting = false;
    this.rollStay();
    this.engine.autoRotate = true;
    const r = this.route;
    const cur = this.engine.worldConfig.id;
    if (!r.includes(cur)) this.go(this.prefs.wander ? this.pick() : r[0]);
    this.onChange.forEach((f) => f());
  }

  stop() {
    this.active = false;
    this.waiting = false;
    this.onChange.forEach((f) => f());
  }

  toggle() {
    if (this.active) this.stop();
    else this.start();
  }

  /** Seconds left in the current world (for the UI). */
  get remaining() {
    return Math.max(0, this.stay - this.t);
  }

  private tick(dt: number) {
    if (!this.active || this.playerOwnsRoute()) return;
    if (this.engine.worldConfig.id === 'universe') return;
    this.t += dt;
    const dur = this.stay;
    if (this.t < dur) return;
    const song = this.songRemaining();
    if (Number.isFinite(song)) {
      // Spotify: travel on the next song change, so a world never cuts a song in half
      this.waiting = true;
      if (song < 2.4 || this.t > dur * 1.6 + 60) this.advance();
    } else if (this.isLiveAudio()) {
      // wait for the next section change, but never longer than half the duration again
      this.waiting = true;
      if (this.t > dur * 1.5) this.advance();
    } else {
      this.advance();
    }
  }

  advance() {
    const r = this.route;
    if (this.prefs.wander) return this.go(this.pick());
    const i = r.indexOf(this.engine.worldConfig.id);
    this.go(r[(i + 1) % r.length]);
  }

  /** A random world from the route, avoiding the current one and the last few visited. */
  private pick() {
    const cur = this.engine.worldConfig.id;
    const r = this.route.filter((id) => id !== cur);
    if (!r.length) return cur;
    const avoid = this.history.slice(-Math.min(4, r.length - 1));
    const pool = r.filter((id) => !avoid.includes(id));
    const from = pool.length ? pool : r;
    return from[Math.floor(Math.random() * from.length)];
  }

  private go(id: string) {
    this.t = 0;
    this.waiting = false;

    const cfg = WORLD_BY_ID[id];
    if (!cfg) return;
    const scene = this.prefs.randomEnv ? Math.floor(Math.random() * cfg.scenes.length) : 0;
    this.engine.goToWorld(id, scene, 'portal');
  }

  /** Keep the timer in step when the visitor changes world by hand. */
  resetTimer() {
    this.t = 0;
    this.waiting = false;
    this.rollStay();
    const id = this.engine.worldConfig.id;
    if (id !== 'universe' && this.history[this.history.length - 1] !== id) this.history.push(id);
    if (this.history.length > 12) this.history.shift();
  }
}
