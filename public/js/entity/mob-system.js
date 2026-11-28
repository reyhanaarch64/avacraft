import { Block } from "../world/block-registry.js";

function randomBetween([minimum, maximum]) {
  return minimum + Math.random() * (maximum - minimum);
}
function randomCount([minimum, maximum]) {
  return Math.floor(minimum + Math.random() * (maximum - minimum + 1));
}

function withinLoadedWorld(world, x, z) {
  return world.chunks.has(`${Math.floor(x / 16)},${Math.floor(z / 16)}`);
}

export class MobSystem {
  constructor(
    world,
    definitions,
    savedMobs = [],
    onInventoryChanged = () => {},
    onSound = () => {},
    alreadySpawned = false,
  ) {
    this.world = world;
    this.definitions = definitions;
    this.mobs = Array.isArray(savedMobs)
      ? savedMobs.filter((mob) => definitions[mob.type] && Number.isFinite(mob.x) &&
        Number.isFinite(mob.y) && Number.isFinite(mob.z) && Number.isFinite(mob.health))
        .map((mob) => ({
          ...mob,
          cooldown: 0,
          thinkTimer: 0,
          animationTime: 0,
          state: "idle",
          moveAmount: 0,
          soundTimer: randomBetween([5, 15]),
        }))
      : [];
    this.onInventoryChanged = onInventoryChanged;
    this.onSound = onSound;
    this.spawned = alreadySpawned || this.mobs.length > 0;
  }

  update(dt, player) {
    if (!this.spawned && this.world.pendingChunks === 0) {
      this.#spawnInitial(player);
      this.spawned = true;
    }
    for (let index = this.mobs.length - 1; index >= 0; index -= 1) {
      const mob = this.mobs[index];
      const definition = this.definitions[mob.type].behavior;
      const attributes = definition.attributes;
      const ai = definition.ai;
      const canFly = attributes.can_fly === true;
      mob.velocityY ??= 0;
      mob.isJumping ??= false;
      mob.cruiseY ??= mob.y;
      const dx = player.position.x - mob.x;
      const dz = player.position.z - mob.z;
      const distance = Math.hypot(dx, dz);
      mob.cooldown = Math.max(0, mob.cooldown - dt);
      mob.animationTime += dt;
      if (canFly) mob.y = mob.cruiseY + Math.sin(mob.animationTime * 2.4) * 0.18;
      mob.soundTimer -= dt;
      if (mob.soundTimer <= 0) {
        this.onSound(mob.type, "ambient");
        mob.soundTimer = randomBetween([8, 18]);
      }
      mob.thinkTimer -= dt;
      if (mob.thinkTimer <= 0) {
        mob.thinkTimer = randomBetween(ai.think_interval ?? [1, 3]);
        if (ai.type === "hunt" && distance <= attributes.detection_range) {
          if (mob.health <= attributes.health * (ai.retreat_health_ratio ?? 0)) {
            mob.direction = Math.atan2(dx, dz);
            mob.state = "walk";
            mob.retreating = true;
          } else {
            mob.direction = Math.atan2(-dx, -dz);
            mob.state = distance <= (attributes.attack_range ?? 1.4) ? "attack" : "walk";
            mob.retreating = false;
          }
        } else if (ai.type === "wander" && ai.flee_from_player &&
            distance <= attributes.detection_range) {
          mob.direction = Math.atan2(dx, dz);
          mob.state = "walk";
          mob.retreating = true;
        } else if (Math.random() < 0.58) {
          mob.direction = Math.random() * Math.PI * 2;
          mob.state = "walk";
          mob.retreating = false;
        } else {
          mob.state = "idle";
          mob.retreating = false;
        }
      }

      const attackRange = attributes.attack_range ?? 1.4;
      if (ai.type === "hunt" && distance <= attackRange && mob.cooldown === 0) {
        mob.cooldown = attributes.attack_cooldown ?? 1.5;
        mob.state = "attack";
        if (player.takeDamage(attributes.damage ?? 1)) {
          this.onSound(mob.type, "attack");
        }
      }

      mob.moveAmount = 0;
      if (mob.state === "walk" && withinLoadedWorld(this.world, mob.x, mob.z)) {
        const fleeing = mob.retreating === true;
        const lunge = ai.attack_style === "lunge" &&
          distance > (attributes.attack_range ?? 1.4) && distance < (attributes.attack_range ?? 1.4) + 2;
        const speed = attributes.speed * (fleeing ? ai.flee_speed_multiplier ?? 1.5 : lunge ? 2 : 1);
        const moveX = -Math.sin(mob.direction) * speed * dt;
        const moveZ = -Math.cos(mob.direction) * speed * dt;
        const nextX = mob.x + moveX;
        const nextZ = mob.z + moveZ;
        if (withinLoadedWorld(this.world, nextX, nextZ)) {
          const ground = this.world.highestBlock(Math.floor(nextX), Math.floor(nextZ));
          const targetY = ground + 1;
          const rise = targetY - mob.y;
          const clear = ground > 0 &&
            this.world.getBlock(Math.floor(nextX), ground + 1, Math.floor(nextZ)) === Block.AIR &&
            this.world.getBlock(Math.floor(nextX), ground + 2, Math.floor(nextZ)) === Block.AIR;
          if (canFly || (clear && rise <= 1.15 && rise >= -2.25)) {
            mob.x = nextX;
            mob.z = nextZ;
            if (!canFly && rise > 0.18 && !mob.isJumping) {
              mob.velocityY = Math.sqrt(2 * 18 * (attributes.jump_height ?? 1));
              mob.isJumping = true;
            }
            mob.moveAmount = speed;
          } else {
            mob.state = "idle";
          }
        } else {
          mob.state = "idle";
        }
      }
      if (!canFly) {
        mob.velocityY -= 18 * dt;
        mob.y += mob.velocityY * dt;
        const ground = this.world.highestBlock(Math.floor(mob.x), Math.floor(mob.z));
        const floor = ground + 1;
        if (ground > 0 && mob.y <= floor && mob.velocityY <= 0) {
          mob.y = floor;
          mob.velocityY = 0;
          mob.isJumping = false;
        }
      }
    }
  }

  findTarget(origin, direction, maxDistance) {
    let result = null;
    for (const mob of this.mobs) {
      const dx = mob.x - origin.x;
      const dy = mob.y + 0.75 - origin.y;
      const dz = mob.z - origin.z;
      const projection = dx * direction.x + dy * direction.y + dz * direction.z;
      if (projection < 0 || projection > maxDistance) continue;
      const distanceFromRay = Math.hypot(
        dx - direction.x * projection,
        dy - direction.y * projection,
        dz - direction.z * projection,
      );
      if (distanceFromRay < 0.62 && (!result || projection < result.distance)) {
        result = { mob, distance: projection };
      }
    }
    return result;
  }

  damage(mob, player, amount = 4) {
    mob.health -= amount;
    mob.state = "attack";
    mob.animationTime = 0;
    const definition = this.definitions[mob.type].behavior;
    if (mob.health > 0) {
      this.onSound(mob.type, "hurt");
      return false;
    }
    this.onSound(mob.type, "death");
    for (const drop of definition.drops ?? []) {
      const count = randomCount(drop.count);
      if (count > 0) player.addItem(drop.item, count);
    }
    this.mobs.splice(this.mobs.indexOf(mob), 1);
    this.onInventoryChanged();
    return true;
  }

  serialize() {
    return this.mobs.map(({ type, x, y, z, health, direction }) =>
      ({ type, x, y, z, health, direction }));
  }

  #spawnInitial(player) {
    for (const [type, packed] of Object.entries(this.definitions)) {
      const behavior = packed.behavior;
      const spawn = behavior.spawn;
      const existing = this.mobs.filter((mob) => mob.type === type).length;
      const count = Math.min(spawn.initial_count, spawn.max_per_world - existing);
      for (let index = 0; index < count; index += 1) {
        for (let attempt = 0; attempt < 18; attempt += 1) {
          const angle = Math.random() * Math.PI * 2;
          const radius = randomBetween(spawn.radius);
          const x = player.position.x + Math.cos(angle) * radius;
          const z = player.position.z + Math.sin(angle) * radius;
          if (!withinLoadedWorld(this.world, x, z)) continue;
          const ground = this.world.highestBlock(Math.floor(x), Math.floor(z));
          if (ground <= 0 || this.world.getBlock(Math.floor(x), ground + 1, Math.floor(z)) !== Block.AIR ||
              this.world.getBlock(Math.floor(x), ground, Math.floor(z)) === Block.WATER) continue;
          this.mobs.push({
            type,
            x: Math.floor(x) + 0.5,
            y: ground + 1 + (behavior.attributes.can_fly === true ? 1.7 : 0),
            z: Math.floor(z) + 0.5,
            health: behavior.attributes.health,
            direction: angle + Math.PI,
            cooldown: 0,
            thinkTimer: Math.random(),
            animationTime: Math.random() * 5,
            state: "idle",
            moveAmount: 0,
            velocityY: 0,
            isJumping: false,
            cruiseY: ground + 1 + (behavior.attributes.can_fly === true ? 1.7 : 0),
            soundTimer: randomBetween([5, 15]),
          });
          break;
        }
      }
    }
  }
}
