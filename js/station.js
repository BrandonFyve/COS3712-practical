import * as THREE from 'three';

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
 *     │    └─ collar        (docking bay; also a camera anchor)
 *     ├─ solarArray ×6      (gimbal → arm → panel; panel rotates independently)
 *     └─ commTower ×2       (lattice + blinking beacon)
 *
 * Requirements covered: central core, ≥6 docking modules (8), ≥4 solar arrays
 * (6), ≥2 comm towers (2), slow station rotation, and explicit use of scaling,
 * rotation and translation throughout.
 */
export function buildStation(scene) {
  const stationGroup = new THREE.Group();
  stationGroup.name = 'station';
  scene.add(stationGroup);

  // ---- Shared materials (amber + teal accent palette) ----
  const mat = {
    hull: new THREE.MeshStandardMaterial({ color: 0x9fb0c4, roughness: 0.45, metalness: 0.85 }),
    hullDark: new THREE.MeshStandardMaterial({ color: 0x3b4757, roughness: 0.6, metalness: 0.7 }),
    accentTeal: new THREE.MeshStandardMaterial({
      color: 0x0e2a30, emissive: 0x41e2c8, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.3,
    }),
    accentAmber: new THREE.MeshStandardMaterial({
      color: 0x2a1d0c, emissive: 0xffb454, emissiveIntensity: 0.9, roughness: 0.4, metalness: 0.3,
    }),
    panel: new THREE.MeshStandardMaterial({
      color: 0x1b3a6b, roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide,
    }),
    panelFrame: new THREE.MeshStandardMaterial({ color: 0x222a33, roughness: 0.6, metalness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({
      color: 0x0a1a22, emissive: 0x66e0ff, emissiveIntensity: 0.6, roughness: 0.2, metalness: 0.4,
    }),
  };

  // Collected handles updated each frame.
  const solarArrays = [];
  const beacons = [];
  const dockingAnchors = [];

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
    mat.hull
  );
  spine.add(coreTube);

  // Ribbed detail cylinders (scaling demo: thin wide rings along the core).
  for (let y = -SPINE_HALF + 4; y <= SPINE_HALF - 4; y += 6) {
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(3.9, 3.9, 1.1, 24), mat.hullDark);
    rib.position.y = y;
    spine.add(rib);
  }

  // Sphere hub nodes at top, middle, bottom (spheres, per the brief).
  [-SPINE_HALF, 0, SPINE_HALF].forEach((y, i) => {
    const hub = new THREE.Mesh(new THREE.SphereGeometry(i === 1 ? 6 : 4.4, 28, 20), mat.hull);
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
  const ringA = makeHabitatRing(15, 1.3, mat, 0x41e2c8);
  ringA.position.y = 8;
  stationGroup.add(ringA);

  const ringB = makeHabitatRing(19, 1.3, mat, 0xffb454);
  ringB.position.y = -8;
  stationGroup.add(ringB);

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
  }

  // ====================================================================
  // 4. SOLAR PANEL ARRAYS ×6 — gimbal → arm → panel (independent rotation)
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
  // 5. COMMUNICATION TOWERS ×2 — top & bottom of the spine
  // ====================================================================
  [SPINE_HALF + 2, -(SPINE_HALF + 2)].forEach((y, i) => {
    const tower = makeCommTower(mat);
    tower.position.y = y;
    if (i === 1) tower.rotation.x = Math.PI; // bottom tower points down
    spine.add(tower);
    beacons.push(tower.userData.beacon);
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

      // Beacons blink.
      blinkT += dt;
      const pulse = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(blinkT * 4));
      for (const b of beacons) {
        b.material.emissiveIntensity = pulse * 1.6;
        b.scale.setScalar(0.85 + pulse * 0.4);
      }
    }
  }

  return { group: stationGroup, update, dockingAnchors };
}

/* ----------------------------------------------------------------------
 * Sub-builders
 * -------------------------------------------------------------------- */

/** Toroidal habitat ring connected to the core by four spokes. */
function makeHabitatRing(radius, tube, mat, accentHex) {
  const ring = new THREE.Group();
  ring.name = 'habitat-ring';

  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 16, 80), mat.hull);
  torus.rotation.x = Math.PI / 2; // lie flat (around the Y spine)
  ring.add(torus);

  // Emissive window band riding just inside the torus.
  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x0a1822, emissive: accentHex, emissiveIntensity: 0.7, roughness: 0.3, metalness: 0.4,
  });
  const windows = new THREE.Mesh(new THREE.TorusGeometry(radius, tube * 0.45, 12, 80), windowMat);
  windows.rotation.x = Math.PI / 2;
  windows.position.y = 0.01;
  ring.add(windows);

  // Four spokes (scaled thin boxes) connecting ring to core.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(radius, 0.5, 0.5), mat.hullDark);
    spoke.position.set(Math.cos(a) * radius / 2, 0, Math.sin(a) * radius / 2);
    spoke.rotation.y = -a;
    ring.add(spoke);
  }
  return ring;
}

/** A docking module: strut + capsule body + emissive docking collar. */
function makeDockingModule(mat, index) {
  const dock = new THREE.Group();
  dock.name = 'dock-' + index;

  // Connecting strut from the spine outward along local +Z.
  const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 4, 12), mat.hullDark);
  strut.rotation.x = Math.PI / 2;
  strut.position.z = 3;
  dock.add(strut);

  // Capsule body.
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(2.1, 3.2, 8, 16), mat.hull);
  body.rotation.x = Math.PI / 2;
  body.position.z = 6.5;
  dock.add(body);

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

/** A solar array: fixed arm + a panel pivot that rotates to "track" the sun. */
function makeSolarArray(mat) {
  const group = new THREE.Group();
  group.name = 'solar-array';

  // Arm extends out along +X from the gimbal.
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 9, 10), mat.hullDark);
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
    const panel = new THREE.Mesh(new THREE.BoxGeometry(7, 0.12, 4.4), mat.panel);
    panel.position.x = dir * 4.2;
    wing.add(panel);

    // Frame + grid cells (scaled thin boxes) for solar-cell detail.
    const frame = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.2, 4.6), mat.panelFrame);
    frame.position.x = dir * 4.2;
    frame.position.y = -0.05;
    wing.add(frame);
    for (let gx = -1; gx <= 1; gx++) {
      const line = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 4.4), mat.panelFrame);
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
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.9, 10, 8), mat.hullDark);
  mast.position.y = 5;
  tower.add(mast);
  for (let y = 1.5; y < 10; y += 2) {
    const t = y / 10;
    const r = 0.9 * (1 - t) + 0.3 * t;
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(r + 0.15, 0.08, 6, 16), mat.hullDark);
    hoop.position.y = y;
    hoop.rotation.x = Math.PI / 2;
    tower.add(hoop);
  }

  // Dish near the top.
  const dish = new THREE.Mesh(new THREE.SphereGeometry(1.6, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2.4), mat.hull);
  dish.position.set(0, 8, 0);
  dish.rotation.x = Math.PI;
  tower.add(dish);

  // Blinking beacon (its own material instance so we can animate it).
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0x330000, emissive: 0xff3b30, emissiveIntensity: 1.4, roughness: 0.4,
  });
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12), beaconMat);
  beacon.position.y = 10.4;
  tower.add(beacon);
  tower.userData.beacon = beacon;

  return tower;
}
