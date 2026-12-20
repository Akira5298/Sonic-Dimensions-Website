// Song details for the "now playing" card, without any login.
// Uses Spotify's public oEmbed endpoint, which returns the song title and cover art.
// Spotify's oEmbed has no dedicated artist field: the artist is shown only when the
// returned title includes it. The embed player itself always shows the artist.

export interface TrackInfo {
  title: string;
  artist: string | null;
  image: string | null;
}

const cache = new Map<string, Promise<TrackInfo | null>>();

function parse(rawTitle: string): { title: string; artist: string | null } {
  const t = rawTitle.replace(/\s*\|\s*Spotify\s*$/i, '').trim();
  // "Song - song (and lyrics) by Artist" (Spotify page titles)
  let m = t.match(/^(.+?)\s+-\s+song(?:\s+and\s+lyrics)?\s+by\s+(.+)$/i);
  if (m) return { title: m[1], artist: m[2] };
  // "Song · Artist"
  m = t.match(/^(.+?)\s+·\s+(.+)$/);
  if (m) return { title: m[1], artist: m[2] };
  return { title: t, artist: null };
}

/** uri: spotify:track:ID (also accepts episode URIs). */
export function trackInfo(uri: string): Promise<TrackInfo | null> {
  const m = uri.match(/^spotify:(track|episode):([A-Za-z0-9]+)$/);
  if (!m) return Promise.resolve(null);
  if (cache.has(uri)) return cache.get(uri)!;
  const url = `https://open.spotify.com/${m[1]}/${m[2]}`;
  const p = fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(url)}`)
    .then((r) => (r.ok ? r.json() : null))
    .then((j: { title?: string; thumbnail_url?: string } | null) => {
      if (!j?.title) return null;
      const { title, artist } = parse(j.title);
      return { title, artist, image: j.thumbnail_url || null };
    })
    .catch(() => null);
  cache.set(uri, p);
  p.then((v) => { if (!v) cache.delete(uri); });
  return p;
}
