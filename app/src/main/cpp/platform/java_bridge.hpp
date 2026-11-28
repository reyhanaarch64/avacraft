#pragma once

#include <jni.h>

#include <mutex>
#include <string>
#include <vector>

namespace avacraft::platform {

enum class AudioCommandType : uint8_t {
    play,
    stop,
    set_volume
};

struct AudioCommand {
    AudioCommandType type;
    std::string name;
    float volume = 1.0f;
};

class JavaBridge {
public:
    static JavaBridge& instance();

    void set_java_vm(JavaVM* vm);
    void set_java_object(jobject object);
    void enqueue_audio(const AudioCommand& command);
    void post_pending_audio_commands();

private:
    JavaBridge() = default;
    JavaVM* m_vm = nullptr;
    jobject m_object = nullptr;
    jmethodID m_audio_method = nullptr;
    std::mutex m_mutex;
    std::vector<AudioCommand> m_commands;
};

}
