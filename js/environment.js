import * as THREE from 'three';

/**
 * Builds the space environment surrounding the station:
 *   - a banded gas-giant planet (procedural canvas texture)
 *   - a thin planetary ring
 *   - a procedural starfield (THREE.Points)
 *   - the "Sun" directional light + a soft ambient fill
 *
 * Returns the objects/handles main.js needs for the render loop.
 *
 * Note (scope): textures/lighting here exist only to make Part 1 look like a
 * coherent scene. The Part-2 lighting/shading/mapping deliverables (multiple
 * light types, Flat/Gouraud/Phong toggles, normal & environment maps) are NOT
 * implemented in this submission.
 */
export function buildEnvironment(scene) {
  const group = new THREE.Group();
  group.name = 'environment';
  scene.add(group);

  // ---- Deep-space background colour + fog for depth ----
  scene.background = new THREE.Color(0x05070d);

  // ---- Sun: directional light (simulates a distant star) ----
  const sun = new THREE.DirectionalLight(0xfff1d6, 2.4);
  sun.position.set(-220, 90, 140);
  scene.add(sun);
  scene.add(new THREE.AmbientLight(0x35506b, 0.55));
  // A faint teal rim fill from "below" so silhouettes read against space.
  const rim = new THREE.DirectionalLight(0x2a6f7a, 0.5);
  rim.position.set(120, -60, -120);
  scene.add(rim);

  // ---- Gas-giant planet ----
  const planetTexture = makeGasGiantTexture();
  const planetGeo = new THREE.SphereGeometry(120, 64, 64);
  const planetMat = new THREE.MeshStandardMaterial({
    map: planetTexture,
    roughness: 1.0,
    metalness: 0.0,
  });
  const planet = new THREE.Mesh(planetGeo, planetMat);
  planet.name = 'planet';
  // Park the planet off to one side so the station clearly "orbits" near it.
  planet.position.set(-210, -40, -160);
  planet.rotation.z = THREE.MathUtils.degToRad(12); // slight axial tilt
  group.add(planet);

  // Subtle glow shell around the planet (back-side additive sphere).
  const glowGeo = new THREE.SphereGeometry(128, 48, 48);
  const glowMat = new THREE.MeshBasicMaterial({
    color: 0x3fa6b8,
    transparent: true,
    opacity: 0.08,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const glow = new THREE.Mesh(glowGeo, glowMat);
  planet.add(glow);

  // ---- Planetary ring ----
  const ring = makePlanetRing(140, 210);
  ring.rotation.x = THREE.MathUtils.degToRad(74);
  ring.rotation.y = THREE.MathUtils.degToRad(10);
  planet.add(ring); // child of planet so it tilts/rotates with it

  // ---- Starfield ----
  const stars = makeStarfield(2600, 900);
  scene.add(stars);

  // Update hook: gentle planet spin + slow star drift for life.
  function update(dt) {
    planet.rotation.y += dt * 0.012;
    stars.rotation.y += dt * 0.0015;
  }

  return { group, planet, ring, stars, sun, update };
}

/**
 * Generates a banded gas-giant texture on a 2D canvas (teal/gold palette),
 * with turbulence so the bands waver instead of being perfectly straight.
 */
function makeGasGiantTexture() {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Base vertical gradient (pole -> equator -> pole).
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0.0, '#0c2230');
  base.addColorStop(0.5, '#14424a');
  base.addColorStop(1.0, '#0c2230');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // Horizontal bands with per-row turbulence.
  const palette = ['#1d5e63', '#2d8f86', '#e8b765', '#c98a3e', '#0f3a44', '#3fb7a6'];
  const bandCount = 26;
  for (let i = 0; i < bandCount; i++) {
    const cy = (i + 0.5) * (h / bandCount);
    const thickness = (h / bandCount) * (0.55 + Math.random() * 0.9);
    const color = palette[i % palette.length];
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.35 + Math.random() * 0.35;

    ctx.beginPath();
    ctx.moveTo(0, cy);
    const amp = 4 + Math.random() * 10;
    const freq = 1 + Math.random() * 3;
    const phase = Math.random() * Math.PI * 2;
    for (let x = 0; x <= w; x += 8) {
      const y = cy + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp;
      ctx.lineTo(x, y);
    }
    for (let x = w; x >= 0; x -= 8) {
      const y = cy + thickness + Math.sin((x / w) * Math.PI * 2 * freq + phase) * amp;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // A "great spot" storm for character.
  const spot = ctx.createRadialGradient(720, 300, 8, 720, 300, 70);
  spot.addColorStop(0, 'rgba(232,150,80,0.9)');
  spot.addColorStop(1, 'rgba(232,150,80,0)');
  ctx.fillStyle = spot;
  ctx.beginPath();
  ctx.ellipse(720, 300, 70, 34, 0, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Flat ring geometry with a soft radial alpha gradient texture. */
function makePlanetRing(inner, outer) {
  const geo = new THREE.RingGeometry(inner, outer, 128, 1);

  // Remap UVs so the gradient runs across the ring's radius.
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  const v3 = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v3.fromBufferAttribute(pos, i);
    const r = v3.length();
    const t = (r - inner) / (outer - inner);
    uv.setXY(i, t, 0.5);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 4;
  const ctx = canvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.0, 'rgba(120,160,170,0)');
  grad.addColorStop(0.15, 'rgba(180,200,190,0.5)');
  grad.addColorStop(0.35, 'rgba(230,200,150,0.75)');
  grad.addColorStop(0.55, 'rgba(120,170,175,0.35)');
  grad.addColorStop(0.75, 'rgba(220,210,170,0.7)');
  grad.addColorStop(1.0, 'rgba(120,160,170,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 4);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;

  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    side: THREE.DoubleSide,
    transparent: true,
    depthWrite: false,
  });
  const ring = new THREE.Mesh(geo, mat);
  ring.name = 'planet-ring';
  return ring;
}

/** Procedural starfield: points on a large sphere shell, varied size/colour. */
function makeStarfield(count, radius) {
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const color = new THREE.Color();

  for (let i = 0; i < count; i++) {
    // Even-ish spherical distribution.
    const u = Math.random();
    const v = Math.random();
    const theta = u * Math.PI * 2;
    const phi = Math.acos(2 * v - 1);
    const r = radius * (0.85 + Math.random() * 0.15);
    const x = r * Math.sin(phi) * Math.cos(theta);
    const y = r * Math.cos(phi);
    const z = r * Math.sin(phi) * Math.sin(theta);
    positions.set([x, y, z], i * 3);

    // Mostly white-blue with occasional warm stars.
    const warm = Math.random() < 0.15;
    color.setHSL(warm ? 0.09 : 0.58, warm ? 0.5 : 0.25, 0.6 + Math.random() * 0.35);
    colors.set([color.r, color.g, color.b], i * 3);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

  const mat = new THREE.PointsMaterial({
    size: 1.6,
    sizeAttenuation: true,
    vertexColors: true,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });

  const stars = new THREE.Points(geo, mat);
  stars.name = 'starfield';
  return stars;
}
