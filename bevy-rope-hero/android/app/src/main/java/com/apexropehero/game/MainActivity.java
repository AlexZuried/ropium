package com.apexropehero.game;

import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.system.Os;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;

import com.google.androidgamesdk.GameActivity;

public class MainActivity extends GameActivity {
    private final Handler bootHandler = new Handler(Looper.getMainLooper());
    private final Runnable markBootHealthy = () -> CrashReporter.setBootInProgress(MainActivity.this, false);

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Ensure ROPIUM_CRASH_FILE and native libraries are prepared even if launched directly via adb
        try {
            Os.setenv(
                    "ROPIUM_CRASH_FILE",
                    CrashReporter.getRustCrashFile(this).getAbsolutePath(),
                    true
            );
            System.loadLibrary("c++_shared");
            System.loadLibrary("apex_rope_hero");
        } catch (Throwable ignored) {
            // BootActivity handles and reports library load errors cleanly; if launched directly,
            // RopiumApp's UncaughtExceptionHandler will catch and open CrashReportActivity.
        }

        super.onCreate(savedInstanceState);

        // If the game stays alive for 5 seconds, startup succeeded cleanly.
        bootHandler.postDelayed(markBootHealthy, 5000L);

        try {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                WindowManager.LayoutParams lp = getWindow().getAttributes();
                lp.layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
                getWindow().setAttributes(lp);
            }
            enableImmersiveFullscreen();
        } catch (Throwable ignored) {
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        enableImmersiveFullscreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enableImmersiveFullscreen();
        }
    }

    @Override
    protected void onDestroy() {
        bootHandler.removeCallbacks(markBootHealthy);
        if (isFinishing()) {
            CrashReporter.setBootInProgress(this, false);
        }
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void enableImmersiveFullscreen() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                getWindow().setDecorFitsSystemWindows(false);
                WindowInsetsController controller = getWindow().getInsetsController();
                if (controller != null) {
                    controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                    controller.setSystemBarsBehavior(
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    );
                }
            } else {
                View decor = getWindow().getDecorView();
                decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_FULLSCREEN
                );
            }
        } catch (Throwable ignored) {
        }
    }
}
