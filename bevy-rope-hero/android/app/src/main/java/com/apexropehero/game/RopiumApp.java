package com.apexropehero.game;

import android.app.Application;
import android.os.Process;

public class RopiumApp extends Application {
    @Override
    public void onCreate() {
        super.onCreate();

        // Only attach the crash interceptor on the main game process, not the :crash_reporter viewer.
        String processName = getCurrentProcessNameSafe();
        if (processName != null && processName.endsWith(":crash_reporter")) {
            return;
        }

        final Thread.UncaughtExceptionHandler defaultHandler =
                Thread.getDefaultUncaughtExceptionHandler();

        Thread.setDefaultUncaughtExceptionHandler((thread, throwable) -> {
            try {
                CrashReporter.saveJavaCrash(this, "Uncaught on thread " + thread.getName(), throwable);
                String report = CrashReporter.buildFullCrashReport(this, null);
                CrashReporter.launchCrashActivity(this, report);
            } catch (Throwable ignored) {
                if (defaultHandler != null) {
                    defaultHandler.uncaughtException(thread, throwable);
                }
            } finally {
                Process.killProcess(Process.myPid());
                System.exit(10);
            }
        });
    }

    private String getCurrentProcessNameSafe() {
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            return Application.getProcessName();
        }
        return getPackageName();
    }
}
