# Aurora — the Contract Management design system

The visual language for the Contract Management System. Everything the product
draws resolves through the tokens below, which live in two files:

| File | Holds |
|---|---|
| `tailwind.config.js` | Colour, type, spacing, radii, shadow, motion tokens |
| `src/styles/index.css` | The component layer: `.card`, `.btn-*`, `.input`, `.th`, `.badge` … |

Those two files are the system. A screen that needs a new look changes a token
here rather than inventing a class of its own — which is why re-skinning the
whole product was a change to two files, not to twenty-six pages.

---

## 1. Colour

### Primary — teal → emerald

Exposed as `brand`. The name is deliberately generic: about twelve thousand
lines already referenced `brand-600`, and keeping the name meant the whole
codebase inherited the new identity without a rename.

| Token | Hex | Used for |
|---|---|---|
| `brand-50` | `#ecfdf7` | Tinted surfaces, hover fills |
| `brand-100` | `#d1fae9` | Soft badges |
| `brand-500` | `#10b981` | Focus rings, active indicators |
| `brand-600` | `#059669` | Icon fills, active nav, non-text accents |
| `brand-700` | `#047857` | **Link and body text** — 600 fails AA at 3.77:1 |
| `brand-800` | `#065f46` | Text on `brand-50` where AAA is wanted |

### Secondary — blue-green accent

Exposed as `accent` (`#06b6d4` at 500). For data, progress and secondary
emphasis, so that "not primary but still important" has somewhere to go that
is not another shade of green.

### Surfaces and text

| Token | Hex | Role |
|---|---|---|
| `canvas` | `#f8fafc` | The application background |
| `surface` | `#ffffff` | Every card and panel |
| `ink` | `#0f172a` | Primary text |
| `ink-muted` | `#64748b` | Secondary text |
| `ink-subtle` | `#94a3b8` | Tertiary text, placeholders, disabled |

### Status

`success` `#10b981` · `warning` `#f59e0b` · `danger` `#ef4444`

### Gradients

Used sparingly — primary buttons, the active-nav rail, the hero bands, and
nothing else.

- `bg-brand-gradient` — `#047857 → #036949 → #0e7490`. The stops are
  700-level rather than 500 because white label text has to clear 4.5:1 at the
  gradient's *lightest* point; the brighter greens reached only 2.5:1.
- `bg-brand-soft` — the same hues at 50-level, for tinted panels
- `bg-sidebar` — the near-black the sidebar and hero sections sit on
- `bg-mesh` — three radial washes; a texture, never a fill

---

## 2. Typography

Inter variable, with `cv02 cv03 cv04 ss01` enabled for a single-storey *a* and
a straight-tailed *l*. Each step in the scale carries its own line height and
tracking, so a heading is one class rather than three.

| Class | Size | Use |
|---|---|---|
| `text-2xs` | 11px | Badges, eyebrows, keyboard hints, metadata |
| `text-xs` | 12px | Labels, table metadata, helper text |
| `text-sm` | 13px | Buttons, navigation, dense UI |
| `text-base` | 14px | Body, table cells, inputs — **the default** |
| `text-lg` | 16px | Card titles, section headings |
| `text-xl` | 18px | Drawer titles |
| `text-2xl` | 22px | Modal and subsection headings |
| `text-3xl` | 28px | Page titles, KPI values |
| `text-4xl` | 36px | Hero headings |
| `text-5xl` | 48px | The login headline |

Weights are 400 / 500 / 600 only. There is no 700 in the product: at these
sizes, 600 on Inter already reads as bold, and 700 reads as shouting.

Numbers in tables, metrics and KPIs are `tabular-nums`, so a column of figures
lines up under itself.

---

## 3. Spacing

A 4px base. The steps in practice:

| Step | px | Use |
|---|---|---|
| `2` | 8 | Inside a control, icon-to-label |
| `3` | 12 | Between related controls |
| `4` | 16 | Standard gap, mobile page padding |
| `5` | 20 | Card padding, grid gaps |
| `6` | 24 | Section padding, desktop page padding |
| `8` | 32 | Between major sections, wide-screen padding |

Page padding steps up with the viewport: `p-4` → `lg:p-6` → `xl:p-8`.

---

## 4. Radii

One radius repeated is most of what makes a product look considered.

| Token | Value | Applied to |
|---|---|---|
| `rounded-md` | 10px | Badges, small buttons |
| `rounded-lg` | 12px | Buttons, inputs, nav items |
| `rounded-xl` | 14px | Icon tiles, chips, inner panels |
| `rounded-2xl` | 16px | **Cards** — the default surface |
| `rounded-3xl` | 20px | Modals, drawers, hero bands |

---

## 5. Elevation

Shadows are layered and tinted toward slate rather than pure black — that is
the difference between "soft" and "smudged". Cards draw their outline *in the
shadow* (`0 0 0 1px`) rather than with a border, so hover can deepen the
outline without the element changing size.

| Token | Use |
|---|---|
| `shadow-xs` | A control resting on a tinted surface |
| `shadow-sm` | Default card rest state |
| `shadow-md` | Popovers, dropdowns |
| `shadow-lg` | Notification centre, floating panels |
| `shadow-xl` | Modals, drawers |
| `shadow-glow` | The primary button's coloured halo |
| `shadow-lift` | The hover state of an interactive card |

---

## 6. Motion

Defined once in `src/components/motion.ts`, so a drawer, a modal and a table
row feel like one product. Nothing is longer than 300ms — past that, an
interface stops feeling fast.

| Variant | Use |
|---|---|
| `FADE` | Overlay scrims |
| `FADE_UP` | Page and card entrances |
| `STAGGER` / `STAGGER_ITEM` | Lists and grids, 35ms apart |
| `POP` | Modals — a touch of scale, arriving from depth |
| `POPOVER` | Menus, anchored to their trigger |
| `SPRING` | Drawers and the mobile sidebar |

Easing is `cubic-bezier(0.22, 1, 0.36, 1)` throughout.

**`prefers-reduced-motion` is honoured globally** — every animation and
transition collapses to 0.01ms.

---

## 7. Component library

### Surfaces
`card` · `card-interactive` · `glass` · `hairline` · `skeleton`

### Buttons
`btn-primary` · `btn-secondary` · `btn-soft` · `btn-ghost` · `btn-danger`
Sizes: `btn-xs` `btn-sm` (default) `btn-lg` · Modifier: `btn-icon`

### Forms
`input` · `label` · `hint` · `error-text` · `float-field` + `float-label`
Checkboxes and radios are the native controls restyled with `accent-color`, so
they keep their keyboard behaviour, indeterminate state and screen-reader
announcement.

### Data
`th` (sticky) · `td` · `row-hover` · `row-actions` · `badge` · `badge-dot` ·
`chip` · `segment` / `segment-item`

### React components (`src/components/ui.tsx`)

| Component | Purpose |
|---|---|
| `PageShell` / `Stagger` | Page wrapper with a sequenced entrance |
| `PageHeader` | Title, eyebrow, subtitle, actions |
| `KpiCard` | Metric tile with icon, trend, progress footer |
| `ProgressBar` | Animated proportion bar |
| `Drawer` | Right-side sliding detail panel |
| `Modal` / `ConfirmDialog` | Centred dialogs |
| `Stepper` | Multi-step form progress; past steps are clickable |
| `FormSection` | Titled group of fields |
| `Tabs` | Segmented control with a sliding active pill |
| `Toolbar` | Search + filters + actions above a table |
| `BulkBar` | Floating bar for a row selection |
| `Breadcrumbs` | Path trail |
| `Avatar` | Initials on a name-derived tint |
| `EmptyState` | Haloed glyph, message, action |
| `Skeleton` / `TableSkeleton` / `CardSkeleton` | Loading placeholders |
| `Pagination` · `SortHeader` · `Field` | Table and form plumbing |

### Shell (`src/layouts/AppLayout.tsx`)
Collapsible sidebar with workspace switcher, quick action, grouped navigation,
active rail, badge counts and a user card · sticky glass top bar with
breadcrumbs, global search, notification centre and profile menu.

### Command palette (`src/components/CommandPalette.tsx`)
`⌘K` / `Ctrl+K`, or `/` when not typing. Navigation, actions and live project
search in one list; arrow keys and Enter to run.

---

## 8. Accessibility

- **Focus** — one `:focus-visible` ring product-wide; keyboard only, never on
  a mouse click.
- **Overlays** — modals and drawers trap Tab, close on Escape, lock body
  scroll, move focus in on open and restore it on close.
- **Contrast** (measured, not estimated):

  | Pair | Ratio | |
  |---|---|---|
  | `ink` on `surface` | 17.85:1 | AAA |
  | `ink` on `canvas` | 17.06:1 | AAA |
  | `ink-muted` on `surface` | 4.76:1 | AA |
  | `ink-muted` on `canvas` | 4.55:1 | AA |
  | `brand-700` link on `surface` | 5.48:1 | AA |
  | White on the primary gradient (worst stop) | 5.48:1 | AA |
  | `brand-700` on `brand-50` | 5.21:1 | AA |

  `ink-subtle` (2.56:1) is **decorative only** — placeholders, disabled text,
  separators and metadata that is always duplicated elsewhere. It is never the
  sole carrier of information.
- **Semantics** — `aria-sort` on sortable headers, `aria-current` on the
  active page and step, `aria-pressed` on toggles, `role="alert"` on
  validation errors, `aria-modal` on overlays.
- **Skip link** — first tab stop on every page.
- **Touch** — hover-revealed row actions are always visible under
  `@media (hover: none)`.

---

## 9. Responsive

Mobile-first. Breakpoints: `sm` 640 · `md` 768 · `lg` 1024 · `xl` 1280.

The sidebar becomes a drawer below `md` — not `lg`, because a 13" laptop at
150% scaling is under 1024 CSS pixels and was getting the phone layout.

| Surface | Phone | Desktop |
|---|---|---|
| Projects | Cards, one column | Cards (3-up) or a 12-column table |
| Dashboard | Stacked | 4-up KPIs, 2:1 analytics split |
| Forms | One column, sticky nav bar | Two columns |
| Detail | Scrolling tabs | Tabs with a sliding underline |
| Drawers | Full width | Max 36rem, rounded left edge |
