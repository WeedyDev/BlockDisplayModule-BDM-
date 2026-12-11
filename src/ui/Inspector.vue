<script setup lang="ts">
import { computed } from 'vue'
import {
  ArrowDownToLine,
  Box,
  Crosshair,
  Info,
  Package,
  RotateCcw,
  Scaling,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from '@lucide/vue'
import NumberInput from './NumberInput.vue'
import { useProjectStore } from '../state/project'
import { useAssetsStore } from '../minecraft/assets'
import type { ItemContext, Vec3 } from '../state/types'
import { blockEntry, itemEntry } from '../state/catalog'
import { displayPivot } from '../state/math'

const store = useProjectStore()
const assets = useAssetsStore()

const selected = computed(() => store.selected)
const euler = computed(() => store.selectedEuler)
const pivot = computed<Vec3>(() =>
  selected.value ? displayPivot(selected.value) : [0, 0, 0],
)

const itemContexts: Array<{ value: ItemContext; label: string }> = [
  { value: 'none', label: 'None (3D model)' },
  { value: 'fixed', label: 'Fixed (item frame)' },
  { value: 'ground', label: 'Ground' },
  { value: 'head', label: 'Head' },
  { value: 'gui', label: 'GUI' },
  { value: 'thirdperson_righthand', label: 'Third person — right' },
  { value: 'thirdperson_lefthand', label: 'Third person — left' },
  { value: 'firstperson_righthand', label: 'First person — right' },
  { value: 'firstperson_lefthand', label: 'First person — left' },
]

const content = computed(() => {
  const display = selected.value
  if (!display) return null
  if (display.kind === 'block_display') {
    const entry = blockEntry(display.block.id)
    return {
      name: assets.blockNames[display.block.id] ?? entry.name,
      id: display.block.id,
      color: entry.color,
      kind: 'block' as const,
    }
  }
  const entry = itemEntry(display.item.id)
  return {
    name: assets.itemNames[display.item.id] ?? entry.name,
    id: display.item.id,
    color: entry.color,
    kind: 'item' as const,
  }
})

function withAxis(vector: Vec3, axis: number, value: number): Vec3 {
  const next: Vec3 = [vector[0], vector[1], vector[2]]
  next[axis] = value
  return next
}

function updatePosition(axis: number, value: number) {
  const display = selected.value
  if (!display) return
  store.setPosition(display.id, withAxis(display.position, axis, value))
}

function updateRotation(axis: number, value: number) {
  const display = selected.value
  if (!display) return
  store.setRotationEuler(display.id, withAxis(euler.value, axis, value))
}

function updateSize(axis: number, value: number) {
  const display = selected.value
  if (!display) return
  store.setSize(display.id, withAxis(display.size, axis, value))
}

function updatePivot(axis: number, value: number) {
  const display = selected.value
  if (!display) return
  store.applyPivot(display.id, withAxis(pivot.value, axis, value), true)
}

function updateItemContext(event: Event) {
  const display = selected.value
  if (!display || display.kind !== 'item_display') return
  store.setItemContext(display.id, (event.target as HTMLSelectElement).value as ItemContext)
}
</script>

<template>
  <aside class="inspector panel">
    <div class="panel-header">
      <span class="panel-title">Inspector</span>
      <SlidersHorizontal :size="13" class="header-icon" />
    </div>

    <div v-if="!selected" class="inspector-empty">
      <div class="empty-icon"><Crosshair :size="20" /></div>
      <strong>Nothing selected</strong>
      <p>Select a display in the outliner or click it in the viewport.</p>
      <div class="shortcut-list">
        <span><kbd>V</kbd> move</span>
        <span><kbd>R</kbd> rotate</span>
        <span><kbd>S</kbd> scale</span>
        <span><kbd>P</kbd> pivot</span>
        <span><kbd>F</kbd> frame</span>
      </div>
    </div>

    <div v-else class="inspector-scroll">
      <div class="selection-head">
        <span class="selection-icon" :class="selected.kind">
          <Box v-if="selected.kind === 'block_display'" :size="15" />
          <Package v-else :size="15" />
        </span>
        <div class="selection-title">
          <strong>{{ selected.name }}</strong>
          <span>{{ selected.kind === 'block_display' ? 'Block display' : 'Item display' }}</span>
        </div>
        <span v-if="selected.locked" class="locked-badge">Locked</span>
      </div>

      <section class="section">
        <h3 class="section-title">Content</h3>
        <div v-if="content" class="content-card">
          <span class="content-swatch" :style="{ background: content.color }" />
          <div class="content-text">
            <strong>{{ content.name }}</strong>
            <code>{{ content.id }}</code>
          </div>
        </div>

        <div v-if="selected.kind === 'item_display'" class="field-block">
          <label class="field-label" for="item-context">Display context</label>
          <div class="select-wrap">
            <select id="item-context" :value="selected.itemContext" @change="updateItemContext">
              <option v-for="context in itemContexts" :key="context.value" :value="context.value">
                {{ context.label }}
              </option>
            </select>
          </div>
        </div>

        <p class="field-hint">
          <Info :size="11" />
          {{
            selected.kind === 'block_display'
              ? 'Pick a different block from the palette below.'
              : 'Pick a different item from the palette below.'
          }}
        </p>
      </section>

      <section class="section">
        <h3 class="section-title">Transform</h3>

        <div class="field-block">
          <span class="field-label">Position</span>
          <div class="vec-grid">
            <NumberInput
              v-for="axis in 3"
              :key="`p${axis}`"
              :model-value="selected.position[axis - 1]"
              :axis="(['x', 'y', 'z'] as const)[axis - 1]"
              :step="0.0625"
              :precision="4"
              @update:model-value="updatePosition(axis - 1, $event)"
            />
          </div>
        </div>

        <div class="field-block pivot-field">
          <span class="field-label">
            Pivot <small>rotation origin</small>
          </span>
          <div class="vec-grid">
            <NumberInput
              v-for="axis in 3"
              :key="`pv${axis}`"
              :model-value="pivot[axis - 1]"
              :axis="(['x', 'y', 'z'] as const)[axis - 1]"
              :step="0.0625"
              :precision="4"
              @update:model-value="updatePivot(axis - 1, $event)"
            />
          </div>
          <p class="pivot-hint">Rotation and scale orbit this point. The model stays put.</p>
        </div>

        <div class="field-block">
          <span class="field-label">Rotation <small>deg</small></span>
          <div class="vec-grid">
            <NumberInput
              v-for="axis in 3"
              :key="`r${axis}`"
              :model-value="euler[axis - 1]"
              :axis="(['x', 'y', 'z'] as const)[axis - 1]"
              :step="15"
              :precision="2"
              @update:model-value="updateRotation(axis - 1, $event)"
            />
          </div>
        </div>

        <div class="field-block">
          <span class="field-label">Size</span>
          <div class="vec-grid">
            <NumberInput
              v-for="axis in 3"
              :key="`s${axis}`"
              :model-value="selected.size[axis - 1]"
              :axis="(['x', 'y', 'z'] as const)[axis - 1]"
              :step="0.0625"
              :min="0.0625"
              :precision="4"
              @update:model-value="updateSize(axis - 1, $event)"
            />
          </div>
        </div>

        <div class="quick-actions">
          <button class="ghost-button" title="Reset rotation" @click="store.resetRotation(selected.id)">
            <RotateCcw :size="12" />
            Reset rot
          </button>
          <button class="ghost-button" title="Reset size" @click="store.resetSize(selected.id)">
            <Scaling :size="12" />
            Reset size
          </button>
          <button class="ghost-button" title="Reset pivot to the model center" @click="store.resetPivot(selected.id)">
            <Crosshair :size="12" />
            Reset pivot
          </button>
          <button class="ghost-button" title="Drop to ground" @click="store.dropToGround(selected.id)">
            <ArrowDownToLine :size="12" />
            Ground
          </button>
        </div>
      </section>

      <section class="section">
        <div class="section-title-row">
          <h3 class="section-title">Custom texture</h3>
          <span class="phase-badge">M4</span>
        </div>

        <div class="segmented">
          <button
            :class="{ active: selected.customTextureMode === 'carrier' }"
            @click="store.setCustomTextureMode(selected.id, 'carrier')"
          >
            Block carrier
          </button>
          <button
            :class="{ active: selected.customTextureMode === 'item_model' }"
            @click="store.setCustomTextureMode(selected.id, 'item_model')"
          >
            Item model
          </button>
        </div>

        <div class="coming-soon">
          <Sparkles :size="14" />
          <span>Pixel editor and resource-pack export arrive with the texture pipeline.</span>
        </div>
      </section>

      <div class="inspector-footer">
        <button class="danger-button" @click="store.removeDisplay(selected.id)">
          <Trash2 :size="13" />
          Delete display
        </button>
      </div>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.inspector {
  display: flex;
  flex-direction: column;
  min-height: 0;
  background: var(--bg-panel);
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

.header-icon {
  color: var(--text-faint);
}

.inspector-empty {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 24px 20px;
  text-align: center;

  .empty-icon {
    width: 42px;
    height: 42px;
    display: grid;
    place-items: center;
    border-radius: 10px;
    color: var(--text-faint);
    background: var(--bg-inset);
    border: 1px solid var(--border);
    margin-bottom: 4px;
  }

  strong {
    font-size: 12.5px;
    font-weight: 600;
  }

  p {
    max-width: 190px;
    margin: 0;
    font-size: 11px;
    line-height: 1.55;
    color: var(--text-faint);
  }
}

.shortcut-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 6px 10px;
  margin-top: 10px;
  font-size: 10px;
  color: var(--text-faint);

  span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  kbd {
    min-width: 16px;
    height: 16px;
    display: inline-grid;
    place-items: center;
    padding: 0 3px;
    font-family: var(--font-mono);
    font-size: 9px;
    color: var(--accent-strong);
    background: var(--accent-soft);
    border: 1px solid rgba(140, 232, 157, 0.22);
    border-radius: 3px;
  }
}

.inspector-scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 10px;
}

.selection-head {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 2px 12px;
}

.selection-icon {
  width: 32px;
  height: 32px;
  display: grid;
  place-items: center;
  border-radius: 8px;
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

.selection-title {
  display: flex;
  flex-direction: column;
  gap: 1px;
  min-width: 0;

  strong {
    font-size: 13px;
    font-weight: 600;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  span {
    font-size: 10px;
    color: var(--text-faint);
  }
}

.locked-badge {
  margin-left: auto;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 9px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
  border: 1px solid rgba(140, 232, 157, 0.2);
}

.section {
  padding: 11px 0;
  border-top: 1px solid var(--border);

  &:first-of-type {
    border-top: 0;
  }
}

.section-title {
  margin: 0 0 9px;
  font-size: 9.5px;
  font-weight: 650;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-faint);
}

.section-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 9px;

  .section-title {
    margin: 0;
  }
}

.phase-badge {
  padding: 1px 5px;
  border-radius: 4px;
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-faint);
  background: var(--bg-inset);
  border: 1px solid var(--border);
}

.field-block {
  margin-bottom: 9px;
}

.field-label {
  display: block;
  margin-bottom: 5px;
  font-size: 10.5px;
  color: var(--text-dim);

  small {
    color: var(--text-faint);
    font-size: 9px;
  }
}

.pivot-field {
  .field-label {
    color: var(--accent);
  }
}

.pivot-hint {
  margin: 5px 0 0;
  font-size: 9.5px;
  line-height: 1.45;
  color: var(--text-faint);
}

.vec-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 5px;
}

.content-card {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 8px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
  border-radius: 7px;
}

.content-swatch {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  flex: 0 0 auto;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.16);
  background-image: repeating-linear-gradient(
      0deg,
      rgba(0, 0, 0, 0.07) 0 2px,
      transparent 2px 4px
    ),
    repeating-linear-gradient(90deg, rgba(255, 255, 255, 0.05) 0 2px, transparent 2px 4px);
}

.content-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;

  strong {
    font-size: 11.5px;
    font-weight: 550;
  }

  code {
    font-family: var(--font-mono);
    font-size: 9.5px;
    color: var(--text-faint);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
}

.field-hint {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 8px 0 0;
  font-size: 10px;
  line-height: 1.5;
  color: var(--text-faint);

  svg {
    flex: 0 0 auto;
    margin-top: 1px;
  }
}

.select-wrap {
  position: relative;

  select {
    width: 100%;
    height: 28px;
    padding: 0 8px;
    border: 1px solid var(--border);
    border-radius: 5px;
    outline: 0;
    color: var(--text);
    background: var(--bg-input);
    font-size: 11px;
    cursor: pointer;

    &:focus {
      border-color: var(--accent);
    }
  }
}

.quick-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  margin-top: 10px;
}

.ghost-button {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 7px;
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--text-dim);
  background: var(--bg-inset);
  font-size: 10px;
  cursor: pointer;

  &:hover {
    color: var(--text);
    border-color: var(--border-strong);
    background: var(--bg-hover);
  }
}

.segmented {
  display: flex;
  padding: 2px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
  border-radius: 6px;

  button {
    flex: 1;
    height: 24px;
    border: 0;
    border-radius: 4px;
    color: var(--text-faint);
    background: transparent;
    font-size: 10px;
    cursor: pointer;

    &.active {
      color: var(--text);
      background: var(--bg-active);
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.3);
    }

    &:hover:not(.active) {
      color: var(--text-dim);
    }
  }
}

.coming-soon {
  display: flex;
  gap: 7px;
  margin-top: 9px;
  padding: 9px;
  border: 1px dashed var(--border);
  border-radius: 6px;
  font-size: 10px;
  line-height: 1.5;
  color: var(--text-faint);

  svg {
    flex: 0 0 auto;
    margin-top: 1px;
    color: var(--accent);
  }
}

.inspector-footer {
  padding-top: 12px;
  margin-top: 4px;
  border-top: 1px solid var(--border);
}

.danger-button {
  width: 100%;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid rgba(255, 90, 90, 0.22);
  border-radius: 6px;
  color: #ff9a9a;
  background: rgba(255, 90, 90, 0.07);
  font-size: 11px;
  cursor: pointer;

  &:hover {
    background: rgba(255, 90, 90, 0.13);
    border-color: rgba(255, 90, 90, 0.36);
  }
}
</style>
