package io.github.ferrarogage.ranch;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.ActivityNotFoundException;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageInstaller;
import android.net.ConnectivityManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Map;

/** Shows the built game, served from inside the app, full screen. */
public class MainActivity extends Activity {
    private static final String HOST = "ranch.game";
    private static final int PICK = 1, SAVE = 2;
    private static final Map<String, String> TYPES = new HashMap<>();
    static {
        String[] t = {"html", "text/html", "js", "text/javascript", "css", "text/css", "json", "application/json", "webmanifest", "application/manifest+json", "wasm", "application/wasm", "png", "image/png", "jpg", "image/jpeg", "webp", "image/webp", "mp3", "audio/mpeg", "woff2", "font/woff2", "txt", "text/plain"};
        for (int i = 0; i < t.length; i += 2) TYPES.put(t[i], t[i + 1]);
    }
    private WebView web;
    private ValueCallback<Uri[]> picking;
    private String saving;
    private volatile boolean fetching;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        web = new WebView(this);
        web.setBackgroundColor(0xff050607);
        setContentView(web);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " RanchApp/1.0");
        web.addJavascriptInterface(new Files(), "RanchNative");
        if (Build.VERSION.SDK_INT >= 33) registerReceiver(installed, new IntentFilter(INSTALLED), RECEIVER_NOT_EXPORTED);
        else registerReceiver(installed, new IntentFilter(INSTALLED));
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest q) {
                return HOST.equals(q.getUrl().getHost()) ? asset(q.getUrl().getPath()) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest q) {
                if (HOST.equals(q.getUrl().getHost())) return false;
                open(q.getUrl());
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> done, FileChooserParams p) {
                if (picking != null) picking.onReceiveValue(null);
                picking = done;
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
                try { startActivityForResult(i, PICK); } catch (ActivityNotFoundException e) { picking = null; return false; }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl("https://" + HOST + "/index.html");
        hideBars();
        if (Build.VERSION.SDK_INT >= 29) {
            warmth = n -> { heat = n; tellHeat(); };
            ((android.os.PowerManager) getSystemService(POWER_SERVICE)).addThermalStatusListener(getMainExecutor(), warmth);
        }
    }

    /** Android says how hot the phone is, from 0 to 6. The game draws less when it climbs. */
    private android.os.PowerManager.OnThermalStatusChangedListener warmth;
    private int heat;
    private void tellHeat() { if (web != null) web.evaluateJavascript("window.ranchHeat&&ranchHeat(" + heat + ")", null); }

    private WebResourceResponse asset(String path) {
        String p = path == null || path.equals("/") ? "index.html" : path.substring(1), end = p.substring(p.lastIndexOf('.') + 1);
        try {
            String type = TYPES.getOrDefault(end, "application/octet-stream");
            return new WebResourceResponse(type, type.startsWith("text/") || end.equals("json") ? "utf-8" : null, getAssets().open("www/" + p));
        } catch (IOException e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }
    }

    private void open(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
    }

    /** Lets the player keep a copy of their progress as a file. */
    private class Files {
        @JavascriptInterface public void save(String name, String text) {
            runOnUiThread(() -> {
                saving = text;
                Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/json").putExtra(Intent.EXTRA_TITLE, name);
                try { startActivityForResult(i, SAVE); } catch (ActivityNotFoundException e) { saving = null; }
            });
        }
        /** Asks for a screen mode fast enough for the chosen frame rate, and no faster. */
        @JavascriptInterface public void rate(int fps) {
            runOnUiThread(() -> {
                android.view.Display d = getWindowManager().getDefaultDisplay();
                android.view.Display.Mode now = d.getMode(), best = null;
                for (android.view.Display.Mode m : d.getSupportedModes()) {
                    if (m.getPhysicalWidth() != now.getPhysicalWidth() || m.getPhysicalHeight() != now.getPhysicalHeight()) continue;
                    boolean enough = m.getRefreshRate() > fps - 2;
                    if (best == null || (enough ? best.getRefreshRate() <= fps - 2 || m.getRefreshRate() < best.getRefreshRate() : m.getRefreshRate() > best.getRefreshRate() && best.getRefreshRate() <= fps - 2)) best = m;
                }
                if (best == null) return;
                WindowManager.LayoutParams p = getWindow().getAttributes();
                if (p.preferredDisplayModeId == best.getModeId()) return;
                p.preferredDisplayModeId = best.getModeId();
                getWindow().setAttributes(p);
            });
        }
        /** This phone's own address on the Wi-Fi or hotspot, so others in the same place can find it. */
        @JavascriptInterface public String address() {
            String found = "";
            try {
                for (java.net.NetworkInterface n : java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces())) {
                    if (!n.isUp() || n.isLoopback()) continue;
                    boolean near = n.getName().startsWith("wlan") || n.getName().startsWith("ap") || n.getName().startsWith("swlan") || n.getName().startsWith("eth");
                    for (java.net.InetAddress a : java.util.Collections.list(n.getInetAddresses()))
                        if (a instanceof java.net.Inet4Address && a.isSiteLocalAddress() && (near || found.isEmpty())) found = a.getHostAddress();
                }
            } catch (java.net.SocketException e) { return ""; }
            return found;
        }
        @JavascriptInterface public String version() { return BuildConfig.VERSION_NAME; }
        @JavascriptInterface public boolean wifi() { return !getSystemService(ConnectivityManager.class).isActiveNetworkMetered(); }
        /** Fetches a newer version from this game's own release page and nowhere else. */
        @JavascriptInterface public void download(String version) {
            if (fetching || version == null || !version.matches("\\d{1,4}\\.\\d{1,4}\\.\\d{1,4}")) return;
            fetching = true;
            new Thread(() -> { try { fetch(version); tell("ready", 100); } catch (IOException e) { update().delete(); tell("failed", 0); } finally { fetching = false; } }).start();
        }
        @JavascriptInterface public void install() { new Thread(() -> { try { hand(); } catch (IOException | SecurityException e) { tell("failed", 0); } }).start(); }
    }

    private static final String INSTALLED = "io.github.ferrarogage.ranch.INSTALLED";
    private File update() { return new File(getCacheDir(), "update.apk"); }
    private void tell(String state, int pct) { runOnUiThread(() -> web.evaluateJavascript("window.ranchUpdate&&ranchUpdate('" + state + "'," + pct + ")", null)); }

    private void fetch(String version) throws IOException {
        HttpURLConnection c = (HttpURLConnection) new URL(BuildConfig.UPDATES + "v" + version + "/UntitledRanchGame-Android.apk").openConnection();
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        try {
            long size = c.getContentLengthLong(), got = 0;
            if (c.getResponseCode() != 200 || size <= 0) throw new IOException("no file");
            try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(update())) {
                byte[] b = new byte[65536];
                int n, shown = -1;
                while ((n = in.read(b)) > 0) {
                    out.write(b, 0, n);
                    got += n;
                    int pct = (int) (got * 100 / size);
                    if (pct >= shown + 2) { shown = pct; tell("loading", pct); }
                }
            }
            if (got != size) throw new IOException("cut short");
        } finally { c.disconnect(); }
    }

    /** Hands the file to Android, which only accepts it if it is this app, signed with the same key. Progress is kept. */
    private void hand() throws IOException {
        PackageInstaller all = getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(getPackageName());
        if (Build.VERSION.SDK_INT >= 31) p.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
        try (PackageInstaller.Session s = all.openSession(all.createSession(p))) {
            try (InputStream in = new FileInputStream(update()); OutputStream out = s.openWrite("game", 0, update().length())) {
                byte[] b = new byte[65536];
                int n;
                while ((n = in.read(b)) > 0) out.write(b, 0, n);
                s.fsync(out);
            }
            int f = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(this, 0, new Intent(INSTALLED).setPackage(getPackageName()), f).getIntentSender());
        }
    }

    private final BroadcastReceiver installed = new BroadcastReceiver() {
        @SuppressWarnings("deprecation")
        @Override public void onReceive(Context c, Intent i) {
            int s = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (s == PackageInstaller.STATUS_PENDING_USER_ACTION) { Intent ask = i.getParcelableExtra(Intent.EXTRA_INTENT); if (ask != null) startActivity(ask); }
            else if (s != PackageInstaller.STATUS_SUCCESS) tell(s == PackageInstaller.STATUS_FAILURE_ABORTED ? "ready" : "failed", 100);
        }
    };

    @Override protected void onActivityResult(int code, int result, Intent data) {
        super.onActivityResult(code, result, data);
        Uri u = result == RESULT_OK && data != null ? data.getData() : null;
        if (code == PICK && picking != null) { picking.onReceiveValue(u == null ? null : new Uri[] {u}); picking = null; }
        if (code == SAVE && saving != null) {
            if (u != null) try (OutputStream o = getContentResolver().openOutputStream(u)) {
                o.write(saving.getBytes(StandardCharsets.UTF_8));
            } catch (IOException | NullPointerException e) { Toast.makeText(this, "Could not save the file", Toast.LENGTH_LONG).show(); }
            saving = null;
        }
        hideBars();
    }

    @SuppressWarnings("deprecation")
    private void hideBars() {
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = web.getWindowInsetsController();
            if (c == null) { web.post(() -> { if (web.getWindowInsetsController() != null) hideBars(); }); return; }
            c.hide(WindowInsets.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } else {
            web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    @Override public void onWindowFocusChanged(boolean has) { super.onWindowFocusChanged(has); if (has) hideBars(); }
    @Override protected void onPause() { super.onPause(); web.onPause(); }
    @Override protected void onResume() { super.onResume(); web.onResume(); tellHeat(); }
    @Override protected void onDestroy() { if (warmth != null) ((android.os.PowerManager) getSystemService(POWER_SERVICE)).removeThermalStatusListener(warmth); unregisterReceiver(installed); web.destroy(); super.onDestroy(); }

    /** Back acts like Escape, so it opens the pause note instead of dropping the player out of a night. */
    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        web.evaluateJavascript("dispatchEvent(new KeyboardEvent('keydown',{code:'Escape',key:'Escape',bubbles:true}))", null);
    }
}
