// ─────────────────────────────────────────────────────────────────────────────
//  SPOTIFY PLAYLISTS — one per world (official embed / link only).
//  Only the playlist ID is stored. Edit an ID here to change a world's playlist,
//  or set it to null to show the placeholder.
//  Spotify playback is never analysed, recorded, mixed or synchronised: in Spotify
//  Mode the visual journeys run on their own independent timing.
// ─────────────────────────────────────────────────────────────────────────────
export const SPOTIFY_PLAYLIST_IDS: Record<string, string | null> = {
  nostalgia: '5DRNtveH4HKi3yCsiFQMnC',
  daydream: '19vkIj6OVt0MHwJlrqNXmN',
  malfunction: '4NZd2WxRCRKqh9IpV4tQRz',
  velocity: '6VugIl9qjIQgwNsJFRh9cE',
  paradise: '6Q0s00TC6bRzNGpO6t1N1R',
  solitude: '4VFhFGTp7MlVCDlDpqBF5k',
  eclipse: '38UMozQmyzeu1PcMw06x9h',
  ascension: '2mWDLcL9gfJjFm4pgp9jOn',
  annihilation: '1fk8mHOPbk7J3UIc8orEVG',
  somewhere: '3g0C6aeHg3HMo4XQyMOErp',
  afterhours: '1zblp05BFlTBw3tIpDzjcw',
  havoc: '6MNEkolhyAr67auxBGqyPN',
  euphoria: '00dc29PL7xziNEztgiZJuG',
  mirage: '2WVpdLQMW9AkgY0PvmsH5D',
  obsidian: '1mv0TDcXdQOrvZgPsqg67c',
  voltage: '3hV2f1zPcxzyPTmeIwtBbJ',
  snowfall: '490fpbb5tBbpIQEJIMXyUF',
  horizon: '27htdsjxiBT6EJsdlcM5X9',
  groove: '2M4doZidrjzgvjIx9ZdOBp',
  fractal: '6cTdRUmSCy8hbcEG4f3K10',
  bedroom: '1Ok1JA2rHxLzXn7AeU7xMN',
};

const toUrl = (id: string | null) => (id ? `https://open.spotify.com/playlist/${id}` : null);

export const SPOTIFY_PLAYLISTS: Record<string, string | null> = Object.fromEntries(
  Object.entries(SPOTIFY_PLAYLIST_IDS).map(([k, v]) => [k, toUrl(v)]),
);


const LOCAL_KEY = 'sd.spotify.overrides';

/** Extracts the playlist id from any open.spotify.com playlist URL or spotify:playlist: URI. */
export function parsePlaylistId(url: string | null | undefined): string | null {
  if (!url) return null;
  const s = url.trim();
  const m =
    s.match(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?(?:embed\/)?playlist\/([A-Za-z0-9]{10,40})/) ||
    s.match(/^spotify:playlist:([A-Za-z0-9]{10,40})$/);
  return m ? m[1] : null;
}

function readOverrides(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}');
  } catch {
    return {};
  }
}

export function getPlaylistUrl(worldId: string): { url: string | null; source: 'config' | 'local' | 'placeholder' } {
  const local = readOverrides()[worldId];
  // Playlist overrides from older versions are ignored: every visitor hears the site's own playlists.
  void local;
  const cfg = SPOTIFY_PLAYLISTS[worldId];
  if (cfg && parsePlaylistId(cfg)) return { url: cfg, source: 'config' };
  return { url: null, source: 'placeholder' };
}

export function setLocalPlaylistUrl(worldId: string, url: string | null) {
  const o = readOverrides();
  if (url) o[worldId] = url;
  else delete o[worldId];
  localStorage.setItem(LOCAL_KEY, JSON.stringify(o));
}

export function clearLocalPlaylists() {
  localStorage.removeItem(LOCAL_KEY);
}

export function embedUrl(playlistUrl: string): string | null {
  const id = parsePlaylistId(playlistUrl);
  return id ? `https://open.spotify.com/embed/playlist/${id}?utm_source=generator&theme=0` : null;
}

export function openUrl(playlistUrl: string): string | null {
  const id = parsePlaylistId(playlistUrl);
  return id ? `https://open.spotify.com/playlist/${id}` : null;
}
