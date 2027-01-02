import * as THREE from 'three';
import { buildDirectNeighbors } from './directNeighborsBuilder.js';
import { optimizeSceneHierarchy } from './perfOptimizer.js';

/**
 * Multi-Ring Real-Terrain LOD Neighborhood Builder for Villa #45.
 *
 * Uses anonymized local-meter elevation data (`src/terrainData.json`, baked from 1 m DEM +
 * classified LiDAR point cloud with zero geo-coordinates), calibrated at 19.50° heading to
 * Villa #45's modeled house/garage/sunroom footprint (<0.25 m lock).
 *
 * Detail tapers cleanly across 3 concentric rings:
 *  - Ring 1 (0..120 m, 2 m DEM): Real street network with smooth T-junctions & driveways,
 *    paved forest trails, 34 multi-wing Tier-1 neighbor houses matching LiDAR footprints &
 *    local walkthrough/roof-window footage, rocky East hillside outcrops & park playground.
 *  - Ring 2 (120..300 m, 6 m DEM): Laser-measured Tier-2 Swedish gable/hipped/flat houses
 *    + real-position instanced LiDAR pine/spruce & winter deciduous trees (4 GPU draw calls).
 *  - Ring 3 (300..640 m, 20 m DEM): Rolling distant Swedish hills blending into horizon haze.
 */

function seededRand(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bilinear sampler for any baked terrain ring
function sampleRing(ring, x, z) {
  const { half, step, size, hCm } = ring;
  const fx = (x + half) / step;
  const fz = (z + half) / step;
  const ix = Math.max(0, Math.min(size - 2, Math.floor(fx)));
  const iz = Math.max(0, Math.min(size - 2, Math.floor(fz)));
  const tx = Math.max(0, Math.min(1, fx - ix));
  const tz = Math.max(0, Math.min(1, fz - iz));
  const i00 = iz * size + ix;
  const h00 = hCm[i00];
  const h10 = hCm[i00 + 1];
  const h01 = hCm[i00 + size];
  const h11 = hCm[i00 + size + 1];
  const h = (h00 * (1 - tx) + h10 * tx) * (1 - tz) + (h01 * (1 - tx) + h11 * tx) * tz;
  return h * 0.01;
}

export function createTerrainSampler(terrainData) {
  const { inner, mid, far } = terrainData.rings;
  return function sampleTerrainY(x, z) {
    const m = Math.max(Math.abs(x), Math.abs(z));
    if (m <= inner.half - 2) return sampleRing(inner, x, z);
    if (m <= mid.half - 4) return sampleRing(mid, x, z);
    return sampleRing(far, x, z);
  };
}

// Natural Swedish autumn/winter biome color at local (x, z, y, slope)
function terrainBiomeColor(x, z, y, slope, outColor) {
  const n1 = Math.sin(x * 0.065 + z * 0.052) * 0.5 + 0.5;
  const n2 = Math.cos(x * 0.14 - z * 0.11) * 0.5 + 0.5;
  const dist = Math.hypot(x, z);

  // Base muted Swedish lawn / meadow green
  let r = 0.34 + n1 * 0.05 + n2 * 0.025;
  let g = 0.44 + n1 * 0.06 + n2 * 0.03;
  let b = 0.22 + n1 * 0.025;

  // East / SE rising rocky hillside & golden-olive winter grass
  if (x > 36 && x < 145 && z > -125 && z < 110) {
    const hillW = Math.min(1, Math.max(0, (x - 36) / 20))
      * Math.min(1, Math.max(0, (y - 0.4) / 2.2));
    r = r * (1 - hillW) + (0.48 + n2 * 0.07) * hillW;
    g = g * (1 - hillW) + (0.45 + n1 * 0.06) * hillW;
    b = b * (1 - hillW) + (0.24 + n2 * 0.03) * hillW;

    const rockW = Math.min(1, Math.max(0, (slope - 0.16) * 4.2 + Math.max(0, (y - 3.6) * 0.32))) * hillW;
    if (rockW > 0.02) {
      r = r * (1 - rockW) + (0.46 + n1 * 0.06) * rockW;
      g = g * (1 - rockW) + (0.48 + n1 * 0.05) * rockW;
      b = b * (1 - rockW) + (0.45 + n2 * 0.05) * rockW;
    }
  }

  // SE & South pine-woods forest floor
  if (x > 16 && z > 42 && z < 195) {
    const forestW = Math.min(1, Math.max(0, (z - 42) / 22)) * Math.min(1, Math.max(0, (x - 16) / 18));
    r = r * (1 - forestW * 0.65) + (0.37 + n2 * 0.06) * (forestW * 0.65);
    g = g * (1 - forestW * 0.65) + (0.35 + n1 * 0.05) * (forestW * 0.65);
    b = b * (1 - forestW * 0.65) + (0.22 + n2 * 0.03) * (forestW * 0.65);
  }

  // SW Open Green Park Field (South of Z = 57, West of X = 12)
  if (x < 8 && z > 58 && z < 210) {
    const fieldW = Math.min(1, Math.max(0, (8 - x) / 18)) * Math.min(1, Math.max(0, (z - 58) / 12));
    r = r * (1 - fieldW * 0.45) + 0.32 * (fieldW * 0.45);
    g = g * (1 - fieldW * 0.45) + 0.47 * (fieldW * 0.45);
    b = b * (1 - fieldW * 0.45) + 0.21 * (fieldW * 0.45);
  }

  // Subtle darkening & Nordic conifer-green tint on distant Ring 3 hills
  if (dist > 260) {
    const farW = Math.min(1, (dist - 260) / 260);
    r = r * (1 - farW * 0.45) + 0.25 * (farW * 0.45);
    g = g * (1 - farW * 0.45) + 0.33 * (farW * 0.45);
    b = b * (1 - farW * 0.45) + 0.24 * (farW * 0.45);
  }

  outColor.setRGB(r, g, b, THREE.SRGBColorSpace);
}

// Builds a single concentric LOD terrain ring with an optional rectangular inner cutout hole
function buildTerrainRingMesh(ring, { hole = null, yOffset = 0, name }) {
  const { half, step, size, hCm } = ring;
  const positions = new Float32Array(size * size * 3);
  const colors = new Float32Array(size * size * 3);
  const col = new THREE.Color();

  for (let iz = 0; iz < size; iz++) {
    const z = -half + iz * step;
    for (let ix = 0; ix < size; ix++) {
      const x = -half + ix * step;
      const idx = iz * size + ix;
      const y = hCm[idx] * 0.01 + yOffset;
      positions[idx * 3] = x;
      positions[idx * 3 + 1] = y;
      positions[idx * 3 + 2] = z;

      const ixL = Math.max(0, ix - 1);
      const ixR = Math.min(size - 1, ix + 1);
      const izU = Math.max(0, iz - 1);
      const izD = Math.min(size - 1, iz + 1);
      const dhdx = (hCm[iz * size + ixR] - hCm[iz * size + ixL]) * 0.01 / Math.max(step, (ixR - ixL) * step);
      const dhdz = (hCm[izD * size + ix] - hCm[izU * size + ix]) * 0.01 / Math.max(step, (izD - izU) * step);
      const slope = Math.hypot(dhdx, dhdz);

      terrainBiomeColor(x, z, y, slope, col);
      colors[idx * 3] = col.r;
      colors[idx * 3 + 1] = col.g;
      colors[idx * 3 + 2] = col.b;
    }
  }

  const indices = [];
  for (let iz = 0; iz < size - 1; iz++) {
    const zMid = -half + (iz + 0.5) * step;
    for (let ix = 0; ix < size - 1; ix++) {
      const xMid = -half + (ix + 0.5) * step;
      if (hole && xMid > hole.x0 && xMid < hole.x1 && zMid > hole.z0 && zMid < hole.z1) {
        continue;
      }
      const a = iz * size + ix;
      const b = a + 1;
      const c = a + size;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mat = new THREE.MeshLambertMaterial({
    vertexColors: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = name === 'Terrain_Ring1_Inner120m';
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.updateMatrix();
  return mesh;
}

// Builds a smooth terrain-hugging road or paved footpath ribbon mesh
function buildTerrainRibbon(waypoints, width, yLift, sampleY, mat, name, segLen = 2.4) {
  const pts = [];
  for (let i = 0; i < waypoints.length - 1; i++) {
    const [x0, z0] = waypoints[i];
    const [x1, z1] = waypoints[i + 1];
    const d = Math.hypot(x1 - x0, z1 - z0);
    const steps = Math.max(1, Math.ceil(d / segLen));
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      pts.push([x0 + (x1 - x0) * t, z0 + (z1 - z0) * t]);
    }
  }
  pts.push(waypoints[waypoints.length - 1]);

  const halfW = width / 2;
  const positions = new Float32Array(pts.length * 2 * 3);
  const indices = [];

  for (let i = 0; i < pts.length; i++) {
    const [x, z] = pts[i];
    const prev = pts[Math.max(0, i - 1)];
    const next = pts[Math.min(pts.length - 1, i + 1)];
    let tx = next[0] - prev[0];
    let tz = next[1] - prev[1];
    const len = Math.hypot(tx, tz) || 1;
    tx /= len;
    tz /= len;
    const nx = -tz;
    const nz = tx;

    const lx = x - nx * halfW;
    const lz = z - nz * halfW;
    const rx = x + nx * halfW;
    const rz = z + nz * halfW;

    const ly = sampleY(lx, lz) + yLift;
    const ry = sampleY(rx, rz) + yLift;

    const vi = i * 2;
    positions[vi * 3] = lx;
    positions[vi * 3 + 1] = ly;
    positions[vi * 3 + 2] = lz;
    positions[(vi + 1) * 3] = rx;
    positions[(vi + 1) * 3 + 1] = ry;
    positions[(vi + 1) * 3 + 2] = rz;

    if (i < pts.length - 1) {
      const a = vi;
      const b = vi + 1;
      const c = vi + 2;
      const d = vi + 3;
      indices.push(a, b, c, b, d, c);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.renderOrder = 2;
  return mesh;
}

// Smooth terrain-conforming circular asphalt junction pad (rounds T-junctions & cul-de-sac ends cleanly!)
function buildIntersectionPad(cx, cz, radius, yLift, sampleY, mat, name) {
  const segs = 28;
  const positions = new Float32Array((segs + 1) * 3);
  const cy = sampleY(cx, cz) + yLift;
  positions[0] = cx;
  positions[1] = cy;
  positions[2] = cz;
  const indices = [];
  for (let i = 0; i < segs; i++) {
    const a = (i / segs) * Math.PI * 2;
    const px = cx + Math.cos(a) * radius;
    const pz = cz + Math.sin(a) * radius;
    const vi = i + 1;
    positions[vi * 3] = px;
    positions[vi * 3 + 1] = sampleY(px, pz) + yLift;
    positions[vi * 3 + 2] = pz;
    const next = ((i + 1) % segs) + 1;
    // Upward (+Y) winding
    indices.push(0, next, vi);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name;
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}

// Point-to-segment distance helper (used to keep LiDAR trees & Tier-2 houses clear of roads!)
function distPointToPolyline(px, pz, pts) {
  let minD = Infinity;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i];
    const [bx, bz] = pts[i + 1];
    const dx = bx - ax;
    const dz = bz - az;
    const lenSq = dx * dx + dz * dz || 1;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / lenSq));
    const d = Math.hypot(px - (ax + t * dx), pz - (az + t * dz));
    if (d < minD) minD = d;
  }
  return minD;
}

// Helper: Extruded Swedish gable roof geometry (ridge along local X, width w, depth d, rise r)
function makeGableRoofGeo(w, d, rise, overhang = 0.38) {
  const hw = d / 2 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, rise);
  shape.lineTo(hw, 0);
  shape.closePath();
  const len = w + overhang * 2;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-len / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

// Helper: Authentic rectangular Swedish ridged hip roof (4 sloped faces + crisp central ridge along local X!)
function makeHippedRoofGeo(w, d, rise, overhang = 0.40) {
  const hx = w / 2 + overhang;
  const hz = d / 2 + overhang;
  const hr = Math.max(0.18, hx - hz * 0.82);

  const v0 = [-hx, 0, -hz];
  const v1 = [hx, 0, -hz];
  const v2 = [hx, 0, hz];
  const v3 = [-hx, 0, hz];
  const r0 = [-hr, rise, 0];
  const r1 = [hr, rise, 0];

  const tris = [
    // North slope (+Y, -Z)
    ...v0, ...r0, ...v1,
    ...r0, ...r1, ...v1,
    // South slope (+Y, +Z)
    ...v3, ...v2, ...r0,
    ...v2, ...r1, ...r0,
    // West hip (-X, +Y)
    ...v0, ...v3, ...r0,
    // East hip (+X, +Y)
    ...v2, ...v1, ...r1,
    // Soffit underside (-Y)
    ...v0, ...v1, ...v2,
    ...v0, ...v2, ...v3,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.computeVertexNormals();
  return geo;
}

// Helper: Build one architectural house wing (main body or L/T secondary wing) inside a house group
function addHouseWing(parent, wing, sharedMats, eveningWinMats, defaultWallMat, defaultRoofMat, defaultTrimMat) {
  const {
    ox = 0, oz = 0, w, d, rot = 0, eave = 2.75, ridge = 5.3,
    roofType = 'gable', wallHex = null, roofHex = null,
    hasSolar = false, solarSide = -1, hasPorch = false, porchSide = 1,
    dormer = null, hasChimney = false,
  } = wing;

  const wg = new THREE.Group();
  wg.position.set(ox, 0, oz);
  wg.rotation.y = -rot;

  const wallMat = wallHex != null
    ? new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.84, envMapIntensity: 0.45 })
    : defaultWallMat;
  const roofMat = roofHex != null
    ? new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.64, metalness: 0.08, envMapIntensity: 0.65 })
    : defaultRoofMat;
  const trimMat = defaultTrimMat;

  // Deep concrete plinth skirt (-1.4 m into slope so hillside houses never float)
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 1.85, d + 0.06), sharedMats.plinth);
  plinth.position.y = -0.74;
  plinth.receiveShadow = true;
  wg.add(plinth);

  // Main facade box
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, eave, d), wallMat);
  body.position.y = eave / 2 + 0.16;
  body.castShadow = true;
  body.receiveShadow = true;
  wg.add(body);

  // Crisp Swedish vertical corner boards
  [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].forEach(([cx, cz]) => {
    const cb = new THREE.Mesh(new THREE.BoxGeometry(0.14, eave, 0.14), trimMat);
    cb.position.set(cx, eave / 2 + 0.16, cz);
    wg.add(cb);
  });

  // Roof volume (gable, true ridged hip, or modern low-parapet flat)
  const rise = Math.max(0.95, ridge - eave);
  if (roofType === 'hip') {
    const hip = new THREE.Mesh(makeHippedRoofGeo(w, d, rise, 0.42), roofMat);
    hip.position.y = eave + 0.14;
    hip.castShadow = true;
    hip.receiveShadow = true;
    wg.add(hip);
  } else if (roofType === 'flat') {
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.56, 0.34, d + 0.56), roofMat);
    cap.position.y = eave + 0.28;
    cap.castShadow = true;
    cap.receiveShadow = true;
    wg.add(cap);
  } else {
    const roof = new THREE.Mesh(makeGableRoofGeo(w, d, rise, 0.40), roofMat);
    roof.position.y = eave + 0.14;
    roof.castShadow = true;
    roof.receiveShadow = true;
    wg.add(roof);

    // Gable wall infill triangles flush on ±X ends
    const tri = new THREE.Shape();
    tri.moveTo(-d / 2, 0);
    tri.lineTo(0, rise - 0.04);
    tri.lineTo(d / 2, 0);
    tri.closePath();
    const triGeo = new THREE.ShapeGeometry(tri);
    [-1, 1].forEach((side) => {
      const m = new THREE.Mesh(triGeo, wallMat);
      m.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
      m.position.set(side * (w / 2 + 0.018), eave + 0.14, 0);
      wg.add(m);
    });
  }

  // Chimney stack
  if (hasChimney) {
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.48, 1.15, 0.48), sharedMats.chimney);
    chim.position.set(w * 0.14, eave + rise * 0.72 + 0.32, d * 0.12);
    chim.castShadow = true;
    wg.add(chim);
  }

  // Share 2 evening window materials across all outer Tier-1 houses so batching collapses them cleanly!
  const winMat = sharedMats.getSharedWinMat();
  const winCount = Math.max(2, Math.min(5, Math.floor(w / 3.4)));
  [-1, 1].forEach((side) => {
    for (let i = 0; i < winCount; i++) {
      const wx = -w * 0.36 + (winCount === 1 ? 0 : (i / (winCount - 1)) * (w * 0.72));
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.22, 0.045), trimMat);
      frame.position.set(wx, 1.48, side * (d / 2 + 0.025));
      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.02, 1.00, 0.03), winMat);
      pane.position.set(wx, 1.48, side * (d / 2 + 0.048));
      wg.add(frame, pane);
      if (eave > 3.9) {
        const uf = new THREE.Mesh(new THREE.BoxGeometry(1.24, 1.12, 0.045), trimMat);
        uf.position.set(wx, 3.35, side * (d / 2 + 0.025));
        const up = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.90, 0.03), winMat);
        up.position.set(wx, 3.35, side * (d / 2 + 0.048));
        wg.add(uf, up);
      }
    }
  });

  // Gable end windows
  [-1, 1].forEach((side) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.18, 1.18), trimMat);
    frame.position.set(side * (w / 2 + 0.025), 1.48, 0);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.96, 0.96), winMat);
    pane.position.set(side * (w / 2 + 0.048), 1.48, 0);
    wg.add(frame, pane);
    if (rise > 2.3 && roofType === 'gable') {
      const upF = new THREE.Mesh(new THREE.BoxGeometry(0.045, 1.04, 1.04), trimMat);
      upF.position.set(side * (w / 2 + 0.025), eave + 1.02, 0);
      const upP = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.84, 0.84), winMat);
      upP.position.set(side * (w / 2 + 0.048), eave + 1.02, 0);
      wg.add(upF, upP);
    }
  });

  // Optional crisp white Swedish entrance porch gable
  if (hasPorch) {
    const pz = porchSide * (d / 2 + 0.58);
    const pBody = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.35, 1.25), trimMat);
    pBody.position.set(0, 1.32, pz);
    const pRoof = new THREE.Mesh(makeGableRoofGeo(1.45, 2.55, 0.88, 0.16), roofMat);
    pRoof.rotation.y = Math.PI / 2;
    pRoof.position.set(0, 2.48, pz);
    wg.add(pBody, pRoof);
  }

  // Optional center attic dormer (e.g. #19 white 1.5-story villa on North cul-de-sac!)
  if (dormer && roofType === 'gable') {
    const dSide = dormer.side || -1;
    const dw = dormer.w || 3.4;
    const dh = dormer.h || 1.75;
    const dBody = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 2.2), wallMat);
    dBody.position.set(dormer.ox || 0, eave + dh * 0.52, dSide * (d * 0.24));
    dBody.castShadow = true;
    const dRoof = new THREE.Mesh(makeGableRoofGeo(2.4, dw + 0.2, 0.72, 0.16), roofMat);
    dRoof.rotation.y = Math.PI / 2;
    dRoof.position.set(dormer.ox || 0, eave + dh + 0.02, dSide * (d * 0.24));
    const dWin = new THREE.Mesh(new THREE.BoxGeometry(dw * 0.62, 0.92, 0.05), winMat);
    dWin.position.set(dormer.ox || 0, eave + dh * 0.54, dSide * (d * 0.24 + 1.11));
    wg.add(dBody, dRoof, dWin);
  }

  // Optional rooftop solar panels on specified roof slope (+1 = local +Z slope, -1 = local -Z slope)
  if (hasSolar && roofType === 'gable') {
    const halfSpan = d / 2 + 0.40;
    const slopeAng = Math.atan2(rise, halfSpan);
    const zOff = solarSide * d * 0.24;
    const roofYAtZ = eave + 0.14 + rise * (1 - Math.abs(zOff) / halfSpan);
    const sp = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.64, 0.05, Math.hypot(halfSpan, rise) * 0.56),
      sharedMats.solar
    );
    sp.position.set(0, roofYAtZ + 0.07, zOff);
    sp.rotation.x = solarSide * slopeAng;
    wg.add(sp);
  }

  parent.add(wg);
}

// Detailed Multi-Wing Tier-1 Swedish Neighbor Villa Builder
function createTier1House(spec, sampleY, sharedMats, eveningWinMats) {
  const {
    x, z, w, d, rot = 0, eave = 2.75, ridge = 5.3,
    wallHex = 0xebe8e0, roofHex = 0x26292e, trimHex = 0xf4f4f0,
    roofType = 'gable', hasSolar = false, solarSide = -1,
    hasPorch = false, porchSide = 1, dormer = null,
    wings = [], garages = [], hedge = null, name = 'Neighbor_House',
  } = spec;

  const g = new THREE.Group();
  g.name = name;
  const yG = sampleY(x, z);
  g.position.set(x, yG, z);
  g.rotation.y = -rot;

  const wallMat = new THREE.MeshStandardMaterial({ color: wallHex, roughness: 0.84, envMapIntensity: 0.45 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roofHex, roughness: 0.64, metalness: 0.08, envMapIntensity: 0.65 });
  const trimMat = trimHex === 0xf4f4f0 ? sharedMats.whiteTrim : new THREE.MeshStandardMaterial({ color: trimHex, roughness: 0.52 });

  // Main wing
  addHouseWing(g, {
    ox: 0, oz: 0, w, d, rot: 0, eave, ridge, roofType,
    hasSolar, solarSide, hasPorch, porchSide, dormer, hasChimney: true,
  }, sharedMats, eveningWinMats, wallMat, roofMat, trimMat);

  // Additional L-shape / T-shape wings in house local frame
  wings.forEach((wing) => {
    addHouseWing(g, wing, sharedMats, eveningWinMats, wallMat, roofMat, trimMat);
  });

  // Attached or detached garages / outbuildings (in house local frame)
  garages.forEach((gar) => {
    const {
      ox, oz, gw, gd, gh = 2.45, gRot = 0,
      gRoofType = 'gable', gRoofHex = roofHex, gWallHex = wallHex,
      doorSide = 'south',
    } = gar;
    const gg = new THREE.Group();
    gg.position.set(ox, 0, oz);
    gg.rotation.y = -gRot;
    const gwMat = gWallHex === wallHex ? wallMat : new THREE.MeshStandardMaterial({ color: gWallHex, roughness: 0.84 });
    const grMat = gRoofHex === roofHex ? roofMat : new THREE.MeshStandardMaterial({ color: gRoofHex, roughness: 0.65 });

    const gPlinth = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.06, 1.65, gd + 0.06), sharedMats.plinth);
    gPlinth.position.y = -0.68;
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(gw, gh, gd), gwMat);
    gBody.position.y = gh / 2 + 0.12;
    gBody.castShadow = true;
    gBody.receiveShadow = true;
    gg.add(gPlinth, gBody);

    if (gRoofType === 'flat') {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(gw + 0.42, 0.28, gd + 0.42), grMat);
      cap.position.y = gh + 0.24;
      cap.castShadow = true;
      gg.add(cap);
    } else if (gRoofType === 'hip') {
      const hr = new THREE.Mesh(makeHippedRoofGeo(gw, gd, 0.95, 0.28), grMat);
      hr.position.y = gh + 0.10;
      hr.castShadow = true;
      gg.add(hr);
    } else {
      const gr = new THREE.Mesh(makeGableRoofGeo(gw, gd, 0.95, 0.26), grMat);
      gr.position.y = gh + 0.10;
      gr.castShadow = true;
      gg.add(gr);
    }

    // Garage door on the side facing the driveway
    if (doorSide !== 'none') {
      const isEW = doorSide === 'east' || doorSide === 'west';
      const doorW = Math.min(2.6, (isEW ? gd : gw) * 0.62);
      const gDoor = new THREE.Mesh(
        new THREE.BoxGeometry(isEW ? 0.06 : doorW, 2.02, isEW ? doorW : 0.06),
        sharedMats.whiteTrim
      );
      if (doorSide === 'south') gDoor.position.set(0, 1.12, gd / 2 + 0.02);
      else if (doorSide === 'north') gDoor.position.set(0, 1.12, -gd / 2 - 0.02);
      else if (doorSide === 'east') gDoor.position.set(gw / 2 + 0.02, 1.12, 0);
      else gDoor.position.set(-gw / 2 - 0.02, 1.12, 0);
      gg.add(gDoor);
    }
    g.add(gg);
  });

  // Optional lot perimeter hedge or wooden picket fence
  if (hedge) {
    const hMat = hedge.type === 'copper' ? sharedMats.hedgeCopper : (hedge.type === 'fence' ? sharedMats.woodFence : sharedMats.hedgeGreen);
    const hH = hedge.h || 1.25;
    const hm = new THREE.Mesh(new THREE.BoxGeometry(hedge.len, hH, hedge.thick || 0.55), hMat);
    hm.position.set(hedge.ox, hH / 2 + 0.04, hedge.oz);
    hm.rotation.y = hedge.rot || 0;
    hm.castShadow = true;
    hm.receiveShadow = true;
    g.add(hm);
  }

  return g;
}

// Register oriented bounding boxes of a Tier-1 spec (main body + wings + garages) for crisp deduplication
function collectSpecFootprints(spec, outArr) {
  const ca = Math.cos(spec.rot || 0);
  const sa = Math.sin(spec.rot || 0);
  const addLocalBox = (ox, oz, w, d, lRot = 0) => {
    const wx = spec.x + ox * ca - oz * sa;
    const wz = spec.z + ox * sa + oz * ca;
    const a = (spec.rot || 0) + lRot;
    outArr.push({ cx: wx, cz: wz, hx: w / 2, hz: d / 2, ca: Math.cos(a), sa: Math.sin(a) });
  };
  addLocalBox(0, 0, spec.w, spec.d, 0);
  (spec.wings || []).forEach((w) => addLocalBox(w.ox || 0, w.oz || 0, w.w, w.d, w.rot || 0));
  (spec.garages || []).forEach((g) => addLocalBox(g.ox || 0, g.oz || 0, g.gw, g.gd, g.gRot || 0));
}

function pointNearFootprints(px, pz, footprints, margin) {
  for (let i = 0; i < footprints.length; i++) {
    const f = footprints[i];
    const dx = px - f.cx;
    const dz = pz - f.cz;
    const u = dx * f.ca + dz * f.sa;
    const v = -dx * f.sa + dz * f.ca;
    if (Math.abs(u) <= f.hx + margin && Math.abs(v) <= f.hz + margin) return true;
  }
  return false;
}

// Build complete neighborhood group asynchronously from anonymized `src/terrainData.json`
export async function buildNeighborhoodScene({ GARDEN } = {}) {
  const res = await fetch('./src/terrainData.json');
  if (!res.ok) throw new Error(`Failed to load terrainData.json: HTTP ${res.status}`);
  const data = await res.json();

  const root = new THREE.Group();
  root.name = 'Neighborhood_RealTerrain_LOD';
  const sampleY = createTerrainSampler(data);
  const rand = seededRand(4501);

  // ==================== 1. 3-RING CONCENTRIC REAL-ELEVATION LOD TERRAIN ====================
  const terrainGrp = new THREE.Group();
  terrainGrp.name = 'Terrain_3Ring_LOD';
  const lot = data.meta.lotBounds;

  const holeLot = GARDEN
    ? { x0: GARDEN.xWest + 0.35, x1: GARDEN.xEast - 0.15, z0: GARDEN.zNorth + 0.35, z1: GARDEN.zSouth - 0.35 }
    : { x0: lot.x0 + 0.25, x1: lot.x1 - 0.25, z0: lot.z0 + 0.25, z1: lot.z1 - 0.25 };
  terrainGrp.add(buildTerrainRingMesh(data.rings.inner, {
    hole: holeLot,
    yOffset: -0.02,
    name: 'Terrain_Ring1_Inner120m',
  }));
  terrainGrp.add(buildTerrainRingMesh(data.rings.mid, {
    hole: { x0: -114, x1: 114, z0: -114, z1: 114 },
    yOffset: -0.08,
    name: 'Terrain_Ring2_Mid300m',
  }));
  terrainGrp.add(buildTerrainRingMesh(data.rings.far, {
    hole: { x0: -288, x1: 288, z0: -288, z1: 288 },
    yOffset: -0.22,
    name: 'Terrain_Ring3_Far640m',
  }));
  root.add(terrainGrp);

  // ==================== 2. CALIBRATED STREET NETWORK, JUNCTIONS, DRIVEWAYS & FOREST TRAILS ====================
  const roadGrp = new THREE.Group();
  roadGrp.name = 'Neighborhood_Roads_And_Paths';
  const roadAsphalt = new THREE.MeshStandardMaterial({
    color: 0x4e5259, roughness: 0.90, envMapIntensity: 0.35, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const drivewayMat = new THREE.MeshStandardMaterial({
    color: 0x5c6066, roughness: 0.92, envMapIntensity: 0.32, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
  });
  const trailAsphalt = new THREE.MeshStandardMaterial({
    color: 0x42454c, roughness: 0.88, envMapIntensity: 0.38, side: THREE.DoubleSide,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  const roadX = GARDEN ? (GARDEN.xEast + GARDEN.xStreetEnd) / 2 : 12.50;

  // All road & path centerlines calibrated directly to the 19.50° LiDAR corridor blueprint
  const roadDefs = [
    // Main East Street past Villa #45 -> gentle NNW bend past North L-house -> straight NNW North Cul-de-sac
    {
      name: 'Road_MainEastStreet', width: 4.8, yLift: 0.022, mat: roadAsphalt,
      pts: [
        [roadX, 20.0], [roadX, -16.0], [roadX, -51.5],
        [11.4, -56.2], [8.5, -60.5], [4.5, -63.0],
        [1.5, -71.5], [-2.2, -83.0], [-6.2, -95.0], [-10.2, -107.0], [-13.5, -116.5],
      ],
    },
    // South Cross-Street (dead-horizontal Z = +20.0 from South T-junction straight West to West Loop!)
    {
      name: 'Road_SouthCrossStreet', width: 4.8, yLift: 0.058, mat: roadAsphalt,
      pts: [[roadX, 20.0], [-20.0, 20.0], [-70.0, 20.0], [-114.5, 20.0]],
    },
    // North Cross-Street (dead-horizontal Z = -63.0 from North bend West to West Loop, then sweeping NW!)
    {
      name: 'Road_NorthCrossStreet', width: 4.8, yLift: 0.058, mat: roadAsphalt,
      pts: [
        [4.5, -63.0], [-36.0, -63.0], [-78.0, -63.0], [-114.5, -63.0],
        [-134.0, -63.0], [-146.5, -67.5], [-156.5, -79.0], [-164.5, -98.0], [-172.0, -124.0],
      ],
    },
    // West Loop Street (dead-vertical X = -114.5 connecting South & North Cross-Streets!)
    {
      name: 'Road_WestLoopStreet', width: 4.8, yLift: 0.056, mat: roadAsphalt,
      pts: [[-114.5, 20.0], [-114.5, -22.0], [-114.5, -63.0]],
    },
    // Paved Walking Path continuing straight South from South T-junction into SE pine woods
    {
      name: 'Path_SouthForestContinuation', width: 2.6, yLift: 0.062, mat: trailAsphalt,
      pts: [[roadX, 22.2], [roadX, 56.5], [12.0, 80.0], [8.0, 110.0], [2.0, 142.0]],
    },
    // South Meadow & SE Pine Forest East-West Cross-Path (Z = +57.0 West, curving ENE into East woods!)
    {
      name: 'Path_SouthMeadowAndWoods', width: 2.6, yLift: 0.060, mat: trailAsphalt,
      pts: [
        [-152.0, 57.0], [-114.5, 57.0], [-56.0, 57.0], [roadX, 56.5],
        [38.0, 55.5], [66.0, 51.0], [94.0, 41.0], [126.0, 25.0], [164.0, 2.0],
      ],
    },
    // West Open Field South Path continuing from SW Loop corner
    {
      name: 'Path_WestFieldPath', width: 2.4, yLift: 0.058, mat: trailAsphalt,
      pts: [[-114.5, 22.2], [-114.5, 57.0], [-114.5, 115.0], [-114.5, 168.0]],
    },
    // North-East Spur Footpath from North Cul-de-sac top across rocky hillside to East Hillside Path
    {
      name: 'Path_NorthSpur', width: 2.8, yLift: 0.060, mat: trailAsphalt,
      pts: [[-13.5, -116.5], [14.0, -126.0], [54.0, -140.0], [96.0, -154.0]],
    },
    // East Hillside Walking / Service Road along the East side of the rocky hill
    {
      name: 'Path_EastHillsideTrail', width: 3.0, yLift: 0.060, mat: trailAsphalt,
      pts: [
        [96.0, -154.0], [106.0, -120.0], [116.0, -82.0], [126.0, -40.0],
        [130.0, 0.0], [132.0, 30.0], [122.0, 62.0], [102.0, 95.0],
      ],
    },
  ];

  roadDefs.forEach((rd) => {
    roadGrp.add(buildTerrainRibbon(rd.pts, rd.width, rd.yLift, sampleY, rd.mat, rd.name));
  });

  // Smooth rounded asphalt junction pads cleanly capping T-junctions & cul-de-sac top (zero crossing diamonds!)
  [
    [roadX, 20.0, 4.4, 'Junction_SouthT'],
    [4.5, -63.0, 4.0, 'Junction_NorthY'],
    [-114.5, 20.0, 3.8, 'Junction_SWCorner'],
    [-114.5, -63.0, 3.8, 'Junction_NWCorner'],
    [-13.5, -116.5, 3.6, 'Junction_NorthCulDeSac'],
  ].forEach(([jx, jz, jr, jname]) => {
    roadGrp.add(buildIntersectionPad(jx, jz, jr, 0.066, sampleY, roadAsphalt, jname));
  });

  // Clean neighborhood driveways connecting outer Tier-1 neighbor garages to their street
  // (The 7 direct neighbors around Villa #45 have custom paver driveways & forecourts in directNeighborsBuilder.js!)
  const drivewaySpecs = [
    // West neighbors -> South Cross-Street
    [[-42.5, 20.0], [-42.5, 10.4]],      // A2 West2 Dark L-villa
    [[-66.5, 20.0], [-66.5, 1.2]],       // A3 West3 detached garage #13
    // South Row -> South Cross-Street
    [[-20.3, 20.0], [-20.3, 30.0]],      // #06 SW1 Grey garage
    [[-43.5, 20.0], [-43.5, 30.0]],      // #11 SW2 White garage
    [[-67.5, 20.0], [-67.5, 29.6]],      // #16 SW3 White garage
    [[-92.0, 20.0], [-92.0, 31.0]],      // #24 Ochre Porch house
    // NW Central Row -> North Cross-Street
    [[-18.5, -63.0], [-18.5, -39.5]],    // #07 NW1 Brown Hipped garage
    [[-42.5, -63.0], [-42.5, -43.2]],    // #12 NW2 Brown Bungalow garage
    [[-64.5, -63.0], [-64.5, -44.4]],    // #18 NW3 Beige Bungalow garage
    // North of North Cross-Street
    [[-44.0, -63.0], [-44.0, -73.8]],    // D1 Dark Hipped L-villa
    [[-56.5, -63.0], [-56.5, -69.2]],    // D2 Grey/White garage
    [[-82.0, -63.0], [-82.0, -69.8]],    // #28 Dark Gable
    // West Loop houses (East & West sides) -> West Loop Street
    [[-114.5, -42.0], [-103.5, -42.0]],  // #23
    [[-114.5, -14.0], [-102.5, -14.0]],  // #22 / #21 garage
    [[-114.5, -36.0], [-123.8, -36.0]],  // #38 West side North
    [[-114.5, -9.0], [-123.2, -9.0]],    // #35 West side Mid
    [[-114.5, 13.0], [-125.5, 13.0]],    // #34 West side South
    [[-114.5, 36.0], [-127.0, 36.0]],    // #44 West side SW Corner
    // North Cul-de-sac houses
    [[-4.5, -90.0], [-14.0, -90.0]],     // #19 White 1.5-story dormer
    [[-2.5, -84.0], [4.5, -85.0]],       // #17 Modern East 1
    [[-10.0, -107.0], [-0.9, -108.4]],   // #26 Modern East 2
  ];
  drivewaySpecs.forEach((pts, di) => {
    roadGrp.add(buildTerrainRibbon(pts, 3.4, 0.056, sampleY, drivewayMat, `NB_Driveway_${di}`, 1.6));
  });

  // Galvanized neighborhood streetlamp poles neatly along street curbs
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.38, metalness: 0.72 });
  const lampHeadMat = new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffd27a, emissiveIntensity: 0.25, roughness: 0.25 });
  const lampCoords = [
    [roadX + 3.0, -26.0, -1], [roadX + 3.0, 14.0, -1],
    [-12.0, 23.0, 0], [-48.0, 23.0, 0], [-86.0, 23.0, 0],
    [-22.0, -60.0, 0], [-62.0, -60.0, 0], [-100.0, -60.0, 0],
    [-111.5, -22.0, -1], [0.5, -80.0, -1],
  ];
  lampCoords.forEach(([lx, lz, dir], i) => {
    const ly = sampleY(lx, lz);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.075, 5.4, 8), poleMat);
    pole.position.set(lx, ly + 2.7, lz);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6), poleMat);
    arm.rotation.z = Math.PI / 2 - 0.15;
    arm.position.set(lx + (dir || -1) * 0.38, ly + 5.42, lz);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.10, 0.20), lampHeadMat);
    head.position.set(lx + (dir || -1) * 0.78, ly + 5.44, lz);
    pole.name = `NB_StreetLamp_${i}`;
    roadGrp.add(pole, arm, head);
  });
  root.add(roadGrp);

  // ==================== 3. SHARED NEIGHBORHOOD ARCHITECTURAL MATERIALS ====================
  const eveningWinMats = [];
  const t1WinA = new THREE.MeshStandardMaterial({ color: 0x1d2632, emissive: 0xffc978, emissiveIntensity: 0.0, roughness: 0.15, metalness: 0.35 });
  const t1WinB = new THREE.MeshStandardMaterial({ color: 0x1d2632, emissive: 0xffc978, emissiveIntensity: 0.0, roughness: 0.15, metalness: 0.35 });
  eveningWinMats.push(t1WinA, t1WinB);
  let t1WinIdx = 0;

  const sharedMats = {
    plinth: new THREE.MeshLambertMaterial({ color: 0x8b8e89 }),
    whiteTrim: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.55 }),
    chimney: new THREE.MeshLambertMaterial({ color: 0x26292e }),
    solar: new THREE.MeshStandardMaterial({ color: 0x161b26, roughness: 0.18, metalness: 0.45 }),
    neighborWin: t1WinA,
    getSharedWinMat: () => ((t1WinIdx++ % 3 !== 1) ? t1WinA : t1WinB),
    hedgeGreen: new THREE.MeshLambertMaterial({ color: 0x3b4d22 }),
    hedgeCopper: new THREE.MeshLambertMaterial({ color: 0x5c3024 }),
    woodFence: new THREE.MeshLambertMaterial({ color: 0x6f583e }),
  };

  // ==================== 4. TIER-1 CALIBRATED MULTI-WING NEIGHBOR VILLAS (34 HOUSES LOCKED TO LIDAR!) ====================
  const tier1Grp = new THREE.Group();
  tier1Grp.name = 'Neighborhood_Tier1_ImmediateNeighbors';

  const tier1Specs = [
    // -------- BLOCK A: WEST-2 & WEST-3 NEIGHBORS (Direct neighbors A1, #03, #01, #00, #10, #08, #02 live in directNeighborsBuilder.js!) --------

    // A2. WEST-2 NEIGHBOR (West half of #04): Grey-white L-shaped villa with dark charcoal roof!
    {
      name: 'Neighbor_West2_DarkL',
      x: -51.8, z: 7.8, w: 15.6, d: 8.6, rot: 0.0, eave: 2.8, ridge: 5.4,
      wallHex: 0xdce0e4, roofHex: 0x262a30,
      wings: [
        { ox: 9.3, oz: -3.6, w: 12.2, d: 6.2, rot: Math.PI / 2, eave: 2.7, ridge: 4.8 },
      ],
    },
    // A3. WEST-3 NEIGHBOR (#15 + detached N-S garage #13): Warm light bungalow + grey-brown roof
    {
      name: 'Neighbor_West3_BrownRoof',
      x: -78.0, z: 7.0, w: 18.2, d: 9.2, rot: 0.0, eave: 2.85, ridge: 5.0,
      wallHex: 0xe6e1d5, roofHex: 0x4c423b,
      garages: [
        { ox: 11.5, oz: -10.8, gw: 4.6, gd: 9.8, gh: 2.35, gRoofType: 'gable', gRoofHex: 0x4c423b, gWallHex: 0xe6e1d5, doorSide: 'south' },
      ],
    },

    // -------- BLOCK B: OUTER SOUTH ROW (#02 South-1 White Villa lives in directNeighborsBuilder.js!) --------

    // #06 SW-1 Cool blue-grey 1.5-story villa + attached flat-roofed grey East garage (visible in roof-window view!)
    {
      name: 'Neighbor_SW1_GreyVilla',
      x: -29.5, z: 36.2, w: 15.2, d: 9.0, rot: 0.0, eave: 2.9, ridge: 5.7,
      wallHex: 0x7b8590, roofHex: 0x282b30,
      garages: [
        { ox: 9.2, oz: -2.2, gw: 5.2, gd: 7.4, gh: 2.45, gRoofType: 'flat', gRoofHex: 0x353940, gWallHex: 0x7b8590, doorSide: 'north' },
      ],
      hedge: { ox: -1.0, oz: -6.4, len: 12.0, h: 1.2, type: 'green' },
    },
    // #11 SW-2 White 1.5-story gable villa + attached East white garage
    {
      name: 'Neighbor_SW2_WhiteGable',
      x: -52.5, z: 36.2, w: 14.6, d: 9.0, rot: 0.0, eave: 2.9, ridge: 6.6,
      wallHex: 0xf2f2ee, roofHex: 0x24272c,
      garages: [
        { ox: 9.0, oz: -2.2, gw: 5.0, gd: 7.2, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x24272c, gWallHex: 0xf2f2ee, doorSide: 'north' },
      ],
    },
    // #16 SW-3 White 1-story villa + attached East garage
    {
      name: 'Neighbor_SW3_WhiteVilla',
      x: -76.5, z: 35.0, w: 15.0, d: 8.8, rot: 0.0, eave: 2.7, ridge: 5.1,
      wallHex: 0xefeee8, roofHex: 0x282b30,
      garages: [
        { ox: 9.0, oz: -2.0, gw: 4.8, gd: 6.8, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x282b30, gWallHex: 0xefeee8, doorSide: 'north' },
      ],
    },
    // #24 SW Corner Golden-Ochre 1-story villa with white front porch gable facing South Cross-Street + South lot hedge
    {
      name: 'Neighbor_WestLoop_OchrePorch',
      x: -99.5, z: 35.5, w: 16.2, d: 9.2, rot: 0.0, eave: 2.7, ridge: 4.9,
      wallHex: 0xd9a846, roofHex: 0x3b312b, hasPorch: true, porchSide: -1,
      hedge: { ox: -1.0, oz: 17.0, len: 18.0, h: 1.85, thick: 0.9, type: 'green' },
    },

    // -------- BLOCK C: NW CENTRAL ROW (SOUTH OF NORTH CROSS-STREET Z = -63.0) & WEST LOOP EAST SIDE --------

    // #07 NW-1 Dark-brown hipped-roof villa + SE detached brown garage (dark warm brown walls visible from roof window!)
    {
      name: 'Neighbor_NW1_BrownHipped',
      x: -28.0, z: -40.5, w: 16.2, d: 11.0, rot: 0.0, eave: 2.75, ridge: 5.2,
      wallHex: 0x644e43, roofHex: 0x45352d, roofType: 'hip',
      garages: [
        { ox: 9.5, oz: 6.2, gw: 4.8, gd: 10.4, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x45352d, gWallHex: 0x644e43, doorSide: 'north' },
      ],
    },
    // #12 NW-2 Dark-brown bungalow + SE attached/detached garage
    {
      name: 'Neighbor_NW2_BrownBungalow',
      x: -52.0, z: -45.5, w: 15.6, d: 9.0, rot: 0.0, eave: 2.65, ridge: 5.1,
      wallHex: 0x624d42, roofHex: 0x2c2928,
      garages: [
        { ox: 9.5, oz: 7.0, gw: 5.0, gd: 9.4, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x2c2928, gWallHex: 0x624d42, doorSide: 'north' },
      ],
      hedge: { ox: 0, oz: -7.5, len: 15.0, h: 0.85, type: 'copper' },
    },
    // #18 NW-3 Warm beige bungalow + SE garage
    {
      name: 'Neighbor_NW3_BeigeBungalow',
      x: -74.5, z: -45.5, w: 16.4, d: 9.0, rot: 0.0, eave: 2.7, ridge: 5.2,
      wallHex: 0xdbd3c2, roofHex: 0x453b34,
      garages: [
        { ox: 10.0, oz: 4.5, gw: 4.6, gd: 6.8, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x453b34, gWallHex: 0xdbd3c2, doorSide: 'north' },
      ],
    },
    // #23 West Loop North N-S villa (East side of West Loop Street X = -114.5)
    {
      name: 'Neighbor_WestLoop_NorthNS',
      x: -98.5, z: -38.0, w: 20.8, d: 9.6, rot: Math.PI / 2, eave: 2.9, ridge: 5.1,
      wallHex: 0xe6e2d8, roofHex: 0x4c423b,
    },
    // #22 West Loop Mid N-S villa + North detached garage #21
    {
      name: 'Neighbor_WestLoop_MidNS',
      x: -100.5, z: -3.5, w: 15.6, d: 9.2, rot: Math.PI / 2, eave: 3.0, ridge: 5.2,
      wallHex: 0xebe8e0, roofHex: 0x524840,
      garages: [
        { ox: -12.5, oz: -3.0, gw: 5.0, gd: 9.8, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x2c2f34, gWallHex: 0xebe8e0, doorSide: 'south' },
      ],
    },

    // -------- BLOCK D: NORTH OF NORTH CROSS-STREET (Z < -63.0) & NORTH CUL-DE-SAC --------

    // D1. North Cross-Street East Dark Hipped L-Villa (East half of #20!)
    {
      name: 'Neighbor_NorthCross1_DarkHippedL',
      x: -44.0, z: -78.5, w: 17.0, d: 9.6, rot: 0.0, eave: 2.8, ridge: 5.5,
      wallHex: 0x8e9399, roofHex: 0x25282d, roofType: 'hip',
      wings: [
        { ox: 5.5, oz: 6.0, w: 7.5, d: 7.8, rot: 0.0, eave: 2.8, ridge: 5.3, roofType: 'hip' },
      ],
    },
    // D2. North Cross-Street Mid Grey/White Villa (West half of #20!)
    {
      name: 'Neighbor_NorthCross2_GreyWhite',
      x: -65.5, z: -76.5, w: 14.6, d: 9.0, rot: 0.0, eave: 2.8, ridge: 5.3,
      wallHex: 0xe6e7e9, roofHex: 0x2c2f35,
      garages: [
        { ox: 9.0, oz: 3.5, gw: 5.4, gd: 8.0, gh: 2.45, gRoofType: 'flat', gRoofHex: 0x35383e, gWallHex: 0xe6e7e9, doorSide: 'south' },
      ],
    },
    // #28 North Cross-Street Dark Gable Villa
    {
      name: 'Neighbor_NorthCross3_DarkGable',
      x: -88.6, z: -73.5, w: 18.4, d: 9.2, rot: 0.0, eave: 2.7, ridge: 5.1,
      wallHex: 0xdddfe2, roofHex: 0x26292e,
    },
    // #43 + #48 North Cross-Street West Corner Villa + North garage wing
    {
      name: 'Neighbor_NorthCross4_WestCorner',
      x: -111.5, z: -74.5, w: 16.4, d: 9.0, rot: 0.0, eave: 2.7, ridge: 5.3,
      wallHex: 0xd9d4c7, roofHex: 0x453d37,
      garages: [
        { ox: 6.5, oz: -10.5, gw: 5.0, gd: 12.0, gh: 2.4, gRoofType: 'gable', gRoofHex: 0x453d37, gWallHex: 0xd9d4c7, doorSide: 'south' },
        { ox: -17.0, oz: 2.0, gw: 9.5, gd: 8.0, gh: 2.5, gRoofType: 'gable', gRoofHex: 0x3a3430, gWallHex: 0xd9d4c7, doorSide: 'south' },
      ],
    },
    // #19 North Cul-de-sac West 1.5-Story Dormer Villa (aligned at +70.5° = +1.23 rad parallel to cul-de-sac!)
    {
      name: 'Neighbor_NorthCul_WestDormer15',
      x: -18.7, z: -90.8, w: 14.8, d: 9.0, rot: 1.23, eave: 2.9, ridge: 7.2,
      wallHex: 0xf0efe9, roofHex: 0x3d332d,
      dormer: { side: -1, ox: 0, w: 3.4, h: 1.8 },
      garages: [
        { ox: -15.5, oz: 2.5, gw: 6.0, gd: 5.5, gh: 2.4, gRoofType: 'gable', gRoofHex: 0xb84c2b, gWallHex: 0xf0efe9, doorSide: 'north' },
      ],
    },
    // #17 North Cul-de-sac East Modern 1-Story Villa (aligned at +71° = +1.24 rad!)
    {
      name: 'Neighbor_NorthCul_EastModern1',
      x: 14.0, z: -82.7, w: 17.6, d: 9.4, rot: 1.24, eave: 2.8, ridge: 5.1,
      wallHex: 0xe6e5df, roofHex: 0x26292e,
      garages: [
        { ox: -5.5, oz: 8.0, gw: 6.2, gd: 6.0, gh: 2.45, gRoofType: 'flat', gRoofHex: 0x26292e, gWallHex: 0xe6e5df, doorSide: 'south' },
      ],
    },
    // #26 North Cul-de-sac NE Modern 1.5-Story Villa (aligned at +70° = +1.22 rad!)
    {
      name: 'Neighbor_NorthCul_EastModern2',
      x: 7.1, z: -109.1, w: 15.6, d: 9.4, rot: 1.22, eave: 3.0, ridge: 5.8,
      wallHex: 0xebecee, roofHex: 0x25282e,
      garages: [
        { ox: -2.0, oz: 7.8, gw: 5.8, gd: 5.8, gh: 2.45, gRoofType: 'flat', gRoofHex: 0x25282e, gWallHex: 0xebecee, doorSide: 'south' },
      ],
    },

    // -------- BLOCK E: WEST SIDE OF WEST LOOP STREET (X ≈ -130) --------
    {
      name: 'Neighbor_WestSide_SWCorner',
      x: -132.0, z: 38.5, w: 18.0, d: 10.0, rot: Math.PI / 2, eave: 2.75, ridge: 4.9,
      wallHex: 0xebebe6, roofHex: 0x26292e,
    },
    {
      name: 'Neighbor_WestSide_South',
      x: -130.5, z: 13.0, w: 17.2, d: 9.8, rot: Math.PI / 2, eave: 2.8, ridge: 4.9,
      wallHex: 0xe8e5dc, roofHex: 0x2a2d33, roofType: 'hip',
    },
    {
      name: 'Neighbor_WestSide_Mid',
      x: -131.0, z: -9.0, w: 15.6, d: 9.8, rot: 0.0, eave: 3.0, ridge: 5.7,
      wallHex: 0xd8dce0, roofHex: 0x26292e,
    },
    {
      name: 'Neighbor_WestSide_North15',
      x: -128.8, z: -38.1, w: 18.0, d: 10.0, rot: Math.PI / 2, eave: 2.8, ridge: 7.4,
      wallHex: 0xe6e1d5, roofHex: 0x453b34,
    },

    // -------- BLOCK F: NORTH TWIN-GABLE TOWNHOUSE ROW (ALIGNED AT -19.5° = -0.34 RAD ALONG NORTH FOOTPATH!) --------
    {
      name: 'Neighbor_NorthTownhouse_0',
      x: -16.0, z: -135.5, w: 18.5, d: 9.0, rot: -0.34, eave: 3.0, ridge: 7.2,
      wallHex: 0xeae5db, roofHex: 0x3b322d,
    },
    {
      name: 'Neighbor_NorthTownhouse_1',
      x: -43.5, z: -126.8, w: 19.5, d: 9.0, rot: -0.34, eave: 3.0, ridge: 7.2,
      wallHex: 0xe2ddd2, roofHex: 0x3b322d,
    },
    {
      name: 'Neighbor_NorthTownhouse_2',
      x: -69.5, z: -118.0, w: 19.5, d: 9.2, rot: -0.34, eave: 2.9, ridge: 7.3,
      wallHex: 0xeae5db, roofHex: 0x3b322d,
    },
    {
      name: 'Neighbor_NorthTownhouse_3',
      x: -87.7, z: -113.2, w: 11.5, d: 9.2, rot: -0.34, eave: 3.0, ridge: 7.3,
      wallHex: 0xe2ddd2, roofHex: 0x3b322d,
    },
    {
      name: 'Neighbor_NWCottages_Terracotta',
      x: -112.5, z: -113.0, w: 24.0, d: 9.4, rot: 0.0, eave: 2.8, ridge: 7.0,
      wallHex: 0xefe9dd, roofHex: 0xc2542b,
    },
  ];

  const tier1Footprints = [];
  // Build the 7 bespoke high-detail direct neighbors & their real yards FIRST so footprints clear Tier-2 & trees
  const directNeighbors = buildDirectNeighbors({ sampleY, sharedMats, eveningWinMats, tier1Footprints });
  root.add(directNeighbors.group);

  tier1Specs.forEach((spec) => {
    collectSpecFootprints(spec, tier1Footprints);
    const house = createTier1House(spec, sampleY, sharedMats, eveningWinMats);
    // Outer Tier-1 houses sit outside Villa #45's +-21 m sun shadow frustum -> skip shadow casting!
    if (Math.abs(spec.x) > 25 || Math.abs(spec.z) > 25) {
      house.traverse((o) => { if (o.isMesh) o.castShadow = false; });
    }
    tier1Grp.add(house);
  });
  root.add(tier1Grp);

  // ==================== 5. TIER-2 AUTO-PLACED LIDAR HOUSES (OUTER RING, LAMBERT FAST SHADING!) ====================
  const tier2Grp = new THREE.Group();
  tier2Grp.name = 'Neighborhood_Tier2_LiDARBlocks';
  const t2WallPalette = [0xe8e5dc, 0xd8dce0, 0xdfd1a6, 0x8d352e, 0xcac2b4, 0x76828e];
  const t2RoofPalette = [0x26292e, 0x2c2f34, 0x3a322e, 0xb8522c, 0x453b35];
  const t2WallMats = t2WallPalette.map((hex) => new THREE.MeshLambertMaterial({ color: hex }));
  const t2RoofMats = t2RoofPalette.map((hex) => new THREE.MeshLambertMaterial({ color: hex }));

  const nearAnyRoad = (px, pz, pad) => roadDefs.some((rd) => distPointToPolyline(px, pz, rd.pts) < rd.width / 2 + pad);

  let t2Count = 0;
  for (let i = 0; i < data.buildings.length; i++) {
    const b = data.buildings[i];
    // Skip any LiDAR building already modeled in Tier-1 (precise per-wing footprint check + 4.5 m margin)
    if (pointNearFootprints(b.x, b.z, tier1Footprints, 4.5)) continue;
    // Skip tiny sheds/hedges/noise or anything overlapping a street corridor
    if (b.w * b.d < 48 || nearAnyRoad(b.x, b.z, 3.8)) continue;
    // Skip known trimmed perimeter hedge #27 behind SW ochre house
    if (b.x > -112 && b.x < -88 && b.z > 48 && b.z < 58 && b.type === 'flat') continue;

    const w = Math.min(22, Math.max(6.0, b.w * 0.90));
    const d = Math.min(13.5, Math.max(5.2, b.d * 0.86));
    const eave = Math.max(2.45, Math.min(4.8, b.eave));
    const rise = Math.max(0.95, Math.min(3.5, b.ridge - eave));
    const bType = b.type || 'gable';

    const bg = new THREE.Group();
    bg.position.set(b.x, sampleY(b.x, b.z), b.z);
    bg.rotation.y = -b.rot;

    const wMat = t2WallMats[i % t2WallMats.length];
    const rMat = t2RoofMats[(i * 3 + 1) % t2RoofMats.length];

    const body = new THREE.Mesh(new THREE.BoxGeometry(w, eave + 1.3, d), wMat);
    body.position.y = (eave - 1.3) / 2;
    body.receiveShadow = true;
    bg.add(body);

    let roofMesh;
    if (bType === 'hip') {
      roofMesh = new THREE.Mesh(makeHippedRoofGeo(w, d, rise, 0.30), rMat);
      roofMesh.position.y = eave;
    } else if (bType === 'flat') {
      roofMesh = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.30, d + 0.4), rMat);
      roofMesh.position.y = eave + 0.14;
    } else {
      roofMesh = new THREE.Mesh(makeGableRoofGeo(w, d, rise, 0.28), rMat);
      roofMesh.position.y = eave;
    }
    roofMesh.receiveShadow = true;
    bg.add(roofMesh);

    tier2Grp.add(bg);
    t2Count++;
  }
  root.add(tier2Grp);

  // ==================== 6. REAL-POSITION INSTANCED LIDAR FOREST (CLEARED OFF ROADS & HOUSES!) ====================
  const forestGrp = new THREE.Group();
  forestGrp.name = 'Neighborhood_RealLiDAR_Forest';

  // Clear LiDAR trees off all Tier-1 footprints AND all road/path corridors accounting for crown radius!
  const clearForTree = (t) => !pointNearFootprints(t[0], t[1], tier1Footprints, 2.4) && !nearAnyRoad(t[0], t[1], t[4] * 0.85 + 1.4);
  const conifers = data.trees.filter((t) => t[5] === 1 && clearForTree(t));
  const deciduous = data.trees.filter((t) => t[5] === 0 && clearForTree(t));

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  // 6a. Scots Pine & Nordic Spruce Conifers (Lambert shading = 3-4x faster fragment cost on 900+ trees!)
  if (conifers.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.24, 1.0, 6);
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x4b3828 });
    const conTrunks = new THREE.InstancedMesh(trunkGeo, trunkMat, conifers.length);
    conTrunks.name = 'LiDAR_ConiferTrunks';

    const tierGeo = new THREE.ConeGeometry(1.0, 1.28, 7);
    const conCrownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const tiers = 3;
    const conCrowns = new THREE.InstancedMesh(tierGeo, conCrownMat, conifers.length * tiers);
    conCrowns.name = 'LiDAR_ConiferCrowns';
    conCrowns.castShadow = false;
    conCrowns.receiveShadow = false;

    let ti = 0;
    for (let i = 0; i < conifers.length; i++) {
      const [tx, tz, , th, tr] = conifers[i];
      const ty = sampleY(tx, tz);
      const trunkH = th * 0.62;
      dummy.position.set(tx, ty + trunkH / 2 - 0.15, tz);
      dummy.rotation.set((rand() - 0.5) * 0.06, rand() * 6.28, (rand() - 0.5) * 0.06);
      dummy.scale.set(Math.max(0.8, tr * 0.42), trunkH, Math.max(0.8, tr * 0.42));
      dummy.updateMatrix();
      conTrunks.setMatrixAt(i, dummy.matrix);

      const shade = 0.78 + rand() * 0.34;
      for (let k = 0; k < tiers; k++) {
        const frac = k / (tiers - 1);
        const yC = ty + th * (0.40 + frac * 0.46);
        const rT = tr * (1.06 - frac * 0.46);
        const hT = th * (0.34 - frac * 0.04);
        dummy.position.set(tx + (rand() - 0.5) * 0.2, yC, tz + (rand() - 0.5) * 0.2);
        dummy.rotation.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08);
        dummy.scale.set(rT, hT, rT);
        dummy.updateMatrix();
        conCrowns.setMatrixAt(ti, dummy.matrix);

        const ts = shade * (0.82 + frac * 0.24);
        col.setRGB(0.14 * ts, 0.25 * ts, 0.14 * ts, THREE.SRGBColorSpace);
        conCrowns.setColorAt(ti, col);
        ti++;
      }
    }
    conTrunks.instanceMatrix.needsUpdate = true;
    conCrowns.instanceMatrix.needsUpdate = true;
    if (conCrowns.instanceColor) conCrowns.instanceColor.needsUpdate = true;
    forestGrp.add(conTrunks, conCrowns);
  }

  // 6b. Winter Birch & Deciduous Trees
  if (deciduous.length > 0) {
    const bTrunkGeo = new THREE.CylinderGeometry(0.09, 0.18, 1.0, 6);
    const bTrunkMat = new THREE.MeshLambertMaterial({ color: 0xbcb8ae });
    const decTrunks = new THREE.InstancedMesh(bTrunkGeo, bTrunkMat, deciduous.length);
    decTrunks.name = 'LiDAR_DeciduousTrunks';

    const bCrownGeo = new THREE.DodecahedronGeometry(1.0, 1);
    const bCrownMat = new THREE.MeshLambertMaterial({ color: 0xffffff });
    const decCrowns = new THREE.InstancedMesh(bCrownGeo, bCrownMat, deciduous.length);
    decCrowns.name = 'LiDAR_DeciduousCrowns';

    for (let i = 0; i < deciduous.length; i++) {
      const [tx, tz, , th, tr] = deciduous[i];
      const ty = sampleY(tx, tz);
      const trunkH = th * 0.56;
      dummy.position.set(tx, ty + trunkH / 2 - 0.1, tz);
      dummy.rotation.set((rand() - 0.5) * 0.08, rand() * 6.28, (rand() - 0.5) * 0.08);
      dummy.scale.set(1, trunkH, 1);
      dummy.updateMatrix();
      decTrunks.setMatrixAt(i, dummy.matrix);

      dummy.position.set(tx, ty + th * 0.68, tz);
      dummy.rotation.set(rand() * 2, rand() * 6.28, rand() * 2);
      dummy.scale.set(tr * 0.88, th * 0.34, tr * 0.88);
      dummy.updateMatrix();
      decCrowns.setMatrixAt(i, dummy.matrix);

      const s = 0.78 + rand() * 0.36;
      col.setRGB(0.32 * s, 0.29 * s, 0.23 * s, THREE.SRGBColorSpace);
      decCrowns.setColorAt(i, col);
    }
    decTrunks.instanceMatrix.needsUpdate = true;
    decCrowns.instanceMatrix.needsUpdate = true;
    if (decCrowns.instanceColor) decCrowns.instanceColor.needsUpdate = true;
    forestGrp.add(decTrunks, decCrowns);
  }
  root.add(forestGrp);

  // ==================== 7. EAST ROCKY HILLSIDE OUTCROPS (BERGHÄLLAR) & SE PARK PLAYGROUND ====================
  const landmarkGrp = new THREE.Group();
  landmarkGrp.name = 'Neighborhood_Landmarks_RocksAndPlayground';

  const rockGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const rockMat = new THREE.MeshLambertMaterial({ color: 0x6b7068 });
  const outcropSpecs = [
    [62, -45, 7.5, 0.95, 5.2, 0.3],
    [76, -32, 9.0, 1.15, 6.0, 0.8],
    [84, -12, 8.2, 1.05, 5.8, -0.4],
    [68, -68, 6.5, 0.90, 4.8, 0.5],
    [92, -52, 8.5, 1.10, 5.5, 0.2],
    [72, 6, 6.8, 0.90, 5.0, -0.7],
    [95, 18, 7.4, 0.95, 5.4, 0.4],
  ];
  outcropSpecs.forEach(([rx, rz, sx, sy, sz, rot], ri) => {
    const ry = sampleY(rx, rz);
    const rock = new THREE.Mesh(rockGeo, rockMat);
    rock.name = `EastHill_GraniteOutcrop_${ri}`;
    rock.position.set(rx, ry - sy * 0.35, rz);
    rock.rotation.set(0.08, rot, -0.05);
    rock.scale.set(sx, sy, sz);
    rock.receiveShadow = true;
    landmarkGrp.add(rock);
  });

  // SE Park Clearing Sand Pit & Red Metal Swing Set (placed cleanly East of East Hillside Path!)
  const pgX = 143.0;
  const pgZ = 10.0;
  const pgY = sampleY(pgX, pgZ);
  const pgGrp = new THREE.Group();
  pgGrp.name = 'SE_Park_Playground';
  pgGrp.position.set(pgX, pgY, pgZ);
  const sandPad = new THREE.Mesh(
    new THREE.CircleGeometry(6.5, 20),
    new THREE.MeshStandardMaterial({ color: 0xc8b294, roughness: 0.96 })
  );
  sandPad.rotation.x = -Math.PI / 2;
  sandPad.position.y = 0.05;
  pgGrp.add(sandPad);
  const swingRed = new THREE.MeshStandardMaterial({ color: 0xb82c26, roughness: 0.45, metalness: 0.35 });
  const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 3.6, 8), swingRed);
  topBar.rotation.z = Math.PI / 2;
  topBar.position.y = 2.45;
  pgGrp.add(topBar);
  [-1.7, 1.7].forEach((sx) => {
    [-0.65, 0.65].forEach((sz) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.7, 8), swingRed);
      leg.position.set(sx, 1.25, sz * 0.5);
      leg.rotation.x = sz > 0 ? -0.25 : 0.25;
      pgGrp.add(leg);
    });
  });
  landmarkGrp.add(pgGrp);
  root.add(landmarkGrp);

  // ==================== 8. STATIC DRAW-CALL BATCHING (~2,000 -> ~50 DRAW CALLS!) ====================
  const protectedMats = new Set([lampHeadMat, ...eveningWinMats, ...(directNeighbors.protectedMaterials || [])]);
  const batchStats = optimizeSceneHierarchy(root, {
    boundaries: [terrainGrp, roadGrp, directNeighbors.group, tier1Grp, tier2Grp, landmarkGrp],
    skip: [terrainGrp, forestGrp],
    protectedMaterials: protectedMats,
  });

  return {
    root,
    sampleY,
    stats: {
      tier1Count: tier1Specs.length + directNeighbors.count,
      tier2Count: t2Count,
      treeCount: conifers.length + deciduous.length,
      batchedFrom: batchStats.before,
      batchedTo: batchStats.after,
    },
    setEveningStrength(s) {
      lampHeadMat.emissiveIntensity = 0.25 + s * 2.2;
      directNeighbors.setEveningStrength(s);
      eveningWinMats.forEach((m, i) => {
        const lit = (i % 2 === 0) ? 1.0 : 0.35;
        m.emissiveIntensity = s * 0.95 * lit;
      });
    },
  };
}
