// Bump the release whenever a cached file changes.
const release="bok-en-hr-v5";
const files=[
  "./","./index.html","./style.css","./app.mjs","./audio.mjs","./dictionary.mjs",
  "./translate.mjs","./translate-view.mjs","./travel-terms.mjs","./mt/files.mjs","./mt/translator-worker.js","./mt/bergamot-translator-worker.js",
  "./phrases.txt","./english.json","./manifest.webmanifest","./icon.svg","./icon-180.png",
  "./icon-192.png","./icon-512.png","./maskable.png","./fonts/latin.woff2",
  "./fonts/latin-ext.woff2","./voice/espeak-ng.mjs","./voice/espeak-ng.data"
];
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(release);
  const urls=files.map(file=>new Request(new URL(file,self.registration.scope),{cache:"reload"}));
  await cache.addAll(urls);
  await self.skipWaiting();
})()));
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  for(const key of await caches.keys()) if(key.startsWith("bok-en-hr-v") && key!==release) await caches.delete(key);
  await self.clients.claim();
})()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET"|| !event.request.url.startsWith(self.registration.scope)) return;
  if(event.request.url.startsWith(new URL("./mt/packs/",self.registration.scope).href)) return;
  event.respondWith((async()=>{
    const cache=await caches.open(release);
    const hit=await cache.match(event.request,{ignoreSearch:true});
    if(hit) return hit;
    return fetch(event.request);
  })());
});
