const CACHE='ipr-soifortes-preview-shell-v269';;;
const FILES=['./index.html','./styles.css','./app.js','./manifest.webmanifest','./icon.svg','./logo.svg'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('ipr-soifortes-preview-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('push',event=>{
  let data={};
  try{data=event.data?event.data.json():{body:event.data?.text()||''}}catch{data={body:event.data?.text()||''}}
  const isInvite=data.kind==='invite';
  event.waitUntil(self.registration.showNotification(data.title||'IPR SOIFORTES | Nova mensagem',{
    body:data.body||'Há uma nova comunicação da juventude.',
    icon:'./icon.svg',
    badge:'./icon.svg',
    image:data.image||undefined,
    tag:data.tag||('ipr-soifortes-'+Date.now()),
    renotify:true,
    requireInteraction:true,
    vibrate:[180,90,180,90,260],
    timestamp:Number(data.timestamp)||Date.now(),
    lang:'pt-BR',
    dir:'auto',
    actions:[{action:'open',title:isInvite?'Ver convite':'Abrir aviso'}],
    data:{url:data.url||'./'}
  }));
});
self.addEventListener('notificationclick',event=>{
  event.notification.close();
  const target=new URL(event.notification.data?.url||'./',self.location.origin).href;
  event.waitUntil((async()=>{
    const windows=await self.clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of windows){
      if(client.url.startsWith(self.location.origin)){
        const navigated=await client.navigate(target);
        return (navigated||client).focus();
      }
    }
    return self.clients.openWindow(target);
  })());
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  if(url.origin!==self.location.origin)return;
  event.respondWith((async()=>{
    const isAppFile=request.mode==='navigate'||/\.(html|js|css|webmanifest)$/.test(url.pathname);
    if(isAppFile){
      try{
        const response=await fetch(request,{cache:'no-store'});
        if(response.ok&&url.pathname.endsWith('.html')){
          const cache=await caches.open(CACHE);
          cache.put(request,response.clone());
        }
        return response;
      }catch(error){
        return (await caches.match(request))||(await caches.match('./index.html'));
      }
    }
    const cached=await caches.match(request);
    if(cached)return cached;
    const response=await fetch(request);
    if(response.ok){const cache=await caches.open(CACHE);cache.put(request,response.clone());}
    return response;
  })());
});