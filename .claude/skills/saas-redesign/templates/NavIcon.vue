<!--
  Destination: src/components/layout/NavIcon.vue
  Usage: <NavIcon name="dashboard" /> renders a 24px-grid outline icon that inherits
  `currentColor`, so color it with CSS on the parent. Optional props: `size` (px, default 20)
  and `strokeWidth` (default 1.75). Unknown names fall back to a plain circle. To add an icon,
  add a `name: [pathD, ...]` entry to ICONS below (keep ~2px padding inside the 24px grid).
-->
<script setup>
import { computed } from 'vue'

const props = defineProps({
  name: { type: String, required: true },
  size: { type: Number, default: 20 },
  strokeWidth: { type: Number, default: 1.75 }
})

// name -> list of SVG path `d` strings. Original geometric outlines on a 24x24 grid.
const ICONS = {
  dashboard: ['M4 4h7v8H4z', 'M13 4h7v4h-7z', 'M13 11h7v9h-7z', 'M4 15h7v5H4z'],
  inventory: ['M3 8l9-5 9 5v9l-9 5-9-5z', 'M3 8l9 5 9-5', 'M12 13v9'],
  orders: ['M6 3h12v18H6z', 'M9 8h6', 'M9 12h6', 'M9 16h4'],
  finance: [
    'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
    'M12 6.5v11',
    'M14.5 9.5h-4a1.75 1.75 0 0 0 0 3.5h3a1.75 1.75 0 0 1 0 3.5h-4'
  ],
  forecast: ['M3 17l6-6 4 4 8-8', 'M15 7h6v6'],
  reports: ['M4 4v16h16', 'M8 16v-4', 'M12 16V8', 'M16 16v-6'],
  settings: ['M4 7h9', 'M17 7h3', 'M13 5v4', 'M4 17h3', 'M11 17h9', 'M7 15v4'],
  users: [
    'M9 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 0 0 0 7z',
    'M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6',
    'M16 4.6a3.5 3.5 0 0 1 0 6.4',
    'M18 14.3c1.8.7 3 2.5 3 4.7'
  ],
  calendar: ['M4 6h16v14H4z', 'M4 10h16', 'M8 3v4', 'M16 3v4'],
  help: [
    'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z',
    'M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5',
    'M12 16.5h.01'
  ],
  search: ['M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z', 'M16.5 16.5L21 21'],
  bell: ['M6 17v-6a6 6 0 0 1 12 0v6', 'M4 17h16', 'M10 20.5h4'],
  menu: ['M4 6h16', 'M4 12h16', 'M4 18h16'],
  close: ['M6 6l12 12', 'M18 6L6 18'],
  'chevron-left': ['M15 6l-6 6 6 6'],
  'chevron-right': ['M9 6l6 6-6 6'],
  'chevrons-left': ['M11 6l-6 6 6 6', 'M19 6l-6 6 6 6'],
  'chevrons-right': ['M5 6l6 6-6 6', 'M13 6l6 6-6 6'],
  logout: ['M10 4H5v16h5', 'M10 12h11', 'M17 8l4 4-4 4'],
  circle: ['M12 4a8 8 0 1 0 0 16a8 8 0 0 0 0-16z']
}

// Unknown names render the fallback circle instead of an empty svg.
const paths = computed(() => ICONS[props.name] || ICONS.circle)
</script>

<template>
  <svg
    viewBox="0 0 24 24"
    :width="size"
    :height="size"
    fill="none"
    stroke="currentColor"
    :stroke-width="strokeWidth"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
    class="nav-icon"
  >
    <path v-for="d in paths" :key="d" :d="d" />
  </svg>
</template>

<style scoped>
.nav-icon {
  flex-shrink: 0;
  display: block;
}
</style>
