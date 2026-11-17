# Logos

`shiftdesk-app-icon.svg` is the design system's own app icon asset (from the
ShiftDesk Design System bundle Ibrahim uploaded, `project/assets/Logos/`) —
copied here unmodified. Per that bundle's own `Logos/README.md`: "do not
recolor or redraw them; use as supplied," multi-color, render via `<img>`,
never `currentColor`; minimum 24px, keep the rounded-square navy background.

`src/components/brand/shiftdesk-logo.tsx`'s `ShiftDeskMark` renders this file
directly. `public/icons/*.png` (favicon, apple-touch, manifest icons) are
rasterized copies of it — see `public/icons/README.md`.

`shiftdesk-wordmark.svg` is the bundle's wordmark, used by `ShiftDeskWordmark`
(top bar, nav, footer). Only its `viewBox`/`width`/`height` were cropped to the
artwork so it sizes without empty margins; the paths are unchanged.
