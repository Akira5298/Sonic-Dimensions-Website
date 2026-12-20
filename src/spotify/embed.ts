// One persistent Spotify embed player that follows the visitor between worlds.
// No login on this site: it plays the site owner's playlists through Spotify's
// official embed (iFrame API). Visitors signed in to Spotify in their browser hear
// full tracks; everyone else hears Spotify's 30-second previews.
// The audio is never captured or analysed. Spotify's embed gives a site no volume
// control, so true crossfades are impossible; see Sweep.ts for the transition layer.

interface PlaybackData { isPaused: boolean; isBuffering?: boolean; playingURI?: string; position?: number; duration?: number }
interface EmbedController {
  loadUri(uri: string): void;
  play(): void;
  pause(): void;
  resume(): void;
  togglePlay(): void;
  seek(seconds: number): void;
  addListener(ev: string, cb: (e: { data: PlaybackData }) => void): void;
}
interface IFrameAPI {
  createController(el: HTMLElement, o: { uri: string; width?: string | number; height?: string | number }, cb: (c: EmbedController) => void): void;
}
declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: IFrameAPI) => void;
  }
}

const API_URL = 'https://open.spotify.com/embed/iframe-api/v1';

export class SpotifyEmbed {
  readonly el: HTMLElement;
  private host: HTMLElement;
  private ctl: EmbedController | null = null;
  private ready = false;
  /** v44: when the player became ready, and when it last reported loading audio */
  readyAt = 0;
  bufferedAt = 0;
  private pendingPlay = false;
  private apiFailed = false;
  private uri: string | null = null;
  playing = false;
  /** Current track and its timing, from Spotify's playback updates. */
  track: string | null = null;
  position = 0; // ms
  duration = 0; // ms
  private stamp = 0;
  /** True while the visitor is listening, even during the short pause while a new playlist loads. */
  listening = false;
  private lastLoad = 0;
  private retry: number[] = [];
  onChange: () => void = () => {};
  onTrackChange: (uri: string) => void = () => {};
  onEnded: () => void = () => {};

  constructor(parent: HTMLElement) {
    this.el = document.createElement('div');
    this.el.className = 'sp-mini empty';
    this.host = document.createElement('div');
    this.el.append(this.host);
    parent.append(this.el);
  }

  /** Seconds left in the current track (estimated between Spotify's updates). */
  remaining() {
    if (!this.playing || !this.duration) return Infinity;
    return (this.duration - this.position) / 1000 - (performance.now() - this.stamp) / 1000;
  }
  /** Seconds since the current track started. */
  elapsed() {
    if (!this.duration) return Infinity;
    return this.position / 1000 + (this.playing ? (performance.now() - this.stamp) / 1000 : 0);
  }

  private loadApi(): Promise<IFrameAPI> {
    return new Promise((resolve, reject) => {
      window.onSpotifyIframeApiReady = (api) => resolve(api);
      const s = document.createElement('script');
      s.src = API_URL;
      s.async = true;
      s.onerror = () => reject(new Error('Spotify player failed to load'));
      document.head.append(s);
      setTimeout(() => reject(new Error('Spotify player timed out')), 12000);
    });
  }

  private creating: Promise<void> | null = null;
  private create(uri: string) {
    if (this.creating) return this.creating;
    this.creating = this.loadApi()
      .then(
        (api) =>
          new Promise<void>((resolve) => {
            api.createController(this.host, { uri, width: '100%', height: window.innerWidth < 720 ? 80 : 152 }, (c) => {
              this.ctl = c;
              c.addListener('ready', () => {
                this.ready = true; this.readyAt = this.readyAt || performance.now();
                this.onChange();
                if (this.pendingPlay) {
                  this.pendingPlay = false;
                  c.play();
                }
              });
              c.addListener('playback_update', (e) => this.update(e.data));
              // Some embed versions never send 'ready' to late listeners: fall back after a moment.
              setTimeout(() => {
                if (!this.ready) {
                  this.ready = true; this.readyAt = this.readyAt || performance.now();
                  if (this.pendingPlay) {
                    this.pendingPlay = false;
                    c.play();
                  }
                }
              }, 2500);
              resolve();
            });
          }),
      )
      .catch(() => {
        // Fallback: a plain embed iframe (no automatic switching or autoplay).
        this.apiFailed = true;
        this.setIframe(uri);
      });
    return this.creating;
  }

  private update(d: PlaybackData) {
    if (d.isBuffering) this.bufferedAt = performance.now();
    this.position = d.position ?? this.position;
    this.duration = d.duration ?? this.duration;
    this.stamp = performance.now();
    if (d.playingURI && d.playingURI !== this.track) {
      this.track = d.playingURI;
      if (this.mode === 'playlist') {
        this.pos++;
        this.seen[this.pos] = d.playingURI;
        if (this.skipQueue > 0) {
          // fast-forwarding back to an earlier song of the playlist: skip this one at once
          this.skipQueue--;
          this.skipToEnd();
          return;
        }
      }
      this.onTrackChange(d.playingURI);
    }
    const p = !d.isPaused;
    if (p) this.listening = true;
    // a pause long after the last load is the visitor's own pause
    else if (this.playing && performance.now() - this.lastLoad > 4000 && !(this.duration && this.position >= this.duration - 900)) this.listening = false;
    if (p) { this.retry.forEach(clearTimeout); this.retry = []; this.el.classList.remove('nudge'); }
    // Shuffle mode: a single song finished on its own, so go on to the next one.
    if (!p && this.playing && this.mode === 'tracks' && this.duration && this.position >= this.duration - 900) {
      this.playing = false;
      this.onChange();
      this.onEnded();
      return;
    }
    if (p !== this.playing) {
      this.playing = p;
      this.onChange();
    }
  }

  private setIframe(uri: string) {
    const [, kind, id] = uri.split(':');
    const f = document.createElement('iframe');
    f.src = `https://open.spotify.com/embed/${kind}/${id}?utm_source=generator&theme=0`;
    f.allow = 'autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture';
    f.title = 'Spotify playlist';
    f.width = '100%';
    f.height = window.innerWidth < 720 ? '80' : '152';
    f.style.border = '0';
    this.host.replaceChildren(f);
  }

  get current() {
    return this.uri;
  }

  /** 'tracks' when playing a shuffled song list, 'playlist' when playing a playlist in Spotify's order. */
  mode: 'playlist' | 'tracks' = 'playlist';
  private bag: string[] = [];
  private list: string[] = [];
  private listKey = '';

  /**
   * Shuffle mode: plays single songs from `ids` in a random order (no repeats until all have played).
   * The embed can't shuffle a playlist itself, so the site picks each song.
   */
  showTracks(key: string, ids: string[], play = false) {
    this.el.classList.remove('empty');
    const start = play || this.playing || this.listening;
    if (key === this.uri) {
      if (play && !this.playing && !this.listening && performance.now() - this.lastLoad > 8000) this.play();
      return;
    }
    this.uri = key;
    this.mode = 'tracks';
    this.list = ids;
    this.listKey = key;
    this.bag = [];
    this.history = [];
    this.loadTrack(this.draw(), start);
  }

  private draw() {
    if (!this.bag.length) {
      const last = this.track?.split(':').pop();
      this.bag = [...this.list];
      for (let i = this.bag.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
      }
      // don't play the same song twice in a row across reshuffles
      if (this.bag.length > 1 && this.bag[this.bag.length - 1] === last) this.bag.unshift(this.bag.pop()!);
    }
    return this.bag.pop()!;
  }

  private history: string[] = [];
  private loadTrack(id: string, start: boolean, remember = true) {
    if (remember) { this.history.push(id); if (this.history.length > 50) this.history.shift(); }
    const uri = `spotify:track:${id}`;
    this.track = null;
    this.duration = 0;
    if (this.apiFailed) return this.setIframe(uri);
    if (!this.ctl) {
      if (start) this.pendingPlay = true;
      this.create(uri);
      return;
    }
    this.loadAndPlay(uri, start);
  }

  /** Shuffle mode: next random song. */
  /** Previous song: back through the songs played in this world (or restart the first one). */
  prevTrack() {
    if (this.mode === 'playlist') return this.playlistPrev();
    if (this.mode !== 'tracks' || !this.list.length || this.uri !== this.listKey) return false;
    const cur = this.track?.split(':').pop();
    if (this.history.length > 1 && this.elapsed() < 4) {
      this.history.pop();
      const back = this.history[this.history.length - 1];
      if (cur) this.bag.push(cur);
      this.loadTrack(back, true, false);
    } else if (cur) this.loadTrack(cur, true, false);
    return true;
  }

  get canSkip() {
    if (this.mode === 'playlist') return !!this.ctl && !this.apiFailed && !!this.uri;
    return this.mode === 'tracks' && this.list.length > 1;
  }

  // ── Playlist mode skipping (works on any host, no song list needed) ──
  // Spotify's player has no "next" command, but it moves on by itself when a song ends,
  // so "next" jumps to the last moment of the song. "Previous" reloads the playlist (which
  // always starts at its first song) and fast-forwards to the song before this one.
  private pos = -1;
  private seen: string[] = [];
  private skipQueue = 0;
  private skipToEnd() {
    if (!this.ctl) return;
    const d = this.duration / 1000;
    if (d > 2) this.ctl.seek(Math.max(0, d - 0.35));
    else window.setTimeout(() => { const d2 = this.duration / 1000; if (d2 > 2) this.ctl?.seek(d2 - 0.35); }, 600);
    if (!this.playing) this.ctl.play();
  }
  private playlistPrev() {
    if (!this.ctl || !this.uri) return false;
    if (this.elapsed() > 3 || this.pos <= 0) {
      this.ctl.seek(0);
      if (!this.playing) this.ctl.play();
      return true;
    }
    const target = this.pos - 1;
    this.pos = -1;
    this.track = null;
    this.skipQueue = target;
    this.loadAndPlay(this.uri, true);
    return true;
  }

  nextTrack() {
    if (this.mode === 'playlist') {
      if (!this.ctl || !this.uri) return false;
      this.skipToEnd();
      return true;
    }
    if (this.mode !== 'tracks' || !this.list.length || this.uri !== this.listKey) return false;
    this.loadTrack(this.draw(), true);
    return true;
  }

  /**
   * Loads a playlist. With play=true (or if music is already playing) it starts straight away.
   * Browsers only allow this after the visitor has clicked or tapped somewhere on the page.
   */
  async show(playlistId: string | null, play = false) {
    this.el.classList.toggle('empty', !playlistId);
    if (!playlistId) return;
    const uri = `spotify:playlist:${playlistId}`;
    const start = play || this.playing || this.listening;
    if (uri === this.uri) {
      if (play && !this.playing && !this.listening && performance.now() - this.lastLoad > 8000) this.play();
      return;
    }
    this.uri = uri;
    this.mode = 'playlist';
    this.track = null;
    this.pos = -1;
    this.seen = [];
    this.skipQueue = 0;
    if (this.apiFailed) return this.setIframe(uri);
    if (!this.ctl) {
      if (start) this.pendingPlay = true;
      return this.create(uri);
    }
    this.loadAndPlay(uri, start);
  }

  /**
   * Phones load a new playlist much more slowly than PCs, so a single play() 0.5 s later was often
   * dropped. Ask again on the player's 'ready' and a few more times until playback really starts.
   */
  private loadAndPlay(uri: string, start: boolean) {
    this.lastLoad = performance.now();
    this.retry.forEach(clearTimeout);
    this.retry = [];
    this.ctl!.loadUri(uri);
    if (!start) return;
    this.pendingPlay = true;
    // ask right away too: when this runs inside a tap, iPhones accept it; later requests may be refused
    this.ctl!.play();
    // v51: the retries must never restart a song that already began (Spotify's playing report can arrive
    // late on phones, and play() starts the song over, which sounded like stop-and-start). Skip a retry
    // while the player says it is loading, and use resume(), which leaves a playing song alone.
    const loadedAt = this.lastLoad;
    for (const ms of [700, 1800, 4000]) {
      this.retry.push(window.setTimeout(() => {
        if (this.playing || this.lastLoad !== loadedAt) return;
        if (this.bufferedAt > loadedAt && performance.now() - this.bufferedAt < 1500) return;
        this.ctl?.resume();
      }, ms));
    }
    // if the phone still refuses, make the player's play button easy to spot
    this.retry.push(window.setTimeout(() => { if (!this.playing) this.el.classList.add('nudge'); }, 6500));
  }

  /** v39: Spotify's player shows the playlist's song list when it is at least 352px tall. */
  setHeight(px: number) {
    const f = this.el.querySelector('iframe');
    if (f) { f.setAttribute('height', String(px)); f.style.height = `${px}px`; }
  }

  get hasFrame() { return !!this.el.querySelector('iframe'); }

  get isReady() { return !!this.ctl && this.ready; }

  play() {
    if (this.ctl && this.ready) this.ctl.play();
    else this.pendingPlay = true;
  }

  toggle() {
    if (!this.ctl) return false;
    if (!this.playing) this.ctl.play();
    else { this.listening = false; this.ctl.pause(); }
    return true;
  }

  pause() {
    this.pendingPlay = false;
    this.listening = false;
    this.retry.forEach(clearTimeout);
    this.retry = [];
    if (this.playing) this.ctl?.pause();
  }

  setVisible(v: boolean) {
    this.el.classList.toggle('hidden', !v);
  }
}
