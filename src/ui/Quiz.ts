import { WORLDS, WORLD_BY_ID } from '../config/worlds';
import { h } from './dom';

// "Discover Your Frequency": a short, visual personality quiz that matches the visitor to one
// of the worlds, then makes a shareable result card sized for Instagram Stories (1080 × 1920).

// v33: a longer, more accurate test. Every world has a personality profile on 7 axes; every answer
// says where the visitor sits on some of those axes (and sometimes names worlds directly, e.g. sound).
// The result is the world whose profile is closest to the visitor's, with the next two shown too.

type Axis = 'E' | 'D' | 'W' | 'N' | 'R' | 'T' | 'S';
const AXES: Axis[] = ['E', 'D', 'W', 'N', 'R', 'T', 'S'];
interface Option { label: string; colors: string[]; set: Partial<Record<Axis, number>>; worlds?: string[] }
interface Question { q: string; sub?: string; options: Option[] }

/** E energy (calm→intense) · D darkness (bright→dark) · W warmth (cold→warm) · N nature (city/tech→nature)
 *  R surreal (real→impossible) · T time (past→future) · S company (alone→crowd) */
const PROFILE: Record<string, number[]> = {
  //            E    D    W    N    R    T    S
  nostalgia:   [.55, .5,  .7,  .1,  .45, .1,  .45],
  somewhere:   [.2,  .2,  .7,  .8,  .75, .15, .1],
  obsidian:    [.6,  .95, .3,  .1,  .75, .7,  .1],
  paradise:    [.35, .05, .9,  .95, .2,  .5,  .6],
  malfunction: [.7,  .6,  .2,  0,   .85, .9,  .2],
  ascension:   [.35, .3,  .85, .8,  .5,  .1,  .1],
  velocity:    [.95, .7,  1,   .6,  .45, .5,  .3],
  snowfall:    [.15, .5,  .05, .9,  .3,  .4,  .1],
  groove:      [.75, .4,  .8,  .05, .4,  .3,  .95],
  euphoria:    [.65, .1,  .6,  .9,  .4,  .5,  .65],
  havoc:       [.9,  .8,  .5,  .05, .5,  .6,  .9],
  afterhours:  [.4,  .7,  .6,  .1,  .2,  .5,  .3],
  mirage:      [.45, .45, .8,  .45, .6,  .05, .4],
  eclipse:     [.55, .85, .2,  .3,  .85, .95, .2],
  bedroom:     [.15, .4,  .85, .1,  .3,  .4,  .2],
  horizon:     [.3,  .6,  .2,  .9,  .3,  .4,  .05],
  voltage:     [.75, .4,  .3,  0,   .4,  1,   .65],
  annihilation:[1,   .85, .7,  0,   .5,  .6,  .55],
  solitude:    [.2,  .7,  .4,  .1,  .2,  .5,  0],
  daydream:    [.4,  .1,  .6,  .6,  1,   .6,  .3],
};

const QUESTIONS: Question[] = [
  { q: 'Which landscape makes you feel most alive?', options: [
    { label: 'A neon city at night', colors: ['#ff2bd6', '#2b1055', '#00e5ff'], set: { N: 0, D: .65, T: .6 } },
    { label: 'Wild, open nature', colors: ['#9fd36b', '#2f5d3a', '#5fa8ff'], set: { N: 1, D: .2 } },
    { label: 'Deep space', colors: ['#2a0a5e', '#05060a', '#7b5cff'], set: { R: .85, T: .95, D: .85, N: .3 } },
    { label: 'A place that can\'t exist', colors: ['#ffb6f0', '#8be9ff', '#b388ff'], set: { R: 1, D: .2 } },
  ] },
  { q: 'How is your energy right now?', options: [
    { label: 'Slow and cosy', colors: ['#ffcf99', '#5b3a2a', '#ff8fab'], set: { E: .1 } },
    { label: 'A steady glide', colors: ['#8bd3ff', '#1c2a4a', '#c9a2ff'], set: { E: .4 } },
    { label: 'Ready to dance', colors: ['#ff4ecd', '#3b0a3a', '#ffd166'], set: { E: .75, S: .8 } },
    { label: 'Full throttle', colors: ['#ff1744', '#120000', '#ffea00'], set: { E: 1 } },
  ] },
  { q: 'Pick the light you would live in', options: [
    { label: 'Golden hour', colors: ['#ffb86b', '#7a3c1a', '#ff5f9e'], set: { W: .9, D: .2 } },
    { label: 'Cold moonlight', colors: ['#9fb4ff', '#0b1a3a', '#e8f0ff'], set: { W: .1, D: .6 } },
    { label: 'Neon glow', colors: ['#00f0ff', '#14002a', '#ff2bd6'], set: { W: .35, D: .65, N: 0 } },
    { label: 'Darkness and one light', colors: ['#ff3b0a', '#000000', '#3a0a0a'], set: { D: .95 } },
  ] },
  { q: 'Would you rather explore the past or the future?', options: [
    { label: 'The past', colors: ['#e0b07a', '#4a2a1a', '#f7e3c0'], set: { T: 0 } },
    { label: 'The future', colors: ['#00e5ff', '#0a1a2f', '#7cff4f'], set: { T: 1 } },
    { label: 'Right now', colors: ['#ff3d7f', '#121212', '#ffbd2e'], set: { T: .5, R: .2 } },
    { label: 'A time that never was', colors: ['#c9a2ff', '#2a1a4a', '#ffd1e8'], set: { R: 1, T: .3 } },
  ] },
  { q: 'Who is with you?', options: [
    { label: 'Nobody. Just my thoughts', colors: ['#3a4a6a', '#0b0f1a', '#9bb7d4'], set: { S: 0 } },
    { label: 'One close person', colors: ['#ff9eb5', '#3a1a2a', '#ffd6a5'], set: { S: .3 } },
    { label: 'A few good friends', colors: ['#ffd23f', '#2a3a1a', '#3ee8c9'], set: { S: .65 } },
    { label: 'A packed crowd', colors: ['#ff4ecd', '#1a0030', '#06d6a0'], set: { S: 1, E: .85 } },
  ] },
  { q: 'Which sound pulls you in?', sub: 'This one counts a lot.', options: [
    { label: 'Warm synths and tape hiss', colors: ['#ff8fab', '#5b2a86', '#ffcf99'], set: { E: .35 }, worlds: ['nostalgia', 'bedroom', 'somewhere', 'daydream'] },
    { label: 'Heavy bass, glitches and drops', colors: ['#ff2e2e', '#0d0d0d', '#39ff88'], set: { E: .95 }, worlds: ['annihilation', 'havoc', 'velocity', 'obsidian', 'malfunction', 'voltage'] },
    { label: 'Soft piano and rain', colors: ['#9bb7d4', '#1c2a3a', '#e6eef7'], set: { E: .15 }, worlds: ['solitude', 'snowfall', 'horizon', 'afterhours'] },
    { label: 'Grooves and big melodies', colors: ['#ffc94a', '#5a1a4a', '#20c997'], set: { S: .75, D: .2 }, worlds: ['groove', 'euphoria', 'paradise', 'mirage', 'ascension', 'eclipse'] },
  ] },
  { q: 'What weather feels like you?', options: [
    { label: 'Sun and sea breeze', colors: ['#ffd166', '#1a6a8a', '#7fe7ff'], set: { W: .9, N: .9, D: .1 }, worlds: ['paradise'] },
    { label: 'Rain on the window', colors: ['#6a7a9a', '#141a26', '#ffb36b'], set: { D: .65, N: .1, E: .25 }, worlds: ['afterhours', 'solitude', 'bedroom'] },
    { label: 'Snow and silence', colors: ['#e8f0ff', '#2a3a5a', '#9fb4ff'], set: { W: 0, E: .1, N: .9 }, worlds: ['snowfall'] },
    { label: 'Storm and lightning', colors: ['#c0c8ff', '#0a0a14', '#7a5cff'], set: { E: .85, D: .8 }, worlds: ['horizon', 'havoc'] },
  ] },
  { q: 'Which feeling do you chase?', options: [
    { label: 'Longing and calm', colors: ['#c9a2ff', '#3b2a5a', '#ffd1e8'], set: { T: .15, D: .45, E: .15 } },
    { label: 'Joy', colors: ['#ffd23f', '#ff7eb6', '#3ee8c9'], set: { D: .1, E: .65, S: .7 } },
    { label: 'Awe and mystery', colors: ['#f2e6c9', '#1a1040', '#6a4cff'], set: { R: .8, E: .45, D: .6 } },
    { label: 'Adrenaline', colors: ['#ff1744', '#000000', '#ffea00'], set: { E: 1, D: .7 } },
  ] },
  { q: 'How do you want to travel?', options: [
    { label: 'Walking slowly', colors: ['#d8c3a5', '#3a2a1a', '#8e8d8a'], set: { E: .15 }, worlds: ['solitude', 'ascension', 'somewhere'] },
    { label: 'A long night ride', colors: ['#3a86ff', '#0b0b1a', '#ff006e'], set: { E: .45, D: .65, N: .1 }, worlds: ['afterhours', 'nostalgia', 'voltage'] },
    { label: 'Flying high', colors: ['#bde0fe', '#2a4a8a', '#ffc8dd'], set: { E: .6, N: .7, D: .2 }, worlds: ['euphoria', 'daydream', 'eclipse'] },
    { label: 'Racing', colors: ['#ff4a0a', '#1a0c08', '#ffb347'], set: { E: 1 }, worlds: ['velocity', 'voltage', 'havoc'] },
  ] },
  { q: 'Pick the colours that feel like you', options: [
    { label: 'Sunset pink and gold', colors: ['#ff5f9e', '#7a3cff', '#ffb86b'], set: { W: .9, D: .25 } },
    { label: 'Midnight blue and silver', colors: ['#0b1f4a', '#05070f', '#9fb3c8'], set: { W: .1, D: .65 } },
    { label: 'Ember red and black', colors: ['#ff3b0a', '#120806', '#ff9a3c'], set: { W: 1, D: .9, E: .85 } },
    { label: 'Electric cyan and violet', colors: ['#00f0ff', '#14002a', '#b14bff'], set: { W: .2, N: 0, T: .9 } },
  ] },
  { q: 'Where would you stand and listen?', sub: 'Trust your first instinct.', options: [
    { label: 'A cliff above a stormy sea', colors: ['#5a6a8a', '#0a1220', '#ffd27a'], set: { N: 1, S: 0, W: .2 }, worlds: ['horizon'] },
    { label: 'Among black monoliths', colors: ['#ff1a2a', '#050505', '#3a0a0a'], set: { D: 1, R: .8 }, worlds: ['obsidian'] },
    { label: 'Inside a giant machine', colors: ['#ffb000', '#1a1208', '#ff4a0a'], set: { E: 1, N: 0 }, worlds: ['annihilation', 'malfunction'] },
    { label: 'In my own little room', colors: ['#ffcf99', '#3a2a3a', '#ff9eb5'], set: { E: .1, S: .1, W: .9 }, worlds: ['bedroom'] },
  ] },
];

/** Calibration so no world wins just because its profile sits in the middle (tuned by simulation). */
const OFFSET: Record<string, number> = {nostalgia: -0.0189, somewhere: 0.0168, obsidian: -0.0053, paradise: 0.0394, malfunction: -0.0077, ascension: 0.032, velocity: 0.0013, snowfall: 0.02, groove: 0.0163, euphoria: -0.0111, havoc: -0.0189, afterhours: -0.0213, mirage: -0.014, eclipse: -0.012, bedroom: 0.0015, horizon: -0.0104, voltage: 0.0007, annihilation: 0.0181, solitude: 0.0118, daydream: -0.0384};

const TRAITS: Record<Axis, [string, string]> = {
  E: ['Calm', 'High energy'], D: ['Bright', 'Night'], W: ['Cool tones', 'Warm tones'], N: ['City', 'Nature'],
  R: ['Grounded', 'Dreamlike'], T: ['Nostalgic', 'Futuristic'], S: ['Solitary', 'Social'],
};

/** Archetype for each world: a name and one line about the visitor. */
const ARCHETYPES: Record<string, [string, string]> = {
  nostalgia: ['The Romantic', 'You live in the glow of neon sunsets and the songs that shaped you.'],
  somewhere: ['The Dreamer', 'You find beauty in forgotten places, distant memories and realities that never existed.'],
  obsidian: ['The Shadow', 'You are drawn to the dark and the silent, and you are calm where others are afraid.'],
  paradise: ['The Free Spirit', 'Warm light, open water, no plans. You carry summer with you.'],
  malfunction: ['The Glitch', 'You break the rules beautifully, and the system was never built for you.'],
  ascension: ['The Seeker', 'You climb toward something higher, one gate at a time.'],
  velocity: ['The Runaway', 'You move fastest when everything around you is on fire.'],
  snowfall: ['The Quiet Heart', 'You hear the music in silence and find warmth in the cold.'],
  groove: ['The Mover', 'Rhythm is your first language. Every night is a reason to dance.'],
  euphoria: ['The Rebirth', 'You rise every time, brighter than before, above the mountains.'],
  havoc: ['The Storm', 'Chaos does not scare you. You make it light up.'],
  afterhours: ['The Night Owl', 'You do your best thinking after midnight, when the city reflects on the river.'],
  mirage: ['The Wanderer', 'You chase golden horizons and stories older than time.'],
  eclipse: ['The Cosmic Soul', 'You feel at home among the stars, closer to the edge of the universe.'],
  bedroom: ['The Homebody', 'Fairy lights, a record spinning, a small room full of big feelings.'],
  horizon: ['The Lighthouse', 'You keep watch through storms and guide others home.'],
  voltage: ['The Live Wire', 'You run on electricity and city lights, always switched on.'],
  annihilation: ['The Force', 'You hit hard, you build loud, you leave nothing standing.'],
  solitude: ['The Lone Walker', 'You are comfortable alone with your thoughts on the way home.'],
  daydream: ['The Imaginer', 'Your mind blooms with colours that do not exist yet.'],
};

export class Quiz {
  el: HTMLElement;
  private step = 0;
  private answers: Option[] = [];
  private ranked: { id: string; pct: number }[] = [];
  private you: number[] = [];
  private result: string | null = null;
  private cardUrl: string | null = null;
  private cardBlob: Blob | null = null;

  constructor(private enter: (worldId: string) => void) {
    this.el = h('div', { class: 'quiz', role: 'dialog', 'aria-label': 'Discover your frequency', 'aria-hidden': 'true' });
    this.el.addEventListener('pointerdown', (e) => e.stopPropagation());
    document.body.append(this.el);
  }

  open() {
    this.step = 0;
    this.answers = [];
    this.result = null;
    this.el.classList.add('open');
    document.body.classList.add('quiz-open');
    this.el.setAttribute('aria-hidden', 'false');
    this.render();
  }

  close() {
    this.el.classList.remove('open');
    document.body.classList.remove('quiz-open');
    this.el.setAttribute('aria-hidden', 'true');
  }

  private shell(...kids: (Node | string)[]) {
    this.el.replaceChildren(
      h('div', { class: 'qz-inner' },
        h('button', { class: 'qz-close', 'aria-label': 'Close', onclick: () => this.close() }, '×'),
        ...kids));
  }

  private render() {
    if (this.result) return this.renderResult();
    const Q = QUESTIONS[this.step];
    const dots = h('div', { class: 'qz-dots' }, ...QUESTIONS.map((_, i) => h('span', { class: i < this.step ? 'done' : i === this.step ? 'on' : '' })));
    const grid = h('div', { class: Q.options.length > 4 ? 'qz-grid six' : 'qz-grid' });
    Q.options.forEach((o) => {
      const bg = `radial-gradient(120% 90% at 20% 15%, ${o.colors[0]} 0%, transparent 60%), radial-gradient(120% 100% at 85% 90%, ${o.colors[2]} 0%, transparent 55%), ${o.colors[1]}`;
      grid.append(h('button', { class: 'qz-opt', style: `background:${bg}`, onclick: () => this.pick(o) },
        h('span', { class: 'qz-shine' }), h('span', { class: 'qz-lbl' }, o.label)));
    });
    this.shell(
      h('div', { class: 'qz-kicker' }, 'Discover your frequency'),
      dots,
      h('h2', { class: 'qz-q' }, Q.q),
      Q.sub ? h('div', { class: 'qz-sub' }, Q.sub) : '',
      grid,
      h('div', { class: 'qz-foot' },
        this.step > 0 ? h('button', { class: 'qz-back', onclick: () => { this.step--; this.answers.pop(); this.render(); } }, '← Back') : '',
        h('span', {}, `${this.step + 1} / ${QUESTIONS.length}`)));
  }

  private pick(o: Option) {
    this.answers.push(o);
    this.step++;
    if (this.step >= QUESTIONS.length) this.compute();
    this.el.querySelector('.qz-inner')?.classList.add('out');
    setTimeout(() => this.render(), 220);
  }

  /** Average the answers into a personality profile, then rank every world by closeness. */
  private compute() {
    const sum = AXES.map(() => 0), cnt = AXES.map(() => 0);
    const bonus: Record<string, number> = {};
    for (const a of this.answers) {
      AXES.forEach((k, i) => { const v = a.set[k]; if (v !== undefined) { sum[i] += v; cnt[i]++; } });
      (a.worlds || []).forEach((w, i) => (bonus[w] = (bonus[w] || 0) + 1 - i*.08));
    }
    this.you = AXES.map((_, i) => (cnt[i] ? sum[i]/cnt[i] : .5));
    const wgt = cnt.map((c) => Math.min(1, .35 + c*.22));      // axes the visitor answered more about count more
    const ids = WORLDS.map((w) => w.id).filter((id) => PROFILE[id] && ARCHETYPES[id]);
    const raw = ids.map((id) => {
      const pr = PROFILE[id];
      let d = 0, ws = 0;
      pr.forEach((v, i) => { d += wgt[i]*(v - this.you[i])**2; ws += wgt[i]; });
      const dist = Math.sqrt(d/ws);                            // 0 (identical) … ~1
      return { id, score: (1 - dist) + .06*(bonus[id] || 0) + (OFFSET[id] || 0) };
    }).sort((a, b) => b.score - a.score);
    const top = raw[0].score;
    this.ranked = raw.map((r) => ({ id: r.id, pct: Math.max(50, Math.min(99, Math.round(99 - (top - r.score)*120 - (1 - Math.min(1, top))*25))) }));
    this.result = raw[0].id;
  }

  private resonance() {
    return this.ranked[0]?.pct ?? 90;
  }

  private traits() {
    // the visitor's three strongest leanings, e.g. "High energy · Night · Futuristic"
    return AXES.map((k, i) => ({ k, v: this.you[i] ?? .5 }))
      .sort((a, b) => Math.abs(b.v - .5) - Math.abs(a.v - .5)).slice(0, 3)
      .map(({ k, v }) => TRAITS[k][v >= .5 ? 1 : 0]);
  }

  private renderResult() {
    const id = this.result!;
    const w = WORLD_BY_ID[id];
    const [name, line] = ARCHETYPES[id];
    const res = this.resonance();
    const img = h('img', { class: 'qz-card', alt: `${name}, Dimension ${w.index}: ${w.name}` });
    this.shell(
      h('div', { class: 'qz-kicker' }, 'Your sonic identity'),
      h('div', { class: 'qz-result' },
        img,
        h('div', { class: 'qz-rtext' },
          h('div', { class: 'qz-arch' }, name),
          h('div', { class: 'qz-dim' }, `Dimension ${String(w.index).padStart(2, '0')} · ${w.name}`),
          h('p', { class: 'qz-line' }, line),
          h('div', { class: 'qz-res' }, h('span', {}, 'Emotional resonance'), h('b', {}, `${res}%`)),
          h('div', { class: 'qz-bar' }, h('i', { style: `width:${res}%;background:linear-gradient(90deg,${w.palette.join(',')})` })),
          h('div', { class: 'qz-btns' },
            h('button', { class: 'qz-go', onclick: () => { this.close(); this.enter(id); } }, `Enter ${w.name}`),
            h('button', { class: 'qz-sec', onclick: () => this.share(name, w.name) }, 'Share'),
            h('button', { class: 'qz-sec', onclick: () => this.open() }, 'Retake')))));
    this.drawCard(id, name, line, res).then((url) => { if (url) img.src = url; });
  }

  /** The Instagram Story card: 1080 × 1920, drawn from the world's colours. */
  private async drawCard(id: string, name: string, line: string, res: number) {
    const w = WORLD_BY_ID[id];
    const W = 1080, H = 1920;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const g = c.getContext('2d');
    if (!g) return null;
    try { await document.fonts.ready; } catch { /* ignore */ }
    const pal = w.palette;
    g.fillStyle = '#05060a';
    g.fillRect(0, 0, W, H);
    // colour fields
    const blob = (x: number, y: number, r: number, col: string, a: number) => {
      const gr = g.createRadialGradient(x, y, 0, x, y, r);
      gr.addColorStop(0, col + Math.round(a*255).toString(16).padStart(2, '0'));
      gr.addColorStop(1, col + '00');
      g.fillStyle = gr;
      g.fillRect(0, 0, W, H);
    };
    blob(W*.2, H*.18, 900, pal[0], .9);
    blob(W*.9, H*.45, 800, pal[2] || pal[0], .55);
    blob(W*.3, H*.85, 900, pal[3] || pal[1], .6);
    g.fillStyle = 'rgba(5,6,10,0.25)';
    g.fillRect(0, 0, W, H);
    // frequency rings and a waveform
    g.save();
    g.translate(W/2, H*.3);
    for (let i = 0; i < 14; i++) {
      g.beginPath();
      const r = 120 + i*28;
      for (let a = 0; a <= Math.PI*2 + .01; a += .02) {
        const rr = r + Math.sin(a*(3 + (i % 4)) + i)*8*(i/14 + .3) + Math.sin(a*9 + i*2)*3;
        const x = Math.cos(a)*rr, y = Math.sin(a)*rr;
        if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
      }
      g.strokeStyle = `rgba(255,255,255,${0.5 - i*0.03})`;
      g.lineWidth = i === 0 ? 4 : 2;
      g.stroke();
    }
    g.restore();
    g.beginPath();
    for (let x = 80; x <= W - 80; x += 6) {
      const t = (x - 80)/(W - 160);
      const y = H*.53 + Math.sin(t*40)*Math.sin(t*Math.PI)*36*(0.6 + 0.4*Math.sin(t*7));
      if (x === 80) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = 'rgba(255,255,255,0.55)';
    g.lineWidth = 3;
    g.stroke();
    // text
    const F = "'Space Grotesk Variable', 'Space Grotesk', system-ui, sans-serif";
    g.fillStyle = 'rgba(255,255,255,0.75)';
    g.textAlign = 'center';
    g.font = `500 34px ${F}`;
    this.spaced(g, 'YOUR SONIC IDENTITY', W/2, 170, 10);
    g.fillStyle = '#fff';
    g.font = `300 128px ${F}`;
    const ty = H*.63;
    g.fillText(name, W/2, ty, W - 120);
    g.font = `500 40px ${F}`;
    g.fillStyle = 'rgba(255,255,255,0.85)';
    this.spaced(g, `DIMENSION ${String(w.index).padStart(2, '0')} — ${w.name.toUpperCase()}`, W/2, ty + 90, 6);
    g.font = `400 42px ${F}`;
    g.fillStyle = 'rgba(255,255,255,0.8)';
    this.wrap(g, line, W/2, ty + 180, W - 220, 58);
    // resonance
    const y0 = H - 330;
    g.font = `500 32px ${F}`;
    g.fillStyle = 'rgba(255,255,255,0.7)';
    this.spaced(g, 'EMOTIONAL RESONANCE', W/2, y0, 6);
    g.font = `300 120px ${F}`;
    g.fillStyle = '#fff';
    g.fillText(`${res}%`, W/2, y0 + 120);
    const bx = 200, bw = W - 400, by = y0 + 160;
    g.fillStyle = 'rgba(255,255,255,0.15)';
    this.round(g, bx, by, bw, 10, 5);
    const lg = g.createLinearGradient(bx, 0, bx + bw, 0);
    pal.forEach((p, i) => lg.addColorStop(i/(pal.length - 1), p));
    g.fillStyle = lg;
    this.round(g, bx, by, bw*res/100, 10, 5);
    g.font = `500 30px ${F}`;
    g.fillStyle = 'rgba(255,255,255,0.6)';
    this.spaced(g, 'SONIC DIMENSIONS', W/2, H - 70, 14);
    const blobOut = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
    this.cardBlob = blobOut;
    if (this.cardUrl) URL.revokeObjectURL(this.cardUrl);
    this.cardUrl = blobOut ? URL.createObjectURL(blobOut) : c.toDataURL('image/png');
    return this.cardUrl;
  }

  private spaced(g: CanvasRenderingContext2D, t: string, x: number, y: number, sp: number) {
    const ls = g as unknown as { letterSpacing?: string };
    if (typeof ls.letterSpacing === 'string') { ls.letterSpacing = `${sp}px`; g.fillText(t, x + sp/2, y); ls.letterSpacing = '0px'; }
    else g.fillText(t, x, y);
  }

  private wrap(g: CanvasRenderingContext2D, text: string, x: number, y: number, max: number, lh: number) {
    const words = text.split(' ');
    let line = '';
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (g.measureText(test).width > max && line) { g.fillText(line, x, y); line = word; y += lh; }
      else line = test;
    }
    if (line) g.fillText(line, x, y);
  }

  private round(g: CanvasRenderingContext2D, x: number, y: number, w: number, hh: number, r: number) {
    g.beginPath();
    g.roundRect ? g.roundRect(x, y, Math.max(w, 1), hh, r) : g.rect(x, y, w, hh);
    g.fill();
  }

  private async share(name: string, world: string) {
    const blob = this.cardBlob;
    const text = `My sonic identity is ${name} (${world}). Discover yours:`;
    const url = location.origin + location.pathname;
    if (blob) {
      const file = new File([blob], 'sonic-identity.png', { type: 'image/png' });
      const nav = navigator as Navigator & { canShare?: (d: unknown) => boolean };
      if (nav.share && nav.canShare?.({ files: [file] })) {
        try { await nav.share({ files: [file], text, url } as ShareData); return; } catch { /* cancelled */ return; }
      }
    }
    // fallback: download the image
    if (this.cardUrl) {
      const a = h('a', { href: this.cardUrl, download: 'sonic-identity.png' });
      document.body.append(a); a.click(); a.remove();
    }
  }
}
