import * as THREE from 'three';
import type { AudioFrame } from './types';

/**
 * Per-world travel parameters (see WorldConfig.journey).
 * Distances are in the world's own metres along its camera path.
 */
export interface JourneyProfile {
  /** Cruising speed in m/s at travel speed 100 %. */
  speed: number;
  /** How strongly musical energy (build-ups) raises the speed (0..1). */
  energySpeed: number;
  /** Extra speed during a drop surge (multiplier of cruising speed). */
  surgeSpeed: number;
  /** How much a breakdown slows travel (0..1). */
  calmSlow: number;
  /** Seconds of travel between the camera and a newly requested environment boundary. */
  lead: number;
  /** Seconds the visitor spends travelling through the blend between two environments. */
  blend: number;
}

export interface JourneyFrame {
  dist: number;
  speed: number;
  envA: number;
  envB: number;
  envZ: number;
  envL: number;
  energy: number;
  calm: number;
  surge: number;
  look: THREE.Vector2;
  atmos: number;
}

export const DEFAULT_PROFILE: JourneyProfile = { speed: 8, energySpeed: 0.35, surgeSpeed: 0.8, calmSlow: 0.45, lead: 6, blend: 8 };

/**
 * Shared cinematic travel rig. Integrates a smoothed travel speed (natural acceleration and
 * deceleration, never instant jumps), lays environment boundaries out ahead of the camera so
 * the next environment appears in the distance and is travelled into, and derives slow musical
 * descriptors (energy, calm, surge) that every world uses for camera speed, light and weather.
 */
export class JourneyRig {
  profile: JourneyProfile = DEFAULT_PROFILE;
  f: JourneyFrame = { dist: 0, speed: 0, envA: 0, envB: 0, envZ: -1e6, envL: 1, energy: 0, calm: 0, surge: 0, look: new THREE.Vector2(), atmos: 1 };
  private quiet = 0;

  reset(profile: JourneyProfile, env: number) {
    this.profile = profile;
    const f = this.f;
    f.dist = 0;
    f.speed = profile.speed * 0.6; // arrive already moving
    f.envA = f.envB = env;
    f.envZ = -1e6;
    f.envL = 1;
    f.surge = 0;
  }

  /** The environment the camera is currently in. */
  get current() {
    return this.f.dist >= this.f.envZ ? this.f.envB : this.f.envA;
  }

  /** True while a boundary lies ahead or the camera is inside a blend. */
  get morphing() {
    return this.f.envA !== this.f.envB;
  }

  /** Lay a boundary into environment `i` ahead of the camera (a physical, travelled transition). */
  travelTo(i: number, blendSeconds: number) {
    const f = this.f;
    if (i === f.envB && f.envZ > f.dist) return;
    // collapse an unfinished boundary to whichever side the camera is on
    if (f.envA !== f.envB) {
      if (f.dist >= f.envZ) f.envA = f.envB;
      else f.envB = f.envA;
    }
    if (i === f.envA) return;
    const v = Math.max(this.profile.speed * 0.5, f.speed);
    const blend = Math.max(1, blendSeconds) * v;
    f.envB = i;
    f.envL = blend * 0.5;
    f.envZ = f.dist + this.profile.lead * v + f.envL;
  }

  /** Immediate change (used behind a portal / cut transition). */
  cutTo(i: number) {
    const f = this.f;
    f.envA = f.envB = i;
    f.envZ = -1e6;
  }

  /** Trigger a drop surge (camera accelerates, lens widens, light blooms). */
  surge(amount = 1) {
    this.f.surge = Math.max(this.f.surge, amount);
  }

  update(dt: number, a: AudioFrame, o: { travel: number; reduced: boolean; mouse: THREE.Vector2; look: number; atmos: number; reactivity: number }) {
    const f = this.f, p = this.profile;
    const k = (tau: number) => 1 - Math.exp(-dt / tau);
    // musical descriptors — slow, so they shape the journey rather than flicker
    const live = a.live;
    const energyTarget = live ? Math.min(1, Math.max(a.build, a.loudness * 0.9 + a.bass * 0.2) * o.reactivity) : 0.25 + 0.15 * Math.sin(performance.now() * 0.00005);
    f.energy += (energyTarget - f.energy) * k(live ? 1.6 : 6);
    const isQuiet = live && a.loudness < 0.22 && a.kick < 0.25 && a.build < 0.3;
    this.quiet = isQuiet ? Math.min(6, this.quiet + dt) : Math.max(0, this.quiet - dt * 2);
    const calmTarget = this.quiet > 2.5 ? 1 : 0;
    f.calm += (calmTarget - f.calm) * k(2.5);
    if (live && a.drop > 0.75) this.surge(Math.min(1, a.drop) * o.reactivity);
    f.surge = Math.max(0, f.surge - dt / (o.reduced ? 2.5 : 4.5));

    // speed: smooth acceleration with a long time constant (comfortable)
    const reducedK = o.reduced ? 0.6 : 1;
    const target = p.speed * o.travel * reducedK * (1 + p.energySpeed * f.energy + p.surgeSpeed * f.surge * (o.reduced ? 0.3 : 1)) * (1 - p.calmSlow * f.calm);
    f.speed += (target - f.speed) * k(f.speed < target ? 1.8 : 2.6);
    f.dist += f.speed * dt;

    // once the boundary is fully behind, settle into the new environment
    if (f.envA !== f.envB && f.dist > f.envZ + f.envL * 1.2 + 5) {
      f.envA = f.envB;
      f.envZ = -1e6;
    }

    // limited mouse look, heavily smoothed
    const lk = o.look * 0.14 * (o.reduced ? 0.4 : 1);
    f.look.x += (o.mouse.x * lk - f.look.x) * k(0.5);
    f.look.y += (o.mouse.y * lk * 0.6 - f.look.y) * k(0.5);
    f.atmos = o.atmos * (1 + f.calm * 0.25);
  }
}
