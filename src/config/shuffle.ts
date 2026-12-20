// ─────────────────────────────────────────────────────────────────────────────
//  SHUFFLE LISTS — optional, per world.
//  Spotify's embed player can't shuffle a playlist, so for real shuffle the site
//  needs each world's song list. It reads them from `tracks.json` next to
//  index.html (public/tracks.json in the source, so it can be edited in the
//  built site without rebuilding):
//      { "velocity": ["https://open.spotify.com/track/…", "spotify:track:…", "…id…"], … }
//  Worlds without a list play their playlist in Spotify's order.
//  The site's Spotify panel has a helper that builds this file from copied links.
// ─────────────────────────────────────────────────────────────────────────────

export const shuffleLists: Record<string, string[]> = {};

/** Pulls track ids out of any text: open.spotify.com/track links, spotify:track URIs or bare ids. */
export function parseTrackIds(text: string): string[] {
  const out: string[] = [];
  const re = /(?:open\.spotify\.com\/(?:intl-[a-z-]+\/)?track\/|spotify:track:)([A-Za-z0-9]{22})/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) out.push(m[1]);
  if (!out.length) for (const w of text.split(/[\s,]+/)) if (/^[A-Za-z0-9]{22}$/.test(w)) out.push(w);
  return [...new Set(out)];
}

export async function loadShuffleLists() {
  try {
    const r = await fetch('./tracks.json', { cache: 'no-cache' });
    if (!r.ok) return;
    const j = (await r.json()) as Record<string, unknown>;
    for (const [world, v] of Object.entries(j)) {
      const ids = parseTrackIds(Array.isArray(v) ? v.join('\n') : String(v ?? ''));
      if (ids.length) shuffleLists[world] = ids;
    }
  } catch {
    /* no file or bad JSON: playlists play in order */
  }
}

/**
 * v19: on Cloudflare Pages the site's small worker (_worker.js) reads each playlist's songs from
 * Spotify's public embed page, so every world gets a song list (needed for previous / next).
 * On other hosts the request returns the HTML page instead of JSON and is simply ignored.
 */
export async function loadPlaylistLists(playlists: Record<string, string>) {
  await Promise.all(
    Object.entries(playlists).map(async ([world, id]) => {
      if (shuffleLists[world]?.length) return;
      try {
        const r = await fetch(`/api/playlist?id=${id}`);
        if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
        const j = (await r.json()) as { ids?: string[] };
        if (j.ids?.length) shuffleLists[world] = j.ids.filter((x) => /^[A-Za-z0-9]{22}$/.test(x));
      } catch {
        /* keep playlist mode */
      }
    }),
  );
}
