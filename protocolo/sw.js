// sw.js — App "Revisión de protocolo". Primero la red (así siempre se ve la última versión
// publicada); si no hay conexión, lo último guardado. Solo guarda archivos de este sitio.
var PA_CACHE = "ceot-protocolo-v1";

self.addEventListener("install", function(e) { self.skipWaiting(); });
self.addEventListener("activate", function(e) {
  e.waitUntil(caches.keys().then(function(ks) {
    return Promise.all(ks.filter(function(k){ return k.indexOf("ceot-protocolo-") === 0 && k !== PA_CACHE; }).map(function(k){ return caches.delete(k); }));
  }).then(function(){ return self.clients.claim(); }));
});
self.addEventListener("fetch", function(e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(fetch(req).then(function(res) {
    if (res && res.ok) { var copia = res.clone(); caches.open(PA_CACHE).then(function(c){ c.put(req, copia); }); }
    return res;
  }).catch(function() {
    return caches.match(req, { ignoreSearch: true }).then(function(r){ return r || caches.match("./"); });
  }));
});
