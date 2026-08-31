import * as THREE from 'three';
import { SHADING, createSurfaceMaterial } from './shading.js';
import { hullPlating, solarCells, dockingPlatform, cargoCrate, habitatWall } from './textures.js';

/**
 * Builds the "Helix Station": a modular space station assembled entirely from
 * geometric primitives and a deep scene-graph hierarchy.
 *
 * Hierarchy (demonstrates hierarchical / nested transformations):
 *
 *   stationGroup            (slow Y-rotation — "rotating in space")
 *     ├─ spine              (stacked cylinders + sphere hub nodes — the core)
 *     ├─ ringA / ringB      (twin toroids, counter-rotating)
 *     ├─ dockModule ×8      (placed by rotation + translation, scale-varied)
 *     │    ├─ platform      (textured docking pad)
 *     │    ├─ collar        (docking bay; also a camera anchor)
 *     │    └─ lamp/guidance mounts
 *     ├─ cargoPod ×6        (flat-shaded containers on clamp racks)
 *     ├─ solarArray ×6      (gimbal → arm → panel; panel rotates independently)
 *     └─ commTower ×2       (lattice + blinking beacon + searchlight pivot)
 *
 * Part 1 requirements covered: central core, ≥6 docking modules (8), ≥4 solar
 * arrays (6), ≥2 comm towers (2), slow station rotation, and explicit use of
 * scaling, rotation and translation throughout.
 *
 * Part 2 shading assignment (see `shading.js`):
 *   FLAT     cargo pods and their clamp racks
 *   GOURAUD  mid-level structures — habitat rings and spokes, solar arms and
 *            frames, comm-tower lattice, docking struts
 *   PHONG    metallic core (spine, ribs, hubs), docking bodies, collars and
 *            platforms, solar panel glass
 */
export function buildStation(scene) {
  const stationGroup = new THREE.Group();
  stationGroup.name = 'station';
  scene.add(stationGroup);

  // ---- Procedural map sets (see textures.js) ----
  const texHull = hullPlating();
  const texSolar = solarCells();
  const texDock = dockingPlatform();
  const texCargo = cargoCrate();
  const texHabitat = habitatWall();

  // ====================================================================
  // Materials — each one declares which shading model it is assigned, plus
  // which of the three mapping techniques it participates in.
  // ====================================================================
  const mat = {
    // ---- PHONG: the metallic core and everything that should look machined ----
    core: createSurfaceMaterial({
      name: 'core-phong', mode: SHADING.PHONG, color: 0x9fb0c4,
      specular: 0xcfe0f2, shininess: 90, reflectivity: 0.55,
      maps: texHull, uvScale: [4, 7], normalScale: 1.0,
    }),
    hub: createSurfaceMaterial({
      name: 'hub-phong', mode: SHADING.PHONG, color: 0xa8b8cc,
      specular: 0xe4f0ff, shininess: 130, reflectivity: 0.72,
      maps: texHull, uvScale: [3, 2], normalScale: 0.8,
    }),
    dockBody: createSurfaceMaterial({
      name: 'dock-body-phong', mode: SHADING.PHONG, color: 0x93a4b8,
      specular: 0xbdd0e4, shininess: 70, reflectivity: 0.45,
      maps: texHull, uvScale: [2, 2],
    }),
    dockPad: createSurfaceMaterial({
      name: 'dock-platform-phong', mode: SHADING.PHONG, color: 0xffffff,
      specular: 0x99a8b8, shininess: 34, reflectivity: 0.20,
      maps: texDock, uvScale: [1, 1], normalScale: 1.2,
    }),
    panelGlass: createSurfaceMaterial({
      name: 'solar-panel-phong', mode: SHADING.PHONG, color: 0xffffff,
      specular: 0xa8c8ff, shininess: 110, reflectivity: 0.34,
      maps: texSolar, uvScale: [3, 2], normalScale: 1.1, side: THREE.DoubleSide,
    }),

    // ---- GOURAUD: mid-level structures ----
    ring: createSurfaceMaterial({
      name: 'habitat-ring-gouraud', mode: SHADING.GOURAUD, color: 0xffffff,
      specular: 0x8fa2b6, shininess: 26, reflectivity: 0.18,
      maps: texHabitat, uvScale: [16, 2],
    }),
    struct: createSurfaceMaterial({
      name: 'structure-gouraud', mode: SHADING.GOURAUD, color: 0x63707f,
      specular: 0x8494a6, shininess: 22, reflectivity: 0.14,
      maps: texHull, uvScale: [2, 1],
    }),
    structFine: createSurfaceMaterial({
      name: 'lattice-gouraud', mode: SHADING.GOURAUD, color: 0x4c5765,
      specular: 0x76869a, shininess: 18, reflectivity: 0.10,
      maps: texHull, uvScale: [1, 3],
    }),

    // ---- FLAT: cargo modules ----
    cargo: createSurfaceMaterial({
      name: 'cargo-flat', mode: SHADING.FLAT, color: 0xffffff,
      specular: 0x6a5a44, shininess: 14, reflectivity: 0.08,
      maps: texCargo, uvScale: [2, 1], normalScale: 1.3,
    }),
    cargoRack: createSurfaceMaterial({
      name: 'cargo-rack-flat', mode: SHADING.FLAT, color: 0x59626f,
      specular: 0x7d8a99, shininess: 16, reflectivity: 0.12,
      maps: texHull, uvScale: [1, 1],
    }),

    // ---- Emissive accents (self-lit; they read as light sources) ----
    accentTeal: createSurfaceMaterial({
      name: 'accent-teal', mode: SHADING.PHONG, color: 0x0e2a30,
      emissive: 0x41e2c8, emissiveIntensity: 0.95, specular: 0x9ff0e2,
      shininess: 60, reflectivity: 0.15,
    }),
    accentAmber: createSurfaceMaterial({
      name: 'accent-amber', mode: SHADING.PHONG, color: 0x2a1d0c,
      emissive: 0xffb454, emissiveIntensity: 0.95, specular: 0xffd9a0,
      shininess: 60, reflectivity: 0.15,
    }),
    glass: createSurfaceMaterial({
      name: 'porthole-glass', mode: SHADING.PHONG, color: 0x0a1a22,
      emissive: 0x66e0ff, emissiveIntensity: 0.7, specular: 0xffffff,
      shininess: 150, reflectivity: 0.5,
    }),
    beacon: createSurfaceMaterial({
      name: 'beacon', mode: SHADING.PHONG, color: 0x330000,
      emissive: 0xff3b30, emissiveIntensity: 1.4, specular: 0xff9a90, shininess: 40,
    }),
    windowTeal: createSurfaceMaterial({
      name: 'ring-windows-teal', mode: SHADING.PHONG, color: 0x0a1822,
      emissive: 0x41e2c8, emissiveIntensity: 0.75, specular: 0xffffff, shininess: 90,
    }),
    windowAmber: createSurfaceMaterial({
      name: 'ring-windows-amber', mode: SHADING.PHONG, color: 0x0a1822,
      emissive: 0xffb454, emissiveIntensity: 0.75, specular: 0xffffff, shininess: 90,
    }),
  };

  // Collected handles updated each frame / consumed by lighting.js.
  const solarArrays = [];
  const beacons = [];
  const dockingAnchors = [];
  const lightMounts = {
    dockLamps: [],
    windowLamps: [],
    guidanceMounts: [],
    searchlightPivot: null,
  };

  // ====================================================================
  // 1. SPINE / CENTRAL CORE — stacked cylinders + sphere hub nodes
  // ====================================================================
  const spine = new THREE.Group();
  spine.name = 'spine';
  stationGroup.add(spine);

  const SPINE_HALF = 26; // half-height of the usable spine
  // Long central cylinder.
  const coreTube = new THREE.Mesh(
    new THREE.CylinderGeometry(3.4, 3.4, SPINE_HALF * 2, 24, 1),
    mat.core
  );
  spine.add(coreTube);

  // Ribbed detail cylinders (scaling demo: thin wide rings along the core).
  for (let y = -SPINE_HALF + 4; y <= SPINE_HALF - 4; y += 6) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 1.1, 24), mat.struct);
    rib.position.y = y;
    spine.add(rib);
  }

  // Sphere hub nodes at top, middle, bottom (spheres, per the brief).
  [-SPINE_HALF, 0, SPINE_HALF].forEach((y, i) => {
    const hub = new THREE.Mesh(new THREE.SphereGeometry(i === 1 ? 6 : 4.4, 28, 20), mat.hub);
    hub.position.y = y;
    spine.add(hub);
    // Teal porthole band around the middle hub.
    if (i === 1) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.5, 12, 40), mat.accentTeal);
      band.position.y = y;
      band.rotation.x = Math.PI / 2;
      spine.add(band);
    }
  });

  // ====================================================================
  // 2. TWIN COUNTER-ROTATING RINGS (toroids + spokes)
  // ====================================================================
  const ringA = makeHabitatRing(15, 1.3, mat, mat.windowTeal);
  ringA.position.y = 8;
  stationGroup.add(ringA);

  const ringB = makeHabitatRing(19, 1.3, mat, mat.windowAmber);
  ringB.position.y = -8;
  stationGroup.add(ringB);

  // POINT LIGHT mounts: window glow spilling out of each habitat ring.
  [[ringA, 15, 0x8ff0e0], [ringB, 19, 0xffd08a]].forEach(([ring, radius, color]) => {
    const anchor = new THREE.Object3D();
    anchor.position.set(radius * 0.72, 0, 0);
    ring.add(anchor);
    lightMounts.windowLamps.push({ anchor, color });
  });

  // ====================================================================
  // 3. DOCKING MODULES ×8 — placed by rotation + translation around spine
  // ====================================================================
  const DOCK_COUNT = 8;
  for (let i = 0; i < DOCK_COUNT; i++) {
    const angle = (i / DOCK_COUNT) * Math.PI * 2;
    // Alternate heights so they don't all sit on one plane.
    const height = (i % 2 === 0) ? 3 : -3;
    const dock = makeDockingModule(mat, i);

    // ---- Translation + rotation placement around the spine ----
    const radius = 6.2;
    dock.position.set(Math.cos(angle) * radius, height, Math.sin(angle) * radius);
    dock.rotation.y = -angle; // face outward
    // ---- Scaling demo: slight size variation per module ----
    const s = 0.9 + (i % 3) * 0.12;
    dock.scale.setScalar(s);
    stationGroup.add(dock);

    // Record a first-person camera anchor just outside the docking collar,
    // looking back inward so the view frames the collar + the whole station
    // (the dock body extends along local +Z, so local -Z faces the core).
    const anchor = new THREE.Object3D();
    dock.add(anchor);
    anchor.position.set(0, 2.2, 13);   // beyond the collar, slightly raised
    // rotation.y = 0 → camera's -Z points inward toward the station core.
    dockingAnchors.push(anchor);

    // ---- POINT LIGHT mounts: a lamp inside every other docking collar ----
    if (i % 2 === 0) {
      const lampAnchor = new THREE.Object3D();
      lampAnchor.position.set(0, 0, 8.4);
      dock.add(lampAnchor);
      lightMounts.dockLamps.push({
        anchor: lampAnchor,
        color: i % 4 === 0 ? 0x41e2c8 : 0xffb454,
      });
    }

    // ---- SPOT LIGHT mounts: docking-guidance beams down two approach lanes ----
    if (i === 1 || i === 5) {
      const target = new THREE.Object3D();
      target.position.set(0, 0, 11.5);   // out past the collar, down the lane
      dock.add(target);

      const mount = new THREE.Object3D();
      mount.position.set(0, 3.4, 1.2);   // on the strut shoulder, above the body
      dock.add(mount);
      aimLocal(mount, target.position);

      lightMounts.guidanceMounts.push({
        mount, target, color: i === 1 ? 0x9ff0e2 : 0xffd9a0,
      });
    }
  }

  // ====================================================================
  // 4. CARGO PODS ×6 — flat-shaded containers on clamp racks
  //    (the components the rubric assigns to flat shading)
  // ====================================================================
  const CARGO_COUNT = 6;
  for (let i = 0; i < CARGO_COUNT; i++) {
    const ring = i < 3 ? 0 : 1;
    const angle = ((i % 3) / 3) * Math.PI * 2 + (ring ? Math.PI / 3 : 0);
    const y = ring ? -12.5 : 12.5;

    const pod = makeCargoPod(mat, i);
    pod.position.set(Math.cos(angle) * 9.4, y, Math.sin(angle) * 9.4);
    pod.rotation.y = -angle;
    pod.scale.setScalar(0.92 + (i % 3) * 0.1);   // scaling variation
    stationGroup.add(pod);
  }

  // ====================================================================
  // 5. SOLAR PANEL ARRAYS ×6 — gimbal → arm → panel (independent rotation)
  // ====================================================================
  const ARRAY_COUNT = 6;
  for (let i = 0; i < ARRAY_COUNT; i++) {
    const angle = (i / ARRAY_COUNT) * Math.PI * 2 + Math.PI / ARRAY_COUNT;
    const height = (i < 3) ? 16 : -16;

    // Gimbal sits on the spine; the panel is a child that spins on the arm axis.
    const gimbal = new THREE.Group();
    gimbal.position.set(0, height, 0);
    gimbal.rotation.y = angle;
    stationGroup.add(gimbal);

    const array = makeSolarArray(mat);
    gimbal.add(array.group);
    // Stagger initial phase + speed so arrays track out of sync.
    array.panelPivot.rotation.x = i * 0.4;
    solarArrays.push({ pivot: array.panelPivot, speed: 0.25 + (i % 3) * 0.12 });
  }

  // ====================================================================
  // 6. COMMUNICATION TOWERS ×2 — top & bottom of the spine
  // ====================================================================
  [SPINE_HALF + 2, -(SPINE_HALF + 2)].forEach((y, i) => {
    const tower = makeCommTower(mat);
    tower.position.y = y;
    if (i === 1) tower.rotation.x = Math.PI; // bottom tower points down
    spine.add(tower);
    beacons.push(tower.userData.beacon);

    // SPOT LIGHT mount: the rotating searchlight rides the upper tower.
    if (i === 0) {
      const pivot = new THREE.Object3D();
      pivot.name = 'searchlight-pivot';
      pivot.position.y = 6.2;
      tower.add(pivot);
      // A small housing so the beam visibly comes from somewhere.
      const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 1.2, 12), mat.struct);
      housing.rotation.x = Math.PI / 2;
      pivot.add(housing);
      lightMounts.searchlightPivot = pivot;
    }
  });

  // ====================================================================
  // Per-frame update
  // ====================================================================
  let blinkT = 0;
  function update(dt, paused) {
    // The station always rotates slowly in space (a structural requirement),
    // independent of the fleet pause state.
    stationGroup.rotation.y += dt * 0.05;
    ringA.rotation.y += dt * 0.30;   // counter-rotating habitat rings
    ringB.rotation.y -= dt * 0.22;

    if (!paused) {
      // Solar arrays track (rotate about their arm axis) at their own speeds.
      for (const a of solarArrays) a.pivot.rotation.x += dt * a.speed;

      // Beacons blink. The pulse now drives the shared custom material's
      // emissive uniform rather than a built-in material property.
      blinkT += dt;
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(blinkT * 4));
      mat.beacon.uniforms.uEmissiveIntensity.value = pulse * 1.6;
      for (const b of beacons) b.scale.setScalar(0.85 + pulse * 0.4);
    }
  }

  return { group: stationGroup, update, dockingAnchors, lightMounts, materials: mat };
}

/* ----------------------------------------------------------------------
 * Sub-builders
 * -------------------------------------------------------------------- */

/**
 * Orient an object so its local -Z axis (the direction a Three.js spotlight
 * points) aims at a point given in the SAME parent space. Doing this in local
 * space avoids depending on world matrices that the station rotation changes.
 */
function aimLocal(obj, localTarget) {
  const dir = localTarget.clone().sub(obj.position).normalize();
  obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), dir);
}

/** Toroidal habitat ring connected to the core by four spokes. */
function makeHabitatRing(radius, tube, mat, windowMat) {
  const ring = new THREE.Group();
  ring.name = 'habitat-ring';

  // Gouraud-shaded hull, texture-mapped with the habitat wall / window band.
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 16, 80), mat.ring);
  torus.rotation.x = Math.PI / 2; // lie flat (around the Y spine)
  ring.add(torus);

  // Emissive window band riding just inside the torus.
  const windows = new THREE.Mesh(new THREE.TorusGeometry(radius, tube * 0.45, 12, 80), windowMat);
  windows.rotation.x = Math.PI / 2;
  windows.position.y = 0.01;
  ring.add(windows);

  // Four spokes (scaled thin boxes) connecting ring to core.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius, 0.5, 0.5), mat.struct);
    spoke.position.set(Math.cos(a) * radius / 2, 0, Math.sin(a) * radius / 2);
    spoke.rotation.y = -a;
    ring.add(spoke);
  }
  return ring;
}

/** A docking module: strut + capsule body + textured pad + emissive collar. */
function makeDockingModule(mat, index) {
  const dock = new THREE.Group();
  dock.name = 'dock-' + index;

  // Connecting strut from the spine outward along local +Z.
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 4, 12), mat.struct);
  strut.rotation.x = Math.PI / 2;
  strut.position.z = 3;
  dock.add(strut);

  // Capsule body.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(2.1, 3.2, 8, 16), mat.dockBody);
  body.rotation.x = Math.PI / 2;
  body.position.z = 6.5;
  dock.add(body);

  // Docking platform: a flat pad under the collar carrying the hazard-striped
  // approach markings (texture + normal mapped).
  const pad = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.35, 5.2), mat.dockPad);
  pad.position.set(0, -2.15, 7.4);
  dock.add(pad);

  // Lit porthole strip.
  const port = new THREE.Mesh(new THREE.BoxGeometry(0.4, 1.2, 2.6), mat.glass);
  port.position.set(2.0, 0, 6.5);
  dock.add(port);

  // Docking collar (emissive ring) at the outer tip — alternate teal/amber.
  const collarMat = index % 2 === 0 ? mat.accentTeal : mat.accentAmber;
  const collar = new THREE.Mesh(new THREE.TorusGeometry(1.9, 0.35, 12, 28), collarMat);
  collar.position.z = 9;
  dock.add(collar);

  return dock;
}

/**
 * A cargo pod: corrugated container in a clamp rack.
 * These are the station's flat-shaded modules — the low-poly box and octagonal
 * end caps make the constant-per-facet normal obvious.
 */
function makeCargoPod(mat, index) {
  const pod = new THREE.Group();
  pod.name = 'cargo-pod-' + index;

  // Clamp rack holding the pod onto the station.
  const rack = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 4.4), mat.cargoRack);
  rack.position.z = 2.2;
  pod.add(rack);
  for (const dir of [1, -1]) {
    const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.2, 0.5), mat.cargoRack);
    clamp.position.set(0, dir * 1.6, 4.2);
    pod.add(clamp);
  }

  // Container body — deliberately low-poly so the facets read clearly.
  const container = new THREE.Mesh(new THREE.BoxGeometry(3.0, 2.6, 4.2), mat.cargo);
  container.position.z = 5.9;
  pod.add(container);

  // Octagonal end cap: a low-segment cylinder is the clearest possible
  // demonstration of flat vs smooth shading side by side.
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 0.8, 8), mat.cargoRack);
  cap.rotation.x = Math.PI / 2;
  cap.position.z = 8.2;
  pod.add(cap);

  return pod;
}

/** A solar array: fixed arm + a panel pivot that rotates to "track" the sun. */
function makeSolarArray(mat) {
  const group = new THREE.Group();
  group.name = 'solar-array';

  // Arm extends out along +X from the gimbal.
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 9, 10), mat.struct);
  arm.rotation.z = Math.PI / 2;
  arm.position.x = 4.5;
  group.add(arm);

  // Panel pivot sits at the end of the arm; the wing rotates about the arm (X) axis.
  const panelPivot = new THREE.Group();
  panelPivot.position.x = 9;
  group.add(panelPivot);

  // Two photovoltaic wings either side of the pivot, with grid lines.
  for (const dir of [1, -1]) {
    const wing = new THREE.Group();
    const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 4.4), mat.panelGlass);
    panel.position.x = dir * 4.2;
    wing.add(panel);

    // Frame + grid cells (scaled thin boxes) for solar-cell detail.
    const frame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.2, 4.6), mat.structFine);
    frame.position.x = dir * 4.2;
    frame.position.y = -0.05;
    wing.add(frame);
    for (let gx = -1; gx <= 1; gx++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 4.4), mat.structFine);
      line.position.set(dir * 4.2 + gx * 2.3, 0.08, 0);
      wing.add(line);
    }
    panelPivot.add(wing);
  }
  return { group, panelPivot };
}

/** Lattice communication tower with a blinking beacon at the tip. */
function makeCommTower(mat) {
  const tower = new THREE.Group();
  tower.name = 'comm-tower';

  // Tapered lattice mast (cone of struts approximated by a thin cylinder + rings).
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.9, 10, 8), mat.structFine);
  mast.position.y = 5;
  tower.add(mast);
  for (let y = 1.5; y < 10; y += 2) {
    const t = y / 10;
    const r = 0.9 * (1 - t) + 0.3 * t;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.15, 0.08, 6, 16), mat.structFine);
    hoop.position.y = y;
    hoop.rotation.x = Math.PI / 2;
    tower.add(hoop);
  }

  // Dish near the top.
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), mat.struct);
  dish.position.set(0, 8, 0);
  dish.rotation.x = Math.PI;
  tower.add(dish);

  // Blinking beacon (shared emissive material; the pulse drives its uniform).
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), mat.beacon);
  beacon.position.y = 10.4;
  tower.add(beacon);
  tower.userData.beacon = beacon;

  return tower;
}
