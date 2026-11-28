#pragma once

#include "../core/math.hpp"

#include <android/input.h>
#include <mutex>

namespace avacraft::platform {

struct TouchFrame {
    float move_x = 0.0f;
    float move_y = 0.0f;
    float look_x = 0.0f;
    float look_y = 0.0f;
    bool jump = false;
    bool mine = false;
    bool place = false;
};

class InputQueue {
public:
    void handle_motion(AInputEvent* event, int screen_width, int screen_height);
    TouchFrame consume();

private:
    std::mutex m_mutex;
    TouchFrame m_state;
};

}
