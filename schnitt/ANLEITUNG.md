# Schnitt-Paket: vom Rohtake zum fertigen Hochkant-Video

Dieses Paket schneidet ein Video, in dem du in die Kamera sprichst, zu einem fertigen 9:16-Clip für TikTok, Shorts oder Reels:
Versprecher und Pausen raus, etwas schneller, warme Farbe, klare Stimme, ein Wort Untertitel zur Zeit,
oben eine weiße Karte mit Grafiken, unten du – freigestellt, sodass dein Kopf über die Karte ragt. Dazu passende Klänge.

Alles läuft lokal auf deinem Rechner. Es gibt kein Abo und keine Cloud. Die Werkzeuge sind kleine Python-Programme,
die ein KI-Agent (z. B. Claude Code) für dich der Reihe nach aufruft. Du kannst sie auch selbst aufrufen.

## So sieht der Ablauf aus

```mermaid
flowchart LR
  A[Rohvideo] --> B[1 Wörter erkennen]
  B --> C[2 Versprecher markieren]
  C --> D[3 Roh-Schnitt]
  D --> E[4 Feinschliff<br/>Tempo, Farbe, Stimme]
  E --> F[5 Wörter neu erkennen]
  F --> G[6 Karte schreiben]
  G --> H[7 Karten-Look rendern]
  H --> I[8 Klänge drauf]
  I --> J[Fertiges Video]
```

| Schritt | Wer | Werkzeug |
|---|---|---|
| 1 Wörter mit Zeit erkennen | Programm | `transkribieren.py` |
| 2 Versprecher und Fehlstarts finden | Agent (oder du) | schreibt `schnitt.json` |
| 3 Pausen und Versprecher rausschneiden | Programm | `roh_schnitt.py` |
| 4 Tempo 1,1 · Farbe · Stimme · Format | Programm | `feinschliff.py` |
| 5 Wörter neu erkennen (Zeiten haben sich verschoben) | Programm | `transkribieren.py` |
| 6 Grafiken pro Satz planen und als Karte schreiben | Agent | schreibt `karte.html` |
| 7 Alles zusammensetzen | Programm | `karten_look.py` |
| 8 Klänge auf die Wörter legen | Agent plant, Programm mischt | `klaenge_mischen.py` |

## Einrichtung (einmal)

Du brauchst:
- **Python 3.11 oder 3.12** (für 3.13 gibt es das Freistell-Paket oft noch nicht)
- **ffmpeg ab Version 7** (Windows: `winget install Gyan.FFmpeg`, Mac: `brew install ffmpeg`)
- Eine NVIDIA-Grafikkarte ist schön, aber kein Muss. Ohne sie dauert das Erkennen der Wörter länger.

```bash
cd schnitt
python -m venv .venv
# Windows: .venv\Scripts\activate    Mac/Linux: source .venv/bin/activate
pip install -r requirements.txt
python werkzeuge/einrichten.py
```

`einrichten.py` prüft alles, lädt den Browser zum Rendern, das Freistell-Modell von Google (MediaPipe, Apache-2.0)
und erzeugt die Klänge. Am Ende steht „Alles bereit.“ oder eine Liste mit dem, was fehlt.

**Agent einrichten (Claude Code):** Kopiere den Ordner `schnitt/skill` nach `~/.claude/skills/talking-head-schnitt/`.
Dann sagst du dem Agenten einfach „Schneid mir das Video …“, und er hält sich an den Ablauf.

## Die Schritte im Einzelnen

Leg für jedes Video einen eigenen Ordner an, z. B. `projekte/mein-video/`, und das Rohvideo hinein.

### 1 · Wörter erkennen
```bash
python werkzeuge/transkribieren.py projekte/mein-video/roh.mp4
```
Ergebnis: `roh_woerter.json` mit jedem Wort, Start, Ende und wie sicher die Erkennung war.
Der erste Lauf lädt das Sprachmodell (etwa 3 GB). Auf einem Rechner ohne Grafikkarte: `--modell medium`.

### 2 · Versprecher markieren
Lies den Text durch. Wo ein Satz zweimal anfängt, ist der erste Anlauf ein Fehlstart. Diese Stellen kommen in `schnitt.json`:
```json
{"source": "roh.mp4", "drop": [[12.4, 15.1], [40.0, 41.2]]}
```
Die Zahlen sind Sekunden aus `roh_woerter.json` (Start des ersten Worts bis Ende des letzten Worts des Fehlstarts).
Das ist der Teil, den der Agent am besten kann: Er liest das Transkript und findet die Wiederholungen.

### 3 · Roh-Schnitt
```bash
python werkzeuge/roh_schnitt.py projekte/mein-video
```
Schneidet die markierten Stellen und jede Pause über 0,25 Sekunden heraus, mit etwas Luft davor und danach,
damit keine Silbe abgehackt klingt. Ergebnis: `roh_schnitt_v1.mp4`.

### 4 · Feinschliff
```bash
python werkzeuge/feinschliff.py projekte/mein-video/roh_schnitt_v1.mp4 projekte/mein-video/fein.mp4
```
- **Tempo 1,1** – wirkt lebendiger, die Stimme bleibt natürlich (`--tempo 1.0` schaltet ab).
- **Farbe „2b“** – warm wie Abendsonne, Glanz auf Stirn und Nase gedämpft (`--farbe original` lässt die Farbe in Ruhe).
  Das ist reines ffmpeg, der genaue Filter steht oben in `feinschliff.py`. So kannst du ihn auch in anderen Programmen nachbauen.
- **Stimme** – leichtes Entrauschen, Brummen unter 80 Hz weg, Verständlichkeit (2–5 kHz) leicht hoch, sanfter Kompressor,
  Lautheit −14 LUFS wie bei den großen Plattformen. Wenn du schon ein gutes Mikro bearbeitet hast: `--ohne-stimme`.
- **Format** – immer 1080×1920 mit 30 Bildern pro Sekunde. Handyvideos mit 60 Bildern, 4K oder quer werden angeglichen.

### 5 · Wörter neu erkennen
```bash
python werkzeuge/transkribieren.py projekte/mein-video/fein.mp4
```
Nach Schnitt und Tempo stimmen die alten Zeiten nicht mehr. Ergebnis: `fein_woerter.json`. Das ist die Grundlage für Untertitel, Grafiken und Klänge.

### 6 · Karte schreiben
Die Karte ist die weiße Fläche oben im Video. Für jeden Abschnitt des Gesagten gibt es eine Szene: eine Überschrift,
ein Symbol und darunter etwas, das **zeigt**, was du gerade sagst. Eine Liste, die sich aufbaut, ein Fenster mit einer echten
Bildschirmaufnahme, eine Zahl. Schreib nie einfach mit, was du sagst. Der Untertitel macht das schon.

Die Karte ist eine kleine HTML-Datei. Vorlage: `werkzeuge/karten_look/beispiel_karte.html`. Die wichtigsten Teile:
```js
SZENEN = w => [["s1", 0, w(9)-.05, symbol, 'Erst die <span class="g">Idee</span>', "Schritt 1"], …]
```
`w(9)` ist der Start des zehnten Worts. So hängt jede Szene genau an einem gesprochenen Wort.
Alle Bausteine (Kästen, Listen, Fenster, Handy, Hinweis-Pillen, Vollbild, Schwarzbild, Abschluss) erklärt der Kopf von `rahmen.html`.

Echte Aufnahmen (z. B. eine Bildschirmaufnahme von einem Programm) kommen als `<img class="mm" data-d="demo" data-ab="12.4">`
in die Karte und werden beim Rendern mit `--material demo=pfad.mp4` angegeben.

### 7 · Karten-Look rendern
Erst ein paar Standbilder zum Anschauen (dauert Sekunden):
```bash
python werkzeuge/karten_look.py --kamera fein.mp4 --woerter fein_woerter.json --karte karte/karte.html --proben 1.5,6,12
```
Passt alles, das ganze Video:
```bash
python werkzeuge/karten_look.py --kamera fein.mp4 --ton fein.mp4 --woerter fein_woerter.json \
    --karte karte/karte.html --material demo=aufnahme.mp4 --aus karten.mp4
```
Das Programm stellt dich Bild für Bild frei, setzt Karte, Untertitel und dich übereinander und rendert jedes Bild im Browser.
Das ist rechenintensiv: etwa 1–3 Minuten pro 10 Sekunden Video. `--teile 1` schont schwache Rechner.
Untertitel sind hier schon drin (ein Wort zur Zeit, groß, mittig zwischen Karte und Kamera).

### 8 · Klänge
Klänge machen Übergänge spürbar. Weniger ist mehr: ein Whoosh beim Szenenwechsel, ein Schlag auf dem stärksten Wort, ein Tick bei Aufzählungen.
```json
[{"t": 4.0, "klang": "whoosh"}, {"t": 7.1, "klang": "hit", "laut": 0.7}, {"t": 9.3, "klang": "tick"}]
```
```bash
python werkzeuge/klaenge_mischen.py karten.mp4 klaenge.json fertig.mp4
```
Die Klänge (`whoosh`, `hit`, `tick`, `ding`, `pop`) erzeugt `klaenge_erzeugen.py` selbst, du musst also nichts lizenzieren.
Eigene, lizenzfreie Klänge mit denselben Namen in `werkzeuge/klaenge/` legen, dann werden die benutzt.

## Regeln, die den Unterschied machen

- **Die ersten zwei Sekunden entscheiden.** Der erste Satz muss eine Situation oder ein Versprechen sein, keine Begrüßung.
- **Grafik und Klang sitzen auf dem Wort**, nicht irgendwo im Satz. Darum hängt alles an `w(i)`.
- **Zeigen statt abschreiben.** Die Karte zeigt, was das Werkzeug tut. Was du sagst, steht im Untertitel.
- **Echtes Material schlägt Symbole.** Eine kurze Bildschirmaufnahme ist besser als jedes Symbol.
- **Erst Standbilder, dann Rendern.** `--proben` kostet Sekunden, ein ganzer Lauf Minuten.
- **Vor dem Hochladen einmal ganz ansehen**, mit Ton.

## Grenzen dieser Fassung

- Nur dieser eine Look (Karte oben, Kamera unten). Wort-Effekte hinter der Person, Zooms und Glas-Grafiken sind noch nicht dabei.
- Das Freistellen braucht eine Person im Bild, sonst fehlt die untere Ebene.
- Schriften (Switzer, JetBrains Mono, Shadows Into Light) kommen beim Rendern aus dem Netz. Ohne Internet nimmt der Browser Ersatzschriften.
- Hochladen und Posten macht dieses Paket nicht. Das bleibt bei dir.
