package com.tpreloj;

import android.content.Intent;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

import static com.tpreloj.Ui.N;
import static com.tpreloj.Ui.find;
import static com.tpreloj.Ui.has;

/**
 * Arma la rutina en Huawei Health. Es la misma lógica de tp2huawei.py:
 * espera a que aparezca cada pantalla en lugar de pausas fijas.
 */
class Builder {
    final TpService svc;
    final Ui ui;

    Builder(TpService svc) {
        this.svc = svc;
        this.ui = new Ui(svc);
    }

    static class Fail extends RuntimeException {
        Fail(String m) { super(m); }
    }

    // ------------------------------------------------------------- esperas
    List<N> waitFor(Ui.Pred p, long timeoutMs, String what) {
        long end = System.currentTimeMillis() + timeoutMs;
        while (true) {
            List<N> n = ui.dump();
            if (p.test(n)) return n;
            if (System.currentTimeMillis() > end) throw new Fail("No apareció " + what);
            if (dismissPopup(n)) continue;
            Ui.sleep(200);
        }
    }

    // Anuncios y ventanas de Huawei (promociones, encuestas, "califícanos") que estorban.
    static final String[] POPUP_CLOSE = {"Cerrar", "Omitir", "Ahora no", "Más tarde", "No, gracias", "Saltar", "Ignorar"};
    long lastPopup;

    boolean dismissPopup(List<N> n) {
        if (System.currentTimeMillis() - lastPopup < 1500) return false;
        for (String t : POPUP_CLOSE)
            for (N x : find(n, null, t, null)) {
                if (x.id.startsWith("hwappbarpattern")) continue;
                svc.log("Cerrando ventana emergente: " + t);
                ui.tap(x);
                lastPopup = System.currentTimeMillis();
                return true;
            }
        for (N x : n)
            if (x.id.startsWith("hwappbarpattern")) continue;   // la X de la barra del editor: cerrarla tira la rutina
            else if (x.desc.equals("Cerrar") || x.id.equals("iv_close") || x.id.equals("close_btn") || x.id.equals("btn_close")) {
                svc.log("Cerrando ventana emergente: " + x.id);
                ui.tap(x);
                lastPopup = System.currentTimeMillis();
                return true;
            }
        return false;
    }

    void tapFirst(List<N> n, String id, String text, String desc) { tapFirst(n, id, text, desc, 0); }

    void tapFirst(List<N> n, String id, String text, String desc, int attempt) {
        List<N> f = find(n, id, text, desc);
        if (f.isEmpty()) throw new Fail("No encontré " + (id != null ? id : text != null ? text : desc));
        ui.tap(f.get(0), attempt);
    }

    List<N> clickUntil(String id, String text, String desc, Ui.Pred p, String what, long settle) {
        waitFor(n -> has(n, id, text, desc), 8000, what);
        Ui.sleep(settle);
        List<N> n = ui.dump();
        for (int i = 0; i < 4; i++) {
            tapFirst(n, id, text, desc, 0);
            try {
                return waitFor(p, 4000, what);
            } catch (Fail e) {
                n = ui.dump();
                if (!has(n, id, text, desc)) throw e;
            }
        }
        throw new Fail("No apareció " + what);
    }

    static boolean noDialog(List<N> n) {
        return !has(n, "choiceRadio", null, null) && !has(n, "dialog_btn_positive", null, null);
    }

    List<N> visible(List<N> n, String id) {
        List<N> r = new ArrayList<>();
        for (N x : find(n, id, null, null)) if (x.h() > ui.H * 0.041) r.add(x);
        return r;
    }

    static int num(String t) {
        String d = t.replaceAll("[^0-9]", "");
        return d.isEmpty() ? 0 : Integer.parseInt(d);
    }

    // ------------------------------------------------------------- navegación
    /** Abre una rutina nueva. Devuelve si ya existía una con ese nombre (y borra restos de 'temp'). */
    boolean openEditor(String name, String temp) {
        openList();
        deleteRoutine(temp);                         // resto de un intento anterior
        boolean exists = has(ui.dump(), "tv_fe_name", name, null);
        clickUntil(null, "NUEVA", null, x -> has(x, null, "Nueva rutina de carrera", null), "el editor", 800);
        return exists;
    }

    /** Encabezados de la pestaña Carrera: "Mis rutinas de carrera" (Huawei Health ≤ 16) o "Rutinas recomendadas" (17, dic 2026). */
    static final String OLD_HEAD = "Mis rutinas de carrera", NEW_HEAD = "Rutinas recomendadas";
    static boolean onRunTab(List<N> n) { return has(n, null, OLD_HEAD, null) || has(n, null, NEW_HEAD, null); }

    /** El encabezado de rutinas está en pantalla con su enlace "Todas/Más" a la mano (no tapado por la barra de abajo). */
    boolean routinesVisible(List<N> n) {
        for (N h : n)
            if ((h.text.equals(OLD_HEAD) || h.text.equals(NEW_HEAD)) && h.r.bottom < ui.y(0.86) && h.r.top > ui.y(0.12)) return true;
        return false;
    }

    /** Abre Huawei Health en Ejercicio > Carrera > Todas las rutinas > Personalizar (la lista con NUEVA). */
    void openList() {
        Intent i = svc.getPackageManager().getLaunchIntentForPackage("com.huawei.health");
        if (i == null) throw new Fail("No está instalado Huawei Health");
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TASK);
        svc.startActivity(i);
        waitFor(n -> has(n, "content", "Ejercicio", null), 25000, "Huawei Health");
        clickUntil("content", "Ejercicio", null,
                n -> onRunTab(n) || has(n, "more_and_red_point", null, null),
                "la pestaña Ejercicio", 800);
        // Si Huawei quedó en otro deporte (Ciclismo, Caminata...), regresar a Carrera (exterior). Luego bajar hasta
        // la sección de rutinas: desde dic 2026 Huawei pone anuncios y "Conoce a tus entrenadores" arriba de ella.
        for (int t = 0; t < 5 && !routinesVisible(ui.dump()); t++) {
            N tab = null;
            for (N c : find(ui.dump(), null, "Carrera (exterior)", null))
                if (c.r.top >= 0 && c.r.top < ui.y(0.15) && c.r.left >= 0 && c.r.right <= ui.W && c.r.width() > 20) tab = c;
            if (tab != null) {
                ui.tap(tab);
                Ui.sleep(900);
                for (int s = 0; s < 8 && !routinesVisible(ui.dump()); s++) {
                    if (dismissPopup(ui.dump())) continue;
                    ui.swipe(ui.y(0.72), ui.y(0.42), 350, 700);
                }
                if (routinesVisible(ui.dump())) break;
                for (int s = 0; s < 8; s++) ui.swipe(ui.y(0.30), ui.y(0.85), 200, 250);   // arriba otra vez
            } else {
                // barra de deportes hacia la izquierda; lejos del borde para que no sea el gesto de "atrás"
                ui.swipeH(ui.x(0.35), ui.x(0.95), ui.y(0.095), 300, 700);
            }
        }
        List<N> n = waitFor(this::routinesVisible, 6000, "la sección de rutinas de carrera");
        if (has(n, null, NEW_HEAD, null)) {
            // Huawei Health 17: "Rutinas recomendadas · Todas las rutinas" lleva directo a las categorías
            N head = find(n, null, NEW_HEAD, null).get(0), all = null;
            for (N a : find(n, "hwsubheader_more_text", null, null))
                if (Math.abs(a.cy() - head.cy()) < ui.H * 0.033) all = a;
            if (all == null) throw new Fail("No encontré Todas las rutinas");
            ui.tap(all);
        } else {
            N head = find(n, null, OLD_HEAD, null).get(0);
            N arrow = null;
            for (N a : find(n, "hwsubheader_more_arrow", null, null))
                if (Math.abs(a.cy() - head.cy()) < ui.H * 0.033) arrow = a;
            if (arrow == null) throw new Fail("No encontré Mis rutinas");
            ui.tap(arrow);
            waitFor(x -> has(x, "btn_add_course", null, null) && has(x, null, OLD_HEAD, null),
                    8000, "Mis rutinas");
            Ui.sleep(500);
            clickUntil("btn_add_course", null, null,
                    x -> has(x, "sug_item_course_category_text", "Personalizar", null), "Todas las rutinas", 800);
        }
        waitFor(x -> has(x, "sug_item_course_category_text", "Personalizar", null), 8000, "Todas las rutinas");
        clickUntil("sug_item_course_category_text", "Personalizar", null,
                x -> has(x, null, "NUEVA", null), "la categoría Personalizar", 800);
    }

    /** Ya guardada la nueva: vuelve a la lista y borra las copias anteriores con el mismo nombre
     *  (la más nueva aparece arriba, así que se borran las de abajo). */
    void deleteOlderCopies(String name) {
        for (int i = 0; i < 4 && !has(ui.dump(), null, "NUEVA", null); i++) ui.back(900);
        for (int round = 0; round < 3; round++) {
            List<N> copies = find(waitFor(x -> has(x, null, "NUEVA", null), 6000, "la lista de rutinas"),
                    "tv_fe_name", name, null);
            if (copies.size() < 2) return;
            N old = copies.get(copies.size() - 1);
            svc.log("Borrando la versión anterior de '" + name + "'");
            ui.tap(old);
            waitFor(x -> has(x, null, null, "Más elementos"), 6000, "la rutina anterior");
            clickUntil(null, null, "Más elementos", x -> has(x, null, "Eliminar rutina", null), "el menú", 300);
            clickUntil(null, "Eliminar rutina", null, x -> has(x, "dialog_btn_positive", null, null), "la confirmación", 300);
            clickUntil("dialog_btn_positive", null, null, x -> has(x, null, "NUEVA", null), "la lista", 300);
        }
    }

    boolean deleteRoutine(String name) {
        Ui.sleep(500);
        if (!has(ui.dump(), "tv_fe_name", name, null)) return false;
        svc.log("Borrando la rutina '" + name + "'");
        clickUntil("tv_fe_name", name, null, x -> has(x, null, null, "Más elementos"), "la rutina anterior", 800);
        clickUntil(null, null, "Más elementos", x -> has(x, null, "Eliminar rutina", null), "el menú", 300);
        clickUntil(null, "Eliminar rutina", null, x -> has(x, "dialog_btn_positive", null, null), "la confirmación", 300);
        clickUntil("dialog_btn_positive", null, null, x -> has(x, null, "NUEVA", null), "la lista", 300);
        return true;
    }

    // ------------------------------------------------------------- editor
    void typeInto(String id, String text) {
        List<N> f = find(waitFor(n -> has(n, id, null, null), 4000, id), id, null, null);
        if (!ui.setText(f.get(0), text)) throw new Fail("No pude escribir en " + id);
        Ui.sleep(300);
    }

    void choose(String option) {
        List<N> n = waitFor(x -> has(x, "choiceRadio", option, null), 4000, "la opción " + option);
        for (int i = 0; i < 4; i++) {
            tapFirst(n, "choiceRadio", option, null, 0);
            try { waitFor(Builder::noDialog, 2500, "que se cierre el menú"); return; } catch (Fail e) { n = ui.dump(); }
            if (!has(n, "choiceRadio", option, null)) return;
        }
        throw new Fail("No pude elegir " + option);
    }

    /** Lo que se lee del selector abierto: valor por columna (-1 = no se puede saber ahí mismo). */
    class Reading {
        List<N> n, tv, inc, dec;
        int[] vals;
        String raw;
        boolean sure = true;

        Reading(int[] targets, int[] wraps, int[] steps) {
            n = waitFor(x -> has(x, "hwadvancednumberpicker_textview", null, null), 4000, "el selector");
            tv = find(n, "hwadvancednumberpicker_textview", null, null);
            inc = find(n, "hwadvancednumberpicker_increment", null, null);
            dec = find(n, "hwadvancednumberpicker_decrement", null, null);
            raw = labels(tv, inc, dec);
            vals = new int[targets.length];
            for (int col = 0; col < targets.length; col++) {
                if (targets[col] < 0) continue;
                vals[col] = current(tv, inc, dec, col, wraps != null ? wraps[col] : 0, step(steps, col));
                sure &= vals[col] >= 0;
            }
        }

        boolean is(int[] targets) {
            for (int col = 0; col < targets.length; col++) if (targets[col] >= 0 && vals[col] != targets[col]) return false;
            return true;
        }

        String text() {
            StringBuilder s = new StringBuilder();
            for (int col = 0; col < vals.length; col++) s.append(col == 0 ? "" : ":").append(vals[col]);
            return s + " (" + tv.size() + " números, " + inc.size() + "/" + dec.size() + " flechas: " + raw + ")";
        }
    }

    static int step(int[] steps, int col) { return steps != null && steps[col] > 0 ? steps[col] : 1; }

    void acceptPicker(List<N> n) {
        tapFirst(n, "dialog_btn_positive", null, null);
        waitFor(Builder::noDialog, 4000, "que se cierre el selector");
    }

    /** targets[col] = valor (o -1 para no tocar); wraps/steps opcionales por columna.
     *  En EMUI los números del selector solo están al día al abrirlo (al moverlo se quedan en el inicial),
     *  así que se lee al abrir, se toca lo justo y, si ahí mismo no se puede confirmar, se acepta y se
     *  vuelve a abrir con reopen para leerlo fresco. */
    void setPicker(int[] targets, int[] wraps, int[] steps, Runnable reopen) {
        String last = "";
        for (int round = 0; round < 4; round++) {
            Reading r = new Reading(targets, wraps, steps);
            for (int col = 0; col < targets.length; col++)            // recién abierto: el del centro sirve
                if (targets[col] >= 0 && r.vals[col] < 0) r.vals[col] = num(label(selected(r.tv, r.inc, r.dec, col)));
            if (r.is(targets)) { acceptPicker(r.n); return; }
            last = r.text();
            if (round >= 1) svc.log("Selector: leí " + last);
            for (int col = 0; col < targets.length; col++) {
                if (targets[col] < 0) continue;
                int diff = (targets[col] - r.vals[col]) / step(steps, col);
                int w = wraps != null ? wraps[col] : 0;
                if (w > 0 && Math.abs(diff) > w / 2) diff -= w * (diff > 0 ? 1 : -1);
                if (diff != 0) {
                    N b = diff > 0 ? r.dec.get(col) : r.inc.get(col);   // abajo = +1
                    ui.taps(b.cx(), b.cy(), Math.abs(diff));
                }
            }
            // los toques se animan uno por uno (en EMUI más lento de lo que se mandan): espera a que se quede quieto
            Reading after = new Reading(targets, wraps, steps);
            for (int i = 0; i < 30; i++) {
                Ui.sleep(300);
                Reading again = new Reading(targets, wraps, steps);
                boolean still = again.raw.equals(after.raw);
                after = again;
                if (still) break;
            }
            if (after.sure && after.is(targets)) { acceptPicker(after.n); return; }
            acceptPicker(after.n);
            if (reopen == null) return;                                // sin forma de reabrirlo: se confía en los toques
            reopen.run();
        }
        StringBuilder want = new StringBuilder();
        for (int t : targets) want.append(want.length() == 0 ? "" : ":").append(t < 0 ? "-" : String.valueOf(t));
        throw new Fail("No pude fijar el selector: quería " + want + ", leí " + last);
    }

    static String label(N x) { return x == null ? "?" : x.desc.isEmpty() ? x.text : x.desc; }

    /** "arriba/centro/abajo" de cada columna, para saber si ya se quedó quieto y para el reporte. */
    static String labels(List<N> tv, List<N> inc, List<N> dec) {
        StringBuilder s = new StringBuilder();
        for (int col = 0; col < tv.size(); col++)
            s.append(col == 0 ? "" : " ").append(label(col < inc.size() ? inc.get(col) : null)).append("/")
                    .append(label(tv.get(col))).append("/").append(label(col < dec.size() ? dec.get(col) : null));
        return s.toString();
    }

    /** El valor de una columna según las flechas (número de arriba + 1 = de abajo - 1); -1 si no cuadran
     *  (en EMUI, tras moverlo, alguno se queda viejo). Sin números en las flechas, el del centro. */
    int current(List<N> tv, List<N> inc, List<N> dec, int col, int wrap, int step) {
        if (col < inc.size() && col < dec.size()) {
            String a = label(inc.get(col)), b = label(dec.get(col));
            if (a.matches("\\d+") && b.matches("\\d+")) {
                int up = Integer.parseInt(a) + step, down = Integer.parseInt(b) - step, m = wrap * step;
                if (m > 0) { up %= m; down = (down + m) % m; }
                if (up == down) return up;
                if (m == 0 && down == 0) return 0;          // arriba ya dio la vuelta (23 sobre 00)
                if (m == 0 && down < 0) return up;          // abajo ya dio la vuelta (00 bajo 23)
                return -1;
            }
        }
        return num(label(selected(tv, inc, dec, col)));
    }

    /** El número elegido de una columna. En teléfonos Huawei (EMUI) también se leen los números de
     *  arriba y abajo, así que se toma el que queda entre las flechas de esa columna. */
    N selected(List<N> tv, List<N> inc, List<N> dec, int col) {
        if (col < inc.size() && col < dec.size()) {
            N a = inc.get(col), b = dec.get(col);
            int top = Math.min(a.cy(), b.cy()), bottom = Math.max(a.cy(), b.cy());
            int midY = (top + bottom) / 2, midX = (a.cx() + b.cx()) / 2;
            N best = null;
            int bestD = 0;
            for (N x : tv) {
                if (x.cx() < Math.min(a.r.left, b.r.left) || x.cx() > Math.max(a.r.right, b.r.right)
                        || x.cy() <= top || x.cy() >= bottom) continue;
                int d = Math.abs(x.cy() - midY) + Math.abs(x.cx() - midX);   // el más cercano al centro de la columna
                if (best == null || d < bestD) { best = x; bestD = d; }
            }
            if (best != null) return best;
        }
        return tv.get(col);
    }

    void scrollBottom() {
        ui.swipe(ui.y(0.784), ui.y(0.206), 200, 250);
        ui.swipe(ui.y(0.784), ui.y(0.206), 200, 500);
    }

    /** Dump con el paso abierto completo en pantalla. */
    List<N> expandedView() {
        for (int i = 0; i < 4; i++) {
            List<N> n = ui.dump();
            List<N> te = find(n, "sug_custom_course_item_target_edit", null, null);
            List<N> dl = find(n, "sug_custom_course_item_del_action", null, null);
            if (!te.isEmpty() && !dl.isEmpty() && te.get(0).r.top > ui.y(0.103) && dl.get(0).r.bottom < ui.y(0.887))
                return n;
            if (te.isEmpty()) { Ui.sleep(300); continue; }
            if (te.get(0).r.top <= ui.y(0.103)) ui.swipe(ui.y(0.371), ui.y(0.619), 300, 500);
            else ui.swipe(ui.y(0.619), ui.y(0.371), 300, 500);
        }
        throw new Fail("No encuentro el paso abierto");
    }

    N field(String id) {
        return find(expandedView(), id, null, null).get(0);
    }

    List<N> openDialog(String id, Ui.Pred p, String what) {
        for (int i = 0; i < 4; i++) {
            ui.tap(field(id), 0);
            try { return waitFor(p, 3000, what); } catch (Fail ignored) { }
        }
        throw new Fail("No abrió " + what);
    }

    List<N> expand(N oc) {
        for (int i = 0; i < 4; i++) {
            ui.tap(oc, i);
            try {
                return waitFor(n -> has(n, "sug_custom_course_item_target_edit", null, null), 2000, "el paso abierto");
            } catch (Fail ignored) { }
        }
        throw new Fail("No se abrió el paso");
    }

    void editStep(int idxFromEnd, JSONObject step) throws Exception {
        scrollBottom();
        List<N> ocs = visible(ui.dump(), "sug_course_item_open_close");
        expand(ocs.get(ocs.size() + idxFromEnd));
        List<N> n = expandedView();
        N tgt = find(n, "sug_custom_course_item_target_edit", null, null).get(0);
        N action = null;
        for (N a : find(n, "sug_custom_course_item_action", null, null))
            if (a.cy() < tgt.cy() && (action == null || a.cy() > action.cy())) action = a;
        ui.tap(action);
        choose(step.getString("type"));
        // objetivo
        String kind = step.getString("kind");
        int val = step.getInt("value");
        openDialog("sug_custom_course_item_target_edit", x -> has(x, "choiceRadio", null, null), "Foco");
        choose(kind);
        if (kind.equals("Tiempo")) {
            openDialog("sug_course_item_target_value_parent", x -> has(x, null, "Hora", null), "Tiempo");
            setPicker(new int[]{val / 3600, val % 3600 / 60, val % 60}, new int[]{0, 60, 60}, null,
                    () -> openDialog("sug_course_item_target_value_parent", x -> has(x, null, "Hora", null), "Tiempo"));
        } else {
            openDialog("sug_course_item_target_value_parent",
                    x -> has(x, "custom_dailog_title", "Distancia", null), "Distancia");
            setPicker(new int[]{val / 1000, val % 1000}, new int[]{0, 20}, new int[]{1, 50},
                    () -> openDialog("sug_course_item_target_value_parent",
                            x -> has(x, "custom_dailog_title", "Distancia", null), "Distancia"));
        }
        // intensidad
        openDialog("sug_custom_course_item_intensity_edit", x -> has(x, "choiceRadio", null, null), "Foco de intensidad");
        JSONArray pace = step.optJSONArray("pace");
        if (pace == null) {
            choose("No hay");
        } else {
            choose("Ritmo");
            for (int i = 0; i < 3; i++) {
                List<N> d = openDialog("sug_course_item_intensity_value_parent",
                        x -> has(x, null, "Ritmo (/km)", null) || has(x, "choiceRadio", null, null), "Ritmo");
                if (has(d, null, "Ritmo (/km)", null)) break;
                choose("Ritmo");
            }
            int fast = pace.getInt(0), slow = pace.getInt(1);
            setPicker(new int[]{fast / 60, fast % 60, -1, slow / 60, slow % 60}, new int[]{0, 60, 0, 0, 60}, null,
                    () -> openDialog("sug_course_item_intensity_value_parent", x -> has(x, null, "Ritmo (/km)", null), "Ritmo"));
        }
        // cerrar el paso
        n = expandedView();
        tgt = find(n, "sug_custom_course_item_target_edit", null, null).get(0);
        N oc = null;
        for (N o : find(n, "sug_course_item_open_close", null, null))
            if (o.cy() < tgt.cy() && (oc == null || o.cy() > oc.cy())) oc = o;
        ui.tap(oc);
    }

    void clearDefaults() {
        Ui.sleep(800);
        for (int i = 0; i < 25; i++) {
            ui.swipe(ui.y(0.3), ui.y(0.8), 200, 300);          // al inicio de la lista
            List<N> n = ui.dump();
            List<N> multi = find(n, "sug_custom_course_item_del_multi", null, null);
            if (!multi.isEmpty()) {                              // una serie que quedó de un borrador anterior
                ui.tap(multi.get(0));
                List<N> d = ui.dump();
                if (has(d, "dialog_btn_positive", null, null)) tapFirst(d, "dialog_btn_positive", null, null);
                waitFor(x -> find(x, "sug_custom_course_item_del_multi", null, null).size() < multi.size()
                        || !has(x, "sug_custom_course_item_del_multi", null, null), 3000, "que se borre la serie");
                continue;
            }
            List<N> oc = visible(n, "sug_course_item_open_close");
            if (oc.isEmpty()) return;
            expand(oc.get(0));
            tapFirst(expandedView(), "sug_custom_course_item_del_action", null, null);
            waitFor(x -> !has(x, "sug_custom_course_item_del_action", null, null), 3000, "que se borre el paso");
        }
        throw new Fail("No pude borrar los pasos de ejemplo");
    }

    void addPlain(JSONObject step) throws Exception {
        tapFirst(ui.dump(), "btn_add_action", null, null);
        Ui.sleep(600);
        editStep(-1, step);
    }

    void addSeries(JSONObject block) throws Exception {
        tapFirst(ui.dump(), "btn_new_combine", null, null);
        Ui.sleep(600);
        scrollBottom();
        List<N> rt = find(ui.dump(), "sug_custom_course_item_repeat_times", null, null);
        ui.tap(rt.get(rt.size() - 1));
        waitFor(x -> has(x, null, "Repetir", null), 4000, "Repetir");
        setPicker(new int[]{block.getInt("reps")}, null, null, () -> {
            scrollBottom();
            List<N> again = find(ui.dump(), "sug_custom_course_item_repeat_times", null, null);
            ui.tap(again.get(again.size() - 1));
            waitFor(x -> has(x, null, "Repetir", null), 4000, "Repetir");
        });
        JSONArray steps = block.getJSONArray("steps");
        int k = steps.length();
        for (int i = 0; i < k - 2; i++) {                    // pasos extra: agregar y arrastrar dentro
            tapFirst(ui.dump(), "btn_add_action", null, null);
            Ui.sleep(600);
            scrollBottom();
            List<N> names = find(ui.dump(), "sug_custom_course_item_action_name", null, null);
            N nw = names.get(names.size() - 1), inner = names.get(names.size() - 2);
            ui.drag(ui.x(0.106), nw.cy(), ui.x(0.139), inner.cy() + ui.y(0.05));
            scrollBottom();
            names = find(ui.dump(), "sug_custom_course_item_action_name", null, null);
            if (names.get(names.size() - 1).r.left > ui.x(0.222))
                throw new Fail("No pude meter el paso dentro de la serie");
        }
        if (k == 1) {                                         // serie de un solo paso
            scrollBottom();
            List<N> oc = visible(ui.dump(), "sug_course_item_open_close");
            expand(oc.get(oc.size() - 1));
            tapFirst(expandedView(), "sug_custom_course_item_del_action", null, null);
        }
        for (int j = 0; j < k; j++) editStep(-(k - j), steps.getJSONObject(j));
    }

    void save() {
        // En el editor la palomita no guarda: se sale con "atrás" y se acepta "¿Guardar cambios?".
        for (int i = 0; i < 3; i++) {
            List<N> n = ui.dump();
            if (has(n, null, null, "Dispositivos")) return;
            if (!has(n, "dialog_btn_positive", null, null)) { ui.back(600); n = ui.dump(); }
            if (has(n, "dialog_btn_positive", null, null)) tapFirst(n, "dialog_btn_positive", null, null);
            try {
                waitFor(x -> has(x, null, null, "Dispositivos"), 8000, "la rutina guardada");
                return;
            } catch (Fail ignored) {
                if (svc.lastToast != null && svc.lastToast.contains("ya existe"))
                    throw new Fail("Huawei dice: " + svc.lastToast);
            }
        }
        throw new Fail("No se pudo guardar la rutina");
    }

    /** Toca el ícono del reloj hasta que Huawei confirme con su aviso "Se envió al dispositivo". */
    String sendToWatch() {
        Ui.sleep(1200);                                   // que termine de cargar la rutina guardada
        for (int attempt = 0; attempt < 3; attempt++) {
            svc.lastToast = null;
            long t0 = System.currentTimeMillis();
            List<N> n = waitFor(x -> has(x, null, null, "Dispositivos"), 6000, "el ícono del reloj");
            ui.tap(find(n, null, null, "Dispositivos").get(0), attempt);
            while (System.currentTimeMillis() - t0 < 6000) {
                Ui.sleep(400);
                if (svc.lastToast != null && svc.lastToastAt >= t0) return svc.lastToast;
                if (has(ui.dump(), "dialog_no_title_tv_message", null, null))
                    throw new Fail("Huawei pide encender el Bluetooth: acéptalo y vuelve a intentar");
            }
            svc.log("Huawei no confirmó el envío, reintentando…");
        }
        throw new Fail("Huawei no confirmó el envío al reloj");
    }

    /** Si algo falló a media rutina: salir del editor SIN guardar, para no dejar borradores. */
    void abandon() {
        for (int i = 0; i < 3; i++) {
            List<N> n = ui.dump();
            if (has(n, "dialog_btn_negative", null, null) && !has(n, "hwadvancednumberpicker_textview", null, null)) {
                tapFirst(n, "dialog_btn_negative", null, null);       // "¿Guardar cambios?" -> CANCELAR
                Ui.sleep(800);
                return;
            }
            if (!has(n, null, "Nueva rutina de carrera", null) && !has(n, "choiceRadio", null, null)
                    && !has(n, "hwadvancednumberpicker_textview", null, null)) return;
            ui.back(800);
        }
    }

    /** Borra de Huawei Health las rutinas que creó la app ("dd/mm ...") de semanas anteriores
     *  a la del entrenamiento que se acaba de pasar. Si llega 'keep' (los nombres de las carreras
     *  de esa semana en TrainingPeaks), también borra las de esa semana que el coach quitó o cambió
     *  de día. Las rutinas con otro nombre no se tocan. Devuelve cuántas borró. */
    int cleanupOldWeeks(String day, java.util.Set<String> keep) {
        java.time.LocalDate sent = java.time.LocalDate.parse(day);
        java.time.LocalDate monday = sent.minusDays(sent.getDayOfWeek().getValue() - 1);
        java.time.LocalDate sunday = monday.plusDays(6);
        java.util.regex.Pattern pat = java.util.regex.Pattern.compile("^(\\d{2})/(\\d{2}) ");
        for (int i = 0; i < 4 && !has(ui.dump(), null, "NUEVA", null); i++) ui.back(900);
        int swipes = 0, deleted = 0;
        for (int guard = 0; guard < 40; guard++) {
            List<N> n = waitFor(x -> has(x, null, "NUEVA", null), 6000, "la lista de rutinas");
            String old = null, why = null;
            for (N r : find(n, "tv_fe_name", null, null)) {
                java.util.regex.Matcher m = pat.matcher(r.text);
                if (!m.find()) continue;
                java.time.LocalDate d = dateNear(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), sent);
                if (d == null) continue;
                if (d.isBefore(monday)) { old = r.text; why = "de una semana anterior"; break; }
                if (keep != null && !d.isAfter(sunday) && !keep.contains(r.text)) {
                    old = r.text; why = "que ya no está en TrainingPeaks"; break;
                }
            }
            if (old != null) {
                svc.log("Borrando rutina " + why + ": " + old);
                if (deleteRoutine(old)) deleted++;
                continue;
            }
            if (swipes++ >= 4) break;                        // revisar más abajo en la lista
            ui.swipe(ui.y(0.8), ui.y(0.35), 300, 700);
        }
        return deleted;
    }

    static java.util.Set<String> keepOf(JSONObject plan) {
        JSONArray k = plan.optJSONArray("keep");
        if (k == null) return null;
        java.util.Set<String> s = new java.util.HashSet<>();
        for (int i = 0; i < k.length(); i++) s.add(k.optString(i));
        return s;
    }

    /** Solo limpieza (sin pasar ninguna carrera). */
    int cleanupOnly(String day, java.util.Set<String> keep) {
        Job.progress(10, "Abriendo tus rutinas en Huawei Health…");
        openList();
        Job.progress(40, "Quitando rutinas viejas…");
        return cleanupOldWeeks(day, keep);
    }

    /** dd/mm -> fecha, con el año que quede más cerca del entrenamiento (por el cambio de año). */
    static java.time.LocalDate dateNear(int dd, int mm, java.time.LocalDate ref) {
        java.time.LocalDate best = null;
        for (int y = ref.getYear() - 1; y <= ref.getYear() + 1; y++) {
            try {
                java.time.LocalDate d = java.time.LocalDate.of(y, mm, dd);
                if (best == null || Math.abs(d.toEpochDay() - ref.toEpochDay()) < Math.abs(best.toEpochDay() - ref.toEpochDay()))
                    best = d;
            } catch (Exception ignored) { }
        }
        return best;
    }

    // ------------------------------------------------------------- todo
    void build(JSONObject plan) throws Exception {
        String name = plan.getString("name");
        String temp = name + " (nueva)";
        JSONArray blocks = plan.getJSONArray("blocks");
        Job.progress(3, "Abriendo Huawei Health…");
        boolean exists = openEditor(name, temp);
        clearDefaults();
        // Huawei no deja dos rutinas con el mismo nombre: si ya hay una, la nueva se guarda
        // aparte y la vieja se borra hasta que la nueva ya está a salvo en el reloj.
        typeInto("edit_custom_name", exists ? temp : name);
        String desc = plan.optString("desc", "");
        if (!desc.isEmpty()) typeInto("sug_custom_course_description", desc);
        for (int i = 0; i < blocks.length(); i++) {
            JSONObject b = blocks.getJSONObject(i);
            Job.progress(8 + 80 * i / blocks.length(), "Paso " + (i + 1) + " de " + blocks.length());
            if (b.has("reps")) addSeries(b);
            else addPlain(b);
        }
        Job.progress(88, "Guardando…");
        save();
        Job.progress(92, "Mandando al reloj…");
        svc.log("Aviso de Huawei: " + sendToWatch());
        if (exists) try {
            Job.progress(95, "Reemplazando la versión anterior…");
            for (int i = 0; i < 4 && !has(ui.dump(), null, "NUEVA", null); i++) ui.back(900);
            deleteRoutine(name);
            clickUntil("tv_fe_name", temp, null, x -> has(x, null, null, "Más elementos"), "la rutina nueva", 800);
            clickUntil(null, null, "Más elementos", x -> has(x, null, "Editar rutina", null), "el menú", 300);
            clickUntil(null, "Editar rutina", null, x -> has(x, "edit_custom_name", null, null), "el editor", 300);
            typeInto("edit_custom_name", name);
            save();
            Job.progress(98, "Mandando al reloj…");
            svc.log("Aviso de Huawei: " + sendToWatch());
        } catch (Fail e) {
            svc.log("La nueva ya está en el reloj como '" + temp + "', pero no pude quitar la anterior: " + e.getMessage());
        }
        String day = plan.optString("day", "");
        if (!day.isEmpty() && plan.optBoolean("cleanup", true)) try {
            Job.progress(99, "Quitando rutinas viejas…");
            cleanupOldWeeks(day, keepOf(plan));
            plan.put("cleaned", true);
        } catch (Exception e) {
            svc.log("No pude limpiar semanas pasadas: " + e.getMessage());
        }
    }
}
