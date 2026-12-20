import * as THREE from 'three';
import type { WorldConfig, TransitionStyle } from '../config/types';
import { WORLD_BY_ID } from '../config/worlds';
import { PostFX, type PostSettings } from './PostFX';
import { makeTarget } from './ShaderPass';
import { VideoLayer } from './VideoLayer';
import { PerformanceManager } from './Performance';
import { getNoise2D, getNoise3D } from './noise';
import type { AudioFrame, FrameContext, QualityInfo, WorldRenderer } from './types';
import { settings, type VisualSettings } from '../settings/Settings';
import { emptyFrame } from '../audio/Ambient';
import { UNIVERSE_CONFIG } from '../worlds/universe-config';
import { JourneyRig } from './Journey';

export type EngineEvent =
  | { type: 'world-start'; id: string }
  | { type: 'world-ready'; id: string }
  | { type: 'scene'; id: string; scene: number }
  | { type: 'context-lost' }
  | { type: 'context-restored' }
  | { type: 'fps'; fps: number; scale: number; level: number }
  | { type: 'drop'; id: string }
  | { type: 'tick'; dt: number };

/**
 * World rendering engine: owns the WebGL2 renderer, drives the active world renderer,
 * post-processing, cinematic video layer, scene + world transitions, adaptive resolution,
 * context-loss recovery and tab-visibility pausing. Only ONE world renderer exists at a time.
 */
export class Engine {
  canvas: HTMLCanvasElement;
  renderer!: THREE.WebGLRenderer;
  post!: PostFX;
  video = new VideoLayer();
  perf = new PerformanceManager();
  hdr!: THREE.WebGLRenderTarget;
  hdr2!: THREE.WebGLRenderTarget;
  world: WorldRenderer | null = null;
  worldConfig: WorldConfig = UNIVERSE_CONFIG;
  scene = 0;
  running = false;
  supported = true;
  private raf = 0;
  private last = performance.now();
  private time = 0;
  private mouse = new THREE.Vector2();
  private mouseTarget = new THREE.Vector2();
  private lookGoal = new THREE.Vector2();
  /** Phone tilt (-1..1), measured from how the phone was held when tilt started. */
  private tilt = new THREE.Vector2();
  private tiltBase: { b: number; g: number } | null = null;
  private tiltOn = false;

  /** Phones: tilt to look around. iPhones need permission, asked on the first tap. */
  private setupTilt() {
    if (this.tiltOn || typeof DeviceOrientationEvent === 'undefined') return;
    if (!matchMedia('(pointer: coarse)').matches) return;
    const DOE = DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    const listen = () => {
      if (this.tiltOn) return;
      this.tiltOn = true;
      window.addEventListener('deviceorientation', (e) => {
        if (e.beta == null || e.gamma == null) return;
        const ang = (screen.orientation?.angle ?? (window as unknown as { orientation?: number }).orientation ?? 0) as number;
        // map to "left-right" and "up-down" for the current screen orientation
        let lr = e.gamma, ud = e.beta;
        if (ang === 90) { lr = e.beta; ud = -e.gamma; } else if (ang === -90 || ang === 270) { lr = -e.beta; ud = e.gamma; }
        if (!this.tiltBase) this.tiltBase = { b: ud, g: lr };
        // the resting position follows slowly, so holding the phone a new way re-centres the view
        this.tiltBase.b += (ud - this.tiltBase.b) * 0.004;
        this.tiltBase.g += (lr - this.tiltBase.g) * 0.004;
        const x = (lr - this.tiltBase.g) / 22, y = (this.tiltBase.b - ud) / 22;
        this.tilt.set(Math.max(-1, Math.min(1, x)), Math.max(-1, Math.min(1, y)));
      });
      window.addEventListener('orientationchange', () => (this.tiltBase = null));
    };
    if (typeof DOE.requestPermission === 'function') {
      const ask = () => {
        window.removeEventListener('touchend', ask);
        DOE.requestPermission!().then((r) => { if (r === 'granted') listen(); }).catch(() => {});
      };
      window.addEventListener('touchend', ask);
    } else listen();
  }
  private touchStart: { x: number; y: number; mx: number; my: number } | null = null;
  private shaped = emptyFrame();
  private transition: { phase: 'out' | 'in'; t: number; dur: number; to: string; scene: number; style: WorldConfig['transition']['enter']; tint: [number, number, number] } | null = null;
  private loadToken = 0;
  private sceneTimer = 0;
  private listeners = new Set<(e: EngineEvent) => void>();
  private cfg: VisualSettings = settings.get();
  private renderW = 1;
  private renderH = 1;
  private fadeIn = 0;
  /** Supplies the current audio analysis (live analyser or ambient generator). */
  audioSource: (t: number) => AudioFrame = () => emptyFrame();
  /** Hook called every frame with the shaped audio frame (used to mirror into the output window). */
  onFrame?: (a: AudioFrame) => void;
  /** Extra override used by the universe renderer to request a world. */
  onRequestWorld?: (id: string) => void;
  /** Environments evolve automatically along the journey. */
  autoRotate = true;
  /** Pick the next environment at random instead of in sequence. */
  randomEnv = false;
  visualOnly = false;
  /** Shared cinematic travel rig (speed, distance, environment boundaries, musical descriptors). */
  rig = new JourneyRig();
  private shownEnv = -1;
  private lastDropHi = false;
  private sinceEnvChange = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    try {
      this.initGL();
    } catch (e) {
      console.error(e);
      this.supported = false;
      return;
    }
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.stop();
      this.emit({ type: 'context-lost' });
    });
    canvas.addEventListener('webglcontextrestored', () => this.restore());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        this.stop();
        this.video.pause();
      } else {
        this.video.resume();
        this.start();
      }
    });
    window.addEventListener('resize', () => this.resize());
    window.addEventListener('pointermove', (e) => this.onPointer(e));
    window.addEventListener('pointerdown', (e) => this.onPointer(e));
    window.addEventListener('pointerup', (e) => this.onPointer(e));
    window.addEventListener('pointercancel', (e) => this.onPointer(e));
    this.setupTilt();
    settings.subscribe((s) => {
      this.cfg = s;
      this.resize();
    });
  }

  private initGL() {
    const r = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      alpha: false,
      depth: true,
      stencil: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    if (!r.capabilities.isWebGL2) throw new Error('WebGL2 not supported');
    r.autoClear = true;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    this.renderer = r;
    this.post = new PostFX(r);
    this.hdr = makeTarget(2, 2, { depthBuffer: true });
    this.hdr2 = makeTarget(2, 2);
    this.resize();
  }

  private restore() {
    // Recreate GPU resources after a context loss.
    getNoise2D().needsUpdate = true;
    getNoise3D().needsUpdate = true;
    this.post.dispose();
    this.post = new PostFX(this.renderer);
    this.hdr.dispose();
    this.hdr2.dispose();
    this.hdr = makeTarget(2, 2, { depthBuffer: true });
    this.hdr2 = makeTarget(2, 2);
    this.resize();
    const id = this.worldConfig.id;
    this.world?.dispose();
    this.world = null;
    this.loadWorld(id, this.scene).then(() => this.emit({ type: 'context-restored' }));
    this.start();
  }

  on(fn: (e: EngineEvent) => void) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  private emit(e: EngineEvent) {
    this.listeners.forEach((l) => l(e));
  }

  get quality(): QualityInfo {
    const level = this.perf.level(this.cfg.quality);
    return { level, particleDensity: this.cfg.particles * this.perf.particleScale(this.cfg.quality) };
  }

  resize() {
    if (!this.renderer) return;
    const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
    const { dpr, scale } = this.perf.renderParams(this.cfg, w, h);
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(w, h, false);
    const db = this.renderer.getDrawingBufferSize(new THREE.Vector2());
    const rw = Math.max(2, Math.round(db.x * scale)), rh = Math.max(2, Math.round(db.y * scale));
    if (rw !== this.renderW || rh !== this.renderH) {
      this.renderW = rw;
      this.renderH = rh;
      this.hdr.setSize(rw, rh);
      this.hdr2.setSize(rw, rh);
      this.post.setSize(rw, rh);
      this.world?.resize(rw, rh);
    }
  }

  private onPointer(e: PointerEvent) {
    const x = e.clientX / window.innerWidth, y = 1 - e.clientY / window.innerHeight;
    if (e.pointerType === 'mouse') this.mouseTarget.set(x * 2 - 1, y * 2 - 1);
    else {
      // Touch: drag a finger on the scene to look around (like moving the mouse on a PC);
      // the view eases back to the centre when the finger lifts. Taps on buttons never turn the view.
      if (e.type === 'pointerdown') {
        this.touchStart = e.target === this.canvas ? { x: e.clientX, y: e.clientY, mx: this.mouseTarget.x, my: this.mouseTarget.y } : null;
      } else if (e.type === 'pointermove' && this.touchStart) {
        const k = 2.4 / Math.min(window.innerWidth, window.innerHeight);
        const nx = this.touchStart.mx + (e.clientX - this.touchStart.x) * k;
        const ny = this.touchStart.my - (e.clientY - this.touchStart.y) * k;
        this.mouseTarget.set(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
      } else if (e.type === 'pointerup' || e.type === 'pointercancel') {
        this.touchStart = null;
        this.mouseTarget.set(0, 0);
      }
    }
    const down = (e.buttons & 1) === 1 || e.type === 'pointerdown';
    // only forward pointer when interacting with the canvas (not UI panels)
    if (e.target === this.canvas || this.visualOnly) this.world?.pointer?.(x, y, e.movementX / window.innerWidth, -e.movementY / window.innerHeight, down);
  }

  start() {
    if (this.running || !this.supported) return;
    this.running = true;
    this.last = performance.now();
    const loop = () => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      this.frame();
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
  }

  /** Load a world immediately (no transition). */
  async loadWorld(id: string, scene = 0) {
    const token = ++this.loadToken;
    const cfg = id === 'universe' ? UNIVERSE_CONFIG : WORLD_BY_ID[id];
    if (!cfg) throw new Error('Unknown world ' + id);
    this.emit({ type: 'world-start', id });
    const mod = await cfg.load();
    if (token !== this.loadToken) return; // superseded
    const prev = this.world;
    this.world = null;
    prev?.dispose(); // free GPU resources of the previous world before allocating the next
    this.worldConfig = cfg;
    this.scene = Math.min(scene, cfg.scenes.length - 1);
    settings.setWorld(cfg.id);
    this.perf.setWorld(cfg.id);
    this.resize();
    const w = await mod.createRenderer({ renderer: this.renderer, world: cfg, width: this.renderW, height: this.renderH, quality: this.quality, scene: this.scene });
    if (token !== this.loadToken) {
      w.dispose();
      return;
    }
    (w as any).requestWorld = (wid: string) => this.onRequestWorld?.(wid);
    this.world = w;
    this.rig.reset(cfg.journey, this.scene);
    const startAt = Number(new URLSearchParams(location.search).get('d')); // preview a point further along the journey
    if (startAt > 0) this.rig.f.dist = startAt;
    this.shownEnv = this.scene;
    this.video.select(cfg, this.scene);
    this.sceneTimer = 0;
    this.sinceEnvChange = 0;
    this.post.sceneBlend = 1;
    this.emit({ type: 'world-ready', id });
    this.emit({ type: 'scene', id, scene: this.scene });
  }

  /** Cinematic transition to another world. */
  goToWorld(id: string, scene = 0, style?: 'wormhole' | 'portal' | 'fold' | 'shatter') {
    if (id === this.worldConfig.id && !this.transition) {
      this.setScene(scene);
      return;
    }
    const dest = id === 'universe' ? UNIVERSE_CONFIG : WORLD_BY_ID[id];
    if (!dest) return;
    const reduced = this.cfg.reducedMotion;
    const dur = Math.max(0.6, this.cfg.transition) * (reduced ? 0.6 : 1);
    dest.load(); // start fetching the module chunk immediately
    if (!this.world) {
      this.loadWorld(id, scene);
      return;
    }
    this.transition = { phase: 'out', t: this.transition?.phase === 'out' ? this.transition.t : 0, dur, to: id, scene, style: reduced ? 'fold' : style ?? dest.transition.enter, tint: dest.transition.tint };
  }

  /**
   * Travel to environment i. By default the new environment is laid out ahead on the path and
   * the visitor travels into it. A `style` (e.g. 'portal' on a drop) cuts through a cinematic
   * transition instead.
   */
  setScene(i: number, style?: TransitionStyle) {
    const n = this.worldConfig.scenes.length;
    const next = ((i % n) + n) % n;
    if (!this.world || n < 2) return;
    if (style) {
      const st = this.cfg.reducedMotion ? 'dissolve' : style;
      this.post.beginSceneBlend(st, st === 'portal' ? 2.2 : Math.max(0.8, Math.min(3, this.cfg.transition * 0.35)));
      this.rig.cutTo(next);
    } else {
      if (next === this.rig.current && !this.rig.morphing) return;
      this.rig.travelTo(next, this.cfg.transition);
    }
    this.scene = next;
    this.world.setScene(next);
    this.video.select(this.worldConfig, next);
    this.sceneTimer = 0;
    this.sinceEnvChange = 0;
  }

  /** The environment that follows the current one (sequence or random). */
  nextEnvIndex() {
    const n = this.worldConfig.scenes.length;
    if (n < 2) return 0;
    if (!this.randomEnv) return (this.scene + 1) % n;
    let k = this.scene;
    while (k === this.scene) k = Math.floor(Math.random() * n);
    return k;
  }

  nextScene(style?: TransitionStyle) {
    this.setScene(this.nextEnvIndex(), style);
  }

  private shapeAudio(raw: AudioFrame, dt: number) {
    const a = this.worldConfig.audio;
    const s = this.shaped;
    const react = raw.live ? this.cfg.reactivity : 1;
    const sm = Math.pow(a.smoothing, 0.5) * 0.9; // 0..0.9
    const k = 1 - Math.pow(sm, dt * 60);
    const lp = (cur: number, v: number) => cur + (v - cur) * Math.max(k, 0.05);
    // strobe-free / reduced-motion: rise-rate limiter on event envelopes
    const limit = this.cfg.strobeFree || this.cfg.reducedMotion;
    const maxRise = limit ? dt / (this.cfg.reducedMotion ? 0.35 : 0.12) : 1;
    const env = (cur: number, v: number) => (v > cur ? Math.min(v, cur + maxRise) : v);
    const g = (v: number, gain: number) => Math.min(1.5, v * gain * react);
    s.sub = lp(s.sub, g(raw.sub, a.sub));
    s.bass = lp(s.bass, g(raw.bass, a.bass));
    s.mid = lp(s.mid, g(raw.mid, a.mid));
    s.high = lp(s.high, g(raw.high, a.high));
    s.loudness = lp(s.loudness, g(raw.loudness, 1));
    s.melody = lp(s.melody, g(raw.melody, a.melody));
    s.build = lp(s.build, g(raw.build, a.build));
    s.kick = env(s.kick, g(raw.kick, a.kick));
    s.snare = env(s.snare, g(raw.snare, a.snare));
    s.hat = env(s.hat, g(raw.hat, a.hat));
    s.drop = env(s.drop, g(raw.drop, a.drop));
    s.beat = raw.beat;
    s.bpm = raw.bpm;
    s.live = raw.live;
    if (this.cfg.reducedMotion) {
      s.kick *= 0.4;
      s.snare *= 0.4;
      s.hat *= 0.5;
      s.drop *= 0.6;
    }
    return s;
  }

  private frame() {
    const now = performance.now();
    const realDt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (!this.world && !this.transition) {
      return;
    }
    // adaptive performance
    if (this.perf.sample(realDt, this.cfg)) this.resize();
    this.emit({ type: 'fps', fps: this.perf.fps, scale: this.perf.scale, level: this.quality.level });

    const cfg = this.cfg;
    const speed = cfg.speed * (cfg.reducedMotion ? 0.6 : 1);
    const dt = realDt * speed;
    this.time += dt;
    this.lookGoal.set(Math.max(-1, Math.min(1, this.mouseTarget.x + this.tilt.x)), Math.max(-1, Math.min(1, this.mouseTarget.y + this.tilt.y)));
    this.mouse.lerp(this.lookGoal, 1 - Math.pow(0.04, realDt));

    // world transition state machine
    let transValue = 0;
    if (this.transition) {
      const tr = this.transition;
      tr.t += realDt / (tr.dur * 0.5);
      if (tr.phase === 'out') {
        transValue = -Math.min(1, tr.t);
        if (tr.t >= 1) {
          tr.phase = 'in';
          tr.t = 0;
          const to = tr.to, sc = tr.scene;
          // the swap happens behind the peak of the tunnel overlay
          this.loadWorld(to, sc).catch((e) => console.error(e));
          transValue = -1;
        }
      } else {
        // wait until the new world is ready before revealing it
        if (this.worldConfig.id !== tr.to || !this.world) {
          tr.t = 0;
          transValue = 1;
        } else {
          transValue = Math.max(0, 1 - tr.t);
          if (tr.t >= 1) {
            this.transition = null;
            transValue = 0;
          }
        }
      }
      this.post.setWorldTransition(transValue, tr.style, tr.tint);
    } else {
      this.post.setWorldTransition(0, 'wormhole', [1, 1, 1]);
    }

    const audio = this.shapeAudio(this.audioSource(this.time), realDt);
    this.onFrame?.(audio);

    // environment progression: evolve along the journey; drops open a portal into the next one
    this.sinceEnvChange += realDt;
    if (this.world && !this.transition && this.worldConfig.id !== 'universe') {
      if (this.autoRotate && !this.rig.morphing) {
        this.sceneTimer += realDt;
        const dur = cfg.rotation > 0 ? cfg.rotation : this.worldConfig.defaults.sceneDuration;
        if (this.sceneTimer > dur) this.nextScene();
      }
      const dropHi = audio.live && audio.drop > 0.7;
      if (dropHi && !this.lastDropHi) {
        this.emit({ type: 'drop', id: this.worldConfig.id });
        if (this.sinceEnvChange > 12 && cfg.reactivity > 0.05) this.nextScene('portal');
      }
      this.lastDropHi = dropHi;
    }
    this.rig.update(realDt * (this.worldConfig.id === 'universe' ? 0 : 1), audio, {
      travel: cfg.speed,
      reduced: cfg.reducedMotion,
      mouse: this.mouse,
      look: cfg.look,
      atmos: cfg.atmosphere,
      reactivity: cfg.reactivity,
    });
    const env = this.rig.current;
    if (env !== this.shownEnv) {
      this.shownEnv = env;
      this.emit({ type: 'scene', id: this.worldConfig.id, scene: env });
    }
    this.emit({ type: 'tick', dt: realDt });
    const motion = cfg.reducedMotion ? 0 : cfg.motion;
    const ctx: FrameContext = {
      time: this.time,
      delta: dt,
      realDelta: realDt,
      width: this.renderW,
      height: this.renderH,
      mouse: this.mouse,
      audio,
      intensity: cfg.intensity,
      cameraMove: cfg.camera * (cfg.reducedMotion ? 0.3 : 1),
      motion,
      strobeFree: cfg.strobeFree || cfg.reducedMotion,
      quality: this.quality,
      scene: this.scene,
      journey: this.rig.f,
    };

    if (this.world) {
      this.world.render(ctx, this.hdr);
    }
    let src = this.hdr;
    if (this.video.active) {
      this.video.apply(this.renderer, this.hdr, this.hdr2);
      src = this.hdr2;
    }

    const d = this.worldConfig.defaults;
    const j = this.rig.f;
    const fadeTarget = this.world ? 1 : 0;
    this.fadeIn += (fadeTarget - this.fadeIn) * Math.min(1, realDt * 2.5);
    const ps: PostSettings = {
      exposure: d.exposure * (0.85 + 0.15 * cfg.intensity) * (1 + 0.06 * j.energy + 0.1 * j.surge * (cfg.strobeFree ? 0.5 : 1)),
      bloom: d.bloom * cfg.bloom,
      bloomThreshold: d.bloomThreshold,
      saturation: d.saturation * cfg.saturation * (1 - 0.12 * j.calm + 0.06 * j.energy),
      contrast: d.contrast * cfg.contrast,
      brightness: cfg.brightness,
      chroma: d.chroma * (0.3 + motion * 0.7) * 2,
      grain: d.grain,
      vignette: d.vignette,
      trails: (this.worldConfig as any).trails ? (this.worldConfig as any).trails * motion : 0,
      shake: [0, 0],
      shadowTint: d.shadowTint,
      highlightTint: d.highlightTint,
      fade: Math.min(1, this.fadeIn),
    };
    this.post.render(src, ps, this.time, realDt);
  }

  /** Renders one frame at a fixed time and returns it as an image (tests / poster generation). */
  snapshot(time?: number, type = 'image/jpeg') {
    if (time !== undefined) this.time = time;
    this.last = performance.now() - 16;
    this.frame();
    return this.canvas.toDataURL(type, 0.85);
  }

  dispose() {
    this.stop();
    this.world?.dispose();
    this.video.dispose();
    this.post.dispose();
    this.hdr.dispose();
    this.hdr2.dispose();
    this.renderer.dispose();
  }
}
