package rh.avacraft.id;

import android.os.Bundle;
import android.view.View;

import com.google.androidgamesdk.GameActivity;
import rh.avacraft.id.platform.NativeErrorBridge;

public final class MainActivity extends GameActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        try {
            super.onCreate(savedInstanceState);
        } catch (RuntimeException | LinkageError error) {
            NativeErrorBridge.reportJavaError(this, "native engine startup failed", error);
            finish();
            return;
        }
        NativeErrorBridge.registerActivity(this);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_FULLSCREEN
                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        );
    }
}
