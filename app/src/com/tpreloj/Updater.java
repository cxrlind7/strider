package com.tpreloj;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInstaller;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Actualizaciones desde GitHub Releases (github.com/cxrlind7/strider): busca la última versión una vez al día
 * y, si la pides, baja el APK y lo instala encima (se conservan tus datos; Android pide confirmar).
 */
class Updater {
    static final String REPO = "cxrlind7/strider";
    static volatile boolean checking, busy, checked;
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
            o.put("busy", busy);
            o.put("status", status);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }

    /** Baja el APK directo a una sesión del instalador de Android (sin archivos sueltos ni permisos de almacenamiento). */
    static void install(Context c) {
        if (busy || !newer(c)) return;
        busy = true;
        status = "Descargando…";
        new Thread(() -> {
            PackageInstaller.Session s = null;
            try {
                HttpURLConnection h = (HttpURLConnection) new URL(apkUrl).openConnection();
                h.setInstanceFollowRedirects(true);
                h.setConnectTimeout(20000);
                h.setReadTimeout(30000);
                if (h.getResponseCode() != 200) throw new Exception("descarga: " + h.getResponseCode());
                long total = h.getContentLengthLong();
                PackageInstaller pi = c.getPackageManager().getPackageInstaller();
                PackageInstaller.SessionParams sp = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
                sp.setAppPackageName(c.getPackageName());
                int id = pi.createSession(sp);
                s = pi.openSession(id);
                try (InputStream in = h.getInputStream(); OutputStream out = s.openWrite("strider.apk", 0, total > 0 ? total : -1)) {
                    byte[] buf = new byte[64 * 1024];
                    long done = 0;
                    int n;
                    while ((n = in.read(buf)) > 0) {
                        out.write(buf, 0, n);
                        done += n;
                        if (total > 0) status = "Descargando… " + (done * 100 / total) + " %";
                    }
                    s.fsync(out);
                }
                status = "Instalando… confirma en la ventana de Android.";
                Intent i = new Intent(c, Status.class);
                PendingIntent pend = PendingIntent.getBroadcast(c, id, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_MUTABLE);
                s.commit(pend.getIntentSender());
                s.close();
            } catch (Exception e) {
                Log.e("TpReloj", "actualizar", e);
                if (s != null) try { s.abandon(); } catch (Exception ignored) { }
                status = "No se pudo actualizar: " + e.getMessage();
                busy = false;
            }
        }, "strider-install").start();
    }

    static String read(InputStream in) throws Exception {
        java.io.ByteArrayOutputStream b = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close();
        return b.toString("UTF-8");
    }

    /** Respuesta del instalador: pedir confirmación, o avisar si falló. */
    public static class Status extends BroadcastReceiver {
        @Override public void onReceive(Context c, Intent i) {
            int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
            if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
                if (confirm != null) {
                    confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    try { c.startActivity(confirm); } catch (Exception e) { status = "Abre Strider y toca Actualizar otra vez."; busy = false; }
                }
                return;
            }
            busy = false;
            if (st == PackageInstaller.STATUS_SUCCESS) status = "¡Actualizado!";
            else {
                String m = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
                status = st == PackageInstaller.STATUS_FAILURE_ABORTED ? "Actualización cancelada." : "No se pudo instalar" + (m != null ? ": " + m : ".");
                Log.w("TpReloj", "instalador: " + st + " " + m);
            }
        }
    }
}
