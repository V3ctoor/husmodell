import * as THREE from 'three';

// Deterministic PRNG for reproducible grass placement, leaf scatter & distant treeline
function gfxRand(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampByte(v) {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}

// ==================== 1. PROCEDURAL PBR BUMP MAPS, ANISOTROPY & CLEARCOAT UPGRADE ====================
// Derives crisp grayscale height bump maps from existing DataTextures (zero extra network/file assets!)
function createHeightBumpFromColorTex(srcTex, contrast = 1.6) {
  if (!srcTex || !srcTex.image || !srcTex.image.data) return null;
  const { width, height, data } = srcTex.image;
  const out = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const o = i * 4;
    const lum = 0.299 * data[o] + 0.587 * data[o + 1] + 0.114 * data[o + 2];
    const h = clampByte(128 + (lum - 128) * contrast);
    out[o] = h;
    out[o + 1] = h;
    out[o + 2] = h;
    out[o + 3] = 255;
  }
  const bump = new THREE.DataTexture(out, width, height, THREE.RGBAFormat);
  bump.wrapS = srcTex.wrapS;
  bump.wrapT = srcTex.wrapT;
  bump.repeat.copy(srcTex.repeat);
  bump.colorSpace = THREE.NoColorSpace;
  bump.generateMipmaps = true;
  bump.minFilter = THREE.LinearMipmapLinearFilter;
  bump.magFilter = THREE.LinearFilter;
  bump.flipY = srcTex.flipY;
  bump.needsUpdate = true;
  return bump;
}

const MATERIAL_PBR_PROFILES = {
  Swedish_YellowSiding:       { bumpScale: 0.032, contrast: 2.0, roughness: 0.74, envMapIntensity: 0.65 },
  Black_ConcreteRoofTiles:    { bumpScale: 0.048, contrast: 2.2, roughness: 0.42, metalness: 0.12, envMapIntensity: 1.20 },
  Garage_BlackMetalRoof:      { bumpScale: 0.028, contrast: 2.0, roughness: 0.34, metalness: 0.45, envMapIntensity: 1.35 },
  Solar_MonocrystallinePanel: { bumpScale: 0.008, contrast: 1.4, roughness: 0.12, metalness: 0.48, envMapIntensity: 1.65 },
  Sunroom_RedBrickWall:       { bumpScale: 0.036, contrast: 2.1, roughness: 0.84, envMapIntensity: 0.55 },
  Outdoor_WoodenDeck:         { bumpScale: 0.024, contrast: 1.8, roughness: 0.54, envMapIntensity: 0.88 },
  Deck_WeatheredStepsNS:      { bumpScale: 0.024, contrast: 1.8, roughness: 0.54, envMapIntensity: 0.88 },
  Deck_WeatheredStepsEW:      { bumpScale: 0.024, contrast: 1.8, roughness: 0.54, envMapIntensity: 0.88 },
  Driveway_Asphalt:           { bumpScale: 0.020, contrast: 1.7, roughness: 0.70, envMapIntensity: 0.70 },
  Porch_MossyStonePavers:     { bumpScale: 0.028, contrast: 1.9, roughness: 0.74, envMapIntensity: 0.65 },
  Garden_ConcretePavers:      { bumpScale: 0.024, contrast: 1.8, roughness: 0.78, envMapIntensity: 0.58 },
  Carport_ConcretePavers:     { bumpScale: 0.024, contrast: 1.8, roughness: 0.78, envMapIntensity: 0.58 },
  Hedge_TrimmedThuja:         { bumpScale: 0.052, contrast: 2.0, roughness: 0.96, envMapIntensity: 0.45 },
  Hedge_FrontBarberry:        { bumpScale: 0.044, contrast: 1.9, roughness: 0.94, envMapIntensity: 0.48 },
  Garden_LawnGrass:           { bumpScale: 0.022, contrast: 1.5, roughness: 0.94, envMapIntensity: 0.45 },
  North_OakParquet:           { bumpScale: 0.010, contrast: 1.4, roughness: 0.38, envMapIntensity: 0.82 },
  MainFloor_OakParquet:       { bumpScale: 0.010, contrast: 1.4, roughness: 0.38, envMapIntensity: 0.82 },
  Porch_WeatheredCedarDeck:   { bumpScale: 0.016, contrast: 1.6, roughness: 0.66, envMapIntensity: 0.65 },
  Porch_OiledMahoganySteps:   { bumpScale: 0.014, contrast: 1.5, roughness: 0.44, envMapIntensity: 0.92 },
  MainBath_WhiteTile:         { bumpScale: 0.010, contrast: 1.5, roughness: 0.16, envMapIntensity: 0.95 },
  Kitchen_DarkSlate:          { bumpScale: 0.012, contrast: 1.5, roughness: 0.36, envMapIntensity: 0.88 },
  Foyer_BeigeDiagonalTile:    { bumpScale: 0.012, contrast: 1.6, roughness: 0.28, envMapIntensity: 0.90 },
  Sunroom_TerracottaTile:     { bumpScale: 0.016, contrast: 1.6, roughness: 0.48, envMapIntensity: 0.75 },
  Car_TintedGlass:            { roughness: 0.05, metalness: 0.35, envMapIntensity: 1.75 },
  Exterior_ReflectiveWindowGlass: { roughness: 0.05, metalness: 0.34, envMapIntensity: 1.55 },
  Exterior_VeluxGlass:        { roughness: 0.06, metalness: 0.50, envMapIntensity: 1.65 },
  Glass_Clear:                { roughness: 0.05, metalness: 0.16, envMapIntensity: 1.35 },
  WindowView_East:            { roughness: 0.05, metalness: 0.16, envMapIntensity: 1.35 },
  WindowView_West:            { roughness: 0.05, metalness: 0.16, envMapIntensity: 1.35 },
  North_ViewEast:             { roughness: 0.05, metalness: 0.16, envMapIntensity: 1.35 },
  North_ViewWest:             { roughness: 0.05, metalness: 0.16, envMapIntensity: 1.35 },
  Skylight_DaylightGlass:     { roughness: 0.05, metalness: 0.16, envMapIntensity: 1.40 },
  Greenhouse_Polycarbonate:   { roughness: 0.18, envMapIntensity: 1.15 },
  Car_SilverHubcap:           { roughness: 0.22, metalness: 0.84, envMapIntensity: 1.35 },
  Garage_Chrome:              { roughness: 0.20, metalness: 0.88, envMapIntensity: 1.35 },
  StreetLamp_Galvanized:      { roughness: 0.32, metalness: 0.78, envMapIntensity: 1.25 },
  Exterior_BlackMetal:        { roughness: 0.34, metalness: 0.68, envMapIntensity: 1.15 },
};

const CLEARCOAT_CAR_MATS = {
  Hyundai_CrimsonRed: { clearcoat: 1.0, clearcoatRoughness: 0.07, roughness: 0.20, metalness: 0.58, envMapIntensity: 1.55 },
  Citroen_PolarWhite: { clearcoat: 1.0, clearcoatRoughness: 0.08, roughness: 0.22, metalness: 0.18, envMapIntensity: 1.35 },
};

export function enhanceSceneMaterials(root, renderer) {
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const bumpCache = new Map();
  const physicalReplacements = new Map();

  root.traverse((obj) => {
    if (!obj.isMesh || !obj.material) return;
    const isArr = Array.isArray(obj.material);
    const list = isArr ? obj.material : [obj.material];

    for (let idx = 0; idx < list.length; idx++) {
      let mat = list[idx];
      if (!mat) continue;

      // Upgrade vehicle paint to MeshPhysicalMaterial with wet automotive clearcoat!
      const cc = CLEARCOAT_CAR_MATS[mat.name];
      if (cc && !mat.isMeshPhysicalMaterial) {
        let phys = physicalReplacements.get(mat);
        if (!phys) {
          phys = new THREE.MeshPhysicalMaterial({
            name: mat.name,
            color: mat.color.clone(),
            roughness: cc.roughness,
            metalness: cc.metalness,
            clearcoat: cc.clearcoat,
            clearcoatRoughness: cc.clearcoatRoughness,
            envMapIntensity: cc.envMapIntensity,
          });
          physicalReplacements.set(mat, phys);
        }
        mat = phys;
        if (isArr) list[idx] = phys;
        else obj.material = phys;
      }

      if (mat.map) {
        mat.map.anisotropy = maxAniso;
        mat.map.needsUpdate = true;
      }

      const prof = MATERIAL_PBR_PROFILES[mat.name];
      if (prof) {
        if (prof.roughness !== undefined) mat.roughness = prof.roughness;
        if (prof.metalness !== undefined) mat.metalness = prof.metalness;
        if (prof.envMapIntensity !== undefined) mat.envMapIntensity = prof.envMapIntensity;

        if (prof.bumpScale && mat.map && !mat.bumpMap) {
          let bump = bumpCache.get(mat.map);
          if (!bump) {
            bump = createHeightBumpFromColorTex(mat.map, prof.contrast || 1.6);
            if (bump) {
              bump.anisotropy = maxAniso;
              bumpCache.set(mat.map, bump);
            }
          }
          if (bump) {
            mat.bumpMap = bump;
            mat.bumpScale = prof.bumpScale;
          }
        }
        mat.needsUpdate = true;
      } else if (mat.isMeshStandardMaterial && mat.envMapIntensity === 1) {
        // Keep matte interiors gently balanced so PMREM sky doesn't over-brighten matte indoor walls
        mat.envMapIntensity = mat.roughness > 0.78 ? 0.52 : 0.88;
      }
    }
  });
}

// ==================== 2. PROCEDURAL NORDIC SKY DOME + DYNAMIC PMREM ENVIRONMENT ====================
const SKY_VERT = `
  varying vec3 vWorldDir;
  void main() {
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldDir = normalize(position);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const SKY_FRAG = `
  uniform vec3 uZenithColor;
  uniform vec3 uHorizonColor;
  uniform vec3 uGroundColor;
  uniform vec3 uSunColor;
  uniform vec3 uSunDir;
  uniform vec3 uCloudColor;
  uniform vec3 uCloudShadowColor;
  uniform float uCloudCover;
  uniform float uStarStrength;
  uniform float uSunHalo;
  uniform float uTime;
  varying vec3 vWorldDir;

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
    for (int i = 0; i < 3; i++) {
      v += a * vnoise(p);
      p = rot * p * 2.04 + vec2(13.1, 7.7);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec3 dir = normalize(vWorldDir);
    float h = dir.y;

    // Sky vertical gradient + lower ground hemisphere blend
    float skyT = pow(clamp(h, 0.0, 1.0), 0.58);
    vec3 col = mix(uHorizonColor, uZenithColor, skyT);
    if (h < 0.0) {
      float gT = pow(clamp(-h, 0.0, 1.0), 0.45);
      col = mix(uHorizonColor, uGroundColor, gT);
    }

    // Subtle atmospheric sun scatter & glowing solar disc
    vec3 sunD = normalize(uSunDir);
    float sunDot = max(dot(dir, sunD), 0.0);
    float mie = pow(sunDot, 7.0) * 0.32 * uSunHalo;
    float disc = smoothstep(0.9965, 0.9994, sunDot) * 1.15 * uSunHalo;
    col += uSunColor * (mie + disc) * smoothstep(-0.08, 0.12, h);

    // Layered drifting procedural Nordic cloud deck
    if (h > 0.01 && uCloudCover > 0.01) {
      vec2 uv = dir.xz / (h + 0.16) * 0.72 + vec2(uTime * 0.0045, uTime * 0.0018);
      float n1 = fbm(uv);
      float n2 = fbm(uv * 2.1 - vec2(uTime * 0.003, 0.0));
      float cloud = smoothstep(1.0 - uCloudCover, 1.0 - uCloudCover * 0.25, n1 * 0.74 + n2 * 0.26);
      float horizonFade = smoothstep(0.01, 0.22, h);
      float lit = smoothstep(0.25, 0.85, n2 * 0.7 + sunDot * 0.45);
      vec3 cCol = mix(uCloudShadowColor, uCloudColor, lit);
      col = mix(col, cCol, cloud * horizonFade * 0.82);
    }

    // Crisp subtle Nordic twilight stars in Evening mode
    if (h > 0.08 && uStarStrength > 0.01) {
      vec2 suv = floor(dir.xz / (h + 0.25) * 185.0);
      float st = hash21(suv);
      if (st > 0.9945) {
        float tw = 0.65 + 0.35 * sin(uTime * 2.4 + st * 400.0);
        col += vec3(0.85, 0.92, 1.0) * tw * uStarStrength * smoothstep(0.08, 0.35, h);
      }
    }

    // Subtle misty distant Nordic forest treeline silhouette along the horizon!
    float forestWave =
      sin(atan(dir.z, dir.x) * 14.0) * 0.012 +
      sin(atan(dir.z, dir.x) * 33.0 + 1.4) * 0.007 +
      cos(atan(dir.z, dir.x) * 71.0 - 0.8) * 0.004 +
      0.036;
    if (h > -0.02 && h < forestWave + 0.02) {
      float treeMask = (1.0 - smoothstep(forestWave - 0.008, forestWave + 0.006, h))
                     * smoothstep(-0.02, 0.002, h);
      vec3 forestCol = mix(uGroundColor * 0.72, uHorizonColor, 0.52);
      col = mix(col, forestCol, treeMask * 0.72);
    }

    gl_FragColor = vec4(col, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export const SKY_MOODS = {
  daylight: {
    zenith: 0x7b9cbd,
    horizon: 0xd4dde6,
    ground: 0x4b5e36,
    sunColor: 0xfff8ec,
    sunDir: new THREE.Vector3(16, 22, 12).normalize(),
    cloudColor: 0xf4f7fa,
    cloudShadow: 0xaab6c4,
    cloudCover: 0.72,
    starStrength: 0.0,
    sunHalo: 0.42,
    fogColor: 0xd0dae4,
    fogDensity: 0.0022,
  },
  golden: {
    zenith: 0x3f6ea6,
    horizon: 0xf4be88,
    ground: 0x464e30,
    sunColor: 0xffd28e,
    sunDir: new THREE.Vector3(-22, 10.5, 16).normalize(),
    cloudColor: 0xffe4c4,
    cloudShadow: 0x9b7e84,
    cloudCover: 0.50,
    starStrength: 0.0,
    sunHalo: 1.10,
    fogColor: 0xe6b688,
    fogDensity: 0.0026,
  },
  evening: {
    zenith: 0x0b152a,
    horizon: 0x2d4062,
    ground: 0x101816,
    sunColor: 0xd97a52,
    sunDir: new THREE.Vector3(-24, 2.2, 12).normalize(),
    cloudColor: 0x405478,
    cloudShadow: 0x141e32,
    cloudCover: 0.42,
    starStrength: 1.0,
    sunHalo: 0.35,
    fogColor: 0x23334f,
    fogDensity: 0.0032,
  },
  studio: {
    zenith: 0x2c3646,
    horizon: 0x4b5668,
    ground: 0x202630,
    sunColor: 0xffffff,
    sunDir: new THREE.Vector3(14, 24, 14).normalize(),
    cloudColor: 0x627084,
    cloudShadow: 0x394454,
    cloudCover: 0.16,
    starStrength: 0.0,
    sunHalo: 0.25,
    fogColor: 0x404b5c,
    fogDensity: 0.0055,
  },
};

export function createSkyAndEnvironment(scene, renderer) {
  const uniforms = {
    uZenithColor: { value: new THREE.Color(SKY_MOODS.daylight.zenith) },
    uHorizonColor: { value: new THREE.Color(SKY_MOODS.daylight.horizon) },
    uGroundColor: { value: new THREE.Color(SKY_MOODS.daylight.ground) },
    uSunColor: { value: new THREE.Color(SKY_MOODS.daylight.sunColor) },
    uSunDir: { value: SKY_MOODS.daylight.sunDir.clone() },
    uCloudColor: { value: new THREE.Color(SKY_MOODS.daylight.cloudColor) },
    uCloudShadowColor: { value: new THREE.Color(SKY_MOODS.daylight.cloudShadow) },
    uCloudCover: { value: SKY_MOODS.daylight.cloudCover },
    uStarStrength: { value: SKY_MOODS.daylight.starStrength },
    uSunHalo: { value: SKY_MOODS.daylight.sunHalo },
    uTime: { value: 0 },
  };

  const skyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(960, 28, 16), skyMat);
  skyDome.name = 'Procedural_Nordic_SkyDome';
  skyDome.renderOrder = -10;
  scene.add(skyDome);

  // Mini reflection scene baked into PMREM cubemap for realistic PBR IBL reflections on cars, glass, roof tiles & solar panels!
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  const envUniforms = {};
  Object.keys(uniforms).forEach((k) => {
    const v = uniforms[k].value;
    envUniforms[k] = { value: v && v.clone ? v.clone() : v };
  });
  const envSkyMat = new THREE.ShaderMaterial({
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: envUniforms,
    side: THREE.BackSide,
    depthWrite: false,
  });
  envScene.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), envSkyMat));

  let currentEnvRT = null;

  function applyMood(mode) {
    const m = SKY_MOODS[mode] || SKY_MOODS.daylight;
    const sync = (u) => {
      u.uZenithColor.value.setHex(m.zenith);
      u.uHorizonColor.value.setHex(m.horizon);
      u.uGroundColor.value.setHex(m.ground);
      u.uSunColor.value.setHex(m.sunColor);
      u.uSunDir.value.copy(m.sunDir);
      u.uCloudColor.value.setHex(m.cloudColor);
      u.uCloudShadowColor.value.setHex(m.cloudShadow);
      u.uCloudCover.value = m.cloudCover;
      u.uStarStrength.value = m.starStrength;
      u.uSunHalo.value = m.sunHalo;
    };
    sync(uniforms);
    sync(envUniforms);

    if (currentEnvRT) currentEnvRT.dispose();
    currentEnvRT = pmrem.fromScene(envScene, 0.035);
    scene.environment = currentEnvRT.texture;
    scene.background = new THREE.Color(m.horizon);
    scene.fog = new THREE.FogExp2(m.fogColor, m.fogDensity);
  }

  function update(dt) {
    uniforms.uTime.value += dt;
  }

  applyMood('daylight');
  return { skyDome, applyMood, update };
}

// ==================== 3. 3D INSTANCED LAWN GRASS BLADES WITH WIND SWAY ====================
function buildGrassTuftGeometry() {
  // 3 crossed tapered slightly-curved blades per tuft = 9 triangles total (ultra-fast GPU instancing!)
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  let vOff = 0;

  const bladeAngles = [0.0, 2.094, 4.189];
  const bladeHeights = [0.094, 0.080, 0.088];
  const bladeWidths = [0.023, 0.020, 0.021];
  const bladeLeans = [0.024, 0.028, 0.022];

  for (let b = 0; b < 3; b++) {
    const a = bladeAngles[b];
    const ca = Math.cos(a), sa = Math.sin(a);
    // Tangent along blade width, outward lean perpendicular to blade plane
    const tx = -sa, tz = ca;
    const h = bladeHeights[b];
    const w0 = bladeWidths[b] * 0.5;
    const w1 = bladeWidths[b] * 0.30;
    const ox = ca * 0.014;
    const oz = sa * 0.014;
    const leanX = ca * bladeLeans[b];
    const leanZ = sa * bladeLeans[b];

    // 5 vertices per blade: 2 root, 2 mid, 1 sharp tip
    const pts = [
      [ox - tx * w0, 0.0, oz - tz * w0, 0, 0],
      [ox + tx * w0, 0.0, oz + tz * w0, 1, 0],
      [ox + leanX * 0.35 - tx * w1, h * 0.52, oz + leanZ * 0.35 - tz * w1, 0, 0.55],
      [ox + leanX * 0.35 + tx * w1, h * 0.52, oz + leanZ * 0.35 + tz * w1, 1, 0.55],
      [ox + leanX, h, oz + leanZ, 0.5, 1.0],
    ];
    for (const [px, py, pz, u, v] of pts) {
      positions.push(px, py, pz);
      // Upward-biased normal for smooth sunlit turf shading without harsh faceted black backs
      normals.push(ca * 0.25, 0.94, sa * 0.25);
      uvs.push(u, v);
    }
    indices.push(
      vOff + 0, vOff + 1, vOff + 2,
      vOff + 1, vOff + 3, vOff + 2,
      vOff + 2, vOff + 3, vOff + 4
    );
    vOff += 5;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

export function createInstancedGrassField({ GARDEN, EXTERIOR, NORTH, HOUSE, getLotGroundY = null, count = 18000 }) {
  const sampleGroundY = getLotGroundY || (() => GARDEN.groundY);
  const geo = buildGrassTuftGeometry();
  const windUniform = { value: 0 };

  const mat = new THREE.MeshStandardMaterial({
    name: 'Garden_3D_GrassBlades',
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.0,
    side: THREE.DoubleSide,
    envMapIntensity: 0.42,
  });

  // Inject gentle vertex-shader wind sway + soft root-to-tip ambient occlusion gradient!
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = windUniform;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
         uniform float uWindTime;
         varying float vBladeTip;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
         vBladeTip = uv.y;
         #ifdef USE_INSTANCING
           vec3 instPos = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
         #else
           vec3 instPos = vec3(0.0);
         #endif
         float gust = sin(uWindTime * 1.65 + instPos.x * 0.42 + instPos.z * 0.35) * 0.65
                    + cos(uWindTime * 2.55 - instPos.x * 0.78 + instPos.z * 0.52) * 0.35;
         float bend = uv.y * uv.y * 0.022;
         transformed.x += gust * bend;
         transformed.z += gust * bend * 0.65;`
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
         varying float vBladeTip;`
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
         // Darken grass blade roots for realistic ground AO, brighten sunlit tips!
         float aoGrad = mix(0.56, 1.18, smoothstep(0.0, 0.95, vBladeTip));
         diffuseColor.rgb *= aoGrad;`
      );
  };

  // Exact architectural & planting exclusion mask so zero grass pokes through hardscape or beds!
  function isValidLawnPoint(x, z) {
    // Inside perimeter Thuja hedges
    if (x < GARDEN.xWest + 0.52 || x > GARDEN.xEast - 0.88) return false;
    if (z < GARDEN.zNorth + 0.52 || z > GARDEN.zSouth - 0.52) return false;
    // Clear of low reddish front hedge along East street edge & curved SE corner!
    if (x > GARDEN.xEast - 1.05 && z > -1.90) return false;
    if (x > 5.8 && z > 12.4 && ((x - 5.8) / 3.9) ** 2 + ((z - 12.4) / 4.8) ** 2 > 0.88) return false;
    // Clear of Main House + foundation gravel splash strip
    if (x > EXTERIOR.xHouseW - 0.36 && x < EXTERIOR.xHouseE + 0.36 && z > EXTERIOR.zHouseN - 0.25 && z < EXTERIOR.zHouseS + 0.36) return false;
    // Clear of Front Porch #45 & wooden front steps
    if (x > EXTERIOR.xHouseE - 0.10 && x < EXTERIOR.porchX1 + 0.72 && z > EXTERIOR.porchZ0 - 0.14 && z < EXTERIOR.porchZ1 + 0.14) return false;
    // Clear of Attached Garage & Utility Corridor
    if (x > EXTERIOR.xGarW - 0.30 && x < EXTERIOR.xGarE + 0.18 && z > EXTERIOR.zGarN - 0.28 && z < NORTH.zKitN + 0.12) return false;
    // Clear of NW Garage stepping stones & rain barrel
    if (x > EXTERIOR.xGarW - 0.82 && x < EXTERIOR.xGarW + 0.42 && z > EXTERIOR.zGarN - 0.55 && z < EXTERIOR.zGarN + 1.65) return false;
    // Clear of Vedskjul (behind Garage) concrete pavers
    if (x > EXTERIOR.xCarportW - 0.45 && x < EXTERIOR.xGarW + 0.28 && z > EXTERIOR.zCarportN - 0.45 && z < NORTH.zKitN + 0.20) return false;
    // Clear of Uterum + Wrap-Around Stepped Altan + Stone Flagstone Border
    if (x > NORTH.xSunW - 0.92 && x < HOUSE.xMin - HOUSE.extT + 0.10 && z > NORTH.zKitN - 0.10 && z < NORTH.zDeckS + 0.92) return false;
    // Clear of Sloped Asphalt Driveway (North & South bays) & Mossy Front Porch Walkway
    if (x > EXTERIOR.xGarE - 0.25 && z > EXTERIOR.zGarN - 0.18 && z < EXTERIOR.zHouseN + 0.15) return false;
    if (x > 4.44 && z > EXTERIOR.zHouseN - 0.72 && z < EXTERIOR.porchZ1 + 0.14) return false;
    // Clear of Kitchen North L-shaped flowerbed & Trash Bin Rack
    if (x > 1.50 && x < 5.32 && z > EXTERIOR.zHouseN - 0.72 && z < EXTERIOR.zHouseN + 0.10) return false;
    if (x > 7.52 && x < 9.42 && z > EXTERIOR.zGarN - 1.02 && z < EXTERIOR.zGarN + 0.15) return false;
    // Clear of NW Greenhouse + West paver path + Weed-Mat Bed + Compost Platform
    if (x > -14.12 && x < -9.30 && z > -16.36 && z < -13.00) return false;
    if (x > -14.08 && x < -11.62 && z > -13.18 && z < -11.46) return false;
    // Clear of Greenhouse East winter shrub, NW Raspberry patch, North lawn sapling, South porch juniper
    if ((x + 8.90) ** 2 + (z + 15.30) ** 2 < 0.56 ** 2) return false;
    if (((x + 12.58) / 0.74) ** 2 + ((z + 10.35) / 0.58) ** 2 < 1.0) return false;
    if ((x - 6.95) ** 2 + (z + 14.20) ** 2 < 0.30 ** 2) return false;
    if ((x - 4.94) ** 2 + (z - (EXTERIOR.porchZ1 + 0.27)) ** 2 < 0.44 ** 2) return false;
    // Clear of East Front Lawn Oval Shrub Island
    if (((x - 7.22) / 1.04) ** 2 + ((z - 1.05) / 1.46) ** 2 < 1.0) return false;
    // Clear of all 3 Tree soil rings & South gable trellis beds (exact LiDAR tree cluster centers!)
    if ((x + 0.54) ** 2 + (z - 13.70) ** 2 < 0.72 ** 2) return false;
    if ((x + 9.50) ** 2 + (z - 15.15) ** 2 < 0.56 ** 2) return false;
    if ((x + 11.65) ** 2 + (z - 10.77) ** 2 < 0.50 ** 2) return false;
    if (z > EXTERIOR.zHouseS - 0.05 && z < EXTERIOR.zHouseS + 0.50 && (Math.abs(x - (EXTERIOR.ridgeX - 2.05)) < 0.58 || Math.abs(x - (EXTERIOR.ridgeX + 2.05)) < 0.58)) return false;
    return true;
  }

  const rand = gfxRand(2026);
  const validPts = [];
  let tries = 0;
  const maxTries = count * 4;
  while (validPts.length < count && tries < maxTries) {
    tries++;
    const x = GARDEN.xWest + 0.52 + rand() * (GARDEN.xEast - GARDEN.xWest - 1.40);
    const z = GARDEN.zNorth + 0.52 + rand() * (GARDEN.zSouth - GARDEN.zNorth - 1.04);
    if (isValidLawnPoint(x, z)) validPts.push([x, z]);
  }

  const mesh = new THREE.InstancedMesh(geo, mat, validPts.length);
  mesh.name = 'Garden_Instanced3DGrass';
  mesh.castShadow = false;
  mesh.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const col = new THREE.Color();

  for (let i = 0; i < validPts.length; i++) {
    const [x, z] = validPts[i];
    // Natural organic grass height & density clumping
    const clump = Math.sin(x * 0.45 + Math.cos(z * 0.38) * 1.4) * 0.5 + 0.5;
    const sXZ = 0.85 + rand() * 0.65;
    const sY = 0.72 + clump * 0.42 + rand() * 0.38;
    dummy.position.set(x, sampleGroundY(x, z) - 0.004, z);
    dummy.rotation.set((rand() - 0.5) * 0.14, rand() * Math.PI * 2, (rand() - 0.5) * 0.14);
    dummy.scale.set(sXZ, sY, sXZ);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);

    // Rich Nordic lawn green variation (authored in sRGB for natural match to lawn base!)
    const nearEdge =
      Math.min(x - GARDEN.xWest, GARDEN.xEast - x, z - GARDEN.zNorth, GARDEN.zSouth - z) < 1.15 ? 0.88 : 1.0;
    const lush = Math.sin(x * 0.28 - z * 0.24) * 0.5 + 0.5;
    const r = Math.min(1, Math.max(0, (0.35 + lush * 0.10 + (rand() - 0.5) * 0.06) * nearEdge));
    const g = Math.min(1, Math.max(0, (0.55 + lush * 0.12 + (rand() - 0.5) * 0.07) * nearEdge));
    const b = Math.min(1, Math.max(0, (0.16 + lush * 0.05 + (rand() - 0.5) * 0.03) * nearEdge));
    col.setRGB(r, g, b, THREE.SRGBColorSpace);
    mesh.setColorAt(i, col);
  }
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

  const maxCount = validPts.length;
  return {
    mesh,
    maxCount,
    setDistanceLOD(dist, hideIndoors = false) {
      if (hideIndoors || dist >= 64) {
        mesh.count = 0;
        return 0;
      }
      if (dist <= 22) {
        mesh.count = maxCount;
        return maxCount;
      }
      const t = 1 - (dist - 22) / 42;
      const c = Math.max(0, Math.round(maxCount * t * t));
      mesh.count = c;
      return c;
    },
    update(dt) {
      if (mesh.count > 0) windUniform.value += dt;
    },
  };
}

// ==================== 4. CONTACT AO DECALS, HEDGE FOLIAGE FUZZ & SURROUNDING NEIGHBORHOOD HORIZON ====================
function createRadialShadowTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    const ny = (y / (size - 1)) * 2 - 1;
    for (let x = 0; x < size; x++) {
      const nx = (x / (size - 1)) * 2 - 1;
      const d = Math.sqrt(nx * nx + ny * ny);
      const a = Math.max(0, 1 - d * d);
      const alpha = Math.pow(a, 1.65) * 168;
      const i = (y * size + x) * 4;
      data[i] = 14;
      data[i + 1] = 16;
      data[i + 2] = 20;
      data[i + 3] = clampByte(alpha);
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.needsUpdate = true;
  return tex;
}

export function createAtmosphereAndFoliagePolish({ GARDEN, getLotGroundY = null }) {
  const sampleGroundY = getLotGroundY || (() => GARDEN.groundY);
  const group = new THREE.Group();
  group.name = 'Graphics_Atmosphere_AO_And_Horizon';

  // 4a. Soft Ground Contact Ambient Occlusion beneath both parked vehicles (pitched to sloped driveway!)
  const aoTex = createRadialShadowTexture();
  const aoMat = new THREE.MeshBasicMaterial({
    map: aoTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.78,
  });
  [
    { x: 3.68, z: -11.35, w: 5.25, d: 2.25, rot: Math.PI, name: 'AO_IONIQ6' },
    { x: 7.28, z: -5.28, w: 4.35, d: 2.08, rot: Math.PI - 0.08, name: 'AO_CitroenC3' },
  ].forEach((c) => {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(c.w, c.d), aoMat);
    p.name = c.name;
    const yC = sampleGroundY(c.x, c.z);
    const yF = sampleGroundY(c.x + Math.cos(c.rot) * 1.4, c.z - Math.sin(c.rot) * 1.4);
    const yR = sampleGroundY(c.x - Math.cos(c.rot) * 1.4, c.z + Math.sin(c.rot) * 1.4);
    const slopePitch = Math.atan2(yF - yR, 2.8);
    p.rotation.order = 'YXZ';
    p.rotation.set(-Math.PI / 2, c.rot, 0);
    p.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), -slopePitch);
    p.position.set(c.x, yC + 0.033, c.z);
    group.add(p);
  });

  // 4b. Fine organic leafy needle sprigs breaking up the clipped Thuja & Reddish Hedge edges (conforms to sloped terrain!)
  const rand = gfxRand(409);
  const sprigGeo = buildGrassTuftGeometry();
  const greenLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.94, side: THREE.DoubleSide, envMapIntensity: 0.42,
  });
  const greenTufts = [];

  for (let i = 0; i < 420; i++) {
    const x = GARDEN.xWest + rand() * (GARDEN.xEast - 0.35 - GARDEN.xWest);
    const z = GARDEN.zNorth + (rand() - 0.5) * 0.54;
    const y = sampleGroundY(x, z) + 1.98 + rand() * 0.08;
    greenTufts.push([x, y, z, 1.3 + rand() * 0.9]);
  }
  for (let i = 0; i < 460; i++) {
    const x = GARDEN.xWest + (rand() - 0.5) * 0.54;
    const z = GARDEN.zNorth + rand() * (GARDEN.zSouth - GARDEN.zNorth);
    const y = sampleGroundY(x, z) + 1.98 + rand() * 0.08;
    greenTufts.push([x, y, z, 1.3 + rand() * 0.9]);
  }
  for (let i = 0; i < 420; i++) {
    const x = GARDEN.xWest + rand() * (6.40 - GARDEN.xWest);
    const z = GARDEN.zSouth + (rand() - 0.5) * 0.54;
    const y = sampleGroundY(x, z) + 1.98 + rand() * 0.08;
    greenTufts.push([x, y, z, 1.3 + rand() * 0.9]);
  }

  const hedgeFuzz = new THREE.InstancedMesh(sprigGeo, greenLeafMat, greenTufts.length);
  hedgeFuzz.name = 'Hedge_OrganicFoliageSprigs';
  hedgeFuzz.receiveShadow = true;
  const dummy = new THREE.Object3D();
  const col = new THREE.Color();
  for (let i = 0; i < greenTufts.length; i++) {
    const [x, y, z, s] = greenTufts[i];
    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.45, rand() * 6.28, (rand() - 0.5) * 0.45);
    dummy.scale.set(s * 1.4, s * 0.95, s * 1.4);
    dummy.updateMatrix();
    hedgeFuzz.setMatrixAt(i, dummy.matrix);
    // Exact sRGB match to deep olive Thuja hedge (#546024)
    col.setRGB(0.31 + rand() * 0.08, 0.36 + rand() * 0.08, 0.13 + rand() * 0.04, THREE.SRGBColorSpace);
    hedgeFuzz.setColorAt(i, col);
  }
  hedgeFuzz.instanceMatrix.needsUpdate = true;
  if (hedgeFuzz.instanceColor) hedgeFuzz.instanceColor.needsUpdate = true;
  group.add(hedgeFuzz);

  // Fine copper-mahogany winter foliage sprigs breaking up the East reddish hedge crown (exact sRGB match!)
  const redLeafMat = new THREE.MeshStandardMaterial({
    color: 0xffffff, roughness: 0.94, side: THREE.DoubleSide, envMapIntensity: 0.45,
  });
  const redCount = 340;
  const redFuzz = new THREE.InstancedMesh(sprigGeo, redLeafMat, redCount);
  redFuzz.name = 'RedHedge_OrganicLeafSprigs';
  for (let i = 0; i < redCount; i++) {
    let x, z;
    if (i < 270) {
      x = GARDEN.xEast - 0.52 + (rand() - 0.5) * 0.44;
      z = -1.55 + rand() * 14.15;
    } else {
      const a = rand() * (Math.PI / 2);
      x = 6.45 + Math.cos(a) * 3.22 + (rand() - 0.5) * 0.36;
      z = 12.60 + Math.sin(a) * 4.55 + (rand() - 0.5) * 0.36;
    }
    const y = sampleGroundY(x, z) + 0.50 + rand() * 0.10;
    const s = 1.15 + rand() * 0.9;
    dummy.position.set(x, y, z);
    dummy.rotation.set((rand() - 0.5) * 0.4, rand() * 6.28, (rand() - 0.5) * 0.4);
    dummy.scale.set(s * 1.3, s * 1.25, s * 1.3);
    dummy.updateMatrix();
    redFuzz.setMatrixAt(i, dummy.matrix);
    col.setRGB(0.42 + rand() * 0.10, 0.18 + rand() * 0.06, 0.12 + rand() * 0.04, THREE.SRGBColorSpace);
    redFuzz.setColorAt(i, col);
  }
  redFuzz.instanceMatrix.needsUpdate = true;
  if (redFuzz.instanceColor) redFuzz.instanceColor.needsUpdate = true;
  group.add(redFuzz);

  // 4c. Placeholder Ground Skirt, Extended Street & Spruce Ring (automatically hidden when real LiDAR Neighborhood is active!)
  const placeholderHorizon = new THREE.Group();
  placeholderHorizon.name = 'Placeholder_Horizon_Surroundings';
  const farGround = new THREE.Mesh(
    new THREE.CircleGeometry(122, 48),
    new THREE.MeshStandardMaterial({ color: 0x4b6132, roughness: 0.98, envMapIntensity: 0.32 })
  );
  farGround.name = 'Horizon_MeadowSkirt';
  farGround.rotation.x = -Math.PI / 2;
  farGround.position.set(-1.5, GARDEN.groundY - 0.11, -2.0);
  farGround.receiveShadow = false;
  placeholderHorizon.add(farGround);

  // Extend the East residential street seamlessly North & South into the horizon mist!
  const farStreetMat = new THREE.MeshStandardMaterial({ color: 0x4b4e54, roughness: 0.92 });
  const farStreet = new THREE.Mesh(new THREE.PlaneGeometry(5.0, 150), farStreetMat);
  farStreet.name = 'Horizon_ExtendedStreet';
  farStreet.rotation.x = -Math.PI / 2;
  farStreet.position.set((GARDEN.xEast + GARDEN.xStreetEnd) / 2 + 0.1, GARDEN.groundY - 0.095, -2.0);
  placeholderHorizon.add(farStreet);

  // Multi-tier layered distant Nordic spruce trees (4 overlapping tiers per tree, realistic scale at r = 46..78 m!)
  const treeCount = 68;
  const tiersPerTree = 4;
  const tierGeo = new THREE.ConeGeometry(1.0, 1.35, 7);
  const pineMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, envMapIntensity: 0.30 });
  const trunkGeo = new THREE.CylinderGeometry(0.12, 0.22, 2.2, 6);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x3b3128, roughness: 0.96 });
  const pines = new THREE.InstancedMesh(tierGeo, pineMat, treeCount * tiersPerTree);
  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  pines.name = 'Horizon_NordicSpruceGroves';
  trunks.name = 'Horizon_SpruceTrunks';

  let placedTrees = 0;
  let tierIdx = 0;
  for (let i = 0; i < treeCount * 2 && placedTrees < treeCount; i++) {
    const a = (i / treeCount) * Math.PI * 2 + (rand() - 0.5) * 0.16;
    const dist = 46 + rand() * 32;
    const tx = -2.0 + Math.cos(a) * dist;
    const tz = -2.0 + Math.sin(a) * dist;
    // Keep the extended residential street lane clear
    if (tx > GARDEN.xEast - 2.0 && tx < GARDEN.xStreetEnd + 4.5) continue;

    const totalH = 6.2 + rand() * 4.4;
    const baseR = 1.45 + rand() * 0.85;
    const shade = 0.72 + rand() * 0.34;

    dummy.position.set(tx, GARDEN.groundY + 1.0, tz);
    dummy.rotation.set(0, rand() * 6.28, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunks.setMatrixAt(placedTrees, dummy.matrix);

    // Stack 4 tapering overlapping spruce tiers so silhouettes look natural & layered (never bare party-hat cones!)
    for (let t = 0; t < tiersPerTree; t++) {
      const frac = t / (tiersPerTree - 1);
      const yCenter = GARDEN.groundY + 2.2 + frac * (totalH - 2.6);
      const rTier = baseR * (1.0 - frac * 0.62);
      const hTier = (totalH / 3.1) * (1.05 - frac * 0.22);
      dummy.position.set(tx + (rand() - 0.5) * 0.14, yCenter, tz + (rand() - 0.5) * 0.14);
      dummy.rotation.set((rand() - 0.5) * 0.06, rand() * 6.28, (rand() - 0.5) * 0.06);
      dummy.scale.set(rTier, hTier, rTier);
      dummy.updateMatrix();
      pines.setMatrixAt(tierIdx, dummy.matrix);

      // Deep realistic Nordic spruce pine green (sRGB!) slightly darker at lower tiers
      const tierShade = shade * (0.78 + frac * 0.28);
      col.setRGB(0.14 * tierShade, 0.24 * tierShade, 0.14 * tierShade, THREE.SRGBColorSpace);
      pines.setColorAt(tierIdx, col);
      tierIdx++;
    }
    placedTrees++;
  }
  pines.count = tierIdx;
  trunks.count = placedTrees;
  pines.instanceMatrix.needsUpdate = true;
  if (pines.instanceColor) pines.instanceColor.needsUpdate = true;
  trunks.instanceMatrix.needsUpdate = true;
  placeholderHorizon.add(pines, trunks);
  group.add(placeholderHorizon);
  group.userData.placeholderHorizon = placeholderHorizon;

  return group;
}

// ==================== 5. REAL EXTERIOR EVENING LIGHTING RIG ====================
export function createExteriorEveningLights(scene, { GARDEN, EXTERIOR, NORTH }) {
  const grp = new THREE.Group();
  grp.name = 'Exterior_Practical_Lights';

  // 1. Galvanized Street Lamp warm LED pool over mossy walkway, mailbox #45 & C3
  const streetPool = new THREE.PointLight(0xffe0a8, 0, 16, 1.35);
  streetPool.position.set(10.50, GARDEN.groundY + 5.35, -0.95);

  // 2. Porch #45 warm entrance wall lantern spilling cozy amber light onto steps & door
  const porchGlow = new THREE.PointLight(0xffcf82, 0, 8.5, 1.5);
  porchGlow.position.set(EXTERIOR.xHouseE + 0.42, 2.02, (EXTERIOR.porchZ0 + EXTERIOR.porchZ1) / 2 - 0.55);

  // 3. Utility Back Door warm driveway wall lantern illuminating IONIQ 6 & garage entrance
  const utilGlow = new THREE.PointLight(0xffd28c, 0, 9.5, 1.45);
  utilGlow.position.set(EXTERIOR.xGarE + 0.40, 2.02, -9.84);

  // 4. Stepped Wooden Deck warm riser-LED subtle ambient bounce
  const deckGlow = new THREE.PointLight(0xffd999, 0, 7.5, 1.6);
  deckGlow.position.set(NORTH.xSunW - 0.15, 0.35, -2.40);

  grp.add(streetPool, porchGlow, utilGlow, deckGlow);
  grp.visible = false; // Disabled in Daylight/Studio so 4 PointLights aren't evaluated per pixel!
  scene.add(grp);

  return {
    group: grp,
    setEveningStrength(s) {
      // s = 0 in daylight, ~0.25 in golden hour, 1.0 in evening
      const on = s > 0.001;
      grp.visible = on;
      streetPool.intensity = s * 14.0;
      porchGlow.intensity = s * 4.8;
      utilGlow.intensity = s * 5.2;
      deckGlow.intensity = s * 2.4;
    },
  };
}
