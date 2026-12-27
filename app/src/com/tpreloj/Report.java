package com.tpreloj;

import android.content.Context;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.util.DisplayMetrics;

import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.List;
import java.util.Locale;

/** Reporte de un error para mandarlo por WhatsApp: teléfono, versiones, dónde falló y qué había en pantalla. */
class Report {
    static final int MAX_NODES = 250;

    static String build(Context c, Throwable e, String what, List<Ui.N> screen) {
        StringBuilder r = new StringBuilder();
        r.append("Strider ").append(version(c, c.getPackageName())).append(" · reporte de error\n");
        r.append("Fecha: ").append(new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(new Date())).append('\n');
        r.append("Teléfono: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
                .append(" · Android ").append(Build.VERSION.RELEASE).append(" (SDK ").append(Build.VERSION.SDK_INT).append(')');
        String emui = prop("ro.build.version.emui"), harmony = prop("hw_sc.build.platform.version");
        if (!emui.isEmpty()) r.append(" · ").append(emui);
        if (!harmony.isEmpty()) r.append(" · HarmonyOS ").append(harmony);
        r.append('\n');
        DisplayMetrics m = new DisplayMetrics();
        ((android.view.WindowManager) c.getSystemService(Context.WINDOW_SERVICE)).getDefaultDisplay().getRealMetrics(m);
        r.append("Pantalla: ").append(m.widthPixels).append('x').append(m.heightPixels)
                .append(" · densidad ").append(m.densityDpi).append(" · letra ").append(c.getResources().getConfiguration().fontScale).append('\n');
        r.append("Huawei Health: ").append(version(c, "com.huawei.health")).append('\n');
        r.append("Idioma: ").append(Locale.getDefault()).append('\n');
        r.append("\nQué hacía: ").append(what).append('\n');
        r.append("Error: ").append(e.getClass().getSimpleName()).append(": ").append(e.getMessage()).append('\n');
        r.append("Dónde:");
        int k = 0;
        for (StackTraceElement s : e.getStackTrace())
            if (s.getClassName().startsWith("com.tpreloj") && k++ < 8)
                r.append("\n  ").append(s.getClassName().replace("com.tpreloj.", "")).append('.')
                        .append(s.getMethodName()).append(':').append(s.getLineNumber());
        r.append("\n\nPasos:\n");
        synchronized (Job.class) { for (String s : Job.log) r.append("  ").append(s).append('\n'); }
        if (screen != null) {
            r.append("\nPantalla al fallar (").append(screen.size()).append(" elementos):\n");
            int n = 0;
            for (Ui.N x : screen) {
                if (x.text.isEmpty() && x.desc.isEmpty() && x.id.isEmpty()) continue;
                if (n++ >= MAX_NODES) { r.append("  …\n"); break; }
                r.append("  ").append(x).append('\n');
            }
        }
        return r.toString();
    }

    /** Lo que hay en pantalla en este momento (nunca falla). */
    static List<Ui.N> screen(android.accessibilityservice.AccessibilityService s) {
        try { return new Ui(s).dump(); } catch (Throwable t) { return null; }
    }

    static String version(Context c, String pkg) {
        try {
            PackageInfo p = c.getPackageManager().getPackageInfo(pkg, 0);
            return p.versionName + " (" + (Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode) + ")";
        } catch (Exception e) {
            return "no instalado";
        }
    }

    static String prop(String key) {
        try {
            Object v = Class.forName("android.os.SystemProperties").getMethod("get", String.class).invoke(null, key);
            return v == null ? "" : v.toString();
        } catch (Throwable t) {
            return "";
        }
    }
}
