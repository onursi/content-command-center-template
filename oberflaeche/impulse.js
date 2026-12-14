// =====================================================================================================
// Impulse: die Stufe vor der Idee.
// Kette: Impuls → Idee → Entwurf → Skript → Roh → Schnitt → Bereit → Live.
// Ein Impuls ist eine Themen-Mappe. Darin: Gedankenwolken (kurze Notizen), Links, Video-Links. Wolken und Links
// lassen sich zu Gruppen bündeln (ziehen oder Auswahl „Gruppe“). Aus einer Gruppe oder dem ganzen Impuls entsteht
// mit „Idee daraus“ eine Idee.
// Lesen/Schreiben über /api/impulse (nvHole/nvSchick aus bereiche.js). Wird vor kern.js geladen.
// =====================================================================================================
const IMP = { daten: null, offen: null, stand: null, neueGruppe: false, aeltere: false, auf: new Set(), edit: null };
const impOhne = '';                                  // Name der Gruppe „ohne Gruppe“
const impDomain = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (_) { return ''; } };
const impUrl = t => { const m = String(t || '').trim().match(/^(https?:\/\/\S+)\s*([\s\S]*)$/i); return m ? { url: m[1], text: m[2].trim() } : null; };
const impZeit = z => { const s = String(z || ''); if (!s) return ''; const d = new Date(s); return isNaN(d) ? s.slice(0, 10) : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }); };
// Überschriften: erste Zeile einer Wolke = Titel, der Rest = Text.
// Ist die erste Zeile lang, wird ihr erster Satz der Titel; ist auch der zu lang, eine gekürzte Vorschau (Text bleibt ganz).
function impTeile(text) {
  const t = String(text || '').trim(); if (!t) return { titel: '', rest: '' };
  const i = t.indexOf('\n'), z1 = (i < 0 ? t : t.slice(0, i)).trim(), danach = i < 0 ? '' : t.slice(i + 1).trim();
  if (z1.length <= 90) return { titel: z1, rest: danach };
  const satz = z1.match(/^.{12,140}?[.!?](?=\s|$)/);
  if (satz) return { titel: satz[0].trim(), rest: (z1.slice(satz[0].length).trim() + (danach ? '\n\n' + danach : '')).trim() };
  const kurz = z1.slice(0, 80).replace(/\s+\S*$/, '');
  return { titel: kurz + ' …', rest: t };
}
const impKurzTitel = e => e.art === 'notiz' ? impTeile(e.text).titel
  : String(e.titel || (e.account ? '@' + e.account : '') || impDomain(e.url) || e.url || '').slice(0, 90);
const impEintraege = n => `${n} ${n === 1 ? 'Eintrag' : 'Einträge'}`;
const impVorschau = (liste, n) => { const l = [...(liste || [])].sort((a, b) => String(b.zeit || '').localeCompare(String(a.zeit || ''))).slice(0, n).map(impKurzTitel).filter(Boolean);
  return l.length ? `<ul class="imp-kachel-vorschau">${l.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : ''; };
const impAkt = () => IMP.daten && IMP.offen && IMP.offen !== 'unsortiert' ? IMP.daten.impulse.find(x => x.id === IMP.offen) : null;
const impLaeuft = art => { const l = ((IMP.daten || {}).laeufe || {})[art] || {}; return l.laeuft ? String(l.zusatz || '').replace('Impuls-ID: ', '') : null; };

async function impLaden(cmd) {
  try { IMP.daten = await nvHole('impulse' + (IMP.aeltere ? '?aeltere=1' : '')); IMP.stand = IMP.daten.stand; }
  catch (e) { if (nvNoch(cmd)) nvEl.innerHTML = nvLeer('PC nicht erreichbar.'); return; }
  if (!nvNoch(cmd)) return;
  if (!nvBeschaeftigt()) impZeichnen();
  impWache(cmd);
}
// Alle 5 s nur die winzige Versionsabfrage; neu laden nur, wenn sich Impulse oder Inspiration geändert haben
function impWache(cmd) {
  nvNachfrage(cmd, 5000, async () => {
    try { const v = await nvHole('version'); if (v.impulse && v.impulse !== IMP.stand && !nvBeschaeftigt() && !IMP.edit) return impLaden(cmd); } catch (_) {}
    impWache(cmd);
  });
}
async function impSchick(daten, ok) {
  try { const d = await nvSchick('impulse', daten); if (ok) ok(d); await impLaden(nvAkt); return d; }
  catch (e) { alert(e.message); }
}

// ---------------------------------------------------------------- Karten
const impEditor = e => `<div class="imp-editor">
      <textarea id="impEditFeld" data-imp-editfeld="${esc(e.id)}" rows="${Math.min(14, Math.max(4, String(e.text || '').split('\n').length + 2))}" placeholder="${e.art === 'notiz' ? 'Erste Zeile = Überschrift' : 'Dein Gedanke zu diesem Link'}">${esc(e.text || '')}</textarea>
      <div class="imp-editor-knoepfe"><button class="vb-mini leise" data-imp="edit_ab">Abbrechen</button><button class="vb-primaer" data-imp="edit_ok" data-id="${esc(e.id)}" data-art="${esc(e.art)}">Speichern</button></div></div>`;
function impKarte(e, imp) {
  const gruppen = imp ? (imp.gruppen || []) : [];
  const gruppeWahl = imp ? `<select class="imp-gwahl" data-imp-gwahl="${esc(e.id)}" data-art="${esc(e.art)}" title="In Gruppe">
      <option value="">ohne Gruppe</option>${gruppen.map(g => `<option ${g === (e.gruppe || '') ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select>` : '';
  const impulsWahl = !imp ? `<select class="imp-gwahl" data-imp-iwahl="${esc(e.id)}" data-art="${esc(e.art)}" title="In welchen Impuls?">
      <option value="">In Impuls …</option>${IMP.daten.impulse.filter(x => !x.archiviert).map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join('')}</select>` : '';
  const agent = e.von === 'agent' ? '<span class="imp-etikett agent">vom Agenten</span>' : '';
  const idee = e.idee_id ? '<span class="imp-etikett">in einer Idee</span>' : '';
  const stift = `<button class="vb-mini leise" data-imp-edit="${esc(e.id)}" title="Bearbeiten">✎ Bearbeiten</button>`;
  const weg = `<button class="vb-mini leise" data-imp="weg" data-id="${esc(e.id)}" data-art="${esc(e.art)}" title="Ausblenden">Weg</button>`;
  const fuss = `<div class="imp-fuss">${gruppeWahl}${impulsWahl}${IMP.edit === e.id ? '' : stift}${weg}</div>`;
  const zieh = imp ? ` draggable="true" data-imp-zieh="${esc(e.id)}" data-art="${esc(e.art)}"` : '';
  if (e.art === 'notiz') {
    const { titel, rest } = impTeile(e.text), lang = rest.length > 260 || rest.split('\n').length > 6, offen = IMP.auf.has(e.id);
    if (IMP.edit === e.id) return `<article class="imp-karte imp-wolke bearbeiten">${impEditor(e)}<div class="imp-meta">${agent}${idee}<span>${impZeit(e.zeit)}</span></div>${fuss}</article>`;
    return `<article class="imp-karte imp-wolke"${zieh}>
      <b class="imp-wolke-titel" data-imp-edit="${esc(e.id)}" title="Antippen zum Bearbeiten">${esc(titel)}</b>
      ${rest ? `<div class="imp-wolke-text${lang && !offen ? ' zu' : ''}" data-imp-edit="${esc(e.id)}" title="Antippen zum Bearbeiten">${esc(rest)}</div>` : ''}
      ${lang ? `<button class="imp-mehr" data-imp-mehr="${esc(e.id)}">${offen ? 'weniger ▴' : 'ganz lesen ▾'}</button>` : ''}
      <div class="imp-meta">${agent}${idee}<span>${impZeit(e.zeit)}</span></div>${fuss}</article>`;
  }
  if (e.art === 'video') return `<article class="imp-karte imp-video"${zieh}>
      <a class="imp-bild" href="${esc(nvLink(e.url))}" target="_blank" rel="noopener">${e.bild ? `<img src="/${esc(e.bild)}" alt="" loading="lazy">` : `<span>${esc(nvPf[e.plattform] || 'Video')}</span>`}</a>
      <div class="imp-rumpf"><div class="imp-kopf"><span class="nv-pf ${esc(e.plattform)}">${esc(nvPf[e.plattform] || 'Video')}</span><b>${e.account ? '@' + esc(e.account) : ''}</b></div>
      <p class="imp-titel">${esc(String(e.titel || e.url).slice(0, 160))}</p>
      <div class="imp-meta">${agent}${idee}${e.analyse ? '<span class="imp-etikett">ausgewertet</span>' : ''}${e.aufrufe != null ? `<span>${nvZ(e.aufrufe)} Aufrufe</span>` : ''}</div>${fuss}</div></article>`;
  return `<article class="imp-karte imp-link"${zieh}>
      <div class="imp-rumpf"><div class="imp-kopf"><span class="imp-domain">${esc(impDomain(e.url))}</span></div>
      <a class="imp-titel" href="${esc(nvLink(e.url))}" target="_blank" rel="noopener">${esc(e.titel || e.url)} ↗</a>
      ${IMP.edit === e.id ? impEditor(e) : e.text ? `<p class="imp-notiz" data-imp-edit="${esc(e.id)}" title="Antippen zum Bearbeiten">${esc(e.text)}</p>` : `<button class="imp-notiz-plus" data-imp-edit="${esc(e.id)}">+ Gedanke dazu</button>`}
      <div class="imp-meta">${agent}${idee}<span>${impZeit(e.zeit)}</span></div>${fuss}</div></article>`;
}

// ---------------------------------------------------------------- Übersicht
function impUebersicht() {
  const d = IMP.daten, aktiv = d.impulse.filter(x => !x.archiviert), archiv = d.impulse.filter(x => x.archiviert);
  const kachel = x => `<button class="imp-kachel vb-karte" data-imp-auf="${esc(x.id)}">
      <b>${esc(x.name)}</b>${x.beschreibung ? `<small>${esc(x.beschreibung)}</small>` : ''}${impVorschau(x.eintraege, 2)}
      <span class="imp-kachel-zahl">${impEintraege(x.eintraege.length)}${(x.gruppen || []).length ? ' · ' + x.gruppen.length + (x.gruppen.length === 1 ? ' Gruppe' : ' Gruppen') : ''}${x.rat ? ' · Rat da' : ''}</span>
      <span class="imp-kachel-zeit">${impZeit(x.geaendert)}</span></button>`;
  return `<div class="imp-kette">Impuls <i>→</i> Idee <i>→</i> Entwurf <i>→</i> Skript <i>→</i> Roh <i>→</i> Schnitt <i>→</i> Bereit <i>→</i> Live</div>
    <div class="vb-karte nv-eingabe"><input id="impNeuName" maxlength="80" placeholder="Neuer Impuls, z. B. Lokale KI oder Kameravergleich" autocomplete="off">
      <button class="vb-primaer" data-imp="neu">+ Neuer Impuls</button></div>
    <div class="imp-kacheln">
      <button class="imp-kachel vb-karte imp-unsortiert" data-imp-auf="unsortiert"><b>Unsortiert</b><small>Was noch keinem Impuls zugeordnet ist.</small>${impVorschau(d.unsortiert, 3)}
        <span class="imp-kachel-zahl">${impEintraege(d.unsortiert.length)}</span></button>
      ${aktiv.map(kachel).join('')}
    </div>
    ${aktiv.length ? '' : nvLeer('Noch kein Impuls. Leg oben einen an und wirf Links und Gedanken hinein.')}
    ${archiv.length ? `<details class="imp-archiv"><summary>Archiv (${archiv.length})</summary><div class="imp-kacheln">${archiv.map(kachel).join('')}</div></details>` : ''}`;
}

// ---------------------------------------------------------------- Ein Impuls
function impGruppeHtml(imp, name, eintraege) {
  const titel = name === impOhne ? 'Ohne Gruppe' : name;
  const knoepfe = name === impOhne ? '' : `<button class="vb-mini leise" data-imp="gruppe_umbenennen" data-gruppe="${esc(name)}" title="Umbenennen">✎</button>`;
  const idee = eintraege.length ? `<button class="vb-mini" data-imp="idee" data-gruppe="${esc(name)}">Idee daraus</button>` : '';
  return `<section class="imp-gruppe${name === impOhne ? ' ohne' : ''}" data-imp-ziel="${esc(name)}">
      <header><b>${esc(titel)}</b><span class="nv-n">${eintraege.length}</span>${knoepfe}<span class="imp-platz"></span>${idee}</header>
      <div class="imp-gruppe-inhalt">${eintraege.map(e => impKarte(e, imp)).join('') || '<p class="imp-leer">Hierher ziehen.</p>'}</div></section>`;
}
function impMappe(imp) {
  const rat = impLaeuft('rat'), rech = impLaeuft('recherche');
  const gruppen = [...(imp.gruppen || [])];
  imp.eintraege.forEach(e => { if (e.gruppe && !gruppen.includes(e.gruppe)) gruppen.push(e.gruppe); });
  const je = g => imp.eintraege.filter(e => (e.gruppe || impOhne) === g);
  return `<div class="imp-zurueck"><button class="vb-mini" data-imp="zu">← Alle Impulse</button>${imp.archiviert ? '<span class="imp-etikett">archiviert</span>' : ''}</div>
    <div class="vb-karte imp-kopfkarte">
      <input class="imp-name" data-imp-feld="name" value="${esc(imp.name)}" maxlength="80" aria-label="Name des Impulses">
      <input class="imp-beschr" data-imp-feld="beschreibung" value="${esc(imp.beschreibung || '')}" maxlength="500" placeholder="Ein Satz, worum es geht (optional)">
      <div class="imp-aktionen">
        <button class="vb-primaer" data-imp="idee" ${imp.eintraege.length ? '' : 'disabled'}>Idee aus dem ganzen Impuls</button>
        <span class="imp-platz"></span>
        <button class="vb-mini leise" data-imp="archiv">${imp.archiviert ? 'Zurückholen' : 'Archivieren'}</button>
      </div>
      ${imp.rat ? `<details class="imp-rat" open><summary>Rat vom Agenten · ${impZeit(imp.rat.zeit)}</summary><pre>${esc(imp.rat.text)}</pre></details>` : ''}
    </div>
    <div class="vb-karte imp-einwurf">
      <textarea id="impEinwurf" rows="2" placeholder="Gedanke oder Link einwerfen … erste Zeile wird die Überschrift (Strg + Enter)"></textarea>
      <select id="impEinwurfGruppe" title="In Gruppe"><option value="">ohne Gruppe</option>${gruppen.map(g => `<option>${esc(g)}</option>`).join('')}</select>
      <button class="vb-primaer" data-imp="einwerfen">Rein</button>
    </div>
    <div class="imp-gruppen">
      ${impGruppeHtml(imp, impOhne, je(impOhne))}
      ${gruppen.map(g => impGruppeHtml(imp, g, je(g))).join('')}
      <section class="imp-gruppe imp-gruppe-neu">${IMP.neueGruppe
        ? `<div class="imp-gneu"><input id="impGruppeName" maxlength="60" placeholder="Name der Gruppe"><button class="vb-primaer" data-imp="gruppe_neu">Anlegen</button><button class="vb-mini leise" data-imp="gruppe_abbruch">Abbrechen</button></div>`
        : `<button class="imp-gneu-knopf" data-imp="gruppe_auf">+ Neue Gruppe</button>`}</section>
    </div>`;
}
function impUnsortiert() {
  const d = IMP.daten;
  return `<div class="imp-zurueck"><button class="vb-mini" data-imp="zu">← Alle Impulse</button></div>
    <div class="titel imp-untertitel"><div><h3>Unsortiert</h3><p>Ordne jeden Eintrag unten einem Impuls zu.</p></div></div>
    <div class="vb-karte imp-einwurf">
      <textarea id="impEinwurf" rows="2" placeholder="Gedanke oder Link einwerfen … erste Zeile wird die Überschrift (Strg + Enter)"></textarea>
      <button class="vb-primaer" data-imp="einwerfen">Rein</button>
    </div>
    <div class="imp-liste">${d.unsortiert.map(e => impKarte(e, null)).join('') || nvLeer('Alles einsortiert.')}</div>
    ${d.aeltere ? `<p class="nv-fuss"><button class="vb-mini" data-imp="aeltere">${d.aeltere} ältere Links aus der Inspiration zeigen</button></p>` : ''}`;
}
function impZeichnen() {
  if (!IMP.daten) return;
  const imp = impAkt();
  if (IMP.offen && IMP.offen !== 'unsortiert' && !imp) IMP.offen = null;
  nvEl.innerHTML = `<div class="imp">${IMP.offen === 'unsortiert' ? impUnsortiert() : imp ? impMappe(imp) : impUebersicht()}</div>`;
}

// ---------------------------------------------------------------- Bedienung
function impEintragAendern(id, art, felder) { return impSchick({ was: 'eintrag_aendern', id, art, ...felder }); }
function impWachsen(f) { f.style.height = 'auto'; f.style.height = Math.min(f.scrollHeight + 4, Math.round(window.innerHeight * 0.6)) + 'px'; }
document.addEventListener('input', ev => { if (ev.target.id === 'impEditFeld') impWachsen(ev.target); });
async function impEditSpeichern(id, art) {
  const f = document.getElementById('impEditFeld'); if (!f) { IMP.edit = null; return impZeichnen(); }
  const imp = impAkt(), e = (imp ? imp.eintraege : IMP.daten.unsortiert).find(x => x.id === id);
  const neu = f.value;
  if (!e || neu.trim() === (e.text || '').trim()) { IMP.edit = null; return impZeichnen(); }
  if (art === 'notiz' && !neu.trim()) { if (!confirm('Leere Wolke ausblenden? Sie bleibt gespeichert.')) return; IMP.edit = null; return impEintragAendern(id, art, { weg: true }); }
  IMP.edit = null;
  return impEintragAendern(id, art, { text: neu });
}
async function impEinwerfen() {
  const feld = document.getElementById('impEinwurf'); if (!feld) return;
  const roh = feld.value.trim(); if (!roh) return feld.focus();
  const g = (document.getElementById('impEinwurfGruppe') || {}).value || '';
  const imp = impAkt(), u = impUrl(roh);
  const daten = { was: 'eintrag_neu', impuls_id: imp ? imp.id : null, gruppe: g, ...(u ? { url: u.url, text: u.text } : { text: roh }) };
  feld.value = '';
  await impSchick(daten);
  const neu = document.getElementById('impEinwurf'); if (neu) neu.focus();
}
document.addEventListener('click', async ev => {
  if (!ev.target.closest('.imp')) return;
  const auf = ev.target.closest('[data-imp-auf]');
  if (auf) { IMP.edit = null; IMP.offen = auf.dataset.impAuf; IMP.neueGruppe = false; impZeichnen(); window.scrollTo(0, 0); return; }
  const mehr = ev.target.closest('[data-imp-mehr]');
  if (mehr) { const id = mehr.dataset.impMehr; IMP.auf.has(id) ? IMP.auf.delete(id) : IMP.auf.add(id); impZeichnen(); return; }
  if (ev.target.closest('.imp-editor textarea')) return;
  const ed = ev.target.closest('[data-imp-edit]');
  if (ed) {
    if (window.getSelection && String(window.getSelection()).length) return; // markiert nur Text
    IMP.edit = ed.dataset.impEdit; impZeichnen();
    const f = document.getElementById('impEditFeld'); if (f) { impWachsen(f); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }
    return;
  }
  const k = ev.target.closest('[data-imp]'); if (!k) return;
  const was = k.dataset.imp, imp = impAkt();
  if (was === 'zu') { IMP.edit = null; IMP.offen = null; IMP.neueGruppe = false; impZeichnen(); return; }
  if (was === 'neu') {
    const f = document.getElementById('impNeuName'), name = f.value.trim(); if (!name) return f.focus();
    await impSchick({ was: 'impuls_neu', name }, d => { IMP.offen = d.id; });
    return;
  }
  if (was === 'einwerfen') return impEinwerfen();
  if (was === 'edit_ab') { IMP.edit = null; impZeichnen(); return; }
  if (was === 'edit_ok') return impEditSpeichern(k.dataset.id, k.dataset.art);
  if (was === 'aeltere') { IMP.aeltere = true; return impLaden(nvAkt); }
  if (was === 'weg') {
    if (!confirm('Diesen Eintrag ausblenden? Er bleibt gespeichert.')) return;
    return impEintragAendern(k.dataset.id, k.dataset.art, { weg: true });
  }
  if (!imp) return;
  if (was === 'gruppe_auf') { IMP.neueGruppe = true; impZeichnen(); const f = document.getElementById('impGruppeName'); if (f) f.focus(); return; }
  if (was === 'gruppe_abbruch') { IMP.neueGruppe = false; impZeichnen(); return; }
  if (was === 'gruppe_neu') {
    const f = document.getElementById('impGruppeName'), name = f.value.trim(); if (!name) return f.focus();
    IMP.neueGruppe = false;
    return impSchick({ was: 'impuls_aendern', impuls_id: imp.id, gruppen: [...(imp.gruppen || []), name] });
  }
  if (was === 'gruppe_umbenennen') {
    const alt = k.dataset.gruppe, neu = prompt('Neuer Name der Gruppe (leer = Gruppe auflösen, die Einträge bleiben):', alt);
    if (neu === null || neu.trim() === alt) return;
    return impSchick({ was: 'impuls_aendern', impuls_id: imp.id, gruppe_umbenennen: { alt, neu: neu.trim() } });
  }
  if (was === 'archiv') {
    if (!imp.archiviert && !confirm(`„${imp.name}“ archivieren? Alles darin bleibt erhalten und lässt sich zurückholen.`)) return;
    return impSchick({ was: 'impuls_aendern', impuls_id: imp.id, archiviert: !imp.archiviert }, () => { if (!imp.archiviert) IMP.offen = null; });
  }
  if (was === 'idee') {
    const g = k.dataset.gruppe, ganze = g === undefined;
    const vor = imp.name + (!ganze && g ? ' – ' + g : '');
    const titel = prompt(`Idee aus ${ganze ? 'dem ganzen Impuls' : g ? 'der Gruppe „' + g + '“' : 'den Einträgen ohne Gruppe'}. Titel der Idee:`, vor);
    if (titel === null) return;
    const daten = { was: 'idee_daraus', impuls_id: imp.id, titel: titel.trim() || vor, ...(konto && konto !== 'alle' ? { marke: konto } : {}) };
    if (!ganze) daten.gruppe = g;
    return impSchick(daten, d => alert(`Idee „${d.titel}“ liegt jetzt unter Ideen → Idee. Die Gedanken stehen als Text drin, die Links als Quellen.`));
  }
  if (was === 'rat' || was === 'recherche') {
    const frage = was === 'rat'
      ? 'Ein Agent liest alles in diesem Impuls und schreibt dir, was drinsteckt und welche Blickwinkel tragen. Das läuft über dein Claude-Kontingent (einige Minuten). Starten?'
      : 'Ein Agent sucht im Netz nach Neuem zu diesem Impuls und legt bis zu 8 Funde hier ab, markiert „vom Agenten“. Das läuft über dein Claude-Kontingent (bis zu 20 Minuten). Starten?';
    if (!confirm(frage)) return;
    return impSchick({ was: was === 'rat' ? 'rat_start' : 'recherche_start', impuls_id: imp.id });
  }
});
document.addEventListener('change', ev => {
  if (!ev.target.closest('.imp')) return;
  const gw = ev.target.closest('[data-imp-gwahl]');
  if (gw) return impEintragAendern(gw.dataset.impGwahl, gw.dataset.art, { gruppe: gw.value });
  const iw = ev.target.closest('[data-imp-iwahl]');
  if (iw && iw.value) return impEintragAendern(iw.dataset.impIwahl, iw.dataset.art, { impuls_id: iw.value });
  const f = ev.target.closest('[data-imp-feld]'), imp = impAkt();
  if (f && imp) {
    const w = f.value.trim();
    if (f.dataset.impFeld === 'name' && !w) { f.value = imp.name; return; }
    if (w !== (imp[f.dataset.impFeld] || '')) impSchick({ was: 'impuls_aendern', impuls_id: imp.id, [f.dataset.impFeld]: w });
  }
});
document.addEventListener('keydown', ev => {
  if (ev.target.id === 'impEditFeld') {
    if (ev.key === 'Escape') { ev.preventDefault(); IMP.edit = null; impZeichnen(); return; }
    if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); const b = document.querySelector('[data-imp="edit_ok"]'); if (b) impEditSpeichern(b.dataset.id, b.dataset.art); return; }
  }
  if (ev.target.id === 'impEinwurf' && ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey)) { ev.preventDefault(); impEinwerfen(); }
  if (ev.target.id === 'impNeuName' && ev.key === 'Enter') { ev.preventDefault(); document.querySelector('[data-imp="neu"]').click(); }
  if (ev.target.id === 'impGruppeName' && ev.key === 'Enter') { ev.preventDefault(); document.querySelector('[data-imp="gruppe_neu"]').click(); }
  if (ev.target.matches && ev.target.matches('[data-imp-feld]') && ev.key === 'Enter') { ev.preventDefault(); ev.target.blur(); }
});
// Ziehen zwischen Gruppen (Maus). Am Handy: Auswahl „Gruppe“ an jeder Karte.
let impGezogen = null;
document.addEventListener('dragstart', ev => {
  const z = ev.target.closest && ev.target.closest('[data-imp-zieh]'); if (!z) return;
  impGezogen = { id: z.dataset.impZieh, art: z.dataset.art }; ev.dataTransfer.effectAllowed = 'move';
  try { ev.dataTransfer.setData('text/plain', impGezogen.id); } catch (_) {}
  z.classList.add('zieht');
});
document.addEventListener('dragend', ev => { const z = ev.target.closest && ev.target.closest('[data-imp-zieh]'); if (z) z.classList.remove('zieht'); document.querySelectorAll('.imp-gruppe.drueber').forEach(x => x.classList.remove('drueber')); });
document.addEventListener('dragover', ev => {
  const g = impGezogen && ev.target.closest && ev.target.closest('[data-imp-ziel]'); if (!g) return;
  ev.preventDefault(); document.querySelectorAll('.imp-gruppe.drueber').forEach(x => x !== g && x.classList.remove('drueber')); g.classList.add('drueber');
});
document.addEventListener('drop', ev => {
  const g = impGezogen && ev.target.closest && ev.target.closest('[data-imp-ziel]'); if (!g) return;
  ev.preventDefault(); g.classList.remove('drueber');
  const imp = impAkt(), e = imp && imp.eintraege.find(x => x.id === impGezogen.id), ziel = g.dataset.impZiel;
  const z = impGezogen; impGezogen = null;
  if (!e || (e.gruppe || impOhne) === ziel) return;
  impEintragAendern(z.id, z.art, { gruppe: ziel });
});

NV.impulseOeffnen = { zeigen(el) { el.innerHTML = nvLeer('Lädt …'); impLaden(nvAkt); } };
