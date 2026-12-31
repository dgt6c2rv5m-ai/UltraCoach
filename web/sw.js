const CACHE='ultracoach-shell-v42';
const ASSETS=['./','./index.html','./style.css','./config.js','./manifest.webmanifest','./assets/runningmattes-infinity-track.svg','./assets/runningmattes-infinity-track-mono.svg','./assets/runningmattes-logo.svg','./assets/runningmattes-logo-mono.svg','./google-oauth-callback.html','./wellness-oauth-callback.html'];
self.addEventListener('install',event=>event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(ASSETS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key.startsWith('ultracoach-shell-')&&key!==CACHE).map(key=>caches.delete(key)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',event=>{
 if(event.request.method!=='GET'||new URL(event.request.url).origin!==location.origin)return;
 const url=new URL(event.request.url);
 const refreshFirst=event.request.mode==='navigate'||url.pathname.endsWith('/index.html')||url.pathname.endsWith('/app.js')||url.pathname.endsWith('/config.js')||url.pathname.endsWith('/style.css');
 if(refreshFirst){
  event.respondWith(fetch(event.request).then(response=>{if(response.ok){const copy=response.clone();caches.open(CACHE).then(cache=>cache.put(event.request,copy));}return response;}).catch(()=>caches.match(event.request).then(cached=>cached||caches.match('./index.html'))));
 }else{
  event.respondWith(caches.match(event.request).then(cached=>cached||fetch(event.request)));
 }
});