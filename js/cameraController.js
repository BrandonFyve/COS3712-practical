import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

/**
 * Unified camera controller with three view modes and smooth transitions:
 *
 *   'orbit' — External orbit view. OrbitControls with damping; drag to rotate
 *             around the station, scroll to zoom.
 *   'fly'   — Free-fly camera. W/S forward-back, A/D strafe, Q/E down-up,
 *             drag to look, Shift to boost, scroll / +/- to zoom (dolly).
 *   'dock'  — First-person docking-bay view. The camera rides a docking collar
 *             on the (rotating) station; drag to look around the bay.
 *
 * Switching modes lerps the camera position + orientation over ~0.6s so there
 * are no hard cuts (smooth camera movement requirement).
 */
export class CameraController {
  constructor(camera, domElement, { target = new THREE.Vector3(0, 0, 0), dockingAnchors = [] } = {}) {
    this.camera = camera;
    this.dom = domElement;
    this.target = target.clone();
    this.dockingAnchors = dockingAnchors;
    this.dockIndex = 0;

    this.mode = 'orbit';

    // ---- Orbit mode ----
    this.orbit = new OrbitControls(camera, domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.06;
    this.orbit.minDistance = 18;
    this.orbit.maxDistance = 420;
    this.orbit.target.copy(this.target);
    this.orbitHome = new THREE.Vector3(70, 38, 96);

    // ---- Free-fly state ----
    this.yaw = 0;
    this.pitch = 0;
    this.flySpeed = 26;          // units / second
    this.boost = 1;
    this.keys = Object.create(null);
    this.velocity = new THREE.Vector3();     // smoothed
    this.targetVel = new THREE.Vector3();    // desired from keys (camera space)

    // ---- Docking look-around offset ----
    this.dockYaw = 0;
    this.dockPitch = 0;

    // ---- Pointer drag (shared by fly + dock) ----
    this.dragging = false;
    this.lastX = 0;
    this.lastY = 0;
    this.lookSpeed = 0.0026;

    // ---- Mode transition tween ----
    this.transition = null;

    this._bind();
    this.setMode('orbit', true);
  }

  // ------------------------------------------------------------------
  // Event wiring
  // ------------------------------------------------------------------
  _bind() {
    this._onKeyDown = (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = true;
      if (k === 'shift') this.boost = 3;
    };
    this._onKeyUp = (e) => {
      const k = e.key.toLowerCase();
      this.keys[k] = false;
      if (k === 'shift') this.boost = 1;
    };

    this._onPointerDown = (e) => {
      if (this.mode === 'orbit') return; // OrbitControls owns the drag
      this.dragging = true;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      this.dom.style.cursor = 'grabbing';
    };
    this._onPointerMove = (e) => {
      if (!this.dragging || this.mode === 'orbit') return;
      const dx = e.clientX - this.lastX;
      const dy = e.clientY - this.lastY;
      this.lastX = e.clientX;
      this.lastY = e.clientY;
      if (this.mode === 'fly') {
        this.yaw -= dx * this.lookSpeed;
        this.pitch -= dy * this.lookSpeed;
        this.pitch = THREE.MathUtils.clamp(this.pitch, -1.45, 1.45);
      } else if (this.mode === 'dock') {
        this.dockYaw -= dx * this.lookSpeed;
        this.dockPitch -= dy * this.lookSpeed;
        this.dockYaw = THREE.MathUtils.clamp(this.dockYaw, -1.2, 1.2);
        this.dockPitch = THREE.MathUtils.clamp(this.dockPitch, -0.9, 0.9);
      }
    };
    this._onPointerUp = () => {
      this.dragging = false;
      this.dom.style.cursor = this.mode === 'orbit' ? 'grab' : 'crosshair';
    };

    this._onWheel = (e) => {
      if (this.mode === 'orbit') return; // OrbitControls handles zoom
      e.preventDefault();
      this._dolly(e.deltaY > 0 ? 1 : -1);
    };

    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    this.dom.addEventListener('pointerdown', this._onPointerDown);
    window.addEventListener('pointermove', this._onPointerMove);
    window.addEventListener('pointerup', this._onPointerUp);
    this.dom.addEventListener('wheel', this._onWheel, { passive: false });
  }

  dispose() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    this.dom.removeEventListener('pointerdown', this._onPointerDown);
    window.removeEventListener('pointermove', this._onPointerMove);
    window.removeEventListener('pointerup', this._onPointerUp);
    this.dom.removeEventListener('wheel', this._onWheel);
    this.orbit.dispose();
  }

  // ------------------------------------------------------------------
  // Mode switching (with smooth tween)
  // ------------------------------------------------------------------
  setMode(mode, instant = false) {
    if (mode === 'dock' && this.dockingAnchors.length === 0) return;

    // Compute the destination pose for the new mode.
    const toPos = new THREE.Vector3();
    const toQuat = new THREE.Quaternion();

    if (mode === 'orbit') {
      toPos.copy(this.orbitHome);
      const m = new THREE.Matrix4().lookAt(toPos, this.target, new THREE.Vector3(0, 1, 0));
      toQuat.setFromRotationMatrix(m);
    } else if (mode === 'fly') {
      // Keep the current pose so flying continues from where you are.
      toPos.copy(this.camera.position);
      toQuat.copy(this.camera.quaternion);
    } else if (mode === 'dock') {
      // Advance through the docking bays on each entry, then snapshot its pose.
      this.dockIndex = (this.dockIndex + (this.mode === 'dock' ? 1 : 0)) % this.dockingAnchors.length;
      const anchor = this.dockingAnchors[this.dockIndex];
      anchor.getWorldPosition(toPos);
      anchor.getWorldQuaternion(toQuat);
      this.dockYaw = 0;
      this.dockPitch = 0;
    }

    // OrbitControls must be inactive except in orbit mode.
    this.orbit.enabled = mode === 'orbit';
    this.dom.style.cursor = mode === 'orbit' ? 'grab' : 'crosshair';

    const prevMode = this.mode;
    this.mode = mode;

    const finalize = () => {
      if (mode === 'fly') {
        // Derive yaw/pitch from the settled orientation.
        const e = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
        this.yaw = e.y;
        this.pitch = e.x;
        this.velocity.set(0, 0, 0);
      } else if (mode === 'orbit') {
        this.orbit.target.copy(this.target);
        this.orbit.update();
      }
    };

    // Re-entering the same mode is an instant no-op, except 'dock' which tours
    // to the next bay and should still glide there.
    if (instant || (prevMode === mode && mode !== 'dock')) {
      this.camera.position.copy(toPos);
      this.camera.quaternion.copy(toQuat);
      finalize();
      this.transition = null;
      return;
    }

    this.transition = {
      t: 0,
      dur: 0.6,
      fromPos: this.camera.position.clone(),
      fromQuat: this.camera.quaternion.clone(),
      toPos,
      toQuat,
      finalize,
    };
  }

  // ------------------------------------------------------------------
  // Per-frame update
  // ------------------------------------------------------------------
  update(dt) {
    // Smooth transition between modes takes priority.
    if (this.transition) {
      const tr = this.transition;
      tr.t += dt;
      const a = THREE.MathUtils.smoothstep(tr.t / tr.dur, 0, 1);
      this.camera.position.lerpVectors(tr.fromPos, tr.toPos, a);
      this.camera.quaternion.copy(tr.fromQuat).slerp(tr.toQuat, a);
      if (tr.t >= tr.dur) {
        this.camera.position.copy(tr.toPos);
        this.camera.quaternion.copy(tr.toQuat);
        tr.finalize();
        this.transition = null;
      }
      return;
    }

    if (this.mode === 'orbit') {
      this.orbit.update();
    } else if (this.mode === 'fly') {
      this._updateFly(dt);
    } else if (this.mode === 'dock') {
      this._updateDock();
    }
  }

  _updateFly(dt) {
    // Orientation from yaw/pitch.
    const quat = new THREE.Quaternion().setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, 'YXZ'));
    this.camera.quaternion.copy(quat);

    // Desired velocity in camera space from the movement keys.
    const tv = this.targetVel.set(0, 0, 0);
    if (this.keys['w']) tv.z -= 1;
    if (this.keys['s']) tv.z += 1;
    if (this.keys['a']) tv.x -= 1;
    if (this.keys['d']) tv.x += 1;
    if (this.keys['e']) tv.y += 1;
    if (this.keys['q']) tv.y -= 1;
    if (tv.lengthSq() > 0) tv.normalize().multiplyScalar(this.flySpeed * this.boost);

    // Smooth the velocity (ease-in/out), then move along the camera basis.
    this.velocity.lerp(tv, 1 - Math.pow(0.0015, dt));
    const move = this.velocity.clone().multiplyScalar(dt).applyQuaternion(quat);
    this.camera.position.add(move);

    // Keyboard zoom (dolly forward/back) with +/-, continuous while held.
    if (this.keys['+'] || this.keys['=']) this._dolly(-1, 24 * dt);
    if (this.keys['-'] || this.keys['_']) this._dolly(1, 24 * dt);
  }

  _updateDock() {
    const anchor = this.dockingAnchors[this.dockIndex];
    // Ride the docking collar (it moves as the station rotates).
    anchor.getWorldPosition(this.camera.position);
    const base = new THREE.Quaternion();
    anchor.getWorldQuaternion(base);
    // Apply the drag look-around offset on top of the anchor orientation.
    const look = new THREE.Quaternion().setFromEuler(
      new THREE.Euler(this.dockPitch, this.dockYaw, 0, 'YXZ')
    );
    this.camera.quaternion.copy(base).multiply(look);
  }

  /** Move the camera forward/back along its view direction (fly + dock zoom). */
  _dolly(dir, amount = 4) {
    if (this.mode === 'dock') {
      // No translation in dock; nudge FOV instead for a zoom feel.
      this.camera.fov = THREE.MathUtils.clamp(this.camera.fov + dir * 2, 25, 75);
      this.camera.updateProjectionMatrix();
      return;
    }
    const forward = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this.camera.position.addScaledVector(forward, -dir * amount);
  }

  /** Human-readable label for the HUD. */
  get label() {
    if (this.mode === 'orbit') return 'Orbit';
    if (this.mode === 'fly') return 'Free-fly';
    return `Docking Bay ${this.dockIndex + 1}`;
  }
}
