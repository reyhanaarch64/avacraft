package rh.avacraft.id;

import android.os.Bundle;
import android.view.View;

import com.google.androidgamesdk.GameActivity;
import rh.avacraft.id.platform.JavaBridge;

public final class MainActivity extends GameActivity {
    private final JavaBridge javaBridge = new JavaBridge();

    static {
        System.loadLibrary("avacraft_native");
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        );
    }
}
