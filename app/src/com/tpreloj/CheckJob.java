package com.tpreloj;

import android.app.job.JobParameters;
import android.app.job.JobService;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.util.Log;
import android.webkit.CookieManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/** Baja TrainingPeaks en segundo plano con la sesión guardada de la app (sin pantalla). */
public class CheckJob extends JobService {
    WebView web;
    final Handler h = new Handler(Looper.getMainLooper());
    int polls;
    boolean injected, done;

    @Override public boolean onStartJob(JobParameters params) {
        Log.i("TpReloj", "revisión diaria: bajando TrainingPeaks");
        web = new WebView(getApplicationContext());
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                if (injected || url == null || !url.startsWith("https://app.trainingpeaks.com")) return;
                injected = true;
                v.evaluateJavascript(MainActivity.fetchJs(getApplicationContext()), null);
                h.postDelayed(() -> poll(params), 800);
            }
        });
        web.loadUrl(MainActivity.TP_URL);
        // Si a los 60 s no llegó nada (p. ej. TrainingPeaks pidió iniciar sesión en otra página)
        h.postDelayed(() -> {
            String url = web.getUrl() == null ? "" : web.getUrl();
            // Sin sesión, TrainingPeaks manda a su página de inicio de sesión.
            boolean login = !injected || url.contains("login") || !url.startsWith("https://app.trainingpeaks.com");
            finish(params, false, login ? "login" : "timeout");
        }, 45000);
        return true;
    }

    void poll(JobParameters params) {
        if (done) return;
        web.evaluateJavascript("window.__tpres", value -> {
            String res = MainActivity.decode(value);
            if (res == null) {
                if (++polls < 60) h.postDelayed(() -> poll(params), 500);
                return;
            }
            try {
                JSONObject o = new JSONObject(res);
                if (o.getBoolean("ok")) {
                    SharedPreferences p = getSharedPreferences("tp", MODE_PRIVATE);
                    p.edit().putString("workouts", o.getJSONArray("data").toString())
                            .putString("updated", new SimpleDateFormat("dd/MM HH:mm", Locale.US).format(new Date()) + " (auto)")
                            .apply();
                    finish(params, true, null);
                } else {
                    finish(params, false, o.optString("error").contains("login") ? "login" : "error");
                }
            } catch (Exception e) {
                finish(params, false, "error");
            }
        });
    }

    void finish(JobParameters params, boolean ok, String error) {
        if (done) return;
        done = true;
        Log.i("TpReloj", "revisión diaria: " + (ok ? "datos nuevos" : "falló: " + error));
        WeeklyCheck.evaluate(this, ok, error);
        h.post(() -> { if (web != null) web.destroy(); });
        jobFinished(params, false);
    }

    @Override public boolean onStopJob(JobParameters params) { return false; }
}
