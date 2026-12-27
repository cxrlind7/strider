package com.tpreloj;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;

/** Notificaciones: avance mientras se arma la rutina y resultado al final. */
class Notif {
    static final String CH_PROGRESS = "progreso", CH_RESULT = "resultado";
    static final int ID_JOB = 3;
    static final int ORANGE = Color.parseColor("#E8622C");
    static Context ctx;
    static long lastAt;

    static NotificationManager nm(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CH_PROGRESS, "Pasando al reloj", NotificationManager.IMPORTANCE_LOW));
        nm.createNotificationChannel(new NotificationChannel(CH_RESULT, "Resultado", NotificationManager.IMPORTANCE_DEFAULT));
        return nm;
    }

    static PendingIntent open(Context c, int req, boolean sendWeek) {
        Intent i = new Intent(c, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        if (sendWeek) i.putExtra("sendWeek", true);
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    static void progress(int pct, String step) {
        Context c = ctx;
        if (c == null) return;
        long now = System.currentTimeMillis();
        if (now - lastAt < 700 && pct < 99) return;          // no saturar al sistema
        lastAt = now;
        try {
            nm(c).notify(ID_JOB, new Notification.Builder(c, CH_PROGRESS)
                    .setSmallIcon(R.drawable.ic_stat).setColor(ORANGE)
                    .setContentTitle("Pasando al reloj · " + pct + "%")
                    .setContentText(step)
                    .setProgress(100, pct, false)
                    .setOngoing(true).setOnlyAlertOnce(true)
                    .setContentIntent(open(c, 3, false))
                    .build());
        } catch (Exception ignored) { }
    }

    static void done(boolean ok, String text) {
        Context c = ctx;
        if (c == null) return;
        try {
            nm(c).notify(ID_JOB, new Notification.Builder(c, CH_RESULT)
                    .setSmallIcon(R.drawable.ic_stat).setColor(ok ? Color.parseColor("#46B276") : Color.parseColor("#E0644F"))
                    .setContentTitle(ok ? "Listo en el reloj" : "No se pudo terminar")
                    .setContentText(text)
                    .setStyle(new Notification.BigTextStyle().bigText(text))
                    .setAutoCancel(true)
                    .setContentIntent(open(c, 4, false))
                    .build());
        } catch (Exception ignored) { }
    }
}
