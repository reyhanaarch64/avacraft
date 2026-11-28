#pragma once

#include "../world/world.hpp"

#include <cstdint>
#include <vector>

namespace avacraft::render {

struct Mesh {
    std::vector<float> vertices;
    uint32_t gl_buffer = 0;
    uint32_t gl_vertex_array = 0;
};

class MeshBuilder {
public:
    MeshBuilder() = default;
    ~MeshBuilder();
    MeshBuilder(const MeshBuilder&) = delete;
    MeshBuilder& operator=(const MeshBuilder&) = delete;
    MeshBuilder(MeshBuilder&& other) noexcept;
    MeshBuilder& operator=(MeshBuilder&& other) noexcept;

    void rebuild(avacraft::world::World& world, int chunk_x, int chunk_z);
    Mesh& mesh();

private:
    Mesh m_mesh;
};

}
