/**
 * useSidebar — shared layout state for the SaaS app shell.
 *
 * Copy to src/composables/useSidebar.js.
 *
 * Two independent pieces of state:
 * - `collapsed`  (desktop >= 1024px): icon-only rail vs. full sidebar. Persisted per browser.
 * - `mobileOpen` (below 1024px): off-canvas drawer visibility. Never persisted.
 *
 * State lives at module scope so the sidebar, the topbar menu button and any view
 * share one instance (same pattern as a global filters composable).
 */
import { ref, watch } from 'vue'

const STORAGE_KEY = 'app.sidebar.collapsed'
export const DRAWER_BREAKPOINT = 1024 // px — keep in sync with the @media rules in AppShell/AppSidebar

// localStorage can throw (private mode, blocked storage, SSR) — treat it as optional.
const readCollapsed = () => {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(STORAGE_KEY) === '1'
  } catch {
    return false
  }
}

const collapsed = ref(readCollapsed())
const mobileOpen = ref(false)

watch(collapsed, (value) => {
  try {
    window.localStorage.setItem(STORAGE_KEY, value ? '1' : '0')
  } catch {
    /* storage unavailable — collapse state just won't persist */
  }
})

export function useSidebar() {
  const toggleCollapsed = () => {
    collapsed.value = !collapsed.value
  }

  const openMobile = () => {
    mobileOpen.value = true
  }

  const closeMobile = () => {
    mobileOpen.value = false
  }

  const toggleMobile = () => {
    mobileOpen.value = !mobileOpen.value
  }

  return {
    collapsed,
    mobileOpen,
    toggleCollapsed,
    openMobile,
    closeMobile,
    toggleMobile
  }
}
