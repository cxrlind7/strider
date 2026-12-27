package com.tpreloj;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Iterator;
import java.util.Locale;

/**
 * Qué carreras ya están en el reloj y si TrainingPeaks cambió desde entonces.
 * "sent" = {día: "dd/MM HH:mm"}; "sentsig" = {día: firma del entreno tal como se pasó}.
 */
class Sent {
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("tp", Context.MODE_PRIVATE); }

    static JSONObject obj(SharedPreferences p, String k) {
        try { return new JSONObject(p.getString(k, "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static JSONArray workouts(SharedPreferences p) {
        try { return new JSONArray(p.getString("workouts", "[]")); } catch (Exception e) { return new JSONArray(); }
    }

    /** La carrera con estructura de ese día (las que se pueden pasar al reloj), o null. */
    static JSONObject runOf(JSONArray w, String day) {
        for (int i = 0; i < w.length(); i++) {
            JSONObject x = w.optJSONObject(i);
            if (x != null && day.equals(x.optString("day")) && x.optString("sport", "run").equals("run")
                    && x.has("structure") && !x.isNull("structure")) return x;
        }
        return null;
    }

    static String sig(JSONObject w) {
        return Integer.toHexString((w.optString("title") + "|" + w.optString("description") + "|"
                + String.valueOf(w.opt("structure"))).hashCode());
    }

    static synchronized void mark(Context c, String day) {
        SharedPreferences p = prefs(c);
        try {
            JSONObject sent = obj(p, "sent"), sigs = obj(p, "sentsig");
            sent.put(day, new SimpleDateFormat("dd/MM HH:mm", Locale.US).format(new Date()));
            JSONObject w = runOf(workouts(p), day);
            if (w != null) sigs.put(day, sig(w));
            p.edit().putString("sent", sent.toString()).putString("sentsig", sigs.toString()).apply();
        } catch (Exception ignored) { }
    }

    /** Ya no están en el reloj (la limpieza borró sus rutinas). */
    static synchronized void forget(Context c, JSONArray days) {
        SharedPreferences p = prefs(c);
        JSONObject sent = obj(p, "sent"), sigs = obj(p, "sentsig");
        for (int i = 0; i < days.length(); i++) { sent.remove(days.optString(i)); sigs.remove(days.optString(i)); }
        p.edit().putString("sent", sent.toString()).putString("sentsig", sigs.toString()).apply();
    }

    /**
     * Compara lo pasado con TrainingPeaks. Devuelve {changed:[días], removed:[días]}:
     * changed = el coach editó la carrera; removed = ya no hay carrera ese día (desde 'from').
     * Las pasadas antes de que existiera la firma toman la firma actual.
     */
    static synchronized JSONObject diff(Context c, String from) {
        SharedPreferences p = prefs(c);
        JSONArray w = workouts(p), changed = new JSONArray(), removed = new JSONArray();
        JSONObject sent = obj(p, "sent"), sigs = obj(p, "sentsig");
        boolean dirty = false;
        for (Iterator<String> it = sent.keys(); it.hasNext(); ) {
            String day = it.next();
            JSONObject x = runOf(w, day);
            if (x == null) {
                if (day.compareTo(from) >= 0) removed.put(day);
                continue;
            }
            String now = sig(x), then = sigs.optString(day, "");
            if (then.isEmpty()) {
                try { sigs.put(day, now); } catch (Exception ignored) { }
                dirty = true;
            } else if (!then.equals(now)) changed.put(day);
        }
        if (dirty) p.edit().putString("sentsig", sigs.toString()).apply();
        JSONObject o = new JSONObject();
        try { o.put("changed", changed); o.put("removed", removed); } catch (Exception ignored) { }
        return o;
    }
}
