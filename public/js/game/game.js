import { Player } from "../entity/player.js";
import { MobSystem } from "../entity/mob-system.js";
import { Block, blockInfo } from "../world/block-registry.js";
import { World } from "../world/world.js";
import { CraftingSystem } from "./crafting-system.js";

export class Game {
  constructor(worldRecord, edits, settings, storage, hud, packs, sounds = { play: () => {} }) {
    this.hud = hud;
    this.storage = storage;
    this.worldRecord = worldRecord;
    this.settings = settings;
    this.sounds = sounds;
    this.world = new World(worldRecord.seed, settings.renderDistance, {
      edits,
      onBlockEdit: (x, y, z, blockId) => {
        this.storage.saveEdit(worldRecord.id, x, y, z, blockId).catch((error) => this.hud.showError(error));
      },
    });
    const savedPosition = worldRecord.player?.position ?? { x: 8.5, z: 8.5 };
    this.world.updateStreaming(savedPosition);
    this.world.processLoadQueue(1);
    this.player = new Player(
      this.world,
      worldRecord.player,
      packs.items,
      packs.blocks.blocks,
      worldRecord.mode ?? "survival",
    );
    this.mode = this.player.mode;
    this.crafting = new CraftingSystem(packs.recipes, this.player);
    this.mobs = new MobSystem(this.world, packs.entities, worldRecord.mobs, () => {
      this.#renderInventory();
    }, (type, event) => {
      const behavior = packs.entities[type]?.behavior;
      this.sounds.play(behavior?.sounds?.[event] ?? behavior?.sounds?.ambient);
    }, worldRecord.mobsSpawned === true);
    this.packs = packs;
    this.dayTime = Number.isFinite(worldRecord.player?.dayTime)
      ? ((worldRecord.player.dayTime % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) : 0.45;
    this.worldDay = Number.isInteger(worldRecord.player?.worldDay)
      ? Math.max(1, worldRecord.player.worldDay) : 1;
    this.useProgress = 0;
    this.usingItemId = null;
    this.useConsumed = false;
    this.mineTarget = null;
    this.targetBlock = null;
    this.mineProgress = 0;
    this.mobAttackCooldown = 0;
    this.fragments = [];
    this.inventoryFullTimer = 0;
    this.fluidTimer = 0;
    this.paused = false;
    this.saveTimer = 0;
    this.world.processLoadQueue(1);
  }

  setSettings(settings) {
    this.settings = settings;
    this.world.setRenderDistance(settings.renderDistance);
  }

  update(dt, input) {
    this.world.processLoadQueue(2);
    if (this.paused) return;
    this.world.updateStreaming(this.player.position);
    this.fluidTimer += dt;
    if (this.fluidTimer >= 0.25) {
      this.fluidTimer %= 0.25;
      this.world.processFluidTick(10);
    }
    this.#updateFragments(dt);
    this.player.update(dt, input, this.world);
    this.mobs.update(dt, this.player);
    this.mobAttackCooldown = Math.max(0, this.mobAttackCooldown - dt);
    this.inventoryFullTimer = Math.max(0, this.inventoryFullTimer - dt);
    const target = this.world.raycast(this.player.position, this.player.getDirection(), 5);
    this.targetBlock = target ? {
      ...target,
      progress: this.mineTarget === `${target.hit.x},${target.hit.y},${target.hit.z}`
        ? this.mineProgress : 0,
    } : null;
    const mobTarget = this.mobs.findTarget(
      this.player.position,
      this.player.getDirection(),
      target?.distance ?? 5,
    );

    if (input.interact && target) {
      const door = blockInfo(target.id);
      if (door.door === true && Number.isInteger(door.door_pair) &&
          this.world.setBlock(target.hit.x, target.hit.y, target.hit.z, door.door_pair)) {
        this.hud.showMessage(door.door_open ? "door closed" : "door opened");
      }
    }

    if (input.attack && mobTarget && this.mobAttackCooldown === 0) {
      this.mobs.damage(mobTarget.mob, this.player, this.player.getAttackDamage());
      this.mobAttackCooldown = 0.48;
      this.player.damageSelectedTool();
      this.#renderInventory();
    }

    if (input.mine && target && !mobTarget) {
      const key = `${target.hit.x},${target.hit.y},${target.hit.z}`;
      if (this.mineTarget !== key) {
        this.mineTarget = key;
        this.mineProgress = 0;
      }
      const block = blockInfo(target.id);
      const hardness = block.hardness;
      if (hardness >= 0) {
        this.mineProgress = this.mode === "creative"
          ? 1
          : this.mineProgress + (dt * this.player.getMiningPower(block)) / Math.max(0.25, hardness * 1.6);
        const drops = block.drops ?? [{ type: "block", id: target.id, count: 1 }];
        const hasDropSpace = this.mode === "creative" ||
          drops.every((drop) => this.player.canAddResource(drop.type, drop.id, drop.count));
        if (this.mineProgress >= 1 && !hasDropSpace) {
          this.mineProgress = 0.99;
          if (this.inventoryFullTimer === 0) {
            this.hud.showMessage("inventory penuh");
            this.inventoryFullTimer = 2;
          }
        } else if (this.mineProgress >= 1 &&
            this.world.setBlock(target.hit.x, target.hit.y, target.hit.z, Block.AIR)) {
          this.#spawnFragments(target.hit, target.id);
          for (const drop of drops) {
            this.player.addResource(drop.type, drop.id, drop.count);
          }
          if (this.mode !== "creative") this.player.damageSelectedTool();
          this.mineTarget = null;
          this.mineProgress = 0;
          this.hud.showMessage(`mined ${blockInfo(target.id).name}`);
        }
      }
    } else if (!input.mine || mobTarget) {
      this.mineTarget = null;
      this.mineProgress = 0;
    }

    if (input.place) {
      const blockId = this.player.getSelectedBlock();
      const { x, y, z } = target?.adjacent ?? {};
      if (target && blockId !== null && this.world.canPlaceAt(x, y, z, this.player) &&
          this.world.setBlock(x, y, z, blockId)) {
        this.player.removeSelectedBlock();
      } else if (blockId === null) {
        const selected = this.player.getSelectedItem();
        this.hud.showMessage(selected?.food || selected?.thirst
          ? "hold the food button to eat or drink"
          : "selected slot can't be placed");
      }
    }

    this.#updateItemUse(dt, input.use);
    const previousDayTime = this.dayTime;
    this.dayTime = (this.dayTime + dt * 0.035) % (Math.PI * 2);
    if (this.dayTime < previousDayTime) this.worldDay += 1;
    this.saveTimer += dt;
    if (this.saveTimer >= 5) {
      this.saveTimer = 0;
      this.save();
    }
  }

  save() {
    const playerState = {
      ...this.player.serialize(),
      dayTime: this.dayTime,
      worldDay: this.worldDay,
    };
    return this.storage.savePlayer(
      this.worldRecord.id,
      playerState,
      this.mobs.serialize(),
      this.mobs.spawned,
    )
      .catch((error) => this.hud.showError(error));
  }

  canCraft(recipe) {
    return this.crafting.canCraft(recipe, (station) => this.#hasStation(station));
  }

  hasStation(station) {
    return this.#hasStation(station);
  }

  craft(recipeId) {
    const crafted = this.crafting.craft(recipeId, (station) => this.#hasStation(station));
    if (crafted) {
      this.#renderInventory();
      this.hud.showMessage(`crafted ${recipeId.replaceAll("_", " ")}`);
    } else {
      this.hud.showMessage("belum ada bahan, slot, atau crafting table");
    }
    return crafted;
  }

  #renderInventory() {
    this.hud.renderInventory(
      this.player,
      this.packs,
      (recipe) => this.canCraft(recipe),
      this.hasStation("crafting_table"),
    );
  }

  #spawnFragments(position, blockId) {
    const block = blockInfo(blockId);
    const tile = block.textures?.side ?? block.texture ?? blockId;
    for (let index = 0; index < 12; index += 1) {
      this.fragments.push({
        x: position.x + Math.random(),
        y: position.y + Math.random(),
        z: position.z + Math.random(),
        vx: (Math.random() - 0.5) * 2.8,
        vy: 1.2 + Math.random() * 2.4,
        vz: (Math.random() - 0.5) * 2.8,
        size: 0.08 + Math.random() * 0.13,
        tile,
        life: 0.55 + Math.random() * 0.5,
      });
    }
  }

  #updateItemUse(dt, isUsing) {
    if (!isUsing) {
      this.useProgress = 0;
      this.usingItemId = null;
      this.useConsumed = false;
      this.player.useProgress = 0;
      this.player.useAnimation = null;
      this.hud.setUseProgress(0);
      return;
    }
    if (this.useConsumed) return;
    const slot = this.player.slots[this.player.selectedSlot];
    const item = slot?.type === "item" ? this.packs.items[slot.id] : null;
    if (!item || (!(item.food > 0) && !(item.thirst > 0))) {
      this.useProgress = 0;
      this.player.useProgress = 0;
      this.player.useAnimation = null;
      this.hud.setUseProgress(0);
      return;
    }
    if (this.usingItemId !== slot.id) {
      this.usingItemId = slot.id;
      this.useProgress = 0;
    }
    const duration = Math.max(0.25, item.use_duration ?? 1.6);
    this.useProgress = Math.min(1, this.useProgress + dt / duration);
    this.player.useProgress = this.useProgress;
    this.player.useAnimation = item.use_animation ?? "eat";
    this.hud.setUseProgress(this.useProgress);
    if (this.useProgress < 1) return;
    if (this.player.eatItem(slot.id)) {
      this.sounds.play(item.use_sound ?? "eat");
      this.hud.showMessage(item.thirst > 0 ? `drank ${item.name}` : `ate ${item.name}`);
      this.#renderInventory();
    }
    this.useConsumed = true;
    this.usingItemId = null;
    this.useProgress = 0;
    this.player.useProgress = 0;
    this.player.useAnimation = null;
    this.hud.setUseProgress(0);
  }

  #updateFragments(dt) {
    for (const fragment of this.fragments) {
      fragment.life -= dt;
      fragment.vy -= 7.5 * dt;
      fragment.x += fragment.vx * dt;
      fragment.y += fragment.vy * dt;
      fragment.z += fragment.vz * dt;
      fragment.vx *= 1 - dt * 1.2;
      fragment.vz *= 1 - dt * 1.2;
    }
    this.fragments = this.fragments.filter((fragment) => fragment.life > 0);
  }

  #hasStation(station) {
    if (this.mode === "creative") return true;
    const position = this.player.position;
    const centerX = Math.floor(position.x);
    const centerY = Math.floor(position.y - 1.62);
    const centerZ = Math.floor(position.z);
    for (let y = centerY - 1; y <= centerY + 2; y += 1) {
      for (let z = centerZ - 3; z <= centerZ + 3; z += 1) {
        for (let x = centerX - 3; x <= centerX + 3; x += 1) {
          if (blockInfo(this.world.getBlock(x, y, z)).tags?.includes(station)) return true;
        }
      }
    }
    return false;
  }
}
