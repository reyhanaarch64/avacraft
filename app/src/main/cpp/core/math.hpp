#pragma once

#include <cmath>
#include <cstdint>

namespace avacraft::core {

struct Vec3 {
    float x = 0.0f;
    float y = 0.0f;
    float z = 0.0f;

    constexpr Vec3() = default;
    constexpr Vec3(float x_value, float y_value, float z_value)
        : x(x_value), y(y_value), z(z_value) {}

    Vec3 operator+(const Vec3& other) const {
        return {x + other.x, y + other.y, z + other.z};
    }
    Vec3 operator-(const Vec3& other) const {
        return {x - other.x, y - other.y, z - other.z};
    }
    Vec3 operator*(float scalar) const {
        return {x * scalar, y * scalar, z * scalar};
    }
    Vec3& operator+=(const Vec3& other) {
        x += other.x;
        y += other.y;
        z += other.z;
        return *this;
    }
};

inline float length(const Vec3& value) {
    return std::sqrt(value.x * value.x + value.y * value.y + value.z * value.z);
}

inline Vec3 normalize(const Vec3& value) {
    const float magnitude = length(value);
    if (magnitude <= 0.0001f) {
        return {};
    }
    return value * (1.0f / magnitude);
}

struct Aabb {
    Vec3 min;
    Vec3 max;
};

struct Ray {
    Vec3 origin;
    Vec3 direction;
};

using BlockId = uint8_t;

}
