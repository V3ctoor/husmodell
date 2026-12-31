import * as THREE from 'three';

// Deterministic PRNG for reproducible textures across Node export & Browser viewer
function mulberry32(seed) {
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

function makeDataTexture(width, height, painter, {
  repeatX = 1,
  repeatY = 1,
  isColor = true,
} = {}) {
  const data = new Uint8Array(width * height * 4);
  painter(data, width, height);
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.flipY = false;
  tex.needsUpdate = true;
  return tex;
}

// 1. Honey-oak 3-strip parquet wood floor (planks running lengthwise along V/Z)
export function createParquetTexture(baseRGB = [198, 146, 82], seed = 101) {
  const rand = mulberry32(seed);
  const cols = 12;
  const plankData = [];
  for (let c = 0; c < cols; c++) {
    const offset = rand();
    const rows = [];
    for (let r = 0; r < 4; r++) {
      rows.push({
        tone: (rand() - 0.5) * 26,
        warm: (rand() - 0.5) * 12,
        grainFreq: 14 + rand() * 14,
        grainPhase: rand() * 6.28,
      });
    }
    plankData.push({ offset, rows });
  }

  return makeDataTexture(512, 512, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const colF = u * cols;
        const col = Math.floor(colF) % cols;
        const colLocal = colF - Math.floor(colF);

        const strip = plankData[col];
        const rowF = ((v + strip.offset) % 1) * strip.rows.length;
        const row = Math.floor(rowF) % strip.rows.length;
        const rowLocal = rowF - Math.floor(rowF);
        const plank = strip.rows[row];

        const grain =
          Math.sin(colLocal * plank.grainFreq + Math.sin(v * 10 + plank.grainPhase) * 1.4) * 5.0 +
          Math.sin(colLocal * 38 + v * 12) * 1.8;

        let seam = 0;
        if (colLocal < 0.025 || colLocal > 0.975) seam -= 20;
        if (rowLocal < 0.012 || rowLocal > 0.988) seam -= 24;

        const r = clampByte(baseRGB[0] + plank.tone + plank.warm * 0.6 + grain + seam);
        const g = clampByte(baseRGB[1] + plank.tone * 0.82 + plank.warm * 0.25 + grain * 0.8 + seam);
        const b = clampByte(baseRGB[2] + plank.tone * 0.55 - plank.warm * 0.2 + grain * 0.5 + seam);

        const i = (y * w + x) * 4;
        data[i] = r;
        data[i + 1] = g;
        data[i + 2] = b;
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.2, repeatY: 3.4, isColor: true });
}

// 2. Attic Bedroom Black / Dark-Grey / White Modern Curved-Ovals Runner Rug
export function createRunnerRugTexture() {
  const rand = mulberry32(202);
  return makeDataTexture(512, 1024, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const weave = (rand() - 0.5) * 9 + ((x + y) & 1 ? 2 : -2);
        let cr = 34, cg = 36, cb = 40;

        const arches = [
          { cx: 1.05, cy: 0.16, rx: 0.82, ry: 0.115 },
          { cx: -0.05, cy: 0.44, rx: 0.86, ry: 0.125 },
          { cx: 1.08, cy: 0.78, rx: 0.84, ry: 0.12 },
        ];
        for (const a of arches) {
          const dx = (u - a.cx) / a.rx;
          const dy = (v - a.cy) / a.ry;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < 0.72 && d > 0.38) { cr = 62; cg = 65; cb = 71; }
          if (Math.abs(d - 0.94) < 0.052) { cr = 230; cg = 232; cb = 236; }
        }

        const diag1 = Math.abs(v - (0.305 + (u - 0.5) * 0.045));
        const diag2 = Math.abs(v - (0.615 - (u - 0.5) * 0.05));
        const diag3 = Math.abs(v - (0.935 + (u - 0.5) * 0.025));
        if (diag1 < 0.0065 || diag2 < 0.0065 || diag3 < 0.0055) { cr = 226; cg = 228; cb = 232; }

        const dMid = Math.sqrt(((u - 0.15) / 0.75) ** 2 + ((v - 0.44) / 0.08) ** 2);
        if (dMid < 0.72 && dMid > 0.42) { cr = 52; cg = 55; cb = 60; }
        if (u < 0.025 || u > 0.975 || v < 0.012 || v > 0.988) { cr = 26; cg = 28; cb = 31; }

        const i = (y * w + x) * 4;
        data[i] = clampByte(cr + weave);
        data[i + 1] = clampByte(cg + weave);
        data[i + 2] = clampByte(cb + weave);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 3. Dark Charcoal Matte Wall Paint micro-texture
export function createCharcoalWallTexture() {
  const rand = mulberry32(303);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = (rand() - 0.5) * 6 + Math.sin(x * 0.12) * Math.cos(y * 0.12) * 1.5;
        const i = (y * w + x) * 4;
        data[i] = clampByte(49 + n);
        data[i + 1] = clampByte(57 + n);
        data[i + 2] = clampByte(66 + n);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 3, repeatY: 2, isColor: true });
}

// 4. Off-White Ceiling Panels with Subtle Recessed Grooves
export function createCeilingPanelTexture() {
  const rand = mulberry32(404);
  return makeDataTexture(512, 512, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const grain = (rand() - 0.5) * 3;
        let base = 235 + grain;
        const hMod = (v * 3) % 1;
        if (hMod < 0.009 || hMod > 0.991) base -= 26;
        const panelRow = Math.floor(v * 3);
        const uShift = (u + panelRow * 0.35) % 1;
        const vMod = (uShift * 3) % 1;
        if (vMod < 0.007 || vMod > 0.993) base -= 22;

        const i = (y * w + x) * 4;
        data[i] = clampByte(base + 1);
        data[i + 1] = clampByte(base);
        data[i + 2] = clampByte(base - 4);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1.5, repeatY: 1, isColor: true });
}

// 5. Wood Grain (Cherry, Honey Oak, Natural Pine)
export function createWoodGrainTexture(baseR = 158, baseG = 78, baseB = 42, seed = 505) {
  const rand = mulberry32(seed);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const wave =
          Math.sin(u * 26 + Math.sin(v * 6) * 2.2) * 10 +
          Math.sin(u * 68 + v * 4) * 3.5 +
          (rand() - 0.5) * 5;
        const i = (y * w + x) * 4;
        data[i] = clampByte(baseR + wave);
        data[i + 1] = clampByte(baseG + wave * 0.65);
        data[i + 2] = clampByte(baseB + wave * 0.35);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 6. Slate Blue-Grey Fabric Bedspread Texture
export function createBedspreadTexture(baseRGB = [97, 112, 128], seed = 606) {
  const rand = mulberry32(seed);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const weave = ((x % 2) ^ (y % 2)) ? 3 : -3;
        const fold = Math.sin(y * 0.06 + Math.sin(x * 0.04) * 1.8) * 6;
        const n = (rand() - 0.5) * 5;
        const i = (y * w + x) * 4;
        data[i] = clampByte(baseRGB[0] + weave + fold + n);
        data[i + 1] = clampByte(baseRGB[1] + weave + fold + n);
        data[i + 2] = clampByte(baseRGB[2] + weave + fold + n);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2, repeatY: 3, isColor: true });
}

// 7. Grey-with-Pink-Roses Floral Throw Blanket
export function createFloralBlanketTexture() {
  const rand = mulberry32(707);
  const roses = [];
  for (let k = 0; k < 44; k++) {
    roses.push({ x: rand(), y: rand(), r: 0.045 + rand() * 0.035, pinkShift: (rand() - 0.5) * 30 });
  }
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const n = (rand() - 0.5) * 8;
        let cr = 166 + n, cg = 164 + n, cb = 166 + n;
        for (const rose of roses) {
          let dx = Math.abs(u - rose.x);
          let dy = Math.abs(v - rose.y);
          if (dx > 0.5) dx = 1 - dx;
          if (dy > 0.5) dy = 1 - dy;
          const d = Math.sqrt(dx * dx + dy * dy);
          if (d < rose.r) {
            const t = 1 - d / rose.r;
            const petal = 0.8 + 0.2 * Math.sin(Math.atan2(dy, dx) * 5 + d * 40);
            cr = 198 + t * 28 + rose.pinkShift * 0.3;
            cg = 92 + (1 - t) * 40 * petal;
            cb = 112 + (1 - t) * 36 * petal;
          } else if (d < rose.r * 1.28 && dx > dy * 0.6) {
            cr = 128; cg = 148; cb = 132;
          }
        }
        const i = (y * w + x) * 4;
        data[i] = clampByte(cr);
        data[i + 1] = clampByte(cg);
        data[i + 2] = clampByte(cb);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1.5, repeatY: 1.5, isColor: true });
}

// 8. Constellation / Dotted White Globe Lamp
export function createDottedGlobeTexture() {
  const rand = mulberry32(808);
  const dots = [];
  for (let k = 0; k < 140; k++) {
    dots.push({ x: rand(), y: rand(), r: 0.008 + rand() * 0.009 });
  }
  return makeDataTexture(256, 128, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        let cr = 232, cg = 230, cb = 222;
        for (const dot of dots) {
          let dx = Math.abs(u - dot.x);
          if (dx > 0.5) dx = 1 - dx;
          const dy = (v - dot.y) * 0.6;
          if (dx * dx + dy * dy < dot.r * dot.r) { cr = 86; cg = 92; cb = 102; break; }
        }
        const i = (y * w + x) * 4;
        data[i] = cr; data[i + 1] = cg; data[i + 2] = cb; data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 9. Soft Overcast Nordic Sky Texture for VELUX Skylight Glass
export function createSkyGlassTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const cloud = Math.sin(u * 6.5 + v * 3.2) * 10 + Math.cos(u * 13 - v * 9) * 6 + Math.sin(v * 5) * 8;
        const horizon = v * 16;
        const i = (y * w + x) * 4;
        data[i] = clampByte(216 + cloud * 0.7 - horizon * 0.3);
        data[i + 1] = clampByte(226 + cloud * 0.7 - horizon * 0.2);
        data[i + 2] = clampByte(238 + cloud * 0.6);
        data[i + 3] = 235;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// ==================== MAIN FLOOR TEXTURES (IMG_0365.MP4) ====================

// 10. Traditional Burgundy / Navy Oriental Rug (Dining Room & Master Bedroom)
export function createOrientalRugTexture(crimson = false) {
  const rand = mulberry32(crimson ? 911 : 909);
  return makeDataTexture(256, 384, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const weave = (rand() - 0.5) * 12;
        const dx = Math.abs(u - 0.5);
        const dy = Math.abs(v - 0.5);

        let cr = crimson ? 152 : 96;
        let cg = crimson ? 34 : 32;
        let cb = crimson ? 46 : 48;

        // Outer border frames
        if (dx > 0.42 || dy > 0.44) {
          cr = 44; cg = 42; cb = 62;
          if (((Math.floor(u * 28) + Math.floor(v * 40)) & 1) === 0) {
            cr = 198; cg = 166; cb = 112;
          }
        } else if (dx > 0.37 || dy > 0.39) {
          cr = 216; cg = 198; cb = 165;
        } else {
          // Geometric diamond medallions in center field
          const mx = ((u * 4) % 1) - 0.5;
          const my = ((v * 6) % 1) - 0.5;
          const md = Math.abs(mx) + Math.abs(my);
          if (md < 0.24) {
            cr = 38; cg = 44; cb = 68;
          } else if (md < 0.34) {
            cr = 208; cg = 182; cb = 142;
          } else if (Math.abs(dx) + Math.abs(dy) < 0.26) {
            cr = 214; cg = 192; cb = 158;
          }
        }

        const i = (y * w + x) * 4;
        data[i] = clampByte(cr + weave);
        data[i + 1] = clampByte(cg + weave);
        data[i + 2] = clampByte(cb + weave);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 11. Jigsaw Puzzle Surface on Oval Dining Table
export function createPuzzleTableTexture() {
  const rand = mulberry32(920);
  const scatter = [];
  for (let k = 0; k < 420; k++) {
    scatter.push({
      x: 0.1 + rand() * 0.8,
      y: 0.1 + rand() * 0.8,
      r: 0.008 + rand() * 0.011,
      c: [
        [215, 198, 165],
        [120, 162, 196],
        [186, 132, 118],
        [142, 174, 132],
        [232, 224, 210],
      ][Math.floor(rand() * 5)],
    });
  }

  return makeDataTexture(512, 512, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        // Warm light-oak dining tabletop wood
        const grain = Math.sin(u * 30 + Math.sin(v * 5) * 1.6) * 8 + (rand() - 0.5) * 4;
        let cr = 204 + grain, cg = 154 + grain * 0.7, cb = 92 + grain * 0.4;

        // Half-assembled rectangular jigsaw puzzle frame in middle-north of table
        if (u > 0.24 && u < 0.76 && v > 0.18 && v < 0.62) {
          const border = (u < 0.27 || u > 0.73 || v < 0.21 || v > 0.59);
          const assembled = (v < 0.46 && u > 0.27 && u < 0.62);
          if (border || assembled) {
            const tile = Math.sin(u * 90) * Math.cos(v * 90) * 14;
            cr = 152 + Math.sin(u * 14) * 35 + tile;
            cg = 178 + Math.cos(v * 12) * 28 + tile;
            cb = 208 + Math.sin((u + v) * 10) * 24 + tile;
          }
        }

        const i = (y * w + x) * 4;
        data[i] = clampByte(cr);
        data[i + 1] = clampByte(cg);
        data[i + 2] = clampByte(cb);
        data[i + 3] = 255;
      }
    }
    // Paint scattered loose puzzle pieces around the edges of the oval table
    for (const p of scatter) {
      const cx = Math.floor(p.x * w);
      const cy = Math.floor(p.y * h);
      const rad = Math.max(2, Math.floor(p.r * w));
      for (let dy = -rad; dy <= rad; dy++) {
        for (let dx = -rad; dx <= rad; dx++) {
          if (dx * dx + dy * dy > rad * rad) continue;
          const px = cx + dx, py = cy + dy;
          if (px < 0 || px >= w || py < 0 || py >= h) continue;
          const i = (py * w + px) * 4;
          data[i] = p.c[0];
          data[i + 1] = p.c[1];
          data[i + 2] = p.c[2];
        }
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 12. Zebra-Stripe Throw Blanket (on black recliner under stairs)
export function createZebraThrowTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const wave = Math.sin(u * 26 + Math.sin(v * 10) * 2.6 + Math.cos(u * 8 - v * 6) * 1.4);
        const stripe = wave > 0.12 ? 228 : 34;
        const i = (y * w + x) * 4;
        data[i] = stripe;
        data[i + 1] = stripe - 3;
        data[i + 2] = stripe - 6;
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2, repeatY: 2, isColor: true });
}

// 13. Glossy White Bathroom Wall Tiles & Dark Slate Floor Tiles
export function createBathroomWallTileTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const vy = (y / h) * 4;
      const ly = vy - Math.floor(vy);
      for (let x = 0; x < w; x++) {
        const ux = (x / w) * 4;
        const lx = ux - Math.floor(ux);
        const grout = lx < 0.035 || lx > 0.965 || ly < 0.035 || ly > 0.965;
        const marble = Math.sin(x * 0.05 + Math.sin(y * 0.04) * 2) * 5;
        const c = grout ? 186 : clampByte(242 + marble);
        const i = (y * w + x) * 4;
        data[i] = c;
        data[i + 1] = c;
        data[i + 2] = clampByte(c - 3);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.5, repeatY: 3.0, isColor: true });
}

export function createBathroomFloorTileTexture() {
  const rand = mulberry32(930);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const vy = (y / h) * 4;
      const ly = vy - Math.floor(vy);
      for (let x = 0; x < w; x++) {
        const ux = (x / w) * 3;
        const lx = ux - Math.floor(ux);
        const grout = lx < 0.035 || lx > 0.965 || ly < 0.035 || ly > 0.965;
        const n = (rand() - 0.5) * 6;
        const i = (y * w + x) * 4;
        if (grout) {
          data[i] = 42; data[i + 1] = 36; data[i + 2] = 34;
        } else {
          data[i] = clampByte(66 + n);
          data[i + 1] = clampByte(56 + n);
          data[i + 2] = clampByte(52 + n);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1.5, repeatY: 2.2, isColor: true });
}

// 14. Framed World Map Artwork (Bedroom 1 above bed)
export function createWorldMapTexture() {
  return makeDataTexture(256, 160, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        // Dark navy ocean + warm tan continents silhouette
        let cr = 48, cg = 58, cb = 74;
        const continents = [
          [0.22, 0.34, 0.12, 0.16], // N America
          [0.30, 0.66, 0.07, 0.18], // S America
          [0.52, 0.30, 0.09, 0.10], // Europe
          [0.53, 0.56, 0.09, 0.19], // Africa
          [0.72, 0.36, 0.17, 0.16], // Asia
          [0.82, 0.72, 0.08, 0.09], // Australia
        ];
        for (const [cx, cy, rx, ry] of continents) {
          const d = ((u - cx) / rx) ** 2 + ((v - cy) / ry) ** 2;
          const coast = Math.sin(u * 35) * Math.cos(v * 35) * 0.25;
          if (d + coast < 1.0) { cr = 186; cg = 164; cb = 128; break; }
        }
        if (u < 0.05 || u > 0.95 || v < 0.07 || v > 0.93) {
          cr = 225; cg = 222; cb = 216;
        }
        const i = (y * w + x) * 4;
        data[i] = cr; data[i + 1] = cg; data[i + 2] = cb; data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 15. Exterior Window Daylight View (East: Red Swedish house & driveway; West: Green lawn & hedge)
export function createExteriorViewTexture(side = 'east') {
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        let cr, cg, cb;
        if (v < 0.42) {
          // Overcast Nordic pale sky
          cr = 205 + v * 35; cg = 215 + v * 30; cb = 228 + v * 20;
        } else if (side === 'east') {
          // Falu red Swedish neighbor house + white trim + green grass
          if (v > 0.42 && v < 0.72 && u > 0.22 && u < 0.78) {
            cr = 178; cg = 54; cb = 48;
            if (Math.abs(u - 0.5) < 0.06 && v > 0.50 && v < 0.64) { cr = 235; cg = 238; cb = 240; }
          } else {
            cr = 92; cg = 138; cb = 68;
          }
        } else {
          // West view: tan hedge/fence + lush green lawn
          if (v < 0.62) { cr = 158; cg = 148; cb = 96; }
          else { cr = 104; cg = 162; cb = 64; }
        }
        const i = (y * w + x) * 4;
        data[i] = clampByte(cr);
        data[i + 1] = clampByte(cg);
        data[i + 2] = clampByte(cb);
        data[i + 3] = 240;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// ==================== NORTH WING & SUNROOM TEXTURES (IMG_0366.MP4) ====================

// 16. Red Brick Wall Texture (Sunroom Conservatory North wall)
export function createRedBrickTexture() {
  const rand = mulberry32(960);
  const rows = 16;
  const cols = 6;
  const brickTones = Array.from({ length: rows * cols }, () => [
    (rand() - 0.5) * 34,
    (rand() - 0.5) * 18,
    (rand() - 0.5) * 12,
  ]);

  return makeDataTexture(512, 512, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * rows;
      const r = Math.floor(v) % rows;
      const lv = v - Math.floor(v);
      for (let x = 0; x < w; x++) {
        const u = ((x / w) * cols + (r & 1 ? 0.5 : 0)) % cols;
        const c = Math.floor(u) % cols;
        const lu = u - Math.floor(u);
        const mortar = lv < 0.12 || lv > 0.94 || lu < 0.045 || lu > 0.975;
        const grain = (rand() - 0.5) * 10;
        const i = (y * w + x) * 4;
        if (mortar) {
          data[i] = clampByte(176 + grain * 0.6);
          data[i + 1] = clampByte(170 + grain * 0.6);
          data[i + 2] = clampByte(160 + grain * 0.6);
        } else {
          const t = brickTones[r * cols + c];
          data[i] = clampByte(162 + t[0] + grain);
          data[i + 1] = clampByte(78 + t[1] + grain * 0.6);
          data[i + 2] = clampByte(56 + t[2] + grain * 0.4);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.2, repeatY: 1.4, isColor: true });
}

// 17. Diagonal 45-Degree Terracotta Floor Tiles (Sunroom Conservatory floor!)
export function createTerracottaTileTexture() {
  const rand = mulberry32(962);
  return makeDataTexture(512, 512, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        // 45-degree rotated tile coordinates
        const p = (u + v) * 6.0;
        const q = (u - v + 4.0) * 6.0;
        const lp = p - Math.floor(p);
        const lq = q - Math.floor(q);
        const grout = lp < 0.045 || lp > 0.955 || lq < 0.045 || lq > 0.955;
        const tileId = ((Math.floor(p) * 17 + Math.floor(q) * 31) & 15) - 7;
        const n = (rand() - 0.5) * 9 + Math.sin(u * 20 + v * 15) * 4;
        const i = (y * w + x) * 4;
        if (grout) {
          data[i] = 128; data[i + 1] = 114; data[i + 2] = 104;
        } else {
          data[i] = clampByte(184 + tileId * 1.4 + n);
          data[i + 1] = clampByte(108 + tileId * 1.0 + n * 0.7);
          data[i + 2] = clampByte(78 + tileId * 0.7 + n * 0.5);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.2, repeatY: 1.4, isColor: true });
}

// 18. Black & White Diagonal Checkerboard Tiles (Front Entry Foyer)
export function createCheckerTileTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = y / h;
      for (let x = 0; x < w; x++) {
        const u = x / w;
        const p = (u + v) * 4.0;
        const q = (u - v + 4.0) * 4.0;
        const lp = p - Math.floor(p);
        const lq = q - Math.floor(q);
        const grout = lp < 0.035 || lp > 0.965 || lq < 0.035 || lq > 0.965;
        const isBlack = ((Math.floor(p) + Math.floor(q)) & 1) === 0;
        const c = grout ? 148 : isBlack ? 34 : 234;
        const i = (y * w + x) * 4;
        data[i] = c; data[i + 1] = c; data[i + 2] = isBlack ? c + 4 : c - 6; data[i + 3] = 255;
      }
    }
  }, { repeatX: 1.2, repeatY: 1.5, isColor: true });
}

// 19. Dark Matte Slate Floor Tiles (Kitchen & Main Bathroom)
export function createSlateTileTexture(base = 64, tilesX = 4, tilesY = 4) {
  const rand = mulberry32(970 + base);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * tilesY;
      const lv = v - Math.floor(v);
      for (let x = 0; x < w; x++) {
        const u = (x / w) * tilesX;
        const lu = u - Math.floor(u);
        const grout = lu < 0.025 || lu > 0.975 || lv < 0.025 || lv > 0.975;
        const cloud = Math.sin(x * 0.07 + Math.cos(y * 0.06) * 2) * 5 + (rand() - 0.5) * 6;
        const c = grout ? base - 16 : clampByte(base + cloud);
        const i = (y * w + x) * 4;
        data[i] = c; data[i + 1] = clampByte(c + 2); data[i + 2] = clampByte(c + 6); data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.2, repeatY: 2.4, isColor: true });
}

// 20. Dark Brown Vertical Wood Paneling (Living Room TV & China Cabinet Accent Walls)
export function createDarkPanelingTexture() {
  const rand = mulberry32(975);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 14;
        const lu = u - Math.floor(u);
        const groove = lu < 0.07 || lu > 0.93;
        const g = Math.sin(y * 0.08 + x * 0.3) * 4 + (rand() - 0.5) * 5;
        const i = (y * w + x) * 4;
        if (groove) {
          data[i] = 32; data[i + 1] = 24; data[i + 2] = 18;
        } else {
          data[i] = clampByte(66 + g);
          data[i + 1] = clampByte(50 + g * 0.8);
          data[i + 2] = clampByte(38 + g * 0.6);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.0, repeatY: 1.0, isColor: true });
}

// 21. Rich Weathered Dark-Brown Wooden Garden Deck Planks (gar_09, gar_10, cal_west_full!)
// horizontal=false -> planks run along Z (North-South on +Y top face); horizontal=true -> East-West
export function createDeckPlankTexture(horizontal = false) {
  const rand = mulberry32(horizontal ? 981 : 980);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const primary = horizontal ? (y / h) * 12 : (x / w) * 12;
        const along = horizontal ? x : y;
        const local = primary - Math.floor(primary);
        const boardIdx = Math.floor(primary);
        const boardTone = ((boardIdx * 17 + 5) % 19) - 9;
        const gap = local < 0.075 || local > 0.935;
        const grain =
          Math.sin(along * 0.045 + Math.sin(primary * 4.2) * 1.6) * 5.5 +
          Math.sin(primary * 24 + along * 0.02) * 2.2 +
          (rand() - 0.5) * 5.5;
        const i = (y * w + x) * 4;
        if (gap) {
          data[i] = 28; data[i + 1] = 23; data[i + 2] = 19;
        } else {
          data[i] = clampByte(88 + boardTone + grain);
          data[i + 1] = clampByte(72 + boardTone * 0.85 + grain * 0.85);
          data[i + 2] = clampByte(58 + boardTone * 0.72 + grain * 0.72);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 3.2, repeatY: 3.2, isColor: true });
}

// 22. Striped Scandinavian Kitchen Runner Rug
export function createKitchenRunnerTexture() {
  const rand = mulberry32(985);
  return makeDataTexture(128, 512, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * 14;
      const band = Math.floor(v) % 3;
      const base = band === 0 ? [216, 212, 204] : band === 1 ? [168, 166, 162] : [232, 229, 222];
      for (let x = 0; x < w; x++) {
        const weave = ((x + y) & 1 ? 4 : -4) + (rand() - 0.5) * 6;
        const i = (y * w + x) * 4;
        data[i] = clampByte(base[0] + weave);
        data[i + 1] = clampByte(base[1] + weave);
        data[i + 2] = clampByte(base[2] + weave);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// ==================== EXTERIOR, ROOF & GARDEN TEXTURES (IMG_0368.MP4) ====================

// 23. Classic Swedish Butter-Yellow Vertical Board-and-Batten Siding (Lockläktpanel, ~145mm pitch)
export function createYellowSidingTexture() {
  const rand = mulberry32(1010);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 12; // 12 vertical battens per tile
        const lu = u - Math.floor(u);
        const grain = Math.sin(y * 0.05 + x * 0.2) * 3 + (rand() - 0.5) * 4;
        let shade = 0;
        if (lu < 0.14) shade = -26;       // crisp shadow under batten edge
        else if (lu < 0.36) shade = 12;   // raised vertical batten face
        else if (lu < 0.44) shade = -14;  // right batten bevel shadow
        const i = (y * w + x) * 4;
        // Authentic Swedish pale butter-yellow (#e2d085)
        data[i] = clampByte(226 + shade + grain);
        data[i + 1] = clampByte(208 + shade * 0.92 + grain);
        data[i + 2] = clampByte(132 + shade * 0.72 + grain * 0.6);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.0, repeatY: 1.0, isColor: true });
}

// 24. Black/Charcoal Swedish 2-Wave Concrete Roof Tiles (Benders Palema, 300mm cover width)
export function createConcreteRoofTileTexture() {
  const rand = mulberry32(1020);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * 8; // 8 horizontal courses
      const lv = v - Math.floor(v);
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 10; // 10 tile wave columns
        const wave = Math.sin(u * Math.PI * 2) * 16;
        const courseShadow = lv < 0.15 ? -22 : lv > 0.88 ? 8 : 0;
        const n = (rand() - 0.5) * 6;
        const c = clampByte(48 + wave + courseShadow + n);
        const i = (y * w + x) * 4;
        data[i] = c;
        data[i + 1] = clampByte(c + 2);
        data[i + 2] = clampByte(c + 5);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 4.5, repeatY: 2.0, isColor: true });
}

// 25. Black Monocrystalline Solar Panel Grid Texture
export function createSolarPanelTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * 10;
      const lv = v - Math.floor(v);
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 6;
        const lu = u - Math.floor(u);
        const border = x < 4 || x > w - 5 || y < 4 || y > h - 5;
        const grid = lu < 0.04 || lv < 0.04;
        const i = (y * w + x) * 4;
        if (border) {
          data[i] = 26; data[i + 1] = 28; data[i + 2] = 32;
        } else if (grid) {
          data[i] = 56; data[i + 1] = 66; data[i + 2] = 84;
        } else {
          data[i] = 22; data[i + 1] = 28; data[i + 2] = 40;
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 26. Seamless Lush Nordic Autumn/Winter Green Lawn Grass with Subtle Moss & Soft Fallen Leaves
export function createLawnGrassTexture() {
  const rand = mulberry32(1030);
  const leaves = [];
  for (let k = 0; k < 42; k++) {
    leaves.push({ x: rand() * 512, y: rand() * 512, r: 1.3 + rand() * 1.4, dark: rand() > 0.45 });
  }
  return makeDataTexture(512, 512, (data, w, h) => {
    const TAU = Math.PI * 2;
    for (let y = 0; y < h; y++) {
      const ny = (y / h) * TAU;
      for (let x = 0; x < w; x++) {
        const nx = (x / w) * TAU;
        const patch =
          Math.sin(nx * 2 + Math.cos(ny * 2) * 1.4) * 11 +
          Math.cos(ny * 3 - nx * 2) * 7 +
          Math.sin(nx * 5 + ny * 4) * 4;
        const blade = (rand() - 0.5) * 20;
        let r = 82 + patch * 0.65 + blade * 0.58;
        let g = 130 + patch * 0.85 + blade * 0.82;
        let b = 36 + patch * 0.25 + blade * 0.28;
        for (let k = 0; k < leaves.length; k++) {
          const lf = leaves[k];
          let dx = Math.abs(x - lf.x);
          let dy = Math.abs(y - lf.y);
          if (dx > w * 0.5) dx = w - dx;
          if (dy > h * 0.5) dy = h - dy;
          const d2 = dx * dx + dy * dy;
          if (d2 < lf.r * lf.r) {
            const blend = 0.65 * (1 - Math.sqrt(d2) / lf.r);
            const lr = lf.dark ? 78 : 104;
            const lg = lf.dark ? 62 : 78;
            const lb = lf.dark ? 38 : 42;
            r = r * (1 - blend) + lr * blend;
            g = g * (1 - blend) + lg * blend;
            b = b * (1 - blend) + lb * blend;
            break;
          }
        }
        const i = (y * w + x) * 4;
        data[i] = clampByte(r);
        data[i + 1] = clampByte(g);
        data[i + 2] = clampByte(b);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 7.0, repeatY: 8.2, isColor: true });
}

// 27. Seamless Warm Reddish-Brown Damp Nordic Driveway Asphalt / Porphyry Surface (gar_01, gar_16, gar_18!)
export function createAsphaltTexture() {
  const rand = mulberry32(1040);
  return makeDataTexture(256, 256, (data, w, h) => {
    const TAU = Math.PI * 2;
    for (let y = 0; y < h; y++) {
      const ny = (y / h) * TAU;
      for (let x = 0; x < w; x++) {
        const nx = (x / w) * TAU;
        const grain = (rand() - 0.5) * 22;
        const damp =
          Math.sin(nx * 2 + Math.cos(ny * 2) * 1.2) * 6.5 +
          Math.cos(ny * 3 + nx * 2) * 4.0;
        const speck = rand() > 0.91 ? 16 : 0;
        const i = (y * w + x) * 4;
        data[i] = clampByte(106 + damp + grain + speck * 0.8);
        data[i + 1] = clampByte(86 + damp * 0.85 + grain + speck * 0.7);
        data[i + 2] = clampByte(80 + damp * 0.8 + grain + speck * 0.6);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 3.5, repeatY: 4.5, isColor: true });
}

// 27b. Seamless Lichen & Moss-Mottled Front Porch #45 Stone Paver Apron (gar_18, gar_19, gar_20!)
export function createMossyPaverTexture() {
  const rand = mulberry32(1045);
  return makeDataTexture(256, 256, (data, w, h) => {
    const TAU = Math.PI * 2;
    for (let y = 0; y < h; y++) {
      const v = (y / h) * 6;
      const lv = v - Math.floor(v);
      const ny = (y / h) * TAU;
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 6;
        const lu = u - Math.floor(u);
        const nx = (x / w) * TAU;
        const joint = lu < 0.045 || lu > 0.955 || lv < 0.045 || lv > 0.955;
        const n = (rand() - 0.5) * 18;
        const lichenField =
          Math.sin(nx * 3 + Math.cos(ny * 2) * 1.8) +
          Math.cos(ny * 4 - nx * 2) * 0.7 +
          Math.sin(nx * 5 + ny * 5) * 0.45;
        let r = 104 + n, g = 92 + n, b = 82 + n;
        if (joint) {
          r = 68 + n * 0.5; g = 82 + n * 0.5; b = 52 + n * 0.5;
        } else if (lichenField > 0.85) {
          r = 162 + n * 0.6; g = 176 + n * 0.6; b = 142 + n * 0.6;
        } else if (lichenField > 0.35) {
          r = 120 + n * 0.7; g = 126 + n * 0.7; b = 96 + n * 0.7;
        }
        const i = (y * w + x) * 4;
        data[i] = clampByte(r);
        data[i + 1] = clampByte(g);
        data[i + 2] = clampByte(b);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.2, repeatY: 1.4, isColor: true });
}

// 28. Seamless Dense Trimmed Green Thuja Perimeter Hedge & Winter Copper-Mahogany Front Beech Hedge
export function createHedgeTexture(reddish = false) {
  const rand = mulberry32(reddish ? 1055 : 1050);
  return makeDataTexture(256, 256, (data, w, h) => {
    const TAU = Math.PI * 2;
    for (let y = 0; y < h; y++) {
      const ny = (y / h) * TAU;
      for (let x = 0; x < w; x++) {
        const nx = (x / w) * TAU;
        const cl =
          Math.sin(nx * 5 + Math.cos(ny * 4) * 1.4) * 8 +
          Math.cos(ny * 6 - nx * 3) * 6 +
          Math.sin(nx * 11 + ny * 9) * 4;
        const leaf = (rand() - 0.5) * 34 + cl;
        const i = (y * w + x) * 4;
        if (reddish) {
          data[i] = clampByte(116 + leaf);
          data[i + 1] = clampByte(48 + leaf * 0.52);
          data[i + 2] = clampByte(32 + leaf * 0.36);
        } else {
          data[i] = clampByte(84 + leaf * 0.65);
          data[i + 1] = clampByte(96 + leaf * 0.76);
          data[i + 2] = clampByte(36 + leaf * 0.34);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 4.5, repeatY: 1.8, isColor: true });
}

// 29. Concrete Patio Paver Slabs (Carport, Greenhouse Floor & Deck Border)
export function createConcretePaverTexture() {
  const rand = mulberry32(1060);
  return makeDataTexture(256, 256, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      const v = (y / h) * 4;
      const lv = v - Math.floor(v);
      for (let x = 0; x < w; x++) {
        const u = (x / w) * 4;
        const lu = u - Math.floor(u);
        const joint = lu < 0.035 || lu > 0.965 || lv < 0.035 || lv > 0.965;
        const n = (rand() - 0.5) * 14;
        const c = joint ? 82 : clampByte(138 + n);
        const i = (y * w + x) * 4;
        data[i] = c; data[i + 1] = clampByte(c - 2); data[i + 2] = clampByte(c - 6); data[i + 3] = 255;
      }
    }
  }, { repeatX: 2.0, repeatY: 2.0, isColor: true });
}

// 30. House Number "45" Sign on Butter-Yellow Siding Pediment
export function createHouseNumber45Texture() {
  // Crisp bitmap for "45" on butter-yellow background
  const glyphs = {
    '4': [
      '000110',
      '001110',
      '011010',
      '110010',
      '111111',
      '000010',
      '000010',
      '000010',
    ],
    '5': [
      '111111',
      '110000',
      '110000',
      '111110',
      '000011',
      '000011',
      '110011',
      '011110',
    ],
  };
  return makeDataTexture(128, 64, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        data[i] = 226; data[i + 1] = 208; data[i + 2] = 132; data[i + 3] = 255;
      }
    }
    const drawGlyph = (g, ox, oy, scale) => {
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < g[r].length; c++) {
          if (g[r][c] !== '1') continue;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              const px = ox + c * scale + dx;
              // flipY=false DataTexture maps y=0 to bottom UV v=0, so flip Y for upright "45"!
              const py = (64 - 1) - (oy + r * scale + dy);
              if (px < 0 || px >= 128 || py < 0 || py >= 64) continue;
              const i = (py * 128 + px) * 4;
              data[i] = 32; data[i + 1] = 34; data[i + 2] = 38; data[i + 3] = 255;
            }
          }
        }
      }
    };
    drawGlyph(glyphs['4'], 24, 12, 5);
    drawGlyph(glyphs['5'], 70, 12, 5);
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 31. Corrugated Black Metal Roof Sheet Texture (Garage & Carport TRP-20 profile)
export function createCorrugatedRoofTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    const rand = mulberry32(811);
    for (let y = 0; y < h; y++) {
      // Ribs running along X (down the East/West roof slopes) -> periodic wave along Y (Z axis on roof!)
      const rib = Math.sin((y / h) * Math.PI * 2 * 18);
      const highlight = rib > 0.35 ? 14 : rib < -0.35 ? -10 : 0;
      for (let x = 0; x < w; x++) {
        const n = (rand() - 0.5) * 5;
        const c = clampByte(34 + highlight + n);
        const i = (y * w + x) * 4;
        data[i] = c; data[i + 1] = clampByte(c + 2); data[i + 2] = clampByte(c + 5); data[i + 3] = 255;
      }
    }
  }, { repeatX: 1.0, repeatY: 2.2, isColor: true });
}

// 32. Diagonal 45-Deg Warm Cream/Beige Ceramic Vestibule Tiles (aud_foyer.jpg & kent_3.jpg!)
export function createBeigeDiagonalTileTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    const rand = mulberry32(821);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        // 45-degree rotated tile grid (~30 cm tiles)
        const u = ((x + y) / w) * 3.0;
        const v = ((x - y + h) / h) * 3.0;
        const fu = u - Math.floor(u);
        const fv = v - Math.floor(v);
        const grout = fu < 0.032 || fu > 0.968 || fv < 0.032 || fv > 0.968;
        const tileId = Math.floor(u) * 13 + Math.floor(v) * 7;
        const tileShade = ((tileId % 5) - 2) * 3.5;
        const n = (rand() - 0.5) * 6;
        const i = (y * w + x) * 4;
        if (grout) {
          data[i] = 158; data[i + 1] = 152; data[i + 2] = 140; data[i + 3] = 255;
        } else {
          data[i] = clampByte(224 + tileShade + n);
          data[i + 1] = clampByte(212 + tileShade + n);
          data[i + 2] = clampByte(188 + tileShade + n);
          data[i + 3] = 255;
        }
      }
    }
  }, { repeatX: 1.2, repeatY: 2.0, isColor: true });
}

// 33. Painterly Blue, White & Gold Abstract Canvas above Foyer Green Bench (foyer_5.jpg & kent_3.jpg!)
export function createFoyerAbstractArtTexture() {
  return makeDataTexture(128, 128, (data, w, h) => {
    const rand = mulberry32(831);
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const wave1 = Math.sin(nx * 5.2 + ny * 3.1) * 0.5 + 0.5;
        const wave2 = Math.cos(nx * 8.4 - ny * 6.2) * 0.5 + 0.5;
        const n = (rand() - 0.5) * 14;
        let r = 232, g = 228, b = 216;
        if (wave1 > 0.52 && nx > 0.14 && nx < 0.88 && ny > 0.14 && ny < 0.88) {
          r = 68 + wave2 * 42;
          g = 128 + wave2 * 48;
          b = 172 + wave2 * 36;
        } else if (wave2 > 0.68 && nx > 0.18 && nx < 0.82) {
          r = 212 + wave1 * 22;
          g = 174 + wave1 * 20;
          b = 98 + wave1 * 18;
        }
        const i = (y * w + x) * 4;
        data[i] = clampByte(r + n);
        data[i + 1] = clampByte(g + n);
        data[i + 2] = clampByte(b + n);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 34. Smooth Mottled Dark-Grey Wet-Room Concrete Floor (Main Bathroom, bath_1 & bath_6!)
export function createMottledConcreteFloorTexture() {
  return makeDataTexture(256, 256, (data, w, h) => {
    const rand = mulberry32(841);
    for (let y = 0; y < h; y++) {
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        // Soft cloud-like mottled concrete patina (seamless periodic waves + fine speckle)
        const m1 = Math.sin(nx * Math.PI * 2 * 2 + Math.cos(ny * Math.PI * 2 * 2)) * 11;
        const m2 = Math.cos(ny * Math.PI * 2 * 3 - nx * Math.PI * 2 * 2) * 8;
        const m3 = Math.sin((nx + ny) * Math.PI * 2 * 5) * 4;
        const n = (rand() - 0.5) * 10;
        const c = clampByte(104 + m1 + m2 + m3 + n);
        const i = (y * w + x) * 4;
        data[i] = c;
        data[i + 1] = clampByte(c + 2);
        data[i + 2] = clampByte(c + 5);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1.4, repeatY: 1.2, isColor: true });
}

// 35. Painterly Nordic Landscape & Seascape Paintings for Living Room (lake, seascape, village!)
export function createNordicLandscapeTexture(variant = 'lake') {
  const seed = variant === 'lake' ? 851 : variant === 'seascape' ? 861 : 871;
  return makeDataTexture(128, 96, (data, w, h) => {
    const rand = mulberry32(seed);
    for (let y = 0; y < h; y++) {
      // flipY=false -> y=0 is bottom (foreground), y=h-1 is top (sky!)
      const ny = y / h;
      for (let x = 0; x < w; x++) {
        const nx = x / w;
        const n = (rand() - 0.5) * 14;
        const hill = 0.48 + Math.sin(nx * 4.5 + seed) * 0.08 + Math.cos(nx * 9.0) * 0.03;
        let r, g, b;
        if (variant === 'lake') {
          if (ny > hill + 0.08) {
            // Soft Nordic sky with warm clouds
            const cl = Math.sin(nx * 7 + ny * 5) * 16;
            r = 166 + cl; g = 190 + cl; b = 212 + cl * 0.6;
          } else if (ny > hill - 0.06) {
            // Distant pine treeline
            r = 46; g = 82; b = 52;
          } else if (ny > 0.24 && nx > 0.16 && nx < 0.84) {
            // Calm blue-silver lake water
            const rip = Math.sin(ny * 40 + nx * 6) * 8;
            r = 96 + rip; g = 136 + rip; b = 164 + rip;
          } else {
            // Lush green & golden foreground meadow
            r = 74 + Math.sin(nx * 14) * 14; g = 114 + Math.cos(ny * 10) * 12; b = 54;
          }
        } else if (variant === 'seascape') {
          if (ny > 0.52) {
            const cl = Math.cos(nx * 6 + ny * 4) * 18;
            r = 178 + cl; g = 192 + cl; b = 204 + cl * 0.8;
          } else if (ny > 0.28) {
            const wave = Math.sin(ny * 35 + nx * 9) * 10;
            r = 68 + wave; g = 108 + wave; b = 128 + wave;
          } else {
            // Rocky Nordic coast
            r = 126 + Math.sin(nx * 12) * 18; g = 114 + Math.sin(nx * 12) * 14; b = 96;
          }
        } else {
          // Warm coastal village landscape (liv_2.jpg!)
          if (ny > 0.55) {
            r = 152; g = 182; b = 208;
          } else if (ny > 0.36 && nx > 0.22 && nx < 0.72) {
            // Warm terracotta/ochre roofs & stone cottages
            r = 164 + (nx > 0.45 ? -20 : 20); g = 112; b = 72;
          } else if (ny > 0.22) {
            r = 66; g = 98; b = 58;
          } else {
            r = 158; g = 148; b = 132;
          }
        }
        const i = (y * w + x) * 4;
        data[i] = clampByte(r + n);
        data[i + 1] = clampByte(g + n);
        data[i + 2] = clampByte(b + n);
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 36. Dark-Grey Swedish Freestanding Parcel Mailbox Front with Silver "45" Numerals (gar_18!)
export function createMailbox45Texture() {
  const glyphs = {
    '4': ['00110', '01110', '11010', '11111', '00010', '00010', '00010'],
    '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  };
  return makeDataTexture(128, 256, (data, w, h) => {
    const rand = mulberry32(1070);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = (rand() - 0.5) * 6;
        const i = (y * w + x) * 4;
        // Charcoal metallic mailbox body
        let r = 58 + n, g = 62 + n, b = 68 + n;
        // Mail slot flap near top (flipY=false -> top is high y)
        if (y > 196 && y < 224 && x > 18 && x < 110) {
          r = 40; g = 43; b = 48;
          if (y > 218 || y < 200) { r = 92; g = 96; b = 104; }
        }
        // Keyhole badge below numerals
        const dx = x - 64, dy = y - 108;
        if (dx * dx + dy * dy < 30) { r = 178; g = 184; b = 192; }
        if (dx * dx + dy * dy < 8) { r = 28; g = 30; b = 34; }
        data[i] = clampByte(r); data[i + 1] = clampByte(g); data[i + 2] = clampByte(b); data[i + 3] = 255;
      }
    }
    const drawGlyph = (g, ox, oy, scale) => {
      for (let r = 0; r < g.length; r++) {
        for (let c = 0; c < g[r].length; c++) {
          if (g[r][c] !== '1') continue;
          for (let dy = 0; dy < scale; dy++) {
            for (let dx = 0; dx < scale; dx++) {
              const px = ox + c * scale + dx;
              const py = (256 - 1) - (oy + r * scale + dy);
              if (px < 0 || px >= 128 || py < 0 || py >= 256) continue;
              const i = (py * 128 + px) * 4;
              data[i] = 205; data[i + 1] = 210; data[i + 2] = 216; data[i + 3] = 255;
            }
          }
        }
      }
    };
    drawGlyph(glyphs['4'], 36, 94, 4);
    drawGlyph(glyphs['5'], 68, 94, 4);
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 37. Dark-Grey Wheelie Trash Bin Front with White Numeral ("1" or "2", gar_01!)
export function createBinNumberTexture(digit = '2') {
  const glyphs = {
    '1': ['0110', '1010', '0010', '0010', '0010', '1111'],
    '2': ['0110', '1001', '0001', '0010', '0100', '1111'],
  };
  const g = glyphs[digit] || glyphs['2'];
  return makeDataTexture(128, 128, (data, w, h) => {
    const rand = mulberry32(digit === '1' ? 1081 : 1082);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const n = (rand() - 0.5) * 6;
        const i = (y * w + x) * 4;
        data[i] = clampByte(58 + n);
        data[i + 1] = clampByte(62 + n);
        data[i + 2] = clampByte(68 + n);
        data[i + 3] = 255;
      }
    }
    for (let r = 0; r < g.length; r++) {
      for (let c = 0; c < g[r].length; c++) {
        if (g[r][c] !== '1') continue;
        for (let dy = 0; dy < 4; dy++) {
          for (let dx = 0; dx < 4; dx++) {
            const px = 92 + c * 4 + dx;
            const py = (128 - 1) - (16 + r * 4 + dy);
            if (px < 0 || px >= 128 || py < 0 || py >= 128) continue;
            const i = (py * 128 + px) * 4;
            data[i] = 236; data[i + 1] = 238; data[i + 2] = 242; data[i + 3] = 255;
          }
        }
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}

// 38. Swedish White Vehicle License Plate with Blue EU Stripe (gar_01, gar_16!)
export function createLicensePlateTexture() {
  return makeDataTexture(128, 32, (data, w, h) => {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const border = x < 2 || x > w - 3 || y < 2 || y > h - 3;
        if (border) {
          data[i] = 24; data[i + 1] = 26; data[i + 2] = 30;
        } else if (x < 16) {
          data[i] = 28; data[i + 1] = 74; data[i + 2] = 168;
        } else {
          // Subtle generic alphanumeric blocks on white plate
          const inText = y > 8 && y < 23 && x > 24 && x < 116 && ((Math.floor((x - 24) / 11) !== 3) && ((x - 24) % 11 < 7));
          const c = inText ? 34 : 238;
          data[i] = c; data[i + 1] = c; data[i + 2] = clampByte(c + 4);
        }
        data[i + 3] = 255;
      }
    }
  }, { repeatX: 1, repeatY: 1, isColor: true });
}



