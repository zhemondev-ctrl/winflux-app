package bd.winstone.sales;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

/**
 * Shows WinFlux inside the app. Only pages of the WinFlux site load here; any other address is
 * handed to the phone's browser. The app keeps no credentials of its own: sign-in is the site's.
 */
public final class SalesActivity extends Activity {
    private static final String HOST = "trendflux.space";
    private static final String ORIGIN = "https://" + HOST;
    private static final String APP_MARK = " WinFluxApp/2.0";
    private static final int INK = Color.rgb(11, 39, 43);
    private static final int CREAM = Color.rgb(247, 248, 244);
    private static final int PICK_FILE = 41;

    private WebView web;
    private ProgressBar progress;
    private LinearLayout problem;
    private boolean failed;
    private ValueCallback<Uri[]> picking;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(INK);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 35) {
                android.graphics.Insets bars = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            }
            return insets;
        });

        WebView.setWebContentsDebuggingEnabled(false);
        web = new WebView(this);
        web.setBackgroundColor(CREAM);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setGeolocationEnabled(false);
        settings.setSupportMultipleWindows(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setUserAgentString(settings.getUserAgentString() + APP_MARK);
        web.setWebViewClient(new Pages());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, agent, disposition, type, length) -> outside(Uri.parse(url)));
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new FrameLayout.LayoutParams(-1, dp(3), Gravity.TOP));

        problem = problemScreen();
        problem.setVisibility(View.GONE);
        root.addView(problem, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        if (state != null && web.restoreState(state) != null) return;
        web.loadUrl(ORIGIN + SalesCommand.TODAY.path);
        if (Intent.ACTION_SEND.equals(getIntent().getAction())
                && "text/plain".equals(getIntent().getType())) {
            CharSequence shared = getIntent().getCharSequenceExtra(Intent.EXTRA_TEXT);
            if (shared != null && shared.length() <= 180) review(shared.toString());
            else examples();
        }
    }

    /** True only for pages of the WinFlux site itself, over a secure connection. */
    static boolean inApp(Uri uri) {
        return "https".equals(uri.getScheme()) && HOST.equals(uri.getHost());
    }

    private final class Pages extends WebViewClient {
        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (inApp(uri)) return false;
            if (!request.isForMainFrame()) return !"https".equals(uri.getScheme());
            outside(uri);
            return true;
        }

        @Override public void onPageStarted(WebView view, String url, Bitmap icon) {
            failed = false;
            progress.setVisibility(View.VISIBLE);
        }

        @Override public void onPageFinished(WebView view, String url) {
            progress.setVisibility(View.GONE);
            if (!failed) problem.setVisibility(View.GONE);
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            failed = true;
            problem.setVisibility(View.VISIBLE);
        }
    }

    private final class Chrome extends WebChromeClient {
        @Override public void onProgressChanged(WebView view, int value) {
            progress.setProgress(value);
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (picking != null) picking.onReceiveValue(null);
            picking = callback;
            try {
                startActivityForResult(params.createIntent(), PICK_FILE);
            } catch (ActivityNotFoundException e) {
                picking = null;
                callback.onReceiveValue(null);
            }
            return true;
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_FILE || picking == null) return;
        Uri[] chosen = null;
        if (result == RESULT_OK && data != null) {
            ClipData many = data.getClipData();
            if (many != null && many.getItemCount() > 0) {
                chosen = new Uri[many.getItemCount()];
                for (int i = 0; i < chosen.length; i++) chosen[i] = many.getItemAt(i).getUri();
            } else if (data.getData() != null) {
                chosen = new Uri[]{data.getData()};
            }
        }
        picking.onReceiveValue(chosen);
        picking = null;
    }

    /** Anything that is not a WinFlux page leaves the app: web links, phone numbers, email. */
    private void outside(Uri uri) {
        String scheme = uri.getScheme();
        if (!"https".equals(scheme) && !"tel".equals(scheme) && !"mailto".equals(scheme)) return;
        try {
            startActivity(new Intent("tel".equals(scheme) ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, uri));
        } catch (ActivityNotFoundException e) {
            new AlertDialog.Builder(this).setMessage("এই লিংক খোলার মতো কোনো অ্যাপ ফোনে নেই।")
                    .setPositiveButton(android.R.string.ok, null).show();
        }
    }

    private LinearLayout problemScreen() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(CREAM);
        box.setPadding(dp(28), dp(28), dp(28), dp(28));
        box.setClickable(true);

        TextView title = new TextView(this);
        title.setText("WinFlux খোলা যাচ্ছে না");
        title.setTextSize(22);
        title.setTypeface(Typeface.DEFAULT, Typeface.BOLD);
        title.setTextColor(INK);
        title.setGravity(Gravity.CENTER);
        box.addView(title);

        TextView note = new TextView(this);
        note.setText("ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।\nCheck your internet connection and try again.");
        note.setTextSize(15);
        note.setTextColor(0xff41554e);
        note.setGravity(Gravity.CENTER);
        note.setPadding(0, dp(10), 0, dp(20));
        box.addView(note);

        Button retry = new Button(this);
        retry.setText("আবার চেষ্টা করুন · Try again");
        retry.setAllCaps(false);
        retry.setTextSize(16);
        retry.setTextColor(Color.WHITE);
        retry.setMinHeight(dp(52));
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(INK);
        shape.setCornerRadius(dp(14));
        retry.setBackground(shape);
        retry.setPadding(dp(22), 0, dp(22), 0);
        retry.setOnClickListener(view -> {
            if (web.getUrl() == null) web.loadUrl(ORIGIN + SalesCommand.TODAY.path);
            else web.reload();
        });
        box.addView(retry, new LinearLayout.LayoutParams(-2, -2));
        return box;
    }

    private void review(String text) {
        SalesCommand target = SalesCommand.parse(text);
        if (target == null) {
            examples();
            return;
        }
        new AlertDialog.Builder(this).setTitle(target.label)
            .setMessage("WinFlux-এ এই পেজ খুলবেন?")
            .setNegativeButton("বাতিল", null)
            .setPositiveButton("খুলুন", (dialog, which) -> web.loadUrl(ORIGIN + target.path)).show();
    }

    private void examples() {
        SalesCommand[] items = SalesCommand.values();
        String[] labels = new String[items.length];
        for (int i = 0; i < items.length; i++) labels[i] = items[i].label;
        new AlertDialog.Builder(this).setTitle("কমান্ড বেছে নিন")
            .setItems(labels, (dialog, which) -> review(labels[which]))
            .setNegativeButton("বাতিল", null).show();
    }

    @Override @SuppressWarnings("deprecation") public void onBackPressed() {
        if (problem.getVisibility() != View.VISIBLE && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        web.saveState(state);
    }

    @Override protected void onDestroy() {
        if (picking != null) picking.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }

    private int dp(int units) {
        return Math.round(units * getResources().getDisplayMetrics().density);
    }
}
