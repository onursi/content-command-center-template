/* Ideen-Blatt.
   Klick auf eine Idee, einen Entwurf oder ein Skript öffnet ein großes Fenster mit Titel und vollem Text zum Bearbeiten.
   Speichern wie im alten Board: frischen Stand holen, nur diese eine Idee ändern (Text, Titel, 'geaendert'),
   dann POST /alt/api/ideen mit 'basis'. Der Server führt zusammen (neuere Fassungen und neue Ideen von Agenten
   bleiben erhalten).  Den Status „Skript“ ändert dieses Fenster nicht.
   Nutzt aus kern.js zur Aufrufzeit: IDEEN, esc, laden. */
(function(){
  let offen = null;          // {id, titel, text} der offenen Idee
  let geaendert = false;
  // Rechte Spalte: Notizen, Links, Medien (Felder notizen / links / medien an der Idee, 2026-12-12)
  let seite = { links: [], medien: [] };
  /* Wörter und Sprechdauer. Annahme: 140 Wörter pro Minute
     normal gesprochen, im fertigen Video um 1,15 beschleunigt, also gut 160 Wörter pro Minute. Regie in [ ] und ** zählen nicht. */
  const WORTE_PRO_MIN = 140, TEMPO = 1.15;
  function laengeZeigen(){
    const el = document.getElementById('ibLaenge'), t = document.getElementById('ibText'); if (!el || !t) return;
    const w = (t.value.replace(/\[[^\]]*\]/g, ' ').replace(/\*\*/g, '').match(/[\p{L}\p{N}][\p{L}\p{N}'’\-]*/gu) || []).length;
    if (!w) { el.innerHTML = ''; return; }
    const sek = Math.round(w / (WORTE_PRO_MIN * TEMPO) * 60), mm = Math.floor(sek / 60), ss = String(sek % 60).padStart(2, '0');
    const lang = sek >= 180;
    el.innerHTML = `<b>${w.toLocaleString('de-DE')} Wörter</b><span>ca. ${mm}:${ss} Min. bei 1,15-fach</span>`
      + `<i class="${lang ? 'lang' : 'kurz'}">${lang ? 'Langformat' : 'unter 3 Min. · kein Langformat'}</i>`;
  }
  window.ibLaengeZeigen = laengeZeigen;
  const THUMB_PLAETZE = [['quer', '16:9', 'quer'], ['quer_b', '16:9 B · Test', 'quer'], ['hoch', '9:16', 'hoch']];
  window.IB_THUMB_PLAETZE = THUMB_PLAETZE;
  const thumbsAus = i => { const t = Object.assign({}, i.thumbnails || {});
    if (!t.quer && i.thumbnail && i.thumbnail.web) t.quer = i.thumbnail;   // Einzelfassung vom Nachmittag
    Object.keys(t).forEach(k => { if (!t[k] || !t[k].web) delete t[k]; }); return JSON.parse(JSON.stringify(t)); };
  const seiteJson = () => JSON.stringify({ n: (document.getElementById('ibNotiz') || {}).value || '', l: seite.links, m: seite.medien, t: seite.thumbs });
  function seiteLaden(i){
    seite = { links: (Array.isArray(i.links) ? i.links : []).map(l => typeof l === 'string' ? { url: l } : Object.assign({}, l)).filter(l => l.url),
              medien: (Array.isArray(i.medien) ? i.medien : []).map(m => Object.assign({}, m)).filter(m => m.web),
              thumbs: thumbsAus(i) };
    document.getElementById('ibNotiz').value = String(i.notizen || '');
    document.getElementById('ibLinkFeld').value = '';
    if (window.ibKiZu) window.ibKiZu();
    seiteHinweis('');
    seiteZeichnen();
    notizClipsZeichnen();
    return seiteJson();
  }
  // Clip-Marken in den Notizen ([Clip: Name]) als Bilderleiste in Text-Reihenfolge darunter zeigen
  function notizClipsZeichnen(){
    const ort = document.getElementById('ibNotizClips'), n = document.getElementById('ibNotiz'); if (!ort || !n) return;
    const alle = window.ibBrollClips ? window.ibBrollClips() : [];
    const marken = [...n.value.matchAll(/\[Clip:\s*([^\]]+?)\s*\]/g)].map(m => m[1]);
    const gefunden = marken.map(name => alle.find(c => c.stamm === name || c.datei === name)).filter(Boolean);
    ort.innerHTML = gefunden.length ? `<div class="ib-s-name">Dein Ablauf · ${gefunden.length} Clip${gefunden.length > 1 ? 's' : ''}</div>
      <div class="br-streifen">${gefunden.map((c, i) => window.ibBrollKachel(c, `<span class="ib-nc-nr">${i + 1}</span>`)).join('')}</div>` : '';
  }
  window.ibNotizClipsZeichnen = notizClipsZeichnen;
  window.ibNotizEinfuegen = text => {
    const n = document.getElementById('ibNotiz'); if (!n) return;
    const a = n.selectionStart ?? n.value.length, b = n.selectionEnd ?? a;
    const vor = n.value.slice(0, a), nach = n.value.slice(b);
    const t = (vor && !vor.endsWith('\n') ? '\n' : '') + text + (nach.startsWith('\n') ? '' : '\n');
    n.value = vor + t + nach; n.selectionStart = n.selectionEnd = (vor + t).length;
    n.dispatchEvent(new Event('input'));
  };
  /* Verlauf: jede neue Textfassung
     landet mit Zeit und Herkunft in z.verlauf (höchstens 30). Beim ersten Mal wird die alte Fassung als „Ursprung“ mitgesichert. */
  function verlaufMerken(z, neu, wie){
    const alt = String(z.text || ''); neu = String(neu || '');
    if (alt === neu) return;
    const v = Array.isArray(z.verlauf) ? z.verlauf : [];
    if (!v.length) {
      const ur = z.text_vor_werkstatt === undefined ? null : String(z.text_vor_werkstatt);
      if (ur !== null && ur.trim() && ur !== alt) v.push({ zeit: z.zeit || '', wie: 'Ursprung (vor der Werkstatt)', text: ur });
      if (alt.trim()) v.push({ zeit: z.geaendert || z.zeit || '', wie: ur === alt ? 'Ursprung (vor der Werkstatt)' : 'Fassung davor', text: alt });
    }
    v.push({ zeit: new Date().toISOString(), wie: wie || 'Geändert', text: neu });
    z.verlauf = v.slice(-30);
  }
  window.ibVerlauf = verlaufMerken;
  function verlaufListe(i){
    const v = Array.isArray(i.verlauf) ? i.verlauf.slice() : [];
    if (!v.length && i.text_vor_werkstatt !== undefined && String(i.text_vor_werkstatt) !== String(i.text || ''))
      v.push({ zeit: '', wie: 'Ursprung (vor der Werkstatt)', text: String(i.text_vor_werkstatt) }, { zeit: i.geaendert || '', wie: 'Aus der Werkstatt', text: String(i.text || '') });
    return v;
  }
  function verlaufZeichnen(){
    const ort = document.getElementById('ibVerlauf'), knopf = document.getElementById('ibVerlaufKnopf'); if (!ort || !knopf) return;
    const i = offen && (typeof IDEEN !== 'undefined' ? IDEEN : []).find(x => String(x.id) === offen.id);
    const v = i ? verlaufListe(i) : [];
    knopf.hidden = !v.length; knopf.textContent = '🕘 Verlauf · ' + v.length;
    knopf.classList.toggle('an', !ort.hidden);
    if (ort.hidden) return;
    const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const jetzt = document.getElementById('ibText').value;
    ort.innerHTML = `<div class="ib-s-name">Verlauf · neueste oben</div>` + v.map((f, n) => ({ f, n })).reverse().map(({ f, n }) => {
      const absaetze = String(f.text).split(/\n\s*\n/).filter(s => s.trim()).length;
      const gleich = f.text === jetzt;
      return `<div class="ib-vl${gleich ? ' jetzt' : ''}"><div class="ib-vl-kopf"><b>${e(f.zeit ? datum(f.zeit) : 'früher')}</b><span>${e(f.wie || '')} · ${absaetze} ${absaetze === 1 ? 'Absatz' : 'Absätze'}</span>${gleich ? '<em>steht gerade im Text</em>' : ''}
        <i class="ib-vl-k"><button type="button" class="ib-akt" data-ib-vl="sehen:${n}">Ansehen</button>${gleich ? '' : `<button type="button" class="ib-akt" data-ib-vl="holen:${n}">Zurückholen</button>`}</i></div>
        <pre class="ib-vl-text" hidden>${e(f.text)}</pre></div>`;
    }).join('');
    ort._liste = v;
  }
  function seiteHinweis(t){ const h = document.getElementById('ibSeiteHinweis'); if (h) h.textContent = t || ''; }
  function seiteZeichnen(){
    const e = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
    const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch(_) { return u; } };
    const L = document.getElementById('ibLinks'), M = document.getElementById('ibMedien');
    if (L) L.innerHTML = seite.links.length ? seite.links.map((l, n) => `<div class="ib-link"><a href="${e(l.url)}" target="_blank" rel="noopener" title="${e(l.url)}"><b>${e(host(l.url))}</b><span>${e(l.url.replace(/^https?:\/\/(www\.)?/, ''))}</span></a><button type="button" data-ib-weg="link:${n}" aria-label="Link entfernen">✕</button></div>`).join('')
      : '<p class="ib-s-leer">Noch keine Links.</p>';
    if (M) M.innerHTML = seite.medien.length ? seite.medien.map((m, n) => `<div class="ib-medium">${m.art === 'video'
        ? `<video src="/alt${e(m.web)}" muted playsinline preload="metadata" controls></video>`
        : `<a href="/alt${e(m.web)}" target="_blank" rel="noopener"><img src="/alt${e(m.web)}" alt="${e(m.name || '')}" loading="lazy"></a>`}<button type="button" data-ib-weg="medium:${n}" aria-label="Medium entfernen">✕</button></div>`).join('')
      : '<p class="ib-s-leer">Noch keine Bilder oder Videos.</p>';
    const T = document.getElementById('ibThumb');
    if (T) T.innerHTML = THUMB_PLAETZE.map(([p, name, fmt]) => { const t = seite.thumbs[p];
      return `<div class="ib-tplatz ${fmt}" data-tplatz="${p}"><span class="ib-tname">${name}</span>${t
        ? `<a href="/alt${e(t.web)}" target="_blank" rel="noopener"><img src="/alt${e(t.web)}" alt="Thumbnail ${name}"></a><button type="button" data-ib-weg="thumb:${p}" aria-label="Thumbnail ${name} entfernen">✕</button>`
        : `<label class="ib-thumb-leer">+<small>wählen oder ziehen</small><input type="file" data-tdatei="${p}" accept="image/jpeg,image/png,image/webp" hidden></label>`}</div>`; }).join('');
  }
  function seiteInIdee(z){
    const n = document.getElementById('ibNotiz').value;
    if (n.trim()) z.notizen = n; else delete z.notizen;
    if (seite.links.length) z.links = seite.links.map(l => Object.assign({}, l)); else delete z.links;
    if (seite.medien.length) z.medien = seite.medien.map(m => Object.assign({}, m)); else delete z.medien;
    delete z.thumbnail;   // alte Einzelfassung geht in thumbnails.quer auf
    if (Object.keys(seite.thumbs).length) z.thumbnails = JSON.parse(JSON.stringify(seite.thumbs)); else delete z.thumbnails;
    return z;
  }

  // Stufe ausdrücklich (2026-12-12, Entwurf-Werkstatt): stufe 'entwurf'/'idee' gewinnt, sonst wie bisher aus dem Text raten
  const art = i => i.erledigt ? 'Gedreht' : i.als_skript ? 'Skript' : i.stufe === 'entwurf' ? 'Entwurf' : i.stufe === 'idee' ? 'Idee'
    : /^\s*(?:Hook|Text|Ende)\s*(?:\([^)]*\))?\s*:/mi.test(String(i.text||'')) ? 'Entwurf' : 'Idee';
  const datum = z => { if (!z) return ''; const d = new Date(z); return isNaN(d) ? String(z).slice(0,10) : d.toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'}); };

  function bauen(){
    if (document.getElementById('ibWeg')) return;
    const weg = document.createElement('div'); weg.id = 'ibWeg'; weg.className = 'ib-weg';
    weg.innerHTML = `<div class="ib" role="dialog" aria-modal="true" aria-labelledby="ibTitel">
      <header class="ib-kopf"><span class="ib-art" id="ibArt"></span><span class="ib-zeit" id="ibZeit"></span>
        <button class="ib-zu" id="ibZu" aria-label="Schließen" title="Schließen (Esc)">✕</button></header>
      <div class="ib-leiste" id="ibLeiste">
        <button type="button" class="ib-akt" id="ibStufe" title="Idee in die Entwurf-Werkstatt schieben">→ In Entwurf</button>
        <button type="button" class="ib-akt primaer" id="ibAdmin" title="Ohne Prüfung direkt als fertiges Skript freigeben">🛡️ Admin-Freigabe</button>
        <button type="button" class="ib-akt" id="ibPrompter" hidden title="Nur Teleprompter im Vollbild öffnen">🎥 Teleprompter</button>
        <button type="button" class="ib-akt" id="ibKamera" hidden title="Kamera mit Teleprompter direkt starten">📹 Mit Kamera</button>
        <button type="button" class="ib-akt" id="ibPrio" title="Ganz nach oben heften">☆ Stern</button>
        <button type="button" class="ib-akt" id="ibGedreht" title="Als gedreht abhaken">✓ Gedreht</button>
        <button type="button" class="ib-akt" id="ibKopie" title="Text in die Zwischenablage kopieren">Kopieren</button>
        <button type="button" class="ib-akt" id="ibImpulsHolen" title="Text neu aus dem Impuls zusammenstellen, aus dem diese Idee kam" hidden>↻ Aus Impuls neu holen</button>
        <button type="button" class="ib-akt" id="ibVerlaufKnopf" title="Frühere Fassungen des Texts ansehen und zurückholen" hidden>🕘 Verlauf</button>
      </div>
      <div class="ib-meta" id="ibMeta">
        <div class="ib-meta-grp"><span class="ib-meta-lbl">Funnel</span>
          <div class="ib-funnel" id="ibFunnel" role="group" aria-label="Funnel">
            <button type="button" data-ib-funnel="tofu">TOFU</button>
            <button type="button" data-ib-funnel="mofu">MOFU</button>
            <button type="button" data-ib-funnel="bofu">BOFU</button>
          </div>
        </div>
        <label class="ib-meta-grp"><span class="ib-meta-lbl">Kanal</span>
          <select class="ib-kanal" id="ibKanal" aria-label="Kanal dieser Idee"></select>
        </label>
      </div>
      <div class="ib-koerper">
      <div class="ib-haupt">
      <label class="ib-feldname" for="ibTitel">Überschrift</label>
      <input class="ib-titel" id="ibTitel" placeholder="Titel" autocomplete="off">
      <section class="ib-verlauf" id="ibVerlauf" hidden></section>
      <label class="ib-feldname" for="ibText">Skript</label>
      <textarea class="ib-text" id="ibText" spellcheck="true" placeholder="Text der Idee, des Entwurfs oder Skripts"></textarea>
      <div class="ib-laenge" id="ibLaenge" aria-live="polite"></div>
      <section class="ib-broll" id="ibBroll"></section>
      </div>
      <div class="ib-ziehgriff" id="ibZiehgriff" role="separator" aria-orientation="vertical" title="Ziehen: Spalte breiter oder schmaler · Doppelklick: zurücksetzen"></div>
      <aside class="ib-seite" id="ibSeite" aria-label="Notizen, Links und Medien zu dieser Idee">
        <div class="ib-s-name">Thumbnails</div>
        <div class="ib-thumb" id="ibThumb"></div>
        <label class="ib-s-name" for="ibNotiz">Notizen &amp; Infos</label>
        <textarea class="ib-notiz" id="ibNotiz" spellcheck="true" placeholder="Rohe Gedanken, Quellen, Zahlen zum Prüfen … Clips von links hier hineinziehen, dann stehen sie an der Stelle im Text."></textarea>
        <div class="ib-ki-leiste" id="ibKiLeiste" hidden>
          <button type="button" data-ki="rechtschreibung" title="Nur Rechtschreibung, Großschreibung und Satzzeichen. Deine Wörter bleiben.">✨ Rechtschreibung</button>
          <button type="button" data-ki="sortieren" title="Ordnet deine Zeilen nach Themen mit Überschriften. Jede Zeile bleibt wörtlich.">🧭 Gedanken sortieren</button>
        </div>
        <section class="ib-ki-vorschau" id="ibKiVorschau" hidden></section>
        <div class="ib-notiz-clips" id="ibNotizClips"></div>
        <div class="ib-medien-box" id="ibLinksBox">
          <div class="ib-s-name">Links</div>
          <div class="ib-links" id="ibLinks"></div>
          <div class="ib-link-neu"><input id="ibLinkFeld" type="url" inputmode="url" placeholder="Link einfügen oder hierher ziehen" autocomplete="off"><button type="button" id="ibLinkDazu" aria-label="Link hinzufügen">+</button></div>
        </div>
        <div class="ib-medien-box" id="ibMedienBox">
          <div class="ib-s-name">Medien</div>
          <div class="ib-medien" id="ibMedien"></div>
          <label class="ib-medien-hoch" id="ibMedienHoch">+ Bild oder Video<small>oder hierher ziehen</small><input type="file" id="ibMedienDatei" accept="image/*,video/*" multiple hidden></label>
        </div>
        <div class="ib-s-hinweis" id="ibSeiteHinweis"></div>
      </aside>
      </div>
      <footer class="ib-fuss"><span class="ib-hinweis" id="ibHinweis">Strg + Enter speichert · Esc schließt</span>
        <button class="ib-knopf zweit" id="ibAbbrechen">Abbrechen</button><button class="ib-knopf haupt" id="ibSpeichern" disabled>Speichern</button></footer>
    </div>`;
    document.body.appendChild(weg);
    weg.addEventListener('click', e => { if (e.target === weg) schliessen(); });
    document.getElementById('ibZu').onclick = schliessen;
    document.getElementById('ibAbbrechen').onclick = schliessen;
    document.getElementById('ibSpeichern').onclick = speichern;
    document.getElementById('ibAdmin').onclick = adminFreigabeUmschalten;
    document.getElementById('ibStufe').onclick = stufeKnopf;
    document.getElementById('ibVerlaufKnopf').onclick = () => { const o = document.getElementById('ibVerlauf'); o.hidden = !o.hidden; verlaufZeichnen(); };
    document.getElementById('ibVerlauf').addEventListener('click', e => {
      const b = e.target.closest('[data-ib-vl]'); if (!b) return;
      e.preventDefault();
      const [was, n] = b.dataset.ibVl.split(':'), ort = document.getElementById('ibVerlauf'), f = (ort._liste || [])[Number(n)]; if (!f) return;
      if (was === 'sehen') { const p = b.closest('.ib-vl').querySelector('.ib-vl-text'); p.hidden = !p.hidden; b.textContent = p.hidden ? 'Ansehen' : 'Zuklappen'; return; }
      if (was === 'holen') {
        const t = document.getElementById('ibText');
        if (!confirm('Diese Fassung in den Text holen? Die jetzige bleibt im Verlauf, sobald du speicherst.')) return;
        t.value = f.text; t.dispatchEvent(new Event('input')); if (offen) offen.geholt = true; verlaufZeichnen();
        document.getElementById('ibHinweis').textContent = 'Fassung geholt · zum Behalten „Speichern“ drücken';
      }
    });
    document.getElementById('ibImpulsHolen').onclick = impulsNeuHolen;
    document.getElementById('ibPrompter').onclick = () => teleprompterStarten(false);
    document.getElementById('ibKamera').onclick = () => teleprompterStarten(true);
    document.getElementById('ibPrio').onclick = prioUmschalten;
    document.getElementById('ibGedreht').onclick = gedrehtAbhaken;
    document.getElementById('ibKopie').onclick = async () => {
      const txt = document.getElementById('ibText').value;
      try { await navigator.clipboard.writeText(txt); melden('Text kopiert'); } catch(_) { melden('Kopieren ging nicht', null, true); }
    };
    document.getElementById('ibFunnel').addEventListener('click', e => {
      const b = e.target.closest('[data-ib-funnel]'); if (!b) return;
      funnelSetzen(b.dataset.ibFunnel);
    });
    document.getElementById('ibKanal').addEventListener('change', e => kanalSetzen(e.target.value));
    const merk = () => { laengeZeigen(); geaendert = document.getElementById('ibText').value !== offen.text || document.getElementById('ibTitel').value !== offen.titel
        || seiteJson() !== offen.seite;
      document.getElementById('ibSpeichern').disabled = !geaendert; };
    window.ibMerk = merk;
    document.getElementById('ibText').addEventListener('input', merk);
    document.getElementById('ibTitel').addEventListener('input', merk);
    // Rechte Spalte
    document.getElementById('ibNotiz').addEventListener('input', () => { merk(); notizClipsZeichnen(); });
    /* Notizen mit KI aufräumen. Server: /alt/api/notiz_aufraeumen
       (notizen_ki.py schützt die Wortwahl im Code). Hier nur Vorher/Nachher; übernommen wird erst auf Knopfdruck. */
    let kiVorschlag = null;
    const kiV = document.getElementById('ibKiVorschau');
    const kiZu = () => { kiVorschlag = null; kiV.hidden = true; kiV.innerHTML = ''; };
    window.ibKiZu = kiZu;
    document.getElementById('ibKiLeiste').addEventListener('click', async e => {
      const b = e.target.closest('[data-ki]'); if (!b) return;
      const n = document.getElementById('ibNotiz'), text = n.value;
      if (!text.trim()) return seiteHinweis('Erst ein paar Gedanken in die Notizen schreiben.');
      const knoepfe = [...document.querySelectorAll('#ibKiLeiste button')];
      knoepfe.forEach(k => k.disabled = true); b.classList.add('arbeitet');
      seiteHinweis(b.dataset.ki === 'sortieren' ? 'Die KI sortiert deine Gedanken …' : 'Die KI prüft die Rechtschreibung …');
      try {
        const r = await fetch('/api/notiz_aufraeumen', { method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ text, art: b.dataset.ki }) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.fehler || ('Ging nicht (' + r.status + ')'));
        if (n.value !== text) throw new Error('Du hast inzwischen weitergeschrieben. Bitte noch einmal drücken.');
        seiteHinweis('');
        if (j.text.trim() === text.trim()) { seiteHinweis(b.dataset.ki === 'sortieren' ? 'Nichts umzusortieren.' : 'Keine Fehler gefunden.'); return; }
        kiVorschlag = { alt: text, neu: j.text };
        const info = b.dataset.ki === 'sortieren' ? `${j.gruppen} Gruppen, jede Zeile wörtlich`
          : `${j.geaendert} Zeile${j.geaendert === 1 ? '' : 'n'} korrigiert${j.abgelehnt ? ` · ${j.abgelehnt} verworfen, weil die KI Wörter ändern wollte` : ''}`;
        const e2 = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
        kiV.innerHTML = `<div class="ib-ki-kopf"><b>Vorschlag der KI</b><span>${e2(info)}</span></div>
          <pre class="ib-ki-text">${e2(j.text)}</pre>
          <div class="ib-ki-knoepfe"><button type="button" class="ib-ki-ja" data-kiw="ja">Übernehmen</button><button type="button" data-kiw="nein">Verwerfen</button></div>`;
        kiV.hidden = false;
      } catch(err){ seiteHinweis(String(err.message || err)); }
      finally { knoepfe.forEach(k => k.disabled = false); b.classList.remove('arbeitet'); }
    });
    kiV.addEventListener('click', e => {
      const b = e.target.closest('[data-kiw]'); if (!b) return;
      if (b.dataset.kiw === 'ja' && kiVorschlag) {
        const n = document.getElementById('ibNotiz');
        n.value = kiVorschlag.neu; merk(); notizClipsZeichnen();
        seiteHinweis('Übernommen. Mit „Speichern“ bleibt es; Abbrechen holt die alte Fassung zurück.');
      }
      kiZu();
    });
    // Spalte breiter ziehen
    (() => {
      const griff = document.getElementById('ibZiehgriff'), sp = document.getElementById('ibSeite'), kp = sp.parentElement;
      const setzen = w => { const max = Math.max(320, kp.clientWidth - 360); w = Math.min(max, Math.max(260, w)); sp.style.width = w + 'px'; return w; };
      const gemerkt = Number(localStorage.getItem('ibSeiteBreite') || 0);
      if (gemerkt) requestAnimationFrame(() => setzen(gemerkt));
      griff.addEventListener('pointerdown', e => {
        if (matchMedia('(max-width:1000px)').matches) return;
        e.preventDefault(); griff.setPointerCapture(e.pointerId); document.body.classList.add('ib-zieht');
        const start = e.clientX, breite = sp.getBoundingClientRect().width;
        const zug = ev => setzen(breite + (start - ev.clientX));
        const los = () => { griff.removeEventListener('pointermove', zug); document.body.classList.remove('ib-zieht');
          localStorage.setItem('ibSeiteBreite', String(Math.round(sp.getBoundingClientRect().width))); };
        griff.addEventListener('pointermove', zug); griff.addEventListener('pointerup', los, { once: true });
      });
      griff.addEventListener('dblclick', () => { sp.style.width = ''; localStorage.removeItem('ibSeiteBreite'); });
    })();
    // Clips in die Notizen ziehen
    const notiz = document.getElementById('ibNotiz');
    notiz.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('application/x-broll')) notiz.classList.add('ib-drop'); });
    notiz.addEventListener('dragleave', () => notiz.classList.remove('ib-drop'));
    notiz.addEventListener('drop', e => {
      notiz.classList.remove('ib-drop');
      const datei = e.dataTransfer.getData('application/x-broll'); if (!datei) return;
      const text = e.dataTransfer.getData('text/plain').trim(), vorher = notiz.value;
      // den Text fügt der Browser selbst an der Mausstelle ein; tut er es nicht, kommt er an die Schreibstelle. Danach Clip an die Idee hängen.
      setTimeout(() => {
        if (notiz.value === vorher && text && window.ibNotizEinfuegen) window.ibNotizEinfuegen(text);
        merk(); notizClipsZeichnen(); if (window.ibBrollAnhaengen) window.ibBrollAnhaengen(datei);
      }, 0);
    });
    const linkDazu = () => {
      const f = document.getElementById('ibLinkFeld'); let u = f.value.trim(); if (!u) return;
      if (!/^[a-z]+:\/\//i.test(u)) u = 'https://' + u;
      try { new URL(u); } catch(_) { seiteHinweis('Das sieht nicht wie ein Link aus.'); return; }
      if (!seite.links.some(l => l.url === u)) seite.links.push({ url: u, zeit: new Date().toISOString() });
      f.value = ''; seiteZeichnen(); merk();
    };
    // Links hineinziehen: aus der Adresszeile oder
    // einer Webseite. Nur echte http(s)-Adressen, damit Clip-Namen aus dem Fenster nicht als Link landen.
    const lZiel = document.getElementById('ibLinksBox');
    const istLink = ev => { const t = [...((ev.dataTransfer && ev.dataTransfer.types) || [])]; return !t.includes('Files') && (t.includes('text/uri-list') || t.includes('text/plain')); };
    let lTiefe = 0;
    lZiel.addEventListener('dragenter', ev => { if (!istLink(ev)) return; ev.preventDefault(); lTiefe++; lZiel.classList.add('ib-zieh'); });
    lZiel.addEventListener('dragover', ev => { if (!istLink(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
    lZiel.addEventListener('dragleave', ev => { if (!istLink(ev)) return; if (--lTiefe <= 0){ lTiefe = 0; lZiel.classList.remove('ib-zieh'); } });
    lZiel.addEventListener('drop', ev => {
      if (!istLink(ev)) return;
      ev.preventDefault(); ev.stopPropagation(); lTiefe = 0; lZiel.classList.remove('ib-zieh');
      const roh = ev.dataTransfer.getData('text/uri-list') || ev.dataTransfer.getData('text/plain') || '';
      const neu = roh.split(/\s+/).map(s => s.trim()).filter(s => /^https?:\/\/\S+$/i.test(s) && !s.startsWith('#'));
      let dazu = 0;
      for (const u of neu) { try { new URL(u); } catch(_) { continue; } if (!seite.links.some(l => l.url === u)) { seite.links.push({ url: u, zeit: new Date().toISOString() }); dazu++; } }
      if (!neu.length) return seiteHinweis('Das sieht nicht wie ein Link aus.');
      seiteHinweis(dazu ? '' : 'Den Link gibt es hier schon.'); seiteZeichnen(); merk();
    });
    document.getElementById('ibLinkDazu').onclick = linkDazu;
    document.getElementById('ibLinkFeld').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey){ e.preventDefault(); linkDazu(); } });
    document.getElementById('ibSeite').addEventListener('click', e => {
      const b = e.target.closest('[data-ib-weg]'); if (!b) return;
      e.preventDefault();
      const [art, nr] = b.dataset.ibWeg.split(':');
      if (art === 'thumb') delete seite.thumbs[nr];
      else (art === 'link' ? seite.links : seite.medien).splice(Number(nr), 1);
      seiteZeichnen(); merk();
    });
    document.getElementById('ibMedienDatei').addEventListener('change', e => {
      const dateien = [...e.target.files]; e.target.value = '';
      medienHochladen(dateien);
    });
    // Dateien in „Medien“ ziehen.
    // Nur echte Dateien vom Rechner; B-Roll-Kacheln aus dem Fenster bleiben unberührt.
    const mZiel = document.getElementById('ibMedienBox');
    const istDatei = ev => ev.dataTransfer && [...(ev.dataTransfer.types || [])].includes('Files');
    let mTiefe = 0;
    mZiel.addEventListener('dragenter', ev => { if (!istDatei(ev)) return; ev.preventDefault(); mTiefe++; mZiel.classList.add('ib-zieh'); });
    mZiel.addEventListener('dragover', ev => { if (!istDatei(ev)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; });
    mZiel.addEventListener('dragleave', ev => { if (!istDatei(ev)) return; if (--mTiefe <= 0){ mTiefe = 0; mZiel.classList.remove('ib-zieh'); } });
    mZiel.addEventListener('drop', ev => {
      if (!istDatei(ev)) return;
      ev.preventDefault(); ev.stopPropagation(); mTiefe = 0; mZiel.classList.remove('ib-zieh');
      const dateien = [...ev.dataTransfer.files].filter(d => /^(image|video)\//.test(d.type));
      if (!dateien.length) return seiteHinweis('Nur Bilder oder Videos hier ablegen.');
      medienHochladen(dateien);
    });
    /* Thumbnail an der Idee. Liegt im Ordner der Idee wie Medien (anm_medium); das Videofenster
       bietet es später als Titelbild an, wenn das Video mit der Idee verknüpft ist. */
    /* Drei Plätze */
    async function thumbHochladen(platz, d){
      if (!d || !/^image\/(jpeg|png|webp)$/.test(d.type)) return seiteHinweis('Fürs Thumbnail bitte ein JPG, PNG oder WebP.');
      try {
        seiteHinweis('Lädt Thumbnail hoch …');
        const ordner = 'idee_' + (offen.id || offen.tmp);
        const r = await fetch('/api/anm_medium?id=' + encodeURIComponent(ordner) + '&name=' + encodeURIComponent(d.name), { method:'POST', body:d });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.ok) throw new Error(j.fehler || ('Hochladen ging nicht (' + r.status + ')'));
        seite.thumbs[platz] = { web: j.web, name: j.name, zeit: new Date().toISOString() };
        seiteZeichnen(); merk(); seiteHinweis('Thumbnail da. Mit „Speichern“ bleibt es an der Idee.');
      } catch(err){ seiteHinweis(String(err.message || err)); }
    }
    const tZiel = document.getElementById('ibThumb');
    const tPlatz = ev => { const p = ev.target.closest && ev.target.closest('[data-tplatz]'); return p ? p.dataset.tplatz : null; };
    tZiel.addEventListener('change', e => { if (e.target.dataset && e.target.dataset.tdatei) { const d = e.target.files[0]; e.target.value = ''; thumbHochladen(e.target.dataset.tdatei, d); } });
    let tAn = null;
    const tAus = () => { tZiel.querySelectorAll('.ib-zieh').forEach(x => x.classList.remove('ib-zieh')); tAn = null; };
    tZiel.addEventListener('dragover', ev => { if (!istDatei(ev)) return; const p = tPlatz(ev); if (!p) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy';
      if (tAn !== p) { tAus(); tAn = p; tZiel.querySelector(`[data-tplatz="${p}"]`).classList.add('ib-zieh'); } });
    tZiel.addEventListener('dragleave', ev => { if (!tZiel.contains(ev.relatedTarget)) tAus(); });
    tZiel.addEventListener('drop', ev => { if (!istDatei(ev)) return; const p = tPlatz(ev); if (!p) return; ev.preventDefault(); ev.stopPropagation(); tAus(); thumbHochladen(p, ev.dataTransfer.files[0]); });
    async function medienHochladen(dateien){
      for (const d of dateien) {
        try {
          seiteHinweis('Lädt hoch: ' + d.name + ' …');
          const ordner = 'idee_' + (offen.id || offen.tmp);
          const r = await fetch('/api/anm_medium?id=' + encodeURIComponent(ordner) + '&name=' + encodeURIComponent(d.name), { method:'POST', body:d });
          const j = await r.json().catch(() => ({}));
          if (!r.ok || !j.ok) throw new Error(j.fehler || ('Hochladen ging nicht (' + r.status + ')'));
          seite.medien.push({ web: j.web, pfad: j.pfad, art: j.art, name: j.name, zeit: new Date().toISOString() });
          seiteZeichnen(); merk(); seiteHinweis('');
        } catch(err){ seiteHinweis(String(err.message || err)); }
      }
    }
    document.addEventListener('keydown', e => {
      if (!offen) return;
      if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); schliessen(); }
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); if (geaendert) speichern(); }
    });
  }

  /* Aus Impuls neu holen.
     Baut den Text wie der Server bei „Idee daraus“ (Überschrift, alle Wolken, Quellen), legt ihn nur ins Textfeld:
     gespeichert wird erst mit „Speichern“, die alte Fassung kommt dabei in den Verlauf. impuls_gruppe "" = ganzer Impuls. */
  async function impulsNeuHolen(){
    const i = offen && (typeof IDEEN !== 'undefined' ? IDEEN : []).find(x => String(x.id) === offen.id);
    if (!i || !i.impuls_id) return;
    const h = document.getElementById('ibHinweis');
    let d; try { const r = await fetch('/api/impulse', {cache:'no-store'}); d = await r.json(); } catch(_) { h.textContent = 'Impulse gerade nicht erreichbar'; return; }
    const imp = (d.impulse || []).find(x => x.id === i.impuls_id);
    if (!imp) { h.textContent = 'Den Impuls gibt es nicht mehr'; return; }
    const g = String(i.impuls_gruppe || '');
    const eintr = imp.eintraege.filter(e => !g || (e.gruppe || '') === g).slice().sort((a, b) => String(a.zeit || '').localeCompare(String(b.zeit || '')));
    const wolken = eintr.filter(e => e.art === 'notiz' && e.text).map(e => e.text)
      .concat(eintr.filter(e => e.art !== 'notiz' && e.text).map(e => e.text));
    const quellen = eintr.filter(e => e.url).map(e => '- ' + String(e.titel || e.account || e.url).slice(0, 120) + ' – ' + e.url);
    const t = document.getElementById('ibText');
    // Hat die Idee eine eigene Überschrift (Feld oben), gehört sie nicht in den Text; sonst bleibt der erste Absatz die Überschrift
    const kopf = document.getElementById('ibTitel').value.trim() ? [] : [String(t.value).split(/\n\s*\n/)[0].trim() || imp.name + (g ? ' – ' + g : '')];
    const neu = kopf.concat(wolken, quellen.length ? ['Quellen:\n' + quellen.join('\n')] : []).join('\n\n');
    if (neu === t.value) { h.textContent = 'Schon auf dem Stand des Impulses'; return; }
    const weiter = art(i) !== 'Idee' ? 'Achtung: Das ist schon ein ' + art(i) + '. Dein ausgearbeiteter Text wird durch die rohen Gedanken aus dem Impuls ersetzt. ' : '';
    if (!confirm(weiter + 'Den Text neu aus dem Impuls „' + imp.name + '“ holen? Was jetzt im Text steht, wird ersetzt. Die jetzige Fassung bleibt im Verlauf, sobald du speicherst.')) return;
    t.value = neu; t.dispatchEvent(new Event('input')); offen.ausImpuls = true;
    h.textContent = 'Aus dem Impuls geholt · zum Behalten „Speichern“ drücken';
  }
  function leisteAktualisieren(i){
    const obj = i || {};
    const ih = document.getElementById('ibImpulsHolen');
    if (ih) { const roh = offen && (typeof IDEEN !== 'undefined' ? IDEEN : []).find(x => String(x.id) === offen.id); ih.hidden = !(roh && roh.impuls_id); }
    const istSkript = !!obj.als_skript;
    const adm = document.getElementById('ibAdmin');
    if (adm) {
      adm.textContent = istSkript ? '🛡️ Admin-Freigabe ✓' : '🛡️ Admin-Freigabe';
      adm.classList.toggle('an', istSkript);
      adm.title = istSkript ? 'Admin-Freigabe zurücknehmen (wieder nach Form einsortieren)' : 'Ohne Prüfung direkt als fertiges Skript freigeben';
    }
    const st = document.getElementById('ibStufe');
    if (st) {
      const a = art(obj);
      // Skript/Gedreht (2026-12-12): zurück in die Werkstatt, ohne die Freigabe anzufassen
      const fertig = a === 'Skript' || a === 'Gedreht';
      st.hidden = !offen || !!offen.neu;
      st.textContent = a === 'Entwurf' || fertig ? '🧩 Werkstatt öffnen' : '→ In Entwurf';
      st.title = fertig ? 'Abschnitte in der Entwurf-Werkstatt ansehen und weiterbauen (bleibt Skript)' : a === 'Entwurf' ? 'Video Abschnitt für Abschnitt bauen' : 'Idee in die Entwurf-Werkstatt schieben';
    }
    const pr = document.getElementById('ibPrio');
    if (pr) {
      pr.textContent = obj.prio ? '★ Priorisiert' : '☆ Stern';
      pr.classList.toggle('an', !!obj.prio);
    }
    const gd = document.getElementById('ibGedreht');
    if (gd) gd.hidden = !offen || !!offen.neu;
    const fn = String(obj.funnel || '').toLowerCase();
    document.querySelectorAll('#ibFunnel button').forEach(b => b.classList.toggle('an', b.dataset.ibFunnel === fn));
    const sel = document.getElementById('ibKanal');
    if (sel && typeof KONTEN !== 'undefined') {
      const akt = obj.marke || (offen && offen.neu && typeof konto !== 'undefined' && konto !== 'alle' ? konto : 'unklar');
      sel.innerHTML = KONTEN.filter(k => k.id !== 'alle').map(k => `<option value="${k.id}"${k.id === akt ? ' selected' : ''}>${k.name}</option>`).join('');
    }
  }
  async function erstSpeichernFallsNoetig(){
    if (!offen) return false;
    if (offen.neu || geaendert) {
      const ok = await speichern();
      return !!ok && !!offen && !offen.neu;
    }
    return !!offen.id;
  }
  async function adminFreigabeUmschalten(){
    if (!await erstSpeichernFallsNoetig()) return;
    const id = offen.id;
    let neuAn = false;
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (!z) throw Object.assign(new Error('Idee nicht mehr gefunden.'), { endgueltig: true });
        if (z.als_skript) { delete z.als_skript; delete z.admin_freigabe; neuAn = false; }
        else { z.als_skript = true; z.admin_freigabe = true; delete z.va_nein; neuAn = true; }
        z.geaendert = new Date().toISOString();
        return liste;
      });
      offen.als_skript = neuAn; offen.admin_freigabe = neuAn;
      document.getElementById('ibArt').textContent = (neuAn ? 'Skript · 🛡️ Admin' : art(offen)) + (offen.funnel ? ' · ' + String(offen.funnel).toUpperCase() : '');
      leisteAktualisieren(offen);
      melden(neuAn ? '🛡️ Admin-Freigabe: steht jetzt bei den Skripten' : 'Admin-Freigabe zurückgenommen');
      if (typeof laden === 'function') laden();
    } catch(err){ melden(String(err.message || err), null, true); }
  }
  /* Stufe ausdrücklich setzen (2026-12-12, Entwurf-Werkstatt). Setzt 'geaendert', damit ein Gerät mit altem Stand
     die Stufe beim Zusammenführen nicht zurückdreht, und liest nach, ob es angekommen ist. */
  async function ideeStufeSetzen(id, stufe){
    id = String(id); const jetzt = new Date().toISOString();
    await ideenSchreiben(liste => {
      const z = liste.find(x => String(x.id) === id);
      if (!z) throw Object.assign(new Error('Idee nicht mehr gefunden.'), { endgueltig: true });
      z.stufe = stufe; z.geaendert = jetzt;
      return liste;
    }, nach => nach.some(x => String(x.id) === id && x.stufe === stufe));
    if (typeof IDEEN !== 'undefined') { const i = IDEEN.find(x => String(x.id) === id); if (i) { i.stufe = stufe; i.geaendert = jetzt; } }
    if (typeof laden === 'function') laden();
  }
  window.ideeStufeSetzen = ideeStufeSetzen;
  window.ibMelden = (t, f) => melden(t, null, f);
  async function stufeKnopf(){
    if (!await erstSpeichernFallsNoetig()) return;
    const id = offen.id;
    try {
      const a0 = art(offen);
      if (a0 !== 'Entwurf' && a0 !== 'Skript' && a0 !== 'Gedreht') { await ideeStufeSetzen(id, 'entwurf'); offen.stufe = 'entwurf'; melden('Steht jetzt bei den Entwürfen'); }
      geaendert = false;
      const w = document.getElementById('ibWeg'); offen = null;
      if (w) { const ib = w.querySelector('.ib'); try { if (window.gsap) window.gsap.killTweensOf([w, ib]); } catch(_){}
        w.style.cssText = ''; if (ib) ib.style.cssText = ''; w.classList.remove('an'); }
      document.body.classList.remove('ib-offen');
      if (window.ewOeffnen) window.ewOeffnen(id);
    } catch(err){ melden(String(err.message || err), null, true); }
  }
  async function teleprompterStarten(mitKamera){
    if (!await erstSpeichernFallsNoetig()) return;
    const id = offen.id;
    geaendert = false;
    const w = document.getElementById('ibWeg');
    offen = null;
    if (w) {
      const ib = w.querySelector('.ib');
      try { if (window.gsap) window.gsap.killTweensOf([w, ib]); } catch(_){}
      w.style.cssText = '';
      if (ib) ib.style.cssText = '';
      w.classList.remove('an');
    }
    document.body.classList.remove('ib-offen');
    if (typeof window.teleprompterMitIdee === 'function') window.teleprompterMitIdee(id, mitKamera);
  }
  async function prioUmschalten(){
    if (!await erstSpeichernFallsNoetig()) return;
    const id = offen.id;
    let an = false;
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (!z) return liste;
        if (z.prio) { delete z.prio; an = false; } else { z.prio = new Date().toISOString(); an = true; }
        return liste;
      });
      offen.prio = an ? new Date().toISOString() : null;
      leisteAktualisieren(offen);
      melden(an ? '★ Priorisiert – steht ganz oben' : 'Stern entfernt');
      if (typeof laden === 'function') laden();
    } catch(err){ melden(String(err.message || err), null, true); }
  }
  async function gedrehtAbhaken(){
    if (!offen || offen.neu) return;
    const id = offen.id;
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (z) z.erledigt = new Date().toISOString();
        return liste;
      });
      geaendert = false;
      schliessen();
      melden('✓ Als gedreht abgehakt');
      if (typeof laden === 'function') laden();
    } catch(err){ melden(String(err.message || err), null, true); }
  }
  async function funnelSetzen(f){
    if (!offen) return;
    if (offen.neu) { offen.funnel = offen.funnel === f ? '' : f; leisteAktualisieren(offen); return; }
    const id = offen.id, neuF = offen.funnel === f ? '' : f;
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (!z) return liste;
        if (neuF) { z.funnel = neuF; z.funnel_quelle = 'du'; } else { delete z.funnel; delete z.funnel_quelle; }
        return liste;
      });
      offen.funnel = neuF;
      document.getElementById('ibArt').textContent = (offen.als_skript ? 'Skript' : art(offen)) + (neuF ? ' · ' + neuF.toUpperCase() : '');
      leisteAktualisieren(offen);
      if (typeof laden === 'function') laden();
    } catch(err){ melden(String(err.message || err), null, true); }
  }
  async function kanalSetzen(m){
    if (!offen) return;
    if (offen.neu) { offen.marke = m; return; }
    const id = offen.id;
    try {
      await ideenSchreiben(liste => {
        const z = liste.find(x => String(x.id) === id);
        if (z) z.marke = m;
        return liste;
      });
      offen.marke = m;
      melden('Kanal gespeichert');
      if (typeof laden === 'function') laden();
    } catch(err){ melden(String(err.message || err), null, true); }
  }

  let quelleEl = null;
  // Neue Idee direkt im Fenster
  function neu(quelle){
    quelleEl = quelle || null;
    bauen();
    offen = { id: null, neu: true, tmp: 'neu_' + Date.now(), titel: '', text: '', funnel: '', marke: (typeof konto !== 'undefined' && konto && konto !== 'alle') ? konto : 'unklar' };
    offen.seite = seiteLaden({});
    geaendert = false;
    document.getElementById('ibArt').textContent = 'Neue Idee';
    document.getElementById('ibZeit').textContent = '';
    document.getElementById('ibTitel').value = '';
    document.getElementById('ibTitel').placeholder = 'Überschrift, z. B. „KI-Agent klickt sich durch Webseiten“';
    document.getElementById('ibText').value = ''; laengeZeigen();
    document.getElementById('ibSpeichern').disabled = true;
    document.getElementById('ibSpeichern').textContent = 'Speichern';
    document.getElementById('ibHinweis').textContent = 'Strg + Enter speichert · Esc schließt';
    leisteAktualisieren(offen);
    document.getElementById('ibVerlauf').hidden = true; verlaufZeichnen();
    document.getElementById('ibWeg').classList.add('an');
    document.body.classList.add('ib-offen');
    if (window.ANIM) window.ANIM.blattAuf(quelleEl, document.querySelector('#ibWeg .ib'), document.getElementById('ibWeg'));
    setTimeout(() => document.getElementById('ibTitel').focus(), 30);
    if (window.ibBrollZeigen) window.ibBrollZeigen(null);
  }
  window.ibNeu = neu;

  function oeffnen(id, quelle){
    quelleEl = quelle || null;
    const i = (typeof IDEEN !== 'undefined' ? IDEEN : []).find(x => String(x.id) === String(id));
    if (!i) return;
    bauen();
    offen = { id: String(i.id), titel: String(i.titel || ''), text: String(i.text || ''), als_skript: !!i.als_skript, admin_freigabe: !!i.admin_freigabe, prio: i.prio || null, funnel: i.funnel || '', marke: i.marke || 'unklar', stufe: i.stufe || '' };
    offen.seite = seiteLaden(i);
    geaendert = false;
    document.getElementById('ibArt').textContent = art(i) + (i.admin_freigabe ? ' · 🛡️ Admin' : '') + (i.funnel ? ' · ' + String(i.funnel).toUpperCase() : '');
    document.getElementById('ibZeit').textContent = (i.geaendert || i.bearbeitet) ? 'zuletzt geändert ' + datum(i.geaendert || i.bearbeitet) : (i.zeit ? 'angelegt ' + datum(i.zeit) : '');
    document.getElementById('ibTitel').value = offen.titel;
    document.getElementById('ibTitel').placeholder = (typeof ideeTitel === 'function' ? ideeTitel(i) : '') || 'Titel';
    document.getElementById('ibText').value = offen.text; laengeZeigen();
    document.getElementById('ibSpeichern').disabled = true;
    document.getElementById('ibSpeichern').textContent = 'Speichern';
    document.getElementById('ibHinweis').textContent = 'Strg + Enter speichert · Esc schließt';
    leisteAktualisieren(offen);
    document.getElementById('ibVerlauf').hidden = true; verlaufZeichnen();
    document.getElementById('ibWeg').classList.add('an');
    document.body.classList.add('ib-offen');
    if (window.ANIM) window.ANIM.blattAuf(quelleEl, document.querySelector('#ibWeg .ib'), document.getElementById('ibWeg'));
    setTimeout(() => { const t = document.getElementById('ibText'); t.focus(); t.setSelectionRange(0, 0); t.scrollTop = 0; }, 30);
    if (window.ibBrollZeigen) window.ibBrollZeigen(offen.id, offen.titel || (typeof ideeTitel === 'function' ? ideeTitel(i) : ''));
  }

  function schliessen(){
    if (geaendert && !confirm('Änderungen verwerfen?')) return;
    const id = offen && offen.id; offen = null; geaendert = false;
    const w = document.getElementById('ibWeg');
    const fertig = () => { if (w) w.classList.remove('an'); document.body.classList.remove('ib-offen'); };
    const ziel = id ? document.querySelector('[data-idee="' + CSS.escape(id) + '"]') : null;
    if (window.ANIM && w) window.ANIM.blattZu(ziel, w.querySelector('.ib'), w, fertig); else fertig();
  }

  async function speichern(){
    if (!offen) return;
    const knopf = document.getElementById('ibSpeichern'), hinweis = document.getElementById('ibHinweis');
    const titel = document.getElementById('ibTitel').value.trim(), text = document.getElementById('ibText').value;
    knopf.disabled = true; knopf.textContent = 'Speichert …';
    try {
      if (offen.neu){
        if (!titel && !text.trim()) throw new Error('Schreib erst eine Überschrift oder einen Text.');
        const nid = String(Date.now());
        const eintrag = { id: nid, text, zeit: new Date().toISOString(), quelle: 'Vorschau' };
        if (titel) eintrag.titel = titel;
        if (offen.funnel) { eintrag.funnel = offen.funnel; eintrag.funnel_quelle = 'du'; }
        const m = (document.getElementById('ibKanal') && document.getElementById('ibKanal').value) || offen.marke;
        if (m && m !== 'unklar') eintrag.marke = m;
        seiteInIdee(eintrag);
        await ideenSchreiben(liste => liste.concat([eintrag]), nach => nach.some(x => String(x.id) === nid));
        offen = { id: nid, titel, text, als_skript: false, admin_freigabe: false, prio: null, funnel: offen.funnel || '', marke: m || 'unklar', seite: seiteJson() }; geaendert = false;
        document.getElementById('ibArt').textContent = art(eintrag) + (offen.funnel ? ' · ' + offen.funnel.toUpperCase() : '');
        leisteAktualisieren(offen);
        if (window.ibBrollZeigen) window.ibBrollZeigen(nid, titel);
        knopf.textContent = 'Gespeichert ✓'; hinweis.textContent = 'Gespeichert, steht jetzt bei deinen Ideen';
        if (typeof laden === 'function') laden();
        return true;
      }
      // frischer Stand, damit nichts Älteres zurückgeschrieben wird
      const id = offen.id;
      await ideenSchreiben(liste => {
        const ziel = liste.find(x => String(x.id) === id);
        if (!ziel) throw Object.assign(new Error('Diese Idee gibt es nicht mehr.'), {endgueltig:true});
        verlaufMerken(ziel, text, offen.ausImpuls ? 'Aus Impuls neu geholt' : offen.geholt ? 'Ältere Fassung zurückgeholt' : 'Von Hand im Ideenfenster');
        ziel.text = text;
        if (titel) ziel.titel = titel; else delete ziel.titel;
        seiteInIdee(ziel);
        ziel.geaendert = new Date().toISOString();
        return liste;
      }, nach => nach.some(x => String(x.id) === id && x.text === text));
      offen.text = text; offen.titel = titel; offen.seite = seiteJson(); offen.geholt = false; offen.ausImpuls = false; geaendert = false;
      knopf.textContent = 'Gespeichert ✓'; hinweis.textContent = 'Gespeichert';
      if (typeof laden === 'function') await laden();
      verlaufZeichnen();
      return true;
    } catch(err){
      knopf.disabled = false; knopf.textContent = 'Speichern';
      hinweis.textContent = String(err.message || err);
      return false;
    }
  }

  /* ---------- Löschen direkt an der Karte und Auswahl-Modus
     Speichert wie oben: frischer Stand, die Ideen weglassen, POST mit 'basis' = jüngste bekannte Idee (sonst käme
     eine gelöschte neueste Idee über die Zusammenführung zurück). Rückgängig hängt die gelöschten wieder an. */
  const gewaehlt = window.iaGewaehlt = new Set();
  let leiste = null, toast = null, toastUhr = null;

  /* 2026-12-07: Der Server konnte state.json kurz nicht ersetzen (WinError 5,
     ein anderes Programm hielt die Datei) und antwortete gar nicht (502). Deshalb bis zu fünfmal neu versuchen,
     jedes Mal mit frischem Stand, und danach nachlesen, ob es wirklich drin ist. */
  async function ideenSchreiben(aendern, pruefen){
    let fehler = null;
    for (let versuch = 0; versuch < 5; versuch++){
      if (versuch) await new Promise(ok => setTimeout(ok, 700 * versuch));
      try {
        const st = await (await fetch('/api/state', {cache:'no-store'})).json();
        const vorher = (st.ideen || []).filter(x => x && typeof x === 'object');
        const basis = Math.max(0, ...vorher.map(x => Number(x.id) || 0));
        const liste = aendern(vorher.map(x => Object.assign({}, x)));
        const r = await fetch('/api/ideen', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({ideen: liste, basis})});
        if (r.status >= 400 && r.status < 500) throw Object.assign(new Error('Der Server hat abgelehnt (' + r.status + ').'), {endgueltig:true});
        if (!r.ok) throw new Error('Der Server hat nicht gespeichert (' + r.status + ').');
        if (pruefen){
          const nach = (await (await fetch('/api/state', {cache:'no-store'})).json()).ideen || [];
          if (!pruefen(nach)) throw new Error('Der Server hat die Änderung nicht übernommen.');
        }
        return vorher;
      } catch(err){ fehler = err; if (err.endgueltig) break; }
    }
    throw new Error((fehler && fehler.message || 'Speichern ging nicht.') + ' Nichts geändert, bitte gleich nochmal.');
  }
  window.ideenSchreiben = ideenSchreiben;

  function melden(text, rueck, fehler){
    if (!toast){ toast = document.createElement('div'); toast.className = 'ia-toast'; toast.setAttribute('role','status'); document.body.appendChild(toast); }
    toast.innerHTML = '<span></span>' + (rueck ? '<button type="button">Rückgängig</button>' : '');
    toast.firstChild.textContent = text;
    if (rueck) toast.querySelector('button').onclick = () => { toast.classList.remove('an'); rueck(); };
    toast.classList.toggle('fehler', !!fehler); toast.classList.add('an'); clearTimeout(toastUhr);
    toastUhr = setTimeout(() => toast.classList.remove('an'), rueck || fehler ? 8000 : 3000);
  }

  async function loeschen(ids){
    ids = ids.map(String); if (!ids.length) return;
    // sofort aus der Ansicht nehmen, dann speichern
    // auch wenn kern.js zwischendurch neu zeichnet (alle 5 s), bleiben die Karten grau, bis gespeichert ist (Runde 3)
    const laeuft = window.iaLoeschtGerade = window.iaLoeschtGerade || new Set();
    ids.forEach(id => { laeuft.add(id); const k = document.querySelector('[data-idee="' + CSS.escape(id) + '"]'); if (k) k.classList.add('ia-weg'); });
    try {
      let weg = [];
      await ideenSchreiben(l => { weg = l.filter(x => ids.includes(String(x.id))); return l.filter(x => !ids.includes(String(x.id))); },
        nach => !nach.some(x => ids.includes(String(x.id))));
      ids.forEach(id => { gewaehlt.delete(id); laeuft.delete(id); });
      if (leiste) leisteZeichnen();   // Zähler „N ausgewählt“ sonst veraltet (Runde 3)
      if (typeof IDEEN !== 'undefined') IDEEN = IDEEN.filter(x => !ids.includes(String(x.id)));
      if (typeof route === 'function') route();
      melden(weg.length === 1 ? 'Idee gelöscht' : weg.length + ' Ideen gelöscht', async () => {
        try { await ideenSchreiben(l => { const da = new Set(l.map(x => String(x.id))); return l.concat(weg.filter(x => !da.has(String(x.id)))); });
          melden('Wiederhergestellt'); } catch(err){ melden(String(err.message || err)); }
        if (typeof laden === 'function') laden();
      });
      if (typeof laden === 'function') laden();
    } catch(err){
      ids.forEach(id => laeuft.delete(id));
      document.querySelectorAll('.ia-weg').forEach(k => { if (!laeuft.has(k.dataset.idee)) k.classList.remove('ia-weg'); });
      melden(String(err.message || err), null, true);
    }
  }

  function leisteZeichnen(){
    const an = document.body.classList.contains('ia-wahl');
    if (!leiste){ leiste = document.createElement('div'); leiste.className = 'ia-leiste'; document.body.appendChild(leiste);
      leiste.addEventListener('click', e => { const b = e.target.closest('[data-ia]'); if (b) aktion(b.dataset.ia, b); }); }
    leiste.innerHTML = `<b>${gewaehlt.size} ausgewählt</b><button data-ia="keine" ${gewaehlt.size?'':'disabled'}>Auswahl leeren</button>
      <button class="rot" data-ia="wahlLoeschen" ${gewaehlt.size?'':'disabled'}>Löschen</button><button data-ia="wahl">Fertig</button>`;
    leiste.classList.toggle('an', an);
    document.querySelectorAll('[data-idee]').forEach(k => k.classList.toggle('gewaehlt', gewaehlt.has(k.dataset.idee)));
    document.querySelectorAll('[data-ia="wahl"]').forEach(b => { if (!leiste.contains(b)) b.textContent = an ? 'Fertig' : 'Auswählen'; });
  }

  function aktion(was, el){
    if (was === 'loeschen'){ const k = el.closest('[data-idee]'); if (k) loeschen([k.dataset.idee]); return; }
    if (was === 'wahl'){ const an = document.body.classList.toggle('ia-wahl'); if (!an) gewaehlt.clear(); leisteZeichnen(); return; }
    if (was === 'keine'){ gewaehlt.clear(); leisteZeichnen(); return; }
    if (was === 'alle'){ const ks = [...el.closest('.knoten').querySelectorAll('[data-idee]')].map(k => k.dataset.idee);
      document.body.classList.add('ia-wahl');
      const schonAlle = ks.every(id => gewaehlt.has(id)); ks.forEach(id => schonAlle ? gewaehlt.delete(id) : gewaehlt.add(id)); leisteZeichnen(); return; }
    if (was === 'wahlLoeschen'){ loeschen([...gewaehlt]); return; }
  }

  document.addEventListener('click', e => {
    const n = e.target.closest('[data-ib-neu]');
    if (n){ e.preventDefault(); e.stopPropagation(); neu(n); return; }
    const b = e.target.closest('[data-ia]');
    if (b && !(leiste && leiste.contains(b))){ e.preventDefault(); e.stopPropagation(); aktion(b.dataset.ia, b); return; }
    const k = e.target.closest('[data-idee]');
    if (!k || e.target.closest('a,button')) return;
    if (document.body.classList.contains('ia-wahl')){ const id = k.dataset.idee; gewaehlt.has(id) ? gewaehlt.delete(id) : gewaehlt.add(id); leisteZeichnen(); return; }
    // Entwurf-Karten öffnen die Werkstatt (2026-12-12); das Ideenfenster bleibt über den Knopf dort erreichbar
    const ki = (typeof IDEEN !== 'undefined' ? IDEEN : []).find(x => String(x.id) === String(k.dataset.idee));
    if (ki && art(ki) === 'Entwurf' && window.ewOeffnen && k.closest('.knoten')) { window.ewOeffnen(k.dataset.idee); return; }
    oeffnen(k.dataset.idee, k);
  }, true);
  // Auswahl-Modus und unverändertes Ideen-Fenster schließen, wenn man den Bereich wechselt
  window.addEventListener('hashchange', () => {
    if (offen && !geaendert) schliessen();
    if (document.body.classList.contains('ia-wahl') && location.hash !== '#ideen'){ document.body.classList.remove('ia-wahl'); gewaehlt.clear(); leisteZeichnen(); }
  });
  // 2026-12-12 (Überschrift verschwand beim Neuladen): Seite verlassen mit Ungespeichertem → der Browser fragt nach
  window.addEventListener('beforeunload', ev => { if (offen && geaendert) { ev.preventDefault(); ev.returnValue = ''; } });
  window.ibBeschaeftigt = () => !!offen || !!(window.ewBeschaeftigt && window.ewBeschaeftigt());
  window.ibOeffnen = oeffnen;
})();
