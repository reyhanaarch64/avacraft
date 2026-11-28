#pragma once

#include "../core/math.hpp"

#include <array>
#include <cstdint>
#include <string>

namespace avacraft::world {

enum class BlockId : uint8_t {
    air = 0,
    grass,
    dirt,
    stone,
    cobblestone,
    sand,
    gravel,
    oak_log,
    oak_leaves,
    oak_planks,
    bedrock,
    water,
    coal_ore,
    iron_ore,
    gold_ore,
    diamond_ore,
    redstone_ore,
    glass,
    brick,
    bookshelf,
    crafting_table,
    furnace,
    torch,
    tnt,
    obsidian,
    snow,
    ice,
    clay,
    sponge,
    mossy_cobblestone,
    wool_white
};

struct BlockDefinition {
    const char* name;
    bool solid;
    bool transparent;
    float hardness;
};

class BlockRegistry {
public:
    static BlockRegistry& instance();
    const BlockDefinition& get(BlockId id) const;

private:
    BlockRegistry();
    std::array<BlockDefinition, 31> m_blocks{};
};

}
