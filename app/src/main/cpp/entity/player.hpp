#pragma once

#include "../core/math.hpp"
#include "../world/world.hpp"

#include <array>

namespace avacraft::entity {

struct InventorySlot {
    avacraft::world::BlockId id = avacraft::world::BlockId::air;
    int count = 0;
};

class Player {
public:
    void respawn(avacraft::world::World& world);
    void update(avacraft::world::World& world, float delta_seconds,
        float move_x, float move_y, float look_x, float look_y, bool jump);

    core::Vec3 position() const;
    core::Vec3 velocity() const;
    float yaw() const;
    float pitch() const;
    const std::array<InventorySlot, 9>& hotbar() const;
    std::array<InventorySlot, 9>& hotbar();
    void select_hotbar(int slot);
    int selected_hotbar() const;

private:
    bool collides(avacraft::world::World& world, const core::Aabb& box) const;
    core::Vec3 m_position{8.0f, 80.0f, 8.0f};
    core::Vec3 m_velocity{};
    float m_yaw = 0.0f;
    float m_pitch = 0.0f;
    bool m_grounded = false;
    int m_selected_hotbar = 0;
    std::array<InventorySlot, 9> m_hotbar;
};

}
