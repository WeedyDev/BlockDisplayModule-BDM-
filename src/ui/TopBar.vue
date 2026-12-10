<script setup lang="ts">
import {
  Box,
  ChevronDown,
  Download,
  Grid3x3,
  Magnet,
  Move3d,
  Redo2,
  Rotate3d,
  Scaling,
  Undo2,
} from '@lucide/vue'
import { useProjectStore } from '../state/project'

const store = useProjectStore()

const versions = ['26.4', '1.21.8', '1.21.4', '1.21.2', '1.21.1']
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
          title="Move (W)"
          @click="store.setTool('translate')"
        >
          <Move3d :size="15" />
          <span>Move</span>
        </button>
        <button
          class="tool-button"
          :class="{ active: store.tool === 'rotate' }"
          title="Rotate (E)"
          @click="store.setTool('rotate')"
        >
          <Rotate3d :size="15" />
          <span>Rotate</span>
        </button>
        <button
          class="tool-button"
          :class="{ active: store.tool === 'scale' }"
          title="Scale (R)"
          @click="store.setTool('scale')"
        >
          <Scaling :size="15" />
          <span>Scale</span>
        </button>
      </div>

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
  color: #1a1409;
  background: linear-gradient(150deg, #ffc76e, #f0a43c);
  box-shadow: 0 0 0 1px rgba(255, 210, 140, 0.28), 0 4px 12px rgba(240, 164, 60, 0.22);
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
    color: #201708;
    background: var(--accent);
    box-shadow: 0 1px 5px rgba(240, 164, 60, 0.28);
  }
}

.icon-group {
  display: flex;
  gap: 3px;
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
  .tool-button span {
    display: none;
  }

  .tool-button {
    padding: 0 8px;
  }

  .project-field {
    width: 120px;
  }
}
</style>
