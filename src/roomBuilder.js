import * as THREE from 'three';
import {
  createParquetTexture,
  createRunnerRugTexture,
  createCharcoalWallTexture,
  createCeilingPanelTexture,
  createWoodGrainTexture,
  createBedspreadTexture,
  createFloralBlanketTexture,
  createDottedGlobeTexture,
  createSkyGlassTexture,
} from './textures.js';

// Room Architectural Dimensions (meters, calibrated from user tape-measure 72.5 cm door + SfM + LiDAR roof)
export const ROOM = {
  width: 2.86,          // X: -1.43 (West) to +1.43 (East)
  halfW: 1.43,
  length: 4.65,         // Z: 0.00 (North gable) to 4.65 (South gable)
  kneeH: 1.10,          // Vertical knee wall height on East & West
  ridgeH: 2.14,         // Sharp gable peak height along X = 0 (nests cleanly inside exact 26.0 deg LiDAR roof!)
  wallThick: 0.14,      // Structural wall thickness outward
  roofThick: 0.18,      // Roof insulation thickness outward
  notchX: 0.25,         // South-East entry notch inner X face (Door wall)
  notchZ: 3.55,         // South-East entry notch inner Z face (Partition wall)
  doorWidth: 0.725,     // User-measured exact 72.5 cm (Swedish 8M) Attic bedroom door leaf!
  skylightZ0: 0.65,     // VELUX skylight North Z edge
  skylightZ1: 2.05,     // VELUX skylight South Z edge
  skylightS0: 0.00,     // Starts right on West knee wall top
  skylightS1: 1.44,     // Rises 1.44m along the West roof slope
};

export function roofY(x) {
  return ROOM.ridgeH - Math.abs(x) * ((ROOM.ridgeH - ROOM.kneeH) / ROOM.halfW);
}

const SLOPE_RISE = ROOM.ridgeH - ROOM.kneeH; // 1.20
const SLOPE_LEN = Math.hypot(ROOM.halfW, SLOPE_RISE); // 1.843909
const ROOF_ANGLE = Math.atan2(SLOPE_RISE, ROOM.halfW); // 0.7086 rad (40.6 deg)

// Utility: create a mesh with shadow defaults
function makeMesh(geo, mat, name = '') {
  const m = new THREE.Mesh(geo, mat);
  if (name) m.name = name;
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

// Utility: build a closed extruded polygon slab with clean metric UVs
function createPolygonSlab(points2D, depth, material, name) {
  const shape = new THREE.Shape();
  points2D.forEach(([x, y], idx) => {
    if (idx === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  });
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: false,
    curveSegments: 8,
  });
  // Scale UVs slightly so world-space meters tile nicely
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * 0.45, uv.getY(i) * 0.45);
  }
  uv.needsUpdate = true;
  return makeMesh(geo, material, name);
}

// Utility: create a flat quad mesh given 4 CCW 3D points (front face follows right-hand rule)
function createQuad(p0, p1, p2, p3, material, name) {
  const geo = new THREE.BufferGeometry();
  const vertices = new Float32Array([
    p0.x, p0.y, p0.z,
    p1.x, p1.y, p1.z,
    p2.x, p2.y, p2.z,
    p0.x, p0.y, p0.z,
    p2.x, p2.y, p2.z,
    p3.x, p3.y, p3.z,
  ]);
  const uvs = new Float32Array([
    0, 0, 1, 0, 1, 1,
    0, 0, 1, 1, 0, 1,
  ]);
  geo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return makeMesh(geo, material, name);
}

// Utility: place a rectangular trim strip between two 3D points A and B
function createTrimBeam(a, b, width, height, material, name) {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const geo = new THREE.BoxGeometry(len, height, width);
  const mesh = makeMesh(geo, material, name);
  mesh.position.copy(a).add(b).multiplyScalar(0.5);
  // Align local +X along dir
  const q = new THREE.Quaternion().setFromUnitVectors(
    new THREE.Vector3(1, 0, 0),
    dir.clone().normalize()
  );
  mesh.quaternion.copy(q);
  return mesh;
}

export function buildRoomScene({ includeLights = true, doorOpenAngle = 0 } = {}) {
  const root = new THREE.Group();
  root.name = 'Attic_Bedroom_Model';

  // ==================== TEXTURES & MATERIALS ====================
  const parquetTex = createParquetTexture();
  parquetTex.repeat.set(1.1, 1.1); // scaled cleanly for world-meter floor UVs

  const rugTex = createRunnerRugTexture();
  const charcoalTex = createCharcoalWallTexture();
  const ceilingTex = createCeilingPanelTexture();
  const cherryWoodTex = createWoodGrainTexture(162, 76, 38, 505);
  const oakRackTex = createWoodGrainTexture(184, 122, 66, 512);
  const bedspreadTex = createBedspreadTexture();
  const floralTex = createFloralBlanketTexture();
  const globeTex = createDottedGlobeTexture();
  const skyGlassTex = createSkyGlassTexture();

  const mat = {
    floor: new THREE.MeshStandardMaterial({
      name: 'HoneyOak_Parquet',
      map: parquetTex,
      roughness: 0.42,
      metalness: 0.04,
    }),
    wallCharcoal: new THREE.MeshStandardMaterial({
      name: 'Wall_DarkCharcoal',
      map: charcoalTex,
      roughness: 0.88,
      metalness: 0.02,
    }),
    wallExterior: new THREE.MeshStandardMaterial({
      name: 'Exterior_Shell',
      color: 0xd5d2cb,
      roughness: 0.9,
      metalness: 0.0,
    }),
    roofExterior: new THREE.MeshStandardMaterial({
      name: 'Roof_ExteriorSlate',
      color: 0x2c323b,
      roughness: 0.78,
      metalness: 0.08,
    }),
    ceilingWhite: new THREE.MeshStandardMaterial({
      name: 'Ceiling_WhitePanels',
      map: ceilingTex,
      roughness: 0.82,
      metalness: 0.02,
    }),
    trimWhite: new THREE.MeshStandardMaterial({
      name: 'Trim_MatteWhite',
      color: 0xf1f0ec,
      roughness: 0.52,
      metalness: 0.04,
    }),
    creamPanel: new THREE.MeshStandardMaterial({
      name: 'North_CreamPanel',
      color: 0xdedbd2,
      roughness: 0.72,
      metalness: 0.02,
    }),
    doorWhite: new THREE.MeshStandardMaterial({
      name: 'Door_SatinWhite',
      color: 0xf4f3ef,
      roughness: 0.42,
      metalness: 0.05,
    }),
    whiteMelamine: new THREE.MeshStandardMaterial({
      name: 'IKEA_WhiteMelamine',
      color: 0xf3f4f5,
      roughness: 0.36,
      metalness: 0.04,
    }),
    whitePlastic: new THREE.MeshStandardMaterial({
      name: 'White_Plastic',
      color: 0xededef,
      roughness: 0.34,
      metalness: 0.05,
    }),
    radiatorWhite: new THREE.MeshStandardMaterial({
      name: 'Radiator_EnamelWhite',
      color: 0xf0efe9,
      roughness: 0.28,
      metalness: 0.18,
    }),
    chrome: new THREE.MeshStandardMaterial({
      name: 'Brushed_Chrome',
      color: 0xd4d8de,
      roughness: 0.22,
      metalness: 0.86,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      name: 'Matte_BlackMetal',
      color: 0x22252a,
      roughness: 0.38,
      metalness: 0.65,
    }),
    cherryWood: new THREE.MeshStandardMaterial({
      name: 'Cherry_DeskWood',
      map: cherryWoodTex,
      roughness: 0.42,
      metalness: 0.05,
    }),
    oakRackWood: new THREE.MeshStandardMaterial({
      name: 'Honey_RackWood',
      map: oakRackTex,
      roughness: 0.55,
      metalness: 0.04,
    }),
    blackLeather: new THREE.MeshStandardMaterial({
      name: 'Black_Leather',
      color: 0x1d1f23,
      roughness: 0.42,
      metalness: 0.08,
    }),
    blackMesh: new THREE.MeshStandardMaterial({
      name: 'Chair_BlackMesh',
      color: 0x24272c,
      roughness: 0.78,
      metalness: 0.05,
    }),
    rug: new THREE.MeshStandardMaterial({
      name: 'Runner_Rug_Ovals',
      map: rugTex,
      roughness: 0.94,
      metalness: 0.0,
    }),
    bedspread: new THREE.MeshStandardMaterial({
      name: 'Slate_Bedspread',
      map: bedspreadTex,
      roughness: 0.88,
      metalness: 0.0,
    }),
    floralBlanket: new THREE.MeshStandardMaterial({
      name: 'Floral_RoseBlanket',
      map: floralTex,
      roughness: 0.9,
      metalness: 0.0,
    }),
    limeFabric: new THREE.MeshStandardMaterial({
      name: 'Lime_GreenMat',
      color: 0x5bd43b,
      roughness: 0.82,
      metalness: 0.0,
    }),
    sageBag: new THREE.MeshStandardMaterial({
      name: 'Sage_Backpack',
      color: 0x8ea29d,
      roughness: 0.82,
      metalness: 0.02,
    }),
    pillowWhite: new THREE.MeshStandardMaterial({
      name: 'White_Pillow',
      color: 0xebeae6,
      roughness: 0.85,
      metalness: 0.0,
    }),
    bathrobeGrey: new THREE.MeshStandardMaterial({
      name: 'Grey_Bathrobe',
      color: 0x6f757c,
      roughness: 0.92,
      metalness: 0.0,
    }),
    lampShadeBlack: new THREE.MeshStandardMaterial({
      name: 'LampShade_Black',
      color: 0x1b1d20,
      roughness: 0.78,
      metalness: 0.04,
      side: THREE.FrontSide,
    }),
    lampShadeInner: new THREE.MeshStandardMaterial({
      name: 'LampShade_WhiteInner',
      color: 0xf7f3e8,
      emissive: 0xfff0cc,
      emissiveIntensity: 0.12,
      roughness: 0.7,
      side: THREE.BackSide,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      name: 'Lamp_Bulb',
      color: 0xfff8e6,
      emissive: 0xffdf99,
      emissiveIntensity: 0.6,
      roughness: 0.2,
    }),
    skylightGlass: new THREE.MeshStandardMaterial({
      name: 'Skylight_DaylightGlass',
      color: 0xdbe9f6,
      roughness: 0.06,
      metalness: 0.14,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    veluxMetal: new THREE.MeshStandardMaterial({
      name: 'Velux_GreyFrame',
      color: 0xadb3ba,
      roughness: 0.35,
      metalness: 0.55,
    }),
    globeLamp: new THREE.MeshStandardMaterial({
      name: 'Globe_DottedLamp',
      map: globeTex,
      emissive: 0xfff2d6,
      emissiveIntensity: 0.06,
      roughness: 0.48,
    }),
    trashPurple: new THREE.MeshStandardMaterial({
      name: 'TrashBin_Purple',
      color: 0x5d5788,
      roughness: 0.45,
      metalness: 0.05,
    }),
    trashBag: new THREE.MeshStandardMaterial({
      name: 'TrashBag_Mint',
      color: 0xbfd4cc,
      roughness: 0.55,
    }),
    clearBin: new THREE.MeshStandardMaterial({
      name: 'StorageBox_Translucent',
      color: 0xd6dce0,
      roughness: 0.32,
      transparent: true,
      opacity: 0.68,
    }),
    cyanCloth: new THREE.MeshStandardMaterial({
      name: 'Cyan_Cloth',
      color: 0x76ced6,
      roughness: 0.88,
    }),
    monitorScreen: new THREE.MeshStandardMaterial({
      name: 'Monitor_Screen',
      color: 0x1a1e24,
      roughness: 0.22,
      metalness: 0.18,
    }),
    stickyNote: new THREE.MeshStandardMaterial({
      name: 'Yellow_StickyNote',
      color: 0xe6cb5c,
      roughness: 0.8,
    }),
    teddyBeige: new THREE.MeshStandardMaterial({
      name: 'Plush_TeddyBear',
      color: 0xd8b2a2,
      roughness: 0.95,
    }),
    crocOlive: new THREE.MeshStandardMaterial({
      name: 'Plush_Crocodile',
      color: 0x787d4e,
      roughness: 0.92,
    }),
    hoodieNavy: new THREE.MeshStandardMaterial({
      name: 'Hoodie_Navy',
      color: 0x222938,
      roughness: 0.9,
    }),
    hoodieGrey: new THREE.MeshStandardMaterial({
      name: 'Hoodie_Grey',
      color: 0xb8bec6,
      roughness: 0.88,
    }),
    cordWhite: new THREE.MeshStandardMaterial({
      name: 'PowerCord_White',
      color: 0xe8e8e6,
      roughness: 0.55,
    }),
  };

  // ==================== SCENE GROUPS ====================
  const archGroup = new THREE.Group();
  archGroup.name = 'Architecture';
  root.add(archGroup);

  const furnGroup = new THREE.Group();
  furnGroup.name = 'Furniture';
  root.add(furnGroup);

  const refs = {
    cutaway: {
      roofWest: null,
      roofEast: null,
      wallNorth: null,
      wallSouth: null,
      wallWestKnee: null,
      wallEastKnee: null,
      wallSEAlcove: null,
    },
    clutterItems: [],
    lamps: {
      floorLampLight: null,
      bedsideLampLight: null,
      lampBulbMat: mat.lampBulb,
      lampShadeInnerMat: mat.lampShadeInner,
      skylightGlassMat: mat.skylightGlass,
      globeMat: mat.globeLamp,
    },
    fanBlades: null,
  };

  function tagClutter(obj) {
    obj.userData.isClutter = true;
    refs.clutterItems.push(obj);
    return obj;
  }

  // ==================== 1. FLOOR ====================
  {
    const floorGroup = new THREE.Group();
    floorGroup.name = 'Floor';
    const floorPts = [
      [-ROOM.halfW, 0],
      [ROOM.halfW, 0],
      [ROOM.halfW, ROOM.notchZ],
      [ROOM.notchX, ROOM.notchZ],
      [ROOM.notchX, ROOM.length],
      [-ROOM.halfW, ROOM.length],
    ];
    const shape = new THREE.Shape();
    floorPts.forEach(([x, z], i) => (i === 0 ? shape.moveTo(x, z) : shape.lineTo(x, z)));
    shape.closePath();

    const floorGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.12, bevelEnabled: false });
    // Rotate +90 deg around X so (x, y_shape, z_ext) -> (x, -z_ext, y_shape) => top at Y = 0!
    floorGeo.rotateX(Math.PI / 2);
    // Normalize UVs in meters so oak strips run along Z
    const pos = floorGeo.attributes.position;
    const uv = floorGeo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, (pos.getX(i) + ROOM.halfW) * 0.72, pos.getZ(i) * 0.55);
    }
    uv.needsUpdate = true;

    const floorMesh = makeMesh(floorGeo, mat.floor, 'Oak_Parquet_Floor');
    floorMesh.castShadow = false;
    floorGroup.add(floorMesh);
    archGroup.add(floorGroup);
  }

  // ==================== 2. WALLS ====================
  const T = ROOM.wallThick;
  const hNotch = roofY(ROOM.notchX); // 2.1257m

  // 2a. North Gable Wall (Z = 0, behind desk & bed)
  {
    const g = new THREE.Group();
    g.name = 'Wall_North';
    const pts = [
      [-ROOM.halfW, 0],
      [ROOM.halfW, 0],
      [ROOM.halfW, ROOM.kneeH],
      [0, ROOM.ridgeH],
      [-ROOM.halfW, ROOM.kneeH],
    ];
    const slab = createPolygonSlab(pts, T, mat.wallCharcoal, 'North_Gable_Wall');
    slab.position.z = -T;
    g.add(slab);

    // Tall off-white rectangular panel centered near ridge (visible in 00:16, 00:20)
    const panel = makeMesh(
      new THREE.BoxGeometry(0.58, 1.90, 0.018),
      mat.creamPanel,
      'North_Wall_WhitePanel'
    );
    panel.position.set(0.0, 1.09, 0.009);
    g.add(panel);

    // Bedside Wall Reading Lamp mounted on North gable wall above bed head (00:16, 00:22)
    const bedLamp = new THREE.Group();
    bedLamp.name = 'Bedside_Reading_Lamp';
    const mountDisc = makeMesh(new THREE.CylinderGeometry(0.045, 0.045, 0.022, 18), mat.chrome, 'WallMount');
    mountDisc.rotation.x = Math.PI / 2;
    mountDisc.position.set(0.46, 1.56, 0.012);
    bedLamp.add(mountDisc);

    const arm = makeMesh(new THREE.CylinderGeometry(0.007, 0.007, 0.14, 10), mat.chrome, 'LampArm');
    arm.position.set(0.43, 1.51, 0.06);
    arm.rotation.set(0.55, 0, 0.35);
    bedLamp.add(arm);

    const shade = makeMesh(
      new THREE.ConeGeometry(0.055, 0.125, 20, 1, true),
      mat.veluxMetal,
      'SpotShade'
    );
    shade.material = mat.veluxMetal.clone();
    shade.material.side = THREE.DoubleSide;
    shade.position.set(0.38, 1.47, 0.10);
    shade.rotation.set(0.7, 0, 0.85);
    bedLamp.add(shade);

    // Vertical white power cord running down wall to behind bed + inline switch
    const cord = makeMesh(new THREE.CylinderGeometry(0.0035, 0.0035, 1.12, 8), mat.cordWhite, 'LampCord');
    cord.position.set(0.46, 0.99, 0.014);
    bedLamp.add(cord);

    const inlineSwitch = makeMesh(new THREE.BoxGeometry(0.022, 0.055, 0.016), mat.whitePlastic, 'InlineSwitch');
    inlineSwitch.position.set(0.46, 1.06, 0.016);
    bedLamp.add(inlineSwitch);

    g.add(bedLamp);

    // North baseboard
    const baseN = makeMesh(new THREE.BoxGeometry(ROOM.width, 0.075, 0.015), mat.trimWhite, 'Baseboard_North');
    baseN.position.set(0, 0.0375, 0.0075);
    g.add(baseN);

    // North angled ceiling trim moldings
    g.add(createTrimBeam(
      new THREE.Vector3(-ROOM.halfW, ROOM.kneeH, 0.02),
      new THREE.Vector3(0, ROOM.ridgeH, 0.02),
      0.04, 0.035, mat.trimWhite, 'Crown_North_West'
    ));
    g.add(createTrimBeam(
      new THREE.Vector3(0, ROOM.ridgeH, 0.02),
      new THREE.Vector3(ROOM.halfW, ROOM.kneeH, 0.02),
      0.04, 0.035, mat.trimWhite, 'Crown_North_East'
    ));

    refs.cutaway.wallNorth = g;
    archGroup.add(g);
  }

  // 2b. South Gable Wall (Z = 4.65, entry alcove end behind bathrobe & MALM)
  {
    const g = new THREE.Group();
    g.name = 'Wall_South';
    const pts = [
      [-ROOM.halfW, 0],
      [ROOM.notchX, 0],
      [ROOM.notchX, hNotch],
      [0, ROOM.ridgeH],
      [-ROOM.halfW, ROOM.kneeH],
    ];
    const slab = createPolygonSlab(pts, T, mat.wallCharcoal, 'South_Gable_Wall');
    slab.position.z = ROOM.length;
    g.add(slab);

    // South baseboard
    const sWidth = ROOM.halfW + ROOM.notchX; // 1.65m
    const baseS = makeMesh(new THREE.BoxGeometry(sWidth, 0.075, 0.015), mat.trimWhite, 'Baseboard_South');
    baseS.position.set((-ROOM.halfW + ROOM.notchX) / 2, 0.0375, ROOM.length - 0.0075);
    g.add(baseS);

    // South angled ceiling trim
    g.add(createTrimBeam(
      new THREE.Vector3(-ROOM.halfW, ROOM.kneeH, ROOM.length - 0.02),
      new THREE.Vector3(0, ROOM.ridgeH, ROOM.length - 0.02),
      0.04, 0.035, mat.trimWhite, 'Crown_South_West'
    ));
    g.add(createTrimBeam(
      new THREE.Vector3(0, ROOM.ridgeH, ROOM.length - 0.02),
      new THREE.Vector3(ROOM.notchX, hNotch, ROOM.length - 0.02),
      0.04, 0.035, mat.trimWhite, 'Crown_South_East'
    ));

    // Vertical Wooden Pocket Organizer Strip on South gable wall (00:02.6, 00:25.6)
    const org = new THREE.Group();
    org.name = 'Vertical_Wooden_Organizer';
    const backStrip = makeMesh(new THREE.BoxGeometry(0.15, 1.18, 0.016), mat.oakRackWood, 'Org_Back');
    backStrip.position.set(-0.68, 0.96, ROOM.length - 0.012);
    org.add(backStrip);
    const pocketHeights = [0.54, 0.78, 1.02, 1.26, 1.46];
    pocketHeights.forEach((py, idx) => {
      const box = makeMesh(new THREE.BoxGeometry(0.14, 0.11, 0.085), mat.oakRackWood, `Org_Pocket_${idx}`);
      box.position.set(-0.68, py, ROOM.length - 0.055);
      org.add(box);
      if (idx === 2) {
        // Dark green pouch/item in middle cubby visible in video 00:02.6
        const item = makeMesh(
          new THREE.BoxGeometry(0.13, 0.08, 0.075),
          new THREE.MeshStandardMaterial({ color: 0x1e4a35, roughness: 0.85 }),
          'Org_GreenItem'
        );
        item.position.set(-0.68, py + 0.03, ROOM.length - 0.065);
        org.add(item);
      }
    });
    g.add(org);

    // Hanging Grey Bathrobe on wall hook near door hinges (00:03.6, 00:25.6)
    const robe = new THREE.Group();
    robe.name = 'Hanging_Grey_Bathrobe';
    const hook = makeMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.04, 10), mat.darkMetal, 'RobeHook');
    hook.rotation.x = Math.PI / 2;
    hook.position.set(-0.14, 1.76, ROOM.length - 0.02);
    robe.add(hook);

    // Sculpted draped bathrobe silhouette
    const robeUpper = makeMesh(new THREE.CylinderGeometry(0.06, 0.15, 0.65, 14), mat.bathrobeGrey, 'RobeUpper');
    robeUpper.scale.set(1.1, 1, 0.45);
    robeUpper.position.set(-0.14, 1.42, ROOM.length - 0.07);
    robe.add(robeUpper);

    const robeLower = makeMesh(new THREE.CylinderGeometry(0.13, 0.12, 0.82, 14), mat.bathrobeGrey, 'RobeLower');
    robeLower.scale.set(1.0, 1, 0.42);
    robeLower.position.set(-0.13, 0.72, ROOM.length - 0.065);
    robe.add(robeLower);

    const sleeve = makeMesh(new THREE.CylinderGeometry(0.048, 0.055, 0.56, 12), mat.bathrobeGrey, 'RobeSleeve');
    sleeve.position.set(-0.04, 1.24, ROOM.length - 0.085);
    sleeve.rotation.z = 0.12;
    robe.add(sleeve);

    tagClutter(robe);
    g.add(robe);

    refs.cutaway.wallSouth = g;
    archGroup.add(g);
  }

  // 2c. West Knee Wall (X = -1.40, Z = 0..4.65, Y = 0..1.14)
  {
    const g = new THREE.Group();
    g.name = 'Wall_West_Knee';
    const wall = makeMesh(
      new THREE.BoxGeometry(T, ROOM.kneeH, ROOM.length + T * 2),
      mat.wallCharcoal,
      'West_Knee_Wall'
    );
    wall.position.set(-ROOM.halfW - T / 2, ROOM.kneeH / 2, ROOM.length / 2);
    g.add(wall);

    const baseW = makeMesh(new THREE.BoxGeometry(0.015, 0.075, ROOM.length), mat.trimWhite, 'Baseboard_West');
    baseW.position.set(-ROOM.halfW + 0.0075, 0.0375, ROOM.length / 2);
    g.add(baseW);

    // White ceiling cove trim along West knee wall (breaks cleanly around skylight sill!)
    g.add(createTrimBeam(
      new THREE.Vector3(-ROOM.halfW + 0.018, ROOM.kneeH - 0.015, 0),
      new THREE.Vector3(-ROOM.halfW + 0.018, ROOM.kneeH - 0.015, ROOM.skylightZ0),
      0.036, 0.036, mat.trimWhite, 'Crown_West_North'
    ));
    g.add(createTrimBeam(
      new THREE.Vector3(-ROOM.halfW + 0.018, ROOM.kneeH - 0.015, ROOM.skylightZ1),
      new THREE.Vector3(-ROOM.halfW + 0.018, ROOM.kneeH - 0.015, ROOM.length),
      0.036, 0.036, mat.trimWhite, 'Crown_West_South'
    ));

    refs.cutaway.wallWestKnee = g;
    archGroup.add(g);
  }

  // 2d. East Knee Wall (X = +1.40, Z = 0..3.55, Y = 0..1.14)
  {
    const g = new THREE.Group();
    g.name = 'Wall_East_Knee';
    const wall = makeMesh(
      new THREE.BoxGeometry(T, ROOM.kneeH, ROOM.notchZ + T * 2),
      mat.wallCharcoal,
      'East_Knee_Wall'
    );
    wall.position.set(ROOM.halfW + T / 2, ROOM.kneeH / 2, ROOM.notchZ / 2);
    g.add(wall);

    const baseE = makeMesh(new THREE.BoxGeometry(0.015, 0.075, ROOM.notchZ), mat.trimWhite, 'Baseboard_East');
    baseE.position.set(ROOM.halfW - 0.0075, 0.0375, ROOM.notchZ / 2);
    g.add(baseE);

    g.add(createTrimBeam(
      new THREE.Vector3(ROOM.halfW - 0.018, ROOM.kneeH - 0.015, 0),
      new THREE.Vector3(ROOM.halfW - 0.018, ROOM.kneeH - 0.015, ROOM.notchZ),
      0.036, 0.036, mat.trimWhite, 'Crown_East'
    ));

    refs.cutaway.wallEastKnee = g;
    archGroup.add(g);
  }

  // 2e. South-East Entry Alcove Walls (Partition Wall Z=3.55 + Door Wall X=+0.25 + White Door + Decor)
  {
    const g = new THREE.Group();
    g.name = 'Wall_SE_Alcove';

    // Partition wall facing North (Z = 3.55, X = +0.25 .. +1.40)
    const partPts = [
      [ROOM.notchX, 0],
      [ROOM.halfW, 0],
      [ROOM.halfW, ROOM.kneeH],
      [ROOM.notchX, hNotch],
    ];
    const partSlab = createPolygonSlab(partPts, T, mat.wallCharcoal, 'SE_Partition_Wall');
    partSlab.position.z = ROOM.notchZ;
    g.add(partSlab);

    // Baseboard on SE partition wall
    const partW = ROOM.halfW - ROOM.notchX; // 1.15m
    const basePart = makeMesh(new THREE.BoxGeometry(partW, 0.075, 0.015), mat.trimWhite, 'Baseboard_SE_Partition');
    basePart.position.set(ROOM.notchX + partW / 2, 0.0375, ROOM.notchZ - 0.0075);
    g.add(basePart);

    // White crown trim along angled top of SE partition wall (prominent in 00:07, 00:25!)
    g.add(createTrimBeam(
      new THREE.Vector3(ROOM.notchX, hNotch, ROOM.notchZ - 0.018),
      new THREE.Vector3(ROOM.halfW, ROOM.kneeH, ROOM.notchZ - 0.018),
      0.04, 0.04, mat.trimWhite, 'Crown_SE_Partition'
    ));

    // Door Wall (X = +0.25, Z = 3.55 .. 4.65) with exact 72.5 cm (Swedish 8M) door leaf!
    const doorZ0 = 3.78;
    const doorZ1 = 4.525; // 0.745 m clear opening -> 0.725 m exact door leaf!
    const doorH = 2.02;

    // North strip next to door (Z = 3.55 .. 3.74)
    const stripN = makeMesh(
      new THREE.BoxGeometry(T, hNotch, doorZ0 - ROOM.notchZ),
      mat.wallCharcoal,
      'DoorWall_NorthStrip'
    );
    stripN.position.set(ROOM.notchX + T / 2, hNotch / 2, (ROOM.notchZ + doorZ0) / 2);
    g.add(stripN);

    // Header above door (Z = 3.74 .. 4.54, Y = 2.02 .. hNotch)
    const headerH = hNotch - doorH;
    const header = makeMesh(
      new THREE.BoxGeometry(T, headerH, doorZ1 - doorZ0),
      mat.wallCharcoal,
      'DoorWall_Header'
    );
    header.position.set(ROOM.notchX + T / 2, doorH + headerH / 2, (doorZ0 + doorZ1) / 2);
    g.add(header);

    // South strip next to door (Z = 4.54 .. 4.65)
    const stripS = makeMesh(
      new THREE.BoxGeometry(T, hNotch, ROOM.length - doorZ1),
      mat.wallCharcoal,
      'DoorWall_SouthStrip'
    );
    stripS.position.set(ROOM.notchX + T / 2, hNotch / 2, (doorZ1 + ROOM.length) / 2);
    g.add(stripS);

    // Baseboard on North strip of door wall
    const baseDN = makeMesh(
      new THREE.BoxGeometry(0.015, 0.075, doorZ0 - ROOM.notchZ),
      mat.trimWhite,
      'Baseboard_DoorWall_N'
    );
    baseDN.position.set(ROOM.notchX - 0.0075, 0.0375, (ROOM.notchZ + doorZ0) / 2);
    g.add(baseDN);

    // White Entry Door + Architrave Casing + Handle + Hinges (00:03.6, 00:05.3, 00:07.3)
    const doorGroup = new THREE.Group();
    doorGroup.name = 'Entry_Door_White';

    // Pivot on South hinge (X = notchX, Z = doorZ1) so positive doorOpenAngle swings inward (-X) into Attic Bedroom!
    const doorPivot = new THREE.Group();
    doorPivot.name = 'Door_Leaf_Pivot';
    doorPivot.position.set(ROOM.notchX + 0.01, 0, doorZ1 - 0.01);
    doorPivot.rotation.y = doorOpenAngle;

    const doorW = doorZ1 - doorZ0 - 0.02;
    const doorLeaf = makeMesh(
      new THREE.BoxGeometry(0.042, doorH - 0.01, doorW),
      mat.doorWhite,
      'Door_Leaf'
    );
    doorLeaf.position.set(0.02, doorH / 2, -doorW / 2);
    doorPivot.add(doorLeaf);

    // Chrome door handle + lock rosette mounted on door leaf (on both sides!)
    [-0.004, 0.046].forEach((hx, sideIdx) => {
      const rosette = makeMesh(new THREE.CylinderGeometry(0.024, 0.024, 0.01, 14), mat.chrome, `Handle_Rosette_${sideIdx}`);
      rosette.rotation.z = Math.PI / 2;
      rosette.position.set(hx, 1.00, -doorW + 0.07);
      doorPivot.add(rosette);

      const dir = sideIdx === 0 ? -1 : 1;
      const leverStem = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.045, 10), mat.chrome, `Handle_Stem_${sideIdx}`);
      leverStem.rotation.z = Math.PI / 2;
      leverStem.position.set(hx + dir * 0.022, 1.00, -doorW + 0.07);
      doorPivot.add(leverStem);

      const leverBar = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.11, 10), mat.chrome, `Handle_Lever_${sideIdx}`);
      leverBar.rotation.x = Math.PI / 2;
      leverBar.position.set(hx + dir * 0.042, 1.00, -doorW + 0.12);
      doorPivot.add(leverBar);

      const lockPlate = makeMesh(new THREE.CylinderGeometry(0.021, 0.021, 0.01, 14), mat.chrome, `Lock_Rosette_${sideIdx}`);
      lockPlate.rotation.z = Math.PI / 2;
      lockPlate.position.set(hx, 1.08, -doorW + 0.07);
      doorPivot.add(lockPlate);
    });
    doorGroup.add(doorPivot);
    refs.doors = [{
      id: 'Attic_Entry_Door',
      label: 'Vindsdörr',
      pivot: doorPivot,
      type: 'hinge',
      closedVal: 0,
      openVal: 1.40,
      isOpen: doorOpenAngle > 0.1,
      center: [ROOM.notchX, 1.0, (doorZ0 + doorZ1) / 2],
      yOffsetParent: true, // Attic root sits at Y = HOUSE.loftY
    }];

    // Door architrave / casing around door opening on interior (-X) face
    const casingW = 0.055;
    const casingD = 0.016;
    const caseN = makeMesh(new THREE.BoxGeometry(casingD, doorH + casingW, casingW), mat.trimWhite, 'Casing_North');
    caseN.position.set(ROOM.notchX - casingD / 2, (doorH + casingW) / 2, doorZ0 - casingW / 2 + 0.01);
    doorGroup.add(caseN);

    const caseS = makeMesh(new THREE.BoxGeometry(casingD, doorH + casingW, casingW), mat.trimWhite, 'Casing_South');
    caseS.position.set(ROOM.notchX - casingD / 2, (doorH + casingW) / 2, doorZ1 + casingW / 2 - 0.01);
    doorGroup.add(caseS);

    const caseTop = makeMesh(
      new THREE.BoxGeometry(casingD, casingW, doorZ1 - doorZ0 + casingW * 2 - 0.02),
      mat.trimWhite,
      'Casing_Top'
    );
    caseTop.position.set(ROOM.notchX - casingD / 2, doorH + casingW / 2, (doorZ0 + doorZ1) / 2);
    doorGroup.add(caseTop);

    // Two visible hinge knuckles on South jamb (00:03.6, 00:04.3)
    [0.34, 1.66].forEach((hy, i) => {
      const hinge = makeMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.075, 10), mat.chrome, `Door_Hinge_${i}`);
      hinge.position.set(ROOM.notchX - 0.004, hy, doorZ1 - 0.005);
      doorGroup.add(hinge);
    });
    g.add(doorGroup);

    // White Light Switch + Wall Power Outlet on North strip of Door Wall (00:05.3, 00:07.3)
    const lightSwitch = makeMesh(new THREE.BoxGeometry(0.014, 0.084, 0.084), mat.whitePlastic, 'Light_Switch');
    lightSwitch.position.set(ROOM.notchX - 0.007, 1.08, ROOM.notchZ + 0.09);
    g.add(lightSwitch);

    const outlet = makeMesh(new THREE.BoxGeometry(0.026, 0.082, 0.095), mat.whitePlastic, 'Wall_Power_Outlet');
    outlet.position.set(ROOM.notchX - 0.013, 0.14, ROOM.notchZ + 0.085);
    g.add(outlet);

    // Honey-Oak 2-Tier Wall Rack on SE Partition Wall (00:06.0, 00:12.0, 00:25.6)
    const rack = new THREE.Group();
    rack.name = 'Wooden_Wall_Rack';
    const rackX = 0.62;
    const rackY = 1.06;
    const rackZ = ROOM.notchZ - 0.012;
    const rBack = makeMesh(new THREE.BoxGeometry(0.42, 0.30, 0.016), mat.oakRackWood, 'Rack_Back');
    rBack.position.set(rackX, rackY, rackZ);
    rack.add(rBack);

    const rSideL = makeMesh(new THREE.BoxGeometry(0.016, 0.28, 0.095), mat.oakRackWood, 'Rack_SideL');
    rSideL.position.set(rackX - 0.202, rackY - 0.01, rackZ - 0.048);
    rack.add(rSideL);

    const rSideR = makeMesh(new THREE.BoxGeometry(0.016, 0.28, 0.095), mat.oakRackWood, 'Rack_SideR');
    rSideR.position.set(rackX + 0.202, rackY - 0.01, rackZ - 0.048);
    rack.add(rSideR);

    [-0.125, -0.005].forEach((dy, tier) => {
      const shelf = makeMesh(new THREE.BoxGeometry(0.39, 0.014, 0.09), mat.oakRackWood, `Rack_Shelf_${tier}`);
      shelf.position.set(rackX, rackY + dy, rackZ - 0.046);
      rack.add(shelf);
      const rail = makeMesh(new THREE.BoxGeometry(0.39, 0.022, 0.01), mat.oakRackWood, `Rack_Rail_${tier}`);
      rail.position.set(rackX, rackY + dy + 0.045, rackZ - 0.09);
      rack.add(rail);

      // Small collectible cases/bottles sitting on each tier
      const colors = [0x9e3c38, 0x385778, 0xd8c89e, 0x2f343c, 0x4b7a52, 0xc76b38];
      for (let k = 0; k < 6; k++) {
        const item = makeMesh(
          new THREE.BoxGeometry(0.045, 0.085 + (k % 2) * 0.015, 0.055),
          new THREE.MeshStandardMaterial({ color: colors[(k + tier * 2) % colors.length], roughness: 0.55 }),
          `Rack_Item_${tier}_${k}`
        );
        item.position.set(rackX - 0.145 + k * 0.058, rackY + dy + 0.052, rackZ - 0.05);
        rack.add(item);
      }
    });
    g.add(rack);

    // Puffy Round White Hat / Cushion mounted above wooden rack (00:07.3, 00:09.3, 00:25.6)
    const wallHat = makeMesh(
      new THREE.SphereGeometry(0.145, 20, 14),
      mat.pillowWhite,
      'Wall_White_PuffyHat'
    );
    wallHat.scale.set(1.0, 1.02, 0.42);
    wallHat.position.set(0.49, 1.54, ROOM.notchZ - 0.058);
    g.add(wallHat);

    refs.cutaway.wallSEAlcove = g;
    archGroup.add(g);
  }

  // ==================== 3. SLOPED ROOFS & VELUX SKYLIGHT ====================
  // Roof multi-material: +Y (idx 2) = exterior dark slate roof, -Y (idx 3) = interior white ceiling panels
  const roofBoxMats = [
    mat.roofExterior, // +X
    mat.roofExterior, // -X
    mat.roofExterior, // +Y (exterior roof face)
    mat.ceilingWhite, // -Y (interior ceiling face)
    mat.roofExterior, // +Z
    mat.roofExterior, // -Z
  ];
  // Exact eave extension where outer roof surface meets Y = kneeH (aligns flush with skylight sill!)
  const EAVE_EXT = SLOPE_LEN * ((Math.cos(ROOF_ANGLE) * ROOM.roofThick) / SLOPE_RISE); // ~0.257m
  // Exact ridge miter extension so East & West outer roof faces meet cleanly at X = 0!
  const RIDGE_EXT = ROOM.roofThick * Math.tan(ROOF_ANGLE); // ~0.189m

  // 3a. East Sloped Roof (Z = 0..3.55 full slope + Z = 3.55..4.65 narrow ridge-to-door strip)
  {
    const g = new THREE.Group();
    g.name = 'Roof_East';
    const rT = ROOM.roofThick;

    // Helper: creates a box aligned with East roof slope (down from ridge X=0, Y=2.34 toward +X)
    // Parameter s in [0, SLOPE_LEN]: s=0 is ridge, s=SLOPE_LEN is East knee wall!
    function makeEastRoofSlab(s0, s1, z0, z1, name) {
      const sLen = s1 - s0;
      const zLen = z1 - z0;
      const geo = new THREE.BoxGeometry(sLen, rT, zLen);
      const uv = geo.attributes.uv;
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, uv.getX(i) * (zLen / 3.5), uv.getY(i) * (sLen / SLOPE_LEN));
      }
      uv.needsUpdate = true;

      const mesh = makeMesh(geo, roofBoxMats, name);
      const sMid = (s0 + s1) / 2;
      const zMid = (z0 + z1) / 2;
      const cx = (sMid / SLOPE_LEN) * ROOM.halfW;
      const cy = ROOM.ridgeH - (sMid / SLOPE_LEN) * SLOPE_RISE;
      const nx = Math.sin(ROOF_ANGLE);
      const ny = Math.cos(ROOF_ANGLE);
      mesh.position.set(cx + nx * (rT / 2), cy + ny * (rT / 2), zMid);
      mesh.rotation.z = -ROOF_ANGLE;
      return mesh;
    }

    // Main East ceiling above Bed & Recliner
    g.add(makeEastRoofSlab(-RIDGE_EXT * 0.5, SLOPE_LEN + EAVE_EXT, -T, ROOM.notchZ + T, 'East_Roof_Main'));

    // Narrow East ceiling strip above South entry alcove (X = 0 .. +0.25)
    const sNotch = (ROOM.notchX / ROOM.halfW) * SLOPE_LEN; // 0.329m
    g.add(makeEastRoofSlab(-RIDGE_EXT * 0.5, sNotch + 0.14, ROOM.notchZ, ROOM.length + T, 'East_Roof_AlcoveStrip'));

    // Exterior ridge cap beam sealing the roof peak cleanly along the full room length
    const ridgeCap = makeMesh(
      new THREE.BoxGeometry(0.18, 0.08, ROOM.length + T * 2 + 0.02),
      mat.darkMetal,
      'Exterior_Ridge_Cap'
    );
    ridgeCap.position.set(0, ROOM.ridgeH + rT / Math.cos(ROOF_ANGLE) - 0.015, ROOM.length / 2);
    g.add(ridgeCap);

    // Small round white smoke detector near South gable peak (visible in 00:03.6)
    const smokeDet = makeMesh(new THREE.CylinderGeometry(0.052, 0.056, 0.032, 20), mat.whitePlastic, 'Smoke_Detector');
    smokeDet.position.set(0.08, roofY(0.08) - 0.015, ROOM.length - 0.14);
    smokeDet.rotation.z = -ROOF_ANGLE;
    g.add(smokeDet);

    refs.cutaway.roofEast = g;
    archGroup.add(g);
  }

  // 3b. West Sloped Roof WITH Recessed VELUX Skylight Opening & Light-Well
  {
    const g = new THREE.Group();
    g.name = 'Roof_West';
    const rT = ROOM.roofThick;

    // Parameter s in [0, SLOPE_LEN]: s=0 is West knee wall (-1.40, 1.14), s=SLOPE_LEN is ridge (0, 2.34)
    const nxW = -Math.sin(ROOF_ANGLE); // -0.6508 (outward West-Up)
    const nyW = Math.cos(ROOF_ANGLE);  // +0.7593

    function westSlopePoint(s, t = 0) {
      const f = s / SLOPE_LEN;
      return new THREE.Vector3(
        -ROOM.halfW + f * ROOM.halfW + nxW * t,
        ROOM.kneeH + f * SLOPE_RISE + nyW * t,
        0
      );
    }

    function makeWestRoofSlab(s0, s1, z0, z1, name) {
      const sLen = s1 - s0;
      const zLen = z1 - z0;
      const geo = new THREE.BoxGeometry(sLen, rT, zLen);
      const mesh = makeMesh(geo, roofBoxMats, name);
      const sMid = (s0 + s1) / 2;
      const p = westSlopePoint(sMid, rT / 2);
      mesh.position.set(p.x, p.y, (z0 + z1) / 2);
      mesh.rotation.z = ROOF_ANGLE;
      return mesh;
    }

    const sz0 = ROOM.skylightZ0;
    const sz1 = ROOM.skylightZ1;
    const ss1 = ROOM.skylightS1;

    // 3 solid roof slabs surrounding the skylight opening (aligned flush with EAVE_EXT & RIDGE_EXT!)
    g.add(makeWestRoofSlab(-EAVE_EXT, SLOPE_LEN + RIDGE_EXT * 0.5, -T, sz0, 'West_Roof_North'));
    g.add(makeWestRoofSlab(-EAVE_EXT, SLOPE_LEN + RIDGE_EXT * 0.5, sz1, ROOM.length + T, 'West_Roof_South'));
    g.add(makeWestRoofSlab(ss1, SLOPE_LEN + RIDGE_EXT * 0.5, sz0, sz1, 'West_Roof_AboveSkylight'));

    // Recessed VELUX Skylight Light-Well (Horizontal bottom sill + perpendicular top reveal + vertical N/S cheeks)
    const skylightGroup = new THREE.Group();
    skylightGroup.name = 'VELUX_Skylight';

    // Exact 2D (x,y) coordinates of light-well corners
    const innerBot = new THREE.Vector3(-ROOM.halfW, ROOM.kneeH, 0);
    // Horizontal sill extends straight West at Y = kneeH until it hits outer roof plane (t = rT):
    const sillDepth = rT / Math.sin(ROOF_ANGLE); // ~0.338m horizontal white sill!
    const outerBot = new THREE.Vector3(-ROOM.halfW - sillDepth, ROOM.kneeH, 0);
    const innerTop = westSlopePoint(ss1, 0);
    const outerTop = westSlopePoint(ss1, rT);

    const pIB_N = new THREE.Vector3(innerBot.x, innerBot.y, sz0);
    const pIB_S = new THREE.Vector3(innerBot.x, innerBot.y, sz1);
    const pOB_N = new THREE.Vector3(outerBot.x, outerBot.y, sz0);
    const pOB_S = new THREE.Vector3(outerBot.x, outerBot.y, sz1);

    const pIT_N = new THREE.Vector3(innerTop.x, innerTop.y, sz0);
    const pIT_S = new THREE.Vector3(innerTop.x, innerTop.y, sz1);
    const pOT_N = new THREE.Vector3(outerTop.x, outerTop.y, sz0);
    const pOT_S = new THREE.Vector3(outerTop.x, outerTop.y, sz1);

    const wellMat = mat.trimWhite.clone();
    wellMat.side = THREE.DoubleSide;

    // Bottom horizontal white windowsill (facing UP into room)
    skylightGroup.add(createQuad(pOB_N, pOB_S, pIB_S, pIB_N, wellMat, 'Skylight_Horizontal_Sill'));
    // Top white reveal (facing down-west)
    skylightGroup.add(createQuad(pIT_N, pIT_S, pOT_S, pOT_N, wellMat, 'Skylight_Top_Reveal'));
    // North cheek wall (facing +Z South into well)
    skylightGroup.add(createQuad(pIB_N, pOB_N, pOT_N, pIT_N, wellMat, 'Skylight_North_Cheek'));
    // South cheek wall (facing -Z North into well)
    skylightGroup.add(createQuad(pOB_S, pIB_S, pIT_S, pOT_S, wellMat, 'Skylight_South_Cheek'));

    // VELUX Sash Frame + Blind Side Tracks + Glass Pane inset cleanly inside the outer roof plane
    const slopeDir = outerTop.clone().sub(outerBot).normalize();
    const sashBot = outerBot.clone().addScaledVector(slopeDir, 0.04);
    const sashTop = outerTop.clone().addScaledVector(slopeDir, -0.02);
    const skySpanS = sashBot.distanceTo(sashTop);
    const skySpanZ = sz1 - sz0;
    const skyCenter = sashBot.clone().add(sashTop).multiplyScalar(0.5);
    skyCenter.z = (sz0 + sz1) / 2;

    const frameGroup = new THREE.Group();
    frameGroup.name = 'VELUX_Sash_Frame';
    frameGroup.position.copy(skyCenter);
    frameGroup.rotation.z = ROOF_ANGLE;

    const fBar = 0.068;
    const fDep = 0.065;
    const barBot = makeMesh(new THREE.BoxGeometry(fBar, fDep, skySpanZ), mat.whitePlastic, 'Sash_Bottom');
    barBot.position.set(-skySpanS / 2 + fBar / 2, -0.01, 0);
    frameGroup.add(barBot);

    const barTop = makeMesh(new THREE.BoxGeometry(fBar, fDep, skySpanZ), mat.whitePlastic, 'Sash_Top');
    barTop.position.set(skySpanS / 2 - fBar / 2, -0.01, 0);
    frameGroup.add(barTop);

    const barN = makeMesh(new THREE.BoxGeometry(skySpanS, fDep, fBar), mat.whitePlastic, 'Sash_North');
    barN.position.set(0, -0.01, -skySpanZ / 2 + fBar / 2);
    frameGroup.add(barN);

    const barS = makeMesh(new THREE.BoxGeometry(skySpanS, fDep, fBar), mat.whitePlastic, 'Sash_South');
    barS.position.set(0, -0.01, skySpanZ / 2 - fBar / 2);
    frameGroup.add(barS);

    // Metallic grey VELUX pleated blind rails & stacked blind cassette on North edge (00:18.3, 00:26.0)
    const railN = makeMesh(new THREE.BoxGeometry(skySpanS - fBar * 2, 0.032, 0.075), mat.veluxMetal, 'Blind_Cassette_N');
    railN.position.set(0, -0.025, -skySpanZ / 2 + fBar + 0.038);
    frameGroup.add(railN);

    const railS = makeMesh(new THREE.BoxGeometry(skySpanS - fBar * 2, 0.024, 0.028), mat.veluxMetal, 'Blind_Rail_S');
    railS.position.set(0, -0.022, skySpanZ / 2 - fBar - 0.014);
    frameGroup.add(railS);

    // Small VELUX latch handle on bottom bar
    const latch = makeMesh(new THREE.BoxGeometry(0.024, 0.022, 0.14), mat.veluxMetal, 'VELUX_Handle');
    latch.position.set(-skySpanS / 2 + fBar + 0.01, -0.032, -skySpanZ * 0.25);
    frameGroup.add(latch);

    // Glass pane
    const glass = makeMesh(
      new THREE.PlaneGeometry(skySpanS - fBar * 2, skySpanZ - fBar * 2),
      mat.skylightGlass,
      'Skylight_Glass'
    );
    glass.rotation.x = Math.PI / 2;
    glass.position.set(0, 0.01, 0);
    glass.castShadow = false;
    glass.receiveShadow = false;
    frameGroup.add(glass);

    // Exterior dark flashing frame sitting flush on the outer roof slope
    [
      [-skySpanS / 2 - 0.01, 0.025, 0, 0.045, 0.022, skySpanZ + 0.06],
      [skySpanS / 2 + 0.01, 0.025, 0, 0.045, 0.022, skySpanZ + 0.06],
      [0, 0.025, -skySpanZ / 2 - 0.01, skySpanS + 0.06, 0.022, 0.045],
      [0, 0.025, skySpanZ / 2 + 0.01, skySpanS + 0.06, 0.022, 0.045],
    ].forEach(([x, y, z, sx, sy, sz], i) => {
      const fl = makeMesh(new THREE.BoxGeometry(sx, sy, sz), mat.darkMetal, `Roof_Flashing_${i}`);
      fl.position.set(x, y, z);
      frameGroup.add(fl);
    });

    skylightGroup.add(frameGroup);
    g.add(skylightGroup);

    // Small lip/trim below horizontal sill on interior West knee wall
    g.add(createTrimBeam(
      new THREE.Vector3(-ROOM.halfW + 0.012, ROOM.kneeH - 0.012, sz0),
      new THREE.Vector3(-ROOM.halfW + 0.012, ROOM.kneeH - 0.012, sz1),
      0.024, 0.024, mat.trimWhite, 'Skylight_Sill_Lip'
    ));

    refs.cutaway.roofWest = g;
    archGroup.add(g);
  }

  // ==================== 4. FURNITURE & ROOM OBJECTS ====================

  // 4.1 Runner Rug (Black / Dark Grey / White Curved Ovals, 00:00, 00:20, 00:25)
  {
    const rug = makeMesh(
      new THREE.BoxGeometry(0.80, 0.008, 2.46),
      mat.rug,
      'Runner_Rug_Ovals'
    );
    rug.position.set(-0.06, 0.004, 2.15); // X: -0.46..+0.34, Z: 0.92..3.38
    rug.castShadow = false;
    furnGroup.add(rug);
  }

  // 4.2 Cherry-Wood Computer Desk + Monitor + Keyboard + Clutter (NW corner, 00:18, 00:20, 00:30)
  {
    const desk = new THREE.Group();
    desk.name = 'Desk_Area';
    // Desk spans X: -1.38 .. -0.72 (depth 0.66m), Z: 0.02 .. 1.32 (length 1.30m), H: 0.74m
    const deskX = -1.05;
    const deskZ = 0.67;
    const deskH = 0.74;

    // Tabletop
    const top = makeMesh(new THREE.BoxGeometry(0.66, 0.032, 1.30), mat.cherryWood, 'Desk_Top');
    top.position.set(deskX, deskH - 0.016, deskZ);
    desk.add(top);

    // South side cabinet / drawer pedestal (visible at 00:19.6, 00:20.0, 00:30.6)
    const pedS = makeMesh(new THREE.BoxGeometry(0.58, deskH - 0.04, 0.36), mat.cherryWood, 'Desk_Pedestal_South');
    pedS.position.set(deskX - 0.02, (deskH - 0.04) / 2, 1.12);
    desk.add(pedS);

    // Drawer fronts + small handles on South pedestal facing East (+X)
    [0.14, 0.36, 0.56].forEach((dy, idx) => {
      const df = makeMesh(new THREE.BoxGeometry(0.014, 0.17, 0.32), mat.cherryWood, `Desk_Drawer_${idx}`);
      df.position.set(deskX + 0.275, dy, 1.12);
      desk.add(df);
      const pull = makeMesh(new THREE.BoxGeometry(0.018, 0.014, 0.09), mat.darkMetal, `Desk_Pull_${idx}`);
      pull.position.set(deskX + 0.288, dy + 0.02, 1.12);
      desk.add(pull);
    });

    // North support panel & West back modesty panel
    const legN = makeMesh(new THREE.BoxGeometry(0.60, deskH - 0.03, 0.032), mat.cherryWood, 'Desk_Leg_North');
    legN.position.set(deskX - 0.02, (deskH - 0.03) / 2, 0.04);
    desk.add(legN);

    const backMod = makeMesh(new THREE.BoxGeometry(0.024, 0.46, 1.24), mat.cherryWood, 'Desk_ModestyPanel');
    backMod.position.set(-1.35, 0.48, deskZ);
    desk.add(backMod);

    // Black PC Monitor (against West wall, facing East, with yellow sticky note! 00:18.3)
    const monitor = new THREE.Group();
    monitor.name = 'PC_Monitor';
    const monBase = makeMesh(new THREE.BoxGeometry(0.18, 0.014, 0.22), mat.darkMetal, 'Monitor_Base');
    monBase.position.set(-1.26, deskH + 0.007, 0.56);
    monitor.add(monBase);

    const monNeck = makeMesh(new THREE.BoxGeometry(0.035, 0.12, 0.055), mat.darkMetal, 'Monitor_Neck');
    monNeck.position.set(-1.28, deskH + 0.065, 0.56);
    monitor.add(monNeck);

    const monBody = makeMesh(new THREE.BoxGeometry(0.034, 0.33, 0.54), mat.darkMetal, 'Monitor_Frame');
    monBody.position.set(-1.27, deskH + 0.26, 0.56);
    monitor.add(monBody);

    const monPanel = makeMesh(new THREE.BoxGeometry(0.006, 0.30, 0.51), mat.monitorScreen, 'Monitor_Panel');
    monPanel.position.set(-1.251, deskH + 0.26, 0.56);
    monitor.add(monPanel);

    const sticky = makeMesh(new THREE.BoxGeometry(0.004, 0.06, 0.06), mat.stickyNote, 'Monitor_StickyNote');
    sticky.position.set(-1.246, deskH + 0.24, 0.55);
    tagClutter(sticky);
    monitor.add(sticky);
    desk.add(monitor);

    // Black Mechanical Logitech G Keyboard (00:18.3, 00:30.6)
    const kb = makeMesh(new THREE.BoxGeometry(0.145, 0.022, 0.44), mat.darkMetal, 'Keyboard_Logitech');
    kb.position.set(-0.90, deskH + 0.011, 0.50);
    kb.rotation.y = 0.06;
    desk.add(kb);

    // Wired Mouse
    const mouse = makeMesh(new THREE.BoxGeometry(0.095, 0.028, 0.058), mat.darkMetal, 'PC_Mouse');
    mouse.position.set(-0.95, deskH + 0.014, 0.85);
    desk.add(mouse);

    // Desk clutter on South half: stack of binders/laptop + black remote + headphones (00:18.3, 00:30.6)
    const deskClutter = new THREE.Group();
    deskClutter.name = 'Desk_Clutter';

    const binder1 = makeMesh(new THREE.BoxGeometry(0.24, 0.026, 0.31), mat.whitePlastic, 'Binder_White');
    binder1.position.set(-1.14, deskH + 0.013, 0.96);
    binder1.rotation.y = 0.08;
    deskClutter.add(binder1);

    const binder2 = makeMesh(new THREE.BoxGeometry(0.23, 0.024, 0.30), mat.darkMetal, 'Laptop_Closed');
    binder2.position.set(-1.13, deskH + 0.038, 0.97);
    binder2.rotation.y = -0.05;
    deskClutter.add(binder2);

    const remote = makeMesh(new THREE.BoxGeometry(0.18, 0.016, 0.042), mat.darkMetal, 'Black_Remote');
    remote.position.set(-0.96, deskH + 0.008, 1.05);
    remote.rotation.y = -0.25;
    deskClutter.add(remote);

    const charger = makeMesh(new THREE.BoxGeometry(0.065, 0.026, 0.048), mat.whitePlastic, 'Power_Adapter');
    charger.position.set(-1.02, deskH + 0.013, 0.80);
    deskClutter.add(charger);

    const headset = makeMesh(new THREE.TorusGeometry(0.068, 0.016, 10, 20, Math.PI * 1.25), mat.blackLeather, 'Desk_Headset');
    headset.rotation.x = Math.PI / 2;
    headset.position.set(-1.08, deskH + 0.02, 0.20);
    deskClutter.add(headset);

    tagClutter(deskClutter);
    desk.add(deskClutter);

    furnGroup.add(desk);
  }

  // 4.3 IKEA MARKUS Swivel Office Chair (00:16.6, 00:20.3, 00:21.0)
  {
    const chair = new THREE.Group();
    chair.name = 'Office_Chair_MARKUS';
    chair.position.set(-0.26, 0, 0.64);
    chair.rotation.y = -1.18; // Angled slightly NW toward desk/center like 00:20.3

    // 5-star brushed silver caster base
    const hub = makeMesh(new THREE.CylinderGeometry(0.036, 0.042, 0.07, 16), mat.chrome, 'Chair_Hub');
    hub.position.y = 0.085;
    chair.add(hub);

    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = makeMesh(new THREE.BoxGeometry(0.30, 0.026, 0.036), mat.chrome, `Chair_Leg_${i}`);
      leg.position.set(Math.cos(a) * 0.15, 0.078, Math.sin(a) * 0.15);
      leg.rotation.y = -a;
      chair.add(leg);

      const wheel = makeMesh(new THREE.CylinderGeometry(0.028, 0.028, 0.036, 12), mat.darkMetal, `Chair_Caster_${i}`);
      wheel.rotation.x = Math.PI / 2;
      wheel.position.set(Math.cos(a) * 0.29, 0.028, Math.sin(a) * 0.29);
      chair.add(wheel);
    }

    // Pneumatic gas cylinder
    const piston = makeMesh(new THREE.CylinderGeometry(0.024, 0.028, 0.34, 14), mat.darkMetal, 'Chair_Piston');
    piston.position.y = 0.26;
    chair.add(piston);

    // Seat cushion (black leather)
    const seat = makeMesh(new THREE.BoxGeometry(0.51, 0.075, 0.48), mat.blackLeather, 'Chair_Seat');
    seat.position.set(0, 0.46, 0.02);
    chair.add(seat);

    // Tall curved black mesh backrest + solid padded headrest at top (height ~1.34m!)
    const backTilt = -0.11;
    const backGroup = new THREE.Group();
    backGroup.position.set(0, 0.48, -0.20);
    backGroup.rotation.x = backTilt;

    // Outer frame rails of MARKUS backrest
    const frameL = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.84, 10), mat.darkMetal, 'BackFrame_L');
    frameL.position.set(-0.22, 0.44, 0);
    backGroup.add(frameL);

    const frameR = makeMesh(new THREE.CylinderGeometry(0.015, 0.015, 0.84, 10), mat.darkMetal, 'BackFrame_R');
    frameR.position.set(0.22, 0.44, 0);
    backGroup.add(frameR);

    // Translucent-look mesh panel
    const meshBack = makeMesh(new THREE.BoxGeometry(0.43, 0.66, 0.022), mat.blackMesh, 'Back_MeshPanel');
    meshBack.position.set(0, 0.38, -0.005);
    backGroup.add(meshBack);

    // Iconic padded leather headrest block at top of MARKUS
    const headRest = makeMesh(new THREE.BoxGeometry(0.43, 0.19, 0.068), mat.blackLeather, 'Back_Headrest');
    headRest.position.set(0, 0.78, 0.018);
    backGroup.add(headRest);
    chair.add(backGroup);

    // Iconic MARKUS curved silver/black looped armrests (00:20.3)
    [-0.275, 0.275].forEach((ax, idx) => {
      const armCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(ax, 0.46, 0.10),
        new THREE.Vector3(ax, 0.56, 0.16),
        new THREE.Vector3(ax, 0.66, 0.12),
        new THREE.Vector3(ax, 0.66, -0.10),
        new THREE.Vector3(ax, 0.55, -0.18),
        new THREE.Vector3(ax, 0.46, -0.14),
      ]);
      const armTube = makeMesh(new THREE.TubeGeometry(armCurve, 20, 0.016, 10, false), mat.chrome, `ArmLoop_${idx}`);
      chair.add(armTube);

      const armPad = makeMesh(new THREE.BoxGeometry(0.044, 0.026, 0.22), mat.blackLeather, `ArmPad_${idx}`);
      armPad.position.set(ax, 0.675, 0.01);
      chair.add(armPad);
    });

    furnGroup.add(chair);
  }

  // 4.4 White Panel Radiator (West knee wall, between desk & bookshelf, 00:00.6, 00:19.3)
  {
    const rad = new THREE.Group();
    rad.name = 'Radiator_Panel';
    const radBody = makeMesh(new THREE.BoxGeometry(0.072, 0.58, 0.74), mat.radiatorWhite, 'Radiator_Body');
    radBody.position.set(-1.355, 0.45, 1.75);
    rad.add(radBody);

    // Vertical corrugated radiator fins
    for (let z = 1.40; z <= 2.10; z += 0.036) {
      const fin = makeMesh(new THREE.BoxGeometry(0.016, 0.55, 0.016), mat.radiatorWhite, 'RadFin');
      fin.position.set(-1.316, 0.45, z);
      rad.add(fin);
    }
    // Top grille & white thermostat valve at South-top corner
    const grille = makeMesh(new THREE.BoxGeometry(0.078, 0.018, 0.75), mat.radiatorWhite, 'RadTop');
    grille.position.set(-1.355, 0.745, 1.75);
    rad.add(grille);

    const valve = makeMesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 12), mat.whitePlastic, 'ThermostatValve');
    valve.rotation.x = Math.PI / 2;
    valve.position.set(-1.34, 0.71, 2.15);
    rad.add(valve);

    furnGroup.add(rad);
  }

  // 4.5 Purple Wastebasket with Pale Mint Plastic Bag (00:00.0, 00:19.3)
  {
    const bin = new THREE.Group();
    bin.name = 'Trash_Bin';
    bin.position.set(-1.12, 0, 1.50);
    const body = makeMesh(new THREE.CylinderGeometry(0.118, 0.095, 0.27, 20), mat.trashPurple, 'Bin_Body');
    body.position.y = 0.135;
    bin.add(body);

    const liner = makeMesh(new THREE.CylinderGeometry(0.124, 0.11, 0.075, 18), mat.trashBag, 'Bin_BagRim');
    liner.position.y = 0.255;
    bin.add(liner);

    const paper = makeMesh(new THREE.DodecahedronGeometry(0.088, 1), mat.pillowWhite, 'Bin_Tissues');
    paper.scale.set(1.0, 0.65, 1.0);
    paper.position.y = 0.24;
    bin.add(paper);

    tagClutter(bin);
    furnGroup.add(bin);
  }

  // 4.6 White 3-Tier Open Bookshelf + Books + Storage Box + Dotted Globe Lamp (00:00.6, 00:01.3, 00:30.6)
  {
    const shelf = new THREE.Group();
    shelf.name = 'White_Bookshelf';
    // Spans X: -1.39 .. -1.09 (depth 0.30m), Z: 2.18 .. 2.96 (width 0.78m), H: 0.86m
    const sx = -1.24;
    const sz = 2.57;
    const sh = 0.86;
    const sw = 0.78;
    const sd = 0.30;

    const sideN = makeMesh(new THREE.BoxGeometry(sd, sh, 0.024), mat.whiteMelamine, 'Shelf_SideN');
    sideN.position.set(sx, sh / 2, sz - sw / 2 + 0.012);
    shelf.add(sideN);

    const sideS = makeMesh(new THREE.BoxGeometry(sd, sh, 0.024), mat.whiteMelamine, 'Shelf_SideS');
    sideS.position.set(sx, sh / 2, sz + sw / 2 - 0.012);
    shelf.add(sideS);

    const back = makeMesh(new THREE.BoxGeometry(0.014, sh, sw), mat.whiteMelamine, 'Shelf_Back');
    back.position.set(-1.383, sh / 2, sz);
    shelf.add(back);

    // 4 horizontal boards (bottom, mid1, mid2, top)
    [0.04, 0.31, 0.58, 0.85].forEach((sy, idx) => {
      const board = makeMesh(new THREE.BoxGeometry(sd - 0.01, 0.022, sw - 0.04), mat.whiteMelamine, `Shelf_Board_${idx}`);
      board.position.set(sx + 0.005, sy, sz);
      shelf.add(board);
    });

    // Clear translucent plastic storage box on bottom-South shelf (00:00.6)
    const box = makeMesh(new THREE.BoxGeometry(0.24, 0.19, 0.34), mat.clearBin, 'Plastic_StorageBin');
    box.position.set(sx + 0.02, 0.15, sz + 0.16);
    shelf.add(box);

    // Books & media on middle shelves and standing on top of bookshelf (00:00.6, 00:30.6)
    const bookColors = [0x263248, 0x8f2d2a, 0xd9cbb8, 0x2b4a3a, 0x454952, 0xb56b2e, 0x1e2128, 0x693a6b];
    // Middle shelf books
    let bz = sz - 0.34;
    for (let i = 0; i < 14; i++) {
      const thick = 0.026 + (i % 3) * 0.01;
      const bh = 0.18 + (i % 4) * 0.018;
      const book = makeMesh(
        new THREE.BoxGeometry(0.18, bh, thick),
        new THREE.MeshStandardMaterial({ color: bookColors[i % bookColors.length], roughness: 0.65 }),
        `MidBook_${i}`
      );
      book.position.set(sx + 0.02, 0.32 + bh / 2, bz + thick / 2);
      shelf.add(book);
      bz += thick + 0.006;
      if (bz > sz + 0.33) break;
    }

    // Upper shelf books
    bz = sz - 0.34;
    for (let i = 0; i < 12; i++) {
      const thick = 0.032 + (i % 2) * 0.014;
      const bh = 0.19 + (i % 3) * 0.02;
      const book = makeMesh(
        new THREE.BoxGeometry(0.19, bh, thick),
        new THREE.MeshStandardMaterial({ color: bookColors[(i + 3) % bookColors.length], roughness: 0.6 }),
        `UpperBook_${i}`
      );
      book.position.set(sx + 0.02, 0.59 + bh / 2, bz + thick / 2);
      shelf.add(book);
      bz += thick + 0.008;
      if (bz > sz + 0.32) break;
    }

    // Standing tall hardcovers on TOP of bookshelf (clearly seen in 00:00.6, 00:30.6)
    bz = sz - 0.33;
    for (let i = 0; i < 8; i++) {
      const thick = 0.036 + (i % 3) * 0.012;
      const bh = 0.21 + (i % 3) * 0.022;
      const book = makeMesh(
        new THREE.BoxGeometry(0.17, bh, thick),
        new THREE.MeshStandardMaterial({ color: bookColors[(i + 5) % bookColors.length], roughness: 0.55 }),
        `TopBook_${i}`
      );
      book.position.set(sx + 0.02, 0.86 + bh / 2, bz + thick / 2);
      shelf.add(book);
      bz += thick + 0.006;
    }

    // Dotted Constellation White Globe Lamp tucked between bookshelf & MALM (00:01.0, 00:01.3)
    const globeGroup = new THREE.Group();
    globeGroup.name = 'Dotted_Globe_Lamp';
    globeGroup.position.set(-1.22, 0.86, 2.94);

    const globeStand = makeMesh(new THREE.CylinderGeometry(0.055, 0.075, 0.05, 16), mat.whitePlastic, 'Globe_Base');
    globeStand.position.y = 0.025;
    globeGroup.add(globeStand);

    const globeSphere = makeMesh(new THREE.SphereGeometry(0.145, 24, 18), mat.globeLamp, 'Globe_Sphere');
    globeSphere.position.set(0, 0.175, 0);
    globeGroup.add(globeSphere);

    const globeButton = makeMesh(new THREE.CylinderGeometry(0.018, 0.018, 0.012, 12), mat.oakRackWood, 'Globe_Knob');
    globeButton.rotation.z = Math.PI / 2;
    globeButton.position.set(0.144, 0.175, 0);
    globeGroup.add(globeButton);

    shelf.add(globeGroup);
    furnGroup.add(shelf);
  }

  // 4.7 White Pedestal Stand Fan (00:00.0, 00:26.0, 00:30.6)
  {
    const fan = new THREE.Group();
    fan.name = 'White_Pedestal_Fan';
    fan.position.set(-0.76, 0, 2.68);
    fan.rotation.y = 1.12; // Facing roughly East-South-East into room

    // Iconic flat white X-base (00:00.0)
    const leg1 = makeMesh(new THREE.BoxGeometry(0.58, 0.024, 0.036), mat.whitePlastic, 'Fan_BaseX1');
    leg1.position.y = 0.012;
    leg1.rotation.y = Math.PI / 4;
    fan.add(leg1);

    const leg2 = makeMesh(new THREE.BoxGeometry(0.58, 0.024, 0.036), mat.whitePlastic, 'Fan_BaseX2');
    leg2.position.y = 0.012;
    leg2.rotation.y = -Math.PI / 4;
    fan.add(leg2);

    const collar = makeMesh(new THREE.CylinderGeometry(0.042, 0.048, 0.06, 16), mat.whitePlastic, 'Fan_Collar');
    collar.position.y = 0.04;
    fan.add(collar);

    // Lower white pole + upper chrome telescoping pole + switch control panel
    const poleLow = makeMesh(new THREE.CylinderGeometry(0.019, 0.022, 0.56, 14), mat.whitePlastic, 'Fan_PoleLower');
    poleLow.position.y = 0.34;
    fan.add(poleLow);

    const poleHigh = makeMesh(new THREE.CylinderGeometry(0.013, 0.013, 0.38, 14), mat.chrome, 'Fan_PoleUpper');
    poleHigh.position.y = 0.78;
    fan.add(poleHigh);

    // Motor housing + tilt neck
    const motor = makeMesh(new THREE.CylinderGeometry(0.055, 0.062, 0.14, 16), mat.whitePlastic, 'Fan_Motor');
    motor.rotation.x = Math.PI / 2;
    motor.position.set(0, 1.00, -0.06);
    fan.add(motor);

    // Fan Head Assembly (ring rim, radial wire cage spokes, 3 curved blades, center cap)
    const head = new THREE.Group();
    head.name = 'Fan_Head';
    head.position.set(0, 1.01, 0.045);
    head.rotation.x = -0.10; // slight upward tilt

    const outerRim = makeMesh(new THREE.TorusGeometry(0.21, 0.008, 10, 32), mat.whitePlastic, 'Fan_Rim');
    head.add(outerRim);

    const midRingF = makeMesh(new THREE.TorusGeometry(0.14, 0.003, 8, 28), mat.whitePlastic, 'Fan_RingF1');
    midRingF.position.z = 0.036;
    head.add(midRingF);

    const innerRingF = makeMesh(new THREE.TorusGeometry(0.08, 0.003, 8, 24), mat.whitePlastic, 'Fan_RingF2');
    innerRingF.position.z = 0.046;
    head.add(innerRingF);

    // Radial grille wires front & back
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const spokeF = makeMesh(new THREE.CylinderGeometry(0.002, 0.002, 0.21, 6), mat.whitePlastic, `GrilleF_${i}`);
      spokeF.position.set(Math.cos(a) * 0.105, Math.sin(a) * 0.105, 0.032);
      spokeF.rotation.z = a + Math.PI / 2;
      head.add(spokeF);

      const spokeB = makeMesh(new THREE.CylinderGeometry(0.002, 0.002, 0.21, 6), mat.whitePlastic, `GrilleB_${i}`);
      spokeB.position.set(Math.cos(a) * 0.105, Math.sin(a) * 0.105, -0.025);
      spokeB.rotation.z = a + Math.PI / 2;
      head.add(spokeB);
    }

    // Center white cap on front grille
    const frontCap = makeMesh(new THREE.CylinderGeometry(0.048, 0.048, 0.012, 20), mat.whitePlastic, 'Fan_FrontCap');
    frontCap.rotation.x = Math.PI / 2;
    frontCap.position.z = 0.048;
    head.add(frontCap);

    // 3 fan blades (animated optionally in viewer!)
    const bladeHub = new THREE.Group();
    bladeHub.name = 'Fan_Blades';
    for (let b = 0; b < 3; b++) {
      const a = (b / 3) * Math.PI * 2;
      const blade = makeMesh(new THREE.BoxGeometry(0.15, 0.088, 0.006), mat.whiteMelamine, `Fan_Blade_${b}`);
      blade.position.set(Math.cos(a) * 0.095, Math.sin(a) * 0.095, 0.004);
      blade.rotation.z = a;
      blade.rotation.x = 0.28;
      bladeHub.add(blade);
    }
    refs.fanBlades = bladeHub;
    head.add(bladeHub);
    fan.add(head);

    // White power cord snaking across oak floor from fan toward radiator/desk (00:00.0)
    const cordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.76, 0.008, 2.68),
      new THREE.Vector3(-0.84, 0.006, 2.30),
      new THREE.Vector3(-0.96, 0.006, 1.92),
      new THREE.Vector3(-1.12, 0.006, 1.65),
      new THREE.Vector3(-1.26, 0.006, 1.38),
    ]);
    const fanCord = makeMesh(new THREE.TubeGeometry(cordCurve, 24, 0.0045, 6, false), mat.cordWhite, 'Fan_PowerCord');
    fanCord.castShadow = false;
    tagClutter(fanCord);
    furnGroup.add(fanCord);

    furnGroup.add(fan);
  }

  // 4.8 IKEA MALM 6-Drawer Wide White Dresser (South-West wall, 160x48x78 cm! 00:00, 00:02)
  {
    const malm = new THREE.Group();
    malm.name = 'Dresser_MALM_6Drawer';
    // Spans X: -1.39 .. -0.91 (depth 0.48m), Z: 3.03 .. 4.63 (width 1.60m), H: 0.78m
    const mx = -1.15;
    const mz = 3.83;

    // Main carcass
    const body = makeMesh(new THREE.BoxGeometry(0.46, 0.77, 1.60), mat.whiteMelamine, 'MALM_Carcass');
    body.position.set(mx - 0.01, 0.385, mz);
    malm.add(body);

    // Flush continuous top plank (00:02.0)
    const topPlank = makeMesh(new THREE.BoxGeometry(0.48, 0.022, 1.60), mat.whiteMelamine, 'MALM_Top');
    topPlank.position.set(mx, 0.77, mz);
    malm.add(topPlank);

    // 2 columns × 3 drawers facing East (+X) with crisp shadow gaps & recessed finger pulls!
    const colOffsets = [-0.398, +0.398];
    const rowY = [0.15, 0.39, 0.63];
    colOffsets.forEach((dz, ci) => {
      rowY.forEach((dy, ri) => {
        const drawer = makeMesh(
          new THREE.BoxGeometry(0.022, 0.205, 0.782),
          mat.whiteMelamine,
          `MALM_Drawer_${ci}_${ri}`
        );
        drawer.position.set(mx + 0.228, dy, mz + dz);
        malm.add(drawer);

        // Dark shadow recess groove above each drawer front (iconic MALM handleless look!)
        const groove = makeMesh(
          new THREE.BoxGeometry(0.012, 0.02, 0.78),
          mat.darkMetal,
          `MALM_Groove_${ci}_${ri}`
        );
        groove.position.set(mx + 0.22, dy + 0.114, mz + dz);
        malm.add(groove);
      });
    });

    // Items on top of MALM dresser (00:01.6, 00:02.3, 00:02.6)
    const dresserItems = new THREE.Group();
    dresserItems.name = 'MALM_Top_Items';
    const topY = 0.781;

    // Black flashlight near North edge
    const flash = makeMesh(new THREE.CylinderGeometry(0.024, 0.018, 0.22, 12), mat.darkMetal, 'Flashlight');
    flash.rotation.z = Math.PI / 2;
    flash.rotation.y = 0.35;
    flash.position.set(-1.12, topY + 0.02, 3.22);
    dresserItems.add(flash);

    // Small silver metallic objects / candleholders
    [[3.38, -1.16], [3.50, -1.20], [3.62, -1.14]].forEach(([iz, ix], idx) => {
      const candle = makeMesh(new THREE.CylinderGeometry(0.026, 0.032, 0.055 + idx * 0.015, 14), mat.chrome, `SilverDecor_${idx}`);
      candle.position.set(ix, topY + 0.03, iz);
      dresserItems.add(candle);
    });

    // Crumpled pale cyan/turquoise cloth in center (prominent in 00:00, 00:02.3!)
    const cyanCloth = makeMesh(new THREE.DodecahedronGeometry(0.11, 2), mat.cyanCloth, 'Cyan_Cloth');
    cyanCloth.scale.set(1.2, 0.36, 1.5);
    cyanCloth.position.set(-1.10, topY + 0.032, 3.92);
    dresserItems.add(cyanCloth);

    // Angled white-framed picture frame (00:02.3)
    const frame = makeMesh(new THREE.BoxGeometry(0.02, 0.22, 0.17), mat.whitePlastic, 'Photo_Frame');
    frame.position.set(-1.19, topY + 0.105, 4.12);
    frame.rotation.set(0, 0.45, -0.18);
    dresserItems.add(frame);

    // Black baseball cap (00:02.6)
    const capDome = makeMesh(
      new THREE.SphereGeometry(0.09, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      mat.darkMetal,
      'Cap_Dome'
    );
    capDome.position.set(-1.12, topY + 0.005, 4.35);
    dresserItems.add(capDome);

    const capBrim = makeMesh(new THREE.CylinderGeometry(0.088, 0.088, 0.008, 16, 1, false, 0, Math.PI), mat.darkMetal, 'Cap_Brim');
    capBrim.position.set(-1.05, topY + 0.01, 4.35);
    capBrim.rotation.y = -Math.PI / 2;
    dresserItems.add(capBrim);

    // Small beige plush/box at far South corner (00:02.6)
    const cornerBox = makeMesh(new THREE.BoxGeometry(0.15, 0.11, 0.16), mat.teddyBeige, 'Corner_Keepsake');
    cornerBox.position.set(-1.26, topY + 0.055, 4.52);
    dresserItems.add(cornerBox);

    tagClutter(dresserItems);
    malm.add(dresserItems);

    furnGroup.add(malm);
  }

  // 4.9 Single Bed + Slate Bedspread + Lime Mat + Floral Blanket + Sage Backpack (NE corner, 00:14, 00:22)
  {
    const bed = new THREE.Group();
    bed.name = 'Single_Bed';
    // Spans X: +0.46 .. +1.38 (width 0.92m), Z: 0.02 .. 2.02 (length 2.00m), mattress top ~0.48m
    const bx = 0.92;
    const bz = 1.02;

    // 4 short wooden/dark legs
    [
      [0.54, 0.10], [1.30, 0.10],
      [0.54, 1.94], [1.30, 1.94],
    ].forEach(([lx, lz], i) => {
      const leg = makeMesh(new THREE.CylinderGeometry(0.028, 0.022, 0.14, 10), mat.darkMetal, `Bed_Leg_${i}`);
      leg.position.set(lx, 0.07, lz);
      bed.add(leg);
    });

    // Lower upholstered box-spring base
    const boxSpring = makeMesh(new THREE.BoxGeometry(0.92, 0.21, 2.00), mat.pillowWhite, 'Bed_BoxSpring');
    boxSpring.position.set(bx, 0.245, bz);
    bed.add(boxSpring);

    // Top mattress draped in slate blue-grey bedspread overhanging sides slightly
    const mattress = makeMesh(new THREE.BoxGeometry(0.94, 0.17, 2.02), mat.bedspread, 'Bed_Mattress');
    mattress.position.set(bx, 0.415, bz);
    bed.add(mattress);

    // Draped bedspread skirt on West & South visible edges
    const skirtW = makeMesh(new THREE.BoxGeometry(0.022, 0.28, 2.01), mat.bedspread, 'Bedspread_SkirtW');
    skirtW.position.set(0.455, 0.34, bz);
    bed.add(skirtW);

    const skirtS = makeMesh(new THREE.BoxGeometry(0.93, 0.26, 0.022), mat.bedspread, 'Bedspread_SkirtS');
    skirtS.position.set(bx, 0.35, 2.025);
    bed.add(skirtS);

    // White pillow tucked at North head end (00:16.3, 00:22.6)
    const pillow = makeMesh(new THREE.SphereGeometry(0.28, 18, 12), mat.pillowWhite, 'Bed_Pillow');
    pillow.scale.set(1.35, 0.32, 0.72);
    pillow.position.set(bx, 0.525, 0.22);
    bed.add(pillow);

    // Bed Clutter Details (exact items seen in 00:14, 00:22!)
    const bedClutter = new THREE.Group();
    bedClutter.name = 'Bed_Items';

    // Bright lime-green folded mat/cloth near head end (00:16.3, 00:22.6)
    const limeMat = makeMesh(new THREE.BoxGeometry(0.34, 0.028, 0.32), mat.limeFabric, 'Lime_Green_Cloth');
    limeMat.position.set(0.84, 0.515, 0.55);
    limeMat.rotation.y = 0.58;
    bedClutter.add(limeMat);

    // Grey-with-pink-roses floral blanket softly folded & draped across middle/West edge (00:14.0, 00:22.6)
    const floralBase = makeMesh(new THREE.BoxGeometry(0.42, 0.055, 0.46), mat.floralBlanket, 'Floral_Blanket_Fold1');
    floralBase.position.set(0.67, 0.525, 1.12);
    floralBase.rotation.set(0.04, -0.26, -0.05);
    bedClutter.add(floralBase);

    const floralFold2 = makeMesh(new THREE.BoxGeometry(0.32, 0.045, 0.36), mat.floralBlanket, 'Floral_Blanket_Fold2');
    floralFold2.position.set(0.62, 0.555, 1.06);
    floralFold2.rotation.set(-0.06, 0.18, 0.04);
    bedClutter.add(floralFold2);

    const floralDrape = makeMesh(new THREE.BoxGeometry(0.048, 0.24, 0.34), mat.floralBlanket, 'Floral_DrapeSide');
    floralDrape.position.set(0.445, 0.39, 1.15);
    floralDrape.rotation.z = 0.08;
    bedClutter.add(floralDrape);

    // Sage-grey backpack/case resting near foot-East half (00:13.6, 00:24.0)
    const backpack = makeMesh(new THREE.BoxGeometry(0.30, 0.12, 0.36), mat.sageBag, 'Sage_Backpack');
    backpack.position.set(1.08, 0.55, 1.48);
    backpack.rotation.y = 0.18;
    bedClutter.add(backpack);

    // Small dark cloth/headphones near foot corner (00:13.6)
    const darkFold = makeMesh(new THREE.SphereGeometry(0.11, 14, 10), mat.darkMetal, 'Bed_DarkItem');
    darkFold.scale.set(1.2, 0.32, 1.0);
    darkFold.position.set(1.12, 0.515, 1.84);
    bedClutter.add(darkFold);

    tagClutter(bedClutter);
    bed.add(bedClutter);

    furnGroup.add(bed);
  }

  // 4.10 Black Leather Swivel Recliner + Matching Ottoman (SE corner, 00:06, 00:11, 00:13, 00:25)
  {
    const lounge = new THREE.Group();
    lounge.name = 'Recliner_And_Ottoman';

    // --- Recliner Chair ---
    const rec = new THREE.Group();
    rec.name = 'Black_Leather_Recliner';
    rec.position.set(0.95, 0, 3.06);
    rec.rotation.y = Math.PI + 0.24; // Facing NNW toward middle of room!

    // Swivel base ring + cross legs
    const ringBase = makeMesh(new THREE.TorusGeometry(0.27, 0.022, 10, 28), mat.darkMetal, 'Recliner_BaseRing');
    ringBase.rotation.x = Math.PI / 2;
    ringBase.position.y = 0.025;
    rec.add(ringBase);

    const recStem = makeMesh(new THREE.CylinderGeometry(0.036, 0.045, 0.28, 14), mat.darkMetal, 'Recliner_Stem');
    recStem.position.y = 0.16;
    rec.add(recStem);

    // Thick leather seat cushion
    const recSeat = makeMesh(new THREE.BoxGeometry(0.56, 0.15, 0.54), mat.blackLeather, 'Recliner_Seat');
    recSeat.position.set(0, 0.38, 0.04);
    recSeat.rotation.x = -0.07;
    rec.add(recSeat);

    // Plush tufted reclining backrest (reaches ~1.03m height, tucked right beneath East slope!)
    const recBackLower = makeMesh(new THREE.BoxGeometry(0.54, 0.36, 0.17), mat.blackLeather, 'Recliner_BackLower');
    recBackLower.position.set(0, 0.62, -0.22);
    recBackLower.rotation.x = -0.22;
    rec.add(recBackLower);

    const recBackUpper = makeMesh(new THREE.BoxGeometry(0.50, 0.32, 0.18), mat.blackLeather, 'Recliner_Headrest');
    recBackUpper.position.set(0, 0.90, -0.29);
    recBackUpper.rotation.x = -0.15;
    rec.add(recBackUpper);

    // Padded rounded armrests
    [-0.32, 0.32].forEach((ax, idx) => {
      const armSide = makeMesh(new THREE.BoxGeometry(0.14, 0.24, 0.58), mat.blackLeather, `Recliner_ArmSide_${idx}`);
      armSide.position.set(ax, 0.44, -0.01);
      rec.add(armSide);

      const armTop = makeMesh(new THREE.CylinderGeometry(0.075, 0.075, 0.58, 14), mat.blackLeather, `Recliner_ArmPad_${idx}`);
      armTop.rotation.x = Math.PI / 2;
      armTop.position.set(ax, 0.56, -0.01);
      rec.add(armTop);
    });

    // Plushies & folded hoodie sitting in the recliner (00:11.0!)
    const recClutter = new THREE.Group();
    recClutter.name = 'Recliner_Plushies_And_Hoodie';

    // Beige/pink teddy bear
    const teddyBody = makeMesh(new THREE.SphereGeometry(0.095, 14, 12), mat.teddyBeige, 'Teddy_Body');
    teddyBody.scale.set(0.95, 1.15, 0.85);
    teddyBody.position.set(0.14, 0.56, 0.05);
    recClutter.add(teddyBody);
    const teddyHead = makeMesh(new THREE.SphereGeometry(0.078, 14, 12), mat.teddyBeige, 'Teddy_Head');
    teddyHead.position.set(0.17, 0.69, 0.04);
    recClutter.add(teddyHead);

    // Olive-green plush crocodile leaning against backrest (00:11.0)
    const croc = makeMesh(new THREE.CylinderGeometry(0.055, 0.08, 0.42, 12), mat.crocOlive, 'Plush_Crocodile');
    croc.position.set(0.02, 0.68, -0.06);
    croc.rotation.set(0.32, 0.1, -0.18);
    recClutter.add(croc);

    // Folded navy & grey hoodie in seat
    const hoodie = makeMesh(new THREE.SphereGeometry(0.17, 14, 12), mat.hoodieNavy, 'Hoodie_Base');
    hoodie.scale.set(1.25, 0.46, 1.05);
    hoodie.position.set(-0.04, 0.51, 0.12);
    recClutter.add(hoodie);

    const hoodieTop = makeMesh(new THREE.SphereGeometry(0.11, 14, 10), mat.hoodieGrey, 'Hoodie_Print');
    hoodieTop.scale.set(1.2, 0.35, 1.0);
    hoodieTop.position.set(-0.08, 0.56, 0.15);
    recClutter.add(hoodieTop);

    tagClutter(recClutter);
    rec.add(recClutter);
    lounge.add(rec);

    // --- Matching Black Leather Ottoman (00:13.3, 00:24.6) ---
    const otto = new THREE.Group();
    otto.name = 'Black_Leather_Ottoman';
    otto.position.set(0.98, 0, 2.38);
    otto.rotation.y = 0.06;

    // Angled X-star legs
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const oLeg = makeMesh(new THREE.BoxGeometry(0.30, 0.035, 0.042), mat.darkMetal, `Otto_Leg_${i}`);
      oLeg.position.set(Math.cos(a) * 0.12, 0.045, Math.sin(a) * 0.12);
      oLeg.rotation.y = -a;
      otto.add(oLeg);
    }
    const oStem = makeMesh(new THREE.CylinderGeometry(0.032, 0.038, 0.25, 12), mat.darkMetal, 'Otto_Stem');
    oStem.position.y = 0.17;
    otto.add(oStem);

    const oCushion = makeMesh(new THREE.BoxGeometry(0.46, 0.125, 0.40), mat.blackLeather, 'Otto_Cushion');
    oCushion.position.y = 0.345;
    oCushion.rotation.x = 0.06; // subtle ergonomic tilt toward recliner
    otto.add(oCushion);

    lounge.add(otto);
    furnGroup.add(lounge);
  }

  // 4.11 Black Arched Floor Lamp with Cone Shade (00:06.3, 00:09.6, 00:12.0, 00:25.6)
  {
    const lamp = new THREE.Group();
    lamp.name = 'Arched_Floor_Lamp';
    const lx = 0.42;
    const lz = 3.30;

    // Heavy black disc base
    const base = makeMesh(new THREE.CylinderGeometry(0.145, 0.15, 0.032, 24), mat.darkMetal, 'Lamp_Base');
    base.position.set(lx, 0.016, lz);
    lamp.add(base);

    // Lower black stem (Y: 0.03 .. 1.15)
    const stemLow = makeMesh(new THREE.CylinderGeometry(0.012, 0.014, 1.14, 14), mat.darkMetal, 'Lamp_StemLow');
    stemLow.position.set(lx, 0.59, lz);
    lamp.add(stemLow);

    // Upper chrome arched neck curving from (0.42, 1.15, 3.30) up to Y=1.84 and over toward recliner (0.61, 1.66, 3.12)
    const archCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(lx, 1.15, lz),
      new THREE.Vector3(lx, 1.62, lz),
      new THREE.Vector3(lx + 0.03, 1.81, lz - 0.03),
      new THREE.Vector3(lx + 0.12, 1.84, lz - 0.10),
      new THREE.Vector3(lx + 0.19, 1.72, lz - 0.16),
    ]);
    const archTube = makeMesh(new THREE.TubeGeometry(archCurve, 28, 0.009, 10, false), mat.chrome, 'Lamp_ChromeArch');
    lamp.add(archTube);

    // Conical black shade with bright white interior + bulb tilted down toward recliner
    const shadeGroup = new THREE.Group();
    shadeGroup.position.set(lx + 0.21, 1.64, lz - 0.18);
    shadeGroup.rotation.set(0.32, 0, 0.42);

    const shadeOuter = makeMesh(
      new THREE.ConeGeometry(0.175, 0.26, 28, 1, true),
      mat.lampShadeBlack,
      'Lamp_ShadeOuter'
    );
    shadeGroup.add(shadeOuter);

    const shadeInner = makeMesh(
      new THREE.ConeGeometry(0.172, 0.258, 28, 1, true),
      mat.lampShadeInner,
      'Lamp_ShadeInner'
    );
    shadeInner.castShadow = false;
    shadeGroup.add(shadeInner);

    const socket = makeMesh(new THREE.CylinderGeometry(0.025, 0.032, 0.055, 14), mat.chrome, 'Lamp_Socket');
    socket.position.y = 0.135;
    shadeGroup.add(socket);

    const bulb = makeMesh(new THREE.SphereGeometry(0.032, 14, 12), mat.lampBulb, 'Lamp_Bulb');
    bulb.position.y = 0.035;
    bulb.castShadow = false;
    shadeGroup.add(bulb);

    lamp.add(shadeGroup);
    furnGroup.add(lamp);
  }

  // ==================== 5. OPTIONAL SCENE LIGHTING ====================
  const lights = {};
  if (includeLights) {
    const lightGroup = new THREE.Group();
    lightGroup.name = 'Scene_Lights';

    // Hemisphere sky/floor bounce
    const hemi = new THREE.HemisphereLight(0xdce8f8, 0x7c6244, 0.72);
    hemi.position.set(0, 2.3, 2.3);
    lightGroup.add(hemi);
    lights.hemi = hemi;

    // Main directional overcast daylight pouring through the West VELUX skylight!
    const skyDir = new THREE.DirectionalLight(0xeef5ff, 1.85);
    skyDir.position.set(-2.4, 3.2, 1.35);
    skyDir.target.position.set(0.5, 0.3, 1.5);
    skyDir.castShadow = true;
    skyDir.shadow.mapSize.set(1024, 1024);
    skyDir.shadow.camera.near = 0.5;
    skyDir.shadow.camera.far = 9.0;
    skyDir.shadow.camera.left = -3.2;
    skyDir.shadow.camera.right = 3.2;
    skyDir.shadow.camera.top = 3.2;
    skyDir.shadow.camera.bottom = -3.2;
    skyDir.shadow.bias = -0.0008;
    lightGroup.add(skyDir);
    lightGroup.add(skyDir.target);
    lights.skyDir = skyDir;

    // Soft interior skylight window fill (PointLight just inside skylight opening)
    const skyFill = new THREE.PointLight(0xddeaff, 2.6, 6.8, 1.5);
    skyFill.position.set(-0.72, 1.65, 1.35);
    lightGroup.add(skyFill);
    lights.skyFill = skyFill;

    // Soft ambient fill in South entry alcove so dark charcoal wall & MALM details remain readable
    const southFill = new THREE.PointLight(0xedf0f6, 1.25, 5.5, 1.6);
    southFill.position.set(-0.25, 1.85, 3.65);
    lightGroup.add(southFill);
    lights.southFill = southFill;

    // Warm Arched Floor Lamp light (toggled brighter in Evening mode!)
    const floorLampLight = new THREE.PointLight(0xffcb82, 0.55, 4.2, 1.7);
    floorLampLight.position.set(0.65, 1.52, 3.05);
    floorLampLight.castShadow = false;
    lightGroup.add(floorLampLight);
    lights.floorLamp = floorLampLight;
    refs.lamps.floorLampLight = floorLampLight;

    // Warm Bedside Reading Lamp light (toggled brighter in Evening mode!)
    const bedsideLight = new THREE.PointLight(0xffcf88, 0.25, 3.0, 1.8);
    bedsideLight.position.set(0.45, 1.38, 0.24);
    lightGroup.add(bedsideLight);
    lights.bedsideLamp = bedsideLight;
    refs.lamps.bedsideLampLight = bedsideLight;

    root.add(lightGroup);
  }

  return {
    root,
    archGroup,
    furnGroup,
    refs,
    lights,
    metadata: {
      dimensionsMeters: {
        width: ROOM.width,
        length: ROOM.length,
        kneeWallHeight: ROOM.kneeH,
        ridgeHeight: ROOM.ridgeH,
        roofPitchDegrees: +(ROOF_ANGLE * 180 / Math.PI).toFixed(1),
        entryAlcoveCutout: { width: +(ROOM.halfW - ROOM.notchX).toFixed(2), depth: +(ROOM.length - ROOM.notchZ).toFixed(2) },
        floorAreaSqM: +(ROOM.width * ROOM.length - (ROOM.halfW - ROOM.notchX) * (ROOM.length - ROOM.notchZ)).toFixed(2),
      },
    },
  };
}
