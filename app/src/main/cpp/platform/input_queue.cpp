#include "input_queue.hpp"

#include <android/input.h>
#include <algorithm>

namespace avacraft::platform {

void InputQueue::handle_motion(
    const GameActivityMotionEvent& event,
    int screen_width,
    int screen_height
)
{
    const int32_t action_mask = event.action & AMOTION_EVENT_ACTION_MASK;

    if (action_mask == AMOTION_EVENT_ACTION_UP ||
        action_mask == AMOTION_EVENT_ACTION_POINTER_UP) {
        std::lock_guard<std::mutex> lock(m_mutex);
        m_state.mine = false;
        m_state.place = false;
        m_state.move_x = 0.0f;
        m_state.move_y = 0.0f;
        m_state.look_x = 0.0f;
        m_state.look_y = 0.0f;
        const int32_t pointer_index =
            (event.action & AMOTION_EVENT_ACTION_POINTER_INDEX_MASK) >>
            AMOTION_EVENT_ACTION_POINTER_INDEX_SHIFT;
        if (pointer_index >= 0 &&
            static_cast<uint32_t>(pointer_index) < event.pointerCount) {
            m_pointer_positions.erase(event.pointers[pointer_index].id);
        }
        return;
    }

    const uint32_t pointer_count = event.pointerCount;
    TouchFrame frame;
    std::lock_guard<std::mutex> lock(m_mutex);
    for (uint32_t index = 0; index < pointer_count; ++index) {
        const GameActivityPointerAxes& pointer = event.pointers[index];
        const float x = pointer.rawX;
        const float y = pointer.rawY;
        if (x < screen_width * 0.5f) {
            frame.move_x = std::clamp((x - screen_width * 0.20f) / (screen_width * 0.12f), -1.0f, 1.0f);
            frame.move_y = std::clamp((screen_height * 0.72f - y) / (screen_height * 0.12f), -1.0f, 1.0f);
        } else {
            const auto previous = m_pointer_positions.find(pointer.id);
            if (action_mask == AMOTION_EVENT_ACTION_MOVE &&
                previous != m_pointer_positions.end()) {
                frame.look_x += (x - previous->second.x) * 0.004f;
                frame.look_y += (y - previous->second.y) * 0.004f;
            }
            if (x > screen_width * 0.82f && y > screen_height * 0.70f) {
                frame.jump = true;
            } else if (action_mask == AMOTION_EVENT_ACTION_DOWN ||
                       action_mask == AMOTION_EVENT_ACTION_POINTER_DOWN) {
                frame.place = true;
            } else {
                frame.mine = true;
            }
        }
        m_pointer_positions[pointer.id] = {x, y, 0.0f};
    }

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
