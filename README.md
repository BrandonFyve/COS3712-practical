# Helix Station — COS3712 Assessments 2 & 4

An interactive, real-time 3D space station orbiting a banded gas-giant planet,
built with **HTML, CSS, JavaScript and Three.js** (WebGL) plus **custom GLSL
shaders**.

- **Assessment 2 / Part 1** — space-station construction, object animation and
  full camera navigation with perspective projection.
- **Assessment 4 / Part 2** — the lighting system (directional, point and spot),
  Flat / Gouraud / Phong shading, and texture, environment and normal mapping.

---

## How to run

Modern Three.js ships as ES modules, and browsers block ES-module loading from
`file://` (CORS), so the page must be served over `http://`. Three.js is
**vendored locally** (in `vendor/`) and every texture is generated procedurally
at run time, so **no internet connection is required** — you only need a tiny
local web server.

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
> That includes the GLSL: a shader that fails to compile is reported by Three.js
> as a `THREE.WebGLProgram: Shader Error` in the console, so a clean console
> after cycling every shading and mapping mode is proof all shader variants
> compiled.

---

## Controls

### Camera views
| Key | View |
|-----|------|
| `1` | **External orbit** — drag to rotate around the station, scroll to zoom |
| `2` | **Free-fly** — fly anywhere around the scene |
| `3` | **First-person docking** — ride a docking bay; press `3` again to tour the next bay |

### Free-fly movement (view 2)
| Key | Action |
|-----|--------|
| `W` / `S` | Forward / backward |
| `A` / `D` | Strafe left / right |
| `Q` / `E` | Down / up |
| `Shift` (hold) | Boost speed |
| Mouse drag | Look around |

### Lighting, shading & mapping (Part 2)
| Key | Action |
|-----|--------|
| `L` | **Sun: Day ⇄ Eclipse** — crossfades the directional key light out, leaving the station lit only by its own point and spot lights |
| `F` | **Shading model** — cycles `Assigned → Flat → Gouraud → Phong → Assigned` |
| `M` | **Mapping** — cycles `All maps → No normal → No env → Diffuse only` |
| `B` | Station point + spot lights on / off |

`Assigned` gives every component the shading model the brief assigns it (flat
cargo modules, Gouraud mid-level structures, Phong metallic core and ships). The
other three settings force **one** model across the whole station so the models
can be compared on identical geometry.

### General
| Input | Action |
|-------|--------|
| Scroll wheel, `+` / `−` | Zoom in / out |
| `Space` | Pause / resume **all** spacecraft |
| `H` or **? Controls** | Toggle the on-screen controls panel |
| Drag (in Docking view) | Look around the bay |

Every key also has a HUD button. The status panel (top-right) reports the current
view, fleet state, sun state, shading model and mapping mode.

---

# Part 1 — Structure, animation and camera

**Station structure** (`js/station.js`)
- Central **core** from stacked cylinders + sphere hub nodes.
- **8 docking modules** (≥6 required) placed around the core by rotation +
  translation, with per-module scale variation.
- **6 solar-panel arrays** (≥4 required) on gimbals; each panel wing rotates
  independently on its arm axis to "track" the sun.
- **2 communication towers** with blinking beacons.
- **6 cargo pods** on clamp racks (added for Part 2's flat-shading requirement).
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

# Part 2 — Lighting, shading & surface detail

## 1. Lighting system — where each light type is used

All eleven lights are created in **`js/lighting.js`**, so there is a single place
to read the rig. Lights mounted on the station are parented into its scene graph,
so they translate and rotate with it.

| Light type | Where it is used | Details |
|---|---|---|
| **Directional** ×1 — *Sun* | The scene's key light, from the upper left | `0xfff1d6`, intensity `2.4`. **Day / Eclipse toggle (`L`)** crossfades it down to `0.035` over ~1 s, along with the ambient fill; the emissive sun disc fades out with it. |
| **Directional** ×1 — *rim fill* | A faint cold fill from below and behind | `0x2a6f7a`, intensity `0.5`. Keeps silhouettes readable against empty space; also dimmed during eclipse. |
| **Point** ×4 — *docking-bay lamps* | Inside the collar of docking modules 0, 2, 4 and 6 | Alternating teal `0x41e2c8` and amber `0xffb454`, intensity `130`, range `34`, decay `2`. Each lamp is a child of its docking module, so the pools of light sweep past as the station turns. |
| **Point** ×2 — *habitat window glow* | Inside each counter-rotating habitat ring | Warm `0xffd08a` and cool `0x8ff0e0`, intensity `210`, range `48`. They spill out of the ring's lit window band and orbit with the ring's own rotation. |
| **Spot** ×2 — *docking guidance* | Mounted on the strut shoulder of docking modules 1 and 5, aimed down the approach lane at the collar | Cone angle `0.22 rad`, penumbra `0.55`, intensity `900`, range `34`. The target is an `Object3D` parented to the same docking module, so the beam stays locked on the collar. |
| **Spot** ×1 — *rotating searchlight* | On the upper communication tower | Cone angle `0.23 rad`, intensity `4200`, range `120`. Mounted on a pivot that yaws continuously at `0.55 rad/s`, tilted `-0.42 rad` so the beam sweeps down and outward across the rings and solar arrays. |

Every spotlight also carries a translucent, additively-blended `ConeGeometry`
beam mesh with a vertex-colour ramp that fades it out along its length. In vacuum
there is no medium to scatter light, so without this the beams would be
completely invisible — the cones are a visualisation of where each spotlight
points, not a physical effect.

**Best way to see all three types at once:** press `L` for Eclipse. The
directional key light drops away and the station is lit *only* by its own point
and spot lights, which makes each one's falloff, colour and cone unmistakable.
`B` then switches those station lamps off entirely for an A/B comparison.

*Scope note:* shadow maps are deliberately not used. They are not part of the
Part 2 requirements, and supporting them inside the custom shaders would mean
pulling in Three.js's entire shadow-map chunk chain. Occlusion is therefore not
simulated — a spotlight lights every surface inside its cone.

## 2. Shading techniques — and the visible differences

### Why custom GLSL

Three.js only ships physically-based materials, and in r185 even
`MeshLambertMaterial` evaluates its lighting in the **fragment** stage — so none
of the built-in materials is genuinely Gouraud shaded. Labelling one "Gouraud"
would have been inaccurate.

Instead, **`js/shading.js`** defines one custom `ShaderMaterial` family that
implements all three models and selects between them with a `#define`. It is a
real consumer of the scene's lights: `lights: true` plus
`#include <lights_pars_begin>` pulls in Three.js's own light uniform blocks
(`directionalLights[]`, `pointLights[]`, `spotLights[]`, `ambientLightColor`) and
helper functions (`getPointLightInfo`, `getSpotAttenuation`, …). All lighting
maths is done in **view space**, because that is the space Three.js uploads its
light positions and directions in.

A single `accumulateLighting()` function is shared verbatim between the vertex
and fragment stages, so the *only* difference between the three models is **where
and with which normal it is evaluated** — which is exactly what the comparison is
supposed to isolate.

| Model | Normal used | Lighting evaluated | Assigned to |
|---|---|---|---|
| **Flat** | Geometric face normal, recovered per fragment from screen-space derivatives: `normalize(cross(dFdx(P), dFdy(P)))` | Fragment | Cargo pods and their clamp racks |
| **Gouraud** | Interpolated vertex normal | **Vertex** — the resulting diffuse and specular terms are passed as varyings and interpolated | Habitat rings and spokes, solar arms and frames, comm-tower lattice, docking struts |
| **Phong** | Interpolated vertex normal, then perturbed by the normal map | **Fragment** (Blinn-Phong specular) | Metallic core (spine, ribs, hubs), docking bodies, collars and platforms, solar panel glass, and all five spacecraft |

### The visible differences

Press `F` to force each model across the whole station and compare on identical
geometry. Best places to look: the **spine cylinder**, the **sphere hubs**, and
the **cargo pods**.

- **Flat → Gouraud.** The most dramatic difference. Under Flat every triangle has
  one constant normal, so the 24-segment spine cylinder breaks into visibly
  separate vertical panels, the sphere hubs become polyhedra, and the low-poly
  cargo pods and octagonal end caps show hard facet edges. Switching to Gouraud
  makes all of that disappear: interpolating the vertex normals smooths the
  faceting away completely and the cylinder reads as a continuous curved surface.
  This is the clearest demonstration that flat shading's cost is the polygon
  budget — the same mesh looks low-poly flat and high-poly smooth.

- **Gouraud → Phong.** Subtler in the diffuse term but obvious in two places.
  First, **specular highlights**. Gouraud only evaluates the specular term at the
  vertices and then linearly interpolates it, so a tight highlight that falls
  *between* two vertices is lost or smeared into a broad, faintly banded patch —
  on the large flat spokes and ring segments you can see the highlight take on
  the shape of the underlying triangles. Phong evaluates it per fragment, so the
  highlight is small, round, and sits wherever the geometry actually points at
  the light, independent of tessellation.

  Second, **normal-map detail**. Normal mapping is inherently a per-fragment
  technique: by the time a Gouraud fragment runs, its lighting has already been
  solved. So the plating rivets, weld seams and corrugations that are crisp under
  Phong vanish entirely under Gouraud, and the hull reads as smooth painted
  metal. This is why the metallic core and the spacecraft are the Phong-assigned
  surfaces — they are the ones whose detail depends on it.

- **Flat vs Phong.** Both are per-fragment, so both show sharp specular
  highlights, but Flat's constant face normal makes each highlight a hard-edged
  polygon rather than a smooth gradient, and Flat deliberately ignores the normal
  map (the face normal wins). The cargo pods are assigned Flat precisely because
  a shipping container *should* read as hard-edged panels.

## 3. Mapping techniques — where each one is used

Every map in the project is **generated procedurally on a 2D canvas at run time**
(`js/textures.js`) — nothing is downloaded, so the project is fully self-contained
and offline. Diffuse maps are tagged sRGB; normal and roughness maps hold data
rather than colour and are left linear.

Press `M` to cycle `All maps → No normal → No env → Diffuse only` and see each
technique's contribution in isolation.

### Texture mapping

| Map set | Applied to |
|---|---|
| `hullPlating()` — riveted panel grid, weld seams, wear streaks, plus a roughness map | Spine, ribs, sphere hubs, docking module bodies, structural spokes, arms and lattice, ship hulls and wings |
| `solarCells()` — photovoltaic cell grid with silver busbars | The solar array panel wings |
| `dockingPlatform()` — diagonal amber/black hazard striping, grated deck, teal approach chevrons | The docking platform pad under each docking collar |
| `cargoCrate()` — corrugated container ribs, end rails, a `CARGO / HELIX-04` placard | The cargo pod containers |
| `habitatWall()` — deck bands, lit window rows, structural ribs | The habitat ring hulls (the "walls" of the station's pressurised sections) |

### Environment mapping

A `CubeCamera` at the station's centre shoots the six faces of the world into a
256×256 `WebGLCubeRenderTarget` **with the station and fleet hidden**, so
reflective surfaces mirror the planet, its ring, the starfield and the Sun rather
than their own interiors (`captureEnvironment()` in `js/main.js`). Three.js
disables tone mapping and writes linear values when rendering into a render
target, which is exactly what the shader wants to sample. The capture is retaken
whenever the Day/Eclipse crossfade settles, because the planet's illumination has
changed.

In the shader the reflection vector is built in world space,
`reflect(normalize(vWorldPos - cameraPosition), worldNormal)`, with the X
component negated to match Three.js's `CubeReflectionMapping` convention, and
mixed in through a Fresnel term so glancing angles reflect more than head-on ones.

Reflectivity by surface (`0` = matte, `1` = mirror):

| Reflectivity | Surface |
|---|---|
| `0.78` | Spacecraft hulls — the strongest in the scene, so the planet visibly slides across them as they orbit |
| `0.72` | Sphere hub nodes |
| `0.55` | Spine / metallic core |
| `0.45` | Docking module bodies |
| `0.34` | Solar panel glass |
| `0.20` | Docking platform pads |
| `0.10–0.18` | Mid-level structures (rings, spokes, lattice) |
| `0.08` | Cargo pods — near-matte painted steel |

The clearest place to see it is the **first-person docking view** (`3`), where
the planet and its ring appear in the dark hull panels directly in front of you;
or press `M` twice to reach `No env` and watch the hull go flat and dull.

### Normal mapping

`heightToNormal()` in `js/textures.js` is the single utility behind every normal
map: it takes a greyscale height canvas, computes horizontal and vertical
gradients with a 3×3 **Sobel** kernel, and encodes the resulting surface normal as
RGB. Sampling wraps at the edges so the normal map tiles seamlessly with its
diffuse map.

Because the geometry has no tangent attribute, the shader reconstructs a tangent
frame per fragment from screen-space derivatives of position and UV
(`perturbNormal()`), the standard "normal mapping without precomputed tangents"
method.

| Detail added | Surface |
|---|---|
| Raised rivets, recessed weld seams between hull plates | Spine, hubs, docking bodies, ship hulls |
| Raised silver busbars, recessed cell gaps | Solar panel wings |
| Recessed deck grating, raised chevrons and hazard stripes | Docking platform pads |
| Corrugation ridges and raised end rails | Cargo pod containers |
| Proud window frames and structural ribs, recessed glass | Habitat ring hulls |

Press `M` once to reach `No normal`: the rivets and seams flatten out and the
hull becomes smooth-looking, while the diffuse pattern stays — which separates
what the *texture* contributes from what the *normal map* contributes.

---

## Project structure

```
index.html                  Import map, HUD markup, canvas host
css/style.css               HUD / overlay styling
js/main.js                  Bootstrap: renderer, scene, camera, env-map capture, render loop
js/environment.js           Gas-giant planet, ring, starfield
js/lighting.js              Part 2: directional / point / spot rig, Day-Eclipse toggle
js/shading.js               Part 2: custom GLSL Flat / Gouraud / Phong material family
js/textures.js              Part 2: procedural diffuse, normal (Sobel) and roughness maps
js/station.js               Modular space station + per-frame animation
js/spacecraft.js            Spacecraft fleet on orbital paths
js/cameraController.js      Orbit / free-fly / docking camera modes
js/ui.js                    HUD wiring (views, pause, lighting/shading/mapping toggles)
vendor/three/               Vendored Three.js r185 (core + OrbitControls)
```

## Notes

- Built and tested against **Three.js r185**, vendored under `vendor/three/` so
  the project is fully self-contained and runs offline.
- The renderer uses **ACES filmic tone mapping**; the custom shaders end with
  Three.js's `<tonemapping_fragment>` and `<colorspace_fragment>` chunks so they
  match the built-in materials' colour response exactly.
- Switching shading or mapping mode changes each material's `#define` set, which
  forces a shader recompile. Expect a brief one-off hitch on the frame you press
  `F` or `M`; steady-state frame rate is unaffected.
- Eleven lights are evaluated per fragment in Phong mode. The count is
  deliberately modest for that reason.
