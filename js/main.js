import * as THREE from 'three';
import { buildEnvironment } from './environment.js';
import { buildLighting } from './lighting.js';
import { buildStation } from './station.js';
import { buildFleet } from './spacecraft.js';
import { CameraController } from './cameraController.js';
import { setupHUD } from './ui.js';
import { setEnvMap } from './shading.js';

/**
 * Entry point. Sets up the renderer, scene, and camera; builds the world
 * (environment + lighting + station + fleet); captures the environment cube
 * map; wires the camera controller and HUD; then runs the render loop. All
 * animation is delta-time based so it is smooth and frame-rate independent.
 */
function init() {
  // ---- Renderer ----
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Filmic tone mapping keeps the bright specular highlights and the emissive
  // beacons from clipping now that the scene carries eleven lights.
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  document.body.appendChild(renderer.domElement);

  // ---- Scene ----
  const scene = new THREE.Scene();

  // ---- Camera (perspective projection — simulates depth in space) ----
  const camera = new THREE.PerspectiveCamera(
    55,                                   // field of view
    window.innerWidth / window.innerHeight,
    0.1,                                  // near
    3000                                  // far
  );
  camera.position.set(70, 38, 96);

  // ---- World ----
  const environment = buildEnvironment(scene);
  const lighting = buildLighting(scene, {
    // The planet's own illumination changes with the Day/Eclipse toggle, so the
    // reflections have to be re-shot once the crossfade settles.
    onLightingSettled: () => captureEnvironment(),
  });
  const station = buildStation(scene);
  const fleet = buildFleet(scene);
  lighting.attachToStation(station);

  // ====================================================================
  // ENVIRONMENT MAPPING — capture the surroundings into a cube map
  // ====================================================================
  // A CubeCamera at the station's centre shoots the six faces of the world
  // *without* the station and fleet in shot, so the reflective hull surfaces
  // mirror the planet, its ring, the starfield and the Sun rather than their
  // own interiors. Three.js disables tone mapping and writes linear values when
  // rendering into a render target, which is exactly what the custom shader in
  // `shading.js` wants to sample.
  const cubeTarget = new THREE.WebGLCubeRenderTarget(256, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
  });
  const cubeCamera = new THREE.CubeCamera(1, 2200, cubeTarget);
  scene.add(cubeCamera);

  function captureEnvironment() {
    const hidden = [station.group, fleet.group];
    const wasVisible = hidden.map((o) => o.visible);
    hidden.forEach((o) => { o.visible = false; });
    cubeCamera.update(renderer, scene);
    hidden.forEach((o, i) => { o.visible = wasVisible[i]; });
  }

  captureEnvironment();
  setEnvMap(cubeTarget.texture);

  // ---- Camera controller (orbit / fly / dock) ----
  const controller = new CameraController(camera, renderer.domElement, {
    target: new THREE.Vector3(0, 0, 0),
    dockingAnchors: station.dockingAnchors,
  });

  // ---- HUD ----
  setupHUD({ controller, fleet, lighting });

  // ---- Resize handling ----
  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });

  // ---- Render loop ----
  // Manual delta timing (frame-rate independent; clamps big gaps on tab switch).
  let prev = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - prev) / 1000, 0.1);
    prev = now;
    environment.update(dt);
    lighting.update(dt);
    station.update(dt, fleet.paused);
    fleet.update(dt);
    controller.update(dt);
    renderer.render(scene, camera);
  });

  // ---- Hide the loading splash ----
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList.add('hidden');
    setTimeout(() => loading.remove(), 700);
  }
}

init();
