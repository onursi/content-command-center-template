// =====================================================================================================
// Eigene Ansichten innerhalb eines Bereichs (Reiter): kern.js ruft nvHat(cmd) und nvZeigen(cmd, el).
// Lesen und Schreiben über /api/… (nvHole, nvSchick). Wird vor kern.js geladen.
// Hier: die Helfer und Einstellungen › Design. Impulse stehen in impulse.js.
// =====================================================================================================
const NV = {};                       // Befehl aus BRUECKE → Zeichner
let nvAkt = null, nvUhr = null, nvEl = null;
const nvZ = n => (n === null || n === undefined || n === '') ? '–' : Number(n).toLocaleString('de-DE');
const nvPf = { tiktok: 'TikTok', youtube: 'YouTube', instagram: 'Instagram' };
const nvLink = u => /^https?:\/\//i.test(String(u || '')) ? u : '#';
const nvAltUrl = u => { const s = String(u || ''); if (!s) return ''; if (/^(https?:)?\/\//i.test(s)) return s; return '/' + s.replace(/^\/+/, '').replace(/^alt\//, ''); };

function nvHat(cmd){ return !!NV[cmd]; }
function nvStopp(){ clearTimeout(nvUhr); nvUhr = null; nvAkt = null; nvEl = null; }
function nvZeigen(cmd, el){ nvStopp(); nvAkt = cmd; nvEl = el; NV[cmd].zeigen(el); }
function nvNoch(cmd){ return nvAkt === cmd && nvEl && document.body.contains(nvEl); }
// Während jemand tippt oder etwas aufgeklappt bearbeitet, nicht von außen neu zeichnen (kern.js fragt das ab)
function nvBeschaeftigt(){ const a = document.activeElement; return !!(nvAkt && a && nvEl && nvEl.contains(a) && /INPUT|TEXTAREA|SELECT/.test(a.tagName)); }
function nvNachfrage(cmd, ms, fn){ clearTimeout(nvUhr); nvUhr = setTimeout(()=>{ if (!nvNoch(cmd)) return; if (document.visibilityState !== 'visible') return nvNachfrage(cmd, ms, fn); fn(); }, ms); }

async function nvHole(pfad){
  const r = await fetch('/api/' + pfad, {cache:'no-store'});
  if (!r.ok) throw new Error('Nicht erreichbar (' + r.status + ')');
  return r.json();
}
// Schreiben. Fehler: Meldung des Servers zeigen; 409 heißt „jemand anders war schneller“ → neu laden
async function nvSchick(pfad, daten){
  const r = await fetch('/api/' + pfad, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(daten)});
  const d = await r.json().catch(()=>({}));
  if (!r.ok || d.ok === false) { const e = new Error(d.fehler || (r.status === 409 ? 'Inzwischen geändert – ich lade neu.' : 'Ging nicht (' + r.status + ')')); e.status = r.status; throw e; }
  return d;
}
const nvKopf = (titel, zusatz='') => `<div class="nv-kopfzeile"><h3>${titel}</h3>${zusatz}</div>`;
const nvSeg = (attr, liste, akt) => `<div class="vb-seg nv-seg">${liste.map(([w,t])=>`<button ${attr}="${w}" class="${w===akt?'an':''}">${t}</button>`).join('')}</div>`;
const nvLeer = t => `<div class="nv-leer">${t}</div>`;

// ------------------------------------------------ Einstellungen: Design und Animationen ------------------------------------------------
// Die Wahl merkt sich der Browser (localStorage g_stil, g_anim).
function stKarte(i){
  const S = window.STILE, f = S.farben[i] || ['#eee','#333','#999'], an = String(i) === String(S.akt);
  return `<button class="vb-karte st-karte${an ? ' an' : ''}" data-st-stil="${i}" aria-pressed="${an}" title="${esc(S.namen[i])}">
    <span class="st-probe" style="background:${f[0]}"><i style="background:${f[1]}"></i><b style="background:${f[2]}"></b></span>
    <span class="st-name">${i ? i + ' ' : ''}${esc(S.namen[i])}${an ? ' <small>aktiv</small>' : ''}</span></button>`;
}
function stZeichnen(){
  const S = window.STILE;
  if (!S) { nvEl.innerHTML = nvLeer('Die Farbwelten konnten nicht geladen werden.'); return; }
  const glasStile = S.namen.map((_, i)=>i).filter(i=>i <= 13), looks = S.namen.map((_, i)=>i).filter(i=>i >= 14);
  const animAus = localStorage.getItem('g_anim') === 'aus';
  nvEl.innerHTML = `
    <section class="nv-abschnitt">${nvKopf('Farben <span class="nv-n">' + glasStile.length + '</span>')}<div class="st-gitter">${glasStile.map(stKarte).join('')}</div></section>
    <section class="nv-abschnitt">${nvKopf('Looks <span class="nv-n">' + looks.length + '</span>')}<div class="st-gitter">${looks.map(stKarte).join('')}</div></section>
    <section class="vb-karte nv-abschnitt">${nvKopf('Animationen', nvSeg('data-st-anim', [['an','An'],['aus','Aus']], animAus ? 'aus' : 'an'))}
      <p class="nv-klein">Farbwelle beim Klicken, Aufleuchten bei Skript, Entwurf und Idee, Ideen-Fenster wächst aus der Karte. Läuft in jedem Design, immer in dessen Akzentfarbe. Wer in Windows „Animationen anzeigen“ ausgeschaltet hat, bekommt keine Bewegung.</p></section>`;
}
NV.lookOeffnen = { zeigen(el){ stZeichnen(); } };
document.addEventListener('click', e=>{
  if (!window.STILE) return;
  const k = e.target.closest('[data-st-stil]'); if (k) { window.STILE.setzen(k.dataset.stStil, null); return; }
  const a = e.target.closest('[data-st-anim]'); if (a) { localStorage.setItem('g_anim', a.dataset.stAnim); location.reload(); }
});

