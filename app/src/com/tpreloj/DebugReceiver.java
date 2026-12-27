package com.tpreloj;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Base64;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;

/**
 * Solo para probar desde la PC (exige el permiso DUMP, que solo tiene adb shell):
 *   am broadcast -a com.tpreloj.DEBUG_RUN -n com.tpreloj/.DebugReceiver --es plan_b64 ... --es day 2026-11-08
 *   am broadcast -a com.tpreloj.DEBUG_RUN -n com.tpreloj/.DebugReceiver --es workouts_b64 ...
 */
public class DebugReceiver extends BroadcastReceiver {
    static String b64(Intent i, String k) {
        String v = i.getStringExtra(k);
        return v == null ? null : new String(Base64.decode(v, Base64.DEFAULT), java.nio.charset.StandardCharsets.UTF_8);
    }

    static void rawWalk(android.view.accessibility.AccessibilityNodeInfo n, String pad) {
        if (n == null) return;
        android.graphics.Rect r = new android.graphics.Rect();
        n.getBoundsInScreen(r);
        Log.i("TpDump", pad + n.getViewIdResourceName() + " '" + n.getText() + "' " + r.toShortString()
                + " vis=" + n.isVisibleToUser() + " hijos=" + n.getChildCount());
        for (int k = 0; k < n.getChildCount(); k++) rawWalk(n.getChild(k), pad + " ");
    }

    @Override public void onReceive(Context c, Intent i) {
        try {
            String w = b64(i, "workouts_b64");
            if (w != null) {
                new JSONArray(w);   // valida
                c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().putString("workouts", w)
                        .putString("updated", new SimpleDateFormat("dd/MM HH:mm", Locale.US).format(new Date()) + " (PC)")
                        .apply();
                Log.i("TpReloj", "debug: workouts cargados");
                return;
            }
            String z = b64(i, "zones_b64");                // restaurar "Mis zonas" (respaldo desde la PC)
            if (z != null) {
                new JSONObject(z);
                c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().putString("zones", z).apply();
                Log.i("TpReloj", "debug: zonas restauradas");
                return;
            }
            if (i.hasExtra("demo")) {                      // semana de ejemplo (capturas para el README)
                c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().putBoolean("demo", i.getBooleanExtra("demo", false)).apply();
                return;
            }
            if (i.hasExtra("forget_sent")) {               // todas las carreras como "por pasar"
                c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().remove("sent").remove("sentsig").apply();
                Log.i("TpReloj", "debug: sent borrado");
                return;
            }
            String cl = b64(i, "cleanup_b64");             // {day, keep:[...]}: keep vacío = borrar todas las de la app
            if (cl != null) {
                TpService s = TpService.instance;
                Log.i("TpReloj", "debug cleanup started=" + (s != null && s.runCleanup(new JSONObject(cl))));
                return;
            }
            if (i.hasExtra("check_now")) {                 // correr la revisión diaria ahora
                if (i.getBooleanExtra("reset_week", false))
                    c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().remove("notified_key").apply();
                if (i.getBooleanExtra("reset_sent", false))
                    c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().remove("sent").apply();
                if (i.getBooleanExtra("eval_only", false)) {   // sin bajar de TrainingPeaks
                    WeeklyCheck.evaluate(c, true, null);
                    Log.i("TpReloj", "debug: evaluación hecha");
                    return;
                }
                WeeklyCheck.runCheckNow(c);
                Log.i("TpReloj", "debug: revisión diaria lanzada");
                return;
            }
            if (i.hasExtra("tap")) {                       // "x,y"
                TpService s = TpService.instance;
                String[] xy = i.getStringExtra("tap").split(",");
                new Thread(() -> {
                    Ui u = new Ui(s);
                    u.tap(Integer.parseInt(xy[0]), Integer.parseInt(xy[1]), 0);
                    Log.i("TpDump", "tap hecho " + u.lastGesture);
                }).start();
                return;
            }
            if (i.hasExtra("dump")) {                      // qué ve el servicio en pantalla
                TpService s = TpService.instance;
                if (s == null) return;
                if (i.getBooleanExtra("all", false)) {          // también lo que no se ve, con su estado
                    new Thread(() -> {
                        for (android.view.accessibility.AccessibilityWindowInfo win : s.getWindows())
                            rawWalk(win.getRoot(), "");
                        Log.i("TpDump", "--- fin");
                    }).start();
                    return;
                }
                new Thread(() -> {
                    for (Ui.N n : new Ui(s).dump())
                        if (!n.text.isEmpty() || !n.desc.isEmpty() || !n.id.isEmpty())
                            Log.i("TpDump", n.toString());
                    Log.i("TpDump", "--- fin");
                }).start();
                return;
            }
            String p = b64(i, "plan_b64");
            if (p != null) {
                TpService s = TpService.instance;
                if (s == null) { Log.w("TpReloj", "servicio de accesibilidad apagado"); return; }
                Log.i("TpReloj", "debug run started=" + s.run(new JSONObject(p), i.getStringExtra("day")));
            }
        } catch (Exception e) {
            Log.e("TpReloj", "debug", e);
        }
    }
}
