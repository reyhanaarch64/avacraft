package rh.avacraft.id.platform;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.util.Log;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.lang.ref.WeakReference;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public final class NativeErrorBridge {
    private static final String TAG = "AVACRAFT";
    private static volatile WeakReference<Activity> currentActivity =
        new WeakReference<>(null);
    private static volatile File logFile;
    private static boolean crashLoggerInstalled;

    private NativeErrorBridge() {}

    public static synchronized void installJavaCrashLogger(Activity activity) {
        logFile = resolveLogFile(activity);
        if (crashLoggerInstalled) {
            return;
        }
        crashLoggerInstalled = true;
        Thread.UncaughtExceptionHandler previous =
            Thread.getDefaultUncaughtExceptionHandler();
        Thread.setDefaultUncaughtExceptionHandler((thread, error) -> {
            appendLog("java uncaught exception on " + thread.getName(), error);
            if (previous != null) {
                previous.uncaughtException(thread, error);
            }
        });
    }

    public static void registerActivity(Activity activity) {
        currentActivity = new WeakReference<>(activity);
        if (logFile == null) {
            logFile = resolveLogFile(activity);
        }
    }

    public static void installNativeCrashHandler() {
        File destination = logFile;
        if (destination != null) {
            nativeInstallCrashHandler(destination.getAbsolutePath());
        }
    }

    public static void reportJavaError(Activity activity, String message, Throwable error) {
        appendLog(message, error);
        showError(activity, message + "\n\n" + Log.getStackTraceString(error));
    }

    public static void onNativeError(String message) {
        appendLog("native error", message);
        Activity activity = currentActivity.get();
        if (activity != null) {
            showError(activity, message);
        }
    }

    private static void showError(Activity activity, String message) {
        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) {
                return;
            }
            new AlertDialog.Builder(activity)
                .setTitle("AVACRAFT error")
                .setMessage(message)
                .setPositiveButton("ok", null)
                .show();
        });
    }

    private static File resolveLogFile(Context context) {
        File[] mediaDirectories = context.getExternalMediaDirs();
        for (File directory : mediaDirectories) {
            if (directory != null && (directory.isDirectory() || directory.mkdirs())) {
                return new File(directory, "logs.txt");
            }
        }
        return new File(context.getFilesDir(), "logs.txt");
    }

    private static void appendLog(String title, Throwable error) {
        appendLog(title, Log.getStackTraceString(error));
    }

    private static synchronized void appendLog(String title, String detail) {
        File destination = logFile;
        if (destination == null) {
            return;
        }
        String timestamp = new SimpleDateFormat(
            "yyyy-MM-dd HH:mm:ss.SSS",
            Locale.US
        ).format(new Date());
        String entry = "\n[" + timestamp + "] " + title + "\n" + detail + "\n";
        try (FileOutputStream stream = new FileOutputStream(destination, true)) {
            stream.write(entry.getBytes(StandardCharsets.UTF_8));
            stream.flush();
        } catch (IOException error) {
            Log.e(TAG, "could not append to " + destination, error);
        }
    }

    private static native void nativeInstallCrashHandler(String path);
}
