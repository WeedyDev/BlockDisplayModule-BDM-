import { defineStore } from 'pinia'
import type {
  BlockDisplay,
  CameraMode,
  CustomTextureMode,
  Display,
  ItemContext,
  ItemDisplay,
  ProjectFile,
  Quat,
  ToolMode,
  Vec3,
} from './types'
import { blockEntry, itemEntry } from './catalog'
import {
  clampVec3,
  conjugateQuat,
  displayPivot,
  eulerDegToQuat,
  normalizeQuat,
  quatDelta,
  quatToEulerDeg,
  rotateAroundPivot,
  rotateVec3,
} from './math'

const STORAGE_KEY = 'bdm.project.v1'
const HISTORY_LIMIT = 100
export const MIN_SIZE = 1 / 16

const SPAWN_OFFSETS: Array<[number, number]> = [
  [0, 0],
  [1.5, 0],
  [-1.5, 0],
  [0, 1.5],
  [0, -1.5],
  [1.5, 1.5],
  [-1.5, 1.5],
  [1.5, -1.5],
  [-1.5, -1.5],
]

interface PersistedProject {
  name: string
  mcVersion: string
  origin: Vec3
  displays: Display[]
}

function uid(): string {
  return crypto.randomUUID()
}

function deepClone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T
}

function loadPersisted(): PersistedProject | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<PersistedProject>
    if (!Array.isArray(parsed.displays)) return null
    return {
      name: typeof parsed.name === 'string' ? parsed.name : 'Untitled Scene',
      mcVersion: typeof parsed.mcVersion === 'string' ? parsed.mcVersion : '26.4',
      origin: Array.isArray(parsed.origin) ? (parsed.origin as Vec3) : [0, 0, 0],
      displays: parsed.displays as Display[],
    }
  } catch {
    return null
  }
}

function nextName(displays: Display[], prefix: string): string {
  const taken = new Set(displays.map((d) => d.name))
  let i = 1
  while (taken.has(`${prefix} ${i}`)) i++
  return `${prefix} ${i}`
}

/** Move a display while keeping an explicit pivot at the same relative offset. */
function moveDisplay(display: Display, next: Vec3): void {
  if (display.pivot) {
    display.pivot = [
      display.pivot[0] + (next[0] - display.position[0]),
      display.pivot[1] + (next[1] - display.position[1]),
      display.pivot[2] + (next[2] - display.position[2]),
    ]
  }
  display.position = [next[0], next[1], next[2]]
}

/** Rotate the model around its pivot, keeping the pivot stationary. */
function rotateDisplay(display: Display, eulerDeg: Vec3): void {
  const previous = display.rotation
  const next = eulerDegToQuat(eulerDeg)
  const pivot = displayPivot(display)
  display.position = rotateAroundPivot(display.position, pivot, quatDelta(next, previous))
  display.rotation = next
}

/** Scale the model around its pivot, keeping the pivot stationary. */
function scaleDisplay(display: Display, size: Vec3): void {
  const next = clampVec3(size, MIN_SIZE)
  const pivot = displayPivot(display)
  const relative: Vec3 = [
    display.position[0] - pivot[0],
    display.position[1] - pivot[1],
    display.position[2] - pivot[2],
  ]
  const local = rotateVec3(conjugateQuat(display.rotation), relative)
  const scaled: Vec3 = [
    local[0] * (next[0] / Math.max(display.size[0], MIN_SIZE)),
    local[1] * (next[1] / Math.max(display.size[1], MIN_SIZE)),
    local[2] * (next[2] / Math.max(display.size[2], MIN_SIZE)),
  ]
  const world = rotateVec3(display.rotation, scaled)
  display.position = [pivot[0] + world[0], pivot[1] + world[1], pivot[2] + world[2]]
  display.size = next
}

export const useProjectStore = defineStore('project', {
  state: () => {
    const saved = loadPersisted()
    return {
      projectName: saved?.name ?? 'Untitled Scene',
      mcVersion: saved?.mcVersion ?? '26.4',
      origin: (saved?.origin ?? [0, 0, 0]) as Vec3,
      displays: (saved?.displays ?? []) as Display[],
      selectedId: null as string | null,
      tool: 'translate' as ToolMode,
      cameraMode: 'perspective' as CameraMode,
      gridVisible: true,
      snapEnabled: true,
      snapMove: 1 / 16,
      snapRotate: 15,
      snapScale: 1 / 16,
      scaleBothSides: false,
      exportOpen: false,
      focusNonce: 0,
      past: [] as string[],
      future: [] as string[],
    }
  },

  getters: {
    selected(state): Display | null {
      return state.displays.find((d) => d.id === state.selectedId) ?? null
    },
    selectedEuler(): Vec3 {
      const display = this.selected
      return display ? quatToEulerDeg(display.rotation) : [0, 0, 0]
    },
    displayCount: (state) => state.displays.length,
    canUndo: (state) => state.past.length > 0,
    canRedo: (state) => state.future.length > 0,
    blockDisplays: (state) => state.displays.filter((d) => d.kind === 'block_display').length,
    itemDisplays: (state) => state.displays.filter((d) => d.kind === 'item_display').length,
  },

  actions: {
    pushHistory() {
      this.past.push(JSON.stringify(this.displays))
      if (this.past.length > HISTORY_LIMIT) this.past.shift()
      this.future = []
    },

    undo() {
      const previous = this.past.pop()
      if (!previous) return
      this.future.push(JSON.stringify(this.displays))
      this.displays = JSON.parse(previous) as Display[]
      this.ensureSelection()
    },

    redo() {
      const next = this.future.pop()
      if (!next) return
      this.past.push(JSON.stringify(this.displays))
      this.displays = JSON.parse(next) as Display[]
      this.ensureSelection()
    },

    ensureSelection() {
      if (this.selectedId && !this.displays.some((d) => d.id === this.selectedId)) {
        this.selectedId = null
      }
    },

    select(id: string | null) {
      this.selectedId = id
    },

    setTool(tool: ToolMode) {
      this.tool = tool
    },

    toggleScaleBothSides() {
      this.scaleBothSides = !this.scaleBothSides
    },

    spawnPosition(kind: 'block' | 'item'): Vec3 {
      const count = this.displays.length
      const ring = Math.floor(count / SPAWN_OFFSETS.length)
      const offset = SPAWN_OFFSETS[count % SPAWN_OFFSETS.length]
      return [offset[0] + ring * 3, kind === 'block' ? 0.5 : 1, offset[1] + ring * 3]
    },

    addBlockDisplay(blockId = 'minecraft:stone', position?: Vec3): string {
      this.pushHistory()
      const display: BlockDisplay = {
        id: uid(),
        name: nextName(this.displays, 'Block'),
        kind: 'block_display',
        position: position ?? this.spawnPosition('block'),
        rotation: [0, 0, 0, 1],
        size: [1, 1, 1],
        visible: true,
        locked: false,
        customTextureMode: 'carrier',
        block: { id: blockId, properties: {} },
      }
      this.displays.push(display)
      this.selectedId = display.id
      return display.id
    },

    addItemDisplay(itemId = 'minecraft:paper', position?: Vec3): string {
      this.pushHistory()
      const display: ItemDisplay = {
        id: uid(),
        name: nextName(this.displays, 'Item'),
        kind: 'item_display',
        position: position ?? this.spawnPosition('item'),
        rotation: [0, 0, 0, 1],
        size: [1, 1, 1],
        visible: true,
        locked: false,
        customTextureMode: 'item_model',
        item: { id: itemId, components: {} },
        itemContext: 'none',
      }
      this.displays.push(display)
      this.selectedId = display.id
      return display.id
    },

    duplicateDisplay(id: string): string | null {
      const source = this.displays.find((d) => d.id === id)
      if (!source) return null
      this.pushHistory()
      const copy = deepClone(source)
      copy.id = uid()
      copy.name = `${source.name} copy`
      copy.position = [copy.position[0] + 0.5, copy.position[1], copy.position[2] + 0.5]
      if (copy.pivot) {
        copy.pivot = [copy.pivot[0] + 0.5, copy.pivot[1], copy.pivot[2] + 0.5]
      }
      if (copy.kind === 'block_display') copy.block = deepClone(source.kind === 'block_display' ? source.block : copy.block)
      this.displays.push(copy)
      this.selectedId = copy.id
      return copy.id
    },

    removeDisplay(id: string) {
      const index = this.displays.findIndex((d) => d.id === id)
      if (index === -1) return
      this.pushHistory()
      this.displays.splice(index, 1)
      if (this.selectedId === id) {
        const next = this.displays[Math.min(index, this.displays.length - 1)]
        this.selectedId = next?.id ?? null
      }
    },

    renameDisplay(id: string, name: string) {
      const display = this.displays.find((d) => d.id === id)
      const trimmed = name.trim()
      if (!display || !trimmed || display.name === trimmed) return
      this.pushHistory()
      display.name = trimmed
    },

    toggleVisible(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      display.visible = !display.visible
    },

    toggleLocked(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      display.locked = !display.locked
    },

    setBlock(id: string, blockId: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display || display.kind !== 'block_display') return
      if (display.block.id === blockId) return
      this.pushHistory()
      display.block = { id: blockId, properties: {} }
    },

    setItem(id: string, itemId: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display || display.kind !== 'item_display') return
      if (display.item.id === itemId) return
      this.pushHistory()
      display.item = { id: itemId, components: {} }
    },

    setItemContext(id: string, context: ItemContext) {
      const display = this.displays.find((d) => d.id === id)
      if (!display || display.kind !== 'item_display') return
      this.pushHistory()
      display.itemContext = context
    },

    setCustomTextureMode(id: string, mode: CustomTextureMode) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      display.customTextureMode = mode
    },

    beginTransform() {
      this.pushHistory()
    },

    applyTransform(
      id: string,
      position: Vec3,
      rotation: Quat,
      size: Vec3,
      record = false,
    ) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      if (record) this.pushHistory()
      display.position = [position[0], position[1], position[2]]
      display.rotation = normalizeQuat(rotation)
      display.size = clampVec3(size, MIN_SIZE)
    },

    setPosition(id: string, position: Vec3) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      moveDisplay(display, position)
    },

    applyPivot(id: string, pivot: Vec3, record = false) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      if (record) this.pushHistory()
      display.pivot = [pivot[0], pivot[1], pivot[2]]
    },

    resetPivot(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      display.pivot = undefined
    },

    setRotationEuler(id: string, eulerDeg: Vec3) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      rotateDisplay(display, eulerDeg)
    },

    setSize(id: string, size: Vec3) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      scaleDisplay(display, size)
    },

    resetRotation(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      rotateDisplay(display, [0, 0, 0])
    },

    resetSize(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      scaleDisplay(display, [1, 1, 1])
    },

    dropToGround(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      moveDisplay(display, [display.position[0], display.size[1] / 2, display.position[2]])
    },

    centerOnOrigin(id: string) {
      const display = this.displays.find((d) => d.id === id)
      if (!display) return
      this.pushHistory()
      moveDisplay(display, [0, display.size[1] / 2, 0])
    },

    setMcVersion(version: string) {
      this.mcVersion = version
    },

    toggleGrid() {
      this.gridVisible = !this.gridVisible
    },

    toggleSnap() {
      this.snapEnabled = !this.snapEnabled
    },

    setCameraMode(mode: CameraMode) {
      this.cameraMode = mode
    },

    requestFocus() {
      this.focusNonce++
    },

    openExport() {
      this.exportOpen = true
    },

    closeExport() {
      this.exportOpen = false
    },

    toProjectFile(): ProjectFile {
      return {
        format: 'bdm',
        version: 1,
        name: this.projectName,
        mcVersion: this.mcVersion,
        origin: this.origin,
        displays: deepClone(this.displays),
      }
    },

    loadProject(data: ProjectFile) {
      this.pushHistory()
      this.projectName = data.name || 'Untitled Scene'
      this.mcVersion = data.mcVersion || '26.4'
      this.origin = data.origin ?? [0, 0, 0]
      this.displays = data.displays ?? []
      this.selectedId = null
    },

    newProject() {
      this.pushHistory()
      this.displays = []
      this.selectedId = null
      this.projectName = 'Untitled Scene'
    },

    saveToStorage() {
      try {
        const data: ProjectFile = this.toProjectFile()
        localStorage.setItem(STORAGE_KEY, JSON.stringify(data))
      } catch {
        // Storage can fail in private mode or when quota is exceeded.
      }
    },

    blockInfo(id: string) {
      return blockEntry(id)
    },

    itemInfo(id: string) {
      return itemEntry(id)
    },
  },
})
