#include "mesh.hpp"

#include <GLES3/gl3.h>
#include <utility>

namespace avacraft::render {
namespace {

void add_vertex(std::vector<float>& vertices,
    float x, float y, float z,
    float nx, float ny, float nz,
    float r, float g, float b)
{
    vertices.insert(vertices.end(), {x, y, z, nx, ny, nz, r, g, b});
}

void add_face(std::vector<float>& vertices,
    avacraft::world::BlockId id,
    int x, int y, int z, int face)
{
    float r = 0.50f;
    float g = 0.50f;
    float b = 0.50f;
    switch (id) {
        case avacraft::world::BlockId::grass:
            r = face == 1 ? 0.30f : 0.22f;
            g = face == 1 ? 0.75f : 0.55f;
            b = face == 1 ? 0.20f : 0.14f;
            break;
        case avacraft::world::BlockId::dirt:
            r = 0.48f; g = 0.32f; b = 0.20f; break;
        case avacraft::world::BlockId::stone:
            r = 0.48f; g = 0.50f; b = 0.52f; break;
        case avacraft::world::BlockId::sand:
            r = 0.82f; g = 0.75f; b = 0.55f; break;
        case avacraft::world::BlockId::oak_log:
            r = 0.42f; g = 0.28f; b = 0.12f; break;
        case avacraft::world::BlockId::oak_leaves:
            r = 0.18f; g = 0.52f; b = 0.16f; break;
        case avacraft::world::BlockId::oak_planks:
            r = 0.62f; g = 0.43f; b = 0.20f; break;
        case avacraft::world::BlockId::bedrock:
            r = 0.20f; g = 0.20f; b = 0.20f; break;
        case avacraft::world::BlockId::water:
            r = 0.16f; g = 0.42f; b = 0.78f; break;
        case avacraft::world::BlockId::coal_ore:
            r = 0.30f; g = 0.30f; b = 0.32f; break;
        case avacraft::world::BlockId::diamond_ore:
            r = 0.25f; g = 0.78f; b = 0.82f; break;
        case avacraft::world::BlockId::glass:
            r = 0.75f; g = 0.88f; b = 0.92f; break;
        default:
            break;
    }

    const float fx = static_cast<float>(x);
    const float fy = static_cast<float>(y);
    const float fz = static_cast<float>(z);
    switch (face) {
        case 0:
            add_vertex(vertices, fx, fy, fz, -1,0,0,r,g,b);
            add_vertex(vertices, fx, fy+1, fz, -1,0,0,r,g,b);
            add_vertex(vertices, fx, fy+1, fz+1, -1,0,0,r,g,b);
            add_vertex(vertices, fx, fy, fz, -1,0,0,r,g,b);
            add_vertex(vertices, fx, fy+1, fz+1, -1,0,0,r,g,b);
            add_vertex(vertices, fx, fy, fz+1, -1,0,0,r,g,b);
            break;
        case 1:
            add_vertex(vertices, fx+1, fy, fz+1, 1,0,0,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz+1, 1,0,0,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz, 1,0,0,r,g,b);
            add_vertex(vertices, fx+1, fy, fz+1, 1,0,0,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz, 1,0,0,r,g,b);
            add_vertex(vertices, fx+1, fy, fz, 1,0,0,r,g,b);
            break;
        case 2:
            add_vertex(vertices, fx, fy, fz, 0,-1,0,r,g,b);
            add_vertex(vertices, fx+1, fy, fz, 0,-1,0,r,g,b);
            add_vertex(vertices, fx+1, fy, fz+1, 0,-1,0,r,g,b);
            add_vertex(vertices, fx, fy, fz, 0,-1,0,r,g,b);
            add_vertex(vertices, fx+1, fy, fz+1, 0,-1,0,r,g,b);
            add_vertex(vertices, fx, fy, fz+1, 0,-1,0,r,g,b);
            break;
        case 3:
            add_vertex(vertices, fx, fy+1, fz+1, 0,1,0,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz+1, 0,1,0,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz, 0,1,0,r,g,b);
            add_vertex(vertices, fx, fy+1, fz+1, 0,1,0,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz, 0,1,0,r,g,b);
            add_vertex(vertices, fx, fy+1, fz, 0,1,0,r,g,b);
            break;
        case 4:
            add_vertex(vertices, fx, fy, fz, 0,0,-1,r,g,b);
            add_vertex(vertices, fx, fy+1, fz, 0,0,-1,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz, 0,0,-1,r,g,b);
            add_vertex(vertices, fx, fy, fz, 0,0,-1,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz, 0,0,-1,r,g,b);
            add_vertex(vertices, fx+1, fy, fz, 0,0,-1,r,g,b);
            break;
        case 5:
            add_vertex(vertices, fx+1, fy, fz+1, 0,0,1,r,g,b);
            add_vertex(vertices, fx+1, fy+1, fz+1, 0,0,1,r,g,b);
            add_vertex(vertices, fx, fy+1, fz+1, 0,0,1,r,g,b);
            add_vertex(vertices, fx+1, fy, fz+1, 0,0,1,r,g,b);
            add_vertex(vertices, fx, fy+1, fz+1, 0,0,1,r,g,b);
            add_vertex(vertices, fx, fy, fz+1, 0,0,1,r,g,b);
            break;
    }
}

bool visible_neighbor(avacraft::world::BlockId neighbor)
{
    if (neighbor == avacraft::world::BlockId::air) {
        return true;
    }
    const auto& def = avacraft::world::BlockRegistry::instance().get(neighbor);
    return def.transparent;
}

}



MeshBuilder::~MeshBuilder()
{
    if (m_mesh.gl_vertex_array != 0) {
        glDeleteVertexArrays(1, &m_mesh.gl_vertex_array);
    }
    if (m_mesh.gl_buffer != 0) {
        glDeleteBuffers(1, &m_mesh.gl_buffer);
    }
}

MeshBuilder::MeshBuilder(MeshBuilder&& other) noexcept
    : m_mesh(std::move(other.m_mesh))
{
    other.m_mesh.gl_buffer = 0;
    other.m_mesh.gl_vertex_array = 0;
}

MeshBuilder& MeshBuilder::operator=(MeshBuilder&& other) noexcept
{
    if (this != &other) {
        if (m_mesh.gl_vertex_array != 0) {
            glDeleteVertexArrays(1, &m_mesh.gl_vertex_array);
        }
        if (m_mesh.gl_buffer != 0) {
            glDeleteBuffers(1, &m_mesh.gl_buffer);
        }
        m_mesh = std::move(other.m_mesh);
        other.m_mesh.gl_buffer = 0;
        other.m_mesh.gl_vertex_array = 0;
    }
    return *this;
}

void MeshBuilder::rebuild(avacraft::world::World& world, int chunk_x, int chunk_z)
{
    m_mesh.vertices.clear();
    for (int y = 0; y < avacraft::world::k_chunk_height; ++y) {
        for (int z = 0; z < avacraft::world::k_chunk_size_z; ++z) {
            for (int x = 0; x < avacraft::world::k_chunk_size_x; ++x) {
                const int world_x = chunk_x * avacraft::world::k_chunk_size_x + x;
                const int world_z = chunk_z * avacraft::world::k_chunk_size_z + z;
                const avacraft::world::BlockId id = world.get_block(world_x, y, world_z);
                if (id == avacraft::world::BlockId::air) {
                    continue;
                }
                if (visible_neighbor(world.get_block(world_x-1,y,world_z)))
                    add_face(m_mesh.vertices, id, world_x, y, world_z, 0);
                if (visible_neighbor(world.get_block(world_x+1,y,world_z)))
                    add_face(m_mesh.vertices, id, world_x, y, world_z, 1);
                if (visible_neighbor(world.get_block(world_x,y-1,world_z)))
                    add_face(m_mesh.vertices, id, world_x, y, world_z, 2);
                if (visible_neighbor(world.get_block(world_x,y+1,world_z)))
                    add_face(m_mesh.vertices, id, world_x, y, world_z, 3);
                if (visible_neighbor(world.get_block(world_x,y,world_z-1)))
                    add_face(m_mesh.vertices, id, world_x, y, world_z, 4);
                if (visible_neighbor(world.get_block(world_x,y,world_z+1)))
                    add_face(m_mesh.vertices, id, world_x, y, world_z, 5);
            }
        }
    }

    if (m_mesh.gl_vertex_array == 0) {
        glGenVertexArrays(1, &m_mesh.gl_vertex_array);
    }
    if (m_mesh.gl_buffer == 0) {
        glGenBuffers(1, &m_mesh.gl_buffer);
    }
    glBindVertexArray(m_mesh.gl_vertex_array);
    glBindBuffer(GL_ARRAY_BUFFER, m_mesh.gl_buffer);
    glBufferData(GL_ARRAY_BUFFER,
        static_cast<GLsizeiptr>(m_mesh.vertices.size() * sizeof(float)),
        m_mesh.vertices.data(), GL_DYNAMIC_DRAW);
    glEnableVertexAttribArray(0);
    glVertexAttribPointer(0, 3, GL_FLOAT, GL_FALSE, 9 * sizeof(float), nullptr);
    glEnableVertexAttribArray(1);
    glVertexAttribPointer(1, 3, GL_FLOAT, GL_FALSE, 9 * sizeof(float),
        reinterpret_cast<void*>(3 * sizeof(float)));
    glEnableVertexAttribArray(2);
    glVertexAttribPointer(2, 3, GL_FLOAT, GL_FALSE, 9 * sizeof(float),
        reinterpret_cast<void*>(6 * sizeof(float)));
    glBindVertexArray(0);
}

Mesh& MeshBuilder::mesh()
{
    return m_mesh;
}

}
