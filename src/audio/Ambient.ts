import type { AudioFrame } from '../engine/types';

export function emptyFrame(): AudioFrame {
  return { sub: 0, bass: 0, mid: 0, high: 0, loudness: 0, kick: 0, snare: 0, hat: 0, melody: 0, build: 0, drop: 0, beat: 0, bpm: 120, live: false };
}

/**
 * Ambient choreography used when no local audio is analysed (Spotify Mode or idle).
 * It is purely time-based and deliberately independent of any Spotify playback:
 * slow breathing values so the worlds stay alive without pretending to react to music.
 */
export class AmbientPulse {
  private f = emptyFrame();
  frame(t: number): AudioFrame {
    const f = this.f;
    const slow = 0.5 + 0.5 * Math.sin(t * 0.21);
    const slower = 0.5 + 0.5 * Math.sin(t * 0.073 + 1.3);
    f.sub = 0.22 + 0.12 * slow;
    f.bass = 0.25 + 0.15 * Math.sin(t * 0.37) * 0.5 + 0.1 * slower;
    f.mid = 0.3 + 0.12 * Math.sin(t * 0.29 + 2);
    f.high = 0.2 + 0.1 * Math.sin(t * 0.53 + 4);
    f.loudness = 0.35;
    const phase = (t * 0.5) % 1; // 30 BPM "breath"
    f.kick = Math.pow(1 - phase, 6) * 0.25;
    f.snare = 0;
    f.hat = 0.1 + 0.05 * Math.sin(t * 1.7);
    f.melody = 0.3 + 0.2 * slower;
    f.build = 0.15 * slow;
    f.drop = 0;
    f.beat = phase;
    f.bpm = 120;
    f.live = false;
    return f;
  }
}
