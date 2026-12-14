/* Geteiltes Token (Datei .ccc-token neben server.py). Der Server nimmt Schreibanfragen nur mit Kopf X-CCC-Token an.
   Diese Datei wird als erste geladen: Sie holt das Token einmal über api/config (fremde Seiten können das nicht lesen)
   und hängt es an jeden fetch- und XMLHttpRequest-Aufruf an die eigene Adresse, der nicht GET ist.
   So muss keine andere Datei das Token selbst kennen. */
(function () {
  let token = '';
  const bereit = fetch('/api/config', { cache: 'no-store' }).then(r => r.json()).then(c => { token = c.token || ''; window.CCC_KONFIG = c; return c; })
    .catch(() => ({}));
  window.CCC_BEREIT = bereit;
  const eigen = u => { try { return new URL(u, location.href).origin === location.origin; } catch (_) { return false; } };

  const fetchAlt = window.fetch.bind(window);
  window.fetch = async function (eingabe, opt) {
    opt = opt || {};
    const url = typeof eingabe === 'string' ? eingabe : (eingabe && eingabe.url) || '';
    const methode = String(opt.method || (eingabe && eingabe.method) || 'GET').toUpperCase();
    if (methode !== 'GET' && methode !== 'HEAD' && eigen(url)) {
      await bereit;
      if (token) {
        const h = new Headers(opt.headers || (eingabe && eingabe.headers) || {});
        h.set('X-CCC-Token', token);
        opt = Object.assign({}, opt, { headers: h });
      }
    }
    return fetchAlt(eingabe, opt);
  };

  const oeffnen = XMLHttpRequest.prototype.open, senden = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function (methode, url) { this.__ccc = String(methode).toUpperCase() !== 'GET' && eigen(url); return oeffnen.apply(this, arguments); };
  XMLHttpRequest.prototype.send = function () { if (this.__ccc && token) this.setRequestHeader('X-CCC-Token', token); return senden.apply(this, arguments); };
})();
