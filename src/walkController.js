import * as THREE from 'three';

/**
 * First-Person Walk-Around Controller & Interactive Animated Door System for Villa #45.
 *
 * Features:
 *  - Smooth WASD / Arrow-key walking + Shift brisk walk/run + subtle head-bob.
 *  - Pointer Lock FPS mouse-look (click canvas to lock, Esc to release) WITH seamless
 *    click-drag look fallback so mouse look always works even without pointer lock.
 *  - Multi-level floor elevation following: Main Floor, Porch steps, Wooden Deck,
 *    Garage step, Open-Riser Staircase up to Attic Loft (Y = 0 -> 2.68 m), Garden,
 *    and real-terrain Neighborhood elevation (`sampleY(x, z)`).
 *  - Smooth animated doors (hinged, sliding glass, and up-and-over overhead Garage door):
 *    open/close with [E], left-click on a door (works in both Walk & Orbit mode!),
 *    or optional walk-up auto-open ([F] toggle).
 */

const EYE_HEIGHT = 1.62;
const WALK_SPEED = 2.65;
const RUN_SPEED = 5.20;

export function createWalkAndDoorController({
  camera,
  domElement,
  controls,
  doors = [],
  HOUSE,
  NORTH,
  EXTERIOR,
  ROOM,
  GARDEN,
  getLotGroundY = null,
  getTerrainY = () => -0.35,
  isInputBlocked = () => false,
  onWalkModeChange = () => {},
  onAtticInteriorChange = () => {},
  onDoorMoved = () => {},
  onPromptChange = () => {},
}) {
  // Normalize door animation state
  const doorList = doors.map((d) => ({
    ...d,
    centerVec: new THREE.Vector3(...d.center),
    current: d.isOpen ? d.openVal : d.closedVal,
    radius: d.radius || 2.35,
    manualCloseUntil: 0,
  }));

  // Apply initial door transforms cleanly
  function applyDoorTransform(d) {
    if (!d.pivot) return;
    if (d.type === 'hinge') {
      d.pivot.rotation.y = d.current;
    } else if (d.type === 'slideX') {
      d.pivot.position.x = d.current;
    } else if (d.type === 'overhead') {
      const t = Math.max(0, Math.min(1, d.current));
      d.pivot.rotation.z = t * (Math.PI / 2);
      d.pivot.position.set(
        d.baseX - 1.05 * Math.pow(t, 0.85),
        d.baseY + 1.00 * Math.sin(t * Math.PI * 0.5),
        d.baseZ
      );
    }
  }
  doorList.forEach(applyDoorTransform);

  let active = false;
  let autoOpen = true;
  let yaw = Math.PI / 2; // Facing -X (West, toward Front Door #45!)
  let pitch = 0;
  let curFloorY = GARDEN.groundY;
  let bobPhase = 0;
  let inAttic = false;
  let activePromptDoor = null;
  let lastShadowUpdateTime = 0;

  const keys = { w: false, a: false, s: false, d: false, shift: false };
  const touchMove = { fwd: 0, right: 0, sprint: false };
  const euler = new THREE.Euler(0, 0, 0, 'YXZ');
  const fwd = new THREE.Vector3();
  const right = new THREE.Vector3();
  const moveVec = new THREE.Vector3();
  const lookDir = new THREE.Vector3();
  const toDoor = new THREE.Vector3();
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  // Collect all door leaf meshes for direct click raycasting
  const doorMeshes = [];
  const meshToDoor = new Map();
  doorList.forEach((d) => {
    if (!d.pivot) return;
    d.pivot.traverse((o) => {
      if (o.isMesh) {
        doorMeshes.push(o);
        meshToDoor.set(o, d);
      }
    });
  });

  function toggleDoor(door, forceState = null) {
    if (!door) return false;
    const next = forceState !== null ? !!forceState : !door.isOpen;
    if (next === door.isOpen) return false;
    door.isOpen = next;
    if (!next) {
      // Prevent auto-open from immediately re-opening a door the user just manually closed
      door.manualCloseUntil = performance.now() + 3500;
    }
    return true;
  }

  function findDoorById(id) {
    return doorList.find((d) => d.id === id) || null;
  }

  // Exact calibrated Attic Loft world offsets (matches houseBuilder.js!)
  const atticOffX = EXTERIOR ? EXTERIOR.ridgeX : -0.15;
  const atticOffZ = HOUSE.stairZ1 - ROOM.length;
  const stairXTop = 0.61;
  const stairXBot = 3.09;

  // Smooth multi-level floor height solver (Main Floor, Porch steps, Deck, Garage, Stairs, Attic, Garden, Neighborhood!)
  function computeFloorY(x, z, prevY) {
    // 1. Staircase ramp (Z: stairZ0..stairZ1, X: 0.61..3.09 -> climbs smoothly from 0.00 to HOUSE.loftY!)
    const inStairCorridor = z >= HOUSE.stairZ0 - 0.05 && z <= HOUSE.stairZ1 + 0.05 && x >= stairXTop - 0.12 && x <= stairXBot + 0.15;
    if (inStairCorridor) {
      const t = Math.max(0, Math.min(1, (stairXBot - x) / (stairXBot - stairXTop)));
      const stairY = t * HOUSE.loftY;
      if (Math.abs(stairY - prevY) < 0.95 || prevY > 1.35 || x > stairXBot - 0.8) {
        return stairY;
      }
    }

    // 2. Attic Loft Floor (Y = HOUSE.loftY = 2.66 m, centered on ridgeX = -0.15, Z = -0.51..+4.14!)
    if (prevY > 1.55) {
      if (x >= atticOffX - ROOM.halfW - 0.15 && x <= atticOffX + ROOM.halfW + 0.15 && z >= atticOffZ - 0.15 && z <= atticOffZ + ROOM.length + 0.15) {
        return HOUSE.loftY;
      }
      // Top stair landing right outside Attic door
      if (x >= atticOffX + 0.20 && x <= stairXTop + 0.22 && z >= HOUSE.stairZ0 - 0.08 && z <= HOUSE.stairZ1 + 0.08) {
        return HOUSE.loftY;
      }
    }

    // 3. Front Porch #45 (-0.01 m flush!) & 2 Mahogany Front Steps down to sloped walkway (-0.34 m)
    const pZ0 = EXTERIOR ? EXTERIOR.porchZ0 : -4.14;
    const pZ1 = EXTERIOR ? EXTERIOR.porchZ1 : -1.74;
    const pX0 = EXTERIOR ? EXTERIOR.xHouseE : 4.53;
    const pX1 = EXTERIOR ? EXTERIOR.porchX1 : 5.88;
    const lotY = getLotGroundY ? getLotGroundY(x, z) : GARDEN.groundY;
    if (z >= pZ0 - 0.05 && z <= pZ1 + 0.05) {
      if (x >= pX0 - 0.08 && x <= pX1 + 0.02) return -0.01;
      if (x > pX1 + 0.02 && x <= pX1 + 0.72) {
        const st = (x - (pX1 + 0.02)) / 0.70;
        return -0.01 * (1 - st) + lotY * st;
      }
    }

    // 4. Main House + Yellow Utility + Brick Sunroom + Tall 33 cm Stepped Wooden Deck
    const xSunW = NORTH ? NORTH.xSunW : -9.88;
    const zUtilN = NORTH ? NORTH.zUtilN : -9.86;
    const zSunS = NORTH ? NORTH.zSunS : -3.96;
    const zDeckS = NORTH ? NORTH.zDeckS : 0.70;
    const xHouseW = EXTERIOR ? EXTERIOR.xHouseW : -4.83;
    const zHouseS = EXTERIOR ? EXTERIOR.zHouseS : 7.56;
    if (x >= xSunW - 0.05 && x <= pX0 + 0.02 && z >= zUtilN - 0.05 && z <= zHouseS + 0.02) {
      if (x < xHouseW + 0.06 && z > zSunS + 0.02 && z <= zDeckS + 0.04) return -0.02;
      return 0.0;
    }
    // Wrap-around lower wooden step around Deck & Sunroom West/South edges (Y = -0.19 m!)
    if (x >= xSunW - 0.40 && x <= xHouseW + 0.02 && z >= (NORTH ? NORTH.zKitN : -7.81) && z <= zDeckS + 0.40) {
      if (x < xSunW - 0.02 || z > zDeckS + 0.02) return -0.19;
    }

    // 5. Attached Garage Floor (Y = -0.12 m, flush with top of sloped North Driveway!)
    const xGarW = EXTERIOR ? EXTERIOR.xGarW : -6.50;
    const xGarE = EXTERIOR ? EXTERIOR.xGarE : 0.80;
    const zGarN = EXTERIOR ? EXTERIOR.zGarN : -13.70;
    if (x >= xGarW - 0.05 && x <= xGarE + 0.05 && z >= zGarN - 0.05 && z < zUtilN) {
      return -0.12;
    }

    // 6. Villa #45 Sloped Garden Lot, Driveway & Mossy Front Walkway
    if (x >= GARDEN.xWest && x <= GARDEN.xEast && z >= GARDEN.zNorth && z <= GARDEN.zSouth) {
      return lotY;
    }

    // 7. Surrounding Neighborhood Real Terrain!
    return getTerrainY(x, z);
  }

  // Sync camera orientation from yaw & pitch
  function applyCameraLook() {
    euler.set(pitch, yaw, 0, 'YXZ');
    camera.quaternion.setFromEuler(euler);
  }

  function teleportTo(x, yFloor, z, lookAtX = null, lookAtY = null, lookAtZ = null) {
    curFloorY = yFloor;
    camera.position.set(x, curFloorY + EYE_HEIGHT, z);
    if (lookAtX !== null) {
      const dx = lookAtX - x;
      const dy = (lookAtY !== null ? lookAtY : curFloorY + 1.45) - (curFloorY + EYE_HEIGHT);
      const dz = lookAtZ - z;
      yaw = Math.atan2(-dx, -dz);
      pitch = Math.max(-1.35, Math.min(1.35, Math.atan2(dy, Math.hypot(dx, dz))));
    }
    applyCameraLook();
    const nowAttic = curFloorY > 1.75;
    if (nowAttic !== inAttic) {
      inAttic = nowAttic;
      onAtticInteriorChange(inAttic);
    }
  }

  function enterWalkMode(customSpawn = null) {
    if (active) return;
    active = true;
    controls.enabled = false;
    camera.fov = 66;
    camera.updateProjectionMatrix();

    if (customSpawn) {
      teleportTo(...customSpawn);
    } else {
      // Smart spawn: if camera is already inside Villa #45 (room preset!), start right there!
      const p = camera.position;
      const insideHouse =
        p.x > (NORTH ? NORTH.xSunW : -9.88) && p.x < (EXTERIOR ? EXTERIOR.xHouseE : 4.53) &&
        p.z > (EXTERIOR ? EXTERIOR.zGarN : -13.70) && p.z < (EXTERIOR ? EXTERIOR.zHouseS : 7.56) &&
        p.y > 0.1 && p.y < 5.5;
      if (insideHouse) {
        const startFloor = p.y > 2.4 ? HOUSE.loftY : (p.z < (NORTH ? NORTH.zUtilN : -9.86) ? -0.10 : 0.0);
        const dir = new THREE.Vector3();
        camera.getWorldDirection(dir);
        yaw = Math.atan2(-dir.x, -dir.z);
        pitch = Math.max(-1.2, Math.min(1.2, Math.asin(Math.max(-0.98, Math.min(0.98, dir.y)))));
        curFloorY = startFloor;
        camera.position.set(p.x, curFloorY + EYE_HEIGHT, p.z);
        applyCameraLook();
      } else {
        // Default hero walk spawn: standing on the sloped mossy stone walkway facing Front Porch #45!
        const spawnY = getLotGroundY ? getLotGroundY(8.1, -2.94) : GARDEN.groundY;
        teleportTo(8.1, spawnY, -2.94, 4.4, 1.25, -2.94);
      }
    }

    inAttic = curFloorY > 1.75;
    onWalkModeChange(true);
    onAtticInteriorChange(inAttic);
  }

  function exitWalkMode() {
    if (!active) return;
    active = false;
    keys.w = keys.a = keys.s = keys.d = keys.shift = false;
    touchMove.fwd = 0;
    touchMove.right = 0;
    touchMove.sprint = false;
    lookPointerId = null;
    if (document.pointerLockElement === domElement) {
      document.exitPointerLock();
    }
    // Hand camera seamlessly back to OrbitControls looking 3.5 m ahead
    camera.getWorldDirection(lookDir);
    controls.target.copy(camera.position).addScaledVector(lookDir, 3.5);
    controls.enabled = true;
    controls.update();
    activePromptDoor = null;
    onPromptChange(null);
    onWalkModeChange(false);
  }

  // ==================== INPUT LISTENERS ====================
  let lookPointerId = null;
  let downOnCanvas = false;
  let downX = 0;
  let downY = 0;
  let lastMouseX = 0;
  let lastMouseY = 0;

  domElement.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (active) {
      if (document.pointerLockElement === domElement) {
        // Already locked: left-click interacts with targeted door!
        if (activePromptDoor) toggleDoor(activePromptDoor);
        return;
      }
      // Track only one look finger/mouse pointer so left-thumb joystick can run simultaneously!
      if (lookPointerId !== null) return;
      lookPointerId = e.pointerId;
      downOnCanvas = true;
      downX = lastMouseX = e.clientX;
      downY = lastMouseY = e.clientY;
    } else {
      downOnCanvas = true;
      downX = lastMouseX = e.clientX;
      downY = lastMouseY = e.clientY;
    }
  });

  window.addEventListener('pointermove', (e) => {
    if (!active) return;
    if (document.pointerLockElement === domElement) {
      yaw -= e.movementX * 0.0022;
      pitch = Math.max(-1.42, Math.min(1.42, pitch - e.movementY * 0.0022));
      applyCameraLook();
    } else if (lookPointerId === e.pointerId) {
      const dx = e.clientX - lastMouseX;
      const dy = e.clientY - lastMouseY;
      lastMouseX = e.clientX;
      lastMouseY = e.clientY;
      const sens = e.pointerType === 'touch' ? 0.0052 : 0.0042;
      yaw -= dx * sens;
      pitch = Math.max(-1.42, Math.min(1.42, pitch - dy * sens));
      applyCameraLook();
    }
  });

  function handlePointerEnd(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (active && lookPointerId !== null && e.pointerId !== lookPointerId) return;

    const wasCanvas = downOnCanvas && (active ? lookPointerId === e.pointerId : e.target === domElement);
    if (lookPointerId === e.pointerId) lookPointerId = null;
    if (wasCanvas) downOnCanvas = false;

    const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
    const tapTol = e.pointerType === 'touch' ? 10 : 5;
    if (!wasCanvas || moved > tapTol || isInputBlocked()) return; // Was a UI click, orbit drag, or Measure/Blueprint mode

    if (active) {
      if (document.pointerLockElement !== domElement) {
        // Check if user tapped/clicked directly on a door first; otherwise engage Pointer Lock on mouse
        const hitDoor = raycastDoorAtClient(e.clientX, e.clientY, 4.5);
        if (hitDoor) {
          toggleDoor(hitDoor);
        } else if (e.pointerType === 'mouse' && domElement.requestPointerLock) {
          try { domElement.requestPointerLock(); } catch (_) {}
        }
      }
    } else {
      // Orbit mode bonus: clicking/tapping directly on any door opens/closes it too!
      const hitDoor = raycastDoorAtClient(e.clientX, e.clientY, 45);
      if (hitDoor) toggleDoor(hitDoor);
    }
  }

  window.addEventListener('pointerup', handlePointerEnd);
  window.addEventListener('pointercancel', handlePointerEnd);

  function raycastDoorAtClient(clientX, clientY, maxDist) {
    const rect = domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = maxDist;
    const hits = raycaster.intersectObjects(doorMeshes, false);
    for (let i = 0; i < hits.length; i++) {
      const door = meshToDoor.get(hits[i].object);
      if (door && hits[i].object.visible) return door;
    }
    return null;
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (k === 'v') {
      if (active) exitWalkMode();
      else enterWalkMode();
      return;
    }
    if (!active) return;

    if (k === 'w' || e.key === 'ArrowUp') keys.w = true;
    else if (k === 's' || e.key === 'ArrowDown') keys.s = true;
    else if (k === 'a' || e.key === 'ArrowLeft') keys.a = true;
    else if (k === 'd' || e.key === 'ArrowRight') keys.d = true;
    else if (e.key === 'Shift') keys.shift = true;
    else if (k === 'e') {
      if (activePromptDoor) toggleDoor(activePromptDoor);
    } else if (k === 'f') {
      autoOpen = !autoOpen;
      onPromptChange(activePromptDoor, { autoOpen, toast: autoOpen ? 'Auto-öppna dörrar: PÅ' : 'Auto-öppna dörrar: AV' });
    } else if (e.key === 'Escape' && document.pointerLockElement !== domElement) {
      exitWalkMode();
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (k === 'w' || e.key === 'ArrowUp') keys.w = false;
    else if (k === 's' || e.key === 'ArrowDown') keys.s = false;
    else if (k === 'a' || e.key === 'ArrowLeft') keys.a = false;
    else if (k === 'd' || e.key === 'ArrowRight') keys.d = false;
    else if (e.key === 'Shift') keys.shift = false;
  });

  // ==================== PER-FRAME UPDATE ====================
  function update(dt) {
    const now = performance.now();

    // 1. Smoothly animate all doors (works in BOTH Orbit and Walk modes!)
    let anyDoorAnimating = false;
    let anyDoorSettled = false;
    for (let i = 0; i < doorList.length; i++) {
      const d = doorList[i];
      const target = d.isOpen ? d.openVal : d.closedVal;
      const diff = target - d.current;
      if (Math.abs(diff) > 0.0015) {
        const speed = d.type === 'overhead' ? 4.2 : 8.5;
        d.current += diff * Math.min(1, 1 - Math.exp(-speed * dt));
        if (Math.abs(target - d.current) <= 0.002) {
          d.current = target;
          anyDoorSettled = true;
        }
        applyDoorTransform(d);
        anyDoorAnimating = true;
      }
    }
    if (anyDoorSettled || (anyDoorAnimating && now - lastShadowUpdateTime > 160)) {
      lastShadowUpdateTime = now;
      onDoorMoved();
    }

    if (!active) return;

    // 2. First-person WASD + analog mobile thumbstick horizontal locomotion
    const fInput = Math.max(-1, Math.min(1, ((keys.w ? 1 : 0) - (keys.s ? 1 : 0)) + touchMove.fwd));
    const rInput = Math.max(-1, Math.min(1, ((keys.d ? 1 : 0) - (keys.a ? 1 : 0)) + touchMove.right));
    const inputMag = Math.min(1, Math.hypot(fInput, rInput));
    let moving = false;

    if (inputMag > 0.04) {
      moving = true;
      fwd.set(-Math.sin(yaw), 0, -Math.cos(yaw));
      right.set(Math.cos(yaw), 0, -Math.sin(yaw));
      moveVec.set(0, 0, 0).addScaledVector(fwd, fInput).addScaledVector(right, rInput).normalize();
      const sprinting = keys.shift || touchMove.sprint;
      const spd = (sprinting ? RUN_SPEED : WALK_SPEED) * inputMag;
      let nextX = camera.position.x + moveVec.x * spd * dt;
      let nextZ = camera.position.z + moveVec.z * spd * dt;

      // Gently keep player within Attic floor / stairwell when upstairs so they never walk off the roof!
      if (curFloorY > 1.55) {
        const ax0 = atticOffX - ROOM.halfW + 0.35;
        const ax1 = atticOffX + ROOM.halfW - 0.35;
        const az0 = atticOffZ + 0.35;
        const az1 = atticOffZ + ROOM.length - 0.35;
        const inAtticBox = nextX >= ax0 && nextX <= ax1 && nextZ >= az0 && nextZ <= az1;
        const inStairExit = nextX >= atticOffX + 0.25 && nextX <= stairXBot + 0.15 && nextZ >= HOUSE.stairZ0 + 0.14 && nextZ <= HOUSE.stairZ1 - 0.14;
        if (!inAtticBox && !inStairExit) {
          const tryX = (nextX >= ax0 && nextX <= ax1 && camera.position.z >= az0 && camera.position.z <= az1)
            || (nextX >= atticOffX + 0.25 && nextX <= stairXBot + 0.15 && camera.position.z >= HOUSE.stairZ0 + 0.14 && camera.position.z <= HOUSE.stairZ1 - 0.14);
          const tryZ = (camera.position.x >= ax0 && camera.position.x <= ax1 && nextZ >= az0 && nextZ <= az1)
            || (camera.position.x >= atticOffX + 0.25 && camera.position.x <= stairXBot + 0.15 && nextZ >= HOUSE.stairZ0 + 0.14 && nextZ <= HOUSE.stairZ1 - 0.14);
          if (!tryX) nextX = camera.position.x;
          if (!tryZ) nextZ = camera.position.z;
        }
      }

      // Clamp world stroll radius nicely inside Ring 2 (±220 m)
      nextX = Math.max(-220, Math.min(220, nextX));
      nextZ = Math.max(-220, Math.min(220, nextZ));

      camera.position.x = nextX;
      camera.position.z = nextZ;
      bobPhase += dt * ((keys.shift || touchMove.sprint) ? 11.5 : 8.2) * Math.max(0.45, inputMag);
    }

    // 3. Smooth multi-level floor height & subtle walking head-bob
    const targetFloorY = computeFloorY(camera.position.x, camera.position.z, curFloorY);
    curFloorY += (targetFloorY - curFloorY) * Math.min(1, dt * 13);
    const bob = moving ? Math.sin(bobPhase) * 0.018 : 0;
    camera.position.y = curFloorY + EYE_HEIGHT + bob;

    const nowAttic = curFloorY > 1.75;
    if (nowAttic !== inAttic) {
      inAttic = nowAttic;
      onAtticInteriorChange(inAttic);
    }

    // 4. Nearest interactable door detection & gentle walk-up auto-open
    camera.getWorldDirection(lookDir);
    let bestDoor = null;
    let bestScore = Infinity;

    for (let i = 0; i < doorList.length; i++) {
      const d = doorList[i];
      // Floor elevation match (ignore Attic door when downstairs & vice versa!)
      if (Math.abs(d.centerVec.y - (curFloorY + 1.0)) > 1.45) continue;
      const dist = Math.hypot(d.centerVec.x - camera.position.x, d.centerVec.z - camera.position.z);
      if (dist > d.radius) continue;

      toDoor.subVectors(d.centerVec, camera.position).normalize();
      const align = lookDir.dot(toDoor);
      if (align < -0.15 && dist > 1.15) continue;

      // Auto-open closed door smoothly when player walks right up to it!
      if (autoOpen && !d.isOpen && dist < (d.type === 'overhead' ? 1.85 : 1.28) && align > 0.25 && now > d.manualCloseUntil) {
        toggleDoor(d, true);
      }

      const score = dist - align * 0.85;
      if (score < bestScore) {
        bestScore = score;
        bestDoor = d;
      }
    }

    if (bestDoor !== activePromptDoor) {
      activePromptDoor = bestDoor;
      onPromptChange(bestDoor, { autoOpen });
    } else if (bestDoor) {
      // Refresh label if door flipped open/closed while targeted
      onPromptChange(bestDoor, { autoOpen });
    }
  }

  return {
    get active() { return active; },
    get autoOpen() { return autoOpen; },
    get doors() { return doorList; },
    enterWalkMode,
    exitWalkMode,
    teleportTo,
    toggleDoor,
    findDoorById,
    setAutoOpen(v) { autoOpen = !!v; onPromptChange(activePromptDoor, { autoOpen }); },
    setTouchMove(fwdVal, rightVal) {
      touchMove.fwd = Math.max(-1, Math.min(1, Number(fwdVal) || 0));
      touchMove.right = Math.max(-1, Math.min(1, Number(rightVal) || 0));
    },
    setTouchSprint(v) { touchMove.sprint = !!v; },
    update,
  };
}
