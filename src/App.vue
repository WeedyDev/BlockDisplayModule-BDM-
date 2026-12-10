<script setup lang="ts">
import { onBeforeUnmount, onMounted, watch } from 'vue'
import { useProjectStore } from './state/project'
import TopBar from './ui/TopBar.vue'
import Outliner from './ui/Outliner.vue'
import Inspector from './ui/Inspector.vue'
import Palette from './ui/Palette.vue'
import StatusBar from './ui/StatusBar.vue'
import ExportDialog from './ui/ExportDialog.vue'
import Viewport from './editor/Viewport.vue'

const store = useProjectStore()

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

  switch (key) {
    case 'w':
      store.setTool('translate')
      break
    case 'e':
      store.setTool('rotate')
      break
    case 'r':
      store.setTool('scale')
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
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKeydown)
  window.removeEventListener('beforeunload', handleBeforeUnload)
  if (saveTimer) window.clearTimeout(saveTimer)
})
</script>

<template>
  <div class="app-shell">
    <TopBar />
    <Outliner />
    <Viewport />
    <Inspector />
    <Palette />
    <StatusBar />
    <ExportDialog v-if="store.exportOpen" />
  </div>
</template>
