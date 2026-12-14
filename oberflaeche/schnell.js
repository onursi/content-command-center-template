/* Kopfzeile: Suche (Videos, Ideen, Bereiche) und das Plus-Menü mit „Neue Idee“ und „Hochladen“ als eigene Fenster.
   Ideen werden über ideenSchreiben (ideeblatt.js) gespeichert, Videos über POST /api/upload.
   Unabhängig von der Ladereihenfolge: wartet, bis kern.js und die Kopfzeile da sind. Nutzt zur Laufzeit IDEEN, VIDEOS, B, konto, laden. */
(function(){
  const $ = s => document.querySelector(s);
  const e = t => String(t ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const g = n => { try { return eval(n); } catch(_) { return undefined; } };   // let-Variablen aus kern.js (IDEEN, VIDEOS, B, konto)

  // ---------- 2. Suche ----------
  let sucheFeld = null, sucheListe = null, treffer = [], aktiv = 0;
  function sucheBauen(){
    // Dauerwache: wird die Kopfleiste neu gezeichnet, kommt dasselbe Feld wieder hinein.
    const box = $('.suche'); if (!box) return;
    if (sucheFeld){ if (!box.contains(sucheFeld)){ box.querySelectorAll('span').forEach(x => x.remove()); box.appendChild(sucheFeld); } if (!box.dataset.echt){ box.dataset.echt = '1'; box.addEventListener('click', () => sucheFeld.focus()); } return; }
    box.dataset.echt = '1';
    const span = box.querySelector('span'); if (span) span.remove();
    sucheFeld = document.createElement('input'); sucheFeld.type = 'search'; sucheFeld.className = 'suche-feld';
    sucheFeld.placeholder = 'Suchen'; sucheFeld.setAttribute('aria-label','Videos, Ideen und Bereiche suchen'); sucheFeld.autocomplete = 'off';
    box.appendChild(sucheFeld);
    box.addEventListener('click', () => sucheFeld.focus());
    sucheListe = document.createElement('div'); sucheListe.className = 'suche-liste'; sucheListe.setAttribute('role','listbox');
    document.body.appendChild(sucheListe);
    sucheFeld.addEventListener('input', sucheZeichnen);
    sucheFeld.addEventListener('focus', sucheZeichnen);
    sucheFeld.addEventListener('keydown', ev => {
      if (ev.key === 'ArrowDown'){ ev.preventDefault(); aktiv = Math.min(aktiv + 1, treffer.length - 1); markieren(); }
      else if (ev.key === 'ArrowUp'){ ev.preventDefault(); aktiv = Math.max(aktiv - 1, 0); markieren(); }
      else if (ev.key === 'Enter'){ ev.preventDefault(); if (treffer[aktiv]) waehlen(treffer[aktiv]); }
      else if (ev.key === 'Escape'){ sucheFeld.value = ''; sucheZu(); sucheFeld.blur(); }
    });
    document.addEventListener('mousedown', ev => { if (!ev.target.closest('.suche-liste') && !ev.target.closest('.suche')) sucheZu(); });
    document.addEventListener('keydown', ev => { if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'k'){ ev.preventDefault(); sucheFeld.focus(); sucheFeld.select(); } });
  }
  const norm = t => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  function suchen(q){
    const ganz = norm(q).trim(), w = ganz.split(/\s+/).filter(Boolean); if (!w.length) return [];
    // Punkte:
    // ganzer Suchtext im Titel 3, alle Wörter im Titel 2, nur irgendwo im Text 1, sonst 0. Ganze Wörter zählen mehr als Wortteile.
    const wort = (n, x) => new RegExp('(^|[^a-z0-9])' + x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])').test(n);
    const punkte = (titel, rest) => { const t = norm(titel), a = t + ' ' + norm(rest);
      if (!w.every(x => a.includes(x))) return 0;
      let p = t.includes(ganz) ? 3 : w.every(x => t.includes(x)) ? 2 : 1;
      return p + w.filter(x => wort(t, x)).length / (w.length * 2); };
    const r = [];
    (g('B') || []).forEach(b => { const p = punkte(b.name, b.sub || ''); if (p) r.push({p, art:'Bereich', titel:b.name, unter:b.sub || '', ziel:() => { location.hash = b.id; }}); });
    (g('VIDEOS') || []).forEach(v => { const p = punkte(v.titel || '', (v.hook || '') + ' ' + (v.text || '')); if (p) r.push({p, art:'Video', titel:v.titel || 'Ohne Titel', unter:v.stage || '', bild:v.bild, ziel:() => { location.hash = 'video=' + encodeURIComponent(v.id); }}); });
    (g('IDEEN') || []).forEach(i => {
      const t = i.titel || String(i.text || '').split('\n').map(x => x.trim()).find(Boolean) || 'Ohne Titel';
      const p = punkte(t, i.text || ''); if (p) {
      r.push({p, art: i.erledigt ? 'Gedreht' : 'Idee', titel:t, unter:String(i.text || '').replace(/\s+/g,' ').slice(0, 90), ziel:() => {
        if (location.hash !== '#ideen') location.hash = 'ideen';
        setTimeout(() => { if (window.ibOeffnen) window.ibOeffnen(i.id, document.querySelector('[data-idee="' + CSS.escape(String(i.id)) + '"]')); }, 120); }}); } });
    const rang = {Bereich:0, Video:1, Idee:2, Gedreht:3};
    return r.sort((a, c) => (c.p - a.p) || (rang[a.art] - rang[c.art])).slice(0, 12);
  }
  function sucheZeichnen(){
    const q = sucheFeld.value.trim();
    treffer = suchen(q); aktiv = 0;
    if (!q){ sucheZu(); return; }
    const r = sucheFeld.closest('.suche').getBoundingClientRect();
    sucheListe.style.top = (r.bottom + 8) + 'px'; sucheListe.style.left = Math.max(12, Math.min(r.left, innerWidth - 432)) + 'px';
    sucheListe.innerHTML = treffer.length ? treffer.map((t, n) => `<button type="button" role="option" data-n="${n}">
        <span class="sl-art">${e(t.art)}</span><span class="sl-text"><b>${e(t.titel)}</b>${t.unter ? `<small>${e(t.unter)}</small>` : ''}</span></button>`).join('')
      : `<p class="sl-leer">Nichts gefunden für „${e(q)}“.</p>`;
    sucheListe.querySelectorAll('[data-n]').forEach(b => b.onclick = () => waehlen(treffer[+b.dataset.n]));
    sucheListe.classList.add('an'); markieren();
  }
  function markieren(){ sucheListe.querySelectorAll('[data-n]').forEach(b => b.classList.toggle('akt', +b.dataset.n === aktiv)); }
  function waehlen(t){ sucheZu(); sucheFeld.value = ''; sucheFeld.blur(); t.ziel(); }
  function sucheZu(){ if (sucheListe) sucheListe.classList.remove('an'); }

  // ---------- 3. Fenster „Idee einsprechen“ und „Hochladen“ ----------
  function fenster(titel, inhalt){
    zu();
    const w = document.createElement('div'); w.className = 'sf-weg'; w.id = 'sfWeg';
    w.innerHTML = `<div class="sf" role="dialog" aria-modal="true" aria-label="${e(titel)}"><header class="sf-kopf"><h2>${e(titel)}</h2>
      <button class="sf-zu" type="button" aria-label="Schließen">✕</button></header><div class="sf-inhalt">${inhalt}</div></div>`;
    document.body.appendChild(w);
    w.addEventListener('mousedown', ev => { if (ev.target === w) zu(); });
    w.querySelector('.sf-zu').onclick = zu;
    requestAnimationFrame(() => w.classList.add('an'));
    return w;
  }
  let beschaeftigt = false;
  function zu(){ if (beschaeftigt && !confirm('Es läuft noch etwas. Trotzdem schließen?')) return; beschaeftigt = false; const w = $('#sfWeg'); if (w) w.remove(); }
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape' && $('#sfWeg')) zu(); });

  function ideeFenster(){
    const w = fenster('Neue Idee', `
      <textarea class="sf-text" id="sfText" placeholder="Deine Idee …"></textarea>
      <footer class="sf-fuss"><span class="sf-hinweis" id="sfHinweis">Landet unter Ideen in der Stufe „Idee“.</span>
        <button class="sf-knopf haupt" id="sfSpeichern" type="button" disabled>Speichern</button></footer>`);
    const feld = w.querySelector('#sfText'), knopf = w.querySelector('#sfSpeichern');
    feld.addEventListener('input', () => { knopf.disabled = !feld.value.trim(); });
    feld.addEventListener('keydown', ev => { if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey) && !knopf.disabled) knopf.click(); });
    knopf.onclick = async () => {
      const text = feld.value.trim(); if (!text) return;
      knopf.disabled = true; knopf.textContent = 'Speichert …';
      try {
        const k = g('konto');
        const neu = {id: String(Date.now()), text, zeit: new Date().toISOString(), quelle: 'Neue Idee', stufe: 'idee'};
        if (k && k !== 'alle') neu.marke = k;
        await window.ideenSchreiben(l => l.concat([neu]), nach => nach.some(x => String(x.id) === neu.id));
        beschaeftigt = false; zu();
        { const ld = g('laden'); if (ld) ld(); }
        location.hash = 'ideen';
      } catch(err){ knopf.disabled = false; knopf.textContent = 'Speichern'; w.querySelector('#sfHinweis').textContent = String(err.message || err); }
    };
    setTimeout(() => feld.focus(), 50);
  }

  function uploadFenster(){
    const w = fenster('Rohaufnahme hochladen', `
      <label class="sf-datei" for="sfDatei"><b>Video aus Fotos oder Dateien wählen</b><small>Mehrere Anläufe? Alle auf einmal wählen.</small></label>
      <input id="sfDatei" type="file" accept="video/*" multiple class="sf-unsichtbar">
      <div class="sf-gewaehlt" id="sfGewaehlt"></div>
      <input class="sf-feld" id="sfTitel" placeholder="Titel oder Thema (optional)">
      <div class="sf-zwei"><label><span>Format</span><select class="sf-feld" id="sfFormat"><option value="short" selected>Short</option><option value="vlog">Vlog</option><option value="longform">Longform (16:9)</option></select></label>
        </div>
      <textarea class="sf-text klein" id="sfHinweisText" placeholder="Hinweis an den Schnitt-Agenten (optional), z. B. welcher Satz der Hook ist"></textarea>
      <div class="sf-balken"><i id="sfBalken"></i></div>
      <footer class="sf-fuss"><span class="sf-hinweis" id="sfHinweis">Landet unter Videos in der Spalte „Roh“.</span>
        <button class="sf-knopf haupt" id="sfLos" type="button" disabled>Hochladen</button></footer>`);
    const datei = w.querySelector('#sfDatei'), los = w.querySelector('#sfLos'), hinweis = w.querySelector('#sfHinweis'), balken = w.querySelector('#sfBalken');
    datei.onchange = () => { const f = [...datei.files];
      w.querySelector('#sfGewaehlt').innerHTML = f.map(x => `✓ <b>${e(x.name)}</b> (${(x.size / 1048576).toFixed(0)} MB)`).join('<br>');
      los.disabled = !f.length; };
    los.onclick = async () => {
      const dateien = [...datei.files]; if (!dateien.length) return;
      const titel = w.querySelector('#sfTitel').value.trim(), format = w.querySelector('#sfFormat').value;
      const k = g('konto'), marke = k && k !== 'alle' ? k : '', mehr = dateien.length > 1;
      los.disabled = true; beschaeftigt = true; hinweis.textContent = 'Lädt hoch … Seite bitte offen lassen.';
      try {
        const info = (nr, bytes, f, extra) => { balken.style.width = (bytes / f.size * 100) + '%';
          hinweis.textContent = (mehr ? 'Anlauf ' + nr + ' von ' + dateien.length + ': ' : '') + (bytes / 1048576).toFixed(0) + ' von ' + (f.size / 1048576).toFixed(0) + ' MB' + (extra || ''); };
        const erste = await stueckweise(dateien[0], `/api/upload?name=${encodeURIComponent(dateien[0].name)}&titel=${encodeURIComponent(titel)}${mehr ? '&mehr=1' : ''}${marke ? '&marke=' + encodeURIComponent(marke) : ''}`, (b, x) => info(1, b, dateien[0], x));
        for (let i = 1; i < dateien.length; i++)
          await stueckweise(dateien[i], `/api/upload?name=${encodeURIComponent(dateien[i].name)}&zu=${encodeURIComponent(erste.id)}`, (b, x) => info(i + 1, b, dateien[i], x));
        balken.style.width = '100%'; hinweis.textContent = '✓ Hochgeladen.';
        const st = await (await fetch('/api/state', {cache:'no-store'})).json();
        const auto = Object.assign({}, ((st.items || {})[erste.id] || {}).auto || {});
        auto.format = format;
        const h = w.querySelector('#sfHinweisText').value.trim(); if (h) auto.hinweis = h;
        if (mehr){ auto.status = 'wartet'; auto.anlaeufe = dateien.length; }
        const r = await fetch('/api/item', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({id: erste.id, set: {auto}})});
        if (!r.ok) throw new Error('Video ist auf dem PC, aber die Einstellungen kamen nicht an (' + r.status + '). Bitte im Video-Blatt prüfen.');
        beschaeftigt = false; zu();
        const ld = g('laden'); if (ld) await ld();
        location.hash = 'video=' + encodeURIComponent(erste.id);
      } catch(err){ beschaeftigt = false; los.disabled = false; hinweis.textContent = String(err.message || err); }
    };
  }
  // Eine Datei in einem Stück hochladen, mit Fortschritt (token.js hängt das Token an)
  function stueckweise(f, url, info){
    return new Promise((ok, fehler) => {
      const x = new XMLHttpRequest(); x.open('POST', url);
      x.upload.onprogress = ev => info(ev.loaded);
      x.onload = () => { if (x.status >= 200 && x.status < 300) { try { ok(JSON.parse(x.responseText)); } catch (_) { ok({}); } } else fehler(new Error('Upload fehlgeschlagen (' + x.status + ').')); };
      x.onerror = () => fehler(new Error('Server nicht erreichbar.'));
      x.send(f);
    });
  }

  // Plus-Menü: diese zwei Punkte abfangen, bevor kern.js die alte Ansicht öffnet
  document.addEventListener('click', ev => {
    const n = ev.target.closest('[data-neu]'); if (!n) return;
    const was = n.dataset.neu; if (was !== 'ideeNeu' && was !== 'uploadOeffnen') return;
    ev.preventDefault(); ev.stopPropagation();
    document.querySelectorAll('.neu-menue').forEach(m => m.classList.remove('offen'));
    was === 'ideeNeu' ? ideeFenster() : uploadFenster();
  }, true);

  // warten, bis Kopfzeile und Plus-Menü (kern.js) stehen
  const anwenden = () => { sucheBauen(); };
  anwenden(); setInterval(anwenden, 300);
  window.sfIdee = ideeFenster; window.sfUpload = uploadFenster;
})();
