#include "chunk.hpp"

#include <algorithm>
#include <cmath>
#include <cstdint>

namespace avacraft::world {
namespace {

float hash_noise(float x, float z)
{
    const float value = std::sin(x * 0.071f + z * 0.113f) * 43758.5453f;
    const float fraction = value - std::floor(value);
    return fraction * 2.0f - 1.0f;
}

float smooth_noise(float x, float z)
{
    const float x0 = std::floor(x);
    const float z0 = std::floor(z);
    const float tx = x - x0;
    const float tz = z - z0;
    const float sx = tx * tx * (3.0f - 2.0f * tx);
    const float sz = tz * tz * (3.0f - 2.0f * tz);
    const float a = hash_noise(x0, z0);
    const float b = hash_noise(x0 + 1.0f, z0);
    const float c = hash_noise(x0, z0 + 1.0f);
    const float d = hash_noise(x0 + 1.0f, z0 + 1.0f);
    const float ab = a + (b - a) * sx;
    const float cd = c + (d - c) * sx;
    return ab + (cd - ab) * sz;
}

float fbm(float x, float z)
{
    float value = 0.0f;
    float amplitude = 1.0f;
    float frequency = 1.0f;
    for (int octave = 0; octave < 4; ++octave) {
        value += smooth_noise(x * frequency * 0.025f, z * frequency * 0.025f) * amplitude;
        frequency *= 2.0f;
        amplitude *= 0.5f;
    }
    return value;
}

}

size_t Chunk::index(int x, int y, int z)
{
    return static_cast<size_t>(y * k_chunk_size_x * k_chunk_size_z + z * k_chunk_size_x + x);
}

bool Chunk::in_bounds(int x, int y, int z) const
{
    return x >= 0 && x < k_chunk_size_x &&
        y >= 0 && y < k_chunk_height &&
        z >= 0 && z < k_chunk_size_z;
}

BlockId Chunk::get(int x, int y, int z) const
{
    if (!in_bounds(x, y, z)) {
        return BlockId::air;
    }
    return m_blocks[index(x, y, z)];
}

void Chunk::set(int x, int y, int z, BlockId id)
{
    if (in_bounds(x, y, z)) {
        m_blocks[index(x, y, z)] = id;
    }
}

void Chunk::generate(int chunk_x, int chunk_z)
{
    m_blocks.fill(BlockId::air);

    for (int z = 0; z < k_chunk_size_z; ++z) {
        for (int x = 0; x < k_chunk_size_x; ++x) {
            const float world_x = static_cast<float>(chunk_x * k_chunk_size_x + x);
            const float world_z = static_cast<float>(chunk_z * k_chunk_size_z + z);
            const float biome = fbm(world_x, world_z);
            int height = 48 + static_cast<int>(biome * 12.0f);
            height = std::clamp(height, 8, 80);

            for (int y = 0; y <= height; ++y) {
                BlockId block = BlockId::stone;
                if (y == 0) {
                    block = BlockId::bedrock;
                } else if (y == height) {
                    block = biome < -0.25f ? BlockId::sand : BlockId::grass;
                } else if (y >= height - 3) {
                    block = biome < -0.25f ? BlockId::sand : BlockId::dirt;
                } else if ((x * 13 + z * 7 + y * 3) % 97 == 0 && y > 5) {
                    block = BlockId::coal_ore;
                } else if ((x * 11 + z * 5 + y * 19) % 151 == 0 && y < 20) {
                    block = BlockId::diamond_ore;
                }
                set(x, y, z, block);
            }

            if (height < 52) {
                for (int y = height + 1; y <= 52; ++y) {
                    set(x, y, z, BlockId::water);
                }
            }

            const int tree_seed = (x * 37 + z * 91 + chunk_x * 17 + chunk_z * 29) & 31;
            if (tree_seed == 7 && height > 54) {
                for (int y = height + 1; y <= height + 5; ++y) {
                    set(x, y, z, BlockId::oak_log);
                }
                for (int ly = height + 4; ly <= height + 7; ++ly) {
                    for (int lx = -2; lx <= 2; ++lx) {
                        for (int lz = -2; lz <= 2; ++lz) {
                            if (std::abs(lx) + std::abs(lz) + (ly - (height + 6)) * (ly - (height + 6)) <= 7) {
                                const int wx = x + lx;
                                const int wz = z + lz;
                                if (wx >= 0 && wx < k_chunk_size_x &&
                                    wz >= 0 && wz < k_chunk_size_z &&
                                    ly < k_chunk_height &&
                                    get(wx, ly, wz) == BlockId::air) {
                                    set(wx, ly, wz, BlockId::oak_leaves);
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

}
