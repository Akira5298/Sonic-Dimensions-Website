# v53: writes public/w/<world>/index.html: one small page per world with that world's link picture
# (og/<world>.jpg). Link previews (iMessage, LINE, WhatsApp, X...) read these tags; visitors are sent
# straight on to the world itself (#/<world>). Run: python3 scripts/make-world-pages.py
import json, os, html
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
worlds = json.load(open(os.path.join(root, 'scripts', 'worlds.json')))
for w in worlds:
    d = os.path.join(root, 'public', 'w', w['id'])
    os.makedirs(d, exist_ok=True)
    name = html.escape(w['name']); genres = html.escape(' · '.join(p.strip() for g in w['genres'] for p in g.split('/'))); tag = html.escape(w['tagline'])
    title = f"{name} · Sonic Dimensions"
    desc = f"{genres}. {tag}"
    page = f'''<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>{title}</title>
<meta name="description" content="{desc}" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="Sonic Dimensions" />
<meta property="og:title" content="{title}" />
<meta property="og:description" content="{desc}" />
<meta property="og:image" content="../../og/{w['id']}.jpg" />
<meta property="og:image:width" content="1200" />
<meta property="og:image:height" content="630" />
<meta name="twitter:card" content="summary_large_image" />
<meta name="twitter:title" content="{title}" />
<meta name="twitter:description" content="{desc}" />
<meta name="twitter:image" content="../../og/{w['id']}.jpg" />
<link rel="icon" type="image/svg+xml" href="../../favicon.svg" />
<meta name="theme-color" content="#05060a" />
<meta http-equiv="refresh" content="0; url=../../#/{w['id']}" />
<script>location.replace('../../#/{w['id']}');</script>
<style>html,body{{margin:0;height:100%;background:#05060a;color:#fff;font-family:system-ui,sans-serif}}a{{color:#fff}}body{{display:grid;place-items:center}}</style>
</head>
<body><a href="../../#/{w['id']}">Enter {name}</a></body>
</html>
'''
    open(os.path.join(d, 'index.html'), 'w').write(page)
print('wrote', len(worlds), 'world pages')
