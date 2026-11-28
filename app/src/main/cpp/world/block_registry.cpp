#include "block_registry.hpp"

namespace avacraft::world {

BlockRegistry& BlockRegistry::instance()
{
    static BlockRegistry registry;
    return registry;
}

BlockRegistry::BlockRegistry()
{
    m_blocks[0] = {"air", false, true, 0.0f};
    m_blocks[1] = {"grass", true, false, 0.6f};
    m_blocks[2] = {"dirt", true, false, 0.5f};
    m_blocks[3] = {"stone", true, false, 1.5f};
    m_blocks[4] = {"cobblestone", true, false, 2.0f};
    m_blocks[5] = {"sand", true, false, 0.5f};
    m_blocks[6] = {"gravel", true, false, 0.6f};
    m_blocks[7] = {"oak_log", true, false, 2.0f};
    m_blocks[8] = {"oak_leaves", true, true, 0.2f};
    m_blocks[9] = {"oak_planks", true, false, 2.0f};
    m_blocks[10] = {"bedrock", true, false, -1.0f};
    m_blocks[11] = {"water", false, true, 100.0f};
    m_blocks[12] = {"coal_ore", true, false, 3.0f};
    m_blocks[13] = {"iron_ore", true, false, 3.0f};
    m_blocks[14] = {"gold_ore", true, false, 3.0f};
    m_blocks[15] = {"diamond_ore", true, false, 5.0f};
    m_blocks[16] = {"redstone_ore", true, false, 3.0f};
    m_blocks[17] = {"glass", true, true, 0.3f};
    m_blocks[18] = {"brick", true, false, 2.0f};
    m_blocks[19] = {"bookshelf", true, false, 1.5f};
    m_blocks[20] = {"crafting_table", true, false, 2.5f};
    m_blocks[21] = {"furnace", true, false, 3.5f};
    m_blocks[22] = {"torch", false, true, 0.0f};
    m_blocks[23] = {"tnt", true, false, 0.0f};
    m_blocks[24] = {"obsidian", true, false, 50.0f};
    m_blocks[25] = {"snow", true, false, 0.2f};
    m_blocks[26] = {"ice", true, true, 0.5f};
    m_blocks[27] = {"clay", true, false, 0.6f};
    m_blocks[28] = {"sponge", true, false, 0.6f};
    m_blocks[29] = {"mossy_cobblestone", true, false, 2.0f};
    m_blocks[30] = {"wool_white", true, false, 0.8f};
}

const BlockDefinition& BlockRegistry::get(BlockId id) const
{
    const size_t index = static_cast<size_t>(id);
    if (index >= m_blocks.size()) {
        return m_blocks[0];
    }
    return m_blocks[index];
}

}
