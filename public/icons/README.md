# Icon source

These PNGs are a rasterized copy of `src/components/brand/shiftdesk-logo.tsx`'s
mark (a blocky "S" built from five bars). That component draws in Tailwind
CSS vars (`fill-primary`, `fill-white`) so it only renders correctly inside
the app's own stylesheet — it can't be imported into a manifest or favicon
pipeline.

Regenerated from an inline SVG using the mark's explicit hex colors
(`#1b4f8a` navy, white bars). If the brand mark in `shiftdesk-logo.tsx`
changes, regenerate these to match — there's no build step wired to do it
automatically.

- `icon-192.png`, `icon-512.png` — the mark as drawn (rounded square, `any` purpose)
- `icon-maskable-*.png` — full-bleed navy background, mark scaled to ~72% and
  centered, per the maskable icon safe-zone spec
- `apple-touch-icon.png` — same full-bleed treatment; iOS applies its own
  corner rounding and ignores manifest icons entirely
