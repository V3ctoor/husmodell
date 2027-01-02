import * as THREE from 'three';
import {
  createLawnGrassTexture,
  createAsphaltTexture,
  createMossyPaverTexture,
  createHedgeTexture,
  createConcretePaverTexture,
  createDeckPlankTexture,
  createWoodGrainTexture,
  createMailbox45Texture,
  createBinNumberTexture,
  createLicensePlateTexture,
} from './textures.js';
import { HOUSE } from './mainFloorBuilder.js';
import { NORTH } from './northWingBuilder.js';
import { EXTERIOR } from './exteriorRoofAndGarageBuilder.js';

// LiDAR & Photogrammetry-Calibrated Property & Garden Boundaries (meters, ~870 m2 Swedish Villa Plot!)
// Real Lantmäteriet 1 m DTM datum: Y = 0.00 m is Main House interior floor (~53.32 m ASL).
export const GARDEN = {
  xWest: -15.60,  // West perimeter green Thuja hedge (LiDAR-calibrated)
  xEast: 10.20,   // East street curb boundary (Width = 25.80 m)
  xStreetEnd: 14.80,
  zNorth: -17.20, // North perimeter green Thuja hedge (LiDAR-calibrated)
  zSouth: 17.20,  // South perimeter green Thuja hedge along South cross-street (Length = 34.40 m!)
  groundY: -0.35, // Base West/South lawn level (35 cm below Main Floor -> 33 cm tall Wooden Deck!)
};

function smooth01(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

// Single-source-of-truth real Lantmäteriet 1 m DTM + LiDAR ground elevation across Villa #45's lot & East Street!
// Matches real DTM/LiDAR checkpoints to ±2 cm:
//  - Garage door (0.80, -11.35): -0.12 m -> slopes 47 cm down to East Street Curb (-0.59 m)!
//  - Porch steps foot (6.35, -2.94): -0.34 m -> slopes 20 cm down to East Street Curb (-0.54 m)!
//  - West & South lawn + Deck flagstones: -0.35 m (33 cm tall 2-step Wooden Deck!)
//  - NW Carport / Greenhouse: smoothly rises to -0.22..-0.26 m!
export function getLotGroundY(x, z) {
  const tStreetN = smooth01(-13.0, -3.0, z);
  const tStreetS = smooth01(-4.0, 8.5, z);
  const yStreet = -0.59 + 0.05 * tStreetN + 0.15 * tStreetS;

  if (x >= GARDEN.xEast) return yStreet;

  // North Driveway & Garage pad (Z <= -8.06): 5.0% downhill slope from Garage door (-0.12 m) to Street Curb (-0.59 m)!
  // Drops cleanly to -0.23..-0.25 m behind Garage West wall (X <= -6.50) so Vedskjul pavers (-0.21 m) sit cleanly above grade!
  const yPadN = -0.12 - 0.11 * smooth01(-4.2, -6.5, x) - 0.03 * smooth01(-8.5, -11.5, x);
  const yDriveN = (x <= EXTERIOR.xGarE)
    ? yPadN
    : -0.12 + (yStreet - (-0.12)) * Math.max(0, Math.min(1, (x - EXTERIOR.xGarE) / (GARDEN.xEast - EXTERIOR.xGarE)));

  // West / South lawn & Porch front walkway zone (Z >= -4.0)
  const yWestSouthBase = -0.35;
  const xSlopeStart = (z >= EXTERIOR.porchZ0 - 0.2 && z <= EXTERIOR.porchZ1 + 0.2) ? 6.25 : EXTERIOR.xHouseE;
  const ySlopeBase = (z >= EXTERIOR.porchZ0 - 0.2 && z <= EXTERIOR.porchZ1 + 0.2) ? -0.34 : -0.35;
  const ySouthZone = (x <= xSlopeStart)
    ? yWestSouthBase
    : ySlopeBase + (yStreet - ySlopeBase) * Math.max(0, Math.min(1, (x - xSlopeStart) / (GARDEN.xEast - xSlopeStart)));

  if (x > EXTERIOR.xHouseE) {
    const wS = smooth01(-8.2, -3.8, z);
    return yDriveN * (1 - wS) + ySouthZone * wS;
  }
  if (x > EXTERIOR.xGarE) {
    const wS = smooth01(-8.2, -7.2, z);
    return yDriveN * (1 - wS) + ySouthZone * wS;
  }
  const wN = smooth01(-7.8, -11.5, z);
  return yWestSouthBase * (1 - wN) + yPadN * wN;
}

// Helper: build a smooth subdivided terrain-hugging surface slab (lawn, sloped driveway, mossy walkway, street!)
function buildTerrainSlopedSurface({
  x0, x1, z0, z1, segX = 12, segZ = 12, yLift = 0, skirtDepth = 0.14,
  uvMode = 'meter', uvScaleX = 4.0, uvScaleZ = 4.0, mat, name, clipFn = null, depressFn = null,
}) {
  const cols = segX + 1;
  const rows = segZ + 1;
  const positions = [];
  const uvs = [];
  const indices = [];

  for (let iz = 0; iz < rows; iz++) {
    const vz = iz / segZ;
    const z = z0 + vz * (z1 - z0);
    for (let ix = 0; ix < cols; ix++) {
      const vx = ix / segX;
      const x = x0 + vx * (x1 - x0);
      const y = getLotGroundY(x, z) + yLift + (depressFn ? depressFn(x, z) : 0);
      positions.push(x, y, z);
      if (uvMode === 'unit') {
        uvs.push(vx, vz);
      } else {
        uvs.push((x - x0) / uvScaleX, (z - z0) / uvScaleZ);
      }
    }
  }

  for (let iz = 0; iz < segZ; iz++) {
    for (let ix = 0; ix < segX; ix++) {
      const cx = x0 + ((ix + 0.5) / segX) * (x1 - x0);
      const cz = z0 + ((iz + 0.5) / segZ) * (z1 - z0);
      if (clipFn && !clipFn(cx, cz)) continue;
      const a = iz * cols + ix;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }

  // Optional crisp perimeter skirt around rectangular slabs (driveway / walkway edges)
  if (skirtDepth > 0 && !clipFn) {
    const addEdge = (getIdx, count, reverse) => {
      const baseV = positions.length / 3;
      for (let i = 0; i < count; i++) {
        const idx = getIdx(i);
        const px = positions[idx * 3];
        const py = positions[idx * 3 + 1];
        const pz = positions[idx * 3 + 2];
        positions.push(px, py, pz, px, py - skirtDepth, pz);
        uvs.push(i / Math.max(1, count - 1), 0, i / Math.max(1, count - 1), 1);
      }
      for (let i = 0; i < count - 1; i++) {
        const v0 = baseV + i * 2;
        const v1 = v0 + 1;
        const v2 = v0 + 2;
        const v3 = v0 + 3;
        if (reverse) indices.push(v0, v2, v1, v1, v2, v3);
        else indices.push(v0, v1, v2, v1, v3, v2);
      }
    };
    addEdge((i) => i, cols, false);
    addEdge((i) => segZ * cols + i, cols, true);
    addEdge((i) => i * cols, rows, true);
    addEdge((i) => i * cols + segX, rows, false);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const mesh = makeMesh(geo, mat, name);
  mesh.castShadow = false;
  return mesh;
}

function makeMesh(geo, mat, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Deterministic lightweight PRNG for organic shrub clusters & twig spacing
function gardenRand(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Helper: tapered trapezoid clipped Swedish Thuja privacy hedge conforming cleanly to sloped terrain!
function createTaperedHedge({ length, baseW = 0.86, topW = 0.56, height = 2.04, axis = 'x', cx = 0, cz = 0, rotY = 0, mat, name }) {
  const shape = new THREE.Shape();
  shape.moveTo(-baseW / 2, -0.12); // embed 12 cm below ground so sloped edge never floats
  shape.lineTo(baseW / 2, -0.12);
  shape.lineTo(topW / 2 + 0.04, height - 0.14);
  shape.lineTo(topW / 2 - 0.04, height);
  shape.lineTo(-topW / 2 + 0.04, height);
  shape.lineTo(-topW / 2 - 0.04, height - 0.14);
  shape.closePath();

  const steps = Math.max(4, Math.ceil(length / 1.5));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: length, steps, bevelEnabled: false });
  geo.translate(0, 0, -length / 2);
  if (axis === 'x') geo.rotateY(Math.PI / 2);
  if (rotY !== 0) geo.rotateY(rotY);

  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const wx = pos.getX(i) + cx;
    const wz = pos.getZ(i) + cz;
    pos.setY(i, pos.getY(i) + getLotGroundY(wx, wz));
    uv.setXY(i, uv.getX(i) * 0.42, uv.getY(i) * 0.45);
  }
  pos.needsUpdate = true;
  uv.needsUpdate = true;
  geo.computeVertexNormals();

  const mesh = makeMesh(geo, mat, name);
  mesh.position.set(cx, 0, cz);
  return mesh;
}

// Helper: organic multi-cluster evergreen shrub/conifer dome (looks natural vs faceted polyhedron!)
function createOrganicShrub({ rx = 0.55, ry = 0.48, rz = 0.55, mat, seed = 11, name }) {
  const g = new THREE.Group();
  g.name = name;
  const rand = gardenRand(seed);
  const core = makeMesh(new THREE.SphereGeometry(1, 14, 10), mat, `${name}_Core`);
  core.scale.set(rx * 0.88, ry * 0.85, rz * 0.88);
  core.position.y = ry * 0.72;
  g.add(core);
  const lobes = 11;
  for (let i = 0; i < lobes; i++) {
    const a = (i / lobes) * Math.PI * 2 + rand() * 0.4;
    const elev = 0.25 + (i % 3) * 0.28;
    const rFactor = 0.34 + rand() * 0.18;
    const rad = Math.min(rx, rz) * rFactor;
    const lobe = makeMesh(new THREE.DodecahedronGeometry(rad, 1), mat, `${name}_L${i}`);
    lobe.scale.set(1.0 + rand() * 0.3, 0.75 + rand() * 0.35, 1.0 + rand() * 0.3);
    lobe.position.set(
      Math.cos(a) * rx * (0.48 - elev * 0.22),
      ry * (0.38 + elev * 0.58),
      Math.sin(a) * rz * (0.48 - elev * 0.22)
    );
    g.add(lobe);
  }
  return g;
}

// Helper: dormant winter multi-stem berry / deciduous twiggy bush (gar_03, gar_05, gar_08!)
function createTwigCluster({ x, z, rx = 0.55, rz = 0.42, count = 24, minH = 0.72, maxH = 1.18, splay = 0.22, soilMat, caneMat, leafMat = null, seed = 41, name }) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, getLotGroundY(x, z), z);
  const rand = gardenRand(seed);

  // Dark mulched soil patch underneath
  const soil = makeMesh(new THREE.CylinderGeometry(1, 1.04, 0.03, 18), soilMat, `${name}_Soil`);
  soil.scale.set(rx, 1, rz);
  soil.position.y = 0.015;
  soil.castShadow = false;
  g.add(soil);

  // Upright/splaying reddish-brown winter canes
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const dist = Math.sqrt(rand()) * 0.82;
    const cx = Math.cos(a) * rx * dist;
    const cz = Math.sin(a) * rz * dist;
    const h = minH + rand() * (maxH - minH);
    const cane = makeMesh(new THREE.CylinderGeometry(0.005, 0.011, h, 5), caneMat, `${name}_Cane_${i}`);
    const leanX = Math.cos(a) * (0.06 + dist * splay) + (rand() - 0.5) * 0.08;
    const leanZ = Math.sin(a) * (0.06 + dist * splay) + (rand() - 0.5) * 0.08;
    cane.position.set(cx + leanX * h * 0.4, h * 0.48, cz + leanZ * h * 0.4);
    cane.rotation.set(leanZ, 0, -leanX);
    g.add(cane);
  }

  // Optional low base winter foliage tufts
  if (leafMat) {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 + rand() * 0.5;
      const lf = makeMesh(new THREE.DodecahedronGeometry(0.11 + rand() * 0.05, 0), leafMat, `${name}_Leaf_${k}`);
      lf.scale.set(1.2, 0.45, 1.2);
      lf.position.set(Math.cos(a) * rx * 0.55, 0.05, Math.sin(a) * rz * 0.55);
      g.add(lf);
    }
  }
  return g;
}

// Helper: sculpted multi-level winter deciduous & gnarled pruned apple/fruit trees (gar_12, gar_13, gar_14, gar_22!)
function createWinterTree({ x, z, height = 5.8, spread = 2.6, trunkR = 0.16, style = 'deciduous', barkMat, soilMat, stakeMat = null, seed = 77, name }) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, getLotGroundY(x, z), z);
  const rand = gardenRand(seed);

  // Dark soil ring around trunk base
  const ringR = style === 'deciduous' ? 0.62 : style === 'apple' ? 0.48 : 0.45;
  const soil = makeMesh(new THREE.CylinderGeometry(ringR, ringR + 0.04, 0.028, 20), soilMat, `${name}_SoilRing`);
  soil.position.y = 0.014;
  soil.castShadow = false;
  g.add(soil);

  // Helper to place a tapered limb segment from pA -> pB
  function addLimb(pA, pB, rBottom, rTop, segs, tag) {
    const dir = new THREE.Vector3().subVectors(pB, pA);
    const len = dir.length();
    if (len < 0.02) return;
    const mesh = makeMesh(new THREE.CylinderGeometry(rTop, rBottom, len, segs), barkMat, tag);
    mesh.position.copy(pA).addScaledVector(dir, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    g.add(mesh);
  }

  if (style === 'apple') {
    // Low gnarled leaning apple tree with wide umbrella boughs (gar_12_west_apple_tree.jpg!)
    const p0 = new THREE.Vector3(0, 0, 0);
    const pTop = new THREE.Vector3(-0.22, 0.86, 0.14);
    addLimb(p0, pTop, trunkR * 1.15, trunkR * 0.82, 10, `${name}_Trunk`);

    const primaryCount = 7;
    for (let i = 0; i < primaryCount; i++) {
      const a = (i / primaryCount) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      const bLen = spread * (0.68 + rand() * 0.28);
      const rise = 0.42 + rand() * 0.45;
      const pMid = new THREE.Vector3(
        pTop.x + Math.cos(a) * bLen * 0.52,
        pTop.y + rise * 0.65,
        pTop.z + Math.sin(a) * bLen * 0.52
      );
      const pEnd = new THREE.Vector3(
        pTop.x + Math.cos(a + (rand() - 0.5) * 0.28) * bLen,
        pTop.y + rise + (rand() - 0.3) * 0.35,
        pTop.z + Math.sin(a + (rand() - 0.5) * 0.28) * bLen
      );
      addLimb(pTop, pMid, trunkR * 0.52, trunkR * 0.34, 7, `${name}_B1_${i}`);
      addLimb(pMid, pEnd, trunkR * 0.34, trunkR * 0.15, 6, `${name}_B2_${i}`);

      // Spreading gnarled twigs & upward water shoots
      for (let t = 0; t < 3; t++) {
        const basePt = t === 0 ? pMid : pEnd;
        const ta = a + (t - 1) * 0.62 + (rand() - 0.5) * 0.3;
        const tLen = 0.55 + rand() * 0.55;
        const pTwig = new THREE.Vector3(
          basePt.x + Math.cos(ta) * tLen * 0.85,
          basePt.y + 0.18 + rand() * 0.48,
          basePt.z + Math.sin(ta) * tLen * 0.85
        );
        addLimb(basePt, pTwig, trunkR * 0.16, 0.012, 5, `${name}_Tw_${i}_${t}`);
      }
    }
    return g;
  }

  if (style === 'young_fruit') {
    // Young pruned West lawn V-forked fruit tree with wooden support stake (gar_22_west_trees.jpg!)
    const p0 = new THREE.Vector3(0, 0, 0);
    const pFork = new THREE.Vector3(-0.08, 0.72, 0.04);
    addLimb(p0, pFork, trunkR * 0.95, trunkR * 0.72, 8, `${name}_Trunk`);
    // Second forked stem leaning slightly outward
    const pStem2 = new THREE.Vector3(-0.34, 1.24, 0.16);
    addLimb(new THREE.Vector3(-0.04, 0.34, 0.02), pStem2, trunkR * 0.62, trunkR * 0.34, 7, `${name}_ForkStem`);

    // Vertical wooden support stake beside trunk (gar_22!)
    if (stakeMat) {
      const stake = makeMesh(new THREE.CylinderGeometry(0.028, 0.032, 1.22, 8), stakeMat, `${name}_SupportStake`);
      stake.position.set(0.24, 0.61, 0.04);
      g.add(stake);
    }

    const roots = [pFork, pStem2];
    for (let i = 0; i < 8; i++) {
      const origin = roots[i % 2];
      const a = (i / 8) * Math.PI * 2 + (rand() - 0.5) * 0.35;
      const bLen = spread * (0.55 + rand() * 0.35);
      const pEnd = new THREE.Vector3(
        origin.x + Math.cos(a) * bLen,
        origin.y + 0.45 + rand() * 0.48,
        origin.z + Math.sin(a) * bLen
      );
      addLimb(origin, pEnd, trunkR * 0.34, 0.016, 6, `${name}_Br_${i}`);
      for (let t = 0; t < 2; t++) {
        const ta = a + (t === 0 ? -0.45 : 0.45);
        const pTw = new THREE.Vector3(
          pEnd.x + Math.cos(ta) * 0.42,
          pEnd.y + 0.14 + rand() * 0.28,
          pEnd.z + Math.sin(ta) * 0.42
        );
        addLimb(pEnd, pTw, 0.018, 0.008, 4, `${name}_Tw_${i}_${t}`);
      }
    }
    return g;
  }

  // Tall stately mature deciduous tree on South Lawn (gar_13_south_trellis_tree.jpg & gar_14_south_tree_street.jpg!)
  const trunkH = height * 0.33; // ~2.05 m clean bole
  const p0 = new THREE.Vector3(0, 0, 0);
  const pCrown = new THREE.Vector3(-0.14, trunkH, 0.06); // gentle natural lean
  addLimb(p0, pCrown, trunkR * 1.12, trunkR * 0.78, 12, `${name}_Trunk`);

  const primaryCount = 7;
  for (let i = 0; i < primaryCount; i++) {
    const a = (i / primaryCount) * Math.PI * 2 + 0.22 + (rand() - 0.5) * 0.2;
    const isLeader = i === 1 || i === 4;
    const bLen = (isLeader ? height * 0.42 : spread * (0.76 + rand() * 0.26));
    const tilt = isLeader ? 0.34 : 0.62 + (i % 2) * 0.22;
    const pMid = new THREE.Vector3(
      pCrown.x + Math.cos(a) * Math.sin(tilt) * bLen * 0.55,
      pCrown.y + Math.cos(tilt) * bLen * 0.55,
      pCrown.z + Math.sin(a) * Math.sin(tilt) * bLen * 0.55
    );
    const pEnd = new THREE.Vector3(
      pCrown.x + Math.cos(a) * Math.sin(tilt * 0.92) * bLen,
      pCrown.y + Math.cos(tilt * 0.85) * bLen,
      pCrown.z + Math.sin(a) * Math.sin(tilt * 0.92) * bLen
    );
    addLimb(pCrown, pMid, trunkR * 0.52, trunkR * 0.32, 8, `${name}_P1_${i}`);
    addLimb(pMid, pEnd, trunkR * 0.32, trunkR * 0.16, 7, `${name}_P2_${i}`);

    // Secondary boughs + delicate winter twigs fanning upward!
    for (let s = 0; s < 3; s++) {
      const basePt = s === 0 ? pMid : pEnd;
      const sa = a + (s - 1) * 0.56 + (rand() - 0.5) * 0.25;
      const sTilt = Math.max(0.22, tilt - 0.12 + (s === 0 ? 0.28 : 0.06));
      const sLen = bLen * (0.42 + rand() * 0.22);
      const pSec = new THREE.Vector3(
        basePt.x + Math.cos(sa) * Math.sin(sTilt) * sLen,
        basePt.y + Math.cos(sTilt) * sLen,
        basePt.z + Math.sin(sa) * Math.sin(sTilt) * sLen
      );
      addLimb(basePt, pSec, trunkR * 0.18, 0.022, 5, `${name}_Sec_${i}_${s}`);

      // Forked terminal winter twigs
      for (let t = 0; t < 2; t++) {
        const ta = sa + (t === 0 ? -0.42 : 0.42);
        const tLen = 0.58 + rand() * 0.42;
        const pTw = new THREE.Vector3(
          pSec.x + Math.cos(ta) * tLen * 0.65,
          pSec.y + tLen * 0.72,
          pSec.z + Math.sin(ta) * tLen * 0.65
        );
        addLimb(pSec, pTw, 0.020, 0.008, 4, `${name}_Tw_${i}_${s}_${t}`);
      }
    }
  }
  return g;
}

// ==================== EXACT-SCALE SCULPTED VEHICLES ====================
// 1. Metallic Crimson-Red Hyundai IONIQ 6 Streamliner (4.855 m L x 1.880 m W x 1.495 m H — gar_01, gar_02, gar_21!)
function createHyundaiIoniq6(x, z, rotY, mats) {
  const car = new THREE.Group();
  car.name = 'Vehicle_Hyundai_IONIQ6_Red';
  const yC = getLotGroundY(x, z);
  const yFront = getLotGroundY(x + Math.cos(rotY) * 1.48, z - Math.sin(rotY) * 1.48);
  const yRear = getLotGroundY(x - Math.cos(rotY) * 1.48, z + Math.sin(rotY) * 1.48);
  car.position.set(x, yC + 0.036, z);
  car.rotation.y = rotY; // Local +X = forward nose!
  car.rotation.z = Math.atan2(yFront - yRear, 2.96); // Pitch car naturally along sloped driveway!

  const L = 4.855, W = 1.88, wheelR = 0.34;

  // Tier 1: Lower aerodynamic body hull up to beltline (full width W = 1.88 m!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(2.38, 0.24);
  hullShape.lineTo(2.41, 0.48);
  hullShape.lineTo(2.14, 0.74);
  hullShape.lineTo(1.30, 0.90);
  hullShape.lineTo(-1.82, 0.96);
  hullShape.lineTo(-2.34, 0.86);
  hullShape.lineTo(-2.40, 0.56);
  hullShape.lineTo(-2.22, 0.25);
  hullShape.lineTo(-1.82, 0.20);
  hullShape.lineTo(2.08, 0.20);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: W - 0.10,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  hullGeo.translate(0, 0, -(W - 0.10) / 2);
  car.add(makeMesh(hullGeo, mats.carRed, 'IONIQ_LowerHull'));

  // Lower black aerodynamic rocker sills + rear diffuser valance
  const sill = makeMesh(new THREE.BoxGeometry(L - 0.26, 0.15, W - 0.04), mats.blackMetal, 'IONIQ_BlackSill');
  sill.position.set(-0.04, 0.27, 0);
  car.add(sill);

  // Tier 2: Narrower tapered fastback streamliner glass greenhouse (tumblehome width = 1.54 m!)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(1.26, 0.88);
  glassShape.lineTo(0.56, 1.38);
  glassShape.lineTo(-0.20, 1.46);
  glassShape.lineTo(-1.04, 1.36);
  glassShape.lineTo(-1.84, 0.96);
  glassShape.lineTo(-1.84, 0.86);
  glassShape.closePath();
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.48,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.02,
    bevelSegments: 2,
  });
  glassGeo.translate(0, 0, -1.48 / 2);
  car.add(makeMesh(glassGeo, mats.carGlass, 'IONIQ_FastbackGreenhouse'));

  // Sweeping painted metallic crimson roof arch & slender C-pillar frame wrapping over glass!
  const roofArch = new THREE.Shape();
  roofArch.moveTo(0.56, 1.38);
  roofArch.lineTo(-0.20, 1.47);
  roofArch.lineTo(-0.98, 1.39);
  roofArch.lineTo(-1.06, 1.34);
  roofArch.lineTo(-0.20, 1.41);
  roofArch.lineTo(0.52, 1.33);
  roofArch.closePath();
  const roofGeo = new THREE.ExtrudeGeometry(roofArch, {
    depth: 1.42,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  roofGeo.translate(0, 0, -1.42 / 2);
  car.add(makeMesh(roofGeo, mats.carRed, 'IONIQ_CrimsonRoofArch'));

  // Crimson outer side roof-rail arches & C-pillars flush along fastback glass (gar_21!)
  [-0.73, 0.73].forEach((rz, si) => {
    const aPil = makeMesh(new THREE.BoxGeometry(0.84, 0.055, 0.055), mats.carRed, `IONIQ_APillar_${si}`);
    aPil.position.set(0.91, 1.13, rz);
    aPil.rotation.z = -0.62;
    const cPil = makeMesh(new THREE.BoxGeometry(0.88, 0.075, 0.055), mats.carRed, `IONIQ_CPillar_${si}`);
    cPil.position.set(-1.44, 1.16, rz);
    cPil.rotation.z = 0.46;
    car.add(aPil, cPil);
  });

  // Black roof shark-fin antenna (gar_21!)
  const fin = makeMesh(new THREE.BoxGeometry(0.18, 0.075, 0.04), mats.blackMetal, 'IONIQ_SharkFin');
  fin.position.set(-0.88, 1.44, 0);
  fin.rotation.z = 0.16;
  car.add(fin);

  // Iconic IONIQ 6 whale-tail rear spoiler (black base + silver upper edge, gar_01 & gar_02!)
  const spoiler = makeMesh(new THREE.BoxGeometry(0.32, 0.055, W - 0.16), mats.blackMetal, 'IONIQ_WhaleTailSpoiler');
  spoiler.position.set(-1.96, 1.03, 0);
  spoiler.rotation.z = 0.20;
  car.add(spoiler);
  const spoilerTrim = makeMesh(new THREE.BoxGeometry(0.20, 0.025, W - 0.22), mats.silverMetal, 'IONIQ_SpoilerSilverLip');
  spoilerTrim.position.set(-2.02, 1.055, 0);
  spoilerTrim.rotation.z = 0.20;
  car.add(spoilerTrim);

  // Iconic full-width smoked pixel taillight bar + thin crimson glow + silver Hyundai oval badge (gar_01, gar_02!)
  const tailHousing = makeMesh(new THREE.BoxGeometry(0.06, 0.11, W - 0.16), mats.carGlass, 'IONIQ_PixelBarHousing');
  tailHousing.position.set(-2.41, 0.72, 0);
  car.add(tailHousing);
  const tailGlow = makeMesh(
    new THREE.BoxGeometry(0.04, 0.035, W - 0.22),
    new THREE.MeshStandardMaterial({ color: 0xee2432, emissive: 0xc21420, emissiveIntensity: 0.75 }),
    'IONIQ_PixelTailLED'
  );
  tailGlow.position.set(-2.435, 0.72, 0);
  car.add(tailGlow);
  const badge = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.02, 14), mats.silverMetal, 'IONIQ_RearEmblem');
  badge.scale.set(0.65, 1, 1.35);
  badge.rotation.z = Math.PI / 2 - 0.25;
  badge.position.set(-2.34, 0.85, 0);
  car.add(badge);

  // Front LED pixel headlamps + crimson side mirrors + Swedish license plates
  [-0.64, 0.64].forEach((hz, i) => {
    const hl = makeMesh(new THREE.BoxGeometry(0.18, 0.08, 0.34), mats.headlightGlass, `IONIQ_Headlight_${i}`);
    hl.position.set(2.36, 0.60, hz);
    hl.rotation.z = -0.25;
    car.add(hl);
    const mir = makeMesh(new THREE.BoxGeometry(0.18, 0.09, 0.17), mats.carRed, `IONIQ_Mirror_${i}`);
    mir.position.set(0.86, 0.98, hz > 0 ? W / 2 + 0.05 : -W / 2 - 0.05);
    car.add(mir);
  });
  const plateR = makeMesh(new THREE.PlaneGeometry(0.52, 0.115), mats.licensePlate, 'IONIQ_PlateRear');
  plateR.rotation.y = -Math.PI / 2;
  plateR.position.set(-2.43, 0.44, 0);
  car.add(plateR);
  const plateF = makeMesh(new THREE.PlaneGeometry(0.52, 0.115), mats.licensePlate, 'IONIQ_PlateFront');
  plateF.rotation.y = Math.PI / 2;
  plateF.position.set(2.46, 0.38, 0);
  car.add(plateF);

  // 4 dark-grey aero alloy wheels (wheelbase 2.95 m!)
  [[-1.475, -W / 2 + 0.10], [-1.475, W / 2 - 0.10], [1.475, -W / 2 + 0.10], [1.475, W / 2 - 0.10]].forEach(([wx, wz], i) => {
    const tire = makeMesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.23, 20), mats.tireBlack, `IONIQ_Wheel_${i}`);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, wheelR, wz);
    car.add(tire);
    const rim = makeMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.245, 14), mats.darkAlloy, `IONIQ_Rim_${i}`);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(wx, wheelR, wz);
    car.add(rim);
  });
  return car;
}

// 2. Polar White Citroën C3 Hatchback with Black Fender Flares, Floating Roof & White-Trim Airbumps (3.996 x 1.75 x 1.49 m — gar_16, gar_18, gar_20!)
function createCitroenC3(x, z, rotY, mats) {
  const car = new THREE.Group();
  car.name = 'Vehicle_Citroen_C3_White';
  const yC = getLotGroundY(x, z);
  const yFront = getLotGroundY(x + Math.cos(rotY) * 1.27, z - Math.sin(rotY) * 1.27);
  const yRear = getLotGroundY(x - Math.cos(rotY) * 1.27, z + Math.sin(rotY) * 1.27);
  car.position.set(x, yC + 0.036, z);
  car.rotation.y = rotY; // Local +X = forward nose!
  car.rotation.z = Math.atan2(yFront - yRear, 2.54); // Pitch car naturally along sloped driveway!

  const W = 1.75, wheelR = 0.31;

  // Tier 1: Rounded white lower body hull up to window beltline (full width W = 1.75 m!)
  const hullShape = new THREE.Shape();
  hullShape.moveTo(1.94, 0.25);
  hullShape.lineTo(1.98, 0.56);
  hullShape.lineTo(1.82, 0.86);
  hullShape.lineTo(1.06, 0.94);
  hullShape.lineTo(-1.84, 0.96);
  hullShape.lineTo(-1.97, 0.66);
  hullShape.lineTo(-1.92, 0.26);
  hullShape.lineTo(1.76, 0.22);
  hullShape.closePath();

  const hullGeo = new THREE.ExtrudeGeometry(hullShape, {
    depth: W - 0.10,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.04,
    bevelSegments: 3,
  });
  hullGeo.translate(0, 0, -(W - 0.10) / 2);
  car.add(makeMesh(hullGeo, mats.carWhite, 'C3_LowerHull'));

  // Black lower sills & black rear bumper lower valance (gar_16!)
  const sill = makeMesh(new THREE.BoxGeometry(3.84, 0.15, W - 0.04), mats.blackMetal, 'C3_BlackSill');
  sill.position.set(-0.02, 0.26, 0);
  car.add(sill);
  const rearDiff = makeMesh(new THREE.BoxGeometry(0.16, 0.24, W - 0.26), mats.blackMetal, 'C3_RearBumperTrim');
  rearDiff.position.set(-1.96, 0.34, 0);
  car.add(rearDiff);

  // Tier 2: Wrap-around dark tinted hatchback greenhouse with black A/B/C pillars (width = 1.48 m!)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(1.04, 0.92);
  glassShape.lineTo(0.46, 1.42);
  glassShape.lineTo(-1.46, 1.38);
  glassShape.lineTo(-1.82, 0.94);
  glassShape.closePath();
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.42,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.015,
    bevelSegments: 2,
  });
  glassGeo.translate(0, 0, -1.42 / 2);
  car.add(makeMesh(glassGeo, mats.carGlass, 'C3_GreenhouseGlass'));

  // Signature Polar-White "Floating Roof" cap & crisp white rear C-pillar sail (gar_15, gar_16, gar_18!)
  const roofCap = makeMesh(new THREE.BoxGeometry(1.94, 0.085, 1.44), mats.carWhite, 'C3_FloatingRoof');
  roofCap.position.set(-0.50, 1.445, 0);
  roofCap.rotation.z = 0.02;
  car.add(roofCap);
  [-0.71, 0.71].forEach((cz, si) => {
    const cSail = makeMesh(new THREE.BoxGeometry(0.28, 0.44, 0.06), mats.carWhite, `C3_CPillarSail_${si}`);
    cSail.position.set(-1.46, 1.14, cz);
    cSail.rotation.z = -0.34;
    car.add(cSail);
  });

  // Signature black side Airbump pods + crisp white front capsule accent on BOTH doors (proud & unmistakably visible — gar_16!)
  [-1, 1].forEach((side, si) => {
    const sz = side * (W / 2 + 0.022);
    const bump = makeMesh(new THREE.BoxGeometry(1.48, 0.19, 0.042), mats.blackMetal, `C3_Airbump_${si}`);
    bump.position.set(-0.08, 0.56, sz);
    car.add(bump);
    const whiteOutline = makeMesh(new THREE.BoxGeometry(0.30, 0.11, 0.052), mats.carWhite, `C3_AirbumpWhite_${si}`);
    whiteOutline.position.set(0.46, 0.56, sz);
    car.add(whiteOutline);
    const whiteInner = makeMesh(new THREE.BoxGeometry(0.22, 0.062, 0.058), mats.blackMetal, `C3_AirbumpInner_${si}`);
    whiteInner.position.set(0.46, 0.56, sz);
    car.add(whiteInner);

    // Gloss black side mirrors, rounded red rear taillights & slim upper front LED DRLs (gar_16, gar_20!)
    const mir = makeMesh(new THREE.BoxGeometry(0.15, 0.11, 0.17), mats.blackMetal, `C3_Mirror_${si}`);
    mir.position.set(0.68, 1.00, side * (W / 2 + 0.04));
    car.add(mir);
    const tail = makeMesh(
      new THREE.BoxGeometry(0.16, 0.21, 0.28),
      new THREE.MeshStandardMaterial({ color: 0xb81622, roughness: 0.22, metalness: 0.2 }),
      `C3_Taillight_${si}`
    );
    tail.position.set(-1.94, 0.78, side * (W / 2 - 0.19));
    car.add(tail);
    const drl = makeMesh(new THREE.BoxGeometry(0.12, 0.065, 0.36), mats.headlightGlass, `C3_FrontDRL_${si}`);
    drl.position.set(1.94, 0.78, side * (W / 2 - 0.24));
    car.add(drl);
  });

  // Rear roof antenna + Swedish plates
  const ant = makeMesh(new THREE.CylinderGeometry(0.006, 0.01, 0.18, 6), mats.blackMetal, 'C3_RoofAntenna');
  ant.position.set(-1.12, 1.54, 0);
  ant.rotation.z = 0.38;
  car.add(ant);
  const plateR = makeMesh(new THREE.PlaneGeometry(0.48, 0.11), mats.licensePlate, 'C3_PlateRear');
  plateR.rotation.y = -Math.PI / 2;
  plateR.position.set(-2.025, 0.48, 0);
  car.add(plateR);
  const plateF = makeMesh(new THREE.PlaneGeometry(0.48, 0.11), mats.licensePlate, 'C3_PlateFront');
  plateF.rotation.y = Math.PI / 2;
  plateF.position.set(2.035, 0.42, 0);
  car.add(plateF);

  // 4 black fender wheel-arch flares + tires + bright silver 8-petal hubcaps (wheelbase 2.54 m — gar_16!)
  [[-1.27, -1], [-1.27, 1], [1.27, -1], [1.27, 1]].forEach(([wx, side], i) => {
    const wz = side * (W / 2 - 0.09);
    const flare = makeMesh(new THREE.TorusGeometry(wheelR + 0.045, 0.045, 8, 16, Math.PI), mats.blackMetal, `C3_FenderFlare_${i}`);
    flare.position.set(wx, wheelR + 0.02, side * (W / 2 - 0.01));
    car.add(flare);
    const tire = makeMesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.21, 20), mats.tireBlack, `C3_Tire_${i}`);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, wheelR, wz);
    car.add(tire);
    const cap = makeMesh(new THREE.CylinderGeometry(0.205, 0.205, 0.225, 16), mats.silverMetal, `C3_Hubcap_${i}`);
    cap.rotation.x = Math.PI / 2;
    cap.position.set(wx, wheelR, wz);
    car.add(cap);
  });
  return car;
}

export function buildGardenScene() {
  const root = new THREE.Group();
  root.name = 'Property_Garden_Greenhouse_And_Vehicles';

  // ==================== MATERIALS ====================
  const grassTex = createLawnGrassTexture();
  const asphaltTex = createAsphaltTexture();
  const mossyPaverTex = createMossyPaverTexture();
  const greenHedgeTex = createHedgeTexture(false);
  const redHedgeTex = createHedgeTexture(true);
  const paverTex = createConcretePaverTexture();
  const deckTexNS = createDeckPlankTexture(false);
  const deckTexEW = createDeckPlankTexture(true);
  const woodTex = createWoodGrainTexture(114, 82, 52, 610);
  const weatheredWoodTex = createWoodGrainTexture(102, 86, 68, 618);
  const pinePlankTex = createWoodGrainTexture(208, 178, 134, 624);
  const mailbox45Tex = createMailbox45Texture();
  const bin1Tex = createBinNumberTexture('1');
  const bin2Tex = createBinNumberTexture('2');
  const plateTex = createLicensePlateTexture();

  const mats = {
    grass: new THREE.MeshStandardMaterial({ name: 'Garden_LawnGrass', map: grassTex, roughness: 0.96 }),
    asphalt: new THREE.MeshStandardMaterial({ name: 'Driveway_Asphalt', map: asphaltTex, roughness: 0.84 }),
    mossyPaver: new THREE.MeshStandardMaterial({ name: 'Porch_MossyStonePavers', map: mossyPaverTex, roughness: 0.88 }),
    streetAsphalt: new THREE.MeshStandardMaterial({ name: 'Street_RoadSurface', color: 0x42454c, roughness: 0.88 }),
    curbStone: new THREE.MeshStandardMaterial({ name: 'Street_CurbConcrete', color: 0x9b9d96, roughness: 0.88 }),
    gravelStrip: new THREE.MeshStandardMaterial({ name: 'House_FoundationGravel', color: 0x7d7e78, roughness: 0.95 }),
    paver: new THREE.MeshStandardMaterial({ name: 'Garden_ConcretePavers', map: paverTex, roughness: 0.86 }),
    paleBlock: new THREE.MeshStandardMaterial({ name: 'GH_EdgingBlock', color: 0xc8c3b8, roughness: 0.9 }),
    deckWoodNS: new THREE.MeshStandardMaterial({ name: 'Deck_WeatheredStepsNS', map: deckTexNS, roughness: 0.72 }),
    deckWoodEW: new THREE.MeshStandardMaterial({ name: 'Deck_WeatheredStepsEW', map: deckTexEW, roughness: 0.72 }),
    deckFascia: new THREE.MeshStandardMaterial({ name: 'Deck_DarkRiserTimber', color: 0x564334, roughness: 0.74 }),
    hedgeGreen: new THREE.MeshStandardMaterial({ name: 'Hedge_TrimmedThuja', map: greenHedgeTex, roughness: 0.96 }),
    hedgeRed: new THREE.MeshStandardMaterial({ name: 'Hedge_FrontBarberry', map: redHedgeTex, roughness: 0.94 }),
    redTwig: new THREE.MeshStandardMaterial({ name: 'Hedge_WinterTwigs', color: 0x6c3626, roughness: 0.94 }),
    shrubGreen: new THREE.MeshStandardMaterial({ name: 'Garden_OrnamentalShrub', color: 0x576b2d, roughness: 0.95 }),
    shrubDarkGreen: new THREE.MeshStandardMaterial({ name: 'Garden_IvyGroundcover', color: 0x365224, roughness: 0.93 }),
    shrubCopper: new THREE.MeshStandardMaterial({ name: 'Garden_CotoneasterCopper', color: 0x7c5a2c, roughness: 0.92 }),
    sedgeGrass: new THREE.MeshStandardMaterial({ name: 'Garden_OrnamentalSedge', color: 0x506e46, roughness: 0.9 }),
    bark: new THREE.MeshStandardMaterial({ name: 'Tree_WinterBark', color: 0x4b4036, roughness: 0.95 }),
    caneBrown: new THREE.MeshStandardMaterial({ name: 'Berry_WinterCanes', color: 0x68422c, roughness: 0.92 }),
    ghFrame: new THREE.MeshStandardMaterial({ name: 'Greenhouse_BlackAlum', color: 0x1e2226, roughness: 0.35, metalness: 0.7 }),
    ghPoly: new THREE.MeshStandardMaterial({ name: 'Greenhouse_Polycarbonate', color: 0xe4ece2, roughness: 0.25, transparent: true, opacity: 0.56, side: THREE.DoubleSide }),
    compostGreen: new THREE.MeshStandardMaterial({ name: 'Composter_GreenPlastic', color: 0x169c60, roughness: 0.42 }),
    weedMatBlack: new THREE.MeshStandardMaterial({ name: 'Garden_BlackWeedMat', color: 0x1c1e22, roughness: 0.92 }),
    leafMulch: new THREE.MeshStandardMaterial({ name: 'Compost_BrownLeaves', color: 0x4d3826, roughness: 0.96 }),
    binGrey: new THREE.MeshStandardMaterial({ name: 'TrashBin_DarkGrey', color: 0x3a3e45, roughness: 0.52 }),
    bin1Front: new THREE.MeshStandardMaterial({ name: 'TrashBin_Front1', map: bin1Tex, roughness: 0.52 }),
    bin2Front: new THREE.MeshStandardMaterial({ name: 'TrashBin_Front2', map: bin2Tex, roughness: 0.52 }),
    mailboxFront: new THREE.MeshStandardMaterial({ name: 'Mailbox_Front45', map: mailbox45Tex, roughness: 0.48, metalness: 0.35 }),
    woodRack: new THREE.MeshStandardMaterial({ name: 'BinEnclosure_Wood', map: woodTex, roughness: 0.76 }),
    weatheredTimber: new THREE.MeshStandardMaterial({ name: 'Garden_WeatheredTimber', map: weatheredWoodTex, roughness: 0.85 }),
    rawPine: new THREE.MeshStandardMaterial({ name: 'GH_RawPinePlank', map: pinePlankTex, roughness: 0.75 }),
    whiteMetal: new THREE.MeshStandardMaterial({ name: 'Deck_WhiteAFrame', color: 0xf2f2ee, roughness: 0.45 }),
    creamPot: new THREE.MeshStandardMaterial({ name: 'Deck_CreamFlowerPot', color: 0xd8d4c8, roughness: 0.65 }),
    stepLed: new THREE.MeshStandardMaterial({ name: 'Deck_StepLED', color: 0xfff8e2, emissive: 0xffdf99, emissiveIntensity: 2.2 }),
    galvPole: new THREE.MeshStandardMaterial({ name: 'StreetLamp_Galvanized', color: 0xa4aab0, roughness: 0.36, metalness: 0.72 }),
    utilityGrey: new THREE.MeshStandardMaterial({ name: 'Street_UtilityBoxGrey', color: 0x9fa5aa, roughness: 0.6, metalness: 0.25 }),
    carRed: new THREE.MeshStandardMaterial({ name: 'Hyundai_CrimsonRed', color: 0xae1428, roughness: 0.18, metalness: 0.54 }),
    carWhite: new THREE.MeshStandardMaterial({ name: 'Citroen_PolarWhite', color: 0xf2f4f6, roughness: 0.22, metalness: 0.20 }),
    carGlass: new THREE.MeshStandardMaterial({ name: 'Car_TintedGlass', color: 0x1a222b, roughness: 0.08, metalness: 0.42 }),
    headlightGlass: new THREE.MeshStandardMaterial({ name: 'Car_Headlight', color: 0xe6edf4, emissive: 0xcfdce8, emissiveIntensity: 0.25, roughness: 0.15 }),
    tireBlack: new THREE.MeshStandardMaterial({ name: 'Car_RubberTire', color: 0x1c1e21, roughness: 0.86 }),
    darkAlloy: new THREE.MeshStandardMaterial({ name: 'Car_DarkAlloyRim', color: 0x3b4048, roughness: 0.32, metalness: 0.75 }),
    blackMetal: new THREE.MeshStandardMaterial({ name: 'Garden_BlackMetal', color: 0x1d2025, roughness: 0.4, metalness: 0.58 }),
    silverMetal: new THREE.MeshStandardMaterial({ name: 'Car_SilverHubcap', color: 0xd4d9e0, roughness: 0.26, metalness: 0.76 }),
    licensePlate: new THREE.MeshStandardMaterial({ name: 'Car_SwedishPlate', map: plateTex, roughness: 0.4 }),
    bucketWhite: new THREE.MeshStandardMaterial({ name: 'GH_WhiteBucket', color: 0xededeb, roughness: 0.42 }),
    bucketPink: new THREE.MeshStandardMaterial({ name: 'GH_PinkRimBin', color: 0xd85880, roughness: 0.48 }),
    terraPot: new THREE.MeshStandardMaterial({ name: 'GH_TerracottaPot', color: 0xa65a3c, roughness: 0.82 }),
    limePot: new THREE.MeshStandardMaterial({ name: 'GH_LimePot', color: 0x74ad48, roughness: 0.55 }),
    blueCan: new THREE.MeshStandardMaterial({ name: 'GH_BlueWateringCan', color: 0x1d3f8a, roughness: 0.42 }),
    wireMesh: new THREE.MeshStandardMaterial({ name: 'Compost_WireMesh', color: 0x363b40, roughness: 0.5, metalness: 0.7 }),
  };

  // ==================== 1. REAL-DTM SLOPED LAWN, DRIVEWAY, MOSSY WALKWAY APRON, FOUNDATION GRAVEL & STREET ====================
  {
    const gW = GARDEN.xEast - GARDEN.xWest; // 25.80 m
    const gL = GARDEN.zSouth - GARDEN.zNorth; // 34.40 m

    // Rounded-SE corner curve points (exact SE barberry hedge & street corner)
    const seEdgePts = [
      [GARDEN.xEast, 12.60],
      [9.90, 14.25],
      [9.14, 15.76],
      [8.02, 16.86],
      [6.55, 17.52],
    ];
    // Clip check keeping lawn inside rounded SE curve
    const insideRoundedSE = (px, pz) => {
      if (px <= 6.55 || pz <= 12.60) return true;
      const nx = (px - 6.55) / (GARDEN.xEast - 6.55);
      const nz = (pz - 12.60) / (17.52 - 12.60);
      return nx * nx + nz * nz <= 1.04;
    };

    // Depress lawn vertices cleanly by -12 cm underneath buildings, driveway, walkway, altan & vedskjul pavers
    // so green lawn triangles NEVER poke through the driveway by the garage or the paver yard behind the garage!
    const lawnUnderHardscape = (px, pz) => {
      // Main House + Utility + Garage footprint
      if (px >= EXTERIOR.xHouseW + 0.15 && px <= EXTERIOR.xHouseE - 0.15 && pz >= EXTERIOR.zHouseN + 0.15 && pz <= EXTERIOR.zHouseS - 0.15) return -0.14;
      if (px >= EXTERIOR.xGarW + 0.10 && px <= EXTERIOR.xGarE + 0.05 && pz >= EXTERIOR.zGarN + 0.10 && pz <= EXTERIOR.zHouseN + 0.15) return -0.14;
      // Uterum + Altan footprint
      if (px >= NORTH.xSunW - 0.20 && px <= EXTERIOR.xHouseW + 0.15 && pz >= EXTERIOR.zHouseN + 0.05 && pz <= NORTH.zDeckS + 0.25) return -0.14;
      // Vedskjul (behind Garage pavers!)
      if (px >= EXTERIOR.xCarportW - 0.25 && px <= EXTERIOR.xGarW + 0.15 && pz >= EXTERIOR.zCarportN - 0.25 && pz <= EXTERIOR.zHouseN + 0.15) return -0.14;
      // Sloped Asphalt Driveway (North & South bays) & Mossy Front Walkway
      if (px >= EXTERIOR.xGarE - 0.15 && px <= GARDEN.xEast + 0.05 && pz >= EXTERIOR.zGarN + 0.20 && pz <= EXTERIOR.zHouseN + 0.10) return -0.14;
      if (px >= 5.32 && px <= GARDEN.xEast + 0.05 && pz >= EXTERIOR.zHouseN - 0.10 && pz <= EXTERIOR.porchZ0 - 0.08) return -0.14;
      if (px >= 5.85 && px <= GARDEN.xEast + 0.05 && pz >= EXTERIOR.porchZ0 + 0.08 && pz <= EXTERIOR.porchZ1 - 0.08) return -0.14;
      return 0;
    };

    // High-resolution (0.5 m) sloped lawn surface conforming smoothly to real Lantmäteriet 1 m DTM elevation!
    const lawn = buildTerrainSlopedSurface({
      x0: GARDEN.xWest, x1: GARDEN.xEast, z0: GARDEN.zNorth, z1: 17.52,
      segX: 52, segZ: 68, yLift: 0.0, skirtDepth: 0,
      uvMode: 'unit', mat: mats.grass, name: 'Property_LawnBase', clipFn: insideRoundedSE, depressFn: lawnUnderHardscape,
    });
    root.add(lawn);

    // Asphalt SE corner apron tucked beneath the clipped SE lawn curve at real SE street elevation
    const seApron = buildTerrainSlopedSurface({
      x0: 6.00, x1: 10.60, z0: 12.20, z1: 17.90,
      segX: 6, segZ: 6, yLift: -0.025, skirtDepth: 0.12,
      uvMode: 'meter', uvScaleX: 3.0, uvScaleZ: 3.0, mat: mats.streetAsphalt, name: 'SE_Corner_AsphaltApron',
    });
    root.add(seApron);

    // Warm Reddish-Brown Damp Sloped Asphalt Driveway (slopes 47 cm down from Garage -0.12 m -> Street -0.59 m!)
    const zDriveN0 = EXTERIOR.zGarN + 0.05; // -13.65
    const zDriveN1 = EXTERIOR.zHouseN;      // -8.06
    const driveN = buildTerrainSlopedSurface({
      x0: EXTERIOR.xGarE - 0.12, x1: GARDEN.xEast, z0: zDriveN0, z1: zDriveN1,
      segX: 16, segZ: 6, yLift: 0.028, skirtDepth: 0.07,
      uvMode: 'meter', uvScaleX: 3.2, uvScaleZ: 3.2, mat: mats.asphalt, name: 'Driveway_AsphaltNorth',
    });
    root.add(driveN);

    const zDriveS1 = EXTERIOR.porchZ0;      // -4.14
    const driveS = buildTerrainSlopedSurface({
      x0: 5.20, x1: GARDEN.xEast, z0: zDriveN1 - 0.05, z1: zDriveS1,
      segX: 10, segZ: 6, yLift: 0.028, skirtDepth: 0.07,
      uvMode: 'meter', uvScaleX: 3.2, uvScaleZ: 3.2, mat: mats.asphalt, name: 'Driveway_AsphaltSouth',
    });
    root.add(driveS);

    // Scattered small grey border pebbles along sloped North driveway-to-grass edge
    const pebRand = gardenRand(204);
    for (let p = 0; p < 22; p++) {
      const px = 2.4 + p * 0.34 + (pebRand() - 0.5) * 0.14;
      const pz = zDriveN0 + (pebRand() - 0.5) * 0.12;
      const peb = makeMesh(new THREE.BoxGeometry(0.11 + pebRand() * 0.08, 0.024, 0.09 + pebRand() * 0.06), mats.curbStone, `Drive_Pebble_${p}`);
      peb.position.set(px, getLotGroundY(px, pz) + 0.018, pz);
      peb.rotation.y = pebRand() * 3.14;
      peb.castShadow = false;
      root.add(peb);
    }

    // Sloped Mossy Lichen-Mottled Concrete Stone Paver Front Porch Apron (slopes -0.34 m at Porch steps -> -0.54 m at Curb!)
    const walk = buildTerrainSlopedSurface({
      x0: 5.75, x1: GARDEN.xEast, z0: EXTERIOR.porchZ0, z1: EXTERIOR.porchZ1,
      segX: 8, segZ: 3, yLift: 0.025, skirtDepth: 0.06,
      uvMode: 'meter', uvScaleX: 2.2, uvScaleZ: 2.2, mat: mats.mossyPaver, name: 'FrontPorch_MossyWalkway',
    });
    root.add(walk);

    // Sloped concrete curb edging framing the South side of the mossy walkway
    const walkCurbS = buildTerrainSlopedSurface({
      x0: 5.70, x1: GARDEN.xEast, z0: EXTERIOR.porchZ1 - 0.01, z1: EXTERIOR.porchZ1 + 0.08,
      segX: 8, segZ: 1, yLift: 0.042, skirtDepth: 0.06,
      uvMode: 'meter', uvScaleX: 1.0, uvScaleZ: 1.0, mat: mats.curbStone, name: 'Walkway_SouthCurb',
    });
    root.add(walkCurbS);

    // Narrow grey gravel foundation splash strips hugging East, South & West house plinths (at -0.35 m lawn grade!)
    const gravE = buildTerrainSlopedSurface({
      x0: EXTERIOR.xHouseE + 0.02, x1: EXTERIOR.xHouseE + 0.30, z0: EXTERIOR.porchZ1, z1: EXTERIOR.zHouseS,
      segX: 1, segZ: 8, yLift: 0.012, skirtDepth: 0, mat: mats.gravelStrip, name: 'Gravel_EastPlinth',
    });
    const gravS = buildTerrainSlopedSurface({
      x0: EXTERIOR.xHouseW - 0.28, x1: EXTERIOR.xHouseE + 0.28, z0: EXTERIOR.zHouseS + 0.02, z1: EXTERIOR.zHouseS + 0.30,
      segX: 6, segZ: 1, yLift: 0.012, skirtDepth: 0, mat: mats.gravelStrip, name: 'Gravel_SouthPlinth',
    });
    const zGravW0 = NORTH.zDeckS + 0.78;
    const gravW = buildTerrainSlopedSurface({
      x0: EXTERIOR.xHouseW - 0.30, x1: EXTERIOR.xHouseW - 0.02, z0: zGravW0, z1: EXTERIOR.zHouseS,
      segX: 1, segZ: 6, yLift: 0.012, skirtDepth: 0, mat: mats.gravelStrip, name: 'Gravel_WestPlinth',
    });
    root.add(gravE, gravS, gravW);

    // Sloped Residential Street Surface & Concrete Curb along East lot boundary (matches real N-S street grade!)
    const street = buildTerrainSlopedSurface({
      x0: GARDEN.xEast, x1: GARDEN.xStreetEnd, z0: GARDEN.zNorth - 1.0, z1: GARDEN.zSouth + 1.0,
      segX: 2, segZ: 22, yLift: -0.022, skirtDepth: 0.12,
      uvMode: 'meter', uvScaleX: 4.0, uvScaleZ: 4.0, mat: mats.streetAsphalt, name: 'Residential_Street',
    });
    root.add(street);

    const curbN = buildTerrainSlopedSurface({
      x0: GARDEN.xEast - 0.08, x1: GARDEN.xEast + 0.08, z0: GARDEN.zNorth - 0.5, z1: zDriveN0,
      segX: 1, segZ: 4, yLift: 0.042, skirtDepth: 0.08, mat: mats.curbStone, name: 'Street_CurbN',
    });
    const curbDrop = buildTerrainSlopedSurface({
      x0: GARDEN.xEast - 0.09, x1: GARDEN.xEast + 0.13, z0: zDriveN0, z1: EXTERIOR.porchZ1,
      segX: 1, segZ: 10, yLift: 0.018, skirtDepth: 0.06, mat: mats.curbStone, name: 'Street_CurbDrivewayDrop',
    });
    const curbSEnd = 12.60;
    const curbS = buildTerrainSlopedSurface({
      x0: GARDEN.xEast - 0.08, x1: GARDEN.xEast + 0.08, z0: EXTERIOR.porchZ1, z1: curbSEnd,
      segX: 1, segZ: 12, yLift: 0.042, skirtDepth: 0.08, mat: mats.curbStone, name: 'Street_CurbS',
    });
    root.add(curbN, curbDrop, curbS);

    for (let ci = 0; ci < seEdgePts.length - 1; ci++) {
      const [x0, z0] = seEdgePts[ci];
      const [x1, z1] = seEdgePts[ci + 1];
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      const clen = Math.hypot(x1 - x0, z1 - z0) + 0.08;
      const cSeg = makeMesh(new THREE.BoxGeometry(0.16, 0.085, clen), mats.curbStone, `Street_CurbSECurve_${ci}`);
      cSeg.position.set(mx, getLotGroundY(mx, mz) + 0.006, mz);
      cSeg.rotation.y = Math.atan2(x1 - x0, z1 - z0);
      cSeg.castShadow = false;
      root.add(cSeg);
    }
  }

  // ==================== 2. TALL 33 CM WRAP-AROUND STEPPED WOODEN DECK + LEDS + A-FRAME RACK (gar_09..11!) ====================
  {
    const deckExtras = new THREE.Group();
    deckExtras.name = 'WoodenDeck_Steps_And_Details';
    const xDeckE = HOUSE.xMin - HOUSE.extT; // -4.83 (outer West wall of house)
    const xDeckW = NORTH.xSunW;             // -9.88 (West edge of Sunroom & Main Deck)
    const zSunN = NORTH.zKitN;              // -7.81 (North edge of Brick Sunroom — step wraps past Sunroom West wall!)
    const zDeckS = NORTH.zDeckS;            // +0.70 (South edge of main deck)
    const stepD = 0.36;                     // Lower wooden step tread depth
    const paverW = 0.44;                    // Outer concrete flagstone strip width
    const yDeckTop = -0.02;                 // Main deck top (flush with Sunroom & 2 cm step below Living patio door!)
    const yStepTop = -0.19;                 // Lower wrap-around step top (full 17 cm upper riser!)
    const yFlagTop = -0.34;                 // Concrete flagstone top on -0.35 m lawn (full 15 cm lower riser -> 33 cm tall deck!)

    // Full 17 cm picture-frame fascia riser along main deck West & South edges (-0.02 down to -0.19 m!)
    const riserW = makeMesh(new THREE.BoxGeometry(0.04, 0.17, zDeckS - zSunN), mats.deckFascia, 'Deck_UpperRiserW');
    riserW.position.set(xDeckW - 0.015, (yDeckTop + yStepTop) / 2, (zSunN + zDeckS) / 2);
    const riserS = makeMesh(new THREE.BoxGeometry(xDeckE - xDeckW + 0.04, 0.17, 0.04), mats.deckFascia, 'Deck_UpperRiserS');
    riserS.position.set((xDeckW + xDeckE) / 2 - 0.01, (yDeckTop + yStepTop) / 2, zDeckS + 0.015);
    deckExtras.add(riserW, riserS);

    // Subtle East-West picture-frame border plank along South edge of main deck
    const southBorderPlank = makeMesh(new THREE.BoxGeometry(xDeckE - xDeckW, 0.016, 0.16), mats.deckWoodEW, 'Deck_SouthFramePlank');
    southBorderPlank.position.set((xDeckW + xDeckE) / 2, yDeckTop + 0.004, zDeckS - 0.08);
    deckExtras.add(southBorderPlank);

    // Lower Wrap-Around Wooden Step (top at -0.19 m, solid 17 cm riser box down to -0.36 m lawn!)
    const stepW = makeMesh(new THREE.BoxGeometry(stepD, 0.17, (zDeckS + stepD) - zSunN), mats.deckWoodNS, 'Deck_StepWest_Full');
    stepW.position.set(xDeckW - stepD / 2, yStepTop - 0.085, (zSunN + zDeckS + stepD) / 2);
    deckExtras.add(stepW);

    const stepS = makeMesh(new THREE.BoxGeometry(xDeckE - xDeckW, 0.17, stepD), mats.deckWoodEW, 'Deck_StepSouth_Full');
    stepS.position.set((xDeckW + xDeckE) / 2, yStepTop - 0.085, zDeckS + stepD / 2);
    deckExtras.add(stepS);

    // Lower wooden step outer fascia skirts (-0.19 down to -0.36 m!)
    const skirtW = makeMesh(new THREE.BoxGeometry(0.03, 0.17, (zDeckS + stepD) - zSunN + 0.02), mats.deckFascia, 'Deck_LowerSkirtW');
    skirtW.position.set(xDeckW - stepD - 0.01, yStepTop - 0.085, (zSunN + zDeckS + stepD) / 2);
    const skirtS = makeMesh(new THREE.BoxGeometry(xDeckE - (xDeckW - stepD) + 0.02, 0.17, 0.03), mats.deckFascia, 'Deck_LowerSkirtS');
    skirtS.position.set((xDeckW - stepD + xDeckE) / 2, yStepTop - 0.085, zDeckS + stepD + 0.01);
    deckExtras.add(skirtW, skirtS);

    // Concrete Grey Flagstone Border sitting cleanly on -0.35 m West & South lawn
    const stoneW = makeMesh(new THREE.BoxGeometry(paverW, 0.032, (zDeckS + stepD + paverW) - zSunN), mats.paver, 'Deck_StoneBorderW');
    stoneW.position.set(xDeckW - stepD - paverW / 2, yFlagTop - 0.016, (zSunN + zDeckS + stepD + paverW) / 2);
    stoneW.castShadow = false;
    deckExtras.add(stoneW);

    const stoneS = makeMesh(new THREE.BoxGeometry(xDeckE - (xDeckW - stepD), 0.032, paverW), mats.paver, 'Deck_StoneBorderS');
    stoneS.position.set((xDeckW - stepD + xDeckE) / 2, yFlagTop - 0.016, zDeckS + stepD + paverW / 2);
    stoneS.castShadow = false;
    deckExtras.add(stoneS);

    // Recessed Round Stainless-Bezel Warm Deck Riser LEDs centered in the tall 17 cm upper riser (y = -0.105 m!)
    const yLed = (yDeckTop + yStepTop) / 2;
    [-6.95, -5.45, -3.95, -2.45, -0.95, 0.50].forEach((lz, i) => {
      const bezel = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12), mats.silverMetal, `Deck_LedBezelW_${i}`);
      bezel.rotation.z = Math.PI / 2;
      bezel.position.set(xDeckW - 0.036, yLed, lz);
      const led = makeMesh(new THREE.CylinderGeometry(0.020, 0.020, 0.016, 10), mats.stepLed, `Deck_StepLEDW_${i}`);
      led.rotation.z = Math.PI / 2;
      led.position.set(xDeckW - 0.038, yLed, lz);
      deckExtras.add(bezel, led);
    });
    [xDeckW + 0.72, (xDeckW + xDeckE) / 2, xDeckE - 0.72].forEach((lx, i) => {
      const bezel = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12), mats.silverMetal, `Deck_LedBezelS_${i}`);
      bezel.rotation.x = Math.PI / 2;
      bezel.position.set(lx, yLed, zDeckS + 0.036);
      const led = makeMesh(new THREE.CylinderGeometry(0.020, 0.020, 0.016, 10), mats.stepLed, `Deck_StepLEDS_${i}`);
      led.rotation.x = Math.PI / 2;
      led.position.set(lx, yLed, zDeckS + 0.038);
      deckExtras.add(bezel, led);
    });

    // White Folding A-Frame Clothes-Airing / Carpet Rack standing right outside Living Room patio door & window
    const aFrame = new THREE.Group();
    aFrame.name = 'Deck_WhiteAFrameRack';
    aFrame.position.set(xDeckE - 0.72, yDeckTop, -2.68);
    const topBar = makeMesh(new THREE.BoxGeometry(0.028, 0.028, 1.66), mats.whiteMetal, 'AFrame_TopBar');
    topBar.position.y = 1.48;
    aFrame.add(topBar);
    const midWire = makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 1.62, 6), mats.silverMetal, 'AFrame_MidWire');
    midWire.rotation.x = Math.PI / 2;
    midWire.position.y = 1.12;
    aFrame.add(midWire);
    [-0.78, 0.78].forEach((az, s) => {
      [-1, 1].forEach((legDir, li) => {
        const leg = makeMesh(new THREE.BoxGeometry(0.024, 1.54, 0.024), mats.whiteMetal, `AFrame_Leg_${s}_${li}`);
        leg.position.set(legDir * 0.21, 0.74, az);
        leg.rotation.z = legDir * 0.26;
        aFrame.add(leg);
      });
      // Horizontal spreader bar linking A-legs
      const stay = makeMesh(new THREE.BoxGeometry(0.46, 0.018, 0.018), mats.whiteMetal, `AFrame_Stay_${s}`);
      stay.position.set(0, 0.56, az);
      aFrame.add(stay);
    });
    deckExtras.add(aFrame);

    // White Cylindrical Deck Bollard with Square Base Flange at SE corner of deck (gar_11, cal_west_full.jpg!)
    const bolBase = makeMesh(new THREE.BoxGeometry(0.13, 0.022, 0.13), mats.whiteMetal, 'Deck_BollardBase');
    bolBase.position.set(xDeckE - 0.52, 0.002, zDeckS - 0.14);
    const bollard = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.62, 12), mats.whiteMetal, 'Deck_CornerBollard');
    bollard.position.set(xDeckE - 0.52, 0.31, zDeckS - 0.14);
    deckExtras.add(bolBase, bollard);

    // Cream Tapered Outdoor Flower Pot on grey flagstone border right beside house wall (gar_11 — sits almost flush with tall deck!)
    const deckPot = makeMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.28, 16), mats.creamPot, 'Deck_CornerFlowerPot');
    deckPot.position.set(xDeckE - 0.24, yFlagTop + 0.14, zDeckS + stepD + 0.04);
    deckExtras.add(deckPot);

    root.add(deckExtras);
  }

  // ==================== 3. NW GARDEN: GREENHOUSE, PAVER PATH, WEED-MAT BED, COMPOSTERS, BERRY PATCH & STEPPING STONES ====================
  {
    const gh = new THREE.Group();
    gh.name = 'Garden_Polycarbonate_Greenhouse';
    // Verified orientation (gar_03, gar_06, gar_07, gar_08, gar_24):
    // Ridge runs NORTH-SOUTH! 3-bay gable front with center sliding door faces SOUTH (+Z); 4-bay side walls face E/W!
    const gx = -10.55, gz = -14.70;
    const ghY = getLotGroundY(gx, gz);
    const gw = 2.10, gd = 2.90, baseH = 0.10, eH = 1.42, rH = 2.18;
    const y0 = baseH + 0.035;
    gh.position.set(gx, ghY, gz);

    // Concrete square paver floor + black aluminum base plinth (gar_06, gar_24!)
    const ghFloor = makeMesh(new THREE.BoxGeometry(gw + 0.20, 0.038, gd + 0.20), mats.paver, 'GH_PaverFloor');
    ghFloor.position.y = 0.019;
    ghFloor.castShadow = false;
    gh.add(ghFloor);

    const baseN = makeMesh(new THREE.BoxGeometry(gw + 0.04, baseH, 0.05), mats.ghFrame, 'GH_BaseN');
    baseN.position.set(0, 0.035 + baseH / 2, -gd / 2);
    const baseS = makeMesh(new THREE.BoxGeometry(gw + 0.04, baseH, 0.05), mats.ghFrame, 'GH_BaseS');
    baseS.position.set(0, 0.035 + baseH / 2, gd / 2);
    const baseW = makeMesh(new THREE.BoxGeometry(0.05, baseH, gd), mats.ghFrame, 'GH_BaseW');
    baseW.position.set(-gw / 2, 0.035 + baseH / 2, 0);
    const baseE = makeMesh(new THREE.BoxGeometry(0.05, baseH, gd), mats.ghFrame, 'GH_BaseE');
    baseE.position.set(gw / 2, 0.035 + baseH / 2, 0);
    gh.add(baseN, baseS, baseW, baseE);

    // Translucent twin-wall polycarbonate walls & gable triangles
    const wallW = makeMesh(new THREE.PlaneGeometry(gd, eH), mats.ghPoly, 'GH_WallW');
    wallW.rotation.y = Math.PI / 2;
    wallW.position.set(-gw / 2, y0 + eH / 2, 0);
    const wallE = makeMesh(new THREE.PlaneGeometry(gd, eH), mats.ghPoly, 'GH_WallE');
    wallE.rotation.y = Math.PI / 2;
    wallE.position.set(gw / 2, y0 + eH / 2, 0);
    const wallN = makeMesh(new THREE.PlaneGeometry(gw, eH), mats.ghPoly, 'GH_WallN');
    wallN.position.set(0, y0 + eH / 2, -gd / 2);
    const wallS = makeMesh(new THREE.PlaneGeometry(gw, eH), mats.ghPoly, 'GH_WallS');
    wallS.position.set(0, y0 + eH / 2, gd / 2);
    gh.add(wallW, wallE, wallN, wallS);

    const ghTriShape = new THREE.Shape();
    ghTriShape.moveTo(-gw / 2, 0);
    ghTriShape.lineTo(gw / 2, 0);
    ghTriShape.lineTo(0, rH - eH);
    ghTriShape.closePath();
    const ghTriGeo = new THREE.ShapeGeometry(ghTriShape);
    [-gd / 2, gd / 2].forEach((gzEnd, gi) => {
      const tri = makeMesh(ghTriGeo, mats.ghPoly, `GH_GableTri_${gi}`);
      tri.position.set(0, y0 + eH, gzEnd);
      gh.add(tri);
    });

    // Pitched polycarbonate roof sheets sloping East & West
    const gSlopeLen = Math.hypot(gw / 2, rH - eH);
    const gPitch = Math.atan2(rH - eH, gw / 2);
    [-1, 1].forEach((side, i) => {
      const rSheet = makeMesh(new THREE.PlaneGeometry(gSlopeLen, gd), mats.ghPoly, `GH_Roof_${i}`);
      rSheet.rotation.order = 'ZYX';
      rSheet.rotation.x = -Math.PI / 2;
      rSheet.rotation.z = -side * gPitch;
      rSheet.position.set(side * (gw / 4), y0 + (eH + rH) / 2, 0);
      gh.add(rSheet);
    });

    // Black aluminum frame: 4 bays along N-S length (posts + rafters + diagonal wind braces + gutters + roof vent!)
    for (let k = 0; k <= 4; k++) {
      const pz = -gd / 2 + (k / 4) * gd;
      [-gw / 2, gw / 2].forEach((px, s) => {
        const post = makeMesh(new THREE.BoxGeometry(0.042, eH, 0.042), mats.ghFrame, `GH_Post_${k}_${s}`);
        post.position.set(px, y0 + eH / 2, pz);
        gh.add(post);
      });
      [-1, 1].forEach((side, s) => {
        const raf = makeMesh(new THREE.BoxGeometry(gSlopeLen, 0.038, 0.038), mats.ghFrame, `GH_Raf_${k}_${s}`);
        raf.position.set(side * (gw / 4), y0 + (eH + rH) / 2, pz);
        raf.rotation.z = -side * gPitch;
        gh.add(raf);
      });
    }

    // Diagonal internal black corner bracing struts visible through walls (gar_03, gar_06!)
    [-gw / 2 + 0.025, gw / 2 - 0.025].forEach((bx, s) => {
      [-gd / 2 + gd / 8, gd / 2 - gd / 8].forEach((bz, bi) => {
        const brace = makeMesh(new THREE.BoxGeometry(0.022, 1.54, 0.022), mats.ghFrame, `GH_DiagBrace_${s}_${bi}`);
        brace.position.set(bx, y0 + eH / 2, bz);
        brace.rotation.x = bi === 0 ? 0.48 : -0.48;
        gh.add(brace);
      });
    });

    // Eave rails, protruding black eave rain gutters (gar_07, gar_24!) & ridge bar
    [-gw / 2, gw / 2].forEach((px, s) => {
      const gutter = makeMesh(new THREE.BoxGeometry(0.06, 0.052, gd + 0.22), mats.ghFrame, `GH_EaveGutter_${s}`);
      gutter.position.set(px + (s === 0 ? -0.02 : 0.02), y0 + eH - 0.01, 0);
      gh.add(gutter);
      const midRail = makeMesh(new THREE.BoxGeometry(0.036, 0.034, gd), mats.ghFrame, `GH_SideMid_${s}`);
      midRail.position.set(px, y0 + eH * 0.52, 0);
      gh.add(midRail);
    });
    const ridgeBar = makeMesh(new THREE.BoxGeometry(0.058, 0.058, gd + 0.14), mats.ghFrame, 'GH_RidgeBar');
    ridgeBar.position.set(0, y0 + rH, 0);
    gh.add(ridgeBar);

    // Open-Framed Translucent Polycarbonate Roof Vent in bay 3 on East roof slope (gar_03, gar_06!)
    const ventGroup = new THREE.Group();
    ventGroup.name = 'GH_RoofVent';
    const vw = 0.66, vd = gd / 4 - 0.04;
    ventGroup.position.set(gw * 0.24, y0 + (eH + rH) * 0.54 + 0.03, gd / 8);
    ventGroup.rotation.z = -gPitch + 0.06;
    const vPane = makeMesh(new THREE.PlaneGeometry(vw - 0.06, vd - 0.06), mats.ghPoly, 'GH_RoofVentPane');
    vPane.rotation.x = -Math.PI / 2;
    ventGroup.add(vPane);
    [[-vw / 2, 0, 0.032, vd], [vw / 2, 0, 0.032, vd], [0, -vd / 2, vw, 0.032], [0, vd / 2, vw, 0.032]].forEach(([vx, vz, sx, sz], vi) => {
      const bar = makeMesh(new THREE.BoxGeometry(sx, 0.032, sz), mats.ghFrame, `GH_RoofVentBar_${vi}`);
      bar.position.set(vx, 0, vz);
      ventGroup.add(bar);
    });
    gh.add(ventGroup);

    // 3-bay black aluminum front & back gable mullions + South center sliding door track (gar_08, gar_24!)
    [-gd / 2, gd / 2].forEach((gzEnd, gi) => {
      const eaveBar = makeMesh(new THREE.BoxGeometry(gw + 0.04, 0.042, 0.042), mats.ghFrame, `GH_GableEave_${gi}`);
      eaveBar.position.set(0, y0 + eH, gzEnd);
      gh.add(eaveBar);
      const midBar = makeMesh(new THREE.BoxGeometry(gw, 0.036, 0.036), mats.ghFrame, `GH_GableMid_${gi}`);
      midBar.position.set(0, y0 + eH * 0.52, gzEnd);
      gh.add(midBar);
      [-0.35, 0.35].forEach((mx, mi) => {
        const mH = eH + (rH - eH) * (1 - Math.abs(mx) / (gw / 2));
        const mul = makeMesh(new THREE.BoxGeometry(0.042, mH, 0.042), mats.ghFrame, `GH_GableMul_${gi}_${mi}`);
        mul.position.set(mx, y0 + mH / 2, gzEnd);
        gh.add(mul);
      });
      if (gi === 1) {
        const dHead = makeMesh(new THREE.BoxGeometry(0.72, 0.042, 0.05), mats.ghFrame, 'GH_SlidingDoorHeader');
        dHead.position.set(0, y0 + 1.66, gzEnd + 0.01);
        gh.add(dHead);
      }
    });

    // Detailed Greenhouse Interior (gar_06_gh_inside.jpg!):
    // Pale-grey concrete edging blocks along North & West/East inner perimeter
    const blockBack = makeMesh(new THREE.BoxGeometry(gw - 0.16, 0.15, 0.16), mats.paleBlock, 'GH_InnerCurbN');
    blockBack.position.set(0, 0.038 + 0.075, -gd / 2 + 0.12);
    const blockW = makeMesh(new THREE.BoxGeometry(0.16, 0.15, gd - 0.45), mats.paleBlock, 'GH_InnerCurbW');
    blockW.position.set(-gw / 2 + 0.12, 0.038 + 0.075, -0.08);
    gh.add(blockBack, blockW);

    // West side buckets, pink-rimmed bin, terracotta & lime pots, cobalt-blue watering can!
    const pinkBin = makeMesh(new THREE.BoxGeometry(0.36, 0.24, 0.28), mats.bucketPink, 'GH_PinkBin');
    pinkBin.position.set(-0.62, 0.16, -0.92);
    const wBucket1 = makeMesh(new THREE.CylinderGeometry(0.16, 0.13, 0.30, 14), mats.bucketWhite, 'GH_WhiteBucket1');
    wBucket1.position.set(-0.48, 0.19, -0.52);
    const wBucket2 = makeMesh(new THREE.CylinderGeometry(0.15, 0.12, 0.28, 14), mats.bucketWhite, 'GH_WhiteBucket2');
    wBucket2.position.set(-0.56, 0.18, 0.42);
    const tPot = makeMesh(new THREE.CylinderGeometry(0.14, 0.10, 0.18, 14), mats.terraPot, 'GH_TerraPot');
    tPot.position.set(-0.68, 0.13, -0.42);
    const lPot = makeMesh(new THREE.CylinderGeometry(0.09, 0.07, 0.14, 12), mats.limePot, 'GH_LimePot');
    lPot.position.set(-0.68, 0.22, -0.42);
    const blueCan = makeMesh(new THREE.CylinderGeometry(0.09, 0.10, 0.24, 12), mats.blueCan, 'GH_BlueWateringCan');
    blueCan.position.set(-0.32, 0.16, -0.35);
    const propTray = makeMesh(new THREE.BoxGeometry(0.50, 0.20, 0.62), mats.bucketWhite, 'GH_EastPropagatorTub');
    propTray.position.set(0.60, 0.14, -0.58);
    // Two pale raw-pine planks laid lengthwise on the paver floor + diagonal aluminum pole
    const plank1 = makeMesh(new THREE.BoxGeometry(0.12, 0.03, 1.45), mats.rawPine, 'GH_FloorPlank1');
    plank1.position.set(0.04, 0.055, 0.28);
    const plank2 = makeMesh(new THREE.BoxGeometry(0.12, 0.03, 1.15), mats.rawPine, 'GH_FloorPlank2');
    plank2.position.set(0.28, 0.055, 0.45);
    const diagPole = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 2.05, 8), mats.galvPole, 'GH_CenterPole');
    diagPole.position.set(0.14, 1.02, -0.15);
    diagPole.rotation.z = -0.16;
    gh.add(pinkBin, wBucket1, wBucket2, tPot, lPot, blueCan, propTray, plank1, plank2, diagPole);

    root.add(gh);

    // Dormant twiggy deciduous shrub right outside NE/East face of Greenhouse (gar_03_north_passage.jpg!)
    root.add(createTwigCluster({
      x: -8.90, z: -15.30, rx: 0.46, rz: 0.42, count: 22, minH: 0.58, maxH: 0.94, splay: 0.36,
      soilMat: mats.leafMulch, caneMat: mats.caneBrown, seed: 301, name: 'GH_EastWinterShrub',
    }));

    // Single-row concrete stepping-paver path along West wall of Greenhouse
    const ghWestPath = makeMesh(new THREE.BoxGeometry(0.46, 0.032, 3.15), mats.paver, 'GH_WestPaverPath');
    ghWestPath.position.set(-11.96, getLotGroundY(-11.96, -14.65) + 0.016, -14.65);
    ghWestPath.castShadow = false;
    root.add(ghWestPath);

    // Timber-Edged Black Weed-Mat Raised Vegetable Bed West of Greenhouse Path
    const wmX = -13.10, wmZ = -14.55, wmW = 1.65, wmL = 3.25;
    const wmY = getLotGroundY(wmX, wmZ);
    const wmEastEdge = makeMesh(new THREE.BoxGeometry(0.06, 0.09, wmL + 0.08), mats.weatheredTimber, 'WeedMat_TimberE');
    wmEastEdge.position.set(wmX + wmW / 2, wmY + 0.045, wmZ);
    const wmSouthEdge = makeMesh(new THREE.BoxGeometry(wmW, 0.09, 0.06), mats.weatheredTimber, 'WeedMat_TimberS');
    wmSouthEdge.position.set(wmX, wmY + 0.045, wmZ + wmL / 2);
    const wmNorthEdge = makeMesh(new THREE.BoxGeometry(wmW, 0.09, 0.06), mats.weatheredTimber, 'WeedMat_TimberN');
    wmNorthEdge.position.set(wmX, wmY + 0.045, wmZ - wmL / 2);
    const weedMat = makeMesh(new THREE.BoxGeometry(wmW - 0.06, 0.032, wmL - 0.06), mats.weedMatBlack, 'Garden_BlackWeedMatBed');
    weedMat.position.set(wmX, wmY + 0.024, wmZ);
    weedMat.castShadow = false;
    root.add(wmEastEdge, wmSouthEdge, wmNorthEdge, weedMat);

    const wmStones = [
      [-12.44, -15.90], [-12.46, -15.10], [-12.42, -14.20], [-12.45, -13.20],
      [-13.08, -15.55], [-13.16, -14.55], [-13.02, -13.60],
      [-13.72, -15.80], [-13.68, -14.65], [-13.74, -13.35],
    ];
    wmStones.forEach(([sx, sz], i) => {
      const st = makeMesh(new THREE.BoxGeometry(0.18, 0.075, 0.14), mats.curbStone, `WeedMat_Stone_${i}`);
      st.position.set(sx, wmY + 0.065, sz);
      st.rotation.y = (i % 3) * 0.35 - 0.3;
      root.add(st);
    });

    // Timber-Bordered Compost Zone directly South of Weed-Mat Bed
    const compY = getLotGroundY(-12.82, -12.18);
    const compBorder = makeMesh(new THREE.BoxGeometry(2.15, 0.07, 1.15), mats.weatheredTimber, 'Compost_BaseBorder');
    compBorder.position.set(-12.82, compY + 0.035, -12.18);
    compBorder.castShadow = false;
    root.add(compBorder);

    const leafPile = makeMesh(new THREE.BoxGeometry(0.94, 0.72, 0.90), mats.leafMulch, 'Garden_LeafCompostPile');
    leafPile.position.set(-13.35, compY + 0.38, -12.22);
    root.add(leafPile);
    [[-13.84, -12.68], [-12.86, -12.68], [-13.84, -11.76], [-12.86, -11.76]].forEach(([px, pz], i) => {
      const wp = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.86, 6), mats.wireMesh, `LeafCage_Post_${i}`);
      wp.position.set(px, compY + 0.43, pz);
      root.add(wp);
    });
    [0.24, 0.48, 0.72, 0.84].forEach((wy, i) => {
      const wF = makeMesh(new THREE.BoxGeometry(0.98, 0.012, 0.012), mats.wireMesh, `LeafCage_WireS_${i}`);
      wF.position.set(-13.35, compY + wy, -11.76);
      const wE = makeMesh(new THREE.BoxGeometry(0.012, 0.012, 0.92), mats.wireMesh, `LeafCage_WireE_${i}`);
      wE.position.set(-12.86, compY + wy, -12.22);
      root.add(wF, wE);
    });

    const compGroup = new THREE.Group();
    compGroup.name = 'Garden_GreenThermoComposter';
    compGroup.position.set(-12.26, compY + 0.03, -12.14);
    const compBase = makeMesh(new THREE.CylinderGeometry(0.42, 0.47, 0.44, 6), mats.compostGreen, 'Composter_LowerTier');
    compBase.position.y = 0.22;
    const compTop = makeMesh(new THREE.CylinderGeometry(0.35, 0.42, 0.46, 6), mats.compostGreen, 'Composter_UpperTier');
    compTop.position.y = 0.65;
    const compBand = makeMesh(new THREE.CylinderGeometry(0.435, 0.435, 0.055, 6), mats.compostGreen, 'Composter_MidRib');
    compBand.position.y = 0.44;
    const compLid = makeMesh(new THREE.CylinderGeometry(0.34, 0.37, 0.07, 6), mats.compostGreen, 'Composter_Lid');
    compLid.position.y = 0.91;
    compGroup.add(compBase, compTop, compBand, compLid);
    root.add(compGroup);

    // Upright Winter Raspberry / Currant Cane Patch South of Green Composter
    root.add(createTwigCluster({
      x: -12.58, z: -10.35, rx: 0.64, rz: 0.48, count: 28, minH: 0.85, maxH: 1.24, splay: 0.22,
      soilMat: mats.leafMulch, caneMat: mats.caneBrown, leafMat: mats.shrubGreen, seed: 309, name: 'NW_RaspberryCurrantPatch',
    }));

    // Concrete Stepping Stones curving around NW Garage Corner toward Green Rain Barrel
    const xGNW = EXTERIOR.xGarW;
    const zGNW = EXTERIOR.zGarN;
    const nwStones = [
      [xGNW + 0.15, zGNW - 0.28, 0.05], [xGNW - 0.36, zGNW - 0.24, -0.18], [xGNW - 0.48, zGNW + 0.30, 0.12],
      [xGNW - 0.46, zGNW + 0.84, -0.06], [xGNW - 0.42, zGNW + 1.24, 0.04],
    ];
    nwStones.forEach(([sx, sz, rot], i) => {
      const st = makeMesh(new THREE.BoxGeometry(0.42, 0.036, 0.42), mats.paver, `NWGarage_StepStone_${i}`);
      st.position.set(sx, getLotGroundY(sx, sz) + 0.018, sz);
      st.rotation.y = rot;
      st.castShadow = false;
      root.add(st);
    });
    const leanBoard = makeMesh(new THREE.BoxGeometry(0.04, 0.68, 0.88), mats.weatheredTimber, 'NWGarage_LeaningPanel');
    leanBoard.position.set(xGNW - 0.14, getLotGroundY(xGNW - 0.14, zGNW + 0.52) + 0.34, zGNW + 0.52);
    leanBoard.rotation.z = 0.12;
    const spareStack = makeMesh(new THREE.BoxGeometry(0.36, 0.22, 0.36), mats.paver, 'NWGarage_SparePaverStack');
    spareStack.position.set(xGNW - 0.34, getLotGroundY(xGNW - 0.34, zGNW + 1.04) + 0.11, zGNW + 1.04);
    root.add(leanBoard, spareStack);
  }

  // ==================== 4. PERIMETER HEDGES, TRASH BINS, MAILBOX 45, STREET LAMP, SHRUBS & TREES ====================
  {
    // 4a. Tapered Clipped 2.04 m Green Thuja Perimeter Hedges conforming seamlessly to sloped lot terrain!
    const hNorthLen = (GARDEN.xEast - 0.35) - GARDEN.xWest;
    root.add(createTaperedHedge({
      length: hNorthLen, baseW: 0.86, topW: 0.56, height: 2.04, axis: 'x',
      cx: (GARDEN.xWest + (GARDEN.xEast - 0.35)) / 2, cz: GARDEN.zNorth, mat: mats.hedgeGreen, name: 'Perimeter_Hedge_North',
    }));

    const hWestLen = GARDEN.zSouth - GARDEN.zNorth;
    root.add(createTaperedHedge({
      length: hWestLen, baseW: 0.86, topW: 0.56, height: 2.04, axis: 'z',
      cx: GARDEN.xWest, cz: (GARDEN.zNorth + GARDEN.zSouth) / 2, mat: mats.hedgeGreen, name: 'Perimeter_Hedge_West',
    }));

    const hSouthEndX = 6.40;
    const hSouthLen = hSouthEndX - GARDEN.xWest;
    root.add(createTaperedHedge({
      length: hSouthLen, baseW: 0.86, topW: 0.56, height: 2.04, axis: 'x',
      cx: (GARDEN.xWest + hSouthEndX) / 2, cz: GARDEN.zSouth, mat: mats.hedgeGreen, name: 'Perimeter_Hedge_South',
    }));

    // 4b. Low Winter Copper-Mahogany Beech/Barberry Front Street Hedge sweeping down East curb & curved SE corner!
    const redHedgeGroup = new THREE.Group();
    redHedgeGroup.name = 'FrontStreet_ReddishHedge';
    const rhZ0 = -1.62, rhZ1 = 12.60, rhLen = rhZ1 - rhZ0;
    redHedgeGroup.add(createTaperedHedge({
      length: rhLen, baseW: 0.64, topW: 0.44, height: 0.58, axis: 'z',
      cx: GARDEN.xEast - 0.52, cz: (rhZ0 + rhZ1) / 2, mat: mats.hedgeRed, name: 'RedHedge_LeafCore',
    }));

    const seArcPts = [
      [GARDEN.xEast - 0.52, 12.60],
      [9.42, 14.15],
      [8.72, 15.55],
      [7.68, 16.58],
      [6.48, 17.16],
    ];
    for (let si = 0; si < seArcPts.length - 1; si++) {
      const [x0, z0] = seArcPts[si];
      const [x1, z1] = seArcPts[si + 1];
      const slen = Math.hypot(x1 - x0, z1 - z0) + 0.14;
      redHedgeGroup.add(createTaperedHedge({
        length: slen, baseW: 0.64, topW: 0.44, height: 0.58, axis: 'z',
        cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, rotY: Math.atan2(x1 - x0, z1 - z0),
        mat: mats.hedgeRed, name: `RedHedge_SECurve_${si}`,
      }));
    }

    const rhRand = gardenRand(512);
    for (let k = 0; k < 120; k++) {
      const tz = rhZ0 + 0.08 + (k / 120) * (rhLen - 0.16) + (rhRand() - 0.5) * 0.08;
      const tx = GARDEN.xEast - 0.52 + (rhRand() - 0.5) * 0.34;
      const th = 0.32 + rhRand() * 0.24;
      const twig = makeMesh(new THREE.CylinderGeometry(0.004, 0.008, th, 4), mats.redTwig, `RedHedge_Shoot_${k}`);
      twig.position.set(tx, getLotGroundY(tx, tz) + 0.52 + th / 2, tz);
      twig.rotation.set((rhRand() - 0.5) * 0.24, 0, (rhRand() - 0.5) * 0.24);
      twig.castShadow = false;
      redHedgeGroup.add(twig);
    }
    for (let k = 0; k < 36; k++) {
      const f = (k / 35) * (seArcPts.length - 1);
      const idx = Math.min(seArcPts.length - 2, Math.floor(f));
      const t = f - idx;
      const tx = seArcPts[idx][0] * (1 - t) + seArcPts[idx + 1][0] * t + (rhRand() - 0.5) * 0.26;
      const tz = seArcPts[idx][1] * (1 - t) + seArcPts[idx + 1][1] * t + (rhRand() - 0.5) * 0.26;
      const th = 0.30 + rhRand() * 0.22;
      const twig = makeMesh(new THREE.CylinderGeometry(0.004, 0.008, th, 4), mats.redTwig, `RedHedge_CurveShoot_${k}`);
      twig.position.set(tx, getLotGroundY(tx, tz) + 0.52 + th / 2, tz);
      twig.rotation.set((rhRand() - 0.5) * 0.24, 0, (rhRand() - 0.5) * 0.24);
      twig.castShadow = false;
      redHedgeGroup.add(twig);
    }
    root.add(redHedgeGroup);

    // SE Corner Grey Swedish Street Utility/Fiber Cabinet
    const utilBox = makeMesh(new THREE.BoxGeometry(0.34, 0.74, 0.48), mats.utilityGrey, 'SE_Corner_UtilityBox');
    utilBox.position.set(7.38, getLotGroundY(7.38, 17.34) + 0.37, 17.34);
    utilBox.rotation.y = -0.40;
    root.add(utilBox);

    // 4c. Open-Slatted Pressure-Treated Wood Trash-Bin Rack + Wheelie Bins "2" & "1"
    const binGroup = new THREE.Group();
    binGroup.name = 'Driveway_TrashBinEnclosure';
    const binZ = EXTERIOR.zGarN - 0.42;
    binGroup.position.set(8.45, getLotGroundY(8.45, binZ), binZ);

    // 4 vertical corner timber posts + top cap rail
    [[-0.78, -0.44], [0.78, -0.44], [-0.78, 0.44], [0.78, 0.44]].forEach(([px, pz], i) => {
      const post = makeMesh(new THREE.BoxGeometry(0.07, 1.06, 0.07), mats.woodRack, `BinRack_Post_${i}`);
      post.position.set(px, 0.53, pz);
      binGroup.add(post);
    });
    const capN = makeMesh(new THREE.BoxGeometry(1.66, 0.04, 0.11), mats.woodRack, 'BinRack_CapN');
    capN.position.set(0, 1.07, -0.44);
    const capW = makeMesh(new THREE.BoxGeometry(0.11, 0.04, 0.96), mats.woodRack, 'BinRack_CapW');
    capW.position.set(-0.78, 1.07, 0);
    const capE = makeMesh(new THREE.BoxGeometry(0.11, 0.04, 0.96), mats.woodRack, 'BinRack_CapE');
    capE.position.set(0.78, 1.07, 0);
    binGroup.add(capN, capW, capE);

    // 5 horizontal pressure-treated slats with visible air gaps on North, West & East walls (gar_01!)
    [0.16, 0.36, 0.56, 0.76, 0.94].forEach((sy, si) => {
      const slatN = makeMesh(new THREE.BoxGeometry(1.56, 0.12, 0.028), mats.woodRack, `BinSlat_N_${si}`);
      slatN.position.set(0, sy, -0.44);
      const slatW = makeMesh(new THREE.BoxGeometry(0.028, 0.12, 0.88), mats.woodRack, `BinSlat_W_${si}`);
      slatW.position.set(-0.78, sy, 0);
      const slatE = makeMesh(new THREE.BoxGeometry(0.028, 0.12, 0.88), mats.woodRack, `BinSlat_E_${si}`);
      slatE.position.set(0.78, sy, 0);
      binGroup.add(slatN, slatW, slatE);
    });

    // Two detailed Swedish wheelie trash bins (West = "2", East = "1", facing South +Z onto driveway!)
    [[-0.36, '2', mats.bin2Front], [0.36, '1', mats.bin1Front]].forEach(([bx, num, frontMat]) => {
      const b = new THREE.Group();
      b.name = `WheelieBin_${num}`;
      b.position.set(bx, 0, 0.02);
      const bodyMats = [mats.binGrey, mats.binGrey, mats.binGrey, mats.binGrey, frontMat, mats.binGrey];
      const body = makeMesh(new THREE.BoxGeometry(0.56, 0.88, 0.62), bodyMats, `BinBody_${num}`);
      body.position.y = 0.52;
      const lid = makeMesh(new THREE.BoxGeometry(0.60, 0.08, 0.68), mats.binGrey, `BinLid_${num}`);
      lid.position.set(0, 0.98, 0.01);
      lid.rotation.x = 0.05;
      // 2 black rubber wheels at rear/side bottom (gar_01!)
      [-0.28, 0.28].forEach((wx, wi) => {
        const wh = makeMesh(new THREE.CylinderGeometry(0.10, 0.10, 0.045, 14), mats.tireBlack, `BinWheel_${num}_${wi}`);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(wx, 0.10, -0.18);
        b.add(wh);
      });
      b.add(body, lid);
      binGroup.add(b);
    });
    root.add(binGroup);

    // Tiny young sapling tree on North grass strip just West of trash bin rack (gar_01_driveway_bins.jpg!)
    root.add(createTwigCluster({
      x: 6.95, z: -14.20, rx: 0.22, rz: 0.22, count: 4, minH: 0.62, maxH: 0.95, splay: 0.14,
      soilMat: mats.leafMulch, caneMat: mats.bark, seed: 333, name: 'NorthLawn_YoungSapling',
    }));

    // 4d. Dark-Grey Freestanding Swedish Parcel Mailbox "45" + Detailed Galvanized Street Lamp (at real East curb grade!)
    const mbGroup = new THREE.Group();
    mbGroup.name = 'Front_ParcelMailbox_45';
    mbGroup.position.set(9.46, getLotGroundY(9.46, -1.52), -1.52);
    const mbPad = makeMesh(new THREE.BoxGeometry(0.50, 0.04, 0.56), mats.curbStone, 'Mailbox_ConcretePad');
    mbPad.position.y = 0.02;
    mbPad.castShadow = false;
    // Box face order: +X (street-facing front with "45"!), -X, +Y, -Y, +Z, -Z
    const mbMats = [mats.mailboxFront, mats.binGrey, mats.binGrey, mats.binGrey, mats.binGrey, mats.binGrey];
    const mbBody = makeMesh(new THREE.BoxGeometry(0.32, 1.02, 0.42), mbMats, 'Mailbox_Body');
    mbBody.position.y = 0.55;
    const mbRoof = makeMesh(new THREE.BoxGeometry(0.38, 0.06, 0.45), mats.binGrey, 'Mailbox_SlopedRoof');
    mbRoof.position.set(0.01, 1.08, 0);
    mbRoof.rotation.z = -0.18;
    mbGroup.add(mbPad, mbBody, mbRoof);
    root.add(mbGroup);

    // Detailed Galvanized Street Lamp Pole just SE of mailbox (at real East curb grade!)
    const lampGroup = new THREE.Group();
    lampGroup.name = 'Street_LampPole_Assembly';
    lampGroup.position.set(9.86, getLotGroundY(9.86, -0.95), -0.95);
    const lpCollar = makeMesh(new THREE.CylinderGeometry(0.10, 0.12, 0.09, 14), mats.blackMetal, 'Lamp_BaseCollar');
    lpCollar.position.y = 0.045;
    const lpLower = makeMesh(new THREE.CylinderGeometry(0.068, 0.072, 2.30, 14), mats.galvPole, 'Lamp_LowerSleeve');
    lpLower.position.y = 1.15;
    const lpClamp = makeMesh(new THREE.CylinderGeometry(0.078, 0.078, 0.22, 12), mats.utilityGrey, 'Lamp_InspectionClamp');
    lpClamp.position.y = 1.55;
    const lpUpper = makeMesh(new THREE.CylinderGeometry(0.040, 0.058, 3.25, 14), mats.galvPole, 'Lamp_UpperShaft');
    lpUpper.position.y = 3.90;
    const lpArm = makeMesh(new THREE.CylinderGeometry(0.028, 0.036, 0.72, 10), mats.galvPole, 'Lamp_Arm');
    lpArm.rotation.z = -Math.PI / 2 + 0.18;
    lpArm.position.set(0.32, 5.56, 0);
    const lpHead = makeMesh(new THREE.BoxGeometry(0.42, 0.085, 0.18), mats.utilityGrey, 'Lamp_Luminaire');
    lpHead.position.set(0.68, 5.64, 0);
    const lpLens = makeMesh(new THREE.BoxGeometry(0.28, 0.02, 0.12), mats.stepLed, 'Lamp_Lens');
    lpLens.position.set(0.68, 5.59, 0);
    lampGroup.add(lpCollar, lpLower, lpClamp, lpUpper, lpArm, lpHead, lpLens);
    root.add(lampGroup);

    // 4e. Kitchen NE L-Shaped Stone-Curb Flowerbed + Porch Shrubs (conforms smoothly to sloped North/East driveway edge!)
    const bedGroup = new THREE.Group();
    bedGroup.name = 'Kitchen_And_Porch_Flowerbeds';
    const zKN = EXTERIOR.zHouseN; // -8.06
    const xHE = EXTERIOR.xHouseE; // +4.53
    bedGroup.add(buildTerrainSlopedSurface({
      x0: 1.65, x1: 5.22, z0: zKN - 0.56, z1: zKN,
      segX: 6, segZ: 1, yLift: 0.03, skirtDepth: 0.06, mat: mats.leafMulch, name: 'KitBed_SoilN',
    }));
    bedGroup.add(buildTerrainSlopedSurface({
      x0: 1.60, x1: 5.26, z0: zKN - 0.60, z1: zKN - 0.52,
      segX: 6, segZ: 1, yLift: 0.06, skirtDepth: 0.08, mat: mats.curbStone, name: 'KitBed_CurbN',
    }));
    bedGroup.add(buildTerrainSlopedSurface({
      x0: xHE, x1: 5.22, z0: zKN, z1: EXTERIOR.porchZ0,
      segX: 2, segZ: 6, yLift: 0.03, skirtDepth: 0.06, mat: mats.leafMulch, name: 'KitBed_SoilE',
    }));
    bedGroup.add(buildTerrainSlopedSurface({
      x0: 5.18, x1: 5.26, z0: zKN - 0.60, z1: EXTERIOR.porchZ0,
      segX: 1, segZ: 8, yLift: 0.06, skirtDepth: 0.08, mat: mats.curbStone, name: 'KitBed_CurbE',
    }));

    [2.15, 2.95, 3.85, 4.62].forEach((px, i) => {
      const tuft = createOrganicShrub({ rx: 0.24, ry: 0.14, rz: 0.20, mat: i % 2 === 0 ? mats.shrubDarkGreen : mats.shrubGreen, seed: 601 + i, name: `KitBed_NPlant_${i}` });
      tuft.position.set(px, getLotGroundY(px, zKN - 0.28) + 0.03, zKN - 0.28);
      bedGroup.add(tuft);
    });
    const kitCornerBush = createOrganicShrub({ rx: 0.44, ry: 0.42, rz: 0.48, mat: mats.shrubGreen, seed: 615, name: 'Kitchen_NE_CornerBush' });
    kitCornerBush.position.set(4.90, getLotGroundY(4.90, zKN + 0.88) + 0.03, zKN + 0.88);
    bedGroup.add(kitCornerBush);

    const kitCopper = createOrganicShrub({ rx: 0.34, ry: 0.20, rz: 0.52, mat: mats.shrubCopper, seed: 622, name: 'Kitchen_EastCotoneaster' });
    kitCopper.position.set(4.88, getLotGroundY(4.88, -5.05) + 0.03, -5.05);
    bedGroup.add(kitCopper);

    const porchSouthBush = createOrganicShrub({ rx: 0.36, ry: 0.26, rz: 0.34, mat: mats.shrubDarkGreen, seed: 630, name: 'Porch_SouthJuniper' });
    porchSouthBush.position.set(4.94, getLotGroundY(4.94, EXTERIOR.porchZ1 + 0.27) + 0.02, EXTERIOR.porchZ1 + 0.27);
    bedGroup.add(porchSouthBush);
    root.add(bedGroup);

    // 4f. East Front Lawn Ornamental Oval Shrub Island (on gently sloped East front lawn!)
    const islGroup = new THREE.Group();
    islGroup.name = 'EastFrontLawn_ShrubIsland';
    islGroup.position.set(7.22, getLotGroundY(7.22, 1.05), 1.05);

    // Organic oval dark-mulch island bed
    const islBed = makeMesh(new THREE.CylinderGeometry(1.0, 1.06, 0.065, 24), mats.leafMulch, 'ShrubIsland_MulchBed');
    islBed.scale.set(0.92, 1, 1.32);
    islBed.position.y = 0.032;
    islBed.castShadow = false;
    islGroup.add(islBed);

    // Prominent golden-green spherical evergreen Thuja/conifer bush on North-center of island (gar_15, cal_east_south!)
    const islConifer = createOrganicShrub({ rx: 0.56, ry: 0.50, rz: 0.58, mat: mats.shrubGreen, seed: 701, name: 'ShrubIsland_RoundConifer' });
    islConifer.position.set(0.10, 0.05, -0.34);
    islGroup.add(islConifer);

    // Lush trailing dark-green ivy groundcover mat sprawling across South & West half of island (gar_15!)
    [[-0.22, 0.36, 0.44, 0.16, 0.42], [0.16, 0.58, 0.40, 0.14, 0.38], [-0.34, 0.02, 0.32, 0.13, 0.36]].forEach(([ix, iz, rx, ry, rz], k) => {
      const ivy = createOrganicShrub({ rx, ry, rz, mat: mats.shrubDarkGreen, seed: 710 + k, name: `ShrubIsland_Ivy_${k}` });
      ivy.position.set(ix, 0.04, iz);
      islGroup.add(ivy);
    });

    // Arching blue-green ornamental sedge/grass clump at South edge of island (cal_east_south.jpg!)
    const sRand = gardenRand(745);
    for (let b = 0; b < 18; b++) {
      const ba = (b / 18) * Math.PI * 2;
      const blade = makeMesh(new THREE.BoxGeometry(0.025, 0.42 + sRand() * 0.18, 0.008), mats.sedgeGrass, `Island_Sedge_${b}`);
      blade.position.set(-0.08 + Math.cos(ba) * 0.14, 0.22, 0.92 + Math.sin(ba) * 0.14);
      blade.rotation.set(Math.sin(ba) * 0.52, ba, -Math.cos(ba) * 0.52);
      blade.castShadow = false;
      islGroup.add(blade);
    }
    root.add(islGroup);

    // 4g. South Gable Wall Dormant Climbing Rose Base Plantings directly beneath BOTH Diamond Trellises
    [EXTERIOR.ridgeX - 2.05, EXTERIOR.ridgeX + 2.05].forEach((tx, ti) => {
      root.add(createTwigCluster({
        x: tx, z: EXTERIOR.zHouseS + 0.20, rx: 0.48, rz: 0.15, count: 11, minH: 0.58, maxH: 1.48, splay: 0.14,
        soilMat: mats.leafMulch, caneMat: mats.caneBrown, leafMat: ti === 0 ? mats.shrubDarkGreen : null,
        seed: 808 + ti * 13, name: `SouthGable_ClimbingRose_${ti}`,
      }));
    });

    // 4h. Sculpted Multi-Tier Winter Trees + South Lawn Sapling Whip (exact LiDAR cluster centers + video cross-check!)
    // Large stately mature deciduous tree on the deep South lawn (LiDAR cluster n=41: X=-0.54, Z=+13.69!)
    root.add(createWinterTree({
      x: -0.54, z: 13.70, height: 6.2, spread: 2.8, trunkR: 0.17, style: 'deciduous',
      barkMat: mats.bark, soilMat: mats.leafMulch, seed: 901, name: 'SouthLawn_BigDeciduousTree',
    }));
    // Tiny slender young sapling whip 1.1 m West of South tree trunk (gar_13, gar_14!)
    const whip = makeMesh(new THREE.CylinderGeometry(0.006, 0.012, 1.18, 6), mats.bark, 'SouthLawn_SaplingWhip');
    whip.position.set(-1.64, getLotGroundY(-1.64, 13.80) + 0.59, 13.80);
    whip.rotation.z = 0.05;
    root.add(whip);

    // Gnarled low wide-spreading apple tree near South Thuja hedge (LiDAR cluster n=17: X=-9.47, Z=+15.15 — gar_12, gar_14!)
    root.add(createWinterTree({
      x: -9.50, z: 15.15, height: 2.35, spread: 2.05, trunkR: 0.13, style: 'apple',
      barkMat: mats.bark, soilMat: mats.leafMulch, seed: 902, name: 'WestLawn_GnarledAppleTree',
    }));

    // Young V-forked pruned fruit tree with vertical wooden support stake in SW quadrant (LiDAR cluster n=4: X=-11.65, Z=+10.77 — gar_22!)
    root.add(createWinterTree({
      x: -11.65, z: 10.77, height: 2.05, spread: 1.25, trunkR: 0.095, style: 'young_fruit',
      barkMat: mats.bark, soilMat: mats.leafMulch, stakeMat: mats.weatheredTimber, seed: 903, name: 'WestLawn_YoungFruitTree',
    }));
  }

  // ==================== 5. EXACT-SCALE CALIBRATION VEHICLES ON DRIVEWAY ====================
  // Metallic Crimson Hyundai IONIQ 6 (4.855 m) parked nose-in directly before Garage Door (Z = -11.35)
  root.add(createHyundaiIoniq6(3.68, -11.35, Math.PI, mats));
  // Polar White Citroën C3 (3.996 m) parked nose-in facing WNW beside Kitchen corner & Porch #45
  root.add(createCitroenC3(7.28, -5.28, Math.PI - 0.08, mats));

  return { root };
}
