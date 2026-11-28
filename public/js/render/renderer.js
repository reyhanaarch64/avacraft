import { Block, blockInfo, TextureTile } from "../world/block-registry.js";
import { buildChunkMesh } from "../world/mesher.js";
import { lookAt, multiply4, normalize3, orthographic, perspective } from "../core/math.js";

const MAIN_VERTEX_SHADER = `#version 300 es
in vec3 a_position;
in vec3 a_normal;
in vec2 a_uv;
in float a_wave;
uniform mat4 u_viewProjection;
uniform mat4 u_lightMatrix;
uniform vec3 u_cameraPosition;
uniform float u_time;
uniform float u_waterPass;
uniform float u_realistic;
out vec3 v_worldPosition;
out vec3 v_normal;
out vec2 v_uv;
out vec4 v_shadowPosition;
out float v_distance;
out float v_wave;
void main() {
  vec3 position = a_position;
  position.y += a_wave * u_waterPass *
    (sin(position.x * 0.22 + u_time * 1.3) + sin(position.z * 0.19 - u_time)) * 0.025;
  position.x += max(a_wave - 1.0, 0.0) * u_realistic *
    sin(u_time * 1.6 + position.z * 0.9) * 0.035;
  vec4 worldPosition = vec4(position, 1.0);
  gl_Position = u_viewProjection * worldPosition;
  v_worldPosition = position;
  v_normal = a_normal;
  v_uv = a_uv + vec2(sin(u_time + a_position.x * 0.16), cos(u_time + a_position.z * 0.14)) *
    (u_waterPass * 0.004);
  v_shadowPosition = u_lightMatrix * worldPosition;
  v_distance = distance(a_position, u_cameraPosition);
  v_wave = a_wave;
}`;

const MAIN_FRAGMENT_SHADER = `#version 300 es
precision highp float;
in vec3 v_worldPosition;
in vec3 v_normal;
in vec2 v_uv;
in vec4 v_shadowPosition;
in float v_distance;
in float v_wave;
uniform sampler2D u_atlas;
uniform sampler2D u_shadowMap;
uniform vec3 u_cameraPosition;
uniform vec3 u_sunDirection;
uniform vec3 u_fogColor;
uniform float u_daylight;
uniform float u_useShadows;
uniform float u_fogNear;
uniform float u_fogFar;
uniform vec2 u_shadowTexel;
uniform float u_waterPass;
uniform float u_underwater;
out vec4 outColor;

float visibility() {
  if (u_useShadows < 0.5) return 1.0;
  vec3 projected = v_shadowPosition.xyz / v_shadowPosition.w;
  projected = projected * 0.5 + 0.5;
  if (projected.z > 1.0 || projected.x < 0.0 || projected.x > 1.0 ||
      projected.y < 0.0 || projected.y > 1.0) return 1.0;
  float currentDepth = projected.z - 0.0018;
  float litSamples = 0.0;
  for (int x = -1; x <= 1; x++) {
    for (int y = -1; y <= 1; y++) {
      float storedDepth = texture(u_shadowMap,
        projected.xy + vec2(float(x), float(y)) * u_shadowTexel).r;
      litSamples += currentDepth <= storedDepth ? 1.0 : 0.0;
    }
  }
  return mix(0.65, 1.0, litSamples / 9.0);
}

void main() {
  vec4 texel = texture(u_atlas, v_uv);
  if (texel.a < 0.28) discard;
  vec3 normal = normalize(v_normal);
  float diffuse = max(dot(normal, normalize(u_sunDirection)), 0.0);
  float ambient = mix(0.26, 0.48, u_daylight);
  float light = ambient + diffuse * (0.28 + 0.54 * u_daylight) * visibility();
  vec3 color = texel.rgb * light;
  if (u_waterPass > 0.5) {
    float glint = pow(max(dot(reflect(-normalize(u_sunDirection), normal),
      normalize(u_cameraPosition - v_worldPosition)), 0.0), 18.0);
    color = mix(color, vec3(0.025, 0.27, 0.42), 0.52) + glint * vec3(0.34, 0.46, 0.52);
  }
  float fog = smoothstep(u_fogNear, u_fogFar, v_distance);
  vec3 fogColor = mix(u_fogColor, vec3(0.025, 0.22, 0.34), u_underwater);
  float alpha = u_waterPass > 0.5 ? 0.48 : texel.a;
  outColor = vec4(mix(color, fogColor, fog * 0.78), alpha);
}`;

const SHADOW_VERTEX_SHADER = `#version 300 es
in vec3 a_position;
in vec2 a_uv;
uniform mat4 u_lightMatrix;
out vec2 v_uv;
void main() {
  gl_Position = u_lightMatrix * vec4(a_position, 1.0);
  v_uv = a_uv;
}`;

const SHADOW_FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 v_uv;
uniform sampler2D u_atlas;
void main() {
  if (texture(u_atlas, v_uv).a < 0.28) discard;
}`;

const BOX_FACES = [
  { normal: [0, 1, 0], face: "top", vertices: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [0, 1, 0], [1, 1, 1], [1, 1, 0]] },
  { normal: [0, -1, 0], face: "bottom", vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [0, 0, -1], face: "side", vertices: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 0], [1, 1, 0], [1, 0, 0]] },
  { normal: [0, 0, 1], face: "side", vertices: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [-1, 0, 0], face: "side", vertices: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 0, 0], [0, 1, 1], [0, 1, 0]] },
  { normal: [1, 0, 0], face: "side", vertices: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 0], [1, 1, 1], [1, 0, 1]] },
];
const BOX_UVS = [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]];

function atlasUV(tile, u, v) {
  const inset = 0.5 / 256;
  const startU = (tile % 8) / 8 + inset;
  const startV = Math.floor(tile / 8) / 8 + inset;
  const span = 1 / 8 - inset * 2;
  return [startU + u * span, startV + v * span];
}

function addScaled(position, axis, distance) {
  return [
    position[0] + axis[0] * distance,
    position[1] + axis[1] * distance,
    position[2] + axis[2] * distance,
  ];
}

function multiplyMatrix(a, b) {
  const result = new Float32Array(16);
  for (let column = 0; column < 4; column += 1) {
    for (let row = 0; row < 4; row += 1) {
      for (let index = 0; index < 4; index += 1) {
        result[column * 4 + row] += a[index * 4 + row] * b[column * 4 + index];
      }
    }
  }
  return result;
}

function translationMatrix(x, y, z) {
  const matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  matrix[12] = x;
  matrix[13] = y;
  matrix[14] = z;
  return matrix;
}

function rotationMatrix(axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  if (axis === "x") return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]);
  if (axis === "y") return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]);
  return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
}

function transformPoint(matrix, point, w = 1) {
  return [
    matrix[0] * point[0] + matrix[4] * point[1] + matrix[8] * point[2] + matrix[12] * w,
    matrix[1] * point[0] + matrix[5] * point[1] + matrix[9] * point[2] + matrix[13] * w,
    matrix[2] * point[0] + matrix[6] * point[1] + matrix[10] * point[2] + matrix[14] * w,
  ];
}

function transformDirection(matrix, direction) {
  return [
    matrix[0] * direction[0] + matrix[4] * direction[1] + matrix[8] * direction[2],
    matrix[1] * direction[0] + matrix[5] * direction[1] + matrix[9] * direction[2],
    matrix[2] * direction[0] + matrix[6] * direction[1] + matrix[10] * direction[2],
  ];
}

export class Renderer {
  constructor(canvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.gl = canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: true,
      powerPreference: "low-power",
      stencil: false,
    });
    if (!this.gl) throw new Error("WebGL2 isn't available in this browser.");
    this.mainProgram = this.#createProgram(MAIN_VERTEX_SHADER, MAIN_FRAGMENT_SHADER);
    this.shadowProgram = this.#createProgram(SHADOW_VERTEX_SHADER, SHADOW_FRAGMENT_SHADER);
    this.meshes = new Map();
    this.atlas = null;
    this.shadowTarget = null;
    this.mainLocations = this.#locations(this.mainProgram, [
      "u_viewProjection", "u_lightMatrix", "u_cameraPosition", "u_atlas",
      "u_shadowMap", "u_sunDirection", "u_fogColor", "u_daylight",
      "u_useShadows", "u_fogNear", "u_fogFar", "u_shadowTexel",
      "u_time", "u_waterPass", "u_underwater",
      "u_realistic",
    ]);
    this.shadowLocations = this.#locations(this.shadowProgram, ["u_lightMatrix", "u_atlas"]);
    this.stream = this.#createStream();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(canvas);
    this.resize();
    this.gl.enable(this.gl.DEPTH_TEST);
    this.gl.enable(this.gl.CULL_FACE);
    this.gl.cullFace(this.gl.BACK);
    this.gl.clearDepth(1);
    if (settings.shadows || settings.quality === "realistic") this.#configureShadowTarget();
  }

  async loadAssets(textureDirectory, textureTiles, fetcher = fetch) {
    const tileSize = 32;
    const atlasSize = tileSize * 8;
    const canvas = document.createElement("canvas");
    canvas.width = atlasSize;
    canvas.height = atlasSize;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("couldn't create block texture atlas");
    await Promise.all(textureTiles.map(async (tile) => {
      const path = `${textureDirectory}/${encodeURIComponent(tile.name)}.png`;
      const response = await fetcher(path);
      if (!response.ok) throw new Error(`couldn't load block texture "${tile.name}.png"`);
      const image = await createImageBitmap(await response.blob());
      context.drawImage(
        image,
        (tile.id % 8) * tileSize,
        Math.floor(tile.id / 8) * tileSize,
        tileSize,
        tileSize,
      );
      image.close();
    }));
    const gl = this.gl;
    this.atlas = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  setSettings(settings) {
    this.settings = settings;
    if (settings.shadows || settings.quality === "realistic") this.#configureShadowTarget();
    this.resize();
  }

  resize() {
    const qualityScale = { low: 0.65, medium: 0.82, high: 1, realistic: 1.15 }[this.settings.quality] ?? 0.65;
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5) * qualityScale;
    const width = Math.max(1, Math.floor(this.canvas.clientWidth * ratio));
    const height = Math.max(1, Math.floor(this.canvas.clientHeight * ratio));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    this.gl.viewport(0, 0, width, height);
  }

  syncMeshes(world, budget = 2) {
    for (let count = 0; count < budget; count += 1) {
      const dirty = world.takeDirtyChunk();
      if (!dirty) break;
      this.#deleteMesh(dirty.key);
      if (!dirty.chunk) continue;
      const data = buildChunkMesh(dirty.chunk, world);
      const mesh = { chunkX: dirty.x, chunkZ: dirty.z, opaque: null, water: null };
      if (data.opaque.length) mesh.opaque = this.#uploadMesh(data.opaque);
      if (data.water.length) mesh.water = this.#uploadMesh(data.water);
      this.meshes.set(dirty.key, mesh);
    }
  }

  render(world, player, dayTime, settings = this.settings, mobs = [], entityDefinitions = {}, fragments = [], targetBlock = null) {
    const gl = this.gl;
    if (!this.atlas) return;
    this.settings = settings;
    const playerPosition = [player.position.x, player.position.y, player.position.z];
    const direction = player.getDirection();
    const forward = [direction.x, direction.y, direction.z];
    const camera = this.#camera(player, forward, settings.cameraMode);
    const renderRange = settings.renderDistance * 16;
    const farPlane = Math.max(50, renderRange + 32);
    const view = lookAt(camera.eye, camera.target);
    const projection = perspective(Math.PI / 2.7, this.canvas.width / this.canvas.height, 0.1, farPlane);
    const viewProjection = multiply4(projection, view);
    const underwater = world.getBlock(
      Math.floor(camera.eye[0]),
      Math.floor(camera.eye[1]),
      Math.floor(camera.eye[2]),
    ) === Block.WATER;
    const sunDirection = normalize3(Math.sin(dayTime) * 0.45, Math.sin(dayTime), -Math.cos(dayTime));
    const daylight = Math.max(0.05, Math.min(1, sunDirection[1] * 0.9 + 0.18));
    const skyColor = [0.018 + daylight * 0.36, 0.03 + daylight * 0.56, 0.08 + daylight * 0.8];
    const lightTarget = [playerPosition[0], playerPosition[1] - 3, playerPosition[2]];
    const lightEye = [
      lightTarget[0] + sunDirection[0] * 48,
      lightTarget[1] + Math.max(0.15, sunDirection[1]) * 48,
      lightTarget[2] + sunDirection[2] * 48,
    ];
    const lightView = lookAt(lightEye, lightTarget);
    const lightProjection = orthographic(-renderRange, renderRange, -renderRange, renderRange, 0.1, 120);
    const lightMatrix = multiply4(lightProjection, lightView);

    const useShadows = settings.shadows || settings.quality === "realistic";
    if (useShadows) {
      if (!this.shadowTarget) this.#configureShadowTarget();
      this.#renderShadowMap(lightMatrix, playerPosition, renderRange);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(...(underwater ? [0.015, 0.11, 0.19] : skyColor), 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.mainProgram);
    gl.uniformMatrix4fv(this.mainLocations.u_viewProjection, false, viewProjection);
    gl.uniformMatrix4fv(this.mainLocations.u_lightMatrix, false, lightMatrix);
    gl.uniform3fv(this.mainLocations.u_cameraPosition, camera.eye);
    gl.uniform3fv(this.mainLocations.u_sunDirection, sunDirection);
    gl.uniform3fv(this.mainLocations.u_fogColor, skyColor);
    gl.uniform1f(this.mainLocations.u_daylight, daylight);
    gl.uniform1f(this.mainLocations.u_useShadows, useShadows ? 1 : 0);
    gl.uniform1f(this.mainLocations.u_fogNear, underwater ? 0 : renderRange * 0.52);
    gl.uniform1f(this.mainLocations.u_fogFar, underwater ? 22 : renderRange + 18);
    gl.uniform1f(this.mainLocations.u_time, performance.now() / 1000);
    gl.uniform1f(this.mainLocations.u_waterPass, 0);
    gl.uniform1f(this.mainLocations.u_underwater, underwater ? 1 : 0);
    gl.uniform1f(this.mainLocations.u_realistic, settings.quality === "realistic" ? 1 : 0);
    const shadowTexel = this.shadowTarget ? 1 / this.shadowTarget.size : 0;
    gl.uniform2f(this.mainLocations.u_shadowTexel, shadowTexel, shadowTexel);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    gl.uniform1i(this.mainLocations.u_atlas, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTarget?.texture ?? null);
    gl.uniform1i(this.mainLocations.u_shadowMap, 1);
    gl.activeTexture(gl.TEXTURE0);

    if (sunDirection[1] > 0.02) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.depthMask(false);
      this.#drawSun(camera, sunDirection, renderRange + 12);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    this.#drawClouds(player.position);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    for (const mesh of this.meshes.values()) {
      if (mesh.opaque && this.#chunkInRange(mesh, playerPosition, renderRange + 20)) {
        this.#drawMesh(mesh.opaque);
      }
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(this.mainLocations.u_waterPass, 1);
    const waterMeshes = [...this.meshes.values()]
      .filter((mesh) => mesh.water && this.#chunkInRange(mesh, playerPosition, renderRange + 20))
      .sort((a, b) => {
        const distance = (mesh) => Math.hypot(
          mesh.chunkX * 16 + 8 - camera.eye[0],
          mesh.chunkZ * 16 + 8 - camera.eye[2],
        );
        return distance(b) - distance(a);
      });
    for (const mesh of waterMeshes) this.#drawMesh(mesh.water);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.uniform1f(this.mainLocations.u_waterPass, 0);

    if (fragments.length) {
      const fragmentData = [];
      for (const fragment of fragments) {
        this.#appendBox(
          fragmentData,
          [fragment.x, fragment.y, fragment.z],
          [1, 0, 0],
          [0, 1, 0],
          [0, 0, 1],
          [fragment.size, fragment.size, fragment.size],
          fragment.tile,
        );
      }
      this.#drawStream(fragmentData);
    }

    this.#drawMobs(mobs, entityDefinitions);
    if (targetBlock) this.#drawBlockTarget(targetBlock);
    const basis = this.#cameraBasis(forward);
    if (settings.cameraMode === "first") {
      this.#drawFirstPerson(player, basis);
    } else {
      this.#drawAvatar(player, settings.cameraMode === "third-front");
    }
    gl.bindVertexArray(null);
  }

  #drawMobs(mobs, entityDefinitions) {
    for (const mob of mobs) {
      const packed = entityDefinitions[mob.type];
      const geometry = packed?.model?.["minecraft:geometry"]?.[0];
      if (!geometry) continue;
      const animationState = mob.isJumping ? "jump" :
        mob.state === "attack" ? "attack" : mob.moveAmount > 0 ? "walk" : "idle";
      const boneAnimations = packed.animation.states?.[animationState]?.bones ?? {};
      const bones = geometry.bones;
      const boneByName = new Map(bones.map((bone) => [bone.name, bone]));
      const matrices = new Map();
      const matrixForBone = (bone) => {
        if (matrices.has(bone.name)) return matrices.get(bone.name);
        const [px, py, pz] = bone.pivot ?? [0, 0, 0];
        const transform = boneAnimations[bone.name]?.rotation;
        const angle = transform
          ? Math.sin(mob.animationTime * transform.frequency + transform.phase) * transform.amplitude
          : 0;
        let local = translationMatrix(px, py, pz);
        if (transform) local = multiplyMatrix(local, rotationMatrix(transform.axis, angle));
        local = multiplyMatrix(local, translationMatrix(-px, -py, -pz));
        const parent = bone.parent ? boneByName.get(bone.parent) : null;
        const matrix = parent
          ? multiplyMatrix(matrixForBone(parent), local)
          : local;
        matrices.set(bone.name, matrix);
        return matrix;
      };

      const output = [];
      const cosine = Math.cos(mob.direction ?? 0);
      const sine = Math.sin(mob.direction ?? 0);
      for (const bone of bones) {
        const matrix = matrixForBone(bone);
        for (const cube of bone.cubes ?? []) {
          const [ox, oy, oz] = cube.origin;
          const [sx, sy, sz] = cube.size;
          const [uvX, uvY] = cube.uv;
          const tile = Math.floor(uvX / 32) + Math.floor(uvY / 32) * 8;
          const origin = [ox, oy, oz];
          const size = [sx, sy, sz];
          for (const face of BOX_FACES) {
            const normal = transformDirection(matrix, face.normal);
            const worldNormal = [
              normal[0] * cosine + normal[2] * sine,
              normal[1],
              -normal[0] * sine + normal[2] * cosine,
            ];
            for (let vertex = 0; vertex < face.vertices.length; vertex += 1) {
              const [u, v, w] = face.vertices[vertex];
              const local = [origin[0] + size[0] * u, origin[1] + size[1] * v, origin[2] + size[2] * w];
              const point = transformPoint(matrix, local);
              const position = [
                mob.x + (point[0] * cosine + point[2] * sine) / 16,
                mob.y + point[1] / 16,
                mob.z + (-point[0] * sine + point[2] * cosine) / 16,
              ];
              const uv = atlasUV(tile, ...BOX_UVS[vertex]);
              output.push(...position, ...normalize3(...worldNormal), ...uv, 0);
            }
          }
        }
      }
      if (output.length) this.#drawStream(output);
    }
  }

  #drawBlockTarget(target) {
    const { x, y, z } = target.hit;
    const edge = [];
    const tile = Block.WOOL_WHITE;
    const width = 0.035;
    for (const dx of [0.02, 0.98]) {
      for (const dz of [0.02, 0.98]) {
        this.#appendBox(edge, [x + dx, y + 0.5, z + dz], [1, 0, 0], [0, 1, 0], [0, 0, 1],
          [width, 1.035, width], tile);
      }
    }
    for (const dy of [0.02, 0.98]) {
      this.#appendBox(edge, [x + 0.5, y + dy, z + 0.02], [1, 0, 0], [0, 1, 0], [0, 0, 1],
        [1.035, width, width], tile);
      this.#appendBox(edge, [x + 0.5, y + dy, z + 0.98], [1, 0, 0], [0, 1, 0], [0, 0, 1],
        [1.035, width, width], tile);
      this.#appendBox(edge, [x + 0.02, y + dy, z + 0.5], [1, 0, 0], [0, 1, 0], [0, 0, 1],
        [width, width, 1.035], tile);
      this.#appendBox(edge, [x + 0.98, y + dy, z + 0.5], [1, 0, 0], [0, 1, 0], [0, 0, 1],
        [width, width, 1.035], tile);
    }
    if (target.progress > 0) {
      const cracks = [];
      const normalX = target.adjacent.x - x;
      const normalY = target.adjacent.y - y;
      const normalZ = target.adjacent.z - z;
      const count = Math.ceil(target.progress * 7);
      for (let index = 0; index < count; index += 1) {
        const offset = (index + 1) / 8;
        const length = 0.15 + offset * 0.4;
        const thickness = 0.025;
        if (normalY) {
          const faceY = y + (normalY > 0 ? 1.002 : -0.002);
          this.#appendBox(cracks, [x + offset, faceY, z + 0.5], [1, 0, 0], [0, 1, 0], [0, 0, 1],
            [length, thickness, thickness], Block.OBSIDIAN);
        } else if (normalX) {
          const faceX = x + (normalX > 0 ? 1.002 : -0.002);
          this.#appendBox(cracks, [faceX, y + offset, z + 0.5], [1, 0, 0], [0, 1, 0], [0, 0, 1],
            [thickness, length, thickness], Block.OBSIDIAN);
        } else {
          const faceZ = z + (normalZ > 0 ? 1.002 : -0.002);
          this.#appendBox(cracks, [x + 0.5, y + offset, faceZ], [1, 0, 0], [0, 1, 0], [0, 0, 1],
            [thickness, length, thickness], Block.OBSIDIAN);
        }
      }
      this.#drawStream(cracks);
    }
    this.#drawStream(edge);
  }

  #camera(player, forward, mode) {
    const p = player.position;
    if (mode === "third-back") {
      const eye = [p.x - forward[0] * 4.2, p.y + 1.15 - forward[1] * 4.2, p.z - forward[2] * 4.2];
      return { eye, target: [p.x, p.y - 0.25, p.z] };
    }
    if (mode === "third-front") {
      const eye = [p.x + forward[0] * 4.2, p.y + 1.15 + forward[1] * 4.2, p.z + forward[2] * 4.2];
      return { eye, target: [p.x, p.y - 0.35, p.z] };
    }
    return {
      eye: [p.x, p.y, p.z],
      target: [p.x + forward[0], p.y + forward[1], p.z + forward[2]],
    };
  }

  #cameraBasis(forward) {
    const right = normalize3(-forward[2], 0, forward[0]);
    const up = normalize3(
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    );
    const backward = [-forward[0], -forward[1], -forward[2]];
    return { right, up, backward };
  }

  #renderShadowMap(lightMatrix, playerPosition, renderRange) {
    const gl = this.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowTarget.framebuffer);
    gl.viewport(0, 0, this.shadowTarget.size, this.shadowTarget.size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(this.shadowProgram);
    gl.uniformMatrix4fv(this.shadowLocations.u_lightMatrix, false, lightMatrix);
    gl.uniform1i(this.shadowLocations.u_atlas, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.atlas);
    for (const mesh of this.meshes.values()) {
      if (mesh.opaque && this.#chunkInRange(mesh, playerPosition, renderRange + 12)) {
        this.#drawMesh(mesh.opaque);
      }
    }
  }

  #drawSun(camera, sunDirection, distance) {
    const forward = normalize3(
      camera.target[0] - camera.eye[0],
      camera.target[1] - camera.eye[1],
      camera.target[2] - camera.eye[2],
    );
    const right = normalize3(
      -forward[2],
      0,
      forward[0],
    );
    const up = normalize3(
      right[1] * forward[2] - right[2] * forward[1],
      right[2] * forward[0] - right[0] * forward[2],
      right[0] * forward[1] - right[1] * forward[0],
    );
    const center = [
      camera.eye[0] + sunDirection[0] * distance,
      camera.eye[1] + sunDirection[1] * distance,
      camera.eye[2] + sunDirection[2] * distance,
    ];
    const radius = 1.5;
    const normal = [-forward[0], -forward[1], -forward[2]];
    const corners = [
      addScaled(addScaled(center, right, -radius), up, -radius),
      addScaled(addScaled(center, right, radius), up, -radius),
      addScaled(addScaled(center, right, radius), up, radius),
      addScaled(addScaled(center, right, -radius), up, radius),
    ];
    const data = [];
    for (const index of [0, 1, 2, 0, 2, 3]) {
      const [u, v] = [[0, 0], [1, 0], [1, 1], [0, 1]][index];
      const uv = atlasUV(TextureTile.SUN, u, v);
      data.push(...corners[index], ...normal, ...uv, 0);
    }
    this.#drawStream(data);
  }

  #drawClouds(position) {
    const data = [];
    const time = performance.now() / 120000;
    const anchorX = Math.floor(position.x / 24) * 24;
    const anchorZ = Math.floor(position.z / 24) * 24;
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        const variation = Math.sin(dx * 18.17 + dz * 43.71);
        if (variation < -0.58) continue;
        const x = anchorX + dx * 24 + Math.sin(time + dz) * 5 + variation * 5;
        const z = anchorZ + dz * 24 + Math.cos(time + dx * 0.7) * 4;
        const y = 65 + Math.sin(dx * 0.8 + dz * 0.6) * 1.2;
        this.#appendBox(data, [x, y, z], [1, 0, 0], [0, 1, 0], [0, 0, 1], [7, 0.24, 4], Block.SNOW);
        this.#appendBox(data, [x + 4.5, y + 0.03, z + 0.2], [1, 0, 0], [0, 1, 0], [0, 0, 1],
          [4, 0.22, 3.2], Block.SNOW);
        this.#appendBox(data, [x - 3.5, y + 0.02, z - 0.4], [1, 0, 0], [0, 1, 0], [0, 0, 1],
          [3.8, 0.21, 3], Block.SNOW);
      }
    }
    if (data.length) this.#drawStream(data);
  }

  #drawFirstPerson(player, basis) {
    const eye = [player.position.x, player.position.y, player.position.z];
    const selected = player.getSelectedBlock();
    const data = [];
    const useLift = Math.sin((player.useProgress ?? 0) * Math.PI) *
      (player.useAnimation === "drink" ? 0.28 : 0.22);
    const handCenter = addScaled(addScaled(addScaled(eye, basis.backward, -0.62), basis.right, 0.42),
      basis.up, -0.54 + useLift);
    this.#appendBox(data, handCenter, basis.right, basis.up, basis.backward, [0.17, 0.4, 0.16], {
      top: TextureTile.SKIN, bottom: TextureTile.SKIN, side: TextureTile.SKIN,
    });
    if (selected !== null) {
      const blockCenter = addScaled(addScaled(addScaled(eye, basis.backward, -0.72), basis.right, 0.35), basis.up, -0.28);
      const info = blockInfo(selected);
      this.#appendBox(data, blockCenter, basis.right, basis.up, basis.backward, [0.28, 0.28, 0.28], info.textures ?? selected);
    } else {
      const item = player.getSelectedItem();
      if (item) {
        const itemCenter = addScaled(addScaled(addScaled(eye, basis.backward, -0.72), basis.right, 0.35), basis.up, -0.28);
        this.#appendBox(data, itemCenter, basis.right, basis.up, basis.backward, [0.09, 0.38, 0.09], item.icon_tile ?? 1);
      }
    }
    this.#drawStream(data);
  }

  #drawAvatar(player, faceCamera) {
    const p = player.position;
    const feetY = p.y - 1.62;
    const yaw = player.yaw + (faceCamera ? Math.PI : 0);
    const right = [Math.cos(yaw), 0, Math.sin(yaw)];
    const forward = [Math.sin(yaw), 0, -Math.cos(yaw)];
    const backward = [-forward[0], 0, -forward[2]];
    const center = (x, y, z) => [
      p.x + right[0] * x + forward[0] * z,
      feetY + y,
      p.z + right[2] * x + forward[2] * z,
    ];
    const data = [];
    this.#appendBox(data, center(0, 1.14, 0), right, [0, 1, 0], backward, [0.52, 0.68, 0.3], TextureTile.SHIRT);
    this.#appendBox(data, center(0, 1.62, 0), right, [0, 1, 0], backward, [0.42, 0.42, 0.42], TextureTile.SKIN);
    this.#appendBox(data, center(-0.15, 0.42, 0), right, [0, 1, 0], backward, [0.24, 0.82, 0.27], TextureTile.PANTS);
    this.#appendBox(data, center(0.15, 0.42, 0), right, [0, 1, 0], backward, [0.24, 0.82, 0.27], TextureTile.PANTS);
    this.#appendBox(data, center(-0.39, 1.08, 0), right, [0, 1, 0], backward, [0.22, 0.65, 0.23], TextureTile.SHIRT);
    const useLift = Math.sin((player.useProgress ?? 0) * Math.PI) *
      (player.useAnimation === "drink" ? 0.28 : 0.22);
    const hand = center(0.42, 0.88 + useLift, 0.02);
    this.#appendBox(data, hand, right, [0, 1, 0], backward, [0.17, 0.35, 0.17], TextureTile.SKIN);
    const selected = player.getSelectedBlock();
    if (selected !== null) {
      const info = blockInfo(selected);
      this.#appendBox(data, center(0.43, 0.63, 0.14), right, [0, 1, 0], backward, [0.22, 0.22, 0.22], info.textures ?? selected);
    } else {
      const item = player.getSelectedItem();
      if (item) this.#appendBox(data, center(0.43, 0.63, 0.14), right, [0, 1, 0], backward, [0.09, 0.36, 0.09], item.icon_tile ?? 1);
    }
    this.#drawStream(data);
  }

  #appendBox(output, center, axisX, axisY, axisZ, size, textures) {
    let mapping = textures;
    if (typeof textures === "number") {
      const info = blockInfo(textures);
      mapping = info.textures ?? textures;
    }
    for (const face of BOX_FACES) {
      const tile = typeof mapping === "number" ? mapping : mapping?.[face.face] ?? mapping?.side ?? 1;
      const normal = normalize3(
        axisX[0] * face.normal[0] + axisY[0] * face.normal[1] + axisZ[0] * face.normal[2],
        axisX[1] * face.normal[0] + axisY[1] * face.normal[1] + axisZ[1] * face.normal[2],
        axisX[2] * face.normal[0] + axisY[2] * face.normal[1] + axisZ[2] * face.normal[2],
      );
      for (let index = 0; index < face.vertices.length; index += 1) {
        const [u, v, w] = face.vertices[index];
        const position = [
          center[0] + axisX[0] * (u - 0.5) * size[0] + axisY[0] * (v - 0.5) * size[1] + axisZ[0] * (w - 0.5) * size[2],
          center[1] + axisX[1] * (u - 0.5) * size[0] + axisY[1] * (v - 0.5) * size[1] + axisZ[1] * (w - 0.5) * size[2],
          center[2] + axisX[2] * (u - 0.5) * size[0] + axisY[2] * (v - 0.5) * size[1] + axisZ[2] * (w - 0.5) * size[2],
        ];
        const uv = atlasUV(tile, ...BOX_UVS[index]);
        output.push(...position, ...normal, ...uv, 0);
      }
    }
  }

  #createStream() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, 16384, gl.DYNAMIC_DRAW);
    this.#bindVertexLayout();
    gl.bindVertexArray(null);
    return { vao, buffer };
  }

  #drawStream(values) {
    const gl = this.gl;
    const data = values instanceof Float32Array ? values : new Float32Array(values);
    gl.bindVertexArray(this.stream.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.stream.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.DYNAMIC_DRAW);
    gl.drawArrays(gl.TRIANGLES, 0, data.length / 9);
  }

  #drawMesh(mesh) {
    this.gl.bindVertexArray(mesh.vao);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, mesh.vertexCount);
  }

  #uploadMesh(data) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.#bindVertexLayout();
    gl.bindVertexArray(null);
    return { vao, buffer, vertexCount: data.length / 9 };
  }

  #bindVertexLayout() {
    const gl = this.gl;
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 36, 0);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 36, 12);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 36, 24);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 36, 32);
  }

  #configureShadowTarget() {
    const gl = this.gl;
    const size = { low: 512, medium: 768, high: 1024, realistic: 1536 }[this.settings.quality] ?? 512;
    if (this.shadowTarget?.size === size) return;
    if (this.shadowTarget) {
      gl.deleteTexture(this.shadowTarget.texture);
      gl.deleteFramebuffer(this.shadowTarget.framebuffer);
    }
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, size, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const framebuffer = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, texture, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error("shadow-map framebuffer isn't supported by this device");
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.shadowTarget = { texture, framebuffer, size };
  }

  #createProgram(vertexSource, fragmentSource) {
    const gl = this.gl;
    const vertex = this.#compileShader(gl.VERTEX_SHADER, vertexSource);
    const fragment = this.#compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    gl.attachShader(program, vertex);
    gl.attachShader(program, fragment);
    gl.bindAttribLocation(program, 0, "a_position");
    gl.bindAttribLocation(program, 1, "a_normal");
    gl.bindAttribLocation(program, 2, "a_uv");
    gl.bindAttribLocation(program, 3, "a_wave");
    gl.linkProgram(program);
    gl.deleteShader(vertex);
    gl.deleteShader(fragment);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const message = gl.getProgramInfoLog(program) || "unknown shader link error";
      gl.deleteProgram(program);
      throw new Error(`WebGL shader link failed: ${message}`);
    }
    return program;
  }

  #compileShader(type, source) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const message = this.gl.getShaderInfoLog(shader) || "unknown shader compile error";
      this.gl.deleteShader(shader);
      throw new Error(`WebGL shader compile failed: ${message}`);
    }
    return shader;
  }

  #locations(program, names) {
    return Object.fromEntries(names.map((name) => [name, this.gl.getUniformLocation(program, name)]));
  }

  #deleteMesh(key) {
    const mesh = this.meshes.get(key);
    if (!mesh) return;
    for (const part of [mesh.opaque, mesh.water]) {
      if (!part) continue;
      this.gl.deleteBuffer(part.buffer);
      this.gl.deleteVertexArray(part.vao);
    }
    this.meshes.delete(key);
  }

  #chunkInRange(mesh, playerPosition, maxDistance) {
    const centerX = mesh.chunkX * 16 + 8;
    const centerZ = mesh.chunkZ * 16 + 8;
    return Math.hypot(centerX - playerPosition[0], centerZ - playerPosition[2]) <= maxDistance;
  }
}
