package com.apexropehero.game;

import android.app.ActivityManager;
import android.app.ApplicationExitInfo;
import android.content.Context;
import android.content.Intent;
import android.os.Build;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.PrintWriter;
import java.io.StringWriter;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Date;
import java.util.List;
import java.util.Locale;

public final class CrashReporter {
    public static final String EXTRA_REPORT = "ropium_crash_report";
    private static final String BOOT_FLAG_FILE = "boot_in_progress.flag";
    private static final String LAST_EXIT_TS_FILE = "last_seen_exit_ts.txt";
    private static final String JAVA_CRASH_FILE = "last_java_crash.txt";
    private static final String RUST_CRASH_FILE = "last_rust_panic.txt";

    private CrashReporter() {}

    public static File getJavaCrashFile(Context ctx) {
        return new File(ctx.getFilesDir(), JAVA_CRASH_FILE);
    }

    public static File getRustCrashFile(Context ctx) {
        return new File(ctx.getFilesDir(), RUST_CRASH_FILE);
    }

    private static File getBootFlagFile(Context ctx) {
        return new File(ctx.getFilesDir(), BOOT_FLAG_FILE);
    }

    private static File getLastExitTsFile(Context ctx) {
        return new File(ctx.getFilesDir(), LAST_EXIT_TS_FILE);
    }

    public static void setBootInProgress(Context ctx, boolean inProgress) {
        File flag = getBootFlagFile(ctx);
        if (inProgress) {
            writeFile(flag, String.valueOf(System.currentTimeMillis()));
        } else {
            deleteQuietly(flag);
        }
    }

    public static boolean isBootInProgress(Context ctx) {
        return getBootFlagFile(ctx).exists();
    }

    public static void saveJavaCrash(Context ctx, String source, Throwable t) {
        StringWriter sw = new StringWriter();
        PrintWriter pw = new PrintWriter(sw);
        pw.println("Source: " + source);
        pw.println("Time: " + formatTime(System.currentTimeMillis()));
        if (t != null) {
            t.printStackTrace(pw);
        }
        pw.flush();
        writeFile(getJavaCrashFile(ctx), sw.toString());
    }

    public static boolean hasUnacknowledgedCrash(Context ctx) {
        if (getJavaCrashFile(ctx).exists() || getRustCrashFile(ctx).exists()) {
            return true;
        }
        if (isBootInProgress(ctx)) {
            return true;
        }
        return findLatestNewCrashExit(ctx) != null;
    }

    public static void markCrashAcknowledged(Context ctx) {
        deleteQuietly(getJavaCrashFile(ctx));
        deleteQuietly(getRustCrashFile(ctx));
        deleteQuietly(getBootFlagFile(ctx));
        long latestTs = getLatestExitTimestamp(ctx);
        if (latestTs > 0) {
            writeFile(getLastExitTsFile(ctx), String.valueOf(latestTs));
        }
    }

    public static void launchCrashActivity(Context ctx, String report) {
        Intent intent = new Intent(ctx, CrashReportActivity.class);
        intent.putExtra(EXTRA_REPORT, report);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        ctx.startActivity(intent);
    }

    public static String buildFullCrashReport(Context ctx, String immediateError) {
        StringBuilder sb = new StringBuilder(8192);
        sb.append("=== ROPIUM CRASH REPORT ===\n");
        sb.append("Captured: ").append(formatTime(System.currentTimeMillis())).append("\n");
        sb.append("Device: ").append(Build.MANUFACTURER).append(" ").append(Build.MODEL)
                .append(" (").append(Build.DEVICE).append(")\n");
        sb.append("Android: ").append(Build.VERSION.RELEASE)
                .append(" (SDK ").append(Build.VERSION.SDK_INT).append(")\n");
        sb.append("ABIs: ").append(Arrays.toString(Build.SUPPORTED_ABIS)).append("\n\n");

        if (immediateError != null && !immediateError.isEmpty()) {
            sb.append("--- IMMEDIATE EXCEPTION ---\n");
            sb.append(immediateError).append("\n\n");
        }

        String savedJava = readFile(getJavaCrashFile(ctx));
        if (!savedJava.isEmpty()) {
            sb.append("--- SAVED JAVA / JNI CRASH ---\n");
            sb.append(savedJava).append("\n\n");
        }

        String savedRust = readFile(getRustCrashFile(ctx));
        if (!savedRust.isEmpty()) {
            sb.append("--- SAVED RUST PANIC ---\n");
            sb.append(savedRust).append("\n\n");
        }

        String exitInfo = collectNativeExitInfo(ctx);
        if (!exitInfo.isEmpty()) {
            sb.append("--- ANDROID EXIT / NATIVE CRASH INFO ---\n");
            sb.append(exitInfo).append("\n\n");
        }

        sb.append("--- LOGCAT: RustStdoutStderr AndroidRuntime DEBUG libc ---\n");
        String filtered = runLogcat(new String[]{
                "logcat", "-d", "-v", "threadtime", "-t", "350",
                "-s", "RustStdoutStderr", "AndroidRuntime", "DEBUG", "libc"
        });
        sb.append(filtered.isEmpty() ? "(no matching logcat lines captured)\n" : filtered).append("\n");

        String errors = runLogcat(new String[]{
                "logcat", "-d", "-v", "threadtime", "-t", "80", "*:E"
        });
        if (!errors.isEmpty()) {
            sb.append("\n--- RECENT ERROR LINES (*:E) ---\n");
            sb.append(errors).append("\n");
        }

        return sb.toString();
    }

    private static long readLastSeenExitTs(Context ctx) {
        String raw = readFile(getLastExitTsFile(ctx));
        if (raw.isEmpty()) return 0L;
        try {
            return Long.parseLong(raw.trim());
        } catch (NumberFormatException ignored) {
            return 0L;
        }
    }

    private static ApplicationExitInfo findLatestNewCrashExit(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return null;
        }
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return null;
            long lastSeen = readLastSeenExitTs(ctx);
            List<ApplicationExitInfo> reasons =
                    am.getHistoricalProcessExitReasons(ctx.getPackageName(), 0, 8);
            for (ApplicationExitInfo info : reasons) {
                if (info.getTimestamp() <= lastSeen) continue;
                String proc = info.getProcessName();
                if (proc != null && proc.endsWith(":crash_reporter")) continue;
                int r = info.getReason();
                if (r == ApplicationExitInfo.REASON_CRASH
                        || r == ApplicationExitInfo.REASON_CRASH_NATIVE
                        || r == ApplicationExitInfo.REASON_ANR
                        || r == ApplicationExitInfo.REASON_SIGNALED) {
                    return info;
                }
            }
        } catch (Throwable ignored) {
        }
        return null;
    }

    private static long getLatestExitTimestamp(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return 0L;
        }
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return 0L;
            List<ApplicationExitInfo> reasons =
                    am.getHistoricalProcessExitReasons(ctx.getPackageName(), 0, 5);
            long maxTs = 0L;
            for (ApplicationExitInfo info : reasons) {
                if (info.getTimestamp() > maxTs) {
                    maxTs = info.getTimestamp();
                }
            }
            return maxTs;
        } catch (Throwable ignored) {
            return 0L;
        }
    }

    private static String collectNativeExitInfo(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            return "";
        }
        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am == null) return "";
            List<ApplicationExitInfo> reasons =
                    am.getHistoricalProcessExitReasons(ctx.getPackageName(), 0, 5);
            for (ApplicationExitInfo info : reasons) {
                String proc = info.getProcessName();
                if (proc != null && proc.endsWith(":crash_reporter")) continue;
                int r = info.getReason();
                if (r == ApplicationExitInfo.REASON_CRASH
                        || r == ApplicationExitInfo.REASON_CRASH_NATIVE
                        || r == ApplicationExitInfo.REASON_ANR
                        || r == ApplicationExitInfo.REASON_SIGNALED) {
                    StringBuilder sb = new StringBuilder();
                    sb.append("Process: ").append(proc).append("\n");
                    sb.append("Time: ").append(formatTime(info.getTimestamp())).append("\n");
                    sb.append("Reason: ").append(reasonToString(r))
                            .append(" (status=").append(info.getStatus()).append(")\n");
                    if (info.getDescription() != null) {
                        sb.append("Description: ").append(info.getDescription()).append("\n");
                    }
                    try (InputStream trace = info.getTraceInputStream()) {
                        if (trace != null) {
                            String traceText = readStreamLimited(trace, 12000);
                            if (!traceText.isEmpty()) {
                                sb.append("Trace:\n").append(traceText).append("\n");
                            }
                        }
                    } catch (Throwable ignored) {
                    }
                    return sb.toString();
                }
            }
        } catch (Throwable t) {
            return "Unable to read ApplicationExitInfo: " + t.getMessage();
        }
        return "";
    }

    private static String reasonToString(int reason) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            if (reason == ApplicationExitInfo.REASON_CRASH) return "REASON_CRASH (Java)";
            if (reason == ApplicationExitInfo.REASON_CRASH_NATIVE) return "REASON_CRASH_NATIVE (SIGSEGV/SIGABRT)";
            if (reason == ApplicationExitInfo.REASON_ANR) return "REASON_ANR";
            if (reason == ApplicationExitInfo.REASON_SIGNALED) return "REASON_SIGNALED";
        }
        return "REASON_" + reason;
    }

    private static String runLogcat(String[] cmd) {
        Process process = null;
        try {
            process = new ProcessBuilder(cmd).redirectErrorStream(true).start();
            String output = readStreamLimited(process.getInputStream(), 24000);
            process.waitFor();
            return output;
        } catch (Throwable t) {
            return "logcat failed: " + t.getMessage();
        } finally {
            if (process != null) {
                process.destroy();
            }
        }
    }

    private static String readStreamLimited(InputStream is, int maxChars) {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader reader = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                if (sb.length() + line.length() + 1 > maxChars) {
                    sb.append("... [truncated]\n");
                    break;
                }
                sb.append(line).append('\n');
            }
        } catch (Throwable ignored) {
        }
        return sb.toString();
    }

    private static void writeFile(File file, String content) {
        try (FileOutputStream fos = new FileOutputStream(file)) {
            fos.write(content.getBytes(StandardCharsets.UTF_8));
            fos.flush();
        } catch (Throwable ignored) {
        }
    }

    private static String readFile(File file) {
        if (!file.exists()) return "";
        try (FileInputStream fis = new FileInputStream(file)) {
            return readStreamLimited(fis, 12000).trim();
        } catch (Throwable ignored) {
            return "";
        }
    }

    private static void deleteQuietly(File file) {
        try {
            if (file.exists()) {
                //noinspection ResultOfMethodCallIgnored
                file.delete();
            }
        } catch (Throwable ignored) {
        }
    }

    private static String formatTime(long millis) {
        return new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date(millis));
    }
}
