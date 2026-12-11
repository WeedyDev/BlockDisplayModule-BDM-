<script setup lang="ts">
import {
  Box,
  ChevronDown,
  Crosshair,
  Download,
  Grid3x3,
  HardDriveDownload,
  Magnet,
  Move3d,
  Redo2,
  Rotate3d,
  Scaling,
  Undo2,
} from '@lucide/vue'
import { useProjectStore } from '../state/project'
import { useAssetsStore } from '../minecraft/assets'
import { SUPPORTED_VERSIONS } from '../minecraft/versions'

const store = useProjectStore()
const assets = useAssetsStore()

const versions = [...SUPPORTED_VERSIONS]
</script>

<template>
  <header class="topbar">
    <div class="topbar-left">
      <div class="brand">
        <span class="brand-mark"><Box :size="17" /></span>
        <span class="brand-text">
          <strong>Block Display Maker</strong>
          <small>scene editor</small>
        </span>
      </div>

      <div class="topbar-divider" />

      <label class="project-field">
        <span class="sr-only">Project name</span>
        <input v-model="store.projectName" spellcheck="false" maxlength="64" />
      </label>
    </div>

    <div class="topbar-center">
      <div class="tool-group" role="group" aria-label="Transform tool">
        <button
          class="tool-button"
          :class="{ active: store.tool === 'translate' }"
          title="Move (V)"
          @click="store.setTool('translate')"
        >
          <Move3d :size="15" />
          <span>Move</span>
          <kbd class="tool-key">V</kbd>
        </button>
        <button
          class="tool-button"
          :class="{ active: store.tool === 'rotate' }"
          title="Rotate (R)"
          @click="store.setTool('rotate')"
        >
          <Rotate3d :size="15" />
          <span>Rotate</span>
          <kbd class="tool-key">R</kbd>
        </button>
        <button
          class="tool-button"
          :class="{ active: store.tool === 'scale' }"
          title="Scale (S)"
          @click="store.setTool('scale')"
        >
          <Scaling :size="15" />
          <span>Scale</span>
          <kbd class="tool-key">S</kbd>
        </button>
        <button
          class="tool-button"
          :class="{ active: store.tool === 'pivot' }"
          title="Pivot (P)"
          @click="store.setTool('pivot')"
        >
          <Crosshair :size="15" />
          <span>Pivot</span>
          <kbd class="tool-key">P</kbd>
        </button>
      </div>

      <button
        v-if="store.tool === 'scale'"
        class="sides-toggle"
        :class="{ on: store.scaleBothSides }"
        :title="
          store.scaleBothSides
            ? 'Scaling from the center (both sides)'
            : 'Scaling from the opposite side (one side)'
        "
        @click="store.toggleScaleBothSides()"
      >
        <span class="sides-switch"><span /></span>
        <span class="sides-label">Both sides</span>
      </button>

      <div class="topbar-divider" />

      <div class="icon-group">
        <button
          class="icon-button"
          title="Undo (Ctrl+Z)"
          :disabled="!store.canUndo"
          @click="store.undo()"
        >
          <Undo2 :size="15" />
        </button>
        <button
          class="icon-button"
          title="Redo (Ctrl+Shift+Z)"
          :disabled="!store.canRedo"
          @click="store.redo()"
        >
          <Redo2 :size="15" />
        </button>
      </div>

      <div class="topbar-divider" />

      <div class="icon-group">
        <button
          class="icon-button"
          :class="{ toggled: store.gridVisible }"
          title="Toggle grid"
          @click="store.toggleGrid()"
        >
          <Grid3x3 :size="15" />
        </button>
        <button
          class="icon-button"
          :class="{ toggled: store.snapEnabled }"
          title="Toggle snapping"
          @click="store.toggleSnap()"
        >
          <Magnet :size="15" />
        </button>
      </div>
    </div>

    <div class="topbar-right">
      <button
        class="assets-button"
        :class="{ ready: assets.ready }"
        :title="assets.ready ? `Minecraft ${assets.installedVersion} assets loaded` : 'Load Minecraft assets'"
        @click="assets.openDialog()"
      >
        <HardDriveDownload :size="14" />
        <span>{{ assets.ready ? assets.installedVersion : 'Assets' }}</span>
        <span class="assets-dot" />
      </button>

      <label class="version-field" title="Target Minecraft version">
        <span class="version-label">MC</span>
        <select v-model="store.mcVersion">
          <option v-for="version in versions" :key="version" :value="version">{{ version }}</option>
        </select>
        <ChevronDown :size="12" class="select-chevron" />
      </label>

      <button class="primary-button" title="Export summon commands" @click="store.openExport()">
        <Download :size="15" />
        <span>Export</span>
      </button>
    </div>
  </header>
</template>

<style scoped lang="scss">
.topbar {
  grid-area: topbar;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  height: 46px;
  padding: 0 10px 0 12px;
  background: var(--bg-panel);
  border-bottom: 1px solid var(--border);
  z-index: 10;
}

.topbar-left,
.topbar-center,
.topbar-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.topbar-center {
  flex: 1;
  justify-content: center;
}

.topbar-left {
  flex: 1;
}

.topbar-right {
  flex: 1;
  justify-content: flex-end;
}

.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  flex: 0 0 auto;
}

.brand-mark {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  color: #0e2013;
  background: linear-gradient(150deg, #aef5bb, #7edb92);
  box-shadow: 0 0 0 1px rgba(190, 255, 205, 0.28), 0 4px 12px rgba(100, 220, 130, 0.22);
}

.brand-text {
  display: flex;
  flex-direction: column;
  line-height: 1.15;

  strong {
    font-size: 12.5px;
    font-weight: 650;
    letter-spacing: -0.01em;
    white-space: nowrap;
  }

  small {
    font-size: 9.5px;
    color: var(--text-faint);
    text-transform: uppercase;
    letter-spacing: 0.12em;
  }
}

.topbar-divider {
  width: 1px;
  height: 22px;
  background: var(--border);
  flex: 0 0 auto;
}

.project-field {
  min-width: 0;
  width: 168px;

  input {
    width: 100%;
    height: 28px;
    padding: 0 9px;
    color: var(--text);
    background: var(--bg-inset);
    border: 1px solid var(--border);
    border-radius: 6px;
    font-size: 12px;
    outline: 0;

    &:focus {
      border-color: var(--accent);
      background: var(--bg-input-focus);
    }
  }
}

.tool-group {
  display: flex;
  padding: 2px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
  border-radius: 7px;
}

.tool-button {
  display: flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 9px;
  border: 0;
  border-radius: 5px;
  color: var(--text-dim);
  background: transparent;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  transition: color 0.12s ease, background 0.12s ease;

  &:hover {
    color: var(--text);
    background: var(--bg-hover);
  }

  &.active {
    color: #0e2013;
    background: var(--accent);
    box-shadow: 0 1px 5px rgba(100, 220, 130, 0.28);

    .tool-key {
      color: #12301a;
      background: rgba(10, 40, 18, 0.14);
      border-color: rgba(10, 40, 18, 0.22);
    }
  }
}

.tool-key {
  min-width: 14px;
  height: 14px;
  display: inline-grid;
  place-items: center;
  padding: 0 3px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  line-height: 1;
  color: var(--accent-strong);
  background: var(--accent-soft);
  border: 1px solid rgba(140, 232, 157, 0.22);
  border-radius: 3px;
}

.sides-toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--text-faint);
  background: var(--bg-inset);
  font-size: 10.5px;
  font-weight: 500;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    color: var(--text-dim);
    border-color: var(--border-strong);
  }

  &.on {
    color: var(--accent);
    border-color: rgba(140, 232, 157, 0.32);
    background: var(--accent-soft);
  }
}

.sides-switch {
  position: relative;
  width: 22px;
  height: 12px;
  flex: 0 0 auto;
  border-radius: 6px;
  background: #171a1f;
  border: 1px solid var(--border-strong);
  transition: background 0.12s ease, border-color 0.12s ease;

  span {
    position: absolute;
    top: 1px;
    left: 1px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--text-faint);
    transition: transform 0.14s ease, background 0.12s ease;
  }
}

.sides-toggle.on .sides-switch {
  background: var(--accent-soft);
  border-color: rgba(140, 232, 157, 0.45);

  span {
    background: var(--accent);
    transform: translateX(10px);
  }
}

.icon-group {
  display: flex;
  gap: 3px;
}

.assets-button {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 9px;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-dim);
  background: var(--bg-inset);
  font-size: 10.5px;
  font-weight: 500;
  cursor: pointer;

  &:hover {
    color: var(--text);
    background: var(--bg-hover);
  }

  .assets-dot {
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: #c8a04a;
  }

  &.ready .assets-dot {
    background: #57d38c;
    box-shadow: 0 0 6px rgba(87, 211, 140, 0.55);
  }
}

.version-field {
  position: relative;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  padding: 0 8px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
  border-radius: 6px;

  .version-label {
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.08em;
    color: var(--text-faint);
  }

  select {
    appearance: none;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text);
    font-family: var(--font-mono);
    font-size: 11px;
    padding-right: 14px;
    cursor: pointer;
  }

  .select-chevron {
    position: absolute;
    right: 6px;
    color: var(--text-faint);
    pointer-events: none;
  }

  &:focus-within {
    border-color: var(--accent);
  }
}

@media (max-width: 1080px) {
  .brand-text small,
  .tool-button span,
  .sides-label,
  .assets-button span:not(.assets-dot) {
    display: none;
  }

  .assets-button {
    padding: 0 8px;
  }

  .tool-button {
    padding: 0 8px;
  }

  .project-field {
    width: 120px;
  }
}
</style>
