<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ExternalLink,
  FileArchive,
  HardDriveDownload,
  Loader2,
  Package,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from '@lucide/vue'
import { useAssetsStore } from '../minecraft/assets'

const store = useAssetsStore()

const eulaChecked = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

const isInstalled = computed(
  () => store.status === 'ready' && store.installedVersion === store.version,
)

const versions = computed(() => {
  const list = store.availableVersions.length ? store.availableVersions : [store.version]
  return list.includes(store.version) ? list : [store.version, ...list]
})

const sizeLabel = computed(() =>
  store.installedSize ? `${(store.installedSize / (1024 * 1024)).toFixed(1)} MB` : '',
)

const percent = computed(() => Math.round(store.progress * 100))

function close() {
  store.closeDialog()
}

function accept() {
  if (!eulaChecked.value) return
  store.acceptEula()
}

function chooseFile() {
  fileInput.value?.click()
}

async function handleFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  await store.installFile(file)
}

function handleKey(event: KeyboardEvent) {
  if (event.key === 'Escape') close()
}

onMounted(() => {
  window.addEventListener('keydown', handleKey)
  if (store.eulaAccepted) void store.ensureManifest()
})

onBeforeUnmount(() => window.removeEventListener('keydown', handleKey))
</script>

<template>
  <div class="modal-backdrop" @pointerdown.self="close">
    <div class="modal" role="dialog" aria-modal="true" aria-label="Minecraft assets">
      <header class="modal-header">
        <div class="modal-title">
          <span class="modal-icon"><HardDriveDownload :size="16" /></span>
          <div>
            <h2>Minecraft assets</h2>
            <p>Official models and textures, loaded from Mojang</p>
          </div>
        </div>
        <button class="icon-button" title="Close" @click="close"><X :size="16" /></button>
      </header>

      <div class="modal-body">
        <template v-if="!store.eulaAccepted">
          <div class="eula-hero">
            <span class="hero-icon"><ShieldCheck :size="22" /></span>
            <div>
              <h3>Before downloading Minecraft assets</h3>
              <p>
                Block Display Maker does not host or bundle any Mojang files. Your browser downloads
                the official client jar directly from Mojang, keeps it in this browser only, and
                never uploads it.
              </p>
            </div>
          </div>

          <div class="eula-points">
            <div><CheckCircle2 :size="13" /> Official assets stay on your computer</div>
            <div><CheckCircle2 :size="13" /> The raw jar is cached in browser storage</div>
            <div><CheckCircle2 :size="13" /> Nothing is sent to a server</div>
          </div>

          <label class="eula-check">
            <input v-model="eulaChecked" type="checkbox" />
            <span>
              I have read and accept the
              <a href="https://www.minecraft.net/en-us/eula" target="_blank" rel="noreferrer">
                Minecraft End User License Agreement
                <ExternalLink :size="10" />
              </a>
            </span>
          </label>

          <div class="eula-actions">
            <button class="primary-button" :disabled="!eulaChecked" @click="accept">
              <HardDriveDownload :size="14" />
              Accept &amp; continue
            </button>
          </div>

          <div class="notice">
            <AlertTriangle :size="14" />
            <span>
              This project is not an official Minecraft product and is not approved by or associated
              with Mojang or Microsoft. The generated resource pack contains only original JSON and
              your own textures.
            </span>
          </div>
        </template>

        <template v-else>
          <div class="version-row">
            <label class="version-picker">
              <span>Minecraft version</span>
              <div class="select-wrap">
                <select
                  :value="store.version"
                  :disabled="store.busy"
                  @change="store.setVersion(($event.target as HTMLSelectElement).value)"
                >
                  <option v-for="version in versions" :key="version" :value="version">
                    {{ version }}
                  </option>
                </select>
              </div>
            </label>

            <button
              class="primary-button"
              :disabled="store.busy || isInstalled"
              @click="store.download()"
            >
              <Loader2 v-if="store.busy" :size="14" class="spin" />
              <HardDriveDownload v-else :size="14" />
              {{ isInstalled ? 'Installed' : store.busy ? 'Working…' : 'Download & install' }}
            </button>
          </div>

          <div v-if="store.busy" class="progress-card">
            <div class="progress-head">
              <span>{{ store.message }}</span>
              <span v-if="store.status === 'downloading'" class="mono">{{ percent }}%</span>
            </div>
            <div class="progress-track">
              <span
                class="progress-fill"
                :class="{ indeterminate: store.status !== 'downloading' }"
                :style="store.status === 'downloading' ? { width: `${percent}%` } : undefined"
              />
            </div>
          </div>

          <div v-else-if="store.error" class="error-card">
            <AlertTriangle :size="15" />
            <div>
              <strong>Asset setup failed</strong>
              <p>{{ store.error }}</p>
            </div>
            <button class="secondary-button" @click="store.error = null">Dismiss</button>
          </div>

          <div v-else-if="isInstalled" class="ready-card">
            <div class="ready-head">
              <span class="ready-icon"><CheckCircle2 :size="17" /></span>
              <div>
                <strong>Minecraft {{ store.installedVersion }} assets are ready</strong>
                <p>Actual block and item models are now used in the viewport and palettes.</p>
              </div>
            </div>
            <div class="ready-stats">
              <span><Box :size="12" /> {{ store.blockCount.toLocaleString() }} blocks</span>
              <span><Package :size="12" /> {{ store.itemCount.toLocaleString() }} items</span>
              <span class="mono">{{ sizeLabel }}</span>
            </div>
            <div class="ready-actions">
              <button class="ghost-button" :disabled="store.busy" @click="store.download()">
                Re-download
              </button>
              <button class="ghost-button danger" @click="store.remove()">
                <Trash2 :size="12" />
                Remove cached assets
              </button>
            </div>
          </div>

          <div v-else class="idle-card">
            <span class="idle-icon"><FileArchive :size="20" /></span>
            <div>
              <strong>No assets installed for {{ store.version }}</strong>
              <p>
                Download the official client jar to render real block and item models. The first
                download is about 43 MB and is cached in this browser.
              </p>
            </div>
          </div>

          <div class="upload-row">
            <div>
              <strong>Already have a client jar?</strong>
              <p>Use a jar you already own instead of downloading.</p>
            </div>
            <button class="secondary-button" :disabled="store.busy" @click="chooseFile">
              <Upload :size="13" />
              Upload .jar
            </button>
            <input ref="fileInput" type="file" accept=".jar,application/java-archive" hidden @change="handleFile" />
          </div>

          <p class="legal-line">
            Assets are downloaded from Mojang only after acceptance and are stored in this browser.
            Block Display Maker is not an official Minecraft product.
          </p>
        </template>
      </div>

      <footer class="modal-footer">
        <span class="footer-note">
          <ShieldCheck :size="12" />
          No backend · no uploads
        </span>
        <button class="secondary-button" @click="close">Close</button>
      </footer>
    </div>
  </div>
</template>

<style scoped lang="scss">
.modal-backdrop {
  position: fixed;
  inset: 0;
  z-index: 110;
  display: grid;
  place-items: center;
  padding: 24px;
  background: rgba(6, 8, 10, 0.66);
  backdrop-filter: blur(3px);
}

.modal {
  width: min(660px, 100%);
  max-height: min(86vh, 760px);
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
  color: #8fb4ff;
  background: rgba(90, 140, 255, 0.1);
  border: 1px solid rgba(120, 160, 255, 0.2);
}

.modal-body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 14px;
  overflow-y: auto;
}

.eula-hero {
  display: flex;
  gap: 11px;

  h3 {
    margin: 1px 0 5px;
    font-size: 13px;
    font-weight: 600;
  }

  p {
    margin: 0;
    font-size: 11px;
    line-height: 1.6;
    color: var(--text-dim);
  }
}

.hero-icon {
  width: 40px;
  height: 40px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 10px;
  color: #57d38c;
  background: rgba(87, 211, 140, 0.09);
  border: 1px solid rgba(87, 211, 140, 0.2);
}

.eula-points {
  display: grid;
  gap: 6px;
  padding: 10px 11px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--bg-inset);
  font-size: 10.5px;
  color: var(--text-dim);

  div {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  svg {
    color: #57d38c;
  }
}

.eula-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  padding: 10px 11px;
  border: 1px solid rgba(140, 232, 157, 0.24);
  border-radius: 7px;
  background: var(--accent-soft);
  font-size: 11px;
  line-height: 1.5;
  color: var(--text);
  cursor: pointer;

  input {
    width: 14px;
    height: 14px;
    margin-top: 1px;
    accent-color: var(--accent);
    flex: 0 0 auto;
  }

  a {
    display: inline-flex;
    align-items: center;
    gap: 3px;
    color: var(--accent-strong);
    text-decoration: none;

    &:hover {
      text-decoration: underline;
    }
  }
}

.eula-actions {
  display: flex;
  justify-content: flex-end;
}

.notice {
  display: flex;
  gap: 8px;
  padding: 9px 10px;
  border: 1px solid var(--border);
  border-radius: 7px;
  color: var(--text-faint);
  font-size: 10.5px;
  line-height: 1.5;

  svg {
    flex: 0 0 auto;
    margin-top: 1px;
    color: #c8a04a;
  }
}

.version-row {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 12px;
}

.version-picker {
  display: flex;
  flex-direction: column;
  gap: 5px;
  font-size: 10.5px;
  color: var(--text-dim);
}

.select-wrap select {
  width: 170px;
  height: 30px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 6px;
  outline: 0;
  color: var(--text);
  background: var(--bg-input);
  font-family: var(--font-mono);
  font-size: 11px;
  cursor: pointer;

  &:focus {
    border-color: var(--accent);
  }
}

.progress-card {
  display: flex;
  flex-direction: column;
  gap: 7px;
  padding: 11px;
  border: 1px solid var(--border);
  border-radius: 7px;
  background: var(--bg-inset);
}

.progress-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  font-size: 10.5px;
  color: var(--text-dim);

  .mono {
    font-family: var(--font-mono);
    color: var(--accent);
  }
}

.progress-track {
  height: 5px;
  border-radius: 3px;
  background: #171a1f;
  overflow: hidden;
}

.progress-fill {
  display: block;
  height: 100%;
  border-radius: 3px;
  background: linear-gradient(90deg, #7edb92, #aef5bb);
  transition: width 0.15s linear;

  &.indeterminate {
    width: 35%;
    animation: slide 1.1s ease-in-out infinite;
  }
}

@keyframes slide {
  0% {
    transform: translateX(-100%);
  }
  100% {
    transform: translateX(390%);
  }
}

.spin {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}

.error-card {
  display: flex;
  align-items: flex-start;
  gap: 9px;
  padding: 10px 11px;
  border: 1px solid rgba(255, 90, 90, 0.26);
  border-radius: 7px;
  background: rgba(255, 90, 90, 0.07);

  svg {
    flex: 0 0 auto;
    color: #ff8f8f;
    margin-top: 1px;
  }

  strong {
    font-size: 11px;
    font-weight: 600;
    color: #ffb0b0;
  }

  p {
    margin: 2px 0 0;
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--text-dim);
  }

  .secondary-button {
    margin-left: auto;
    flex: 0 0 auto;
  }
}

.ready-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 12px;
  border: 1px solid rgba(87, 211, 140, 0.24);
  border-radius: 8px;
  background: rgba(87, 211, 140, 0.06);
}

.ready-head {
  display: flex;
  gap: 9px;

  strong {
    font-size: 12px;
    font-weight: 600;
  }

  p {
    margin: 2px 0 0;
    font-size: 10.5px;
    color: var(--text-dim);
  }
}

.ready-icon {
  width: 30px;
  height: 30px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 8px;
  color: #57d38c;
  background: rgba(87, 211, 140, 0.1);
  border: 1px solid rgba(87, 211, 140, 0.2);
}

.ready-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  font-size: 10.5px;
  color: var(--text-dim);

  span {
    display: inline-flex;
    align-items: center;
    gap: 5px;
  }

  .mono {
    font-family: var(--font-mono);
    color: var(--text-faint);
  }
}

.ready-actions {
  display: flex;
  gap: 6px;
}

.ghost-button {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 26px;
  padding: 0 8px;
  border: 1px solid var(--border);
  border-radius: 5px;
  color: var(--text-dim);
  background: transparent;
  font-size: 10.5px;
  cursor: pointer;

  &:hover:not(:disabled) {
    color: var(--text);
    background: var(--bg-hover);
  }

  &.danger {
    color: #ff9a9a;
    border-color: rgba(255, 90, 90, 0.22);

    &:hover:not(:disabled) {
      background: rgba(255, 90, 90, 0.09);
    }
  }
}

.idle-card,
.upload-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 11px;
  border: 1px dashed var(--border-strong);
  border-radius: 8px;

  strong {
    font-size: 11.5px;
    font-weight: 600;
  }

  p {
    margin: 2px 0 0;
    font-size: 10.5px;
    line-height: 1.5;
    color: var(--text-faint);
  }
}

.idle-icon {
  width: 36px;
  height: 36px;
  display: grid;
  place-items: center;
  flex: 0 0 auto;
  border-radius: 9px;
  color: var(--text-faint);
  background: var(--bg-inset);
  border: 1px solid var(--border);
}

.upload-row {
  border-style: solid;
  border-color: var(--border);
  background: var(--bg-inset);

  .secondary-button {
    margin-left: auto;
    flex: 0 0 auto;
  }
}

.legal-line {
  margin: 0;
  font-size: 10px;
  line-height: 1.5;
  color: var(--text-faint);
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

.footer-note {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  font-size: 10px;
  color: var(--text-faint);
}

@media (max-width: 560px) {
  .version-row {
    flex-direction: column;
    align-items: stretch;
  }

  .select-wrap select {
    width: 100%;
  }
}
</style>
