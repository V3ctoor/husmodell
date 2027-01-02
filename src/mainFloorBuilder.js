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
  createCeilingPanelTexture,
} from './textures.js';
import { ROOM } from './roomBuilder.js';
import { remapRoomGroup } from './roomRemapper.js';

// Main Floor Architectural Constants (meters, locked to user tape-measure ground truths + PyCOLMAP SfM + Lantmäteriet LiDAR!)
// Outer walls: 25 cm thick; Main House exterior: 9.36 m W (-4.83..+4.53) x 15.62 m L (-8.06..+7.56), ceiling 2.40 m!
export const HOUSE = {
  xMin: -4.58,   // West interior wall face (outer -4.83 -> 4.48 m West Wing width!)
  xMax: 4.28,    // East interior wall face (outer +4.53 -> 8.86 m interior / 9.36 m exterior width!)
  zMin: 0.67,    // South-Wing / North-Wing interior seam (12 cm interior divider wall at Z = +0.61)
  zMax: 7.31,    // South interior wall face (outer +7.56 -> 15.12 m interior / 15.62 m exterior length!)
  spineX: -0.04, // Central N-S spine (West face -0.10 -> 4.48 m West Wing; East face +0.02 -> 4.26 m East Wing!)
  b1WestX: 1.285,// Wall separating exact 120.5 cm South Hallway & 118 cm tiled WC from 2.935 m Bedroom 1!
  divZ: 3.91,    // Wall separating Teen Bedroom (3.18 m) from Master Bedroom (3.34 m)
  stairZ0: 3.04, // North edge of staircase (matches Attic SE notch at Z_world = +3.04!)
  stairZ1: 4.14, // South edge of staircase (matches Attic South gable & Bedroom 1 North wall!)
  bathZ0: 5.57,  // Powder Room North door wall (1.68 m deep x 1.18 m clear tiled width!)
  ceilH: 2.40,   // User-measured exact ceiling height (32-34 cm above standard 206-208 cm door frame!)
  loftY: 2.64,   // Attic Loft floor elevation (0.24 m standard timber joist slab)
  wallT: 0.12,   // Interior partition wall thickness (12 cm)
  extT: 0.25,    // User-measured exact exterior wall thickness (25 cm!)
};

const OLD_HOUSE = {
  xMin: -3.75, xMax: 4.35, zMin: 0.10, zMax: 7.35,
  spineX: 0.45, b1WestX: 1.45, divZ: 3.65,
  stairZ0: 3.55, stairZ1: 4.65, bathZ0: 5.75,
  ceilH: 2.42, loftY: 2.68, wallT: 0.12, extT: 0.16,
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
  g.userData.doorPivot = pivot;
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

  // Unified mid-wall dark window sash, centered 2x2 mullions & single transparent glass pane (zero interior/exterior mismatch!)
  const fT = 0.052;
  const fD = 0.14;
  const midWallZ = -0.08; // exact center of 16 cm exterior wall (0 = inner face, -0.16 = outer face)
  const topF = makeMesh(new THREE.BoxGeometry(width + 0.02, fT, fD), mats.darkWoodTrim, 'Win_Top');
  topF.position.set(0, sillY + height - fT / 2 + 0.01, midWallZ);
  g.add(topF);

  const botSill = makeMesh(new THREE.BoxGeometry(width + 0.10, 0.035, 0.24), mats.oakWarm, 'Win_Sill');
  botSill.position.set(0, sillY, 0.02);
  g.add(botSill);

  [-width / 2 + fT / 2 - 0.01, width / 2 - fT / 2 + 0.01].forEach((wx, i) => {
    const side = makeMesh(new THREE.BoxGeometry(fT, height, fD), mats.darkWoodTrim, `Win_Side_${i}`);
    side.position.set(wx, sillY + height / 2, midWallZ);
    g.add(side);
  });

  const mullionV = makeMesh(new THREE.BoxGeometry(0.032, height - 0.04, 0.055), mats.darkWoodTrim, 'Win_MullionV');
  mullionV.position.set(0, sillY + height / 2, midWallZ);
  g.add(mullionV);

  // Centered 2x2 horizontal muntin at exact 0.50 mid-height (matches exterior photos ext_07, cal_west_full & st_a_04!)
  const mullionH = makeMesh(new THREE.BoxGeometry(width - 0.04, 0.030, 0.055), mats.darkWoodTrim, 'Win_MullionH');
  mullionH.position.set(0, sillY + height * 0.50, midWallZ);
  g.add(mullionH);

  // Single unified transparent daylight glass plane centered in wall recess
  const glass = makeMesh(new THREE.PlaneGeometry(width - 0.05, height - 0.05), viewMat, 'Win_Glass');
  glass.position.set(0, sillY + height / 2, midWallZ);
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
    viewEast: new THREE.MeshStandardMaterial({ name: 'WindowView_East', color: 0xd6e8f4, roughness: 0.06, metalness: 0.14, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
    viewWest: new THREE.MeshStandardMaterial({ name: 'WindowView_West', color: 0xd6e8f4, roughness: 0.06, metalness: 0.14, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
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
  const doors = [];
  function tagClutter(o) {
    o.userData.isClutter = true;
    clutterItems.push(o);
    return o;
  }

  const H = HOUSE.ceilH;
  const wT = HOUSE.wallT;
  const extT = HOUSE.extT;

  // ==================== 1. FLOORS (PER-ROOM MATERIALS!) ====================
  {
    const floors = new THREE.Group();
    floors.name = 'MainFloor_Slabs';
    const fT = 0.38;

    // Base structural slab beneath entire South Wing extending cleanly into -0.35 m lawn foundation grade
    const subSlab = makeMesh(
      new THREE.BoxGeometry(HOUSE.xMax - HOUSE.xMin + extT * 2, fT, HOUSE.zMax - (HOUSE.zMin - wT) + extT),
      mats.darkWoodTrim,
      'Structural_SubFloor'
    );
    subSlab.position.set((HOUSE.xMin + HOUSE.xMax) / 2, -fT / 2 - 0.005, ((HOUSE.zMin - wT) + (HOUSE.zMax + extT)) / 2);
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
  const wallsExterior = { north: null, south: null, west: null, east: null };

  // 2a. West Exterior Wall (X = -4.58) with Teen Bedroom Window & Master Bedroom Window
  {
    const g = new THREE.Group();
    g.name = 'MainWall_West_Exterior';
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin - extT / 2,
      start: HOUSE.zMin - wT,
      end: HOUSE.zMax + extT,
      height: H,
      thickness: extT,
      openings: [
        { s0: 1.52, s1: 2.87, y0: 0.82, y1: 2.06 }, // Teen Bedroom Window (proportional u=0.480)
        { s0: 4.78, s1: 6.13, y0: 0.82, y1: 2.06 }, // Master Bedroom Window (proportional u=0.445)
      ],
      material: mats.wallWhite,
      namePrefix: 'ExtWall_West',
    }));
    // Teen Bedroom window (dark-walnut sill, chrome rod, sheer dark-grey valance + radiator! teen_2, teen_5, teen_6!)
    const teenWin = createWindowAssembly({
      x: HOUSE.xMin, z: 2.195, rotY: Math.PI / 2, width: 1.35, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainGreySheer, viewMat: mats.viewWest,
      hasValance: true, hasRadiator: true, mats, name: 'Window_TeenBedroom',
    });
    const tSill = teenWin.getObjectByName('Win_Sill');
    if (tSill) tSill.material = mats.darkWoodTrim;
    const tRod = teenWin.getObjectByName('Curtain_Rod');
    if (tRod) tRod.material = mats.chrome;
    g.add(teenWin);
    const tCrW = makeMesh(new THREE.BoxGeometry(0.024, 0.035, (HOUSE.divZ - wT / 2) - HOUSE.zMin), mats.trimWhite, 'Teen_Crown_W');
    tCrW.position.set(HOUSE.xMin + 0.015, H - 0.018, (HOUSE.zMin + HOUSE.divZ - wT / 2) / 2);
    g.add(tCrW);
    // Master Bedroom window (dark-walnut sill, chrome rod, sheer white curtains + radiator! mb_7, mb_8, mb_14!)
    const mbWin = createWindowAssembly({
      x: HOUSE.xMin, z: 5.455, rotY: Math.PI / 2, width: 1.35, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainWhiteSheer, viewMat: mats.viewWest,
      hasRadiator: true, mats, name: 'Window_MasterBedroom',
    });
    const mbSill = mbWin.getObjectByName('Win_Sill');
    if (mbSill) mbSill.material = mats.darkWoodTrim;
    const mbRod = mbWin.getObjectByName('Curtain_Rod');
    if (mbRod) mbRod.material = mats.chrome;
    g.add(mbWin);
    // Master Bedroom 2-tone warm butter-cream lower wall band along West wall (below window, behind telescope & SW bookcase! mb_3 & mb_8!)
    const creamW = buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin + 0.008,
      start: HOUSE.divZ + wT / 2,
      end: HOUSE.zMax - 0.01,
      height: 1.04,
      thickness: 0.01,
      openings: [{ s0: 4.78, s1: 6.13, y0: 0.82, y1: 1.04 }],
      material: mats.wallCream,
      namePrefix: 'Master_CreamBand_W',
    });
    g.add(creamW);
    const mbCrW = makeMesh(new THREE.BoxGeometry(0.024, 0.035, HOUSE.zMax - (HOUSE.divZ + wT / 2)), mats.trimWhite, 'Master_Crown_W');
    mbCrW.position.set(HOUSE.xMin + 0.015, H - 0.018, (HOUSE.divZ + wT / 2 + HOUSE.zMax) / 2);
    g.add(mbCrW);
    wallsExterior.west = g;
    archGroup.add(g);
  }

  // 2b. East Exterior Wall (X = +4.28) with Dining Hall Window & Bedroom 1 Window
  {
    const g = new THREE.Group();
    g.name = 'MainWall_East_Exterior';
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMax + extT / 2,
      start: HOUSE.zMin - wT,
      end: HOUSE.zMax + extT,
      height: H,
      thickness: extT,
      openings: [
        { s0: 1.82, s1: 3.06, y0: 0.82, y1: 2.06 }, // Dining Hall Window (leaves 1.15 m East bay N of window for AC, B&W frames & console!)
        { s0: 4.82, s1: 5.92, y0: 0.82, y1: 2.06 }, // Bedroom 1 Window (proportional u=0.376, clears World Map!)
      ],
      material: mats.wallWhite,
      namePrefix: 'ExtWall_East',
    }));
    // Dining Hall window (white sill, chrome rod, dark top roller blind, sage curtains, golden Advent star & potted plant! hall_3, st_a_04!)
    const diningWin = createWindowAssembly({
      x: HOUSE.xMax, z: 2.44, rotY: -Math.PI / 2, width: 1.24, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainSage, viewMat: mats.viewEast,
      hasAdventStar: true, starColor: 0xffd275, hasRadiator: true, mats, name: 'Window_DiningHall',
    });
    // Override sill to crisp white & rod to chrome, plus add top dark roller blind, potted green plant & red candle accents (hall_3.jpg!)
    const dSill = diningWin.getObjectByName('Win_Sill');
    if (dSill) dSill.material = mats.trimWhite;
    const dRod = diningWin.getObjectByName('Curtain_Rod');
    if (dRod) dRod.material = mats.chrome;
    const dBlind = makeMesh(new THREE.BoxGeometry(1.20, 0.22, 0.025), mats.greyUpholstery, 'DiningWin_TopRollerBlind');
    dBlind.position.set(0, 0.82 + 1.24 - 0.12, 0.04);
    diningWin.add(dBlind);
    const dPot = makeMesh(new THREE.CylinderGeometry(0.058, 0.044, 0.10, 12), mats.porcelain, 'DiningWin_PlantPot');
    dPot.position.set(0.24, 0.82 + 0.068, 0.06);
    diningWin.add(dPot);
    const dPlant = makeMesh(new THREE.DodecahedronGeometry(0.11, 1), mats.plantGreen, 'DiningWin_PlantFoliage');
    dPlant.position.set(0.24, 0.82 + 0.19, 0.06);
    diningWin.add(dPlant);
    [-0.02, 0.06].forEach((ox, oi) => {
      const fig = makeMesh(new THREE.CylinderGeometry(0.022, 0.026, 0.09, 10), new THREE.MeshStandardMaterial({ color: oi === 0 ? 0xc2282c : 0xeae8e0, roughness: 0.5 }), `DiningWin_Accent_${oi}`);
      fig.position.set(ox, 0.82 + 0.062, 0.07);
      diningWin.add(fig);
    });
    g.add(diningWin);
    // Bedroom 1 window (white sill, chrome rod, dusty-mauve curtains, silver 5-point Advent star & sill plant! b1_1 & b1_11!)
    const b1Win = createWindowAssembly({
      x: HOUSE.xMax, z: 5.37, rotY: -Math.PI / 2, width: 1.10, height: 1.24, sillY: 0.82,
      curtainMat: mats.curtainMauve, viewMat: mats.viewEast,
      hasAdventStar: true, starColor: 0xdce4ee, hasRadiator: true, mats, name: 'Window_Bedroom1',
    });
    const b1Sill = b1Win.getObjectByName('Win_Sill');
    if (b1Sill) b1Sill.material = mats.trimWhite;
    const b1Rod = b1Win.getObjectByName('Curtain_Rod');
    if (b1Rod) b1Rod.material = mats.chrome;
    // Shorten dusty-mauve curtains to authentic sill/radiator length (clears bed headboard & matches b1_1 & b1_11!)
    ['Curtain_0', 'Curtain_1'].forEach((cn) => {
      const cp = b1Win.getObjectByName(cn);
      if (cp) {
        cp.scale.y = 0.65;
        cp.position.y = 1.45;
      }
    });
    const b1PlantPot = makeMesh(new THREE.CylinderGeometry(0.05, 0.04, 0.09, 10), mats.porcelain, 'B1Win_Pot');
    b1PlantPot.position.set(0.32, 0.82 + 0.062, 0.06);
    b1Win.add(b1PlantPot);
    const b1Plant = makeMesh(new THREE.DodecahedronGeometry(0.09, 1), mats.plantGreen, 'B1Win_Plant');
    b1Plant.position.set(0.32, 0.82 + 0.16, 0.06);
    b1Win.add(b1Plant);
    g.add(b1Win);
    wallsExterior.east = g;
    archGroup.add(g);
  }

  // 2c. North Seam Wall (Z = +0.61): interior 12 cm shared divider connecting straight into the North Wing!
  {
    const g = new THREE.Group();
    g.name = 'MainWall_North_Divider';
    g.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: HOUSE.zMin - wT / 2,
      start: HOUSE.xMin - extT,
      end: HOUSE.xMax + extT,
      height: H,
      thickness: wT,
      openings: [
        { s0: 0.02, s1: 1.13, y0: 0, y1: H }, // Exact 111 cm clear North Hallway passage into North Wing!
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

    // Master Bedroom 2-tone warm butter-cream lower half along South wall (Y = 0..1.04) + white ceiling crown (mb_1, mb_3, mb_13!)
    const creamS = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin - 0.02, 1.04, 0.012), mats.wallCream, 'Master_CreamBand_S');
    creamS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 0.52, HOUSE.zMax - 0.008);
    g.add(creamS);
    const mbCrS = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin - 0.02, 0.035, 0.024), mats.trimWhite, 'Master_Crown_S');
    mbCrS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H - 0.018, HOUSE.zMax - 0.015);
    g.add(mbCrS);

    wallsExterior.south = g;
    archGroup.add(g);
  }

  // 2e. Interior Partition Walls & Swedish 3-Panel Doors
  {
    const partGroup = new THREE.Group();
    partGroup.name = 'MainFloor_Partitions';

    // Central N-S Spine Wall (X = -0.04): Teen Bedroom door + Master Bedroom door
    partGroup.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.spineX,
      start: HOUSE.zMin,
      end: HOUSE.zMax,
      height: H,
      thickness: wT,
      openings: [
        { s0: 2.95, s1: 3.77, y0: 0, y1: 2.04 }, // Teen Bedroom doorway
        { s0: 4.44, s1: 5.26, y0: 0, y1: 2.04 }, // Master Bedroom doorway
      ],
      material: mats.wallWhite,
      namePrefix: 'Partition_CentralSpine',
    }));

    // West Wing Divider (Z = +3.91, X: -4.58 .. -0.04) between Teen Bedroom & Master Bedroom
    const divW = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin, H, wT), mats.wallWhite, 'Partition_Teen_Master');
    divW.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, HOUSE.divZ);
    partGroup.add(divW);

    // Staircase South / Bedroom 1 North Wall (Z = +4.14, X: +1.285 .. +4.28)
    const b1North = makeMesh(new THREE.BoxGeometry(HOUSE.xMax - HOUSE.b1WestX, H, wT), mats.wallWhite, 'Partition_Stair_B1');
    b1North.position.set((HOUSE.b1WestX + HOUSE.xMax) / 2, H / 2, HOUSE.stairZ1);
    partGroup.add(b1North);

    // Bedroom 1 West Wall (X = +1.285, Z: +4.14 .. +7.31) with Bedroom 1 doorway (120.5 cm clear South Hallway!)
    partGroup.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.b1WestX,
      start: HOUSE.stairZ1,
      end: HOUSE.zMax,
      height: H,
      thickness: wT,
      openings: [
        { s0: 4.44, s1: 5.26, y0: 0, y1: 2.04 }, // Bedroom 1 doorway (directly opposite Master Bedroom!)
      ],
      material: mats.wallWhite,
      namePrefix: 'Partition_B1_West',
    }));

    // Powder Room North Wall (Z = +5.57, X: -0.04 .. +1.285) with Powder Room doorway
    const powMidX = (HOUSE.spineX + HOUSE.b1WestX) / 2; // 0.6225
    partGroup.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: HOUSE.bathZ0,
      start: HOUSE.spineX,
      end: HOUSE.b1WestX,
      height: H,
      thickness: wT,
      openings: [
        { s0: powMidX - 0.35, s1: powMidX + 0.35, y0: 0, y1: 2.04 }, // Powder Room doorway
      ],
      material: mats.wallWhite,
      namePrefix: 'Partition_Bath_North',
    }));

    // Glossy white tile liners inside Powder Room walls (exact 118.0 cm clear interior between tile faces!)
    const bTileW = makeMesh(new THREE.PlaneGeometry(HOUSE.zMax - HOUSE.bathZ0 - 0.08, H), mats.wallBathTile, 'Bath_Tile_West');
    bTileW.rotation.y = Math.PI / 2;
    bTileW.position.set(HOUSE.spineX + wT / 2 + 0.0125, H / 2, (HOUSE.bathZ0 + HOUSE.zMax) / 2);
    partGroup.add(bTileW);

    const bTileE = makeMesh(new THREE.PlaneGeometry(HOUSE.zMax - HOUSE.bathZ0 - 0.08, H), mats.wallBathTile, 'Bath_Tile_East');
    bTileE.rotation.y = -Math.PI / 2;
    bTileE.position.set(HOUSE.b1WestX - wT / 2 - 0.0125, H / 2, (HOUSE.bathZ0 + HOUSE.zMax) / 2);
    partGroup.add(bTileE);

    // Master Bedroom warm butter-cream lower wall band on East partition wall (Y = 0..1.04, mb_12, mb_13, mb_16!)
    const creamELen = HOUSE.zMax - 5.26;
    const creamE = makeMesh(new THREE.BoxGeometry(0.012, 1.04, creamELen), mats.wallCream, 'Master_CreamBand_E');
    creamE.position.set(HOUSE.spineX - wT / 2 - 0.006, 0.52, (5.26 + HOUSE.zMax) / 2);
    partGroup.add(creamE);

    // All 4 Swedish 3-Panel Interior Doors (interactive hinged pivots!)
    const teenDoor = createSwedishDoor({
      x: HOUSE.spineX, z: 3.36, rotY: Math.PI / 2, width: 0.82, height: 2.04, wallT: wT,
      openAngle: -1.36, hingeSide: -1, mats, name: 'Door_TeenBedroom',
    });
    partGroup.add(teenDoor);
    doors.push({
      id: 'Door_TeenBedroom', label: 'Dörr till Sovrum 2',
      pivot: teenDoor.userData.doorPivot, type: 'hinge',
      closedVal: 0, openVal: 1.36, isOpen: true, center: [HOUSE.spineX, 1.0, 3.36],
    });

    const masterDoor = createSwedishDoor({
      x: HOUSE.spineX, z: 4.85, rotY: Math.PI / 2, width: 0.82, height: 2.04, wallT: wT,
      openAngle: -1.42, hingeSide: 1, mats, name: 'Door_MasterBedroom',
    });
    partGroup.add(masterDoor);
    doors.push({
      id: 'Door_MasterBedroom', label: 'Dörr till Stora sovrummet',
      pivot: masterDoor.userData.doorPivot, type: 'hinge',
      closedVal: 0, openVal: -1.42, isOpen: true, center: [HOUSE.spineX, 1.0, 4.85],
    });

    const b1Door = createSwedishDoor({
      x: HOUSE.b1WestX, z: 4.85, rotY: -Math.PI / 2, width: 0.82, height: 2.04, wallT: wT,
      openAngle: -1.22, hingeSide: -1, mats, name: 'Door_Bedroom1',
    });
    partGroup.add(b1Door);
    doors.push({
      id: 'Door_Bedroom1', label: 'Dörr till Sovrum 1',
      pivot: b1Door.userData.doorPivot, type: 'hinge',
      closedVal: 0, openVal: 1.22, isOpen: true, center: [HOUSE.b1WestX, 1.0, 4.85],
    });

    const powDoor = createSwedishDoor({
      x: powMidX, z: HOUSE.bathZ0, rotY: 0, width: 0.70, height: 2.04, wallT: wT,
      openAngle: -0.92, hingeSide: -1, mats, name: 'Door_PowderRoom',
    });
    partGroup.add(powDoor);
    doors.push({
      id: 'Door_PowderRoom', label: 'Dörr till Lilla WC',
      pivot: powDoor.userData.doorPivot, type: 'hinge',
      closedVal: 0, openVal: 0.92, isOpen: true, center: [powMidX, 1.0, HOUSE.bathZ0],
    });

    archGroup.add(partGroup);
  }

  // ==================== 3. MAIN CEILING / LOFT FLOOR SLAB WITH STAIRWELL CUTOUT ====================
  const stairXTop = 0.61;  // Attic door sits at X_world = -0.15 + 0.25 = +0.10; landing X = +0.10..+0.61!
  const stairXBot = 3.09;
  const stairCutX0 = 0.60;
  const stairCutX1 = 3.20;
  {
    const slabT = HOUSE.loftY - HOUSE.ceilH; // 0.26m joist floor slab
    const slabY = HOUSE.ceilH + slabT / 2;

    // Split ceiling slab cleanly into 4 rectangular panels surrounding the stairwell cutout:
    // Cutout: X in [0.60, 3.20], Z in [3.04, 4.14]
    function addSlab(x0, x1, z0, z1, name) {
      const m = makeMesh(new THREE.BoxGeometry(x1 - x0, slabT, z1 - z0), mats.ceilingWhite, name);
      m.position.set((x0 + x1) / 2, slabY, (z0 + z1) / 2);
      m.castShadow = false;
      ceilingGroup.add(m);
    }

    // North section (full width, Z: 0.55 .. 3.04)
    addSlab(HOUSE.xMin - extT, HOUSE.xMax + extT, HOUSE.zMin - wT, HOUSE.stairZ0, 'CeilingSlab_North');
    // South section (full width, Z: 4.14 .. 7.56)
    addSlab(HOUSE.xMin - extT, HOUSE.xMax + extT, HOUSE.stairZ1, HOUSE.zMax + extT, 'CeilingSlab_South');
    // West of stairwell cutout (X: -4.83 .. +0.60, Z: 3.04 .. 4.14 — includes Attic top landing!)
    addSlab(HOUSE.xMin - extT, stairCutX0, HOUSE.stairZ0, HOUSE.stairZ1, 'CeilingSlab_WestLanding');
    // East of stairwell cutout (X: +3.20 .. +4.53, Z: 3.04 .. 4.14)
    addSlab(stairCutX1, HOUSE.xMax + extT, HOUSE.stairZ0, HOUSE.stairZ1, 'CeilingSlab_EastStrip');

    // Warm oak landing surface right outside Attic Bedroom door (X: +0.10 .. +0.60, Y = loftY)
    const topLanding = makeMesh(
      new THREE.BoxGeometry(0.54, 0.02, HOUSE.stairZ1 - HOUSE.stairZ0),
      mats.floorOak,
      'Stair_Top_Landing'
    );
    topLanding.position.set(0.35, HOUSE.loftY - 0.008, (HOUSE.stairZ0 + HOUSE.stairZ1) / 2);
    stairGroup.add(topLanding);

    // Flush round ceiling lights on Main Floor ceiling (South Hall, North Hall, Powder Room)
    const hallCX = (HOUSE.spineX + HOUSE.b1WestX) / 2;
    [
      [hallCX, HOUSE.stairZ1 + 0.05, 0.15], // South Hallway dome light visible right through open-riser treads!
      [0.58, HOUSE.zMin + 0.45, 0.14],      // North Hallway ceiling dome light
      [hallCX, (HOUSE.bathZ0 + HOUSE.zMax) / 2, 0.06], // Powder Room recessed downlight
    ].forEach(([lx, lz, lr], idx) => {
      const dome = makeMesh(new THREE.CylinderGeometry(lr, lr * 0.85, 0.055, 20), mats.lampGlow, `Ceiling_Light_${idx}`);
      dome.position.set(lx, HOUSE.ceilH - 0.028, lz);
      dome.castShadow = false;
      ceilingGroup.add(dome);
    });

    // Teen Bedroom Hanging Cream Cylindrical Fabric Drum Shade Ceiling Lamp
    const teenLamp = new THREE.Group();
    teenLamp.name = 'Teen_DrumCeilingLamp';
    teenLamp.position.set((HOUSE.xMin + HOUSE.spineX) / 2, HOUSE.ceilH, (HOUSE.zMin + HOUSE.divZ) / 2);
    const tlCord = makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.18, 8), mats.trimWhite, 'TeenLamp_Cord');
    tlCord.position.y = -0.09;
    teenLamp.add(tlCord);
    const tlShadeMat = new THREE.MeshStandardMaterial({ color: 0xf4efe2, emissive: 0xffdf9e, emissiveIntensity: 0.65, roughness: 0.85, side: THREE.DoubleSide });
    const tlDrum = makeMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.22, 24, 1, true), tlShadeMat, 'TeenLamp_DrumShade');
    tlDrum.position.y = -0.26;
    teenLamp.add(tlDrum);
    const tlBulb = makeMesh(new THREE.SphereGeometry(0.05, 10, 8), mats.lampGlow, 'TeenLamp_Bulb');
    tlBulb.position.y = -0.26;
    teenLamp.add(tlBulb);
    ceilingGroup.add(teenLamp);

    // Master Bedroom Wide Flush Frosted-Glass Plafond Dome + NE Attic Access Ceiling Hatch
    const mbLamp = new THREE.Group();
    mbLamp.name = 'Master_CeilingPlafond';
    mbLamp.position.set((HOUSE.xMin + HOUSE.spineX) / 2, HOUSE.ceilH, (HOUSE.divZ + HOUSE.zMax) / 2);
    const mbGlass = makeMesh(new THREE.SphereGeometry(0.25, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, 'MasterLamp_Dome');
    mbGlass.scale.set(1.0, 0.42, 1.0);
    mbLamp.add(mbGlass);
    const mbCap = makeMesh(new THREE.CylinderGeometry(0.042, 0.036, 0.022, 16), mats.darkWoodTrim, 'MasterLamp_BronzeCap');
    mbCap.position.y = -0.106;
    mbLamp.add(mbCap);
    ceilingGroup.add(mbLamp);

    const atticHatch = makeMesh(new THREE.BoxGeometry(0.84, 0.02, 0.84), mats.trimWhite, 'Master_CeilingAtticHatch');
    atticHatch.position.set(HOUSE.spineX - 0.85, HOUSE.ceilH - 0.01, HOUSE.divZ + 1.05);
    ceilingGroup.add(atticHatch);
    const atticHatchIn = makeMesh(new THREE.BoxGeometry(0.74, 0.024, 0.74), mats.wallWhite, 'Master_CeilingAtticHatchPanel');
    atticHatchIn.position.set(HOUSE.spineX - 0.85, HOUSE.ceilH - 0.01, HOUSE.divZ + 1.05);
    ceilingGroup.add(atticHatchIn);

    // Bedroom 1 Wide Saucer-Shaped Frosted Glass Pendant Bowl Lamp
    const b1Lamp = new THREE.Group();
    b1Lamp.name = 'B1_SaucerCeilingLamp';
    b1Lamp.position.set((HOUSE.b1WestX + HOUSE.xMax) / 2, HOUSE.ceilH, (HOUSE.stairZ1 + HOUSE.zMax) / 2);
    const b1Canopy = makeMesh(new THREE.CylinderGeometry(0.055, 0.06, 0.03, 14), mats.chrome, 'B1Lamp_Canopy');
    b1Canopy.position.y = -0.015;
    b1Lamp.add(b1Canopy);
    const b1Stem = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 10), mats.chrome, 'B1Lamp_Stem');
    b1Stem.position.y = -0.09;
    b1Lamp.add(b1Stem);
    const b1Saucer = makeMesh(new THREE.SphereGeometry(0.24, 24, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, 'B1Lamp_SaucerGlass');
    b1Saucer.scale.set(1.0, 0.40, 1.0);
    b1Saucer.position.y = -0.13;
    b1Lamp.add(b1Saucer);
    const b1Finial = makeMesh(new THREE.SphereGeometry(0.018, 10, 8), mats.chrome, 'B1Lamp_Finial');
    b1Finial.position.y = -0.232;
    b1Lamp.add(b1Finial);
    ceilingGroup.add(b1Lamp);
  }

  // ==================== 4. OPEN-RISER STAIRCASE & STAIRWELL (MAIN FLOOR <-> ATTIC LOFT!) ====================
  {
    const xTop = stairXTop;
    const xBot = stairXBot;
    const numSteps = 13;
    const stairW = HOUSE.stairZ1 - HOUSE.stairZ0 - 0.12;
    const zMid = (HOUSE.stairZ0 + HOUSE.stairZ1) / 2;
    const rise = HOUSE.loftY / numSteps;
    const run = (xBot - xTop) / (numSteps - 1);
    const stairCarpetMat = new THREE.MeshStandardMaterial({ name: 'Stair_BeigeCarpetPad', color: 0xc2b098, roughness: 0.94 });

    for (let i = 0; i < numSteps; i++) {
      const tx = xTop + i * run;
      const ty = HOUSE.loftY - (i + 1) * rise;
      const tread = makeMesh(new THREE.BoxGeometry(0.24, 0.042, stairW), mats.trimWhite, `Stair_Tread_${i}`);
      tread.position.set(tx + 0.05, ty + 0.021, zMid);
      stairGroup.add(tread);

      const pad = makeMesh(new THREE.BoxGeometry(0.20, 0.009, stairW - 0.08), stairCarpetMat, `Stair_CarpetPad_${i}`);
      pad.position.set(tx + 0.045, ty + 0.045, zMid);
      pad.castShadow = false;
      stairGroup.add(pad);
    }

    const diagLen = Math.hypot(xBot - xTop + 0.25, HOUSE.loftY);
    const stairAngle = Math.atan2(HOUSE.loftY, xBot - xTop);
    [HOUSE.stairZ0 + 0.04, HOUSE.stairZ1 - 0.04].forEach((sz, si) => {
      const stringer = makeMesh(new THREE.BoxGeometry(diagLen, 0.22, 0.045), mats.trimWhite, `Stair_Stringer_${si}`);
      stringer.position.set((xTop + xBot) / 2 + 0.04, HOUSE.loftY / 2 - 0.04, sz);
      stringer.rotation.z = -stairAngle;
      stairGroup.add(stringer);
    });

    const railSplitX = xTop + 1.70;
    const railX1 = xBot + 0.14;
    const stepYAt = (sx) => Math.max(0, HOUSE.loftY * (1 - (sx - xTop) / (xBot - xTop)));
    const railYAt = (sx) => stepYAt(sx) + 0.90;

    for (let k = 0; k < 8; k++) {
      const sx = xTop + 0.22 + k * ((railSplitX - (xTop + 0.22)) / 7);
      const yBotS = Math.max(0.08, stepYAt(sx) - 0.04);
      const yTopS = HOUSE.ceilH + 0.04;
      const slatH = yTopS - yBotS;
      const slat = makeMesh(new THREE.BoxGeometry(0.082, slatH, 0.026), mats.trimWhite, `Stair_SpaljeSlat_${k}`);
      slat.position.set(sx, yBotS + slatH / 2, HOUSE.stairZ0 + 0.04);
      stairGroup.add(slat);
    }

    const rY0 = railYAt(railSplitX);
    const rY1 = railYAt(railX1);
    const railLen = Math.hypot(railX1 - railSplitX, rY0 - rY1);
    const handrail = makeMesh(new THREE.BoxGeometry(railLen, 0.055, 0.055), mats.trimWhite, 'Stair_Handrail_North');
    handrail.position.set((railSplitX + railX1) / 2, (rY0 + rY1) / 2, HOUSE.stairZ0 + 0.04);
    handrail.rotation.z = -Math.atan2(rY0 - rY1, railX1 - railSplitX);
    stairGroup.add(handrail);

    for (let k = 1; k <= 4; k++) {
      const sx = railSplitX + k * ((railX1 - railSplitX) / 5);
      const yBotL = Math.max(0, stepYAt(sx));
      const yTopL = railYAt(sx) - 0.015;
      const slatH = Math.max(0.32, yTopL - yBotL);
      const slat = makeMesh(new THREE.BoxGeometry(0.044, slatH, 0.026), mats.trimWhite, `Stair_LowerSlat_${k}`);
      slat.position.set(sx, yBotL + slatH / 2, HOUSE.stairZ0 + 0.04);
      stairGroup.add(slat);
    }

    const newelH = rY1 + 0.025;
    const newel = makeMesh(new THREE.BoxGeometry(0.072, newelH, 0.072), mats.trimWhite, 'Stair_NewelPost');
    newel.position.set(railX1, newelH / 2, HOUSE.stairZ0 + 0.04);
    stairGroup.add(newel);

    const rimFascia = makeMesh(new THREE.BoxGeometry(stairCutX1 - stairCutX0 + 0.02, 0.28, 0.032), mats.trimWhite, 'Stairwell_NorthCutoutFascia');
    rimFascia.position.set((stairCutX0 + stairCutX1) / 2, HOUSE.ceilH + 0.13, HOUSE.stairZ0 + 0.015);
    ceilingGroup.add(rimFascia);

    // Upper Stairwell South Wall & Sloped Soffit enclosing upper stairs seamlessly to Attic Bedroom (shifted X=-0.15!)
    const upperStairWalls = new THREE.Group();
    upperStairWalls.name = 'Upper_Stairwell_Enclosure';

    const uX0 = 0.10; // Attic door wall world X = -0.15 + 0.25
    const uX1 = stairCutX1;
    const uTopH = HOUSE.loftY + 2.04;
    const swShape = new THREE.Shape();
    swShape.moveTo(uX0, HOUSE.ceilH);
    swShape.lineTo(uX1, HOUSE.ceilH);
    swShape.lineTo(uX1, HOUSE.ceilH + 0.28);
    swShape.lineTo(uX0, uTopH);
    swShape.closePath();
    const swGeo = new THREE.ExtrudeGeometry(swShape, { depth: 0.14, bevelEnabled: false });
    const swMesh = makeMesh(swGeo, mats.wallWhite, 'Stairwell_UpperSouthWall');
    swMesh.position.z = HOUSE.stairZ1;
    upperStairWalls.add(swMesh);

    const nwShape = new THREE.Shape();
    nwShape.moveTo(1.28, HOUSE.ceilH);
    nwShape.lineTo(uX1, HOUSE.ceilH);
    nwShape.lineTo(uX1, HOUSE.ceilH + 0.28);
    nwShape.lineTo(1.28, HOUSE.loftY + 1.25);
    nwShape.closePath();
    const nwGeo = new THREE.ExtrudeGeometry(nwShape, { depth: 0.10, bevelEnabled: false });
    const nwMesh = makeMesh(nwGeo, mats.wallWhite, 'Stairwell_UpperNorthWall');
    nwMesh.position.z = HOUSE.stairZ0 - 0.10;
    upperStairWalls.add(nwMesh);

    const soffitLen = Math.hypot(uX1 - uX0, uTopH - (HOUSE.ceilH + 0.28));
    const soffitAng = Math.atan2(uTopH - (HOUSE.ceilH + 0.28), uX1 - uX0);
    const soffit = makeMesh(new THREE.BoxGeometry(soffitLen, 0.14, HOUSE.stairZ1 - HOUSE.stairZ0 + 0.24), mats.wallWhite, 'Stairwell_SlopedCeiling');
    soffit.position.set((uX0 + uX1) / 2, (uTopH + (HOUSE.ceilH + 0.28)) / 2 + 0.06, zMid);
    soffit.rotation.z = -soffitAng;
    upperStairWalls.add(soffit);

    const stairSconce = new THREE.Group();
    stairSconce.name = 'Stairwell_WoodRim_Lamp';
    stairSconce.position.set(0.59, HOUSE.loftY + 1.36, HOUSE.stairZ0 + 0.03);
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

  // Helper: capture room-local exterior-wall decor so both furniture & wall decor remap identically!
  const NEW_HOUSE = HOUSE;
  const _ceilDelta = NEW_HOUSE.ceilH - OLD_HOUSE.ceilH;
  function makeWallProxy(tag) {
    const p = {
      north: new THREE.Group(), east: new THREE.Group(),
      south: new THREE.Group(), west: new THREE.Group(),
    };
    p.north.name = `${tag}_ExtN`; wallsExterior.north.add(p.north);
    p.east.name = `${tag}_ExtE`; wallsExterior.east.add(p.east);
    p.south.name = `${tag}_ExtS`; wallsExterior.south.add(p.south);
    p.west.name = `${tag}_ExtW`; wallsExterior.west.add(p.west);
    return p;
  }

  // ==================== 5. ROOM 1: DINING & PUZZLE HALL (EAST NORTH WING! Verified vs hall_1..18.jpg!) ====================
  {
    const wallsExterior = makeWallProxy('Dining');
    const HOUSE = OLD_HOUSE;
    const H = OLD_HOUSE.ceilH;
    const dining = new THREE.Group();
    dining.name = 'Room_Dining_Puzzle_Hall';
    const maroonMat = new THREE.MeshStandardMaterial({ color: 0x5c1f2b, roughness: 0.88 });
    const mintBookMat = new THREE.MeshStandardMaterial({ color: 0x8bc2be, roughness: 0.62 });
    const redBoxMat = new THREE.MeshStandardMaterial({ color: 0xa82026, roughness: 0.52 });
    const yelGameMat = new THREE.MeshStandardMaterial({ color: 0xd9b42a, roughness: 0.52 });
    const blueGameMat = new THREE.MeshStandardMaterial({ color: 0x26598f, roughness: 0.55 });
    const terraBookMat = new THREE.MeshStandardMaterial({ color: 0xb0542c, roughness: 0.65 });

    // Dark-walnut wooden baseboards & crisp white ceiling crown molding around Dining Hall & South Hallway (hall_1, hall_3, hall_12, hall_14, hall_16!)
    const bbNorth = makeMesh(new THREE.BoxGeometry(2.80, 0.075, 0.018), mats.darkWoodTrim, 'Hall_Baseboard_N');
    bbNorth.position.set(2.94, 0.038, HOUSE.zMin + 0.012);
    wallsExterior.north.add(bbNorth);
    const crownNorth = makeMesh(new THREE.BoxGeometry(2.82, 0.035, 0.024), mats.trimWhite, 'Hall_Crown_N');
    crownNorth.position.set(2.94, H - 0.018, HOUSE.zMin + 0.015);
    wallsExterior.north.add(crownNorth);

    const bbEast = makeMesh(new THREE.BoxGeometry(0.018, 0.075, 4.52), mats.darkWoodTrim, 'Hall_Baseboard_E');
    bbEast.position.set(HOUSE.xMax - 0.012, 0.038, 2.38);
    wallsExterior.east.add(bbEast);
    const crownEast = makeMesh(new THREE.BoxGeometry(0.024, 0.035, 4.52), mats.trimWhite, 'Hall_Crown_E');
    crownEast.position.set(HOUSE.xMax - 0.015, H - 0.018, 2.38);
    wallsExterior.east.add(crownEast);

    [
      [HOUSE.spineX + wT / 2 + 0.012, 0.038, 1.38, 0.018, 0.075, 2.52], // West hall N of Teen door
      [HOUSE.spineX + wT / 2 + 0.012, 0.038, 4.10, 0.018, 0.075, 1.24], // West hall between Teen & Master doors
      [2.90, 0.038, HOUSE.stairZ1 - wT / 2 - 0.012, 2.88, 0.075, 0.018], // Under-stair South wall baseboard
    ].forEach(([bx, by, bz, dx, dy, dz], bi) => {
      const bb = makeMesh(new THREE.BoxGeometry(dx, dy, dz), mats.darkWoodTrim, `Hall_Baseboard_Int_${bi}`);
      bb.position.set(bx, by, bz);
      dining.add(bb);
    });
    const crownWest = makeMesh(new THREE.BoxGeometry(0.024, 0.035, 3.44), mats.trimWhite, 'Hall_Crown_W');
    crownWest.position.set(HOUSE.spineX + wT / 2 + 0.015, H - 0.018, 1.82);
    dining.add(crownWest);

    // Burgundy/Navy Traditional Oriental Rug under dining table
    const rug = makeMesh(new THREE.BoxGeometry(1.75, 0.008, 2.35), mats.diningRug, 'Dining_Oriental_Rug');
    rug.position.set(2.90, 0.004, 1.85);
    rug.castShadow = false;
    dining.add(rug);

    // Oval Honey-Oak Dining Table covered in Half-Assembled Jigsaw Puzzle + Tilted Box Lid! (hall_4, hall_9!)
    const table = new THREE.Group();
    table.name = 'Oval_Puzzle_DiningTable';
    table.position.set(2.92, 0, 1.88);

    const ovalTop = makeMesh(new THREE.CylinderGeometry(0.84, 0.84, 0.036, 36), mats.puzzleTop, 'Table_OvalTop');
    ovalTop.scale.set(0.68, 1.0, 1.06); // ~1.14m wide x 1.78m long oval!
    ovalTop.position.y = 0.74;
    table.add(ovalTop);

    [[-0.36, -0.58], [0.36, -0.58], [-0.36, 0.58], [0.36, 0.58]].forEach(([lx, lz], i) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.026, 0.018, 0.72, 10), mats.oakWarm, `Table_Leg_${i}`);
      leg.position.set(lx, 0.36, lz);
      table.add(leg);
    });

    // Colorful Jigsaw Puzzle Box + tilted white/blue box lid resting on table! (hall_9!)
    const puzBox = makeMesh(new THREE.BoxGeometry(0.36, 0.055, 0.27), new THREE.MeshStandardMaterial({ color: 0x3b4d78, roughness: 0.55 }), 'Puzzle_Box');
    puzBox.position.set(0.08, 0.785, 0.28);
    puzBox.rotation.y = 0.22;
    tagClutter(puzBox);
    table.add(puzBox);
    const puzLid = makeMesh(new THREE.BoxGeometry(0.34, 0.018, 0.25), mats.porcelain, 'Puzzle_BoxLid');
    puzLid.position.set(0.14, 0.822, 0.30);
    puzLid.rotation.set(0.08, 0.34, -0.14);
    tagClutter(puzLid);
    table.add(puzLid);
    dining.add(table);

    // Folded Wooden Slatted Chair / Stand tucked at NW corner of table (open slatted bars — hall_9 left!) + Black Leather Folding Stool with Red-Bordered Tray at SE edge!
    const foldStand = new THREE.Group();
    foldStand.name = 'Dining_NWFoldedWoodStand';
    foldStand.position.set(2.26, 0, 0.94);
    foldStand.rotation.y = 0.36;
    [-0.20, 0.20].forEach((fz, fi) => {
      const stile = makeMesh(new THREE.BoxGeometry(0.032, 0.62, 0.032), mats.oakWarm, `FoldStand_Post_${fi}`);
      stile.position.set(0, 0.31, fz);
      foldStand.add(stile);
    });
    [0.10, 0.58].forEach((fy, fi) => {
      const rail = makeMesh(new THREE.BoxGeometry(0.032, 0.032, 0.42), mats.oakWarm, `FoldStand_Rail_${fi}`);
      rail.position.set(0, fy, 0);
      foldStand.add(rail);
    });
    for (let sl = -2; sl <= 2; sl++) {
      const slat = makeMesh(new THREE.BoxGeometry(0.014, 0.46, 0.016), mats.oakLight, `FoldStand_Slat_${sl}`);
      slat.position.set(0, 0.34, sl * 0.068);
      foldStand.add(slat);
    }
    tagClutter(foldStand);
    dining.add(foldStand);

    const seStool = new THREE.Group();
    seStool.name = 'Dining_SE_BlackFoldingStool';
    seStool.position.set(3.26, 0, 2.86);
    seStool.rotation.y = -0.22;
    const stSeat = makeMesh(new THREE.BoxGeometry(0.42, 0.055, 0.36), mats.blackLeather, 'SEStool_Pad');
    stSeat.position.y = 0.45;
    seStool.add(stSeat);
    [-0.16, 0.16].forEach((sx, si) => {
      const x1 = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 0.52, 8), mats.darkMetal, `SEStool_LegA_${si}`);
      x1.position.set(sx, 0.22, 0);
      x1.rotation.x = 0.48;
      seStool.add(x1);
      const x2 = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 0.52, 8), mats.darkMetal, `SEStool_LegB_${si}`);
      x2.position.set(sx, 0.22, 0);
      x2.rotation.x = -0.48;
      seStool.add(x2);
    });
    const sortTray = makeMesh(new THREE.BoxGeometry(0.32, 0.045, 0.24), redBoxMat, 'SEStool_RedPuzzleTray');
    sortTray.position.set(0.02, 0.50, 0);
    sortTray.rotation.y = 0.25;
    tagClutter(sortTray);
    seStool.add(sortTray);
    const sortIn = makeMesh(new THREE.BoxGeometry(0.28, 0.01, 0.20), mats.porcelain, 'SEStool_TrayInner');
    sortIn.position.set(0.02, 0.524, 0);
    sortIn.rotation.y = 0.25;
    tagClutter(sortIn);
    seStool.add(sortIn);
    dining.add(seStool);

    // 4 Authentic Swedish Light-Birch 7-Spindle Dining Chairs ("Pinnstolar") with Pale-Grey Seat Cushions! (hall_4 & hall_9!)
    function createDiningChair(cx, cz, rotY, name, hasDrape = false) {
      const ch = new THREE.Group();
      ch.name = name;
      ch.position.set(cx, 0, cz);
      ch.rotation.y = rotY;
      const seat = makeMesh(new THREE.BoxGeometry(0.42, 0.032, 0.42), mats.oakLight, 'Seat');
      seat.position.y = 0.45;
      ch.add(seat);
      const cushion = makeMesh(new THREE.BoxGeometry(0.38, 0.034, 0.38), mats.greyRug, 'Cushion');
      cushion.position.y = 0.48;
      ch.add(cushion);
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz], i) => {
        const leg = makeMesh(new THREE.CylinderGeometry(0.014, 0.011, 0.44, 8), mats.oakLight, `Leg_${i}`);
        leg.position.set(lx, 0.22, lz);
        ch.add(leg);
      });
      // Outer backrest stiles + 7 crisp slim vertical birch spindles! (hall_9!)
      [-0.19, 0.19].forEach((sx, si) => {
        const st = makeMesh(new THREE.CylinderGeometry(0.012, 0.011, 0.46, 8), mats.oakLight, `Stile_${si}`);
        st.position.set(sx, 0.68, -0.19);
        ch.add(st);
      });
      for (let s = -3; s <= 3; s++) {
        const sp = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.43, 6), mats.oakLight, `Spindle_${s}`);
        sp.position.set(s * 0.052, 0.67, -0.19);
        ch.add(sp);
      }
      const rail = makeMesh(new THREE.BoxGeometry(0.42, 0.048, 0.026), mats.oakLight, 'TopRail');
      rail.position.set(0, 0.90, -0.19);
      ch.add(rail);
      if (hasDrape) {
        // Dark maroon jacket/throw draped across chair backrest near East window (hall_3 & hall_7!)
        const drape = makeMesh(new THREE.BoxGeometry(0.40, 0.34, 0.09), maroonMat, 'Chair_MaroonDrape');
        drape.position.set(0, 0.78, -0.19);
        tagClutter(drape);
        ch.add(drape);
      }
      return ch;
    }

    dining.add(createDiningChair(2.26, 1.55, Math.PI / 2 - 0.18, 'DiningChair_NW'));
    dining.add(createDiningChair(2.34, 2.38, Math.PI / 2 + 0.32, 'DiningChair_SW'));
    dining.add(createDiningChair(3.56, 1.20, -Math.PI / 2 - 0.12, 'DiningChair_NE', false));
    dining.add(createDiningChair(3.66, 2.04, -Math.PI / 2 - 0.26, 'DiningChair_SE', true));

    // Vintage 5-Arm Brass Chandelier with Wooden Ceiling Canopy & Upward Frosted Tulip Shades (hall_7 top!)
    const chand = new THREE.Group();
    chand.name = 'Dining_Chandelier';
    chand.position.set(2.92, HOUSE.ceilH, 1.88);
    const canopy = makeMesh(new THREE.ConeGeometry(0.065, 0.09, 14), mats.oakWarm, 'Chand_Canopy');
    canopy.position.y = -0.045;
    chand.add(canopy);
    const downRod = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 8), mats.brass, 'Chand_Rod');
    downRod.position.y = -0.32;
    chand.add(downRod);
    const hub = makeMesh(new THREE.SphereGeometry(0.055, 12, 10), mats.brass, 'Chand_Hub');
    hub.position.y = -0.60;
    chand.add(hub);
    for (let a = 0; a < 5; a++) {
      const ang = (a / 5) * Math.PI * 2;
      const arm = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 8), mats.brass, `Chand_Arm_${a}`);
      arm.position.set(Math.cos(ang) * 0.13, -0.57, Math.sin(ang) * 0.13);
      arm.rotation.z = Math.PI / 2 - 0.28;
      arm.rotation.y = -ang;
      chand.add(arm);
      const tulip = makeMesh(new THREE.ConeGeometry(0.082, 0.115, 14, 1, true), mats.lampGlow.clone(), `Chand_Tulip_${a}`);
      tulip.material.side = THREE.DoubleSide;
      tulip.position.set(Math.cos(ang) * 0.24, -0.50, Math.sin(ang) * 0.24);
      tulip.rotation.x = Math.PI;
      chand.add(tulip);
    }
    ceilingGroup.add(chand);

    // North Wall 20-Frame Family Photo Gallery with Crisp White Mats & Varied Portraits (verified vs st_c_08, st_c_09, st_a_04!)
    const gallery = new THREE.Group();
    gallery.name = 'North_Family_PhotoGallery';
    const frameSpecs = [
      // Left tall portrait anchor + 3 stacked small frames below (st_c_08 left!)
      [1.68, 1.84, 0.28, 0.36, 0x1e2024, 0xc98b96],
      [1.70, 1.50, 0.20, 0.17, 0x26282c, 0x9aa2aa],
      [1.70, 1.30, 0.19, 0.16, 0x1e2024, 0x626870],
      [1.72, 1.08, 0.21, 0.22, 0x8a6a46, 0x88847c],
      // Salon cluster across center-to-right North wall (st_c_08, st_c_09!)
      [2.06, 1.86, 0.25, 0.21, 0xc4a254, 0x7c8668],
      [2.42, 1.84, 0.30, 0.23, 0x2a2c30, 0x8c8a80],
      [2.78, 1.84, 0.26, 0.21, 0x222528, 0x6b7c6e],
      [3.09, 1.84, 0.22, 0.19, 0x8f6b42, 0x9a8c78],
      [3.34, 1.82, 0.17, 0.20, 0xc8c2b4, 0x8a8274],
      [3.58, 1.82, 0.22, 0.21, 0x7a5c3a, 0x746b5e],
      [2.08, 1.54, 0.31, 0.24, 0xc8a452, 0x8c5c58],
      [2.52, 1.52, 0.35, 0.26, 0x9aa2aa, 0xa8bcc8], // distinctive larger center glass/silver frame!
      [2.88, 1.59, 0.19, 0.17, 0x222428, 0x5c686e],
      [2.88, 1.38, 0.16, 0.14, 0x222428, 0x8c867c],
      [3.12, 1.53, 0.18, 0.20, 0xdcdad2, 0x88847c],
      [3.37, 1.53, 0.23, 0.20, 0x8f6d48, 0x746c5c],
      [3.61, 1.53, 0.16, 0.20, 0x222428, 0x60666c],
      [2.08, 1.30, 0.19, 0.15, 0x26282c, 0x88847c],
      [2.10, 1.09, 0.25, 0.18, 0x8f6b42, 0x6e5e52],
      [2.48, 1.12, 0.33, 0.20, 0xe8e6e0, 0x928a94],
      [2.88, 1.14, 0.26, 0.21, 0xe6e4dc, 0xa2988c],
      [3.24, 1.15, 0.22, 0.22, 0x8a6a46, 0x787680],
      [3.52, 1.16, 0.19, 0.22, 0x222428, 0x5e5c56],
    ];
    frameSpecs.forEach(([fx, fy, fw, fh, fc, pc], i) => {
      const fMat = new THREE.MeshStandardMaterial({ color: fc, roughness: 0.48 });
      const fr = makeMesh(new THREE.BoxGeometry(fw, fh, 0.018), fMat, `GalleryFrame_${i}`);
      fr.position.set(fx, fy, HOUSE.zMin + 0.012);
      gallery.add(fr);
      const matB = makeMesh(new THREE.BoxGeometry(fw - 0.028, fh - 0.028, 0.005), mats.porcelain, `GalleryMat_${i}`);
      matB.position.set(fx, fy, HOUSE.zMin + 0.021);
      gallery.add(matB);
      const pic = makeMesh(new THREE.BoxGeometry(fw - 0.072, fh - 0.072, 0.004), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.72 }), `GalleryPic_${i}`);
      pic.position.set(fx, fy, HOUSE.zMin + 0.024);
      gallery.add(pic);
    });
    wallsExterior.north.add(gallery);

    // --- NE CORNER ON EAST EXTERIOR WALL (X = +4.35, Z = 0.14..1.24, directly opposite exterior heat-pump condenser! Verified vs st_a_04, st_c_06, st_c_07, st_c_13!) ---
    // 1. Wall-Mounted White Mini-Split AC / Air-to-Air Heat Pump mounted high on EAST WALL North of sage curtain!
    const acGrp = new THREE.Group();
    acGrp.name = 'MiniSplit_HeatPump';
    acGrp.position.set(HOUSE.xMax - 0.11, 2.12, 0.66);
    const acBody = makeMesh(new THREE.BoxGeometry(0.22, 0.25, 0.88), mats.whiteMelamine, 'MiniSplit_Body');
    const acFront = makeMesh(new THREE.BoxGeometry(0.03, 0.20, 0.86), mats.porcelain, 'MiniSplit_FrontCover');
    acFront.position.set(-0.105, 0.01, 0);
    const acLouver = makeMesh(new THREE.BoxGeometry(0.04, 0.038, 0.76), mats.greyUpholstery, 'MiniSplit_DischargeVane');
    acLouver.position.set(-0.10, -0.092, 0);
    const acBadge = makeMesh(new THREE.BoxGeometry(0.012, 0.026, 0.09), mats.darkMetal, 'MiniSplit_StatusBadge');
    acBadge.position.set(-0.122, -0.03, -0.14);
    acGrp.add(acBody, acFront, acLouver, acBadge);
    wallsExterior.east.add(acGrp);

    // 2. Two Black-Framed B&W Photos with Wide White Mats mounted side-by-side UNDERNEATH the AC on the EAST WALL! (st_a_04, st_c_06, st_c_07!)
    // North frame = landscape (0.34 x 0.26); South frame (beside sage curtain) = taller portrait (0.27 x 0.35)!
    [
      [0.44, 1.54, 0.34, 0.26, 0x52565c],
      [0.88, 1.50, 0.27, 0.35, 0x62605b],
    ].forEach(([fz, fy, fw, fh, pc], i) => {
      const fr = makeMesh(new THREE.BoxGeometry(0.018, fh, fw), mats.darkMetal, `NE_EastFrame_${i}`);
      fr.position.set(HOUSE.xMax - 0.012, fy, fz);
      const mb = makeMesh(new THREE.BoxGeometry(0.006, fh - 0.032, fw - 0.032), mats.porcelain, `NE_EastMat_${i}`);
      mb.position.set(HOUSE.xMax - 0.021, fy, fz);
      const pic = makeMesh(new THREE.BoxGeometry(0.004, fh - 0.105, fw - 0.105), new THREE.MeshStandardMaterial({ color: pc, roughness: 0.72 }), `NE_EastPic_${i}`);
      pic.position.set(HOUSE.xMax - 0.024, fy, fz);
      wallsExterior.east.add(fr, mb, pic);
    });

    // 3. Antique Warm Pine 2-Drawer Console / Sideboard Table flush along EAST WALL (Z = 0.16..1.20) under AC & 2 B&W frames! (st_a_04, st_c_07, st_c_13!)
    const consoleTbl = new THREE.Group();
    consoleTbl.name = 'NE_Console_Sideboard';
    consoleTbl.position.set(HOUSE.xMax - 0.22, 0, 0.68);
    const cTop = makeMesh(new THREE.BoxGeometry(0.42, 0.032, 1.06), mats.oakWarm, 'Console_Top');
    cTop.position.y = 0.75;
    const cApron = makeMesh(new THREE.BoxGeometry(0.36, 0.14, 0.98), mats.oakWarm, 'Console_Apron');
    cApron.position.y = 0.665;
    const cShelf = makeMesh(new THREE.BoxGeometry(0.34, 0.024, 0.96), mats.oakWarm, 'Console_BottomShelf');
    cShelf.position.y = 0.20;
    consoleTbl.add(cTop, cApron, cShelf);
    // 2 recessed drawer fronts + small round knobs facing West (-X) into room
    [-0.24, 0.24].forEach((dz, di) => {
      const drw = makeMesh(new THREE.BoxGeometry(0.012, 0.105, 0.42), mats.oakLight, `Console_Drawer_${di}`);
      drw.position.set(-0.184, 0.665, dz);
      const knob = makeMesh(new THREE.SphereGeometry(0.014, 8, 8), mats.darkWoodTrim, `Console_Knob_${di}`);
      knob.position.set(-0.198, 0.665, dz);
      consoleTbl.add(drw, knob);
    });
    // 4 sturdy square tapered wood legs
    [[-0.17, -0.47], [0.17, -0.47], [-0.17, 0.47], [0.17, 0.47]].forEach(([lx, lz], i) => {
      const l = makeMesh(new THREE.BoxGeometry(0.042, 0.74, 0.042), mats.oakWarm, `CLeg_${i}`);
      l.position.set(lx, 0.37, lz);
      consoleTbl.add(l);
    });
    // Dark electronics / stored box resting on lower wooden shelf (st_c_07, st_c_08!)
    const lowBox = makeMesh(new THREE.BoxGeometry(0.24, 0.14, 0.34), mats.darkMetal, 'Console_LowerShelfBox');
    lowBox.position.set(0.02, 0.28, -0.22);
    tagClutter(lowBox);
    consoleTbl.add(lowBox);
    // Tabletop North end: matte-black boombox / stereo / printer unit + white paper/coasters & tiny votives (st_a_04, st_c_13!)
    const stereoBox = makeMesh(new THREE.BoxGeometry(0.22, 0.15, 0.30), mats.darkMetal, 'Console_BlackBox');
    stereoBox.position.set(0.04, 0.84, -0.32);
    tagClutter(stereoBox);
    consoleTbl.add(stereoBox);
    const whitePad = makeMesh(new THREE.BoxGeometry(0.14, 0.012, 0.18), mats.porcelain, 'Console_WhiteNote');
    whitePad.position.set(-0.08, 0.772, -0.34);
    whitePad.rotation.y = 0.16;
    tagClutter(whitePad);
    consoleTbl.add(whitePad);
    [-0.14, -0.02].forEach((vz, vi) => {
      const vot = makeMesh(new THREE.CylinderGeometry(0.022, 0.020, 0.045, 10), mats.porcelain, `Console_Votive_${vi}`);
      vot.position.set(-0.06, 0.788, vz);
      tagClutter(vot);
      consoleTbl.add(vot);
    });
    // Tabletop Middle: TWO tall slender white taper candles in silver candlesticks (st_a_04, st_c_13!)
    [0.08, 0.18].forEach((cz, ci) => {
      const base = makeMesh(new THREE.CylinderGeometry(0.016, 0.032, 0.08, 10), mats.chrome, `Console_CandleHolder_${ci}`);
      base.position.set(0.03 - ci * 0.04, 0.805, cz);
      const candle = makeMesh(new THREE.CylinderGeometry(0.010, 0.011, 0.22 - ci * 0.02, 10), mats.porcelain, `Console_WhiteTaper_${ci}`);
      candle.position.set(0.03 - ci * 0.04, 0.94 - ci * 0.01, cz);
      tagClutter(base);
      tagClutter(candle);
      consoleTbl.add(base, candle);
    });
    // Tabletop South end (next to left sage curtain): Tall Swedish Christmas Santa / Gnome ("tomte") + small holiday accent (st_a_04, st_c_13!)
    const tomteBody = makeMesh(new THREE.CylinderGeometry(0.045, 0.062, 0.15, 12), mats.greyUpholstery, 'Console_TomteBody');
    tomteBody.position.set(0.04, 0.84, 0.36);
    const tomteBeard = makeMesh(new THREE.ConeGeometry(0.042, 0.09, 10), mats.porcelain, 'Console_TomteBeard');
    tomteBeard.rotation.x = Math.PI;
    tomteBeard.position.set(-0.005, 0.88, 0.36);
    const tomteHat = makeMesh(new THREE.ConeGeometry(0.052, 0.14, 12), redBoxMat, 'Console_TomteHat');
    tomteHat.position.set(0.04, 0.985, 0.36);
    tomteHat.rotation.z = 0.12;
    const redAccent = makeMesh(new THREE.CylinderGeometry(0.030, 0.035, 0.09, 10), redBoxMat, 'Console_HolidayAccent');
    redAccent.position.set(-0.05, 0.81, 0.28);
    tagClutter(tomteBody);
    tagClutter(tomteBeard);
    tagClutter(tomteHat);
    tagClutter(redAccent);
    consoleTbl.add(tomteBody, tomteBeard, tomteHat, redAccent);
    dining.add(consoleTbl);

    // Compact White X-Leg Folding Metal Laundry Drying Rack placed flush parallel to North Wall under Gallery (exact scale & pose from rack_3.jpg!)
    const rack = new THREE.Group();
    rack.name = 'White_Laundry_DryingRack';
    rack.position.set(1.94, 0, HOUSE.zMin + 0.28);
    rack.rotation.y = 0; // flush parallel to North wall, cleanly between hallway passage & black floor box!
    const rW = 0.62;
    const rD = 0.38;
    const rH = 0.72;
    [-rD / 2, rD / 2].forEach((rz, ri) => {
      const rail = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, rW, 8), mats.trimWhite, `Rack_SideRail_${ri}`);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, rH, rz);
      rack.add(rail);
    });
    for (let w = -2; w <= 2; w++) {
      const wire = makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, rW, 6), mats.trimWhite, `Rack_Wire_${w}`);
      wire.rotation.z = Math.PI / 2;
      wire.position.set(0, rH, w * 0.072);
      rack.add(wire);
    }
    // Compact upward-angled slim end extensions (total span ~0.88 m, stays cleanly below gallery frames & clear of hallway!)
    [-1, 1].forEach((side, si) => {
      const wingG = new THREE.Group();
      wingG.name = `Rack_Wing_${si}`;
      wingG.position.set(side * (rW / 2), rH, 0);
      wingG.rotation.z = side * 0.42;
      [-rD / 2, rD / 2].forEach((wz, wi) => {
        const wr = makeMesh(new THREE.CylinderGeometry(0.0055, 0.0055, 0.16, 6), mats.trimWhite, `RackWing_Side_${si}_${wi}`);
        wr.rotation.z = Math.PI / 2;
        wr.position.set(side * 0.08, 0, wz);
        wingG.add(wr);
      });
      const wEnd = makeMesh(new THREE.CylinderGeometry(0.0055, 0.0055, rD, 6), mats.trimWhite, `RackWing_End_${si}`);
      wEnd.rotation.x = Math.PI / 2;
      wEnd.position.set(side * 0.16, 0, 0);
      wingG.add(wEnd);
      for (let ww = -1; ww <= 1; ww++) {
        const wwBar = makeMesh(new THREE.CylinderGeometry(0.0025, 0.0025, 0.16, 6), mats.trimWhite, `RackWing_Wire_${si}_${ww}`);
        wwBar.rotation.z = Math.PI / 2;
        wwBar.position.set(side * 0.08, 0, ww * 0.095);
        wingG.add(wwBar);
      }
      rack.add(wingG);
    });
    // Slim X-legs with horizontal floor stabilizer bars (matching rack_3.jpg!)
    [-rD / 2, rD / 2].forEach((rz, zi) => {
      const xLeg1 = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.86, 8), mats.trimWhite, `Rack_LegA_${zi}`);
      xLeg1.position.set(0, rH / 2, rz);
      xLeg1.rotation.z = 0.56;
      rack.add(xLeg1);
      const xLeg2 = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.86, 8), mats.trimWhite, `Rack_LegB_${zi}`);
      xLeg2.position.set(0, rH / 2, rz);
      xLeg2.rotation.z = -0.56;
      rack.add(xLeg2);
    });
    [-0.24, 0.24].forEach((fx, fi) => {
      const foot = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, rD + 0.04, 8), mats.trimWhite, `Rack_Foot_${fi}`);
      foot.rotation.x = Math.PI / 2;
      foot.position.set(fx, 0.01, 0);
      rack.add(foot);
    });
    tagClutter(rack);
    dining.add(rack);
    const northFloorBag = makeMesh(new THREE.BoxGeometry(0.32, 0.28, 0.22), mats.darkMetal, 'Dining_NorthFloorBag');
    northFloorBag.position.set(2.54, 0.14, HOUSE.zMin + 0.22);
    tagClutter(northFloorBag);
    dining.add(northFloorBag);

    // East Stair-Landing B&W Framed Photo Collage (Exact hall_1 & hall_3 layout!) + Black Wi-Fi Router with 2 Green LEDs + Fiber ONT Box
    const eastCollage = new THREE.Group();
    eastCollage.name = 'StairLanding_PhotoCollage_Router';
    // Left column: 3 large stacked landscape B&W frames; Right group: top slim dark bar + 2 square frames + 1 lower landscape frame (hall_1 & hall_3!)
    [
      [3.24, 1.88, 0.46, 0.33, true], [3.24, 1.48, 0.46, 0.33, true], [3.24, 1.08, 0.46, 0.33, true],
      [3.98, 1.66, 0.30, 0.075, false],
      [3.82, 1.42, 0.23, 0.23, true], [4.14, 1.42, 0.23, 0.23, true],
      [3.98, 1.14, 0.29, 0.21, true],
    ].forEach(([fz, fy, fw, fh, hasMat], i) => {
      const fr = makeMesh(new THREE.BoxGeometry(0.018, fh, fw), mats.darkMetal, `EastBW_Frame_${i}`);
      fr.position.set(HOUSE.xMax - 0.012, fy, fz);
      eastCollage.add(fr);
      if (hasMat) {
        const inner = makeMesh(new THREE.BoxGeometry(0.006, fh - 0.04, fw - 0.04), mats.porcelain, `EastBW_Mat_${i}`);
        inner.position.set(HOUSE.xMax - 0.022, fy, fz);
        eastCollage.add(inner);
        const bwPic = makeMesh(new THREE.BoxGeometry(0.004, fh - 0.11, fw - 0.11), new THREE.MeshStandardMaterial({ color: 0x565450 + (i % 3) * 0x0b0b0a, roughness: 0.7 }), `EastBW_Pic_${i}`);
        bwPic.position.set(HOUSE.xMax - 0.025, fy, fz);
        eastCollage.add(bwPic);
      }
    });

    const router = makeMesh(new THREE.BoxGeometry(0.055, 0.16, 0.21), mats.darkMetal, 'WiFi_Router');
    router.position.set(HOUSE.xMax - 0.035, 0.30, 3.62);
    eastCollage.add(router);
    const led = makeMesh(
      new THREE.BoxGeometry(0.01, 0.022, 0.075),
      new THREE.MeshStandardMaterial({ color: 0x35e862, emissive: 0x22dd55, emissiveIntensity: 2.2 }),
      'Router_GreenLEDs'
    );
    led.position.set(HOUSE.xMax - 0.064, 0.28, 3.62);
    eastCollage.add(led);
    const ontBox = makeMesh(new THREE.BoxGeometry(0.045, 0.16, 0.18), mats.whiteMelamine, 'Fiber_ONT_Box');
    ontBox.position.set(HOUSE.xMax - 0.03, 0.29, 3.90);
    eastCollage.add(ontBox);
    wallsExterior.east.add(eastCollage);

    // HUGE 4-Bay × 6-Shelf White Bookcase along West Wall (X = +0.67, Z = 0.92..2.54! Verified bay-by-bay vs hall_10, hall_11, hall_12, hall_17, hall_18!)
    const bookcase = new THREE.Group();
    bookcase.name = 'Hall_4Bay_WhiteBookcase';
    const bcX = HOUSE.spineX + wT / 2 + 0.16; // 0.67
    const bcZ0 = 0.92;
    const bcW = 1.62; // 4 bays × ~40.5cm
    const bcH = 2.04;
    const bcD = 0.30;

    const bcBack = makeMesh(new THREE.BoxGeometry(0.014, bcH, bcW), mats.whiteMelamine, 'BC_Back');
    bcBack.position.set(bcX - bcD / 2, bcH / 2, bcZ0 + bcW / 2);
    bookcase.add(bcBack);
    for (let v = 0; v <= 4; v++) {
      const div = makeMesh(new THREE.BoxGeometry(bcD, bcH, 0.028), mats.whiteMelamine, `BC_Vert_${v}`);
      div.position.set(bcX, bcH / 2, bcZ0 + (v / 4) * bcW);
      bookcase.add(div);
    }
    const shelfYs = [0.05, 0.38, 0.70, 1.04, 1.38, 1.70, 2.03];
    shelfYs.forEach((sy, si) => {
      const sh = makeMesh(new THREE.BoxGeometry(bcD, 0.024, bcW), mats.whiteMelamine, `BC_Shelf_${si}`);
      sh.position.set(bcX, sy, bcZ0 + bcW / 2);
      bookcase.add(sh);
    });

    // Populate all 4 bays × 6 tiers matching the EXACT real items from hall_10..18!
    const bcColors = [0xc9a97c, 0x9e2928, 0x2c4b75, 0x456b4d, 0x3b3e46, 0xd8c392, 0x7b4c38, 0xb8b4a8];
    for (let bay = 0; bay < 4; bay++) {
      const bzCenter = bcZ0 + (bay + 0.5) * (bcW / 4);
      for (let row = 0; row < 6; row++) {
        const yBase = shelfYs[row] + 0.013;
        // Bay 0 (North, next to Miele vacuum): exact memorable objects (hall_10, hall_12, hall_18!)
        if (bay === 0 && row === 5) {
          // Top row: mint/turquoise book set + thick terracotta spine + flat stacked books on top! (hall_18!)
          for (let b = 0; b < 7; b++) {
            const bm = b === 5 ? terraBookMat : (b === 6 ? mats.darkWoodTrim : mintBookMat);
            const bk = makeMesh(new THREE.BoxGeometry(0.19, 0.24, 0.036), bm, `BC_MintBook_${b}`);
            bk.position.set(bcX + 0.01, yBase + 0.12, bzCenter - 0.14 + b * 0.044);
            bookcase.add(bk);
          }
          const topStack = makeMesh(new THREE.BoxGeometry(0.20, 0.045, 0.26), blueGameMat, 'BC_MintTopStack');
          topStack.position.set(bcX + 0.01, yBase + 0.265, bzCenter - 0.04);
          bookcase.add(topStack);
          continue;
        }
        if (bay === 0 && row === 4) {
          // Framed B&W portrait + wooden boat bowl + silver digital clock (hall_18!)
          const f0 = makeMesh(new THREE.BoxGeometry(0.02, 0.17, 0.20), mats.darkMetal, 'BC_Bay0_Frame');
          f0.position.set(bcX - 0.04, yBase + 0.085, bzCenter - 0.04);
          bookcase.add(f0);
          const bowl = makeMesh(new THREE.CylinderGeometry(0.055, 0.04, 0.05, 10), mats.oakWarm, 'BC_Bay0_WoodBowl');
          bowl.position.set(bcX + 0.04, yBase + 0.025, bzCenter + 0.08);
          bookcase.add(bowl);
          continue;
        }
        if (bay === 0 && row === 3) {
          // Green-and-red ceramic Christmas gnome ("tomte") + 2 golden tealights (hall_12!)
          const gnBody = makeMesh(new THREE.CylinderGeometry(0.04, 0.05, 0.13, 10), mats.plantGreen, 'BC_GnomeBody');
          gnBody.position.set(bcX + 0.02, yBase + 0.065, bzCenter + 0.11);
          bookcase.add(gnBody);
          const gnHat = makeMesh(new THREE.ConeGeometry(0.042, 0.09, 10), redBoxMat, 'BC_GnomeHat');
          gnHat.position.set(bcX + 0.02, yBase + 0.17, bzCenter + 0.11);
          bookcase.add(gnHat);
          [-0.04, -0.10].forEach((oz, oi) => {
            const tl = makeMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.05, 10), mats.brass, `BC_GoldTealight_${oi}`);
            tl.position.set(bcX + 0.04, yBase + 0.025, bzCenter + oz);
            bookcase.add(tl);
          });
          continue;
        }
        if (bay === 0 && row === 2) {
          // Wooden rolling pin ("kavel") with red handles lying horizontally! (hall_12!)
          const pin = makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.24, 10), mats.oakLight, 'BC_RollingPin');
          pin.rotation.x = Math.PI / 2;
          pin.position.set(bcX + 0.05, yBase + 0.028, bzCenter);
          bookcase.add(pin);
          [-0.145, 0.145].forEach((oz, oi) => {
            const rh = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.05, 8), redBoxMat, `BC_PinHandle_${oi}`);
            rh.rotation.x = Math.PI / 2;
            rh.position.set(bcX + 0.05, yBase + 0.028, bzCenter + oz);
            bookcase.add(rh);
          });
          continue;
        }
        // Bay 1 Row 3: Iconic bright yellow-and-blue Swedish board game box (hall_10!)
        if (bay === 1 && row === 3) {
          const gBlue = makeMesh(new THREE.BoxGeometry(0.24, 0.075, 0.34), blueGameMat, 'BC_BlueGameBox');
          gBlue.position.set(bcX + 0.01, yBase + 0.038, bzCenter);
          bookcase.add(gBlue);
          const gYel = makeMesh(new THREE.BoxGeometry(0.24, 0.085, 0.34), yelGameMat, 'BC_YellowGameBox');
          gYel.position.set(bcX + 0.01, yBase + 0.118, bzCenter);
          bookcase.add(gYel);
          continue;
        }
        // Bay 2 Row 3: Bright crimson-red storage cube (hall_17!)
        if (bay === 2 && row === 3) {
          const rCube = makeMesh(new THREE.BoxGeometry(0.25, 0.25, 0.33), redBoxMat, 'BC_RedStorageCube');
          rCube.position.set(bcX + 0.01, yBase + 0.125, bzCenter);
          bookcase.add(rCube);
          continue;
        }

        // Row 4 across Bays 1-2: uniform vintage tan encyclopedias; Bay 3 Row 5: blue-spined books!
        const isEncyc = row === 4 && (bay === 1 || bay === 2);
        const isBlueSet = row === 5 && bay === 3;
        const count = isEncyc ? 8 : (isBlueSet ? 9 : 6);
        for (let b = 0; b < count; b++) {
          const bw = (0.34 / count) - 0.004;
          const bh = isEncyc ? 0.25 : (isBlueSet ? 0.24 : 0.19 + ((bay + row + b) % 3) * 0.03);
          const col = isEncyc ? 0xc5a270 : (isBlueSet ? (0x325e8c + (b % 3) * 0x101818) : bcColors[(bay * 5 + row * 3 + b) % bcColors.length]);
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

    // Iconic Top-of-Bookcase Decor (hall_10, hall_11, hall_17, hall_18): Fern #1 + Knitted Gnome (North) -> Vintage Brown Suitcase -> Antique Singer Sewing Machine -> Fern #2 (South)!
    [bcZ0 + 0.18, bcZ0 + 1.44].forEach((fz, i) => {
      const pot = makeMesh(new THREE.CylinderGeometry(0.068, 0.052, 0.12, 12), mats.darkMetal, `BC_FernPot_${i}`);
      pot.position.set(bcX, bcH + 0.06, fz);
      bookcase.add(pot);
      const foliage = makeMesh(new THREE.DodecahedronGeometry(0.14, 1), mats.plantGreen, `BC_Fern_${i}`);
      foliage.scale.set(1.15, 0.85, 1.15);
      foliage.position.set(bcX, bcH + 0.17, fz);
      bookcase.add(foliage);
    });
    // Knitted grey-and-red Christmas tomte tucked right beside the North fern (hall_18!)
    const topTomteB = makeMesh(new THREE.SphereGeometry(0.062, 10, 8), mats.greyRug, 'BC_TopTomteBody');
    topTomteB.position.set(bcX + 0.02, bcH + 0.062, bcZ0 + 0.06);
    bookcase.add(topTomteB);
    const topTomteH = makeMesh(new THREE.ConeGeometry(0.045, 0.11, 10), redBoxMat, 'BC_TopTomteHat');
    topTomteH.position.set(bcX + 0.02, bcH + 0.15, bcZ0 + 0.06);
    bookcase.add(topTomteH);

    // Vintage brown suitcase with top leather handle (Bay 1 — hall_10 & hall_18!)
    const suitcase = makeMesh(new THREE.BoxGeometry(0.22, 0.24, 0.42), mats.oakWarm, 'Vintage_Suitcase');
    suitcase.position.set(bcX, bcH + 0.12, bcZ0 + 0.56);
    bookcase.add(suitcase);
    const scHdl = makeMesh(new THREE.TorusGeometry(0.045, 0.008, 6, 12, Math.PI), mats.darkWoodTrim, 'Vintage_SuitcaseHandle');
    scHdl.rotation.y = Math.PI / 2;
    scHdl.position.set(bcX, bcH + 0.24, bcZ0 + 0.56);
    bookcase.add(scHdl);

    // Antique black cast-iron Singer sewing machine on wood base (Bay 2 — hall_17!)
    const sewingBase = makeMesh(new THREE.BoxGeometry(0.22, 0.04, 0.36), mats.oakWarm, 'Antique_SewingBase');
    sewingBase.position.set(bcX, bcH + 0.02, bcZ0 + 1.04);
    bookcase.add(sewingBase);
    const sewingArm = makeMesh(new THREE.BoxGeometry(0.10, 0.18, 0.28), mats.darkMetal, 'Antique_SewingMachine');
    sewingArm.position.set(bcX, bcH + 0.13, bcZ0 + 1.04);
    bookcase.add(sewingArm);
    const sewingWheel = makeMesh(new THREE.CylinderGeometry(0.06, 0.06, 0.02, 14), mats.chrome, 'Antique_SewingWheel');
    sewingWheel.rotation.x = Math.PI / 2;
    sewingWheel.position.set(bcX, bcH + 0.15, bcZ0 + 0.90);
    bookcase.add(sewingWheel);

    dining.add(bookcase);

    // 6 Framed Blue-Sky Landmark Photos (2 rows × 3) with Crisp Wide White Mats + White Miele Canister Vacuum (hall_10, hall_12, hall_18!)
    const blueWall = new THREE.Group();
    blueWall.name = 'BluePhotos_And_Vacuum';
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 3; c++) {
        const pz = 0.24 + c * 0.26;
        const py = 1.60 - r * 0.30;
        const fr = makeMesh(new THREE.BoxGeometry(0.018, 0.25, 0.23), mats.darkMetal, `BlueFrame_${r}_${c}`);
        fr.position.set(HOUSE.spineX + wT / 2 + 0.012, py, pz);
        blueWall.add(fr);
        const fMat = makeMesh(new THREE.BoxGeometry(0.006, 0.21, 0.19), mats.porcelain, `BlueMat_${r}_${c}`);
        fMat.position.set(HOUSE.spineX + wT / 2 + 0.021, py, pz);
        blueWall.add(fMat);
        const sky = makeMesh(
          new THREE.BoxGeometry(0.004, 0.13, 0.11),
          new THREE.MeshStandardMaterial({ color: r === 0 ? (0x4a7fc2 + c * 0x060a08) : 0x4e5862, roughness: 0.55 }),
          `BluePic_${r}_${c}`
        );
        sky.position.set(HOUSE.spineX + wT / 2 + 0.025, py, pz);
        blueWall.add(sky);
      }
    }
    // Glossy White Miele Canister Vacuum Cleaner with Black Lower Skirt, High Looping Grey Hose, Chrome Wand & Black Nozzle! (hall_10 & hall_12!)
    const vac = new THREE.Group();
    vac.name = 'Miele_Vacuum_Cleaner';
    vac.position.set(HOUSE.spineX + 0.30, 0, 0.58);
    const vSkirt = makeMesh(new THREE.CylinderGeometry(0.16, 0.17, 0.08, 18), mats.darkMetal, 'Vac_BlackSkirt');
    vSkirt.scale.set(0.95, 1.0, 1.28);
    vSkirt.position.y = 0.045;
    vac.add(vSkirt);
    const vBody = makeMesh(new THREE.SphereGeometry(0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.porcelain, 'Vac_WhiteShell');
    vBody.scale.set(0.92, 0.85, 1.24);
    vBody.position.y = 0.08;
    vac.add(vBody);
    const vNozzle = makeMesh(new THREE.BoxGeometry(0.09, 0.04, 0.26), mats.darkMetal, 'Vac_FloorNozzle');
    vNozzle.position.set(0.05, 0.02, -0.22);
    vNozzle.rotation.y = 0.25;
    vac.add(vNozzle);
    const vWand = makeMesh(new THREE.CylinderGeometry(0.013, 0.013, 1.02, 10), mats.chrome, 'Vac_Wand');
    vWand.position.set(0.04, 0.54, -0.28);
    vWand.rotation.x = -0.14;
    vac.add(vWand);
    const hoseCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.18, 0.04),
      new THREE.Vector3(-0.02, 0.62, 0.22),
      new THREE.Vector3(0.04, 1.26, -0.04),
      new THREE.Vector3(0.04, 1.04, -0.34),
    ]);
    vac.add(makeMesh(new THREE.TubeGeometry(hoseCurve, 22, 0.018, 8, false), mats.greyRug, 'Vac_Hose'));
    tagClutter(vac);
    blueWall.add(vac);
    dining.add(blueWall);

    // Black Leather Swivel Recliner + Matching Black Leather Ottoman + Zebra-Stripe Throw + Under-Stair Stools! (hall_14 & hall_17!)
    const underStair = new THREE.Group();
    underStair.name = 'UnderStair_Recliner_Corner';

    const rec = new THREE.Group();
    rec.position.set(1.68, 0, 3.74);
    rec.rotation.y = Math.PI - 0.22; // Facing NNW into Dining Hall
    const rPed = makeMesh(new THREE.CylinderGeometry(0.24, 0.26, 0.05, 18), mats.darkMetal, 'HallRec_SwivelBase');
    rPed.position.y = 0.025;
    rec.add(rPed);
    const rPost = makeMesh(new THREE.CylinderGeometry(0.04, 0.04, 0.20, 12), mats.darkMetal, 'HallRec_Post');
    rPost.position.y = 0.14;
    rec.add(rPost);
    const rSeat = makeMesh(new THREE.BoxGeometry(0.66, 0.18, 0.68), mats.blackLeather, 'HallRec_Seat');
    rSeat.position.y = 0.34;
    rec.add(rSeat);
    const rBack = makeMesh(new THREE.BoxGeometry(0.64, 0.72, 0.20), mats.blackLeather, 'HallRec_Back');
    rBack.position.set(0, 0.72, -0.26);
    rBack.rotation.x = -0.24;
    rec.add(rBack);
    [-0.35, 0.35].forEach((ax, i) => {
      const arm = makeMesh(new THREE.BoxGeometry(0.13, 0.26, 0.64), mats.blackLeather, `HallRec_Arm_${i}`);
      arm.position.set(ax, 0.48, 0);
      rec.add(arm);
    });
    const zebra = makeMesh(new THREE.BoxGeometry(0.56, 0.11, 0.50), mats.zebraThrow, 'Zebra_Throw');
    zebra.position.set(0.04, 0.48, 0.08);
    zebra.rotation.y = 0.22;
    tagClutter(zebra);
    rec.add(zebra);
    underStair.add(rec);

    // Matching Black Leather Swivel Ottoman Footstool right in front of recliner! (hall_14 & hall_17!)
    const otto = new THREE.Group();
    otto.name = 'UnderStair_BlackOttoman';
    otto.position.set(1.56, 0, 3.12);
    otto.rotation.y = -0.22;
    const oBase = makeMesh(new THREE.CylinderGeometry(0.18, 0.20, 0.04, 16), mats.darkMetal, 'Otto_Base');
    oBase.position.y = 0.02;
    otto.add(oBase);
    const oStem = makeMesh(new THREE.CylinderGeometry(0.032, 0.032, 0.28, 10), mats.darkMetal, 'Otto_Stem');
    oStem.position.y = 0.18;
    otto.add(oStem);
    const oPad = makeMesh(new THREE.BoxGeometry(0.46, 0.12, 0.38), mats.blackLeather, 'Otto_LeatherPad');
    oPad.position.y = 0.36;
    oPad.rotation.x = 0.12;
    otto.add(oPad);
    underStair.add(otto);

    // Small white plastic chair + wooden cube tucked cleanly UNDER the mid-run treads (zero tread clipping!)
    const smChair = makeMesh(new THREE.BoxGeometry(0.40, 0.42, 0.40), mats.whiteMelamine, 'UnderStair_WhiteChair');
    smChair.position.set(2.26, 0.21, 4.02);
    underStair.add(smChair);
    const smCube = makeMesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), mats.oakWarm, 'UnderStair_WoodStand');
    smCube.position.set(2.58, 0.19, 4.24);
    underStair.add(smCube);

    dining.add(underStair);
    const oldBox = { x0: 0.51, x1: 4.35, z0: 0.10, z1: 4.59 };
    const newBox = { x0: NEW_HOUSE.spineX + wT / 2, x1: NEW_HOUSE.xMax, z0: NEW_HOUSE.zMin, z1: NEW_HOUSE.stairZ1 - wT / 2 };
    [dining, wallsExterior.north, wallsExterior.east].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(dining);
  }

  // ==================== 6. ROOM 2: BEDROOM 1 — TV, WORLD MAP, GUITAR CASE & BINDER WALL (SE CORNER! Verified vs b1_1..14!) ====================
  {
    const wallsExterior = makeWallProxy('Bed1');
    const HOUSE = OLD_HOUSE;
    const H = OLD_HOUSE.ceilH;
    const b1 = new THREE.Group();
    b1.name = 'Room_Bedroom1_TV_Binders';
    // Bounds: X in [1.45, 4.35], Z in [4.65, 7.35]
    const b1RedMat = new THREE.MeshStandardMaterial({ color: 0xc82428, roughness: 0.45 });
    const b1BlueMat = new THREE.MeshStandardMaterial({ color: 0x1e569e, roughness: 0.45 });
    const b1GreenMat = new THREE.MeshStandardMaterial({ color: 0x267546, roughness: 0.45 });
    const b1YellowMat = new THREE.MeshStandardMaterial({ color: 0xdfb724, roughness: 0.45 });
    const b1SkyBoxMat = new THREE.MeshStandardMaterial({ color: 0x5c96c4, roughness: 0.55 });
    const b1CardboardMat = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.85 });
    const b1ShirtMat = new THREE.MeshStandardMaterial({ color: 0xcfdce8, roughness: 0.82 });
    const b1GuitarMat = new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.72 });

    // Dark-walnut baseboards & white ceiling crown molding around Bedroom 1 (b1_2, b1_5, b1_7, b1_13, b1_14!)
    const b1BbN = makeMesh(new THREE.BoxGeometry(2.82, 0.075, 0.018), mats.darkWoodTrim, 'B1_Baseboard_N');
    b1BbN.position.set(2.92, 0.038, HOUSE.stairZ1 + wT / 2 + 0.012);
    b1.add(b1BbN);
    const b1CrN = makeMesh(new THREE.BoxGeometry(2.82, 0.035, 0.024), mats.trimWhite, 'B1_Crown_N');
    b1CrN.position.set(2.92, H - 0.018, HOUSE.stairZ1 + wT / 2 + 0.015);
    b1.add(b1CrN);
    const b1CrS = makeMesh(new THREE.BoxGeometry(2.82, 0.035, 0.024), mats.trimWhite, 'B1_Crown_S');
    b1CrS.position.set(2.92, H - 0.018, HOUSE.zMax - 0.015);
    wallsExterior.south.add(b1CrS);
    const b1CrE = makeMesh(new THREE.BoxGeometry(0.024, 0.035, 2.66), mats.trimWhite, 'B1_Crown_E');
    b1CrE.position.set(HOUSE.xMax - 0.015, H - 0.018, 6.00);
    wallsExterior.east.add(b1CrE);
    const b1CrW = makeMesh(new THREE.BoxGeometry(0.024, 0.035, 2.66), mats.trimWhite, 'B1_Crown_W');
    b1CrW.position.set(HOUSE.b1WestX + wT / 2 + 0.015, H - 0.018, 6.00);
    b1.add(b1CrW);

    // --- 6a. SE CORNER: DARK-BROWN L-CORNER DAYBED WITH RUMPLED WHITE DUVET, PILLOW & TV REMOTE! (b1_1, b1_2, b1_8, b1_11!) ---
    const bed = new THREE.Group();
    bed.name = 'B1_Bed';
    const base = makeMesh(new THREE.BoxGeometry(1.98, 0.34, 1.14), mats.darkWoodTrim, 'B1_BedFrame');
    base.position.set(3.32, 0.19, 6.74);
    bed.add(base);
    // Low dark-brown upholstered L-corner headboard/sideboard along East & South walls (b1_2 & b1_8!)
    const headE = makeMesh(new THREE.BoxGeometry(0.08, 0.62, 1.16), mats.darkWoodTrim, 'B1_BedHeadE');
    headE.position.set(4.29, 0.33, 6.74);
    bed.add(headE);
    const headS = makeMesh(new THREE.BoxGeometry(2.00, 0.62, 0.08), mats.darkWoodTrim, 'B1_BedSideS');
    headS.position.set(3.32, 0.33, 7.29);
    bed.add(headS);
    // Crisp white mattress sheet + rumpled gathered duvet mound + East pillow + black TV remote! (b1_2 & b1_11!)
    const mattress = makeMesh(new THREE.BoxGeometry(1.90, 0.16, 1.08), mats.duvetWhite, 'B1_WhiteMattress');
    mattress.position.set(3.30, 0.43, 6.72);
    bed.add(mattress);
    const duvetPile = makeMesh(new THREE.SphereGeometry(0.42, 14, 10), mats.duvetWhite, 'B1_RumpledDuvet');
    duvetPile.scale.set(1.35, 0.42, 0.95);
    duvetPile.position.set(3.04, 0.56, 6.84);
    tagClutter(duvetPile);
    bed.add(duvetPile);
    const pillow = makeMesh(new THREE.BoxGeometry(0.42, 0.13, 0.62), mats.duvetWhite, 'B1_Pillow');
    pillow.position.set(4.02, 0.55, 6.74);
    pillow.rotation.z = 0.24;
    bed.add(pillow);
    const remote = makeMesh(new THREE.BoxGeometry(0.18, 0.018, 0.045), mats.darkMetal, 'B1_BedRemote');
    remote.position.set(3.66, 0.52, 6.52);
    remote.rotation.y = 0.35;
    tagClutter(remote);
    bed.add(remote);
    b1.add(bed);

    // Black rectangular bedside rug parallel along North side of bed (b1_1 & b1_11!)
    const b1Rug = makeMesh(new THREE.BoxGeometry(1.62, 0.008, 0.70), mats.blackRug, 'B1_BlackRug');
    b1Rug.position.set(3.08, 0.004, 5.79);
    b1Rug.castShadow = false;
    b1.add(b1Rug);

    // --- 6b. EAST & SOUTH WALL ART + CHROME GOOSENECK READING SCONCE + PHOTO LEDGE (b1_1, b1_2, b1_8, b1_11!) ---
    // Framed World Map Art on East wall (grouped so frame, inner mat & canvas move as one locked unit!)
    const worldMapGrp = new THREE.Group();
    worldMapGrp.name = 'B1_WorldMap_Group';
    const mapFrame = makeMesh(new THREE.BoxGeometry(0.024, 0.56, 0.68), mats.chrome, 'B1_WorldMap_Frame');
    mapFrame.position.set(HOUSE.xMax - 0.015, 1.40, 6.82);
    const mapInnerF = makeMesh(new THREE.BoxGeometry(0.014, 0.50, 0.62), mats.darkMetal, 'B1_WorldMap_InnerFrame');
    mapInnerF.position.set(HOUSE.xMax - 0.022, 1.40, 6.82);
    const mapArt = makeMesh(new THREE.BoxGeometry(0.006, 0.46, 0.58), mats.worldMap, 'B1_WorldMap_Art');
    mapArt.position.set(HOUSE.xMax - 0.030, 1.40, 6.82);
    worldMapGrp.add(mapFrame, mapInnerF, mapArt);
    wallsExterior.east.add(worldMapGrp);

    // Curved Chrome Gooseneck Wall Reading Lamp with Circular Plate & Warm Bare Globe Bulb! (b1_2 & b1_8!)
    const sconcePlate = makeMesh(new THREE.CylinderGeometry(0.038, 0.038, 0.018, 14), mats.chrome, 'B1_SconcePlate');
    sconcePlate.rotation.z = Math.PI / 2;
    sconcePlate.position.set(HOUSE.xMax - 0.012, 1.24, 7.22);
    wallsExterior.east.add(sconcePlate);
    const sconceArm = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8), mats.chrome, 'B1_SconceArm');
    sconceArm.rotation.z = Math.PI / 2 - 0.28;
    sconceArm.position.set(HOUSE.xMax - 0.075, 1.255, 7.22);
    wallsExterior.east.add(sconceArm);
    const sconceBulb = makeMesh(new THREE.SphereGeometry(0.048, 14, 10), mats.lampGlow, 'B1_WallBulb');
    sconceBulb.position.set(HOUSE.xMax - 0.135, 1.27, 7.22);
    wallsExterior.east.add(sconceBulb);

    // Floating White Picture Ledge on South Wall with Colorful 3-Person Family Canvas + Matted Blue Frame! (b1_2 & b1_8!)
    const shelfS = makeMesh(new THREE.BoxGeometry(1.04, 0.025, 0.095), mats.trimWhite, 'B1_PhotoLedge');
    shelfS.position.set(3.26, 1.32, HOUSE.zMax - 0.05);
    wallsExterior.south.add(shelfS);
    // Warm colorful canvas family portrait (left/East)
    const port1Bg = makeMesh(new THREE.BoxGeometry(0.46, 0.34, 0.024), new THREE.MeshStandardMaterial({ color: 0x4b5346, roughness: 0.72 }), 'B1_Portrait1');
    port1Bg.position.set(3.48, 1.50, HOUSE.zMax - 0.062);
    wallsExterior.south.add(port1Bg);
    [[-0.13, 0xd8a882, 0xc87a4b], [0.0, 0xdfb28c, 0xa84a3b], [0.13, 0xd6a682, 0x4b5d7a]].forEach(([ox, faceC, shirtC], pi) => {
      const head = makeMesh(new THREE.SphereGeometry(0.042, 10, 8), new THREE.MeshStandardMaterial({ color: faceC, roughness: 0.7 }), `B1_PortFace_${pi}`);
      head.scale.set(0.85, 1.1, 0.25);
      head.position.set(3.48 + ox, 1.54, HOUSE.zMax - 0.075);
      wallsExterior.south.add(head);
      const torso = makeMesh(new THREE.BoxGeometry(0.11, 0.14, 0.012), new THREE.MeshStandardMaterial({ color: shirtC, roughness: 0.75 }), `B1_PortTorso_${pi}`);
      torso.position.set(3.48 + ox, 1.41, HOUSE.zMax - 0.074);
      wallsExterior.south.add(torso);
    });
    // Smaller dark-framed picture with wide white mat & light-blue watercolor right of family canvas (b1_2!)
    const port2 = makeMesh(new THREE.BoxGeometry(0.22, 0.27, 0.02), mats.darkMetal, 'B1_Portrait2');
    port2.position.set(3.06, 1.47, HOUSE.zMax - 0.062);
    wallsExterior.south.add(port2);
    const port2Mat = makeMesh(new THREE.BoxGeometry(0.18, 0.23, 0.008), mats.porcelain, 'B1_Portrait2Mat');
    port2Mat.position.set(3.06, 1.47, HOUSE.zMax - 0.072);
    wallsExterior.south.add(port2Mat);
    const port2Pic = makeMesh(new THREE.BoxGeometry(0.12, 0.15, 0.006), b1SkyBoxMat, 'B1_Portrait2Pic');
    port2Pic.position.set(3.06, 1.47, HOUSE.zMax - 0.076);
    wallsExterior.south.add(port2Pic);

    // --- 6c. NORTH WALL: TV, WHITE MEDIA CONSOLE, SOUNDBAR, HANGING BLAZER + WHITE SHIRT & 3-LEG COFFEE TABLE (b1_5, b1_6, b1_11, b1_13, b1_14!) ---
    const tv = makeMesh(new THREE.BoxGeometry(1.24, 0.72, 0.042), mats.tvScreen, 'B1_WallTV');
    tv.position.set(3.16, 1.12, HOUSE.stairZ1 + wT / 2 + 0.04);
    b1.add(tv);
    const tvBench = makeMesh(new THREE.BoxGeometry(1.34, 0.36, 0.36), mats.whiteMelamine, 'B1_TVConsole');
    tvBench.position.set(3.16, 0.20, HOUSE.stairZ1 + wT / 2 + 0.19);
    b1.add(tvBench);
    const soundbar = makeMesh(new THREE.BoxGeometry(0.94, 0.062, 0.09), mats.darkMetal, 'B1_Soundbar');
    soundbar.position.set(3.16, 0.41, HOUSE.stairZ1 + wT / 2 + 0.22);
    b1.add(soundbar);

    // Hanging Black Blazer over Open Light-Blue/White Dress Shirt on White Hanger & Wall Hook! (b1_5, b1_6, b1_13, b1_14!)
    const coatG = new THREE.Group();
    coatG.name = 'B1_HangingBlazerAndShirt';
    coatG.position.set(2.26, 1.32, HOUSE.stairZ1 + wT / 2 + 0.045);
    const cHook = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 8), mats.chrome, 'B1Blazer_Hook');
    cHook.rotation.x = Math.PI / 2;
    cHook.position.set(0, 0.40, -0.02);
    coatG.add(cHook);
    const cHanger = makeMesh(new THREE.ConeGeometry(0.18, 0.09, 3), mats.porcelain, 'B1Blazer_Hanger');
    cHanger.scale.set(1.0, 1.0, 0.15);
    cHanger.position.set(0, 0.32, 0);
    coatG.add(cHanger);
    // Open left & right black blazer panels framing crisp light shirt down center!
    [-0.12, 0.12].forEach((bx, bi) => {
      const panel = makeMesh(new THREE.BoxGeometry(0.17, 0.64, 0.055), mats.darkMetal, `B1Blazer_Side_${bi}`);
      panel.position.set(bx, 0, 0);
      coatG.add(panel);
    });
    const shirt = makeMesh(new THREE.BoxGeometry(0.13, 0.66, 0.042), b1ShirtMat, 'B1Blazer_InnerShirt');
    shirt.position.set(0, -0.01, -0.004);
    coatG.add(shirt);
    tagClutter(coatG);
    b1.add(coatG);

    // Round White Scandinavian 3-Leg Coffee Table with Splayed Legs + Headphones & Cup on Top! (b1_1, b1_11!)
    const rTable = new THREE.Group();
    rTable.name = 'B1_RoundWhiteTable';
    rTable.position.set(3.22, 0, 5.52);
    const rTop = makeMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.026, 28), mats.porcelain, 'RTable_Top');
    rTop.position.y = 0.48;
    rTable.add(rTop);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.3;
      const leg = makeMesh(new THREE.CylinderGeometry(0.015, 0.011, 0.50, 8), mats.whiteMelamine, `RLeg_${i}`);
      leg.position.set(Math.cos(a) * 0.22, 0.24, Math.sin(a) * 0.22);
      leg.rotation.z = -Math.cos(a) * 0.16;
      leg.rotation.x = Math.sin(a) * 0.16;
      rTable.add(leg);
    }
    const rHeadphones = makeMesh(new THREE.TorusGeometry(0.06, 0.016, 8, 16), mats.darkMetal, 'RTable_Headphones');
    rHeadphones.rotation.x = Math.PI / 2;
    rHeadphones.position.set(0.06, 0.51, 0.02);
    tagClutter(rHeadphones);
    rTable.add(rHeadphones);
    b1.add(rTable);

    // Open 4-Leg Square Black Side Table near East Window with Lower Shelf, Top Tissue Box & Yellow Lower Item! (b1_1 & b1_11!)
    const winTbl = new THREE.Group();
    winTbl.name = 'B1_WindowSideTable';
    winTbl.position.set(4.08, 0, 5.92);
    const wtTop = makeMesh(new THREE.BoxGeometry(0.40, 0.026, 0.40), mats.darkMetal, 'WinTbl_Top');
    wtTop.position.y = 0.47;
    winTbl.add(wtTop);
    const wtShelf = makeMesh(new THREE.BoxGeometry(0.36, 0.02, 0.36), mats.darkMetal, 'WinTbl_LowShelf');
    wtShelf.position.y = 0.14;
    winTbl.add(wtShelf);
    [[-0.17, -0.17], [0.17, -0.17], [-0.17, 0.17], [0.17, 0.17]].forEach(([lx, lz], li) => {
      const leg = makeMesh(new THREE.BoxGeometry(0.028, 0.47, 0.028), mats.darkMetal, `WinTbl_Leg_${li}`);
      leg.position.set(lx, 0.235, lz);
      winTbl.add(leg);
    });
    const wtTissue = makeMesh(new THREE.BoxGeometry(0.14, 0.09, 0.18), mats.porcelain, 'WinTbl_TopBox');
    wtTissue.position.set(0, 0.525, 0);
    tagClutter(wtTissue);
    winTbl.add(wtTissue);
    const wtYel = makeMesh(new THREE.BoxGeometry(0.18, 0.10, 0.22), b1YellowMat, 'WinTbl_LowItem');
    wtYel.position.set(0, 0.20, 0);
    tagClutter(wtYel);
    winTbl.add(wtYel);
    b1.add(winTbl);

    // --- 6d. WEST WALL: BUILT-IN SW WHITE CLOSET DOOR + UPRIGHT BLACK GUITAR CASE + EXACT 3-BAY BINDER WALL! (b1_3, b1_4, b1_12!) ---
    // Flush white built-in closet door in SW corner (Z: 6.76..7.28, b1_4 left!)
    const swCloset = makeMesh(new THREE.BoxGeometry(0.03, 2.02, 0.52), mats.doorWhite, 'B1_SWBuiltInClosetDoor');
    swCloset.position.set(HOUSE.b1WestX + wT / 2 + 0.018, 1.01, 7.02);
    b1.add(swCloset);
    const swClosetKnob = makeMesh(new THREE.SphereGeometry(0.014, 8, 8), mats.darkMetal, 'B1_SWClosetKnob');
    swClosetKnob.position.set(HOUSE.b1WestX + wT / 2 + 0.042, 1.02, 6.82);
    b1.add(swClosetKnob);

    // Iconic Black Guitar Case Standing Upright in SW Corner + Black Soft Bag beside it! (b1_2, b1_3, b1_4!)
    const guitar = new THREE.Group();
    guitar.name = 'B1_BlackGuitarCase';
    guitar.position.set(HOUSE.b1WestX + wT / 2 + 0.14, 0, 7.12);
    guitar.rotation.y = 0.35;
    guitar.rotation.z = 0.08;
    const gLower = makeMesh(new THREE.CylinderGeometry(0.19, 0.21, 0.14, 16), b1GuitarMat, 'Guitar_LowerBout');
    gLower.rotation.z = Math.PI / 2;
    gLower.position.set(0, 0.24, 0);
    guitar.add(gLower);
    const gUpper = makeMesh(new THREE.CylinderGeometry(0.14, 0.16, 0.14, 14), b1GuitarMat, 'Guitar_UpperBout');
    gUpper.rotation.z = Math.PI / 2;
    gUpper.position.set(0, 0.52, 0);
    guitar.add(gUpper);
    const gNeck = makeMesh(new THREE.BoxGeometry(0.11, 0.52, 0.13), b1GuitarMat, 'Guitar_NeckCase');
    gNeck.position.set(0, 0.86, 0);
    guitar.add(gNeck);
    tagClutter(guitar);
    b1.add(guitar);
    const swBag = makeMesh(new THREE.BoxGeometry(0.22, 0.26, 0.30), b1GuitarMat, 'B1_SWBlackBag');
    swBag.position.set(HOUSE.b1WestX + wT / 2 + 0.34, 0.13, 6.78);
    swBag.rotation.y = -0.25;
    tagClutter(swBag);
    b1.add(swBag);

    // Exact 3-Bay White Shelving Wall packed with BLUE, RED, GREEN & YELLOW Ring Binders + Stacked Board Game Boxes on Top! (b1_3, b1_4, b1_12!)
    const binders = new THREE.Group();
    binders.name = 'B1_Binder_Shelves';
    const bsX = HOUSE.b1WestX + wT / 2 + 0.16;
    const bsZ0 = 5.58; // Bay 0 (North, right by doorway) -> Bay 2 (South, right by SW closet)
    const bsW = 1.14;
    const bsH = 1.98;

    const bsBack = makeMesh(new THREE.BoxGeometry(0.014, bsH, bsW), mats.whiteMelamine, 'BS_Back');
    bsBack.position.set(bsX - 0.15, bsH / 2, bsZ0 + bsW / 2);
    binders.add(bsBack);
    for (let v = 0; v <= 3; v++) {
      const div = makeMesh(new THREE.BoxGeometry(0.30, bsH, 0.024), mats.whiteMelamine, `BS_V_${v}`);
      div.position.set(bsX, bsH / 2, bsZ0 + (v / 3) * bsW);
      binders.add(div);
    }
    const bsYs = [0.04, 0.42, 0.80, 1.18, 1.56, 1.97];
    bsYs.forEach((sy, i) => {
      const sh = makeMesh(new THREE.BoxGeometry(0.30, 0.022, bsW), mats.whiteMelamine, `BS_H_${i}`);
      sh.position.set(bsX, sy, bsZ0 + bsW / 2);
      binders.add(sh);
    });

    function addBinderRow(bayIdx, rowIdx, colorList) {
      const bayW = bsW / 3;
      const zStart = bsZ0 + bayIdx * bayW + 0.035;
      const span = bayW - 0.07;
      const yBase = bsYs[rowIdx] + 0.013;
      colorList.forEach((col, i) => {
        const zPos = zStart + (i + 0.5) * (span / colorList.length);
        const bw = (span / colorList.length) - 0.004;
        const bMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.44 });
        const bMesh = makeMesh(new THREE.BoxGeometry(0.24, 0.31, bw), bMat, `Binder_${bayIdx}_${rowIdx}_${i}`);
        bMesh.position.set(bsX + 0.01, yBase + 0.155, zPos);
        binders.add(bMesh);
        const lbl = makeMesh(new THREE.BoxGeometry(0.01, 0.068, bw - 0.006), mats.porcelain, `BinderLbl_${bayIdx}_${rowIdx}_${i}`);
        lbl.position.set(bsX + 0.132, yBase + 0.18, zPos);
        binders.add(lbl);
      });
    }

    // Exact colors verified against b1_3, b1_4 & b1_12 (Bay 0 = North by door, Bay 1 = Center, Bay 2 = South by closet)!
    // Row 4 (Top): Bay 0 = 4 Green + 1 Blue; Bay 1 = 3 Blue + 1 Green + 1 White; Bay 2 = 5 Blue!
    addBinderRow(0, 4, [0x267546, 0x267546, 0x267546, 0x267546, 0x1e569e]);
    addBinderRow(1, 4, [0x1e569e, 0x1e569e, 0x1e569e, 0x267546, 0xf2f2ef]);
    addBinderRow(2, 4, [0x1e569e, 0x1e569e, 0x1e569e, 0x1e569e, 0x1e569e]);
    // Row 3 (2nd from top): Bay 0 = Blue, White, Blue, Blue, Red, Blue; Bay 1 = 5 Bright Red; Bay 2 = Red, Yellow, 3 Blue!
    addBinderRow(0, 3, [0x1e569e, 0xf2f2ef, 0x1e569e, 0x1e569e, 0xc82428, 0x1e569e]);
    addBinderRow(1, 3, [0xc82428, 0xc82428, 0xc82428, 0xc82428, 0xc82428]);
    addBinderRow(2, 3, [0xc82428, 0xdfb724, 0x1e569e, 0x1e569e, 0x1e569e]);
    // Row 0 (Bottom Bay 0): mini colorful binders (Green, Blue, Blue, Blue, Red, Red — b1_12!)
    addBinderRow(0, 0, [0x267546, 0x1e569e, 0x1e569e, 0x1e569e, 0xc82428, 0xc82428]);

    // Mid/lower storage boxes & flat stacked yellow binders (b1_3, b1_4, b1_12!)
    const bay0Flat1 = makeMesh(new THREE.BoxGeometry(0.24, 0.055, 0.31), b1YellowMat, 'BS_Bay0_FlatYel1');
    bay0Flat1.position.set(bsX + 0.01, bsYs[1] + 0.04, bsZ0 + bsW / 6);
    binders.add(bay0Flat1);
    const bay0Flat2 = makeMesh(new THREE.BoxGeometry(0.24, 0.05, 0.31), mats.greyUpholstery, 'BS_Bay0_FlatGrey');
    bay0Flat2.position.set(bsX + 0.01, bsYs[1] + 0.095, bsZ0 + bsW / 6);
    binders.add(bay0Flat2);
    const bay0Flat3 = makeMesh(new THREE.BoxGeometry(0.24, 0.055, 0.31), b1YellowMat, 'BS_Bay0_FlatYel2');
    bay0Flat3.position.set(bsX + 0.01, bsYs[1] + 0.15, bsZ0 + bsW / 6);
    binders.add(bay0Flat3);
    const bay0WhiteBox = makeMesh(new THREE.BoxGeometry(0.24, 0.10, 0.31), mats.porcelain, 'BS_Bay0_WhiteStack');
    bay0WhiteBox.position.set(bsX + 0.01, bsYs[2] + 0.06, bsZ0 + bsW / 6);
    binders.add(bay0WhiteBox);

    const bay1RedBin = makeMesh(new THREE.BoxGeometry(0.25, 0.14, 0.32), b1RedMat, 'BS_Bay1_RedBin');
    bay1RedBin.position.set(bsX + 0.01, bsYs[1] + 0.09, bsZ0 + bsW / 2);
    binders.add(bay1RedBin);
    const bay1BlueBin = makeMesh(new THREE.BoxGeometry(0.25, 0.16, 0.32), b1BlueMat, 'BS_Bay1_BlueBin');
    bay1BlueBin.position.set(bsX + 0.01, bsYs[0] + 0.10, bsZ0 + bsW / 2);
    binders.add(bay1BlueBin);
    const bay2Tray = makeMesh(new THREE.BoxGeometry(0.24, 0.11, 0.31), b1CardboardMat, 'BS_Bay2_BrownTray');
    bay2Tray.position.set(bsX + 0.01, bsYs[1] + 0.07, bsZ0 + (5 * bsW) / 6);
    binders.add(bay2Tray);

    // Iconic Stacked Board Game Boxes on Top of Binder Wall! (b1_4 & b1_12 top!)
    const topCream = makeMesh(new THREE.BoxGeometry(0.28, 0.05, 0.56), mats.porcelain, 'B1_TopGame_Cream');
    topCream.position.set(bsX, bsH + 0.025, bsZ0 + 0.84);
    tagClutter(topCream);
    binders.add(topCream);
    const topRed = makeMesh(new THREE.BoxGeometry(0.27, 0.06, 0.52), b1RedMat, 'B1_TopGame_Red');
    topRed.position.set(bsX, bsH + 0.08, bsZ0 + 0.84);
    tagClutter(topRed);
    binders.add(topRed);
    const topSky = makeMesh(new THREE.BoxGeometry(0.29, 0.11, 0.58), b1SkyBoxMat, 'B1_TopGame_SkyBlue');
    topSky.position.set(bsX, bsH + 0.165, bsZ0 + 0.84);
    tagClutter(topSky);
    binders.add(topSky);
    const topNorthBrown = makeMesh(new THREE.BoxGeometry(0.28, 0.045, 0.44), b1CardboardMat, 'B1_TopGame_NorthFlat');
    topNorthBrown.position.set(bsX, bsH + 0.022, bsZ0 + 0.24);
    tagClutter(topNorthBrown);
    binders.add(topNorthBrown);
    const topNorthRed = makeMesh(new THREE.BoxGeometry(0.24, 0.11, 0.30), b1RedMat, 'B1_TopGame_NorthRed');
    topNorthRed.position.set(bsX, bsH + 0.10, bsZ0 + 0.24);
    tagClutter(topNorthRed);
    binders.add(topNorthRed);

    b1.add(binders);
    const oldBox = { x0: 1.51, x1: 4.35, z0: 4.71, z1: 7.35 };
    const newBox = { x0: NEW_HOUSE.b1WestX + wT / 2, x1: NEW_HOUSE.xMax, z0: NEW_HOUSE.stairZ1 + wT / 2, z1: NEW_HOUSE.zMax };
    [b1, wallsExterior.east, wallsExterior.south].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(b1);
  }

  // ==================== 7. ROOM 3: TILED POWDER ROOM / HALF-BATH (SOUTH HALLWAY) ====================
  {
    const wallsExterior = makeWallProxy('Powder');
    const HOUSE = OLD_HOUSE;
    const H = OLD_HOUSE.ceilH;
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

    const oldBox = { x0: 0.51, x1: 1.39, z0: 5.81, z1: 7.35 };
    const newBox = { x0: NEW_HOUSE.spineX + wT / 2 + 0.0125, x1: NEW_HOUSE.b1WestX - wT / 2 - 0.0125, z0: NEW_HOUSE.bathZ0 + wT / 2, z1: NEW_HOUSE.zMax };
    [bath, wallsExterior.south].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(bath);
  }

  // ==================== 8. ROOM 4: MASTER BEDROOM (SW CORNER! Verified vs mb_1..16!) ====================
  {
    const wallsExterior = makeWallProxy('Master');
    const HOUSE = OLD_HOUSE;
    const H = OLD_HOUSE.ceilH;
    const master = new THREE.Group();
    master.name = 'Room_MasterBedroom';
    // Bounds: X in [-3.75, +0.45] (4.20m wide!), Z in [3.65, 7.35] (3.70m deep!)
    const xEIn = HOUSE.spineX - wT / 2; // +0.39
    const zNIn = HOUSE.divZ + wT / 2;   // +3.71
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xc8c8c4, roughness: 0.72 });
    const shirtBlueMat = new THREE.MeshStandardMaterial({ color: 0x6f839c, roughness: 0.86 });
    const plaqueRedMat = new THREE.MeshStandardMaterial({ color: 0x6b2226, roughness: 0.65 });
    const darkEncycMat = new THREE.MeshStandardMaterial({ color: 0x262e3a, roughness: 0.62 });
    const navyBoxMat = new THREE.MeshStandardMaterial({ color: 0x213b5c, roughness: 0.6 });

    // White ceiling crown on East wall + dark-walnut baseboards around Master Bedroom (mb_1, mb_12, mb_13!)
    const mbCrE = makeMesh(new THREE.BoxGeometry(0.024, 0.035, 3.62), mats.trimWhite, 'Master_Crown_E');
    mbCrE.position.set(xEIn - 0.015, H - 0.018, 5.52);
    master.add(mbCrE);
    const mbBbE = makeMesh(new THREE.BoxGeometry(0.018, 0.075, 1.80), mats.darkWoodTrim, 'Master_Baseboard_E');
    mbBbE.position.set(xEIn - 0.012, 0.038, 6.44);
    master.add(mbBbE);

    // Red/Navy Traditional Oriental Rug with Fringes near foot of bed (mb_1 right!)
    const mRug = makeMesh(new THREE.BoxGeometry(1.32, 0.008, 0.86), mats.masterRug, 'Master_RedRug');
    mRug.position.set(-1.72, 0.004, 4.72);
    mRug.castShadow = false;
    master.add(mRug);

    // --- 8a. SOLID HONEY-PINE DOUBLE BED (ARCHED HEADBOARD, GROOVED 2-PANEL FOOTBOARD, 4 LEGS, TWIN BLUE-GREY DUVETS & BROWN WAFFLE THROW! mb_1, mb_3, mb_6!) ---
    const mBed = new THREE.Group();
    mBed.name = 'Master_Pine_DoubleBed';
    const mbX = -1.72;
    const mbZ = 6.26;
    // Side rails + elevated open-underneath corner legs (mb_1!)
    [-0.88, 0.88].forEach((sx, si) => {
      const sRail = makeMesh(new THREE.BoxGeometry(0.045, 0.22, 2.02), mats.oakWarm, `MasterBed_SideRail_${si}`);
      sRail.position.set(mbX + sx, 0.30, mbZ);
      mBed.add(sRail);
    });
    [[-0.89, 5.25], [0.89, 5.25], [-0.89, 7.27], [0.89, 7.27]].forEach(([lx, lz], li) => {
      const post = makeMesh(new THREE.BoxGeometry(0.065, li < 2 ? 0.64 : 0.82, 0.065), mats.oakWarm, `MasterBed_CornerPost_${li}`);
      post.position.set(mbX + lx, (li < 2 ? 0.64 : 0.82) / 2, lz);
      mBed.add(post);
    });
    // Gently arched solid pine headboard (mb_3 & mb_6!)
    const hbShape = new THREE.Shape();
    hbShape.moveTo(-0.90, 0.20);
    hbShape.lineTo(0.90, 0.20);
    hbShape.lineTo(0.90, 0.78);
    hbShape.quadraticCurveTo(0, 0.94, -0.90, 0.78);
    hbShape.closePath();
    const hbGeo = new THREE.ExtrudeGeometry(hbShape, { depth: 0.045, bevelEnabled: false });
    const mHead = makeMesh(hbGeo, mats.oakWarm, 'MasterBed_ArchedHeadboard');
    mHead.position.set(mbX, 0, 7.25);
    mBed.add(mHead);
    // Grooved 2-panel pine footboard with center stile & vertical slat lines (mb_1!)
    const mFoot = makeMesh(new THREE.BoxGeometry(1.78, 0.44, 0.045), mats.oakWarm, 'MasterBed_Footboard');
    mFoot.position.set(mbX, 0.41, 5.25);
    mBed.add(mFoot);
    const mFootTop = makeMesh(new THREE.BoxGeometry(1.84, 0.045, 0.068), mats.oakWarm, 'MasterBed_FootTopRail');
    mFootTop.position.set(mbX, 0.64, 5.25);
    mBed.add(mFootTop);
    const mFootMid = makeMesh(new THREE.BoxGeometry(0.055, 0.40, 0.058), mats.oakWarm, 'MasterBed_FootCenterStile');
    mFootMid.position.set(mbX, 0.41, 5.25);
    mBed.add(mFootMid);
    // White mattress base + two side-by-side blue-grey patterned duvets + pillows + dark-brown knitted throw blanket (mb_1 & mb_6!)
    const mMatt = makeMesh(new THREE.BoxGeometry(1.74, 0.16, 1.96), mats.duvetWhite, 'Master_WhiteMattress');
    mMatt.position.set(mbX, 0.40, mbZ);
    mBed.add(mMatt);
    [-0.44, 0.44].forEach((dx, i) => {
      const pil = makeMesh(new THREE.BoxGeometry(0.72, 0.14, 0.40), mats.duvetWhite, `Master_Pillow_${i}`);
      pil.position.set(mbX + dx, 0.54, 7.02);
      mBed.add(pil);
      const duv = makeMesh(new THREE.BoxGeometry(0.84, 0.16, 1.82), mats.masterSpread, `Master_Duvet_${i}`);
      duv.position.set(mbX + dx, 0.54, mbZ - 0.02);
      mBed.add(duv);
    });
    const throwB = makeMesh(new THREE.BoxGeometry(1.76, 0.085, 0.56), mats.brownThrow, 'Master_BrownWaffleThrow');
    throwB.position.set(mbX, 0.61, 5.56);
    mBed.add(throwB);
    master.add(mBed);

    // --- 8b. TWO MATCHING PINE NIGHTSTANDS + ICONIC CURVED-ARM BENTWOOD BEDSIDE LAMPS! (mb_3 & mb_13!) ---
    [-3.02, -0.44].forEach((nx, i) => {
      const ns = makeMesh(new THREE.BoxGeometry(0.44, 0.48, 0.40), mats.oakWarm, `Master_Nightstand_${i}`);
      ns.position.set(nx, 0.24, 7.06);
      master.add(ns);
      // Curved bentwood C-neck lamp with round wooden base & downward frosted conical glass shade (mb_3 & mb_13!)
      const lBase = makeMesh(new THREE.CylinderGeometry(0.075, 0.085, 0.025, 16), mats.oakWarm, `NS_LampBase_${i}`);
      lBase.position.set(nx, 0.495, 7.08);
      master.add(lBase);
      const lStem = makeMesh(new THREE.CylinderGeometry(0.009, 0.011, 0.26, 8), mats.oakWarm, `NS_LampStem_${i}`);
      lStem.position.set(nx, 0.62, 7.12);
      lStem.rotation.x = 0.22;
      master.add(lStem);
      const lArch = makeMesh(new THREE.TorusGeometry(0.065, 0.009, 8, 14, Math.PI), mats.oakWarm, `NS_LampArch_${i}`);
      lArch.rotation.y = Math.PI / 2;
      lArch.position.set(nx, 0.74, 7.08);
      master.add(lArch);
      const lShade = makeMesh(new THREE.ConeGeometry(0.105, 0.11, 18, 1, true), mats.lampGlow.clone(), `NS_LampShade_${i}`);
      lShade.material.side = THREE.DoubleSide;
      lShade.position.set(nx, 0.69, 7.02);
      lShade.rotation.x = 0.35;
      master.add(lShade);
    });

    // --- 8c. SOUTH WALL ARTWORKS ABOVE HEADBOARD (Minimalist Muted Abstract + Small Square Landscape! mb_1, mb_3, mb_6!) ---
    const mArt1 = makeMesh(new THREE.BoxGeometry(0.94, 0.74, 0.024), mats.chrome, 'Master_BedArt_BigFrame');
    mArt1.position.set(-1.60, 1.54, HOUSE.zMax - 0.018);
    wallsExterior.south.add(mArt1);
    const mArt1Mat = makeMesh(new THREE.BoxGeometry(0.88, 0.68, 0.010), mats.porcelain, 'Master_BedArt_WhiteMat');
    mArt1Mat.position.set(-1.60, 1.54, HOUSE.zMax - 0.028);
    wallsExterior.south.add(mArt1Mat);
    const mArt1Wash = makeMesh(new THREE.BoxGeometry(0.68, 0.50, 0.006), new THREE.MeshStandardMaterial({ color: 0xc9c4b8, roughness: 0.85 }), 'Master_BedArt_Abstract');
    mArt1Wash.position.set(-1.60, 1.54, HOUSE.zMax - 0.034);
    wallsExterior.south.add(mArt1Wash);
    const mArt1Line = makeMesh(new THREE.BoxGeometry(0.56, 0.012, 0.008), mats.greyUpholstery, 'Master_BedArt_Horizon');
    mArt1Line.position.set(-1.60, 1.44, HOUSE.zMax - 0.036);
    wallsExterior.south.add(mArt1Line);

    const mArt2 = makeMesh(new THREE.BoxGeometry(0.34, 0.40, 0.02), mats.oakWarm, 'Master_BedArt_Small');
    mArt2.position.set(-2.46, 1.56, HOUSE.zMax - 0.018);
    wallsExterior.south.add(mArt2);
    const mArt2In = makeMesh(new THREE.BoxGeometry(0.24, 0.28, 0.008), new THREE.MeshStandardMaterial({ color: 0xc8d4cc, roughness: 0.8 }), 'Master_BedArt_SmallInner');
    mArt2In.position.set(-2.46, 1.56, HOUSE.zMax - 0.030);
    wallsExterior.south.add(mArt2In);

    // --- 8d. TWO OPEN-SHELF TALL HONEY-PINE BOOKCASES (SW Corner & SE Corner! mb_1, mb_3, mb_13, mb_16!) ---
    function buildPineBookcase(x, z, rotY, isEast, name) {
      const bc = new THREE.Group();
      bc.name = name;
      bc.position.set(x, 0, z);
      bc.rotation.y = rotY;
      const w = 0.76, h = 1.92, d = 0.30;
      const back = makeMesh(new THREE.BoxGeometry(0.014, h, w), mats.oakWarm, `${name}_Back`);
      back.position.set(-d / 2 + 0.007, h / 2, 0);
      bc.add(back);
      [-w / 2 + 0.012, w / 2 - 0.012].forEach((sz, si) => {
        const side = makeMesh(new THREE.BoxGeometry(d, h, 0.024), mats.oakWarm, `${name}_Side_${si}`);
        side.position.set(0, h / 2, sz);
        bc.add(side);
      });
      const ys = [0.06, 0.42, 0.78, 1.14, 1.50, 1.90];
      ys.forEach((sy, si) => {
        const sh = makeMesh(new THREE.BoxGeometry(d, 0.022, w), mats.oakWarm, `${name}_Shelf_${si}`);
        sh.position.set(0, sy, 0);
        bc.add(sh);
      });
      if (isEast) {
        // SE Pine Bookcase (mb_13 & mb_16!): top 2 rows dark navy encyclopedias, mid photo frame, lower red/white/colorful books + leaning frame on top!
        [3, 4].forEach((ri) => {
          const row = makeMesh(new THREE.BoxGeometry(0.20, 0.28, 0.64), darkEncycMat, `${name}_DarkEncyc_${ri}`);
          row.position.set(0.02, ys[ri] + 0.15, 0);
          bc.add(row);
        });
        const midFr = makeMesh(new THREE.BoxGeometry(0.02, 0.14, 0.18), mats.darkMetal, `${name}_MidFrame`);
        midFr.position.set(0.06, ys[2] + 0.08, -0.14);
        bc.add(midFr);
        const lowCols = [0xa82026, 0xf0efeb, 0x3b6948, 0xd4cbb8, 0xf0efeb, 0x264878];
        lowCols.forEach((c, ci) => {
          const bk = makeMesh(new THREE.BoxGeometry(0.20, 0.26, 0.095), new THREE.MeshStandardMaterial({ color: c, roughness: 0.62 }), `${name}_LowBk_${ci}`);
          bk.position.set(0.02, ys[1] + 0.14, -0.26 + ci * 0.105);
          bc.add(bk);
        });
        const topPlaque = makeMesh(new THREE.BoxGeometry(0.02, 0.24, 0.22), mats.darkMetal, `${name}_TopPlaque`);
        topPlaque.position.set(-0.04, h + 0.11, 0.14);
        topPlaque.rotation.z = -0.32;
        tagClutter(topPlaque);
        bc.add(topPlaque);
      } else {
        // SW Pine Bookcase (mb_1 & mb_3!): navy top boxes, beige boxes, binders & stacked books!
        const swTop = makeMesh(new THREE.BoxGeometry(0.24, 0.26, 0.64), navyBoxMat, `${name}_TopNavyBox`);
        swTop.position.set(0.01, ys[4] + 0.14, 0);
        bc.add(swTop);
        const swMid = makeMesh(new THREE.BoxGeometry(0.24, 0.28, 0.62), new THREE.MeshStandardMaterial({ color: 0x8c6d4d, roughness: 0.8 }), `${name}_MidBox`);
        swMid.position.set(0.01, ys[2] + 0.15, 0);
        bc.add(swMid);
        const swLow = makeMesh(new THREE.BoxGeometry(0.22, 0.25, 0.64), navyBoxMat, `${name}_LowBooks`);
        swLow.position.set(0.01, ys[1] + 0.14, 0);
        bc.add(swLow);
      }
      return bc;
    }
    master.add(buildPineBookcase(HOUSE.xMin + 0.16, 6.64, 0, false, 'Master_PineBookcase_West'));
    master.add(buildPineBookcase(xEIn - 0.16, 6.93, Math.PI, true, 'Master_PineBookcase_East'));

    // --- 8e. EAST WALL: PINE 3-DRAWER CHEST WITH TEACUPS & CANDLE, ROUND FRAMELESS MIRROR & HANGING BLUE-GREY SHIRT! (mb_1, mb_5, mb_12, mb_16!) ---
    const chestG = new THREE.Group();
    chestG.name = 'Master_PineChest';
    chestG.position.set(xEIn - 0.22, 0, 5.92);
    const chBody = makeMesh(new THREE.BoxGeometry(0.42, 0.64, 0.72), mats.oakWarm, 'Chest_Body');
    chBody.position.y = 0.42;
    chestG.add(chBody);
    [[-0.18, -0.32], [0.18, -0.32], [-0.18, 0.32], [0.18, 0.32]].forEach(([lx, lz], li) => {
      const leg = makeMesh(new THREE.BoxGeometry(0.04, 0.12, 0.04), mats.oakWarm, `Chest_Leg_${li}`);
      leg.position.set(lx, 0.06, lz);
      chestG.add(leg);
    });
    // 3 drawer front seams + twin round wooden knobs per drawer (mb_5 & mb_16!)
    [0.21, 0.41, 0.61].forEach((dy, di) => {
      const seam = makeMesh(new THREE.BoxGeometry(0.008, 0.008, 0.68), mats.darkWoodTrim, `Chest_DrawerSeam_${di}`);
      seam.position.set(-0.212, dy + 0.09, 0);
      chestG.add(seam);
      [-0.18, 0.18].forEach((kz, ki) => {
        const knob = makeMesh(new THREE.SphereGeometry(0.016, 8, 8), mats.oakWarm, `Chest_Knob_${di}_${ki}`);
        knob.position.set(-0.224, dy, kz);
        chestG.add(knob);
      });
    });
    // Tabletop props: tall white taper candle, stacked porcelain teacups & saucers, leaning white picture frame! (mb_1 foreground & mb_16!)
    const candleStick = makeMesh(new THREE.CylinderGeometry(0.010, 0.012, 0.22, 10), mats.porcelain, 'Chest_TaperCandle');
    candleStick.position.set(0.04, 0.85, 0.10);
    tagClutter(candleStick);
    chestG.add(candleStick);
    [-0.14, 0.02].forEach((tz, ti) => {
      const saucer = makeMesh(new THREE.CylinderGeometry(0.075, 0.055, 0.014, 14), mats.porcelain, `Chest_Saucer_${ti}`);
      saucer.position.set(-0.04, 0.748, tz);
      tagClutter(saucer);
      chestG.add(saucer);
      const cup = makeMesh(new THREE.CylinderGeometry(0.042, 0.032, 0.055, 12), mats.porcelain, `Chest_Teacup_${ti}`);
      cup.position.set(-0.04, 0.78, tz);
      tagClutter(cup);
      chestG.add(cup);
    });
    const leanPic = makeMesh(new THREE.BoxGeometry(0.025, 0.22, 0.18), mats.porcelain, 'Chest_LeaningFrame');
    leanPic.position.set(0.14, 0.85, 0.24);
    leanPic.rotation.z = -0.14;
    tagClutter(leanPic);
    chestG.add(leanPic);
    master.add(chestG);

    // Frameless Round Wall Mirror above Pine Chest (mb_2 & mb_12!)
    const roundMirror = makeMesh(new THREE.CylinderGeometry(0.34, 0.34, 0.014, 30), mats.mirror, 'Master_RoundMirror');
    roundMirror.rotation.z = Math.PI / 2;
    roundMirror.position.set(xEIn - 0.015, 1.44, 5.92);
    master.add(roundMirror);

    // Hanging Light-Blue/Grey Shirt/Robe + Black Floor Bag between Chest & SE Bookcase (mb_12, mb_13, mb_16!)
    const hangShirt = makeMesh(new THREE.ConeGeometry(0.14, 0.72, 12), shirtBlueMat, 'Master_EastHangingRobe');
    hangShirt.scale.set(0.45, 1.0, 1.05);
    hangShirt.position.set(xEIn - 0.07, 1.06, 6.42);
    tagClutter(hangShirt);
    master.add(hangShirt);
    const eastBag = makeMesh(new THREE.BoxGeometry(0.24, 0.26, 0.22), mats.darkMetal, 'Master_EastFloorBag');
    eastBag.position.set(xEIn - 0.16, 0.13, 6.42);
    tagClutter(eastBag);
    master.add(eastBag);

    // --- 8f. NORTH WALL: FULL-WIDTH 6-DOOR BUILT-IN FLOOR-TO-CEILING WHITE WARDROBE BANK (X = -3.75 .. -0.18, meets West wall cleanly! tele_5!) ---
    const wardG = new THREE.Group();
    wardG.name = 'Master_WhiteWardrobes';
    const wStart = HOUSE.xMin; // -3.75 (flush against West exterior wall — tele_5.jpg!)
    const wLen = 3.57;         // spans -3.75 .. -0.18 (leaving dark alcove behind open door on East!)
    const wH = 2.38;
    const wBody = makeMesh(new THREE.BoxGeometry(wLen, wH, 0.56), mats.whiteMelamine, 'MasterWardrobes_Body');
    wBody.position.set(wStart + wLen / 2, wH / 2, zNIn + 0.28);
    wardG.add(wBody);
    const wCrown = makeMesh(new THREE.BoxGeometry(wLen + 0.02, 0.04, 0.59), mats.trimWhite, 'MasterWardrobes_Crown');
    wCrown.position.set(wStart + wLen / 2, wH + 0.02, zNIn + 0.29);
    wardG.add(wCrown);
    // 6 tall wardrobe door seams & brushed chrome handles (mb_9!)
    for (let d = 1; d < 6; d++) {
      const dx = wStart + (d / 6) * wLen;
      const dSeam = makeMesh(new THREE.BoxGeometry(0.008, wH - 0.06, 0.01), seamMat, `MasterWard_Seam_${d}`);
      dSeam.position.set(dx, wH / 2, zNIn + 0.562);
      wardG.add(dSeam);
    }
    for (let d = 0; d < 6; d++) {
      const hx = wStart + (d + 0.5) * (wLen / 6) + (d % 2 === 0 ? 0.21 : -0.21);
      const hdl = makeMesh(new THREE.BoxGeometry(0.09, 0.016, 0.032), mats.chrome, `MasterWard_Handle_${d}`);
      hdl.position.set(hx, 1.08, zNIn + 0.576);
      wardG.add(hdl);
    }
    master.add(wardG);

    // --- 8g. WEST WINDOWSILL (ORANGE VW BEETLE WITH WHEELS + ALOE PLANT) & NW CORNER TELESCOPE + WALL PLAQUE! (mb_7, mb_8, mb_14!) ---
    const beetle = new THREE.Group();
    beetle.name = 'Window_Orange_VW_Beetle';
    beetle.position.set(HOUSE.xMin + 0.09, 0.87, 5.04);
    const bBody = makeMesh(new THREE.BoxGeometry(0.11, 0.055, 0.23), mats.vwOrange, 'VW_Body');
    beetle.add(bBody);
    const bRoof = makeMesh(new THREE.SphereGeometry(0.068, 12, 10), mats.vwOrange, 'VW_Roof');
    bRoof.scale.set(0.85, 0.78, 1.28);
    bRoof.position.y = 0.034;
    beetle.add(bRoof);
    [[-0.056, -0.07], [0.056, -0.07], [-0.056, 0.07], [0.056, 0.07]].forEach(([wx, wz], wi) => {
      const wh = makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.018, 12), mats.darkMetal, `VW_Wheel_${wi}`);
      wh.rotation.z = Math.PI / 2;
      wh.position.set(wx, -0.022, wz);
      beetle.add(wh);
      const hub = makeMesh(new THREE.CylinderGeometry(0.013, 0.013, 0.021, 10), mats.chrome, `VW_Hub_${wi}`);
      hub.rotation.z = Math.PI / 2;
      hub.position.set(wx, -0.022, wz);
      beetle.add(hub);
    });
    tagClutter(beetle);
    wallsExterior.west.add(beetle);

    const mPlantPot = makeMesh(new THREE.CylinderGeometry(0.058, 0.044, 0.12, 12), mats.porcelain, 'Master_WinPlantPot');
    mPlantPot.position.set(HOUSE.xMin + 0.09, 0.895, 5.58);
    wallsExterior.west.add(mPlantPot);
    for (let lf = 0; lf < 5; lf++) {
      const ang = (lf / 5) * Math.PI * 2;
      const leaf = makeMesh(new THREE.ConeGeometry(0.022, 0.16, 6), mats.plantGreen, `Master_WinAloe_${lf}`);
      leaf.position.set(HOUSE.xMin + 0.09 + Math.cos(ang) * 0.022, 1.02, 5.58 + Math.sin(ang) * 0.022);
      leaf.rotation.z = -Math.cos(ang) * 0.28;
      leaf.rotation.x = Math.sin(ang) * 0.28;
      wallsExterior.west.add(leaf);
    }

    // Dark-burgundy rectangular wooden wall plaque centered on narrow NW West wall strip between Wardrobe (Z=4.27) & Sheer Curtain (Z=4.55)! (tele_5.jpg!)
    const nwPlaque = makeMesh(new THREE.BoxGeometry(0.022, 0.28, 0.14), plaqueRedMat, 'Master_NW_WallPlaque');
    nwPlaque.position.set(HOUSE.xMin + 0.015, 1.56, 4.44);
    wallsExterior.west.add(nwPlaque);
    const nwRelief = makeMesh(new THREE.BoxGeometry(0.014, 0.18, 0.07), mats.oakLight, 'Master_NW_PlaqueRelief');
    nwRelief.position.set(HOUSE.xMin + 0.028, 1.56, 4.44);
    wallsExterior.west.add(nwRelief);

    // Iconic White Refractor Telescope on Splayed Wooden Tripod tucked right into the West-Wall / White-Wardrobe Corner! (tele_2 & tele_5!)
    const scope = new THREE.Group();
    scope.name = 'Master_Tripod_Telescope';
    scope.position.set(HOUSE.xMin + 0.28, 0, 4.52);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2 + 0.35;
      const tLeg = makeMesh(new THREE.CylinderGeometry(0.016, 0.012, 0.86, 8), mats.oakWarm, `Tripod_Leg_${i}`);
      tLeg.position.set(Math.cos(a) * 0.14, 0.39, Math.sin(a) * 0.14);
      tLeg.rotation.z = Math.cos(a) * 0.30;
      tLeg.rotation.x = -Math.sin(a) * 0.30;
      scope.add(tLeg);
      const clamp = makeMesh(new THREE.CylinderGeometry(0.020, 0.020, 0.03, 8), mats.darkMetal, `Tripod_Clamp_${i}`);
      clamp.position.set(Math.cos(a) * 0.17, 0.28, Math.sin(a) * 0.17);
      scope.add(clamp);
    }
    const tube = makeMesh(new THREE.CylinderGeometry(0.046, 0.043, 0.78, 16), mats.porcelain, 'Telescope_Tube');
    tube.position.set(0, 1.04, 0);
    tube.rotation.z = -0.04;
    scope.add(tube);
    const lensHood = makeMesh(new THREE.CylinderGeometry(0.056, 0.054, 0.14, 16), mats.darkMetal, 'Telescope_Hood');
    lensHood.position.set(0.015, 1.46, 0);
    lensHood.rotation.z = -0.04;
    scope.add(lensHood);
    const eyepiece = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.10, 10), mats.darkMetal, 'Telescope_Eyepiece');
    eyepiece.rotation.x = Math.PI / 2;
    eyepiece.position.set(0.02, 0.74, 0.06);
    scope.add(eyepiece);
    master.add(scope);

    // Dark-Wood Bedroom Chair with Draped Black Sweater sitting right beside Telescope against the White Wardrobe! (tele_2 & tele_5!)
    const nwChair = new THREE.Group();
    nwChair.name = 'Master_NW_ChairWithSweater';
    nwChair.position.set(HOUSE.xMin + 0.62, 0, 4.52);
    nwChair.rotation.y = 0.25;
    const ncSeat = makeMesh(new THREE.BoxGeometry(0.40, 0.035, 0.38), mats.darkWoodTrim, 'NWChair_Seat');
    ncSeat.position.y = 0.44;
    nwChair.add(ncSeat);
    [[-0.17, -0.16], [0.17, -0.16], [-0.17, 0.16], [0.17, 0.16]].forEach(([lx, lz], li) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.014, 0.011, 0.44, 8), mats.darkWoodTrim, `NWChair_Leg_${li}`);
      leg.position.set(lx, 0.22, lz);
      nwChair.add(leg);
    });
    const ncBack = makeMesh(new THREE.BoxGeometry(0.40, 0.46, 0.03), mats.darkWoodTrim, 'NWChair_Back');
    ncBack.position.set(0, 0.68, -0.17);
    nwChair.add(ncBack);
    const sweater = makeMesh(new THREE.BoxGeometry(0.34, 0.34, 0.12), mats.darkMetal, 'NWChair_DrapedSweater');
    sweater.position.set(-0.04, 0.74, -0.14);
    sweater.rotation.z = 0.12;
    tagClutter(sweater);
    nwChair.add(sweater);
    master.add(nwChair);

    const oldBox = { x0: -3.75, x1: 0.39, z0: 3.71, z1: 7.35 };
    const newBox = { x0: NEW_HOUSE.xMin, x1: NEW_HOUSE.spineX - wT / 2, z0: NEW_HOUSE.divZ + wT / 2, z1: NEW_HOUSE.zMax };
    [master, wallsExterior.south, wallsExterior.west].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(master);
  }

  // ==================== 9. ROOM 5: TEEN / DESK BEDROOM (Verified vs teen_1..10 & mb_11!) ====================
  {
    const wallsExterior = makeWallProxy('Teen');
    const HOUSE = OLD_HOUSE;
    const H = OLD_HOUSE.ceilH;
    const teen = new THREE.Group();
    teen.name = 'Room_Teen_DeskBedroom';
    // Bounds: X in [-3.75, +0.45] (4.20m wide!), Z in [+0.10, +3.65] (3.55m deep!)
    const zSIn = HOUSE.divZ - wT / 2;   // +3.59 (inner South wall face)
    const xEIn = HOUSE.spineX - wT / 2; // +0.39 (inner East wall face)
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xd0d0cc, roughness: 0.72 });
    const noteYelMat = new THREE.MeshStandardMaterial({ color: 0xf4e478, roughness: 0.85 });
    const noteMintMat = new THREE.MeshStandardMaterial({ color: 0x9bd6b8, roughness: 0.85 });
    const pastelGreenMat = new THREE.MeshStandardMaterial({ color: 0x8db096, roughness: 0.75 });
    const dinoGreenMat = new THREE.MeshStandardMaterial({ color: 0x2a6636, roughness: 0.5 });

    // Dark-walnut baseboards & crisp white ceiling crown molding around Teen Bedroom (teen_2, teen_3, teen_4, teen_8!)
    const tBbN = makeMesh(new THREE.BoxGeometry(4.12, 0.075, 0.018), mats.darkWoodTrim, 'Teen_Baseboard_N');
    tBbN.position.set(-1.68, 0.038, HOUSE.zMin + 0.012);
    wallsExterior.north.add(tBbN);
    const tCrN = makeMesh(new THREE.BoxGeometry(4.12, 0.035, 0.024), mats.trimWhite, 'Teen_Crown_N');
    tCrN.position.set(-1.68, H - 0.018, HOUSE.zMin + 0.015);
    wallsExterior.north.add(tCrN);
    const tBbS = makeMesh(new THREE.BoxGeometry(4.12, 0.075, 0.018), mats.darkWoodTrim, 'Teen_Baseboard_S');
    tBbS.position.set(-1.68, 0.038, zSIn - 0.012);
    teen.add(tBbS);
    const tCrS = makeMesh(new THREE.BoxGeometry(4.12, 0.035, 0.024), mats.trimWhite, 'Teen_Crown_S');
    tCrS.position.set(-1.68, H - 0.018, zSIn - 0.015);
    teen.add(tCrS);

    // Round Plush Grey Rug in center of open birch floor (teen_4 & teen_8!)
    const tRug = makeMesh(new THREE.CylinderGeometry(0.78, 0.78, 0.008, 32), mats.greyRug, 'Teen_RoundGreyRug');
    tRug.position.set(-1.62, 0.004, 1.38);
    tRug.castShadow = false;
    teen.add(tRug);

    // --- 9a. SW CORNER: GREY UPHOLSTERED BED ORIENTED EAST-WEST ALONG SOUTH WALL + TALL WHITE CUSHIONED BACKREST! (mb_11, teen_2, teen_5!) ---
    const tBed = new THREE.Group();
    tBed.name = 'Teen_GreyWhite_Bed';
    const tbX = -2.66; // spans X = -3.70 .. -1.62 (2.08 m long E-W, pillows at West end!)
    const tbZ = 2.80;  // spans Z = 2.08 .. 3.52 (1.44 m wide, flush against South wall!)
    const tBase = makeMesh(new THREE.BoxGeometry(2.08, 0.34, 1.44), mats.greyUpholstery, 'TeenBed_Base');
    tBase.position.set(tbX, 0.21, tbZ);
    tBed.add(tBase);
    // Dark under-bed drawer front along North edge (mb_11 bottom!)
    const tDrawer = makeMesh(new THREE.BoxGeometry(1.10, 0.20, 0.03), mats.darkMetal, 'TeenBed_UnderDrawer');
    tDrawer.position.set(tbX + 0.36, 0.14, 2.075);
    tBed.add(tDrawer);
    // Low grey upholstered West headboard rail under West window + south grey rail (teen_2 & teen_5!)
    const tRailW = makeMesh(new THREE.BoxGeometry(0.08, 0.56, 1.46), mats.greyUpholstery, 'TeenBed_WestRail');
    tRailW.position.set(-3.68, 0.32, tbZ);
    tBed.add(tRailW);
    const tRailS = makeMesh(new THREE.BoxGeometry(2.08, 0.52, 0.08), mats.greyUpholstery, 'TeenBed_SouthRail');
    tRailS.position.set(tbX, 0.30, 3.49);
    tBed.add(tRailS);
    // Tall thick white upholstered cushioned backrest/headboard panel along South wall! (mb_11, teen_1, teen_2, teen_5!)
    const tHead = makeMesh(new THREE.BoxGeometry(2.04, 1.18, 0.12), mats.duvetWhite, 'TeenBed_TallWhiteHeadboard');
    tHead.position.set(tbX, 0.72, zSIn - 0.07);
    tBed.add(tHead);
    // Crisp white mattress + fluffy rumpled white duvet + 2 white pillows at West end (mb_11, teen_2, teen_5!)
    const tDuvet = makeMesh(new THREE.BoxGeometry(1.98, 0.20, 1.38), mats.duvetWhite, 'TeenBed_Duvet');
    tDuvet.position.set(tbX + 0.02, 0.46, tbZ - 0.02);
    tBed.add(tDuvet);
    const tDuvetFold = makeMesh(new THREE.SphereGeometry(0.42, 14, 10), mats.duvetWhite, 'TeenBed_RumpledDuvet');
    tDuvetFold.scale.set(1.55, 0.38, 1.05);
    tDuvetFold.position.set(-2.55, 0.58, 2.74);
    tagClutter(tDuvetFold);
    tBed.add(tDuvetFold);
    [-0.32, 0.32].forEach((pz, pi) => {
      const pil = makeMesh(new THREE.BoxGeometry(0.42, 0.15, 0.58), mats.duvetWhite, `TeenBed_Pillow_${pi}`);
      pil.position.set(-3.36, 0.59, tbZ + pz);
      pil.rotation.z = -0.18;
      tBed.add(pil);
    });
    teen.add(tBed);

    // --- 9b. SOUTH WALL DECOR: 2 STEPPED PHOTO LEDGES, WHITE ANTLER TROPHY, SW READING LAMP & FULL-LENGTH MIRROR! (teen_1, teen_2, teen_5, teen_8, teen_9!) ---
    // Lower/West floating white picture ledge with large black-framed family group portrait (teen_2 & teen_5!)
    const tLedgeW = makeMesh(new THREE.BoxGeometry(0.92, 0.026, 0.095), mats.trimWhite, 'Teen_PhotoLedgeW');
    tLedgeW.position.set(-2.64, 1.44, zSIn - 0.05);
    teen.add(tLedgeW);
    const tFrame = makeMesh(new THREE.BoxGeometry(0.50, 0.34, 0.022), mats.darkMetal, 'Teen_FamilyFrame');
    tFrame.position.set(-2.64, 1.62, zSIn - 0.062);
    teen.add(tFrame);
    const tFramePic = makeMesh(new THREE.BoxGeometry(0.44, 0.28, 0.01), new THREE.MeshStandardMaterial({ color: 0x4b5c49, roughness: 0.72 }), 'Teen_FamilyPic');
    tFramePic.position.set(-2.64, 1.62, zSIn - 0.072);
    teen.add(tFramePic);

    // Upper/East floating white photo ledge with 2 framed pastel/green prints (teen_1 & teen_2!)
    const tLedgeE = makeMesh(new THREE.BoxGeometry(0.76, 0.026, 0.095), mats.trimWhite, 'Teen_PhotoLedgeE');
    tLedgeE.position.set(-1.68, 1.56, zSIn - 0.05);
    teen.add(tLedgeE);
    [[-1.84, pastelGreenMat], [-1.52, mats.greyRug]].forEach(([fx, fMat], fi) => {
      const fr = makeMesh(new THREE.BoxGeometry(0.24, 0.30, 0.02), mats.porcelain, `Teen_EastPrint_${fi}`);
      fr.position.set(fx, 1.72, zSIn - 0.062);
      teen.add(fr);
      const fp = makeMesh(new THREE.BoxGeometry(0.19, 0.25, 0.01), fMat, `Teen_EastPrintArt_${fi}`);
      fp.position.set(fx, 1.72, zSIn - 0.070);
      teen.add(fp);
    });

    // White decorative deer/antler wall sculpture right East of the upper ledge (teen_1!)
    const antlerG = new THREE.Group();
    antlerG.name = 'Teen_WhiteAntlerTrophy';
    antlerG.position.set(-1.08, 1.66, zSIn - 0.05);
    const aHead = makeMesh(new THREE.ConeGeometry(0.055, 0.16, 6), mats.porcelain, 'Antler_Head');
    aHead.rotation.x = -Math.PI / 2;
    antlerG.add(aHead);
    [-1, 1].forEach((s, si) => {
      const horn = makeMesh(new THREE.CylinderGeometry(0.008, 0.012, 0.24, 6), mats.porcelain, `Antler_Horn_${si}`);
      horn.position.set(s * 0.08, 0.12, -0.02);
      horn.rotation.z = -s * 0.52;
      antlerG.add(horn);
    });
    tagClutter(antlerG);
    teen.add(antlerG);

    // Small white conical wall reading lamp at SW corner above pillow (teen_2 & teen_5!)
    const swLampStem = makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 8), mats.trimWhite, 'Teen_SWLampStem');
    swLampStem.rotation.x = Math.PI / 2;
    swLampStem.position.set(-3.52, 1.24, zSIn - 0.07);
    teen.add(swLampStem);
    const swLampShade = makeMesh(new THREE.ConeGeometry(0.055, 0.10, 12), mats.porcelain, 'Teen_SWLampShade');
    swLampShade.position.set(-3.52, 1.19, zSIn - 0.13);
    teen.add(swLampShade);

    // Full-Length White-Framed Wall Mirror behind open white door (teen_8 & teen_9!)
    const tallMirFrame = makeMesh(new THREE.BoxGeometry(0.48, 1.54, 0.022), mats.doorWhite, 'Teen_MirrorFrame');
    tallMirFrame.position.set(-0.04, 0.80, zSIn - 0.015);
    teen.add(tallMirFrame);
    const tallMirror = makeMesh(new THREE.BoxGeometry(0.40, 1.44, 0.012), mats.mirror, 'Teen_FullLengthMirror');
    tallMirror.position.set(-0.04, 0.80, zSIn - 0.025);
    teen.add(tallMirror);

    // --- 9c. NW CORNER: WHITE PC DESK FACING WEST (-X) AGAINST WEST WALL + MONITOR, LAMP, MAKEUP MIRROR, PC TOWER, WIRE PINBOARD & CHAIR! (teen_4 & teen_6!) ---
    const tDesk = new THREE.Group();
    tDesk.name = 'Teen_PC_Desk_Area';
    // Desk tucked into NW corner (X: -3.74..-3.16, Z: 0.14..1.24, facing West -X!)
    const dTop = makeMesh(new THREE.BoxGeometry(0.58, 0.032, 1.10), mats.whiteMelamine, 'TeenDesk_Top');
    dTop.position.set(-3.45, 0.74, 0.69);
    tDesk.add(dTop);
    [[-3.70, 0.18], [-3.20, 0.18], [-3.70, 1.20], [-3.20, 1.20]].forEach(([dx, dz], i) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.73, 10), mats.whiteMelamine, `TDesk_Leg_${i}`);
      leg.position.set(dx, 0.365, dz);
      tDesk.add(leg);
    });
    // Black PC Tower tucked underneath left/South side of desk (teen_4 bottom-left!)
    const pcTower = makeMesh(new THREE.BoxGeometry(0.42, 0.44, 0.21), mats.darkMetal, 'Teen_PCTower');
    pcTower.position.set(-3.46, 0.22, 1.06);
    tDesk.add(pcTower);
    // Black flat monitor facing East (+X), keyboard, mouse on mousepad, desk lamp, clock, speaker & chrome makeup mirror! (teen_4!)
    const tMonBase = makeMesh(new THREE.BoxGeometry(0.14, 0.02, 0.20), mats.darkMetal, 'Teen_MonitorStand');
    tMonBase.position.set(-3.60, 0.765, 0.76);
    tDesk.add(tMonBase);
    const tMonNeck = makeMesh(new THREE.BoxGeometry(0.03, 0.14, 0.05), mats.darkMetal, 'Teen_MonitorNeck');
    tMonNeck.position.set(-3.62, 0.84, 0.76);
    tDesk.add(tMonNeck);
    const tMon = makeMesh(new THREE.BoxGeometry(0.032, 0.34, 0.56), mats.tvScreen, 'Teen_Monitor');
    tMon.position.set(-3.60, 1.02, 0.76);
    tDesk.add(tMon);
    const tKb = makeMesh(new THREE.BoxGeometry(0.14, 0.018, 0.42), mats.darkMetal, 'Teen_Keyboard');
    tKb.position.set(-3.38, 0.765, 0.74);
    tDesk.add(tKb);
    const tPad = makeMesh(new THREE.BoxGeometry(0.20, 0.005, 0.22), mats.darkMetal, 'Teen_Mousepad');
    tPad.position.set(-3.34, 0.758, 0.40);
    tDesk.add(tPad);
    const tClock = makeMesh(new THREE.BoxGeometry(0.04, 0.09, 0.07), mats.porcelain, 'Teen_DeskClock');
    tClock.position.set(-3.40, 0.80, 1.08);
    tagClutter(tClock);
    tDesk.add(tClock);
    // Small black curved desk lamp at left/South corner (teen_4!)
    const dLampPole = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.38, 8), mats.darkMetal, 'Teen_DeskLampArm');
    dLampPole.position.set(-3.56, 0.94, 1.14);
    tDesk.add(dLampPole);
    const dLampHead = makeMesh(new THREE.ConeGeometry(0.055, 0.09, 12), mats.darkMetal, 'Teen_DeskLampHead');
    dLampHead.position.set(-3.50, 1.10, 1.10);
    dLampHead.rotation.z = -0.65;
    tDesk.add(dLampHead);
    // Round silver swivel makeup mirror at North/right corner of desk (teen_4!)
    const mStand = makeMesh(new THREE.CylinderGeometry(0.045, 0.055, 0.014, 12), mats.chrome, 'Teen_MirrorBase');
    mStand.position.set(-3.46, 0.762, 0.26);
    tDesk.add(mStand);
    const mPost = makeMesh(new THREE.CylinderGeometry(0.006, 0.006, 0.14, 8), mats.chrome, 'Teen_MirrorStem');
    mPost.position.set(-3.46, 0.83, 0.26);
    tDesk.add(mPost);
    const tMirror = makeMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.014, 18), mats.mirror, 'Teen_MakeupMirror');
    tMirror.rotation.z = Math.PI / 2 - 0.15;
    tMirror.position.set(-3.46, 0.94, 0.26);
    tDesk.add(tMirror);

    // Wire Memo Pinboard with Pinned White Sheets & Yellow/Mint Sticky Notes mounted on WEST WALL above Monitor! (teen_4 & teen_6!)
    const pinG = new THREE.Group();
    pinG.name = 'Teen_WirePinboard';
    pinG.position.set(HOUSE.xMin + 0.018, 1.56, 0.62);
    const pBoard = makeMesh(new THREE.BoxGeometry(0.012, 0.72, 0.54), mats.chrome, 'Pinboard_Grid');
    pinG.add(pBoard);
    [
      [0.14, 0.12, 0.26, 0.18, mats.porcelain],
      [-0.08, 0.10, 0.24, 0.18, mats.porcelain],
      [0.08, -0.14, 0.22, 0.16, mats.porcelain],
      [0.24, 0.14, 0.10, 0.10, noteYelMat],
      [0.20, -0.06, 0.11, 0.11, noteMintMat],
      [-0.18, -0.08, 0.12, 0.12, noteMintMat],
    ].forEach(([py, pz, ph, pw, pMat], pi) => {
      const sheet = makeMesh(new THREE.BoxGeometry(0.008, ph, pw), pMat, `Pinboard_Sheet_${pi}`);
      sheet.position.set(0.010, py, pz);
      pinG.add(sheet);
    });
    tagClutter(pinG);
    wallsExterior.west.add(pinG);

    // Grey Upholstered Desk Chair with Dark Legs & Fluffy Dark Cushion facing WEST (-X) at Desk! (teen_4!)
    const tChair = new THREE.Group();
    tChair.name = 'Teen_DeskChair';
    tChair.position.set(-2.82, 0, 0.70);
    tChair.rotation.y = -Math.PI / 2 + 0.08; // backrest on East (+X), facing West (-X) toward monitor!
    const tcSeat = makeMesh(new THREE.BoxGeometry(0.46, 0.06, 0.44), mats.greyUpholstery, 'TChair_Seat');
    tcSeat.position.y = 0.46;
    tChair.add(tcSeat);
    const tcBack = makeMesh(new THREE.BoxGeometry(0.44, 0.50, 0.06), mats.greyUpholstery, 'TChair_Back');
    tcBack.position.set(0, 0.73, -0.20);
    tChair.add(tcBack);
    const tcCush = makeMesh(new THREE.BoxGeometry(0.42, 0.26, 0.10), mats.darkMetal, 'TChair_FluffyPillow');
    tcCush.position.set(0, 0.62, -0.10);
    tagClutter(tcCush);
    tChair.add(tcCush);
    [[-0.19, -0.18], [0.19, -0.18], [-0.19, 0.18], [0.19, 0.18]].forEach(([lx, lz], i) => {
      const l = makeMesh(new THREE.CylinderGeometry(0.014, 0.011, 0.45, 8), mats.darkWoodTrim, `TCLeg_${i}`);
      l.position.set(lx, 0.225, lz);
      tChair.add(l);
    });
    tDesk.add(tChair);
    teen.add(tDesk);

    // --- 9d. WEST WINDOWSILL PROPS: GLOWING FROSTED ORB LAMP, GREEN PLANT, WHITE FIGURINE & TINY GREEN DINO! (teen_4, teen_5, teen_6!) ---
    const orbLamp = makeMesh(new THREE.SphereGeometry(0.115, 18, 14), mats.lampGlow, 'Teen_WindowOrbLamp');
    orbLamp.position.set(HOUSE.xMin + 0.10, 0.955, 1.32);
    wallsExterior.west.add(orbLamp);
    const dino = makeMesh(new THREE.BoxGeometry(0.05, 0.09, 0.10), dinoGreenMat, 'Teen_WindowGreenDino');
    dino.position.set(HOUSE.xMin + 0.09, 0.885, 1.18);
    tagClutter(dino);
    wallsExterior.west.add(dino);
    const twPot = makeMesh(new THREE.CylinderGeometry(0.055, 0.042, 0.10, 12), mats.porcelain, 'Teen_WinPlantPot');
    twPot.position.set(HOUSE.xMin + 0.09, 0.89, 2.02);
    wallsExterior.west.add(twPot);
    const twFol = makeMesh(new THREE.DodecahedronGeometry(0.11, 1), mats.plantGreen, 'Teen_WinPlant');
    twFol.position.set(HOUSE.xMin + 0.09, 1.02, 2.02);
    wallsExterior.west.add(twFol);
    const twFig = makeMesh(new THREE.CylinderGeometry(0.032, 0.04, 0.13, 10), mats.porcelain, 'Teen_WinFigurine');
    twFig.position.set(HOUSE.xMin + 0.09, 0.905, 2.30);
    tagClutter(twFig);
    wallsExterior.west.add(twFig);

    // --- 9e. NORTH WALL: WALL-MOUNTED TV, TRANSLUCENT BIN & POWER STRIP (teen_4 right!) ---
    const tTV = makeMesh(new THREE.BoxGeometry(1.22, 0.68, 0.042), mats.tvScreen, 'Teen_WallTV');
    tTV.position.set(-2.02, 1.08, HOUSE.zMin + 0.04);
    wallsExterior.north.add(tTV);
    const tBin = makeMesh(new THREE.BoxGeometry(0.52, 0.28, 0.36), mats.clearBin, 'Teen_StorageBin');
    tBin.position.set(-1.96, 0.14, HOUSE.zMin + 0.26);
    tagClutter(tBin);
    teen.add(tBin);
    const redPouch = makeMesh(new THREE.BoxGeometry(0.18, 0.055, 0.12), new THREE.MeshStandardMaterial({ color: 0xcc2428, roughness: 0.7 }), 'Teen_RedPouch');
    redPouch.position.set(-1.96, 0.305, HOUSE.zMin + 0.26);
    tagClutter(redPouch);
    teen.add(redPouch);
    const pStrip = makeMesh(new THREE.BoxGeometry(0.28, 0.032, 0.06), mats.porcelain, 'Teen_PowerStrip');
    pStrip.position.set(-2.86, 0.02, HOUSE.zMin + 0.06);
    tagClutter(pStrip);
    teen.add(pStrip);

    // --- 9f. EAST WALL NE CORNER: TALL 4-DOOR WHITE IKEA PAX WARDROBE BANK (Z: 0.12..2.12, flush to NE corner! teen_3, teen_7, teen_8!) ---
    const paxG = new THREE.Group();
    paxG.name = 'Teen_WhitePAX_Wardrobe';
    const paxZ0 = HOUSE.zMin + 0.02; // 0.12
    const paxLen = 2.00;             // 4 crisp 50 cm doors (Z: 0.12..2.12, stops cleanly 53 cm North of doorway!)
    const paxH = 2.26;
    const paxBody = makeMesh(new THREE.BoxGeometry(0.58, paxH, paxLen), mats.whiteMelamine, 'PAX_Body');
    paxBody.position.set(xEIn - 0.29, paxH / 2, paxZ0 + paxLen / 2);
    paxG.add(paxBody);
    for (let d = 1; d < 4; d++) {
      const dz = paxZ0 + (d / 4) * paxLen;
      const dSeam = makeMesh(new THREE.BoxGeometry(0.01, paxH - 0.04, 0.008), seamMat, `PAX_Seam_${d}`);
      dSeam.position.set(xEIn - 0.582, paxH / 2, dz);
      paxG.add(dSeam);
    }
    for (let d = 0; d < 4; d++) {
      const hz = paxZ0 + (d + 0.5) * (paxLen / 4) + (d % 2 === 0 ? 0.16 : -0.16);
      const hdl = makeMesh(new THREE.BoxGeometry(0.022, 0.14, 0.022), mats.trimWhite, `PAX_Handle_${d}`);
      hdl.position.set(xEIn - 0.596, 1.06, hz);
      paxG.add(hdl);
    }
    teen.add(paxG);

    const oldBox = { x0: -3.75, x1: 0.39, z0: 0.10, z1: 3.59 };
    const newBox = { x0: NEW_HOUSE.xMin, x1: NEW_HOUSE.spineX - wT / 2, z0: NEW_HOUSE.zMin, z1: NEW_HOUSE.divZ - wT / 2 };
    [teen, wallsExterior.north, wallsExterior.west].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(teen);
  }

  // ==================== 10. MAIN FLOOR LIGHTING ====================
  const lights = {};
  if (includeLights) {
    const lg = new THREE.Group();
    lg.name = 'MainFloor_Lights';

    const diningLight = new THREE.PointLight(0xfff1d6, 2.8, 7.5, 1.4);
    diningLight.position.set((HOUSE.spineX + HOUSE.xMax) / 2, 1.92, (HOUSE.zMin + HOUSE.stairZ0) / 2);
    lg.add(diningLight);
    lights.dining = diningLight;

    const hallLight = new THREE.PointLight(0xfff2dc, 2.0, 6.0, 1.5);
    hallLight.position.set((HOUSE.spineX + HOUSE.b1WestX) / 2, 2.20, HOUSE.stairZ0 + 0.55);
    lg.add(hallLight);
    lights.hall = hallLight;

    const b1Light = new THREE.PointLight(0xffebc8, 2.4, 6.0, 1.5);
    b1Light.position.set((HOUSE.b1WestX + HOUSE.xMax) / 2, 2.10, (HOUSE.stairZ1 + HOUSE.zMax) / 2);
    lg.add(b1Light);
    lights.bedroom1 = b1Light;

    const bathLight = new THREE.PointLight(0xfff5e4, 1.6, 3.6, 1.6);
    bathLight.position.set((HOUSE.spineX + HOUSE.b1WestX) / 2, 2.18, (HOUSE.bathZ0 + HOUSE.zMax) / 2);
    lg.add(bathLight);
    lights.bath = bathLight;

    const masterLight = new THREE.PointLight(0xfff0d4, 2.6, 6.8, 1.4);
    masterLight.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 2.15, (HOUSE.divZ + HOUSE.zMax) / 2);
    lg.add(masterLight);
    lights.master = masterLight;

    const teenLight = new THREE.PointLight(0xf6f6ff, 2.6, 6.8, 1.4);
    teenLight.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 2.15, (HOUSE.zMin + HOUSE.divZ) / 2);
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
      doors,
    },
    lights,
  };
}
