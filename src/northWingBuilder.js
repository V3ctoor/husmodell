import * as THREE from 'three';
import {
  createParquetTexture,
  createWoodGrainTexture,
  createBathroomWallTileTexture,
  createCeilingPanelTexture,
  createExteriorViewTexture,
  createRedBrickTexture,
  createTerracottaTileTexture,
  createCheckerTileTexture,
  createSlateTileTexture,
  createDarkPanelingTexture,
  createDeckPlankTexture,
  createKitchenRunnerTexture,
} from './textures.js';
import { HOUSE } from './mainFloorBuilder.js';

// Photogrammetry-Calibrated North Wing & Conservatory Coordinates (meters!)
// Seamlessly continues North from South Wing Divider Wall at Z = -0.06
export const NORTH = {
  zSeam: HOUSE.zMin - HOUSE.extT, // -0.06 (North face of South Wing divider wall)
  zBathN: -2.05,                  // Wall between Main Bathroom (1.99 m) & Front Entry Foyer (1.90 m)
  zFoyerN: -3.95,                 // Wall between Front Entry Foyer & Modern White Kitchen
  zLivingN: -5.85,                // Wall between Living Room (5.79 m!) & Blue Laundry Room (2.15 m!)
  zKitN: -8.00,                   // North wall of Kitchen (4.05 m), Blue Laundry (2.15 m) & Sunroom Red Brick Wall!
  zUtilN: -9.65,                  // North wall of Yellow Utility Storage Corridor (1.65 m wide!)
  xCorridorE: 1.55,               // East wall of North Hallway Corridor
  xUtilW: -5.84,                  // West end double closet of Yellow Utility Corridor (outer face -6.00 = Garage West!)
  xUtilE: 0.85,                   // East exterior side/back door of Yellow Utility Corridor
  xSunW: -8.80,                   // West sliding glass wall of Brick Sunroom Conservatory (4.89 m wide!)
  zSunS: -4.85,                   // South sliding glass wall of Sunroom (3.15 m deep, 15 cm N of patio door!)
  zDeckS: 0.20,                   // South edge of outdoor wooden garden deck (5.05 m long!)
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
  const checkerTex = createCheckerTileTexture();
  const kitchenTileTex = createSlateTileTexture(60, 4, 4);
  const bathFloorTex = createSlateTileTexture(118, 3, 2);
  const bathWallTex = createBathroomWallTileTexture();
  const darkPanelTex = createDarkPanelingTexture();
  const deckTex = createDeckPlankTexture();
  const runnerTex = createKitchenRunnerTexture();
  const oakWoodTex = createWoodGrainTexture(192, 134, 72, 555);
  const walnutTex = createWoodGrainTexture(74, 50, 34, 565);
  const ceilTex = createCeilingPanelTexture();
  ceilTex.repeat.set(4.5, 4.5);
  const eastViewTex = createExteriorViewTexture('east');
  const westViewTex = createExteriorViewTexture('west');

  const mats = {
    floorOak: new THREE.MeshStandardMaterial({ name: 'North_OakParquet', map: oakTex, roughness: 0.42, metalness: 0.04 }),
    floorKitchen: new THREE.MeshStandardMaterial({ name: 'Kitchen_DarkSlate', map: kitchenTileTex, roughness: 0.44, metalness: 0.05 }),
    floorBathGrey: new THREE.MeshStandardMaterial({ name: 'MainBath_ConcreteTile', map: bathFloorTex, roughness: 0.55 }),
    floorChecker: new THREE.MeshStandardMaterial({ name: 'Foyer_CheckerTile', map: checkerTex, roughness: 0.32 }),
    floorTerra: new THREE.MeshStandardMaterial({ name: 'Sunroom_TerracottaTile', map: terraTex, roughness: 0.58 }),
    floorDeck: new THREE.MeshStandardMaterial({ name: 'Outdoor_WoodenDeck', map: deckTex, roughness: 0.78 }),
    floorLaundry: new THREE.MeshStandardMaterial({ name: 'Laundry_CharcoalFloor', color: 0x484d54, roughness: 0.65 }),
    floorLaundryLight: new THREE.MeshStandardMaterial({ name: 'Laundry_BeigeVinyl', color: 0xd6cab6, roughness: 0.6 }),
    wallWhite: new THREE.MeshStandardMaterial({ name: 'North_WallOffWhite', color: 0xebe9e3, roughness: 0.86 }),
    wallBlue: new THREE.MeshStandardMaterial({ name: 'Laundry_SlateBlueWall', color: 0x4b6d8a, roughness: 0.85 }),
    wallYellow: new THREE.MeshStandardMaterial({ name: 'Utility_ButterYellowWall', color: 0xdcb964, roughness: 0.85 }),
    wallYellowSiding: new THREE.MeshStandardMaterial({ name: 'Exterior_YellowWoodSiding', color: 0xd6bc62, roughness: 0.75 }),
    wallBrick: new THREE.MeshStandardMaterial({ name: 'Sunroom_RedBrickWall', map: brickTex, roughness: 0.86 }),
    wallDarkPanel: new THREE.MeshStandardMaterial({ name: 'Living_DarkWoodPaneling', map: darkPanelTex, roughness: 0.68 }),
    wallBathTile: new THREE.MeshStandardMaterial({ name: 'MainBath_WhiteTile', map: bathWallTex, roughness: 0.2 }),
    ceilingWhite: new THREE.MeshStandardMaterial({ name: 'North_CeilingWhite', map: ceilTex, roughness: 0.82 }),
    polyRoof: new THREE.MeshStandardMaterial({ name: 'Sunroom_PolycarbonateRoof', color: 0xf4f7fa, roughness: 0.25, transparent: true, opacity: 0.56, side: THREE.DoubleSide }),
    glassClear: new THREE.MeshStandardMaterial({ name: 'Glass_Clear', color: 0xcfe2f0, roughness: 0.08, metalness: 0.1, transparent: true, opacity: 0.34, side: THREE.DoubleSide }),
    glassFrosted: new THREE.MeshStandardMaterial({ name: 'Glass_Frosted', color: 0xdce8ee, roughness: 0.35, transparent: true, opacity: 0.68, side: THREE.DoubleSide }),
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
    viewEast: new THREE.MeshStandardMaterial({ name: 'North_ViewEast', map: eastViewTex, emissive: 0xd4e2f2, emissiveIntensity: 0.42, side: THREE.DoubleSide }),
    viewWest: new THREE.MeshStandardMaterial({ name: 'North_ViewWest', map: westViewTex, emissive: 0xd8e8d8, emissiveIntensity: 0.38, side: THREE.DoubleSide }),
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
  function tagClutter(o) {
    o.userData.isClutter = true;
    clutterItems.push(o);
    return o;
  }

  // ==================== 1. FLOORS & OUTDOOR DECK ====================
  {
    const floors = new THREE.Group();
    floors.name = 'NorthWing_Floors';
    const fT = 0.14;

    // Main North Wing structural sub-slab (X: -3.75..4.35, Z: -8.00..-0.06)
    const subMain = makeMesh(
      new THREE.BoxGeometry(HOUSE.xMax - HOUSE.xMin + extT * 2, fT, Math.abs(NORTH.zKitN - NORTH.zSeam) + extT),
      mats.darkWood,
      'NorthWing_SubFloor'
    );
    subMain.position.set((HOUSE.xMin + HOUSE.xMax) / 2, -fT / 2 - 0.005, (NORTH.zKitN + NORTH.zSeam) / 2 - extT / 2);
    subMain.castShadow = false;
    floors.add(subMain);

    // Yellow Utility Corridor sub-slab (X: -5.45..0.85, Z: -9.65..-8.00)
    const subUtil = makeMesh(
      new THREE.BoxGeometry(NORTH.xUtilE - NORTH.xUtilW + extT * 2, fT, Math.abs(NORTH.zUtilN - NORTH.zKitN) + extT),
      mats.darkWood,
      'Utility_SubFloor'
    );
    subUtil.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, -fT / 2 - 0.005, (NORTH.zUtilN + NORTH.zKitN) / 2 - extT / 2);
    subUtil.castShadow = false;
    floors.add(subUtil);

    // Sunroom Conservatory sub-slab (X: -8.80..-3.75, Z: -8.00..-4.85)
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

    // Living Room & Formal Dining (4.20 x 5.79 m warm oak parquet!)
    addFloorPlane(HOUSE.xMin, HOUSE.spineX, NORTH.zLivingN, NORTH.zSeam, mats.floorOak, 'Floor_LivingRoom');
    // North Corridor & West Foyer (oak parquet)
    addFloorPlane(HOUSE.spineX, NORTH.xCorridorE, NORTH.zFoyerN, NORTH.zSeam + 0.18, mats.floorOak, 'Floor_NorthCorridor');
    addFloorPlane(NORTH.xCorridorE, 3.45, NORTH.zFoyerN, NORTH.zBathN, mats.floorOak, 'Floor_FoyerOak');
    // Front Door Vestibule (diagonal black & white checkerboard tiles!)
    addFloorPlane(3.45, HOUSE.xMax, NORTH.zFoyerN, NORTH.zBathN, mats.floorChecker, 'Floor_FoyerChecker');
    // Main Bathroom (matte grey concrete tiles)
    addFloorPlane(NORTH.xCorridorE, HOUSE.xMax, NORTH.zBathN, NORTH.zSeam, mats.floorBathGrey, 'Floor_MainBathroom');
    // Modern White Kitchen (dark matte slate tiles, 3.90 x 4.05 m!)
    addFloorPlane(HOUSE.spineX, HOUSE.xMax, NORTH.zKitN, NORTH.zFoyerN, mats.floorKitchen, 'Floor_Kitchen');
    // Blue Laundry Room (4.20 x 2.15 m: charcoal East entry half + pale warm beige West laundry half!)
    addFloorPlane(-1.35, HOUSE.spineX, NORTH.zKitN, NORTH.zLivingN, mats.floorLaundry, 'Floor_LaundryEast');
    addFloorPlane(HOUSE.xMin, -1.35, NORTH.zKitN, NORTH.zLivingN, mats.floorLaundryLight, 'Floor_LaundryWest');
    // Yellow Utility Corridor (6.30 x 1.65 m: charcoal East entry + oak West storage!)
    addFloorPlane(-1.55, NORTH.xUtilE, NORTH.zUtilN, NORTH.zKitN, mats.floorLaundry, 'Floor_UtilityEast');
    addFloorPlane(NORTH.xUtilW, -1.55, NORTH.zUtilN, NORTH.zKitN, mats.floorOak, 'Floor_UtilityWest');
    // Brick Sunroom Conservatory (4.89 x 3.15 m diagonal 45-deg terracotta tiles!)
    addFloorPlane(NORTH.xSunW, HOUSE.xMin - extT, NORTH.zKitN, NORTH.zSunS, mats.floorTerra, 'Floor_SunroomTerracotta');

    // Outdoor Wooden Garden Deck right outside Sunroom & Living Room patio door (4.89 x 5.05 m!)
    const deck = makeMesh(
      new THREE.BoxGeometry((HOUSE.xMin - extT) - NORTH.xSunW, 0.12, NORTH.zDeckS - NORTH.zSunS),
      mats.floorDeck,
      'Outdoor_Wooden_GardenDeck'
    );
    deck.position.set((NORTH.xSunW + (HOUSE.xMin - extT)) / 2, -0.07, (NORTH.zSunS + NORTH.zDeckS) / 2);
    deck.castShadow = false;
    floors.add(deck);

    archGroup.add(floors);
  }

  // ==================== 2. WALLS, WINDOWS & EXTERIOR FACADES ====================
  // 2a. East Exterior Wall (X = +4.35, Z: -8.00 .. -0.06): Bath Window + Front Door + Kitchen Window!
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
        { s0: -6.65, s1: -5.25, y0: 0.82, y1: 2.06 }, // Kitchen Window (centered at Z = -5.95)
        { s0: -3.50, s1: -2.50, y0: 0.00, y1: 2.08 }, // White Front Entry Door (centered at Z = -3.00)
        { s0: -1.52, s1: -0.66, y0: 0.88, y1: 2.04 }, // Main Bathroom Frosted Window (centered at Z = -1.09)
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthExt_East',
    }));

    // Main Bathroom Frosted Window
    const bathGlass = makeMesh(new THREE.PlaneGeometry(0.84, 1.14), mats.glassFrosted, 'MainBath_WinGlass');
    bathGlass.rotation.y = -Math.PI / 2;
    bathGlass.position.set(HOUSE.xMax + 0.02, 1.46, -1.09);
    g.add(bathGlass);
    const bathRad = makeMesh(new THREE.BoxGeometry(0.07, 0.50, 0.68), mats.whiteCab, 'MainBath_Radiator');
    bathRad.position.set(HOUSE.xMax - 0.05, 0.44, -1.09);
    g.add(bathRad);

    // White Front Entry Door with Frosted Upper Window Pane + Black Doormat (centered at Z = -3.00)
    const fDoor = makeMesh(new THREE.BoxGeometry(0.06, 2.06, 0.96), mats.doorWhite, 'Front_Entry_Door');
    fDoor.position.set(HOUSE.xMax + 0.05, 1.03, -3.00);
    g.add(fDoor);
    const fDoorGlass = makeMesh(new THREE.BoxGeometry(0.07, 0.68, 0.52), mats.glassFrosted, 'FrontDoor_Window');
    fDoorGlass.position.set(HOUSE.xMax + 0.05, 1.54, -3.00);
    g.add(fDoorGlass);
    const fDoorHdl = makeMesh(new THREE.BoxGeometry(0.08, 0.02, 0.12), mats.chrome, 'FrontDoor_Handle');
    fDoorHdl.position.set(HOUSE.xMax - 0.01, 1.00, -3.36);
    g.add(fDoorHdl);
    const doormat = makeMesh(new THREE.BoxGeometry(0.55, 0.01, 0.85), mats.castIron, 'Front_Doormat');
    doormat.position.set(HOUSE.xMax - 0.34, 0.008, -3.00);
    doormat.castShadow = false;
    g.add(doormat);

    // Kitchen East Window with Dark Wood 2-Bay Frame, Black Curtain Rod, Sheer Grey Curtains, Plants, Candlesticks & Glowing Advent Star (kit_4.jpg!)
    const kWinFrame = makeMesh(new THREE.BoxGeometry(0.16, 0.045, 1.46), mats.trimWhite, 'Kitchen_WinSill');
    kWinFrame.position.set(HOUSE.xMax + 0.01, 0.82, -5.95);
    g.add(kWinFrame);
    const kGlass = makeMesh(new THREE.PlaneGeometry(1.38, 1.22), mats.viewEast, 'Kitchen_WinGlass');
    kGlass.rotation.y = -Math.PI / 2;
    kGlass.position.set(HOUSE.xMax + 0.04, 1.44, -5.95);
    g.add(kGlass);
    // Dark wood center mullion & perimeter frame inside East Kitchen window (kit_4.jpg!)
    const kWinMulV = makeMesh(new THREE.BoxGeometry(0.08, 1.24, 0.07), mats.darkWood, 'Kitchen_WinMulV');
    kWinMulV.position.set(HOUSE.xMax + 0.01, 1.44, -5.95);
    g.add(kWinMulV);
    const kWinHead = makeMesh(new THREE.BoxGeometry(0.08, 0.06, 1.42), mats.darkWood, 'Kitchen_WinHead');
    kWinHead.position.set(HOUSE.xMax + 0.01, 2.04, -5.95);
    g.add(kWinHead);
    // Black curtain rod spanning above East Kitchen window + gathered sheer grey curtains
    const kRod = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 2.06, 10), mats.castIron, 'Kitchen_CurtainRod');
    kRod.rotation.x = Math.PI / 2;
    kRod.position.set(HOUSE.xMax - 0.12, 2.16, -5.95);
    g.add(kRod);
    [-6.80, -5.10].forEach((cz, i) => {
      const c = makeMesh(new THREE.BoxGeometry(0.045, 2.02, 0.28), mats.curtainGreySheer, `Kitchen_Curtain_${i}`);
      c.position.set(HOUSE.xMax - 0.13, 1.15, cz);
      g.add(c);
    });
    // Windowsill accents: potted green plant, 2 silver candlesticks, white decorative figurine, potted red poinsettia, glowing golden Advent star!
    const kPlantPot = makeMesh(new THREE.CylinderGeometry(0.055, 0.042, 0.09, 12), mats.fireExRed, 'Kitchen_WinPot_N');
    kPlantPot.position.set(HOUSE.xMax - 0.05, 0.89, -6.48);
    g.add(kPlantPot);
    const kPlantFol = makeMesh(new THREE.DodecahedronGeometry(0.085, 1), mats.plantGreen, 'Kitchen_WinPlant_N');
    kPlantFol.position.set(HOUSE.xMax - 0.05, 0.99, -6.48);
    g.add(kPlantFol);
    [-6.26, -6.14].forEach((cz, i) => {
      const cs = makeMesh(new THREE.CylinderGeometry(0.008, 0.02, 0.18 + i * 0.04, 8), mats.chrome, `Kitchen_WinCandle_${i}`);
      cs.position.set(HOUSE.xMax - 0.05, 0.93 + i * 0.02, cz);
      g.add(cs);
    });
    const kPoinPot = makeMesh(new THREE.CylinderGeometry(0.055, 0.042, 0.09, 12), mats.fireExRed, 'Kitchen_PoinsettiaPot');
    kPoinPot.position.set(HOUSE.xMax - 0.05, 0.89, -5.66);
    g.add(kPoinPot);
    const kPoinFlower = makeMesh(new THREE.DodecahedronGeometry(0.08, 1), mats.redCloth, 'Kitchen_Poinsettia');
    kPoinFlower.position.set(HOUSE.xMax - 0.05, 0.99, -5.66);
    g.add(kPoinFlower);
    const kStar = makeMesh(new THREE.OctahedronGeometry(0.18, 0), mats.lampGlow, 'Kitchen_AdventStar');
    kStar.scale.set(0.28, 1.0, 1.0);
    kStar.position.set(HOUSE.xMax - 0.07, 1.24, -5.42);
    g.add(kStar);

    // Yellow Utility Corridor East Exterior Side/Back Door (X = +0.85, Z: -9.65..-8.00)
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: NORTH.xUtilE + extT / 2,
      start: NORTH.zUtilN - extT,
      end: NORTH.zKitN,
      height: H,
      thickness: extT,
      openings: [{ s0: -9.25, s1: -8.40, y0: 0, y1: 2.06 }],
      material: mats.wallYellow,
      namePrefix: 'Utility_EastExtWall',
    }));
    const utilBackDoor = makeMesh(new THREE.BoxGeometry(0.06, 2.04, 0.83), mats.darkWood, 'Utility_BackDoor');
    utilBackDoor.position.set(NORTH.xUtilE + 0.04, 1.02, -8.825);
    g.add(utilBackDoor);
    const utilDoorGlass = makeMesh(new THREE.BoxGeometry(0.07, 0.82, 0.48), mats.viewEast, 'Utility_BackDoorGlass');
    utilDoorGlass.position.set(NORTH.xUtilE + 0.04, 1.46, -8.825);
    g.add(utilDoorGlass);

    wallsExterior.east = g;
    archGroup.add(g);
  }

  // 2b. West Exterior Wall of Main House (X = -3.75, Z: -8.00 .. -0.06):
  // Blue Laundry Window (-7.35..-6.40) + Living Patio Door (-4.70..-3.85) + 2 Large Living Panoramic Windows (-3.78..-1.42)!
  {
    const g = new THREE.Group();
    g.name = 'NorthWall_West_Exterior';
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin - extT / 2,
      start: NORTH.zKitN,
      end: NORTH.zSeam + 0.02,
      height: H,
      thickness: extT,
      openings: [
        { s0: -7.35, s1: -6.40, y0: 0.88, y1: 2.02 }, // Blue Laundry Window looking into Sunroom!
        { s0: -4.70, s1: -3.85, y0: 0.00, y1: 2.06 }, // Living Room Glass Patio Door onto Deck (just S of Sunroom!)
        { s0: -3.78, s1: -1.42, y0: 0.78, y1: 2.06 }, // Two Large Square Living Room Panoramic Windows (cal_west_full!)
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthExt_West',
    }));

    // Slate-blue interior paint liner on Laundry Room West wall around Laundry Window (aud_laundry_1 & aud_laundry_2!)
    g.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.xMin + 0.006,
      start: NORTH.zKitN + wT / 2,
      end: NORTH.zLivingN - wT / 2,
      height: H,
      thickness: 0.01,
      openings: [{ s0: -7.35, s1: -6.40, y0: 0.88, y1: 2.02 }],
      material: mats.wallBlue,
      namePrefix: 'Laundry_BlueLinerW',
    }));

    // Yellow Vertical Wood Cladding on Sunroom East wall (X = -3.91, Z: -8.00..-4.85) matching aud_sunroom_2!
    const yellowCladN = makeMesh(new THREE.BoxGeometry(0.02, H, 0.65), mats.wallYellowSiding, 'Sunroom_YellowSiding_N');
    yellowCladN.position.set(HOUSE.xMin - extT - 0.01, H / 2, -7.675);
    g.add(yellowCladN);
    const yellowCladS = makeMesh(new THREE.BoxGeometry(0.02, H, 1.55), mats.wallYellowSiding, 'Sunroom_YellowSiding_S');
    yellowCladS.position.set(HOUSE.xMin - extT - 0.01, H / 2, -5.625);
    g.add(yellowCladS);
    const yellowCladLow = makeMesh(new THREE.BoxGeometry(0.02, 0.88, 0.96), mats.wallYellowSiding, 'Sunroom_YellowSiding_Low');
    yellowCladLow.position.set(HOUSE.xMin - extT - 0.01, 0.44, -6.875);
    g.add(yellowCladLow);

    // Panoramic Living Room Window mullions, sill bench, floral valance & 2 glowing Swedish Advent Candelabra!
    const panGlass = makeMesh(new THREE.PlaneGeometry(2.34, 1.26), mats.glassClear, 'Living_PanoramicGlass');
    panGlass.rotation.y = Math.PI / 2;
    panGlass.position.set(HOUSE.xMin - 0.05, 1.42, -2.60);
    g.add(panGlass);

    // Central dark-wood mullion separating the 2 big square panoramic panes (cal_west_full.jpg!)
    const mulMid = makeMesh(new THREE.BoxGeometry(0.14, 1.28, 0.085), mats.darkWood, 'Living_WinMullion_Mid');
    mulMid.position.set(HOUSE.xMin - 0.04, 1.42, -2.60);
    g.add(mulMid);
    const panBench = makeMesh(new THREE.BoxGeometry(0.32, 0.045, 2.46), mats.darkWood, 'Living_WindowBench');
    panBench.position.set(HOUSE.xMin + 0.10, 0.78, -2.60);
    g.add(panBench);
    const panValance = makeMesh(new THREE.BoxGeometry(0.04, 0.34, 3.44), mats.curtainDark, 'Living_FloralValance');
    panValance.position.set(HOUSE.xMin + 0.10, 2.04, -3.05);
    g.add(panValance);

    // Two Traditional Swedish 7-Candle Triangular Advent Candelabra on the panoramic windowsill!
    [-2.02, -3.18].forEach((cz, ci) => {
      const cand = new THREE.Group();
      cand.name = `Living_AdventCandelabra_${ci}`;
      cand.position.set(HOUSE.xMin + 0.10, 0.81, cz);
      for (let k = -2; k <= 2; k++) {
        const ch = 0.28 - Math.abs(k) * 0.055;
        const stick = makeMesh(new THREE.CylinderGeometry(0.008, 0.009, ch, 8), mats.oakWood, `CStick_${k}`);
        stick.position.set(0, ch / 2, k * 0.055);
        cand.add(stick);
        const flame = makeMesh(new THREE.SphereGeometry(0.015, 8, 6), mats.lampGlow, `CFlame_${k}`);
        flame.position.set(0, ch + 0.015, k * 0.055);
        cand.add(flame);
      }
      g.add(cand);
    });

    // Living Room Glass Patio Door opening onto Wooden Deck (Z: -4.70..-3.85, snugly seated inside casing!)
    const patioDoor = makeMesh(new THREE.BoxGeometry(0.08, 2.08, 0.87), mats.darkWood, 'Living_PatioDoorFrame');
    patioDoor.position.set(HOUSE.xMin - 0.06, 1.04, -4.275);
    const patioGlass = makeMesh(new THREE.BoxGeometry(0.09, 1.62, 0.66), mats.glassClear, 'Living_PatioDoorGlass');
    patioGlass.position.set(HOUSE.xMin - 0.06, 1.20, -4.275);
    g.add(patioDoor, patioGlass);

    // Blue Laundry Window glass + white roller shade + radiator underneath (Z: -7.35..-6.40)
    const launGlass = makeMesh(new THREE.PlaneGeometry(0.93, 1.12), mats.glassClear, 'Laundry_WinGlass');
    launGlass.rotation.y = Math.PI / 2;
    launGlass.position.set(HOUSE.xMin - 0.05, 1.45, -6.875);
    g.add(launGlass);
    const launShade = makeMesh(new THREE.BoxGeometry(0.025, 0.36, 0.90), mats.trimWhite, 'Laundry_RollerShade');
    launShade.position.set(HOUSE.xMin + 0.04, 1.82, -6.875);
    g.add(launShade);
    const launRad = makeMesh(new THREE.BoxGeometry(0.07, 0.52, 0.78), mats.whiteCab, 'Laundry_WestRadiator');
    launRad.position.set(HOUSE.xMin + 0.06, 0.44, -6.875);
    g.add(launRad);

    wallsExterior.west = g;
    archGroup.add(g);
  }

  // 2c. True North Exterior Walls (Kitchen North Z=-8.00, Yellow Utility North Z=-9.65, Yellow Corridor West End X=-5.45)
  {
    const g = new THREE.Group();
    g.name = 'NorthWall_North_Exterior';

    // Kitchen North Exterior Wall (Z = -8.00, X: +0.45 .. +4.35)
    const kitN = makeMesh(new THREE.BoxGeometry(HOUSE.xMax - HOUSE.spineX + extT, H, extT), mats.wallWhite, 'Kitchen_NorthExtWall');
    kitN.position.set((HOUSE.spineX + HOUSE.xMax) / 2 + extT / 2, H / 2, NORTH.zKitN - extT / 2);
    g.add(kitN);

    // Yellow Utility Corridor North Wall (Z = -9.65, X: -5.45 .. +0.85)
    const utilN = makeMesh(new THREE.BoxGeometry(NORTH.xUtilE - NORTH.xUtilW + extT * 2, H, extT), mats.wallYellow, 'Utility_NorthWall');
    utilN.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, H / 2, NORTH.zUtilN - extT / 2);
    g.add(utilN);

    // Yellow Utility Corridor West End Wall (X = -5.45, Z: -9.65 .. -8.00) with white built-in double closet doors!
    const utilW = makeMesh(new THREE.BoxGeometry(extT, H, Math.abs(NORTH.zUtilN - NORTH.zKitN) + extT), mats.wallYellow, 'Utility_WestWall');
    utilW.position.set(NORTH.xUtilW - extT / 2, H / 2, (NORTH.zUtilN + NORTH.zKitN) / 2);
    g.add(utilW);
    const endCloset = makeMesh(new THREE.BoxGeometry(0.04, 2.04, 1.32), mats.doorWhite, 'Utility_EndDoubleCloset');
    endCloset.position.set(NORTH.xUtilW + 0.025, 1.02, (NORTH.zUtilN + NORTH.zKitN) / 2);
    g.add(endCloset);

    // Garage door on Yellow Corridor North wall + Round Mirror + Radiator + Red Fire Extinguisher!
    const garDoor = makeMesh(new THREE.BoxGeometry(0.84, 2.02, 0.04), mats.doorWhite, 'Utility_GarageDoor');
    garDoor.position.set(-0.55, 1.01, NORTH.zUtilN + 0.025);
    g.add(garDoor);
    addDarkCasing(g, { axis: 'x', fixedPos: NORTH.zUtilN + 0.02, s0: -0.97, s1: -0.13, depth: 0.06, mat: mats.darkWood, name: 'GarDoorFrame' });

    const uMirRim = makeMesh(new THREE.TorusGeometry(0.32, 0.045, 10, 26), mats.darkWood, 'Utility_RoundMirrorRim');
    uMirRim.position.set(0.34, 1.54, NORTH.zUtilN + 0.04);
    g.add(uMirRim);
    const uMirGlass = makeMesh(new THREE.CircleGeometry(0.30, 24), mats.mirror, 'Utility_RoundMirrorGlass');
    uMirGlass.position.set(0.34, 1.54, NORTH.zUtilN + 0.032);
    g.add(uMirGlass);

    const uRad = makeMesh(new THREE.BoxGeometry(0.68, 0.50, 0.07), mats.whiteCab, 'Utility_Radiator');
    uRad.position.set(0.38, 0.56, NORTH.zUtilN + 0.06);
    g.add(uRad);
    const fireEx = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.44, 14), mats.fireExRed, 'Fire_Extinguisher');
    fireEx.position.set(-0.04, 0.72, NORTH.zUtilN + 0.08);
    g.add(fireEx);

    wallsExterior.north = g;
    archGroup.add(g);
  }

  // 2d. Sunroom Conservatory Sliding Glass Walls (South Z=-4.85 & West X=-8.80) + Red Brick North Wall (Z=-8.00)
  {
    const xSunE = HOUSE.xMin - extT; // -3.91 (outer West face of main house wall!)
    // Red Brick Wall separating Sunroom from Yellow Utility Corridor (Z = -8.00, X: -8.80 .. -3.91) with 6-pane glass door!
    // Extends up to H + 0.16 to seal cleanly against the pitched polycarbonate Sunroom roof!
    const brickWall = new THREE.Group();
    brickWall.name = 'Sunroom_RedBrick_Wall';
    brickWall.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zKitN - extT / 2,
      start: NORTH.xSunW - extT,
      end: xSunE + extT,
      height: H + 0.16,
      thickness: extT,
      openings: [{ s0: -4.82, s1: -4.02, y0: 0, y1: 2.04 }], // 6-pane glass door from Yellow Corridor!
      material: mats.wallBrick,
      namePrefix: 'Sunroom_Brick',
    }));

    // Dark-brown 6-pane glass door slightly ajar into Sunroom (aud_sunroom_1!)
    const sDoorPivot = new THREE.Group();
    sDoorPivot.position.set(-4.80, 0, NORTH.zKitN);
    sDoorPivot.rotation.y = 0.72;
    const sDoor = makeMesh(new THREE.BoxGeometry(0.78, 2.02, 0.05), mats.darkWood, 'Sunroom_6PaneDoor');
    sDoor.position.set(0.39, 1.01, 0);
    sDoorPivot.add(sDoor);
    const sDoorG = makeMesh(new THREE.BoxGeometry(0.58, 1.18, 0.06), mats.glassClear, 'Sunroom_6PaneGlass');
    sDoorG.position.set(0.39, 1.32, 0);
    sDoorPivot.add(sDoorG);
    const sGridV = makeMesh(new THREE.BoxGeometry(0.028, 1.18, 0.066), mats.darkWood, 'Sunroom_DoorMuntinV');
    sGridV.position.set(0.39, 1.32, 0);
    sDoorPivot.add(sGridV);
    [1.12, 1.52].forEach((gy, gi) => {
      const sGridH = makeMesh(new THREE.BoxGeometry(0.58, 0.028, 0.066), mats.darkWood, `Sunroom_DoorMuntinH_${gi}`);
      sGridH.position.set(0.39, gy, 0);
      sDoorPivot.add(sGridH);
    });
    brickWall.add(sDoorPivot);

    // Two white round outdoor bulkhead lamps on the Red Brick wall
    [-5.12, -7.75].forEach((bx, i) => {
      const bLamp = makeMesh(new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16), mats.lampGlow, `Sunroom_BulkheadLamp_${i}`);
      bLamp.rotation.x = Math.PI / 2;
      bLamp.position.set(bx, 2.02, NORTH.zKitN + 0.03);
      brickWall.add(bLamp);
    });
    archGroup.add(brickWall);

    // Sunroom White-Framed Sliding Glass Walls (South Z=-4.85 & West X=-8.80)
    const sunGlass = new THREE.Group();
    sunGlass.name = 'Sunroom_SlidingGlass_Walls';
    const sunW = xSunE - NORTH.xSunW; // 4.89m
    const sunD = NORTH.zSunS - NORTH.zKitN; // 3.15m

    // South sliding glass wall (5 sliding glass bays along X: -8.80 .. -3.91, matching cal_west_deck!)
    const sGlassPane = makeMesh(new THREE.PlaneGeometry(sunW, H - 0.14), mats.glassClear, 'Sunroom_SouthGlass');
    sGlassPane.position.set((NORTH.xSunW + xSunE) / 2, H / 2, NORTH.zSunS);
    sGlassPane.castShadow = false;
    sunGlass.add(sGlassPane);
    for (let k = 0; k <= 5; k++) {
      const sx = NORTH.xSunW + (k / 5) * sunW;
      const post = makeMesh(new THREE.BoxGeometry(0.065, H, 0.08), mats.trimWhite, `SunSouth_Post_${k}`);
      post.position.set(sx, H / 2, NORTH.zSunS);
      sunGlass.add(post);
    }
    const sTrackTop = makeMesh(new THREE.BoxGeometry(sunW, 0.09, 0.09), mats.trimWhite, 'SunSouth_TopBeam');
    sTrackTop.position.set((NORTH.xSunW + xSunE) / 2, H - 0.045, NORTH.zSunS);
    sunGlass.add(sTrackTop);
    const sTrackBot = makeMesh(new THREE.BoxGeometry(sunW, 0.05, 0.09), mats.trimWhite, 'SunSouth_BotTrack');
    sTrackBot.position.set((NORTH.xSunW + xSunE) / 2, 0.025, NORTH.zSunS);
    sunGlass.add(sTrackBot);

    // West sliding glass wall (3 bays along Z: -8.00 .. -4.85)
    const wGlassPane = makeMesh(new THREE.PlaneGeometry(sunD, H - 0.14), mats.glassClear, 'Sunroom_WestGlass');
    wGlassPane.rotation.y = Math.PI / 2;
    wGlassPane.position.set(NORTH.xSunW, H / 2, (NORTH.zKitN + NORTH.zSunS) / 2);
    wGlassPane.castShadow = false;
    sunGlass.add(wGlassPane);
    for (let k = 0; k <= 3; k++) {
      const sz = NORTH.zKitN + (k / 3) * sunD;
      const post = makeMesh(new THREE.BoxGeometry(0.08, H, 0.065), mats.trimWhite, `SunWest_Post_${k}`);
      post.position.set(NORTH.xSunW, H / 2, sz);
      sunGlass.add(post);
    }
    const wTrackTop = makeMesh(new THREE.BoxGeometry(0.09, 0.09, sunD), mats.trimWhite, 'SunWest_TopBeam');
    wTrackTop.position.set(NORTH.xSunW, H - 0.045, (NORTH.zKitN + NORTH.zSunS) / 2);
    sunGlass.add(wTrackTop);

    wallsExterior.sunroomGlass = sunGlass;
    archGroup.add(sunGlass);
  }

  // 2e. Interior Partition Walls of North Wing
  {
    const parts = new THREE.Group();
    parts.name = 'NorthWing_Partitions';

    // Central Spine continuation (STRAIGHT at X = +0.45, Z: -8.00 .. -0.06 — nothing extends into Living Room!):
    // Opening 1: Kitchen -> Blue Laundry doorway (Z: -7.25 .. -6.40)
    // Opening 2: Living Room wide double doorway (Z: -3.65 .. -2.15)
    parts.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.spineX,
      start: NORTH.zKitN,
      end: NORTH.zSeam,
      height: H,
      thickness: wT,
      openings: [
        { s0: -7.25, s1: -6.40, y0: 0, y1: 2.04 }, // Kitchen -> Laundry door
        { s0: -3.65, s1: -2.15, y0: 0, y1: 2.08 }, // Wide Living Room double doorway
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthPart_CentralSpine',
    }));
    addDarkCasing(parts, { axis: 'z', fixedPos: HOUSE.spineX, s0: -3.65, s1: -2.15, height: 2.08, mat: mats.darkWood, name: 'LivingDoubleDoorFrame' });

    // Slate-blue paint liner on East wall of Laundry Room around Kitchen doorway!
    parts.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: HOUSE.spineX - wT / 2 - 0.006,
      start: NORTH.zKitN + wT / 2,
      end: NORTH.zLivingN - wT / 2,
      height: H,
      thickness: 0.01,
      openings: [{ s0: -7.25, s1: -6.40, y0: 0, y1: 2.04 }],
      material: mats.wallBlue,
      namePrefix: 'Laundry_BlueLinerE',
    }));

    // Open white Kitchen->Laundry door hinged at South jamb (Z = -6.40), swung ~155 deg back beside the Magnet Fridge (kit_2 & aud_laundry_1!)
    const klDoorPivot = new THREE.Group();
    klDoorPivot.name = 'Door_KitchenLaundry_Pivot';
    klDoorPivot.position.set(HOUSE.spineX + wT / 2, 0, -6.40);
    klDoorPivot.rotation.y = -0.22; // rests cleanly parallel to the North side of the Magnet Fridge (kit_2 & aud_kitchen_1!)
    const klDoor = makeMesh(new THREE.BoxGeometry(0.80, 2.02, 0.04), mats.doorWhite, 'Door_KitchenLaundry');
    klDoor.position.set(0.40, 1.01, 0);
    klDoorPivot.add(klDoor);
    parts.add(klDoorPivot);

    // Main Bathroom West Wall (X = +1.55, Z: -2.05 .. -0.06) with Bathroom Doorway (Z: -1.18 .. -0.36)
    parts.add(buildWallWithOpenings({
      axis: 'z',
      fixedPos: NORTH.xCorridorE,
      start: NORTH.zBathN,
      end: NORTH.zSeam,
      height: H,
      thickness: wT,
      openings: [{ s0: -1.18, s1: -0.36, y0: 0, y1: 2.04 }],
      material: mats.wallWhite,
      namePrefix: 'NorthPart_MainBathWest',
    }));
    addDarkCasing(parts, { axis: 'z', fixedPos: NORTH.xCorridorE, s0: -1.18, s1: -0.36, mat: mats.darkWood, name: 'MainBathDoorFrame' });
    const bathDoor = makeMesh(new THREE.BoxGeometry(0.78, 2.02, 0.04), mats.doorWhite, 'Door_MainBath');
    bathDoor.position.set(NORTH.xCorridorE + 0.42, 1.01, -0.39);
    parts.add(bathDoor);

    // Wall between Main Bathroom & Front Entry Foyer (Z = -2.05, X: +1.55 .. +4.35)
    const bathNWall = makeMesh(new THREE.BoxGeometry(HOUSE.xMax - NORTH.xCorridorE, H, wT), mats.wallWhite, 'NorthPart_BathFoyer');
    bathNWall.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, H / 2, NORTH.zBathN);
    parts.add(bathNWall);

    // Wall between Front Entry Foyer / Corridor & Kitchen (Z = -3.95, X: +0.45 .. +4.35):
    // X = +0.51..+1.11 holds the Built-In Hallway Wardrobe (opening South into Hallway!),
    // immediately followed by the unobstructed Kitchen Entrance Doorway at X = +1.16..+2.06!
    parts.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zFoyerN,
      start: HOUSE.spineX,
      end: HOUSE.xMax,
      height: H,
      thickness: wT,
      openings: [
        { s0: 0.51, s1: 1.09, y0: 0, y1: 2.12 }, // Built-in Hallway Wardrobe alcove opening South into Hallway!
        { s0: 1.16, s1: 2.06, y0: 0, y1: 2.06 }, // Unobstructed Kitchen Entrance Doorway!
      ],
      material: mats.wallWhite,
      namePrefix: 'NorthPart_FoyerKitchen',
    }));
    addDarkCasing(parts, { axis: 'x', fixedPos: NORTH.zFoyerN, s0: 1.16, s1: 2.06, height: 2.06, mat: mats.darkWood, name: 'KitchenDoorFrame' });

    // Wall between Living Room & Blue Laundry Room (Z = -5.85, X: -3.75 .. +0.45)
    const livLaunWall = makeMesh(new THREE.BoxGeometry(HOUSE.spineX - HOUSE.xMin, H, wT), mats.wallWhite, 'NorthPart_LivingLaundry');
    livLaunWall.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zLivingN);
    parts.add(livLaunWall);

    // Wall between Blue Laundry Room & Yellow Utility Corridor (Z = -8.00, X: -3.75 .. +0.45) with Connecting Doorway (X: -0.45 .. +0.35)!
    parts.add(buildWallWithOpenings({
      axis: 'x',
      fixedPos: NORTH.zKitN,
      start: HOUSE.xMin,
      end: HOUSE.spineX,
      height: H,
      thickness: wT,
      openings: [{ s0: -0.45, s1: 0.35, y0: 0, y1: 2.04 }],
      material: mats.wallBlue,
      namePrefix: 'NorthPart_LaundryUtility',
    }));
    addDarkCasing(parts, { axis: 'x', fixedPos: NORTH.zKitN, s0: -0.45, s1: 0.35, mat: mats.darkWood, name: 'LaundryUtilDoorFrame' });

    // Room-Specific Wall Surface Liners
    // Main Bathroom white glossy wall tiles on North & South inner faces
    const mbTileN = makeMesh(new THREE.PlaneGeometry(HOUSE.xMax - NORTH.xCorridorE - 0.1, H), mats.wallBathTile, 'MainBath_TileN');
    mbTileN.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, H / 2, NORTH.zBathN + wT / 2 + 0.006);
    parts.add(mbTileN);
    const mbTileS = makeMesh(new THREE.PlaneGeometry(HOUSE.xMax - NORTH.xCorridorE - 0.1, H), mats.wallBathTile, 'MainBath_TileS');
    mbTileS.rotation.y = Math.PI;
    mbTileS.position.set((NORTH.xCorridorE + HOUSE.xMax) / 2, H / 2, NORTH.zSeam - 0.006);
    parts.add(mbTileS);

    // Living Room Dark Brown Vertical Wood Paneling Accent Walls (South TV wall & North China Cabinet wall!)
    const livPanelS = makeMesh(new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin - 0.1, H), mats.wallDarkPanel, 'Living_DarkPanel_South');
    livPanelS.rotation.y = Math.PI;
    livPanelS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zSeam - 0.008);
    parts.add(livPanelS);
    const livPanelN = makeMesh(new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin - 0.1, H), mats.wallDarkPanel, 'Living_DarkPanel_North');
    livPanelN.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zLivingN + wT / 2 + 0.008);
    parts.add(livPanelN);

    // Blue Laundry Room South wall paint liner (full 4.20 m width!)
    const blueLinerS = makeMesh(new THREE.PlaneGeometry(HOUSE.spineX - HOUSE.xMin - 0.1, H), mats.wallBlue, 'Laundry_BlueLinerS');
    blueLinerS.rotation.y = Math.PI;
    blueLinerS.position.set((HOUSE.xMin + HOUSE.spineX) / 2, H / 2, NORTH.zLivingN - wT / 2 - 0.006);
    parts.add(blueLinerS);

    // Yellow Utility Corridor South wall paint liner (North face of Laundry wall, X: -3.75 .. -0.48!)
    const yelLinerS = makeMesh(new THREE.PlaneGeometry(3.25, H), mats.wallYellow, 'Utility_YellowLinerS');
    yelLinerS.rotation.y = Math.PI;
    yelLinerS.position.set(-2.12, H / 2, NORTH.zKitN - wT / 2 - 0.006);
    parts.add(yelLinerS);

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

    // Utility corridor ceiling sits cleanly underneath the sloped corrugated Garage/Utility roof!
    const utilCeil = makeMesh(
      new THREE.BoxGeometry(NORTH.xUtilE - NORTH.xUtilW + extT, 0.08, Math.abs(NORTH.zUtilN - NORTH.zKitN)),
      mats.ceilingWhite,
      'Utility_CeilingSlab'
    );
    utilCeil.position.set((NORTH.xUtilW + NORTH.xUtilE) / 2, HOUSE.ceilH + 0.04, (NORTH.zUtilN + NORTH.zKitN) / 2);
    utilCeil.castShadow = false;
    ceilingGroup.add(utilCeil);

    // Sunroom Conservatory Translucent White Polycarbonate Roof + Structural White Rafters + Infrared Heater!
    const sunRoof = new THREE.Group();
    sunRoof.name = 'Sunroom_Polycarbonate_Roof';
    const xSunE = HOUSE.xMin - extT;
    const sunW = xSunE - NORTH.xSunW;
    const sunD = NORTH.zSunS - NORTH.zKitN;
    const polySheet = makeMesh(new THREE.BoxGeometry(sunW + 0.16, 0.025, sunD + 0.16), mats.polyRoof, 'Polycarbonate_Sheet');
    polySheet.position.set((NORTH.xSunW + xSunE) / 2, H + 0.06, (NORTH.zKitN + NORTH.zSunS) / 2);
    polySheet.rotation.x = 0.045; // gentle southward rainwater slope
    polySheet.castShadow = false;
    sunRoof.add(polySheet);

    for (let r = 0; r <= 6; r++) {
      const rx = NORTH.xSunW + (r / 6) * sunW;
      const rafter = makeMesh(new THREE.BoxGeometry(0.06, 0.11, sunD), mats.trimWhite, `SunRoof_Rafter_${r}`);
      rafter.position.set(rx, H - 0.02, (NORTH.zKitN + NORTH.zSunS) / 2);
      sunRoof.add(rafter);
    }
    const heater = makeMesh(new THREE.BoxGeometry(0.78, 0.06, 0.11), mats.stainless, 'Sunroom_InfraredHeater');
    heater.position.set(-6.05, H - 0.12, -6.45);
    sunRoof.add(heater);
    ceilingGroup.add(sunRoof);
  }

  // ==================== 4. MAIN BATHROOM FURNISHINGS ====================
  {
    const mb = new THREE.Group();
    mb.name = 'Room_MainBathroom';

    const tank = makeMesh(new THREE.BoxGeometry(0.36, 0.42, 0.18), mats.porcelain, 'MB_ToiletTank');
    tank.position.set(1.96, 0.56, NORTH.zBathN + 0.16);
    mb.add(tank);
    const bowl = makeMesh(new THREE.CylinderGeometry(0.18, 0.13, 0.40, 18), mats.porcelain, 'MB_ToiletBowl');
    bowl.position.set(1.96, 0.20, NORTH.zBathN + 0.36);
    mb.add(bowl);

    const van = makeMesh(new THREE.BoxGeometry(0.78, 0.62, 0.46), mats.greyGlossCab, 'MB_GreyVanity');
    van.position.set(2.68, 0.52, NORTH.zBathN + 0.30);
    mb.add(van);
    const basin = makeMesh(new THREE.BoxGeometry(0.80, 0.06, 0.48), mats.porcelain, 'MB_BasinTop');
    basin.position.set(2.68, 0.85, NORTH.zBathN + 0.30);
    mb.add(basin);
    const faucet = makeMesh(new THREE.CylinderGeometry(0.014, 0.016, 0.14, 10), mats.chrome, 'MB_Faucet');
    faucet.position.set(2.68, 0.94, NORTH.zBathN + 0.16);
    mb.add(faucet);
    const mirCab = makeMesh(new THREE.BoxGeometry(0.78, 0.72, 0.16), mats.mirror, 'MB_MirrorCabinet');
    mirCab.position.set(2.68, 1.54, NORTH.zBathN + 0.15);
    mb.add(mirCab);

    // Curved Glass Corner Shower Cabin (NE corner, curving inward -X and +Z into Main Bathroom!)
    const shTray = makeMesh(new THREE.BoxGeometry(0.90, 0.08, 0.90), mats.porcelain, 'MB_ShowerTray');
    shTray.position.set(3.84, 0.04, NORTH.zBathN + 0.52);
    mb.add(shTray);
    const shGlass = makeMesh(
      new THREE.CylinderGeometry(0.88, 0.88, 1.94, 18, 1, true, Math.PI * 1.5, Math.PI / 2),
      mats.glassClear,
      'MB_ShowerGlassCurve'
    );
    shGlass.position.set(4.28, 1.05, NORTH.zBathN + 0.08);
    mb.add(shGlass);
    const shRimGeo = new THREE.TorusGeometry(0.88, 0.018, 8, 18, Math.PI / 2);
    shRimGeo.rotateX(Math.PI / 2);
    shRimGeo.rotateY(-Math.PI / 2);
    const shTopRim = makeMesh(shRimGeo, mats.chrome, 'MB_ShowerChromeRim');
    shTopRim.position.set(4.28, 2.02, NORTH.zBathN + 0.08);
    mb.add(shTopRim);
    const shRail = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.85, 10), mats.chrome, 'MB_ShowerRail');
    shRail.position.set(3.96, 1.56, NORTH.zBathN + 0.14);
    mb.add(shRail);

    // 3 Tall Glossy Dark-Grey Wall Cabinets along South wall
    [2.10, 2.62, 3.14].forEach((cx, i) => {
      const cab = makeMesh(new THREE.BoxGeometry(0.46, 1.18, 0.28), mats.greyGlossCab, `MB_GreyWallCab_${i}`);
      cab.position.set(cx, 1.48, NORTH.zSeam - 0.16);
      mb.add(cab);
    });

    const matBath = makeMesh(new THREE.BoxGeometry(0.68, 0.01, 0.52), mats.doorWhite, 'MB_WhiteMat');
    matBath.position.set(3.26, 0.008, -1.00);
    matBath.castShadow = false;
    mb.add(matBath);
    const stool = makeMesh(new THREE.BoxGeometry(0.32, 0.22, 0.24), mats.doorWhite, 'MB_StepStool');
    stool.position.set(3.12, 0.11, -0.45);
    tagClutter(stool);
    mb.add(stool);

    furnGroup.add(mb);
  }

  // ==================== 5. FRONT ENTRY FOYER & NORTH CORRIDOR ====================
  {
    const foyer = new THREE.Group();
    foyer.name = 'Room_FrontEntry_Foyer';

    const fRug = makeMesh(new THREE.BoxGeometry(1.78, 0.008, 0.82), mats.hallRug, 'Foyer_RunnerRug');
    fRug.position.set(1.96, 0.005, -3.00);
    fRug.castShadow = false;
    foyer.add(fRug);

    // Dark-Green Painted Swedish Wooden Bench with Brown Leather Seat Cushion (South wall)
    const bench = new THREE.Group();
    bench.name = 'Foyer_GreenSwedishBench';
    const bBase = makeMesh(new THREE.BoxGeometry(1.56, 0.44, 0.44), mats.greenBench, 'Bench_Box');
    bBase.position.set(2.44, 0.22, NORTH.zBathN - 0.29);
    bench.add(bBase);
    const bSeat = makeMesh(new THREE.BoxGeometry(1.52, 0.055, 0.42), mats.brownLeather, 'Bench_LeatherSeat');
    bSeat.position.set(2.44, 0.46, NORTH.zBathN - 0.29);
    bench.add(bSeat);
    const bBack = makeMesh(new THREE.BoxGeometry(1.56, 0.34, 0.05), mats.greenBench, 'Bench_SpindleBack');
    bBack.position.set(2.44, 0.62, NORTH.zBathN - 0.09);
    bench.add(bBack);
    foyer.add(bench);

    // Large Gold-Framed Abstract Painting above the green bench
    const artF = makeMesh(new THREE.BoxGeometry(0.84, 0.96, 0.025), mats.brass, 'Foyer_GoldArtFrame');
    artF.position.set(2.48, 1.48, NORTH.zBathN - 0.08);
    foyer.add(artF);
    const artC = makeMesh(
      new THREE.BoxGeometry(0.74, 0.86, 0.01),
      new THREE.MeshStandardMaterial({ color: 0x4e7aa0, roughness: 0.7 }),
      'Foyer_AbstractArt'
    );
    artC.position.set(2.48, 1.48, NORTH.zBathN - 0.094);
    foyer.add(artC);

    // Built-In Hallway Wardrobe at the North end of the Hallway next to the Kitchen Entrance (X: +0.51..+1.11, Z: -4.45..-3.95)!
    // Opens South into the Hallway; its East face (X = +1.11) forms the Kitchen Clock/Calendar wall flush with the Oven & Fridge!
    const hallWardrobe = new THREE.Group();
    hallWardrobe.name = 'Hallway_BuiltIn_Wardrobe';
    const hwBody = makeMesh(new THREE.BoxGeometry(0.60, H, 0.54), mats.whiteCab, 'HallWardrobe_Enclosure');
    hwBody.position.set(0.81, H / 2, -4.22);
    hallWardrobe.add(hwBody);
    const hwDoor = makeMesh(new THREE.BoxGeometry(0.56, 2.06, 0.03), mats.doorWhite, 'HallWardrobe_Door');
    hwDoor.position.set(0.81, 1.03, NORTH.zFoyerN + 0.05);
    hallWardrobe.add(hwDoor);
    const hwHandle = makeMesh(new THREE.CylinderGeometry(0.01, 0.01, 0.14, 8), mats.chrome, 'HallWardrobe_Handle');
    hwHandle.position.set(1.03, 1.06, NORTH.zFoyerN + 0.08);
    hallWardrobe.add(hwHandle);
    foyer.add(hallWardrobe);

    // Tall Vintage Arched Walnut Mirror & Console Shelf on North wall (right East of Kitchen Entrance!)
    const fMirF = makeMesh(new THREE.BoxGeometry(0.62, 1.66, 0.045), mats.darkWood, 'Foyer_ArchedMirrorFrame');
    fMirF.position.set(2.58, 1.18, NORTH.zFoyerN + 0.09);
    foyer.add(fMirF);
    const fMirG = makeMesh(new THREE.BoxGeometry(0.48, 1.44, 0.01), mats.mirror, 'Foyer_ArchedMirrorGlass');
    fMirG.position.set(2.58, 1.18, NORTH.zFoyerN + 0.115);
    foyer.add(fMirG);
    const fMirShelf = makeMesh(new THREE.BoxGeometry(0.64, 0.035, 0.24), mats.darkWood, 'Foyer_MirrorShelf');
    fMirShelf.position.set(2.58, 0.56, NORTH.zFoyerN + 0.18);
    foyer.add(fMirShelf);

    // Dark-wood Coat Rack + Radiator (NE corner)
    const coatRack = makeMesh(new THREE.BoxGeometry(0.84, 0.22, 0.28), mats.darkWood, 'Foyer_CoatRack');
    coatRack.position.set(3.68, 1.72, NORTH.zFoyerN + 0.20);
    foyer.add(coatRack);
    const foyerRad = makeMesh(new THREE.BoxGeometry(0.76, 0.44, 0.07), mats.whiteCab, 'Foyer_Radiator');
    foyerRad.position.set(3.68, 0.36, NORTH.zFoyerN + 0.10);
    foyer.add(foyerRad);

    // White Draped Garment Cover Stand in SE corner near Front Door
    const garment = makeMesh(new THREE.BoxGeometry(0.48, 1.62, 0.44), mats.doorWhite, 'Foyer_DrapedGarmentStand');
    garment.position.set(3.68, 0.81, NORTH.zBathN - 0.32);
    tagClutter(garment);
    foyer.add(garment);

    furnGroup.add(foyer);
  }

  // ==================== 6. LIVING ROOM & FORMAL CHRISTMAS DINING (4.20 × 5.79 m! Verified vs aud_living_*.jpg) ====================
  {
    const liv = new THREE.Group();
    liv.name = 'Room_Living_And_ChristmasDining';

    // --- South Half: Spacious Lounge, Wood-Burning Stove, Armchairs & TV ---
    // Black Cast-Iron Wood-Burning Stove on Terracotta Hearth with Full-Height Flue Pipe!
    const stove = new THREE.Group();
    stove.name = 'Living_WoodBurningStove';
    const hearth = makeMesh(new THREE.BoxGeometry(0.74, 0.018, 0.80), mats.floorTerra, 'Stove_HearthTiles');
    hearth.position.set(0.02, 0.009, -1.65);
    hearth.castShadow = false;
    stove.add(hearth);
    const stoveBody = makeMesh(new THREE.CylinderGeometry(0.24, 0.25, 0.96, 18), mats.castIron, 'Stove_Body');
    stoveBody.position.set(0.08, 0.50, -1.65);
    stove.add(stoveBody);
    const stoveFlue = makeMesh(new THREE.CylinderGeometry(0.075, 0.075, 1.46, 16), mats.castIron, 'Stove_FluePipe');
    stoveFlue.position.set(0.08, 1.69, -1.65);
    stove.add(stoveFlue);
    liv.add(stove);

    // Large Flat-Screen TV on Dark Walnut Console against South dark-paneled wall (centered at X = -1.78!)
    const tvBench = makeMesh(new THREE.BoxGeometry(1.62, 0.44, 0.44), mats.darkWood, 'Living_TVConsole');
    tvBench.position.set(-1.78, 0.22, NORTH.zSeam - 0.24);
    liv.add(tvBench);
    const tv = makeMesh(new THREE.BoxGeometry(1.50, 0.84, 0.045), mats.tvScreen, 'Living_BigTV');
    tv.position.set(-1.78, 0.90, NORTH.zSeam - 0.22);
    liv.add(tv);

    // Generous Grey Lounge Rug + Round Glass-Top Coffee Table
    const lRug = makeMesh(new THREE.BoxGeometry(2.24, 0.008, 1.66), mats.greyRug, 'Living_LoungeRug');
    lRug.position.set(-1.78, 0.005, -1.42);
    lRug.castShadow = false;
    liv.add(lRug);
    const gTop = makeMesh(new THREE.CylinderGeometry(0.48, 0.48, 0.018, 28), mats.glassClear, 'CoffeeTable_GlassTop');
    gTop.position.set(-1.78, 0.46, -1.38);
    liv.add(gTop);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const l = makeMesh(new THREE.CylinderGeometry(0.012, 0.01, 0.45, 8), mats.chrome, `CT_Leg_${i}`);
      l.position.set(-1.78 + Math.cos(a) * 0.35, 0.225, -1.38 + Math.sin(a) * 0.35);
      liv.add(l);
    }

    // Dark-Brown Leather 3-Seater Sofa facing South toward TV (leaves wide open oak aisle behind it!)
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
    const throwBlue = makeMesh(new THREE.BoxGeometry(0.56, 0.06, 0.46), new THREE.MeshStandardMaterial({ color: 0x9ab2c4, roughness: 0.9 }), 'Sofa_BlueThrow');
    throwBlue.position.set(-0.24, 0.45, 0.06);
    tagClutter(throwBlue);
    sofa.add(throwBlue);
    liv.add(sofa);

    // Two Dark-Brown Leather Armchairs generously spaced flanking the TV wall (aud_living_tv.jpg!)
    [
      { x: -0.26, z: -0.80, rotY: -2.28, name: 'Living_Armchair_SE' },
      { x: -3.16, z: -0.84, rotY: 2.38, name: 'Living_Armchair_SW' },
    ].forEach(({ x, z, rotY, name }) => {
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
      [-0.37, 0.37].forEach((ax, ai) => {
        const arm = makeMesh(new THREE.BoxGeometry(0.14, 0.42, 0.76), mats.brownLeather, `Arm_${ai}`);
        arm.position.set(ax, 0.35, 0);
        ac.add(arm);
      });
      liv.add(ac);
    });

    // --- North Half: EAST-WEST Crimson-Red Formal Dining Table, Crystal Chandelier, Oak China Hutch & Christmas Tree! ---
    // Full unobstructed 4.20 m Living Room width (X in [-3.75, +0.45])!
    const dRug = makeMesh(new THREE.BoxGeometry(2.68, 0.008, 1.82), mats.greyRug, 'FormalDining_CharcoalRug');
    dRug.position.set(-1.54, 0.005, -4.38);
    dRug.castShadow = false;
    liv.add(dRug);

    const fTbl = makeMesh(new THREE.BoxGeometry(2.02, 0.26, 0.94), mats.redCloth, 'Formal_RedTablecloth');
    fTbl.position.set(-1.54, 0.65, -4.38);
    liv.add(fTbl);
    [[-2.42, -4.76], [-0.66, -4.76], [-2.42, -4.00], [-0.66, -4.00]].forEach(([lx, lz], i) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.028, 0.022, 0.54, 8), mats.oakWood, `FTbl_Leg_${i}`);
      leg.position.set(lx, 0.27, lz);
      liv.add(leg);
    });

    // 8 Carved Oak Formal Dining Chairs (3 North, 3 South, 1 West head facing patio door, 1 East head!)
    [
      [-2.14, -4.92, 0], [-1.54, -4.92, 0], [-0.94, -4.92, 0],              // North side (facing South)
      [-2.14, -3.84, Math.PI], [-1.54, -3.84, Math.PI], [-0.94, -3.84, Math.PI], // South side (facing North)
      [-2.74, -4.38, Math.PI / 2],                                           // West head chair (by glass patio door!)
      [-0.34, -4.38, -Math.PI / 2],                                          // East head chair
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
      const b = makeMesh(new THREE.BoxGeometry(0.40, 0.54, 0.04), mats.oakWood, `FChair_B${i}`);
      b.position.set(0, 0.74, -0.18);
      ch.add(b);
      liv.add(ch);
    });

    // Glittering Brass & Crystal Chandelier centered directly above the East-West formal dining table!
    const crys = new THREE.Group();
    crys.name = 'Formal_CrystalChandelier';
    crys.position.set(-1.54, H, -4.38);
    const cChain = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.58, 8), mats.brass, 'Crys_Chain');
    cChain.position.y = -0.29;
    crys.add(cChain);
    const cCrown = makeMesh(new THREE.CylinderGeometry(0.20, 0.26, 0.34, 18), mats.crystal, 'Crys_Tier');
    cCrown.position.y = -0.68;
    crys.add(cCrown);
    ceilingGroup.add(crys);

    // Massive Illuminated Carved Oak China Cabinet / Glass Display Hutch (2.15 m wide on North dark-paneled wall!)
    const hutch = new THREE.Group();
    hutch.name = 'Living_Oak_ChinaCabinet';
    hutch.position.set(-1.22, 0, NORTH.zLivingN + 0.28);
    const hBase = makeMesh(new THREE.BoxGeometry(2.15, 0.84, 0.42), mats.oakWood, 'Hutch_LowerCab');
    hBase.position.y = 0.42;
    hutch.add(hBase);
    const hUpper = makeMesh(new THREE.BoxGeometry(2.12, 1.22, 0.36), mats.oakWood, 'Hutch_UpperFrame');
    hUpper.position.set(0, 1.45, -0.03);
    hutch.add(hUpper);
    const hGlow = makeMesh(new THREE.BoxGeometry(1.94, 1.04, 0.02), mats.glassCabGlow, 'Hutch_LitGlassDisplay');
    hGlow.position.set(0, 1.45, 0.16);
    hutch.add(hGlow);
    [-0.48, 0.0, 0.48].forEach((sx, si) => {
      const stile = makeMesh(new THREE.BoxGeometry(0.045, 1.06, 0.03), mats.oakWood, `Hutch_DoorStile_${si}`);
      stile.position.set(sx, 1.45, 0.165);
      hutch.add(stile);
    });
    [1.22, 1.56].forEach((sy, si) => {
      const shelf = makeMesh(new THREE.BoxGeometry(1.94, 0.028, 0.03), mats.oakWood, `Hutch_DisplayShelf_${si}`);
      shelf.position.set(0, sy, 0.165);
      hutch.add(shelf);
    });
    liv.add(hutch);

    // SPARKLING DECORATED CHRISTMAS TREE in Spacious North-West Corner!
    const tree = new THREE.Group();
    tree.name = 'Living_ChristmasTree';
    tree.position.set(-3.12, 0, -5.25);
    const skirt = makeMesh(new THREE.CylinderGeometry(0.50, 0.54, 0.03, 20), mats.greenBench, 'Tree_Skirt');
    skirt.position.y = 0.015;
    tree.add(skirt);
    const trunk = makeMesh(new THREE.CylinderGeometry(0.045, 0.055, 0.32, 10), mats.darkWood, 'Tree_Trunk');
    trunk.position.y = 0.16;
    tree.add(trunk);
    [
      [0.62, 0.54, 0.74], [1.06, 0.43, 0.68], [1.46, 0.32, 0.58], [1.80, 0.20, 0.48],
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
    const starTop = makeMesh(new THREE.OctahedronGeometry(0.11, 0), mats.lampGlow, 'Tree_StarTopper');
    starTop.scale.set(1, 1.15, 0.35);
    starTop.position.y = 2.12;
    tree.add(starTop);
    liv.add(tree);

    // Large Framed Nordic Lake & Meadow Landscape Painting mounted on straight East wall (X = +0.45)!
    const lakeFrame = makeMesh(new THREE.BoxGeometry(0.03, 0.94, 1.38), mats.oakWood, 'Living_LakePaintingFrame');
    lakeFrame.position.set(HOUSE.spineX - wT / 2 - 0.02, 1.44, -4.68);
    liv.add(lakeFrame);
    const lakeArt = makeMesh(
      new THREE.BoxGeometry(0.01, 0.84, 1.28),
      new THREE.MeshStandardMaterial({ color: 0x4b744c, roughness: 0.72 }),
      'Living_LakePaintingCanvas'
    );
    lakeArt.position.set(HOUSE.spineX - wT / 2 - 0.038, 1.44, -4.68);
    liv.add(lakeArt);

    furnGroup.add(liv);
  }

  // ==================== 7. MODERN WHITE SWEDISH KITCHEN (3.90 × 4.05 m! Verified vs kit_1..5 & aud_kitchen_1..2) ====================
  {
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
    const backN = makeMesh(new THREE.PlaneGeometry(3.82, 0.58), mats.wallBathTile, 'Kitchen_Backsplash_North');
    backN.position.set(2.43, 1.18, NORTH.zKitN + 0.012);
    wallsExterior.north.add(backN);
    const backHood = makeMesh(new THREE.PlaneGeometry(0.84, 0.96), mats.wallBathTile, 'Kitchen_Backsplash_Hood');
    backHood.position.set(3.12, 1.92, NORTH.zKitN + 0.012);
    wallsExterior.north.add(backHood);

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
    wallsExterior.north.add(hoodBase);
    const hoodFlue = makeMesh(new THREE.BoxGeometry(0.24, 0.72, 0.22), mats.whiteCab, 'Kitchen_ChimneyFlue');
    hoodFlue.position.set(3.12, 2.06, NORTH.zKitN + 0.20);
    wallsExterior.north.add(hoodFlue);

    const micro = makeMesh(new THREE.BoxGeometry(0.48, 0.28, 0.34), mats.whiteCab, 'Kitchen_Microwave');
    micro.position.set(3.96, 1.04, NORTH.zKitN + 0.25);
    kit.add(micro);
    const microGlass = makeMesh(new THREE.BoxGeometry(0.30, 0.20, 0.015), mats.tvScreen, 'Kitchen_MicrowaveWindow');
    microGlass.position.set(3.91, 1.04, NORTH.zKitN + 0.422);
    kit.add(microGlass);

    // Signature 2-Tier Upper Shaker Cabinets with Illuminated 2x2-Pane Glass Transoms (5 bays West + 2 bays East of hood!)
    addUpperGlassCabinetRun({
      parent: wallsExterior.north, xStart: 0.54, xEnd: 2.70, zCenter: NORTH.zKitN + 0.18,
      facingSign: 1, depth: 0.36, bayCount: 5, prefix: 'Kitchen_UpN_West',
    });
    addUpperGlassCabinetRun({
      parent: wallsExterior.north, xStart: 3.54, xEnd: 4.32, zCenter: NORTH.zKitN + 0.18,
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

    furnGroup.add(kit);
  }

  // ==================== 8. BLUE LAUNDRY ROOM (4.20 × 2.15 m! Verified vs aud_laundry_1 & aud_laundry_2) ====================
  {
    const laun = new THREE.Group();
    laun.name = 'Room_Blue_LaundryRoom';

    // --- NORTH WALL (Z = -8.00, inner face -7.94) going East -> West ---
    // 1. Tall White Utility Storage Cabinet (just West of Yellow Utility Corridor doorway!)
    const tallCab = makeMesh(new THREE.BoxGeometry(0.60, 2.04, 0.58), mats.whiteCab, 'Laundry_NorthStorageCab');
    tallCab.position.set(-0.92, 1.02, NORTH.zKitN + 0.35);
    laun.add(tallCab);

    // 2. Tall White NIBE Heat Pump / Boiler with Dark-Grey Control Panel Band & Glowing Blue LED! (aud_laundry_2 right!)
    const nibe = new THREE.Group();
    nibe.name = 'Laundry_NIBE_HeatPump';
    nibe.position.set(-1.62, 0, NORTH.zKitN + 0.37);
    const nBody = makeMesh(new THREE.BoxGeometry(0.60, 1.96, 0.62), mats.whiteCab, 'NIBE_Body');
    nBody.position.y = 0.98;
    nibe.add(nBody);
    const nBand = makeMesh(new THREE.BoxGeometry(0.61, 0.14, 0.03), mats.nibePanel, 'NIBE_ControlBand');
    nBand.position.set(0, 1.46, 0.305);
    nibe.add(nBand);
    const nLed = makeMesh(new THREE.BoxGeometry(0.06, 0.025, 0.036), mats.nibeLedBlue, 'NIBE_BlueLED');
    nLed.position.set(0.14, 1.46, 0.308);
    nibe.add(nLed);
    laun.add(nibe);

    // 3. Wall-Mounted Stainless Steel Utility Laundry Sink + Chrome Faucet + Under-Shelf
    const lSink = makeMesh(new THREE.BoxGeometry(0.62, 0.24, 0.48), mats.stainless, 'Laundry_SteelSink');
    lSink.position.set(-2.42, 0.86, NORTH.zKitN + 0.30);
    laun.add(lSink);
    const lFaucet = makeMesh(new THREE.CylinderGeometry(0.012, 0.014, 0.22, 10), mats.chrome, 'Laundry_SinkFaucet');
    lFaucet.position.set(-2.42, 1.08, NORTH.zKitN + 0.14);
    laun.add(lFaucet);
    const sinkShelf = makeMesh(new THREE.BoxGeometry(0.58, 0.025, 0.40), mats.stainless, 'Laundry_UnderSinkShelf');
    sinkShelf.position.set(-2.42, 0.28, NORTH.zKitN + 0.28);
    laun.add(sinkShelf);

    // 4. White Front-Loading Washing Machine (NW corner, drum facing SOUTH +Z into aisle!)
    const washer = makeMesh(new THREE.BoxGeometry(0.60, 0.85, 0.60), mats.whiteCab, 'Laundry_WashingMachine');
    washer.position.set(-3.28, 0.425, NORTH.zKitN + 0.36);
    laun.add(washer);
    const wDrumRim = makeMesh(new THREE.CylinderGeometry(0.20, 0.20, 0.04, 20), mats.greyRug, 'Washer_DoorRim');
    wDrumRim.rotation.x = Math.PI / 2;
    wDrumRim.position.set(-3.28, 0.46, NORTH.zKitN + 0.67);
    laun.add(wDrumRim);
    const wDrumGlass = makeMesh(new THREE.CylinderGeometry(0.14, 0.14, 0.05, 18), mats.tvScreen, 'Washer_DoorGlass');
    wDrumGlass.rotation.x = Math.PI / 2;
    wDrumGlass.position.set(-3.28, 0.46, NORTH.zKitN + 0.675);
    laun.add(wDrumGlass);

    // Overhead white detergent shelves + pink hanging sock-clip rack above sink & washer! (aud_laundry_2!)
    [1.48, 1.88].forEach((sy, i) => {
      const sh = makeMesh(new THREE.BoxGeometry(1.62, 0.025, 0.28), mats.trimWhite, `Laundry_DetergentShelf_${i}`);
      sh.position.set(-2.82, sy, NORTH.zKitN + 0.20);
      laun.add(sh);
    });
    const sockRack = makeMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.03, 14), mats.pinkPlastic, 'Laundry_PinkSockRack');
    sockRack.position.set(-3.22, 1.32, NORTH.zKitN + 0.38);
    tagClutter(sockRack);
    laun.add(sockRack);

    // --- SOUTH WALL (Z = -5.85, inner face -5.91) going East -> West ---
    // 1. Entry Coat Rail with 5 Hanging Winter Coats + Shoe Bench + 2 Tiers of Overhead Storage Bins! (aud_laundry_1!)
    const coatRod = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 1.48, 8), mats.oakWood, 'Laundry_CoatRail');
    coatRod.rotation.z = Math.PI / 2;
    coatRod.position.set(-0.48, 1.50, NORTH.zLivingN - 0.24);
    laun.add(coatRod);
    const coatCols = [0x9e1f26, 0x20242a, 0x243448, 0x2f3632, 0x4a4e54];
    coatCols.forEach((cc, i) => {
      const c = makeMesh(
        new THREE.BoxGeometry(0.24, 0.82, 0.22),
        new THREE.MeshStandardMaterial({ color: cc, roughness: 0.86 }),
        `Laundry_Coat_${i}`
      );
      c.position.set(0.12 - i * 0.30, 1.06, NORTH.zLivingN - 0.26);
      tagClutter(c);
      laun.add(c);
    });
    const shoeBench = makeMesh(new THREE.BoxGeometry(1.42, 0.38, 0.36), mats.oakWood, 'Laundry_ShoeBench');
    shoeBench.position.set(-0.48, 0.19, NORTH.zLivingN - 0.25);
    laun.add(shoeBench);

    // 2. White Utility Folding Counter / Dresser (center South wall)
    const lCounter = makeMesh(new THREE.BoxGeometry(0.84, 0.88, 0.50), mats.whiteCab, 'Laundry_StorageCounter');
    lCounter.position.set(-1.76, 0.44, NORTH.zLivingN - 0.32);
    laun.add(lCounter);

    // 3. Projecting Tall White Linen / Broom Closet (clearly visible on left foreground of aud_laundry_2!)
    const linenCloset = makeMesh(new THREE.BoxGeometry(0.62, 2.06, 0.65), mats.whiteCab, 'Laundry_TallLinenCloset');
    linenCloset.position.set(-2.54, 1.03, NORTH.zLivingN - 0.39);
    laun.add(linenCloset);

    // 4. SW Laundry Basket Shelving Nook + Stacked Baskets
    const swRack = makeMesh(new THREE.BoxGeometry(0.76, 0.96, 0.48), mats.whiteCab, 'Laundry_SWBasketNook');
    swRack.position.set(-3.30, 0.48, NORTH.zLivingN - 0.31);
    laun.add(swRack);

    // Two-tier overhead white storage bin shelves along East/mid South wall
    [1.76, 2.08].forEach((sy, tier) => {
      const lShelf = makeMesh(new THREE.BoxGeometry(2.42, 0.026, 0.36), mats.trimWhite, `Laundry_OverheadBinShelf_${tier}`);
      lShelf.position.set(-0.98, sy, NORTH.zLivingN - 0.25);
      laun.add(lShelf);
      for (let b = 0; b < 5; b++) {
        const bin = makeMesh(new THREE.BoxGeometry(0.40, 0.24, 0.30), mats.glassFrosted, `Laundry_Bin_${tier}_${b}`);
        bin.position.set(-1.94 + b * 0.48, sy + 0.14, NORTH.zLivingN - 0.25);
        tagClutter(bin);
        laun.add(bin);
      }
    });

    // Green & grey round laundry buckets sitting beneath the West Laundry Window (aud_laundry_2!)
    const bktG = makeMesh(new THREE.CylinderGeometry(0.18, 0.14, 0.32, 16), mats.bucketGreen, 'Laundry_GreenBucket');
    bktG.position.set(HOUSE.xMin + 0.30, 0.16, -7.08);
    tagClutter(bktG);
    laun.add(bktG);
    const bktW = makeMesh(new THREE.CylinderGeometry(0.17, 0.14, 0.28, 16), mats.hallRug, 'Laundry_GreyBucket');
    bktW.position.set(HOUSE.xMin + 0.32, 0.14, -6.66);
    tagClutter(bktW);
    laun.add(bktW);

    furnGroup.add(laun);
  }

  // ==================== 9. YELLOW UTILITY STORAGE CORRIDOR (6.30 × 1.65 m! Verified vs aud_util_1.jpg) ====================
  {
    const util = new THREE.Group();
    util.name = 'Room_Yellow_UtilityCorridor';

    // South side line-up (generous ~1.0 m clear aisle!): Tall White Closet -> Upright Freezer -> White Chest Freezer!
    const uCloset = makeMesh(new THREE.BoxGeometry(0.84, 2.02, 0.54), mats.whiteCab, 'Utility_TallWhiteCloset');
    uCloset.position.set(-1.05, 1.01, NORTH.zKitN - 0.34);
    util.add(uCloset);

    const uFreezerUp = makeMesh(new THREE.BoxGeometry(0.62, 1.82, 0.58), mats.whiteCab, 'Utility_UprightFreezer');
    uFreezerUp.position.set(-1.86, 0.91, NORTH.zKitN - 0.36);
    util.add(uFreezerUp);

    const uChest = makeMesh(new THREE.BoxGeometry(1.12, 0.86, 0.62), mats.whiteCab, 'Utility_ChestFreezer');
    uChest.position.set(-2.86, 0.43, NORTH.zKitN - 0.38);
    util.add(uChest);

    // North side line-up: Red canister vacuum, hanging yellow shopping bags, tall stack of grey/green patio cushions!
    const redVac = makeMesh(new THREE.BoxGeometry(0.38, 0.22, 0.26), mats.fireExRed, 'Utility_RedVacuum');
    redVac.position.set(-1.35, 0.11, NORTH.zUtilN + 0.32);
    tagClutter(redVac);
    util.add(redVac);

    [-1.65, -2.05, -2.45].forEach((bx, i) => {
      const bag = makeMesh(new THREE.BoxGeometry(0.32, 0.38, 0.16), mats.bagYellow, `Utility_YellowBag_${i}`);
      bag.position.set(bx, 1.02 + (i % 2) * 0.12, NORTH.zUtilN + 0.22);
      tagClutter(bag);
      wallsExterior.north.add(bag);
    });

    for (let c = 0; c < 8; c++) {
      const cush = makeMesh(
        new THREE.BoxGeometry(0.76, 0.11, 0.50),
        c < 2 ? mats.greenBench : mats.greyRug,
        `Patio_Cushion_${c}`
      );
      cush.position.set(-4.75, 0.24 + c * 0.125, NORTH.zUtilN + 0.36);
      tagClutter(cush);
      util.add(cush);
    }

    furnGroup.add(util);
  }

  // ==================== 10. BRICK & GLASS SUNROOM CONSERVATORY (4.89 × 3.15 m! Verified vs aud_sunroom_*.jpg) ====================
  {
    const sun = new THREE.Group();
    sun.name = 'Room_Brick_SunroomConservatory';
    const xSunE = HOUSE.xMin - extT; // -3.91

    // Dark-brown Outdoor Kitchen Counter with Stainless Steel Top & Sink against Yellow Laundry Wall! (under Laundry Window!)
    const outCab = makeMesh(new THREE.BoxGeometry(0.58, 0.86, 1.32), mats.darkWood, 'Sunroom_OutdoorKitchenCab');
    outCab.position.set(xSunE - 0.31, 0.43, -6.88);
    sun.add(outCab);
    const outTop = makeMesh(new THREE.BoxGeometry(0.62, 0.04, 1.36), mats.stainless, 'Sunroom_SteelCounter');
    outTop.position.set(xSunE - 0.31, 0.88, -6.88);
    sun.add(outTop);

    // Classic Black Weber Kettle Charcoal BBQ Grill next to outdoor counter!
    const grill = new THREE.Group();
    grill.name = 'Sunroom_WeberKettleGrill';
    grill.position.set(xSunE - 0.44, 0, -5.55);
    const kettle = makeMesh(new THREE.SphereGeometry(0.28, 18, 14), mats.castIron, 'Grill_Kettle');
    kettle.position.y = 0.72;
    grill.add(kettle);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const gLeg = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.68, 8), mats.chrome, `Grill_Leg_${i}`);
      gLeg.position.set(Math.cos(a) * 0.16, 0.34, Math.sin(a) * 0.16);
      grill.add(gLeg);
    }
    sun.add(grill);

    // MASSIVE STACK OF SPLIT FIREWOOD LOGS along the Red Brick North wall!
    const woodPile = new THREE.Group();
    woodPile.name = 'Sunroom_StackedFirewood';
    for (let row = 0; row < 5; row++) {
      const cols = 8 - row;
      for (let col = 0; col < cols; col++) {
        const log = makeMesh(
          new THREE.CylinderGeometry(0.068, 0.072, 0.56, 7),
          mats.firewood,
          `Firewood_Log_${row}_${col}`
        );
        log.rotation.x = Math.PI / 2;
        log.position.set(-5.15 - (row * 0.08 + col * 0.165), 0.08 + row * 0.135, NORTH.zKitN + 0.34);
        woodPile.add(log);
      }
    }
    sun.add(woodPile);

    // Stacked Patio Chairs + Upside-Down Black Garden Table + Wooden Garden Bench (West half)
    const stackChairs = makeMesh(new THREE.BoxGeometry(0.98, 0.94, 0.66), mats.darkWood, 'Sunroom_StackedPatioChairs');
    stackChairs.position.set(-7.10, 0.47, NORTH.zKitN + 0.48);
    tagClutter(stackChairs);
    sun.add(stackChairs);

    const upTable = new THREE.Group();
    upTable.name = 'Sunroom_StoredGardenTable';
    upTable.position.set(-8.10, 0, NORTH.zKitN + 0.64);
    const whiteCover = makeMesh(new THREE.BoxGeometry(1.16, 0.72, 0.90), mats.doorWhite, 'Table_WhiteSheetCover');
    whiteCover.position.y = 0.36;
    upTable.add(whiteCover);
    const blackTop = makeMesh(new THREE.BoxGeometry(1.10, 0.06, 0.78), mats.castIron, 'UpsideDown_TableTop');
    blackTop.position.y = 0.76;
    upTable.add(blackTop);
    [[-0.48, -0.33], [0.48, -0.33], [-0.48, 0.33], [0.48, 0.33]].forEach(([lx, lz], i) => {
      const l = makeMesh(new THREE.BoxGeometry(0.05, 0.66, 0.05), mats.castIron, `UD_Leg_${i}`);
      l.position.set(lx, 1.12, lz);
      upTable.add(l);
    });
    tagClutter(upTable);
    sun.add(upTable);

    const gardenBench = makeMesh(new THREE.BoxGeometry(1.38, 0.76, 0.54), mats.darkWood, 'Sunroom_GardenBench');
    gardenBench.position.set(-7.75, 0.38, NORTH.zSunS - 0.52);
    gardenBench.rotation.y = 0.28;
    sun.add(gardenBench);

    furnGroup.add(sun);
  }

  // ==================== 11. NORTH WING LIGHTING ====================
  const lights = {};
  if (includeLights) {
    const lg = new THREE.Group();
    lg.name = 'NorthWing_Lights';

    const bathL = new THREE.PointLight(0xf6f9ff, 2.2, 5.2, 1.5);
    bathL.position.set(2.90, 2.18, -1.06);
    lg.add(bathL);
    lights.mainBath = bathL;

    const foyerL = new THREE.PointLight(0xfff1d4, 2.2, 5.8, 1.5);
    foyerL.position.set(2.55, 2.18, -3.00);
    lg.add(foyerL);
    lights.foyer = foyerL;

    const livL = new THREE.PointLight(0xffeec8, 3.2, 9.2, 1.3);
    livL.position.set(-1.65, 2.10, -2.95);
    lg.add(livL);
    lights.living = livL;

    const kitL = new THREE.PointLight(0xfff7e6, 3.0, 7.6, 1.4);
    kitL.position.set(2.45, 2.16, -5.95);
    lg.add(kitL);
    lights.kitchen = kitL;

    const launL = new THREE.PointLight(0xfff4e0, 2.2, 6.2, 1.4);
    launL.position.set(-1.65, 2.18, -6.92);
    lg.add(launL);
    lights.laundry = launL;

    const utilL = new THREE.PointLight(0xfff0cc, 2.2, 7.2, 1.45);
    utilL.position.set(-2.20, 2.18, -8.82);
    lg.add(utilL);
    lights.utility = utilL;

    const sunL = new THREE.PointLight(0xeef5ff, 2.6, 8.6, 1.3);
    sunL.position.set(-6.35, 2.12, -6.42);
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
    },
    lights,
  };
}
