package com.tpreloj;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.Bundle;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Lectura para Despertar (misma firma; permiso signature):
 *   content://com.tpreloj.workouts/day/AAAA-MM-DD  → columna json: arreglo con los entrenos de ese día
 *   call("lock", minutos) → true si Huawei Health estaba libre; tp2hw no empieza hasta call("unlock")
 */
public class WorkoutProvider extends ContentProvider {
    @Override public boolean onCreate() { return true; }

    @Override
    public Cursor query(Uri uri, String[] p, String s, String[] a, String o) {
        MatrixCursor c = new MatrixCursor(new String[]{"json"});
        if (uri.getPathSegments().size() == 2 && "day".equals(uri.getPathSegments().get(0))) {
            String day = uri.getPathSegments().get(1);
            JSONArray all = Sent.workouts(Sent.prefs(getContext())), out = new JSONArray();
            for (int i = 0; i < all.length(); i++) {
                JSONObject w = all.optJSONObject(i);
                if (w != null && day.equals(w.optString("day"))) out.put(w);
            }
            c.addRow(new Object[]{out.toString()});
        }
        return c;
    }

    @Override
    public Bundle call(String method, String arg, Bundle extras) {
        Bundle r = new Bundle();
        synchronized (Job.class) {
            if ("lock".equals(method)) {
                boolean free = !Job.busy();
                if (free) Job.lockedUntil = System.currentTimeMillis() + 60_000L * (arg == null ? 10 : Integer.parseInt(arg));
                r.putBoolean("ok", free);
            } else if ("refresh".equals(method)) {
                // Desde el mosaico de Mosaico: bajar TrainingPeaks ya (con la sesión guardada).
                WeeklyCheck.runCheckSoon(getContext());
                r.putBoolean("ok", true);
            } else if ("unlock".equals(method)) {
                Job.lockedUntil = 0;
                r.putBoolean("ok", true);
            }
        }
        return r;
    }

    @Override public String getType(Uri uri) { return null; }
    @Override public Uri insert(Uri uri, ContentValues v) { return null; }
    @Override public int delete(Uri uri, String s, String[] a) { return 0; }
    @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
