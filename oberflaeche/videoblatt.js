/* Video-Blatt: eigene, ganzseitige Ansicht unter #video=<id>. Ansehen, Freigabe, Korrektur, Planen und Posten, Cover,
   Idee verknüpfen, Kanal, Texte (lesen, kopieren, bearbeiten). Schreibt über /api/item (set), /api/marke, /api/bild
   und /api/idee_verknuepfen. Wird vor kern.js geladen; die Namen aus kern.js (VIDEOS, KONTEN, esc, laden, flaeche …)
   gelten beim Aufruf. */
const VB_STUFEN = [['aufgenommen','Roh'],['schnitt','Im Schnitt'],['bereit','Bereit'],['live','Live']];
const VB_PF = [['tiktok','TikTok'],['youtube','YouTube'],['instagram','Instagram']];
const VB_IG = 'Instagram-Caption';
const VB_FREIGABE = { rohschnitt_bereit:'Roh-Schnitt und Storyboard', video_bereit:'fertiges Video', plan_bereit:'Schnitt-Plan', schnitt_pruefen:'Schnitt-Vorschlag (Maske 1)', storyboard_bereit:'Storyboard (Maske 2)', bereit_fuer_abnahme:'fertiges Video zur Abnahme' };
const VB_AUTO = { hochladen:'Wird hochgeladen', wartet:'Wartet auf den Schnitt-Agenten', in_arbeit:'Agent schneidet gerade',
  schnitt_pruefen:'Schnitt-Vorschlag wartet auf dich', rohschnitt_rechnet:'Roh-Schnitt wird gerechnet', storyboard_bereit:'Storyboard wartet auf dich', auswahl_da:'Roh-Schnitt aus deiner Auswahl',
  rohschnitt_bereit:'Roh-Schnitt wartet auf deine Freigabe', rohschnitt_ok:'Agent baut das fertige Video', korrektur:'Agent setzt deine Korrektur um',
  video_bereit:'Wartet auf deine Freigabe', korrektur_video:'Agent setzt deine Korrektur um', plan_bereit:'Schnitt-Plan wartet auf dich',
  bereit_fuer_abnahme:'Fertiges Video wartet auf deine Abnahme', bereit_fuer_upload:'Bereit zum Einplanen', fertig:'Schnitt abgeschlossen', fehler:'Schnitt-Agent kommt nicht weiter' };

/* ---------- Schnitt-Fortschritt ---------- */
const SF_SCHRITTE = ['Transkript', 'Rohschnitt', 'Schnitt & Grafiken', 'Rendern & Prüfen', 'Freigabe'];
const SF_LAEUFT_STAT = new Set(['hochladen', 'in_arbeit', 'rohschnitt_rechnet']);
const SF_WARTET_AGENT = new Set(['wartet', 'rohschnitt_ok', 'korrektur', 'korrektur_video', 'auswahl_da']);
const SF_WARTET_DU = new Set(['rohschnitt_bereit', 'video_bereit', 'plan_bereit', 'schnitt_pruefen', 'storyboard_bereit', 'bereit_fuer_abnahme']);
function sfLaufzeit(iso){
  if (!iso) return '';
  const t = new Date(iso).getTime(); if (isNaN(t)) return '';
  const min = Math.max(0, Math.round((Date.now() - t) / 60000));
  if (min < 1) return 'gerade gestartet';
  if (min < 60) return `seit ${min} Min.`;
  const h = Math.floor(min / 60), r = min % 60;
  return r ? `seit ${h} Std. ${r} Min.` : `seit ${h} Std.`;
}
function sfMinuten(iso){
  if (!iso) return 0;
  const t = new Date(iso).getTime(); return isNaN(t) ? 0 : Math.max(0, Math.round((Date.now() - t) / 60000));
}
function sfAgentName(a){
  const n = String((a && a.schnitt_agent) || '').toLowerCase();
  if (n === 'claude') return 'Claude';
  return '';
}
function sfInfo(v){
  const a = (v && v.auto) || {}, st = a.status || '', schritt = String(a.schritt || '').trim();
  const verlauf = Array.isArray(a.verlauf) ? a.verlauf : [];
  const letzter = verlauf.length ? verlauf[verlauf.length - 1] : null;
  const letzterText = letzter ? String(letzter.agent || letzter.du || '').trim() : '';
  const laeuft = SF_LAEUFT_STAT.has(st);
  const agentWartet = SF_WARTET_AGENT.has(st);
  const duWartet = SF_WARTET_DU.has(st) && v.stage !== 'live';
  const fehler = st === 'fehler';
  const aktiv = v.stage !== 'live' && (v.stage === 'schnitt' || laeuft || agentWartet || duWartet || fehler);
  // Schritt 1..5 bestimmen: zuerst explizites "N/5" in auto.schritt, dann Schlüsselwörter, dann Status
  let nr = 1;
  const mNum = schritt.match(/\b([1-5])\s*\/\s*5\b/);
  if (mNum) nr = Number(mNum[1]);
  else if (schritt) {
    const sl = schritt.toLowerCase();
    if (/vorleg|freigabe|fertig/.test(sl)) nr = 5;
    else if (/render|export|wächter|waechter|prüf|pruef|thumbnail|cover|final/.test(sl)) nr = 4;
    else if (/grafik|b-roll|broll|effekt|klang|sound|musik|schnitt|korrektur|untertitel|zoom|bau/.test(sl)) nr = 3;
    else if (/rohschnitt|roh-schnitt|storyboard|maske|auswahl|anlauf/.test(sl)) nr = 2;
    else nr = 1;
  } else if (st === 'fertig' || st === 'bereit_fuer_upload' || st === 'video_bereit' || st === 'bereit_fuer_abnahme' || v.stage === 'bereit') nr = 5;
  else if (st === 'rohschnitt_ok' || st === 'korrektur_video' || st === 'in_arbeit') nr = 3;
  else if (st === 'rohschnitt_rechnet' || st === 'schnitt_pruefen' || st === 'rohschnitt_bereit' || st === 'storyboard_bereit' || st === 'auswahl_da' || st === 'korrektur') nr = 2;
  else nr = 1;
  // Fein-Fortschritt innerhalb des Schritts (z. B. "(2 von 4)" oder "60 %")
  const basisP = [0, 14, 36, 60, 82, 100][nr] || 14;
  let prozent = basisP;
  if (nr < 5 && schritt) {
    const mVon = schritt.match(/(\d+)\s*(?:von|\/)\s*(\d+)/i);
    const mPz = schritt.match(/(\d{1,3})\s*%/);
    const spanne = ([0, 14, 36, 60, 82, 100][nr + 1] - basisP) * 0.75;
    if (mPz && Number(mPz[1]) <= 100) prozent = Math.round(basisP + spanne * (Number(mPz[1]) / 100));
    else if (mVon && Number(mVon[2]) > 0 && Number(mVon[2]) !== 5) prozent = Math.round(basisP + spanne * Math.min(1, Number(mVon[1]) / Number(mVon[2])));
  }
  const zustand = fehler ? 'fehler' : duWartet ? 'wartet' : laeuft ? 'laeuft' : agentWartet ? 'eingereiht' : 'bereit';
  const zustandText = fehler ? 'Hängt / Fehler' : duWartet ? 'Wartet auf dich' : laeuft ? 'Schneidet gerade' : agentWartet ? 'In Warteschlange' : 'Fertig';
  const min = sfMinuten(a.seit);
  const istKurz = st === 'korrektur_video' || st === 'rohschnitt_rechnet' || /schnelle korrektur/i.test(schritt);
  let schaetzung = '';
  if (laeuft) schaetzung = min >= 60 ? 'Läuft schon länger – evtl. unter Skills prüfen' : (istKurz ? 'Meist 5–15 Min.' : 'Meist 20–45 Min.');
  else if (agentWartet) schaetzung = 'Startet automatisch, sobald ein Platz frei ist (bis zu 3 parallel)';
  else if (duWartet) schaetzung = 'Tippen zum Ansehen und Freigeben';
  const detail = fehler ? (a.meldung || 'Agent kam nicht weiter') : (schritt || (VB_AUTO[st] || '') || letzterText);
  return { aktiv, nr, prozent, zustand, zustandText, detail, letzterText, agent: sfAgentName(a), seit: a.seit || '', min, schaetzung, verlauf };
}
function sfAktivListe(videos){
  const prio = { laeuft:0, fehler:1, wartet:2, eingereiht:3, bereit:4 };
  return (videos || []).map(v => ({ v, s: sfInfo(v) })).filter(x => x.s.aktiv)
    .sort((a,b) => (prio[a.s.zustand] - prio[b.s.zustand]) || String(b.s.seit || b.v.datum || '').localeCompare(String(a.s.seit || a.v.datum || '')));
}
function sfKarteHtml(v, kompakt){
  const s = sfInfo(v);
  const lz = s.seit && (s.zustand === 'laeuft' || s.zustand === 'eingereiht') ? sfLaufzeit(s.seit) : '';
  if (kompakt) {
    return `<div class="sf-mini sf-${s.zustand}">
      <div class="sf-mini-kopf"><span class="sf-mini-badge"><i></i>${esc(s.zustandText)}</span>${lz ? `<span class="sf-mini-zeit" data-sf-seit="${esc(s.seit)}">${esc(lz)}</span>` : `<span>${s.nr}/5</span>`}</div>
      <div class="sf-balken klein"><span style="width:${s.prozent}%"></span></div>
      ${s.detail ? `<div class="sf-mini-text">${esc(s.detail)}</div>` : ''}
    </div>`;
  }
  const schritte = SF_SCHRITTE.map((name, i) => {
    const idx = i + 1, cls = idx < s.nr ? 'fertig' : idx === s.nr ? 'akt' : '';
    return `<span class="sf-st ${cls}"><i>${idx < s.nr ? '✓' : idx}</i><em>${name}</em></span>`;
  }).join('');
  return `<article class="sf-karte sf-${s.zustand} klickbar" data-video="${esc(v.id)}">
    <div class="sf-kopf">
      <div class="sf-titel"><span class="punkt" style="background:${farbeVon(v.marke)}"></span><b>${esc(v.titel || v.id)}</b></div>
      <div class="sf-rechts">
        ${s.agent ? `<span class="sf-agent">${esc(s.agent)}</span>` : ''}
        <span class="sf-badge"><i></i>${esc(s.zustandText)}</span>
      </div>
    </div>
    <div class="sf-balken"><span style="width:${s.prozent}%"></span></div>
    <div class="sf-schritte">${schritte}</div>
    <div class="sf-fuss">
      <span class="sf-detail">${esc(s.detail || 'Wartet auf Rückmeldung …')}</span>
      <span class="sf-meta">${lz ? `<b data-sf-seit="${esc(s.seit)}">${esc(lz)}</b>` : ''}${lz && s.schaetzung ? ' · ' : ''}${esc(s.schaetzung)}</span>
    </div>
  </article>`;
}
function sfBlattHtml(v){
  if (!v || !v.auto || v.stage === 'live') return '';
  const s = sfInfo(v);
  if (!s.aktiv && !s.verlauf.length) return '';
  const lz = s.seit && (s.zustand === 'laeuft' || s.zustand === 'eingereiht') ? sfLaufzeit(s.seit) : '';
  const schritte = SF_SCHRITTE.map((name, i) => {
    const idx = i + 1, cls = idx < s.nr ? 'fertig' : idx === s.nr ? 'akt' : '';
    return `<span class="sf-st ${cls}"><i>${idx < s.nr ? '✓' : idx}</i><em>${name}</em></span>`;
  }).join('');
  const protokoll = s.verlauf.length ? `<details class="sf-verlauf"><summary>Verlauf (${s.verlauf.length})</summary><ul>${s.verlauf.slice(-6).reverse().map(e => {
    const z = e.zeit ? new Date(e.zeit).toLocaleString('de-DE', {day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}) : '';
    const wer = e.du ? 'Du' : 'Agent', txt = e.du || e.agent || '';
    return `<li><small>${esc(z)} · ${wer}</small><span>${esc(txt)}</span></li>`;
  }).join('')}</ul></details>` : '';
  return `<section class="vb-karte sf-blatt sf-${s.zustand}">
    <div class="sf-kopf"><div class="vb-label" style="margin:0">Schnitt-Fortschritt</div>
      <div class="sf-rechts">${s.agent ? `<span class="sf-agent">${esc(s.agent)}</span>` : ''}<span class="sf-badge"><i></i>${esc(s.zustandText)}</span></div></div>
    <div class="sf-balken"><span style="width:${s.prozent}%"></span></div>
    <div class="sf-schritte">${schritte}</div>
    <div class="sf-fuss"><span class="sf-detail">${esc(s.detail || 'Bereit')}</span>
      <span class="sf-meta">${lz ? `<b data-sf-seit="${esc(s.seit)}">${esc(lz)}</b>` : ''}${lz && s.schaetzung ? ' · ' : ''}${esc(s.schaetzung)}</span></div>
    ${protokoll}
  </section>`;
}
setInterval(() => {
  document.querySelectorAll('[data-sf-seit]').forEach(el => { const t = sfLaufzeit(el.dataset.sfSeit); if (t) el.textContent = t; });
}, 30000);
let vbEdit = null;          // Name des Textes, der gerade bearbeitet wird (dann kein Neuzeichnen von außen)
let vbOffenId = null;
let vbKorrOffenId = null;   // ID des Videos, dessen natives Korrektur-Feld gerade aufgeklappt ist
let vbKorrText = '';        // Entwurf im Korrektur-Feld (überlebt Neuzeichnen)

function vbOrtszeit(){ const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); }
function vbAutoNeu(frischItem, aenderung, eintragDazu){
  const alt = (frischItem && frischItem.auto) || {};
  const verlauf = (Array.isArray(alt.verlauf) ? alt.verlauf : []).concat(eintragDazu ? [{ zeit: vbOrtszeit(), ...eintragDazu }] : []);
  return Object.assign({}, alt, aenderung, { seit: vbOrtszeit(), verlauf });
}
async function vbFrischItem(id){
  try { const st = await (await fetch('/api/state', {cache:'no-store'})).json(); return (st.items && st.items[id]) || null; }
  catch(_){ return null; }
}
const VB_DIREKT_FREIGABE = new Set(['rohschnitt_bereit', 'video_bereit', 'bereit_fuer_abnahme']);
function vbFreigabeHtml(v){
  const a = v.auto || {}, st = a.status || '';
  const wartet = vbWartet(v), sonder = vbSonder(v);
  const anmZahl = typeof anmOffenZahl === 'function' ? anmOffenZahl(v.id) : 0;
  if (wartet && VB_DIREKT_FREIGABE.has(st)) {
    const offen = vbKorrOffenId === v.id;
    const korrBox = offen ? `<div class="vb-korr-box">
      <textarea class="vb-feld" id="vbKorrFeld" rows="4" placeholder="Was soll anders? z. B. 0:17 · Karte verdeckt das Kinn · weiter nach oben">${esc(vbKorrText)}</textarea>
      ${anmZahl ? `<small class="vb-klein" style="margin:0 0 8px">Deine ${anmZahl} offenen Anmerkungen aus dem Video gehen automatisch mit.</small>` : ''}
      <label class="vb-check"><input type="checkbox" id="vbKorrPlan"><span>Erst Plan zeigen, dann schneiden</span></label>
      <div class="vb-reihe" style="margin-top:10px">
        <button type="button" class="vb-primaer" data-vb-korr-senden="1">Korrektur senden</button>
        <button type="button" class="zweit-knopf" data-vb-korr-toggle="1">Abbrechen</button>
      </div></div>` : '';
    return `<section class="vb-karte vb-freigabe-karte">
      <div class="vb-freigabe-kopf">
        <div><b>${sonder ? 'Wächter fragt Sonderfreigabe an' : 'Wartet auf deine Freigabe'}</b>
          <p>${esc(sonder ? sonder : (VB_FREIGABE[st] + ': Passt alles? Dann direkt freigeben – sonst Korrektur schreiben.'))}</p>
          ${sonder ? '<small class="vb-klein" style="margin-top:4px">Alle harten Prüfungen sind grün. Nur eine KI-Bildprüfung hat angeschlagen – du entscheidest.</small>' : ''}
        </div>
      </div>
      <div class="vb-freigabe-knoepfe">
        ${sonder
          ? '<button type="button" class="vb-primaer" data-vb-sonder="1">✓ Trotzdem freigeben</button>'
          : '<button type="button" class="vb-primaer" data-vb-freigeben="1">✓ Freigeben</button>'}
        <button type="button" class="zweit-knopf${offen ? ' an' : ''}" data-vb-korr-toggle="1">✎ ${sonder ? 'Nachbessern' : 'Korrektur'}</button>
      </div>
      ${korrBox}
    </section>`;
  }
  if (wartet) {
    return `<section class="vb-karte vb-freigabe"><div><b>Wartet auf deine Freigabe</b><p>${esc(VB_FREIGABE[st])}: Freigeben oder anpassen.</p></div>
      </section>`;
  }
  if (sonder) {
    return `<section class="vb-karte vb-freigabe-karte">
      <div class="vb-freigabe-kopf"><div><b>Upload gesperrt – Wächter fragt Sonderfreigabe an</b>
        <p>${esc(sonder)}</p>
        <small class="vb-klein" style="margin-top:4px">Alle harten Prüfungen sind grün. Nur eine KI-Bildprüfung hat angeschlagen – du entscheidest.</small></div></div>
      <div class="vb-freigabe-knoepfe">
        <button type="button" class="vb-primaer" data-vb-sonder="1">✓ Trotzdem freigeben</button>
        <button type="button" class="zweit-knopf" data-vb-zurueck-korr="1">✎ Nachbessern</button>
      </div></section>`;
  }
  return '';
}
function vbZurueckKorrHtml(v){
  const st = (v.auto || {}).status;
  const agentArbeitet = st && !['fertig', 'video_bereit', 'bereit_fuer_abnahme', 'fehler'].includes(st);
  const fertigesVideo = v.video && (['bereit', 'live'].includes(v.stage) || (['aufgenommen', 'schnitt'].includes(v.stage) && !st));
  if (!fertigesVideo || agentArbeitet || (v.stage === 'schnitt' && (st === 'video_bereit' || st === 'bereit_fuer_abnahme'))) return '';
  return `<section class="vb-karte"><div class="vb-label">Korrektur</div>
    <p class="vb-p">Fehler im fertigen Video entdeckt? Hol es zurück in den Schnitt für eine Korrektur.</p>
    <button type="button" class="zweit-knopf" data-vb-zurueck-korr="1">↩ Zurück zur Korrektur</button></section>`;
}

/* ---------- Cover / Thumbnail (2026-12-10, 16:9 & 9:16 nativ im Video-Blatt) ---------- */
const VB_COVER_FMT_KEY = 'ccc_cover_fmt_wahl';
function vbCoverFmtMap(){ try { return JSON.parse(localStorage.getItem(VB_COVER_FMT_KEY) || '{}'); } catch(_){ return {}; } }
function vbCoverFmtSpeichern(id, fmt){ try { const m = vbCoverFmtMap(); m[id] = fmt; localStorage.setItem(VB_COVER_FMT_KEY, JSON.stringify(m)); } catch(_){} }
function vbAltUrl(p){
  const s = String(p || '');
  if (!s) return '';
  if (/^(https?:|blob:|data:)/i.test(s)) return s;
  const sauber = s.replace(/^\/+/, '');
  return '/' + encodeURI(sauber.replace(/^alt\//, ''));
}
function vbIstQuer(v){
  if (!v) return false;
  const wahl = vbCoverFmtMap()[v.id];
  if (wahl === '16:9') return true;
  if (wahl === '9:16') return false;
  const fmt = String(((v.auto || {}).format) || '');
  if (/\bshort\b/i.test(fmt) && !/langvideo|longform/i.test(fmt)) return false;
  const txt = [fmt, v.take || '', v.titel || ''].join(' ');
  return /16[:x]9|longform|quer|langvideo/i.test(txt);
}
function vbCoverListe(v){
  const weg = new Set(Array.isArray(v.cover_weg) ? v.cover_weg : []);
  const gesehen = new Set(), out = [];
  const dazu = (pfad, name) => {
    if (!pfad || weg.has(pfad) || gesehen.has(pfad)) return;
    gesehen.add(pfad); out.push({ pfad, name });
  };
  (Array.isArray(v.cover_kandidaten) ? v.cover_kandidaten : []).forEach((k, i) => dazu(k, `Vorschlag ${i + 1}`));
  if (v.bild_agent) dazu(v.bild_agent, 'Agent-Cover');
  if (v.cover_eigen) dazu(v.cover_eigen, 'Dein Bild');
  // 2026-12-12: alle selbst hochgeladenen Cover (für A/B-Tests), neueste zuerst
  const eig = Array.isArray(v.cover_eigene) ? v.cover_eigene : [];
  eig.slice().reverse().forEach((p, i) => dazu(p, 'Hochgeladen ' + (eig.length - i)));
  (Array.isArray(v.cover_verbessert) ? v.cover_verbessert : []).slice().reverse().forEach(p => {
    if (p && p.nachher) dazu(p.nachher, 'Verbessert');
  });
  if (v.bild) dazu(v.bild, 'Aktives Cover');
  if (v.bild_hoch) dazu(v.bild_hoch, 'TikTok-Cover');
  return out;
}
/* Cover je Format (2026-12-12, plan_cover-je-format_2026-12-12.md): Bei einem Quervideo setzt der Reiter 16:9 das
   YouTube-Cover (bild) und der Reiter 9:16 das TikTok-Cover (bild_hoch). Bei einem Hochvideo gibt es wie bisher ein Cover für beide.
   Videoform aus dem Player (Klasse .vb.quer nach loadedmetadata), sonst aus Format/Take/Titel – nie aus der gespeicherten Reiterwahl. */
const VB_VIDEO_QUER = {};
function vbVideoQuer(v){
  if (v && v.id in VB_VIDEO_QUER) return VB_VIDEO_QUER[v.id];
  const vb = document.querySelector('.vb'), pl = document.getElementById('vbPlayer');
  if (vb && pl && pl.style.aspectRatio) return vb.classList.contains('quer');
  // Rohaufnahmen lädt der Player erst beim Abspielen: dann zählt die Form des YouTube-Covers (gemessene Kachel)
  const z = [...document.querySelectorAll('.vb-cover-zelle')].find(x => x.dataset.pfad === v.bild);
  if (z && z.dataset.form) return z.dataset.form === 'quer';
  const fmt = String(((v.auto || {}).format) || '');
  if (/\bshort\b/i.test(fmt) && !/langvideo|longform/i.test(fmt)) return false;
  return /16[:x]9|longform|langvideo/i.test([fmt, v.take || '', v.titel || ''].join(' '));
}
function vbZielHoch(v){
  const g = document.getElementById('vbCoverGrid');
  const reiter = g ? g.dataset.fmt : (vbIstQuer(v) ? '16:9' : '9:16');
  return vbVideoQuer(v) && reiter === '9:16';
}
/* Thumbnail aus der verknüpften Idee. Antippen lädt
   das Bild über den normalen Cover-Weg (/api/bild) hoch. */
/* Drei Plätze an der Idee (16:9, 16:9 B für den Test, 9:16); hier jeder als eigene Kachel. */
const VB_TPLATZ = [['quer', '16:9'], ['quer_b', '16:9 B · Test'], ['hoch', '9:16']];
function vbIdeeThumbs(v){
  const iid = ((v.auto || {}).skript || {}).idee_id;
  if (!iid || typeof IDEEN === 'undefined') return [];
  const idee = (IDEEN || []).find(i => String(i.id) === String(iid));
  if (!idee) return [];
  const t = Object.assign({}, idee.thumbnails || {});
  if (!t.quer && idee.thumbnail && idee.thumbnail.web) t.quer = idee.thumbnail;
  return VB_TPLATZ.filter(([p]) => t[p] && t[p].web).map(([p, name]) => ({ platz: p, platzName: name, web: t[p].web, name: t[p].name || 'thumbnail.jpg', titel: idee.titel || '' }));
}
function vbIdeeThumbHtml(v){
  const liste = vbIdeeThumbs(v).filter(t => !(Array.isArray(v.cover_aus_idee) ? v.cover_aus_idee : [v.cover_aus_idee]).includes(t.web));
  if (!liste.length) return '';
  return `<div class="vb-idee-thumb"><small class="vb-klein">Deine fertigen Thumbnails aus „${esc(liste[0].titel)}“. Antippen setzt eins als Cover.</small>
    <div class="vb-idee-reihe">${liste.map(t => `<button type="button" class="vb-cover-k ${t.platz === 'hoch' ? 'hoch' : ''}" data-vb-cover-idee="${t.platz}" title="${esc(t.platzName)} als Cover setzen">
      <img src="${esc(vbAltUrl(t.web))}" alt="Thumbnail ${esc(t.platzName)}" loading="lazy"><span class="vb-cover-tag">${esc(t.platzName)} · antippen</span></button>`).join('')}</div></div>`;
}
async function vbIdeeThumbSetzen(v, platz){
  const t = vbIdeeThumbs(v).find(x => x.platz === platz); if (!t) return;
  try {
    vbToast('Thumbnail wird übernommen …');
    const blob = await (await fetch(vbAltUrl(t.web))).blob();
    const hoch = platz === 'hoch' && vbVideoQuer(v);   // 9:16-Thumbnail eines Quervideos = TikTok-Cover
    const r = await fetch(`/api/bild?id=${encodeURIComponent(v.id)}&name=${encodeURIComponent(t.name.replace(/\.(heic|heif)$/i, '.jpg'))}${hoch ? '&ziel=hoch' : ''}`, { method:'POST', body: blob });
    if (!r.ok) throw new Error('Cover konnte nicht gespeichert werden (' + r.status + ')');
    const schon = Array.isArray(v.cover_aus_idee) ? v.cover_aus_idee : (v.cover_aus_idee ? [v.cover_aus_idee] : []);
    await vbSchicken('item', { id: v.id, set: { cover_aus_idee: [...new Set([...schon, t.web])], cover_gewaehlt: true } });
    vbToast(`Thumbnail ${t.platzName} ist jetzt das ${hoch ? 'TikTok-Cover' : 'Cover'}`);
  } catch (e) { vbToast(e.message || String(e)); }
  await laden();
}
// Idee verknüpfen direkt im Videofenster.
// Gleicher Weg wie im bisherigen Blatt: /api/idee_verknuepfen setzt auto.skript und den Haken „gedreht“ an der Idee.
let vbIdeeWahlOffen = null;
const vbWorte = t => new Set(String(t || '').toLowerCase().replace(/[^a-z0-9äöüß]+/g, ' ').split(' ').filter(w => w.length > 2));
function vbIdeenSortiert(v){
  const tw = vbWorte(v.titel);
  return (typeof IDEEN !== 'undefined' ? IDEEN || [] : []).filter(i => i && i.id)
    .map(i => { const iw = vbWorte(i.titel); let n = 0; iw.forEach(w => { if (tw.has(w)) n++; });
      return { i, n, w: (i.stufe === 'entwurf' || i.stufe === 'skript' || i.werkstatt) ? 1 : 0, z: String(i.geaendert || i.zeit || '') }; })
    .sort((a, b) => b.n - a.n || b.w - a.w || b.z.localeCompare(a.z));
}
function vbIdeeHtml(v){
  const s = (v.auto || {}).skript || {}, iid = s.idee_id;
  const idee = iid ? (typeof IDEEN !== 'undefined' ? IDEEN || [] : []).find(i => String(i.id) === String(iid)) : null;
  if (iid && vbIdeeWahlOffen !== v.id) {
    const w = idee && idee.werkstatt, ab = w && Array.isArray(w.abschnitte) ? w.abschnitte.length : 0;
    return `<section class="vb-karte vb-idee-karte"><div class="vb-label">Idee</div>
      <p class="vb-p" style="margin:0 0 4px"><b>${esc((idee && idee.titel) || s.titel || 'Idee ' + iid)}</b></p>
      <small class="vb-klein">${ab ? `Werkstatt mit ${ab} Abschnitten, B-Roll und Regie geht an den Schnitt-Agenten.` : 'Skript geht an den Schnitt-Agenten.'}</small>
      <div class="vb-reihe" style="margin-top:10px"><button type="button" class="zweit-knopf" data-vb-idee-aendern="1">Andere Idee</button>
        <button type="button" class="zweit-knopf" data-vb-idee-loesen="1">Lösen</button></div></section>`;
  }
  const L = vbIdeenSortiert(v).filter(x => String(x.i.id) !== String(iid || '')), vorschlag = L[0] && L[0].n >= 2 ? L[0].i : null;
  return `<section class="vb-karte vb-idee-karte"><div class="vb-label">Idee</div>
    ${iid ? '<div class="vb-reihe" style="margin:0 0 6px"><button type="button" class="zweit-knopf" data-vb-idee-abbruch="1">Abbrechen</button></div>' : ''}
    <small class="vb-klein">${iid ? 'Andere Idee wählen.' : 'Noch keine Idee verknüpft.'} Mit Idee bekommt der Schnitt-Agent dein Skript.</small>
    ${vorschlag ? `<div class="vb-reihe" style="margin-top:10px"><button type="button" class="vb-primaer" data-vb-idee-wahl="${esc(String(vorschlag.id))}">Verknüpfen mit „${esc(vorschlag.titel || '')}“</button></div>` : ''}
    <select class="vb-auswahl" data-vb-idee-select="1" style="margin-top:10px"><option value="">${vorschlag ? 'Andere Idee wählen …' : 'Idee wählen …'}</option>
      ${L.map(x => `<option value="${esc(String(x.i.id))}">${esc((x.i.titel || String(x.i.text || '').split('\n').map(z => z.trim()).find(Boolean) || '(ohne Titel)').slice(0, 90))}${x.i.erledigt ? ' · gedreht' : ''}</option>`).join('')}</select></section>`;
}
async function vbIdeeSetzen(v, ideeId){
  try {
    await vbSchicken('idee_verknuepfen', { id: v.id, idee_id: ideeId || null, gedreht: true });
    vbToast(ideeId ? 'Idee verknüpft' : 'Verknüpfung gelöst'); vbIdeeWahlOffen = null;
  } catch (e) { vbToast(e.message || String(e)); }
  if (typeof laden === 'function') await laden();
}

// Cover per Ziehen: Bild auf die Cover-Karte ziehen = hochladen
const VB_BILD_ENDUNG = /\.(jpe?g|png|webp)$/i;
function vbCoverDatei(id, f){
  if (!f) return;
  if (!(VB_BILD_ENDUNG.test(f.name || '') || /^image\/(jpeg|png|webp)$/.test(f.type || ''))) return vbToast('Bitte ein Bild ziehen (JPG, PNG oder WebP)');
  const x = new XMLHttpRequest();
  const v = typeof vbAkt === 'function' ? vbAkt() : null, hoch = !!(v && v.id === id && vbZielHoch(v));
  x.open('POST', `/api/bild?id=${encodeURIComponent(id)}&name=${encodeURIComponent(f.name || 'cover.jpg')}${hoch ? '&ziel=hoch' : ''}`);
  x.onload = async () => {
    if (x.status !== 200) return vbToast('Cover konnte nicht gespeichert werden (' + x.status + ')');
    vbToast(hoch ? 'Neues TikTok-Cover gespeichert' : 'Neues Cover gespeichert');
    await laden();
  };
  x.onerror = () => vbToast('Upload abgebrochen – Verbindung prüfen');
  vbToast('Cover wird hochgeladen …');
  x.send(f);
}
const vbHatDatei = e => !!(e.dataTransfer && [...(e.dataTransfer.types || [])].includes('Files'));
document.addEventListener('dragover', e => {
  if (!vbOffenId || !document.querySelector('.vb') || !vbHatDatei(e)) return;
  e.preventDefault();
  const k = e.target.closest && e.target.closest('.vb-cover-karte');
  document.querySelectorAll('.vb-cover-karte').forEach(x => x.classList.toggle('vb-drop', x === k));
  e.dataTransfer.dropEffect = k ? 'copy' : 'none';
});
document.addEventListener('dragleave', e => {
  if (!e.relatedTarget || !(e.relatedTarget.closest && e.relatedTarget.closest('.vb-cover-karte'))) document.querySelectorAll('.vb-cover-karte.vb-drop').forEach(x => x.classList.remove('vb-drop'));
});
document.addEventListener('drop', e => {
  if (!vbOffenId || !document.querySelector('.vb') || !vbHatDatei(e)) return;
  e.preventDefault();
  document.querySelectorAll('.vb-cover-karte.vb-drop').forEach(x => x.classList.remove('vb-drop'));
  if (!(e.target.closest && e.target.closest('.vb-cover-karte'))) return vbToast('Cover bitte auf das Feld „Cover / Thumbnail“ ziehen');
  const f = e.dataTransfer.files && e.dataTransfer.files[0];
  if (e.dataTransfer.files.length > 1) vbToast('Nur das erste Bild wird genommen');
  vbCoverDatei(vbOffenId, f);
});
function vbCoverHtml(v){
  const liste = vbCoverListe(v);
  const quer = vbIstQuer(v);
  const fmt = quer ? '16:9' : '9:16';
  const wegZahl = Array.isArray(v.cover_weg) ? v.cover_weg.length : 0;
  const test = Array.isArray(v.cover_test) ? v.cover_test : [];
  const tt = v.bild_hoch || v.bild;
  const kacheln = liste.map((k, idx) => {
    const yt = v.bild === k.pfad, tk = tt === k.pfad, aktiv = yt || tk;
    const marke = !v.bild_hoch ? '✓ aktiv' : yt && tk ? '✓ YouTube + TikTok' : yt ? '✓ YouTube' : '✓ TikTok';
    const u = vbAltUrl(k.pfad);
    return `<div class="vb-cover-zelle${aktiv && !v.bild_hoch ? ' aktiv' : ''}" data-pfad="${esc(k.pfad)}">
      ${aktiv ? '' : `<button type="button" class="vb-cover-weg" data-vb-cover-weg="${idx}" title="Cover entfernen" aria-label="Cover entfernen">✕</button>`}
      <button type="button" class="vb-cover-k ${aktiv ? 'an' : ''}" data-vb-cover="${idx}" title="${esc(k.name)} als Thumbnail setzen">
        <img src="${esc(u)}" alt="${esc(k.name)}" loading="lazy" data-vb-cover-img="1">
        <span class="vb-cover-tag">${aktiv ? marke : esc(k.name)}</span>
      </button>
      <a class="vb-cover-dl" href="${esc(u)}" download title="Cover herunterladen">↓ Laden</a>
      ${aktiv ? '' : `<button type="button" class="vb-cover-test${test.includes(k.pfad) ? ' an' : ''}" data-vb-cover-test="${idx}" title="Für den A/B-Test auf YouTube">${test.includes(k.pfad) ? '✓ Im A/B-Test' : '+ A/B-Test'}</button>`}
    </div>`;
  }).join('');
  const testZahl = test.filter(p => p !== v.bild && p !== v.bild_hoch && liste.some(k => k.pfad === p)).length;
  const vq = vbVideoQuer(v);
  return `<section class="vb-karte vb-cover-karte">
    <div class="vb-cover-kopf">
      <div><div class="vb-label" style="margin:0">Cover / Thumbnail</div>
        <small class="vb-klein" id="vbCoverErkl" style="margin-top:2px">${vq ? 'Unter 16:9 antippen = YouTube-Cover, unter 9:16 antippen = TikTok-Cover.' : 'Antippen setzt das Thumbnail für YouTube und TikTok. Format umschaltbar.'}</small></div>
      <div class="vb-fmt-seg" role="group" aria-label="Cover-Format">
        <button type="button" class="${quer ? 'an' : ''}" data-vb-cover-fmt="16:9">16:9</button>
        <button type="button" class="${!quer ? 'an' : ''}" data-vb-cover-fmt="9:16">9:16</button>
      </div>
    </div>
    ${vbIdeeThumbHtml(v)}
    ${liste.length ? `<div class="vb-cover-grid ${quer ? 'quer' : 'hoch'}" id="vbCoverGrid" data-fmt="${fmt}">${kacheln}</div>` : ''}
    ${liste.length ? '<p class="vb-klein" id="vbFormatHinweis" style="margin:8px 0 0"></p>' : ''}
    ${testZahl ? `<p class="vb-klein vb-ab-hinweis">A/B-Test auf YouTube: aktives Cover + ${testZahl} Testbild${testZahl > 1 ? 'er' : ''}. Beim Hochladen stellt der Agent den Test im Studio ein.</p>` : ''}
    <button type="button" class="vb-cover-ablage${liste.length ? ' klein' : ''}" data-vb-cover-hoch="1">
      <b>⬇ ${liste.length ? 'Weiteres Thumbnail hierher ziehen' : 'Thumbnail hierher ziehen'}</b><small>oder tippen und Bild auswählen (JPG, PNG, WebP)</small></button>
    <div class="vb-reihe" style="margin-top:12px">

      ${v.bild_hoch ? '<button type="button" class="zweit-knopf" data-vb-cover-hoch-weg="1" title="TikTok bekommt wieder dasselbe Cover wie YouTube">TikTok = YouTube-Cover</button>' : ''}
      ${wegZahl ? `<button type="button" class="zweit-knopf" data-vb-cover-zurueck="1" title="Alle ausgeblendeten Cover wieder zeigen">↩ Entfernte zeigen (${wegZahl})</button>` : ''}
    </div>
  </section>`;
}
// Zeigt einen Hinweis, wenn im gewählten Format (außer dem aktiven) kein Bild passt
function vbFormatHinweis(){
  const av = typeof vbAkt === 'function' ? vbAkt() : null, er = document.getElementById('vbCoverErkl');
  if (av && er && vbVideoQuer(av)) er.textContent = 'Unter 16:9 antippen = YouTube-Cover, unter 9:16 antippen = TikTok-Cover.';
  const grid = document.getElementById('vbCoverGrid'), h = document.getElementById('vbFormatHinweis');
  if (!grid || !h) return;
  const quer = grid.classList.contains('quer');
  const passend = [...grid.querySelectorAll('.vb-cover-zelle')].filter(z => !z.dataset.form || z.dataset.form === 'quadrat' || z.dataset.form === (quer ? 'quer' : 'hoch')).length;
  const anders = [...grid.querySelectorAll('.vb-cover-zelle:not(.aktiv)')].filter(z => z.dataset.form === (quer ? 'hoch' : 'quer')).length;
  h.textContent = !passend ? `Noch kein ${quer ? '16:9' : '9:16'}-Bild. ${anders} weitere${anders === 1 ? 's' : ''} unter ${quer ? '9:16' : '16:9'}.`
    : anders ? `${anders} weitere${anders === 1 ? 's' : ''} Bild${anders === 1 ? '' : 'er'} unter ${quer ? '9:16' : '16:9'}.` : '';
}
function vbCoverHochladen(id){
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = 'image/jpeg,image/png,image/webp';
  inp.onchange = () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    const x = new XMLHttpRequest();
    x.open('POST', `/api/bild?id=${encodeURIComponent(id)}&name=${encodeURIComponent(f.name)}`);
    x.onload = async () => {
      if (x.status !== 200) return vbToast('Cover konnte nicht gespeichert werden (' + x.status + ')');
      vbToast('Neues Cover gespeichert');
      await laden();
    };
    x.onerror = () => vbToast('Upload abgebrochen – Verbindung prüfen');
    vbToast('Cover wird hochgeladen …');
    x.send(f);
  };
  inp.click();
}

const vbWartet = v => !!VB_FREIGABE[(v.auto||{}).status] && v.stage !== 'live';
const vbTexte = v => { const t = v.texte || []; return !t.length || t.some(x=>x.name===VB_IG) ? t : [...t, {name:VB_IG, text:'', leer:true}]; };
const vbText = (v, t) => { const n = v.texte_neu || {}; return n[t.name] ?? t.text ?? ''; };
const vbZeit = z => z ? new Date(z).toLocaleString('de-DE', {weekday:'short', day:'2-digit', month:'2-digit', hour:'2-digit', minute:'2-digit'}) : '';
function vbStand(v){
  const a = v.auto || {};
  if (a.status && VB_AUTO[a.status] && !(v.stage==='live' && VB_FREIGABE[a.status])) return VB_AUTO[a.status];
  const p = v.plan || {};
  if (p.zeit && v.stage !== 'live') return 'Geplant: ' + vbZeit(p.zeit);
  const online = VB_PF.filter(([id])=>v[id]).map(([,n])=>n);
  if (online.length) return 'Online auf ' + online.join(' + ');
  return (VB_STUFEN.find(s=>s[0]===v.stage)||['', ''])[1];
}
function vbToast(t){ let el = document.getElementById('vbToast');
  if (!el){ el = document.createElement('div'); el.id = 'vbToast'; el.className = 'vb-toast'; el.innerHTML = '<div class="vb-toast-innen"><span class="vb-toast-text"></span></div>'; document.body.appendChild(el);
    // Glas-Fassung: Meldung als Glas-Karte (vaso auf der inneren Karte, die äußere bleibt fest positioniert), sonst die dunkle Pille
    if (window.GLAS) { el.classList.add('glas'); try { window.GLAS.createGlass(el.firstChild, {radius:999, depth:1.6, blur:6, dispersion:false, specular:1}); } catch(e){} } }
  el.querySelector('.vb-toast-text').textContent = t; el.classList.add('an'); clearTimeout(vbToast.t); vbToast.t = setTimeout(()=>el.classList.remove('an'), 2600); }

/* Glas-Pille im Stufen-Umschalter (nur Glas-Fassung): ein vaso-Glas, das per Feder zur gewählten Stufe gleitet,
   sich unterwegs etwas streckt und stärker bricht, dann federnd einrastet. */
let vbPille = null;
function vbPilleSetzen(){
  vbPille = null;
  const seg = document.querySelector('.vb-seg'); if (!seg || !window.GLAS) return;
  const an = seg.querySelector('button.an');
  const el = document.createElement('div'); el.className = 'vb-pille'; seg.prepend(el); seg.classList.add('mit-pille');
  const ziel = b => b ? {x: b.offsetLeft, w: b.offsetWidth} : {x: 0, w: 0};
  const z = ziel(an);
  el.style.width = z.w + 'px'; el.style.transform = `translateX(${z.x}px)`; el.style.opacity = an ? 1 : 0;
  let glas = null;
  try { glas = window.GLAS.createGlass(el, {radius:10, depth:1.4, blur:2, dispersion:false, specular:.9}); } catch(e){}
  vbPille = { el, glas, x: z.x, w: z.w, v: 0 };
}
function vbPilleNach(knopf){
  return new Promise(fertig=>{
    const p = vbPille; if (!p) return fertig();
    const zx = knopf.offsetLeft, zw = knopf.offsetWidth; p.el.style.opacity = 1;
    if (!p.w) { p.x = zx; p.w = zw; }
    const k = 0.09, daempf = 0.78; let n = 0;
    const schritt = ()=>{
      p.v = (p.v + (zx - p.x) * k) * daempf; p.x += p.v; p.w += (zw - p.w) * 0.25;
      const streck = Math.min(28, Math.abs(p.v) * 1.6);
      p.el.style.width = (p.w + streck) + 'px'; p.el.style.transform = `translateX(${p.x - streck / 2}px)`;
      if (p.glas) p.glas.update({depth: 1.4 + streck * 0.04});
      if (++n < 90 && (Math.abs(zx - p.x) > 0.3 || Math.abs(p.v) > 0.3)) requestAnimationFrame(schritt);
      else { p.x = zx; p.el.style.transform = `translateX(${zx}px)`; p.el.style.width = zw + 'px'; fertig(); }
    };
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) { p.x = zx; p.el.style.transform = `translateX(${zx}px)`; p.el.style.width = zw + 'px'; return fertig(); }
    requestAnimationFrame(schritt);
  });
}

const VB_SLOTS = [['05:30', 'Morgen'], ['12:00', 'Mittag'], ['21:30', 'Abend']];
const VB_AGENT_PF = ['youtube', 'tiktok'];
const vbTagKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const vbJetztIso16 = () => { const d = new Date(); d.setSeconds(0, 0); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16); };

function vbNaechsterSlot(selbstId){
  const heute0 = new Date(); heute0.setHours(0, 0, 0, 0);
  const jetzt = Date.now() + 60000;
  const belegt = new Set((typeof VIDEOS !== 'undefined' && VIDEOS ? VIDEOS : [])
    .filter(i => i.id !== selbstId && i.stage !== 'live' && i.plan && i.plan.zeit)
    .map(i => String(i.plan.zeit).slice(0, 16)));
  for (let n = 0; n < 14; n++) {
    const t0 = new Date(heute0); t0.setDate(t0.getDate() + n);
    const tag = vbTagKey(t0);
    for (const [uhr] of VB_SLOTS) {
      const wert = `${tag}T${uhr}`;
      if (new Date(wert).getTime() <= jetzt || belegt.has(wert)) continue;
      const tagLabel = n === 0 ? 'Heute' : n === 1 ? 'Morgen' : t0.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
      return { wert, label: `${tagLabel} ${uhr}` };
    }
  }
  return null;
}

function vbSlotChipsHtml(selbstId, wahl){
  const heute0 = new Date(); heute0.setHours(0, 0, 0, 0);
  const jetzt = Date.now();
  const termine = (typeof VIDEOS !== 'undefined' && VIDEOS ? VIDEOS : [])
    .filter(i => i.id !== selbstId && i.stage !== 'live' && i.plan && i.plan.zeit);
  const tage = [];
  for (let n = 0; n < 4; n++) {
    const t0 = new Date(heute0); t0.setDate(t0.getDate() + n);
    const tag = vbTagKey(t0);
    const label = n === 0 ? 'Heute' : n === 1 ? 'Morgen' : t0.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit' });
    const btns = VB_SLOTS.map(([uhr, name]) => {
      const wert = `${tag}T${uhr}`;
      const bel = termine.find(i => String(i.plan.zeit).slice(0, 16) === wert);
      const vorbei = new Date(wert).getTime() < jetzt;
      if (vorbei) return `<span class="vb-slot vorbei"><b>${uhr}</b><small>${bel ? esc(bel.titel || 'Belegt') : 'vorbei'}</small></span>`;
      if (bel) return `<span class="vb-slot belegt" title="${esc(bel.titel || 'Belegt')}"><b>${uhr}</b><small>${esc(bel.titel || 'Belegt')}</small></span>`;
      const aktiv = String(wahl || '').slice(0, 16) === wert;
      return `<button type="button" class="vb-slot frei${aktiv ? ' an' : ''}" data-vb-slot="${wert}"><b>${uhr}</b><small>${aktiv ? 'gewählt' : name}</small></button>`;
    }).join('');
    tage.push(`<div class="vb-slot-tag"><span class="vb-slot-datum">${label}</span><div class="vb-slot-reihe">${btns}</div></div>`);
  }
  return `<div class="vb-slots">${tage.join('')}</div>`;
}

function vbTerminHtml(v){
  if (!['bereit', 'live'].includes(v.stage)) return '';   // erst ab Bereit (2026-12-09)
  const p = v.plan || {};
  const stdPf = vbIstQuer(v) ? ['youtube'] : ['youtube', 'tiktok'];
  const gewaehlt = Array.isArray(p.plattformen) && p.plattformen.length ? p.plattformen : stdPf;
  const offen = VB_PF.filter(([id]) => (p.plattformen || []).includes(id) && !v[id]);
  const offenAgent = offen.filter(([id]) => VB_AGENT_PF.includes(id));
  const laeuft = Object.keys(v.upload_laeuft || {}).filter(id => !v[id]);
  const fehlerListe = Object.entries(v.fehler || {}).filter(([id]) => !v[id]);
  const freiSlot = (!p.zeit || new Date(p.zeit).getTime() < Date.now()) && v.stage !== 'live' ? vbNaechsterSlot(v.id) : null;
  const status = !p.zeit ? 'Kein Termin geplant'
    : offen.length ? `Geplant: ${vbZeit(p.zeit)} · ${offen.map(([, n]) => n).join(' + ')} offen`
    : `Geplant: ${vbZeit(p.zeit)} · erledigt`;
  const pfZeilen = VB_PF.map(([id, n]) => {
    const on = !!v[id], imPlan = gewaehlt.includes(id), selbst = !VB_AGENT_PF.includes(id);
    const wann = v[id + '_gepostet_am'];
    if (on) {
      return `<div class="vb-pf-zeile online">
        <input type="checkbox" value="${id}" ${imPlan ? 'checked' : ''} hidden data-vb-plan-pf="1">
        <span class="vb-pf-dot">✓</span>
        <span class="vb-pf-txt"><b>${n}</b><small>online${wann ? ' seit ' + esc(vbZeit(wann)) : ''}</small></span>
        <button type="button" class="vb-mini" data-vb-gepostet="${id}">Haken weg</button>
      </div>`;
    }
    return `<div class="vb-pf-zeile">
      <label class="vb-pf-wahl"><input type="checkbox" value="${id}" ${imPlan ? 'checked' : ''} data-vb-plan-pf="1">
        <span class="vb-pf-txt"><b>${n}</b><small>${selbst ? 'postest du selbst' : 'lädt der Upload-Agent hoch'}</small></span>
      </label>
      <button type="button" class="vb-mini" data-vb-gepostet="${id}">Schon gepostet?</button>
    </div>`;
  }).join('');
  return `<section class="vb-karte vb-plan-karte">
    <div class="vb-plan-kopf">
      <div class="vb-label" style="margin:0">Planen & Posten</div>
      <span class="vb-plan-status${p.zeit ? ' aktiv' : ''}">${esc(status)}</span>
    </div>
    ${laeuft.length ? `<div class="vb-plan-banner laeuft">⬆ Wird gerade hochgeladen: ${esc(laeuft.map(id => (VB_PF.find(x => x[0] === id) || [id, id])[1]).join(' + '))}</div>` : ''}
    ${fehlerListe.length ? `<div class="vb-plan-banner fehler">⚠ Upload-Fehler: ${fehlerListe.map(([id, f]) => esc(((VB_PF.find(x => x[0] === id) || [id, id])[1]) + ': ' + ((f && f.meldung) || f))).join(' · ')}</div>` : ''}
    ${freiSlot ? `<button type="button" class="vb-plan-schnell" data-vb-plan-schnell="${freiSlot.wert}">⚡ Nächster freier Slot: ${esc(freiSlot.label)}</button>` : ''}
    <div class="vb-plan-zeit-zeile">
      <label class="vb-plan-lbl" for="vbPlanZeit">Datum & Uhrzeit</label>
      <input type="datetime-local" class="vb-auswahl vb-plan-input" id="vbPlanZeit" value="${esc(p.zeit || '')}">
    </div>
    ${vbSlotChipsHtml(v.id, p.zeit || '')}
    <div class="vb-pf-liste">${pfZeilen}</div>
    <small class="vb-klein">YouTube und TikTok lädt der Upload-Agent hoch, wenn er in config.json eingeschaltet ist. Instagram postest du selbst.</small>
    <div class="vb-plan-aktionen">
      <button type="button" class="vb-primaer" data-vb-plan-speichern="1">${p.zeit ? 'Termin ändern' : 'Einplanen'}</button>
      ${offenAgent.length || !p.zeit ? '<button type="button" class="zweit-knopf" data-vb-plan-jetzt="1">🚀 Jetzt posten</button>' : ''}
      ${p.zeit ? '<button type="button" class="zweit-knopf" data-vb-plan-weg="1">Termin löschen</button>' : ''}
    </div>
  </section>`;
}
function vbTexteHtml(v){
  const t = vbTexte(v);
  if (!t.length) return '';
  return `<section class="vb-karte"><div class="vb-label">Texte</div>${t.map((x,i)=>{
    const txt = vbText(v, x), bearb = (v.texte_neu||{})[x.name] !== undefined;
    if (vbEdit === x.name) return `<div class="vb-text edit" data-i="${i}"><div class="vb-text-kopf"><b>${esc(x.name)}</b></div>
      <textarea class="vb-feld" id="vbFeld" rows="7">${esc(txt)}</textarea>
      <div class="vb-reihe">${bearb ? `<button class="zweit-knopf" data-vb-original="${i}">${x.leer ? 'Leeren' : 'Original wiederherstellen'}</button>` : ''}
        <span style="flex:1"></span><button class="zweit-knopf" data-vb-abbruch="1">Abbrechen</button><button class="vb-primaer" data-vb-speichern="${i}">Speichern</button></div></div>`;
    return `<div class="vb-text" data-i="${i}"><div class="vb-text-kopf"><span class="vb-text-titel"><b>${esc(x.name)}</b>${bearb?'<span class="vb-marke">bearbeitet</span>':''}</span>
        <span class="vb-text-aktionen">${txt ? `<button class="vb-mini" data-vb-kopie="${i}">Kopieren</button>` : ''}<button class="vb-mini" data-vb-bearb="${i}">Bearbeiten</button></span></div>
      <div class="vb-text-inhalt ${txt?'':'leer'}" data-vb-auf="1">${txt ? esc(txt) : 'noch leer'}</div></div>`;
  }).join('')}</section>`;
}
function vbHtml(v){
  const quelle = v.video || v.roh;
  const hatAnm = false;   // Anmerken im Video gehört nicht zur Vorlage
  const anmZahl = typeof anmOffenZahl === 'function' ? anmOffenZahl(v.id) : 0;
  const wartet = vbWartet(v);
  const marke = v.marke || 'unklar';
  const kanaele = KONTEN.filter(k=>k.id!=='alle');
  return `<div class="titel vb-titel"><div style="min-width:0"><p class="vb-ueber">${esc([v.take, v.datum && v.datum.split('-').reverse().join('.')].filter(Boolean).join(' · '))}</p>
      <h2>${esc(v.titel)}</h2><p class="vb-stand"><span class="punkt" style="background:${farbeVon(v.marke)}"></span>${esc(vbStand(v))}</p></div>
      <div class="vb-reihe"><button class="zweit-knopf" data-zurueck="uebersicht">← Zurück</button></div></div>
    <div class="vb">
      <div class="vb-spalte-player"><div class="vb-player" id="vbPlayer">${quelle ? '' : '<div class="vb-ohne">Noch kein Video</div>'}</div>
        ${hatAnm || quelle ? `<div class="vb-player-aktionen">
          ${hatAnm ? `<button class="zweit-knopf vb-breit" data-vb-anm="1">Anmerken im Video${anmZahl ? ` (${anmZahl})` : ''}</button>` : ''}
          ${quelle ? `<div class="vb-dl-reihe">
            <a class="zweit-knopf vb-dl-knopf" href="${esc(vbAltUrl(quelle))}?download=1" download>↓ Video laden</a>
            ${typeof navigator !== 'undefined' && navigator.share ? '<button type="button" class="zweit-knopf vb-dl-knopf" data-vb-video-teilen="1">📤 Teilen / Sichern</button>' : ''}
          </div>` : ''}
        </div>` : ''}</div>
      <div class="vb-spalte">
        ${sfBlattHtml(v)}
        ${vbFreigabeHtml(v)}
        ${v.stage === 'bereit' ? vbTerminHtml(v) : ''}
        ${vbIdeeHtml(v)}
        ${vbCoverHtml(v)}
        <section class="vb-karte">
          <div class="vb-label">Kanal</div>
          <select class="vb-auswahl" data-vb-marke="1">${marke==='unklar'?'<option value="unklar" selected>Noch kein Kanal</option>':''}${kanaele.map(k=>`<option value="${k.id}" ${k.id===marke?'selected':''}>${esc(k.name)}</option>`).join('')}</select>
          ${v.marke_grund ? `<small class="vb-klein">${esc(v.marke_grund)}</small>` : ''}</section>
        ${v.stage !== 'bereit' ? vbTerminHtml(v) : ''}
        ${vbTexteHtml(v)}
        ${vbZurueckKorrHtml(v)}
        ${v.hinweis ? `<section class="vb-karte"><div class="vb-label">Hinweis</div><p class="vb-p">${esc(v.hinweis)}</p></section>` : ''}
      </div></div>`;
}
function vbZeichnen(v){
  vbOffenId = v.id;
  const alt = document.querySelector('#vbPlayer video');
  const quelle = v.video || v.roh;
  flaeche.innerHTML = vbHtml(v);
  vbPilleSetzen();
  // Kacheln nach Format filtern. Jede Kachel bekommt ihr echtes Seitenverhältnis; das aktive Cover bleibt immer sichtbar.
  const cGrid = document.getElementById('vbCoverGrid');
  if (cGrid) {
    cGrid.querySelectorAll('img[data-vb-cover-img]').forEach(img => {
      const markieren = () => {
        if (!img.naturalWidth || !img.naturalHeight) return;
        const r = img.naturalWidth / img.naturalHeight, zelle = img.closest('.vb-cover-zelle'), k = img.closest('.vb-cover-k');
        if (zelle) zelle.dataset.form = r > 1.15 ? 'quer' : r < 0.87 ? 'hoch' : 'quadrat';
        if (k) k.style.aspectRatio = img.naturalWidth + ' / ' + img.naturalHeight;
        vbFormatHinweis();
      };
      if (img.complete) markieren(); else img.addEventListener('load', markieren, { once: true });
    });
  }
  // Cover-Format automatisch an echte Bildmaße anpassen, falls der Nutzer nichts manuell gewählt hat
  if (cGrid && !vbCoverFmtMap()[v.id]) {
    cGrid.querySelectorAll('img[data-vb-cover-img]').forEach(img => {
      const pruef = () => {
        if (vbCoverFmtMap()[v.id] || !img.naturalWidth || !img.naturalHeight) return;
        const istQuer = img.naturalWidth > img.naturalHeight * 1.15;
        const istHoch = img.naturalHeight > img.naturalWidth * 1.15;
        if (istQuer && !cGrid.classList.contains('quer')) {
          cGrid.classList.add('quer'); cGrid.classList.remove('hoch'); cGrid.dataset.fmt = '16:9';
          document.querySelectorAll('[data-vb-cover-fmt]').forEach(b => b.classList.toggle('an', b.dataset.vbCoverFmt === '16:9'));
        } else if (istHoch && cGrid.classList.contains('quer')) {
          cGrid.classList.remove('quer'); cGrid.classList.add('hoch'); cGrid.dataset.fmt = '9:16';
          document.querySelectorAll('[data-vb-cover-fmt]').forEach(b => b.classList.toggle('an', b.dataset.vbCoverFmt === '9:16'));
        }
      };
      if (img.complete) pruef(); else img.addEventListener('load', pruef, { once: true });
    });
  }
  if (!quelle) return;
  const platz = document.getElementById('vbPlayer');
  if (alt && alt.dataset.quelle === quelle) { platz.appendChild(alt); return; }   // läuft weiter beim Neuzeichnen
  const el = document.createElement('video');
  el.controls = true; el.playsInline = true; el.dataset.quelle = quelle;
  el.preload = (!v.video && quelle === v.roh) ? 'none' : 'metadata';   // Rohaufnahmen erst beim Abspielen laden (wie im alten Blatt)
  if (v.bild && /^media_/.test(v.bild)) el.poster = vbAltUrl(v.bild);
  el.src = quelle;
  // Rahmen an das echte Format anpassen (2026-12-09, wie im alten Blatt: 1:1 und 16:9 nicht in 9:16 quetschen)
  el.addEventListener('loadedmetadata', () => { if (el.videoWidth) { platz.style.aspectRatio = el.videoWidth + ' / ' + el.videoHeight;
    const quer = el.videoWidth > el.videoHeight * 1.2; platz.classList.toggle('quer', quer);
    const vb = platz.closest('.vb'); if (vb) vb.classList.toggle('quer', quer);
    VB_VIDEO_QUER[v.id] = quer; const er = document.getElementById('vbCoverErkl');   // Cover je Format (2026-12-12)
    if (er && quer) er.textContent = 'Unter 16:9 antippen = YouTube-Cover, unter 9:16 antippen = TikTok-Cover.'; } }, {once:true});
  platz.appendChild(el);
}
/* Sonderfreigabe (2026-12-09, gleiche Regel wie sonderAnfrage im alten Blatt): Siegel FAIL nur wegen KI-Prüfungen (K…),
   noch keine Sonderfreigabe, Karte zeigt die geprüfte Datei. */
function vbSonder(v){
  const w = v.waechter || {}, a = v.auto || {};
  if (!w.gesamt || w.gesamt === 'PASS' || w.sonderfreigabe || v.stage === 'live') return '';
  if (a.status !== 'video_bereit' && v.stage !== 'bereit') return '';
  if (String(v.video||'').replace(/^\//,'') !== String(w.video||'').replace(/^\//,'')) return '';
  const fail = (w.punkte||[]).filter(p => p.ergebnis === 'FAIL');
  if (!fail.length || !fail.every(p => /^K\d/.test(p.id))) return '';
  return w.sonder_grund || fail.map(p => p.id + ': ' + p.beleg).join(' · ');
}
function vbBeschaeftigt(){ return !!vbEdit || (vbOffenId !== null && vbKorrOffenId === vbOffenId); }

// ---------- Schreiben ----------
async function vbSchicken(pfad, daten){
  const r = await fetch('/api/' + pfad, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(daten)});
  if (!r.ok) { let f = ''; try { f = (await r.json()).fehler || ''; } catch(e){}
    throw new Error(f || ('Speichern ging nicht (' + r.status + ')')); }
}
async function vbSetzen(id, set, meldung){
  try { await vbSchicken('item', {id, set}); vbToast(meldung); }
  catch (e) { vbToast(e.message); }
  await laden();
}
const vbAkt = () => (VIDEOS||[]).find(x=>x.id===vbOffenId);

document.addEventListener('click', async e=>{
  if (!vbOffenId || !document.querySelector('.vb')) return;
  const v = vbAkt(); if (!v) return;
  const q = s => e.target.closest('[' + s + ']');
  let el;
  if (q('data-vb-alt')) { location.hash = 'altvideo=' + encodeURIComponent(v.id); return; }
  if (q('data-vb-anm')) { window.__anmVonVideo = v.id; location.hash = 'anm=' + encodeURIComponent(v.id); return; }
  if (q('data-vb-korr-toggle')) {
    vbKorrOffenId = vbKorrOffenId === v.id ? null : v.id;
    vbZeichnen(v);
    if (vbKorrOffenId === v.id) { const f = document.getElementById('vbKorrFeld'); if (f) f.focus(); }
    return;
  }
  if (q('data-vb-freigeben')) {
    const vorher = (v.auto || {}).status || '';
    const frisch = await vbFrischItem(v.id) || v;
    const a = frisch.auto || {};
    if (a.status === 'plan_bereit') { await laden(); return vbToast('Erst den Schnitt-Plan beantworten („Passt“ oder Änderung)'); }
    if (a.status && vorher && a.status !== vorher) { await laden(); return vbToast('Inzwischen hat sich etwas geändert – schau kurz nochmal drauf'); }
    const offenMarken = (frisch.marken || []).filter(m => !m.gesendet).length;
    if (offenMarken && !confirm(`Es gibt ${offenMarken} offene Markierung(en) im Video, die noch nicht gesendet sind.\n\nTrotzdem freigeben? (Sonst „Korrektur“ tippen.)`)) return;
    const offenMedien = (frisch.medien || []).filter(m => !m.gesendet).length;
    if (offenMedien && !confirm(`Es liegen ${offenMedien} Medien bei, die noch nicht gesendet sind.\n\nTrotzdem freigeben?`)) return;
    if (a.status === 'rohschnitt_bereit') {
      await vbSetzen(v.id, { auto: vbAutoNeu(frisch, { status: 'rohschnitt_ok', korrektur: null }, { du: 'Roh-Schnitt freigegeben' }) }, 'Freigegeben – Agent baut weiter');
    } else {
      await vbSetzen(v.id, { stage: 'bereit', auto: vbAutoNeu(frisch, { status: 'fertig', korrektur: null }, { du: 'Video freigegeben' }) }, 'Freigegeben – jetzt in Bereit');
    }
    vbKorrOffenId = null; vbKorrText = '';
    return;
  }
  if (q('data-vb-sonder')) {
    const s = vbSonder(v); if (!s) return;
    const termin = v.plan && v.plan.zeit ? `\n\nAchtung: Es hat einen Termin (${String(v.plan.zeit).replace('T', ' ')}${v.plan.roboter ? ', Roboter' : ''}). Ist der schon vorbei, wird es gleich hochgeladen.` : '';
    if (!confirm('Trotzdem freigeben?\n\n' + s + (v.stage === 'bereit' ? '\n\nDanach ist der Upload nicht mehr gesperrt.' : '\n\nDas Video geht nach Bereit.') + termin + '\n\nDeine Sonderfreigabe wird mit Zeit und Regel festgehalten.')) return;
    try {
      await vbSchicken('sonderfreigabe', { id: v.id });
      vbToast(v.stage === 'bereit' ? 'Sonderfreigabe erteilt – Upload nicht mehr gesperrt' : 'Sonderfreigabe erteilt – jetzt in Bereit');
      await laden();
    } catch (err) { vbToast(err.message); }
    return;
  }
  if (q('data-vb-korr-senden')) {
    const feld = document.getElementById('vbKorrFeld');
    const text = feld ? feld.value.trim() : vbKorrText.trim();
    const frisch = await vbFrischItem(v.id) || v;
    const a = frisch.auto || {};
    const offenMarken = (frisch.marken || []).filter(m => !m.gesendet);
    const offenMedien = (frisch.medien || []).filter(m => !m.gesendet);
    if (!text && !offenMarken.length && !offenMedien.length) return vbToast('Erst die Korrektur eintippen oder Stellen im Video anmerken');
    const agent = a.schnitt_agent || 'claude';
    const planZuerst = !!(document.getElementById('vbKorrPlan') && document.getElementById('vbKorrPlan').checked);
    const status = (a.status === 'rohschnitt_bereit') ? 'korrektur' : 'korrektur_video';
    const jetzt = vbOrtszeit();
    const markenText = offenMarken.length ? offenMarken.map(m => `${m.zeit != null ? Number(m.zeit).toFixed(1) + 's' : 'allgemein'}: ${m.text || m.notiz || ''}`).join('\n') : '';
    const medienText = offenMedien.length ? 'Beigelegte Medien:\n' + offenMedien.map(m => `- ${m.name}${m.notiz ? ': ' + m.notiz : ''}`).join('\n') : '';
    const korrektur = [text, markenText, medienText].filter(Boolean).join('\n\n');
    const auto = vbAutoNeu(frisch, { status, schnitt_agent: agent, korrektur, plan_zuerst: planZuerst, plan: null, antwort: null },
      { du: 'Korrektur: ' + korrektur });
    if (offenMarken.length) auto.korrektur_marken = offenMarken;
    if (offenMedien.length) auto.korrektur_medien = offenMedien.map(m => ({ pfad: m.pfad, name: m.name, art: m.art, notiz: m.notiz || '' }));
    const set = { auto };
    if (offenMarken.length) set.marken = (frisch.marken || []).map(m => offenMarken.includes(m) ? Object.assign({}, m, { gesendet: jetzt }) : m);
    if (offenMedien.length) set.medien = (frisch.medien || []).map(m => offenMedien.includes(m) ? Object.assign({}, m, { gesendet: jetzt }) : m);
    vbKorrOffenId = null; vbKorrText = '';
    await vbSetzen(v.id, set, 'Korrektur an den Schnitt-Agenten übergeben');
    return;
  }
  if (q('data-vb-zurueck-korr')) {
    if (v.plan && v.plan.zeit && !confirm('Das Video hat einen Termin. Zurück zur Korrektur löscht den Termin nicht – bitte danach prüfen. Trotzdem zurückholen?')) return;
    if (v.stage === 'live' && !confirm('Das Video ist schon online. Die Korrektur ändert das gepostete Video nicht – danach musst du die neue Fassung selbst neu hochladen. Trotzdem zurückholen?')) return;
    const frisch = await vbFrischItem(v.id) || v;
    const altV = (frisch.auto && frisch.auto.vorschau) || {};
    const vorschau = Object.assign({}, altV, v.video && !altV.video ? { video: v.video } : {});
    vbKorrOffenId = v.id;
    await vbSetzen(v.id, { stage: 'schnitt', auto: vbAutoNeu(frisch, { status: 'video_bereit', korrektur: null, vorschau }, { du: 'Zurück zur Korrektur geholt' }) }, 'Zurück im Schnitt – jetzt Korrektur eintragen');
    return;
  }
  if ((el = q('data-vb-cover-fmt'))) {
    const fmt = el.dataset.vbCoverFmt;
    vbCoverFmtSpeichern(v.id, fmt);
    const grid = document.getElementById('vbCoverGrid');
    if (grid) { grid.classList.toggle('quer', fmt === '16:9'); grid.classList.toggle('hoch', fmt !== '16:9'); grid.dataset.fmt = fmt; }
    document.querySelectorAll('[data-vb-cover-fmt]').forEach(b => b.classList.toggle('an', b.dataset.vbCoverFmt === fmt));
    vbFormatHinweis();
    return;
  }
  if (q('data-vb-cover-hoch')) { vbCoverHochladen(v.id); return; }
  if ((el = q('data-vb-cover-idee'))) { vbIdeeThumbSetzen(v, el.dataset.vbCoverIdee); return; }
  if ((el = q('data-vb-cover-test'))) {
    const k = vbCoverListe(v)[+el.dataset.vbCoverTest]; if (!k) return;
    const alt = (Array.isArray(v.cover_test) ? v.cover_test : []).filter(p => p !== v.bild && p !== v.bild_hoch);
    const drin = alt.includes(k.pfad);
    if (!drin && alt.length >= 2) return vbToast('YouTube testet höchstens 3 Bilder: das aktive + 2. Erst eins herausnehmen.');
    const neu = drin ? alt.filter(p => p !== k.pfad) : [...alt, k.pfad];
    vbSetzen(v.id, { cover_test: neu }, drin ? 'Aus dem A/B-Test genommen' : 'Für den A/B-Test vorgemerkt');
    return;
  }
  if ((el = q('data-vb-idee-wahl'))) { vbIdeeSetzen(v, el.dataset.vbIdeeWahl); return; }
  if (q('data-vb-idee-aendern')) { vbIdeeWahlOffen = v.id; vbZeichnen(v); return; }
  if (q('data-vb-idee-abbruch')) { vbIdeeWahlOffen = null; vbZeichnen(v); return; }
  if (q('data-vb-idee-loesen')) {
    if (!confirm('Verknüpfung mit der Idee lösen? Der Schnitt-Agent bekommt dann kein Skript mehr.')) return;
    vbIdeeSetzen(v, null); return;
  }
  if (q('data-vb-video-teilen')) {
    const quelle = v.video || v.roh;
    if (!quelle) return;
    if (!navigator.share) { vbToast('Bitte „↓ Video laden“ nutzen'); return; }
    const btn = el;
    const altTxt = btn ? btn.textContent : '';
    if (btn) { btn.disabled = true; btn.textContent = 'Lädt Video …'; }
    try {
      const r = await fetch(vbAltUrl(quelle));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const blob = await r.blob();
      const name = (quelle.split('/').pop() || 'video.mp4').replace(/[^A-Za-z0-9._-]+/g, '_');
      const datei = new File([blob], name, { type: blob.type || 'video/mp4' });
      if (navigator.canShare && !navigator.canShare({ files: [datei] })) {
        vbToast('Dieser Browser kann Videos nicht direkt teilen – nimm „↓ Video laden“');
        return;
      }
      await navigator.share({ files: [datei], title: v.titel || 'Video' });
    } catch (e) {
      if (!e || e.name !== 'AbortError') vbToast('Teilen ging nicht – nimm „↓ Video laden“');
    } finally {
      if (btn) { btn.disabled = false; btn.textContent = altTxt; }
    }
    return;
  }
  if ((el = q('data-vb-slot'))) {
    const inp = document.getElementById('vbPlanZeit');
    if (inp) inp.value = el.dataset.vbSlot;
    document.querySelectorAll('.vb-slot.frei').forEach(b => {
      const an = b === el;
      b.classList.toggle('an', an);
      const sm = b.querySelector('small');
      if (sm && an) sm.textContent = 'gewählt';
    });
    return;
  }
  if ((el = q('data-vb-plan-schnell'))) {
    const inp = document.getElementById('vbPlanZeit');
    if (inp) inp.value = el.dataset.vbPlanSchnell;
    const spBtn = document.querySelector('[data-vb-plan-speichern]');
    if (spBtn) spBtn.click();
    return;
  }
  if (q('data-vb-plan-speichern')) {
    const zeit = (document.getElementById('vbPlanZeit') && document.getElementById('vbPlanZeit').value) || '';
    const plattformen = [...document.querySelectorAll('[data-vb-plan-pf]:checked')].map(x => x.value);
    if (!zeit) { vbToast('Erst Datum und Uhrzeit wählen'); return; }
    if (!plattformen.length) { vbToast('Mindestens eine Plattform wählen'); return; }
    const rob = plattformen.filter(p => VB_AGENT_PF.includes(p));
    if (rob.length) {
      if (new Date(zeit).getTime() < Date.now() - 60000) { vbToast('Der Termin liegt in der Vergangenheit. Für sofort: „Jetzt posten“.'); return; }
      const namen = VB_PF.filter(([id]) => rob.includes(id) && !v[id]).map(([, n]) => n).join(' + ');
      if (!namen) { vbToast('Schon auf allen gewählten Plattformen gepostet'); return; }
      if (!confirm(`„${v.titel}“ am ${vbZeit(zeit)} öffentlich auf ${namen} posten?\n\nDein PC lädt dann automatisch in voller Qualität hoch. Er muss zu der Zeit an sein.`)) return;
    }
    const plan = { zeit, plattformen, gesetzt_am: new Date().toISOString() };
    if (rob.length) plan.roboter = true;
    await vbSetzen(v.id, { plan }, 'Eingeplant: ' + vbZeit(zeit));
    return;
  }
  if (q('data-vb-plan-jetzt')) {
    const gewaehlt = [...document.querySelectorAll('[data-vb-plan-pf]:checked')].map(x => x.value);
    const rob = gewaehlt.filter(p => VB_AGENT_PF.includes(p));
    if (!rob.length) { vbToast(gewaehlt.length ? 'Instagram lädst du selbst hoch. Danach „Schon gepostet?“ tippen.' : 'Mindestens eine Plattform wählen'); return; }
    const namen = VB_PF.filter(([id]) => rob.includes(id) && !v[id]).map(([, n]) => n).join(' + ');
    if (!namen) { vbToast('Schon auf allen gewählten Plattformen gepostet'); return; }
    if (!confirm(`„${v.titel}“ jetzt öffentlich auf ${namen} posten?\n\nDer Upload-Agent lädt hoch. Das dauert ein paar Minuten, der Fortschritt steht hier im Board.`)) return;
    const plan = { zeit: vbJetztIso16(), plattformen: gewaehlt, gesetzt_am: new Date().toISOString(), sofort: true, roboter: true };
    await vbSetzen(v.id, { plan }, 'Dein PC startet gleich den Upload');
    return;
  }
  if (q('data-vb-plan-weg')) {
    await vbSetzen(v.id, { plan: null }, 'Termin gelöscht');
    return;
  }
  if ((el = q('data-vb-gepostet'))) {
    const pf = el.dataset.vbGepostet;
    const pfName = (VB_PF.find(x => x[0] === pf) || [pf, pf])[1];
    if (!v[pf] && !confirm(`Hast du „${v.titel}“ wirklich schon selbst auf ${pfName} hochgeladen?\n\nNur dann abhaken. Zum Hochladen lassen stattdessen oben „Einplanen“ oder „Jetzt posten“ nutzen.`)) return;
    const vomRoboter = !!(v[pf + '_von_roboter'] || (v.links || {})[pf] || (pf === 'youtube' && v.youtube_von_schnittstelle));
    let versehen = false;
    if (v[pf]) {
      if (vomRoboter) {
        if (!confirm(`Haken bei ${pfName} entfernen?\n\n„${v.titel}“ wurde vom Roboter gepostet und wird dort NIE wieder automatisch hochgeladen, auch ohne Haken.`)) return;
      } else {
        if (!confirm(`Haken bei ${pfName} entfernen?`)) return;
        versehen = confirm(`War das Abhaken bei ${pfName} nur ein Versehen?\n\nOK = Ja, Versehen: Das Video war nie auf ${pfName}. Steht ein Termin, lädt der Roboter es dann hoch.\n\nAbbrechen = Nein, es war wirklich online: Es wird NICHT neu hochgeladen.`);
      }
    }
    const neu = { [pf]: !v[pf], [pf + '_gepostet_am']: !v[pf] ? vbOrtszeit() : null, [pf + '_von_hand']: !v[pf] || null };
    if (!v[pf]) neu[pf + '_einmal_gepostet'] = true;
    else if (versehen) neu[pf + '_einmal_gepostet'] = null;
    if (neu[pf] && v.fehler && v.fehler[pf]) {
      const fNeu = Object.assign({}, v.fehler); delete fNeu[pf];
      neu.fehler = Object.keys(fNeu).length ? fNeu : null;
    }
    const nachher = Object.assign({}, v, neu);
    const stdPf = vbIstQuer(v) ? ['youtube'] : ['youtube', 'tiktok'];
    const ziel = (nachher.plan && (nachher.plan.plattformen || []).length) ? nachher.plan.plattformen : stdPf;
    const alleDrauf = ziel.every(x => nachher[x]);
    if (alleDrauf && v.stage !== 'live') neu.stage = 'live';
    await vbSetzen(v.id, neu, alleDrauf && v.stage !== 'live' ? 'Live auf allen geplanten Plattformen – verschoben nach Live' : (neu[pf] ? pfName + ' abgehakt' : 'Haken entfernt'));
    return;
  }
  if (q('data-vb-cover-zurueck')) {
    await vbSetzen(v.id, { cover_weg: [] }, 'Alle Cover wieder sichtbar');
    return;
  }
  if ((el = q('data-vb-cover-weg'))) {
    const k = vbCoverListe(v)[+el.dataset.vbCoverWeg];
    if (!k) return;
    if (v.bild === k.pfad || v.bild_hoch === k.pfad) { vbToast('Das ist ein aktives Titelbild – erst ein anderes antippen'); return; }
    const weg = [...new Set([...(Array.isArray(v.cover_weg) ? v.cover_weg : []), k.pfad])];
    await vbSetzen(v.id, { cover_weg: weg }, 'Cover entfernt');
    return;
  }
  if ((el = q('data-vb-cover'))) {
    const k = vbCoverListe(v)[+el.dataset.vbCover];
    if (!k) return;
    if (vbZielHoch(v)) {          // Quervideo, Reiter 9:16 → nur TikTok
      if ((v.bild_hoch || v.bild) === k.pfad) return;
      await vbSetzen(v.id, { bild_hoch: k.pfad === v.bild ? null : k.pfad }, 'TikTok-Cover gesetzt');
      return;
    }
    if (v.bild === k.pfad) return;
    if (vbVideoQuer(v)) {         // Quervideo, Reiter 16:9 → nur YouTube; ein eigenes TikTok-Cover bleibt
      await vbSetzen(v.id, { bild: k.pfad, bild_vorher: v.bild || null, cover_gewaehlt: true }, v.bild_hoch ? 'YouTube-Cover gesetzt' : 'Cover gesetzt – gilt für YouTube und TikTok');
      return;
    }
    await vbSetzen(v.id, { bild: k.pfad, bild_vorher: v.bild || null, cover_gewaehlt: true, ...(v.bild_hoch ? { bild_hoch: null } : {}) }, 'Cover gesetzt – gilt für YouTube und TikTok');
    return;
  }
  if (q('data-vb-cover-hoch-weg')) {
    await vbSetzen(v.id, { bild_hoch: null }, 'TikTok nimmt wieder das YouTube-Cover');
    return;
  }
  if ((el = q('data-vb-stufe'))) {
    const stage = el.dataset.vbStufe; if (stage === v.stage || vbWartet(v)) return;
    const set = {stage};
    if (stage !== 'live' && stage !== 'bereit') VB_PF.forEach(([p])=>set[p] = false);   // wie stufeSetzen im alten Blatt
    el.parentElement.querySelectorAll('button').forEach(b=>b.classList.toggle('an', b===el));
    await vbPilleNach(el);
    await vbSetzen(v.id, set, 'Verschoben nach ' + VB_STUFEN.find(s=>s[0]===stage)[1]); return;
  }
  if ((el = q('data-vb-kopie'))) { const t = vbTexte(v)[+el.dataset.vbKopie];
    try { await navigator.clipboard.writeText(vbText(v, t)); vbToast(t.name + ' kopiert'); } catch(_) { vbToast('Kopieren ging nicht'); } return; }
  if ((el = q('data-vb-bearb'))) { vbEdit = vbTexte(v)[+el.dataset.vbBearb].name; vbZeichnen(v);
    const f = document.getElementById('vbFeld'); if (f) { f.focus(); f.setSelectionRange(f.value.length, f.value.length); } return; }
  if (q('data-vb-abbruch')) { vbEdit = null; vbZeichnen(v); return; }
  if ((el = q('data-vb-speichern')) || (el = q('data-vb-original'))) {
    const i = +(el.dataset.vbSpeichern ?? el.dataset.vbOriginal), t = vbTexte(v)[i];
    const wert = el.dataset.vbOriginal !== undefined ? null : document.getElementById('vbFeld').value;
    // Frischen Stand holen und nur diesen einen Text ändern: so überschreibt das Blatt keine Änderung eines anderen Geräts
    let frisch = {};
    try { const st = await (await fetch('api/state', {cache:'no-store'})).json(); frisch = ((st.items||{})[v.id]||{}).texte_neu || {}; }
    catch (_) { frisch = v.texte_neu || {}; }
    const neu = Object.assign({}, frisch);
    if (wert === null || wert === (t.text ?? '')) delete neu[t.name]; else neu[t.name] = wert;
    vbEdit = null;
    await vbSetzen(v.id, {texte_neu: neu}, wert === null ? 'Original wiederhergestellt' : t.name + ' gespeichert'); return;
  }
  if ((el = q('data-vb-auf'))) { el.classList.toggle('offen'); return; }
});
document.addEventListener('input', e=>{
  if (e.target && e.target.id === 'vbKorrFeld') vbKorrText = e.target.value;
});
document.addEventListener('change', e=>{
  const s = e.target.closest && e.target.closest('[data-vb-idee-select]'); if (!s || !vbOffenId || !s.value) return;
  const v = vbAkt(); if (v) vbIdeeSetzen(v, s.value);
});
document.addEventListener('change', async e=>{
  const s = e.target.closest('[data-vb-marke]'); if (!s || !vbOffenId) return;
  try { await vbSchicken('marke', {id: vbOffenId, marke: s.value}); vbToast('Kanal: ' + s.options[s.selectedIndex].text); }
  catch (err) { vbToast('Kanal konnte nicht gespeichert werden'); }
  await laden();
});
