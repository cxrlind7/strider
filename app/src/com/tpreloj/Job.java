package com.tpreloj;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/** Estado del entrenamiento que se está pasando (lo lee la interfaz). */
class Job {
    static boolean running;
    /** Hasta cuándo otra app (Despertar) está usando Huawei Health; tp2hw no empieza mientras tanto. */
    static volatile long lockedUntil;

    static boolean busy() { return running || System.currentTimeMillis() < lockedUntil; }
    static Boolean ok;
    static String day = "", step = "";
    static int progress;
    static String prefix = "";
    static final List<String> log = new ArrayList<>();

    static synchronized void start(String d) {
        running = true; ok = null; day = d; step = "Abriendo Huawei Health…"; progress = 2;
        if (Notif.ctx != null) Notif.ctx.getSharedPreferences("tp", 0).edit().putBoolean("auto_pending", false).apply();
        log.clear();
    }

    static synchronized void progress(int p, String s) {
        progress = p; step = prefix + s; log.add(prefix + s);
        Notif.progress(p, prefix + s);
        android.util.Log.i("TpReloj", p + "% " + s);
    }

    static synchronized void finish(boolean success, String s) {
        running = false; ok = success; step = s;
        if (success) progress = 100;
        log.add(s);
        Notif.done(success, s);
        android.util.Log.i("TpReloj", (success ? "OK " : "FALLO ") + s);
    }

    static synchronized void addLog(String s) { log.add(s); }

    static synchronized String json() {
        try {
            JSONObject o = new JSONObject();
            o.put("running", running);
            o.put("ok", ok == null ? JSONObject.NULL : ok);
            o.put("day", day);
            o.put("step", step);
            o.put("progress", progress);
            o.put("log", new JSONArray(log));
            return o.toString();
        } catch (Exception e) {
            return "{}";
        }
    }
}
