<!--
  Destination: src/components/layout/AppSidebar.vue
  Usage: Rendered by AppShell, but can be used alone. Pass `items` as
  [{ id, to, label, icon, exact?, section?, badge? }] with already-translated labels; consecutive
  items sharing a `section` form a labelled group. Slots: `brand` and `footer`, both receive
  `{ collapsed }` (show a monogram when collapsed; it is only true in the desktop rail, never in the
  mobile drawer). Requires vue-router, NavIcon.vue, tokens.css, base.css (border-box reset) and the
  useSidebar composable. Set `exact: true` on the "/" item so it is not active everywhere.
-->
<script setup>
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { useRoute } from 'vue-router'
import NavIcon from './NavIcon.vue'
import { useSidebar, DRAWER_BREAKPOINT } from '../../composables/useSidebar'

const props = defineProps({
  items: { type: Array, required: true },
  ariaLabel: { type: String, default: 'Main navigation' },
  collapseLabel: { type: String, default: 'Collapse sidebar' },
  expandLabel: { type: String, default: 'Expand sidebar' },
  closeLabel: { type: String, default: 'Close navigation' }
})

const route = useRoute()
const { collapsed, mobileOpen, toggleCollapsed, closeMobile } = useSidebar()
const navRef = ref(null)

// `collapsed` is a persisted preference, but the rail only exists on desktop: in the mobile
// drawer the sidebar is always full width. Slots and tooltips use this effective state so a
// stored preference never shrinks the drawer's brand or adds redundant tooltips on mobile.
const isDesktop = ref(true)
let desktopQuery = null
const syncDesktop = () => {
  isDesktop.value = desktopQuery.matches
}
const railCollapsed = computed(() => collapsed.value && isDesktop.value)

// Group consecutive items that share the same `section` value, preserving order.
// Items without a section form an unlabeled group.
const groups = computed(() => {
  const result = []
  for (const item of props.items) {
    const section = item.section || ''
    const last = result[result.length - 1]
    if (last && last.section === section) {
      last.items.push(item)
    } else {
      // Key on the first item's id: unique and stable (a section name may repeat non-consecutively).
      result.push({ key: item.id, section, items: [item] })
    }
  }
  return result
})

// Navigating closes the drawer.
watch(() => route.fullPath, () => closeMobile())

// Opening moves focus into the drawer so keyboard users land on the nav.
// Closing (Esc, close button, backdrop, nav click) hands focus back to the topbar hamburger
// when it was inside the drawer or got dropped to <body>; otherwise it would fall onto a
// hidden link or be lost. The hamburger lives in AppShell's .app-main, which is `inert`
// while the drawer is open, so focus it only after the DOM update removes `inert`.
watch(mobileOpen, async (open) => {
  if (open) {
    await nextTick()
    navRef.value?.querySelector('a')?.focus()
    return
  }
  const active = document.activeElement
  const returnFocus = !active || active === document.body || !!active.closest('#app-sidebar')
  await nextTick()
  if (returnFocus) document.getElementById('sidebar-toggle')?.focus()
})

const onKeydown = (event) => {
  if (event.key === 'Escape' && mobileOpen.value) closeMobile()
}

onMounted(() => {
  document.addEventListener('keydown', onKeydown)
  desktopQuery = window.matchMedia('(min-width: ' + DRAWER_BREAKPOINT + 'px)')
  syncDesktop()
  desktopQuery.addEventListener('change', syncDesktop)
})

onBeforeUnmount(() => {
  document.removeEventListener('keydown', onKeydown)
  desktopQuery?.removeEventListener('change', syncDesktop)
})
</script>

<template>
  <aside
    id="app-sidebar"
    class="sidebar"
    :class="{ 'is-collapsed': collapsed, 'is-mobile-open': mobileOpen }"
  >
    <div class="sidebar-header">
      <div class="sidebar-brand">
        <slot name="brand" :collapsed="railCollapsed" />
      </div>
      <button type="button" class="sidebar-close" :aria-label="closeLabel" @click="closeMobile">
        <NavIcon name="close" />
      </button>
    </div>

    <nav ref="navRef" class="sidebar-nav" :aria-label="ariaLabel">
      <div v-for="group in groups" :key="group.key" class="sidebar-section">
        <p v-if="group.section" class="sidebar-section-label">
          <span class="sidebar-section-text">{{ group.section }}</span>
        </p>
        <ul role="list" class="sidebar-list">
          <li v-for="item in group.items" :key="item.id">
            <router-link
              :to="item.to"
              custom
              v-slot="{ href, navigate, isActive, isExactActive }"
            >
              <!-- Without the exact check, a '/' item would be active on every route. -->
              <a
                :href="href"
                class="sidebar-link"
                :class="{ 'is-active': item.exact ? isExactActive : isActive }"
                :aria-current="(item.exact ? isExactActive : isActive) ? 'page' : undefined"
                :title="railCollapsed ? item.label : undefined"
                @click="navigate"
              >
                <NavIcon :name="item.icon" />
                <span class="sidebar-link-label">{{ item.label }}</span>
                <span v-if="item.badge !== undefined && item.badge !== null" class="sidebar-badge">
                  {{ item.badge }}
                </span>
              </a>
            </router-link>
          </li>
        </ul>
      </div>
    </nav>

    <div class="sidebar-footer">
      <slot name="footer" :collapsed="railCollapsed" />
      <button
        type="button"
        class="sidebar-link sidebar-toggle"
        aria-controls="app-sidebar"
        :aria-expanded="!collapsed"
        :aria-label="collapsed ? expandLabel : collapseLabel"
        :title="collapsed ? expandLabel : undefined"
        @click="toggleCollapsed"
      >
        <NavIcon :name="collapsed ? 'chevrons-right' : 'chevrons-left'" />
        <span class="sidebar-link-label">{{ collapseLabel }}</span>
      </button>
    </div>
  </aside>
</template>

<style scoped>
.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  height: 100dvh;
  width: var(--sidebar-width);
  display: flex;
  flex-direction: column;
  background: var(--sidebar-bg);
  border-right: 1px solid var(--sidebar-border);
  z-index: var(--z-sidebar);
  transition: width var(--duration-base) var(--ease-standard);
  font-family: var(--font-sans);
}

.sidebar-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: var(--space-2);
  height: var(--topbar-height);
  flex-shrink: 0;
  padding: 0 var(--space-4);
  border-bottom: 1px solid var(--sidebar-border);
  color: var(--sidebar-brand-text);
}

.sidebar-brand {
  min-width: 0;
  flex: 1;
  display: flex;
  align-items: center;
}

/* Hidden on desktop; shown in drawer mode (see media query below). */
.sidebar-close {
  display: none;
  align-items: center;
  justify-content: center;
  width: var(--space-10);
  height: var(--space-10);
  padding: 0;
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--sidebar-text);
  cursor: pointer;
  transition: background var(--duration-fast), color var(--duration-fast);
}

.sidebar-close:hover {
  background: var(--sidebar-item-hover-bg);
  color: var(--sidebar-text-hover);
}

.sidebar-close:focus-visible {
  outline: 2px solid var(--sidebar-indicator);
  outline-offset: 2px;
}

.sidebar-nav {
  flex: 1;
  overflow-y: auto;
  padding: var(--space-4) var(--space-3);
}

.sidebar-section + .sidebar-section {
  margin-top: var(--space-4);
}

.sidebar-section-label {
  margin: 0;
  padding: var(--space-2) var(--space-3);
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
  text-transform: uppercase;
  letter-spacing: var(--tracking-wide);
  color: var(--sidebar-section-label);
}

.sidebar-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-1);
}

.sidebar-link {
  position: relative;
  display: flex;
  align-items: center;
  gap: var(--space-3);
  width: 100%;
  min-height: var(--space-10);
  padding: 0 var(--space-3);
  border: 0;
  border-radius: var(--radius-md);
  background: transparent;
  color: var(--sidebar-text);
  font-family: inherit;
  font-size: var(--text-sm);
  font-weight: var(--weight-medium);
  text-decoration: none;
  text-align: left;
  cursor: pointer;
  transition: background var(--duration-fast), color var(--duration-fast);
}

.sidebar-link:hover {
  background: var(--sidebar-item-hover-bg);
  color: var(--sidebar-text-hover);
}

.sidebar-link.is-active {
  background: var(--sidebar-item-active-bg);
  color: var(--sidebar-text-active);
}

/* Active indicator bar, pulled out to the sidebar's inner edge. */
.sidebar-link.is-active::before {
  content: '';
  position: absolute;
  left: calc(-1 * var(--space-3));
  top: var(--space-2);
  bottom: var(--space-2);
  width: 3px;
  border-radius: 0 var(--radius-full) var(--radius-full) 0;
  background: var(--sidebar-indicator);
}

.sidebar-link:focus-visible {
  outline: 2px solid var(--sidebar-indicator);
  outline-offset: 2px;
}

.sidebar-link-label {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.sidebar-badge {
  margin-left: auto;
  padding: 0 var(--space-2);
  border-radius: var(--radius-full);
  background: var(--sidebar-item-active-bg);
  color: var(--sidebar-text-active);
  font-size: var(--text-xs);
  font-weight: var(--weight-semibold);
  line-height: var(--space-5);
}

.sidebar-footer {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: var(--space-2);
  padding: var(--space-3);
  border-top: 1px solid var(--sidebar-border);
}

/* Collapsed rail: desktop only, because the mobile drawer always shows labels. */
@media (min-width: 1024px) {
  .sidebar.is-collapsed {
    width: var(--sidebar-width-collapsed);
  }

  .sidebar.is-collapsed .sidebar-header {
    justify-content: center;
    padding: 0 var(--space-2);
  }

  .sidebar.is-collapsed .sidebar-brand {
    flex: 0 1 auto;
    justify-content: center;
  }

  .sidebar.is-collapsed .sidebar-link {
    justify-content: center;
    padding: 0;
  }

  /* Visually hidden but still announced: display:none would drop the accessible name. */
  .sidebar.is-collapsed .sidebar-link-label,
  .sidebar.is-collapsed .sidebar-badge,
  .sidebar.is-collapsed .sidebar-section-text {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  }

  /* Section headings collapse into a thin divider. */
  .sidebar.is-collapsed .sidebar-section-label {
    height: 1px;
    padding: 0;
    margin: var(--space-2) var(--space-3);
    background: var(--sidebar-border);
  }
}

/* Drawer mode: the sidebar is off-canvas until opened. */
@media (max-width: 1023px) {
  .sidebar {
    position: fixed;
    inset: 0 auto 0 0;
    width: var(--sidebar-width);
    z-index: var(--z-drawer);
    transform: translateX(-100%);
    /* Delay hiding until the slide-out finishes so offscreen links leave the tab order. */
    visibility: hidden;
    transition:
      transform var(--duration-base) var(--ease-standard),
      visibility 0s linear var(--duration-base);
  }

  .sidebar.is-mobile-open {
    transform: none;
    visibility: visible;
    box-shadow: var(--shadow-lg);
    transition:
      transform var(--duration-base) var(--ease-standard),
      visibility 0s linear 0s;
  }

  .sidebar-toggle {
    display: none;
  }

  .sidebar-close {
    display: inline-flex;
  }
}
</style>
