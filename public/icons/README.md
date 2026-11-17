# Icon source

These PNGs are a rasterized copy of `public/logos/shiftdesk-app-icon.svg` —
the design system's own app icon asset (a white exam table under a green EKG
pulse on a navy rounded square), used as supplied per
`public/logos/README.md`. A manifest/favicon pipeline needs raster sizes, so
these are pre-rendered rather than generated at build time; there's no build
step wired to regenerate them, so if the source SVG ever changes, redo this
by hand.

- `icon-192.png`, `icon-512.png` — the mark as drawn (rounded square, `any` purpose)
- `icon-maskable-*.png` — full-bleed navy background, mark scaled to ~72% and
  centered, per the maskable icon safe-zone spec
- `apple-touch-icon.png` — same full-bleed treatment; iOS applies its own
  corner rounding and ignores manifest icons entirely
