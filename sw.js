const CACHE='ipr-soifortes-shell-v113';
const FILES=['./index.html','./styles.css','./app.js','./manifest.webmanifest','./icon.svg','./logo.svg'];
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(FILES)));
  self.skipWaiting();
});
self.addEventListener('activate',event=>{
  event.waitUntil((async()=>{
    const keys=await caches.keys();
    await Promise.all(keys.filter(key=>key.startsWith('ipr-soifortes-shell-')&&key!==CACHE).map(key=>caches.delete(key)));
    await self.clients.claim();
  })());
});
self.addEventListener('push',event=>{
  let data={};
  try{data=event.data?event.data.json():{body:event.data?.text()||''}}catch{data={body:event.data?.text()||''}}
  const isInvite=data.kind==='invite';
  event.waitUntil(self.registration.showNotification(data.title||'IPR SOIFORTES | Nova mensagem',{
    body:data.body||'Há uma nova comunicação da juventude.',
    icon:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAMAAAADACAYAAABS3GwHAAAExklEQVR42u3cPW4UQRRFYaY1ki2xCLZg74GMxCHIDsi8AlbBCsgcWMIhO/EaWASSs3GAjBDC4Jnp7npV9zuRJf/I8+qeeq96pntzcna5ewWEMikBCAAQACAAQACAAAABAAIABAAIABAAIABAAIABAAIAAAAEAAgAEAHpiqwTL8v7bl6P/xt3FtUIuxMYtkXWCTgwCCDspCCD0ZCCA0JOBAIJPBAIIPRkIIPhEIIDgE4EAgk8EAnQT/jnC5E02AnQRoDVDM+JrIkBnIakUjqTXSoBGgegpBOmvP1qAuRe/54VXiyAB5lzsEXc79RlYgLkWN+Hqh1oNJoCbTtQtVoBjF9HnYbJr2K0Adi/1jBXArq+2sQKMsEAP97fPfu/0/EqNCTD/wlQP/mgi9CLBJPz1wn/Izy/BMXXr5VO3k/DXCz8J1mPYB2M56M5fyxHvpSjfAQ4peqXwH7uLV+gCx9S1ujST8CNZgkn4kSzBJPxIlmBKXQyoe0kB9t0lhL8vCap1gUn4kSzB1Gv40TdV1rvbM4Dd33oMI4DRxyikAwi/TpAogNnfWSBWAKOPLtBagmnUosJ6lRbA6IMKeeiiA9j9dYGhBNjHduHPkaBFF5gsEZJZXQC7vy5QqQvoANABHKCQup6rCuDSJ6rlpORjUdbcLSo9daHV/7jWU+juLq5zb4ipuPv3EP7UOqyVl60Fx+81qfBM0uhDsMOvw/BwAlQaf+z+/dRnjdxMSbuD8NeoU6Uu4I0wRLO4AK79o3J+dADoAK4OIHW9dQDoACmkvcmjTo0FqHgAJkF/9VkyRyU6gPnfOaAVkZ8FetrlvDGmM04WHcl12Fr8ZRd/ji5DVB0A6EuAl57cHYAdhOfMkw4AEAAgAEAAgAAAAQACAAQACAAQAAQACAAQACAAQACAAAABDqb1jQ7og9Y3TukA0AEAAgAEAAhQ9iCEzANwtwJ45Amq58gIBCMQQADzIALXWweADuAgjMQDsA4AHcBciOR1XkUAYxCq5qbcCKQL2P1jRyBgWAGMQaiYl5IdwBhk/BlyBNIFUC0nZc8AuoDd3yEYGE2AfdqbLpC3+689JusA0AF0ASTu/t10ABI4+A4ngEuiqJCHbs4AvXaB0/Orpr9vvQoLsK/1RqExw99yGmjeARJGoUN38V53/57Wv7vLoCmjkNEnQICH+9uoUej0/Oq/wX7Jz4w2+jzloAWbk7PLXWsB/uTj9x/Gp0HDf/PmdamOt61YzOeK9FIxUHcNq7Htuag397cRB8XqtBxhogTYp/jEEPQIAfZZLFJkhz1KAN1C0AmgWwg7AfK6haATIKZbCDsBIrqFoC+DWyI72J2FnwCxEgg/AWIlEH4CxEog/A7Bw0rwr8Ox4OsAsd1A+AkQK4HwEyBWAuF3Bohj8+nrzy/evvv19e7zB4XRAQACAAQACAAQACAAQACAAAABAAIABAAIABAAIABAAIABAAIAAAAGA52l6R9jfno7g9sDxqfSA4W0PxSGFsMcIQAphJwAphJ0ApBB2ApBC2AlACmEnACmEnQCkEHYCkELYCZAohbAToDsp5hBB8JfDh+GKjyjCvyybk7PLnTKswz7dQPAJECmC4BuBYsci4dcBIruB4BMAMAIBBAAIABAAIACwJI8nS1JW0ZdqKwAAAABJRU5ErkJggg==',
    badge:'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABeUlEQVR42u3czW7DIBBF4YD6/q/srip1UzWO+bvwnW2kMMwxxsCI1wsAAAAAgJMoiUFf13X92aFSovpUd0r+O78T0DH5iRLqbslPkxD3CtoNAgggAAQQAAIIAAEEgAACQMA5DD28SNomHnWwUyV/brxV8ufGXSV/bvwmYV9BBIAAAkAAAdErytT46w6dSI677tSZxHhjkvLJijRBukmYAAJAAAEggAAQQAAIIAAEEAACCAABBIAAAkAAAVhFQHq9f2/u5uerVSPpFXAjkt1MwIlSeo38MjqQJ1LutD2qnadtlxWehDsBv9N+6//bXsDdTnx6cesKsccIWPHJ7hGni1stxNpKcHXxRAmJi0RbEQS0GQWpWyTRI+An6cn7U/GvoPTNQXMAAQSAAAJAAAEg4DyanNmeXCnx9Ny726H5jlJ6FBm4unhgsqcLWFXKzPKZJet2ekpZrVbJhU0EtBeRVJEXtw74L7lxd9Mlfxb+Hg0nFgdvP2ED6M03OzzQTPGKRhwAAAAASUVORK5CYII=',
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