import * as THREE from 'three';

/**
 * The complete lighting rig — Assessment 4 / Part 2, "Lighting System".
 *
 * All three required light types live here so there is a single place to read
 * (and document) where each one is used:
 *
 *   DIRECTIONAL  "Sun"      the key light for the whole scene, with a Day /
 *                           Eclipse toggle that dims it to nothing so the
 *                           station falls back onto its own lamps.
 *                "Rim"      a faint cold fill from below so silhouettes still
 *                           read against empty space.
 *   POINT        dock lamps  one warm/teal lamp inside each of four docking
 *                            collars, rotating with the station.
 *                window glow two lamps in the habitat rings, spilling out of
 *                            the lit window bands.
 *   SPOT         guidance    two narrow docking-guidance beams mounted on the
 *                            spine and aimed down the approach corridor of two
 *                            docking modules.
 *                searchlight one wide sweeping beam on the upper comm tower
 *                            that rotates continuously.
 *
 * Every spotlight also gets a translucent additive cone mesh: in vacuum there
 * is nothing to scatter light, so without it the beam would be invisible.
 *
 * Shadow maps are deliberately not used — they are not part of the Part 2
 * requirements, and supporting them would mean pulling Three.js's whole
 * shadow-map chunk chain into the custom shaders in `shading.js`.
 */

const DAY = {
  sun: 2.4,
  rim: 0.5,
  ambient: 0.55,
  ambientColor: new THREE.Color(0x35506b),
};

const ECLIPSE = {
  sun: 0.035,
  rim: 0.10,
  ambient: 0.085,
  ambientColor: new THREE.Color(0x0d1626),
};

export function buildLighting(scene, { onLightingSettled = null } = {}) {
  const group = new THREE.Group();
  group.name = 'lighting';
  scene.add(group);

  // ====================================================================
  // 1. DIRECTIONAL — the Sun (key light) + a cold rim fill
  // ====================================================================
  const sun = new THREE.DirectionalLight(0xfff1d6, DAY.sun);
  sun.name = 'sun';
  sun.position.set(-220, 90, 140);
  group.add(sun);
  group.add(sun.target);

  const rim = new THREE.DirectionalLight(0x2a6f7a, DAY.rim);
  rim.name = 'rim-fill';
  rim.position.set(120, -60, -120);
  group.add(rim);

  const ambient = new THREE.AmbientLight(DAY.ambientColor.clone(), DAY.ambient);
  group.add(ambient);

  // A small emissive disc marking where the Sun is, so the Day/Eclipse toggle
  // has something visible to switch off.
  const sunDisc = new THREE.Mesh(
    new THREE.SphereGeometry(9, 24, 16),
    new THREE.MeshBasicMaterial({ color: 0xfff6e0, transparent: true, opacity: 0.95 })
  );
  sunDisc.position.copy(sun.position).normalize().multiplyScalar(760);
  group.add(sunDisc);

  const sunGlow = new THREE.Mesh(
    new THREE.SphereGeometry(26, 24, 16),
    new THREE.MeshBasicMaterial({
      color: 0xffd9a0, transparent: true, opacity: 0.22,
      blending: THREE.AdditiveBlending, depthWrite: false,
    })
  );
  sunDisc.add(sunGlow);

  // ====================================================================
  // 2/3. POINT + SPOT lights, mounted on the station (filled in by
  //      attachToStation once the station scene graph exists).
  // ====================================================================
  const pointLights = [];
  const spotLights = [];
  const beams = [];
  let searchPivot = null;

  /**
   * Wire the station-mounted lights onto the anchors that `station.js` built.
   * They are parented into the station's own hierarchy, so they translate and
   * rotate with it for free.
   */
  function attachToStation(station) {
    const m = station.lightMounts;

    // ---- POINT: docking-bay lamps ----
    for (const { anchor, color } of m.dockLamps) {
      const lamp = new THREE.PointLight(color, 130, 34, 2);
      lamp.name = 'dock-lamp';
      anchor.add(lamp);
      pointLights.push(lamp);
    }

    // ---- POINT: habitat-ring window glow ----
    for (const { anchor, color } of m.windowLamps) {
      const lamp = new THREE.PointLight(color, 210, 48, 2);
      lamp.name = 'window-lamp';
      anchor.add(lamp);
      pointLights.push(lamp);
    }

    // ---- SPOT: docking-guidance beams ----
    for (const { mount, target, color } of m.guidanceMounts) {
      const spot = new THREE.SpotLight(color, 900, 34, 0.22, 0.55, 2);
      spot.name = 'docking-guidance';
      spot.position.set(0, 0, 0);
      spot.target = target;
      mount.add(spot);
      spotLights.push(spot);
      // The visible cone is kept much shorter than the light's own throw:
      // scaled to the actual approach lane it lights, it reads as a beam
      // rather than a sheet across the whole scene.
      beams.push(addBeam(mount, 14, 0.22, color, 0.34));
    }

    // ---- SPOT: rotating searchlight on the upper comm tower ----
    searchPivot = m.searchlightPivot;
    const head = new THREE.Object3D();
    head.rotation.x = -0.42;                 // tilt the beam down and outward
    searchPivot.add(head);

    const searchTarget = new THREE.Object3D();
    searchTarget.position.set(0, 0, -80);    // straight down the head's -Z
    head.add(searchTarget);

    const searchlight = new THREE.SpotLight(0xdfefff, 4200, 120, 0.23, 0.45, 2);
    searchlight.name = 'searchlight';
    searchlight.target = searchTarget;
    head.add(searchlight);
    spotLights.push(searchlight);
    beams.push(addBeam(head, 48, 0.23, 0xbcdcff, 0.22));
  }

  /**
   * Translucent additive cone so a spotlight's beam is visible in vacuum.
   * The cone's apex is placed at the mount's origin, opening along local -Z
   * (which is the direction a Three.js spotlight points).
   */
  function addBeam(parent, length, angle, colorHex, opacity) {
    const radius = Math.tan(angle) * length;
    const geo = new THREE.ConeGeometry(radius, length, 28, 1, true);

    // Fade the cone out along its length with a vertex-colour ramp: bright at
    // the apex, black at the open end. Under additive blending black is
    // invisible, so the beam dissolves instead of ending in a hard edge.
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const t = (pos.getY(i) + length / 2) / length;   // 0 at base, 1 at apex
      const f = Math.pow(t, 1.6);
      colors[i * 3] = f; colors[i * 3 + 1] = f; colors[i * 3 + 2] = f;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      vertexColors: true,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cone = new THREE.Mesh(geo, mat);
    cone.name = 'light-beam';
    // ConeGeometry has its apex at +Y and opens toward -Y. Rotating +90 deg
    // about X maps +Y -> +Z, so the cone opens along -Z (a Three.js spotlight's
    // own direction); the z offset then slides the apex onto the mount origin.
    cone.rotation.x = Math.PI / 2;
    cone.position.z = -length / 2;
    cone.userData.baseOpacity = opacity;
    parent.add(cone);
    return cone;
  }

  // ====================================================================
  // Day / Eclipse toggle + station-lamp master switch
  // ====================================================================
  let eclipseTarget = 0;   // 0 = day, 1 = eclipse
  let eclipseBlend = 0;
  let settledAt = 0;       // used to fire onLightingSettled exactly once
  let stationLightsOn = true;
  let searchAngle = 0;

  function setEclipse(on) {
    eclipseTarget = on ? 1 : 0;
    settledAt = 0;
  }

  function setStationLights(on) {
    stationLightsOn = on;
    for (const l of pointLights) l.visible = on;
    for (const l of spotLights) l.visible = on;
    for (const b of beams) b.visible = on;
  }

  function update(dt) {
    // ---- Smooth Day <-> Eclipse crossfade ----
    if (eclipseBlend !== eclipseTarget) {
      const step = dt * 1.1;
      eclipseBlend = eclipseTarget > eclipseBlend
        ? Math.min(eclipseTarget, eclipseBlend + step)
        : Math.max(eclipseTarget, eclipseBlend - step);

      const t = eclipseBlend;
      sun.intensity = THREE.MathUtils.lerp(DAY.sun, ECLIPSE.sun, t);
      rim.intensity = THREE.MathUtils.lerp(DAY.rim, ECLIPSE.rim, t);
      ambient.intensity = THREE.MathUtils.lerp(DAY.ambient, ECLIPSE.ambient, t);
      ambient.color.copy(DAY.ambientColor).lerp(ECLIPSE.ambientColor, t);
      sunDisc.material.opacity = THREE.MathUtils.lerp(0.95, 0.0, t);
      sunGlow.material.opacity = THREE.MathUtils.lerp(0.22, 0.0, t);
      sunDisc.visible = sunDisc.material.opacity > 0.01;

      // The beams read much more strongly against a dark sky.
      for (const b of beams) {
        b.material.opacity = b.userData.baseOpacity * THREE.MathUtils.lerp(1.0, 2.1, t);
      }

      if (eclipseBlend === eclipseTarget && settledAt === 0) {
        settledAt = 1;
        if (onLightingSettled) onLightingSettled();
      }
    }

    // ---- Sweep the searchlight ----
    if (searchPivot && stationLightsOn) {
      searchAngle += dt * 0.55;
      searchPivot.rotation.y = searchAngle;
    }
  }

  return {
    group,
    sun,
    rim,
    ambient,
    attachToStation,
    setEclipse,
    setStationLights,
    update,
    get eclipse() { return eclipseTarget === 1; },
    get stationLightsOn() { return stationLightsOn; },
    get counts() {
      return { directional: 2, point: pointLights.length, spot: spotLights.length };
    },
  };
}
