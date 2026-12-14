/* Animationen mit GSAP.
   GSAP liegt lokal in lib/gsap.min.js (npm gsap 3.15.1, kostenlose Standardlizenz von GreenSock). Nur Vorschau.
   1. Farbwelle: Jeder Klick auf eine Karte, einen Kasten-Kopf, eine Kennzahl oder einen Menüpunkt löst eine Welle in der Akzentfarbe aus.
   2. Kasten-Kopf (Skript, Entwurf, Idee): Der Kasten leuchtet in der Akzentfarbe auf, die Zahl hüpft, die Karten laufen als Welle durch.
   3. Ideen-Blatt: wächst aus der angeklickten Karte heraus und schrumpft beim Schließen dorthin zurück.
   4. Seitenwechsel: Inhalte gleiten kurz versetzt herein.
   Wer in Windows „Animationen anzeigen“ ausgeschaltet hat, bekommt keine Bewegung. */
(function(){
  if (typeof gsap === 'undefined') return;
  gsap.ticker.lagSmoothing(0);   // bei ruckelndem Rechner nach Uhrzeit fertig werden, nicht nachziehen
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || localStorage.getItem('g_anim') === 'aus';   // Schalter in Einstellungen → Design
  const akzent = () => getComputedStyle(document.documentElement).getPropertyValue('--l-akzent').trim()
    || getComputedStyle(document.documentElement).getPropertyValue('--orange').trim() || '#F26B1D';

  // ---------- 1. Farbwelle ----------
  const WELLE = '.ik, .knoten-kopf, .kz, .vk, .zeile.klickbar, .leiste .nav button, .tabbar button, .neu, .zweit-knopf, .reiter-leiste button, .vb-seg button';
  document.addEventListener('pointerdown', e => {
    if (still) return;
    const el = e.target.closest(WELLE); if (!el) return;
    const r = el.getBoundingClientRect(), d = Math.max(r.width, r.height) * 2.4;
    const s = document.createElement('span');
    s.className = 'anim-welle';
    s.style.cssText = `left:${e.clientX - r.left - d/2}px;top:${e.clientY - r.top - d/2}px;width:${d}px;height:${d}px;background:${akzent()}`;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.classList.add('anim-traeger'); el.appendChild(s);
    gsap.fromTo(s, {scale:0, opacity:.32}, {scale:1, opacity:0, duration:.65, ease:'power2.out', onComplete:()=>s.remove()});
    gsap.fromTo(el, {scale:1}, {scale:.975, duration:.09, yoyo:true, repeat:1, ease:'power1.inOut', clearProps:'scale'});
  }, {passive:true});

  // ---------- 2. Kasten-Kopf ----------
  document.addEventListener('click', e => {
    const kopf = e.target.closest('.knoten-kopf'); if (!kopf || still) return;
    const kasten = kopf.closest('.knoten'), farbe = akzent();
    gsap.fromTo(kasten, {boxShadow:`0 0 0 0px ${farbe}`}, {boxShadow:`0 0 0 3px ${farbe}`, duration:.22, yoyo:true, repeat:1, ease:'power2.out', clearProps:'boxShadow'});
    const zahl = kopf.querySelector('b');
    if (zahl) gsap.fromTo(zahl, {scale:1}, {scale:1.6, color:farbe, duration:.18, yoyo:true, repeat:1, ease:'back.out(3)', clearProps:'scale,color'});
    const karten = kasten.querySelectorAll('.ik');
    gsap.fromTo(karten, {y:0}, {y:-8, duration:.16, yoyo:true, repeat:1, ease:'power2.out', stagger:.04, clearProps:'transform'});
    gsap.fromTo(karten, {outlineColor:'transparent'}, {outline:`2px solid ${farbe}`, duration:.16, yoyo:true, repeat:1, stagger:.04, clearProps:'outline'});
  });

  // ---------- 3. Ideen-Blatt ----------
  function rechteck(von, nach){
    const a = von.getBoundingClientRect(), b = nach.getBoundingClientRect();
    return {x: a.left - b.left, y: a.top - b.top, sx: a.width / b.width, sy: a.height / b.height};
  }
  window.ANIM = {
    blattAuf(quelle, blatt, weg){
      if (!blatt) return;
      blatt.style.transition = 'none'; weg.style.transition = 'none';
      gsap.killTweensOf([blatt, weg]);
      gsap.set(weg, {opacity:1});
      if (still){ gsap.set(blatt, {clearProps:'transform,opacity'}); return; }
      gsap.fromTo(weg, {backgroundColor:'rgba(15,15,20,0)'}, {backgroundColor:'rgba(15,15,20,.42)', duration:.35, ease:'power1.out', clearProps:'backgroundColor'});
      if (quelle && document.contains(quelle)){
        const r = rechteck(quelle, blatt);
        gsap.fromTo(blatt, {x:r.x, y:r.y, scaleX:r.sx, scaleY:r.sy, transformOrigin:'0 0', opacity:.6},
          {x:0, y:0, scaleX:1, scaleY:1, opacity:1, duration:.5, ease:'expo.out', clearProps:'transform,opacity'});
      } else {
        gsap.fromTo(blatt, {y:24, scale:.96, opacity:0}, {y:0, scale:1, opacity:1, duration:.4, ease:'expo.out', clearProps:'transform,opacity'});
      }
      gsap.fromTo(blatt.querySelectorAll('.ib-kopf, .ib-titel, .ib-text, .ib-fuss'), {opacity:0, y:10}, {opacity:1, y:0, duration:.35, delay:.14, stagger:.05, ease:'power2.out', clearProps:'opacity,transform'});
      const art = blatt.querySelector('.ib-art');
      if (art) gsap.fromTo(art, {scale:.4}, {scale:1, duration:.5, delay:.2, ease:'back.out(2.5)', clearProps:'scale'});
    },
    blattZu(ziel, blatt, weg, fertig){
      if (!blatt || still){ fertig(); return; }
      gsap.killTweensOf([blatt, weg]);
      const tl = gsap.timeline({onComplete:()=>{ gsap.set([blatt, weg], {clearProps:'all'}); fertig(); }});
      if (ziel && document.contains(ziel) && ziel.getBoundingClientRect().height > 0){
        const r = rechteck(ziel, blatt);
        tl.to(blatt, {x:r.x, y:r.y, scaleX:r.sx, scaleY:r.sy, transformOrigin:'0 0', opacity:.3, duration:.32, ease:'power3.in'}, 0);
        tl.add(() => { gsap.fromTo(ziel, {scale:1}, {scale:1.03, duration:.14, yoyo:true, repeat:1, ease:'power1.out', clearProps:'scale'}); }, .28);
      } else {
        tl.to(blatt, {y:20, scale:.96, opacity:0, duration:.22, ease:'power2.in'}, 0);
      }
      tl.to(weg, {backgroundColor:'rgba(15,15,20,0)', duration:.3, ease:'power1.in'}, 0);
    }
  };

  // ---------- 4. Seitenwechsel wie die Webseite ----------
  // Bewegt wird über eigene CSS-Variablen (translate/scale), nicht transform,
  // damit Hover-Effekte der Karten bleiben. a) Was beim Öffnen sichtbar ist, kommt deutlich aus der Tiefe herein.
  // b) Was darunter liegt, hängt am Scrollweg (ScrollTrigger, scrub 0,4: vor und zurück), Karten nacheinander.
  const ST = window.ScrollTrigger; if (ST) gsap.registerPlugin(ST);
  const css = document.createElement('style');
  css.textContent = `@property --gs-y{syntax:'<length>';inherits:false;initial-value:0px}
    @property --gs-s{syntax:'<number>';inherits:false;initial-value:1}
    .gs-b{translate:0 var(--gs-y);scale:var(--gs-s)}`;
  document.head.appendChild(css);
  // Nach einem Seitenwechsel wird 1,8 s lang alles animiert, was neu auf die Fläche kommt (Inhalte laden oft nachträglich).
  // Danach nicht mehr, damit Speichern oder Neuzeichnen auf derselben Seite nichts erneut einblendet.
  let letzterBereich = null, fensterBis = 0, gesehen = new WeakSet(), scrollAnim = [];
  const sichtbar = el => el.getBoundingClientRect().top < innerHeight * .92;
  const neu = els => els.filter(e => e.isConnected && !gesehen.has(e)).map(e => (gesehen.add(e), e));
  function hereingleiten(){
    if (still) return;
    const f = document.querySelector('.flaeche'); if (!f) return;
    const bereich = location.hash.split('=')[0];
    if (bereich !== letzterBereich) {
      letzterBereich = bereich; fensterBis = Date.now() + 1800; gesehen = new WeakSet();
      scrollAnim.forEach(a => { if (a.scrollTrigger) a.scrollTrigger.kill(); a.kill(); }); scrollAnim = [];
    }
    if (Date.now() > fensterBis) return;
    scrollAnim = scrollAnim.filter(a => { const t = a.scrollTrigger && a.scrollTrigger.trigger; if (t && !t.isConnected) { a.scrollTrigger.kill(); a.kill(); return false; } return true; });
    // Überschrift samt Unterzeile: aus der Tiefe, wird scharf
    const kopf = neu([...f.querySelectorAll(':scope > .titel, :scope > header')].slice(0, 3));
    kopf.forEach(t => t.classList.add('gs-b'));
    if (kopf.length) gsap.fromTo(kopf, {'--gs-y':'34px', opacity:0, filter:'blur(6px)'}, {'--gs-y':'0px', opacity:1, filter:'blur(0px)', duration:.75, stagger:.07, ease:'power3.out', clearProps:'filter'});
    // Kästen und Karten
    const GEZIELT = '.kz, .knoten, .draht, .spalte, .liste, .vb-karte, .nv-karte, .bereich-kasten, .kachel';
    // Seiten ohne diese Bausteine (z. B. Analyse, Eingang): ihre großen Blöcke direkt unter der Fläche
    const bloecke = [...f.children].filter(c => !c.matches('.titel, header, script, style') && c.offsetHeight > 40 && !c.querySelector(GEZIELT + ', .ik, .vk'));
    const kaesten = neu([...f.querySelectorAll(GEZIELT), ...bloecke]);
    const karten = neu([...f.querySelectorAll('.ik, .vk, .zeile')].filter(k => !kaesten.includes(k)));
    if (!kaesten.length && !karten.length) return;
    const oben = [], unten = [];
    [...kaesten, ...karten].forEach(el => { el.classList.add('gs-b'); (sichtbar(el) ? oben : unten).push(el); });
    const obenK = oben.filter(e => kaesten.includes(e)), obenC = oben.filter(e => !kaesten.includes(e));
    const stK = Math.min(.08, .32 / Math.max(1, obenK.length));
    const stC = Math.min(.04, .28 / Math.max(1, obenC.length));
    gsap.fromTo(obenK, {'--gs-y':'40px', '--gs-s':.97, opacity:0}, {'--gs-y':'0px', '--gs-s':1, opacity:1, duration:.55, delay:.06, stagger:stK, ease:'expo.out'});
    gsap.fromTo(obenC.slice(0, 40), {'--gs-y':'28px', '--gs-s':.96, opacity:0}, {'--gs-y':'0px', '--gs-s':1, opacity:1, duration:.5, delay:.12, stagger:stC, ease:'expo.out'});
    if (!ST || !matchMedia('(min-width: 821px)').matches) {   // Handy: kein Scrub, nur kurz herein
      gsap.fromTo(unten.slice(0, 40), {'--gs-y':'30px', opacity:0}, {'--gs-y':'0px', opacity:1, duration:.6, stagger:.04, ease:'power2.out'});
      return;
    }
    // Darunter: am Scrollweg. Karten in einer Reihe nacheinander (gleiche Elternreihe = eine Gruppe)
    const gruppen = new Map();
    unten.forEach(el => { const k = kaesten.includes(el) ? el : el.parentElement; if (!gruppen.has(k)) gruppen.set(k, []); gruppen.get(k).push(el); });
    gruppen.forEach((els, ausloeser) => {
      scrollAnim.push(gsap.fromTo(els, {'--gs-y':'70px', '--gs-s':.96, opacity:0}, {'--gs-y':'0px', '--gs-s':1, opacity:1, stagger:.12, ease:'power2.out',
        scrollTrigger:{trigger:ausloeser, start:'top 94%', end:'top 52%', scrub:.4}}));
    });
    ST.refresh();
  }
  const beobachter = new MutationObserver(() => { clearTimeout(hereingleiten.t); hereingleiten.t = setTimeout(hereingleiten, 40); });
  function anhaengen(){ const f = document.querySelector('.flaeche'); if (f){ beobachter.observe(f, {childList:true, subtree:true}); hereingleiten(); } else setTimeout(anhaengen, 100); }
  anhaengen();

  // ---------- 5. Seitenleiste beim Laden ----------
  if (!still) setTimeout(() => {
    const nav = document.querySelectorAll('.leiste .marke, .leiste .nav button, .leiste .nav a');
    gsap.fromTo(nav, {x:-14, opacity:0}, {x:0, opacity:1, duration:.55, stagger:.035, ease:'power3.out', clearProps:'transform,opacity'});
  }, 60);
})();
