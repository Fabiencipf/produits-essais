// Garde une copie des fichiers de l'application pour pouvoir l'ouvrir sans connexion.
// Avec du réseau, c'est toujours la version en ligne qui est prise ; la copie ne sert que si le réseau manque.
const C='cipf-appli',F=['index.html','app.js','base.js','calc.js','excel.js','en048.js','images.js','config.js','supabase.js','etiquettes.js','jspdf.umd.min.js','exceljs.min.js','xlsx.full.min.js'];
const cle=u=>{const x=new URL(u);x.search='';x.hash='';if(x.pathname.endsWith('/'))x.pathname+='index.html';return x.href};
self.addEventListener('install',e=>{self.skipWaiting();
  e.waitUntil(caches.open(C).then(c=>Promise.all(F.map(async f=>{const u=new URL(f,self.registration.scope).href,r=await fetch(u,{cache:'no-cache'});if(!r.ok)throw Error(f);await c.put(cle(u),r)}))))});
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('fetch',e=>{const q=e.request,u=new URL(q.url);if(q.method!=='GET'||u.origin!==location.origin||/^\/(rest|auth|realtime)\//.test(u.pathname)||!u.href.startsWith(self.registration.scope))return;
  const k=cle(q.url),copie=()=>caches.open(C).then(c=>c.match(k));
  const reseau=fetch(q).then(async r=>{if(r.ok){const x=r.clone();e.waitUntil(caches.open(C).then(c=>c.put(k,x)))}return r});
  e.respondWith((async()=>{const m=await copie();if(!m)return reseau;
    // réseau trop lent : après 6 secondes, on ouvre la copie
    return Promise.race([reseau.then(r=>r.ok?r:m,()=>m),new Promise(z=>setTimeout(()=>z(m),6000))])})())});
