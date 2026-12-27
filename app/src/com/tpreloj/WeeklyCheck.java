package com.tpreloj;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobScheduler;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONObject;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.temporal.TemporalAdjusters;

/**
 * Revisión diaria a la hora elegida en Ajustes (21:00 de inicio): baja TrainingPeaks en segundo plano y avisa
 * con una notificación si en lo que queda de la semana hay carreras sin pasar al reloj, si el
 * coach cambió alguna que ya estaba en el reloj o si quitó alguna. Avisa una sola vez por cada
 * cambio distinto.
 */
public class WeeklyCheck extends BroadcastReceiver {
    static final String CHANNEL = "semana";
    static final int JOB_ID = 21;
    static final String ACTION_CANCEL_AUTO = "com.tpreloj.CANCEL_AUTO", ACTION_PASS_NOW = "com.tpreloj.PASS_NOW";

    @Override public void onReceive(Context c, Intent i) {
        String a = i.getAction();
        if (ACTION_CANCEL_AUTO.equals(a)) { TpService.cancelAuto(c); return; }
        if (ACTION_PASS_NOW.equals(a)) { TpService.passNow(c); return; }
        if (Intent.ACTION_BOOT_COMPLETED.equals(a) || Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) {
            scheduleNext(c);
            return;
        }
        scheduleNext(c);                                     // la de mañana, por si esta falla
        runCheckNow(c);                                      // llegó la alarma
    }

    // --------------------------------------------------------------- horarios
    /** La próxima revisión a la hora elegida en Ajustes (21:00 si no se ha cambiado). */
    static long nextAt(Context c) {
        String at = c.getSharedPreferences("tp", Context.MODE_PRIVATE).getString("check_at", "21:00");
        int hh = 21, mm = 0;
        try { hh = Integer.parseInt(at.split(":")[0]); mm = Integer.parseInt(at.split(":")[1]); } catch (Exception ignored) { }
        LocalDateTime now = LocalDateTime.now();
        LocalDateTime t = now.toLocalDate().atTime(hh, mm);
        if (!t.isAfter(now)) t = t.plusDays(1);
        return t.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
    }

    static void setAlarm(Context c, long when) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, WeeklyCheck.class).setAction("com.tpreloj.CHECK"),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, when, pi);   // no exacta: puede llegar unos minutos después
        c.getSharedPreferences("tp", Context.MODE_PRIVATE).edit().putLong("next_check", when).apply();
        Log.i("TpReloj", "próxima revisión: " + new java.util.Date(when));
    }

    static void scheduleNext(Context c) { setAlarm(c, nextAt(c)); }

    static void runCheckNow(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(c, CheckJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setOverrideDeadline(15 * 60 * 1000L)
                .build());
    }

    /** Igual, pero en cuanto haya red (lo pide el launcher). */
    static void runCheckSoon(Context c) {
        JobScheduler js = (JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE);
        js.schedule(new JobInfo.Builder(JOB_ID, new ComponentName(c, CheckJob.class))
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setOverrideDeadline(1000L)
                .build());
    }

    // --------------------------------------------------------------- después de bajar los datos
    /** Decide si avisar. La siguiente revisión ya quedó programada para mañana a las 21:00. */
    static void evaluate(Context c, boolean fetched, String error) {
        SharedPreferences p = c.getSharedPreferences("tp", Context.MODE_PRIVATE);
        if (!fetched) {
            if ("login".equals(error) && !LocalDate.now().toString().equals(p.getString("login_notified", ""))) {
                notify(c, 2, "Tu sesión de TrainingPeaks venció", "Abre Strider y toca “Actualizar” para volver a entrar.", false);
                p.edit().putString("login_notified", LocalDate.now().toString()).apply();
            }
            return;
        }
        String today = LocalDate.now().toString();
        String sunday = LocalDate.now().with(TemporalAdjusters.nextOrSame(DayOfWeek.SUNDAY)).toString();
        int fresh = 0, changed = 0, removed = 0;
        StringBuilder key = new StringBuilder();
        try {
            JSONArray w = new JSONArray(p.getString("workouts", "[]"));
            JSONObject sent = new JSONObject(p.getString("sent", "{}"));
            JSONObject diff = Sent.diff(c, today);
            JSONArray ch = diff.getJSONArray("changed"), rm = diff.getJSONArray("removed");
            for (int i = 0; i < w.length(); i++) {
                String day = w.getJSONObject(i).getString("day");
                if (day.compareTo(today) < 0 || day.compareTo(sunday) > 0) continue;
                JSONObject run = Sent.runOf(w, day);
                if (run != w.getJSONObject(i)) continue;
                if (!sent.has(day)) { fresh++; key.append(day).append(':').append(Sent.sig(run)).append(' '); }
            }
            for (int i = 0; i < ch.length(); i++) {
                String day = ch.getString(i);
                if (day.compareTo(today) < 0 || day.compareTo(sunday) > 0) continue;
                changed++;
                key.append(day).append(":c").append(Sent.sig(Sent.runOf(w, day))).append(' ');
            }
            for (int i = 0; i < rm.length(); i++) {
                String day = rm.getString(i);
                if (day.compareTo(sunday) > 0) continue;
                removed++;
                key.append(day).append(":x ");
            }
        } catch (Exception e) {
            Log.e("TpReloj", "evaluate", e);
        }
        if (key.length() == 0 || key.toString().equals(p.getString("notified_key", ""))) return;
        String title;
        if (changed + removed == 0) title = fresh == 1 ? "1 carrera nueva esta semana" : fresh + " carreras nuevas esta semana";
        else if (fresh == 0 && removed == 0) title = changed == 1 ? "El coach cambió 1 carrera" : "El coach cambió " + changed + " carreras";
        else title = "Hubo cambios en TrainingPeaks";
        StringBuilder text = new StringBuilder();
        if (fresh > 0) text.append(fresh).append(fresh == 1 ? " nueva" : " nuevas");
        if (changed > 0) text.append(text.length() > 0 ? ", " : "").append(changed).append(changed == 1 ? " cambiada" : " cambiadas");
        if (removed > 0) text.append(text.length() > 0 ? ", " : "").append(removed).append(removed == 1 ? " quitada" : " quitadas");
        int mins = Math.max(1, (fresh + changed) * 3);
        if ("auto".equals(p.getString("auto", "notify")) && fresh + changed > 0) {
            // Modo automático: se pasan solos la próxima vez que desbloquees el teléfono (TpService).
            p.edit().putBoolean("auto_pending", true).apply();
            text.append(". Se pasarán al reloj cuando desbloquees el teléfono (~").append(mins).append(" min).");
            notify(c, 1, title, text.toString(), true);
        } else {
            text.append(". Toca para actualizar el reloj (~").append(mins).append(" min, no uses el teléfono mientras).");
            notify(c, 1, title, text.toString(), true);
        }
        p.edit().putString("notified_key", key.toString()).apply();
    }

    static void notify(Context c, int id, String title, String text, boolean sendWeek) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Entrenamientos de la semana", NotificationManager.IMPORTANCE_DEFAULT));
        Notification.Builder n = new Notification.Builder(c, CHANNEL)
                .setSmallIcon(R.drawable.ic_stat)
                .setColor(Notif.ORANGE)
                .setContentTitle(title)
                .setContentText(text)
                .setStyle(new Notification.BigTextStyle().bigText(text))
                .setContentIntent(Notif.open(c, id, false))
                .setAutoCancel(true);
        if (sendWeek)
            n.addAction(new Notification.Action.Builder(
                    android.graphics.drawable.Icon.createWithResource(c, R.drawable.ic_stat), "Pasar al reloj",
                    Notif.open(c, 10 + id, true)).build());
        nm.notify(id, n.build());
    }
}
