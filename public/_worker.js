// Cloudflare Pages advanced-mode worker (works with drag-and-drop uploads).
// /api/playlist?id=<playlist id> returns the playlist's track ids, read from Spotify's public
// embed page, so the site can offer previous / next song buttons. Everything else is the static site.
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === '/api/playlist') {
      const id = url.searchParams.get('id') || '';
      if (!/^[A-Za-z0-9]{22}$/.test(id)) return new Response('{"ids":[]}', { status: 400, headers: { 'content-type': 'application/json' } });
      const cache = caches.default;
      const key = new Request(url.toString());
      const hit = await cache.match(key);
      if (hit) return hit;
      let ids = [];
      try {
        const r = await fetch(`https://open.spotify.com/embed/playlist/${id}`, {
          headers: { 'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36', 'accept-language': 'en' },
        });
        const html = await r.text();
        const re = /spotify:track:([A-Za-z0-9]{22})/g;
        let m;
        while ((m = re.exec(html))) if (!ids.includes(m[1])) ids.push(m[1]);
      } catch (e) {
        ids = [];
      }
      const res = new Response(JSON.stringify({ ids }), {
        headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': ids.length ? 'public, max-age=3600' : 'no-store' },
      });
      if (ids.length) ctx.waitUntil(cache.put(key, res.clone()));
      return res;
    }
    return env.ASSETS.fetch(request);
  },
};
