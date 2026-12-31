import * as THREE from 'three';
import {
  createLawnGrassTexture,
  createAsphaltTexture,
  createHedgeTexture,
  createConcretePaverTexture,
  createDeckPlankTexture,
  createWoodGrainTexture,
} from './textures.js';
import { HOUSE } from './mainFloorBuilder.js';
import { NORTH } from './northWingBuilder.js';
import { EXTERIOR } from './exteriorRoofAndGarageBuilder.js';

// Photogrammetry-Calibrated Property & Garden Boundaries (meters, ~713 m2 Swedish Villa Plot!)
export const GARDEN = {
  xWest: -14.40,  // West perimeter green Thuja hedge
  xEast: 10.20,   // East street curb boundary (Width = 24.60 m)
  xStreetEnd: 14.80,
  zNorth: -16.80, // North perimeter green Thuja hedge
  zSouth: 12.20,  // South perimeter green Thuja hedge (Length = 29.00 m)
  groundY: -0.14, // Lawn level flush beneath foundation plinth
};

function makeMesh(geo, mat, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Procedural sculpted winter deciduous / pruned fruit tree with natural branching
function createWinterTree({ x, z, height = 5.2, spread = 2.6, trunkR = 0.14, barkMat, name }) {
  const g = new THREE.Group();
  g.name = name;
  g.position.set(x, GARDEN.groundY, z);

  // Dark soil ring around trunk base
  const soil = makeMesh(
    new THREE.CylinderGeometry(trunkR * 3.8, trunkR * 4.0, 0.025, 16),
    new THREE.MeshStandardMaterial({ color: 0x3b3126, roughness: 0.96 }),
    'SoilRing'
  );
  soil.position.y = 0.012;
  soil.castShadow = false;
  g.add(soil);

  // Main trunk
  const trunkH = height * 0.36;
  const trunk = makeMesh(new THREE.CylinderGeometry(trunkR * 0.72, trunkR, trunkH, 10), barkMat, 'Trunk');
  trunk.position.y = trunkH / 2;
  g.add(trunk);

  // Primary & secondary spreading branches
  const bCount = 6;
  for (let i = 0; i < bCount; i++) {
    const a = (i / bCount) * Math.PI * 2 + 0.3;
    const bLen = spread * (0.72 + (i % 3) * 0.14);
    const tilt = 0.58 + (i % 2) * 0.24;
    const br = makeMesh(new THREE.CylinderGeometry(trunkR * 0.22, trunkR * 0.48, bLen, 7), barkMat, `Branch_${i}`);
    br.position.set(
      Math.cos(a) * Math.sin(tilt) * bLen * 0.48,
      trunkH - 0.10 + Math.cos(tilt) * bLen * 0.48,
      Math.sin(a) * Math.sin(tilt) * bLen * 0.48
    );
    br.rotation.set(Math.sin(a) * tilt, 0, -Math.cos(a) * tilt);
    g.add(br);

    // 2 forked twigs per primary branch
    [-0.45, 0.45].forEach((da, ti) => {
      const tLen = bLen * 0.55;
      const a2 = a + da;
      const tTilt = tilt + 0.25;
      const twig = makeMesh(new THREE.CylinderGeometry(trunkR * 0.08, trunkR * 0.20, tLen, 5), barkMat, `Twig_${i}_${ti}`);
      twig.position.set(
        Math.cos(a) * Math.sin(tilt) * bLen * 0.82 + Math.cos(a2) * Math.sin(tTilt) * tLen * 0.4,
        trunkH + Math.cos(tilt) * bLen * 0.82 + Math.cos(tTilt) * tLen * 0.4,
        Math.sin(a) * Math.sin(tilt) * bLen * 0.82 + Math.sin(a2) * Math.sin(tTilt) * tLen * 0.4
      );
      twig.rotation.set(Math.sin(a2) * tTilt, 0, -Math.cos(a2) * tTilt);
      g.add(twig);
    });
  }
  return g;
}

// Exact-Scale Vehicles (Photogrammetric Real-World Calibration Reference!)
// 1. Metallic Crimson-Red Hyundai IONIQ 6 (4.855 m L x 1.880 m W x 1.495 m H!)
function createHyundaiIoniq6(x, z, rotY, mats) {
  const car = new THREE.Group();
  car.name = 'Vehicle_Hyundai_IONIQ6_Red';
  car.position.set(x, GARDEN.groundY, z);
  car.rotation.y = rotY; // Local +X = forward!

  const L = 4.855, W = 1.88, wheelR = 0.34;
  // Lower sleek body hull
  const lower = makeMesh(new THREE.BoxGeometry(L - 0.16, 0.58, W), mats.carRed, 'IONIQ_LowerBody');
  lower.position.set(0, wheelR + 0.24, 0);
  car.add(lower);

  // Aerodynamic nose & tapered fastback tail
  const nose = makeMesh(new THREE.BoxGeometry(0.90, 0.44, W - 0.08), mats.carRed, 'IONIQ_Nose');
  nose.position.set(L / 2 - 0.42, wheelR + 0.18, 0);
  nose.rotation.z = -0.14;
  car.add(nose);

  // Curved streamliner greenhouse / cabin (dark tinted glass + red roof arch)
  const cabin = makeMesh(new THREE.BoxGeometry(2.55, 0.52, W - 0.26), mats.carGlass, 'IONIQ_CabinGlass');
  cabin.position.set(-0.08, wheelR + 0.74, 0);
  car.add(cabin);
  const roof = makeMesh(new THREE.BoxGeometry(1.85, 0.10, W - 0.34), mats.carRed, 'IONIQ_RoofArch');
  roof.position.set(-0.10, 1.44, 0);
  car.add(roof);

  // Iconic IONIQ 6 black rear ducktail spoiler & glowing full-width pixel taillight bar!
  const spoiler = makeMesh(new THREE.BoxGeometry(0.28, 0.06, W - 0.18), mats.blackMetal, 'IONIQ_DucktailSpoiler');
  spoiler.position.set(-L / 2 + 0.30, 1.06, 0);
  spoiler.rotation.z = 0.22;
  car.add(spoiler);
  const tailBar = makeMesh(
    new THREE.BoxGeometry(0.04, 0.07, W - 0.20),
    new THREE.MeshStandardMaterial({ color: 0xe82832, emissive: 0xb8141e, emissiveIntensity: 0.65 }),
    'IONIQ_PixelTailBar'
  );
  tailBar.position.set(-L / 2 + 0.07, 0.84, 0);
  car.add(tailBar);

  // 4 dark matte alloy wheels (wheelbase 2.95m!)
  [[-1.47, -W / 2 + 0.08], [-1.47, W / 2 - 0.08], [1.47, -W / 2 + 0.08], [1.47, W / 2 - 0.08]].forEach(([wx, wz], i) => {
    const tire = makeMesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.22, 18), mats.tireBlack, `IONIQ_Wheel_${i}`);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, wheelR, wz);
    car.add(tire);
  });
  return car;
}

// 2. White Citroën C3 Hatchback with Black Side Airbump Pods (3.996 m L x 1.749 m W x 1.490 m H!)
function createCitroenC3(x, z, rotY, mats) {
  const car = new THREE.Group();
  car.name = 'Vehicle_Citroen_C3_White';
  car.position.set(x, GARDEN.groundY, z);
  car.rotation.y = rotY; // Local +X = forward!

  const L = 3.996, W = 1.75, wheelR = 0.31;
  const lower = makeMesh(new THREE.BoxGeometry(L - 0.14, 0.64, W), mats.carWhite, 'C3_Body');
  lower.position.set(0, wheelR + 0.26, 0);
  car.add(lower);

  // Compact upright hatchback cabin + white roof
  const cabin = makeMesh(new THREE.BoxGeometry(2.20, 0.56, W - 0.20), mats.carGlass, 'C3_CabinGlass');
  cabin.position.set(-0.24, wheelR + 0.80, 0);
  car.add(cabin);
  const roof = makeMesh(new THREE.BoxGeometry(1.96, 0.09, W - 0.24), mats.carWhite, 'C3_WhiteRoof');
  roof.position.set(-0.26, 1.44, 0);
  car.add(roof);

  // Signature black side Airbump panels on both doors! (cal_east_north.jpg)
  [-W / 2 - 0.015, W / 2 + 0.015].forEach((sz, side) => {
    const bump = makeMesh(new THREE.BoxGeometry(1.48, 0.18, 0.03), mats.blackMetal, `C3_Airbump_${side}`);
    bump.position.set(-0.10, wheelR + 0.16, sz);
    car.add(bump);
  });

  // 4 wheels with bright silver hubcaps (wheelbase 2.54m!)
  [[-1.27, -W / 2 + 0.08], [-1.27, W / 2 - 0.08], [1.27, -W / 2 + 0.08], [1.27, W / 2 - 0.08]].forEach(([wx, wz], i) => {
    const tire = makeMesh(new THREE.CylinderGeometry(wheelR, wheelR, 0.20, 18), mats.tireBlack, `C3_Tire_${i}`);
    tire.rotation.x = Math.PI / 2;
    tire.position.set(wx, wheelR, wz);
    car.add(tire);
    const cap = makeMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.22, 14), mats.silverMetal, `C3_Hubcap_${i}`);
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
  const greenHedgeTex = createHedgeTexture(false);
  const redHedgeTex = createHedgeTexture(true);
  const paverTex = createConcretePaverTexture();
  const deckTex = createDeckPlankTexture();
  const woodTex = createWoodGrainTexture(120, 88, 56, 610);

  const mats = {
    grass: new THREE.MeshStandardMaterial({ name: 'Garden_LawnGrass', map: grassTex, roughness: 0.96 }),
    asphalt: new THREE.MeshStandardMaterial({ name: 'Driveway_Asphalt', map: asphaltTex, roughness: 0.88 }),
    streetAsphalt: new THREE.MeshStandardMaterial({ name: 'Street_RoadSurface', color: 0x4b4e54, roughness: 0.9 }),
    curbStone: new THREE.MeshStandardMaterial({ name: 'Street_CurbConcrete', color: 0x9ea09b, roughness: 0.88 }),
    paver: new THREE.MeshStandardMaterial({ name: 'Garden_ConcretePavers', map: paverTex, roughness: 0.86 }),
    deckWood: new THREE.MeshStandardMaterial({ name: 'Deck_WeatheredSteps', map: deckTex, roughness: 0.76 }),
    hedgeGreen: new THREE.MeshStandardMaterial({ name: 'Hedge_TrimmedThuja', map: greenHedgeTex, roughness: 0.96 }),
    hedgeRed: new THREE.MeshStandardMaterial({ name: 'Hedge_FrontBarberry', map: redHedgeTex, roughness: 0.94 }),
    shrubGreen: new THREE.MeshStandardMaterial({ name: 'Garden_OrnamentalShrub', color: 0x526b32, roughness: 0.95 }),
    bark: new THREE.MeshStandardMaterial({ name: 'Tree_WinterBark', color: 0x4e4237, roughness: 0.95 }),
    ghFrame: new THREE.MeshStandardMaterial({ name: 'Greenhouse_BlackAlum', color: 0x1e2226, roughness: 0.35, metalness: 0.7 }),
    ghPoly: new THREE.MeshStandardMaterial({ name: 'Greenhouse_Polycarbonate', color: 0xe6eee6, roughness: 0.25, transparent: true, opacity: 0.56, side: THREE.DoubleSide }),
    compostGreen: new THREE.MeshStandardMaterial({ name: 'Composter_GreenPlastic', color: 0x1f9e66, roughness: 0.45 }),
    weedMatBlack: new THREE.MeshStandardMaterial({ name: 'Garden_BlackWeedMat', color: 0x1c1e22, roughness: 0.92 }),
    leafMulch: new THREE.MeshStandardMaterial({ name: 'Compost_BrownLeaves', color: 0x563f2a, roughness: 0.96 }),
    binGrey: new THREE.MeshStandardMaterial({ name: 'TrashBin_DarkGrey', color: 0x3b3f46, roughness: 0.52 }),
    woodRack: new THREE.MeshStandardMaterial({ name: 'BinEnclosure_Wood', map: woodTex, roughness: 0.75 }),
    whiteMetal: new THREE.MeshStandardMaterial({ name: 'Deck_WhiteAFrame', color: 0xf2f2ee, roughness: 0.45 }),
    stepLed: new THREE.MeshStandardMaterial({ name: 'Deck_StepLED', color: 0xfff8e2, emissive: 0xffdf99, emissiveIntensity: 2.0 }),
    galvPole: new THREE.MeshStandardMaterial({ name: 'StreetLamp_Galvanized', color: 0xa4aab0, roughness: 0.38, metalness: 0.72 }),
    carRed: new THREE.MeshStandardMaterial({ name: 'Hyundai_CrimsonRed', color: 0xb81a2c, roughness: 0.22, metalness: 0.48 }),
    carWhite: new THREE.MeshStandardMaterial({ name: 'Citroen_PolarWhite', color: 0xf0f2f4, roughness: 0.24, metalness: 0.22 }),
    carGlass: new THREE.MeshStandardMaterial({ name: 'Car_TintedGlass', color: 0x1c232c, roughness: 0.08, metalness: 0.38 }),
    tireBlack: new THREE.MeshStandardMaterial({ name: 'Car_RubberTire', color: 0x1c1e21, roughness: 0.86 }),
    blackMetal: new THREE.MeshStandardMaterial({ name: 'Garden_BlackMetal', color: 0x1e2126, roughness: 0.4, metalness: 0.6 }),
    silverMetal: new THREE.MeshStandardMaterial({ name: 'Car_SilverHubcap', color: 0xd0d5dc, roughness: 0.28, metalness: 0.75 }),
    bucketWhite: new THREE.MeshStandardMaterial({ name: 'GH_WhiteBucket', color: 0xededeb, roughness: 0.42 }),
  };

  // ==================== 1. LAWN, DRIVEWAY, FRONT WALKWAY & STREET ====================
  {
    const gW = GARDEN.xEast - GARDEN.xWest; // 23.20m
    const gL = GARDEN.zSouth - GARDEN.zNorth; // 27.80m
    const lawn = makeMesh(new THREE.BoxGeometry(gW, 0.12, gL), mats.grass, 'Property_LawnBase');
    lawn.position.set((GARDEN.xWest + GARDEN.xEast) / 2, GARDEN.groundY - 0.06, (GARDEN.zNorth + GARDEN.zSouth) / 2);
    lawn.castShadow = false;
    root.add(lawn);

    // Asphalt Front Driveway (Garage front + Kitchen East up to Street curb!)
    const driveMain = makeMesh(new THREE.BoxGeometry(GARDEN.xEast - EXTERIOR.xGarE, 0.025, 9.65), mats.asphalt, 'Driveway_AsphaltMain');
    driveMain.position.set((EXTERIOR.xGarE + GARDEN.xEast) / 2, GARDEN.groundY + 0.012, -8.98);
    driveMain.castShadow = false;
    root.add(driveMain);

    // Mossy stone front walkway spur straight into Front Porch #45 (centered at Z = -3.00!)
    const walk = makeMesh(new THREE.BoxGeometry(GARDEN.xEast - EXTERIOR.porchX1 + 0.4, 0.028, 2.35), mats.asphalt, 'FrontPorch_Walkway');
    walk.position.set((EXTERIOR.porchX1 + GARDEN.xEast) / 2 - 0.15, GARDEN.groundY + 0.014, -3.00);
    walk.castShadow = false;
    root.add(walk);

    // Residential Street Surface & Concrete Curb along East lot boundary
    const street = makeMesh(new THREE.BoxGeometry(GARDEN.xStreetEnd - GARDEN.xEast, 0.10, gL + 2.0), mats.streetAsphalt, 'Residential_Street');
    street.position.set((GARDEN.xEast + GARDEN.xStreetEnd) / 2, GARDEN.groundY - 0.06, (GARDEN.zNorth + GARDEN.zSouth) / 2);
    street.castShadow = false;
    root.add(street);

    const curb = makeMesh(new THREE.BoxGeometry(0.16, 0.07, gL + 1.0), mats.curbStone, 'Street_Curb');
    curb.position.set(GARDEN.xEast, GARDEN.groundY + 0.01, (GARDEN.zNorth + GARDEN.zSouth) / 2);
    curb.castShadow = false;
    root.add(curb);
  }

  // ==================== 2. WRAP-AROUND STEPPED WOODEN DECK + LIGHTS + A-FRAME RACK ====================
  {
    const deckExtras = new THREE.Group();
    deckExtras.name = 'WoodenDeck_Steps_And_Details';
    const xDeckE = HOUSE.xMin - HOUSE.extT; // -3.91 (outer West wall of house)
    // Main deck sits at X: -8.80 .. -3.91, Z: -4.85 .. +0.20, top ~ -0.01m (lawn at -0.14m -> 13cm drop)
    const stepW1 = makeMesh(new THREE.BoxGeometry(0.32, 0.10, NORTH.zDeckS - NORTH.zSunS + 0.32), mats.deckWood, 'Deck_StepWest_1');
    stepW1.position.set(NORTH.xSunW - 0.16, -0.09, (NORTH.zSunS + NORTH.zDeckS) / 2 + 0.16);
    deckExtras.add(stepW1);

    const stepS1 = makeMesh(new THREE.BoxGeometry(xDeckE - NORTH.xSunW + 0.32, 0.10, 0.32), mats.deckWood, 'Deck_StepSouth_1');
    stepS1.position.set((NORTH.xSunW + xDeckE) / 2 - 0.16, -0.09, NORTH.zDeckS + 0.16);
    deckExtras.add(stepS1);

    // Concrete flagstone border framing outer West & South edges of deck steps
    const stoneW = makeMesh(new THREE.BoxGeometry(0.42, 0.03, NORTH.zDeckS - NORTH.zSunS + 0.78), mats.paver, 'Deck_StoneBorderW');
    stoneW.position.set(NORTH.xSunW - 0.52, GARDEN.groundY + 0.015, (NORTH.zSunS + NORTH.zDeckS) / 2 + 0.36);
    stoneW.castShadow = false;
    deckExtras.add(stoneW);

    const stoneS = makeMesh(new THREE.BoxGeometry(xDeckE - NORTH.xSunW + 0.74, 0.03, 0.42), mats.paver, 'Deck_StoneBorderS');
    stoneS.position.set((NORTH.xSunW + xDeckE) / 2 - 0.36, GARDEN.groundY + 0.015, NORTH.zDeckS + 0.52);
    stoneS.castShadow = false;
    deckExtras.add(stoneS);

    // Glowing round white deck riser LEDs
    [-4.2, -3.0, -1.8, -0.6].forEach((lz, i) => {
      const led = makeMesh(new THREE.CylinderGeometry(0.025, 0.025, 0.012, 10), mats.stepLed, `Deck_StepLED_${i}`);
      led.rotation.z = Math.PI / 2;
      led.position.set(NORTH.xSunW - 0.325, -0.08, lz);
      deckExtras.add(led);
    });

    // White Folding A-Frame Clothes-Airing Rack standing on Deck in front of Living Room window!
    const aFrame = new THREE.Group();
    aFrame.name = 'Deck_WhiteAFrameRack';
    aFrame.position.set(-5.45, 0.0, -3.55);
    const topBar = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 1.55, 8), mats.whiteMetal, 'AFrame_Bar');
    topBar.rotation.x = Math.PI / 2;
    topBar.position.y = 1.48;
    aFrame.add(topBar);
    [-0.75, 0.75].forEach((az, s) => {
      [-1, 1].forEach((legDir, li) => {
        const leg = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 1.54, 8), mats.whiteMetal, `AFrame_Leg_${s}_${li}`);
        leg.position.set(legDir * 0.22, 0.74, az);
        leg.rotation.z = legDir * 0.28;
        aFrame.add(leg);
      });
    });
    deckExtras.add(aFrame);

    // White deck corner bollard at South-East deck edge
    const bollard = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.62, 10), mats.whiteMetal, 'Deck_CornerBollard');
    bollard.position.set(xDeckE - 0.55, 0.31, NORTH.zDeckS - 0.08);
    deckExtras.add(bollard);

    root.add(deckExtras);
  }

  // ==================== 3. POLYCARBONATE GREENHOUSE + COMPOSTERS + WEED-MAT BED (NW GARDEN) ====================
  {
    const gh = new THREE.Group();
    gh.name = 'Garden_Polycarbonate_Greenhouse';
    // 2.50 m (Z) x 3.20 m (X) x 2.35 m tall, positioned in NW corner lawn cleanly clear of Carport & Garage!
    const gx = -10.95, gz = -14.30;
    const gw = 3.20, gd = 2.50, eH = 1.52, rH = 2.32;
    gh.position.set(gx, GARDEN.groundY, gz);

    // Concrete paver slab floor
    const ghFloor = makeMesh(new THREE.BoxGeometry(gw + 0.16, 0.05, gd + 0.16), mats.paver, 'GH_PaverFloor');
    ghFloor.position.y = 0.025;
    ghFloor.castShadow = false;
    gh.add(ghFloor);

    // Translucent polycarbonate side walls & gable ends
    const wallN = makeMesh(new THREE.PlaneGeometry(gw, eH), mats.ghPoly, 'GH_WallN');
    wallN.position.set(0, eH / 2 + 0.04, -gd / 2);
    const wallS = makeMesh(new THREE.PlaneGeometry(gw, eH), mats.ghPoly, 'GH_WallS');
    wallS.position.set(0, eH / 2 + 0.04, gd / 2);
    const wallW = makeMesh(new THREE.PlaneGeometry(gd, eH), mats.ghPoly, 'GH_WallW');
    wallW.rotation.y = Math.PI / 2;
    wallW.position.set(-gw / 2, eH / 2 + 0.04, 0);
    const wallE = makeMesh(new THREE.PlaneGeometry(gd, eH), mats.ghPoly, 'GH_WallE');
    wallE.rotation.y = Math.PI / 2;
    wallE.position.set(gw / 2, eH / 2 + 0.04, 0);
    gh.add(wallN, wallS, wallW, wallE);

    // Translucent polycarbonate triangular gable peak panes on both East & West ends of Greenhouse!
    const ghTriShape = new THREE.Shape();
    ghTriShape.moveTo(-gd / 2, 0);
    ghTriShape.lineTo(gd / 2, 0);
    ghTriShape.lineTo(0, rH - eH);
    ghTriShape.closePath();
    const ghTriGeo = new THREE.ShapeGeometry(ghTriShape);
    ghTriGeo.rotateY(Math.PI / 2);
    [-gw / 2, gw / 2].forEach((gxEnd, gi) => {
      const tri = makeMesh(ghTriGeo, mats.ghPoly, `GH_GableTri_${gi}`);
      tri.position.set(gxEnd, eH + 0.04, 0);
      gh.add(tri);
    });

    // Pitched polycarbonate roof panels
    const gSlopeLen = Math.hypot(gd / 2, rH - eH);
    const gPitch = Math.atan2(rH - eH, gd / 2);
    [-1, 1].forEach((side, i) => {
      const rSheet = makeMesh(new THREE.PlaneGeometry(gw, gSlopeLen), mats.ghPoly, `GH_Roof_${i}`);
      rSheet.rotation.x = -Math.PI / 2 + side * gPitch;
      rSheet.position.set(0, (eH + rH) / 2 + 0.04, side * (gd / 4));
      gh.add(rSheet);
    });

    // Black aluminium structural posts, eaves, ridge & glazing bars
    for (let k = 0; k <= 4; k++) {
      const px = -gw / 2 + (k / 4) * gw;
      [-gd / 2, gd / 2].forEach((pz, s) => {
        const post = makeMesh(new THREE.BoxGeometry(0.045, eH, 0.045), mats.ghFrame, `GH_Post_${k}_${s}`);
        post.position.set(px, eH / 2 + 0.04, pz);
        gh.add(post);
      });
      // Roof rafters
      [-1, 1].forEach((side, s) => {
        const raf = makeMesh(new THREE.BoxGeometry(0.04, 0.04, gSlopeLen), mats.ghFrame, `GH_Raf_${k}_${s}`);
        raf.position.set(px, (eH + rH) / 2 + 0.04, side * (gd / 4));
        raf.rotation.x = side * gPitch;
        gh.add(raf);
      });
    }
    const ridgeBar = makeMesh(new THREE.BoxGeometry(gw + 0.06, 0.055, 0.055), mats.ghFrame, 'GH_RidgeBar');
    ridgeBar.position.set(0, rH + 0.04, 0);
    gh.add(ridgeBar);

    // Interior buckets & garden hose inside the greenhouse (v4_p2 00:21–00:24)
    [[-0.85, 0.22, -0.55], [-0.45, 0.18, -0.68], [0.75, 0.20, 0.45]].forEach(([bx, by, bz], i) => {
      const bkt = makeMesh(new THREE.CylinderGeometry(0.16, 0.13, by * 2, 12), mats.bucketWhite, `GH_Bucket_${i}`);
      bkt.position.set(bx, by + 0.04, bz);
      gh.add(bkt);
    });
    root.add(gh);

    // Black Weed-Mat Vegetable Bed weighted with paving stones + Wire Leaf Compost + Green Plastic Composter!
    const weedMat = makeMesh(new THREE.BoxGeometry(1.65, 0.02, 3.60), mats.weedMatBlack, 'Garden_BlackWeedMatBed');
    weedMat.position.set(-13.30, GARDEN.groundY + 0.015, -13.60);
    weedMat.castShadow = false;
    root.add(weedMat);
    for (let s = 0; s < 8; s++) {
      const st = makeMesh(new THREE.BoxGeometry(0.18, 0.07, 0.18), mats.curbStone, `WeedMat_Stone_${s}`);
      st.position.set(-12.80 - (s % 2) * 0.95, GARDEN.groundY + 0.05, -15.0 + Math.floor(s / 2) * 0.92);
      root.add(st);
    }

    const leafBin = makeMesh(new THREE.BoxGeometry(0.92, 0.78, 0.92), mats.leafMulch, 'Garden_LeafCompostCage');
    leafBin.position.set(-13.35, GARDEN.groundY + 0.39, -11.10);
    root.add(leafBin);

    const greenComp = makeMesh(new THREE.CylinderGeometry(0.38, 0.44, 0.92, 8), mats.compostGreen, 'Garden_GreenComposter');
    greenComp.position.set(-13.35, GARDEN.groundY + 0.46, -10.00);
    root.add(greenComp);
  }

  // ==================== 4. PERIMETER HEDGES, TREES, TRASH BINS, MAILBOX 45 & STREET LAMP ====================
  {
    const hH = 2.00; // Tall 2.0m trimmed green Thuja privacy hedge!
    const hT = 0.72;

    // North tall green hedge (Z = -15.60)
    const hNorth = makeMesh(new THREE.BoxGeometry(GARDEN.xEast - GARDEN.xWest, hH, hT), mats.hedgeGreen, 'Perimeter_Hedge_North');
    hNorth.position.set((GARDEN.xWest + GARDEN.xEast) / 2, GARDEN.groundY + hH / 2, GARDEN.zNorth);
    root.add(hNorth);

    // West tall green hedge (X = -13.00)
    const hWest = makeMesh(new THREE.BoxGeometry(hT, hH, GARDEN.zSouth - GARDEN.zNorth), mats.hedgeGreen, 'Perimeter_Hedge_West');
    hWest.position.set(GARDEN.xWest, GARDEN.groundY + hH / 2, (GARDEN.zNorth + GARDEN.zSouth) / 2);
    root.add(hWest);

    // South tall green hedge (Z = +12.20)
    const hSouth = makeMesh(new THREE.BoxGeometry(GARDEN.xEast - GARDEN.xWest - 0.8, hH, hT), mats.hedgeGreen, 'Perimeter_Hedge_South');
    hSouth.position.set((GARDEN.xWest + GARDEN.xEast) / 2 - 0.4, GARDEN.groundY + hH / 2, GARDEN.zSouth);
    root.add(hSouth);

    // East Front Street Low Reddish-Brown Hedge (v4_p3 00:35–00:37, v4_p4 00:13–00:18!)
    const hEastFront = makeMesh(new THREE.BoxGeometry(0.62, 0.82, 13.80), mats.hedgeRed, 'FrontStreet_ReddishHedge');
    hEastFront.position.set(GARDEN.xEast - 0.42, GARDEN.groundY + 0.41, 5.10);
    root.add(hEastFront);

    // Two Dark-Grey Wheelie Trash Bins ("1" & "2") in Slatted Wooden Rack at NE Driveway corner
    const binGroup = new THREE.Group();
    binGroup.name = 'Driveway_TrashBinEnclosure';
    binGroup.position.set(8.95, GARDEN.groundY, -13.85);
    const bBack = makeMesh(new THREE.BoxGeometry(1.52, 1.08, 0.08), mats.woodRack, 'BinRack_Back');
    bBack.position.set(0, 0.54, -0.40);
    binGroup.add(bBack);
    [-0.76, 0.76].forEach((bx, i) => {
      const side = makeMesh(new THREE.BoxGeometry(0.08, 1.08, 0.82), mats.woodRack, `BinRack_Side_${i}`);
      side.position.set(bx, 0.54, 0);
      binGroup.add(side);
    });
    [-0.36, 0.36].forEach((bx, i) => {
      const bin = makeMesh(new THREE.BoxGeometry(0.54, 0.96, 0.62), mats.binGrey, `WheelieBin_${i + 1}`);
      bin.position.set(bx, 0.48, 0);
      binGroup.add(bin);
    });
    root.add(binGroup);

    // Dark-Grey Swedish Freestanding Parcel Mailbox ("45") + Galvanized Street Lamp Pole (cal_east_north.jpg!)
    const mailbox = makeMesh(new THREE.BoxGeometry(0.34, 1.06, 0.42), mats.binGrey, 'Front_ParcelMailbox_45');
    mailbox.position.set(9.45, GARDEN.groundY + 0.53, -2.05);
    root.add(mailbox);

    const lampPole = makeMesh(new THREE.CylinderGeometry(0.045, 0.068, 5.40, 12), mats.galvPole, 'Street_LampPole');
    lampPole.position.set(9.82, GARDEN.groundY + 2.70, -1.55);
    root.add(lampPole);
    const lampArm = makeMesh(new THREE.BoxGeometry(0.68, 0.08, 0.16), mats.galvPole, 'Street_LampHead');
    lampArm.position.set(10.10, GARDEN.groundY + 5.38, -1.55);
    root.add(lampArm);

    // Round Evergreen Ornamental Shrub Island on East Front Lawn + Porch Shrubs (cal_east_south.jpg!)
    const island = makeMesh(new THREE.CylinderGeometry(1.18, 1.24, 0.08, 22), mats.leafMulch, 'FrontLawn_ShrubBed');
    island.position.set(7.35, GARDEN.groundY + 0.04, 1.35);
    island.castShadow = false;
    root.add(island);
    const bushBig = makeMesh(new THREE.DodecahedronGeometry(0.68, 1), mats.shrubGreen, 'FrontLawn_RoundBush');
    bushBig.scale.set(1.05, 0.85, 1.05);
    bushBig.position.set(7.45, GARDEN.groundY + 0.55, 1.05);
    root.add(bushBig);
    const bushKitchen = makeMesh(new THREE.DodecahedronGeometry(0.52, 1), mats.shrubGreen, 'Kitchen_CornerBush');
    bushKitchen.position.set(5.15, GARDEN.groundY + 0.40, -7.30);
    root.add(bushKitchen);

    // Large Mature Deciduous Winter Tree (South Lawn) + Two Pruned Backyard Fruit Trees (SW Lawn)
    root.add(createWinterTree({ x: 1.55, z: 10.10, height: 5.5, spread: 2.7, trunkR: 0.16, barkMat: mats.bark, name: 'SouthLawn_BigDeciduousTree' }));
    root.add(createWinterTree({ x: -9.90, z: 8.20, height: 2.4, spread: 1.7, trunkR: 0.11, barkMat: mats.bark, name: 'WestLawn_FruitTree_1' }));
    root.add(createWinterTree({ x: -11.30, z: 3.60, height: 2.1, spread: 1.4, trunkR: 0.09, barkMat: mats.bark, name: 'WestLawn_FruitTree_2' }));
  }

  // ==================== 5. EXACT-SCALE CALIBRATION VEHICLES ON DRIVEWAY ====================
  // Red Hyundai IONIQ 6 (4.855 m) parked nose-in right before Garage Door (Z = -11.10)!
  root.add(createHyundaiIoniq6(4.05, -11.10, Math.PI, mats));
  // White Citroën C3 (3.996 m) parked in front of Kitchen & Porch #45 (clean clearance from porch!)
  root.add(createCitroenC3(7.95, -5.85, Math.PI + 0.10, mats));

  return { root };
}
