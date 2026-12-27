package com.tpreloj;

import android.accessibilityservice.AccessibilityService;
import android.accessibilityservice.GestureDescription;
import android.graphics.Path;
import android.graphics.Rect;
import android.os.Bundle;
import android.util.DisplayMetrics;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityWindowInfo;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Lee la pantalla y toca, igual que hw.py pero desde el propio teléfono. */
class Ui {
    static final String PKG = "com.huawei.health:id/";

    static class N {
        String id = "", text = "", desc = "";
        Rect r = new Rect();
        AccessibilityNodeInfo node;
        int cx() { return r.centerX(); }
        int cy() { return r.centerY(); }
        int h() { return r.height(); }
        @Override public String toString() { return "<" + id + " '" + (text.isEmpty() ? desc : text) + "' " + r.toShortString() + ">"; }
    }

    interface Pred { boolean test(List<N> n); }

    final AccessibilityService svc;
    final int W, H;

    Ui(AccessibilityService svc) {
        this.svc = svc;
        // Tamaño REAL de la pantalla (con barras), igual que las coordenadas de los elementos.
        DisplayMetrics m = new DisplayMetrics();
        ((android.view.WindowManager) svc.getSystemService(android.content.Context.WINDOW_SERVICE))
                .getDefaultDisplay().getRealMetrics(m);
        W = m.widthPixels;
        H = m.heightPixels;
    }

    /** Coordenada vertical como fracción de la pantalla (calibrado en 1080x2424). */
    int y(double frac) { return (int) (H * frac); }
    int x(double frac) { return (int) (W * frac); }

    // ------------------------------------------------------------ lectura
    List<N> dump() {
        List<N> out = new ArrayList<>();
        List<AccessibilityWindowInfo> wins = svc.getWindows();
        boolean any = false;
        for (AccessibilityWindowInfo w : wins) {
            AccessibilityNodeInfo root = w.getRoot();
            if (root == null) continue;
            CharSequence pkg = root.getPackageName();
            if (pkg == null || !pkg.toString().equals("com.huawei.health")) continue;
            walk(root, out);
            any = true;
        }
        if (!any) {
            AccessibilityNodeInfo root = svc.getRootInActiveWindow();
            if (root != null) walk(root, out);
        }
        return out;
    }

    private void walk(AccessibilityNodeInfo n, List<N> out) { walk(n, out, false, null, 0); }

    private void walk(AccessibilityNodeInfo n, List<N> out, boolean parentOk, Rect parentRect, int depth) {
        if (n == null) return;
        N x = new N();
        String id = n.getViewIdResourceName();
        x.id = id == null ? "" : id.replace(PKG, "");
        x.text = n.getText() == null ? "" : n.getText().toString();
        x.desc = n.getContentDescription() == null ? "" : n.getContentDescription().toString();
        n.getBoundsInScreen(x.r);
        x.node = n;
        // Solo lo que de verdad está en pantalla (Huawei deja páginas enteras escondidas fuera de ella).
        // En algunos EMUI los textos de la barra de abajo dicen "no visible" aunque se ven: se aceptan
        // elementos chicos a 1-2 niveles de uno visible y dentro de él (una página escondida no es chica).
        boolean ok = n.isVisibleToUser();
        int hidden = ok ? 0 : depth + 1;
        if (!ok) ok = parentOk && hidden <= 2 && parentRect != null && parentRect.contains(x.r)
                && (long) x.r.width() * x.r.height() < (long) W * H / 4;
        if (ok && x.r.width() > 0 && x.r.height() > 0 && x.r.left >= 0 && x.r.top >= 0)
            out.add(x);
        for (int i = 0; i < n.getChildCount(); i++) walk(n.getChild(i), out, ok, x.r, hidden);
    }

    static List<N> find(List<N> nodes, String id, String text, String desc) {
        List<N> r = new ArrayList<>();
        for (N n : nodes) {
            if (id != null && !n.id.equals(id)) continue;
            if (text != null && !n.text.equals(text)) continue;
            if (desc != null && !n.desc.equals(desc)) continue;
            r.add(n);
        }
        return r;
    }

    static boolean has(List<N> nodes, String id, String text, String desc) {
        return !find(nodes, id, text, desc).isEmpty();
    }

    // ------------------------------------------------------------ acciones
    String lastGesture = "";

    private boolean gesture(GestureDescription g) {
        final CountDownLatch done = new CountDownLatch(1);
        final boolean[] ok = {false};
        boolean sent = svc.dispatchGesture(g, new AccessibilityService.GestureResultCallback() {
            @Override public void onCompleted(GestureDescription d) { ok[0] = true; done.countDown(); }
            @Override public void onCancelled(GestureDescription d) { done.countDown(); }
        }, null);
        if (!sent) { lastGesture = "no enviado"; return false; }
        boolean fin = false;
        try { fin = done.await(6, TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
        lastGesture = !fin ? "sin respuesta" : ok[0] ? "completado" : "cancelado";
        return ok[0];
    }

    void tap(int x, int y, long waitMs) {
        x = Math.max(1, Math.min(W - 2, x));
        y = Math.max(1, Math.min(H - 2, y));
        Path p = new Path();
        p.moveTo(x, y);
        gesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, 100)).build());
        sleep(waitMs);
    }

    /** Intento 0, 2, 4…: presionar (acción); intento 1, 3…: toque en pantalla. */
    void tap(N n, int attempt) {
        if (attempt % 2 == 0) tap(n.cx(), n.cy(), 400);   // primero el toque en pantalla, como adb
        else press(n);
    }

    void tap(N n) { tap(n, 0); }

    /** "Presiona" el elemento (acción de accesibilidad) y, si no se puede, lo toca en pantalla. */
    void press(N n) {
        AccessibilityNodeInfo c = n.node;
        for (int i = 0; c != null && i < 4 && !c.isClickable(); i++) c = c.getParent();
        if (c != null && c.isClickable()) {
            Rect r = new Rect();
            c.getBoundsInScreen(r);
            // solo si el elemento presionable es el mismo botón (no toda la tarjeta o la lista)
            if (r.contains(n.cx(), n.cy()) && r.width() < W * 0.9 && c.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
                sleep(400);
                return;
            }
        }
        tap(n.cx(), n.cy(), 400);
    }

    void taps(int x, int y, int count) {
        for (int i = 0; i < count; i++) tap(x, y, 90);
    }

    void swipe(int y1, int y2, long ms, long waitMs) {
        Path p = new Path();
        p.moveTo(W / 2f, y1);
        p.lineTo(W / 2f, y2);
        gesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build());
        sleep(waitMs);
    }

    void swipeH(int x1, int x2, int y, long ms, long waitMs) {
        Path p = new Path();
        p.moveTo(x1, y);
        p.lineTo(x2, y);
        gesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, ms)).build());
        sleep(waitMs);
    }

    /** Mantener presionado y arrastrar (para meter un paso dentro de una serie). */
    void drag(int x1, int y1, int x2, int y2) {
        // Un solo trazo. La velocidad es pareja a lo largo del camino, así que el "mantener
        // presionado" se logra temblando 1 px en el mismo lugar (cuenta como quieto para Android).
        double dist = Math.hypot(x2 - x1, y2 - y1);
        long moveMs = 900, holdMs = 1300, endMs = 500;
        double pxPerMs = dist / moveMs;
        int holdJitters = (int) Math.max(4, holdMs * pxPerMs / 2);
        int endJitters = (int) Math.max(2, endMs * pxPerMs / 2);
        Path p = new Path();
        p.moveTo(x1, y1);
        for (int i = 0; i < holdJitters; i++) { p.lineTo(x1 + 1, y1); p.lineTo(x1, y1); }
        p.lineTo(x2, y2);
        for (int i = 0; i < endJitters; i++) { p.lineTo(x2 + 1, y2); p.lineTo(x2, y2); }
        gesture(new GestureDescription.Builder()
                .addStroke(new GestureDescription.StrokeDescription(p, 0, moveMs + holdMs + endMs)).build());
        sleep(800);
    }

    void back(long waitMs) {
        svc.performGlobalAction(AccessibilityService.GLOBAL_ACTION_BACK);
        sleep(waitMs);
    }

    /** Escribe directo en el campo (sin teclado). */
    boolean setText(N n, String text) {
        Bundle b = new Bundle();
        b.putCharSequence(AccessibilityNodeInfo.ACTION_ARGUMENT_SET_TEXT_CHARSEQUENCE, text);
        AccessibilityNodeInfo node = n.node;
        while (node != null && !node.isEditable()) node = node.getParent();
        if (node == null) node = n.node;
        node.performAction(AccessibilityNodeInfo.ACTION_FOCUS);
        return node.performAction(AccessibilityNodeInfo.ACTION_SET_TEXT, b);
    }

    static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) { }
    }
}
