# ShiftDesk Design System

The visual source of truth is `src/app/globals.css`: every color, radius and
shadow in the app comes from the CSS custom properties defined there, copied
from the ShiftDesk Design System's `tokens.css`. Don't hardcode a hex value
or a one-off shadow in a component — add or reuse a token instead.

## Token layers

1. **Primitives** (`--navy`, `--teal`, `--green`, `--amber`, `--red`,
   `--ink`, `--ink-soft`, `--line`, `--bg`, `--surface`, …) — the design
   system's own names, straight from `tokens.css`. Reach for these directly
   (`bg-[var(--green-bg)]`) when you need a specific status color that has
   no shadcn alias, e.g. a status badge.
2. **shadcn/ui semantic aliases** (`--background`, `--foreground`, `--card`,
   `--primary`, `--accent`, `--muted`, `--destructive`, `--border`, `--ring`,
   …) — these point at the primitives above and are what every shadcn
   primitive (Button, Card, Input, …) and most Tailwind utility classes
   (`bg-card`, `text-muted-foreground`, `border`) resolve to. Prefer these in
   components; they're what themes automatically.
3. **Named type roles** (`.page-title`, `.section-title`, `.card-title-role`,
   `.nav-role`, `.body-role`, `.body-sm`, `.micro`, `.mono-role`, …) — the
   design system's exact typography scale, available as utility classes for
   anything that wants the spec'd role rather than a Tailwind text-size
   class. Most of the app reads correctly off `font-heading` (DM Sans),
   `font-sans` (Inter) and `font-mono` (JetBrains Mono) plus Tailwind's
   `text-*` scale, so these are opt-in, not mandatory.

`--background`/`--card` are **not** the same color: the app shell sits on
`--bg` (a soft gray canvas) and cards/panels float on `--surface` (white).
Don't use `bg-background` inside a card context expecting white — use
`bg-card`.

## Rules that matter

- **Borders-not-shadows.** A resting `Card` has a `line` border and no
  shadow. Shadows exist only on things that float: menus/dropdowns
  (`--shadow-menu`), popovers/dialogs (`--shadow-popover`), drawers
  (`--shadow-drawer`), hover-lifted table rows (`--shadow-raised`).
- **Status is always a tint-plus-text pair, never color alone**, so it
  reads under color-blindness. Use the `Badge` component
  (`src/components/ui/page-header.tsx`) for status pills — its four tones
  already map to the design system's pairs:
  - `positive` → `green-bg` / `success-ink`
  - `warning` → `amber-bg` / `amber`
  - `danger` → `red-bg` / `red`
  - `neutral` → `neutral-bg` / `ink-soft`
- **`green` is a signal color, not a text color.** It fails contrast on
  white. Use it only for dots/toggle knobs; success *text* is
  `success-ink`.
- **`on-brand` (white) only sits on `navy`, `navy-dark` or `red` fills.**
  Never put white text on the `teal` fill — pair `teal` with `ink` instead
  (that's why `--accent` resolves to `teal-bg`, a tint, rather than solid
  teal with white text).
- **Keyboard focus is navy** (`--ring` → `--navy`), not teal. Don't remove
  the focus outline on inputs/buttons.
- **No emoji in product chrome** — nav, buttons, controls, badges. Plain
  copy in marketing-ish footer text is not chrome and isn't covered by this.
- **Numbers and money:** `₹` prefix, no space (`₹800`). Percentages as
  `10%`.
- **IDs and figures use the mono face** (`font-mono`, i.e. JetBrains Mono) —
  Branch ID, PAN, CIN, rates, phone numbers, timestamps. Names use `Inter`
  (`body`/`body-strong`), not mono.
- **Radius ladders by surface size:** chips `radius-xs` (5px), buttons and
  inputs `radius-md` (8px, the default — Tailwind's `rounded-md` already
  resolves here), icon buttons `radius-lg` (9px), panels `radius-xl` (10px),
  cards `radius-2xl` (12px), pills `radius-pill` (20px).
- **Destructive and primary actions are always a real `<button>` or `<a>`**
  with a real label — no clickable `<div>`s. Icon-only buttons need an
  `aria-label`.
- **Branch switcher stays visible and explicit** — Branch ID in `mono`,
  short name next to it, never buried in a menu. A wrong-branch action in
  payroll has real consequences.

## Known, deliberate deviations from the mockup

- **Single-row top bar**, not the spec's two-row shell (utility row +
  module-tab row). ShiftDesk's shell already combines brand, branch,
  module nav, clock and account into one 64px row; redoing that into two
  rows is a layout change, not a token fix, and isn't part of this pass.
- **Card title size.** `CardTitle` renders at `text-xl` (20px) as a
  section-level heading inside dashboard/settings cards, bigger than the
  design system's compact `card-title` role (14px) tuned for the original
  mockup's denser list cards. Shrinking every card header app-wide would be
  a visual regression on an already-shipped layout, so this stays as the
  established in-app scale; `.card-title-role` is still available for a
  genuinely compact card.
- **Logos.** The hand-drawn `ShiftDeskMark`/`ShiftDeskWordmark`
  (`src/components/brand/shiftdesk-logo.tsx`) use `currentColor`/`fill-primary`
  so they stay crisp and theme correctly at any size. They were kept as-is
  rather than swapped for the static SVGs in the design system's `Logos`
  asset group, which would lose that.

## Source

The full design system — voice, color, typography, spacing, layout and
component specs (Button, Badge, Card, DataTable, Field, TopNav, Avatar,
StatTile, Toggle) — lives in the ShiftDesk Design System bundle Ibrahim
uploaded (`project/README.md` plus one `README.md` per component). This
file is the condensed, enforced subset; go back to that bundle for anything
not covered here.
