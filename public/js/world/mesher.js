import { Block, blockInfo } from "./block-registry.js";
import { CHUNK_SIZE, WORLD_HEIGHT } from "./chunk.js";

const faces = [
  { normal: [0, 1, 0], neighbor: [0, 1, 0], tileFace: "top", shade: 1, vertices: [[0, 1, 0], [0, 1, 1], [1, 1, 1], [0, 1, 0], [1, 1, 1], [1, 1, 0]] },
  { normal: [0, -1, 0], neighbor: [0, -1, 0], tileFace: "bottom", shade: 0.62, vertices: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 0], [1, 0, 1], [0, 0, 1]] },
  { normal: [0, 0, -1], neighbor: [0, 0, -1], tileFace: "side", shade: 0.79, vertices: [[0, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 0], [1, 1, 0], [1, 0, 0]] },
  { normal: [0, 0, 1], neighbor: [0, 0, 1], tileFace: "side", shade: 0.89, vertices: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 0, 1], [1, 1, 1], [0, 1, 1]] },
  { normal: [-1, 0, 0], neighbor: [-1, 0, 0], tileFace: "side", shade: 0.72, vertices: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 0, 0], [0, 1, 1], [0, 1, 0]] },
  { normal: [1, 0, 0], neighbor: [1, 0, 0], tileFace: "side", shade: 0.82, vertices: [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 0], [1, 1, 1], [1, 0, 1]] },
];

const quadUVs = [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]];

function atlasUV(tile, u, v) {
  const column = tile % 8;
  const row = Math.floor(tile / 8);
  const inset = 0.5 / 256;
  const startU = column / 8 + inset;
  const startV = row / 8 + inset;
  const span = 1 / 8 - inset * 2;
  return [startU + u * span, startV + v * span];
}

function pushVertex(output, x, y, z, normal, uv, wave = 0) {
  output.push(x, y, z, normal[0], normal[1], normal[2], uv[0], uv[1], wave);
}

function textureForFace(info, id, face) {
  return info.textures?.[face] ?? info.textures?.side ?? id;
}

function appendCubeFace(output, origin, id, face) {
  const info = blockInfo(id);
  const tile = textureForFace(info, id, face.tileFace);
  for (let index = 0; index < face.vertices.length; index += 1) {
    const [x, y, z] = face.vertices[index];
    pushVertex(
      output,
      origin[0] + x,
      origin[1] + y,
      origin[2] + z,
      face.normal,
      atlasUV(tile, ...quadUVs[index]),
      id === Block.WATER && face.vertices[index][1] === 1 ? 1 : 0,
    );
  }
}

function appendBlockModel(output, x, y, z, model, textureOverride = null, rotation = 0) {
  const radians = rotation * Math.PI / 180;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  for (const bone of model["minecraft:geometry"][0].bones) {
    for (const cube of bone.cubes ?? []) {
      const [ox, oy, oz] = cube.origin;
      const [sx, sy, sz] = cube.size;
      const [uvX, uvY] = cube.uv;
      const tile = textureOverride ?? Math.floor(uvX / 32) + Math.floor(uvY / 32) * 8;
      for (const face of faces) {
        for (let index = 0; index < face.vertices.length; index += 1) {
          const [vx, vy, vz] = face.vertices[index];
          pushVertex(
            output,
            x + 0.5 + ((ox + sx * vx) / 16 - 0.5) * cosine -
              ((oz + sz * vz) / 16 - 0.5) * sine,
            y + (oy + sy * vy) / 16,
            z + 0.5 + ((ox + sx * vx) / 16 - 0.5) * sine +
              ((oz + sz * vz) / 16 - 0.5) * cosine,
            [face.normal[0] * cosine - face.normal[2] * sine, face.normal[1],
              face.normal[0] * sine + face.normal[2] * cosine],
            atlasUV(tile, ...quadUVs[index]),
          );
        }
      }
    }
  }
}

function appendGrassTuft(output, x, y, z, id) {
  const halfWidth = 0.46;
  const top = 0.88;
  const tile = id;
  const planes = [
    { a: [-halfWidth, 0, -halfWidth], b: [halfWidth, 0, halfWidth], normal: [-0.7, 0, 0.7] },
    { a: [halfWidth, 0, -halfWidth], b: [-halfWidth, 0, halfWidth], normal: [-0.7, 0, -0.7] },
  ];
  for (const plane of planes) {
    const corners = [
      [x + plane.a[0] + 0.5, y, z + plane.a[2] + 0.5],
      [x + plane.b[0] + 0.5, y, z + plane.b[2] + 0.5],
      [x + plane.b[0] + 0.5, y + top, z + plane.b[2] + 0.5],
      [x + plane.a[0] + 0.5, y + top, z + plane.a[2] + 0.5],
    ];
    const triangles = [[0, 1, 2], [0, 2, 3]];
    for (const triangle of triangles) {
      for (const vertex of triangle) {
        const [u, v] = [[0, 0], [1, 0], [1, 1], [0, 1]][vertex];
        pushVertex(output, ...corners[vertex], plane.normal, atlasUV(tile, u, v), 2);
      }
    }
    const reverse = [-plane.normal[0], -plane.normal[1], -plane.normal[2]];
    for (const triangle of triangles) {
      for (const vertex of [triangle[0], triangle[2], triangle[1]]) {
        const [u, v] = [[0, 0], [1, 0], [1, 1], [0, 1]][vertex];
        pushVertex(output, ...corners[vertex], reverse, atlasUV(tile, u, v), 2);
      }
    }
  }
}

export function buildChunkMesh(chunk, world) {
  const vertices = [];
  const waterVertices = [];
  const originX = chunk.x * CHUNK_SIZE;
  const originZ = chunk.z * CHUNK_SIZE;

  for (let y = 0; y < WORLD_HEIGHT; y += 1) {
    for (let z = 0; z < CHUNK_SIZE; z += 1) {
      for (let x = 0; x < CHUNK_SIZE; x += 1) {
        const id = chunk.get(x, y, z);
        if (id === Block.AIR) continue;
        if (id === Block.TALL_GRASS) {
          appendGrassTuft(vertices, originX + x, y, originZ + z, id);
          continue;
        }

        const info = blockInfo(id);
        if (info.model?.["minecraft:geometry"]?.[0]?.bones) {
          appendBlockModel(vertices, originX + x, y, originZ + z, info.model,
            info.model_texture ?? null, info.model_rotation ?? 0);
          continue;
        }
        const output = id === Block.WATER ? waterVertices : vertices;
        for (const face of faces) {
          const neighborId = world.getBlock(
            originX + x + face.neighbor[0],
            y + face.neighbor[1],
            originZ + z + face.neighbor[2],
          );
          const neighborInfo = blockInfo(neighborId);
          if (neighborId !== Block.AIR && !(neighborInfo.transparent && neighborId !== id)) continue;

          appendCubeFace(output, [originX + x, y, originZ + z], id, face);
        }
      }
    }
  }

  return {
    opaque: new Float32Array(vertices),
    water: new Float32Array(waterVertices),
  };
}
