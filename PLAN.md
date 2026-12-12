# Block Display Maker — Project Plan

> **Session memory file.** Read this first after a restart.
> Last updated: **2026-12-12**
> Status: **M0–M2 implemented** — editor shell, display editing, and the official Mojang asset pipeline
> are working. Custom textures (M4) and final calibration (M5) remain.

---

## 0. Locked decisions

These were explicitly chosen by the user:

| Topic | Decision |
|---|---|
| Minecraft versions | **26.4 + 1.21.x** |
| Display types | **Block Display and Item Display are both first-class**, selectable when creating a new display |
| Custom textures | **Both modes, with a per-display toggle**: block-display carrier states and item-display custom item models |
| Language | **TypeScript 5.x (strict)** |
| UI framework | **Vue 3** (Composition API, `<script setup lang="ts">`, Pinia, Reka UI) |
| 3D renderer | **Three.js** on **WebGL2**, with optional **WebGPU** backend and automatic fallback |
| Native GPU API | **No Vulkan.** Browsers cannot expose Vulkan to JS; WebGPU is the browser path to Vulkan-class hardware. See §4.4 |
| Current phase | **M0–M2 complete** — M4 custom textures and M5 calibration remain |

Recommended defaults:

- New **Block Display** → custom textures use **block carrier states**
- New **Item Display** → custom textures use **item models**
- Block carrier slots are limited (~33 by default); item-model custom textures are effectively unlimited

---

## 1. Product summary

**Block Display Maker** is a fully static, client-side website that runs on GitHub Pages and looks/feels like the Blockbench web editor.

It lets the user:

1. Create a scene of block displays and item displays.
2. Move, rotate, and scale each display in 3D with gizmos and numeric fields.
3. Preview the actual Minecraft block/item models.
4. Load Minecraft assets from a client jar, resource pack `.zip`, or folder they already own after accepting the EULA.
5. Apply any vanilla block texture/state, or a custom texture, to each display.
6. Export Minecraft Java `summon` commands that reproduce the scene with the exact same transforms.
7. Create custom pixel-art textures and download a resource pack that makes them work in-game.

The site **does not host or redistribute Minecraft assets**. Assets are loaded from files the user already owns and cached locally in the browser in IndexedDB. A user may also download the official client jar from Mojang’s public CDN on request, verified with SHA-1.

---

## 2. Verified technical facts

Research performed on **2026-12-11**.

### Current Minecraft Java release

- Latest release: **26.4**
- Release time: **2026-12-08**
- Client jar size: **42,626,456 bytes (~42.6 MB)**
- Client jar URL is obtained from the version manifest, not hardcoded.

### Mojang CORS

Verified with HTTP HEAD requests:

- `https://piston-meta.mojang.com/mc/game/version_manifest_v2.json` → `Access-Control-Allow-Origin: *`
- `https://piston-data.mojang.com/v1/objects/.../client.jar` → `Access-Control-Allow-Origin: *`

Therefore a static browser app on GitHub Pages can fetch the official client jar directly.

`resources.download.minecraft.net` was not relied upon. The client jar contains the block/item models and textures needed, so the asset pipeline can use the jar only.

### Client jar contents (26.4)

| Asset type | Count |
|---|---:|
| Blockstates | 1,313 |
| Block models | 2,953 |
| Block textures | 1,322 |
| Item model definitions (`assets/minecraft/items`) | 1,687 |
| Item models (`assets/minecraft/models/item`) | 1,315 |
| Item textures | 837 |

The jar also contains:

- `version.json`
- `assets/minecraft/lang/en_us.json`
- `.mcmeta` animation metadata files

### `version.json` (26.4)

```json
{
  "id": "26.4",
  "world_version": 5136,
  "pack_version": {
    "resource_major": 104,
    "resource_minor": 0,
    "data_major": 129,
    "data_minor": 0
  }
}
```

Use `pack_version.resource_major` for `pack.mcmeta` when available. Older versions may use a plain number for `pack_version`.

### Block state NBT rename in 26.3+

Official 26.3 changelog:

- `Name` → `id`
- `Properties` → `properties`
- A block’s default state can be referenced by the block ID alone.

So:

- **26.3+** uses `block_state:{id:"minecraft:stone",properties:{...}}`
- **26.2 and earlier** uses `block_state:{Name:"minecraft:stone",Properties:{...}}`

The rename version is approximately data/world version **5006**. Use the selected jar’s `version.json.world_version` when possible, with a version-ID fallback.

### Display entity transform order

Per the Minecraft Wiki and command references, the decomposed transformation is applied to the model as:

```text
right_rotation → scale → left_rotation → translation
```

Equivalently, the matrix is:

```text
M = T * L * S * R
```

- `right_rotation` is applied first (rightmost)
- `scale` second
- `left_rotation` third
- `translation` last

The matrix form of `transformation` also exists, but the plan uses the decomposed form for broad compatibility.

### Block display pivot

The rotation pivot of a block display is the **bottom-north-west corner** of the block model, not the block center.

The displayed block model occupies model-local `[0,1]³` and extends toward +X, +Y, +Z from the entity position.

### Item display pivot

The rotation pivot of an item display is the **center of the item model**.

Item displays are useful for custom textures because they can display a custom item model without hijacking vanilla block states.

### Item display 180° Y nuance

Minecraft 1.20 rotated item-display items 180° around Y to better match armor stands/item frames. This must be calibrated and corrected for custom item models. Bake the correction into generated models or expose an “item display yaw offset” setting.

### Note block custom-model trick is obsolete

In 26.4, `note_block` has only:

```json
{
  "variants": {
    "": {
      "model": "minecraft:block/note_block"
    }
  }
}
```

The old “note block instrument variant” trick no longer works. Custom block-display textures must use other technical blocks with usable blockstate variants.

### Usable custom-texture carrier blocks

These are low-impact/technical blocks:

| Carrier | Usable slots | Notes |
|---|---:|---|
| `minecraft:light` | 16 | Invisible in vanilla; normal block, no special renderer |
| `minecraft:barrier` | 1 | Invisible technical block |
| `minecraft:jigsaw` | 12 | Technical block with orientation states |
| `minecraft:test_block` | 4 | Exists in 26.4; may be missing in older versions |
| `minecraft:test_instance_block` | 1 | If available |
| `minecraft:structure_void` | 1 | If available |
| `minecraft:structure_block` | 4 | Technical block; verify special-renderer behavior |
| Optional `minecraft:repeater` | 64 | Only with explicit warning; affects redstone visuals |

Default practical capacity: **~30–40 custom block-display textures**. Exceeding that should prompt the user to switch some displays to item models.

---

## 3. Scope

### In scope for the first working version

- Static GitHub Pages deployment
- Blockbench-inspired dark editor UI
- Block displays and item displays
- Add/select/duplicate/delete/rename/hide/lock displays
- Move/rotate/scale with gizmos and numeric inspector
- Grid, axes, camera presets, orthographic/perspective
- Vertex snapping to half-block grid cells when the grid is visible
- Placeholder testing mode (including EULA decline) without loading textures
- Undo/redo
- Save/load projects
- EULA gate and asset loading from a client jar, resource pack, or folder
- Optional Mojang version/client-jar download
- Client jar extraction, caching, block and item catalogs
- Actual block/item model preview
- Vanilla block/item texture assignment
- Custom pixel-art texture editor
- Custom textures via block-display carrier states
- Custom textures via item-display item models
- Resource pack generation and download
- Export commands, `.mcfunction`, cleanup command
- Mixed block-display/item-display export
- GitHub Actions deployment
- Unit tests and in-game calibration plan

### Later / optional

- Groups and multi-select
- Per-face custom textures
- Animated textures
- Datapack export (function + pack in one zip)
- Text displays
- PWA/offline shell
- Resource pack upload/overlay UI polish
- Legacy 1.21.0–1.21.1 item-display custom models
- Advanced carrier expansion
- Animation/interpolation timeline
- Sharing/URL project links

### Explicit non-goals

- Backend server or database
- Multiplayer collaboration
- Hosting or redistributing Mojang assets
- Bedrock Edition
- Mod loaders / adding real new blocks

---

## 4. Tech stack

### 4.1 Language — TypeScript (locked)

**TypeScript 5.x**, strict mode, is the implementation language for the entire app.

- Target **ES2022**, ESM modules, bundled by **Vite**.
- `strict: true`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- No `any` in public APIs; external JSON is parsed into typed structures and validated.
- Types are shared between the main thread and the asset Web Worker.
- TypeScript is also used for build scripts, pack generation tests, and CI.
- The only non-TypeScript code is configuration (JSON/YAML) and CSS.

Why TypeScript is non-negotiable here:

- The project model (block/item displays, transforms, custom textures) is complex and versioned.
- SNBT serialization differs between 26.3+ and 1.21.x — a discriminated union catches mistakes at compile time.
- Minecraft blockstate, block model, item model definition, and pack JSON all have nested schemas.
- Transform math (quaternions, matrices) benefits from explicit vector/quaternion types.
- Workers and the main thread must agree on message shapes.

Node.js is used only for development, tests, and CI. The shipped app is 100% browser code.

### 4.2 UI framework — Vue 3

**Vue 3.5+** with the Composition API and `<script setup lang="ts">` single-file components.

- **Pinia** for application/project state.
- **Immer** for snapshot-based undo/redo (or explicit immutable snapshots; decide in M1).
- **VueUse** for small composables where useful.
- **Reka UI** (the Vue port of Radix) for accessible dialogs, dropdowns, tooltips, and popovers.
- **lucide-vue-next** for icons.
- Styling: **SCSS + CSS modules** (or plain scoped SCSS); dark Blockbench-inspired theme.
- **Vitest + @vue/test-utils** for component tests.

Why Vue over React:

- The user prefers Vue, and it fits this app well: reactive inspector panels, outliner lists, and modal state are natural in Vue.
- Smaller runtime and excellent TypeScript support with `vue-tsc`.
- Single-file components keep the editor panels and their styles together.
- **Do not mix Vue and React.** The earlier React/Zustand notes in this plan are superseded by this section.

Trade-off accepted: fewer ready-made “3D editor” examples exist for Vue than for React, but Three.js is framework-agnostic, so the viewport code is unaffected.

### 4.3 3D rendering — Three.js on WebGL2, optional WebGPU

**Three.js** (current release, pinned) is the renderer and scene graph.

- Primary backend: **WebGL2** via `WebGLRenderer` — works in every target browser on GitHub Pages.
- Optional backend: **`WebGPURenderer`** behind a feature flag, with automatic fallback to WebGL2. Three.js’s WebGPU path uses TSL node materials.
- Required Three.js pieces:
  - `TransformControls` (move/rotate/scale gizmos)
  - `OrbitControls` (orbit/pan/zoom)
  - `Raycaster` (picking)
  - `BufferGeometry`, `DataTexture`/`CanvasTexture`, nearest-neighbour filtering
  - custom grid, axes, and selection outline
- Custom shaders only where the built-in materials are insufficient (e.g. Minecraft-style face shading).

### 4.4 About Vulkan

**Vulkan is not usable directly in this project, and that is a deliberate architectural decision.**

- Vulkan is a native GPU API. Browsers do not expose Vulkan bindings to JavaScript, and a static GitHub Pages site cannot ship native binaries.
- The browser-side equivalents are **WebGL2** and **WebGPU**.
- On Windows and Linux, the browser’s WebGPU implementation is typically layered over **Vulkan** (or D3D12); on macOS it is layered over Metal. So “Vulkan-class” GPU access is obtained through **WebGPU**, not through a Vulkan binding.
- Using Three.js means the app gets GPU acceleration now via WebGL2, and can opt into WebGPU later without rewriting the editor.
- A native Vulkan renderer would require Electron/Tauri or a desktop build, which violates the “static GitHub Pages” requirement.

If the project ever adds a desktop build, the path would be Tauri + `wgpu` (Rust), not raw Vulkan — but that is explicitly out of scope.

### 4.5 Supporting libraries

| Purpose | Choice |
|---|---|
| Zip/jar read + pack write | **fflate** |
| Worker RPC | **Comlink** (or a small typed wrapper) |
| IndexedDB cache | **idb-keyval** or **Dexie** |
| Runtime validation | **Zod** (project files, pack JSON, worker messages) |
| State | **Pinia** |
| Immutable snapshots | **Immer** |
| UI primitives | **Reka UI** |
| Icons | **lucide-vue-next** |
| Unit tests | **Vitest** |
| Component tests | **@vue/test-utils** |
| E2E tests | **Playwright** |
| Lint/format | **ESLint + Prettier** |
| Type checking | **vue-tsc** |
| Deployment | **GitHub Actions → Pages** |

### 4.6 Explicitly rejected technologies

| Technology | Why rejected |
|---|---|
| Raw Vulkan | Not accessible from a browser; static Pages site cannot ship native code |
| Electron / Tauri (for MVP) | Defeats the “runs on GitHub Pages with no install” requirement |
| Raw WebGPU / `wgpu` (for MVP) | Too low-level for the time budget; Three.js already abstracts the GPU |
| React | Avoids mixing frameworks; Vue 3 is the chosen UI layer |
| WebAssembly/emscripten | Not needed for the MVP; possible later for faster PNG/zip work |
| Backend/database | Static hosting constraint |

### 4.7 Local development note (this machine)

PowerShell may block `npm.ps1` because of execution policy. Use `npm.cmd` or fix the execution policy before running npm scripts. The project pins Node via `.nvmrc`/`engines` and uses `npm` with a committed lockfile.

---

## 5. Architecture

```text
src/
  app/                  app shell, modals, welcome flow
  editor/               Three.js scene, meshes, gizmos, selection
  minecraft/            versions, asset worker, model parser, SNBT, export, pack
  textures/             pixel editor, texture store
  state/                project store, undo/redo, persistence
  ui/                   toolbar, outliner, inspector, palettes
  workers/              asset.worker.ts
  styles/
public/.nojekyll
.github/workflows/deploy.yml
```

### Data flow

```text
Vue UI ──► Pinia project store ──► Three.js SceneManager
    │                  │
    │                  └──► Export: world matrices → SNBT → commands/.mcfunction
    │
    └──► Asset Worker
           ├─ fetch version manifest + client jar
           ├─ unzip only needed assets
           ├─ parse blockstates/models/item definitions
           ├─ cache filtered assets in IndexedDB
           └─ serve meshes/textures on demand
```

### Worker responsibilities

- Download the client jar with progress.
- Verify SHA-1 (optional but preferred).
- Unzip only required entries.
- Parse blockstates, block models, item model definitions, and item models.
- Build compact catalogs.
- Cache filtered assets in IndexedDB keyed by Minecraft version.
- Serve model meshes and texture bytes on demand.
- Keep heavy JSON parsing off the main thread.

### Suggested worker API

```ts
loadVersion(versionId): Promise<Catalog>
getBlockCatalog(): Promise<BlockEntry[]>
getItemCatalog(): Promise<ItemEntry[]>
getBlockMesh(blockId, properties): Promise<MeshData>
getItemMesh(itemId, components?, context?): Promise<MeshData>
getTexture(path): Promise<Uint8Array>
clearCache(): Promise<void>
```

---

## 6. Data model

```ts
type Vec3 = [number, number, number];
type Quat = [number, number, number, number]; // x, y, z, w

type DisplayKind = "block_display" | "item_display";

interface BaseDisplay {
  id: string;
  name: string;
  kind: DisplayKind;
  position: Vec3;      // world space, blocks
  rotation: Quat;      // normalized quaternion
  size: Vec3;          // cell/model scale in blocks, positive
  visible: boolean;
  locked: boolean;
  customTextureId?: string;
  customTextureMode?: "carrier" | "item_model";
}

interface BlockDisplay extends BaseDisplay {
  kind: "block_display";
  block: {
    id: string;                       // e.g. "minecraft:stone"
    properties: Record<string, string>;
  };
}

interface ItemDisplay extends BaseDisplay {
  kind: "item_display";
  item: {
    id: string;                       // e.g. "minecraft:paper"
    components?: Record<string, unknown>;
  };
  itemDisplayContext: "none" | "fixed" | "ground" | "head" | "gui" | "thirdperson_righthand" | "thirdperson_lefthand" | "firstperson_righthand" | "firstperson_lefthand";
}

interface CustomTexture {
  id: string;
  name: string;
  width: number;
  height: number;
  dataUrl: string;                    // embedded PNG for project portability
  carrier?: string;                   // e.g. "minecraft:light:level=0"
  itemModelId?: string;               // e.g. "bdm:tex_1"
}

interface Project {
  format: "bdm";
  version: 1;
  name: string;
  minecraft: {
    version: string;                  // "26.4", "1.21.4", ...
    worldVersion?: number;
    blockStateFormat: "id-properties" | "name-properties";
    packFormat: number;
  };
  origin: Vec3;
  displays: (BlockDisplay | ItemDisplay)[];
  customTextures: CustomTexture[];
  settings: {
    snapMove: number;                 // 1/16 default
    snapRotate: number;               // 15° default
    snapScale: number;                // 1/16 default
    grid: boolean;
    showAxes: boolean;
  };
}
```

### Rotation conventions

- Store quaternions internally.
- Display Euler angles in the inspector using **YXZ** order.
- Export quaternions directly, normalized.
- If `w < 0`, negate all components for readable output (optional).

### Display semantics

- **Block display position** = center of the 1×1×1 model cell.
- **Item display position** = center of the item model (the game’s pivot).
- The editor preview must render the actual block/item model, not a generic cube.
- For non-full-cube blocks (slabs, stairs), the model is offset inside the cell exactly as in game.

---

## 7. Editor features

### Viewport

- Dark Blockbench-inspired layout.
- 16 × 16 block grid with 1/16 subdivisions.
- Colored X/Y/Z axes and N/S/E/W labels.
- Orbit, pan, zoom.
- Orthographic/perspective toggle.
- Front/back/left/right/top/bottom view presets.
- Focus selection.
- Selection outline and hover highlight.
- Minecraft-style nearest-neighbor textures.
- Actual block/item model rendering.
- Optional Minecraft-like face shading.

### Display operations

- Add Block Display
- Add Item Display
- Select, duplicate, delete, rename
- Hide, lock
- Move/rotate/scale gizmo
- Numeric inspector fields
- Snap:
  - move 1/16 block
  - rotate 15°
  - scale 1/16
  - Shift bypasses snap
- Minimum size clamp; no negative scale
- Center selection on origin
- Reset rotation/size

### Camera and controls

- Left-drag orbit, middle/right-drag pan, wheel zoom
- Transform gizmo takes priority on hover
- Keyboard shortcuts:
  - tool switching (move/rotate/scale)
  - delete, duplicate, focus
  - undo/redo
  - view presets

### History and persistence

- Snapshot/command-stack undo/redo
- Commit gizmo drags on mouse-up only
- Commit numeric edits on blur/Enter
- Autosave project to IndexedDB/localStorage
- Save/open `.bdm.json`
- Custom textures embedded as base64 PNGs
- Recent projects list

### Outliner

- Display list with type icons
- Content icon (block/item texture thumbnail)
- Visibility/lock toggles
- Inline rename
- Delete/duplicate
- Groups later

### Inspector

Type-aware fields:

**Block Display**
- Block picker
- Block state properties dropdown (later/advanced)
- Custom texture + mode
- Position/rotation/size

**Item Display**
- Item picker (vanilla item, block item, custom item model)
- `item_display` context dropdown
- Custom texture + mode
- Position/rotation/size

---

## 8. Display types

### Add Display flow

```text
+ Add Display
  ├─ Block Display
  │    └─ choose block from block palette
  └─ Item Display
       ├─ choose vanilla item
       ├─ choose block item
       └─ choose/create custom item model
```

### Block display

- Content: block state.
- Pivot: bottom-north-west corner of block model.
- Preview: actual block model centered in the cell.
- Export: `minecraft:block_display` with `block_state`.
- Custom textures: carrier blockstate overrides (limited) or item model conversion.

### Item display

- Content: item stack / custom item model.
- Pivot: center of item model.
- Preview: item model with the selected `item_display` context.
- Export: `minecraft:item_display` with `item` and `item_display`.
- Custom textures: custom item models (unlimited).
- Vanilla items work without a resource pack.
- Custom item models require the generated resource pack.

### Mixed scene

- A project can contain both types.
- Export emits both entity types.
- Cleanup kills both:

```mcfunction
/kill @e[type=minecraft:block_display,tag=bdm]
/kill @e[type=minecraft:item_display,tag=bdm]
```

---

## 9. Export math and SNBT

### Block display

Given:

- world center `C`
- pivot `P` (defaults to `C`; moved with the pivot tool)
- rotation quaternion `R`
- size `S = (sx, sy, sz)`

The block model local cell is `[0,1]³` with its pivot at the entity position. The entity sits at the pivot, and translation keeps the model center on `C`:

```text
entity position = P
translation = (C - P) - R * (S ⊙ (0.5, 0.5, 0.5))
left_rotation = R
scale = S
right_rotation = identity
```

Matrix:

```text
T * L * S * R
```

### Item display

Given a custom item model centered at the model origin:

```text
entity position = P
translation = C - P
left_rotation = R
scale = S
right_rotation = identity
```

If calibration confirms a 180° Y item-display rotation, apply it as an extra yaw offset to `R` or bake it into the custom item model.

For vanilla item models with display transforms, apply the selected `item_display` context in both preview and export.

### General rules

- Output floats with `f` suffix: `0f`, `1f`, `-0.5f`.
- Normalize quaternions.
- Use 6 decimal places for positions and transforms.
- Use double quotes for strings.
- Avoid NaN/Infinity.
- Clamp/disallow zero or negative scale.
- Group non-uniform scale can introduce shear; either disallow non-uniform group scale or implement SVD decomposition.

### Example — block display, 26.4

A 1×1×1 stone cube centered at `(0, 0.5, 0)`:

```mcfunction
/summon minecraft:block_display 0 0.5 0 {block_state:{id:"minecraft:stone"},transformation:{translation:[-0.5f,-0.5f,-0.5f],left_rotation:[0f,0f,0f,1f],scale:[1f,1f,1f],right_rotation:[0f,0f,0f,1f]},Tags:["bdm"],view_range:2f}
```

### Example — block display, 1.21.4

```mcfunction
/summon minecraft:block_display 0 0.5 0 {block_state:{Name:"minecraft:stone"},transformation:{translation:[-0.5f,-0.5f,-0.5f],left_rotation:[0f,0f,0f,1f],scale:[1f,1f,1f],right_rotation:[0f,0f,0f,1f]},Tags:["bdm"],view_range:2f}
```

### Example — custom block display carrier, 26.4

```mcfunction
/summon minecraft:block_display 0 0.5 0 {block_state:{id:"minecraft:light",properties:{level:"0"}},transformation:{translation:[-0.5f,-0.5f,-0.5f],left_rotation:[0f,0f,0f,1f],scale:[1f,1f,1f],right_rotation:[0f,0f,0f,1f]},Tags:["bdm"],view_range:2f}
```

### Example — item display, 26.4 / 1.21.4+

```mcfunction
/summon minecraft:item_display 0 0.5 0 {item:{id:"minecraft:paper",count:1,components:{"minecraft:item_model":"bdm:tex_1"}},item_display:"none",transformation:{translation:[0f,0f,0f],left_rotation:[0f,0f,0f,1f],scale:[1f,1f,1f],right_rotation:[0f,0f,0f,1f]},Tags:["bdm"],view_range:2f}
```

### Export options

- Absolute coordinates or relative `~ ~ ~`
- Origin offset
- Optional global yaw
- One command per display
- Copy all
- Download `.mcfunction`
- Optional datapack zip
- Cleanup command
- Warnings for unsupported blocks, special renderers, zero scale, carrier exhaustion

---

## 10. Minecraft asset pipeline

### User flow

1. Welcome screen.
2. EULA / texture setup modal.
3. User accepts EULA or chooses:
   - Upload `client.jar`
   - Use custom textures only
   - Continue without textures
4. Choose Minecraft version (26.4 default, 1.21.x options).
5. Download and extract client jar with progress:
   - download %
   - extraction %
   - parsing %
6. Cache filtered assets in IndexedDB.
7. Show “Textures ready” with version, block count, item count.

No Mojang request happens before explicit user action.

### Files extracted from the client jar

- `version.json`
- `assets/minecraft/blockstates/**/*.json`
- `assets/minecraft/models/block/**/*.json`
- `assets/minecraft/textures/block/**/*.png`
- `assets/minecraft/textures/block/**/*.mcmeta`
- `assets/minecraft/items/**/*.json` (1.21.4+/26.4)
- `assets/minecraft/models/item/**/*.json`
- `assets/minecraft/textures/item/**/*.png`
- `assets/minecraft/lang/en_us.json`

### Caching

- Store a filtered asset archive or per-category blobs in IndexedDB.
- Key by Minecraft version and pack hash.
- Allow “Clear cached assets.”
- Warn about storage quota.
- Do not store the raw 42 MB jar longer than necessary if avoidable.

### Block model parsing

Support:

- Parent chains
- Texture variable resolution (`#all`, `#side`, etc.)
- `variants` and `multipart`
- Blockstate `x`/`y` rotations
- `uvlock` when practical
- Elements with `from`, `to`, `faces`, `rotation`, `cullface`
- Texture UVs with V flip
- Nearest-neighbor filtering
- First frame of animated textures (initial version)
- Alpha/cutout/translucent heuristic
- Special-renderer blocks flagged or excluded

Fallback: render a full cube using the block’s particle/main texture.

### Item model parsing

- 26.4 / 1.21.4+: resolve `assets/minecraft/items/<id>.json` definitions
- 1.21.2–1.21.3: resolve `assets/minecraft/models/item/<id>.json`
- 1.21.0–1.21.1: item models with `overrides` / legacy `custom_model_data`
- Support simple `minecraft:model`, `composite`, `select`, and `range_dispatch` defaults
- Flag dynamic/special items (bow, clock, etc.) that cannot be previewed exactly
- Apply `display` transforms for the selected `item_display` context

### Palettes

**Block palette**

- Search by ID and English name
- Lazy isometric thumbnails from actual models
- Favorites/recent
- Blockstate property dropdown later
- Special-renderer warning/exclusion

**Item palette**

- Vanilla items
- Block items
- Custom item models
- Lazy thumbnails
- Search by ID/name

### Fallbacks

- Upload `client.jar`
- Upload resource pack zip
- Custom textures only
- Clear cache
- Optional advanced CORS proxy setting (not recommended/default)

---

## 11. Custom textures

### Per-display toggle

```text
Custom texture mode:
  [ ] Block carrier state
  [ ] Item model
```

Defaults:

- Block Display → block carrier
- Item Display → item model

If carrier slots are exhausted, prompt to convert some displays to item models.

### Mode A — block-display carriers

- Allocate a unique carrier block state per custom texture.
- Generate blockstate overrides for each used carrier.
- Preserve all other vanilla variants.
- Generate a custom block model and include the user texture.
- Export a `block_display` using the carrier state.
- Capacity: ~30–40 by default.
- Warn about overridden technical block states.

Carrier allocation example:

```text
minecraft:light, level=0   → bdm:block/tex_1
minecraft:light, level=1   → bdm:block/tex_2
...
minecraft:barrier          → bdm:block/tex_17
minecraft:jigsaw, ...      → ...
```

Generated carrier blockstate (preserve other variants):

```json
{
  "variants": {
    "level=0": { "model": "bdm:block/tex_1" },
    "level=1": { "model": "minecraft:block/light_01" },
    "...": { "model": "minecraft:block/light_XX" }
  }
}
```

Custom block model:

```json
{
  "parent": "minecraft:block/cube_all",
  "textures": {
    "all": "bdm:block/tex_1"
  }
}
```

“Vanilla texture as full cube” model (no Mojang PNG copied):

```json
{
  "parent": "minecraft:block/cube_all",
  "textures": {
    "all": "minecraft:block/stone"
  }
}
```

### Mode B — item-display item models

This is the clean, unlimited custom-texture path.

For **26.4 / 1.21.4+**:

```text
assets/bdm/items/tex_1.json
assets/bdm/models/item/tex_1.json
assets/bdm/textures/block/tex_1.png
```

`assets/bdm/items/tex_1.json`:

```json
{
  "model": {
    "type": "minecraft:model",
    "model": "bdm:item/tex_1"
  }
}
```

`assets/bdm/models/item/tex_1.json` is a full-cube model using the custom texture.

Command uses:

```mcfunction
item:{id:"minecraft:paper",count:1,components:{"minecraft:item_model":"bdm:tex_1"}}
```

Normal paper is unaffected because the component overrides the model only for that item stack.

For **1.21.2–1.21.3**:

- `item_model` points directly to `assets/bdm/models/item/tex_1.json`
- Same command component syntax
- Different pack path

For **1.21.0–1.21.1**:

- Legacy `custom_model_data` integer
- Requires overriding a vanilla item model with `overrides`
- Conflict-prone
- Recommendation: use block carriers for these versions, or defer

### Custom texture editor

- 16/32/64/128 px canvas
- Transparent background
- Pencil, eraser, fill, eyedropper
- Color picker + alpha
- Zoom and grid
- Undo/redo per texture
- Import/export PNG
- Assign to selected display
- All faces use the same texture initially
- Per-face textures later

### Resource pack generation

Pack structure:

```text
pack.mcmeta
pack.png
README.txt
assets/minecraft/blockstates/light.json          # if carriers used
assets/minecraft/blockstates/barrier.json        # if carriers used
assets/minecraft/blockstates/jigsaw.json         # if carriers used
assets/bdm/items/tex_1.json                      # 1.21.4+/26.4
assets/bdm/models/item/tex_1.json
assets/bdm/models/block/tex_1.json               # carriers
assets/bdm/textures/block/tex_1.png
```

`pack.mcmeta`:

```json
{
  "pack": {
    "pack_format": 104,
    "description": "Block Display Maker custom textures"
  }
}
```

Pack format is extracted from the selected version’s `version.json` when possible. Reference table:

| Version | Resource pack format |
|---|---:|
| 1.21–1.21.1 | 48 |
| 1.21.2–1.21.3 | 57 |
| 1.21.4 | 61 |
| 1.21.5 | 71 |
| 1.21.6 | 80 |
| 1.21.7–1.21.8 | 81 |
| 26.4 | 104 |

README should include:

- Install location: `.minecraft/resourcepacks`
- Enable pack and place it at the top
- Run the `.mcfunction` or paste commands
- Carrier block conflict warning
- “Do not redistribute Mojang assets”

### Loading existing resource packs

- Drag/drop or select a resource pack zip
- Overlay its blockstates/models/textures in the catalog
- Preview its overrides
- Export commands use the vanilla block state; user must enable the pack
- Optional “include loaded pack assets” with a redistribution warning

---

## 12. Version compatibility

| Version range | Block state NBT | Item display custom model |
|---|---|---|
| **26.3+ (incl. 26.4)** | `{id, properties}` | `assets/<ns>/items/*.json` + `item_model` component |
| **1.21.4–1.21.8** | `{Name, Properties}` | `assets/<ns>/items/*.json` + `item_model` component |
| **1.21.2–1.21.3** | `{Name, Properties}` | `item_model` → `assets/<ns>/models/item/*.json` |
| **1.21.0–1.21.1** | `{Name, Properties}` | Legacy `custom_model_data`; recommend block carriers or defer |

Other compatibility notes:

- Minimum supported version for display entities: **1.19.4**
- Project stores the selected Minecraft version and schema.
- Changing versions may require reallocating carriers and regenerating the pack.
- Extract `version.json` from the jar to determine pack format and world version.
- Use `world_version >= 5006` (heuristic) for the 26.3 block-state rename, with version-ID fallback.
- Display transformation format is stable since 1.19.4.
- Item display item stack uses `{id, count, components}` since 1.20.5.

---

## 13. EULA and legal

### Position

- The site does **not** host, bundle, or redistribute Minecraft assets.
- The site **does not** include Mojang logos or official branding.
- After explicit EULA acceptance, the user’s browser downloads the official client jar from Mojang’s public CDN.
- Assets are processed locally and cached in the browser only.
- No asset upload to any server.
- Generated resource packs contain original JSON and user-created textures.
- For vanilla textures used as full cubes, generated models **reference** the vanilla texture path instead of copying the PNG.
- The user can choose “custom textures only” without any Mojang download.

### EULA flow

- Welcome/notice screen.
- EULA modal with link to the official Minecraft EULA.
- Checkbox and explicit accept button.
- Store acceptance with timestamp/version.
- Allow revoke and cache clear in settings.
- No Mojang network request before acceptance.

### Disclaimers

- “Not an official Minecraft product.”
- “Not approved by or associated with Mojang or Microsoft.”
- “Minecraft is a trademark of Mojang Synergies AB.”
- “This is not legal advice; review the Minecraft EULA.”
- Warn users not to redistribute generated packs containing Mojang assets.

### Repository hygiene

- `.gitignore` for jars, zips, resource packs, and extracted assets.
- CI check that no Mojang asset files are committed.
- `NOTICE`/`LICENSE` with code license and trademark attribution.
- No Mojang textures in screenshots committed to the repo unless properly handled.

---

## 14. UI plan

### Main layout

```text
┌─────────────────────────────────────────────────────────────┐
│ Logo | Project | Undo/Redo | Move Rotate Scale | Save Export │
├───────────────┬───────────────────────────────┬─────────────┤
│ Outliner      │                               │ Inspector   │
│  Block 1      │         3D Viewport           │ Position    │
│  Item 1       │         grid + gizmo          │ Rotation    │
│  + Add        │                               │ Size        │
│               │                               │ Content     │
├───────────────┴───────────────────────────────┴─────────────┤
│ Block/Item Palette / Custom Textures / Status                │
└─────────────────────────────────────────────────────────────┘
```

### Key UI elements

- Top toolbar
- Add Display menu
- Outliner with type icons
- Inspector with type-aware fields
- Bottom block/item palette
- Custom textures panel
- Viewport overlay with tool buttons, snap indicator, info
- Status bar with cursor coordinates, selected display, MC version, cache status

### Modals

- Welcome / EULA
- Texture setup / download progress
- Block picker
- Item picker
- Custom texture editor
- Export commands
- Resource pack download
- Settings
- Help / shortcuts

### Theme

- Dark Blockbench-inspired colors
- Custom branding, not Blockbench branding
- Compact panels, numeric inputs, colored axis handles
- Clear focus states and tooltips

---

## 15. GitHub Pages deployment

### Static constraints

- No backend
- No server secrets
- All processing client-side
- Mojang requests direct from browser (CORS verified)
- Fallback upload if CORS/network fails

### Vite

- `base: "./"` for repo-subpath portability
- Static single-page app with no client router, or hash routing only
- `public/.nojekyll`

### GitHub Actions

```text
name: Deploy
on:
  push:
    branches: [main]
permissions:
  contents: read
  pages: write
  id-token: write
jobs:
  build:
    - checkout
    - setup-node
    - npm ci
    - npm run typecheck
    - npm test
    - npm run build
    - upload-pages-artifact
  deploy:
    - deploy-pages
```

### Repo setup warning

The current project folder is inside a git repo rooted at `C:\Users\Will_`. Create a **new standalone git repository** inside:

```text
C:\Users\Will_\OneDrive\Documents\Coding\blockdisplaymaker
```

Do not commit the home directory.

### Hosting

- App bundle should stay small (<2 MB target before lazy chunks).
- Client jar is fetched from Mojang, not Pages.
- IndexedDB caches extracted assets.
- Optional PWA for offline shell later.

---

## 16. Testing and calibration

### Unit tests

- SNBT serialization:
  - 26.4 `id`/`properties`
  - 1.21.x `Name`/`Properties`
  - float suffix
  - quaternion normalization
  - string quoting
- Transform math:
  - identity
  - yaw/pitch/roll
  - non-uniform scale
  - nested transforms
  - negative determinant handling / SVD if groups added
- Blockstate/model parser:
  - cube_all
  - elements
  - multipart
  - parent chains
  - blockstate rotations
  - UVs
- Item model parser:
  - item model definition
  - direct model
  - legacy overrides
- Resource pack zip:
  - paths
  - pack.mcmeta
  - carrier blockstates preserve other variants
- Project serialization/migration

### E2E tests

- EULA gate: no Mojang fetch before accept
- Add block display
- Add item display
- Move/rotate/scale
- Export commands
- Create custom texture
- Download pack
- Verify zip contains expected files

### In-game calibration scene

Generate:

- 1×1×1 stone block display at `(0, 0.5, 0)` — should align exactly with a real block at `(0,0,0)`
- Rotated block display with asymmetric texture — checks orientation
- Non-uniformly scaled + rotated block display
- Custom-textured block display (carrier)
- Custom-textured item display (item model)
- Vanilla item display

Check:

- Position alignment
- Rotation direction
- Non-uniform scale
- Block display pivot/centering
- Item display pivot/centering
- Item display 180° Y correction
- Resource pack paths
- Carrier blockstate overrides
- 26.4 vs 1.21.4 NBT schemas

### Cross-version tests

- 26.4
- 1.21.8
- 1.21.4
- 1.21.2/1.21.3 for item model path
- 1.21.0/1.21.1 fallback behavior

### Performance

- 100–200 displays at 60 fps desktop target
- Lazy texture loading
- Lazy thumbnails
- Worker extraction/parsing
- Cache reuse
- Mobile: viewable, editing may be limited

---

## 17. Milestones

### M0 — Static shell

- New standalone repo
- Vite + Vue 3 + TypeScript
- Dark UI shell
- Three.js viewport, grid, axes, orbit camera
- GitHub Pages workflow
- `.nojekyll`

### M1 — Core editor + display types

- Add Display menu: Block Display / Item Display
- Block and item display objects
- Selection, outliner, inspector
- Gizmos: move/rotate/scale/pivot
- Numeric inputs
- Movable pivot that keeps the model in place
- Snap and keyboard shortcuts
- Undo/redo
- Save/load/autosave
- Item display preview

### M2 — Asset pipeline

- EULA gate
- Version manifest + version picker
- Client jar download, SHA-1 verification, IndexedDB cache
- Lazy ZIP central-directory reader on the main thread
- Block catalog (blockstates + `en_us.json`)
- Item catalog (`items/*.json` on 1.21.4+; lang + item models on 1.21.x)
- Block model parser (parents, variants, rotations, UVs)
- Item model parser (definitions and legacy models)
- Palettes and thumbnails from real textures
- Upload jar fallback
- Real models and textures in the viewport

### M3 — Export

- Block display transform math
- Item display transform math
- 26.4 and 1.21.x SNBT serializers
- Commands, `.mcfunction`, cleanup
- Mixed block/item export
- Origin/relative coordinates
- Calibration export
- In-game validation

### M4a — Custom textures via block carriers

- Pixel editor
- Carrier allocation
- Carrier blockstate generation
- Custom block models/textures
- Pack download
- README/install instructions

### M4b — Custom textures via item models

- Item model definitions
- `item_model` component
- Unlimited custom textures
- Per-display toggle
- 1.21.2–1.21.3 pack layout
- 1.21.0–1.21.1 fallback decision

### M5 — Polish and extensions

- Item display context/orientation calibration
- Resource pack upload/overlay UI
- Groups/multi-select
- Per-face textures
- Animated textures
- Datapack export
- PWA/offline
- Accessibility, docs, help
- Full test suite

### MVP definition

M0–M4b, with:
- Working editor
- Block + item displays
- Vanilla and custom textures
- Commands and pack download
- GitHub Pages deployment
- In-game calibration passing

---

## 18. Risks and mitigations

| Risk | Mitigation |
|---|---|
| Custom textures cannot be native to block displays | Block carrier states + generated pack; item display mode for unlimited textures |
| Mojang CORS changes | Upload client.jar/resource pack fallback; no backend dependency |
| 42 MB jar is slow/blocked | Worker download, progress, cache, upload fallback |
| Transform mismatch | Verified pivot/order; centering formula; in-game calibration scene |
| 26.3 NBT rename | Version-aware serializer; `world_version` detection |
| Carrier block conflicts | Use technical/invisible blocks; warn; preserve other variants; item display alternative |
| Special block renderers look wrong | Flag/exclude chests, signs, bells, shulkers, heads |
| Item display pivot/orientation differs | Calibration scene; 180° Y correction; context selection |
| Animated/transparent textures | Static first frame + alpha heuristic initially; improve later |
| Performance with many displays | Lazy loading, workers, caching, target 100–200 displays |
| Legal/reputation | No assets in repo, EULA gate, disclaimers, no official branding |
| Version-specific item model paths | Version matrix + separate pack writers |
| GitHub Pages subpath issues | Relative Vite base, `.nojekyll`, Actions |
| Home-directory git repo | Create a standalone repo in the project folder |

---

## 19. Open decisions

1. **Item display default context**
   - Recommendation: `none` for custom models/block items; dropdown for vanilla items.

2. **1.21.0–1.21.1 item display custom textures**
   - Recommendation: block carriers only, or defer legacy `custom_model_data` support.

3. **Default custom texture mode**
   - Block Display → carrier
   - Item Display → item model

4. **Block items in item displays**
   - Recommendation: yes; gives a second way to show block content with item rendering.

5. **Site name/branding**
   - “Block Display Maker” is the working name.
   - Must not use Blockbench or Mojang logos/names in a confusing way.

6. **Repository**
   - Confirm a new standalone repo at `C:\Users\Will_\OneDrive\Documents\Coding\blockdisplaymaker`.

---

## 20. Definition of done (MVP)

A user can:

- Accept the EULA and load official 26.4 or 1.21.x assets.
- Add block displays and item displays.
- Use the actual block/item models in the editor.
- Move/rotate/scale with gizmos and numeric fields.
- Use any vanilla block/item texture.
- Create custom pixel-art textures.
- Assign custom textures via block carriers or item models.
- Download a resource pack and install it.
- Export summon commands and a `.mcfunction`.
- Paste/run the commands in Minecraft and see the exact same scene orientation, position, and scale.
- Use the site from GitHub Pages with no backend.

And:

- No Mojang assets in the repo.
- Unit/E2E tests pass.
- In-game calibration passes.
- Clear disclaimers and EULA gate.

---

## 21. Next steps (when implementation is requested)

1. Create the standalone repo and scaffold Vite + Vue 3 + TypeScript.
2. Add Three.js viewport, grid, axes, orbit camera, GitHub Pages workflow.
3. Implement the display data model and Add Display menu (block/item).
4. Implement selection, gizmos, inspector, undo/redo, save/load.
5. Implement the asset worker, EULA gate, and version/jar download.
6. Implement block/item model parsing and palettes.
7. Implement export math and SNBT for 26.4 + 1.21.x.
8. Implement the pixel editor and both custom texture modes.
9. Implement resource pack generation.
10. Add calibration export and test in-game.
11. Add tests, polish, and deploy.

---

## 22. Session handoff

If the session restarts:

1. Read this `PLAN.md`.
2. Confirm the locked decisions in section 0.
3. Use the stack in section 4: **TypeScript + Vue 3 + Vite + Three.js (WebGL2, optional WebGPU)**. No Vulkan; no React.
4. Check the current milestone in section 17.
5. Do not implement anything if the user still wants planning only.
6. If implementation is requested, start at section 21.

**Current status: planning only. No source files created yet.**
