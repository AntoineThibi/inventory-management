# Layout: the sidebar app shell and how to migrate a top nav into it

Read this before Phase 3.

## Anatomy

```
┌──────────────┬──────────────────────────────────────────────────────┐
│ [M] Brand    │ ☰ Page title / breadcrumb          [lang] [profile]  │ ← topbar (64px, sticky)
├──────────────┼──────────────────────────────────────────────────────┤
│ SECTION      │ [ filter ] [ filter ] [ filter ]           Reset     │ ← subheader slot (sticky under topbar)
│ ▌ Overview   ├──────────────────────────────────────────────────────┤
│   Inventory  │  h1 Page title                          [Actions]    │
│   Orders     │  description                                         │
│ SECTION      │  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐                 │ ← content (max 1440px, centered)
│   Finance    │  │ KPI  │ │ KPI  │ │ KPI  │ │ KPI  │                 │
│   Reports    │  └──────┘ └──────┘ └──────┘ └──────┘                 │
│              │  ┌─────────────────────┐ ┌─────────────────────┐     │
│              │  │ card                │ │ card                │     │
├──────────────┤  └─────────────────────┘ └─────────────────────┘     │
│ « Collapse   │                                                      │
└──────────────┴──────────────────────────────────────────────────────┘
  248px (72px collapsed), sticky, full height
```

The components are in `templates/`:

| File | Role |
| --- | --- |
| `AppShell.vue` | Grid layout, topbar, subheader, skip link, mobile backdrop, scroll lock |
| `AppSidebar.vue` | Brand, grouped nav, active state, collapse toggle, drawer behavior |
| `NavIcon.vue` | Dependency-free outline icons that inherit `currentColor` |
| `useSidebar.js` | Shared `collapsed` (persisted) and `mobileOpen` state |

## Responsive behavior

| Viewport | Sidebar | Topbar | Content |
| --- | --- | --- | --- |
| ≥ 1280px | full (248px), or a 72px rail if the user collapsed it | title + actions | 2-column card grids |
| 1024–1279px | same | same | `.grid-2` stacks to one column |
| 768–1023px | hidden; off-canvas drawer opened by ☰ | ☰ + title + actions | single column |
| < 768px | drawer | 56px tall; hide low-priority text labels in actions | 16px gutters; KPI cards stack |

The drawer:
- closes on Esc, a backdrop click, or a route change;
- locks body scroll while it is open;
- is removed from the tab order while it is closed.

The collapsed preference applies only at ≥ 1024px.

## Placement map: where every top-nav element goes

Before editing, list every element of the current header and give it a destination. Nothing
may be dropped silently.

| Old header element | New location |
| --- | --- |
| Logo / app name / subtitle | `#brand` slot. Show a monogram tile when `collapsed`. The subtitle can go, or show as `--text-xs` under the name. |
| Primary nav links | `items` prop. Keep the order, labels, and targets. |
| Secondary links (Settings, Help, Docs) | the end of `items` under their own section, or the `#sidebar-footer` slot |
| Search | `#topbar-start` slot, which replaces the title, or the start of `#topbar-actions` |
| Language switcher, notifications, theme toggle | `#topbar-actions` |
| User / profile menu | `#topbar-actions`, rightmost (default). Alternative: `#sidebar-footer`, but then its dropdown must open upward. |
| Global filter bar / sub-nav under the header | `#subheader` slot |
| App-level modals and toasts | outside `<AppShell>`, as siblings in App.vue's template |

## Building `items`

```js
// computed, so labels re-translate when the locale changes
const navItems = computed(() => [
  { id: 'overview',  to: '/',          label: t('nav.overview'),  icon: 'dashboard', exact: true, section: t('nav.sections.operations') },
  { id: 'inventory', to: '/inventory', label: t('nav.inventory'), icon: 'inventory', section: t('nav.sections.operations') },
  { id: 'orders',    to: '/orders',    label: t('nav.orders'),    icon: 'orders',    section: t('nav.sections.operations') },
  { id: 'finance',   to: '/spending',  label: t('nav.finance'),   icon: 'finance',   section: t('nav.sections.analytics') },
  { id: 'demand',    to: '/demand',    label: t('nav.demand'),    icon: 'forecast',  section: t('nav.sections.analytics') },
  { id: 'reports',   to: '/reports',   label: t('nav.reports'),   icon: 'reports',   section: t('nav.sections.analytics') }
])
```

- **`exact: true`** on the root route. Without it, `/` is active everywhere. Preserve any other
  special active logic the old nav had, such as prefix matching for nested routes.
- **Sections:** with 5 or fewer items, use no sections. With more, group by user task: for example
  *Operations* (day-to-day work), *Analytics* (reports, forecasts, finance), and *Admin*
  (settings, users). Never make a section with a single item.
- **Icons:** pick by meaning. Typical mapping:
  - home / overview → `dashboard`
  - stock / products → `inventory`
  - orders / tasks / backlog → `orders`
  - money / spending / billing → `finance`
  - forecast / trends / demand → `forecast`
  - reports / analytics → `reports`
  - people → `users`
  - schedule → `calendar`
  - preferences → `settings`

  To add an icon, add paths to `NavIcon.vue`. Don't add an icon library.
- **i18n:** if the app translates its UI, every label goes through the translator. Add new keys
  (section names, shell aria labels, and any nav label that was hardcoded) to **every** locale
  file. Hardcoded labels in the old nav are a common gap; fix them.

## Page title in the topbar

Set the title from route meta so views don't need to know about the shell:

```js
// router
{ path: '/inventory', component: Inventory, meta: { titleKey: 'nav.inventory' } }

// App.vue
const route = useRoute()
const pageTitle = computed(() =>
  route.meta.titleKey ? t(route.meta.titleKey) : (route.meta.title ?? '')
)
```

If the views already render a prominent `h1` with the same text, you can pass a section name
or breadcrumb instead (for example "Analytics / Finance"), or leave `title` empty. Don't
render the same text twice in large type.

## Reference App.vue (script setup)

Match the host project's SFC style. If its convention is `export default { setup() { … } }`,
port this to that form.

```vue
<script setup>
import { computed, ref } from 'vue'
import { useRoute } from 'vue-router'
import AppShell from './components/layout/AppShell.vue'
import FilterBar from './components/FilterBar.vue'
import ProfileMenu from './components/ProfileMenu.vue'
import { useI18n } from './composables/useI18n'

const { t } = useI18n()
const route = useRoute()
const navItems = computed(() => [/* see "Building items" */])
const pageTitle = computed(() => (route.meta.titleKey ? t(route.meta.titleKey) : ''))
const showProfile = ref(false)
</script>

<template>
  <AppShell
    :items="navItems"
    :title="pageTitle"
    :nav-label="t('shell.navLabel')"
    :menu-label="t('shell.openMenu')"
    :skip-link-label="t('shell.skipToContent')"
  >
    <template #brand="{ collapsed }">
      <div class="brand">
        <span class="brand-mark" aria-hidden="true">AC</span>
        <span v-if="!collapsed" class="brand-name">{{ t('nav.companyName') }}</span>
      </div>
    </template>

    <template #topbar-actions>
      <ProfileMenu @show-profile-details="showProfile = true" />
    </template>

    <template #subheader>
      <FilterBar />
    </template>

    <router-view />
  </AppShell>

  <!-- App-level overlays stay outside the shell so they cover the sidebar too. -->
  <ProfileDetailsModal :is-open="showProfile" @close="showProfile = false" />
</template>

<style scoped>
.brand { display: flex; align-items: center; gap: var(--space-3); min-width: 0; }
.brand-mark {
  display: inline-grid; place-items: center; flex-shrink: 0;
  width: var(--space-8); height: var(--space-8); border-radius: var(--radius-md);
  background: var(--color-primary); color: var(--color-primary-contrast);
  font-size: var(--text-xs); font-weight: var(--weight-bold);
}
.brand-name {
  color: var(--sidebar-brand-text); font-size: var(--text-sm); font-weight: var(--weight-semibold);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}
</style>
```

Every event handler, prop, and `v-model` that the old App.vue wired up must still be wired
up afterwards. Diff the old and new templates and check them one by one.

## Removing the old header

1. Delete the old header markup and every style that only it used: `.top-nav`,
   `.nav-container`, `.nav-tabs`, `.logo`, and similar. Grep for each class before deleting,
   in case a view reuses it.
2. Move App.vue's global (unscoped) styles into `src/styles/base.css`, re-expressed with
   tokens. App.vue keeps only scoped styles for its slot content.
3. If the project's docs (CLAUDE.md, README) name a file as "global styles", update that line
   to point at `src/styles/`.

## Fixing code coupled to the old header

`audit-ui.mjs` lists these under "Header-coupled offsets". Fix every entry.

| Pattern | Fix |
| --- | --- |
| A component rendered inside `#subheader` has its own `position: sticky; top: <header height>` | Remove its positioning, z-index, full-width background, outer padding and max-width container. The `.app-subheader` wrapper is sticky now, and it supplies `--content-padding-x` and the content max-width so the bar lines up with the page. |
| A component rendered inside `#subheader` lays out with a fixed grid or a no-wrap row | Make it wrap: `display: flex; flex-wrap: wrap` or `repeat(auto-fit, minmax(160px, 1fr))`, with controls going full width below 768px. The subheader now spans only the content column, 248px narrower than the old full-width header bar. A filter row that used to fit can overflow on laptops and always overflows on phones. |
| Another sticky element uses `top: <header height>` | `top: var(--topbar-height)`, or add the subheader height if it sits below the subheader |
| `height: calc(100vh - <header height>)` | `calc(100vh - var(--topbar-height))` |
| `padding-top` / `margin-top` on main / body that clears a fixed header | Delete it. The topbar is sticky and in flow. |
| A component with `max-width` + `margin: 0 auto` that duplicated the old header container | Drop the max-width. `.app-content-inner` already constrains the width. |
| A header dropdown with a literal z-index | `z-index: var(--z-dropdown)`. Inside the topbar it is still capped at `--z-topbar`, because the bar is a stacking context. That level is above all page content, which is enough. |
| A modal overlay with a literal z-index | `z-index: var(--z-modal)` |
| A modal opened by a component that renders inside the topbar or subheader | Wrap the modal in `<Teleport to="body">`, or lift it into App.vue outside `<AppShell>`. Otherwise it's capped at the bar's level and the mobile drawer can cover it. |
| An in-page element with `z-index` of 800 or more | Lower it below `--z-subheader`, or it will paint over the sticky bars while scrolling. |

## Theming the sidebar

- **Dark slate (default):** this reads well next to dense data views.
- **Light:** to switch, replace the `--sidebar-*` block in tokens.css with the commented
  light block. No component changes are needed.
- **Brand accent:** change `--color-primary*` and `--sidebar-indicator` together.
