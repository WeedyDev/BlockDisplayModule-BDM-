<script setup lang="ts">
import { computed, ref } from 'vue'
import { Box, Package, Search, Sparkles } from '@lucide/vue'
import { useProjectStore } from '../state/project'
import { useAssetsStore } from '../minecraft/assets'
import { BLOCKS, ITEMS } from '../state/catalog'
import AssetIcon from './AssetIcon.vue'

const store = useProjectStore()
const assets = useAssetsStore()

const blockList = computed(() => (assets.blocks.length ? assets.blocks : BLOCKS))
const itemList = computed(() => (assets.items.length ? assets.items : ITEMS))

type Tab = 'blocks' | 'items' | 'textures'

const tab = ref<Tab>('blocks')
const query = ref('')

const normalizedQuery = computed(() => query.value.trim().toLowerCase())

const filteredBlocks = computed(() => {
  const q = normalizedQuery.value
  if (!q) return blockList.value
  return blockList.value.filter(
    (block) => block.name.toLowerCase().includes(q) || block.id.toLowerCase().includes(q),
  )
})

const filteredItems = computed(() => {
  const q = normalizedQuery.value
  if (!q) return itemList.value
  return itemList.value.filter(
    (item) => item.name.toLowerCase().includes(q) || item.id.toLowerCase().includes(q),
  )
})

const activeBlockId = computed(() => {
  const display = store.selected
  return display?.kind === 'block_display' ? display.block.id : null
})

const activeItemId = computed(() => {
  const display = store.selected
  return display?.kind === 'item_display' ? display.item.id : null
})

function applyBlock(blockId: string) {
  const display = store.selected
  if (display?.kind === 'block_display') {
    store.setBlock(display.id, blockId)
  } else {
    store.addBlockDisplay(blockId)
  }
}

function applyItem(itemId: string) {
  const display = store.selected
  if (display?.kind === 'item_display') {
    store.setItem(display.id, itemId)
  } else {
    store.addItemDisplay(itemId)
  }
}

function switchTab(next: Tab) {
  tab.value = next
  query.value = ''
}
</script>

<template>
  <section class="palette panel">
    <div class="palette-header">
      <div class="palette-tabs" role="tablist">
        <button
          class="palette-tab"
          :class="{ active: tab === 'blocks' }"
          role="tab"
          @click="switchTab('blocks')"
        >
          <Box :size="13" />
          Blocks
          <span class="tab-count">{{ blockList.length }}</span>
        </button>
        <button
          class="palette-tab"
          :class="{ active: tab === 'items' }"
          role="tab"
          @click="switchTab('items')"
        >
          <Package :size="13" />
          Items
          <span class="tab-count">{{ itemList.length }}</span>
        </button>
        <button
          class="palette-tab"
          :class="{ active: tab === 'textures' }"
          role="tab"
          @click="switchTab('textures')"
        >
          <Sparkles :size="13" />
          Textures
          <span class="phase-badge">M4</span>
        </button>
      </div>

      <label v-if="tab !== 'textures'" class="palette-search">
        <Search :size="13" />
        <input
          v-model="query"
          type="search"
          :placeholder="tab === 'blocks' ? 'Search blocks…' : 'Search items…'"
          spellcheck="false"
        />
      </label>
    </div>

    <div v-if="tab === 'blocks'" class="asset-grid">
      <button
        v-for="block in filteredBlocks"
        :key="block.id"
        class="asset-tile"
        :class="{ active: activeBlockId === block.id }"
        :title="block.id"
        @click="applyBlock(block.id)"
      >
        <AssetIcon kind="block" :id="block.id" :fallback="block.color" />
        <span class="asset-name">{{ block.name }}</span>
      </button>
      <div v-if="filteredBlocks.length === 0" class="asset-empty">No blocks match “{{ query }}”.</div>
    </div>

    <div v-else-if="tab === 'items'" class="asset-grid">
      <button
        v-for="item in filteredItems"
        :key="item.id"
        class="asset-tile"
        :class="{ active: activeItemId === item.id }"
        :title="item.id"
        @click="applyItem(item.id)"
      >
        <AssetIcon kind="item" :id="item.id" :fallback="item.color" />
        <span class="asset-name">{{ item.name }}</span>
      </button>
      <div v-if="filteredItems.length === 0" class="asset-empty">No items match “{{ query }}”.</div>
    </div>

    <div v-else class="textures-stage">
      <div class="texture-preview">
        <span class="pixel-grid" />
        <Sparkles :size="20" />
      </div>
      <div class="textures-copy">
        <strong>Custom pixel-art textures</strong>
        <p>
          Paint 16×16 textures, assign them to displays, and export a resource pack for both block
          carriers and item models.
        </p>
        <span class="planned">Planned for milestone M4</span>
      </div>
    </div>

    <footer class="palette-footer">
      <span v-if="tab === 'blocks'">
        <template v-if="store.selected?.kind === 'block_display'">
          Click a block to apply it to <strong>{{ store.selected.name }}</strong>.
        </template>
        <template v-else>Click a block to create a new block display.</template>
      </span>
      <span v-else-if="tab === 'items'">
        <template v-if="store.selected?.kind === 'item_display'">
          Click an item to apply it to <strong>{{ store.selected.name }}</strong>.
        </template>
        <template v-else>Click an item to create a new item display.</template>
      </span>
      <span v-else>Textures will attach to the selected display.</span>

      <button v-if="!assets.ready" class="footer-assets" @click="assets.openDialog()">
        Load Minecraft assets
      </button>
      <span v-else class="palette-hint">
        {{ assets.installedVersion }} · {{ assets.blockCount.toLocaleString() }} blocks
      </span>
    </footer>
  </section>
</template>

<style scoped lang="scss">
.palette {
  display: flex;
  flex-direction: column;
  height: 100%;
  min-width: 0;
  min-height: 0;
  background: var(--bg-panel);
}

.palette-header {
  display: flex;
  flex-direction: column;
  align-items: stretch;
  gap: 7px;
  padding: 8px;
  border-bottom: 1px solid var(--border);
  flex: 0 0 auto;
}

.palette-tabs {
  display: flex;
  align-items: center;
  gap: 2px;
  overflow-x: auto;
  scrollbar-width: none;

  &::-webkit-scrollbar {
    display: none;
  }
}

.palette-tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: 26px;
  padding: 0 7px;
  border: 0;
  border-radius: 5px;
  color: var(--text-faint);
  background: transparent;
  font-size: 10.5px;
  font-weight: 500;
  white-space: nowrap;
  flex: 1 1 auto;
  cursor: pointer;

  &:hover {
    color: var(--text-dim);
    background: var(--bg-hover);
  }

  &.active {
    color: var(--text);
    background: var(--bg-active);
  }
}

.tab-count {
  font-family: var(--font-mono);
  font-size: 9px;
  color: var(--text-faint);
  padding: 1px 4px;
  border-radius: 3px;
  background: var(--bg-inset);
  border: 1px solid var(--border);
}

.phase-badge {
  font-family: var(--font-mono);
  font-size: 8.5px;
  color: var(--accent);
  padding: 1px 4px;
  border-radius: 3px;
  background: var(--accent-soft);
}

.palette-search {
  display: flex;
  align-items: center;
  gap: 6px;
  width: 100%;
  height: 28px;
  padding: 0 8px;
  color: var(--text-faint);
  background: var(--bg-inset);
  border: 1px solid var(--border);
  border-radius: 6px;
  flex: 0 0 auto;

  &:focus-within {
    border-color: var(--accent);
  }

  input {
    width: 100%;
    border: 0;
    outline: 0;
    background: transparent;
    color: var(--text);
    font-size: 11px;
  }

  input::-webkit-search-cancel-button {
    appearance: none;
  }
}

.asset-grid {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 6px;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(122px, 1fr));
  grid-auto-rows: 32px;
  gap: 4px;
  align-content: start;
}

.asset-tile {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  padding: 0 6px;
  border: 1px solid transparent;
  border-radius: 5px;
  background: transparent;
  color: var(--text-dim);
  text-align: left;
  cursor: pointer;

  &:hover {
    background: var(--bg-hover);
    border-color: var(--border);
    color: var(--text);
  }

  &.active {
    background: var(--accent-soft);
    border-color: rgba(140, 232, 157, 0.34);
    color: #b9f5c6;
  }
}

.asset-name {
  font-size: 10.5px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.asset-empty {
  grid-column: 1 / -1;
  padding: 20px;
  text-align: center;
  font-size: 11px;
  color: var(--text-faint);
}

.textures-stage {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 13px;
  padding: 16px;
  text-align: center;
}

.texture-preview {
  position: relative;
  width: 76px;
  height: 76px;
  display: grid;
  place-items: center;
  border-radius: 10px;
  color: var(--accent);
  background: var(--bg-inset);
  border: 1px dashed var(--border-strong);
  overflow: hidden;
}

.pixel-grid {
  position: absolute;
  inset: 0;
  background-image: linear-gradient(rgba(255, 255, 255, 0.045) 1px, transparent 1px),
    linear-gradient(90deg, rgba(255, 255, 255, 0.045) 1px, transparent 1px);
  background-size: 9.5px 9.5px;
}

.textures-copy {
  max-width: 100%;

  strong {
    font-size: 12px;
    font-weight: 600;
  }

  p {
    margin: 4px 0 7px;
    font-size: 11px;
    line-height: 1.55;
    color: var(--text-faint);
  }
}

.planned {
  display: inline-block;
  padding: 2px 6px;
  border-radius: 4px;
  font-size: 9px;
  color: var(--text-dim);
  background: var(--bg-inset);
  border: 1px solid var(--border);
}

.palette-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  height: 24px;
  padding: 0 10px;
  border-top: 1px solid var(--border);
  font-size: 10px;
  color: var(--text-faint);
  flex: 0 0 auto;

  strong {
    color: var(--text-dim);
    font-weight: 500;
  }

  > span:first-child {
    min-width: 0;
    flex: 1;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
}

.palette-hint {
  font-family: var(--font-mono);
  font-size: 9px;
}

.footer-assets {
  height: 18px;
  padding: 0 6px;
  border: 1px solid rgba(140, 232, 157, 0.24);
  border-radius: 4px;
  color: var(--accent);
  background: var(--accent-soft);
  font-size: 9.5px;
  cursor: pointer;

  &:hover {
    background: rgba(140, 232, 157, 0.18);
  }
}

@media (max-width: 900px) {
  .palette-hint,
  .tab-count {
    display: none;
  }
}
</style>
