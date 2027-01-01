#!/usr/bin/env node
/**
 * Local privacy-safe Lantmäteriet STAC Höjd downloader for Villa #45 surrounding terrain.
 *
 * - Runs strictly on your local machine; credentials are NEVER written to disk or git.
 * - Downloads only the newest overlapping COG/COPC tiles into gitignored `local_terrain/`.
 * - Supports Basic Auth (Geotorget system account) or Bearer Token, via interactive prompt
 *   or environment variables (`LM_USER` + `LM_PASS`, or `LM_TOKEN`).
 *
 * Usage:
 *   node scripts/fetch_terrain.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const STAC_API = 'https://api.lantmateriet.se/stac-hojd/v1';
const OUT_DIR = path.resolve(process.cwd(), 'local_terrain');

// Exact WGS84 (lat, lon) -> SWEREF 99 TM (EPSG:3006) projection (Karney / Krüger series, <1 mm accuracy)
function wgs84ToSweref99TM(latDeg, lonDeg) {
  const a = 6378137.0;
  const f = 1 / 298.257222101; // GRS80
  const k0 = 0.9996;
  const lon0 = (15.0 * Math.PI) / 180;
  const falseEasting = 500000.0;

  const e2 = f * (2 - f);
  const n = f / (2 - f);
  const aHat = (a / (1 + n)) * (1 + (n * n) / 4 + (n ** 4) / 64);

  const A = e2;
  const B = (5 * e2 * e2 - e2 ** 3) / 6;
  const C = (104 * (e2 ** 3) - 45 * (e2 ** 4)) / 120;
  const D = (1237 * (e2 ** 4)) / 1260;

  const phi = (latDeg * Math.PI) / 180;
  const lam = (lonDeg * Math.PI) / 180;
  const sinPhi = Math.sin(phi);
  const phiStar = phi - sinPhi * Math.cos(phi) * (A + B * sinPhi ** 2 + C * sinPhi ** 4 + D * sinPhi ** 6);

  const dLam = lam - lon0;
  const xiPrim = Math.atan(Math.tan(phiStar) / Math.cos(dLam));
  const etaPrim = Math.atanh(Math.cos(phiStar) * Math.sin(dLam));

  const beta1 = n / 2 - (2 * n ** 2) / 3 + (5 * n ** 3) / 16 + (41 * n ** 4) / 180;
  const beta2 = (13 * n ** 2) / 48 - (3 * n ** 3) / 5 + (557 * n ** 4) / 1440;
  const beta3 = (61 * n ** 3) / 240 - (103 * n ** 4) / 140;
  const beta4 = (49561 * n ** 4) / 161280;

  const northing = k0 * aHat * (
    xiPrim
    + beta1 * Math.sin(2 * xiPrim) * Math.cosh(2 * etaPrim)
    + beta2 * Math.sin(4 * xiPrim) * Math.cosh(4 * etaPrim)
    + beta3 * Math.sin(6 * xiPrim) * Math.cosh(6 * etaPrim)
    + beta4 * Math.sin(8 * xiPrim) * Math.cosh(8 * etaPrim)
  );
  const easting = falseEasting + k0 * aHat * (
    etaPrim
    + beta1 * Math.cos(2 * xiPrim) * Math.sinh(2 * etaPrim)
    + beta2 * Math.cos(4 * xiPrim) * Math.sinh(4 * etaPrim)
    + beta3 * Math.cos(6 * xiPrim) * Math.sinh(6 * etaPrim)
    + beta4 * Math.cos(8 * xiPrim) * Math.sinh(8 * etaPrim)
  );

  return { easting, northing };
}

function ask(question) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  return new Promise((resolve) => {
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    });
  });
}

function bboxAroundLatLon(lat, lon, radiusM) {
  const dLat = radiusM / 111320;
  const dLon = radiusM / (111320 * Math.cos((lat * Math.PI) / 180));
  return [lon - dLon, lat - dLat, lon + dLon, lat + dLat];
}

// Group historical repeats of the same spatial tile together so we only download the newest survey!
function tileSpatialKey(feature) {
  const b = feature.bbox || [];
  if (b.length >= 4) {
    return `${b[0].toFixed(4)}_${b[1].toFixed(4)}_${b[2].toFixed(4)}_${b[3].toFixed(4)}`;
  }
  return feature.id;
}

async function searchNewestTiles(collection, bbox) {
  const res = await fetch(`${STAC_API}/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ collections: [collection], bbox, limit: 100 }),
  });
  if (!res.ok) {
    throw new Error(`STAC search failed for ${collection}: HTTP ${res.status} ${res.statusText}`);
  }
  const data = await res.json();
  const features = data.features || [];

  // Sort newest first by datetime/start_datetime, then deduplicate per spatial footprint
  features.sort((a, b) => {
    const da = a.properties?.datetime || a.properties?.start_datetime || '';
    const db = b.properties?.datetime || b.properties?.start_datetime || '';
    return db.localeCompare(da);
  });
  const newestByCell = new Map();
  for (const f of features) {
    const key = tileSpatialKey(f);
    if (!newestByCell.has(key)) newestByCell.set(key, f);
  }
  return [...newestByCell.values()];
}

async function downloadFile(url, destPath, authHeader) {
  const res = await fetch(url, {
    headers: authHeader ? { Authorization: authHeader } : {},
  });
  if (res.status === 401 || res.status === 403) {
    return { status: res.status, skipped: true };
  }
  if (!res.ok) {
    throw new Error(`HTTP ${res.status} ${res.statusText} for ${url}`);
  }
  const total = Number(res.headers.get('content-length') || 0);
  let loaded = 0;
  const dest = fs.createWriteStream(destPath);
  const bodyStream = Readable.fromWeb(res.body);
  bodyStream.on('data', (chunk) => {
    loaded += chunk.length;
    if (total > 0) {
      const pct = ((loaded / total) * 100).toFixed(1);
      process.stdout.write(`\r   Downloading ${path.basename(destPath)}: ${(loaded / 1e6).toFixed(1)} / ${(total / 1e6).toFixed(1)} MB (${pct}%)`);
    } else {
      process.stdout.write(`\r   Downloading ${path.basename(destPath)}: ${(loaded / 1e6).toFixed(1)} MB`);
    }
  });
  await pipeline(bodyStream, dest);
  process.stdout.write('\n');
  return { status: 200, skipped: false, bytes: loaded };
}

async function main() {
  console.log('=== Lantmäteriet STAC Höjd Local Terrain Downloader ===');
  console.log('Files are saved to gitignored `local_terrain/` and credentials are never stored.\n');

  // 1. Auth (Env vars or standard visible prompt with full copy/paste support)
  let authHeader = '';
  if (process.env.LM_TOKEN) {
    authHeader = `Bearer ${process.env.LM_TOKEN}`;
    console.log('Using Bearer token from LM_TOKEN environment variable.');
  } else if (process.env.LM_USER && process.env.LM_PASS) {
    authHeader = 'Basic ' + Buffer.from(`${process.env.LM_USER}:${process.env.LM_PASS}`).toString('base64');
    console.log(`Using Basic Auth from LM_USER (${process.env.LM_USER}) & LM_PASS.`);
  } else {
    const mode = (await ask('Auth type — [1] Basic Auth (Geotorget user/pass, default) or [2] Bearer token: ')) || '1';
    if (mode === '2') {
      const tok = await ask('Bearer token: ');
      if (tok) authHeader = `Bearer ${tok}`;
    } else {
      const user = await ask('Lantmäteriet username: ');
      const pass = await ask('Lantmäteriet password: ');
      if (user) authHeader = 'Basic ' + Buffer.from(`${user}:${pass}`).toString('base64');
    }
  }

  // 2. House center coordinates (WGS84 lat, lon — accepts with or without quotes/parentheses!)
  let lat, lon;
  while (true) {
    const coordStr = await ask('\nHouse center WGS84 lat, lon (e.g. 59.3293, 18.0686): ');
    const cleaned = coordStr.replace(/["'()\[\]°NSEWnsew]/g, ' ');
    const parts = cleaned.split(/[,\s]+/).map(Number).filter((n) => Number.isFinite(n));
    if (parts.length >= 2) {
      [lat, lon] = parts;
      break;
    }
    console.log('Could not parse coordinates — please enter two decimal numbers separated by comma or space, e.g. 59.3293, 18.0686');
  }
  const sweref = wgs84ToSweref99TM(lat, lon);
  console.log(`-> Computed local SWEREF 99 TM center (saved only in gitignored local_terrain/origin.json).`);

  const headingInput = await ask('House ridge / North-axis compass bearing in degrees clockwise from North (default 18): ');
  const headingDeg = Number.isFinite(Number(headingInput)) && headingInput !== '' ? Number(headingInput) : 18;

  const radiusInput = await ask('Terrain radius around house in meters (default 350): ');
  const radiusM = Number.isFinite(Number(radiusInput)) && Number(radiusInput) > 0 ? Number(radiusInput) : 350;

  const wantLidar = !((await ask('Download all 3 datasets (dtm-cog + dsm-cog + dsm-skoglig-copc)? [Y/n]: ')) || 'y').toLowerCase().startsWith('n');

  const collections = wantLidar
    ? ['dtm-cog', 'dsm-cog', 'dsm-skoglig-copc']
    : ['dtm-cog', 'dsm-cog'];

  const bbox = bboxAroundLatLon(lat, lon, radiusM);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const manifest = {
    sweref99tm: { easting: +sweref.easting.toFixed(2), northing: +sweref.northing.toFixed(2) },
    headingDeg,
    radiusM,
    downloadedAt: new Date().toISOString(),
    files: {},
  };

  for (const col of collections) {
    console.log(`\nSearching collection "${col}"...`);
    const items = await searchNewestTiles(col, bbox);
    console.log(`Found ${items.length} unique newest tile(s) covering your ${radiusM} m radius.`);
    manifest.files[col] = [];

    for (const item of items) {
      const href = item.assets?.data?.href;
      if (!href) continue;
      const ext = href.endsWith('.copc.laz') ? '.copc.laz' : (href.endsWith('.laz') ? '.laz' : '.tif');
      const fname = `${col}_${item.id}${ext}`;
      const destPath = path.join(OUT_DIR, fname);

      if (fs.existsSync(destPath)) {
        console.log(`   Already exists locally: ${fname} (skipping)`);
        manifest.files[col].push({ file: fname, id: item.id, datetime: item.properties?.datetime || null });
        continue;
      }

      const res = await downloadFile(href, destPath, authHeader);
      if (res.skipped) {
        console.log(`   Access denied (HTTP ${res.status}) for "${col}" — skipping this collection.`);
        if (fs.existsSync(destPath)) fs.unlinkSync(destPath);
        break;
      }
      manifest.files[col].push({ file: fname, id: item.id, datetime: item.properties?.datetime || null, bytes: res.bytes });
    }
  }

  fs.writeFileSync(path.join(OUT_DIR, 'origin.json'), JSON.stringify(manifest, null, 2));
  console.log('\nDone! Saved tiles + origin metadata to gitignored `local_terrain/`.');
  console.log('Tell the assistant when ready — it can crop & anonymize these into relative local-meter LOD terrain!');
}

main().catch((err) => {
  console.error('\nError:', err.message);
  process.exit(1);
});
