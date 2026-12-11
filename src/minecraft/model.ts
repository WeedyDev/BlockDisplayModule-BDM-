export type Direction = 'north' | 'south' | 'east' | 'west' | 'up' | 'down'

export interface ModelFace {
  uv?: [number, number, number, number]
  texture: string
  rotation?: number
  cullface?: string
  tintindex?: number
}

export interface ModelElement {
  from: [number, number, number]
  to: [number, number, number]
  rotation?: {
    origin: [number, number, number]
    axis: 'x' | 'y' | 'z'
    angle: number
    rescale?: boolean
  }
  faces: Partial<Record<Direction, ModelFace>>
  shade?: boolean
}

export interface ModelDisplayTransform {
  rotation?: [number, number, number]
  translation?: [number, number, number]
  scale?: [number, number, number]
}

export interface RawModel {
  parent?: string
  textures?: Record<string, string>
  elements?: ModelElement[]
  display?: Record<string, ModelDisplayTransform>
  builtin?: string
  gui_light?: string
  ambientocclusion?: boolean
}

export interface ResolvedModel {
  id: string
  textures: Record<string, string>
  elements: ModelElement[]
  display: Record<string, ModelDisplayTransform>
  builtin?: string
}

export interface BlockStateVariant {
  model: string
  x?: number
  y?: number
  uvlock?: boolean
  weight?: number
}

export type MultipartWhen = Record<string, string | string[]>

export interface BlockStateJson {
  variants?: Record<string, BlockStateVariant | BlockStateVariant[]>
  multipart?: Array<{ when?: MultipartWhen; apply: BlockStateVariant | BlockStateVariant[] }>
}

export interface ItemModelDefinition {
  type: string
  model?: string | ItemModelDefinition
  models?: ItemModelDefinition[]
  fallback?: ItemModelDefinition
  cases?: Array<{ model: ItemModelDefinition }>
  on_true?: ItemModelDefinition
  on_false?: ItemModelDefinition
  base?: string | ItemModelDefinition
  property?: string
  [key: string]: unknown
}

export interface MeshGroup {
  /** Texture path relative to `assets/minecraft/textures`, e.g. `block/stone`. */
  texture: string
  doubleSided: boolean
  /** Vertex positions in block units, centered on the display origin. */
  positions: number[]
  uvs: number[]
  colors: number[]
  indices: number[]
}

export type ModelProvider = (id: string) => RawModel | null

const FACE_SHADE: Record<Direction, number> = {
  up: 1,
  down: 0.52,
  north: 0.8,
  south: 0.8,
  east: 0.62,
  west: 0.62,
}

const FACE_ORDER: Direction[] = ['north', 'south', 'east', 'west', 'up', 'down']

export function splitResourceId(id: string): { namespace: string; path: string } {
  const trimmed = id.trim()
  const colon = trimmed.indexOf(':')
  if (colon === -1) return { namespace: 'minecraft', path: trimmed }
  return { namespace: trimmed.slice(0, colon), path: trimmed.slice(colon + 1) }
}

export function modelFilePath(id: string): string {
  const { namespace, path } = splitResourceId(id)
  return `assets/${namespace}/models/${path}.json`
}

export function textureFilePath(id: string): string {
  const { namespace, path } = splitResourceId(id)
  return `assets/${namespace}/textures/${path}.png`
}

export function resolveModel(id: string, provider: ModelProvider, depth = 0): ResolvedModel {
  const empty: ResolvedModel = { id, textures: {}, elements: [], display: {} }
  if (depth > 24) return empty

  const { path } = splitResourceId(id)
  if (path.startsWith('builtin/')) {
    return { ...empty, builtin: path }
  }

  const raw = provider(id)
  if (!raw) return empty

  const parent = raw.parent ? resolveModel(raw.parent, provider, depth + 1) : null

  return {
    id,
    textures: { ...parent?.textures, ...raw.textures },
    elements: raw.elements ?? parent?.elements ?? [],
    display: { ...parent?.display, ...raw.display },
    builtin: raw.builtin ?? parent?.builtin,
  }
}

export function resolveTexture(
  ref: string | undefined,
  textures: Record<string, string>,
  depth = 0,
): string | null {
  if (!ref || depth > 12) return null
  const value = ref.trim()

  if (value.startsWith('#')) {
    const key = value.slice(1)
    const direct = textures[key]
    if (direct) return resolveTexture(direct, textures, depth + 1)

    // Some models reference textures by their full variable path.
    const slash = key.lastIndexOf('/')
    if (slash !== -1) {
      const short = textures[key.slice(slash + 1)]
      if (short) return resolveTexture(short, textures, depth + 1)
    }
    return null
  }

  const { namespace, path } = splitResourceId(value)
  if (!path) return null
  return namespace === 'minecraft' ? path : `${namespace}:${path}`
}

export function resolveItemModelId(
  definition: ItemModelDefinition | string | undefined,
  depth = 0,
): string | null {
  if (!definition || depth > 12) return null
  if (typeof definition === 'string') return definition

  const { type } = definition
  const fallback = (): string | null => resolveItemModelId(definition.fallback, depth + 1)

  switch (type) {
    case 'minecraft:model':
      return typeof definition.model === 'string' ? definition.model : null
    case 'minecraft:composite': {
      for (const model of definition.models ?? []) {
        const resolved = resolveItemModelId(model, depth + 1)
        if (resolved) return resolved
      }
      return null
    }
    case 'minecraft:select': {
      if (definition.fallback) {
        const resolved = fallback()
        if (resolved) return resolved
      }
      for (const entry of definition.cases ?? []) {
        const resolved = resolveItemModelId(entry.model, depth + 1)
        if (resolved) return resolved
      }
      return null
    }
    case 'minecraft:range_dispatch':
      return fallback()
    case 'minecraft:condition':
      return (
        resolveItemModelId(definition.on_true, depth + 1) ??
        resolveItemModelId(definition.on_false, depth + 1) ??
        fallback()
      )
    case 'minecraft:special': {
      if (typeof definition.base === 'string') return definition.base
      return resolveItemModelId(definition.base, depth + 1) ?? fallback()
    }
    case 'minecraft:empty':
      return null
    default:
      return typeof definition.model === 'string' ? definition.model : fallback()
  }
}

export function selectBlockVariant(
  state: BlockStateJson,
  properties: Record<string, string>,
): BlockStateVariant[] {
  const variants: BlockStateVariant[] = []

  if (state.variants) {
    const entries = Object.entries(state.variants)
    let chosen: BlockStateVariant | BlockStateVariant[] | undefined

    if (Object.keys(properties).length) {
      chosen = entries.find(([key]) =>
        Object.entries(properties).every(([prop, value]) => {
          const match = key.split(',').find((part) => part.split('=')[0] === prop)
          return match ? match.split('=')[1] === value : true
        }),
      )?.[1]
    }

    chosen ??= entries[0]?.[1]
    if (chosen) {
      variants.push(...(Array.isArray(chosen) ? chosen.slice(0, 1) : [chosen]))
    }
  } else if (state.multipart) {
    for (const part of state.multipart) {
      if (part.when && !matchesWhen(part.when, properties)) continue
      const apply = Array.isArray(part.apply) ? part.apply[0] : part.apply
      if (apply) variants.push(apply)
    }
  }

  return variants
}

function matchesWhen(when: MultipartWhen, properties: Record<string, string>): boolean {
  return Object.entries(when).every(([key, expected]) => {
    if (key === 'OR' || key === 'AND') return false
    const actual = properties[key]
    if (actual === undefined) return false
    return Array.isArray(expected) ? expected.includes(actual) : expected === actual
  })
}

/**
 * Converts a resolved Minecraft model into indexed triangle groups, one per
 * texture. Coordinates stay in Minecraft's 0..16 model space until the end,
 * where they are centered on the display origin (-0.5..0.5).
 */
export function buildMeshData(
  model: ResolvedModel,
  fallback: 'sprite' | 'cube' | 'none' = 'cube',
): MeshGroup[] {
  const groups = new Map<string, MeshGroup>()

  for (const element of model.elements) {
    const [x1, y1, z1] = element.from
    const [x2, y2, z2] = element.to

    for (const direction of FACE_ORDER) {
      const face = element.faces[direction]
      if (!face) continue

      const texture = resolveTexture(face.texture, model.textures)
      if (!texture) continue

      const rect = face.uv ?? defaultUv(direction, x1, y1, z1, x2, y2, z2)
      const corners = faceCorners(direction, x1, y1, z1, x2, y2, z2)
      const uvs = faceUvs(rect, direction, face.rotation ?? 0)
      const shade = element.shade === false ? 1 : FACE_SHADE[direction]

      const key = `${texture}|0`
      let group = groups.get(key)
      if (!group) {
        group = {
          texture,
          doubleSided: false,
          positions: [],
          uvs: [],
          colors: [],
          indices: [],
        }
        groups.set(key, group)
      }

      appendFace(group, corners, uvs, shade, element)
    }
  }

  if (groups.size) return [...groups.values()]

  const texture =
    pickTexture(model.textures, ['layer0', 'particle', 'all', 'top', 'side']) ??
    pickTexture(model.textures, Object.keys(model.textures))

  if (!texture) return []

  if (fallback === 'sprite') {
    return [spriteGroup(texture)]
  }

  if (fallback === 'cube') {
    const cube = cubeGroup(texture)
    return cube ? [cube] : []
  }

  return []
}

function pickTexture(
  textures: Record<string, string>,
  keys: string[],
): string | null {
  for (const key of keys) {
    const raw = textures[key]
    if (!raw) continue
    const resolved = resolveTexture(raw, textures)
    if (resolved) return resolved
  }
  return null
}

function appendFace(
  group: MeshGroup,
  corners: Array<[number, number, number]>,
  uvs: Array<[number, number]>,
  shade: number,
  element: ModelElement,
): void {
  const base = group.positions.length / 3

  for (let i = 0; i < 4; i++) {
    let [x, y, z] = corners[i] as [number, number, number]
    if (element.rotation) {
      ;[x, y, z] = rotatePoint(x, y, z, element.rotation)
    }

    group.positions.push(x / 16 - 0.5, y / 16 - 0.5, z / 16 - 0.5)
    group.uvs.push((uvs[i] as [number, number])[0] / 16, (uvs[i] as [number, number])[1] / 16)
    group.colors.push(shade, shade, shade)
  }

  group.indices.push(base, base + 1, base + 2, base, base + 2, base + 3)
}

function rotatePoint(
  x: number,
  y: number,
  z: number,
  rotation: NonNullable<ModelElement['rotation']>,
): [number, number, number] {
  const [ox, oy, oz] = rotation.origin
  const angle = (rotation.angle * Math.PI) / 180
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)

  if (rotation.axis === 'x') {
    return [x, oy + (y - oy) * cos - (z - oz) * sin, oz + (y - oy) * sin + (z - oz) * cos]
  }
  if (rotation.axis === 'y') {
    return [ox + (x - ox) * cos + (z - oz) * sin, y, oz - (x - ox) * sin + (z - oz) * cos]
  }
  return [ox + (x - ox) * cos - (y - oy) * sin, oy + (x - ox) * sin + (y - oy) * cos, z]
}

function defaultUv(
  direction: Direction,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
): [number, number, number, number] {
  switch (direction) {
    case 'north':
      return [16 - x2, 16 - y2, 16 - x1, 16 - y1]
    case 'south':
      return [x1, 16 - y2, x2, 16 - y1]
    case 'east':
      return [16 - z2, 16 - y2, 16 - z1, 16 - y1]
    case 'west':
      return [z1, 16 - y2, z2, 16 - y1]
    case 'up':
      return [x1, z1, x2, z2]
    case 'down':
      return [x1, 16 - z2, x2, 16 - z1]
  }
}

function faceCorners(
  direction: Direction,
  x1: number,
  y1: number,
  z1: number,
  x2: number,
  y2: number,
  z2: number,
): Array<[number, number, number]> {
  switch (direction) {
    case 'north':
      return [
        [x1, y2, z1],
        [x2, y2, z1],
        [x2, y1, z1],
        [x1, y1, z1],
      ]
    case 'south':
      return [
        [x2, y2, z2],
        [x1, y2, z2],
        [x1, y1, z2],
        [x2, y1, z2],
      ]
    case 'east':
      return [
        [x2, y2, z1],
        [x2, y2, z2],
        [x2, y1, z2],
        [x2, y1, z1],
      ]
    case 'west':
      return [
        [x1, y2, z2],
        [x1, y2, z1],
        [x1, y1, z1],
        [x1, y1, z2],
      ]
    case 'up':
      return [
        [x1, y2, z1],
        [x1, y2, z2],
        [x2, y2, z2],
        [x2, y2, z1],
      ]
    case 'down':
      return [
        [x1, y1, z1],
        [x2, y1, z1],
        [x2, y1, z2],
        [x1, y1, z2],
      ]
  }
}

function faceUvs(
  rect: [number, number, number, number],
  direction: Direction,
  rotation: number,
): Array<[number, number]> {
  const [u1, v1, u2, v2] = rect

  let corners: Array<[number, number]>
  if (direction === 'up') {
    corners = [
      [u1, v1],
      [u1, v2],
      [u2, v2],
      [u2, v1],
    ]
  } else if (direction === 'down') {
    corners = [
      [u1, v1],
      [u2, v1],
      [u2, v2],
      [u1, v2],
    ]
  } else {
    corners = [
      [u1, v1],
      [u2, v1],
      [u2, v2],
      [u1, v2],
    ]
  }

  if (rotation % 360 !== 0) {
    const cx = (u1 + u2) / 2
    const cy = (v1 + v2) / 2
    const radians = (rotation * Math.PI) / 180
    const cos = Math.cos(radians)
    const sin = Math.sin(radians)
    corners = corners.map(([u, v]) => [
      cx + (u - cx) * cos - (v - cy) * sin,
      cy + (u - cx) * sin + (v - cy) * cos,
    ])
  }

  return corners
}

function spriteGroup(texture: string): MeshGroup {
  return {
    texture,
    doubleSided: true,
    positions: [-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0],
    uvs: [0, 1, 1, 1, 1, 0, 0, 0],
    colors: [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
    indices: [0, 1, 2, 0, 2, 3],
  }
}

function cubeGroup(texture: string): MeshGroup | null {
  const group: MeshGroup = {
    texture,
    doubleSided: false,
    positions: [],
    uvs: [],
    colors: [],
    indices: [],
  }

  for (const direction of FACE_ORDER) {
    const rect = defaultUv(direction, 0, 0, 0, 16, 16, 16)
    appendFace(
      group,
      faceCorners(direction, 0, 0, 0, 16, 16, 16),
      faceUvs(rect, direction, 0),
      FACE_SHADE[direction],
      { from: [0, 0, 0], to: [16, 16, 16], faces: {} },
    )
  }

  return group
}
