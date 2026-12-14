"""Prüft und richtet alles für das Schnitt-Paket ein.

Aufruf:  python einrichten.py
Macht: prüft Python, ffmpeg (ab Version 7), die Python-Pakete aus schnitt/requirements.txt,
installiert den Browser für Playwright, lädt das Freistell-Modell (Google MediaPipe, Apache-2.0) nach werkzeuge/modelle/
und erzeugt die Klänge. Kann beliebig oft laufen, macht nur, was fehlt.
"""
import importlib, re, shutil, subprocess, sys, urllib.request
sys.stdout.reconfigure(encoding="utf-8", errors="replace", line_buffering=True)
from pathlib import Path

HIER = Path(__file__).resolve().parent
MODELL_URL = ("https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/"
              "float32/latest/selfie_multiclass_256x256.tflite")
fehler = []


def ok(t): print("  ✓", t)
def nein(t): print("  ✗", t); fehler.append(t)


print("Python")
v = sys.version_info
(ok if (3, 10) <= v[:2] <= (3, 12) else nein)(f"Python {v.major}.{v.minor} (empfohlen 3.11 oder 3.12)")

print("ffmpeg")
if not shutil.which("ffmpeg") or not shutil.which("ffprobe"):
    nein("ffmpeg/ffprobe nicht gefunden – installieren (Windows: winget install Gyan.FFmpeg, Mac: brew install ffmpeg)")
else:
    out = subprocess.run(["ffmpeg", "-version"], capture_output=True, text=True).stdout
    m = re.search(r"ffmpeg version n?(\d+)", out)
    (ok if m and int(m.group(1)) >= 7 else nein)(f"ffmpeg {m.group(1) if m else '?'} (gebraucht: 7 oder neuer)")

print("Python-Pakete")
for modul, paket in [("faster_whisper", "faster-whisper"), ("mediapipe", "mediapipe"), ("cv2", "opencv-python"),
                     ("numpy", "numpy"), ("PIL", "pillow"), ("playwright", "playwright")]:
    try:
        importlib.import_module(modul); ok(paket)
    except Exception:
        nein(f"{paket} fehlt – pip install -r schnitt/requirements.txt")

print("Browser für Playwright")
if "playwright" not in " ".join(fehler):
    r = subprocess.run([sys.executable, "-m", "playwright", "install", "chromium"], capture_output=True, text=True)
    (ok if r.returncode == 0 else nein)("Chromium" if r.returncode == 0 else f"Chromium-Installation fehlgeschlagen: {r.stderr[-200:]}")

print("Freistell-Modell")
ziel = HIER / "modelle" / "selfie_multiclass_256x256.tflite"
if ziel.is_file():
    ok(f"vorhanden ({ziel.stat().st_size // 1024} KB)")
else:
    try:
        ziel.parent.mkdir(exist_ok=True)
        urllib.request.urlretrieve(MODELL_URL, ziel); ok(f"geladen ({ziel.stat().st_size // 1024} KB)")
    except Exception as e:
        nein(f"Modell konnte nicht geladen werden: {e}")

print("Klänge")
if shutil.which("ffmpeg"):
    subprocess.run([sys.executable, str(HIER / "klaenge_erzeugen.py")])

print()
print("Alles bereit." if not fehler else f"{len(fehler)} Punkt(e) offen, siehe ✗ oben.")
sys.exit(1 if fehler else 0)
