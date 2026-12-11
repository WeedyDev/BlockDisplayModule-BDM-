<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { assetLibrary, useAssetsStore } from '../minecraft/assets'

const props = defineProps<{
  kind: 'block' | 'item'
  id: string
  fallback?: string
}>()

const assets = useAssetsStore()
const host = ref<HTMLElement | null>(null)
const url = ref<string | null>(null)
const visible = ref(false)

let observer: IntersectionObserver | null = null
let token = 0

async function load() {
  if (!assets.ready || !visible.value) return

  const current = ++token
  const texture = assetLibrary.iconTexture(props.kind, props.id)
  if (!texture) {
    url.value = null
    return
  }

  const next = await assetLibrary.iconUrl(texture)
  if (current === token) url.value = next
}

function disconnect() {
  observer?.disconnect()
  observer = null
}

watch(
  () => [assets.revision, props.kind, props.id],
  () => {
    url.value = null
    void load()
  },
)

onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') {
    visible.value = true
    void load()
    return
  }

  observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return
      visible.value = true
      disconnect()
      void load()
    },
    { rootMargin: '160px' },
  )

  if (host.value) observer.observe(host.value)
})

onBeforeUnmount(() => {
  disconnect()
  token++
})
</script>

<template>
  <span
    ref="host"
    class="asset-icon"
    :style="!url && fallback ? { background: fallback } : undefined"
  >
    <img v-if="url" :src="url" alt="" draggable="false" />
  </span>
</template>

<style scoped lang="scss">
.asset-icon {
  width: 24px;
  height: 24px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 4px;
  overflow: hidden;
  background-size: cover;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.14);

  img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    image-rendering: pixelated;
    padding: 1px;
  }
}
</style>
