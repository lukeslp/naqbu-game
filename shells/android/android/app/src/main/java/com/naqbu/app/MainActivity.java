package com.naqbu.app;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.BridgeActivity;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends BridgeActivity {

    /** The save file the game has handed over, kept until the player has said where it goes. */
    private String pendingFile;

    // Settings → Export: Android's own "save to" sheet picks the place, then the file is written there.
    private final ActivityResultLauncher<Intent> saveTo = registerForActivityResult(
        new ActivityResultContracts.StartActivityForResult(),
        result -> {
            String text = pendingFile;
            pendingFile = null;
            Uri place = result.getData() == null ? null : result.getData().getData();
            if (result.getResultCode() != RESULT_OK || place == null || text == null) return;
            try (OutputStream out = getContentResolver().openOutputStream(place)) {
                if (out != null) out.write(text.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) {
                // Nothing was written; the hero is untouched and Export can be tried again.
            }
        }
    );

    /** What the game's page can ask of the app: only this. The page is the app's own files. */
    private final class Shell {
        @JavascriptInterface
        public void saveFile(String name, String text) {
            // One "save to" sheet at a time: a second Export tapped before the first sheet has
            // opened would stack another, and the one answered last would write an empty file.
            if (pendingFile != null) return;
            pendingFile = text;
            Intent ask = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType("application/json")
                .putExtra(Intent.EXTRA_TITLE, name);
            runOnUiThread(() -> saveTo.launch(ask));
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getBridge().getWebView().addJavascriptInterface(new Shell(), "NaqbuShell");
        // The game is a fixed grid of letters drawn to fit the window, with its own zoom. Android's
        // font size setting would enlarge only the labels laid over that grid (the status line,
        // the buttons), which then cover the map and each other, so the page keeps its own sizes.
        getBridge().getWebView().getSettings().setTextZoom(100);
        // Back closes whatever the game has open: the page is asked, and says whether it closed
        // something. With nothing open, Back sets the app aside with the hero where they stand,
        // instead of ending it. A page that has not loaded its answer yet falls back on its
        // history, where the game also leaves a step for an open menu, as it does in a browser.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                WebView page = getBridge().getWebView();
                page.evaluateJavascript("typeof window.NaqbuBack === 'function' ? window.NaqbuBack() : null", closed -> {
                    if ("true".equals(closed)) return;
                    if ("null".equals(closed) && page.canGoBack()) page.goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
