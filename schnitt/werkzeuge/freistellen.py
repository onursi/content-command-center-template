"""Person freistellen und Kamerabild zuschneiden (für karten_look.py).

Liefert je Bild zwei Ebenen:
  k#####.jpg  = Kamerabild (Ausschnitt fürs Kamerafenster unten, 1080×1016)
  p#####.webp = dieselbe Person mit Transparenz (ragt im Video über die Karte)
Freistellung mit Googles MediaPipe-Modell „selfie_multiclass_256x256“ (lädt einrichten.py nach modelle/).
Die Maske wird über die Zeit geglättet, sonst flackert die Kante.
"""
import json, os, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pathlib import Path

HIER = Path(__file__).resolve().parent
MODELL = Path(os.environ.get("SCHNITT_MODELL", HIER / "modelle" / "selfie_multiclass_256x256.tflite"))
FPS = 30

# Aufteilung „Karte oben, Kamera unten“: Ausschnitt aus dem 1080×1920-Bild (Zeile 520 bis 1536) füllt das Fenster
CY = 904                       # Oberkante des Kamerafensters im fertigen Video
CH = 1920 - CY                 # Höhe des Fensters (1016)
KAM_Y0 = 520                   # ab dieser Zeile wird das Kamerabild genommen
KAM_Y1 = KAM_Y0 + CH


class FFLeser:
    """Video lesen mit richtigen Farben. OpenCV rechnet Handy-Videos (BT.709) beim Lesen oft falsch um,
    Haut wird dann pink. Hier rechnet ffmpeg mit der Farbformel aus der Datei. Liefert BGR wie OpenCV."""
    def __init__(self, pfad, ab=0):
        self.pfad = str(pfad); self.p = None   # ab = erstes Bild (springt direkt dorthin)
        r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                            "stream=width,height,color_space,color_range", "-of", "json", self.pfad], capture_output=True, text=True)
        s = (json.loads(r.stdout or "{}").get("streams") or [{}])[0]
        self.w, self.h = int(s.get("width") or 0), int(s.get("height") or 0)
        m = s.get("color_space") or "bt709"
        m = m if m in ("bt709", "bt470bg", "smpte170m", "bt2020nc", "fcc", "smpte240m") else "bt709"
        rng = "pc" if s.get("color_range") in ("pc", "jpeg", "full") else "tv"
        self.p = subprocess.Popen(["ffmpeg", "-v", "error", "-ss", f"{ab / FPS:.4f}", "-i", self.pfad, "-map", "0:v:0", "-vf",
                                   f"scale=in_color_matrix={m}:in_range={rng}:out_range=pc:flags=bicubic+accurate_rnd+full_chroma_int,format=bgr24",
                                   "-f", "rawvideo", "-"], stdout=subprocess.PIPE, stderr=subprocess.DEVNULL, bufsize=10 ** 8)

    def read(self):
        import numpy as np
        g = self.w * self.h * 3; b = self.p.stdout.read(g)
        if len(b) < g: return False, None
        return True, np.frombuffer(b, np.uint8).reshape(self.h, self.w, 3).copy()

    def grab(self):
        return self.read()[0]

    def close(self):
        try: self.p.stdout.close(); self.p.kill(); self.p.wait(timeout=5)
        except Exception: pass


class Freisteller:
    """Person-Maske je Bild, geglättet über die Zeit."""
    def __init__(self):
        if not MODELL.is_file():
            sys.exit(f"FEHLER: Freistell-Modell fehlt ({MODELL}). Erst: python einrichten.py")
        from mediapipe.tasks.python import BaseOptions, vision
        self.seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
            base_options=BaseOptions(model_asset_path=str(MODELL)), running_mode=vision.RunningMode.VIDEO,
            output_confidence_masks=True))
        self.alt = None

    def __call__(self, rgb, ms):
        import cv2, numpy as np
        from mediapipe import Image as MpImage, ImageFormat
        r = self.seg.segment_for_video(MpImage(image_format=ImageFormat.SRGB, data=np.ascontiguousarray(rgb)), ms)
        a = cv2.GaussianBlur(np.clip(1.0 - r.confidence_masks[0].numpy_view(), 0, 1), (0, 0), 1.6)
        self.alt = a if self.alt is None else .55 * a + .45 * self.alt
        return np.where(self.alt < .1, 0, self.alt)


def kamera_bild(bgr):
    import cv2
    return cv2.cvtColor(bgr[KAM_Y0:KAM_Y1], cv2.COLOR_BGR2RGB)


def ebenen(kamera, ziel, a0, a1, vorlauf=30):
    """Schreibt k/p-Ebenen für die Bilder a0..a1-1. Die Bilder davor (bis zu `vorlauf`) wärmen nur die Glättung an."""
    import numpy as np
    from PIL import Image
    ziel = Path(ziel); ziel.mkdir(parents=True, exist_ok=True)
    start = max(0, a0 - vorlauf); ka = FFLeser(kamera, start); fr = Freisteller(); n = start
    try:
        while n < a1:
            ok, h = ka.read()
            if not ok: break
            rgb = kamera_bild(h); al = fr(rgb, int(n * 1000 / FPS))
            if n >= a0:
                Image.fromarray(rgb).save(ziel / f"k{n:05d}.jpg", quality=90)
                Image.fromarray(np.dstack([rgb, (al * 255).astype(np.uint8)]), "RGBA").save(ziel / f"p{n:05d}.webp", quality=90, method=0)
            n += 1
            if n % 300 == 0: print("freigestellt", n, flush=True)
    finally:
        ka.close()
    print(f"ebenen ok {a0}-{a1}", flush=True)


if __name__ == "__main__":
    # Teilaufruf von karten_look.py: freistellen.py <kamera> <ziel> <a0> <a1>
    ebenen(sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]))
