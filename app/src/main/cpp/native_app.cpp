#include <game-activity/native_app_glue/android_native_app_glue.h>

#include <EGL/egl.h>
#include <EGL/eglext.h>
#include <GLES3/gl3.h>
#include <android/log.h>

#include "game/game.hpp"
#include "platform/input_queue.hpp"
#include "platform/native_error.hpp"
#include "render/renderer.hpp"

#include <exception>
#include <memory>
#include <time.h>

namespace {

constexpr const char* k_tag = "AVACRAFT";

struct AppState {
    std::unique_ptr<avacraft::game::Game> game;
    std::unique_ptr<avacraft::render::Renderer> renderer;
    avacraft::platform::InputQueue input;
    EGLDisplay display = EGL_NO_DISPLAY;
    EGLSurface surface = EGL_NO_SURFACE;
    EGLContext context = EGL_NO_CONTEXT;
};

bool create_egl(AppState& state, android_app* app)
{
    state.display = eglGetDisplay(EGL_DEFAULT_DISPLAY);
    if (state.display == EGL_NO_DISPLAY) {
        avacraft::platform::report_native_error("eglGetDisplay failed");
        return false;
    }
    EGLint major = 0;
    EGLint minor = 0;
    if (!eglInitialize(state.display, &major, &minor)) {
        avacraft::platform::report_native_error("eglInitialize failed");
        return false;
    }

    const EGLint attributes[] = {
        EGL_RENDERABLE_TYPE, EGL_OPENGL_ES3_BIT_KHR,
        EGL_SURFACE_TYPE, EGL_WINDOW_BIT,
        EGL_RED_SIZE, 8,
        EGL_GREEN_SIZE, 8,
        EGL_BLUE_SIZE, 8,
        EGL_ALPHA_SIZE, 8,
        EGL_DEPTH_SIZE, 24,
        EGL_NONE
    };
    EGLConfig config = nullptr;
    EGLint config_count = 0;
    if (!eglChooseConfig(state.display, attributes, &config, 1, &config_count) ||
        config_count == 0) {
        avacraft::platform::report_native_error("eglChooseConfig failed");
        return false;
    }

    const EGLint context_attributes[] = {
        EGL_CONTEXT_CLIENT_VERSION, 3,
        EGL_NONE
    };
    state.context = eglCreateContext(
        state.display, config, EGL_NO_CONTEXT, context_attributes);
    if (state.context == EGL_NO_CONTEXT) {
        avacraft::platform::report_native_error("eglCreateContext failed");
        return false;
    }

    state.surface = eglCreateWindowSurface(
        state.display, config, app->window, nullptr);
    if (state.surface == EGL_NO_SURFACE) {
        avacraft::platform::report_native_error("eglCreateWindowSurface failed");
        return false;
    }
    if (!eglMakeCurrent(state.display, state.surface, state.surface, state.context)) {
        avacraft::platform::report_native_error("eglMakeCurrent failed");
        return false;
    }

    glEnable(GL_DEPTH_TEST);
    glEnable(GL_CULL_FACE);
    glCullFace(GL_BACK);

    state.renderer->initialize();
    state.renderer->rebuild_dirty_chunks(state.game->world());
    state.game->clear_mesh_dirty();

    const int width = ANativeWindow_getWidth(app->window);
    const int height = ANativeWindow_getHeight(app->window);
    state.renderer->resize(width, height);
    __android_log_print(
        ANDROID_LOG_INFO,
        k_tag,
        "OpenGL ES 3.0 ready at %dx%d",
        width,
        height);
    return true;
}

void destroy_egl(AppState& state)
{
    if (state.display != EGL_NO_DISPLAY) {
        if (state.renderer != nullptr) {
            state.renderer->release_gl_resources();
        }
        eglMakeCurrent(
            state.display,
            EGL_NO_SURFACE,
            EGL_NO_SURFACE,
            EGL_NO_CONTEXT);
        if (state.surface != EGL_NO_SURFACE) {
            eglDestroySurface(state.display, state.surface);
        }
        if (state.context != EGL_NO_CONTEXT) {
            eglDestroyContext(state.display, state.context);
        }
        eglTerminate(state.display);
    }
    state.surface = EGL_NO_SURFACE;
    state.context = EGL_NO_CONTEXT;
    state.display = EGL_NO_DISPLAY;
}

void handle_app_command(android_app* app, int32_t command)
{
    auto* state = static_cast<AppState*>(app->userData);
    switch (command) {
        case APP_CMD_INIT_WINDOW:
            if (app->window != nullptr && state != nullptr) {
                try {
                    create_egl(*state, app);
                } catch (const std::exception& error) {
                    avacraft::platform::report_native_error(error.what());
                } catch (...) {
                    avacraft::platform::report_native_error(
                        "unknown error while initializing OpenGL ES window");
                }
            }
            break;
        case APP_CMD_TERM_WINDOW:
            if (state != nullptr) {
                destroy_egl(*state);
            }
            break;
        case APP_CMD_WINDOW_RESIZED:
            if (app->window != nullptr && state != nullptr &&
                state->renderer != nullptr) {
                state->renderer->resize(
                    ANativeWindow_getWidth(app->window),
                    ANativeWindow_getHeight(app->window));
            }
            break;
        default:
            break;
    }
}

}

extern "C" void android_main(android_app* app)
{
    AppState state;
    try {
        state.game = std::make_unique<avacraft::game::Game>();
        state.renderer = std::make_unique<avacraft::render::Renderer>();
        app->userData = &state;
        app->onAppCmd = handle_app_command;

        timespec previous{};
        clock_gettime(CLOCK_MONOTONIC, &previous);
        while (!app->destroyRequested) {
            android_poll_source* source = nullptr;
            int events = 0;
            const int result = ALooper_pollOnce(
                0,
                nullptr,
                &events,
                reinterpret_cast<void**>(&source));
            if (result == ALOOPER_POLL_ERROR) {
                __android_log_print(ANDROID_LOG_ERROR, k_tag, "ALooper_pollOnce failed");
            }
            if (source != nullptr) {
                source->process(app, source);
            }

            android_input_buffer* input_buffer = android_app_swap_input_buffers(app);
            if (input_buffer != nullptr) {
                const int width = app->window != nullptr ?
                    ANativeWindow_getWidth(app->window) : 1;
                const int height = app->window != nullptr ?
                    ANativeWindow_getHeight(app->window) : 1;
                for (uint64_t index = 0;
                     index < input_buffer->motionEventsCount;
                     ++index) {
                    state.input.handle_motion(
                        input_buffer->motionEvents[index],
                        width,
                        height);
                }
                android_app_clear_motion_events(input_buffer);
                android_app_clear_key_events(input_buffer);
            }

            timespec now{};
            clock_gettime(CLOCK_MONOTONIC, &now);
            const float delta_seconds = static_cast<float>(
                static_cast<double>(now.tv_sec - previous.tv_sec) +
                static_cast<double>(now.tv_nsec - previous.tv_nsec) / 1000000000.0);
            previous = now;

            const float clamped_delta = delta_seconds > 0.05f ? 0.05f :
                (delta_seconds > 0.0f ? delta_seconds : 0.016f);
            const avacraft::platform::TouchFrame input = state.input.consume();
            const int width = app->window != nullptr ?
                ANativeWindow_getWidth(app->window) : 1;
            const int height = app->window != nullptr ?
                ANativeWindow_getHeight(app->window) : 1;
            state.game->update(clamped_delta, input, width, height);

            if (state.surface != EGL_NO_SURFACE && state.game->meshes_dirty()) {
                state.renderer->rebuild_dirty_chunks(state.game->world());
                state.game->clear_mesh_dirty();
            }
            if (state.surface != EGL_NO_SURFACE) {
                state.renderer->draw(state.game->world(), state.game->player());
                eglSwapBuffers(state.display, state.surface);
            }

            timespec sleep_time{};
            sleep_time.tv_nsec = 16 * 1000000;
            nanosleep(&sleep_time, nullptr);
        }

        destroy_egl(state);
        app->userData = nullptr;
    } catch (const std::exception& error) {
        destroy_egl(state);
        app->userData = nullptr;
        avacraft::platform::report_native_error(error.what());
    } catch (...) {
        destroy_egl(state);
        app->userData = nullptr;
        avacraft::platform::report_native_error("unknown native exception");
    }
}
