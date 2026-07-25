# ▲ TAN HERADHE RAT DJENDRA — Topographic Portfolio

Interactive portfolio & playground for a Creative Technologist. Dark-mode editorial
typography over a live, mouse-reactive topographic contour map rendered on canvas.

## Run

No build step. Any static server works:

```bash
npx serve .
```

Or just open `index.html` — everything is CDN-loaded (GSAP, ScrollTrigger, Lenis, Google Fonts).

## Files

| File | Role |
| --- | --- |
| `index.html` | Semantic SPA structure, fonts, CDN libs |
| `style.css` | Design tokens, dark cartographic UI system |
| `contour.js` | Canvas topography engine — marching squares over animated value noise |
| `app.js` | Lenis, GSAP choreography, cursor, playgrounds, CLI |

## Playgrounds

1. **Interactive topography** — move the mouse to raise a hill, click to fire a shockwave.
   Cycle the height-map palette from the nav (`SURVEY / NIGHT VISION / CYBERPUNK / EMBER`).
2. **AE Layer Inspector** — toggle the eye on each layer to strip the comp back to raw
   footage; drag the playhead to scrub, or hit ▶ for a RAM preview.
3. **Menfess Card Generator** — type a secret, pick a theme, export a real 1080×1080 PNG.
4. **Signal Board** — keys `A` `S` `D` `F` (or click the pads). WebAudio synthesis, live
   oscilloscope, and every hit displaces the terrain.
5. **Secret CLI** — press `~` or `Ctrl + K`.

   ```
   summit    matrix    projects   motion    field
   contact   palette   pulse      whoami    socials
   ls        clear     exit       help
   ```

## Swapping in real assets

Every image points at a local path first and falls back to `placehold.co` via `onerror`,
so the site runs before any asset exists. Drop files in and the placeholders disappear:

```
assets/images/gratify-music.jpg    Project 01 cover
assets/images/menfess-bot.jpg      Project 02 cover
assets/images/reel-amv.jpg         Reel 01
assets/images/reel-kinetic.jpg     Reel 02
assets/images/reel-3d.jpg          Reel 03
assets/images/reel-gmv.jpg         Reel 04
assets/images/ae-plate.jpg         Layer Inspector base plate
assets/videos/showreel.mp4         Embed overlay (see #embed in index.html)
assets/files/gratify-music.apk     APK download link
```

The embed overlay in `index.html` (`#embed .ovl__frame`) is an empty slot — drop a YouTube
`<iframe>` or a `<video>` tag in place of `.ovl__ph`.

## Notes

- `prefers-reduced-motion` is honoured: Lenis and the entrance choreography stand down,
  and the terrain animates at 15% speed.
- The contour engine has a perf governor — it coarsens the sampling grid automatically if
  frame time drifts past ~26 ms.
- Accent colour follows the active palette via the `--accent` custom property, so UI chrome
  re-tints with the map.
