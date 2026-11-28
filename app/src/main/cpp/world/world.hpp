#pragma once

#include "../core/math.hpp"
#include "chunk.hpp"

#include <memory>
#include <unordered_map>
#include <vector>

namespace avacraft::world {

struct ChunkCoord {
    int x;
    int z;
    bool operator==(const ChunkCoord& other) const {
        return x == other.x && z == other.z;
    }
};

struct ChunkCoordHash {
    size_t operator()(const ChunkCoord& coord) const {
        const uint64_t mixed = static_cast<uint64_t>(
            static_cast<uint32_t>(coord.x)) * 0x9e3779b1ULL ^
            static_cast<uint64_t>(static_cast<uint32_t>(coord.z)) * 0x85ebca6bULL;
        return static_cast<size_t>(mixed);
    }
};

class World {
public:
    World();

    void update_streaming(const core::Vec3& player_position);
    BlockId get_block(int x, int y, int z) const;
    void set_block(int x, int y, int z, BlockId id);
    bool raycast(const core::Ray& ray, float max_distance,
        core::Vec3& hit, core::Vec3& adjacent, bool& hit_found) const;
    const std::unordered_map<ChunkCoord, std::unique_ptr<Chunk>, ChunkCoordHash>& chunks() const;
    int highest_block(int x, int z) const;

private:
    Chunk& load_chunk(int chunk_x, int chunk_z);
    Chunk* find_chunk(int chunk_x, int chunk_z) const;
    std::unordered_map<ChunkCoord, std::unique_ptr<Chunk>, ChunkCoordHash> m_chunks;
};

}
