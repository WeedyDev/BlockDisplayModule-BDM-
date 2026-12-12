<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { useProjectStore } from './state/project'
import { useAssetsStore } from './minecraft/assets'
import TopBar from './ui/TopBar.vue'
import Outliner from './ui/Outliner.vue'
import RightDock from './ui/RightDock.vue'
import StatusBar from './ui/StatusBar.vue'
import ExportDialog from './ui/ExportDialog.vue'
import AssetsDialog from './ui/AssetsDialog.vue'
import Viewport from './editor/Viewport.vue'
import { useLayout } from './ui/layout'

const store = useProjectStore()
const assets = useAssetsStore()
const layout = useLayout()

const shellStyle = computed(() => ({
  '--outliner-width': `${layout.outliner}px`,
  '--right-width': `${layout.right}px`,
  '--palette-height': `${layout.palette}px`,
}))

let saveTimer: number | undefined

watch(
  () => [store.displays, store.projectName, store.mcVersion],
  () => {
    if (saveTimer) window.clearTimeout(saveTimer)
    saveTimer = window.setTimeout(() => store.saveToStorage(), 400)
  },
  { deep: true },
)

function isTyping(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  return (
    element.tagName === 'INPUT' ||
    element.tagName === 'TEXTAREA' ||
    element.tagName === 'SELECT' ||
    element.isContentEditable
  )
}

function handleKeydown(event: KeyboardEvent) {
  if (assets.dialogOpen) {
    if (event.key === 'Escape') assets.closeDialog()
    return
  }

  if (store.exportOpen) {
    if (event.key === 'Escape') store.closeExport()
    return
  }

  if (isTyping(event.target)) return

  const modifier = event.ctrlKey || event.metaKey
  const key = event.key.toLowerCase()

  if (modifier && key === 'z') {
    event.preventDefault()
    if (event.shiftKey) store.redo()
    else store.undo()
    return
  }

  if (modifier && key === 'y') {
    event.preventDefault()
    store.redo()
    return
  }

  if (modifier && key === 'd') {
    event.preventDefault()
    if (store.selectedId) store.duplicateDisplay(store.selectedId)
    return
  }

  if (event.key === 'Delete' || event.key === 'Backspace') {
    if (store.selectedId) {
      event.preventDefault()
      store.removeDisplay(store.selectedId)
    }
    return
  }

  if (modifier) return

  switch (key) {
    case 'v':
      store.setTool('translate')
      break
    case 'r':
      store.setTool('rotate')
      break
    case 's':
      store.setTool('scale')
      break
    case 'p':
      store.setTool('pivot')
      break
    case 'f':
      store.requestFocus()
      break
    case 'g':
      store.toggleGrid()
      break
    case 'escape':
      store.select(null)
      break
  }
}

function handleBeforeUnload() {
  store.saveToStorage()
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown)
  window.addEventListener('beforeunload', handleBeforeUnload)
  void (async () => {
    await assets.restore()
    if (!assets.ready) assets.openDialog()
  })()
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  if (saveTimer) window.clearTimeout(saveTimer)
})
</script>

<template>
  <div class="app-shell" :style="shellStyle">
    <TopBar />
    <Outliner />
    <Viewport />
    <RightDock />
    <StatusBar />
    <ExportDialog v-if="store.exportOpen" />
    <AssetsDialog v-if="assets.dialogOpen" />
  </div>
</template>
