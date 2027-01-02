import * as THREE from 'three';

/**
 * Architectural Blueprint Mode (Orthographic 2D Floorplan) & Interactive Point-to-Point Measure Tool
 * for Villa #45 — driven 100% by live calibrated HOUSE / NORTH / EXTERIOR / ROOM / GARDEN constants.
 *
 * Features:
 *  - Orthographic 2D Architectural Blueprint view with 3 tabs: Main Floor, Attic Loft, and Full Lot.
 *  - Crisp 25 cm exterior vs 12 cm interior wall poche, door swing arcs, window glazing ticks,
 *    stair treads, Sunroom 30 cm diagonal tile grid, room names + W x L + m2 areas, and outer
 *    dimension chains.
 *  - Wall-to-Wall & Window/Door Opening Dimensions toggle (shows exact wall segments, window/door
 *    widths, 111 cm / 120.5 cm hallways, 118 cm WC, 126 cm living opening, 72.5 cm attic door,
 *    25 cm outer walls, and 49 / 39 / 38 cm roof overhangs).
 *  - Blueprint Dark & CAD Paper themes, cursor-centered wheel zoom, drag pan, double-click room jump.
 *  - Interactive Point-to-Point Measure Tool (M) working in BOTH Blueprint Mode (with corner/jamb/wall
 *    magnetic snapping & Shift ortho-lock) AND 3D Views (raycast + architectural corner snap + 3D
 *    dimension lines & floating distance badges with dist, dX, dZ, dY readouts).
 */

function fmtMeters(m) {
  if (Math.abs(m) < 0.0005) return '0.00 m';
  if (Math.abs(m) < 1.0) return `${(m * 100).toFixed(1)} cm`;
  return `${m.toFixed(2)} m`;
}

function fmtDimShort(m) {
  if (Math.abs(m) < 1.0) return `${Math.round(m * 1000) / 10} cm`;
  // Show 3 decimals if millimeter-significant (e.g. 1.205 m)
  const mm = Math.round(m * 1000);
  if (mm % 10 !== 0) return `${(mm / 1000).toFixed(3)} m`;
  return `${(mm / 1000).toFixed(2)} m`;
}

// ==================== 1. SINGLE-SOURCE-OF-TRUTH BLUEPRINT GEOMETRY GENERATOR ====================
export function buildBlueprintPlans({ HOUSE, NORTH, EXTERIOR, ROOM, GARDEN }) {
  const extT = HOUSE.extT;   // 0.25
  const wT = HOUSE.wallT;    // 0.12
  const hw = wT / 2;         // 0.06

  const xOutW = EXTERIOR.xHouseW; // -4.83
  const xOutE = EXTERIOR.xHouseE; // +4.53
  const zOutN = EXTERIOR.zHouseN; // -8.06
  const zOutS = EXTERIOR.zHouseS; // +7.56
  const xGarW = EXTERIOR.xGarW;   // -6.50
  const xGarE = EXTERIOR.xGarE;   // +0.80
  const zGarN = EXTERIOR.zGarN;   // -13.70
  const zGarS = EXTERIOR.zGarS;   // -9.86
  const xGarInW = xGarW + extT;   // -6.25
  const xGarInE = xGarE - extT;   // +0.55
  const zGarInN = zGarN + extT;   // -13.45
  const zGarInS = zGarS - wT;     // -9.98

  const atticOffX = EXTERIOR.ridgeX;            // -0.15
  const atticOffZ = HOUSE.stairZ1 - ROOM.length; // -0.51

  // Helper to split a wall span around openings [{ s0, s1 }]
  function splitWall(axis, fixedCenter, thick, start, end, openings = [], kind = 'ext') {
    const segs = [];
    const ops = [...openings].sort((a, b) => a.s0 - b.s0);
    let cur = start;
    for (const op of ops) {
      if (op.s0 > cur + 0.005) {
        segs.push(
          axis === 'x'
            ? { x0: cur, x1: op.s0, z0: fixedCenter - thick / 2, z1: fixedCenter + thick / 2, kind }
            : { x0: fixedCenter - thick / 2, x1: fixedCenter + thick / 2, z0: cur, z1: op.s0, kind }
        );
      }
      cur = Math.max(cur, op.s1);
    }
    if (cur < end - 0.005) {
      segs.push(
        axis === 'x'
          ? { x0: cur, x1: end, z0: fixedCenter - thick / 2, z1: fixedCenter + thick / 2, kind }
          : { x0: fixedCenter - thick / 2, x1: fixedCenter + thick / 2, z0: cur, z1: end, kind }
      );
    }
    return segs;
  }

  // ---------- TAB 1: MAIN FLOOR ARCHITECTURAL PLAN (ENTRÉPLAN) ----------
  const mainRooms = [
    { id: 'master',  name: 'Stora sovrummet', preset: 'master_bed',    x0: HOUSE.xMin, x1: HOUSE.spineX - hw, z0: HOUSE.divZ + hw, z1: HOUSE.zMax, fill: 'rgba(139, 92, 246, 0.10)', paperFill: '#f3effa' },
    { id: 'teen',    name: 'Sovrum 2',        preset: 'teen_bed',      x0: HOUSE.xMin, x1: HOUSE.spineX - hw, z0: HOUSE.zMin, z1: HOUSE.divZ - hw, fill: 'rgba(59, 130, 246, 0.10)', paperFill: '#eef4fb' },
    { id: 'living',  name: 'Vardagsrum',      preset: 'living_tree',   x0: HOUSE.xMin, x1: HOUSE.spineX - hw, z0: NORTH.zLivingN + hw, z1: NORTH.zSeam, fill: 'rgba(245, 158, 11, 0.10)', paperFill: '#fbf5e8' },
    { id: 'laundry', name: 'Tvättstuga',      preset: 'blue_laundry',  x0: HOUSE.xMin, x1: HOUSE.spineX - hw, z0: NORTH.zKitN, z1: NORTH.zLivingN - hw, fill: 'rgba(56, 189, 248, 0.12)', paperFill: '#eaf4fa' },
    { id: 'kitchen', name: 'Kök',             preset: 'kitchen',       x0: HOUSE.spineX + hw, x1: HOUSE.xMax, z0: NORTH.zKitN, z1: NORTH.zFoyerN - hw, fill: 'rgba(251, 191, 36, 0.11)', paperFill: '#fcf8eb' },
    { id: 'foyer',   name: 'Hall',            preset: 'entry_foyer',   x0: HOUSE.spineX + hw, x1: HOUSE.xMax, z0: NORTH.zFoyerN + hw, z1: NORTH.zBathN - hw, fill: 'rgba(16, 185, 129, 0.10)', paperFill: '#edf7f2' },
    { id: 'mbath',   name: 'Badrum',          preset: 'main_bath',     x0: NORTH.xCorridorE + hw, x1: HOUSE.xMax, z0: NORTH.zBathN + hw, z1: NORTH.zSeam, fill: 'rgba(6, 182, 212, 0.12)', paperFill: '#e8f7fa' },
    { id: 'nhall',   name: 'Hall N',          preset: 'entry_foyer',   x0: HOUSE.spineX + hw, x1: NORTH.xCorridorE - hw, z0: NORTH.zBathN - hw, z1: NORTH.zSeam, fill: 'rgba(148, 163, 184, 0.10)', paperFill: '#f1f3f5', compact: true },
    { id: 'dining',  name: 'Allrum',          preset: 'dining_hall',   x0: HOUSE.spineX + hw, x1: HOUSE.xMax, z0: HOUSE.zMin, z1: HOUSE.stairZ1, fill: 'rgba(249, 115, 22, 0.09)', paperFill: '#faf2ea' },
    { id: 'bed1',    name: 'Sovrum 1',        preset: 'bedroom1_tv',   x0: HOUSE.b1WestX + hw, x1: HOUSE.xMax, z0: HOUSE.stairZ1 + hw, z1: HOUSE.zMax, fill: 'rgba(99, 102, 241, 0.10)', paperFill: '#eff0fb' },
    { id: 'shall',   name: 'Hall S',          preset: 'stairs_up',     x0: HOUSE.spineX + hw, x1: HOUSE.b1WestX - hw, z0: HOUSE.stairZ1 + hw, z1: HOUSE.bathZ0 - hw, fill: 'rgba(148, 163, 184, 0.10)', paperFill: '#f1f3f5', compact: true },
    { id: 'wc',      name: 'Lilla WC',        preset: 'bedroom1_tv',   x0: HOUSE.spineX + hw, x1: HOUSE.b1WestX - hw, z0: HOUSE.bathZ0 + hw, z1: HOUSE.zMax, fill: 'rgba(6, 182, 212, 0.12)', paperFill: '#e8f7fa', compact: true, overrideW: 1.18 },
    // Attached unheated / semi-heated spaces
    { id: 'sunroom', name: 'Uterum',          preset: 'brick_sunroom', x0: NORTH.xSunW, x1: xOutW, z0: NORTH.zKitN, z1: NORTH.zSunS, fill: 'rgba(234, 88, 12, 0.10)', paperFill: '#f9efe9', hatch: 'tile30' },
    { id: 'utility', name: 'Groventré',       preset: 'yellow_util',   x0: NORTH.xUtilW, x1: NORTH.xUtilE, z0: NORTH.zUtilN, z1: zOutN, fill: 'rgba(234, 179, 8, 0.12)', paperFill: '#faf6e3' },
    { id: 'garage',  name: 'Garage',          preset: 'garage_in',     x0: xGarInW, x1: xGarInE, z0: zGarInN, z1: zGarInS, fill: 'rgba(100, 116, 139, 0.14)', paperFill: '#eceef1' },
    { id: 'carport', name: 'Vedskjul',        preset: 'garage_cars',   x0: EXTERIOR.xCarportW, x1: xGarW, z0: EXTERIOR.zCarportN, z1: zOutN, fill: 'rgba(148, 163, 184, 0.06)', paperFill: '#f4f4f0', dashed: true },
    { id: 'deck',    name: 'Altan',           preset: 'west_garden',   x0: NORTH.xSunW, x1: xOutW, z0: NORTH.zSunS, z1: NORTH.zDeckS, fill: 'rgba(180, 126, 72, 0.12)', paperFill: '#f5efe6', hatch: 'deck', dashed: true },
    { id: 'porch',   name: 'Farstukvist',     preset: 'porch_45',      x0: xOutE, x1: EXTERIOR.porchX1, z0: EXTERIOR.porchZ0, z1: EXTERIOR.porchZ1, fill: 'rgba(180, 126, 72, 0.13)', paperFill: '#f5efe6', compact: true },
  ];

  // Exterior & Interior Walls (exact calibrated thicknesses & openings!)
  const eastExtOps = [
    { s0: -6.71, s1: -5.31, type: 'win', label: '1.40 m' },
    { s0: -3.44, s1: -2.44, type: 'door', label: '1.00 m' },
    { s0: -0.58, s1: 0.26,  type: 'win', label: '0.84 m' },
    { s0: 1.82,  s1: 3.06,  type: 'win', label: '1.24 m' },
    { s0: 4.82,  s1: 5.92,  type: 'win', label: '1.10 m' },
  ];
  const westExtOps = [
    { s0: -7.11, s1: -6.16, type: 'win', label: '0.95 m' },
    { s0: -3.82, s1: -2.97, type: 'door', label: '0.85 m' },
    { s0: -2.90, s1: -0.54, type: 'win', label: '2.36 m' },
    { s0: 1.52,  s1: 2.87,  type: 'win', label: '1.35 m' },
    { s0: 4.78,  s1: 6.13,  type: 'win', label: '1.35 m' },
  ];
  const garNorthOps = [
    { s0: -4.75, s1: -3.95, type: 'win', label: '0.80 m' },
    { s0: -2.45, s1: -1.65, type: 'win', label: '0.80 m' },
  ];
  const garEastOps = [{ s0: -12.60, s1: -10.10, type: 'overhead', label: '2.50 m' }];
  const utilEastOps = [{ s0: -9.60, s1: -8.76, type: 'door', label: '0.84 m' }];
  const utilNorthOps = [{ s0: -1.27, s1: -0.43, type: 'door', label: '0.84 m' }];
  const northKitLaunOps = [
    { s0: -6.24, s1: -5.44, type: 'door', label: '0.80 m' }, // Sunroom 6-pane brick door
    { s0: -3.72, s1: -2.86, type: 'door', label: '0.86 m' }, // Laundry -> Utility door
  ];

  const mainWalls = [
    // Main House Outer 25 cm Walls
    ...splitWall('z', HOUSE.xMax + extT / 2, extT, zOutN, zOutS, eastExtOps, 'ext'),
    ...splitWall('z', HOUSE.xMin - extT / 2, extT, zOutN, zOutS, westExtOps, 'ext'),
    ...splitWall('x', HOUSE.zMax + extT / 2, extT, xOutW, xOutE, [], 'ext'),
    ...splitWall('x', NORTH.zKitN - extT / 2, extT, NORTH.xSunW, xOutE, northKitLaunOps, 'ext'),
    // Utility & Garage 25 cm Outer Walls
    ...splitWall('z', xGarE - extT / 2, extT, zGarN, zGarS, garEastOps, 'ext'),
    ...splitWall('z', NORTH.xUtilE + extT / 2, extT, zGarS, NORTH.zKitN, utilEastOps, 'ext'),
    ...splitWall('x', zGarN + extT / 2, extT, xGarW, xGarE, garNorthOps, 'ext'),
    ...splitWall('z', xGarW + extT / 2, extT, zGarN, zOutN, [], 'ext'),
    // Shared Garage/Utility 12 cm Partition
    ...splitWall('x', zGarS - hw, wT, xGarInW, xGarInE, utilNorthOps, 'int'),
    // Central N-S Spine Wall (12 cm) — open in Dining Hall Z=0.67..4.14, Foyer->Living 1.26 m opening (-3.57..-2.31), Kitchen->Laundry door (-6.92..-6.06), Master/Teen/S.Hall doors!
    ...splitWall('z', HOUSE.spineX, wT, NORTH.zKitN, NORTH.zSeam, [
      { s0: -6.92, s1: -6.06 }, // Kitchen -> Laundry door (0.86 m)
      { s0: -3.57, s1: -2.31 }, // Foyer -> Living opening (EXACT 1.26 m!)
    ], 'int'),
    ...splitWall('z', HOUSE.spineX, wT, HOUSE.zMin, HOUSE.zMax, [
      { s0: 2.86, s1: 3.72 }, // Teen Bed door (0.86 m)
      { s0: 4.30, s1: 5.16 }, // Master Bed door (0.86 m)
    ], 'int'),
    // North/South Wing Divider Wall at Z = +0.61 (12 cm) — open across N.Hallway/Dining (X = 0.02..1.13)!
    ...splitWall('x', HOUSE.zMin - hw, wT, HOUSE.xMin, HOUSE.xMax, [
      { s0: HOUSE.spineX + hw, s1: NORTH.xCorridorE - hw }, // 1.11 m hallway pass-through!
    ], 'int'),
    // North Wing Interior Partitions (12 cm)
    ...splitWall('x', NORTH.zLivingN, wT, HOUSE.xMin, HOUSE.spineX - hw, [], 'int'),
    ...splitWall('x', NORTH.zFoyerN, wT, HOUSE.spineX + hw, HOUSE.xMax, [
      { s0: 0.72, s1: 1.62 }, // Foyer -> Kitchen opening (0.90 m)
    ], 'int'),
    ...splitWall('x', NORTH.zBathN, wT, NORTH.xCorridorE - hw, HOUSE.xMax, [], 'int'),
    ...splitWall('z', NORTH.xCorridorE, wT, NORTH.zBathN - hw, NORTH.zSeam, [
      { s0: -1.16, s1: -0.34 }, // Main Bath door (0.82 m)
    ], 'int'),
    // South Wing Interior Partitions (12 cm)
    ...splitWall('x', HOUSE.divZ, wT, HOUSE.xMin, HOUSE.spineX - hw, [], 'int'),
    ...splitWall('x', HOUSE.stairZ1, wT, HOUSE.b1WestX - hw, HOUSE.xMax, [], 'int'),
    ...splitWall('z', HOUSE.b1WestX, wT, HOUSE.stairZ1, HOUSE.zMax, [
      { s0: 4.42, s1: 5.26 }, // Bedroom 1 door (0.84 m)
    ], 'int'),
    ...splitWall('x', HOUSE.bathZ0, wT, HOUSE.spineX + hw, HOUSE.b1WestX - hw, [
      { s0: 0.23, s1: 0.99 }, // Powder Room door (0.76 m)
    ], 'int'),
  ];

  // Architectural Windows (drawn as triple-line glazing symbols!)
  const mainWindows = [
    ...eastExtOps.filter((o) => o.type === 'win').map((o) => ({ axis: 'z', pos: HOUSE.xMax + extT / 2, thick: extT, s0: o.s0, s1: o.s1, label: o.label })),
    ...westExtOps.filter((o) => o.type === 'win').map((o) => ({ axis: 'z', pos: HOUSE.xMin - extT / 2, thick: extT, s0: o.s0, s1: o.s1, label: o.label })),
    ...garNorthOps.map((o) => ({ axis: 'x', pos: zGarN + extT / 2, thick: extT, s0: o.s0, s1: o.s1, label: o.label })),
    // Sunroom sliding glass walls (West & South)
    { axis: 'z', pos: NORTH.xSunW, thick: 0.08, s0: NORTH.zKitN, s1: NORTH.zSunS, label: '3.85 m skjutglas', sliding: true },
    { axis: 'x', pos: NORTH.zSunS, thick: 0.08, s0: NORTH.xSunW, s1: xOutW, label: '5.05 m skjutglas', sliding: true },
  ];

  // Architectural Doors & Cased Openings (hinge point, radius, startAngle, endAngle in XZ plan where +X=0, +Z=+PI/2!)
  const mainDoors = [
    // Front Entry Door (swings inward West into Foyer, hinged at North jamb Z=-3.44)
    { hinge: [HOUSE.xMax, -3.44], r: 1.00, a0: Math.PI / 2, a1: Math.PI, label: '1.00 m' },
    // Living Room Patio Door (swings outward West onto Deck, hinged at North jamb Z=-3.82)
    { hinge: [xOutW, -3.82], r: 0.85, a0: Math.PI / 2, a1: Math.PI, label: '0.85 m' },
    // Utility East Back Door (swings outward East, hinged at South jamb Z=-8.76)
    { hinge: [xGarE, -8.76], r: 0.84, a0: -Math.PI / 2, a1: 0, label: '0.84 m' },
    // Utility -> Garage Interior Door (swings North into Garage, hinged at West jamb X=-1.27)
    { hinge: [-1.27, zGarInS], r: 0.84, a0: 0, a1: -Math.PI / 2, label: '0.84 m' },
    // Sunroom 6-Pane Brick Door (swings South into Sunroom, hinged at West jamb X=-6.24)
    { hinge: [-6.24, NORTH.zKitN], r: 0.80, a0: 0, a1: Math.PI / 2, label: '0.80 m' },
    // Laundry -> Utility Door (swings North into Utility, hinged at West jamb X=-3.72)
    { hinge: [-3.72, zOutN], r: 0.86, a0: 0, a1: -Math.PI / 2, label: '0.86 m' },
    // Kitchen -> Laundry Door (swings West into Laundry, hinged at North jamb Z=-6.92)
    { hinge: [HOUSE.spineX - hw, -6.92], r: 0.86, a0: Math.PI / 2, a1: Math.PI, label: '0.86 m' },
    // Main Bath Door (swings East into Main Bath, hinged at North jamb Z=-1.16)
    { hinge: [NORTH.xCorridorE + hw, -1.16], r: 0.82, a0: Math.PI / 2, a1: 0, label: '0.82 m' },
    // Teen Bedroom Door (swings West into Teen Bed, hinged at South jamb Z=3.72)
    { hinge: [HOUSE.spineX - hw, 3.72], r: 0.86, a0: -Math.PI / 2, a1: -Math.PI, label: '0.86 m' },
    // Master Bedroom Door (swings West into Master Bed, hinged at North jamb Z=4.30)
    { hinge: [HOUSE.spineX - hw, 4.30], r: 0.86, a0: Math.PI / 2, a1: Math.PI, label: '0.86 m' },
    // Bedroom 1 Door (swings East into Bed 1, hinged at North jamb Z=4.42)
    { hinge: [HOUSE.b1WestX + hw, 4.42], r: 0.84, a0: Math.PI / 2, a1: 0, label: '0.84 m' },
    // Small WC Door (swings South into WC, hinged at West jamb X=0.23)
    { hinge: [0.23, HOUSE.bathZ0 + hw], r: 0.76, a0: 0, a1: Math.PI / 2, label: '0.76 m' },
    // Foyer -> Living 1.26 m Cased Opening (dashed portal marker!)
    { type: 'opening', x0: HOUSE.spineX, z0: -3.57, x1: HOUSE.spineX, z1: -2.31, label: '1.26 m' },
    // Foyer -> Kitchen 0.90 m Opening
    { type: 'opening', x0: 0.72, z0: NORTH.zFoyerN, x1: 1.62, z1: NORTH.zFoyerN, label: '0.90 m' },
    // Garage Overhead Door (2.50 m dashed track!)
    { type: 'overhead', x0: xGarInE, x1: xGarInE - 2.30, z0: -12.60, z1: -10.10, label: '2.50 m' },
  ];

  // Primary Exterior Dimension Chains (always shown)
  const mainDimsPrimary = [
    { a: [xOutW, zOutS], b: [xOutE, zOutS], offset: 0.95, text: `${(xOutE - xOutW).toFixed(2)} m (Huvudbyggnad)` },
    { a: [xOutE, zOutN], b: [xOutE, zOutS], offset: 2.35, text: `${(zOutS - zOutN).toFixed(2)} m (Huvudbyggnad)`, labelT: 0.72 },
    { a: [NORTH.xSunW, zOutS], b: [xOutE, zOutS], offset: 1.85, text: `${(xOutE - NORTH.xSunW).toFixed(2)} m (Total B)` },
    { a: [xOutE, zGarN], b: [xOutE, zOutS], offset: 3.35, text: `${(zOutS - zGarN).toFixed(2)} m (Total L)`, labelT: 0.26 },
    { a: [xGarW, zGarN], b: [xGarE, zGarN], offset: -0.95, text: `${(xGarE - xGarW).toFixed(2)} m (Garage)` },
    { a: [NORTH.xSunW, NORTH.zKitN], b: [NORTH.xSunW, NORTH.zSunS], offset: -0.95, text: `${(NORTH.zSunS - NORTH.zKitN).toFixed(2)} m` },
    { a: [NORTH.xSunW, NORTH.zSunS], b: [NORTH.xSunW, NORTH.zDeckS], offset: -0.95, text: `${(NORTH.zDeckS - NORTH.zSunS).toFixed(2)} m (Altan)` },
    { a: [NORTH.xSunW, zGarN], b: [NORTH.xSunW, zOutS], offset: -1.95, text: `${(zOutS - zGarN).toFixed(2)} m`, labelT: 0.74 },
  ];

  // Detailed Wall-to-Wall & Window/Door Opening Dimensions (toggled by "Wall & Opening Dims"!)
  const mainDimsDetailed = [
    // User-measured exact ground-truth interior spans (offset clear of room titles!)
    { a: [HOUSE.spineX + hw, -1.18], b: [NORTH.xCorridorE - hw, -1.18], offset: 0, text: '1.11 m', accent: true },
    { a: [HOUSE.spineX + hw, 4.52], b: [HOUSE.b1WestX - hw, 4.52], offset: 0, text: '1.205 m', accent: true },
    { a: [HOUSE.spineX + hw + 0.0125, 6.96], b: [HOUSE.b1WestX - hw - 0.0125, 6.96], offset: 0, text: '1.18 m WC', accent: true },
    { a: [HOUSE.spineX, -3.57], b: [HOUSE.spineX, -2.31], offset: 0.0, text: '1.26 m', accent: true },
    // Interior West Wing & East Wing clear widths
    { a: [HOUSE.xMin, 6.85], b: [HOUSE.spineX - hw, 6.85], offset: 0, text: '4.48 m' },
    { a: [HOUSE.b1WestX + hw, 6.85], b: [HOUSE.xMax, 6.85], offset: 0, text: '2.94 m' },
    { a: [HOUSE.spineX + hw, -7.35], b: [HOUSE.xMax, -7.35], offset: 0, text: '4.26 m' },
    { a: [NORTH.xSunW, -4.45], b: [xOutW, -4.45], offset: 0, text: '5.05 m' },
    { a: [xGarInW, -13.05], b: [xGarInE, -13.05], offset: 0, text: '6.80 m' },
    { a: [xGarInW + 0.55, zGarInN], b: [xGarInW + 0.55, zGarInS], offset: 0, text: '3.47 m' },
    { a: [NORTH.xUtilW + 0.55, NORTH.zUtilN], b: [NORTH.xUtilW + 0.55, zOutN], offset: 0, text: '1.80 m' },
    // East Facade window opening ticks (Front Entry Door 1.00 m placed inside Foyer so it never touches Porch #45!)
    ...eastExtOps.filter((o) => o.type === 'win').map((o) => ({ a: [xOutE, o.s0], b: [xOutE, o.s1], offset: 0.62, text: o.label, small: true })),
    { a: [HOUSE.xMax, -3.44], b: [HOUSE.xMax, -2.44], offset: -0.18, text: '1.00 m', small: true },
    // West Facade window/door opening ticks
    ...westExtOps.map((o) => ({ a: [xOutW, o.s0], b: [xOutW, o.s1], offset: -0.52, text: o.label, small: true })),
    // Garage door & windows opening ticks
    { a: [xGarE, -12.60], b: [xGarE, -10.10], offset: 0.52, text: '2.50 m', small: true },
    { a: [xGarE, -9.60], b: [xGarE, -8.76], offset: 0.52, text: '0.84 m', small: true },
    ...garNorthOps.map((o) => ({ a: [o.s0, zGarN], b: [o.s1, zGarN], offset: -0.38, text: o.label, small: true })),
    // Exterior wall thickness & user-measured roof overhang callouts
    { a: [HOUSE.xMax, 7.05], b: [xOutE, 7.05], offset: 0.90, text: 'Vägg 25 cm', small: true, accent: true },
    { a: [xOutE, -7.80], b: [xOutE + EXTERIOR.eaveOverhang, -7.80], offset: -0.68, text: 'Takfot 49 cm', small: true, accent: true },
    { a: [xOutW + 1.10, zOutS], b: [xOutW + 1.10, zOutS + EXTERIOR.gableOverhang], offset: 0.0, text: 'Gavel 39 cm', small: true, accent: true },
    { a: [xGarE, -13.45], b: [xGarE + EXTERIOR.garageOverhang, -13.45], offset: -0.52, text: '38 cm', small: true, accent: true },
  ];

  // Dashed Roof Overhang Outlines on Main Floor
  const mainRoofOutlines = [
    { x0: xOutW - EXTERIOR.eaveOverhang, x1: xOutE + EXTERIOR.eaveOverhang, z0: zOutN - EXTERIOR.gableOverhang, z1: zOutS + EXTERIOR.gableOverhang, label: 'Huvudtak (10.34 × 16.40 m)' },
    { x0: xGarW - EXTERIOR.garageOverhang, x1: xGarE + EXTERIOR.garageOverhang, z0: zGarN - 0.30, z1: zOutN, label: 'Garagetak' },
  ];

  // ---------- TAB 2: ATTIC LOFT FLOOR PLAN (VINDSPLAN) ----------
  const ax0 = atticOffX - ROOM.halfW; // -1.58
  const ax1 = atticOffX + ROOM.halfW; // +1.28
  const az0 = atticOffZ;              // -0.51
  const az1 = atticOffZ + ROOM.length;// +4.14
  const aNotchX = atticOffX + ROOM.notchX; // +0.10
  const aNotchZ = atticOffZ + ROOM.notchZ; // +3.04 (= HOUSE.stairZ0!)
  const aDoorZ0 = atticOffZ + 3.78;   // +3.27
  const aDoorZ1 = aDoorZ0 + ROOM.doorWidth; // +3.995 (EXACT 72.5 cm!)

  const atticRooms = [
    {
      id: 'attic_main',
      name: 'Vindsrum',
      preset: 'attic_room',
      x0: ax0, x1: ax1, z0: az0, z1: az1,
      poly: [
        [ax0, az0], [ax1, az0], [ax1, aNotchZ],
        [aNotchX, aNotchZ], [aNotchX, az1], [ax0, az1],
      ],
      areaOverride: ROOM.width * ROOM.length - (ROOM.halfW - ROOM.notchX) * (ROOM.length - ROOM.notchZ),
      fill: 'rgba(139, 92, 246, 0.14)',
      paperFill: '#f3effa',
    },
    {
      id: 'attic_stair',
      name: 'Trapphus (NED)',
      preset: 'stairs_up',
      x0: aNotchX + 0.14, x1: 3.09, z0: HOUSE.stairZ0, z1: HOUSE.stairZ1,
      fill: 'rgba(249, 115, 22, 0.11)',
      paperFill: '#faf2ea',
      compact: true,
    },
  ];

  const aT = ROOM.wallThick;
  const atticWalls = [
    { x0: ax0 - aT, x1: ax0, z0: az0 - aT, z1: az1 + aT, kind: 'ext' }, // West Knee Wall (1.14 m H)
    { x0: ax1, x1: ax1 + aT, z0: az0 - aT, z1: aNotchZ + aT, kind: 'ext' }, // East Knee Wall
    { x0: ax0 - aT, x1: ax1 + aT, z0: az0 - aT, z1: az0, kind: 'ext' }, // North Gable Wall
    { x0: ax0 - aT, x1: aNotchX + aT, z0: az1, z1: az1 + aT, kind: 'ext' }, // South Gable Wall
    { x0: aNotchX, x1: ax1 + aT, z0: aNotchZ, z1: aNotchZ + aT, kind: 'int' }, // SE Notch Partition
    ...splitWall('z', aNotchX + aT / 2, aT, aNotchZ, az1, [{ s0: aDoorZ0, s1: aDoorZ1 }], 'int'),
  ];

  const atticWindows = [
    { axis: 'z', pos: ax0 - aT / 2, thick: aT, s0: atticOffZ + ROOM.skylightZ0, s1: atticOffZ + ROOM.skylightZ1, label: 'VELUX 1.40 m' },
  ];
  const atticDoors = [
    { hinge: [aNotchX, aDoorZ1], r: ROOM.doorWidth, a0: -Math.PI / 2, a1: -Math.PI, label: '72.5 cm' },
  ];
  const atticDimsPrimary = [
    { a: [ax0, az0], b: [ax1, az0], offset: -0.65, text: `${ROOM.width.toFixed(2)} m (Kattvind till kattvind)` },
    { a: [ax0, az0], b: [ax0, az1], offset: -0.85, text: `${ROOM.length.toFixed(2)} m (Vindslängd)` },
    { a: [xOutW, zOutS], b: [xOutE, zOutS], offset: 0.90, text: `${(xOutE - xOutW).toFixed(2)} m (Huvudbyggnad)` },
    { a: [xOutE, zOutN], b: [xOutE, zOutS], offset: 1.05, text: `${(zOutS - zOutN).toFixed(2)} m (Huvudbyggnad)` },
  ];
  const atticDimsDetailed = [
    { a: [aNotchX, aDoorZ0], b: [aNotchX, aDoorZ1], offset: -0.45, text: '72.5 cm dörr', accent: true },
    { a: [ax0, atticOffZ + ROOM.skylightZ0], b: [ax0, atticOffZ + ROOM.skylightZ1], offset: -0.35, text: '1.40 m VELUX', small: true },
    { a: [ax0, az1], b: [aNotchX, az1], offset: 0.55, text: `${(aNotchX - ax0).toFixed(2)} m`, small: true },
    { a: [aNotchX, aNotchZ], b: [ax1, aNotchZ], offset: -0.35, text: `${(ax1 - aNotchX).toFixed(2)} m`, small: true },
    { a: [aNotchX + 0.14, HOUSE.stairZ0], b: [3.09, HOUSE.stairZ0], offset: -0.40, text: '2.85 m trappa', small: true },
  ];

  // ---------- TAB 3: FULL LOT / GARDEN PLAN (TOMTKARTA 25.80 × 34.40 m) ----------
  const lotRooms = [
    { id: 'lot_house',   name: 'Huvudbyggnad',    preset: 'ext_villa',     x0: xOutW, x1: xOutE, z0: zOutN, z1: zOutS, fill: 'rgba(250, 204, 21, 0.22)', paperFill: '#f9f1d0' },
    { id: 'lot_garage',  name: 'Garage + Groventré', preset: 'garage_cars', x0: xGarW, x1: xGarE, z0: zGarN, z1: zOutN, fill: 'rgba(250, 204, 21, 0.17)', paperFill: '#f7efd6' },
    { id: 'lot_sunroom', name: 'Uterum',          preset: 'brick_sunroom', x0: NORTH.xSunW, x1: xOutW, z0: zOutN, z1: NORTH.zSunS, fill: 'rgba(234, 88, 12, 0.18)', paperFill: '#f5e4db' },
    { id: 'lot_deck',    name: 'Altan',           preset: 'west_garden',   x0: NORTH.xSunW, x1: xOutW, z0: NORTH.zSunS, z1: NORTH.zDeckS, fill: 'rgba(180, 126, 72, 0.20)', paperFill: '#efe3d4', hatch: 'deck' },
    { id: 'lot_carport', name: 'Vedskjul',        preset: 'garage_cars',   x0: EXTERIOR.xCarportW, x1: xGarW, z0: EXTERIOR.zCarportN, z1: zOutN, fill: 'rgba(148, 163, 184, 0.12)', paperFill: '#eceee8', dashed: true },
    { id: 'lot_porch',   name: 'Farstukvist',     preset: 'porch_45',      x0: xOutE, x1: EXTERIOR.porchX1, z0: EXTERIOR.porchZ0, z1: EXTERIOR.porchZ1, fill: 'rgba(180, 126, 72, 0.22)', paperFill: '#efe3d4', compact: true },
    { id: 'lot_gh',      name: 'Växthus',         preset: 'greenhouse',    x0: -11.60, x1: -9.50, z0: -16.15, z1: -13.25, fill: 'rgba(16, 185, 129, 0.18)', paperFill: '#e2f4ec', compact: true },
    { id: 'lot_drive',   name: 'Uppfarten',       preset: 'garage_cars',   x0: xGarE, x1: GARDEN.xEast, z0: zGarN + 0.05, z1: zOutN, fill: 'rgba(100, 116, 139, 0.18)', paperFill: '#e2e5e8' },
    { id: 'lot_drive_s', name: 'Parkering',       preset: 'porch_45',      x0: 5.22, x1: GARDEN.xEast, z0: zOutN, z1: EXTERIOR.porchZ0, fill: 'rgba(100, 116, 139, 0.15)', paperFill: '#e2e5e8', compact: true },
    { id: 'lot_walk',    name: 'Gång',            preset: 'porch_45',      x0: 5.75, x1: GARDEN.xEast, z0: EXTERIOR.porchZ0, z1: EXTERIOR.porchZ1, fill: 'rgba(148, 163, 184, 0.18)', paperFill: '#e7e9e4', compact: true },
  ];
  const lotTrees = [
    { x: -0.54, z: 13.70, r: 2.6, label: 'Stort lövträd' },
    { x: -9.50, z: 15.15, r: 1.9, label: 'Äppelträd' },
    { x: -11.65, z: 10.77, r: 1.2, label: 'Ungt fruktträd' },
  ];
  const lotDimsPrimary = [
    { a: [GARDEN.xWest, GARDEN.zNorth], b: [GARDEN.xEast, GARDEN.zNorth], offset: -1.4, text: `${(GARDEN.xEast - GARDEN.xWest).toFixed(2)} m (Tomtbredd)` },
    { a: [GARDEN.xWest, GARDEN.zNorth], b: [GARDEN.xWest, GARDEN.zSouth], offset: -1.6, text: `${(GARDEN.zSouth - GARDEN.zNorth).toFixed(2)} m (Tomtlängd)` },
    { a: [GARDEN.xWest, 3.0], b: [xOutW, 3.0], offset: 0, text: `${(xOutW - GARDEN.xWest).toFixed(2)} m (V gräsmatta)` },
    { a: [xOutE, 3.0], b: [GARDEN.xEast, 3.0], offset: 0, text: `${(GARDEN.xEast - xOutE).toFixed(2)} m (Ö gräsmatta)` },
    { a: [0.0, zOutS], b: [0.0, GARDEN.zSouth], offset: 0, text: `${(GARDEN.zSouth - zOutS).toFixed(2)} m (S gräsmatta)` },
  ];
  const lotDimsDetailed = [
    { a: [xOutW, zOutS], b: [xOutE, zOutS], offset: 0.75, text: '9.36 m', small: true },
    { a: [xOutE, zOutN], b: [xOutE, zOutS], offset: 0.90, text: '15.62 m', small: true },
    { a: [-9.88, NORTH.zDeckS], b: [-11.65, 10.77], offset: 0, text: `${Math.hypot(-11.65 - (-9.88), 10.77 - NORTH.zDeckS).toFixed(2)} m till fruktträd`, small: true, accent: true },
    { a: [-0.54, zOutS], b: [-0.54, 13.70], offset: 0, text: `${(13.70 - zOutS).toFixed(2)} m till S. träd`, small: true, accent: true },
    { a: [xGarE, -11.35], b: [GARDEN.xEast, -11.35], offset: 0, text: `${(GARDEN.xEast - xGarE).toFixed(2)} m uppfart`, small: true },
    { a: [-11.60, -16.15], b: [-9.50, -16.15], offset: -0.55, text: '2.10 × 2.90 m växthus', small: true },
  ];

  // Collect exact architectural magnetic snap points per tab!
  function collectSnaps(rooms, walls, doors, windows, extra = []) {
    const pts = [];
    const seen = new Set();
    const add = (x, z, kind) => {
      const key = `${Math.round(x * 200)}_${Math.round(z * 200)}`;
      if (seen.has(key)) return;
      seen.add(key);
      pts.push({ x, z, kind });
    };
    for (const r of rooms) {
      add(r.x0, r.z0, 'Hörn'); add(r.x1, r.z0, 'Hörn');
      add(r.x0, r.z1, 'Hörn'); add(r.x1, r.z1, 'Hörn');
      if (r.poly) r.poly.forEach(([px, pz]) => add(px, pz, 'Hörn'));
    }
    for (const w of walls) {
      add(w.x0, w.z0, 'Vägg'); add(w.x1, w.z0, 'Vägg');
      add(w.x0, w.z1, 'Vägg'); add(w.x1, w.z1, 'Vägg');
    }
    for (const d of doors) {
      if (d.hinge) add(d.hinge[0], d.hinge[1], 'Dörrkarm');
      if (d.type === 'opening') {
        add(d.x0, d.z0, 'Öppning'); add(d.x1, d.z1, 'Öppning');
      }
    }
    for (const win of windows) {
      if (win.axis === 'z') {
        add(win.pos, win.s0, 'Fönster'); add(win.pos, win.s1, 'Fönster');
      } else {
        add(win.s0, win.pos, 'Fönster'); add(win.s1, win.pos, 'Fönster');
      }
    }
    for (const e of extra) add(e.x, e.z, e.kind || 'Punkt');
    return pts;
  }

  return {
    main: {
      title: 'Entréplan — Planritning (Takhöjd 2,40 m)',
      summary: 'Boarea ~132 m² · Uterum 19,4 m² · Groventré + Garage 35,8 m² · Yttervägg 25 cm · Takfot 49 / 39 / 38 cm',
      bounds: { x0: -12.2, x1: 9.6, z0: -15.6, z1: 10.6 },
      rooms: mainRooms,
      walls: mainWalls,
      windows: mainWindows,
      doors: mainDoors,
      roofOutlines: mainRoofOutlines,
      stair: { x0: 0.61, x1: 3.09, z0: HOUSE.stairZ0, z1: HOUSE.stairZ1, dir: 'UP' },
      dimsPrimary: mainDimsPrimary,
      dimsDetailed: mainDimsDetailed,
      snaps: collectSnaps(mainRooms, mainWalls, mainDoors, mainWindows, [
        { x: 0.61, z: HOUSE.stairZ0, kind: 'Trappa' },
        { x: 3.09, z: HOUSE.stairZ1, kind: 'Trappa' },
        { x: HOUSE.spineX + hw + 0.0125, z: 6.45, kind: 'WC-kakel' },
        { x: HOUSE.b1WestX - hw - 0.0125, z: 6.45, kind: 'WC-kakel' },
      ]),
    },
    attic: {
      title: 'Vindsplan — Planritning (Y = +2,64 m · Kattvind 1,10 m / Nock 2,14 m)',
      summary: 'Vindsrum 2,86 × 4,65 m (~12,6 m² netto) · Dörr 72,5 cm · VELUX 1,40 m · Centrerad under taknock (X = −0,15 m)',
      bounds: { x0: -6.2, x1: 6.0, z0: -9.4, z1: 9.0 },
      rooms: atticRooms,
      walls: atticWalls,
      windows: atticWindows,
      doors: atticDoors,
      roofOutlines: [{ x0: xOutW, x1: xOutE, z0: zOutN, z1: zOutS, label: 'Huvudbyggnad nedanför (9,36 × 15,62 m)' }],
      ridgeLine: { x: atticOffX, z0: zOutN, z1: zOutS },
      stair: { x0: 0.61, x1: 3.09, z0: HOUSE.stairZ0, z1: HOUSE.stairZ1, dir: 'DN' },
      dimsPrimary: atticDimsPrimary,
      dimsDetailed: atticDimsDetailed,
      snaps: collectSnaps(atticRooms, atticWalls, atticDoors, atticWindows, [
        { x: atticOffX, z: az0, kind: 'Nock' },
        { x: atticOffX, z: az1, kind: 'Nock' },
      ]),
    },
    lot: {
      title: 'Tomtkarta & Trädgård (25,80 × 34,40 m · ~870 m²)',
      summary: 'Tomt 25,8 × 34,4 m · Huvudbyggnad 9,36 × 15,62 m · Garage 7,30 × 3,84 m · Växthus 2,10 × 2,90 m · 3 LiDAR-träd',
      bounds: { x0: GARDEN.xWest - 2.6, x1: GARDEN.xStreetEnd + 1.2, z0: GARDEN.zNorth - 2.6, z1: GARDEN.zSouth + 2.4 },
      rooms: lotRooms,
      walls: [],
      windows: [],
      doors: [],
      roofOutlines: mainRoofOutlines,
      lotOutline: { ...GARDEN },
      trees: lotTrees,
      dimsPrimary: lotDimsPrimary,
      dimsDetailed: lotDimsDetailed,
      snaps: collectSnaps(lotRooms, [], [], [], [
        { x: GARDEN.xWest, z: GARDEN.zNorth, kind: 'Tomthörn' },
        { x: GARDEN.xEast, z: GARDEN.zNorth, kind: 'Tomthörn' },
        { x: GARDEN.xWest, z: GARDEN.zSouth, kind: 'Tomthörn' },
        { x: 6.40, z: GARDEN.zSouth, kind: 'SÖ kurva' },
        { x: GARDEN.xEast, z: 12.60, kind: 'SÖ kurva' },
        ...lotTrees.map((t) => ({ x: t.x, z: t.z, kind: t.label })),
      ]),
    },
  };
}

// ==================== 2. BLUEPRINT OVERLAY + 2D & 3D INTERACTIVE MEASURE CONTROLLER ====================
export function createBlueprintAndMeasureSystem({
  scene,
  camera,
  renderer,
  controls,
  houseRoot,
  labelLayer,
  HOUSE,
  NORTH,
  EXTERIOR,
  ROOM,
  GARDEN,
  onBlueprintToggle = () => {},
  onMeasureToggle = () => {},
  onJumpToRoom = () => {},
}) {
  const plans = buildBlueprintPlans({ HOUSE, NORTH, EXTERIOR, ROOM, GARDEN });

  // ----- Inject self-contained Blueprint & Measure CSS -----
  const style = document.createElement('style');
  style.textContent = `
    #blueprint-overlay {
      position: fixed;
      inset: 0;
      z-index: 25;
      display: none;
      flex-direction: column;
      background: #081426;
      user-select: none;
    }
    #blueprint-overlay.visible { display: flex; }
    #blueprint-overlay.paper { background: #f5f2ea; }

    .bp-topbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 8px 12px;
      background: rgba(9, 20, 38, 0.94);
      border-bottom: 1px solid rgba(96, 165, 250, 0.25);
      color: #e6f0ff;
      font-size: 11.5px;
      flex-wrap: wrap;
      z-index: 2;
    }
    #blueprint-overlay.paper .bp-topbar {
      background: rgba(246, 243, 236, 0.96);
      border-bottom-color: rgba(30, 41, 59, 0.16);
      color: #1e293b;
    }
    .bp-group { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
    .bp-brand { font-weight: 700; font-size: 13px; letter-spacing: 0.02em; margin-right: 6px; color: #7dd3fc; }
    #blueprint-overlay.paper .bp-brand { color: #0f172a; }

    .bp-btn {
      background: rgba(255, 255, 255, 0.07);
      border: 1px solid rgba(148, 163, 184, 0.28);
      color: inherit;
      border-radius: 7px;
      padding: 5px 9px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .bp-btn:hover { background: rgba(96, 165, 250, 0.20); border-color: rgba(96, 165, 250, 0.55); }
    .bp-btn.active {
      background: rgba(56, 189, 248, 0.26);
      border-color: #38bdf8;
      color: #e0f2fe;
    }
    #blueprint-overlay.paper .bp-btn {
      background: rgba(15, 23, 42, 0.05);
      border-color: rgba(15, 23, 42, 0.18);
    }
    #blueprint-overlay.paper .bp-btn.active {
      background: #0f172a;
      border-color: #0f172a;
      color: #f8fafc;
    }
    .bp-btn.measure-on {
      background: rgba(245, 158, 11, 0.28);
      border-color: #fbbf24;
      color: #fef3c7;
    }
    #blueprint-overlay.paper .bp-btn.measure-on {
      background: #d97706;
      border-color: #b45309;
      color: #ffffff;
    }
    .bp-btn.exit {
      background: rgba(239, 68, 68, 0.22);
      border-color: rgba(248, 113, 113, 0.55);
      color: #fee2e2;
    }
    #blueprint-overlay.paper .bp-btn.exit {
      background: #dc2626;
      border-color: #b91c1c;
      color: #fff;
    }

    .bp-canvas-wrap {
      position: relative;
      flex: 1;
      overflow: hidden;
      touch-action: none;
      -webkit-user-select: none;
    }
    #blueprint-canvas {
      width: 100%;
      height: 100%;
      display: block;
      cursor: grab;
      touch-action: none;
    }
    #blueprint-canvas.measuring { cursor: crosshair; }
    #blueprint-canvas.dragging { cursor: grabbing; }

    .bp-zoom-controls {
      position: absolute;
      right: 12px;
      top: 112px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      z-index: 3;
    }
    .bp-zoom-btn {
      width: 38px;
      height: 38px;
      border-radius: 10px;
      border: 1px solid rgba(148, 163, 184, 0.34);
      background: rgba(9, 20, 38, 0.88);
      color: #e0f2fe;
      font-size: 20px;
      font-weight: 700;
      line-height: 1;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      backdrop-filter: blur(8px);
      box-shadow: 0 4px 12px rgba(0, 0, 0, 0.32);
      touch-action: manipulation;
    }
    .bp-zoom-btn:hover, .bp-zoom-btn:active {
      background: rgba(56, 189, 248, 0.28);
      border-color: #38bdf8;
    }
    #blueprint-overlay.paper .bp-zoom-btn {
      background: rgba(255, 255, 255, 0.92);
      border-color: rgba(15, 23, 42, 0.22);
      color: #0f172a;
    }
    #blueprint-overlay.paper .bp-zoom-btn:hover,
    #blueprint-overlay.paper .bp-zoom-btn:active {
      background: #e2e8f0;
      border-color: #0f172a;
    }

    @media (max-width: 640px) {
      .bp-topbar { padding: 6px 8px; gap: 5px; }
      .bp-brand { font-size: 11.5px; margin-right: 4px; }
      .bp-btn { padding: 6px 8px; font-size: 11px; }
      .bp-footer { left: 8px; right: 8px; bottom: 8px; font-size: 10px; padding: 5px 8px; }
      .bp-measure-readout { right: 8px; left: 8px; bottom: 62px; max-width: none; font-size: 11px; }
    }

    .bp-footer {
      position: absolute;
      left: 12px;
      bottom: 12px;
      background: rgba(9, 20, 38, 0.88);
      border: 1px solid rgba(96, 165, 250, 0.28);
      border-radius: 9px;
      padding: 6px 11px;
      color: #cbd5e1;
      font-size: 11px;
      backdrop-filter: blur(8px);
      pointer-events: none;
    }
    #blueprint-overlay.paper .bp-footer {
      background: rgba(255, 255, 255, 0.90);
      border-color: rgba(15, 23, 42, 0.16);
      color: #334155;
    }
    .bp-footer strong { color: #7dd3fc; }
    #blueprint-overlay.paper .bp-footer strong { color: #0f172a; }

    .bp-measure-readout {
      position: absolute;
      right: 12px;
      bottom: 12px;
      background: rgba(9, 20, 38, 0.92);
      border: 1px solid rgba(251, 191, 36, 0.55);
      border-radius: 9px;
      padding: 7px 12px;
      color: #fef3c7;
      font-size: 11.5px;
      font-weight: 600;
      backdrop-filter: blur(8px);
      display: none;
      max-width: 340px;
    }
    .bp-measure-readout.visible { display: block; }
    #blueprint-overlay.paper .bp-measure-readout {
      background: rgba(255, 251, 235, 0.95);
      border-color: #d97706;
      color: #78350f;
    }

    /* Floating 3D Measure Toolbar & Distance Badges */
    #measure-3d-bar {
      position: fixed;
      top: 12px;
      right: 12px;
      z-index: 20;
      display: none;
      align-items: center;
      gap: 6px;
      background: rgba(15, 20, 28, 0.92);
      border: 1px solid rgba(251, 191, 36, 0.55);
      border-radius: 10px;
      padding: 6px 10px;
      color: #fef3c7;
      font-size: 11.2px;
      backdrop-filter: blur(12px);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.42);
    }
    #measure-3d-bar.visible { display: flex; }
    .m3d-badge {
      position: absolute;
      transform: translate(-50%, -120%);
      background: rgba(15, 23, 42, 0.92);
      border: 1px solid #fbbf24;
      color: #fef3c7;
      border-radius: 7px;
      padding: 3px 8px;
      font-size: 11px;
      font-weight: 700;
      white-space: nowrap;
      pointer-events: none;
      box-shadow: 0 3px 12px rgba(0, 0, 0, 0.45);
    }
    .m3d-badge .sub {
      font-weight: 500;
      font-size: 9.6px;
      color: #cbd5e1;
      margin-left: 5px;
    }
  `;
  document.head.appendChild(style);

  // ----- Build Blueprint DOM Overlay -----
  const overlay = document.createElement('div');
  overlay.id = 'blueprint-overlay';
  overlay.innerHTML = `
    <div class="bp-topbar">
      <div class="bp-group">
        <span class="bp-brand">VILLA #45 · PLANRITNING</span>
        <button class="bp-btn active" data-bptab="main" type="button">Entréplan</button>
        <button class="bp-btn" data-bptab="attic" type="button">Vindsplan</button>
        <button class="bp-btn" data-bptab="lot" type="button">Tomtkarta</button>
      </div>
      <div class="bp-group">
        <button class="bp-btn active" id="bp-btn-dims" type="button">Vägg- &amp; öppningsmått: PÅ</button>
        <button class="bp-btn" id="bp-btn-theme" type="button">Tema: Blåkopia</button>
        <button class="bp-btn" id="bp-btn-fit" type="button">Återställ vy</button>
        <button class="bp-btn" id="bp-btn-measure" type="button">Mät (M)</button>
        <button class="bp-btn" id="bp-btn-clear" type="button" style="display:none;">Rensa mått</button>
        <button class="bp-btn exit" id="bp-btn-exit" type="button">Tillbaka till 3D (B)</button>
      </div>
    </div>
    <div class="bp-canvas-wrap">
      <canvas id="blueprint-canvas"></canvas>
      <div class="bp-zoom-controls" aria-label="Zoomkontroller">
        <button class="bp-zoom-btn" id="bp-btn-zoom-in" type="button" title="Zooma in">+</button>
        <button class="bp-zoom-btn" id="bp-btn-zoom-out" type="button" title="Zooma ut">−</button>
      </div>
      <div class="bp-footer" id="bp-footer"></div>
      <div class="bp-measure-readout" id="bp-measure-readout"></div>
    </div>
  `;
  document.body.appendChild(overlay);

  // Floating 3D Measure Toolbar
  const bar3d = document.createElement('div');
  bar3d.id = 'measure-3d-bar';
  bar3d.innerHTML = `
    <span style="color:#fbbf24;font-weight:700;">Mät i 3D</span>
    <span id="m3d-status" style="color:#e2e8f0;">Klicka punkt A på valfri vägg, golv eller hörn</span>
    <button class="bp-btn" id="m3d-btn-undo" type="button">Ångra</button>
    <button class="bp-btn" id="m3d-btn-clear" type="button">Rensa</button>
    <button class="bp-btn exit" id="m3d-btn-done" type="button">Klar (M)</button>
  `;
  document.body.appendChild(bar3d);

  const canvas = overlay.querySelector('#blueprint-canvas');
  const ctx = canvas.getContext('2d');
  const footerEl = overlay.querySelector('#bp-footer');
  const readoutEl = overlay.querySelector('#bp-measure-readout');
  const btnDims = overlay.querySelector('#bp-btn-dims');
  const btnTheme = overlay.querySelector('#bp-btn-theme');
  const btnFit = overlay.querySelector('#bp-btn-fit');
  const btnZoomIn = overlay.querySelector('#bp-btn-zoom-in');
  const btnZoomOut = overlay.querySelector('#bp-btn-zoom-out');
  const btnBpMeasure = overlay.querySelector('#bp-btn-measure');
  const btnBpClear = overlay.querySelector('#bp-btn-clear');
  const btnBpExit = overlay.querySelector('#bp-btn-exit');
  const m3dStatus = bar3d.querySelector('#m3d-status');

  // ----- State -----
  let bpActive = false;
  let measureActive = false;
  let activeTab = 'main';
  let showDetailedDims = true;
  let paperTheme = false;

  // 2D Viewport transform (world meters -> CSS pixels: sx = cx + (wx - camX) * scale)
  const view = { camX: -1.8, camZ: -2.4, scale: 34 };
  let isPanning = false;
  let panStart = { x: 0, y: 0, camX: 0, camZ: 0 };
  let hoverWorld = null;
  let hoverSnap = null;
  let hoverRoom = null;
  let shiftDown = false;

  // Blueprint 2D measurements per tab: { a: {x,z}, b: {x,z}, dist, dx, dz }
  const bpMeasures = { main: [], attic: [], lot: [] };
  let bpPendingA = null;

  // 3D measurements
  const m3dGroup = new THREE.Group();
  m3dGroup.name = 'Measure3D_OverlayGroup';
  scene.add(m3dGroup);

  const m3dPreviewGroup = new THREE.Group();
  m3dGroup.add(m3dPreviewGroup);

  const m3dHoverSphere = new THREE.Mesh(
    new THREE.SphereGeometry(0.048, 14, 12),
    new THREE.MeshBasicMaterial({ color: 0xfbbf24, depthTest: false, transparent: true, opacity: 0.92 })
  );
  m3dHoverSphere.renderOrder = 999;
  m3dHoverSphere.visible = false;
  m3dPreviewGroup.add(m3dHoverSphere);

  const m3dPreviewLineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, depthTest: false, transparent: true, opacity: 0.9 });
  const m3dPreviewLineGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const m3dPreviewLine = new THREE.Line(m3dPreviewLineGeo, m3dPreviewLineMat);
  m3dPreviewLine.renderOrder = 998;
  m3dPreviewLine.visible = false;
  m3dPreviewGroup.add(m3dPreviewLine);

  const m3dPreviewBadge = document.createElement('div');
  m3dPreviewBadge.className = 'm3d-badge';
  m3dPreviewBadge.style.display = 'none';
  labelLayer.appendChild(m3dPreviewBadge);

  const m3dPinned = []; // [{ a, b, dist, dx, dy, dz, group, badgeEl }]
  let m3dPendingA = null;
  let m3dHoverPt = null;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const projVec = new THREE.Vector3();

  // Build 3D architectural snap anchors (ground corners, wall tops, attic corners)
  const snaps3D = [];
  plans.main.snaps.forEach((p) => {
    snaps3D.push(new THREE.Vector3(p.x, 0.0, p.z));
    snaps3D.push(new THREE.Vector3(p.x, HOUSE.ceilH, p.z));
  });
  plans.attic.snaps.forEach((p) => {
    snaps3D.push(new THREE.Vector3(p.x, HOUSE.loftY, p.z));
  });

  // ==================== 3. BLUEPRINT 2D COORDINATE & SNAPPING MATH ====================
  function resizeCanvas() {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function fitActivePlan() {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const b = plans[activeTab].bounds;
    const spanX = b.x1 - b.x0;
    const spanZ = b.z1 - b.z0;
    const padX = Math.min(70, rect.width * 0.12);
    const padY = Math.min(90, rect.height * 0.14);
    view.camX = (b.x0 + b.x1) / 2;
    view.camZ = (b.z0 + b.z1) / 2;
    view.scale = Math.max(5, Math.min(360, Math.min((rect.width - padX) / spanX, (rect.height - padY) / spanZ)));
  }

  function zoomAroundScreenPoint(sx, sy, factor) {
    const before = screenToWorld(sx, sy);
    view.scale = Math.max(5, Math.min(360, view.scale * factor));
    const after = screenToWorld(sx, sy);
    view.camX += before.x - after.x;
    view.camZ += before.z - after.z;
    renderBlueprint();
  }

  function worldToScreen(wx, wz) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.width / 2 + (wx - view.camX) * view.scale,
      y: rect.height / 2 + (wz - view.camZ) * view.scale,
    };
  }

  function screenToWorld(sx, sy) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: view.camX + (sx - rect.width / 2) / view.scale,
      z: view.camZ + (sy - rect.height / 2) / view.scale,
    };
  }

  function snapBlueprintPoint(wx, wz) {
    const plan = plans[activeTab];
    const snapRadiusMeters = 14 / view.scale;
    let best = null;
    let bestD = snapRadiusMeters;

    // 1. Snap to exact architectural corners / jambs / wall endpoints first
    for (const s of plan.snaps) {
      const d = Math.hypot(s.x - wx, s.z - wz);
      if (d < bestD) {
        bestD = d;
        best = { x: s.x, z: s.z, kind: s.kind, snapped: true };
      }
    }
    if (best) return best;

    // 2. Snap perpendicularly onto nearest wall face edge if within 10 px
    const edgeTol = 10 / view.scale;
    let sx = wx, sz = wz, snappedEdge = false;
    for (const w of plan.walls) {
      if (wz >= w.z0 - edgeTol && wz <= w.z1 + edgeTol) {
        if (Math.abs(wx - w.x0) < edgeTol) { sx = w.x0; snappedEdge = true; }
        else if (Math.abs(wx - w.x1) < edgeTol) { sx = w.x1; snappedEdge = true; }
      }
      if (wx >= w.x0 - edgeTol && wx <= w.x1 + edgeTol) {
        if (Math.abs(wz - w.z0) < edgeTol) { sz = w.z0; snappedEdge = true; }
        else if (Math.abs(wz - w.z1) < edgeTol) { sz = w.z1; snappedEdge = true; }
      }
    }
    if (snappedEdge) return { x: sx, z: sz, kind: 'Väggyta', snapped: true };

    // 3. Soft 1 cm precision free point
    return { x: Math.round(wx * 100) / 100, z: Math.round(wz * 100) / 100, kind: 'Fri', snapped: false };
  }

  function applyOrthoConstraint(pt, anchor) {
    if (!shiftDown || !anchor) return pt;
    const dx = Math.abs(pt.x - anchor.x);
    const dz = Math.abs(pt.z - anchor.z);
    return dx >= dz
      ? { x: pt.x, z: anchor.z, kind: `${pt.kind} (Rätvinklig X)`, snapped: pt.snapped }
      : { x: anchor.x, z: pt.z, kind: `${pt.kind} (Rätvinklig Z)`, snapped: pt.snapped };
  }

  // ==================== 4. BLUEPRINT 2D ARCHITECTURAL RENDERER ====================
  function drawDimensionLine(pA, pB, offsetMeters, text, { accent = false, small = false, measure = false, labelT = 0.5 } = {}) {
    const dx = pB[0] - pA[0];
    const dz = pB[1] - pA[1];
    const len = Math.hypot(dx, dz);
    if (len < 0.005) return;

    const nx = -dz / len;
    const nz = dx / len;
    // Consistent outward normal convention: if horizontal (+X), offset > 0 moves +Z (South); if vertical (+Z), offset > 0 moves +X (East)
    const ox = Math.abs(dx) >= Math.abs(dz) ? 0 : offsetMeters;
    const oz = Math.abs(dx) >= Math.abs(dz) ? offsetMeters : 0;
    const useOx = Math.abs(dx) > 0.02 && Math.abs(dz) > 0.02 ? nx * offsetMeters : ox;
    const useOz = Math.abs(dx) > 0.02 && Math.abs(dz) > 0.02 ? nz * offsetMeters : oz;

    const a1 = worldToScreen(pA[0], pA[1]);
    const b1 = worldToScreen(pB[0], pB[1]);
    const a2 = worldToScreen(pA[0] + useOx, pA[1] + useOz);
    const b2 = worldToScreen(pB[0] + useOx, pB[1] + useOz);

    const pxLen = Math.hypot(b2.x - a2.x, b2.y - a2.y);
    if (!measure && small && pxLen < 16) return;

    const strokeCol = measure
      ? (paperTheme ? '#b45309' : '#fbbf24')
      : accent
        ? (paperTheme ? '#0369a1' : '#38bdf8')
        : (paperTheme ? '#475569' : '#7dd3fc');
    const extCol = measure
      ? (paperTheme ? 'rgba(180,83,9,0.55)' : 'rgba(251,191,36,0.55)')
      : (paperTheme ? 'rgba(71,85,105,0.40)' : 'rgba(125,211,252,0.34)');

    ctx.save();
    // Extension ticks
    if (Math.hypot(useOx, useOz) > 0.02) {
      ctx.strokeStyle = extCol;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(a1.x, a1.y); ctx.lineTo(a2.x, a2.y);
      ctx.moveTo(b1.x, b1.y); ctx.lineTo(b2.x, b2.y);
      ctx.stroke();
    }

    // Main dimension line
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = measure ? 2.1 : (accent ? 1.5 : 1.15);
    ctx.beginPath();
    ctx.moveTo(a2.x, a2.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.stroke();

    // Architectural 45-deg slash ticks (or circular dots for interactive measures)
    const ang = Math.atan2(b2.y - a2.y, b2.x - a2.x);
    if (measure) {
      [a2, b2].forEach((pt) => {
        ctx.fillStyle = strokeCol;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fill();
      });
    } else {
      const tick = small ? 3.5 : 4.8;
      [a2, b2].forEach((pt) => {
        ctx.beginPath();
        ctx.moveTo(pt.x - Math.cos(ang + Math.PI / 4) * tick, pt.y - Math.sin(ang + Math.PI / 4) * tick);
        ctx.lineTo(pt.x + Math.cos(ang + Math.PI / 4) * tick, pt.y + Math.sin(ang + Math.PI / 4) * tick);
        ctx.stroke();
      });
    }

    // Crisp pill label at configurable position along line (default midpoint 0.5)
    const midX = a2.x + (b2.x - a2.x) * labelT;
    const midY = a2.y + (b2.y - a2.y) * labelT;
    const fontSize = measure ? 11.5 : (small ? 9.5 : 10.8);
    ctx.font = `${measure || accent ? '700' : '600'} ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
    const tw = ctx.measureText(text).width;
    const padX = 5, padY = 2.5;
    const boxW = tw + padX * 2;
    const boxH = fontSize + padY * 2;

    ctx.fillStyle = measure
      ? (paperTheme ? '#fef3c7' : 'rgba(20, 27, 42, 0.94)')
      : (paperTheme ? 'rgba(245, 242, 234, 0.94)' : 'rgba(8, 20, 38, 0.92)');
    ctx.beginPath();
    ctx.roundRect(midX - boxW / 2, midY - boxH / 2, boxW, boxH, 4);
    ctx.fill();
    if (measure || accent) {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = measure ? 1.2 : 0.85;
      ctx.stroke();
    }
    ctx.fillStyle = measure
      ? (paperTheme ? '#92400e' : '#fef3c7')
      : accent
        ? (paperTheme ? '#0369a1' : '#7dd3fc')
        : (paperTheme ? '#1e293b' : '#dbeafe');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, midX, midY + 0.5);
    ctx.restore();
  }

  function renderBlueprint() {
    if (!bpActive) return;
    const rect = canvas.getBoundingClientRect();
    const W = rect.width;
    const H = rect.height;
    const plan = plans[activeTab];

    // 1. Background fill
    ctx.fillStyle = paperTheme ? '#f5f2ea' : '#081426';
    ctx.fillRect(0, 0, W, H);

    // 2. Crisp 1.0 m major & 0.25 m minor architectural drafting grid
    const tl = screenToWorld(0, 0);
    const br = screenToWorld(W, H);
    const minorStep = view.scale > 52 ? 0.25 : 0.5;
    if (view.scale > 18) {
      ctx.strokeStyle = paperTheme ? 'rgba(30, 41, 59, 0.055)' : 'rgba(56, 189, 248, 0.06)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = Math.floor(tl.x / minorStep) * minorStep; x <= br.x; x += minorStep) {
        const s = worldToScreen(x, 0).x;
        ctx.moveTo(s, 0); ctx.lineTo(s, H);
      }
      for (let z = Math.floor(tl.z / minorStep) * minorStep; z <= br.z; z += minorStep) {
        const s = worldToScreen(0, z).y;
        ctx.moveTo(0, s); ctx.lineTo(W, s);
      }
      ctx.stroke();
    }
    const majorStep = activeTab === 'lot' && view.scale < 22 ? 2.0 : 1.0;
    ctx.strokeStyle = paperTheme ? 'rgba(30, 41, 59, 0.11)' : 'rgba(56, 189, 248, 0.13)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.floor(tl.x / majorStep) * majorStep; x <= br.x; x += majorStep) {
      const s = worldToScreen(x, 0).x;
      ctx.moveTo(s, 0); ctx.lineTo(s, H);
    }
    for (let z = Math.floor(tl.z / majorStep) * majorStep; z <= br.z; z += majorStep) {
      const s = worldToScreen(0, z).y;
      ctx.moveTo(0, s); ctx.lineTo(W, s);
    }
    ctx.stroke();

    // 3. Full Lot Perimeter, Curved SE Corner, Hedges & Street (when on Lot tab)
    if (plan.lotOutline) {
      const g = plan.lotOutline;
      const seEdgePts = [
        [g.xEast, 12.60], [9.90, 14.25], [9.14, 15.76], [8.02, 16.86], [6.55, g.zSouth],
      ];
      // Residential street band
      const st0 = worldToScreen(g.xEast, g.zNorth - 1.5);
      const st1 = worldToScreen(g.xStreetEnd, g.zSouth + 1.5);
      ctx.fillStyle = paperTheme ? 'rgba(100, 116, 139, 0.16)' : 'rgba(148, 163, 184, 0.10)';
      ctx.fillRect(st0.x, st0.y, st1.x - st0.x, st1.y - st0.y);

      // Lawn Lot polygon
      ctx.save();
      ctx.beginPath();
      const p0 = worldToScreen(g.xWest, g.zNorth);
      ctx.moveTo(p0.x, p0.y);
      const p1 = worldToScreen(g.xEast, g.zNorth);
      ctx.lineTo(p1.x, p1.y);
      seEdgePts.forEach(([px, pz]) => {
        const sp = worldToScreen(px, pz);
        ctx.lineTo(sp.x, sp.y);
      });
      const pEnd = worldToScreen(g.xWest, g.zSouth);
      ctx.lineTo(pEnd.x, pEnd.y);
      ctx.closePath();
      ctx.fillStyle = paperTheme ? 'rgba(134, 239, 172, 0.18)' : 'rgba(34, 197, 94, 0.08)';
      ctx.fill();
      ctx.strokeStyle = paperTheme ? '#15803d' : '#4ade80';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      ctx.restore();
    }

    // 4. Dashed Roof Overhang Outlines (or Main House reference on Attic tab)
    if (plan.roofOutlines) {
      ctx.save();
      ctx.setLineDash([7, 5]);
      ctx.strokeStyle = paperTheme ? 'rgba(71, 85, 105, 0.45)' : 'rgba(148, 163, 184, 0.42)';
      ctx.lineWidth = 1.25;
      for (const ro of plan.roofOutlines) {
        const a = worldToScreen(ro.x0, ro.z0);
        const b = worldToScreen(ro.x1, ro.z1);
        ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      }
      if (plan.ridgeLine) {
        const r0 = worldToScreen(plan.ridgeLine.x, plan.ridgeLine.z0);
        const r1 = worldToScreen(plan.ridgeLine.x, plan.ridgeLine.z1);
        ctx.strokeStyle = paperTheme ? 'rgba(217, 119, 6, 0.55)' : 'rgba(251, 191, 36, 0.48)';
        ctx.beginPath(); ctx.moveTo(r0.x, r0.y); ctx.lineTo(r1.x, r1.y); ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Room Fills & Subtle Surface Hatches (30 cm diagonal Sunroom tiles, Deck planks)
    for (const r of plan.rooms) {
      const a = worldToScreen(r.x0, r.z0);
      const b = worldToScreen(r.x1, r.z1);
      const rw = b.x - a.x;
      const rh = b.y - a.y;
      const isHover = !measureActive && hoverRoom && hoverRoom.id === r.id;

      ctx.save();
      if (r.poly) {
        ctx.beginPath();
        r.poly.forEach(([px, pz], idx) => {
          const sp = worldToScreen(px, pz);
          if (idx === 0) ctx.moveTo(sp.x, sp.y);
          else ctx.lineTo(sp.x, sp.y);
        });
        ctx.closePath();
      } else {
        ctx.beginPath();
        ctx.rect(a.x, a.y, rw, rh);
      }
      ctx.fillStyle = isHover
        ? (paperTheme ? 'rgba(14, 165, 233, 0.18)' : 'rgba(56, 189, 248, 0.24)')
        : (paperTheme ? r.paperFill : r.fill);
      ctx.fill();

      if (r.dashed) {
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = paperTheme ? 'rgba(71,85,105,0.55)' : 'rgba(148,163,184,0.55)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Architectural floor pattern hatches
      if (r.hatch === 'deck' && view.scale > 14) {
        ctx.clip();
        ctx.strokeStyle = paperTheme ? 'rgba(120, 80, 40, 0.16)' : 'rgba(251, 191, 36, 0.12)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let wx = r.x0 + 0.18; wx < r.x1; wx += 0.18) {
          const sx = worldToScreen(wx, r.z0).x;
          ctx.moveTo(sx, a.y); ctx.lineTo(sx, b.y);
        }
        ctx.stroke();
      } else if (r.hatch === 'tile30' && view.scale > 22) {
        ctx.clip();
        ctx.strokeStyle = paperTheme ? 'rgba(180, 83, 9, 0.15)' : 'rgba(251, 146, 60, 0.14)';
        ctx.lineWidth = 0.85;
        const step = 0.424; // 30 cm diagonal pitch!
        ctx.beginPath();
        for (let c = -20; c <= 20; c += step) {
          const pA = worldToScreen(r.x0, r.z0 + c);
          const pB = worldToScreen(r.x1, r.z0 + c + (r.x1 - r.x0));
          ctx.moveTo(pA.x, pA.y); ctx.lineTo(pB.x, pB.y);
          const pC = worldToScreen(r.x0, r.z1 + c);
          const pD = worldToScreen(r.x1, r.z1 + c - (r.x1 - r.x0));
          ctx.moveTo(pC.x, pC.y); ctx.lineTo(pD.x, pD.y);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 6. Architectural Staircase Treads + UP/DN Direction Arrow
    if (plan.stair) {
      const st = plan.stair;
      const s0 = worldToScreen(st.x0, st.z0);
      const s1 = worldToScreen(st.x1, st.z1);
      ctx.save();
      ctx.strokeStyle = paperTheme ? '#475569' : '#93c5fd';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(s0.x, s0.y, s1.x - s0.x, s1.y - s0.y);
      const steps = 13;
      ctx.beginPath();
      for (let i = 1; i < steps; i++) {
        const sx = s0.x + (i / steps) * (s1.x - s0.x);
        ctx.moveTo(sx, s0.y); ctx.lineTo(sx, s1.y);
      }
      ctx.stroke();
      // Center arrow pointing West (UP to Attic) or East (DN to Main Floor)
      const my = (s0.y + s1.y) / 2;
      ctx.strokeStyle = paperTheme ? '#0f172a' : '#fbbf24';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(s0.x + 8, my); ctx.lineTo(s1.x - 8, my);
      const tipX = st.dir === 'UP' ? s0.x + 8 : s1.x - 8;
      const dir = st.dir === 'UP' ? 1 : -1;
      ctx.moveTo(tipX, my); ctx.lineTo(tipX + dir * 7, my - 5);
      ctx.moveTo(tipX, my); ctx.lineTo(tipX + dir * 7, my + 5);
      ctx.stroke();
      ctx.restore();
    }

    // 7. LiDAR Trees (on Full Lot tab)
    if (plan.trees) {
      for (const t of plan.trees) {
        const c = worldToScreen(t.x, t.z);
        const radPx = t.r * view.scale;
        ctx.save();
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fillStyle = paperTheme ? 'rgba(34, 197, 94, 0.16)' : 'rgba(74, 222, 128, 0.14)';
        ctx.fill();
        ctx.strokeStyle = paperTheme ? '#15803d' : '#4ade80';
        ctx.lineWidth = 1.4;
        ctx.stroke();
        // Trunk dot
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(2.5, 0.14 * view.scale), 0, Math.PI * 2);
        ctx.fillStyle = paperTheme ? '#78350f' : '#d97706';
        ctx.fill();
        ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
        ctx.fillStyle = paperTheme ? '#14532d' : '#bbf7d0';
        ctx.textAlign = 'center';
        ctx.fillText(t.label, c.x, c.y + radPx + 11);
        ctx.restore();
      }
    }

    // 8. Architectural Walls (25 cm exterior bold poche vs 12 cm interior partitions!)
    for (const w of plan.walls) {
      const a = worldToScreen(w.x0, w.z0);
      const b = worldToScreen(w.x1, w.z1);
      ctx.fillStyle = w.kind === 'ext'
        ? (paperTheme ? '#1e293b' : '#e2f1ff')
        : (paperTheme ? '#475569' : '#93c5fd');
      ctx.fillRect(a.x, a.y, Math.max(1.5, b.x - a.x), Math.max(1.5, b.y - a.y));
    }

    // 9. Window Glazing Symbols
    for (const win of plan.windows) {
      const a = win.axis === 'z'
        ? worldToScreen(win.pos - win.thick / 2, win.s0)
        : worldToScreen(win.s0, win.pos - win.thick / 2);
      const b = win.axis === 'z'
        ? worldToScreen(win.pos + win.thick / 2, win.s1)
        : worldToScreen(win.s1, win.pos + win.thick / 2);
      ctx.save();
      ctx.fillStyle = paperTheme ? '#e0f2fe' : '#0c3556';
      ctx.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);
      ctx.strokeStyle = paperTheme ? '#0284c7' : '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(a.x, a.y, b.x - a.x, b.y - a.y);
      // Center glazing pane line
      ctx.beginPath();
      if (win.axis === 'z') {
        const mx = (a.x + b.x) / 2;
        ctx.moveTo(mx, a.y); ctx.lineTo(mx, b.y);
      } else {
        const my = (a.y + b.y) / 2;
        ctx.moveTo(a.x, my); ctx.lineTo(b.x, my);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 10. Door Swing Arcs, Cased Openings & Overhead Garage Track
    for (const d of plan.doors) {
      ctx.save();
      if (d.type === 'opening') {
        const p0 = worldToScreen(d.x0, d.z0);
        const p1 = worldToScreen(d.x1, d.z1);
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = paperTheme ? '#0284c7' : '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
      } else if (d.type === 'overhead') {
        const p0 = worldToScreen(d.x1, d.z0);
        const p1 = worldToScreen(d.x0, d.z1);
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = paperTheme ? '#64748b' : '#94a3b8';
        ctx.lineWidth = 1.25;
        ctx.strokeRect(p0.x, p0.y, p1.x - p0.x, p1.y - p0.y);
      } else if (d.hinge) {
        const h = worldToScreen(d.hinge[0], d.hinge[1]);
        const rPx = d.r * view.scale;
        // Door leaf in open position (a1)
        const leafX = h.x + Math.cos(d.a1) * rPx;
        const leafY = h.y + Math.sin(d.a1) * rPx;
        ctx.strokeStyle = paperTheme ? '#0f172a' : '#fef08a';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(leafX, leafY); ctx.stroke();
        // Quarter-circle swing arc
        ctx.strokeStyle = paperTheme ? 'rgba(15, 23, 42, 0.36)' : 'rgba(254, 240, 138, 0.44)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        const anticlockwise = d.a1 < d.a0;
        ctx.arc(h.x, h.y, rPx, d.a0, d.a1, anticlockwise);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 11. Room Labels (Name + exact W × L + m² area!)
    for (const r of plan.rooms) {
      const wM = r.overrideW || (r.x1 - r.x0);
      const lM = r.z1 - r.z0;
      const area = r.areaOverride !== undefined ? r.areaOverride : (wM * lM);
      const c = worldToScreen((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2);
      const rwPx = (r.x1 - r.x0) * view.scale;
      const rhPx = (r.z1 - r.z0) * view.scale;
      if (rwPx < 24 || rhPx < 18) continue;

      // Clean nudges so room labels never collide with stairs, door arcs, or compact hallway/WC dim pills
      let cy = c.y;
      if (r.id === 'dining') cy = worldToScreen((r.x0 + r.x1) / 2, (r.z0 + HOUSE.stairZ0) / 2).y;
      else if (r.id === 'nhall') cy = worldToScreen((r.x0 + r.x1) / 2, -0.05).y;
      else if (r.id === 'mbath') cy = worldToScreen((r.x0 + r.x1) / 2, -0.25).y;
      else if (r.id === 'shall') cy = worldToScreen((r.x0 + r.x1) / 2, 5.18).y;
      else if (r.id === 'wc') cy = worldToScreen((r.x0 + r.x1) / 2, 6.18).y;
      else if (r.id === 'foyer') cy = worldToScreen((r.x0 + r.x1) / 2, -2.94).y;
      let cx = c.x;
      if (r.id === 'foyer') cx = worldToScreen((r.x0 + r.x1) / 2 + 0.05, -2.94).x;
      else if (r.id === 'deck') cx = worldToScreen((r.x0 + r.x1) / 2 - 0.28, (r.z0 + r.z1) / 2).x;
      else if (r.id === 'attic_main') cx = worldToScreen((r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2 - 0.55).x;

      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const titleSize = r.compact ? Math.min(11, Math.max(8.5, rwPx / 6.5)) : Math.min(13, Math.max(9.5, rwPx / 10));
      ctx.font = `700 ${titleSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.fillStyle = paperTheme ? '#0f172a' : '#f1f5f9';
      ctx.fillText(r.name, cx, cy - (rhPx > 42 ? 8 : 0));

      if (rhPx > 36 && rwPx > 42) {
        ctx.font = `500 ${Math.max(8.5, titleSize - 2)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
        ctx.fillStyle = paperTheme ? '#475569' : '#93c5fd';
        ctx.fillText(`${wM.toFixed(2)}×${lM.toFixed(2)} m · ${area.toFixed(1)} m²`, cx, cy + 7);
      }
      ctx.restore();
    }

    // 12. Primary & Detailed Dimension Chains
    for (const d of plan.dimsPrimary) {
      drawDimensionLine(d.a, d.b, d.offset, d.text, { accent: !!d.accent, small: !!d.small, labelT: d.labelT ?? 0.5 });
    }
    if (showDetailedDims) {
      for (const d of plan.dimsDetailed) {
        drawDimensionLine(d.a, d.b, d.offset, d.text, { accent: !!d.accent, small: !!d.small, labelT: d.labelT ?? 0.5 });
      }
    }

    // 13. Pinned Interactive Measurements + Live Rubber-Band Measurement
    for (const m of bpMeasures[activeTab]) {
      drawDimensionLine([m.a.x, m.a.z], [m.b.x, m.b.z], 0, `${fmtMeters(m.dist)}`, { measure: true });
    }
    if (measureActive && bpPendingA && hoverSnap) {
      const target = applyOrthoConstraint(hoverSnap, bpPendingA);
      const dist = Math.hypot(target.x - bpPendingA.x, target.z - bpPendingA.z);
      drawDimensionLine([bpPendingA.x, bpPendingA.z], [target.x, target.z], 0, `${fmtMeters(dist)}`, { measure: true });
    }

    // 14. Magnetic Snap Crosshair Indicator
    if (measureActive && hoverSnap) {
      const target = applyOrthoConstraint(hoverSnap, bpPendingA);
      const s = worldToScreen(target.x, target.z);
      ctx.save();
      ctx.strokeStyle = target.snapped ? '#fbbf24' : '#38bdf8';
      ctx.lineWidth = 1.8;
      if (target.snapped) {
        // Crisp CAD diamond snap marker!
        ctx.beginPath();
        ctx.moveTo(s.x, s.y - 7); ctx.lineTo(s.x + 7, s.y);
        ctx.lineTo(s.x, s.y + 7); ctx.lineTo(s.x - 7, s.y);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(s.x, s.y, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 15. North Compass Rose & Graphic Scale Bar (top-right inside canvas)
    drawCompassAndScale(W, H);
  }

  function drawCompassAndScale(W, H) {
    const cx = W - 44;
    const cy = 46;
    ctx.save();
    ctx.strokeStyle = paperTheme ? 'rgba(15,23,42,0.45)' : 'rgba(125,211,252,0.55)';
    ctx.fillStyle = paperTheme ? '#0f172a' : '#7dd3fc';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.stroke();
    // North arrow pointing UP (-Z = North)
    ctx.beginPath();
    ctx.moveTo(cx, cy - 13);
    ctx.lineTo(cx - 5, cy + 4);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx + 5, cy + 4);
    ctx.closePath();
    ctx.fill();
    ctx.font = '700 10.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', cx, cy - 22);

    // Metric Scale Bar (1 m, 2 m, or 5 m depending on zoom)
    const barMeters = view.scale > 55 ? 1 : (view.scale > 22 ? 2 : 5);
    const barPx = barMeters * view.scale;
    const bx = W - 26 - barPx;
    const by = 84;
    ctx.strokeStyle = paperTheme ? '#334155' : '#93c5fd';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by); ctx.lineTo(bx + barPx, by); ctx.lineTo(bx + barPx, by - 4);
    ctx.stroke();
    ctx.font = '600 10px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillStyle = paperTheme ? '#334155' : '#cbd5e1';
    ctx.fillText(`${barMeters}.0 m`, bx + barPx / 2, by + 12);
    ctx.restore();
  }

  function updateBlueprintReadout() {
    const plan = plans[activeTab];
    footerEl.innerHTML = `<strong>${plan.title}</strong><br/>${plan.summary}`;

    const list = bpMeasures[activeTab];
    btnBpClear.style.display = (list.length > 0 || bpPendingA) ? 'inline-block' : 'none';

    if (!measureActive && list.length === 0) {
      readoutEl.classList.remove('visible');
      return;
    }
    readoutEl.classList.add('visible');
    if (measureActive && bpPendingA && hoverSnap) {
      const target = applyOrthoConstraint(hoverSnap, bpPendingA);
      const dx = Math.abs(target.x - bpPendingA.x);
      const dz = Math.abs(target.z - bpPendingA.z);
      const dist = Math.hypot(dx, dz);
      readoutEl.innerHTML = `Avstånd: <span style="font-size:13px;">${fmtMeters(dist)}</span> (${(dist * 100).toFixed(1)} cm)<br/><span style="opacity:0.85;font-weight:500;">ΔX ${dx.toFixed(2)} m · ΔZ ${dz.toFixed(2)} m · Fäste: ${target.kind} · Håll Shift för rätvinklig</span>`;
    } else if (measureActive && !bpPendingA) {
      const snapTxt = hoverSnap ? `Fäste: ${hoverSnap.kind} (${hoverSnap.x.toFixed(2)}, ${hoverSnap.z.toFixed(2)})` : 'Klicka två valfria hörn, väggar eller punkter';
      readoutEl.innerHTML = `Mätverktyg aktivt · Klicka punkt A<br/><span style="opacity:0.85;font-weight:500;">${snapTxt}</span>`;
    } else if (list.length > 0) {
      const last = list[list.length - 1];
      readoutEl.innerHTML = `Fästa mått (${list.length}): Senaste = ${fmtMeters(last.dist)} (${(last.dist * 100).toFixed(1)} cm)<br/><span style="opacity:0.85;font-weight:500;">ΔX ${last.dx.toFixed(2)} m · ΔZ ${last.dz.toFixed(2)} m</span>`;
    }
  }

  // ==================== 5. 3D INTERACTIVE MEASURE TOOL ====================
  function raycast3DPoint(clientX, clientY) {
    const rect = renderer.domElement.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    raycaster.far = 250;
    const hits = raycaster.intersectObject(houseRoot, true);
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (!h.object.visible) continue;
      // Verify all ancestors are visible
      let vis = true;
      let p = h.object.parent;
      while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
      if (!vis) continue;

      const pt = h.point.clone();
      // Magnetic snap to nearest architectural corner within 16 cm!
      let bestSnap = null;
      let bestD = 0.16;
      for (let s = 0; s < snaps3D.length; s++) {
        const d = pt.distanceTo(snaps3D[s]);
        if (d < bestD) { bestD = d; bestSnap = snaps3D[s]; }
      }
      return bestSnap ? bestSnap.clone() : pt;
    }
    return null;
  }

  function add3DMeasurement(ptA, ptB) {
    const a = ptA.clone();
    const b = ptB.clone();
    const dx = Math.abs(b.x - a.x);
    const dy = Math.abs(b.y - a.y);
    const dz = Math.abs(b.z - a.z);
    const dist = a.distanceTo(b);

    const g = new THREE.Group();
    const lineMat = new THREE.LineBasicMaterial({ color: 0xfbbf24, depthTest: false, transparent: true, opacity: 0.96 });
    const lineGeo = new THREE.BufferGeometry().setFromPoints([a, b]);
    const line = new THREE.Line(lineGeo, lineMat);
    line.renderOrder = 998;
    g.add(line);

    const sphGeo = new THREE.SphereGeometry(0.045, 12, 10);
    const sphMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthTest: false });
    [a, b].forEach((pt) => {
      const sp = new THREE.Mesh(sphGeo, sphMat);
      sp.position.copy(pt);
      sp.renderOrder = 999;
      g.add(sp);
    });
    m3dGroup.add(g);

    const badge = document.createElement('div');
    badge.className = 'm3d-badge';
    badge.innerHTML = `${fmtMeters(dist)}<span class="sub">ΔX ${dx.toFixed(2)} · ΔZ ${dz.toFixed(2)}${dy > 0.04 ? ` · ΔY ${dy.toFixed(2)}` : ''}</span>`;
    labelLayer.appendChild(badge);

    const entry = { a, b, mid: a.clone().add(b).multiplyScalar(0.5), dist, dx, dy, dz, group: g, badgeEl: badge };
    m3dPinned.push(entry);
    update3DBarStatus();
    return entry;
  }

  function clear3DMeasures() {
    while (m3dPinned.length > 0) {
      const item = m3dPinned.pop();
      m3dGroup.remove(item.group);
      item.badgeEl.remove();
    }
    m3dPendingA = null;
    m3dPreviewLine.visible = false;
    m3dPreviewBadge.style.display = 'none';
    update3DBarStatus();
  }

  function undoLastMeasure() {
    if (bpActive) {
      if (bpPendingA) { bpPendingA = null; }
      else { bpMeasures[activeTab].pop(); }
      updateBlueprintReadout();
      renderBlueprint();
    } else {
      if (m3dPendingA) {
        m3dPendingA = null;
        m3dPreviewLine.visible = false;
        m3dPreviewBadge.style.display = 'none';
      } else if (m3dPinned.length > 0) {
        const item = m3dPinned.pop();
        m3dGroup.remove(item.group);
        item.badgeEl.remove();
      }
      update3DBarStatus();
    }
  }

  function update3DBarStatus() {
    bar3d.classList.toggle('visible', !bpActive && (measureActive || m3dPinned.length > 0));
    if (!measureActive && m3dPinned.length > 0) {
      const last = m3dPinned[m3dPinned.length - 1];
      m3dStatus.textContent = `${m3dPinned.length} fästa · Senaste: ${fmtMeters(last.dist)}`;
    } else if (m3dPendingA) {
      m3dStatus.textContent = 'Klicka punkt B för att slutföra (Esc avbryter)';
    } else if (m3dPinned.length > 0) {
      const last = m3dPinned[m3dPinned.length - 1];
      m3dStatus.textContent = `Senaste: ${fmtMeters(last.dist)} (${(last.dist * 100).toFixed(1)} cm) · Klicka nästa punkt A`;
    } else {
      m3dStatus.textContent = 'Klicka punkt A på valfri vägg, golv eller hörn';
    }
  }

  // Project 3D measurement badges every frame
  function update3DOverlay() {
    const show3D = !bpActive;
    m3dGroup.visible = show3D;
    if (!show3D) {
      m3dPreviewBadge.style.display = 'none';
      for (const m of m3dPinned) m.badgeEl.style.display = 'none';
      return;
    }
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const m of m3dPinned) {
      projVec.copy(m.mid).project(camera);
      if (projVec.z > 1) {
        m.badgeEl.style.display = 'none';
      } else {
        m.badgeEl.style.display = 'block';
        m.badgeEl.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`;
        m.badgeEl.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
      }
    }
    if (measureActive && m3dPendingA && m3dHoverPt) {
      const mid = m3dPendingA.clone().add(m3dHoverPt).multiplyScalar(0.5);
      projVec.copy(mid).project(camera);
      if (projVec.z <= 1) {
        const dx = Math.abs(m3dHoverPt.x - m3dPendingA.x);
        const dy = Math.abs(m3dHoverPt.y - m3dPendingA.y);
        const dz = Math.abs(m3dHoverPt.z - m3dPendingA.z);
        const dist = m3dPendingA.distanceTo(m3dHoverPt);
        m3dPreviewBadge.innerHTML = `${fmtMeters(dist)}<span class="sub">ΔX ${dx.toFixed(2)} · ΔZ ${dz.toFixed(2)}${dy > 0.04 ? ` · ΔY ${dy.toFixed(2)}` : ''}</span>`;
        m3dPreviewBadge.style.display = 'block';
        m3dPreviewBadge.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`;
        m3dPreviewBadge.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
      } else {
        m3dPreviewBadge.style.display = 'none';
      }
    } else {
      m3dPreviewBadge.style.display = 'none';
    }
  }

  // ==================== 6. MODE TOGGLES & EVENT WIRING ====================
  function setBlueprintMode(on, tab = null) {
    const next = !!on;
    if (tab && plans[tab]) activeTab = tab;
    bpActive = next;
    overlay.classList.toggle('visible', bpActive);
    overlay.querySelectorAll('[data-bptab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.bptab === activeTab);
    });
    if (bpActive) {
      resizeCanvas();
      fitActivePlan();
      updateBlueprintReadout();
      renderBlueprint();
    } else {
      bpPendingA = null;
    }
    update3DBarStatus();
    onBlueprintToggle(bpActive);
  }

  function setBlueprintTab(tab) {
    if (!plans[tab]) return;
    activeTab = tab;
    bpPendingA = null;
    overlay.querySelectorAll('[data-bptab]').forEach((b) => {
      b.classList.toggle('active', b.dataset.bptab === activeTab);
    });
    if (bpActive) {
      fitActivePlan();
      updateBlueprintReadout();
      renderBlueprint();
    }
  }

  function setDetailedDims(on) {
    showDetailedDims = !!on;
    btnDims.classList.toggle('active', showDetailedDims);
    btnDims.textContent = showDetailedDims ? 'Vägg- & öppningsmått: PÅ' : 'Vägg- & öppningsmått: AV';
    if (bpActive) renderBlueprint();
  }

  function setMeasureMode(on) {
    measureActive = !!on;
    btnBpMeasure.classList.toggle('measure-on', measureActive);
    btnBpMeasure.textContent = measureActive ? 'Mäter (M · Esc)' : 'Mät (M)';
    canvas.classList.toggle('measuring', measureActive);
    renderer.domElement.style.cursor = measureActive ? 'crosshair' : '';
    if (!measureActive) {
      bpPendingA = null;
      m3dPendingA = null;
      m3dHoverSphere.visible = false;
      m3dPreviewLine.visible = false;
      m3dPreviewBadge.style.display = 'none';
    }
    updateBlueprintReadout();
    update3DBarStatus();
    if (bpActive) renderBlueprint();
    onMeasureToggle(measureActive);
  }

  // Blueprint UI buttons
  overlay.querySelectorAll('[data-bptab]').forEach((b) => {
    b.addEventListener('click', () => setBlueprintTab(b.dataset.bptab));
  });
  btnDims.addEventListener('click', () => setDetailedDims(!showDetailedDims));
  btnTheme.addEventListener('click', () => {
    paperTheme = !paperTheme;
    overlay.classList.toggle('paper', paperTheme);
    btnTheme.textContent = paperTheme ? 'Tema: Ritpapper' : 'Tema: Blåkopia';
    renderBlueprint();
  });
  btnFit.addEventListener('click', () => { fitActivePlan(); renderBlueprint(); });
  btnZoomIn.addEventListener('click', () => {
    const rect = canvas.getBoundingClientRect();
    zoomAroundScreenPoint(rect.width / 2, rect.height / 2, 1.32);
  });
  btnZoomOut.addEventListener('click', () => {
    const rect = canvas.getBoundingClientRect();
    zoomAroundScreenPoint(rect.width / 2, rect.height / 2, 1 / 1.32);
  });
  btnBpMeasure.addEventListener('click', () => setMeasureMode(!measureActive));
  btnBpClear.addEventListener('click', () => {
    bpMeasures[activeTab] = [];
    bpPendingA = null;
    updateBlueprintReadout();
    renderBlueprint();
  });
  btnBpExit.addEventListener('click', () => setBlueprintMode(false));

  // 3D Measure bar buttons
  bar3d.querySelector('#m3d-btn-undo').addEventListener('click', undoLastMeasure);
  bar3d.querySelector('#m3d-btn-clear').addEventListener('click', clear3DMeasures);
  bar3d.querySelector('#m3d-btn-done').addEventListener('click', () => setMeasureMode(false));

  // Blueprint 2D Pointer / Multi-Touch Pinch-Zoom / Wheel / Double-Click Handlers
  let bpDownPos = null;
  const activePointers = new Map(); // pointerId -> { x, y } in canvas CSS px
  let pinchState = null;            // { dist, midX, midY }
  let pinchJustEnded = false;

  function getTwoPointerMetrics() {
    const pts = Array.from(activePointers.values());
    if (pts.length < 2) return null;
    const [a, b] = pts;
    return {
      dist: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
      midX: (a.x + b.x) / 2,
      midY: (a.y + b.y) / 2,
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    activePointers.set(e.pointerId, { x: sx, y: sy });
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}

    // Two-finger pinch-to-zoom + simultaneous two-finger pan (works in both normal & measure modes!)
    if (activePointers.size === 2) {
      isPanning = false;
      bpDownPos = null;
      pinchJustEnded = true;
      canvas.classList.remove('dragging');
      pinchState = getTwoPointerMetrics();
      return;
    }

    if (activePointers.size > 2) return;

    bpDownPos = { x: sx, y: sy, button: e.button, pointerId: e.pointerId };
    // Right-drag, middle-drag, or left-drag when NOT measuring pans cleanly
    if (e.button === 1 || e.button === 2 || (e.button === 0 && !measureActive)) {
      isPanning = true;
      canvas.classList.add('dragging');
      panStart = { x: sx, y: sy, camX: view.camX, camZ: view.camZ };
    }
  });

  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  // Prevent mobile browsers (especially iOS Safari) from hijacking pinch-zoom or rubber-band scroll
  canvas.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
  ['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
    canvas.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;

    if (activePointers.has(e.pointerId)) {
      activePointers.set(e.pointerId, { x: sx, y: sy });
    }

    // Active 2-finger pinch-to-zoom & pan
    if (activePointers.size >= 2) {
      const m = getTwoPointerMetrics();
      if (m && pinchState) {
        const beforeWorld = screenToWorld(pinchState.midX, pinchState.midY);
        const factor = m.dist / pinchState.dist;
        view.scale = Math.max(5, Math.min(360, view.scale * factor));
        // Keep the exact world point that was under the previous midpoint anchored under the new midpoint!
        view.camX = beforeWorld.x - (m.midX - rect.width / 2) / view.scale;
        view.camZ = beforeWorld.z - (m.midY - rect.height / 2) / view.scale;
        pinchState = m;
        renderBlueprint();
      }
      return;
    }

    if (isPanning) {
      view.camX = panStart.camX - (sx - panStart.x) / view.scale;
      view.camZ = panStart.camZ - (sy - panStart.y) / view.scale;
      renderBlueprint();
      return;
    }
    hoverWorld = screenToWorld(sx, sy);
    hoverSnap = snapBlueprintPoint(hoverWorld.x, hoverWorld.z);
    // Find hovered room for highlight / jump-to-3D
    const plan = plans[activeTab];
    hoverRoom = plan.rooms.find((r) =>
      hoverWorld.x >= r.x0 && hoverWorld.x <= r.x1 && hoverWorld.z >= r.z0 && hoverWorld.z <= r.z1
    ) || null;
    if (measureActive) updateBlueprintReadout();
    renderBlueprint();
  });

  function handleBlueprintPointerEnd(e) {
    const wasTracked = activePointers.delete(e.pointerId);
    if (wasTracked) {
      try { if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId); } catch (_) {}
    }

    // Transitioning from 2 fingers -> 1 finger: seamlessly re-anchor pan without jumping
    if (activePointers.size === 1 && pinchState) {
      pinchState = null;
      if (!measureActive) {
        const remaining = Array.from(activePointers.values())[0];
        isPanning = true;
        canvas.classList.add('dragging');
        panStart = { x: remaining.x, y: remaining.y, camX: view.camX, camZ: view.camZ };
      }
      return;
    }

    if (activePointers.size === 0) {
      pinchState = null;
      if (isPanning) {
        isPanning = false;
        canvas.classList.remove('dragging');
      }
      if (pinchJustEnded) {
        pinchJustEnded = false;
        bpDownPos = null;
        return;
      }
    }

    if (!bpActive || !measureActive || !bpDownPos || bpDownPos.pointerId !== e.pointerId || e.button !== 0) return;
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const moved = Math.hypot(sx - bpDownPos.x, sy - bpDownPos.y);
    bpDownPos = null;
    if (moved > 8) return;

    const w = screenToWorld(sx, sy);
    const snap = snapBlueprintPoint(w.x, w.z);
    if (!bpPendingA) {
      bpPendingA = snap;
    } else {
      const b = applyOrthoConstraint(snap, bpPendingA);
      const dx = Math.abs(b.x - bpPendingA.x);
      const dz = Math.abs(b.z - bpPendingA.z);
      const dist = Math.hypot(dx, dz);
      if (dist > 0.01) {
        bpMeasures[activeTab].push({ a: bpPendingA, b, dist, dx, dz });
      }
      bpPendingA = null;
    }
    updateBlueprintReadout();
    renderBlueprint();
  }

  window.addEventListener('pointerup', handleBlueprintPointerEnd);
  window.addEventListener('pointercancel', handleBlueprintPointerEnd);

  canvas.addEventListener('dblclick', (e) => {
    if (!bpActive || measureActive) return;
    const rect = canvas.getBoundingClientRect();
    const w = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
    const r = plans[activeTab].rooms.find((rm) => w.x >= rm.x0 && w.x <= rm.x1 && w.z >= rm.z0 && w.z <= rm.z1);
    if (r && r.preset) {
      setBlueprintMode(false);
      onJumpToRoom(r.preset);
    }
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    zoomAroundScreenPoint(sx, sy, factor);
  }, { passive: false });

  // 3D Canvas Pointer Handlers for 3D Measure Tool
  let m3dDownPos = null;
  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (bpActive || !measureActive || e.button !== 0) return;
    m3dDownPos = { x: e.clientX, y: e.clientY };
  });

  renderer.domElement.addEventListener('pointermove', (e) => {
    if (bpActive || !measureActive) {
      m3dHoverSphere.visible = false;
      m3dPreviewLine.visible = false;
      return;
    }
    const pt = raycast3DPoint(e.clientX, e.clientY);
    m3dHoverPt = pt;
    if (pt) {
      m3dHoverSphere.position.copy(pt);
      m3dHoverSphere.visible = true;
      if (m3dPendingA) {
        const posAttr = m3dPreviewLine.geometry.attributes.position;
        posAttr.setXYZ(0, m3dPendingA.x, m3dPendingA.y, m3dPendingA.z);
        posAttr.setXYZ(1, pt.x, pt.y, pt.z);
        posAttr.needsUpdate = true;
        m3dPreviewLine.visible = true;
      } else {
        m3dPreviewLine.visible = false;
      }
    } else {
      m3dHoverSphere.visible = false;
      m3dPreviewLine.visible = false;
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (bpActive || !measureActive || !m3dDownPos || e.target !== renderer.domElement || e.button !== 0) return;
    const moved = Math.hypot(e.clientX - m3dDownPos.x, e.clientY - m3dDownPos.y);
    m3dDownPos = null;
    if (moved > 5) return; // User was orbiting camera, not placing a point!

    const pt = raycast3DPoint(e.clientX, e.clientY);
    if (!pt) return;
    if (!m3dPendingA) {
      m3dPendingA = pt;
      update3DBarStatus();
    } else {
      if (m3dPendingA.distanceTo(pt) > 0.01) {
        add3DMeasurement(m3dPendingA, pt);
      }
      m3dPendingA = null;
      m3dPreviewLine.visible = false;
      m3dPreviewBadge.style.display = 'none';
      update3DBarStatus();
    }
  });

  // Keyboard shortcuts (B = Blueprint, M = Measure, Shift = ortho, Esc = cancel)
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    if (e.key === 'Shift') { shiftDown = true; if (bpActive && measureActive) renderBlueprint(); }
    const k = e.key.toLowerCase();
    if (k === 'b') {
      setBlueprintMode(!bpActive);
    } else if (k === 'm') {
      setMeasureMode(!measureActive);
    } else if (e.key === 'Escape') {
      if (bpActive && bpPendingA) { bpPendingA = null; updateBlueprintReadout(); renderBlueprint(); }
      else if (!bpActive && m3dPendingA) { m3dPendingA = null; m3dPreviewLine.visible = false; update3DBarStatus(); }
      else if (measureActive) setMeasureMode(false);
      else if (bpActive) setBlueprintMode(false);
    } else if ((e.ctrlKey || e.metaKey) && k === 'z') {
      if (measureActive || bpActive) undoLastMeasure();
    }
  });
  window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') { shiftDown = false; if (bpActive && measureActive) renderBlueprint(); }
  });
  window.addEventListener('resize', () => {
    if (bpActive) { resizeCanvas(); renderBlueprint(); }
  });

  return {
    get blueprintActive() { return bpActive; },
    get measureActive() { return measureActive; },
    setBlueprintMode,
    setBlueprintTab,
    setDetailedDims,
    setMeasureMode,
    setPaperTheme(v) {
      paperTheme = !!v;
      overlay.classList.toggle('paper', paperTheme);
      btnTheme.textContent = paperTheme ? 'Tema: Ritpapper' : 'Tema: Blåkopia';
      if (bpActive) renderBlueprint();
    },
    addBlueprintMeasure(ax, az, bx, bz, tab = activeTab) {
      if (!plans[tab]) return null;
      const dx = Math.abs(bx - ax);
      const dz = Math.abs(bz - az);
      const dist = Math.hypot(dx, dz);
      const rec = { a: { x: ax, z: az }, b: { x: bx, z: bz }, dist, dx, dz };
      bpMeasures[tab].push(rec);
      if (bpActive && tab === activeTab) { updateBlueprintReadout(); renderBlueprint(); }
      return rec;
    },
    add3DMeasure(aArr, bArr) {
      const rec = add3DMeasurement(new THREE.Vector3(...aArr), new THREE.Vector3(...bArr));
      return { dist: rec.dist, dx: rec.dx, dy: rec.dy, dz: rec.dz };
    },
    clearAllMeasures() {
      bpMeasures.main = []; bpMeasures.attic = []; bpMeasures.lot = [];
      bpPendingA = null;
      clear3DMeasures();
      if (bpActive) { updateBlueprintReadout(); renderBlueprint(); }
    },
    getState() {
      return {
        blueprintActive: bpActive,
        measureActive,
        activeTab,
        showDetailedDims,
        paperTheme,
        scale: +view.scale.toFixed(2),
        camX: +view.camX.toFixed(2),
        camZ: +view.camZ.toFixed(2),
        bpMeasureCount: bpMeasures[activeTab].length,
        bpMeasures: bpMeasures[activeTab].map((m) => ({ dist: +m.dist.toFixed(3), dx: +m.dx.toFixed(3), dz: +m.dz.toFixed(3) })),
        m3dCount: m3dPinned.length,
        m3dMeasures: m3dPinned.map((m) => ({ dist: +m.dist.toFixed(3), dx: +m.dx.toFixed(3), dy: +m.dy.toFixed(3), dz: +m.dz.toFixed(3) })),
      };
    },
    update3DOverlay,
  };
}
