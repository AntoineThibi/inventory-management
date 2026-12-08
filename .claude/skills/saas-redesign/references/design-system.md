# Design system: tokens, mapping rules, component patterns

Read this before the restyle pass (Phase 4). The tokens live in `templates/tokens.css`. This
file explains how to apply them consistently and how to convert existing literals.

## Principles

1. **Use one accent color.** `--color-primary` marks the action and the selection, nothing else.
   Status colors carry meaning only: success, warning, danger, info. Don't use them for decoration.
2. **Show hierarchy with weight and size, not color.** Use `--color-text` for titles and values,
   `--color-text-secondary` for body text, and `--color-text-muted` for labels. Avoid more grays.
3. **Separate surfaces mostly with borders.** Cards are white with a 1px `--color-border` on the
   `--color-bg` canvas. Shadows are subtle (`--shadow-xs`/`--shadow-sm`). Reserve `--shadow-lg`
   for overlays such as modals and the drawer.
4. **Snap everything to the 4px scale.** Equal things get equal spacing, everywhere.
5. **Keep density deliberate.** Use 14px UI text, 40px controls, and 12px-by-16px table cells.
   Don't make one view airy and the next one cramped.
6. **Align numbers.** Right-align numeric table columns (`.num`). Use tabular numerals, which
   base.css applies to tables and `.stat-value`.

## Literal → token mapping

Apply these when replacing literals. The `audit-ui.mjs` "Most-used color literals" section
shows which ones matter most in the target app. Gray-scale and Tailwind-like values map by
*role*, so check how a color is used before choosing between candidates.

### Neutrals (slate and gray families)

| Literal(s) | Role | Token |
| --- | --- | --- |
| `#fff`, `#ffffff`, `white` | card / topbar / input background | `--color-surface` |
| `#f8fafc`, `#f9fafb` | page canvas | `--color-bg` |
| ″ | inset area inside a card | `--color-surface-sunken` |
| `#f1f5f9`, `#f3f4f6` | hover row, table head, subtle fill | `--color-surface-muted` |
| `#e2e8f0`, `#e5e7eb` | borders, dividers | `--color-border` |
| `#cbd5e1`, `#d1d5db` | input border, hover border | `--color-border-strong` |
| `#94a3b8`, `#9ca3af` | placeholder, disabled, decorative icon | `--color-text-subtle` |
| `#64748b`, `#6b7280` | labels, captions, helper text | `--color-text-muted` |
| `#475569`, `#4b5563`, `#334155`, `#374151` | body text, table cells | `--color-text-secondary` |
| `#1e293b`, `#1f2937`, `#0f172a`, `#111827` | headings, values | `--color-text` |

### Accent and status

| Literal(s) | Token |
| --- | --- |
| `#3b82f6`, `#2563eb` (blue 500/600) | `--color-primary` (or `--color-info` for informational status) |
| `#1d4ed8` | `--color-primary-hover` |
| `#eff6ff`, `#dbeafe` | `--color-primary-soft` / `--color-info-soft` |
| `#1e40af`, `#1e3a8a` | `--color-info-text` |
| `#10b981`, `#059669`, `#22c55e`, `#16a34a` | `--color-success` |
| `#d1fae5`, `#ecfdf5`, `#dcfce7` | `--color-success-soft` |
| `#065f46`, `#166534` | `--color-success-text` |
| `#f59e0b`, `#d97706`, `#f97316`, `#ea580c` | `--color-warning` |
| `#fef3c7`, `#fffbeb`, `#fed7aa`, `#ffedd5` | `--color-warning-soft` |
| `#92400e`, `#9a3412` | `--color-warning-text` |
| `#ef4444`, `#dc2626` | `--color-danger` |
| `#fee2e2`, `#fecaca`, `#fef2f2` | `--color-danger-soft` |
| `#991b1b`, `#b91c1c` | `--color-danger-text` |
| `#e0e7ff` / `#3730a3` (indigo, "neutral" status) | `--color-neutral-soft` / `--color-neutral-text` |

### Transparent values

| Literal | Token |
| --- | --- |
| `rgba(0,0,0,.3–.6)` overlay | `--color-overlay` |
| `0 0 0 3px rgba(<blue>, .1–.3)` focus ring | `--shadow-focus` |
| `0 1px 2px…` / `0 1px 3px…` | `--shadow-xs` / `--shadow-sm` |
| `0 2px 8px…` – `0 4px 12px…` | `--shadow-md` |
| `0 10px 25px…` and larger (modals, popovers) | `--shadow-lg` |

**Unknown colors:** map to the nearest token by role. If several files share a color that
has no role match, add a token to tokens.css with a comment instead of leaving the literal.

**Chart / data-viz colors:** colors that encode data series are allowed to remain literals
when they are consistent. When they repeat across files, centralize them, e.g. a
`--chart-1…n` group in tokens.css or a single JS palette constant. Do not put `var()` inside
SVG presentation attributes such as `fill="var(--x)"`, because support is unreliable. Use a
CSS class (`.bar { fill: var(--chart-1) }`) or a `:style` binding.

## Spacing

Scale (px): 0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64. These are `--space-*`.

**Snapping rule:** use the nearest step. On a tie, round down inside compact elements
(badges, table cells, controls, menus) and round up for layout gaps (between cards,
sections, columns).

| Seen | Typical replacement |
| --- | --- |
| 5–6px (0.313rem, 0.375rem) | `--space-1` for an icon gap, `--space-2` for padding |
| 10px (0.625rem) | `--space-2` inside controls, `--space-3` elsewhere |
| 14px (0.875rem) | `--space-3` inside controls, `--space-4` for card or section padding |
| 28px (1.75rem) | `--space-6` |
| 36px | `--space-8` |

**Rhythm.** Use these everywhere:

| Where | Token |
| --- | --- |
| Page gutters | `--content-padding-x` / `--content-padding-y` (already applied by AppShell) |
| Page header → first content | `--space-6` |
| Between page sections and cards | `--space-6` |
| KPI grid gap | `--space-4`; card grid gap `--space-6` |
| Card padding | `--space-6` (compact or KPI cards: `--space-5`) |
| Card header → body | `--space-4` |
| Label → control | `--space-1`; between form fields `--space-4` |
| Table cell | `--space-3` × `--space-4` |
| Icon → text | `--space-2` (nav items `--space-3`) |
| Button height | `--space-10`; small buttons `--space-8` |

## Typography

| Seen | Token | Use |
| --- | --- | --- |
| 11–12px (0.688rem, 0.75rem) | `--text-xs` | badges, table headers, micro-labels |
| 13–15px (0.813–0.95rem) | `--text-sm` | all UI text, table cells, buttons, nav |
| 16px | `--text-base` | long-form copy only |
| 17–18px (1.1, 1.125rem) | `--text-lg` | card titles, topbar title |
| 20–22px (1.25, 1.375rem) | `--text-xl` | modal titles |
| 24–28px (1.5, 1.75rem) | `--text-2xl` | page titles (`h1`) |
| 30px+ (1.875–2.25rem, 36px) | `--text-3xl` | KPI values |

Weights: 400 for body, 500 for nav and controls, 600 for labels and card titles, 700 for
page titles and KPI values. Use uppercase only for micro-labels (`--text-xs`,
`--tracking-wide`), never for buttons or headings.

## Radius and z-index

- Radius: 2–6px → `--radius-sm`, 8–10px → `--radius-md`, 12px or more → `--radius-lg`,
  `50%` or `9999px` → `--radius-full`. Small chart-bar corner radii can stay as literals.
- z-index: map to the ladder in tokens.css.
  - Local stacking inside a component (a sticky table head, a badge over an icon) →
    `--z-raised` or `--z-sticky`.
  - Menus and popovers → `--z-dropdown`.
  - Modals → `--z-modal`.
  - Toasts → `--z-toast`.

  Page content must stay below `--z-subheader` (800), so it scrolls under the shell bars.
  The topbar and subheader are stacking contexts: a popover inside them can never rise above
  the bar's own level. A modal opened from a component in a bar must use
  `<Teleport to="body">` or be rendered in App.vue outside `<AppShell>`.

## Component patterns

All of these classes exist in `templates/base.css`. Prefer them over per-view
re-implementations, and delete the duplicated scoped CSS when a view adopts one.

### Page header (every view)

```html
<div class="page-header">
  <div>
    <h1>Inventory</h1>
    <p>Stock levels across all warehouses</p>
  </div>
  <div class="page-actions">
    <button class="btn btn-secondary">Export</button>
    <button class="btn btn-primary">Add item</button>
  </div>
</div>
```

Each view owns exactly one `<h1>`. The topbar title is not a heading. If views currently use
`<h2>` as their page title, promoting it to `<h1>` is a safe template change. base.css styles
both.

### KPI row

`.stats-grid` > `.stat-card` > `.stat-label` + `.stat-value`, with an optional trend line in
`--text-xs` and a status color. Use 3–5 cards per row. They wrap automatically.

### Cards

`.card` > `.card-header` (`.card-title` + optional `.card-subtitle`, actions on the right) +
body. Use `.grid-2` for side-by-side panels, which stack below 1280px. Don't nest cards
inside cards; use `--color-surface-sunken` blocks instead.

### Tables

- Put the table inside `.card` > `.table-container`. Add `table-flush` for edge-to-edge rows.
- Header cells are uppercase `--text-xs` muted. Cells are `--text-sm`.
- Right-align numeric columns with `.num`.
- Put status in a `.badge`, not in colored text.
- Keep row hover. Add no zebra stripes on top of hover.

### Badges

`.badge.success|warning|danger|info|neutral`. Map app-specific variants (e.g. `high`,
`decreasing`, `backordered`) onto these five tones with aliases in base.css. Don't create new
color pairs.

### Buttons

- `.btn` + exactly one of `.btn-primary` / `.btn-secondary` / `.btn-ghost` / `.btn-danger`.
- Use at most one primary button per view region.
- Icon-only buttons need an `aria-label`.

### Forms and filters

- Use `.form-field` > `.form-label` + `.input` / `.select`.
- Filter bars are horizontal rows of compact `.form-field`s with `gap: var(--space-4)`.
  Place a reset action as `.btn-ghost` at the end.
- Wrap filter rows with `flex-wrap: wrap` so they degrade on narrow screens.

### Modals

```css
.modal-overlay { position: fixed; inset: 0; z-index: var(--z-modal); background: var(--color-overlay);
                 display: flex; align-items: center; justify-content: center; padding: var(--space-4); }
.modal        { width: min(640px, 100%); max-height: calc(100vh - var(--space-8)); display: flex;
                flex-direction: column; background: var(--color-surface); border-radius: var(--radius-lg);
                box-shadow: var(--shadow-lg); overflow: hidden; }
.modal-header { display: flex; align-items: center; justify-content: space-between; gap: var(--space-4);
                padding: var(--space-5) var(--space-6); border-bottom: 1px solid var(--color-border); }
.modal-header h2 { font-size: var(--text-xl); }
.modal-body   { padding: var(--space-6); overflow-y: auto; }
.modal-footer { display: flex; justify-content: flex-end; gap: var(--space-2);
                padding: var(--space-4) var(--space-6); border-top: 1px solid var(--color-border); }
```

Restyle existing modals toward this structure in place, keeping their class names, props,
and emits. Don't merge modals into a new shared component during a redesign.

### Dropdown menus

Use a `--color-surface` background, a 1px `--color-border`, `--radius-md`, `--shadow-md`,
and `--z-dropdown`. Items are `--space-2` × `--space-3` at `--text-sm`, with a
`--color-surface-muted` hover. In the topbar, open downward and right-aligned (`right: 0`).
In the sidebar footer, open upward (`bottom: 100%`).

### Loading, empty, and error states

- Use `.loading`, `.empty-state` (title + one line + optional action), and `.error`.
- Every data view needs all three states.
- Keep the states inside the card that would hold the data, so the layout doesn't jump.
