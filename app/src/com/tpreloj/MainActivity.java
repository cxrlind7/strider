package com.tpreloj;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.util.Log;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

public class MainActivity extends Activity {
    static final String TP_URL = "https://app.trainingpeaks.com/#calendar";
    WebView ui, tp;
    LinearLayout tpBox;
    TextView tpHint;
    final Handler h = new Handler(Looper.getMainLooper());
    boolean fetching;
    int pollCount;

    // Lee TrainingPeaks con la sesión que tengas abierta dentro de la app (no guarda contraseñas).
    static final String FETCH_JS =
            "(async()=>{window.__tpres=null;try{const d=n=>new Date(Date.now()+n*864e5).toISOString().slice(0,10);" +
            "const tr=await fetch('https://tpapi.trainingpeaks.com/users/v3/token',{credentials:'include'});" +
            "if(!tr.ok)throw 'login';const tok=await tr.json();if(!tok.token)throw 'login';" +
            "const H={Authorization:'Bearer '+tok.token.access_token};" +
            "const u=await(await fetch('https://tpapi.trainingpeaks.com/users/v3/user',{headers:H})).json();" +
            "const aid=u.user.personId||u.user.userId;" +
            "const w=await(await fetch(`https://tpapi.trainingpeaks.com/fitness/v6/athletes/${aid}/workouts/${d(-7)}/${d(21)}`,{headers:H})).json();" +
            // 1 natación, 2 bici, 3 carrera, 8 MTB, 13 caminata; cualquier otro (hike, fuerza…) como "other"; 7 = día libre.
            "const SP={1:'swim',2:'bike',3:'run',8:'bike',13:'walk'};" +
            "const out=w.filter(x=>x.workoutTypeValueId!==7).map(x=>{const s=typeof x.structure==='string'?JSON.parse(x.structure):x.structure;" +
            "return{day:x.workoutDay.slice(0,10),sport:SP[x.workoutTypeValueId]||'other',title:x.title,description:x.description,hours:x.totalTimePlanned,meters:x.distancePlanned," +
            "structure:s&&{blocks:s.structure.map(b=>({type:b.type,reps:b.length&&b.length.value,steps:b.steps.map(t=>({name:t.name,value:t.length.value,unit:t.length.unit,cls:t.intensityClass," +
            "min:t.targets[0]&&t.targets[0].minValue,max:t.targets[0]&&t.targets[0].maxValue}))}))}}});" +
            "window.__tpres=JSON.stringify({ok:true,data:out});}catch(e){window.__tpres=JSON.stringify({ok:false,error:String(e)});}})();";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        Notif.ctx = getApplicationContext();
        getWindow().setStatusBarColor(Color.parseColor("#FFF4EC"));
        getWindow().setNavigationBarColor(Color.parseColor("#FFE6DB"));
        // Strider es claro: íconos oscuros en las barras del sistema
        if (android.os.Build.VERSION.SDK_INT < 30)       // Android 8–10: banderas viejas
            getWindow().getDecorView().setSystemUiVisibility(android.view.View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR
                    | android.view.View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        else getWindow().getDecorView().post(() -> {
            android.view.WindowInsetsController w = getWindow().getInsetsController();
            if (w != null) w.setSystemBarsAppearance(android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS,
                    android.view.WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | android.view.WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
        });
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#FFF4EC"));

        ui = new WebView(this);
        WebSettings s = ui.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        ui.setBackgroundColor(Color.parseColor("#FFF4EC"));
        ui.addJavascriptInterface(new Bridge(), "Android");
        // Avisos y confirmaciones con el nombre de la app (no "La página file:// dice").
        ui.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override public boolean onJsAlert(WebView v, String url, String msg, android.webkit.JsResult r) {
                new android.app.AlertDialog.Builder(MainActivity.this).setTitle("Strider").setMessage(msg)
                        .setPositiveButton("Aceptar", (d, w) -> r.confirm()).setOnCancelListener(d -> r.cancel()).show();
                return true;
            }

            @Override public boolean onJsConfirm(WebView v, String url, String msg, android.webkit.JsResult r) {
                new android.app.AlertDialog.Builder(MainActivity.this).setTitle("Strider").setMessage(msg)
                        .setPositiveButton("Sí", (d, w) -> r.confirm()).setNegativeButton("Cancelar", (d, w) -> r.cancel())
                        .setOnCancelListener(d -> r.cancel()).show();
                return true;
            }
        });
        ui.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                return true;   // la interfaz nunca navega a otro lado
            }

            @Override public void onPageFinished(WebView v, String url) {
                uiReady = true;
                if (pendingWeek) startWeekFromNotification();
            }
        });
        ui.loadUrl("file:///android_asset/index.html");
        root.addView(ui);

        // TrainingPeaks (oculto salvo cuando hay que iniciar sesión)
        tpBox = new LinearLayout(this);
        tpBox.setOrientation(LinearLayout.VERTICAL);
        tpBox.setBackgroundColor(Color.parseColor("#121211"));
        LinearLayout bar = new LinearLayout(this);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(24, 16, 24, 16);
        tpHint = new TextView(this);
        tpHint.setTextColor(Color.WHITE);
        tpHint.setTextSize(15);
        tpHint.setText("Inicia sesión en TrainingPeaks (solo la primera vez)");
        bar.addView(tpHint, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1));
        Button close = new Button(this);
        close.setText("Cerrar");
        close.setOnClickListener(v -> hideTp());
        bar.addView(close);
        tpBox.addView(bar);
        tp = new WebView(this);
        WebSettings ts = tp.getSettings();
        ts.setJavaScriptEnabled(true);
        ts.setDomStorageEnabled(true);
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(tp, true);
        tp.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView v, String url) {
                CookieManager.getInstance().flush();
                if (!fetching || url == null) return;
                if (url.startsWith("https://app.trainingpeaks.com")) tryFetch();
                else if (url.startsWith("https://")) {
                    // Sin sesión TrainingPeaks manda a su página de entrada: se muestra para que inicies sesión tú.
                    tpBox.setVisibility(View.VISIBLE);
                    notifyUi("tpStatus('Inicia sesión en TrainingPeaks')");
                }
            }
        });
        tpBox.addView(tp, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1));
        tpBox.setVisibility(View.GONE);
        root.addView(tpBox);
        setContentView(root);
        // Bluetooth y notificaciones se piden después de la bienvenida (Android.askPerms), no encima del splash.
        WeeklyCheck.scheduleNext(this);                    // la revisión diaria de las 21:00
        pendingWeek = getIntent().getBooleanExtra("sendWeek", false);
    }

    boolean pendingWeek, uiReady;

    @Override protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        if (i.getBooleanExtra("sendWeek", false)) {
            pendingWeek = true;
            if (uiReady) startWeekFromNotification();
        }
    }

    void startWeekFromNotification() {
        pendingWeek = false;
        ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).cancel(1);
        h.postDelayed(() -> ui.evaluateJavascript("window.sendWeek&&sendWeek(true)", null), 600);
    }

    void askBluetooth() {
        if (android.os.Build.VERSION.SDK_INT >= 31
                && checkSelfPermission("android.permission.BLUETOOTH_CONNECT") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{"android.permission.BLUETOOTH_CONNECT"}, 7);
    }

    /** Relojes y bandas Huawei vinculados, y si están conectados ahora. */
    String devicesJson() {
        try {
            JSONObject o = new JSONObject();
            if (android.os.Build.VERSION.SDK_INT >= 31
                    && checkSelfPermission("android.permission.BLUETOOTH_CONNECT") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                o.put("perm", false);
                return o.toString();
            }
            o.put("perm", true);
            android.bluetooth.BluetoothAdapter a =
                    ((android.bluetooth.BluetoothManager) getSystemService(BLUETOOTH_SERVICE)).getAdapter();
            o.put("bt", a != null && a.isEnabled());
            JSONArray list = new JSONArray();
            if (a != null && a.isEnabled()) {
                for (android.bluetooth.BluetoothDevice d : a.getBondedDevices()) {
                    String name = d.getName();
                    if (name == null) continue;
                    String up = name.toUpperCase(Locale.US);
                    String kind = up.contains("WATCH") ? "watch" : up.contains("BAND") ? "band" : null;
                    if (kind == null) continue;
                    boolean on = false;
                    try { on = (Boolean) d.getClass().getMethod("isConnected").invoke(d); } catch (Exception ignored) { }
                    JSONObject x = new JSONObject();
                    x.put("name", name.replaceAll("-[0-9A-F]{3}$", "").replace("HUAWEI ", ""));
                    x.put("kind", kind);
                    x.put("on", on);
                    list.put(x);
                }
            }
            o.put("list", list);
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    @Override protected void onResume() {
        super.onResume();
        if (ui != null) ui.evaluateJavascript("window.onResumeApp&&onResumeApp()", null);
    }

    @Override public void onBackPressed() {
        if (tpBox.getVisibility() == View.VISIBLE) {
            if (tp.canGoBack()) tp.goBack(); else hideTp();
        } else {
            // la interfaz cierra primero el detalle de un entreno; si no había, sale de la app
            ui.evaluateJavascript("window.goBack?goBack():false", v -> { if (!"true".equals(v)) finish(); });
        }
    }

    // ------------------------------------------------------------ TrainingPeaks
    void refreshTp() {
        fetching = true;
        tp.loadUrl(TP_URL);
        notifyUi("tpStatus('Conectando con TrainingPeaks…')");
    }

    void tryFetch() {
        tp.evaluateJavascript(FETCH_JS, null);
        pollCount = 0;
        h.postDelayed(this::poll, 600);
    }

    void poll() {
        tp.evaluateJavascript("window.__tpres", value -> {
            String res = decode(value);
            if (res == null) {
                if (++pollCount < 40) h.postDelayed(this::poll, 500);
                return;
            }
            try {
                JSONObject o = new JSONObject(res);
                if (o.getBoolean("ok")) {
                    fetching = false;
                    SharedPreferences p = getSharedPreferences("tp", MODE_PRIVATE);
                    p.edit().putString("workouts", o.getJSONArray("data").toString())
                            .putString("updated", new SimpleDateFormat("dd/MM HH:mm", Locale.US).format(new Date()))
                            .apply();
                    hideTp();
                    notifyUi("onTpData()");
                } else {
                    // Sin sesión: se muestra TrainingPeaks para que inicies sesión tú.
                    tpBox.setVisibility(View.VISIBLE);
                    notifyUi("tpStatus('Inicia sesión en TrainingPeaks')");
                    h.postDelayed(() -> { if (fetching && tpBox.getVisibility() == View.VISIBLE) tryFetch(); }, 4000);
                }
            } catch (Exception e) {
                Log.e("TpReloj", "tp", e);
            }
        });
    }

    static String decode(String jsValue) {
        if (jsValue == null || jsValue.equals("null") || jsValue.equals("undefined")) return null;
        try { return new JSONArray("[" + jsValue + "]").getString(0); } catch (Exception e) { return null; }
    }

    void hideTp() {
        tpBox.setVisibility(View.GONE);
        if (fetching) { fetching = false; notifyUi("tpStatus('')"); }
    }

    void notifyUi(String js) {
        h.post(() -> ui.evaluateJavascript("window." + js.substring(0, js.indexOf('(')) + "&&" + js, null));
    }

    // ------------------------------------------------------------ puente con la interfaz
    class Bridge {
        @JavascriptInterface public String status() {
            try {
                JSONObject o = new JSONObject();
                o.put("a11y", TpService.instance != null);
                o.put("health", getPackageManager().getLaunchIntentForPackage("com.huawei.health") != null);
                o.put("lang", Locale.getDefault().toLanguageTag());
                // Activado en Ajustes pero sin conectar (pasa al actualizar la app): hay que apagarlo y prenderlo.
                String en = Settings.Secure.getString(getContentResolver(), Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES);
                o.put("a11yOn", en != null && en.contains(getPackageName() + "/"));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface public String data() {
            SharedPreferences p = getSharedPreferences("tp", MODE_PRIVATE);
            try {
                JSONObject o = new JSONObject();
                o.put("workouts", new JSONArray(p.getString("workouts", "[]")));
                o.put("updated", p.getString("updated", ""));
                String today = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
                JSONObject diff = Sent.diff(MainActivity.this, today);
                o.put("sent", new JSONObject(p.getString("sent", "{}")));
                o.put("changed", diff.getJSONArray("changed"));
                o.put("removed", diff.getJSONArray("removed"));
                o.put("today", today);
                o.put("demo", p.getBoolean("demo", false));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface public void refresh() { h.post(MainActivity.this::refreshTp); }

        @JavascriptInterface public void openA11y() {
            startActivity(new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS));
        }

        @JavascriptInterface public void openAppInfo() {
            startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:" + getPackageName())));
        }

        @JavascriptInterface public String send(String planJson, String day) {
            TpService s = TpService.instance;
            if (s == null) return "Activa primero el permiso de accesibilidad";
            try {
                return s.run(new JSONObject(planJson), day) ? "" : "Ya hay uno en proceso";
            } catch (Exception e) { return e.getMessage(); }
        }

        @JavascriptInterface public String cleanup(String reqJson) {
            TpService s = TpService.instance;
            if (s == null) return "Activa primero el permiso de accesibilidad";
            try {
                return s.runCleanup(new JSONObject(reqJson)) ? "" : "Ya hay uno en proceso";
            } catch (Exception e) { return e.getMessage(); }
        }

        @JavascriptInterface public String job() { return Job.json(); }

        /** Comparte el reporte del último error (WhatsApp, correo…). */
        @JavascriptInterface public void shareReport() {
            String r = Job.report;
            if (r.isEmpty()) return;
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain")
                    .putExtra(Intent.EXTRA_SUBJECT, "Strider: reporte de error")
                    .putExtra(Intent.EXTRA_TEXT, r);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, "Enviar reporte")));
        }

        /** Mis zonas de ritmo (JSON {AER:["4:56","6:00"],…}); "" = las del coach. Se guardan en el teléfono. */
        @JavascriptInterface public String zones() { return getSharedPreferences("tp", MODE_PRIVATE).getString("zones", ""); }

        @JavascriptInterface public void setZones(String json) {
            getSharedPreferences("tp", MODE_PRIVATE).edit().putString("zones", json).apply();
        }

        @JavascriptInterface public String devices() { return devicesJson(); }

        @JavascriptInterface public String sendMany(String itemsJson) {
            TpService s = TpService.instance;
            if (s == null) return "Activa primero el permiso de accesibilidad";
            try {
                return s.runMany(new JSONArray(itemsJson)) ? "" : "Ya hay uno en proceso";
            } catch (Exception e) { return e.getMessage(); }
        }

        @JavascriptInterface public String nextCheck() {
            long t = getSharedPreferences("tp", MODE_PRIVATE).getLong("next_check", 0);
            return t == 0 ? "" : new SimpleDateFormat("EEE dd/MM HH:mm", new Locale("es")).format(new Date(t));
        }

        @JavascriptInterface public void askBt() { h.post(MainActivity.this::askBluetooth); }

        /** Bluetooth (ver si tu reloj está conectado) y notificaciones (avisos de cambios), juntos en un solo pedido. */
        @JavascriptInterface public void askPerms() {
            h.post(() -> {
                java.util.List<String> need = new java.util.ArrayList<>();
                if (android.os.Build.VERSION.SDK_INT >= 31 && checkSelfPermission("android.permission.BLUETOOTH_CONNECT") != android.content.pm.PackageManager.PERMISSION_GRANTED)
                    need.add("android.permission.BLUETOOTH_CONNECT");
                if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
                    need.add("android.permission.POST_NOTIFICATIONS");
                if (!need.isEmpty()) requestPermissions(need.toArray(new String[0]), 7);
            });
        }

        /** Ajustes: hora de la revisión diaria y qué hacer con los cambios ("notify" | "auto"). */
        @JavascriptInterface public String settings() {
            SharedPreferences p = getSharedPreferences("tp", MODE_PRIVATE);
            try {
                JSONObject o = new JSONObject();
                o.put("version", Updater.current(MainActivity.this));
                o.put("checkAt", p.getString("check_at", "21:00"));
                o.put("auto", p.getString("auto", "notify"));
                o.put("profile", p.getString("profile", ""));
                String ck = CookieManager.getInstance().getCookie("https://app.trainingpeaks.com");
                String ck2 = CookieManager.getInstance().getCookie("https://tpapi.trainingpeaks.com");
                o.put("tp", (ck != null && !ck.isEmpty()) || (ck2 != null && !ck2.isEmpty()));
                return o.toString();
            } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface public void setSetting(String key, String value) {
            SharedPreferences p = getSharedPreferences("tp", MODE_PRIVATE);
            if ("checkAt".equals(key) && value.matches("[0-9]{1,2}:[0-9]{2}")) {
                p.edit().putString("check_at", value).apply();
                WeeklyCheck.scheduleNext(MainActivity.this);
            } else if ("profile".equals(key) && (value.equals("run") || value.equals("tri"))) {
                p.edit().putString("profile", value).apply();
            } else if ("auto".equals(key) && (value.equals("auto") || value.equals("notify"))) {
                p.edit().putString("auto", value).apply();
            }
        }

        @JavascriptInterface public void tpLogout() {
            h.post(() -> {
                // Todo lo de TrainingPeaks fuera: galletas, almacenamiento y la página que seguía abierta en memoria.
                fetching = false;
                tpBox.setVisibility(View.GONE);
                tp.stopLoading();
                tp.loadUrl("about:blank");
                tp.clearCache(true);
                tp.clearHistory();
                CookieManager.getInstance().removeAllCookies(ok -> CookieManager.getInstance().flush());
                // Solo lo de TrainingPeaks: el almacenamiento de la propia app (tutorial, ritmos pasados) se queda.
                for (String o : new String[]{"https://app.trainingpeaks.com", "https://home.trainingpeaks.com", "https://tpapi.trainingpeaks.com", "https://www.trainingpeaks.com"})
                    android.webkit.WebStorage.getInstance().deleteOrigin(o);
                getSharedPreferences("tp", MODE_PRIVATE).edit().remove("login_notified").apply();
            });
        }

        @JavascriptInterface public void openUrl(String url) {
            if (url.startsWith("https://")) startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
        }

        @JavascriptInterface public void updateCheck(boolean force) { Updater.check(MainActivity.this, force); }
        @JavascriptInterface public String updateInfo() { return Updater.info(MainActivity.this); }
        @JavascriptInterface public void updateInstall() { Updater.install(MainActivity.this); }

        /** Vibración corta al tocar ("tap") o al terminar bien ("ok"). */
        @JavascriptInterface public void haptic(String kind) {
            h.post(() -> ui.performHapticFeedback("ok".equals(kind) && android.os.Build.VERSION.SDK_INT >= 30
                    ? android.view.HapticFeedbackConstants.CONFIRM : android.view.HapticFeedbackConstants.VIRTUAL_KEY));
        }
    }
}
