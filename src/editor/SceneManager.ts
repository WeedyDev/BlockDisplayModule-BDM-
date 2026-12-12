import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import type { CameraMode, Display, Quat, ToolMode, Vec3 } from '../state/types'
import type { useProjectStore } from '../state/project'
import { MIN_SIZE } from '../state/project'
import { displayPivot } from '../state/math'
import { blockEntry, itemEntry } from '../state/catalog'
import { assetLibrary } from '../minecraft/assets'

type ProjectStore = ReturnType<typeof useProjectStore>
type ViewPreset = 'home' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'

const MIN_SCALE = MIN_SIZE
const GRID_EXTENT = 28
const GRID_DIVISIONS = 56
const GRID_CELL = GRID_EXTENT / GRID_DIVISIONS

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean.slice(0, 6)
  const value = Number.parseInt(full, 16)
  if (!Number.isFinite(value)) return [127, 127, 127]
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

export class SceneManager {
  private readonly container: HTMLElement
  private readonly store: ProjectStore
  private readonly renderer: THREE.WebGLRenderer
  private readonly scene = new THREE.Scene()
  private readonly perspCamera: THREE.PerspectiveCamera
  private readonly orthoCamera: THREE.OrthographicCamera
  private camera: THREE.Camera
  private readonly orbit: OrbitControls
  private readonly gizmo: TransformControls
  private readonly grid: THREE.GridHelper
  private readonly axes: THREE.AxesHelper
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly objects = new Map<string, THREE.Object3D>()
  private readonly textures = new Map<string, THREE.Texture>()
  private readonly assetTexturePromises = new Map<string, Promise<THREE.Texture | null>>()
  private readonly assetTextures = new Map<string, THREE.Texture>()
  private readonly selectionBox = new THREE.Box3()
  private readonly outline: THREE.Box3Helper

  private currentCameraMode: CameraMode = 'perspective'
  private attachedId: string | null = null
  private attachedToPivot = false
  private gizmoDragging = false
  private snapBypass = false
  private transformDrag:
    | {
        id: string
        tool: ToolMode
        axis: 0 | 1 | 2 | null
        sign: 1 | -1
        startCenter: THREE.Vector3
        startPivot: THREE.Vector3
        startScale: THREE.Vector3
        startQuaternion: THREE.Quaternion
      }
    | null = null
  private readonly pivotProxy = new THREE.Object3D()
  private readonly pivotMarker: THREE.Group
  private raf = 0
  private resizeObserver: ResizeObserver | null = null
  private down: { x: number; y: number; onGizmo: boolean } | null = null
  private pointerAt: { x: number; y: number } | null = null

  constructor(container: HTMLElement, store: ProjectStore) {
    this.container = container
    this.store = store

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.setClearColor(0x14161a, 1)
    this.renderer.domElement.style.display = 'block'
    this.renderer.domElement.style.width = '100%'
    this.renderer.domElement.style.height = '100%'
    this.renderer.domElement.style.touchAction = 'none'
    container.appendChild(this.renderer.domElement)

    const width = Math.max(container.clientWidth, 1)
    const height = Math.max(container.clientHeight, 1)

    this.perspCamera = new THREE.PerspectiveCamera(45, width / height, 0.05, 500)
    this.perspCamera.position.set(10, 9, 10)

    const aspect = width / height
    const halfHeight = 9
    this.orthoCamera = new THREE.OrthographicCamera(
      -halfHeight * aspect,
      halfHeight * aspect,
      halfHeight,
      -halfHeight,
      0.05,
      500,
    )
    this.orthoCamera.position.copy(this.perspCamera.position)
    this.camera = this.perspCamera

    this.scene.background = new THREE.Color(0x14161a)
    this.scene.fog = new THREE.Fog(0x14161a, 18, 60)

    const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x252a31, 2.1)
    this.scene.add(hemi)

    const key = new THREE.DirectionalLight(0xffffff, 2.35)
    key.position.set(9, 14, 7)
    this.scene.add(key)

    const fill = new THREE.DirectionalLight(0x8fb4ff, 0.85)
    fill.position.set(-10, 7, -9)
    this.scene.add(fill)

    const rim = new THREE.DirectionalLight(0xffd9a0, 0.5)
    rim.position.set(0, 4, -14)
    this.scene.add(rim)

    this.grid = new THREE.GridHelper(GRID_EXTENT, GRID_DIVISIONS, 0x3f4854, 0x252a32)
    const gridMaterial = this.grid.material as THREE.Material
    gridMaterial.transparent = true
    gridMaterial.opacity = 0.72
    this.grid.position.y = 0.001
    this.scene.add(this.grid)

    this.axes = new THREE.AxesHelper(2.4)
    this.axes.position.y = 0.002
    this.scene.add(this.axes)

    this.outline = new THREE.Box3Helper(this.selectionBox, 0x8ce89d)
    const outlineMaterial = this.outline.material as THREE.LineBasicMaterial
    outlineMaterial.depthTest = false
    outlineMaterial.transparent = true
    outlineMaterial.opacity = 0.95
    this.outline.renderOrder = 999
    this.outline.visible = false
    this.scene.add(this.outline)

    this.orbit = new OrbitControls(this.perspCamera, this.renderer.domElement)
    this.orbit.enableDamping = true
    this.orbit.dampingFactor = 0.08
    this.orbit.screenSpacePanning = true
    this.orbit.minDistance = 1.2
    this.orbit.maxDistance = 140
    this.orbit.maxPolarAngle = Math.PI * 0.497
    this.orbit.target.set(0, 1, 0)
    this.orbit.update()

    this.pivotMarker = this.buildPivotMarker()
    this.pivotMarker.visible = false
    this.scene.add(this.pivotMarker)
    this.scene.add(this.pivotProxy)

    this.gizmo = new TransformControls(this.perspCamera, this.renderer.domElement)
    this.gizmo.setSize(0.82)
    this.gizmo.space = 'world'
    this.gizmo.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: unknown }).value)
      this.gizmoDragging = dragging
      this.orbit.enabled = !dragging
      if (dragging) {
        this.store.beginTransform()
        this.captureTransform()
      } else {
        this.applyGizmoTransform()
        this.transformDrag = null
        this.sync()
      }
    })
    this.gizmo.addEventListener('objectChange', () => {
      if (this.gizmoDragging) this.applyGizmoTransform()
    })
    this.scene.add(this.gizmo.getHelper())

    window.addEventListener('keydown', this.handleModifierKey)
    window.addEventListener('keyup', this.handleModifierKey)

    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDownCapture, true)
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp)
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(container)
    this.resize()
  }

  start(): void {
    this.sync()
    this.animate()
  }

  sync(): void {
    const store = this.store
    const alive = new Set(store.displays.map((display) => display.id))

    for (const [id, object] of this.objects) {
      if (!alive.has(id)) {
        if (this.attachedId === id) this.detachGizmo()
        this.scene.remove(object)
        this.disposeObject(object)
        this.objects.delete(id)
      }
    }

    for (const display of store.displays) {
      let object = this.objects.get(display.id)
      const key = this.contentKey(display)
      if (!object || object.userData.contentKey !== key) {
        if (object) {
          if (this.attachedId === display.id) this.detachGizmo()
          this.scene.remove(object)
          this.disposeObject(object)
        }
        object = this.buildObject(display)
        object.userData.contentKey = key
        this.objects.set(display.id, object)
        this.scene.add(object)
      }

      if (this.gizmoDragging && this.attachedId === display.id && !this.attachedToPivot) {
        // The gizmo is the source of truth while dragging. Only refresh the
        // content offset so one-sided scaling keeps the opposite face planted.
        object.visible = display.visible
        const content = object.userData.content as THREE.Group | undefined
        if (content) {
          this.updateContentOffset(
            display.position,
            displayPivot(display),
            object.scale,
            object.quaternion,
            content,
          )
        }
      } else {
        this.applyDisplayTransform(object, display)
      }
    }

    this.grid.visible = store.gridVisible
    this.axes.visible = store.gridVisible

    // Reconfiguring TransformControls mid-drag makes it stutter, so only
    // apply the tool/space/snap settings between drags.
    if (!this.gizmoDragging) this.configureGizmo()

    this.applyCameraMode(store.cameraMode)

    const display = store.selected
    const object = display ? this.objects.get(display.id) : undefined
    const transformable = Boolean(display && object && !display.locked && display.visible)

    this.pivotMarker.visible = false

    if (display && object && transformable) {
      const pivot = displayPivot(display)
      if (store.tool === 'pivot') {
        this.pivotMarker.position.set(pivot[0], pivot[1], pivot[2])
        this.pivotMarker.visible = true
        this.pivotProxy.position.set(pivot[0], pivot[1], pivot[2])

        if (!this.gizmoDragging) {
          if (this.attachedId !== display.id || !this.attachedToPivot) {
            this.gizmo.attach(this.pivotProxy)
            this.attachedId = display.id
            this.attachedToPivot = true
          }
          this.gizmo.enabled = true
          this.gizmo.getHelper().visible = true
        }
      } else if (!this.gizmoDragging) {
        if (this.attachedId !== display.id || this.attachedToPivot) {
          this.gizmo.attach(object)
          this.attachedId = display.id
          this.attachedToPivot = false
        }
        this.gizmo.enabled = true
        this.gizmo.getHelper().visible = true
      }
    } else {
      this.detachGizmo()
      this.gizmo.enabled = false
      this.gizmo.getHelper().visible = false
    }
  }

  private configureGizmo(): void {
    const store = this.store
    this.applySnaps()

    this.gizmo.space = store.tool === 'scale' ? 'local' : 'world'
    this.gizmo.mode = store.tool === 'pivot' ? 'translate' : store.tool
  }

  private applySnaps(): void {
    const store = this.store
    const snapping = store.snapEnabled && !this.snapBypass
    this.gizmo.translationSnap = snapping ? store.snapMove : null
    this.gizmo.rotationSnap = snapping ? THREE.MathUtils.degToRad(store.snapRotate) : null
    this.gizmo.scaleSnap = snapping ? store.snapScale : null
  }

  private applyDisplayTransform(object: THREE.Object3D, display: Display): void {
    const pivot = displayPivot(display)
    object.position.set(pivot[0], pivot[1], pivot[2])
    object.quaternion.set(
      display.rotation[0],
      display.rotation[1],
      display.rotation[2],
      display.rotation[3],
    )
    object.scale.set(display.size[0], display.size[1], display.size[2])
    object.visible = display.visible

    const content = object.userData.content as THREE.Group | undefined
    if (content) {
      this.updateContentOffset(
        display.position,
        pivot,
        object.scale,
        object.quaternion,
        content,
      )
    }
  }

  /**
   * The display group sits at the pivot. Its inner content group is offset so
   * the model center lands on `center`, which keeps the visible model in place
   * when the pivot moves.
   */
  private updateContentOffset(
    center: Vec3,
    pivot: Vec3,
    scale: THREE.Vector3,
    rotation: THREE.Quaternion,
    content: THREE.Group,
  ): void {
    const offset = new THREE.Vector3(
      center[0] - pivot[0],
      center[1] - pivot[1],
      center[2] - pivot[2],
    )
    offset.applyQuaternion(rotation.clone().invert())
    offset.set(
      offset.x / Math.max(scale.x, MIN_SCALE),
      offset.y / Math.max(scale.y, MIN_SCALE),
      offset.z / Math.max(scale.z, MIN_SCALE),
    )
    content.position.copy(offset)
  }

  /** Local, unscaled extent of the rendered model (used for flat-axis checks). */
  private contentBaseExtents(object: THREE.Object3D): THREE.Vector3 {
    const content = object.userData.content as THREE.Group | undefined
    if (!content) return new THREE.Vector3(1, 1, 1)

    object.updateWorldMatrix(true, true)
    const inverse = new THREE.Matrix4().copy(object.matrixWorld).invert()
    const matrix = new THREE.Matrix4()
    const bounds = new THREE.Box3()
    const box = new THREE.Box3()

    content.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return
      if (!child.geometry.boundingBox) child.geometry.computeBoundingBox()
      if (!child.geometry.boundingBox) return
      box.copy(child.geometry.boundingBox)
      matrix.multiplyMatrices(inverse, child.matrixWorld)
      box.applyMatrix4(matrix)
      bounds.union(box)
    })

    if (bounds.isEmpty()) return new THREE.Vector3(1, 1, 1)
    return bounds.getSize(new THREE.Vector3())
  }

  /**
   * Snap resized geometry to the visible grid. For an axis-aligned one-sided
   * drag this snaps the moving vertex to the nearest world grid line; other
   * cases fall back to snapping the local dimension to a multiple of the cell.
   */
  private snapScaleToGrid(
    object: THREE.Object3D,
    axis: 0 | 1 | 2 | null,
    size: THREE.Vector3,
  ): void {
    const base = this.contentBaseExtents(object)
    const drag = this.transformDrag
    const uniform = axis === null

    if (!uniform && drag && !this.store.scaleBothSides) {
      const extent = base.getComponent(axis)
      if (extent > 1e-4) {
        const rotation = drag.startQuaternion
        const axisWorld = new THREE.Vector3().setComponent(axis, 1).applyQuaternion(rotation)
        let dominant = 0
        for (let index = 1; index < 3; index++) {
          if (Math.abs(axisWorld.getComponent(index)) > Math.abs(axisWorld.getComponent(dominant))) {
            dominant = index
          }
        }

        if (Math.abs(axisWorld.getComponent(dominant)) > 0.999) {
          const startLength = extent * Math.max(drag.startScale.getComponent(axis), MIN_SCALE)
          const localCenter = drag.startCenter
            .clone()
            .sub(drag.startPivot)
            .applyQuaternion(rotation.clone().invert())
          const fixedLocal = localCenter.getComponent(axis) - drag.sign * startLength * 0.5
          const fixedWorld = drag.startPivot
            .clone()
            .add(new THREE.Vector3().setComponent(axis, fixedLocal).applyQuaternion(rotation))
          const movingWorld = fixedWorld
            .clone()
            .add(
              axisWorld
                .clone()
                .multiplyScalar(drag.sign * size.getComponent(axis) * extent),
            )

          const snapped = Math.round(movingWorld.getComponent(dominant) / GRID_CELL) * GRID_CELL
          const signedDelta = snapped - fixedWorld.getComponent(dominant)
          const denominator = drag.sign * axisWorld.getComponent(dominant)
          const nextLength = Math.max(MIN_SCALE * extent, signedDelta / denominator)
          size.setComponent(axis, nextLength / extent)
          return
        }
      }
    }

    for (let index = 0; index < 3; index++) {
      if (!uniform && index !== axis) continue

      const extent = base.getComponent(index)
      if (extent <= 1e-4) continue

      const current = size.getComponent(index) * extent
      const snapped = Math.max(GRID_CELL, Math.round(current / GRID_CELL) * GRID_CELL)
      size.setComponent(index, snapped / extent)
    }
  }

  private detachGizmo(): void {
    if (this.attachedId !== null) {
      this.gizmo.detach()
      this.attachedId = null
      this.attachedToPivot = false
    }
    this.pivotMarker.visible = false
  }

  setView(view: ViewPreset): void {
    const target = this.orbit.target
    const distance = view === 'home' ? 19 : 22
    const offset = new THREE.Vector3()

    switch (view) {
      case 'front':
        offset.set(0, 0, distance)
        break
      case 'back':
        offset.set(0, 0, -distance)
        break
      case 'left':
        offset.set(-distance, 0, 0)
        break
      case 'right':
        offset.set(distance, 0, 0)
        break
      case 'top':
        offset.set(0, distance, 0.001)
        break
      case 'bottom':
        offset.set(0, -distance, 0.001)
        break
      case 'home':
      default:
        offset.set(distance * 0.62, distance * 0.44, distance * 0.62)
        break
    }

    this.camera.up.set(0, 1, 0)
    this.camera.position.copy(target).add(offset)
    this.orbit.update()
  }

  focusSelection(): void {
    const selected = this.store.selectedId ? this.objects.get(this.store.selectedId) : undefined
    const box = new THREE.Box3()

    if (selected && selected.visible) {
      box.setFromObject(selected)
    } else {
      for (const object of this.objects.values()) {
        if (object.visible) box.expandByObject(object)
      }
    }

    if (box.isEmpty()) {
      this.setView('home')
      return
    }

    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.5)
    const direction = this.camera.position.clone().sub(this.orbit.target)
    if (direction.lengthSq() < 1e-6) direction.set(1, 0.8, 1)
    direction.normalize()

    this.camera.up.set(0, 1, 0)
    this.orbit.target.copy(center)
    this.camera.position.copy(center).addScaledVector(direction, radius * 4 + 2)
    this.orbit.update()
  }

  setCameraMode(mode: CameraMode): void {
    this.applyCameraMode(mode)
  }

  dispose(): void {
    cancelAnimationFrame(this.raf)
    this.resizeObserver?.disconnect()
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDownCapture, true)
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown)
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp)
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove)
    window.removeEventListener('keydown', this.handleModifierKey)
    window.removeEventListener('keyup', this.handleModifierKey)
    this.gizmo.detach()
    this.gizmo.dispose()
    this.orbit.dispose()
    for (const object of this.objects.values()) this.disposeObject(object)
    this.objects.clear()
    this.scene.remove(this.pivotMarker)
    this.disposeObject(this.pivotMarker)
    for (const texture of this.textures.values()) texture.dispose()
    this.textures.clear()
    for (const texture of this.assetTextures.values()) {
      if (texture.image instanceof ImageBitmap) texture.image.close()
      texture.dispose()
    }
    this.assetTextures.clear()
    this.assetTexturePromises.clear()
    this.renderer.dispose()
    this.renderer.domElement.remove()
  }

  private applyCameraMode(mode: CameraMode): void {
    if (mode === this.currentCameraMode) return
    this.currentCameraMode = mode
    const next = mode === 'orthographic' ? this.orthoCamera : this.perspCamera
    next.position.copy(this.camera.position)
    next.quaternion.copy(this.camera.quaternion)
    next.up.copy(this.camera.up)
    this.camera = next
    this.orbit.object = next
    this.gizmo.camera = next
    this.resize()
  }

  private resize(): void {
    const width = Math.max(this.container.clientWidth, 1)
    const height = Math.max(this.container.clientHeight, 1)
    const aspect = width / height

    this.renderer.setSize(width, height, false)

    this.perspCamera.aspect = aspect
    this.perspCamera.updateProjectionMatrix()

    const halfHeight = 9
    this.orthoCamera.top = halfHeight
    this.orthoCamera.bottom = -halfHeight
    this.orthoCamera.left = -halfHeight * aspect
    this.orthoCamera.right = halfHeight * aspect
    this.orthoCamera.updateProjectionMatrix()
  }

  private contentKey(display: Display): string {
    return display.kind === 'block_display'
      ? `block:${display.block.id}:${JSON.stringify(display.block.properties)}:${assetLibrary.revision}`
      : `item:${display.item.id}:${display.itemContext}:${assetLibrary.revision}`
  }

  private buildObject(display: Display): THREE.Object3D {
    const group = new THREE.Group()
    group.userData.displayId = display.id
    group.userData.buildToken = 0

    const content = new THREE.Group()
    group.userData.content = content
    content.add(this.buildPlaceholder(display))
    group.add(content)

    void this.populateContent(display, group)
    return group
  }

  private buildPlaceholder(display: Display): THREE.Object3D {
    if (display.kind === 'block_display') {
      const entry = blockEntry(display.block.id)
      const geometry = new THREE.BoxGeometry(1, 1, 1)
      const material = new THREE.MeshStandardMaterial({
        map: this.blockTexture(entry.color),
        roughness: 0.86,
        metalness: 0.02,
      })
      const mesh = new THREE.Mesh(geometry, material)
      mesh.userData.displayId = display.id
      return mesh
    }

    const entry = itemEntry(display.item.id)
    const card = new THREE.Group()

    const geometry = new THREE.BoxGeometry(0.55, 0.55, 0.07)
    const material = new THREE.MeshStandardMaterial({
      color: entry.color,
      roughness: 0.42,
      metalness: 0.22,
    })
    const mesh = new THREE.Mesh(geometry, material)
    mesh.userData.displayId = display.id
    card.add(mesh)

    const frameMaterial = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.28,
    })
    card.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry), frameMaterial))

    return card
  }

  private async populateContent(display: Display, group: THREE.Group): Promise<void> {
    if (!assetLibrary.loaded) return

    const token = (group.userData.buildToken as number) + 1
    group.userData.buildToken = token
    const content = group.userData.content as THREE.Group | undefined
    if (!content) return

    const groups =
      display.kind === 'block_display'
        ? assetLibrary.buildBlockModel(display.block.id, display.block.properties)
        : assetLibrary.buildItemModel(display.item.id)

    if (!groups.length) return

    const built: Array<{ data: (typeof groups)[number]; texture: THREE.Texture }> = []
    for (const data of groups) {
      const texture = await this.assetTexture(data.texture)
      if (group.userData.buildToken !== token || this.objects.get(display.id) !== group) return
      if (texture) built.push({ data, texture })
    }

    if (
      group.userData.buildToken !== token ||
      this.objects.get(display.id) !== group ||
      !built.length
    ) {
      return
    }

    for (const child of [...content.children]) {
      content.remove(child)
      this.disposeObject(child)
    }

    for (const { data, texture } of built) {
      const geometry = new THREE.BufferGeometry()
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(data.positions, 3))
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(data.uvs, 2))
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(data.colors, 3))
      geometry.setIndex(data.indices)
      geometry.computeBoundingSphere()

      const material = new THREE.MeshBasicMaterial({
        map: texture,
        vertexColors: true,
        alphaTest: 0.5,
        side: data.doubleSided ? THREE.DoubleSide : THREE.FrontSide,
      })

      const mesh = new THREE.Mesh(geometry, material)
      mesh.userData.displayId = display.id
      content.add(mesh)
    }
  }

  private assetTexture(path: string): Promise<THREE.Texture | null> {
    const inFlight = this.assetTexturePromises.get(path)
    if (inFlight) return inFlight

    const promise = (async (): Promise<THREE.Texture | null> => {
      const blob = await assetLibrary.getTextureBlob(path)
      if (!blob) return null

      let bitmap: ImageBitmap
      try {
        bitmap = await createImageBitmap(blob)
      } catch {
        return null
      }

      const texture = new THREE.Texture(bitmap)
      texture.flipY = false
      texture.colorSpace = THREE.SRGBColorSpace
      texture.magFilter = THREE.NearestFilter
      texture.minFilter = THREE.NearestMipmapLinearFilter
      texture.generateMipmaps = true
      texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
      texture.needsUpdate = true

      this.assetTextures.set(path, texture)
      return texture
    })()

    this.assetTexturePromises.set(path, promise)
    return promise
  }

  private blockTexture(color: string): THREE.Texture {
    const cached = this.textures.get(color)
    if (cached) return cached

    const size = 16
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const context = canvas.getContext('2d')
    if (!context) {
      const fallback = new THREE.DataTexture(new Uint8Array([127, 127, 127, 255]), 1, 1)
      fallback.needsUpdate = true
      return fallback
    }

    const [r, g, b] = hexToRgb(color)
    const random = mulberry32((r << 16) | (g << 8) | b || 0x9e3779b9)

    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const factor = 0.86 + random() * 0.26
        const rr = Math.max(0, Math.min(255, Math.round(r * factor)))
        const gg = Math.max(0, Math.min(255, Math.round(g * factor)))
        const bb = Math.max(0, Math.min(255, Math.round(b * factor)))
        context.fillStyle = `rgb(${rr},${gg},${bb})`
        context.fillRect(x, y, 1, 1)
      }
    }

    context.globalAlpha = 0.35
    context.strokeStyle = `rgb(${Math.round(r * 0.66)},${Math.round(g * 0.66)},${Math.round(b * 0.66)})`
    context.lineWidth = 1
    for (let i = 0; i < 5; i++) {
      const x = Math.floor(random() * size)
      const y = Math.floor(random() * size)
      context.beginPath()
      context.moveTo(x, y)
      context.lineTo(x + Math.floor(random() * 4) - 2, y + Math.floor(random() * 4) - 2)
      context.stroke()
    }
    context.globalAlpha = 1

    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    texture.magFilter = THREE.NearestFilter
    texture.minFilter = THREE.NearestMipmapLinearFilter
    texture.generateMipmaps = true
    texture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    texture.needsUpdate = true

    this.textures.set(color, texture)
    return texture
  }

  private captureTransform(): void {
    this.transformDrag = null

    const id = this.attachedId
    const display = id ? this.store.displays.find((entry) => entry.id === id) : undefined
    if (!id || !display) return

    const axis =
      this.gizmo.axis === 'X'
        ? 0
        : this.gizmo.axis === 'Y'
          ? 1
          : this.gizmo.axis === 'Z'
            ? 2
            : null

    const pivot = displayPivot(display)
    const startPivot = new THREE.Vector3(pivot[0], pivot[1], pivot[2])
    const startQuaternion = new THREE.Quaternion(
      display.rotation[0],
      display.rotation[1],
      display.rotation[2],
      display.rotation[3],
    )

    this.transformDrag = {
      id,
      tool: this.store.tool,
      axis,
      sign:
        axis !== null && this.store.tool === 'scale'
          ? this.scaleHandleSign(startPivot, startQuaternion, axis)
          : 1,
      startCenter: new THREE.Vector3(
        display.position[0],
        display.position[1],
        display.position[2],
      ),
      startPivot,
      startScale: new THREE.Vector3(display.size[0], display.size[1], display.size[2]),
      startQuaternion,
    }
  }

  /**
   * TransformControls uses the same axis name for the positive and negative
   * scale handles. Project the local axis to screen space and compare it with
   * the initial pointer to see which handle the user grabbed.
   */
  private scaleHandleSign(
    pivot: THREE.Vector3,
    quaternion: THREE.Quaternion,
    axis: 0 | 1 | 2,
  ): 1 | -1 {
    const pointer = this.pointerAt
    if (!pointer) return 1

    const localAxis = new THREE.Vector3()
    localAxis.setComponent(axis, 1)
    localAxis.applyQuaternion(quaternion)

    const rect = this.renderer.domElement.getBoundingClientRect()
    const toScreen = (point: THREE.Vector3) => {
      const projected = point.clone().project(this.camera)
      return {
        x: rect.left + ((projected.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - projected.y) / 2) * rect.height,
      }
    }

    const from = toScreen(pivot)
    const to = toScreen(pivot.clone().add(localAxis))
    const dx = pointer.x - from.x
    const dy = pointer.y - from.y
    const ax = to.x - from.x
    const ay = to.y - from.y

    return dx * ax + dy * ay >= 0 ? 1 : -1
  }

  private applyGizmoTransform(): void {
    const drag = this.transformDrag
    if (!drag) return

    const object = this.objects.get(drag.id)
    if (!object) return

    if (drag.tool === 'pivot') {
      const position = this.pivotProxy.position
      this.pivotMarker.position.copy(position)
      this.store.applyPivot(drag.id, [position.x, position.y, position.z], false)
      return
    }

    const pivot = drag.startPivot.clone()
    const center = drag.startCenter.clone()
    const rotation = object.quaternion.clone()
    const size = new THREE.Vector3(
      Math.max(MIN_SCALE, object.scale.x),
      Math.max(MIN_SCALE, object.scale.y),
      Math.max(MIN_SCALE, object.scale.z),
    )
    object.scale.copy(size)

    if (drag.tool === 'scale' && this.store.gridVisible && !this.snapBypass) {
      this.snapScaleToGrid(object, drag.axis, size)
      object.scale.copy(size)
    }

    if (drag.tool === 'translate') {
      pivot.copy(object.position)
      center.copy(drag.startCenter).add(object.position.clone().sub(drag.startPivot))
    } else if (drag.tool === 'rotate') {
      // Orbit the model center around the pivot by the rotation delta.
      const relative = drag.startCenter.clone().sub(drag.startPivot)
      relative.applyQuaternion(drag.startQuaternion.clone().invert())
      relative.applyQuaternion(rotation)
      center.copy(drag.startPivot).add(relative)
      object.position.copy(drag.startPivot)
    } else {
      // Scale around the pivot, or from the opposite face for one-sided drags.
      const bothSides = this.store.scaleBothSides || drag.axis === null
      if (bothSides) {
        const relative = drag.startCenter.clone().sub(drag.startPivot)
        relative.applyQuaternion(rotation.clone().invert())
        relative.set(
          relative.x * (size.x / Math.max(drag.startScale.x, MIN_SCALE)),
          relative.y * (size.y / Math.max(drag.startScale.y, MIN_SCALE)),
          relative.z * (size.z / Math.max(drag.startScale.z, MIN_SCALE)),
        )
        relative.applyQuaternion(rotation)
        center.copy(drag.startPivot).add(relative)
      } else {
        const axis = drag.axis as 0 | 1 | 2
        const delta = size.getComponent(axis) - drag.startScale.getComponent(axis)
        const offset = new THREE.Vector3()

        // Flat item sprites have no thickness on one local axis. Scaling that
        // axis cannot make them visibly larger, so do not translate their
        // center along it (otherwise the sprite appears to slide forward).
        const extent = this.contentBaseExtents(object).getComponent(axis)
        const visibleExtent = extent * Math.max(drag.startScale.getComponent(axis), MIN_SCALE)
        if (visibleExtent > 1e-4) offset.setComponent(axis, delta * 0.5 * drag.sign)

        offset.applyQuaternion(rotation)
        center.copy(drag.startCenter).add(offset)
      }
      object.position.copy(drag.startPivot)
    }

    object.quaternion.copy(rotation)
    object.scale.copy(size)

    const content = object.userData.content as THREE.Group | undefined
    if (content) {
      this.updateContentOffset(
        [center.x, center.y, center.z],
        [pivot.x, pivot.y, pivot.z],
        size,
        rotation,
        content,
      )
    }

    const nextPosition: Vec3 = [center.x, center.y, center.z]
    const nextRotation: Quat = [rotation.x, rotation.y, rotation.z, rotation.w]
    const nextSize: Vec3 = [size.x, size.y, size.z]

    this.store.applyTransform(drag.id, nextPosition, nextRotation, nextSize, false)

    // Translation moves the pivot with the model. One-sided scaling keeps the
    // pivot where it started so the gizmo does not chase the cursor.
    if (drag.tool === 'translate') {
      this.store.applyPivot(drag.id, [pivot.x, pivot.y, pivot.z], false)
    } else if (
      drag.tool === 'scale' &&
      drag.axis !== null &&
      !this.store.scaleBothSides
    ) {
      this.store.applyPivot(
        drag.id,
        [drag.startPivot.x, drag.startPivot.y, drag.startPivot.z],
        false,
      )
    }
  }

  private buildPivotMarker(): THREE.Group {
    const group = new THREE.Group()

    const core = new THREE.Mesh(
      new THREE.SphereGeometry(0.045, 16, 12),
      new THREE.MeshBasicMaterial({
        color: 0xfff2bd,
        depthTest: false,
        transparent: true,
        opacity: 0.98,
      }),
    )
    core.renderOrder = 1002
    group.add(core)

    const axes: Array<[THREE.Vector3, number]> = [
      [new THREE.Vector3(0.34, 0, 0), 0xff6b6b],
      [new THREE.Vector3(0, 0.34, 0), 0x8ce89d],
      [new THREE.Vector3(0, 0, 0.34), 0x74a9ff],
    ]

    for (const [direction, color] of axes) {
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        direction,
      ])
      const line = new THREE.Line(
        geometry,
        new THREE.LineBasicMaterial({
          color,
          depthTest: false,
          transparent: true,
          opacity: 0.95,
        }),
      )
      line.renderOrder = 1001
      group.add(line)
    }

    return group
  }

  private handleModifierKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Shift') return
    const bypass = event.type === 'keydown'
    if (this.snapBypass === bypass) return
    this.snapBypass = bypass
    this.applySnaps()
  }

  private pick(event: PointerEvent): string | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return null

    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointer, this.camera)

    const candidates: THREE.Object3D[] = []
    for (const object of this.objects.values()) {
      if (object.visible) candidates.push(object)
    }

    const hits = this.raycaster.intersectObjects(candidates, true)
    for (const hit of hits) {
      let current: THREE.Object3D | null = hit.object
      while (current) {
        const id = current.userData.displayId
        if (typeof id === 'string') return id
        current = current.parent
      }
    }
    return null
  }

  private handlePointerDownCapture = (event: PointerEvent): void => {
    if (event.button !== 0) return
    this.pointerAt = { x: event.clientX, y: event.clientY }
  }

  private handlePointerDown = (event: PointerEvent): void => {
    if (event.button !== 0) return
    this.down = { x: event.clientX, y: event.clientY, onGizmo: this.gizmo.axis !== null }
  }

  private handlePointerUp = (event: PointerEvent): void => {
    const down = this.down
    this.down = null
    if (!down || event.button !== 0) return
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > 5) return
    if (down.onGizmo || this.gizmo.axis !== null) return
    this.store.select(this.pick(event))
  }

  private handlePointerMove = (event: PointerEvent): void => {
    if (this.gizmoDragging || this.gizmo.axis !== null) return
    const hovered = this.pick(event) !== null
    this.renderer.domElement.style.cursor = hovered ? 'pointer' : 'default'
  }

  private animate = (): void => {
    this.raf = requestAnimationFrame(this.animate)
    this.orbit.update()

    const selected = this.store.selectedId ? this.objects.get(this.store.selectedId) : undefined
    if (selected && selected.visible) {
      this.selectionBox.setFromObject(selected)
      this.outline.visible = true
    } else {
      this.outline.visible = false
    }

    this.renderer.render(this.scene, this.camera)
  }

  private disposeObject(object: THREE.Object3D): void {
    object.traverse((child) => {
      if (child instanceof THREE.Mesh || child instanceof THREE.Line) {
        child.geometry.dispose()
        const material = child.material
        if (Array.isArray(material)) {
          for (const entry of material) entry.dispose()
        } else {
          material.dispose()
        }
      }
    })
  }
}
