#pragma once

#include "block_registry.hpp"

#include <array>
#include <cstdint>

namespace avacraft::world {

constexpr int k_chunk_size_x = 16;
constexpr int k_chunk_size_z = 16;
constexpr int k_chunk_height = 256;

class Chunk {
public:
    Chunk() = default;

    BlockId get(int x, int y, int z) const;
    void set(int x, int y, int z, BlockId id);
    void generate(int chunk_x, int chunk_z);
    bool in_bounds(int x, int y, int z) const;

private:
    static size_t index(int x, int y, int z);
    std::array<BlockId, k_chunk_size_x * k_chunk_height * k_chunk_size_z> m_blocks{};
};

}
