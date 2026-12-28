# Arma docs/Strider-iphone.mp4 desde una grabación real de Pinky (su reporte .json y su .mp4):
# franja de texto arriba, círculo donde se toca, nombre difuminado y esperas aceleradas.
# Uso:  python tests/e2e/video-iphone.py <reporte.json> <grabación.mp4>   (los tiempos de los textos son de la toma del 28/12/2026)
import json, re, subprocess, os, sys
from PIL import Image, ImageDraw, ImageFont

REP, SRC = sys.argv[1], sys.argv[2]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'video-out')
os.makedirs(OUT, exist_ok=True)
W, H, BAND = 832, 1808, 300
SX = W / 828.0

t = json.load(open(REP, encoding='utf-8'))['tasks'][0]
marks = {m['step']: m['at_ms'] / 1000.0 for m in t['recording']['marks']}
steps = t['steps']

def pos_of(ref, screen):
    m = re.search(r'^\[%d\] .*@(\d+),(\d+)' % ref, screen or '', re.M)
    return (int(m.group(1)), int(m.group(2))) if m else None

taps = []  # (t, x, y, long)
for i, s in enumerate(steps):
    if s['tool'] != 'phone_tap' or s['status'] != 'settled' or i not in marks: continue
    a = s['args']
    p = (a['x'], a['y']) if 'x' in a else pos_of(a['ref'], steps[i - 1].get('screen'))
    if p: taps.append((marks[i], p[0] * SX, p[1] * SX, bool(a.get('long_press'))))
swipe = [marks[i] for i, s in enumerate(steps) if s['tool'] == 'phone_swipe' and i in marks]

# Textos por tramo (segundos de la grabación).
G = [
    (0, 'Strider en iPhone', 'Antes: cuenta gratis de Intervals.icu con\nHUAWEI Health conectado (paso 3 de la guía).'),
    (6.0, '1 · Abre Strider en Safari', 'Toca «Ver la guía» y luego\n«Copiar el marcador».'),
    (18.0, '2 · Guarda el marcador', 'Toca ≡ → «Agregar marcador a…» → Guardar.'),
    (43.4, '3 · Pon el código en el marcador', 'Marcadores → mantén presionado Strider →\nEditar → borra la dirección → Pegar → Guardar.'),
    (99.6, '4 · Conecta Intervals (una vez)', 'Toca «Conectar con Intervals» → Aceptar.\nArriba dice «Listo».'),
    (136.2, '5 · Cada semana', 'Abre TrainingPeaks en Safari, toca la barra\nde dirección y tu marcador Strider.'),
    (198.6, '6 · Manda tu semana', 'Toca «Mandar … carreras a Intervals».\nIntervals la pasa sola a Huawei Health.'),
    (227.2, '7 · Día de carrera', 'Salud de HUAWEI → Ejercicio →\nTodas las rutinas → Personalizar.'),
    (295.8, '8 · Pásala al reloj', 'Abre la rutina «~ Intervals.icu» y toca el reloj.\nEn el reloj: Entreno → Carrera → Rutinas.'),
]
fb = ImageFont.truetype(r'C:\Windows\Fonts\segoeuib.ttf', 46)
fr = ImageFont.truetype(r'C:\Windows\Fonts\segoeui.ttf', 33)
for k, (_, title, body) in enumerate(G):
    im = Image.new('RGBA', (W, BAND), (217, 83, 63, 255))
    d = ImageDraw.Draw(im)
    d.text((36, 34), title, font=fb, fill='white')
    d.multiline_text((36, 120), body, font=fr, fill=(255, 240, 232), spacing=10)
    im.save(os.path.join(OUT, 'band%d.png' % k))
R = 54
c = Image.new('RGBA', (2 * R + 12, 2 * R + 12), (0, 0, 0, 0)); d = ImageDraw.Draw(c)
d.ellipse((6, 6, 2 * R + 6, 2 * R + 6), fill=(255, 214, 0, 90), outline=(255, 214, 0, 255), width=8)
c.save(os.path.join(OUT, 'tap.png'))

# Pasada 1: lienzo con franja, textos, círculos y nombre difuminado (TrainingPeaks y Huawei).
inputs = ['-i', SRC] + sum([['-i', os.path.join(OUT, 'band%d.png' % k)] for k in range(len(G))], []) + ['-i', os.path.join(OUT, 'tap.png')]
f = ['[0:v]fps=30,scale=%d:%d,setsar=1[v0]' % (W, H)]
# Difumina el nombre en TrainingPeaks (arriba a la izquierda) mientras está en pantalla.
tp0, tp1 = marks.get(18, 143) + 4, marks.get(20, 170) + 2
f.append('[v0]split[a][b];[b]crop=560:70:30:225,boxblur=12[bl];[a][bl]overlay=30:225:enable=\'between(t,%.2f,%.2f)\'[v1]' % (tp0, tp1))
f.append('[v1]pad=%d:%d:0:%d:color=0xD9533F[v2]' % (W, H + BAND, BAND))
cur = 'v2'
ends = [g[0] for g in G[1:]] + [9999]
for k, g in enumerate(G):
    f.append('[%s][%d:v]overlay=0:0:enable=\'between(t,%.2f,%.2f)\'[b%d]' % (cur, k + 1, g[0], ends[k], k)); cur = 'b%d' % k
ti = len(G) + 1
for j, (ts, x, y, lp) in enumerate(taps):
    dur = 2.2 if lp else 1.2
    f.append('[%s][%d:v]overlay=%d:%d:enable=\'between(t,%.2f,%.2f)\'[c%d]' % (cur, ti, x - R - 6, y + BAND - R - 6, ts - 0.1, ts + 0.1 + dur, j)); cur = 'c%d' % j
mid = os.path.join(OUT, 'mid.mp4')
subprocess.run(['ffmpeg', '-y', '-v', 'error'] + inputs + ['-filter_complex', ';'.join(f), '-map', '[%s]' % cur, '-an',
                '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', mid], check=True)

# Pasada 2: tiempo normal alrededor de cada acción, lo demás acelerado (máx ~1 s por espera).
acts = sorted([x[0] for x in taps] + swipe + [marks[i] for i, s in enumerate(steps) if s['tool'] in ('phone_type', 'phone_key') and i in marks])
end = marks.get(30, 326.0) - 4
keep = []
for a in acts:
    s0, s1 = max(0, a - 0.6), a + 2.6
    if keep and s0 <= keep[-1][1]: keep[-1][1] = s1
    else: keep.append([s0, s1])
keep.insert(0, [0, 4.5]) if keep[0][0] > 4.5 else None
segs, prev = [], 0.0
for s0, s1 in keep:
    if s0 > prev:
        gap = s0 - prev
        segs.append((prev, s0, max(1.0, min(gap, 1.0 + gap / 12)) / gap))
    segs.append((s0, s1, 1.0)); prev = s1
if end > prev: segs.append((prev, end, max(1.0, 1.0 + (end - prev) / 12) / (end - prev)))
segs.append((end, end + 4, 1.0))
f2 = []
for k, (a, b, sp) in enumerate(segs):
    f2.append('[0:v]trim=%.3f:%.3f,setpts=(PTS-STARTPTS)*%.4f[s%d]' % (a, b, sp, k))
f2.append(''.join('[s%d]' % k for k in range(len(segs))) + 'concat=n=%d:v=1:a=0,fps=30,tpad=stop_mode=clone:stop_duration=2.5,scale=720:-2[o]' % len(segs))
final = os.path.join(OUT, 'Strider-iphone.mp4')
subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', mid, '-filter_complex', ';'.join(f2), '-map', '[o]',
                '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', final], check=True)
print('taps', len(taps), 'segs', len(segs))
print(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration,size', '-of', 'compact', final], capture_output=True, text=True).stdout)
