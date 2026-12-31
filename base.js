// Relie l'application à Supabase : connexion, données, mises à jour en direct, comptes, sauvegarde.
(()=>{
'use strict';
const $=i=>document.getElementById(i),h=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const COLS=['produits','mouvements','essais','personnes','commandes'];
const E=(e,def)=>{const m=e?.message||'',c=e?.code||'';
  if(c==='P0001')return{msg:m};
  if(c==='23514'&&/col_check/.test(m))return{msg:"Il faut d'abord lancer le petit script « feuilles_excel.sql » dans Supabase."};
  if(c==='42501'||e?.status===401||e?.status===403)return{msg:"Refusé : ton compte n'a pas ce droit, ou ta connexion a expiré. Déconnecte-toi puis reconnecte-toi."};
  if(/fetch|network|load failed/i.test(m))return{msg:'Pas de connexion internet. Vérifie le réseau et réessaie.'};
  return{msg:def||"Enregistrement impossible. Vérifie la connexion et réessaie."}};
let sb,moi=null;const ADR=SUPABASE_URL.trim().replace(/\/+$/,'').replace(/\/rest\/v1$/,'');
const css=document.createElement('style');
css.textContent=`#cx{position:fixed;inset:0;z-index:50;overflow:auto;display:grid;place-items:center;padding:20px;background:linear-gradient(140deg,#0d4324,#1b6536 60%,#2f8a4c)}#cx[hidden]{display:none}
#cx form,#cx .bo{background:var(--bg);color:var(--ink);border-radius:16px;border-bottom:6px solid var(--jaune);padding:26px;width:min(420px,100%);display:grid;gap:16px;box-shadow:0 12px 40px #0006}
#cx .lo2{background:#fff;border-radius:12px;padding:8px 14px;justify-self:center}#cx .lo2 img{height:84px;width:auto;display:block}#cx h1{font-size:26px;margin:0;text-align:center}
.cpt{display:grid;gap:10px;padding:12px 0;border-bottom:1px solid var(--line)}.cpt .c{display:flex;align-items:center;gap:8px;min-height:44px}.cpt .c input{width:22px;height:22px;min-height:0}
#cx .nua{justify-content:center;font-size:16px;margin:0}#cx .nua[data-e=ko]{color:light-dark(#b3261e,#ff9d94)}#cx .nua[data-e=ko] i{background:#b3261e;box-shadow:0 0 0 3px #b3261e33}`;
document.head.append(css);
const cx=document.createElement('div');cx.id='cx';document.body.append(cx);
const boite=c=>{cx.hidden=false;cx.innerHTML=c;cx.firstElementChild.insertAdjacentHTML('beforeend','<p class="mut" style="text-align:center;font-size:14px">Interface réalisée par F. Renard</p>');const i=cx.querySelector('img');if(i)i.src=window.IMG?.logo||''};
const LOGO='<span class="lo2"><img alt="CIPF"></span><h1>Produits et essais</h1>';

/* ---------- consultation sans connexion ---------- */
// Après chaque connexion, une copie des données est gardée sur l'appareil, chiffrée avec le mot de passe.
// Sans réseau, le même e-mail et le même mot de passe l'ouvrent, en lecture seule.
const b64=u=>{let t='';for(let i=0;i<u.length;i+=8190)t+=btoa(String.fromCharCode(...u.subarray(i,i+8190)));return t},deb64=t=>Uint8Array.from(atob(t),x=>x.charCodeAt(0));
const coffre=fn=>new Promise((ok,ko)=>{const o=indexedDB.open('cipf',1);o.onupgradeneeded=()=>o.result.createObjectStore('copie');o.onerror=()=>ko(o.error);
  o.onsuccess=()=>{const B=o.result,t=B.transaction('copie','readwrite'),r=fn(t.objectStore('copie'));t.oncomplete=()=>{B.close();ok(r.result)};t.onerror=t.onabort=()=>{B.close();ko(t.error)}}});
const mailK=m=>m.trim().toLowerCase();
async function faireCle(mdp,sel){const k=await crypto.subtle.importKey('raw',new TextEncoder().encode(mdp),'PBKDF2',false,['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:sel,iterations:310000},k,256))}
const aes=(k,u)=>crypto.subtle.importKey('raw',k,'AES-GCM',false,[u]);
// la clé ne vit que le temps de la fenêtre, comme la connexion
const leCle=()=>{try{const x=JSON.parse(sessionStorage.getItem('cipf:cle'));return x&&{m:x.m,sel:deb64(x.sel),k:deb64(x.k)}}catch{return null}};
async function poserCle(mail,mdp){try{const sel=crypto.getRandomValues(new Uint8Array(16)),k=await faireCle(mdp,sel);sessionStorage.setItem('cipf:cle',JSON.stringify({m:mailK(mail),sel:b64(sel),k:b64(k)}))}catch{}}
let lecture=false,copieT,copieAt=0;
async function copier(){clearTimeout(copieT);copieT=0;const x=leCle();if(lecture||!x||!moi||mailK(moi.email)!==x.m||!COLS.every(c=>charge[c]))return;
  try{const iv=crypto.getRandomValues(new Uint8Array(12)),T0=new TextEncoder().encode(JSON.stringify({moi:{id:moi.id,email:moi.email,nom:moi.nom,admin:moi.admin},date:new Date().toISOString(),donnees:Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(T[c])]))}));
    const d=await crypto.subtle.encrypt({name:'AES-GCM',iv},await aes(x.k,'encrypt'),T0);await coffre(s=>s.put({sel:x.sel,iv,d},x.m));copieAt=Date.now()}catch(e){console.warn('copie',e?.name)}}
const aCopier=()=>{if(!lecture&&!copieT)copieT=setTimeout(copier,Date.now()-copieAt>30000?2000:12000)};
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&copieT)copier()});
const effacerCopie=m=>coffre(s=>s.delete(mailK(m))).catch(()=>{});
// null : aucune copie pour cet e-mail ; false : mot de passe incorrect
async function ouvrirCopie(mail,mdp,cleFaite){let r;try{r=await coffre(s=>s.get(mailK(mail)))}catch{}if(!r)return null;
  try{const k=cleFaite||await faireCle(mdp,r.sel),d=await crypto.subtle.decrypt({name:'AES-GCM',iv:r.iv},await aes(k,'decrypt'),r.d);
    if(!cleFaite)sessionStorage.setItem('cipf:cle',JSON.stringify({m:mailK(mail),sel:b64(r.sel),k:b64(k)}));return JSON.parse(new TextDecoder().decode(d))}catch{return false}}
function entrerLecture(S){lecture=true;moi=S.moi;for(const c of COLS){T[c]=new Map(Object.entries(S.donnees[c]||{}));charge[c]=true}
  const d=new Date(S.date),q=d.toLocaleDateString('fr-BE',{day:'2-digit',month:'2-digit',year:'numeric'})+' à '+d.toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'});
  window.CIPF={admin:moi.admin,nom:moi.nom,email:moi.email,lecture:true,menu:()=>voir(`<h2>Mon compte</h2><p><b>${h(moi.nom)}</b><br><span class="mut">${h(moi.email)}</span></p><p>Hors connexion, tu peux seulement consulter. Le reste revient avec internet.</p><div class="pied row"><button type="button" data-x="fermer">Fermer</button></div>`)};
  if(localStorage.getItem('cipf:compte')!==moi.id){localStorage.setItem('cipf:compte',moi.id);localStorage.setItem('cipf:qui',JSON.stringify(moi.nom))}
  document.body.classList.add('lecture');document.querySelector('header').insertAdjacentHTML('afterend',`<div id="hl" role="status"><span><b>Hors connexion, lecture seule.</b> Données du ${q}.</span><button type="button">Se reconnecter</button></div>`);
  const b=document.querySelector('#hl button');b.onclick=()=>location.reload();const maj=()=>b.classList.toggle('p',navigator.onLine!==false);maj();addEventListener('online',maj);addEventListener('offline',maj);
  boutonSortie();cx.hidden=true;cx.innerHTML='';entre()}

/* ---------- état du cloud ---------- */
// actif : la base répond. Sondée à l'ouverture, toutes les minutes, et dès que le réseau change.
let nuaE='',nuaAt=0,nuaC=null;
const nuage=e=>{if(e!==undefined){const a=nuaE;nuaE=e;nuaAt=Date.now();if(a==='ko'&&e==='ok'&&moi&&!lecture)toutRelire()}
  for(const n of document.querySelectorAll('[data-nua]')){n.dataset.e=nuaE;n.querySelector('span').textContent=nuaE==='ok'?'Cloud actif':nuaE==='ko'?'Cloud inactif':'Cloud : vérification…'}};
async function sonde(){if(navigator.onLine===false)return false;const signal=AbortSignal.timeout(8000);
  // un refus (401, 403) vient de la base : elle répond, c'est ce qu'on veut savoir
  try{return(await fetch(ADR+'/rest/v1/membres?select=id&limit=1',{headers:{apikey:SUPABASE_CLE.trim()},cache:'no-store',signal})).status<500}catch{return false}}
const verifNuage=()=>nuaC??=(async()=>{let ok=await sonde();
  if(!ok&&navigator.onLine!==false){await new Promise(z=>setTimeout(z,2500));ok=await sonde()} // une coupure d'un instant ne compte pas
  nuage(ok?'ok':'ko')})().finally(()=>nuaC=null);
addEventListener('online',()=>verifNuage());addEventListener('offline',()=>nuage('ko'));
document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'&&Date.now()-nuaAt>15000&&verifNuage());
setInterval(()=>document.visibilityState==='visible'&&document.querySelector('[data-nua]')&&verifNuage(),60000);
function etatNuage(){
  let n=0;try{n=JSON.parse(localStorage.getItem('cipf:file')||'[]').length}catch{}
  const att=n?`<p class="al">${n} prélèvement(s) attendent d'être enregistrés. Laisse l'application ouverte : ils partiront au retour du cloud.</p>`:'';
  voir(`<h2>État du cloud</h2><p class="nua nuag" data-nua role="status"><i></i><span></span></p><p class="mut">Vérifié à ${nuaAt?new Date(nuaAt).toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'}):'…'}. Le cloud est la base Supabase, où sont gardées toutes les données.</p>${att}${nuaE==='ko'?`<p><b>${navigator.onLine===false?"Cet appareil n'a pas de connexion internet.":'Le cloud ne répond pas.'}</b> Rien de ce qui est déjà enregistré n'est perdu.</p><ol><li>Vérifie le wifi ou la carte SIM, en ouvrant un autre site.</li><li>Si l'autre site s'ouvre, Supabase est en veille ou en panne : un administrateur ouvre le projet sur supabase.com et le relance.</li></ol>`:nuaE==='ok'?`<p>${lecture?'Le cloud répond de nouveau. Touche « Se reconnecter » en haut de la page pour pouvoir modifier.':"Ce que tu encodes est enregistré et visible sur les autres appareils."}</p>`:''}<p id="c2-e" role="alert"></p><div class="pied row">${fermer}<button type="button" class="p" data-x="sonder">Vérifier maintenant</button></div>`);nuage()}

/* ---------- connexion ---------- */
let entre;const connecte=new Promise(r=>entre=r);
function pageConnexion(msg=''){
  boite(`<form novalidate>${LOGO}<label>Adresse e-mail<input id="cx-m" type="email" autocomplete="username" inputmode="email" autocapitalize="none"></label><label>Mot de passe<input id="cx-p" type="password" autocomplete="current-password"></label><p id="cx-e" class="al" role="alert">${h(msg)}</p><button class="p" type="submit">Se connecter</button><p class="mut">Mot de passe oublié ? Demande à un administrateur.</p><p class="nua" data-nua role="status"><i></i><span></span></p></form>`);nuage();verifNuage();
  cx.querySelector('form').addEventListener('submit',async ev=>{ev.preventDefault();const b=cx.querySelector('[type=submit]'),err=t=>{$('cx-e').textContent=t;b.disabled=false;b.textContent='Se connecter'};
    const email=$('cx-m').value.trim(),password=$('cx-p').value;if(!email||!password)return err("Indique ton adresse e-mail et ton mot de passe.");
    b.disabled=true;b.textContent='Connexion…';
    const reseau=e=>!e?.code&&/fetch|network|load failed|délai/i.test(e?.message||'')||e?.name==='AuthRetryableFetchError';
    const{error}=navigator.onLine===false?{error:{message:'network'}}:await Promise.race([sb.auth.signInWithPassword({email,password}),new Promise(z=>setTimeout(()=>z({error:{message:'délai'}}),15000))]).catch(error=>({error}));
    if(reseau(error)){const S=await ouvrirCopie(email,password);if(S)return entrerLecture(S);
      return err(S===null?"Pas de connexion internet, et pas encore de copie des données pour ce compte sur cet appareil. Connecte-toi une première fois avec internet.":'Pas de connexion internet. Pour consulter la copie de cet appareil, vérifie ton mot de passe.')}
    if(error)return err(/invalid/i.test(error.message)||error.code==='invalid_credentials'?'Adresse e-mail ou mot de passe incorrect.':error.status===429?'Trop d\'essais. Attends quelques minutes.':/fetch|network|load failed/i.test(error.message)?'Pas de connexion internet.':'Connexion impossible pour le moment. Réessaie.');
    await poserCle(email,password);verifier()});
}
async function verifier(){
  const{data:{session}}=await sb.auth.getSession();
  if(!session){const x=leCle();if(x&&navigator.onLine===false){const S=await ouvrirCopie(x.m,null,x.k);if(S)return entrerLecture(S)}return pageConnexion()}
  const{data,error}=await sb.from('membres').select('id,email,nom,admin,actif').eq('id',session.user.id).maybeSingle();
  if(error){
    // page rechargée sans réseau : on reprend la copie déjà ouverte
    {const x=leCle();if(x&&error.code!=='PGRST301'&&!error.status&&!/^[0-9A-Z]{5}$/.test(error.code||'')&&mailK(session.user.email)===x.m){const S=await ouvrirCopie(x.m,null,x.k);if(S)return entrerLecture(S)}}
    if(error.code==='PGRST301'||error.status===401){await sb.auth.signOut({scope:'local'});return pageConnexion('Ta connexion a expiré.')}
    boite(`<div class="bo">${LOGO}<p class="al">${error.code==='42P01'||error.code==='PGRST205'?"La base n'est pas encore installée : lance le script SQL dans Supabase.":'Les données ne répondent pas. Vérifie ta connexion internet.'}</p><button class="p" id="cx-r">Réessayer</button></div>`);$('cx-r').onclick=()=>{boite(`<div class="bo">${LOGO}<p>Connexion…</p></div>`);verifier()};return}
  if(!data?.actif){effacerCopie(session.user.email);boite(`<div class="bo">${LOGO}<p>Ton compte <b>${h(session.user.email)}</b> n'est pas encore activé. Demande à un administrateur de l'activer dans « Gérer les comptes ».</p><button class="p" id="cx-r">Réessayer</button><button id="cx-q">Se déconnecter</button></div>`);$('cx-r').onclick=()=>verifier();$('cx-q').onclick=sortir;return}
  if(!data.nom)return demanderNom(data);
  moi=data;window.CIPF={admin:data.admin,nom:data.nom,email:data.email,menu,sauver:o=>X.sauver(o),preparer:()=>X.preparer(),consulter:o=>X.consulter(o),dossier:dossierCIPF,restaurer:f=>X.restaurer(f)};
  if(localStorage.getItem('cipf:compte')!==data.id){localStorage.setItem('cipf:compte',data.id);localStorage.setItem('cipf:qui',JSON.stringify(data.nom))}
  await dossierPret;boutonSortie();cx.hidden=true;cx.innerHTML='';entre();
}
// bouton Déconnexion dans le bandeau, à côté du nom
function boutonSortie(){
  if($('dcx'))return;$('qui').insertAdjacentHTML('beforebegin','<button id="nua" class="nua" type="button" data-nua title="État du cloud"><i></i><span></span></button>');$('nua').onclick=()=>etatNuage();nuage();verifNuage();document.body.classList.add('equipe');
  $('qui').insertAdjacentHTML('afterend','<button id="dcx" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4H6v16h8M10 12h11M17 8l4 4-4 4"/></svg>Déconnexion</button>');$('dcx').onclick=sortir;
}
function demanderNom(m){
  if(!m.admin){boite(`<div class="bo">${LOGO}<p>Il manque ton nom sur ton compte. Demande à un administrateur de le compléter dans « Gérer les comptes ».</p><button class="p" id="cx-r">Réessayer</button><button id="cx-q">Se déconnecter</button></div>`);$('cx-r').onclick=()=>verifier();$('cx-q').onclick=sortir;return}
  boite(`<form novalidate>${LOGO}<p>Bienvenue. Comment ton nom doit-il apparaître dans les fiches de stockage ?</p><label>Nom et initiale du prénom<input id="cx-n" autocomplete="off"></label><p id="cx-e" class="al" role="alert"></p><button class="p" type="submit">Continuer</button></form>`);
  cx.querySelector('form').addEventListener('submit',async ev=>{ev.preventDefault();const n=$('cx-n').value.trim();if(!n){$('cx-e').textContent='Indique ton nom.';return}
    const{error}=await sb.from('membres').update({nom:n}).eq('id',m.id);if(error){$('cx-e').textContent=E(error).msg;return}verifier()});
}
async function sortir(){
  let n=0;try{n=JSON.parse(localStorage.getItem('cipf:file')||'[]').length}catch{}
  if(moi&&n&&!confirm(`${n} prélèvement(s) pas encore enregistré(s). Ils partiront à la prochaine connexion sur cet appareil. Te déconnecter quand même ?`))return;
  if(copieT)await copier();sessionStorage.removeItem('cipf:cle');
  try{await sb.auth.signOut({scope:'local'})}catch{}
  localStorage.removeItem('cipf:qui');localStorage.removeItem('cipf:compte');location.reload();
}

/* ---------- données ---------- */
const T={},V={},L={},ATT=new Map(),TARD=new Map(),CH={},J={};
for(const c of COLS){T[c]=new Map();V[c]=new Map();L[c]=[]}
const copie=o=>structuredClone(o),cle=(c,i)=>c+'/'+i;
let direct=false,horsLigne=false;const charge={};
const photo=c=>({docs:[...T[c]].map(([id,d])=>({id,exists:true,data:()=>copie(d)})),metadata:{fromCache:horsLigne}});
const dire=c=>{if(charge[c])aCopier();if(charge[c])for(const f of L[c])f(photo(c))};
const poser=(c,i,d,v)=>{if(d===null){T[c].delete(i);V[c].delete(i)}else{T[c].set(i,d);if(v)V[c].set(i,v)}J[c]?.set(i,d)};
async function lireTout(c,PAGE=1000){
  const M=[];for(let de='';;){let r=sb.from('donnees').select('id,data,v').eq('col',c).order('id').limit(PAGE);if(de)r=r.gt('id',de);const{data,error}=await r;if(error)throw E(error,'Les données ne répondent pas. Vérifie la connexion.');M.push(...data);if(data.length<PAGE)return M;de=data.at(-1).id}}
const enCours={};
const relire=c=>enCours[c]??=(async()=>{
  const j=J[c]=new Map();
  try{const M=await lireTout(c),N=new Map(M.map(x=>[x.id,x]));
    // ce qui a changé ici pendant la lecture l'emporte
    for(const i of[...T[c].keys()])if(!N.has(i)&&!j.has(i)&&!ATT.get(cle(c,i))){T[c].delete(i);V[c].delete(i)}
    for(const[i,x]of N)if(x.data&&!j.has(i)&&!ATT.get(cle(c,i))){T[c].set(i,x.data);V[c].set(i,x.v)}
    charge[c]=true;horsLigne=false;dire(c);if(nuaE!=='ok')nuage('ok')}
  finally{if(J[c]===j)delete J[c];delete enCours[c]}})();
const toutRelire=()=>Promise.all(COLS.map(c=>relire(c))).catch(()=>{horsLigne=true;for(const c of COLS)dire(c);verifNuage()});
async function relireUn(c,i){const{data,error}=await sb.from('donnees').select('data,v').eq('col',c).eq('id',i).maybeSingle();if(error)throw E(error);return data}
async function ecouter(ev){
  const n=ev.eventType==='DELETE'?ev.old:ev.new,c=n?.col,i=n?.id;if(!T[c])return;const k=cle(c,i);
  if(ATT.get(k)){TARD.set(k,1);return}
  if(ev.eventType==='DELETE'||n.data===undefined){ // vérifié dans la base : la ligne a pu être recréée depuis
    if(ev.eventType==='DELETE'&&!T[c].has(i))return;
    try{const d=await relireUn(c,i);if(ATT.get(k))return;poser(c,i,d?d.data:null,d?.v);dire(c)}catch{}return}
  if(n.v<=(V[c].get(i)||0))return;
  poser(c,i,n.data,n.v);dire(c)}
async function agir(c,i,d,faire){if(lecture)throw NON; // affiché tout de suite, remis d'aplomb si la base refuse
  const k=cle(c,i);ATT.set(k,(ATT.get(k)||0)+1);poser(c,i,d);dire(c);let ko=true;
  try{const v=await faire();if(v)V[c].set(i,Math.max(v,V[c].get(i)||0));ko=false}
  finally{const n=ATT.get(k)-1;n?ATT.set(k,n):ATT.delete(k);
    if(!n&&(ko||TARD.has(k))){TARD.delete(k);try{const x=await relireUn(c,i);if(!ATT.get(k)){poser(c,i,x?x.data:null,x?.v);dire(c)}}catch{}}}}
// Feuilles Excel d'origine : lues à la demande, jamais chargées à l'ouverture
const docF=i=>({get:async()=>{const x=await relireUn('fichiers',i);return{exists:!!x,data:()=>x?.data}},
  set:async d=>{const{error}=await sb.from('donnees').upsert({col:'fichiers',id:i,data:d},{onConflict:'col,id'});if(error)throw E(error)},
  delete:async()=>{const{error}=await sb.from('donnees').delete().eq('col','fichiers').eq('id',i);if(error)throw E(error)}});
const fichiers=async()=>Object.fromEntries((await lireTout('fichiers',20)).map(x=>[x.id,x.data]));
const NON={msg:'Hors connexion : consultation seulement.'};
const doc=p=>{const s=p.indexOf('/'),c=p.slice(0,s),i=p.slice(s+1);if(c==='fichiers')return docF(i);return{
  get:async()=>{const x=await relireUn(c,i);return{exists:!!x,data:()=>x?.data}},
  set:d=>agir(c,i,copie(d),async()=>{const{data,error}=await sb.from('donnees').upsert({col:c,id:i,data:d},{onConflict:'col,id'}).select('v').single();if(error)throw E(error);return data.v}),
  delete:()=>agir(c,i,null,async()=>{const{data,error}=await sb.from('donnees').delete().eq('col',c).eq('id',i).select('id');if(error)throw E(error);
    if(!data.length&&await relireUn(c,i))throw{msg:'Seul un administrateur peut supprimer un essai ou un produit.'}}),
  acquire:async o=>{if(lecture)throw NON;const{data,error}=await sb.rpc('prendre_verrou',{p_id:i,p_porteur:o.holder,p_ms:o.ttlMs<=1000?0:o.ttlMs});if(error)throw E(error);return{acquired:data===true}}}};
const db={doc,collection:c=>({get:async()=>{if(!lecture)await relire(c);return photo(c)},
  onSnapshot:(f,ko)=>{L[c].push(f);if(charge[c])f(photo(c));else relire(c).catch(()=>{const r=setInterval(()=>relire(c).then(()=>clearInterval(r),()=>{}),8000)})}})};
function enDirect(){
  sb.channel('cipf').on('postgres_changes',{event:'*',schema:'public',table:'donnees'},ecouter).subscribe(s=>{const a=direct;direct=s==='SUBSCRIBED';if(direct&&!a)toutRelire()});
  // secours : tablette rallumée, réseau revenu, ou direct coupé
  let der=Date.now();const vite=()=>{if(Date.now()-der>3000){der=Date.now();toutRelire()}};
  document.addEventListener('visibilitychange',()=>document.visibilityState==='visible'&&vite());addEventListener('online',vite);
  addEventListener('offline',()=>{horsLigne=true;for(const c of COLS)dire(c)});
  setInterval(()=>{if(!direct&&document.visibilityState==='visible')vite()},30000);
}

/* ---------- fichiers ---------- */
const enregistrer=(nom,data,type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')=>{const u=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');a.href=u;a.download=nom;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),60000);return{status:'saved'}};
const dl={save:async({filename,data})=>enregistrer(filename,data)};

/* ---------- mon compte, comptes de l'équipe, sauvegarde ---------- */
const dit=t=>{const e=$('c2-e');if(e){e.className='al';e.textContent=t}},bien=t=>{const e=$('c2-e');if(e){e.className='okv';e.textContent=t}};
const fen=document.createElement('dialog');fen.id='dlg2';fen.innerHTML='<form novalidate></form>';document.body.append(fen);
const F=fen.querySelector('form'),fermer='<button type="button" data-x="fermer">Fermer</button>';
let valider=null;
F.addEventListener('submit',async e=>{e.preventDefault();if(!valider)return;const b=F.querySelector('[type=submit]');b.disabled=true;try{await valider()}catch(x){dit(x?.msg||'Impossible pour le moment. Réessaie.')}if(b.isConnected)b.disabled=false});
F.addEventListener('click',e=>{const b=e.target.closest('[data-x]');if(b)X[b.dataset.x]?.(b)});
const voir=(c,ok=null)=>{F.innerHTML=c;valider=ok;if(!fen.open)fen.showModal();fen.scrollTop=0};
const menu=()=>voir(`<h2>Mon compte</h2><p><b>${h(moi.nom)}</b><br><span class="mut">${h(moi.email)}${moi.admin?', administrateur':''}</span></p><button type="button" data-x="mdp">Changer mon mot de passe</button>${moi.admin?'<button type="button" data-x="comptes">Gérer les comptes de l\'équipe</button>':''}<button type="button" class="r" data-x="sortir">Se déconnecter</button><p id="c2-e" role="alert"></p><div class="pied row">${fermer}</div>`);
// Dossier partagé (SharePoint synchronisé par OneDrive) : choisi une fois par ordinateur, avec Chrome ou Edge
let dossier=null;const DOS='dossier-sauvegarde';
const dossierPret=coffre(s=>s.get(DOS)).then(d=>{dossier=d?.h||null},()=>{});
const dossierCIPF={possible:typeof window.showDirectoryPicker==='function'&&!MOBILE,nom:()=>dossier?.name||'',pret:dossierPret,
  choisir:async()=>{let d;try{d=await window.showDirectoryPicker({id:'cipf-sauvegardes',mode:'readwrite'})}catch(e){if(e?.name==='AbortError')return'';throw{msg:"Ce dossier n'a pas pu être ouvert. Choisis un sous-dossier, par exemple « Sauvegardes CIPF »."}}
    dossier=d;try{await coffre(s=>s.put({h:d},DOS))}catch{}return d.name},
  oublier:async()=>{dossier=null;try{await coffre(s=>s.delete(DOS))}catch{}}};
const p2=x=>String(x).padStart(2,'0'),jourF=n=>`${n.getFullYear()}-${p2(n.getMonth()+1)}-${p2(n.getDate())}`;
const permis=async D=>{if(await D.requestPermission({mode:'readwrite'})!=='granted')throw{msg:"Le navigateur n'a pas reçu l'autorisation d'écrire dans ce dossier. Recommence et choisis « Autoriser »."}};
async function deposer(D,nom,J){
  try{const f=await D.getFileHandle(nom,{create:true}),w=await f.createWritable();await w.write(J);await w.close();
    if((await f.getFile()).size!==new Blob([J]).size)throw 0} // relu : le fichier est complet
  catch(e){console.warn('dossier',e?.name);throw{msg:e?.name==='NotFoundError'?`Le dossier « ${D.name} » est introuvable. Il a peut-être été déplacé : choisis-le à nouveau.`:`Impossible d'écrire dans « ${D.name} ». Vérifie que OneDrive est ouvert, ou télécharge le fichier.`}}}
const lesDonnees=async()=>{await Promise.all(COLS.map(relire));const S={lisez_moi:"Sauvegarde des données : ce fichier ne se lit pas directement. Pour l'utiliser : application Produits et essais CIPF, onglet Sauvegardes, Remettre une sauvegarde des données.",application:'CIPF produits et essais',date:new Date().toISOString(),donnees:{...Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(T[c])])),fichiers:await fichiers()}},J=JSON.stringify(S);
    const n=new Date(),jour=jourF(n),bilan=`${T.produits.size} produits, ${T.essais.size} essais, ${T.mouvements.size} mouvements`;return{J,n,jour,bilan}};
const X={fermer:()=>fen.close(),menu,sortir,sonder:async b=>{b.disabled=true;b.textContent='Vérification…';await verifNuage();if(b.isConnected)etatNuage()},
  mdp:()=>voir(`<h2>Changer mon mot de passe</h2><label>Nouveau mot de passe<input id="m-1" type="password" autocomplete="new-password"></label><label>Encore une fois<input id="m-2" type="password" autocomplete="new-password"></label><p id="c2-e" role="alert"></p><div class="pied row"><button type="button" data-x="menu">Retour</button><button class="p" type="submit">Enregistrer</button></div>`,async()=>{
    const a=$('m-1').value;if(a.length<8)throw{msg:'Au moins 8 caractères.'};if(a!==$('m-2').value)throw{msg:'Les deux mots de passe sont différents.'};
    const{error}=await sb.auth.updateUser({password:a});if(error)throw{msg:error.code==='same_password'?"C'est déjà ton mot de passe actuel.":error.code==='weak_password'?'Mot de passe trop simple.':error.code==='reauthentication_needed'?'Déconnecte-toi, reconnecte-toi, puis réessaie.':'Le mot de passe n\'a pas pu être changé.'};await poserCle(moi.email,a);copier();menu();bien('Mot de passe changé.')}),
  comptes:async()=>{const{data,error}=await sb.from('membres').select('*').order('cree');if(error)return dit(E(error).msg);
    voir(`<h2>Comptes de l'équipe</h2><p class="mut">Un nouveau compte se crée dans Supabase (Authentication, Users, Add user). Il apparaît ensuite ici : indique son nom et coche « Actif ».</p><div>${data.map(m=>`<div class="cpt" data-id="${h(m.id)}"><b>${h(m.email)}${m.actif?'':' <span class="al">pas encore actif</span>'}</b><label>Nom dans les fiches<input data-k="nom" value="${h(m.nom)}" autocomplete="off"></label><div class="row"><label class="c"><input type="checkbox" data-k="actif" ${m.actif?'checked':''}>Actif</label><label class="c"><input type="checkbox" data-k="admin" ${m.admin?'checked':''}>Administrateur</label></div></div>`).join('')}</div><p id="c2-e" role="alert"></p><div class="pied row"><button type="button" data-x="menu">Retour</button><button class="p" type="submit">Enregistrer</button></div>`,async()=>{
      const N=[...F.querySelectorAll('.cpt')].map(r=>({id:r.dataset.id,nom:r.querySelector('[data-k=nom]').value.trim(),actif:r.querySelector('[data-k=actif]').checked,admin:r.querySelector('[data-k=admin]').checked})),
        C=N.filter(n=>{const m=data.find(m=>m.id===n.id);return m.nom!==n.nom||m.actif!==n.actif||m.admin!==n.admin});
      const v=N.find(n=>n.actif&&!n.nom);if(v)throw{msg:'Indique le nom de chaque compte actif.'};
      // d'abord ceux qui gagnent des droits, pour ne jamais rester sans administrateur
      for(const{id,...x}of C.sort((a,b)=>(b.admin&&b.actif)-(a.admin&&a.actif))){const{error}=await sb.from('membres').update(x).eq('id',id);if(error)throw E(error)}
      for(const n of C)if(n.actif&&![...T.personnes.values()].some(p=>p.nom.toLowerCase()===n.nom.toLowerCase()))await db.doc('personnes/c'+n.id).set({nom:n.nom});
      if(C.some(n=>n.id===moi.id)){location.reload();return}
      await X.comptes();bien(C.length?'Comptes enregistrés.':'Rien à changer.')})},
  // { dossier:true } : écrit dans le dossier choisi ; sinon, ou si le dossier refuse, téléchargement ordinaire
  sauver:async o=>{const D=o?.dossier&&dossier;
    if(D)await permis(D);const{J,n,jour,bilan}=await lesDonnees();
    if(D){await deposer(D,`CIPF_sauvegarde_donnees_${jour}_${p2(n.getHours())}h${p2(n.getMinutes())}m${p2(n.getSeconds())}.json`,J);
      return`Données sauvegardées dans « ${D.name} » : ${bilan}`}
    enregistrer(`CIPF_sauvegarde_donnees_${jour}.json`,J,'application/json');return`Sauvegarde téléchargée : ${bilan}`},
  // téléphone, tablette : le partage d'Android refuse .json, le même contenu part donc en .txt
  preparer:async()=>{const{J,n,jour}=await lesDonnees();return new File([J],`CIPF_sauvegarde_donnees_${jour}_${p2(n.getHours())}h${p2(n.getMinutes())}m${p2(n.getSeconds())}.txt`,{type:'text/plain'})},
  consulter:async o=>{const D=o?.dossier&&dossier;if(D)await permis(D);await Promise.all(COLS.map(relire));const n=new Date(),nom=`CIPF_copie_lecture_seule_${jourF(n)}.html`,J=await o.page(n,Object.fromEntries(COLS.map(c=>[c,Object.fromEntries(T[c])])),'index.html');
    if(D){await deposer(D,nom,J);return`Copie en lecture seule enregistrée dans « ${D.name} »`}
    enregistrer(nom,J,'text/html');return'Copie en lecture seule téléchargée'},
  restaurer:fini=>voir(`<h2>Remettre une sauvegarde des données</h2><p>Les fiches de la sauvegarde remplacent celles qui portent le même code, <b>pour toute l'équipe</b>. Ce qui a été ajouté depuis reste en place.</p><p class="al">Les changements faits sur ces fiches depuis la sauvegarde seront perdus. Télécharge d'abord une nouvelle sauvegarde, pour pouvoir revenir en arrière.</p><label>Fichier « CIPF_sauvegarde_donnees »<input id="r-f" type="file" accept=".json,.txt,application/json,text/plain"></label><p id="c2-e" role="alert"></p><div class="pied row"><button type="button" data-x="fermer">Annuler</button><button class="p" type="submit">Remettre</button></div>`,async()=>{
    const f=$('r-f').files[0];if(!f)throw{msg:'Choisis le fichier de sauvegarde.'};if(/\.html?$/i.test(f.name))throw{msg:"C'est une copie en lecture seule : elle ne contient pas de sauvegarde. Choisis un fichier « CIPF_sauvegarde_donnees »."};let S;try{S=JSON.parse(await f.text())}catch{}if(S?.application!=='CIPF produits et essais')throw{msg:"Ce fichier n'est pas une sauvegarde de cette application."};
    const R=COLS.flatMap(col=>Object.entries(S.donnees?.[col]||{}).map(([id,data])=>({col,id,data})));if(!confirm(`Remettre ${R.length} fiches de la sauvegarde du ${new Date(S.date).toLocaleDateString('fr-BE')} ?`))return;
    for(let i=0;i<R.length;i+=200){const{error}=await sb.from('donnees').upsert(R.slice(i,i+200),{onConflict:'col,id'});if(error)throw E(error)}
    // les fichiers Excel à part : un par un, sans bloquer le reste
    let fx='';try{for(const[id,data]of Object.entries(S.donnees?.fichiers||{}))await docF(id).set(data)}catch(e){fx=" Les feuilles Excel n'ont pas pu être remises. "+(e?.msg||'')}
    await toutRelire();fen.close();fini(`${R.length} fiches remises.${fx}`)})};

/* ---------- démarrage ---------- */
window.claude={use:async n=>{await connecte;return n==='db'?db:n==='downloads'?dl:null}};
if(!/^https?:\/\//.test(SUPABASE_URL)||/^COLLE/.test(SUPABASE_CLE)){boite(`<div class="bo">${LOGO}<p class="al">Il reste à remplir le fichier config.js avec l'adresse et la clé de ton projet Supabase.</p></div>`);return}
if(/^sb_secret_/.test(SUPABASE_CLE)){boite(`<div class="bo">${LOGO}<p class="al">La clé dans config.js est la clé secrète. Remplace-la par la clé « Publishable », puis supprime cette clé secrète dans Supabase : elle a été visible.</p></div>`);return}
sb=supabase.createClient(ADR,SUPABASE_CLE.trim(),
  // la connexion ne dure que le temps de la fenêtre : à la prochaine ouverture, l'e-mail et le mot de passe sont redemandés
  {auth:{storage:window.sessionStorage}});
// connexion retenue par les versions précédentes : oubliée
try{for(const k of Object.keys(localStorage))if(/^sb-.*auth-token/.test(k))localStorage.removeItem(k)}catch{}
boite(`<div class="bo">${LOGO}<p>Connexion…</p></div>`);
sb.auth.onAuthStateChange(e=>{if(e==='SIGNED_OUT'&&moi)location.reload()});
connecte.then(async()=>{if(lecture)return;enDirect();try{await relire('personnes');if(![...T.personnes.values()].some(p=>p.nom.toLowerCase()===moi.nom.toLowerCase()))await db.doc('personnes/c'+moi.id).set({nom:moi.nom})}catch{}});verifier().catch(()=>pageConnexion('Connexion impossible pour le moment. Réessaie.'));
if('serviceWorker'in navigator)addEventListener('load',()=>navigator.serviceWorker.register('sw.js').catch(()=>{}));
})();
