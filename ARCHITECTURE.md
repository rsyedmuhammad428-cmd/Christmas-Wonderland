# Christmas Wonderland: Architecture

Status: written in Phase 1, before any real 3D content. Sections marked *(Phase n)* describe decisions that later phases implement.

## 1. Stack (pinned)

| Package | Version | Why |
|---|---|---|
| react / react-dom | 19.3.1 | R3F 9 requires React 19 (`>=19 <19.4`) |
| three / @types/three | 0.187.0 | R3F 9 needs `>=0.156`, drei 10 `>=0.159` |
| @react-three/fiber | 9.8.2 | React 19 line |
| @react-three/drei | 10.7.9 | peer `@react-three/fiber ^9` |
| @react-three/postprocessing | 3.2.2 | peer `@react-three/fiber >=9.7` *(Phase 3)* |
| gsap + @gsap/react | 3.15.1 / 2.1.2 | free; ScrollTrigger included |
| lenis | 1.3.29 | smooth scroll |
| motion | 14.14.0 | UI micro-interactions only (`motion/react`) |
| zustand | 5.1.0 | store |
| lucide-react | 1.83.0 | icons |
| tailwindcss + @tailwindcss/vite | 4.3.5 | tokens via `@theme` |
| vite / @vitejs/plugin-react | 8.4.0 / 6.3.0 | |
| typescript | 5.9.3 | deliberately **not** 7.x (the new native-port major); 5.9 is what the R3F/drei typings are tested against |

Peer ranges were checked with `npm view <pkg> peerDependencies` before install; `npm install` reported 0 vulnerabilities. `@react-three/rapier` is **not** installed: no planned interaction needs real physics (gift shakes, globe shake and snow are all scripted), so it would only add ~1 MB of WASM.

## 2. Canvas strategy

**One persistent, fixed, full-viewport `<Canvas>`** behind all DOM content (`src/three/SceneCanvas.tsx`, `z-0`), mounted once and never per section.

- Browsers cap live WebGL contexts (commonly 8–16) and every context duplicates GPU resources. One context avoids both problems and lets snow, sky and Santa continue across section boundaries.
- The canvas is **lazy-loaded** (`React.lazy`), mounted only after `requestIdleCallback`, and lives in its own chunk, so three/R3F never block the first paint.
- **Isolated objects** (snow globe, the close-up of the opened gift) will render inside the **same context** using drei `<View>` *(Phase 4)*: each `<View>` tracks a DOM rect and scissors its own camera/scene into the shared canvas. No second context is created.
- **Pointer events** *(Phase 2)*: the canvas keeps `pointer-events: none`, and R3F gets `eventSource={#root}` with `eventPrefix="client"`. Hover and raycasting work through the DOM layer while the DOM keeps every click, scroll and focus. Every 3D interaction also has an HTML control (see §10).
- **Reveal** *(Phase 2)*: the canvas mounts after `requestIdleCallback`. `ReadySignal` runs `gl.compileAsync()` and renders three frames, then sets `sceneReady`. The canvas fades in over 1.8 s while the camera dollies in from `INTRO_CAMERA`. A small `role="status"` pill ("Lighting the tree…") shows meanwhile; text is never blocked. Reduced motion: a 200 ms fade and no dolly.

## 3. Global snow *(Phase 3)*

- A single `InstancedMesh` (or `Points` with a custom shader) inside the persistent canvas. Flake state lives in typed arrays; motion runs in the vertex shader (wind, drift, rotation, depth layers) so there is **no per-flake React component** and no per-frame JS loop over flakes.
- Count comes from the quality tier (`src/quality/tiers.ts`: 1.5k / 4k / 8k). The visible amount = `instanceCount × userIntensity × section.snowDensity`, written to a uniform/`mesh.count`, never by remounting.
- A layer of near flakes lives in front of the camera frustum's near band so some pass in front of the camera.
- Phase 1 placeholder: `CssSnow` (pure CSS transforms, ≤90 nodes). It stays as the **no-WebGL fallback**.

## 4. Santa passing behind the tree

Santa, the sleigh, the reindeer and the hero/finale tree live in the **same scene graph** of the single canvas. "Behind" comes from depth testing: Santa's spline path runs at `z < tree.z` from the camera's point of view for that segment. No compositing tricks or second canvas are needed. The path is a `CatmullRomCurve3` sampled by a GSAP-driven `progress` value *(Phase 4)*.

## 5. Scroll choreography map

Source of truth: `src/lib/choreography.ts`. Phases 1–4 eased the camera toward the active section's shot. Since Phase 5 the camera is scrubbed by scroll between these shots (see §17); `activeSection` still drives snow density, lighting, music and which interactions are live.

| Section | Camera position | Target | Scene group | Snow density | Lighting | Music |
|---|---|---|---|---|---|---|
| home | 0, 1.6, 9 | 0, 1.8, 0 | hero | 0.7 | firelight | 0.6 |
| wonderland | 6, 4, 14 | 0, 1, −6 | village | 0.9 | moonlit | 0.7 |
| magic | −4, 3, 8 | 0, 3, −2 | magic | 0.4 | aurora | 0.6 |
| tree | 0, 2.4, 6 | 0, 2.2, 0 | tree | 0.35 | showcase | 0.5 |
| gifts | 0, 1, 4.5 | 0, 0.6, 0 | gifts | 0.3 | showcase | 0.5 |
| santa | 0, 6, 16 | 0, 8, −10 | sky | 0.6 | moonlit | 0.8 |
| countdown | 2, 2, 10 | 0, 2, 0 | hero | 0.5 | firelight | 0.4 |
| wishes | 0, 5, 12 | 0, 7, −4 | sky | 0.4 | aurora | 0.4 |
| finale | 0, 3, 18 | 0, 3, 0 | finale | 1.0 | celebration | 0.9 |

Scene groups are toggled with `visible` rather than unmounted (r3f skill: *perf-visibility-toggle*). Groups far from the current section can be lazily mounted the first time they are approached.

## 6. State model (Zustand): `src/store/useWonderStore.ts`

| Slice | Fields | Persisted |
|---|---|---|
| Settings | `snowEnabled`, `snowIntensity` (0–1), `musicOn`, `sfxOn`, `sky` (`night` \| `dusk`) | yes, `localStorage["christmas-wonderland:settings"]` |
| Runtime | `quality` (low/medium/high), `reducedMotion`, `activeSection`, `interactionLocks` | no |
| Tree | `lightsOn`, `sparkleMode`, `lighting`, `brushKind`, `brushColor`, `ornaments[]` (max 60) | no |
| Gifts | `Record<GiftId, 'closed' \| 'opening' \| 'open'>` | no |
| Requests | `santaFlightRequest`, `globeShakeRequest` (monotonic counters the 3D layer subscribes to) | no |

Rules:
- Components use **selectors** (`useWonderStore(s => s.x)`, or `useShallow` for groups), never the whole store.
- The 3D layer reads continuous values with `useWonderStore.getState()` inside `useFrame`, or with `subscribe` (the `subscribeWithSelector` middleware is installed). That means no React re-render per frame.
- `interactionLocks` is ref-counted. Gift openings and globe shakes hold a lock, and the random Santa fly-by (cooldown ≥ 90 s) only fires when `interactionLocks === 0 && !reducedMotion`.

## 7. Lenis + ScrollTrigger + R3F: one RAF

`src/lib/scroll.ts` and `TickerDriver` in `SceneCanvas.tsx`:

```
gsap.ticker ─┬─> lenis.raf(time*1000) ──> lenis.on('scroll', ScrollTrigger.update)
             └─> R3F advance(time)      (Canvas frameloop="never")
```

- One `requestAnimationFrame` loop (GSAP's) drives smooth scroll, ScrollTrigger and the WebGL render, so they never drift a frame apart.
- `gsap.ticker.lagSmoothing(0)` keeps Lenis and GSAP time in lockstep.
- A hidden tab pauses the loop automatically, because the ticker rides rAF.
- Wheel scrolling is native (`smoothWheel: false`, since 2026-11-30). Lenis-smoothed wheel moved the page from the same main-thread frame as the 3D scene, so on the HD 520 test PC every slow frame froze the page. Native wheel scrolling runs on the compositor. Lenis still animates navbar jumps and feeds ScrollTrigger; the camera rig's damping smooths stepped wheel input instead.
- Reduced motion: Lenis runs with `lerp: 1` (instant), and the camera cuts instead of sweeping.
- Anchor navigation goes through `scrollToSection()`, which honours `scroll-margin-top: var(--nav-h)`, moves focus to the section heading and updates the URL hash.

## 8. GSAP + R3F rule

GSAP animates **refs, uniforms and plain objects / store values**, never React state per frame (r3f skill: *perf-never-set-state-in-useframe*). Timelines are created inside `useGSAP` with a `scope` and are reverted automatically on unmount (gsap skill: *gsap-react*). Callbacks created later (click handlers that start a gift timeline) are wrapped in `contextSafe`.

## 9. Countdown

Target: **25 December 2026, 00:00 in the visitor's local time zone** (`new Date(2026, 11, 25)`). Christmas morning arrives when it arrives where you are, which matches how people think about it. Every tick recomputes from `Date.now()` (no accumulated intervals). Ticks align to the wall-clock second and resync on `visibilitychange`. After the target the section shows a greeting and never negative values. Digits are `aria-hidden` / `aria-live="off"`, with a static screen-reader label. Logic is in `src/lib/countdown.ts`, with reference checks in `src/lib/countdown.check.ts` (`node src/lib/countdown.check.ts`).

## 10. Accessibility contract

Every 3D interaction has an HTML control that writes the same store value:

| 3D interaction | HTML equivalent |
|---|---|
| Click cottage | "Knock on a door" button list → message panel |
| Shake snow globe | "Shake the snow globe" button |
| Place / colour / remove ornaments, lights, glow, sparkle, reset | Tree decorator panel (radiogroups + buttons) |
| Open gift | Gift buttons → dialog card (focus moves in, Escape closes, focus returns) |
| Santa fly-by | "Watch Santa Fly Again" button |

Base: skip link, `<header>/<nav>/<main>/<footer>` landmarks, one `h1`, sequential `h2/h3`, visible focus ring (`--focus-ring`, warm light on emerald), 44 px targets, `prefers-reduced-motion` mirrored into the store.

## 11. Day / Night and theme tokens

`sky: 'night' | 'dusk'` is a lighting/sky preset, not a time-of-day simulation. Night is the default.

**Single source of truth: `src/theme/tokens.ts`.**
- `PALETTE`: the seven brand colours.
- `SKY_PRESETS[sky]`: sky dome zenith/horizon, fog colour + density, hemisphere/moon/warm light, star opacity, snow tint, aurora colours (for Phase 3) and the CSS poster gradient.
- `LIGHTING_MODES[mode]`: per-section multipliers from the choreography map.
- `TREE_LIGHT_COLORS`, `ORNAMENT_COLORS`.

**CSS:** `applyCssTokens(sky)` writes the palette and `--sky-*` onto `:root` at boot and on every sky change. The hex values in `styles/index.css` `@theme` are build-time fallbacks only; `node src/theme/tokens.check.ts` fails if they drift from `PALETTE`.

**3D:** `Lighting`, `Sky`, `Ground` and `FairyLights` read the same object every frame and ease toward it, so a sky change cross-fades instead of snapping.

Dusk is currently applied to every shot, including the tree and gifts close-ups. The showcase lighting mode keeps ornament colours readable there.

## 12. Quality tiers: `src/quality/tiers.ts`

`initialTier()` guesses from pointer type, core count and `deviceMemory`. *(Phase 3)*: drei `<PerformanceMonitor>` steps the tier down or up at runtime. Each tier sets the DPR cap (`[1,1]`, `[1,1.25]`, `[1,1.75]`), the snow count, post-processing on/off (≤ 3 effects), shadows and the sparkle count.

## 12b. Phase 2 scene composition (all procedural, zero downloaded assets)

| Part | Technique | Draw calls |
|---|---|---|
| Sky | Gradient dome shader (fog colour below the horizon so the ground meets the sky without a seam) + moon haze; follows the camera | 1 |
| Stars | Two `Points` layers (1800 faint + 140 bright), shared canvas-drawn glow sprite | 2 |
| Moon | Billboard disc + additive halo sprite | 2 |
| Mountains | 14 roughened low-poly cones merged into one mesh, snow caps in vertex colours, unfogged | 1 |
| Ground | 240×240 displaced plane (clearing, drifts, rising hills), vertex-colour hollows, Lambert | 1 |
| Pines | One merged 4-tier pine geometry, `InstancedMesh` ×70/120/170 by tier, camera corridor and village clearing kept free | 1 |
| Tree | ~400 instanced flattened-cone boughs in whorls + instanced snow caps + core + trunk + gold garland tube | 5 |
| Ornaments | Instanced glass baubles with metal caps (hover-reactive), bells, small stars; decorator ornaments in 4 instanced meshes (cap 60) | 8 |
| Fairy lights | Instanced bulbs + one additive `Points` halo layer, per-bulb sine twinkle written to typed arrays | 2 |
| Topper | Bevelled extruded star, sway (not spin), halo sprite, point light | 2 |
| Gifts | 5 × (rounded body, hinged lid group, ribbon bands, bow) with refs in `giftHandles` for the Phase 4 GSAP timeline | ~45 |
| Reflections | drei `<Environment frames={1}>` built from four `Lightformer`s; no HDR download | — |
| Contact shadow | Baked radial-gradient texture under tree and gifts (no real-time shadows) | 1 |

**Real-time lights (4):** hemisphere, moon (directional), warm fill at the tree, topper point light.

Materials: `MeshLambertMaterial` for large matte surfaces (ground, boughs, snow, pines, mountains), and `MeshStandardMaterial` only where metal or reflectance shows (baubles, gold, gifts). This was chosen from measurements; see `docs/perf/README.md`.

Text over 3D: every section's heading column has a `.reading-scrim` (blurred solid fill), and dense lists sit on `.glass`. Contrast is **measured against the rendered scene** (283 text elements × 4 widths, all ≥ AA). The method is in the Phase 2 report.

## 13. File structure

```
src/
  animations/   motion tokens shared by GSAP (mirrors CSS tokens), useReveal (Phase 5 text reveals)
  assets/       (empty until Phase 2: textures, audio)
  components/
    layout/     Navbar, ControlsPanel, CssSnow
    ui/         Button, Section, GlassPanel, StagePlaceholder
  hooks/        useGlobalEffects (Lenis, reduced motion, active section, sky), useCountdown
  lib/          sections, choreography, cameraPath (Phase 5), countdown, wishes, scroll, webgl
  quality/      tier configs
  sections/     Hero, Wonderland (+ snow globe), Magic, TreeDecorator, Gifts, Santa, Countdown, Wishes, Finale (+ Footer)
  store/        useWonderStore
  styles/       index.css (Tailwind v4 @theme fallbacks, scrims, glass)
  theme/        tokens.ts (palette, sky, fog, light, aurora → CSS + 3D), tokens.check.ts
  three/
    SceneCanvas.tsx   persistent canvas, ticker driver, ready signal
    rig/              CameraRig (framed shots, scroll-scrubbed path + crane arc, parallax, intro dolly)
    env/              Sky (dome, stars, moon), Terrain (ground, pines, mountains), Lighting (+ Lightformer reflections)
    tree/             ChristmasTree, TreeBody, FairyLights, Ornaments, ornamentGeometry
    gifts/            GiftBoxes (+ giftHandles for Phase 4)
    lib/              procedural.ts (seeded RNG, glow/shadow textures, star shape, tree proportions)
public/CREDITS.md     canonical credits (served at /CREDITS.md); CREDITS.md at the root points to it
docs/screenshots/     phase1/, phase2/
docs/perf/            fps method, results, raw logs
```

Deviation from the brief's tree: `Finale.tsx` also exports the `Footer`, because it is three lines and belongs to the page's ending. The snow globe lives inside `#wonderland` (anchor `#snowglobe`).

## 14. WebGL fallback

`hasWebGL()` runs before mounting the canvas. If WebGL is missing, or the canvas throws (error boundary), the page keeps the CSS `poster-sky` background plus CSS snow. All text, the countdown, the wishes and every HTML control keep working. This was verified in Phase 1 with Chrome's `--disable-3d-apis`.


## 15. Phase 3: startup, adaptive quality, global magic

**Staged build** (`three/StagedScene.tsx`). The scene is built in this order:

| Stage | Contents |
|---|---|
| lighting | lights, fog, the post-processing composer (all change shader programs, so they come first) |
| reflections | the reflection cube |
| bloom | arms bloom |
| sky | dome, stars, moon |
| antialias | arms FXAA |
| terrain → pines → tree → ornaments → tree-lights → gifts | the world itself |
| ambient → snow → aurora → fireflies → cursor-trail | the global effects |

Each stage mounts in its own task and compiles its shaders with `gl.compileAsync` while hidden, with an offscreen target bound so the programs match the composer's. Below-the-fold sections mount one per task after first paint. A Web Worker warms the GPU channel and reports the renderer string. Measured results are in `docs/perf/README.md`.

**Materials.** There is no `scene.environment`, because it triggers a synchronous PMREM. Glossy materials are Phong with an explicit 64 px reflection cube (`lib/envCube.ts`, `lib/materials.ts`). Large matte surfaces are Lambert.

**Post-processing** (`effects/PostFx.tsx`), medium/high base tiers only. Effects: Bloom (mipmap blur, threshold 0.85), ACES tone mapping, and FXAA (medium only). There is no MSAA, and HalfFloat buffers are used. These are fixed per base tier, never toggled at runtime.

**Adaptive quality** (`AdaptiveQuality.tsx`, `quality/adaptive.ts`, `quality/gpuClass.ts`):
- `baseQuality` is fixed at startup: `initialTier()` capped by the GPU class.
- `quality` and `renderDpr` adapt on a hysteresis ladder.
- Runtime levers: DPR, snow count, sparkles, fireflies.

**Effects** (`three/effects/`). Each is one draw call, animated in the vertex shader, with no per-particle JS:

| Effect | How it works |
|---|---|
| GlobalSnow | world-fixed flakes wrapped into a 30×20×30 box around the camera; density = tier × user × section |
| Aurora | additive cylinder arc in the north; strength = sky preset × section lighting mode |
| Fireflies | |
| CursorTrail | ring buffer, partial uploads, fine pointers only |

All of these respect reduced motion.

**Shader uniforms.** R3F applies a `uniforms` prop as new wrapper objects. Assigning `.value` on the memoised object therefore never reaches the shader, so effects mutate `materialRef.current.uniforms` instead (a real bug found and fixed in Phase 3).

## 16. Phase 4: interactions, mobile, audio

**Gift opening** (`three/gifts/GiftBoxes.tsx`, `components/layout/GiftCard.tsx`). One GSAP timeline per gift animates refs only:

1. hover float
2. click (3D or HTML button → `requestGiftOpen`)
3. camera close-up (`cameraFocus`; page content fades aside)
4. three shakes
5. the ribbon loosens
6. the ribbon vanishes
7. the lid hinges open
8. golden glow (a sprite, not a light)
9. sparkle burst
10. rising motes (`effects/MagicBurst.tsx`, one shared draw call)
11. animated message card (global dialog)

The gift holds an interaction lock until the card closes. Reduced motion shortens it to lid, glow and card.

**Scene pointer rules** (`lib/scenePointer.ts`). The canvas never takes pointer events; R3F listens on `#root`. A 3D click only counts when it lands on empty page: not on controls, glass panels, phone cards or text (`blocksScene`). A spin gesture never also counts as a tap (`wasSceneDrag`).

**Phones** (< 768 px: "stage + card", `components/ui/Section.tsx`):
- Each section has a transparent stage window (`stage`, `stageHint`, `stageContent`; `touch-action: pan-y`) followed by one glass card. `MobileMore` folds secondary content.
- Portrait camera shots come from `choreography.ts` (`portrait`).
- `SceneGestures` turns a horizontal swipe into a tree spin (with direction lock and momentum). `TreeSpin` wraps the tree stages.
- Tap the tree to hang an ornament (`TreeBody`: hit point → tree-local → (h, angle)).
- On phones the wish stars live in the sky stage.

**Snow globe** (`three/village/SnowGlobe3D.tsx`, own section `#snowglobe`):
- Glass sphere with a Fresnel rim, a gold lathe base on a snowy stump, and a miniature village (tree, three lit cottages).
- Inner snow is GPU points with a calm fall that, when agitated, swirls.
- Shake: wobble → surge and swirl → sparkles → turn → camera zoom → settle.

**Santa** (`three/santa/`). The reindeer are 4 clones of the CC0 Quaternius Stag (`public/models/stag.glb`, 204 KB; Gallop clip only; see `public/CREDITS.md`), sharing Lambert materials. Santa and the sleigh are built in code.
- **Path:** `CatmullRomCurve3`: enters right → diagonal → behind the tree → over the village → into the mountains.
- **Motion:** gallop animation, bob, bank, waving arm, swinging bells, gold harness lines, a ring-buffer gold trail.
- **Triggers:** the button, the first visit to `#santa`, and random fly-bys (check every 20 s; ≥ 90 s cooldown; never during a lock, focus, open card, reduced motion or hidden tab).
- **Loading:** the GLB loads under Suspense in its stage; `compileLate()` compiles the skinned shaders with the stage's render target before the first draw.
- **Text equivalent:** a status line in the Santa section.

**Village** (`three/village/Village.tsx`):
- Five cottages matching the HTML list ids, with snowy gabled roofs, chimneys, wreaths, and lit windows (bloom-bright; one material per cottage).
- Chimney smoke: one Points system. Five lamp posts.
- Hover brightens the windows. Click knocks: `openCottage` in the store, the same state as the HTML buttons.

**Audio** (`audio/engine.ts`, `audio/useAudio.ts`). Web Audio synthesis, no files.
- **Music:** a music-box arrangement of *Silent Night* (Gruber, 1818) and *Jingle Bells* (Pierpont, 1857), public domain, with a bass pad and a synthetic reverb. The level follows the choreography `music` value.
- **Effects:** mapped from `lib/sceneEvents.ts`.
- **Autoplay:** none. The context is created inside a gesture; remembered "on" settings start on the first interaction.
- **Behaviour:** fades in and out, and suspends in a hidden tab. The navbar speaker toggles music and effects together.

**Wishes polish:**
- The tapped star flares (a CSS ring, none under reduced motion).
- The wish crossfades.
- Twinkle and bell sounds.
- The share and copy text includes the site link.

**Phase 4 render-loop check:** a hidden tab renders 0 frames (gsap ticker → rAF). The canvas is fixed full-viewport, so it is never offscreen.

## 17. Phase 5: cinematic animation

**Scroll-scrubbed camera** (`lib/cameraPath.ts`, `three/rig/CameraRig.tsx`).
- One ScrollTrigger per section boundary (9), `start: 'top 80%'`, `end: 'top 20%'` on the next section. The camera **holds** a section's shot while that section fills the viewport centre and **scrubs** to the next shot while the boundary crosses the middle 60% of the screen.
- `path = Σ smoothstep(progress_k)`: a continuous value in [0, 9]. `from = floor(path)`, `t = fract(path)`. The rig reads it every frame; nothing goes through React state or the store.
- Each shot is framed for the screen first (portrait shot, or lateral pan on wide screens), then the two framed shots are blended. Mid-move the camera rises and pulls back along a shallow **crane arc** (`sin(πt)`, scaled by the distance travelled), so a section change reads as one camera move instead of a slide.
- Damping on top (rate 3.2, about a 0.3 s catch-up, like `scrub: 0.3`) smooths native, stepped wheel input.
- **Navbar jumps:** `scrollToSection` sets a nav target. The camera flies straight to the destination shot instead of racing through every section in between, and path control resumes on arrival (2.2 s safety timeout if the jump is interrupted).
- Overrides keep their priority: feature close-ups (`cameraFocus`) > nav target > scroll path; the Santa follow adjusts the aim on top.
- **Reduced motion:** the shot cuts at the boundary's midpoint; no sweep, no arc, no parallax.
- The triggers are built once all sections are mounted, and refreshed (debounced 200 ms) when the page height changes (phone "More" disclosures, etc.).

**Text reveals** (`animations/useReveal.ts`, used by `Section` and the finale).
- Played once when a section's top reaches 82% of the viewport. The heading rises line by line out of a SplitText line mask, the gold rule draws in, and the intro and content blocks fade up in a stagger.
- The split is reverted when the animation ends, so the DOM and the heading's accessible name go back to the original. (SplitText is free and ships in the `gsap` package since 3.13; no new dependency.)
- The hidden state is **opacity only**, never `visibility`. Unrevealed content stays focusable and readable by screen readers. Keyboard focus entering a section completes its reveal at once.
- Reduced motion: nothing is hidden or animated.

**Hero hand-off:** as the visitor scrolls on, the hero copy drifts up and dissolves (scrubbed, reversible) while the camera starts its first move.

**First-appearance warm draw** (`warmDraw` in `three/StagedScene.tsx`). On ANGLE (Chrome on Windows) a program's first real draw still blocks after compiling. Measured: `getProgramInfoLog` took 177 ms in the Santa flight's first frame, which landed mid-sweep. Santa's subtree is now drawn once, hidden, into a 1×1 target set up like the real frames (a camera layer selects Santa plus the scene's lit lights) as soon as its shaders compile. A/B: the 133–183 ms Santa stall is gone (3 of 3 runs); the same work now happens during loading, before the canvas fades in. Warming the whole scene was tried and dropped: a 220–250 ms loading task with no other measurable gain.

Correction (Phase 6): the remaining 100–150 ms frames at the start of the first scroll were **not** the village's first draw. They were Chrome building the navbar's backdrop-blur layer over the live canvas the moment it turned to glass. See §18.

## 18. Phase 6: final quality

**First-scroll stall: the navbar blur** (`components/layout/Navbar.tsx`). Isolated with fresh-browser A/B runs (each variant in its own browser launch: Chrome keeps compiled GPU programs for the whole browser session, so only the first page shows first-use costs):

| Variant | Worst frames, first 1.5 s of scrolling |
|---|---|
| As shipped in Phase 5 | 133–216 ms |
| 3D canvas hidden | 133–233 ms, so not WebGL |
| Full-size off-screen village pre-render | 133–216 ms, no help |
| All `backdrop-filter` removed | 51–83 ms |
| Navbar backdrop-filter removed | 67–83 ms |
| **Fix: blur layer built at load, opacity-only fade** | **0–100 ms** |

The glass is now a child layer that exists, blurred, from page load at 1% opacity; scrolling only changes its opacity. Result: the Phase 5 "no cuts" check passes 3 of 3 runs (worst frame 33–35 ms, was 100–150 ms).

**Layout by shape** (`wide:` and `narrow:` custom variants in `styles/index.css`, `NARROW_QUERY` in `lib/layout.ts`):
- `wide` is landscape and at least 768 px wide. `narrow` is everything else.
- Before, the layout switched at 768 px of width while the camera switched on aspect ratio. Portrait tablets therefore got the desktop text column right on top of the subject the portrait camera had centred.
- Phones and landscape screens are unchanged.

**Deploy config** (`vercel.json`):
- an SPA fallback (real files are served first)
- a one-day cache with background revalidation for `/models/*` (unhashed names)
- `nosniff` and a referrer policy
- a `robots.txt`

**Software WebGL gets the poster** (`isSoftwareRenderer` in `quality/gpuClass.ts`, checked in `App.tsx` `warmGpuChannel`):
- SwiftShader, llvmpipe and Microsoft Basic Render have no GPU, so the CPU draws every frame.
- Measured in headless Chrome forced onto SwiftShader: 2418 ms of main-thread blocking with the 3D on, 173 ms with the poster.
- These visitors now get the no-WebGL page (§14). `?quality=` still forces the 3D on.

**Camera continuity, re-measured.** The Phase 5 "no cuts" check compared the largest per-frame camera move with the *smallest* shot-to-shot gap on the page. On phones and tablets the largest moves happen while crossing the *largest* gaps (home → wonderland is 30 units on a phone), so the check failed without any cut. The Phase 6 measure (`cutdiag`) divides each frame's move by the gap of the boundary being crossed at that moment:

| Viewport | Worst single-frame move, as a share of the gap being crossed |
|---|---|
| 390×844 | 4.9% |
| 768×1024 | 13.6% (one 117 ms frame) |
| 1024×768 | 8.6% |
| 1280×800 | 11.2% (one 67 ms frame) |

A cut would be 100%. There are none.
