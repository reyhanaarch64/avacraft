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
    this.dayTime = 0.45;
    this.mineTarget = null;
    this.mineProgress = 0;
    this.mobAttackCooldown = 0;
    this.inventoryFullTimer = 0;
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
    this.player.update(dt, input, this.world);
    this.mobs.update(dt, this.player);
    this.mobAttackCooldown = Math.max(0, this.mobAttackCooldown - dt);
    this.inventoryFullTimer = Math.max(0, this.inventoryFullTimer - dt);
    const target = this.world.raycast(this.player.position, this.player.getDirection(), 5);
    const mobTarget = this.mobs.findTarget(
      this.player.position,
      this.player.getDirection(),
      target?.distance ?? 5,
    );

    if (input.mine && mobTarget && this.mobAttackCooldown === 0) {
      this.mobs.damage(mobTarget.mob, this.player, this.player.getAttackDamage());
      this.mobAttackCooldown = 0.48;
      this.player.damageSelectedTool();
      this.#renderInventory();
    } else if (input.mine && target && !mobTarget) {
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
          for (const drop of drops) {
            this.player.addResource(drop.type, drop.id, drop.count);
          }
          if (this.mode !== "creative") this.player.damageSelectedTool();
          this.mineTarget = null;
          this.mineProgress = 0;
          this.hud.showMessage(`mined ${blockInfo(target.id).name}`);
        }
      }
    } else {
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
        const selectedSlot = this.player.slots[this.player.selectedSlot];
        if (selected?.food && selectedSlot && this.player.eatItem(selectedSlot.id)) {
          this.#renderInventory();
          this.hud.showMessage(`ate ${selected.name}`);
        } else {
          this.hud.showMessage("selected slot can't be placed");
        }
      }
    }

    this.dayTime = (this.dayTime + dt * 0.035) % (Math.PI * 2);
    this.saveTimer += dt;
    if (this.saveTimer >= 5) {
      this.saveTimer = 0;
      this.save();
    }
  }

  save() {
    return this.storage.savePlayer(
      this.worldRecord.id,
      this.player.serialize(),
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
