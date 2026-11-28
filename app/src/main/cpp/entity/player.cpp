#include "player.hpp"

#include <algorithm>
#include <cmath>

namespace avacraft::entity {

void Player::respawn(avacraft::world::World& world)
{
    const int ground = world.highest_block(8, 8);
    m_position = {8.5f, static_cast<float>(ground + 3), 8.5f};
    m_velocity = {};
    m_yaw = 0.0f;
    m_pitch = 0.0f;
    m_grounded = false;
    m_hotbar[0] = {avacraft::world::BlockId::grass, 64};
    m_hotbar[1] = {avacraft::world::BlockId::dirt, 64};
    m_hotbar[2] = {avacraft::world::BlockId::stone, 64};
    m_hotbar[3] = {avacraft::world::BlockId::oak_planks, 64};
    m_hotbar[4] = {avacraft::world::BlockId::glass, 64};
    m_hotbar[5] = {avacraft::world::BlockId::oak_log, 64};
    m_hotbar[6] = {avacraft::world::BlockId::brick, 64};
    m_hotbar[7] = {avacraft::world::BlockId::torch, 64};
    m_hotbar[8] = {avacraft::world::BlockId::tnt, 64};
}

bool Player::collides(avacraft::world::World& world, const core::Aabb& box) const
{
    const int min_x = static_cast<int>(std::floor(box.min.x));
    const int max_x = static_cast<int>(std::floor(box.max.x));
    const int min_y = static_cast<int>(std::floor(box.min.y));
    const int max_y = static_cast<int>(std::floor(box.max.y));
    const int min_z = static_cast<int>(std::floor(box.min.z));
    const int max_z = static_cast<int>(std::floor(box.max.z));

    for (int y = min_y; y <= max_y; ++y) {
        for (int z = min_z; z <= max_z; ++z) {
            for (int x = min_x; x <= max_x; ++x) {
                const avacraft::world::BlockId id = world.get_block(x, y, z);
                if (id != avacraft::world::BlockId::air &&
                    id != avacraft::world::BlockId::water &&
                    id != avacraft::world::BlockId::oak_leaves &&
                    avacraft::world::BlockRegistry::instance().get(id).solid) {
                    return true;
                }
            }
        }
    }
    return false;
}

void Player::update(avacraft::world::World& world, float delta_seconds,
    float move_x, float move_y, float look_x, float look_y, bool jump)
{
    m_yaw += look_x * 1.8f;
    m_pitch = std::clamp(m_pitch - look_y * 1.8f, -1.55f, 1.55f);

    const float sin_yaw = std::sin(m_yaw);
    const float cos_yaw = std::cos(m_yaw);
    const core::Vec3 forward{-sin_yaw, 0.0f, -cos_yaw};
    const core::Vec3 right{cos_yaw, 0.0f, -sin_yaw};
    const core::Vec3 movement = forward * move_y + right * move_x;

    m_velocity.x = movement.x * 5.6f;
    m_velocity.z = movement.z * 5.6f;
    m_velocity.y -= 20.0f * delta_seconds;
    if (jump && m_grounded) {
        m_velocity.y = 8.0f;
        m_grounded = false;
    }

    core::Aabb box;
    const core::Vec3 delta = m_velocity * delta_seconds;

    m_position.x += delta.x;
    box = {{m_position.x - 0.3f, m_position.y - 1.62f, m_position.z - 0.3f},
           {m_position.x + 0.3f, m_position.y + 0.18f, m_position.z + 0.3f}};
    if (collides(world, box)) {
        m_position.x -= delta.x;
    }

    m_position.z += delta.z;
    box = {{m_position.x - 0.3f, m_position.y - 1.62f, m_position.z - 0.3f},
           {m_position.x + 0.3f, m_position.y + 0.18f, m_position.z + 0.3f}};
    if (collides(world, box)) {
        m_position.z -= delta.z;
    }

    m_position.y += delta.y;
    box = {{m_position.x - 0.3f, m_position.y - 1.62f, m_position.z - 0.3f},
           {m_position.x + 0.3f, m_position.y + 0.18f, m_position.z + 0.3f}};
    if (collides(world, box)) {
        m_position.y -= delta.y;
        if (delta.y < 0.0f) {
            m_grounded = true;
        }
        m_velocity.y = 0.0f;
    } else {
        m_grounded = false;
    }

    if (m_position.y < -20.0f) {
        respawn(world);
    }
}

core::Vec3 Player::position() const { return m_position; }
core::Vec3 Player::velocity() const { return m_velocity; }
float Player::yaw() const { return m_yaw; }
float Player::pitch() const { return m_pitch; }
const std::array<InventorySlot, 9>& Player::hotbar() const { return m_hotbar; }
std::array<InventorySlot, 9>& Player::hotbar() { return m_hotbar; }
void Player::select_hotbar(int slot) { m_selected_hotbar = std::clamp(slot, 0, 8); }
int Player::selected_hotbar() const { return m_selected_hotbar; }

}
