import { Block, blockInfo } from "./block-registry.js";
import { CHUNK_SIZE, Chunk, SEA_LEVEL, WORLD_HEIGHT } from "./chunk.js";

const keyOf = (x, z) => `${x},${z}`;
const parseKey = (key) => key.split(",").map(Number);

export class World {
  constructor(seed = "avacraft", renderDistance = 2, options = {}) {
    this.seed = String(seed);
    this.renderDistance = renderDistance;
    this.chunks = new Map();
    this.loadQueue = [];
    this.dirtyChunks = new Set();
    this.fluidLevels = new Map();
    this.fluidQueue = [];
    this.queuedFluids = new Set();
    this.center = null;
    this.onBlockEdit = options.onBlockEdit ?? (() => {});
    this.editsByChunk = new Map();
    for (const edit of options.edits ?? []) {
      const chunkX = Math.floor(edit.x / CHUNK_SIZE);
      const chunkZ = Math.floor(edit.z / CHUNK_SIZE);
      const key = keyOf(chunkX, chunkZ);
      const edits = this.editsByChunk.get(key) ?? [];
      edits.push(edit);
      this.editsByChunk.set(key, edits);
    }
  }

  setRenderDistance(distance) {
    if (!Number.isInteger(distance) || distance < 2 || distance > 8) {
      throw new RangeError("render distance must be an integer from 2 to 8");
    }
    if (this.renderDistance === distance) return;
    this.renderDistance = distance;
    this.center = null;
  }

  updateStreaming(position) {
    const centerX = Math.floor(position.x / CHUNK_SIZE);
    const centerZ = Math.floor(position.z / CHUNK_SIZE);
    if (this.center?.x === centerX && this.center?.z === centerZ) return;
    this.center = { x: centerX, z: centerZ };

    const wanted = [];
    for (let dz = -this.renderDistance; dz <= this.renderDistance; dz += 1) {
      for (let dx = -this.renderDistance; dx <= this.renderDistance; dx += 1) {
        if (dx * dx + dz * dz > this.renderDistance * this.renderDistance + 1) continue;
        wanted.push({ x: centerX + dx, z: centerZ + dz, distance: dx * dx + dz * dz });
      }
    }
    wanted.sort((a, b) => a.distance - b.distance);
    this.loadQueue = wanted
      .filter(({ x, z }) => !this.chunks.has(keyOf(x, z)))
      .map(({ x, z }) => ({ x, z }));

    for (const [key, chunk] of this.chunks) {
      if (Math.abs(chunk.x - centerX) <= this.renderDistance + 1 &&
          Math.abs(chunk.z - centerZ) <= this.renderDistance + 1) continue;
      this.chunks.delete(key);
      this.dirtyChunks.add(key);
      this.#markNeighborsDirty(chunk.x, chunk.z);
    }
  }

  processLoadQueue(budget = 2) {
    let loaded = 0;
    while (loaded < budget && this.loadQueue.length > 0) {
      const { x, z } = this.loadQueue.shift();
      const key = keyOf(x, z);
      if (this.chunks.has(key)) continue;
      const chunk = new Chunk(x, z, this.seed);
      chunk.generate();
      for (const edit of this.editsByChunk.get(key) ?? []) {
        chunk.set(edit.x - x * CHUNK_SIZE, edit.y, edit.z - z * CHUNK_SIZE, edit.blockId);
        if (edit.blockId === Block.WATER) this.#scheduleFluid(edit.x, edit.y, edit.z, 0);
      }
      this.chunks.set(key, chunk);
      this.dirtyChunks.add(key);
      this.#markNeighborsDirty(x, z);
      loaded += 1;
    }
    return loaded;
  }

  get pendingChunks() {
    return this.loadQueue.length;
  }

  getBlock(x, y, z) {
    if (y < 0) return Block.BEDROCK;
    if (y >= WORLD_HEIGHT) return Block.AIR;
    const chunkX = Math.floor(x / CHUNK_SIZE);
    const chunkZ = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(keyOf(chunkX, chunkZ));
    if (!chunk) return Block.AIR;
    return chunk.get(x - chunkX * CHUNK_SIZE, y, z - chunkZ * CHUNK_SIZE);
  }

  setBlock(x, y, z, id, { persist = true, fluidLevel = 0 } = {}) {
    if (y < 0 || y >= WORLD_HEIGHT) return false;
    const chunkX = Math.floor(x / CHUNK_SIZE);
    const chunkZ = Math.floor(z / CHUNK_SIZE);
    const chunk = this.chunks.get(keyOf(chunkX, chunkZ));
    if (!chunk) return false;
    const localX = x - chunkX * CHUNK_SIZE;
    const localZ = z - chunkZ * CHUNK_SIZE;
    if (chunk.get(localX, y, localZ) === id) return false;
    chunk.set(localX, y, localZ, id);
    const chunkKey = keyOf(chunkX, chunkZ);
    const positionKey = `${x},${y},${z}`;
    if (id === Block.WATER) {
      this.fluidLevels.set(positionKey, fluidLevel);
      this.#scheduleFluid(x, y, z, fluidLevel);
    } else {
      this.fluidLevels.delete(positionKey);
    }
    if (persist) {
      const edits = this.editsByChunk.get(chunkKey) ?? [];
      const existingEdit = edits.find((edit) => edit.x === x && edit.y === y && edit.z === z);
      if (existingEdit) {
        existingEdit.blockId = id;
      } else {
        edits.push({ x, y, z, blockId: id });
        this.editsByChunk.set(chunkKey, edits);
      }
      this.onBlockEdit(x, y, z, id);
    }
    this.dirtyChunks.add(chunkKey);
    if (localX === 0) this.dirtyChunks.add(keyOf(chunkX - 1, chunkZ));
    if (localX === CHUNK_SIZE - 1) this.dirtyChunks.add(keyOf(chunkX + 1, chunkZ));
    if (localZ === 0) this.dirtyChunks.add(keyOf(chunkX, chunkZ - 1));
    if (localZ === CHUNK_SIZE - 1) this.dirtyChunks.add(keyOf(chunkX, chunkZ + 1));
    return true;
  }

  processFluidTick(budget = 10) {
    let processed = 0;
    while (processed < budget && this.fluidQueue.length > 0) {
      const positionKey = this.fluidQueue.shift();
      this.queuedFluids.delete(positionKey);
      const [x, y, z] = positionKey.split(",").map(Number);
      if (this.getBlock(x, y, z) !== Block.WATER) {
        this.fluidLevels.delete(positionKey);
        continue;
      }
      processed += 1;
      let level = this.fluidLevels.get(positionKey) ?? 0;
      const belowY = y - 1;
      const belowKey = `${x},${belowY},${z}`;
      const belowChunk = this.chunks.has(keyOf(
        Math.floor(x / CHUNK_SIZE),
        Math.floor(z / CHUNK_SIZE),
      ));
      if (belowY > 0 && belowChunk && this.getBlock(x, belowY, z) === Block.AIR) {
        this.setBlock(x, belowY, z, Block.WATER, { persist: false, fluidLevel: -1 });
        if (level === 0) this.#scheduleFluid(x, y, z, level);
        continue;
      }
      if (level === 0 && this.fluidLevels.get(belowKey) === -1) {
        this.#scheduleFluid(x, y, z, level);
        continue;
      }
      if (level < 0) {
        level = 1;
        this.fluidLevels.set(positionKey, level);
      }
      if (level < 5) {
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nextX = x + dx;
          const nextZ = z + dz;
          const loaded = this.chunks.has(keyOf(
            Math.floor(nextX / CHUNK_SIZE),
            Math.floor(nextZ / CHUNK_SIZE),
          ));
          if (loaded && this.getBlock(nextX, y, nextZ) === Block.AIR) {
            this.setBlock(nextX, y, nextZ, Block.WATER, { persist: false, fluidLevel: level + 1 });
          }
        }
      }
      if (this.fluidLevels.get(positionKey) === 0) this.#scheduleFluid(x, y, z, 0);
    }
  }

  takeDirtyChunk() {
    const iterator = this.dirtyChunks.values().next();
    if (iterator.done) return null;
    this.dirtyChunks.delete(iterator.value);
    const [x, z] = parseKey(iterator.value);
    return { key: iterator.value, x, z, chunk: this.chunks.get(iterator.value) ?? null };
  }

  highestBlock(x, z) {
    for (let y = WORLD_HEIGHT - 1; y >= 0; y -= 1) {
      const id = this.getBlock(x, y, z);
      if (blockInfo(id).solid && !blockInfo(id).cutout) return y;
    }
    return 0;
  }

  getWaterDepth(x, z) {
    const blockX = Math.floor(x);
    const blockZ = Math.floor(z);
    if (!this.chunks.has(keyOf(Math.floor(blockX / CHUNK_SIZE), Math.floor(blockZ / CHUNK_SIZE)))) return 0;
    const surface = this.highestBlock(blockX, blockZ);
    return Math.max(0, SEA_LEVEL - surface);
  }

  getWaterCurrent(x, z) {
    const blockX = Math.floor(x);
    const blockZ = Math.floor(z);
    if (!this.chunks.has(keyOf(Math.floor((blockX - 1) / CHUNK_SIZE), Math.floor(blockZ / CHUNK_SIZE))) ||
        !this.chunks.has(keyOf(Math.floor((blockX + 1) / CHUNK_SIZE), Math.floor(blockZ / CHUNK_SIZE))) ||
        !this.chunks.has(keyOf(Math.floor(blockX / CHUNK_SIZE), Math.floor((blockZ - 1) / CHUNK_SIZE))) ||
        !this.chunks.has(keyOf(Math.floor(blockX / CHUNK_SIZE), Math.floor((blockZ + 1) / CHUNK_SIZE)))) {
      return { x: 0, z: 0 };
    }
    const north = this.highestBlock(blockX, blockZ - 1);
    const south = this.highestBlock(blockX, blockZ + 1);
    const west = this.highestBlock(blockX - 1, blockZ);
    const east = this.highestBlock(blockX + 1, blockZ);
    const flowX = west - east;
    const flowZ = north - south;
    const length = Math.hypot(flowX, flowZ);
    return length < 0.01 ? { x: 0, z: 0 } : { x: flowX / length, z: flowZ / length };
  }

  raycast(origin, direction, maxDistance = 5) {
    let x = Math.floor(origin.x);
    let y = Math.floor(origin.y);
    let z = Math.floor(origin.z);
    let previous = { x, y, z };
    const stepX = Math.sign(direction.x);
    const stepY = Math.sign(direction.y);
    const stepZ = Math.sign(direction.z);
    const deltaX = stepX === 0 ? Infinity : Math.abs(1 / direction.x);
    const deltaY = stepY === 0 ? Infinity : Math.abs(1 / direction.y);
    const deltaZ = stepZ === 0 ? Infinity : Math.abs(1 / direction.z);
    let maxX = stepX === 0 ? Infinity : (stepX > 0 ? x + 1 - origin.x : origin.x - x) * deltaX;
    let maxY = stepY === 0 ? Infinity : (stepY > 0 ? y + 1 - origin.y : origin.y - y) * deltaY;
    let maxZ = stepZ === 0 ? Infinity : (stepZ > 0 ? z + 1 - origin.z : origin.z - z) * deltaZ;

    for (let distance = 0; distance <= maxDistance;) {
      const id = this.getBlock(x, y, z);
      if (blockInfo(id).solid || blockInfo(id).targetable) {
        return { hit: { x, y, z }, adjacent: previous, id, distance };
      }
      previous = { x, y, z };
      if (maxX < maxY && maxX < maxZ) {
        x += stepX;
        distance = maxX;
        maxX += deltaX;
      } else if (maxY < maxZ) {
        y += stepY;
        distance = maxY;
        maxY += deltaY;
      } else {
        z += stepZ;
        distance = maxZ;
        maxZ += deltaZ;
      }
    }
    return null;
  }

  canPlaceAt(x, y, z, player) {
    const id = this.getBlock(x, y, z);
    if (id !== Block.AIR && id !== Block.WATER && !blockInfo(id).transparent) return false;
    const minX = player.position.x - 0.3;
    const maxX = player.position.x + 0.3;
    const minY = player.position.y - 1.62;
    const maxY = player.position.y + 0.18;
    const minZ = player.position.z - 0.3;
    const maxZ = player.position.z + 0.3;
    return !(x + 1 > minX && x < maxX &&
      y + 1 > minY && y < maxY &&
      z + 1 > minZ && z < maxZ);
  }

  #markNeighborsDirty(x, z) {
    this.dirtyChunks.add(keyOf(x - 1, z));
    this.dirtyChunks.add(keyOf(x + 1, z));
    this.dirtyChunks.add(keyOf(x, z - 1));
    this.dirtyChunks.add(keyOf(x, z + 1));
  }

  #scheduleFluid(x, y, z, level) {
    const positionKey = `${x},${y},${z}`;
    this.fluidLevels.set(positionKey, level);
    if (this.queuedFluids.has(positionKey)) return;
    this.queuedFluids.add(positionKey);
    this.fluidQueue.push(positionKey);
  }
}
