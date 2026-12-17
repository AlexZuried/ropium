package com.apexropehero.game;

import android.content.Intent;
import android.os.Bundle;
import android.system.Os;

import androidx.appcompat.app.AppCompatActivity;

import java.io.PrintWriter;
import java.io.StringWriter;

public class BootActivity extends AppCompatActivity {
    public static final String EXTRA_FORCE_LAUNCH = "ropium_force_launch";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        boolean forceLaunch = getIntent() != null && getIntent().getBooleanExtra(EXTRA_FORCE_LAUNCH, false);
        if (forceLaunch) {
            CrashReporter.markCrashAcknowledged(this);
        } else if (CrashReporter.hasUnacknowledgedCrash(this)) {
            String report = CrashReporter.buildFullCrashReport(this, null);
            CrashReporter.launchCrashActivity(this, report);
            finish();
            return;
        }

        // Provide exact writable path for Rust's Android panic hook (zero JNI required).
        try {
            Os.setenv(
                    "ROPIUM_CRASH_FILE",
                    CrashReporter.getRustCrashFile(this).getAbsolutePath(),
                    true
            );
        } catch (Throwable ignored) {
        }

        // Pre-load native libraries inside try/catch so UnsatisfiedLinkError shows full crash logs
        // instead of silently crashing GameActivity on startup.
        try {
            System.loadLibrary("c++_shared");
            System.loadLibrary("apex_rope_hero");
        } catch (Throwable t) {
            CrashReporter.saveJavaCrash(this, "System.loadLibrary", t);
            StringWriter sw = new StringWriter();
            t.printStackTrace(new PrintWriter(sw));
            String report = CrashReporter.buildFullCrashReport(this, sw.toString());
            CrashReporter.launchCrashActivity(this, report);
            finish();
            return;
        }

        // Mark boot in progress; MainActivity clears this once the game runs stably for 5 seconds.
        CrashReporter.setBootInProgress(this, true);

        Intent gameIntent = new Intent(this, MainActivity.class);
        startActivity(gameIntent);
        overridePendingTransition(0, 0);
        finish();
    }
}
