<script setup lang="ts">
import { computed } from 'vue'
import { Box, Package } from '@lucide/vue'
import { useProjectStore } from '../state/project'

const store = useProjectStore()

const selectionLabel = computed(() => {
  const display = store.selected
  if (!display) return 'Ready'
  return display.name
})
</script>

<template>
  <footer class="statusbar">
    <div class="status-left">
      <span class="status-dot" />
      <span class="status-label">{{ selectionLabel }}</span>
      <span v-if="store.selected" class="status-type">
        {{ store.selected.kind === 'block_display' ? 'block_display' : 'item_display' }}
      </span>
    </div>

    <div class="status-center">
      <span class="status-item">
        <Box :size="11" />
        {{ store.blockDisplays }} block
      </span>
      <span class="status-item">
        <Package :size="11" />
        {{ store.itemDisplays }} item
      </span>
      <span class="status-divider" />
      <span class="status-item">{{ store.displayCount }} total</span>
    </div>

    <div class="status-right">
      <button
        class="status-button"
        :class="{ active: store.snapEnabled }"
        title="Toggle snapping"
        @click="store.toggleSnap()"
      >
        Snap {{ store.snapEnabled ? 'on' : 'off' }}
      </button>
      <span class="status-divider" />
      <span class="status-item mono">{{ store.mcVersion }}</span>
      <span class="status-divider" />
      <span class="asset-pill" title="Mojang assets are not loaded yet">
        <span class="asset-dot" />
        Placeholder assets
      </span>
    </div>
  </footer>
</template>

<style scoped lang="scss">
.statusbar {
  grid-area: statusbar;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 14px;
  height: 25px;
  padding: 0 10px;
  background: var(--bg-panel);
  border-top: 1px solid var(--border);
  font-size: 10px;
  color: var(--text-faint);
  z-index: 5;
}

.status-left,
.status-center,
.status-right {
  display: flex;
  align-items: center;
  gap: 8px;
  min-width: 0;
}

.status-left {
  flex: 1;
}

.status-center {
  flex: 0 0 auto;
}

.status-right {
  flex: 1;
  justify-content: flex-end;
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #57d38c;
  box-shadow: 0 0 6px rgba(87, 211, 140, 0.5);
}

.status-label {
  color: var(--text-dim);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.status-type {
  font-family: var(--font-mono);
  font-size: 9px;
  padding: 1px 4px;
  border-radius: 3px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
}

.status-item {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;

  &.mono {
    font-family: var(--font-mono);
  }
}

.status-divider {
  width: 1px;
  height: 11px;
  background: var(--border);
}

.status-button {
  border: 0;
  padding: 1px 5px;
  border-radius: 3px;
  color: var(--text-faint);
  background: transparent;
  font-size: 10px;
  cursor: pointer;

  &:hover {
    color: var(--text-dim);
    background: var(--bg-hover);
  }

  &.active {
    color: var(--accent);
  }
}

.asset-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 1px 6px;
  border-radius: 8px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
  white-space: nowrap;
}

.asset-dot {
  width: 5px;
  height: 5px;
  border-radius: 50%;
  background: #c8a04a;
}

@media (max-width: 760px) {
  .status-center,
  .asset-pill {
    display: none;
  }
}
</style>
