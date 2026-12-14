
const I = {
  start:'<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  impulse:'<path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="2.5"/>',
  ideen:'<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
  videos:'<rect x="3" y="4" width="5" height="16" rx="1.5"/><rect x="10" y="4" width="5" height="11" rx="1.5"/><rect x="17" y="4" width="4" height="7" rx="1.5"/>',
  kalender:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  eingang:'<path d="M3 13l3-8h12l3 8v6a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M3 13h5l1 3h6l1-3h5"/>',
  analyse:'<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  baukasten:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="8" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/><rect x="13" y="13" width="8" height="8" rx="1.5"/>',
  wissen:'<path d="M4 19V5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2zM4 19a2 2 0 0 1 2-2h12"/>',
  agenten:'<rect x="5" y="8" width="14" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01"/>',
  einst:'<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 13.7H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 10.3 3V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 2.9 1.2l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0 1.2 2.9H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  mehr:'<circle cx="5" cy="12" r="1.6"/><circle cx="12" cy="12" r="1.6"/><circle cx="19" cy="12" r="1.6"/>'
};
const svg = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${I[k]}</svg>`;

// Bereiche der Oberfläche
const B = [
  {id:'start', name:'Start', teil:'oben', sub:'Was heute ansteht.', karten:[
    ['Wartet auf dich','Abnahmen und Freigaben, die dich brauchen.'],
    ['Nächstes Video','Das Video, das als Nächstes gedreht oder gepostet wird.']]},
  // Stufe vor der Idee: Impuls → Idee → Entwurf → Skript → Roh → Schnitt → Bereit → Live
  {id:'impulse', name:'Impulse', teil:'oben', sub:'Sammeln und sortieren, bevor es eine Idee wird.', karten:[
    ['Impulse','Themen-Mappen mit Gedankenwolken und Links.']]},
  {id:'ideen', name:'Ideen', teil:'oben', sub:'Skript → Entwurf → Idee.', karten:[
    ['Skripte','Drehbereit.'],
    ['Entwürfe','Ideen, die noch kein fertiges Skript sind.']]},
  {id:'videos', name:'Videos', teil:'oben', sub:'Roh → Schnitt → Bereit → Live.', karten:[
    ['Board','Die vier Spalten der Produktion.'],
    ['Hochladen','Rohaufnahmen ins Board legen.']]},
  {id:'kalender', name:'Kalender', teil:'oben', sub:'Geplant, gepostet und der Wochenplan.', karten:[
    ['Diese Woche','Geplante Posts je Tag.'],
    ['Fertig ohne Termin','Bereite Videos, die noch einen Platz brauchen.']]},
  {id:'einst', name:'Einstellungen', teil:'einst', sub:'Farben und Animationen.', karten:[
    ['Ansicht','Hell oder dunkel, Klickton.']]}
];
// Kanäle aus config.json („marken“), geliefert über /api/config (token.js lädt sie). Bis dahin nur „Alle Kanäle“.
let KONTEN = [{id:'alle', name:'Alle Kanäle', farbe:'#9A9A9A'}];
if (window.CCC_BEREIT) window.CCC_BEREIT.then(c => {
  const m = (c && Array.isArray(c.marken)) ? c.marken : [];
  KONTEN = [KONTEN[0]].concat(m.filter(x => x && x.id).map(x => ({id:String(x.id), name:String(x.name || x.id), farbe:String(x.farbe || '#9A9A9A')})));
  if (!KONTEN.some(k => k.id === konto)) konto = 'alle';
  kontoZeichnen(); zaehlen(); route();
});
const HANDY = ['start','ideen','videos','kalender'];
let konto = localStorage.getItem('g_konto') || 'alle';

const knopf = b => `<button data-b="${b.id}" title="${b.name}">${svg(b.id)}<span class="txt">${b.name}</span></button>`;
navOben.innerHTML = B.filter(b=>b.teil==='oben').map(knopf).join('');

navEinst.innerHTML = B.filter(b=>b.teil==='einst').map(knopf).join('');
navBlatt.innerHTML = B.filter(b=>!HANDY.includes(b.id)).map(knopf).join('');
tabbar.innerHTML = B.filter(b=>HANDY.includes(b.id)).map(b=>`<button data-b="${b.id}">${svg(b.id)}<span>${b.name}</span></button>`).join('')
  + `<button data-mehr="1">${svg('mehr')}<span>Mehr</span></button>`;

// ---------- Daten: data.json (Videos) und api/state (Stand, Ideen, Wochenplan) ----------
const STUFEN = [['aufgenommen','Roh'],['schnitt','Im Schnitt'],['bereit','Bereit'],['live','Live']];
let VIDEOS = null, IDEEN = [], PLAN = [], offenSpalten = {}, monatVersatz = 0, videoStufeMobil = 'alle', letzteRoute = null;
async function laden(){
  try{
    const [d, st] = await Promise.all([fetch('/data.json',{cache:'no-store'}).then(r=>r.json()), fetch('/api/state',{cache:'no-store'}).then(r=>r.json())]);
    VIDEOS = d.items.map(it=>Object.assign({}, it, (st.items||{})[it.id]||{})).filter(it=>!it.entfernt);
    IDEEN = st.ideen || []; PLAN = (st.wochenplan||{}).eintraege || [];
  }catch(e){ VIDEOS = []; console.warn('Server nicht erreichbar', e); }
  // Hat sich an dem, was die Seite zeigt, nichts geändert (z. B. nur ein Zeitstempel im Hintergrund), nicht neu zeichnen.
  const fp = JSON.stringify([VIDEOS, IDEEN, PLAN]);
  if (fp === laden.fp) return; laden.fp = fp;
  const y = scrollY, fl = document.querySelector('.flaeche'), fy = fl ? fl.scrollTop : 0;
  zaehlen(); route();
  scrollTo(0, y); const fl2 = document.querySelector('.flaeche'); if (fl2) fl2.scrollTop = fy;
}
const esc = t => String(t??'').replace(/[&<>"]/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const sichtbar = () => (VIDEOS||[]).filter(v=>konto==='alle' || (v.marke||'unklar')===konto);
const farbeVon = m => (KONTEN.find(k=>k.id===m)||{farbe:'#9A9A9A'}).farbe;
const datumKurz = d => d ? new Date(d+'T12:00').toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'}) : '';
const neueste = l => l.slice().sort((a,b)=>String(b.datum||'').localeCompare(String(a.datum||'')));
function zaehlen(){
  const n = sichtbar().filter(v=>v.stage!=='live' && v.stage!=='skript').length;
  document.querySelectorAll('[data-b="videos"] .zahl').forEach(e=>e.remove());
  if (VIDEOS) document.querySelectorAll('.nav [data-b="videos"]').forEach(e=>e.insertAdjacentHTML('beforeend',`<span class="zahl">${n}</span>`));
}
const zeile = v => `<div class="zeile klickbar" data-video="${esc(v.id)}"><span class="punkt" style="background:${farbeVon(v.marke)}"></span><span class="t">${esc(v.titel)}</span><span class="m">${datumKurz(v.datum)}</span></div>`;
function startZeichnen(b){
  const l = sichtbar(), je = s => l.filter(v=>v.stage===s);
  const bereit = neueste(je('bereit')), roh = neueste(je('aufgenommen'));
  const aktiv = typeof sfAktivListe === 'function' ? sfAktivListe(l) : [];
  const schnittHtml = aktiv.length
    ? `<div class="sf-liste">${aktiv.map(x => sfKarteHtml(x.v, false)).join('')}</div>`
    : `<div class="liste"><div class="zeile"><span class="t" style="color:var(--grau)">Gerade läuft kein Schnitt. Sobald ein Video im Schnitt ist, siehst du hier live den Fortschritt.</span></div></div>`;
  return `<div class="titel"><div><h2>${b.name}</h2><p>Was gerade ansteht.</p></div></div>
    <div class="kennzahlen">${STUFEN.map(([s,n])=>`<button class="kz${s==='bereit'?' akzent':''}" data-b="videos"><small>${n}</small><b>${je(s).length}</b></button>`).join('')}</div>
    <h3 class="abschnitt">Gerade im Schnitt <span>· ${aktiv.length ? aktiv.length + ' aktiv (aktualisiert live)' : 'Live-Stand'}</span></h3>
    ${schnittHtml}
    <h3 class="abschnitt">Wartet auf dich <span>· bereit zum Posten</span></h3>
    <div class="liste">${bereit.slice(0,5).map(zeile).join('') || '<div class="zeile"><span class="t" style="color:var(--grau)">Nichts offen.</span></div>'}</div>
    <h3 class="abschnitt">Zuletzt aufgenommen <span>· ${roh.length} Rohaufnahmen</span></h3>
    <div class="liste">${roh.slice(0,5).map(zeile).join('')}</div>`;
}
function vkFmtVon(v){
  const fmt = String(((v.auto || {}).format) || '');
  if (/\bshort\b/i.test(fmt) && !/langvideo|longform/i.test(fmt)) return 'hoch';
  const txt = [fmt, v.take || '', v.titel || ''].join(' ');
  if (/16[:x]9|longform|quer|langvideo/i.test(txt)) return 'quer';
  if (/\b1[:x]1\b/i.test(txt)) return 'quad';
  return 'hoch';
}
function vkBilderPruefen(){
  document.querySelectorAll('.vk img[data-vk-img]').forEach(img => {
    const pruef = () => {
      if (!img.naturalWidth || !img.naturalHeight) return;
      const r = img.naturalWidth / img.naturalHeight;
      const cls = r > 1.25 ? 'quer' : (r > 0.85 && r < 1.18 ? 'quad' : 'hoch');
      img.classList.remove('hoch', 'quer', 'quad');
      img.classList.add(cls);
      const karte = img.closest('.vk');
      if (karte) { karte.classList.toggle('vk-quer', cls === 'quer'); }
    };
    if (img.complete) pruef(); else img.addEventListener('load', pruef, { once: true });
  });
}
let spaltenZu = (() => { try { return JSON.parse(localStorage.getItem('g_spalte_zu') || '{}') || {}; } catch(_){ return {}; } })();
function spalteKlappSpeichern(){ try { localStorage.setItem('g_spalte_zu', JSON.stringify(spaltenZu)); } catch(_){} }
function videosZeichnen(b){
  const l = sichtbar();
  const karte = v => {
    const sf = typeof sfInfo === 'function' && sfInfo(v).aktiv ? sfKarteHtml(v, true) : '';
    const fmt = vkFmtVon(v);
    const bildSrc = v.bild ? (typeof vbAltUrl === 'function' ? vbAltUrl(v.bild) : v.bild) : '';
    return `<div class="vk klickbar${fmt==='quer'?' vk-quer':''}" data-video="${esc(v.id)}"><div class="vk-oben">${bildSrc?`<img class="${fmt}" data-vk-img="1" loading="lazy" src="${esc(bildSrc)}" alt="">`:`<span class="ohne ${fmt}"></span>`}<div class="vk-info"><div class="t">${esc(v.titel)}</div>
      <div class="m"><span class="punkt" style="background:${farbeVon(v.marke)}"></span>${datumKurz(v.datum)}${fmt==='quer'?'<span class="vk-fmt-tag">16:9</span>':''}${v.tiktok?' · TikTok':''}${v.youtube?' · YouTube':''}</div></div></div>${sf}</div>`;
  };
  const pillen = `<div class="v-stufen-mobil" role="group" aria-label="Stufe wählen">
    <button type="button" class="${videoStufeMobil==='alle'?'an':''}" data-v-stufe="alle">Alle <span class="nv-n">${l.filter(x=>STUFEN.some(s=>s[0]===x.stage)).length}</span></button>
    ${STUFEN.map(([s,n])=>`<button type="button" class="${videoStufeMobil===s?'an':''}" data-v-stufe="${s}">${n} <span class="nv-n">${l.filter(x=>x.stage===s).length}</span></button>`).join('')}
  </div>`;
  const gezeigte = videoStufeMobil === 'alle' ? STUFEN : STUFEN.filter(([s])=>s===videoStufeMobil);
  return `<div class="titel"><div><h2>${b.name}</h2><p>${b.sub}</p></div></div>
    ${pillen}
    <div class="board">${gezeigte.map(([s,n])=>{ const v = neueste(l.filter(x=>x.stage===s)), max = offenSpalten[s]?v.length:8, zu = !!spaltenZu[s];
      return `<section class="spalte${v.length?'':' spalte-leer'}${zu?' spalte-zu':''}"><h3 data-spalte-klapp="${s}" role="button" tabindex="0" aria-expanded="${!zu}" title="${zu?'Aufklappen':'Einklappen'}"><b class="spalte-titel"><i class="spalte-pfeil" aria-hidden="true">${zu?'▸':'▾'}</i>${n}</b><span>${v.length}</span></h3>${zu ? '' : v.slice(0,max).map(karte).join('')}${!zu && v.length>max?`<button class="mehr-knopf" data-spalte="${s}">${v.length-max} weitere zeigen</button>`:''}</section>`; }).join('')}</div>`;
}

// ---------- Ideen: Idee, Entwurf, Skript ----------
const KOPF = /^\s*(?:Hook|Text|Ende)\s*(?:\([^)]*\))?\s*:/mi;
// Stufe ausdrücklich (2026-12-12, Entwurf-Werkstatt): stufe 'entwurf'/'idee' gewinnt, sonst wie bisher aus dem Text raten
const ideeArt = i => i.erledigt ? 'fertig' : i.als_skript ? 'skript' : i.stufe === 'entwurf' ? 'entwurf' : i.stufe === 'idee' ? 'idee' : KOPF.test(String(i.text||'')) ? 'entwurf' : 'idee';
const ideeTitel = i => i.titel || String(i.text||'').split('\n').map(x=>x.trim()).find(x=>x && !/^(Hook|Text|Ende)\s*:?$/i.test(x)) || 'Ohne Titel';
const ideeVorschau = i => String(i.text||'').replace(/^\s*(Hook|Text|Ende)\s*(\([^)]*\))?\s*:\s*/gmi,'').split('\n').map(x=>x.trim()).filter(Boolean).slice(1).join(' ');
const ideenSicht = () => IDEEN.filter(i=>konto==='alle' || (i.marke||'unklar')===konto);
function ideenZeichnen(b){
  // Nur offene Ideen (gedrehte stehen unter Videos); breite Kästen als Kette
  const l = ideenSicht().filter(i=>!i.erledigt).sort((a,c)=>(c.prio?1:0)-(a.prio?1:0) || String(c.geaendert||c.zeit||'').localeCompare(String(a.geaendert||a.zeit||'')));
  const fertig = ideenSicht().filter(i=>i.erledigt).length;
  const KN = [['idee','Idee','Ein Gedanke, ein Link, ein Vorbild.'],['entwurf','Entwurf','Hier baust du das Video Abschnitt für Abschnitt. Idee hierher ziehen.'],['skript','Skript','Drehbereit.']];
  // Papierkorb an jeder Karte, Auswahl-Modus in ideeblatt.js
  const gew = id => ((window.iaGewaehlt && window.iaGewaehlt.has(String(id))) ? ' gewaehlt' : '') + ((window.iaLoeschtGerade && window.iaLoeschtGerade.has(String(id))) ? ' ia-weg' : '');
  // 2026-12-12 Entwurf-Werkstatt: Idee- und Entwurf-Karten lassen sich zwischen den beiden Kästen ziehen (entwurf.js)
  const ziehbar = i => { const a = ideeArt(i); return a === 'idee' || a === 'entwurf'; };
  const karte = i => `<div class="ik klickbar${gew(i.id)}" data-idee="${esc(String(i.id))}"${ziehbar(i)?' draggable="true"':''} title="${ideeArt(i)==='entwurf'?'Werkstatt öffnen':'Öffnen und bearbeiten'}"><span class="ia-haken" aria-hidden="true"></span><span class="ia-knoepfe"><button class="ia-knopf" data-ia="loeschen" title="Löschen" aria-label="Idee löschen"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 12.5h9L17.5 7M10 11v5M14 11v5"/></svg></button></span><div class="t">${i.prio?'<span class="ik-stern" aria-label="Priorisiert">★</span> ':''}${esc(ideeTitel(i))}</div>${ideeVorschau(i)?`<div class="v">${esc(ideeVorschau(i))}</div>`:''}
    <div class="m">${i.funnel?`<span class="etikett-g">${esc(String(i.funnel).toUpperCase())}</span>`:''}${i.admin_freigabe?'<span class="etikett-o">🛡️ Admin-Freigabe</span>':ideeArt(i)==='skript'?'<span class="etikett-o">drehbereit</span>':''}${i.quelle?`<span class="etikett-g">${esc(i.quelle)}</span>`:''}<span style="margin-left:auto">${datumKurz(String(i.zeit||'').slice(0,10))}</span></div></div>`;
  const draht = t => `<div class="draht"><span class="draht-text">${t}</span></div>`;
  const knoten = ([a,n,erkl]) => { const v = l.filter(i=>ideeArt(i)===a);
    return `<section class="knoten" data-stufe="${a}"><i class="port oben"></i><i class="port unten"></i>
      <header class="knoten-kopf"><span class="knoten-nr">${n}</span><b>${v.length}</b><span class="knoten-erkl">${erkl}</span>${v.length?`<button class="ia-alle" data-ia="alle" data-ia-stufe="${a}">alle markieren</button>`:''}</header>
      <div class="knoten-inhalt">${v.map(karte).join('') || '<p class="knoten-leer">Gerade nichts hier.</p>'}</div></section>`; };
  return `<div class="titel"><div><h2>${b.name}</h2><p>Oben das Drehbereite, darunter, was noch wächst.</p></div><div class="ia-kopf"><button class="zweit-knopf" data-ia="wahl">${document.body.classList.contains('ia-wahl')?'Fertig':'Auswählen'}</button><button class="ia-plus" data-ib-neu="1"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>Neue Idee</button></div></div>
    <div class="kette">${knoten(KN[2])}${draht('↑ fertig geschrieben')}${knoten(KN[1])}${draht('↑ in die Werkstatt gezogen')}${knoten(KN[0])}${draht('↑ aus einem Impuls')}<button class="zweit-knopf ideen-impulse" data-b="impulse">Impulse öffnen: sammeln und sortieren</button></div>
    <p class="hinweis">${fertig} Ideen sind schon gedreht und stehen deshalb nicht mehr hier, sondern unter Videos.</p>`;
}
// ---------- Kalender: gepostet (grau), geplant (orange), Wochenplan ohne Video (gestrichelt) ----------
const tagVon = x => String(x||'').slice(0,10);
function termine(){
  const t = [], vs = sichtbar();
  vs.forEach(v=>{
    const g = new Set([tagVon(v.tiktok_gepostet_am), tagVon(v.youtube_gepostet_am)].filter(Boolean));
    g.forEach(d=>t.push({tag:d, art:'live', titel:v.titel, marke:v.marke, id:v.id}));
    if (v.plan && v.plan.zeit && v.stage!=='live') t.push({tag:tagVon(v.plan.zeit), art:'plan', titel:v.titel, zeit:String(v.plan.zeit).slice(11,16), marke:v.marke, id:v.id});
  });
  if (konto==='alle') PLAN.filter(e=>!e.video_id && e.tag).forEach(e=>t.push({tag:e.tag, art:'idee', titel:e.titel}));
  return t;
}
const isoTag = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
function kalenderZeichnen(b){
  const h = new Date(), erster = new Date(h.getFullYear(), h.getMonth()+monatVersatz, 1);
  const start = new Date(erster); start.setDate(1 - ((erster.getDay()+6)%7));
  const T = termine(), jeTag = {}; T.forEach(e=>(jeTag[e.tag]=jeTag[e.tag]||[]).push(e));
  const ev = e => `<div class="ev ${e.art}${e.id?' klickbar':''}" ${e.id?`data-video="${esc(e.id)}"`:''} title="${esc(e.titel)}">${e.zeit?e.zeit+' ':''}${esc(e.titel)}</div>`;
  let zellen = '';
  for (let k=0;k<42;k++){ const d = new Date(start); d.setDate(start.getDate()+k); const id = isoTag(d), l = (jeTag[id]||[]).sort((a,c)=>(a.art==='plan'?-1:1));
    zellen += `<div class="tag${d.getMonth()!==erster.getMonth()?' fremd':''}${id===isoTag(h)?' heute':''}"><div class="nr">${d.getDate()}</div>${l.slice(0,3).map(ev).join('')}${l.length>3?`<div class="ev-mehr">+${l.length-3} weitere</div>`:''}</div>`; }
  const imMonat = Object.keys(jeTag).filter(t=>t.slice(0,7)===isoTag(erster).slice(0,7)).sort();
  const liste = imMonat.map(t=>`<h3 class="abschnitt" style="margin-top:16px">${new Date(t+'T12:00').toLocaleDateString('de-DE',{weekday:'long',day:'numeric',month:'long'})}</h3>
    <div class="liste wochenliste">${jeTag[t].map(e=>`<div class="zeile${e.id?' klickbar':''}" ${e.id?`data-video="${esc(e.id)}"`:''}><span class="punkt" style="background:${e.art==='plan'?'var(--orange)':e.art==='idee'?'transparent;border:1.5px dashed var(--grau)':'#C7C7CC'}"></span><span class="t">${esc(e.titel)}</span><span class="m">${e.zeit||(e.art==='live'?'gepostet':'Wochenplan')}</span></div>`).join('')}</div>`).join('');
  const monatName = erster.toLocaleDateString('de-DE',{month:'long',year:'numeric'});
  return `<div class="titel"><div><h2>${monatName}</h2><p>${b.sub}</p></div>
    <div class="kal-kopf"><span class="kal-nav"><button class="rund" data-monat="-1" aria-label="Voriger Monat">‹</button><button class="heute-knopf" data-monat="0">Heute</button><button class="rund" data-monat="1" aria-label="Nächster Monat">›</button></span></div></div>
    <div class="monat monat-gitter"><div class="wt">${['Mo','Di','Mi','Do','Fr','Sa','So'].map(x=>`<span>${x}</span>`).join('')}</div><div class="tage">${zellen}</div></div>
    <div class="legende monat-gitter"><span><i style="background:var(--orange-hell);border:1px solid var(--orange)"></i>geplant</span><span><i style="background:rgba(28,28,30,.08)"></i>gepostet</span><span><i style="border:1px dashed var(--grau)"></i>Wochenplan ohne Video</span></div>
    <div class="nur-handy">${liste || '<p style="color:var(--grau)">In diesem Monat steht nichts.</p>'}</div>`;
}
function zeigen(id){
  const b = B.find(x=>x.id===id) || B[0];
  kopfTitel.textContent = b.name;
  const k = KONTEN.find(x=>x.id===konto);
  const ECHT = {start:startZeichnen, videos:videosZeichnen, ideen:ideenZeichnen, kalender:kalenderZeichnen};
  brueckeAus();
  if (BRUECKE[b.id]) { brueckeZeigen(b); }
  else if (ECHT[b.id] && VIDEOS){
    flaeche.innerHTML = ECHT[b.id](b) + `<p class="hinweis">Ein Klick auf ein Video öffnet sein Blatt.</p>`;
    if (b.id === 'videos') vkBilderPruefen();
  } else
  flaeche.innerHTML = `<div class="titel"><div><h2>${b.name}</h2><p>${b.sub}</p></div></div>
    <div class="raster">${b.karten.map(([t,p])=>`<article class="karte"><span class="etikett"><span class="punkt" style="background:${k.farbe}"></span>${k.name}</span><h3>${t}</h3><p>${p}</p></article>`).join('')}
    </div>
    `;
  document.querySelectorAll('[data-b]').forEach(e=>{const an=e.dataset.b===b.id; e.classList.toggle('an',an); e.setAttribute('aria-current',an?'page':'false');});
  document.querySelector('#tabbar [data-mehr]').classList.toggle('an', !HANDY.includes(b.id));
  document.title = b.name + ' – Content Command Center';
}
let letzteUebersicht = 'videos';
function route(){ const h = location.hash.slice(1) || 'start'; const gewechselt = h !== letzteRoute; letzteRoute = h;
  if (typeof nvStopp === 'function') nvStopp();
  if (gewechselt) {
    window.scrollTo(0, 0); const fl = document.querySelector('.flaeche'); if (fl) fl.scrollTop = 0;
    const ib = document.querySelector('.ib-weg.an');
    if (ib) { const zu = ib.querySelector('.ib-zu, [data-ib="abbruch"]'); if (zu) zu.click(); else { ib.classList.remove('an'); document.body.classList.remove('ib-offen'); } }
  }
  if (h.startsWith('video=')) { videoOeffnen(decodeURIComponent(h.slice(6))); blattZu(); return; }
  if (h.startsWith('altvideo=')) { altVideoOeffnen(decodeURIComponent(h.slice(9))); blattZu(); return; }
  if (h.startsWith('prompter=')) { teleprompterOeffnen(decodeURIComponent(h.slice(9)), false); blattZu(); return; }
  if (h.startsWith('kamera=')) { teleprompterOeffnen(decodeURIComponent(h.slice(7)), true); blattZu(); return; }
  vbOffenId = null; vbEdit = null; if (typeof vbKorrOffenId !== 'undefined') vbKorrOffenId = null;
  letzteUebersicht = h;
  zeigen(h); blattZu(); }
document.addEventListener('click', e=>{
  const vs = e.target.closest('[data-v-stufe]'); if (vs){ videoStufeMobil = vs.dataset.vStufe; route(); return; }
  const mo = e.target.closest('[data-monat]'); if (mo){ monatVersatz = mo.dataset.monat==='0' ? 0 : monatVersatz + Number(mo.dataset.monat); route(); return; }
  const sk = e.target.closest('[data-spalte-klapp]'); if (sk){ const k = sk.dataset.spalteKlapp; spaltenZu[k] = !spaltenZu[k]; spalteKlappSpeichern(); route(); return; }
  const sp = e.target.closest('[data-spalte]'); if (sp){ offenSpalten[sp.dataset.spalte]=1; route(); return; }
  const t = e.target.closest('[data-b]'); if (t){ location.hash = t.dataset.b; return; }
  const vd = e.target.closest('[data-video]'); if (vd){ location.hash = 'video=' + encodeURIComponent(vd.dataset.video); return; }
  const rt = e.target.closest('[data-reiter]'); if (rt){ reiterWahl(rt.dataset.reiter); return; }
  const cm = e.target.closest('[data-cmd]'); if (cm){ befehl(cm.dataset.cmd); return; }
  const nm = e.target.closest('[data-neu]'); if (nm){ neuMenueZu(); befehl(nm.dataset.neu); return; }
  if (e.target.closest('[data-mehr]')) { blatt.classList.add('offen'); blattWeg.classList.add('offen'); }
});
function blattZu(){ blatt.classList.remove('offen'); blattWeg.classList.remove('offen'); }
blattWeg.onclick = blattZu;

// Einklappen (merkt sich den Zustand)
function klappSetzen(zu){ document.body.classList.toggle('zu', zu); localStorage.setItem('g_zu', zu?'1':'0');
  klapp.setAttribute('aria-label', zu?'Seitenleiste ausklappen':'Seitenleiste einklappen'); klapp.querySelector('.txt').textContent = zu?'Ausklappen':'Einklappen'; }
klapp.onclick = () => klappSetzen(!document.body.classList.contains('zu'));
document.addEventListener('keydown', e=>{ if (e.key==='[' && !e.target.closest('input,textarea')) klapp.click(); if (e.key==='Escape'){ kontoMenue.classList.remove('offen'); blattZu(); }});
klappSetzen(localStorage.getItem('g_zu')==='1');

// Kontoauswahl
function kontoZeichnen(){
  const k = KONTEN.find(x=>x.id===konto) || KONTEN[0];
  kontoPunkt.style.background = k.farbe; kontoName.textContent = k.name;
  kontoMenue.innerHTML = KONTEN.map(x=>`<button role="menuitem" data-konto="${x.id}" class="${x.id===konto?'an':''}"><span class="punkt" style="background:${x.farbe}"></span>${x.name}</button>`).join('');
}
kontoKnopf.onclick = e => { e.stopPropagation(); const o = kontoMenue.classList.toggle('offen'); kontoKnopf.setAttribute('aria-expanded', o); };
function kontoSetzen(k){ konto = k; localStorage.setItem('g_konto', konto); kontoMenue.classList.remove('offen'); kontoZeichnen(); zaehlen(); route(); }
kontoMenue.onclick = e => { const t = e.target.closest('[data-konto]'); if (!t) return; kontoSetzen(t.dataset.konto); };
document.addEventListener('click', e=>{ if (!e.target.closest('.konto')) kontoMenue.classList.remove('offen'); });


// Reiter innerhalb eines Bereichs (nur eigene Ansichten aus bereiche.js / impulse.js)
const BRUECKE = {
  impulse: { reiter: [['Impulse', 'impulseOeffnen']] },
  einst:   { reiter: [['Design', 'lookOeffnen']] },
};
let aktReiter = {};
const NICHT_DRIN = '<p class="hinweis">Diese Funktion gehört nicht zur Vorlage.</p>';
function brueckeAus(){ document.body.classList.remove('bruecke-an'); }
function brueckeZeigen(b){
  const rs = BRUECKE[b.id].reiter, akt = aktReiter[b.id] || rs[0][1];
  flaeche.innerHTML = `<div class="titel bruecke-titel"><div><h2>${b.name}</h2><p>${b.sub}</p></div>
    ${rs.length > 1 ? `<div class="reiter-leiste">${rs.map(([n,c])=>`<button data-reiter="${c}" class="${c===akt?'an':''}">${n}</button>`).join('')}</div>` : ''}</div>
    <div class="nv-inhalt" id="nvInhalt"></div>`;
  reiterZeigen(akt);
}
function reiterZeigen(cmd){
  const el = document.getElementById('nvInhalt');
  if (typeof nvHat === 'function' && nvHat(cmd)) nvZeigen(cmd, el); else el.innerHTML = NICHT_DRIN;
}
function reiterWahl(cmd){
  const id = (location.hash.slice(1) || 'start'); aktReiter[id] = cmd;
  document.querySelectorAll('[data-reiter]').forEach(x=>x.classList.toggle('an', x.dataset.reiter===cmd));
  reiterZeigen(cmd);
}
function befehl(cmd){
  if (cmd === 'ideeNeu') { if (typeof window.ideeNeuOeffnen === 'function') { window.ideeNeuOeffnen(); return; } location.hash = 'ideen'; return; }
  if (cmd === 'impulsNeu') { location.hash = 'impulse'; return; }
  if (cmd === 'uploadOeffnen') { location.hash = 'videos'; return; }
  kopfTitel.textContent = 'Nicht enthalten';
  flaeche.innerHTML = `<div class="titel"><div><h2>Nicht enthalten</h2></div><button class="zweit-knopf" data-zurueck="1">← Zurück</button></div>${NICHT_DRIN}`;
}
// Video-Blatt: siehe videoblatt.js
function videoOeffnen(id){
  kopfTitel.textContent = 'Video'; brueckeAus();
  document.querySelectorAll('[data-b]').forEach(e=>{const an=e.dataset.b==='videos'; e.classList.toggle('an',an); e.setAttribute('aria-current',an?'page':'false');});
  if (!VIDEOS) { flaeche.innerHTML = '<p class="hinweis">Lädt …</p>'; return; }
  const v = VIDEOS.find(x=>x.id===id);
  if (!v) { altVideoOeffnen(id); return; }   // z. B. verworfen: nur im bisherigen Blatt
  document.title = (v.titel || 'Video') + ' – Content Command Center';
  vbZeichnen(v);
}
function altVideoOeffnen(id){
  kopfTitel.textContent = 'Video';
  flaeche.innerHTML = `<div class="titel"><div><h2>Video nicht gefunden</h2></div><button class="zweit-knopf" data-zurueck="uebersicht">← Zurück</button></div><p class="hinweis">Dieses Video ist entfernt oder gibt es nicht.</p>`;
}
function teleprompterOeffnen(){ befehl('teleprompter'); }
window.teleprompterMitIdee = function(id, mitKamera){
  location.hash = (mitKamera ? 'kamera=' : 'prompter=') + encodeURIComponent(String(id));
};
document.addEventListener('click', e=>{
  const z = e.target.closest('[data-zurueck]');
  if (!z) return;
  const ziel = z.dataset.zurueck;
  if (ziel === 'uebersicht') { location.hash = letzteUebersicht || 'videos'; return; }
  if (ziel && ziel !== '1') { location.hash = ziel; return; }
  if (history.length > 1) history.back(); else location.hash = 'start';
});
// „+ Neu“: kleines Menü
const NEU = [['ideeNeu','Idee','In den Ideen-Speicher'], ['impulsNeu','Impuls','Sammeln, bevor es eine Idee wird'], ['uploadOeffnen','Hochladen','Rohaufnahme ins Board (Videos)']];
const neuMenue = document.createElement('div'); neuMenue.className = 'neu-menue'; neuMenue.setAttribute('role','menu');
neuMenue.innerHTML = NEU.map(([c,n,u])=>`<button role="menuitem" data-neu="${c}"><b>${n}</b><span>${u}</span></button>`).join('');
document.body.appendChild(neuMenue);
function neuMenueZu(){ neuMenue.classList.remove('offen'); }
document.querySelector('.neu').addEventListener('click', e=>{ e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect();
  neuMenue.style.top = (r.bottom + 8) + 'px'; neuMenue.style.right = Math.max(12, innerWidth - r.right) + 'px'; neuMenue.classList.toggle('offen'); });
document.addEventListener('click', e=>{ if (!e.target.closest('.neu-menue') && !e.target.closest('.neu')) neuMenueZu(); });
// Frische Daten: alle 5 s die winzige Änderungsprüfung, bei Änderung neu laden (nur die eigenen Ansichten)
let versionAlt = null;
setInterval(async ()=>{
  // Nur die Versionskennung vergleichen (nicht die ganze Antwort), sonst zeichnet sich die Seite ständig neu.
  try { const roh = await (await fetch('/api/version', {cache:'no-store'})).text(); let v = roh; try { v = JSON.parse(roh).v || roh; } catch (_) {}
    if (versionAlt !== null && v !== versionAlt && !document.body.classList.contains('bruecke-an') && !vbBeschaeftigt() && !(typeof anmBeschaeftigt === 'function' && anmBeschaeftigt()) && !(typeof nvBeschaeftigt === 'function' && nvBeschaeftigt()) && !(window.ibBeschaeftigt && window.ibBeschaeftigt())) { versionAlt = v; laden(); return; }
    if (versionAlt === null) versionAlt = v;   // beschäftigt: Änderung merken, beim nächsten ruhigen Moment laden
  } catch (e) {}
}, 5000);

kontoZeichnen();
addEventListener('hashchange', route);
route();
laden();
