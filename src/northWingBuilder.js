import * as THREE from 'three';
import {
  createParquetTexture,
  createWoodGrainTexture,
  createBathroomWallTileTexture,
  createCeilingPanelTexture,
  createRedBrickTexture,
  createTerracottaTileTexture,
  createBeigeDiagonalTileTexture,
  createFoyerAbstractArtTexture,
  createMottledConcreteFloorTexture,
  createNordicLandscapeTexture,
  createSlateTileTexture,
  createDarkPanelingTexture,
  createDeckPlankTexture,
  createKitchenRunnerTexture,
  createYellowSidingTexture,
} from './textures.js';
import { HOUSE } from './mainFloorBuilder.js';
import { remapRoomGroup } from './roomRemapper.js';

// Photogrammetry + LiDAR + Tape-Measure Calibrated North Wing & Conservatory Coordinates (meters!)
// Seamlessly continues North from South Wing 12 cm interior divider wall at Z = +0.55
export const NORTH = {
  zSeam: HOUSE.zMin - HOUSE.wallT, // +0.55 (North face of South Wing 12 cm divider wall)
  zBathN: -1.73,                   // Wall between Main Bathroom (2.22 m) & Front Entry Foyer (2.30 m)
  zFoyerN: -4.15,                  // Wall between Front Entry Foyer & Modern White Kitchen (3.60 m!)
  zLivingN: -5.40,                 // Wall between Living Room (5.89 m!) & Blue Laundry Room (2.35 m!)
  zKitN: -7.81,                    // North interior wall of Kitchen, Laundry & Sunroom Red Brick (outer -8.06!)
  zUtilN: -9.86,                   // North wall of Yellow Utility Storage Corridor (1.80 m clear width!)
  xCorridorE: 1.19,                // East wall of North Hallway (0.02..1.13 = EXACT 111 cm clear gap!)
  xUtilW: -6.25,                   // West end double closet of Yellow Utility Corridor (outer -6.50 = Garage West!)
  xUtilE: 0.55,                    // East exterior side/back door of Yellow Utility Corridor (outer +0.80!)
  xSunW: -9.88,                    // West sliding glass wall of Brick Sunroom Conservatory (5.05 m wide E-W!)
  zSunS: -3.96,                    // South sliding glass wall of Sunroom (3.85 m deep N-S = 9 diag 30 cm tiles!)
  zDeckS: 0.70,                    // South edge of outdoor wooden garden deck (4.66 m long!)
};

const OLD_HOUSE = {
  xMin: -3.75, xMax: 4.35, zMin: 0.10, zMax: 7.35,
  spineX: 0.45, b1WestX: 1.45, divZ: 3.65,
  stairZ0: 3.55, stairZ1: 4.65, bathZ0: 5.75,
  ceilH: 2.42, loftY: 2.68, wallT: 0.12, extT: 0.16,
};
const OLD_NORTH = {
  zSeam: -0.06, zBathN: -2.05, zFoyerN: -3.95, zLivingN: -5.85,
  zKitN: -8.00, zUtilN: -9.65, xCorridorE: 1.55,
  xUtilW: -5.84, xUtilE: 0.85, xSunW: -8.80, zSunS: -4.85, zDeckS: 0.20,
};

function makeMesh(geo, mat, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function buildWallWithOpenings({
  axis, fixedPos, start, end, height, thickness, openings = [], material, namePrefix,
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

function addDarkCasing(parent, { axis, fixedPos, s0, s1, height = 2.04, depth = 0.15, mat, name }) {
  const cw = 0.055;
  const span = s1 - s0;
  const mid = (s0 + s1) / 2;
  if (axis === 'x') {
    const top = makeMesh(new THREE.BoxGeometry(span + cw * 2, cw, depth), mat, `${name}_Top`);
    top.position.set(mid, height + cw / 2, fixedPos);
    parent.add(top);
    [s0 - cw / 2 + 0.01, s1 + cw / 2 - 0.01].forEach((px, i) => {
      const p = makeMesh(new THREE.BoxGeometry(cw, height + cw, depth), mat, `${name}_P${i}`);
      p.position.set(px, (height + cw) / 2, fixedPos);
      parent.add(p);
    });
  } else {
    const top = makeMesh(new THREE.BoxGeometry(depth, cw, span + cw * 2), mat, `${name}_Top`);
    top.position.set(fixedPos, height + cw / 2, mid);
    parent.add(top);
    [s0 - cw / 2 + 0.01, s1 + cw / 2 - 0.01].forEach((pz, i) => {
      const p = makeMesh(new THREE.BoxGeometry(depth, height + cw, cw), mat, `${name}_P${i}`);
      p.position.set(fixedPos, (height + cw) / 2, pz);
      parent.add(p);
    });
  }
}

// Builds a true open-aperture glazed door (solid kick panel + top rail + left/right stiles + transparent/frosted glass + optional muntins)
// Local space: width along X [-w/2..+w/2], height along Y [0..h], thickness along Z [-t/2..+t/2]
function buildGlazedDoor({
  width, height, thickness = 0.055,
  winW, winY0, winY1,
  doorMat, glassMat, muntinMat,
  cols = 2, rows = 3, hBarYs = null,
  name,
}) {
  const g = new THREE.Group();
  g.name = name;
  const stileW = (width - winW) / 2;
  const topH = height - winY1;
  const winH = winY1 - winY0;
  const winMidY = (winY0 + winY1) / 2;

  if (winY0 > 0.01) {
    const bot = makeMesh(new THREE.BoxGeometry(width, winY0, thickness), doorMat, `${name}_KickPanel`);
    bot.position.set(0, winY0 / 2, 0);
    g.add(bot);
  }
  if (topH > 0.01) {
    const top = makeMesh(new THREE.BoxGeometry(width, topH, thickness), doorMat, `${name}_TopRail`);
    top.position.set(0, winY1 + topH / 2, 0);
    g.add(top);
  }
  if (stileW > 0.01) {
    [-width / 2 + stileW / 2, width / 2 - stileW / 2].forEach((sx, si) => {
      const st = makeMesh(new THREE.BoxGeometry(stileW, winH, thickness), doorMat, `${name}_Stile_${si}`);
      st.position.set(sx, winMidY, 0);
      g.add(st);
    });
  }
  const gl = makeMesh(new THREE.PlaneGeometry(winW, winH), glassMat, `${name}_Glass`);
  gl.position.set(0, winMidY, 0);
  gl.castShadow = false;
  g.add(gl);

  const mMat = muntinMat || doorMat;
  for (let c = 1; c < cols; c++) {
    const mx = -winW / 2 + (c / cols) * winW;
    const mv = makeMesh(new THREE.BoxGeometry(0.024, winH, thickness * 0.72), mMat, `${name}_MulV_${c}`);
    mv.position.set(mx, winMidY, 0);
    g.add(mv);
  }
  const ys = hBarYs || Array.from({ length: Math.max(0, rows - 1) }, (_, r) => winY0 + ((r + 1) / rows) * winH);
  ys.forEach((my, ri) => {
    const mh = makeMesh(new THREE.BoxGeometry(winW, 0.024, thickness * 0.72), mMat, `${name}_MulH_${ri}`);
    mh.position.set(0, my, 0);
    g.add(mh);
  });
  return g;
}

export function buildNorthWingScene({ includeLights = true } = {}) {
  const root = new THREE.Group();
  root.name = 'North_Wing_And_Sunroom';

  const H = HOUSE.ceilH;  // 2.42m
  const wT = HOUSE.wallT; // 0.12m
  const extT = HOUSE.extT; // 0.16m

  // ==================== MATERIALS ====================
  const oakTex = createParquetTexture([196, 142, 76], 112);
  oakTex.repeat.set(3.8, 5.2);

  const brickTex = createRedBrickTexture();
  const terraTex = createTerracottaTileTexture();
  const foyerTileTex = createBeigeDiagonalTileTexture();
  const foyerArtTex = createFoyerAbstractArtTexture();
  const lakeArtTex = createNordicLandscapeTexture('lake');
  const seaArtTex = createNordicLandscapeTexture('seascape');
  const villageArtTex = createNordicLandscapeTexture('village');
  const kitchenTileTex = createSlateTileTexture(60, 4, 4);
  const bathFloorTex = createMottledConcreteFloorTexture();
  const bathWallTex = createBathroomWallTileTexture();
  const darkPanelTex = createDarkPanelingTexture();
  const deckTex = createDeckPlankTexture(false);
  deckTex.repeat.set(3.4, 3.2);
  const runnerTex = createKitchenRunnerTexture();
  const yellowSidingTex = createYellowSidingTexture();
  const oakWoodTex = createWoodGrainTexture(192, 134, 72, 555);
  const walnutTex = createWoodGrainTexture(74, 50, 34, 565);
  const ceilTex = createCeilingPanelTexture();
  ceilTex.repeat.set(4.5, 4.5);

  const mats = {
    floorOak: new THREE.MeshStandardMaterial({ name: 'North_OakParquet', map: oakTex, roughness: 0.42, metalness: 0.04 }),
    floorKitchen: new THREE.MeshStandardMaterial({ name: 'Kitchen_DarkSlate', map: kitchenTileTex, roughness: 0.44, metalness: 0.05 }),
    floorBathGrey: new THREE.MeshStandardMaterial({ name: 'MainBath_ConcreteTile', map: bathFloorTex, roughness: 0.55 }),
    floorFoyerTile: new THREE.MeshStandardMaterial({ name: 'Foyer_BeigeDiagonalTile', map: foyerTileTex, roughness: 0.34 }),
    foyerAbstractArt: new THREE.MeshStandardMaterial({ name: 'Foyer_AbstractArtCanvas', map: foyerArtTex, roughness: 0.68 }),
    livingLakeArt: new THREE.MeshStandardMaterial({ name: 'Living_LakeArtCanvas', map: lakeArtTex, roughness: 0.65 }),
    livingSeaArt: new THREE.MeshStandardMaterial({ name: 'Living_SeaArtCanvas', map: seaArtTex, roughness: 0.65 }),
    livingVillageArt: new THREE.MeshStandardMaterial({ name: 'Living_VillageArtCanvas', map: villageArtTex, roughness: 0.65 }),
    floorTerra: new THREE.MeshStandardMaterial({ name: 'Sunroom_TerracottaTile', map: terraTex, roughness: 0.58 }),
    floorDeck: new THREE.MeshStandardMaterial({ name: 'Outdoor_WoodenDeck', map: deckTex, roughness: 0.78 }),
    floorLaundry: new THREE.MeshStandardMaterial({ name: 'Laundry_CharcoalFloor', color: 0x484d54, roughness: 0.65 }),
    floorLaundryLight: new THREE.MeshStandardMaterial({ name: 'Laundry_BeigeVinyl', color: 0xd6cab6, roughness: 0.6 }),
    wallWhite: new THREE.MeshStandardMaterial({ name: 'North_WallOffWhite', color: 0xebe9e3, roughness: 0.86 }),
    wallBlue: new THREE.MeshStandardMaterial({ name: 'Laundry_SlateBlueWall', color: 0x4b6d8a, roughness: 0.85 }),
    wallYellow: new THREE.MeshStandardMaterial({ name: 'Utility_ButterYellowWall', color: 0xdcb964, roughness: 0.85 }),
    wallYellowSiding: new THREE.MeshStandardMaterial({ name: 'Exterior_YellowWoodSiding', map: yellowSidingTex, roughness: 0.78 }),
    wallBrick: new THREE.MeshStandardMaterial({ name: 'Sunroom_RedBrickWall', map: brickTex, roughness: 0.86 }),
    wallDarkPanel: new THREE.MeshStandardMaterial({ name: 'Living_DarkWoodPaneling', map: darkPanelTex, roughness: 0.68 }),
    wallBathTile: new THREE.MeshStandardMaterial({ name: 'MainBath_WhiteTile', map: bathWallTex, roughness: 0.2 }),
    ceilingWhite: new THREE.MeshStandardMaterial({ name: 'North_CeilingWhite', map: ceilTex, roughness: 0.82 }),
    polyRoof: new THREE.MeshStandardMaterial({ name: 'Sunroom_PolycarbonateRoof', color: 0xf7f9fc, roughness: 0.28, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    glassClear: new THREE.MeshStandardMaterial({ name: 'Glass_Clear', color: 0xd4e6f4, roughness: 0.06, metalness: 0.14, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    glassFrosted: new THREE.MeshStandardMaterial({ name: 'Glass_Frosted', color: 0xdce8ee, roughness: 0.35, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }),
    trimWhite: new THREE.MeshStandardMaterial({ name: 'North_TrimWhite', color: 0xf4f4f0, roughness: 0.45 }),
    doorWhite: new THREE.MeshStandardMaterial({ name: 'North_DoorWhite', color: 0xf5f4f0, roughness: 0.4 }),
    darkWood: new THREE.MeshStandardMaterial({ name: 'Walnut_DarkTrim', map: walnutTex, roughness: 0.52 }),
    oakWood: new THREE.MeshStandardMaterial({ name: 'Oak_WarmWood', map: oakWoodTex, roughness: 0.45 }),
    whiteCab: new THREE.MeshStandardMaterial({ name: 'Kitchen_WhiteShaker', color: 0xf4f4f2, roughness: 0.34 }),
    glassCabGlow: new THREE.MeshStandardMaterial({ name: 'Kitchen_LitGlassCab', color: 0xfff3d8, emissive: 0xffd996, emissiveIntensity: 0.72, roughness: 0.22 }),
    counterDark: new THREE.MeshStandardMaterial({ name: 'Kitchen_DarkCounter', color: 0x26282c, roughness: 0.32, metalness: 0.08 }),
    greyGlossCab: new THREE.MeshStandardMaterial({ name: 'Bath_DarkGreyGloss', color: 0x45494e, roughness: 0.18, metalness: 0.12 }),
    nibePanel: new THREE.MeshStandardMaterial({ name: 'NIBE_ControlBand', color: 0x353940, roughness: 0.35, metalness: 0.2 }),
    nibeLedBlue: new THREE.MeshStandardMaterial({ name: 'NIBE_BlueLED', color: 0x4ea8ff, emissive: 0x2d8cff, emissiveIntensity: 2.0 }),
    pinkPlastic: new THREE.MeshStandardMaterial({ name: 'Laundry_PinkRack', color: 0xd96b96, roughness: 0.45 }),
    bucketGreen: new THREE.MeshStandardMaterial({ name: 'Laundry_GreenBucket', color: 0x4b7d5e, roughness: 0.45 }),
    greenBench: new THREE.MeshStandardMaterial({ name: 'Foyer_SwedishGreenBench', color: 0x1d5948, roughness: 0.55 }),
    brownLeather: new THREE.MeshStandardMaterial({ name: 'Living_BrownLeather', color: 0x3b2a22, roughness: 0.44, metalness: 0.06 }),
    castIron: new THREE.MeshStandardMaterial({ name: 'Stove_CastIron', color: 0x1e2024, roughness: 0.58, metalness: 0.55 }),
    chrome: new THREE.MeshStandardMaterial({ name: 'North_Chrome', color: 0xd8dce0, roughness: 0.2, metalness: 0.88 }),
    stainless: new THREE.MeshStandardMaterial({ name: 'Stainless_Steel', color: 0xc2c8ce, roughness: 0.28, metalness: 0.8 }),
    brass: new THREE.MeshStandardMaterial({ name: 'Crystal_Brass', color: 0xd4b259, roughness: 0.24, metalness: 0.85 }),
    crystal: new THREE.MeshStandardMaterial({ name: 'Chandelier_Crystal', color: 0xfffaf0, emissive: 0xffe4ad, emissiveIntensity: 0.85, roughness: 0.1, transparent: true, opacity: 0.85 }),
    redCloth: new THREE.MeshStandardMaterial({ name: 'Christmas_RedTablecloth', color: 0xa81c28, roughness: 0.85 }),
    pineGreen: new THREE.MeshStandardMaterial({ name: 'Christmas_TreePine', color: 0x1e4a2b, roughness: 0.86 }),
    treeTinsel: new THREE.MeshStandardMaterial({ name: 'Tree_SilverTinsel', color: 0xe6ecf2, emissive: 0xffe8b0, emissiveIntensity: 0.35, roughness: 0.3, metalness: 0.7 }),
    greyRug: new THREE.MeshStandardMaterial({ name: 'Living_GreyRug', color: 0x555961, roughness: 0.94 }),
    hallRug: new THREE.MeshStandardMaterial({ name: 'Foyer_PaleGreyRug', color: 0xbac0c6, roughness: 0.92 }),
    kitchenRug: new THREE.MeshStandardMaterial({ name: 'Kitchen_StripedRug', map: runnerTex, roughness: 0.92 }),
    porcelain: new THREE.MeshStandardMaterial({ name: 'North_Porcelain', color: 0xf8f8f6, roughness: 0.16 }),
    tvScreen: new THREE.MeshStandardMaterial({ name: 'Living_TVScreen', color: 0x101318, roughness: 0.12, metalness: 0.25 }),
    mirror: new THREE.MeshStandardMaterial({ name: 'North_Mirror', color: 0xdbe4ed, roughness: 0.06, metalness: 0.92 }),
    lampGlow: new THREE.MeshStandardMaterial({ name: 'North_WarmGlow', color: 0xfff6dc, emissive: 0xffd27a, emissiveIntensity: 1.5, roughness: 0.28 }),
    fireExRed: new THREE.MeshStandardMaterial({ name: 'Fire_ExtinguisherRed', color: 0xc92020, roughness: 0.32, metalness: 0.2 }),
    bagYellow: new THREE.MeshStandardMaterial({ name: 'ShoppingBag_Yellow', color: 0xe2c428, roughness: 0.72 }),
    firewood: new THREE.MeshStandardMaterial({ name: 'Split_Firewood', color: 0xb88b58, roughness: 0.88 }),
    curtainDark: new THREE.MeshStandardMaterial({ name: 'Living_FloralValance', color: 0x3b3536, roughness: 0.86 }),
    curtainGreySheer: new THREE.MeshStandardMaterial({ name: 'Kitchen_GreySheer', color: 0x9ea3aa, roughness: 0.85, transparent: true, opacity: 0.72 }),
    viewEast: new THREE.MeshStandardMaterial({ name: 'North_ViewEast', color: 0xd6e8f4, roughness: 0.06, metalness: 0.14, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
    viewWest: new THREE.MeshStandardMaterial({ name: 'North_ViewWest', color: 0xd6e8f4, roughness: 0.06, metalness: 0.14, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide }),
    plantGreen: new THREE.MeshStandardMaterial({ name: 'North_PlantGreen', color: 0x356936, roughness: 0.78 }),
  };

  const archGroup = new THREE.Group();
  archGroup.name = 'NorthWing_Architecture';
  root.add(archGroup);

  const ceilingGroup = new THREE.Group();
  ceilingGroup.name = 'NorthWing_Ceilings';
  archGroup.add(ceilingGroup);

  const furnGroup = new THREE.Group();
  furnGroup.name = 'NorthWing_Furniture';
  root.add(furnGroup);

  const wallsExterior = { north: null, east: null, west: null, sunroomGlass: null };
  const clutterItems = [];
  const doors = [];
  function tagClutter(o) {
    o.userData.isClutter = true;
    clutterItems.push(o);
    return o;
  }

  // ==================== 1. FLOORS & OUTDOOR DECK ====================
  {
    const floors = new THREE.Group();
    floors.name = 'NorthWing_Floors';
    const fT = 0.38;

    // Main North Wing structural sub-slab extending cleanly down into -0.35 m foundation grade
    const subMain = makeMesh(
      new THREE.BoxGeometry(HOUSE.xMax - HOUSE.xMin + extT * 2, fT, Math.abs(NORTH.zKitN - NORTH.zSeam) + extT),
      mats.darkWood,
      'NorthWing_SubFloor'
    );
    subMain.position.set((HOUSE.xMin + HOUSE.xMax) / 2, -fT / 2 - 0.005, (NORTH.zKitN + NORTH.zSeam) / 2 - extT / 2);
    subMain.castShadow = false;
    floors.add(subMain);

    // Yellow Utility Corridor sub-slab
    const subUtil = makeMesh(
      new THREE.BoxGeometry(NORTH.xUtilE - NORTH.xUtilW + extT * 2, fT, Math.abs(NORTH.zUtilN - NORTH.zKitN) + extT),
      mats.darkWood,
      'Utility_SubFloor'
    );
    subUtil.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, -fT / 2 - 0.005, (NORTH.zUtilN + NORTH.zKitN) / 2 - extT / 2);
    subUtil.castShadow = false;
    floors.add(subUtil);

    // Sunroom Conservatory sub-slab (solid down to -0.38 m lawn grade!)
    const subSun = makeMesh(
      new THREE.BoxGeometry(HOUSE.xMin - NORTH.xSunW + extT, fT, Math.abs(NORTH.zKitN - NORTH.zSunS) + extT),
      mats.darkWood,
      'Sunroom_SubFloor'
    );
    subSun.position.set((NORTH.xSunW + HOUSE.xMin) / 2 - extT / 2, -fT / 2 - 0.005, (NORTH.zKitN + NORTH.zSunS) / 2);
    subSun.castShadow = false;
    floors.add(subSun);

    function addFloorPlane(x0, x1, z0, z1, material, name, y = 0.002) {
      const p = makeMesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), material, name);
      p.rotation.x = -Math.PI / 2;
      p.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
      p.castShadow = false;
      floors.add(p);
    }

    // Living Room & Formal Dining (4.48 x 5.89 m warm oak parquet!)
    addFloorPlane(HOUSE.xMin, HOUSE.spineX, NORTH.zLivingN, NORTH.zSeam, mats.floorOak, 'Floor_LivingRoom');
    // North Corridor (exact 111 cm clear!) & West Foyer (oak parquet)
    const foyerTileX = HOUSE.xMax - 0.90; // 3.38 (90 cm beige entry tile strip)
    addFloorPlane(HOUSE.spineX, NORTH.xCorridorE, NORTH.zFoyerN, NORTH.zSeam + 0.14, mats.floorOak, 'Floor_NorthCorridor');
    addFloorPlane(NORTH.xCorridorE, foyerTileX, NORTH.zFoyerN, NORTH.zBathN, mats.floorOak, 'Floor_FoyerOak');
    // Front Door Vestibule (45-deg diagonal warm beige ceramic tiles + brass threshold strip!)
    addFloorPlane(foyerTileX, HOUSE.xMax, NORTH.zFoyerN, NORTH.zBathN, mats.floorFoyerTile, 'Floor_FoyerBeigeTile');
    const foyerThresh = makeMesh(new THREE.BoxGeometry(0.04, 0.008, NORTH.zBathN - NORTH.zFoyerN - 0.10), mats.brass, 'Foyer_BrassThreshold');
    foyerThresh.position.set(foyerTileX, 0.005, (NORTH.zFoyerN + NORTH.zBathN) / 2);
    foyerThresh.castShadow = false;
    floors.add(foyerThresh);
    // Main Bathroom (matte grey concrete tiles)
    addFloorPlane(NORTH.xCorridorE, HOUSE.xMax, NORTH.zBathN, NORTH.zSeam, mats.floorBathGrey, 'Floor_MainBathroom');
    // Modern White Kitchen (dark matte slate tiles, 4.26 x 3.60 m!)
    addFloorPlane(HOUSE.spineX, HOUSE.xMax, NORTH.zKitN, NORTH.zFoyerN, mats.floorKitchen, 'Floor_Kitchen');
    // Blue Laundry Room (4.48 x 2.35 m: charcoal East mudroom half + pale beige West wet laundry zone!)
    const launMidX = (HOUSE.xMin + HOUSE.spineX) / 2;
    addFloorPlane(launMidX, HOUSE.spineX, NORTH.zKitN, NORTH.zLivingN, mats.floorLaundry, 'Floor_LaundryEast');
    addFloorPlane(HOUSE.xMin, launMidX, NORTH.zKitN, NORTH.zLivingN, mats.floorLaundryLight, 'Floor_LaundryWest');
    // Warm oak wooden thresholds at Kitchen->Laundry & Laundry->Utility doorways
    const klThresh = makeMesh(new THREE.BoxGeometry(0.14, 0.012, 0.85), mats.oakWood, 'Laundry_KitchenOakThreshold');
    klThresh.position.set(HOUSE.spineX, 0.006, -6.635);
    klThresh.castShadow = false;
    floors.add(klThresh);
    const luThresh = makeMesh(new THREE.BoxGeometry(0.80, 0.012, 0.14), mats.oakWood, 'Laundry_UtilityOakThreshold');
    luThresh.position.set(-0.54, 0.006, NORTH.zKitN);
    luThresh.castShadow = false;
    floors.add(luThresh);
    // Yellow Utility Corridor (6.80 x 1.80 m: charcoal East entry + warm oak West storage!)
    const utilMidX = -2.45;
    addFloorPlane(utilMidX, NORTH.xUtilE, NORTH.zUtilN, NORTH.zKitN, mats.floorLaundry, 'Floor_UtilityEast');
    addFloorPlane(NORTH.xUtilW, utilMidX, NORTH.zUtilN, NORTH.zKitN, mats.floorOak, 'Floor_UtilityWest');
    // Black doormat inside East exterior back door + dark-grey doormat inside Sunroom 6-pane glass door
    const uMatE = makeMesh(new THREE.BoxGeometry(0.52, 0.01, 0.68), mats.castIron, 'Utility_EastDoormat');
    uMatE.position.set(NORTH.xUtilE - 0.30, 0.007, -9.18);
    uMatE.castShadow = false;
    floors.add(uMatE);
    const uMatSun = makeMesh(new THREE.BoxGeometry(0.84, 0.01, 0.54), mats.floorLaundry, 'Utility_SunroomDoormat');
    uMatSun.position.set(-5.84, 0.007, NORTH.zKitN - 0.52);
    uMatSun.castShadow = false;
    floors.add(uMatSun);
    // Brick Sunroom Conservatory (5.05 x 3.85 m diagonal 30x30 cm terracotta tiles!)
    addFloorPlane(NORTH.xSunW, HOUSE.xMin - extT, NORTH.zKitN, NORTH.zSunS, mats.floorTerra, 'Floor_SunroomTerracotta');

    // Outdoor Wooden Garden Deck right outside Sunroom & Living Room patio door (5.05 x 4.66 m, 33 cm tall above West lawn!)
    const deck = makeMesh(
      new THREE.BoxGeometry((HOUSE.xMin - extT) - NORTH.xSunW, 0.34, NORTH.zDeckS - NORTH.zSunS),
      mats.floorDeck,
      'Outdoor_Wooden_GardenDeck'
    );
    deck.position.set((NORTH.xSunW + (HOUSE.xMin - extT)) / 2, -0.19, (NORTH.zSunS + NORTH.zDeckS) / 2);
    deck.castShadow = false;
    floors.add(deck);

    archGroup.add(floors);
  }

  // ==================== 2. WALLS, WINDOWS & EXTERIOR FACADES ====================
  // 2a. East Exterior Wall (X = +4.28, Z: -8.06 .. +0.57): Bath Window + Front Door + Kitchen Window!
  {
    const g = new THREE.Group();
    g.name = 'NorthWall_East_Exterior';
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMax + extT / 2,
      start: NORTH.zKitN - extT,
      end: NORTH.zSeam + 0.02,
      height: H,
      thickness: extT,
      openings: [
        { s0: -6.71, s1: -5.31, y0: 0.82, y1: 2.06 }, // Kitchen Window (centered at Z = -6.01)
        { s0: -3.44, s1: -2.44, y0: 0.00, y1: 2.08 }, // White Front Entry Door (centered at Z = -2.94)
        { s0: -0.58, s1: 0.26, y0: 0.88, y1: 2.04 },  // Main Bathroom Frosted Window (centered at Z = -0.16)
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthExt_East',
    }));

    function normalizeTileGroupUVs(group, axis, unitW = 2.65, unitH = 2.40) {
      group.traverse((child) => {
        if (!child.isMesh || !child.geometry?.parameters) return;
        const p = child.geometry.parameters;
        const span = axis === 'z' ? p.depth : p.width;
        const h = p.height;
        const uv = child.geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) {
          uv.setXY(i, uv.getX(i) * (span / unitW), uv.getY(i) * (h / unitH));
        }
        uv.needsUpdate = true;
      });
      return group;
    }

    // Main Bathroom Frosted Window (Z = -0.58 .. +0.26, center = -0.16)
    g.add(normalizeTileGroupUVs(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMax - 0.006,
      start: NORTH.zBathN + wT / 2,
      end: NORTH.zSeam - 0.005,
      height: H,
      thickness: 0.01,
      openings: [{ s0: -0.58, s1: 0.26, y0: 0.88, y1: 2.04 }],
      material: mats.wallBathTile,
      namePrefix: 'MainBath_TileE',
    }), 'z'));
    const mbWinX = HOUSE.xMax + extT / 2;
    const mbWinZ = -0.16;
    const bathGlass = makeMesh(new THREE.PlaneGeometry(0.80, 1.10), mats.glassFrosted, 'MainBath_WinGlass');
    bathGlass.rotation.y = -Math.PI / 2;
    bathGlass.position.set(mbWinX, 1.46, mbWinZ);
    bathGlass.castShadow = false;
    g.add(bathGlass);
    const mbWinMulH = makeMesh(new THREE.BoxGeometry(0.052, 0.026, 0.82), mats.darkWood, 'MainBath_WinMulH');
    mbWinMulH.position.set(mbWinX, 1.46, mbWinZ);
    g.add(mbWinMulH);
    const mbWinMulV = makeMesh(new THREE.BoxGeometry(0.052, 1.12, 0.026), mats.darkWood, 'MainBath_WinMulV');
    mbWinMulV.position.set(mbWinX, 1.46, mbWinZ);
    g.add(mbWinMulV);
    const mbBlind = makeMesh(new THREE.BoxGeometry(0.025, 0.50, 0.84), mats.greyGlossCab, 'MainBath_RollerBlind');
    mbBlind.position.set(HOUSE.xMax - 0.02, 1.78, mbWinZ);
    g.add(mbBlind);
    const mbBlindBar = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.84, 8), mats.chrome, 'MainBath_BlindBar');
    mbBlindBar.rotation.x = Math.PI / 2;
    mbBlindBar.position.set(HOUSE.xMax - 0.02, 1.53, mbWinZ);
    g.add(mbBlindBar);
    const mbSill = makeMesh(new THREE.BoxGeometry(0.18, 0.03, 0.88), mats.porcelain, 'MainBath_WinSill');
    mbSill.position.set(HOUSE.xMax + 0.01, 0.87, mbWinZ);
    g.add(mbSill);
    const tealightMat = new THREE.MeshStandardMaterial({ color: 0x7a3468, roughness: 0.25 });
    [-0.31, -0.11, 0.11, 0.31].forEach((dz, ti) => {
      const tl = makeMesh(new THREE.CylinderGeometry(0.028, 0.022, 0.04, 12), tealightMat, `MainBath_Tealight_${ti}`);
      tl.position.set(HOUSE.xMax - 0.04, 0.905, mbWinZ + dz);
      g.add(tl);
    });
    const mbFlower = makeMesh(new THREE.DodecahedronGeometry(0.075, 1), mats.redCloth, 'MainBath_WinFlower');
    mbFlower.scale.set(0.35, 1.0, 1.0);
    mbFlower.position.set(HOUSE.xMax - 0.02, 1.24, mbWinZ + 0.06);
    g.add(mbFlower);
    const bathRad = makeMesh(new THREE.BoxGeometry(0.07, 0.56, 0.62), mats.whiteCab, 'MainBath_Radiator');
    bathRad.position.set(HOUSE.xMax - 0.05, 0.46, mbWinZ);
    g.add(bathRad);

    // Crisp white 3-sided door jamb frame sealing Front Entry Door opening cleanly across full 25 cm wall
    const fDoorZ = -2.94;
    const fJambTop = makeMesh(new THREE.BoxGeometry(extT + 0.01, 0.04, 1.02), mats.trimWhite, 'FrontDoor_JambTop');
    fJambTop.position.set(HOUSE.xMax + extT / 2, 2.065, fDoorZ);
    const fJambN = makeMesh(new THREE.BoxGeometry(extT + 0.01, 2.08, 0.035), mats.trimWhite, 'FrontDoor_JambN');
    fJambN.position.set(HOUSE.xMax + extT / 2, 1.04, fDoorZ - 0.49);
    const fJambS = makeMesh(new THREE.BoxGeometry(extT + 0.01, 2.08, 0.035), mats.trimWhite, 'FrontDoor_JambS');
    fJambS.position.set(HOUSE.xMax + extT / 2, 1.04, fDoorZ + 0.49);
    g.add(fJambTop, fJambN, fJambS);

    // White Front Entry Door centered at Z = -2.94
    const fDoorPivot = new THREE.Group();
    fDoorPivot.name = 'Front_Entry_Door_Pivot';
    fDoorPivot.position.set(HOUSE.xMax + extT / 2, 0, fDoorZ + 0.48);
    const fDoor = buildGlazedDoor({
      width: 0.96, height: 2.06, thickness: 0.06,
      winW: 0.50, winY0: 1.20, winY1: 1.88,
      doorMat: mats.doorWhite, glassMat: mats.glassFrosted, muntinMat: mats.trimWhite,
      cols: 2, rows: 3, name: 'Front_Entry_Door',
    });
    fDoor.rotation.y = Math.PI / 2;
    fDoor.position.set(0, 0, -0.48);
    fDoorPivot.add(fDoor);
    [-0.055, 0.055].forEach((hx, hi) => {
      const hdl = makeMesh(new THREE.BoxGeometry(0.06, 0.022, 0.12), mats.chrome, `FrontDoor_Handle_${hi}`);
      hdl.position.set(hx, 1.00, -0.84);
      const lock = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.025, 12), mats.chrome, `FrontDoor_Deadbolt_${hi}`);
      lock.rotation.z = Math.PI / 2;
      lock.position.set(hx * 0.72, 1.12, -0.86);
      fDoorPivot.add(hdl, lock);
    });
    g.add(fDoorPivot);
    doors.push({
      id: 'Front_Entry_Door', label: 'Ytterdörr',
      pivot: fDoorPivot, type: 'hinge',
      closedVal: 0, openVal: 1.48, isOpen: false, center: [HOUSE.xMax + extT / 2, 1.0, fDoorZ],
    });
    const doormatE = makeMesh(new THREE.BoxGeometry(0.54, 0.01, 0.84), mats.castIron, 'Front_Doormat_East');
    doormatE.position.set(HOUSE.xMax - 0.34, 0.008, fDoorZ);
    doormatE.castShadow = false;
    g.add(doormatE);
    const doormatN = makeMesh(new THREE.BoxGeometry(0.62, 0.01, 0.44), mats.castIron, 'Front_Doormat_North');
    doormatN.position.set(HOUSE.xMax - 0.56, 0.008, NORTH.zFoyerN + 0.30);
    doormatN.castShadow = false;
    g.add(doormatN);

    // Kitchen East Twin-Bay Window (Z = -6.71 .. -5.31, center = -6.01)
    const kWinX = HOUSE.xMax + extT / 2;
    const kWinZ = -6.01;
    const kWinFrame = makeMesh(new THREE.BoxGeometry(0.24, 0.045, 1.46), mats.trimWhite, 'Kitchen_WinSill');
    kWinFrame.position.set(HOUSE.xMax + 0.03, 0.82, kWinZ);
    g.add(kWinFrame);
    const kGlass = makeMesh(new THREE.PlaneGeometry(1.36, 1.20), mats.viewEast, 'Kitchen_WinGlass');
    kGlass.rotation.y = -Math.PI / 2;
    kGlass.position.set(kWinX, 1.44, kWinZ);
    kGlass.castShadow = false;
    g.add(kGlass);
    const kWinMulV = makeMesh(new THREE.BoxGeometry(0.14, 1.24, 0.078), mats.darkWood, 'Kitchen_WinMulV');
    kWinMulV.position.set(kWinX, 1.44, kWinZ);
    g.add(kWinMulV);
    const kWinHead = makeMesh(new THREE.BoxGeometry(0.14, 0.055, 1.40), mats.darkWood, 'Kitchen_WinHead');
    kWinHead.position.set(kWinX, 2.035, kWinZ);
    g.add(kWinHead);
    [kWinZ - 0.675, kWinZ + 0.675].forEach((kz, ki) => {
      const kSide = makeMesh(new THREE.BoxGeometry(0.14, 1.24, 0.05), mats.darkWood, `Kitchen_WinSide_${ki}`);
      kSide.position.set(kWinX, 1.44, kz);
      g.add(kSide);
    });
    [kWinZ - 0.36, kWinZ + 0.36].forEach((bz, bi) => {
      const kmV = makeMesh(new THREE.BoxGeometry(0.052, 1.18, 0.026), mats.darkWood, `Kitchen_BayMulV_${bi}`);
      kmV.position.set(kWinX, 1.44, bz);
      const kmH = makeMesh(new THREE.BoxGeometry(0.052, 0.026, 0.62), mats.darkWood, `Kitchen_BayMulH_${bi}`);
      kmH.position.set(kWinX, 1.44, bz);
      g.add(kmV, kmH);
    });
    const kRod = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 2.06, 10), mats.castIron, 'Kitchen_CurtainRod');
    kRod.rotation.x = Math.PI / 2;
    kRod.position.set(HOUSE.xMax - 0.12, 2.16, kWinZ);
    g.add(kRod);
    [kWinZ - 0.85, kWinZ + 0.85].forEach((cz, i) => {
      const c = makeMesh(new THREE.BoxGeometry(0.045, 2.02, 0.28), mats.curtainGreySheer, `Kitchen_Curtain_${i}`);
      c.position.set(HOUSE.xMax - 0.13, 1.15, cz);
      g.add(c);
    });
    const kPlantPot = makeMesh(new THREE.CylinderGeometry(0.055, 0.042, 0.09, 12), mats.fireExRed, 'Kitchen_WinPot_N');
    kPlantPot.position.set(HOUSE.xMax - 0.05, 0.89, kWinZ - 0.53);
    g.add(kPlantPot);
    const kPlantFol = makeMesh(new THREE.DodecahedronGeometry(0.085, 1), mats.plantGreen, 'Kitchen_WinPlant_N');
    kPlantFol.position.set(HOUSE.xMax - 0.05, 0.99, kWinZ - 0.53);
    g.add(kPlantFol);
    [kWinZ - 0.31, kWinZ - 0.19].forEach((cz, i) => {
      const cs = makeMesh(new THREE.CylinderGeometry(0.008, 0.02, 0.18 + i * 0.04, 8), mats.chrome, `Kitchen_WinCandle_${i}`);
      cs.position.set(HOUSE.xMax - 0.05, 0.93 + i * 0.02, cz);
      g.add(cs);
    });
    const kPoinPot = makeMesh(new THREE.CylinderGeometry(0.055, 0.042, 0.09, 12), mats.fireExRed, 'Kitchen_PoinsettiaPot');
    kPoinPot.position.set(HOUSE.xMax - 0.05, 0.89, kWinZ + 0.29);
    g.add(kPoinPot);
    const kPoinFlower = makeMesh(new THREE.DodecahedronGeometry(0.08, 1), mats.redCloth, 'Kitchen_Poinsettia');
    kPoinFlower.position.set(HOUSE.xMax - 0.05, 0.99, kWinZ + 0.29);
    g.add(kPoinFlower);
    const kStar = makeMesh(new THREE.OctahedronGeometry(0.18, 0), mats.lampGlow, 'Kitchen_AdventStar');
    kStar.scale.set(0.28, 1.0, 1.0);
    kStar.position.set(HOUSE.xMax - 0.07, 1.24, kWinZ + 0.53);
    g.add(kStar);

    // Yellow Utility Corridor East Exterior Side/Back Door (X = +0.55, Z: -9.60..-8.76, center = -9.18!)
    const uBackZ0 = -9.60, uBackZ1 = -8.76, uBackZ = -9.18;
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: NORTH.xUtilE + extT / 2,
      start: NORTH.zUtilN - extT,
      end: NORTH.zKitN,
      height: H,
      thickness: extT,
      openings: [{ s0: uBackZ0, s1: uBackZ1, y0: 0, y1: 2.06 }],
      material: mats.wallYellow,
      namePrefix: 'Utility_EastExtWall',
    }));
    addDarkCasing(g, { axis: 'z', fixedPos: NORTH.xUtilE + 0.02, s0: uBackZ0, s1: uBackZ1, height: 2.06, depth: 0.06, mat: mats.darkWood, name: 'Utility_BackDoorCasing' });
    const utilBackPivot = new THREE.Group();
    utilBackPivot.name = 'Utility_BackDoor_Pivot';
    utilBackPivot.position.set(NORTH.xUtilE + extT / 2, 0, uBackZ1 - 0.005);
    const utilBackDoor = buildGlazedDoor({
      width: 0.83, height: 2.04, thickness: 0.06,
      winW: 0.48, winY0: 1.01, winY1: 1.87,
      doorMat: mats.darkWood, glassMat: mats.glassClear, muntinMat: mats.darkWood,
      cols: 1, rows: 1, name: 'Utility_BackDoor',
    });
    utilBackDoor.rotation.y = Math.PI / 2;
    utilBackDoor.position.set(0, 0, -0.415);
    utilBackPivot.add(utilBackDoor);
    [-0.055, 0.055].forEach((hx, hi) => {
      const hdl = makeMesh(new THREE.BoxGeometry(0.06, 0.02, 0.11), mats.chrome, `Utility_BackDoorHandle_${hi}`);
      hdl.position.set(hx, 1.00, -0.735);
      const lock = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.025, 10), mats.chrome, `Utility_BackDoorLock_${hi}`);
      lock.rotation.z = Math.PI / 2;
      lock.position.set(hx * 0.72, 1.12, -0.755);
      utilBackPivot.add(hdl, lock);
    });
    g.add(utilBackPivot);
    doors.push({
      id: 'Utility_BackDoor', label: 'Groventrédörr',
      pivot: utilBackPivot, type: 'hinge',
      closedVal: 0, openVal: -1.48, isOpen: false, center: [NORTH.xUtilE + extT / 2, 1.0, uBackZ],
    });

    // SE Yellow Wall Strip (South of Back Door, Z: -8.72 .. -8.06)
    const uSeZ = -8.40;
    const uHookRail = makeMesh(new THREE.BoxGeometry(0.024, 0.07, 0.46), mats.darkWood, 'Utility_SE_HookRail');
    uHookRail.position.set(NORTH.xUtilE - 0.014, 1.56, uSeZ);
    g.add(uHookRail);
    const uRecBag = makeMesh(new THREE.ConeGeometry(0.11, 0.34, 10), mats.glassFrosted, 'Utility_SE_RecyclingBag');
    uRecBag.scale.set(0.55, 1.0, 0.95);
    uRecBag.position.set(NORTH.xUtilE - 0.08, 1.34, uSeZ - 0.16);
    tagClutter(uRecBag);
    g.add(uRecBag);
    const uJacket = makeMesh(new THREE.BoxGeometry(0.12, 0.62, 0.18), new THREE.MeshStandardMaterial({ color: 0x26354d, roughness: 0.85 }), 'Utility_SE_OutdoorJacket');
    uJacket.position.set(NORTH.xUtilE - 0.07, 1.20, uSeZ - 0.04);
    tagClutter(uJacket);
    g.add(uJacket);
    const beaterLoop = makeMesh(new THREE.TorusGeometry(0.085, 0.012, 8, 16), mats.oakWood, 'Utility_RugBeaterLoop');
    beaterLoop.rotation.y = Math.PI / 2;
    beaterLoop.scale.set(0.85, 1.35, 1.0);
    beaterLoop.position.set(NORTH.xUtilE - 0.025, 1.38, uSeZ + 0.10);
    tagClutter(beaterLoop);
    g.add(beaterLoop);
    const beaterStem = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.48, 8), mats.oakWood, 'Utility_RugBeaterStem');
    beaterStem.position.set(NORTH.xUtilE - 0.025, 1.02, uSeZ + 0.10);
    tagClutter(beaterStem);
    g.add(beaterStem);
    const sePole = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, 1.32, 8), mats.castIron, 'Utility_SE_CornerPole');
    sePole.position.set(NORTH.xUtilE - 0.04, 0.66, uSeZ + 0.24);
    tagClutter(sePole);
    g.add(sePole);
    const redCrate = makeMesh(new THREE.BoxGeometry(0.22, 0.16, 0.36), new THREE.MeshStandardMaterial({ color: 0x8a1e24, roughness: 0.52 }), 'Utility_SE_RedBottleCrate');
    redCrate.position.set(NORTH.xUtilE - 0.13, 0.08, uSeZ + 0.02);
    tagClutter(redCrate);
    g.add(redCrate);

    wallsExterior.east = g;
    archGroup.add(g);
  }

  // 2b. West Exterior Wall of Main House (X = -4.58, Z: -7.81 .. +0.57):
  // Blue Laundry Window (-7.11..-6.16) + Living Patio Door (-3.82..-2.97) + 2 Large Living Panoramic Windows (-2.90..-0.54)!
  {
    const g = new THREE.Group();
    g.name = 'NorthWall_West_Exterior';
    const lwZ0 = -7.11, lwZ1 = -6.16, lwMidZ = -6.635;
    const patZ0 = -3.82, patZ1 = -2.97, patMidZ = -3.395;
    const panZ0 = -2.90, panZ1 = -0.54, panMidZ = -1.72;
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin - extT / 2,
      start: NORTH.zKitN,
      end: NORTH.zSeam + 0.02,
      height: H,
      thickness: extT,
      openings: [
        { s0: lwZ0, s1: lwZ1, y0: 0.88, y1: 2.02 },   // Blue Laundry Window looking into Sunroom!
        { s0: patZ0, s1: patZ1, y0: 0.00, y1: 2.06 }, // Living Room Glass Patio Door onto Deck (just S of Sunroom!)
        { s0: panZ0, s1: panZ1, y0: 0.78, y1: 2.06 }, // Two Large Square Living Room Panoramic Windows!
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthExt_West',
    }));

    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin + 0.006,
      start: NORTH.zKitN + wT / 2,
      end: NORTH.zLivingN - wT / 2,
      height: H,
      thickness: 0.01,
      openings: [{ s0: lwZ0, s1: lwZ1, y0: 0.88, y1: 2.02 }],
      material: mats.wallBlue,
      namePrefix: 'Laundry_BlueLinerW',
    }));

    const xSunSiding = HOUSE.xMin - extT - 0.022;
    function addSunYellowPatch(z0, z1, y0, y1, name) {
      const len = z1 - z0;
      const ph = y1 - y0;
      const geo = new THREE.BoxGeometry(0.012, ph, len);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * (len / 1.55), uv.getY(i) * (ph / 2.4));
      }
      const m = makeMesh(geo, mats.wallYellowSiding, name);
      m.position.set(xSunSiding, (y0 + y1) / 2, (z0 + z1) / 2);
      g.add(m);
    }
    addSunYellowPatch(NORTH.zKitN, lwZ0, 0.00, H, 'Sunroom_YellowSiding_N');
    addSunYellowPatch(lwZ1, NORTH.zSunS, 0.00, H, 'Sunroom_YellowSiding_S');
    addSunYellowPatch(lwZ0, lwZ1, 0.00, 0.88, 'Sunroom_YellowSiding_Low');
    addSunYellowPatch(lwZ0, lwZ1, 2.02, H, 'Sunroom_YellowSiding_Head');

    const lwTrim = 0.095;
    const lwW = lwZ1 - lwZ0;
    const lwH = 1.14;
    const lwMidY = (0.88 + 2.02) / 2;
    const lwX = xSunSiding - 0.014;
    const lwTop = makeMesh(new THREE.BoxGeometry(0.024, lwTrim, lwW + lwTrim * 2), mats.trimWhite, 'Sunroom_LaundryWinTrim_Top');
    lwTop.position.set(lwX, 2.02 + lwTrim / 2, lwMidZ);
    g.add(lwTop);
    const lwBot = makeMesh(new THREE.BoxGeometry(0.028, 0.04, lwW + lwTrim * 2), mats.trimWhite, 'Sunroom_LaundryWinTrim_Bot');
    lwBot.position.set(lwX, 0.86, lwMidZ);
    g.add(lwBot);
    [lwZ0 - lwTrim / 2, lwZ1 + lwTrim / 2].forEach((tz, ti) => {
      const side = makeMesh(new THREE.BoxGeometry(0.024, lwH + lwTrim, lwTrim), mats.trimWhite, `Sunroom_LaundryWinTrim_Side_${ti}`);
      side.position.set(lwX, lwMidY + lwTrim / 2 - 0.02, tz);
      g.add(side);
    });
    const lwSill = makeMesh(new THREE.BoxGeometry(0.09, 0.018, lwW + 0.04), mats.castIron, 'Sunroom_LaundryDripSill');
    lwSill.position.set(xSunSiding - 0.02, 0.885, lwMidZ);
    g.add(lwSill);

    const eastSoffit = makeMesh(new THREE.BoxGeometry(0.49, 0.22, NORTH.zSunS - NORTH.zKitN), mats.trimWhite, 'Sunroom_EastWhiteEaveSoffit');
    eastSoffit.position.set(xSunSiding - 0.245, H - 0.02, (NORTH.zKitN + NORTH.zSunS) / 2);
    g.add(eastSoffit);

    // Panoramic Living Room 2-Bay Window
    const livWinX = HOUSE.xMin - extT / 2;
    const panGlass = makeMesh(new THREE.PlaneGeometry(2.34, 1.24), mats.glassClear, 'Living_PanoramicGlass');
    panGlass.rotation.y = Math.PI / 2;
    panGlass.position.set(livWinX, 1.42, panMidZ);
    panGlass.castShadow = false;
    g.add(panGlass);

    const mulMid = makeMesh(new THREE.BoxGeometry(0.16, 1.28, 0.085), mats.darkWood, 'Living_WinMullion_Mid');
    mulMid.position.set(livWinX, 1.42, panMidZ);
    g.add(mulMid);
    [panMidZ - 0.59, panMidZ + 0.59].forEach((mz, mi) => {
      const mV = makeMesh(new THREE.BoxGeometry(0.052, 1.24, 0.026), mats.darkWood, `Living_SprojsV_${mi}`);
      mV.position.set(livWinX, 1.42, mz);
      g.add(mV);
      [1.20, 1.64].forEach((my, yi) => {
        const mH = makeMesh(new THREE.BoxGeometry(0.052, 0.026, 1.12), mats.darkWood, `Living_SprojsH_${mi}_${yi}`);
        mH.position.set(livWinX, my, mz);
        g.add(mH);
      });
    });

    const panBench = makeMesh(new THREE.BoxGeometry(0.32, 0.045, 2.46), mats.darkWood, 'Living_WindowBench');
    panBench.position.set(HOUSE.xMin + 0.10, 0.78, panMidZ);
    g.add(panBench);
    const panRadBox = makeMesh(new THREE.BoxGeometry(0.20, 0.46, 2.38), mats.floorLaundryLight, 'Living_WindowRadiatorBox');
    panRadBox.position.set(HOUSE.xMin + 0.10, 0.52, panMidZ);
    g.add(panRadBox);
    const panRod = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 3.62, 10), mats.darkWood, 'Living_ValanceRod');
    panRod.rotation.x = Math.PI / 2;
    panRod.position.set(HOUSE.xMin + 0.10, 2.22, panMidZ - 0.45);
    g.add(panRod);
    const panValance = makeMesh(new THREE.BoxGeometry(0.04, 0.34, 3.44), mats.curtainDark, 'Living_FloralValance');
    panValance.position.set(HOUSE.xMin + 0.10, 2.04, panMidZ - 0.45);
    g.add(panValance);

    const redCandMat = new THREE.MeshStandardMaterial({ color: 0x8a242c, roughness: 0.55 });
    [[panMidZ + 0.58, redCandMat], [panMidZ - 0.58, mats.brass]].forEach(([cz, cMat], ci) => {
      const cand = new THREE.Group();
      cand.name = `Living_AdventCandelabra_${ci}`;
      cand.position.set(HOUSE.xMin + 0.10, 0.81, cz);
      const base = makeMesh(new THREE.BoxGeometry(0.05, 0.03, 0.34), cMat, `CBase_${ci}`);
      base.position.y = 0.015;
      cand.add(base);
      for (let k = -3; k <= 3; k++) {
        const ch = 0.32 - Math.abs(k) * 0.048;
        const stick = makeMesh(new THREE.CylinderGeometry(0.007, 0.008, ch, 8), mats.doorWhite, `CStick_${ci}_${k}`);
        stick.position.set(0, ch / 2 + 0.02, k * 0.045);
        cand.add(stick);
        const flame = makeMesh(new THREE.SphereGeometry(0.014, 8, 6), mats.lampGlow, `CFlame_${ci}_${k}`);
        flame.position.set(0, ch + 0.032, k * 0.045);
        cand.add(flame);
      }
      g.add(cand);
    });
    [panMidZ + 1.04, panMidZ + 0.08, panMidZ - 1.02].forEach((pz, pi) => {
      const pot = makeMesh(new THREE.CylinderGeometry(0.055, 0.042, 0.10, 10), mats.darkWood, `LivWin_Pot_${pi}`);
      pot.position.set(HOUSE.xMin + 0.11, 0.855, pz);
      g.add(pot);
      const fol = makeMesh(new THREE.DodecahedronGeometry(0.095, 1), mats.plantGreen, `LivWin_Plant_${pi}`);
      fol.position.set(HOUSE.xMin + 0.11, 0.98, pz);
      g.add(fol);
    });
    const brassPot = makeMesh(new THREE.CylinderGeometry(0.075, 0.055, 0.12, 14), mats.brass, 'LivWin_BrassCachepot');
    brassPot.position.set(HOUSE.xMin + 0.11, 0.865, panMidZ - 0.22);
    g.add(brassPot);

    // Living Room Glass Patio Door
    const patioDoorPivot = new THREE.Group();
    patioDoorPivot.name = 'Living_PatioDoor_Pivot';
    patioDoorPivot.position.set(livWinX, 0, patZ0);
    const patioDoor = buildGlazedDoor({
      width: 0.85, height: 2.06, thickness: 0.07,
      winW: 0.67, winY0: 0.64, winY1: 1.98,
      doorMat: mats.darkWood, glassMat: mats.glassClear, muntinMat: mats.darkWood,
      cols: 2, rows: 3, hBarYs: [1.20, 1.64],
      name: 'Living_PatioDoor',
    });
    patioDoor.rotation.y = Math.PI / 2;
    patioDoor.position.set(0, 0, 0.425);
    patioDoorPivot.add(patioDoor);
    [-0.055, 0.055].forEach((hx, hi) => {
      const hdl = makeMesh(new THREE.BoxGeometry(0.055, 0.02, 0.11), mats.chrome, `PatioDoor_Handle_${hi}`);
      hdl.position.set(hx, 1.00, 0.76);
      patioDoorPivot.add(hdl);
    });
    g.add(patioDoorPivot);
    doors.push({
      id: 'Living_PatioDoor', label: 'Altandörr',
      pivot: patioDoorPivot, type: 'hinge',
      closedVal: 0, openVal: -1.48, isOpen: false, center: [livWinX, 1.0, patMidZ],
    });
    const patioMat = makeMesh(new THREE.BoxGeometry(0.46, 0.01, 0.72), mats.brownLeather, 'Living_PatioDoormat');
    patioMat.position.set(HOUSE.xMin + 0.28, 0.008, patMidZ);
    patioMat.castShadow = false;
    g.add(patioMat);

    const seaFrame = makeMesh(new THREE.BoxGeometry(0.028, 0.56, 0.76), mats.darkWood, 'Living_SW_SeascapeFrame');
    seaFrame.position.set(HOUSE.xMin + 0.018, 1.58, NORTH.zSeam - 0.68);
    g.add(seaFrame);
    const seaCanvas = makeMesh(new THREE.BoxGeometry(0.012, 0.48, 0.68), mats.livingSeaArt, 'Living_SW_SeascapeArt');
    seaCanvas.position.set(HOUSE.xMin + 0.032, 1.58, NORTH.zSeam - 0.68);
    g.add(seaCanvas);

    const nwPortFrame = makeMesh(new THREE.BoxGeometry(0.028, 0.52, 0.42), mats.castIron, 'Living_NW_PortraitFrame');
    nwPortFrame.position.set(HOUSE.xMin + 0.018, 1.56, NORTH.zLivingN + 0.62);
    g.add(nwPortFrame);
    const nwPortCanvas = makeMesh(
      new THREE.BoxGeometry(0.012, 0.44, 0.34),
      new THREE.MeshStandardMaterial({ color: 0x3b302b, roughness: 0.75 }),
      'Living_NW_PortraitArt'
    );
    nwPortCanvas.position.set(HOUSE.xMin + 0.032, 1.56, NORTH.zLivingN + 0.62);
    g.add(nwPortCanvas);

    // Blue Laundry Window
    const launWinX = HOUSE.xMin - extT / 2;
    const launGlass = makeMesh(new THREE.PlaneGeometry(0.91, 1.10), mats.glassClear, 'Laundry_WinGlass');
    launGlass.rotation.y = Math.PI / 2;
    launGlass.position.set(launWinX, 1.45, lwMidZ);
    launGlass.castShadow = false;
    g.add(launGlass);
    [1.995, 0.905].forEach((wy, wi) => {
      const fH = makeMesh(new THREE.BoxGeometry(0.16, 0.052, 0.96), mats.darkWood, `Laundry_WinFrameH_${wi}`);
      fH.position.set(launWinX, wy, lwMidZ);
      g.add(fH);
    });
    [lwZ0 + 0.025, lwZ1 - 0.025].forEach((wz, wi) => {
      const fV = makeMesh(new THREE.BoxGeometry(0.16, 1.14, 0.052), mats.darkWood, `Laundry_WinFrameV_${wi}`);
      fV.position.set(launWinX, 1.45, wz);
      g.add(fV);
    });
    const launMulV = makeMesh(new THREE.BoxGeometry(0.052, 1.10, 0.028), mats.darkWood, 'Laundry_WinMulV');
    launMulV.position.set(launWinX, 1.45, lwMidZ);
    g.add(launMulV);
    const launMulH = makeMesh(new THREE.BoxGeometry(0.052, 0.028, 0.91), mats.darkWood, 'Laundry_WinMulH');
    launMulH.position.set(launWinX, 1.45, lwMidZ);
    g.add(launMulH);
    const launBlindMat = new THREE.MeshStandardMaterial({ color: 0xf4f5f2, roughness: 0.65, transparent: true, opacity: 0.84 });
    const launShade = makeMesh(new THREE.BoxGeometry(0.018, 0.50, 0.90), launBlindMat, 'Laundry_RollerShade');
    launShade.position.set(HOUSE.xMin + 0.028, 1.74, lwMidZ);
    g.add(launShade);
    const launRoller = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.92, 10), mats.trimWhite, 'Laundry_RollerTube');
    launRoller.rotation.x = Math.PI / 2;
    launRoller.position.set(HOUSE.xMin + 0.025, 1.98, lwMidZ);
    g.add(launRoller);
    const launRad = makeMesh(new THREE.BoxGeometry(0.07, 0.46, 0.56), mats.whiteCab, 'Laundry_WestRadiator');
    launRad.position.set(HOUSE.xMin + 0.055, 0.38, lwMidZ);
    g.add(launRad);
    const sprayBot = makeMesh(new THREE.CylinderGeometry(0.032, 0.038, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x2a66ad, roughness: 0.4 }), 'Laundry_RadSprayBottle');
    sprayBot.position.set(HOUSE.xMin + 0.14, 0.11, lwMidZ + 0.15);
    tagClutter(sprayBot);
    g.add(sprayBot);
    const leanHandle = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 1.10, 8), mats.chrome, 'Laundry_LeaningPole');
    leanHandle.position.set(HOUSE.xMin + 0.11, 0.55, lwMidZ - 0.30);
    leanHandle.rotation.z = -0.06;
    tagClutter(leanHandle);
    g.add(leanHandle);

    wallsExterior.west = g;
    archGroup.add(g);
  }

  // 2c. True North Exterior Walls (Kitchen North Z=-7.81, Yellow Utility North Z=-9.86, Yellow Corridor West End X=-6.25)
  {
    const g = new THREE.Group();
    g.name = 'NorthWall_North_Exterior';

    const kitN = makeMesh(new THREE.BoxGeometry(HOUSE.xMax - HOUSE.spineX + extT, H, extT), mats.wallWhite, 'Kitchen_NorthExtWall');
    kitN.position.set((HOUSE.spineX + HOUSE.xMax) / 2 + extT / 2, H / 2, NORTH.zKitN - extT / 2);
    g.add(kitN);

    const uGarX0 = -1.27, uGarX1 = -0.43, uGarMidX = -0.85;
    g.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zUtilN - wT / 2,
      start: NORTH.xUtilW - extT,
      end: NORTH.xUtilE + extT,
      height: H,
      thickness: wT,
      openings: [{ s0: uGarX0, s1: uGarX1, y0: 0, y1: 2.02 }],
      material: mats.wallYellow,
      namePrefix: 'Utility_NorthWall',
    }));

    const utilW = makeMesh(new THREE.BoxGeometry(extT, H, Math.abs(NORTH.zUtilN - (NORTH.zKitN - extT))), mats.wallYellow, 'Utility_WestWall');
    utilW.position.set(NORTH.xUtilW - extT / 2, H / 2, (NORTH.zUtilN + (NORTH.zKitN - extT)) / 2);
    g.add(utilW);
    const endCloset = makeMesh(new THREE.BoxGeometry(0.04, 2.12, 0.86), mats.doorWhite, 'Utility_EndDoubleCloset');
    endCloset.position.set(NORTH.xUtilW + 0.022, 1.06, NORTH.zKitN - 0.72);
    g.add(endCloset);
    const endClosetSeam = makeMesh(new THREE.BoxGeometry(0.046, 2.10, 0.008), mats.hallRug, 'Utility_EndClosetSeam');
    endClosetSeam.position.set(NORTH.xUtilW + 0.024, 1.06, NORTH.zKitN - 0.72);
    g.add(endClosetSeam);
    const endClosetKnob = makeMesh(new THREE.SphereGeometry(0.016, 8, 8), mats.porcelain, 'Utility_EndClosetKnob');
    endClosetKnob.position.set(NORTH.xUtilW + 0.052, 1.06, NORTH.zKitN - 1.08);
    g.add(endClosetKnob);

    const utilGarPivot = new THREE.Group();
    utilGarPivot.name = 'Utility_GarageDoor_Pivot';
    utilGarPivot.position.set(uGarX0, 0, NORTH.zUtilN - 0.04);
    const garDoor = makeMesh(new THREE.BoxGeometry(0.84, 2.02, 0.048), mats.doorWhite, 'Utility_GarageDoor');
    garDoor.position.set(0.42, 1.01, 0);
    utilGarPivot.add(garDoor);
    [-0.045, 0.045].forEach((hz, hi) => {
      const hdl = makeMesh(new THREE.BoxGeometry(0.11, 0.02, 0.05), mats.chrome, `Utility_GarageDoorHandle_${hi}`);
      hdl.position.set(0.75, 1.00, hz);
      utilGarPivot.add(hdl);
    });
    g.add(utilGarPivot);
    doors.push({
      id: 'Utility_GarageDoor', label: 'Garagedörr (inre)',
      pivot: utilGarPivot, type: 'hinge',
      closedVal: 0, openVal: 1.45, isOpen: false, center: [uGarMidX, 1.0, NORTH.zUtilN - 0.04],
    });
    addDarkCasing(g, { axis: 'x', fixedPos: NORTH.zUtilN + 0.02, s0: uGarX0, s1: uGarX1, depth: 0.06, mat: mats.darkWood, name: 'GarDoorFrame' });

    const uPilaster = makeMesh(new THREE.BoxGeometry(0.24, H, 0.14), mats.wallYellow, 'Utility_NorthWallPilaster');
    uPilaster.position.set(uGarX0 - 0.15, H / 2, NORTH.zUtilN + 0.07);
    g.add(uPilaster);

    const uMirX = NORTH.xUtilE - 0.40;
    const uMirRim = makeMesh(new THREE.RingGeometry(0.24, 0.36, 28), mats.darkWood, 'Utility_RoundMirrorRim');
    uMirRim.position.set(uMirX, 1.56, NORTH.zUtilN + 0.032);
    g.add(uMirRim);
    const uMirDepth = makeMesh(new THREE.CylinderGeometry(0.36, 0.36, 0.028, 28), mats.darkWood, 'Utility_RoundMirrorBack');
    uMirDepth.rotation.x = Math.PI / 2;
    uMirDepth.position.set(uMirX, 1.56, NORTH.zUtilN + 0.016);
    g.add(uMirDepth);
    const uMirGlass = makeMesh(new THREE.CircleGeometry(0.24, 24), mats.mirror, 'Utility_RoundMirrorGlass');
    uMirGlass.position.set(uMirX, 1.56, NORTH.zUtilN + 0.034);
    g.add(uMirGlass);

    const uRad = makeMesh(new THREE.BoxGeometry(0.64, 0.48, 0.07), mats.whiteCab, 'Utility_Radiator');
    uRad.position.set(uMirX, 0.44, NORTH.zUtilN + 0.055);
    g.add(uRad);
    const radTray = makeMesh(new THREE.BoxGeometry(0.56, 0.06, 0.14), mats.hallRug, 'Utility_RadTopTray');
    radTray.position.set(uMirX - 0.02, 0.76, NORTH.zUtilN + 0.09);
    tagClutter(radTray);
    g.add(radTray);
    const paperRoll = makeMesh(new THREE.CylinderGeometry(0.055, 0.055, 0.22, 12), mats.porcelain, 'Utility_PaperTowelRoll');
    paperRoll.rotation.z = Math.PI / 2;
    paperRoll.position.set(uMirX - 0.08, 0.84, NORTH.zUtilN + 0.10);
    tagClutter(paperRoll);
    g.add(paperRoll);

    const fireEx = makeMesh(new THREE.CylinderGeometry(0.062, 0.062, 0.40, 14), mats.fireExRed, 'Fire_Extinguisher');
    fireEx.position.set(uGarX1 + 0.15, 0.54, NORTH.zUtilN + 0.08);
    g.add(fireEx);
    const fireLabel = makeMesh(new THREE.CylinderGeometry(0.064, 0.064, 0.14, 14), mats.porcelain, 'FireEx_Label');
    fireLabel.position.set(uGarX1 + 0.15, 0.52, NORTH.zUtilN + 0.08);
    g.add(fireLabel);
    const fireNoz = makeMesh(new THREE.CylinderGeometry(0.015, 0.024, 0.07, 10), mats.castIron, 'FireEx_Valve');
    fireNoz.position.set(uGarX1 + 0.15, 0.76, NORTH.zUtilN + 0.08);
    g.add(fireNoz);

    const uNorthSh1 = makeMesh(new THREE.BoxGeometry(1.90, 0.025, 0.30), mats.trimWhite, 'Utility_NorthUpperShelf');
    uNorthSh1.position.set(-3.60, 1.88, NORTH.zUtilN + 0.15);
    g.add(uNorthSh1);
    const uCratePurp = makeMesh(new THREE.BoxGeometry(0.46, 0.24, 0.26), new THREE.MeshStandardMaterial({ color: 0x3b3d6b, roughness: 0.5 }), 'Utility_NorthPurpleCrate');
    uCratePurp.position.set(-2.95, 2.02, NORTH.zUtilN + 0.16);
    tagClutter(uCratePurp);
    g.add(uCratePurp);
    const uBinGreen = makeMesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), new THREE.MeshStandardMaterial({ color: 0x2ea06c, roughness: 0.45 }), 'Utility_NorthGreenBin');
    uBinGreen.position.set(-3.75, 2.01, NORTH.zUtilN + 0.16);
    tagClutter(uBinGreen);
    g.add(uBinGreen);
    const uNorthSh2 = makeMesh(new THREE.BoxGeometry(0.86, 0.025, 0.32), mats.trimWhite, 'Utility_CushionTopShelf');
    uNorthSh2.position.set(-5.05, 1.96, NORTH.zUtilN + 0.16);
    g.add(uNorthSh2);
    const uTopWhiteBox = makeMesh(new THREE.BoxGeometry(0.38, 0.28, 0.28), mats.doorWhite, 'Utility_CushionTopWhiteBox');
    uTopWhiteBox.position.set(-5.20, 2.12, NORTH.zUtilN + 0.17);
    tagClutter(uTopWhiteBox);
    g.add(uTopWhiteBox);
    const uTopBlueBox = makeMesh(new THREE.BoxGeometry(0.28, 0.24, 0.26), new THREE.MeshStandardMaterial({ color: 0x4b86c4, roughness: 0.45 }), 'Utility_CushionTopBlueBox');
    uTopBlueBox.position.set(-4.84, 2.10, NORTH.zUtilN + 0.17);
    tagClutter(uTopBlueBox);
    g.add(uTopBlueBox);

    wallsExterior.north = g;
    archGroup.add(g);
  }

  // 2d. Sunroom Conservatory Sliding Glass Walls (South Z=-3.96 & West X=-9.88) + Red Brick North Wall (Z=-7.81)
  {
    const xSunE = HOUSE.xMin - extT; // -4.83 (outer West face of main house wall!)
    const sunDoorX0 = -6.24, sunDoorX1 = -5.44, sunDoorMidX = -5.84;
    const brickWall = new THREE.Group();
    brickWall.name = 'Sunroom_RedBrick_Wall';
    const brickSegs = buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zKitN - extT / 2,
      start: NORTH.xSunW - extT,
      end: xSunE + extT,
      height: H + 0.16,
      thickness: extT,
      openings: [{ s0: sunDoorX0, s1: sunDoorX1, y0: 0, y1: 2.04 }],
      material: mats.wallBrick,
      namePrefix: 'Sunroom_Brick',
    });
    brickSegs.children.forEach((m) => {
      if (!m.geometry || !m.geometry.parameters) return;
      const bw = m.geometry.parameters.width || 1;
      const bh = m.geometry.parameters.height || 1;
      const uv = m.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * (bw / 3.2), uv.getY(i) * (bh / 1.85));
      }
      uv.needsUpdate = true;
    });
    brickWall.add(brickSegs);

    addDarkCasing(brickWall, { axis: 'x', fixedPos: NORTH.zKitN - 0.03, s0: sunDoorX0, s1: sunDoorX1, height: 2.04, depth: 0.09, mat: mats.darkWood, name: 'Sunroom_DoorOuterJamb' });
    const sThresh = makeMesh(new THREE.BoxGeometry(0.82, 0.018, 0.24), mats.oakWood, 'Sunroom_DoorOakThreshold');
    sThresh.position.set(sunDoorMidX, 0.009, NORTH.zKitN - 0.10);
    brickWall.add(sThresh);

    const sDoorPivot = new THREE.Group();
    sDoorPivot.position.set(sunDoorX0 + 0.02, 0, NORTH.zKitN);
    sDoorPivot.rotation.y = -1.24;
    const sDoor = buildGlazedDoor({
      width: 0.78, height: 2.02, thickness: 0.05,
      winW: 0.56, winY0: 0.73, winY1: 1.91,
      doorMat: mats.darkWood, glassMat: mats.glassClear, muntinMat: mats.darkWood,
      cols: 2, rows: 3, name: 'Sunroom_6PaneDoor',
    });
    sDoor.position.set(0.39, 0, 0);
    sDoorPivot.add(sDoor);
    const sHdlPlate = makeMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.072, 12), mats.chrome, 'Sunroom_DoorHandleRose');
    sHdlPlate.rotation.x = Math.PI / 2;
    sHdlPlate.position.set(0.70, 0.99, 0);
    const sHdlBar = makeMesh(new THREE.BoxGeometry(0.11, 0.018, 0.018), mats.chrome, 'Sunroom_DoorHandleLever');
    sHdlBar.position.set(0.65, 0.99, 0.055);
    const sHdlBarB = makeMesh(new THREE.BoxGeometry(0.11, 0.018, 0.018), mats.chrome, 'Sunroom_DoorHandleLeverBack');
    sHdlBarB.position.set(0.65, 0.99, -0.055);
    const sLockCyl = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.068, 12), mats.chrome, 'Sunroom_DoorDeadbolt');
    sLockCyl.rotation.x = Math.PI / 2;
    sLockCyl.position.set(0.70, 1.09, 0);
    sDoorPivot.add(sHdlPlate, sHdlBar, sHdlBarB, sLockCyl);
    brickWall.add(sDoorPivot);
    doors.push({
      id: 'Sunroom_6PaneDoor', label: 'Uterumsdörr',
      pivot: sDoorPivot, type: 'hinge',
      closedVal: 0, openVal: -1.36, isOpen: true, center: [sunDoorMidX, 1.0, NORTH.zKitN],
    });

    [xSunE - 0.30, -7.40, -9.15].forEach((bx, i) => {
      const lampGrp = new THREE.Group();
      lampGrp.name = `Sunroom_BulkheadLamp_${i}`;
      lampGrp.position.set(bx, 1.92, NORTH.zKitN + 0.005);
      const baseRing = makeMesh(new THREE.CylinderGeometry(0.135, 0.14, 0.028, 20), mats.trimWhite, `SunLamp_Base_${i}`);
      baseRing.rotation.x = Math.PI / 2;
      baseRing.position.z = 0.014;
      const dome = makeMesh(new THREE.SphereGeometry(0.105, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), mats.lampGlow, `SunLamp_Dome_${i}`);
      dome.rotation.x = Math.PI / 2;
      dome.position.z = 0.022;
      const cageV = makeMesh(new THREE.TorusGeometry(0.112, 0.008, 6, 18, Math.PI), mats.trimWhite, `SunLamp_CageV_${i}`);
      cageV.rotation.y = Math.PI / 2;
      cageV.position.z = 0.022;
      const cageH = makeMesh(new THREE.TorusGeometry(0.112, 0.008, 6, 18, Math.PI), mats.trimWhite, `SunLamp_CageH_${i}`);
      cageH.position.z = 0.022;
      const collar = makeMesh(new THREE.TorusGeometry(0.108, 0.012, 8, 20), mats.trimWhite, `SunLamp_Collar_${i}`);
      collar.position.z = 0.026;
      lampGrp.add(baseRing, dome, cageV, cageH, collar);
      brickWall.add(lampGrp);
    });

    const sunSwitch = makeMesh(new THREE.BoxGeometry(0.085, 0.085, 0.032), mats.trimWhite, 'Sunroom_BrickLightSwitch');
    sunSwitch.position.set(sunDoorX1 + 0.10, 1.06, NORTH.zKitN + 0.016);
    brickWall.add(sunSwitch);

    const cordLoop = makeMesh(new THREE.TorusGeometry(0.095, 0.006, 6, 20), mats.trimWhite, 'Sunroom_HeaterWallCordLoop');
    cordLoop.position.set(-7.62, 2.15, NORTH.zKitN + 0.014);
    const cordLead = makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.34, 6), mats.trimWhite, 'Sunroom_HeaterCordLead');
    cordLead.rotation.x = Math.PI / 2;
    cordLead.rotation.z = -0.22;
    cordLead.position.set(-7.55, 2.27, NORTH.zKitN + 0.16);
    brickWall.add(cordLoop, cordLead);

    archGroup.add(brickWall);

    // Sunroom White-Framed Sliding Glass Walls (5.05 x 3.85 m: 4 South bays, 3 West bays!)
    const sunGlass = new THREE.Group();
    sunGlass.name = 'Sunroom_SlidingGlass_Walls';
    const sunW = xSunE - NORTH.xSunW; // 5.05m
    const sunD = NORTH.zSunS - NORTH.zKitN; // 3.85m
    const glassTopY = 2.18;
    const southRoofY = 2.38;
    const blackTrimMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_BlackRoofEdge', color: 0x1c1e22, roughness: 0.42, metalness: 0.35 });

    const swPost = makeMesh(new THREE.BoxGeometry(0.15, southRoofY, 0.15), mats.trimWhite, 'Sunroom_SWCornerPost');
    swPost.position.set(NORTH.xSunW, southRoofY / 2, NORTH.zSunS);
    const sePost = makeMesh(new THREE.BoxGeometry(0.10, southRoofY, 0.10), mats.trimWhite, 'Sunroom_SECornerPost');
    sePost.position.set(xSunE - 0.03, southRoofY / 2, NORTH.zSunS);
    const nwPost = makeMesh(new THREE.BoxGeometry(0.12, 2.52, 0.12), mats.trimWhite, 'Sunroom_NWCornerPost');
    nwPost.position.set(NORTH.xSunW, 1.26, NORTH.zKitN + 0.02);
    sunGlass.add(swPost, sePost, nwPost);

    const slideX0 = xSunE - 1.02; // -5.85 (1 m East sliding glass door panel)
    const fixedSpan = slideX0 - (NORTH.xSunW + 0.06);
    const sGlassFixed = makeMesh(new THREE.PlaneGeometry(fixedSpan, glassTopY - 0.08), mats.glassClear, 'Sunroom_SouthGlassFixed');
    sGlassFixed.position.set(NORTH.xSunW + 0.06 + fixedSpan / 2, glassTopY / 2 + 0.02, NORTH.zSunS);
    sGlassFixed.castShadow = false;
    sunGlass.add(sGlassFixed);
    const sMidPost = makeMesh(new THREE.BoxGeometry(0.11, southRoofY, 0.11), mats.trimWhite, 'SunSouth_StructuralMidPost');
    sMidPost.position.set(NORTH.xSunW + sunW * 0.50, southRoofY / 2, NORTH.zSunS);
    sunGlass.add(sMidPost);
    [NORTH.xSunW + sunW * 0.25, NORTH.xSunW + sunW * 0.75].forEach((sx, si) => {
      const stile = makeMesh(new THREE.BoxGeometry(0.056, glassTopY - 0.04, 0.068), mats.trimWhite, `SunSouth_SlideStile_${si}`);
      stile.position.set(sx, glassTopY / 2 + 0.02, NORTH.zSunS + (si % 2 === 0 ? -0.012 : 0.012));
      const pull = makeMesh(new THREE.BoxGeometry(0.014, 0.13, 0.074), mats.stainless, `SunSouth_FingerPull_${si}`);
      pull.position.set(sx, 1.04, NORTH.zSunS + (si % 2 === 0 ? -0.012 : 0.012));
      sunGlass.add(stile, pull);
    });
    const sunSlideDoor = new THREE.Group();
    sunSlideDoor.name = 'Sunroom_SlidingGlassDoor_Pivot';
    const slideW = (xSunE - 0.06) - slideX0;
    const slideGlass = makeMesh(new THREE.PlaneGeometry(slideW, glassTopY - 0.08), mats.glassClear, 'SunSouth_SlideDoorGlass');
    slideGlass.position.set(slideX0 + slideW / 2, glassTopY / 2 + 0.02, NORTH.zSunS + 0.016);
    slideGlass.castShadow = false;
    const slideStileL = makeMesh(new THREE.BoxGeometry(0.056, glassTopY - 0.04, 0.068), mats.trimWhite, 'SunSouth_SlideDoorStileL');
    slideStileL.position.set(slideX0, glassTopY / 2 + 0.02, NORTH.zSunS + 0.016);
    const slidePull = makeMesh(new THREE.BoxGeometry(0.016, 0.14, 0.078), mats.stainless, 'SunSouth_SlideDoorPull');
    slidePull.position.set(slideX0, 1.04, NORTH.zSunS + 0.016);
    const slideStileR = makeMesh(new THREE.BoxGeometry(0.048, glassTopY - 0.04, 0.064), mats.trimWhite, 'SunSouth_SlideDoorStileR');
    slideStileR.position.set(xSunE - 0.08, glassTopY / 2 + 0.02, NORTH.zSunS + 0.016);
    sunSlideDoor.add(slideGlass, slideStileL, slidePull, slideStileR);
    sunGlass.add(sunSlideDoor);
    doors.push({
      id: 'Sunroom_SlidingGlassDoor', label: 'Skjutdörr uterum',
      pivot: sunSlideDoor, type: 'slideX',
      closedVal: 0, openVal: -0.92, isOpen: false, center: [slideX0 + slideW / 2, 1.0, NORTH.zSunS],
    });
    const sTrackBot = makeMesh(new THREE.BoxGeometry(sunW, 0.042, 0.125), mats.stainless, 'SunSouth_AlumFloorTrack');
    sTrackBot.position.set((NORTH.xSunW + xSunE) / 2, 0.021, NORTH.zSunS);
    const sTrackTop = makeMesh(new THREE.BoxGeometry(sunW + 0.14, 0.20, 0.12), mats.trimWhite, 'SunSouth_TopHeaderFascia');
    sTrackTop.position.set((NORTH.xSunW + xSunE) / 2, southRoofY - 0.10, NORTH.zSunS);
    const sBlackEdge = makeMesh(new THREE.BoxGeometry(sunW + 0.22, 0.045, 0.06), blackTrimMat, 'SunSouth_BlackRoofTrim');
    sBlackEdge.position.set((NORTH.xSunW + xSunE) / 2, southRoofY + 0.025, NORTH.zSunS + 0.075);
    sunGlass.add(sTrackBot, sTrackTop, sBlackEdge);

    const wGlassPane = makeMesh(new THREE.PlaneGeometry(sunD - 0.12, glassTopY - 0.08), mats.glassClear, 'Sunroom_WestGlass');
    wGlassPane.rotation.y = Math.PI / 2;
    wGlassPane.position.set(NORTH.xSunW, glassTopY / 2 + 0.02, (NORTH.zKitN + NORTH.zSunS) / 2);
    wGlassPane.castShadow = false;
    sunGlass.add(wGlassPane);
    for (let k = 1; k <= 2; k++) {
      const sz = NORTH.zKitN + (k / 3) * sunD;
      const stile = makeMesh(new THREE.BoxGeometry(0.068, glassTopY - 0.04, 0.056), mats.trimWhite, `SunWest_SlideStile_${k}`);
      stile.position.set(NORTH.xSunW + (k === 1 ? -0.01 : 0.01), glassTopY / 2 + 0.02, sz);
      sunGlass.add(stile);
    }
    const wTrackBot = makeMesh(new THREE.BoxGeometry(0.125, 0.042, sunD), mats.stainless, 'SunWest_AlumFloorTrack');
    wTrackBot.position.set(NORTH.xSunW, 0.021, (NORTH.zKitN + NORTH.zSunS) / 2);
    const wHeader = makeMesh(new THREE.BoxGeometry(0.12, 0.28, sunD), mats.trimWhite, 'SunWest_TopHeaderFascia');
    wHeader.position.set(NORTH.xSunW, 2.31, (NORTH.zKitN + NORTH.zSunS) / 2);
    const wBlackEdge = makeMesh(new THREE.BoxGeometry(0.06, 0.045, sunD + 0.18), blackTrimMat, 'SunWest_BlackRoofTrim');
    wBlackEdge.position.set(NORTH.xSunW - 0.075, 2.475, (NORTH.zKitN + NORTH.zSunS) / 2);
    wBlackEdge.rotation.x = 0.044;
    sunGlass.add(wTrackBot, wHeader, wBlackEdge);

    wallsExterior.sunroomGlass = sunGlass;
    archGroup.add(sunGlass);
  }

  // 2e. Interior Partition Walls of North Wing
  {
    const parts = new THREE.Group();
    parts.name = 'NorthWing_Partitions';

    // Central Spine continuation (X = -0.04):
    // Opening 1: Kitchen -> Blue Laundry doorway (Z: -7.06 .. -6.21)
    // Opening 2: User-measured EXACT 126 cm Foyer -> Living Room opening (Z: -3.57 .. -2.31)!
    const klZ0 = -7.06, klZ1 = -6.21;
    const livOpenZ0 = -3.57, livOpenZ1 = -2.31; // 1.26 m EXACT user measurement!
    parts.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.spineX,
      start: NORTH.zKitN,
      end: NORTH.zSeam,
      height: H,
      thickness: wT,
      openings: [
        { s0: klZ0, s1: klZ1, y0: 0, y1: 2.04 },
        { s0: livOpenZ0, s1: livOpenZ1, y0: 0, y1: 2.08 },
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthPart_CentralSpine',
    }));
    addDarkCasing(parts, { axis: 'z', fixedPos: HOUSE.spineX, s0: livOpenZ0, s1: livOpenZ1, height: 2.08, mat: mats.darkWood, name: 'LivingDoubleDoorFrame' });

    parts.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.spineX - wT / 2 - 0.006,
      start: NORTH.zKitN + wT / 2,
      end: NORTH.zLivingN - wT / 2,
      height: H,
      thickness: 0.01,
      openings: [{ s0: klZ0, s1: klZ1, y0: 0, y1: 2.04 }],
      material: mats.wallBlue,
      namePrefix: 'Laundry_BlueLinerE',
    }));
    addDarkCasing(parts, { axis: 'z', fixedPos: HOUSE.spineX - wT / 2 + 0.01, s0: klZ0, s1: klZ1, height: 2.04, depth: 0.04, mat: mats.darkWood, name: 'LaundryKitchenDoorCasing' });

    const klDoorPivot = new THREE.Group();
    klDoorPivot.name = 'Door_KitchenLaundry_Pivot';
    klDoorPivot.position.set(HOUSE.spineX + wT / 2, 0, klZ1);
    klDoorPivot.rotation.y = -0.22;
    const klDoor = makeMesh(new THREE.BoxGeometry(0.80, 2.02, 0.04), mats.doorWhite, 'Door_KitchenLaundry');
    klDoor.position.set(0.40, 1.01, 0);
    klDoorPivot.add(klDoor);
    parts.add(klDoorPivot);
    doors.push({
      id: 'Door_KitchenLaundry', label: 'Tvättstugedörr',
      pivot: klDoorPivot, type: 'hinge',
      closedVal: Math.PI / 2, openVal: -0.22, isOpen: true, center: [HOUSE.spineX, 1.0, (klZ0 + klZ1) / 2],
    });

    // Main Bathroom West Wall (X = +1.19 -> EXACT 111 cm clear hallway from spine face +0.02 to +1.13!)
    const mbDoorZ0 = -0.78, mbDoorZ1 = 0.04, mbDoorMidZ = -0.37;
    parts.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: NORTH.xCorridorE,
      start: NORTH.zBathN,
      end: NORTH.zSeam,
      height: H,
      thickness: wT,
      openings: [{ s0: mbDoorZ0, s1: mbDoorZ1, y0: 0, y1: 2.04 }],
      material: mats.wallWhite,
      namePrefix: 'NorthPart_MainBathWest',
    }));
    const mbTileW = buildWallWithOpenings({
      axis: 'z',
      fixedPos: NORTH.xCorridorE + wT / 2 + 0.006,
      start: NORTH.zBathN + wT / 2,
      end: NORTH.zSeam - 0.005,
      height: H,
      thickness: 0.01,
      openings: [{ s0: mbDoorZ0, s1: mbDoorZ1, y0: 0, y1: 2.04 }],
      material: mats.wallBathTile,
      namePrefix: 'MainBath_TileW',
    });
    mbTileW.traverse((child) => {
      if (!child.isMesh || !child.geometry?.parameters) return;
      const p = child.geometry.parameters;
      const uv = child.geometry.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (p.depth / 2.65), uv.getY(i) * (p.height / 2.40));
      uv.needsUpdate = true;
    });
    parts.add(mbTileW);
    addDarkCasing(parts, { axis: 'z', fixedPos: NORTH.xCorridorE, s0: mbDoorZ0, s1: mbDoorZ1, mat: mats.darkWood, name: 'MainBathDoorFrame' });
    const mbThresh = makeMesh(new THREE.BoxGeometry(0.14, 0.012, 0.82), mats.oakWood, 'MainBath_OakThreshold');
    mbThresh.position.set(NORTH.xCorridorE, 0.006, mbDoorMidZ);
    mbThresh.castShadow = false;
    parts.add(mbThresh);
    const mbDoorPivot = new THREE.Group();
    mbDoorPivot.name = 'Door_MainBath_Pivot';
    mbDoorPivot.position.set(NORTH.xCorridorE - wT / 2, 0, mbDoorZ1);
    mbDoorPivot.rotation.y = -0.15;
    const bathDoor = makeMesh(new THREE.BoxGeometry(0.76, 2.02, 0.04), mats.doorWhite, 'Door_MainBath');
    bathDoor.position.set(-0.38, 1.01, 0);
    mbDoorPivot.add(bathDoor);
    parts.add(mbDoorPivot);
    doors.push({
      id: 'Door_MainBath', label: 'Badrumsdörr',
      pivot: mbDoorPivot, type: 'hinge',
      closedVal: -Math.PI / 2, openVal: -0.15, isOpen: true, center: [NORTH.xCorridorE, 1.0, mbDoorMidZ],
    });

    const bathNWall = makeMesh(new THREE.BoxGeometry(HOUSE.xMax - NORTH.xCorridorE, H, wT), mats.wallWhite, 'NorthPart_BathFoyer');
    bathNWall.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, H / 2, NORTH.zBathN);
    parts.add(bathNWall);

    // Wall between Front Entry Foyer & Kitchen (Z = -4.15):
    // Built-in Hallway Wardrobe (0.02..0.62) + Unobstructed Kitchen Entrance Doorway (0.69..1.59)!
    parts.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zFoyerN,
      start: HOUSE.spineX,
      end: HOUSE.xMax,
      height: H,
      thickness: wT,
      openings: [
        { s0: 0.02, s1: 0.62, y0: 0, y1: 2.12 },
        { s0: 0.69, s1: 1.59, y0: 0, y1: 2.06 },
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthPart_FoyerKitchen',
    }));
    addDarkCasing(parts, { axis: 'x', fixedPos: NORTH.zFoyerN, s0: 0.69, s1: 1.59, height: 2.06, mat: mats.darkWood, name: 'KitchenDoorFrame' });

    const livLaunWall = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin, H, wT), mats.wallWhite, 'NorthPart_LivingLaundry');
    livLaunWall.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zLivingN);
    parts.add(livLaunWall);

    const luDoorX0 = -0.94, luDoorX1 = -0.14;
    parts.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zKitN,
      start: HOUSE.xMin,
      end: HOUSE.spineX,
      height: H,
      thickness: wT,
      openings: [{ s0: luDoorX0, s1: luDoorX1, y0: 0, y1: 2.04 }],
      material: mats.wallBlue,
      namePrefix: 'NorthPart_LaundryUtility',
    }));
    addDarkCasing(parts, { axis: 'x', fixedPos: NORTH.zKitN, s0: luDoorX0, s1: luDoorX1, mat: mats.darkWood, name: 'LaundryUtilDoorFrame' });

    const mbTileN = makeMesh(new THREE.PlaneGeometry(HOUSE.xMax - NORTH.xCorridorE - 0.1, H), mats.wallBathTile, 'MainBath_TileN');
    mbTileN.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, H / 2, NORTH.zBathN + wT / 2 + 0.006);
    parts.add(mbTileN);
    const mbTileS = makeMesh(new THREE.PlaneGeometry(HOUSE.xMax - NORTH.xCorridorE - 0.1, H), mats.wallBathTile, 'MainBath_TileS');
    mbTileS.rotation.y = Math.PI;
    mbTileS.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, H / 2, NORTH.zSeam - 0.006);
    parts.add(mbTileS);

    const livPanelS = makeMesh(new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin - 0.1, H), mats.wallDarkPanel, 'Living_DarkPanel_South');
    livPanelS.rotation.y = Math.PI;
    livPanelS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zSeam - 0.008);
    parts.add(livPanelS);
    const livPanelN = makeMesh(new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin - 0.1, H), mats.wallDarkPanel, 'Living_DarkPanel_North');
    livPanelN.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zLivingN + wT / 2 + 0.008);
    parts.add(livPanelN);

    const blueLinerS = makeMesh(new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin - 0.1, H), mats.wallBlue, 'Laundry_BlueLinerS');
    blueLinerS.rotation.y = Math.PI;
    blueLinerS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zLivingN - wT / 2 - 0.006);
    parts.add(blueLinerS);

    const yelLinerLen = (luDoorX0 - HOUSE.xMin) - 0.06;
    const yelLinerS = makeMesh(new THREE.PlaneGeometry(yelLinerLen, H), mats.wallYellow, 'Utility_YellowLinerS');
    yelLinerS.rotation.y = Math.PI;
    yelLinerS.position.set((HOUSE.xMin + luDoorX0) / 2, H / 2, NORTH.zKitN - wT / 2 - 0.006);
    parts.add(yelLinerS);
    parts.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zKitN - extT - 0.006,
      start: NORTH.xUtilW,
      end: HOUSE.xMin - 0.05,
      height: H,
      thickness: 0.01,
      openings: [{ s0: -6.24, s1: -5.44, y0: 0, y1: 2.04 }],
      material: mats.wallYellow,
      namePrefix: 'Utility_YellowLinerS_West',
    }));
    addDarkCasing(parts, { axis: 'x', fixedPos: NORTH.zKitN - extT, s0: -6.24, s1: -5.44, height: 2.04, depth: 0.04, mat: mats.darkWood, name: 'Utility_SunroomDoorCasing' });

    const luDoorPivot = new THREE.Group();
    luDoorPivot.name = 'Door_LaundryUtility_Pivot';
    luDoorPivot.position.set(luDoorX0, 0, NORTH.zKitN - wT / 2);
    luDoorPivot.rotation.y = Math.PI / 2 + 0.08;
    const luDoor = makeMesh(new THREE.BoxGeometry(0.76, 2.02, 0.04), mats.doorWhite, 'Door_LaundryUtility');
    luDoor.position.set(0.38, 1.01, 0);
    luDoorPivot.add(luDoor);
    const luDoorHdl = makeMesh(new THREE.BoxGeometry(0.10, 0.02, 0.09), mats.chrome, 'Door_LaundryUtility_Handle');
    luDoorHdl.position.set(0.68, 1.00, 0);
    luDoorPivot.add(luDoorHdl);
    parts.add(luDoorPivot);
    doors.push({
      id: 'Door_LaundryUtility', label: 'Dörr till Groventré',
      pivot: luDoorPivot, type: 'hinge',
      closedVal: 0, openVal: Math.PI / 2 + 0.08, isOpen: true, center: [(luDoorX0 + luDoorX1) / 2, 1.0, NORTH.zKitN],
    });

    archGroup.add(parts);
  }

  // ==================== 3. CEILINGS & SUNROOM POLYCARBONATE ROOF ====================
  {
    const slabT = HOUSE.loftY - HOUSE.ceilH;
    const slabY = HOUSE.ceilH + slabT / 2;

    const mainNorthCeil = makeMesh(
      new THREE.BoxGeometry(HOUSE.xMax - HOUSE.xMin + extT * 2, slabT, Math.abs(NORTH.zKitN - NORTH.zSeam) + extT),
      mats.ceilingWhite,
      'NorthWing_CeilingSlab'
    );
    mainNorthCeil.position.set((HOUSE.xMin + HOUSE.xMax) / 2, slabY, (NORTH.zKitN + NORTH.zSeam) / 2 - extT / 2);
    mainNorthCeil.castShadow = false;
    ceilingGroup.add(mainNorthCeil);

    const utilCeil = makeMesh(
      new THREE.BoxGeometry(NORTH.xUtilE - NORTH.xUtilW + extT, 0.08, Math.abs(NORTH.zUtilN - (NORTH.zKitN - extT))),
      mats.ceilingWhite,
      'Utility_CeilingSlab'
    );
    utilCeil.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, HOUSE.ceilH + 0.04, (NORTH.zUtilN + (NORTH.zKitN - extT)) / 2);
    utilCeil.castShadow = false;
    ceilingGroup.add(utilCeil);

    const sunRoof = new THREE.Group();
    sunRoof.name = 'Sunroom_Polycarbonate_Roof';
    const xSunE = HOUSE.xMin - extT;
    const sunW = xSunE - NORTH.xSunW; // 5.05m
    const sunD = NORTH.zSunS - NORTH.zKitN; // 3.85m
    const midX = (NORTH.xSunW + xSunE) / 2;
    const midZ = (NORTH.zKitN + NORTH.zSunS) / 2;
    const roofSlope = 0.044;
    const roofMidY = 2.46;

    const polySheet = makeMesh(new THREE.BoxGeometry(sunW + 0.22, 0.024, sunD + 0.22), mats.polyRoof, 'Polycarbonate_Sheet');
    polySheet.position.set(midX, roofMidY + 0.04, midZ);
    polySheet.rotation.x = roofSlope;
    polySheet.castShadow = false;
    sunRoof.add(polySheet);

    for (let r = 0; r < 5; r++) {
      const rx = NORTH.xSunW + 0.12 + (r / 4) * (sunW - 0.36);
      const rafter = makeMesh(new THREE.BoxGeometry(0.068, 0.13, sunD + 0.06), mats.trimWhite, `SunRoof_Rafter_${r}`);
      rafter.position.set(rx, roofMidY - 0.04, midZ);
      rafter.rotation.x = roofSlope;
      sunRoof.add(rafter);
    }

    [NORTH.zKitN + sunD * 0.33, NORTH.zKitN + sunD * 0.67].forEach((pz, pi) => {
      const py = roofMidY - (pz - midZ) * roofSlope - 0.015;
      const purlin = makeMesh(new THREE.BoxGeometry(sunW - 0.24, 0.065, 0.055), mats.trimWhite, `SunRoof_Purlin_${pi}`);
      purlin.position.set(midX - 0.12, py, pz);
      sunRoof.add(purlin);
    });

    const heaterGrp = new THREE.Group();
    heaterGrp.name = 'Sunroom_InfraredHeater';
    heaterGrp.position.set(midX - 0.20, 2.34, NORTH.zKitN + 0.90);
    heaterGrp.rotation.x = roofSlope;
    [-0.048, 0.048].forEach((hx, hi) => {
      const body = makeMesh(new THREE.BoxGeometry(0.072, 0.052, 0.86), mats.stainless, `SunHeater_Tube_${hi}`);
      body.position.set(hx, 0, 0);
      body.rotation.z = hi === 0 ? 0.22 : -0.22;
      const grille = makeMesh(new THREE.BoxGeometry(0.058, 0.012, 0.78), mats.castIron, `SunHeater_Grille_${hi}`);
      grille.position.set(hx, -0.028, 0);
      grille.rotation.z = hi === 0 ? 0.22 : -0.22;
      heaterGrp.add(body, grille);
    });
    [-0.36, 0.36].forEach((bz, bi) => {
      const brk = makeMesh(new THREE.BoxGeometry(0.14, 0.07, 0.03), mats.castIron, `SunHeater_Bracket_${bi}`);
      brk.position.set(0, 0.045, bz);
      heaterGrp.add(brk);
    });
    sunRoof.add(heaterGrp);
    ceilingGroup.add(sunRoof);
  }

  // Helper: room-scoped proxies for exterior walls & ceiling fixtures so every North Wing room remaps cleanly!
  const NEW_HOUSE = HOUSE;
  const NEW_NORTH = NORTH;
  const _ceilDelta = NEW_HOUSE.ceilH - OLD_HOUSE.ceilH;
  function makeNorthProxy(tag) {
    const w = { north: new THREE.Group(), east: new THREE.Group(), south: new THREE.Group(), west: new THREE.Group() };
    w.north.name = `${tag}_ExtN`; wallsExterior.north.add(w.north);
    w.east.name = `${tag}_ExtE`; wallsExterior.east.add(w.east);
    w.west.name = `${tag}_ExtW`; wallsExterior.west.add(w.west);
    const cg = new THREE.Group();
    cg.name = `${tag}_CeilDecor`;
    ceilingGroup.add(cg);
    return { wallsExterior: w, ceilingGroup: cg };
  }

  // ==================== 4. MAIN BATHROOM FURNISHINGS (Verified vs bath_1..6.jpg!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('MainBath');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const mb = new THREE.Group();
    mb.name = 'Room_MainBathroom';
    const zN = NORTH.zBathN + wT / 2; // -1.99 (inner North tiled wall face)
    const zS = NORTH.zSeam;           // -0.06 (inner South tiled wall face)
    const towelTaupe = new THREE.MeshStandardMaterial({ color: 0x625a54, roughness: 0.94 });
    const basketWeave = new THREE.MeshStandardMaterial({ color: 0x6d655b, roughness: 0.88 });
    const pottyBlue = new THREE.MeshStandardMaterial({ color: 0x3b76a8, roughness: 0.35 });
    const duckYellow = new THREE.MeshStandardMaterial({ color: 0xe8c432, roughness: 0.4 });
    const seamDark = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.5 });

    // --- 4a. NORTH WALL: White Toilet + Hanging Taupe Hand Towel + Floating Grey 2-Drawer Vanity + Lit Mirror Cabinet ---
    // Toilet with sculpted cistern, dual-flush chrome top button, rounded seat & lid (bath_3.jpg!)
    const tank = makeMesh(new THREE.BoxGeometry(0.36, 0.44, 0.17), mats.porcelain, 'MB_ToiletTank');
    tank.position.set(1.94, 0.58, zN + 0.11);
    mb.add(tank);
    const flushBtn = makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.015, 12), mats.chrome, 'MB_FlushButton');
    flushBtn.position.set(1.94, 0.808, zN + 0.11);
    mb.add(flushBtn);
    const bowl = makeMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.40, 18), mats.porcelain, 'MB_ToiletBowl');
    bowl.position.set(1.94, 0.20, zN + 0.34);
    mb.add(bowl);
    const tLid = makeMesh(new THREE.CylinderGeometry(0.185, 0.185, 0.032, 18), mats.porcelain, 'MB_ToiletLid');
    tLid.scale.set(0.95, 1, 1.15);
    tLid.position.set(1.94, 0.415, zN + 0.35);
    mb.add(tLid);

    // Chrome wall hook & hanging dark-taupe hand towel between toilet & mirror cabinet (bath_3.jpg!)
    const hHookN = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 10), mats.chrome, 'MB_TowelHookN');
    hHookN.rotation.x = Math.PI / 2;
    hHookN.position.set(2.14, 1.44, zN + 0.025);
    mb.add(hHookN);
    const towelN = makeMesh(new THREE.ConeGeometry(0.095, 0.62, 10), towelTaupe, 'MB_HangingTowelN');
    towelN.scale.set(1.0, 1.0, 0.45);
    towelN.position.set(2.14, 1.14, zN + 0.055);
    tagClutter(towelN);
    mb.add(towelN);

    // Floating Dark-Grey Glossy 2-Drawer Vanity with Wide Chrome Bar Pulls & Integrated White Porcelain Basin! (bath_2 & bath_3!)
    const vx = 2.74;
    const van = makeMesh(new THREE.BoxGeometry(0.80, 0.56, 0.46), mats.greyGlossCab, 'MB_GreyVanity');
    van.position.set(vx, 0.54, zN + 0.24);
    mb.add(van);
    const vanSeam = makeMesh(new THREE.BoxGeometry(0.79, 0.010, 0.012), seamDark, 'MB_VanityDrawerSeam');
    vanSeam.position.set(vx, 0.54, zN + 0.472);
    mb.add(vanSeam);
    [0.42, 0.70].forEach((py, pi) => {
      const pull = makeMesh(new THREE.BoxGeometry(0.32, 0.014, 0.028), mats.chrome, `MB_VanityPull_${pi}`);
      pull.position.set(vx, py, zN + 0.486);
      mb.add(pull);
    });
    const basin = makeMesh(new THREE.BoxGeometry(0.82, 0.065, 0.48), mats.porcelain, 'MB_BasinTop');
    basin.position.set(vx, 0.85, zN + 0.25);
    mb.add(basin);
    const basinRecess = makeMesh(new THREE.BoxGeometry(0.52, 0.012, 0.30), mats.hallRug, 'MB_BasinBowl');
    basinRecess.position.set(vx, 0.882, zN + 0.27);
    mb.add(basinRecess);
    const faucet = makeMesh(new THREE.CylinderGeometry(0.014, 0.016, 0.14, 10), mats.chrome, 'MB_Faucet');
    faucet.position.set(vx, 0.94, zN + 0.10);
    mb.add(faucet);
    const faucetSpout = makeMesh(new THREE.BoxGeometry(0.024, 0.018, 0.11), mats.chrome, 'MB_FaucetSpout');
    faucetSpout.position.set(vx, 0.99, zN + 0.15);
    mb.add(faucetSpout);
    // Soap dispenser & cup on basin corner (bath_3.jpg!)
    const soap = makeMesh(new THREE.CylinderGeometry(0.032, 0.035, 0.13, 10), mats.porcelain, 'MB_SoapDispenser');
    soap.position.set(vx - 0.30, 0.95, zN + 0.14);
    tagClutter(soap);
    mb.add(soap);

    // Floating Illuminated Mirrored Medicine Cabinet with Warm Top LED Light Strip (bath_3.jpg!)
    const mirBody = makeMesh(new THREE.BoxGeometry(0.80, 0.78, 0.16), mats.whiteCab, 'MB_MirrorCabBody');
    mirBody.position.set(vx, 1.56, zN + 0.09);
    mb.add(mirBody);
    const mirGlass = makeMesh(new THREE.BoxGeometry(0.76, 0.74, 0.012), mats.mirror, 'MB_MirrorGlass');
    mirGlass.position.set(vx, 1.56, zN + 0.174);
    mb.add(mirGlass);
    const mirLed = makeMesh(new THREE.BoxGeometry(0.78, 0.04, 0.14), mats.lampGlow, 'MB_MirrorTopLight');
    mirLed.position.set(vx, 1.97, zN + 0.10);
    mb.add(mirLed);

    // --- 4b. NE CORNER: QUARTER-ROUND CURVED GLASS SHOWER CABIN (bath_2 & bath_5!) ---
    const shX = HOUSE.xMax - 0.02; // 4.33 (NE corner apex)
    const shZ = zN + 0.02;         // -1.97
    const shR = 0.86;              // ends cleanly at Z = -1.11 (7 cm North of East Window opening!)
    // True Quarter-Round Curved White Shower Tray (zero square corners sticking out!)
    const shTray = makeMesh(
      new THREE.CylinderGeometry(shR + 0.02, shR + 0.02, 0.09, 22, 1, false, Math.PI * 1.5, Math.PI / 2),
      mats.porcelain,
      'MB_QuarterRoundShowerTray'
    );
    shTray.position.set(shX, 0.045, shZ);
    mb.add(shTray);
    // Curved clear glass enclosure panels
    const shGlass = makeMesh(
      new THREE.CylinderGeometry(shR, shR, 1.92, 22, 1, true, Math.PI * 1.5, Math.PI / 2),
      mats.glassClear,
      'MB_ShowerGlassCurve'
    );
    shGlass.position.set(shX, 1.05, shZ);
    mb.add(shGlass);
    // Top & bottom curved chrome rails + vertical wall profiles
    [0.10, 2.01].forEach((ry, ri) => {
      const shRimGeo = new THREE.TorusGeometry(shR, 0.018, 8, 22, Math.PI / 2);
      shRimGeo.rotateX(Math.PI / 2);
      shRimGeo.rotateY(-Math.PI / 2);
      const rim = makeMesh(shRimGeo, mats.chrome, `MB_ShowerChromeRim_${ri}`);
      rim.position.set(shX, ry, shZ);
      mb.add(rim);
    });
    // Vertical chrome wall stiles & dual vertical chrome U-handles on the curved sliding doors (bath_5.jpg!)
    [[shX - shR, shZ], [shX, shZ + shR]].forEach(([px, pz], pi) => {
      const post = makeMesh(new THREE.BoxGeometry(0.032, 1.94, 0.032), mats.chrome, `MB_ShowerWallPost_${pi}`);
      post.position.set(px, 1.05, pz);
      mb.add(post);
    });
    [Math.PI * 1.71, Math.PI * 1.79].forEach((ang, hi) => {
      const hx = shX + Math.sin(ang) * (shR + 0.025);
      const hz = shZ + Math.cos(ang) * (shR + 0.025);
      const hdl = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 0.22, 8), mats.chrome, `MB_ShowerDoorHandle_${hi}`);
      hdl.position.set(hx, 1.05, hz);
      mb.add(hdl);
    });
    // Inside shower: chrome thermostatic mixer bar, tall vertical slide rail, overhead showerhead & 2 corner wire caddies (bath_5!)
    const shMixer = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.24, 12), mats.chrome, 'MB_ShowerMixer');
    shMixer.rotation.z = Math.PI / 2;
    shMixer.position.set(3.86, 1.08, zN + 0.08);
    mb.add(shMixer);
    const shRail = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 10), mats.chrome, 'MB_ShowerRail');
    shRail.position.set(3.86, 1.56, zN + 0.08);
    mb.add(shRail);
    const shHead = makeMesh(new THREE.CylinderGeometry(0.065, 0.045, 0.03, 14), mats.chrome, 'MB_ShowerHead');
    shHead.rotation.x = 0.45;
    shHead.position.set(3.86, 1.96, zN + 0.16);
    mb.add(shHead);
    [1.18, 1.48].forEach((cy, ci) => {
      const caddy = makeMesh(new THREE.BoxGeometry(0.22, 0.025, 0.14), mats.chrome, `MB_ShowerCaddy_${ci}`);
      caddy.position.set(4.18, cy, zN + 0.12);
      mb.add(caddy);
    });

    // --- 4c. SOUTH WALL: 3 TALL GLOSSY DARK-GREY CABINETS + TOP BATH TOY + HANGING TOWEL (bath_1, bath_2, bath_4, bath_5!) ---
    [2.16, 2.72, 3.28].forEach((cx, i) => {
      const cab = makeMesh(new THREE.BoxGeometry(0.50, 1.18, 0.30), mats.greyGlossCab, `MB_GreyWallCab_${i}`);
      cab.position.set(cx, 1.46, zS - 0.16);
      mb.add(cab);
    });
    // Cute yellow & blue bath toy resting on top of the East-most dark-grey wall cabinet (bath_1, bath_2, bath_3!)
    const toyBlue = makeMesh(new THREE.BoxGeometry(0.10, 0.10, 0.10), pottyBlue, 'MB_CabTopToy_Blue');
    toyBlue.position.set(3.38, 2.10, zS - 0.18);
    tagClutter(toyBlue);
    mb.add(toyBlue);
    const toyYel = makeMesh(new THREE.SphereGeometry(0.06, 10, 8), duckYellow, 'MB_CabTopToy_Yellow');
    toyYel.position.set(3.26, 2.11, zS - 0.18);
    tagClutter(toyYel);
    mb.add(toyYel);

    // Hanging dark-taupe bath towel on chrome hook East of the 3 wall cabinets (bath_5.jpg right & bath_3 mirror reflection!)
    const hHookS = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 10), mats.chrome, 'MB_TowelHookS');
    hHookS.rotation.x = Math.PI / 2;
    hHookS.position.set(3.86, 1.62, zS - 0.025);
    mb.add(hHookS);
    const towelS = makeMesh(new THREE.ConeGeometry(0.11, 0.72, 10), towelTaupe, 'MB_HangingTowelS');
    towelS.scale.set(1.0, 1.0, 0.45);
    towelS.position.set(3.86, 1.26, zS - 0.055);
    tagClutter(towelS);
    mb.add(towelS);

    // --- 4d. FLOOR ACCESSORIES: DIAGONAL WHITE BATHMAT, STEP-STOOL, WOVEN BASKET, PEDAL BIN & BLUE POTTY (bath_5.jpg!) ---
    const matBath = makeMesh(new THREE.BoxGeometry(0.68, 0.012, 0.50), mats.doorWhite, 'MB_WhiteMat');
    matBath.position.set(3.36, 0.008, -0.84);
    matBath.rotation.y = 0.48; // laid diagonally right outside curved shower door (bath_5.jpg!)
    matBath.castShadow = false;
    mb.add(matBath);

    const stool = makeMesh(new THREE.BoxGeometry(0.36, 0.24, 0.26), mats.doorWhite, 'MB_StepStool');
    stool.position.set(3.20, 0.12, -0.34);
    tagClutter(stool);
    mb.add(stool);

    const basket = makeMesh(new THREE.BoxGeometry(0.28, 0.22, 0.34), basketWeave, 'MB_WovenBasket');
    basket.position.set(3.98, 0.11, -0.84);
    basket.rotation.y = -0.18;
    tagClutter(basket);
    mb.add(basket);

    const pedalBin = makeMesh(new THREE.CylinderGeometry(0.095, 0.09, 0.26, 14), mats.porcelain, 'MB_PedalBin');
    pedalBin.position.set(4.12, 0.13, -0.34);
    tagClutter(pedalBin);
    mb.add(pedalBin);
    const pedalLid = makeMesh(new THREE.CylinderGeometry(0.098, 0.098, 0.025, 14), mats.chrome, 'MB_PedalBinLid');
    pedalLid.position.set(4.12, 0.265, -0.34);
    tagClutter(pedalLid);
    mb.add(pedalLid);

    const potty = makeMesh(new THREE.CylinderGeometry(0.105, 0.115, 0.14, 14), pottyBlue, 'MB_BluePotty');
    potty.position.set(3.82, 0.07, -0.32);
    tagClutter(potty);
    mb.add(potty);

    // --- 4e. CEILING SPOTLIGHTS & WHITE EXHAUST VENT (attached to ceilingGroup!) ---
    [[2.25, -1.05], [3.35, -1.05], [3.85, -1.55]].forEach(([sx, sz], i) => {
      const spot = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 12), mats.lampGlow, `MainBath_Spot_${i}`);
      spot.position.set(sx, H - 0.006, sz);
      ceilingGroup.add(spot);
    });
    const vent = makeMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.025, 16), mats.porcelain, 'MainBath_ExhaustVent');
    vent.position.set(3.65, H - 0.012, -0.45);
    ceilingGroup.add(vent);

    const oldBox = { x0: 1.61, x1: 4.35, z0: -1.99, z1: -0.06 };
    const newBox = { x0: NEW_NORTH.xCorridorE + wT / 2, x1: NEW_HOUSE.xMax, z0: NEW_NORTH.zBathN + wT / 2, z1: NEW_NORTH.zSeam };
    [mb, ceilingGroup].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(mb);
  }

  // ==================== 5. FRONT ENTRY FOYER & NORTH HALLWAY (Verified vs aud_foyer & foyer_2..7!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('Foyer');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const foyer = new THREE.Group();
    foyer.name = 'Room_FrontEntry_Foyer';
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xd0cec8, roughness: 0.7 });
    const plushBrown = new THREE.MeshStandardMaterial({ color: 0x8f5b38, roughness: 0.92 });
    const plushGrey = new THREE.MeshStandardMaterial({ color: 0x7b8088, roughness: 0.92 });

    // Pale-grey woven hall runner rug extending cleanly across the Kitchen & Living doorway intersection (foyer_2, foyer_4, aud_foyer!)
    const fRug = makeMesh(new THREE.BoxGeometry(2.32, 0.008, 0.92), mats.hallRug, 'Foyer_RunnerRug');
    fRug.position.set(2.14, 0.005, -3.04);
    fRug.castShadow = false;
    foyer.add(fRug);

    // Dark-walnut wooden baseboards along Foyer & North Hallway floor edges (foyer_2, foyer_3, aud_foyer!)
    [
      [2.95, 0.04, NORTH.zBathN - wT / 2 - 0.01, 2.74, 0.08, 0.018],   // Foyer South baseboard
      [3.20, 0.04, NORTH.zFoyerN + wT / 2 + 0.01, 2.26, 0.08, 0.018],  // Foyer North baseboard (East of Kitchen door)
      [0.81, 0.04, NORTH.zFoyerN + 0.07, 0.62, 0.08, 0.022],           // Hallway Wardrobe South baseboard (foyer_4!)
      [HOUSE.spineX + wT / 2 + 0.01, 0.04, -1.10, 0.018, 0.08, 2.08],  // North Hall West baseboard
      [NORTH.xCorridorE - wT / 2 - 0.01, 0.04, -1.62, 0.018, 0.08, 0.86], // North Hall East baseboard (N of Bath door)
    ].forEach(([bx, by, bz, dx, dy, dz], i) => {
      const bb = makeMesh(new THREE.BoxGeometry(dx, dy, dz), mats.darkWood, `Foyer_Baseboard_${i}`);
      bb.position.set(bx, by, bz);
      foyer.add(bb);
    });

    // --- 5a. SOUTH WALL: Dark-Green Swedish Spindle-Back Storage Bench ("Kökssoffa", foyer_5 & kent_3!) ---
    const bench = new THREE.Group();
    bench.name = 'Foyer_GreenSwedishBench';
    const bz = NORTH.zBathN - 0.30; // -2.35
    const bxC = 2.48;
    const bLen = 1.62;
    // Paneled green storage box base + legs
    const bBase = makeMesh(new THREE.BoxGeometry(bLen, 0.42, 0.44), mats.greenBench, 'Bench_Box');
    bBase.position.set(bxC, 0.23, bz);
    bench.add(bBase);
    // Scalloped end armrest wings rising cleanly on West & East ends (foyer_5.jpg!)
    [-bLen / 2 + 0.025, bLen / 2 - 0.025].forEach((ex, ei) => {
      const armEnd = makeMesh(new THREE.BoxGeometry(0.05, 0.72, 0.46), mats.greenBench, `Bench_EndArm_${ei}`);
      armEnd.position.set(bxC + ex, 0.38, bz);
      bench.add(armEnd);
      const armCap = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.46, 10), mats.greenBench, `Bench_ArmCap_${ei}`);
      armCap.rotation.x = Math.PI / 2;
      armCap.position.set(bxC + ex, 0.74, bz);
      bench.add(armCap);
    });
    // Dark-brown padded leather seat cushion + dark backpack resting on West end (foyer_5.jpg!)
    const bSeat = makeMesh(new THREE.BoxGeometry(bLen - 0.10, 0.065, 0.42), mats.brownLeather, 'Bench_LeatherSeat');
    bSeat.position.set(bxC, 0.47, bz);
    bench.add(bSeat);
    const bag = makeMesh(new THREE.BoxGeometry(0.32, 0.16, 0.28), mats.castIron, 'Bench_Backpack');
    bag.position.set(bxC - 0.52, 0.56, bz);
    bag.rotation.y = 0.24;
    tagClutter(bag);
    bench.add(bag);
    // Authentic Swedish spindle backrest: top green rail + 13 individual vertical green spindles! (foyer_5.jpg!)
    const backZ = NORTH.zBathN - 0.10;
    const bTopRail = makeMesh(new THREE.BoxGeometry(bLen, 0.055, 0.042), mats.greenBench, 'Bench_BackTopRail');
    bTopRail.position.set(bxC, 0.80, backZ);
    bench.add(bTopRail);
    for (let sp = 0; sp < 13; sp++) {
      const sx = bxC - (bLen / 2 - 0.12) + (sp / 12) * (bLen - 0.24);
      const spindle = makeMesh(new THREE.BoxGeometry(0.026, 0.34, 0.022), mats.greenBench, `Bench_Spindle_${sp}`);
      spindle.position.set(sx, 0.62, backZ);
      bench.add(spindle);
    }
    foyer.add(bench);

    // Tiered Decorative Brass & Glass Wall Sconce / Key Shelf on West end of South Foyer wall (foyer_5.jpg & kit_3.jpg!)
    const sconce = new THREE.Group();
    sconce.name = 'Foyer_WallKeySconce';
    sconce.position.set(1.82, 1.38, NORTH.zBathN - 0.08);
    const scSpine = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.52, 8), mats.brass, 'Sconce_Spine');
    sconce.add(scSpine);
    [-0.18, 0.04].forEach((sy, si) => {
      const shelf = makeMesh(new THREE.BoxGeometry(0.18, 0.014, 0.11), mats.glassClear, `Sconce_Shelf_${si}`);
      shelf.position.set(0, sy, -0.055);
      sconce.add(shelf);
    });
    [-0.06, 0.06].forEach((rx, ri) => {
      const ring = makeMesh(new THREE.TorusGeometry(0.048, 0.006, 8, 16), mats.brass, `Sconce_Ring_${ri}`);
      ring.position.set(rx, 0.22, -0.02);
      sconce.add(ring);
    });
    foyer.add(sconce);

    // Large Gold-Framed Painterly Abstract Painting above the Green Bench (foyer_5 & kent_3!)
    const artF = makeMesh(new THREE.BoxGeometry(0.86, 0.98, 0.028), mats.brass, 'Foyer_GoldArtFrame');
    artF.position.set(2.64, 1.50, NORTH.zBathN - 0.08);
    foyer.add(artF);
    const artC = makeMesh(new THREE.BoxGeometry(0.76, 0.88, 0.012), mats.foyerAbstractArt, 'Foyer_AbstractArt');
    artC.position.set(2.64, 1.50, NORTH.zBathN - 0.096);
    foyer.add(artC);

    // Classic White Bent-Steel Freestanding Coat Rack / Hat Stand ("klädhängare") in SE corner (replaces sheet-covered stand — matches user photo!)
    const coatStand = new THREE.Group();
    coatStand.name = 'Foyer_WhiteBentSteelCoatRack';
    coatStand.position.set(3.64, 0, NORTH.zBathN - 0.42);
    const whiteSteelMat = new THREE.MeshStandardMaterial({ name: 'CoatRack_WhiteSteel', color: 0xf7f7f4, roughness: 0.24, metalness: 0.16 });

    // Central slender vertical white steel pole (Y = 0.34 .. 1.66)
    const pole = makeMesh(new THREE.CylinderGeometry(0.015, 0.016, 1.34, 14), whiteSteelMat, 'CoatRack_Pole');
    pole.position.y = 1.01;
    coatStand.add(pole);

    // Circular white umbrella-holder ring at Y = 0.43 + 4 curved inner support arches + 4 sweeping floor legs
    const umbRing = makeMesh(new THREE.TorusGeometry(0.155, 0.011, 10, 28), whiteSteelMat, 'CoatRack_UmbrellaRing');
    umbRing.rotation.x = Math.PI / 2;
    umbRing.position.y = 0.43;
    coatStand.add(umbRing);

    for (let li = 0; li < 4; li++) {
      const ang = (li / 4) * Math.PI * 2 + Math.PI / 4;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Sweeping S-curved leg descending from central pole -> outward -> floor tip
      const legCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 0.014, 0.44, sa * 0.014),
        new THREE.Vector3(ca * 0.055, 0.35, sa * 0.055),
        new THREE.Vector3(ca * 0.16, 0.22, sa * 0.16),
        new THREE.Vector3(ca * 0.245, 0.075, sa * 0.245),
        new THREE.Vector3(ca * 0.275, 0.012, sa * 0.275),
      ]);
      const legMesh = makeMesh(new THREE.TubeGeometry(legCurve, 18, 0.010, 8, false), whiteSteelMat, `CoatRack_Leg_${li}`);
      coatStand.add(legMesh);
      const footCap = makeMesh(new THREE.SphereGeometry(0.011, 8, 6), whiteSteelMat, `CoatRack_Foot_${li}`);
      footCap.position.set(ca * 0.275, 0.011, sa * 0.275);
      coatStand.add(footCap);

      // Graceful curved inner cloverleaf arch inside umbrella ring connecting pole to ring
      const aMid = ang + Math.PI / 4;
      const archCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 0.015, 0.42, sa * 0.015),
        new THREE.Vector3(Math.cos(aMid) * 0.095, 0.43, Math.sin(aMid) * 0.095),
        new THREE.Vector3(ca * 0.152, 0.43, sa * 0.152),
      ]);
      coatStand.add(makeMesh(new THREE.TubeGeometry(archCurve, 12, 0.0085, 8, false), whiteSteelMat, `CoatRack_RingArch_${li}`));
    }

    // 6 graceful sweeping white S-curved tubular coat/hat hook arms arranged radially (60° apart) at top!
    for (let ai = 0; ai < 6; ai++) {
      const ang = (ai / 6) * Math.PI * 2 + 0.25;
      const ca = Math.cos(ang);
      const sa = Math.sin(ang);
      // Lower small upturned coat hook curving out from pole at Y=1.34..1.42
      const lowHookCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 0.016, 1.44, sa * 0.016),
        new THREE.Vector3(ca * 0.048, 1.355, sa * 0.048),
        new THREE.Vector3(ca * 0.095, 1.352, sa * 0.095),
        new THREE.Vector3(ca * 0.118, 1.395, sa * 0.118),
      ]);
      coatStand.add(makeMesh(new THREE.TubeGeometry(lowHookCurve, 14, 0.0095, 8, false), whiteSteelMat, `CoatRack_LowHook_${ai}`));
      const lowTip = makeMesh(new THREE.SphereGeometry(0.011, 8, 6), whiteSteelMat, `CoatRack_LowTip_${ai}`);
      lowTip.position.set(ca * 0.118, 1.395, sa * 0.118);
      coatStand.add(lowTip);

      // Tall sweeping upper arm flaring outward and curling over into a classic rounded shepherd's-crook hat hook!
      const upArmCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ca * 0.016, 1.42, sa * 0.016),
        new THREE.Vector3(ca * 0.095, 1.54, sa * 0.095),
        new THREE.Vector3(ca * 0.215, 1.69, sa * 0.215),
        new THREE.Vector3(ca * 0.260, 1.78, sa * 0.260),
        new THREE.Vector3(ca * 0.215, 1.825, sa * 0.215),
        new THREE.Vector3(ca * 0.165, 1.785, sa * 0.165),
      ]);
      coatStand.add(makeMesh(new THREE.TubeGeometry(upArmCurve, 22, 0.010, 8, false), whiteSteelMat, `CoatRack_UpArm_${ai}`));
      const upTip = makeMesh(new THREE.SphereGeometry(0.0115, 8, 6), whiteSteelMat, `CoatRack_UpTip_${ai}`);
      upTip.position.set(ca * 0.165, 1.785, sa * 0.165);
      coatStand.add(upTip);
    }
    const topCap = makeMesh(new THREE.SphereGeometry(0.017, 10, 8), whiteSteelMat, 'CoatRack_TopFinial');
    topCap.position.y = 1.68;
    coatStand.add(topCap);
    foyer.add(coatStand);

    // Swedish Folk-Art Green Wall Peg Rack with Red Cottage ("stuga") & Tree + Hanging Checkered Bag + Black Cylindrical Door Stop on SE wall (user photo!)
    const cottageRack = new THREE.Group();
    cottageRack.name = 'Foyer_SwedishCottagePegRack';
    cottageRack.position.set(4.06, 0.78, NORTH.zBathN - 0.08);
    const pegBar = makeMesh(new THREE.BoxGeometry(0.38, 0.055, 0.024), mats.greenBench, 'CottageRack_Bar');
    const stuga = makeMesh(new THREE.BoxGeometry(0.14, 0.09, 0.020), mats.redCloth, 'CottageRack_RedHouse');
    stuga.position.set(-0.02, 0.072, 0);
    const stugaRoof = makeMesh(new THREE.BoxGeometry(0.16, 0.026, 0.024), mats.castIron, 'CottageRack_Roof');
    stugaRoof.position.set(-0.02, 0.125, 0);
    const stugaTree = makeMesh(new THREE.SphereGeometry(0.042, 10, 8), mats.greenBench, 'CottageRack_Tree');
    stugaTree.scale.set(1.0, 1.15, 0.35);
    stugaTree.position.set(0.095, 0.10, 0);
    cottageRack.add(pegBar, stuga, stugaRoof, stugaTree);
    [-0.13, -0.04, 0.05, 0.14].forEach((px, pi) => {
      const peg = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.036, 8), mats.greenBench, `CottageRack_Peg_${pi}`);
      peg.rotation.x = Math.PI / 2;
      peg.position.set(px, 0, -0.024);
      cottageRack.add(peg);
    });
    // Hanging small checkered cloth pouch dangling from right peg
    const bagStrap = makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.24, 6), mats.hallRug, 'CottageRack_BagStrap');
    bagStrap.position.set(0.05, -0.14, -0.03);
    const bagPouch = makeMesh(new THREE.BoxGeometry(0.11, 0.15, 0.045), mats.greyRug, 'CottageRack_BagPouch');
    bagPouch.position.set(0.05, -0.32, -0.03);
    bagPouch.rotation.z = -0.10;
    tagClutter(bagStrap);
    tagClutter(bagPouch);
    cottageRack.add(bagStrap, bagPouch);
    foyer.add(cottageRack);

    const chime = makeMesh(new THREE.BoxGeometry(0.18, 0.22, 0.055), mats.floorLaundryLight, 'Foyer_DoorbellChime');
    chime.position.set(3.84, 2.08, NORTH.zBathN - 0.09);
    foyer.add(chime);
    // Cylindrical black fabric "DOOR STOP" weight resting in SE corner on diagonal beige tiles
    const doorStop = makeMesh(new THREE.CylinderGeometry(0.072, 0.078, 0.18, 14), mats.castIron, 'Foyer_BlackDoorStop');
    doorStop.position.set(4.14, 0.09, NORTH.zBathN - 0.20);
    tagClutter(doorStop);
    foyer.add(doorStop);

    // --- 5b. NORTH WALL: Built-In Hallway Wardrobe, Arched Walnut Mirror & Swedish Hatthylla Coat Rack (aud_foyer & foyer_7!) ---
    // Built-In Hallway Wardrobe at the North end of the Hallway next to the Kitchen Entrance (X: +0.51..+1.11, Z: -4.45..-3.95)
    const hallWardrobe = new THREE.Group();
    hallWardrobe.name = 'Hallway_BuiltIn_Wardrobe';
    const hwBody = makeMesh(new THREE.BoxGeometry(0.60, H, 0.54), mats.whiteCab, 'HallWardrobe_Enclosure');
    hwBody.position.set(0.81, H / 2, -4.22);
    hallWardrobe.add(hwBody);
    const hwDoor = makeMesh(new THREE.BoxGeometry(0.56, 2.08, 0.03), mats.doorWhite, 'HallWardrobe_Door');
    hwDoor.position.set(0.81, 1.12, NORTH.zFoyerN + 0.05);
    hallWardrobe.add(hwDoor);
    const hwSeam = makeMesh(new THREE.BoxGeometry(0.58, 2.10, 0.01), seamMat, 'HallWardrobe_DoorSeam');
    hwSeam.position.set(0.81, 1.12, NORTH.zFoyerN + 0.038);
    hallWardrobe.add(hwSeam);
    const hwHandle = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 8), mats.chrome, 'HallWardrobe_Handle');
    hwHandle.position.set(1.03, 1.08, NORTH.zFoyerN + 0.075);
    hallWardrobe.add(hwHandle);
    foyer.add(hallWardrobe);

    // Tall Vintage Arched-Pediment Walnut Mirror & Console Shelf + Plush Stuffed Bears! (aud_foyer.jpg & foyer_7.jpg!)
    const archMir = new THREE.Group();
    archMir.name = 'Foyer_VintageArchedMirror';
    archMir.position.set(2.58, 0, NORTH.zFoyerN + 0.09);
    // Main tall walnut frame body (Y = 0.08..1.88)
    const mBody = makeMesh(new THREE.BoxGeometry(0.62, 1.80, 0.045), mats.darkWood, 'Mirror_WalnutFrame');
    mBody.position.y = 0.98;
    archMir.add(mBody);
    // Carved arched swan-neck crown pediment (explicit 2D extruded arch rising Y = 1.90..2.08, aud_foyer.jpg & foyer_7.jpg!)
    const mCornice = makeMesh(new THREE.BoxGeometry(0.70, 0.045, 0.068), mats.darkWood, 'Mirror_CrownCornice');
    mCornice.position.y = 1.89;
    archMir.add(mCornice);
    const archShape = new THREE.Shape();
    archShape.moveTo(-0.31, 0);
    archShape.quadraticCurveTo(-0.22, 0.03, -0.15, 0.12);
    archShape.quadraticCurveTo(0, 0.22, 0.15, 0.12);
    archShape.quadraticCurveTo(0.22, 0.03, 0.31, 0);
    archShape.closePath();
    const archGeo = new THREE.ExtrudeGeometry(archShape, { depth: 0.052, bevelEnabled: false });
    const mArch = makeMesh(archGeo, mats.darkWood, 'Mirror_ArchCrown');
    mArch.position.set(0, 1.91, -0.026);
    archMir.add(mArch);
    // Tall mirror glass + lower wooden console shelf
    const fMirG = makeMesh(new THREE.BoxGeometry(0.48, 1.32, 0.012), mats.mirror, 'Foyer_ArchedMirrorGlass');
    fMirG.position.set(0, 1.18, 0.024);
    archMir.add(fMirG);
    const fMirShelf = makeMesh(new THREE.BoxGeometry(0.62, 0.036, 0.24), mats.darkWood, 'Foyer_MirrorShelf');
    fMirShelf.position.set(0, 0.44, 0.11);
    archMir.add(fMirShelf);
    // Cute brown & grey plush teddy bears (seated body, head & ears — aud_foyer.jpg!)
    function makePlushBear(mat, scale, name) {
      const b = new THREE.Group();
      b.name = name;
      const body = makeMesh(new THREE.SphereGeometry(0.065 * scale, 10, 8), mat, `${name}_Body`);
      body.scale.set(1.0, 1.12, 0.88);
      body.position.y = 0.068 * scale;
      b.add(body);
      const head = makeMesh(new THREE.SphereGeometry(0.048 * scale, 10, 8), mat, `${name}_Head`);
      head.position.set(0, 0.165 * scale, 0.01 * scale);
      b.add(head);
      [-1, 1].forEach((s, ei) => {
        const ear = makeMesh(new THREE.SphereGeometry(0.018 * scale, 8, 6), mat, `${name}_Ear_${ei}`);
        ear.position.set(s * 0.036 * scale, 0.205 * scale, 0.005 * scale);
        b.add(ear);
        const leg = makeMesh(new THREE.SphereGeometry(0.024 * scale, 8, 6), mat, `${name}_Leg_${ei}`);
        leg.scale.set(0.85, 0.85, 1.4);
        leg.position.set(s * 0.038 * scale, 0.024 * scale, 0.055 * scale);
        b.add(leg);
      });
      return b;
    }
    const bear1 = makePlushBear(plushBrown, 1.05, 'Foyer_PlushBear_Shelf');
    bear1.position.set(0.08, 0.458, 0.11);
    bear1.rotation.y = 0.25;
    tagClutter(bear1);
    archMir.add(bear1);
    const bear2 = makePlushBear(plushGrey, 0.95, 'Foyer_PlushBear_Floor');
    bear2.position.set(0.39, 0.004, 0.13);
    bear2.rotation.y = -0.35;
    tagClutter(bear2);
    archMir.add(bear2);
    foyer.add(archMir);

    // Authentic Swedish Dark-Walnut "Hatthylla" Coat Rack with Chrome Bars & 6 Wooden Hangers! (aud_foyer & foyer_7!)
    const rack = new THREE.Group();
    rack.name = 'Foyer_Swedish_Hatthylla';
    rack.position.set(3.68, 1.74, NORTH.zFoyerN + 0.22);
    // Left & right open walnut side brackets
    [-0.42, 0.42].forEach((rx, ri) => {
      const br = makeMesh(new THREE.BoxGeometry(0.032, 0.22, 0.28), mats.darkWood, `Hatthylla_Side_${ri}`);
      br.position.set(rx, 0, 0);
      rack.add(br);
    });
    // Back walnut rail + upper chrome hat-rack bars + lower chrome hanger rod
    const rBack = makeMesh(new THREE.BoxGeometry(0.86, 0.16, 0.028), mats.darkWood, 'Hatthylla_BackRail');
    rBack.position.set(0, 0.02, -0.13);
    rack.add(rBack);
    [-0.04, 0.04, 0.11].forEach((rz, zi) => {
      const bar = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.84, 8), mats.chrome, `Hatthylla_HatBar_${zi}`);
      bar.rotation.z = Math.PI / 2;
      bar.position.set(0, 0.08, rz);
      rack.add(bar);
    });
    const hangRod = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 0.84, 10), mats.chrome, 'Hatthylla_HangerRod');
    hangRod.rotation.z = Math.PI / 2;
    hangRod.position.set(0, -0.09, 0.02);
    rack.add(hangRod);
    // 6 dark-wood triangular coat hangers dangling neatly from the chrome rod (aud_foyer.jpg & foyer_7.jpg!)
    for (let h = 0; h < 6; h++) {
      const hg = new THREE.Group();
      hg.position.set(-0.26 + h * 0.105, -0.10, 0.02);
      hg.rotation.y = 0.28;
      const hook = makeMesh(new THREE.CylinderGeometry(0.004, 0.004, 0.06, 6), mats.chrome, `HangerHook_${h}`);
      hook.position.y = -0.02;
      hg.add(hook);
      const botBar = makeMesh(new THREE.BoxGeometry(0.012, 0.012, 0.36), mats.darkWood, `HangerBot_${h}`);
      botBar.position.y = -0.17;
      hg.add(botBar);
      [-1, 1].forEach((s, si) => {
        const arm = makeMesh(new THREE.BoxGeometry(0.012, 0.014, 0.20), mats.darkWood, `HangerArm_${h}_${si}`);
        arm.position.set(0, -0.11, s * 0.09);
        arm.rotation.x = s * 0.56;
        hg.add(arm);
      });
      rack.add(hg);
    }
    foyer.add(rack);

    // White ribbed wall radiator beneath Hatthylla (aud_foyer & foyer_7!)
    const foyerRad = makeMesh(new THREE.BoxGeometry(0.76, 0.44, 0.075), mats.whiteCab, 'Foyer_Radiator');
    foyerRad.position.set(3.74, 0.36, NORTH.zFoyerN + 0.10);
    foyer.add(foyerRad);

    // --- 5c. NORTH HALLWAY CORRIDOR WALL ART (foyer_2.jpg & foyer_3.jpg!) ---
    // Two stacked black-framed prints with white mats on East wall right North of Main Bathroom door (foyer_2.jpg!)
    [1.62, 1.18].forEach((fy, fi) => {
      const fr = makeMesh(new THREE.BoxGeometry(0.02, 0.36, 0.28), mats.castIron, `HallEast_Frame_${fi}`);
      fr.position.set(NORTH.xCorridorE - wT / 2 - 0.012, fy, -1.66);
      foyer.add(fr);
      const matB = makeMesh(new THREE.BoxGeometry(0.01, 0.30, 0.22), mats.doorWhite, `HallEast_Mat_${fi}`);
      matB.position.set(NORTH.xCorridorE - wT / 2 - 0.022, fy, -1.66);
      foyer.add(matB);
      const pic = makeMesh(
        new THREE.BoxGeometry(0.008, 0.20, 0.14),
        new THREE.MeshStandardMaterial({ color: fi === 0 ? 0x6f7a72 : 0x5d6c7a, roughness: 0.7 }),
        `HallEast_Pic_${fi}`
      );
      pic.position.set(NORTH.xCorridorE - wT / 2 - 0.026, fy, -1.66);
      foyer.add(pic);
    });

    // Black-framed print + 2 small white hanging ceramic plant cones on West wall South of Living Room doorway (foyer_3.jpg!)
    const hwFrame = makeMesh(new THREE.BoxGeometry(0.02, 0.44, 0.34), mats.castIron, 'HallWest_Frame');
    hwFrame.position.set(HOUSE.spineX + wT / 2 + 0.012, 1.56, -1.78);
    foyer.add(hwFrame);
    const hwMat = makeMesh(new THREE.BoxGeometry(0.01, 0.36, 0.26), mats.doorWhite, 'HallWest_Mat');
    hwMat.position.set(HOUSE.spineX + wT / 2 + 0.022, 1.56, -1.78);
    foyer.add(hwMat);
    const hwPic = makeMesh(
      new THREE.BoxGeometry(0.008, 0.26, 0.18),
      new THREE.MeshStandardMaterial({ color: 0x4f6d8c, roughness: 0.65 }),
      'HallWest_Pic'
    );
    hwPic.position.set(HOUSE.spineX + wT / 2 + 0.026, 1.56, -1.78);
    foyer.add(hwPic);
    [-1.24, -1.10].forEach((cz, ci) => {
      const cone = makeMesh(new THREE.ConeGeometry(0.04, 0.16, 10), mats.porcelain, `HallWest_PlantCone_${ci}`);
      cone.rotation.x = Math.PI;
      cone.position.set(HOUSE.spineX + wT / 2 + 0.05, 1.48 - ci * 0.08, cz);
      tagClutter(cone);
      foyer.add(cone);
      const leaf = makeMesh(new THREE.DodecahedronGeometry(0.05, 0), mats.plantGreen, `HallWest_PlantLeaf_${ci}`);
      leaf.position.set(HOUSE.spineX + wT / 2 + 0.05, 1.58 - ci * 0.08, cz);
      tagClutter(leaf);
      foyer.add(leaf);
    });

    // --- 5d. WARM BRASS-RIMMED ROUND CEILING DOME LAMPS (Foyer + North Hallway, aud_foyer.jpg & kent_3.jpg!) ---
    [[3.15, -3.00, 'Foyer'], [1.00, -1.15, 'NorthHall']].forEach(([lx, lz, tag]) => {
      const dome = new THREE.Group();
      dome.name = `${tag}_CeilingDomeLamp`;
      dome.position.set(lx, H, lz);
      const rim = makeMesh(new THREE.CylinderGeometry(0.18, 0.19, 0.045, 22), mats.brass, `${tag}_LampRim`);
      rim.position.y = -0.022;
      dome.add(rim);
      const glass = makeMesh(new THREE.SphereGeometry(0.165, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, `${tag}_LampGlass`);
      glass.scale.set(1, 0.55, 1);
      glass.position.y = -0.04;
      dome.add(glass);
      ceilingGroup.add(dome);
    });

    const oldBox = { x0: 0.51, x1: 4.35, z0: -3.89, z1: -2.11 };
    const newBox = { x0: NEW_HOUSE.spineX + wT / 2, x1: NEW_HOUSE.xMax, z0: NEW_NORTH.zFoyerN + wT / 2, z1: NEW_NORTH.zBathN - wT / 2 };
    [foyer, ceilingGroup].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(foyer);
  }

  // ==================== 6. LIVING ROOM & FORMAL CHRISTMAS DINING (4.48 × 5.89 m!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('Living');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const liv = new THREE.Group();
    liv.name = 'Room_Living_And_ChristmasDining';
    const plaidGreenMat = new THREE.MeshStandardMaterial({ color: 0x5c8b68, roughness: 0.92 });
    const plaidBlueMat = new THREE.MeshStandardMaterial({ color: 0x9ab2c4, roughness: 0.92 });
    const snackGoldMat = new THREE.MeshStandardMaterial({ color: 0xd99b3c, roughness: 0.72 });
    const toyBinClear = new THREE.MeshStandardMaterial({ color: 0xd8e2ec, roughness: 0.25, transparent: true, opacity: 0.56 });

    // --- 6a. SOUTH HALF: SPACIOUS LOUNGE, WOOD STOVE, OPEN-SHELF TV BENCH, LAMPS & PAINTINGS ---
    // Black Cast-Iron Freestanding Wood-Burning Stove on 4 Short Legs + Terracotta Hearth + Firewood Carry Bag! (liv_1 & liv_2!)
    const stove = new THREE.Group();
    stove.name = 'Living_WoodBurningStove';
    const hearth = makeMesh(new THREE.BoxGeometry(0.82, 0.018, 0.86), mats.floorTerra, 'Stove_HearthTiles');
    hearth.position.set(0.00, 0.009, -1.65);
    hearth.castShadow = false;
    stove.add(hearth);
    // Stove body lifted on 4 cast-iron legs with dark glass firebox door & silver handle (liv_1 bottom-left!)
    const stoveBox = makeMesh(new THREE.BoxGeometry(0.46, 0.76, 0.44), mats.castIron, 'Stove_CastIronBody');
    stoveBox.position.set(0.08, 0.58, -1.65);
    stove.add(stoveBox);
    [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]].forEach(([lx, lz], li) => {
      const leg = makeMesh(new THREE.BoxGeometry(0.05, 0.22, 0.05), mats.castIron, `Stove_Leg_${li}`);
      leg.position.set(0.08 + lx, 0.12, -1.65 + lz);
      stove.add(leg);
    });
    const stoveGlass = makeMesh(new THREE.BoxGeometry(0.02, 0.36, 0.28), mats.tvScreen, 'Stove_GlassDoor');
    stoveGlass.position.set(-0.155, 0.62, -1.65);
    stove.add(stoveGlass);
    const stoveHdl = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.10, 8), mats.chrome, 'Stove_DoorHandle');
    stoveHdl.position.set(-0.17, 0.62, -1.49);
    stove.add(stoveHdl);
    const stoveFlue = makeMesh(new THREE.CylinderGeometry(0.075, 0.075, 1.48, 16), mats.castIron, 'Stove_FluePipe');
    stoveFlue.position.set(0.08, 1.69, -1.65);
    stove.add(stoveFlue);
    // Yellow reusable firewood bag filled with split logs sitting South of stove (liv_2 bottom-left!)
    const logBag = makeMesh(new THREE.BoxGeometry(0.36, 0.34, 0.34), mats.bagYellow, 'Stove_FirewoodBag');
    logBag.position.set(0.12, 0.17, -1.16);
    logBag.rotation.y = 0.28;
    tagClutter(logBag);
    stove.add(logBag);
    for (let lg = 0; lg < 3; lg++) {
      const fLog = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.28, 7), mats.firewood, `Bag_Log_${lg}`);
      fLog.position.set(0.06 + lg * 0.06, 0.34, -1.16 + (lg % 2) * 0.06);
      fLog.rotation.z = (lg - 1) * 0.2;
      tagClutter(fLog);
      stove.add(fLog);
    }
    liv.add(stove);

    // Open-Shelf Dark Walnut TV Console on 4 Tapered Legs + Big Flat-Screen TV + Two Small Matted Frames East of TV! (aud_living_tv & liv_2!)
    const tvGroup = new THREE.Group();
    tvGroup.name = 'Living_TV_Console_And_Set';
    tvGroup.position.set(-1.78, 0, NORTH.zSeam - 0.24);
    const tvTop = makeMesh(new THREE.BoxGeometry(1.62, 0.035, 0.44), mats.darkWood, 'TVBench_Top');
    tvTop.position.y = 0.46;
    tvGroup.add(tvTop);
    const tvMid = makeMesh(new THREE.BoxGeometry(1.58, 0.025, 0.40), mats.darkWood, 'TVBench_Shelf');
    tvMid.position.y = 0.31;
    tvGroup.add(tvMid);
    const tvDrawers = makeMesh(new THREE.BoxGeometry(1.60, 0.20, 0.42), mats.darkWood, 'TVBench_LowerDrawers');
    tvDrawers.position.y = 0.20;
    tvGroup.add(tvDrawers);
    [-0.78, 0.0, 0.78].forEach((sx, si) => {
      const side = makeMesh(new THREE.BoxGeometry(0.03, 0.16, 0.42), mats.darkWood, `TVBench_Div_${si}`);
      side.position.set(sx, 0.38, 0);
      tvGroup.add(side);
    });
    [[-0.74, -0.17], [0.74, -0.17], [-0.74, 0.17], [0.74, 0.17]].forEach(([lx, lz], li) => {
      const l = makeMesh(new THREE.CylinderGeometry(0.016, 0.011, 0.11, 8), mats.darkWood, `TVBench_Leg_${li}`);
      l.position.set(lx, 0.055, lz);
      tvGroup.add(l);
    });
    // Cream decorative boat bowl in left open cubby + black media box in right cubby (aud_living_tv!)
    const tvBowl = makeMesh(new THREE.BoxGeometry(0.38, 0.06, 0.14), mats.floorLaundryLight, 'TVBench_DecorBowl');
    tvBowl.position.set(-0.40, 0.355, 0.02);
    tagClutter(tvBowl);
    tvGroup.add(tvBowl);
    const tvBox = makeMesh(new THREE.BoxGeometry(0.28, 0.045, 0.18), mats.castIron, 'TVBench_MediaBox');
    tvBox.position.set(0.42, 0.345, 0.02);
    tagClutter(tvBox);
    tvGroup.add(tvBox);
    const tv = makeMesh(new THREE.BoxGeometry(1.50, 0.84, 0.045), mats.tvScreen, 'Living_BigTV');
    tv.position.set(0, 0.91, 0.02);
    tvGroup.add(tv);
    liv.add(tvGroup);

    // Two small cream-matted framed prints hanging asymmetrically on dark South wall East of TV (liv_2.jpg!)
    [[-0.78, 1.54, 0.28, 0.30], [-0.46, 1.46, 0.24, 0.26]].forEach(([fx, fy, fw, fh], fi) => {
      const fr = makeMesh(new THREE.BoxGeometry(fw, fh, 0.018), mats.oakWood, `Living_SouthPrintFrame_${fi}`);
      fr.position.set(fx, fy, NORTH.zSeam - 0.018);
      liv.add(fr);
      const mt = makeMesh(new THREE.BoxGeometry(fw - 0.03, fh - 0.03, 0.01), mats.floorLaundryLight, `Living_SouthPrintMat_${fi}`);
      mt.position.set(fx, fy, NORTH.zSeam - 0.026);
      liv.add(mt);
      const pic = makeMesh(new THREE.BoxGeometry(fw - 0.12, fh - 0.12, 0.008), mats.darkWood, `Living_SouthPrintPic_${fi}`);
      pic.position.set(fx, fy, NORTH.zSeam - 0.030);
      liv.add(pic);
    });

    // Tall SW Corner Uplight Torchiere Floor Lamp between TV & SW Armchair! (aud_living_tv & kent_1!)
    const torch = new THREE.Group();
    torch.name = 'Living_SW_TorchiereLamp';
    torch.position.set(-2.72, 0, NORTH.zSeam - 0.26);
    const tBase = makeMesh(new THREE.CylinderGeometry(0.14, 0.15, 0.025, 16), mats.castIron, 'Torch_Base');
    tBase.position.y = 0.012;
    torch.add(tBase);
    const tPole = makeMesh(new THREE.CylinderGeometry(0.014, 0.016, 1.66, 10), mats.castIron, 'Torch_Pole');
    tPole.position.y = 0.84;
    torch.add(tPole);
    const tBowl = makeMesh(new THREE.SphereGeometry(0.17, 16, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, 'Torch_UplightBowl');
    tBowl.scale.set(1, 0.65, 1);
    tBowl.position.y = 1.74;
    torch.add(tBowl);
    liv.add(torch);

    // Vintage Frosted-Glass Alabaster Bowl Semi-Flush Ceiling Lamp over Coffee Table (aud_living_tv & liv_1!)
    const louLamp = new THREE.Group();
    louLamp.name = 'Living_AlabasterLoungeLamp';
    louLamp.position.set(-1.78, H, -1.38);
    const llStem = makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.22, 10), mats.chrome, 'LoungeLamp_Stem');
    llStem.position.y = -0.11;
    louLamp.add(llStem);
    const llBowl = makeMesh(new THREE.SphereGeometry(0.28, 22, 14, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, 'LoungeLamp_Bowl');
    llBowl.scale.set(1.0, 0.52, 1.0);
    llBowl.position.y = -0.18;
    louLamp.add(llBowl);
    const llCap = makeMesh(new THREE.SphereGeometry(0.032, 10, 8), mats.castIron, 'LoungeLamp_Finial');
    llCap.position.y = -0.33;
    louLamp.add(llCap);
    ceilingGroup.add(louLamp);

    // Generous Grey Lounge Rug + Oval Clear Glass Coffee Table with Festive White/Red-Border Runner, Tablet & Remote! (aud_living_tv!)
    const lRug = makeMesh(new THREE.BoxGeometry(2.24, 0.008, 1.66), mats.greyRug, 'Living_LoungeRug');
    lRug.position.set(-1.78, 0.005, -1.42);
    lRug.castShadow = false;
    liv.add(lRug);
    const gTop = makeMesh(new THREE.CylinderGeometry(0.50, 0.50, 0.016, 28), mats.glassClear, 'CoffeeTable_GlassTop');
    gTop.scale.set(1.22, 1.0, 0.88);
    gTop.position.set(-1.78, 0.46, -1.38);
    liv.add(gTop);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const l = makeMesh(new THREE.CylinderGeometry(0.012, 0.010, 0.45, 8), mats.castIron, `CT_Leg_${i}`);
      l.position.set(-1.78 + Math.cos(a) * 0.44, 0.225, -1.38 + Math.sin(a) * 0.30);
      liv.add(l);
    }
    const ctCloth = makeMesh(new THREE.BoxGeometry(0.56, 0.006, 0.38), mats.doorWhite, 'CoffeeTable_WhiteRunner');
    ctCloth.position.set(-1.78, 0.472, -1.38);
    tagClutter(ctCloth);
    liv.add(ctCloth);
    const ctBorder = makeMesh(new THREE.BoxGeometry(0.52, 0.007, 0.34), mats.redCloth, 'CoffeeTable_RedBorder');
    ctBorder.position.set(-1.78, 0.471, -1.38);
    tagClutter(ctBorder);
    liv.add(ctBorder);
    const ctInner = makeMesh(new THREE.BoxGeometry(0.48, 0.008, 0.30), mats.doorWhite, 'CoffeeTable_RunnerCenter');
    ctInner.position.set(-1.78, 0.472, -1.38);
    tagClutter(ctInner);
    liv.add(ctInner);
    const ctTablet = makeMesh(new THREE.BoxGeometry(0.24, 0.010, 0.16), mats.castIron, 'CoffeeTable_Tablet');
    ctTablet.position.set(-1.76, 0.481, -1.36);
    tagClutter(ctTablet);
    liv.add(ctTablet);
    const ctRemote = makeMesh(new THREE.BoxGeometry(0.045, 0.012, 0.16), mats.castIron, 'CoffeeTable_Remote');
    ctRemote.position.set(-1.54, 0.481, -1.42);
    ctRemote.rotation.y = 0.25;
    tagClutter(ctRemote);
    liv.add(ctRemote);

    // Dark-Brown Leather 3-Seater Sofa with BOTH Green Plaid Arm Throw & Blue Plaid Seat Throw! (liv_1 & liv_3!)
    const sofa = new THREE.Group();
    sofa.name = 'Living_LeatherSofa';
    sofa.position.set(-1.78, 0, -2.42);
    const sSeat = makeMesh(new THREE.BoxGeometry(2.06, 0.38, 0.84), mats.brownLeather, 'Sofa_Seat');
    sSeat.position.y = 0.23;
    sofa.add(sSeat);
    const sBack = makeMesh(new THREE.BoxGeometry(2.06, 0.62, 0.24), mats.brownLeather, 'Sofa_Back');
    sBack.position.set(0, 0.64, -0.32);
    sofa.add(sBack);
    [-0.99, 0.99].forEach((ax, i) => {
      const arm = makeMesh(new THREE.BoxGeometry(0.22, 0.46, 0.86), mats.brownLeather, `Sofa_Arm_${i}`);
      arm.position.set(ax, 0.38, 0);
      sofa.add(arm);
    });
    const throwBlue = makeMesh(new THREE.BoxGeometry(0.58, 0.055, 0.46), plaidBlueMat, 'Sofa_BlueThrow');
    throwBlue.position.set(-0.22, 0.45, 0.06);
    tagClutter(throwBlue);
    sofa.add(throwBlue);
    const throwGreen = makeMesh(new THREE.BoxGeometry(0.28, 0.24, 0.56), plaidGreenMat, 'Sofa_GreenArmThrow');
    throwGreen.position.set(0.98, 0.52, 0.04);
    tagClutter(throwGreen);
    sofa.add(throwGreen);
    liv.add(sofa);

    // Two Dark-Brown Leather Armchairs flanking TV wall + Framed Village Painting behind SE Armchair! (liv_2 & liv_3!)
    [
      { x: -0.26, z: -0.80, rotY: -2.28, name: 'Living_Armchair_SE' },
      { x: -3.16, z: -0.84, rotY: 2.38, name: 'Living_Armchair_SW' },
    ].forEach(({ x, z, rotY, name }, ai) => {
      const ac = new THREE.Group();
      ac.name = name;
      ac.position.set(x, 0, z);
      ac.rotation.y = rotY;
      const seat = makeMesh(new THREE.BoxGeometry(0.80, 0.36, 0.78), mats.brownLeather, 'Seat');
      seat.position.y = 0.22;
      ac.add(seat);
      const back = makeMesh(new THREE.BoxGeometry(0.78, 0.64, 0.22), mats.brownLeather, 'Back');
      back.position.set(0, 0.60, -0.29);
      ac.add(back);
      [-0.37, 0.37].forEach((ax, j) => {
        const arm = makeMesh(new THREE.BoxGeometry(0.14, 0.42, 0.76), mats.brownLeather, `Arm_${j}`);
        arm.position.set(ax, 0.35, 0);
        ac.add(arm);
      });
      if (ai === 1) {
        const swThrow = makeMesh(new THREE.BoxGeometry(0.46, 0.08, 0.38), plaidBlueMat, 'SW_ArmchairThrow');
        swThrow.position.set(0, 0.44, 0.06);
        tagClutter(swThrow);
        ac.add(swThrow);
      }
      liv.add(ac);
    });
    // Framed Village Landscape Painting on East wall behind SE armchair (grouped so frame & canvas move locked together!)
    const vilGrp = new THREE.Group();
    vilGrp.name = 'Living_SE_VillageGroup';
    const vilFrame = makeMesh(new THREE.BoxGeometry(0.028, 0.62, 0.82), mats.darkWood, 'Living_SE_VillageFrame');
    vilFrame.position.set(HOUSE.spineX - wT / 2 - 0.018, 1.56, -0.82);
    const vilArt = makeMesh(new THREE.BoxGeometry(0.012, 0.54, 0.74), mats.livingVillageArt, 'Living_SE_VillageArt');
    vilArt.position.set(HOUSE.spineX - wT / 2 - 0.032, 1.56, -0.82);
    vilGrp.add(vilFrame, vilArt);
    liv.add(vilGrp);

    // --- 6b. NORTH HALF: FORMAL RED-TABLECLOTH DINING, CRYSTAL CHANDELIER, 4-BAY OAK HUTCH, NE KIDS' CORNER & CHRISTMAS TREE! ---
    const dRug = makeMesh(new THREE.BoxGeometry(2.68, 0.008, 1.82), mats.greyRug, 'FormalDining_CharcoalRug');
    dRug.position.set(-1.54, 0.005, -4.38);
    dRug.castShadow = false;
    liv.add(dRug);

    // Formal Dining Table draped in Crimson-Red Tablecloth + Serving Tray, Ceramic Gnome & Glass Bowl of Gingerbread! (liv_4!)
    const fTbl = makeMesh(new THREE.BoxGeometry(2.02, 0.26, 0.94), mats.redCloth, 'Formal_RedTablecloth');
    fTbl.position.set(-1.54, 0.65, -4.38);
    liv.add(fTbl);
    [[-2.42, -4.76], [-0.66, -4.76], [-2.42, -4.00], [-0.66, -4.00]].forEach(([lx, lz], i) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.028, 0.022, 0.54, 8), mats.oakWood, `FTbl_Leg_${i}`);
      leg.position.set(lx, 0.27, lz);
      liv.add(leg);
    });
    const dTray = makeMesh(new THREE.BoxGeometry(0.42, 0.022, 0.24), mats.floorLaundryLight, 'Formal_ServingTray');
    dTray.position.set(-1.74, 0.79, -4.42);
    tagClutter(dTray);
    liv.add(dTray);
    const dGnome = makeMesh(new THREE.CylinderGeometry(0.032, 0.048, 0.14, 10), mats.porcelain, 'Formal_CeramicGnome');
    dGnome.position.set(-1.38, 0.85, -4.38);
    tagClutter(dGnome);
    liv.add(dGnome);
    const dBowl = makeMesh(new THREE.CylinderGeometry(0.11, 0.065, 0.055, 16), mats.glassClear, 'Formal_GlassSnackBowl');
    dBowl.position.set(-1.08, 0.81, -4.22);
    tagClutter(dBowl);
    liv.add(dBowl);
    const dSnacks = makeMesh(new THREE.CylinderGeometry(0.08, 0.055, 0.032, 12), snackGoldMat, 'Formal_BowlSnacks');
    dSnacks.position.set(-1.08, 0.815, -4.22);
    tagClutter(dSnacks);
    liv.add(dSnacks);

    // 8 Carved Swedish Oak Formal Dining Chairs with Open Splat Backrests & Arched Top Crests! (liv_4 & liv_5!)
    [
      [-2.14, -4.92, 0], [-1.54, -4.92, 0], [-0.94, -4.92, 0],
      [-2.14, -3.84, Math.PI], [-1.54, -3.84, Math.PI], [-0.94, -3.84, Math.PI],
      [-2.74, -4.38, Math.PI / 2],
      [-0.34, -4.38, -Math.PI / 2],
    ].forEach(([cx, cz, ry], i) => {
      const ch = new THREE.Group();
      ch.position.set(cx, 0, cz);
      ch.rotation.y = ry;
      const s = makeMesh(new THREE.BoxGeometry(0.42, 0.04, 0.40), mats.oakWood, `FChair_S${i}`);
      s.position.y = 0.46;
      ch.add(s);
      [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]].forEach(([lx, lz], li) => {
        const leg = makeMesh(new THREE.CylinderGeometry(0.016, 0.013, 0.45, 8), mats.oakWood, `FChair_L${i}_${li}`);
        leg.position.set(lx, 0.225, lz);
        ch.add(leg);
      });
      // Two carved side stiles + sculpted central splat + arched top crest rail!
      [-0.18, 0.18].forEach((sx, si) => {
        const stile = makeMesh(new THREE.BoxGeometry(0.036, 0.50, 0.032), mats.oakWood, `FChair_Stile${i}_${si}`);
        stile.position.set(sx, 0.72, -0.18);
        ch.add(stile);
      });
      const splat = makeMesh(new THREE.BoxGeometry(0.14, 0.44, 0.022), mats.oakWood, `FChair_Splat${i}`);
      splat.position.set(0, 0.71, -0.18);
      ch.add(splat);
      const crest = makeMesh(new THREE.BoxGeometry(0.42, 0.075, 0.036), mats.oakWood, `FChair_Crest${i}`);
      crest.position.set(0, 0.96, -0.18);
      ch.add(crest);
      liv.add(ch);
    });

    // Multi-Tiered Glittering Brass & Crystal Chandelier above Formal Dining Table (aud_living_entry & liv_4!)
    const crys = new THREE.Group();
    crys.name = 'Formal_CrystalChandelier';
    crys.position.set(-1.54, H, -4.38);
    const cCanopy = makeMesh(new THREE.CylinderGeometry(0.06, 0.04, 0.04, 14), mats.brass, 'Crys_Canopy');
    cCanopy.position.y = -0.02;
    crys.add(cCanopy);
    const cChain = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.48, 8), mats.brass, 'Crys_Chain');
    cChain.position.y = -0.26;
    crys.add(cChain);
    const cUpperRing = makeMesh(new THREE.CylinderGeometry(0.10, 0.24, 0.22, 18), mats.crystal, 'Crys_UpperSwag');
    cUpperRing.position.y = -0.58;
    crys.add(cUpperRing);
    const cBand = makeMesh(new THREE.TorusGeometry(0.24, 0.014, 8, 22), mats.brass, 'Crys_BrassBand');
    cBand.rotation.x = Math.PI / 2;
    cBand.position.y = -0.69;
    crys.add(cBand);
    const cSkirt = makeMesh(new THREE.CylinderGeometry(0.23, 0.14, 0.18, 18), mats.crystal, 'Crys_LowerSkirt');
    cSkirt.position.y = -0.78;
    crys.add(cSkirt);
    const cDrop = makeMesh(new THREE.OctahedronGeometry(0.036, 0), mats.crystal, 'Crys_Finial');
    cDrop.position.y = -0.90;
    crys.add(cDrop);
    ceilingGroup.add(crys);

    // 4-Bay Illuminated Carved Oak China Cabinet Hutch (1.76 m wide, center-left X = -1.78, leaving NE corner for portraits & kids' table! liv_4 & liv_5!)
    const hutch = new THREE.Group();
    hutch.name = 'Living_Oak_ChinaCabinet';
    hutch.position.set(-1.78, 0, NORTH.zLivingN + 0.28);
    const hW = 1.76;
    const hBase = makeMesh(new THREE.BoxGeometry(hW, 0.84, 0.44), mats.oakWood, 'Hutch_LowerCab');
    hBase.position.y = 0.42;
    hutch.add(hBase);
    // 4 carved lower cupboard doors with brass knobs (liv_5!)
    for (let d = 0; d < 4; d++) {
      const dx = -hW / 2 + (d + 0.5) * (hW / 4);
      const panel = makeMesh(new THREE.BoxGeometry(0.36, 0.66, 0.02), mats.oakWood, `Hutch_LowPanel_${d}`);
      panel.position.set(dx, 0.43, 0.225);
      hutch.add(panel);
      const knob = makeMesh(new THREE.SphereGeometry(0.012, 8, 8), mats.brass, `Hutch_LowKnob_${d}`);
      knob.position.set(dx + (d % 2 === 0 ? 0.14 : -0.14), 0.52, 0.242);
      hutch.add(knob);
    }
    const hUpper = makeMesh(new THREE.BoxGeometry(hW - 0.04, 1.24, 0.36), mats.oakWood, 'Hutch_UpperFrame');
    hUpper.position.set(0, 1.46, -0.03);
    hutch.add(hUpper);
    // Stepped classic oak crown cornice molding along top (liv_5!)
    const hCrown = makeMesh(new THREE.BoxGeometry(hW + 0.08, 0.075, 0.44), mats.oakWood, 'Hutch_CrownMolding');
    hCrown.position.set(0, 2.10, 0.0);
    hutch.add(hCrown);
    // Warm amber lit glass interior + 4 vertical glass-door stiles + 2 interior shelves + tiny sparkling glassware! (liv_5!)
    const hGlow = makeMesh(new THREE.BoxGeometry(hW - 0.16, 1.06, 0.02), mats.glassCabGlow, 'Hutch_LitGlassDisplay');
    hGlow.position.set(0, 1.46, 0.155);
    hutch.add(hGlow);
    [-0.41, 0.0, 0.41].forEach((sx, si) => {
      const stile = makeMesh(new THREE.BoxGeometry(0.048, 1.08, 0.035), mats.oakWood, `Hutch_DoorStile_${si}`);
      stile.position.set(sx, 1.46, 0.162);
      hutch.add(stile);
    });
    [1.22, 1.56].forEach((sy, si) => {
      const shelf = makeMesh(new THREE.BoxGeometry(hW - 0.16, 0.026, 0.032), mats.oakWood, `Hutch_DisplayShelf_${si}`);
      shelf.position.set(0, sy, 0.162);
      hutch.add(shelf);
    });
    for (let gIdx = 0; gIdx < 8; gIdx++) {
      const gx = -0.68 + gIdx * 0.195;
      const glassObj = makeMesh(new THREE.CylinderGeometry(0.024, 0.018, 0.10, 8), mats.porcelain, `Hutch_Glassware_${gIdx}`);
      glassObj.position.set(gx, 1.63, 0.17);
      tagClutter(glassObj);
      hutch.add(glassObj);
    }
    liv.add(hutch);

    // NE CORNER TO THE RIGHT OF CHINA CABINET: 2 Stacked Gold-Framed Portraits + Kids' Wooden Play Table, Chairs & 2 Clear Toy Bins! (liv_4 right!)
    [1.70, 1.24].forEach((py, pi) => {
      const gFr = makeMesh(new THREE.BoxGeometry(0.42, 0.34, 0.022), mats.brass, `Living_NE_GoldFrame_${pi}`);
      gFr.position.set(-0.28, py, NORTH.zLivingN + wT / 2 + 0.018);
      liv.add(gFr);
      const gMt = makeMesh(new THREE.BoxGeometry(0.36, 0.28, 0.01), mats.doorWhite, `Living_NE_GoldMat_${pi}`);
      gMt.position.set(-0.28, py, NORTH.zLivingN + wT / 2 + 0.028);
      liv.add(gMt);
      const gPc = makeMesh(new THREE.BoxGeometry(0.24, 0.18, 0.008), mats.castIron, `Living_NE_GoldPic_${pi}`);
      gPc.position.set(-0.28, py, NORTH.zLivingN + wT / 2 + 0.032);
      liv.add(gPc);
    });
    // Cute kids' wooden play table, 2 small wooden chairs & 2 clear plastic toy storage bins (liv_4 bottom-right!)
    const kidsTbl = new THREE.Group();
    kidsTbl.name = 'Living_NE_KidsPlayTable';
    kidsTbl.position.set(-0.18, 0, NORTH.zLivingN + 0.42);
    const kTop = makeMesh(new THREE.BoxGeometry(0.68, 0.028, 0.48), mats.oakWood, 'KidsTable_Top');
    kTop.position.y = 0.48;
    kidsTbl.add(kTop);
    [[-0.30, -0.20], [0.30, -0.20], [-0.30, 0.20], [0.30, 0.20]].forEach(([lx, lz], li) => {
      const l = makeMesh(new THREE.BoxGeometry(0.035, 0.47, 0.035), mats.oakWood, `KidsTable_Leg_${li}`);
      l.position.set(lx, 0.235, lz);
      kidsTbl.add(l);
    });
    // 2 clear plastic toy bins on the kids' table (liv_4!)
    [[-0.14, 0.58, -0.06], [0.16, 0.58, 0.06]].forEach(([bx, by, bz], bi) => {
      const bin = makeMesh(new THREE.BoxGeometry(0.32, 0.16, 0.24), toyBinClear, `KidsToyBin_${bi}`);
      bin.position.set(bx, by, bz);
      tagClutter(bin);
      kidsTbl.add(bin);
    });
    // Tiny wooden kid's chair tucked West of play table
    const kidCh = makeMesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), mats.oakWood, 'KidsChair_Seat');
    kidCh.position.set(-0.46, 0.16, 0.02);
    kidsTbl.add(kidCh);
    const kidChBack = makeMesh(new THREE.BoxGeometry(0.03, 0.30, 0.26), mats.oakWood, 'KidsChair_Back');
    kidChBack.position.set(-0.58, 0.40, 0.02);
    kidsTbl.add(kidChBack);
    liv.add(kidsTbl);

    // SPARKLING DECORATED CHRISTMAS TREE in Spacious North-West Corner! (liv_5!)
    const tree = new THREE.Group();
    tree.name = 'Living_ChristmasTree';
    tree.position.set(-3.16, 0, -5.26);
    const skirt = makeMesh(new THREE.CylinderGeometry(0.48, 0.52, 0.03, 20), mats.greenBench, 'Tree_Skirt');
    skirt.position.y = 0.015;
    tree.add(skirt);
    const trunk = makeMesh(new THREE.CylinderGeometry(0.045, 0.055, 0.32, 10), mats.darkWood, 'Tree_Trunk');
    trunk.position.y = 0.16;
    tree.add(trunk);
    [
      [0.62, 0.52, 0.74], [1.06, 0.42, 0.68], [1.46, 0.31, 0.58], [1.80, 0.19, 0.48],
    ].forEach(([ty, tr, th], ti) => {
      const cone = makeMesh(new THREE.ConeGeometry(tr, th, 16), mats.pineGreen, `Tree_Tier_${ti}`);
      cone.position.y = ty;
      tree.add(cone);
      const tinsel = makeMesh(new THREE.TorusGeometry(tr * 0.74, 0.018, 8, 22), mats.treeTinsel, `Tree_Tinsel_${ti}`);
      tinsel.rotation.x = Math.PI / 2 + 0.12;
      tinsel.position.y = ty - th * 0.18;
      tree.add(tinsel);
      for (let o = 0; o < 5; o++) {
        const a = (o / 5) * Math.PI * 2 + ti * 0.7;
        const orb = makeMesh(
          new THREE.SphereGeometry(0.028, 8, 8),
          o % 2 === 0 ? mats.fireExRed : mats.lampGlow,
          `Tree_Orb_${ti}_${o}`
        );
        orb.position.set(Math.cos(a) * tr * 0.72, ty - th * 0.12, Math.sin(a) * tr * 0.72);
        tree.add(orb);
      }
    });
    const starTop = makeMesh(new THREE.OctahedronGeometry(0.12, 0), mats.lampGlow, 'Tree_StarTopper');
    starTop.scale.set(1, 1.15, 0.35);
    starTop.position.y = 2.12;
    tree.add(starTop);
    liv.add(tree);

    const oldBox = { x0: -3.75, x1: 0.39, z0: -5.79, z1: -0.06 };
    const newBox = { x0: NEW_HOUSE.xMin, x1: NEW_HOUSE.spineX - wT / 2, z0: NEW_NORTH.zLivingN + wT / 2, z1: NEW_NORTH.zSeam };
    [liv, ceilingGroup].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));

    // Large Framed Painterly Nordic Lake & Meadow Landscape Painting placed directly on solid East Spine Wall
    // North of the 1.26 m Foyer->Living doorway (solid span Z = -5.34..-3.57 -> centered at Z = -4.46, 19 cm clear margin on both sides!)
    const lakeGrp = new THREE.Group();
    lakeGrp.name = 'Living_LakePainting_Group';
    const lakeFrame = makeMesh(new THREE.BoxGeometry(0.03, 0.94, 1.36), mats.oakWood, 'Living_LakePaintingFrame');
    lakeFrame.position.set(NEW_HOUSE.spineX - wT / 2 - 0.02, 1.44, -4.46);
    const lakeArt = makeMesh(new THREE.BoxGeometry(0.012, 0.84, 1.26), mats.livingLakeArt, 'Living_LakePaintingCanvas');
    lakeArt.position.set(NEW_HOUSE.spineX - wT / 2 - 0.038, 1.44, -4.46);
    lakeGrp.add(lakeFrame, lakeArt);
    liv.add(lakeGrp);
    furnGroup.add(liv);
  }

  // ==================== 7. MODERN WHITE SWEDISH KITCHEN (4.26 × 3.60 m!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('Kitchen');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const kit = new THREE.Group();
    kit.name = 'Room_ModernWhite_Kitchen';
    const xWFace = HOUSE.spineX + wT / 2; // +0.51 (inner face of West spine wall)
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xd0d0cc, roughness: 0.7 });
    const underCabGlow = new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffd58a, emissiveIntensity: 1.15, roughness: 0.25 });
    const chairPadMat = new THREE.MeshStandardMaterial({ color: 0xd8d3c8, roughness: 0.9 });

    // Helper: build a 2-tier Swedish upper shaker cabinet bank (solid shaker doors + illuminated 2x2-pane glass transom doors flush to ceiling!)
    function addUpperGlassCabinetRun({ parent, xStart, xEnd, zCenter, facingSign, depth, bayCount, prefix }) {
      // facingSign: +1 = faces +Z (North wall), -1 = faces -Z (South wall)
      const totalW = xEnd - xStart;
      const bayW = totalW / bayCount;
      const midX = (xStart + xEnd) / 2;
      const faceZ = zCenter + facingSign * (depth / 2);

      // Main white cabinet carcass (Y = 1.44 .. 2.40, flush to ceiling!)
      const body = makeMesh(new THREE.BoxGeometry(totalW, 0.96, depth), mats.whiteCab, `${prefix}_Body`);
      body.position.set(midX, 1.92, zCenter);
      parent.add(body);

      // Warm under-cabinet LED light bar
      const ledStrip = makeMesh(new THREE.BoxGeometry(totalW - 0.06, 0.015, 0.04), underCabGlow, `${prefix}_UnderLED`);
      ledStrip.position.set(midX, 1.435, zCenter + facingSign * (depth * 0.22));
      parent.add(ledStrip);

      // Subtle crown molding trim at top & horizontal divider bar between lower solid doors (1.44..1.98) and upper lit glass doors (1.98..2.38)!
      const midRail = makeMesh(new THREE.BoxGeometry(totalW + 0.004, 0.028, 0.016), mats.trimWhite, `${prefix}_TierRail`);
      midRail.position.set(midX, 1.98, faceZ + facingSign * 0.006);
      parent.add(midRail);

      for (let b = 0; b < bayCount; b++) {
        const bx = xStart + (b + 0.5) * bayW;
        // Vertical door gap seam between lower shaker doors
        if (b > 0) {
          const seam = makeMesh(new THREE.BoxGeometry(0.008, 0.94, 0.012), seamMat, `${prefix}_Seam_${b}`);
          seam.position.set(xStart + b * bayW, 1.92, faceZ + facingSign * 0.005);
          parent.add(seam);
        }
        // Small brushed-steel knob on lower shaker door
        const knob = makeMesh(new THREE.SphereGeometry(0.013, 8, 8), mats.chrome, `${prefix}_Knob_${b}`);
        knob.position.set(bx + (b % 2 === 0 ? bayW * 0.34 : -bayW * 0.34), 1.54, faceZ + facingSign * 0.018);
        parent.add(knob);

        // Warmly illuminated 4-pane (2x2 mullion grid!) glass top transom door (Y = 2.00 .. 2.36)!
        const gW = bayW - 0.065;
        const gH = 0.33;
        const gY = 2.18;
        const litPane = makeMesh(new THREE.BoxGeometry(gW, gH, 0.014), mats.glassCabGlow, `${prefix}_Glass_${b}`);
        litPane.position.set(bx, gY, faceZ + facingSign * 0.004);
        parent.add(litPane);
        // White 2x2 wooden mullion cross dividing each glass transom into 4 crisp panes (kit_2 & aud_kitchen_2!)
        const mulV = makeMesh(new THREE.BoxGeometry(0.020, gH + 0.01, 0.020), mats.whiteCab, `${prefix}_MulV_${b}`);
        mulV.position.set(bx, gY, faceZ + facingSign * 0.008);
        parent.add(mulV);
        const mulH = makeMesh(new THREE.BoxGeometry(gW + 0.01, 0.020, 0.020), mats.whiteCab, `${prefix}_MulH_${b}`);
        mulH.position.set(bx, gY, faceZ + facingSign * 0.008);
        parent.add(mulH);
      }
    }

    // Striped Scandinavian woven runner rug aligned straight from the Kitchen doorway (X: 1.16..2.06) to the porcelain sink!
    const kRug = makeMesh(new THREE.BoxGeometry(0.78, 0.008, 2.55), mats.kitchenRug, 'Kitchen_StripedRunner');
    kRug.position.set(1.60, 0.005, -5.78);
    kRug.castShadow = false;
    kit.add(kRug);

    // Warm oak threshold strip across the Blue Laundry doorway (kit_5.jpg!)
    const launThresh = makeMesh(new THREE.BoxGeometry(0.14, 0.012, 0.85), mats.oakWood, 'Kitchen_LaundryThreshold');
    launThresh.position.set(HOUSE.spineX, 0.006, -6.825);
    launThresh.castShadow = false;
    kit.add(launThresh);

    // --- 7a. WEST WALL APPLIANCE & CABINET BANK (X = +0.51..+1.11, FLUSH with the East side of the Built-In Hallway Wardrobe!) ---
    // 1. Kitchen Clock & Calendar mounted on the East side wall of the Hallway Wardrobe (X = +1.11, Z: -4.45..-3.95)!
    const xAppFront = xWFace + 0.60; // +1.11 (flush plane across Hallway Wardrobe side, Oven, Pantry & Fridge!)
    const kClock = makeMesh(new THREE.CylinderGeometry(0.135, 0.135, 0.032, 22), mats.greyRug, 'Kitchen_WallClockRim');
    kClock.rotation.z = Math.PI / 2;
    kClock.position.set(xAppFront + 0.02, 1.94, -4.22);
    kit.add(kClock);
    const kClockFace = makeMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.036, 20), mats.doorWhite, 'Kitchen_WallClockFace');
    kClockFace.rotation.z = Math.PI / 2;
    kClockFace.position.set(xAppFront + 0.022, 1.94, -4.22);
    kit.add(kClockFace);
    const kCal = makeMesh(new THREE.BoxGeometry(0.016, 0.42, 0.28), mats.doorWhite, 'Kitchen_WallCalendar');
    kCal.position.set(xAppFront + 0.012, 1.38, -4.22);
    kit.add(kCal);
    const kCalBar = makeMesh(new THREE.BoxGeometry(0.024, 0.032, 0.30), mats.oakWood, 'Kitchen_CalendarBar');
    kCalBar.position.set(xAppFront + 0.016, 1.17, -4.22);
    kit.add(kCalBar);

    // 2. Built-in Black Wall Oven Tower (X: +0.51..+1.11, Z: -5.09..-4.49, front flush at X = +1.11!)
    const ovenTower = makeMesh(new THREE.BoxGeometry(0.60, 2.38, 0.60), mats.whiteCab, 'Kitchen_OvenTower');
    ovenTower.position.set(xWFace + 0.30, 1.19, -4.79);
    kit.add(ovenTower);
    const wallOven = makeMesh(new THREE.BoxGeometry(0.04, 0.58, 0.56), mats.tvScreen, 'Kitchen_BlackWallOven');
    wallOven.position.set(xAppFront + 0.01, 1.12, -4.79);
    kit.add(wallOven);
    const ovenHandle = makeMesh(new THREE.BoxGeometry(0.03, 0.02, 0.46), mats.chrome, 'Kitchen_OvenHandle');
    ovenHandle.position.set(xAppFront + 0.04, 1.34, -4.79);
    kit.add(ovenHandle);
    const ovenLed = makeMesh(new THREE.BoxGeometry(0.01, 0.03, 0.08), mats.nibeLedBlue, 'Kitchen_OvenClockLED');
    ovenLed.position.set(xAppFront + 0.032, 1.385, -4.79);
    kit.add(ovenLed);
    [0.24, 0.58].forEach((dy, di) => {
      const pull = makeMesh(new THREE.BoxGeometry(0.026, 0.014, 0.16), mats.chrome, `Kitchen_OvenDrawerPull_${di}`);
      pull.position.set(xAppFront + 0.015, dy + 0.12, -4.79);
      kit.add(pull);
      const dSeam = makeMesh(new THREE.BoxGeometry(0.008, 0.008, 0.58), seamMat, `Kitchen_OvenDrawerSeam_${di}`);
      dSeam.position.set(xAppFront + 0.002, dy + 0.19, -4.79);
      kit.add(dSeam);
    });

    // 3. Tall White Pantry Cabinet (X: +0.51..+1.11, Z: -5.54..-5.09, front flush at X = +1.11!)
    const pantryTower = makeMesh(new THREE.BoxGeometry(0.60, 2.38, 0.45), mats.whiteCab, 'Kitchen_PantryTower');
    pantryTower.position.set(xWFace + 0.30, 1.19, -5.315);
    kit.add(pantryTower);
    const pantrySeam = makeMesh(new THREE.BoxGeometry(0.01, 2.36, 0.01), seamMat, 'Kitchen_PantrySeam');
    pantrySeam.position.set(xAppFront + 0.002, 1.19, -5.09);
    kit.add(pantrySeam);
    [0.44, 0.78, 1.48].forEach((hy, hi) => {
      const h = makeMesh(new THREE.BoxGeometry(0.025, 0.014, 0.12), mats.chrome, `Kitchen_PantryPull_${hi}`);
      h.position.set(xAppFront + 0.014, hy, -5.315);
      kit.add(h);
    });

    // 4. Tall White Magnet-Covered Fridge (X: +0.51..+1.15, Z: -6.14..-5.54, slightly proud by 4 cm at X = +1.15!)
    const fridge = makeMesh(new THREE.BoxGeometry(0.64, 2.04, 0.60), mats.porcelain, 'Kitchen_TallWhiteFridge');
    fridge.position.set(xWFace + 0.32, 1.02, -5.84);
    kit.add(fridge);
    const fridgeTopCab = makeMesh(new THREE.BoxGeometry(0.60, 0.34, 0.60), mats.whiteCab, 'Kitchen_OverFridgeCab');
    fridgeTopCab.position.set(xWFace + 0.30, 2.21, -5.84);
    kit.add(fridgeTopCab);
    const magColors = [0xd93838, 0x2e73b8, 0xe6bc2e, 0x398c4a, 0x1e2024, 0xe07a32, 0xf2ece1];
    for (let m = 0; m < 18; m++) {
      const mag = makeMesh(
        new THREE.BoxGeometry(0.01, 0.048 + (m % 3) * 0.018, 0.055 + (m % 2) * 0.025),
        new THREE.MeshStandardMaterial({ color: magColors[m % magColors.length], roughness: 0.5 }),
        `Fridge_Magnet_${m}`
      );
      mag.position.set(xAppFront + 0.046, 0.96 + (m % 6) * 0.16, -5.62 - Math.floor(m / 6) * 0.19);
      tagClutter(mag);
      kit.add(mag);
    }

    // --- 7b. NORTH FULL KITCHEN RUN (Z = -8.00, X: +0.52 .. +4.32, kit_1, kit_2, kit_4, kit_5!) ---
    // Glossy white subway-tile backsplash along entire North wall (attached to wallsExterior.north!)
    // Group North-wall backsplash + hood + both upper cabinet runs into ONE continuous assembly so remapRoomGroup stretches cleanly with ZERO gap!
    const kitNorthUpperAsm = new THREE.Group();
    kitNorthUpperAsm.name = 'Kitchen_NorthWallUpperAssembly';
    wallsExterior.north.add(kitNorthUpperAsm);

    const backN = makeMesh(new THREE.PlaneGeometry(3.82, 0.58), mats.wallBathTile, 'Kitchen_Backsplash_North');
    backN.position.set(2.43, 1.18, NORTH.zKitN + 0.012);
    kitNorthUpperAsm.add(backN);
    const backHood = makeMesh(new THREE.PlaneGeometry(0.84, 0.96), mats.wallBathTile, 'Kitchen_Backsplash_Hood');
    backHood.position.set(3.12, 1.92, NORTH.zKitN + 0.012);
    kitNorthUpperAsm.add(backHood);

    // Base cabinets + recessed toe-kick + dark charcoal countertop
    const kBaseN = makeMesh(new THREE.BoxGeometry(3.80, 0.78, 0.60), mats.whiteCab, 'Kitchen_NorthBaseCabs');
    kBaseN.position.set(2.42, 0.47, NORTH.zKitN + 0.30);
    kit.add(kBaseN);
    const kKickN = makeMesh(new THREE.BoxGeometry(3.78, 0.08, 0.54), mats.counterDark, 'Kitchen_NorthToeKick');
    kKickN.position.set(2.42, 0.04, NORTH.zKitN + 0.27);
    kit.add(kKickN);
    const kCounterN = makeMesh(new THREE.BoxGeometry(3.82, 0.04, 0.64), mats.counterDark, 'Kitchen_NorthCounter');
    kCounterN.position.set(2.42, 0.88, NORTH.zKitN + 0.32);
    kit.add(kCounterN);

    // Integrated White Dishwasher right beside Laundry doorway (X: 0.54..1.12, kit_5.jpg!)
    const dwHandle = makeMesh(new THREE.BoxGeometry(0.24, 0.032, 0.02), mats.castIron, 'Kitchen_DishwasherGrip');
    dwHandle.position.set(0.83, 0.77, NORTH.zKitN + 0.605);
    kit.add(dwHandle);
    // Vertical cabinet seams & horizontal shaker drawer pulls along North base cabinets (kit_1 & kit_2!)
    [1.13, 1.99, 2.75, 3.55].forEach((sx, i) => {
      const seam = makeMesh(new THREE.BoxGeometry(0.008, 0.76, 0.01), seamMat, `Kitchen_BaseSeamN_${i}`);
      seam.position.set(sx, 0.47, NORTH.zKitN + 0.602);
      kit.add(seam);
    });
    [2.37, 3.15, 3.93].forEach((dx, bi) => {
      [0.24, 0.52, 0.76].forEach((dy, di) => {
        const pull = makeMesh(new THREE.BoxGeometry(0.14, 0.014, 0.024), mats.chrome, `Kitchen_BasePullN_${bi}_${di}`);
        pull.position.set(dx, dy, NORTH.zKitN + 0.614);
        kit.add(pull);
      });
    });

    // Double white ceramic apron-front farmhouse sink (X: 1.14..1.98, raised lip proud of dark counter — zero z-fighting!)
    const kSink = makeMesh(new THREE.BoxGeometry(0.84, 0.23, 0.58), mats.porcelain, 'Kitchen_DoubleApronSink');
    kSink.position.set(1.56, 0.815, NORTH.zKitN + 0.375);
    kit.add(kSink);
    const kBasinL = makeMesh(new THREE.BoxGeometry(0.35, 0.015, 0.42), mats.hallRug, 'Kitchen_SinkBasinL');
    kBasinL.position.set(1.36, 0.932, NORTH.zKitN + 0.375);
    kit.add(kBasinL);
    const kBasinR = makeMesh(new THREE.BoxGeometry(0.35, 0.015, 0.42), mats.hallRug, 'Kitchen_SinkBasinR');
    kBasinR.position.set(1.76, 0.932, NORTH.zKitN + 0.375);
    kit.add(kBasinR);
    const kFaucet = makeMesh(new THREE.CylinderGeometry(0.012, 0.014, 0.30, 10), mats.chrome, 'Kitchen_Faucet');
    kFaucet.position.set(1.56, 1.04, NORTH.zKitN + 0.12);
    kit.add(kFaucet);

    // Countertop electric kettle + stainless toaster between sink & cooktop (kit_1 & kit_2!)
    const kettle = makeMesh(new THREE.CylinderGeometry(0.07, 0.085, 0.22, 14), mats.stainless, 'Kitchen_Kettle');
    kettle.position.set(2.46, 1.01, NORTH.zKitN + 0.24);
    tagClutter(kettle);
    kit.add(kettle);
    const toaster = makeMesh(new THREE.BoxGeometry(0.24, 0.16, 0.15), mats.castIron, 'Kitchen_Toaster');
    toaster.position.set(2.22, 0.98, NORTH.zKitN + 0.24);
    tagClutter(toaster);
    kit.add(toaster);

    // Black 4-zone induction cooktop + White curved chimney range hood + white corner microwave (kit_1, kit_2, kit_4!)
    const cooktop = makeMesh(new THREE.BoxGeometry(0.72, 0.015, 0.52), mats.tvScreen, 'Kitchen_InductionCooktop');
    cooktop.position.set(3.12, 0.908, NORTH.zKitN + 0.32);
    kit.add(cooktop);
    const hoodBase = makeMesh(new THREE.ConeGeometry(0.38, 0.24, 18), mats.whiteCab, 'Kitchen_ChimneyHoodBell');
    hoodBase.position.set(3.12, 1.64, NORTH.zKitN + 0.28);
    kitNorthUpperAsm.add(hoodBase);
    const hoodFlue = makeMesh(new THREE.BoxGeometry(0.24, 0.72, 0.22), mats.whiteCab, 'Kitchen_ChimneyFlue');
    hoodFlue.position.set(3.12, 2.06, NORTH.zKitN + 0.20);
    kitNorthUpperAsm.add(hoodFlue);

    const micro = makeMesh(new THREE.BoxGeometry(0.48, 0.28, 0.34), mats.whiteCab, 'Kitchen_Microwave');
    micro.position.set(3.96, 1.04, NORTH.zKitN + 0.25);
    kit.add(micro);
    const microGlass = makeMesh(new THREE.BoxGeometry(0.30, 0.20, 0.015), mats.tvScreen, 'Kitchen_MicrowaveWindow');
    microGlass.position.set(3.91, 1.04, NORTH.zKitN + 0.422);
    kit.add(microGlass);

    // Signature 2-Tier Upper Shaker Cabinets with Illuminated 2x2-Pane Glass Transoms (5 bays West + 2 bays East of hood!)
    addUpperGlassCabinetRun({
      parent: kitNorthUpperAsm, xStart: 0.54, xEnd: 2.70, zCenter: NORTH.zKitN + 0.18,
      facingSign: 1, depth: 0.36, bayCount: 5, prefix: 'Kitchen_UpN_West',
    });
    addUpperGlassCabinetRun({
      parent: kitNorthUpperAsm, xStart: 3.54, xEnd: 4.32, zCenter: NORTH.zKitN + 0.18,
      facingSign: 1, depth: 0.36, bayCount: 2, prefix: 'Kitchen_UpN_East',
    });

    // --- 7c. SOUTH WALL SIDEBOARD & 5-BAY LIT GLASS UPPER CABINETS (X: +2.15 .. +4.31, cleanly East of Kitchen Doorway!) ---
    const backS = makeMesh(new THREE.PlaneGeometry(2.18, 0.58), mats.wallBathTile, 'Kitchen_Backsplash_South');
    backS.rotation.y = Math.PI;
    backS.position.set(3.23, 1.18, NORTH.zFoyerN - wT / 2 - 0.008);
    kit.add(backS);

    const kBaseS = makeMesh(new THREE.BoxGeometry(2.16, 0.78, 0.42), mats.whiteCab, 'Kitchen_SouthSideboard');
    kBaseS.position.set(3.23, 0.47, NORTH.zFoyerN - 0.27);
    kit.add(kBaseS);
    const kKickS = makeMesh(new THREE.BoxGeometry(2.14, 0.08, 0.36), mats.counterDark, 'Kitchen_SouthToeKick');
    kKickS.position.set(3.23, 0.04, NORTH.zFoyerN - 0.24);
    kit.add(kKickS);
    const kCounterS = makeMesh(new THREE.BoxGeometry(2.18, 0.04, 0.44), mats.counterDark, 'Kitchen_SouthCounter');
    kCounterS.position.set(3.23, 0.88, NORTH.zFoyerN - 0.28);
    kit.add(kCounterS);
    // Sideboard cupboard seams & knobs (5 bays)
    for (let b = 0; b < 5; b++) {
      const bx = 2.15 + (b + 0.5) * (2.16 / 5);
      if (b > 0) {
        const seam = makeMesh(new THREE.BoxGeometry(0.008, 0.76, 0.01), seamMat, `Kitchen_SideSeam_${b}`);
        seam.position.set(2.15 + b * (2.16 / 5), 0.47, NORTH.zFoyerN - 0.482);
        kit.add(seam);
      }
      const kn = makeMesh(new THREE.SphereGeometry(0.013, 8, 8), mats.chrome, `Kitchen_SideKnob_${b}`);
      kn.position.set(bx + (b % 2 === 0 ? 0.14 : -0.14), 0.78, NORTH.zFoyerN - 0.495);
      kit.add(kn);
    }

    // 5-Bay 2-Tier Upper Shaker Cabinets with Warmly Lit 2x2-Pane Glass Transoms (aud_kitchen_2.jpg!)
    addUpperGlassCabinetRun({
      parent: kit, xStart: 2.15, xEnd: 4.31, zCenter: NORTH.zFoyerN - 0.24,
      facingSign: -1, depth: 0.34, bayCount: 5, prefix: 'Kitchen_UpS',
    });

    // South Countertop Accents: potted plant, two red Christmas Santas, pastel sticky notes! (aud_kitchen_2.jpg!)
    const sPot = makeMesh(new THREE.CylinderGeometry(0.075, 0.06, 0.10, 12), mats.porcelain, 'Kitchen_SouthPlantPot');
    sPot.position.set(3.68, 0.95, NORTH.zFoyerN - 0.28);
    tagClutter(sPot);
    kit.add(sPot);
    const sPlant = makeMesh(new THREE.DodecahedronGeometry(0.095, 1), mats.plantGreen, 'Kitchen_SouthPlant');
    sPlant.position.set(3.68, 1.06, NORTH.zFoyerN - 0.28);
    tagClutter(sPlant);
    kit.add(sPlant);
    [3.18, 3.36].forEach((sx, i) => {
      const sn = makeMesh(new THREE.ConeGeometry(0.055, 0.22, 10), mats.fireExRed, `Kitchen_Santa_${i}`);
      sn.position.set(sx, 1.01, NORTH.zFoyerN - 0.28);
      tagClutter(sn);
      kit.add(sn);
    });
    const noteCols = [0xf7e36d, 0xf29eb5, 0x9bd6f2];
    noteCols.forEach((nc, i) => {
      const note = makeMesh(new THREE.BoxGeometry(0.09, 0.004, 0.09), new THREE.MeshStandardMaterial({ color: nc, roughness: 0.85 }), `Kitchen_StickyNote_${i}`);
      note.position.set(2.38 + i * 0.13, 0.903, NORTH.zFoyerN - 0.26 + (i % 2) * 0.08);
      note.rotation.y = (i - 1) * 0.25;
      tagClutter(note);
      kit.add(note);
    });

    // --- 7d. OAK KITCHEN DINING TABLE, 5 SLATTED-BACK CHAIRS, ADVENT CANDLESTICK & CEILING PENDANT (kit_1, kit_4!) ---
    const kTbl = makeMesh(new THREE.BoxGeometry(1.56, 0.038, 0.88), mats.oakWood, 'Kitchen_OakTable');
    kTbl.position.set(3.38, 0.74, -5.95);
    kit.add(kTbl);
    // Crimson-red runner + 4 crisp white rectangular placemats! (kit_1 & kit_4!)
    const kRunner = makeMesh(new THREE.BoxGeometry(1.48, 0.006, 0.28), mats.redCloth, 'Kitchen_RedRunner');
    kRunner.position.set(3.38, 0.762, -5.95);
    kit.add(kRunner);
    [[2.98, -6.22], [3.68, -6.22], [2.98, -5.68], [3.68, -5.68]].forEach(([px, pz], i) => {
      const pm = makeMesh(new THREE.BoxGeometry(0.42, 0.005, 0.28), mats.doorWhite, `Kitchen_Placemat_${i}`);
      pm.position.set(px, 0.761, pz);
      kit.add(pm);
    });
    // Brass 4-candle Advent candlestick + silver laptop + serving tray on table (kit_4.jpg!)
    const advBase = makeMesh(new THREE.BoxGeometry(0.06, 0.025, 0.24), mats.brass, 'Kitchen_AdventCandleBase');
    advBase.position.set(3.84, 0.775, -5.95);
    tagClutter(advBase);
    kit.add(advBase);
    for (let c = 0; c < 4; c++) {
      const candle = makeMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8), mats.doorWhite, `Kitchen_AdventCandle_${c}`);
      candle.position.set(3.84, 0.855, -6.04 + c * 0.06);
      tagClutter(candle);
      kit.add(candle);
    }
    const laptop = makeMesh(new THREE.BoxGeometry(0.32, 0.014, 0.22), mats.stainless, 'Kitchen_TableLaptop');
    laptop.position.set(3.42, 0.769, -6.18);
    tagClutter(laptop);
    kit.add(laptop);

    [[2.66, -6.32], [4.08, -6.32], [2.66, -5.58], [4.08, -5.58]].forEach(([lx, lz], i) => {
      const l = makeMesh(new THREE.BoxGeometry(0.055, 0.73, 0.055), mats.oakWood, `KTbl_Leg_${i}`);
      l.position.set(lx, 0.365, lz);
      kit.add(l);
    });

    // 5 Solid Oak Slatted-Back Dining Chairs with Light Beige Cushioned Seats (2 North, 2 South, 1 West head — kit_1 & kit_2!)
    [
      [3.02, -6.52, 0], [3.70, -6.52, 0],
      [3.02, -5.38, Math.PI], [3.70, -5.38, Math.PI],
      [2.44, -5.95, Math.PI / 2],
    ].forEach(([cx, cz, ry], i) => {
      const ch = new THREE.Group();
      ch.position.set(cx, 0, cz);
      ch.rotation.y = ry;
      const s = makeMesh(new THREE.BoxGeometry(0.42, 0.036, 0.41), mats.oakWood, `KCh_S${i}`);
      s.position.y = 0.45;
      ch.add(s);
      const pad = makeMesh(new THREE.BoxGeometry(0.38, 0.025, 0.37), chairPadMat, `KCh_Pad${i}`);
      pad.position.y = 0.48;
      ch.add(pad);
      [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]].forEach(([lx, lz], li) => {
        const leg = makeMesh(new THREE.CylinderGeometry(0.016, 0.013, 0.44, 8), mats.oakWood, `KCh_L${i}_${li}`);
        leg.position.set(lx, 0.22, lz);
        ch.add(leg);
      });
      // Two side stiles + top rail + 4 vertical slats!
      [-0.18, 0.18].forEach((sx, si) => {
        const stile = makeMesh(new THREE.BoxGeometry(0.032, 0.48, 0.032), mats.oakWood, `KCh_Stile${i}_${si}`);
        stile.position.set(sx, 0.70, -0.18);
        ch.add(stile);
      });
      const topRail = makeMesh(new THREE.BoxGeometry(0.40, 0.055, 0.035), mats.oakWood, `KCh_Top${i}`);
      topRail.position.set(0, 0.92, -0.18);
      ch.add(topRail);
      for (let sl = -1.5; sl <= 1.5; sl += 1) {
        const slat = makeMesh(new THREE.BoxGeometry(0.028, 0.38, 0.016), mats.oakWood, `KCh_Slat${i}_${sl}`);
        slat.position.set(sl * 0.085, 0.69, -0.18);
        ch.add(slat);
      }
      kit.add(ch);
    });

    // Hanging Scandinavian White Pendant Lamp over Kitchen Table + Recessed Ceiling Spotlights (attached to ceilingGroup!)
    const kPend = new THREE.Group();
    kPend.name = 'Kitchen_TablePendantLamp';
    kPend.position.set(3.38, H, -5.95);
    const pBox = makeMesh(new THREE.BoxGeometry(0.09, 0.06, 0.12), mats.hallRug, 'KPend_JunctionBox');
    pBox.position.y = -0.03;
    kPend.add(pBox);
    const pCord = makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.78, 8), mats.trimWhite, 'KPend_Cord');
    pCord.position.y = -0.42;
    kPend.add(pCord);
    const pShade = makeMesh(new THREE.ConeGeometry(0.22, 0.24, 20), mats.porcelain, 'KPend_WhiteShade');
    pShade.position.y = -0.88;
    kPend.add(pShade);
    const pBulb = makeMesh(new THREE.SphereGeometry(0.05, 10, 8), mats.lampGlow, 'KPend_Bulb');
    pBulb.position.y = -0.96;
    kPend.add(pBulb);
    ceilingGroup.add(kPend);

    [[1.45, -7.05], [2.75, -7.05], [1.45, -5.05], [2.75, -5.05]].forEach(([sx, sz], i) => {
      const spot = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.012, 12), mats.lampGlow, `Kitchen_CeilingSpot_${i}`);
      spot.position.set(sx, H - 0.006, sz);
      ceilingGroup.add(spot);
    });

    const oldBox = { x0: 0.51, x1: 4.35, z0: -8.00, z1: -4.01 };
    const newBox = { x0: NEW_HOUSE.spineX + wT / 2, x1: NEW_HOUSE.xMax, z0: NEW_NORTH.zKitN, z1: NEW_NORTH.zFoyerN - wT / 2 };
    [kit, wallsExterior.north, ceilingGroup].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(kit);
  }

  // ==================== 8. BLUE LAUNDRY ROOM (4.48 × 2.35 m!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('Laundry');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const laun = new THREE.Group();
    laun.name = 'Room_Blue_LaundryRoom';
    const zN = NORTH.zKitN + wT / 2;   // -7.94 (inner North wall face)
    const zS = NORTH.zLivingN - wT / 2; // -5.91 (inner South wall face)
    const xE = HOUSE.spineX - wT / 2;   // +0.39 (inner East wall face)

    const copperMat = new THREE.MeshStandardMaterial({ color: 0xb56d45, roughness: 0.34, metalness: 0.82 });
    const redLedMat = new THREE.MeshStandardMaterial({ color: 0xff2b2b, emissive: 0xff1e1e, emissiveIntensity: 2.4 });
    const binYellowMat = new THREE.MeshStandardMaterial({ color: 0xdec452, roughness: 0.45 });
    const binClearMat = new THREE.MeshStandardMaterial({ color: 0xe6ecf0, roughness: 0.28, transparent: true, opacity: 0.65 });
    const limeBucketMat = new THREE.MeshStandardMaterial({ color: 0x8bb056, roughness: 0.45 });
    const sageTrayMat = new THREE.MeshStandardMaterial({ color: 0x5c8c68, roughness: 0.48 });
    const turqMat = new THREE.MeshStandardMaterial({ color: 0x6cb8c4, roughness: 0.55 });
    const wickerMat = new THREE.MeshStandardMaterial({ color: 0x9c6e42, roughness: 0.88 });
    const fuseBoxMat = new THREE.MeshStandardMaterial({ color: 0x4b6370, roughness: 0.42, metalness: 0.35 });
    const padGreyMat = new THREE.MeshStandardMaterial({ color: 0xa4a6a2, roughness: 0.85 });
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xd0d0ca, roughness: 0.7 });
    const detGreenMat = new THREE.MeshStandardMaterial({ color: 0x5a9e48, roughness: 0.52 });
    const detBlueMat = new THREE.MeshStandardMaterial({ color: 0x447ec2, roughness: 0.45 });

    // Subtle white wooden ceiling crown molding along North & South walls (laun_1, laun_3, laun_11!)
    [zN + 0.015, zS - 0.015].forEach((cz, ci) => {
      const crown = makeMesh(new THREE.BoxGeometry(4.14, 0.036, 0.025), mats.trimWhite, `Laundry_Crown_${ci}`);
      crown.position.set(-1.68, H - 0.018, cz);
      laun.add(crown);
    });

    // --- 8a. NORTH WALL (Z = -7.94) going East -> West ---
    // 1. Tall White Cabinet + 2-Tier Built-In Open Upper Storage Cubbies + Hanging Bag on Front (X: -1.16..-0.52, laun_1 right!)
    const tallCab = makeMesh(new THREE.BoxGeometry(0.64, 1.72, 0.58), mats.whiteCab, 'Laundry_NorthStorageCab');
    tallCab.position.set(-0.84, 0.86, zN + 0.29);
    laun.add(tallCab);
    // Open upper cubby frame (Y = 1.72..2.38) with middle shelf & translucent storage bins!
    [-1.15, -0.53].forEach((sx, si) => {
      const side = makeMesh(new THREE.BoxGeometry(0.025, 0.68, 0.56), mats.whiteCab, `NorthCab_CubbySide_${si}`);
      side.position.set(sx, 2.06, zN + 0.29);
      laun.add(side);
    });
    [2.04, 2.38].forEach((sy, si) => {
      const sh = makeMesh(new THREE.BoxGeometry(0.64, 0.024, 0.56), mats.whiteCab, `NorthCab_CubbyShelf_${si}`);
      sh.position.set(-0.84, sy, zN + 0.29);
      laun.add(sh);
    });
    [1.86, 2.18].forEach((by, bi) => {
      const cBin = makeMesh(new THREE.BoxGeometry(0.46, 0.24, 0.38), binClearMat, `NorthCab_UpperBin_${bi}`);
      cBin.position.set(-0.84, by, zN + 0.32);
      tagClutter(cBin);
      laun.add(cBin);
    });
    // Soft tapered cloth bag hanging from a hook on the South front door of the tall cabinet (aud_laundry_1 & laun_1!)
    const cabHook = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 0.03, 8), mats.chrome, 'NorthCab_BagHook');
    cabHook.rotation.x = Math.PI / 2;
    cabHook.position.set(-0.76, 1.24, zN + 0.595);
    laun.add(cabHook);
    const cabBag = makeMesh(new THREE.ConeGeometry(0.11, 0.34, 12), mats.hallRug, 'NorthCab_HangingBag');
    cabBag.scale.set(0.85, 1.0, 0.34);
    cabBag.position.set(-0.76, 1.06, zN + 0.62);
    tagClutter(cabBag);
    laun.add(cabBag);

    // 2. Tall White NIBE Exhaust-Air Heat Pump + Ceiling Duct Box + Charcoal Control Band + Glowing Blue LED (X: -1.84..-1.20, laun_3!)
    const nibe = new THREE.Group();
    nibe.name = 'Laundry_NIBE_HeatPump';
    nibe.position.set(-1.52, 0, zN + 0.31);
    const nBody = makeMesh(new THREE.BoxGeometry(0.62, 2.06, 0.62), mats.porcelain, 'NIBE_Body');
    nBody.position.y = 1.03;
    nibe.add(nBody);
    const nTopBox = makeMesh(new THREE.BoxGeometry(0.62, 0.36, 0.58), mats.whiteCab, 'NIBE_UpperDuctBox');
    nTopBox.position.set(0, 2.24, -0.02);
    nibe.add(nTopBox);
    const nBand = makeMesh(new THREE.BoxGeometry(0.63, 0.13, 0.03), mats.nibePanel, 'NIBE_ControlBand');
    nBand.position.set(0, 1.46, 0.305);
    nibe.add(nBand);
    const nLed = makeMesh(new THREE.BoxGeometry(0.055, 0.022, 0.036), mats.nibeLedBlue, 'NIBE_BlueLED');
    nLed.position.set(0.16, 1.46, 0.308);
    nibe.add(nLed);
    laun.add(nibe);

    // 3. Wall-Mounted Deep Stainless Steel Utility Sink + Wall Chrome Mixer + Exposed Twin Copper Pipes + White Bucket Below (laun_4 & laun_12!)
    const sinkGroup = new THREE.Group();
    sinkGroup.name = 'Laundry_StainlessUtilitySink';
    const sxC = -2.32;
    const sOuter = makeMesh(new THREE.BoxGeometry(0.60, 0.22, 0.48), mats.stainless, 'Laundry_SteelSinkBody');
    sOuter.position.set(sxC, 0.80, zN + 0.26);
    sinkGroup.add(sOuter);
    const sRecess = makeMesh(new THREE.BoxGeometry(0.50, 0.015, 0.38), mats.nibePanel, 'Laundry_SteelSinkBasin');
    sRecess.position.set(sxC, 0.908, zN + 0.26);
    sinkGroup.add(sRecess);
    // Wall-mounted chrome dual-knob mixer faucet + curved spout (laun_4!)
    const mixBar = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.22, 12), mats.chrome, 'Laundry_MixerBar');
    mixBar.rotation.z = Math.PI / 2;
    mixBar.position.set(sxC, 1.16, zN + 0.06);
    sinkGroup.add(mixBar);
    const mixSpout = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 0.22, 10), mats.chrome, 'Laundry_MixerSpout');
    mixSpout.rotation.x = Math.PI / 3;
    mixSpout.position.set(sxC, 1.09, zN + 0.16);
    sinkGroup.add(mixSpout);
    // Twin exposed horizontal copper supply pipes running along blue wall from NIBE to faucet with white clips (laun_4!)
    [1.06, 1.12].forEach((py, pi) => {
      const pipe = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.56, 8), copperMat, `Laundry_CopperPipe_${pi}`);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(-2.12, py, zN + 0.024);
      sinkGroup.add(pipe);
    });
    const pipeClip = makeMesh(new THREE.BoxGeometry(0.028, 0.10, 0.022), mats.trimWhite, 'Laundry_CopperPipeClip');
    pipeClip.position.set(-2.06, 1.09, zN + 0.028);
    sinkGroup.add(pipeClip);
    // Exposed white drain pipe + round white plastic floor bucket under sink (laun_4 & laun_12!)
    const drainPipe = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.56, 10), mats.trimWhite, 'Laundry_SinkDrain');
    drainPipe.position.set(sxC + 0.04, 0.42, zN + 0.14);
    sinkGroup.add(drainPipe);
    const underBucket = makeMesh(new THREE.CylinderGeometry(0.14, 0.11, 0.24, 14), mats.doorWhite, 'Laundry_UnderSinkBucket');
    underBucket.position.set(sxC - 0.08, 0.12, zN + 0.30);
    tagClutter(underBucket);
    sinkGroup.add(underBucket);
    laun.add(sinkGroup);

    // Inverted-U white washer drain standpipe + White Wall Safety Switch Box with Glowing RED Indicator Light! (laun_4, laun_12, laun_13!)
    const standU = makeMesh(new THREE.TorusGeometry(0.055, 0.018, 8, 12, Math.PI), mats.trimWhite, 'Laundry_WasherStandpipeU');
    standU.position.set(-2.82, 1.00, zN + 0.055);
    laun.add(standU);
    [-0.055, 0.055].forEach((ox, oi) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.36, 8), mats.trimWhite, `Laundry_StandLeg_${oi}`);
      leg.position.set(-2.82 + ox, 0.82, zN + 0.055);
      laun.add(leg);
    });
    const swBox = makeMesh(new THREE.BoxGeometry(0.10, 0.14, 0.065), mats.trimWhite, 'Laundry_SafetySwitchBox');
    swBox.position.set(-2.84, 1.38, zN + 0.035);
    laun.add(swBox);
    const swLed = makeMesh(new THREE.SphereGeometry(0.014, 10, 8), redLedMat, 'Laundry_SwitchRedLED');
    swLed.position.set(-2.86, 1.38, zN + 0.070);
    laun.add(swLed);

    // 4. White Front-Loading Washing Machine in NW Corner (facing SOUTH +Z, vibration mat, slanted fascia, ribbed East side, draped towel & top tub! laun_3 & laun_12!)
    const washerG = new THREE.Group();
    washerG.name = 'Laundry_WashingMachine';
    washerG.position.set(-3.31, 0, zN + 0.33);
    const wMat = makeMesh(new THREE.BoxGeometry(0.66, 0.024, 0.66), mats.greyRug, 'Washer_RubberMat');
    wMat.position.y = 0.012;
    washerG.add(wMat);
    const wBody = makeMesh(new THREE.BoxGeometry(0.60, 0.84, 0.60), mats.porcelain, 'Washer_Body');
    wBody.position.y = 0.444;
    washerG.add(wBody);
    // Embossed horizontal stiffening ribs on visible East (+X) side panel (laun_3 & laun_12!)
    [0.24, 0.40, 0.56, 0.70].forEach((ry, ri) => {
      const rib = makeMesh(new THREE.BoxGeometry(0.012, 0.035, 0.46), mats.whiteCab, `Washer_EastRib_${ri}`);
      rib.position.set(0.304, ry, 0);
      washerG.add(rib);
    });
    // Slanted top front control fascia with black LCD display + white selector dial (laun_12!)
    const wPanel = makeMesh(new THREE.BoxGeometry(0.58, 0.14, 0.03), mats.porcelain, 'Washer_ControlFascia');
    wPanel.position.set(0, 0.78, 0.302);
    wPanel.rotation.x = -0.22;
    washerG.add(wPanel);
    const wScreen = makeMesh(new THREE.BoxGeometry(0.14, 0.05, 0.014), mats.tvScreen, 'Washer_BlackDisplay');
    wScreen.position.set(-0.04, 0.79, 0.316);
    wScreen.rotation.x = -0.22;
    washerG.add(wScreen);
    const wDial = makeMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.02, 12), mats.hallRug, 'Washer_Dial');
    wDial.rotation.x = Math.PI / 2 - 0.22;
    wDial.position.set(0.12, 0.78, 0.32);
    washerG.add(wDial);
    // Front porthole door + striped pinkish-white towel draped over the open door! (laun_3 & laun_12!)
    const wDrumRim = makeMesh(new THREE.CylinderGeometry(0.20, 0.20, 0.045, 20), mats.doorWhite, 'Washer_DoorRim');
    wDrumRim.rotation.x = Math.PI / 2;
    wDrumRim.position.set(0, 0.46, 0.31);
    washerG.add(wDrumRim);
    const wDrumGlass = makeMesh(new THREE.CylinderGeometry(0.145, 0.145, 0.05, 18), mats.tvScreen, 'Washer_DoorGlass');
    wDrumGlass.rotation.x = Math.PI / 2;
    wDrumGlass.position.set(0, 0.46, 0.315);
    washerG.add(wDrumGlass);
    const wTowel = makeMesh(new THREE.BoxGeometry(0.18, 0.32, 0.09), new THREE.MeshStandardMaterial({ color: 0xe6d4cc, roughness: 0.92 }), 'Washer_DrapedTowel');
    wTowel.position.set(-0.10, 0.56, 0.35);
    wTowel.rotation.z = 0.14;
    tagClutter(wTowel);
    washerG.add(wTowel);
    // Clear plastic tub with turquoise cleaning rag sitting on top of washer (laun_12 & laun_13!)
    const topTub = makeMesh(new THREE.CylinderGeometry(0.12, 0.10, 0.15, 14), binClearMat, 'Washer_TopClearTub');
    topTub.position.set(0.06, 0.94, 0.04);
    tagClutter(topTub);
    washerG.add(topTub);
    const topRag = makeMesh(new THREE.BoxGeometry(0.14, 0.08, 0.10), turqMat, 'Washer_TopTurqRag');
    topRag.position.set(0.10, 0.98, 0.11);
    topRag.rotation.z = -0.3;
    tagClutter(topRag);
    washerG.add(topRag);
    laun.add(washerG);

    // 5. Two-Tier White Slotted-Rail Wall Shelves above Washer & Sink loaded with Baskets, Swedish Detergent Cartons & Bottles! (laun_5, laun_12, laun_13!)
    [-3.52, -2.84, -2.14].forEach((tx, ti) => {
      const track = makeMesh(new THREE.BoxGeometry(0.025, 0.88, 0.018), mats.trimWhite, `Laundry_ElfaTrack_${ti}`);
      track.position.set(tx, 1.78, zN + 0.012);
      laun.add(track);
    });
    [1.62, 2.00].forEach((sy, i) => {
      const sh = makeMesh(new THREE.BoxGeometry(1.74, 0.024, 0.28), mats.trimWhite, `Laundry_DetergentShelf_${i}`);
      sh.position.set(-2.82, sy, zN + 0.15);
      laun.add(sh);
    });
    // Upper shelf (Y = 2.00): 2 perforated white organizer baskets + green-and-white detergent boxes + yellow cloth! (laun_13!)
    [-3.38, -2.68].forEach((bx, bi) => {
      const bask = makeMesh(new THREE.BoxGeometry(0.42, 0.24, 0.24), mats.doorWhite, `DetShelf_TopBasket_${bi}`);
      bask.position.set(bx, 2.13, zN + 0.15);
      tagClutter(bask);
      laun.add(bask);
    });
    [-3.04, -2.26].forEach((dx, di) => {
      const box = makeMesh(new THREE.BoxGeometry(0.14, 0.24, 0.10), detGreenMat, `DetShelf_GrummeBox_${di}`);
      box.position.set(dx, 2.13, zN + 0.16);
      tagClutter(box);
      laun.add(box);
    });
    const yelCloth = makeMesh(new THREE.BoxGeometry(0.12, 0.18, 0.14), binYellowMat, 'DetShelf_YellowCloth');
    yelCloth.position.set(-3.66, 2.12, zN + 0.16);
    tagClutter(yelCloth);
    laun.add(yelCloth);
    // Lower shelf (Y = 1.62): Blue sponge caddy + liquid detergent jugs & spray bottles! (laun_13!)
    const blueCaddy = makeMesh(new THREE.BoxGeometry(0.28, 0.16, 0.20), detBlueMat, 'DetShelf_BlueCaddy');
    blueCaddy.position.set(-3.36, 1.71, zN + 0.15);
    tagClutter(blueCaddy);
    laun.add(blueCaddy);
    [
      [-3.06, 0.24, mats.porcelain],
      [-2.88, 0.22, detGreenMat],
      [-2.52, 0.24, detBlueMat],
      [-2.34, 0.26, mats.porcelain],
      [-2.16, 0.24, limeBucketMat],
    ].forEach(([bx, bh, bMat], bi) => {
      const bot = makeMesh(new THREE.CylinderGeometry(0.042, 0.046, bh, 10), bMat, `DetShelf_Bottle_${bi}`);
      bot.position.set(bx, 1.63 + bh / 2, zN + 0.16);
      tagClutter(bot);
      laun.add(bot);
    });

    // Hanging Pink Star-Arm Sock-Clip Dryer with Dark Socks clipped underneath! (laun_3, laun_12, laun_13!)
    const sockRack = new THREE.Group();
    sockRack.name = 'Laundry_PinkSockRack';
    sockRack.position.set(-3.30, 1.38, zN + 0.34);
    const sHook = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.24, 8), mats.pinkPlastic, 'SockRack_Stem');
    sHook.position.y = 0.12;
    sockRack.add(sHook);
    [0, Math.PI / 3, (2 * Math.PI) / 3].forEach((ang, ai) => {
      const arm = makeMesh(new THREE.BoxGeometry(0.42, 0.022, 0.022), mats.pinkPlastic, `SockRack_Arm_${ai}`);
      arm.rotation.y = ang;
      sockRack.add(arm);
    });
    for (let sk = 0; sk < 5; sk++) {
      const a = (sk / 5) * Math.PI * 2 + 0.3;
      const sock = makeMesh(new THREE.BoxGeometry(0.055, 0.24, 0.032), mats.castIron, `SockRack_Sock_${sk}`);
      sock.position.set(Math.cos(a) * 0.14, -0.14, Math.sin(a) * 0.14);
      sockRack.add(sock);
    }
    tagClutter(sockRack);
    laun.add(sockRack);

    // --- 8b. SOUTH WALL (Z = -5.91) going East -> West ---
    // 1. Two-Tier Long White Overhead Storage Shelves on Crisp Triangular Wall Brackets + Yellow & Clear Bins! (laun_1, laun_9, laun_11!)
    const triShape = new THREE.Shape();
    triShape.moveTo(0, 0);
    triShape.lineTo(0.26, 0);
    triShape.lineTo(0, -0.18);
    triShape.closePath();
    const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.018, bevelEnabled: false });
    [1.72, 2.04].forEach((sy, tier) => {
      const lShelf = makeMesh(new THREE.BoxGeometry(2.36, 0.024, 0.36), mats.trimWhite, `Laundry_SouthOverheadShelf_${tier}`);
      lShelf.position.set(-0.80, sy, zS - 0.18);
      laun.add(lShelf);
      [-1.78, -1.16, -0.52, 0.14].forEach((bx, bi) => {
        const brk = makeMesh(triGeo, mats.trimWhite, `SouthShelf_Brk_${tier}_${bi}`);
        brk.rotation.y = Math.PI / 2;
        brk.position.set(bx - 0.009, sy - 0.012, zS);
        laun.add(brk);
      });
    });
    // Top tier bins (including signature bright yellow storage bin near West end — laun_11!)
    [
      [-1.80, 0.34, binClearMat],
      [-1.40, 0.40, binYellowMat],
      [-0.94, 0.42, mats.doorWhite],
      [-0.44, 0.44, binClearMat],
      [0.08, 0.38, binClearMat],
    ].forEach(([bx, bw, bMat], bi) => {
      const bin = makeMesh(new THREE.BoxGeometry(bw, 0.26, 0.30), bMat, `SouthShelf_TopBin_${bi}`);
      bin.position.set(bx, 2.18, zS - 0.18);
      tagClutter(bin);
      laun.add(bin);
    });
    // Lower tier clear/white organizer bins
    for (let b = 0; b < 5; b++) {
      const bin = makeMesh(new THREE.BoxGeometry(0.38, 0.20, 0.28), b % 2 === 0 ? binClearMat : mats.doorWhite, `SouthShelf_LowBin_${b}`);
      bin.position.set(-1.74 + b * 0.46, 1.83, zS - 0.18);
      tagClutter(bin);
      laun.add(bin);
    }

    // 2. SE Coat Rail with Hanging Winter Coats (Navy, Red, Dark Parka + White Reflective Strap!) & 2-Tier Oak Shoe Rack (laun_9 & laun_15!)
    const coatRod = makeMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.92, 8), mats.oakWood, 'Laundry_CoatRail');
    coatRod.rotation.z = Math.PI / 2;
    coatRod.position.set(-0.12, 1.60, zS - 0.22);
    laun.add(coatRod);
    const coatSpecs = [
      [0.24, 0x3b485c, 0.74],  // navy jacket
      [0.04, 0x9e1b22, 0.78],  // bright red jacket (laun_2 & laun_15!)
      [-0.18, 0x242b28, 0.86], // heavy dark-green/black winter parka
      [-0.38, 0x26282e, 0.82], // charcoal winter coat
    ];
    coatSpecs.forEach(([cx, col, ch], i) => {
      const c = makeMesh(
        new THREE.BoxGeometry(0.20, ch, 0.22),
        new THREE.MeshStandardMaterial({ color: col, roughness: 0.88 }),
        `Laundry_Coat_${i}`
      );
      c.position.set(cx, 1.56 - ch / 2, zS - 0.24);
      tagClutter(c);
      laun.add(c);
    });
    const reflStrap = makeMesh(new THREE.BoxGeometry(0.036, 0.48, 0.015), mats.doorWhite, 'Laundry_ReflectiveStrap');
    reflStrap.position.set(-0.18, 1.38, zS - 0.36);
    tagClutter(reflStrap);
    laun.add(reflStrap);

    // 2-tier slatted oak shoe rack underneath coats with winter boots (laun_9 & laun_15!)
    const shoeRack = new THREE.Group();
    shoeRack.name = 'Laundry_OakShoeRack';
    shoeRack.position.set(-0.06, 0, zS - 0.18);
    [-0.36, 0.36].forEach((sx, si) => {
      const side = makeMesh(new THREE.BoxGeometry(0.03, 0.38, 0.30), mats.oakWood, `ShoeRack_Side_${si}`);
      side.position.set(sx, 0.19, 0);
      shoeRack.add(side);
    });
    [0.14, 0.32].forEach((sy, si) => {
      const tier = makeMesh(new THREE.BoxGeometry(0.72, 0.024, 0.28), mats.oakWood, `ShoeRack_Tier_${si}`);
      tier.position.set(0, sy, 0);
      shoeRack.add(tier);
    });
    [-0.20, 0.02, 0.22].forEach((bx, bi) => {
      const boot = makeMesh(new THREE.BoxGeometry(0.14, 0.14, 0.24), mats.castIron, `ShoeRack_Boot_${bi}`);
      boot.position.set(bx, 0.07, -0.04);
      tagClutter(boot);
      shoeRack.add(boot);
    });
    laun.add(shoeRack);

    // 3. Spare Oak Slatted-Back Chair with Pale Grey Cushioned Seat (laun_9, laun_10, laun_15!)
    const spareChair = new THREE.Group();
    spareChair.name = 'Laundry_SpareOakChair';
    spareChair.position.set(-0.78, 0, zS - 0.24);
    spareChair.rotation.y = Math.PI + 0.10; // facing North into aisle!
    const scSeat = makeMesh(new THREE.BoxGeometry(0.42, 0.036, 0.41), mats.oakWood, 'SpareCh_Seat');
    scSeat.position.y = 0.45;
    spareChair.add(scSeat);
    const scPad = makeMesh(new THREE.BoxGeometry(0.38, 0.026, 0.37), padGreyMat, 'SpareCh_Pad');
    scPad.position.y = 0.48;
    spareChair.add(scPad);
    [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]].forEach(([lx, lz], li) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.016, 0.013, 0.44, 8), mats.oakWood, `SpareCh_Leg_${li}`);
      leg.position.set(lx, 0.22, lz);
      spareChair.add(leg);
    });
    [-0.18, 0.18].forEach((sx, si) => {
      const st = makeMesh(new THREE.BoxGeometry(0.032, 0.48, 0.032), mats.oakWood, `SpareCh_Stile_${si}`);
      st.position.set(sx, 0.70, -0.18);
      spareChair.add(st);
    });
    const scTop = makeMesh(new THREE.BoxGeometry(0.40, 0.055, 0.035), mats.oakWood, 'SpareCh_Top');
    scTop.position.set(0, 0.92, -0.18);
    spareChair.add(scTop);
    for (let sl = -1.5; sl <= 1.5; sl += 1) {
      const slat = makeMesh(new THREE.BoxGeometry(0.028, 0.38, 0.016), mats.oakWood, `SpareCh_Slat_${sl}`);
      slat.position.set(sl * 0.085, 0.69, -0.18);
      spareChair.add(slat);
    }
    laun.add(spareChair);
    // Floor slippers & turquoise bag right beside spare chair & changing table (laun_1, laun_7, laun_10!)
    const turqBag = makeMesh(new THREE.BoxGeometry(0.16, 0.24, 0.16), turqMat, 'Laundry_TurqFloorBag');
    turqBag.position.set(-1.02, 0.12, zS - 0.44);
    tagClutter(turqBag);
    laun.add(turqBag);
    [[-1.18, zS - 0.66, 0xb8864b], [-1.32, zS - 0.56, 0xc4b8a6]].forEach(([sx, sz, col], si) => {
      [-0.06, 0.06].forEach((ox, pi) => {
        const slip = makeMesh(new THREE.BoxGeometry(0.09, 0.05, 0.22), new THREE.MeshStandardMaterial({ color: col, roughness: 0.88 }), `Laundry_Slipper_${si}_${pi}`);
        slip.position.set(sx + ox, 0.025, sz);
        slip.rotation.y = (si === 0 ? 0.25 : -0.2);
        tagClutter(slip);
        laun.add(slip);
      });
    });

    // 4. White Scalloped-Rail Baby Changing Table / Folding Cupboard ("Skötbord", X: -1.80..-1.06, laun_7, laun_10, laun_11!)
    const chTbl = new THREE.Group();
    chTbl.name = 'Laundry_ChangingTableCupboard';
    chTbl.position.set(-1.43, 0, zS - 0.24);
    const ctBase = makeMesh(new THREE.BoxGeometry(0.74, 0.86, 0.46), mats.whiteCab, 'ChangingTbl_Base');
    ctBase.position.y = 0.43;
    chTbl.add(ctBase);
    const ctSeam = makeMesh(new THREE.BoxGeometry(0.008, 0.80, 0.01), seamMat, 'ChangingTbl_DoorSeam');
    ctSeam.position.set(0, 0.43, -0.232);
    chTbl.add(ctSeam);
    [-0.05, 0.05].forEach((kx, ki) => {
      const kn = makeMesh(new THREE.SphereGeometry(0.014, 8, 8), mats.chrome, `ChangingTbl_Knob_${ki}`);
      kn.position.set(kx, 0.68, -0.245);
      chTbl.add(kn);
    });
    const ctTop = makeMesh(new THREE.BoxGeometry(0.76, 0.028, 0.56), mats.doorWhite, 'ChangingTbl_FoldTop');
    ctTop.position.set(0, 0.875, -0.05);
    chTbl.add(ctTop);
    // Raised curved side guard rails on East & West edges of the changing table (laun_7 & laun_11!)
    [-0.37, 0.37].forEach((gx, gi) => {
      const rail = makeMesh(new THREE.BoxGeometry(0.024, 0.14, 0.54), mats.whiteCab, `ChangingTbl_SideGuard_${gi}`);
      rail.position.set(gx, 0.94, -0.04);
      chTbl.add(rail);
    });
    // Clutter on top of changing table: white organizer tray with bright green & yellow items + dark brown shoebox + folded sheet (laun_7!)
    const ctTray = makeMesh(new THREE.BoxGeometry(0.26, 0.06, 0.20), mats.porcelain, 'ChangingTbl_Tray');
    ctTray.position.set(0.20, 0.92, 0.04);
    tagClutter(ctTray);
    chTbl.add(ctTray);
    const ctYel = makeMesh(new THREE.BoxGeometry(0.08, 0.09, 0.08), binYellowMat, 'ChangingTbl_TrayYellow');
    ctYel.position.set(0.22, 0.97, 0.05);
    tagClutter(ctYel);
    chTbl.add(ctYel);
    const ctShoeBox = makeMesh(new THREE.BoxGeometry(0.28, 0.11, 0.20), mats.brownLeather, 'ChangingTbl_ShoeBox');
    ctShoeBox.position.set(-0.18, 0.945, 0.06);
    ctShoeBox.rotation.y = 0.14;
    tagClutter(ctShoeBox);
    chTbl.add(ctShoeBox);
    const ctCloth = makeMesh(new THREE.BoxGeometry(0.42, 0.025, 0.28), mats.doorWhite, 'ChangingTbl_FoldCloth');
    ctCloth.position.set(-0.04, 0.90, -0.14);
    tagClutter(ctCloth);
    chTbl.add(ctCloth);
    laun.add(chTbl);

    // Folded ironing board / rack tucked upright beside Tall Linen Closet + Wicker Basket & Light-Blue Bag on floor (cleanly clear of closet!)
    const foldBoard = makeMesh(new THREE.BoxGeometry(0.045, 1.24, 0.34), wickerMat, 'Laundry_TuckedIroningBoard');
    foldBoard.position.set(-1.90, 0.62, zS - 0.28);
    tagClutter(foldBoard);
    laun.add(foldBoard);
    const basketInnerMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1c, roughness: 0.95 });
    const wickerBask = makeMesh(new THREE.CylinderGeometry(0.15, 0.115, 0.27, 16), wickerMat, 'Laundry_WickerBasket');
    wickerBask.position.set(-1.82, 0.135, zS - 0.68);
    tagClutter(wickerBask);
    laun.add(wickerBask);
    const wickerIn = makeMesh(new THREE.CylinderGeometry(0.132, 0.132, 0.008, 16), basketInnerMat, 'Laundry_WickerInner');
    wickerIn.position.set(-1.82, 0.271, zS - 0.68);
    tagClutter(wickerIn);
    laun.add(wickerIn);
    const blueFloorBag = makeMesh(new THREE.BoxGeometry(0.28, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: 0x96aab8, roughness: 0.78 }), 'Laundry_BlueFloorBag');
    blueFloorBag.position.set(-1.48, 0.08, zS - 0.70);
    blueFloorBag.rotation.y = 0.32;
    tagClutter(blueFloorBag);
    laun.add(blueFloorBag);

    // 5. Projecting Full-Height Tall White Linen Closet with Crown Trim (X: -2.66..-2.00, Z: -6.52..-5.91, laun_1, laun_3, laun_11!)
    const linenCloset = makeMesh(new THREE.BoxGeometry(0.66, 2.38, 0.61), mats.whiteCab, 'Laundry_TallLinenCloset');
    linenCloset.position.set(-2.33, 1.19, zS - 0.305);
    laun.add(linenCloset);
    const lcCrown = makeMesh(new THREE.BoxGeometry(0.69, 0.04, 0.64), mats.trimWhite, 'Laundry_LinenClosetCrown');
    lcCrown.position.set(-2.33, 2.39, zS - 0.31);
    laun.add(lcCrown);

    // 6. SW Full-Height 4-Tier Laundry-Basket Shelving Alcove (X: -3.72..-2.68, laun_6 & laun_14!)
    const swNook = new THREE.Group();
    swNook.name = 'Laundry_SW_4TierBasketAlcove';
    const swBase = makeMesh(new THREE.BoxGeometry(0.98, 0.72, 0.48), mats.whiteCab, 'SWAlcove_LowerCab');
    swBase.position.set(-3.20, 0.36, zS - 0.24);
    swNook.add(swBase);
    // Overflowing white laundry basket + draped white sheet + turquoise sock-clip dryer + pink bath puff (laun_6!)
    const swLowBask = makeMesh(new THREE.BoxGeometry(0.62, 0.26, 0.42), mats.doorWhite, 'SWAlcove_OverflowBasket');
    swLowBask.position.set(-3.16, 0.85, zS - 0.30);
    tagClutter(swLowBask);
    swNook.add(swLowBask);
    const swSheet = makeMesh(new THREE.SphereGeometry(0.24, 10, 8), mats.porcelain, 'SWAlcove_WhiteSheet');
    swSheet.scale.set(1.45, 0.62, 1.0);
    swSheet.position.set(-3.26, 1.02, zS - 0.38);
    tagClutter(swSheet);
    swNook.add(swSheet);
    const swTurqClips = makeMesh(new THREE.BoxGeometry(0.40, 0.03, 0.24), turqMat, 'SWAlcove_TurqClipDryer');
    swTurqClips.position.set(-3.30, 0.74, zS - 0.56);
    tagClutter(swTurqClips);
    swNook.add(swTurqClips);
    const pinkPuff = makeMesh(new THREE.DodecahedronGeometry(0.065, 1), mats.pinkPlastic, 'SWAlcove_PinkPuff');
    pinkPuff.position.set(-2.90, 0.64, zS - 0.52);
    tagClutter(pinkPuff);
    swNook.add(pinkPuff);
    // Three upper built-in shelves (Y = 1.18, 1.56, 1.92) loaded with perforated white laundry baskets & clear bins (laun_14!)
    [1.18, 1.56, 1.92].forEach((sy, si) => {
      const sh = makeMesh(new THREE.BoxGeometry(1.04, 0.026, 0.48), mats.trimWhite, `SWAlcove_Shelf_${si}`);
      sh.position.set(-3.20, sy, zS - 0.24);
      swNook.add(sh);
    });
    const swBask1 = makeMesh(new THREE.BoxGeometry(0.72, 0.30, 0.42), mats.doorWhite, 'SWAlcove_LargeWhiteBasket');
    swBask1.position.set(-3.18, 1.34, zS - 0.26);
    tagClutter(swBask1);
    swNook.add(swBask1);
    const swBask2 = makeMesh(new THREE.BoxGeometry(0.42, 0.26, 0.38), mats.doorWhite, 'SWAlcove_MidBasket');
    swBask2.position.set(-2.96, 1.70, zS - 0.25);
    tagClutter(swBask2);
    swNook.add(swBask2);
    for (let b = 0; b < 3; b++) {
      const topB = makeMesh(new THREE.BoxGeometry(0.28, 0.22, 0.34), binClearMat, `SWAlcove_TopBin_${b}`);
      topB.position.set(-3.50 + b * 0.31, 2.04, zS - 0.25);
      tagClutter(topB);
      swNook.add(topB);
    }
    const redTopBox = makeMesh(new THREE.BoxGeometry(0.48, 0.16, 0.30), mats.fireExRed, 'SWAlcove_RedTopBox');
    redTopBox.position.set(-3.20, 2.24, zS - 0.24);
    tagClutter(redTopBox);
    swNook.add(redTopBox);
    laun.add(swNook);

    // --- 8c. WEST WET-ZONE FLOOR ACCESSORIES (Open-Top Bucket, Laundry Basket, Tray & Standing Mop! laun_3 & laun_12!) ---
    const hollowDark = new THREE.MeshStandardMaterial({ color: 0x5d6268, roughness: 0.88 });
    const greyBask = makeMesh(new THREE.CylinderGeometry(0.21, 0.16, 0.28, 18), mats.hallRug, 'Laundry_RoundGreyBasket');
    greyBask.position.set(-3.24, 0.14, -7.02);
    tagClutter(greyBask);
    laun.add(greyBask);
    const greyBaskIn = makeMesh(new THREE.CylinderGeometry(0.185, 0.185, 0.008, 18), hollowDark, 'Laundry_GreyBasketIn');
    greyBaskIn.position.set(-3.24, 0.281, -7.02);
    tagClutter(greyBaskIn);
    laun.add(greyBaskIn);
    const bktG = makeMesh(new THREE.CylinderGeometry(0.145, 0.115, 0.26, 16), limeBucketMat, 'Laundry_LimeGreenBucket');
    bktG.position.set(-3.10, 0.13, -6.64);
    tagClutter(bktG);
    laun.add(bktG);
    const bktGIn = makeMesh(new THREE.CylinderGeometry(0.125, 0.125, 0.008, 16), new THREE.MeshStandardMaterial({ color: 0x547032, roughness: 0.85 }), 'Laundry_LimeBucketIn');
    bktGIn.position.set(-3.10, 0.261, -6.64);
    tagClutter(bktGIn);
    laun.add(bktGIn);
    const bktSponge = makeMesh(new THREE.BoxGeometry(0.10, 0.07, 0.10), binYellowMat, 'Laundry_BucketYellowCloth');
    bktSponge.position.set(-3.09, 0.265, -6.64);
    bktSponge.rotation.y = 0.4;
    tagClutter(bktSponge);
    laun.add(bktSponge);
    const sageTray = makeMesh(new THREE.BoxGeometry(0.30, 0.08, 0.40), sageTrayMat, 'Laundry_SagePlasticTray');
    sageTray.position.set(-3.48, 0.04, -6.58);
    tagClutter(sageTray);
    laun.add(sageTray);
    // Standing white flat-pad floor mop leaning near SW alcove (laun_3!)
    const mopPad = makeMesh(new THREE.BoxGeometry(0.24, 0.025, 0.14), mats.porcelain, 'Laundry_MopPad');
    mopPad.position.set(-3.12, 0.015, -6.36);
    tagClutter(mopPad);
    laun.add(mopPad);
    const mopPole = makeMesh(new THREE.CylinderGeometry(0.010, 0.010, 1.18, 8), mats.porcelain, 'Laundry_MopPole');
    mopPole.position.set(-3.12, 0.60, -6.34);
    mopPole.rotation.x = 0.06;
    tagClutter(mopPole);
    laun.add(mopPole);

    // --- 8d. EAST WALL NORTH OF KITCHEN DOOR: COAT HOOK STRIP, JACKETS & ELECTRICAL FUSE BOXES! (laun_9 left!) ---
    const eHookBar = makeMesh(new THREE.BoxGeometry(0.025, 0.09, 0.56), mats.oakWood, 'Laundry_EastHookStrip');
    eHookBar.position.set(xE - 0.015, 1.16, -7.60);
    laun.add(eHookBar);
    [-7.40, -7.56, -7.72].forEach((jz, ji) => {
      const jk = makeMesh(new THREE.BoxGeometry(0.14, 0.68, 0.16), mats.castIron, `Laundry_EastJacket_${ji}`);
      jk.position.set(xE - 0.09, 0.78, jz);
      tagClutter(jk);
      laun.add(jk);
    });
    const limeStrap = makeMesh(new THREE.BoxGeometry(0.025, 0.42, 0.04), limeBucketMat, 'Laundry_EastBagStrap');
    limeStrap.position.set(xE - 0.165, 0.86, -7.56);
    tagClutter(limeStrap);
    laun.add(limeStrap);
    // Wall-mounted grey-blue electrical fuse/breaker cabinet + baseball cap on top + white electrical box (laun_9 left!)
    const fuseBox = makeMesh(new THREE.BoxGeometry(0.12, 0.36, 0.24), fuseBoxMat, 'Laundry_ElectricalFuseBox');
    fuseBox.position.set(xE - 0.06, 1.66, -7.50);
    laun.add(fuseBox);
    const capTop = makeMesh(new THREE.SphereGeometry(0.075, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), mats.fireExRed, 'Laundry_FuseBoxCap');
    capTop.position.set(xE - 0.06, 1.84, -7.50);
    tagClutter(capTop);
    laun.add(capTop);
    const meterBox = makeMesh(new THREE.BoxGeometry(0.09, 0.32, 0.24), mats.doorWhite, 'Laundry_ElectricMeterBox');
    meterBox.position.set(xE - 0.045, 1.68, -7.80);
    laun.add(meterBox);

    // --- 8e. TWO MATCHING ROUND GLOWING OPAL-GLASS CEILING BOWL LAMPS (attached to ceilingGroup! aud_laundry_1 & laun_3!) ---
    [-0.85, -2.68].forEach((lx, li) => {
      const lDome = new THREE.Group();
      lDome.name = `Laundry_CeilingDomeLamp_${li}`;
      lDome.position.set(lx, H, -6.92);
      const base = makeMesh(new THREE.CylinderGeometry(0.12, 0.13, 0.025, 18), mats.trimWhite, `LaunLamp_Base_${li}`);
      base.position.y = -0.012;
      lDome.add(base);
      const bowl = makeMesh(new THREE.SphereGeometry(0.17, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, `LaunLamp_Glass_${li}`);
      bowl.scale.set(1.0, 0.72, 1.0);
      bowl.position.y = -0.025;
      lDome.add(bowl);
      ceilingGroup.add(lDome);
    });

    const oldBox = { x0: -3.75, x1: 0.39, z0: -7.94, z1: -5.91 };
    const newBox = { x0: NEW_HOUSE.xMin, x1: NEW_HOUSE.spineX - wT / 2, z0: NEW_NORTH.zKitN + wT / 2, z1: NEW_NORTH.zLivingN - wT / 2 };
    [laun, ceilingGroup].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(laun);
  }

  // ==================== 9. YELLOW UTILITY STORAGE CORRIDOR (6.80 × 1.80 m!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('Utility');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const util = new THREE.Group();
    util.name = 'Room_Yellow_UtilityCorridor';
    const zN = NORTH.zUtilN;            // -9.65 (inner face of North yellow wall)
    const zS = NORTH.zKitN - wT / 2;    // -8.06 (inner face of East/mid South yellow wall)
    const zSW = NORTH.zKitN - extT;     // -8.16 (inner face of West South yellow wall around Sunroom door)
    const seamMat = new THREE.MeshStandardMaterial({ color: 0xd0cec8, roughness: 0.72 });
    const coolerBlue = new THREE.MeshStandardMaterial({ color: 0x1d5ca8, roughness: 0.42 });
    const lidCyan = new THREE.MeshStandardMaterial({ color: 0x20a6d4, roughness: 0.4 });
    const bagBlue = new THREE.MeshStandardMaterial({ color: 0x2d78bf, roughness: 0.65 });
    const parasolGreen = new THREE.MeshStandardMaterial({ color: 0x185848, roughness: 0.85 });
    const cushGreen = new THREE.MeshStandardMaterial({ color: 0x245c3b, roughness: 0.88 });
    const cushMidGrey = new THREE.MeshStandardMaterial({ color: 0x82868c, roughness: 0.88 });
    const cushSlate = new THREE.MeshStandardMaterial({ color: 0x4d525c, roughness: 0.9 });

    // White ceiling crown molding along North & split South walls of Yellow Corridor (flush with both wall depths!)
    const uCrownN = makeMesh(new THREE.BoxGeometry(NORTH.xUtilE - NORTH.xUtilW, 0.036, 0.025), mats.trimWhite, 'Utility_CrownN');
    uCrownN.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, H - 0.018, zN + 0.015);
    wallsExterior.north.add(uCrownN);
    const uCrownSE = makeMesh(new THREE.BoxGeometry(NORTH.xUtilE - HOUSE.xMin, 0.036, 0.025), mats.trimWhite, 'Utility_CrownSE');
    uCrownSE.position.set((HOUSE.xMin + NORTH.xUtilE) / 2, H - 0.018, zS - 0.015);
    util.add(uCrownSE);
    const uCrownSW = makeMesh(new THREE.BoxGeometry(HOUSE.xMin - NORTH.xUtilW, 0.036, 0.025), mats.trimWhite, 'Utility_CrownSW');
    uCrownSW.position.set((NORTH.xUtilW + HOUSE.xMin) / 2, H - 0.018, zSW - 0.015);
    util.add(uCrownSW);

    // TWO Matching Round Glowing Opal-Glass Ceiling Dome Lamps (East Vestibule & West Storage End, attached to ceilingGroup! util_4 & util_10!)
    [0.20, -4.55].forEach((lx, li) => {
      const uDome = new THREE.Group();
      uDome.name = `Utility_CeilingDomeLamp_${li}`;
      uDome.position.set(lx, H, -8.84);
      const base = makeMesh(new THREE.CylinderGeometry(0.09, 0.10, 0.022, 16), mats.trimWhite, `UtilLamp_Base_${li}`);
      base.position.y = -0.011;
      uDome.add(base);
      const bowl = makeMesh(new THREE.SphereGeometry(0.135, 18, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mats.lampGlow, `UtilLamp_Glass_${li}`);
      bowl.scale.set(1.0, 0.78, 1.0);
      bowl.position.y = -0.02;
      uDome.add(bowl);
      ceilingGroup.add(uDome);
    });

    // --- 9a. SOUTH SIDE LINE-UP GOING EAST -> WEST (util_4, util_5, util_6, util_7, util_9, util_10, util_13!) ---
    // 1. Two Blue Plastic Storage / Cooler Boxes (one with cyan lid) tucked cleanly in front of East end of tall closet (util_9 & util_10!)
    const cool1 = makeMesh(new THREE.BoxGeometry(0.32, 0.30, 0.24), coolerBlue, 'Utility_EastBlueCooler_0');
    cool1.position.set(-0.76, 0.15, zS - 0.68);
    tagClutter(cool1);
    util.add(cool1);
    const cool1Lid = makeMesh(new THREE.BoxGeometry(0.33, 0.032, 0.25), lidCyan, 'Utility_EastCoolerCyanLid');
    cool1Lid.position.set(-0.76, 0.315, zS - 0.68);
    tagClutter(cool1Lid);
    util.add(cool1Lid);
    const cool2 = makeMesh(new THREE.BoxGeometry(0.32, 0.24, 0.24), coolerBlue, 'Utility_EastBlueCooler_1');
    cool2.position.set(-1.14, 0.12, zS - 0.68);
    tagClutter(cool2);
    util.add(cool2);

    // 2. Tall White 2-Door Storage Closet with Twin Round White Knobs & Top Row of Flowerpots! (X: -1.48..-0.58, util_4!)
    const uCloset = makeMesh(new THREE.BoxGeometry(0.90, 2.02, 0.54), mats.whiteCab, 'Utility_TallWhiteCloset');
    uCloset.position.set(-1.03, 1.01, zS - 0.27);
    util.add(uCloset);
    const ucSeam = makeMesh(new THREE.BoxGeometry(0.008, 1.98, 0.01), seamMat, 'Utility_ClosetDoorSeam');
    ucSeam.position.set(-1.03, 1.01, zS - 0.542);
    util.add(ucSeam);
    [-1.08, -0.98].forEach((kx, ki) => {
      const knob = makeMesh(new THREE.SphereGeometry(0.018, 10, 8), mats.porcelain, `Utility_ClosetKnob_${ki}`);
      knob.position.set(kx, 1.04, zS - 0.558);
      util.add(knob);
    });
    // Row of 5 ceramic flowerpots & canisters stored neatly on top of the 2-door closet (util_4 top-left!)
    [-0.68, -0.84, -1.04, -1.22, -1.38].forEach((px, pi) => {
      const pot = makeMesh(
        new THREE.CylinderGeometry(0.075, 0.058, 0.18 + (pi % 2) * 0.03, 12),
        pi === 1 ? mats.brownLeather : mats.porcelain,
        `Utility_ClosetTopPot_${pi}`
      );
      pot.position.set(px, 2.11 + (pi % 2) * 0.015, zS - 0.36);
      tagClutter(pot);
      util.add(pot);
    });

    // 3. Tall Glossy White Fridge/Freezer Tower #1 (X: -2.10..-1.50, H = 1.98 m, aud_util_1, util_4, util_5!)
    const uFridge1 = makeMesh(new THREE.BoxGeometry(0.60, 1.98, 0.56), mats.porcelain, 'Utility_TallFridge1');
    uFridge1.position.set(-1.80, 0.99, zS - 0.28);
    util.add(uFridge1);
    const f1Badge = makeMesh(new THREE.BoxGeometry(0.07, 0.09, 0.008), mats.greyRug, 'Utility_Fridge1Badge');
    f1Badge.position.set(-1.64, 1.64, zS - 0.564);
    util.add(f1Badge);
    const f1Kick = makeMesh(new THREE.BoxGeometry(0.58, 0.01, 0.01), seamMat, 'Utility_Fridge1KickSeam');
    f1Kick.position.set(-1.80, 0.24, zS - 0.562);
    util.add(f1Kick);
    const f1TopMat = makeMesh(new THREE.BoxGeometry(0.54, 0.08, 0.44), mats.floorLaundryLight, 'Utility_Fridge1TopBox');
    f1TopMat.position.set(-1.80, 2.02, zS - 0.30);
    tagClutter(f1TopMat);
    util.add(f1TopMat);

    // 4. Tall White Upright Freezer #2 (X: -2.72..-2.12, H = 1.80 m, side vertical door handle, util_4, util_5, util_9!)
    const uFreezerUp = makeMesh(new THREE.BoxGeometry(0.60, 1.80, 0.56), mats.whiteCab, 'Utility_UprightFreezer');
    uFreezerUp.position.set(-2.42, 0.90, zS - 0.28);
    util.add(uFreezerUp);
    const f2Handle = makeMesh(new THREE.BoxGeometry(0.035, 0.16, 0.04), mats.porcelain, 'Utility_Freezer2Handle');
    f2Handle.position.set(-2.68, 1.00, zS - 0.57);
    util.add(f2Handle);
    const f2TopBox = makeMesh(new THREE.BoxGeometry(0.50, 0.26, 0.42), mats.doorWhite, 'Utility_Freezer2TopBox');
    f2TopBox.position.set(-2.42, 1.93, zS - 0.30);
    tagClutter(f2TopBox);
    util.add(f2TopBox);

    // 5. Low White Chest Freezer with Silver Foil Platter + 2-Tier Overhead White Shelves! (X: -3.86..-2.76, util_6, util_7, util_9!)
    const uChest = makeMesh(new THREE.BoxGeometry(1.10, 0.85, 0.60), mats.whiteCab, 'Utility_ChestFreezer');
    uChest.position.set(-3.31, 0.425, zS - 0.30);
    util.add(uChest);
    const chestLidSeam = makeMesh(new THREE.BoxGeometry(1.105, 0.01, 0.605), seamMat, 'Utility_ChestLidSeam');
    chestLidSeam.position.set(-3.31, 0.78, zS - 0.30);
    util.add(chestLidSeam);
    const platter = makeMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.025, 20), mats.stainless, 'Utility_ChestSilverPlatter');
    platter.position.set(-3.46, 0.865, zS - 0.34);
    tagClutter(platter);
    util.add(platter);
    // Two white shelves mounted on yellow wall above Chest Freezer (util_6 & util_7!)
    [1.54, 1.94].forEach((sy, si) => {
      const sh = makeMesh(new THREE.BoxGeometry(1.06, 0.024, 0.28), mats.trimWhite, `Utility_ChestShelf_${si}`);
      sh.position.set(-3.32, sy, zS - 0.14);
      util.add(sh);
    });
    const wineBot = makeMesh(new THREE.CylinderGeometry(0.038, 0.042, 0.28, 12), mats.castIron, 'Utility_ShelfDarkBottle');
    wineBot.position.set(-3.00, 1.69, zS - 0.16);
    tagClutter(wineBot);
    util.add(wineBot);
    const redTin = makeMesh(new THREE.CylinderGeometry(0.05, 0.05, 0.16, 12), mats.fireExRed, 'Utility_ShelfRedTin');
    redTin.position.set(-3.38, 1.63, zS - 0.16);
    tagClutter(redTin);
    util.add(redTin);
    const whiteCaddy = makeMesh(new THREE.BoxGeometry(0.28, 0.18, 0.22), mats.porcelain, 'Utility_ShelfWhiteCaddy');
    whiteCaddy.position.set(-3.66, 1.64, zS - 0.16);
    tagClutter(whiteCaddy);
    util.add(whiteCaddy);
    [-3.62, -3.32, -3.02].forEach((tx, ti) => {
      const tub = makeMesh(new THREE.BoxGeometry(0.24, 0.24, 0.22), mats.doorWhite, `Utility_ChestTopTub_${ti}`);
      tub.position.set(tx, 2.07, zS - 0.16);
      tagClutter(tub);
      util.add(tub);
    });

    // 6. SW Corner West of Sunroom Door: Rolled Dark-Green Garden Parasol & Tall White Folded Awning Pole (util_6, util_7, util_13!)
    const parasol = makeMesh(new THREE.CylinderGeometry(0.085, 0.135, 1.94, 12), parasolGreen, 'Utility_RolledGreenParasol');
    parasol.position.set(-5.48, 0.97, zSW - 0.14);
    parasol.rotation.z = 0.05;
    tagClutter(parasol);
    util.add(parasol);
    const whitePole = makeMesh(new THREE.BoxGeometry(0.08, 1.88, 0.07), mats.trimWhite, 'Utility_FoldedAwningPole');
    whitePole.position.set(-5.64, 0.94, zSW - 0.10);
    whitePole.rotation.z = 0.04;
    tagClutter(whitePole);
    util.add(whitePole);

    // --- 9b. NORTH SIDE LINE-UP GOING EAST -> WEST (aud_util_1, util_2, util_3, util_9, util_13, util_14!) ---
    // Black fabric sports/tool duffel bag on floor in front of East radiator (util_2 & util_10!)
    const duffel = makeMesh(new THREE.BoxGeometry(0.42, 0.24, 0.28), mats.castIron, 'Utility_EastDuffelBag');
    duffel.position.set(0.34, 0.12, zN + 0.30);
    duffel.rotation.y = 0.12;
    tagClutter(duffel);
    util.add(duffel);

    // Hanging grey work jacket (soft tapered draped silhouette) & blue plastic floor bag right beside Garage Door pilaster (aud_util_1 right!)
    const uWorkJacket = makeMesh(new THREE.CylinderGeometry(0.08, 0.14, 0.68, 12), mats.greyRug, 'Utility_NorthWorkJacket');
    uWorkJacket.scale.set(1.15, 1.0, 0.52);
    uWorkJacket.position.set(-1.30, 0.96, zN + 0.14);
    uWorkJacket.rotation.z = 0.08;
    tagClutter(uWorkJacket);
    wallsExterior.north.add(uWorkJacket);
    const uBlueFloorBag = makeMesh(new THREE.CylinderGeometry(0.11, 0.14, 0.30, 12), bagBlue, 'Utility_NorthBlueFloorBag');
    uBlueFloorBag.scale.set(1.05, 1.0, 0.85);
    uBlueFloorBag.position.set(-1.26, 0.15, zN + 0.28);
    tagClutter(uBlueFloorBag);
    util.add(uBlueFloorBag);

    // Red Canister Vacuum Cleaner with Curved Silver-Grey Hose, Chrome Wand & Black Floor Nozzle + Small White Stool (aud_util_1 & util_9!)
    const redVac = makeMesh(new THREE.BoxGeometry(0.36, 0.22, 0.26), mats.fireExRed, 'Utility_RedVacuum');
    redVac.position.set(-1.60, 0.11, zN + 0.36);
    redVac.rotation.y = 0.18;
    tagClutter(redVac);
    util.add(redVac);
    const vacHose = makeMesh(new THREE.TorusGeometry(0.18, 0.018, 8, 16, Math.PI * 1.2), mats.hallRug, 'Utility_VacuumHose');
    vacHose.position.set(-1.68, 0.36, zN + 0.36);
    vacHose.rotation.y = 0.4;
    tagClutter(vacHose);
    util.add(vacHose);
    const vacWand = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.88, 8), mats.chrome, 'Utility_VacuumWand');
    vacWand.position.set(-1.46, 0.42, zN + 0.40);
    vacWand.rotation.z = 0.32;
    tagClutter(vacWand);
    util.add(vacWand);
    const whiteStool = makeMesh(new THREE.BoxGeometry(0.32, 0.28, 0.22), mats.doorWhite, 'Utility_NorthWhiteStool');
    whiteStool.position.set(-1.90, 0.14, zN + 0.20);
    tagClutter(whiteStool);
    util.add(whiteStool);

    // 3 Iconic Bright Yellow Swedish Reusable Shopping Bags (tapered tote silhouettes with blue handles!) hanging on North Wall! (aud_util_1 & util_3!)
    [-1.58, -2.08, -2.56].forEach((bx, i) => {
      const bG = new THREE.Group();
      bG.name = `Utility_YellowBagGroup_${i}`;
      bG.position.set(bx, 1.08 + (i % 2) * 0.12, zN + 0.16);
      bG.rotation.z = 0.22 - i * 0.08;
      bG.rotation.x = 0.14;
      const bagBody = makeMesh(new THREE.CylinderGeometry(0.12, 0.18, 0.34, 12), mats.bagYellow, `Utility_YellowBag_${i}`);
      bagBody.scale.set(1.15, 1.0, 0.56);
      bG.add(bagBody);
      const bagIn = makeMesh(new THREE.CylinderGeometry(0.10, 0.10, 0.01, 10), new THREE.MeshStandardMaterial({ color: 0x8f7c24, roughness: 0.9 }), `Utility_YellowBagIn_${i}`);
      bagIn.scale.set(1.15, 1.0, 0.56);
      bagIn.position.y = 0.172;
      bG.add(bagIn);
      const strap = makeMesh(new THREE.TorusGeometry(0.085, 0.012, 6, 12, Math.PI), bagBlue, `Utility_YellowBagStrap_${i}`);
      strap.position.y = 0.16;
      bG.add(strap);
      tagClutter(bG);
      wallsExterior.north.add(bG);
    });

    // White Tabletop Linen Mangle / Rotary Iron ("Mangel") on Stand + Red Bag & Yellow Crate underneath! (aud_util_1, util_4, util_5, util_9!)
    const mangleStand = makeMesh(new THREE.BoxGeometry(0.62, 0.56, 0.32), mats.hallRug, 'Utility_MangleStand');
    mangleStand.position.set(-2.76, 0.28, zN + 0.24);
    util.add(mangleStand);
    const mangleTop = makeMesh(new THREE.BoxGeometry(0.74, 0.26, 0.34), mats.porcelain, 'Utility_WhiteMangleMachine');
    mangleTop.position.set(-2.76, 0.69, zN + 0.24);
    util.add(mangleTop);
    const redBag = makeMesh(new THREE.BoxGeometry(0.30, 0.34, 0.22), mats.fireExRed, 'Utility_FloorRedBag');
    redBag.position.set(-3.26, 0.17, zN + 0.30);
    tagClutter(redBag);
    util.add(redBag);
    const yelCrate = makeMesh(new THREE.BoxGeometry(0.34, 0.22, 0.26), mats.bagYellow, 'Utility_FloorYellowCrate');
    yelCrate.position.set(-3.58, 0.11, zN + 0.32);
    tagClutter(yelCrate);
    util.add(yelCrate);

    // NW Corner: Massive Layered Outdoor Patio Cushion Stack on Wooden Bench (3 green + 3 grey + 8 charcoal + top brown pillow! util_13 & util_14!)
    const cushBench = makeMesh(new THREE.BoxGeometry(0.76, 0.24, 0.50), mats.oakWood, 'Utility_CushionBenchBase');
    cushBench.position.set(-4.64, 0.12, zN + 0.28);
    util.add(cushBench);
    for (let c = 0; c < 14; c++) {
      const cMat = c < 3 ? cushGreen : (c < 6 ? cushMidGrey : cushSlate);
      const cush = makeMesh(new THREE.BoxGeometry(0.76, 0.095, 0.48), cMat, `Patio_Cushion_${c}`);
      cush.position.set(-4.64 + (c % 2) * 0.012, 0.29 + c * 0.102, zN + 0.28);
      cush.rotation.y = ((c % 3) - 1) * 0.025;
      tagClutter(cush);
      util.add(cush);
      if (c < 6) {
        const pipe = makeMesh(new THREE.BoxGeometry(0.77, 0.012, 0.49), mats.trimWhite, `Patio_CushionPipe_${c}`);
        pipe.position.set(-4.64 + (c % 2) * 0.012, 0.33 + c * 0.102, zN + 0.28);
        tagClutter(pipe);
        util.add(pipe);
      }
    }
    const topPillow = makeMesh(new THREE.BoxGeometry(0.58, 0.14, 0.40), mats.brownLeather, 'Utility_TopBrownPillow');
    topPillow.position.set(-4.66, 1.76, zN + 0.28);
    topPillow.rotation.z = -0.08;
    tagClutter(topPillow);
    util.add(topPillow);

    // NW Corner Floor: Two Bright Blue Camping Cooler Boxes with White Lids + Folded Black Patio Chairs! (util_13 & util_14!)
    [[-5.06, zN + 0.56, 0.32, 0.28, 0.24], [-5.44, zN + 0.48, 0.38, 0.30, 0.26]].forEach(([cx, cz, cw, ch, cd], ci) => {
      const box = makeMesh(new THREE.BoxGeometry(cw, ch, cd), coolerBlue, `Utility_NWBlueCooler_${ci}`);
      box.position.set(cx, ch / 2, cz);
      tagClutter(box);
      util.add(box);
      const lid = makeMesh(new THREE.BoxGeometry(cw + 0.015, 0.032, cd + 0.015), mats.porcelain, `Utility_NWCoolerLid_${ci}`);
      lid.position.set(cx, ch + 0.016, cz);
      tagClutter(lid);
      util.add(lid);
    });
    const foldChairs = makeMesh(new THREE.BoxGeometry(0.18, 0.78, 0.44), mats.castIron, 'Utility_NWFoldedChairs');
    foldChairs.position.set(-5.70, 0.39, zN + 0.28);
    tagClutter(foldChairs);
    util.add(foldChairs);

    const oldBox = { x0: -5.84, x1: 0.85, z0: -9.65, z1: -8.06 };
    const newBox = { x0: NEW_NORTH.xUtilW, x1: NEW_NORTH.xUtilE, z0: NEW_NORTH.zUtilN, z1: NEW_NORTH.zKitN - wT / 2 };
    [util, wallsExterior.north].forEach((gr) => remapRoomGroup(gr, oldBox, newBox, { ceilHDelta: _ceilDelta }));
    furnGroup.add(util);
  }

  // ==================== 10. BRICK & GLASS SUNROOM CONSERVATORY (5.05 × 3.85 m!) ====================
  {
    const { wallsExterior, ceilingGroup } = makeNorthProxy('Sunroom');
    const HOUSE = OLD_HOUSE; const NORTH = OLD_NORTH; const H = OLD_HOUSE.ceilH; const extT = OLD_HOUSE.extT;
    const sun = new THREE.Group();
    sun.name = 'Room_Brick_SunroomConservatory';
    const xSunE = HOUSE.xMin - extT - 0.028; // -3.938 (flush inside yellow vertical siding!)

    // Dedicated Sunroom materials
    const sunCabBrown = new THREE.MeshStandardMaterial({ name: 'Sunroom_OutdoorCabBrown', color: 0x261d17, roughness: 0.56 });
    const sinkDark = new THREE.MeshStandardMaterial({ name: 'Sunroom_SinkRecess', color: 0x6f767e, roughness: 0.34, metalness: 0.72 });
    const spongeYel = new THREE.MeshStandardMaterial({ name: 'Sunroom_YellowSponge', color: 0xebd14a, roughness: 0.88 });
    const speakerBirch = new THREE.MeshStandardMaterial({ name: 'Sunroom_SpeakerBirch', color: 0xd9be9a, roughness: 0.58 });
    const speakerMesh = new THREE.MeshStandardMaterial({ name: 'Sunroom_SpeakerGrille', color: 0x9aa0a6, roughness: 0.76 });
    const grillGloss = new THREE.MeshStandardMaterial({ name: 'Sunroom_WeberGlossBlack', color: 0x16181c, roughness: 0.20, metalness: 0.42 });
    const bagBlueGrey = new THREE.MeshStandardMaterial({ name: 'Sunroom_PaleBlueBag', color: 0xaabcc2, roughness: 0.62 });
    const logSplitLight = new THREE.MeshStandardMaterial({ name: 'Sunroom_BirchSplitLight', color: 0xd9bb8e, roughness: 0.86 });
    const logHeart = new THREE.MeshStandardMaterial({ name: 'Sunroom_BirchHeartwood', color: 0xb98a56, roughness: 0.88 });
    const logBark = new THREE.MeshStandardMaterial({ name: 'Sunroom_BirchBarkDark', color: 0x523f32, roughness: 0.94 });
    const tubGrey = new THREE.MeshStandardMaterial({ name: 'Sunroom_GreyFirewoodTub', color: 0x868b90, roughness: 0.46 });
    const teakChairMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_TeakChairWood', color: 0x5b2e1e, roughness: 0.54 });
    const blackPatioMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_BlackPatioFrame', color: 0x222428, roughness: 0.52, metalness: 0.24 });
    const sheetGrey = new THREE.MeshStandardMaterial({ name: 'Sunroom_DrapedSheet', color: 0xd8dad6, roughness: 0.90 });
    const rustJointMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_RustJoint', color: 0x7c4529, roughness: 0.82 });
    const leatherStrapMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_LeatherStrap', color: 0x4f2319, roughness: 0.48 });
    const navyPramMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_NavyStroller', color: 0x1a2844, roughness: 0.72 });
    const trikeMintMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_TrikeMint', color: 0x47b59a, roughness: 0.42 });
    const benchWoodMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_ParkBenchWood', color: 0x3b2c24, roughness: 0.64 });

    // --- 10a. EAST ZONE: Dark-Brown 3-Door Outdoor Kitchen Counter + Stainless Sink + Hi-Fi Stereo + Lantern + Bag + Weber Grill (sun_02, sun_06, sun_07!) ---
    const cabZ = -7.25; // runs Z = -7.98 .. -6.52, flush in NE brick/yellow corner right under Laundry window!
    const cabLen = 1.46;
    const cabD = 0.58;
    const outCab = makeMesh(new THREE.BoxGeometry(cabD, 0.80, cabLen), sunCabBrown, 'Sunroom_OutdoorKitchenCab');
    outCab.position.set(xSunE - cabD / 2, 0.46, cabZ);
    sun.add(outCab);
    // 4 short black cabinet feet + 3 front door seam lines + 3 small dark knobs (sun_07!)
    [[-0.24, -0.68], [0.24, -0.68], [-0.24, 0.68], [0.24, 0.68]].forEach(([fx, fz], fi) => {
      const foot = makeMesh(new THREE.CylinderGeometry(0.02, 0.02, 0.06, 8), mats.castIron, `SunCab_Foot_${fi}`);
      foot.position.set(xSunE - cabD / 2 + fx, 0.03, cabZ + fz);
      sun.add(foot);
    });
    [-0.24, 0.24].forEach((sz, si) => {
      const seam = makeMesh(new THREE.BoxGeometry(0.008, 0.76, 0.008), mats.castIron, `SunCab_DoorSeam_${si}`);
      seam.position.set(xSunE - cabD - 0.002, 0.46, cabZ + sz);
      sun.add(seam);
    });
    [-0.50, -0.02, 0.46].forEach((kz, ki) => {
      const knob = makeMesh(new THREE.SphereGeometry(0.016, 10, 8), mats.castIron, `SunCab_Knob_${ki}`);
      knob.position.set(xSunE - cabD - 0.012, 0.52, cabZ + kz);
      sun.add(knob);
    });
    // Brushed stainless-steel countertop & raised East backsplash lip
    const outTop = makeMesh(new THREE.BoxGeometry(cabD + 0.03, 0.032, cabLen + 0.02), mats.stainless, 'Sunroom_SteelCounter');
    outTop.position.set(xSunE - cabD / 2 - 0.01, 0.876, cabZ);
    const outSplash = makeMesh(new THREE.BoxGeometry(0.018, 0.045, cabLen + 0.02), mats.stainless, 'Sunroom_SteelBacksplash');
    outSplash.position.set(xSunE - 0.009, 0.912, cabZ);
    sun.add(outTop, outSplash);

    // Inset stainless wash sink + chrome curved faucet + bright yellow sponge at North end (sun_02, sun_07!)
    const sinkRim = makeMesh(new THREE.BoxGeometry(0.40, 0.008, 0.44), mats.stainless, 'Sunroom_SinkRim');
    sinkRim.position.set(xSunE - 0.30, 0.894, -7.68);
    const sinkBasin = makeMesh(new THREE.BoxGeometry(0.34, 0.012, 0.38), sinkDark, 'Sunroom_SinkBasin');
    sinkBasin.position.set(xSunE - 0.30, 0.897, -7.68);
    const faucetBase = makeMesh(new THREE.CylinderGeometry(0.016, 0.022, 0.16, 10), mats.chrome, 'Sunroom_SinkFaucetBase');
    faucetBase.position.set(xSunE - 0.09, 0.97, -7.68);
    const faucetArc = makeMesh(new THREE.TorusGeometry(0.075, 0.010, 8, 14, Math.PI), mats.chrome, 'Sunroom_SinkFaucetArc');
    faucetArc.position.set(xSunE - 0.165, 1.05, -7.68);
    const sponge = makeMesh(new THREE.BoxGeometry(0.07, 0.032, 0.10), spongeYel, 'Sunroom_YellowSponge');
    sponge.position.set(xSunE - 0.52, 0.908, -7.88);
    sponge.rotation.y = 0.25;
    tagClutter(sponge);
    sun.add(sinkRim, sinkBasin, faucetBase, faucetArc, sponge);

    // Silver Compact Mini-Stereo Hi-Fi flanked by Twin Birch-Wood Bookshelf Speakers + Coiled Black Power Cable (sun_06, sun_07!)
    const hiFiGrp = new THREE.Group();
    hiFiGrp.name = 'Sunroom_MiniStereoHiFi';
    hiFiGrp.position.set(xSunE - 0.22, 0.892, -6.96);
    const amp = makeMesh(new THREE.BoxGeometry(0.22, 0.22, 0.18), mats.stainless, 'SunHiFi_AmpUnit');
    amp.position.set(0, 0.11, 0);
    const ampFace = makeMesh(new THREE.BoxGeometry(0.01, 0.07, 0.14), mats.castIron, 'SunHiFi_Display');
    ampFace.position.set(-0.112, 0.15, 0);
    hiFiGrp.add(amp, ampFace);
    [-0.175, 0.175].forEach((sz, si) => {
      const spk = makeMesh(new THREE.BoxGeometry(0.18, 0.24, 0.145), speakerBirch, `SunHiFi_Speaker_${si}`);
      spk.position.set(-0.02, 0.12, sz);
      spk.rotation.y = si === 0 ? -0.06 : 0.08;
      const gr = makeMesh(new THREE.BoxGeometry(0.008, 0.20, 0.12), speakerMesh, `SunHiFi_SpkGrille_${si}`);
      gr.position.set(-0.112, 0.12, sz);
      gr.rotation.y = si === 0 ? -0.06 : 0.08;
      hiFiGrp.add(spk, gr);
    });
    // Coiled black power cord lying on stainless counter between sink & stereo
    const hifiCord = makeMesh(new THREE.TorusGeometry(0.085, 0.008, 6, 16), mats.castIron, 'SunHiFi_CoiledCord');
    hifiCord.rotation.x = Math.PI / 2;
    hifiCord.scale.set(1.0, 1.4, 1.0);
    hifiCord.position.set(-0.12, 0.012, -0.34);
    hiFiGrp.add(hifiCord);
    tagClutter(hiFiGrp);
    sun.add(hiFiGrp);

    // Standing White Paper-Towel Roll & Draped White Cloth at South end of counter (sun_06!)
    const sunPaper = makeMesh(new THREE.CylinderGeometry(0.058, 0.058, 0.23, 14), mats.porcelain, 'Sunroom_PaperTowelRoll');
    sunPaper.position.set(xSunE - 0.34, 1.007, -6.58);
    tagClutter(sunPaper);
    const sunCloth = makeMesh(new THREE.BoxGeometry(0.32, 0.34, 0.04), mats.doorWhite, 'Sunroom_DrapedCounterCloth');
    sunCloth.position.set(xSunE - 0.24, 0.72, -6.50);
    sunCloth.rotation.x = 0.08;
    tagClutter(sunCloth);
    sun.add(sunPaper, sunCloth);

    // Black Wire Teardrop/Onion Hanging Candle Lantern suspended beside South side of Laundry window (sun_06!)
    const lanternGrp = new THREE.Group();
    lanternGrp.name = 'Sunroom_HangingWireLantern';
    lanternGrp.position.set(xSunE - 0.22, 1.64, -6.06);
    const lChain = makeMesh(new THREE.CylinderGeometry(0.005, 0.005, 0.42, 6), mats.castIron, 'SunLantern_Chain');
    lChain.position.y = 0.42;
    lanternGrp.add(lChain);
    for (let wi = 0; wi < 8; wi++) {
      const ang = (wi / 8) * Math.PI * 2;
      const rib = makeMesh(new THREE.TorusGeometry(0.145, 0.005, 6, 16, Math.PI), mats.castIron, `SunLantern_Rib_${wi}`);
      rib.rotation.y = ang;
      rib.rotation.z = -Math.PI / 2;
      rib.scale.set(1.22, 0.85, 1.0);
      rib.position.y = 0.02;
      lanternGrp.add(rib);
    }
    const lTopRing = makeMesh(new THREE.TorusGeometry(0.035, 0.006, 6, 12), mats.castIron, 'SunLantern_TopRing');
    lTopRing.rotation.x = Math.PI / 2;
    lTopRing.position.y = 0.20;
    const lDish = makeMesh(new THREE.CylinderGeometry(0.075, 0.068, 0.022, 12), mats.castIron, 'SunLantern_BaseDish');
    lDish.position.y = -0.145;
    const lCandle = makeMesh(new THREE.CylinderGeometry(0.03, 0.03, 0.08, 10), mats.porcelain, 'SunLantern_Candle');
    lCandle.position.y = -0.095;
    lanternGrp.add(lTopRing, lDish, lCandle);
    sun.add(lanternGrp);

    // Pale Blue-Grey Tied Plastic Bag on terracotta floor between counter and grill (sun_06, sun_07!)
    const floorBagGrp = new THREE.Group();
    floorBagGrp.name = 'Sunroom_FloorBlueGreyBag';
    floorBagGrp.position.set(xSunE - 0.42, 0, -6.12);
    const floorBag = makeMesh(new THREE.SphereGeometry(0.155, 12, 10), bagBlueGrey, 'Sunroom_FloorBagBody');
    floorBag.scale.set(1.06, 0.72, 1.14);
    floorBag.position.set(0, 0.105, 0);
    const floorBagKnot = makeMesh(new THREE.ConeGeometry(0.055, 0.095, 8), bagBlueGrey, 'Sunroom_FloorBagTie');
    floorBagKnot.position.set(0.01, 0.24, -0.01);
    floorBagKnot.rotation.z = 0.14;
    floorBagGrp.add(floorBag, floorBagKnot);
    tagClutter(floorBagGrp);
    sun.add(floorBagGrp);

    // Classic Glossy Black Weber Kettle Charcoal BBQ Grill in SE Corner (sun_06!)
    const grill = new THREE.Group();
    grill.name = 'Sunroom_WeberKettleGrill';
    grill.position.set(xSunE - 0.42, 0, -5.42);
    const bowl = makeMesh(new THREE.SphereGeometry(0.275, 20, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), grillGloss, 'Weber_LowerBowl');
    bowl.position.y = 0.68;
    const lid = makeMesh(new THREE.SphereGeometry(0.278, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), grillGloss, 'Weber_DomedLid');
    lid.scale.set(1.0, 0.72, 1.0);
    lid.position.y = 0.685;
    const seamRim = makeMesh(new THREE.TorusGeometry(0.278, 0.008, 8, 24), mats.chrome, 'Weber_RimSeam');
    seamRim.rotation.x = Math.PI / 2;
    seamRim.position.y = 0.682;
    const lidHdl = makeMesh(new THREE.TorusGeometry(0.068, 0.011, 8, 14, Math.PI), mats.castIron, 'Weber_LidHandle');
    lidHdl.position.y = 0.88;
    const lidVent = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.008, 12), mats.stainless, 'Weber_LidVent');
    lidVent.position.set(-0.11, 0.86, 0.06);
    lidVent.rotation.z = 0.42;
    const ashCatcher = makeMesh(new THREE.CylinderGeometry(0.18, 0.14, 0.025, 16), mats.stainless, 'Weber_AshSaucer');
    ashCatcher.position.y = 0.24;
    const wireShelf = makeMesh(new THREE.CylinderGeometry(0.20, 0.20, 0.008, 3), mats.chrome, 'Weber_TriangleRack');
    wireShelf.position.y = 0.17;
    grill.add(bowl, lid, seamRim, lidHdl, lidVent, ashCatcher, wireShelf);
    // 3 splayed chrome legs + 2 rear black wheels with white hubcaps
    [
      [0.0, 0.17, true],
      [-0.15, -0.11, false],
      [0.15, -0.11, true],
    ].forEach(([lx, lz, hasWheel], li) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 8), mats.chrome, `Weber_Leg_${li}`);
      leg.position.set(lx * 1.15, 0.31, lz * 1.15);
      leg.rotation.z = -lx * 0.65;
      leg.rotation.x = lz * 0.65;
      grill.add(leg);
      if (hasWheel) {
        const wh = makeMesh(new THREE.CylinderGeometry(0.072, 0.072, 0.026, 14), mats.castIron, `Weber_Wheel_${li}`);
        wh.rotation.z = Math.PI / 2;
        wh.position.set(lx * 1.38 + (lx >= 0 ? 0.02 : -0.02), 0.072, lz * 1.38);
        const hub = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.030, 12), mats.porcelain, `Weber_Hub_${li}`);
        hub.rotation.z = Math.PI / 2;
        hub.position.copy(wh.position);
        grill.add(wh, hub);
      }
    });
    sun.add(grill);

    // --- 10b. NORTH-CENTER ZONE: Massive Split Birch Firewood Pile + Open Grey Tub against Red Brick Wall (sun_01, sun_03, aud_sunroom_2!) ---
    const woodPile = new THREE.Group();
    woodPile.name = 'Sunroom_StackedFirewood';
    const logMats = [logSplitLight, logHeart, logBark];
    const hash = (n) => {
      const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
      return s - Math.floor(s);
    };
    let logIdx = 0;
    // Back tall tight birch stack along North brick wall (X = -6.70 .. -5.42, Z = -7.94 .. -7.36, taller West 0.90m tapering East 0.62m)
    for (let row = 0; row < 7; row++) {
      const y = 0.068 + row * 0.125;
      const xStart = -6.70 + (row > 5 ? 0.04 : 0);
      const xEnd = -5.44 - Math.max(0, row - 3) * 0.22;
      for (let x = xStart; x <= xEnd; x += 0.142) {
        const h1 = hash(logIdx * 3 + 1);
        const h2 = hash(logIdx * 3 + 2);
        const r = 0.056 + h1 * 0.020;
        const len = 0.48 + h2 * 0.10;
        const log = makeMesh(
          new THREE.CylinderGeometry(r * 0.92, r, len, 5),
          logMats[logIdx % 3],
          `Firewood_BackLog_${logIdx}`
        );
        log.rotation.x = Math.PI / 2 + (h1 - 0.5) * 0.07;
        log.rotation.z = (h2 - 0.5) * 0.12;
        log.position.set(x + (h1 - 0.5) * 0.025, y, NORTH.zKitN + 0.30 + (h2 - 0.5) * 0.04);
        woodPile.add(log);
        logIdx++;
      }
    }
    // Lower sprawling foreground stack (Z = -7.36 .. -6.86, rising to ~0.46m with loose oblique kindling slats & bark pieces! sun_01, sun_03!)
    for (let row = 0; row < 4; row++) {
      const y = 0.065 + row * 0.120;
      const xStart = -6.44 + row * 0.08;
      const xEnd = -5.42 - row * 0.05;
      for (let x = xStart; x <= xEnd; x += 0.15) {
        const h1 = hash(logIdx * 5 + 3);
        const h2 = hash(logIdx * 5 + 7);
        const r = 0.054 + h1 * 0.020;
        const log = makeMesh(
          new THREE.CylinderGeometry(r * 0.9, r, 0.46 + h2 * 0.08, 5),
          logMats[(logIdx + 1) % 3],
          `Firewood_FrontLog_${logIdx}`
        );
        log.rotation.x = Math.PI / 2 + (h2 - 0.5) * 0.08;
        log.rotation.z = (h1 - 0.5) * 0.14;
        log.position.set(x + (h2 - 0.5) * 0.025, y, NORTH.zKitN + 0.78 + (h1 - 0.5) * 0.05);
        woodPile.add(log);
        logIdx++;
      }
    }
    // Oblique loose long kindling slats & dark bark chunks across the firewood slope (sun_01!)
    [
      [-5.92, 0.55, -7.24, 0.05, 0.52, -0.34],
      [-5.82, 0.51, -7.12, 0.04, 0.42, -0.28],
      [-6.16, 0.61, -7.32, 0.10, -0.38, 0.24],
    ].forEach(([kx, ky, kz, rx, ry, rz], ki) => {
      const slat = makeMesh(new THREE.BoxGeometry(0.68, 0.032, 0.065), ki === 2 ? logBark : logSplitLight, `Firewood_LooseSlat_${ki}`);
      slat.position.set(kx, ky, kz);
      slat.rotation.set(rx, ry, rz);
      woodPile.add(slat);
    });
    // Open hollow grey rectangular plastic storage tub seated firmly on the West firewood crest (sun_01, aud_sunroom_2!)
    const greyTub = new THREE.Group();
    greyTub.name = 'Sunroom_FirewoodGreyTub';
    greyTub.position.set(-6.34, 0.86, -7.68);
    greyTub.rotation.set(0.03, 0.16, -0.04);
    const tBot = makeMesh(new THREE.BoxGeometry(0.40, 0.02, 0.28), tubGrey, 'GreyTub_Bot');
    const tW1 = makeMesh(new THREE.BoxGeometry(0.42, 0.24, 0.018), tubGrey, 'GreyTub_N');
    tW1.position.set(0, 0.12, -0.14);
    const tW2 = makeMesh(new THREE.BoxGeometry(0.42, 0.24, 0.018), tubGrey, 'GreyTub_S');
    tW2.position.set(0, 0.12, 0.14);
    const tW3 = makeMesh(new THREE.BoxGeometry(0.018, 0.24, 0.28), tubGrey, 'GreyTub_W');
    tW3.position.set(-0.20, 0.12, 0);
    const tW4 = makeMesh(new THREE.BoxGeometry(0.018, 0.24, 0.28), tubGrey, 'GreyTub_E');
    tW4.position.set(0.20, 0.12, 0);
    greyTub.add(tBot, tW1, tW2, tW3, tW4);
    woodPile.add(greyTub);
    sun.add(woodPile);

    // --- 10c. NORTH-WEST ZONE: Row of 8 Nested Teak/Black Folding Patio Chairs + NW Draped Table & Upside-Down Black Tables (sun_01, sun_04, sun_05, aud_sunroom_2!) ---
    const chairRow = new THREE.Group();
    chairRow.name = 'Sunroom_NestedPatioChairs';
    for (let ci = 0; ci < 8; ci++) {
      const isBlack = ci < 4; // 4 charcoal-black chairs behind, 4 warm mahogany-teak slatted chairs in front (aud_sunroom_2!)
      const cMat = isBlack ? blackPatioMat : teakChairMat;
      const cg = new THREE.Group();
      cg.position.set(-7.14 - (ci < 4 ? 0.03 : 0.0), 0, -7.78 + ci * 0.105);
      cg.rotation.y = 0.20;
      // Backrest frame + vertical slats (or dark fabric back for black chairs)
      const backFrameL = makeMesh(new THREE.BoxGeometry(0.032, 1.04, 0.032), cMat, `PatioChair_BL_${ci}`);
      backFrameL.position.set(-0.24, 0.54, -0.04);
      backFrameL.rotation.x = -0.18;
      const backFrameR = makeMesh(new THREE.BoxGeometry(0.032, 1.04, 0.032), cMat, `PatioChair_BR_${ci}`);
      backFrameR.position.set(0.24, 0.54, -0.04);
      backFrameR.rotation.x = -0.18;
      const topRail = makeMesh(new THREE.BoxGeometry(0.52, 0.065, 0.03), cMat, `PatioChair_Top_${ci}`);
      topRail.position.set(0, 1.02, -0.13);
      topRail.rotation.x = -0.18;
      cg.add(backFrameL, backFrameR, topRail);
      if (isBlack) {
        const panel = makeMesh(new THREE.BoxGeometry(0.45, 0.54, 0.022), cMat, `PatioChair_BlkBack_${ci}`);
        panel.position.set(0, 0.72, -0.08);
        panel.rotation.x = -0.18;
        cg.add(panel);
      } else {
        for (let sl = -2; sl <= 2; sl++) {
          const slat = makeMesh(new THREE.BoxGeometry(0.046, 0.54, 0.016), cMat, `PatioChair_Slat_${ci}_${sl}`);
          slat.position.set(sl * 0.084, 0.72, -0.08);
          slat.rotation.x = -0.18;
          cg.add(slat);
        }
        // Subtle pale oval maker badge on top teak rail (aud_sunroom_2!)
        const badge = makeMesh(new THREE.BoxGeometry(0.06, 0.022, 0.034), speakerBirch, `PatioChair_Badge_${ci}`);
        badge.position.set(0, 1.02, -0.13);
        cg.add(badge);
      }
      // Curved side armrests + front folded legs
      [-0.25, 0.25].forEach((ax, ai) => {
        const arm = makeMesh(new THREE.BoxGeometry(0.034, 0.028, 0.44), cMat, `PatioChair_Arm_${ci}_${ai}`);
        arm.position.set(ax, 0.64, 0.14);
        const fLeg = makeMesh(new THREE.BoxGeometry(0.03, 0.62, 0.03), cMat, `PatioChair_FLeg_${ci}_${ai}`);
        fLeg.position.set(ax, 0.31, 0.26);
        cg.add(arm, fLeg);
      });
      chairRow.add(cg);
    }
    tagClutter(chairRow);
    sun.add(chairRow);

    // NW Corner: White-Tablecloth-Draped Dining Table + TWO Stacked Upside-Down Black Slatted Outdoor Tables (legs straight up! sun_01, sun_04, sun_05!)
    const upTable = new THREE.Group();
    upTable.name = 'Sunroom_StoredGardenTable';
    upTable.position.set(-8.18, 0, -7.30);
    // Lower table draped in crisp white tablecloth with gently sculpted side skirts
    const clothCore = makeMesh(new THREE.BoxGeometry(0.96, 0.64, 1.16), mats.doorWhite, 'Table_WhiteSheetCover');
    clothCore.position.y = 0.42;
    const clothTop = makeMesh(new THREE.BoxGeometry(1.00, 0.04, 1.20), mats.doorWhite, 'Table_WhiteClothTop');
    clothTop.position.y = 0.74;
    // Slight draped corner pleats
    [[-0.49, 0.59], [0.49, 0.59], [-0.49, -0.59], [0.49, -0.59]].forEach(([px, pz], pi) => {
      const pleat = makeMesh(new THREE.CylinderGeometry(0.035, 0.065, 0.58, 8), mats.doorWhite, `Table_ClothPleat_${pi}`);
      pleat.position.set(px, 0.43, pz);
      upTable.add(pleat);
    });
    upTable.add(clothCore, clothTop);
    // Lower inverted black slatted patio tabletop
    const blkBotFrame = makeMesh(new THREE.BoxGeometry(0.84, 0.055, 1.10), blackPatioMat, 'UpsideDown_TableBottomFrame');
    blkBotFrame.position.set(0.02, 0.785, 0.02);
    upTable.add(blkBotFrame);
    // Upper inverted black slatted patio tabletop (slightly offset, with visible plank slats + 4 tall vertical black legs pointing straight UP! sun_05!)
    const blkTopFrame = makeMesh(new THREE.BoxGeometry(0.80, 0.055, 0.94), blackPatioMat, 'UpsideDown_TableTopFrame');
    blkTopFrame.position.set(0.02, 0.845, -0.06);
    upTable.add(blkTopFrame);
    for (let s = -3; s <= 3; s++) {
      const tSlat = makeMesh(new THREE.BoxGeometry(0.74, 0.018, 0.105), mats.castIron, `UpsideDown_Slat_${s}`);
      tSlat.position.set(0.02, 0.875, -0.06 + s * 0.122);
      upTable.add(tSlat);
    }
    [[-0.36, -0.49], [0.40, -0.49], [-0.36, 0.37], [0.40, 0.37]].forEach(([lx, lz], i) => {
      const leg = makeMesh(new THREE.BoxGeometry(0.044, 0.68, 0.044), blackPatioMat, `UD_Leg_${i}`);
      leg.position.set(lx, 1.20, lz);
      upTable.add(leg);
    });
    tagClutter(upTable);
    sun.add(upTable);

    // --- 10d. CENTER-WEST ZONE: White Tubular A-Frame Stand + Draped Sheet + Leather Straps + Navy Baby Stroller + Kids' Chair (sun_03, sun_04, aud_sunroom_2!) ---
    const aFrame = new THREE.Group();
    aFrame.name = 'Sunroom_WhiteAFrameStand';
    aFrame.position.set(-7.26, 0, -5.88);
    aFrame.rotation.y = 0.08;
    const afSpan = 1.56;
    const afH = 1.54;
    const afSplay = 0.42;
    // Galvanized top crossbar + weathered rust collar joints at both apexes (sun_03, sun_04, aud_sunroom_2!)
    const topBar = makeMesh(new THREE.CylinderGeometry(0.019, 0.019, afSpan + 0.12, 12), mats.stainless, 'AFrame_TopCrossbar');
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(0, afH, 0);
    aFrame.add(topBar);
    [-afSpan / 2, afSpan / 2].forEach((ex, ei) => {
      const collar = makeMesh(new THREE.BoxGeometry(0.075, 0.09, 0.075), rustJointMat, `AFrame_RustCollar_${ei}`);
      collar.position.set(ex, afH - 0.03, 0);
      aFrame.add(collar);
      [-1, 1].forEach((side, si) => {
        const legLen = Math.hypot(afH, afSplay);
        const leg = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, legLen, 10), mats.trimWhite, `AFrame_Leg_${ei}_${si}`);
        leg.position.set(ex, afH / 2, side * afSplay / 2);
        leg.rotation.x = -side * Math.atan2(afSplay, afH);
        aFrame.add(leg);
      });
      // Horizontal mid tie bar connecting front & back A-frame legs
      const tie = makeMesh(new THREE.CylinderGeometry(0.011, 0.011, afSplay * 1.15, 8), mats.trimWhite, `AFrame_SideTie_${ei}`);
      tie.rotation.x = Math.PI / 2;
      tie.position.set(ex, 0.68, 0);
      aFrame.add(tie);
    });
    // Folded Pale-Grey/Off-White Sheet Draped Over East End of Top Bar (hanging cleanly clear of stroller! sun_03, aud_sunroom_2!)
    const sheetGrp = new THREE.Group();
    sheetGrp.name = 'AFrame_DrapedSheet';
    sheetGrp.position.set(0.42, afH, 0);
    const sCrest = makeMesh(new THREE.CylinderGeometry(0.052, 0.052, 0.34, 12), sheetGrey, 'Sheet_Crest');
    sCrest.rotation.z = Math.PI / 2;
    sCrest.position.set(0, 0.01, 0);
    const sFoldF = makeMesh(new THREE.BoxGeometry(0.32, 0.78, 0.050), sheetGrey, 'Sheet_FrontDrop');
    sFoldF.position.set(0.01, -0.39, 0.052);
    sFoldF.rotation.x = 0.07;
    const sFoldB = makeMesh(new THREE.BoxGeometry(0.30, 0.72, 0.046), sheetGrey, 'Sheet_BackDrop');
    sFoldB.position.set(-0.01, -0.36, -0.048);
    sFoldB.rotation.x = -0.05;
    const sPleat = makeMesh(new THREE.CylinderGeometry(0.030, 0.048, 0.76, 8), sheetGrey, 'Sheet_CenterPleat');
    sPleat.position.set(0.08, -0.39, 0.068);
    sheetGrp.add(sCrest, sFoldF, sFoldB, sPleat);
    aFrame.add(sheetGrp);
    // Twin Dark Reddish-Brown Leather Straps Looped Over West-Center Top Crossbar (sun_04!)
    [-0.22, -0.08].forEach((sx, si) => {
      const sLoop = makeMesh(new THREE.TorusGeometry(0.030, 0.010, 6, 12), leatherStrapMat, `AFrame_LeatherLoop_${si}`);
      sLoop.rotation.y = Math.PI / 2;
      sLoop.position.set(sx, afH, 0);
      const sDrop1 = makeMesh(new THREE.BoxGeometry(0.034, 0.62, 0.008), leatherStrapMat, `AFrame_LeatherDropA_${si}`);
      sDrop1.position.set(sx, afH - 0.32, 0.025);
      const sDrop2 = makeMesh(new THREE.BoxGeometry(0.034, 0.56, 0.008), leatherStrapMat, `AFrame_LeatherDropB_${si}`);
      sDrop2.position.set(sx, afH - 0.29, -0.025);
      aFrame.add(sLoop, sDrop1, sDrop2);
    });
    tagClutter(aFrame);
    sun.add(aFrame);

    // Classic Navy-Blue Baby Stroller / Pram ("barnvagn") parked cleanly BETWEEN A-frame legs (zero leg/sheet intersection! sun_03, aud_sunroom_2!)
    const pram = new THREE.Group();
    pram.name = 'Sunroom_NavyBabyStroller';
    pram.position.set(-7.10, 0, -6.26);
    pram.rotation.y = 0.12;
    // 4 spoked silver-rim wheels + chrome folding scissor chassis + lower wire basket
    [[-0.28, -0.20], [0.28, -0.20], [-0.28, 0.20], [0.28, 0.20]].forEach(([wx, wz], wi) => {
      const tire = makeMesh(new THREE.TorusGeometry(0.114, 0.018, 8, 18), tubGrey, `Pram_Tire_${wi}`);
      tire.position.set(wx, 0.132, wz);
      const rim = makeMesh(new THREE.CylinderGeometry(0.096, 0.096, 0.012, 12), mats.chrome, `Pram_Rim_${wi}`);
      rim.rotation.x = Math.PI / 2;
      rim.position.set(wx, 0.132, wz);
      pram.add(tire, rim);
    });
    [-0.18, 0.18].forEach((cz, ci) => {
      const strutA = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.68, 8), mats.chrome, `Pram_ChassisA_${ci}`);
      strutA.rotation.z = 0.92;
      strutA.position.set(0, 0.33, cz);
      const strutB = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.68, 8), mats.chrome, `Pram_ChassisB_${ci}`);
      strutB.rotation.z = -0.92;
      strutB.position.set(0, 0.33, cz);
      pram.add(strutA, strutB);
    });
    const wireBasket = makeMesh(new THREE.BoxGeometry(0.44, 0.03, 0.32), mats.chrome, 'Pram_WireBasket');
    wireBasket.position.set(0, 0.23, 0);
    const bassinet = makeMesh(new THREE.BoxGeometry(0.72, 0.24, 0.38), navyPramMat, 'Pram_NavyBassinet');
    bassinet.position.set(0.02, 0.54, 0);
    const pramInterior = makeMesh(new THREE.BoxGeometry(0.50, 0.025, 0.31), mats.castIron, 'Pram_InnerCushion');
    pramInterior.position.set(-0.06, 0.662, 0);
    // Rounded transverse folded navy pram canopy arching cleanly UPWARD (+Y) across bassinet width (Z) at East end!
    const foldedHood = makeMesh(new THREE.CylinderGeometry(0.185, 0.185, 0.385, 14, 1, false, -Math.PI / 2, Math.PI), navyPramMat, 'Pram_FoldedCanopy');
    foldedHood.rotation.x = -Math.PI / 2;
    foldedHood.scale.set(0.95, 0.85, 1.0);
    foldedHood.position.set(0.20, 0.655, 0);
    // Tall curved white foam-wrapped push handle arcing up from bassinet side pivots at West end (sun_03, aud_sunroom_2!)
    [-0.195, 0.195].forEach((hz, hi) => {
      const hArm = makeMesh(new THREE.CylinderGeometry(0.011, 0.011, 0.46, 8), mats.trimWhite, `Pram_HandleArm_${hi}`);
      hArm.rotation.z = 0.62;
      hArm.position.set(-0.40, 0.72, hz);
      pram.add(hArm);
    });
    const hGrip = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.40, 10), mats.trimWhite, 'Pram_WhitePushBar');
    hGrip.rotation.x = Math.PI / 2;
    hGrip.position.set(-0.53, 0.90, 0);
    pram.add(wireBasket, bassinet, pramInterior, foldedHood, hGrip);
    tagClutter(pram);
    sun.add(pram);

    // Tipped small white slatted wooden kids' chair & mint-green kids' tricycle peek beside stroller (aud_sunroom_2!)
    const kidsChair = new THREE.Group();
    kidsChair.name = 'Sunroom_TippedKidsChair';
    kidsChair.position.set(-7.66, 0.24, -6.38);
    kidsChair.rotation.set(0.32, 0.52, 1.38);
    const kcSeat = makeMesh(new THREE.BoxGeometry(0.30, 0.025, 0.30), mats.trimWhite, 'KidsChair_Seat');
    const kcBack = makeMesh(new THREE.BoxGeometry(0.30, 0.32, 0.025), mats.trimWhite, 'KidsChair_Back');
    kcBack.position.set(0, 0.16, -0.14);
    kidsChair.add(kcSeat, kcBack);
    [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]].forEach(([lx, lz], li) => {
      const l = makeMesh(new THREE.BoxGeometry(0.024, 0.28, 0.024), mats.trimWhite, `KidsChair_Leg_${li}`);
      l.position.set(lx, -0.14, lz);
      kidsChair.add(l);
    });
    const trikeFrame = makeMesh(new THREE.TorusGeometry(0.11, 0.018, 8, 14), trikeMintMat, 'Sunroom_MintTrikeWheel');
    trikeFrame.position.set(-0.08, -0.10, 0.18);
    kidsChair.add(trikeFrame);
    tagClutter(kidsChair);
    sun.add(kidsChair);

    // --- 10e. SOUTH-WEST CORNER: Dark-Wood Slatted Cast-Iron Park Bench + White Plastic Sack + 2 Leaning Folded Black Chairs (sun_04, gar_10!) ---
    const benchGrp = new THREE.Group();
    benchGrp.name = 'Sunroom_GardenBench';
    benchGrp.position.set(-8.10, 0, -5.48);
    benchGrp.rotation.y = 0.52;
    const bLen = 1.24;
    // 5 dark-teak wooden seat slats + 4 angled backrest slats
    for (let si = 0; si < 5; si++) {
      const slat = makeMesh(new THREE.BoxGeometry(bLen, 0.024, 0.068), benchWoodMat, `ParkBench_SeatSlat_${si}`);
      slat.position.set(0, 0.42 - si * 0.004, -0.14 + si * 0.08);
      benchGrp.add(slat);
    }
    for (let bi = 0; bi < 4; bi++) {
      const bSlat = makeMesh(new THREE.BoxGeometry(bLen, 0.068, 0.024), benchWoodMat, `ParkBench_BackSlat_${bi}`);
      bSlat.position.set(0, 0.52 + bi * 0.082, -0.22 - bi * 0.024);
      bSlat.rotation.x = -0.28;
      benchGrp.add(bSlat);
    }
    // Cast-iron curved leg & armrest end frames
    [-bLen / 2 + 0.08, bLen / 2 - 0.08].forEach((ex, ei) => {
      const fLeg = makeMesh(new THREE.BoxGeometry(0.032, 0.46, 0.042), mats.castIron, `ParkBench_FLeg_${ei}`);
      fLeg.position.set(ex, 0.23, 0.18);
      fLeg.rotation.x = -0.12;
      const bLeg = makeMesh(new THREE.BoxGeometry(0.032, 0.84, 0.042), mats.castIron, `ParkBench_BLeg_${ei}`);
      bLeg.position.set(ex, 0.42, -0.22);
      bLeg.rotation.x = -0.18;
      const arm = makeMesh(new THREE.BoxGeometry(0.028, 0.024, 0.42), mats.castIron, `ParkBench_Arm_${ei}`);
      arm.position.set(ex, 0.56, -0.02);
      arm.rotation.x = 0.14;
      const armPost = makeMesh(new THREE.BoxGeometry(0.024, 0.14, 0.024), mats.castIron, `ParkBench_ArmPost_${ei}`);
      armPost.position.set(ex, 0.48, 0.16);
      benchGrp.add(fLeg, bLeg, arm, armPost);
    });
    // Plump tied off-white plastic garden sack resting on seat of park bench (sun_04, gar_10!)
    const sackMat = new THREE.MeshStandardMaterial({ name: 'Sunroom_BenchWhiteSack', color: 0xe8eae4, roughness: 0.76 });
    const benchSack = makeMesh(new THREE.SphereGeometry(0.20, 12, 10), sackMat, 'ParkBench_WhiteSack');
    benchSack.scale.set(1.22, 0.80, 0.94);
    benchSack.position.set(-0.22, 0.55, 0.02);
    const sackKnot = makeMesh(new THREE.ConeGeometry(0.06, 0.10, 8), sackMat, 'ParkBench_SackKnot');
    sackKnot.position.set(-0.20, 0.72, 0.01);
    sackKnot.rotation.z = -0.18;
    tagClutter(benchSack);
    tagClutter(sackKnot);
    benchGrp.add(benchSack, sackKnot);
    sun.add(benchGrp);

    // Two Folded Black Metal Lounger Chairs leaning cleanly on terracotta floor against SW South sliding glass wall (sun_04, gar_10_deck_wide!)
    [0, 1].forEach((fi) => {
      const fc = makeMesh(new THREE.BoxGeometry(0.54, 0.88, 0.055), blackPatioMat, `Sunroom_SWFoldedChair_${fi}`);
      fc.position.set(-8.36 + fi * 0.05, 0.415, NORTH.zSunS - 0.24 - fi * 0.065);
      fc.rotation.set(-0.34, 0.10, 0.0);
      tagClutter(fc);
      sun.add(fc);
    });

    const oldBox = { x0: -8.80, x1: -3.91, z0: -8.00, z1: -4.85 };
    const newBox = { x0: NEW_NORTH.xSunW, x1: NEW_HOUSE.xMin - NEW_HOUSE.extT, z0: NEW_NORTH.zKitN, z1: NEW_NORTH.zSunS };
    remapRoomGroup(sun, oldBox, newBox, { ceilHDelta: _ceilDelta });
    furnGroup.add(sun);
  }

  // ==================== 11. NORTH WING LIGHTING ====================
  const lights = {};
  if (includeLights) {
    const lg = new THREE.Group();
    lg.name = 'NorthWing_Lights';

    const bathL = new THREE.PointLight(0xf6f9ff, 2.2, 5.2, 1.5);
    bathL.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, 2.16, (NORTH.zBathN + NORTH.zSeam) / 2);
    lg.add(bathL);
    lights.mainBath = bathL;

    const foyerL = new THREE.PointLight(0xfff1d4, 2.2, 5.8, 1.5);
    foyerL.position.set((HOUSE.spineX + HOUSE.xMax) / 2, 2.16, (NORTH.zFoyerN + NORTH.zBathN) / 2);
    lg.add(foyerL);
    lights.foyer = foyerL;

    const livL = new THREE.PointLight(0xffeec8, 3.2, 9.2, 1.3);
    livL.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 2.08, (NORTH.zLivingN + NORTH.zSeam) / 2);
    lg.add(livL);
    lights.living = livL;

    const kitL = new THREE.PointLight(0xfff7e6, 3.0, 7.6, 1.4);
    kitL.position.set((HOUSE.spineX + HOUSE.xMax) / 2, 2.14, (NORTH.zKitN + NORTH.zFoyerN) / 2);
    lg.add(kitL);
    lights.kitchen = kitL;

    const launL = new THREE.PointLight(0xfff4e0, 2.2, 6.2, 1.4);
    launL.position.set((HOUSE.xMin + HOUSE.spineX) / 2, 2.16, (NORTH.zKitN + NORTH.zLivingN) / 2);
    lg.add(launL);
    lights.laundry = launL;

    const utilL = new THREE.PointLight(0xfff0cc, 2.2, 7.2, 1.45);
    utilL.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, 2.16, (NORTH.zUtilN + NORTH.zKitN) / 2);
    lg.add(utilL);
    lights.utility = utilL;

    const sunL = new THREE.PointLight(0xeef5ff, 2.6, 8.6, 1.3);
    sunL.position.set((NORTH.xSunW + (HOUSE.xMin - extT)) / 2, 2.12, (NORTH.zKitN + NORTH.zSunS) / 2);
    lg.add(sunL);
    lights.sunroom = sunL;

    root.add(lg);
  }

  return {
    root,
    archGroup,
    ceilingGroup,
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
