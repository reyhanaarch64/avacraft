package rh.avacraft.id.platform;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.Gravity;
import android.view.animation.OvershootInterpolator;
import android.widget.LinearLayout;
import android.widget.TextView;

public final class SplashActivity extends Activity {
    private final Handler handler = new Handler(Looper.getMainLooper());

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        NativeErrorBridge.registerActivity(this);
        NativeErrorBridge.installJavaCrashLogger(this);

        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.BLACK);

        TextView title = new TextView(this);
        title.setText("AVACRAFT");
        title.setTextColor(Color.WHITE);
        title.setTextSize(40.0f);
        title.setLetterSpacing(0.18f);
        title.setTypeface(Typeface.create("sans-serif-black", Typeface.NORMAL));
        title.setGravity(Gravity.CENTER);
        title.setShadowLayer(22.0f, 0.0f, 0.0f, Color.rgb(45, 190, 255));
        title.setAlpha(0.0f);
        title.setScaleX(0.72f);
        title.setScaleY(0.72f);

        TextView subtitle = new TextView(this);
        subtitle.setText("A WORLD OF BLOCKS");
        subtitle.setTextColor(Color.rgb(130, 190, 215));
        subtitle.setTextSize(12.0f);
        subtitle.setLetterSpacing(0.28f);
        subtitle.setGravity(Gravity.CENTER);
        subtitle.setAlpha(0.0f);

        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT,
            LinearLayout.LayoutParams.WRAP_CONTENT
        );
        titleParams.bottomMargin = dp(14);
        layout.addView(title, titleParams);
        layout.addView(subtitle);
        setContentView(layout);

        title.animate()
            .alpha(1.0f)
            .scaleX(1.0f)
            .scaleY(1.0f)
            .setDuration(900)
            .setInterpolator(new OvershootInterpolator(0.8f))
            .withEndAction(() -> subtitle.animate()
                .alpha(1.0f)
                .setDuration(500)
                .withEndAction(() -> handler.postDelayed(this::launchGame, 650))
                .start())
            .start();
    }

    @Override
    protected void onDestroy() {
        handler.removeCallbacksAndMessages(null);
        super.onDestroy();
    }

    private void launchGame() {
        if (isFinishing()) {
            return;
        }
        try {
            System.loadLibrary("avacraft_native");
            NativeErrorBridge.installNativeCrashHandler();
            startActivity(new Intent(this, rh.avacraft.id.MainActivity.class));
            finish();
        } catch (LinkageError | RuntimeException error) {
            NativeErrorBridge.reportJavaError(this, "gagal memuat native engine", error);
        }
    }

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
