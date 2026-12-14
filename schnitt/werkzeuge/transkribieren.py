"""Wortzeiten mit faster-whisper.

Aufruf:  python transkribieren.py <video.mp4> [--aus woerter.json] [--modell large-v3] [--sprache de]
Ergebnis: {"words": [{"w": "Wort", "s": Start, "e": Ende, "p": Sicherheit}], "text": "..."}
Läuft auf der Grafikkarte, wenn eine NVIDIA-Karte mit CUDA da ist, sonst auf dem Prozessor (dann langsamer;
für kurze Shorts reicht --modell medium).
"""
import argparse, json, sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
ap = argparse.ArgumentParser()
ap.add_argument("video")
ap.add_argument("--aus")
ap.add_argument("--modell", default="large-v3")
ap.add_argument("--sprache", default="de")
a = ap.parse_args()

import subprocess
import numpy as np
from faster_whisper import WhisperModel

# Ton selbst mit ffmpeg lesen (16 kHz mono): unabhängig davon, welche PyAV-Version installiert ist
r = subprocess.run(["ffmpeg", "-v", "error", "-i", a.video, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True)
if r.returncode or not r.stdout: sys.exit(f"FEHLER: Ton nicht lesbar: {r.stderr.decode(errors='replace')[-300:]}")
ton = np.frombuffer(r.stdout, np.float32)


def erkennen(geraet, art):
    m = WhisperModel(a.modell, device=geraet, compute_type=art)
    segs, _ = m.transcribe(ton, language=a.sprache, word_timestamps=True, vad_filter=True,
                            vad_parameters={"min_silence_duration_ms": 500}, condition_on_previous_text=False)
    woerter, text = [], []
    for s in segs:
        text.append(s.text.strip())
        for w in s.words or []:
            woerter.append({"w": w.word.strip(), "s": round(w.start, 3), "e": round(w.end, 3), "p": round(w.probability, 3)})
    return woerter, text


try:
    woerter, text = erkennen("cuda", "float16")
except Exception as e:
    print(f"Grafikkarte nicht nutzbar ({type(e).__name__}), rechne auf dem Prozessor (dauert länger).")
    woerter, text = erkennen("cpu", "int8")

aus = Path(a.aus) if a.aus else Path(a.video).with_name(Path(a.video).stem + "_woerter.json")
aus.write_text(json.dumps({"words": woerter, "text": " ".join(text)}, ensure_ascii=False, indent=1), encoding="utf-8")
print(f"{len(woerter)} Wörter -> {aus}")
