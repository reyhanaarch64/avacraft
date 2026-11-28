import { clamp } from "../core/math.js";
import { Block, blockInfo, isSolid } from "../world/block-registry.js";

const STARTER_BLOCKS = [
  Block.GRASS, Block.DIRT, Block.STONE, Block.OAK_PLANKS, Block.SAND,
  Block.COBBLESTONE, Block.GLASS, Block.CRAFTING_TABLE, Block.TORCH,
];
const MAX_SLOTS = 36;

export class Player {
  constructor(world, savedState = null, itemDefinitions = {}, blockDefinitions = [], mode = "survival") {
    this.position = { x: 8.5, y: 40, z: 8.5 };
    this.itemDefinitions = itemDefinitions;
    this.blockDefinitions = blockDefinitions;
    this.mode = mode === "creative" ? "creative" : "survival";
    this.slots = Array(MAX_SLOTS).fill(null);
    this.velocityY = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.grounded = false;
    this.flying = false;
    this.maxHealth = 20;
    this.health = 20;
    this.hunger = 20;
    this.damageCooldown = 0;
    this.hungerTimer = 0;
    this.thirst = 20;
    this.thirstTimer = 0;
    this.starvationTimer = 0;
    this.selectedSlot = 0;

    if (this.mode === "creative") this.#fillCreativeInventory();
    if (savedState && Number.isFinite(savedState.position?.x) &&
        Number.isFinite(savedState.position?.y) && Number.isFinite(savedState.position?.z) &&
        savedState.position.y > -10 && savedState.position.y < 64) {
      this.position = { x: savedState.position.x, y: savedState.position.y, z: savedState.position.z };
      this.yaw = Number.isFinite(savedState.yaw) ? savedState.yaw : 0;
      this.pitch = Number.isFinite(savedState.pitch) ? clamp(savedState.pitch, -1.48, 1.48) : 0;
      this.health = Number.isFinite(savedState.health) ? clamp(savedState.health, 0, this.maxHealth) : this.maxHealth;
      this.hunger = Number.isFinite(savedState.hunger) ? clamp(savedState.hunger, 0, 20) : 20;
      this.thirst = Number.isFinite(savedState.thirst) ? clamp(savedState.thirst, 0, 20) : 20;
      this.flying = this.mode === "creative" && savedState.flying === true;
      if (Array.isArray(savedState.slots)) {
        this.slots = Array.from({ length: MAX_SLOTS }, (_, index) =>
          this.#sanitizeSlot(savedState.slots[index]));
      } else {
        for (const [index, slot] of (savedState.hotbar ?? []).entries()) {
          if (index >= 9 || !slot || slot.count <= 0) continue;
          this.slots[index] = {
            type: "block",
            id: blockInfo(slot.id).id,
            count: clamp(Number.isInteger(slot.count) ? slot.count : 0, 0, 64),
          };
        }
        for (const [id, count] of Object.entries(savedState.inventory ?? {})) {
          if (this.itemDefinitions[id] && Number.isInteger(count) && count > 0) this.addItem(id, count);
        }
      }
      this.selectedSlot = Number.isInteger(savedState.selectedSlot)
        ? clamp(savedState.selectedSlot, 0, 8)
        : 0;
    } else {
      if (this.mode === "survival") {
        this.slots.fill(null);
      }
      this.#respawn(world);
    }
  }

  get hotbar() {
    return this.slots.slice(0, 9);
  }

  get inventory() {
    const items = {};
    for (const slot of this.slots) {
      if (slot?.type === "item") items[slot.id] = (items[slot.id] ?? 0) + slot.count;
    }
    return items;
  }

  serialize() {
    return {
      position: { ...this.position },
      yaw: this.yaw,
      pitch: this.pitch,
      selectedSlot: this.selectedSlot,
      slots: this.slots.map((slot) => slot ? { ...slot } : null),
      health: this.health,
      hunger: this.hunger,
      thirst: this.thirst,
      flying: this.flying,
    };
  }

  getDirection() {
    const horizontal = Math.cos(this.pitch);
    return {
      x: Math.sin(this.yaw) * horizontal,
      y: Math.sin(this.pitch),
      z: -Math.cos(this.yaw) * horizontal,
    };
  }

  update(dt, input, world) {
    this.damageCooldown = Math.max(0, this.damageCooldown - dt);
    if (this.mode !== "creative") {
      this.hungerTimer += dt;
      if (this.hungerTimer >= 4) {
        this.hungerTimer %= 4;
        this.hunger = Math.max(0, this.hunger - 0.1);
      }
      if (this.hunger === 0) {
        this.starvationTimer += dt;
        if (this.starvationTimer >= 8) {
          this.starvationTimer = 0;
          this.takeDamage(1);
        }
      } else {
        this.starvationTimer = 0;
      }
      this.thirstTimer += dt;
      if (this.thirstTimer >= 5) {
        this.thirstTimer %= 5;
        this.thirst = Math.max(0, this.thirst - 0.08);
      }
    }
    if (this.health <= 0) {
      this.health = this.maxHealth;
      this.hunger = Math.max(8, this.hunger);
      this.#respawn(world);
      return;
    }

    this.yaw += input.lookX * 0.003 * (input.lookSensitivity ?? 1);
    const lookDirection = input.invertLook ? 1 : -1;
    this.pitch = clamp(this.pitch + input.lookY * 0.003 * (input.lookSensitivity ?? 1) * lookDirection, -1.48, 1.48);
    if (this.mode === "creative" && input.toggleFlight) this.flying = !this.flying;
    if (this.mode === "creative" && this.flying) {
      const forwardX = Math.sin(this.yaw);
      const forwardZ = -Math.cos(this.yaw);
      const rightX = Math.cos(this.yaw);
      const rightZ = Math.sin(this.yaw);
      let moveX = forwardX * input.moveY + rightX * input.moveX;
      let moveZ = forwardZ * input.moveY + rightZ * input.moveX;
      const moveLength = Math.hypot(moveX, moveZ);
      if (moveLength > 1) {
        moveX /= moveLength;
        moveZ /= moveLength;
      }
      const vertical = (input.jump ? 1 : 0) - (input.sneak ? 1 : 0);
      this.position.x += moveX * 9 * dt;
      this.position.z += moveZ * 9 * dt;
      this.position.y += vertical * 8 * dt;
      this.velocityY = 0;
      this.grounded = false;
      return;
    }
    if (this.mode !== "creative") this.flying = false;
    const swimming = this.#isSwimming(world);
    if (input.jump && (this.grounded || swimming)) {
      this.velocityY = swimming ? 4.5 : 8.2;
      this.grounded = false;
    }

    const forwardX = Math.sin(this.yaw);
    const forwardZ = -Math.cos(this.yaw);
    const rightX = Math.cos(this.yaw);
    const rightZ = Math.sin(this.yaw);
    let moveX = forwardX * input.moveY + rightX * input.moveX;
    let moveZ = forwardZ * input.moveY + rightZ * input.moveX;
    const moveLength = Math.hypot(moveX, moveZ);
    if (moveLength > 1) {
      moveX /= moveLength;
      moveZ /= moveLength;
    }
    const current = swimming ? world.getWaterCurrent(this.position.x, this.position.z) : { x: 0, z: 0 };
    const speed = swimming ? 2.8 : 5.2;
    moveX += current.x * 0.3;
    moveZ += current.z * 0.3;
    this.#moveAxis("x", moveX * speed * dt, world);
    this.#moveAxis("z", moveZ * speed * dt, world);

    this.velocityY = swimming
      ? Math.max(-5, this.velocityY - 5 * dt)
      : Math.max(-28, this.velocityY - 22 * dt);
    if (swimming) this.velocityY = Math.max(this.velocityY, 0.35);
    const nextY = this.position.y + this.velocityY * dt;
    if (this.#collides(this.position.x, nextY, this.position.z, world)) {
      if (this.velocityY < 0) {
        const feetBlock = Math.floor(nextY - 1.62);
        this.position.y = feetBlock + 1 + 1.62;
        this.grounded = true;
      } else {
        const headBlock = Math.floor(nextY + 0.18);
        this.position.y = headBlock - 0.18;
      }
      this.velocityY = 0;
    } else {
      this.position.y = nextY;
      this.grounded = false;
    }
    if (this.position.y < -10) this.#respawn(world);
  }

  takeDamage(amount) {
    if (this.mode === "creative" || this.damageCooldown > 0 ||
        !Number.isFinite(amount) || amount <= 0) return false;
    this.health = Math.max(0, this.health - amount);
    this.damageCooldown = 0.7;
    return true;
  }

  addItem(id, count = 1) {
    if (!this.itemDefinitions[id] || !Number.isInteger(count) || count <= 0) return false;
    return this.#addStack("item", id, count);
  }

  addBlock(id, count = 1) {
    if (!Number.isInteger(id) || !this.blockDefinitions.some((block) => block.id === id) ||
        !Number.isInteger(count) || count <= 0) return false;
    if (this.mode === "creative") return true;
    return this.#addStack("block", id, count);
  }

  selectCreativeBlock(id) {
    if (this.mode !== "creative" ||
        !this.blockDefinitions.some((block) => block.id === id && id !== Block.AIR)) return false;
    this.slots[this.selectedSlot] = { type: "block", id, count: 64 };
    return true;
  }

  selectCreativeItem(id) {
    const item = this.itemDefinitions[id];
    if (this.mode !== "creative" || !item) return false;
    const durability = item.tool?.durability ?? item.weapon?.durability;
    this.slots[this.selectedSlot] = {
      type: "item",
      id,
      count: 64,
      ...(durability ? { durability } : {}),
    };
    return true;
  }

  canAddResource(type, id, count) {
    if (!Number.isInteger(count) || count < 0) return false;
    if (count === 0 || this.mode === "creative") return true;
    const definition = type === "item"
      ? this.itemDefinitions[id]
      : this.blockDefinitions.find((block) => block.id === id);
    if (!definition) return false;
    const maxStack = type === "item"
      ? definition.max_stack ?? (definition.tool || definition.weapon?.durability ? 1 : 64)
      : 64;
    let capacity = this.slots.reduce((total, slot) => {
      if (slot?.type === type && slot.id === id && !slot.durability) {
        return total + Math.max(0, maxStack - slot.count);
      }
      return total;
    }, 0);
    capacity += this.slots.filter((slot) => !slot).length * maxStack;
    return capacity >= count;
  }

  addResource(type, id, count = 1) {
    if (type === "item") return this.addItem(id, count);
    if (type === "block") return this.addBlock(id, count);
    return false;
  }

  hasResource(type, id, count) {
    if (this.mode === "creative") return true;
    return this.slots.reduce((total, slot) =>
      total + (slot?.type === type && slot.id === id ? slot.count : 0), 0) >= count;
  }

  removeResource(type, id, count) {
    if (this.mode === "creative") return true;
    if (!this.hasResource(type, id, count)) return false;
    for (let index = this.slots.length - 1; index >= 0 && count > 0; index -= 1) {
      const slot = this.slots[index];
      if (slot?.type !== type || slot.id !== id) continue;
      const taken = Math.min(slot.count, count);
      slot.count -= taken;
      count -= taken;
      if (slot.count === 0) this.slots[index] = null;
    }
    return true;
  }

  eatItem(id) {
    const item = this.itemDefinitions[id];
    const hasUsefulEffect = (item?.food > 0 && this.hunger < 20) ||
      (item?.thirst > 0 && this.thirst < 20) ||
      (item?.healing > 0 && this.health < this.maxHealth);
    if (!item || (!Number.isFinite(item.food) && !Number.isFinite(item.thirst)) ||
        (item.food ?? 0) <= 0 && (item.thirst ?? 0) <= 0 ||
        !this.hasResource("item", id, 1) ||
        (this.mode !== "creative" && !hasUsefulEffect)) return false;
    if (this.mode !== "creative") this.removeResource("item", id, 1);
    this.hunger = Math.min(20, this.hunger + (item.food ?? 0));
    this.thirst = Math.min(20, this.thirst + (item.thirst ?? 0));
    this.health = Math.min(this.maxHealth, this.health + Math.max(0, item.healing ?? 0));
    return true;
  }

  selectSlot(index) {
    if (index >= 0 && index < 9) this.selectedSlot = index;
  }

  addBlockToSelected(id) {
    const slot = this.slots[this.selectedSlot];
    if (!slot) {
      this.slots[this.selectedSlot] = { type: "block", id, count: 1 };
      return true;
    }
    if (slot.type !== "block" || slot.id !== id || slot.count >= 64) return this.addBlock(id);
    slot.count += 1;
    return true;
  }

  removeSelectedBlock() {
    const slot = this.slots[this.selectedSlot];
    if (this.mode === "creative") return slot?.type === "block" ? slot.id : null;
    if (!slot || slot.type !== "block" || slot.count <= 0) return null;
    slot.count -= 1;
    if (slot.count === 0) this.slots[this.selectedSlot] = null;
    return slot.id;
  }

  getSelectedBlock() {
    const slot = this.slots[this.selectedSlot];
    return slot?.type === "block" && (slot.count > 0 || this.mode === "creative") ? slot.id : null;
  }

  getSelectedItem() {
    const slot = this.slots[this.selectedSlot];
    return slot?.type === "item" ? this.itemDefinitions[slot.id] : null;
  }

  getMiningPower(block) {
    const item = this.getSelectedItem();
    if (!item?.tool) return block.preferred_tool ? 0.45 : 0.7;
    return item.tool.type === block.preferred_tool ? item.tool.speed : 0.7;
  }

  getAttackDamage() {
    return this.getSelectedItem()?.weapon?.damage ?? 4;
  }

  damageSelectedTool() {
    if (this.mode === "creative") return false;
    const item = this.getSelectedItem();
    const slot = this.slots[this.selectedSlot];
    const maxDurability = item?.tool?.durability ?? item?.weapon?.durability;
    if (!maxDurability || !slot) return false;
    slot.durability = (slot.durability ?? maxDurability) - 1;
    if (slot.durability <= 0) {
      this.slots[this.selectedSlot] = null;
      return true;
    }
    return false;
  }

  moveSlot(sourceIndex, targetIndex) {
    if (sourceIndex < 0 || sourceIndex >= MAX_SLOTS || targetIndex < 0 || targetIndex >= MAX_SLOTS ||
        sourceIndex === targetIndex) return;
    const source = this.slots[sourceIndex];
    const target = this.slots[targetIndex];
    if (source && target && source.type === target.type && source.id === target.id &&
        !source.durability && !target.durability) {
      const item = source.type === "item" ? this.itemDefinitions[source.id] : null;
      const maxStack = item?.max_stack ?? (item?.tool || item?.weapon?.durability ? 1 : 64);
      const total = source.count + target.count;
      target.count = Math.min(maxStack, total);
      if (total <= maxStack) this.slots[sourceIndex] = null;
      else source.count = total - maxStack;
      return;
    }
    this.slots[targetIndex] = source;
    this.slots[sourceIndex] = target;
  }

  #addStack(type, id, count) {
    const definition = type === "item"
      ? this.itemDefinitions[id]
      : this.blockDefinitions.find((block) => block.id === id);
    const maxStack = type === "item"
      ? definition.max_stack ?? (definition.tool || definition.weapon?.durability ? 1 : 64)
      : 64;
    if (!this.canAddResource(type, id, count)) return false;
    for (const slot of this.slots) {
      if (slot?.type !== type || slot.id !== id || slot.count >= maxStack || slot.durability) continue;
      const added = Math.min(maxStack - slot.count, count);
      slot.count += added;
      count -= added;
      if (count === 0) return true;
    }
    while (count > 0) {
      const emptyIndex = this.slots.findIndex((slot) => !slot);
      if (emptyIndex < 0) return false;
      const added = Math.min(maxStack, count);
      this.slots[emptyIndex] = { type, id, count: added };
      if (type === "item") {
        const durability = definition.tool?.durability ?? definition.weapon?.durability;
        if (durability) this.slots[emptyIndex].durability = durability;
      }
      count -= added;
    }
    return true;
  }

  #sanitizeSlot(slot) {
    if (!slot || !Number.isInteger(slot.count) || slot.count <= 0 ||
        (slot.type !== "block" && slot.type !== "item")) return null;
    const valid = slot.type === "block"
      ? this.blockDefinitions.some((block) => block.id === slot.id)
      : Boolean(this.itemDefinitions[slot.id]);
    if (!valid) return null;
    return {
      type: slot.type,
      id: slot.id,
      count: clamp(slot.count, 1, slot.type === "block" ? 64 :
        this.itemDefinitions[slot.id].max_stack ??
        (this.itemDefinitions[slot.id].tool || this.itemDefinitions[slot.id].weapon?.durability ? 1 : 64)),
      ...(Number.isInteger(slot.durability) ? { durability: slot.durability } : {}),
    };
  }

  #fillCreativeInventory() {
    for (const id of STARTER_BLOCKS.slice(0, 6)) {
      if (this.blockDefinitions.some((block) => block.id === id)) this.#addStack("block", id, 64);
    }
    for (const [id, item] of Object.entries(this.itemDefinitions)) {
      if (!item.tool && !item.weapon && !item.food &&
          !["stick", "coal", "diamond", "feather", "scale"].includes(id)) continue;
      this.#addStack("item", id, item.max_stack ?? (item.tool || item.weapon?.durability ? 1 : 64));
    }
  }

  #moveAxis(axis, amount, world) {
    if (amount === 0) return;
    const x = axis === "x" ? this.position.x + amount : this.position.x;
    const z = axis === "z" ? this.position.z + amount : this.position.z;
    if (!this.#collides(x, this.position.y, z, world)) {
      this.position.x = x;
      this.position.z = z;
    }
  }

  #collides(x, eyeY, z, world) {
    const minX = Math.floor(x - 0.3);
    const maxX = Math.floor(x + 0.3);
    const minY = Math.floor(eyeY - 1.62);
    const maxY = Math.floor(eyeY + 0.18);
    const minZ = Math.floor(z - 0.3);
    const maxZ = Math.floor(z + 0.3);
    for (let by = minY; by <= maxY; by += 1) {
      for (let bz = minZ; bz <= maxZ; bz += 1) {
        for (let bx = minX; bx <= maxX; bx += 1) {
          if (isSolid(world.getBlock(bx, by, bz))) return true;
        }
      }
    }
    return false;
  }

  #isSwimming(world) {
    const x = Math.floor(this.position.x);
    const z = Math.floor(this.position.z);
    return world.getBlock(x, Math.floor(this.position.y - 0.75), z) === Block.WATER ||
      world.getBlock(x, Math.floor(this.position.y - 1.55), z) === Block.WATER;
  }

  #respawn(world) {
    let spawnX = 8;
    let spawnZ = 8;
    let ground = world.highestBlock(spawnX, spawnZ);
    let nearestDistance = Infinity;
    for (let z = 1; z < 15; z += 1) {
      for (let x = 1; x < 15; x += 1) {
        const surface = world.highestBlock(x, z);
        const feetBlock = world.getBlock(x, surface + 1, z);
        const headBlock = world.getBlock(x, surface + 2, z);
        if (feetBlock === Block.WATER || isSolid(feetBlock) || isSolid(headBlock)) continue;
        const distance = (x - 8) ** 2 + (z - 8) ** 2;
        if (distance < nearestDistance) {
          nearestDistance = distance;
          spawnX = x;
          spawnZ = z;
          ground = surface;
        }
      }
    }
    this.position = { x: spawnX + 0.5, y: ground + 2.62, z: spawnZ + 0.5 };
    this.velocityY = 0;
  }
}
