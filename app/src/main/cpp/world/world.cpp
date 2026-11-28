#include "world.hpp"

#include <cmath>
#include <unordered_set>
#include <vector>

namespace avacraft::world {

World::World() = default;

Chunk* World::find_chunk(int chunk_x, int chunk_z) const
{
    const auto result = m_chunks.find({chunk_x, chunk_z});
    if (result == m_chunks.end()) {
        return nullptr;
    }
    return result->second.get();
}

Chunk& World::load_chunk(int chunk_x, int chunk_z)
{
    const ChunkCoord coord{chunk_x, chunk_z};
    auto existing = m_chunks.find(coord);
    if (existing != m_chunks.end()) {
        return *existing->second;
    }
    auto chunk = std::make_unique<Chunk>();
    chunk->generate(chunk_x, chunk_z);
    Chunk& result = *chunk;
    m_chunks.emplace(coord, std::move(chunk));
    return result;
}

void World::update_streaming(const core::Vec3& player_position)
{
    const int center_x = static_cast<int>(std::floor(player_position.x / k_chunk_size_x));
    const int center_z = static_cast<int>(std::floor(player_position.z / k_chunk_size_z));

    for (int dz = -4; dz <= 4; ++dz) {
        for (int dx = -4; dx <= 4; ++dx) {
            load_chunk(center_x + dx, center_z + dz);
        }
    }

    std::vector<ChunkCoord> unload;
    for (const auto& [coord, chunk] : m_chunks) {
        if (std::abs(coord.x - center_x) > 5 ||
            std::abs(coord.z - center_z) > 5) {
            unload.push_back(coord);
        }
    }
    for (const ChunkCoord coord : unload) {
        m_chunks.erase(coord);
    }
}

BlockId World::get_block(int x, int y, int z) const
{
    if (y < 0 || y >= k_chunk_height) {
        return y < 0 ? BlockId::bedrock : BlockId::air;
    }
    const int chunk_x = static_cast<int>(std::floor(static_cast<float>(x) / k_chunk_size_x));
    const int chunk_z = static_cast<int>(std::floor(static_cast<float>(z) / k_chunk_size_z));
    Chunk* chunk = find_chunk(chunk_x, chunk_z);
    if (chunk == nullptr) {
        return BlockId::air;
    }
    int local_x = x - chunk_x * k_chunk_size_x;
    int local_z = z - chunk_z * k_chunk_size_z;
    return chunk->get(local_x, y, local_z);
}

void World::set_block(int x, int y, int z, BlockId id)
{
    if (y < 0 || y >= k_chunk_height) {
        return;
    }
    const int chunk_x = static_cast<int>(std::floor(static_cast<float>(x) / k_chunk_size_x));
    const int chunk_z = static_cast<int>(std::floor(static_cast<float>(z) / k_chunk_size_z));
    Chunk& chunk = load_chunk(chunk_x, chunk_z);
    const int local_x = x - chunk_x * k_chunk_size_x;
    const int local_z = z - chunk_z * k_chunk_size_z;
    chunk.set(local_x, y, local_z, id);
}

bool World::raycast(const core::Ray& ray, float max_distance,
    core::Vec3& hit, core::Vec3& adjacent, bool& hit_found) const
{
    hit_found = false;
    const core::Vec3 direction = core::normalize(ray.direction);
    float distance = 0.0f;
    int previous_x = static_cast<int>(std::floor(ray.origin.x));
    int previous_y = static_cast<int>(std::floor(ray.origin.y));
    int previous_z = static_cast<int>(std::floor(ray.origin.z));

    while (distance <= max_distance) {
        const int x = static_cast<int>(std::floor(ray.origin.x + direction.x * distance));
        const int y = static_cast<int>(std::floor(ray.origin.y + direction.y * distance));
        const int z = static_cast<int>(std::floor(ray.origin.z + direction.z * distance));
        if (get_block(x, y, z) != BlockId::air &&
            get_block(x, y, z) != BlockId::water &&
            get_block(x, y, z) != BlockId::oak_leaves &&
            get_block(x, y, z) != BlockId::torch) {
            hit = {static_cast<float>(x), static_cast<float>(y), static_cast<float>(z)};
            adjacent = {
                static_cast<float>(previous_x),
                static_cast<float>(previous_y),
                static_cast<float>(previous_z)
            };
            hit_found = true;
            return true;
        }
        previous_x = x;
        previous_y = y;
        previous_z = z;
        distance += 0.05f;
    }
    return false;
}

const std::unordered_map<ChunkCoord, std::unique_ptr<Chunk>, ChunkCoordHash>& World::chunks() const
{
    return m_chunks;
}

int World::highest_block(int x, int z) const
{
    for (int y = k_chunk_height - 1; y >= 0; --y) {
        const BlockId id = get_block(x, y, z);
        if (id != BlockId::air && id != BlockId::water && id != BlockId::oak_leaves) {
            return y;
        }
    }
    return 0;
}

}
