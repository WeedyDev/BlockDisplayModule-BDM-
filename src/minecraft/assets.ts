import { defineStore } from 'pinia'
import { del as idbDelete, get as idbGet, set as idbSet } from 'idb-keyval'
import { MemoryReader, normalizeAssetPath, ZipReader, type AssetReader } from './zip'
import {
  fetchManifest,
  SUPPORTED_VERSIONS,
  supportedReleases,
  type VersionDetails,
  type VersionManifest,
} from './versions'
import {
  buildMeshData,
  modelFilePath,
  resolveItemModelId,
  resolveModel,
  resolveTexture,
  selectBlockVariant,
  splitResourceId,
  textureFilePath,
  type BlockStateJson,
  type ItemModelDefinition,
  type MeshGroup,
  type RawModel,
} from './model'
import { blockEntry, itemEntry, prettyName } from '../state/catalog'
import { useProjectStore } from '../state/project'
import type { BlockEntry, ItemEntry } from '../state/types'

const EULA_KEY = 'bdm.eula.v1'
const META_KEY = 'bdm.assets.meta.v1'
const VERSION_KEY = 'bdm.assets.version.v1'
const jarKey = (version: string): string => `bdm.jar.${version}`
const folderKey = (version: string): string => `bdm.folder.${version}`

export type AssetStatus =
  | 'idle'
  | 'manifest'
  | 'downloading'
  | 'verifying'
  | 'indexing'
  | 'ready'
  | 'error'

export type AssetSourceKind = 'client' | 'zip' | 'folder' | 'download'

interface StoredMeta {
  version: string
  size: number
  downloadedAt: number
  sourceName?: string
  sourceKind?: AssetSourceKind
  entryCount?: number
}

interface StoredFolderEntry {
  path: string
  blob: Blob
}

export interface Catalog {
  blocks: BlockEntry[]
  items: ItemEntry[]
}

/**
 * Non-reactive holder for the extracted client jar. Vue components only see
 * counts and status through the Pinia store below.
 */
class AssetLibrary {
  reader: AssetReader | null = null
  version: string | null = null
  revision = 0

  private readonly modelCache = new Map<string, RawModel | null>()
  private readonly meshCache = new Map<string, MeshGroup[]>()
  private readonly textureBlobs = new Map<string, Promise<Blob | null>>()
  private readonly iconUrls = new Map<string, Promise<string | null>>()
  private readonly iconObjectUrls = new Set<string>()

  get loaded(): boolean {
    return this.reader !== null
  }

  use(reader: AssetReader, version: string): void {
    this.clearIconUrls()
    this.reader = reader
    this.version = version
    this.modelCache.clear()
    this.meshCache.clear()
    this.textureBlobs.clear()
    this.revision++
  }

  clear(): void {
    this.clearIconUrls()
    this.reader = null
    this.version = null
    this.modelCache.clear()
    this.meshCache.clear()
    this.textureBlobs.clear()
    this.revision++
  }

  buildCatalog(): Catalog {
    const reader = this.reader
    if (!reader) return { blocks: [], items: [] }

    const lang = this.readLang()
    let blockPaths = reader
      .names('assets/minecraft/blockstates/')
      .filter((name) => name.endsWith('.json'))
      .map((name) => name.slice('assets/minecraft/blockstates/'.length, -'.json'.length))

    // A textures-only resource pack has no blockstates. Build a usable palette
    // from the block textures so the pack still works on its own.
    if (!blockPaths.length) {
      blockPaths = reader
        .names('assets/minecraft/textures/block/')
        .filter((name) => name.endsWith('.png'))
        .map((name) => name.slice('assets/minecraft/textures/block/'.length, -'.png'.length))
        .filter((path) => path && !path.includes('/'))
    }

    const modernItems = reader
      .names('assets/minecraft/items/')
      .filter((name) => name.endsWith('.json'))

    let itemIds: string[]
    if (modernItems.length) {
      // 1.21.4+ ships one item definition per real item; this is exact.
      itemIds = modernItems.map(
        (name) => `minecraft:${name.slice('assets/minecraft/items/'.length, -'.json'.length)}`,
      )
    } else {
      // 1.21.1 and older: derive from lang keys plus block item models.
      // Scanning models/item alone would include submodels such as bow_pulling_0.
      const modelPaths = new Set(
        reader
          .names('assets/minecraft/models/item/')
          .filter((name) => name.endsWith('.json'))
          .map((name) => name.slice('assets/minecraft/models/item/'.length, -'.json'.length)),
      )

      const ids = new Set<string>()
      for (const key of Object.keys(lang)) {
        if (!key.startsWith('item.minecraft.')) continue
        const path = key.slice('item.minecraft.'.length)
        if (path.includes('.') || !modelPaths.has(path)) continue
        ids.add(`minecraft:${path}`)
      }
      for (const path of blockPaths) {
        if (path === 'air' || !modelPaths.has(path)) continue
        ids.add(`minecraft:${path}`)
      }

      // Texture-only packs: expose each item texture as a sprite item.
      if (!ids.size) {
        for (const name of reader.names('assets/minecraft/textures/item/')) {
          if (!name.endsWith('.png')) continue
          const path = name.slice('assets/minecraft/textures/item/'.length, -'.png'.length)
          if (path && !path.includes('/')) ids.add(`minecraft:${path}`)
        }
      }

      itemIds = [...ids]
    }

    const blocks = blockPaths
      .map((path) => {
        const id = `minecraft:${path}`
        return {
          ...blockEntry(id),
          name: lang[`block.minecraft.${path}`] ?? prettyName(id),
          category: 'Blocks',
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))

    const items = itemIds
      .map((id) => {
        const path = splitResourceId(id).path
        return {
          ...itemEntry(id),
          name:
            lang[`item.minecraft.${path}`] ??
            lang[`block.minecraft.${path}`] ??
            prettyName(id),
          category: 'Items',
        }
      })
      .sort((a, b) => a.name.localeCompare(b.name))

    return { blocks, items }
  }

  buildBlockModel(blockId: string, properties: Record<string, string>): MeshGroup[] {
    const key = `block:${blockId}:${JSON.stringify(properties)}`
    const cached = this.meshCache.get(key)
    if (cached) return cached

    const reader = this.reader
    if (!reader) return []

    const { namespace, path } = splitResourceId(blockId)
    const statePath = `assets/${namespace}/blockstates/${path}.json`
    let state: BlockStateJson
    try {
      state = reader.readJSON<BlockStateJson>(statePath)
    } catch {
      const texture = this.blockFallbackTexture(blockId)
      if (!texture) return []
      const groups = buildMeshData(
        { id: blockId, textures: { all: texture }, elements: [], display: {} },
        'cube',
      )
      if (groups.length) this.meshCache.set(key, groups)
      return groups
    }

    const variants = selectBlockVariant(state, properties)
    const groups: MeshGroup[] = []

    for (const variant of variants) {
      const model = resolveModel(variant.model, (id) => this.readModel(id))
      const mesh = buildMeshData(model, 'cube')
      if (!mesh.length) continue
      applyBlockStateRotation(mesh, variant.x ?? 0, variant.y ?? 0)
      groups.push(...mesh)
    }

    this.meshCache.set(key, groups)
    return groups
  }

  buildItemModel(itemId: string): MeshGroup[] {
    const key = `item:${itemId}`
    const cached = this.meshCache.get(key)
    if (cached) return cached

    const reader = this.reader
    if (!reader) return []

    const { path } = splitResourceId(itemId)
    const definitionPath = `assets/minecraft/items/${path}.json`

    if (reader.has(definitionPath)) {
      try {
        const definition = reader.readJSON<{ model?: ItemModelDefinition | string }>(definitionPath)
        const modelId = resolveItemModelId(definition.model)
        if (modelId) {
          const groups = buildMeshData(
            resolveModel(modelId, (id) => this.readModel(id)),
            'sprite',
          )
          if (groups.length) {
            this.meshCache.set(key, groups)
            return groups
          }
        }
      } catch {
        // Fall through to legacy models / textures.
      }
    }

    const legacyModel = `assets/minecraft/models/item/${path}.json`
    if (reader.has(legacyModel)) {
      const groups = buildMeshData(
        resolveModel(`minecraft:item/${path}`, (id) => this.readModel(id)),
        'sprite',
      )
      if (groups.length) {
        this.meshCache.set(key, groups)
        return groups
      }
    }

    const blockstatePath = `assets/minecraft/blockstates/${path}.json`
    if (reader.has(blockstatePath)) {
      const groups = this.buildBlockModel(itemId, {})
      if (groups.length) {
        this.meshCache.set(key, groups)
        return groups
      }
    }

    const texture = this.itemFallbackTexture(itemId)
    if (texture) {
      const groups = buildMeshData(
        { id: itemId, textures: { layer0: texture }, elements: [], display: {} },
        'sprite',
      )
      this.meshCache.set(key, groups)
      return groups
    }

    this.meshCache.set(key, [])
    return []
  }

  iconTexture(kind: 'block' | 'item', id: string): string | null {
    if (!this.reader) return null

    if (kind === 'item') {
      const { path } = splitResourceId(id)
      const definitionPath = `assets/minecraft/items/${path}.json`
      if (this.reader.has(definitionPath)) {
        try {
          const definition = this.reader.readJSON<{ model?: ItemModelDefinition | string }>(
            definitionPath,
          )
          const modelId = resolveItemModelId(definition.model)
          if (modelId) {
            const model = resolveModel(modelId, (model) => this.readModel(model))
            const texture = pickPreviewTexture(model.textures)
            if (texture) return texture
          }
        } catch {
          // Use the raw texture below.
        }
      }
      const legacyModel = `assets/minecraft/models/item/${path}.json`
      if (this.reader.has(legacyModel)) {
        try {
          const model = resolveModel(`minecraft:item/${path}`, (model) => this.readModel(model))
          const texture = pickPreviewTexture(model.textures)
          if (texture) return texture
        } catch {
          // Use the raw texture below.
        }
      }
      return this.itemFallbackTexture(id)
    }

    const { namespace, path } = splitResourceId(id)
    try {
      const state = this.reader.readJSON<BlockStateJson>(
        `assets/${namespace}/blockstates/${path}.json`,
      )
      const variant = selectBlockVariant(state, {})[0]
      if (!variant) return this.blockFallbackTexture(id)
      const model = resolveModel(variant.model, (model) => this.readModel(model))
      return pickBlockIconTexture(model.textures) ?? this.blockFallbackTexture(id)
    } catch {
      return this.blockFallbackTexture(id)
    }
  }

  async getTextureBlob(texturePath: string): Promise<Blob | null> {
    const cached = this.textureBlobs.get(texturePath)
    if (cached) return cached

    const promise = (async (): Promise<Blob | null> => {
      const reader = this.reader
      if (!reader) return null
      const file = textureFilePath(texturePath)
      if (!reader.has(file)) return null
      return new Blob([toArrayBuffer(reader.read(file))], { type: 'image/png' })
    })()

    this.textureBlobs.set(texturePath, promise)
    return promise
  }

  iconUrl(texturePath: string): Promise<string | null> {
    const cached = this.iconUrls.get(texturePath)
    if (cached) return cached

    const promise = this.getTextureBlob(texturePath).then((blob) => {
      if (!blob) return null
      const url = URL.createObjectURL(blob)
      this.iconObjectUrls.add(url)
      return url
    })

    this.iconUrls.set(texturePath, promise)
    return promise
  }

  private clearIconUrls(): void {
    for (const url of this.iconObjectUrls) URL.revokeObjectURL(url)
    this.iconObjectUrls.clear()
    this.iconUrls.clear()
  }

  private readModel(id: string): RawModel | null {
    const reader = this.reader
    if (!reader) return null

    const cached = this.modelCache.get(id)
    if (cached !== undefined) return cached

    const path = modelFilePath(id)
    let model: RawModel | null = null
    if (reader.has(path)) {
      try {
        model = reader.readJSON<RawModel>(path)
      } catch {
        model = null
      }
    }

    this.modelCache.set(id, model)
    return model
  }

  private readLang(): Record<string, string> {
    const reader = this.reader
    if (!reader) return {}
    try {
      return reader.readJSON<Record<string, string>>('assets/minecraft/lang/en_us.json')
    } catch {
      return {}
    }
  }

  private itemFallbackTexture(itemId: string): string | null {
    const reader = this.reader
    if (!reader) return null
    const { namespace, path } = splitResourceId(itemId)
    for (const folder of ['item', 'block']) {
      const candidate = `${namespace === 'minecraft' ? '' : `${namespace}:`}${folder}/${path}`
      if (reader.has(`assets/${namespace}/textures/${folder}/${path}.png`)) return candidate
    }
    return null
  }

  private blockFallbackTexture(blockId: string): string | null {
    const reader = this.reader
    if (!reader) return null
    const { namespace, path } = splitResourceId(blockId)
    for (const folder of ['block', 'item']) {
      const candidate = `${namespace === 'minecraft' ? '' : `${namespace}:`}${folder}/${path}`
      if (reader.has(`assets/${namespace}/textures/${folder}/${path}.png`)) return candidate
    }
    return null
  }
}

export const assetLibrary = new AssetLibrary()

function pickPreviewTexture(textures: Record<string, string>): string | null {
  const candidates = ['layer0', 'particle', 'all', 'top', 'side', 'north']
  for (const key of candidates) {
    const texture = resolveTexture(textures[key], textures)
    if (texture) return texture
  }
  for (const key of Object.keys(textures)) {
    const texture = resolveTexture(textures[key], textures)
    if (texture) return texture
  }
  return null
}

function pickBlockIconTexture(textures: Record<string, string>): string | null {
  const candidates = ['top', 'all', 'side', 'north', 'particle']
  for (const key of candidates) {
    const texture = resolveTexture(textures[key], textures)
    if (texture) return texture
  }
  return pickPreviewTexture(textures)
}

function applyBlockStateRotation(groups: MeshGroup[], xDeg: number, yDeg: number): void {
  if (!xDeg && !yDeg) return

  const xRad = (xDeg * Math.PI) / 180
  const yRad = (yDeg * Math.PI) / 180
  const cx = Math.cos(xRad)
  const sx = Math.sin(xRad)
  const cy = Math.cos(yRad)
  const sy = Math.sin(yRad)

  for (const group of groups) {
    for (let i = 0; i < group.positions.length; i += 3) {
      let x = group.positions[i] as number
      let y = group.positions[i + 1] as number
      let z = group.positions[i + 2] as number

      if (xDeg) {
        const ny = y * cx - z * sx
        const nz = y * sx + z * cx
        y = ny
        z = nz
      }
      if (yDeg) {
        const nx = x * cy + z * sy
        const nz = -x * sy + z * cy
        x = nx
        z = nz
      }

      group.positions[i] = x
      group.positions[i + 1] = y
      group.positions[i + 2] = z
    }
  }
}

async function downloadWithProgress(
  url: string,
  expectedSize: number,
  onProgress: (received: number, total: number) => void,
): Promise<Uint8Array> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`Client download failed (${response.status})`)

  const total = Number(response.headers.get('content-length')) || expectedSize
  if (!response.body) {
    const buffer = new Uint8Array(await response.arrayBuffer())
    onProgress(buffer.byteLength, buffer.byteLength)
    return buffer
  }

  const body = response.body.getReader()
  const chunks: Uint8Array[] = []
  let received = 0

  for (;;) {
    const { done, value } = await body.read()
    if (done) break
    if (value) {
      chunks.push(value)
      received += value.byteLength
      onProgress(received, total)
    }
  }

  const output = new Uint8Array(received)
  let offset = 0
  for (const chunk of chunks) {
    output.set(chunk, offset)
    offset += chunk.byteLength
  }
  return output
}

async function sha1Hex(bytes: Uint8Array): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', toArrayBuffer(bytes))
  return [...new Uint8Array(digest)]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  if (
    bytes.byteOffset === 0 &&
    bytes.byteLength === bytes.buffer.byteLength &&
    bytes.buffer instanceof ArrayBuffer
  ) {
    return bytes.buffer
  }
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  return copy.buffer
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

export const useAssetsStore = defineStore('assets', {
  state: () => ({
    eulaAccepted: localStorage.getItem(EULA_KEY) === 'yes',
    dialogOpen: false,
    status: 'idle' as AssetStatus,
    message: '',
    progress: 0,
    error: null as string | null,
    warning: null as string | null,
    version: localStorage.getItem(VERSION_KEY) ?? '26.4',
    availableVersions: [...SUPPORTED_VERSIONS] as string[],
    manifestLoaded: false,
    installedVersion: null as string | null,
    installedSize: 0,
    sourceName: null as string | null,
    sourceKind: null as AssetSourceKind | null,
    blocks: [] as BlockEntry[],
    items: [] as ItemEntry[],
    revision: 0,
  }),

  getters: {
    ready: (state) => state.status === 'ready' && state.installedVersion !== null,
    busy: (state) =>
      state.status === 'manifest' ||
      state.status === 'downloading' ||
      state.status === 'verifying' ||
      state.status === 'indexing',
    blockCount: (state) => state.blocks.length,
    itemCount: (state) => state.items.length,
    blockNames: (state) => {
      const names: Record<string, string> = {}
      for (const block of state.blocks) names[block.id] = block.name
      return names
    },
    itemNames: (state) => {
      const names: Record<string, string> = {}
      for (const item of state.items) names[item.id] = item.name
      return names
    },
    installedForSelected(): boolean {
      return this.ready && this.installedVersion === this.version
    },
  },

  actions: {
    openDialog() {
      this.dialogOpen = true
    },

    closeDialog() {
      this.dialogOpen = false
    },

    acceptEula() {
      localStorage.setItem(EULA_KEY, 'yes')
      this.eulaAccepted = true
    },

    setVersion(version: string) {
      this.version = version
      localStorage.setItem(VERSION_KEY, version)
    },

    async ensureManifest(): Promise<VersionManifest | null> {
      if (!this.eulaAccepted) return null
      if (this.manifestLoaded) return null
      try {
        const manifest = await fetchManifest()
        this.availableVersions = supportedReleases(manifest)
        this.manifestLoaded = true
        return manifest
      } catch (error) {
        this.error = errorMessage(error)
        return null
      }
    },

    async download(): Promise<void> {
      if (!this.eulaAccepted) {
        this.error = 'Accept the Minecraft EULA before downloading assets.'
        return
      }

      this.error = null
      this.warning = null
      this.progress = 0
      this.status = 'manifest'
      this.message = 'Reading Mojang version manifest…'

      try {
        const manifest = await fetchManifest()
        this.availableVersions = supportedReleases(manifest)
        this.manifestLoaded = true
        const entry = manifest.versions.find((candidate) => candidate.id === this.version)
        if (!entry) throw new Error(`Minecraft ${this.version} was not found in the manifest`)

        this.message = `Fetching metadata for ${this.version}…`
        const detailsResponse = await fetch(entry.url)
        if (!detailsResponse.ok) {
          throw new Error(`Version metadata request failed (${detailsResponse.status})`)
        }
        const details = (await detailsResponse.json()) as VersionDetails
        const client = details.downloads.client

        this.status = 'downloading'
        this.message = `Downloading Minecraft ${this.version} client jar…`
        const bytes = await downloadWithProgress(client.url, client.size, (received, total) => {
          this.progress = total ? Math.min(1, received / total) : 0
          this.message = `Downloading Minecraft ${this.version} — ${formatMegabytes(received)} / ${formatMegabytes(total)}`
        })

        this.status = 'verifying'
        this.progress = 0
        this.message = 'Verifying SHA-1 checksum…'
        const hash = await sha1Hex(bytes)
        if (hash !== client.sha1) {
          throw new Error('Downloaded client jar failed SHA-1 verification. Try again.')
        }

        await this.clearStoredSource(this.version)
        await idbSet(
          jarKey(this.version),
          new Blob([toArrayBuffer(bytes)], { type: 'application/java-archive' }),
        )
        await idbSet(META_KEY, {
          version: this.version,
          size: bytes.byteLength,
          downloadedAt: Date.now(),
          sourceKind: 'download',
          sourceName: `Minecraft ${this.version} client jar`,
        } satisfies StoredMeta)

        this.install(new ZipReader(bytes), this.version, bytes.byteLength, {
          kind: 'download',
          name: `Minecraft ${this.version} client jar`,
        })
        this.syncProjectVersion()
      } catch (error) {
        this.status = 'error'
        this.message = ''
        this.error = errorMessage(error)
      }
    },

    async installFile(file: File): Promise<void> {
      if (!this.eulaAccepted) {
        this.error = 'Accept the Minecraft EULA before loading assets.'
        return
      }

      this.error = null
      this.warning = null
      this.status = 'indexing'
      this.progress = 0
      this.message = `Reading ${file.name}…`

      try {
        const bytes = new Uint8Array(await file.arrayBuffer())
        const reader = new ZipReader(bytes)
        const detected = detectClientVersion(reader)
        if (detected) this.setVersion(detected)

        const version = this.version
        const kind: AssetSourceKind = file.name.toLowerCase().endsWith('.jar') ? 'client' : 'zip'

        this.message = `Saving ${file.name} in this browser…`
        await this.clearStoredSource(version)
        try {
          await idbSet(jarKey(version), file)
          await idbSet(META_KEY, {
            version,
            size: bytes.byteLength,
            downloadedAt: Date.now(),
            sourceKind: kind,
            sourceName: file.name,
          } satisfies StoredMeta)
        } catch (storageError) {
          this.warning = `Could not cache ${file.name}: ${errorMessage(storageError)}. Assets will work until you reload.`
        }

        this.install(reader, version, bytes.byteLength, { kind, name: file.name })
        this.syncProjectVersion()
      } catch (error) {
        this.status = 'error'
        this.message = ''
        this.progress = 0
        this.error = errorMessage(error)
      }
    },

    async installFolder(files: File[], folderName: string): Promise<void> {
      if (!this.eulaAccepted) {
        this.error = 'Accept the Minecraft EULA before loading assets.'
        return
      }

      this.error = null
      this.warning = null
      this.status = 'indexing'
      this.progress = 0
      this.message = `Reading ${folderName}…`

      try {
        const entries: Array<{ path: string; bytes: Uint8Array }> = []
        let total = 0
        let index = 0

        for (const file of files) {
          index++
          const path = normalizeAssetPath(file.webkitRelativePath || file.name)
          if (!isAssetFile(path)) continue

          const bytes = new Uint8Array(await file.arrayBuffer())
          entries.push({ path, bytes })
          total += bytes.byteLength

          if (entries.length % 40 === 0 || index === files.length) {
            this.progress = files.length ? index / files.length : 0
            this.message = `Reading ${folderName} — ${entries.length.toLocaleString()} asset files`
          }
        }

        if (!entries.length) {
          throw new Error(
            'No Minecraft models or textures were found. Pick a resource pack folder or a folder containing assets/minecraft.',
          )
        }

        const version = this.version
        this.progress = 0
        this.message = `Saving ${folderName} in this browser…`
        await this.clearStoredSource(version)

        try {
          const snapshot: StoredFolderEntry[] = entries.map(({ path, bytes }) => ({
            path,
            blob: new Blob([toArrayBuffer(bytes)], { type: 'application/octet-stream' }),
          }))
          await idbSet(folderKey(version), snapshot)
          await idbSet(META_KEY, {
            version,
            size: total,
            downloadedAt: Date.now(),
            sourceKind: 'folder',
            sourceName: folderName,
            entryCount: entries.length,
          } satisfies StoredMeta)
        } catch (storageError) {
          this.warning = `Could not cache ${folderName}: ${errorMessage(storageError)}. Assets will work until you reload.`
        }

        this.install(new MemoryReader(entries), version, total, {
          kind: 'folder',
          name: folderName,
        })
        this.syncProjectVersion()
      } catch (error) {
        this.status = 'error'
        this.message = ''
        this.progress = 0
        this.error = errorMessage(error)
      }
    },

    install(
      reader: AssetReader,
      version: string,
      size: number,
      source: { kind: AssetSourceKind; name: string },
    ) {
      try {
        this.status = 'indexing'
        this.progress = 0
        this.message = `Indexing ${source.name}…`

        assetLibrary.use(reader, version)
        const catalog = assetLibrary.buildCatalog()

        this.blocks = catalog.blocks
        this.items = catalog.items
        this.installedVersion = version
        this.installedSize = size
        this.sourceName = source.name
        this.sourceKind = source.kind
        this.version = version
        localStorage.setItem(VERSION_KEY, version)
        this.status = 'ready'
        this.progress = 1
        this.message = `${source.name} assets ready`
        this.revision++
      } catch (error) {
        this.status = 'error'
        this.message = ''
        this.progress = 0
        this.error = errorMessage(error)
      }
    },

    async clearStoredSource(version: string) {
      const versions = new Set([version])
      if (this.installedVersion) versions.add(this.installedVersion)
      try {
        for (const entry of versions) {
          await idbDelete(jarKey(entry))
          await idbDelete(folderKey(entry))
        }
        await idbDelete(META_KEY)
      } catch {
        // Ignore storage failures; the in-memory source still works.
      }
    },

    syncProjectVersion() {
      if (this.status !== 'ready') return
      try {
        const project = useProjectStore()
        project.mcVersion = this.version
      } catch {
        // The project store may not be active outside the app.
      }
    },

    async restore(): Promise<void> {
      if (this.busy) return
      try {
        const meta = await idbGet<StoredMeta>(META_KEY)
        if (!meta) return

        if (meta.sourceKind === 'folder') {
          const snapshot = await idbGet<StoredFolderEntry[]>(folderKey(meta.version))
          if (!snapshot?.length) {
            await idbDelete(META_KEY)
            return
          }

          this.status = 'indexing'
          this.message = `Restoring ${meta.sourceName ?? 'folder assets'} from browser storage…`
          this.version = meta.version

          const entries: Array<{ path: string; bytes: Uint8Array }> = []
          for (const entry of snapshot) {
            entries.push({
              path: entry.path,
              bytes: new Uint8Array(await entry.blob.arrayBuffer()),
            })
          }

          this.install(new MemoryReader(entries), meta.version, meta.size, {
            kind: 'folder',
            name: meta.sourceName ?? 'Local folder',
          })
          this.syncProjectVersion()
          return
        }

        const jar = await idbGet<Blob>(jarKey(meta.version))
        if (!jar) {
          await idbDelete(META_KEY)
          return
        }

        this.status = 'indexing'
        this.message = `Restoring ${meta.sourceName ?? `Minecraft ${meta.version} assets`} from browser storage…`
        this.version = meta.version
        const bytes = new Uint8Array(await jar.arrayBuffer())
        this.install(new ZipReader(bytes), meta.version, bytes.byteLength, {
          kind: meta.sourceKind ?? 'download',
          name: meta.sourceName ?? `Minecraft ${meta.version} client jar`,
        })
        this.syncProjectVersion()
      } catch (error) {
        this.status = 'idle'
        this.error = errorMessage(error)
      }
    },

    async remove(): Promise<void> {
      const version = this.installedVersion ?? this.version
      try {
        await idbDelete(jarKey(version))
        await idbDelete(folderKey(version))
        await idbDelete(META_KEY)
      } catch {
        // Ignore storage failures.
      }
      assetLibrary.clear()
      this.blocks = []
      this.items = []
      this.installedVersion = null
      this.installedSize = 0
      this.sourceName = null
      this.sourceKind = null
      this.status = 'idle'
      this.progress = 0
      this.message = ''
      this.error = null
      this.warning = null
      this.revision++
    },
  },
})

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function detectClientVersion(reader: AssetReader): string | null {
  try {
    if (!reader.has('version.json')) return null
    const data = reader.readJSON<{ id?: unknown }>('version.json')
    if (typeof data.id !== 'string') return null
    return (SUPPORTED_VERSIONS as readonly string[]).includes(data.id) ? data.id : null
  } catch {
    return null
  }
}

function isAssetFile(path: string): boolean {
  if (!path.startsWith('assets/')) return false
  const lower = path.toLowerCase()
  return lower.endsWith('.json') || lower.endsWith('.png')
}
