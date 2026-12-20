// v36: touch / click effect. The scene bends outward for a moment from the point you tap or click,
// like a bass hit (the shockwave lives in PostFX's composite pass). Clicks on buttons, menus, the quiz
// or the music player are left alone, and it's off for visitors who ask for reduced motion.

const SKIP = 'button, a, input, select, textarea, label, iframe, .drawer, .quiz, .player-card, .sp-mini, .np-card, .sp-start, .sp-list, .top, .freq-btn, .toast';

export class TouchFx {
  private reduced = matchMedia('(prefers-reduced-motion: reduce)');

  constructor(private shock: (x: number, y: number) => void) {
    window.addEventListener('pointerdown', (e: PointerEvent) => {
      if (e.button > 0 || this.reduced.matches) return;
      const t = e.target as HTMLElement | null;
      if (t?.closest?.(SKIP)) return;
      if (document.body.classList.contains('quiz-open') || document.body.classList.contains('sp-starting') || document.body.classList.contains('sp-listing')) return;
      this.shock(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
    }, { passive: true });
  }
}
