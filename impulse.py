"""Impulse: die Stufe vor der Idee.

Kette: Impuls → Idee → Entwurf → Skript → Roh → Schnitt → Bereit → Live.
Ein Impuls ist eine Themen-Mappe (z. B. „Lokale KI“). Darin liegen Gedankenwolken (kurze Notizen) und Links,
auch Video-Links. Wolken und Links lassen sich zu Gruppen bündeln. Aus einer Gruppe oder dem ganzen Impuls
entsteht eine Idee (server.py, weil die Idee in state.json liegt).

Alles liegt in impulse.json (Pfad aus config.json → daten.impulse).
Nichts wird gelöscht: Impulse werden archiviert, Einträge als „weg“ markiert (ausgeblendet).
"""
import json
import os
import threading
import time
from urllib.parse import urlparse

import einstellungen as E

DATEI = E.IMPULSE_FILE
_lock = threading.Lock()
VIDEO_DOMAINS = ("tiktok.com", "youtube.com", "youtu.be", "instagram.com")
MAX_NAME, MAX_TEXT, MAX_GRUPPE = 80, 4000, 60


class Fehler(Exception):
    pass


def _leer():
    return {"impulse": [], "eintraege": []}


def laden():
    """Kaputte Datei nie stillschweigend leer weiterschreiben: sichern und laut melden."""
    try:
        roh = DATEI.read_text(encoding="utf-8")
    except FileNotFoundError:
        return _leer()
    try:
        d = json.loads(roh)
    except ValueError:
        kaputt = DATEI.with_name(f"impulse.json.kaputt_{time.strftime('%Y%m%d_%H%M%S')}")
        try:
            kaputt.write_text(roh, encoding="utf-8")
        except OSError:
            pass
        raise Fehler(f"impulse.json ist beschädigt und wurde als {kaputt.name} gesichert. Nichts geändert.")
    for k, v in _leer().items():
        d.setdefault(k, v)
    return d


def _speichern(d):
    tmp = DATEI.with_suffix(".tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        f.write(json.dumps(d, ensure_ascii=False, indent=1))
        f.flush()
        os.fsync(f.fileno())
    os.replace(tmp, DATEI)


def _jetzt():
    return time.strftime("%Y-%m-%dT%H:%M:%S")


def _neue_id(vorsilbe):
    return vorsilbe + str(time.time_ns())


def plattform(url):
    h = (urlparse(str(url or "")).hostname or "").lower()
    for d, name in (("tiktok.com", "tiktok"), ("youtube.com", "youtube"), ("youtu.be", "youtube"), ("instagram.com", "instagram")):
        if h == d or h.endswith("." + d):
            return name
    return ""


def _url_sauber(url):
    u = str(url or "").strip()
    p = urlparse(u)
    if p.scheme not in ("http", "https") or not p.hostname:
        return ""
    return u[:2000]


def _titel_aus_url(url):
    p = urlparse(url)
    pfad = p.path.strip("/")
    return (p.hostname or "").removeprefix("www.") + ("/" + pfad if pfad else "")[:120]


def _norm(url):
    return str(url or "").split("#")[0].rstrip("/").lower()


def _impuls(d, iid):
    return next((x for x in d["impulse"] if x["id"] == iid), None)


def _name_frei(d, name, ausser=None):
    n = name.strip().lower()
    return not any(x["name"].strip().lower() == n and x["id"] != ausser for x in d["impulse"])


def _gruppe(wert):
    return str(wert or "").strip()[:MAX_GRUPPE]


# ---------------------------------------------------------------- Impulse

def impuls_neu(name, beschreibung=""):
    name = str(name or "").strip()[:MAX_NAME]
    if not name:
        return {"ok": False, "fehler": "Name fehlt"}
    with _lock:
        d = laden()
        if not _name_frei(d, name):
            return {"ok": False, "fehler": "Diesen Impuls gibt es schon"}
        x = {"id": _neue_id("p"), "name": name, "beschreibung": str(beschreibung or "").strip()[:500],
             "gruppen": [], "zeit": _jetzt(), "geaendert": _jetzt(), "archiviert": False}
        d["impulse"].insert(0, x)
        _speichern(d)
    return {"ok": True, "id": x["id"]}


def impuls_aendern(iid, daten):
    """name, beschreibung, archiviert, gruppen (Reihenfolge/neue leere Gruppen), gruppe_umbenennen {alt, neu}."""
    with _lock:
        d = laden()
        x = _impuls(d, iid)
        if not x:
            return {"ok": False, "fehler": "Impuls nicht gefunden"}
        if "name" in daten:
            n = str(daten.get("name") or "").strip()[:MAX_NAME]
            if not n:
                return {"ok": False, "fehler": "Name fehlt"}
            if not _name_frei(d, n, iid):
                return {"ok": False, "fehler": "Diesen Impuls gibt es schon"}
            x["name"] = n
        if "beschreibung" in daten:
            x["beschreibung"] = str(daten.get("beschreibung") or "").strip()[:500]
        if "archiviert" in daten:
            x["archiviert"] = daten.get("archiviert") is True
        if isinstance(daten.get("gruppen"), list):
            g = []
            for name in daten["gruppen"]:
                name = _gruppe(name)
                if name and name not in g:
                    g.append(name)
            x["gruppen"] = g[:30]
        um = daten.get("gruppe_umbenennen")
        if isinstance(um, dict):
            alt, neu = _gruppe(um.get("alt")), _gruppe(um.get("neu"))
            if alt:
                x["gruppen"] = [neu if g == alt else g for g in x.get("gruppen", []) if neu or g != alt]
                x["gruppen"] = list(dict.fromkeys(g for g in x["gruppen"] if g))
                for e in d["eintraege"]:
                    if e.get("impuls_id") == iid and e.get("gruppe") == alt:
                        e["gruppe"] = neu
        x["geaendert"] = _jetzt()
        _speichern(d)
    return {"ok": True}


def _gruppe_merken(d, iid, gruppe):
    x = _impuls(d, iid)
    if x and gruppe and gruppe not in x.setdefault("gruppen", []):
        x["gruppen"].append(gruppe)


# ---------------------------------------------------------------- Einträge (Wolken, Links)

def eintrag_neu(impuls_id, url="", text="", gruppe="", von="du", titel=""):
    """Wolke (nur text) oder Link (url, optional text). Video-Links sind Links mit Plattform."""
    url = _url_sauber(url) if url else ""
    text = str(text or "").strip()[:MAX_TEXT]
    if not url and not text:
        return {"ok": False, "fehler": "Link oder Text fehlt"}
    gruppe = _gruppe(gruppe)
    with _lock:
        d = laden()
        if impuls_id and not _impuls(d, impuls_id):
            return {"ok": False, "fehler": "Impuls nicht gefunden"}
        if url and any(_norm(e.get("url")) == _norm(url) and e.get("impuls_id") == (impuls_id or None)
                       and not e.get("weg") for e in d["eintraege"]):
            return {"ok": True, "schon_da": True}
        pf = plattform(url) if url else ""
        e = {"id": _neue_id("e"), "impuls_id": impuls_id or None, "art": "video" if pf else ("link" if url else "notiz"),
             "url": url, "titel": (str(titel or "").strip()[:200] or (_titel_aus_url(url) if url else "")),
             "text": text, "gruppe": gruppe, "von": "agent" if von == "agent" else "du", "zeit": _jetzt()}
        if pf:
            e["plattform"] = pf
        d["eintraege"].insert(0, e)
        if impuls_id:
            _gruppe_merken(d, impuls_id, gruppe)
            _impuls(d, impuls_id)["geaendert"] = _jetzt()
        _speichern(d)
    return {"ok": True, "id": e["id"]}


def eintrag_aendern(eid, daten):
    """text, titel, gruppe, impuls_id (zuordnen, null = Unsortiert), weg (ausblenden, nicht löschen)."""
    with _lock:
        d = laden()
        e = next((x for x in d["eintraege"] if x["id"] == eid), None)
        if not e:
            return {"ok": False, "fehler": "Eintrag nicht gefunden"}
        if "impuls_id" in daten:
            ziel = daten.get("impuls_id") or None
            if ziel and not _impuls(d, ziel):
                return {"ok": False, "fehler": "Impuls nicht gefunden"}
            if ziel != e.get("impuls_id"):
                e["gruppe"] = ""
            e["impuls_id"] = ziel
        if "text" in daten:
            e["text"] = str(daten.get("text") or "").strip()[:MAX_TEXT]
        if "titel" in daten:
            e["titel"] = str(daten.get("titel") or "").strip()[:200]
        if "gruppe" in daten:
            e["gruppe"] = _gruppe(daten.get("gruppe"))
            if e.get("impuls_id"):
                _gruppe_merken(d, e["impuls_id"], e["gruppe"])
        if "weg" in daten:
            e["weg"] = daten.get("weg") is True
        if e.get("art") == "notiz" and not e.get("text") and not e.get("weg"):
            return {"ok": False, "fehler": "Eine leere Wolke speichere ich nicht"}
        if e.get("impuls_id") and _impuls(d, e["impuls_id"]):
            _impuls(d, e["impuls_id"])["geaendert"] = _jetzt()
        _speichern(d)
    return {"ok": True}


def idee_markieren(eintrag_ids, idee_id):
    ids = set(eintrag_ids)
    with _lock:
        d = laden()
        for e in d["eintraege"]:
            if e["id"] in ids:
                e["idee_id"] = idee_id
        _speichern(d)


# ---------------------------------------------------------------- Ansicht

def stand():
    """Kleiner Fingerabdruck der Datei, damit die Oberfläche nur bei Änderung neu lädt."""
    try:
        return str(DATEI.stat().st_mtime_ns)
    except OSError:
        return "0"


def uebersicht():
    d = laden()
    eigen = [e for e in d["eintraege"] if not e.get("weg")]
    impulse = []
    for x in d["impulse"]:
        eintraege = sorted((e for e in eigen if e.get("impuls_id") == x["id"]), key=lambda e: e.get("zeit", ""), reverse=True)
        impulse.append({**x, "eintraege": eintraege})
    unsortiert = sorted((e for e in eigen if not e.get("impuls_id")), key=lambda e: e.get("zeit", ""), reverse=True)
    return {"impulse": impulse, "unsortiert": unsortiert, "aeltere": 0, "laeufe": {}, "stand": stand()}


def details(iid, max_eintraege=40):
    """Für Claude (MCP): der Impuls mit seinen Einträgen, Texte gekürzt."""
    d = laden()
    x = _impuls(d, iid)
    if not x:
        raise Fehler("Impuls nicht gefunden")
    eigen = [{k: e.get(k) for k in ("art", "url", "titel", "text", "gruppe", "von", "zeit")}
             for e in d["eintraege"] if e.get("impuls_id") == iid and not e.get("weg")]
    return {"id": x["id"], "name": x["name"], "beschreibung": x.get("beschreibung", ""),
            "gruppen": x.get("gruppen", []), "eintraege": eigen[:max_eintraege],
            "weitere_nicht_gezeigt": max(0, len(eigen) - max_eintraege)}


def stoff_fuer_idee(iid, gruppe=None):
    """Text und Quellen für „Idee daraus“: alle Wolken als Text, alle Links als Quellen (ganze Mappe oder eine Gruppe)."""
    d = laden()
    x = _impuls(d, iid)
    if not x:
        raise Fehler("Impuls nicht gefunden")
    passt = (lambda g: True) if gruppe is None else (lambda g: (g or "") == (gruppe or ""))
    eigen = [e for e in d["eintraege"] if e.get("impuls_id") == iid and not e.get("weg") and passt(e.get("gruppe"))]
    wolken = [e["text"] for e in reversed(eigen) if e.get("art") == "notiz" and e.get("text")]
    quellen = [{"titel": e.get("titel") or e["url"], "url": e["url"]} for e in reversed(eigen) if e.get("url")]
    for e in eigen:   # Notizen an Links zählen auch als Gedanken
        if e.get("art") != "notiz" and e.get("text"):
            wolken.append(e["text"])
    return {"name": x["name"], "wolken": wolken, "quellen": quellen, "eintrag_ids": [e["id"] for e in eigen]}
