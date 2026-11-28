#include "game.hpp"

#include <algorithm>
#include <cstddef>
#include <cmath>

namespace avacraft::game {

Game::Game()
{
    const size_t old_chunk_count = m_world.chunks().size();
    m_world.update_streaming(m_player.position());
    if (m_world.chunks().size() != old_chunk_count) {
        m_meshes_dirty = true;
    }
    m_player.respawn(m_world);
}

void Game::update(float delta_seconds, const platform::TouchFrame& input,
    int screen_width, int screen_height)
{
    (void)screen_width;
    (void)screen_height;

    m_day_time += delta_seconds / 600.0f;
    if (m_day_time >= 1.0f) {
        m_day_time -= 1.0f;
    }

    m_player.update(
        m_world,
        delta_seconds,
        input.move_x,
        input.move_y,
        input.look_x,
        input.look_y,
        input.jump
    );
    const size_t old_chunk_count = m_world.chunks().size();
    m_world.update_streaming(m_player.position());
    if (m_world.chunks().size() != old_chunk_count) {
        m_meshes_dirty = true;
    }

    const float yaw = m_player.yaw();
    const float pitch = m_player.pitch();
    const core::Vec3 direction{
        std::sin(yaw) * std::cos(pitch),
        std::sin(pitch),
        std::cos(yaw) * std::cos(pitch)
    };
    core::Ray ray{m_player.position(), direction};
    core::Vec3 hit;
    core::Vec3 adjacent;
    bool hit_found = false;
    m_world.raycast(ray, 5.0f, hit, adjacent, hit_found);

    if (hit_found && input.mine) {
        const world::BlockId id = m_world.get_block(
            static_cast<int>(std::floor(hit.x)),
            static_cast<int>(std::floor(hit.y)),
            static_cast<int>(std::floor(hit.z)));
        if (id != m_mining_block) {
            m_mining_block = id;
            m_mining_progress = 0.0f;
        }
        const float hardness = world::BlockRegistry::instance().get(id).hardness;
        m_mining_progress += hardness >= 0.0f ? delta_seconds / std::max(0.15f, hardness) : 0.0f;
        if (m_mining_progress >= 1.0f && hardness >= 0.0f) {
            m_world.set_block(
                static_cast<int>(std::floor(hit.x)),
                static_cast<int>(std::floor(hit.y)),
                static_cast<int>(std::floor(hit.z)),
                world::BlockId::air);
            m_mining_progress = 0.0f;
            m_mining_block = world::BlockId::air;
            m_meshes_dirty = true;

            for (entity::InventorySlot& slot : m_player.hotbar()) {
                if (slot.id == id) {
                    ++slot.count;
                    break;
                }
            }
        }
    } else if (!input.mine) {
        m_mining_progress = 0.0f;
        m_mining_block = world::BlockId::air;
    }

    if (hit_found && input.place) {
        const int x = static_cast<int>(std::floor(adjacent.x));
        const int y = static_cast<int>(std::floor(adjacent.y));
        const int z = static_cast<int>(std::floor(adjacent.z));
        const int player_x = static_cast<int>(std::floor(m_player.position().x));
        const int player_y = static_cast<int>(std::floor(m_player.position().y));
        const int player_z = static_cast<int>(std::floor(m_player.position().z));
        const bool player_occupies =
            x == player_x && z == player_z &&
            y >= player_y - 2 && y <= player_y;
        entity::InventorySlot& selected = m_player.hotbar()[m_player.selected_hotbar()];
        if (!player_occupies &&
            m_world.get_block(x, y, z) == world::BlockId::air &&
            selected.count > 0) {
            m_world.set_block(x, y, z, selected.id);
            --selected.count;
            m_meshes_dirty = true;
        }
    }
}

world::World& Game::world() { return m_world; }
entity::Player& Game::player() { return m_player; }
bool Game::meshes_dirty() const { return m_meshes_dirty; }
void Game::clear_mesh_dirty() { m_meshes_dirty = false; }
float Game::day_time() const { return m_day_time; }

}
