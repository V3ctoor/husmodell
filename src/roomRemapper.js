import * as THREE from 'three';

/**
 * Wall-preserving room content remapper.
 * Shifts wall-anchored furniture flush to the new walls (ZERO scaling/distortion),
 * shifts freestanding center furniture proportionally (ZERO scaling/distortion),
 * and smoothly stretches ONLY wall-to-wall spanning trim/baseboards/shelves (>=82% of room span).
 */
export function remapRoomGroup(group, oldBox, newBox, { ceilHDelta = 0, skipNames = [] } = {}) {
  const ox0 = oldBox.x0, ox1 = oldBox.x1, oz0 = oldBox.z0, oz1 = oldBox.z1;
  const nx0 = newBox.x0, nx1 = newBox.x1, nz0 = newBox.z0, nz1 = newBox.z1;
  const oW = Math.max(0.05, ox1 - ox0);
  const oL = Math.max(0.05, oz1 - oz0);
  const nW = Math.max(0.05, nx1 - nx0);
  const nL = Math.max(0.05, nz1 - nz0);

  const skipSet = new Set(skipNames);
  group.updateMatrixWorld(true);

  const box = new THREE.Box3();
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  const edgeTol = 0.24;

  for (const child of group.children) {
    if (skipSet.has(child.name)) continue;
    box.setFromObject(child);
    if (box.isEmpty()) continue;
    box.getSize(size);
    box.getCenter(center);

    // --- X axis ---
    const spanXFrac = size.x / oW;
    const touchW = (box.min.x - ox0) < edgeTol;
    const touchE = (ox1 - box.max.x) < edgeTol;

    if (spanXFrac >= 0.80 && size.x > 0.45 && Math.abs(nW - oW) > 0.005) {
      // Full-span trim/baseboard/crown/counter: stretch cleanly along X only
      const scaleX = nW / oW;
      const targetCenterX = (nx0 + nx1) / 2;
      const dx = targetCenterX - center.x * scaleX;
      // Only scale child along X if child isn't rotated ~90 deg around Y
      const ry = Math.abs(Math.sin(child.rotation.y));
      if (ry < 0.25) {
        child.scale.x *= scaleX;
      } else if (ry > 0.75) {
        child.scale.z *= scaleX;
      }
      child.position.x = child.position.x * scaleX + dx;
    } else {
      let dx = 0;
      if (touchW && !touchE) {
        dx = nx0 - ox0;
      } else if (touchE && !touchW) {
        dx = nx1 - ox1;
      } else {
        const u = THREE.MathUtils.clamp((center.x - ox0) / oW, 0, 1);
        dx = (nx0 + u * nW) - center.x;
      }
      child.position.x += dx;
    }

    // --- Z axis ---
    const spanZFrac = size.z / oL;
    const touchN = (box.min.z - oz0) < edgeTol;
    const touchS = (oz1 - box.max.z) < edgeTol;

    if (spanZFrac >= 0.80 && size.z > 0.45 && Math.abs(nL - oL) > 0.005) {
      const scaleZ = nL / oL;
      const targetCenterZ = (nz0 + nz1) / 2;
      const dz = targetCenterZ - center.z * scaleZ;
      const ry = Math.abs(Math.sin(child.rotation.y));
      if (ry < 0.25) {
        child.scale.z *= scaleZ;
      } else if (ry > 0.75) {
        child.scale.x *= scaleZ;
      }
      child.position.z = child.position.z * scaleZ + dz;
    } else {
      let dz = 0;
      if (touchN && !touchS) {
        dz = nz0 - oz0;
      } else if (touchS && !touchN) {
        dz = nz1 - oz1;
      } else {
        const v = THREE.MathUtils.clamp((center.z - oz0) / oL, 0, 1);
        dz = (nz0 + v * nL) - center.z;
      }
      child.position.z += dz;
    }

    // --- Ceiling height tweak (for ceiling-hung lamps / crown moldings) ---
    if (ceilHDelta !== 0 && box.min.y > 1.90) {
      child.position.y += ceilHDelta;
    }
  }
}
