<!--
  Destination: src/components/layout/AppShell.vue
  Usage: Wrap the router view in App.vue: <AppShell :items="navItems" :title="pageTitle"><router-view /></AppShell>.
  `items` is forwarded to AppSidebar. Slots: `brand` and `sidebar-footer` (both get `{ collapsed }`),
  `topbar-start` (replaces the title), `topbar-actions` (right side), `subheader` (optional sticky bar
  under the topbar, e.g. global filters), and the default slot for page content. The topbar title is
  a <p>, not a heading, so each page keeps its own <h1>. The subheader wrapper supplies the
  horizontal padding and max-width, so slotted bars should not add their own outer container.
  Components inside the topbar/subheader that open modals must <Teleport to="body"> them (the
  bars are stacking contexts). Requires tokens.css, base.css (border-box reset) and useSidebar.js.
-->
<script setup>
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import AppSidebar from './AppSidebar.vue'
import NavIcon from './NavIcon.vue'
import { useSidebar, DRAWER_BREAKPOINT } from '../../composables/useSidebar'

defineProps({
  items: { type: Array, required: true },
  title: { type: String, default: '' },
  navLabel: { type: String, default: 'Main navigation' },
  menuLabel: { type: String, default: 'Open navigation' },
  skipLinkLabel: { type: String, default: 'Skip to main content' }
})

const { collapsed, mobileOpen, toggleMobile, closeMobile } = useSidebar()
const mainRef = ref(null)

// Focus <main> programmatically instead of following href="#main-content": with hash history
// (/#/route) a fragment link would be read by vue-router as a route change.
const focusMain = () => mainRef.value?.focus()

// Lock page scroll while the drawer is open; restore on close.
watch(mobileOpen, (open) => {
  document.body.style.overflow = open ? 'hidden' : ''
})

// If the viewport grows to desktop size while the drawer is open, close it so the
// scroll lock cannot get stuck (the backdrop and hamburger are hidden at that size).
let mediaQuery = null
const onMediaChange = (event) => {
  if (event.matches) closeMobile()
}

onMounted(() => {
  mediaQuery = window.matchMedia('(min-width: ' + DRAWER_BREAKPOINT + 'px)')
  mediaQuery.addEventListener('change', onMediaChange)
})

onBeforeUnmount(() => {
  mediaQuery?.removeEventListener('change', onMediaChange)
  document.body.style.overflow = ''
})
</script>

<template>
  <div class="app-shell" :class="{ 'is-collapsed': collapsed }">
    <a href="#main-content" class="skip-link" @click.prevent="focusMain">{{ skipLinkLabel }}</a>

    <AppSidebar :items="items" :aria-label="navLabel">
      <template #brand="slotProps">
        <slot name="brand" v-bind="slotProps" />
      </template>
      <template #footer="slotProps">
        <slot name="sidebar-footer" v-bind="slotProps" />
      </template>
    </AppSidebar>

    <Transition name="backdrop-fade">
      <div v-if="mobileOpen" class="app-backdrop" aria-hidden="true" @click="closeMobile" />
    </Transition>

    <!-- While the drawer is open the page behind is inert: not focusable, not clickable,
         hidden from assistive tech — this contains keyboard focus inside the drawer. -->
    <div class="app-main" :inert="mobileOpen">
      <header class="app-topbar">
        <button
          id="sidebar-toggle"
          type="button"
          class="topbar-menu"
          aria-controls="app-sidebar"
          :aria-expanded="mobileOpen ? 'true' : 'false'"
          :aria-label="menuLabel"
          @click="toggleMobile"
        >
          <NavIcon name="menu" />
        </button>
        <div class="topbar-start">
          <slot name="topbar-start">
            <p v-if="title" class="topbar-title">{{ title }}</p>
          </slot>
        </div>
        <div class="topbar-actions">
          <slot name="topbar-actions" />
        </div>
      </header>

      <div v-if="$slots.subheader" class="app-subheader">
        <div class="app-subheader-inner">
          <slot name="subheader" />
        </div>
      </div>

      <main id="main-content" ref="mainRef" class="app-content" tabindex="-1">
        <div class="app-content-inner">
          <slot />
        </div>
      </main>
    </div>
  </div>
</template>

<style scoped>
.app-shell {
  display: grid;
  grid-template-columns: var(--sidebar-width) minmax(0, 1fr);
  min-height: 100vh;
  background: var(--color-bg);
  font-family: var(--font-sans);
  transition: grid-template-columns var(--duration-base) var(--ease-standard);
}

.app-shell.is-collapsed {
  grid-template-columns: var(--sidebar-width-collapsed) minmax(0, 1fr);
}

@media (max-width: 1023px) {
  /* Sidebar is a fixed drawer here, so it takes no grid column. */
  .app-shell,
  .app-shell.is-collapsed {
    grid-template-columns: minmax(0, 1fr);
  }
}

.app-main {
  min-width: 0;
  display: flex;
  flex-direction: column;
  min-height: 100vh;
}

.app-topbar {
  position: sticky;
  top: 0;
  z-index: var(--z-topbar);
  height: var(--topbar-height);
  display: flex;
  align-items: center;
  gap: var(--space-4);
  padding: 0 var(--content-padding-x);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

.topbar-start {
  flex: 1;
  min-width: 0;
}

.topbar-title {
  margin: 0;
  font-size: var(--text-lg);
  font-weight: var(--weight-semibold);
  color: var(--color-text);
  letter-spacing: var(--tracking-tight);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.topbar-actions {
  display: flex;
  align-items: center;
  gap: var(--space-2);
}

.topbar-menu {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  width: var(--space-10);
  height: var(--space-10);
  padding: 0;
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text-muted);
  cursor: pointer;
  transition: background var(--duration-fast), color var(--duration-fast);
}

.topbar-menu:hover {
  background: var(--color-surface-muted);
  color: var(--color-text);
}

/* The soft focus shadow alone is ~1.4:1 on white; the primary border makes focus visible. */
.topbar-menu:focus-visible {
  outline: none;
  border-color: var(--color-primary);
  box-shadow: var(--shadow-focus);
}

@media (min-width: 1024px) {
  .topbar-menu {
    display: none;
  }
}

.app-subheader {
  position: sticky;
  top: var(--topbar-height);
  z-index: var(--z-subheader);
  padding: var(--space-3) var(--content-padding-x);
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
}

/* Same max-width as the content so filters line up with the page below. */
.app-subheader-inner {
  width: 100%;
  max-width: var(--content-max-width);
  margin: 0 auto;
}

.app-content {
  flex: 1;
  padding: var(--content-padding-y) var(--content-padding-x);
}

/* Programmatic focus target for the skip link; no visible ring needed. */
.app-content:focus {
  outline: none;
}

.app-content-inner {
  width: 100%;
  max-width: var(--content-max-width);
  margin: 0 auto;
}

.skip-link {
  position: absolute;
  top: var(--space-2);
  left: var(--space-4);
  z-index: var(--z-toast);
  padding: var(--space-2) var(--space-4);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-primary);
  box-shadow: var(--shadow-md);
  transform: translateY(-200%);
}

.skip-link:focus {
  transform: none;
}

.app-backdrop {
  display: none;
}

@media (max-width: 1023px) {
  .app-backdrop {
    display: block;
    position: fixed;
    inset: 0;
    background: var(--color-overlay);
    z-index: var(--z-drawer-backdrop);
  }
}

.backdrop-fade-enter-active,
.backdrop-fade-leave-active {
  transition: opacity var(--duration-base) var(--ease-standard);
}

.backdrop-fade-enter-from,
.backdrop-fade-leave-to {
  opacity: 0;
}
</style>
