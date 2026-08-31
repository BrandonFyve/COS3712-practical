import * as THREE from 'three';
import { buildEnvironment } from './environment.js';
import { buildStation } from './station.js';
import { buildFleet } from './spacecraft.js';
import { CameraController } from './cameraController.js';
import { setupHUD } from './ui.js';

/**
 * Entry point. Sets up the renderer, scene, and camera; builds the world
 * (environment + station + fleet); wires the camera controller and HUD; then
 * runs the render loop. All animation is delta-time based so it is smooth and
 * frame-rate independent.
 */
function init() {
  // ---- Renderer ----
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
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
  const station = buildStation(scene);
  const fleet = buildFleet(scene);

  // ---- Camera controller (orbit / fly / dock) ----
  const controller = new CameraController(camera, renderer.domElement, {
    target: new THREE.Vector3(0, 0, 0),
    dockingAnchors: station.dockingAnchors,
  });

  // ---- HUD ----
  setupHUD({ controller, fleet });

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
