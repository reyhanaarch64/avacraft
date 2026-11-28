import { Block, blockInfo } from "../world/block-registry.js";

const SLOT_COUNT = 36;

export class HUD {
  constructor() {
    this.status = document.querySelector("#status");
    this.hotbar = document.querySelector("#hotbar");
    this.healthHearts = document.querySelector("#health-hearts");
    this.hunger = document.querySelector("#hunger");
    this.gameTime = document.querySelector("#game-time");
    this.inventorySlots = document.querySelector("#inventory-slots");
    this.recipeList = document.querySelector("#recipe-list");
    this.creativeBlockButton = document.querySelector("#creative-blocks-button");
    this.creativeBlockList = document.querySelector("#creative-block-list");
    this.craftingStation = document.querySelector("#crafting-station");
    this.craftingGrid = document.querySelector("#crafting-grid");
    this.craftingResult = document.querySelector("#crafting-result");
    this.useProgress = document.querySelector("#use-progress");
    this.mineProgress = document.querySelector("#mine-progress");
    this.crosshair = document.querySelector(".crosshair");
    this.loading = document.querySelector("#loading");
    this.messageElement = document.querySelector("#message");
    this.errorPanel = document.querySelector("#error-panel");
    this.errorText = document.querySelector("#error-text");
    this.messageTimer = 0;
    this.statusTimer = 0;
    this.initialWorldLoad = false;
    this.textureNames = new Map();
    this.#buildSlots();
    this.#buildHearts();
  }

  setTextureTiles(tiles) {
    this.textureNames = new Map(tiles.map((tile) => [tile.id, tile.name]));
  }

  beginWorldLoad() {
    this.initialWorldLoad = true;
    this.loading.classList.remove("hidden");
    this.loading.setAttribute("aria-hidden", "false");
  }

  cancelWorldLoad() {
    this.initialWorldLoad = false;
    this.loading.classList.add("hidden");
    this.loading.setAttribute("aria-hidden", "true");
  }

  update(player, world, dt, packs, dayTime = 0, worldDay = 1, targetBlock = null) {
    this.crosshair.classList.toggle("targeted", targetBlock !== null);
    this.mineProgress.hidden = !targetBlock || targetBlock.progress <= 0;
    this.mineProgress.style.setProperty("--mine-progress", `${Math.round((targetBlock?.progress ?? 0) * 100)}%`);
    this.statusTimer += dt;
    if (this.statusTimer >= 0.25) {
      this.statusTimer = 0;
      const { x, y, z } = player.position;
      const inWater = world.getBlock(Math.floor(x), Math.floor(y - 0.75), Math.floor(z)) === Block.WATER ||
        world.getBlock(Math.floor(x), Math.floor(y - 1.55), Math.floor(z)) === Block.WATER;
      const depth = inWater ? ` · water ${world.getWaterDepth(x, z)} deep` : "";
      this.status.textContent =
        `${Math.floor(x)}, ${Math.floor(y)}, ${Math.floor(z)} · ${player.mode}${player.flying ? " · flying" : ""}${depth}`;
      this.hunger.textContent = player.mode === "creative" ? "creative" :
        `food ${Math.ceil(player.hunger)}/20 · water ${Math.ceil(player.thirst)}/20`;
      const minutes = Math.floor(((6 + dayTime / (Math.PI * 2) * 24) % 24) * 60);
      this.gameTime.textContent =
        `day ${worldDay} · ${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
      this.#renderHearts(player);
      this.renderHotbar(player, packs.items);
      const flyButton = document.querySelector("#fly-button");
      flyButton.hidden = player.mode !== "creative";
      flyButton.classList.toggle("active", player.flying);
    }
    if (this.initialWorldLoad && world.pendingChunks === 0 && world.dirtyChunks.size === 0) {
      this.initialWorldLoad = false;
      this.loading.classList.add("hidden");
      this.loading.setAttribute("aria-hidden", "true");
    }
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.messageElement.classList.remove("visible");
    }
  }

  renderHotbar(player, items) {
    for (let index = 0; index < 9; index += 1) {
      const element = this.hotbar.querySelector(`[data-slot="${index}"]`);
      const slot = player.slots[index];
      this.#renderSlot(element, slot, items, player.mode === "creative");
      element.classList.toggle("selected", index === player.selectedSlot);
      element.setAttribute("aria-label", `${index + 1}: ${this.#slotName(slot, items)}`);
    }
  }

  renderInventory(player, packs, canCraft = () => false, hasCraftingTable = false) {
    const fragment = document.createDocumentFragment();
    for (let index = 0; index < SLOT_COUNT; index += 1) {
      const button = document.createElement("button");
      button.className = "inventory-slot";
      button.type = "button";
      button.dataset.slot = String(index);
      button.innerHTML = `<span class="slot-swatch"><span class="preview-cube"><i class="preview-face top"></i><i class="preview-face left"></i><i class="preview-face right"></i></span><i class="slot-item-icon"></i></span><span class="slot-name"></span><span class="slot-count"></span>`;
      this.#renderSlot(button, player.slots[index], packs.items, player.mode === "creative");
      button.classList.toggle("selected", index === player.selectedSlot);
      button.setAttribute("aria-label", `${index + 1}: ${this.#slotName(player.slots[index], packs.items)}`);
      fragment.append(button);
    }
    this.inventorySlots.replaceChildren(fragment);
    this.craftingStation.textContent = hasCraftingTable ? "crafting table nearby" : "hand crafting";
    this.creativeBlockButton.hidden = player.mode !== "creative";
    const creativeBlocks = document.createDocumentFragment();
    for (const block of packs.blocks.blocks) {
      if (block.id === 0 || block.door_open === true) continue;
      const button = document.createElement("button");
      button.className = "recipe-entry";
      button.type = "button";
      button.dataset.creativeBlock = String(block.id);
      button.textContent = block.name;
      creativeBlocks.append(button);
    }
    if (player.mode === "creative") {
      for (const [id, item] of Object.entries(packs.items)) {
        const button = document.createElement("button");
        button.className = "recipe-entry";
        button.type = "button";
        button.dataset.creativeItem = id;
        button.textContent = item.name;
        creativeBlocks.append(button);
      }
    }
    this.creativeBlockList.replaceChildren(creativeBlocks);

    const recipes = document.createDocumentFragment();
    for (const recipe of packs.recipes) {
      const button = document.createElement("button");
      button.className = "recipe-entry";
      button.type = "button";
      button.dataset.recipe = recipe.id;
      button.disabled = !canCraft(recipe);
      const ingredients = recipe.ingredients.map((ingredient) =>
        `${ingredient.count} ${this.#resourceName(ingredient, packs)}`).join(" + ");
      const output = this.#resourceName(recipe.output, packs);
      const title = document.createElement("strong");
      title.textContent = `${output} × ${recipe.output.count}`;
      const details = document.createElement("span");
      details.textContent = ingredients;
      button.append(title, details);
      if (recipe.station) {
        const station = document.createElement("small");
        station.textContent = `needs ${recipe.station.replaceAll("_", " ")}`;
        button.append(station);
      }
      recipes.append(button);
    }
    this.recipeList.replaceChildren(recipes);
    const suggested = packs.recipes.find((recipe) => canCraft(recipe));
    const gridSlots = Array.from({ length: 9 }, () => null);
    if (suggested) {
      let slot = 0;
      for (const ingredient of suggested.ingredients) {
        for (let count = 0; count < ingredient.count && slot < gridSlots.length; count += 1) {
          gridSlots[slot] = ingredient;
          slot += 1;
        }
      }
    }
    const cells = gridSlots.map((ingredient) => {
      const cell = document.createElement("span");
      cell.className = "crafting-cell";
      if (ingredient) {
        cell.style.backgroundImage = this.#resourceTexture(ingredient, packs);
        cell.title = this.#resourceName(ingredient, packs);
      }
      return cell;
    });
    this.craftingGrid.replaceChildren(...cells);
    this.craftingResult.style.backgroundImage = suggested
      ? this.#resourceTexture(suggested.output, packs) : "none";
    this.craftingResult.textContent = suggested ? `×${suggested.output.count}` : "";
    this.craftingResult.title = suggested ? this.#resourceName(suggested.output, packs) : "no craftable recipe";
  }

  setUseProgress(progress) {
    if (!this.useProgress) return;
    this.useProgress.hidden = progress <= 0;
    this.useProgress.style.setProperty("--use-progress", `${Math.round(progress * 100)}%`);
  }

  showMessage(text, duration = 1.5) {
    this.messageElement.textContent = text;
    this.messageElement.classList.add("visible");
    this.messageTimer = duration;
  }

  showError(error) {
    this.errorText.textContent = error instanceof Error ? `${error.message}\n\n${error.stack ?? ""}` : String(error);
    this.errorPanel.hidden = false;
    this.cancelWorldLoad();
  }

  #renderSlot(element, slot, items, creative = false) {
    const swatch = element.querySelector(".slot-swatch");
    const cube = swatch.querySelector(".preview-cube");
    const itemIcon = swatch.querySelector(".slot-item-icon");
    const nameElement = element.querySelector(".slot-name");
    const countElement = element.querySelector(".slot-count");
    if (!slot) {
      element.classList.add("empty");
      cube.hidden = true;
      itemIcon.hidden = true;
      nameElement.textContent = "";
      countElement.textContent = "";
      return;
    }
    element.classList.remove("empty");
    let name;
    let tile;
    if (slot.type === "block") {
      const block = blockInfo(slot.id);
      name = block.name;
      tile = block.texture ?? slot.id;
      swatch.style.backgroundColor =
        `rgb(${block.color.map((value) => Math.round(value * 255)).join(",")})`;
      cube.hidden = false;
      itemIcon.hidden = true;
      const topTile = block.textures?.top ?? tile;
      const sideTile = block.textures?.side ?? tile;
      for (const [face, faceTile] of [["top", topTile], ["left", sideTile], ["right", sideTile]]) {
        const element = cube.querySelector(`.preview-face.${face}`);
        const textureName = this.textureNames.get(faceTile);
        element.style.backgroundImage = textureName
          ? `url("/resource_pack/textures/blocks/${encodeURIComponent(textureName)}.png")`
          : "none";
      }
    } else {
      const item = items[slot.id];
      name = item?.name ?? slot.id;
      itemIcon.hidden = false;
      cube.hidden = true;
      itemIcon.style.backgroundImage =
        `url("/resource_pack/${item?.texture ?? `items/${encodeURIComponent(slot.id)}.png`}")`;
    }
    nameElement.textContent = name;
    countElement.textContent = creative ? "∞" : slot.count > 1 ? String(slot.count) :
      slot.durability ? `${Math.ceil(slot.durability /
        (items[slot.id]?.tool?.durability ?? items[slot.id]?.weapon?.durability ?? 1) * 100)}%` : "";
  }

  #slotName(slot, items) {
    if (!slot) return "empty";
    return slot.type === "block" ? blockInfo(slot.id).name : items[slot.id]?.name ?? slot.id;
  }

  #resourceName(resource, packs) {
    return resource.type === "block"
      ? blockInfo(resource.id).name
      : packs.items[resource.id]?.name ?? resource.id;
  }

  #resourceTexture(resource, packs) {
    if (resource.type === "block") {
      const block = packs.blocks.blocks.find((entry) => entry.id === resource.id);
      const tile = block?.textures?.top ?? block?.texture ?? resource.id;
      const name = this.textureNames.get(tile);
      return name
        ? `url("/resource_pack/textures/blocks/${encodeURIComponent(name)}.png")`
        : "none";
    }
    const item = packs.items[resource.id];
    return `url("/resource_pack/${item?.texture ?? `items/${encodeURIComponent(resource.id)}.png`}")`;
  }

  #buildSlots() {
    this.hotbar.replaceChildren();
    for (let index = 0; index < 9; index += 1) {
      const button = document.createElement("button");
      button.className = "slot empty";
      button.type = "button";
      button.dataset.slot = String(index);
      button.innerHTML = `<span class="slot-swatch"><span class="preview-cube"><i class="preview-face top"></i><i class="preview-face left"></i><i class="preview-face right"></i></span><i class="slot-item-icon"></i></span><span class="slot-name"></span><span class="slot-count"></span>`;
      this.hotbar.append(button);
    }
  }

  #buildHearts() {
    this.healthHearts.replaceChildren();
    for (let index = 0; index < 10; index += 1) {
      const heart = document.createElement("span");
      heart.className = "health-heart empty";
      heart.textContent = "♥";
      this.healthHearts.append(heart);
    }
  }

  #renderHearts(player) {
    for (const [index, heart] of [...this.healthHearts.children].entries()) {
      const health = player.health - index * 2;
      heart.classList.toggle("full", player.mode === "creative" || health >= 2);
      heart.classList.toggle("half", player.mode !== "creative" && health > 0 && health < 2);
      heart.classList.toggle("empty", player.mode !== "creative" && health <= 0);
    }
  }
}
