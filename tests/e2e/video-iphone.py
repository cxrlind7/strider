# Video tutorial de Strider en iPhone: una diapositiva por paso con la captura real y el texto. Salida: Strider-iphone.mp4
import os, subprocess, imageio_ffmpeg
from PIL import Image, ImageDraw, ImageFont, ImageFilter
G = r'C:\Users\52618\strider\app\assets\guia'
FONT = r'C:\Users\52618\strider\app\assets\fonts\PlusJakartaSans.ttf'
OUT = os.path.join(os.path.dirname(__file__), 'frames'); os.makedirs(OUT, exist_ok=True)
W, H = 1080, 1920
INK, MUTE, CORAL = (59, 36, 34), (110, 78, 73), (217, 83, 63)
def font(size, bold=True):
    f = ImageFont.truetype(FONT, size)
    try: f.set_variation_by_name('ExtraBold' if bold else 'Medium')
    except Exception: pass
    return f
def bg():
    im = Image.new('RGB', (W, H)); d = ImageDraw.Draw(im)
    for y in range(H):
        t = y / H; c = tuple(int(a + (b - a) * t) for a, b in zip((255, 244, 236), (255, 217, 204))); d.line([(0, y), (W, y)], fill=c)
    return im
def wrap(d, text, f, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=f) <= width: cur = t
        else: lines.append(cur); cur = w
    lines.append(cur); return lines
def slide(n, kicker, title, text, img=None):
    im = bg(); d = ImageDraw.Draw(im); y = 90
    d.text((80, y), kicker.upper(), font=font(34), fill=CORAL); y += 60
    for l in wrap(d, title, font(64), W - 160): d.text((80, y), l, font=font(64), fill=INK); y += 78
    y += 10
    for l in wrap(d, text, font(38, False), W - 160): d.text((80, y), l, font=font(38, False), fill=MUTE); y += 52
    if img:
        s = Image.open(os.path.join(G, img + '.jpg')).convert('RGB')
        maxh = H - y - 90; scale = min(maxh / s.height, 640 / s.width); s = s.resize((int(s.width * scale), int(s.height * scale)), Image.LANCZOS)
        x0, y0 = (W - s.width) // 2, y + 40
        sh = Image.new('L', (s.width + 60, s.height + 60), 0); ImageDraw.Draw(sh).rounded_rectangle((30, 30, s.width + 30, s.height + 30), 40, fill=110)
        im.paste((200, 120, 100), (x0 - 30, y0 - 10), sh.filter(ImageFilter.GaussianBlur(22)))
        m = Image.new('L', s.size, 0); ImageDraw.Draw(m).rounded_rectangle((0, 0, s.width, s.height), 36, fill=255)
        im.paste(s, (x0, y0), m)
    p = os.path.join(OUT, f'{n:02d}.png'); im.save(p); return p
S = [
 ('Strider en iPhone', 'Tus entrenos de TrainingPeaks en tu reloj Huawei', 'Con tus ritmos por zona. Gratis, sin instalar nada: todo en Safari.', None, 4),
 ('Paso 1', 'Abre Strider en Safari', 'cxrlind7.github.io/strider/app y toca «Copiar el marcador».', '01-copiar', 5),
 ('Paso 2 · Marcador', 'Toca ≡ → «Agregar marcador a…»', 'El botón ≡ está a la izquierda de la dirección.', '02-menu', 5),
 ('Paso 2 · Marcador', 'Llámalo «Strider» y Guardar', 'Solo se hace una vez.', '03-nombre', 4),
 ('Paso 2 · Marcador', 'Abre tus marcadores', 'Toca la barra de dirección y luego el ícono del libro.', '04-marcadores', 4),
 ('Paso 2 · Marcador', 'Mantén presionado «Strider» → Editar', '', '05-editar', 4),
 ('Paso 2 · Marcador', 'Pega lo que copiaste en la dirección', 'Debe empezar con javascript: y toca Guardar.', '06-pegar', 5),
 ('Paso 3 · Intervals', 'En Intervals: Ajustes → Conexiones → HUAWEI Health', 'Crea tu cuenta gratis en intervals.icu si no tienes.', '07-huawei', 5),
 ('Paso 3 · Intervals', 'Entra con tu cuenta Huawei', 'La misma de tu app Salud de HUAWEI. Palomea todo y Autorizar.', '08-huawei-entrar', 5),
 ('Paso 3 · Intervals', '«Cargar entrenamientos planificados» palomeado', 'Sin avisos rojos: listo.', '09-huawei-listo', 4),
 ('Paso 4', 'En Strider: «Conectar con Intervals»', 'Intervals te pide Autorizar y regresas solo.', '10-conectar', 4),
 ('Paso 4', 'Arriba dice «Listo»', 'Ya quedó todo conectado. Esto fue solo la primera vez.', '11-listo', 4),
 ('Cada semana', 'En TrainingPeaks toca tu marcador «Strider»', 'Toca la barra de dirección y elige Strider: se abre tu semana.', '12-favoritos', 5),
 ('Cada semana', '«Mandar a Intervals»', 'Toda tu semana con tus ritmos. Si el coach cambia algo, repite.', '13-mandado', 5),
 ('Cada día de carrera', 'Salud de HUAWEI → Personalizar', 'Ejercicio → Carrera (exterior) → Todas las rutinas → Personalizar.', '14-rutinas', 5),
 ('Cada día de carrera', 'Toca el reloj y a correr', 'La rutina pasa a tu reloj: Entreno → Carrera → Rutinas.', '15-reloj', 5),
 ('¡Listo!', 'Strider by Kilometro42', 'cxrlind7.github.io/strider', None, 4),
]
lst = os.path.join(OUT, 'list.txt')
with open(lst, 'w') as f:
    for i, (k, t, x, img, sec) in enumerate(S):
        p = slide(i, k, t, x, img); f.write(f"file '{p}'\nduration {sec}\n")
    f.write(f"file '{p}'\n")
out = os.path.join(os.path.dirname(__file__), 'Strider-iphone.mp4')
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-f', 'concat', '-safe', '0', '-i', lst, '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '24', '-movflags', '+faststart', out], check=True, capture_output=True)
print(out, os.path.getsize(out) // 1024, 'KB')
