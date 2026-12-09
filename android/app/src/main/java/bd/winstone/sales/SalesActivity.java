package bd.winstone.sales;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputFilter;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

public final class SalesActivity extends Activity {
    private static final String ORIGIN = "https://id-preview-4--431bd872-a22c-405c-864c-925ab5f46b6d.lovable.app";
    private static final int GREEN = Color.rgb(18, 76, 64);
    private LinearLayout body;
    private EditText command;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        ScrollView scroll = new ScrollView(this);
        scroll.setFillViewport(true);
        scroll.setOnApplyWindowInsetsListener((view, insets) -> {
            if (android.os.Build.VERSION.SDK_INT >= 35) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            }
            return insets;
        });
        body = new LinearLayout(this);
        body.setOrientation(LinearLayout.VERTICAL);
        body.setPadding(dp(20), dp(24), dp(20), dp(20));
        body.setFocusableInTouchMode(true);
        scroll.addView(body);
        setContentView(scroll);

        heading("Winstone Sales", 30);
        action(SalesCommand.TODAY.label, true, () -> open(SalesCommand.TODAY));
        action(SalesCommand.LEADS.label, false, () -> open(SalesCommand.LEADS));
        action(SalesCommand.CALLS.label, false, () -> open(SalesCommand.CALLS));
        action(SalesCommand.INTELLIGENCE.label, false, () -> open(SalesCommand.INTELLIGENCE));

        heading("কমান্ড লিখুন", 19);
        command = new EditText(this);
        command.setSingleLine(true);
        command.setHint("যেমন: কল লগ খুলুন");
        command.setContentDescription("বাংলা বা ইংরেজি কমান্ড");
        command.setFilters(new InputFilter[]{new InputFilter.LengthFilter(180)});
        command.setMinHeight(dp(48));
        body.addView(command);
        action("কমান্ড দেখুন", false, this::review);
        command.setImeOptions(android.view.inputmethod.EditorInfo.IME_ACTION_GO);
        command.setOnEditorActionListener((v, id, event) -> {
            if (id != android.view.inputmethod.EditorInfo.IME_ACTION_GO) return false;
            review();
            return true;
        });

        action("আরও অপশন", false, () -> new AlertDialog.Builder(this)
            .setItems(new String[]{"কমান্ডের উদাহরণ", "কমান্ড সেন্টার"}, (dialog, which) -> {
                if (which == 1) open(SalesCommand.MANAGEMENT);
                else examples();
            }).show());
        if (state != null) command.setText(state.getString("draft", ""));
        else if (Intent.ACTION_SEND.equals(getIntent().getAction()) &&
                "text/plain".equals(getIntent().getType())) {
            CharSequence shared = getIntent().getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (shared != null && shared.length() <= 180) {
                command.setText(shared.toString());
                review();
            } else examples();
        }
    }

    private void heading(String text, int size) {
        TextView title = new TextView(this);
        title.setText(text);
        title.setTextSize(size);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        title.setTextColor(GREEN);
        title.setPadding(0, dp(10), 0, dp(8));
        body.addView(title);
    }

    private void action(String label, boolean primary, Runnable handler) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setTextSize(17);
        button.setMinHeight(dp(56));
        button.setBackgroundTintList(ColorStateList.valueOf(primary ? GREEN : Color.rgb(229, 237, 231)));
        button.setTextColor(primary ? Color.WHITE : GREEN);
        button.setOnClickListener(view -> handler.run());
        body.addView(button, new LinearLayout.LayoutParams(-1, -2));
    }

    private void review() {
        SalesCommand target = SalesCommand.parse(command.getText().toString());
        if (target == null) {
            command.setError("কমান্ড মেলেনি। একটি উদাহরণ বেছে নিন।");
            examples();
            return;
        }
        new AlertDialog.Builder(this).setTitle(target.label)
            .setMessage("Winstone ওয়ার্কস্পেসে এই পেজ খুলবেন?")
            .setNegativeButton("বাতিল", null)
            .setPositiveButton("খুলুন", (dialog, which) -> open(target)).show();
    }

    private void examples() {
        SalesCommand[] items = SalesCommand.values();
        String[] labels = new String[items.length];
        for (int i = 0; i < items.length; i++) labels[i] = items[i].label;
        new AlertDialog.Builder(this).setTitle("কমান্ড বেছে নিন")
            .setItems(labels, (dialog, which) -> {
                command.setText(labels[which]);
                review();
            }).setNegativeButton("বাতিল", null).show();
    }

    private void open(SalesCommand target) {
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(ORIGIN + target.path))
                    .addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException e) {
            new AlertDialog.Builder(this).setMessage("ওয়ার্কস্পেস খুলতে একটি ওয়েব ব্রাউজার প্রয়োজন।")
                    .setPositiveButton(android.R.string.ok, null).show();
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putString("draft", command.getText().toString());
    }

    private int dp(int units) {
        return Math.round(units * getResources().getDisplayMetrics().density);
    }
}
