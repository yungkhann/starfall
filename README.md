# Rabbit Hole

Type a topic and fall through Wikipedia, six related articles at a time. Every article is a star in a
riso-printed galaxy; diving into one warps you there and lays out the next six. Your path becomes a
trail you can export as a poster.

![The landing](docs/screenshots/01-landing.png)

| Dive | Star card | Trail |
|---|---|---|
| ![Warp and title slam](docs/screenshots/03-warp-slam.png) | ![Star card](docs/screenshots/04-star-card.png) | ![A five-step trail](docs/screenshots/05-trail.png) |

| Print room | Exported poster | Phone |
|---|---|---|
| ![Poster dialog](docs/screenshots/06-poster.png) | ![Phone-size poster](docs/screenshots/07-poster-export.png) | ![Phone card sheet](docs/screenshots/08-phone-card.png) |

## Run it

Needs Node 22 or later.

```bash
npm install
npm run dev        # http://localhost:5173
```

```bash
npm test           # unit tests (Vitest): trail logic, Wikipedia parsing, layout and poster maths, PNG encoder
npm run lint       # oxlint
npm run build      # type check + production build into dist/
npm run preview    # serve dist/ locally
```

## How it works

- **Wikipedia only.** Suggestions come from `prefixsearch`, related stars from `morelike:` search,
  both through the public action API with `origin=*`. No API key, no backend, no accounts, no
  analytics, no cookies. The language is one setting (`LANG` in `src/config.ts`).
- **The map lives in your browser.** It autosaves to `localStorage` and comes back on reload.
- **Trail rules.** Only *Dive in* adds to the trail. Diving into an earlier star, or a branch off
  one, rewinds the trail to there; the old branch stays on the map, faint.
- **The galaxy** is plain three.js: instanced riso-grain spheres, an instanced streak field for the
  warp, a radial zoom blur, HTML labels you can tab to. It adapts its resolution to hold the frame
  rate and respects `prefers-reduced-motion`: the camera cuts instead of flying, the title fades in
  instead of slamming, and the grain holds still.
- **The poster** is drawn with Canvas 2D in strips and encoded by a small streaming PNG writer, so
  the A3 size (3508 × 4961 at 300 dpi) works on phones whose canvas limits are below that.

```
src/
  wiki/     Wikipedia client, parsing, random seeds
  model/    the hole (stars, trail, rewinds) and its storage
  app/      reducer: landing → starting → exploring → warping
  layout/   where stars sit in 3D
  scene/    three.js galaxy, shaders, labels, warp timeline
  poster/   poster layout, drawing, PNG encoder
  ui/       React components
  styles/   tokens and app styles
```

## Deploy (not done yet)

It is a static site. When you want it public on Cloudflare Pages:

```bash
npm run build
npx wrangler pages deploy dist --project-name rabbit-hole
```

## Credits

Article text and titles from [Wikipedia](https://en.wikipedia.org), under
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/); every card links its article and
the licence. Fonts: Fraunces and Space Mono (SIL Open Font License), self-hosted via Fontsource.
