import { reactive, watch } from 'vue'

export interface LayoutSizes {
  /** Width of the left outliner, in pixels. */
  outliner: number
  /** Width of the right dock, in pixels. */
  right: number
  /** Height of the palette section inside the right dock, in pixels. */
  palette: number
}

const STORAGE_KEY = 'bdm.layout.v1'

const DEFAULTS: LayoutSizes = {
  outliner: 232,
  right: 312,
  palette: 300,
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function load(): LayoutSizes {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return { ...DEFAULTS }
    const parsed = JSON.parse(raw) as Partial<LayoutSizes>
    return {
      outliner: clamp(parsed.outliner ?? DEFAULTS.outliner, 168, 440),
      right: clamp(parsed.right ?? DEFAULTS.right, 248, 560),
      palette: clamp(parsed.palette ?? DEFAULTS.palette, 168, 720),
    }
  } catch {
    return { ...DEFAULTS }
  }
}

const sizes = reactive<LayoutSizes>(load())

watch(sizes, () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...sizes }))
  } catch {
    // Layout persistence is optional.
  }
})

export function useLayout(): LayoutSizes {
  return sizes
}

interface ResizeOptions {
  axis: 'x' | 'y'
  min: number
  max: number
  /** Flip the drag direction (used for panels docked to the right edge). */
  invert?: boolean
  get: () => number
  set: (value: number) => void
}

export function beginResize(event: PointerEvent, options: ResizeOptions): void {
  event.preventDefault()

  const start = options.axis === 'x' ? event.clientX : event.clientY
  const initial = options.get()
  const handle = event.currentTarget as HTMLElement | null
  handle?.setPointerCapture?.(event.pointerId)
  document.body.classList.add(options.axis === 'x' ? 'resizing-x' : 'resizing-y')

  const move = (moveEvent: PointerEvent): void => {
    const current = options.axis === 'x' ? moveEvent.clientX : moveEvent.clientY
    const delta = current - start
    const raw = options.invert ? initial - delta : initial + delta
    options.set(Math.round(clamp(raw, options.min, options.max)))
  }

  const finish = (): void => {
    window.removeEventListener('pointermove', move)
    window.removeEventListener('pointerup', finish)
    window.removeEventListener('pointercancel', finish)
    document.body.classList.remove('resizing-x', 'resizing-y')
  }

  window.addEventListener('pointermove', move)
  window.addEventListener('pointerup', finish)
  window.addEventListener('pointercancel', finish)
}
