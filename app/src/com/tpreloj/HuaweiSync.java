package com.tpreloj;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/** Despertar pide "sincronizar Huawei" (com.tpreloj.SYNC_HUAWEI) cuando tu noche no le ha llegado. */
public class HuaweiSync extends BroadcastReceiver {
    @Override public void onReceive(Context c, Intent i) {
        TpService s = TpService.instance;
        if (s == null) { Log.w("TpReloj", "sincronizar Huawei: el permiso de accesibilidad está apagado"); return; }
        Log.i("TpReloj", "sincronizar Huawei pedido por " + i.getStringExtra("from") + ": " + (s.syncHuawei() ? "empezó" : "ocupado"));
    }
}
