"""Klänge auf die Wörter legen und mit dem Ton mischen.

Aufruf:  python klaenge_mischen.py <video.mp4> <klaenge.json> <aus.mp4> [--ordner klaenge]
klaenge.json = [{"t": 3.42, "klang": "whoosh"}, {"t": 7.10, "klang": "hit", "laut": 0.8}, …]
  t     = Sekunde im Video (aus den Wortzeiten: Start des Worts, auf das der Klang gehört)
  klang = Dateiname ohne .wav aus dem Klangordner (siehe klaenge_erzeugen.py)
  laut  = 0–1, Standard 0.6 (Klänge sollen die Stimme nie übertönen)
Regeln: höchstens ein Klang pro Wort, nicht jeder Satz braucht einen, Übergänge (whoosh) auf Szenenwechsel.
Am Ende begrenzt ein Limiter, damit nichts übersteuert.
"""
import argparse, json, subprocess
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pathlib import Path

ap = argparse.ArgumentParser()
ap.add_argument("video"); ap.add_argument("plan"); ap.add_argument("aus")
ap.add_argument("--ordner", default=str(Path(__file__).resolve().parent / "klaenge"))
a = ap.parse_args()
plan = json.loads(Path(a.plan).read_text(encoding="utf-8"))
ordner = Path(a.ordner)

eingaenge, filter_, labels = ["-i", a.video], [], ["[0:a]"]
for i, e in enumerate(plan, start=1):
    f = ordner / f"{e['klang']}.wav"
    if not f.is_file(): raise SystemExit(f"FEHLER: Klang fehlt: {f} (erst klaenge_erzeugen.py)")
    eingaenge += ["-i", str(f)]
    ms = max(0, int(round(float(e["t"]) * 1000)))
    filter_.append(f"[{i}:a]aformat=sample_rates=48000:channel_layouts=stereo,volume={float(e.get('laut', 0.6))},adelay={ms}|{ms}[k{i}]")
    labels.append(f"[k{i}]")
graph = ";".join(filter_ + [f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=first,"
                            "alimiter=limit=0.84:attack=1:release=30:level=false[a]"])
subprocess.run(["ffmpeg", "-v", "error", "-y", *eingaenge, "-filter_complex", graph, "-map", "0:v", "-map", "[a]",
                "-c:v", "copy", "-c:a", "aac", "-b:a", "256k", "-movflags", "+faststart", a.aus], check=True)
print(f"fertig: {a.aus} ({len(plan)} Klänge)")
