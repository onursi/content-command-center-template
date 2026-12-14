// Beide Einstiege laden die Farbwahl vor dem ersten Zeichnen.
(() => {
  const root = document.documentElement;
  const glas = document.currentScript.hasAttribute('data-glas');
  const adresse = new URL(location.href);
  const speicher = localStorage;
  // Leiste, Grund, Karte, Akzent und Schrift, Markierung und Schrift, Haupttext
  const paletten = {0:['#1C1C1E','#F4F4F6','#FFFFFF','#F26B1D','#fff','#F26B1D','#fff','#1C1C1E'],
1:['#1C1C1C','#F3ECE1','#FBF7F0','#B3261E','#fff','#B3261E','#fff','#1C1C1C'],
2:['#0F3E47','#F2F8F9','#FFFFFF','#E9774D','#fff','#FFA47B','#0F2A30','#0F2A30'],
3:['#1D392C','#F6EFE3','#FBF7EF','#7651F2','#fff','#BFAEF6','#1D2A22','#1D2A22'],
4:['#14213E','#F8F2E8','#FDFAF4','#EC5F42','#fff','#EC5F42','#fff','#14213E'],
5:['#2B5FB0','#EEF4FC','#FFFFFF','#F57D1F','#fff','#FFB8C5','#1C2433','#1C2433'],
6:['#3E73C4','#F3F2FB','#FFFFFF','#E48A66','#fff','#F9CDBB','#1F2A3D','#1F2A3D'],
7:['#1B1D1F','#F6F7F5','#FFFFFF','#FAC62B','#1B1D1F','#FAC62B','#1B1D1F','#1B1D1F'],
8:['#111111','#F7F9EE','#FFFFFF','#D93A82','#fff','#CAEF35','#111111','#111111'],
9:['#5A3A1C','#FAF3E6','#FFFBF3','#F5B53A','#3A2612','#FECB61','#3A2612','#3A2612'],
10:['#050A1C','#F2F6F8','#FFFFFF','#2CD47F','#050A1C','#5EE6A0','#050A1C','#0A1226'],
11:['#0B2A99','#F7F6F3','#FFFFFF','#FF7E14','#fff','#FF9A3D','#0A1A55','#0A1A55'],
12:['#5C3A3C','#F8F3F6','#FFFFFF','#8A5A7E','#fff','#D3B4DD','#3A2427','#3A2427'],
13:['#0F1014','#F4F4F2','#FFFFFF','#C3EC4A','#0F1014','#C3EC4A','#0F1014','#0F1014']};
  const namen = ['Standard','Bordeaux','Petrol','Wald','Navy','Abend','Puder','Graphit','Limette','Gold','Polar','Kobalt','Mauve','Studio','Poster','Nacht','Editorial','Blüte','Ring','Zuhause','Lauf','Tennis','Padel','Schnitt','Geist','Talente','Kreativ','Elektro','Garage','Startup','Finanz','Energie'];
  const farben = {14:['#FFF3E6','#0F5A3C','#F2611D'],
    15:['#0B0B12','#101019','#6C4BFF'],
    16:['#E6F1F8','#0F2A50','#E8546C'],
    17:['#F2E7E2','#3B1E29','#FE2E89'],
    18:['#EDEBE7','#0E0E10','#E2121B'],
    19:['#E8DFCF','#11241D','#FE7A19'],
    20:['#F6F6F9','#383E43','#88D6FD'],
    21:['#021638','#2981E2','#DF1C9B'],
    22:['#EEF1F4','#082541','#CFEF00'],
    23:['#21232E','#105BFF','#FE8500'],
    24:['#F0F0F0','#573EFF','#FF6AD3'],
    25:['#171F44','#74FFED','#FE81D1'],
    26:['#F6D906','#121212','#8B3DFF'],
    27:['#030407','#1558C9','#D4FF1F'],
    28:['#171717','#0B2A1C','#B3121E'],
    29:['#F3EEE3','#111111','#D9541E'],
    30:['#0F1B3D','#0A1430','#FF3D8B'],
    31:['#1E1E1C','#D8CBB3','#2F6BFF']};
  for (const [id, palette] of Object.entries(paletten)) {
    farben[id] = [palette[1], palette[0], palette[3]];
  }
  const gueltig = wert => wert !== null && Object.hasOwn(farben, wert);
  const vorgabe = adresse.searchParams.get('stil');
  if (gueltig(vorgabe)) speicher.setItem('g_stil', vorgabe);
  const glasWahl = adresse.searchParams.get('glas');
  if (glas && ['an', 'aus'].includes(glasWahl)) speicher.setItem('g_glas', glasWahl);
  const gespeichert = speicher.getItem('g_stil');
  const stil = gueltig(gespeichert) ? gespeichert : '0';
  const nativ = glas && speicher.getItem('g_glas') === 'aus';
  const palette = paletten[stil];
  if (!palette) root.classList.add('look', 'look-' + stil);
  if (nativ || (!glas && palette)) root.classList.add('look', 'nativ');
  if (glas && !nativ && palette && stil !== '0') root.classList.add('stil-' + stil);

  if (palette && (!glas || nativ)) {
    const c = palette;
    const werte = {'--l-leiste-bg':c[0],
    '--l-bg':c[1],
    '--l-flaeche':c[2],
    '--l-akzent':c[3],
    '--l-akzent-text':c[4],
    '--l-an-bg':c[5],
    '--l-an-text':c[6],
    '--l-text':c[7],
  '--l-text2':'color-mix(in srgb,'+c[7]+' 72%,transparent)',
    '--l-grau':'color-mix(in srgb,'+c[7]+' 55%,'+c[1]+')',
    '--l-linie':'color-mix(in srgb,'+c[7]+' 11%,transparent)',
  '--l-rand':'1px solid color-mix(in srgb,'+c[7]+' 11%,transparent)',
    '--l-schatten':'0 1px 2px color-mix(in srgb,'+c[7]+' 8%,transparent)',
    '--l-schatten-klein':'none',
    '--l-r':'12px',
  '--l-spalte':'color-mix(in srgb,'+c[7]+' 4%,'+c[1]+')',
    '--l-spalten-rand':'1px solid color-mix(in srgb,'+c[7]+' 8%,transparent)',
  '--l-leiste-rand':'0',
    '--l-leiste-text':'#fff',
    '--l-leiste-text2':'rgba(255,255,255,.78)',
    '--l-leiste-grau':'rgba(255,255,255,.5)',
    '--l-leiste-hover':'rgba(255,255,255,.08)',
    '--l-leiste-linie':'rgba(255,255,255,.13)',
  '--l-an-tab':c[5],
    '--l-knopf-schatten':'none',
    '--l-knopf-rand':'0',
    '--l-muster':'linear-gradient(transparent,transparent)',
  '--l-titel-font':'inherit',
    '--l-titel-stil':'normal',
    '--l-titel-gewicht':'750',
    '--l-titel-abstand':'-.02em',
    '--l-titel-gross':'none'};
    for (const [name, wert] of Object.entries(werte)) root.style.setProperty(name, wert);
  }

  // Auf gefüllten Dashboard-Knöpfen die Palette beibehalten, wenn der Text gut lesbar ist.
  if (!glas) {
    const helligkeit = hex => {
      let rgb = hex.trim().slice(1);
      if (rgb.length === 3) rgb = [...rgb].map(zeichen => zeichen + zeichen).join('');
      const linear = rgb.match(/../g).map(paar => {
        const kanal = parseInt(paar, 16) / 255;
        return kanal <= 0.04045 ? kanal / 12.92 : ((kanal + 0.055) / 1.055) ** 2.4;
      });
      return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
    };
    const stilwerte = getComputedStyle(root);
    for (const [grund, schrift] of [['--l-an-bg', '--l-an-text'], ['--l-akzent', '--l-akzent-text']]) {
      const bg = helligkeit(stilwerte.getPropertyValue(grund));
      const fg = helligkeit(stilwerte.getPropertyValue(schrift));
      if ((Math.max(bg, fg) + 0.05) / (Math.min(bg, fg) + 0.05) < 4.5) {
        root.style.setProperty(schrift, bg > 0.179 ? '#000' : '#fff');
      }
    }
  }

  window.STILE = {
    namen, farben, akt: stil, glas, nativ,
    setzen(stilWahl, modus) {
      if (gueltig(stilWahl)) speicher.setItem('g_stil', String(stilWahl));
      if (glas && ['an', 'aus'].includes(modus)) speicher.setItem('g_glas', modus);
      const ziel = new URL(location.href);
      ziel.searchParams.delete('stil');
      if (glas) ziel.searchParams.delete('glas');
      if (ziel.href !== location.href) location.replace(ziel.href);
      else location.reload();
    }
  };
})();
