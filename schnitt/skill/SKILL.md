---
name: talking-head-schnitt
description: Schneidet ein Video, in dem jemand in die Kamera spricht, zu einem fertigen 9:16-Clip im Karten-Look (Versprecher raus, Tempo 1,1, Farbe, Stimme, Ein-Wort-Untertitel, Karte mit Grafiken oben, freigestellte Person unten, Klänge). Nutzen bei „schneid mir das Video“, „mach das fertig“, „Rohtake schneiden“, „Talking Head“.
---

# Talking-Head-Schnitt im Karten-Look

Die vollständige Anleitung mit allen Befehlen steht in `schnitt/ANLEITUNG.md` des Content-Command-Center-Ordners.
**Lies sie zuerst ganz.** Dieser Skill sagt nur, wie du als Agent vorgehst und worauf du achtest.

## Ablauf
1. Prüfe einmal `python schnitt/werkzeuge/einrichten.py`. Steht dort nicht „Alles bereit.“, sag dem Nutzer, was fehlt, und hör auf.
2. Eigener Projektordner pro Video. Nichts im Rohvideo-Ordner überschreiben.
3. `transkribieren.py` auf das Rohvideo. Lies den ganzen Text.
4. `schnitt.json` schreiben: nur echte Fehlstarts und Versprecher in `drop` (gleicher Satzanfang zweimal → erster Anlauf raus).
   Nichts Inhaltliches streichen, was der Sprecher nur einmal gesagt hat. Im Zweifel drin lassen und erwähnen.
5. `roh_schnitt.py`, dann `feinschliff.py`, dann `transkribieren.py` auf das Ergebnis.
6. Prüfe das neue Transkript gegen das alte: Fehlt ein Satz, der bleiben sollte? Dann `drop` korrigieren und Schritt 5 wiederholen.
7. **Ereignisplan vor dem Bauen**: Liste je Satz Wort-Index → Szene/Grafik → Klang. Zeig ihn dem Nutzer, wenn er dabei ist.
8. `karte.html` schreiben (Vorlage `beispiel_karte.html`, Bausteine im Kopf von `rahmen.html`).
   - Jede Szene hängt an `w(i)`. Szenenwechsel auf Satzanfängen.
   - Zeigen statt abschreiben. Nie den gesprochenen Satz als Text in die Karte setzen.
   - Echtes Material (`--material`) vor Symbolen, wenn der Nutzer welches hat. Frag danach.
9. `karten_look.py --proben` mit 3–5 Zeitpunkten (je eine pro Szene). **Sieh dir jedes Probebild an** (Read auf die JPGs):
   Ragt etwas aus der Karte? Ist Text abgeschnitten? Verdeckt der Kopf die Überschrift? Erst wenn alles sitzt, ganz rendern.
10. Klänge planen (`klaenge.json`, sparsam), `klaenge_mischen.py`.
11. Fertiges Video prüfen: Länge, Ton vorhanden, ein paar Standbilder über die ganze Länge ansehen. Dann dem Nutzer zeigen.

## Grenzen
- Nicht hochladen, nicht posten. Fertiges Video in den Projektordner, Pfad nennen.
- Nicht mehrere Renderläufe gleichzeitig starten.
- Ist im Content Command Center ein Schnitt-Auftrag aktiv (`geplante-aufgaben/schnitt.md`), gelten dessen Kontrollpunkte:
  Roh-Schnitt (Schritt 5) mit `rohschnitt_vorlegen`, fertiges Video mit `video_vorlegen`.
