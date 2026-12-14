"""Erzeugt eigene Klänge für die Schnitte (keine fremden Dateien, keine Lizenzfragen).

Aufruf:  python klaenge_erzeugen.py [--ziel klaenge]
Legt an: whoosh.wav (Übergang), hit.wav (dumpfer Schlag auf einem starken Wort), tick.wav (leises Klicken, Aufzählung),
         ding.wav (heller Ton, Ergebnis/Zahl), pop.wav (kurz, Pille erscheint).
Wer echte Aufnahmen will: lizenzfreie Klänge (z. B. CC0) mit denselben Dateinamen in den Ordner legen, sie werden dann benutzt.
"""
import argparse, subprocess
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pathlib import Path

KLAENGE = {
    # Rauschen, das an- und abschwillt, mit wanderndem Filter = Luftzug
    "whoosh": "anoisesrc=d=0.6:c=pink:a=0.6,bandpass=f=1200:width_type=o:w=2,"
              "afade=t=in:d=0.28:curve=exp,afade=t=out:st=0.3:d=0.3:curve=exp,volume=2.2",
    # tiefer Sinus, der schnell nach unten fällt, plus kurzer Knack
    "hit": "aevalsrc='0.9*sin(2*PI*(55+90*exp(-t*18))*t)*exp(-t*7)+0.25*(random(0)-0.5)*exp(-t*60)':d=0.6",
    "tick": "aevalsrc='0.6*sin(2*PI*2400*t)*exp(-t*90)':d=0.08",
    "ding": "aevalsrc='0.45*(sin(2*PI*1320*t)+0.5*sin(2*PI*2640*t))*exp(-t*5)':d=1.0",
    "pop": "aevalsrc='0.7*sin(2*PI*(380+900*exp(-t*40))*t)*exp(-t*30)':d=0.15",
}

ap = argparse.ArgumentParser()
ap.add_argument("--ziel", default=str(Path(__file__).resolve().parent / "klaenge"))
a = ap.parse_args()
ziel = Path(a.ziel); ziel.mkdir(parents=True, exist_ok=True)
for name, quelle in KLAENGE.items():
    f = ziel / f"{name}.wav"
    if f.exists():
        print("vorhanden:", f.name); continue
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "lavfi", "-i", quelle, "-ar", "48000", "-ac", "2", str(f)], check=True)
    print("erzeugt:", f.name)
