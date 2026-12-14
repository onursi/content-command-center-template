"""Karten-Look: weiße Karte oben auf Schwarz, Kamerafenster unten, die Person freigestellt ragt über die Karte,
Untertitel ein Wort, Hinweis-Pillen, Szenenwechsel, echtes Material in der Karte.

Fest (karten_look/rahmen.html): Hintergrund, Karte, Kopfzeile, Kamerafenster, Freistellung, Untertitel, Pillen, Szenenwechsel.
Je Video schreibt der Agent einen Ordner mit karte.html (+ Bilder/SVGs daneben). karte.html enthält
  - die Szenen als <div class="sc" id="s1">…</div> (Fläche 904×792 px, weiße Karte; Bausteine .box .big .mid .lab .lst .num .row .win .phone)
  - optional <style>…</style>
  - <script> mit SZENEN = w => [["s1", 0, w(9)-.05, symbolHtml, "Titel", "Chip"], …]  (w(i) = Startzeit des i-ten Worts)
             optional NOTIZEN = w => [["2–3 Wörter", von, bis, x, y], …], AUFBAU = w => {…}, ANIMIERE = (t, w) => {…},
             MODI = w => [[von, bis, "voll"|"schwarz"]], KAPITEL = "Thema", AKZENT = "#RRGGBB", ENDE = w => ({…, name, bild})
  - echtes Material als <img class="mm" data-d="name" data-ab="12.4"> (Bildfolge ab Sekunde), Quelle über --material name=pfad.mp4
Beispiel: karten_look/beispiel_karte.html

Aufruf:
  python karten_look.py --kamera kamera.mp4 --woerter woerter.json --ton ton.m4a --karte ordner/karte.html \
      [--material name=pfad.mp4 …] --aus fertig.mp4 [--von 0 --bis 8] [--proben 1.5,6,12] [--teile 2]
--kamera muss 1080×1920 mit 30 Bildern/s sein (macht feinschliff.py).
--proben baut nur Standbilder (probe_*.jpg neben karte.html) zum schnellen Ansehen.
Rechnet schwer (Freistellen + Bild für Bild): nicht mehrere Läufe gleichzeitig starten.
"""
import argparse, json, os, re, shutil, subprocess, sys, time
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8", errors="replace")
HIER = Path(__file__).resolve().parent
RAHMEN = HIER / "karten_look" / "rahmen.html"
FPS = 30


def fehler(t):
    print("FEHLER:", t); sys.exit(1)


def bildzahl(pfad):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets", "-show_entries",
                        "stream=width,height,r_frame_rate,nb_read_packets", "-of", "json", str(pfad)], capture_output=True, text=True)
    s = json.loads(r.stdout or "{}").get("streams", [{}])[0]
    if (s.get("width"), s.get("height")) != (1080, 1920):
        fehler(f"{Path(pfad).name}: {s.get('width')}×{s.get('height')}, erwartet 1080×1920 (erst feinschliff.py)")
    a, b = s.get("r_frame_rate", "0/1").split("/")
    if abs(float(a) / float(b or 1) - FPS) > .01: fehler(f"{Path(pfad).name}: {a}/{b} Bilder/s, erwartet {FPS} (erst feinschliff.py)")
    return int(s.get("nb_read_packets") or 0)


def woerter_laden(pfad):
    d = json.load(open(pfad, encoding="utf-8"))
    ws = d["words"] if isinstance(d, dict) else d
    if not ws or not {"w", "s", "e"} <= set(ws[0]): fehler('woerter: erwartet [{"w","s","e"}] oder {"words": [...]}')
    return ws


KODIER = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p"]


def stuecke(a0, a1, k):
    g = max(1, -(-(a1 - a0) // k))
    return [(s, min(a1, s + g)) for s in range(a0, a1, g)]


def parallel(befehle, was):
    t = time.time()
    codes = [p.wait() for p in [subprocess.Popen(b) for b in befehle]]
    if any(codes): fehler(f"{was} fehlgeschlagen (Rückgabe {codes})")
    print(f"{was}: {len(befehle)} Stücke in {time.time() - t:.0f} s", flush=True)


def seite_oeffnen(p, ordner, ws, mn):
    b = p.chromium.launch(args=["--allow-file-access-from-files"])
    pg = b.new_page(viewport={"width": 1080, "height": 1920})
    pg.goto((Path(ordner) / "video.html").as_uri(), wait_until="networkidle"); pg.evaluate("document.fonts.ready")
    pg.evaluate("n => document.querySelectorAll('.mm').forEach(m => { if (n[m.dataset.d]) m.dataset.n = n[m.dataset.d] })", mn)
    info = pg.evaluate("a => setWords(a[0], a[1])", [[x["s"] for x in ws], ws])
    if info["fehlend"]: fehler(f"Szenen ohne passendes <div id>: {info['fehlend']}")
    if info.get("rand"): fehler(info["rand"])
    fehlt = [m for m in pg.evaluate("[...document.querySelectorAll('.mm')].map(m => m.dataset.d)") if m not in mn and m != "voll"]
    if fehlt: fehler(f"Material ohne --material: {sorted(set(fehlt))}")
    return b, pg


def bild_setzen(pg, n):
    pg.evaluate("a => setT(a[0], a[1], a[2])", [n / FPS, f"frames/k{n:05d}.jpg", f"frames/p{n:05d}.webp"])


def render_teil(cfg_pfad):
    """Ein Render-Stück (eigener Prozess, eigener Browser): Bilder a0..a1 als Video ohne Ton."""
    c = json.loads(Path(cfg_pfad).read_text(encoding="utf-8"))
    ws = woerter_laden(c["woerter"])
    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        b, pg = seite_oeffnen(p, c["ordner"], ws, c["mn"])
        ff = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "image2pipe", "-framerate", str(FPS), "-i", "-"] + KODIER + [c["aus"]],
                              stdin=subprocess.PIPE)
        for n in range(c["a0"], c["a1"]):
            bild_setzen(pg, n); ff.stdin.write(pg.screenshot(type="jpeg", quality=93))
            if (n - c["a0"]) % 300 == 0: print("render", c["a0"], "+", n - c["a0"], "/", c["a1"] - c["a0"], flush=True)
        ff.stdin.close(); ff.wait(); b.close()
        if ff.returncode: fehler("ffmpeg fehlgeschlagen")


def karte_einsetzen(karte, ziel):
    k = karte.read_text(encoding="utf-8")
    stil = "\n".join(re.findall(r"<style[^>]*>(.*?)</style>", k, re.S))
    skripte = "\n".join(re.findall(r"<script[^>]*>.*?</script>", k, re.S))
    rumpf = re.sub(r"<style[^>]*>.*?</style>|<script[^>]*>.*?</script>", "", k, flags=re.S)
    if 'class="sc"' not in rumpf: fehler("karte.html enthält keine Szene (<div class=\"sc\" id=\"s1\">)")
    if "SZENEN" not in skripte: fehler("karte.html setzt SZENEN nicht")
    r = RAHMEN.read_text(encoding="utf-8").replace("/*KARTE_STIL*/", stil).replace("<!--KARTE-->", rumpf).replace("<!--KARTE_SKRIPT-->", skripte)
    (ziel / "video.html").write_text(r, encoding="utf-8")


def material(ordner, eintraege):
    n = {}
    for e in eintraege:
        if "=" not in e: fehler(f"--material {e!r}: Form name=pfad.mp4")
        name, pfad = e.split("=", 1)
        if not Path(pfad).is_file(): fehler(f"Material fehlt: {pfad}")
        z = ordner / "m" / name
        st = Path(pfad).stat(); q = f"{Path(pfad).resolve()}|{st.st_size}|{int(st.st_mtime)}"
        qf = z / ".quelle"
        if z.is_dir() and qf.is_file() and qf.read_text(encoding="utf-8") != q: shutil.rmtree(z)
        if not (z.is_dir() and any(z.glob("*.jpg"))):
            z.mkdir(parents=True, exist_ok=True)
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", pfad, "-vf", f"fps={FPS},scale='min(iw,1280)':-2", "-q:v", "2", str(z / "%04d.jpg")], check=True)
        qf.write_text(q, encoding="utf-8")
        n[name] = len(list(z.glob("*.jpg")))
        print("material", name, n[name], "bilder")
    return n


def freistellen(kamera, fr, a0, a1, teile):
    befehle = [[sys.executable, str(HIER / "freistellen.py"), str(Path(kamera).resolve()), str(fr), str(s), str(e)]
               for s, e in stuecke(a0, a1, teile)]
    parallel(befehle, "Freistellen")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--kamera", required=True); ap.add_argument("--woerter", required=True); ap.add_argument("--ton")
    ap.add_argument("--karte", required=True)
    ap.add_argument("--material", action="append", default=[]); ap.add_argument("--aus")
    ap.add_argument("--von", type=float, default=0.0); ap.add_argument("--bis", type=float)
    ap.add_argument("--proben", help="nur Standbilder zu diesen Sekunden, z. B. 1.5,6,12")
    ap.add_argument("--teile", type=int, default=2, help="Stücke gleichzeitig (Standard 2; 1 = alles nacheinander, schont schwache Rechner)")
    ap.add_argument("--behalten", action="store_true", help="Zwischenbilder nicht löschen")
    ap.add_argument("--render-teil", help=argparse.SUPPRESS)
    a = ap.parse_args()
    if a.render_teil: return render_teil(a.render_teil)

    if not a.proben and not (a.aus and a.ton): fehler("--aus und --ton fehlen")
    gesamt = bildzahl(a.kamera)
    if a.ton and not Path(a.ton).is_file(): fehler(f"Ton fehlt: {a.ton}")
    karte = Path(a.karte).resolve(); ordner = karte.parent
    ws = woerter_laden(a.woerter)
    karte_einsetzen(karte, ordner)
    # Bildwechsel „voll“ braucht die Kamera als Material – selbst ergänzen, wenn die Karte es nutzt
    if re.search(r"""MODI[\s\S]*?['"]voll['"]""", karte.read_text(encoding="utf-8")) and not any(m.split("=", 1)[0] == "voll" for m in a.material):
        a.material = a.material + [f"voll={a.kamera}"]
    mn = material(ordner, a.material)
    fr = ordner / "frames"

    if a.proben:
        proben = [float(x) for x in a.proben.split(",")]
        for s in proben:
            n = int(s * FPS)
            if not (fr / f"p{n:05d}.webp").is_file(): freistellen(a.kamera, fr, n, n + 1, 1)
        from playwright.sync_api import sync_playwright
        with sync_playwright() as p:
            b, pg = seite_oeffnen(p, ordner, ws, mn)
            for s in proben:
                bild_setzen(pg, int(s * FPS)); z = ordner / f"probe_{s:06.2f}.jpg"; pg.screenshot(path=str(z), type="jpeg", quality=88); print("probe", z)
            b.close()
        return

    t0 = time.time()
    a0 = int(round(a.von * FPS)); a1 = min(gesamt, int(round(a.bis * FPS))) if a.bis else gesamt
    shutil.rmtree(fr, ignore_errors=True)
    teile = stuecke(a0, a1, max(1, a.teile))
    freistellen(a.kamera, fr, a0, a1, max(1, a.teile))
    tmp = ordner / "teile"; shutil.rmtree(tmp, ignore_errors=True); tmp.mkdir()
    woerter = str(Path(a.woerter).resolve()); befehle = []; liste = []
    for i, (s, e) in enumerate(teile):
        cfg = tmp / f"teil{i}.json"; aus = tmp / f"teil{i}.mp4"
        cfg.write_text(json.dumps({"ordner": str(ordner), "woerter": woerter, "mn": mn, "a0": s, "a1": e, "aus": str(aus)}), encoding="utf-8")
        befehle.append([sys.executable, str(Path(__file__).resolve()), "--kamera", a.kamera, "--woerter", woerter, "--karte", str(karte),
                        "--render-teil", str(cfg)])
        liste.append(f"file '{aus.as_posix()}'")
    parallel(befehle, "Rendern")
    (tmp / "liste.txt").write_text("\n".join(liste) + "\n", encoding="utf-8")
    r = subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(tmp / "liste.txt"),
                        "-ss", f"{a0 / FPS:.3f}", "-t", f"{(a1 - a0) / FPS:.3f}", "-i", a.ton,
                        "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-c:a", "aac", "-b:a", "256k",
                        "-shortest", "-movflags", "+faststart", a.aus])
    if r.returncode: fehler("Zusammenfügen fehlgeschlagen")
    shutil.rmtree(tmp, ignore_errors=True)
    if not a.behalten: shutil.rmtree(fr, ignore_errors=True)
    print(f"fertig {a.aus}: {a1 - a0} Bilder in {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
