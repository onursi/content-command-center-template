"""Roh-Schnitt: Sprechbereiche behalten, Versprecher und Pausen raus.

Aufruf:  python roh_schnitt.py <projektordner>
Erwartet im Projektordner eine schnitt.json:
  {"source": "rohvideo.mp4", "drop": [[12.4, 15.1], [40.0, 41.2]]}
  source = Pfad zum Rohvideo (relativ zum Projektordner oder absolut)
  drop   = Bereiche in Sekunden, die raus sollen (Versprecher, Fehlstarts). Der Agent findet sie im Transkript
           (gleicher Satzanfang zweimal = erster Anlauf raus).
Pausen über 0,25 s fallen von selbst weg. Ergebnis: roh_schnitt_v1.mp4 und edl.json (welche Stelle woher kommt).
Das Bild wird gleich auf 1080×1920 / 30 Bilder/s gebracht (Handy-4K ist sonst sehr langsam), HDR auf normales SDR umgerechnet.
"""
import json, re, subprocess, sys
sys.stdout.reconfigure(encoding="utf-8", errors="replace")
from pathlib import Path

PRE, POST = 0.07, 0.10      # Luft vor/nach jedem Sprechbereich
NOISE, MIN_SIL = "-38dB", 0.25

# HDR → SDR (iPhone „HLG“, HDR10); npl=203 trifft den normalen Look
TONEMAP = ("zscale=t=linear:npl=203,format=gbrpf32le,zscale=p=bt709,tonemap=hable:desat=0,"
           "zscale=t=bt709:m=bt709:r=tv,format=yuv420p,"
           "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709")
FORMAT = "fps=30,scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos,crop=1080:1920,setsar=1"

proj = Path(sys.argv[1])
cfg = json.loads((proj / "schnitt.json").read_text(encoding="utf-8"))
src = cfg["source"]
if not Path(src).is_absolute():
    src = str(proj / src)

dur = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", src],
                           capture_output=True, text=True).stdout)
log = subprocess.run(["ffmpeg", "-hide_banner", "-i", src, "-af", f"silencedetect=noise={NOISE}:d={MIN_SIL}", "-vn", "-f", "null", "-"],
                     capture_output=True, text=True).stderr
starts = [float(x) for x in re.findall(r"silence_start: ([\d.]+)", log)]
ends = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", log)]
if len(ends) < len(starts):
    ends.append(dur)

# Sprechbereiche = Lücken zwischen den Stillen
speech, t = [], 0.0
for s, e in zip(starts, ends):
    if s > t:
        speech.append([t, s])
    t = e
if t < dur:
    speech.append([t, dur])


def subtract(a, b):
    """Teile eines Sprechbereichs, die außerhalb aller drop-Bereiche liegen."""
    parts = [[a, b]]
    for d0, d1 in cfg.get("drop", []):
        nxt = []
        for p0, p1 in parts:
            if d1 <= p0 or d0 >= p1:
                nxt.append([p0, p1])
                continue
            if p0 < d0:
                nxt.append([p0, d0])
            if d1 < p1:
                nxt.append([d1, p1])
        parts = nxt
    return parts


pieces = [p for a, b in speech for p in subtract(a, b)]
keep = []
for a, b in pieces:
    if b - a < 0.12:
        continue
    a, b = max(0.0, a - PRE), min(dur, b + POST)
    if keep and a - keep[-1][1] < 0.05:
        keep[-1][1] = b
    else:
        keep.append([a, b])

edl, out = [], 0.0
for a, b in keep:
    edl.append({"src0": round(a, 3), "src1": round(b, 3), "out0": round(out, 3), "out1": round(out + b - a, 3)})
    out += b - a
(proj / "edl.json").write_text(json.dumps(edl, indent=1), encoding="utf-8")

parts, labels = [], []
for i, (a, b) in enumerate(keep):
    fade = min(0.008, (b - a) / 4)
    parts.append(f"[0:v]trim={a:.3f}:{b:.3f},setpts=PTS-STARTPTS[v{i}];"
                 f"[0:a]atrim={a:.3f}:{b:.3f},asetpts=PTS-STARTPTS,afade=t=in:d={fade},afade=t=out:st={b-a-fade:.3f}:d={fade}[a{i}];")
    labels.append(f"[v{i}][a{i}]")
trc = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=color_transfer", "-of", "csv=p=0", src],
                     capture_output=True, text=True).stdout.strip().split(",")[0].strip()
kette = (TONEMAP + "," if trc in ("arib-std-b67", "smpte2084") else "") + FORMAT
graph = "".join(parts) + "".join(labels) + f"concat=n={len(keep)}:v=1:a=1[vc][a];[vc]{kette}[v]"
(proj / "cut_filter.txt").write_text(graph, encoding="utf-8")
subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src, "-/filter_complex", str(proj / "cut_filter.txt"),
                "-map", "[v]", "-map", "[a]", "-c:v", "libx264", "-crf", "18", "-preset", "medium", "-pix_fmt", "yuv420p",
                "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709",
                "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", str(proj / "roh_schnitt_v1.mp4")], check=True)
print(f"{proj.name}: {len(keep)} Stücke, {dur:.1f} s -> {out:.1f} s  (roh_schnitt_v1.mp4)")
