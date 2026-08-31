# Helix Station — COS3712 Assessment 2 (Part 1)

An interactive, real-time 3D space station orbiting a banded gas-giant planet,
built with **HTML, CSS, JavaScript and Three.js** (WebGL). This submission
covers **Assessment 2 / Part 1**: space-station construction, object animation,
and full camera navigation with perspective projection.

---

## How to run

Modern Three.js ships as ES modules, and browsers block ES-module loading from
`file://` (CORS), so the page must be served over `http://`. Three.js is
**vendored locally** (in `vendor/`), so **no internet connection is required** —
you only need a tiny local web server.

From this project folder, run **one** of the following, then open the printed
URL (usually <http://localhost:8000>):

```bash
# Option A — Python 3 (pre-installed on macOS / most Linux)
python3 -m http.server 8000

# Option B — Node.js
npx serve .

# Option C — PHP
php -S localhost:8000
```

Then visit **<http://localhost:8000/>** in a recent Chrome, Edge, Firefox or
Safari. (Opening `index.html` by double-clicking will **not** work — use a
server as above.)

> "Proof of compilation" for a WebGL/Three.js project is the app running in the
> browser with no console errors — open the browser dev-tools console to confirm.

---

## Controls

### Camera views
| Key | View |
|-----|------|
| `1` | **External orbit** — drag to rotate around the station, scroll to zoom |
| `2` | **Free-fly** — fly anywhere around the scene |
| `3` | **First-person docking** — ride a docking bay; press `3` again to tour the next bay |

You can also click the **1 · Orbit / 2 · Free-fly / 3 · Docking POV** buttons.

### Free-fly movement (view 2)
| Key | Action |
|-----|--------|
| `W` / `S` | Forward / backward |
| `A` / `D` | Strafe left / right |
| `Q` / `E` | Down / up |
| `Shift` (hold) | Boost speed |
| Mouse drag | Look around |

### General
| Input | Action |
|-------|--------|
| Scroll wheel, `+` / `−` | Zoom in / out |
| `Space` | Pause / resume **all** spacecraft |
| `H` or **? Controls** | Toggle the on-screen controls panel |
| Drag (in Docking view) | Look around the bay |

The HUD (top-right) shows the current **view** and whether the **fleet** is
running or paused. Camera transitions between views are smoothly interpolated.

---

## What it demonstrates (Part 1 requirements)

**Station structure** (`js/station.js`)
- Central **core** from stacked cylinders + sphere hub nodes.
- **8 docking modules** (≥6 required) placed around the core by rotation +
  translation, with per-module scale variation.
- **6 solar-panel arrays** (≥4 required) on gimbals; each panel wing rotates
  independently on its arm axis to "track" the sun.
- **2 communication towers** with blinking beacons.
- Twin **counter-rotating habitat rings**.
- The whole station **rotates slowly in space**.
- Explicitly exercises **scaling, rotation and translation**, including nested /
  hierarchical transforms (station → gimbal → panel pivot → wing).

**Spacecraft & animation** (`js/spacecraft.js`)
- **5 spacecraft** (≥4 required), each on a distinct tilted elliptical orbit.
- Smooth, continuous motion via delta-time translation; ships rotate to face
  their direction of travel (with a slight bank).
- **Pause/resume all ships simultaneously** with `Space` or the Pause button.

**Camera & controls** (`js/cameraController.js`)
- Free 6-axis camera movement (forward/back, left/right, up/down).
- Zoom in/out (scroll and `+`/`−`).
- Toggle between **external orbit view** and **first-person docking view**
  (plus a free-fly mode).
- Smooth camera movement: damped orbiting and interpolated view transitions.

**Projection** (`js/main.js`)
- **Perspective projection** (`THREE.PerspectiveCamera`) to simulate depth.

---

## Project structure

```
index.html                  Import map, HUD markup, canvas host
css/style.css               HUD / overlay styling
js/main.js                  Bootstrap: renderer, scene, camera, render loop
js/environment.js           Gas-giant planet, ring, starfield, sun light
js/station.js               Modular space station + per-frame animation
js/spacecraft.js            Spacecraft fleet on orbital paths
js/cameraController.js      Orbit / free-fly / docking camera modes
js/ui.js                    HUD wiring (views, pause, help, status)
vendor/three/               Vendored Three.js r185 (core + OrbitControls)
```

---

## Notes / scope

- **Out of scope here (Assessment 4 / Part 2):** advanced lighting models,
  Flat/Gouraud/Phong shading toggles, and texture/normal/environment mapping.
  Basic lighting and a couple of procedural canvas textures are present only so
  the Part 1 scene reads as a coherent environment.
- Built and tested against **Three.js r185**, vendored under `vendor/three/` so
  the project is fully self-contained and runs offline.
