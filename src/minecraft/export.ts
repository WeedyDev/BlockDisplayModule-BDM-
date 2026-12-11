import type { Display, Quat, Vec3 } from '../state/types'
import { displayPivot, rotateVec3, scaleVec3 } from '../state/math'

export interface ExportOptions {
  includeCleanup: boolean
}

/** 26.3 renamed block state Name/Properties to id/properties. */
export function usesModernBlockState(version: string): boolean {
  const [major, minor] = version.split('.').map((part) => Number.parseInt(part, 10))
  if (!Number.isFinite(major)) return true
  if (major >= 26) return (minor ?? 0) >= 3
  return false
}

function round(n: number, places = 6): number {
  if (!Number.isFinite(n)) return 0
  const factor = 10 ** places
  return Math.round(n * factor) / factor
}

export function fmtFloat(n: number): string {
  const value = round(n)
  return `${Object.is(value, -0) ? 0 : value}f`
}

export function fmtDouble(n: number): string {
  const value = round(n)
  return String(Object.is(value, -0) ? 0 : value)
}

function vec3(v: Vec3, float: boolean): string {
  const values = v.map((component) => (float ? fmtFloat(component) : fmtDouble(component)))
  return `[${values.join(',')}]`
}

function quat(q: Quat): string {
  return `[${q.map((component) => fmtFloat(component)).join(',')}]`
}

function negate(v: Vec3): Vec3 {
  return [-v[0], -v[1], -v[2]]
}

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]
}

export function blockStateSnbt(display: Extract<Display, { kind: 'block_display' }>, version: string): string {
  const properties = Object.entries(display.block.properties)
  const propText = properties.length
    ? `{${properties.map(([key, value]) => `${key}:"${value}"`).join(',')}}`
    : null

  if (usesModernBlockState(version)) {
    return propText
      ? `{id:"${display.block.id}",properties:${propText}}`
      : `{id:"${display.block.id}"}`
  }

  return propText
    ? `{Name:"${display.block.id}",Properties:${propText}}`
    : `{Name:"${display.block.id}"}`
}

export function transformationSnbt(display: Display): string {
  const pivot = displayPivot(display)
  const centerOffset: Vec3 = [
    display.position[0] - pivot[0],
    display.position[1] - pivot[1],
    display.position[2] - pivot[2],
  ]
  const half = scaleVec3(display.size, 0.5)
  // Block models use a 0..1 cell with its corner at the entity origin, so the
  // cell center needs an extra half-size offset. Item models are centered.
  const translation: Vec3 =
    display.kind === 'block_display'
      ? add(centerOffset, negate(rotateVec3(display.rotation, half)))
      : centerOffset

  return (
    `transformation:{` +
    `translation:${vec3(translation, true)},` +
    `left_rotation:${quat(display.rotation)},` +
    `scale:${vec3(display.size, true)},` +
    `right_rotation:[0f,0f,0f,1f]` +
    `}`
  )
}

export function summonCommand(display: Display, version: string): string {
  const [x, y, z] = displayPivot(display)
  const position = `${fmtDouble(x)} ${fmtDouble(y)} ${fmtDouble(z)}`

  if (display.kind === 'block_display') {
    return `/summon minecraft:block_display ${position} {block_state:${blockStateSnbt(display, version)},${transformationSnbt(display)},Tags:["bdm"]}`
  }

  const componentEntries = Object.entries(display.item.components)
  const components = componentEntries.length
    ? `,components:{${componentEntries.map(([key, value]) => `${key}:${JSON.stringify(value)}`).join(',')}}`
    : ''

  return `/summon minecraft:item_display ${position} {item:{id:"${display.item.id}",count:1${components}},item_display:"${display.itemContext}",${transformationSnbt(display)},Tags:["bdm"]}`
}

export function cleanupCommands(): string {
  return [
    '/kill @e[type=minecraft:block_display,tag=bdm]',
    '/kill @e[type=minecraft:item_display,tag=bdm]',
  ].join('\n')
}

export function buildExport(displays: Display[], version: string, options: ExportOptions): string {
  const visible = displays.filter((display) => display.visible)
  const lines = visible.map((display) => summonCommand(display, version))

  if (!lines.length) return ''

  if (options.includeCleanup) {
    return ['# Clear previous Block Display Maker entities', cleanupCommands(), '', ...lines].join('\n')
  }

  return lines.join('\n')
}
