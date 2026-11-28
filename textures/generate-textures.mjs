import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

const TILE_SIZE = 32;
const GRID_SIZE = 8;
const ATLAS_SIZE = TILE_SIZE * GRID_SIZE;
const resourcePackPath = fileURLToPath(new URL("../public/resource_pack/", import.meta.url));
const outputDirectory = fileURLToPath(new URL("../public/resource_pack/textures/", import.meta.url));

function hash(x, y, seed) {
  let value = Math.imul(x + seed, 0x45d9f3b) ^ Math.imul(y - seed, 0x119de1f3);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  value = Math.imul(value ^ (value >>> 16), 0x45d9f3b);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function makeTile(tile, definition) {
  const { color, pattern } = definition;
  const seed = tile * 7919 + 103;
  const pixels = Buffer.alloc(TILE_SIZE * TILE_SIZE * 4);
  const base = color.map((component) => Math.round(component * 255));

  for (let y = 0; y < TILE_SIZE; y += 1) {
    for (let x = 0; x < TILE_SIZE; x += 1) {
      const random = hash(x, y, seed);
      const coarse = hash(Math.floor(x / 4), Math.floor(y / 4), seed + 17);
      let r = base[0];
      let g = base[1];
      let b = base[2];
      let alpha = 255;
      const variation = (random - 0.5) * 46 + (coarse - 0.5) * 32;

      if (pattern === "grass-side") {
        if (y < 7 + Math.round((hash(x, 0, seed) - 0.5) * 5)) {
          [r, g, b] = [66, 135, 47];
        } else {
          [r, g, b] = [119, 80, 46];
        }
      } else if (pattern === "grass-top") {
        const blade = (x * 7 + y * 11 + Math.floor(random * 9)) % 17;
        if (blade < 3) {
          r += 12;
          g += 20;
        }
      } else if (pattern === "grass-blade") {
        const bladeX = Math.floor(x / 5);
        const stalk = Math.abs(x - (bladeX * 5 + 2 + Math.floor(Math.sin(y * 0.24 + bladeX) * 1.5)));
        alpha = y > 3 && stalk < 2 && y < TILE_SIZE - 1 ? 255 : 0;
        if (y > 22) alpha = 0;
        g += 25;
      } else if (pattern === "earth") {
        if (random > 0.91) {
          r += 22;
          g += 13;
        } else if (random < 0.09) {
          r -= 18;
          g -= 13;
        }
      } else if (pattern === "stone" || pattern === "cobble" || pattern === "ore") {
        const cellX = Math.floor(x / 8);
        const cellY = Math.floor(y / 8);
        const stoneTone = pattern === "cobble" ? (hash(cellX, cellY, seed + 2) - 0.5) * 70 : 0;
        const seam = pattern === "cobble" && ((x % 8 === 0) || (y % 8 === 0));
        const mineral = (pattern === "stone" || pattern === "ore") && random > (pattern === "ore" ? 0.76 : 0.95);
        r += stoneTone + (seam ? -35 : 0) + (mineral ? 24 : 0);
        g += stoneTone + (seam ? -35 : 0) + (mineral ? 13 : 0);
        b += stoneTone + (seam ? -35 : 0) + (mineral ? 4 : 0);
      } else if (pattern === "sand") {
        if (random > 0.88) {
          r += 18;
          g += 13;
        }
      } else if (pattern === "wood" || pattern === "bark" || pattern === "birch") {
        const stripe = Math.sin(x * (pattern === "birch" ? 1.9 : 0.7) + coarse * 4) * 13;
        r += stripe;
        g += stripe * 0.66;
        if (pattern === "birch" && random > 0.91 && (x + y) % 5 < 2) {
          r -= 73;
          g -= 66;
          b -= 55;
        }
      } else if (pattern === "rings") {
        const distance = Math.hypot(x - 15.5, y - 15.5);
        const ring = Math.sin(distance * 2.8) * 15 + Math.sin(distance * 0.85) * 11;
        r += ring;
        g += ring * 0.7;
        b += ring * 0.42;
      } else if (pattern === "leaves") {
        const vein = (x + y * 2) % 13 < 2;
        const hole = random > 0.965 || (coarse > 0.96 && random > 0.82);
        alpha = hole ? 0 : 255;
        g += vein ? 25 : 0;
        r += vein ? -10 : (random - 0.5) * 24;
      } else if (pattern === "water") {
        const wave = Math.sin(y * 0.8 + x * 0.14) * 13;
        r += wave;
        g += wave;
        alpha = 218;
      } else if (pattern === "glass") {
        alpha = (x < 3 || y < 3 || x > 28 || y > 28 || (x + y) % 17 < 2) ? 175 : 38;
      } else if (pattern === "brick") {
        const row = Math.floor(y / 8);
        const offset = row % 2 ? 4 : 0;
        const mortar = y % 8 < 2 || (x + offset) % 12 < 2;
        if (mortar) {
          r -= 55;
          g -= 43;
          b -= 34;
        } else {
          r += (random - 0.5) * 30;
        }
      } else if (pattern === "snow") {
        if (random > 0.89) {
          r -= 22;
          g -= 13;
          b -= 4;
        }
      } else if (pattern === "cloth" || pattern === "wool") {
        const weave = ((x + y) % 4 === 0) ? 9 : -4;
        r += weave;
        g += weave;
        b += weave;
      } else if (pattern === "feathers") {
        const feather = Math.sin((x + y * 0.55) * 0.72) * 10;
        const fleck = random > 0.94 ? -24 : 0;
        r += feather + fleck;
        g += feather + fleck;
        b += feather + fleck;
      } else if (pattern === "scales") {
        const row = Math.floor(y / 5);
        const offset = row % 2 ? 3 : 0;
        const scaleEdge = (x + offset) % 6 === 0 || y % 5 === 0;
        const scaleLight = (hash(Math.floor((x + offset) / 6), row, seed) - 0.5) * 24;
        r += scaleLight - (scaleEdge ? 20 : 0);
        g += scaleLight - (scaleEdge ? 20 : 0);
        b += scaleLight - (scaleEdge ? 20 : 0);
      } else if (pattern === "skin") {
        const blush = Math.max(0, Math.sin((x - 6) * 0.22) * Math.cos(y * 0.18)) * 13;
        r += blush;
        g += blush * 0.45;
      } else if (pattern === "zombie-skin") {
        const bruise = random > 0.92 || (coarse > 0.86 && random > 0.68);
        const pore = Math.sin(x * 1.7 + y * 0.45) * Math.cos(y * 1.2) * 12;
        r += pore + (bruise ? -35 : 0);
        g += pore + (bruise ? -19 : 0);
        b += pore + (bruise ? -13 : 0);
      } else if (pattern === "eye" || pattern === "snake-eye" || pattern === "zombie-eye") {
        const distance = Math.hypot((x - 15.5) * 1.1, y - 15.5);
        alpha = distance < 13 ? 255 : 0;
        if (pattern === "snake-eye") {
          [r, g, b] = distance < 8 ? [20, 15, 8] : [238, 190, 43];
          if (Math.abs(x - 15.5) < 1.8 && distance < 8) [r, g, b] = [8, 8, 4];
        } else if (pattern === "zombie-eye") {
          [r, g, b] = distance < 8 ? [245, 35, 29] : [85, 15, 16];
          if (x < 14 && y < 14 && distance < 7) [r, g, b] = [255, 195, 175];
        } else {
          [r, g, b] = distance < 8 ? [10, 8, 7] : [235, 226, 205];
          if (x < 14 && y < 14 && distance < 7) [r, g, b] = [255, 255, 248];
        }
      } else if (pattern === "beak") {
        const highlight = Math.max(0, 1 - Math.hypot(x - 9, y - 8) / 18) * 28;
        r += highlight;
        g += highlight * 0.7;
        if (y > 22) {
          r -= 40;
          g -= 28;
        }
      } else if (pattern === "sun") {
        const distance = Math.hypot(x - 15.5, y - 15.5);
        const glow = Math.max(0, 1 - distance / 15.5);
        alpha = Math.round(glow * 255);
        r = 255;
        g = Math.round(132 + glow * 95);
        b = Math.round(42 + glow * 75);
      } else if (pattern === "torch") {
        r += random * 50;
        g += random * 35;
      } else if (pattern === "tnt") {
        if (y % 9 < 2) {
          r -= 60;
          g -= 60;
          b -= 55;
        }
      }

      const index = (y * TILE_SIZE + x) * 4;
      pixels[index] = Math.max(0, Math.min(255, Math.round(r + variation * 0.3)));
      pixels[index + 1] = Math.max(0, Math.min(255, Math.round(g + variation * 0.3)));
      pixels[index + 2] = Math.max(0, Math.min(255, Math.round(b + variation * 0.3)));
      pixels[index + 3] = alpha;
    }
  }
  return pixels;
}

function crc32(buffer) {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const name = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(Buffer.concat([name, data])));
  return Buffer.concat([length, name, data, checksum]);
}

function encodePng(rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(ATLAS_SIZE, 0);
  header.writeUInt32BE(ATLAS_SIZE, 4);
  header[8] = 8;
  header[9] = 6;

  const scanlines = Buffer.alloc((ATLAS_SIZE * 4 + 1) * ATLAS_SIZE);
  for (let y = 0; y < ATLAS_SIZE; y += 1) {
    const rowStart = y * (ATLAS_SIZE * 4 + 1);
    scanlines[rowStart] = 0;
    rgba.copy(scanlines, rowStart + 1, y * ATLAS_SIZE * 4, (y + 1) * ATLAS_SIZE * 4);
  }

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk("IHDR", header),
    pngChunk("IDAT", deflateSync(scanlines, { level: 9 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

export async function generateTextureAtlas() {
  const packData = JSON.parse(await readFile(`${resourcePackPath}blocks.json`, "utf8"));
  const definitions = new Map(packData.texture_tiles.map((tile) => [tile.id, tile]));
  const atlas = Buffer.alloc(ATLAS_SIZE * ATLAS_SIZE * 4);
  for (let tile = 0; tile < GRID_SIZE * GRID_SIZE; tile += 1) {
    const definition = definitions.get(tile) ?? {
      name: `variation-${tile}`,
      color: [0.35, 0.38, 0.4],
      pattern: "mottled",
    };
    const tilePixels = makeTile(tile, definition);
    const tileX = (tile % GRID_SIZE) * TILE_SIZE;
    const tileY = Math.floor(tile / GRID_SIZE) * TILE_SIZE;
    for (let row = 0; row < TILE_SIZE; row += 1) {
      const sourceStart = row * TILE_SIZE * 4;
      const destinationStart = ((tileY + row) * ATLAS_SIZE + tileX) * 4;
      tilePixels.copy(atlas, destinationStart, sourceStart, sourceStart + TILE_SIZE * 4);
    }
  }

  await mkdir(outputDirectory, { recursive: true });
  const output = `${outputDirectory}terrain.png`;
  await writeFile(output, encodePng(atlas));
  return output;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const output = await generateTextureAtlas();
  console.log(`generated block texture atlas: ${output}`);
}
