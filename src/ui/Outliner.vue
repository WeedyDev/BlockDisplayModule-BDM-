<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  Box,
  ChevronDown,
  Eye,
  EyeOff,
  Lock,
  LockOpen,
  Package,
  Plus,
  Trash2,
} from '@lucide/vue'
import { useProjectStore } from '../state/project'
import { useAssetsStore } from '../minecraft/assets'
import type { Display } from '../state/types'
import { blockEntry, itemEntry } from '../state/catalog'
import { beginResize, useLayout } from './layout'

const store = useProjectStore()
const assets = useAssetsStore()
const layout = useLayout()

function resizeOutliner(event: PointerEvent) {
  beginResize(event, {
    axis: 'x',
    min: 168,
    max: 440,
    get: () => layout.outliner,
    set: (value) => {
      layout.outliner = value
    },
  })
}

const addOpen = ref(false)
const footerRef = ref<HTMLElement | null>(null)
const editingId = ref<string | null>(null)
const editName = ref('')
const editInput = ref<HTMLInputElement | null>(null)

const displays = computed(() => store.displays)

function closeMenu(event: PointerEvent) {
  if (!addOpen.value) return
  const target = event.target as Node
  if (footerRef.value?.contains(target)) return
  addOpen.value = false
}

onMounted(() => document.addEventListener('pointerdown', closeMenu))
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeMenu))

function addBlock() {
  store.addBlockDisplay()
  addOpen.value = false
}

function addItem() {
  store.addItemDisplay()
  addOpen.value = false
}

function contentName(display: Display): string {
  return display.kind === 'block_display'
    ? (assets.blockNames[display.block.id] ?? blockEntry(display.block.id).name)
    : (assets.itemNames[display.item.id] ?? itemEntry(display.item.id).name)
}

function contentColor(display: Display): string {
  return display.kind === 'block_display'
    ? blockEntry(display.block.id).color
    : itemEntry(display.item.id).color
}

function startRename(display: Display) {
  editingId.value = display.id
  editName.value = display.name
  void nextTick(() => {
    editInput.value?.focus()
    editInput.value?.select()
  })
}

function commitRename(display: Display) {
  if (editingId.value !== display.id) return
  store.renameDisplay(display.id, editName.value)
  editingId.value = null
}

function cancelRename() {
  editingId.value = null
}

function handleRenameKey(event: KeyboardEvent, display: Display) {
  if (event.key === 'Enter') {
    ;(event.target as HTMLInputElement).blur()
  } else if (event.key === 'Escape') {
    cancelRename()
  } else if (event.key === 'Tab') {
    commitRename(display)
  }
}
</script>

<template>
  <aside class="outliner panel">
    <span class="panel-resizer" title="Drag to resize the outliner" @pointerdown="resizeOutliner" />

    <div class="panel-header">
      <span class="panel-title">Outliner</span>
      <span class="count-badge">{{ store.displayCount }}</span>
    </div>

    <div class="outliner-list">
      <div v-if="displays.length === 0" class="outliner-empty">
        <span>No displays yet</span>
        <small>Add a block or item display to begin.</small>
      </div>

      <div
        v-for="display in displays"
        :key="display.id"
        class="outliner-row"
        :class="{
          selected: store.selectedId === display.id,
          muted: !display.visible,
          locked: display.locked,
        }"
        @click="store.select(display.id)"
        @dblclick="startRename(display)"
      >
        <span class="type-icon" :class="display.kind">
          <Box v-if="display.kind === 'block_display'" :size="13" />
          <Package v-else :size="13" />
        </span>

        <span class="row-content" :style="{ background: contentColor(display) }" />

        <span class="row-text">
          <input
            v-if="editingId === display.id"
            ref="editInput"
            v-model="editName"
            class="rename-input"
            spellcheck="false"
            maxlength="48"
            @click.stop
            @blur="commitRename(display)"
            @keydown="handleRenameKey($event, display)"
          />
          <span v-else class="row-name">{{ display.name }}</span>
          <span class="row-sub">{{ contentName(display) }}</span>
        </span>

        <span class="row-actions" @click.stop>
          <button
            class="mini-button"
            :title="display.visible ? 'Hide' : 'Show'"
            @click="store.toggleVisible(display.id)"
          >
            <Eye v-if="display.visible" :size="12" />
            <EyeOff v-else :size="12" />
          </button>
          <button
            class="mini-button"
            :class="{ active: display.locked }"
            :title="display.locked ? 'Unlock' : 'Lock'"
            @click="store.toggleLocked(display.id)"
          >
            <Lock v-if="display.locked" :size="12" />
            <LockOpen v-else :size="12" />
          </button>
          <button
            class="mini-button danger"
            title="Delete"
            @click="store.removeDisplay(display.id)"
          >
            <Trash2 :size="12" />
          </button>
        </span>
      </div>
    </div>

    <div ref="footerRef" class="outliner-footer">
      <button class="add-display-button" @click="addOpen = !addOpen">
        <Plus :size="14" />
        <span>Add Display</span>
        <ChevronDown :size="13" class="add-chevron" :class="{ open: addOpen }" />
      </button>

      <div v-if="addOpen" class="add-menu">
        <button class="add-menu-item" @click="addBlock">
          <span class="menu-icon block"><Box :size="15" /></span>
          <span class="menu-text">
            <strong>Block Display</strong>
            <small>Vanilla block model</small>
          </span>
        </button>
        <button class="add-menu-item" @click="addItem">
          <span class="menu-icon item"><Package :size="15" /></span>
          <span class="menu-text">
            <strong>Item Display</strong>
            <small>Item or custom model</small>
          </span>
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.outliner {
  position: relative;
  display: flex;
  flex-direction: column;
  min-height: 0;
  border-right: 1px solid var(--border);
  background: var(--bg-panel);
}

.panel-resizer {
  position: absolute;
  right: -3px;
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

.panel-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: 34px;
  padding: 0 10px;
  border-bottom: 1px solid var(--border);
  flex: 0 0 auto;
}

.panel-title {
  font-size: 10px;
  font-weight: 650;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.count-badge {
  min-width: 18px;
  height: 16px;
  padding: 0 5px;
  display: inline-grid;
  place-items: center;
  border-radius: 8px;
  font-family: var(--font-mono);
  font-size: 9.5px;
  color: var(--text-dim);
  background: var(--bg-inset);
  border: 1px solid var(--border);
}

.outliner-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
}

.outliner-empty {
  display: flex;
  flex-direction: column;
  gap: 3px;
  padding: 18px 10px;
  text-align: center;
  color: var(--text-faint);

  span {
    font-size: 12px;
    font-weight: 500;
    color: var(--text-dim);
  }

  small {
    font-size: 10.5px;
    line-height: 1.5;
  }
}

.outliner-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 6px 0 7px;
  border: 1px solid transparent;
  border-radius: 6px;
  cursor: pointer;
  user-select: none;

  &:hover {
    background: var(--bg-hover);
  }

  &.selected {
    background: var(--accent-soft);
    border-color: rgba(140, 232, 157, 0.26);

    .row-name {
      color: #b9f5c6;
    }
  }

  &.muted {
    opacity: 0.5;
  }

  &.locked .type-icon {
    color: var(--text-faint);
  }
}

.type-icon {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  border-radius: 6px;
  flex: 0 0 auto;

  &.block_display {
    color: #9fc7ff;
    background: rgba(96, 150, 255, 0.12);
    border: 1px solid rgba(96, 150, 255, 0.18);
  }

  &.item_display {
    color: #b9f5c6;
    background: rgba(140, 232, 157, 0.1);
    border: 1px solid rgba(140, 232, 157, 0.18);
  }
}

.row-content {
  width: 3px;
  height: 18px;
  border-radius: 2px;
  flex: 0 0 auto;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.12);
}

.row-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 1px;
  line-height: 1.2;
}

.row-name {
  font-size: 12px;
  font-weight: 500;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.row-sub {
  font-size: 10px;
  color: var(--text-faint);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.rename-input {
  width: 100%;
  height: 19px;
  padding: 0 4px;
  border: 1px solid var(--accent);
  border-radius: 3px;
  outline: 0;
  background: var(--bg-input-focus);
  color: var(--text);
  font-size: 12px;
}

.row-actions {
  display: flex;
  align-items: center;
  gap: 1px;
  flex: 0 0 auto;
  opacity: 0;
  transition: opacity 0.12s ease;

  .outliner-row:hover &,
  .outliner-row.selected & {
    opacity: 1;
  }
}

.mini-button {
  width: 21px;
  height: 21px;
  display: grid;
  place-items: center;
  border: 0;
  border-radius: 4px;
  color: var(--text-faint);
  background: transparent;
  cursor: pointer;

  &:hover {
    color: var(--text);
    background: var(--bg-active);
  }

  &.active {
    color: var(--accent);
  }

  &.danger:hover {
    color: #ff9a9a;
    background: rgba(255, 90, 90, 0.12);
  }
}

.outliner-footer {
  position: relative;
  flex: 0 0 auto;
  padding: 7px;
  border-top: 1px solid var(--border);
}

.add-display-button {
  width: 100%;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  border: 1px dashed var(--border-strong);
  border-radius: 7px;
  color: var(--text-dim);
  background: var(--bg-inset);
  font-size: 11.5px;
  font-weight: 550;
  cursor: pointer;
  transition: color 0.12s ease, border-color 0.12s ease, background 0.12s ease;

  &:hover {
    color: var(--accent);
    border-color: rgba(140, 232, 157, 0.5);
    background: var(--accent-soft);
  }

  .add-chevron {
    margin-left: 2px;
    transition: transform 0.15s ease;

    &.open {
      transform: rotate(180deg);
    }
  }
}

.add-menu {
  position: absolute;
  left: 7px;
  right: 7px;
  bottom: calc(100% + 6px);
  padding: 5px;
  background: var(--bg-raised);
  border: 1px solid var(--border-strong);
  border-radius: 9px;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.5);
  z-index: 20;
}

.add-menu-item {
  width: 100%;
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text);
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--bg-hover);
  }
}

.menu-icon {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  border-radius: 7px;
  flex: 0 0 auto;

  &.block {
    color: #9fc7ff;
    background: rgba(96, 150, 255, 0.12);
  }

  &.item {
    color: #b9f5c6;
    background: rgba(140, 232, 157, 0.1);
  }
}

.menu-text {
  display: flex;
  flex-direction: column;
  gap: 1px;
  line-height: 1.25;

  strong {
    font-size: 12px;
    font-weight: 550;
  }

  small {
    font-size: 10px;
    color: var(--text-faint);
  }
}
</style>
