# Block Display Maker

A static, browser-based scene editor for Minecraft Java **block displays** and **item displays**.

Design a scene, move/rotate/scale displays with a gizmo, and export `/summon` commands that reproduce
the scene in game.

> **Status: working editor.** The shell, 3D viewport, transform gizmo, outliner, inspector, resizable
> panels, undo/redo, autosave, command export, and the official Mojang asset pipeline are working.
> Custom textures and resource-pack generation are still planned.

## Stack

- **TypeScript** (strict)
- **Vue 3** + Composition API + Pinia
- **Three.js** (WebGL2; WebGPU planned as an optional backend)
- **Vite**
- **fflate** + **idb-keyval** for the browser-side asset pipeline

## Development

Requires **Node.js 22+**.

```powershell
npm install
npm run dev
```

Then open the URL Vite prints (usually `http://localhost:5173`).

```powershell
npm run typecheck   # vue-tsc
npm run build       # typecheck + production build
npm run preview     # preview the production build
```

On Windows, if PowerShell blocks `npm.ps1`, use `npm.cmd` instead.

## Current features

- Block Display and Item Display objects
- Add / select / duplicate / delete / rename / hide / lock
- Move, rotate, scale, and pivot gizmos with 1/16 block and 15° snapping
- One-sided scaling by default, with a **Both sides** switch for centered scaling
- Vertex snapping to half-block grid cells while resizing (when the grid is visible)
- Hold **Shift** while dragging to bypass snapping
- Movable pivot for rotation and scaling (the model stays in place)
- Numeric inspector with YXZ Euler rotation and pivot fields
- Outliner with content previews
- Resizable outliner, right dock, and palette panels (sizes persist)
- Searchable block and item palettes with real thumbnails in the right sidebar
- First-visit EULA prompt, then load assets from a client jar, resource pack `.zip`, or folder
- **Testing** mode and EULA decline for exploring with placeholder colors and no textures
- Optional Mojang client-jar download with SHA-1 verification
- Client jar and pack caching in IndexedDB across reloads
- Real block/item models and textures for **Minecraft 26.4 and 1.21.x**
- Texture-only resource packs become a working texture palette
- Undo/redo, keyboard shortcuts, autosave to `localStorage`
- Export `summon` commands and `.mcfunction`
- 26.4 `{id, properties}` and 1.21.x `{Name, Properties}` block-state serialization

## Keyboard shortcuts

| Key | Action |
|---|---|
| `V` / `R` / `S` / `P` | Move / rotate / scale / pivot tool |
| `Shift` (while dragging) | Bypass snapping |
| `F` | Frame selection |
| `G` | Toggle grid |
| `Ctrl+Z` / `Ctrl+Shift+Z` | Undo / redo |
| `Ctrl+D` | Duplicate |
| `Delete` | Delete selection |
| `Esc` | Deselect |

## Deployment

Pushing to `main` runs `.github/workflows/deploy.yml` and publishes `dist/` to GitHub Pages.
In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**.

## Legal

This project is not an official Minecraft product. It is not approved by or associated with Mojang or
Microsoft. Minecraft is a trademark of Mojang Synergies AB.

The site does not host or redistribute Minecraft assets. After the user accepts the EULA, assets are
loaded from files the user already owns (a client jar, resource pack, or folder) and cached locally in
IndexedDB. Users may instead download the official client jar from Mojang, which is verified with
SHA-1. Nothing is uploaded to a server.

See [`PLAN.md`](./PLAN.md) for the full architecture and roadmap.
