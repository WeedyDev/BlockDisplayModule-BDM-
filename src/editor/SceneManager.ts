import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import type { CameraMode, Display, Quat, ToolMode, Vec3 } from '../state/types'
import type { useProjectStore } from '../state/project'
import { MIN_SIZE } from '../state/project'
import { blockEntry, itemEntry } from '../state/catalog'
import { assetLibrary } from '../minecraft/assets'

type ProjectStore = ReturnType<typeof useProjectStore>
type ViewPreset = 'home' | 'front' | 'back' | 'left' | 'right' | 'top' | 'bottom'

const MIN_SCALE = MIN_SIZE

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
  private attachedObject: THREE.Object3D | null = null
  private gizmoDragging = false
  private scaleDrag:
    | {
        id: string
        axis: 0 | 1 | 2
        sign: 1 | -1
        startPosition: THREE.Vector3
        startScale: THREE.Vector3
        startQuaternion: THREE.Quaternion
      }
    | null = null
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

    this.grid = new THREE.GridHelper(28, 28, 0x3f4854, 0x252a32)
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

    this.gizmo = new TransformControls(this.perspCamera, this.renderer.domElement)
    this.gizmo.setSize(0.72)
    this.gizmo.space = 'world'
    this.gizmo.addEventListener('dragging-changed', (event) => {
      const dragging = Boolean((event as { value?: unknown }).value)
      this.gizmoDragging = dragging
      this.orbit.enabled = !dragging
      if (dragging) {
        this.store.beginTransform()
        this.captureScaleDrag()
      } else {
        this.applyGizmoTransform()
        this.scaleDrag = null
      }
    })
    this.gizmo.addEventListener('objectChange', () => {
      if (this.gizmoDragging) this.applyGizmoTransform()
    })
    this.scene.add(this.gizmo.getHelper())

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

      object.position.set(display.position[0], display.position[1], display.position[2])
      object.quaternion.set(
        display.rotation[0],
        display.rotation[1],
        display.rotation[2],
        display.rotation[3],
      )
      object.scale.set(display.size[0], display.size[1], display.size[2])
      object.visible = display.visible
    }

    this.grid.visible = store.gridVisible
    this.axes.visible = store.gridVisible

    this.gizmo.translationSnap = store.snapEnabled ? store.snapMove : null
    this.gizmo.rotationSnap = store.snapEnabled ? THREE.MathUtils.degToRad(store.snapRotate) : null
    this.gizmo.scaleSnap = store.snapEnabled ? store.snapScale : null
    this.gizmo.space = store.tool === 'scale' ? 'local' : 'world'
    this.gizmo.mode = store.tool as ToolMode

    this.applyCameraMode(store.cameraMode)

    const display = store.selected
    const object = display ? this.objects.get(display.id) : undefined

    if (display && object && !display.locked && display.visible) {
      if (this.attachedId !== display.id || this.attachedObject !== object) {
        this.gizmo.attach(object)
        this.attachedId = display.id
        this.attachedObject = object
      }
      this.gizmo.enabled = true
      this.gizmo.getHelper().visible = true
    } else {
      this.detachGizmo()
      this.gizmo.enabled = false
      this.gizmo.getHelper().visible = false
    }
  }

  private detachGizmo(): void {
    if (this.attachedId !== null) {
      this.gizmo.detach()
      this.attachedId = null
      this.attachedObject = null
    }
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
    this.gizmo.detach()
    this.gizmo.dispose()
    this.orbit.dispose()
    for (const object of this.objects.values()) this.disposeObject(object)
    this.objects.clear()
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
    group.add(this.buildPlaceholder(display))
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

    for (const child of [...group.children]) {
      group.remove(child)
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
      group.add(mesh)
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

  private captureScaleDrag(): void {
    this.scaleDrag = null
    if (this.store.tool !== 'scale' || this.store.scaleBothSides) return

    const object = this.attachedObject
    const id = this.attachedId
    if (!object || !id) return

    const axis =
      this.gizmo.axis === 'X'
        ? 0
        : this.gizmo.axis === 'Y'
          ? 1
          : this.gizmo.axis === 'Z'
            ? 2
            : null
    if (axis === null) return

    this.scaleDrag = {
      id,
      axis,
      sign: this.scaleHandleSign(object, axis),
      startPosition: object.position.clone(),
      startScale: object.scale.clone(),
      startQuaternion: object.quaternion.clone(),
    }
  }

  /**
   * TransformControls uses the same axis name for the positive and negative
   * scale handles. Project the local axis to screen space and compare it with
   * the initial pointer to see which handle the user grabbed.
   */
  private scaleHandleSign(object: THREE.Object3D, axis: 0 | 1 | 2): 1 | -1 {
    const pointer = this.pointerAt
    if (!pointer) return 1

    const localAxis = new THREE.Vector3()
    localAxis.setComponent(axis, 1)
    localAxis.applyQuaternion(object.quaternion)

    const center = object.getWorldPosition(new THREE.Vector3())
    const rect = this.renderer.domElement.getBoundingClientRect()
    const toScreen = (point: THREE.Vector3) => {
      const projected = point.clone().project(this.camera)
      return {
        x: rect.left + ((projected.x + 1) / 2) * rect.width,
        y: rect.top + ((1 - projected.y) / 2) * rect.height,
      }
    }

    const from = toScreen(center)
    const to = toScreen(center.clone().add(localAxis))
    const dx = pointer.x - from.x
    const dy = pointer.y - from.y
    const ax = to.x - from.x
    const ay = to.y - from.y

    return dx * ax + dy * ay >= 0 ? 1 : -1
  }

  private applyGizmoTransform(): void {
    const id = this.attachedId
    const object = id ? this.objects.get(id) : undefined
    if (!id || !object) return

    const size: Vec3 = [
      Math.max(MIN_SCALE, object.scale.x),
      Math.max(MIN_SCALE, object.scale.y),
      Math.max(MIN_SCALE, object.scale.z),
    ]
    if (
      size[0] !== object.scale.x ||
      size[1] !== object.scale.y ||
      size[2] !== object.scale.z
    ) {
      object.scale.set(size[0], size[1], size[2])
    }

    // One-sided scaling keeps the opposite face planted: the object's center
    // shifts by half of the size delta along the dragged local axis.
    const drag = this.scaleDrag
    if (
      drag &&
      drag.id === id &&
      this.store.tool === 'scale' &&
      !this.store.scaleBothSides
    ) {
      const delta = size[drag.axis] - drag.startScale.getComponent(drag.axis)
      const offset = new THREE.Vector3()
      offset.setComponent(drag.axis, delta * 0.5 * drag.sign)
      offset.applyQuaternion(drag.startQuaternion)
      object.position.copy(drag.startPosition).add(offset)
    }

    const position: Vec3 = [object.position.x, object.position.y, object.position.z]
    const rotation: Quat = [object.quaternion.x, object.quaternion.y, object.quaternion.z, object.quaternion.w]

    this.store.applyTransform(id, position, rotation, size, false)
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
      if (child instanceof THREE.Mesh || child instanceof THREE.LineSegments) {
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
