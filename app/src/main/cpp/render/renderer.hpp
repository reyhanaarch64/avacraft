#pragma once

#include "../core/math.hpp"
#include "../entity/player.hpp"
#include "../world/world.hpp"
#include "mesh.hpp"

#include <unordered_map>
#include <utility>
#include <vector>

namespace avacraft::render {

struct ChunkMeshKeyHash {
    size_t operator()(const std::pair<int, int>& key) const {
        return static_cast<size_t>(
            static_cast<uint64_t>(static_cast<uint32_t>(key.first)) * 0x9e3779b1ULL ^
            static_cast<uint64_t>(static_cast<uint32_t>(key.second)) * 0x85ebca6bULL);
    }
};

class Renderer {
public:
    Renderer();
    ~Renderer();

    Renderer(const Renderer&) = delete;
    Renderer& operator=(const Renderer&) = delete;

    void initialize();
    void release_gl_resources();
    void resize(int width, int height);
    void rebuild_dirty_chunks(avacraft::world::World& world);
    void draw(avacraft::world::World& world,
        const avacraft::entity::Player& player);

private:
    int m_width = 1;
    int m_height = 1;
    uint32_t m_program = 0;
    int m_view_location = -1;
    int m_projection_location = -1;
    std::unordered_map<
        std::pair<int, int>,
        MeshBuilder,
        ChunkMeshKeyHash
    > m_meshes;

    void create_program();
};

}
