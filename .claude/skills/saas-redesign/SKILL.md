---
name: saas-redesign
description: Redesign a Vue 3 application's UI into a modern SaaS-style interface. Replaces the top navigation bar with a collapsible left sidebar (off-canvas drawer on mobile), introduces design tokens with a 4px spacing scale, and restyles pages, cards, tables, forms and modals for a consistent, polished look without changing behavior. Use when asked to modernize or restyle a Vue app, move a top nav to a sidebar, make the UI look more professional or "SaaS-like", or fix inconsistent spacing and colors.
argument-hint: "[--sidebar=dark|light] [--accent=#hex] [--scope=shell|full]"
---

# SaaS redesign for Vue 3

This skill turns a Vue 3 + vue-router app into a sidebar-based SaaS layout with a token-driven
design system. The skill directory (the folder containing this file) provides:

| Path | What it is |
| --- | --- |
| `scripts/audit-ui.mjs` | Dependency-free audit. Run it before and after; it reports the layout, header-coupled offsets, literals, z-index and hotspots. |
| `templates/tokens.css`, `templates/base.css` | Design tokens and shared component styles (page header, cards, KPIs, tables, badges, buttons, forms, states) |
| `templates/AppShell.vue`, `AppSidebar.vue`, `NavIcon.vue`, `useSidebar.js` | The layout kit: sidebar, topbar, mobile drawer, collapse state, icons |
| `references/layout.md` | Shell anatomy, the placement map, the App.vue rewrite, fixing header-coupled code. Read before Phase 3. |
| `references/design-system.md` | The literal → token mapping, spacing/type rules, component patterns. Read before Phase 4. |
| `references/qa-checklist.md` | The verification protocol. Run all of it in Phase 5. |

Arguments, if any: `$ARGUMENTS`. Defaults:

- `--sidebar=dark`
- `--accent`: the app's current primary color (the most-used saturated color in the audit), otherwise the token default
- `--scope=full`. `shell` stops after Phase 3.

Don't stop to ask about options that have defaults. State the choices in the final report.

## Guardrails

1. **Change visuals only.** Leave alone:
   - data fetching, API clients, stores and composables (other than the new `useSidebar.js`)
   - props, emits and `v-model` contracts
   - route paths
   - existing i18n values

   Adding i18n keys is allowed; add them to every locale. Template edits are limited to
   structure and classes, and every binding and handler must survive.
2. **Keep class names working.** Global classes that views rely on (`.card`, `.badge.*`, …) keep
   their names and get restyled. Don't rename or merge components during a redesign.
3. **Add no new dependencies.** No UI kits, icon packs, Tailwind or CSS frameworks unless the
   user asks for them.
4. **Follow the project's rules first.** Read CLAUDE.md and the docs, then apply them:
   - required subagents (e.g. "delegate .vue edits to vue-expert")
   - no-emoji rules
   - comment conventions
   - SFC style (`<script setup>` vs `setup()`)
   - file locations

   If the docs name a global-styles file, update them when that location moves.
5. **Work on a branch and commit per phase** so each phase can be reviewed and reverted.
6. **Meet the accessibility floor.** WCAG AA contrast, visible focus, a keyboard-reachable
   nav, `aria-current`, and a skip link. The templates already meet this; keep it that way.

## Phase 0: Preflight

1. Locate:
   - `package.json` (check for `vue@3` and `vue-router@4`)
   - the src directory
   - the entry file (`main.js/ts`)
   - `App.vue`
   - the router config
   - the locale files, if any
2. Stop and ask the user if there is no vue-router: the shell's nav relies on `router-link`.
3. Check `git status`. If there are unrelated changes, work around them. Never stash or
   discard the user's work. Create a branch such as `saas-redesign`.
4. Find out how to run the app (a start skill/command, or the README) and how to drive a
   browser (Playwright MCP if configured). You need both in Phases 1 and 5.

## Phase 1: Audit (baseline)

1. Run `node <skill-dir>/scripts/audit-ui.mjs <srcDir> --out <tmp>/ui-audit-before.md` and read
   the report. Use a job or temp directory, not the repo.
2. Read `App.vue`, every component rendered in the header, and the global styles.
3. If the app runs, take a baseline screenshot of every route at 1440px and 390px. Record the
   console errors and Vue warnings each route already produces, and whether each route already
   scrolls horizontally at 390px. Pre-existing problems go in the final report; they are not
   regressions caused by the redesign.
4. Write the **placement map** described in `references/layout.md`. Every element of the old
   header (brand, each nav link with its label source and active logic, utilities, sub-bars,
   app-level modals) gets a destination in the new shell. Nothing is dropped.
5. If the audit already reports `Layout: sidebar`, skip the shell work in Phase 3 and only
   polish the existing sidebar against the templates.

## Phase 2: Foundations

1. Copy `templates/tokens.css` and `templates/base.css` to `src/styles/`. Import both at the top
   of the entry file, before the app is created, so components' scoped styles override them.
2. Apply the options:
   - **Accent:** set `--color-primary`, `-hover` (≈10% darker), `-soft` (a very light tint) and
     `--sidebar-indicator`. Check that `--color-primary-contrast` on `--color-primary` is
     at least 4.5:1.
   - **Light sidebar:** swap in the commented light block.
3. Port every global (unscoped) rule from `App.vue` or old global CSS into `base.css`.
   - Keep the class names, re-express the values with tokens, and alias app-specific badge
     variants onto the five status tones.
   - Then delete the originals, and delete the base.css classes the app will not use.
4. Build. The app should look nearly the same, with slightly tidier rhythm.
5. Commit: "Add design tokens and base styles".

## Phase 3: App shell

Read `references/layout.md` first.

1. Copy `useSidebar.js` → `src/composables/`. Copy `AppShell.vue`, `AppSidebar.vue` and
   `NavIcon.vue` → `src/components/layout/`. Fix the import paths if the project's layout
   differs. Convert the script style only if project rules require it.
2. Rewrite `App.vue` around `<AppShell>`, following the placement map:
   - a computed `navItems`, translated if the app uses i18n, with `exact: true` on `/`
   - the brand slot with a monogram for the collapsed rail
   - utilities in `#topbar-actions`
   - global filters in `#subheader`
   - app-level modals as siblings outside the shell
   - a page title from route `meta`

   Add the shell's aria-label strings and any new nav keys to every locale.
3. Fix every **header-coupled offset** in the audit.
   - Components moved into `#subheader` lose their own sticky positioning and container width.
   - Their content must wrap, because the subheader is narrower than the old full-width bar.
   - Move every z-index onto the ladder (`--z-*`).
4. Delete the old header markup and styles. Grep each removed class first.
5. Build, run the app, and smoke-test: each route loads, the active item is correct, the
   collapse toggle works, and the drawer opens at 390px.
6. Commit: "Replace top navigation with sidebar app shell".

## Phase 4: Restyle pass (`--scope=full`)

Read `references/design-system.md` first.

1. **Order.** Start with shared components: the filter bar, menus and modals. Then do views in
   the audit's hotspot order. Do the home or dashboard view first, because it sets the pattern
   for the rest.
2. **Per file:**
   - Replace color literals using the mapping table. Chart palettes may stay as literals if
     they're consistent; otherwise centralize them.
   - Snap spacing to the scale, and font sizes, radii, shadows and z-index to tokens.
   - Adopt the shared patterns: page header with `h1`, KPI row, cards, tables, badges,
     buttons, form fields, and loading/empty/error states. Delete scoped CSS that duplicates
     `base.css`.
   - Replace fixed multi-column grids with `minmax`/`auto-fit` or the `.grid-2` pattern, so
     nothing scrolls horizontally at 390px. Tables scroll inside `.table-container` only.
3. **Batches.** Work in batches of 2–4 files. After each batch, build, re-run the audit, and
   take a quick screenshot.
   - If the project requires a specialist subagent for `.vue` edits, give it one batch at a time.
     Name the files and point it to `references/design-system.md` and these guardrails. Then
     review the diff it returns.
   - Batches that touch disjoint files can run in parallel.
4. Commit per batch: "Restyle <area> with design tokens".

## Phase 5: Verify

1. Run the full checklist in `references/qa-checklist.md`: build, before/after audit targets,
   visual pass at five widths, navigation, drawer, layering, unchanged behavior, accessibility.
2. Fix the failures and re-run the affected checks. Don't claim a check passed if you didn't
   run it.
3. Run the project's code-review agent or process on the full diff. Address real findings.

## Phase 6: Report

End with:

- **The scorecard.** Before and after audit numbers side by side: layout, color literals,
  off-scale spacing, z-index literals, header-coupled offsets, media queries.
- **The choices made.** Sidebar theme, accent color, sections and icon mapping, where each
  old header element went.
- **Screenshots.** Paths for 1440px and 390px, before and after.
- **Gaps.** Checks that couldn't run and why. Remaining literals with their justification.
  Suggested follow-ups, such as dark mode, which the tokens make straightforward.
- **The branch name and commits.**

## Definition of done

- The navigation is a left sidebar. It collapses to a rail on desktop and becomes a drawer
  below 1024px.
- Every view uses the shared page header, card, table, badge and button patterns, with
  spacing on the 4px scale.
- The after-audit meets the targets in the QA checklist.
- The build passes, there are no console errors, and all pre-existing behavior works.
