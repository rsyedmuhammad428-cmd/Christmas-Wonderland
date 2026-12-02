# Christmas Wonderland

An immersive 3D Christmas world built with React, Three.js (React Three Fiber), GSAP and Lenis.

**Status: complete (Phases 1–6).**

What's in it:
- Gift opening, a tree you can decorate and spin, and a snow globe.
- Santa with four galloping reindeer, and an interactive village.
- Synthesized music and sound, and polished wishes.
- A scroll-scrubbed camera that moves between shots on a crane arc, with line-by-line heading reveals.
- A "3D stage + card" layout for phones and every portrait screen (tablets included).

Live: https://christmas-wonderland-nine.vercel.app. See `ARCHITECTURE.md`, measurements in `docs/perf/`, screenshots in `docs/screenshots/`.

URL options for testing: `?quality=low|medium|high` forces the startup tier (skips the GPU cap), `?adaptive=0` freezes adaptive quality, `?bloom=0` disables bloom, `?aa=0|1` forces canvas MSAA (low tier only), and `?debug` exposes the renderer and store for measurement scripts.

## Run

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ on http://localhost:4173
npm run typecheck  # tsc --noEmit
node src/lib/countdown.check.ts   # countdown reference checks (Node ≥ 22.6)
node src/theme/tokens.check.ts    # CSS fallbacks still match the theme tokens
```

## Without WebGL

Browsers without WebGL, and machines that only have software WebGL (no GPU), get a static page instead: a poster sky with CSS snow. All the text, the countdown, the wishes and every control still work there. Force the 3D on with `?quality=low` to test it anyway.

## Project layout

See `ARCHITECTURE.md` §13. Design tokens live in `src/styles/index.css` (`@theme`), state in `src/store/useWonderStore.ts`, and the persistent 3D canvas in `src/three/SceneCanvas.tsx`.

## Layout breakpoints

The layout switches by screen shape, not width alone (`wide:` and `narrow:` variants in `src/styles/index.css`; the same query is in `src/lib/layout.ts`):
- **Landscape screens at least 768 px wide** get the desktop layout: a reading column over the scene.
- **Everything else** (phones, and portrait tablets or monitors) gets the "3D stage + card" layout.

This matches the camera, which frames each shot by aspect ratio.

## Deploy

`vercel.json` builds with Vite into `dist/`. It also sets:
- immutable caching for hashed `/assets/*`
- a one-day cache with background revalidation for `/models/*`
- an SPA fallback to `index.html` (real files are served first)
- `nosniff` and a referrer policy

With the Vercel CLI logged in:

```bash
vercel deploy -y                # preview (behind Vercel login while Deployment Protection is on)
vercel deploy --prod -y         # production: https://christmas-wonderland-nine.vercel.app
```

There are no audio files: the music and effects are synthesized in the browser with Web Audio.

## Credits

See `public/CREDITS.md` (also served at `/CREDITS.md`). In short:
- The reindeer is Quaternius's "Stag" (CC0), via Poly Pizza.
- The fonts are Cormorant Garamond and DM Sans (SIL OFL), via Fontsource.
- The icons are Lucide (ISC).
- Everything else (Santa, the sleigh, the tree, the village, the snow, the music) is made in code.
