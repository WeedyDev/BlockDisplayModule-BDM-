import { inflateSync } from 'fflate'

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
export class ZipReader {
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
    return this.entries.has(name)
  }

  names(prefix?: string): string[] {
    const result: string[] = []
    for (const name of this.entries.keys()) {
      if (!prefix || name.startsWith(prefix)) result.push(name)
    }
    return result
  }

  read(name: string): Uint8Array {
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
      const name = decoder.decode(this.bytes.subarray(nameStart, nameStart + nameLength))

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
