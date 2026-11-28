#include "native_error.hpp"

#include <jni.h>

#include <android/log.h>
#include <csignal>
#include <cstring>
#include <fcntl.h>
#include <limits.h>
#include <unistd.h>

namespace {

constexpr const char* k_tag = "AVACRAFT";
constexpr size_t k_log_path_size = PATH_MAX;

JavaVM* g_java_vm = nullptr;
jclass g_bridge_class = nullptr;
jmethodID g_native_error_method = nullptr;
char g_log_path[k_log_path_size]{};
constexpr int k_fatal_signals[] = {SIGABRT, SIGBUS, SIGFPE, SIGILL, SIGSEGV};
struct sigaction g_previous_handlers[sizeof(k_fatal_signals) / sizeof(k_fatal_signals[0])]{};

void write_fatal_signal(int signal_number)
{
    const int file = open(g_log_path, O_WRONLY | O_CREAT | O_APPEND, 0600);
    if (file < 0) {
        return;
    }

    constexpr char prefix[] = "\n[fatal native signal ";
    (void)write(file, prefix, sizeof(prefix) - 1);
    char digits[12];
    size_t count = 0;
    unsigned int value = static_cast<unsigned int>(signal_number);
    do {
        digits[count++] = static_cast<char>('0' + value % 10U);
        value /= 10U;
    } while (value > 0U && count < sizeof(digits));
    while (count > 0) {
        const char digit = digits[--count];
        (void)write(file, &digit, 1);
    }
    constexpr char suffix[] = "]\n";
    (void)write(file, suffix, sizeof(suffix) - 1);
    (void)close(file);
}

void fatal_signal_handler(int signal_number, siginfo_t*, void*)
{
    write_fatal_signal(signal_number);
    for (size_t index = 0;
         index < sizeof(k_fatal_signals) / sizeof(k_fatal_signals[0]);
         ++index) {
        if (k_fatal_signals[index] == signal_number) {
            (void)sigaction(signal_number, &g_previous_handlers[index], nullptr);
            break;
        }
    }

    (void)raise(signal_number);
    _exit(128 + signal_number);
}

bool register_crash_handlers()
{
    struct sigaction action{};
    action.sa_sigaction = fatal_signal_handler;
    action.sa_flags = SA_SIGINFO;
    sigemptyset(&action.sa_mask);

    for (size_t index = 0;
         index < sizeof(k_fatal_signals) / sizeof(k_fatal_signals[0]);
         ++index) {
        if (sigaction(k_fatal_signals[index], &action, &g_previous_handlers[index]) != 0) {
            return false;
        }
    }
    return true;
}

}

extern "C" JNIEXPORT jint JNICALL JNI_OnLoad(JavaVM* vm, void*)
{
    g_java_vm = vm;
    JNIEnv* env = nullptr;
    if (vm->GetEnv(reinterpret_cast<void**>(&env), JNI_VERSION_1_6) != JNI_OK ||
        env == nullptr) {
        return JNI_ERR;
    }

    jclass local_class = env->FindClass(
        "rh/avacraft/id/platform/NativeErrorBridge");
    if (local_class == nullptr) {
        return JNI_ERR;
    }
    g_bridge_class = static_cast<jclass>(env->NewGlobalRef(local_class));
    env->DeleteLocalRef(local_class);
    if (g_bridge_class == nullptr) {
        return JNI_ERR;
    }

    g_native_error_method = env->GetStaticMethodID(
        g_bridge_class,
        "onNativeError",
        "(Ljava/lang/String;)V");
    if (g_native_error_method == nullptr) {
        return JNI_ERR;
    }
    return JNI_VERSION_1_6;
}

extern "C" JNIEXPORT void JNICALL
Java_rh_avacraft_id_platform_NativeErrorBridge_nativeInstallCrashHandler(
    JNIEnv* env,
    jclass,
    jstring path)
{
    if (path == nullptr) {
        return;
    }
    const char* chars = env->GetStringUTFChars(path, nullptr);
    if (chars == nullptr) {
        return;
    }
    const size_t path_length = std::strlen(chars);
    if (path_length >= k_log_path_size) {
        env->ReleaseStringUTFChars(path, chars);
        return;
    }
    std::memcpy(g_log_path, chars, path_length + 1);
    env->ReleaseStringUTFChars(path, chars);

    if (!register_crash_handlers()) {
        __android_log_print(ANDROID_LOG_ERROR, k_tag, "failed to install native crash handlers");
    }
}

namespace avacraft::platform {

void report_native_error(const char* message)
{
    if (message == nullptr) {
        return;
    }

    __android_log_print(ANDROID_LOG_ERROR, k_tag, "%s", message);
    if (g_java_vm == nullptr || g_bridge_class == nullptr ||
        g_native_error_method == nullptr) {
        return;
    }

    JNIEnv* env = nullptr;
    bool attached_here = false;
    jint result = g_java_vm->GetEnv(
        reinterpret_cast<void**>(&env),
        JNI_VERSION_1_6);
    if (result == JNI_EDETACHED) {
        if (g_java_vm->AttachCurrentThread(&env, nullptr) != JNI_OK || env == nullptr) {
            return;
        }
        attached_here = true;
    } else if (result != JNI_OK || env == nullptr) {
        return;
    }

    jstring java_message = env->NewStringUTF(message);
    if (java_message != nullptr) {
        env->CallStaticVoidMethod(g_bridge_class, g_native_error_method, java_message);
        env->DeleteLocalRef(java_message);
        if (env->ExceptionCheck()) {
            env->ExceptionDescribe();
            env->ExceptionClear();
        }
    }
    if (attached_here) {
        g_java_vm->DetachCurrentThread();
    }
}

}
