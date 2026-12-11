<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { Check, Copy, Download, FileJson, Info, X } from '@lucide/vue'
import { useProjectStore } from '../state/project'
import { useAssetsStore } from '../minecraft/assets'
import { buildExport } from '../minecraft/export'

const store = useProjectStore()
const assets = useAssetsStore()

const includeCleanup = ref(true)
const copied = ref(false)
const textarea = ref<HTMLTextAreaElement | null>(null)
let copyTimer: number | undefined

const commands = computed(() =>
  buildExport(store.displays, store.mcVersion, { includeCleanup: includeCleanup.value }),
)

const visibleCount = computed(() => store.displays.filter((display) => display.visible).length)

const fileBase = computed(() => {
  const name = store.projectName.trim().toLowerCase().replace(/[^a-z0-9-_]+/g, '-')
  return name || 'scene'
})

function close() {
  store.closeExport()
}

function handleKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

onMounted(() => window.addEventListener('keydown', handleKey))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleKey)
  if (copyTimer) window.clearTimeout(copyTimer)
})

async function copyCommands() {
  if (!commands.value) return
  try {
    await navigator.clipboard.writeText(commands.value)
  } catch {
    const area = textarea.value
    if (area) {
      area.focus()
      area.select()
      document.execCommand('copy')
    }
  }
  copied.value = true
  if (copyTimer) window.clearTimeout(copyTimer)
  copyTimer = window.setTimeout(() => {
    copied.value = false
  }, 1500)
}

function downloadText(filename: string, text: string, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([text], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

function downloadFunction() {
  if (!commands.value) return
  downloadText(`${fileBase.value}.mcfunction`, `${commands.value}\n`)
}

function downloadProject() {
  const json = JSON.stringify(store.toProjectFile(), null, 2)
  downloadText(`${fileBase.value}.bdm.json`, json, 'application/json')
}
</script>

<template>
  <div class="modal-backdrop" @pointerdown.self="close">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Export commands">
      <header class="modal-header">
        <div class="modal-title">
          <span class="modal-icon"><Download :size="16" /></span>
          <div>
            <h2>Export scene</h2>
            <p>
              Minecraft {{ store.mcVersion }} · {{ visibleCount }} visible display{{
                visibleCount === 1 ? '' : 's'
              }}
            </p>
          </div>
        </div>
        <button class="icon-button" title="Close" @click="close"><X :size="16" /></button>
      </header>

      <div class="modal-body">
        <div v-if="!assets.ready" class="notice">
          <Info :size="14" />
          <span>
            Preview geometry is a placeholder until official Mojang assets load. Commands already use
            the selected block items and the exact scene transforms.
          </span>
        </div>
        <div v-else class="notice ready">
          <Info :size="14" />
          <span>
            Commands use the selected block items and the exact scene transforms. Previewing with
            Minecraft {{ assets.installedVersion }} assets.
          </span>
        </div>

        <div class="export-meta">
          <label class="check-row">
            <input v-model="includeCleanup" type="checkbox" />
            <span>Include cleanup commands</span>
          </label>
          <span class="meta-note">Tag: <code>bdm</code></span>
        </div>

        <div v-if="commands" class="command-stage">
          <textarea ref="textarea" :value="commands" readonly spellcheck="false" />
        </div>
        <div v-else class="command-empty">
          <span>Nothing to export yet.</span>
          <small>Add a visible block or item display first.</small>
        </div>
      </div>

      <footer class="modal-footer">
        <button class="ghost-button" @click="downloadProject">
          <FileJson :size="13" />
          Project JSON
        </button>

        <div class="footer-right">
          <button class="secondary-button" :disabled="!commands" @click="downloadFunction">
            <Download :size="14" />
            .mcfunction
          </button>
          <button class="primary-button" :disabled="!commands" @click="copyCommands">
            <Check v-if="copied" :size="14" />
            <Copy v-else :size="14" />
            {{ copied ? 'Copied' : 'Copy all' }}
          </button>
        </div>
      </footer>
    </div>
  </div>
</template>

<style scoped lang="scss">
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 100;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(6, 8, 10, 0.66);
  backdrop-filter: blur(3px);
}

.modal {
  width: min(760px, 100%);
  max-height: min(82vh, 720px);
  display: flex;
  flex-direction: column;
  background: var(--bg-raised);
  border: 1px solid var(--border-strong);
  border-radius: 12px;
  box-shadow: 0 30px 90px rgba(0, 0, 0, 0.6);
  overflow: hidden;
}

.modal-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 12px 14px;
  border-bottom: 1px solid var(--border);
  flex: 0 0 auto;
}

.modal-title {
  display: flex;
  align-items: center;
  gap: 10px;

  h2 {
    margin: 0;
    font-size: 14px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }

  p {
    margin: 1px 0 0;
    font-size: 10.5px;
    color: var(--text-faint);
  }
}

.modal-icon {
  width: 34px;
  height: 34px;
  display: grid;
  place-items: center;
  border-radius: 8px;
  color: var(--accent);
  background: var(--accent-soft);
  border: 1px solid rgba(140, 232, 157, 0.22);
}

.modal-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px 14px;
  overflow: hidden;
}

.notice {
  display: flex;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid rgba(120, 160, 255, 0.16);
  border-radius: 7px;
  background: rgba(90, 140, 255, 0.06);
  color: var(--text-dim);
  font-size: 10.5px;
  line-height: 1.5;

  svg {
    flex: 0 0 auto;
    margin-top: 1px;
    color: #8fb4ff;
  }

  &.ready {
    border-color: rgba(87, 211, 140, 0.16);
    background: rgba(87, 211, 140, 0.05);

    svg {
      color: #6fdd9e;
    }
  }
}

.export-meta {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.check-row {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  font-size: 11px;
  color: var(--text-dim);
  cursor: pointer;

  input {
    width: 13px;
    height: 13px;
    accent-color: var(--accent);
  }
}

.meta-note {
  font-size: 10px;
  color: var(--text-faint);

  code {
    font-family: var(--font-mono);
    color: var(--text-dim);
  }
}

.command-stage {
  flex: 1;
  min-height: 220px;
  display: flex;

  textarea {
    flex: 1;
    width: 100%;
    resize: none;
    padding: 10px 12px;
    border: 1px solid var(--border);
    border-radius: 8px;
    outline: 0;
    background: #101216;
    color: #cfe0ff;
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.6;
    white-space: pre;
    overflow: auto;
    tab-size: 2;
  }
}

.command-empty {
  flex: 1;
  min-height: 220px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  border: 1px dashed var(--border-strong);
  border-radius: 8px;
  color: var(--text-dim);
  font-size: 12px;

  small {
    font-size: 10.5px;
    color: var(--text-faint);
  }
}

.modal-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 11px 14px;
  border-top: 1px solid var(--border);
  flex: 0 0 auto;
}

.footer-right {
  display: flex;
  align-items: center;
  gap: 8px;
}
</style>
