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

// Photogrammetry-calibrated Exterior & Garage Constants (meters, true 8.42 m main house width!)
export const EXTERIOR = {
  xHouseW: HOUSE.xMin - HOUSE.extT, // -3.91
  xHouseE: HOUSE.xMax + HOUSE.extT, // +4.51 (Main house exterior width = 8.42 m!)
  zHouseN: NORTH.zKitN - HOUSE.extT, // -8.16
  zHouseS: HOUSE.zMax + HOUSE.extT, // +7.51 (Main house exterior length = 15.67 m!)
  ridgeX: 0.30,                     // Centered on Main House (-3.91 + 4.51)/2
  eaveY: 2.62,                      // Main house wall-plate eave height
  ridgeY: 5.36,                     // Authentic 33.1-deg Swedish gable pitch (clears Attic Loft cleanly!)
  xGarE: 1.01,                      // Garage front wall (recessed 3.50 m West of East house facade)
  xGarW: -6.00,                     // Garage back wall (7.01 m deep!)
  zGarS: NORTH.zUtilN,              // -9.65 (shared wall with 1.65 m wide Yellow Utility Corridor)
  zGarN: -13.20,                    // North exterior wall of Garage (3.55 m wide!)
  xCarportW: NORTH.xSunW,           // -8.80 (flush with Sunroom & Wooden Deck West edge!)
  zCarportN: -11.30,                // North edge of Covered Firewood Carport
  porchZ0: -4.15,                   // Front Porch #45 North edge (centered on Z = -3.00!)
  porchZ1: -1.85,                   // Front Porch #45 South edge (2.30 m wide)
  porchX1: 5.86,                    // Front Porch #45 East front edge (1.35 m deep)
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

// Crisp white Swedish exterior window trim surround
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
  const deckWoodTex = createWoodGrainTexture(124, 90, 58, 590);

  const mats = {
    yellowSiding: new THREE.MeshStandardMaterial({ name: 'Swedish_YellowSiding', map: sidingTex, roughness: 0.78 }),
    roofTile: new THREE.MeshStandardMaterial({ name: 'Black_ConcreteRoofTiles', map: roofTileTex, roughness: 0.55, metalness: 0.08 }),
    corrugatedRoof: new THREE.MeshStandardMaterial({ name: 'Garage_BlackMetalRoof', map: corrugatedTex, roughness: 0.42, metalness: 0.32 }),
    solarPanel: new THREE.MeshStandardMaterial({ name: 'Solar_MonocrystallinePanel', map: solarTex, roughness: 0.16, metalness: 0.42 }),
    whiteTrim: new THREE.MeshStandardMaterial({ name: 'Exterior_WhiteTrim', color: 0xf4f4f0, roughness: 0.48 }),
    concretePlinth: new THREE.MeshStandardMaterial({ name: 'Foundation_ConcretePlinth', color: 0x9fa19c, roughness: 0.9 }),
    concreteFloor: new THREE.MeshStandardMaterial({ name: 'Garage_ConcreteSlab', color: 0x8d8c86, roughness: 0.88 }),
    paverFloor: new THREE.MeshStandardMaterial({ name: 'Carport_ConcretePavers', map: paverTex, roughness: 0.85 }),
    blackGutter: new THREE.MeshStandardMaterial({ name: 'Exterior_BlackMetal', color: 0x1d2025, roughness: 0.38, metalness: 0.65 }),
    darkWoodDoor: new THREE.MeshStandardMaterial({ name: 'Garage_DarkBrownDoor', map: darkWoodTex, roughness: 0.58 }),
    porchWood: new THREE.MeshStandardMaterial({ name: 'Porch_WarmTimber', map: deckWoodTex, roughness: 0.68 }),
    num45: new THREE.MeshStandardMaterial({ name: 'Porch_HouseNumber45', map: num45Tex, roughness: 0.65 }),
    wallOffWhite: new THREE.MeshStandardMaterial({ name: 'Garage_InteriorWall', color: 0xe6e4dc, roughness: 0.88 }),
    firewood: new THREE.MeshStandardMaterial({ name: 'Carport_Firewood', color: 0xba8d58, roughness: 0.88 }),
    glassFrosted: new THREE.MeshStandardMaterial({ name: 'Garage_FrostedWindow', color: 0xd0dfe8, roughness: 0.32, transparent: true, opacity: 0.72, side: THREE.DoubleSide }),
    skylightGlass: new THREE.MeshStandardMaterial({ name: 'Exterior_VeluxGlass', color: 0x627c98, roughness: 0.12, metalness: 0.45 }),
    greenBarrel: new THREE.MeshStandardMaterial({ name: 'RainBarrel_Green', color: 0x2c8a66, roughness: 0.42 }),
    sledPink: new THREE.MeshStandardMaterial({ name: 'Sled_Pink', color: 0xd84c7a, roughness: 0.35 }),
    sledBlue: new THREE.MeshStandardMaterial({ name: 'Sled_Blue', color: 0x2464c2, roughness: 0.35 }),
    ledGreen: new THREE.MeshStandardMaterial({ name: 'Inverter_GreenLED', color: 0x2ee868, emissive: 0x20d658, emissiveIntensity: 2.2 }),
    ledBlue: new THREE.MeshStandardMaterial({ name: 'Battery_BlueLED', color: 0x3b82f6, emissive: 0x2563eb, emissiveIntensity: 2.2 }),
    yellowCardboard: new THREE.MeshStandardMaterial({ name: 'Garage_CardboardBox', color: 0xb58d58, roughness: 0.86 }),
    karcherYellow: new THREE.MeshStandardMaterial({ name: 'Garage_KarcherYellow', color: 0xefc620, roughness: 0.38 }),
    chrome: new THREE.MeshStandardMaterial({ name: 'Garage_Chrome', color: 0xd2d6dc, roughness: 0.25, metalness: 0.82 }),
    blueTarp: new THREE.MeshStandardMaterial({ name: 'Carport_BlueTarp', color: 0x2052a6, roughness: 0.6 }),
  };

  // Dedicated toggleable groups so Roof & Exterior Facades work seamlessly in Cutaway vs Full Exterior!
  const fullRoofGroup = new THREE.Group();
  fullRoofGroup.name = 'Full_House_Exterior_Roof';
  root.add(fullRoofGroup);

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
    // Grey concrete plinth
    const plinth = makeMesh(new THREE.BoxGeometry(0.05, 0.30, EXTERIOR.zHouseS - EXTERIOR.zHouseN), mats.concretePlinth, 'Plinth_East');
    plinth.position.set(xE, 0.01, (EXTERIOR.zHouseN + EXTERIOR.zHouseS) / 2);
    g.add(plinth);

    const eastOps = [
      { s0: -6.65, s1: -5.25, y0: 0.82, y1: 2.06 }, // Kitchen Window
      { s0: -3.50, s1: -2.50, y0: 0.00, y1: 2.08 }, // Front Entry Door
      { s0: -1.04, s1: -0.20, y0: 0.88, y1: 2.04 }, // Main Bath Window (cleanly South of NE corner shower!)
      { s0: 1.10, s1: 2.50, y0: 0.82, y1: 2.06 },   // Dining Hall Window
      { s0: 5.15, s1: 6.25, y0: 0.82, y1: 2.06 },   // Bedroom 1 Window
    ];
    g.add(buildSidingSkin({
      axis: 'z', fixedPos: xE, start: EXTERIOR.zHouseN, end: EXTERIOR.zHouseS,
      yBottom: 0.14, yTop: EXTERIOR.eaveY, openings: eastOps, material: mats.yellowSiding, namePrefix: 'Siding_East',
    }));

    // Crisp white Swedish window casings on all 4 East windows
    eastOps.filter((o) => o.y0 > 0.1).forEach((o, i) => {
      addExteriorWindowTrim(g, { axis: 'z', fixedPos: xE + 0.015, ...o, mat: mats.whiteTrim, name: `ExtWinTrim_E_${i}` });
    });

    // White corner boards & black downspouts at SE & NE corners
    [EXTERIOR.zHouseN + 0.06, EXTERIOR.zHouseS - 0.06].forEach((cz, i) => {
      const cb = makeMesh(new THREE.BoxGeometry(0.05, EXTERIOR.eaveY - 0.12, 0.14), mats.whiteTrim, `CornerBoard_E_${i}`);
      cb.position.set(xE + 0.015, EXTERIOR.eaveY / 2 + 0.06, cz);
      g.add(cb);
      const pipe = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, EXTERIOR.eaveY, 10), mats.blackGutter, `Downspout_E_${i}`);
      pipe.position.set(xE + 0.08, EXTERIOR.eaveY / 2, cz + (i === 0 ? 0.14 : -0.14));
      g.add(pipe);
    });

    // Outdoor White Heat-Pump Condenser Unit on East facade between Dining Hall & Main Bath windows (cal_east_porch.jpg!)
    const hp = makeMesh(new THREE.BoxGeometry(0.32, 0.56, 0.78), mats.whiteTrim, 'Exterior_HeatPump_Condenser');
    hp.position.set(xE + 0.22, 0.58, 0.18);
    g.add(hp);
    const hpFan = makeMesh(new THREE.CylinderGeometry(0.20, 0.20, 0.02, 18), mats.blackGutter, 'HeatPump_FanGrille');
    hpFan.rotation.z = Math.PI / 2;
    hpFan.position.set(xE + 0.39, 0.58, 0.04);
    g.add(hpFan);

    exteriorFacades.east = g;
    facadesGroup.add(g);
  }

  // 1b. West Backyard Facade (X = -2.91)
  {
    const g = new THREE.Group();
    g.name = 'Facade_West_Yellow';
    const xW = EXTERIOR.xHouseW - 0.01;
    const plinth = makeMesh(new THREE.BoxGeometry(0.05, 0.30, EXTERIOR.zHouseS - EXTERIOR.zHouseN), mats.concretePlinth, 'Plinth_West');
    plinth.position.set(xW, 0.01, (EXTERIOR.zHouseN + EXTERIOR.zHouseS) / 2);
    g.add(plinth);

    const westOps = [
      { s0: -7.35, s1: -6.40, y0: 0.88, y1: 2.02 }, // Blue Laundry Window
      { s0: -4.70, s1: -3.85, y0: 0.00, y1: 2.06 }, // Living Room Glass Patio Door
      { s0: -3.78, s1: -1.42, y0: 0.78, y1: 2.06 }, // Living Room 2-Bay Square Panoramic Windows
      { s0: 1.10, s1: 2.45, y0: 0.82, y1: 2.06 },   // Teen Bedroom Window
      { s0: 4.65, s1: 6.00, y0: 0.82, y1: 2.06 },   // Master Bedroom Window
    ];
    g.add(buildSidingSkin({
      axis: 'z', fixedPos: xW, start: EXTERIOR.zHouseN, end: EXTERIOR.zHouseS,
      yBottom: 0.14, yTop: EXTERIOR.eaveY, openings: westOps, material: mats.yellowSiding, namePrefix: 'Siding_West',
    }));

    // Crisp white Swedish exterior casings around Living Patio Door, Panoramic, Teen & Master windows!
    [
      { s0: -4.70, s1: -3.85, y0: 0.02, y1: 2.06 },
      { s0: -3.78, s1: -1.42, y0: 0.78, y1: 2.06 },
      { s0: 1.10, s1: 2.45, y0: 0.82, y1: 2.06 },
      { s0: 4.65, s1: 6.00, y0: 0.82, y1: 2.06 },
    ].forEach((o, i) => {
      addExteriorWindowTrim(g, { axis: 'z', fixedPos: xW - 0.015, ...o, mat: mats.whiteTrim, name: `ExtWinTrim_W_${i}` });
    });

    const cbSW = makeMesh(new THREE.BoxGeometry(0.05, EXTERIOR.eaveY - 0.12, 0.14), mats.whiteTrim, 'CornerBoard_SW');
    cbSW.position.set(xW - 0.015, EXTERIOR.eaveY / 2 + 0.06, EXTERIOR.zHouseS - 0.06);
    g.add(cbSW);
    const pipeSW = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, EXTERIOR.eaveY, 10), mats.blackGutter, 'Downspout_SW');
    pipeSW.position.set(xW - 0.08, EXTERIOR.eaveY / 2, EXTERIOR.zHouseS - 0.18);
    g.add(pipeSW);

    exteriorFacades.west = g;
    facadesGroup.add(g);
  }

  // 1c. South Gable End Wall (Z = +7.51) with Wooden Lattice Trellis (v4_p3 00:25, 00:38!)
  {
    const g = new THREE.Group();
    g.name = 'Facade_South_Yellow';
    const zS = EXTERIOR.zHouseS + 0.01;
    const w = EXTERIOR.xHouseE - EXTERIOR.xHouseW;
    const plinth = makeMesh(new THREE.BoxGeometry(w, 0.30, 0.05), mats.concretePlinth, 'Plinth_South');
    plinth.position.set(EXTERIOR.ridgeX, 0.01, zS);
    g.add(plinth);
    g.add(buildSidingSkin({
      axis: 'x', fixedPos: zS, start: EXTERIOR.xHouseW, end: EXTERIOR.xHouseE,
      yBottom: 0.14, yTop: EXTERIOR.eaveY, material: mats.yellowSiding, namePrefix: 'Siding_South',
    }));
    // Wooden climbing-rose trellis on South gable wall (v4_p3 00:25, 00:38)
    const trellis = makeMesh(new THREE.BoxGeometry(1.15, 1.65, 0.04), mats.darkWoodDoor, 'South_Wall_Trellis');
    trellis.position.set(0.65, 1.08, zS + 0.04);
    g.add(trellis);

    exteriorFacades.south = g;
    facadesGroup.add(g);
  }

  // 1d. North Main House Lower Wall (Z = -7.41, East of Garage X: +1.01 .. +4.51) with Coiled Garden Hose! (cal_garage_door.jpg!)
  {
    const g = new THREE.Group();
    g.name = 'Facade_North_Yellow';
    const zN = EXTERIOR.zHouseN - 0.01;
    const plinth = makeMesh(new THREE.BoxGeometry(EXTERIOR.xHouseE - EXTERIOR.xGarE, 0.30, 0.05), mats.concretePlinth, 'Plinth_North');
    plinth.position.set((EXTERIOR.xGarE + EXTERIOR.xHouseE) / 2, 0.01, zN);
    g.add(plinth);
    g.add(buildSidingSkin({
      axis: 'x', fixedPos: zN, start: EXTERIOR.xGarE, end: EXTERIOR.xHouseE,
      yBottom: 0.14, yTop: EXTERIOR.eaveY, material: mats.yellowSiding, namePrefix: 'Siding_North',
    }));
    // Coiled burgundy garden hose hanging on North wall right beside Utility Back Door! (v4_p4 00:35)
    const hose = makeMesh(new THREE.TorusGeometry(0.22, 0.035, 10, 22), new THREE.MeshStandardMaterial({ color: 0x7c3e44, roughness: 0.6 }), 'NorthWall_GardenHose');
    hose.position.set(1.58, 1.08, zN - 0.06);
    g.add(hose);

    exteriorFacades.north = g;
    facadesGroup.add(g);
  }

  // ==================== 2. FULL MAIN HOUSE GABLE ROOF, SOLAR PANELS, VELUX & CHIMNEY ====================
  {
    const halfSpan = (EXTERIOR.xHouseE - EXTERIOR.xHouseW) / 2; // 3.71m
    const eaveOverhang = 0.44;
    const gableOverhang = 0.42;
    const rise = EXTERIOR.ridgeY - EXTERIOR.eaveY; // 2.66m
    const pitch = Math.atan2(rise, halfSpan);      // 35.6 deg
    const roofZ0 = EXTERIOR.zHouseN - gableOverhang;
    const roofZ1 = EXTERIOR.zHouseS + gableOverhang;
    const roofLen = roofZ1 - roofZ0;
    const slopeRun = halfSpan + eaveOverhang;
    const slopeLen = slopeRun / Math.cos(pitch);   // ~5.10m sloped roof face
    const rT = 0.16;

    // Gable end yellow siding triangles (North & South)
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

    // East Black Concrete-Tile Roof Slope (solid)
    const eastSlope = makeMesh(new THREE.BoxGeometry(slopeLen, rT, roofLen), mats.roofTile, 'MainRoof_EastSlope');
    eastSlope.position.set(
      EXTERIOR.ridgeX + (slopeRun / 2) + Math.sin(pitch) * (rT / 2),
      EXTERIOR.ridgeY - (slopeRun / 2) * Math.tan(pitch) + Math.cos(pitch) * (rT / 2),
      (roofZ0 + roofZ1) / 2
    );
    eastSlope.rotation.z = -pitch;
    fullRoofGroup.add(eastSlope);

    // West Black Concrete-Tile Roof Slope (solid + exterior VELUX skylight recessed frame & solar panels!)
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

    // Black Eave Gutters on both East & West eaves
    [EXTERIOR.xHouseW - eaveOverhang, EXTERIOR.xHouseE + eaveOverhang].forEach((gx, i) => {
      const gutter = makeMesh(new THREE.CylinderGeometry(0.065, 0.065, roofLen, 10), mats.blackGutter, `Eave_Gutter_${i}`);
      gutter.rotation.x = Math.PI / 2;
      gutter.position.set(gx, EXTERIOR.eaveY - eaveOverhang * Math.tan(pitch) + 0.02, (roofZ0 + roofZ1) / 2);
      fullRoofGroup.add(gutter);
    });

    // Helper: mount a flat element (Solar Panel or VELUX Skylight) cleanly onto West (side=-1) or East (side=+1) roof surface!
    function mountOnRoofSlope(side, sFromEave, zCenter, panelH, panelW, thickness, material, name) {
      // sFromEave = distance up the slope from outer eave edge (0 .. slopeLen)
      const sFromRidge = slopeLen - sFromEave;
      const horizFromRidge = sFromRidge * Math.cos(pitch);
      const x = EXTERIOR.ridgeX + side * horizFromRidge + side * Math.sin(pitch) * (rT + thickness / 2 + 0.02);
      const y = EXTERIOR.ridgeY - horizFromRidge * Math.tan(pitch) + Math.cos(pitch) * (rT + thickness / 2 + 0.02);
      const m = makeMesh(new THREE.BoxGeometry(panelH, thickness, panelW), material, name);
      m.position.set(x, y, zCenter);
      m.rotation.z = -side * pitch;
      fullRoofGroup.add(m);
    }

    // Photogrammetry-Calibrated BLACK SOLAR PANEL ARRAYS (exact 1.13m x 1.72m portrait modules on 5.55 m sloped rafters!)
    // WEST SLOPE (cal_west_full.jpg & cal_west_south.jpg):
    // 1. North array (2 portrait panels side-by-side above Living Room North)
    [-5.55, -4.38].forEach((pz, i) => {
      mountOnRoofSlope(-1, 1.65, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_West_N_${i}`);
    });
    // 2. South main array: 7 portrait columns along lower row (Z = -1.20 .. +5.76) + 4 columns upper row South of VELUX skylight!
    const westCols = [-1.20, -0.04, 1.12, 2.28, 3.44, 4.60, 5.76];
    westCols.forEach((pz, i) => {
      // Lower row (all 7 columns)
      mountOnRoofSlope(-1, 1.65, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_West_Low_${i}`);
      // Upper row (4 South columns clear of VELUX skylight!)
      if (i >= 3) {
        mountOnRoofSlope(-1, 3.45, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_West_High_${i}`);
      }
    });
    // Exterior VELUX Skylight set into the West roof slope right at Z = +1.12 (above Teen Bedroom / inside Attic Bedroom!)
    mountOnRoofSlope(-1, 3.45, 1.12, 1.45, 1.18, 0.08, mats.blackGutter, 'Exterior_VELUX_Frame');
    mountOnRoofSlope(-1, 3.45, 1.12, 1.28, 1.02, 0.095, mats.skylightGlass, 'Exterior_VELUX_Glass');

    // EAST SLOPE SOLAR PANELS (cal_east_south.jpg & cal_east_north.jpg):
    // 6 portrait columns x 2 stacked rows covering South half + 2 upper panels above porch!
    [0.25, 1.41, 2.57, 3.73, 4.89, 6.05].forEach((pz, i) => {
      mountOnRoofSlope(1, 1.65, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_East_Low_${i}`);
      mountOnRoofSlope(1, 3.45, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_East_High_${i}`);
    });
    [-2.05, -0.90].forEach((pz, i) => {
      mountOnRoofSlope(1, 3.45, pz, 1.72, 1.13, 0.045, mats.solarPanel, `Solar_East_PorchTop_${i}`);
    });

    // Tall Black Cylindrical Wood-Stove Chimney Pipe rising straight above Living Room stove (X = +0.08, Z = -1.65!)
    const extChimney = makeMesh(new THREE.CylinderGeometry(0.16, 0.17, 1.45, 16), mats.blackGutter, 'Exterior_StoveChimney');
    extChimney.position.set(0.08, 5.05, -1.65);
    fullRoofGroup.add(extChimney);
    const chimCap = makeMesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 16), mats.blackGutter, 'Exterior_ChimneyCap');
    chimCap.position.set(0.08, 5.79, -1.65);
    fullRoofGroup.add(chimCap);
  }

  // ==================== 3. COVERED FRONT ENTRY PORCH "#45" (cal_east_porch.jpg, v4_p4 00:21–00:28) ====================
  {
    const pX0 = EXTERIOR.xHouseE;
    const pX1 = EXTERIOR.porchX1; // 5.86
    const pD = pX1 - pX0;         // 1.35m
    const pZ0 = EXTERIOR.porchZ0; // -4.30
    const pZ1 = EXTERIOR.porchZ1; // -2.00
    const pW = pZ1 - pZ0;         // 2.30m
    const pZMid = (pZ0 + pZ1) / 2; // -3.15

    // Raised warm brown timber deck + 2 front steps descending East to mossy walkway
    const deck = makeMesh(new THREE.BoxGeometry(pD, 0.24, pW), mats.porchWood, 'Porch_TimberDeck');
    deck.position.set(pX0 + pD / 2, 0.12, pZMid);
    porchGroup.add(deck);

    const step1 = makeMesh(new THREE.BoxGeometry(0.32, 0.14, 1.18), mats.porchWood, 'Porch_Step1');
    step1.position.set(pX1 + 0.16, 0.10, pZMid);
    porchGroup.add(step1);
    const step2 = makeMesh(new THREE.BoxGeometry(0.32, 0.08, 1.18), mats.porchWood, 'Porch_Step2');
    step2.position.set(pX1 + 0.44, 0.04, pZMid);
    porchGroup.add(step2);

    // 4 crisp white square porch posts (2 outer front corners + 2 framing front entry step!)
    const postH = 2.18;
    [
      [pX1 - 0.07, pZ0 + 0.07], [pX1 - 0.07, pZ1 - 0.07],
      [pX1 - 0.07, pZMid - 0.56], [pX1 - 0.07, pZMid + 0.56],
    ].forEach(([px, pz], i) => {
      const post = makeMesh(new THREE.BoxGeometry(0.11, postH, 0.11), mats.whiteTrim, `Porch_Post_${i}`);
      post.position.set(px, 0.24 + postH / 2, pz);
      porchGroup.add(post);
    });

    // Decorative yellow scalloped wooden porch railings on North, South & front wings!
    [pZ0 + 0.07, pZ1 - 0.07].forEach((rz, side) => {
      const railTop = makeMesh(new THREE.BoxGeometry(pD, 0.07, 0.08), mats.whiteTrim, `Porch_SideRailTop_${side}`);
      railTop.position.set(pX0 + pD / 2, 1.02, rz);
      porchGroup.add(railTop);
      const railBot = makeMesh(new THREE.BoxGeometry(pD, 0.07, 0.08), mats.whiteTrim, `Porch_SideRailBot_${side}`);
      railBot.position.set(pX0 + pD / 2, 0.32, rz);
      porchGroup.add(railBot);
      for (let k = 0; k < 7; k++) {
        const bal = makeMesh(new THREE.BoxGeometry(0.08, 0.64, 0.03), mats.yellowSiding, `Porch_SideBal_${side}_${k}`);
        bal.position.set(pX0 + 0.14 + k * 0.175, 0.67, rz);
        porchGroup.add(bal);
      }
    });
    // Front left & right short railing wings flanking the entry steps
    [[pZ0 + 0.07, pZMid - 0.56], [pZMid + 0.56, pZ1 - 0.07]].forEach(([zA, zB], side) => {
      const span = zB - zA;
      const zC = (zA + zB) / 2;
      const top = makeMesh(new THREE.BoxGeometry(0.08, 0.07, span), mats.whiteTrim, `Porch_FrontRailTop_${side}`);
      top.position.set(pX1 - 0.07, 1.02, zC);
      porchGroup.add(top);
      const bot = makeMesh(new THREE.BoxGeometry(0.08, 0.07, span), mats.whiteTrim, `Porch_FrontRailBot_${side}`);
      bot.position.set(pX1 - 0.07, 0.32, zC);
      porchGroup.add(bot);
      for (let k = 0; k < 3; k++) {
        const bal = makeMesh(new THREE.BoxGeometry(0.03, 0.64, 0.08), mats.yellowSiding, `Porch_FrontBal_${side}_${k}`);
        bal.position.set(pX1 - 0.07, 0.67, zA + 0.12 + k * 0.15);
        porchGroup.add(bal);
      }
    });

    // Porch Gable Roof + Yellow Pediment + House Number "45"! (cal_east_porch.jpg)
    const pHalfW = pW / 2 + 0.25; // 1.40m with eave overhang
    const pRise = 0.84;
    const pPitch = Math.atan2(pRise, pHalfW);
    const pSlopeLen = Math.hypot(pHalfW, pRise);

    const pedShape = new THREE.Shape();
    pedShape.moveTo(-pW / 2, 0);
    pedShape.lineTo(pW / 2, 0);
    pedShape.lineTo(0, pRise - 0.06);
    pedShape.closePath();
    const pedGeo = new THREE.ExtrudeGeometry(pedShape, { depth: 0.10, bevelEnabled: false });
    pedGeo.rotateY(Math.PI / 2);
    const pedMesh = makeMesh(pedGeo, mats.yellowSiding, 'Porch_GablePediment');
    pedMesh.position.set(pX1 - 0.10, 2.42, pZMid);
    fullRoofGroup.add(pedMesh);

    // Crisp upright "45" house number plaque centered on the pediment (attached to roof group so it hides in Cutaway!)
    const numSign = makeMesh(new THREE.PlaneGeometry(0.54, 0.27), mats.num45, 'HouseNumber_45');
    numSign.rotation.y = Math.PI / 2;
    numSign.position.set(pX1 + 0.012, 2.74, pZMid);
    fullRoofGroup.add(numSign);

    // Left & right black tile roof slopes of Front Porch (attached to fullRoofGroup so nothing floats in Cutaway!)
    [-1, 1].forEach((side, i) => {
      const pRoof = makeMesh(new THREE.BoxGeometry(pD + 0.62, 0.11, pSlopeLen), mats.roofTile, `Porch_RoofSlope_${i}`);
      pRoof.position.set(pX0 + pD / 2 - 0.05, 2.42 + pRise / 2 + 0.02, pZMid + side * (pHalfW / 2));
      pRoof.rotation.x = side * pPitch;
      fullRoofGroup.add(pRoof);

      const pBarge = makeMesh(new THREE.BoxGeometry(0.06, 0.16, pSlopeLen + 0.06), mats.whiteTrim, `Porch_Barge_${i}`);
      pBarge.position.set(pX1 + 0.26, 2.42 + pRise / 2, pZMid + side * (pHalfW / 2));
      pBarge.rotation.x = side * pPitch;
      fullRoofGroup.add(pBarge);
    });

    // Cute Pink & Blue Plastic Snow Sleds stacked on North side of porch (v4_p4 00:26–00:27!)
    const sledP = makeMesh(new THREE.BoxGeometry(0.46, 0.18, 0.72), mats.sledPink, 'Porch_PinkSled');
    sledP.position.set(pX0 + 0.62, 0.34, pZ0 + 0.38);
    porchGroup.add(sledP);
    const sledB = makeMesh(new THREE.CylinderGeometry(0.24, 0.24, 0.04, 18), mats.sledBlue, 'Porch_BlueSnowDisc');
    sledB.rotation.z = 0.65;
    sledB.position.set(pX0 + 0.66, 0.50, pZ0 + 0.38);
    porchGroup.add(sledB);
  }

  // ==================== 4. ATTACHED GARAGE — INTERIOR & EXTERIOR (v4_p1 00:02–00:20, cal_garage_door/side) ====================
  {
    const xW = EXTERIOR.xGarW;  // -5.20
    const xE = EXTERIOR.xGarE;  // +1.01
    const zS = EXTERIOR.zGarS;  // -8.65
    const zN = EXTERIOR.zGarN;  // -12.05
    const gW = xE - xW;         // 6.21m
    const gD = zS - zN;         // 3.40m
    const gH = 2.42;
    const wT = 0.16;

    // Concrete slab floor
    const floor = makeMesh(new THREE.BoxGeometry(gW + wT, 0.16, gD + wT), mats.concreteFloor, 'Garage_ConcreteFloor');
    floor.position.set((xW + xE) / 2, -0.075, (zN + zS) / 2);
    floor.castShadow = false;
    garageGroup.add(floor);

    // North Exterior Wall (Z = -13.20) with 2 high horizontal windows (cal_garage_side.jpg, v4_p1 00:07!)
    const gNorthOps = [
      { s0: -4.45, s1: -3.65, y0: 1.56, y1: 1.98 },
      { s0: -2.15, s1: -1.35, y0: 1.56, y1: 1.98 },
    ];
    // Interior wall backing + yellow exterior siding
    const nIn = buildSidingSkin({
      axis: 'x', fixedPos: zN, start: xW - wT, end: xE + wT, yBottom: 0, yTop: gH,
      thickness: wT, openings: gNorthOps, material: mats.wallOffWhite, namePrefix: 'Garage_NorthWallIn',
    });
    const nOut = buildSidingSkin({
      axis: 'x', fixedPos: zN - wT / 2 - 0.01, start: xW - wT, end: xE + wT, yBottom: 0.10, yTop: gH,
      thickness: 0.02, openings: gNorthOps, material: mats.yellowSiding, namePrefix: 'Garage_NorthSiding',
    });
    garageGroup.add(nIn, nOut);
    gNorthOps.forEach((op, i) => {
      const win = makeMesh(new THREE.PlaneGeometry(op.s1 - op.s0, op.y1 - op.y0), mats.glassFrosted, `Garage_Win_${i}`);
      win.position.set((op.s0 + op.s1) / 2, (op.y0 + op.y1) / 2, zN);
      garageGroup.add(win);
      addExteriorWindowTrim(garageGroup, { axis: 'x', fixedPos: zN - wT / 2 - 0.025, ...op, mat: mats.blackGutter, name: `GarWinF_${i}` });
    });

    // West Exterior Wall (X = -6.00, flush across Garage + Yellow Utility Corridor facing Carport!)
    const wIn = makeMesh(new THREE.BoxGeometry(wT, gH, gD), mats.wallOffWhite, 'Garage_WestWallIn');
    wIn.position.set(xW - wT / 2, gH / 2, (zN + zS) / 2);
    const fullCarportWallD = NORTH.zKitN - (zN - wT / 2);
    const wOut = makeMesh(new THREE.BoxGeometry(0.02, gH, fullCarportWallD), mats.yellowSiding, 'Garage_WestSiding');
    wOut.position.set(xW - wT - 0.01, gH / 2, (NORTH.zKitN + (zN - wT / 2)) / 2);
    garageGroup.add(wIn, wOut);

    // East Front Wall (X = +1.01) with Dark-Brown Up-and-Over Garage Door (2.50m x 2.04m, centered at Z = -11.10) + EV Charger!
    const garDoorOp = [{ s0: -12.35, s1: -9.85, y0: 0, y1: 2.04 }];
    const eIn = buildSidingSkin({
      axis: 'z', fixedPos: xE, start: zN - wT, end: zS, yBottom: 0, yTop: gH,
      thickness: wT, openings: garDoorOp, material: mats.wallOffWhite, namePrefix: 'Garage_EastWallIn',
    });
    const eOut = buildSidingSkin({
      axis: 'z', fixedPos: xE + wT / 2 + 0.01, start: zN - wT, end: zS, yBottom: 0.08, yTop: gH,
      thickness: 0.02, openings: garDoorOp, material: mats.yellowSiding, namePrefix: 'Garage_EastSiding',
    });
    garageGroup.add(eIn, eOut);

    // Dark-brown Up-and-Over Garage Door (cal_garage_door.jpg)
    const gDoor = makeMesh(new THREE.BoxGeometry(0.08, 2.04, 2.48), mats.darkWoodDoor, 'Garage_MainDoor');
    gDoor.position.set(xE, 1.02, -11.10);
    garageGroup.add(gDoor);
    const gDoorKick = makeMesh(new THREE.BoxGeometry(0.09, 0.14, 2.48), mats.chrome, 'Garage_DoorKickPlate');
    gDoorKick.position.set(xE + 0.01, 0.07, -11.10);
    garageGroup.add(gDoorKick);

    // Exterior EV Wallbox Charger + White Meter Panel + Snow Shovel at NE Garage corner!
    const meterBox = makeMesh(new THREE.BoxGeometry(0.05, 0.68, 0.56), mats.whiteTrim, 'Garage_ExteriorMeterBox');
    meterBox.position.set(xE + wT / 2 + 0.03, 1.44, -12.75);
    garageGroup.add(meterBox);
    const evBox = makeMesh(new THREE.BoxGeometry(0.11, 0.24, 0.16), mats.blackGutter, 'EV_WallboxCharger');
    evBox.position.set(xE + wT / 2 + 0.07, 0.92, -12.75);
    garageGroup.add(evBox);
    const evCable = makeMesh(new THREE.TorusGeometry(0.20, 0.014, 8, 20), mats.blackGutter, 'EV_ChargingCable');
    evCable.rotation.y = Math.PI / 2;
    evCable.position.set(xE + wT / 2 + 0.06, 0.72, -12.75);
    garageGroup.add(evCable);
    const shovel = makeMesh(new THREE.BoxGeometry(0.68, 0.54, 0.10), mats.blackGutter, 'Garage_SnowScoop');
    shovel.position.set(xE - 0.55, 0.30, zN - wT - 0.08);
    shovel.rotation.x = 0.25;
    garageGroup.add(shovel);

    // White NE & NW corner trim boards on Garage
    [zN - wT / 2, zS].forEach((cz, i) => {
      const cb = makeMesh(new THREE.BoxGeometry(0.14, gH, 0.14), mats.whiteTrim, `GarCorner_${i}`);
      cb.position.set(xE + wT / 2, gH / 2, cz);
      garageGroup.add(cb);
    });

    // --- GARAGE INTERIOR FURNISHINGS & SOLAR BATTERY SYSTEM (v4_p1 00:03–00:19) ---
    const inv = makeMesh(new THREE.BoxGeometry(0.18, 0.52, 0.44), mats.whiteTrim, 'Garage_SolarInverter');
    inv.position.set(xE - 0.18, 1.44, -12.66);
    garageGroup.add(inv);
    const invLed = makeMesh(new THREE.BoxGeometry(0.02, 0.05, 0.14), mats.ledGreen, 'Inverter_LED');
    invLed.position.set(xE - 0.28, 1.46, -12.66);
    garageGroup.add(invLed);

    const batt = makeMesh(new THREE.BoxGeometry(0.24, 0.52, 0.64), mats.whiteTrim, 'Garage_HomeBattery');
    batt.position.set(xE - 0.22, 0.28, -12.60);
    garageGroup.add(batt);
    const battLed = makeMesh(new THREE.BoxGeometry(0.02, 0.03, 0.18), mats.ledBlue, 'Battery_LED');
    battLed.position.set(xE - 0.35, 0.38, -12.60);
    garageGroup.add(battLed);

    const karcher = makeMesh(new THREE.BoxGeometry(0.32, 0.56, 0.30), mats.karcherYellow, 'Garage_KarcherWasher');
    karcher.position.set(xE - 0.48, 0.28, -12.66);
    garageGroup.add(karcher);

    // Tall White 6-Drawer Filing Cabinet on North wall
    const fileCab = makeMesh(new THREE.BoxGeometry(0.46, 1.48, 0.56), mats.whiteTrim, 'Garage_FilingCabinet');
    fileCab.position.set(-1.15, 0.74, zN + 0.36);
    garageGroup.add(fileCab);

    // Wooden Workbench & Storage Shelves along North wall + Winter Tire Stack
    const bench = makeMesh(new THREE.BoxGeometry(2.65, 0.84, 0.60), mats.porchWood, 'Garage_Workbench');
    bench.position.set(-3.18, 0.42, zN + 0.38);
    garageGroup.add(bench);
    for (let t = 0; t < 4; t++) {
      const tire = makeMesh(new THREE.TorusGeometry(0.26, 0.10, 10, 18), mats.blackGutter, `WinterTire_${t}`);
      tire.rotation.x = Math.PI / 2;
      tire.position.set(-5.22, 0.10 + t * 0.21, zN + 0.48);
      garageGroup.add(tire);
    }

    // 3 Bicycles parked along South/center bay of Garage
    [[-2.05, -10.65, 0.12], [-2.85, -10.75, -0.18], [-3.85, -10.55, 0.08]].forEach(([bx, bz, ry], bi) => {
      const bike = new THREE.Group();
      bike.name = `Garage_Bicycle_${bi}`;
      bike.position.set(bx, 0, bz);
      bike.rotation.y = ry;
      [-0.52, 0.52].forEach((wx, wi) => {
        const wh = makeMesh(new THREE.TorusGeometry(0.32, 0.025, 8, 18), mats.blackGutter, `BikeWheel_${bi}_${wi}`);
        wh.position.set(wx, 0.34, 0);
        bike.add(wh);
      });
      const frame = makeMesh(new THREE.BoxGeometry(0.92, 0.04, 0.04), mats.chrome, `BikeFrame_${bi}`);
      frame.position.set(0, 0.62, 0);
      bike.add(frame);
      const bars = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.52, 8), mats.blackGutter, `BikeBars_${bi}`);
      bars.rotation.x = Math.PI / 2;
      bars.position.set(0.45, 0.92, 0);
      bike.add(bars);
      garageGroup.add(bike);
    });

    // Stacked moving boxes & white storage cupboards along West/South walls
    const garCupboard = makeMesh(new THREE.BoxGeometry(0.55, 1.98, 1.55), mats.whiteTrim, 'Garage_TallStorageCabinet');
    garCupboard.position.set(-5.60, 0.99, -10.58);
    garageGroup.add(garCupboard);
    [[-1.18, 0.28, -10.05], [-1.18, 0.72, -10.05], [-1.68, 0.24, -9.98]].forEach(([cx, cy, cz], i) => {
      const bx = makeMesh(new THREE.BoxGeometry(0.44, 0.42, 0.38), mats.yellowCardboard, `Garage_Box_${i}`);
      bx.position.set(cx, cy, cz);
      garageGroup.add(bx);
    });

    // Overhead steel garage door opener rail & motor unit (centered on Z = -11.10!)
    const rail = makeMesh(new THREE.BoxGeometry(2.95, 0.05, 0.06), mats.chrome, 'Garage_OpenerRail');
    rail.position.set(-0.55, 2.26, -11.10);
    garageRoofGroup.add(rail);
    const opener = makeMesh(new THREE.BoxGeometry(0.42, 0.16, 0.24), mats.yellowCardboard, 'Garage_OpenerMotor');
    opener.position.set(-2.05, 2.22, -11.10);
    garageRoofGroup.add(opener);

    // --- GARAGE + UTILITY CORRIDOR PITCHED GABLE ROOF (cal_garage_side.jpg, cal_garage_door.jpg, gh_1.jpg!) ---
    // Interior white flat garage ceiling liner sealing NW corner (zero sky sliver inside Garage!)
    const garCeil = makeMesh(new THREE.BoxGeometry(gW + wT, 0.06, gD + wT), mats.wallOffWhite, 'Garage_InteriorCeiling');
    garCeil.position.set((xW + xE) / 2, gH + 0.03, (zN + zS) / 2);
    garCeil.castShadow = false;
    garageRoofGroup.add(garCeil);

    // Authentic low-pitched symmetric corrugated-metal gable roof over Garage & Utility Corridor (ridge runs N-S!)
    const garHalfSpan = (xE - xW) / 2;   // 3.505 m
    const garRidgeX = (xW + xE) / 2;     // -2.495 m
    const garEaveY = 2.52;               // clears Garage ceiling (2.48) & Utility ceiling (2.50)
    const garRidgeY = 3.38;              // 13.8-deg Swedish garage gable pitch (tucks cleanly under Main House roof!)
    const garRise = garRidgeY - garEaveY; // 0.86 m
    const garPitch = Math.atan2(garRise, garHalfSpan);
    const garOverhangX = 0.42;
    const garSlopeRun = garHalfSpan + garOverhangX; // 3.925 m
    const garSlopeLen = garSlopeRun / Math.cos(garPitch);
    const garRoofZ0 = zN - 0.34;         // -13.54 (North gable overhang past zN = -13.20)
    const garRoofZ1 = NORTH.zKitN;       // -8.00 (seals cleanly over the Sunroom red-brick North wall top!)
    const garRoofLen = garRoofZ1 - garRoofZ0; // 5.38 m
    const garRoofZMid = (garRoofZ0 + garRoofZ1) / 2;
    const grT = 0.12;

    // North Yellow-Siding Gable Triangle on Garage North Wall (Z = -13.20, matching cal_garage_side.jpg!)
    const gTriShape = new THREE.Shape();
    gTriShape.moveTo(xW - wT, gH - 0.02);
    gTriShape.lineTo(xE + wT, gH - 0.02);
    gTriShape.lineTo(garRidgeX, garRidgeY);
    gTriShape.closePath();
    const gTriGeo = new THREE.ExtrudeGeometry(gTriShape, { depth: 0.16, bevelEnabled: false });
    const gTriUv = gTriGeo.attributes.uv;
    for (let i = 0; i < gTriUv.count; i++) gTriUv.setXY(i, gTriUv.getX(i) * 0.35, gTriUv.getY(i) * 0.35);
    gTriUv.needsUpdate = true;
    const gTriMesh = makeMesh(gTriGeo, mats.yellowSiding, 'Garage_NorthGableTri');
    gTriMesh.position.z = zN - wT / 2 - 0.01;
    garageRoofGroup.add(gTriMesh);

    // East & West Corrugated Black Metal Gable Roof Slopes
    [-1, 1].forEach((side, i) => {
      const slope = makeMesh(new THREE.BoxGeometry(garSlopeLen, grT, garRoofLen), mats.corrugatedRoof, `Garage_GableSlope_${i}`);
      slope.position.set(
        garRidgeX + side * (garSlopeRun / 2) + side * Math.sin(garPitch) * (grT / 2),
        garRidgeY - (garSlopeRun / 2) * Math.tan(garPitch) + Math.cos(garPitch) * (grT / 2),
        garRoofZMid
      );
      slope.rotation.z = -side * garPitch;
      garageRoofGroup.add(slope);

      // Crisp white bargeboards (vindskivor) along North gable overhang (cal_garage_side.jpg!)
      const barge = makeMesh(new THREE.BoxGeometry(garSlopeLen + 0.08, 0.22, 0.05), mats.whiteTrim, `Garage_NorthBarge_${i}`);
      barge.position.set(
        garRidgeX + side * (garSlopeRun / 2),
        garRidgeY - (garSlopeRun / 2) * Math.tan(garPitch) + 0.02,
        garRoofZ0
      );
      barge.rotation.z = -side * garPitch;
      garageRoofGroup.add(barge);

      // White eave fascia + Black eave gutter along East & West garage eaves (cal_garage_door.jpg & gh_1.jpg!)
      const eaveX = garRidgeX + side * garSlopeRun;
      const eaveH = garRidgeY - garSlopeRun * Math.tan(garPitch);
      const fascia = makeMesh(new THREE.BoxGeometry(0.05, 0.16, garRoofLen), mats.whiteTrim, `Garage_EaveFascia_${i}`);
      fascia.position.set(eaveX, eaveH - 0.03, garRoofZMid);
      garageRoofGroup.add(fascia);

      const gutter = makeMesh(new THREE.CylinderGeometry(0.052, 0.052, garRoofLen + 0.08, 10), mats.blackGutter, `Garage_EaveGutter_${i}`);
      gutter.rotation.x = Math.PI / 2;
      gutter.position.set(eaveX + side * 0.06, eaveH - 0.04, garRoofZMid);
      garageRoofGroup.add(gutter);
    });

    // Black metal ridge cap along Garage North-South ridge
    const garRidgeCap = makeMesh(new THREE.BoxGeometry(0.24, 0.08, garRoofLen + 0.06), mats.blackGutter, 'Garage_RidgeCap');
    garRidgeCap.position.set(garRidgeX, garRidgeY + 0.08, garRoofZMid);
    garageRoofGroup.add(garRidgeCap);

    // NE corner black downspout from Garage East gutter down beside EV charger (cal_garage_door.jpg!)
    const dsNE = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 2.38, 10), mats.blackGutter, 'Garage_Downspout_NE');
    dsNE.position.set(xE + wT / 2 + 0.06, 1.19, zN - wT / 2 + 0.04);
    garageGroup.add(dsNE);

    // --- SEPARATE LOWER COVERED FIREWOOD CARPORT LEAN-TO ROOF (tucked cleanly under Garage West eave, gh_1.jpg!) ---
    const cpX0 = EXTERIOR.xCarportW - 0.16; // -8.96 (16 cm overhang past West carport post)
    const cpX1 = xW;                         // -6.00 (meets Garage West wall cleanly beneath upper eave!)
    const cpZ0 = EXTERIOR.zCarportN - 0.18;  // -11.48
    const cpZ1 = NORTH.zKitN;                // -8.00 (meets Sunroom Red Brick North wall!)
    const cpW = cpX1 - cpX0;                 // 2.96 m
    const cpD = cpZ1 - cpZ0;                 // 3.48 m
    const cpSlope = 0.045;                   // gentle westward slope (Y ~ 2.40 at wall -> 2.27 at outer post!)

    const cpRoof = makeMesh(new THREE.BoxGeometry(cpW, 0.10, cpD), mats.corrugatedRoof, 'Carport_LeanTo_Roof');
    cpRoof.position.set((cpX0 + cpX1) / 2, 2.34, (cpZ0 + cpZ1) / 2);
    cpRoof.rotation.z = cpSlope;
    garageRoofGroup.add(cpRoof);

    // White carport ceiling soffit underside + crisp white North & West fascia boards (gh_1.jpg & cal_carport_gh.jpg!)
    const cpSoffit = makeMesh(new THREE.BoxGeometry(cpW - 0.04, 0.025, cpD - 0.04), mats.whiteTrim, 'Carport_WhiteSoffit');
    cpSoffit.position.set((cpX0 + cpX1) / 2, 2.28, (cpZ0 + cpZ1) / 2);
    cpSoffit.rotation.z = cpSlope;
    garageRoofGroup.add(cpSoffit);

    const cpFasN = makeMesh(new THREE.BoxGeometry(cpW + 0.04, 0.18, 0.05), mats.whiteTrim, 'Carport_FasciaN');
    cpFasN.position.set((cpX0 + cpX1) / 2, 2.31, cpZ0);
    cpFasN.rotation.z = cpSlope;
    garageRoofGroup.add(cpFasN);

    const cpFasW = makeMesh(new THREE.BoxGeometry(0.05, 0.18, cpD + 0.04), mats.whiteTrim, 'Carport_FasciaW');
    cpFasW.position.set(cpX0, 2.25, (cpZ0 + cpZ1) / 2);
    garageRoofGroup.add(cpFasW);

    const cpGutterN = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, cpW + 0.06, 10), mats.blackGutter, 'Carport_NorthGutter');
    cpGutterN.rotation.z = Math.PI / 2 + cpSlope;
    cpGutterN.position.set((cpX0 + cpX1) / 2, 2.27, cpZ0 - 0.06);
    garageRoofGroup.add(cpGutterN);

    // Iconic black downspout dropping from Garage West gutter into Carport gutter & angling to Green Rain Barrel (gh_1.jpg!)
    const dsDrop = makeMesh(new THREE.CylinderGeometry(0.036, 0.036, 0.34, 10), mats.blackGutter, 'Carport_UpperDropPipe');
    dsDrop.position.set(xW - 0.44, 2.46, cpZ0 - 0.06);
    garageRoofGroup.add(dsDrop);
    const dsAngled = makeMesh(new THREE.CylinderGeometry(0.034, 0.034, 1.35, 10), mats.blackGutter, 'Carport_AngledDownspout');
    dsAngled.position.set(xW - 0.22, 1.72, cpZ0 - 0.44);
    dsAngled.rotation.x = 0.62;
    carportGroup.add(dsAngled);
    const dsVert = makeMesh(new THREE.CylinderGeometry(0.034, 0.034, 1.25, 10), mats.blackGutter, 'Carport_BarrelDownspout');
    dsVert.position.set(xW - 0.22, 0.64, cpZ0 - 0.82);
    carportGroup.add(dsVert);
  }

  // ==================== 5. COVERED FIREWOOD CARPORT / LEAN-TO (cal_carport_gh, v4_p2 00:12–00:16, 00:33–00:41) ====================
  {
    const x0 = EXTERIOR.xCarportW; // -7.40
    const x1 = EXTERIOR.xGarW;     // -5.20
    const z0 = EXTERIOR.zCarportN; // -10.25
    const z1 = NORTH.zKitN;        // -7.25

    // Concrete paver slab patio floor
    const pavers = makeMesh(new THREE.BoxGeometry(x1 - x0 + 0.35, 0.06, z1 - z0 + 0.35), mats.paverFloor, 'Carport_ConcretePavers');
    pavers.position.set((x0 + x1) / 2 - 0.10, -0.02, (z0 + z1) / 2 - 0.10);
    pavers.castShadow = false;
    carportGroup.add(pavers);

    // Crisp white square corner column on concrete plinth supporting the lower Carport lean-to roof (cal_carport_gh.jpg!)
    const plinth = makeMesh(new THREE.BoxGeometry(0.24, 0.32, 0.24), mats.concretePlinth, 'Carport_PostPlinth');
    plinth.position.set(x0 + 0.18, 0.16, z0 + 0.18);
    carportGroup.add(plinth);
    const post = makeMesh(new THREE.BoxGeometry(0.11, 2.02, 0.11), mats.whiteTrim, 'Carport_CornerPost');
    post.position.set(x0 + 0.18, 1.28, z0 + 0.18);
    carportGroup.add(post);

    // Massive Outdoor Split Firewood Stack on Pallets with Blue Tarp Edge (v4_p2 00:16, 00:35!)
    for (let r = 0; r < 6; r++) {
      for (let c = 0; c < 6; c++) {
        const log = makeMesh(new THREE.CylinderGeometry(0.085, 0.09, 0.72, 7), mats.firewood, `Carport_Log_${r}_${c}`);
        log.rotation.z = Math.PI / 2;
        log.position.set(x1 - 0.56, 0.18 + r * 0.17, z1 - 0.38 - c * 0.24);
        carportGroup.add(log);
      }
    }
    const tarp = makeMesh(new THREE.BoxGeometry(0.76, 0.06, 1.48), mats.blueTarp, 'Carport_BlueTarp');
    tarp.position.set(x1 - 0.56, 1.24, z1 - 0.98);
    carportGroup.add(tarp);

    // Green Rainwater Barrel + Black Downspout + Wooden Trellis beside Garage West wall (v4_p2 00:14–00:15)
    const barrel = makeMesh(new THREE.CylinderGeometry(0.32, 0.28, 0.78, 16), mats.greenBarrel, 'Carport_GreenRainBarrel');
    barrel.position.set(x1 - 0.42, 0.39, z0 - 0.48);
    carportGroup.add(barrel);
    const trellis = makeMesh(new THREE.BoxGeometry(0.04, 1.35, 0.62), mats.darkWoodDoor, 'Carport_Trellis');
    trellis.position.set(x1 - 0.18, 0.95, z0 - 0.08);
    carportGroup.add(trellis);

    // Grey Plastic Wheelbarrow & Potting Table
    const wb = makeMesh(new THREE.BoxGeometry(0.56, 0.34, 0.74), mats.concretePlinth, 'Carport_Wheelbarrow');
    wb.position.set(x0 + 0.88, 0.42, z0 + 0.68);
    carportGroup.add(wb);
  }

  // ==================== 6. GARAGE INTERIOR LIGHT ====================
  const lights = {};
  if (includeLights) {
    const garL = new THREE.PointLight(0xfff4dd, 2.4, 8.2, 1.4);
    garL.position.set(-2.40, 2.22, -11.40);
    garageGroup.add(garL);
    lights.garage = garL;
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
    lights,
  };
}
