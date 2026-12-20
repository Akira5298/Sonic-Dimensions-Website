# Sonic Dimensions

*Different frequencies. Different realities.*

Sonic Dimensions is an immersive electronic-music website. It has 20 real-time 3D worlds, and each one is paired with its own Spotify playlist and its own genre. You travel through each world while the music plays: a neon highway, a river of lava, a night flight over desert dunes, a rain-soaked train ride. Everything is drawn live in the browser with WebGL2 shaders. No video is used.

![The 20 worlds of Sonic Dimensions](docs/screenshots/worlds.jpg)

## Features

- **20 hand-built 3D worlds**, each matched to a genre (Synthwave, Drum & Bass, Phonk, Lo-fi, UK Garage, Future Bass and more). The camera keeps moving forward through scenes that change as you travel.
- **Spotify playlist per world** through the official Spotify embed. The music switches with the world, and a DJ-style sweep plays when you change worlds on desktop.
- **Song list sheet**: swipe up on phone, or scroll or flick on desktop, to see every song in the playlist and tap one to play it.
- **"Your frequency" quiz**: a short personality quiz that suggests the world that matches you, with a percentage match for each world.
- **Share any world**: each world has its own link with its own preview picture for messaging apps and social media. Phones use the native share sheet, and desktop copies the link.
- **Touch effects**: a shockwave ripples through the scene where you tap or click.
- **Works on phones and desktops**, with a separate layout for each, first-visit hints, and a friendly "Tap ▶ to start the music" card when the browser blocks autoplay.
- **Adaptive performance**: quality scales with the device. Older phones get lighter graphics, and quality drops automatically if the frame rate falls.
- **Installable** as a home-screen app, with its own icons and web manifest.

## Screenshots

| | |
| --- | --- |
| ![Nostalgia](docs/screenshots/nostalgia.jpg) | ![Velocity](docs/screenshots/velocity.jpg) |
| ![Eclipse](docs/screenshots/eclipse.jpg) | ![Mirage](docs/screenshots/mirage.jpg) |

## The worlds

| # | World | Genres | Description |
| --- | --- | --- | --- |
| 01 | Nostalgia | Synthwave · Vaporwave | An endless highway through a sunset that never ends. |
| 02 | Somewhere | Midwest Emo · Dreamcore | A place you remember but have never been. |
| 03 | Obsidian | Mid Tempo · Dark Electro | Slow, heavy, and lit in red. |
| 04 | Paradise | Tropical House · Deep House | Low over warm water, toward the sun. |
| 05 | Malfunction | Glitch Hop · Complextro | A digital universe rebuilding itself around you. |
| 06 | Ascension | Experimental Bass · Oriental | Through the gates, into the mist. |
| 07 | Velocity | Drumstep · Drum & Bass | Full speed down a river of fire. |
| 08 | Snowfall | Chillstep · Nostalgic Bass | A quiet winter night that remembers you. |
| 09 | Groove | Funky · Melodic Glitch Hop | Roll through a city that grooves. |
| 10 | Euphoria | Progressive House · NCS | Above everything, toward the light. |
| 11 | Havoc | Bass House · Bass Trap | Steel, smoke and light at full power. |
| 12 | Afterhours | UK Garage · Future Garage | The last train through a rain-soaked city. |
| 13 | Mirage | Arabic Trap · Moombahton | A night flight over dunes, lanterns and marble. |
| 14 | Eclipse | Cosmic Phonk · Phonk Wave | Where light bends and time slows. |
| 15 | Bedroom | Jazz Hop · Bedroom Jazz | Late night, warm lamp, soft rain. |
| 16 | Horizon | Post Rock · Atmospheric | Vast places, slow light. |
| 17 | Voltage | Future House · Electro House | Bright, clean, and very fast. |
| 18 | Annihilation | Old-School Dubstep · UKF | Down into the machine. |
| 19 | Solitude | Lo-fi Hip Hop · Chill Beats | A slow walk home through the rain. |
| 20 | Daydream | Future Bass · Experimental | Weightless through iridescent thought. |

## Tech stack

- **TypeScript** and **Vite** for a fast, fully static build.
- **three.js** and custom **GLSL shaders (WebGL2)**: raymarched and procedural scenes, post-processing (grading, bloom, shockwave) and an adaptive resolution system.
- **Spotify iFrame API** for playback, playlist switching and the song list.
- **Web Audio API** for the transition sweep.
- Each world is a separate lazily loaded code chunk, and its GPU resources are freed when you leave it.

## Run it locally

Requires Node.js 20 or newer and a browser with WebGL2 (current Chrome, Edge, Firefox or Safari).

```bash
npm install
npm run dev        # starts a local server at http://localhost:5173
npm run build      # type-checks, then builds the static site into dist/
npm run preview    # serves the built site locally
```

## Deploy

The build output in `dist/` is a plain static site with relative paths, so it can be hosted anywhere: Cloudflare Pages, Netlify, Vercel, GitHub Pages or any web server. For Cloudflare Pages or Netlify, set the build command to `npm run build` and the output folder to `dist`.

## Project structure

```
src/
  main.ts            entry point
  engine/            renderer, post-processing, performance scaling
  worlds/            one file per world (scene + shaders)
  config/            world list, genres, Spotify playlist IDs
  spotify/           Spotify embed control and track info
  ui/                interface, quiz, song list, touch effects, styles
public/
  og/                share pictures for each world
  w/                 share pages for each world
  icons/             app icons
scripts/
  make-world-pages.py  generates the per-world share pages from worlds.json
```

To change a world's playlist, edit its ID in `src/config/spotify.ts`.

## Credits

Music is streamed through the official Spotify embed. All tracks belong to their respective artists, and the site never downloads, records or alters Spotify audio.

## Copyright

© 2026 Akira A. C. Fukutomi. All rights reserved.

This code is shared for viewing as a portfolio project. It is not open source, and it may not be copied, modified or redistributed without permission.
