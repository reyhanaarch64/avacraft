export const Block = Object.freeze({
  AIR: 0,
  GRASS: 1,
  DIRT: 2,
  STONE: 3,
  COBBLESTONE: 4,
  SAND: 5,
  GRAVEL: 6,
  OAK_LOG: 7,
  OAK_LEAVES: 8,
  OAK_PLANKS: 9,
  BEDROCK: 10,
  WATER: 11,
  COAL_ORE: 12,
  IRON_ORE: 13,
  GOLD_ORE: 14,
  DIAMOND_ORE: 15,
  REDSTONE_ORE: 16,
  GLASS: 17,
  BRICK: 18,
  BOOKSHELF: 19,
  CRAFTING_TABLE: 20,
  FURNACE: 21,
  TORCH: 22,
  TNT: 23,
  OBSIDIAN: 24,
  SNOW: 25,
  ICE: 26,
  CLAY: 27,
  SPONGE: 28,
  MOSSY_COBBLESTONE: 29,
  WOOL_WHITE: 30,
  TALL_GRASS: 31,
  BIRCH_LOG: 32,
  BIRCH_LEAVES: 33,
  SPRUCE_LOG: 34,
  SPRUCE_LEAVES: 35,
  SANDSTONE: 36,
  ACACIA_LOG: 37,
  ACACIA_LEAVES: 38,
  JUNGLE_LOG: 39,
  JUNGLE_LEAVES: 40,
  OAK_DOOR: 41,
  BIRCH_DOOR: 42,
  SPRUCE_DOOR: 43,
  ACACIA_DOOR: 44,
  JUNGLE_DOOR: 45,
  OAK_DOOR_OPEN: 46,
  BIRCH_DOOR_OPEN: 47,
  SPRUCE_DOOR_OPEN: 48,
  ACACIA_DOOR_OPEN: 49,
  JUNGLE_DOOR_OPEN: 50,
});

export const TextureTile = Object.freeze({
  GRASS_SIDE: 40,
  GRASS_TOP: 41,
  LOG_SIDE: 42,
  LOG_END: 43,
  BIRCH_BARK: 44,
  SPRUCE_BARK: 45,
  SKIN: 46,
  SHIRT: 47,
  PANTS: 48,
  SUN: 49,
  ZOMBIE_SHIRT: 58,
  ZOMBIE_PANTS: 59,
  BIRD_FEATHERS: 60,
  COW_HIDE: 61,
  SHEEP_WOOL: 62,
  DOOR_WOOD: 63,
});

export const BLOCKS = Object.freeze([
  { id: Block.AIR, name: "air", color: [0, 0, 0], solid: false, transparent: true, hardness: 0 },
  { id: Block.GRASS, name: "grass", color: [0.27, 0.63, 0.23], top: [0.36, 0.78, 0.26], textures: { top: TextureTile.GRASS_TOP, side: TextureTile.GRASS_SIDE, bottom: Block.DIRT }, solid: true, hardness: 0.6 },
  { id: Block.DIRT, name: "dirt", color: [0.48, 0.32, 0.19], solid: true, hardness: 0.5 },
  { id: Block.STONE, name: "stone", color: [0.48, 0.51, 0.54], solid: true, hardness: 1.5 },
  { id: Block.COBBLESTONE, name: "cobblestone", color: [0.42, 0.45, 0.47], solid: true, hardness: 2 },
  { id: Block.SAND, name: "sand", color: [0.82, 0.74, 0.54], solid: true, hardness: 0.5 },
  { id: Block.GRAVEL, name: "gravel", color: [0.52, 0.51, 0.47], solid: true, hardness: 0.6 },
  { id: Block.OAK_LOG, name: "oak log", color: [0.43, 0.29, 0.14], textures: { top: TextureTile.LOG_END, side: TextureTile.LOG_SIDE, bottom: TextureTile.LOG_END }, solid: true, hardness: 2 },
  { id: Block.OAK_LEAVES, name: "leaves", color: [0.2, 0.52, 0.17], solid: true, transparent: true, hardness: 0.2 },
  { id: Block.OAK_PLANKS, name: "planks", color: [0.64, 0.46, 0.23], solid: true, hardness: 2 },
  { id: Block.BEDROCK, name: "bedrock", color: [0.22, 0.22, 0.23], solid: true, hardness: -1 },
  { id: Block.WATER, name: "water", color: [0.16, 0.43, 0.77], solid: false, transparent: true, hardness: 100 },
  { id: Block.COAL_ORE, name: "coal ore", color: [0.32, 0.33, 0.34], solid: true, hardness: 3 },
  { id: Block.IRON_ORE, name: "iron ore", color: [0.68, 0.53, 0.4], solid: true, hardness: 3 },
  { id: Block.GOLD_ORE, name: "gold ore", color: [0.88, 0.7, 0.2], solid: true, hardness: 3 },
  { id: Block.DIAMOND_ORE, name: "diamond ore", color: [0.24, 0.77, 0.83], solid: true, hardness: 5 },
  { id: Block.REDSTONE_ORE, name: "redstone ore", color: [0.69, 0.21, 0.18], solid: true, hardness: 3 },
  { id: Block.GLASS, name: "glass", color: [0.71, 0.86, 0.91], solid: true, transparent: true, hardness: 0.3 },
  { id: Block.BRICK, name: "brick", color: [0.62, 0.29, 0.22], solid: true, hardness: 2 },
  { id: Block.BOOKSHELF, name: "bookshelf", color: [0.57, 0.39, 0.2], solid: true, hardness: 1.5 },
  { id: Block.CRAFTING_TABLE, name: "crafting table", color: [0.58, 0.4, 0.2], solid: true, hardness: 2.5 },
  { id: Block.FURNACE, name: "furnace", color: [0.42, 0.43, 0.44], solid: true, hardness: 3.5 },
  { id: Block.TORCH, name: "torch", color: [0.98, 0.72, 0.22], solid: false, transparent: true, hardness: 0 },
  { id: Block.TNT, name: "tnt", color: [0.75, 0.24, 0.2], solid: true, hardness: 0 },
  { id: Block.OBSIDIAN, name: "obsidian", color: [0.2, 0.14, 0.28], solid: true, hardness: 50 },
  { id: Block.SNOW, name: "snow", color: [0.91, 0.95, 0.98], solid: true, hardness: 0.2 },
  { id: Block.ICE, name: "ice", color: [0.58, 0.81, 0.93], solid: true, transparent: true, hardness: 0.5 },
  { id: Block.CLAY, name: "clay", color: [0.57, 0.64, 0.69], solid: true, hardness: 0.6 },
  { id: Block.SPONGE, name: "sponge", color: [0.81, 0.75, 0.35], solid: true, hardness: 0.6 },
  { id: Block.MOSSY_COBBLESTONE, name: "mossy stone", color: [0.34, 0.47, 0.3], solid: true, hardness: 2 },
  { id: Block.WOOL_WHITE, name: "wool", color: [0.9, 0.9, 0.87], solid: true, hardness: 0.8 },
  { id: Block.TALL_GRASS, name: "tall grass", color: [0.3, 0.68, 0.24], solid: false, transparent: true, cutout: true, hardness: 0 },
  { id: Block.BIRCH_LOG, name: "birch log", color: [0.78, 0.72, 0.59], textures: { top: TextureTile.LOG_END, side: TextureTile.BIRCH_BARK, bottom: TextureTile.LOG_END }, solid: true, hardness: 2 },
  { id: Block.BIRCH_LEAVES, name: "birch leaves", color: [0.39, 0.68, 0.25], solid: true, transparent: true, cutout: true, hardness: 0.2 },
  { id: Block.SPRUCE_LOG, name: "spruce log", color: [0.36, 0.25, 0.14], textures: { top: TextureTile.LOG_END, side: TextureTile.SPRUCE_BARK, bottom: TextureTile.LOG_END }, solid: true, hardness: 2 },
  { id: Block.SPRUCE_LEAVES, name: "spruce leaves", color: [0.16, 0.39, 0.23], solid: true, transparent: true, cutout: true, hardness: 0.2 },
  { id: Block.SANDSTONE, name: "sandstone", color: [0.77, 0.69, 0.49], solid: true, hardness: 0.8 },
]);

let activeBlocks = new Map(BLOCKS.map((block) => [block.id, block]));

export function setBlockDefinitions(definitions, textureTiles = []) {
  if (!Array.isArray(definitions)) throw new TypeError("resource pack blocks must be an array");
  const tileColors = new Map(textureTiles.map((tile) => [tile.id, tile.color]));
  const nextBlocks = new Map();
  for (const definition of definitions) {
    if (!Number.isInteger(definition.id) || definition.id < 0 || definition.id > 255 ||
        typeof definition.name !== "string" || typeof definition.solid !== "boolean") {
      throw new TypeError("invalid block definition in resource pack");
    }
    if (nextBlocks.has(definition.id)) throw new Error(`duplicate block id ${definition.id}`);
    const color = tileColors.get(definition.texture) ?? [0.5, 0.5, 0.5];
    nextBlocks.set(definition.id, {
      ...definition,
      color,
      transparent: definition.transparent === true,
      cutout: definition.cutout === true,
      hardness: Number.isFinite(definition.hardness) ? definition.hardness : 1,
      textures: definition.textures ?? null,
    });
  }
  if (!nextBlocks.has(Block.AIR)) throw new Error("resource pack is missing the air block");
  activeBlocks = nextBlocks;
}

export function blockInfo(id) {
  return activeBlocks.get(id) ?? activeBlocks.get(Block.AIR);
}

export function isSolid(id) {
  return blockInfo(id).solid;
}
