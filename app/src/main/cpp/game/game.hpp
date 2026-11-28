#pragma once

#include "../entity/player.hpp"
#include "../platform/input_queue.hpp"
#include "../world/world.hpp"

namespace avacraft::game {

class Game {
public:
    Game();

    void update(float delta_seconds, const platform::TouchFrame& input,
        int screen_width, int screen_height);
    avacraft::world::World& world();
    avacraft::entity::Player& player();
    bool meshes_dirty() const;
    void clear_mesh_dirty();
    float day_time() const;

private:
    world::World m_world;
    entity::Player m_player;
    float m_mining_progress = 0.0f;
    world::BlockId m_mining_block = world::BlockId::air;
    bool m_meshes_dirty = true;
    float m_day_time = 0.25f;
};

}
