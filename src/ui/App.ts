import { Engine } from '../engine/Engine';
import { WORLDS, WORLD_BY_ID } from '../config/worlds';
import { UNIVERSE_CONFIG } from '../worlds/universe-config';
import { settings, DEFAULT_SETTINGS, type VisualSettings, type QualityPreset } from '../settings/Settings';
import { AmbientPulse } from '../audio/Ambient';

const SHARE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M8 11H6.5A1.5 1.5 0 0 0 5 12.5v7A1.5 1.5 0 0 0 6.5 21h11a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5H16"/></svg>';
const SPOTIFY_LOGO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 1.5a10.5 10.5 0 1 0 0 21 10.5 10.5 0 0 0 0-21Zm4.8 15.2a.65.65 0 0 1-.9.2c-2.5-1.5-5.6-1.9-9.3-1a.65.65 0 1 1-.3-1.3c4-.9 7.5-.5 10.3 1.2.3.2.4.6.2.9Zm1.3-2.9a.8.8 0 0 1-1.1.3c-2.8-1.7-7.2-2.3-10.6-1.2a.8.8 0 1 1-.5-1.6c3.9-1.2 8.7-.6 11.9 1.4.4.2.5.7.3 1.1Zm.1-3c-3.4-2-9-2.2-12.2-1.2a1 1 0 1 1-.6-1.9c3.7-1.1 9.9-.9 13.8 1.4a1 1 0 0 1-1 1.7Z"/></svg>';
import { getPlaylistUrl, parsePlaylistId } from '../config/spotify';
import { h, ICON, fmtTime } from './dom';
import { SpotifyEmbed } from '../spotify/embed';
import { Sweep } from '../audio/Sweep';
import { trackInfo, type TrackInfo } from '../spotify/trackInfo';
import { loadShuffleLists, loadPlaylistLists, shuffleLists } from '../config/shuffle';
import { JourneyDirector } from './JourneyDirector';
import { Quiz } from './Quiz';
import { TouchFx } from './TouchFx';
import type { AudioFrame } from '../engine/types';

type Panel = 'worlds' | null;

const CHANNEL = 'sonic-dimensions-output';

/** Two-step confirmation inside the button itself (no blocking dialogs). Returns true on the second click. */
function armConfirm(btn: HTMLElement, label: string) {
  if (btn.dataset.armed === '1') return true;
  const prev = btn.textContent;
  btn.dataset.armed = '1';
  btn.textContent = label;
  setTimeout(() => { btn.dataset.armed = ''; btn.textContent = prev; }, 3500);
  return false;
}

export class App {
  engine: Engine;
  ui = h('div', { class: 'ui' });
  panel: Panel = null;
  ambient = new AmbientPulse();
  drawer!: HTMLElement;
  drawerBody!: HTMLElement;
  drawerTitle!: HTMLElement;
  titleEl!: HTMLElement;
  dockEl!: HTMLElement;
  toastEl!: HTMLElement;
  hoverEl!: HTMLElement;
  hintEl!: HTMLElement;
  loadingEl!: HTMLElement;
  journey: JourneyDirector;
  channel: BroadcastChannel | null = null;
  outputOpen = false;
  private idleTimer = 0;
  embed!: SpotifyEmbed;
  // v14: the Spotify player is the only music control, so it is never hidden
  spHidden = false;
  spAutoplay = true;
  sweep = new Sweep();
  /** performance.now() of the next/last transition peak, and its rise time, for the visual build-up and drop. */
  private fxPeak = -1e9;
  private fxRise = 1600;
  private sweptTrack: string | null = null;

  constructor(engine: Engine) {
    this.engine = engine;
    this.journey = new JourneyDirector(engine, () => false, () => false);
    this.journey.songRemaining = () => (this.embed?.playing ? this.embed.remaining() : Infinity);
    document.body.append(this.ui);
    this.build();
    this.wire();
  }

  // ───────────────────────── layout ─────────────────────────
  private build() {
    const brand = h('div', { class: 'brand' }, h('div', { class: 'mark' }, 'Sonic Dimensions'));
    this.titleEl = h('div', { class: 'title' });
    this.quiz = new Quiz((id) => { if (id !== this.world.id) this.goWorld(id); });
    const top = h('nav', { class: 'top', 'aria-label': 'Controls' },
      h('button', { class: 'freq-btn', id: 'btn-freq', title: 'Discover your frequency', 'aria-label': 'Discover your frequency', onclick: () => { this.toggle(null); this.freqShown = 9; this.freqHint.classList.remove('on'); document.body.classList.remove('fh-on'); this.quiz.open(); } },
        h('span', { class: 'freq-ico', 'aria-hidden': 'true' }, '✦'), h('span', { class: 'freq-txt' }, 'Your frequency'),
        // v47: hint under the quiz button on arrival
        this.freqHint = h('span', { class: 'freq-hint', 'aria-hidden': 'true' },
          h('span', { class: 'fh-ch', html: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>' }),
          h('span', { class: 'fh-t' }, 'Find the world that matches you'))),
      this.iconBtn('grid', 'Worlds (W)', () => this.toggle('worlds'), 'btn-worlds'),
    );
    this.drawerTitle = h('h2');
    this.drawerBody = h('div', { class: 'body' });
    this.drawer = h('aside', { class: 'drawer', 'aria-hidden': 'true' },
      h('header', {}, this.drawerTitle, this.iconBtn('close', 'Close', () => this.toggle(null))),
      this.drawerBody);
    this.dockEl = h('div', { class: 'dock', role: 'region', 'aria-label': 'Music player' });
    this.toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
    this.hoverEl = h('div', { class: 'hover-label' });
    this.loadingEl = h('div', { class: 'loading' }, 'ENTERING…');
    this.hintEl = h('div', { class: 'universe-hint' },
      h('h1', {}, 'Sonic Dimensions'),
      h('div', { class: 'tag' }, 'Different frequencies. Different realities.'),
      h('div', { class: 'cta' }, 'Drag to explore · select a world to enter'));
    // v15: side arrows (also scroll / swipe left and right), arrival name card, welcome screen
    this.arrowL = h('button', { class: 'nav-arrow left', 'aria-label': 'Previous world', title: 'Previous world', html: ICON.chevL, onclick: () => this.stepWorld(-1) });
    this.arrowR = h('button', { class: 'nav-arrow right', 'aria-label': 'Next world', title: 'Next world', html: ICON.chevR, onclick: () => this.stepWorld(1) });
    this.cardEl = h('div', { class: 'name-card', 'aria-hidden': 'true' });
    this.ui.append(brand, this.titleEl, top, this.arrowL, this.arrowR, this.drawer, this.toastEl, this.hoverEl, this.loadingEl);
    this.embed = new SpotifyEmbed(this.ui);
    this.embed.onChange = () => { if (this.embed.playing && this.startShown) this.endStart(); this.renderDock(); this.syncEmbed(); if (this.embed.playing && this.embed.track && this.npShownFor !== this.embed.track) this.announceTrack(this.embed.track); };
    this.embed.onTrackChange = (uri) => { if (this.embed.playing) this.announceTrack(uri); };
    this.embed.onEnded = () => { this.embed.nextTrack(); };
    const pls: Record<string, string> = {};
    for (const w of WORLDS) { const id = parsePlaylistId(getPlaylistUrl(w.id).url); if (id) pls[w.id] = id; }
    loadShuffleLists()
      .then(() => Promise.race([loadPlaylistLists(pls), new Promise((r) => setTimeout(r, 3500))]))
      .then(() => { this.syncEmbed(); this.renderDock(); });
    // v19: own square music card; Spotify's player runs inside it, out of sight
    this.pcArt = h('div', { class: 'pc-art' });
    this.pcPlay = h('button', { class: 'pc-btn pc-play', 'aria-label': 'Play / pause (Space)', html: ICON.play, onclick: () => this.spotifyToggle() });
    this.pcPrev = h('button', { class: 'pc-btn', 'aria-label': 'Previous song', title: 'Previous song', html: ICON.prev, onclick: () => this.spotifyPrev() });
    this.pcNext = h('button', { class: 'pc-btn', 'aria-label': 'Next song', title: 'Next song', html: ICON.next, onclick: () => this.spotifySkip() });
    this.pcLink = h('a', { class: 'pc-logo', target: '_blank', rel: 'noopener', title: 'Open in Spotify', 'aria-label': 'Open in Spotify', html: SPOTIFY_LOGO });
    this.playerCard = h('div', { class: 'player-card', role: 'region', 'aria-label': 'Music' },
      this.pcArt, this.embed.el, this.pcLink, h('div', { class: 'pc-row' }, this.pcPrev, this.pcPlay, this.pcNext));
    this.ui.append(this.playerCard);
    // v36: a short shockwave wherever you tap or click
    new TouchFx((x, y) => this.engine.post?.addShock(x, y));
    // v35: phones (iPhone above all) only let Spotify's player make sound after a tap on the player
    // itself, so when the music couldn't start on its own, the player is brought to the middle with a hint.
    this.spStart = h('div', { class: 'sp-start', role: 'dialog', 'aria-label': 'Start the music' },
      h('div', { class: 'sps-txt' }, h('b', {}, 'Tap ▶ to start the music'), h('span', {}, 'Your phone needs one tap before it can play sound')),
      h('button', { class: 'sps-skip', onclick: (e: Event) => { e.stopPropagation(); this.endStart(true); } }, 'Not now'));
    this.spStart.addEventListener('click', (e) => { if (e.target === this.spStart) this.embed.play(); });
    this.ui.append(this.spStart);
    // v40: phones: hold the music card to see the playlist's songs and pick one (bottom sheet)
    this.spListName = h('b', { class: 'spl-name' }, '');
    this.spListMeta = h('span', { class: 'spl-meta' }, '');
    this.spListSw = h('span', { class: 'spl-sw' });
    this.spSheet = h('div', { class: 'spl-sheet' },
      h('button', { class: 'spl-grab', 'aria-label': 'Close', onclick: () => this.closeList() }, h('i')),
      h('div', { class: 'spl-head' },
        h('div', { class: 'spl-txt' }, h('span', { class: 'spl-k' }, this.spListSw, 'Playlist'), this.spListName, this.spListMeta),
        h('button', { class: 'spl-x', 'aria-label': 'Close', html: ICON.close, onclick: () => this.closeList() })),
      h('div', { class: 'spl-slot' }));
    this.spList = h('div', { class: 'sp-list', role: 'dialog', 'aria-label': 'Songs in this playlist' }, this.spSheet);
    this.spList.addEventListener('click', (e) => { if (e.target === this.spList) this.closeList(); });
    this.ui.append(this.spList);
    // v46: arrow hint above the music player: swipe up (phone) / scroll (PC) for the songs
    const chev = '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>';
    this.swipeHint = h('div', { class: 'swipe-hint', 'aria-hidden': 'true' },
      h('span', { class: 'sw-ch', html: chev }), h('span', { class: 'sw-ch b', html: chev }),
      h('span', { class: 'sw-t' }, this.coarse ? 'Swipe up for songs' : 'Scroll for songs'));
    this.ui.append(this.swipeHint);
    // v49: keep the song sheet lined up when the window is resized or the phone turned
    window.addEventListener('resize', () => { if (this.listOpen) { this.listOpen = false; this.openList(); } });
    this.wireSwipe();
    this.npEl = h('div', { class: 'np-card', role: 'status', 'aria-live': 'polite' });
    document.body.append(this.npEl);
    this.renderTitle();
    this.renderDock();
  }

  /** Points the always-on Spotify player at the current world's playlist and shows / hides it. */
  syncEmbed(entering = false) {
    if (!this.embed) return;
    // v43: while travelling to a world whose music already started (phones switch the music inside the
    // tap), the music belongs to the destination, so never switch back to the world being left.
    const wid = this.musicWorld ?? this.world.id;
    const inWorld = wid !== 'universe';
    const pl = inWorld ? getPlaylistUrl(wid) : null;
    const id = pl?.url ? parsePlaylistId(pl.url) : null;
    const tracks = inWorld ? shuffleLists[wid] : undefined;
    const key = tracks?.length ? `tracks:${wid}` : `spotify:playlist:${id}`;
    const load = (play: boolean) => (tracks?.length ? this.embed.showTracks(key, tracks, play) : this.embed.show(id, play));
    if (id || tracks?.length) {
      const switching = this.embed.current !== null && this.embed.current !== key;
      // Browsers only allow sound after the visitor has clicked or tapped the page at least once.
      const activated = (navigator as Navigator & { userActivation?: { hasBeenActive: boolean } }).userActivation?.hasBeenActive ?? this.interacted;
      const autoplay = (entering || !this.firstOpenTried) && this.spAutoplay && (activated || this.embed.listening || !this.firstOpenTried);
      this.firstOpenTried = true;
      if (switching && (this.embed.playing || this.embed.listening)) {
        // DJ-style handover: riser up, switch on the peak, echo tail over the new playlist.
        const ms = this.transitionFx(1300);
        setTimeout(() => { if ((this.musicWorld ?? this.world.id) === wid) load(true); }, ms);
      } else load(autoplay);
    }
    const visible = !this.spHidden && ((inWorld && !!pl?.url) || this.embed.playing);
    this.embed.setVisible(visible);
  }

  private spList!: HTMLElement;
  private spListName!: HTMLElement;
  private spListMeta!: HTMLElement;
  private spListSw!: HTMLElement;
  private spSheet!: HTMLElement;
  private listOpen = false;
  private hintsShown = false;
  private freqHint!: HTMLElement;
  private freqTimer = 0;
  private freqShown = 0;
  /** v47: points visitors to the "Your frequency" quiz: on the first two worlds of a visit, until they open it. */
  private showFreqHint() {
    if (this.freqShown >= 2 || this.panel || document.body.classList.contains('quiz-open') || this.world.id === 'universe') return;
    this.freqShown++;
    this.freqHint.classList.add('on');
    document.body.classList.add('fh-on');
    window.clearTimeout(this.freqTimer);
    this.freqTimer = window.setTimeout(() => { this.freqHint.classList.remove('on'); document.body.classList.remove('fh-on'); }, 7000);
  }
  private swipeHint!: HTMLElement;
  private hintTimer = 0;
  private listSeen = false;
  /** Shows the arrow hint for a few seconds on arriving in a world, until the song list has been opened once. */
  private showSwipeHint() {
    if (this.listSeen || this.listOpen || this.panel || this.world.id === 'universe') return;
    this.swipeHint.classList.add('on');
    window.clearTimeout(this.hintTimer);
    this.hintTimer = window.setTimeout(() => this.swipeHint.classList.remove('on'), 7000);
  }
  /**
   * A quick upward flick opens the song list. Slow drags still look around the world: only a fast,
   * mostly vertical swipe that starts in the lower part of the screen counts.
   */
  private wireSwipe() {
    let sx = 0, sy = 0, t0 = 0, ok = false;
    const SKIP = 'button, a, input, iframe, .drawer, .quiz, .sp-list, .sp-start, .top, .np-card';
    window.addEventListener('touchstart', (e) => {
      ok = false;
      if (e.touches.length !== 1 || this.listOpen || this.panel || this.world.id === 'universe') return;
      if (document.body.classList.contains('quiz-open') || document.body.classList.contains('sp-starting')) return;
      if ((e.target as HTMLElement | null)?.closest?.(SKIP)) return;
      const t = e.touches[0];
      sx = t.clientX; sy = t.clientY; t0 = performance.now();
      ok = sy > window.innerHeight * 0.35;
    }, { passive: true, capture: true });
    window.addEventListener('touchend', (e) => {
      if (!ok) return;
      ok = false;
      const t = e.changedTouches[0];
      const dx = t.clientX - sx, dy = t.clientY - sy, dt = performance.now() - t0;
      if (dy < -70 && Math.abs(dx) < -dy * 0.6 && dt < 450) this.openList();
    }, { passive: true, capture: true });
    // PC: a quick upward mouse flick does the same (slow drags still look around)
    let mx = 0, my = 0, mt = 0, mok = false;
    window.addEventListener('pointerdown', (e) => {
      mok = false;
      if (e.pointerType !== 'mouse' || e.button !== 0 || this.listOpen || this.panel || this.world.id === 'universe') return;
      if (document.body.classList.contains('quiz-open') || (e.target as HTMLElement | null)?.closest?.(SKIP)) return;
      mx = e.clientX; my = e.clientY; mt = performance.now(); mok = true;
    }, { capture: true });
    window.addEventListener('pointerup', (e) => {
      if (!mok || e.pointerType !== 'mouse') return;
      mok = false;
      const dx = e.clientX - mx, dy = e.clientY - my, dt = performance.now() - mt;
      if (dy < -90 && Math.abs(dx) < -dy * 0.6 && dt < 400) this.openList();
    }, { capture: true });
    // PC: scrolling (mouse wheel down / two-finger swipe up on a trackpad) opens it, scrolling back closes it
    let acc = 0, accT = 0;
    window.addEventListener('wheel', (e) => {
      if (this.world.id === 'universe' || this.panel || document.body.classList.contains('quiz-open')) return;
      const now = performance.now();
      if (now - accT > 350) acc = 0;
      accT = now;
      acc += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      if (!this.listOpen && acc > 80) { acc = 0; this.openList(); }
      else if (this.listOpen && acc < -80 && !(e.target as HTMLElement | null)?.closest?.('.sp-mini')) { acc = 0; this.closeList(); }
    }, { passive: true });
    // swipe down on the sheet's top part closes it
    let ly = 0;
    this.spSheet.addEventListener('touchstart', (e) => { ly = e.touches[0].clientY; }, { passive: true });
    this.spSheet.addEventListener('touchend', (e) => { if (e.changedTouches[0].clientY - ly > 60) this.closeList(); }, { passive: true });
  }
  private openList() {
    if (this.listOpen || this.world.id === 'universe' || !this.embed.hasFrame) {
      if (!this.embed.hasFrame && this.world.id !== 'universe') this.toast('Spotify player is loading…');
      return;
    }
    this.listOpen = true;
    const w = this.world;
    this.spListName.textContent = w.name;
    this.spListMeta.textContent = genreLine(w.genres);
    this.spListSw.replaceChildren(...w.palette.map((c) => h('i', { style: `background:${c}` })));
    this.spSheet.style.setProperty('--c1', w.palette[0]);
    this.spSheet.style.setProperty('--c2', w.palette[2] ?? w.palette[1] ?? w.palette[0]);
    // sheet size, and where Spotify's player sits inside it
    const sheetH = Math.round(Math.min(window.innerHeight * 0.86, 760));
    const headH = 112, footH = 16;
    const frameH = Math.max(352, sheetH - headH - footH);
    document.body.style.setProperty('--spl-h', `${sheetH}px`);
    document.body.style.setProperty('--spl-frame-top', `${window.innerHeight - sheetH + headH}px`);
    document.body.classList.add('sp-listing');
    this.embed.setHeight(frameH);
    this.listSeen = true;
    window.clearTimeout(this.hintTimer);
    this.swipeHint.classList.remove('on');

  }
  private closeList() {
    if (!this.listOpen) return;
    this.listOpen = false;
    document.body.classList.remove('sp-listing');
    this.embed.setHeight(window.innerWidth < 720 ? 80 : 152);
  }
  private spStart!: HTMLElement;
  private startDone = false;
  private startShown = false;
  private beginStart() {
    if (this.startDone || this.startShown) return;
    this.startShown = true;
    document.body.classList.add('sp-starting');
    // v57: PC shows the same compact player card as phones in the middle
    if (window.innerWidth > 720) this.embed.setHeight(80);
  }
  private endStart(dismissed = false) {
    if (dismissed || this.startShown) this.startDone = true;
    const was = document.body.classList.contains('sp-starting');
    this.startShown = false;
    document.body.classList.remove('sp-starting');
    if (was && window.innerWidth > 720 && !this.listOpen) this.embed.setHeight(152);
  }
  /** Phones: shortly after the site opens, if the music still hasn't started, show the start card. */
  private watchStart() {
    const t0 = performance.now();
    const iv = window.setInterval(() => {
      if (this.startDone || this.embed.playing || this.embed.listening) { if (this.startShown || this.embed.playing) this.endStart(); window.clearInterval(iv); return; }
      if (performance.now() - t0 > 60000) { window.clearInterval(iv); return; } // v57: PC too
      // v44: give the browser a fair chance to start the music by itself first: only show the hint
      // when the player has been ready for a while and isn't busy loading a song.
      const now = performance.now();
      const ok = this.world.id !== 'universe' && this.embed.isReady && !document.body.classList.contains('quiz-open')
        && now - t0 > 5000 && now - this.embed.readyAt > 4500 && now - this.embed.bufferedAt > 2500;
      if (ok) this.beginStart();
    }, 400);
  }

  private interacted = false;
  private firstOpenTried = false;
  private firstTried = false;
  private arrowL!: HTMLElement;
  private arrowR!: HTMLElement;
  private cardEl!: HTMLElement;
  private cardTimer = 0;
  private welcomeEl: HTMLElement | null = null;
  private firstPick = WORLDS[Math.floor(Math.random() * WORLDS.length)];

  private buildWelcome() {
    this.firstPick.load(); // warm up the first world while the visitor reads
    const go = () => {
      this.welcomeEl?.classList.add('out');
      setTimeout(() => { this.welcomeEl?.remove(); this.welcomeEl = null; }, 900);
      if (this.world.id === 'universe') this.goWorld(this.firstPick.id);
      else if (!this.embed.playing) this.spotifyToggle();
    };
    const map = () => {
      this.welcomeEl?.classList.add('out');
      setTimeout(() => { this.welcomeEl?.remove(); this.welcomeEl = null; }, 900);
      if (this.world.id !== 'universe') this.goWorld('universe');
    };
    this.welcomeEl = h('div', { class: 'welcome', role: 'dialog', 'aria-label': 'Welcome' },
      h('div', { class: 'wl-inner' },
        h('div', { class: 'wl-kicker' }, 'Welcome to'),
        h('h1', {}, 'Sonic Dimensions'),
        h('p', { class: 'wl-tag' }, 'Different frequencies. Different realities.'),
        h('p', { class: 'wl-text' }, `${WORLDS.length} worlds, each with its own music. Press start to step into one, then travel to the next whenever you like.`),
        h('button', { class: 'wl-start', onclick: go }, h('span', { class: 'wb-ico', html: ICON.play }), 'Start'),
        h('div', { class: 'wl-how' },
          h('span', { class: 'wl-keys', html: ICON.chevL + ICON.chevR }),
          'Scroll or swipe left and right to change worlds'),
        h('button', { class: 'wl-map', onclick: map }, 'Or explore the universe map')));
    document.body.append(this.welcomeEl);
  }

  /** Previous / next world in the list order (wraps around). */
  stepWorld(dir: number) {
    if (this.welcomeEl) return;
    const n = WORLDS.length;
    const cur = WORLDS.findIndex((w) => w.id === this.world.id);
    const next = cur < 0 ? (dir > 0 ? 0 : n - 1) : (cur + dir + n) % n;
    (dir > 0 ? this.arrowR : this.arrowL).classList.add('tap');
    setTimeout(() => (dir > 0 ? this.arrowR : this.arrowL).classList.remove('tap'), 300);
    this.goWorld(WORLDS[next].id);
  }

  private showNameCard() {
    const w = this.world;
    clearTimeout(this.cardTimer);
    if (w.id === 'universe') return this.cardEl.classList.remove('show');
    this.cardEl.replaceChildren(
      h('div', { class: 'nc-idx' }, `${String(w.index).padStart(2, '0')} / ${WORLDS.length}`),
      h('div', { class: 'nc-name' }, w.name),
      h('div', { class: 'nc-genre' }, genreLine(w.genres)),
      h('div', { class: 'palette' }, ...w.palette.map((c) => h('span', { style: `background:${c}` }))));
    this.cardEl.classList.remove('show');
    void this.cardEl.offsetWidth;
    this.cardEl.classList.add('show');
    this.cardTimer = window.setTimeout(() => this.cardEl.classList.remove('show'), 3600);
  }
  private npEl!: HTMLElement;
  private npShownFor: string | null = null;
  private npTimer = 0;
  /** What's playing on Spotify right now (shown in the bottom bar too). */
  nowTrack: TrackInfo | null = null;
  spNowCard = true;

  /** Shows the "now playing" card with the song (and artist, when Spotify provides it). */
  private announceTrack(uri: string) {
    this.npShownFor = uri;
    trackInfo(uri).then((info) => {
      if (this.embed.track !== uri) return; // a newer song already started
      this.nowTrack = info;
      this.renderDock();
      if (!info || !this.spNowCard) return;
      const c = this.npEl;
      c.replaceChildren(
        info.image ? h('img', { src: info.image, alt: '' }) : '',
        h('div', { class: 'np-txt' },
          h('div', { class: 'np-lbl' }, h('i'), 'Now playing'),
          h('div', { class: 'np-title' }, info.title),
          info.artist ? h('div', { class: 'np-artist' }, info.artist) : ''));
      c.classList.remove('show');
      void c.offsetWidth; // restart the animation
      c.classList.add('show');
      clearTimeout(this.npTimer);
      this.npTimer = window.setTimeout(() => c.classList.remove('show'), 6500);
    });
  }

  /** Starts the audio sweep (if enabled) and the visual build-up; returns ms until the cut. */
  private transitionFx(riseMs: number) {
    // Phones: no sweep sound (v45: as the site owner prefers)
    const ms = (this.coarse ? 0 : this.sweep.play(riseMs / 1000, 2.6)) || riseMs;
    this.fxRise = ms;
    this.fxPeak = performance.now() + ms;
    return ms;
  }

  /** Visual build-up before each song change and a drop pulse after it (Spotify Mode). */
  private spotifyFrame(t: number): AudioFrame {
    const f = this.ambient.frame(t);
    if (!this.embed?.playing) return f;
    const now = performance.now();
    const toPeak = this.fxPeak - now;
    let build = 0;
    let drop = 0;
    if (toPeak > 0 && toPeak < this.fxRise) build = 1 - toPeak / this.fxRise;
    else if (toPeak <= 0 && toPeak > -2600) drop = 1 + toPeak / 2600;
    const rem = this.embed.remaining();
    if (rem < 8) build = Math.max(build, (8 - rem) / 8);
    const el = this.embed.elapsed();
    if (el < 2.6) drop = Math.max(drop, 1 - el / 2.6);
    f.build = Math.max(f.build, build * 0.95);
    f.drop = drop * 0.85;
    f.loudness = f.loudness + 0.25 * build;
    return f;
  }


  private spotifySkip() {
    // phones only allow the next song to start inside the tap itself
    // v54: no DJ sweep between songs of the same playlist (only when changing worlds)
    this.embed.nextTrack();
  }

  private spotifyToggle() {
    if (this.world.id === 'universe' && !this.embed.playing) return this.toast('Enter a world to play its playlist');
    if (this.spHidden) { this.spHidden = false; localStorage.setItem('sd.spotify.mini', 'shown'); this.syncEmbed(); }
    if (!this.embed.toggle()) this.toast('Spotify player is loading. Press play in the player.');
  }

  private iconBtn(icon: keyof typeof ICON, label: string, onClick: () => void, id?: string) {
    return h('button', { class: 'icon', title: label, 'aria-label': label, html: ICON[icon], onclick: onClick, id });
  }

  get world() {
    return this.engine.worldConfig;
  }

  /** v52: shares a link that opens straight into the current world (share sheet on phones, copy on PC). */
  private async shareWorld() {
    const w = this.world;
    if (w.id === 'universe') return;
    // v53: each world has its own small page (w/<world>/) with that world's link picture; it opens the world
    const url = new URL(`w/${w.id}/`, location.href.split('#')[0]).href;
    const data = { title: `${w.name} · Sonic Dimensions`, text: `${w.name}: ${genreLine(w.genres)}. Step into this world on Sonic Dimensions.`, url };
    if (navigator.share && this.coarse) {
      try { await navigator.share(data); } catch { /* closed the share sheet */ }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      this.toast(`Link to ${w.name} copied`);
    } catch {
      window.prompt('Copy this link', url);
    }
  }

  renderTitle() {
    const w = this.world;
    const t = this.titleEl;
    t.classList.add('swap');
    setTimeout(() => {
      t.replaceChildren();
      if (w.id === 'universe') {
        t.style.display = 'none';
      } else {
        t.style.display = '';
        t.append(
          h('div', { class: 'idx' }, `${String(w.index).padStart(2, '0')} / ${WORLDS.length}`,
            // v52: share this world
            h('button', { class: 'share-btn', title: `Share ${w.name}`, 'aria-label': `Share ${w.name}`, html: SHARE_ICON, onclick: () => this.shareWorld() })),
          h('h1', {}, w.name),
          h('div', { class: 'genre' }, genreLine(w.genres)),
          h('div', { class: 'scene' }, h('i'), w.scenes[this.engine.rig.current]?.name || ''),
          h('div', { class: 'palette' }, ...w.palette.map((c) => h('span', { style: `background:${c}` }))),
        );
      }
      t.classList.remove('swap');
    }, 380);
    this.hintEl.classList.toggle('fade', w.id !== 'universe');
    this.hintEl.style.display = w.id === 'universe' ? '' : 'none';
  }

  // ───────────────────────── dock / player ─────────────────────────
  /** v14: no music bar; the Spotify player is the only music control. */
  renderDock() {
    if (!this.pcPlay) return;
    const playing = !!this.embed?.playing;
    this.pcPlay.innerHTML = playing ? ICON.pause : ICON.play;
    this.playerCard.classList.toggle('playing', playing);
    const skip = this.embed.canSkip;
    this.pcPrev.toggleAttribute('disabled', !skip);
    this.pcNext.toggleAttribute('disabled', !skip);
    const img = this.nowTrack?.image;
    this.pcArt.style.backgroundImage = img ? `url("${img}")` : '';
    const t = this.embed.track?.split(':').pop();
    const pid = parsePlaylistId(getPlaylistUrl(this.world.id).url);
    // v38: the Spotify logo opens this world's playlist (as on PC), not the current song
    this.pcLink.setAttribute('href', pid ? `https://open.spotify.com/playlist/${pid}` : t ? `https://open.spotify.com/track/${t}` : 'https://open.spotify.com');
  }
  private playerCard!: HTMLElement;
  private pcArt!: HTMLElement;
  private pcPlay!: HTMLElement;
  private pcPrev!: HTMLElement;
  private pcNext!: HTMLElement;
  private pcLink!: HTMLElement;

  private spotifyPrev() {
    this.embed.prevTrack();
  }

  // ───────────────────────── panels ─────────────────────────
  toggle(p: Panel) {
    this.panel = this.panel === p ? null : p;
    this.drawer.classList.toggle('open', !!this.panel);
    document.body.classList.toggle('menu-open', !!this.panel);
    this.drawer.setAttribute('aria-hidden', String(!this.panel));
    if (this.panel) this.renderPanel();
    // v49: hints never show through the Worlds menu
    if (this.panel) { this.swipeHint?.classList.remove('on'); this.freqHint?.classList.remove('on'); document.body.classList.remove('fh-on'); }
  }

  renderPanel() {
    const b = this.drawerBody;
    b.replaceChildren();
    const p = this.panel;
    if (p === 'worlds') {
      this.drawerTitle.textContent = 'Worlds';
      const ul = h('ul', { class: 'worlds' });
      for (const w of WORLDS) {
        const btn = h('button', { class: w.id === this.world.id ? 'on' : '', onclick: () => { this.goWorld(w.id); this.toggle(null); }, onmouseenter: () => w.load() },
          h('span', { class: 'n' }, String(w.index).padStart(2, '0')),
          h('span', {}, h('span', { class: 'nm' }, w.name), h('span', { class: 'g' }, w.genres.join(' / '))),
          h('span', { class: 'sw' }, ...w.palette.map((c) => h('span', { style: `background:${c}` }))));
        ul.append(h('li', {}, btn));
      }
      b.append(ul);
      if (this.world.id !== 'universe') {
        const sc0 = this.world.scenes[0];
        b.append(h('div', { class: 'sec' }, 'Now travelling'), h('p', { class: 'note' }, `${sc0?.name || this.world.name}: ${sc0?.desc || ''} ${this.world.camera.journey} The place keeps changing as you go: light, weather and landmarks drift along the way.`));
      }
      b.append(h('p', { class: 'copyright' }, '© 2026 Akira A. C. Fukutomi. All rights reserved.'));
    }
  }

  // ───────────────────────── navigation ─────────────────────────
  goWorld(id: string, scene = 0) {
    if (id === this.world.id && id !== 'universe') return;
    this.loadingEl.classList.add('show');
    // Phones only let the music start from inside a tap, so switch the playlist right now,
    // while this tap is still running, instead of after the travel animation.
    if (this.coarse && (this.embed.playing || this.embed.listening)) this.switchMusicNow(id);
    this.engine.goToWorld(id, scene);
  }

  private coarse = matchMedia('(pointer: coarse)').matches;
  private quiz!: Quiz;

  private musicWorld: string | null = null;
  private switchMusicNow(id: string) {
    this.musicWorld = id;
    const pl = getPlaylistUrl(id);
    const pid = pl?.url ? parsePlaylistId(pl.url) : null;
    const tracks = shuffleLists[id];
    if (tracks?.length) this.embed.showTracks(`tracks:${id}`, tracks, true);
    else if (pid) this.embed.show(pid, true);
  }

  toast(msg: string) {
    this.toastEl.textContent = msg;
    this.toastEl.classList.add('show');
    clearTimeout((this.toastEl as unknown as { _t: number })._t);
    (this.toastEl as unknown as { _t: number })._t = window.setTimeout(() => this.toastEl.classList.remove('show'), 2600);
  }

  setImmersive(on: boolean) {
    document.body.classList.toggle('immersive', on);
    if (on) {
      this.toggle(null);
      this.toast('Immersive mode · move the mouse to reveal controls · Esc to exit');
      this.ui.classList.add('reveal');
      this.poke();
    } else {
      this.ui.classList.remove('reveal');
      document.body.classList.remove('hide-cursor');
    }
  }

  private poke() {
    this.ui.classList.add('reveal');
    document.body.classList.remove('hide-cursor');
    clearTimeout(this.idleTimer);
    this.idleTimer = window.setTimeout(() => {
      if (document.body.classList.contains('immersive') && !this.panel) {
        this.ui.classList.remove('reveal');
        document.body.classList.add('hide-cursor');
      }
    }, 2500);
  }

  fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else document.documentElement.requestFullscreen?.().catch(() => this.toast('Fullscreen is not available here'));
  }

  openOutput() {
    const url = new URL(location.href);
    url.search = '?output=1';
    url.hash = '';
    const win = window.open(url.toString(), 'sd-output', 'popup,width=1280,height=720');
    if (!win) return this.toast('Allow pop-ups to open the visual-only output window');
    this.toast('Output window opened — drag it to your projector and press F there');
  }

  // ───────────────────────── wiring ─────────────────────────
  private wire() {
    const e = this.engine;
    e.onRequestWorld = (id) => this.goWorld(id);
    e.autoRotate = settings.autoRotate;
    e.audioSource = (t) => this.spotifyFrame(t);
    const unlock = () => { this.interacted = true; this.sweep.unlock(); };
    window.addEventListener('pointerdown', unlock, { capture: true });
    window.addEventListener('keydown', unlock, { capture: true });
    // v29: browsers block sound until the visitor clicks, taps or presses a key once. The music is
    // asked to play as the site opens (allowed on some browsers); otherwise it starts on the very first
    // click / tap / key anywhere on the page, inside that gesture so phones accept it.
    this.watchStart();
    const evs = ['pointerup', 'touchend', 'click', 'keydown'] as const;
    const first = (ev: Event) => {
      const tgt = ev.target as HTMLElement | null;
      if (tgt?.closest?.('.player-card, .sp-mini')) { done(); return; }   // they're using the player itself
      if (ev instanceof KeyboardEvent && (ev.key === ' ' || ev.key === 'Escape')) { done(); return; }
      if (this.world.id === 'universe' || this.embed.playing || this.embed.listening) { if (this.embed.playing) done(); return; }
      this.embed.play();
      this.firstTried = true;
      done();
    };
    const done = () => evs.forEach((n) => window.removeEventListener(n, first, true));
    evs.forEach((n) => window.addEventListener(n, first, { capture: true }));
    // Song-to-song: start the riser so its peak lands on the track change.
    window.setInterval(() => {
      const em = this.embed;
      if (!em?.playing || !em.track || this.sweptTrack === em.track) return;
      const rem = em.remaining();
      if (rem < 1.7 && rem > 0.3) {
        this.sweptTrack = em.track;
        // v54: no DJ sweep between songs of the same playlist. Shuffle mode: start the next song as this one ends.
        if (em.mode === 'tracks') setTimeout(() => { if (this.sweptTrack === em.track || em.track === null) em.nextTrack(); }, Math.max(0, rem * 1000 - 150));
      }
    }, 150);
    e.on((ev) => {
      if (ev.type === 'world-ready') {
        this.musicWorld = null;

        // v50: the hints show only once, on the first world after the site opens
        if (ev.id !== 'universe' && !this.hintsShown) { this.hintsShown = true; window.setTimeout(() => { this.showSwipeHint(); this.showFreqHint(); }, 1500); }
        this.loadingEl.classList.remove('show');
        this.journey.resetTimer();
        this.renderTitle();
        this.renderDock();
        document.body.classList.toggle('in-world', ev.id !== 'universe');
        if (this.panel) this.renderPanel();
        if (ev.id !== location.hash.slice(2) && !(ev.id === 'universe' && !location.hash)) history.replaceState(null, '', ev.id === 'universe' ? location.pathname + location.search : `#/${ev.id}`);
        this.broadcast({ type: 'world', id: ev.id, scene: e.scene });
        this.syncEmbed(true);
        const nextIdx = (WORLD_BY_ID[ev.id]?.index ?? 0) % WORLDS.length;
        setTimeout(() => WORLDS[nextIdx]?.load(), 4000); // preload the next world's module quietly
      }
      if (ev.type === 'scene') {
        this.renderTitle();
        this.broadcast({ type: 'world', id: ev.id, scene: ev.scene });
        if (this.panel === 'worlds') this.renderPanel();
      }
      if (ev.type === 'context-lost') this.toast('Graphics context lost — restoring…');
      if (ev.type === 'context-restored') this.toast('Graphics restored');
    });
    settings.subscribe(() => this.broadcast({ type: 'settings' }));

    window.addEventListener('sd:hover', (ev) => {
      const d = (ev as CustomEvent).detail as { id: string; x: number; y: number } | null;
      if (!d) return this.hoverEl.classList.remove('show');
      const w = WORLD_BY_ID[d.id];
      this.hoverEl.replaceChildren(h('div', { class: 'nm' }, w.name), h('div', { class: 'g' }, genreLine(w.genres)));
      this.hoverEl.style.left = `${d.x}px`;
      this.hoverEl.style.top = `${d.y}px`;
      this.hoverEl.classList.add('show');
    });


    window.addEventListener('mousemove', () => document.body.classList.contains('immersive') && this.poke());
    window.addEventListener('touchstart', () => document.body.classList.contains('immersive') && this.poke(), { passive: true });
    window.addEventListener('keydown', (ev) => this.onKey(ev));
    // v54: a sideways two-finger swipe on a PC trackpad made the browser go back to the previous page or
    // world (and its playlist). Sideways scrolling now does nothing on the site.
    window.addEventListener('wheel', (e) => {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && !(e.target as HTMLElement | null)?.closest?.('.drawer, .quiz')) e.preventDefault();
    }, { passive: false });
    window.addEventListener('hashchange', () => {
      const id = location.hash.replace(/^#\/?/, '');
      if (id && id !== 'universe' && WORLD_BY_ID[id] && id !== this.world.id) this.goWorld(id);
    });

    // output window channel
    if ('BroadcastChannel' in window) {
      this.channel = new BroadcastChannel(CHANNEL);
      this.channel.onmessage = (m) => {
        if (m.data?.type === 'hello') {
          this.outputOpen = true;
          this.broadcast({ type: 'world', id: this.world.id, scene: e.scene });
        }
        if (m.data?.type === 'bye') this.outputOpen = false;
      };
      e.onFrame = (a: AudioFrame) => { if (this.outputOpen && a.live) this.broadcast({ type: 'audio', frame: a }); };
    }
  }

  private broadcast(msg: unknown) {
    try {
      this.channel?.postMessage(msg);
    } catch {
      /* ignore */
    }
  }

  private onKey(ev: KeyboardEvent) {
    const tgt = ev.target as HTMLElement;
    if (tgt && (tgt.tagName === 'INPUT' || tgt.tagName === 'SELECT' || tgt.tagName === 'TEXTAREA')) return;
    if (this.quiz?.el.classList.contains('open')) { if (ev.key === 'Escape') this.quiz.close(); return; }
    const k = ev.key;
    const order = '1234567890-='.split('');
    const idx = order.indexOf(k) >= 0 ? order.indexOf(k) : ev.code.startsWith('Digit') || ev.code === 'Minus' || ev.code === 'Equal' ? ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'].indexOf(ev.code) : -1;
    if (idx >= 0) {
      if (ev.shiftKey) this.engine.setScene(idx);
      else this.goWorld(WORLDS[idx].id);
      return;
    }
    const cur = WORLDS.findIndex((w) => w.id === this.world.id);
    switch (k.toLowerCase()) {
      case ' ':
        ev.preventDefault();
        this.spotifyToggle();
        break;
      case 'arrowright': if (this.embed.canSkip) this.spotifySkip(); break;
      case 'arrowleft': if (this.embed.canSkip) this.spotifyPrev(); break;
      case ']': this.goWorld(WORLDS[(cur + 1) % WORLDS.length].id); break;
      case '[': this.goWorld(WORLDS[(cur - 1 + WORLDS.length) % WORLDS.length].id); break;
      case 'w': this.toggle('worlds'); break;
      case 'escape':
        if (this.listOpen) this.closeList();
        else if (this.panel) this.toggle(null);
        else if (document.body.classList.contains('immersive')) this.setImmersive(false);
        break;
    }
  }
}

/** Visual-only output window: no UI, mirrors the main window's world, scene and live audio. */
export function startOutput(engine: Engine) {
  document.body.classList.add('output');
  engine.visualOnly = true;
  const ch = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL) : null;
  let live: AudioFrame | null = null;
  let lastLive = 0;
  const ambient = new AmbientPulse();
  engine.audioSource = (t) => (live && performance.now() - lastLive < 500 ? live : ambient.frame(t));
  engine.autoRotate = settings.autoRotate;
  ch?.addEventListener('message', (m) => {
    const d = m.data;
    if (d?.type === 'world') {
      if (d.id !== engine.worldConfig.id) engine.goToWorld(d.id, d.scene);
      else engine.setScene(d.scene);
    }
    if (d?.type === 'audio') {
      live = d.frame;
      lastLive = performance.now();
    }
    if (d?.type === 'settings') {
      settings.reload();
      engine.autoRotate = settings.autoRotate;
    }
  });
  ch?.postMessage({ type: 'hello' });
  window.addEventListener('beforeunload', () => ch?.postMessage({ type: 'bye' }));
  window.addEventListener('keydown', (e) => {
    if (e.key === 'f' || e.key === 'F') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {});
  });
  window.addEventListener('dblclick', () => document.documentElement.requestFullscreen?.().catch(() => {}));
  let t = 0;
  window.addEventListener('mousemove', () => {
    document.body.style.cursor = '';
    clearTimeout(t);
    t = window.setTimeout(() => (document.body.style.cursor = 'none'), 1500);
  });
  void UNIVERSE_CONFIG;
}

/** v54: genre line shown on the site: every genre separated by " · " (the Worlds menu keeps " / "). */
function genreLine(genres: string[]) {
  return genres.flatMap((g) => g.split(/\s*\/\s*/)).join(' · ');
}
