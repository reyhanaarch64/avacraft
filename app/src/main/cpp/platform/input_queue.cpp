#include "input_queue.hpp"

#include <android/input.h>
#include <algorithm>

namespace avacraft::platform {

void InputQueue::handle_motion(AInputEvent* event, int screen_width, int screen_height)
{
    if (AInputEvent_getType(event) != AINPUT_EVENT_TYPE_MOTION) {
        return;
    }
    const int32_t action = AMotionEvent_getAction(event);
    const int32_t action_mask = action & AMOTION_EVENT_ACTION_MASK;

    if (action_mask == AMOTION_EVENT_ACTION_UP ||
        action_mask == AMOTION_EVENT_ACTION_POINTER_UP) {
        std::lock_guard<std::mutex> lock(m_mutex);
        m_state.mine = false;
        m_state.place = false;
        m_state.move_x = 0.0f;
        m_state.move_y = 0.0f;
        m_state.look_x = 0.0f;
        m_state.look_y = 0.0f;
        return;
    }

    const size_t pointer_count = static_cast<size_t>(AMotionEvent_getPointerCount(event));
    TouchFrame frame;
    for (size_t index = 0; index < pointer_count; ++index) {
        const float x = AMotionEvent_getX(event, static_cast<size_t>(index));
        const float y = AMotionEvent_getY(event, static_cast<size_t>(index));
        if (x < screen_width * 0.5f) {
            frame.move_x = std::clamp((x - screen_width * 0.20f) / (screen_width * 0.12f), -1.0f, 1.0f);
            frame.move_y = std::clamp((screen_height * 0.72f - y) / (screen_height * 0.12f), -1.0f, 1.0f);
        } else {
            const float delta_x = AMotionEvent_getAxisValue(event, AMOTION_EVENT_AXIS_X, index);
            const float delta_y = AMotionEvent_getAxisValue(event, AMOTION_EVENT_AXIS_Y, index);
            frame.look_x = (delta_x - screen_width * 0.70f) * 0.004f;
            frame.look_y = (delta_y - screen_height * 0.50f) * 0.004f;
            if (x > screen_width * 0.82f && y > screen_height * 0.70f) {
                frame.jump = true;
            } else if (action_mask == AMOTION_EVENT_ACTION_DOWN ||
                       action_mask == AMOTION_EVENT_ACTION_POINTER_DOWN) {
                frame.place = true;
            } else {
                frame.mine = true;
            }
        }
    }

    std::lock_guard<std::mutex> lock(m_mutex);
    m_state.move_x = frame.move_x;
    m_state.move_y = frame.move_y;
    m_state.look_x = frame.look_x;
    m_state.look_y = frame.look_y;
    m_state.jump = frame.jump;
    m_state.mine = frame.mine;
    m_state.place = frame.place;
}

TouchFrame InputQueue::consume()
{
    std::lock_guard<std::mutex> lock(m_mutex);
    const TouchFrame result = m_state;
    m_state.look_x = 0.0f;
    m_state.look_y = 0.0f;
    m_state.place = false;
    return result;
}

}
