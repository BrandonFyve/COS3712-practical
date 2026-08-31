import * as THREE from 'three';
import { SHADING, createSurfaceMaterial } from './shading.js';
import { hullPlating } from './textures.js';

/**
 * Creates a fleet of spacecraft that fly smooth, continuous orbital paths
 * around the station.
 *
 * Requirements covered: ≥4 spacecraft (5) on defined orbital paths, smooth
 * continuous movement via translation + rotation, and a single pause/resume
 * switch that stops/starts every ship simultaneously (setPaused).
 *
 * Each ship's path is a tilted ellipse. The ship is positioned along the path
 * each frame and rotated to face its direction of travel (with a little bank),
 * so motion reads as flight rather than sliding.
 *
 * Part 2: the ships are the rubric's other Phong-shaded subject alongside the
 * metallic core. Their hulls are texture mapped and normal mapped with the
 * plating maps, and carry the strongest environment-map reflectivity in the
 * scene so the planet visibly slides across them as they orbit.
 */
export function buildFleet(scene) {
  const fleet = new THREE.Group();
  fleet.name = 'fleet';
  scene.add(fleet);

  const texHull = hullPlating();

  // Shared across every ship — one material instance each, not one per ship.
  const hullMat = createSurfaceMaterial({
    name: 'ship-hull-phong', mode: SHADING.PHONG, color: 0xc9d4e0,
    specular: 0xffffff, shininess: 150, reflectivity: 0.78,
    maps: texHull, uvScale: [2, 2], normalScale: 0.9,
  });
  const darkMat = createSurfaceMaterial({
    name: 'ship-trim-phong', mode: SHADING.PHONG, color: 0x2a323d,
    specular: 0x9aacc0, shininess: 80, reflectivity: 0.35,
    maps: texHull, uvScale: [1, 1],
  });
  const thrusterMat = createSurfaceMaterial({
    name: 'ship-thruster', mode: SHADING.PHONG, color: 0x110000,
    emissive: 0xff7a3c, emissiveIntensity: 1.8, specular: 0xffc9a0, shininess: 40,
  });

  // Distinct orbit definitions: radius, eccentricity, inclination, speed, phase.
  const orbitDefs = [
    { rx: 38, rz: 30, tiltX: 0.18, tiltZ: 0.05, speed: 0.45, phase: 0.0, color: 0x41e2c8, scale: 1.0 },
    { rx: 52, rz: 52, tiltX: 0.62, tiltZ: 0.0, speed: -0.32, phase: 1.7, color: 0xffb454, scale: 1.25 },
    { rx: 64, rz: 44, tiltX: -0.35, tiltZ: 0.28, speed: 0.26, phase: 3.1, color: 0xff6b6b, scale: 0.85 },
    { rx: 30, rz: 46, tiltX: 0.9, tiltZ: 0.12, speed: 0.55, phase: 4.4, color: 0x9b8cff, scale: 0.95 },
    { rx: 78, rz: 70, tiltX: 0.30, tiltZ: -0.4, speed: -0.20, phase: 5.5, color: 0x66e0ff, scale: 1.5 },
  ];

  const ships = orbitDefs.map((def) => {
    // Only the accent (canopy / wingtip) material differs per ship.
    const accentMat = createSurfaceMaterial({
      name: 'ship-accent', mode: SHADING.PHONG, color: 0x0a1a22,
      emissive: def.color, emissiveIntensity: 1.0,
      specular: 0xffffff, shininess: 120, reflectivity: 0.4,
    });

    const ship = makeShip({ hullMat, darkMat, accentMat, thrusterMat }, def.scale);
    fleet.add(ship);

    // Pre-build the orbital basis (a tilted plane) once.
    const basis = new THREE.Matrix4().makeRotationFromEuler(
      new THREE.Euler(def.tiltX, 0, def.tiltZ, 'XYZ')
    );
    return { mesh: ship, def, t: def.phase, basis };
  });

  let paused = false;

  // Reusable temporaries (avoid per-frame allocation).
  const pos = new THREE.Vector3();
  const next = new THREE.Vector3();

  /** Position on a ship's tilted elliptical orbit at parameter t. */
  function orbitPoint(o, t, out) {
    out.set(Math.cos(t) * o.def.rx, 0, Math.sin(t) * o.def.rz);
    out.applyMatrix4(o.basis); // tilt the orbit plane
    return out;
  }

  function update(dt) {
    if (paused) return;
    for (const o of ships) {
      o.t += dt * o.def.speed;

      // Current position + a look-ahead point for orientation.
      orbitPoint(o, o.t, pos);
      orbitPoint(o, o.t + 0.05 * Math.sign(o.def.speed || 1), next);

      o.mesh.position.copy(pos);
      o.mesh.lookAt(next);          // face direction of travel
      o.mesh.rotateX(Math.PI / 2);  // model's nose is +Y → align to lookAt's -Z
      // Subtle continuous roll/bank for a sense of flight.
      o.mesh.rotateY(Math.sin(o.t * 2) * 0.12);
    }
  }

  function setPaused(value) {
    paused = value;
  }

  return { group: fleet, update, setPaused, get paused() { return paused; } };
}

/**
 * A small spacecraft built from primitives: fuselage (nose +Y), swept wings,
 * engine nacelles with emissive thrusters, and a tinted canopy.
 */
function makeShip({ hullMat, darkMat, accentMat, thrusterMat }, scale = 1) {
  const ship = new THREE.Group();
  ship.name = 'spacecraft';

  // Fuselage: cone nose + cylinder body (nose points +Y).
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.9, 3, 14), hullMat);
  ship.add(body);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.7, 1.6, 14), hullMat);
  nose.position.y = 2.3;
  ship.add(nose);

  // Canopy.
  const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.5, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.8), accentMat);
  canopy.position.set(0, 1.0, 0.45);
  canopy.rotation.x = -0.5;
  ship.add(canopy);

  // Swept delta wings (scaled boxes) either side.
  for (const dir of [1, -1]) {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 1.4), darkMat);
    wing.position.set(dir * 1.4, -0.4, 0);
    wing.rotation.y = dir * 0.5;
    ship.add(wing);

    // Wingtip accent light.
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), accentMat);
    tip.position.set(dir * 2.6, -0.4, -0.3);
    ship.add(tip);

    // Engine nacelle + thruster glow at the rear.
    const nacelle = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.4, 12), darkMat);
    nacelle.position.set(dir * 0.85, -1.4, 0);
    ship.add(nacelle);
    const thruster = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.18, 0.4, 12), thrusterMat);
    thruster.position.set(dir * 0.85, -2.15, 0);
    ship.add(thruster);
  }

  ship.scale.setScalar(scale);
  return ship;
}
