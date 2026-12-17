package com.apexropehero.game;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import androidx.appcompat.app.AppCompatActivity;

public class CrashReportActivity extends AppCompatActivity {
    private TextView logView;
    private String currentReport = "";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        String extra = getIntent() != null ? getIntent().getStringExtra(CrashReporter.EXTRA_REPORT) : null;
        if (extra != null && !extra.isEmpty()) {
            currentReport = extra;
        } else {
            currentReport = CrashReporter.buildFullCrashReport(this, null);
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#060B14"));
        int pad = dp(14);
        root.setPadding(pad, dp(28), pad, pad);

        TextView title = new TextView(this);
        title.setText("ROPIUM // CRASH DIAGNOSTIC LOGS");
        title.setTextColor(Color.parseColor("#FB7185"));
        title.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        title.setTextSize(TypedValue.COMPLEX_UNIT_SP, 16);
        root.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Captured: RustStdoutStderr · AndroidRuntime · DEBUG · libc");
        subtitle.setTextColor(Color.parseColor("#34D399"));
        subtitle.setTypeface(Typeface.MONOSPACE);
        subtitle.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        subtitle.setPadding(0, dp(4), 0, dp(10));
        root.addView(subtitle);

        // Action button bar
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        LinearLayout.LayoutParams barLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT
        );
        barLp.bottomMargin = dp(10);
        bar.setLayoutParams(barLp);

        Button copyBtn = makeButton("COPY LOGS", "#10B981", "#052E16");
        copyBtn.setOnClickListener(v -> copyLogsToClipboard());

        Button retryBtn = makeButton("RETRY GAME", "#F59E0B", "#1C1917");
        retryBtn.setOnClickListener(v -> {
            CrashReporter.markCrashAcknowledged(this);
            Intent retry = new Intent(this, BootActivity.class);
            retry.putExtra(BootActivity.EXTRA_FORCE_LAUNCH, true);
            retry.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
            startActivity(retry);
            finish();
        });

        Button closeBtn = makeButton("CLOSE", "#334155", "#F8FAFC");
        closeBtn.setOnClickListener(v -> {
            CrashReporter.markCrashAcknowledged(this);
            finishAffinity();
        });

        bar.addView(copyBtn, weightedBtnParams(dp(6)));
        bar.addView(retryBtn, weightedBtnParams(dp(6)));
        bar.addView(closeBtn, weightedBtnParams(0));
        root.addView(bar);

        // Scrollable, selectable log container
        ScrollView scroll = new ScrollView(this);
        scroll.setBackgroundColor(Color.parseColor("#0B1324"));
        scroll.setPadding(dp(10), dp(10), dp(10), dp(10));
        LinearLayout.LayoutParams scrollLp = new LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                0,
                1f
        );
        scroll.setLayoutParams(scrollLp);

        logView = new TextView(this);
        logView.setText(currentReport);
        logView.setTextColor(Color.parseColor("#E2E8F0"));
        logView.setTypeface(Typeface.MONOSPACE);
        logView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 11);
        logView.setTextIsSelectable(true);
        scroll.addView(logView);

        root.addView(scroll);
        setContentView(root);
    }

    private void copyLogsToClipboard() {
        try {
            ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
            if (cm != null) {
                cm.setPrimaryClip(ClipData.newPlainText("ROPIUM Crash Logs", currentReport));
                Toast.makeText(this, "Crash logs copied to clipboard", Toast.LENGTH_SHORT).show();
            }
        } catch (Throwable t) {
            Toast.makeText(this, "Copy failed: " + t.getMessage(), Toast.LENGTH_SHORT).show();
        }
    }

    private Button makeButton(String label, String bgHex, String fgHex) {
        Button btn = new Button(this);
        btn.setText(label);
        btn.setBackgroundColor(Color.parseColor(bgHex));
        btn.setTextColor(Color.parseColor(fgHex));
        btn.setTypeface(Typeface.MONOSPACE, Typeface.BOLD);
        btn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        btn.setAllCaps(true);
        return btn;
    }

    private LinearLayout.LayoutParams weightedBtnParams(int rightMargin) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(
                0,
                dp(44),
                1f
        );
        lp.rightMargin = rightMargin;
        return lp;
    }

    private int dp(int value) {
        return Math.round(
                TypedValue.applyDimension(
                        TypedValue.COMPLEX_UNIT_DIP,
                        value,
                        getResources().getDisplayMetrics()
                )
        );
    }
}
