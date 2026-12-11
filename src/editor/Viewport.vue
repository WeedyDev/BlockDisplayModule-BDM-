<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { Box, Camera, House, Maximize, MousePointer2, Package, Sparkles } from '@lucide/vue'
import { useProjectStore } from '../state/project'
import { useAssetsStore } from '../minecraft/assets'
import { SceneManager } from './SceneManager'

const store = useProjectStore()
const assets = useAssetsStore()
const host = ref<HTMLDivElement | null>(null)
let manager: SceneManager | null = null

type ViewPreset = 'home' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'

onMounted(() => {
  if (!host.value) return
  manager = new SceneManager(host.value, store)
  manager.start()
})

onBeforeUnmount(() => {
  manager?.dispose()
  manager = null
})

watch(
  () => [
    store.displays,
    store.selectedId,
    store.tool,
    store.cameraMode,
    store.gridVisible,
    store.snapEnabled,
    store.snapMove,
    store.snapRotate,
    store.snapScale,
  ],
  () => manager?.sync(),
  { deep: true },
)

watch(
  () => store.focusNonce,
  () => manager?.focusSelection(),
)

watch(
  () => assets.revision,
  () => manager?.sync(),
)

function setView(view: ViewPreset) {
  manager?.setView(view)
}

function toggleProjection() {
  store.setCameraMode(store.cameraMode === 'perspective' ? 'orthographic' : 'perspective')
}
</script>

<template>
  <div ref="host" class="viewport">
    <div class="viewport-top-left">
      <div class="scene-pill">
        <span class="dot" />
        {{ store.projectName }}
        <span class="separator">/</span>
        <span class="muted">{{ store.cameraMode === 'perspective' ? 'Perspective' : 'Orthographic' }}</span>
      </div>
    </div>

    <div class="viewport-top-right">
      <div class="view-strip">
        <button
          class="icon-button small"
          :title="store.cameraMode === 'perspective' ? 'Switch to orthographic' : 'Switch to perspective'"
          @click="toggleProjection"
        >
          <Camera :size="14" />
        </button>
        <button class="icon-button small" title="Home view" @click="setView('home')">
          <House :size="14" />
        </button>
        <button class="text-button small" title="Front view" @click="setView('front')">Front</button>
        <button class="text-button small" title="Top view" @click="setView('top')">Top</button>
        <button class="text-button small" title="Side view" @click="setView('right')">Side</button>
        <button class="icon-button small" title="Frame selection (F)" @click="store.requestFocus()">
          <Maximize :size="14" />
        </button>
      </div>
    </div>

    <div class="viewport-bottom-left">
      <span><MousePointer2 :size="12" /> Click to select</span>
      <span class="divider">·</span>
      <span>Drag to orbit</span>
      <span class="divider">·</span>
      <span>Right-drag to pan</span>
    </div>

    <div v-if="store.displayCount === 0" class="empty-stage">
      <div class="empty-card">
        <div class="empty-icon">
          <Sparkles :size="22" />
        </div>
        <h2>Start a scene</h2>
        <p>Add a display, then move, rotate, and scale it with the gizmo.</p>
        <div class="empty-actions">
          <button class="primary-button" @click="store.addBlockDisplay()">
            <Box :size="15" />
            Block Display
          </button>
          <button class="secondary-button" @click="store.addItemDisplay()">
            <Package :size="15" />
            Item Display
          </button>
        </div>
        <span class="empty-hint">or use <strong>+ Add Display</strong> in the outliner</span>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.viewport {
  grid-area: viewport;
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #14161a;
  cursor: default;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    z-index: 1;
    pointer-events: none;
    background: radial-gradient(
      ellipse at 50% 42%,
      transparent 38%,
      rgba(8, 10, 13, 0.34) 100%
    );
  }

  :deep(canvas) {
    position: absolute;
    inset: 0;
  }
}

.viewport-top-left,
.viewport-top-right,
.viewport-bottom-left {
  position: absolute;
  z-index: 2;
  pointer-events: none;
}

.viewport-top-left {
  top: 12px;
  left: 14px;
}

.viewport-top-right {
  top: 12px;
  right: 14px;
}

.viewport-bottom-left {
  bottom: 12px;
  left: 14px;
  display: flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  color: var(--text-dim);
  background: rgba(15, 17, 20, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  padding: 5px 9px;
  backdrop-filter: blur(6px);

  span {
    display: inline-flex;
    align-items: center;
    gap: 4px;
  }

  .divider {
    color: var(--border-strong);
  }
}

.scene-pill {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  padding: 5px 10px;
  color: var(--text);
  background: rgba(15, 17, 20, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.05);
  border-radius: 6px;
  backdrop-filter: blur(6px);

  .dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 8px rgba(140, 232, 157, 0.7);
  }

  .separator {
    color: var(--border-strong);
  }

  .muted {
    color: var(--text-dim);
  }
}

.view-strip {
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background: rgba(15, 17, 20, 0.72);
  border: 1px solid rgba(255, 255, 255, 0.06);
  border-radius: 7px;
  backdrop-filter: blur(8px);
}

.empty-stage {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  z-index: 2;
  pointer-events: none;
}

.empty-card {
  pointer-events: auto;
  width: 300px;
  padding: 24px;
  text-align: center;
  background: linear-gradient(180deg, rgba(30, 34, 40, 0.94), rgba(22, 25, 30, 0.94));
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);

  h2 {
    margin: 10px 0 6px;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  p {
    margin: 0 0 16px;
    font-size: 12px;
    line-height: 1.55;
    color: var(--text-dim);
  }
}

.empty-icon {
  width: 44px;
  height: 44px;
  margin: 0 auto;
  display: grid;
  place-items: center;
  border-radius: 11px;
  color: var(--accent);
  background: var(--accent-soft);
  border: 1px solid rgba(140, 232, 157, 0.22);
}

.empty-actions {
  display: flex;
  gap: 8px;
  justify-content: center;
}

.empty-hint {
  display: block;
  margin-top: 14px;
  font-size: 11px;
  color: var(--text-faint);

  strong {
    color: var(--text-dim);
    font-weight: 500;
  }
}
</style>
