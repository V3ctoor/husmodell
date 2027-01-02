import * as THREE from 'three';
import {
  createYellowSidingTexture,
  createConcreteRoofTileTexture,
  createCorrugatedRoofTexture,
  createSolarPanelTexture,
  createConcretePaverTexture,
  createHouseNumber45Texture,
  createWoodGrainTexture,
} from './textures.js';
import { HOUSE } from './mainFloorBuilder.js';
import { NORTH } from './northWingBuilder.js';
import { remapRoomGroup } from './roomRemapper.js';

// Photogrammetry + LiDAR + User Tape-Measure Calibrated Exterior & Garage Constants (meters!)
// Outer walls: 25 cm; E/W roof eaves: 49 cm; N/S gable overhang: 39 cm; Garage overhang: 38 cm!
export const EXTERIOR = {
  xHouseW: HOUSE.xMin - HOUSE.extT, // -4.83
  xHouseE: HOUSE.xMax + HOUSE.extT, // +4.53 (Main house exterior width = 9.36 m!)
  zHouseN: NORTH.zKitN - HOUSE.extT, // -8.06
  zHouseS: HOUSE.zMax + HOUSE.extT, // +7.56 (Main house exterior length = 15.62 m!)
  ridgeX: -0.15,                    // Centered on Main House (-4.83 + 4.53)/2 = -0.15 (matches LiDAR -0.148 m!)
  eaveY: 2.58,                      // Main house wall-plate eave height (above 2.40 m ceiling)
  ridgeY: 4.86,                     // Exact 26.0-deg LiDAR gable pitch (5.00 m tile peak = 5.35 m above -0.35 m lawn!)
  eaveOverhang: 0.49,               // User-measured exact side eave overhang excl. gutter (49 cm!)
  gableOverhang: 0.39,              // User-measured exact N/S gable overhang excl. gutter (39 cm -> 16.40 m roof!)
  garageOverhang: 0.38,             // User-measured exact garage roof overhang excl. gutter (38 cm!)
  xGarE: NORTH.xUtilE + HOUSE.extT, // +0.80 (flush with Utility East exterior wall!)
  xGarW: NORTH.xUtilW - HOUSE.extT, // -6.50 (flush with Utility West exterior wall -> 7.30 m outer / 6.80 m inner!)
  zGarS: NORTH.zUtilN,              // -9.86 (shared 12 cm partition wall with Utility Corridor -> inner Garage face -9.98)
  zGarN: -13.70,                    // North exterior wall of Garage (3.47 m inner depth; roof North edge -14.00 matches LiDAR -13.96!)
  xCarportW: NORTH.xSunW,           // -9.88 (flush with Sunroom & Wooden Deck West edge!)
  zCarportN: -12.10,                // North edge of Covered Firewood Carport (roof North edge -12.48 matches LiDAR -12.61!)
  porchZ0: -4.14,                   // Front Porch #45 North edge (centered on Entry Door Z = -2.94!)
  porchZ1: -1.74,                   // Front Porch #45 South edge (2.40 m wide)
  porchX1: 5.88,                    // Front Porch #45 East front edge (1.35 m deep, matches LiDAR +5.84 m!)
};

function makeMesh(geo, mat, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Helper: thin exterior cladding skin with rectangular window/door cutouts
function buildSidingSkin({
  axis, fixedPos, start, end, yBottom = 0.14, yTop = 2.52, thickness = 0.018, openings = [], material, namePrefix,
}) {
  const g = new THREE.Group();
  g.name = namePrefix;
  const sorted = [...openings].sort((a, b) => a.s0 - b.s0);
  let cur = start;
  let idx = 0;

  function addPatch(s0, s1, y0, y1, tag) {
    const len = s1 - s0;
    const h = y1 - y0;
    if (len < 0.01 || h < 0.01) return;
    const geo = axis === 'x'
      ? new THREE.BoxGeometry(len, h, thickness)
      : new THREE.BoxGeometry(thickness, h, len);
    const uv = geo.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * (len / 2.6), uv.getY(i) * (h / 2.4));
    }
    uv.needsUpdate = true;
    const m = makeMesh(geo, material, `${namePrefix}_${tag}`);
    if (axis === 'x') m.position.set((s0 + s1) / 2, (y0 + y1) / 2, fixedPos);
    else m.position.set(fixedPos, (y0 + y1) / 2, (s0 + s1) / 2);
    g.add(m);
  }

  for (const op of sorted) {
    if (op.s0 > cur) addPatch(cur, op.s0, yBottom, yTop, `S${idx++}`);
    if (op.y0 > yBottom + 0.01) addPatch(op.s0, op.s1, yBottom, op.y0, `B${idx++}`);
    if (op.y1 < yTop - 0.01) addPatch(op.s0, op.s1, op.y1, yTop, `T${idx++}`);
    cur = Math.max(cur, op.s1);
  }
  if (cur < end) addPatch(cur, end, yBottom, yTop, `S${idx++}`);
  return g;
}

// Crisp white Swedish exterior window trim surround + dark drip sill, outer sash trim & optional grey awning cassette
// (Inner mid-wall unified muntins & single glass pane live in mainFloorBuilder/northWingBuilder to eliminate double mullions!)
function addExteriorWindowDetail(parent, {
  axis, fixedPos, outDir = 1, s0, s1, y0, y1,
  twinBay = false, hasAwning = false, hasCross = false,
  whiteMat, darkMat, sillMat, awningMat, glassMat = null, name,
}) {
  const tw = 0.088;
  const td = 0.036;
  const span = s1 - s0;
  const h = y1 - y0;
  const midS = (s0 + s1) / 2;
  const midY = (y0 + y1) / 2;
  const trimPos = fixedPos + outDir * 0.014;

  const make = (dx, dy, dz, x, y, z, mat, suf) => {
    const m = makeMesh(new THREE.BoxGeometry(dx, dy, dz), mat, `${name}_${suf}`);
    m.position.set(x, y, z);
    parent.add(m);
  };

  if (axis === 'z') {
    // Crisp white Swedish exterior casing (foder)
    make(td, tw, span + tw * 2, trimPos, y1 + tw / 2, midS, whiteMat, 'Top');
    make(td, tw, span + tw * 2, trimPos, y0 - tw / 2, midS, whiteMat, 'Bot');
    make(td, h, tw, trimPos, midY, s0 - tw / 2, whiteMat, 'L');
    make(td, h, tw, trimPos, midY, s1 + tw / 2, whiteMat, 'R');

    // Angled dark-charcoal metal exterior drip sill (fönsterbleck)
    const sill = makeMesh(new THREE.BoxGeometry(0.068, 0.022, span + 0.06), sillMat, `${name}_DripSill`);
    sill.position.set(trimPos + outDir * 0.022, y0 - 0.008, midS);
    sill.rotation.z = -outDir * 0.14;
    parent.add(sill);

    // Bold dark-brown exterior sash perimeter + 2x2 muntins (spröjs) + reflective dark exterior glass
    const sashX = fixedPos - outDir * 0.012;
    const sw = 0.048;
    const bays = twinBay
      ? [[s0, midS - 0.042], [midS + 0.042, s1]]
      : [[s0, s1]];

    if (twinBay) {
      // Crisp white vertical center mullion dividing twin-bay Kitchen & Living panoramic windows!
      make(0.065, h + 0.02, 0.084, fixedPos + outDir * 0.004, midY, midS, whiteMat, 'CenterMullion');
    }

    bays.forEach(([b0, b1], bi) => {
      const bSpan = b1 - b0;
      const bMid = (b0 + b1) / 2;
      make(0.042, sw, bSpan, sashX, y1 - sw / 2, bMid, darkMat, `SashT_${bi}`);
      make(0.042, sw, bSpan, sashX, y0 + sw / 2, bMid, darkMat, `SashB_${bi}`);
      make(0.042, h, sw, sashX, midY, b0 + sw / 2, darkMat, `SashL_${bi}`);
      make(0.042, h, sw, sashX, midY, b1 - sw / 2, darkMat, `SashR_${bi}`);
      if (hasCross) {
        make(0.036, 0.028, bSpan - sw * 1.5, sashX + outDir * 0.006, midY, bMid, darkMat, `MuntH_${bi}`);
        make(0.036, h - sw * 1.5, 0.028, sashX + outDir * 0.006, midY, bMid, darkMat, `MuntV_${bi}`);
      }
      if (glassMat) {
        const gl = makeMesh(new THREE.PlaneGeometry(bSpan - sw * 1.6, h - sw * 1.6), glassMat, `${name}_ExtGlass_${bi}`);
        gl.rotation.y = outDir > 0 ? Math.PI / 2 : -Math.PI / 2;
        gl.position.set(sashX - outDir * 0.004, midY, bMid);
        gl.castShadow = false;
        parent.add(gl);
      }
    });

    // Optional silver-grey hooded retractable window awning cassette (markis — ext_03, ext_06, ext_07, gar_19!)
    if (hasAwning && awningMat) {
      const awW = span + tw * 2 + 0.08;
      make(0.115, 0.095, awW, trimPos + outDir * 0.055, y1 + tw + 0.015, midS, awningMat, 'AwningBox');
      const hood = makeMesh(new THREE.BoxGeometry(0.14, 0.022, awW + 0.03), awningMat, `${name}_AwningHood`);
      hood.position.set(trimPos + outDir * 0.068, y1 + tw + 0.065, midS);
      hood.rotation.z = -outDir * 0.16;
      parent.add(hood);
    }
  } else {
    make(span + tw * 2, tw, td, midS, y1 + tw / 2, trimPos, whiteMat, 'Top');
    make(span + tw * 2, tw, td, midS, y0 - tw / 2, trimPos, whiteMat, 'Bot');
    make(tw, h, td, s0 - tw / 2, midY, trimPos, whiteMat, 'L');
    make(tw, h, td, s1 + tw / 2, midY, trimPos, whiteMat, 'R');
  }
}

// Legacy thin exterior window trim wrapper (used on Garage small frosted windows)
function addExteriorWindowTrim(parent, { axis, fixedPos, s0, s1, y0, y1, mat, name }) {
  const tw = 0.085;
  const td = 0.036;
  const span = s1 - s0;
  const h = y1 - y0;
  const midS = (s0 + s1) / 2;
  const midY = (y0 + y1) / 2;
  const make = (dx, dy, dz, x, y, z, suf) => {
    const m = makeMesh(new THREE.BoxGeometry(dx, dy, dz), mat, `${name}_${suf}`);
    m.position.set(x, y, z);
    parent.add(m);
  };
  if (axis === 'z') {
    make(td, tw, span + tw * 2, fixedPos, y1 + tw / 2, midS, 'Top');
    make(td, tw, span + tw * 2, fixedPos, y0 - tw / 2, midS, 'Bot');
    make(td, h, tw, fixedPos, midY, s0 - tw / 2, 'L');
    make(td, h, tw, fixedPos, midY, s1 + tw / 2, 'R');
  } else {
    make(span + tw * 2, tw, td, midS, y1 + tw / 2, fixedPos, 'Top');
    make(span + tw * 2, tw, td, midS, y0 - tw / 2, fixedPos, 'Bot');
    make(tw, h, td, s0 - tw / 2, midY, fixedPos, 'L');
    make(tw, h, td, s1 + tw / 2, midY, fixedPos, 'R');
  }
}

// Authentic Swedish S-bend gooseneck black downspout (stuprör) with white PVC ground drain sleeve (cal_south_gable, ext_03, ext_06!)
function addGooseneckDownspout(parent, { xWall, zPos, outDir = 1, eaveOut = 0.44, gutterY = 2.34, blackMat, whitePvcMat, name }) {
  const xGutter = xWall + outDir * eaveOut;
  const xPipe = xWall + outDir * 0.075;
  const kneeY = gutterY - 0.34;
  // Upper gooseneck angled pipe connecting outer gutter down-and-in to wall corner
  const dx = xPipe - xGutter;
  const dy = kneeY - gutterY;
  const neckLen = Math.hypot(dx, dy);
  const neck = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, neckLen, 10), blackMat, `${name}_Gooseneck`);
  neck.position.set((xGutter + xPipe) / 2, (gutterY + kneeY) / 2, zPos);
  neck.rotation.z = Math.atan2(dx, -dy);
  parent.add(neck);

  // Main vertical black steel downspout pipe hugging corner board down to -0.14 m siding line
  const pipeBotY = -0.12;
  const pipeH = kneeY - pipeBotY;
  const vert = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, pipeH, 10), blackMat, `${name}_VertPipe`);
  vert.position.set(xPipe, pipeBotY + pipeH / 2, zPos);
  parent.add(vert);

  // Wall bracket clamps
  [0.72, 1.58].forEach((cy, ci) => {
    const cl = makeMesh(new THREE.BoxGeometry(0.09, 0.025, 0.08), blackMat, `${name}_Clamp_${ci}`);
    cl.position.set(xWall + outDir * 0.045, cy, zPos);
    parent.add(cl);
  });

  // White PVC ground stormwater sleeve embedding deep into -0.35 m sloped lawn/gravel plinth
  const pvc = makeMesh(new THREE.CylinderGeometry(0.044, 0.044, 0.44, 12), whitePvcMat, `${name}_GroundPVC`);
  pvc.position.set(xPipe, -0.32, zPos);
  parent.add(pvc);
}

// Open weathered-brown crisscross diamond-lattice wooden climbing trellis (ext_04_south_gable_trellis.jpg!)
function createDiamondTrellis({ width = 1.06, height = 1.66, frameMat, latticeMat, name }) {
  const g = new THREE.Group();
  g.name = name;
  const fw = 0.052, fd = 0.038;
  // Outer rectangular perimeter frame
  const top = makeMesh(new THREE.BoxGeometry(width, fw, fd), frameMat, `${name}_Top`);
  top.position.y = height / 2 - fw / 2;
  const bot = makeMesh(new THREE.BoxGeometry(width, fw, fd), frameMat, `${name}_Bot`);
  bot.position.y = -height / 2 + fw / 2;
  const left = makeMesh(new THREE.BoxGeometry(fw, height - fw * 2, fd), frameMat, `${name}_L`);
  left.position.x = -width / 2 + fw / 2;
  const right = makeMesh(new THREE.BoxGeometry(fw, height - fw * 2, fd), frameMat, `${name}_R`);
  right.position.x = width / 2 - fw / 2;
  g.add(top, bot, left, right);

  // Inner open crisscross 45-deg diamond lattice slats clipped cleanly to inner opening!
  const iw = width / 2 - fw;
  const ih = height / 2 - fw;
  const step = 0.19;
  [-1, 1].forEach((dir, di) => {
    for (let c = -1.25; c <= 1.25; c += step) {
      // Line: y = dir * x + c, intersect with box [-iw, iw] x [-ih, ih]
      const xMin = Math.max(-iw, dir > 0 ? (-ih - c) : (c - ih));
      const xMax = Math.min(iw, dir > 0 ? (ih - c) : (c + ih));
      if (xMax - xMin < 0.05) continue;
      const y1 = dir * xMin + c;
      const y2 = dir * xMax + c;
      const len = Math.hypot(xMax - xMin, y2 - y1);
      const slat = makeMesh(new THREE.BoxGeometry(len, 0.022, 0.014), latticeMat, `${name}_Slat_${di}_${Math.round((c + 2) * 100)}`);
      slat.position.set((xMin + xMax) / 2, (y1 + y2) / 2, di === 0 ? -0.005 : 0.005);
      slat.rotation.z = dir > 0 ? Math.PI / 4 : -Math.PI / 4;
      g.add(slat);
    }
  });
  return g;
}

// Sculpted 3D Charcoal-Black "45" House Numerals directly on Yellow Porch Pediment Siding (gar_19, cal_east_porch!)
function createSculptedNumerals45(mat) {
  const g = new THREE.Group();
  g.name = 'HouseNumber_45_3D';
  const t = 0.018; // extrusion depth outward along +X
  const s = 0.026; // stroke width
  const addBar = (dy, dz, y, z, rotX = 0, tag = '') => {
    const m = makeMesh(new THREE.BoxGeometry(t, dy, dz), mat, `Num45_${tag}`);
    m.position.set(0, y, z);
    m.rotation.x = rotX;
    g.add(m);
  };
  // Digit "4" centered around z = +0.12 (North/left when viewed facing West from street!)
  // Remember: looking at East porch pediment (+X outward), left = +Z (South) and right = -Z (North)!
  // Let's verify: standing at X = +12 looking toward X = +5.86 (-X):
  //   Your RIGHT is -Z (North, toward Kitchen/Garage), your LEFT is +Z (South, toward Dining/Bed 1)!
  //   So "4" is on the LEFT (+Z = +0.11), "5" is on the RIGHT (-Z = -0.11)!
  const z4 = 0.115;
  addBar(0.24, s, 0.00, z4 - 0.045, 0, '4_vert');
  addBar(s, 0.15, -0.025, z4 + 0.005, 0, '4_horiz');
  addBar(0.165, s, 0.042, z4 + 0.008, -0.58, '4_diag');

  // Digit "5" centered around z = -0.115 (right when viewed from street!)
  const z5 = -0.115;
  addBar(s, 0.135, 0.105, z5, 0, '5_top');
  addBar(0.11, s, 0.055, z5 + 0.056, 0, '5_ul');
  addBar(s, 0.13, 0.005, z5, 0, '5_mid');
  addBar(0.115, s, -0.052, z5 - 0.055, 0, '5_lr');
  addBar(s, 0.135, -0.105, z5, 0, '5_bot');
  return g;
}

// Sculpted Traditional Swedish Scalloped Porch Baluster (hourglass cutout silhouette — cal_east_porch, ext_10!)
function createScallopedBalusterGeo() {
  const sh = new THREE.Shape();
  // Height 0.62 m (-0.31 .. +0.31), max width 0.095 m
  sh.moveTo(-0.048, -0.31);
  sh.lineTo(0.048, -0.31);
  sh.lineTo(0.048, -0.16);
  sh.lineTo(0.024, -0.09);
  sh.lineTo(0.046, 0.00);
  sh.lineTo(0.024, 0.09);
  sh.lineTo(0.048, 0.16);
  sh.lineTo(0.048, 0.31);
  sh.lineTo(-0.048, 0.31);
  sh.lineTo(-0.048, 0.16);
  sh.lineTo(-0.024, 0.09);
  sh.lineTo(-0.046, 0.00);
  sh.lineTo(-0.024, -0.09);
  sh.lineTo(-0.048, -0.16);
  sh.closePath();
  const geo = new THREE.ExtrudeGeometry(sh, { depth: 0.024, bevelEnabled: false });
  geo.translate(0, 0, -0.012);
  return geo;
}

export function buildExteriorRoofAndGarage({ includeLights = true } = {}) {
  const root = new THREE.Group();
  root.name = 'Exterior_Roof_Garage_And_Porch';

  // ==================== MATERIALS ====================
  const sidingTex = createYellowSidingTexture();
  const roofTileTex = createConcreteRoofTileTexture();
  const corrugatedTex = createCorrugatedRoofTexture();
  const solarTex = createSolarPanelTexture();
  const paverTex = createConcretePaverTexture();
  const num45Tex = createHouseNumber45Texture();
  const darkWoodTex = createWoodGrainTexture(68, 46, 30, 580);
  const deckWoodTex = createWoodGrainTexture(168, 138, 102, 590);
  const stepWoodTex = createWoodGrainTexture(118, 70, 38, 595);
  const trellisWoodTex = createWoodGrainTexture(102, 88, 72, 602);

  const mats = {
    yellowSiding: new THREE.MeshStandardMaterial({ name: 'Swedish_YellowSiding', map: sidingTex, roughness: 0.78 }),
    yellowTrim: new THREE.MeshStandardMaterial({ name: 'Swedish_YellowTrim', color: 0xe0ce82, roughness: 0.76 }),
    roofTile: new THREE.MeshStandardMaterial({ name: 'Black_ConcreteRoofTiles', map: roofTileTex, roughness: 0.55, metalness: 0.08 }),
    corrugatedRoof: new THREE.MeshStandardMaterial({ name: 'Garage_BlackMetalRoof', map: corrugatedTex, roughness: 0.42, metalness: 0.32 }),
    solarPanel: new THREE.MeshStandardMaterial({ name: 'Solar_MonocrystallinePanel', map: solarTex, roughness: 0.16, metalness: 0.42 }),
    whiteTrim: new THREE.MeshStandardMaterial({ name: 'Exterior_WhiteTrim', color: 0xf4f4f0, roughness: 0.48 }),
    awningSilver: new THREE.MeshStandardMaterial({ name: 'Exterior_AwningSilverGrey', color: 0x9fa4aa, roughness: 0.42, metalness: 0.55 }),
    windowSashDark: new THREE.MeshStandardMaterial({ name: 'Exterior_WindowSashDark', color: 0x261f1b, roughness: 0.48 }),
    extWindowGlass: new THREE.MeshStandardMaterial({ name: 'Exterior_ReflectiveWindowGlass', color: 0x1a2836, roughness: 0.06, metalness: 0.32, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    concretePlinth: new THREE.MeshStandardMaterial({ name: 'Foundation_ConcretePlinth', color: 0x9fa19c, roughness: 0.9 }),
    concreteFloor: new THREE.MeshStandardMaterial({ name: 'Garage_ConcreteSlab', color: 0x8d8c86, roughness: 0.88 }),
    paverFloor: new THREE.MeshStandardMaterial({ name: 'Carport_ConcretePavers', map: paverTex, roughness: 0.85 }),
    blackGutter: new THREE.MeshStandardMaterial({ name: 'Exterior_BlackMetal', color: 0x1d2025, roughness: 0.38, metalness: 0.65 }),
    darkWoodDoor: new THREE.MeshStandardMaterial({ name: 'Garage_DarkBrownDoor', map: darkWoodTex, roughness: 0.58 }),
    trellisWood: new THREE.MeshStandardMaterial({ name: 'South_WeatheredTrellisWood', map: trellisWoodTex, roughness: 0.84 }),
    porchWood: new THREE.MeshStandardMaterial({ name: 'Porch_WeatheredCedarDeck', map: deckWoodTex, roughness: 0.72 }),
    porchStepWood: new THREE.MeshStandardMaterial({ name: 'Porch_OiledMahoganySteps', map: stepWoodTex, roughness: 0.56 }),
    num45: new THREE.MeshStandardMaterial({ name: 'Porch_HouseNumber45', map: num45Tex, roughness: 0.65 }),
    wallOffWhite: new THREE.MeshStandardMaterial({ name: 'Garage_InteriorWall', color: 0xe6e4dc, roughness: 0.88 }),
    firewood: new THREE.MeshStandardMaterial({ name: 'Carport_Firewood', color: 0xba8d58, roughness: 0.88 }),
    glassFrosted: new THREE.MeshStandardMaterial({ name: 'Garage_FrostedWindow', color: 0xd4e2ec, roughness: 0.32, transparent: true, opacity: 0.56, depthWrite: false, side: THREE.DoubleSide }),
    skylightGlass: new THREE.MeshStandardMaterial({ name: 'Exterior_VeluxGlass', color: 0x627c98, roughness: 0.12, metalness: 0.45 }),
    greenBarrel: new THREE.MeshStandardMaterial({ name: 'RainBarrel_Green', color: 0x2c8a66, roughness: 0.42 }),
    sledPink: new THREE.MeshStandardMaterial({ name: 'Sled_Pink', color: 0xd8326e, roughness: 0.32 }),
    sledTurquoise: new THREE.MeshStandardMaterial({ name: 'Sled_Turquoise', color: 0x2896a8, roughness: 0.35 }),
    sledBlue: new THREE.MeshStandardMaterial({ name: 'Sled_Blue', color: 0x1a56c8, roughness: 0.32 }),
    basketGrey: new THREE.MeshStandardMaterial({ name: 'Porch_WovenBasket', color: 0x7a7672, roughness: 0.88 }),
    pineGreen: new THREE.MeshStandardMaterial({ name: 'Porch_EvergreenSprigs', color: 0x2c5628, roughness: 0.9 }),
    berryRed: new THREE.MeshStandardMaterial({ name: 'Porch_WinterBerries', color: 0xc22026, roughness: 0.45 }),
    ledGreen: new THREE.MeshStandardMaterial({ name: 'Inverter_GreenLED', color: 0x2ee868, emissive: 0x20d658, emissiveIntensity: 2.2 }),
    ledBlue: new THREE.MeshStandardMaterial({ name: 'Battery_BlueLED', color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 2.2 }),
    yellowCardboard: new THREE.MeshStandardMaterial({ name: 'Garage_CardboardBox', color: 0xb58d58, roughness: 0.86 }),
    karcherYellow: new THREE.MeshStandardMaterial({ name: 'Garage_KarcherYellow', color: 0xefc620, roughness: 0.38 }),
    chrome: new THREE.MeshStandardMaterial({ name: 'Garage_Chrome', color: 0xd2d6dc, roughness: 0.25, metalness: 0.82 }),
    blueTarp: new THREE.MeshStandardMaterial({ name: 'Carport_BlueTarp', color: 0x2052a6, roughness: 0.6 }),
    warmBulb: new THREE.MeshStandardMaterial({ name: 'Exterior_SconceBulb', color: 0xfff4d8, emissive: 0xffdf99, emissiveIntensity: 0.9 }),
  };

  // Dedicated toggleable groups so Roof & Exterior Facades work seamlessly in Cutaway vs Full Exterior!
  const fullRoofGroup = new THREE.Group();
  fullRoofGroup.name = 'Full_House_Exterior_Roof';
  root.add(fullRoofGroup);
  const extDoors = [];

  const exteriorFacades = { east: null, west: null, south: null, north: null };
  const facadesGroup = new THREE.Group();
  facadesGroup.name = 'MainHouse_YellowSiding_Facades';
  root.add(facadesGroup);

  const porchGroup = new THREE.Group();
  porchGroup.name = 'Front_Porch_45';
  root.add(porchGroup);

  const garageGroup = new THREE.Group();
  garageGroup.name = 'Attached_Garage';
  root.add(garageGroup);

  const garageRoofGroup = new THREE.Group();
  garageRoofGroup.name = 'Garage_And_Carport_Roof';
  root.add(garageRoofGroup);

  const carportGroup = new THREE.Group();
  carportGroup.name = 'Covered_Firewood_Carport';
  root.add(carportGroup);

  // ==================== 1. MAIN HOUSE BUTTER-YELLOW EXTERIOR SIDING, PLINTH & TRIM ====================
  // 1a. East Front Facade (X = +4.51)
  {
    const g = new THREE.Group();
    g.name = 'Facade_East_Yellow';
    const xE = EXTERIOR.xHouseE + 0.01;
    // Deep grey concrete crawlspace foundation plinth (-0.52 .. -0.08 m) + crawlspace vent grilles!
    const plinth = makeMesh(new THREE.BoxGeometry(0.06, 0.44, EXTERIOR.zHouseS - EXTERIOR.zHouseN), mats.concretePlinth, 'Plinth_East');
    plinth.position.set(xE, -0.30, (EXTERIOR.zHouseN + EXTERIOR.zHouseS) / 2);
    g.add(plinth);
    [5.65, 2.06, -5.85].forEach((vz, vi) => {
      const vent = makeMesh(new THREE.BoxGeometry(0.018, 0.11, 0.20), mats.awningSilver, `Plinth_VentE_${vi}`);
      vent.position.set(xE + 0.03, -0.22, vz);
      g.add(vent);
    });

    const eastOps = [
      { s0: -6.71, s1: -5.31, y0: 0.82, y1: 2.06, twinBay: true, hasAwning: true },   // Kitchen Twin-Bay Window + Awning
      { s0: -3.44, s1: -2.44, y0: -0.01, y1: 2.08 },                                   // Front Entry Door
      { s0: -0.58, s1: 0.26, y0: 0.88, y1: 2.04, twinBay: false, hasAwning: false },   // Main Bath Window
      { s0: 1.82, s1: 3.06, y0: 0.82, y1: 2.06, twinBay: false, hasAwning: false },    // Dining Hall Window
      { s0: 4.82, s1: 5.92, y0: 0.82, y1: 2.06, twinBay: false, hasAwning: true },     // Bedroom 1 Window + Awning
    ];
    g.add(buildSidingSkin({
      axis: 'z', fixedPos: xE, start: EXTERIOR.zHouseN, end: EXTERIOR.zHouseS,
      yBottom: -0.10, yTop: EXTERIOR.eaveY, openings: eastOps, material: mats.yellowSiding, namePrefix: 'Siding_East',
    }));

    // Crisp white Swedish window casings, dark drip sills, outer sash frames, twin Kitchen mullion & awnings!
    // (Single unified muntins & transparent glass live mid-wall in mainFloorBuilder/northWingBuilder — zero duplicate mullions!)
    eastOps.filter((o) => o.y0 > 0.1).forEach((o, i) => {
      addExteriorWindowDetail(g, {
        axis: 'z', fixedPos: xE, outDir: 1, ...o,
        hasCross: false, glassMat: null,
        whiteMat: mats.whiteTrim, darkMat: mats.windowSashDark, sillMat: mats.blackGutter,
        awningMat: mats.awningSilver, name: `ExtWin_E_${i}`,
      });
    });

    // Crisp white corner boards & authentic gooseneck black downspouts with white PVC ground sleeves
    [EXTERIOR.zHouseN + 0.06, EXTERIOR.zHouseS - 0.06].forEach((cz, i) => {
      const cb = makeMesh(new THREE.BoxGeometry(0.05, EXTERIOR.eaveY + 0.10, 0.14), mats.whiteTrim, `CornerBoard_E_${i}`);
      cb.position.set(xE + 0.015, (EXTERIOR.eaveY - 0.10) / 2, cz);
      g.add(cb);
      addGooseneckDownspout(g, {
        xWall: xE, zPos: cz + (i === 0 ? 0.12 : -0.12), outDir: 1, eaveOut: EXTERIOR.eaveOverhang, gutterY: 2.34,
        blackMat: mats.blackGutter, whitePvcMat: mats.whiteTrim, name: `Downspout_E_${i}`,
      });
    });

    // Upgraded Outdoor White Heat-Pump Condenser Unit sitting solidly on -0.35 m East gravel pad!
    const hpZ = 0.88;
    const hpBaseY = -0.35;
    const hp = makeMesh(new THREE.BoxGeometry(0.32, 0.56, 0.78), mats.whiteTrim, 'Exterior_HeatPump_Condenser');
    hp.position.set(xE + 0.22, hpBaseY + 0.34, hpZ);
    g.add(hp);
    [-0.24, 0.24].forEach((fz, fi) => {
      const foot = makeMesh(new THREE.BoxGeometry(0.36, 0.06, 0.09), mats.blackGutter, `HeatPump_Foot_${fi}`);
      foot.position.set(xE + 0.22, hpBaseY + 0.03, hpZ + fz);
      g.add(foot);
    });
    const hpFanBg = makeMesh(new THREE.CylinderGeometry(0.21, 0.21, 0.02, 20), mats.blackGutter, 'HeatPump_FanRecess');
    hpFanBg.rotation.z = Math.PI / 2;
    hpFanBg.position.set(xE + 0.382, hpBaseY + 0.34, hpZ + 0.12);
    g.add(hpFanBg);
    const hpFanRing = makeMesh(new THREE.TorusGeometry(0.20, 0.012, 8, 20), mats.awningSilver, 'HeatPump_FanGrilleRing');
    hpFanRing.rotation.y = Math.PI / 2;
    hpFanRing.position.set(xE + 0.394, hpBaseY + 0.34, hpZ + 0.12);
    g.add(hpFanRing);
    const hpConduit = makeMesh(new THREE.BoxGeometry(0.08, 0.07, 0.38), mats.whiteTrim, 'HeatPump_RefrigerantTrunk');
    hpConduit.position.set(xE + 0.06, hpBaseY + 0.22, hpZ - 0.54);
    g.add(hpConduit);

    exteriorFacades.east = g;
    facadesGroup.add(g);
  }

  // 1b. West Backyard Facade (X = -3.91)
  {
    const g = new THREE.Group();
    g.name = 'Facade_West_Yellow';
    const xW = EXTERIOR.xHouseW - 0.01;
    const plinth = makeMesh(new THREE.BoxGeometry(0.06, 0.44, EXTERIOR.zHouseS - EXTERIOR.zHouseN), mats.concretePlinth, 'Plinth_West');
    plinth.position.set(xW, -0.30, (EXTERIOR.zHouseN + EXTERIOR.zHouseS) / 2);
    g.add(plinth);

    const westOps = [
      { s0: -7.11, s1: -6.16, y0: 0.88, y1: 2.02 }, // Blue Laundry Window (inside Sunroom)
      { s0: -3.82, s1: -2.97, y0: -0.01, y1: 2.06 }, // Living Room Glass Patio Door
      { s0: -2.90, s1: -0.54, y0: 0.78, y1: 2.06 }, // Living Room 2-Bay Square Panoramic Windows
      { s0: 1.52, s1: 2.87, y0: 0.82, y1: 2.06 },   // Teen Bedroom Window
      { s0: 4.78, s1: 6.13, y0: 0.82, y1: 2.06 },   // Master Bedroom Window
    ];
    g.add(buildSidingSkin({
      axis: 'z', fixedPos: xW, start: EXTERIOR.zHouseN, end: EXTERIOR.zHouseS,
      yBottom: -0.10, yTop: EXTERIOR.eaveY, openings: westOps, material: mats.yellowSiding, namePrefix: 'Siding_West',
    }));

    // Crisp white casing around Living Room Patio Door
    addExteriorWindowTrim(g, {
      axis: 'z', fixedPos: xW - 0.015, s0: -3.82, s1: -2.97, y0: 0.02, y1: 2.06,
      mat: mats.whiteTrim, name: 'ExtPatioTrim_W',
    });

    // Detailed exterior white casings, dark drip sills, outer sash trims, twin Living panoramic mullion & silver awnings on Teen/Master
    [
      { s0: -2.90, s1: -0.54, y0: 0.78, y1: 2.06, twinBay: true, hasAwning: false },
      { s0: 1.52, s1: 2.87, y0: 0.82, y1: 2.06, twinBay: false, hasAwning: true },
      { s0: 4.78, s1: 6.13, y0: 0.82, y1: 2.06, twinBay: false, hasAwning: true },
    ].forEach((o, i) => {
      addExteriorWindowDetail(g, {
        axis: 'z', fixedPos: xW, outDir: -1, ...o,
        hasCross: false, glassMat: null,
        whiteMat: mats.whiteTrim, darkMat: mats.windowSashDark, sillMat: mats.blackGutter,
        awningMat: mats.awningSilver, name: `ExtWin_W_${i}`,
      });
    });

    // SW white corner board & authentic gooseneck black downspout with white PVC ground sleeve
    const cbSW = makeMesh(new THREE.BoxGeometry(0.05, EXTERIOR.eaveY + 0.10, 0.14), mats.whiteTrim, 'CornerBoard_SW');
    cbSW.position.set(xW - 0.015, (EXTERIOR.eaveY - 0.10) / 2, EXTERIOR.zHouseS - 0.06);
    g.add(cbSW);
    addGooseneckDownspout(g, {
      xWall: xW, zPos: EXTERIOR.zHouseS - 0.18, outDir: -1, eaveOut: EXTERIOR.eaveOverhang, gutterY: 2.34,
      blackMat: mats.blackGutter, whitePvcMat: mats.whiteTrim, name: 'Downspout_SW',
    });

    // Inside-corner black gooseneck downspout tucked between Brick Sunroom & Living Room patio door (ext_02!)
    addGooseneckDownspout(g, {
      xWall: xW, zPos: NORTH.zSunS + 0.05, outDir: -1, eaveOut: 0.40, gutterY: 2.36,
      blackMat: mats.blackGutter, whitePvcMat: mats.blackGutter, name: 'Downspout_SunroomCorner',
    });

    // Small round pale-grey outdoor wall sensor/light + thin vertical conduit above white deck bollard (ext_03, cal_west_full!)
    const wBox = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, 0.045, 14), mats.awningSilver, 'WestWall_RoundJunction');
    wBox.rotation.z = Math.PI / 2;
    wBox.position.set(xW - 0.025, 1.56, NORTH.zDeckS - 0.78);
    const wWire = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 1.52, 6), mats.whiteTrim, 'WestWall_BollardConduit');
    wWire.position.set(xW - 0.018, 0.80, NORTH.zDeckS - 0.78);
    g.add(wBox, wWire);

    exteriorFacades.west = g;
    facadesGroup.add(g);
  }

  // 1c. South Gable End Wall (Z = +7.51) with Horizontal Gable Drip Belt & TWO Open Diamond Trellises (ext_04_south_gable_trellis.jpg!)
  {
    const g = new THREE.Group();
    g.name = 'Facade_South_Yellow';
    const zS = EXTERIOR.zHouseS + 0.01;
    const w = EXTERIOR.xHouseE - EXTERIOR.xHouseW;
    const plinth = makeMesh(new THREE.BoxGeometry(w, 0.44, 0.06), mats.concretePlinth, 'Plinth_South');
    plinth.position.set(EXTERIOR.ridgeX, -0.30, zS);
    g.add(plinth);
    g.add(buildSidingSkin({
      axis: 'x', fixedPos: zS, start: EXTERIOR.xHouseW, end: EXTERIOR.xHouseE,
      yBottom: -0.10, yTop: EXTERIOR.eaveY, material: mats.yellowSiding, namePrefix: 'Siding_South',
    }));

    // Crisp white corner boards on both South gable edges (SW & SE)
    [EXTERIOR.xHouseW + 0.06, EXTERIOR.xHouseE - 0.06].forEach((cx, i) => {
      const cb = makeMesh(new THREE.BoxGeometry(0.14, EXTERIOR.eaveY + 0.10, 0.05), mats.whiteTrim, `CornerBoard_S_${i}`);
      cb.position.set(cx, (EXTERIOR.eaveY - 0.10) / 2, zS + 0.015);
      g.add(cb);
    });

    // Butter-yellow horizontal gable belly-band / drip molding (midjebräda) separating lower wall from gable peak (ext_04!)
    const bellyS = makeMesh(new THREE.BoxGeometry(w + 0.06, 0.075, 0.07), mats.yellowTrim, 'South_GableBellyBand');
    bellyS.position.set(EXTERIOR.ridgeX, EXTERIOR.eaveY - 0.02, zS + 0.025);
    g.add(bellyS);

    // TWO Open Weathered-Brown Diamond-Lattice Climbing Trellises on South Gable Wall (ext_04_south_gable_trellis.jpg!)
    [EXTERIOR.ridgeX - 2.05, EXTERIOR.ridgeX + 2.05].forEach((tx, ti) => {
      const tr = createDiamondTrellis({
        width: 1.06, height: 1.66, frameMat: mats.trellisWood, latticeMat: mats.trellisWood, name: `South_DiamondTrellis_${ti}`,
      });
      tr.position.set(tx, 1.12, zS + 0.036);
      g.add(tr);
    });

    exteriorFacades.south = g;
    facadesGroup.add(g);
  }

  // 1d. North Main House Lower Wall (Z = -8.16, East of Garage X: +1.01 .. +4.51) + Utility Exterior Fixtures (ext_01, gar_02!)
  {
    const g = new THREE.Group();
    g.name = 'Facade_North_Yellow';
    const zN = EXTERIOR.zHouseN - 0.01;
    const plinth = makeMesh(new THREE.BoxGeometry(EXTERIOR.xHouseE - EXTERIOR.xGarE, 0.44, 0.06), mats.concretePlinth, 'Plinth_North');
    plinth.position.set((EXTERIOR.xGarE + EXTERIOR.xHouseE) / 2, -0.30, zN);
    g.add(plinth);
    g.add(buildSidingSkin({
      axis: 'x', fixedPos: zN, start: EXTERIOR.xGarE, end: EXTERIOR.xHouseE,
      yBottom: -0.10, yTop: EXTERIOR.eaveY, material: mats.yellowSiding, namePrefix: 'Siding_North',
    }));

    // Crisp white NE corner board + horizontal gable belly-band
    const cbNE = makeMesh(new THREE.BoxGeometry(0.14, EXTERIOR.eaveY + 0.10, 0.05), mats.whiteTrim, 'CornerBoard_NE_NorthFace');
    cbNE.position.set(EXTERIOR.xHouseE - 0.06, (EXTERIOR.eaveY - 0.10) / 2, zN - 0.015);
    const bellyN = makeMesh(new THREE.BoxGeometry(EXTERIOR.xHouseE - EXTERIOR.xGarE + 0.06, 0.075, 0.07), mats.yellowTrim, 'North_GableBellyBand');
    bellyN.position.set((EXTERIOR.xGarE + EXTERIOR.xHouseE) / 2, EXTERIOR.eaveY - 0.02, zN - 0.025);
    g.add(cbNE, bellyN);

    // Chrome outdoor garden water faucet / tap on North Kitchen wall (ext_01_north_utility_wall.jpg!)
    const tap = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.11, 8), mats.chrome, 'NorthWall_WaterSpigot');
    tap.rotation.x = Math.PI / 2;
    tap.position.set(1.88, 0.56, zN - 0.055);
    g.add(tap);

    // Coiled burgundy garden hose hanging on East-facing Utility wall right South of Utility Back Door (ext_01, gar_02!)
    const hoseMat = new THREE.MeshStandardMaterial({ color: 0x7c3e44, roughness: 0.6 });
    const hoseBracket = makeMesh(new THREE.BoxGeometry(0.08, 0.14, 0.18), mats.awningSilver, 'Utility_HoseBracket');
    hoseBracket.position.set(EXTERIOR.xGarE + 0.04, 1.32, -8.40);
    const hoseLoop1 = makeMesh(new THREE.TorusGeometry(0.24, 0.032, 10, 22), hoseMat, 'Utility_GardenHose_1');
    hoseLoop1.rotation.y = Math.PI / 2;
    hoseLoop1.scale.set(0.75, 1.35, 1);
    hoseLoop1.position.set(EXTERIOR.xGarE + 0.09, 1.04, -8.40);
    const hoseLoop2 = makeMesh(new THREE.TorusGeometry(0.20, 0.026, 8, 18), hoseMat, 'Utility_GardenHose_2');
    hoseLoop2.rotation.y = Math.PI / 2;
    hoseLoop2.scale.set(0.70, 1.30, 1);
    hoseLoop2.position.set(EXTERIOR.xGarE + 0.13, 1.02, -8.40);
    g.add(hoseBracket, hoseLoop1, hoseLoop2);

    // Half-moon galvanized metal boot-scraper grate doormat outside Utility Back Door (Z = -9.18!)
    const uGrate = makeMesh(new THREE.CylinderGeometry(0.38, 0.38, 0.024, 18, 1, false, 0, Math.PI), mats.awningSilver, 'Utility_BootGrateMat');
    uGrate.position.set(EXTERIOR.xGarE + 0.06, -0.105, -9.18);
    uGrate.castShadow = false;
    g.add(uGrate);

    // Exterior black & clear-glass wall lantern sconce between Utility Back Door & Garage Door (ext_01!)
    const uLampBase = makeMesh(new THREE.BoxGeometry(0.06, 0.18, 0.09), mats.blackGutter, 'Utility_SconceBase');
    uLampBase.position.set(EXTERIOR.xGarE + 0.05, 1.98, -9.84);
    const uLampGlobe = makeMesh(new THREE.CylinderGeometry(0.065, 0.055, 0.14, 12), mats.warmBulb, 'Utility_SconceGlobe');
    uLampGlobe.position.set(EXTERIOR.xGarE + 0.10, 2.04, -9.84);
    g.add(uLampBase, uLampGlobe);

    exteriorFacades.north = g;
    facadesGroup.add(g);
  }

  // ==================== 2. FULL MAIN HOUSE GABLE ROOF, SOFFITS, SOLAR PANELS, VELUX, CHIMNEY & VENTS ====================
  {
    const halfSpan = (EXTERIOR.xHouseE - EXTERIOR.xHouseW) / 2; // 4.68 m
    const eaveOverhang = EXTERIOR.eaveOverhang;                 // 0.49 m (exact tape measurement!)
    const gableOverhang = EXTERIOR.gableOverhang;               // 0.39 m (exact tape measurement -> 16.40 m roof!)
    const rise = EXTERIOR.ridgeY - EXTERIOR.eaveY;              // 2.44 m
    const pitch = Math.atan2(rise, halfSpan);                   // 27.5 deg (matches LiDAR 26-27 deg!)
    const roofZ0 = EXTERIOR.zHouseN - gableOverhang;
    const roofZ1 = EXTERIOR.zHouseS + gableOverhang;
    const roofLen = roofZ1 - roofZ0;
    const slopeRun = halfSpan + eaveOverhang;                   // 5.17 m
    const slopeLen = slopeRun / Math.cos(pitch);                // 5.83 m
    const rT = 0.16;

    // Gable end yellow siding triangles (North & South) + attic apex vent louvers + crisp white bargeboards!
    [EXTERIOR.zHouseN, EXTERIOR.zHouseS].forEach((gz, gi) => {
      const shape = new THREE.Shape();
      shape.moveTo(EXTERIOR.xHouseW, EXTERIOR.eaveY);
      shape.lineTo(EXTERIOR.xHouseE, EXTERIOR.eaveY);
      shape.lineTo(EXTERIOR.ridgeX, EXTERIOR.ridgeY);
      shape.closePath();
      const geo = new THREE.ExtrudeGeometry(shape, { depth: 0.16, bevelEnabled: false });
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.35, uv.getY(i) * 0.35);
      uv.needsUpdate = true;
      const tri = makeMesh(geo, mats.yellowSiding, `MainRoof_GableTri_${gi}`);
      tri.position.z = gi === 0 ? gz - 0.16 : gz;
      fullRoofGroup.add(tri);

      // Dark-charcoal louvered attic vent grille tucked near top gable apex (ext_01, ext_04!)
      const apexVent = makeMesh(new THREE.BoxGeometry(0.24, 0.34, 0.04), mats.blackGutter, `Gable_ApexVent_${gi}`);
      apexVent.position.set(EXTERIOR.ridgeX, EXTERIOR.ridgeY - 0.56, gi === 0 ? gz - 0.175 : gz + 0.175);
      fullRoofGroup.add(apexVent);

      // Crisp white bargeboards (vindskivor) along both gable edges
      [-1, 1].forEach((side, si) => {
        const barge = makeMesh(new THREE.BoxGeometry(slopeLen + 0.10, 0.20, 0.05), mats.whiteTrim, `Bargeboard_${gi}_${si}`);
        const midX = EXTERIOR.ridgeX + side * (slopeRun / 2);
        const midY = EXTERIOR.ridgeY - (slopeRun / 2) * Math.tan(pitch) + 0.04;
        barge.position.set(midX, midY, gi === 0 ? roofZ0 : roofZ1);
        barge.rotation.z = -side * pitch;
        fullRoofGroup.add(barge);
      });
    });

    // East Black Concrete-Tile Roof Slope
    const eastSlope = makeMesh(new THREE.BoxGeometry(slopeLen, rT, roofLen), mats.roofTile, 'MainRoof_EastSlope');
    eastSlope.position.set(
      EXTERIOR.ridgeX + (slopeRun / 2) + Math.sin(pitch) * (rT / 2),
      EXTERIOR.ridgeY - (slopeRun / 2) * Math.tan(pitch) + Math.cos(pitch) * (rT / 2),
      (roofZ0 + roofZ1) / 2
    );
    eastSlope.rotation.z = -pitch;
    fullRoofGroup.add(eastSlope);

    // West Black Concrete-Tile Roof Slope
    const westSlope = makeMesh(new THREE.BoxGeometry(slopeLen, rT, roofLen), mats.roofTile, 'MainRoof_WestSlope');
    westSlope.position.set(
      EXTERIOR.ridgeX - (slopeRun / 2) - Math.sin(pitch) * (rT / 2),
      EXTERIOR.ridgeY - (slopeRun / 2) * Math.tan(pitch) + Math.cos(pitch) * (rT / 2),
      (roofZ0 + roofZ1) / 2
    );
    westSlope.rotation.z = pitch;
    fullRoofGroup.add(westSlope);

    // Black Concrete Ridge Cap Tiles along full length
    const ridgeCap = makeMesh(new THREE.CylinderGeometry(0.14, 0.16, roofLen + 0.08, 12), mats.blackGutter, 'MainRoof_RidgeCap');
    ridgeCap.rotation.x = Math.PI / 2;
    ridgeCap.position.set(EXTERIOR.ridgeX, EXTERIOR.ridgeY + 0.12, (roofZ0 + roofZ1) / 2);
    fullRoofGroup.add(ridgeCap);

    // Crisp White Horizontal Eave Soffits (takfot), Black Eave Fascia & Half-Round Black Gutters (ext_03, ext_06, ext_07!)
    const eaveYDrop = EXTERIOR.eaveY - eaveOverhang * Math.tan(pitch);
    [-1, 1].forEach((side, i) => {
      const gx = side < 0 ? EXTERIOR.xHouseW - eaveOverhang : EXTERIOR.xHouseE + eaveOverhang;
      const wallX = side < 0 ? EXTERIOR.xHouseW : EXTERIOR.xHouseE;
      // White eave soffit board underside
      const soffit = makeMesh(new THREE.BoxGeometry(eaveOverhang + 0.04, 0.03, roofLen - 0.04), mats.whiteTrim, `Eave_WhiteSoffit_${i}`);
      soffit.position.set((wallX + gx) / 2, eaveYDrop + 0.04, (roofZ0 + roofZ1) / 2);
      fullRoofGroup.add(soffit);
      // Black eave drip fascia board directly behind gutter
      const fascia = makeMesh(new THREE.BoxGeometry(0.035, 0.14, roofLen), mats.blackGutter, `Eave_BlackFascia_${i}`);
      fascia.position.set(gx - side * 0.02, eaveYDrop + 0.06, (roofZ0 + roofZ1) / 2);
      fullRoofGroup.add(fascia);
      // Half-round black eave gutter
      const gutter = makeMesh(new THREE.CylinderGeometry(0.062, 0.062, roofLen + 0.04, 10), mats.blackGutter, `Eave_Gutter_${i}`);
      gutter.rotation.x = Math.PI / 2;
      gutter.position.set(gx + side * 0.055, eaveYDrop + 0.01, (roofZ0 + roofZ1) / 2);
      fullRoofGroup.add(gutter);
    });

    // Helper: mount a flat element (Solar Panel or VELUX Skylight) cleanly onto West (side=-1) or East (side=+1) roof surface!
    function mountOnRoofSlope(side, sFromEave, zCenter, panelH, panelW, thickness, material, name) {
      const sFromRidge = slopeLen - sFromEave;
      const horizFromRidge = sFromRidge * Math.cos(pitch);
      const x = EXTERIOR.ridgeX + side * horizFromRidge + side * Math.sin(pitch) * (rT + thickness / 2 + 0.02);
      const y = EXTERIOR.ridgeY - horizFromRidge * Math.tan(pitch) + Math.cos(pitch) * (rT + thickness / 2 + 0.02);
      const m = makeMesh(new THREE.BoxGeometry(panelH, thickness, panelW), material, name);
      m.position.set(x, y, zCenter);
      m.rotation.z = -side * pitch;
      fullRoofGroup.add(m);
    }

    // Photogrammetry-Calibrated BLACK SOLAR PANEL ARRAYS (exact 1.13m x 1.72m portrait modules!)
    // WEST SLOPE: 2-panel North array + 7-col lower row + 4 upper panels cleanly South of VELUX skylight!
    [-5.48, -4.33].forEach((pz, i) => {
      mountOnRoofSlope(-1, 1.65, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_West_N_${i}`);
    });
    const westCols = [-1.46, -0.31, 0.84, 1.99, 3.14, 4.29, 5.44];
    westCols.forEach((pz, i) => {
      mountOnRoofSlope(-1, 1.65, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_West_Low_${i}`);
      if (i >= 3) {
        mountOnRoofSlope(-1, 3.55, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_West_High_${i}`);
      }
    });
    // Exterior VELUX Skylight aligned to Attic Loft interior skylight (atticOffsetZ=-0.51 + mid 1.35 -> Z = +0.84!)
    mountOnRoofSlope(-1, 3.60, 0.84, 1.46, 1.16, 0.085, mats.blackGutter, 'Exterior_VELUX_Frame');
    mountOnRoofSlope(-1, 3.60, 0.84, 1.28, 1.00, 0.10, mats.skylightGlass, 'Exterior_VELUX_Glass');

    // EAST SLOPE SOLAR PANELS: 5 columns x 2 rows South of Porch #45 + 3 seamless upper-row panels above Porch!
    [0.65, 1.80, 2.95, 4.10, 5.25].forEach((pz, i) => {
      mountOnRoofSlope(1, 1.65, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_East_Low_${i}`);
      mountOnRoofSlope(1, 3.55, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_East_High_${i}`);
    });
    [-2.80, -1.65, -0.50].forEach((pz, i) => {
      mountOnRoofSlope(1, 3.55, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_East_PorchTop_${i}`);
    });

    // Helper: exact outer roof surface elevation at any world X
    const roofSurfaceY = (x) => EXTERIOR.ridgeY - Math.abs(x - EXTERIOR.ridgeX) * Math.tan(pitch) + rT * Math.cos(pitch);

    // Prominent Tall Matte-Black Square Wood-Stove Chimney with Flared Roof Flashing & Rain Hood!
    const chimX = -0.62, chimZ = -1.25;
    const chimSurfY = roofSurfaceY(chimX);
    const chimFlashing = makeMesh(new THREE.BoxGeometry(0.56, 0.16, 0.56), mats.blackGutter, 'Exterior_ChimneyFlashing');
    chimFlashing.position.set(chimX, chimSurfY - 0.04, chimZ);
    chimFlashing.rotation.z = pitch;
    const extChimney = makeMesh(new THREE.BoxGeometry(0.34, 1.48, 0.34), mats.blackGutter, 'Exterior_StoveChimney');
    extChimney.position.set(chimX, chimSurfY + 0.62, chimZ);
    const chimCap = makeMesh(new THREE.BoxGeometry(0.42, 0.07, 0.42), mats.blackGutter, 'Exterior_ChimneyCap');
    chimCap.position.set(chimX, chimSurfY + 1.38, chimZ);
    fullRoofGroup.add(chimFlashing, extChimney, chimCap);

    // Two Authentic Black North Roof Ventilation Exhaust Stacks (computed from exact roofSurfaceY!)
    const ventWX = -2.10, ventWSurfY = roofSurfaceY(ventWX);
    const ventWBase = makeMesh(new THREE.BoxGeometry(0.24, 0.44, 0.24), mats.blackGutter, 'RoofVent_WestExhaust');
    ventWBase.position.set(ventWX, ventWSurfY + 0.14, -6.55);
    const ventWCap = makeMesh(new THREE.BoxGeometry(0.30, 0.08, 0.30), mats.blackGutter, 'RoofVent_WestCap');
    ventWCap.position.set(ventWX, ventWSurfY + 0.38, -6.55);
    fullRoofGroup.add(ventWBase, ventWCap);

    const ventEX = 1.65, ventESurfY = roofSurfaceY(ventEX);
    const ventEPipe = makeMesh(new THREE.CylinderGeometry(0.065, 0.075, 0.52, 12), mats.blackGutter, 'RoofVent_EastStack');
    ventEPipe.position.set(ventEX, ventESurfY + 0.20, -5.65);
    const ventETop = makeMesh(new THREE.BoxGeometry(0.26, 0.07, 0.16), mats.blackGutter, 'RoofVent_EastTCap');
    ventETop.position.set(ventEX, ventESurfY + 0.48, -5.65);
    fullRoofGroup.add(ventEPipe, ventETop);
  }

  // ==================== 3. COVERED FRONT ENTRY PORCH "#45" (cal_east_porch, ext_09, ext_10, gar_19!) ====================
  {
    const pX0 = EXTERIOR.xHouseE;
    const pX1 = EXTERIOR.porchX1;  // 5.86
    const pD = pX1 - pX0;          // 1.35 m
    const pZ0 = EXTERIOR.porchZ0;  // -4.15
    const pZ1 = EXTERIOR.porchZ1;  // -1.85
    const pW = pZ1 - pZ0;          // 2.30 m
    const pZMid = (pZ0 + pZ1) / 2; // -3.00

    // Weathered light-cedar porch timber deck FLUSH with Front Entry Door sill (Y = -0.01 m, skirt down to -0.45 m!)
    // + 2 wide oiled-mahogany front steps dropping cleanly onto the sloped -0.32 m mossy stone walkway (ext_09!)
    const pDeckY = -0.01;
    const deck = makeMesh(new THREE.BoxGeometry(pD, 0.44, pW), mats.porchWood, 'Porch_TimberDeck');
    deck.position.set(pX0 + pD / 2, pDeckY - 0.22, pZMid);
    porchGroup.add(deck);

    const step1 = makeMesh(new THREE.BoxGeometry(0.32, 0.14, 1.24), mats.porchStepWood, 'Porch_Step1');
    step1.position.set(pX1 + 0.15, pDeckY - 0.115 - 0.07, pZMid); // top at -0.125 m (clean 11.5 cm step!)
    porchGroup.add(step1);
    const step2 = makeMesh(new THREE.BoxGeometry(0.34, 0.14, 1.24), mats.porchStepWood, 'Porch_Step2');
    step2.position.set(pX1 + 0.44, pDeckY - 0.225 - 0.07, pZMid); // top at -0.235 m (clean 9 cm above sloped walkway!)
    porchGroup.add(step2);

    // 4 crisp white square porch columns + wall pilasters rising from flush deck Y = -0.01 up to 2.38 m header
    const postH = 2.39;
    [
      [pX1 - 0.07, pZ0 + 0.07], [pX1 - 0.07, pZ1 - 0.07],
      [pX1 - 0.07, pZMid - 0.56], [pX1 - 0.07, pZMid + 0.56],
      [pX0 + 0.05, pZ0 + 0.07], [pX0 + 0.05, pZ1 - 0.07],
    ].forEach(([px, pz], i) => {
      const post = makeMesh(new THREE.BoxGeometry(0.11, postH, 0.11), mats.whiteTrim, `Porch_Post_${i}`);
      post.position.set(px, pDeckY + postH / 2, pz);
      porchGroup.add(post);
    });

    // Authentic Swedish scalloped yellow balusters inside chunky white railing frames (above flush deck!)
    const balGeo = createScallopedBalusterGeo();
    [pZ0 + 0.07, pZ1 - 0.07].forEach((rz, side) => {
      const railTop = makeMesh(new THREE.BoxGeometry(pD, 0.085, 0.10), mats.whiteTrim, `Porch_SideRailTop_${side}`);
      railTop.position.set(pX0 + pD / 2, pDeckY + 0.80, rz);
      const railBot = makeMesh(new THREE.BoxGeometry(pD, 0.14, 0.095), mats.whiteTrim, `Porch_SideRailBot_${side}`);
      railBot.position.set(pX0 + pD / 2, pDeckY + 0.07, rz);
      porchGroup.add(railTop, railBot);
      for (let k = 0; k < 7; k++) {
        const bal = makeMesh(balGeo, mats.yellowTrim, `Porch_SideBal_${side}_${k}`);
        bal.position.set(pX0 + 0.16 + k * 0.168, pDeckY + 0.44, rz);
        porchGroup.add(bal);
      }
    });
    [[pZ0 + 0.07, pZMid - 0.56], [pZMid + 0.56, pZ1 - 0.07]].forEach(([zA, zB], side) => {
      const span = zB - zA;
      const zC = (zA + zB) / 2;
      const top = makeMesh(new THREE.BoxGeometry(0.10, 0.085, span), mats.whiteTrim, `Porch_FrontRailTop_${side}`);
      top.position.set(pX1 - 0.07, pDeckY + 0.80, zC);
      const bot = makeMesh(new THREE.BoxGeometry(0.095, 0.14, span), mats.whiteTrim, `Porch_FrontRailBot_${side}`);
      bot.position.set(pX1 - 0.07, pDeckY + 0.07, zC);
      porchGroup.add(top, bot);
      for (let k = 0; k < 4; k++) {
        const bal = makeMesh(balGeo, mats.yellowTrim, `Porch_FrontBal_${side}_${k}`);
        bal.rotation.y = Math.PI / 2;
        bal.position.set(pX1 - 0.07, pDeckY + 0.44, zA + 0.10 + k * 0.112);
        porchGroup.add(bal);
      }
    });

    // Porch White Horizontal Header Beam + Crisp White Ceiling Soffit Underside (cal_east_porch, gar_19!)
    const pBeam = makeMesh(new THREE.BoxGeometry(0.12, 0.12, pW + 0.06), mats.whiteTrim, 'Porch_FrontHeaderBeam');
    pBeam.position.set(pX1 - 0.07, 2.38, pZMid);
    const pCeil = makeMesh(new THREE.BoxGeometry(pD + 0.10, 0.04, pW + 0.04), mats.whiteTrim, 'Porch_WhiteCeilingSoffit');
    pCeil.position.set(pX0 + pD / 2, 2.40, pZMid);
    porchGroup.add(pBeam, pCeil);

    // Porch Gable Roof + Yellow Pediment + 3D Sculpted Charcoal "45" House Numerals + Ridge Cap & Gutters (cal_east_porch, gar_19!)
    const pHalfW = pW / 2 + 0.25; // 1.40 m with eave overhang
    const pRise = 0.84;
    const pPitch = Math.atan2(pRise, pHalfW);
    const pSlopeLen = Math.hypot(pHalfW, pRise);

    const pedShape = new THREE.Shape();
    pedShape.moveTo(-pW / 2, 0);
    pedShape.lineTo(pW / 2, 0);
    pedShape.lineTo(0, pRise - 0.04);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.10, bevelEnabled: false });
    pedGeo.rotateY(Math.PI / 2);
    const pedUv = pedGeo.attributes.uv;
    for (let i = 0; i < pedUv.count; i++) pedUv.setXY(i, pedUv.getX(i) * 0.45, pedUv.getY(i) * 0.45);
    pedUv.needsUpdate = true;
    const pedMesh = makeMesh(pedGeo, mats.yellowSiding, 'Porch_GablePediment');
    pedMesh.position.set(pX1 - 0.10, 2.42, pZMid);
    fullRoofGroup.add(pedMesh);

    // Crisp 3D sculpted charcoal-black "45" numerals mounted directly on yellow pediment siding (zero flat box patch!)
    const num3D = createSculptedNumerals45(mats.blackGutter);
    num3D.position.set(pX1 + 0.012, 2.75, pZMid);
    fullRoofGroup.add(num3D);

    // Left & right black tile roof slopes of Front Porch + ridge cap + black side gutters
    [-1, 1].forEach((side, i) => {
      const pRoof = makeMesh(new THREE.BoxGeometry(pD + 0.72, 0.11, pSlopeLen), mats.roofTile, `Porch_RoofSlope_${i}`);
      pRoof.position.set(pX0 + pD / 2 - 0.06, 2.42 + pRise / 2 + 0.02, pZMid + side * (pHalfW / 2));
      pRoof.rotation.x = side * pPitch;
      fullRoofGroup.add(pRoof);

      const pBarge = makeMesh(new THREE.BoxGeometry(0.06, 0.16, pSlopeLen + 0.06), mats.whiteTrim, `Porch_Barge_${i}`);
      pBarge.position.set(pX1 + 0.28, 2.42 + pRise / 2, pZMid + side * (pHalfW / 2));
      pBarge.rotation.x = side * pPitch;
      fullRoofGroup.add(pBarge);

      const pGutter = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, pD + 0.68, 10), mats.blackGutter, `Porch_SideGutter_${i}`);
      pGutter.rotation.z = Math.PI / 2;
      pGutter.position.set(pX0 + pD / 2 - 0.04, 2.38, pZMid + side * (pHalfW + 0.04));
      fullRoofGroup.add(pGutter);
    });
    const pRidgeCap = makeMesh(new THREE.CylinderGeometry(0.064, 0.072, pD + 0.58, 10), mats.blackGutter, 'Porch_RidgeCap');
    pRidgeCap.rotation.z = Math.PI / 2;
    pRidgeCap.position.set(pX0 + pD / 2 - 0.12, 2.42 + pRise + 0.04, pZMid);
    fullRoofGroup.add(pRidgeCap);

    // Crisp white exterior front door casing down to flush porch deck Y = -0.01
    addExteriorWindowTrim(porchGroup, {
      axis: 'z', fixedPos: pX0 + 0.022, s0: -3.44, s1: -2.44, y0: pDeckY, y1: 2.08,
      mat: mats.whiteTrim, name: 'Porch_FrontDoorExtCasing',
    });

    // Authentic Porch #45 Props resting cleanly on flush porch deck Y = -0.01 m!
    const pMat = makeMesh(new THREE.CylinderGeometry(0.40, 0.40, 0.016, 18, 1, false, 0, Math.PI), mats.blackGutter, 'Porch_HalfMoonDoormat');
    pMat.position.set(pX0 + 0.05, pDeckY + 0.008, pZMid);
    pMat.castShadow = false;
    porchGroup.add(pMat);

    const pLantern = makeMesh(new THREE.BoxGeometry(0.11, 0.20, 0.11), mats.blackGutter, 'Porch_WallLantern');
    pLantern.position.set(pX0 + 0.08, 1.98, pZMid - 0.62);
    const pLanternBulb = makeMesh(new THREE.BoxGeometry(0.075, 0.12, 0.075), mats.warmBulb, 'Porch_WallLanternBulb');
    pLanternBulb.position.set(pX0 + 0.09, 1.97, pZMid - 0.62);
    const doorbell = makeMesh(new THREE.BoxGeometry(0.02, 0.055, 0.04), mats.blackGutter, 'Porch_Doorbell');
    doorbell.position.set(pX0 + 0.025, 1.24, pZMid - 0.62);
    porchGroup.add(pLantern, pLanternBulb, doorbell);

    const basket = makeMesh(new THREE.CylinderGeometry(0.13, 0.10, 0.17, 14), mats.basketGrey, 'Porch_WinterBasket');
    basket.position.set(pX1 - 0.34, pDeckY + 0.085, pZMid + 0.56);
    const bSprig = makeMesh(new THREE.DodecahedronGeometry(0.15, 1), mats.pineGreen, 'Porch_BasketEvergreen');
    bSprig.scale.set(1.1, 0.72, 1.1);
    bSprig.position.set(pX1 - 0.34, pDeckY + 0.20, pZMid + 0.56);
    const bArch = makeMesh(new THREE.TorusGeometry(0.13, 0.012, 6, 16, Math.PI), mats.basketGrey, 'Porch_BasketHandle');
    bArch.position.set(pX1 - 0.34, pDeckY + 0.17, pZMid + 0.56);
    porchGroup.add(basket, bSprig, bArch);
    [[-0.04, 0.05], [0.05, -0.02], [0.01, 0.06]].forEach(([bx, bz], bi) => {
      const ber = makeMesh(new THREE.SphereGeometry(0.022, 8, 8), mats.berryRed, `Porch_Berry_${bi}`);
      ber.position.set(pX1 - 0.34 + bx, pDeckY + 0.22, pZMid + 0.56 + bz);
      porchGroup.add(ber);
    });

    const broomHead = makeMesh(new THREE.BoxGeometry(0.28, 0.08, 0.065), mats.blackGutter, 'Porch_BroomHead');
    broomHead.position.set(pX0 + 0.24, pDeckY + 0.04, pZ1 - 0.28);
    const broomHandle = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 1.38, 8), mats.porchWood, 'Porch_BroomHandle');
    broomHandle.position.set(pX0 + 0.16, pDeckY + 0.70, pZ1 - 0.28);
    broomHandle.rotation.z = 0.12;
    porchGroup.add(broomHead, broomHandle);

    const sledTurq = makeMesh(new THREE.BoxGeometry(0.44, 0.10, 0.78), mats.sledTurquoise, 'Porch_TurquoiseSled');
    sledTurq.position.set(pX0 + 0.64, pDeckY + 0.05, pZ0 + 0.44);
    sledTurq.rotation.y = 0.16;
    const sledPink = makeMesh(new THREE.BoxGeometry(0.44, 0.12, 0.76), mats.sledPink, 'Porch_PinkSled');
    sledPink.position.set(pX0 + 0.64, pDeckY + 0.14, pZ0 + 0.44);
    sledPink.rotation.y = 0.16;
    const sledBlue = makeMesh(new THREE.CylinderGeometry(0.29, 0.26, 0.045, 22), mats.sledBlue, 'Porch_BlueSnowDisc');
    sledBlue.rotation.x = 0.48;
    sledBlue.rotation.z = -0.32;
    sledBlue.position.set(pX0 + 0.72, pDeckY + 0.32, pZ0 + 0.36);
    porchGroup.add(sledTurq, sledPink, sledBlue);
  }

    // ==================== 4. ATTACHED GARAGE — INTERIOR & EXTERIOR (gar_in_01..14, gar_out_01..03!) ====================
  {
    const xW = EXTERIOR.xGarW;     // -6.50 (EXACT outer West siding face, flush with Utility West!)
    const xE = EXTERIOR.xGarE;     // +0.80 (EXACT outer East siding face, flush with Utility East!)
    const zS = EXTERIOR.zGarS;     // -9.86 (Utility North wall inner face; inner Garage face = zS - HOUSE.wallT = -9.98!)
    const zN = EXTERIOR.zGarN;     // -13.70 (EXACT outer North siding face!)
    const gW = xE - xW;            // 7.30 m outer width (6.80 m inner clear!)
    const gD = zS - zN;            // 3.84 m (3.47 m inner clear!)
    const gH = HOUSE.ceilH;        // 2.40 m exact ceiling height
    const wT = HOUSE.extT;         // 0.25 m exact exterior wall thickness
    const zInS = zS - HOUSE.wallT; // -9.98 (inner South wall face inside Garage)
    const zInN = zN + wT;          // -13.45 (inner North wall face inside Garage)
    const xInE = xE - wT;          // +0.55 (inner East wall face, flush with NORTH.xUtilE!)
    const xInW = xW + wT;          // -6.25 (inner West wall face, flush with NORTH.xUtilW!)
    const garDoorZ0 = -12.60;
    const garDoorZ1 = -10.10;
    const garDoorMidZ = -11.35;    // 2.50 m wide up-and-over door leaving 1.10 m North EV pilaster!

    const garMats = {
      floorConcrete: new THREE.MeshStandardMaterial({ name: 'Garage_WarmConcreteSlab', color: 0x9c9282, roughness: 0.90 }),
      dampPatch: new THREE.MeshStandardMaterial({ name: 'Garage_DampConcretePatch', color: 0x5c5b58, roughness: 0.56, transparent: true, opacity: 0.24, depthWrite: false }),
      garDoorWood: new THREE.MeshStandardMaterial({ name: 'Garage_GroovedBrownDoor', map: darkWoodTex, roughness: 0.56 }),
      tealBin: new THREE.MeshStandardMaterial({ name: 'Garage_TealStorageBin', color: 0x168078, roughness: 0.45 }),
      yellowCrate: new THREE.MeshStandardMaterial({ name: 'Garage_YellowTote', color: 0xe6c222, roughness: 0.52 }),
      redCan: new THREE.MeshStandardMaterial({ name: 'Garage_RedFuelCan', color: 0xc82424, roughness: 0.38 }),
      purpleBike: new THREE.MeshStandardMaterial({ name: 'Garage_PurpleBike', color: 0x62367c, roughness: 0.32, metalness: 0.45 }),
      limeBike: new THREE.MeshStandardMaterial({ name: 'Garage_LimeAccent', color: 0x84c438, roughness: 0.35 }),
      pinkCloth: new THREE.MeshStandardMaterial({ name: 'Garage_PinkCloth', color: 0xd9688c, roughness: 0.85 }),
      foamCream: new THREE.MeshStandardMaterial({ name: 'Garage_FoamMatRoll', color: 0xd8c896, roughness: 0.86 }),
      blueBox: new THREE.MeshStandardMaterial({ name: 'Garage_ApplianceBlue', color: 0x266eb0, roughness: 0.55 }),
      orangeGrip: new THREE.MeshStandardMaterial({ name: 'Garage_OrangeTool', color: 0xe0661e, roughness: 0.45 }),
      beigeJacket: new THREE.MeshStandardMaterial({ name: 'Garage_BeigeJacket', color: 0xc8c2b4, roughness: 0.88 }),
      fluorLight: new THREE.MeshStandardMaterial({ name: 'Garage_FluorescentTube', color: 0xf8fbff, emissive: 0xfff8e6, emissiveIntensity: 1.45 }),
      birchLogEnd: new THREE.MeshStandardMaterial({ name: 'Carport_SplitBirchEnd', color: 0xdcb988, roughness: 0.86 }),
      birchBark: new THREE.MeshStandardMaterial({ name: 'Carport_BirchBark', color: 0x9c8264, roughness: 0.90 }),
      palletWood: new THREE.MeshStandardMaterial({ name: 'Carport_PalletTimber', color: 0xc8a472, roughness: 0.84 }),
      wbGrey: new THREE.MeshStandardMaterial({ name: 'Carport_WheelbarrowSteel', color: 0x6a727a, roughness: 0.48, metalness: 0.45 }),
      darkGreenBin: new THREE.MeshStandardMaterial({ name: 'Garage_DarkGreenBin', color: 0x26542c, roughness: 0.5 }),
    };

    // --- 4a. GARAGE FLOOR (top flush at -0.12 m = real DTM garage threshold!), CONCRETE PLINTH & STRUCTURAL SHELL ---
    const floor = makeMesh(new THREE.BoxGeometry(gW, 0.34, gD), garMats.floorConcrete, 'Garage_ConcreteFloor');
    floor.position.set((xW + xE) / 2, -0.29, (zN + zS) / 2); // top at -0.12 m, solid base down to -0.46 m!
    floor.castShadow = false;
    garageGroup.add(floor);

    // Soft layered damp concrete moisture patch in NE floor bay right before Home Battery & Garage Door
    [
      [-0.12, -12.48, 0.76, 1.25, 0.85],
      [-0.22, -12.54, 0.52, 1.15, 0.90],
      [0.02, -12.38, 0.42, 0.95, 1.10],
    ].forEach(([dx, dz, dr, sx, sz], di) => {
      const damp = makeMesh(new THREE.CircleGeometry(dr, 20), garMats.dampPatch, `Garage_FloorDampPatch_${di}`);
      damp.rotation.x = -Math.PI / 2;
      damp.scale.set(sx, sz, 1);
      damp.position.set(dx, -0.115 + di * 0.001, dz);
      damp.castShadow = false;
      garageGroup.add(damp);
    });

    // Exterior grey concrete foundation plinth hugging North & West Garage walls deep into sloped ground (-0.42 .. 0.04 m!)
    const plinthGarN = makeMesh(new THREE.BoxGeometry(gW + 0.04, 0.46, 0.06), mats.concretePlinth, 'Garage_PlinthN');
    plinthGarN.position.set((xW + xE) / 2, -0.19, zN - 0.01);
    const plinthGarW = makeMesh(new THREE.BoxGeometry(0.06, 0.46, EXTERIOR.zHouseN - zN), mats.concretePlinth, 'Garage_PlinthW');
    plinthGarW.position.set(xW - 0.01, -0.19, (EXTERIOR.zHouseN + zN) / 2);
    garageGroup.add(plinthGarN, plinthGarW);

    // North Exterior Wall (outer Z = -13.70, inner Z = -13.45) with 2 high horizontal recessed windows
    const gNorthOps = [
      { s0: -4.75, s1: -3.95, y0: 1.56, y1: 1.98 },
      { s0: -2.45, s1: -1.65, y0: 1.56, y1: 1.98 },
    ];
    const nIn = buildSidingSkin({
      axis: 'x', fixedPos: zN + wT / 2, start: xW, end: xE, yBottom: 0, yTop: gH,
      thickness: wT, openings: gNorthOps, material: mats.wallOffWhite, namePrefix: 'Garage_NorthWallIn',
    });
    const nOut = buildSidingSkin({
      axis: 'x', fixedPos: zN - 0.01, start: xW, end: xE, yBottom: 0.10, yTop: gH,
      thickness: 0.02, openings: gNorthOps, material: mats.yellowSiding, namePrefix: 'Garage_NorthSiding',
    });
    garageGroup.add(nIn, nOut);
    gNorthOps.forEach((op, i) => {
      const win = makeMesh(new THREE.PlaneGeometry(op.s1 - op.s0, op.y1 - op.y0), mats.glassFrosted, `Garage_Win_${i}`);
      win.position.set((op.s0 + op.s1) / 2, (op.y0 + op.y1) / 2, zN + wT / 2);
      garageGroup.add(win);
      addExteriorWindowTrim(garageGroup, { axis: 'x', fixedPos: zN - 0.025, ...op, mat: mats.blackGutter, name: `GarWinF_${i}` });
      addExteriorWindowTrim(garageGroup, { axis: 'x', fixedPos: zInN + 0.015, ...op, mat: mats.windowSashDark, name: `GarWinInF_${i}` });
      const sill = makeMesh(new THREE.BoxGeometry(op.s1 - op.s0 + 0.12, 0.022, 0.07), mats.blackGutter, `GarWinSill_${i}`);
      sill.position.set((op.s0 + op.s1) / 2, op.y0 - 0.01, zN - 0.04);
      garageGroup.add(sill);
    });

    // Butter-yellow horizontal gable belly-band (midjebräda) + louvered NW wall vent on Garage North siding
    const garBellyN = makeMesh(new THREE.BoxGeometry(gW + 0.06, 0.068, 0.065), mats.yellowTrim, 'Garage_NorthBellyBand');
    garBellyN.position.set((xW + xE) / 2, gH - 0.02, zN - 0.025);
    const garWallVent = makeMesh(new THREE.BoxGeometry(0.18, 0.22, 0.025), mats.trellisWood, 'Garage_NWWallVent');
    garWallVent.position.set(xW + 0.34, 2.08, zN - 0.02);
    garageGroup.add(garBellyN, garWallVent);

    // West Exterior Wall (outer X = -6.50, flush across Garage + Yellow Utility Corridor facing Carport!)
    const wIn = makeMesh(new THREE.BoxGeometry(wT, gH, gD), mats.wallOffWhite, 'Garage_WestWallIn');
    wIn.position.set(xW + wT / 2, gH / 2, (zN + zS) / 2);
    const fullCarportWallD = EXTERIOR.zHouseN - zN;
    const wOut = makeMesh(new THREE.BoxGeometry(0.02, gH, fullCarportWallD), mats.yellowSiding, 'Garage_WestSiding');
    wOut.position.set(xW - 0.01, gH / 2, (EXTERIOR.zHouseN + zN) / 2);
    garageGroup.add(wIn, wOut);

    // East Front Wall (outer X = +0.80, flush with Utility East!) with Dark-Brown Up-and-Over Garage Door down to -0.12 m slab!
    const garDoorOp = [{ s0: garDoorZ0, s1: garDoorZ1, y0: -0.12, y1: 1.98 }];
    const eIn = buildSidingSkin({
      axis: 'z', fixedPos: xE - wT / 2, start: zN, end: zS, yBottom: -0.12, yTop: gH,
      thickness: wT, openings: garDoorOp, material: mats.wallOffWhite, namePrefix: 'Garage_EastWallIn',
    });
    const eOut = buildSidingSkin({
      axis: 'z', fixedPos: xE + 0.01, start: zN, end: zS, yBottom: -0.12, yTop: gH,
      thickness: 0.02, openings: garDoorOp, material: mats.yellowSiding, namePrefix: 'Garage_EastSiding',
    });
    garageGroup.add(eIn, eOut);

    // Dark-wood 3-sided garage door jamb sealing the 2.50 x 2.10 m opening across full 25 cm wall
    const garJambTop = makeMesh(new THREE.BoxGeometry(wT + 0.02, 0.045, 2.54), mats.windowSashDark, 'Garage_DoorJambTop');
    garJambTop.position.set(xE - wT / 2, 1.98, garDoorMidZ);
    [garDoorZ0 + 0.01, garDoorZ1 - 0.01].forEach((jz, ji) => {
      const jb = makeMesh(new THREE.BoxGeometry(wT + 0.02, 2.12, 0.045), mats.windowSashDark, `Garage_DoorJamb_${ji}`);
      jb.position.set(xE - wT / 2, 0.94, jz);
      garageGroup.add(jb);
    });
    garageGroup.add(garJambTop);

    // Grooved Dark-Brown Up-and-Over Garage Door mounted on an animated overhead pivot (bottom flush at -0.12 m!)
    const garMainDoorPivot = new THREE.Group();
    garMainDoorPivot.name = 'Garage_MainDoor_Pivot';
    garMainDoorPivot.position.set(xE - wT / 2, 0.93, garDoorMidZ);
    const gDoor = makeMesh(new THREE.BoxGeometry(0.08, 2.10, 2.50), garMats.garDoorWood, 'Garage_MainDoor');
    garMainDoorPivot.add(gDoor);
    for (let s = -1.05; s <= 1.05; s += 0.21) {
      const gr = makeMesh(new THREE.BoxGeometry(0.092, 1.94, 0.012), mats.windowSashDark, `GarDoor_Groove_${Math.round((s + 2) * 10)}`);
      gr.position.set(0, 0.06, s);
      garMainDoorPivot.add(gr);
    }
    const gDoorKick = makeMesh(new THREE.BoxGeometry(0.095, 0.16, 2.50), mats.chrome, 'Garage_DoorKickPlate');
    gDoorKick.position.set(0.01, -0.97, 0);
    garMainDoorPivot.add(gDoorKick);
    garageGroup.add(garMainDoorPivot);
    extDoors.push({
      id: 'Garage_MainDoor', label: 'Garageport',
      pivot: garMainDoorPivot, type: 'overhead',
      closedVal: 0, openVal: 1, isOpen: false,
      baseX: xE - wT / 2, baseY: 0.93, baseZ: garDoorMidZ,
      center: [xE - wT / 2, 1.0, garDoorMidZ], radius: 2.8,
    });

    // Exterior White Electrical Meter Cabinet + Black EV Wallbox + Coiled Charging Cable on North Pilaster (Z = -13.14)
    const meterBox = makeMesh(new THREE.BoxGeometry(0.05, 0.72, 0.56), mats.whiteTrim, 'Garage_ExteriorMeterBox');
    meterBox.position.set(xE + 0.03, 1.56, -13.14);
    garageGroup.add(meterBox);
    const evBox = makeMesh(new THREE.BoxGeometry(0.11, 0.25, 0.16), mats.blackGutter, 'EV_WallboxCharger');
    evBox.position.set(xE + 0.07, 1.02, -13.14);
    garageGroup.add(evBox);
    [0.78, 0.62].forEach((cy, ci) => {
      const evCable = makeMesh(new THREE.TorusGeometry(0.21 - ci * 0.02, 0.013, 8, 20), mats.blackGutter, `EV_ChargingCable_${ci}`);
      evCable.rotation.y = Math.PI / 2;
      evCable.scale.set(0.82, 1.25, 1);
      evCable.position.set(xE + 0.06 + ci * 0.02, cy, -13.14);
      garageGroup.add(evCable);
    });

    // TWO Leaning Winter Snow Shovels against Garage North Wall right beside NE white corner board (at -0.14 m grade)
    const scoop = new THREE.Group();
    scoop.name = 'Garage_SwedishSnowScoop';
    scoop.position.set(xE - 0.38, -0.13, zN - 0.26);
    scoop.rotation.x = 0.28;
    const scoopPan = makeMesh(new THREE.BoxGeometry(0.74, 0.54, 0.12), mats.blackGutter, 'SnowScoop_Pan');
    scoopPan.position.set(0, 0.28, 0);
    const scoopLip = makeMesh(new THREE.BoxGeometry(0.75, 0.07, 0.13), mats.chrome, 'SnowScoop_MetalEdge');
    scoopLip.position.set(0, 0.04, 0.01);
    const uTop = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.68, 8), mats.chrome, 'SnowScoop_HandleTop');
    uTop.rotation.z = Math.PI / 2;
    uTop.position.set(0, 1.38, -0.02);
    [-0.33, 0.33].forEach((hx, hi) => {
      const bar = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.92, 8), mats.chrome, `SnowScoop_Arm_${hi}`);
      bar.position.set(hx, 0.94, -0.02);
      scoop.add(bar);
    });
    scoop.add(scoopPan, scoopLip, uTop);
    garageGroup.add(scoop);

    const spadeHead = makeMesh(new THREE.BoxGeometry(0.26, 0.32, 0.03), mats.blackGutter, 'Garage_SpadeBlade');
    spadeHead.position.set(xE - 0.98, 0.01, zN - 0.16);
    spadeHead.rotation.x = 0.14;
    const spadeShaft = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 1.18, 8), mats.blackGutter, 'Garage_SpadeShaft');
    spadeShaft.position.set(xE - 0.98, 0.57, zN - 0.08);
    spadeShaft.rotation.x = 0.12;
    garageGroup.add(spadeHead, spadeShaft);

    // White coiled extension/water hose lying on ground right at NW Garage corner (-0.21 m grade)
    const nwHose = makeMesh(new THREE.TorusGeometry(0.24, 0.018, 8, 20), mats.whiteTrim, 'Garage_NWCoiledHose');
    nwHose.rotation.x = Math.PI / 2;
    nwHose.scale.set(1.4, 0.85, 1);
    nwHose.position.set(xW - 0.38, -0.20, zN - 0.42);
    garageGroup.add(nwHose);

    // Crisp White Corner Boards on NE, SE & NW Garage corners
    [[xE + 0.01, zN - 0.01], [xE + 0.01, zS], [xW - 0.01, zN - 0.01]].forEach(([cx, cz], i) => {
      const cb = makeMesh(new THREE.BoxGeometry(0.14, gH, 0.14), mats.whiteTrim, `GarCorner_${i}`);
      cb.position.set(cx, gH / 2, cz);
      garageGroup.add(cb);
    });

    // Garage-side South off-white plaster liner & Utility_GarageDoor casing/opener switch built directly in NEW coordinates!
    garageGroup.add(buildSidingSkin({
      axis: 'x', fixedPos: zInS - 0.008, start: xInW, end: xInE, yBottom: 0, yTop: gH,
      thickness: 0.014, openings: [{ s0: -1.27, s1: -0.43, y0: 0, y1: 2.02 }],
      material: mats.wallOffWhite, namePrefix: 'Garage_SouthOffWhiteLiner',
    }));
    addExteriorWindowTrim(garageGroup, { axis: 'x', fixedPos: zInS - 0.025, s0: -1.27, s1: -0.43, y0: 0.0, y1: 2.02, mat: mats.windowSashDark, name: 'GarSide_UtilDoorCasing' });
    const openerSw = makeMesh(new THREE.BoxGeometry(0.09, 0.14, 0.03), mats.awningSilver, 'Garage_OpenerWallSwitch');
    openerSw.position.set(-0.28, 1.56, zInS - 0.02);
    garageGroup.add(openerSw);

    // --- 4b. GARAGE INTERIOR — REMAP ALL WALL-ANCHORED & FLOOR PROPS CLEANLY INTO CALIBRATED 6.80 x 3.47 m BAY ---
    const garageInteriorProps = new THREE.Group();
    garageInteriorProps.name = 'Garage_Interior_Props';
    garageGroup.add(garageInteriorProps);
    {
      const garageGroup = garageInteriorProps;
      const zInS = -9.81;
      const zInN = -13.12;
      const xInE = 0.93;
      const xInW = -5.98;
    // 1. NORTH-EAST SOLAR ENERGY HUB (mounted accurately on NORTH WALL + interior EV box on East wall — gar_in_02, gar_in_03, gar_in_08!)
    // White Solar Inverter on North wall with glowing green status bar + grey lower junction + twin vertical conduits
    const inv = makeMesh(new THREE.BoxGeometry(0.46, 0.56, 0.18), mats.whiteTrim, 'Garage_SolarInverter');
    inv.position.set(0.08, 1.54, zInN + 0.10);
    const invBot = makeMesh(new THREE.BoxGeometry(0.44, 0.14, 0.16), mats.awningSilver, 'Inverter_LowerBox');
    invBot.position.set(0.08, 1.21, zInN + 0.09);
    const invLed = makeMesh(new THREE.BoxGeometry(0.16, 0.032, 0.02), mats.ledGreen, 'Inverter_GreenLED');
    invLed.position.set(0.08, 1.44, zInN + 0.195);
    // Vertical conduits running from ceiling -> inverter -> floor battery
    const condUp1 = makeMesh(new THREE.BoxGeometry(0.06, 0.62, 0.04), mats.awningSilver, 'Inverter_ConduitUp1');
    condUp1.position.set(-0.08, 2.12, zInN + 0.03);
    const condUp2 = makeMesh(new THREE.BoxGeometry(0.06, 0.62, 0.04), mats.awningSilver, 'Inverter_ConduitUp2');
    condUp2.position.set(0.14, 2.12, zInN + 0.03);
    const condDown = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 8), mats.awningSilver, 'Inverter_ConduitDown');
    condDown.position.set(0.08, 0.86, zInN + 0.04);
    garageGroup.add(inv, invBot, invLed, condUp1, condUp2, condDown);

    // White Rectangular Home Solar Battery on floor directly below Inverter with glowing BLUE LED bar (gar_in_03, gar_in_08!)
    const batt = makeMesh(new THREE.BoxGeometry(0.74, 0.50, 0.24), mats.whiteTrim, 'Garage_HomeBattery');
    batt.position.set(0.10, 0.25, zInN + 0.14);
    const battLed = makeMesh(new THREE.BoxGeometry(0.14, 0.024, 0.02), mats.ledBlue, 'Battery_BlueLED');
    battLed.position.set(0.24, 0.40, zInN + 0.265);
    garageGroup.add(batt, battLed);

    // Interior Wall-Mounted EV Controller Box on East wall right beside Garage Door track + curving cable (gar_in_08!)
    const evInBox = makeMesh(new THREE.BoxGeometry(0.14, 0.40, 0.26), mats.whiteTrim, 'Garage_InteriorEVBox');
    evInBox.position.set(xInE - 0.07, 1.52, -12.66);
    const evInLed = makeMesh(new THREE.BoxGeometry(0.02, 0.04, 0.08), mats.ledGreen, 'InteriorEVBox_LED');
    evInLed.position.set(xInE - 0.145, 1.58, -12.66);
    const evInCord = makeMesh(new THREE.CylinderGeometry(0.012, 0.012, 0.72, 6), mats.blackGutter, 'InteriorEV_Cord');
    evInCord.rotation.z = Math.PI / 2;
    evInCord.position.set(0.55, 1.24, zInN + 0.16);
    garageGroup.add(evInBox, evInLed, evInCord);

    // Yellow & Black Kärcher Pressure Washer parked directly West of Home Battery (gar_in_03, gar_in_08!)
    const karch = new THREE.Group();
    karch.name = 'Garage_KarcherWasher';
    karch.position.set(-0.56, 0, zInN + 0.22);
    const kBody = makeMesh(new THREE.BoxGeometry(0.28, 0.46, 0.26), mats.karcherYellow, 'Karcher_Body');
    kBody.position.y = 0.26;
    const kTrim = makeMesh(new THREE.BoxGeometry(0.29, 0.24, 0.27), mats.blackGutter, 'Karcher_Trim');
    kTrim.position.y = 0.36;
    const kHandle = makeMesh(new THREE.BoxGeometry(0.24, 0.40, 0.04), mats.blackGutter, 'Karcher_Handle');
    kHandle.position.set(0, 0.68, -0.09);
    const kWheelL = makeMesh(new THREE.CylinderGeometry(0.085, 0.085, 0.04, 12), mats.karcherYellow, 'Karcher_WheelL');
    kWheelL.rotation.z = Math.PI / 2;
    kWheelL.position.set(-0.15, 0.085, 0.04);
    const kWheelR = kWheelL.clone();
    kWheelR.position.x = 0.15;
    karch.add(kBody, kTrim, kHandle, kWheelL, kWheelR);
    garageGroup.add(karch);

    // 2. TALL WHITE 8-DRAWER FILING TOWER WITH WOOD DRAWER PULLS + LEANING HONEY-WOOD FRAME (gar_in_03, gar_in_08!)
    const fileGroup = new THREE.Group();
    fileGroup.name = 'Garage_8DrawerTower';
    fileGroup.position.set(-1.14, 0, zInN + 0.28);
    const towerBody = makeMesh(new THREE.BoxGeometry(0.46, 1.54, 0.50), mats.whiteTrim, 'DrawerTower_Body');
    towerBody.position.y = 0.77;
    fileGroup.add(towerBody);
    for (let d = 0; d < 8; d++) {
      const dy = 0.11 + d * 0.188;
      const line = makeMesh(new THREE.BoxGeometry(0.462, 0.008, 0.01), mats.awningSilver, `DrawerGap_${d}`);
      line.position.set(0, dy + 0.09, 0.252);
      const pull = makeMesh(new THREE.BoxGeometry(0.14, 0.022, 0.025), mats.porchStepWood, `DrawerPull_${d}`);
      pull.position.set(0, dy, 0.26);
      fileGroup.add(line, pull);
    }
    const towerBox = makeMesh(new THREE.BoxGeometry(0.38, 0.28, 0.36), mats.yellowCardboard, 'DrawerTower_TopBox');
    towerBox.position.set(0, 1.68, 0);
    fileGroup.add(towerBox);
    garageGroup.add(fileGroup);

    // Leaning warm honey-wood folding table/frame directly West of 8-drawer tower (gar_in_03, gar_in_08!)
    const leanWood = makeMesh(new THREE.BoxGeometry(0.12, 1.58, 0.44), mats.porchStepWood, 'Garage_LeaningWoodFrame');
    leanWood.position.set(-1.46, 0.78, zInN + 0.28);
    leanWood.rotation.z = -0.10;
    garageGroup.add(leanWood);

    // 3. NORTH-CENTER WALL: WHITE 2-DOOR CABINET CLEANLY BELOW WINDOW, TEAL BIN/BENCH, BOXES, DARK WARDROBE & WINTER TIRES (gar_in_05, gar_in_08, gar_in_09!)
    const upperCab = makeMesh(new THREE.BoxGeometry(1.16, 0.78, 0.34), mats.whiteTrim, 'Garage_NorthWallCabinet');
    upperCab.position.set(-2.28, 1.12, zInN + 0.19);
    garageGroup.add(upperCab);
    [-2.34, -2.22].forEach((hx, hi) => {
      const h = makeMesh(new THREE.BoxGeometry(0.016, 0.14, 0.03), mats.awningSilver, `NorthCab_Handle_${hi}`);
      h.position.set(hx, 0.90, zInN + 0.37);
      garageGroup.add(h);
    });
    const tealBin = makeMesh(new THREE.BoxGeometry(0.76, 0.36, 0.48), garMats.tealBin, 'Garage_TealBin');
    tealBin.position.set(-2.12, 0.48, zInN + 0.34);
    const lowBox = makeMesh(new THREE.BoxGeometry(0.88, 0.30, 0.50), mats.yellowCardboard, 'Garage_NorthLowBox');
    lowBox.position.set(-2.18, 0.15, zInN + 0.34);
    const topBox = makeMesh(new THREE.BoxGeometry(0.48, 0.38, 0.42), mats.yellowCardboard, 'Garage_NorthMidBox');
    topBox.position.set(-2.46, 0.72, zInN + 0.34);
    garageGroup.add(tealBin, lowBox, topBox);

    // Dark-brown tall cabinet + upright white fridge/cabinet + 4 stacked winter tires + rolled cream foam mat (gar_in_05!)
    const darkCab = makeMesh(new THREE.BoxGeometry(0.86, 1.92, 0.58), mats.darkWoodDoor, 'Garage_NorthDarkCabinet');
    darkCab.position.set(-4.35, 0.96, zInN + 0.32);
    const whiteFridge = makeMesh(new THREE.BoxGeometry(0.62, 1.68, 0.60), mats.whiteTrim, 'Garage_NorthWhiteFridge');
    whiteFridge.position.set(-5.15, 0.84, zInN + 0.32);
    garageGroup.add(darkCab, whiteFridge);

    for (let t = 0; t < 4; t++) {
      const tire = makeMesh(new THREE.TorusGeometry(0.28, 0.105, 10, 18), mats.blackGutter, `WinterTire_${t}`);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(-3.45, 0.105 + t * 0.21, zInN + 0.58);
      garageGroup.add(tire);
    }
    const foamRoll = makeMesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 14), garMats.foamCream, 'Garage_FoamMatRoll');
    foamRoll.rotation.z = Math.PI / 2;
    foamRoll.rotation.y = 0.24;
    foamRoll.position.set(-3.38, 0.92, zInN + 0.58);
    const pinkPile = makeMesh(new THREE.BoxGeometry(0.46, 0.22, 0.38), garMats.pinkCloth, 'Garage_PinkLaundryBasket');
    pinkPile.position.set(-3.92, 1.18, zInN + 0.44);
    garageGroup.add(foamRoll, pinkPile);

    // High North-wall overhead storage shelf running along the West/center bay + red bucket & blue bins (gar_in_05!)
    const nShelf = makeMesh(new THREE.BoxGeometry(4.20, 0.04, 0.42), mats.porchWood, 'Garage_NorthHighShelf');
    nShelf.position.set(-3.80, 2.08, zInN + 0.24);
    const redBkt = makeMesh(new THREE.CylinderGeometry(0.14, 0.11, 0.26, 12), garMats.redCan, 'Garage_ShelfRedBucket');
    redBkt.position.set(-3.10, 2.23, zInN + 0.24);
    const blueBinTop = makeMesh(new THREE.BoxGeometry(0.46, 0.24, 0.36), garMats.blueBox, 'Garage_ShelfBlueBin');
    blueBinTop.position.set(-5.30, 2.22, zInN + 0.24);
    garageGroup.add(nShelf, redBkt, blueBinTop);

    // 4. WEST END WALL: WORKSHOP BENCH, BLUE-AND-WHITE APPLIANCE BOX, WALL SHELVES, STEP STOOL & STEPLADDER (gar_in_04, gar_in_05, gar_in_11!)
    const wBench = makeMesh(new THREE.BoxGeometry(0.66, 0.86, 2.55), mats.porchWood, 'Garage_WestWorkbench');
    wBench.position.set(xInW + 0.34, 0.43, -11.55);
    garageGroup.add(wBench);
    // Two dark-green bins under West workbench + turquoise step stool beside it (gar_in_04, gar_in_11!)
    [-11.85, -11.25].forEach((bz, bi) => {
      const gb = makeMesh(new THREE.BoxGeometry(0.44, 0.42, 0.42), garMats.darkGreenBin, `WestBench_GreenBin_${bi}`);
      gb.position.set(xInW + 0.38, 0.21, bz);
      garageGroup.add(gb);
    });
    const tStool = makeMesh(new THREE.BoxGeometry(0.36, 0.24, 0.32), garMats.tealBin, 'Garage_TurquoiseStepStool');
    tStool.position.set(xInW + 0.92, 0.12, -11.28);
    garageGroup.add(tStool);

    // Signature Blue-and-White AC/Appliance Box sitting prominently on West Workbench (gar_in_04, gar_in_11!)
    const appBox = makeMesh(new THREE.BoxGeometry(0.42, 0.56, 0.86), mats.whiteTrim, 'Garage_ApplianceBox');
    appBox.position.set(xInW + 0.36, 1.14, -11.65);
    const appTop = makeMesh(new THREE.BoxGeometry(0.43, 0.16, 0.87), garMats.blueBox, 'Garage_ApplianceBoxBlueTop');
    appTop.position.set(xInW + 0.36, 1.35, -11.65);
    const appFan = makeMesh(new THREE.CylinderGeometry(0.18, 0.18, 0.02, 16), mats.awningSilver, 'Garage_ApplianceBoxGraphic');
    appFan.rotation.z = Math.PI / 2;
    appFan.position.set(xInW + 0.575, 1.12, -11.78);
    garageGroup.add(appBox, appTop, appFan);

    // Two tiers of West wall open workshop shelves loaded with jugs & cans (gar_in_11!)
    [1.62, 2.02].forEach((sy, si) => {
      const sh = makeMesh(new THREE.BoxGeometry(0.36, 0.035, 3.05), mats.porchWood, `WestWall_Shelf_${si}`);
      sh.position.set(xInW + 0.19, sy, -11.45);
      garageGroup.add(sh);
    });
    [[-12.45, mats.whiteTrim], [-12.05, garMats.blueBox], [-11.55, garMats.redCan], [-10.95, mats.whiteTrim], [-10.45, mats.yellowCardboard]].forEach(([jz, jm], ji) => {
      const jug = makeMesh(new THREE.BoxGeometry(0.22, 0.28, 0.24), jm, `WestShelf_Item_${ji}`);
      jug.position.set(xInW + 0.20, 2.18, jz);
      garageGroup.add(jug);
    });
    // Silver folding step-ladder leaning right in front of West workbench (gar_in_04, gar_in_11!)
    const stepLad = makeMesh(new THREE.BoxGeometry(0.08, 1.24, 0.44), mats.chrome, 'Garage_WestStepLadder');
    stepLad.position.set(xInW + 0.84, 0.62, -10.72);
    stepLad.rotation.z = -0.18;
    garageGroup.add(stepLad);

    // 5. SOUTH WALL PROPS (SE work gear, jerrycans, stacked moving boxes, yellow bags & tall white wardrobe)

    // SE Wall (East of Utility Door, X = 0.08 .. 0.88): hanging beige work jacket, orange-tipped tool, red fuel jerrycan & white bin (gar_in_07, gar_in_14!)
    const bJacket = makeMesh(new THREE.CylinderGeometry(0.11, 0.16, 0.82, 10), garMats.beigeJacket, 'Garage_SEWorkJacket');
    bJacket.scale.set(1.2, 1, 0.52);
    bJacket.position.set(0.56, 1.18, zInS - 0.09);
    const orangeTool = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.92, 8), mats.blackGutter, 'Garage_SEToolShaft');
    orangeTool.position.set(0.36, 1.08, zInS - 0.06);
    const orangeTip = makeMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 8), garMats.orangeGrip, 'Garage_SEToolGrip');
    orangeTip.position.set(0.36, 0.64, zInS - 0.06);
    const redCan = makeMesh(new THREE.BoxGeometry(0.20, 0.36, 0.28), garMats.redCan, 'Garage_RedFuelJerrycan');
    redCan.position.set(0.58, 0.18, zInS - 0.22);
    const whiteTub = makeMesh(new THREE.BoxGeometry(0.46, 0.32, 0.36), mats.whiteTrim, 'Garage_SEWhiteBin');
    whiteTub.position.set(0.18, 0.16, zInS - 0.24);
    garageGroup.add(bJacket, orangeTool, orangeTip, redCan, whiteTub);

    // South-Center (West of Utility Door): Cardboard Moving Boxes + Two Bright Yellow Tote Bags + Tall White 2-Door Wardrobe (gar_in_01, gar_in_04, gar_in_06, gar_in_11!)
    [[-1.36, 0.22, -10.12], [-1.36, 0.64, -10.12], [-1.84, 0.22, -10.10], [-1.84, 0.60, -10.10]].forEach(([cx, cy, cz], i) => {
      const bx = makeMesh(new THREE.BoxGeometry(0.46, 0.40, 0.40), mats.yellowCardboard, `Garage_MovingBox_${i}`);
      bx.position.set(cx, cy, cz);
      garageGroup.add(bx);
    });
    // Two bright yellow shopping/recycling tote bags sitting beside Utility Door & moving boxes (gar_in_01, gar_in_02, gar_in_09!)
    [[-1.08, -10.52], [-1.42, -10.68]].forEach(([tx, tz], ti) => {
      const bag = makeMesh(new THREE.CylinderGeometry(0.20, 0.14, 0.38, 10), garMats.yellowCrate, `Garage_YellowBag_${ti}`);
      bag.scale.set(1.15, 1, 0.78);
      bag.position.set(tx, 0.19, tz);
      garageGroup.add(bag);
    });

    // Tall White 2-Door Storage Wardrobe along South-West wall with silver handles & top blue bin (gar_in_04, gar_in_11!)
    const sWard = makeMesh(new THREE.BoxGeometry(1.65, 2.02, 0.56), mats.whiteTrim, 'Garage_SouthWhiteWardrobe');
    sWard.position.set(-3.38, 1.01, zInS - 0.30);
    garageGroup.add(sWard);
    [-3.44, -3.32].forEach((hx, hi) => {
      const wh = makeMesh(new THREE.BoxGeometry(0.018, 0.18, 0.03), mats.awningSilver, `SouthWard_Handle_${hi}`);
      wh.position.set(hx, 1.05, zInS - 0.595);
      garageGroup.add(wh);
    });
    const wardBlue = makeMesh(new THREE.BoxGeometry(0.52, 0.28, 0.42), garMats.blueBox, 'SouthWard_TopBlueBin');
    wardBlue.position.set(-3.22, 2.16, zInS - 0.30);
    const wardRed = makeMesh(new THREE.BoxGeometry(0.42, 0.34, 0.38), garMats.redCan, 'SouthWard_SideRedBox');
    wardRed.position.set(-4.48, 0.17, zInS - 0.34);
    garageGroup.add(wardBlue, wardRed);

    // 6. CENTER BAY: 3 DETAILED BICYCLES (Commuter, Purple/White City Bike, White/Lime MTB) + WALL-HUNG ROAD BIKE + FOLDED ALUMINUM LADDER (gar_in_02, gar_in_04, gar_in_09, gar_in_11!)
    const bikeSpecs = [
      { x: -1.85, z: -11.42, ry: 0.16, frameMat: mats.blackGutter, seatMat: mats.blackGutter, rack: true, name: 'Garage_Bike_BlackCommuter' },
      { x: -2.85, z: -11.32, ry: -0.14, frameMat: garMats.purpleBike, seatMat: mats.whiteTrim, rack: true, name: 'Garage_Bike_PurpleCity' },
      { x: -3.55, z: -11.55, ry: 0.12, frameMat: mats.whiteTrim, seatMat: mats.blackGutter, rack: false, name: 'Garage_Bike_WhiteSport' },
    ];
    bikeSpecs.forEach((bs, bi) => {
      const bike = new THREE.Group();
      bike.name = bs.name;
      bike.position.set(bs.x, 0, bs.z);
      bike.rotation.y = bs.ry;
      [-0.54, 0.54].forEach((wx, wi) => {
        const tire = makeMesh(new THREE.TorusGeometry(0.32, 0.024, 8, 20), mats.blackGutter, `BikeTire_${bi}_${wi}`);
        tire.position.set(wx, 0.33, 0);
        const rim = makeMesh(new THREE.TorusGeometry(0.285, 0.008, 6, 18), mats.chrome, `BikeRim_${bi}_${wi}`);
        rim.position.set(wx, 0.33, 0);
        bike.add(tire, rim);
      });
      // Diamond tubular frame + fork + seatpost + saddle + handlebars
      const topTube = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.64, 8), bs.frameMat, `BikeTop_${bi}`);
      topTube.rotation.z = Math.PI / 2 - 0.12;
      topTube.position.set(0.04, 0.72, 0);
      const downTube = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.68, 8), bs.frameMat, `BikeDown_${bi}`);
      downTube.rotation.z = 0.78;
      downTube.position.set(0.16, 0.54, 0);
      const seatTube = makeMesh(new THREE.CylinderGeometry(0.016, 0.016, 0.58, 8), bs.frameMat, `BikeSeatTube_${bi}`);
      seatTube.rotation.z = 0.24;
      seatTube.position.set(-0.18, 0.58, 0);
      const fork = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.64, 8), bs.frameMat, `BikeFork_${bi}`);
      fork.rotation.z = 0.28;
      fork.position.set(0.45, 0.62, 0);
      const saddle = makeMesh(new THREE.BoxGeometry(0.22, 0.06, 0.14), bs.seatMat, `BikeSaddle_${bi}`);
      saddle.position.set(-0.24, 0.88, 0);
      const bars = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 0.54, 8), mats.chrome, `BikeBars_${bi}`);
      bars.rotation.x = Math.PI / 2;
      bars.position.set(0.38, 0.94, 0);
      bike.add(topTube, downTube, seatTube, fork, saddle, bars);
      if (bs.rack) {
        const rack = makeMesh(new THREE.BoxGeometry(0.36, 0.025, 0.15), mats.chrome, `BikeRack_${bi}`);
        rack.position.set(-0.52, 0.70, 0);
        const tail = makeMesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), garMats.redCan, `BikeTail_${bi}`);
        tail.position.set(-0.71, 0.68, 0);
        bike.add(rack, tail);
      }
      garageGroup.add(bike);
    });

    // Folded 4-Section Open-Rung Silver Aluminum Multi-Purpose Ladder clearly South of bikes + yellow floor crate (gar_in_04, gar_in_11!)
    const foldLad = new THREE.Group();
    foldLad.name = 'Garage_FoldedAluminumLadder';
    foldLad.position.set(-2.30, 0, -10.36);
    foldLad.rotation.y = 0.28;
    for (let sec = 0; sec < 4; sec++) {
      const sx = (sec - 1.5) * 0.068;
      // Left & right vertical aluminum side stiles + hinge cap
      [-0.16, 0.16].forEach((sz, si) => {
        const stile = makeMesh(new THREE.BoxGeometry(0.042, 0.96, 0.032), mats.chrome, `FoldLad_Stile_${sec}_${si}`);
        stile.position.set(sx, 0.48, sz);
        foldLad.add(stile);
      });
      // 4 open horizontal aluminum rungs
      [0.18, 0.42, 0.66, 0.90].forEach((ry, ri) => {
        const rung = makeMesh(new THREE.BoxGeometry(0.028, 0.028, 0.30), mats.chrome, `FoldLad_Rung_${sec}_${ri}`);
        rung.position.set(sx, ry, 0);
        foldLad.add(rung);
      });
    }
    garageGroup.add(foldLad);
    const yCrate = makeMesh(new THREE.BoxGeometry(0.46, 0.34, 0.34), garMats.yellowCrate, 'Garage_YellowFloorCrate');
    yCrate.position.set(-3.75, 0.17, -10.62);
    garageGroup.add(yCrate);
    }
    remapRoomGroup(
      garageInteriorProps,
      { x0: -5.98, x1: 0.93, z0: -13.12, z1: -9.81 },
      { x0: xInW, x1: xInE, z0: zInN, z1: zInS },
      { ceilHDelta: gH - 2.42 }
    );
    garageInteriorProps.position.y = -0.12; // Rest all garage floor items cleanly on -0.12 m concrete slab!

    // 7. OVERHEAD CEILING FLUORESCENT FIXTURES, WARM DOOR LAMP & GARAGE DOOR TRACKS/OPENER
    [garDoorZ0 - 0.01, garDoorZ1 + 0.01].forEach((tz, ti) => {
      const trk = makeMesh(new THREE.BoxGeometry(2.65, 0.055, 0.045), mats.blackGutter, `Garage_DoorTrack_${ti}`);
      trk.position.set(xInE - 1.32, 2.16, tz);
      garageRoofGroup.add(trk);
    });
    const rail = makeMesh(new THREE.BoxGeometry(2.95, 0.05, 0.06), mats.chrome, 'Garage_OpenerRail');
    rail.position.set(xInE - 1.48, 2.24, garDoorMidZ);
    const opener = makeMesh(new THREE.BoxGeometry(0.44, 0.16, 0.24), mats.blackGutter, 'Garage_OpenerMotor');
    opener.position.set(xInE - 2.98, 2.20, garDoorMidZ);
    garageRoofGroup.add(rail, opener);

    [[-4.10, -11.65], [-2.00, -12.00]].forEach(([fx, fz], fi) => {
      const housing = makeMesh(new THREE.BoxGeometry(1.26, 0.06, 0.18), mats.whiteTrim, `Garage_FluorHousing_${fi}`);
      housing.position.set(fx, gH - 0.03, fz);
      const diffuser = makeMesh(new THREE.BoxGeometry(1.20, 0.03, 0.14), garMats.fluorLight, `Garage_FluorTube_${fi}`);
      diffuser.position.set(fx, gH - 0.065, fz);
      garageRoofGroup.add(housing, diffuser);
    });
    const doorLamp = makeMesh(new THREE.BoxGeometry(0.28, 0.08, 0.28), garMats.fluorLight, 'Garage_EastCeilingLamp');
    doorLamp.position.set(xInE - 1.38, gH - 0.04, garDoorMidZ);
    garageRoofGroup.add(doorLamp);

    // --- 4c. GARAGE + UTILITY CORRIDOR PITCHED GABLE ROOF & GOOSENECK NE DOWNSPOUT ---
    const garCeil = makeMesh(new THREE.BoxGeometry(gW, 0.06, gD), mats.wallOffWhite, 'Garage_InteriorCeiling');
    garCeil.position.set((xW + xE) / 2, gH + 0.03, (zN + zS) / 2);
    garCeil.castShadow = false;
    garageRoofGroup.add(garCeil);

    const garHalfSpan = (xE - xW) / 2;            // 3.65 m
    const garRidgeX = (xW + xE) / 2;              // -2.85 m
    const garEaveY = 2.50;
    const garRidgeY = 3.44;                       // Top ~3.56 m above ground (matches LiDAR 3.56 m!)
    const garRise = garRidgeY - garEaveY;
    const garPitch = Math.atan2(garRise, garHalfSpan);
    const garOverhangX = EXTERIOR.garageOverhang; // 0.38 m (exact user measurement!)
    const garSlopeRun = garHalfSpan + garOverhangX;
    const garSlopeLen = garSlopeRun / Math.cos(garPitch);
    const garRoofZ0 = zN - 0.30;                  // -14.00 (matches LiDAR -13.96!)
    const garRoofZ1 = EXTERIOR.zHouseN;           // -8.06 (joins cleanly against Main House North gable!)
    const garRoofLen = garRoofZ1 - garRoofZ0;
    const garRoofZMid = (garRoofZ0 + garRoofZ1) / 2;
    const grT = 0.12;

    // North Yellow-Siding Gable Triangle + Twin Dark Slotted Peak Vents
    const gTriShape = new THREE.Shape();
    gTriShape.moveTo(xW, gH - 0.02);
    gTriShape.lineTo(xE, gH - 0.02);
    gTriShape.lineTo(garRidgeX, garRidgeY);
    gTriShape.closePath();
    const gTriGeo = new THREE.ExtrudeGeometry(gTriShape, { depth: 0.16, bevelEnabled: false });
    const gTriUv = gTriGeo.attributes.uv;
    for (let i = 0; i < gTriUv.count; i++) gTriUv.setXY(i, gTriUv.getX(i) * 0.35, gTriUv.getY(i) * 0.35);
    gTriUv.needsUpdate = true;
    const gTriMesh = makeMesh(gTriGeo, mats.yellowSiding, 'Garage_NorthGableTri');
    gTriMesh.position.z = zN - 0.01;
    garageRoofGroup.add(gTriMesh);

    [-0.22, 0.22].forEach((vx, vi) => {
      const pv = makeMesh(new THREE.BoxGeometry(0.11, 0.18, 0.03), mats.darkWoodDoor, `Garage_GablePeakVent_${vi}`);
      pv.position.set(garRidgeX + vx, garRidgeY - 0.24, zN - 0.02);
      garageRoofGroup.add(pv);
    });

    // East & West Corrugated Black Metal Gable Roof Slopes + Double-Stepped Crisp White North Bargeboards!
    [-1, 1].forEach((side, i) => {
      const slope = makeMesh(new THREE.BoxGeometry(garSlopeLen, grT, garRoofLen), mats.corrugatedRoof, `Garage_GableSlope_${i}`);
      slope.position.set(
        garRidgeX + side * (garSlopeRun / 2) + side * Math.sin(garPitch) * (grT / 2),
        garRidgeY - (garSlopeRun / 2) * Math.tan(garPitch) + Math.cos(garPitch) * (grT / 2),
        garRoofZMid
      );
      slope.rotation.z = -side * garPitch;
      garageRoofGroup.add(slope);

      // Double-stepped white bargeboards (gar_out_02, gar_out_03!)
      const barge = makeMesh(new THREE.BoxGeometry(garSlopeLen + 0.08, 0.24, 0.05), mats.whiteTrim, `Garage_NorthBarge_${i}`);
      barge.position.set(
        garRidgeX + side * (garSlopeRun / 2),
        garRidgeY - (garSlopeRun / 2) * Math.tan(garPitch) + 0.02,
        garRoofZ0
      );
      barge.rotation.z = -side * garPitch;
      garageRoofGroup.add(barge);

      const eaveX = garRidgeX + side * garSlopeRun;
      const eaveH = garRidgeY - garSlopeRun * Math.tan(garPitch);
      // White eave soffit underside + fascia + black gutter
      const gSoffit = makeMesh(new THREE.BoxGeometry(garOverhangX + 0.06, 0.028, garRoofLen), mats.whiteTrim, `Garage_EaveSoffit_${i}`);
      gSoffit.position.set((eaveX + (side < 0 ? xW : xE)) / 2, eaveH - 0.04, garRoofZMid);
      const fascia = makeMesh(new THREE.BoxGeometry(0.05, 0.16, garRoofLen), mats.whiteTrim, `Garage_EaveFascia_${i}`);
      fascia.position.set(eaveX, eaveH - 0.03, garRoofZMid);
      const gutter = makeMesh(new THREE.CylinderGeometry(0.052, 0.052, garRoofLen + 0.04, 10), mats.blackGutter, `Garage_EaveGutter_${i}`);
      gutter.rotation.x = Math.PI / 2;
      gutter.position.set(eaveX + side * 0.06, eaveH - 0.04, garRoofZMid - 0.02);
      garageRoofGroup.add(gSoffit, fascia, gutter);
    });

    const garRidgeCap = makeMesh(new THREE.BoxGeometry(0.24, 0.08, garRoofLen + 0.06), mats.blackGutter, 'Garage_RidgeCap');
    garRidgeCap.position.set(garRidgeX, garRidgeY + 0.08, garRoofZMid);
    garageRoofGroup.add(garRidgeCap);

    // Authentic S-Bend Gooseneck Black Downspout + White PVC Ground Sleeve at Garage NE Corner
    addGooseneckDownspout(garageGroup, {
      xWall: xE + 0.01, zPos: zN + 0.08, outDir: 1, eaveOut: garOverhangX, gutterY: 2.38,
      blackMat: mats.blackGutter, whitePvcMat: mats.whiteTrim, name: 'Garage_Downspout_NE',
    });

    // --- 4d. SEPARATE LOWER COVERED FIREWOOD CARPORT LEAN-TO ROOF + EXPOSED RAFTERS ---
    const cpX0 = EXTERIOR.xCarportW - 0.38; // -10.26 (exact 38 cm overhang, matches LiDAR -10.51 incl. gutter!)
    const cpX1 = xW;                         // -6.50
    const cpZ0 = EXTERIOR.zCarportN - 0.38;  // -12.48 (matches LiDAR -12.61!)
    const cpZ1 = EXTERIOR.zHouseN - 0.01;    // -8.07 (stops cleanly behind outer North face of Sunroom brick wall!)
    const cpW = cpX1 - cpX0;
    const cpD = cpZ1 - cpZ0;
    const cpSlope = 0.045;

    const cpRoof = makeMesh(new THREE.BoxGeometry(cpW, 0.10, cpD), mats.corrugatedRoof, 'Carport_LeanTo_Roof');
    cpRoof.position.set((cpX0 + cpX1) / 2, 2.34, (cpZ0 + cpZ1) / 2);
    cpRoof.rotation.z = cpSlope;
    garageRoofGroup.add(cpRoof);

    const cpSoffit = makeMesh(new THREE.BoxGeometry(cpW - 0.04, 0.025, cpD - 0.04), mats.whiteTrim, 'Carport_WhiteSoffit');
    cpSoffit.position.set((cpX0 + cpX1) / 2, 2.28, (cpZ0 + cpZ1) / 2);
    cpSoffit.rotation.z = cpSlope;
    garageRoofGroup.add(cpSoffit);

    // 6 Exposed Painted Pale-Cream Wooden Ceiling Rafter Beams underneath Carport Roof (gar_out_05_carport_in2.jpg!)
    for (let b = 0; b < 6; b++) {
      const bz = cpZ0 + 0.25 + b * ((cpD - 0.50) / 5);
      const beam = makeMesh(new THREE.BoxGeometry(cpW - 0.08, 0.11, 0.055), mats.wallOffWhite, `Carport_CeilingBeam_${b}`);
      beam.position.set((cpX0 + cpX1) / 2, 2.22, bz);
      beam.rotation.z = cpSlope;
      garageRoofGroup.add(beam);
    }

    const cpFasN = makeMesh(new THREE.BoxGeometry(cpW + 0.04, 0.18, 0.05), mats.whiteTrim, 'Carport_FasciaN');
    cpFasN.position.set((cpX0 + cpX1) / 2, 2.31, cpZ0);
    cpFasN.rotation.z = cpSlope;
    const cpFasW = makeMesh(new THREE.BoxGeometry(0.05, 0.18, cpD + 0.04), mats.whiteTrim, 'Carport_FasciaW');
    cpFasW.position.set(cpX0, 2.25, (cpZ0 + cpZ1) / 2);
    const cpGutterN = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, cpW + 0.06, 10), mats.blackGutter, 'Carport_NorthGutter');
    cpGutterN.rotation.z = Math.PI / 2 + cpSlope;
    cpGutterN.position.set((cpX0 + cpX1) / 2, 2.27, cpZ0 - 0.06);
    garageRoofGroup.add(cpFasN, cpFasW, cpGutterN);

    // Iconic black downspout dropping from Garage West gutter -> Carport gutter -> angling into Green Rain Barrel
    const dsDrop = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 10), mats.blackGutter, 'Carport_UpperDropPipe');
    dsDrop.position.set(xW - 0.44, 2.46, cpZ0 - 0.06);
    garageRoofGroup.add(dsDrop);
    const dsAngled = makeMesh(new THREE.CylinderGeometry(0.034, 0.034, 1.35, 10), mats.blackGutter, 'Carport_AngledDownspout');
    dsAngled.position.set(xW - 0.22, 1.94, cpZ0 - 0.44);
    dsAngled.rotation.x = 0.62;
    const dsVert = makeMesh(new THREE.CylinderGeometry(0.034, 0.034, 1.36, 10), mats.blackGutter, 'Carport_BarrelDownspout');
    dsVert.position.set(xW - 0.22, 0.80, cpZ0 - 0.82);
    const dsBoot = makeMesh(new THREE.CylinderGeometry(0.042, 0.042, 0.32, 10), mats.whiteTrim, 'Carport_BarrelGroundPVC');
    dsBoot.position.set(xW - 0.22, 0.00, cpZ0 - 0.82);
    carportGroup.add(dsAngled, dsVert, dsBoot);

    // ==================== 5. COVERED FIREWOOD CARPORT / LEAN-TO (at true DTM -0.22 m paver grade!) ====================
    {
      const x0 = EXTERIOR.xCarportW; // -9.88
      const x1 = EXTERIOR.xGarW;     // -6.50
      const z0 = EXTERIOR.zCarportN; // -12.10
      const z1 = EXTERIOR.zHouseN;   // -8.06 (outer North face of Sunroom wall!)
      carportGroup.position.y = -0.22; // Rest carport pavers & props cleanly on real NW DTM ground grade!

      // Concrete paver patio floor (thick skirt embedding down into sloped NW lawn!)
      const pavers = makeMesh(new THREE.BoxGeometry(x1 - x0 + 0.35, 0.22, (NORTH.zKitN - z0) + 0.35), mats.paverFloor, 'Carport_ConcretePavers');
      pavers.position.set((x0 + x1) / 2 - 0.10, -0.10, (z0 + NORTH.zKitN) / 2 - 0.10);
      pavers.castShadow = false;
      carportGroup.add(pavers);

      // Butter-yellow vertical siding exterior cladding over the Carport-facing North face of Sunroom Brick Wall
      const cpSouthSiding = makeMesh(new THREE.BoxGeometry(x1 - x0, gH + 0.14, 0.024), mats.yellowSiding, 'Carport_SouthYellowWall');
      cpSouthSiding.position.set((x0 + x1) / 2, gH / 2 + 0.10, z1 - 0.015);
      carportGroup.add(cpSouthSiding);

      // Crisp white square corner column on concrete plinth supporting the Carport lean-to roof (rises to 2.28 m soffit!)
      const plinth = makeMesh(new THREE.BoxGeometry(0.24, 0.32, 0.24), mats.concretePlinth, 'Carport_PostPlinth');
      plinth.position.set(x0 + 0.18, 0.16, z0 + 0.18);
      const post = makeMesh(new THREE.BoxGeometry(0.11, 2.24, 0.11), mats.whiteTrim, 'Carport_CornerPost');
      post.position.set(x0 + 0.18, 1.38, z0 + 0.18);
      carportGroup.add(plinth, post);

      // Long Silver Aluminum Extension Ladder mounted horizontally high on Carport South Yellow Wall
      const ladGroup = new THREE.Group();
      ladGroup.name = 'Carport_WallAluminumLadder';
      ladGroup.position.set((x0 + x1) / 2 + 0.05, 1.88, z1 - 0.09);
      [-0.17, 0.17].forEach((ly, li) => {
        const railL = makeMesh(new THREE.BoxGeometry(2.55, 0.032, 0.045), mats.chrome, `CarportLad_Rail_${li}`);
        railL.position.y = ly;
        ladGroup.add(railL);
      });
      for (let r = -1.15; r <= 1.15; r += 0.23) {
        const rung = makeMesh(new THREE.BoxGeometry(0.026, 0.34, 0.026), mats.chrome, `CarportLad_Rung_${Math.round((r + 2) * 10)}`);
        rung.position.x = r;
        ladGroup.add(rung);
      }
      carportGroup.add(ladGroup);

      // MASSIVE Split Birch Firewood Wall Stacked on Wooden Euro-Pallet + Crumpled Blue Tarp Top
      const fwGroup = new THREE.Group();
      fwGroup.name = 'Carport_SplitFirewoodStack';
      fwGroup.position.set(x1 - 1.18, 0.01, z1 - 0.68);
      const palBase = makeMesh(new THREE.BoxGeometry(1.88, 0.12, 0.92), garMats.palletWood, 'Firewood_EuroPallet');
      palBase.position.y = 0.06;
      fwGroup.add(palBase);
      for (let row = 0; row < 11; row++) {
        const yRow = 0.18 + row * 0.135;
        const cols = row % 2 === 0 ? 11 : 10;
        for (let c = 0; c < cols; c++) {
          const lx = -0.82 + (c / (cols - 1)) * 1.64 + ((row * 7 + c * 3) % 5 - 2) * 0.008;
          const rLog = 0.058 + ((row + c * 5) % 4) * 0.008;
          const logLen = 0.78 + ((row * 3 + c) % 3) * 0.04;
          const logMat = (row + c) % 3 === 0 ? garMats.birchBark : garMats.birchLogEnd;
          const log = makeMesh(new THREE.CylinderGeometry(rLog, rLog * 1.05, logLen, 6), logMat, `Carport_Log_${row}_${c}`);
          log.rotation.x = Math.PI / 2;
          log.rotation.z = ((row + c) % 5 - 2) * 0.05;
          log.position.set(lx, yRow, 0);
          fwGroup.add(log);
        }
      }
      const tarpMain = makeMesh(new THREE.BoxGeometry(0.95, 0.08, 0.96), mats.blueTarp, 'Carport_BlueTarp');
      tarpMain.position.set(0.48, 1.66, 0.02);
      tarpMain.rotation.z = -0.08;
      fwGroup.add(tarpMain);
      carportGroup.add(fwGroup);

      // Spare Upright Wooden Euro-Pallet leaning against South-West Carport wall
      const sparePal = makeMesh(new THREE.BoxGeometry(0.14, 1.15, 0.82), garMats.palletWood, 'Carport_LeaningEuroPallet');
      sparePal.position.set(x0 + 0.14, 0.58, z1 - 0.52);
      sparePal.rotation.z = -0.16;
      carportGroup.add(sparePal);

      // Weathered Wooden Garden Potting Bench holding Large & Small White Flower Pots
      const potBench = new THREE.Group();
      potBench.name = 'Carport_PottingBench';
      potBench.position.set(x1 - 1.02, 0.01, z0 + 1.48);
      const pbTop = makeMesh(new THREE.BoxGeometry(0.98, 0.05, 0.48), mats.trellisWood, 'PotBench_Top');
      pbTop.position.y = 0.52;
      potBench.add(pbTop);
      [[-0.42, -0.18], [0.42, -0.18], [-0.42, 0.18], [0.42, 0.18]].forEach(([lx, lz], li) => {
        const leg = makeMesh(new THREE.BoxGeometry(0.05, 0.52, 0.05), mats.trellisWood, `PotBench_Leg_${li}`);
        leg.position.set(lx, 0.26, lz);
        potBench.add(leg);
      });
      const bigWhitePot = makeMesh(new THREE.CylinderGeometry(0.20, 0.14, 0.34, 16), mats.whiteTrim, 'PotBench_BigWhitePot');
      bigWhitePot.position.set(-0.08, 0.71, 0.02);
      const smallWhitePot = makeMesh(new THREE.CylinderGeometry(0.11, 0.09, 0.16, 14), mats.whiteTrim, 'PotBench_SmallPot');
      smallWhitePot.position.set(0.26, 0.62, 0.04);
      potBench.add(bigWhitePot, smallWhitePot);
      carportGroup.add(potBench);

      // Grey Steel Wheelbarrow (skottkärra) with Pink Handle Grips + Black Leaf Basket Inside
      const wb = new THREE.Group();
      wb.name = 'Carport_Wheelbarrow';
      wb.position.set(x0 + 1.25, 0.01, z0 + 1.65);
      wb.rotation.y = 0.42;
      const wbTub = makeMesh(new THREE.CylinderGeometry(0.36, 0.24, 0.28, 12), garMats.wbGrey, 'WB_Tub');
      wbTub.scale.set(1.22, 1, 0.88);
      wbTub.position.set(0, 0.48, 0);
      const wbWheel = makeMesh(new THREE.CylinderGeometry(0.17, 0.17, 0.08, 14), mats.blackGutter, 'WB_Wheel');
      wbWheel.rotation.x = Math.PI / 2;
      wbWheel.position.set(0.46, 0.17, 0);
      [-0.22, 0.22].forEach((hz, hi) => {
        const hBar = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 1.15, 8), mats.chrome, `WB_Handle_${hi}`);
        hBar.rotation.z = Math.PI / 2 - 0.12;
        hBar.position.set(-0.14, 0.44, hz);
        const grip = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), mats.sledPink, `WB_PinkGrip_${hi}`);
        grip.rotation.z = Math.PI / 2 - 0.12;
        grip.position.set(-0.66, 0.50, hz);
        const leg = makeMesh(new THREE.BoxGeometry(0.025, 0.38, 0.025), mats.chrome, `WB_Leg_${hi}`);
        leg.position.set(-0.22, 0.19, hz * 0.85);
        wb.add(hBar, grip, leg);
      });
      const leafBkt = makeMesh(new THREE.CylinderGeometry(0.22, 0.16, 0.24, 16, 1, true), mats.blackGutter, 'WB_BlackLeafBasket');
      leafBkt.material = mats.blackGutter.clone();
      leafBkt.material.side = THREE.DoubleSide;
      leafBkt.position.set(-0.02, 0.69, 0);
      leafBkt.rotation.z = 0.10;
      const leafBktBot = makeMesh(new THREE.CircleGeometry(0.16, 16), mats.blackGutter, 'WB_BlackLeafBasketBot');
      leafBktBot.rotation.x = -Math.PI / 2;
      leafBktBot.position.set(-0.02, 0.58, 0);
      wb.add(wbTub, wbWheel, leafBkt, leafBktBot);
      carportGroup.add(wb);

      // Loose Lumber Planks stacked flat on pavers + Two Round Concrete Parasol Base Weights
      [0, 0.12, 0.24].forEach((oz, li) => {
        const plk = makeMesh(new THREE.BoxGeometry(1.35, 0.045, 0.10), garMats.palletWood, `Carport_LoosePlank_${li}`);
        plk.position.set(x0 + 1.55, 0.035, z0 + 0.92 + oz);
        plk.rotation.y = 0.08;
        carportGroup.add(plk);
      });
      [[x0 + 0.28, z0 + 0.68], [x0 + 0.38, z1 - 1.25]].forEach(([ux, uz], ui) => {
        const base = makeMesh(new THREE.CylinderGeometry(0.24, 0.26, 0.075, 18), mats.concretePlinth, `Carport_ParasolBase_${ui}`);
        base.position.set(ux, 0.05, uz);
        const tube = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.26, 10), mats.awningSilver, `Carport_ParasolTube_${ui}`);
        tube.position.set(ux, 0.18, uz);
        carportGroup.add(base, tube);
      });

      // Green Rainwater Barrel + Open Diamond Trellis + Leaning Spades & Rakes against Garage West Wall
      const barrel = makeMesh(new THREE.CylinderGeometry(0.32, 0.27, 0.78, 18), mats.greenBarrel, 'Carport_GreenRainBarrel');
      barrel.position.set(x1 - 0.42, 0.39, z0 - 0.48);
      const barrelLid = makeMesh(new THREE.CylinderGeometry(0.30, 0.35, 0.06, 18), mats.greenBarrel, 'Carport_RainBarrelLid');
      barrelLid.position.set(x1 - 0.42, 0.80, z0 - 0.48);
      carportGroup.add(barrel, barrelLid);

      const cpTrellis = createDiamondTrellis({
        width: 0.64, height: 1.48, frameMat: mats.darkWoodDoor, latticeMat: mats.darkWoodDoor, name: 'Carport_OpenDiamondTrellis',
      });
      cpTrellis.rotation.y = Math.PI / 2;
      cpTrellis.position.set(x1 - 0.22, 0.76, z0 - 0.04);
      carportGroup.add(cpTrellis);

      [[z0 + 0.52, mats.blackGutter], [z0 + 0.88, garMats.blueBox], [z0 + 1.22, mats.trellisWood]].forEach(([tz, tm], ti) => {
        const sh = makeMesh(new THREE.CylinderGeometry(0.014, 0.014, 1.32, 8), tm, `Carport_GardenTool_${ti}`);
        sh.position.set(x1 - 0.22, 0.66, tz);
        sh.rotation.z = -0.08;
        carportGroup.add(sh);
      });
    }
  }

  // ==================== 6. GARAGE INTERIOR LIGHTS ====================
  const lights = {};
  if (includeLights) {
    const garL = new THREE.PointLight(0xfff4dd, 2.8, 9.2, 1.35);
    garL.position.set(-1.90, 2.20, -11.75);
    const garL2 = new THREE.PointLight(0xf6f9ff, 2.2, 8.0, 1.4);
    garL2.position.set(-4.40, 2.20, -11.75);
    garageGroup.add(garL, garL2);
    lights.garage = garL;
    lights.garage2 = garL2;
  }

  return {
    root,
    fullRoofGroup,
    garageRoofGroup,
    facadesGroup,
    exteriorFacades,
    porchGroup,
    garageGroup,
    carportGroup,
    doors: extDoors,
    lights,
  };
}
