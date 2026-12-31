import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { buildRoomScene } from '../src/roomBuilder.js';
import { buildHouseScene } from '../src/houseBuilder.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

// ==================== PURE-JS RGBA -> PNG ENCODER (for Node GLTFExporter) ====================
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, crcInput, crcBuf]);
}

function encodeRGBAtoPNG(rgba, width, height) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0; // filter type None
    const srcOff = y * stride;
    raw.set(rgba.subarray(srcOff, srcOff + stride), y * (stride + 1) + 1);
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// ==================== MINIMAL NODE SHIMS FOR THREE.GLTFExporter ====================
if (typeof globalThis.ImageData === 'undefined') {
  globalThis.ImageData = class ImageData {
    constructor(data, width, height) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
}

if (typeof globalThis.FileReader === 'undefined') {
  globalThis.FileReader = class FileReader {
    readAsArrayBuffer(blob) {
      blob.arrayBuffer().then((buf) => {
        this.result = buf;
        if (this.onloadend) this.onloadend({ target: this });
        else if (this.onload) this.onload({ target: this });
      });
    }
    readAsDataURL(blob) {
      blob.arrayBuffer().then((buf) => {
        const b64 = Buffer.from(buf).toString('base64');
        this.result = `data:${blob.type || 'application/octet-stream'};base64,${b64}`;
        if (this.onloadend) this.onloadend({ target: this });
        else if (this.onload) this.onload({ target: this });
      });
    }
  };
}

if (typeof globalThis.document === 'undefined') {
  globalThis.document = {
    createElement(tag) {
      if (tag !== 'canvas') return {};
      let _width = 1;
      let _height = 1;
      let _pixels = null;
      let _flipY = false;

      const canvas = {
        get width() { return _width; },
        set width(v) { _width = v; },
        get height() { return _height; },
        set height(v) { _height = v; },
        getContext() {
          return {
            translate() {},
            scale(sx, sy) {
              if (sy < 0) _flipY = true;
            },
            putImageData(imgData) {
              _width = imgData.width;
              _height = imgData.height;
              if (_flipY) {
                const flipped = new Uint8Array(imgData.data.length);
                const stride = _width * 4;
                for (let y = 0; y < _height; y++) {
                  const srcY = _height - 1 - y;
                  flipped.set(
                    imgData.data.subarray(srcY * stride, (srcY + 1) * stride),
                    y * stride
                  );
                }
                _pixels = flipped;
              } else {
                _pixels = new Uint8Array(imgData.data);
              }
            },
          };
        },
        toBlob(cb, mimeType = 'image/png') {
          const png = encodeRGBAtoPNG(_pixels || new Uint8Array(_width * _height * 4), _width, _height);
          cb(new Blob([png], { type: mimeType }));
        },
        toDataURL(mimeType = 'image/png') {
          const png = encodeRGBAtoPNG(_pixels || new Uint8Array(_width * _height * 4), _width, _height);
          return `data:${mimeType};base64,${png.toString('base64')}`;
        },
      };
      return canvas;
    },
  };
}

// ==================== GENERATE MTL FILE FOR OBJ ====================
function generateMTL(root) {
  const seen = new Map();
  root.traverse((obj) => {
    if (obj.isMesh && obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        const name = (m.name || `Mat_${m.uuid.slice(0, 6)}`).replace(/\s+/g, '_');
        if (!seen.has(name)) seen.set(name, m);
      }
    }
  });

  const lines = ['# Wavefront MTL for Attic Bedroom 3D Model (IMG_0364.MP4)', ''];
  for (const [name, m] of seen.entries()) {
    const c = m.color || new THREE.Color(0.8, 0.8, 0.8);
    const rough = m.roughness ?? 0.5;
    const ns = Math.max(2, Math.round((1 - rough) * 180));
    lines.push(`newmtl ${name}`);
    lines.push(`Ka ${(c.r * 0.2).toFixed(4)} ${(c.g * 0.2).toFixed(4)} ${(c.b * 0.2).toFixed(4)}`);
    lines.push(`Kd ${c.r.toFixed(4)} ${c.g.toFixed(4)} ${c.b.toFixed(4)}`);
    lines.push(`Ks ${(0.15 + (m.metalness ?? 0) * 0.6).toFixed(4)} ${(0.15 + (m.metalness ?? 0) * 0.6).toFixed(4)} ${(0.15 + (m.metalness ?? 0) * 0.6).toFixed(4)}`);
    lines.push(`Ns ${ns}`);
    if (m.transparent && m.opacity < 1) {
      lines.push(`d ${m.opacity.toFixed(3)}`);
    } else {
      lines.push('d 1.000');
    }
    lines.push('illum 2', '');
  }
  return lines.join('\n');
}

// ==================== RUN EXPORTS ====================
async function exportTarget(baseName, root, description) {
  root.updateMatrixWorld(true);
  let meshCount = 0;
  let triCount = 0;
  root.traverse((obj) => {
    if (obj.isMesh && obj.geometry) {
      meshCount++;
      const idx = obj.geometry.index;
      triCount += idx ? idx.count / 3 : obj.geometry.attributes.position.count / 3;
    }
  });
  console.log(`\n[${baseName}] Built scene: ${meshCount} meshes, ${Math.round(triCount)} triangles`);

  const gltfExporter = new GLTFExporter();
  const glbBuffer = await new Promise((resolve, reject) => {
    gltfExporter.parse(
      root,
      (result) => {
        if (result instanceof ArrayBuffer) resolve(Buffer.from(result));
        else reject(new Error('Expected ArrayBuffer for binary GLB export'));
      },
      (err) => reject(err),
      { binary: true, onlyVisible: true, maxTextureSize: 1024 }
    );
  });

  const glbPath = path.join(ROOT_DIR, `${baseName}.glb`);
  fs.writeFileSync(glbPath, glbBuffer);

  const magic = glbBuffer.toString('ascii', 0, 4);
  const jsonLen = glbBuffer.readUInt32LE(12);
  const gltfJson = JSON.parse(glbBuffer.toString('utf8', 20, 20 + jsonLen));
  console.log(
    `Exported ${baseName}.glb: ${(glbBuffer.length / 1024).toFixed(1)} KB ` +
    `(magic=${magic}, nodes=${gltfJson.nodes?.length}, meshes=${gltfJson.meshes?.length}, ` +
    `materials=${gltfJson.materials?.length}, images=${gltfJson.images?.length ?? 0})`
  );

  const objExporter = new OBJExporter();
  const objRaw = objExporter.parse(root);
  const objText = `# ${description}\nmtllib ${baseName}.mtl\n${objRaw}`;
  const objPath = path.join(ROOT_DIR, `${baseName}.obj`);
  const mtlPath = path.join(ROOT_DIR, `${baseName}.mtl`);
  fs.writeFileSync(objPath, objText, 'utf8');
  fs.writeFileSync(mtlPath, generateMTL(root), 'utf8');
  console.log(
    `Exported ${baseName}.obj: ${(Buffer.byteLength(objText) / 1024).toFixed(1)} KB, ` +
    `${baseName}.mtl: ${(fs.statSync(mtlPath).size / 1024).toFixed(1)} KB`
  );
}

async function main() {
  const house = buildHouseScene({ includeLights: false });
  console.log('House metadata:', JSON.stringify(house.metadata));
  await exportTarget('house_model', house.root, '2-Story Nordic House 3D Model reconstructed from IMG_0364.MP4 + IMG_0365.MP4');

  const atticOnly = buildRoomScene({ includeLights: false });
  await exportTarget('room_model', atticOnly.root, 'Attic Bedroom 3D Model reconstructed from IMG_0364.MP4');
}

main().catch((err) => {
  console.error('Export failed:', err);
  process.exit(1);
});
