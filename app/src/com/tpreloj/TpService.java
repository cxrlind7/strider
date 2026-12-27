package com.tpreloj;

import android.accessibilityservice.AccessibilityService;
import android.app.Notification;
import android.content.Intent;
import android.util.Log;
import android.view.accessibility.AccessibilityEvent;

import org.json.JSONObject;

import java.util.Locale;

/** Servicio de accesibilidad: solo actúa cuando la app le pide pasar un entrenamiento. */
public class TpService extends AccessibilityService {
    static volatile TpService instance;
    volatile String lastToast;
    volatile long lastToastAt;

    // Modo "pasarlos solo": al desbloquear el teléfono con cambios pendientes, aviso con 10 s para cancelar y se pasan.
    static final int ID_AUTO = 5;
    static volatile int autoToken;
    final android.os.Handler main = new android.os.Handler(android.os.Looper.getMainLooper());
    final android.content.BroadcastReceiver unlocked = new android.content.BroadcastReceiver() {
        @Override public void onReceive(android.content.Context c, Intent i) { maybeAutoPass(); }
    };

    @Override protected void onServiceConnected() {
        instance = this;
        Notif.ctx = getApplicationContext();
        try { registerReceiver(unlocked, new android.content.IntentFilter(Intent.ACTION_USER_PRESENT)); } catch (Exception ignored) { }
    }

    @Override public boolean onUnbind(Intent i) {
        instance = null;
        try { unregisterReceiver(unlocked); } catch (Exception ignored) { }
        return super.onUnbind(i);
    }

    void maybeAutoPass() {
        android.content.SharedPreferences p = getSharedPreferences("tp", MODE_PRIVATE);
        if (!p.getBoolean("auto_pending", false) || !"auto".equals(p.getString("auto", "notify")) || Job.busy()) return;
        p.edit().putBoolean("auto_pending", false).apply();
        final int token = ++autoToken;
        android.app.NotificationManager nm = Notif.nm(this);
        android.app.PendingIntent cancel = android.app.PendingIntent.getBroadcast(this, 30,
                new Intent(this, WeeklyCheck.class).setAction(WeeklyCheck.ACTION_CANCEL_AUTO),
                android.app.PendingIntent.FLAG_UPDATE_CURRENT | android.app.PendingIntent.FLAG_IMMUTABLE);
        nm.notify(ID_AUTO, new Notification.Builder(this, Notif.CH_RESULT)
                .setSmallIcon(R.drawable.ic_stat).setColor(Notif.ORANGE)
                .setContentTitle("Strider va a pasar tus entrenos al reloj")
                .setContentText("Empieza en 10 s. No uses el teléfono unos minutos.")
                .setTimeoutAfter(12000)
                .addAction(new Notification.Action.Builder(
                        android.graphics.drawable.Icon.createWithResource(this, R.drawable.ic_stat), "Cancelar", cancel).build())
                .build());
        main.postDelayed(() -> {
            if (token != autoToken) return;                 // se canceló
            nm.cancel(ID_AUTO);
            passNow(this);
        }, 10000);
    }

    static void cancelAuto(android.content.Context c) {
        autoToken++;
        Notif.nm(c).cancel(ID_AUTO);
        Log.i("TpReloj", "pase automático cancelado");
    }

    /** Abre Strider y pasa lo pendiente de la semana (lo mismo que el botón de la notificación). */
    static void passNow(android.content.Context c) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        i.putExtra("sendWeek", true);
        try { c.startActivity(i); } catch (Exception e) { Log.w("TpReloj", "pase automático: " + e); }
    }

    @Override public void onAccessibilityEvent(AccessibilityEvent e) {
        if (e.getEventType() == AccessibilityEvent.TYPE_NOTIFICATION_STATE_CHANGED
                && !(e.getParcelableData() instanceof Notification) && !e.getText().isEmpty()) {
            lastToast = e.getText().toString();
            lastToastAt = System.currentTimeMillis();
            Log.i("TpReloj", "toast: " + lastToast);
        }
    }

    @Override public void onInterrupt() { }

    /** Guarda el reporte del error (se queda el primero si fallan varias carreras). */
    void fail(Throwable e, String what) {
        try {
            String r = Report.build(this, e, what, Report.screen(this));
            synchronized (Job.class) { if (Job.report.isEmpty()) Job.report = r; }
            for (String line : r.split("\n")) Log.i("TpDump", line);
        } catch (Throwable t) {
            Log.e("TpReloj", "reporte", t);
        }
    }

    void log(String s) {
        Log.i("TpReloj", s);
        Job.addLog(s);
    }

    /** Pasa un entrenamiento (plan ya convertido por la interfaz). */
    boolean run(final JSONObject plan, final String day) {
        if (Job.busy()) return false;
        Job.start(day);
        try { plan.put("day", day); } catch (Exception ignored) { }
        new Thread(() -> {
            long t0 = System.currentTimeMillis();
            Builder b = new Builder(this);
            try {
                b.build(plan);
                long s = (System.currentTimeMillis() - t0) / 1000;
                Sent.mark(this, day);
                forgetAfterCleanup(plan);
                Job.finish(true, "¡Listo! Ya está en el reloj (" + s / 60 + ":" + String.format(Locale.US, "%02d", s % 60) + " min).");
            } catch (Throwable e) {
                Log.e("TpReloj", "falló", e);
                fail(e, "pasar la carrera del " + day);       // con lo que había en pantalla al fallar
                try { b.abandon(); } catch (Throwable ignored) { }      // no dejar borradores a medias
                Job.finish(false, "No se pudo terminar: " + e.getMessage());
            }
            Intent back = new Intent(this, MainActivity.class);
            back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            try { startActivity(back); } catch (Exception ignored) { }
        }, "tp-builder").start();
        return true;
    }

    /** Pasa varias carreras seguidas (toda la semana). items = [{plan, day}, ...] */
    boolean runMany(final org.json.JSONArray items) {
        if (Job.busy() || items.length() == 0) return false;
        try { Job.start(items.getJSONObject(0).getString("day")); } catch (Exception e) { return false; }
        new Thread(() -> {
            long t0 = System.currentTimeMillis();
            int ok = 0;
            String err = null;
            for (int i = 0; i < items.length(); i++) {
                try {
                    org.json.JSONObject it = items.getJSONObject(i);
                    String day = it.getString("day");
                    org.json.JSONObject plan = it.getJSONObject("plan");
                    plan.put("day", day);
                    synchronized (Job.class) { Job.day = day; Job.prefix = "Carrera " + (i + 1) + " de " + items.length() + " · "; }
                    Builder b = new Builder(this);
                    try {
                        b.build(plan);
                        Sent.mark(this, day);
                        forgetAfterCleanup(plan);
                        ok++;
                    } catch (Throwable e) {
                        Log.e("TpReloj", "falló " + day, e);
                        fail(e, "pasar la semana, carrera del " + day);
                        try { b.abandon(); } catch (Throwable ignored) { }
                        err = day + ": " + e.getMessage();
                    }
                } catch (Exception ignored) { }
            }
            Job.prefix = "";
            long s = (System.currentTimeMillis() - t0) / 1000;
            Job.finish(err == null, err == null
                    ? "¡Listo! " + ok + " carreras en el reloj (" + s / 60 + ":" + String.format(Locale.US, "%02d", s % 60) + " min)."
                    : ok + " de " + items.length() + " en el reloj. Falló " + err);
            Intent back = new Intent(this, MainActivity.class);
            back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            try { startActivity(back); } catch (Exception ignored) { }
        }, "tp-semana").start();
        return true;
    }

    /** Las carreras que el coach quitó ya se borraron del reloj junto con la limpieza. */
    private void forgetAfterCleanup(JSONObject plan) {
        org.json.JSONArray f = plan.optJSONArray("forget");
        if (f != null && plan.optBoolean("cleaned")) Sent.forget(this, f);
    }

    /** Solo quita del reloj las rutinas viejas o que ya no están en TrainingPeaks. */
    boolean runCleanup(final JSONObject req) {
        if (Job.busy()) return false;
        final String day = req.optString("day");
        Job.start(day);
        new Thread(() -> {
            Builder b = new Builder(this);
            try {
                int n = b.cleanupOnly(day, Builder.keepOf(req));
                req.put("cleaned", true);
                forgetAfterCleanup(req);
                Job.finish(true, n == 0 ? "No había rutinas viejas en Huawei Health." : "¡Listo! Quité " + n + (n == 1 ? " rutina." : " rutinas."));
            } catch (Throwable e) {
                Log.e("TpReloj", "limpieza", e);
                fail(e, "limpiar rutinas viejas (" + day + ")");
                Job.finish(false, "No se pudo terminar la limpieza: " + e.getMessage());
            }
            Intent back = new Intent(this, MainActivity.class);
            back.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
            try { startActivity(back); } catch (Exception ignored) { }
        }, "tp-limpieza").start();
        return true;
    }

    /**
     * Despertar lo pide cuando tu noche no llega: Huawei Health solo comparte con Health Service Kit (de donde lee
     * Health Sync) al deslizar hacia abajo en "Hoy". Abre Huawei Health, desliza, espera a que comparta y vuelve al inicio.
     */
    boolean syncHuawei() {
        if (Job.busy()) return false;
        new Thread(() -> {
            try {
                performGlobalAction(GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE);   // si se pidió desde la notificación
                Ui.sleep(800);
                Intent i = getPackageManager().getLaunchIntentForPackage("com.huawei.health");
                if (i == null) return;
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
                startActivity(i);
                Ui u = new Ui(this);
                Ui.N hoy = null;
                for (int t = 0; t < 40 && hoy == null; t++) {
                    for (Ui.N n : Ui.find(u.dump(), "content", "Hoy", null)) hoy = n;
                    if (hoy == null) {
                        if (t == 20) { performGlobalAction(GLOBAL_ACTION_DISMISS_NOTIFICATION_SHADE); u.back(800); }   // algo encima (aviso, anuncio)
                        Ui.sleep(1000);
                    }
                }
                if (hoy == null) { Log.w("TpReloj", "sincronizar Huawei: no apareció Hoy"); return; }
                u.tap(hoy);
                Ui.sleep(2000);
                u.swipe(u.y(0.25), u.y(0.75), 500, 15000);   // deslizar hacia abajo y dejar que comparta
                Log.i("TpReloj", "sincronizar Huawei: listo");
            } catch (Throwable e) {
                Log.e("TpReloj", "sincronizar Huawei", e);
            } finally {
                performGlobalAction(GLOBAL_ACTION_HOME);
            }
        }, "tp-sync-huawei").start();
        return true;
    }
}
