package com.ultraiptv.player;

import android.os.Bundle;
import android.os.SystemClock;
import android.util.Log;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebView;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.BridgeActivity;
import com.getcapacitor.WebViewListener;

/**
 * Keyboard, camera cutout and navigation bar space are handled by Capacitor's SystemBars plugin,
 * which pads the window's root view (and paints it with the theme's windowBackground, so that
 * must stay a colour). Don't pad or resize views for them here: doing it twice leaves a
 * zero-height page for a frame, which closes the keyboard.
 */
public class MainActivity extends BridgeActivity {
    /** When the page last died; a second death soon after closes the app instead of looping. */
    private static long pageDiedAt = 0;
    private static final long PAGE_DEATH_WINDOW_MS = 30_000;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(UltraPlayerPlugin.class);
        registerPlugin(UltraUpdaterPlugin.class);
        registerPlugin(UltraFilesPlugin.class);
        super.onCreate(savedInstanceState);
        if (BuildConfig.PERF_BUILD) WebView.setWebContentsDebuggingEnabled(true);
        bridge.addWebViewListener(new WebViewListener() {
            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                return pageGone(detail);
            }
        });
        hideSystemBars();
    }

    /**
     * The page's process died: on a TV with little memory, its JavaScript can run out of room while a
     * huge catalogue is saved. Unhandled, Android closes the whole app and the TV drops to its home
     * screen. Instead the screen starts again, and the interrupted update shows as interrupted.
     */
    private boolean pageGone(RenderProcessGoneDetail detail) {
        long now = SystemClock.elapsedRealtime();
        boolean again = pageDiedAt != 0 && now - pageDiedAt < PAGE_DEATH_WINDOW_MS;
        pageDiedAt = now;
        Log.w("UltraIPTV", "page process gone (crashed=" + detail.didCrash() + ", again=" + again + ")");
        if (again) {
            finish();
        } else {
            recreate();
        }
        return true;
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    /** Full screen on phones (landscape video app); a swipe brings the bars back briefly. */
    private void hideSystemBars() {
        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(getWindow(), getWindow().getDecorView());
        controller.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        controller.hide(WindowInsetsCompat.Type.systemBars());
    }
}
