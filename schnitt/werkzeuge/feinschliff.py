"""Feinschliff in einem Durchgang: Format angleichen, Tempo 1,1, Farbe, Stimme.

Aufruf:  python feinschliff.py <roh_schnitt.mp4> <aus.mp4> [--tempo 1.1] [--farbe 2b|original] [--ohne-stimme]

Farbe „2b“ (golden, weniger Glanz): warm wie Abendsonne, Glanz auf Stirn und Nase gedämpft. Gewählt nach dem Vergleich
von sieben Proben. Nur fürs Kamerabild gedacht, nicht für Bildschirmaufnahmen oder Grafiken.
Stimme: Rauschen leicht raus, Hochpass 80 Hz, Präsenz 2–5 kHz leicht hoch, sanfter Kompressor, Ziel −14 LUFS / −1 dBTP.
HDR (iPhone „HLG“/Dolby Vision, HDR10): wird von selbst auf normales SDR umgerechnet (zscale + tonemap), sonst wirkt es blass.
Format: immer 1080×1920 (Hochformat, füllt das Bild, Ränder werden abgeschnitten) mit 30 Bildern/s, so wie karten_look.py es braucht.
Nach dem Tempo stimmen die Wortzeiten nicht mehr: danach transkribieren.py auf die neue Datei laufen lassen.
"""
import argparse, json, subprocess
import sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")

# HDR → SDR (npl=203 trifft den normalen Look; npl=100 wirkt überbelichtet)
TONEMAP = ("zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,"
           "zscale=t=bt709:m=bt709:r=tv,format=yuv420p,"
           "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709")


def ist_hdr(pfad):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer",
                        "-of", "json", pfad], capture_output=True, text=True)
    t = ((json.loads(r.stdout or "{}").get("streams") or [{}])[0]).get("color_transfer", "")
    return t in ("arib-std-b67", "smpte2084")

FARBE_2B = ("curves=all='0/0 0.6/0.59 0.8/0.74 0.92/0.83 1/0.9',"
            "colorbalance=rm=0.08:gm=0.03:bm=-0.10:rh=0.04:bh=-0.05,"
            "curves=r='0/0 0.5/0.54 1/1':b='0/0 0.5/0.45 1/0.95',"
            "eq=saturation=1.15:gamma=0.96")
STIMME = ("afftdn=nf=-25,highpass=f=80,equalizer=f=3500:t=q:w=1.2:g=2.5,"
          "acompressor=threshold=-20dB:ratio=3:attack=10:release=150:makeup=2,"
          "loudnorm=I=-14:TP=-1:LRA=11")

ap = argparse.ArgumentParser()
ap.add_argument("ein"); ap.add_argument("aus")
ap.add_argument("--tempo", type=float, default=1.1)
ap.add_argument("--farbe", default="2b", choices=["2b", "original"])
ap.add_argument("--ohne-stimme", action="store_true")
a = ap.parse_args()

v = ([TONEMAP] if ist_hdr(a.ein) else []) + [f"setpts=PTS/{a.tempo}", "fps=30",
     "scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos", "crop=1080:1920", "setsar=1"]
if a.farbe == "2b":
    v.append(FARBE_2B)
au = [f"atempo={a.tempo}"]
if not a.ohne_stimme:
    au.append(STIMME)

subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", a.ein,
                "-vf", ",".join(v), "-af", ",".join(au),
                "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
                "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-movflags", "+faststart", a.aus], check=True)
print("fertig:", a.aus)
