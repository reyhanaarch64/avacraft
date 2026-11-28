import { setBlockDefinitions } from "../world/block-registry.js";

async function loadJSON(path, fetcher) {
  const response = await fetcher(path);
  if (!response.ok) throw new Error(`resource pack file unavailable: ${path} (${response.status})`);
  return response.json();
}

export async function loadPacks(fetcher = fetch) {
  const [resourceManifest, behaviorManifest] = await Promise.all([
    loadJSON("/resource_pack/manifest.json", fetcher),
    loadJSON("/behavior_pack/manifest.json", fetcher),
  ]);
  if (resourceManifest.format_version !== "avacraft:1" ||
      behaviorManifest.format_version !== "avacraft:1") {
    throw new Error("unsupported resource or behavior pack version");
  }
  if (!Array.isArray(behaviorManifest.entities) || !resourceManifest.entities ||
      typeof resourceManifest.textures?.terrain !== "string" ||
      typeof resourceManifest.textures?.tiles !== "string") {
    throw new Error("resource or behavior pack manifest is incomplete");
  }

  const [blockData, itemData, recipeData] = await Promise.all([
    loadJSON(`/resource_pack/${resourceManifest.blocks}`, fetcher),
    loadJSON(`/resource_pack/${resourceManifest.items}`, fetcher),
    loadJSON(`/resource_pack/${resourceManifest.recipes}`, fetcher),
  ]);
  if (!Array.isArray(blockData.texture_tiles) || blockData.texture_tiles.length === 0) {
    throw new Error("resource pack is missing its individual block textures");
  }
  const textureIds = new Set();
  for (const texture of blockData.texture_tiles) {
    if (!Number.isInteger(texture.id) || texture.id < 0 || texture.id >= 64 ||
        typeof texture.name !== "string" || !/^[a-z0-9_-]+$/i.test(texture.name) ||
        textureIds.has(texture.id)) {
      throw new Error(`invalid texture tile definition "${texture.name ?? texture.id}"`);
    }
    textureIds.add(texture.id);
  }
  await Promise.all(blockData.blocks.map(async (block) => {
    if (block.model_texture !== undefined && !textureIds.has(block.model_texture)) {
      throw new Error(`block "${block.name}" references unknown model texture ${block.model_texture}`);
    }
    if (typeof block.model !== "string") return;
    block.model = await loadJSON(`/resource_pack/${block.model}`, fetcher);
    if (!Array.isArray(block.model["minecraft:geometry"]) ||
        !block.model["minecraft:geometry"][0]?.bones) {
      throw new Error(`invalid block model for "${block.name}"`);
    }
  }));
  const blockById = new Map(blockData.blocks.map((block) => [block.id, block]));
  for (const block of blockData.blocks) {
    if (block.door === true) {
      const paired = blockById.get(block.door_pair);
      if (!paired || paired.door !== true || paired.door_pair !== block.id ||
          paired.door_open === block.door_open) {
        throw new Error(`door block "${block.name}" has an invalid open/closed state pair`);
      }
    }
    if (block.model_rotation !== undefined &&
        (!Number.isFinite(block.model_rotation) || block.model_rotation % 90 !== 0)) {
      throw new Error(`block "${block.name}" has an invalid model rotation`);
    }
  }
  setBlockDefinitions(blockData.blocks, blockData.texture_tiles);
  if (!itemData.items || typeof itemData.items !== "object") {
    throw new Error("resource pack is missing its item definitions");
  }
  if (!Array.isArray(recipeData.recipes)) throw new Error("resource pack has no recipes");
  const blockIds = new Set(blockData.blocks.map((block) => block.id));
  for (const [id, item] of Object.entries(itemData.items)) {
    if (!item || typeof item.name !== "string" ||
        (item.food !== undefined && (!Number.isFinite(item.food) || item.food <= 0)) ||
        (item.thirst !== undefined && (!Number.isFinite(item.thirst) || item.thirst <= 0)) ||
        (item.use_duration !== undefined &&
          (!Number.isFinite(item.use_duration) || item.use_duration <= 0)) ||
        (item.use_animation !== undefined && !["eat", "drink"].includes(item.use_animation))) {
      throw new Error(`invalid item definition "${id}"`);
    }
  }
  for (const recipe of recipeData.recipes) {
    const validOutput = recipe.output?.type === "block"
      ? blockIds.has(recipe.output.id)
      : recipe.output?.type === "item" && Boolean(itemData.items[recipe.output.id]);
    if (!validOutput || !Array.isArray(recipe.ingredients) ||
        recipe.ingredients.some((ingredient) =>
          !Number.isInteger(ingredient.count) || ingredient.count <= 0 ||
          (ingredient.type === "block" ? !blockIds.has(ingredient.id) :
            ingredient.type !== "item" || !itemData.items[ingredient.id]))) {
      throw new Error(`invalid recipe "${recipe.id}"`);
    }
  }
  for (const block of blockData.blocks) {
    if (block.drops?.some((drop) =>
      (drop.type === "block" ? !blockIds.has(drop.id) :
        drop.type !== "item" || !itemData.items[drop.id]) ||
      !Number.isInteger(drop.count) || drop.count < 1)) {
      throw new Error(`block "${block.name}" has invalid drops`);
    }
  }

  const entities = {};
  await Promise.all(behaviorManifest.entities.map(async (name) => {
    const references = resourceManifest.entities[name];
    if (!references) throw new Error(`resource pack is missing entity "${name}"`);
    const behavior = await loadJSON(`/behavior_pack/entity/${name}.json`, fetcher);
    if (behavior.name !== name) {
      throw new Error(`entity pack configuration is missing for "${name}"`);
    }
    if (!Array.isArray(behavior.drops) ||
        behavior.drops.some((drop) => !itemData.items[drop.item] ||
          !Array.isArray(drop.count) || drop.count.length !== 2 ||
          !drop.count.every(Number.isInteger))) {
      throw new Error(`entity "${name}" has invalid drops`);
    }
    const [model, animation] = await Promise.all([
      loadJSON(`/resource_pack/${references.model}`, fetcher),
      loadJSON(`/resource_pack/${references.animation}`, fetcher),
    ]);
    if (!Array.isArray(model["minecraft:geometry"]) || !model["minecraft:geometry"][0]?.bones) {
      throw new Error(`invalid geometry model for entity "${name}"`);
    }
    if (!animation.states || typeof animation.states !== "object") {
      throw new Error(`invalid animation definitions for entity "${name}"`);
    }
    entities[name] = { behavior, model, animation };
  }));
  return {
    resources: resourceManifest,
    blocks: blockData,
    items: itemData.items,
    recipes: recipeData.recipes,
    entities,
  };
}
