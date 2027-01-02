import * as THREE from 'three';

/**
 * High-Detail Direct Neighbors & Yards Builder around Villa #45.
 *
 * Models the 7 immediately adjacent / street-facing neighbor villas and their real yards
 * (hedges, fences, retaining walls, paver driveways, patios, porches, balconies, parked cars,
 * wheelie bins, shrubs, winter trees, and subtle landmarks like the NW neighbor's flagpole)
 * matched closely to local walkthrough & roof-window footage + calibrated LiDAR heights.
 *
 * Zero geo-coordinates or real street names; all coordinates are local relative meters.
 */

// ==================== PROCEDURAL SURFACE TEXTURES ====================
function makeVerticalSidingTexture(baseHex, lineHex, repeatX = 6, repeatY = 2) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  for (let x = 0; x < 128; x += 16) {
    ctx.fillStyle = lineHex;
    ctx.fillRect(x, 0, 2, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 2, 0, 2, 128);
    // Subtle wood plank variation
    ctx.fillStyle = (x / 16) % 2 === 0 ? 'rgba(0,0,0,0.025)' : 'rgba(255,255,255,0.02)';
    ctx.fillRect(x + 4, 0, 12, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  return tex;
}

function makeRoofTileTexture(baseHex, shadowHex) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  // Horizontal tile courses + vertical flutes
  for (let y = 0; y < 128; y += 16) {
    ctx.fillStyle = shadowHex;
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 12) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    ctx.fillRect(x, 0, 2, 128);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fillRect(x + 3, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(10, 6);
  return tex;
}

function makePaverTexture(baseHex = '#8d9096', mortarHex = '#6c7076') {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = mortarHex;
  ctx.fillRect(0, 0, 128, 128);
  const rows = 8;
  const cols = 4;
  const rh = 128 / rows;
  const cw = 128 / cols;
  for (let r = 0; r < rows; r++) {
    const off = (r % 2) * (cw / 2);
    for (let col = -1; col <= cols; col++) {
      const shade = ((r * 7 + col * 13) & 3) * 5 - 7;
      ctx.fillStyle = baseHex;
      ctx.fillRect(col * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      if (shade !== 0) {
        ctx.fillStyle = shade > 0 ? `rgba(255,255,255,${shade / 255})` : `rgba(0,0,0,${-shade / 255})`;
        ctx.fillRect(col * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 6);
  return tex;
}

function makeHedgeLeafTexture(c1, c2, c3) {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  ctx.fillStyle = c1;
  ctx.fillRect(0, 0, 128, 128);
  let seed = 1337;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 420; i++) {
    ctx.fillStyle = i % 3 === 0 ? c2 : c3;
    const x = rnd() * 128;
    const y = rnd() * 128;
    ctx.beginPath();
    ctx.ellipse(x, y, 2.5 + rnd() * 3.5, 1.8 + rnd() * 2.5, rnd() * 3.14, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 1.2);
  return tex;
}

// ==================== SHARED GEOMETRY HELPERS ====================
function makeGableRoofGeo(w, d, rise, overhang = 0.42) {
  const hw = d / 2 + overhang;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(0, rise);
  shape.lineTo(hw, 0);
  shape.closePath();
  const len = w + overhang * 2;
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false });
  geo.rotateY(Math.PI / 2);
  geo.translate(-len / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

function makeHippedRoofGeo(w, d, rise, overhang = 0.42) {
  const hx = w / 2 + overhang;
  const hz = d / 2 + overhang;
  const hr = Math.max(0.18, hx - hz * 0.80);
  const v0 = [-hx, 0, -hz];
  const v1 = [hx, 0, -hz];
  const v2 = [hx, 0, hz];
  const v3 = [-hx, 0, hz];
  const r0 = [-hr, rise, 0];
  const r1 = [hr, rise, 0];
  const tris = [
    ...v0, ...r0, ...v1, ...r0, ...r1, ...v1,
    ...v3, ...v2, ...r0, ...v2, ...r1, ...r0,
    ...v0, ...v3, ...r0, ...v2, ...v1, ...r1,
    ...v0, ...v1, ...v2, ...v0, ...v2, ...v3,
  ];
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tris, 3));
  geo.computeVertexNormals();
  return geo;
}

// Crisp recessed multi-pane Swedish window (white casing, sill, glazing, optional 2x2 or 3-bay muntins!)
function addDetailedWindow(parent, {
  x, y, z, w = 1.32, h = 1.24, axis = 'z', side = 1,
  panesX = 2, panesY = 2, trimMat, sillMat, glassMat,
}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (axis === 'x') g.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (side < 0) g.rotation.y = Math.PI;

  const fw = 0.085;
  const fd = 0.05;
  // Outer white casing (foder)
  const top = new THREE.Mesh(new THREE.BoxGeometry(w + fw * 2, fw, fd), trimMat);
  top.position.set(0, h / 2 + fw / 2, 0.025);
  const bot = new THREE.Mesh(new THREE.BoxGeometry(w + fw * 2, fw * 0.85, fd), trimMat);
  bot.position.set(0, -h / 2 - fw * 0.42, 0.025);
  const left = new THREE.Mesh(new THREE.BoxGeometry(fw, h, fd), trimMat);
  left.position.set(-w / 2 - fw / 2, 0, 0.025);
  const right = new THREE.Mesh(new THREE.BoxGeometry(fw, h, fd), trimMat);
  right.position.set(w / 2 + fw / 2, 0, 0.025);
  // Dark metal drip sill (fönsterbleck)
  const sill = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.028, 0.08), sillMat);
  sill.position.set(0, -h / 2 - 0.012, 0.052);
  sill.rotation.x = 0.14;
  // Glazed pane
  const pane = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.024), glassMat);
  pane.position.set(0, 0, 0.028);
  g.add(top, bot, left, right, sill, pane);

  // Crisp white sash muntins (spröjs)
  for (let i = 1; i < panesX; i++) {
    const mx = -w / 2 + (w * i) / panesX;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.036, h, 0.032), trimMat);
    bar.position.set(mx, 0, 0.036);
    g.add(bar);
  }
  for (let j = 1; j < panesY; j++) {
    const my = -h / 2 + (h * j) / panesY;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w, 0.032, 0.032), trimMat);
    bar.position.set(0, my, 0.036);
    g.add(bar);
  }
  parent.add(g);
}

// Front entrance door with frame, small glass upper light, handle & concrete step
function addEntranceDoor(parent, {
  x, y = 0.16, z, axis = 'z', side = 1, doorMat, trimMat, glassMat, stepMat, lampMat = null,
}) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  if (axis === 'x') g.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
  else if (side < 0) g.rotation.y = Math.PI;

  const dw = 0.96;
  const dh = 2.08;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(dw + 0.16, dh + 0.10, 0.055), trimMat);
  frame.position.set(0, dh / 2, 0.025);
  const leaf = new THREE.Mesh(new THREE.BoxGeometry(dw, dh, 0.04), doorMat);
  leaf.position.set(0, dh / 2, 0.042);
  const lite = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.72, 0.025), glassMat);
  lite.position.set(0, dh * 0.66, 0.056);
  const step = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.85), stepMat);
  step.position.set(0, -0.04, 0.42);
  step.receiveShadow = true;
  g.add(frame, leaf, lite, step);

  if (lampMat) {
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.22, 0.14), lampMat);
    lamp.position.set(dw / 2 + 0.22, 1.72, 0.08);
    g.add(lamp);
  }
  parent.add(g);
}

// Tapered trapezoidal clipped hedge (matches Villa #45's garden quality!) following terrain height
function buildTerrainHedge(x0, z0, x1, z1, { height = 1.4, baseW = 0.78, topW = 0.54, mat, sampleY, name }) {
  const len = Math.hypot(x1 - x0, z1 - z0);
  if (len < 0.3) return new THREE.Group();
  const segs = Math.max(1, Math.ceil(len / 5.0));
  const grp = new THREE.Group();
  grp.name = name || 'Neighbor_Hedge';

  const shape = new THREE.Shape();
  shape.moveTo(-baseW / 2, 0);
  shape.lineTo(baseW / 2, 0);
  shape.lineTo(topW / 2 + 0.04, height - 0.10);
  shape.lineTo(topW / 2 - 0.04, height);
  shape.lineTo(-topW / 2 + 0.04, height);
  shape.lineTo(-topW / 2 - 0.04, height - 0.10);
  shape.closePath();

  const ang = Math.atan2(x1 - x0, z1 - z0);
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const sx0 = x0 + (x1 - x0) * t0;
    const sz0 = z0 + (z1 - z0) * t0;
    const sx1 = x0 + (x1 - x0) * t1;
    const sz1 = z0 + (z1 - z0) * t1;
    const slen = Math.hypot(sx1 - sx0, sz1 - sz0) + 0.08;
    const mx = (sx0 + sx1) / 2;
    const mz = (sz0 + sz1) / 2;
    const my = Math.min(sampleY(sx0, sz0), sampleY(sx1, sz1), sampleY(mx, mz)) - 0.08;

    const geo = new THREE.ExtrudeGeometry(shape, { depth: slen, bevelEnabled: false });
    geo.translate(0, 0, -slen / 2);
    const uv = geo.attributes.uv;
    for (let k = 0; k < uv.count; k++) {
      uv.setXY(k, uv.getX(k) * 0.45, uv.getY(k) * 0.55);
    }
    uv.needsUpdate = true;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(mx, my, mz);
    m.rotation.y = ang;
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  }
  return grp;
}

// Terrain-conforming rectangular paved pad / courtyard / driveway apron (subdivided so zero grass pokes through!)
function buildTerrainPad(cx, cz, w, d, rot, yLift, sampleY, mat, name) {
  const segX = Math.max(2, Math.ceil(w / 2.0));
  const segZ = Math.max(2, Math.ceil(d / 2.0));
  const geo = new THREE.PlaneGeometry(w, d, segX, segZ);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const ca = Math.cos(rot);
  const sa = Math.sin(rot);
  for (let i = 0; i < pos.count; i++) {
    const lx = pos.getX(i);
    const lz = pos.getZ(i);
    const wx = cx + lx * ca - lz * sa;
    const wz = cz + lx * sa + lz * ca;
    pos.setXYZ(i, wx, sampleY(wx, wz) + yLift, wz);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = name || 'Neighbor_Pad';
  mesh.receiveShadow = true;
  mesh.renderOrder = 2;
  return mesh;
}

// Weathered Swedish wooden picket fence on a low grey concrete-block retaining wall (exact SE #08 detail!)
function buildPicketFence(x0, z0, x1, z1, { wallH = 0.42, fenceH = 0.96, sampleY, woodMat, stoneMat, name }) {
  const grp = new THREE.Group();
  grp.name = name || 'Neighbor_PicketFence';
  const len = Math.hypot(x1 - x0, z1 - z0);
  const ang = Math.atan2(x1 - x0, z1 - z0);

  // Low stone retaining wall
  const segs = Math.max(2, Math.ceil(len / 3.0));
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const mx = x0 + (x1 - x0) * ((t0 + t1) / 2);
    const mz = z0 + (z1 - z0) * ((t0 + t1) / 2);
    const slen = (len / segs) + 0.04;
    const wy = sampleY(mx, mz);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(0.22, wallH + 0.35, slen), stoneMat);
    wall.position.set(mx, wy + (wallH - 0.35) / 2, mz);
    wall.rotation.y = ang;
    wall.castShadow = true;
    wall.receiveShadow = true;
    grp.add(wall);
  }

  // Horizontal rails + vertical wooden pickets
  const picketCount = Math.max(4, Math.floor(len / 0.24));
  const picketGeo = new THREE.BoxGeometry(0.025, fenceH, 0.095);
  const pickets = new THREE.InstancedMesh(picketGeo, woodMat, picketCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < picketCount; i++) {
    const t = (i + 0.5) / picketCount;
    const px = x0 + (x1 - x0) * t;
    const pz = z0 + (z1 - z0) * t;
    const py = sampleY(px, pz) + wallH;
    dummy.position.set(px, py + fenceH / 2, pz);
    dummy.rotation.set(0, ang, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    pickets.setMatrixAt(i, dummy.matrix);
  }
  pickets.instanceMatrix.needsUpdate = true;
  pickets.castShadow = true;
  grp.add(pickets);

  // Two horizontal backing rails
  [0.24, 0.72].forEach((rh) => {
    const mx = (x0 + x1) / 2;
    const mz = (z0 + z1) / 2;
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.06, len), woodMat);
    rail.position.set(mx, sampleY(mx, mz) + wallH + rh, mz);
    rail.rotation.y = ang;
    grp.add(rail);
  });
  return grp;
}

// Sprawling evergreen juniper / conifer bed (for North neighbor's porch & yard accents)
function buildEvergreenShrubBed(cx, cz, w, d, h, sampleY, mat, name) {
  const grp = new THREE.Group();
  grp.name = name || 'Evergreen_ShrubBed';
  const baseY = sampleY(cx, cz);
  const blobGeo = new THREE.DodecahedronGeometry(1.0, 1);
  const count = Math.max(5, Math.floor((w * d) * 0.85));
  for (let i = 0; i < count; i++) {
    const fx = ((i * 37) % 100) / 100 - 0.5;
    const fz = ((i * 61 + 19) % 100) / 100 - 0.5;
    const m = new THREE.Mesh(blobGeo, mat);
    const sx = 0.75 + ((i * 23) % 10) * 0.06;
    const sy = h * (0.45 + ((i * 17) % 10) * 0.05);
    const sz = 0.75 + ((i * 29) % 10) * 0.06;
    m.scale.set(sx, sy, sz);
    m.position.set(cx + fx * (w - 0.7), baseY + sy * 0.55, cz + fz * (d - 0.7));
    m.rotation.set(i * 0.3, i * 0.9, i * 0.2);
    m.castShadow = true;
    m.receiveShadow = true;
    grp.add(m);
  }
  return grp;
}

// Bare winter deciduous yard tree / pruned ornamental umbrella tree (crisp multi-fork bare branches, zero sphere blobs!)
function buildWinterYardTree(x, z, h, spread, sampleY, barkMat, twigMat, name) {
  const g = new THREE.Group();
  g.name = name || 'Yard_WinterTree';
  g.position.set(x, sampleY(x, z), z);
  const trunkH = h * 0.44;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.13, trunkH, 7), barkMat);
  trunk.position.y = trunkH / 2;
  trunk.castShadow = true;
  g.add(trunk);

  const branches = 6;
  for (let i = 0; i < branches; i++) {
    const a = (i / branches) * Math.PI * 2 + 0.3;
    const blen = spread * (0.78 + (i % 3) * 0.14);
    const tilt = 0.62 + (i % 2) * 0.14;
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.056, blen, 5), barkMat);
    const tipX = Math.cos(a) * Math.sin(tilt) * blen;
    const tipY = trunkH + Math.cos(tilt) * blen;
    const tipZ = Math.sin(a) * Math.sin(tilt) * blen;
    br.position.set(tipX * 0.5, trunkH + Math.cos(tilt) * blen * 0.5, tipZ * 0.5);
    br.rotation.z = -Math.cos(a) * tilt;
    br.rotation.x = Math.sin(a) * tilt;
    br.castShadow = true;
    g.add(br);

    // 3 delicate forked bare winter twigs fanning out from each primary limb
    for (let k = -1; k <= 1; k++) {
      const ta = a + k * 0.55;
      const tlen = blen * (0.52 + (k === 0 ? 0.12 : 0));
      const ttilt = tilt * (k === 0 ? 0.72 : 1.05);
      const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.022, tlen, 4), barkMat);
      twig.position.set(
        tipX * 0.82 + Math.cos(ta) * Math.sin(ttilt) * tlen * 0.5,
        tipY * 0.88 + Math.cos(ttilt) * tlen * 0.5,
        tipZ * 0.82 + Math.sin(ta) * Math.sin(ttilt) * tlen * 0.5
      );
      twig.rotation.z = -Math.cos(ta) * ttilt;
      twig.rotation.x = Math.sin(ta) * ttilt;
      g.add(twig);
    }
  }
  return g;
}

// Clean Scandinavian neighbor car (hatchback / estate / SUV)
function buildNeighborCar({ x, z, rot = 0, colorHex = 0xc02c28, isSuv = false, sampleY, name }) {
  const g = new THREE.Group();
  g.name = name || 'Neighbor_Car';
  g.position.set(x, sampleY(x, z) + 0.05, z);
  g.rotation.y = rot;

  const len = isSuv ? 4.45 : 4.25;
  const wid = isSuv ? 1.84 : 1.76;
  const bodyH = isSuv ? 0.74 : 0.62;
  const cabH = isSuv ? 0.62 : 0.52;

  const paintMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.24, metalness: 0.35, envMapIntensity: 0.9 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1a222c, roughness: 0.12, metalness: 0.45 });
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.85 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xbac0c8, roughness: 0.32, metalness: 0.72 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(wid, bodyH, len), paintMat);
  body.position.y = 0.28 + bodyH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.84, cabH, len * 0.54), glassMat);
  cabin.position.set(0, 0.28 + bodyH + cabH * 0.46, -len * 0.06);
  cabin.castShadow = true;
  g.add(cabin);

  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(wid * 0.80, 0.06, len * 0.46), paintMat);
  roofCap.position.set(0, 0.28 + bodyH + cabH * 0.94, -len * 0.06);
  g.add(roofCap);

  // 4 wheels
  const wheelGeo = new THREE.CylinderGeometry(0.32, 0.32, 0.22, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.24, 10);
  rimGeo.rotateZ(Math.PI / 2);
  [[-wid / 2 + 0.04, len * 0.31], [wid / 2 - 0.04, len * 0.31],
   [-wid / 2 + 0.04, -len * 0.31], [wid / 2 - 0.04, -len * 0.31]].forEach(([wx, wz]) => {
    const w = new THREE.Mesh(wheelGeo, wheelMat);
    w.position.set(wx, 0.32, wz);
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.position.set(wx, 0.32, wz);
    g.add(w, r);
  });

  // Subtle headlights & taillights
  const hlMat = new THREE.MeshStandardMaterial({ color: 0xeef3f8, roughness: 0.2 });
  const tlMat = new THREE.MeshStandardMaterial({ color: 0xb82222, roughness: 0.25 });
  [-wid * 0.33, wid * 0.33].forEach((lx) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.14, 0.05), hlMat);
    hl.position.set(lx, 0.28 + bodyH * 0.62, len / 2 + 0.01);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.05), tlMat);
    tl.position.set(lx, 0.28 + bodyH * 0.66, -len / 2 - 0.01);
    g.add(hl, tl);
  });

  return g;
}

// Municipal Swedish wheelie bins (1 or 2 bins side-by-side)
function buildWheelieBins(x, z, rot, count, sampleY, binMat) {
  const g = new THREE.Group();
  g.position.set(x, sampleY(x, z), z);
  g.rotation.y = rot;
  for (let i = 0; i < count; i++) {
    const bx = (i - (count - 1) / 2) * 0.68;
    const bin = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.02, 0.64), binMat);
    bin.position.set(bx, 0.52, 0);
    bin.castShadow = true;
    const lid = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.07, 0.68), binMat);
    lid.position.set(bx, 1.05, 0);
    g.add(bin, lid);
  }
  return g;
}

// Backyard circular trampoline with safety net posts (West neighbor A1!)
function buildTrampoline(x, z, radius, sampleY) {
  const g = new THREE.Group();
  g.name = 'Neighbor_West_Trampoline';
  g.position.set(x, sampleY(x, z), z);
  const padMat = new THREE.MeshStandardMaterial({ color: 0x263342, roughness: 0.75 });
  const matMat = new THREE.MeshStandardMaterial({ color: 0x1a1d22, roughness: 0.88 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x9aa2aa, roughness: 0.35, metalness: 0.75 });
  const ring = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.10, 20), padMat);
  ring.position.y = 0.82;
  const center = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.84, radius * 0.84, 0.11, 20), matMat);
  center.position.y = 0.825;
  g.add(ring, center);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.82, 6), metalMat);
    leg.position.set(Math.cos(a) * (radius - 0.12), 0.41, Math.sin(a) * (radius - 0.12));
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.85, 6), metalMat);
    post.position.set(Math.cos(a) * (radius - 0.04), 1.65, Math.sin(a) * (radius - 0.04));
    g.add(leg, post);
  }
  return g;
}

// ==================== MAIN DIRECT NEIGHBORS BUILDER ====================
export function buildDirectNeighbors({ sampleY, sharedMats, eveningWinMats, tier1Footprints }) {
  const grp = new THREE.Group();
  grp.name = 'Neighborhood_DirectNeighbors_Detailed';
  const warmLampMats = [];

  // Share just 2 window materials across all 7 direct neighbors so static batching merges all windows cleanly!
  const winMatLit = sharedMats.neighborWin.clone();
  const winMatDim = sharedMats.neighborWin.clone();
  eveningWinMats.push(winMatLit, winMatDim);
  let winToggle = 0;
  const makeWinMat = () => ((winToggle++ % 2 === 0) ? winMatLit : winMatDim);

  const sharedPorchLampMat = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffc864, emissiveIntensity: 0.25, roughness: 0.3 });
  const sharedStarLampMat = new THREE.MeshStandardMaterial({ color: 0xffe17d, emissive: 0xffc864, emissiveIntensity: 0.85, roughness: 0.3 });
  warmLampMats.push({ mat: sharedPorchLampMat, base: 0.25 }, { mat: sharedStarLampMat, base: 0.85 });
  const makePorchLampMat = (hex = 0xfff0c8, baseEm = 0.25) => (baseEm > 0.5 ? sharedStarLampMat : sharedPorchLampMat);
  const protectedMaterials = [winMatLit, winMatDim, sharedPorchLampMat, sharedStarLampMat];

  // Register footprint helper so Tier-2 buildings & LiDAR trees stay 100% clear
  const addFP = (cx, cz, w, d, rot = 0) => {
    tier1Footprints.push({ cx, cz, hx: w / 2, hz: d / 2, ca: Math.cos(rot), sa: Math.sin(rot) });
  };

  // Bespoke materials for the 7 direct neighbor lots
  const mats = {
    // Siding
    yellowSiding: new THREE.MeshStandardMaterial({ map: makeVerticalSidingTexture('#ebd894', '#cfbb76', 8, 2), roughness: 0.82, envMapIntensity: 0.45 }),
    whiteSiding: new THREE.MeshStandardMaterial({ map: makeVerticalSidingTexture('#f4f3ee', '#dddcd4', 8, 2), roughness: 0.82, envMapIntensity: 0.48 }),
    offWhitePlaster: new THREE.MeshStandardMaterial({ color: 0xeeede8, roughness: 0.88, envMapIntensity: 0.42 }),
    faluRedSiding: new THREE.MeshStandardMaterial({ map: makeVerticalSidingTexture('#8d2822', '#6b1c18', 8, 2), roughness: 0.86, envMapIntensity: 0.40 }),
    darkRedSiding: new THREE.MeshStandardMaterial({ map: makeVerticalSidingTexture('#6e2321', '#521816', 8, 2), roughness: 0.86, envMapIntensity: 0.40 }),
    blueGreySiding: new THREE.MeshStandardMaterial({ map: makeVerticalSidingTexture('#7e91a4', '#637587', 8, 2), roughness: 0.82, envMapIntensity: 0.45 }),
    // Roofs
    terracottaRoof: new THREE.MeshStandardMaterial({ map: makeRoofTileTexture('#c85229', '#993a1a'), roughness: 0.62, metalness: 0.06, envMapIntensity: 0.62 }),
    charcoalRoof: new THREE.MeshStandardMaterial({ map: makeRoofTileTexture('#272b31', '#1a1d22'), roughness: 0.64, metalness: 0.08, envMapIntensity: 0.65 }),
    flatRoofDark: new THREE.MeshStandardMaterial({ color: 0x2f3339, roughness: 0.78 }),
    // Trim, doors, gutters, masonry
    whiteTrim: sharedMats.whiteTrim,
    gutterBlack: new THREE.MeshStandardMaterial({ color: 0x22252a, roughness: 0.48, metalness: 0.35 }),
    sillDark: new THREE.MeshStandardMaterial({ color: 0x2e3238, roughness: 0.42, metalness: 0.45 }),
    redBrick: new THREE.MeshStandardMaterial({ color: 0x9c4534, roughness: 0.90 }),
    yellowDoor: new THREE.MeshStandardMaterial({ color: 0xe2b838, roughness: 0.55 }),
    darkWoodDoor: new THREE.MeshStandardMaterial({ color: 0x3b2f28, roughness: 0.72 }),
    plinth: sharedMats.plinth,
    solar: sharedMats.solar,
    // Driveways, patios, gravel
    paverDrive: new THREE.MeshStandardMaterial({
      map: makePaverTexture('#8d9096', '#6b6f75'), roughness: 0.92, envMapIntensity: 0.32,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
    paleStonePad: new THREE.MeshStandardMaterial({
      map: makePaverTexture('#b2b4b8', '#8e9094'), roughness: 0.92, envMapIntensity: 0.34,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }),
    gravelSplash: new THREE.MeshStandardMaterial({ color: 0x8f8a82, roughness: 0.96, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }),
    woodDeck: new THREE.MeshStandardMaterial({ color: 0x7b6650, roughness: 0.88 }),
    // Hedges, fences, shrubs, yard trees
    hedgeThuja: new THREE.MeshStandardMaterial({ map: makeHedgeLeafTexture('#364c21', '#283a17', '#49632c'), roughness: 0.95 }),
    hedgePrivet: new THREE.MeshStandardMaterial({ map: makeHedgeLeafTexture('#3f5824', '#2f4519', '#547032'), roughness: 0.95 }),
    hedgeCopper: new THREE.MeshStandardMaterial({ map: makeHedgeLeafTexture('#5f3023', '#492218', '#783f2e'), roughness: 0.95 }),
    juniperDark: new THREE.MeshStandardMaterial({ color: 0x263b1e, roughness: 0.95 }),
    picketWood: new THREE.MeshStandardMaterial({ color: 0x6b563f, roughness: 0.92 }),
    stoneWall: new THREE.MeshStandardMaterial({ color: 0x7c7e7a, roughness: 0.94 }),
    bark: new THREE.MeshStandardMaterial({ color: 0x4f4338, roughness: 0.95 }),
    winterTwigs: new THREE.MeshStandardMaterial({ color: 0x5c4f42, roughness: 0.96, transparent: true, opacity: 0.72 }),
    wheelieBin: new THREE.MeshStandardMaterial({ color: 0x353b42, roughness: 0.65 }),
    galvMetal: new THREE.MeshStandardMaterial({ color: 0xa4acb4, roughness: 0.35, metalness: 0.72 }),
  };

  // Note: makeWinMat & makePorchLampMat use shared materials declared above for optimal draw-call batching.

  // =========================================================================
  // 1. IMMEDIATE NORTH NEIGHBOR (#03 + #09): Pale-Yellow Terracotta L-House
  //    Recessed covered East porch + white rail + integral open carport bay,
  //    East solar panels, lush juniper bed, copper-beech curb hedge & paver drive!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_North_YellowTerracottaL';
    const cx = 4.4;
    const cz = -40.0;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();
    const lampMat = makePorchLampMat();

    // Main N-S body (length 22.5 m along Z, width 8.8 m along X; recessed porch/carport on East +X side!)
    const mainL = 22.5;
    const mainW = 8.8;
    const eave = 2.75;
    const ridge = 5.35;
    const rise = ridge - eave;

    // Concrete plinth
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(mainW + 0.06, 1.8, mainL + 0.06), mats.plinth);
    plinth.position.y = -0.72;
    g.add(plinth);

    // Main enclosed yellow wall volume:
    // South living section (Z = +3.5..+11.25) is full width 8.8 m;
    // Middle recessed porch (Z = -3.0..+3.5) and North open carport bay (Z = -10.5..-3.0) recess the East wall 1.85 m West!
    const southBox = new THREE.Mesh(new THREE.BoxGeometry(mainW, eave, 7.8), mats.yellowSiding);
    southBox.position.set(0, eave / 2 + 0.16, 7.35);
    southBox.castShadow = true;
    southBox.receiveShadow = true;
    g.add(southBox);

    const northRecessedBox = new THREE.Mesh(new THREE.BoxGeometry(mainW - 1.9, eave, 14.7), mats.yellowSiding);
    northRecessedBox.position.set(-0.95, eave / 2 + 0.16, -3.9);
    northRecessedBox.castShadow = true;
    northRecessedBox.receiveShadow = true;
    g.add(northRecessedBox);

    // Solid north end return wall beside the open carport
    const northEndWall = new THREE.Mesh(new THREE.BoxGeometry(2.0, eave, 0.8), mats.yellowSiding);
    northEndWall.position.set(3.4, eave / 2 + 0.16, -10.85);
    northEndWall.castShadow = true;
    g.add(northEndWall);

    // Recessed East porch deck, white posts & horizontal white porch railing (Z = -2.8..+3.4)!
    const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.24, 6.4), mats.plinth);
    porchFloor.position.set(3.45, 0.08, 0.35);
    g.add(porchFloor);
    [-10.4, -4.6, -2.5, 0.4, 3.3].forEach((pz) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, eave, 0.14), mats.whiteTrim);
      post.position.set(4.28, eave / 2 + 0.16, pz);
      post.castShadow = true;
      g.add(post);
    });
    // White porch railings between posts along porch section
    [0.52, 0.92].forEach((ry) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 5.8), mats.whiteTrim);
      rail.position.set(4.28, ry, 0.4);
      g.add(rail);
    });
    // Dark recessed carport interior backing & front entrance door under covered porch
    const carportBack = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.3, 5.4), mats.flatRoofDark);
    carportBack.position.set(2.52, 1.32, -7.2);
    g.add(carportBack);
    addEntranceDoor(g, { x: 2.50, z: 0.6, axis: 'x', side: 1, doorMat: mats.whiteTrim, trimMat: mats.whiteTrim, glassMat: winMat, stepMat: mats.plinth, lampMat });

    // Main N-S terracotta gable roof spanning full overhanging width (ridge runs along Z!)
    const mainRoof = new THREE.Mesh(makeGableRoofGeo(mainL, mainW, rise, 0.44), mats.terracottaRoof);
    mainRoof.rotation.y = -Math.PI / 2;
    mainRoof.position.y = eave + 0.14;
    mainRoof.castShadow = true;
    mainRoof.receiveShadow = true;
    g.add(mainRoof);

    // Gable wall infill triangles (yellow siding on North & South ends + white fascia bargeboards!)
    const tri = new THREE.Shape();
    tri.moveTo(-mainW / 2, 0);
    tri.lineTo(0, rise - 0.03);
    tri.lineTo(mainW / 2, 0);
    tri.closePath();
    const triGeo = new THREE.ShapeGeometry(tri);
    [-1, 1].forEach((s) => {
      const m = new THREE.Mesh(triGeo, mats.yellowSiding);
      if (s < 0) m.rotation.y = Math.PI;
      m.position.set(0, eave + 0.14, s * (mainL / 2 + 0.018));
      g.add(m);
    });

    // White fascia & black rain gutters along both East & West eaves
    [-1, 1].forEach((s) => {
      const gut = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, mainL + 0.8), mats.gutterBlack);
      gut.position.set(s * (mainW / 2 + 0.44), eave + 0.08, 0);
      g.add(gut);
    });

    // East-facing black rooftop solar panels (+X slope facing street!)
    const halfSpan = mainW / 2 + 0.44;
    const slopeAng = Math.atan2(rise, halfSpan);
    const xOff = mainW * 0.24;
    const roofY = eave + 0.14 + rise * (1 - xOff / halfSpan);
    const solar = new THREE.Mesh(new THREE.BoxGeometry(Math.hypot(halfSpan, rise) * 0.56, 0.05, mainL * 0.62), mats.solar);
    solar.position.set(xOff, roofY + 0.07, -1.2);
    solar.rotation.z = -slopeAng;
    g.add(solar);

    // Black chimney on ridge
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 1.15, 0.50), sharedMats.chimney);
    chim.position.set(-0.2, ridge + 0.45, 2.2);
    chim.castShadow = true;
    g.add(chim);

    // Detailed white-trimmed windows on East street facade & South gable
    addDetailedWindow(g, { x: mainW / 2, y: 1.52, z: 5.5, w: 1.65, h: 1.20, axis: 'x', side: 1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: mainW / 2, y: 1.52, z: 9.0, w: 1.35, h: 1.20, axis: 'x', side: 1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: 2.50, y: 1.52, z: -1.6, w: 1.30, h: 1.20, axis: 'x', side: 1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: 0, y: 1.52, z: mainL / 2, w: 1.60, h: 1.20, axis: 'z', side: 1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    // West-projecting terracotta cross-gable wing (-X side)
    const ww = 11.2;
    const wd = 7.8;
    const wBox = new THREE.Mesh(new THREE.BoxGeometry(ww, eave, wd), mats.yellowSiding);
    wBox.position.set(-8.4, eave / 2 + 0.16, -1.5);
    wBox.castShadow = true;
    wBox.receiveShadow = true;
    const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.06, 1.8, wd + 0.06), mats.plinth);
    wPlinth.position.set(-8.4, -0.72, -1.5);
    const wRoof = new THREE.Mesh(makeGableRoofGeo(ww, wd, 2.42, 0.40), mats.terracottaRoof);
    wRoof.position.set(-8.4, eave + 0.14, -1.5);
    wRoof.castShadow = true;
    const wTri = new THREE.Shape();
    wTri.moveTo(-wd / 2, 0); wTri.lineTo(0, 2.38); wTri.lineTo(wd / 2, 0); wTri.closePath();
    const wTriM = new THREE.Mesh(new THREE.ShapeGeometry(wTri), mats.yellowSiding);
    wTriM.rotation.y = -Math.PI / 2;
    wTriM.position.set(-8.4 - ww / 2 - 0.018, eave + 0.14, -1.5);
    g.add(wPlinth, wBox, wRoof, wTriM);
    addDetailedWindow(g, { x: -8.8, y: 1.50, z: -1.5 + wd / 2, w: 1.6, h: 1.2, axis: 'z', side: 1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    // NW terracotta-roofed outbuilding/shed (#09)
    const sBox = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.42, 5.2), mats.yellowSiding);
    sBox.position.set(-13.4, 1.35, -9.5);
    sBox.castShadow = true;
    const sRoof = new THREE.Mesh(makeGableRoofGeo(6.0, 5.2, 1.35, 0.30), mats.terracottaRoof);
    sRoof.position.set(-13.4, 2.55, -9.5);
    sRoof.castShadow = true;
    g.add(sBox, sRoof);

    grp.add(g);
    addFP(4.4, -40.0, 22.5, 8.8, Math.PI / 2);
    addFP(-4.0, -41.5, 11.2, 7.8, 0);
    addFP(-9.0, -49.5, 6.0, 5.2, 0);
    addFP(6.0, -25.0, 6.0, 5.0, 0); // Clear LiDAR duplicate near custom yard tree & drive

    // Yard details for #03:
    // Wide grey concrete paver driveway terminating flush at West asphalt street curb (X=10.1) + parked red car inside!
    grp.add(buildTerrainPad(7.4, -46.6, 5.4, 6.4, 0, 0.054, sampleY, mats.paverDrive, 'NorthNeighbor_PaverDrive'));
    grp.add(buildNeighborCar({ x: 6.2, z: -47.2, rot: Math.PI / 2, colorHex: 0xa61f22, sampleY, name: 'NorthNeighbor_CarportCar' }));
    // Iconic dark-green sprawling evergreen juniper mound right in front of the SE porch!
    grp.add(buildEvergreenShrubBed(9.5, -34.5, 2.0, 9.0, 1.15, sampleY, mats.juniperDark, 'NorthNeighbor_JuniperBed'));
    // Low copper-beech winter curb hedge wrapping North & NE curve + East curb
    grp.add(buildTerrainHedge(-15.5, -56.2, 8.2, -56.2, { height: 0.78, baseW: 0.65, topW: 0.48, mat: mats.hedgeCopper, sampleY, name: 'NorthNeighbor_CopperHedgeN' }));
    grp.add(buildTerrainHedge(8.2, -56.2, 10.0, -50.2, { height: 0.78, baseW: 0.65, topW: 0.48, mat: mats.hedgeCopper, sampleY, name: 'NorthNeighbor_CopperHedgeNE' }));
    grp.add(buildTerrainHedge(9.8, -42.6, 9.8, -28.0, { height: 0.78, baseW: 0.65, topW: 0.48, mat: mats.hedgeCopper, sampleY, name: 'NorthNeighbor_CopperHedgeE' }));
    // Tall green West perimeter hedge separating #03 from NW neighbor #07 (from LiDAR X = -16.2!)
    grp.add(buildTerrainHedge(-16.2, -56.2, -16.2, -17.5, { height: 1.75, baseW: 0.80, topW: 0.56, mat: mats.hedgeThuja, sampleY, name: 'NorthNeighbor_WestHedge' }));
    // Bare winter yard tree between #03 and Villa #45's garage (visible in LiDAR at X=+5.5, Z=-24.5!)
    grp.add(buildWinterYardTree(5.2, -24.2, 5.2, 2.6, sampleY, mats.bark, mats.winterTwigs, 'NorthNeighbor_YardTree'));
  }

  // =========================================================================
  // 2. IMMEDIATE WEST NEIGHBOR (A1): White Terracotta L-House
  //    Direct POV out Villa #45's Attic VELUX Roof Window (IMG_0376)!
  //    Crisp white East gable, terracotta L-roof, red-brick chimney, NW terrace,
  //    wide pale-grey South parking forecourt + red hatchback, trampoline, tall hedges!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_West_TerracottaL';
    const cx = -26.8;
    const cz = 8.2;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();
    const lampMat = makePorchLampMat();

    const eave = 2.65;
    const ridge = 5.15;
    const rise = ridge - eave;

    // Main E-W wing (16.8 x 8.2 m)
    const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(16.86, 1.8, 8.26), mats.plinth);
    mPlinth.position.y = -0.72;
    const mBody = new THREE.Mesh(new THREE.BoxGeometry(16.8, eave, 8.2), mats.whiteSiding);
    mBody.position.y = eave / 2 + 0.16;
    mBody.castShadow = true;
    mBody.receiveShadow = true;
    const mRoof = new THREE.Mesh(makeGableRoofGeo(16.8, 8.2, rise, 0.42), mats.terracottaRoof);
    mRoof.position.y = eave + 0.14;
    mRoof.castShadow = true;
    mRoof.receiveShadow = true;
    g.add(mPlinth, mBody, mRoof);

    // Gable wall infill triangles (solid clean white siding matching IMG_0376!)
    const triEW = new THREE.Shape();
    triEW.moveTo(-4.1, 0); triEW.lineTo(0, rise - 0.03); triEW.lineTo(4.1, 0); triEW.closePath();
    const triEWGeo = new THREE.ShapeGeometry(triEW);
    [-1, 1].forEach((s) => {
      const m = new THREE.Mesh(triEWGeo, mats.whiteSiding);
      m.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      m.position.set(s * (8.4 + 0.018), eave + 0.14, 0);
      g.add(m);
    });

    // N-S cross-gable wing on East end (+5.6, -5.0, 9.2 x 7.0 m)
    const wPlinth = new THREE.Mesh(new THREE.BoxGeometry(7.06, 1.8, 9.26), mats.plinth);
    wPlinth.position.set(5.6, -0.72, -5.0);
    const wBody = new THREE.Mesh(new THREE.BoxGeometry(7.0, eave, 9.2), mats.whiteSiding);
    wBody.position.set(5.6, eave / 2 + 0.16, -5.0);
    wBody.castShadow = true;
    wBody.receiveShadow = true;
    const wRoof = new THREE.Mesh(makeGableRoofGeo(9.2, 7.0, rise - 0.10, 0.40), mats.terracottaRoof);
    wRoof.rotation.y = -Math.PI / 2;
    wRoof.position.set(5.6, eave + 0.14, -5.0);
    wRoof.castShadow = true;
    const triNS = new THREE.Shape();
    triNS.moveTo(-3.5, 0); triNS.lineTo(0, rise - 0.13); triNS.lineTo(3.5, 0); triNS.closePath();
    const triNSM = new THREE.Mesh(new THREE.ShapeGeometry(triNS), mats.whiteSiding);
    triNSM.rotation.y = Math.PI;
    triNSM.position.set(5.6, eave + 0.14, -5.0 - 4.618);
    g.add(wPlinth, wBody, wRoof, triNSM);

    // Classic red-brick chimney on ridge (clearly visible in IMG_0376 frame 7!)
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.25, 0.54), mats.redBrick);
    chim.position.set(1.8, ridge + 0.42, 0.3);
    chim.castShadow = true;
    g.add(chim);

    // Low dark-fascia flat-roofed NE garage/storage wing tucked behind North cross-gable
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.35, 4.4), mats.whiteSiding);
    gBody.position.set(6.0, 1.32, -11.6);
    gBody.castShadow = true;
    const gCap = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.28, 4.8), mats.flatRoofDark);
    gCap.position.set(6.0, 2.58, -11.6);
    g.add(gBody, gCap);

    // South street-facing windows & entrance door + NW courtyard windows (keep East gable clean white like IMG_0376!)
    [-5.6, -2.2, 4.8].forEach((wx) => {
      addDetailedWindow(g, { x: wx, y: 1.48, z: 4.1, w: 1.45, h: 1.22, axis: 'z', side: 1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    });
    addEntranceDoor(g, { x: 1.4, z: 4.1, axis: 'z', side: 1, doorMat: mats.whiteTrim, trimMat: mats.whiteTrim, glassMat: winMat, stepMat: mats.plinth, lampMat });
    [-4.8, -1.2].forEach((wx) => {
      addDetailedWindow(g, { x: wx, y: 1.48, z: -4.1, w: 1.55, h: 1.26, axis: 'z', side: -1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    });

    // Subtle black gutters along eaves
    const gSouth = new THREE.Mesh(new THREE.BoxGeometry(17.6, 0.10, 0.10), mats.gutterBlack);
    gSouth.position.set(0, eave + 0.08, 4.52);
    g.add(gSouth);

    grp.add(g);
    addFP(-26.8, 8.2, 16.8, 8.2, 0);
    addFP(-21.2, 3.2, 9.2, 7.0, Math.PI / 2);
    addFP(-20.8, -3.4, 6.0, 4.4, 0);
    addFP(-26.6, 15.2, 17.0, 5.6, 0);
    addFP(-31.2, -11.4, 5.0, 5.0, 0);

    // Yard details for A1 (matching dn_map_zoom.png + dn_lidar_yards_60m.png + IMG_0376!):
    // Wide pale-grey South front parking forecourt spanning front of house to South Cross-Street
    grp.add(buildTerrainPad(-26.6, 15.2, 17.0, 5.6, 0, 0.054, sampleY, mats.paleStonePad, 'WestNeighbor_SouthForecourt'));
    // Bright red hatchback parked on SE side of forecourt (peeking over our West hedge in IMG_0376 frames 8-9!)
    grp.add(buildNeighborCar({ x: -20.4, z: 14.8, rot: 0.12, colorHex: 0xc92629, sampleY, name: 'WestNeighbor_RedCar' }));
    // Inner-L wooden/stone patio deck tucked behind the L-corner + pale utility walkway North along East edge
    grp.add(buildTerrainPad(-28.4, 1.4, 7.2, 4.8, 0, 0.06, sampleY, mats.woodDeck, 'WestNeighbor_InnerDeck'));
    grp.add(buildTerrainPad(-19.5, -10.5, 5.5, 10.0, 0, 0.048, sampleY, mats.paleStonePad, 'WestNeighbor_NEPatio'));
    // Backyard trampoline on NW lawn (visible in satellite zoom!)
    grp.add(buildTrampoline(-31.2, -11.4, 2.0, sampleY));
    // Tall green Thuja perimeter hedges along West (X=-36.5) & North (Z=-18.5) boundaries (from LiDAR!)
    grp.add(buildTerrainHedge(-36.5, -18.5, -36.5, 16.8, { height: 1.85, baseW: 0.84, topW: 0.56, mat: mats.hedgeThuja, sampleY, name: 'WestNeighbor_WestHedge' }));
    grp.add(buildTerrainHedge(-36.5, -18.5, -15.6, -18.5, { height: 1.85, baseW: 0.84, topW: 0.56, mat: mats.hedgeThuja, sampleY, name: 'WestNeighbor_NorthHedge' }));
  }

  // =========================================================================
  // 3. IMMEDIATE EAST NEIGHBOR ACROSS FROM VILLA #45 ENTRANCE (#01, Z = -14.6):
  //    Crisp WHITE 1.5-Story Villa with dark charcoal hipped roof, NW cross-gable,
  //    wide central West shed dormer (3 upstairs windows), white-columned veranda porch,
  //    tall razor-straight green Thuja front hedge & wide North parking court!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_East_WhiteVilla';
    const cx = 28.4;
    const cz = -14.6;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();
    const lampMat = makePorchLampMat();

    const eave = 2.85;
    const ridge = 6.95;
    const rise = ridge - eave;

    // Main N-S white 1.5-story volume (9.4 m E-W x 16.8 m N-S, dark charcoal hipped roof!)
    const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(9.46, 1.8, 16.86), mats.plinth);
    mPlinth.position.y = -0.72;
    const mBody = new THREE.Mesh(new THREE.BoxGeometry(9.4, eave, 16.8), mats.whiteSiding);
    mBody.position.y = eave / 2 + 0.16;
    mBody.castShadow = true;
    mBody.receiveShadow = true;
    const mRoof = new THREE.Mesh(makeHippedRoofGeo(16.8, 9.4, rise, 0.44), mats.charcoalRoof);
    mRoof.rotation.y = -Math.PI / 2;
    mRoof.position.y = eave + 0.14;
    mRoof.castShadow = true;
    mRoof.receiveShadow = true;
    g.add(mPlinth, mBody, mRoof);

    // North-West steep cross-gable wing projecting cleanly above the West veranda porch (IMG_0372 frames 6-7 & end frames 15-16!)
    const ncgW = 4.0;
    const ncgD = 6.2;
    const ncgRise = rise - 0.35;
    const ncgPlinth = new THREE.Mesh(new THREE.BoxGeometry(ncgW + 0.06, 1.8, ncgD + 0.06), mats.plinth);
    ncgPlinth.position.set(-3.0, -0.72, -4.6);
    const ncgBody = new THREE.Mesh(new THREE.BoxGeometry(ncgW, eave, ncgD), mats.whiteSiding);
    ncgBody.position.set(-3.0, eave / 2 + 0.16, -4.6);
    ncgBody.castShadow = true;
    const ncgRoof = new THREE.Mesh(makeGableRoofGeo(ncgW + 2.8, ncgD, ncgRise, 0.40), mats.charcoalRoof);
    ncgRoof.position.set(-1.9, eave + 0.14, -4.6);
    ncgRoof.castShadow = true;
    const ncgTri = new THREE.Shape();
    ncgTri.moveTo(-ncgD / 2, 0); ncgTri.lineTo(0, ncgRise - 0.04); ncgTri.lineTo(ncgD / 2, 0); ncgTri.closePath();
    const ncgTriM = new THREE.Mesh(new THREE.ShapeGeometry(ncgTri), mats.whiteSiding);
    ncgTriM.rotation.y = -Math.PI / 2;
    ncgTriM.position.set(-3.0 - ncgW / 2 - 0.018, eave + 0.14, -4.6);
    g.add(ncgPlinth, ncgBody, ncgRoof, ncgTriM);

    // Crisp white bargeboards on NW cross-gable
    const ncgSlopeLen = Math.hypot(ncgD / 2 + 0.4, ncgRise);
    const ncgAng = Math.atan2(ncgRise, ncgD / 2 + 0.4);
    [-1, 1].forEach((s) => {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, ncgSlopeLen), mats.whiteTrim);
      barge.position.set(-3.0 - ncgW / 2 - 0.40, eave + 0.14 + ncgRise / 2, -4.6 + s * (ncgD / 4 + 0.2));
      barge.rotation.x = s * ncgAng;
      g.add(barge);
    });
    // Wide upstairs gable window in NW cross-gable + clean North gable dormer housing the North 3-pane upstairs window (end frame 16!)
    addDetailedWindow(g, { x: -3.0 - ncgW / 2, y: eave + 1.25, z: -4.6, w: 2.05, h: 1.12, axis: 'x', side: -1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    const nDormBody = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.55, 2.6), mats.whiteSiding);
    nDormBody.position.set(-0.2, eave + 0.92, -6.95);
    const nDormRoof = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 2.9), mats.charcoalRoof);
    nDormRoof.position.set(-0.2, eave + 1.76, -6.95);
    g.add(nDormBody, nDormRoof);
    addDetailedWindow(g, { x: -0.2, y: eave + 0.98, z: -8.25, w: 2.15, h: 1.04, axis: 'z', side: -1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    // Wide center-West dark-roofed shed attic dormer (takkupa) with 3-bay horizontal window band (IMG_0372 frames 6-7!)
    const dormW = 3.0;
    const dormD = 5.2;
    const dormH = 1.65;
    const dormBody = new THREE.Mesh(new THREE.BoxGeometry(dormW, dormH, dormD), mats.whiteSiding);
    dormBody.position.set(-2.9, eave + dormH * 0.56, 1.4);
    dormBody.castShadow = true;
    const dormRoof = new THREE.Mesh(new THREE.BoxGeometry(dormW + 1.2, 0.24, dormD + 0.56), mats.charcoalRoof);
    dormRoof.position.set(-2.6, eave + dormH + 0.16, 1.4);
    dormRoof.rotation.z = 0.24;
    dormRoof.castShadow = true;
    g.add(dormBody, dormRoof);
    addDetailedWindow(g, { x: -2.9 - dormW / 2, y: eave + dormH * 0.58, z: 1.4, w: 3.45, h: 1.04, axis: 'x', side: -1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    // Long covered West veranda porch with white columns cleanly forward of main wall (IMG_0372 frames 6-7 & end frame 16!)
    const porchRoof = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.22, 9.8), mats.charcoalRoof);
    porchRoof.position.set(-5.80, 2.66, -2.8);
    porchRoof.rotation.z = 0.16;
    const porchFloor = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.22, 9.8), mats.plinth);
    porchFloor.position.set(-5.80, 0.08, -2.8);
    g.add(porchRoof, porchFloor);
    [-7.4, -4.4, -1.4, 1.8].forEach((pz) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.48, 0.14), mats.whiteTrim);
      col.position.set(-6.58, 1.38, pz);
      col.castShadow = true;
      g.add(col);
    });

    // Crisp ground-floor windows & front door facing Main East Street & North parking court
    addEntranceDoor(g, { x: -4.7, z: -0.6, axis: 'x', side: -1, doorMat: mats.darkWoodDoor, trimMat: mats.whiteTrim, glassMat: winMat, stepMat: mats.plinth, lampMat });
    addDetailedWindow(g, { x: -3.0 - ncgW / 2, y: 1.50, z: -4.6, w: 1.85, h: 1.24, axis: 'x', side: -1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -4.7, y: 1.50, z: 2.2, w: 1.65, h: 1.24, axis: 'x', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -4.7, y: 1.50, z: 5.8, w: 1.55, h: 1.24, axis: 'x', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    [-2.4, 2.2].forEach((wx) => {
      addDetailedWindow(g, { x: wx, y: 1.50, z: -8.4, w: 1.55, h: 1.20, axis: 'z', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    });

    // Black chimney stack on South-center ridge & small white/dark-roof back shed (#05)
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.25, 0.52), sharedMats.chimney);
    chim.position.set(0.8, ridge + 0.35, 3.6);
    g.add(chim);

    const shed = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.35, 5.5), mats.whiteSiding);
    shed.position.set(11.6, 1.32, -7.4);
    shed.castShadow = true;
    const shedR = new THREE.Mesh(makeGableRoofGeo(5.5, 3.8, 1.0, 0.24), mats.charcoalRoof);
    shedR.rotation.y = -Math.PI / 2;
    shedR.position.set(11.6, 2.48, -7.4);
    g.add(shed, shedR);

    grp.add(g);
    addFP(28.4, -14.6, 16.8, 9.4, Math.PI / 2);
    addFP(25.0, -19.0, 6.2, 6.2, 0);
    addFP(40.0, -22.0, 5.5, 3.8, Math.PI / 2);
    addFP(23.5, -26.2, 12.0, 6.8, 0);

    // Yard details for #01 (IMG_0372 frames 6-8 & end frames 14-16!):
    // Tall razor-straight clipped dark-green Thuja hedge running the entire West street frontage!
    grp.add(buildTerrainHedge(17.8, -21.8, 17.8, -3.6, { height: 1.65, baseW: 0.88, topW: 0.62, mat: mats.hedgeThuja, sampleY, name: 'EastWhite_StreetThujaHedge' }));
    // South return hedge separating #01's South lawn cleanly from #00's paver driveway (IMG_0372 frame 8!)
    grp.add(buildTerrainHedge(17.8, -3.6, 24.5, -3.6, { height: 1.45, baseW: 0.84, topW: 0.58, mat: mats.hedgeThuja, sampleY, name: 'EastWhite_SouthReturnHedge' }));
    // Low copper-beech winter shrub border right outside #01's South return along #00's driveway edge
    grp.add(buildTerrainHedge(18.6, -2.6, 24.2, -2.6, { height: 0.78, baseW: 0.62, topW: 0.48, mat: mats.hedgeCopper, sampleY, name: 'EastWhite_SouthCopperEdge' }));
    // Wide North paved parking forecourt between #01 and #10 with dark van, white van, copper border & twin bins (end frames 15-16!)
    grp.add(buildTerrainPad(22.0, -26.2, 13.8, 6.8, 0, 0.055, sampleY, mats.paverDrive, 'EastWhite_NorthParkingCourt'));
    grp.add(buildNeighborCar({ x: 21.6, z: -27.4, rot: Math.PI / 2, colorHex: 0x2e3238, isSuv: true, sampleY, name: 'EastWhite_DarkVan' }));
    grp.add(buildNeighborCar({ x: 22.8, z: -24.4, rot: Math.PI / 2, colorHex: 0xf0f1f4, isSuv: true, sampleY, name: 'EastWhite_WhiteVan' }));
    grp.add(buildTerrainHedge(17.5, -30.2, 23.5, -30.2, { height: 0.78, baseW: 0.72, topW: 0.55, mat: mats.hedgeCopper, sampleY, name: 'EastWhite_NorthCopperShrub' }));
    grp.add(buildWheelieBins(17.0, -23.0, Math.PI / 2, 2, sampleY, mats.wheelieBin));
  }

  // =========================================================================
  // 4. IMMEDIATE SOUTH-EAST NEIGHBOR ACROSS FROM VILLA #45 SOUTH LAWN (#00, Z = +10.5):
  //    Classic Swedish FALURÖD RED 1.5-Story Cross-Gable Villa (steep West gable with
  //    bold white bargeboards & twin 2x2 upstairs windows + North cross-gable wing!)
  //    PLUS Detached Faluröd Red Gable Garage with ICONIC BRIGHT YELLOW GARAGE DOOR (Z = +0.5)!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_SE_FalurodRedVilla';
    const cx = 29.5;
    const cz = 10.5;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();
    const lampMat = makePorchLampMat();

    const eave = 2.88;
    const ridge = 6.95;
    const rise = ridge - eave;

    // Main E-W 1.5-story Faluröd red gable villa (14.6 m E-W x 9.8 m N-S, West gable facing street!)
    const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(14.66, 1.8, 9.86), mats.plinth);
    mPlinth.position.y = -0.72;
    const mBody = new THREE.Mesh(new THREE.BoxGeometry(14.6, eave, 9.8), mats.faluRedSiding);
    mBody.position.y = eave / 2 + 0.16;
    mBody.castShadow = true;
    mBody.receiveShadow = true;
    const mRoof = new THREE.Mesh(makeGableRoofGeo(14.6, 9.8, rise, 0.44), mats.charcoalRoof);
    mRoof.position.y = eave + 0.14;
    mRoof.castShadow = true;
    mRoof.receiveShadow = true;
    g.add(mPlinth, mBody, mRoof);

    // West & East red gable triangles + crisp white vertical corner boards
    const triEW = new THREE.Shape();
    triEW.moveTo(-4.9, 0); triEW.lineTo(0, rise - 0.04); triEW.lineTo(4.9, 0); triEW.closePath();
    const triEWGeo = new THREE.ShapeGeometry(triEW);
    [-1, 1].forEach((s) => {
      const m = new THREE.Mesh(triEWGeo, mats.faluRedSiding);
      m.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      m.position.set(s * (7.3 + 0.018), eave + 0.14, 0);
      g.add(m);
    });
    [[-7.3, -4.9], [7.3, -4.9], [-7.3, 4.9], [7.3, 4.9]].forEach(([bx, bz]) => {
      const cb = new THREE.Mesh(new THREE.BoxGeometry(0.16, eave, 0.16), mats.whiteTrim);
      cb.position.set(bx, eave / 2 + 0.16, bz);
      g.add(cb);
    });

    // Bold crisp white gable bargeboards (vindskivor) on the prominent West street-facing gable (IMG_0372 frames 2, 5, 9, 10!)
    const wSlopeLen = Math.hypot(4.9 + 0.44, rise);
    const wSlopeAng = Math.atan2(rise, 4.9 + 0.44);
    [-1, 1].forEach((s) => {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.20, wSlopeLen), mats.whiteTrim);
      barge.position.set(-7.3 - 0.44, eave + 0.14 + rise / 2, s * (4.9 / 2 + 0.22));
      barge.rotation.x = s * wSlopeAng;
      g.add(barge);
    });

    // Iconic West gable windows (IMG_0372 frames 5, 9, 10!):
    // Twin side-by-side white 2x2 upstairs gable windows + two ground-floor white 2x2 windows!
    addDetailedWindow(g, { x: -7.3, y: eave + 1.48, z: -0.78, w: 1.12, h: 1.18, axis: 'x', side: -1, panesX: 2, panesY: 2, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -7.3, y: eave + 1.48, z: 0.78, w: 1.12, h: 1.18, axis: 'x', side: -1, panesX: 2, panesY: 2, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -7.3, y: 1.54, z: -2.25, w: 1.48, h: 1.24, axis: 'x', side: -1, panesX: 2, panesY: 2, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -7.3, y: 1.54, z: 2.25, w: 1.48, h: 1.24, axis: 'x', side: -1, panesX: 2, panesY: 2, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    // North-facing steep cross-gable wing projecting cleanly toward driveway with 1.4 m walkway clearance from garage!
    const nW = 6.8;
    const nD = 4.6;
    const nRise = rise - 0.35;
    const nPlinth = new THREE.Mesh(new THREE.BoxGeometry(nW + 0.06, 1.8, nD + 0.06), mats.plinth);
    nPlinth.position.set(0.4, -0.72, -3.8);
    const nBody = new THREE.Mesh(new THREE.BoxGeometry(nW, eave, nD), mats.faluRedSiding);
    nBody.position.set(0.4, eave / 2 + 0.16, -3.8);
    nBody.castShadow = true;
    const nRoof = new THREE.Mesh(makeGableRoofGeo(nD + 3.2, nW, nRise, 0.40), mats.charcoalRoof);
    nRoof.rotation.y = -Math.PI / 2;
    nRoof.position.set(0.4, eave + 0.14, -2.2);
    nRoof.castShadow = true;
    const nTri = new THREE.Shape();
    nTri.moveTo(-nW / 2, 0); nTri.lineTo(0, nRise - 0.04); nTri.lineTo(nW / 2, 0); nTri.closePath();
    const nTriM = new THREE.Mesh(new THREE.ShapeGeometry(nTri), mats.faluRedSiding);
    nTriM.rotation.y = Math.PI;
    nTriM.position.set(0.4, eave + 0.14, -3.8 - nD / 2 - 0.018);
    g.add(nPlinth, nBody, nRoof, nTriM);

    // Crisp white bargeboards, upstairs gable window & entrance door on North cross-gable wing
    const nSlopeLen = Math.hypot(nW / 2 + 0.4, nRise);
    const nSlopeAng = Math.atan2(nRise, nW / 2 + 0.4);
    [-1, 1].forEach((s) => {
      const barge = new THREE.Mesh(new THREE.BoxGeometry(nSlopeLen, 0.18, 0.08), mats.whiteTrim);
      barge.position.set(0.4 + s * (nW / 4 + 0.2), eave + 0.14 + nRise / 2, -3.8 - nD / 2 - 0.40);
      barge.rotation.z = -s * nSlopeAng;
      g.add(barge);
    });
    addDetailedWindow(g, { x: 0.4, y: eave + 1.32, z: -3.8 - nD / 2, w: 1.35, h: 1.16, axis: 'z', side: -1, panesX: 2, panesY: 2, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addEntranceDoor(g, { x: -1.2, z: -3.8 - nD / 2, axis: 'z', side: -1, doorMat: mats.whiteTrim, trimMat: mats.whiteTrim, glassMat: winMat, stepMat: mats.plinth, lampMat });
    addDetailedWindow(g, { x: 1.8, y: 1.54, z: -3.8 - nD / 2, w: 1.35, h: 1.20, axis: 'z', side: -1, panesX: 2, panesY: 2, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    // Chimney on main ridge
    const chim = new THREE.Mesh(new THREE.BoxGeometry(0.50, 1.20, 0.50), sharedMats.chimney);
    chim.position.set(1.6, ridge + 0.36, 0.8);
    g.add(chim);

    // DETACHED FALURÖD RED GABLE GARAGE WITH BRIGHT SUNNY-YELLOW GARAGE DOOR (Z = +0.5, IMG_0372 frames 5, 8, 9!)
    const garX = -2.7; // world X = 26.8
    const garZ = -10.0; // world Z = +0.5
    const garW = 7.6;
    const garD = 5.0;
    const garH = 2.55;
    const garRise = 1.65;
    const gPlinth = new THREE.Mesh(new THREE.BoxGeometry(garW + 0.06, 1.8, garD + 0.06), mats.plinth);
    gPlinth.position.set(garX, -0.72, garZ);
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(garW, garH, garD), mats.faluRedSiding);
    gBody.position.set(garX, garH / 2 + 0.14, garZ);
    gBody.castShadow = true;
    gBody.receiveShadow = true;
    const gRoof = new THREE.Mesh(makeGableRoofGeo(garW, garD, garRise, 0.32), mats.charcoalRoof);
    gRoof.position.set(garX, garH + 0.12, garZ);
    gRoof.castShadow = true;
    const gTri = new THREE.Shape();
    gTri.moveTo(-garD / 2, 0); gTri.lineTo(0, garRise - 0.03); gTri.lineTo(garD / 2, 0); gTri.closePath();
    const gTriM = new THREE.Mesh(new THREE.ShapeGeometry(gTri), mats.faluRedSiding);
    gTriM.rotation.y = -Math.PI / 2;
    gTriM.position.set(garX - garW / 2 - 0.018, garH + 0.12, garZ);
    // White garage corner boards & bargeboards + ICONIC BRIGHT SUNNY-YELLOW GARAGE DOOR facing West!
    const gSlopeLen = Math.hypot(garD / 2 + 0.32, garRise);
    const gSlopeAng = Math.atan2(garRise, garD / 2 + 0.32);
    [-1, 1].forEach((s) => {
      const gb = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.16, gSlopeLen), mats.whiteTrim);
      gb.position.set(garX - garW / 2 - 0.32, garH + 0.12 + garRise / 2, garZ + s * (garD / 4 + 0.16));
      gb.rotation.x = s * gSlopeAng;
      g.add(gb);
      const gcb = new THREE.Mesh(new THREE.BoxGeometry(0.14, garH, 0.14), mats.whiteTrim);
      gcb.position.set(garX - garW / 2, garH / 2 + 0.14, garZ + s * (garD / 2));
      g.add(gcb);
    });
    const yDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.20, 2.74), mats.whiteTrim);
    yDoorFrame.position.set(garX - garW / 2 - 0.02, 1.24, garZ);
    const yDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.08, 2.54), mats.yellowDoor);
    yDoor.position.set(garX - garW / 2 - 0.04, 1.22, garZ);
    g.add(gPlinth, gBody, gRoof, gTriM, yDoorFrame, yDoor);

    grp.add(g);
    addFP(29.5, 10.5, 14.6, 9.8, 0);
    addFP(29.9, 6.1, 6.8, 5.2, 0);
    addFP(26.8, 0.5, 7.6, 5.0, 0);
    addFP(19.2, 1.0, 8.8, 6.6, 0);

    // Yard details for #00 (IMG_0372 frames 5, 8, 9, 10, 11 & IMG_0373 frames 13-16!):
    // Wide concrete paver driveway straight from Main East Street to the yellow-door garage + silver Volvo hatchback!
    grp.add(buildTerrainPad(19.2, 1.0, 8.6, 6.6, 0, 0.055, sampleY, mats.paverDrive, 'SERed_PaverDrive'));
    grp.add(buildNeighborCar({ x: 20.6, z: 2.8, rot: Math.PI / 2 + 0.14, colorHex: 0xd0d4d8, sampleY, name: 'SERed_SilverVolvo' }));
    // Clipped lush medium-green privet hedge along driveway South edge + West street edge + wheelie bin at NW corner (IMG_0372 frame 10!)
    grp.add(buildTerrainHedge(17.6, 4.6, 22.0, 4.6, { height: 1.15, baseW: 0.74, topW: 0.56, mat: mats.hedgePrivet, sampleY, name: 'SERed_DriveReturnHedge' }));
    grp.add(buildTerrainHedge(17.6, 4.6, 17.6, 18.6, { height: 1.28, baseW: 0.78, topW: 0.58, mat: mats.hedgePrivet, sampleY, name: 'SERed_StreetHedge' }));
    grp.add(buildWheelieBins(16.9, 5.2, Math.PI / 2, 1, sampleY, mats.wheelieBin));
    // Flush-joined stepped South corner hedge (low front section stepping up into tall sculpted Thuja along South border!)
    grp.add(buildTerrainHedge(17.6, 18.6, 23.2, 18.6, { height: 1.20, baseW: 0.84, topW: 0.62, mat: mats.hedgePrivet, sampleY, name: 'SERed_SouthLowHedge' }));
    grp.add(buildTerrainHedge(22.6, 19.2, 35.5, 19.2, { height: 2.35, baseW: 1.08, topW: 0.68, mat: mats.hedgeThuja, sampleY, name: 'SERed_SculptedBackHedge' }));
    // Two curbside cars cleanly on the East asphalt lane beside #00's green hedge (IMG_0372 frames 10-12 & IMG_0373 frames 13-16!)
    grp.add(buildNeighborCar({ x: 13.95, z: 9.2, rot: Math.PI, colorHex: 0x737982, sampleY, name: 'SERed_CurbGreyVolvo' }));
    grp.add(buildNeighborCar({ x: 13.95, z: 15.2, rot: Math.PI, colorHex: 0x24282e, sampleY, name: 'SERed_CurbDarkSedan' }));
  }

  // =========================================================================
  // 5. SE T-JUNCTION CORNER NEIGHBOR (#08): Dark-Red 1-Story Villa
  //    Integral NW recessed white garage, glowing gold Swedish Adventsstjärna star,
  //    sweeping driveway + stepping stones + rockery bed + wooden picket fence on retaining wall!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_SE_RedPicketHouse';
    const cx = 29.8;
    const cz = 37.5;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();
    const starLampMat = makePorchLampMat(0xffe17d, 0.85); // Iconic warm glowing gold Christmas star!

    const eave = 2.68;
    const ridge = 4.95;
    const rise = ridge - eave;

    // Main dark-red 1-story hipped-roof L-villa (16.6 x 10.6 m, integral NW garage facing West/North!)
    const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(16.66, 1.8, 10.66), mats.plinth);
    mPlinth.position.y = -0.72;
    const mBody = new THREE.Mesh(new THREE.BoxGeometry(16.6, eave, 10.6), mats.darkRedSiding);
    mBody.position.y = eave / 2 + 0.16;
    mBody.castShadow = true;
    mBody.receiveShadow = true;
    const mRoof = new THREE.Mesh(makeHippedRoofGeo(16.6, 10.6, rise, 0.44), mats.charcoalRoof);
    mRoof.position.y = eave + 0.14;
    mRoof.castShadow = true;
    mRoof.receiveShadow = true;
    g.add(mPlinth, mBody, mRoof);

    // Subtle East-South rear extension wing (matching dn_map_zoom.png footprint!)
    const rBody = new THREE.Mesh(new THREE.BoxGeometry(6.8, eave, 5.4), mats.darkRedSiding);
    rBody.position.set(4.9, eave / 2 + 0.16, 4.4);
    const rRoof = new THREE.Mesh(makeHippedRoofGeo(6.8, 5.4, rise * 0.72, 0.34), mats.charcoalRoof);
    rRoof.position.set(4.9, eave + 0.14, 4.4);
    g.add(rBody, rRoof);

    // Integral recessed white garage door on the North-West front facade (IMG_0372 frames 11-13!)
    const gFrame = new THREE.Mesh(new THREE.BoxGeometry(2.75, 2.20, 0.10), mats.whiteTrim);
    gFrame.position.set(-4.6, 1.24, -5.32);
    const gDoor = new THREE.Mesh(new THREE.BoxGeometry(2.50, 2.06, 0.08), mats.whiteTrim);
    gDoor.position.set(-4.6, 1.22, -5.34);
    g.add(gFrame, gDoor);

    // Glowing golden Swedish star ornament mounted on the red front wall beside the garage!
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), starLampMat);
    star.scale.set(1.0, 1.0, 0.25);
    star.position.set(-2.2, 2.08, -5.36);
    g.add(star);

    // Front entrance door + white-trimmed windows on North & West facades (IMG_0373 frame 12!)
    addEntranceDoor(g, { x: -1.4, z: -5.3, axis: 'z', side: -1, doorMat: mats.darkWoodDoor, trimMat: mats.whiteTrim, glassMat: winMat, stepMat: mats.plinth });
    addDetailedWindow(g, { x: 1.8, y: 1.48, z: -5.3, w: 1.45, h: 1.18, axis: 'z', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: 5.0, y: 1.48, z: -5.3, w: 1.45, h: 1.18, axis: 'z', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -8.3, y: 1.48, z: -1.6, w: 1.18, h: 1.16, axis: 'x', side: -1, panesX: 1, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    addDetailedWindow(g, { x: -8.3, y: 1.48, z: 1.4, w: 1.18, h: 1.16, axis: 'x', side: -1, panesX: 1, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });

    grp.add(g);
    addFP(29.8, 37.5, 16.6, 10.6, 0);
    addFP(34.7, 41.9, 6.8, 5.4, 0);

    // Yard details for #08 (IMG_0372 frames 11-13 & IMG_0373 frames 12-13!):
    // Sweeping concrete/paver driveway from SE T-junction straight to the NW white garage door
    grp.add(buildTerrainPad(22.2, 27.6, 9.5, 7.6, 0.22, 0.056, sampleY, mats.paverDrive, 'SERed_Driveway'));
    // Concrete stepping stones & low stone rockery shrub bed beside front walk
    for (let s = 0; s < 5; s++) {
      const sx = 24.5 + s * 0.95;
      const sz = 29.0 + s * 0.65;
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.06, 0.45), mats.paleStonePad);
      slab.position.set(sx, sampleY(sx, sz) + 0.05, sz);
      grp.add(slab);
    }
    grp.add(buildEvergreenShrubBed(30.5, 29.5, 5.2, 2.2, 0.85, sampleY, mats.juniperDark, 'SERed_RockeryShrubs'));
    // Classic weathered-brown wooden picket fence on low concrete retaining wall along West forest path + grass-verge green hedge strip!
    grp.add(buildPicketFence(16.6, 33.2, 16.6, 48.0, { wallH: 0.42, fenceH: 0.96, sampleY, woodMat: mats.picketWood, stoneMat: mats.stoneWall, name: 'SERed_WestPicketFence' }));
    grp.add(buildTerrainHedge(15.6, 34.0, 15.6, 47.5, { height: 0.48, baseW: 0.45, topW: 0.38, mat: mats.hedgePrivet, sampleY, name: 'SERed_PathVergeHedge' }));
  }

  // =========================================================================
  // 6. IMMEDIATE SOUTH NEIGHBOR ACROSS T-JUNCTION (#02): Crisp White 1-Story Villa
  //    Attached FLAT-ROOFED white East garage, black downspouts, gravel splash border,
  //    South solar panels, driveway with grey SUV, twin bins, umbrella tree & blue walk sign!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_South1_WhiteVilla';
    const cx = -5.5;
    const cz = 36.2;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();
    const lampMat = makePorchLampMat();

    const eave = 2.68;
    const ridge = 4.82;
    const rise = ridge - eave;

    // Main white 1-story gable house (16.0 x 9.0 m)
    const mPlinth = new THREE.Mesh(new THREE.BoxGeometry(16.06, 1.8, 9.06), mats.plinth);
    mPlinth.position.y = -0.72;
    const mBody = new THREE.Mesh(new THREE.BoxGeometry(16.0, eave, 9.0), mats.whiteSiding);
    mBody.position.y = eave / 2 + 0.16;
    mBody.castShadow = true;
    mBody.receiveShadow = true;
    const mRoof = new THREE.Mesh(makeGableRoofGeo(16.0, 9.0, rise, 0.40), mats.charcoalRoof);
    mRoof.position.y = eave + 0.14;
    mRoof.castShadow = true;
    mRoof.receiveShadow = true;
    g.add(mPlinth, mBody, mRoof);

    // Gable wall infill triangles
    const tri = new THREE.Shape();
    tri.moveTo(-4.5, 0); tri.lineTo(0, rise - 0.03); tri.lineTo(4.5, 0); tri.closePath();
    const triGeo = new THREE.ShapeGeometry(tri);
    [-1, 1].forEach((s) => {
      const m = new THREE.Mesh(triGeo, mats.whiteSiding);
      m.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
      m.position.set(s * (8.0 + 0.018), eave + 0.14, 0);
      g.add(m);
    });

    // South-facing rooftop black solar array (+Z slope, visible in dn_map_zoom.png!)
    const halfSpan = 4.5 + 0.40;
    const slopeAng = Math.atan2(rise, halfSpan);
    const zOff = 9.0 * 0.24;
    const roofY = eave + 0.14 + rise * (1 - zOff / halfSpan);
    const solar = new THREE.Mesh(new THREE.BoxGeometry(10.5, 0.05, Math.hypot(halfSpan, rise) * 0.56), mats.solar);
    solar.position.set(0, roofY + 0.07, zOff);
    solar.rotation.x = slopeAng;
    g.add(solar);

    // North street-facing entrance door + crisp multi-pane windows (IMG_0372 frame 14 & IMG_0373 frame 9!)
    addEntranceDoor(g, { x: 2.2, z: -4.5, axis: 'z', side: -1, doorMat: mats.whiteTrim, trimMat: mats.whiteTrim, glassMat: winMat, stepMat: mats.plinth, lampMat });
    [-5.2, -1.6, 5.2].forEach((wx) => {
      addDetailedWindow(g, { x: wx, y: 1.48, z: -4.5, w: 1.65, h: 1.22, axis: 'z', side: -1, panesX: 3, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    });

    // ATTACHED FLAT-ROOFED WHITE EAST GARAGE (exact IMG_0373 frames 9-11 & 14-15!)
    const garX = 10.6;
    const garZ = -1.2;
    const garW = 5.4;
    const garD = 8.4;
    const garH = 2.58;
    const gPlinth = new THREE.Mesh(new THREE.BoxGeometry(garW + 0.06, 1.8, garD + 0.06), mats.plinth);
    gPlinth.position.set(garX, -0.72, garZ);
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(garW, garH, garD), mats.whiteSiding);
    gBody.position.set(garX, garH / 2 + 0.14, garZ);
    gBody.castShadow = true;
    gBody.receiveShadow = true;
    // Crisp dark flat-roof fascia cap & black corner downspouts (IMG_0373 frames 14-15!)
    const gCap = new THREE.Mesh(new THREE.BoxGeometry(garW + 0.24, 0.20, garD + 0.24), mats.gutterBlack);
    gCap.position.set(garX, garH + 0.20, garZ);
    const gDoorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.86, 2.22, 0.06), mats.whiteTrim);
    gDoorFrame.position.set(garX, 1.24, garZ - garD / 2 - 0.02);
    const gDoor = new THREE.Mesh(new THREE.BoxGeometry(2.62, 2.08, 0.06), mats.offWhitePlaster);
    gDoor.position.set(garX, 1.22, garZ - garD / 2 - 0.04);
    [[garX + garW / 2 + 0.05, garZ - garD / 2 + 0.18], [garX + garW / 2 + 0.05, garZ + garD / 2 - 0.18]].forEach(([dx, dz]) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, garH + 0.2, 6), mats.gutterBlack);
      pipe.position.set(dx, garH / 2 + 0.15, dz);
      g.add(pipe);
    });
    g.add(gPlinth, gBody, gCap, gDoorFrame, gDoor);

    grp.add(g);
    addFP(-5.5, 36.2, 16.0, 9.0, 0);
    addFP(5.1, 35.0, 5.4, 8.4, 0);
    addFP(4.6, 26.2, 6.5, 9.2, 0);
    addFP(-6.2, 26.8, 4.0, 4.0, 0);

    // Yard details for #02 (IMG_0373 frames 8-16!):
    // Wide grey driveway to the white flat-roofed garage + dark grey Volvo XC40 SUV parked cleanly in front!
    grp.add(buildTerrainPad(4.6, 26.2, 6.2, 9.2, 0, 0.055, sampleY, mats.paverDrive, 'SouthWhite_Driveway'));
    grp.add(buildNeighborCar({ x: 4.6, z: 26.0, rot: 0.04, colorHex: 0x3b4249, isSuv: true, sampleY, name: 'SouthWhite_GreySUV' }));
    // Gravel splash apron around East/South sides of white garage (IMG_0373 frames 14-15!)
    grp.add(buildTerrainPad(5.2, 39.8, 6.6, 1.4, 0, 0.045, sampleY, mats.gravelSplash, 'SouthWhite_GravelSplash'));
    // Twin dark wheelie bins & pruned ornamental umbrella tree by North front lawn (IMG_0372 frame 14!)
    grp.add(buildWheelieBins(-2.8, 25.4, 0, 2, sampleY, mats.wheelieBin));
    grp.add(buildWinterYardTree(-6.2, 26.8, 3.4, 1.65, sampleY, mats.bark, mats.winterTwigs, 'SouthWhite_UmbrellaTree'));
    // Galvanized post with round BLUE Swedish pedestrian/cycle sign at SE path corner (IMG_0373 frames 10-11!)
    const signX = 9.4;
    const signZ = 27.0;
    const signY = sampleY(signX, signZ);
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.035, 2.6, 8), mats.galvMetal);
    signPost.position.set(signX, signY + 1.3, signZ);
    const signDisc = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.24, 0.03, 18),
      new THREE.MeshStandardMaterial({ color: 0x1659a8, roughness: 0.35 })
    );
    signDisc.rotation.x = Math.PI / 2;
    signDisc.position.set(signX, signY + 2.38, signZ);
    grp.add(signPost, signDisc);
  }

  // =========================================================================
  // 7. NE STREET-BEND NEIGHBOR (#10): Modern Two-Tone Split-Level 2-Story Villa
  //    White plastered lower story + slate blue-grey timber upper story +
  //    cantilevered West wooden-slat balcony, copper-beech curb hedge & parking court!
  // =========================================================================
  {
    const g = new THREE.Group();
    g.name = 'DirectNeighbor_NE_BlueGrey2Story';
    const cx = 31.5;
    const cz = -42.5;
    const yG = sampleY(cx, cz);
    g.position.set(cx, yG, cz);
    const winMat = makeWinMat();

    const w = 14.6;
    const d = 10.6;
    const hLow = 2.35;
    const hUp = 2.35;
    const eave = hLow + hUp;
    const rise = 2.05;

    // Concrete foundation skirt
    const plinth = new THREE.Mesh(new THREE.BoxGeometry(w + 0.06, 1.8, d + 0.06), mats.plinth);
    plinth.position.y = -0.75;
    // Lower story: white plastered ground floor (IMG_0372 frame 15 & IMG_0375 frame 13!)
    const lowBody = new THREE.Mesh(new THREE.BoxGeometry(w, hLow, d), mats.offWhitePlaster);
    lowBody.position.y = hLow / 2 + 0.12;
    lowBody.castShadow = true;
    lowBody.receiveShadow = true;
    // Upper story: cool slate blue-grey vertical wood cladding!
    const upBody = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, hUp, d + 0.12), mats.blueGreySiding);
    upBody.position.y = hLow + hUp / 2 + 0.12;
    upBody.castShadow = true;
    upBody.receiveShadow = true;
    // Low-pitched dark charcoal hipped roof
    const roof = new THREE.Mesh(makeHippedRoofGeo(w + 0.12, d + 0.12, rise, 0.46), mats.charcoalRoof);
    roof.position.y = eave + 0.12;
    roof.castShadow = true;
    roof.receiveShadow = true;
    g.add(plinth, lowBody, upBody, roof);

    // Long cantilevered West-facing upper balcony with slate-grey vertical slat railing (IMG_0372 frame 15!)
    const balcDeck = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.18, 7.6), mats.whiteTrim);
    balcDeck.position.set(-w / 2 - 0.65, hLow + 0.14, 0.2);
    const balcRail = new THREE.Mesh(new THREE.BoxGeometry(0.10, 1.02, 7.6), mats.blueGreySiding);
    balcRail.position.set(-w / 2 - 1.32, hLow + 0.72, 0.2);
    const balcCap = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.08, 7.65), mats.whiteTrim);
    balcCap.position.set(-w / 2 - 1.32, hLow + 1.24, 0.2);
    g.add(balcDeck, balcRail, balcCap);

    // Ground-floor integral white garage door & modern windows on both stories facing West street
    const garDoor = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.02, 2.55), mats.whiteTrim);
    garDoor.position.set(-w / 2 - 0.03, 1.15, 2.8);
    g.add(garDoor);
    [-2.8, 0.0].forEach((wz) => {
      addDetailedWindow(g, { x: -w / 2, y: 1.38, z: wz, w: 1.40, h: 1.10, axis: 'x', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    });
    [-3.0, 0.0, 3.0].forEach((wz) => {
      addDetailedWindow(g, { x: -w / 2 - 0.06, y: hLow + 1.42, z: wz, w: 1.45, h: 1.15, axis: 'x', side: -1, panesX: 2, panesY: 1, trimMat: mats.whiteTrim, sillMat: mats.sillDark, glassMat: winMat });
    });

    // Attached SW flat-roofed single garage/carport wing
    const swGar = new THREE.Mesh(new THREE.BoxGeometry(6.0, 2.48, 6.2), mats.offWhitePlaster);
    swGar.position.set(-6.0, 1.36, 5.6);
    swGar.castShadow = true;
    const swCap = new THREE.Mesh(new THREE.BoxGeometry(6.3, 0.22, 6.5), mats.flatRoofDark);
    swCap.position.set(-6.0, 2.66, 5.6);
    g.add(swGar, swCap);

    grp.add(g);
    addFP(31.5, -42.5, 14.6, 10.6, 0);
    addFP(25.5, -36.9, 6.0, 6.2, 0);
    addFP(19.6, -39.5, 9.2, 10.5, 0);

    // Yard details for #10 (IMG_0372 frame 15 & IMG_0375 frames 12-13!):
    // Wide gravel/paver front parking court with 2 parked white/silver cars
    grp.add(buildTerrainPad(19.6, -39.5, 9.2, 10.5, 0, 0.054, sampleY, mats.paverDrive, 'NEBlueGrey_ParkingCourt'));
    grp.add(buildNeighborCar({ x: 18.8, z: -36.8, rot: Math.PI / 2, colorHex: 0xefefef, isSuv: true, sampleY, name: 'NEBlueGrey_WhiteSUV' }));
    grp.add(buildNeighborCar({ x: 18.6, z: -40.5, rot: Math.PI / 2, colorHex: 0xc2c6cc, sampleY, name: 'NEBlueGrey_SilverCar' }));
    // Low copper-beech winter hedge along street edge North of parking court
    grp.add(buildTerrainHedge(16.8, -49.5, 16.8, -43.5, { height: 0.72, baseW: 0.60, topW: 0.45, mat: mats.hedgeCopper, sampleY, name: 'NEBlueGrey_CopperHedge' }));
  }

  // =========================================================================
  // 8. ROOF-WINDOW & STREET VERGE LANDMARK POLISH:
  //    - Tall 10 m white Swedish flagpole + perimeter hedges in NW #07 yard (IMG_0376!)
  //    - Anonymized galvanized street sign pole + grey utility cabinet at Villa #45 SE corner!
  // =========================================================================
  {
    // Tall white Swedish flagpole in NW neighbor #07's backyard (visible over our garage in IMG_0376 frames 2-5!)
    const fpX = -22.5;
    const fpZ = -27.5;
    const fpY = sampleY(fpX, fpZ);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.075, 10.2, 8), mats.whiteTrim);
    pole.position.set(fpX, fpY + 5.1, fpZ);
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), mats.yellowDoor);
    finial.position.set(fpX, fpY + 10.25, fpZ);
    grp.add(pole, finial);

    // NW neighbor #07 West perimeter green hedge separating #07 from #12 (from LiDAR X = -40.2!)
    grp.add(buildTerrainHedge(-40.2, -56.5, -40.2, -18.5, { height: 1.75, baseW: 0.80, topW: 0.56, mat: mats.hedgeThuja, sampleY, name: 'NW07_WestHedge' }));

    // Villa #45 SE hedge corner: anonymized white street-sign blades right beside SE_Corner_UtilityBox (IMG_0372 frame 16!)
    const ux = 6.60;
    const uz = 17.64;
    const uy = sampleY(ux, uz);
    const signPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.04, 3.4, 8), mats.galvMetal);
    signPole.position.set(ux, uy + 1.7, uz);
    const blade1 = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.14, 0.03), mats.whiteTrim);
    blade1.position.set(ux + 0.30, uy + 3.15, uz);
    const blade2 = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.68), mats.whiteTrim);
    blade2.position.set(ux, uy + 2.96, uz - 0.30);
    grp.add(signPole, blade1, blade2);
  }

  // Disable castShadow on direct-neighbor meshes far outside Villa #45's +-21 m sun shadow frustum
  grp.updateMatrixWorld(true);
  const tmpPos = new THREE.Vector3();
  grp.traverse((o) => {
    if (o.isMesh && o.castShadow) {
      o.getWorldPosition(tmpPos);
      if (Math.abs(tmpPos.x) > 26 || Math.abs(tmpPos.z) > 26) o.castShadow = false;
    }
  });

  return {
    group: grp,
    count: 7,
    protectedMaterials,
    setEveningStrength(s) {
      warmLampMats.forEach(({ mat, base }) => {
        mat.emissiveIntensity = base + s * 1.85;
      });
    },
  };
}
