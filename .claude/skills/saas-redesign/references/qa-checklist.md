# QA checklist (Phase 5)

Run every section. Record a result for each item: pass, fail (with the fix), or n/a (with
the reason). Use the project's browser tool (Playwright MCP if configured) against the
running dev server. Use the app's start command or skill. Don't guess ports; read them from
the project's config or docs.

## 1. Build and audit

- [ ] The production build passes (e.g. `npm run build` in the client), with no new warnings.
- [ ] Re-run `node <skill-dir>/scripts/audit-ui.mjs <srcDir> --out <tmp>/ui-audit-after.md`
      and compare it with the baseline:

| Metric | Required |
| --- | --- |
| Layout | `sidebar` |
| Header-coupled offsets | 0 |
| z-index literals | 0 |
| Off-scale spacing | 0 |
| Color literals in styles | at least 90% lower than baseline. Remaining entries are listed and justified, such as chart palettes. |
| Literal font sizes / radii / shadows | 0, or justified one-offs |
| Emojis in templates | 0 |

## 2. Visual pass: every route, five widths

Take screenshots of each route at 1440, 1280, 1024, 768, and 390 px wide. Save them next to
the baseline screenshots and compare.

- [ ] Sidebar visible at 1024px and wider; drawer below.
- [ ] Every page has one page header (`h1` + description) with consistent spacing above
      and below.
- [ ] Card padding, gaps, radii, and borders are identical across views.
- [ ] Equivalent elements look the same on every view: KPI cards, tables, badges, buttons.
- [ ] Nothing overflows horizontally. Run this at each width; it must return `false`:
      `() => document.documentElement.scrollWidth > window.innerWidth`.
      Wide tables may scroll inside `.table-container` only.
- [ ] Long labels truncate with an ellipsis in the sidebar and topbar. Test the longest
      locale if the app is translated.
- [ ] No emojis in the UI.

## 3. Navigation

- [ ] Clicking each sidebar item loads its route, and exactly one item is active.
      This must return 1 on every route:
      `() => document.querySelectorAll('#app-sidebar [aria-current="page"]').length`
- [ ] The root item (`/`) is not active on other routes.
- [ ] Deep-link reload on a non-root route keeps the correct active item.
- [ ] Collapse at 1440px: a 72px rail with icons only. Hovering an icon shows the label
      tooltip. Reload, and the rail stays collapsed. Expand again.
- [ ] Collapsed rail: section headings become dividers and the brand shows its monogram.

## 4. Mobile drawer (390px)

- [ ] ☰ opens the drawer and focus moves to the first nav link.
- [ ] Esc closes the drawer and focus returns to ☰.
- [ ] A backdrop click closes the drawer.
- [ ] Choosing a nav item navigates and closes the drawer.
- [ ] The page behind doesn't scroll while the drawer is open.
- [ ] With the drawer closed, Tab from the top of the page never lands on a hidden
      sidebar link.
- [ ] Resizing from 390 to 1440 with the drawer open: the drawer state resets and the
      page scrolls normally.
- [ ] With the collapse preference saved, the drawer still shows full labels and the full
      brand.

## 5. Layering and stickiness

- [ ] Scroll a long view. The topbar stays pinned, the subheader (filters) pins directly
      under it with no gap or overlap, and the sidebar stays put.
- [ ] Open every modal, including those opened from topbar menus, at 1440px and 390px.
      Each one covers the sidebar, the topbar and the mobile drawer, and its backdrop spans
      the full viewport.
- [ ] Open every topbar dropdown (profile, language, …). Each renders above page content
      and isn't clipped, including at 390px.
- [ ] Sticky table headers and in-page dropdowns still work inside cards.

## 6. Behavior unchanged

- [ ] Every global filter still changes the data on each view that used it.
- [ ] Every action that the old header exposed still works: profile actions, modals,
      language switch.
- [ ] Switching locale (if there is i18n) updates sidebar labels, section names, the topbar
      title, and aria labels.
- [ ] The browser console shows no **new** errors or Vue warnings on any route. Compare with
      the Phase 1 baseline, and list pre-existing ones separately in the report.
- [ ] `git diff --stat` shows no changes to API clients, stores/composables (other than the
      new `useSidebar.js`), routes' paths, or server code.

## 7. Accessibility floor

- [ ] The first Tab shows the "Skip to main content" link. Activating it moves focus to
      `<main>`.
- [ ] Tab order: skip link → sidebar → topbar → filters → content.
- [ ] Every interactive element shows a visible focus ring.
- [ ] Icon-only buttons have an `aria-label`: ☰, close, collapse, and any topbar icons.
- [ ] Text contrast meets WCAG AA. `--color-text-subtle` is used only for placeholders,
      disabled states, or decoration.
- [ ] `prefers-reduced-motion`: emulate it, and transitions become instant.

## 8. Review

- [ ] Run the project's code-review agent or process on the diff.
- [ ] Every non-obvious logic change has a comment (scroll lock, exact matching, offsets).
