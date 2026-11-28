#include "renderer.hpp"

#include <GLES3/gl3.h>

#include <cmath>
#include <cstring>
#include <vector>

namespace avacraft::render {
namespace {

void multiply(float out[16], const float left[16], const float right[16])
{
    for (int column = 0; column < 4; ++column) {
        for (int row = 0; row < 4; ++row) {
            float value = 0.0f;
            for (int k = 0; k < 4; ++k) {
                value += left[k * 4 + row] * right[column * 4 + k];
            }
            out[column * 4 + row] = value;
        }
    }
}

void identity(float matrix[16])
{
    std::memset(matrix, 0, sizeof(float) * 16);
    matrix[0] = 1.0f;
    matrix[5] = 1.0f;
    matrix[10] = 1.0f;
    matrix[15] = 1.0f;
}

void perspective(float matrix[16], float fov_radians, float aspect, float near_plane, float far_plane)
{
    std::memset(matrix, 0, sizeof(float) * 16);
    const float tangent = 1.0f / std::tan(fov_radians * 0.5f);
    matrix[0] = tangent / aspect;
    matrix[5] = tangent;
    matrix[10] = (far_plane + near_plane) / (near_plane - far_plane);
    matrix[11] = -1.0f;
    matrix[14] = (2.0f * far_plane * near_plane) / (near_plane - far_plane);
}

void look_at(float matrix[16],
    const avacraft::core::Vec3& eye,
    const avacraft::core::Vec3& target,
    const avacraft::core::Vec3& up)
{
    const avacraft::core::Vec3 z = avacraft::core::normalize(eye - target);
    const avacraft::core::Vec3 x = avacraft::core::normalize(
        avacraft::core::Vec3(up.z * z.y - up.y * z.z,
                            up.x * z.z - up.z * z.x,
                            up.y * z.x - up.x * z.y));
    const avacraft::core::Vec3 y{x.y * z.z - x.z * z.y,
                                 x.z * z.x - x.x * z.z,
                                 x.x * z.y - x.y * z.x};
    identity(matrix);
    matrix[0] = x.x; matrix[4] = x.y; matrix[8] = x.z;
    matrix[1] = y.x; matrix[5] = y.y; matrix[9] = y.z;
    matrix[2] = z.x; matrix[6] = z.y; matrix[10] = z.z;
    matrix[12] = -(x.x * eye.x + x.y * eye.y + x.z * eye.z);
    matrix[13] = -(y.x * eye.x + y.y * eye.y + y.z * eye.z);
    matrix[14] = -(z.x * eye.x + z.y * eye.y + z.z * eye.z);
}

uint32_t compile_shader(uint32_t type, const char* source)
{
    const uint32_t shader = glCreateShader(type);
    glShaderSource(shader, 1, &source, nullptr);
    glCompileShader(shader);
    GLint compiled = 0;
    glGetShaderiv(shader, GL_COMPILE_STATUS, &compiled);
    if (compiled == 0) {
        glDeleteShader(shader);
        return 0;
    }
    return shader;
}

}

Renderer::Renderer()
{
    create_program();
}

Renderer::~Renderer()
{
    if (m_program != 0) {
        glDeleteProgram(m_program);
    }
}

void Renderer::create_program()
{
    const char* vertex_shader_source = R"(
        precision highp float;
        layout(location=0) in vec3 a_position;
        layout(location=1) in vec3 a_normal;
        layout(location=2) in vec3 a_color;
        uniform mat4 u_view;
        uniform mat4 u_projection;
        out vec3 v_color;
        out vec3 v_normal;
        void main() {
            gl_Position = u_projection * u_view * vec4(a_position, 1.0);
            v_normal = a_normal;
            v_color = a_color;
        }
    )";
    const char* fragment_shader_source = R"(
        precision mediump float;
        in vec3 v_color;
        in vec3 v_normal;
        out vec4 out_color;
        void main() {
            vec3 light_direction = normalize(vec3(0.35, 1.0, 0.25));
            float diffuse = max(dot(normalize(v_normal), light_direction), 0.0);
            float shade = 0.55 + diffuse * 0.45;
            out_color = vec4(v_color * shade, 1.0);
        }
    )";

    const uint32_t vertex_shader = compile_shader(GL_VERTEX_SHADER, vertex_shader_source);
    const uint32_t fragment_shader = compile_shader(GL_FRAGMENT_SHADER, fragment_shader_source);
    if (vertex_shader == 0 || fragment_shader == 0) {
        return;
    }
    m_program = glCreateProgram();
    glAttachShader(m_program, vertex_shader);
    glAttachShader(m_program, fragment_shader);
    glLinkProgram(m_program);
    glDeleteShader(vertex_shader);
    glDeleteShader(fragment_shader);
    m_view_location = glGetUniformLocation(m_program, "u_view");
    m_projection_location = glGetUniformLocation(m_program, "u_projection");
}

void Renderer::resize(int width, int height)
{
    m_width = width;
    m_height = height;
    glViewport(0, 0, width, height);
}

void Renderer::rebuild_dirty_chunks(avacraft::world::World& world)
{
    for (const auto& [coord, chunk] : world.chunks()) {
        (void)chunk;
        const std::pair<int, int> key{coord.x, coord.z};
        if (m_meshes.find(key) == m_meshes.end()) {
            m_meshes.emplace(key, MeshBuilder{});
        }
        m_meshes[key].rebuild(world, coord.x, coord.z);
    }

    std::vector<std::pair<int, int>> remove;
    for (const auto& [key, builder] : m_meshes) {
        (void)builder;
        const bool exists = world.chunks().find(
            avacraft::world::ChunkCoord{key.first, key.second}) != world.chunks().end();
        if (!exists) {
            remove.push_back(key);
        }
    }
    for (const std::pair<int, int>& key : remove) {
        m_meshes.erase(key);
    }
}

void Renderer::draw(avacraft::world::World& world,
    const avacraft::entity::Player& player)
{
    (void)world;
    glClearColor(0.42f, 0.70f, 0.95f, 1.0f);
    glClear(GL_COLOR_BUFFER_BIT | GL_DEPTH_BUFFER_BIT);
    if (m_program == 0) {
        return;
    }

    float view[16];
    float projection[16];
    identity(view);
    identity(projection);

    const core::Vec3 position = player.position();
    const float forward_x = std::sin(player.yaw()) * std::cos(player.pitch());
    const float forward_y = std::sin(player.pitch());
    const float forward_z = std::cos(player.yaw()) * std::cos(player.pitch());
    const core::Vec3 target{
        position.x - forward_x,
        position.y - forward_y,
        position.z - forward_z
    };
    look_at(view, position, target, {0.0f, 1.0f, 0.0f});
    perspective(projection,
        70.0f * 3.14159265f / 180.0f,
        static_cast<float>(m_width) / static_cast<float>(m_height),
        0.05f,
        500.0f);

    glUseProgram(m_program);
    glUniformMatrix4fv(m_view_location, 1, GL_FALSE, view);
    glUniformMatrix4fv(m_projection_location, 1, GL_FALSE, projection);

    for (auto& [key, builder] : m_meshes) {
        (void)key;
        Mesh& mesh = builder.mesh();
        if (mesh.vertices.empty() || mesh.gl_vertex_array == 0) {
            continue;
        }
        glBindVertexArray(mesh.gl_vertex_array);
        glDrawArrays(GL_TRIANGLES, 0, static_cast<GLsizei>(mesh.vertices.size() / 9));
    }
    glBindVertexArray(0);
}

}
