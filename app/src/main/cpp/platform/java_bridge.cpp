#include "java_bridge.hpp"

#include <android/log.h>

namespace avacraft::platform {

JavaBridge& JavaBridge::instance()
{
    static JavaBridge bridge;
    return bridge;
}

void JavaBridge::set_java_vm(JavaVM* vm)
{
    m_vm = vm;
}

void JavaBridge::set_java_object(jobject object)
{
    m_object = object;
}

void JavaBridge::enqueue_audio(const AudioCommand& command)
{
    std::lock_guard<std::mutex> lock(m_mutex);
    m_commands.push_back(command);
}

void JavaBridge::post_pending_audio_commands()
{
    std::vector<AudioCommand> commands;
    {
        std::lock_guard<std::mutex> lock(m_mutex);
        commands.swap(m_commands);
    }
    if (m_vm == nullptr || m_object == nullptr || commands.empty()) {
        return;
    }

    JNIEnv* env = nullptr;
    const jint attach_result = m_vm->AttachCurrentThread(&env, nullptr);
    if (attach_result != JNI_OK || env == nullptr) {
        return;
    }

    jclass java_bridge_class = env->GetObjectClass(m_object);
    if (m_audio_method == nullptr) {
        m_audio_method = env->GetMethodID(
            java_bridge_class,
            "onNativeAudioCommand",
            "(Ljava/lang/String;Ljava/lang/String;F)V"
        );
    }

    for (const AudioCommand& command : commands) {
        const char* operation = "stop";
        if (command.type == AudioCommandType::play) {
            operation = "play";
        } else if (command.type == AudioCommandType::set_volume) {
            operation = "set_volume";
        }
        jstring operation_string = env->NewStringUTF(operation);
        jstring name_string = env->NewStringUTF(command.name.c_str());
        env->CallVoidMethod(
            m_object,
            m_audio_method,
            operation_string,
            name_string,
            command.volume
        );
        env->DeleteLocalRef(operation_string);
        env->DeleteLocalRef(name_string);
    }

    env->DeleteLocalRef(java_bridge_class);
    m_vm->DetachCurrentThread();
}

}
