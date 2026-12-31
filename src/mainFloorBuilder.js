import * as THREE from 'three';
import {
  createParquetTexture,
  createWoodGrainTexture,
  createBedspreadTexture,
  createOrientalRugTexture,
  createPuzzleTableTexture,
  createZebraThrowTexture,
  createBathroomWallTileTexture,
  createBathroomFloorTileTexture,
  createWorldMapTexture,
  createExteriorViewTexture,
  createCeilingPanelTexture,
} from './textures.js';
import { ROOM } from './roomBuilder.js';

// Main Floor Architectural Constants (meters, photogrammetry-calibrated 8.42 m exterior house width!)
// Attic Bedroom sits directly above at Y = LOFT_Y (2.68 m), X in [-1.40, +1.40], Z in [0.00, 4.65]
export const HOUSE = {
  xMin: -3.75,   // West exterior wall (gives true 4.20 m wide Living, Laundry, Teen & Master rooms!)
  xMax: 4.35,    // East exterior wall (8.10 m interior / 8.42 m exterior main house width!)
  zMin: 0.10,    // South-Wing / North-Wing interior seam (gives Teen/Dining 3.55 m & Living Room 5.85 m!)
  zMax: 7.35,    // South exterior wall (Master Bedroom, Powder Room & Bedroom 1)
  spineX: 0.45,  // Central N-S spine separating West 4.20 m wing from East 3.90 m wing
  b1WestX: 1.45, // Wall separating South hallway & Powder Room from Bedroom 1
  divZ: 3.65,    // Wall separating Teen Bedroom (North) from Master Bedroom (South)
  stairZ0: 3.55, // North edge of staircase (matches Attic SE notch!)
  stairZ1: 4.65, // South edge of staircase (matches Attic South gable & Bedroom 1 North wall!)
  bathZ0: 5.75,  // Powder Room North door wall
  ceilH: 2.42,   // Main floor interior ceiling height
  loftY: 2.68,   // Attic Loft floor elevation (0.26m floor-ceiling joist slab)
  wallT: 0.12,   // Interior partition wall thickness
  extT: 0.16,    // Exterior wall thickness
};

function makeMesh(geo, mat, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Helper: build a wall segment along X (fixed Z) or Z (fixed X) with optional rectangular openings!
function buildWallWithOpenings({
  axis, // 'x' (wall runs along X at fixed z) or 'z' (wall runs along Z at fixed x)
  fixedPos,
  start,
  end,
  height,
  thickness,
  openings = [], // [{ s0, s1, y0, y1 }]
  material,
  namePrefix,
}) {
  const g = new THREE.Group();
  g.name = namePrefix;
  const sorted = [...openings].sort((a, b) => a.s0 - b.s0);

  let cur = start;
  let idx = 0;

  function addSeg(s0, s1, y0, y1, suffix) {
    const len = s1 - s0;
    const h = y1 - y0;
    if (len < 0.005 || h < 0.005) return;
    const geo = axis === 'x'
      ? new THREE.BoxGeometry(len, h, thickness)
      : new THREE.BoxGeometry(thickness, h, len);
    const mesh = makeMesh(geo, material, `${namePrefix}_${suffix}`);
    if (axis === 'x') mesh.position.set((s0 + s1) / 2, (y0 + y1) / 2, fixedPos);
    else mesh.position.set(fixedPos, (y0 + y1) / 2, (s0 + s1) / 2);
    g.add(mesh);
  }

  for (const op of sorted) {
    if (op.s0 > cur) addSeg(cur, op.s0, 0, height, `Seg_${idx++}`);
    if (op.y0 > 0.005) addSeg(op.s0, op.s1, 0, op.y0, `Sill_${idx++}`);
    if (op.y1 < height - 0.005) addSeg(op.s0, op.s1, op.y1, height, `Head_${idx++}`);
    cur = Math.max(cur, op.s1);
  }
  if (cur < end) addSeg(cur, end, 0, height, `Seg_${idx++}`);
  return g;
}

// Helper: Swedish 3-panel white interior door inside dark walnut-brown casing!
function createSwedishDoor({
  x, z, rotY = 0, width = 0.82, height = 2.04, wallT = 0.12,
  openAngle = 1.25, // radians (0 = closed, >0 opens inward)
  hingeSide = 1,    // +1 or -1
  mats, name,
}) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, 0, z);
  g.rotation.y = rotY;

  const caseW = 0.055;
  const caseD = wallT + 0.026;
  // Dark walnut frame posts + lintel (iconic signature across IMG_0365.MP4!)
  const postL = makeMesh(new THREE.BoxGeometry(caseW, height + caseW, caseD), mats.darkWoodTrim, 'Frame_L');
  postL.position.set(-width / 2 - caseW / 2 + 0.01, (height + caseW) / 2, 0);
  g.add(postL);

  const postR = makeMesh(new THREE.BoxGeometry(caseW, height + caseW, caseD), mats.darkWoodTrim, 'Frame_R');
  postR.position.set(width / 2 + caseW / 2 - 0.01, (height + caseW) / 2, 0);
  g.add(postR);

  const lintel = makeMesh(new THREE.BoxGeometry(width + caseW * 2, caseW, caseD), mats.darkWoodTrim, 'Frame_Top');
  lintel.position.set(0, height + caseW / 2, 0);
  g.add(lintel);

  // Wooden floor threshold strip
  const thresh = makeMesh(new THREE.BoxGeometry(width, 0.014, wallT + 0.01), mats.oakLight, 'Threshold');
  thresh.position.set(0, 0.007, 0);
  g.add(thresh);

  // Door leaf pivot
  const leafW = width - 0.02;
  const pivot = new THREE.Group();
  pivot.position.set(hingeSide * (leafW / 2), 0, 0);
  pivot.rotation.y = hingeSide * openAngle;

  const leaf = makeMesh(new THREE.BoxGeometry(leafW, height - 0.015, 0.04), mats.doorWhite, 'Door_Leaf');
  leaf.position.set(-hingeSide * (leafW / 2), (height - 0.015) / 2 + 0.01, 0);
  pivot.add(leaf);

  // 3 recessed classic Scandinavian horizontal panel moldings on both faces
  [0.42, 1.02, 1.60].forEach((py, pi) => {
    const ph = pi === 0 ? 0.50 : 0.44;
    const panel = makeMesh(new THREE.BoxGeometry(leafW - 0.16, ph, 0.048), mats.trimWhite, `Panel_${pi}`);
    panel.position.set(-hingeSide * (leafW / 2), py, 0);
    pivot.add(panel);
  });

  // Chrome handles on both sides
  [-0.032, 0.032].forEach((hz, hi) => {
    const hdl = makeMesh(new THREE.BoxGeometry(0.11, 0.016, 0.022), mats.chrome, `Handle_${hi}`);
    hdl.position.set(-hingeSide * (leafW - 0.09), 1.00, hz);
    pivot.add(hdl);
  });

  g.add(pivot);
  return g;
}

// Helper: Framed Window with Curtains, Radiator, and Optional Glowing Advent Star!
function createWindowAssembly({
  x, z, rotY = 0, width = 1.35, height = 1.24, sillY = 0.82,
  curtainMat, viewMat, hasAdventStar = false, starColor = 0xffdd94,
  hasValance = false, hasRadiator = true, mats, name,
}) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, 0, z);
  g.rotation.y = rotY; // Local +Z faces INTO the room!

  // Dark window frame casing + center vertical & horizontal mullions
  const fT = 0.055;
  const fD = 0.16;
  const topF = makeMesh(new THREE.BoxGeometry(width + 0.04, fT, fD), mats.darkWoodTrim, 'Win_Top');
  topF.position.set(0, sillY + height, 0);
  g.add(topF);

  const botSill = makeMesh(new THREE.BoxGeometry(width + 0.10, 0.035, 0.24), mats.oakWarm, 'Win_Sill');
  botSill.position.set(0, sillY, 0.04);
  g.add(botSill);

  [-width / 2, width / 2].forEach((wx, i) => {
    const side = makeMesh(new THREE.BoxGeometry(fT, height, fD), mats.darkWoodTrim, `Win_Side_${i}`);
    side.position.set(wx, sillY + height / 2, 0);
    g.add(side);
  });

  const mullionV = makeMesh(new THREE.BoxGeometry(0.035, height, 0.05), mats.darkWoodTrim, 'Win_MullionV');
  mullionV.position.set(0, sillY + height / 2, 0);
  g.add(mullionV);

  const mullionH = makeMesh(new THREE.BoxGeometry(width, 0.03, 0.05), mats.darkWoodTrim, 'Win_MullionH');
  mullionH.position.set(0, sillY + height * 0.56, 0);
  g.add(mullionH);

  // Exterior daylight glass plane
  const glass = makeMesh(new THREE.PlaneGeometry(width - 0.04, height - 0.04), viewMat, 'Win_Glass');
  glass.position.set(0, sillY + height / 2, -0.02);
  glass.castShadow = false;
  g.add(glass);

  // Curtain rod
  const rod = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, width + 0.44, 10), mats.darkMetal, 'Curtain_Rod');
  rod.rotation.z = Math.PI / 2;
  rod.position.set(0, sillY + height + 0.10, 0.12);
  g.add(rod);

  if (hasValance) {
    // Teen bedroom sheer dark-grey top valance curtain
    const val = makeMesh(new THREE.BoxGeometry(width + 0.18, 0.34, 0.03), curtainMat, 'Curtain_Valance');
    val.position.set(0, sillY + height - 0.06, 0.155);
    g.add(val);
  } else {
    // Full-height left & right curtain panels clearing the wooden window sill
    [-width / 2 - 0.12, width / 2 + 0.12].forEach((cx, i) => {
      const panel = makeMesh(new THREE.BoxGeometry(0.22, sillY + height + 0.04, 0.042), curtainMat, `Curtain_${i}`);
      panel.position.set(cx, (sillY + height + 0.04) / 2 + 0.04, 0.165);
      g.add(panel);
    });
  }

  // White wall radiator beneath window
  if (hasRadiator) {
    const rad = makeMesh(new THREE.BoxGeometry(width * 0.78, 0.52, 0.07), mats.radiatorWhite, 'Win_Radiator');
    rad.position.set(0, 0.42, 0.10);
    g.add(rad);
  }

  // Glowing 7-point Scandinavian Christmas Advent Star in window (Dining Hall & Bedroom 1!)
  if (hasAdventStar) {
    const starMat = new THREE.MeshStandardMaterial({
      name: 'Advent_Star_Glow',
      color: starColor,
      emissive: starColor,
      emissiveIntensity: 1.4,
      roughness: 0.4,
    });
    const star = new THREE.Group();
    star.name = 'Advent_Star';
    star.position.set(-width * 0.18, sillY + 0.42, 0.07);
    const stem = makeMesh(new THREE.CylinderGeometry(0.008, 0.012, 0.32, 8), mats.chrome, 'Star_Stem');
    stem.position.y = -0.24;
    star.add(stem);
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2;
      const ray = makeMesh(new THREE.ConeGeometry(0.052, 0.21, 4), starMat, `Star_Ray_${k}`);
      ray.position.set(Math.cos(a) * 0.10, Math.sin(a) * 0.10, 0);
      ray.rotation.z = a - Math.PI / 2;
      star.add(ray);
    }
    g.add(star);
  }

  return g;
}

export function buildMainFloorScene({ includeLights = true } = {}) {
  const root = new THREE.Group();
  root.name = 'Main_Floor_And_Staircase';

  // ==================== MATERIALS ====================
  const oakHallTex = createParquetTexture([196, 142, 76], 101);
  oakHallTex.repeat.set(4.0, 4.5);

  const birchBedTex = createParquetTexture([210, 168, 108], 145);
  birchBedTex.repeat.set(2.8, 3.2);

  const pineWoodTex = createWoodGrainTexture(208, 152, 86, 540);
  const darkWalnutTex = createWoodGrainTexture(74, 52, 36, 560);
  const ceilingTex = createCeilingPanelTexture();
  ceilingTex.repeat.set(3.5, 3.5);

  const diningRugTex = createOrientalRugTexture(false);
  const masterRugTex = createOrientalRugTexture(true);
  const puzzleTex = createPuzzleTableTexture();
  const zebraTex = createZebraThrowTexture();
  const bathWallTex = createBathroomWallTileTexture();
  const bathFloorTex = createBathroomFloorTileTexture();
  const worldMapTex = createWorldMapTexture();
  const masterBedTex = createBedspreadTexture([118, 134, 152], 620);
  const eastViewTex = createExteriorViewTexture('east');
  const westViewTex = createExteriorViewTexture('west');

  const mats = {
    floorOak: new THREE.MeshStandardMaterial({ name: 'Main_OakParquet', map: oakHallTex, roughness: 0.42, metalness: 0.04 }),
    floorBirch: new THREE.MeshStandardMaterial({ name: 'Bedroom_BirchParquet', map: birchBedTex, roughness: 0.44, metalness: 0.04 }),
    floorBath: new THREE.MeshStandardMaterial({ name: 'Bath_DarkSlateTile', map: bathFloorTex, roughness: 0.45, metalness: 0.05 }),
    wallWhite: new THREE.MeshStandardMaterial({ name: 'Main_WallOffWhite', color: 0xebe9e3, roughness: 0.86 }),
    wallCream: new THREE.MeshStandardMaterial({ name: 'Master_WallWarmCream', color: 0xe6d4b3, roughness: 0.88 }),
    wallBathTile: new THREE.MeshStandardMaterial({ name: 'Bath_WhiteGlossTile', map: bathWallTex, roughness: 0.22, metalness: 0.05 }),
    ceilingWhite: new THREE.MeshStandardMaterial({ name: 'Main_CeilingPanels', map: ceilingTex, roughness: 0.82 }),
    trimWhite: new THREE.MeshStandardMaterial({ name: 'Main_TrimWhite', color: 0xf4f3ef, roughness: 0.48 }),
    doorWhite: new THREE.MeshStandardMaterial({ name: 'Main_DoorWhite', color: 0xf5f4f0, roughness: 0.42 }),
    darkWoodTrim: new THREE.MeshStandardMaterial({ name: 'Swedish_DarkBrownTrim', map: darkWalnutTex, roughness: 0.55 }),
    oakWarm: new THREE.MeshStandardMaterial({ name: 'Pine_Furniture', map: pineWoodTex, roughness: 0.44 }),
    oakLight: new THREE.MeshStandardMaterial({ name: 'Light_OakWood', color: 0xd4a46a, roughness: 0.48 }),
    whiteMelamine: new THREE.MeshStandardMaterial({ name: 'White_Shelving', color: 0xf2f3f4, roughness: 0.36 }),
    radiatorWhite: new THREE.MeshStandardMaterial({ name: 'Radiator_White', color: 0xf0efe9, roughness: 0.3, metalness: 0.16 }),
    chrome: new THREE.MeshStandardMaterial({ name: 'Brushed_Chrome', color: 0xd6dade, roughness: 0.22, metalness: 0.85 }),
    brass: new THREE.MeshStandardMaterial({ name: 'Vintage_Brass', color: 0xc9a857, roughness: 0.28, metalness: 0.82 }),
    darkMetal: new THREE.MeshStandardMaterial({ name: 'Matte_BlackMetal', color: 0x1e2126, roughness: 0.38, metalness: 0.65 }),
    blackLeather: new THREE.MeshStandardMaterial({ name: 'Black_Leather', color: 0x1b1d21, roughness: 0.42, metalness: 0.08 }),
    tvScreen: new THREE.MeshStandardMaterial({ name: 'TV_BlackGloss', color: 0x101318, roughness: 0.12, metalness: 0.25 }),
    mirror: new THREE.MeshStandardMaterial({ name: 'Mirror_Glass', color: 0xdbe4ed, roughness: 0.06, metalness: 0.92 }),
    duvetWhite: new THREE.MeshStandardMaterial({ name: 'Duvet_CrispWhite', color: 0xf2f2ef, roughness: 0.88 }),
    greyUpholstery: new THREE.MeshStandardMaterial({ name: 'Grey_BedFabric', color: 0x525760, roughness: 0.86 }),
    greyRug: new THREE.MeshStandardMaterial({ name: 'Round_GreyRug', color: 0x6f757e, roughness: 0.94 }),
    blackRug: new THREE.MeshStandardMaterial({ name: 'Bed1_BlackRug', color: 0x1d1f24, roughness: 0.95 }),
    creamBathmat: new THREE.MeshStandardMaterial({ name: 'Bath_CreamMat', color: 0xe7e3d8, roughness: 0.94 }),
    masterSpread: new THREE.MeshStandardMaterial({ name: 'Master_BlueGreyDuvet', map: masterBedTex, roughness: 0.88 }),
    brownThrow: new THREE.MeshStandardMaterial({ name: 'Master_BrownThrow', color: 0x4b3b30, roughness: 0.92 }),
    diningRug: new THREE.MeshStandardMaterial({ name: 'Dining_OrientalRug', map: diningRugTex, roughness: 0.94 }),
    masterRug: new THREE.MeshStandardMaterial({ name: 'Master_RedRug', map: masterRugTex, roughness: 0.94 }),
    puzzleTop: new THREE.MeshStandardMaterial({ name: 'Puzzle_DiningTable', map: puzzleTex, roughness: 0.42 }),
    zebraThrow: new THREE.MeshStandardMaterial({ name: 'Zebra_ThrowBlanket', map: zebraTex, roughness: 0.9 }),
    curtainSage: new THREE.MeshStandardMaterial({ name: 'Curtain_SageGreen', color: 0x73968e, roughness: 0.88 }),
    curtainMauve: new THREE.MeshStandardMaterial({ name: 'Curtain_DustyMauve', color: 0xa67c8a, roughness: 0.88 }),
    curtainWhiteSheer: new THREE.MeshStandardMaterial({ name: 'Curtain_WhiteSheer', color: 0xf2f1ec, roughness: 0.85, transparent: true, opacity: 0.86 }),
    curtainGreySheer: new THREE.MeshStandardMaterial({ name: 'Curtain_DarkGreySheer', color: 0x5c6166, roughness: 0.85, transparent: true, opacity: 0.84 }),
    porcelain: new THREE.MeshStandardMaterial({ name: 'Bath_Porcelain', color: 0xf7f7f5, roughness: 0.16, metalness: 0.04 }),
    towelBeige: new THREE.MeshStandardMaterial({ name: 'Bath_BeigeTowel', color: 0xd4bcae, roughness: 0.94 }),
    plantGreen: new THREE.MeshStandardMaterial({ name: 'Houseplant_Green', color: 0x3b6e3a, roughness: 0.78 }),
    vwOrange: new THREE.MeshStandardMaterial({ name: 'Toy_OrangeBeetle', color: 0xe6622c, roughness: 0.25, metalness: 0.15 }),
    lampGlow: new THREE.MeshStandardMaterial({ name: 'Warm_LampGlow', color: 0xfff5dc, emissive: 0xffd27d, emissiveIntensity: 1.5, roughness: 0.3 }),
    worldMap: new THREE.MeshStandardMaterial({ name: 'Artwork_WorldMap', map: worldMapTex, roughness: 0.5 }),
    viewEast: new THREE.MeshStandardMaterial({ name: 'WindowView_East', map: eastViewTex, emissive: 0xd4e2f2, emissiveIntensity: 0.42, roughness: 0.15, side: THREE.DoubleSide }),
    viewWest: new THREE.MeshStandardMaterial({ name: 'WindowView_West', map: westViewTex, emissive: 0xd8e8d8, emissiveIntensity: 0.42, roughness: 0.15, side: THREE.DoubleSide }),
    clearBin: new THREE.MeshStandardMaterial({ name: 'Teen_StorageBin', color: 0xd0d7de, roughness: 0.3, transparent: true, opacity: 0.65 }),
  };

  // Subgroups for cutaway & visibility controls
  const archGroup = new THREE.Group();
  archGroup.name = 'MainFloor_Architecture';
  root.add(archGroup);

  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'MainFloor_Ceiling_And_Slab';
  archGroup.add(ceilingGroup);

  const stairGroup = new THREE.Group();
  stairGroup.name = 'Staircase_Assembly';
  root.add(stairGroup);

  const furnGroup = new THREE.Group();
  furnGroup.name = 'MainFloor_Furniture';
  root.add(furnGroup);

  const clutterItems = [];
  function tagClutter(o) {
    o.userData.isClutter = true;
    clutterItems.push(o);
    return o;
  }

  // ==================== 1. FLOORS (PER-ROOM MATERIALS!) ====================
  {
    const floors = new THREE.Group();
    floors.name = 'MainFloor_Slabs';
    const fT = 0.14;

    // Base structural slab beneath entire house
    const subSlab = makeMesh(
      new THREE.BoxGeometry(HOUSE.xMax - HOUSE.xMin + 0.32, fT, HOUSE.zMax - HOUSE.zMin + 0.32),
      mats.darkWoodTrim,
      'Structural_SubFloor'
    );
    subSlab.position.set((HOUSE.xMin + HOUSE.xMax) / 2, -fT / 2 - 0.005, (HOUSE.zMin + HOUSE.zMax) / 2);
    subSlab.castShadow = false;
    floors.add(subSlab);

    // Dining Hall & Central Hallway (warm oak parquet)
    const hallW = HOUSE.xMax - HOUSE.spineX; // 3.90m
    const hallL = HOUSE.stairZ1 - HOUSE.zMin; // 5.00m
    const hallFloor = makeMesh(new THREE.PlaneGeometry(hallW, hallL), mats.floorOak, 'Floor_DiningHall');
    hallFloor.rotation.x = -Math.PI / 2;
    hallFloor.position.set((HOUSE.spineX + HOUSE.xMax) / 2, 0.001, (HOUSE.zMin + HOUSE.stairZ1) / 2);
    hallFloor.castShadow = false;
    floors.add(hallFloor);

    // South Hallway strip (X: 0.45..1.45, Z: 4.65..5.75)
    const sHallFloor = makeMesh(
      new THREE.PlaneGeometry(HOUSE.b1WestX - HOUSE.spineX, HOUSE.bathZ0 - HOUSE.stairZ1),
      mats.floorOak,
      'Floor_SouthHall'
    );
    sHallFloor.rotation.x = -Math.PI / 2;
    sHallFloor.position.set((HOUSE.spineX + HOUSE.b1WestX) / 2, 0.001, (HOUSE.stairZ1 + HOUSE.bathZ0) / 2);
    sHallFloor.castShadow = false;
    floors.add(sHallFloor);

    // Bedroom 1 (TV/World-Map): lighter birch parquet
    const b1Floor = makeMesh(
      new THREE.PlaneGeometry(HOUSE.xMax - HOUSE.b1WestX, HOUSE.zMax - HOUSE.stairZ1),
      mats.floorBirch,
      'Floor_Bedroom1'
    );
    b1Floor.rotation.x = -Math.PI / 2;
    b1Floor.position.set((HOUSE.b1WestX + HOUSE.xMax) / 2, 0.001, (HOUSE.stairZ1 + HOUSE.zMax) / 2);
    b1Floor.castShadow = false;
    floors.add(b1Floor);

    // Master Bedroom & Teen Bedroom (West Wing): light birch parquet
    const westFloor = makeMesh(
      new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin, HOUSE.zMax - HOUSE.zMin),
      mats.floorBirch,
      'Floor_WestBedrooms'
    );
    westFloor.rotation.x = -Math.PI / 2;
    westFloor.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 0.001, (HOUSE.zMin + HOUSE.zMax) / 2);
    westFloor.castShadow = false;
    floors.add(westFloor);

    // Powder Room: dark charcoal slate floor tiles!
    const bathFloor = makeMesh(
      new THREE.PlaneGeometry(HOUSE.b1WestX - HOUSE.spineX, HOUSE.zMax - HOUSE.bathZ0),
      mats.floorBath,
      'Floor_PowderRoom'
    );
    bathFloor.rotation.x = -Math.PI / 2;
    bathFloor.position.set((HOUSE.spineX + HOUSE.b1WestX) / 2, 0.002, (HOUSE.bathZ0 + HOUSE.zMax) / 2);
    bathFloor.castShadow = false;
    floors.add(bathFloor);

    archGroup.add(floors);
  }

  // ==================== 2. WALLS, DOORS & EXTERIOR WINDOWS ====================
  const H = HOUSE.ceilH;
  const wT = HOUSE.wallT;
  const extT = HOUSE.extT;

  const wallsExterior = { north: null, south: null, west: null, east: null };

  // 2a. West Exterior Wall (X = -2.75) with Teen Bedroom Window & Master Bedroom Window
  {
    const g = new THREE.Group();
    g.name = 'MainWall_West_Exterior';
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin - extT / 2,
      start: HOUSE.zMin - extT,
      end: HOUSE.zMax + extT,
      height: H,
      thickness: extT,
      openings: [
        { s0: 1.10, s1: 2.45, y0: 0.82, y1: 2.06 }, // Teen Bedroom Window
        { s0: 4.65, s1: 6.00, y0: 0.82, y1: 2.06 }, // Master Bedroom Window
      ],
      material: mats.wallWhite,
      namePrefix: 'ExtWall_West',
    }));
    // Teen Bedroom window (sheer dark-grey valance)
    g.add(createWindowAssembly({
      x: HOUSE.xMin, z: 1.775, rotY: Math.PI / 2, width: 1.35, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainGreySheer, viewMat: mats.viewWest,
      hasValance: true, hasRadiator: true, mats, name: 'Window_TeenBedroom',
    }));
    // Master Bedroom window (sheer white curtains + radiator)
    g.add(createWindowAssembly({
      x: HOUSE.xMin, z: 5.325, rotY: Math.PI / 2, width: 1.35, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainWhiteSheer, viewMat: mats.viewWest,
      hasRadiator: true, mats, name: 'Window_MasterBedroom',
    }));
    wallsExterior.west = g;
    archGroup.add(g);
  }

  // 2b. East Exterior Wall (X = +4.35) with Dining Hall Window & Bedroom 1 Window
  {
    const g = new THREE.Group();
    g.name = 'MainWall_East_Exterior';
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMax + extT / 2,
      start: HOUSE.zMin - extT,
      end: HOUSE.zMax + extT,
      height: H,
      thickness: extT,
      openings: [
        { s0: 1.10, s1: 2.50, y0: 0.82, y1: 2.06 }, // Dining Hall Window
        { s0: 5.15, s1: 6.25, y0: 0.82, y1: 2.06 }, // Bedroom 1 Window (clears World Map!)
      ],
      material: mats.wallWhite,
      namePrefix: 'ExtWall_East',
    }));
    // Dining Hall window (sage-green curtains + glowing golden Advent star!)
    g.add(createWindowAssembly({
      x: HOUSE.xMax, z: 1.80, rotY: -Math.PI / 2, width: 1.40, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainSage, viewMat: mats.viewEast,
      hasAdventStar: true, starColor: 0xffd275, hasRadiator: true, mats, name: 'Window_DiningHall',
    }));
    // Bedroom 1 window (dusty-mauve curtains + silver Advent star!)
    g.add(createWindowAssembly({
      x: HOUSE.xMax, z: 5.70, rotY: -Math.PI / 2, width: 1.10, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainMauve, viewMat: mats.viewEast,
      hasAdventStar: true, starColor: 0xe6edf5, hasRadiator: true, mats, name: 'Window_Bedroom1',
    }));
    wallsExterior.east = g;
    archGroup.add(g);
  }

  // 2c. North Seam Wall (Z = -0.35): now an interior shared divider connecting straight into the North Wing!
  {
    const g = new THREE.Group();
    g.name = 'MainWall_North_Divider';
    g.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: HOUSE.zMin - extT / 2,
      start: HOUSE.xMin - extT,
      end: HOUSE.xMax + extT,
      height: H,
      thickness: extT,
      openings: [
        { s0: 0.51, s1: 1.52, y0: 0, y1: H }, // Full-height open hallway passage into North Wing!
      ],
      material: mats.wallWhite,
      namePrefix: 'DividerWall_NorthSeam',
    }));
    wallsExterior.north = g;
    archGroup.add(g);
  }

  // 2d. South Exterior Wall (Z = +7.35)
  {
    const g = new THREE.Group();
    g.name = 'MainWall_South_Exterior';
    const wLen = HOUSE.xMax - HOUSE.xMin + extT * 2;
    const slab = makeMesh(new THREE.BoxGeometry(wLen, H, extT), mats.wallWhite, 'ExtWall_South');
    slab.position.set((HOUSE.xMin + HOUSE.xMax) / 2, H / 2, HOUSE.zMax + extT / 2);
    g.add(slab);

    // Master Bedroom 2-tone warm cream lower half along South & East/West walls (IMG_0365 part2 00:27)
    const creamS = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin - 0.02, 1.18, 0.012), mats.wallCream, 'Master_CreamBand_S');
    creamS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 0.59, HOUSE.zMax - 0.008);
    g.add(creamS);

    wallsExterior.south = g;
    archGroup.add(g);
  }

  // 2e. Interior Partition Walls & Swedish 3-Panel Doors
  {
    const partGroup = new THREE.Group();
    partGroup.name = 'MainFloor_Partitions';

    // Central N-S Spine Wall (X = +0.45): Teen Bedroom door + Master Bedroom door
    partGroup.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.spineX,
      start: HOUSE.zMin,
      end: HOUSE.zMax,
      height: H,
      thickness: wT,
      openings: [
        { s0: 2.65, s1: 3.47, y0: 0, y1: 2.04 }, // Teen Bedroom doorway
        { s0: 4.72, s1: 5.54, y0: 0, y1: 2.04 }, // Master Bedroom doorway
      ],
      material: mats.wallWhite,
      namePrefix: 'Partition_CentralSpine',
    }));

    // West Wing Divider (Z = +3.65, X: -2.75 .. +0.45) between Teen Bedroom & Master Bedroom
    const divW = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin, H, wT), mats.wallWhite, 'Partition_Teen_Master');
    divW.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, HOUSE.divZ);
    partGroup.add(divW);

    // Staircase South / Bedroom 1 North Wall (Z = +4.65, X: +1.45 .. +4.35)
    const b1North = makeMesh(new THREE.BoxGeometry(HOUSE.xMax - HOUSE.b1WestX, H, wT), mats.wallWhite, 'Partition_Stair_B1');
    b1North.position.set((HOUSE.b1WestX + HOUSE.xMax) / 2, H / 2, HOUSE.stairZ1);
    partGroup.add(b1North);

    // Bedroom 1 West Wall (X = +1.45, Z: +4.65 .. +7.35) with Bedroom 1 doorway
    partGroup.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.b1WestX,
      start: HOUSE.stairZ1,
      end: HOUSE.zMax,
      height: H,
      thickness: wT,
      openings: [
        { s0: 4.72, s1: 5.54, y0: 0, y1: 2.04 }, // Bedroom 1 doorway (directly opposite Master Bedroom!)
      ],
      material: mats.wallWhite,
      namePrefix: 'Partition_B1_West',
    }));

    // Powder Room North Wall (Z = +5.75, X: +0.45 .. +1.45) with Powder Room doorway
    partGroup.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: HOUSE.bathZ0,
      start: HOUSE.spineX,
      end: HOUSE.b1WestX,
      height: H,
      thickness: wT,
      openings: [
        { s0: 0.60, s1: 1.30, y0: 0, y1: 2.04 }, // Powder Room doorway
      ],
      material: mats.wallWhite,
      namePrefix: 'Partition_Bath_North',
    }));

    // Glossy white tile liners inside Powder Room walls (X: 0.52..1.38, Z: 5.82..7.34)
    const bTileW = makeMesh(new THREE.PlaneGeometry(HOUSE.zMax - HOUSE.bathZ0 - 0.08, H), mats.wallBathTile, 'Bath_Tile_West');
    bTileW.rotation.y = Math.PI / 2;
    bTileW.position.set(HOUSE.spineX + wT / 2 + 0.006, H / 2, (HOUSE.bathZ0 + HOUSE.zMax) / 2);
    partGroup.add(bTileW);

    const bTileE = makeMesh(new THREE.PlaneGeometry(HOUSE.zMax - HOUSE.bathZ0 - 0.08, H), mats.wallBathTile, 'Bath_Tile_East');
    bTileE.rotation.y = -Math.PI / 2;
    bTileE.position.set(HOUSE.b1WestX - wT / 2 - 0.006, H / 2, (HOUSE.bathZ0 + HOUSE.zMax) / 2);
    partGroup.add(bTileE);

    // Master Bedroom warm cream lower wall band on East partition wall
    const creamE = makeMesh(new THREE.BoxGeometry(0.012, 1.18, 1.78), mats.wallCream, 'Master_CreamBand_E');
    creamE.position.set(HOUSE.spineX - wT / 2 - 0.006, 0.59, 6.45);
    partGroup.add(creamE);

    // All 4 Swedish 3-Panel Interior Doors!
    // Teen Bedroom door (hinged South Z=3.47, swings inward -X into Teen Bedroom!)
    partGroup.add(createSwedishDoor({
      x: HOUSE.spineX, z: 3.06, rotY: Math.PI / 2, width: 0.82, height: 2.04, wallT: wT,
      openAngle: -1.36, hingeSide: -1, mats, name: 'Door_TeenBedroom',
    }));
    // Master Bedroom door (hinged North Z=4.72, swings inward -X into Master Bedroom!)
    partGroup.add(createSwedishDoor({
      x: HOUSE.spineX, z: 5.13, rotY: Math.PI / 2, width: 0.82, height: 2.04, wallT: wT,
      openAngle: -1.42, hingeSide: 1, mats, name: 'Door_MasterBedroom',
    }));
    // Bedroom 1 door (hinged North Z=4.72, swings inward +X against North wall!)
    partGroup.add(createSwedishDoor({
      x: HOUSE.b1WestX, z: 5.13, rotY: -Math.PI / 2, width: 0.82, height: 2.04, wallT: wT,
      openAngle: -1.42, hingeSide: -1, mats, name: 'Door_Bedroom1',
    }));
    // Powder Room door (hinged West, slightly ajar outward -Z into hall so it clears toilet!)
    partGroup.add(createSwedishDoor({
      x: 0.95, z: HOUSE.bathZ0, rotY: 0, width: 0.70, height: 2.04, wallT: wT,
      openAngle: -0.92, hingeSide: -1, mats, name: 'Door_PowderRoom',
    }));

    archGroup.add(partGroup);
  }

  // ==================== 3. MAIN CEILING / LOFT FLOOR SLAB WITH STAIRWELL CUTOUT ====================
  {
    const slabT = HOUSE.loftY - HOUSE.ceilH; // 0.26m joist floor slab
    const slabY = HOUSE.ceilH + slabT / 2;

    // Split ceiling slab cleanly into 4 rectangular panels surrounding the stairwell cutout:
    // Cutout: X in [+0.75, +3.35], Z in [3.55, 4.65]
    function addSlab(x0, x1, z0, z1, name) {
      const m = makeMesh(new THREE.BoxGeometry(x1 - x0, slabT, z1 - z0), mats.ceilingWhite, name);
      m.position.set((x0 + x1) / 2, slabY, (z0 + z1) / 2);
      m.castShadow = false;
      ceilingGroup.add(m);
    }

    // North section (full width, Z: -0.35 .. 3.55)
    addSlab(HOUSE.xMin - extT, HOUSE.xMax + extT, HOUSE.zMin - extT, HOUSE.stairZ0, 'CeilingSlab_North');
    // South section (full width, Z: 4.65 .. 7.35)
    addSlab(HOUSE.xMin - extT, HOUSE.xMax + extT, HOUSE.stairZ1, HOUSE.zMax + extT, 'CeilingSlab_South');
    // West of stairwell cutout (X: -2.75 .. +0.75, Z: 3.55 .. 4.65 — includes Attic top landing!)
    addSlab(HOUSE.xMin - extT, 0.75, HOUSE.stairZ0, HOUSE.stairZ1, 'CeilingSlab_WestLanding');
    // East of stairwell cutout (X: +3.35 .. +4.35, Z: 3.55 .. 4.65)
    addSlab(3.35, HOUSE.xMax + extT, HOUSE.stairZ0, HOUSE.stairZ1, 'CeilingSlab_EastStrip');

    // Warm oak landing surface right outside Attic Bedroom door (X: +0.25 .. +0.75, Y = loftY)
    const topLanding = makeMesh(
      new THREE.BoxGeometry(0.54, 0.02, HOUSE.stairZ1 - HOUSE.stairZ0),
      mats.floorOak,
      'Stair_Top_Landing'
    );
    topLanding.position.set(0.50, HOUSE.loftY - 0.008, (HOUSE.stairZ0 + HOUSE.stairZ1) / 2);
    stairGroup.add(topLanding);

    // Flush round ceiling lights on Main Floor ceiling (Dining Hall, Hallway, Bedrooms, Bath)
    [
      [0.95, 3.60, 0.14], // Hallway dome light visible through open stairs!
      [0.95, 0.65, 0.14], // North Hallway ceiling dome light (near vacuum & 6 blue photos!)
      [-1.65, 5.50, 0.16], // Master Bedroom ceiling globe (centered in 4.20 m room!)
      [-1.65, 1.85, 0.16], // Teen Bedroom ceiling lamp (centered in 4.20 m room!)
      [2.85, 6.00, 0.15], // Bedroom 1 ceiling lamp
      [0.95, 6.50, 0.06], // Powder Room recessed downlight
    ].forEach(([lx, lz, lr], idx) => {
      const dome = makeMesh(new THREE.CylinderGeometry(lr, lr * 0.85, 0.055, 20), mats.lampGlow, `Ceiling_Light_${idx}`);
      dome.position.set(lx, HOUSE.ceilH - 0.028, lz);
      dome.castShadow = false;
      ceilingGroup.add(dome);
    });
  }

  // ==================== 4. OPEN-RISER STAIRCASE & STAIRWELL (MAIN FLOOR <-> ATTIC LOFT!) ====================
  {
    const xTop = 0.76;
    const xBot = 3.24;
    const numSteps = 13;
    const stairW = HOUSE.stairZ1 - HOUSE.stairZ0 - 0.12; // ~0.98m tread width
    const zMid = (HOUSE.stairZ0 + HOUSE.stairZ1) / 2;    // 4.10m
    const rise = HOUSE.loftY / numSteps;                 // ~0.206m
    const run = (xBot - xTop) / (numSteps - 1);          // ~0.207m

    // 13 open-riser wooden treads with pale beige non-slip carpet pads (IMG_0365 part1a 00:07, 00:14)
    for (let i = 0; i < numSteps; i++) {
      const tx = xTop + i * run;
      const ty = HOUSE.loftY - (i + 1) * rise;
      const tread = makeMesh(new THREE.BoxGeometry(0.24, 0.042, stairW), mats.oakLight, `Stair_Tread_${i}`);
      tread.position.set(tx + 0.05, ty + 0.021, zMid);
      stairGroup.add(tread);

      // Subtle white front nosing edge matching video!
      const nosing = makeMesh(new THREE.BoxGeometry(0.018, 0.044, stairW), mats.trimWhite, `Stair_Nosing_${i}`);
      nosing.position.set(tx + 0.165, ty + 0.021, zMid);
      stairGroup.add(nosing);
    }

    // Two white diagonal stair stringers (North & South edges of treads)
    const diagLen = Math.hypot(xBot - xTop + 0.25, HOUSE.loftY);
    const stairAngle = Math.atan2(HOUSE.loftY, xBot - xTop);
    [HOUSE.stairZ0 + 0.04, HOUSE.stairZ1 - 0.04].forEach((sz, si) => {
      const stringer = makeMesh(new THREE.BoxGeometry(diagLen, 0.22, 0.045), mats.trimWhite, `Stair_Stringer_${si}`);
      stringer.position.set((xTop + xBot) / 2 + 0.04, HOUSE.loftY / 2 - 0.04, sz);
      stringer.rotation.z = -stairAngle;
      stairGroup.add(stringer);
    });

    // Iconic white vertical-slat balustrade on North side of staircase (Z = 3.57, exact flush join!)
    const railX0 = 1.42;
    const railX1 = xBot + 0.14;
    const railYAt = (sx) => {
      const t = (sx - xTop) / (xBot - xTop);
      return HOUSE.loftY * (1 - t) + 0.90;
    };
    const rY0 = railYAt(railX0);
    const rY1 = railYAt(railX1);
    const railLen = Math.hypot(railX1 - railX0, rY0 - rY1);
    const handrail = makeMesh(new THREE.BoxGeometry(railLen, 0.055, 0.055), mats.trimWhite, 'Stair_Handrail_North');
    handrail.position.set((railX0 + railX1) / 2, (rY0 + rY1) / 2, HOUSE.stairZ0 + 0.04);
    handrail.rotation.z = -Math.atan2(rY0 - rY1, railX1 - railX0);
    stairGroup.add(handrail);

    // Tall vertical white slats terminating strictly inside the sloped handrail (zero poke-through!)
    for (let k = 0; k < 10; k++) {
      const sx = railX0 + 0.08 + k * ((railX1 - railX0 - 0.16) / 9);
      const tFrac = (sx - xTop) / (xBot - xTop);
      const yStep = Math.max(0, HOUSE.loftY * (1 - tFrac));
      const yTop = railYAt(sx) - 0.015;
      const slatH = Math.max(0.35, yTop - yStep);
      const slat = makeMesh(new THREE.BoxGeometry(0.030, slatH, 0.030), mats.trimWhite, `Stair_Slat_${k}`);
      slat.position.set(sx, yStep + slatH / 2, HOUSE.stairZ0 + 0.04);
      stairGroup.add(slat);
    }

    // Bottom newel post terminating cleanly at the bottom end of the handrail
    const newelH = rY1 + 0.025;
    const newel = makeMesh(new THREE.BoxGeometry(0.072, newelH, 0.072), mats.trimWhite, 'Stair_NewelPost');
    newel.position.set(railX1, newelH / 2, HOUSE.stairZ0 + 0.04);
    stairGroup.add(newel);

    // Upper Stairwell South Wall & Sloped Soffit enclosing upper stairs seamlessly to Attic Bedroom!
    const upperStairWalls = new THREE.Group();
    upperStairWalls.name = 'Upper_Stairwell_Enclosure';

    // South stairwell wall rising above Main Floor ceiling along Z = 4.65 (X: +0.25 .. +3.35)
    const swShape = new THREE.Shape();
    swShape.moveTo(0.25, HOUSE.ceilH);
    swShape.lineTo(3.35, HOUSE.ceilH);
    swShape.lineTo(3.35, HOUSE.ceilH + 0.28);
    swShape.lineTo(0.25, HOUSE.loftY + 2.13);
    swShape.closePath();
    const swGeo = new THREE.ExtrudeGeometry(swShape, { depth: 0.14, bevelEnabled: false });
    const swMesh = makeMesh(swGeo, mats.wallWhite, 'Stairwell_UpperSouthWall');
    swMesh.position.z = HOUSE.stairZ1;
    upperStairWalls.add(swMesh);

    // North stairwell wall segment directly outside Attic door (X: +1.40 .. +3.35 above ceiling)
    const nwShape = new THREE.Shape();
    nwShape.moveTo(1.40, HOUSE.ceilH);
    nwShape.lineTo(3.35, HOUSE.ceilH);
    nwShape.lineTo(3.35, HOUSE.ceilH + 0.28);
    nwShape.lineTo(1.40, HOUSE.loftY + 1.25);
    nwShape.closePath();
    const nwGeo = new THREE.ExtrudeGeometry(nwShape, { depth: 0.10, bevelEnabled: false });
    const nwMesh = makeMesh(nwGeo, mats.wallWhite, 'Stairwell_UpperNorthWall');
    nwMesh.position.z = HOUSE.stairZ0 - 0.10;
    upperStairWalls.add(nwMesh);

    // Sloped white ceiling soffit over stairs
    const soffitLen = Math.hypot(3.12, (HOUSE.loftY + 2.13) - (HOUSE.ceilH + 0.28));
    const soffitAng = Math.atan2((HOUSE.loftY + 2.13) - (HOUSE.ceilH + 0.28), 3.12);
    const soffit = makeMesh(new THREE.BoxGeometry(soffitLen, 0.14, HOUSE.stairZ1 - HOUSE.stairZ0 + 0.24), mats.wallWhite, 'Stairwell_SlopedCeiling');
    soffit.position.set(1.80, ((HOUSE.loftY + 2.13) + (HOUSE.ceilH + 0.28)) / 2 + 0.06, zMid);
    soffit.rotation.z = -soffitAng;
    upperStairWalls.add(soffit);

    // Round wooden-framed frosted wall lamp mounted on North wall right outside Attic door (part1a 00:03, 00:05, 00:16)
    const stairSconce = new THREE.Group();
    stairSconce.name = 'Stairwell_WoodRim_Lamp';
    stairSconce.position.set(0.74, HOUSE.loftY + 1.38, HOUSE.stairZ0 + 0.03);
    const rim = makeMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.045, 22), mats.oakWarm, 'Sconce_WoodRim');
    rim.rotation.x = Math.PI / 2;
    stairSconce.add(rim);
    const glassDome = makeMesh(new THREE.SphereGeometry(0.115, 16, 12), mats.lampGlow, 'Sconce_Dome');
    glassDome.scale.set(1, 1, 0.45);
    glassDome.position.z = 0.025;
    stairSconce.add(glassDome);
    upperStairWalls.add(stairSconce);

    ceilingGroup.add(upperStairWalls);
  }

  // ==================== 5. ROOM 1: DINING & PUZZLE HALL (EAST NORTH WING) ====================
  {
    const dining = new THREE.Group();
    dining.name = 'Room_Dining_Puzzle_Hall';

    // Burgundy/Navy Traditional Oriental Rug under dining table
    const rug = makeMesh(new THREE.BoxGeometry(1.75, 0.008, 2.35), mats.diningRug, 'Dining_Oriental_Rug');
    rug.position.set(2.90, 0.004, 1.85);
    rug.castShadow = false;
    dining.add(rug);

    // Oval Honey-Oak Dining Table covered in Half-Assembled Jigsaw Puzzle! (part1a 00:12, part3 00:25)
    const table = new THREE.Group();
    table.name = 'Oval_Puzzle_DiningTable';
    table.position.set(2.92, 0, 1.88);

    const ovalTop = makeMesh(new THREE.CylinderGeometry(0.84, 0.84, 0.036, 36), mats.puzzleTop, 'Table_OvalTop');
    ovalTop.scale.set(0.68, 1.0, 1.06); // ~1.14m wide x 1.78m long oval!
    ovalTop.position.y = 0.74;
    table.add(ovalTop);

    // 4 tapered wooden table legs + apron
    [[-0.36, -0.58], [0.36, -0.58], [-0.36, 0.58], [0.36, 0.58]].forEach(([lx, lz], i) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.026, 0.018, 0.72, 10), mats.oakWarm, `Table_Leg_${i}`);
      leg.position.set(lx, 0.36, lz);
      table.add(leg);
    });

    // Colorful Jigsaw Puzzle Box resting on South half of table!
    const puzBox = makeMesh(
      new THREE.BoxGeometry(0.36, 0.055, 0.27),
      new THREE.MeshStandardMaterial({ color: 0x3b4d78, roughness: 0.55 }),
      'Puzzle_Box'
    );
    puzBox.position.set(0.08, 0.785, 0.28);
    puzBox.rotation.y = 0.22;
    tagClutter(puzBox);
    table.add(puzBox);
    dining.add(table);

    // 4 Light-Wood Spindle-Back Dining Chairs with Grey Cushions
    function createDiningChair(cx, cz, rotY, name) {
      const ch = new THREE.Group();
      ch.name = name;
      ch.position.set(cx, 0, cz);
      ch.rotation.y = rotY;
      const seat = makeMesh(new THREE.BoxGeometry(0.42, 0.035, 0.42), mats.oakLight, 'Seat');
      seat.position.y = 0.45;
      ch.add(seat);
      const cushion = makeMesh(new THREE.BoxGeometry(0.38, 0.032, 0.38), mats.greyRug, 'Cushion');
      cushion.position.y = 0.48;
      ch.add(cushion);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz], i) => {
        const leg = makeMesh(new THREE.CylinderGeometry(0.015, 0.012, 0.44, 8), mats.oakLight, `Leg_${i}`);
        leg.position.set(lx, 0.22, lz);
        ch.add(leg);
      });
      // Spindle backrest
      for (let s = -2; s <= 2; s++) {
        const sp = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.44, 8), mats.oakLight, `Spindle_${s}`);
        sp.position.set(s * 0.075, 0.68, -0.19);
        ch.add(sp);
      }
      const rail = makeMesh(new THREE.BoxGeometry(0.41, 0.045, 0.025), mats.oakLight, 'TopRail');
      rail.position.set(0, 0.90, -0.19);
      ch.add(rail);
      return ch;
    }

    dining.add(createDiningChair(2.26, 1.55, Math.PI / 2 - 0.18, 'DiningChair_NW'));
    dining.add(createDiningChair(2.34, 2.38, Math.PI / 2 + 0.32, 'DiningChair_SW'));
    dining.add(createDiningChair(3.62, 1.48, -Math.PI / 2 + 0.15, 'DiningChair_NE'));
    dining.add(createDiningChair(3.66, 2.24, -Math.PI / 2 - 0.20, 'DiningChair_SE'));

    // Vintage 5-Arm Brass Chandelier with White Tulip Shades overhead (part1a 00:12.5, part3 00:20)
    const chand = new THREE.Group();
    chand.name = 'Dining_Chandelier';
    chand.position.set(2.92, HOUSE.ceilH, 1.88);
    const downRod = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 8), mats.brass, 'Chand_Rod');
    downRod.position.y = -0.28;
    chand.add(downRod);
    const hub = makeMesh(new THREE.SphereGeometry(0.055, 12, 10), mats.brass, 'Chand_Hub');
    hub.position.y = -0.58;
    chand.add(hub);
    for (let a = 0; a < 5; a++) {
      const ang = (a / 5) * Math.PI * 2;
      const arm = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.24, 8), mats.brass, `Chand_Arm_${a}`);
      arm.position.set(Math.cos(ang) * 0.12, -0.55, Math.sin(ang) * 0.12);
      arm.rotation.z = Math.PI / 2 - 0.25;
      arm.rotation.y = -ang;
      chand.add(arm);
      const tulip = makeMesh(new THREE.ConeGeometry(0.072, 0.11, 14, 1, true), mats.lampGlow, `Chand_Tulip_${a}`);
      tulip.material = mats.lampGlow.clone();
      tulip.material.side = THREE.DoubleSide;
      tulip.position.set(Math.cos(ang) * 0.23, -0.49, Math.sin(ang) * 0.23);
      tulip.rotation.x = Math.PI;
      chand.add(tulip);
    }
    ceilingGroup.add(chand);

    // North Wall Family Photo Gallery (~18 framed photos, part3 00:21–00:22)
    const gallery = new THREE.Group();
    gallery.name = 'North_Family_PhotoGallery';
    const frameSpecs = [
      // [x, y, w, h, frameColor]
      [1.68, 1.72, 0.26, 0.34, 0x1e2024], [2.02, 1.78, 0.24, 0.19, 0xb8964c],
      [2.34, 1.76, 0.28, 0.22, 0x8f6b42], [2.68, 1.74, 0.24, 0.26, 0x222428],
      [2.98, 1.76, 0.22, 0.20, 0xbfa064], [3.26, 1.72, 0.18, 0.22, 0x26282c],
      [1.72, 1.38, 0.22, 0.18, 0x8a6944], [2.06, 1.42, 0.30, 0.24, 0xc7a860],
      [2.44, 1.40, 0.32, 0.25, 0x22252a], [2.84, 1.42, 0.28, 0.22, 0x8f6d48],
      [3.18, 1.40, 0.22, 0.22, 0xe8e6e0], [1.76, 1.12, 0.24, 0.18, 0x2a2c30],
      [2.12, 1.12, 0.26, 0.20, 0x8a6a46], [2.52, 1.12, 0.30, 0.20, 0x1f2226],
      [2.90, 1.14, 0.24, 0.19, 0xe5e3dd], [3.20, 1.14, 0.20, 0.18, 0xb89854],
      [3.70, 1.46, 0.28, 0.22, 0x202226], [4.04, 1.46, 0.26, 0.22, 0x202226],
    ];
    frameSpecs.forEach(([fx, fy, fw, fh, fc], i) => {
      const fMat = new THREE.MeshStandardMaterial({ color: fc, roughness: 0.5 });
      const fr = makeMesh(new THREE.BoxGeometry(fw, fh, 0.018), fMat, `GalleryFrame_${i}`);
      fr.position.set(fx, fy, HOUSE.zMin + 0.012);
      gallery.add(fr);
      const pic = makeMesh(
        new THREE.BoxGeometry(fw - 0.036, fh - 0.036, 0.004),
        new THREE.MeshStandardMaterial({ color: 0xc2b8a8 - (i % 4) * 0x111111, roughness: 0.7 }),
        `GalleryPic_${i}`
      );
      pic.position.set(fx, fy, HOUSE.zMin + 0.022);
      gallery.add(pic);
    });
    wallsExterior.north.add(gallery);

    // Wall-mounted White Mini-Split AC / Heat Pump in NE corner (part1a 00:12, part3 00:21)
    const ac = makeMesh(new THREE.BoxGeometry(0.84, 0.26, 0.22), mats.whiteMelamine, 'MiniSplit_HeatPump');
    ac.position.set(3.84, 2.08, HOUSE.zMin + 0.12);
    wallsExterior.north.add(ac);

    // Warm Wood Console / Sideboard Table under AC unit (NE corner) + candlesticks & Santa!
    const consoleTbl = new THREE.Group();
    consoleTbl.name = 'NE_Console_Sideboard';
    consoleTbl.position.set(3.78, 0, HOUSE.zMin + 0.24);
    const cTop = makeMesh(new THREE.BoxGeometry(0.98, 0.03, 0.42), mats.oakWarm, 'Console_Top');
    cTop.position.y = 0.76;
    consoleTbl.add(cTop);
    [[-0.44, -0.17], [0.44, -0.17], [-0.44, 0.17], [0.44, 0.17]].forEach(([lx, lz], i) => {
      const l = makeMesh(new THREE.CylinderGeometry(0.018, 0.014, 0.75, 8), mats.oakWarm, `CLeg_${i}`);
      l.position.set(lx, 0.375, lz);
      consoleTbl.add(l);
    });
    const santa = makeMesh(new THREE.ConeGeometry(0.055, 0.19, 12), new THREE.MeshStandardMaterial({ color: 0xb82828, roughness: 0.8 }), 'Santa_Figurine');
    santa.position.set(0.32, 0.87, 0.05);
    tagClutter(santa);
    consoleTbl.add(santa);
    dining.add(consoleTbl);

    // White Folding Metal Laundry Drying Rack at NW Dining corner (part3 00:21–00:22)
    const rack = new THREE.Group();
    rack.name = 'White_Laundry_DryingRack';
    rack.position.set(1.88, 0, HOUSE.zMin + 0.46);
    rack.rotation.y = 0.28;
    const rTop = makeMesh(new THREE.BoxGeometry(0.92, 0.018, 0.48), mats.trimWhite, 'Rack_TopFrame');
    rTop.position.y = 0.86;
    rack.add(rTop);
    [-0.35, 0.35].forEach((rx, i) => {
      const xLeg1 = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 1.02, 8), mats.trimWhite, `Rack_LegA_${i}`);
      xLeg1.position.set(rx, 0.43, 0);
      xLeg1.rotation.z = 0.45;
      rack.add(xLeg1);
      const xLeg2 = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 1.02, 8), mats.trimWhite, `Rack_LegB_${i}`);
      xLeg2.position.set(rx, 0.43, 0);
      xLeg2.rotation.z = -0.45;
      rack.add(xLeg2);
    });
    tagClutter(rack);
    dining.add(rack);

    // East Stair-Landing B&W Framed Photo Collage + Black Wi-Fi Router with Green LEDs (part1a 00:10, 00:21)
    const eastCollage = new THREE.Group();
    eastCollage.name = 'StairLanding_PhotoCollage_Router';
    // 3 large stacked frames left + 5 smaller frames right on East exterior wall (X = 4.35, Z = 2.8..4.4)
    [
      [3.12, 1.78, 0.46, 0.34], [3.12, 1.38, 0.46, 0.34], [3.12, 0.98, 0.46, 0.34],
      [3.72, 1.66, 0.26, 0.22], [4.04, 1.66, 0.26, 0.22], [3.72, 1.38, 0.26, 0.22],
      [4.04, 1.38, 0.26, 0.22], [3.86, 1.10, 0.32, 0.24],
    ].forEach(([fz, fy, fw, fh], i) => {
      const fr = makeMesh(new THREE.BoxGeometry(0.018, fh, fw), mats.darkMetal, `EastBW_Frame_${i}`);
      fr.position.set(HOUSE.xMax - 0.012, fy, fz);
      eastCollage.add(fr);
      const inner = makeMesh(new THREE.BoxGeometry(0.006, fh - 0.045, fw - 0.045), mats.trimWhite, `EastBW_Mat_${i}`);
      inner.position.set(HOUSE.xMax - 0.022, fy, fz);
      eastCollage.add(inner);
    });

    // Black Wi-Fi Router + Glowing Green LEDs + White Fiber ONT Box (part1a 00:10, 00:21)
    const router = makeMesh(new THREE.BoxGeometry(0.055, 0.16, 0.21), mats.darkMetal, 'WiFi_Router');
    router.position.set(HOUSE.xMax - 0.035, 0.30, 3.62);
    eastCollage.add(router);
    const led = makeMesh(
      new THREE.BoxGeometry(0.01, 0.025, 0.08),
      new THREE.MeshStandardMaterial({ color: 0x35e862, emissive: 0x22dd55, emissiveIntensity: 2.2 }),
      'Router_GreenLEDs'
    );
    led.position.set(HOUSE.xMax - 0.064, 0.32, 3.62);
    eastCollage.add(led);
    const ontBox = makeMesh(new THREE.BoxGeometry(0.045, 0.16, 0.18), mats.whiteMelamine, 'Fiber_ONT_Box');
    ontBox.position.set(HOUSE.xMax - 0.03, 0.29, 3.88);
    eastCollage.add(ontBox);
    wallsExterior.east.add(eastCollage);

    // HUGE 4-Bay White Bookcase along West wall of Dining Hall (X = +0.52..+0.84, Z = 0.90..2.52, part3 00:29–00:44!)
    const bookcase = new THREE.Group();
    bookcase.name = 'Hall_4Bay_WhiteBookcase';
    const bcX = HOUSE.spineX + wT / 2 + 0.16; // 0.67
    const bcZ0 = 0.92;
    const bcW = 1.62; // 4 bays x ~40cm
    const bcH = 2.02;
    const bcD = 0.30;

    // Back panel
    const bcBack = makeMesh(new THREE.BoxGeometry(0.014, bcH, bcW), mats.whiteMelamine, 'BC_Back');
    bcBack.position.set(bcX - bcD / 2, bcH / 2, bcZ0 + bcW / 2);
    bookcase.add(bcBack);

    // 5 vertical dividers creating 4 bays
    for (let v = 0; v <= 4; v++) {
      const div = makeMesh(new THREE.BoxGeometry(bcD, bcH, 0.028), mats.whiteMelamine, `BC_Vert_${v}`);
      div.position.set(bcX, bcH / 2, bcZ0 + (v / 4) * bcW);
      bookcase.add(div);
    }
    // 6 horizontal shelves
    const shelfYs = [0.05, 0.42, 0.78, 1.14, 1.52, 2.00];
    shelfYs.forEach((sy, si) => {
      const sh = makeMesh(new THREE.BoxGeometry(bcD, 0.026, bcW), mats.whiteMelamine, `BC_Shelf_${si}`);
      sh.position.set(bcX, sy, bcZ0 + bcW / 2);
      bookcase.add(sh);
    });

    // Populate shelves with classic tan encyclopedias, colorful books, red & blue game boxes (part3 00:37–00:42)
    const bcColors = [0xc9a97c, 0xc7a372, 0x9e2928, 0x2c4b75, 0x456b4d, 0x3b3e46, 0xd8c392, 0x7b4c38];
    for (let bay = 0; bay < 4; bay++) {
      const bzCenter = bcZ0 + (bay + 0.5) * (bcW / 4);
      for (let row = 0; row < 5; row++) {
        const yBase = shelfYs[row] + 0.014;
        // Row 3 (y=1.14) has the distinctive vintage tan encyclopedias across bays 1-2!
        const isEncyc = row === 3 && (bay === 1 || bay === 2);
        const count = isEncyc ? 8 : 6;
        for (let b = 0; b < count; b++) {
          const bw = (0.34 / count) - 0.004;
          const bh = isEncyc ? 0.27 : 0.20 + ((bay + row + b) % 3) * 0.03;
          const col = isEncyc ? 0xc5a270 : bcColors[(bay * 5 + row * 3 + b) % bcColors.length];
          const book = makeMesh(
            new THREE.BoxGeometry(0.19, bh, bw),
            new THREE.MeshStandardMaterial({ color: col, roughness: 0.65 }),
            `BC_Book_${bay}_${row}_${b}`
          );
          book.position.set(bcX + 0.01, yBase + bh / 2, bzCenter - 0.165 + (b + 0.5) * (0.33 / count));
          bookcase.add(book);
        }
      }
    }

    // Iconic Top-of-Bookcase Decor (part3 00:30, 00:33–00:35): Antique Black Sewing Machine, Vintage Brown Suitcase, Two Green Ferns!
    const sewingBase = makeMesh(new THREE.BoxGeometry(0.22, 0.04, 0.36), mats.oakWarm, 'Antique_SewingBase');
    sewingBase.position.set(bcX, bcH + 0.02, bcZ0 + 0.55);
    bookcase.add(sewingBase);
    const sewingArm = makeMesh(new THREE.BoxGeometry(0.11, 0.19, 0.28), mats.darkMetal, 'Antique_SewingMachine');
    sewingArm.position.set(bcX, bcH + 0.13, bcZ0 + 0.55);
    bookcase.add(sewingArm);

    const suitcase = makeMesh(new THREE.BoxGeometry(0.24, 0.22, 0.42), mats.oakWarm, 'Vintage_Suitcase');
    suitcase.position.set(bcX, bcH + 0.11, bcZ0 + 1.02);
    bookcase.add(suitcase);

    [bcZ0 + 0.16, bcZ0 + 1.44].forEach((fz, i) => {
      const pot = makeMesh(new THREE.CylinderGeometry(0.065, 0.05, 0.11, 12), mats.darkMetal, `BC_FernPot_${i}`);
      pot.position.set(bcX, bcH + 0.055, fz);
      bookcase.add(pot);
      const foliage = makeMesh(new THREE.DodecahedronGeometry(0.13, 1), mats.plantGreen, `BC_Fern_${i}`);
      foliage.scale.set(1.1, 0.8, 1.1);
      foliage.position.set(bcX, bcH + 0.16, fz);
      bookcase.add(foliage);
    });
    dining.add(bookcase);

    // 6 Framed Blue-Sky Landscape Photos (2 rows x 3) + White Miele Vacuum Cleaner North of Bookcase (Z: 0.25..0.90)
    const blueWall = new THREE.Group();
    blueWall.name = 'BluePhotos_And_Vacuum';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const pz = 0.28 + c * 0.26;
        const py = 1.62 - r * 0.30;
        const fr = makeMesh(new THREE.BoxGeometry(0.018, 0.24, 0.23), mats.darkMetal, `BlueFrame_${r}_${c}`);
        fr.position.set(HOUSE.spineX + wT / 2 + 0.012, py, pz);
        blueWall.add(fr);
        const sky = makeMesh(
          new THREE.BoxGeometry(0.006, 0.16, 0.16),
          new THREE.MeshStandardMaterial({ color: 0x4c7eb8 + c * 0x080c08, roughness: 0.55 }),
          `BluePic_${r}_${c}`
        );
        sky.position.set(HOUSE.spineX + wT / 2 + 0.022, py, pz);
        blueWall.add(sky);
      }
    }
    // White Miele Canister Vacuum Cleaner with Curved Silver Wand & Hose (part3 00:31, 00:40)
    const vac = new THREE.Group();
    vac.name = 'Miele_Vacuum_Cleaner';
    vac.position.set(HOUSE.spineX + 0.28, 0, 0.62);
    const vBody = makeMesh(new THREE.BoxGeometry(0.28, 0.20, 0.40), mats.whiteMelamine, 'Vac_Body');
    vBody.position.y = 0.12;
    vac.add(vBody);
    const vWand = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.96, 10), mats.chrome, 'Vac_Wand');
    vWand.position.set(0.04, 0.54, -0.18);
    vac.add(vWand);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.22, 0.06),
      new THREE.Vector3(0.02, 0.72, 0.18),
      new THREE.Vector3(0.05, 1.12, 0.02),
      new THREE.Vector3(0.04, 1.00, -0.18),
    ]);
    vac.add(makeMesh(new THREE.TubeGeometry(hoseCurve, 18, 0.018, 8, false), mats.greyRug, 'Vac_Hose'));
    tagClutter(vac);
    blueWall.add(vac);
    dining.add(blueWall);

    // Black Leather Recliner with Zebra-Stripe Throw Blanket + Small White Chair Tucked Under Stairs! (part1b 00:04–00:07)
    const underStair = new THREE.Group();
    underStair.name = 'UnderStair_Recliner_Corner';

    const rec = new THREE.Group();
    rec.position.set(1.66, 0, 3.68);
    rec.rotation.y = Math.PI - 0.18; // Facing North into Dining Hall
    const rSeat = makeMesh(new THREE.BoxGeometry(0.68, 0.34, 0.72), mats.blackLeather, 'HallRec_Seat');
    rSeat.position.y = 0.24;
    rec.add(rSeat);
    const rBack = makeMesh(new THREE.BoxGeometry(0.66, 0.68, 0.22), mats.blackLeather, 'HallRec_Back');
    rBack.position.set(0, 0.64, -0.28);
    rBack.rotation.x = -0.22;
    rec.add(rBack);
    [-0.36, 0.36].forEach((ax, i) => {
      const arm = makeMesh(new THREE.BoxGeometry(0.14, 0.34, 0.68), mats.blackLeather, `HallRec_Arm_${i}`);
      arm.position.set(ax, 0.42, 0);
      rec.add(arm);
    });
    // Draped Zebra-Stripe Throw Blanket across seat!
    const zebra = makeMesh(new THREE.BoxGeometry(0.56, 0.12, 0.52), mats.zebraThrow, 'Zebra_Throw');
    zebra.position.set(0.06, 0.45, 0.10);
    zebra.rotation.y = 0.22;
    tagClutter(zebra);
    rec.add(zebra);
    underStair.add(rec);

    // Small white plastic chair + wooden bedside cube tucked deeper under stairs (part1b 00:04.5)
    const smChair = makeMesh(new THREE.BoxGeometry(0.42, 0.44, 0.42), mats.whiteMelamine, 'UnderStair_WhiteChair');
    smChair.position.set(2.35, 0.42, 3.88);
    underStair.add(smChair);
    const smCube = makeMesh(new THREE.BoxGeometry(0.42, 0.42, 0.42), mats.oakWarm, 'UnderStair_WoodStand');
    smCube.position.set(2.58, 0.21, 4.18);
    underStair.add(smCube);

    dining.add(underStair);
    furnGroup.add(dining);
  }

  // ==================== 6. ROOM 2: BEDROOM 1 — TV, WORLD MAP & BINDER WALL (SE CORNER) ====================
  {
    const b1 = new THREE.Group();
    b1.name = 'Room_Bedroom1_TV_Binders';
    // Bounds: X in [1.45, 4.35], Z in [4.65, 7.35]

    // Dark-brown Bed against South-East corner with fluffy white duvet (part1b 00:10–00:11)
    const bed = new THREE.Group();
    bed.name = 'B1_Bed';
    const base = makeMesh(new THREE.BoxGeometry(2.02, 0.34, 1.18), mats.darkWoodTrim, 'B1_BedFrame');
    base.position.set(3.26, 0.19, 6.72);
    bed.add(base);
    const duvet = makeMesh(new THREE.BoxGeometry(1.98, 0.20, 1.14), mats.duvetWhite, 'B1_WhiteDuvet');
    duvet.position.set(3.26, 0.44, 6.72);
    bed.add(duvet);
    const pillow = makeMesh(new THREE.BoxGeometry(0.42, 0.12, 0.64), mats.duvetWhite, 'B1_Pillow');
    pillow.position.set(4.02, 0.56, 6.72);
    bed.add(pillow);
    b1.add(bed);

    // Black rectangular bedside rug next to bed
    const b1Rug = makeMesh(new THREE.BoxGeometry(1.65, 0.008, 0.72), mats.blackRug, 'B1_BlackRug');
    b1Rug.position.set(3.05, 0.004, 5.78);
    b1Rug.castShadow = false;
    b1.add(b1Rug);

    // Framed World Map Art on East wall above pillow + glowing warm bedside bulb sconce (clears East window & mauve curtain!)
    const mapFrame = makeMesh(new THREE.BoxGeometry(0.024, 0.56, 0.78), mats.darkMetal, 'B1_WorldMap_Frame');
    mapFrame.position.set(HOUSE.xMax - 0.015, 1.38, 6.86);
    wallsExterior.east.add(mapFrame);
    const mapArt = makeMesh(new THREE.BoxGeometry(0.006, 0.48, 0.70), mats.worldMap, 'B1_WorldMap_Art');
    mapArt.position.set(HOUSE.xMax - 0.028, 1.38, 6.86);
    wallsExterior.east.add(mapArt);

    const sconceBulb = makeMesh(new THREE.SphereGeometry(0.048, 12, 10), mats.lampGlow, 'B1_WallBulb');
    sconceBulb.position.set(HOUSE.xMax - 0.10, 1.24, 7.22);
    wallsExterior.east.add(sconceBulb);

    // Floating white picture shelf with framed family portraits on South wall (part1b 00:11)
    const shelfS = makeMesh(new THREE.BoxGeometry(0.95, 0.025, 0.09), mats.trimWhite, 'B1_PhotoLedge');
    shelfS.position.set(3.45, 1.36, HOUSE.zMax - 0.05);
    wallsExterior.south.add(shelfS);
    const port1 = makeMesh(new THREE.BoxGeometry(0.42, 0.30, 0.02), mats.darkMetal, 'B1_Portrait1');
    port1.position.set(3.60, 1.52, HOUSE.zMax - 0.06);
    wallsExterior.south.add(port1);
    const port2 = makeMesh(new THREE.BoxGeometry(0.22, 0.28, 0.02), mats.darkMetal, 'B1_Portrait2');
    port2.position.set(3.22, 1.51, HOUSE.zMax - 0.06);
    wallsExterior.south.add(port2);

    // Large Wall-Mounted Black Flat-Screen TV + White Media Console + Soundbar on North wall (part1b 00:17–00:21)
    const tv = makeMesh(new THREE.BoxGeometry(1.24, 0.72, 0.045), mats.tvScreen, 'B1_WallTV');
    tv.position.set(3.12, 1.05, HOUSE.stairZ1 + wT / 2 + 0.04);
    b1.add(tv);
    const tvBench = makeMesh(new THREE.BoxGeometry(1.32, 0.38, 0.38), mats.whiteMelamine, 'B1_TVConsole');
    tvBench.position.set(3.12, 0.19, HOUSE.stairZ1 + wT / 2 + 0.20);
    b1.add(tvBench);
    const soundbar = makeMesh(new THREE.BoxGeometry(0.92, 0.065, 0.09), mats.darkMetal, 'B1_Soundbar');
    soundbar.position.set(3.12, 0.415, HOUSE.stairZ1 + wT / 2 + 0.22);
    b1.add(soundbar);

    // Round White Scandinavian 3-Leg Coffee Table in front of TV (part1b 00:10, 00:24)
    const rTable = new THREE.Group();
    rTable.name = 'B1_RoundWhiteTable';
    rTable.position.set(3.10, 0, 5.48);
    const rTop = makeMesh(new THREE.CylinderGeometry(0.38, 0.38, 0.028, 28), mats.whiteMelamine, 'RTable_Top');
    rTop.position.y = 0.50;
    rTable.add(rTop);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = makeMesh(new THREE.CylinderGeometry(0.016, 0.012, 0.50, 8), mats.whiteMelamine, `RLeg_${i}`);
      leg.position.set(Math.cos(a) * 0.22, 0.25, Math.sin(a) * 0.22);
      rTable.add(leg);
    }
    b1.add(rTable);

    // Small square black side table near East window
    const winTbl = makeMesh(new THREE.BoxGeometry(0.42, 0.48, 0.42), mats.darkMetal, 'B1_WindowSideTable');
    winTbl.position.set(4.06, 0.24, 5.95);
    b1.add(winTbl);

    // Hanging Black Blazer & Shirt on North wall behind open door (part1b 00:17)
    const blazer = makeMesh(new THREE.BoxGeometry(0.42, 0.68, 0.06), mats.darkMetal, 'B1_HangingBlazer');
    blazer.position.set(2.26, 1.38, HOUSE.stairZ1 + wT / 2 + 0.05);
    tagClutter(blazer);
    b1.add(blazer);

    // Iconic 3-Bay White Shelving Wall packed with BLUE, RED, GREEN & YELLOW Ring Binders! (West wall, part1b 00:12–00:15)
    const binders = new THREE.Group();
    binders.name = 'B1_Binder_Shelves';
    const bsX = HOUSE.b1WestX + wT / 2 + 0.16;
    const bsZ0 = 5.62;
    const bsW = 1.24;
    const bsH = 1.98;

    const bsBack = makeMesh(new THREE.BoxGeometry(0.014, bsH, bsW), mats.whiteMelamine, 'BS_Back');
    bsBack.position.set(bsX - 0.15, bsH / 2, bsZ0 + bsW / 2);
    binders.add(bsBack);
    for (let v = 0; v <= 3; v++) {
      const div = makeMesh(new THREE.BoxGeometry(0.30, bsH, 0.024), mats.whiteMelamine, `BS_V_${v}`);
      div.position.set(bsX, bsH / 2, bsZ0 + (v / 3) * bsW);
      binders.add(div);
    }
    const bsYs = [0.04, 0.44, 0.84, 1.24, 1.62, 1.97];
    bsYs.forEach((sy, i) => {
      const sh = makeMesh(new THREE.BoxGeometry(0.30, 0.022, bsW), mats.whiteMelamine, `BS_H_${i}`);
      sh.position.set(bsX, sy, bsZ0 + bsW / 2);
      binders.add(sh);
    });

    // Top row: Blue & Green ring binders; Second row: Yellow, Blue & Red ring binders (part1b 00:12–00:15!)
    const rowSpecs = [
      { row: 4, colors: [0x1c58a8, 0x1c58a8, 0x1c58a8, 0x1c58a8, 0x1c58a8, 0x267546, 0x267546, 0x267546, 0x267546] },
      { row: 3, colors: [0xd9b326, 0xd9b326, 0x1c58a8, 0x1c58a8, 0xc82628, 0xc82628, 0xc82628, 0xc82628, 0xc82628] },
      { row: 2, colors: [0x262930, 0xc82628, 0xc82628, 0x262930, 0xe0d8c8, 0xd9b326, 0x262930, 0x262930, 0x1c58a8] },
    ];
    rowSpecs.forEach(({ row, colors }) => {
      const yBase = bsYs[row] + 0.015;
      colors.forEach((col, i) => {
        const zPos = bsZ0 + 0.07 + i * ((bsW - 0.14) / colors.length);
        const binder = makeMesh(
          new THREE.BoxGeometry(0.24, 0.31, 0.072),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 }),
          `Binder_${row}_${i}`
        );
        binder.position.set(bsX + 0.01, yBase + 0.155, zPos);
        binders.add(binder);
        // White spine label band!
        const lbl = makeMesh(new THREE.BoxGeometry(0.01, 0.065, 0.066), mats.trimWhite, `BinderLbl_${row}_${i}`);
        lbl.position.set(bsX + 0.132, yBase + 0.18, zPos);
        binders.add(lbl);
      });
    });

    // Stacked board game boxes on top of binder shelves
    const gameBox = makeMesh(
      new THREE.BoxGeometry(0.28, 0.14, 0.48),
      new THREE.MeshStandardMaterial({ color: 0x5682a8, roughness: 0.6 }),
      'B1_TopGameBox'
    );
    gameBox.position.set(bsX, bsH + 0.07, bsZ0 + 0.92);
    tagClutter(gameBox);
    binders.add(gameBox);
    b1.add(binders);

    furnGroup.add(b1);
  }

  // ==================== 7. ROOM 3: TILED POWDER ROOM / HALF-BATH (SOUTH HALLWAY) ====================
  {
    const bath = new THREE.Group();
    bath.name = 'Room_PowderRoom_HalfBath';
    // Bounds: X in [0.45, 1.45], Z in [5.75, 7.35]

    // Round cream bathmat on dark slate floor (part2 00:15–00:19)
    const matRound = makeMesh(new THREE.CylinderGeometry(0.28, 0.28, 0.012, 24), mats.creamBathmat, 'Bath_RoundMat');
    matRound.position.set(0.95, 0.008, 6.86);
    matRound.castShadow = false;
    bath.add(matRound);

    // White porcelain toilet on East wall facing West (part2 00:15)
    const toilet = new THREE.Group();
    toilet.name = 'Bath_Toilet';
    toilet.position.set(1.16, 0, 6.24);
    const tank = makeMesh(new THREE.BoxGeometry(0.18, 0.42, 0.36), mats.porcelain, 'Toilet_Tank');
    tank.position.set(0.14, 0.56, 0);
    toilet.add(tank);
    const bowl = makeMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.39, 18), mats.porcelain, 'Toilet_Bowl');
    bowl.scale.set(1.15, 1, 0.92);
    bowl.position.set(-0.08, 0.195, 0);
    toilet.add(bowl);
    const lid = makeMesh(new THREE.CylinderGeometry(0.19, 0.19, 0.025, 18), mats.porcelain, 'Toilet_Lid');
    lid.scale.set(1.15, 1, 0.92);
    lid.position.set(-0.08, 0.405, 0);
    toilet.add(lid);
    bath.add(toilet);

    // Wall-hung white porcelain sink + chrome faucet + trap on East wall (part2 00:15–00:16)
    const sink = new THREE.Group();
    sink.name = 'Bath_Sink';
    sink.position.set(1.22, 0.84, 6.76);
    const basin = makeMesh(new THREE.BoxGeometry(0.36, 0.14, 0.48), mats.porcelain, 'Sink_Basin');
    sink.add(basin);
    const faucet = makeMesh(new THREE.CylinderGeometry(0.014, 0.018, 0.11, 10), mats.chrome, 'Sink_Faucet');
    faucet.position.set(0.11, 0.11, 0);
    sink.add(faucet);
    const trap = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 10), mats.chrome, 'Sink_Pipe');
    trap.position.set(0.04, -0.18, 0);
    sink.add(trap);
    bath.add(sink);

    // Iconic Gold-Framed Oval Wall Mirror + Warm Brass Globe Sconce above sink! (part2 00:12, 00:15)
    const mirrorGroup = new THREE.Group();
    mirrorGroup.name = 'Bath_GoldOvalMirror';
    mirrorGroup.position.set(HOUSE.b1WestX - wT / 2 - 0.02, 1.44, 6.76);
    const goldRim = makeMesh(new THREE.TorusGeometry(0.24, 0.016, 12, 28), mats.brass, 'Mirror_GoldRim');
    goldRim.scale.set(0.76, 1.18, 1);
    goldRim.rotation.y = Math.PI / 2;
    mirrorGroup.add(goldRim);
    const mGlass = makeMesh(new THREE.CircleGeometry(0.235, 24), mats.mirror, 'Mirror_Glass');
    mGlass.scale.set(0.76, 1.18, 1);
    mGlass.rotation.y = -Math.PI / 2;
    mirrorGroup.add(mGlass);
    bath.add(mirrorGroup);

    const bathBulb = makeMesh(new THREE.SphereGeometry(0.052, 14, 10), mats.lampGlow, 'Bath_WallGlobe');
    bathBulb.position.set(HOUSE.b1WestX - wT / 2 - 0.09, 1.76, 6.40);
    bath.add(bathBulb);

    // Chrome Towel Hooks + Hanging Beige Towel on East wall near South closet (part2 00:16–00:17)
    const towelBar = makeMesh(new THREE.BoxGeometry(0.02, 0.035, 0.22), mats.chrome, 'Bath_TowelHooks');
    towelBar.position.set(HOUSE.b1WestX - wT / 2 - 0.02, 1.16, 7.12);
    bath.add(towelBar);
    const towel = makeMesh(new THREE.ConeGeometry(0.085, 0.34, 10), mats.towelBeige, 'Bath_BeigeTowel');
    towel.position.set(HOUSE.b1WestX - wT / 2 - 0.06, 0.96, 7.12);
    bath.add(towel);

    // Flush White Utility Closet Door covering South wall of Powder Room (attached to South exterior wall!)
    const closet = makeMesh(new THREE.BoxGeometry(0.68, 2.02, 0.035), mats.doorWhite, 'Bath_UtilityClosetDoor');
    closet.position.set(0.95, 1.02, HOUSE.zMax - 0.025);
    wallsExterior.south.add(closet);
    const knob = makeMesh(new THREE.SphereGeometry(0.018, 10, 8), mats.trimWhite, 'Bath_ClosetKnob');
    knob.position.set(1.22, 1.06, HOUSE.zMax - 0.055);
    wallsExterior.south.add(knob);

    furnGroup.add(bath);
  }

  // ==================== 8. ROOM 4: MASTER BEDROOM — 4.20 x 3.70 m (SW CORNER) ====================
  {
    const master = new THREE.Group();
    master.name = 'Room_MasterBedroom';
    // Bounds: X in [-3.75, +0.45] (4.20m wide!), Z in [3.65, 7.35] (3.70m deep!)

    // Red/Navy Traditional Oriental Rug near foot of bed (part2 00:23, 00:37)
    const mRug = makeMesh(new THREE.BoxGeometry(1.35, 0.008, 0.86), mats.masterRug, 'Master_RedRug');
    mRug.position.set(-1.68, 0.004, 4.74);
    mRug.castShadow = false;
    master.add(mRug);

    // Solid Honey-Pine Double Bed (1.80 x 2.04 m) centered cleanly against South wall!
    const mBed = new THREE.Group();
    mBed.name = 'Master_Pine_DoubleBed';
    const mbX = -1.68;
    const mbZ = 6.26;
    const mFrame = makeMesh(new THREE.BoxGeometry(1.80, 0.34, 2.04), mats.oakWarm, 'MasterBed_Frame');
    mFrame.position.set(mbX, 0.24, mbZ);
    mBed.add(mFrame);
    const mHead = makeMesh(new THREE.BoxGeometry(1.84, 0.86, 0.06), mats.oakWarm, 'MasterBed_Headboard');
    mHead.position.set(mbX, 0.48, 7.28);
    mBed.add(mHead);
    const mFoot = makeMesh(new THREE.BoxGeometry(1.84, 0.62, 0.06), mats.oakWarm, 'MasterBed_Footboard');
    mFoot.position.set(mbX, 0.36, 5.24);
    mBed.add(mFoot);
    [-0.44, 0.44].forEach((dx, i) => {
      const duv = makeMesh(new THREE.BoxGeometry(0.84, 0.16, 1.88), mats.masterSpread, `Master_Duvet_${i}`);
      duv.position.set(mbX + dx, 0.48, mbZ + 0.02);
      mBed.add(duv);
    });
    const throwB = makeMesh(new THREE.BoxGeometry(1.76, 0.08, 0.56), mats.brownThrow, 'Master_BrownThrow');
    throwB.position.set(mbX, 0.55, 5.56);
    mBed.add(throwB);
    master.add(mBed);

    // Two Matching Pine Nightstands + Warm Lamps flanking the 1.80m double bed with generous clearance!
    [-2.88, -0.48].forEach((nx, i) => {
      const ns = makeMesh(new THREE.BoxGeometry(0.46, 0.48, 0.40), mats.oakWarm, `Master_Nightstand_${i}`);
      ns.position.set(nx, 0.24, 7.08);
      master.add(ns);
      const lampStem = makeMesh(new THREE.CylinderGeometry(0.01, 0.014, 0.32, 8), mats.oakWarm, `NS_LampStem_${i}`);
      lampStem.position.set(nx, 0.64, 7.08);
      master.add(lampStem);
      const lampShade = makeMesh(new THREE.ConeGeometry(0.11, 0.12, 16), mats.lampGlow, `NS_LampShade_${i}`);
      lampShade.position.set(nx, 0.80, 7.04);
      master.add(lampShade);
    });

    // Large Framed Abstract/Sailboat Artwork + Small Frame above headboard on South wall (part2 00:28)
    const mArt1 = makeMesh(new THREE.BoxGeometry(0.88, 0.68, 0.025), mats.oakWarm, 'Master_BedArt_Big');
    mArt1.position.set(-1.58, 1.54, HOUSE.zMax - 0.018);
    wallsExterior.south.add(mArt1);
    const mArt1Inner = makeMesh(new THREE.BoxGeometry(0.78, 0.58, 0.008), mats.trimWhite, 'Master_BedArt_Canvas');
    mArt1Inner.position.set(-1.58, 1.54, HOUSE.zMax - 0.032);
    wallsExterior.south.add(mArt1Inner);
    const mArt2 = makeMesh(new THREE.BoxGeometry(0.32, 0.38, 0.02), mats.oakWarm, 'Master_BedArt_Small');
    mArt2.position.set(-2.32, 1.58, HOUSE.zMax - 0.018);
    wallsExterior.south.add(mArt2);

    // Two Tall Pine Bookcases flanking the room (West wall SW corner & East wall SE corner, part2 00:27, 00:29)
    [
      { x: HOUSE.xMin + 0.18, z: 6.62, rotY: 0, name: 'Master_PineBookcase_West' },
      { x: HOUSE.spineX - wT / 2 - 0.18, z: 6.62, rotY: Math.PI, name: 'Master_PineBookcase_East' },
    ].forEach(({ x, z, rotY, name }) => {
      const bc = new THREE.Group();
      bc.name = name;
      bc.position.set(x, 0, z);
      bc.rotation.y = rotY;
      const body = makeMesh(new THREE.BoxGeometry(0.32, 1.92, 0.84), mats.oakWarm, 'Body');
      body.position.y = 0.96;
      bc.add(body);
      for (let s = 0; s < 5; s++) {
        const books = makeMesh(
          new THREE.BoxGeometry(0.22, 0.24, 0.74),
          new THREE.MeshStandardMaterial({ color: [0x2f4362, 0x7b3332, 0xc9bc9e, 0x3b5947, 0x454952][s], roughness: 0.7 }),
          `ShelfBooks_${s}`
        );
        books.position.set(0.06, 0.24 + s * 0.36, 0);
        bc.add(books);
      }
      master.add(bc);
    });

    // Pine 3-Drawer Chest with Round Frameless Wall Mirror above it (East wall right inside door! part2 00:24, 00:34)
    const chest = makeMesh(new THREE.BoxGeometry(0.42, 0.74, 0.86), mats.oakWarm, 'Master_PineChest');
    chest.position.set(HOUSE.spineX - wT / 2 - 0.22, 0.37, 5.76);
    master.add(chest);
    const roundMirror = makeMesh(new THREE.CylinderGeometry(0.32, 0.32, 0.015, 28), mats.mirror, 'Master_RoundMirror');
    roundMirror.rotation.z = Math.PI / 2;
    roundMirror.position.set(HOUSE.spineX - wT / 2 - 0.015, 1.38, 5.76);
    master.add(roundMirror);

    // Full Wall of Tall White Built-in Wardrobes along North wall (Z = 3.71..4.28, part2 00:30–00:32)
    const wardrobes = makeMesh(new THREE.BoxGeometry(2.95, 2.28, 0.56), mats.whiteMelamine, 'Master_WhiteWardrobes');
    wardrobes.position.set(-1.35, 1.14, HOUSE.divZ + wT / 2 + 0.29);
    master.add(wardrobes);

    // Iconic Orange Toy VW Beetle + Green Plant on West Windowsill! (part2 00:37, 00:40)
    const beetle = new THREE.Group();
    beetle.name = 'Window_Orange_VW_Beetle';
    beetle.position.set(HOUSE.xMin + 0.09, 0.87, 5.05);
    const bBody = makeMesh(new THREE.BoxGeometry(0.11, 0.055, 0.22), mats.vwOrange, 'VW_Body');
    beetle.add(bBody);
    const bRoof = makeMesh(new THREE.SphereGeometry(0.068, 12, 10), mats.vwOrange, 'VW_Roof');
    bRoof.scale.set(0.85, 0.75, 1.25);
    bRoof.position.y = 0.032;
    beetle.add(bRoof);
    tagClutter(beetle);
    wallsExterior.west.add(beetle);

    const mPlantPot = makeMesh(new THREE.CylinderGeometry(0.06, 0.05, 0.13, 12), mats.whiteMelamine, 'Master_WinPlantPot');
    mPlantPot.position.set(HOUSE.xMin + 0.09, 0.90, 5.45);
    wallsExterior.west.add(mPlantPot);
    const mPlant = makeMesh(new THREE.ConeGeometry(0.08, 0.18, 8), mats.plantGreen, 'Master_WinPlant');
    mPlant.position.set(HOUSE.xMin + 0.09, 1.05, 5.45);
    wallsExterior.west.add(mPlant);

    // Iconic White Refractor Telescope on Wooden Tripod in North-West Corner! (part2 00:41)
    const scope = new THREE.Group();
    scope.name = 'Master_Tripod_Telescope';
    scope.position.set(HOUSE.xMin + 0.36, 0, 4.18);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const tLeg = makeMesh(new THREE.CylinderGeometry(0.016, 0.012, 0.82, 8), mats.oakWarm, `Tripod_Leg_${i}`);
      tLeg.position.set(Math.cos(a) * 0.15, 0.39, Math.sin(a) * 0.15);
      tLeg.rotation.z = Math.cos(a) * 0.32;
      tLeg.rotation.x = -Math.sin(a) * 0.32;
      scope.add(tLeg);
    }
    const tube = makeMesh(new THREE.CylinderGeometry(0.048, 0.045, 0.82, 16), mats.whiteMelamine, 'Telescope_Tube');
    tube.position.set(0, 1.05, 0);
    tube.rotation.z = -0.15;
    scope.add(tube);
    const lensHood = makeMesh(new THREE.CylinderGeometry(0.056, 0.054, 0.12, 16), mats.darkMetal, 'Telescope_Hood');
    lensHood.position.set(0.06, 1.46, 0);
    lensHood.rotation.z = -0.15;
    scope.add(lensHood);
    master.add(scope);

    furnGroup.add(master);
  }

  // ==================== 9. ROOM 5: TEEN / DESK BEDROOM — 4.20 x 3.55 m (part3 00:00–00:18) ====================
  {
    const teen = new THREE.Group();
    teen.name = 'Room_Teen_DeskBedroom';
    // Bounds: X in [-3.75, +0.45] (4.20m wide!), Z in [+0.10, +3.65] (3.55m deep!)

    // Round Plush Grey Rug in spacious center of room (part3 00:04, 00:15)
    const tRug = makeMesh(new THREE.CylinderGeometry(0.84, 0.84, 0.008, 32), mats.greyRug, 'Teen_RoundGreyRug');
    tRug.position.set(-1.32, 0.004, 1.48);
    tRug.castShadow = false;
    teen.add(tRug);

    // Grey Upholstered Bed + Tall White Headboard against South wall, extending North (part3 00:03, 00:12)
    const tBed = new THREE.Group();
    tBed.name = 'Teen_GreyWhite_Bed';
    const tbX = -2.68;
    const tbZ = 2.52;
    const tBase = makeMesh(new THREE.BoxGeometry(1.48, 0.36, 2.02), mats.greyUpholstery, 'TeenBed_Base');
    tBase.position.set(tbX, 0.22, tbZ);
    tBed.add(tBase);
    const tDuvet = makeMesh(new THREE.BoxGeometry(1.44, 0.20, 1.96), mats.duvetWhite, 'TeenBed_Duvet');
    tDuvet.position.set(tbX, 0.48, tbZ);
    tBed.add(tDuvet);
    const tPillow = makeMesh(new THREE.BoxGeometry(0.95, 0.14, 0.44), mats.duvetWhite, 'TeenBed_Pillow');
    tPillow.position.set(tbX, 0.60, 3.24);
    tBed.add(tPillow);
    const tHead = makeMesh(new THREE.BoxGeometry(1.54, 1.24, 0.11), mats.duvetWhite, 'TeenBed_TallWhiteHeadboard');
    tHead.position.set(tbX, 0.68, HOUSE.divZ - wT / 2 - 0.06);
    tBed.add(tHead);
    // Floating white picture ledges above headboard with frames (part3 00:03, 00:12)
    const tLedge = makeMesh(new THREE.BoxGeometry(1.24, 0.028, 0.09), mats.trimWhite, 'Teen_PhotoLedge');
    tLedge.position.set(tbX, 1.44, HOUSE.divZ - wT / 2 - 0.05);
    tBed.add(tLedge);
    const tFrame = makeMesh(new THREE.BoxGeometry(0.46, 0.32, 0.022), mats.darkMetal, 'Teen_FamilyFrame');
    tFrame.position.set(tbX - 0.24, 1.61, HOUSE.divZ - wT / 2 - 0.06);
    tBed.add(tFrame);
    teen.add(tBed);

    // White PC Desk + Monitor + Keyboard + Makeup Mirror + Grey Fabric Chair + Wire Memo Board (NW corner, part3 00:07–00:11)
    const tDesk = new THREE.Group();
    tDesk.name = 'Teen_PC_Desk_Area';
    const dTop = makeMesh(new THREE.BoxGeometry(1.06, 0.03, 0.58), mats.whiteMelamine, 'TeenDesk_Top');
    dTop.position.set(-3.16, 0.74, HOUSE.zMin + 0.32);
    tDesk.add(dTop);
    [[-3.66, HOUSE.zMin + 0.32], [-2.66, HOUSE.zMin + 0.32]].forEach(([dx, dz], i) => {
      const side = makeMesh(new THREE.BoxGeometry(0.03, 0.73, 0.54), mats.whiteMelamine, `TDesk_Side_${i}`);
      side.position.set(dx, 0.365, dz);
      tDesk.add(side);
    });
    const tMon = makeMesh(new THREE.BoxGeometry(0.54, 0.33, 0.032), mats.darkMetal, 'Teen_Monitor');
    tMon.position.set(-3.26, 1.01, HOUSE.zMin + 0.16);
    tDesk.add(tMon);
    const tKb = makeMesh(new THREE.BoxGeometry(0.40, 0.018, 0.14), mats.darkMetal, 'Teen_Keyboard');
    tKb.position.set(-3.24, 0.765, HOUSE.zMin + 0.38);
    tDesk.add(tKb);
    const tMirror = makeMesh(new THREE.CylinderGeometry(0.072, 0.072, 0.014, 16), mats.mirror, 'Teen_MakeupMirror');
    tMirror.rotation.x = Math.PI / 2;
    tMirror.position.set(-2.78, 0.90, HOUSE.zMin + 0.32);
    tDesk.add(tMirror);

    // Metal wire memo pinboard with pinned sheets & yellow sticky notes above desk! (part3 00:08–00:11)
    const pinBoard = makeMesh(new THREE.BoxGeometry(0.56, 0.72, 0.015), mats.trimWhite, 'Teen_WirePinboard');
    pinBoard.position.set(-2.96, 1.56, HOUSE.zMin + 0.02);
    tagClutter(pinBoard);
    wallsExterior.north.add(pinBoard);

    // Grey fabric chair at desk
    const tChair = new THREE.Group();
    tChair.position.set(-3.12, 0, HOUSE.zMin + 0.80);
    tChair.rotation.y = Math.PI + 0.15;
    const tcSeat = makeMesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), mats.greyUpholstery, 'TChair_Seat');
    tcSeat.position.y = 0.46;
    tChair.add(tcSeat);
    const tcBack = makeMesh(new THREE.BoxGeometry(0.44, 0.48, 0.06), mats.greyUpholstery, 'TChair_Back');
    tcBack.position.set(0, 0.72, -0.20);
    tChair.add(tcBack);
    [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([lx, lz], i) => {
      const l = makeMesh(new THREE.CylinderGeometry(0.014, 0.012, 0.45, 8), mats.darkWoodTrim, `TCLeg_${i}`);
      l.position.set(lx, 0.225, lz);
      tChair.add(l);
    });
    tDesk.add(tChair);
    teen.add(tDesk);

    // Glowing White Frosted Orb Lamp on Teen Bedroom Windowsill (part3 00:09)
    const orbLamp = makeMesh(new THREE.SphereGeometry(0.11, 16, 12), mats.lampGlow, 'Teen_WindowOrbLamp');
    orbLamp.position.set(HOUSE.xMin + 0.10, 0.96, 1.24);
    wallsExterior.west.add(orbLamp);

    // Large Wall-Mounted Black Flat-Screen TV on North Wall + Translucent Storage Bin & Red Pouch below (part3 00:04)
    const tTV = makeMesh(new THREE.BoxGeometry(1.22, 0.68, 0.042), mats.tvScreen, 'Teen_WallTV');
    tTV.position.set(-1.52, 1.08, HOUSE.zMin + 0.04);
    wallsExterior.north.add(tTV);
    const tBin = makeMesh(new THREE.BoxGeometry(0.48, 0.28, 0.34), mats.clearBin, 'Teen_StorageBin');
    tBin.position.set(-1.52, 0.14, HOUSE.zMin + 0.26);
    tagClutter(tBin);
    teen.add(tBin);
    const redPouch = makeMesh(
      new THREE.BoxGeometry(0.18, 0.055, 0.12),
      new THREE.MeshStandardMaterial({ color: 0xcc2428, roughness: 0.7 }),
      'Teen_RedPouch'
    );
    redPouch.position.set(-1.52, 0.305, HOUSE.zMin + 0.26);
    tagClutter(redPouch);
    teen.add(redPouch);

    // Tall 2-Door White IKEA PAX Wardrobe inside Teen Bedroom NE corner (right inside door! part3 00:05, 00:13)
    const pax = makeMesh(new THREE.BoxGeometry(0.58, 2.28, 1.06), mats.whiteMelamine, 'Teen_WhitePAX_Wardrobe');
    pax.position.set(HOUSE.spineX - wT / 2 - 0.30, 1.14, 1.85);
    teen.add(pax);
    [-0.08, 0.08].forEach((dz, i) => {
      const hdl = makeMesh(new THREE.BoxGeometry(0.02, 0.14, 0.025), mats.trimWhite, `PAX_Handle_${i}`);
      hdl.position.set(HOUSE.spineX - wT / 2 - 0.60, 1.05, 1.85 + dz);
      teen.add(hdl);
    });

    // Full-Length Leaning Wall Mirror behind the open white door (part3 00:16)
    const tallMirror = makeMesh(new THREE.BoxGeometry(0.42, 1.48, 0.022), mats.mirror, 'Teen_FullLengthMirror');
    tallMirror.position.set(0.06, 0.78, HOUSE.divZ - wT / 2 - 0.025);
    teen.add(tallMirror);

    furnGroup.add(teen);
  }

  // ==================== 10. MAIN FLOOR LIGHTING ====================
  const lights = {};
  if (includeLights) {
    const lg = new THREE.Group();
    lg.name = 'MainFloor_Lights';

    const diningLight = new THREE.PointLight(0xfff1d6, 2.8, 7.5, 1.4);
    diningLight.position.set(2.85, 1.92, 1.95);
    lg.add(diningLight);
    lights.dining = diningLight;

    const hallLight = new THREE.PointLight(0xfff2dc, 2.0, 6.0, 1.5);
    hallLight.position.set(1.05, 2.20, 3.60);
    lg.add(hallLight);
    lights.hall = hallLight;

    const b1Light = new THREE.PointLight(0xffebc8, 2.4, 6.0, 1.5);
    b1Light.position.set(2.90, 2.10, 6.05);
    lg.add(b1Light);
    lights.bedroom1 = b1Light;

    const bathLight = new THREE.PointLight(0xfff5e4, 1.6, 3.6, 1.6);
    bathLight.position.set(0.95, 2.18, 6.55);
    lg.add(bathLight);
    lights.bath = bathLight;

    const masterLight = new THREE.PointLight(0xfff0d4, 2.6, 6.8, 1.4);
    masterLight.position.set(-1.15, 2.15, 5.55);
    lg.add(masterLight);
    lights.master = masterLight;

    const teenLight = new THREE.PointLight(0xf6f6ff, 2.6, 6.8, 1.4);
    teenLight.position.set(-1.15, 2.15, 1.80);
    lg.add(teenLight);
    lights.teen = teenLight;

    root.add(lg);
  }

  return {
    root,
    archGroup,
    ceilingGroup,
    stairGroup,
    furnGroup,
    refs: {
      wallsExterior,
      ceilingGroup,
      clutterItems,
    },
    lights,
  };
}
