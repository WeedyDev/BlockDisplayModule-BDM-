<script setup lang="ts">
import Palette from './Palette.vue'
import Inspector from './Inspector.vue'
import { beginResize, useLayout } from './layout'

const layout = useLayout()

function resizeDock(event: PointerEvent) {
  beginResize(event, {
    axis: 'x',
    invert: true,
    min: 248,
    max: Math.min(620, Math.max(320, window.innerWidth - 420)),
    get: () => layout.right,
    set: (value) => {
      layout.right = value
    },
  })
}

function resizePalette(event: PointerEvent) {
  beginResize(event, {
    axis: 'y',
    min: 168,
    max: Math.max(240, window.innerHeight - 210),
    get: () => layout.palette,
    set: (value) => {
      layout.palette = value
    },
  })
}
</script>

<template>
  <aside class="right-dock panel">
    <span
      class="dock-resizer"
      title="Drag to resize the right sidebar"
      @pointerdown="resizeDock"
    />

    <Palette class="dock-palette" />

    <div
      class="dock-divider"
      role="separator"
      aria-orientation="horizontal"
      title="Drag to resize the palette"
      @pointerdown="resizePalette"
    >
      <span />
    </div>

    <Inspector class="dock-inspector" />
  </aside>
</template>

<style scoped lang="scss">
.right-dock {
  grid-area: right;
  position: relative;
  display: grid;
  grid-template-rows: minmax(0, var(--palette-height, 300px)) 6px minmax(0, 1fr);
  min-width: 0;
  min-height: 0;
  border-left: 1px solid var(--border);
  background: var(--bg-panel);
}

.dock-palette,
.dock-inspector {
  height: 100%;
  min-height: 0;
}

.dock-resizer {
  position: absolute;
  left: -3px;
  top: 0;
  bottom: 0;
  z-index: 20;
  width: 6px;
  cursor: col-resize;
  touch-action: none;

  &:hover,
  &:active {
    background: rgba(140, 232, 157, 0.35);
  }
}

.dock-divider {
  position: relative;
  z-index: 10;
  display: grid;
  place-items: center;
  background: var(--bg-panel);
  border-top: 1px solid var(--border);
  border-bottom: 1px solid var(--border);
  cursor: row-resize;
  touch-action: none;

  span {
    width: 34px;
    height: 2px;
    border-radius: 1px;
    background: var(--border-strong);
    transition: background 0.12s ease;
  }

  &:hover span,
  &:active span {
    background: var(--accent);
  }
}
</style>
