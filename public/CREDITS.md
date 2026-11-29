# Credits and licences

Every third-party asset used by Christmas Wonderland is listed here with its author, source, licence and any changes made.

## Fonts (self-hosted via Fontsource, no external requests)

| Asset | Author | Source | Licence | Modifications |
|---|---|---|---|---|
| Cormorant Garamond (variable) | The Cormorant Project Authors (github.com/CatharsisFonts/Cormorant) | https://fontsource.org/fonts/cormorant-garamond | SIL Open Font License 1.1 | none |
| DM Sans (variable) | The DM Sans Project Authors (github.com/googlefonts/dm-fonts) | https://fontsource.org/fonts/dm-sans | SIL Open Font License 1.1 | none |

## Icons

| Asset | Source | Licence |
|---|---|---|
| Lucide icons | https://lucide.dev | ISC |

## 3D models

| Asset | Author | Source | Licence | Modifications |
|---|---|---|---|---|
| Stag (used for Santa's reindeer) | Quaternius (quaternius.com) | https://poly.pizza/m/tQdzbZ1Cmw (file: static.poly.pizza/a9c69fbc-bf7c-4585-9a49-a82e0be1ac6b.glb) | CC0 1.0 Public Domain, as stated on the source page ("Public Domain (CC0)", links to creativecommons.org/publicdomain/zero/1.0/), checked 2026-11-29 | 26 animation clips reduced to "Gallop"; unused data pruned; keyframes resampled; geometry quantized (KHR_mesh_quantization). 1.0 MB → 204 KB. Materials swapped at runtime for the scene's Lambert materials, keeping the original colours. Saved as `public/models/stag.glb`. CC0 needs no attribution; credited anyway. |

Everything else in 3D is procedural (code-built): tree, ornaments, gifts, terrain, pines, mountains, sky, snow globe, Santa, sleigh, village.

## Textures, audio

No texture or audio files. Glow sprites are drawn on a canvas at runtime. Music and sound effects (Phase 4) are synthesized in the browser with the Web Audio API, playing public-domain carol melodies (19th-century compositions) in our own arrangement.
