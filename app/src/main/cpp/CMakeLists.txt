cmake_minimum_required(VERSION 3.22)
project(avacraft_native LANGUAGES C CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

add_library(android_app_glue STATIC
    ${ANDROID_NDK}/sources/android/native_app_glue/android_native_app_glue.c
)

target_include_directories(android_app_glue PUBLIC
    ${ANDROID_NDK}/sources/android/native_app_glue
)

add_library(avacraft_native SHARED
    native_app.cpp
    core/math.cpp
    world/block_registry.cpp
    world/chunk.cpp
    world/world.cpp
    render/mesh.cpp
    render/renderer.cpp
    entity/player.cpp
    game/game.cpp
    platform/input_queue.cpp
    platform/java_bridge.cpp
)

target_include_directories(avacraft_native PRIVATE
    ${CMAKE_CURRENT_SOURCE_DIR}
)

target_compile_options(avacraft_native PRIVATE
    -Wall
    -Wextra
    -Wpedantic
    -Werror
)

target_link_libraries(avacraft_native
    PRIVATE
    android_app_glue
    android
    EGL
    GLESv3
    log
)
