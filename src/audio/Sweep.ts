// DJ-style transition layer for Spotify Mode.
//
// Spotify's embed player gives websites no volume control and no access to its audio,
// so the site cannot fade or crossfade Spotify itself. Instead, at each song or world
// change this plays a short, quiet filtered-noise "riser" that peaks on the cut and
// washes out with an echo tail, the way a DJ masks a hard cut with an FX sweep.
// Everything is synthesised in the browser; no audio files are used.

export class Sweep {
  private ctx: AudioContext | null = null;
  private noise: AudioBuffer | null = null;
  enabled = true;
  level = 0.22;

  setEnabled(on: boolean) {
    this.enabled = on;
    localStorage.setItem('sd.spotify.sweeps', on ? '1' : '0');
  }

  /** Call from a click/tap so the browser lets the sound play later. */
  unlock() {
    const c = this.context();
    if (c && c.state === 'suspended') c.resume().catch(() => {});
  }

  private context() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      const len = this.ctx.sampleRate * 2;
      this.noise = this.ctx.createBuffer(2, len, this.ctx.sampleRate);
      for (let ch = 0; ch < 2; ch++) {
        const d = this.noise.getChannelData(ch);
        for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      }
    }
    return this.ctx;
  }

  /**
   * Plays a riser that peaks after `rise` seconds and then fades over `tail` seconds.
   * Returns the number of ms until the peak (when the music should switch).
   */
  play(rise = 1.6, tail = 2.6): number {
    if (!this.enabled) return 0;
    const c = this.context();
    if (!c || !this.noise || c.state !== 'running') return 0;
    const t0 = c.currentTime + 0.02;
    const peak = t0 + rise;
    const end = peak + tail;

    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;

    const bp = c.createBiquadFilter();
    bp.type = 'bandpass';
    bp.Q.value = 1.4;
    bp.frequency.setValueAtTime(350, t0);
    bp.frequency.exponentialRampToValueAtTime(7000, peak);
    bp.frequency.exponentialRampToValueAtTime(500, end);

    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(this.level, peak);
    g.gain.exponentialRampToValueAtTime(0.0001, end);

    // echo tail
    const delay = c.createDelay(1);
    delay.delayTime.value = 0.32;
    const fb = c.createGain();
    fb.gain.value = 0.38;
    const wet = c.createGain();
    wet.gain.value = 0.5;
    const lp = c.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 3200;

    // soft sub "thump" on the cut
    const osc = c.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(90, peak);
    osc.frequency.exponentialRampToValueAtTime(38, peak + 0.6);
    const og = c.createGain();
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.setValueAtTime(0.0001, peak - 0.01);
    og.gain.exponentialRampToValueAtTime(this.level * 1.1, peak + 0.02);
    og.gain.exponentialRampToValueAtTime(0.0001, peak + 0.9);

    src.connect(bp).connect(g);
    g.connect(c.destination);
    g.connect(delay);
    delay.connect(lp).connect(fb).connect(delay);
    lp.connect(wet).connect(c.destination);
    osc.connect(og).connect(c.destination);

    src.start(t0);
    src.stop(end + 0.1);
    osc.start(t0);
    osc.stop(peak + 1);
    setTimeout(() => {
      try {
        delay.disconnect();
        fb.disconnect();
        wet.disconnect();
      } catch {
        /* already gone */
      }
    }, (end - c.currentTime + 3) * 1000);
    return rise * 1000;
  }
}
