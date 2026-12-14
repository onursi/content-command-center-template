/* Entwurf-Werkstatt: ein Video Abschnitt für Abschnitt bauen.

   Daten an der Idee (state.json → ideen[]):
   - stufe: 'entwurf' | 'idee'  (ausdrücklich gesetzt; sonst rät kern.js wie früher aus „Hook:/Text:“)
   - werkstatt: { eckdaten: {format, art[], look[], laenge}, abschnitte: [{id, text, darstellung, clips:[datei], regie}] }
   Clip-Regel: Ein Clip in einem Abschnitt hängt immer auch an der Idee. Aus dem Abschnitt
   nehmen löst ihn nicht von der Idee; ist die Datei weg, zeigt die Kachel „fehlt“.
   Sprechtext: maßgeblich bleibt 'text' der Idee. „Sprechtext ins Skript“ schreibt die Abschnitte dorthin (nach Rückfrage;
   der allererste alte Text wird einmal als 'text_vor_werkstatt' aufgehoben). */
(function(){
  const A = '/';
  const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const FORMATE = ['9:16', '16:9', 'beides'];
  const ARTEN = ['Talking Head', 'Voice-Over', 'Bildschirmaufnahme'];
  const LOOKS = ['Glas-Karten', 'Splitscreen', 'Schlicht'];
  const DARST = ['Talking Head', 'Voice-Over', 'Glas-Karte', 'B-Roll', 'Splitscreen', 'Bildschirm'];
  const KOPFZEILE = /^\s*(Hook|Text|Ende)\s*(?:\([^)]*\))?\s*:\s*/i;

  /* Beispielbilder: kleine gezeichnete Handy-Bildschirme, die beim Drüberfahren zeigen, wie es im Video aussieht. */
  const PERSON = '<i class="ewm-kopf"></i><i class="ewm-koerper"></i>';
  const UT = '<i class="ewm-ut"></i>';
  const FENSTER = '<i class="ewm-fenster"><b></b><s></s><s></s><s></s></i>';
  const LAND = '<i class="ewm-land"></i>';
  const WELLE = '<i class="ewm-welle"><b></b><b></b><b></b><b></b><b></b></i>';
  const KARTE = '<i class="ewm-karte"><b></b><s></s></i>';
  // Die Beispiele folgen dem gewählten Format.
  const istQuer = () => !!ew && ew.werk && ew.werk.eckdaten && ew.werk.eckdaten.format === '16:9';
  const rahmen = (innen, art) => `<span class="ewm ${art === undefined ? (istQuer() ? 'quer' : '') : art}">${innen}</span>`;
  const BEISPIEL = {
    '9:16':   { bild: () => rahmen(PERSON + UT, ''), text: 'Hochkant fürs Handy: TikTok, Shorts, Reels.' },
    '16:9':   { bild: () => rahmen(PERSON + UT, 'quer'), text: 'Quer: normales YouTube-Video, Laptop, Fernseher. Die Beispielbilder unten werden dann auch quer.' },
    'beides': { bild: () => `<span class="ewm-paar">${rahmen(PERSON, '')}${rahmen(PERSON, 'quer')}</span>`, text: 'Einmal hochkant und einmal quer. Beim Dreh Platz an den Seiten lassen.' },
    'Talking Head': { bild: () => rahmen(PERSON + UT), text: 'Du sprichst direkt in die Kamera, man sieht dein Gesicht. Untertitel unten.' },
    'Voice-Over': { bild: () => rahmen(LAND + WELLE + UT), text: 'Man hört dich, sieht dich aber nicht. Im Bild laufen Clips oder dein Bildschirm.' },
    'Bildschirmaufnahme': { bild: () => rahmen(FENSTER + '<i class="ewm-blase"></i>' + UT), text: 'Man sieht deinen Bildschirm, du erklärst dazu. Dein Gesicht klein in der Ecke, wenn du willst.' },
    'Bildschirm': { bild: () => rahmen(FENSTER + '<i class="ewm-blase"></i>' + UT), text: 'Dein Bildschirm füllt das Bild, z. B. die Webseite oder das Werkzeug, das du zeigst.' },
    'Glas-Karten': { bild: () => rahmen(PERSON + KARTE + UT), text: 'Halbdurchsichtige Karten mit Stichwort, Logo oder Zahl fliegen genau auf dem gesagten Wort über dein Video.' },
    'Glas-Karte': { bild: () => rahmen(PERSON + KARTE + UT), text: 'An dieser Stelle fliegt eine Glas-Karte rein, z. B. „3 Tools“, ein Logo oder eine Zahl. Schreib in die Regie-Zeile, was draufsteht.' },
    'Splitscreen': { bild: () => rahmen('<i class="ewm-oben">' + FENSTER + '</i><i class="ewm-unten">' + PERSON + '</i>'), text: () => istQuer() ? 'Bild geteilt: links Demo oder Clip, rechts du.' : 'Bild geteilt: oben Demo oder Clip, unten du.' },
    'Schlicht': { bild: () => rahmen(PERSON + UT), text: 'Nur du und Untertitel, keine Grafiken. Gut für ehrliche, persönliche Videos.' },
    'B-Roll': { bild: () => rahmen(LAND + UT), text: 'Ein Clip füllt das ganze Bild, deine Stimme läuft weiter. Clips unten in den Abschnitt ziehen.' },
  };
  let tipp = null, tippUhr = null;
  function tippZeigen(el){
    const b = BEISPIEL[el.dataset.tipp]; if (!b) return;
    if (!tipp){ tipp = document.createElement('div'); tipp.className = 'ew-tipp-karte'; tipp.setAttribute('role', 'tooltip'); document.body.appendChild(tipp); }
    tipp.innerHTML = `<div class="ew-tipp-bild">${b.bild()}</div><div><b>${e(el.dataset.tipp)}</b><p>${e(typeof b.text === 'function' ? b.text() : b.text)}</p></div>`;
    tipp.classList.add('an');
    const r = el.getBoundingClientRect(), w = tipp.offsetWidth, h = tipp.offsetHeight;
    let x = r.left + r.width / 2 - w / 2; x = Math.max(8, Math.min(innerWidth - w - 8, x));
    let y = r.bottom + 10; if (y + h > innerHeight - 8) y = r.top - h - 10;
    tipp.style.left = x + 'px'; tipp.style.top = Math.max(8, y) + 'px';
  }
  function tippWeg(){ clearTimeout(tippUhr); if (tipp) tipp.classList.remove('an'); }
  document.addEventListener('mouseover', ev => { const el = ev.target.closest && ev.target.closest('#ewWeg [data-tipp]'); if (!el || el.contains(ev.relatedTarget)) return;
    clearTimeout(tippUhr); tippUhr = setTimeout(() => tippZeigen(el), 150); });
  document.addEventListener('mouseout', ev => { const el = ev.target.closest && ev.target.closest('#ewWeg [data-tipp]'); if (!el || el.contains(ev.relatedTarget)) return; tippWeg(); });

  let ew = null;            // {id, titel, werk, orig, stand, aktiv, titelOrig}
  let zieht = false, suche = '', kat = '';
  window.ewBeschaeftigt = () => !!ew || zieht;

  const idee = id => (typeof IDEEN !== 'undefined' ? IDEEN : []).find(x => String(x.id) === String(id));
  const neueId = () => 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const meldung = (t, f) => window.ibMelden ? window.ibMelden(t, f) : alert(t);
  const clipsAlle = () => (window.ibBrollClips ? window.ibBrollClips() : []) || [];
  const clipVon = d => clipsAlle().find(c => c.datei === d);
  const ideenVon = c => window.ibBrollIdeenVon ? window.ibBrollIdeenVon(c) : [];
  const anMir = c => ideenVon(c).some(i => String(i.id) === String(ew && ew.id));

  // Abschnitte beim ersten Öffnen aus dem Text vorschlagen: „Hook:/Text:/Ende:“-Zeilen oder Absätze (Leerzeile)
  function vorschlag(text){
    text = String(text || '').replace(/\r/g, '');
    const teile = [];
    if (text.split('\n').some(z => KOPFZEILE.test(z))){
      let akt = null;
      text.split('\n').forEach(z => {
        if (KOPFZEILE.test(z)){ akt = { text: z.replace(KOPFZEILE, '') }; teile.push(akt); }
        else if (akt) akt.text += (akt.text ? '\n' : '') + z;
        else if (z.trim()) { akt = { text: z }; teile.push(akt); }
      });
    } else text.split(/\n\s*\n/).forEach(t => { if (t.trim()) teile.push({ text: t }); });
    const ab = teile.map(t => t.text.trim()).filter(Boolean).map((t, n) => ({ id: neueId(), text: t, darstellung: n === 0 ? 'Talking Head' : '', clips: [], regie: '', klaenge: [], clip_notiz: {} }));
    return ab.length ? ab : [{ id: neueId(), text: '', darstellung: 'Talking Head', clips: [], regie: '', klaenge: [], clip_notiz: {} }];
  }
  function werkLaden(i){
    const w = (i.werkstatt && typeof i.werkstatt === 'object') ? JSON.parse(JSON.stringify(i.werkstatt)) : {};
    const ek = w.eckdaten || {};
    // 2026-12-12 Regie: vorhandene Felder immer mitnehmen (...ek, ...a), damit nichts Unbekanntes beim Speichern verloren geht
    w.eckdaten = { ...ek, format: ek.format || '', art: Array.isArray(ek.art) ? ek.art : [], look: Array.isArray(ek.look) ? ek.look : [], laenge: ek.laenge || '' };
    w.agent_notiz = typeof w.agent_notiz === 'string' ? w.agent_notiz : '';
    w.abschnitte = Array.isArray(w.abschnitte) && w.abschnitte.length
      ? w.abschnitte.filter(a => a && typeof a === 'object').map(a => ({ ...a, id: a.id || neueId(), text: a.text || '', darstellung: a.darstellung || '', clips: Array.isArray(a.clips) ? a.clips.filter(Boolean) : [], regie: a.regie || '',
          klaenge: Array.isArray(a.klaenge) ? a.klaenge.filter(k => k && k.web) : [], clip_notiz: a.clip_notiz && typeof a.clip_notiz === 'object' ? a.clip_notiz : {} }))
      : vorschlag(i.text);
    return w;
  }
  const werkJson = () => JSON.stringify(ew.werk);
  // Inhalt, den die Werkstatt überschreiben könnte. Verglichen wird der Inhalt, nicht 'geaendert': Clip anhängen,
  // Stern oder Funnel setzen 'geaendert' auch, sind aber keine Änderung, die beim Speichern verloren ginge.
  const inhalt = i => JSON.stringify([i.titel || '', i.text || '', i.werkstatt || null, i.notizen || '']);
  const geaendert = () => !!ew && (werkJson() !== ew.orig || document.getElementById('ewTitel').value.trim() !== ew.titelOrig);
  /* Selbst speichern: Die Überschrift stand nur
     im Fenster, weil nie „Speichern“ gedrückt wurde; beim Neuladen war sie weg. Jetzt speichert die Werkstatt 1,5 s nach
     der letzten Änderung von selbst, und beim Verlassen der Seite mit Ungespeichertem warnt der Browser. */
  let autoUhr = null, speichertGerade = false;
  /* Zurück/Vor: Verlauf der ganzen Werkstatt
     (Abschnitte, Clips, Eckdaten, Überschrift), bis 200 Schritte, solange das Fenster offen ist. Jeder Schritt wird
     wie jede andere Änderung von selbst gespeichert. */
  let verlauf = [], vpos = -1, verlaufUhr = null, springt = false;
  const zustand = () => JSON.stringify([werkJson(), document.getElementById('ewTitel').value]);
  function verlaufStart(){ verlauf = [zustand()]; vpos = 0; verlaufKnoepfe(); }
  function verlaufMerken(){
    if (!ew || springt) return; const z = zustand(); if (verlauf[vpos] === z) return;
    verlauf = verlauf.slice(0, vpos + 1); verlauf.push(z); if (verlauf.length > 200) verlauf.shift(); vpos = verlauf.length - 1; verlaufKnoepfe();
  }
  function verlaufKnoepfe(){
    const z = document.getElementById('ewZurueck'), v = document.getElementById('ewVor');
    if (z) z.disabled = vpos <= 0; if (v) v.disabled = vpos >= verlauf.length - 1;
  }
  function springen(r){
    clearTimeout(verlaufUhr); verlaufMerken();   // noch nicht gemerkte Tipperei zuerst sichern
    const n = vpos + r; if (n < 0 || n >= verlauf.length) return;
    vpos = n; const [w, t] = JSON.parse(verlauf[n]);
    springt = true; ew.werk = JSON.parse(w); document.getElementById('ewTitel').value = t;
    if (!ew.werk.abschnitte.some(a => a.id === ew.aktiv)) ew.aktiv = null;
    ew.wahl = null; eckZeichnen(); werkZeichnen(); materialZeichnen(); springt = false;
    verlaufKnoepfe(); merk();
  }
  function merk(){
    const k = document.getElementById('ewSpeichern'); if (!k || !ew) return;
    if (!springt){ clearTimeout(verlaufUhr); verlaufUhr = setTimeout(verlaufMerken, 600); }
    const g = geaendert(); k.disabled = !g; if (g) k.textContent = 'Speichern';
    clearTimeout(autoUhr);
    if (g) { document.getElementById('ewHinweis').textContent = 'Nicht gespeichert … speichert gleich von selbst'; autoUhr = setTimeout(autoSpeichern, 1500); }
  }
  async function autoSpeichern(){
    if (!ew || !geaendert() || ew.autoAus) return;
    if (speichertGerade) { autoUhr = setTimeout(autoSpeichern, 800); return; }
    await speichern();
  }
  window.addEventListener('beforeunload', ev => { if (ew && geaendert()) { ev.preventDefault(); ev.returnValue = ''; } });

  function bauen(){
    if (document.getElementById('ewWeg')) return;
    const w = document.createElement('div'); w.id = 'ewWeg'; w.className = 'ew-weg';
    w.innerHTML = `<div class="ew" role="dialog" aria-modal="true" aria-label="Entwurf-Werkstatt">
      <header class="ew-kopf">
        <span class="ew-marke">🧩 Entwurf-Werkstatt</span>
        <input class="ew-titel" id="ewTitel" placeholder="Überschrift" autocomplete="off">
        <button type="button" class="ew-k" data-ew="ideenfenster" title="Das normale Ideenfenster mit Notizen, Links, Medien und Admin-Freigabe">📝 Ideenfenster</button>
        <button type="button" class="ew-k" data-ew="zurueck" title="Wieder zu den Ideen schieben; die Abschnitte bleiben gespeichert">← Zurück zur Idee</button>
        <button type="button" class="ew-zu" data-ew="zu" aria-label="Schließen" title="Schließen (Esc)">✕</button>
      </header>
      <div class="ew-eck" id="ewEck"></div>
      <div class="ew-koerper">
        <aside class="ew-spalte ew-links" id="ewIdee" aria-label="Deine Idee"></aside>
        <main class="ew-spalte ew-mitte" id="ewWerk" aria-label="Abschnitte"></main>
        <aside class="ew-spalte ew-rechts" id="ewMaterial" aria-label="Material"></aside>
      </div>
      <footer class="ew-fuss"><span class="ew-hinweis" id="ewHinweis">Strg + Enter speichert · Esc schließt</span>
        <button type="button" class="ew-k" data-ew="insskript" title="Die Sprechtexte aller Abschnitte als Text der Idee übernehmen">Sprechtext ins Skript</button>
        <button type="button" class="ew-k" data-ew="freigabe" title="Sprechtexte der Abschnitte werden der Text der Idee, und die Idee steht ohne Prüfung bei den fertigen Skripten und im Teleprompter">🛡️ Admin-Freigabe</button>
        <button type="button" class="ew-k" id="ewZurueck" data-ew="zurueckschritt" title="Einen Schritt zurück (Strg+Z außerhalb eines Textfelds)" disabled>↶ Zurück</button><button type="button" class="ew-k" id="ewVor" data-ew="vorschritt" title="Wieder vor (Strg+Y)" disabled>↷ Vor</button>
        <button type="button" class="ib-knopf zweit" data-ew="zu">Schließen</button><button type="button" class="ib-knopf haupt" id="ewSpeichern" data-ew="speichern" disabled>Speichern</button></footer>
    </div>`;
    document.body.appendChild(w);
    w.addEventListener('click', klick);
    // „B“-Knopf darf die Markierung im Text nicht wegnehmen
    w.addEventListener('mousedown', ev => { if (ev.target.closest && ev.target.closest('[data-ew="fett"]')) ev.preventDefault(); });
    // Einfügen nur als reiner Text (keine fremden Farben oder Schriften aus Webseiten)
    w.addEventListener('paste', ev => { const t = ev.target.closest && ev.target.closest('.ew-text[contenteditable]'); if (!t) return;
      ev.preventDefault(); document.execCommand('insertText', false, (ev.clipboardData || window.clipboardData).getData('text/plain')); });
    w.addEventListener('input', eingabe);
    w.addEventListener('change', eingabe);
    /* Ziehen:
       - aus der Sammlung in einen Abschnitt: Clip in den Abschnitt (und an die Idee)
       - aus der Sammlung in „An dieser Idee“: nur an die Idee, in keinen Abschnitt
       - aus einem Abschnitt in einen anderen: verschieben
       - aus einem Abschnitt in „An dieser Idee“: aus dem Abschnitt nehmen, bleibt an der Idee */
    const ZIELE = '.ew-clips, .ew-idee-ziel';
    let quelleAb = null;
    w.addEventListener('dragstart', ev => { const q = ev.target.closest && ev.target.closest('.ew-clips'); quelleAb = q ? q.dataset.ab : null; });
    w.addEventListener('dragend', () => { quelleAb = null; w.querySelectorAll('.ew-drop').forEach(x => x.classList.remove('ew-drop')); });
    w.addEventListener('dragover', ev => { const z = ev.target.closest(ZIELE); if (!z || !ev.dataTransfer.types.includes('application/x-broll')) return; ev.preventDefault(); ev.dataTransfer.dropEffect = quelleAb ? 'move' : 'copy'; z.classList.add('ew-drop'); });
    w.addEventListener('dragleave', ev => { const z = ev.target.closest(ZIELE); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('ew-drop'); });
    w.addEventListener('drop', async ev => {
      const z = ev.target.closest(ZIELE); if (!z) return;
      const d = ev.dataTransfer.getData('application/x-broll'); if (!d) return;
      ev.preventDefault(); z.classList.remove('ew-drop');
      const L = ew.werk.abschnitte, von = quelleAb ? L.find(x => x.id === quelleAb) : null; quelleAb = null;
      if (z.classList.contains('ew-idee-ziel')){
        if (von){ von.clips = von.clips.filter(x => x !== d); delete von.clip_notiz[d]; werkZeichnen(); merk(); meldung('Aus Abschnitt ' + (L.indexOf(von) + 1) + ' genommen, hängt weiter an der Idee.'); return; }
        try { await anIdee(d); meldung('Hängt jetzt an der Idee, noch in keinem Abschnitt.'); }
        catch(err){ meldung('Anhängen an die Idee ging nicht: ' + (err.message || err), true); }
        return;
      }
      const a = L.find(x => x.id === z.dataset.ab); if (!a || a === von) return;
      if (von){ von.clips = von.clips.filter(x => x !== d);
        // Clip-Notiz wandert mit (2026-12-12, Prüfer-Fund)
        if (von.clip_notiz[d] && !a.clip_notiz[d]) a.clip_notiz[d] = von.clip_notiz[d]; delete von.clip_notiz[d]; }
      clipRein(a, d);
    });
    /* Klänge hineinziehen.
       Dateien, die daneben fallen, fängt das Fenster ab, damit der Browser die Werkstatt nicht verlässt. */
    const istDatei = ev => ev.dataTransfer && [...(ev.dataTransfer.types || [])].includes('Files');
    w.addEventListener('dragover', ev => { if (!istDatei(ev)) return; ev.preventDefault();
      const z = ev.target.closest && ev.target.closest('.ew-klaenge');
      ev.dataTransfer.dropEffect = z ? 'copy' : 'none';
      w.querySelectorAll('.ew-klaenge.ew-drop').forEach(x => { if (x !== z) x.classList.remove('ew-drop'); }); if (z) z.classList.add('ew-drop'); });
    w.addEventListener('drop', ev => { if (!istDatei(ev)) return; ev.preventDefault();
      w.querySelectorAll('.ew-klaenge.ew-drop').forEach(x => x.classList.remove('ew-drop'));
      const z = ev.target.closest && ev.target.closest('.ew-klaenge');
      if (!z) { meldung('Klänge bitte in das Feld „+ Klang“ eines Abschnitts ziehen.', true); return; }
      [...ev.dataTransfer.files].forEach(d => klangHochladen(z.dataset.ab, d)); });
    w.addEventListener('dragleave', ev => { const z = ev.target.closest && ev.target.closest('.ew-klaenge'); if (z && !z.contains(ev.relatedTarget)) z.classList.remove('ew-drop'); });
    document.addEventListener('keydown', ev => {
      if (!ew) return;
      // eigene Darstellung: Enter oder Esc schließt nur die Auswahl, nicht die Werkstatt
      if (ev.target.classList && ev.target.classList.contains('ew-eigen') && (ev.key === 'Enter' || ev.key === 'Escape') && !ev.ctrlKey && !ev.metaKey){
        ev.preventDefault(); ev.stopPropagation(); ew.wahl = null; werkZeichnen(); return; }
      if (ev.key === 'Escape' && !document.querySelector('.br-vorschau')){ ev.preventDefault(); ev.stopPropagation(); schliessen(); }
      // Strg+Z / Strg+Y: im Textfeld macht der Browser das selbst; außerhalb geht es durch den Werkstatt-Verlauf
      const imFeld = ev.target.isContentEditable || /^(INPUT|TEXTAREA)$/.test(ev.target.tagName);
      if ((ev.ctrlKey || ev.metaKey) && !imFeld && /^[zy]$/i.test(ev.key)){ ev.preventDefault(); springen(ev.key.toLowerCase() === 'y' || ev.shiftKey ? 1 : -1); return; }
      if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)){ ev.preventDefault(); ev.stopPropagation(); if (geaendert()) speichern(); }
    });
    const aktivSetzen = ev => { const k = ev.target.closest && ev.target.closest('.ew-ab'); if (k && ew && ew.aktiv !== k.dataset.ab){ ew.aktiv = k.dataset.ab; document.querySelectorAll('.ew-ab').forEach(x => x.classList.toggle('aktiv', x.dataset.ab === ew.aktiv)); materialZeichnen(); } };
    w.addEventListener('focusin', aktivSetzen);
    w.addEventListener('pointerdown', aktivSetzen);
  }

  // ---------- Zeichnen ----------
  function eckZeichnen(){
    const ek = ew.werk.eckdaten;
    const chip = (gruppe, wert, an) => `<button type="button" class="ew-chip${an ? ' an' : ''}" data-ew="eck" data-gruppe="${gruppe}" data-wert="${e(wert)}" data-tipp="${e(wert)}">${e(wert)}</button>`;
    document.getElementById('ewEck').innerHTML = `
      <div class="ew-eg"><span>Format</span>${FORMATE.map(f => chip('format', f, ek.format === f)).join('')}</div>
      <div class="ew-eg"><span>Videoart</span>${ARTEN.map(f => chip('art', f, ek.art.includes(f))).join('')}</div>
      <div class="ew-eg"><span>Look</span>${LOOKS.map(f => chip('look', f, ek.look.includes(f))).join('')}</div>
      <label class="ew-eg"><span>Länge</span><input class="ew-laenge" id="ewLaenge" placeholder="z. B. 45 s" value="${e(ek.laenge)}" autocomplete="off"></label>
      <label class="ew-eg ew-agent"><span>🤖 An den Schnitt-Agenten</span><textarea id="ewAgentNotiz" rows="1" placeholder="Was der Agent beim Schnitt wissen soll, z. B. „Tempo hoch, keine Musik unter dem Hook, Ende mit Abspann“" autocomplete="off">${e(ew.werk.agent_notiz || '')}</textarea></label>`;
  }
  function ideeZeichnen(){
    const i = idee(ew.id) || {};
    const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch(_) { return u; } };
    const notiz = String(i.notizen || '');
    const links = (i.links || []).map(l => typeof l === 'string' ? { url: l } : l).filter(l => l && l.url);
    const medien = (i.medien || []).filter(m => m && m.web);
    document.getElementById('ewIdee').innerHTML = `
      <div class="ew-sk">Deine Idee</div>
      <div class="ew-lese" id="ewIdeeText">${e(String(i.text || '').trim() || 'Noch kein Text.')}</div>
      <button type="button" class="ew-k klein" data-ew="markiert" title="Erst links Text mit der Maus markieren">Markierten Text → neuer Abschnitt</button>
      <div class="ew-sk">Notizen</div>
      <div class="ew-lese ew-notiz">${notiz.trim() ? e(notiz).replace(/🎬 \[Clip:\s*([^\]]+?)\s*\]/g, '<span class="ew-marke-clip">🎬 $1</span>') : '<span class="ew-leer">Keine Notizen.</span>'}</div>
      <div class="ew-sk">Links</div>
      ${links.length ? links.map(l => `<a class="ew-link" href="${e(l.url)}" target="_blank" rel="noopener" title="${e(l.url)}">${e(host(l.url))}</a>`).join('') : '<span class="ew-leer">Keine Links.</span>'}
      <div class="ew-sk">Medien</div>
      <div class="ew-medien">${medien.length ? medien.map(m => m.art === 'video'
        ? `<video src="/alt${e(m.web)}" muted playsinline preload="metadata" controls></video>`
        : `<a href="/alt${e(m.web)}" target="_blank" rel="noopener"><img src="/alt${e(m.web)}" alt="${e(m.name || '')}" loading="lazy"></a>`).join('') : '<span class="ew-leer">Keine Bilder oder Videos.</span>'}</div>
      <p class="ew-tipp">Notizen, Links und Medien änderst du im 📝 Ideenfenster.</p>`;
  }
  const kachel = (datei, knopf) => {
    const c = clipVon(datei);
    if (!c) return `<div class="br-kachel ew-fehlt" title="${e(datei)}"><div class="br-leer">fehlt</div><span class="br-name">${e(datei)}</span>${knopf}</div>`;
    return window.ibBrollKachel ? window.ibBrollKachel(c, knopf) : `<div class="br-kachel" data-br-datei="${e(c.datei)}"><span class="br-name">${e(c.stamm || c.datei)}</span>${knopf}</div>`;
  };
  /* Fett im Sprechtext. Gespeichert wird weiter reiner Text,
     fette Stellen stehen als **Wort** darin (so lesen es auch Skript und Schnitt-Agent). Das Feld zeigt sie fett an. */
  function zuHtml(t){
    t = String(t || '');
    return e(t).replace(/\*\*([^*\n]+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>') + (t.endsWith('\n') ? '<br>' : '');
  }
  function ausHtml(el){
    let s = '';
    const lauf = (n, fett) => {
      for (const k of n.childNodes){
        if (k.nodeType === 3){ s += k.nodeValue.replace(/ /g, ' '); continue; }
        if (k.nodeType !== 1) continue;
        if (k.nodeName === 'BR'){ s += '\n'; continue; }
        const block = /^(DIV|P)$/.test(k.nodeName);
        if (block && s && !s.endsWith('\n')) s += '\n';
        const gw = k.style && k.style.fontWeight;
        const istFett = /^(B|STRONG)$/.test(k.nodeName) || gw === 'bold' || +gw >= 600;
        if (istFett && !fett){ const vor = s.length; lauf(k, true); const innen = s.slice(vor); s = s.slice(0, vor);
          const m = innen.match(/^(\s*)([\s\S]*?)(\s*)$/); s += m[2] ? m[1] + '**' + m[2] + '**' + m[3] : innen; }
        else lauf(k, fett);
      }
    };
    lauf(el, false);
    return s.replace(/\*\*\*\*/g, '').replace(/\n$/, '');
  }
  function werkZeichnen(){
    const L = ew.werk.abschnitte;
    if (!ew.aktiv || !L.some(a => a.id === ew.aktiv)) ew.aktiv = L[0] && L[0].id;
    document.getElementById('ewWerk').innerHTML = `<div class="ew-sk">Abschnitte · ${L.length}</div>` + L.map((a, n) => `
      <section class="ew-ab${a.id === ew.aktiv ? ' aktiv' : ''}" data-ab="${a.id}">
        <div class="ew-ab-kopf"><span class="ew-nr">${n + 1}${n === 0 ? ' · Hook' : ''}</span>
          <button type="button" class="ew-darst${a.darstellung ? ' gesetzt' : ''}" data-ew="darstwahl"${a.darstellung ? ` data-tipp="${e(a.darstellung)}"` : ''} aria-expanded="${ew.wahl === a.id}" aria-label="Wie sieht Abschnitt ${n + 1} aus?">
            ${a.darstellung && BEISPIEL[a.darstellung] ? `<span class="ew-darst-mini">${BEISPIEL[a.darstellung].bild()}</span>` : ''}${e(a.darstellung || 'Wie sieht es aus?')} ▾</button>
          <span class="ew-ab-knoepfe"><button type="button" class="ew-fett" data-ew="fett" title="Markierte Wörter fett (Strg+B)" aria-label="Markierte Wörter fett"><b>B</b></button><button type="button" data-ew="hoch" title="Nach oben" aria-label="Abschnitt nach oben"${n === 0 ? ' disabled' : ''}>↑</button><button type="button" data-ew="runter" title="Nach unten" aria-label="Abschnitt nach unten"${n === L.length - 1 ? ' disabled' : ''}>↓</button><button type="button" data-ew="abweg" title="Abschnitt löschen" aria-label="Abschnitt löschen">✕</button></span></div>
        ${ew.wahl === a.id ? `<div class="ew-darstwahl" role="group" aria-label="Darstellung wählen">
          <div class="ew-dw-kopf">Beispiele in ${istQuer() ? '16:9 (quer)' : '9:16 (hochkant)'}${ew.werk.eckdaten.format ? '' : ' · Format oben wählen'}</div>
          ${DARST.map(d => `<button type="button" class="ew-dw${a.darstellung === d ? ' an' : ''}" data-ew="darst" data-wert="${d}" data-tipp="${d}">${BEISPIEL[d].bild()}<span>${d}</span></button>`).join('')}
          <label class="ew-dw-eigen">Oder selbst beschreiben
            <input type="text" class="ew-eigen" data-feld="darstellung" value="${DARST.includes(a.darstellung) ? '' : e(a.darstellung)}" placeholder="z. B. Bildschirm groß, ich klein unten rechts" autocomplete="off"></label>
        </div>` : ''}
        <div class="ew-text" data-feld="text" contenteditable="true" role="textbox" aria-multiline="true" spellcheck="true" data-ph="Was sagst du hier? Satz für Satz. Wörter markieren und Strg+B (oder „B“) = fett.">${zuHtml(a.text)}</div>
        <div class="ew-clips" data-ab="${a.id}">${a.clips.map(d => `<div class="ew-clipbox">${kachel(d, `<button type="button" class="br-weg" data-ew="clipweg" data-datei="${e(d)}" title="Aus diesem Abschnitt nehmen (bleibt an der Idee)" aria-label="Clip aus Abschnitt nehmen">✕</button>`)}
            <textarea class="ew-clipnotiz" data-clipnotiz="${e(d)}" rows="2" placeholder="Wie einsetzen? z. B. ab „Banger“, langsam reinzoomen" aria-label="Wie soll dieser Clip eingesetzt werden?">${e((a.clip_notiz || {})[d] || '')}</textarea></div>`).join('')}
          <span class="ew-clips-leer">${a.clips.length ? '+ Clip hierher ziehen' : 'Clip aus dem Material hierher ziehen oder dort „+“ drücken'}</span></div>
        <div class="ew-klaenge" data-ab="${a.id}">
          ${(a.klaenge || []).map((k, i) => `<div class="ew-klang"><span class="ew-klang-name" title="${e(k.name || '')}">🔊 ${e(k.name || 'Klang')}</span>
            <audio src="/alt${e(k.web)}" controls preload="none"></audio>
            <input class="ew-klang-wann" data-klangwann="${i}" value="${e(k.wann || '')}" placeholder="Wann? z. B. auf „Banger“" autocomplete="off">
            <button type="button" class="ew-klang-weg" data-ew="klangweg" data-nr="${i}" title="Klang aus diesem Abschnitt nehmen" aria-label="Klang entfernen">✕</button></div>`).join('')}
          <label class="ew-klang-neu">+ Klang <small>Tondatei wählen oder hierher ziehen (MP3, WAV, M4A)</small><input type="file" data-klangdatei="${a.id}" accept="audio/*,.mp3,.wav,.m4a,.aac,.ogg" hidden></label></div>
        <textarea class="ew-regie" data-feld="regie" rows="2" placeholder="Szene und Regie, z. B. Glas-Karte „3 Tools“ fliegt rein, Zoom auf Gesicht, Bildschirm groß" autocomplete="off">${e(a.regie)}</textarea>
      </section>${n < L.length - 1 ? `<button type="button" class="ew-zwischen" data-ew="abhier" data-nach="${a.id}" title="Neuen Abschnitt nach Abschnitt ${n + 1} einfügen" aria-label="Neuen Abschnitt nach Abschnitt ${n + 1} einfügen"><span>+</span></button>` : ''}`).join('') + `<button type="button" class="ew-neu" data-ew="abneu">+ Abschnitt</button>`;
  }
  function materialZeichnen(){
    const M = document.getElementById('ewMaterial'); if (!M) return;
    const nr = ew.werk.abschnitte.findIndex(a => a.id === ew.aktiv) + 1;
    const alle = clipsAlle(), q = suche.trim().toLowerCase();
    const meine = alle.filter(anMir);
    const rest = alle.filter(c => !anMir(c)).filter(c => !q || (c.datei + ' ' + (c.einsatz || '') + ' ' + (c.stichwoerter || []).join(' ')).toLowerCase().includes(q));
    const zahl = {}; rest.forEach(c => (c.stichwoerter || []).forEach(w => zahl[w] = (zahl[w] || 0) + 1));
    const kats = ((window.ibBrollStichwoerter && window.ibBrollStichwoerter().length) ? window.ibBrollStichwoerter() : Object.keys(zahl)).filter(w => zahl[w]);
    if (kat && !zahl[kat]) kat = '';
    const gezeigt = rest.filter(c => !kat || (c.stichwoerter || []).includes(kat));
    const plus = c => `<button type="button" class="ew-plus" data-ew="clipdazu" data-datei="${e(c.datei)}" title="In Abschnitt ${nr}" aria-label="In Abschnitt ${nr} setzen">+</button>`;
    const chip = (w, t, n) => `<button type="button" class="br-kat${kat === w ? ' an' : ''}" data-ew="kat" data-kat="${e(w)}">${e(t)}<span>${n}</span></button>`;
    M.innerHTML = `<div class="ew-sk">Material <span class="ew-ziel">„+“ setzt in Abschnitt ${nr}</span></div>
      <div class="ew-ms">An dieser Idee · ${meine.length} <span class="ew-ziel">· Clips hierher ziehen</span></div>
      <div class="ew-gitter ew-idee-ziel">${meine.map(c => kachel(c.datei, plus(c))).join('') || '<span class="ew-leer">Noch keine. Clips aus der Sammlung hierher ziehen. Dann hängen sie an der Idee, aber noch in keinem Abschnitt.</span>'}</div>
      <div class="ew-ms">Sammlung</div>
      <input class="br-suche" id="ewSuche" type="search" placeholder="In ${alle.length} Clips suchen" value="${e(suche)}">
      <div class="br-kats">${chip('', 'Alle', rest.length)}${kats.map(w => chip(w, w, zahl[w])).join('')}</div>
      <div class="ew-gitter">${gezeigt.slice(0, 60).map(c => kachel(c.datei, plus(c))).join('') || '<span class="ew-leer">Nichts gefunden.</span>'}</div>
      ${gezeigt.length > 60 ? `<p class="ew-leer">${gezeigt.length - 60} weitere, über die Suche eingrenzen.</p>` : ''}`;
  }
  function allesZeichnen(){ eckZeichnen(); ideeZeichnen(); werkZeichnen(); materialZeichnen(); merk(); }

  // ---------- Bedienung ----------
  // Clip nur an die Idee hängen (ohne Abschnitt). Gibt true zurück, wenn er danach an der Idee hängt.
  async function anIdee(datei){
    const c = clipVon(datei);
    if (!c || anMir(c)) return !!c;
    const r = await fetch(A + 'api/idee_verknuepfen', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ broll: datei, idee_id: ew.id, modus: 'dazu' }) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok || d.ok === false) throw new Error(d.fehler || ('Ging nicht (' + r.status + ')'));
    if (window.ibBrollNeu) await window.ibBrollNeu();
    if (ew) { werkZeichnen(); materialZeichnen(); }
    return true;
  }
  async function clipRein(a, datei){
    if (!a.clips.includes(datei)) a.clips.push(datei);
    ew.aktiv = a.id; werkZeichnen(); merk();
    try { await anIdee(datei); }
    catch(err){ meldung('Clip steht im Abschnitt, aber Anhängen an die Idee ging nicht: ' + (err.message || err), true); }
  }
  async function klangHochladen(abId, d){
    if (!ew || !d) return;
    if (!/\.(mp3|wav|m4a|aac|ogg)$/i.test(d.name)) { meldung('Als Klang gehen MP3, WAV, M4A, AAC oder OGG.', true); return; }
    if (d.size > 100 * 1024 * 1024) { meldung('Der Klang ist größer als 100 MB.', true); return; }
    const id = ew.id;
    meldung('Lädt Klang „' + d.name + '“ hoch …');
    try {
      const r = await fetch('/api/anm_medium?ton=1&id=' + encodeURIComponent('idee_' + id) + '&name=' + encodeURIComponent(d.name), { method:'POST', body:d });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || !j.ok) throw new Error(j.fehler || ('Hochladen ging nicht (' + r.status + ')'));
      if (!ew || ew.id !== id) return;   // Werkstatt inzwischen zu oder andere Idee
      const a = ew.werk.abschnitte.find(x => x.id === abId); if (!a) return;
      a.klaenge.push({ web: j.web, pfad: j.pfad, name: j.name, wann: '' });
      ew.aktiv = a.id; werkZeichnen(); merk();
      meldung('Klang in Abschnitt ' + (ew.werk.abschnitte.indexOf(a) + 1) + '. Schreib dazu, wann er kommen soll.');
    } catch(err){ meldung(String(err.message || err), true); }
  }
  window.ewClipZiel = () => { if (!ew) return ''; const n = ew.werk.abschnitte.findIndex(a => a.id === ew.aktiv); return n < 0 ? '' : 'In Abschnitt ' + (n + 1) + ' setzen'; };
  window.ewClipSetzen = datei => { if (!ew) return; const a = ew.werk.abschnitte.find(x => x.id === ew.aktiv) || ew.werk.abschnitte[0]; if (a) clipRein(a, datei); };

  function klick(ev){
    const b = ev.target.closest('[data-ew]'); if (!b) return;
    ev.preventDefault(); ev.stopPropagation();
    const was = b.dataset.ew, k = b.closest('.ew-ab'), L = ew.werk.abschnitte, n = k ? L.findIndex(a => a.id === k.dataset.ab) : -1;
    if (was === 'zu') return schliessen();
    if (was === 'speichern') return speichern();
    if (was === 'insskript') return insSkript();
    if (was === 'freigabe') return insSkript(true);
    if (was === 'ideenfenster') return zumIdeenfenster();
    if (was === 'zurueck') return zurueckZurIdee();
    if (was === 'eck'){
      // am Handy gibt es kein Drüberfahren: beim Antippen das Beispiel kurz zeigen
      if (!matchMedia('(hover: hover)').matches) { tippZeigen(b); clearTimeout(tippUhr); tippUhr = setTimeout(tippWeg, 2800); }
      const g = b.dataset.gruppe, w = b.dataset.wert, ek = ew.werk.eckdaten;
      if (g === 'format') ek.format = ek.format === w ? '' : w;
      else { const l = ek[g]; const i = l.indexOf(w); i < 0 ? l.push(w) : l.splice(i, 1); }
      eckZeichnen(); if (g === 'format') werkZeichnen(); merk(); return;
    }
    // 2026-12-12: Plus zwischen den Abschnitten
    if (was === 'zurueckschritt') return springen(-1);
    if (was === 'vorschritt') return springen(1);
    if (was === 'fett'){
      const k = b.closest('.ew-ab'), feld = k && k.querySelector('.ew-text[contenteditable]'), s = getSelection();
      if (!feld || !s.rangeCount || !feld.contains(s.anchorNode) || s.isCollapsed){ meldung('Markier erst im Sprechtext die Wörter, die fett werden sollen.', true); return; }
      document.execCommand('bold'); feld.dispatchEvent(new Event('input', { bubbles: true })); return; }
    if (was === 'abhier'){ const i = L.findIndex(x => x.id === b.dataset.nach); const a = { id: neueId(), text: '', darstellung: '', clips: [], regie: '', klaenge: [], clip_notiz: {} };
      L.splice(i < 0 ? L.length : i + 1, 0, a); ew.aktiv = a.id; werkZeichnen(); materialZeichnen(); merk();
      setTimeout(() => { const t = document.querySelector(`.ew-ab[data-ab="${a.id}"] .ew-text`); if (t) t.focus(); }, 20); return; }
    if (was === 'abneu'){ const a = { id: neueId(), text: '', darstellung: '', clips: [], regie: '', klaenge: [], clip_notiz: {} }; L.push(a); ew.aktiv = a.id; werkZeichnen(); materialZeichnen(); merk();
      setTimeout(() => { const t = document.querySelector(`.ew-ab[data-ab="${a.id}"] .ew-text`); if (t) t.focus(); }, 20); return; }
    if (was === 'abweg' && n >= 0){ const a = L[n]; if ((a.text.trim() || a.clips.length || a.regie.trim() || (a.klaenge || []).length) && !confirm('Abschnitt ' + (n + 1) + ' löschen?')) return;
      L.splice(n, 1); if (!L.length) L.push({ id: neueId(), text: '', darstellung: '', clips: [], regie: '', klaenge: [], clip_notiz: {} }); werkZeichnen(); materialZeichnen(); merk(); return; }
    if ((was === 'hoch' || was === 'runter') && n >= 0){ const z = was === 'hoch' ? n - 1 : n + 1; if (z < 0 || z >= L.length) return; [L[n], L[z]] = [L[z], L[n]]; werkZeichnen(); merk(); return; }
    if (was === 'clipweg' && n >= 0){ L[n].clips = L[n].clips.filter(d => d !== b.dataset.datei); delete L[n].clip_notiz[b.dataset.datei]; werkZeichnen(); merk(); return; }
    if (was === 'klangweg' && n >= 0){ L[n].klaenge.splice(+b.dataset.nr, 1); werkZeichnen(); merk(); meldung('Klang aus Abschnitt ' + (n + 1) + ' genommen.'); return; }
    if (was === 'clipdazu'){ const a = L.find(x => x.id === ew.aktiv) || L[0]; if (a) clipRein(a, b.dataset.datei); return; }
    if (was === 'kat'){ kat = b.dataset.kat || ''; materialZeichnen(); return; }
    if (was === 'darstwahl' && n >= 0){ tippWeg(); ew.wahl = ew.wahl === L[n].id ? null : L[n].id; ew.aktiv = L[n].id; werkZeichnen(); materialZeichnen(); return; }
    if (was === 'darst' && n >= 0){ tippWeg(); const w = b.dataset.wert; L[n].darstellung = L[n].darstellung === w ? '' : w; ew.wahl = null; werkZeichnen(); merk(); return; }
    if (was === 'markiert'){
      const box = document.getElementById('ewIdeeText'), s = getSelection();
      const t = s && s.rangeCount && box.contains(s.anchorNode) ? String(s).trim() : '';
      if (!t) { meldung('Markier erst links im Text die Stelle, die ein Abschnitt werden soll.', true); return; }
      const a = { id: neueId(), text: t, darstellung: '', clips: [], regie: '', klaenge: [], clip_notiz: {} }; L.push(a); ew.aktiv = a.id; s.removeAllRanges(); werkZeichnen(); materialZeichnen(); merk(); return;
    }
  }
  function eingabe(ev){
    const t = ev.target;
    if (t.id === 'ewTitel'){ merk(); return; }
    if (t.id === 'ewLaenge'){ ew.werk.eckdaten.laenge = t.value; merk(); return; }
    if (t.id === 'ewAgentNotiz'){ ew.werk.agent_notiz = t.value; merk(); return; }
    if (t.dataset && t.dataset.klangdatei){ if (ev.type === 'change' && t.files && t.files[0]) { const d = t.files[0]; t.value = ''; klangHochladen(t.dataset.klangdatei, d); } return; }
    {
      const k2 = t.closest && t.closest('.ew-ab'), a2 = k2 && ew.werk.abschnitte.find(x => x.id === k2.dataset.ab);
      if (a2 && t.dataset && t.dataset.clipnotiz !== undefined){ const d = t.dataset.clipnotiz;
        if (t.value.trim()) a2.clip_notiz[d] = t.value; else delete a2.clip_notiz[d]; merk(); return; }
      if (a2 && t.dataset && t.dataset.klangwann !== undefined){ const kl = a2.klaenge[+t.dataset.klangwann]; if (kl) { kl.wann = t.value; merk(); } return; }
    }
    if (t.id === 'ewSuche'){ if (ev.type !== 'input') return; suche = t.value; const p = t.selectionStart; materialZeichnen(); const s = document.getElementById('ewSuche'); if (s){ s.focus(); s.setSelectionRange(p, p); } return; }
    const f = t.dataset && t.dataset.feld, k = t.closest && t.closest('.ew-ab'); if (!f || !k) return;
    const a = ew.werk.abschnitte.find(x => x.id === k.dataset.ab); if (!a) return;
    a[f] = t.isContentEditable ? ausHtml(t) : t.value; merk();
    if (t.classList.contains('ew-eigen')) k.querySelectorAll('.ew-dw').forEach(x => x.classList.toggle('an', x.dataset.wert === t.value));
    if (f === 'text' && t.tagName === 'TEXTAREA') { t.style.height = 'auto'; t.style.height = Math.max(72, t.scrollHeight + 2) + 'px'; }
  }

  // ---------- Öffnen, Schließen, Speichern ----------
  function oeffnen(id){
    const i = idee(id); if (!i) return;
    if (window.ibBeschaeftigt && document.body.classList.contains('ib-offen')) return;   // Ideenfenster zuerst schließen
    bauen();
    ew = { id: String(i.id), werk: werkLaden(i), stand: inhalt(i), aktiv: null, titelOrig: String(i.titel || '') };
    ew.orig = werkJson();
    suche = ''; kat = '';
    document.getElementById('ewTitel').value = ew.titelOrig;
    document.getElementById('ewTitel').placeholder = (typeof ideeTitel === 'function' ? ideeTitel(i) : '') || 'Überschrift';
    document.getElementById('ewHinweis').textContent = (i.werkstatt ? '' : 'Abschnitte aus deinem Text vorgeschlagen, ändere sie, wie du willst · ') + 'Strg + Enter speichert · Esc schließt';
    allesZeichnen(); verlaufStart();
    document.querySelectorAll('#ewWerk textarea.ew-text').forEach(t => { t.style.height = Math.max(72, t.scrollHeight + 2) + 'px'; });
    document.getElementById('ewWeg').classList.add('an'); document.body.classList.add('ew-offen');
    // B-Roll der Idee laden (setzt auch die Idee für die große Vorschau)
    if (window.ibBrollZeigen) Promise.resolve(window.ibBrollZeigen(ew.id, ew.titelOrig)).then(() => { if (ew) { werkZeichnen(); materialZeichnen(); } });
    if (location.hash !== '#ideen') history.replaceState(null, '', location.pathname + location.search + '#ideen');
  }
  window.ewOeffnen = oeffnen;
  document.addEventListener('scroll', () => tippWeg(), true);
  function zu(){ clearTimeout(autoUhr); tippWeg(); ew = null; const w = document.getElementById('ewWeg'); if (w) w.classList.remove('an'); document.body.classList.remove('ew-offen'); }
  // Schließen speichert vorher (nichts geht mehr still verloren); nur wenn Speichern scheitert, wird gefragt
  async function schliessen(){
    if (ew && geaendert()){
      clearTimeout(autoUhr);
      if (!await speichern() && ew && !confirm('Speichern ging nicht. Werkstatt trotzdem schließen? Dann ist die letzte Änderung weg.')) return;
    }
    zu();
  }

  async function speichern(){
    if (!ew) return false;
    if (speichertGerade) { await new Promise(ok => { const t = setInterval(() => { if (!speichertGerade) { clearInterval(t); ok(); } }, 100); }); if (!ew || !geaendert()) return true; }
    speichertGerade = true;
    try { return await speichernJetzt(); } finally { speichertGerade = false; if (ew && geaendert() && !ew.autoAus) merk(); }
  }
  async function speichernJetzt(){
    const knopf = document.getElementById('ewSpeichern'), hinweis = document.getElementById('ewHinweis');
    const id = ew.id, werk = JSON.parse(werkJson()), titel = document.getElementById('ewTitel').value.trim(), titelNeu = titel !== ew.titelOrig;
    knopf.disabled = true; knopf.textContent = 'Speichert …';
    let gefragt = false, abbruch = false, neuInhalt = null;
    const jetzt = new Date().toISOString();
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (!z) throw Object.assign(new Error('Diese Idee gibt es nicht mehr.'), { endgueltig: true });
        // auf einem anderen Gerät inzwischen geändert? Dann nachfragen, statt still zu überschreiben
        if (inhalt(z) !== ew.stand && !gefragt){ gefragt = true;
          if (!confirm('Text, Titel, Notizen oder Werkstatt dieser Idee wurden inzwischen woanders geändert. Deine Werkstatt trotzdem speichern?')){ abbruch = true; throw Object.assign(new Error('Nicht gespeichert.'), { endgueltig: true }); } }
        z.werkstatt = werk; if (!z.stufe && !z.als_skript) z.stufe = 'entwurf';
        if (titelNeu){ if (titel) z.titel = titel; else delete z.titel; }
        z.geaendert = jetzt; neuInhalt = inhalt(z);
        return liste;
      }, nach => nach.some(x => String(x.id) === id && JSON.stringify(x.werkstatt) === JSON.stringify(werk)));
      const i = idee(id); if (i){ i.werkstatt = werk; i.geaendert = jetzt; if (titelNeu){ if (titel) i.titel = titel; else delete i.titel; } }
      if (ew && ew.id === id){ ew.orig = JSON.stringify(werk); ew.stand = neuInhalt; ew.titelOrig = titel; }
      knopf.textContent = 'Gespeichert ✓'; hinweis.textContent = 'Gespeichert';
      if (typeof laden === 'function') laden();
      return true;
    } catch(err){
      knopf.disabled = false; knopf.textContent = 'Speichern';
      if (abbruch && ew) ew.autoAus = true;   // nach „Nein“ nicht ständig neu fragen
      hinweis.textContent = abbruch ? 'Nicht gespeichert. Mach „✕“ und öffne die Werkstatt neu, dann siehst du den neuen Stand.' : String(err.message || err);
      return false;
    }
  }
  /* freigeben = true:
     Sprechtexte werden der Text der Idee UND die Idee wird fertiges Skript (wie 🛡️ Admin-Freigabe im Ideenfenster). */
  async function insSkript(freigeben){
    if (!ew) return;
    // Fett-Zeichen (**) nicht ins Skript: sie würden als Sternchen erscheinen. In der Werkstatt bleibt fett erhalten.
    const text = ew.werk.abschnitte.map(a => a.text.replace(/\*\*/g, '').trim()).filter(Boolean).join('\n\n');
    if (!text) { meldung('Die Abschnitte haben noch keinen Sprechtext.', true); return; }
    const i = idee(ew.id) || {};
    const n = ew.werk.abschnitte.filter(a => a.text.trim()).length;
    const frage = freigeben
      ? 'Admin-Freigabe: Die Sprechtexte deiner ' + n + ' Abschnitte werden der Text dieser Idee, und sie steht danach bei den fertigen Skripten.' + (i.als_skript ? '\n\nSie ist schon ein Skript, der Text wird aktualisiert.' : '') + '\n\nDein bisheriger Text wird aufgehoben. Freigeben?'
      : 'Den Text der Idee durch die Sprechtexte deiner ' + ew.werk.abschnitte.length + ' Abschnitte ersetzen?' + (i.als_skript ? '\n\nAchtung: Die Idee ist schon ein Skript, auch der Teleprompter zeigt dann den neuen Text.' : '') + '\n\nDein bisheriger Text wird aufgehoben.';
    if (!confirm(frage)) return;
    if (geaendert() && !await speichern()) return;
    const id = ew.id, jetzt = new Date().toISOString();
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (!z) throw Object.assign(new Error('Idee nicht mehr gefunden.'), { endgueltig: true });
        if (z.text_vor_werkstatt === undefined && z.text !== text) z.text_vor_werkstatt = z.text || '';
        if (window.ibVerlauf) window.ibVerlauf(z, text, freigeben ? 'Admin-Freigabe aus der Werkstatt' : 'Sprechtext aus der Werkstatt');
        z.text = text; z.geaendert = jetzt;
        if (freigeben) { z.als_skript = true; z.admin_freigabe = true; delete z.va_nein; }
        return liste;
      }, nach => nach.some(x => String(x.id) === id && x.text === text && (!freigeben || x.als_skript)));
      if (i) { i.text = text; i.geaendert = jetzt; if (freigeben) { i.als_skript = true; i.admin_freigabe = true; delete i.va_nein; } }
      if (ew && ew.id === id) { ew.stand = inhalt(idee(id) || {}); ideeZeichnen(); }
      meldung(freigeben ? '🛡️ Freigegeben: steht jetzt bei den Skripten' : 'Sprechtext steht jetzt im Skript der Idee');
      if (typeof laden === 'function') laden();
    } catch(err){ meldung(String(err.message || err), true); }
  }
  async function zumIdeenfenster(){
    if (geaendert() && !await speichern()) return;
    const id = ew.id; zu();
    if (window.ibOeffnen) window.ibOeffnen(id, null);
  }
  async function zurueckZurIdee(){
    if (geaendert() && !await speichern()) return;
    const id = ew.id;
    try { await window.ideeStufeSetzen(id, 'idee'); zu(); meldung('Steht wieder bei den Ideen. Deine Abschnitte bleiben gespeichert.'); }
    catch(err){ meldung(String(err.message || err), true); }
  }
  window.addEventListener('hashchange', () => { if (ew && location.hash !== '#ideen' && !geaendert()) zu(); });

  // ---------- Ziehen auf der Ideen-Seite: Idee ↔ Entwurf (am Rechner; am Handy der Knopf im Ideenfenster) ----------
  let gezogen = null;
  document.addEventListener('dragstart', ev => {
    const k = ev.target.closest && ev.target.closest('.knoten .ik[draggable="true"]'); if (!k) return;
    gezogen = k.dataset.idee; zieht = true;
    ev.dataTransfer.setData('application/x-idee', gezogen); ev.dataTransfer.effectAllowed = 'move';
    document.body.classList.add('ew-zieht'); k.classList.add('ew-gezogen');
  });
  document.addEventListener('dragend', () => { zieht = false; gezogen = null; document.body.classList.remove('ew-zieht');
    document.querySelectorAll('.ew-gezogen,.ew-ziel,.ew-nein').forEach(x => x.classList.remove('ew-gezogen', 'ew-ziel', 'ew-nein')); });
  document.addEventListener('dragover', ev => {
    if (!gezogen) return;
    const kn = ev.target.closest && ev.target.closest('.knoten[data-stufe]'); if (!kn) return;
    const ziel = kn.dataset.stufe;
    document.querySelectorAll('.knoten.ew-ziel,.knoten.ew-nein').forEach(x => { if (x !== kn) x.classList.remove('ew-ziel', 'ew-nein'); });
    if (ziel === 'idee' || ziel === 'entwurf'){ ev.preventDefault(); ev.dataTransfer.dropEffect = 'move'; kn.classList.add('ew-ziel'); }
    else kn.classList.add('ew-nein');
  });
  document.addEventListener('drop', async ev => {
    if (!gezogen) return;
    const kn = ev.target.closest && ev.target.closest('.knoten[data-stufe]'); if (!kn) return;
    ev.preventDefault();
    const id = gezogen, ziel = kn.dataset.stufe; zieht = false; gezogen = null;
    const i = idee(id); if (!i || (ziel !== 'idee' && ziel !== 'entwurf')) return;
    const jetzt = (typeof ideeArt === 'function') ? ideeArt(i) : '';
    if (jetzt === ziel) return;
    try { await window.ideeStufeSetzen(id, ziel); meldung(ziel === 'entwurf' ? 'In die Entwürfe verschoben. Klick drauf, dann öffnet sich die Werkstatt.' : 'Zurück bei den Ideen'); }
    catch(err){ meldung(String(err.message || err), true); }
  });
})();
