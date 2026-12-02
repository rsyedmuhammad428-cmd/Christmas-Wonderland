# Performance measurements

## Test device: lowest-end hardware available

| | |
|---|---|
| GPU | Intel HD Graphics 520 (integrated, 2015), ANGLE / Direct3D 11 |
| CPU | Intel Core i5-6300U, 2 cores / 4 threads |
| RAM | 16 GB |
| Browser | Chrome 158, headless, **real GPU** (renderer string verified per run) |

This is below the brief's "mid laptop" reference. No phone was available. Phone rows use phone *resolution* on this GPU, and one adds a 4× CPU slowdown to approximate a weak phone CPU. Treat them as indicators, not phone measurements.

## Method

`requestAnimationFrame` intervals are counted for 6 s per section after the camera has settled. R3F is driven from `gsap.ticker`, which rides rAF, so rAF rate equals render rate. Headless Chrome on this machine is **not vsync-capped**, which is why some rows exceed 60. Raw logs are in this folder.

## Phase 2 results (after the Lambert change)

| Scenario | Pixels rendered | home | tree | gifts | finale |
|---|---|---|---|---|---|
| Laptop 1280×800, auto tier (medium, MSAA) | 1280×800 | 68 | 65 | 79 | 76 |
| Desktop 1920×1080, auto tier (medium, MSAA) | 1920×1080 | 49 | 46 | 58 | 57 |
| Desktop 1920×1080, MSAA off | 1920×1080 | 53 | 50 | 59 | 57 |
| Phone 390×844 @3x, auto tier (low) | 406×879 | 99* | 92* | 94* | 86* |
| Same + 4× CPU slowdown | 406×879 | 50 | 56 | 57 | 66 |
| Forced HIGH on a 2× display (run 1, before Lambert) | 3360×1890 | 21 | 20 | 34 | 22 |

\* from run 1 (before the Lambert change). Phone-resolution runs were GPU-light already.

Scene cost: 67 draw calls, ≈134k triangles (≈85k on the low tier), 21 shader programs, 6 textures, 0 downloaded assets.

## What changed in Phase 2 because of these numbers

- The scene is **fill-rate bound** (cost scales with pixels, not draw calls). Large matte surfaces (ground, snow mound, tree boughs, snow caps, trunk, core) moved from `MeshStandardMaterial` to `MeshLambertMaterial`. Result at 1280×800: 52–61 → 65–79 fps. At 1920×1080 the tree close-up went from 39 → 46 fps.
- Bauble geometry went from 20×14 to 16×11 segments (−17k triangles).
- MSAA became a per-tier setting (`TIERS[tier].antialias`). Turning it off at 1080p gains only 3–4 fps here, so medium keeps it for edge quality.

## Known gaps (next phase)

1. **1080p on this GPU averages 46–58 fps**, under the 60 fps target. Phase 3's `PerformanceMonitor` should step DPR / tier down at runtime.
2. **The high tier is not safe on integrated GPUs with hi-DPI screens** (about 20 fps at 3360×1890). `initialTier()` would not pick it on this machine, but a hi-DPI laptop with ≥ 8 cores could. Runtime adaptation is required before launch.
3. **One-time main-thread freeze when the 3D scene mounts** (shader compilation + procedural geometry). Lighthouse: longest task 4.0 s on simulated 4× CPU (≈1 s real). TBT 5.95 s mobile, 1.63 s desktop. Planned fix: staged mounting so compilation and geometry building spread across frames.

## Lighthouse (real GPU, Phase 2)

| | Performance | Accessibility | Best practices | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| Mobile | 50 | 100 | 100 | 1.9 s | 4.4 s | 5.95 s | 0 |
| Desktop | 68 | 100 | 100 | 0.2 s | 0.2 s | 1.63 s | 0.016 |

---

# Phase 3

Same device and method. New this phase: long-task measurement (`PerformanceObserver('longtask')`, navigation → reveal + 4 s), in-session on/off A/B per effect, and a busy-loop check that proves CPU throttling actually applied (it silently failed in two runs, which were discarded).

**Important caveat:** absolute fps drifted ±25 % across this long session as the dual-core laptop heated up. Separate runs cannot attribute small costs, so per-effect cost comes from interleaved on/off A/B in one session.

## 1. Startup freeze (target: no main-thread task > 200 ms)

| | Phase 2 baseline | Phase 3 final |
|---|---|---|
| Laptop 1280×800: longest task | 960 ms | 153–332 ms (0–2 tasks > 200 ms per run) |
| Laptop: blocking time | 1 732 ms | 560–960 ms |
| Desktop 1920×1080: longest task | 369 ms | 160–343 ms (mostly 0 tasks > 200 ms) |
| Phone profile, 4× CPU: longest task | 2 161 ms | 606–1 324 ms (7–12 tasks > 200 ms) |

What fixed it (each found by measurement):
- Scene built in stages, one task each, shaders compiled with `compileAsync` while hidden (`three/StagedScene.tsx`).
- No `scene.environment`: it made three run a synchronous PMREM prefilter (415 ms). Glossy materials moved to Phong with an explicit reflection cube (`lib/envCube.ts`).
- Lights, fog and the post-processing composer mount in stage 0 because they change shader programs. Stages compile against an offscreen target matching the composer's (wrong-target programs recompiled at first draw, ≈250 ms each).
- Below-the-fold sections mount one per task after first paint. The hero GSAP intro starts after first paint (its style reads forced a full-page layout in the boot task).
- A Web Worker opens a throwaway WebGL context first, warming the GPU channel off the main thread (first `getContext` 150–370 ms → ~20 ms).
- Bloom and FXAA are armed in their own stages.

**Not fully met:** on this laptop 0–2 tasks per run still exceed 200 ms (210–330 ms), from WebGL context creation and bloom's first render. postprocessing compiles synchronously, with no async path. The 4× throttled phone profile is far from the target.

## 2. Adaptive quality

`AdaptiveQuality.tsx` uses drei `PerformanceMonitor` with its own policy. The ladder is high 1.5× → high 1.25× → medium 1.25× → medium 1× → low 1× → low 0.85×. Hysteresis: a decline waits 5 s after any change, an incline waits 20 s after a decline, a level that fails right after an incline is banned for 2 min, and below 30 fps it drops two rungs.

Fixed at startup by `baseQuality`: geometry counts, shadow maps (high only, rendered once since casters are static), bloom and FXAA. Toggling these at runtime caused multi-second stalls, so runtime adaptation only touches DPR, snow count, sparkles and fireflies.

Startup tier: `initialTier()` is capped by the GPU renderer string from the warm-up worker (`quality/gpuClass.ts`). Integrated GPUs never start on high; software renderers start low.

## 3. Effects: in-session A/B cost (forced high, 2880×1620, adaptation off)

| Effect | On | Off | Cost |
|---|---|---|---|
| Global snow | 30.5–30.7 | 30.6–31.2 | below resolution (≤ 0.5 fps) |
| Aurora | 30.4–30.7 | 30.3–30.7 | none measurable |
| Fireflies | 30.2–30.6 | 30.1–30.5 | none measurable |
| Bloom | 29.6–30.2 | 39.3–40.5 | ≈ 10 fps (~25 %) at this resolution |
| Cursor trail (mouse moving) | 29.4–30.2 | 29.9–30.4 | none measurable |

Composer anti-aliasing at 1920×1080, bloom on, interleaved: 4× MSAA 27 fps, 2× MSAA 29–37, SMAA 33, **FXAA 40 (chosen)**, none 49.

## 4. Final fps (Phase 3, all effects on)

| Scenario | Level reached | home | tree | gifts | finale |
|---|---|---|---|---|---|
| Desktop 1920×1080, auto | medium @ 1× (no changes) | 68 | 63 | 61 | 70 |
| Laptop 1280×800, auto | medium @ 1× | 109 | 102 | 112 | 80 |
| Phone res @3x, auto | low @ 1× | 160 | 155 | 169 | 157 |
| Phone res + 4× CPU (verified: busy loop 357 ms vs 62–100) | low @ 1× | 64 | 61 | 61 | 64 |
| Forced high, 2× display | settled medium @ 1× | 33* | 28* | 61 | 67 |

\* Windows containing a DPR change. **Known issue:** each DPR change at 2880×1620 stalled 1.9–2.8 s on this 1 GB integrated GPU (composer target reallocation). The auto tier no longer picks high on integrated GPUs; this needs checking on a discrete-GPU hi-DPI laptop.

## Lighthouse (real GPU)

| | Performance | Accessibility | Best practices | FCP | LCP | TBT | CLS |
|---|---|---|---|---|---|---|---|
| Mobile (Phase 2 → 3) | 50 → 59 | 100 | 100 | 1.9 → 0.8 s | 4.4 → 2.7 s | 5.95 → 7.78 s | 0 |
| Desktop (Phase 2 → 3) | 68 → 74 | 100 | 100 | 0.2 s | 0.2 → 0.9 s | 1.63 → 0.47 s | 0.016 |

Mobile TBT rose: under Lighthouse's simulated 4× CPU, every frame of the continuously animating scene counts as a long task. This is the weak spot for slow phones and needs real-device numbers.

Raw logs: `docs/perf/phase3/`.

---

# Phase 4

Same device and method. Each feature was measured in the same session as idle vs during the interaction (`seqfps`), plus the rendered-scene contrast check.

| Feature | 1920×1080 idle → during | 1280×800 idle → during | Contrast |
|---|---|---|---|
| Gift opening | 54 → 51 | 57 → 56 | pass |
| Mobile layout + touch | (no change) | (no change) | pass, 273 elements × 4 widths |
| Snow globe shake | 60 → 57 | 60 → 59 | pass |
| Santa flight | 46 → 46 | 59 → 58 | pass (after keeping the in-flight button readable) |
| Village (cottage open) | 46 → 46 | 58 → 56 | pass |
| Audio | CPU only, Web Audio thread | | n/a |
| Wishes polish | DOM only | | pass |

**Final (all features on, auto tier):**

| Scenario | home | tree | gifts | finale |
|---|---|---|---|---|
| Desktop 1920×1080 | 54 | 60 | 63 | 67 |
| Laptop 1280×800 | 105 | 100 | 103 | 107 |
| Phone res @3x | 183 | 176 | 236 | 195 |
| Phone res + 4× CPU (busy loop 286 ms vs 54–70) | 56 | 48 | 103 | 84 |

**Startup:** laptop and desktop runs had 0 tasks > 200 ms (longest 100–111 ms, blocking 214–233 ms).

**Contrast:** a cottage-list label failed intermittently at 1920 px when Santa's random fly-by crossed behind it, so the list got a glass panel on larger screens. Very-near snowflakes also fade earlier. After that, 277/277 elements pass.

**Payload:** initial JS 194.6 KB gzip; 3D chunk 334.9 KB gzip; reindeer GLB 204 KB (was 1.0 MB).

Raw logs: `docs/perf/phase4/`.

## Phase 5 (cinematic animation)

Logs: `phase5/fps-p5.txt` (settled sections, same method as above), `phase5/contrast-p5.txt`.

| Scenario | home | tree | gifts | finale | Phase 4 (same scenario) |
|---|---|---|---|---|---|
| Desktop 1920×1080, medium | 53.6 | 56.3 | 59.7 | 67.6 | 53.7 / 60 / 62.6 / 66.6 |
| Laptop 1280×800, medium | 98.9 | 96.9 | 86.0 | 88.6 | 105.4 / 99.9 / 103 / 106.8 |
| Phone 390×844 @3x, low | 123.1 | 129.7 | 139.4 | 130.3 | 182.8 / 176 / 235.7 / 194.7 |
| Same + 4× CPU throttle | 100.4 | 102.0 | 109.0 | 82.9 | 55.5 / 48.4 / 102.5 / 84.4 |

Settled sections cost the same as before: Phase 5 adds no per-frame work beyond reading 9 ScrollTrigger progress values. The machine's CPU check varied between runs (busy loop 54 → 114 ms on the unthrottled phone run), which explains the uneven phone rows in both directions.

**Scrolling (new measurement):** a steady 1200 px/s scroll through the whole page at 1280×800, first visit:
- With the Santa warm draw: 47–55 fps, and the worst frames are 83–116 ms (village first draw, GPU-side).
- Without it (A/B build): 43–52 fps, plus a 133–183 ms stall when Santa first appears, in 3 of 3 runs.
- The warm draw costs one 163–185 ms task during loading, before the reveal.

Contrast: 290 text elements at 360/768/1280/1920, all pass AA (now including `#snowglobe`).


## Phase 6 (final quality)

Logs: `phase6/regress-p6.txt` (functional suite, contrast, layout checks), `phase6/lighthouse-mobile.json`. Screenshots: `docs/screenshots/phase6/` (10 sections × 360×740, 768×1024, 1024×768, 1280×800, 1920×1080).

| Check | Result |
|---|---|
| Lighthouse, mobile (accessibility / best practices / SEO) | 100 / 100 / 100 |
| Lighthouse performance | 59. FCP 0.8 s, LCP 3.1 s, CLS 0. Blocking time is high because the live WebGL render loop runs on every frame and Lighthouse multiplies it by 4 for its simulated phone. Measured unthrottled on the HD 520: 739 ms of blocking during load. |
| Contrast (360/768/1280/1920) | 273 of 273 text elements pass AA |
| Console errors or warnings | 0 in all 10 test runs (desktop, phone, two tablet sizes, interaction tests) |
| Horizontal overflow | none, any section, any of the 5 viewports |
| No WebGL (`--disable-3d-apis`) | poster plus CSS snow; countdown ticks; wishes change; 0 errors |
| Software WebGL (SwiftShader) | poster: 173 ms of blocking (3D forced on: 2418 ms) |
| Reduced motion | no hero transform, 16 CSS flakes, instant jumps, gift dialog focus in and out |
| Links | 4 external links return 200; `/CREDITS.md`, `/robots.txt`, `/models/stag.glb` are served with the right types |
| Camera continuity (`cutdiag`) | worst single-frame move is 5–14% of the gap being crossed (a cut is 100%) |

**First scroll on DPR-2 touch viewports:** 67–183 ms frames on the HD 520 in headless Chrome. Long-animation-frame data shows no script, and 5–7 ms of main-thread render work in those frames. A/B tests (canvas hidden, all blur removed) don't change them, so the time is spent in browser raster or compositor work, outside app code. Not reproduced on a real device yet.
