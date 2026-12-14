import http.server
import socketserver
import os
import sys
import re
import posixpath
import urllib.parse
from pathlib import Path
import traceback
import time
import json
import hmac
import threading
import agent_ausloeser   # startet Agenten nur bei echter Arbeit
import einstellungen as E
import impulse

WEB_DIR = E.HIER
UPLOAD_DIR = E.UPLOAD_DIR      # Rohaufnahmen aus dem Board
DATA_FILE = E.DATA_FILE
STATE_FILE = E.STATE_FILE
MAX_UPLOAD = 8 * 1024 ** 3

PORT = E.PORT
HOST = E.HOST
LOG_FILE = WEB_DIR / "server.log"
# Nur diese Dateien aus dem Programmordner werden ausgeliefert (kein Zugriff auf .env, config.json, Code)
OEFFENTLICH = {"/data.json", "/manifest.json", "/favicon.ico", "/favicon-16x16.png",
               "/favicon-32x32.png", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png", "/command-center.ico"}
# Die Oberfläche liegt in oberflaeche/ und wird unter / ausgeliefert (nur die Dateiarten der Oberfläche)
OBERFLAECHE = WEB_DIR / "oberflaeche"
OBERFLAECHE_ARTEN = {".html", ".js", ".css", ".svg", ".png", ".woff2"}
STATE_LOCK = threading.Lock()
JSON_ROUTEN = ("/api/state", "/api/item", "/api/ideen")
NICHT_DRIN = "In der Vorlage nicht enthalten"


def ohne_alt(pfad):
    """Ältere Aufrufe der Oberfläche beginnen mit /alt/ – gleich behandeln wie ohne."""
    return pfad[4:] if pfad == "/alt" or pfad.startswith("/alt/") or pfad.startswith("/alt?") else pfad


def ideen_zusammenfuehren(alt, neu, basis=None):
    """Ideenliste von der Oberfläche übernehmen, ohne Neueres zu verlieren.
    - Gleiche Idee in beiden: die neuere Fassung gewinnt ganz (Maßstab 'geaendert' bzw. 'bearbeitet').
    - Gespeicherte Ideen, die in der Liste fehlen und jünger sind als die jüngste Idee, die die Seite kannte
      (id = Anlage-Zeit in ms, 'basis' von der Seite), sind inzwischen entstanden (z. B. über MCP) und bleiben.
      Fehlen ältere Ideen, wurden sie gelöscht."""
    if not isinstance(alt, list):
        return neu
    alt_map = {str(i.get("id")): i for i in alt if isinstance(i, dict)}

    def _ms(i):
        try:
            return int(str(i.get("id")))
        except (TypeError, ValueError):
            return 0

    def stempel(x):
        return max(str(x.get("geaendert") or ""), str(x.get("bearbeitet") or ""))

    ergebnis = []
    for i in neu:
        if not isinstance(i, dict):
            continue
        a = alt_map.get(str(i.get("id")))
        if a and stempel(a) > stempel(i):
            i = a
        ergebnis.append(i)
    neu_ids = {str(i.get("id")) for i in ergebnis}
    # Nur Ideen zählen, die schon gespeichert waren: eine eben neu angelegte Idee darf eine inzwischen
    # von anderer Seite angelegte (jüngere als 'basis') nicht als „gelöscht“ erscheinen lassen.
    juengste = max((_ms(i) for i in ergebnis if str(i.get("id")) in alt_map), default=0)
    try:
        juengste = max(juengste, int(basis or 0))
    except (TypeError, ValueError):
        pass
    for a in alt:
        if isinstance(a, dict) and str(a.get("id")) not in neu_ids and _ms(a) > juengste:
            ergebnis.append(a)
    return ergebnis

if sys.stderr is None:
    sys.stderr = open(WEB_DIR / "stderr.log", "a", encoding="utf-8")
if sys.stdout is None:
    sys.stdout = open(WEB_DIR / "stdout.log", "a", encoding="utf-8")

def log(msg):
    try:
        with open(LOG_FILE, "a", encoding="utf-8") as f:
            f.write(f"[{time.strftime('%Y-%m-%d %H:%M:%S')}] {msg}\n")
    except Exception:
        pass

def read_state():
    try:
        s = json.loads(STATE_FILE.read_text(encoding="utf-8"))
    except Exception:
        s = {}
    s.setdefault("items", {}); s.setdefault("ideen", [])
    return s

def write_state(state):
    body = json.dumps(state, ensure_ascii=False, indent=1).encode("utf-8")
    tmp = STATE_FILE.with_suffix(".tmp")
    tmp.write_bytes(body)
    os.replace(tmp, STATE_FILE)

class MediaStreamingHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(WEB_DIR), **kwargs)

    def log_message(self, format, *args):
        log("%s - - [%s] %s" % (self.client_address[0], self.log_date_time_string(), format % args))

    def translate_path(self, path):
        clean = posixpath.normpath(urllib.parse.unquote(path.split("?")[0]))   # "/fonts/../x" -> "/x"
        for prefix, base in E.MEDIEN:
            prefix = "/" + prefix
            if clean.startswith(prefix):
                target = (base / clean[len(prefix):].lstrip("/")).resolve()
                if base.resolve() not in target.parents:
                    return str(base / "__gesperrt__")
                return str(target)
        if clean == "/data.json":
            return str(DATA_FILE)
        if clean in OEFFENTLICH or clean.startswith("/fonts/"):
            return super().translate_path(clean)
        ziel = (OBERFLAECHE / ("index.html" if clean in ("/", "") else clean.lstrip("/"))).resolve()
        if OBERFLAECHE.resolve() in ziel.parents and ziel.suffix.lower() in OBERFLAECHE_ARTEN:
            return str(ziel)
        return str(WEB_DIR / "__gesperrt__")

    # ------------------------------------------------ Herkunft prüfen (CSRF, DNS-Rebinding)
    def _abweisen(self, code, grund):
        log(f"Abgewiesen ({code}): {grund} · {self.command} {self.path.split('?')[0]} · Host={self.headers.get('Host')!r}")
        self.send_error(code, grund)

    def _host_ok(self):
        """Nur Anfragen an erlaubte Hostnamen (127.0.0.1, localhost, sicherheit.erlaubte_hosts)."""
        if E.host_erlaubt(self.headers.get("Host")):
            return True
        self._abweisen(403, "Host nicht erlaubt (in config.json unter sicherheit.erlaubte_hosts eintragen)")
        return False

    def _post_ok(self):
        """POST nur vom eigenen Board: Host, Origin/Referer (falls gesendet) und geteiltes Token."""
        if not self._host_ok():
            return False
        origin = self.headers.get("Origin")
        if origin is not None:
            if not E.host_erlaubt(origin):          # auch "null" (Sandbox, file://) wird abgewiesen
                self._abweisen(403, "Origin nicht erlaubt"); return False
        elif self.headers.get("Referer") and not E.host_erlaubt(self.headers.get("Referer")):
            self._abweisen(403, "Referer nicht erlaubt"); return False
        soll = E.token()
        if soll and not hmac.compare_digest(self.headers.get("X-CCC-Token", ""), soll):
            self._abweisen(403, "Token fehlt oder falsch"); return False
        return True

    def do_HEAD(self):
        self.path = ohne_alt(self.path)
        if self._host_ok():
            super().do_HEAD()

    # Gemeinsamer Stand (Pipeline-Stufen, Häkchen, Ideen) für Handy und PC
    def _json(self, code, daten):
        body = json.dumps(daten, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _json_body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > 2_000_000:
            return None
        try:
            d = json.loads(self.rfile.read(n).decode("utf-8"))
        except Exception:
            return None
        return d if isinstance(d, dict) else None

    def _version(self):
        t = []
        for p in (DATA_FILE, STATE_FILE):
            try:
                t.append(str(p.stat().st_mtime_ns))
            except OSError:
                t.append("0")
        return {"v": "-".join(t + [impulse.stand()]), "impulse": impulse.stand()}

    def do_GET(self):
        self.path = ohne_alt(self.path)
        if not self._host_ok():
            return
        route = self.path.split("?")[0]
        if route == "/api/impulse":
            try:
                return self._json(200, impulse.uebersicht())
            except impulse.Fehler as ex:
                return self._json(500, {"ok": False, "fehler": str(ex)})
        if route == "/api/version":
            return self._json(200, self._version())
        if route.startswith("/api/") and route not in ("/api/config", "/api/state"):
            return self._json(404, {"ok": False, "fehler": NICHT_DRIN})
        if self.path.split("?")[0].endswith("/api/config"):
            # Das Token steht nur hier: fremde Webseiten können diese Antwort nicht lesen (kein CORS, Host-Prüfung)
            body = json.dumps({"anzeigename": E.ANZEIGENAME, "agent_aktiv": E.AGENT_AKTIV, "token": E.token(),
                               "marken": E.MARKEN},
                              ensure_ascii=False).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        if self.path.split("?")[0].endswith("/api/state"):
            body = STATE_FILE.read_bytes() if STATE_FILE.is_file() else b"{}"
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        super().do_GET()

    def upload(self):
        """POST /api/upload?name=<dateiname>&titel=<titel> – Rohaufnahme als Rohdaten im Body (gestreamt).
        Legt die Datei in UPLOAD_DIR ab und einen neuen Eintrag (Stufe Roh, Auto-Schnitt wartet) in data.json an."""
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        name = (q.get("name") or ["aufnahme.mov"])[0]
        titel = (q.get("titel") or [""])[0].strip()[:120]
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > MAX_UPLOAD:
            self.send_error(413); return
        ext = Path(name).suffix.lower()
        if ext not in (".mov", ".mp4", ".m4v", ".webm"):
            self.send_error(415, "nur Videodateien"); return
        stamp = time.strftime("%Y-%m-%d_%H%M%S")
        stamm = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(name).stem)[:40] or "aufnahme"
        UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
        ziel = UPLOAD_DIR / f"{stamp}_{stamm}{ext}"
        tmp = ziel.with_suffix(ext + ".part")
        rest = n
        with open(tmp, "wb") as f:
            while rest > 0:
                chunk = self.rfile.read(min(rest, 1024 * 1024))
                if not chunk:
                    break
                f.write(chunk); rest -= len(chunk)
        if rest > 0:
            tmp.unlink(missing_ok=True); self.send_error(400, "Upload abgebrochen"); return
        os.replace(tmp, ziel)
        # Mehrere Anläufe (2026-10-21): ?zu=<id> hängt diese Datei als weiteren Anlauf an ein bestehendes Video an
        zu = (q.get("zu") or [""])[0].strip()
        if zu:
            with STATE_LOCK:
                daten = json.loads(DATA_FILE.read_text(encoding="utf-8"))
                item = next((i for i in daten.get("items", []) if i["id"] == zu), None)
                if item is None:
                    self.send_error(404, "Video unbekannt"); return
                item.setdefault("roh_weitere", []).append(f"media_uploads/{ziel.name}")
                t2 = DATA_FILE.with_suffix(".tmp"); t2.write_text(json.dumps(daten, ensure_ascii=False, indent=1), encoding="utf-8"); os.replace(t2, DATA_FILE)
            log(f"Upload {ziel.name} ({n} Bytes) -> weiterer Anlauf für {zu}")
            body = json.dumps({"id": zu, "datei": ziel.name}).encode("utf-8")
            self.send_response(200)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)
            return
        mehr = (q.get("mehr") or [""])[0] == "1"   # weitere Anläufe folgen: Agent wartet, bis das Board „wartet“ setzt
        iid = "upload-" + time.strftime("%Y%m%d-%H%M%S")
        eintrag = {"id": iid, "titel": titel or "Neue Rohaufnahme", "untertitel": "Wird automatisch geschnitten",
                   "take": "Upload", "stage": "aufgenommen", "datum": time.strftime("%Y-%m-%d"),
                   "roh": f"media_uploads/{ziel.name}", "texte": []}
        with STATE_LOCK:
            daten = json.loads(DATA_FILE.read_text(encoding="utf-8"))
            daten.setdefault("items", []).insert(0, eintrag)
            t2 = DATA_FILE.with_suffix(".tmp"); t2.write_text(json.dumps(daten, ensure_ascii=False, indent=1), encoding="utf-8"); os.replace(t2, DATA_FILE)
            state = read_state()
            state["items"][iid] = {"auto": {"status": "hochladen" if mehr else "wartet", "seit": time.strftime("%Y-%m-%dT%H:%M:%S")}}
            write_state(state)
        agent_ausloeser.wecken()
        log(f"Upload {ziel.name} ({n} Bytes) -> {iid}")
        body = json.dumps({"id": iid, "datei": ziel.name}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def bild_upload(self):
        """POST /api/bild?id=<video_id>&name=<datei> – neues Thumbnail (jpg/png/webp) für ein Video.
        Speichert als JPG unter UPLOAD_DIR/thumbnails, merkt sich das alte Bild in bild_vorher."""
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        iid = (q.get("id") or [""])[0]
        name = (q.get("name") or ["bild.jpg"])[0]
        n = int(self.headers.get("Content-Length") or 0)
        ext = Path(name).suffix.lower()
        if not iid or n <= 0 or n > 30 * 1024 ** 2:
            self.send_error(413); return
        if ext not in (".jpg", ".jpeg", ".png", ".webp"):
            self.send_error(415, "nur JPG, PNG oder WebP"); return
        ordner = UPLOAD_DIR / "thumbnails"; ordner.mkdir(parents=True, exist_ok=True)
        stamp = time.strftime("%Y-%m-%d_%H%M%S")
        roh = ordner / f"{re.sub(r'[^A-Za-z0-9_-]+', '_', iid)}_{stamp}{ext}"
        roh.write_bytes(self.rfile.read(n))
        ziel = roh.with_suffix(".jpg")
        if ext != ".jpg":
            import subprocess
            r = subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(roh), "-q:v", "2", str(ziel)],
                               capture_output=True, creationflags=0x08000000 if os.name == "nt" else 0)   # Windows: kein Konsolenfenster
            if r.returncode != 0 or not ziel.is_file():
                self.send_error(500, "Umwandlung in JPG fehlgeschlagen"); return
            roh.unlink(missing_ok=True)
        web = f"media_uploads/thumbnails/{ziel.name}"
        with STATE_LOCK:
            daten = json.loads(DATA_FILE.read_text(encoding="utf-8"))
            orig = next((i for i in daten.get("items", []) if i["id"] == iid), None)
            if orig is None:
                self.send_error(404, "Video unbekannt"); return
            state = read_state()
            e = state["items"].setdefault(iid, {})
            if "bild_vorher" not in e:
                e["bild_vorher"] = e.get("bild") or orig.get("bild") or ""
            e["bild"] = web
            write_state(state)
        log(f"Thumbnail {ziel.name} -> {iid}")
        body = json.dumps({"bild": web}).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        self.path = ohne_alt(self.path)
        route = self.path.split("?")[0]
        if not self._post_ok():
            return
        if route.endswith("/api/upload"):
            return self.upload()
        if route.endswith("/api/bild"):
            return self.bild_upload()
        if route.endswith("/api/anm_medium"):
            return self.medium_upload()
        weitere = {"/api/impulse": self.impulse_post, "/api/marke": self.marke_setzen,
                   "/api/idee_verknuepfen": self.idee_verknuepfen}
        if route in weitere:
            if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
                return self._abweisen(415, "Content-Type application/json noetig")
            d = self._json_body()
            if d is None:
                return self._json(400, {"ok": False, "fehler": "JSON-Objekt nötig"})
            try:
                return weitere[route](d)
            except impulse.Fehler as ex:
                return self._json(500, {"ok": False, "fehler": str(ex)})
        if not any(route.endswith(r) for r in JSON_ROUTEN):
            n = int(self.headers.get("Content-Length") or 0)
            if 0 < n <= 2_000_000:
                self.rfile.read(n)
            return self._json(404, {"ok": False, "fehler": NICHT_DRIN})
        # JSON-Routen nur mit application/json: ein <form enctype="text/plain"> kann das nicht senden
        if (self.headers.get("Content-Type") or "").split(";")[0].strip().lower() != "application/json":
            return self._abweisen(415, "Content-Type application/json noetig")
        n = int(self.headers.get("Content-Length") or 0)
        if n <= 0 or n > 2_000_000:
            self.send_error(413); return
        try:
            data = json.loads(self.rfile.read(n).decode("utf-8"))
            if not isinstance(data, dict):
                raise ValueError("kein Objekt")
        except Exception as e:
            self.send_error(400, str(e)); return
        with STATE_LOCK:
            if route.endswith("/api/state"):
                # alte Fassung: ganzer Stand (bleibt für Kompatibilität)
                state = data
            else:
                state = read_state()
                if route.endswith("/api/item"):
                    # {"id": "...", "set": {...}} – führt nur die Felder dieses Eintrags zusammen
                    iid, felder = data.get("id"), data.get("set")
                    if not isinstance(iid, str) or not isinstance(felder, dict):
                        self.send_error(400, "id und set noetig"); return
                    eintrag = state["items"].setdefault(iid, {})
                    for k, v in felder.items():
                        if v is None:
                            eintrag.pop(k, None)
                        else:
                            eintrag[k] = v
                else:
                    # {"ideen": [...], "basis": <jüngste bekannte id>} – Ideenliste, Neueres bleibt erhalten
                    if not isinstance(data.get("ideen"), list):
                        self.send_error(400, "ideen noetig"); return
                    if "basis" in data:
                        state["ideen"] = ideen_zusammenfuehren(state.get("ideen"), data["ideen"], data.get("basis"))
                    else:
                        state["ideen"] = data["ideen"]
            write_state(state)
        agent_ausloeser.wecken()
        self.send_response(204)
        self.end_headers()

    # ------------------------------------------------ Impulse, Kanal, Idee verknüpfen, Medien
    def impulse_post(self, d):
        """POST /api/impulse {was: impuls_neu | impuls_aendern | eintrag_neu | eintrag_aendern | idee_daraus}"""
        was = str(d.get("was") or "")
        iid = str(d.get("impuls_id") or "") or None
        if was == "impuls_neu":
            return self._json(200, impulse.impuls_neu(d.get("name"), d.get("beschreibung")))
        if was == "impuls_aendern":
            return self._json(200, impulse.impuls_aendern(iid, {k: d[k] for k in
                              ("name", "beschreibung", "archiviert", "gruppen", "gruppe_umbenennen") if k in d}))
        if was == "eintrag_neu":
            return self._json(200, impulse.eintrag_neu(iid, str(d.get("url") or "").strip(), d.get("text"), d.get("gruppe")))
        if was == "eintrag_aendern":
            felder = {k: d[k] for k in ("text", "titel", "gruppe", "impuls_id", "weg") if k in d}
            return self._json(200, impulse.eintrag_aendern(str(d.get("id") or ""), felder))
        if was == "idee_daraus":
            return self._json(200, self._impuls_idee(iid, d))
        if was in ("rat_start", "recherche_start"):
            return self._json(200, {"ok": False, "fehler": NICHT_DRIN})
        return self._json(400, {"ok": False, "fehler": "Unbekannte Anfrage"})

    def _impuls_idee(self, iid, d):
        """„Idee daraus“: ganze Mappe (gruppe fehlt) oder eine Gruppe ("" = ohne Gruppe)."""
        gruppe = d.get("gruppe") if "gruppe" in d else None
        stoff = impulse.stoff_fuer_idee(iid, gruppe)
        titel = str(d.get("titel") or "").strip()[:200] or (stoff["name"] + (f" – {gruppe}" if gruppe else ""))
        teile = [titel] + stoff["wolken"]
        if stoff["quellen"]:
            teile.append("Quellen:\n" + "\n".join(f"- {q['titel']} – {q['url']}" for q in stoff["quellen"][:30]))
        marken = {m["id"] for m in E.MARKEN}
        marke = d.get("marke") if d.get("marke") in marken else "unklar"
        stempel = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()) + ".000Z"
        idee = {"id": str(int(time.time() * 1000)), "text": "\n\n".join(teile)[:20000], "quelle": "Impuls: " + stoff["name"],
                "marke": marke, "stufe": "idee", "impuls_id": iid, "impuls_gruppe": gruppe or "",
                "quellen": stoff["quellen"][:30], "zeit": time.strftime("%Y-%m-%dT%H:%M:%S"), "geaendert": stempel}
        with STATE_LOCK:
            state = read_state()
            state.setdefault("ideen", []).append(idee)
            write_state(state)
        impulse.idee_markieren(stoff["eintrag_ids"], idee["id"])
        return {"ok": True, "idee_id": idee["id"], "titel": titel}

    def marke_setzen(self, d):
        """POST /api/marke {id, marke}: Kanal eines Videos setzen (nur Kanäle aus config.json → marken)."""
        iid, marke = str(d.get("id") or ""), str(d.get("marke") or "")
        if marke not in {m["id"] for m in E.MARKEN} | {"unklar"}:
            return self._json(400, {"ok": False, "fehler": "Unbekannter Kanal"})
        with STATE_LOCK:
            state = read_state()
            state["items"].setdefault(iid, {})["marke"] = marke
            write_state(state)
        return self._json(200, {"ok": True})

    def idee_verknuepfen(self, d):
        """POST /api/idee_verknuepfen {id: <Video>, idee_id: <Idee> | null, gedreht: bool}
        Video: auto.skript = {idee_id, titel, text}; die Idee bekommt den Haken „gedreht“ (erledigt).
        idee_id null löst die Verknüpfung. B-Roll-Clips gehören nicht zur Vorlage."""
        if d.get("broll"):
            return self._json(404, {"ok": False, "fehler": NICHT_DRIN})
        iid = str(d.get("id") or "")
        idee_id = str(d.get("idee_id") or "") or None
        stempel = time.strftime("%Y-%m-%dT%H:%M:%S", time.gmtime()) + ".000Z"
        with STATE_LOCK:
            daten = json.loads(DATA_FILE.read_text(encoding="utf-8"))
            if not any(isinstance(x, dict) and x.get("id") == iid for x in daten.get("items") or []):
                return self._json(404, {"ok": False, "fehler": "Video nicht gefunden"})
            state = read_state()
            ideen = [i for i in state.get("ideen") or [] if isinstance(i, dict)]
            idee = next((i for i in ideen if str(i.get("id")) == idee_id), None) if idee_id else None
            if idee_id and not idee:
                return self._json(404, {"ok": False, "fehler": "Idee nicht gefunden"})
            eintrag = state["items"].setdefault(iid, {})
            auto = dict(eintrag.get("auto") or {})
            vorher = str((auto.get("skript") or {}).get("idee_id") or "") or None
            if idee:
                titel = next((z.strip() for z in str(idee.get("text") or "").splitlines() if z.strip()), "")[:200]
                auto["skript"] = {"titel": idee.get("titel") or titel, "idee_id": str(idee["id"]),
                                  "text": str(idee.get("text") or "")[:20000], "verknuepft": stempel}
                if d.get("gedreht", True) is True and not idee.get("erledigt"):
                    idee["erledigt"] = True; idee["erledigt_durch"] = iid; idee["geaendert"] = stempel
            else:
                auto.pop("skript", None)
            if vorher and vorher != idee_id:   # Haken zurücknehmen, den genau diese Verknüpfung gesetzt hat
                alt = next((i for i in ideen if str(i.get("id")) == vorher), None)
                if alt and alt.get("erledigt_durch") == iid:
                    alt.pop("erledigt", None); alt.pop("erledigt_durch", None); alt["geaendert"] = stempel
            if auto:
                eintrag["auto"] = auto
            else:
                eintrag.pop("auto", None)
            write_state(state)
        return self._json(200, {"ok": True})

    def medium_upload(self):
        """POST /api/anm_medium?id=<ordner>&name=<datei>[&ton=1] – Bild, Video oder Klang an eine Idee hängen.
        Ablage im Arbeitsordner des Schnitt-Agenten (media_auto/_medien/<ordner>/)."""
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        ordner_id = re.sub(r"[^A-Za-z0-9_-]+", "_", (q.get("id") or [""])[0])[:64]
        name = (q.get("name") or ["bild.jpg"])[0]
        n = int(self.headers.get("Content-Length") or 0)
        ext = Path(name).suffix.lower()
        bild = ext in (".jpg", ".jpeg", ".png", ".webp", ".gif")
        video = ext in (".mp4", ".mov", ".m4v", ".webm")
        ton = (q.get("ton") or [""])[0] == "1" and ext in (".mp3", ".wav", ".m4a", ".aac", ".ogg")
        grenze = 100 * 1024 ** 2 if ton else (40 * 1024 ** 2 if bild else 400 * 1024 ** 2)
        if not ordner_id or not (bild or video or ton) or n <= 0 or n > grenze:
            if 0 < n <= grenze:
                self.rfile.read(n)
            return self._json(400, {"ok": False, "fehler": "Nur Bilder, Videos oder Klänge (Bild bis 40 MB, Video bis 400 MB)"})
        ordner = E.AUTO_DIR / "_medien" / ordner_id
        ordner.mkdir(parents=True, exist_ok=True)
        stamm = re.sub(r"[^A-Za-z0-9_-]+", "_", Path(name).stem)[:40] or "datei"
        ziel = ordner / f"{time.strftime('%Y-%m-%d_%H%M%S')}_{stamm}{ext}"
        tmp = ziel.with_suffix(ext + ".part")
        rest = n
        with open(tmp, "wb") as f:
            while rest > 0:
                chunk = self.rfile.read(min(rest, 1024 * 1024))
                if not chunk:
                    break
                f.write(chunk); rest -= len(chunk)
        if rest > 0:
            tmp.unlink(missing_ok=True)
            return self._json(400, {"ok": False, "fehler": "Übertragung abgebrochen"})
        os.replace(tmp, ziel)
        web = "/media_auto/" + urllib.parse.quote(ziel.relative_to(E.AUTO_DIR).as_posix())
        return self._json(200, {"ok": True, "pfad": str(ziel), "web": web,
                                "art": "ton" if ton else ("video" if video else "bild"), "name": Path(name).name[:80]})

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def send_head(self):
        self.remaining = None
        raw_path = self.translate_path(self.path)
        path = Path(raw_path)

        if not path.is_file():
            return super().send_head()

        ext = path.suffix.lower()
        # Handle streaming for videos and media files
        if ext in (".mp4", ".mov", ".m4v", ".webm", ".jpg", ".jpeg", ".png", ".md", ".txt", ".json"):
            if ext == ".mp4":
                ctype = "video/mp4"
            elif ext == ".mov":
                ctype = "video/quicktime"
            elif ext == ".md":
                ctype = "text/markdown; charset=utf-8"
            else:
                ctype = self.guess_type(str(path))

            size = path.stat().st_size
            start = 0
            end = size - 1
            r = self.headers.get("Range")
            
            if r:
                m = re.fullmatch(r"bytes=(\d*)-(\d*)", r)
                if not m or not any(m.groups()):
                    self.send_error(416)
                    return None
                if m[1]:
                    start = int(m[1])
                    end = min(int(m[2]) if m[2] else end, end)
                else:
                    start = max(0, size - int(m[2]))
                if start > end or start >= size:
                    self.send_response(416)
                    self.send_header("Content-Range", f"bytes */{size}")
                    self.end_headers()
                    return None

            try:
                f = open(path, "rb")
                f.seek(start)
            except OSError:
                self.send_error(404, "File not found")
                return None

            self.remaining = end - start + 1
            self.send_response(206 if r else 200)
            self.send_header("Content-Type", ctype)
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("Content-Length", str(self.remaining))
            
            if r:
                self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
            
            # Check for direct download parameter
            if "download=1" in self.path:
                filename = path.name
                self.send_header("Content-Disposition", f'attachment; filename="{filename}"')

            self.end_headers()
            return f

        return super().send_head()

    def copyfile(self, source, outputfile):
        if getattr(self, "remaining", None) is not None:
            bytes_to_copy = self.remaining
            buf_size = 128 * 1024
            while bytes_to_copy > 0:
                chunk = source.read(min(bytes_to_copy, buf_size))
                if not chunk:
                    break
                try:
                    outputfile.write(chunk)
                except (BrokenPipeError, ConnectionResetError):
                    break
                bytes_to_copy -= len(chunk)
        else:
            super().copyfile(source, outputfile)

class ThreadingTCPServer(socketserver.ThreadingMixIn, socketserver.TCPServer):
    allow_reuse_address = True
    daemon_threads = True

if __name__ == "__main__":
    try:
        os.chdir(str(WEB_DIR))
        E.erster_start()
        E.token()   # Token beim ersten Start anlegen
        log(f"Erlaubte Hosts: {', '.join(sorted(E.ERLAUBTE_HOSTS))} · Token {'an' if E.TOKEN_AKTIV else 'aus'}")
        log(f"Starting Threading Media Server on {HOST}:{PORT}")
        agent_ausloeser.starten(log)
        with ThreadingTCPServer((HOST, PORT), MediaStreamingHandler) as httpd:
            log("Media Server listening successfully.")
            httpd.serve_forever()
    except Exception as e:
        log(f"Server exception: {e}\n{traceback.format_exc()}")
