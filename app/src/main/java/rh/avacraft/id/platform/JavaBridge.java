package rh.avacraft.id.platform;

import android.view.MotionEvent;

import java.util.ArrayDeque;
import java.util.Queue;

public final class JavaBridge {
    public interface NativeCallback {
        void onNativeAudioCommand(String operation, String name, float volume);
    }

    private final Queue<AudioCommand> audioCommands = new ArrayDeque<>();
    private NativeCallback callback;

    public synchronized void setNativeCallback(NativeCallback callback) {
        this.callback = callback;
    }

    public synchronized void onNativeAudioCommand(
        String operation,
        String name,
        float volume
    ) {
        if (callback != null) {
            callback.onNativeAudioCommand(operation, name, volume);
        }
    }

    public synchronized void queueAudioCommand(
        String operation,
        String name,
        float volume
    ) {
        audioCommands.add(new AudioCommand(operation, name, volume));
    }

    public synchronized AudioCommand pollAudioCommand() {
        return audioCommands.poll();
    }

    public static final class AudioCommand {
        public final String operation;
        public final String name;
        public final float volume;

        public AudioCommand(String operation, String name, float volume) {
            this.operation = operation;
            this.name = name;
            this.volume = volume;
        }
    }
}
