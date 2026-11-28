#pragma once

#include "../core/math.hpp"

#include <game-activity/GameActivity.h>

#include <unordered_map>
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
    void handle_motion(
        const GameActivityMotionEvent& event,
        int screen_width,
        int screen_height
    );
    TouchFrame consume();

private:
    std::mutex m_mutex;
    TouchFrame m_state;
    std::unordered_map<int32_t, core::Vec3> m_pointer_positions;
};

}
