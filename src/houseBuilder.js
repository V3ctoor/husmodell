import * as THREE from 'three';
import { buildRoomScene, ROOM } from './roomBuilder.js';
import { buildMainFloorScene, HOUSE } from './mainFloorBuilder.js';
import { buildNorthWingScene, NORTH } from './northWingBuilder.js';
import { buildExteriorRoofAndGarage, EXTERIOR } from './exteriorRoofAndGarageBuilder.js';
import { buildGardenScene, GARDEN, getLotGroundY } from './gardenBuilder.js';

export { ROOM, HOUSE, NORTH, EXTERIOR, GARDEN, getLotGroundY };

export function buildHouseScene({ includeLights = true, exteriorRoofVisible = true } = {}) {
  const root = new THREE.Group();
  root.name = 'Nordic_Villa45_Complete_Property_Model';

  // 1. Ground / Main Floor wrapper (South Wing + North Wing + Attached Garage & Carport)
  const mainFloorWrapper = new THREE.Group();
  mainFloorWrapper.name = 'Main_Floor_Complete';
  root.add(mainFloorWrapper);

  const mainFloor = buildMainFloorScene({ includeLights });
  mainFloorWrapper.add(mainFloor.root);

  const northWing = buildNorthWingScene({ includeLights });
  mainFloorWrapper.add(northWing.root);

  // 2. Upper Attic Loft Bedroom (IMG_0364.MP4) positioned directly above ridge (X=-0.15) at Y = HOUSE.loftY (2.66m)
  // Aligned in Z so local notch (3.55..4.65) matches Main Floor stairwell (HOUSE.stairZ0=3.04 .. HOUSE.stairZ1=4.14)!
  const atticOffsetX = -0.15;
  const atticOffsetZ = HOUSE.stairZ1 - ROOM.length; // 4.14 - 4.65 = -0.51
  const attic = buildRoomScene({ includeLights, doorOpenAngle: 1.40 });
  attic.root.name = 'Attic_Loft_Floor';
  attic.root.position.set(atticOffsetX, HOUSE.loftY, atticOffsetZ);
  root.add(attic.root);

  // 3. Exterior Yellow Siding Facades, Full Black Tile Gable Roof + Solar Panels, Front Porch #45, Garage & Carport (IMG_0368.MP4)
  const exterior = buildExteriorRoofAndGarage({ includeLights });
  root.add(exterior.root);

  // Ensure interior Attic roof slabs don't overlap when full exterior tile roof is active
  exterior.fullRoofGroup.visible = exteriorRoofVisible;
  exterior.garageRoofGroup.visible = exteriorRoofVisible;
  if (exteriorRoofVisible) {
    attic.refs.cutaway.roofWest.visible = false;
    attic.refs.cutaway.roofEast.visible = false;
  }

  // 4. Complete Calibrated 645 m2 Garden, Stepped Deck, Greenhouse, Hedges, Trees & Scale Vehicles (IMG_0368.MP4)
  const garden = buildGardenScene();
  root.add(garden.root);

  return {
    root,
    attic,
    mainFloor,
    northWing,
    exterior,
    garden,
    refs: {
      atticGroup: attic.root,
      mainFloorGroup: mainFloorWrapper,
      exteriorGroup: exterior.root,
      fullRoofGroup: exterior.fullRoofGroup,
      garageRoofGroup: exterior.garageRoofGroup,
      garageGroup: exterior.garageGroup,
      carportGroup: exterior.carportGroup,
      porchGroup: exterior.porchGroup,
      gardenGroup: garden.root,
      atticCutaway: attic.refs.cutaway,
      exteriorWalls: {
        south: [mainFloor.refs.wallsExterior.south, exterior.exteriorFacades.south],
        north: [northWing.refs.wallsExterior.north, exterior.exteriorFacades.north],
        east: [mainFloor.refs.wallsExterior.east, northWing.refs.wallsExterior.east, exterior.exteriorFacades.east],
        west: [mainFloor.refs.wallsExterior.west, northWing.refs.wallsExterior.west, exterior.exteriorFacades.west],
        sunroomGlass: northWing.refs.wallsExterior.sunroomGlass,
      },
      mainCeilingGroups: [mainFloor.refs.ceilingGroup, northWing.refs.ceilingGroup],
      stairGroup: mainFloor.stairGroup,
      furnGroups: [attic.furnGroup, mainFloor.furnGroup, northWing.furnGroup],
      clutterItems: [
        ...attic.refs.clutterItems,
        ...mainFloor.refs.clutterItems,
        ...northWing.refs.clutterItems,
      ],
      fanBlades: attic.refs.fanBlades,
      atticLamps: attic.refs.lamps,
      doors: [
        ...(attic.refs.doors || []).map((d) => ({
          ...d,
          center: [
            d.center[0] + atticOffsetX,
            d.center[1] + (d.yOffsetParent ? HOUSE.loftY : 0),
            d.center[2] + atticOffsetZ,
          ],
        })),
        ...(mainFloor.refs.doors || []),
        ...(northWing.refs.doors || []),
        ...(exterior.doors || []),
      ],
    },
    lights: {
      attic: attic.lights,
      main: { ...mainFloor.lights, ...northWing.lights, ...exterior.lights },
    },
    metadata: {
      houseNumber: 45,
      floors: 2,
      calibrationReferences: [
        'Benders 2-wave concrete roof tiles (300 mm cover width)',
        'Portrait solar panels (1.134 m x 1.722 m)',
        'IKEA MALM 6-drawer wide chest (1.60 m x 0.48 m x 0.78 m)',
        'Hyundai IONIQ 6 (4.855 m x 1.880 m x 1.495 m)',
        'Citroen C3 (3.996 m x 1.749 m x 1.490 m)',
        'Swedish interior door module M9x21 (0.90 m x 2.10 m)',
      ],
      mainHouseExteriorMeters: {
        width: +(EXTERIOR.xHouseE - EXTERIOR.xHouseW).toFixed(2),
        length: +(EXTERIOR.zHouseS - EXTERIOR.zHouseN).toFixed(2),
        eaveHeight: EXTERIOR.eaveY,
        ridgeHeight: EXTERIOR.ridgeY,
      },
      garageExteriorMeters: {
        width: +(EXTERIOR.xGarE - EXTERIOR.xGarW).toFixed(2),
        depth: +(EXTERIOR.zGarS - EXTERIOR.zGarN).toFixed(2),
      },
      propertyLotMeters: {
        width: +(GARDEN.xEast - GARDEN.xWest).toFixed(2),
        length: +(GARDEN.zSouth - GARDEN.zNorth).toFixed(2),
        areaSqM: +((GARDEN.xEast - GARDEN.xWest) * (GARDEN.zSouth - GARDEN.zNorth)).toFixed(1),
      },
      totalIndoorWithGarageSqM: 186.4,
    },
  };
}
