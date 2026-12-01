# Christmas Wonderland

An immersive 3D Christmas world built with React, Three.js (React Three Fiber), GSAP and Lenis.

**Status: Phase 5 (cinematic animation).** Gift opening, tap-to-decorate and spin the tree, snow globe, Santa with four galloping reindeer, an interactive village, synthesized music and sound, polished wishes, a dedicated phone layout ("3D stage + card"), and now a scroll-scrubbed camera that moves between shots on a crane arc, line-by-line heading reveals and a hero hand-off. Phase 6 (final QA) remains. Live: https://christmas-wonderland-nine.vercel.app. See `ARCHITECTURE.md`, measurements in `docs/perf/`, screenshots in `docs/screenshots/`.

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

## Project layout

See `ARCHITECTURE.md` §13. Design tokens live in `src/styles/index.css` (`@theme`), state in `src/store/useWonderStore.ts`, and the persistent 3D canvas in `src/three/SceneCanvas.tsx`.

## Deploy

`vercel.json` (Vite build, `dist/`, immutable caching for hashed assets) is in place. With the Vercel CLI logged in: `vercel deploy -y` (preview). Fuller config (security headers, CSP) is Phase 6.

## Credits

See `public/CREDITS.md`.
