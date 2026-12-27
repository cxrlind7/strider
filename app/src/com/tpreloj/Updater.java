package com.tpreloj;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Actualizaciones desde GitHub Releases (github.com/cxrlind7/strider): busca la última versión una vez al día
 * y, si la pides, abre la descarga del APK nuevo.
 */
class Updater {
    static final String REPO = "cxrlind7/strider";
    static volatile boolean checking, checked;
    static volatile String latest = "", notes = "", apkUrl = "", status = "";

    static String current(Context c) {
        try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception e) { return "0"; }
    }

    /** "2.10" > "2.9"; ignora la "v" de la etiqueta. */
    static int compare(String a, String b) {
        String[] x = a.replaceAll("[^0-9.]", "").split("\\."), y = b.replaceAll("[^0-9.]", "").split("\\.");
        for (int i = 0; i < Math.max(x.length, y.length); i++) {
            int p = i < x.length && !x[i].isEmpty() ? Integer.parseInt(x[i]) : 0;
            int q = i < y.length && !y[i].isEmpty() ? Integer.parseInt(y[i]) : 0;
            if (p != q) return Integer.compare(p, q);
        }
        return 0;
    }

    static boolean newer(Context c) { return !latest.isEmpty() && !apkUrl.isEmpty() && compare(latest, current(c)) > 0; }

    static void check(Context c, boolean force) {
        SharedPreferences p = c.getSharedPreferences("tp", Context.MODE_PRIVATE);
        latest = p.getString("upd_latest", latest);
        notes = p.getString("upd_notes", notes);
        apkUrl = p.getString("upd_url", apkUrl);
        long last = p.getLong("upd_checked", 0);
        if (checking || (!force && System.currentTimeMillis() - last < 20 * 3600_000L)) return;
        checking = true;
        if (force) status = "Buscando…";
        new Thread(() -> {
            try {
                HttpURLConnection h = (HttpURLConnection) new URL("https://api.github.com/repos/" + REPO + "/releases/latest").openConnection();
                h.setRequestProperty("Accept", "application/vnd.github+json");
                h.setConnectTimeout(15000);
                h.setReadTimeout(15000);
                if (h.getResponseCode() != 200) throw new Exception("GitHub respondió " + h.getResponseCode());
                JSONObject o = new JSONObject(read(h.getInputStream()));
                String url = "";
                JSONArray as = o.optJSONArray("assets");
                for (int i = 0; as != null && i < as.length(); i++) {
                    JSONObject a = as.getJSONObject(i);
                    if (a.optString("name").toLowerCase().endsWith(".apk")) { url = a.optString("browser_download_url"); break; }
                }
                latest = o.optString("tag_name").replaceFirst("^v", "");
                notes = o.optString("body", "").trim();
                if (notes.length() > 400) notes = notes.substring(0, 400) + "…";
                apkUrl = url;
                p.edit().putString("upd_latest", latest).putString("upd_notes", notes).putString("upd_url", apkUrl)
                        .putLong("upd_checked", System.currentTimeMillis()).apply();
                checked = true;
                if (force) status = newer(c) ? "" : "Ya tienes la versión más reciente.";
                Log.i("TpReloj", "actualización: última " + latest + ", esta " + current(c));
            } catch (Exception e) {
                Log.w("TpReloj", "actualización: " + e);
                if (force) status = "No pude revisar: " + e.getMessage();
            }
            checking = false;
        }, "strider-update").start();
    }

    static String info(Context c) {
        try {
            JSONObject o = new JSONObject();
            o.put("current", current(c));
            o.put("latest", latest);
            o.put("notes", notes);
            o.put("newer", newer(c));
            o.put("checking", checking);
            o.put("checked", checked);
            o.put("busy", false);
            o.put("status", status);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    /**
     * Abre la descarga del APK en el navegador; Android lo instala encima (se conservan tus datos).
     * Strider no instala nada por su cuenta: con el permiso de accesibilidad, Play Protect lo toma por dañino.
     */
    static void install(Context c) {
        if (!newer(c)) return;
        Intent i = new Intent(Intent.ACTION_VIEW, android.net.Uri.parse(apkUrl)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            c.startActivity(i);
            status = "Se abrió la descarga. Cuando termine, toca el archivo y luego Actualizar.";
        } catch (Exception e) {
            status = "Abre github.com/" + REPO + "/releases y descarga Strider.apk.";
        }
    }

    static String read(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toString("UTF-8");
    }
}
