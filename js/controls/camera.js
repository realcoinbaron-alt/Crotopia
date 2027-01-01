import * as THREE from "three";

/**
 * Mobile-first touch & desktop mouse orbit/pan camera with smooth inertia.
 * - 1-finger drag / left-mouse drag: screen-relative pan along XZ plane
 * - 2-finger pinch / mouse wheel: smooth zoom
 * - 2-finger twist / right-mouse drag (or Shift+drag): smooth yaw/pitch rotation
 * - Clean tap vs. drag detection for building selection
 */
export function createCameraController(camera, domElement, { onTap, onZoomOutThreshold, onZoomInThreshold, getMaxDistance } = {}) {
  // Shift the portrait city down slightly to clear the quest card and resource bar.
  const portrait = window.innerHeight > window.innerWidth;
  const target = new THREE.Vector3(portrait ? -0.85 : 0, 1.4, portrait ? 0.85 : 3.2);
  let yaw = 0.35;      // Radians around Y axis
  let pitch = 0.72;    // Radians from horizontal (0.42..1.25)
  let MAX_DIST = 130;
  const updateMaxDistance = () => { MAX_DIST = getMaxDistance ? getMaxDistance() : 130; };
  let distance = window.innerHeight > window.innerWidth ? 56 : 49;   // Distance from target (15..68)

  // Inertia velocities
  let velX = 0;
  let velZ = 0;
  let velYaw = 0;
  let velPitch = 0;
  let velDist = 0;

  const MIN_PITCH = 0.42;
  const MAX_PITCH = 1.26;
  const MIN_DIST = 15;
  let glide = null; // { x, z, dist }
  let lastZoomTriggerAt = 0;
  const PAN_LIMIT = 115;
  const DAMPING = 7.5;
  const TAP_SLOP_PX = 10;

  // Active pointer tracking (supports multi-touch via Pointer Events)
  const pointers = new Map();
  let gesture = null; // { mode: 'pan' | 'rotate' | 'pinch', ... }
  let tapCandidate = null;

  function clampState() {
    updateMaxDistance();
    pitch = THREE.MathUtils.clamp(pitch, MIN_PITCH, MAX_PITCH);
    distance = THREE.MathUtils.clamp(distance, MIN_DIST, MAX_DIST);
    target.x = THREE.MathUtils.clamp(target.x, -PAN_LIMIT, PAN_LIMIT);
    target.z = THREE.MathUtils.clamp(target.z, -PAN_LIMIT, PAN_LIMIT);
  }

  /**
   * Moves target along screen-relative horizontal axes (so dragging right always pulls
   * the island right on screen regardless of camera yaw).
   */
  function applyScreenPan(dxPx, dyPx, trackVelocity = true) {
    const scale = (distance / Math.max(domElement.clientHeight, 400)) * 1.15;
    // Camera sits at offset (sin(yaw)*cos(pitch), sin(pitch), cos(yaw)*cos(pitch)) * distance
    // Right vector in world XZ: (cos(yaw), 0, -sin(yaw))
    // Screen-up forward vector in world XZ: (-sin(yaw), 0, -cos(yaw))
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);

    const moveRight = -dxPx * scale;
    const moveForward = dyPx * scale; // Dragging down moves camera target toward camera

    const wx = moveRight * cosY - moveForward * sinY;
    const wz = -moveRight * sinY - moveForward * cosY;

    target.x += wx;
    target.z += wz;
    clampState();

    if (trackVelocity) {
      velX = wx * 18;
      velZ = wz * 18;
    }
  }

  function getTwoPointers() {
    const vals = Array.from(pointers.values());
    return [vals[0], vals[1]];
  }

  function onPointerDown(e) {
    // Ignore clicks on UI overlays
    if (e.target !== domElement) return;

    domElement.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });

    // Stop residual inertia & glide immediately on touch
    velX = velZ = velYaw = velPitch = velDist = 0;
    glide = null;

    if (pointers.size === 1) {
      const isRotate = e.button === 2 || (e.button === 0 && e.shiftKey);
      gesture = {
        mode: isRotate ? "rotate" : "pan",
        lastX: e.clientX,
        lastY: e.clientY,
      };
      tapCandidate =
        e.button === 0 || e.pointerType === "touch"
          ? {
              pointerId: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              moved: false,
            }
          : null;
    } else if (pointers.size === 2) {
      tapCandidate = null;
      const [p1, p2] = getTwoPointers();
      gesture = {
        mode: "pinch",
        lastDist: Math.hypot(p2.x - p1.x, p2.y - p1.y),
        lastAngle: Math.atan2(p2.y - p1.y, p2.x - p1.x),
        lastMidX: (p1.x + p2.x) * 0.5,
        lastMidY: (p1.y + p2.y) * 0.5,
      };
    }
  }

  function onPointerMove(e) {
    if (!pointers.has(e.pointerId)) return;
    const p = pointers.get(e.pointerId);
    p.x = e.clientX;
    p.y = e.clientY;

    if (tapCandidate && tapCandidate.pointerId === e.pointerId) {
      if (Math.hypot(e.clientX - tapCandidate.startX, e.clientY - tapCandidate.startY) > TAP_SLOP_PX) {
        tapCandidate.moved = true;
      }
    }

    if (pointers.size === 1 && gesture) {
      const dx = e.clientX - gesture.lastX;
      const dy = e.clientY - gesture.lastY;
      gesture.lastX = e.clientX;
      gesture.lastY = e.clientY;

      if (gesture.mode === "pan") {
        applyScreenPan(dx, dy, true);
      } else if (gesture.mode === "rotate") {
        const dYaw = -dx * 0.0065;
        const dPitch = dy * 0.0055;
        yaw += dYaw;
        pitch += dPitch;
        velYaw = dYaw * 16;
        velPitch = dPitch * 16;
        clampState();
      }
    } else if (pointers.size === 2 && gesture?.mode === "pinch") {
      const [p1, p2] = getTwoPointers();
      const curDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      const curAngle = Math.atan2(p2.y - p1.y, p2.x - p1.x);
      const midX = (p1.x + p2.x) * 0.5;
      const midY = (p1.y + p2.y) * 0.5;

      // Pinch zoom (+ smooth view-switch threshold triggers)
      if (gesture.lastDist > 5) {
        const ratio = gesture.lastDist / Math.max(curDist, 5);
        const rawNext = distance * ratio;
        const nowMs = Date.now();
        if (rawNext > MAX_DIST - 2 && ratio > 1.015 && nowMs - lastZoomTriggerAt > 1200) {
          lastZoomTriggerAt = nowMs;
          onZoomOutThreshold?.();
        } else if (rawNext < MIN_DIST + 4 && ratio < 0.985 && nowMs - lastZoomTriggerAt > 1200) {
          lastZoomTriggerAt = nowMs;
          onZoomInThreshold?.();
        }
        const nextDist = THREE.MathUtils.clamp(rawNext, MIN_DIST, MAX_DIST);
        velDist = (nextDist - distance) * 14;
        distance = nextDist;
      }

      // Two-finger twist rotate (unwrap angle around +/- PI)
      let dAngle = curAngle - gesture.lastAngle;
      while (dAngle > Math.PI) dAngle -= Math.PI * 2;
      while (dAngle < -Math.PI) dAngle += Math.PI * 2;
      yaw -= dAngle;
      velYaw = -dAngle * 14;

      // Gentle midpoint pan during pinch
      applyScreenPan(midX - gesture.lastMidX, midY - gesture.lastMidY, false);

      gesture.lastDist = curDist;
      gesture.lastAngle = curAngle;
      gesture.lastMidX = midX;
      gesture.lastMidY = midY;
      clampState();
    }
  }

  function onPointerUp(e) {
    if (!pointers.has(e.pointerId)) return;
    pointers.delete(e.pointerId);

    if (tapCandidate && tapCandidate.pointerId === e.pointerId) {
      if (!tapCandidate.moved && typeof onTap === "function") {
        onTap(e.clientX, e.clientY);
      }
      tapCandidate = null;
    }

    if (pointers.size === 1) {
      const [remaining] = Array.from(pointers.values());
      gesture = { mode: "pan", lastX: remaining.x, lastY: remaining.y };
    } else if (pointers.size === 0) {
      gesture = null;
    }
  }

  function onWheel(e) {
    e.preventDefault();
    glide = null;
    const dir = Math.sign(e.deltaY);
    const factor = 1 + dir * 0.11;
    const rawNext = distance * factor;
    const nowMs = Date.now();
    if (dir > 0 && rawNext >= MAX_DIST - 1 && nowMs - lastZoomTriggerAt > 1200) {
      lastZoomTriggerAt = nowMs;
      onZoomOutThreshold?.();
    } else if (dir < 0 && rawNext <= MIN_DIST + 3 && nowMs - lastZoomTriggerAt > 1200) {
      lastZoomTriggerAt = nowMs;
      onZoomInThreshold?.();
    }
    const nextDist = THREE.MathUtils.clamp(rawNext, MIN_DIST, MAX_DIST);
    velDist = (nextDist - distance) * 10;
    distance = nextDist;
    clampState();
  }

  function onContextMenu(e) {
    e.preventDefault();
  }

  domElement.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  window.addEventListener("pointercancel", onPointerUp);
  domElement.addEventListener("wheel", onWheel, { passive: false });
  domElement.addEventListener("contextmenu", onContextMenu);

  function update(dt) {
    if (glide && pointers.size === 0) {
      const k = 1 - Math.exp(-5.5 * dt);
      target.x = THREE.MathUtils.lerp(target.x, glide.x, k);
      target.z = THREE.MathUtils.lerp(target.z, glide.z, k);
      if (typeof glide.dist === "number") {
        distance = THREE.MathUtils.lerp(distance, glide.dist, k);
      }
      if (Math.hypot(target.x - glide.x, target.z - glide.z) < 0.2) glide = null;
      clampState();
    } else if (pointers.size === 0) {
      const decay = Math.exp(-DAMPING * dt);
      target.x += velX * dt;
      target.z += velZ * dt;
      yaw += velYaw * dt;
      pitch += velPitch * dt;
      distance += velDist * dt;

      velX *= decay;
      velZ *= decay;
      velYaw *= decay;
      velPitch *= decay;
      velDist *= decay;
      clampState();
    }

    const farBlend = THREE.MathUtils.clamp((distance - 100) / 160, 0, 1);
    const viewPitch = pitch + (Math.max(pitch, 1.18) - pitch) * farBlend;
    const horiz = Math.cos(viewPitch) * distance;
    camera.position.set(
      target.x + Math.sin(yaw) * horiz,
      target.y + Math.sin(viewPitch) * distance,
      target.z + Math.cos(yaw) * horiz
    );
    camera.lookAt(target);
  }

  function focusOn(pos) {
    if (!pos) return;
    target.x = THREE.MathUtils.clamp(pos.x, -PAN_LIMIT, PAN_LIMIT);
    target.z = THREE.MathUtils.clamp(pos.z, -PAN_LIMIT, PAN_LIMIT);
  }

  function dispose() {
    domElement.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    window.removeEventListener("pointercancel", onPointerUp);
    domElement.removeEventListener("wheel", onWheel);
    domElement.removeEventListener("contextmenu", onContextMenu);
  }

  // Set initial camera transform immediately
  update(0);

  function glideTo(pos, dist = 34) {
    updateMaxDistance();
    if (!pos) return;
    velX = velZ = velDist = 0;
    glide = {
      x: THREE.MathUtils.clamp(pos.x, -PAN_LIMIT, PAN_LIMIT),
      z: THREE.MathUtils.clamp(pos.z, -PAN_LIMIT, PAN_LIMIT),
      dist: THREE.MathUtils.clamp(dist, MIN_DIST, MAX_DIST),
    };
  }

  function setDistance(d) {
    updateMaxDistance();
    distance = THREE.MathUtils.clamp(d, MIN_DIST, MAX_DIST);
    velDist = 0;
  }

  return { update, focusOn, glideTo, setDistance, getDistance: () => distance, dispose };
}
