import { inflateSync } from 'fflate'

export interface AssetReader {
  readonly byteLength: number
  has(name: string): boolean
  names(prefix?: string): string[]
  read(name: string): Uint8Array
  readText(name: string): string
  readJSON<T>(name: string): T
}

interface ZipEntry {
  name: string
  method: number
  compressedSize: number
  uncompressedSize: number
  localOffset: number
}

const EOCD_SIGNATURE = 0x06054b50
const CENTRAL_SIGNATURE = 0x02014b50
const LOCAL_SIGNATURE = 0x04034b50
const MAX_COMMENT = 0xffff

/**
 * Minimal read-only ZIP reader built on top of fflate.
 *
 * Minecraft's client jar is ~42 MB. Decompressing every entry up front would
 * waste tens of megabytes, so this reader only parses the central directory and
 * inflates individual entries on demand.
 */
export class ZipReader implements AssetReader {
  private readonly bytes: Uint8Array
  private readonly entries = new Map<string, ZipEntry>()
  private readonly cache = new Map<string, Uint8Array>()

  constructor(data: Uint8Array | ArrayBuffer) {
    this.bytes = data instanceof Uint8Array ? data : new Uint8Array(data)
    this.readCentralDirectory()
  }

  get byteLength(): number {
    return this.bytes.byteLength
  }

  has(name: string): boolean {
    return this.entries.has(normalizeAssetPath(name))
  }

  names(prefix?: string): string[] {
    const normalized = prefix ? normalizeAssetPath(prefix) : ''
    const result: string[] = []
    for (const name of this.entries.keys()) {
      if (!normalized || name.startsWith(normalized)) result.push(name)
    }
    return result
  }

  read(name: string): Uint8Array {
    name = normalizeAssetPath(name)
    const cached = this.cache.get(name)
    if (cached) return cached

    const entry = this.entries.get(name)
    if (!entry) throw new Error(`ZIP entry not found: ${name}`)

    const view = this.view()
    const local = entry.localOffset
    if (u32(view, local) !== LOCAL_SIGNATURE) {
      throw new Error(`Invalid local header for ZIP entry: ${name}`)
    }

    const nameLength = u16(view, local + 26)
    const extraLength = u16(view, local + 28)
    const dataStart = local + 30 + nameLength + extraLength
    const compressed = this.bytes.subarray(dataStart, dataStart + entry.compressedSize)

    let output: Uint8Array
    if (entry.method === 0) {
      output = compressed.slice()
    } else if (entry.method === 8) {
      output = inflateSync(compressed)
    } else {
      throw new Error(`Unsupported ZIP compression method ${entry.method} for ${name}`)
    }

    if (entry.uncompressedSize && output.byteLength !== entry.uncompressedSize) {
      throw new Error(`Corrupt ZIP entry ${name}: expected ${entry.uncompressedSize} bytes`)
    }

    this.cache.set(name, output)
    return output
  }

  readText(name: string): string {
    return new TextDecoder().decode(this.read(name))
  }

  readJSON<T>(name: string): T {
    return JSON.parse(this.readText(name)) as T
  }

  private view(): DataView {
    return new DataView(this.bytes.buffer, this.bytes.byteOffset, this.bytes.byteLength)
  }

  private readCentralDirectory(): void {
    const view = this.view()
    const searchStart = Math.max(0, this.bytes.byteLength - MAX_COMMENT - 22)
    let eocd = -1

    for (let offset = this.bytes.byteLength - 22; offset >= searchStart; offset--) {
      if (u32(view, offset) === EOCD_SIGNATURE) {
        eocd = offset
        break
      }
    }

    if (eocd < 0) throw new Error('Not a ZIP file: could not find the end of central directory')

    const entryCount = u16(view, eocd + 10)
    const directoryOffset = u32(view, eocd + 16)
    const decoder = new TextDecoder()
    let offset = directoryOffset

    for (let i = 0; i < entryCount; i++) {
      if (offset + 46 > this.bytes.byteLength || u32(view, offset) !== CENTRAL_SIGNATURE) {
        throw new Error('Corrupt ZIP: bad central directory record')
      }

      const method = u16(view, offset + 10)
      const compressedSize = u32(view, offset + 20)
      const uncompressedSize = u32(view, offset + 24)
      const nameLength = u16(view, offset + 28)
      const extraLength = u16(view, offset + 30)
      const commentLength = u16(view, offset + 32)
      const localOffset = u32(view, offset + 42)
      const nameStart = offset + 46
      const name = normalizeAssetPath(
        decoder.decode(this.bytes.subarray(nameStart, nameStart + nameLength)),
      )

      if (!name.endsWith('/')) {
        this.entries.set(name, {
          name,
          method,
          compressedSize,
          uncompressedSize,
          localOffset,
        })
      }

      offset = nameStart + nameLength + extraLength + commentLength
    }
  }
}

function u16(view: DataView, offset: number): number {
  return view.getUint16(offset, true)
}

function u32(view: DataView, offset: number): number {
  return view.getUint32(offset, true)
}

const MODEL_ROOTS = ['textures', 'models', 'blockstates', 'items', 'lang']

const TEXTURE_ROOTS = [
  'block',
  'item',
  'entity',
  'gui',
  'painting',
  'particle',
  'font',
  'misc',
  'environment',
  'colormap',
  'effect',
]

/**
 * Resource packs can be zipped as a folder, opened from an `assets` directory,
 * or even dropped in as a plain `textures` folder. Normalize all of those to
 * the `assets/<namespace>/...` layout used by the asset library.
 */
export function normalizeAssetPath(raw: string): string {
  const path = raw.replace(/\\/g, '/').replace(/^\.?\//, '')
  const segments = path.split('/').filter((segment) => segment && segment !== '.')

  const assetsIndex = segments.indexOf('assets')
  if (assetsIndex !== -1) return segments.slice(assetsIndex).join('/')

  if (segments[0] === 'minecraft') {
    return ['assets', ...segments].join('/')
  }

  const modelIndex = segments.findIndex((segment) => MODEL_ROOTS.includes(segment))
  if (modelIndex !== -1) {
    return ['assets', 'minecraft', ...segments.slice(modelIndex)].join('/')
  }

  const textureIndex = segments.findIndex((segment) => TEXTURE_ROOTS.includes(segment))
  if (textureIndex !== -1) {
    return ['assets', 'minecraft', 'textures', ...segments.slice(textureIndex)].join('/')
  }

  return segments.join('/')
}

/** In-memory asset source used for folder uploads and restored folder snapshots. */
export class MemoryReader implements AssetReader {
  private readonly entries = new Map<string, Uint8Array>()
  readonly byteLength: number

  constructor(entries: Iterable<{ path: string; bytes: Uint8Array }>) {
    let total = 0
    for (const entry of entries) {
      const path = normalizeAssetPath(entry.path)
      if (!path) continue
      this.entries.set(path, entry.bytes)
      total += entry.bytes.byteLength
    }
    this.byteLength = total
  }

  has(name: string): boolean {
    return this.entries.has(normalizeAssetPath(name))
  }

  names(prefix?: string): string[] {
    const normalized = prefix ? normalizeAssetPath(prefix) : ''
    const result: string[] = []
    for (const name of this.entries.keys()) {
      if (!normalized || name.startsWith(normalized)) result.push(name)
    }
    return result
  }

  read(name: string): Uint8Array {
    const bytes = this.entries.get(normalizeAssetPath(name))
    if (!bytes) throw new Error(`Asset entry not found: ${name}`)
    return bytes
  }

  readText(name: string): string {
    return new TextDecoder().decode(this.read(name))
  }

  readJSON<T>(name: string): T {
    return JSON.parse(this.readText(name)) as T
  }
}
