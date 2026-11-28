import { Block } from "./block-registry.js";

export const CHUNK_SIZE = 16;
export const WORLD_HEIGHT = 64;
export const SEA_LEVEL = 26;

export function seedHash(seed) {
  const text = String(seed ?? "avacraft");
  let hash = 2166136261;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hash2(x, z, seed) {
  let value = Math.imul(x, 374761393) ^ Math.imul(z, 668265263) ^ Math.imul(seed, 69069);
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return (value >>> 0) / 2147483647.5 - 1;
}

function smoothNoise(x, z, seed) {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = x - x0;
  const tz = z - z0;
  const sx = tx * tx * (3 - 2 * tx);
  const sz = tz * tz * (3 - 2 * tz);
  const a = hash2(x0, z0, seed);
  const b = hash2(x0 + 1, z0, seed);
  const c = hash2(x0, z0 + 1, seed);
  const d = hash2(x0 + 1, z0 + 1, seed);
  const ab = a + (b - a) * sx;
  const cd = c + (d - c) * sx;
  return ab + (cd - ab) * sz;
}

function fractalNoise(x, z, seed, scale) {
  let value = 0;
  let amplitude = 1;
  let totalAmplitude = 0;
  for (let octave = 0; octave < 4; octave += 1) {
    value += smoothNoise(x * scale, z * scale, seed + octave * 1013) * amplitude;
    totalAmplitude += amplitude;
    scale *= 2.05;
    amplitude *= 0.48;
  }
  return value / totalAmplitude;
}

export class Chunk {
  constructor(x, z, seed = "avacraft") {
    this.x = x;
    this.z = z;
    this.seed = seedHash(seed);
    this.blocks = new Uint8Array(CHUNK_SIZE * WORLD_HEIGHT * CHUNK_SIZE);
  }

  static index(x, y, z) {
    return y * CHUNK_SIZE * CHUNK_SIZE + z * CHUNK_SIZE + x;
  }

  get(x, y, z) {
    if (x < 0 || x >= CHUNK_SIZE || y < 0 || y >= WORLD_HEIGHT || z < 0 || z >= CHUNK_SIZE) {
      return Block.AIR;
    }
    return this.blocks[Chunk.index(x, y, z)];
  }

  set(x, y, z, id) {
    if (x >= 0 && x < CHUNK_SIZE && y >= 0 && y < WORLD_HEIGHT && z >= 0 && z < CHUNK_SIZE) {
      this.blocks[Chunk.index(x, y, z)] = id;
    }
  }

  generate() {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        const worldX = this.x * CHUNK_SIZE + x;
        const worldZ = this.z * CHUNK_SIZE + z;
        const continental = fractalNoise(worldX, worldZ, this.seed, 0.006);
        const detail = fractalNoise(worldX, worldZ, this.seed ^ 0x68bc21eb, 0.035);
        const ridgeNoise = fractalNoise(worldX, worldZ, this.seed ^ 0x02e5be93, 0.012);
        const ridge = 1 - Math.abs(ridgeNoise);
        const cliffLift = ridgeNoise > 0.58 ? (ridgeNoise - 0.58) * 25 : 0;
        const baseHeight = Math.max(5, Math.min(62,
          Math.round(30 + continental * 14 + detail * 4 + ridge * 10 + cliffLift)));
        const riverNoise = Math.abs(fractalNoise(worldX, worldZ, this.seed ^ 0x7f4a7c15, 0.008));
        const river = riverNoise < 0.12 ? 1 - riverNoise / 0.12 : 0;
        const riverbed = SEA_LEVEL - 3 + Math.round(detail * 1.5);
        const height = Math.max(5, Math.round(
          baseHeight - Math.max(0, baseHeight - riverbed) * river,
        ));
        const temperature = fractalNoise(worldX, worldZ, this.seed ^ 0x3c6ef372, 0.003);
        const moisture = fractalNoise(worldX, worldZ, this.seed ^ 0x9e3779b9, 0.0045);
        const biome = this.#biome(height, temperature, moisture, ridgeNoise);
        const soilDepth = 2 + Math.floor((hash2(worldX, worldZ, this.seed) + 1) * 1.5);

        for (let y = 0; y <= height; y += 1) {
          let id = Block.STONE;
          if (y === 0) {
            id = Block.BEDROCK;
          } else if (this.#isCave(worldX, y, worldZ) && y < height - 4 && y > 4) {
            id = Block.AIR;
          } else if (y === height) {
            id = this.#surfaceBlock(biome, height);
          } else if (y >= height - soilDepth) {
            id = biome === "desert" || height < SEA_LEVEL + 2 ? Block.SAND : Block.DIRT;
          } else {
            id = this.#oreAt(worldX, y, worldZ);
          }
          this.set(x, y, z, id);
        }

        if (height < SEA_LEVEL) {
          for (let y = height + 1; y <= SEA_LEVEL; y += 1) this.set(x, y, z, Block.WATER);
        }

        const treeChance = hash2(worldX, worldZ, this.seed ^ 0x51ed270b);
        if (height > SEA_LEVEL + 1 && height < 53 &&
            ((biome === "forest" && treeChance > 0.83) ||
             (biome === "jungle" && treeChance > 0.79) ||
             (biome === "taiga" && treeChance > 0.86) ||
             (biome === "savanna" && treeChance > 0.93) ||
             (biome === "plains" && treeChance > 0.975))) {
          this.#growTree(x, height, z, biome, treeChance);
        } else if (biome === "plains" || biome === "forest" || biome === "meadow" ||
            biome === "savanna" || biome === "jungle") {
          const grassChance = hash2(worldX, worldZ, this.seed ^ 0x165667b1);
          if (grassChance > 0.38 && this.get(x, height + 1, z) === Block.AIR) {
            this.set(x, height + 1, z, Block.TALL_GRASS);
          }
        }
      }
    }
  }

  #biome(height, temperature, moisture, ridgeNoise) {
    if (height > 53) return "alpine";
    if (ridgeNoise > 0.79 && height > SEA_LEVEL + 14) return "cliffs";
    if (temperature < -0.3) return moisture > 0.15 ? "taiga" : "snow";
    if (temperature > 0.28 && moisture < -0.12) return "desert";
    if (temperature > 0.28 && moisture < 0.18) return "savanna";
    if (temperature > -0.05 && moisture > 0.58) return "jungle";
    if (moisture > 0.2) return "forest";
    if (moisture < -0.52 && height > SEA_LEVEL + 5) return "rocky";
    if (height > SEA_LEVEL + 8 && moisture > -0.05) return "meadow";
    return "plains";
  }

  #surfaceBlock(biome, height) {
    if (biome === "desert" || height < SEA_LEVEL + 2) return Block.SAND;
    if (biome === "snow" || biome === "alpine") return Block.SNOW;
    if (biome === "rocky" || biome === "cliffs") return Block.STONE;
    return Block.GRASS;
  }

  #isCave(x, y, z) {
    const seedPhase = (this.seed % 10000) * 0.0007;
    const tunnel = Math.sin(x * 0.13 + y * 0.11 + seedPhase) *
      Math.cos(z * 0.14 - y * 0.12 + seedPhase * 1.7);
    const chamber = Math.sin(x * 0.045 + z * 0.06 + seedPhase) * Math.cos(y * 0.075);
    const narrowPassage = Math.sin(x * 0.075 + z * 0.04 - seedPhase) *
      Math.cos(y * 0.2 + z * 0.09);
    return tunnel + chamber * 0.45 + narrowPassage * 0.2 > 0.76;
  }

  #oreAt(x, y, z) {
    const value = (x * 73856093) ^ (z * 19349663) ^ (y * 83492791) ^ this.seed;
    const roll = value >>> 0;
    if (y < 13 && roll % 223 === 0) return Block.DIAMOND_ORE;
    if (y < 20 && roll % 197 === 0) return Block.REDSTONE_ORE;
    if (y < 28 && roll % 173 === 0) return Block.GOLD_ORE;
    if (y < 42 && roll % 131 === 0) return Block.IRON_ORE;
    if (y > 5 && roll % 97 === 0) return Block.COAL_ORE;
    return Block.STONE;
  }

  #growTree(x, ground, z, biome, treeChance) {
    const isSpruce = biome === "taiga";
    const isAcacia = biome === "savanna";
    const isJungle = biome === "jungle";
    const isBirch = !isSpruce && !isAcacia && !isJungle && treeChance < 0.82;
    const log = isSpruce ? Block.SPRUCE_LOG : isBirch ? Block.BIRCH_LOG :
      isAcacia ? Block.ACACIA_LOG : isJungle ? Block.JUNGLE_LOG : Block.OAK_LOG;
    const leaves = isSpruce ? Block.SPRUCE_LEAVES : isBirch ? Block.BIRCH_LEAVES :
      isAcacia ? Block.ACACIA_LEAVES : isJungle ? Block.JUNGLE_LEAVES : Block.OAK_LEAVES;
    const trunkHeight = isSpruce ? 7 : isJungle ? 8 : 5 + Math.floor((treeChance + 1) * 1.2);
    for (let y = ground + 1; y <= ground + trunkHeight; y += 1) this.set(x, y, z, log);

    if (isSpruce) {
      for (let layer = 0; layer < 5; layer += 1) {
        const y = ground + trunkHeight - layer;
        const radius = Math.max(1, Math.floor((4 - layer) / 1.5));
        for (let dx = -radius; dx <= radius; dx += 1) {
          for (let dz = -radius; dz <= radius; dz += 1) {
            if (Math.abs(dx) + Math.abs(dz) > radius + 1) continue;
            if (this.get(x + dx, y, z + dz) === Block.AIR) this.set(x + dx, y, z + dz, leaves);
          }
        }
      }
      return;
    }

    const crownY = ground + trunkHeight - 1;
    if (isAcacia) {
      for (let dx = -2; dx <= 2; dx += 1) {
        for (let dz = -2; dz <= 2; dz += 1) {
          if (Math.abs(dx) + Math.abs(dz) > 3) continue;
          if (this.get(x + dx, crownY + 1, z + dz) === Block.AIR) {
            this.set(x + dx, crownY + 1, z + dz, leaves);
          }
        }
      }
      for (const [dx, dz] of [[-1, 0], [1, 0]]) {
        for (let step = 1; step <= 2; step += 1) {
          this.set(x + dx * step, crownY - step, z + dz * step, log);
          for (let ox = -1; ox <= 1; ox += 1) {
            for (let oz = -1; oz <= 1; oz += 1) {
              if (this.get(x + dx * step + ox, crownY - step + 1, z + dz * step + oz) === Block.AIR) {
                this.set(x + dx * step + ox, crownY - step + 1, z + dz * step + oz, leaves);
              }
            }
          }
        }
      }
      return;
    }
    for (let dy = -2; dy <= 2; dy += 1) {
      const radius = isJungle ? (dy === 2 ? 2 : 3) : (dy === 2 ? 1 : 2);
      for (let dx = -radius; dx <= radius; dx += 1) {
        for (let dz = -radius; dz <= radius; dz += 1) {
          const irregular = hash2(x + dx + this.x * 23, z + dz + this.z * 41, this.seed);
          if (dx * dx + dz * dz + dy * dy > 7 || irregular < -0.72) continue;
          if (this.get(x + dx, crownY + dy, z + dz) === Block.AIR) {
            this.set(x + dx, crownY + dy, z + dz, leaves);
          }
        }
      }
    }
  }
}
