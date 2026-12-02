<div align="center">

# 🎄 Christmas Wonderland

### Where Christmas magic comes alive, in your browser.

An immersive, scroll-driven 3D Christmas world: a decorated tree you can customize, gifts that open with a full animated sequence, a shakeable snow globe, a village that answers your taps, and Santa flying across the night sky with four galloping reindeer.

**[✨ Enter the Wonderland → christmas-wonderland-nine.vercel.app](https://christmas-wonderland-nine.vercel.app)**

![React](https://img.shields.io/badge/React_19-20232A?style=for-the-badge&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-000000?style=for-the-badge&logo=threedotjs&logoColor=white)
![GSAP](https://img.shields.io/badge/GSAP-88CE02?style=for-the-badge&logo=greensock&logoColor=black)
![Tailwind](https://img.shields.io/badge/Tailwind_4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)

![Lighthouse Accessibility](https://img.shields.io/badge/Accessibility-100-0F3D2E?style=flat-square)
![Best Practices](https://img.shields.io/badge/Best_Practices-100-0F3D2E?style=flat-square)
![SEO](https://img.shields.io/badge/SEO-100-0F3D2E?style=flat-square)
![Status](https://img.shields.io/badge/Status-Complete_(Phases_1–6)-C62828?style=flat-square)
![Cost](https://img.shields.io/badge/Paid_services-None-D4AF72?style=flat-square)

<!-- Replace with your best screenshot or a short GIF, e.g. docs/screenshots/phase6/hero.png -->
<!-- <img src="docs/screenshots/phase6/hero.png" alt="Christmas Wonderland hero scene" width="880" /> -->

</div>

---

## 🌟 Highlights

| | |
|---|---|
| 🎁 **Gift opening** | Hover to float, click to shake, ribbon loosens, lid opens, golden light and sparkles burst, then a message card appears. |
| 🌲 **Tree decorator** | Hang ornaments, change colors, toggle lights, switch to glow mode, add golden sparkles, spin the tree, or reset it. |
| 🔮 **Snow globe** | Shake it and watch the snow surge, then settle. |
| 🎅 **Santa and reindeer** | Santa in his sleigh with four galloping reindeer crosses the night sky. Watch it again any time. |
| 🏘️ **Interactive village** | Glowing cottages that light up on hover and knock back with a Christmas message. |
| 🎥 **Cinematic scroll** | The camera glides between shots on a crane arc as you scroll, with line-by-line heading reveals. |
| ❄️ **Snow everywhere** | One persistent particle system, with aurora, fireflies, restrained bloom and a magical cursor trail. |
| 🎵 **Synthesized sound** | Music and effects are generated in the browser with Web Audio. No audio files, never autoplays. |
| ⏳ **Live countdown** | Days, hours, minutes and seconds to December 25, 2026, with a festive greeting when it arrives. |
| 💌 **Wishes** | A magical star reveals random wishes. Make a greeting card, copy it, or share it natively. |

---

## 🧰 Tech stack

| Purpose | Tools |
|---|---|
| **App** | React 19, TypeScript, Vite, Tailwind CSS 4 |
| **3D** | Three.js, React Three Fiber, drei, postprocessing (bloom + FXAA), custom GLSL |
| **Animation** | GSAP, ScrollTrigger, SplitText, Motion |
| **Scrolling** | Lenis, synced with ScrollTrigger |
| **State** | Zustand |
| **UI** | Lucide icons, self-hosted fonts (Cormorant Garamond and DM Sans) |
| **Browser APIs** | Web Audio, Web Share, Clipboard, localStorage, Vibration (Android) |
| **Hosting** | Vercel |

Everything is free and open. The only external model is one CC0 reindeer; Santa, the sleigh, the tree, the village, the snow and the music are all made in code.

---

## 🏗️ How it works

```mermaid
flowchart LR
    UI["React UI<br/>navbar, sections, controls"] <--> Store[("Zustand store<br/>snow, sound, sky,<br/>tree, gifts, section")]
    Store <--> Scene["Persistent 3D canvas<br/>R3F + Three.js"]
    Scroll["Lenis + ScrollTrigger"] --> Camera["Camera rig<br/>scroll-driven shots"]
    Camera --> Scene
    GSAP["GSAP timelines"] --> Scene
    GSAP --> UI
    Tokens["Theme tokens"] --> UI
    Tokens --> Scene
```

- **One persistent canvas** sits behind the page, so snow keeps falling across sections and Santa can pass *behind* the tree in the same scene.
- **One snow system** with per-section density, using instanced buffers instead of thousands of components.
- **Theme tokens** drive both CSS variables and the 3D sky, fog, lights and aurora.
- **GSAP animates refs and uniforms**, never React state per frame.
- **One animation loop** drives Lenis, ScrollTrigger and rendering.

Full details are in [`ARCHITECTURE.md`](ARCHITECTURE.md).

---

## 📊 Measured results

| Check | Result |
|---|---|
| Lighthouse accessibility / best practices / SEO | **100 / 100 / 100** |
| Text contrast (WCAG AA) | **273 of 273** elements pass at 360, 768, 1280 and 1920 px |
| Console errors or warnings | **0** across all test runs |
| Initial JavaScript (gzip) | **~200 KB** (the 3D chunk loads after the page is idle) |
| Model payload | **~200 KB** |
| Horizontal overflow | None at any tested size |

Frame rates, long-task measurements and raw logs live in [`docs/perf/`](docs/perf/). Screenshots are in [`docs/screenshots/`](docs/screenshots/).

---

## ♿ Accessibility and resilience

- Every 3D interaction has an HTML alternative (cottages, tree decorator, gifts, snow globe, Santa).
- Skip link, visible focus states, ARIA labels and keyboard-friendly reveals.
- **Reduced motion:** no camera sweeps, reduced snow, no hidden-until-animated content.
- **Adaptive quality:** steps down resolution and effects automatically on slower devices.
- **No WebGL, or software-only WebGL?** You get a static poster page with CSS snow. All text, the countdown, wishes and controls still work.
- Audio never autoplays and needs a tap first.

---

## 🚀 Run it locally

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # type-check + production build into dist/
npm run preview      # serve dist/ at http://localhost:4173
npm run typecheck    # tsc --noEmit
```

Reference checks (Node 22.6 or later):

```bash
node src/lib/countdown.check.ts   # countdown reference checks
node src/theme/tokens.check.ts    # CSS fallbacks match the theme tokens
```

### URL options for testing

| Parameter | Effect |
|---|---|
| `?quality=low\|medium\|high` | Force the startup quality tier (skips the GPU cap) |
| `?adaptive=0` | Freeze adaptive quality |
| `?bloom=0` | Disable bloom |
| `?aa=0\|1` | Force canvas MSAA (low tier only) |
| `?debug` | Expose the renderer and store for measurement scripts |

---

## 📱 Layout

The layout switches by screen *shape*, not width alone:

- **Landscape screens at least 768 px wide:** desktop layout, with a reading column over the scene.
- **Everything else** (phones, portrait tablets): a **3D stage + card** layout.

This matches the camera, which frames each shot by aspect ratio.

---

## 🌐 Deploy

`vercel.json` builds with Vite into `dist/` and sets:

- immutable caching for hashed `/assets/*`
- a one-day cache with background revalidation for `/models/*`
- an SPA fallback to `index.html` (real files are served first)
- `nosniff` and a referrer policy

```bash
vercel deploy -y            # preview
vercel deploy --prod -y     # production
```

---

## 🗂️ Project layout

```
src/
  components/   layout and sections
  three/        persistent canvas, tree, village, Santa, snow, aurora
  store/        Zustand store
  theme/        design tokens (CSS + 3D)
  styles/       Tailwind @theme and global CSS
  lib/          scroll, layout, countdown, GPU detection
docs/           perf measurements and screenshots
public/         models, CREDITS.md
```

---

## 🙏 Credits

Full details are in [`public/CREDITS.md`](public/CREDITS.md).

- **Reindeer:** "Stag" by Quaternius (CC0), via Poly Pizza
- **Fonts:** Cormorant Garamond and DM Sans (SIL OFL), via Fontsource
- **Icons:** Lucide (ISC)
- **Everything else** (Santa, sleigh, tree, village, snow, music) is generated in code

---

<div align="center">

**May your Christmas be filled with magic, love and happiness.** 🎅✨

</div>
