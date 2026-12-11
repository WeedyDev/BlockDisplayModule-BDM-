export type Vec3 = [number, number, number]
export type Quat = [number, number, number, number]

export type DisplayKind = 'block_display' | 'item_display'
export type ToolMode = 'translate' | 'rotate' | 'scale' | 'pivot'
export type CameraMode = 'perspective' | 'orthographic'
export type CustomTextureMode = 'carrier' | 'item_model'

export type ItemContext =
  | 'none'
  | 'fixed'
  | 'ground'
  | 'head'
  | 'gui'
  | 'thirdperson_righthand'
  | 'thirdperson_lefthand'
  | 'firstperson_righthand'
  | 'firstperson_lefthand'

export interface BlockRef {
  id: string
  properties: Record<string, string>
}

export interface ItemRef {
  id: string
  components: Record<string, unknown>
}

interface BaseDisplay {
  id: string
  name: string
  kind: DisplayKind
  /** World-space center of the display in blocks. */
  position: Vec3
  /**
   * World-space rotation/scale pivot. Omitted when it follows `position`.
   * The game rotates and scales around the entity position, so moving the
   * pivot changes the summon position and compensates translation instead
   * of moving the visible model.
   */
  pivot?: Vec3
  /** Normalized rotation quaternion (x, y, z, w). */
  rotation: Quat
  /** Non-uniform size in blocks. */
  size: Vec3
  visible: boolean
  locked: boolean
  customTextureMode: CustomTextureMode
}

export interface BlockDisplay extends BaseDisplay {
  kind: 'block_display'
  block: BlockRef
}

export interface ItemDisplay extends BaseDisplay {
  kind: 'item_display'
  item: ItemRef
  itemContext: ItemContext
}

export type Display = BlockDisplay | ItemDisplay

export interface ProjectFile {
  format: 'bdm'
  version: 1
  name: string
  mcVersion: string
  origin: Vec3
  displays: Display[]
}

export interface BlockEntry {
  id: string
  name: string
  color: string
  category: string
}

export interface ItemEntry {
  id: string
  name: string
  color: string
  category: string
}
