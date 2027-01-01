{
const {txt,cle,num,r3,passages,quantite,compatible,registre}=CALC;
const $=i=>document.getElementById(i);
const h=v=>txt(v).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const nf=new Intl.NumberFormat('fr-BE',{maximumFractionDigits:3});
const nq=v=>v==null||!Number.isFinite(v)?'?':nf.format(v);
const q=(v,u)=>Number.isFinite(v)?nf.format(v)+' '+u:'quantité inconnue';
const auj=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const jr=s=>s?s.split('-').reverse().join('/'):'';
const plusJ=(s,n)=>{const[a,m,j]=s.split('-').map(Number);return new Date(Date.UTC(a,m-1,j+n)).toISOString().slice(0,10)};
const lsGet=(k,d)=>{try{return JSON.parse(localStorage.getItem('cipf:'+k))??d}catch{return d}};
const lsSet=(k,v)=>{try{localStorage.setItem('cipf:'+k,JSON.stringify(v))}catch{}};
const TOX={GHS01:'Explosif',GHS02:'Inflammable',GHS03:'Comburant',GHS04:'Gaz sous pression',GHS05:'Corrosif',GHS06:'Toxique',GHS07:'Nocif, irritant',GHS08:'Danger pour la santé',GHS09:'Danger environnement'};

let S={onglet:'accueil',essai:null,pas:0,obj:null,annee:null,tri:'stock',cher:''};
let db=null,dl=null,dlg=null,attente=false;
const D={produits:new Map(),mouvements:new Map(),essais:new Map(),personnes:new Map(),commandes:new Map()};
const pret={};

// Prélèvements cochés, en route vers la base : gardés sur l'appareil tant qu'ils ne sont pas enregistrés
let file=lsGet('file',[]);

/* ---------- données dérivées ---------- */
const mouv=()=>[...D.mouvements.values()];
const reg=p=>registre(p,mouv());
const reste=p=>reg(p).at(-1).fin;
// Date de sortie du cahier : celle encodée, sinon la date de réception. Sans lien avec p.sortie (bidon éliminé, retiré du stock)
const sortieCahier=p=>p.dateSortie||p.date||'';
// Date d'élimination : celle encodée, sinon 2 ans après la réception
const echeance=p=>p.elim||CALC.plusAns(p.date,2);
const incomplet=p=>p.vol==null||!p.date;
const prods=()=>[...D.produits.values()].sort((a,b)=>b.code.localeCompare(a.code,'fr',{numeric:true}));
const essai=()=>D.essais.get(S.essai);
const valides=(e,pas)=>mouv().filter(m=>!m.annule&&m.essaiId===e.id&&m.passage===pas);
/* Les essais se rangent par stade. e.stades = liste des stades de l'essai ; la place d'un stade dans cette liste
   ne change jamais, car les prélèvements, réglages et numéros de bouteille y renvoient (champ « passage »). */
const SANS='Stade non précisé',cacheG=new WeakMap();
function etiquettes(o){const vu=new Map();return passages(o).map(p=>{const l=txt(p.stade)||SANS,n=(vu.get(cle(l))||0)+1;vu.set(cle(l),n);return{...p,lab:n>1?`${l} (${n}e fois)`:l}})}
function grille(e){
  let g=cacheG.get(e);if(g)return g;
  const rang=new Map(),E=e.objets.map(o=>[o,etiquettes(o)]);let k=0;
  for(const[,L]of E)L.forEach((p,i)=>{const c=cle(p.lab),r=rang.get(c);r?r.max=Math.max(r.max,i):rang.set(c,{lab:p.lab,max:i,n:k++})});
  const T=[...rang].sort((a,b)=>a[1].max-b[1].max||a[1].n-b[1].n),stades=[...(e.stades||[])];
  for(const[c,r]of T)if(!stades.some(x=>cle(x)===c))stades.push(r.lab);
  if(!stades.length)stades.push(SANS);
  const pos=new Map(stades.map((x,i)=>[cle(x),i])),P=new Map(E.map(([o,L])=>{const A=[];for(const p of L)A[pos.get(cle(p.lab))]=p;return[o,A]}));
  g={stades,ord:T.map(([c])=>pos.get(c)),P};cacheG.set(e,g);return g;
}
const etapes=(e,o)=>grille(e).P.get(o)||[];
const lesStades=e=>{const{ord,stades}=grille(e),L=[...ord];for(const m of mouv())if(!m.annule&&m.essaiId===e.id&&m.prises?.length&&stades[m.passage]&&!L.includes(m.passage))L.push(m.passage);return L.length?L:[0]};
const nomStade=(e,k)=>grille(e).stades[k]||SANS;
// Protocole modifié : un stade renommé garde sa place, donc ses prélèvements
function garderStades(a,b){
  if(!b.objets)return b.stades;if(!a?.objets)return grille({...b,stades:undefined}).stades;
  const st=[...grille(a).stades],A=new Map(a.objets.map(o=>[o.n,etiquettes(o)])),N=b.objets.map(o=>[o.n,etiquettes(o)]),utile=new Set(N.flatMap(([,L])=>L.map(p=>cle(p.lab))));
  for(const[n,L]of N)L.forEach((p,i)=>{if(st.some(x=>cle(x)===cle(p.lab)))return;const v=A.get(n)?.[i],k=v?st.findIndex(x=>cle(x)===cle(v.lab)):-1;if(k>=0&&!utile.has(cle(st[k])))st[k]=p.lab});
  return grille({...b,stades:st}).stades;
}
const reglage=(e,pas)=>(e.reglages||{})[pas]||(pas?(({part,...r})=>r)((e.reglages||{})[0]||{}):{}); // la surface à pulvériser est propre à chaque stade
const nom=()=>$('qui').value;
const admin=()=>!window.CIPF||window.CIPF.admin; // version de l'équipe : seuls les administrateurs suppriment essais et produits
function lien(e,pas,c){ // code du stock choisi pour un produit du protocole ; '-' = hors stock
  const v=((e.liens||{})[pas]||{})[c];
  if(v&&(v==='-'||D.produits.has(v)))return v;
  const L=prods().filter(p=>cle(p.nom)===c&&!p.sortie&&reste(p)>0).sort((a,b)=>a.date.localeCompare(b.date)),f=cle(firmeEssai(e));
  const F=f?L.filter(p=>cle(p.firme)===f):[];
  if(F.length)return F[0].code; // celui de la firme de l'essai d'abord
  return new Set(L.map(p=>cle(p.firme))).size>1?'':L[0]?.code||''; // plusieurs origines : à choisir
}
// Firmes connues : proposées dans les listes
const firmes=()=>{const M=new Map();for(const f of ['Arvesta','Certis','UPL',...prods().map(p=>p.firme),...[...D.commandes.values()].map(c=>c.firme),...[...D.essais.values()].map(e=>e.firme)])if(txt(f)&&!M.has(cle(f)))M.set(cle(f),txt(f));return[...M.values()].sort((a,b)=>a.localeCompare(b))};
// Firme de l'essai : encodée, sinon reconnue dans le nom du protocole ("Protocole UPL")
const firmeEssai=e=>e.firme??(firmes().find(f=>(' '+cle(e.protocole).replace(/[^a-z0-9à-ÿ]+/g,' ')+' ').includes(' '+cle(f)+' '))||'');
const recus=c=>prods().filter(p=>p.commande===c.id);
const grand=(v,u)=>v>=1000?q(v/1000,u==='ml'?'l':'kg'):q(v,u);
// Volumes des bouteilles d'un objet : pleines, puis le reste
const CAP=3;
const partage=rg=>rg.vol>0?CALC.partager(rg.vol,rg.cap>0?rg.cap:CAP):[0];
// Prédilution : proposée d'office pour les produits dosés à 20 g/ha ou moins. m = masse pesée (g), v = volume préparé (ml)
const SEUIL=20;
function predil(e,pas){
  const R=new Map(),cfg=(e.predil||{})[pas]||{};
  for(const o of e.objets)for(const it of etapes(e,o)[pas]?.items||[]){
    const g=it.d&&(it.d.u==='g'?it.d.v:it.d.u==='kg'?it.d.v*1000:null);
    if(g>0&&g<=SEUIL){const c=cle(it.p),x=cfg[c]||{};R.set(c,{on:x.on!==false,m:x.m||0,v:x.v||0,ok:x.m>0&&x.v>0})}}
  return R;
}
const PB_ATT=/choisir|bouillie|prédilution/; // à compléter, sans être une erreur
const n2=x=>nf.format(Math.round(x*100)/100);
// Une ligne par produit et par bouteille ; i = rang du produit, suivi de .1, .2… à partir de la 2e bouteille
function lignesObjet(e,pas,o){
  const P=etapes(e,o)[pas];if(!P)return null;
  const rg=reglage(e,pas),bouts=partage(rg),PD=predil(e,pas);
  return{...P,items:bouts.flatMap((vol,b)=>P.items.map((it,i)=>{
    const cl=b?i+'.'+b:String(i),c=cle(it.p),code=lien(e,pas,c),p=D.produits.get(code),k=quantite(it.d,{...rg,vol});
    const u=k&&(k.u==='%'?(p?.unite||'ml'):k.u);
    let pb='';
    if(!it.d)pb='Dose illisible';else if(!k)pb='Régler la bouillie';else if(!code)pb='Produit à choisir';
    else if(p&&!compatible(k.u,p.unite))pb='Dose en '+k.u+', stock en '+p.unite;
    const pd=PD.get(c)?.on?PD.get(c):null;
    if(!pb&&pd&&!pd.ok)pb='Régler la prédilution';
    return{...it,dil:pd?.ok&&k?k.q/pd.m*pd.v:null,c,code,produit:p,q:k?.q,u,pb,i:cl,b}}))};
}
// Tout ce qu'il faut pour afficher et préparer un passage.
// Une bouteille est vide ou prélevée (conf : enregistré ; att : enregistrement en route)
const memeP=(x,e,pas)=>x.e===e.id&&x.pas===pas;
function passage(e,pas){
  const V=valides(e,pas),PD=predil(e,pas),conf=new Map(),ops=new Map();
  for(const m of V)for(const x of m.prises||[]){const k=x.o+'/'+m.produit+'/'+x.b,a=conf.get(k);
    conf.set(k,a?{...a,q:r3(a.q+x.q),...(x.dil!=null?{dil:(a.dil||0)+x.dil}:{}),parts:[...a.parts,{code:x.code,q:x.q}]}:{...x,m,parts:[{code:x.code,q:x.q}]})}
  for(const x of file)if(memeP(x,e,pas)&&x.op!=='s')ops.set(x.o+'/'+x.c+'/'+x.b,x);
  const O=e.objets.map(o=>({o,L:lignesObjet(e,pas,o)})),vus=new Set();
  for(const x of O)for(const i of x.L?.items||[]){const cl=x.o.n+'/'+i.c+'/'+i.b,p=ops.get(cl),k=p?(p.op==='+'?p:null):conf.get(cl);vus.add(cl);
    if(k){i.on=true;i.att=!!p&&!conf.has(cl);i.q=k.q;i.u=k.u;i.dil=k.dil??null;i.pb='';i.code=k.code;i.parts=k.parts||[{code:k.code,q:k.q}]}}
  // numéros de bouteille : encodés à la main (plusieurs jeux de bouteilles)
  const bouts=partage(reglage(e,pas)),nums=(e.bouteilles||{})[pas]||{};
  for(const x of O)if(x.L&&!x.L.err)x.B=bouts.map((vol,b)=>({b,vol,num:nums[x.o.n+'-'+b]??''}));
  const cols=new Map(),pris=new Map();
  for(const x of O)for(const i of x.L?.items||[]){
    const c=cols.get(i.c)||{c:i.c,nom:i.p,obj:new Set(),n:0,fait:0,besoin:0,u:'',pb:'',code:lien(e,pas,i.c),tot:0,dil:0,pd:PD.get(i.c)};
    c.n++;c.obj.add(x.o.n);c.u=c.u||i.u||'';c.tot=r3(c.tot+(i.q||0));
    if(i.on){c.fait++;if(i.att)for(const t of i.parts)pris.set(t.code,r3((pris.get(t.code)||0)+t.q))}
    else{c.besoin=r3(c.besoin+(i.q||0));c.dil+=i.dil||0}
    if(i.pb&&!PB_ATT.test(i.pb))c.pb=i.pb;
    cols.set(i.c,c)}
  const dispo=code=>{const p=D.produits.get(code);return p?r3(reste(p)-(pris.get(code)||0)):Infinity};
  const pretO=x=>!!x.L&&!x.L.err&&x.L.items.every(i=>i.on);
  const perdus=[...conf].filter(([k])=>!vus.has(k)&&ops.get(k)?.op!=='-').map(([,x])=>x);
  return{V,O,perdus,cols:[...cols.values()],dispo,prets:O.filter(pretO).map(x=>x.o.n),pretO};
}

/* ---------- accès base ---------- */
const attendre=(p,ms=20000)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r({code:'delai'}),ms))]);
const errTxt=e=>e?.msg||({delai:"Pas de réponse : vérifie la connexion, puis réessaie. Rien ne sera compté deux fois.",quota_exceeded:'La base est pleine.',invalid_argument:"Enregistrement refusé : tu n'as peut-être que la lecture."}[e?.code]||'Enregistrement impossible. Vérifie la connexion et réessaie.');
const propre=o=>JSON.parse(JSON.stringify(o));
async function ecrire(chemin,data,ref=D.essais.get(chemin.slice(7))){if(!db)throw{msg:"La base n'est pas disponible dans cette vue."};if(chemin.startsWith('essais/'))data={...data,stades:garderStades(ref,data)};await attendre(db.doc(chemin).set(propre(data)))}
const MOI=Math.random().toString(36).slice(2);
async function verrou(id,fn){
  if(!db)throw{msg:"La base n'est pas disponible dans cette vue."};
  const v=db.doc('verrous/'+id);let r;
  // un autre appareil enregistre : on attend son tour, 10 s au plus
  for(let n=0;n<22;n++){r=await attendre(v.acquire({holder:MOI,ttlMs:25000}));if(r.acquired)break;await new Promise(z=>setTimeout(z,300+Math.random()*300))}
  if(!r.acquired)throw{msg:'Un autre appareil enregistre au même moment. Réessaie dans quelques secondes.',occupe:true};
  try{return await fn()}finally{attendre(v.acquire({holder:MOI,ttlMs:1000})).catch(()=>{})}
}
// Travail à plusieurs : on relit la fiche sous verrou, on n'y change que ce qu'on a modifié, puis on enregistre
const cleV=(col,id)=>col==='essais'?'e-'+id.replace(/[^A-Za-z0-9-]/g,'_').slice(0,45):'fiches';
const modifier=(col,id,fn)=>verrou(cleV(col,id),async()=>{const s=await attendre(db.doc(col+'/'+id).get());if(!s.exists)throw{msg:`${id} a été supprimé par quelqu'un d'autre.`,perdu:true};
  const y=propre(s.data());delete y.id;const z=fn(propre(y));await ecrire(col+'/'+id,z,y);D[col].set(id,{...z,id});return z});
// état du cloud dans la version de Claude ; la version de l'équipe a le sien dans base.js
const NUA={e:'',a:0,c:null};
const montrerNuage=()=>{for(const n of document.querySelectorAll('[data-nua]')){n.dataset.e=NUA.e;n.querySelector('span').textContent=NUA.e==='ok'?'Cloud actif':NUA.e==='ko'?'Cloud inactif':'Cloud : vérification…'}};
const poserNuage=e=>{NUA.e=e;NUA.a=Date.now();montrerNuage()};
const essaiNuage=async()=>{if(!db||navigator.onLine===false)return false;try{return!(await attendre(db.collection('personnes').get(),8000)).metadata?.fromCache}catch{return false}};
const sonderNuage=()=>NUA.c??=(async()=>{let ok=await essaiNuage();if(!ok&&db&&navigator.onLine!==false){await new Promise(z=>setTimeout(z,2500));ok=await essaiNuage()}poserNuage(ok?'ok':'ko')})().finally(()=>NUA.c=null);
if(typeof SUPABASE_URL==='undefined'){document.body.classList.add('equipe');$('qui').insertAdjacentHTML('beforebegin','<button id="nua" class="nua" type="button" data-nua data-a="cloud" title="État du cloud"><i></i><span></span></button>');montrerNuage();
  addEventListener('online',()=>sonderNuage());addEventListener('offline',()=>poserNuage('ko'));setInterval(()=>document.visibilityState==='visible'&&sonderNuage(),60000)}
async function frais(col){const s=await attendre(db.collection(col).get());return new Map(s.docs.map(d=>[d.id,{...d.data(),id:d.id}]))}

/* ---------- prélèvements : un V = prélevé = déduit du stock ---------- */
const slug=t=>cle(t).normalize('NFD').replace(/[^a-z0-9]+/g,'-').slice(0,40)+'-'+[...txt(t)].reduce((a,x)=>(a*31+x.codePointAt(0))>>>0,7).toString(36);
// date notée pour les V de la préparation ouverte : aujourd'hui, sauf si on en a choisi une autre pour ce stade
const datePrep=()=>S.dat?.k===S.essai+'/'+S.pas?S.dat.d:auj();
const pbDate=(d,p)=>d>auj()?"Cette date n'est pas encore passée.":p?.date&&d<p.date?`${p.nom} (${p.code}) a été reçu le ${jr(p.date)} : la date d'utilisation ne peut pas être avant.`:'';
const lecture=()=>!!window.CIPF?.lecture;
let envoi=false,minuteur;
function noter(x){if(lecture())return;file.push(x);lsSet('file',file);clearTimeout(minuteur);minuteur=setTimeout(vider,350)}
// lignes de la fiche recalculées d'après les bouteilles du mouvement
function recalc(m){
  const G=new Map();for(const x of m.prises){const g=G.get(x.code)||{q:0,o:new Set(),u:x.u};g.q=r3(g.q+x.q);g.o.add(x.o);G.set(x.code,g)}
  const L=[],H=[];
  for(const[code,g]of G)D.produits.has(code)?L.push({code,qty:g.q,nbObj:g.o.size}):H.push({...((m.hors||[]).find(h=>h.supprime)||{nom:m.nomProduit||m.produit,unite:g.u}),qty:g.q,nbObj:g.o.size});
  const{hors,...x}=m;return{...x,lignes:L,...(H.length?{hors:H}:{})};
}
async function vider(){
  if(lecture())return;
  if(envoi||!file.length||!db||!Object.keys(D).every(k=>pret[k]))return;
  envoi=true;const lot=file.slice(),refus=[],infos=[];let ok=false;
  try{
    await verrou('stock',async()=>{
      const M=await frais('mouvements'),sale=new Set(),ops=new Map(),suivi=new Map();
      for(const x of lot){suivi.set(x.e+'/'+x.pas+'/'+x.c,x);if(x.op!=='s')ops.set([x.e,x.pas,x.c,x.o,x.b].join('/'),x)}
      const trouve=x=>[...M.values()].filter(m=>!m.annule&&m.essaiId===x.e&&m.passage===x.pas&&m.produit===x.c&&m.prises?.some(p=>p.o===x.o&&p.b===x.b));
      for(const x of [...ops.values()].sort((a,b)=>(a.op==='+')-(b.op==='+'))){const T=trouve(x);
        if(x.op==='-'){for(const m of T){M.set(m.id,recalc({...m,prises:m.prises.filter(p=>!(p.o===x.o&&p.b===x.b))}));sale.add(m.id)}continue}
        const e=D.essais.get(x.e);if(!e)continue;
        const parts=x.parts||[{code:x.code,q:x.q}];
        if(T.length){ // déjà enregistré : rien à faire si c'est identique, sinon (V retiré puis remis) on remplace
          const o=T.flatMap(m=>m.prises.filter(p=>p.o===x.o&&p.b===x.b)).map(p=>p.code+p.q).sort().join();if(o===parts.map(p=>p.code+p.q).sort().join()&&T.every(m=>m.date===x.date))continue;
          for(const m of T){M.set(m.id,recalc({...m,prises:m.prises.filter(p=>!(p.o===x.o&&p.b===x.b))}));sale.add(m.id)}}
        const non=parts.map(t=>{const p=D.produits.get(t.code);if(!p)return t.code==='-'?'':`${x.nomP} : ce produit n'est plus dans le stock.`;
          const r=registre(p,[...M.values()]).at(-1).fin;return t.q>r?`${x.nomP}, objet ${x.o} : il ne reste que ${q(r,p.unite)} dans ${t.code}.`:''}).find(Boolean);
        if(non){refus.push(non);continue}
        // une ligne par jour, personne, essai et flacon, comme sur la fiche papier
        for(const t of parts){const id=['pv',slug(x.e),x.pas,slug(x.c),slug(t.code),x.date,slug(x.nom)].join('_'),a=M.get(id);
          M.set(id,recalc({...(a||{id,seq:Date.now(),type:'U',date:x.date,nom:x.nom,essaiId:x.e,essai:e.numero,passage:x.pas,stade:nomStade(e,x.pas),produit:x.c,nomProduit:x.nomP}),prises:[...(a?.prises||[]),{o:x.o,b:x.b,q:t.q,u:x.u,code:t.code,...(x.dil!=null?{dil:x.dil*t.q/x.q}:{})}]}));sale.add(id)}}
      // excédent de prédilution : noté dès que toutes les bouteilles du produit sont faites, retiré sinon
      for(const x of suivi.values()){const e=D.essais.get(x.e);if(!e)continue;
        const id=['ex',slug(x.e),x.pas,slug(x.c)].join('_'),pd=predil(e,x.pas).get(x.c),P=[...M.values()].filter(m=>!m.annule&&m.essaiId===x.e&&m.passage===x.pas&&m.produit===x.c).flatMap(m=>m.prises||[]);
        const f=new Set(P.map(p=>p.o+'/'+p.b)),fini=P.length&&e.objets.every(o=>(lignesObjet(e,x.pas,o)?.items||[]).every(i=>i.c!==x.c||f.has(o.n+'/'+i.b)));
        const p=D.produits.get(P.at(-1)?.code),old=M.get(id);M.delete(id);let g=0;
        if(fini&&pd?.on&&pd.ok&&p)g=Math.min(Math.max(0,r3(pd.m-P.reduce((s,p)=>s+p.q,0))),registre(p,[...M.values()]).at(-1).fin);
        if(g>0){if(old?.lignes?.[0]?.qty===g&&old.lignes[0].code===p.code&&(!x.date||old.date===x.date)){M.set(id,old);continue}
          M.set(id,{id,seq:old?.seq||Date.now()+1,type:'E',date:x.date||old?.date||auj(),nom:x.nom||nom(),essaiId:x.e,essai:e.numero,passage:x.pas,stade:nomStade(e,x.pas),produit:x.c,lignes:[{code:p.code,qty:g,nbObj:0,type:'E',note:'excédent prédilution'}]});sale.add(id);infos.push(`${p.nom} terminé : excédent de ${q(g,p.unite)} noté en élimination.`)}
        else if(old)sale.add(id)}
      for(const id of sale){const m=M.get(id);
        if(!m||m.prises&&!m.prises.length){await attendre(db.doc('mouvements/'+id).delete());D.mouvements.delete(id)}
        else{const{id:_,...x}=m;await ecrire('mouvements/'+id,x);D.mouvements.set(id,m)}}
    });
    ok=true;file=file.slice(lot.length);lsSet('file',file);
    if(refus.length)toast(refus[0]);else if(infos.length)toast(infos[0]);
  }catch(e){if(!e?.code&&!e?.msg)console.error(e)}
  envoi=false;retard(!ok);render();
  // dernier produit enregistré dans la dernière bouteille : on propose de clôturer
  if(ok&&!file.length&&!dlg&&S.onglet==='essais'&&lot.some(x=>x.op==='+'&&x.e===S.essai&&x.pas===S.pas)&&!/INPUT|SELECT/.test(document.activeElement?.tagName)){const e=essai();if(e&&!clos(e,S.pas)&&complete(passage(e,S.pas)))ouvrir('cloture',{e:S.essai,pas:S.pas})}
  if(file.length){clearTimeout(minuteur);minuteur=setTimeout(vider,ok?50:3000)}
}
const retard=b=>{const n=file.length;$('retard').hidden=!b||!n;if(b)$('retard').textContent=`${n} prélèvement${n>1?'s':''} pas encore enregistré${n>1?'s':''} : l'application réessaie dès que la connexion revient.`};

/* ---------- affichage ---------- */
// pas de nouvel affichage entre l'appui et le relâchement du doigt : le clic serait perdu
let appui=false;
addEventListener('pointerdown',()=>appui=true,true);
for(const t of['pointerup','pointercancel'])addEventListener(t,()=>setTimeout(()=>{appui=false;attente&&render()},60),true);
$('logo').src=window.IMG?.logo||'';
let lpSortie=-1e9;document.addEventListener('focusout',e=>{if(e.target.dataset?.lp)lpSortie=performance.now()},true);
let dernGens='',foc='';
let tt;const toast=s=>{$('toast').textContent=s;clearTimeout(tt);tt=setTimeout(()=>$('toast').textContent='',5000)};
// Bouton Retour de la tablette ou du navigateur : il remonte d'un écran dans l'application (version de l'équipe)
let vueH='',depuisRetour=false;
function suivre(){if(!window.CIPF)return;const v=JSON.stringify([S.onglet,S.onglet==='essais'?S.cl??null:null,S.onglet==='essais'?S.essai:null,S.onglet==='essais'?S.arc??null:null,S.onglet==='essais'&&S.essai&&S.xl?1:0]);if(v===vueH)return;
  try{vueH&&!depuisRetour?history.pushState({v},''):history.replaceState({v},'')}catch{}vueH=v;depuisRetour=false}
addEventListener('popstate',e=>{if(!window.CIPF||!e.state?.v)return;
  if(dlg){try{history.pushState({v:vueH},'')}catch{}if(!occ)fermer();return}
  const[o,cl,es,ar,fx]=JSON.parse(e.state.v);if(e.state.v===vueH)return;document.activeElement?.blur?.();S.onglet=o;if(o==='essais'){S.cl=cl;S.arc=ar;S.essai=es&&D.essais.has(es)?es:null;S.xl=!!fx;S.pas=null;S.prod=S.obj=null;S.lt=S.bOuv=S.pOuv=undefined}depuisRetour=true;vueH='x';render();scrollTo(0,0)});
// On tape dans une case : le reste du tableau montre quand même ce que les collègues viennent de cocher ou de noter
function rafraichir(a){
  const o=$('tab');if(!o||S.onglet!=='essais'||!essai())return;
  const t=document.createElement('div');t.innerHTML=vEssai();const n=t.querySelector('#tab');if(n?.dataset.v!==o.dataset.v)return;
  const X=[...o.querySelectorAll('th,td')],Y=[...n.querySelectorAll('th,td')];if(X.length!==Y.length)return;
  X.forEach((x,i)=>{if(!x.contains(a)&&x.outerHTML!==Y[i].outerHTML)x.replaceWith(Y[i])});
  const b=document.querySelector('.barre'),nb=t.querySelector('.barre');if(b&&nb&&b.outerHTML!==nb.outerHTML)b.replaceWith(nb);
}
function render(){
  if(appui){attente=true;return}
  const a=document.activeElement;
  if($('main').contains(a)&&/INPUT|SELECT|TEXTAREA/.test(a.tagName)){attente=true;rafraichir(a);return}
  // listing : on passe d'une case à l'autre, rien ne doit remplacer le tableau entre les deux
  if(performance.now()-lpSortie<120&&$('lp')&&S.onglet==='produits'){attente=true;setTimeout(()=>attente&&render(),130);return}
  attente=false;
  for(const b of $('nav').children)b.dataset.v===S.onglet?(b.setAttribute('aria-current','page'),b.offsetLeft+b.offsetWidth>$('nav').offsetLeft+$('nav').clientWidth+$('nav').scrollLeft&&($('nav').scrollLeft=b.offsetLeft-$('nav').offsetLeft-40)):b.removeAttribute('aria-current');
  const v=$('qui').value||lsGet('qui','');
  const gens='<option value="">Qui es-tu ?</option>'+[...D.personnes.values()].sort((a,b)=>a.nom.localeCompare(b.nom)).map(p=>`<option>${h(p.nom)}</option>`).join('')+'<option value="+">Gérer la liste du personnel…</option>'+(window.CIPF?'<option value="@">Mon compte…</option>':'');
  if(gens!==dernGens){dernGens=gens;$('qui').innerHTML=gens}
  $('qui').value=v;if(!$('qui').value)$('qui').value='';
  $('firmes').innerHTML=firmes().map(f=>`<option value="${h(f)}">`).join('');
  const lpA=$('lp'),posL=lpA&&[lpA.scrollLeft,lpA.scrollTop];
  const av=$('tab'),pos=av&&[av.dataset.v,av.scrollLeft,av.scrollTop];
  $('main').innerHTML=S.onglet==='accueil'?vAccueil():S.onglet==='stock'?vStock():S.onglet==='cahier'?vCahier():S.onglet==='produits'?vProduits():S.onglet==='notif'?vNotif():S.onglet==='sauve'?vSauve():S.onglet==='commandes'?vCommandes():S.onglet==='prepa'||S.onglet==='perem'?vListings():essai()?vEssai():vEssais();
  if(posL&&$('lp')){$('lp').scrollLeft=posL[0];$('lp').scrollTop=posL[1]}
  document.body.classList.toggle('large',!!$('lp'));document.body.classList.toggle('prep',!!$('tab'));ajuster();
  // le tableau garde sa position après chaque V
  if(pos&&$('tab')?.dataset.v===pos[0]){$('tab').scrollLeft=pos[1];$('tab').scrollTop=pos[2]}
  etiq();suivre();
  if(foc){const f=$(foc);foc='';f?.focus()}
}
// Tableau des traitements : tous les objets visibles sur un écran, entre le haut et la barre du bas.
// Les produits gardent une largeur confortable et défilent sur le côté ; Objet et Bouteille restent fixes
const hautMax={}; // le clavier de la tablette réduit la fenêtre : pendant une saisie, on garde la hauteur d'avant
function ajuster(){
  const t=$('tab');if(!t)return;const m=t.firstElementChild,R=m.tBodies[0].rows.length,W=document.documentElement.clientWidth-16,nc=m.tHead.rows[0].cells.length-2;
  const saisie=foc||/INPUT|TEXTAREA/.test(document.activeElement?.tagName),H=hautMax[W]=saisie?Math.max(hautMax[W]||0,innerHeight):innerHeight,wo=W<950?40:52,wb=W<950?70:92,mi=W<600?80:96,pl=W-wo-wb;
  // une colonne à moitié visible montre qu'il y a d'autres produits à droite
  const cw=pl/Math.max(1,nc)>=mi?Math.min(150,pl/nc):pl/(Math.floor(pl/mi)-.5);
  t.classList.remove('colle');t.classList.toggle('serre',R>0);t.removeAttribute('style');if(!R)return;
  const long=(s,f)=>Math.max(1,...[...t.querySelectorAll(s)].map(f)),L=long('td [data-a=tic] b,td .seul',x=>x.textContent.replace('✓ ','').length)+3.6,N=long('thead [data-a=prod]>b',x=>Math.max(...x.textContent.split(/[\s-]+/).map(y=>y.length)));
  const V=(k,v)=>t.style.setProperty(k,v),tout=Math.floor(wo+wb+cw*nc),large=Math.min(W,tout);
  V('width',large+'px');V('--lt',tout+'px');V('margin-left',Math.round((W+16-large)/2-t.parentElement.getBoundingClientRect().left)+'px');
  V('--wo',wo+'px');V('--wb',wb+'px');V('--fn',Math.max(9.5,Math.min(15,(cw-6)/(N*.57)))+'px');
  const rien=(t.querySelector('.rien')?.offsetHeight||0)+t.offsetHeight-t.clientHeight,libre=H-($('main').querySelector('.barre')?.offsetHeight||0),h=Math.max(17,Math.min(56,Math.floor((libre-m.tHead.offsetHeight-rien-4)/R)));
  // dose par hectare sous la quantité dès que la ligne est assez haute ; « /ha » est omis dans les colonnes étroites
  const deux=h>=27,ha=cw>=58;t.classList.toggle('deux',deux);t.classList.toggle('sansha',!ha);
  const D=long('td [data-a=tic] small:not(.seul)',x=>x.textContent.length-(ha?0:x.querySelector('.ha')?3:0));
  const fs=Math.max(10.5,Math.min(21,h*(deux?.46:.62),(cw-4)/(L*(deux?.5:.56))));
  V('--h',h+'px');V('--fs',fs+'px');V('--fd',Math.max(9,Math.min(13,h*.3,fs*.8,(cw-3)/(D*.5)))+'px');
  const trop=t.offsetHeight>libre;if($('deb'))$('deb').hidden=!trop;
  if(trop){V('max-height',libre+'px');V('overflow-y','auto')}
}
// amène la colonne du produit en cours dans la partie visible, à côté des colonnes fixes
function montrer(){const t=$('tab'),a=t?.querySelector('thead .act');if(!a)return;const g=t.querySelector('thead .bt').getBoundingClientRect().right,b=t.getBoundingClientRect(),x=a.getBoundingClientRect();
  if(x.left<g-1)t.scrollLeft-=g-x.left;else if(x.right>b.right+1)t.scrollLeft+=Math.max(x.right-b.right,Math.min(x.left-g,x.width))}
addEventListener('resize',ajuster);addEventListener('focusout',()=>setTimeout(ajuster,300));document.fonts?.ready?.then(ajuster);
const etiq=()=>document.querySelectorAll('.stack tbody tr').forEach(r=>{const H=r.closest('table').rows[0].cells;[...r.cells].forEach((c,i)=>c.dataset.l=H[i]?.textContent||'')});
document.addEventListener('focusout',()=>setTimeout(()=>attente&&render(),0));

// Trois classes de départ : herbicide, avec trois sous-classes, insecticide et autres, sans sous-classe. L'équipe peut en ajouter.
// e.classe garde la clé la plus précise ; '' = pas encore classé.
// Types ajoutés : {k clé, p classe parente ou '', t nom, gep}, gardés dans essais/_types (sans numéro : une version plus ancienne l'ignore)
let TY=[];
const lireTypes=d=>{TY=(d?.types||[]).filter(x=>x?.k&&x.t)};
const ecrireTypes=fn=>verrou('_types',async()=>{const x=await attendre(db.doc('essais/_types').get()),L=fn(x.exists?x.data().types||[]:[]);await attendre(db.doc('essais/_types').set({types:L}));lireTypes({types:L})});
const avecTypes=T=>{if(TY.length)T.essais._types={types:TY};return T};
const HERB=[['gep','Essais GEP'],['nongep','Essais non GEP'],['selvar','Essais Sélectivité Variétés']],NHERB='Essai Herbicide';
const ajoutes=p=>TY.filter(x=>x.p===p).map(x=>[x.k,x.t]),TETES=()=>[['herb',NHERB],['insect','Essai Insecticide'],...ajoutes(''),['autre','Autres essais']];
const sous=k=>k==='herb'?[...HERB,...ajoutes('herb')]:k?ajoutes(k):[],leType=k=>TY.find(x=>x.k===k),parentDe=k=>HERB.some(([x])=>x===k)?'herb':leType(k)?.p||'';
// toutes les classes qu'un essai peut porter, dans l'ordre de l'écran
const classes=()=>TETES().flatMap(([k])=>[...(k==='herb'?[]:[k]),...sous(k).map(([x])=>x)]);
const nomSeul=k=>TETES().find(([x])=>x===k)?.[1]||sous(parentDe(k)).find(([x])=>x===k)?.[1]||'À classer',nomClasse=k=>(k&&parentDe(k)?nomSeul(parentDe(k))+' : ':'')+nomSeul(k);
const estGep=k=>k==='gep'||!!leType(k)?.gep;
const classeDe=e=>e.classe&&classes().includes(e.classe)?e.classe:'';
const optClasse=v=>{const o=(k,t)=>`<option value="${h(k)}" ${k===v?'selected':''}>${h(t)}</option>`;
  return `<option value="">À classer</option>`+TETES().map(([k,t])=>{const L=sous(k);return L.length?`<optgroup label="${h(t)}">${L.map(([x,y])=>o(x,y)).join('')}${k==='herb'?'':o(k,t+', sans sous-classe')}</optgroup>`:o(k,t)}).join('')};
// un nouvel essai prend la classe ouverte à l'écran
const classeNeuf=()=>classes().includes(S.cl)?S.cl:'';
// Archives : un essai d'une année passée quitte tout seul les essais en cours le 1er janvier. Rien n'est effacé.
// e.archive : true = archivé à la main, false = gardé en cours à la main, sinon selon l'année du numéro (D-26-06 = 2026)
const anEssai=e=>{const m=String(e.numero).match(/(?:^|\D)(\d{2})(?=-\d)/);if(m)return '20'+m[1];
  const d=mouv().filter(x=>!x.annule&&x.essaiId===e.id&&x.date).map(x=>x.date).sort()[0]||e.debut;return d?d.slice(0,4):auj().slice(0,4)};
const archive=e=>e.archive??anEssai(e)<auj().slice(0,4),arcDe=e=>archive(e)?anEssai(e):null;
const essaisVus=()=>[...D.essais.values()].filter(e=>arcDe(e)===(S.arc??null)).sort((a,b)=>ordre(a.numero,b.numero));
// Page d'accueil : première page après la connexion, et derrière « Accueil » ou le logo
const CHAMP=(()=>{ // parcelles d'essai en perspective, dessinées une seule fois
  const V=[['#3f8f4f','#357f46'],['#8fbf4d','#7fb043'],['#f6c21c','#e9b212'],['#5aa557','#4c964b'],['#b9cf63','#a9c155'],['#2f7a45','#276b3b']],H=[64,80,101,130,170,224],X=(u,y)=>800+(u-800)*(y-20)/110,f=n=>n.toFixed(1);let s='';
  for(let r=0;r<5;r++){const a=H[r]+(r?2+r*.8:0),b=H[r+1]-(1+r*.6);for(let c=-9;c<9;c++){const x0=800+c*150+9,x1=x0+132,[p,q]=V[(c*5+r*7+90)%6];if(X(x1,b)<-60||X(x0,b)>1660)continue;
    s+=`<path fill="${p}" d="M${f(X(x0,a))} ${f(a)}L${f(X(x1,a))} ${f(a)}L${f(X(x1,b))} ${f(b)}L${f(X(x0,b))} ${f(b)}z"/>`;
    for(let k=1;k<8;k+=2){const u=x0+k*132/8,v=u+132/8;s+=`<path fill="${q}" d="M${f(X(u,a))} ${f(a)}L${f(X(v,a))} ${f(a)}L${f(X(v,b))} ${f(b)}L${f(X(u,b))} ${f(b)}z"/>`}
    if(r>1&&r<4){const x=X(x0+8,b),z=r*2.6;s+=`<path stroke="#6d5a3a" stroke-width="${f(z*.28)}" d="M${f(x)} ${f(b)}v-${f(z*2.6)}"/><path fill="#fff" d="M${f(x-z)} ${f(b-z*3.5)}h${f(z*2)}v${f(z*1.4)}h-${f(z*2)}z"/>`}}}
  return `<svg viewBox="0 0 1600 220" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><circle cx="1010" cy="34" r="30" fill="#f6c21c"/><path fill="#b7d6ae" d="M0 52C180 14 330 22 520 44S900 30 1080 40 1420 8 1600 38V120H0z"/><path fill="#8dbd8c" d="M0 62C240 40 420 64 640 56S1120 46 1300 58 1500 50 1600 56V120H0z"/><path fill="#1b6536" d="M0 64c20-14 34-14 50-3 14-16 36-15 50 0 16-10 30-9 44 3zM1330 64c12-12 28-12 40-2 14-17 38-16 52 0 18-13 36-12 50 1 20-15 44-14 60 0 24-12 46-10 68 0v6h-270z"/><path fill="#d9c79a" d="M0 64H1600V220H0z"/>${s}</svg>`})();
// Écran de bienvenue : une fois à l'ouverture, quelques secondes, avant la page d'accueil. Un appui ou une touche le passe.
function bienvenue(){
  if(window.CIPF?.fige||$('bv'))return;
  const b=document.createElement('div');b.id='bv';b.setAttribute('role','status');
  b.innerHTML=`<div><span><img src="${$('logo').src}" alt="CIPF"></span><p class="b1">Bienvenue</p><p class="b2">dans le gestionnaire des produits du CIPF</p></div>${CHAMP}`;
  let fini=false;const fin=()=>{if(fini)return;fini=true;removeEventListener('keydown',fin);b.classList.add('fin');setTimeout(()=>b.remove(),350)};
  b.addEventListener('click',fin);addEventListener('keydown',fin);document.body.append(b);setTimeout(fin,3000);
}
function vAccueil(){
  const tout=Object.keys(D).every(k=>pret[k]),non=lecture(),n=new Date(),qui=nom(),pl=(k,a,b)=>`${k} ${k>1?b:a}`;
  const jour=n.toLocaleDateString('fr-BE',{weekday:'long',day:'numeric',month:'long',year:'numeric'});
  const E=[...D.essais.values()].filter(e=>!archive(e)),st=prods().filter(p=>!p.sortie&&reste(p)>0);
  const I=(c,t,s,d)=>`<button data-a="${c}" class="${d[1]||''}"${d[2]!=null?` data-v="${d[2]}"`:''}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d[0]}"/></svg><span><b>${t}</b>${s}</span></button>`;
  const act=(non?[]:[I('onglet','Préparer un traitement','Choisir l\'essai et prélever les produits',['M9 3h6M10 3v6L4.500 18.500A1.700 1.700 0 0 0 6 21h12a1.700 1.700 0 0 0 1.500-2.500L14 9V3M7.500 15h9','p','essais']),I('reception','Nouvelle réception','Inscrire un produit qui vient d\'arriver',['M12 3v10M8 9l4 4 4-4M4 13v7h16v-7'])])
    .concat(non?[I('onglet','Essais','Consulter les essais',['M9 3h6M10 3v6L4.500 18.500A1.700 1.700 0 0 0 6 21h12a1.700 1.700 0 0 0 1.500-2.500L14 9V3M7.500 15h9','p','essais'])]:[],I('onglet','Stock','Voir ce qui reste dans chaque bidon',['M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8','','stock']),non?[]:[I('etiq','Étiquettes','Étiqueter une bouteille ou un bidon',['M3 12V4h8l10 10-8 7zM7.500 8h.01'])]);
  // ce qui demande une action, seulement s'il y a quelque chose à dire
  const A=[];if(tout){
    const pe=peremptions().filter(x=>!x.fini&&x.n!=null),p0=pe.filter(x=>x.n<=0).length,p1=pe.filter(x=>x.n>0&&x.n<=60).length,inc=st.filter(incomplet).length+prods().filter(p=>!p.sortie&&p.vol==null).filter(p=>!st.includes(p)).length,cm=[...D.commandes.values()].filter(c=>recus(c).length<c.nb).length,sv=String(lsGet('sauve','')).slice(0,10),sj=sv?Math.round((new Date(auj())-new Date(sv))/864e5):null;
    if(p0)A.push(['perem',pl(p0,'produit périmé encore en stock','produits périmés encore en stock'),1]);
    if(p1)A.push(['perem',pl(p1,'produit arrive','produits arrivent')+' à péremption dans les 60 jours']);
    if(inc)A.push(['stock',pl(inc,'fiche de stockage à compléter','fiches de stockage à compléter')]);
    if(cm)A.push(['commandes',pl(cm,'commande attendue','commandes attendues')]);
    if(!non&&(sj==null||sj>14))A.push(['sauve',sj==null?'Aucune sauvegarde faite depuis cet appareil':`Dernière sauvegarde depuis cet appareil : il y a ${sj} jours`])}
  // les derniers essais où un produit a été prélevé, avec leur stade le plus récent
  const der=new Map();for(const m of mouv())if(!m.annule&&m.essaiId&&m.prises?.length){const a=der.get(m.essaiId);if(!a||(m.date||'')+String(m.seq||0).padStart(7,'0')>a.k)der.set(m.essaiId,{k:(m.date||'')+String(m.seq||0).padStart(7,'0'),d:m.date,pas:m.passage||0})}
  const R=E.filter(e=>der.has(e.id)).sort((a,b)=>der.get(b.id).k.localeCompare(der.get(a.id).k)).slice(0,4);
  const ligne=e=>{const{pas,d}=der.get(e.id),t=e.objets.filter(o=>etapes(e,o)[pas]).length,f=passage(e,pas).prets.length,c=clos(e,pas);
    return `<li><button data-a="versEssai" data-v="${h(e.id)}/${pas}"><span><b>${h(e.numero)}</b> ${h(nomStade(e,pas))}</span><span class="${c?'okv':'mut'}">${c?'✓ Clôturé':`${f} / ${t} objets préparés`}, le ${jr(d)}</span></button></li>`};
  return `<section class="acc"><div><h1>${n.getHours()>=18||n.getHours()<4?'Bonsoir':'Bonjour'}${qui?`,<br>${h(qui)}`:''}</h1><p>${jour[0].toUpperCase()+jour.slice(1)}</p>${tout?`<p class="acn">${E.length?pl(E.length,'essai','essais'):'Aucun essai'} en cours, ${st.length?pl(st.length,'produit','produits'):'aucun produit'} en stock</p>`:''}</div>${CHAMP}</section>
  <section class="acb" aria-label="Actions principales">${act.join('')}</section>
  ${tout?`<div class="acd"><section><h2>À surveiller</h2>${A.length?`<ul>${A.map(([o,t,r])=>`<li><button data-a="onglet" data-v="${o}"><span class="${r?'al':''}">${t}</span></button></li>`).join('')}</ul>`:'<p class="mut">Rien à signaler.</p>'}</section>
  <section><h2>Derniers essais préparés</h2>${R.length?`<ul>${R.map(ligne).join('')}</ul>`:`<p class="mut">${E.length?'Aucune préparation pour l\'instant.':'Aucun essai en cours. Ceux des années passées sont dans les archives, en bas de la page Essais.'}</p>`}</section></div>`:''}`;
}
function vEssais(){
  const Ar=new Map();for(const e of D.essais.values()){const a=arcDe(e);if(a)Ar.set(a,(Ar.get(a)||0)+1)}
  if(S.arc&&!Ar.has(S.arc))S.arc=null;
  const L=essaisVus(),G=new Map([...classes(),''].map(k=>[k,[]]));for(const e of L)G.get(classeDe(e)).push(e);
  if(S.cl===''&&!G.get('').length||S.cl&&S.cl!=='herb'&&!G.has(S.cl))S.cl=null;
  // groupe : une classe qui a des sous-classes ; ses essais restés sans sous-classe s'affichent dessous
  const grp=S.cl&&sous(S.cl).length,nbC=k=>(G.get(k)?.length||0)+(k?sous(k).reduce((t,[x])=>t+G.get(x).length,0):0),T=grp?sous(S.cl):[...TETES(),...(G.get('').length?[['','À classer']]:[])],nb=n=>`${n||'Aucun'} essai${n>1?'s':''}`,M=S.cl!=null?G.get(S.cl)||[]:[],arcT=S.arc?', archives '+S.arc:'',ecr=!S.arc&&!lecture();
  const plusT=p=>ecr?`<button class="carte plusT" data-a="typeNeuf" data-v="${h(p)}">+ Ajouter un type d'essai</button>`:'',modT=leType(S.cl)&&ecr?`<button data-a="typeMod" data-v="${h(S.cl)}">Modifier ce type</button>`:'';
  const tete=(t,dos)=>`<div class="row sp"><div>${dos}<h1>${t}</h1></div><div class="row">${L.length&&admin()?'<button class="r" data-a="choixSuppr">Supprimer un essai</button>':''}${modT}${S.arc?'':'<button data-a="essaiNeuf">Encoder à la main</button><button class="p" data-a="import" data-v="essai">Importer un protocole Excel</button>'}</div></div>`;
  const arcs=S.arc?'':`<section class="arcs"><h2>Archives</h2>${Ar.size?`<div class="row">${[...Ar].sort().reverse().map(([a,n])=>`<button data-a="arc" data-v="${a}">Essais ${a} <span>(${n})</span></button>`).join('')}</div>`:''}<p class="mut">Le 1er janvier, les essais de l'année écoulée se rangent ici tout seuls. Le stock, les préparations et les notifications gardent toutes leurs données.</p>${(F=>F.length?`<div class="row" style="margin-top:12px"><span>Feuilles Excel gardées : <b style="opacity:1">${F.length} fichier${F.length>1?'s':''}, ${poids(F.reduce((t,f)=>t+poidsXl(f.xl),0))}</b></span>${admin()?'<button data-a="xlOter">Enlever des fichiers Excel</button>':''}</div>`:'')(fichiersXl())}</section>`;
  const carte=e=>{const b=`<button class="carte" data-a="ouvrir" data-v="${h(e.id)}"><strong>${h(e.numero)}</strong>${h(e.protocole)}<br><span class="mut">${h(e.lieu)}</span><br>${lesStades(e).map(i=>{const t=e.objets.filter(o=>etapes(e,o)[i]).length,f=passage(e,i).prets.length;return `<b>${h(nomStade(e,i))}</b> : ${clos(e,i)?`<b class="okv">✓ clôturée le ${jr(clos(e,i).date)}</b>`:`${f} / ${t} objets préparés`}${part(e,i)?` <b class="mi">${nf.format(part(e,i).v)} % ${part(e,i).de}</b>`:''}`}).join('<br>')}</button>`;
    return `<div class="acl">${b}${S.cl?'':`<label>Classe<select data-classe="${h(e.id)}">${optClasse('')}</select></label>`}<button class="arb" data-a="${S.arc?'desarchiver':'archiver'}" data-v="${h(e.id)}" aria-label="${S.arc?'Remettre en cours':'Archiver'} ${h(e.numero)}">${S.arc?'Remettre en cours':'Archiver'}</button></div>`};
  const grille=`<div class="g2">${T.map(([k,t])=>`<button class="carte type${k?'':' reste'}" data-a="classe" data-v="${h(k)}"><strong>${h(t)}</strong><span>${nb(nbC(k))}</span></button>`).join('')}${plusT(S.cl||'')}</div>`,toutes='<button class="ret" data-a="types">Toutes les classes</button>';
  if(S.cl==null)return tete(S.arc?`Essais archivés ${S.arc}`:'Essais',S.arc?'<button class="ret" data-a="arc" data-v="">Essais en cours</button>':'')+grille+arcs;
  const cartes=`<div class="g2">${M.map(carte).join('')}</div>`;
  if(grp)return tete(h(nomSeul(S.cl))+arcT,toutes)+grille+(M.length?`<h2>Sans sous-classe (${M.length})</h2>${cartes}`:'');
  const pa=parentDe(S.cl);
  return tete(`${h(nomClasse(S.cl))}${arcT} <span class="mut">(${M.length})</span>`,pa?`<button class="ret" data-a="classe" data-v="${h(pa)}">${h(nomSeul(pa))}</button>`:toutes)+(pa?`<div class="seg typs">${sous(pa).map(([k,t])=>`<button data-a="classe" data-v="${h(k)}" aria-pressed="${k===S.cl}">${h(t)} <span>${G.get(k).length}</span></button>`).join('')}</div>`:'')+
    (M.length?cartes:`<div class="vide"><p>Aucun essai dans cette classe pour l'instant.</p></div>`)+(leType(S.cl)&&!pa&&ecr?`<div class="g2">${plusT(S.cl).replace("un type d'essai","une sous-classe")}</div>`:'');
}
// même nom, ou même premier mot (Samson / Samson extra 60OD)
const proche=(a,b)=>cle(a)===cle(b)||cle(a).split(/[ -]/)[0]===cle(b).split(/[ -]/)[0];
// origine du bidon choisi, et rappel si celui de la firme de l'essai est aussi en stock
function origine(b,p,L,fe,deE){
  const M=L.filter(x=>cle(x.nom)===b.c),F=M.filter(deE);
  if(!b.code&&new Set(M.map(x=>cle(x.firme))).size>1)return `<span class="al">Plusieurs origines en stock : ${h([...new Set(M.map(x=>x.firme||'firme ?'))].join(', '))}. Choisis la bonne.</span>`;
  if(!p)return '';
  return `<span>Firme : <b>${h(p.firme||'non indiquée')}</b></span>${F.length&&!deE(p)?`<br><span class="al">${h(b.nom)} de ${h(fe)} est aussi en stock : ${h(F.map(x=>x.code).join(', '))}</span>`:''}`;
}
function vuePlan(e){
  const{g,noms,choix}=CALC.blocs(e.plan,e.objets.map(o=>o.n),e.decoupe),vu=new Set(),B=(r,c)=>g[r]?.[c]??-1;
  return `<section><div class="row sp"><h2>Plan</h2>${choix.length>1?'<button data-a="decoupe">Autre découpage des blocs</button>':''}</div><p class="mut" style="margin:4px 0 10px">${S.obj?`Parcelles de l'objet ${S.obj} en jaune.`:'Touche une parcelle pour voir toutes celles du même objet.'}</p><div class="scroll"><table class="plan" aria-label="Plan des parcelles">${e.plan.map((l,r)=>`<tr>${l.c.map((v,c)=>{const b=B(r,c);if(!v&&b<0)return '<td class="v"></td>';const neuf=b>=0&&!vu.has(b);vu.add(b);
    const cl=[v&&v===S.obj?'x':b%2?'p2':'p1',B(r-1,c)!==b?'bt1':'',B(r+1,c)!==b?'bb1':'',B(r,c-1)!==b?'bl1':'',B(r,c+1)!==b?'br1':''].join(' ');
    if(!v)return `<td class="${cl} mut">${neuf&&noms[b]?`<small>Bloc ${h(noms[b])}</small>`:''}vide</td>`;
    return `<td class="${cl}"><button data-a="obj" data-v="${v}" aria-label="Objet ${v}${noms[b]?', bloc '+h(noms[b]):''}">${neuf&&noms[b]?`<small>Bloc ${h(noms[b])}</small>`:''}${v}</button></td>`}).join('')}</tr>`).join('')}</table></div></section>`;
}
// Rappel du protocole : doses par hectare, liquides toujours en litres
const doseHa=d=>d.u==='%'?nf.format(d.v)+' %':d.u==='ml'?nf.format(d.v/1000)+' l/ha':nf.format(d.v)+' '+d.u+'/ha';
// Total d'un objet : doses additionnées par produit, avec le détail si le produit revient à plusieurs stades
function totalObjet(P){
  const M=new Map();
  P.forEach((p,k)=>p.items.forEach(x=>{const c=cle(x.p),t=M.get(c)||{p:x.p,D:[]};t.D.push({k:p.lab,d:x.d,brut:x.brut});M.set(c,t)}));
  return[...M.values()].map(t=>{
    if(t.D.length===1)return{p:t.p,v:t.D[0].d?doseHa(t.D[0].d):h(t.D[0].brut||'dose ?')};
    const base=x=>x&&(x.u==='l'?['l',x.v]:x.u==='ml'?['l',x.v/1000]:x.u==='kg'?['g',x.v*1000]:x.u==='g'?['g',x.v]:null),B=t.D.map(x=>base(x.d)),det=t.D.map(x=>`${h(x.k)} : ${x.d?doseHa(x.d):h(x.brut)}`).join(', ');
    if(B.some(b=>!b||b[0]!==B[0][0]))return{p:t.p,v:det}; // en % : ne s'additionne pas
    const s=r3(B.reduce((a,b)=>a+b[1],0));
    return{p:t.p,v:doseHa(B[0][0]==='g'&&t.D.every(x=>x.d.u==='kg')?{v:r3(s/1000),u:'kg'}:{v:s,u:B[0][0]}),det}});
}
function listeTraitements(e,st){
  const n=st.length,vue=n>1?(S.lt??S.pas):st[0],tot=vue==='total';
  const ligne=(o,t,s)=>`<tr><td><b>${o.n}</b></td><td>${t}</td><td>${h(s)}</td></tr>`,un=x=>`<span class="tr">${x}</span>`;
  return `<section><h2>Traitements à appliquer</h2>${n>1?`<div class="seg" style="margin:10px 0">${st.map(i=>`<button data-a="lt" data-v="${i}" aria-pressed="${vue===i}">${h(nomStade(e,i))}</button>`).join('')}<button data-a="lt" data-v="total" aria-pressed="${tot}">Total</button></div>`:''}
  <p class="mut" style="margin:4px 0 10px">${tot?'Doses par hectare, tous les stades additionnés par produit.':'Doses du protocole, par hectare.'}${(tot?st:[vue]).map(i=>[i,part(e,i)]).filter(x=>x[1]).map(([i,p])=>` <b class="mi">${tot?h(nomStade(e,i))+' : ':''}seulement ${nf.format(p.v)} % ${p.de}</b>`).join('')}</p><div class="${!tot&&part(e,vue)?'fil':''}" data-fil="${!tot&&part(e,vue)?nf.format(part(e,vue).v)+' %':''}"><table class="stack lt"><thead><tr><th>Objet</th><th>Traitement</th><th>Stade</th></tr></thead><tbody>${e.objets.map(o=>{const G=etapes(e,o),P=grille(e).ord.map(i=>G[i]).filter(Boolean);
    if(!P.length)return ligne(o,h(o.t),'');
    if(tot)return ligne(o,totalObjet(P).map(x=>un(`${h(x.p)} <b>${x.v}</b>`)+(x.det?` <span class="mut">(${x.det})</span>`:'')).join(' + '),P.map(p=>p.stade).filter(Boolean).join(' puis '));
    const p=G[vue];return p?ligne(o,p.items.map(x=>un(`${h(x.p)} <b>${x.d?doseHa(x.d):h(x.brut||'dose ?')}</b>`)).join(' + '),p.stade):ligne(o,'<span class="mut">Rien à ce stade</span>','')}).join('')}</tbody></table></div></section>`;
}
function lignePredil(b,i,regle){
  const{on,m,v,ok}=b.pd,ut=ok?b.tot/m*v:0,f=x=>x?nf.format(x).replace(/\s/g,''):'';
  return `<tr class="pd"><td colspan="4"><label class="c"><input type="checkbox" id="pd-${i}" data-pd="${h(b.c)}" data-k="on" ${on?'checked':''}>Prédilution de ${h(b.nom)}</label>${on?`<div class="g2">
    <label>Masse pesée (g)<input id="pm-${i}" data-pd="${h(b.c)}" data-k="m" inputmode="decimal" value="${f(m)}"></label>
    <label>Volume de la prédilution (ml)<input id="pv-${i}" data-pd="${h(b.c)}" data-k="v" inputmode="decimal" value="${f(v)}"></label></div>
    ${!regle?'<p class="mut">Règle d\'abord la bouillie pour connaître la quantité nécessaire.</p>':!ok?`<p>Il faut au moins <b>${q(b.tot,'g')}</b> pour ${b.n} bouteille${b.n>1?'s':''}.</p>`:m<b.tot?`<p class="al">Masse insuffisante : il faut au moins ${q(b.tot,'g')} pour ${b.n} bouteille${b.n>1?'s':''}.</p>`:`<p>À répartir : <b>${n2(ut)} ml</b> (${q(b.tot,'g')}) dans ${b.n} bouteille${b.n>1?'s':''}. Excédent à éliminer : <b>${n2(v-ut)} ml</b> (${q(r3(m-b.tot),'g')}).</p>`}`:''}</td></tr>`;
}
// Surface à pulvériser : encodée dans « Bouillie », sinon lue dans le stade ou le traitement (« 2-3 f sur 50% long »).
// « 50 % levée » décrit la culture, pas la surface : il faut « sur » devant, ou longueur, largeur, surface, parcelle derrière
const NOMS_P=[[/long|length/i,'de la longueur'],[/larg|width/i,'de la largeur'],[/./,'de la surface']];
function partLue(t){
  t=txt(t);const m=t.match(/\b(?:sur|on|over)\s+(?:(?:les?|la|the)\s+)?(\d{1,3})\s*%\s*(?:(?:de|du|des|la|le|of|the)\s+)*([a-zà-ÿ]*)/i)||t.match(/(\d{1,3})\s*%\s*(?:(?:de|du|des|la|le|of|the)\s+)*(long|larg|surface|parcelle|plot|area|length|width)/i);
  const d=!m&&t.match(/(?:demi|moiti[ée])[- ]*(?:(?:de|du|des|la|le)\s+)*(long|larg|surface|parcelle)/i),v=m?+m[1]:d?50:0;
  return v>0&&v<100?{v,de:NOMS_P.find(([r])=>r.test((m?m[2]:d[1])||'x'))[1]}:null}
function part(e,pas){
  const lu=partLue(nomStade(e,pas))||e.objets.map(o=>etapes(e,o)[pas]&&partLue(o.t)).find(Boolean)||null,x=(e.reglages||{})[pas]?.part;
  return x>0?x<100?{v:x,de:lu?.v===x?lu.de:'de la surface'}:null:lu}
// Préparation d'un stade : complète quand chaque bouteille a tous ses produits, puis clôturée à la main (e.clotures[pas] = {date, heure, qui})
const complete=P=>{const L=P.O.filter(x=>x.L);return L.length>0&&L.every(x=>P.pretO(x))};
const clos=(e,pas)=>(e.clotures||{})[pas];
const leClos=k=>`le ${jr(k.date)}${k.heure?' à '+h(k.heure):''} par ${h(k.qui)}`;
function vEssai(){
  const e=essai(),st=lesStades(e);if(!st.includes(S.pas))S.pas=st[0];S.arc=arcDe(e);
  const pas=S.pas,rg=reglage(e,pas),PP=passage(e,pas),{V,O,cols,dispo,prets,pretO,perdus}=PP,fini=complete(PP),K=clos(e,pas),pt=part(e,pas),regle=rg.lha>0&&rg.vol>0;
  if(!cols.some(c=>c.c===S.prod))S.prod=(cols.find(c=>c.fait<c.n)||cols[0])?.c||null;
  const act=cols.find(c=>c.c===S.prod),ap=D.produits.get(act?.code),manque=cols.filter(c=>!c.code).length;
  const rep=Math.max(0,...e.objets.map(o=>(e.plan||[]).reduce((s,l)=>s+l.c.filter(v=>v===o.n).length,0)));
  const mini=rg.surf>0&&rep&&rg.lha>0?r3(rg.surf*(pt?pt.v/100:1)*rep*rg.lha/10000):0;
  const bts=partage(rg);
  const pdM=cols.filter(c=>c.pd?.on&&!c.pd.ok).length;
  const fe=firmeEssai(e),fk=cle(fe),deE=x=>fk&&cle(x.firme)===fk;
  const bO=S.bOuv??!regle,pO=S.pOuv??(manque>0||pdM>0);
  const TETE=`<div class="row naviE"><button class="ret" data-a="retour">${h(nomClasse(classeDe(e)))}</button><button data-a="types">Toutes les classes</button><label class="allerE"><span>Autre essai</span><select id="aller">${[...classes(),''].map(k=>{const t=h(nomClasse(k));const L=essaisVus().filter(x=>classeDe(x)===k);return L.length?`<optgroup label="${t}">${L.map(x=>`<option value="${h(x.id)}"${x.id===e.id?' selected':''}>${h(x.numero)}${x.lieu?', '+h(x.lieu):''}</option>`).join('')}</optgroup>`:''}).join('')}</select></label></div><div class="row sp"><div><h1>${h(e.numero)}</h1><p>${h(e.protocole)}${e.lieu?', '+h(e.lieu):''}</p></div><div class="row" style="align-items:end"><label>Classe<select data-classe="${h(e.id)}">${optClasse(classeDe(e))}</select></label><button data-a="essaiEdit">Modifier le protocole</button>${S.arc?'':'<button data-a="archiver">Archiver</button>'}</div></div>
  ${S.arc?`<div class="avis row sp"><span><b>Essai archivé (${S.arc}).</b> Toutes ses données sont conservées.</span><button data-a="desarchiver">Remettre dans les essais en cours</button></div>`:''}
  <div class="seg">${st.map(i=>`<button data-a="pas" data-v="${i}" aria-pressed="${!S.xl&&i===pas}">${clos(e,i)?'✓ ':''}${h(nomStade(e,i))}</button>`).join('')}<button class="ox" data-a="xl" aria-pressed="${!!S.xl}">Feuille Excel</button></div>
`;
  if(S.xl)return TETE+vueXl(e);
  return TETE+`  ${pt?`<section class="moitie"><span aria-hidden="true">!</span><div><strong>Pulvériser seulement ${nf.format(pt.v)} % ${pt.de}</strong><p>Ne traite pas toute la parcelle à ce stade.</p></div></section>`:''}
  ${K?`<section class="clos"><div><strong>✓ Préparation clôturée</strong><span>${leClos(K)}</span>${fini?'':'<b class="pbc">Le protocole ou les prélèvements ont changé depuis : il manque des produits. Rouvre la préparation pour la compléter.</b>'}</div><button data-a="rouvrir">Rouvrir</button></section>`:`<section class="pan"><button class="tit" data-a="plier" data-v="bOuv" aria-expanded="${bO}"><h2>Bouillie</h2><span class="${regle?(mini>rg.vol?'al':'mut'):'al'}">${regle?`${nf.format(rg.vol)} l par objet${bts.length>1?` en ${bts.length} bouteilles (${bts.map(v=>nf.format(v)).join(' + ')} l)`:''}, ${nf.format(rg.lha)} l/ha${mini>rg.vol?' : volume insuffisant':''}`:'à régler pour calculer les quantités'}</span><b>${bO?'Replier':'Modifier'}</b></button>
    ${bO?`<div class="g2">
    <label>Volume appliqué (l/ha)<input id="r-lha" data-r="lha" inputmode="decimal" value="${rg.lha?nf.format(rg.lha).replace(/\s/g,''):''}"></label>
    <label>Bouillie préparée par objet (l)<input id="r-vol" data-r="vol" inputmode="decimal" value="${rg.vol?nf.format(rg.vol).replace(/\s/g,''):''}"></label>
    <label>Contenance d'une bouteille (l)<input id="r-cap" data-r="cap" inputmode="decimal" value="${nf.format(rg.cap>0?rg.cap:CAP)}"></label>
    <label>Surface d'une parcelle (m², facultatif)<input id="r-surf" data-r="surf" inputmode="decimal" value="${rg.surf?nf.format(rg.surf).replace(/\s/g,''):''}"></label>
    <label>Surface à pulvériser (%)<input id="r-part" data-r="part" inputmode="decimal" value="${nf.format(pt?pt.v:100)}"></label></div>
    ${regle?`<p class="mut">Quantité = dose par ha × ${nf.format(rg.vol)} l ÷ ${nf.format(rg.lha)} l/ha</p>`:''}
    ${mini?`<p class="${mini>rg.vol?'al':''}">${rep} parcelles de ${nf.format(rg.surf)} m²${pt?`, pulvérisées à ${nf.format(pt.v)} %,`:''} demandent ${q(mini,'l')} de bouillie${mini>rg.vol?` : les ${nf.format(rg.vol)} l prévus ne suffisent pas.`:`, il restera ${q(r3(rg.vol-mini),'l')}.`}</p>`:''}`:''}</section>
  <section class="pan"><button class="tit" data-a="plier" data-v="pOuv" aria-expanded="${pO}"><h2>Produits pour ce stade</h2><span class="${manque||pdM?'al':'mut'}">${manque?`${manque} produit${manque>1?'s':''} sur ${cols.length} à relier au stock`:`${cols.length} produit${cols.length>1?'s':''} choisi${cols.length>1?'s':''}`}${pdM?', prédilution à régler':''}</span><b>${pO?'Replier':'Modifier'}</b></button>
  ${pO?`<div class="g2"><label>Firme de l'essai<input id="r-firme" data-firme="1" list="firmes" autocomplete="off" value="${h(fe)}"></label><p class="mut" style="align-self:end">Quand un produit existe de plusieurs firmes, celui de la firme de l'essai est choisi d'office.</p></div><p class="mut">Tape le code de réception (2026-41, ou juste 41), ou choisis dans la liste. Si le code n'est pas encore enregistré, l'application te demande le nom.</p><table class="stack"><thead><tr><th>Protocole</th><th>Produit du stock</th><th class="nb">À prélever</th><th class="nb">Disponible</th></tr></thead><tbody>${cols.map((b,i)=>{
    const p=D.produits.get(b.code),s=p?dispo(b.code):0,court=p&&(s<b.besoin||b.pd?.on&&!b.fait&&b.pd.m>reste(p)),ech=p&&echeance(p)&&echeance(p)<=auj();
    const L=prods().filter(x=>!x.sortie&&(reste(x)>0||x.code===b.code)).sort((x,y)=>(cle(y.nom)===b.c)-(cle(x.nom)===b.c)||x.nom.localeCompare(y.nom)||x.date.localeCompare(y.date));
    return `<tr><td><b>${h(b.nom)}</b><br><span class="mut">${b.obj.size} objet${b.obj.size>1?'s':''}</span></td><td><div class="choix"><input id="c-${i}" data-code="${h(b.c)}" data-nom="${h(b.nom)}" inputmode="numeric" autocomplete="off" enterkeyhint="next" placeholder="Code" aria-label="Code de réception pour ${h(b.nom)}" value="${p?h(b.code.slice(5)):''}"><select id="l-${i}" data-lien="${h(b.c)}" data-nom="${h(b.nom)}" aria-label="Produit du stock pour ${h(b.nom)}"><option value="">À choisir</option>${[[h(b.nom)+', firme de l\'essai ('+h(fe)+')',L.filter(x=>proche(x.nom,b.c)&&deE(x))],[fk?h(b.nom)+', autres firmes':'Nom correspondant',L.filter(x=>proche(x.nom,b.c)&&!deE(x))],['Autres produits en stock',L.filter(x=>!proche(x.nom,b.c))]].map(([t,G])=>G.length?`<optgroup label="${t}">${G.map(x=>`<option value="${h(x.code)}"${x.code===b.code?' selected':''}>${h(x.nom)} | ${h(x.firme||'firme ?')} | ${h(x.code)} | bac ${h(x.bac||'?')} | reste ${q(reste(x),x.unite)}</option>`).join('')}</optgroup>`:'').join('')}${b.code==='-'?'<option value="-" selected>Non suivi en stock</option>':''}</select></div>${origine(b,p,L,fe,deE)}${b.pb?`<br><span class="al">${h(b.pb)}</span>`:''}${ech?`<br><span class="al">À éliminer depuis le ${jr(echeance(p))}</span>`:''}</td><td class="nb">${regle?q(b.besoin,b.u):'–'}</td><td class="nb ${court?'al':''}">${p?q(s,p.unite)+(court?'<br>insuffisant':''):'–'}</td></tr>${b.pd?lignePredil(b,i,regle):''}`}).join('')}</tbody></table>`:''}</section>`}
  <section><div class="row sp"><h2>Tous les traitements${pt?` <b class="mi">${nf.format(pt.v)} % ${pt.de}</b>`:''}</h2><button data-a="voirTab">Voir tout le tableau</button></div><p class="mut" style="margin:4px 0 10px">${K?'Tableau en lecture seule.':'Touche un produit en haut du tableau, puis touche chaque bouteille où tu l\'as mis. Un V = prélevé et déduit du stock. Touche à nouveau pour corriger.'}</p>
  ${K?'':`<div class="row dj${datePrep()!==auj()?' avis':''}"><label>Date des prélèvements<input type="date" id="d-prep" data-dprep="1" max="${auj()}" value="${datePrep()}"></label>${datePrep()!==auj()?`<span>Les V que tu coches maintenant sont notés au <b>${jr(datePrep())}</b>.</span><button data-a="dAuj">Revenir à aujourd'hui</button>`:'<span class="mut">À changer si la préparation a eu lieu un autre jour.</span>'}</div>`}
  <div class="${pt?'fil':''}" data-fil="${pt?nf.format(pt.v)+' %':''}"><div id="tab" data-v="${h(e.id)}/${pas}" class="scroll${cols.length<8?' colle':''}"><table class="mat"><thead><tr><th scope="col">Objet</th><th scope="col" class="bt">Bouteille n°</th>${cols.map(c=>`<th scope="col" class="${c.c===S.prod?'act':''}"><button data-a="prod" data-v="${h(c.c)}" aria-pressed="${c.c===S.prod}"><b>${h(c.nom)}</b><small>${c.code==='-'?'non suivi':c.code?(D.produits.get(c.code)?.firme?'<b class="fi">'+h(D.produits.get(c.code).firme)+'</b> ':'')+'bac '+h(D.produits.get(c.code)?.bac||'?'):'<span class="al">à choisir</span>'}</small><small>${c.fait===c.n?'✓ ':''}${c.fait} / ${c.n}</small>${c.pd?.on?'<small class="pdl">prédilution</small>':''}</button></th>`).join('')}</tr></thead>
  <tbody>${O.filter(x=>x.L).map(x=>{const nO=x.o.n,et=pretO(x)?'prêt':'';
    const nb=x.B?.length||1,tete=`<th scope="row" rowspan="${nb}" class="${et?'fait':''}"><button data-a="obj" data-v="${nO}" aria-pressed="${S.obj===nO}">${nO}<small${pt?' class="p50"':''}>${pt?nf.format(pt.v)+' %':et}</small></button></th>`;
    if(!x.B)return `<tr>${tete}<td colspan="${cols.length+1}" class="al info">${h(x.L.err)}</td></tr>`;
    return x.B.map((B,k)=>`<tr class="${k<nb-1?'suite':''}">${k?'':tete}<td class="bt"><input id="b-${nO}-${k}" data-bout="${nO}-${k}" inputmode="numeric" maxlength="12" enterkeyhint="next" placeholder="n°" autocomplete="off" ${K?'disabled':''} value="${h(B.num)}" aria-label="Numéro de la bouteille ${k+1} de l'objet ${nO}">${B.vol?`<small>${q(B.vol,'l')}</small>`:''}</td>${cols.map(c=>{const I=x.L.items.filter(i=>i.c===c.c&&i.b===k);return `<td class="${c.c===S.prod?'act':''}">${I.map(i=>{const m=i.on,dur=i.pb&&!PB_ATT.test(i.pb);
      return `<button data-a="tic" data-v="${nO}/${i.i}" aria-pressed="${!!m}" class="${m?'mis':''}" aria-label="Bouteille ${h(B.num)||k+1}, objet ${nO}, ${h(i.p)}, ${i.dil!=null?n2(i.dil)+' ml de prédilution':i.q!=null?q(i.q,i.u):h(i.brut)}">${dur?'<span class="al">!</span>':i.dil!=null?`<b>${m?'✓ ':''}${n2(i.dil)}</b> <i class="un">ml</i>`:i.q!=null?`<b>${m?'✓ ':''}${nf.format(i.q)}</b> <i class="un">${i.u}</i>`:''}<small class="${i.on&&i.parts.length>1?'fl':i.q==null?'seul':''}">${i.on&&i.parts.length>1?`${i.parts.length} flacons`:i.dil!=null?`soit ${q(i.q,i.u)}`:h(txt(i.brut).replace(/\s*\/\s*ha\.?$/i,''))+(i.d?.u==='%'?'':'<i class="ha">/ha</i>')}</small></button>`}).join('')}</td>`}).join('')}</tr>`).join('')}).join('')}</tbody></table>${O.some(x=>!x.L)?`<p class="rien">Rien à préparer : ${O.filter(x=>!x.L).map(x=>`<b>${x.o.n}</b>${x.o.t&&!passages(x.o).length?' (témoin)':''}`).join(', ')}</p>`:''}</div></div>
  ${regle?`<p style="margin-top:10px">Compléter chaque bouteille avec de l'eau jusqu'au volume indiqué sous son numéro.</p>`:''}</section>
  ${perdus.length?`<section class="pan"><h2>Prélevé, mais plus au protocole</h2><p class="mut">Ces quantités sont toujours déduites du stock. Si le produit n'a pas été utilisé, remets-le en stock.</p>${perdus.map(x=>`<div class="row sp"><span>Objet ${x.o}${x.b?', bouteille '+(x.b+1):''} : <b>${h(x.m.nomProduit||x.m.produit)}</b> ${q(x.q,x.u)}</span><button class="r" data-a="rendre" data-v="${x.o}/${x.b}/${h(x.m.produit)}">Remettre en stock</button></div>`).join('')}</section>`:''}
  ${listeTraitements(e,st)}
  ${e.plan?.length?`<div class="${pt?'fil':''}" data-fil="${pt?nf.format(pt.v)+' %':''}">${vuePlan(e)}</div>`:''}
  ${V.length?`<section><h2>Prélèvements enregistrés</h2><table class="stack"><thead><tr><th>Date</th><th>Personne</th><th>Prélevé</th><th>Objets</th></tr></thead><tbody>${V.sort((a,b)=>b.seq-a.seq).map(m=>{const ob=new Map();for(const x of m.prises||[]){const t=((e.bouteilles||{})[pas]||{})[x.o+'-'+x.b]||x.num;ob.set(x.o,[...(ob.get(x.o)||[]),...(t?[t]:[])])}
    return `<tr><td>${jr(m.date)}</td><td>${h(m.nom)}</td><td>${[...(m.lignes||[]).map(l=>h((D.produits.get(l.code)?.nom||'')+' ('+l.code+')')+' '+q(l.qty,D.produits.get(l.code)?.unite||'')+(l.type==='E'?' (excédent éliminé)':'')),...(m.hors||[]).map(l=>h(l.nom)+' '+q(l.qty,h(l.unite))+(l.type==='E'?' (excédent éliminé)':'')+(l.supprime?' (fiche supprimée)':' (non suivi)'))].join('<br>')}</td><td>${[...ob].map(([o,t])=>h(o)+(t.length?` <span class="mut">(bout. ${h(t.join(', '))})</span>`:'')).join(', ')}</td></tr>`}).join('')}</tbody></table></section>`:''}
  ${K?'':fini?`<div class="barre fin"><div class="row sp"><div><span id="deb" hidden></span><strong>✓ Tous les produits sont dans les bouteilles</strong><span>Vérifie, puis clôture la préparation.</span></div><button class="p" data-a="cloturer">Clôturer la préparation</button></div></div>`:act?`<div class="barre"><div class="row sp"><div><span id="deb" class="al" hidden>Il y a d'autres objets plus bas : fais défiler le tableau.<br></span><b>${h(act.nom)}</b> <span class="mut">${ap?(ap.firme?h(ap.firme)+', ':'')+h(ap.code)+', bac '+h(ap.bac||'?'):act.code==='-'?'non suivi en stock':'à relier au stock'}</span>${datePrep()!==auj()?` <b class="mi">noté au ${jr(datePrep())}</b>`:''}<br>${act.fait} / ${act.n} bouteilles prélevées${(()=>{const R=[...new Set(O.filter(x=>x.L?.items.some(i=>i.c===act.c&&!i.on)).map(x=>x.o.n))];return act.fait&&R.length&&R.length<=8?`, <b class="al">reste objet${R.length>1?'s':''} ${R.join(', ')}</b>`:''})()}${regle&&act.besoin?act.pd?.on&&act.pd.ok?`, encore ${n2(act.dil)} ml de prédilution (${q(act.besoin,act.u)})`:`, encore ${q(act.besoin,act.u)}`:''}</div><div class="row">${regle&&ap&&act.fait<act.n?`<button data-a="flacon">Changer de flacon</button>`:''}${cols.length>1?`<button class="p" data-a="suiv">Produit suivant</button>`:''}</div></div></div>`:''}`;
}
// quantité restante en grand, jauge verte, orange sous 25 %, rouge sous 10 %
function jaugeR(r,p){const x=Math.max(0,Math.min(100,r/p.vol*100)),n=r>0&&x<1?'<1':Math.round(x);
  return `<span class="rq"><b>${q(r,p.unite)}</b><span class="mut">sur ${q(p.vol,p.unite)}</span></span><span class="jg"><span class="jauge"><span class="${x<10?'bas10':x<25?'bas25':''}" style="width:${r>0?Math.max(2,x):0}%"></span></span><span>${n} %</span></span>`}
const ordSt=()=>S.ord??=lsGet('ordre','nom')==='code'?'code':'nom';
const coulAn=an=>'an'+(+an%6||0); // une année garde toujours la même couleur
const etatSt=p=>S.tri==='tout'||(S.tri==='stock')===(!p.sortie&&reste(p)>0),anSt=()=>lpAns().includes(S.ans)?S.ans:'';
const stockL=()=>{const c=cle(S.cher);
  // par nom, puis du flacon le plus ancien au plus récent
  return prods().sort((a,b)=>(ordSt()==='nom'?a.nom.localeCompare(b.nom,'fr',{sensitivity:'base',numeric:true}):0)||a.code.localeCompare(b.code,'fr',{numeric:true})).filter(p=>etatSt(p)&&(!anSt()||anCode(p)===anSt())&&(!c||cle([p.nom,p.code,p.matiere,p.bac,p.firme,p.statut].join(' ')).includes(c)))};
const lignesStock=()=>stockL().map(p=>{
    const r=reste(p),e=echeance(p),t=auj(),al=!p.sortie&&r>0;
    return `<tr class="${coulAn(anCode(p))}" data-a="fiche" data-v="${h(p.code)}"><td><button class="lien" data-a="fiche" data-v="${h(p.code)}"><b>${h(p.nom)}</b></button>${p.statut?`<br><b class="stt${/non/.test(p.statut)?' non':''}">${h(p.statut)}</b>`:''}<br>${p.firme?`<b>${h(p.firme)}</b>`:'<span class="mut">firme ?</span>'}${p.matiere?`<br><span class="mut">${h(p.matiere)}</span>`:''}</td><td>${h(p.code)}</td><td>${h(p.bac)}</td><td class="rst">${p.vol==null?'<span class="al">à compléter</span>':jaugeR(r,p)}</td><td class="${al&&e&&e<=plusJ(t,60)?'al':''}">${p.sortie?'Sorti le '+jr(p.sortie):!e?'date inconnue':jr(e)+(al&&e<=t?'<br>à éliminer':al&&e<=plusJ(t,60)?'<br>bientôt':'')}</td></tr>`}).join('')||'<tr><td colspan="5">Aucun produit ne correspond.</td></tr>';
const titreStock=()=>[{stock:'En stock',fini:'Vides ou sortis',tout:'Tous les produits'}[S.tri],anSt()?'reçus en '+anSt():'toutes les années',ordSt()==='nom'?'par nom de produit':'par code',S.cher.trim()?`recherche « ${S.cher.trim()} »`:''].filter(Boolean).join(', ');
const piedStock=n=>`${n} ${n>1?'produits':'produit'}, situation au ${jr(auj())}`;
// Ce qui s'imprime selon l'onglet : titre, choix faits à l'écran, nombre de produits
const cahierL=()=>prods().filter(p=>p.code.slice(5,9)===S.annee).reverse();
const IMPR={
  stock:()=>({t:'Stock',f:'Stock',s:titreStock(),n:stockL().length}),
  perem:()=>({t:'Relevé des dates de péremptions',f:'Releve_des_dates_de_peremptions',s:S.per==='tout'?'Tous les produits':'En stock',n:peremptions().length}),
  cahier:()=>({t:'Cahier de réception '+S.annee,f:'Cahier_de_reception_'+S.annee,s:'Produits reçus en '+S.annee,n:cahierL().length})};
const btImp=n=>`<button data-a="imprimer" ${n?'':'disabled'}>${window.CIPF?'Imprimer vue interface':'Imprimer vue interface (PDF)'}</button>`;
const enteteImp=()=>{const x=$('imp'),I=IMPR[S.onglet]?.();if(x&&I)x.innerHTML=`<img alt="" src="${window.IMG?.logo||''}"><div><h1>${h(I.t)}</h1><p>${h(I.s)}</p><p>${piedStock(I.n)}</p></div>`};
addEventListener('beforeprint',enteteImp);
// Dans Claude, une page ne peut pas ouvrir la fenêtre d'impression : la liste y est remise en PDF, avec la même présentation
const COULP=[['#dcebfb','#2f7fc9'],['#fdf0c4','#d9a400'],['#fbdfe9','#cf4a82'],['#e6defb','#7a58d6'],['#d5f1ee','#1c9a8f'],['#f1e4d6','#a9723a']];
// feuille A4 : logo, titre, pied de page numéroté ; T écrit un texte, coupe le met à la largeur voulue
function pdfFeuille(I,large){
  const d=new window.jspdf.jsPDF({format:'a4',orientation:large?'landscape':'portrait'}),W=large?287:200,B=large?197:284;
  const net=s=>String(s??'').replace(/[\u202f\u00a0]/g,' ').replace(/[’‘]/g,"'").replace(/–/g,'-').replace(/œ/g,'oe').replace(/≤/g,'<='),
    T=(s,x,y,taille=9,gras=0,coul='#14201a',o)=>{d.setFont('helvetica',gras?'bold':'normal');d.setFontSize(taille);d.setTextColor(coul);d.text(Array.isArray(s)?s.map(net):net(s),x,y,o)},
    coupe=(s,l,taille,gras)=>{d.setFont('helvetica',gras?'bold':'normal');d.setFontSize(taille);return d.splitTextToSize(net(s),l)};
  if(window.IMG?.logo)d.addImage(window.IMG.logo,'PNG',10,9,31,17);
  const st=coupe(I.s,W-50,9.5);T(I.t,47,15,18,1);T(st,47,20.5,9.5);T(piedStock(I.n),47,20.5+st.length*4.3,9.5);
  const fin=()=>{const n=d.getNumberOfPages();for(let i=1;i<=n;i++){d.setPage(i);T(`${I.t}, CIPF, au ${jr(auj())}`,10,B+7,8,0,'#526058');T(`Page ${i} sur ${n}`,W,B+7,8,0,'#526058',{align:'right'})}return d.output('arraybuffer')};
  return{d,T,net,coupe,fin,W,B,y:33+(st.length-1)*4.3}}
// C : [titre, largeur en mm, aligné à droite] ; une cellule = texte ou [texte, gras, couleur]
function pdfListe(I,large,C,L){
  const F=pdfFeuille(I,large),{d,T,coupe,W,B}=F,X=[];let y=F.y,x=10;for(const c of C){X.push(x);x+=c[1]}
  const met=(s,i,y,g,coul)=>C[i][2]?T(s,X[i]+C[i][1]-4,y,9,g,coul,{align:'right'}):T(s,X[i]+1,y,9,g,coul),
    tete=()=>{C.forEach((c,i)=>met(c[0],i,y,1,'#526058'));y+=2.5;d.setDrawColor('#8fa196');d.setLineWidth(.4);d.line(10,y,W,y)};tete();
  for(const r of L){const K=r.map((k,i)=>{const[s,g,coul]=Array.isArray(k)?k:[k];return[coupe(s,C[i][1]-(C[i][2]?5:3),9,g),g,coul]}),H=Math.max(...K.map(k=>k[0].length))*4+3.4;
    if(y+H>B){d.addPage();y=14;tete()}
    K.forEach(([s,g,coul],i)=>met(s,i,y+4.8,g,coul));y+=H;d.setDrawColor('#d3dcd5');d.setLineWidth(.2);d.line(10,y,W,y)}
  return F.fin()}
const RG='#b3261e',VT='#17552f';
const PDF={stock:pdfStock,
  perem:I=>pdfListe(I,false,[['Péremption',21],['Produit',38],['Firme',25],['Code',26],['Bac',16],['Reste',19,1],['Reçu le',19],['État',26]],peremptions().map(x=>[[x.d?jr(x.d):'–',1],[x.p.nom,1,VT],x.p.firme,x.p.code,x.p.bac,q(x.r,x.p.unite),jr(x.p.date),!x.fini&&(x.n==null||x.n<=60)?[x.etat,1,RG]:x.etat])),
  cahier:I=>pdfListe(I,true,[['Date',22],['Code',30],['Produit',58],['Firme',38],['Volume',24,1],['Autorisation',25],['Sécurité',21],['Reçu par',34],['Date de sortie',25]],cahierL().map(p=>[jr(p.date),[p.code,1,VT],p.nom,p.firme,p.vol==null?['à compléter',1,RG]:q(p.vol,p.unite),p.autorisation?'OK':['manque',1,RG],p.securite?'OK':['manque',1,RG],p.nomRecep,sortieCahier(p)?jr(sortieCahier(p)):'']))};
function pdfStock(I){
  const L=stockL(),F=pdfFeuille(I),{d,T,net,coupe}=F,X=[10,86,117,133,174],t=auj();let y=F.y;
  const tete=()=>{['Produit','Code','Bac','Quantité restante','À éliminer le'].forEach((s,i)=>T(s,X[i]+(i?0:4),y,8.5,1,'#526058'));y+=2.5};tete();
  if(!L.length)T('Aucun produit ne correspond.',14,y+6,10);
  for(const p of L){
    const r=reste(p),e=echeance(p),al=!p.sortie&&r>0,B=[];
    for(const s of coupe(p.nom,70,10.5,1))B.push([s,10.5,1,'#17552f',4.6]);
    if(p.statut)B.push([p.statut,7.5,1,'',5]);
    B.push(p.firme?[p.firme,9,1,'#14201a',4.1]:['firme ?',9,0,'#526058',4.1]);
    for(const s of p.matiere?coupe(p.matiere,70,8.5):[])B.push([s,8.5,0,'#526058',3.8]);
    const bac=coupe(p.bac,14,9),H=Math.max(13,B.reduce((a,b)=>a+b[4],0)+3.6,bac.length*4+4);
    if(y+H>284){d.addPage();y=14;tete()}
    const[f,b]=COULP[+anCode(p)%6||0];d.setFillColor(f);d.rect(10,y,190,H,'F');d.setFillColor(b);d.rect(10,y,1.6,H,'F');d.setDrawColor('#ffffff');d.setLineWidth(.4);d.line(10,y+H,200,y+H);
    let z=y+1.4;for(const[s,taille,gras,coul,haut]of B){
      if(!coul){const non=/non/.test(s);d.setFont('helvetica','bold');d.setFontSize(taille);d.setFillColor(non?'#f6a21c':'#17552f');d.roundedRect(14,z+.6,d.getTextWidth(net(s))+3,4,1,1,'F');T(s,15.5,z+3.5,taille,1,non?'#1b1200':'#ffffff')}
      else T(s,14,z+haut-.9,taille,gras,coul);z+=haut}
    T(p.code,X[1],y+5,9);T(bac,X[2],y+5,9);
    if(p.vol==null)T('à compléter',X[3],y+5,9,1,'#b3261e');
    else{const x=Math.max(0,Math.min(100,r/p.vol*100));T(q(r,p.unite),X[3],y+5.3,11,1);T('sur '+q(p.vol,p.unite),X[3]+37,y+5.3,7.5,0,'#526058',{align:'right'});
      d.setFillColor('#ffffff');d.roundedRect(X[3],y+7.3,28,2.4,1.2,1.2,'F');if(r>0){d.setFillColor(x<10?'#c4302b':x<25?'#e08a00':'#2f8a4e');const l=Math.max(2,x)*.28,a=Math.min(1.2,l/2);d.roundedRect(X[3],y+7.3,l,2.4,a,a,'F')}
      T((r>0&&x<1?'<1':Math.round(x))+' %',X[3]+37,y+9.5,7.5,1,'#14201a',{align:'right'})}
    const ko=al&&e&&e<=plusJ(t,60);T(p.sortie?'Sorti le '+jr(p.sortie):e?jr(e):'date inconnue',X[4],y+5,8.5,ko,ko?'#b3261e':'#14201a');if(ko)T(e<=t?'à éliminer':'bientôt',X[4],y+9,8.5,1,'#b3261e');
    y+=H}
  return F.fin();
}
async function imprimer(){
  if(window.CIPF){enteteImp();window.print();return}
  try{if(!dl)throw{msg:"Le téléchargement n'est pas disponible dans cette vue. Ouvre l'application dans un navigateur."};
    toast('Préparation du PDF…');await charge('https://cdn.jsdelivr.net/npm/jspdf@3.0.3/dist/jspdf.umd.min.js').catch(()=>{throw{msg:"Le module d'impression n'a pas pu être chargé. Vérifie la connexion."}});
    const I=IMPR[S.onglet]();await dl.save({filename:`CIPF_${I.f}_${auj()}.pdf`,data:PDF[S.onglet](I)});toast("PDF prêt : ouvre-le pour l'imprimer")}
  catch(e){toast(e?.code==='declined'?'Téléchargement annulé':e?.msg||"Le PDF n'a pas pu être enregistré. Réessaie depuis un navigateur.");if(!e?.code&&!e?.msg)console.error(e)}
}
// un classeur par année de réception, comme en Excel : l'année choisie dans la liste, sinon l'année en cours
const anClas=()=>anSt()||(a=>lpAns().includes(a)||!lpAns().length?a:lpAns()[0])(auj().slice(0,4));
function vStock(){
  return `<div id="imp"></div><div class="row sp ecr"><h1>Stock</h1></div>
  <div class="row ecr"><button data-a="import" data-v="fiches">Importer CIPF EN003 Classeur de stockage (${auj().slice(0,4)-1})</button><button data-a="xClasseur" ${D.produits.size?'':'disabled'}>Télécharger CIPF EN003 Classeur de stockage (${anClas()})</button>${btImp(D.produits.size)}</div>
  <div class="g2 ecr"><label>Rechercher<input id="cher" type="search" placeholder="Nom, firme, code, matière active, bac" value="${h(S.cher)}"></label><div style="align-self:end" class="seg">${[['stock','En stock'],['fini','Vides ou sortis'],['tout','Tous']].map(([v,t])=>`<button data-a="tri" data-v="${v}" aria-pressed="${S.tri===v}">${t}</button>`).join('')}</div></div>
  <div class="row sp ecr"><div class="row"><span>Trier par</span><div class="seg">${[['nom','Nom du produit'],['code','Code']].map(([v,t])=>`<button data-a="ord" data-v="${v}" aria-pressed="${ordSt()===v}">${t}</button>`).join('')}</div></div>${lpAns().length?`<div class="row leg"><span class="mut">Année de réception</span>${['',...lpAns()].map(a=>`<button data-a="ans" data-v="${a}" class="${a?coulAn(a):''}" aria-pressed="${a===anSt()}">${a||'Toutes'} (${prods().filter(p=>etatSt(p)&&(!a||anCode(p)===a)).length})</button>`).join('')}</div>`:''}</div>
  <table class="stack"><thead><tr><th>Produit</th><th>Code</th><th>Bac</th><th class="rst">Quantité restante</th><th>À éliminer le</th></tr></thead><tbody id="lst">${lignesStock()}</tbody></table>`;
}
// Listing produits : une ligne par produit reçu, chaque case s'enregistre dès qu'on la quitte
const LPT=[['firme','Firme',130],['bac','Bac',70],['lot','N° lot',120]],LPF=[['agreation','N° I/U ou agréation',130],['nature','Nature',140],['matiere','Matière active et concentration',230],['formulation','Formulation',110],['usage','Usage sur culture',170],['mode',"Mode d'action",160],['doses',"Doses d'emploi",140],['delais','Délais',120],['recommandation','Recommandation',220],['risque','Phrases de risque (H, EUH, P)',240],['recolte','Destination de la récolte',330]];
const LPW=[['Produit',230],['Statut du produit',285],...LPT.map(x=>[x[1],x[2]]),['Reçu le',160],['Quantité reçue',110],["Date d'élimination",160],...LPF.map(x=>[x[1],x[2]]),["Fiche d'autorisation",100],['Fiche de sécurité',90],['Toxicité',420]];
const lpKo=new Map(); // cases refusées ou pas enregistrées : la saisie reste visible, en rouge
let lpN=0;
const grandQ=p=>p.vol==null?'':p.vol>=1000?nf.format(p.vol/1000).replace(/\s/g,'')+(p.unite==='ml'?' l':' kg'):nf.format(p.vol)+' '+p.unite;
const anCode=p=>p.code.slice(5,9),lpAns=()=>[...new Set(prods().map(anCode))].sort().reverse();
// année la plus récente d'office ; par code croissant
const lpAn=()=>{const A=lpAns();return S.lpa==='tout'||A.includes(S.lpa)?S.lpa:S.lpa=A[0]||'tout'};
const lpL=()=>{const c=cle(S.chl),an=lpAn();return prods().reverse().filter(p=>(an==='tout'||anCode(p)===an)&&(S.lpv!=='stock'||!p.sortie&&(p.vol==null||reste(p)>0))&&(!c||cle([p.nom,p.code,p.firme,p.bac,p.lot,p.nature,p.matiere,p.usage,p.statut].join(' ')).includes(c)))};
function lignesLp(){
  const cel=(p,k,l,v,x='')=>{const ko=lpKo.get(p.code+'/'+k);return `<input id="lp-${h(p.code)}-${k}" data-lp="${k}" data-c="${h(p.code)}" aria-label="${h(l)}, ${h(p.nom)}" autocomplete="off" class="${ko!=null?'ko':''}" value="${h(ko??v??'')}" ${x}>`},
    coche=(p,k,l)=>`<label class="lpc"><input type="checkbox" data-lp="${k}" data-c="${h(p.code)}" aria-label="${h(l)}, ${h(p.nom)}" ${p[k]?'checked':''}></label>`;
  return lpL().map(p=>`<tr><th scope="row"><button class="lien" data-a="fiche" data-v="${h(p.code)}">${h(p.code)}</button>${cel(p,'nom','Nom du produit',p.nom)}</th><td><select data-lp="statut" data-c="${h(p.code)}" aria-label="Statut, ${h(p.nom)}" class="${p.statut?/non/.test(p.statut)?'non':'oui':''}"><option value="">À choisir</option>${STATUTS.map(x=>`<option${x===p.statut?' selected':''}>${x}</option>`).join('')}</select></td>${LPT.map(([k,l])=>`<td>${cel(p,k,l,p[k],k==='firme'?'list="firmes"':'')}</td>`).join('')}<td>${cel(p,'date','Reçu le',p.date,'type="date"')}</td><td>${p.vol==null?`<button data-a="modProduit" data-v="${h(p.code)}">Compléter</button>`:cel(p,'vol','Quantité reçue',grandQ(p))}</td><td>${cel(p,'elim',"Date d'élimination",echeance(p),'type="date"')}</td>${LPF.map(([k,l])=>k==='recolte'?`<td><select id="lp-${h(p.code)}-recolte" data-lp="recolte" data-c="${h(p.code)}" aria-label="${l}, ${h(p.nom)}">${optRecolte(p.recolte)}</select></td>`:`<td>${cel(p,k,l,p[k],k==='agreation'?'':`list="lpd-${k}"`)}</td>`).join('')}<td>${coche(p,'autorisation',"Fiche d'autorisation présente")}</td><td>${coche(p,'securite','Fiche de sécurité présente')}</td><td><div class="lpx">${toxDe(p).map(([k,t])=>`<label title="${t}"><input type="checkbox" data-lp="tox" data-k="${k}" data-c="${h(p.code)}" aria-label="${t}, ${h(p.nom)}" ${p.tox?.includes(k)?'checked':''}>${logo(k,38)}</label>`).join('')}</div></td></tr>`).join('')||'<tr><td colspan="23">Aucun produit ne correspond.</td></tr>';
}
function vProduits(){
  const lp=(k)=>[...new Set(prods().map(p=>txt(p[k])).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'fr')).map(v=>`<option value="${h(v)}">`).join('');
  return `<div class="row sp"><h1>Listing produits</h1><div class="row"><button data-a="xProduits" ${D.produits.size?'':'disabled'}>Listing en Excel</button><button class="p" data-a="reception">Nouvelle réception</button></div></div>
  ${D.produits.size?`<div class="seg typs" aria-label="Année de réception">${[...lpAns(),'tout'].map(a=>`<button data-a="lpa" data-v="${a}" aria-pressed="${a===lpAn()}">${a==='tout'?'Toutes les années':a} <span>${prods().filter(p=>a==='tout'||anCode(p)===a).length}</span></button>`).join('')}</div>`:''}
  <div class="g2"><label>Rechercher<input id="cherl" type="search" value="${h(S.chl)}"></label><div style="align-self:end" class="seg">${[['tout','Tous les produits'],['stock','En stock']].map(([v,t])=>`<button data-a="lpv" data-v="${v}" aria-pressed="${(S.lpv||'tout')===v}">${t}</button>`).join('')}</div></div>
  ${D.produits.size?`<p class="row sp"><span class="mut">Écris directement dans les cases : tout s'enregistre en passant à la suivante. La touche Entrée descend au produit suivant.</span><b id="lpE" role="status">${lpEtat()}</b></p>
  <div id="lp"><table style="width:${LPW.reduce((t,x)=>t+x[1],0)}px"><thead><tr>${LPW.map(([t,w])=>`<th style="width:${w}px">${t}</th>`).join('')}</tr></thead><tbody id="lpb">${lignesLp()}</tbody></table></div>${LPF.slice(1).map(([k])=>`<datalist id="lpd-${k}">${lp(k)}</datalist>`).join('')}`:`<div class="vide"><h2>Aucun produit</h2><p>Encode une première réception.</p></div>`}`;
}
const lpEtat=()=>lpN?'Enregistrement…':lpKo.size?`<span class="al">${lpKo.size} case${lpKo.size>1?'s':''} à corriger</span>`:'<span class="okv">✓ Tout est enregistré</span>';
const lpMaj=()=>{if($('lpE'))$('lpE').innerHTML=lpEtat()};
// Seule la case modifiée change dans la fiche, relue à l'instant et sous verrou : deux personnes peuvent remplir le listing ensemble.
// Les cases remplies pendant un enregistrement partent en une fois au suivant.
let lpFile=[],lpOcc=false;
function poserProduit(code,patch,k,saisie){lpFile.push({code,patch,k,saisie});lpN++;lpMaj();if(!lpOcc)viderLp()}
async function viderLp(){
  lpOcc=true;await new Promise(r=>setTimeout(r,0));
  while(lpFile.length){const lot=lpFile;lpFile=[];const G=new Map();for(const x of lot)G.set(x.code,[...(G.get(x.code)||[]),x]);
    const fin=(L,e)=>{for(const x of L){const cl=x.code+'/'+x.k,t=$('lp-'+x.code+'-'+x.k);if(e){if(x.saisie!=null){lpKo.set(cl,x.saisie);t?.classList.add('ko')}}else{lpKo.delete(cl);t?.classList.remove('ko')}lpN--}if(e)toast(errTxt(e));lpMaj()};
    try{await verrou('fiches',async()=>{
      for(const[code,L]of[...G])try{const s=await attendre(db.doc('produits/'+code).get());if(!s.exists)throw{msg:`${code} a été supprimé.`};
        const y=propre(s.data());delete y.id;for(const x of L)Object.assign(y,typeof x.patch==='function'?x.patch(y):x.patch);
        await ecrire('produits/'+code,y);G.delete(code);fin(L)}catch(e){G.delete(code);fin(L,e)}})}
    catch(e){for(const L of G.values())fin(L,e)}}
  lpOcc=false;
}
function changerLp(t){
  const c=t.dataset.c,k=t.dataset.lp,p=D.produits.get(c);if(!p)return;
  if(k==='tox'){const g=t.dataset.k,on=t.checked;poserProduit(c,y=>({tox:Object.keys(TOX).filter(x=>x===g?on:(y.tox||[]).includes(x))}),k);return}
  if(t.type==='checkbox'){poserProduit(c,{[k]:t.checked},k);return}
  const v=t.value.trim(),non=m=>{lpKo.set(c+'/'+k,v);t.classList.add('ko');lpMaj();toast(m)};
  if(k==='statut'){t.className=v?/non/.test(v)?'non':'oui':'';poserProduit(c,{statut:v},k);return}
  if(k==='recolte'&&v&&!RECOLTE[v])return non('La destination de la récolte est un chiffre de 1 à 6.');
  if(k==='nom'&&!v)return non('Indique le nom du produit.');
  if(k==='date'){if(!v)return non('Indique la date de réception.');if(v.slice(0,4)!==c.slice(5,9))return non(`L'année doit être celle du code : ${c.slice(5,9)}.`);
    const e=$('lp-'+c+'-elim');if(e&&!p.elim)e.value=CALC.plusAns(v,2)}
  if(k==='elim'){poserProduit(c,y=>({elim:v===CALC.plusAns(y.date,2)?'':v}),k,v);return}
  if(k==='vol'){const d=CALC.dose(v);if(!d||d.u==='%'||!(d.v>0))return non('Écris la quantité avec son unité, par exemple 5 l ou 500 g.');
    const vol=r3(d.v*(d.u==='l'||d.u==='kg'?1000:1)),u=d.u==='l'||d.u==='ml'?'ml':'g',us=sorti(p);
    if(u!==p.unite&&(us>0||p.reprise))return non(`Ce flacon est déjà utilisé en ${p.unite} : garde la même sorte d'unité.`);
    if(vol<us)return non(`Impossible : ${q(us,p.unite)} sont déjà sortis de ce flacon.`);
    t.value=grandQ({vol,unite:u});poserProduit(c,{vol,unite:u},k,v);return}
  poserProduit(c,{[k]:v},k,v);
}
// Formulaire EN048 : produits non agréés utilisés dans les essais autres que GEP. Une ligne par essai et par produit
function notif(an){
  const parNum=new Map([...D.essais.values()].map(e=>[cle(e.numero),e])),G=new Map(),sansStatut=new Map(),aClasser=new Set(),inconnus=new Set();
  for(const m of mouv()){if(m.annule||m.type!=='U'||!m.date?.startsWith(an))continue;
    const e=D.essais.get(m.essaiId)||parNum.get(cle(m.essai));
    for(const l of m.lignes||[]){const p=D.produits.get(l.code);if(!p||l.type==='E'||!(l.qty>0)||!m.essai&&!e)continue;
      const k=e?classeDe(e):null;if(k&&estGep(k))continue;
      if(!p.statut){if(e)sansStatut.set(p.code,p);continue}
      if(!/non agréé/i.test(p.statut))continue;
      if(!e){inconnus.add(m.essai);continue}
      if(!k){aClasser.add(e);continue}
      const c=[e.id,cle(p.nom),cle(p.matiere),cle(p.agreation),p.unite].join('|'),t=G.get(c)||{e,p,q:0,O:new Set(),n:0,d:m.date};
      t.q=r3(t.q+l.qty);// nombre de traitements = objets différents traités avec ce produit ; sur une fiche papier, le nombre qui y est noté
      const ob=(m.prises||[]).filter(x=>x.code===l.code);ob.length?ob.forEach(x=>t.O.add(x.o)):t.n+=l.nbObj||0;if(m.date<t.d)t.d=m.date;G.set(c,t)}}
  // début de l'essai : première préparation, tous produits confondus, sauf date encodée
  const deb=e=>e.debut||mouv().filter(m=>!m.annule&&m.type==='U'&&(m.essaiId===e.id||cle(m.essai)===cle(e.numero))&&m.date).map(m=>m.date).sort()[0]||'';
  return{L:[...G.values()].map(t=>({...t,nb:t.O.size+t.n,debut:deb(t.e),culture:t.e.culture||''})).sort((a,b)=>ordre(a.e.numero,b.e.numero)||a.p.nom.localeCompare(b.p.nom,'fr')),sansStatut:[...sansStatut.values()],aClasser:[...aClasser],inconnus:[...inconnus]};
}
const anNotif=()=>{const A=[...new Set([auj().slice(0,4),...mouv().filter(m=>m.type==='U'&&m.date).map(m=>m.date.slice(0,4))])].sort().reverse();if(!A.includes(S.ann))S.ann=A[0];return A};
const kgl=t=>(t.q/1000).toLocaleString('fr-BE',{maximumFractionDigits:5})+(t.p.unite==='ml'?' l':' kg');
function vNotif(){
  const A=anNotif(),{L,sansStatut,aClasser,inconnus}=notif(S.ann),vu=new Set(),cult=[...new Set([...D.essais.values()].map(e=>txt(e.culture)).filter(Boolean))].sort();
  const mq=(v,p)=>v?h(v):`<button class="lien al" data-a="modProduit" data-v="${h(p.code)}">à compléter</button>`;
  return `<div class="row sp"><h1>Notification essais non-GEP</h1><div class="row"><button data-a="notifiant">Données du notifiant</button><button class="p" data-a="xNotif" ${L.length?'':'disabled'}>Formulaire EN048 en Excel</button></div></div>
  <div class="seg">${A.map(a=>`<button data-a="ann" data-v="${a}" aria-pressed="${a===S.ann}">${a}</button>`).join('')}</div>
  <p class="mut">Produits non agréés prélevés en ${S.ann} dans tous les essais, sauf les essais GEP.</p>
  ${aClasser.length?`<div class="avis"><b>Essais à classer, pas encore repris :</b> ${aClasser.map(e=>`<button class="lien" data-a="ouvrir2" data-v="${h(e.id)}">${h(e.numero)}</button>`).join(', ')}</div>`:''}
  ${sansStatut.length?`<div class="avis"><b>Produits sans statut, pas encore repris :</b> ${sansStatut.map(p=>`<button class="lien" data-a="modProduit" data-v="${h(p.code)}">${h(p.nom)} (${h(p.code)})</button>`).join(', ')}</div>`:''}
  ${inconnus.length?`<div class="avis"><b>N° d'essai absents de l'application, pas repris :</b> ${inconnus.map(h).join(', ')}</div>`:''}
  ${L.length?`<div class="scroll"><table class="stack notif"><thead><tr><th>N° d'essai</th><th>Type de produit</th><th>Produit</th><th>Substance active et teneur</th><th>Culture</th><th>Début d'essai</th><th>N° IU</th><th>Lieu</th><th class="nb">Quantité utilisée</th><th class="nb">Nombre de traitements<br><span class="mut">(objets traités)</span></th></tr></thead><tbody>${L.map(t=>{const un=!vu.has(t.e.id);vu.add(t.e.id);
    return `<tr><td><button class="lien" data-a="ouvrir2" data-v="${h(t.e.id)}"><b>${h(t.e.numero)}</b></button></td><td>${mq(t.p.nature,t.p)}</td><td><b>${h(t.p.nom)}</b></td><td>${mq(t.p.matiere,t.p)}</td><td>${un?`<input data-essai="culture" data-v="${h(t.e.id)}" list="cult" autocomplete="off" aria-label="Culture de l'essai ${h(t.e.numero)}" class="${t.culture?'':'manq'}" value="${h(t.culture)}">`:h(t.culture)}</td><td>${un?`<input type="date" data-essai="debut" data-v="${h(t.e.id)}" aria-label="Début de l'essai ${h(t.e.numero)}" value="${h(t.debut)}">`:jr(t.debut)}</td><td>${mq(t.p.agreation,t.p)}</td><td>${h(t.e.lieu)||'<span class="al">à compléter</span>'}</td><td class="nb"><b>${kgl(t)}</b></td><td class="nb">${t.nb||'<span class="al">à compléter</span>'}</td></tr>`}).join('')}</tbody></table></div><datalist id="cult">${cult.map(x=>`<option value="${h(x)}">`).join('')}</datalist><p class="mut">La superficie traitée reste vide dans le fichier Excel : à remplir à la main.</p>`
  :`<div class="vide"><h2>Rien à notifier en ${S.ann}</h2><p>Aucun produit « non agréé » n'a été prélevé dans un essai autre que GEP.</p></div>`}`;
}
// Une préparation = un jour, un essai, un passage
function preparations(){
  const G=new Map();
  for(const m of mouv()){if(m.annule||!m.essai||!m.date||m.type==='A')continue;
    const k=[m.date,m.essai,m.passage??''].join('|'),g=G.get(k)||{date:m.date,essai:m.essai,essaiId:m.essaiId,pas:m.passage,stade:D.essais.has(m.essaiId)&&m.passage!=null?nomStade(D.essais.get(m.essaiId),m.passage):m.stade||'',P:new Map(),qui:new Set(),seq:m.seq};
    const exc=m.type==='E';if(m.nom&&!exc)g.qui.add(m.nom);
    const aj=(c,nom,firme,u,l)=>{const t=g.P.get(c)||{code:c,nom,firme,u,q:0,e:0,nb:0,ob:new Set()};if(l.type==='E'||exc)t.e=r3(t.e+l.qty);else{t.q=r3(t.q+l.qty);const O=(m.prises||[]).filter(x=>x.code===c);O.length?O.forEach(x=>t.ob.add(x.o)):t.nb+=l.nbObj||0}g.P.set(c,t)};
    for(const l of m.lignes||[]){const p=D.produits.get(l.code);aj(l.code,p?.nom||l.code,p?.firme||'',p?.unite||'',l)}
    for(const l of m.hors||[])aj(l.nom,l.nom,'',l.unite,l);
    G.set(k,g)}
  return[...G.values()].map(g=>({...g,P:[...g.P.values()].map(t=>({...t,nb:t.nb+t.ob.size})).sort((a,b)=>a.nom.localeCompare(b.nom))})).sort((a,b)=>a.date.localeCompare(b.date)||ordre(a.essai,b.essai)||(a.pas??0)-(b.pas??0));
}
const jours=(a,b)=>Math.round((Date.parse(b)-Date.parse(a))/864e5);
function peremptions(){
  const L=prods().map(p=>({p,r:reste(p),d:echeance(p)})).filter(x=>S.per==='tout'||!x.p.sortie&&x.r>0);
  return L.map(x=>{const n=x.d?jours(auj(),x.d):null;return{...x,n,fini:!!x.p.sortie||x.r<=0,etat:x.p.sortie?'Sorti le '+jr(x.p.sortie):x.r<=0?'Vide':n==null?'Date inconnue':n<0?`Périmé depuis ${-n} j`:n===0?"Périme aujourd'hui":n<=60?`Encore ${n} j`:n<730?`Encore ${Math.round(n/30.4)} mois`:`Encore ${Math.floor(n/365)} ans`}}).sort((a,b)=>a.fini-b.fini||!a.d-!b.d||a.d.localeCompare(b.d)||a.p.nom.localeCompare(b.p.nom));
}
const prepAnnee=()=>{const T=preparations(),an=[...new Set([auj().slice(0,4),...T.map(g=>g.date.slice(0,4))])].sort().reverse();if(!an.includes(S.anp))S.anp=an[0];return{an,L:T.filter(g=>g.date.slice(0,4)===S.anp)}};
function vListings(){
  const per=S.onglet==='perem';
  if(per){const L=peremptions(),pb=L.filter(x=>!x.fini&&x.n!=null&&x.n<=0).length;
    return `<div id="imp"></div><div class="row sp ecr"><h1>Relevé des dates de péremptions</h1><div class="row"><button data-a="xPer" ${L.length?'':'disabled'}>Listing en Excel</button>${btImp(L.length)}</div></div>
    <div class="row sp ecr"><div class="seg">${[['stock','En stock'],['tout','Tous les produits']].map(([v,t])=>`<button data-a="per" data-v="${v}" aria-pressed="${(S.per||'stock')===v}">${t}</button>`).join('')}</div>${pb?`<span class="al">${pb} produit${pb>1?'s':''} périmé${pb>1?'s':''} encore en stock</span>`:''}</div>
    ${L.length?`<div class="scroll"><table class="stack"><thead><tr><th>Péremption</th><th>Produit</th><th>Firme</th><th>Code</th><th>Bac</th><th class="nb">Reste</th><th>Reçu le</th><th>État</th></tr></thead><tbody>${L.map(x=>`<tr data-a="fiche" data-v="${h(x.p.code)}"><td><b>${x.d?jr(x.d):'–'}</b></td><td><button class="lien" data-a="fiche" data-v="${h(x.p.code)}">${h(x.p.nom)}</button></td><td>${h(x.p.firme)}</td><td class="nw">${h(x.p.code)}</td><td>${h(x.p.bac)}</td><td class="nb">${q(x.r,x.p.unite)}</td><td>${jr(x.p.date)}</td><td class="nw ${!x.fini&&(x.n==null||x.n<=60)?'al':''}">${x.etat}</td></tr>`).join('')}</tbody></table></div>`:'<div class="vide"><h2>Aucun produit</h2></div>'}`}
  const{an,L}=prepAnnee();
  return `<div class="row sp"><h1>Synthèse des dates de préparations</h1><button data-a="xPrep" ${L.length?'':'disabled'}>Listing ${S.anp} en Excel</button></div>
  <div class="seg">${an.map(a=>`<button data-a="anp" data-v="${a}" aria-pressed="${a===S.anp}">${a}</button>`).join('')}</div>
  ${L.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Essai</th><th>Stade</th><th>Produit</th><th class="nb">Quantité</th><th class="nb">Objets traités</th><th>Préparé par</th></tr></thead><tbody>${L.map((g,i)=>g.P.map((p,n)=>`<tr${n<g.P.length-1?' class="su"':''}>${n?'<td></td><td></td><td></td>':`<td>${g.date!==L[i-1]?.date?`<b>${jr(g.date)}</b>`:`<span class="mut">${jr(g.date)}</span>`}</td><td>${D.essais.has(g.essaiId)?`<button class="lien" data-a="versEssai" data-v="${h(g.essaiId)}/${g.pas}"><b>${h(g.essai)}</b></button>`:`<b>${h(g.essai)}</b>`}</td><td>${h(g.stade)}</td>`}<td>${h(p.nom)}${p.firme?` <span class="mut">${h(p.firme)}</span>`:''}</td><td class="nb">${p.q?`<b>${q(p.q,p.u)}</b>`:''}${p.e?`${p.q?'<br>':''}<span class="mut">excédent éliminé ${q(p.e,p.u)}</span>`:''}</td><td class="nb">${p.nb||''}</td><td>${n?'':h([...g.qui].join(', '))}</td></tr>`).join('')).join('')}</tbody></table></div>`:`<div class="vide"><h2>Aucune préparation en ${S.anp}</h2><p>Chaque produit prélevé dans un essai s'inscrit ici, à sa date.</p></div>`}`;
}
// onglet Sauvegardes : le même pour les deux versions, ouvert à tous.
// Deux fichiers à ne pas confondre : les données (à remettre dans l'application) et la copie en lecture seule (à ouvrir).
function vSauve(){
  const d=String(lsGet('sauve','')).slice(0,10),j=d?Math.round((new Date(auj())-new Date(d))/864e5):0,non=lecture()?'disabled':'',dos=window.CIPF?.dossier,nd=dos?.possible?dos.nom():'';
  const L=(t,x)=>`<div><dt>${t}</dt><dd>${x}</dd></div>`,B=(act,t,p)=>`<div class="row">${nd?`<button class="${p}" data-a="${act}" data-v="dossier" ${non}>${t}</button><button data-a="${act}" ${non}>Télécharger seulement</button>`:`<button class="${p}" data-a="${act}" ${non}>${t}</button>`}</div>`;
  const der=`<p class="${d&&j<=14?'mut':'al'}">${d?`Dernière sauvegarde depuis cet appareil : ${jr(d)}${j>14?`, il y a ${j} jours`:''}.`:'Aucune sauvegarde faite depuis cet appareil.'}</p>`;
  // Téléphone, tablette : seulement la sauvegarde des données. Le partage vers OneDrive n'ouvre que « Mes fichiers »,
  // jamais les bibliothèques SharePoint : on télécharge donc, puis on charge le fichier depuis l'application OneDrive.
  if(MOBILE)return `<h1>Sauvegarder les données</h1>${non?'<p class="avis">Hors connexion, la sauvegarde n\'est pas disponible.</p>':''}
  <section class="pan don"><h2>1. Ici</h2><p>Télécharge la sauvegarde sur cet appareil.</p>${der}<div class="row"><button class="p" data-a="sauver" ${non}>Télécharger la sauvegarde</button></div></section>
  <section class="pan"><h2>2. Dans l'application OneDrive</h2><ol><li>Touche <b>Bibliothèques</b>, puis <b>Espace commun</b>.</li><li>Ouvre le dossier <b>Sauvegarde Stock produits GEP</b>.</li><li>Touche le <b>+</b>, puis charge un fichier.</li><li>Dans <b>Téléchargements</b>, choisis le fichier <b>CIPF_sauvegarde_donnees</b> le plus récent.</li><li>Vérifie qu'il apparaît dans le dossier.</li></ol><p class="mut">Pas dans « Mes fichiers » : tes collègues ne le verraient pas.</p></section>
  <p class="mut">Ce fichier ne se lit pas directement : il sert à récupérer les données en cas de problème. La copie en lecture seule et la remise d'une sauvegarde se font sur un ordinateur.</p>`;
  return `<h1>Sauvegardes</h1>${non?'<p class="avis">Hors connexion, les sauvegardes ne sont pas disponibles.</p>':''}
  <p>Il y a deux fichiers différents. L'un ne remplace pas l'autre.</p>
  <div class="duo"><section class="pan don"><h2><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6c0-4 16-4 16 0v12c0 4-16 4-16 0zM4 6c0 4 16 4 16 0M4 12c0 4 16 4 16 0"/></svg>Sauvegarde des données</h2><p class="role">Pour récupérer les données en cas de problème</p>
  <dl>${L('Lecture','<b>Ne se lit pas directement.</b> Il faut la remettre dans l\'application, avec le bouton en bas de cette page.')}${L('Contenu','Toutes les données, avec les feuilles Excel des essais')}${L('Fichier','<code>CIPF_sauvegarde_donnees_…json</code>')}</dl>
  <p class="${d&&j<=14?'mut':'al'}">${d?`Dernière sauvegarde depuis cet appareil : ${jr(d)}${j>14?`, il y a ${j} jours`:''}.`:'Aucune sauvegarde faite depuis cet appareil.'}</p>${B('sauver','Sauvegarder les données','p')}</section>
  <section class="pan lec"><h2><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12c5-9 15-9 20 0-5 9-15 9-20 0z"/><circle cx="12" cy="12" r="3"/></svg>Copie en lecture seule</h2><p class="role">Pour regarder l'application, sans rien modifier</p>
  <dl>${L('Lecture','<b>S\'ouvre d\'un double-clic</b> sur un ordinateur, sans internet ni mot de passe.')}${L('Contenu','Tous les écrans, comme au moment de la copie, sans les feuilles Excel')}${L('Fichier','<code>CIPF_copie_lecture_seule_…html</code>')}</dl>
  <p class="al">Ce n'est pas une sauvegarde : elle ne permet pas de récupérer les données.</p>${B('consulter','Créer la copie en lecture seule','v')}</section></div>
  ${nd?`<p class="mut">Les deux fichiers vont dans le dossier partagé <b>${h(nd)}</b>, choisi sur cet ordinateur. OneDrive les envoie ensuite sur SharePoint. <button class="lien" data-a="dossier">Changer de dossier</button> <button class="lien" data-a="dossierNon">Ne plus l'utiliser</button></p>`:''}${window.CIPF?'':'<p class="mut">L\'enregistrement direct dans le dossier partagé SharePoint marche seulement sur ton site GitHub. Ici, le fichier se télécharge : glisse-le ensuite dans le dossier.</p>'}
  ${dos&&!nd?`<section class="pan"><h2>Enregistrer directement sur SharePoint</h2>${dos.possible?`<ol><li>Vérifie que le dossier partagé apparaît dans l'Explorateur de fichiers de cet ordinateur. Sinon, ouvre-le dans SharePoint et clique sur « Ajouter un raccourci à OneDrive ».</li><li>Choisis-le ici, une seule fois.</li></ol><div class="row"><button data-a="dossier" ${non}>Choisir le dossier partagé…</button></div>`:`<p>Cette fonction marche sur un ordinateur, avec Chrome ou Edge. Sur cet appareil, télécharge le fichier, puis ajoute-le au dossier partagé avec l'application OneDrive.</p>`}</section>`:''}
  <section class="pan"><h2>Remettre une sauvegarde des données</h2><p>À utiliser seulement en cas de problème. Les fiches du fichier remplacent les fiches actuelles qui portent le même code${window.CIPF?", <b>pour toute l'équipe</b>":''}. Fais d'abord une nouvelle sauvegarde des données, pour pouvoir revenir en arrière.</p>
  <div class="row"><button data-a="remettre" ${non}>Remettre une sauvegarde des données…</button></div></section>`}
// Copie à consulter : l'application et ses données dans une seule page, sans connexion, sans feuilles Excel et sans rien pouvoir modifier
const p2=x=>String(x).padStart(2,'0');
async function pageFigee(n,donnees,modele){
  const lire=async u=>{const r=await fetch(u);if(!r.ok)throw{msg:"La copie n'a pas pu être préparée. Vérifie la connexion et réessaie."};return r.text()},page=await lire(modele);
  const S=[...page.matchAll(/<script src="([^"]+)"><\/script>/g)].map(x=>x[1]).filter(u=>!/^(config|supabase|base)\.js/.test(u)),J=await Promise.all(S.map(lire)),sur=t=>t.replace(/<\/(script)/gi,'<\\/$1');
  const Q=`${p2(n.getDate())}/${p2(n.getMonth()+1)}/${n.getFullYear()} à ${p2(n.getHours())}:${p2(n.getMinutes())}`,don=JSON.stringify(donnees).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  const amorce=`const SUPABASE_URL='';(()=>{const D=${don};window.CIPF={admin:false,nom:'',email:'',lecture:true,fige:true,menu(){}};
const vue=c=>({docs:Object.entries(D[c]||{}).map(([id,d])=>({id,data:()=>d})),metadata:{fromCache:false}});
window.claude={use:async n=>n==='db'?{collection:c=>({get:async()=>vue(c),onSnapshot:f=>f(vue(c))})}:null};
document.body.classList.add('equipe','lecture','fige');document.querySelector('nav [data-v=sauve]')?.remove();
document.querySelector('header').insertAdjacentHTML('afterend','<div id="hl" role="status"><span><b>Copie en lecture seule</b> du ${Q}. Elle ne se met pas à jour et ne sert pas de sauvegarde.</span></div>')})();`;
  return page.replace(/<meta name="claude:search"[^>]*>/,'').replace(/<link rel="stylesheet" href="https:[^>]*>/g,'').replace(/<title>[^<]*/,()=>`<title>CIPF, copie du ${Q}`).replace(/<script src="([^"]+)"><\/script>/g,(m,u)=>/^(config|supabase|base)\.js/.test(u)?'':`${/^app\.js/.test(u)?`<script>${amorce}<\/script>`:''}<script>${sur(J[S.indexOf(u)])}<\/script>`)}
function vCommandes(){
  const T=[...D.commandes.values()].sort((a,b)=>cle(a.firme).localeCompare(cle(b.firme))||cle(a.nom).localeCompare(cle(b.nom))||a.date.localeCompare(b.date)),
    att=T.filter(c=>recus(c).length<c.nb),L=S.cmd==='tout'?T:S.cmd==='recu'?T.filter(c=>recus(c).length>=c.nb):att;
  return `<div class="row sp"><h1>Commandes de produits expérimentaux</h1><button class="p" data-a="commande">Nouvelle commande</button></div>
  ${T.length?`<div class="seg">${[['att',`À recevoir (${att.length})`],['recu',`Arrivées (${T.length-att.length})`],['tout','Toutes']].map(([v,t])=>`<button data-a="fcmd" data-v="${v}" aria-pressed="${(S.cmd||'att')===v}">${t}</button>`).join('')}</div>
  ${L.length?`<div class="scroll"><table class="stack"><thead><tr><th>Firme</th><th>Produit</th><th>Commandé</th><th>Le</th><th>Arrivé</th><th></th></tr></thead><tbody>${L.map((c,i)=>{const R=recus(c),n=R.length;
    return `<tr><td>${c.firme!==L[i-1]?.firme?`<b>${h(c.firme)}</b>`:`<span class="mut">${h(c.firme)}</span>`}</td><td><b>${h(c.nom)}</b></td><td>${c.nb} × ${grand(c.vol,c.unite)}</td><td>${jr(c.date)}</td><td>${n>=c.nb?'<b class="okv">✓ Arrivé</b>':n?`<b>${n} sur ${c.nb}</b>`:'<span class="al">Pas encore</span>'}${R.map(p=>`<br><button class="lien" data-a="fiche" data-v="${h(p.code)}">${h(p.code)}</button>${p.vol!==c.vol||p.unite!==c.unite?` <span class="al">reçu ${p.vol==null?'?':grand(p.vol,p.unite)}</span>`:''}`).join('')}</td><td><div class="row">${n<c.nb?`<button class="p" data-a="recep" data-v="${h(c.id)}">Réceptionner</button>`:''}<button data-a="cmdEdit" data-v="${h(c.id)}">Modifier</button></div></td></tr>`}).join('')}</tbody></table></div>`:`<div class="vide"><h2>${S.cmd==='recu'?'Rien n\'est encore arrivé':'Tout est arrivé'}</h2></div>`}`
  :`<div class="vide"><h2>Aucune commande</h2><p>Encode les produits commandés chez une firme. À leur arrivée, un bouton crée la ligne du cahier de réception et la fiche de stockage.</p></div>`}`;
}
function vCahier(){
  const an=[...new Set([auj().slice(0,4),...prods().map(p=>p.code.slice(5,9))])].sort().reverse();if(!an.includes(S.annee))S.annee=an[0];
  const L=cahierL();
  return `<style>@page{size:A4 landscape}</style><div id="imp"></div><div class="row sp ecr"><h1>Cahier de réception</h1><button class="p gros" data-a="reception">+ Nouvelle réception</button></div>
  <div class="row ecr"><button data-a="xCahier" ${L.length?'':'disabled'}>CIPF EN002 Cahier de réception GEP (${S.annee})</button><button data-a="etiq" ${D.produits.size?'':'disabled'}>Créer une étiquette produit</button>${btImp(L.length)}</div>
  <div class="seg ecr">${an.map(a=>`<button data-a="annee" data-v="${a}" aria-pressed="${a===S.annee}">${a}</button>`).join('')}</div>
  ${L.length?`<div class="scroll"><table class="stack"><thead><tr><th>Date</th><th>Code</th><th>Produit</th><th>Firme</th><th class="nb">Volume</th><th>Autorisation</th><th>Sécurité</th><th>Reçu par</th><th>Date de sortie</th><th class="ecr"></th></tr></thead><tbody>${L.map(p=>`<tr data-a="fiche" data-v="${h(p.code)}"><td>${jr(p.date)}</td><td><button class="lien" data-a="fiche" data-v="${h(p.code)}">${h(p.code)}</button></td><td>${h(p.nom)}</td><td>${h(p.firme)}</td><td class="nb">${p.vol==null?'<span class="al">à compléter</span>':q(p.vol,p.unite)}</td><td>${p.autorisation?'OK':'<span class="al">manque</span>'}</td><td>${p.securite?'OK':'<span class="al">manque</span>'}</td><td class="nw">${h(p.nomRecep)}</td><td><input type="date" class="dt" id="s-${h(p.code)}" data-a="rien" data-sortie="${h(p.code)}" value="${h(sortieCahier(p))}" aria-label="Date de sortie de ${h(p.code)}"><span class="pr">${sortieCahier(p)?jr(sortieCahier(p)):''}</span></td><td class="ecr">${admin()?`<button class="r" data-a="suppr" data-v="${h(p.code)}" aria-label="Supprimer ${h(p.code)}">Supprimer</button>`:''}</td></tr>`).join('')}</tbody></table></div>`:`<div class="vide"><h2>Aucune réception en ${S.annee}</h2><p>Chaque produit reçu crée sa ligne ici et sa fiche de stockage.</p></div>`}`;
}

/* ---------- fenêtres ---------- */
const ch=(id,lab,v='',x='')=>`<label>${lab}<input id="${id}" value="${h(v)}" ${x}></label>`;
const pied=(t,extra='')=>`<p id="ferr" class="al" role="alert"></p><div class="pied row">${extra}<button type="button" data-a="fermer">Fermer</button>${t?`<button class="p" type="submit">${t}</button>`:''}</div>`;
const val=i=>$(i).dataset.qui&&$(i).value==='+'?$(i+'-n').value.trim():$(i).type==='checkbox'?$(i).checked:$(i).value.trim();
const oblig=(c,m)=>{if(!c)throw{msg:m}};
const noms=()=>[...D.personnes.values()].map(p=>p.nom).sort((a,b)=>a.localeCompare(b,'fr'));
// menu déroulant du personnel ; « Autre personne » ouvre une case et ajoute le nom à la liste
const chQui=(id,lab,v='')=>{const L=noms();if(v&&!L.includes(v))L.push(v);
  return `<label>${lab}<select id="${id}" data-qui="1"><option value="">À choisir</option>${L.map(n=>`<option${n===v?' selected':''}>${h(n)}</option>`).join('')}<option value="+">Autre personne…</option></select><input id="${id}-n" placeholder="Nom et initiale du prénom" aria-label="Nom de la personne" autocomplete="off" style="margin-top:6px" hidden></label>`};
const idPers=n=>'personnes/p'+cle(n).normalize('NFD').replace(/[^a-z0-9]+/g,'-');
// Situation du produit face à l'agrément
const STATUTS=['Produit agréé','Produit agréé pour essai GEP','Produit non agréé pour essai GEP','Produit non agréé pour autre essai'];
// Destination de la récolte : la fiche garde le numéro, seul imprimé sur l'étiquette
const RECOLTE={1:"Pas d'application",2:'Non destinée à la consommation humaine ou animale',3:'Doit être détruite, sauf si la LMR de la s.a. du produit partenaire est respectée',4:'Peut être commercialisée',5:'Doit être détruite',6:'Dérogation à la destruction'};
const optRecolte=v=>`<option value="">À choisir</option>${Object.entries(RECOLTE).map(([n,t])=>`<option value="${n}"${n===String(v||'')?' selected':''}>${n} = ${t}</option>`).join('')}`;
const champs=['statut','nom','firme','lot','agreation','nature','matiere','formulation','usage','mode','doses','delais','recommandation','bac','recolte','risque'];
// symboles proposés : ceux qu'utilise le CIPF ; un autre déjà coché dans une fiche reste visible
const TOXU=['GHS02','GHS05','GHS06','GHS07','GHS08','GHS09'],toxDe=p=>Object.entries(TOX).filter(([k])=>TOXU.includes(k)||p.tox?.includes(k));
const logo=(k,n)=>window.IMG?.[k]?`<img class="ghs" src="${IMG[k]}" alt="${h(TOX[k])}" width="${n}" height="${n}">`:'';
const unites=u=>[['l','litres (l)'],['ml','ml'],['kg','kg'],['g','g']].map(([v,t])=>`<option value="${v}"${v===u?' selected':''}>${t}</option>`).join('');
const NUM_IU='G17/14'; // proposé par défaut, modifiable
// total sorti du flacon, quelle que soit la quantité reçue
let ouvertP=null;
const sorti=p=>r3(-registre({...p,vol:0},mouv()).at(-1).fin);
function formProduit(p){
  return `${ch('f-nom','Nom du produit *',p.nom)}
  <label class="agr">Statut du produit<select id="f-statut"><option value="">À choisir</option>${STATUTS.map(x=>`<option${x===p.statut?' selected':''}>${x}</option>`).join('')}</select></label>
  <div class="g2">${ch('f-firme','Firme',p.firme)}${ch('f-bac','N° bac',p.bac)}${ch('f-lot','N° lot',p.lot)}</div>
  <div class="row"><label class="c"><input type="checkbox" id="f-autorisation" ${p.autorisation?'checked':''}>Fiche d'autorisation présente</label><label class="c"><input type="checkbox" id="f-securite" ${p.securite?'checked':''}>Fiche de sécurité présente</label></div>
  <h3>Fiche de stockage</h3><div class="g2"><label>Date d'élimination<input type="date" id="f-elim" data-auto="${CALC.plusAns(p.date,2)}" value="${h(echeance(p))}"><span class="mut">Par défaut : 2 ans après la réception</span></label>${ch('f-agreation',"N° I/U ou d'agréation",p.agreation||NUM_IU)}${ch('f-nature','Nature (herbicide, fongicide…)',p.nature)}${ch('f-matiere','Matière active et concentration',p.matiere)}${ch('f-formulation','Formulation (EC, SC, WG…)',p.formulation)}${ch('f-usage','Usage sur culture',p.usage)}${ch('f-mode',"Mode d'action",p.mode)}${ch('f-doses',"Doses d'emploi",p.doses)}${ch('f-delais','Délais',p.delais)}${ch('f-recommandation','Recommandation',p.recommandation)}</div><label>Destination de la récolte<select id="f-recolte">${optRecolte(p.recolte)}</select><span class="mut">Seul le numéro est imprimé sur l'étiquette.</span></label>
  <fieldset><legend>Toxicité</legend><div class="pi">${toxDe(p).map(([k,t])=>`<label class="c"><input type="checkbox" id="f-${k}" ${p.tox?.includes(k)?'checked':''}>${logo(k,52)}<span>${t}</span></label>`).join('')}</div>${ch('f-risque','Phrases de risque et conseils de prudence',p.risque,'placeholder="H315, H317, P280…" autocomplete="off"')}</fieldset>`;
}
// la date proposée suit la date de réception tant qu'elle n'a pas été changée à la main
function majElim(){const x=$('f-elim'),d=$('f-date');if(!x||!d)return;const n=CALC.plusAns(d.value,2);if(!x.value||x.value===x.dataset.auto)x.value=n;x.dataset.auto=n}
const lireProduit=()=>({elim:val('f-elim')===$('f-elim').dataset.auto?'':val('f-elim'),...Object.fromEntries(champs.map(c=>[c,val('f-'+c)])),autorisation:val('f-autorisation'),securite:val('f-securite'),tox:Object.keys(TOX).filter(k=>$('f-'+k)?.checked)});
const suivant=(an,M)=>Math.max(0,...[...M.values()].filter(p=>p.code.startsWith('CIPF-'+an+'-')).map(p=>+p.code.slice(10)))+1;
/* étiquettes */
// ETQ.P : place (0 = en haut à gauche) -> code du produit ; ETQ.c : produit en main, à poser en touchant une place
let ETQ={P:{},c:''};
// Feuilles créées par l'équipe : partagées dans fichiers/planches, avec une copie sur l'appareil
let PLX=lsGet('planches',[]);
const lirePl=async()=>{const s=await attendre(db.doc('fichiers/planches').get());const L=s.exists?s.data().L||[]:[];PLX=L;lsSet('planches',L);return L};
const ecrirePl=fn=>verrou('planches',async()=>{const L=fn(await lirePl());await attendre(db.doc('fichiers/planches').set({L}));PLX=L;lsSet('planches',L)});
const nEtq=()=>{const n=lsGet('planche',4);return ETIQ.PL[n]||PLX.some(x=>x.id===n)?n:4},plEtq=()=>ETIQ.forme(ETIQ.PL[nEtq()]||PLX.find(x=>x.id===nEtq())),nbEtq=()=>{const P=plEtq();return P.c*P.r};
const mmT=v=>String(Math.round(v*10)/10).replace('.',',');
const btPl=()=>{const n=nEtq();return `<div class="seg">${[4,6,8].map(x=>[x,x+' étiquettes']).concat(PLX.map(x=>[x.id,x.nom])).map(([v,t])=>`<button type="button" data-a="etqN" data-v="${h(v)}" aria-pressed="${v===n}">${h(t)}</button>`).join('')}<button type="button" data-a="planche" data-v="">+ Créer une feuille</button></div>${PLX.some(x=>x.id===n)?`<p style="margin:10px 0 0"><button type="button" class="lien" data-a="planche" data-v="${h(n)}">Modifier ou supprimer cette feuille</button></p>`:''}`};
// places déjà imprimées de la feuille en cours, par taille de planche, retenues sur l'appareil
const useEtq=()=>lsGet('etqU',{})[nEtq()]||{},poserUse=u=>lsSet('etqU',{...lsGet('etqU',{}),[nEtq()]:u});
const finEtq=()=>{ETQ.vu='';const u={...useEtq(),...Object.fromEntries(Object.entries(ETQ.P).map(([i,c])=>[i,D.produits.get(c)?.nom||c]))};poserUse(Object.keys(u).length>=nbEtq()?{}:u);ETQ.P={}}; // feuille entièrement utilisée : on repart d'une neuve
const natMode=p=>[p.nature,p.mode].map(x=>txt(x)).filter(x=>x&&!/^[-/]$/.test(x)).join(', ');
const plein=x=>/^[-/]$/.test(txt(x))?'':txt(x);
const donneesEtq=p=>({code:p.code,nom:p.nom,dateLab:'Date expiration',date:echeance(p)?jr(echeance(p)).slice(3):'',matiere:plein(p.matiere),nature:natMode(p),formulation:plein(p.formulation),agreation:plein(p.agreation),lot:txt(p.lot),quantite:p.vol==null?'':grand(p.vol,p.unite),culture:(x=>x[0].toUpperCase()+x.slice(1))(plein(p.usage)||'Maïs'),recolte:p.recolte||'',risque:plein(p.risque),firme:p.firme||'',tox:Object.keys(TOX).filter(k=>p.tox?.includes(k))});
const manqueEtq=p=>{const x=donneesEtq(p);return[['date',"la date d'expiration"],['matiere','la matière active'],['nature','la nature'],['formulation','la formulation'],['agreation',"le n° d'autorisation"],['lot','le n° de lot'],['quantite','la quantité'],['recolte','la destination de la récolte'],['risque','les phrases de risque'],['firme','la firme']].filter(([k])=>!x[k]).map(([,t])=>t).concat(x.tox.length?[]:['les symboles de danger'])};
const PAPIER={A4:[210,297],A5:[148,210],A6:[105,148],'A5 couché':[210,148],'A6 couché':[148,105]};
function lireFeuille(){const x={},T={W:'la largeur du papier',H:'la hauteur du papier',ha:'le bord du haut',ba:'le bord du bas',ga:'le bord de gauche',dr:'le bord de droite',ex:"l'espace en largeur",ey:"l'espace en hauteur"};
  for(const k in T){const v=num(val('p-'+k)||(/^[WH]$/.test(k)?'':'0'));oblig(v!=null&&v>=0,`Vérifie ${T[k]}.`);x[k]=v}
  oblig(x.W>=40&&x.H>=40&&x.W<=330&&x.H<=490,'Le papier doit faire entre 40 et 330 mm de large, et au plus 490 mm de haut.');
  for(const[k,t]of[['c','en largeur'],['r','en hauteur']]){const v=num(val('p-'+k));oblig(Number.isInteger(v)&&v>0&&v<=20,`Indique le nombre d'étiquettes ${t}, de 1 à 20.`);x[k]=v}
  const P=ETIQ.forme(x);oblig(P.l>=15&&P.h>=10,"Avec ces bords, il ne reste pas assez de place pour les étiquettes.");return x}
function corpsEtq(){const Pl=plEtq(),n=Pl.c*Pl.r,U=useEtq();for(const i in ETQ.P)if(+i>=n||!D.produits.has(ETQ.P[i]))delete ETQ.P[i];
  const pr=ETQ.c&&D.produits.get(ETQ.c),C=[...new Set(Object.values(ETQ.P))],k=Object.keys(ETQ.P).length,coul=c=>'an'+C.indexOf(c)%6,mq=c=>manqueEtq(D.produits.get(c)).length,vides=Array.from({length:n},(_,i)=>i).filter(i=>!ETQ.P[i]&&!U[i]).length;
  return `<label class="etqC"><b>1. Choisis le produit</b><select id="e-prod"><option value="">À choisir</option>${prods().filter(p=>!p.sortie||p.code===ETQ.c).map(p=>`<option value="${h(p.code)}"${p.code===ETQ.c?' selected':''}>${h(p.nom)} | ${h(p.code)}</option>`).join('')}</select>${pr&&echeance(pr)?`<span>Date d'expiration sur l'étiquette : <b style="font-size:inherit">${jr(echeance(pr)).slice(3)}</b>${pr.elim?'':' (2 ans après la réception)'}. <button type="button" class="lien" data-a="modProduit" data-v="${h(pr.code)}">Changer</button></span>`:''}</label>
  ${[...new Set([...(pr?[ETQ.c]:[]),...C])].map(c=>{const p=D.produits.get(c),m=manqueEtq(p);return m.length?`<div class="etqM" role="status"><b>Étiquette incomplète : ${h(p.nom)}</b><p>Il manque :</p><ul>${m.map(x=>`<li>${h(x)}</li>`).join('')}</ul><button type="button" class="p" data-a="modProduit" data-v="${h(c)}">Compléter la fiche</button></div>`:''}).join('')}
  <div><b>2. Touche sur la feuille ${pr?`les places où imprimer « ${h(pr.nom)} »`:'les places à imprimer'}</b><p class="mut">Pour un autre produit, change le produit ci-dessus, puis touche d'autres places. Touche une étiquette pour l'enlever.</p></div>
  <div class="plq${n>10?' mini':''}" style="--c:${Pl.c};--r:${Pl.r};aspect-ratio:${Pl.W}/${Pl.H}">${Array.from({length:n},(_,i)=>{const c=ETQ.P[i],p=c&&D.produits.get(c);
    return p?`<button type="button" data-a="etqP" data-v="${i}" class="occ ${coul(c)}${mq(c)?' mq':''}" aria-label="Place ${i+1} : ${h(p.nom)}${mq(c)?`, il manque ${mq(c)} info${mq(c)>1?'s':''}`:''}. Enlever"><b>${h(p.nom)}</b><span>${h(c)}</span>${mq(c)?`<em>${mq(c)} info${mq(c)>1?'s':''} manquante${mq(c)>1?'s':''}</em>`:''}<i aria-hidden="true">✕</i></button>`
      :`<button type="button" data-a="etqP" data-v="${i}" class="${U[i]?'use':''}" aria-label="Place ${i+1}, ${U[i]?'déjà imprimée':'libre'}">${U[i]?`<span>Déjà imprimée</span><span>${h(U[i])}</span>`:`<span>Place libre</span>${pr?'<b class="plus">+</b>':''}`}</button>`}).join('')}</div>
  <div class="row"><button type="button" data-a="etqT" ${pr&&vides?'':'disabled'}>Remplir toutes les places libres</button><button type="button" data-a="etqV" ${k||Object.keys(U).length?'':'disabled'}>Nouvelle feuille vide</button></div>
  <p id="etqR"><b>${k?`${k} étiquette${k>1?'s':''} à imprimer : ${C.map(c=>`${h(D.produits.get(c).nom)} (${Object.values(ETQ.P).filter(x=>x===c).length})`).join(', ')}`:"Aucune étiquette sur la feuille pour l'instant."}</b> Les autres places restent blanches.</p>`}
const majEtq=()=>{$('etq').innerHTML=corpsEtq()};
const DLG={
reception:{html:a=>`<h2>${a?.anc?'Produit déjà en réserve':a?.cmd?'Réceptionner '+h(a.nom):'Nouvelle réception'}</h2>${a?.cmd?`<p>Commande chez ${h(a.firme||'?')}, bidon ${a.rang} sur ${a.nb}. Corrige la quantité si le bidon reçu est différent.</p>`:''}${a?.anc?"<p>Reprends le code et la date de la fiche papier. La fiche continuera ici avec la quantité restante.</p>":''}<div class="g2">${ch('f-date',a?.anc?"Date de réception d'origine *":'Date de réception *',a?.anc?'':auj(),'type="date"')}${ch('f-sortie','Date de sortie',a?.anc?'':auj(),'type="date"')}${ch('f-num',a?.anc?'N° du code (41 pour CIPF-2025-41) *':'N° dans l\'année *',a?.anc?'':suivant(auj().slice(0,4),D.produits),'inputmode="numeric"')}${chQui('f-qui','Reçu par *',nom())}</div>
  <p>Code attribué : <b id="codeV"></b></p>
  <label class="etqD"><input type="checkbox" id="f-etiq"><span><b>Préparer une étiquette</b>La fenêtre des étiquettes s'ouvrira après l'enregistrement.</span></label>
  <div class="g2">${ch('f-vol',a?.anc?"Quantité reçue à l'origine *":'Quantité reçue *',a?.vol||'','inputmode="decimal"')}${a?.anc?ch('f-reste',"Quantité restante aujourd'hui *",'','inputmode="decimal"'):''}<label>Unité<select id="f-un">${unites(a?.un)}</select></label></div>${formProduit({nom:a?.nom,firme:a?.firme})}${pied('Enregistrer')}`,
  maj(ev){if(!ev||ev.target.id==='f-date'){majElim();const x=$('f-sortie'),n=val('f-date');if(!x.value||x.value===x.dataset.auto)x.value=n;x.dataset.auto=n}if(ev?.target.id==='f-date'&&val('f-date')&&!$('f-reste'))$('f-num').value=suivant(val('f-date').slice(0,4),D.produits);$('codeV').textContent=val('f-date')&&num(val('f-num'))?codeF():'à compléter'},
  async ok(a){const v=num(val('f-vol')),un=val('f-un'),n=num(val('f-num')),p=lireProduit();
    oblig(p.nom,'Indique le nom du produit.');oblig(val('f-date'),'Indique la date.');oblig(val('f-qui'),'Indique qui a reçu le produit.');oblig(v>0,'Indique la quantité reçue.');oblig(n>0&&Number.isInteger(n),'Le numéro doit être un nombre entier.');
    const k=un==='l'||un==='kg'?1000:1,rs=$('f-reste')?num(val('f-reste')):null;
    if($('f-reste'))oblig(rs!=null&&rs>0&&rs<=v,"La quantité restante doit être comprise entre 0 et la quantité reçue.");
    // réception encodée sans passer par la commande : rattachée si le produit et la firme correspondent
    const cmd=a?.cmd||(!a?.anc&&p.firme&&[...D.commandes.values()].sort((x,y)=>x.date.localeCompare(y.date)).find(c=>cle(c.nom)===cle(p.nom)&&cle(c.firme)===cle(p.firme)&&recus(c).length<c.nb)?.id)||'';
    const code=codeF(),d={...p,...(cmd?{commande:cmd}:{}),code,date:val('f-date'),dateSortie:val('f-sortie')===val('f-date')?'':val('f-sortie'),nomRecep:val('f-qui'),vol:r3(v*k),...(rs!=null&&rs<v?{reprise:{date:auj(),nom:nom()||val('f-qui'),qty:r3((v-rs)*k)}}:{}),unite:un==='l'||un==='ml'?'ml':'g'};
    await verrou('reception',async()=>{const s=await attendre(db.doc('produits/'+code).get());if(s.exists){ // pris entre-temps par un collègue : on propose le suivant
        if(a?.anc)throw{msg:`Le code ${code} existe déjà. Choisis un autre numéro.`};
        const an=code.slice(5,9),n=1+Math.max(0,...[...(await frais('produits')).keys()].filter(k=>k.startsWith('CIPF-'+an+'-')).map(k=>+k.slice(10)||0));$('f-num').value=n;$('codeV').textContent=`CIPF-${an}-${String(n).padStart(2,'0')}`;
        throw{msg:`Le code ${code} vient d'être pris par quelqu'un d'autre. Le suivant est proposé : CIPF-${an}-${String(n).padStart(2,'0')}. Appuie à nouveau sur Enregistrer.`}}await ecrire('produits/'+code,d)});
    if(a?.c){D.produits.set(code,{...d,id:code});await relier(a,code)}
    toast(`${p.nom} enregistré sous ${code}`);if(val('f-etiq')){D.produits.set(code,{...d,id:code});return()=>ouvrir('etiq',code)}}},
// Étiquettes : la planche, la première place libre, les produits et le nombre d'exemplaires
etiq:{html:code=>{if(code)ETQ.c=code;
  charge(window.CIPF?'jspdf.umd.min.js':'https://cdn.jsdelivr.net/npm/jspdf@3.0.3/dist/jspdf.umd.min.js').catch(()=>{});
  lirePl().then(()=>{if($('etqB')){$('etqB').innerHTML=btPl();majEtq()}},()=>{});return `<h2>Créer une étiquette produit</h2><fieldset><legend>Feuille d'étiquettes dans l'imprimante</legend><div id="etqB">${btPl()}</div></fieldset>
  <div id="etq" class="etq">${corpsEtq()}</div>
  <details><summary>Réglage de l'imprimante</summary><p class="mut">Si le texte est décalé sur la planche, corrige ici, en millimètres. Gardé sur cet appareil.</p><div class="g2">${ch('e-dx','Vers la droite (mm, négatif : vers la gauche)',lsGet('etqX',0),'inputmode="text"')}${ch('e-dy','Vers le bas (mm, négatif : vers le haut)',lsGet('etqY',0),'inputmode="text"')}</div></details>${pied('Créer le PDF')}`},
  maj(ev){const t=ev?.target;if(!t)return;
    if(t.id==='e-prod'){ETQ.c=t.value;majEtq()}},
  async ok(){const K=Object.entries(ETQ.P);oblig(K.length,ETQ.c?"Touche d'abord sur la feuille la place où imprimer l'étiquette.":"Choisis d'abord un produit, puis touche une place sur la feuille.");oblig(window.jspdf,"Le module d'impression n'est pas encore chargé. Vérifie la connexion, puis réessaie.");
    // étiquette incomplète : on prévient une fois, puis on laisse imprimer
    const inc=[...new Set(K.map(x=>x[1]))].filter(c=>manqueEtq(D.produits.get(c)).length),sig=JSON.stringify([inc.map(c=>[c,manqueEtq(D.produits.get(c))])]);
    if(inc.length&&ETQ.vu!==sig){ETQ.vu=sig;throw{msg:`Il manque des infos sur l'étiquette de ${inc.map(c=>D.produits.get(c).nom).join(', ')}. Complète la fiche, ou appuie encore sur « Créer le PDF » pour imprimer avec des cases vides.`}}
    const mm=i=>{const t=val(i).replace('−','-'),v=num(t.replace(/^-/,''))==null?null:num(t.replace(/^-/,''))*(t[0]==='-'?-1:1);oblig(v!=null&&Math.abs(v)<=20,'Le réglage doit être un nombre entre -20 et 20 mm.');return v},dx=mm('e-dx'),dy=mm('e-dy');lsSet('etqX',dx);lsSet('etqY',dy);
    const{d,trop}=ETIQ.planche(K.map(([i,c])=>[+i,donneesEtq(D.produits.get(c))]),plEtq(),dx,dy);oblig(!trop.length,`Il y a trop de texte pour une étiquette de cette taille : ${[...new Set(trop)].join(', ')}. Choisis une feuille avec de plus grandes étiquettes.`);
    const f=`CIPF_Etiquettes_${auj()}.pdf`;
    // site de l'équipe : le PDF s'ouvre dans un nouvel onglet, prêt à imprimer ; sinon il est téléchargé
    if(window.CIPF){const u=URL.createObjectURL(d.output('blob')),o=window.open(u,'_blank');setTimeout(()=>URL.revokeObjectURL(u),600000);if(o){finEtq();toast('Étiquettes ouvertes dans un nouvel onglet : imprime à 100 %');return}}
    if(!dl)throw{msg:"Le téléchargement n'est pas disponible dans cette vue. Ouvre l'application dans un navigateur."};
    try{await dl.save({filename:f,data:d.output('arraybuffer')})}catch(e){throw{msg:e?.code==='declined'?'Téléchargement annulé.':"Le PDF n'a pas pu être enregistré. Réessaie."}}
    finEtq();toast('PDF prêt : ouvre-le et imprime à 100 %')}},
// Une feuille d'étiquettes à soi : papier, bords non collants, nombre d'étiquettes
planche:{html:id=>{const x=PLX.find(p=>p.id===id)||{nom:'',W:210,H:297,ha:10,ba:10,ga:5,dr:5,c:2,r:4,ex:0,ey:0},v=k=>mmT(x[k]),pap=Object.entries(PAPIER).find(([,[a,b]])=>a===x.W&&b===x.H)?.[0]||'x',mm='inputmode="decimal" autocomplete="off"';
  return `<h2>${id?'Modifier la feuille':"Créer une feuille d'étiquettes"}</h2><div class="g2">${ch('p-nom','Nom de la feuille *',x.nom,'placeholder="Par exemple : A5, 4 étiquettes" autocomplete="off"')}<label>Papier<select id="p-pap">${Object.keys(PAPIER).map(k=>`<option${k===pap?' selected':''}>${k}</option>`).join('')}<option value="x"${pap==='x'?' selected':''}>Autre taille</option></select></label></div>
  <div class="plD"><div style="display:grid;gap:14px;align-content:start"><div class="g3" id="p-dim">${ch('p-W','Largeur du papier (mm)',v('W'),mm)}${ch('p-H','Hauteur du papier (mm)',v('H'),mm)}</div>
  <fieldset><legend>Bords non collants (mm)</legend><div class="g3">${ch('p-ha','Haut',v('ha'),mm)}${ch('p-ba','Bas',v('ba'),mm)}${ch('p-ga','Gauche',v('ga'),mm)}${ch('p-dr','Droite',v('dr'),mm)}</div></fieldset>
  <fieldset><legend>Nombre d'étiquettes</legend><div class="g3">${ch('p-c','En largeur',x.c,'inputmode="numeric"')}${ch('p-r','En hauteur',x.r,'inputmode="numeric"')}</div></fieldset>
  <fieldset><legend>Espace entre deux étiquettes (mm)</legend><p class="mut">0 si elles se touchent.</p><div class="g3">${ch('p-ex','En largeur',v('ex'),mm)}${ch('p-ey','En hauteur',v('ey'),mm)}</div></fieldset></div>
  <div id="p-vue"></div></div>${pied('Enregistrer la feuille',id?`<button type="button" class="r" data-a="plSup" data-v="${h(id)}">Supprimer</button>`:'')}`},
  maj(ev){if(ev?.target.id==='p-pap'&&PAPIER[val('p-pap')]){const[a,b]=PAPIER[val('p-pap')];$('p-W').value=a;$('p-H').value=b}
    if(ev&&/^p-[WH]$/.test(ev.target.id))$('p-pap').value='x';$('p-dim').hidden=val('p-pap')!=='x';
    let t;try{const P=ETIQ.forme(lireFeuille());t=`<div class="plA" style="aspect-ratio:${P.W}/${P.H}">${Array.from({length:P.c*P.r},(_,i)=>`<i style="left:${(P.x+i%P.c*P.px)/P.W*100}%;top:${(P.y+Math.floor(i/P.c)*P.py)/P.H*100}%;width:${P.l/P.W*100}%;height:${P.h/P.H*100}%"></i>`).join('')}</div><p><b>${P.c*P.r} étiquette${P.c*P.r>1?'s':''} de ${mmT(P.l)} × ${mmT(P.h)} mm</b><br><span class="mut">Mesure une étiquette à la latte : si ce n'est pas la même taille, corrige les bords.</span></p>${ETIQ.tient(P)?'':`<p class="al">Ces étiquettes sont trop petites pour tout le texte du modèle CIPF.</p>`}`}catch(e){t=`<p class="al">${h(e?.msg||'Complète les mesures.')}</p>`}
    $('p-vue').innerHTML=t},
  async ok(id){const x=lireFeuille(),nom=val('p-nom');oblig(nom,'Donne un nom à la feuille.');oblig(!PLX.some(p=>p.id!==id&&cle(p.nom)===cle(nom)),'Une feuille porte déjà ce nom.');
    const P=ETIQ.forme(x);if(window.jspdf)oblig(ETIQ.tient(P),"Ces étiquettes sont trop petites pour tout le texte du modèle CIPF. Vérifie les mesures.");
    const y={...x,nom,id:id||'p'+Date.now().toString(36)};await ecrirePl(L=>[...L.filter(p=>p.id!==y.id),y].sort((a,b)=>a.nom.localeCompare(b.nom,'fr',{numeric:true})));
    if(id){const u=lsGet('etqU',{});delete u[id];lsSet('etqU',u)}ETQ.P={};lsSet('planche',y.id);toast(`Feuille « ${nom} » enregistrée`);return()=>ouvrir('etiq','')}},
commande:{html:()=>`<h2>Nouvelle commande</h2><div class="g2">${ch('c-firme','Firme *','','list="firmes" autocomplete="off"')}${ch('c-date','Date de commande *',auj(),'type="date"')}${chQui('c-qui','Commandé par',nom())}</div>
  <h3>Produits commandés</h3><div class="lc lct mut"><span>Produit</span><span>Bidons</span><span>Volume</span><span>Unité</span></div><div id="lc" style="display:grid;gap:12px">${ligneC()}</div><div><button type="button" data-a="plusC">Ajouter un produit</button></div>${pied('Enregistrer la commande')}`,
  async ok(a,id){const f=val('c-firme');oblig(f,'Indique la firme.');oblig(val('c-date'),'Indique la date.');
    const L=[...$('lc').children].map(x=>{const[n,nb,v]=[...x.querySelectorAll('input')].map(y=>y.value.trim());return{n,nb,v,u:x.querySelector('select').value}}).filter(x=>x.n);
    oblig(L.length,'Ajoute au moins un produit.');const T=L.map(x=>{const c=lireC(x.n,x.nb,x.v,x.u);return{...c,firme:f,date:val('c-date'),qui:val('c-qui')}});
    for(const[i,c]of T.entries())await ecrire('commandes/'+id+'-'+i,c);
    toast(`${T.length} produit${T.length>1?'s':''} commandé${T.length>1?'s':''} chez ${f}`)}},
cmdEdit:{html:c=>{const x=D.commandes.get(c),k=x.vol>=1000?1000:1,u=x.unite==='ml'?(k>1?'l':'ml'):(k>1?'kg':'g');return `<h2>Modifier la commande</h2><div class="g2">${ch('c-nom','Produit *',x.nom)}${ch('c-firme','Firme *',x.firme,'list="firmes" autocomplete="off"')}${ch('c-date','Date de commande *',x.date,'type="date"')}${ch('c-nb','Nombre de bidons *',x.nb,'inputmode="numeric"')}${ch('c-vol','Volume *',String(x.vol/k).replace('.',','),'inputmode="decimal"')}<label>Unité<select id="c-un">${unites(u)}</select></label></div>${pied('Enregistrer',`<button type="button" class="r" data-a="cmdSuppr" data-v="${h(c)}">Supprimer</button>`)}`},
  async ok(c){oblig(val('c-nom'),'Indique le produit.');oblig(val('c-firme'),'Indique la firme.');oblig(val('c-date'),'Indique la date.');const{id,...x}=D.commandes.get(c);
    const nv={...lireC(val('c-nom'),val('c-nb'),val('c-vol'),val('c-un')),firme:val('c-firme'),date:val('c-date')};await modifier('commandes',c,y=>({...y,...nv}));toast('Commande modifiée')}},
cmdSuppr:{html:c=>{const x=D.commandes.get(c),n=recus(x).length;return `<h2>Supprimer cette commande ?</h2><p>${h(x.nom)}, ${h(x.firme)}, ${x.nb} × ${grand(x.vol,x.unite)}</p>${n?'<p>Les produits déjà reçus restent dans le cahier et dans le stock.</p>':''}${pied('Supprimer')}`},
  async ok(c){await attendre(db.doc('commandes/'+c).delete());toast('Commande supprimée')}},
fiche:{html:c=>{const p=D.produits.get(c);if(!p)return '<p>Ce produit a été supprimé.</p>'+pied();const R=reg(p),r=R.at(-1).fin;
  const I=[['Lot',p.lot],['Agréation',p.agreation],['Nature',p.nature],['Matière active',p.matiere],['Formulation',p.formulation],['Usage',p.usage],["Mode d'action",p.mode],["Doses d'emploi",p.doses],['Délais',p.delais],['Recommandation',p.recommandation],['Phrases de risque',p.risque],['Destination de la récolte',RECOLTE[p.recolte]&&`${p.recolte} = ${RECOLTE[p.recolte]}`]].filter(x=>x[1]);
  return `<div class="row sp"><div><h2>${h(p.nom)}</h2><p>${p.statut?`<b class="gd stt${/non/.test(p.statut)?' non':''}">${h(p.statut)}</b>`:'<span class="mut">Statut du produit non indiqué</span>'}</p><p>${p.firme?`<b>${h(p.firme)}</b>`:'<span class="mut">Firme non indiquée</span>'}, ${h(p.code)}, bac ${h(p.bac||'non indiqué')}</p></div><strong style="font-size:32px">${q(r,p.unite)}</strong></div>
  <p>${echeance(p)?'À éliminer le '+jr(echeance(p)):"Date d'élimination inconnue"}${p.sortie?`. Sorti le ${jr(p.sortie)}`:''}</p>
  ${p.tox?.length?`<div class="tox">${Object.keys(TOX).filter(k=>p.tox.includes(k)).map(k=>`<figure>${logo(k,84)}<figcaption>${TOX[k]}</figcaption></figure>`).join('')}</div>`:`<div class="row"><span class="mut">Aucun logo de toxicité indiqué.</span><button type="button" data-a="modProduit" data-v="${h(c)}">Ajouter les logos</button></div>`}
  ${incomplet(p)?`<div class="pan"><p class="al">Il manque la date de réception ou la quantité.</p><button type="button" data-a="modProduit" data-v="${h(c)}">Compléter la fiche</button></div>`:''}
  <div class="row">${!p.sortie?`<button type="button" class="p" data-a="sortie" data-v="${h(c)}">Utilisation ou élimination</button>`:''}<button type="button" data-a="modProduit" data-v="${h(c)}">Modifier la fiche</button><button type="button" data-a="xFiche" data-v="${h(c)}">Fiche en Excel</button><button type="button" data-a="etiq" data-v="${h(c)}">Créer une étiquette produit</button></div>
  <table class="stack"><thead><tr><th>Date</th><th>Personne</th><th>Type</th><th class="nb">Initial</th><th class="nb">Utilisé</th><th class="nb">Final</th><th>Objets</th><th>Essai</th><th></th></tr></thead><tbody>${R.map(l=>`<tr><td>${jr(l.date)}</td><td>${h(l.nom)}</td><td>${{A:'Arrivée',U:'Utilisation',E:'Élimination'}[l.type]}</td><td class="nb">${nq(l.ini)}</td><td class="nb">${l.id?nf.format(l.qty):''}</td><td class="nb"><b>${nq(l.fin)}</b></td><td>${l.nbObj||''}</td><td>${h(l.essai)}</td><td>${l.id&&!l.essaiId?`<button type="button" class="r" data-a="annuler" data-v="${h(l.id)}">Annuler</button>`:''}</td></tr>`).join('')}</tbody></table>
  <table><tbody>${I.map(([a,b])=>`<tr><td class="mut">${a}</td><td>${h(b)}</td></tr>`).join('')}</tbody></table>${pied('',(admin()?`<button type="button" class="r" data-a="suppr" data-v="${h(c)}">Supprimer</button>`:''))}`}},
codeNeuf:{html:a=>`<h2>Code pas encore enregistré</h2><p>Ce code n'est relié à aucun produit. Encode son nom pour l'utiliser à la place de <b>${h(a.prot)}</b>.</p>
  ${a.an?'':ch('f-an','Année de réception *',auj().slice(0,4),'inputmode="numeric"')}<p>Code : <b id="codeN"></b></p><div class="g2">${ch('f-n','Nom du produit *','','autocomplete="off"')}${ch('f-fi',"Firme d'origine",'','list="firmes" autocomplete="off"')}</div>
  <p class="mut">La date et la quantité se complètent plus tard dans l'onglet Stock. En attendant, l'application ne peut pas prévenir si le bidon est insuffisant.</p>${pied('Enregistrer')}`,
  maj(){$('codeN').textContent=codeN(dlg.arg)||'à compléter'},
  async ok(a){const code=codeN(a);oblig(code,"Indique l'année de réception, par exemple 2025.");const n=val('f-n');oblig(n,'Encode le nom du produit.');
    const d={code,nom:n,firme:val('f-fi'),date:'',nomRecep:'',vol:null,unite:a.u,tox:[],agreation:NUM_IU};
    await verrou('reception',async()=>{const s=await attendre(db.doc('produits/'+code).get());oblig(!s.exists,`Le code ${code} existe déjà : ${s.exists?s.data().nom:''}.`);await ecrire('produits/'+code,d)});
    D.produits.set(code,{...d,id:code});await relier(a,code);toast(`${n} enregistré sous ${code}`)}},
modProduit:{maj(ev){if(ev?.target.id==='f-date')majElim()},html:c=>{const p=D.produits.get(c);ouvertP=propre(p);const mv=!!p.reprise||mouv().some(m=>!m.annule&&m.lignes?.some(l=>l.code===c)),U=mv?(p.unite==='ml'?['ml','l']:['g','kg']):p.unite==='ml'?['ml','l','g','kg']:['g','kg','ml','l'];const k=p.vol>=1000?1000:1,u=p.unite==='ml'?(k>1?'l':'ml'):(k>1?'kg':'g');
  return `<h2>Modifier ${h(p.code)}</h2><div class="g2">${ch('f-date','Date de réception',p.date,'type="date"')}${chQui('f-qui','Reçu par',p.nomRecep)}${ch('f-vol',p.vol==null?"Quantité reçue à l'origine":'Quantité reçue',p.vol==null?'':String(p.vol/k).replace('.',','),'inputmode="decimal"')}${p.vol==null?ch('f-reste',"Quantité restante aujourd'hui",'','inputmode="decimal"'):''}<label>Unité<select id="f-un">${U.map(x=>`<option${x===u?' selected':''}>${x}</option>`).join('')}</select></label></div>${mv?`<p class="mut">Déjà sorti de ce flacon : ${q(sorti(p),p.unite)}. Le reste est recalculé si tu changes la quantité reçue.</p>`:''}${formProduit(p)}${pied('Enregistrer')}`},
  async ok(c){const x=lireProduit();oblig(x.nom,'Indique le nom du produit.');const{id,...p}=D.produits.get(c);
    if($('f-date')){x.date=val('f-date');x.nomRecep=val('f-qui');oblig(!x.date||x.date.slice(0,4)===c.slice(5,9),`L'année doit être celle du code : ${c.slice(5,9)}. Si le code est faux, supprime la ligne et encode-la à nouveau.`);oblig(x.date||!p.date,'Indique la date de réception.')}
    if(!$('f-reste')){const un=val('f-un'),v=num(val('f-vol'));oblig(v>0,'Indique la quantité reçue.');
      const vol=r3(v*(un==='l'||un==='kg'?1000:1)),us=sorti(p);oblig(vol>=us,`Impossible : ${q(us,p.unite)} sont déjà sortis de ce flacon. La quantité reçue ne peut pas être plus petite.`);
      Object.assign(x,{vol,unite:un==='l'||un==='ml'?'ml':'g'})}
    else if(val('f-vol')||val('f-reste')){const un=val('f-un'),k=un==='l'||un==='kg'?1000:1,v=num(val('f-vol')),rs=num(val('f-reste'));
      oblig(v>0&&rs!=null,"Indique la quantité reçue et la quantité restante.");
      const us=r3(registre({...p,vol:0},mouv()).at(-1).fin*-1),av=r3((v-rs)*k-us);
      oblig(av>=0,`Impossible : ${q(us,p.unite)} ont déjà été utilisés dans l'application. Vérifie les deux quantités.`);
      Object.assign(x,{vol:r3(v*k),unite:un==='l'||un==='ml'?'ml':'g'});if(av>0)x.reprise={date:registre({...p,vol:0},mouv())[1]?.date||auj(),nom:x.nomRecep||nom(),qty:av}}
    // seulement ce qui a changé depuis l'ouverture de la fenêtre
    const o=ouvertP||{},ch=Object.fromEntries(Object.entries(x).filter(([k,v])=>JSON.stringify(v||null)!==JSON.stringify(o[k]||null)));
    await modifier('produits',c,y=>({...y,...ch}));toast('Fiche modifiée')}},
sortie:{html:c=>{const p=D.produits.get(c),r=reste(p);return `<h2>${h(p.nom)}, ${h(c)}</h2><p>Reste ${q(r,p.unite)}</p>
  <label>Type<select id="f-type"><option value="U">Utilisation</option><option value="E">Élimination du reste et sortie du stock</option></select></label>
  <div class="g2">${ch('f-date','Date *',auj(),`type="date" max="${auj()}"`)}${chQui('f-qui','Personne *',nom())}</div><p class="mut">Pour une utilisation passée, change la date. Le numéro peut être celui d'un essai qui n'est pas dans l'application.</p><div class="g2" id="util">${ch('f-q','Quantité ('+p.unite+') *','','inputmode="decimal"')}${ch('f-nb','Nombre d\'objets traités','','inputmode="numeric"')}${ch('f-es',"N° de l'essai")}</div>${pied('Enregistrer')}`},
  maj(){$('util').hidden=val('f-type')==='E';$('util').style.display=val('f-type')==='E'?'none':''},
  async ok(c,id){const t=val('f-type');oblig(val('f-date'),'Indique la date.');oblig(val('f-qui'),'Indique la personne.');{const b=pbDate(val('f-date'),D.produits.get(c));oblig(!b,b)}
    await verrou('stock',async()=>{const M=await frais('mouvements'),{id:_,...p}=D.produits.get(c);
      if(!M.has(id)){const r=registre(p,[...M.values()]).at(-1).fin,v=t==='E'?r:num(val('f-q'));oblig(t!=='E'||Number.isFinite(r),"Complète d'abord la quantité dans la fiche.");oblig(t==='E'||v>0,'Indique la quantité.');oblig(v<=r,`Il ne reste que ${q(r,p.unite)}.`);
        await ecrire('mouvements/'+id,{seq:Date.now(),type:t,date:val('f-date'),nom:val('f-qui'),essai:t==='U'?val('f-es'):'',lignes:[{code:c,qty:v,nbObj:t==='U'?num(val('f-nb'))||0:0}]})}
      if(t==='E')await modifier('produits',c,y=>({...y,sortie:val('f-date'),sortiePar:val('f-qui')}))});
    toast('Mouvement enregistré')}},
// Flacon suivant : pour les bouteilles à venir, et au besoin pour compléter une bouteille commencée avec le flacon actuel
flacon:{html:a=>{const F=infoFlacon(a),p=D.produits.get(F.code),L=prods().filter(x=>x.code!==F.code&&!x.sortie&&reste(x)>0).sort((x,y)=>proche(y.nom,a.c)-proche(x.nom,a.c)||x.nom.localeCompare(y.nom)||x.date.localeCompare(y.date));
  const G=[['Nom correspondant',L.filter(x=>proche(x.nom,a.c))],['Autres produits en stock',L.filter(x=>!proche(x.nom,a.c))]];
  return `<h2>${a.k?`Pas assez de ${h(F.nom)} dans le flacon`:'Changer de flacon'}</h2><p>Flacon actuel : <b>${h(p?.nom)}${p?.firme?', '+h(p.firme):''}</b>, ${h(F.code)}, reste <b>${q(F.dispo,p?.unite)}</b>.</p>
  <div class="g2"><label>Bouteille à compléter<select id="f-bt"><option value="">Aucune, je change seulement de flacon</option>${F.B.map(b=>`<option value="${b.k}"${b.k===a.k?' selected':''}>Objet ${b.n}${b.num?', bouteille '+h(b.num):''} : ${q(b.q,b.u)}</option>`).join('')}</select></label>
  <label id="lp">Pris dans le flacon actuel (${h(p?.unite)})<input id="f-pris" inputmode="decimal" value="${a.pris?String(a.pris).replace('.',','):''}"></label></div><p id="f-info"></p>
  <div class="g2">${ch('f-code','Code du flacon suivant *','','inputmode="numeric" autocomplete="off" placeholder="2026-41 ou 41"')}<label>ou dans la liste<select id="f-sel"><option value="">À choisir</option>${G.map(([t,X])=>X.length?`<optgroup label="${t}">${X.map(x=>`<option value="${h(x.code)}">${h(x.nom)} | ${h(x.firme||'firme ?')} | ${h(x.code)} | bac ${h(x.bac||'?')} | reste ${q(reste(x),x.unite)}</option>`).join('')}</optgroup>`:'').join('')}</select></label></div>${pied('Continuer avec ce flacon')}`},
  maj(ev){if(ev?.target.id==='f-sel')$('f-code').value=val('f-sel').slice(5);if(ev?.target.id==='f-code')$('f-sel').value='';
    const b=infoFlacon(dlg.arg).B.find(x=>x.k===val('f-bt')),pr=num(val('f-pris')||'0');$('lp').style.display=b?'':'none';
    $('f-info').textContent=!b||pr==null||pr>=b.q?'':`À prendre dans le flacon suivant : ${q(r3(b.q-pr),b.u)}.`},
  async ok(a){const F=infoFlacon(a),x=CALC.trouverCode(val('f-code'),prods().map(p=>({code:p.code,nom:p.nom,libre:!p.sortie&&reste(p)>0})));
    oblig(val('f-code'),'Indique le code du flacon suivant.');oblig(!x.inconnu,"Ce code n'est pas encore enregistré. Encode d'abord le flacon dans le cahier de réception.");oblig(!x.err,x.err);oblig(x.code!==F.code,"C'est le flacon actuel. Indique le code du suivant.");
    const p=D.produits.get(x.code),b=F.B.find(y=>y.k===val('f-bt')),dn=passage(D.essais.get(a.e),a.pas).dispo(x.code);
    oblig(p.unite===D.produits.get(F.code).unite,`${p.nom} est suivi en ${p.unite}, le flacon actuel en ${D.produits.get(F.code).unite}.`);
    if(b){oblig(nom(),"Ferme cette fenêtre et choisis d'abord ton nom en haut de l'écran.");const pr=num(val('f-pris')||'0');
      oblig(pr!=null,'Quantité à vérifier.');oblig(pr<=F.dispo,`Il ne reste que ${q(F.dispo,b.u)} dans le flacon actuel.`);oblig(pr<b.q,`Cette bouteille demande ${q(b.q,b.u)} : indique moins, ou coche-la simplement.`);
      for(const y of[p,...(pr>0?[D.produits.get(F.code)]:[])]){const t=pbDate(datePrep(),y);oblig(!t,t)}
      const m=r3(b.q-pr);oblig(m<=dn,`${x.code} ne contient que ${q(dn,p.unite)}, il faut ${q(m,b.u)}. Choisis un autre flacon.`);
      noter({e:a.e,pas:a.pas,c:a.c,o:b.n,b:b.b,nomP:F.nom,op:'+',q:b.q,u:b.u,code:x.code,parts:[...(pr>0?[{code:F.code,q:pr}]:[]),{code:x.code,q:m}],...(b.dil!=null?{dil:b.dil}:{}),nom:nom(),date:datePrep()})}
    S.prod=a.c;majEssai(y=>({...y,liens:{...y.liens,[a.pas]:{...(y.liens||{})[a.pas],[a.c]:x.code}}}),a.e);
    toast(`${F.nom} : suite avec ${x.code}${p.firme?', '+p.firme:''}`)}},
annuler:{html:id=>{const m=D.mouvements.get(id);return `<h2>Annuler ce mouvement ?</h2><p>${jr(m.date)}, ${h(m.nom)}${m.essai?', essai '+h(m.essai):''}. Les quantités reviennent dans le stock. La trace de l'annulation est conservée dans la base.</p>${chQui('f-qui','Annulé par *',nom())}${pied('Annuler le mouvement')}`},
  async ok(id){oblig(val('f-qui'),'Indique la personne.');const{id:_,...m}=D.mouvements.get(id);
    await ecrire('mouvements/'+id,{...m,annule:{date:auj(),nom:val('f-qui')}});
    if(m.type==='E')for(const l of m.lignes){const x=D.produits.get(l.code);if(x)await modifier('produits',l.code,({sortie,sortiePar,...p})=>p)}
    toast('Mouvement annulé')}},
suppr:{html:c=>{const p=D.produits.get(c),n=mouv().filter(m=>!m.annule&&m.lignes?.some(l=>l.code===c)).length;
  return `<h2>Supprimer ${h(p.nom)} ?</h2><p><b>${h(c)}</b>${p.date?', reçu le '+jr(p.date):''}${p.vol!=null?', '+q(p.vol,p.unite):''}</p><p>La ligne du cahier de réception et la fiche de stockage seront effacées définitivement.</p>
  ${n?`<p class="al">Cette fiche contient ${n} mouvement${n>1?'s':''} (utilisation ou élimination), qui ${n>1?'seront effacés':'sera effacé'} aussi. Les essais gardent le nom et la quantité prélevée.</p><p>Si le bidon est simplement vide ou éliminé, ne le supprime pas : enregistre plutôt une élimination dans sa fiche.</p>`:''}${pied('Supprimer définitivement')}`},
  async ok(c){const p=D.produits.get(c);if(!p)return;
    await verrou('stock',async()=>{
      // les lignes du produit sont retirées des mouvements, sinon elles reviendraient si le code était réutilisé
      for(const[id,m]of await frais('mouvements')){const L=(m.lignes||[]).filter(l=>l.code===c);if(!L.length)continue;
        if(!m.essaiId&&L.length===m.lignes.length){await attendre(db.doc('mouvements/'+id).delete());continue}
        const{id:_,...x}=m;await ecrire('mouvements/'+id,{...x,lignes:m.lignes.filter(l=>l.code!==c),hors:[...(m.hors||[]),...L.map(l=>({nom:p.nom+' ('+c+')',unite:p.unite,qty:l.qty,nbObj:l.nbObj,...(l.type?{type:l.type}:{}),supprime:true}))]})}
      for(const[id,e]of await frais('essais')){const K=Object.entries(e.liens||{});if(!K.some(([,o])=>Object.values(o).includes(c)))continue;
        await modifier('essais',id,y=>({...y,liens:Object.fromEntries(Object.entries(y.liens||{}).map(([k,o])=>[k,Object.fromEntries(Object.entries(o).filter(([,v])=>v!==c))]))}))}
      await attendre(db.doc('produits/'+c).delete())});
    toast(`${p.nom} (${c}) supprimé`)}},
personne:{html:()=>`<h2>Personnel</h2><p class="mut">Ces noms sont proposés partout où il faut indiquer une personne.</p>${[...D.personnes.values()].sort((a,b)=>a.nom.localeCompare(b.nom,'fr')).map(p=>`<div class="row sp lp"><b>${h(p.nom)}</b><button type="button" class="r" data-a="moinsP" data-v="${h(p.id)}">Retirer</button></div>`).join('')}${ch('f-n','Ajouter une personne (nom et initiale du prénom)','','autocomplete="off"')}${pied('Ajouter')}`,
  async ok(){const n=val('f-n');oblig(n,'Indique un nom.');oblig(!noms().some(x=>cle(x)===cle(n)),`${n} est déjà dans la liste.`);await ecrire(idPers(n),{nom:n});if(!nom())lsSet('qui',n);D.personnes.set(idPers(n).slice(10),{nom:n,id:idPers(n).slice(10)});toast(`${n} ajouté à la liste`);return()=>ouvrir('personne')}},
essaiEdit:{html:a=>{const e=a.e;return `<h2>${a.id?'Modifier le protocole':'Nouvel essai'}</h2>${a.id&&mouv().some(m=>m.essaiId===a.id&&!m.annule)?'<p class="al">Des produits sont déjà prélevés : leurs quantités enregistrées ne changeront pas.</p>':''}<div class="g2">${ch('e-numero',"N° d'essai *",e.numero)}${ch('e-protocole','Protocole',e.protocole)}${ch('e-lieu','Localisation',e.lieu)}${ch('e-culture','Culture',e.culture)}${ch('e-firme',"Firme de l'essai",firmeEssai(e),'list="firmes" autocomplete="off"')}<label>Classe<select id="e-classe">${optClasse(e.classe??(a.id?'':classeNeuf()))}</select></label></div>
  <p class="mut">Sépare les produits par « + » et les stades par « puis », comme dans vos protocoles.</p>${lignesIgn(a.ign)}<div class="lo lot"><span>N° objet</span><span>Traitement</span><span>Dosage</span><span>Stade</span><span></span></div><div id="lo" style="display:grid;gap:12px">${e.objets.map(ligneO).join('')}</div><div><button type="button" data-a="plusO">Ajouter un objet</button></div><p>${e.plan?.length?`Plan repris du fichier : ${new Set(e.plan.map(p=>p.b)).size} blocs.`:'Pas de plan de parcelles.'}</p>${pied('Enregistrer')}`},
  async ok(a){const O=[...$('lo').children].map(r=>{const[n,t,d,s]=[...r.querySelectorAll('input,textarea')].map(x=>x.value.trim());return{n:num(n),t,d,s}}).filter(o=>o.t);
    oblig(val('e-numero'),"Indique le n° d'essai.");oblig(O.length,'Ajoute au moins un objet.');oblig(O.every(o=>Number.isInteger(o.n)&&o.n>=0),"Chaque objet doit avoir un numéro.");oblig(new Set(O.map(o=>o.n)).size===O.length,'Deux objets portent le même numéro.');
    const er=O.flatMap(o=>passages(o).map(p=>p.err&&`Objet ${o.n} : ${p.err}`)).filter(Boolean);oblig(!er.length,er[0]);
    const id=a.id||val('e-numero').toUpperCase().replace(/[^A-Z0-9-]+/g,'-'),x=a.id?{...D.essais.get(a.id)}:{};delete x.id;
    if(!a.id){const s=await attendre(db.doc('essais/'+id).get());oblig(!s.exists,`L'essai ${id} existe déjà.`)}
    const xl=await deposer(a.e.xl),avx=D.essais.get(a.id)?.xl;
    const N={...(xl?{xl}:{}),numero:val('e-numero'),protocole:val('e-protocole'),lieu:val('e-lieu'),culture:val('e-culture'),firme:val('e-firme'),classe:val('e-classe'),objets:O,plan:e2(a)};
    if(a.id){await finiE(id);await modifier('essais',id,y=>({...y,...N}))}else await ecrire('essais/'+id,{...x,...N});if(avx&&xl&&avx.id!==xl.id)await purger(avx);S.xl=false;S.onglet='essais';S.essai=id;toast('Essai enregistré')}},
typeE:{html:a=>{const x=a.k&&leType(a.k),p=x?x.p:a.p,g=x?(x.gep?'1':'0'):'',n=x?[...D.essais.values()].filter(e=>e.classe===x.k).length:0,ss=x?sous(x.k).length:0;
  return `<h2>${x?'Modifier ce type d\'essai':p?'Ajouter une sous-classe':'Ajouter un type d\'essai'}</h2>${p?`<p>Dans <b>${h(nomSeul(p))}</b></p>`:''}${ch('t-nom','Nom *',x?.t||'',`placeholder="${p?'Par exemple : Essais Démonstration':'Par exemple : Essai Fongicide'}" autocomplete="off" maxlength="60"`)}
  <label>Ces essais sont-ils GEP ? *<select id="t-gep"><option value="">Choisis</option>${[['1','Oui, essais GEP'],['0','Non']].map(([v,t])=>`<option value="${v}"${v===g?' selected':''}>${t}</option>`).join('')}</select></label><p class="mut">Si non, leurs produits non agréés seront repris dans la notification essais non-GEP.</p>${x&&(n||ss)?`<p class="mut">Ce type ne peut pas être supprimé : il contient ${[n?`${n} essai${n>1?'s':''}, archives comprises`:'',ss?`${ss} sous-classe${ss>1?'s':''}`:''].filter(Boolean).join(' et ')}.</p>`:''}${pied(x?'Enregistrer':'Ajouter',x&&!n&&!ss?`<button type="button" class="r" data-a="typeSup" data-v="${h(x.k)}">Supprimer</button>`:'')}`},
  async ok(a){const t=val('t-nom'),g=val('t-gep'),x=a.k&&leType(a.k),p=x?x.p:a.p;oblig(t,'Indique le nom.');oblig(g,'Indique si ces essais sont GEP.');
    oblig(!(p?sous(p):TETES()).some(([k,n])=>k!==a.k&&cle(n)===cle(t)),`« ${t} » existe déjà.`);
    await ecrireTypes(L=>{if(a.k){oblig(L.some(y=>y.k===a.k),"Ce type a été supprimé par quelqu'un d'autre.");return L.map(y=>y.k===a.k?{...y,t,gep:g==='1'}:y)}
      oblig(!L.some(y=>y.p===p&&cle(y.t)===cle(t)),`« ${t} » vient d'être ajouté par quelqu'un d'autre.`);return[...L,{k:'t'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),p,t,gep:g==='1'}]});
    toast(a.k?'Type modifié':`« ${t} » ajouté`)}},
choixSuppr:{html:()=>`<h2>Quel essai supprimer ?</h2><p>La suppression sert aux erreurs et aux tests. Pour un essai terminé, utilise plutôt « Archiver » : rien n'est perdu.</p>${essaisVus().map(e=>`<button type="button" class="carte" data-a="essaiSuppr" data-v="${h(e.id)}"><strong>${h(e.numero)}</strong>${h(e.protocole)}${e.lieu?', '+h(e.lieu):''}</button>`).join('')}${pied('')}`},
xlOter:{html:id=>{const F=fichiersXl().filter(f=>!id||f.xl.id===id),an=[...new Set(F.map(f=>f.an))];if(!F.length)return `<h2>Fichiers Excel</h2><p>Aucun fichier Excel n'est gardé.</p>${pied('')}`;
  return `<h2>${id?'Enlever ce fichier Excel ?':'Quels fichiers Excel enlever ?'}</h2><p>Seul le fichier d'origine est effacé. L'essai garde son protocole, son plan, ses doses et ses prélèvements. Le stock ne change pas.</p>
  <p class="avis">L'effacement est définitif. Vérifie d'abord que tu as encore ces fichiers ailleurs, par exemple sur le SharePoint, ou dans une sauvegarde de l'application.</p>
  ${id?'':`<div class="row"><button type="button" data-a="xlTous" data-v="">Tout cocher ou décocher</button>${an.length>1?an.map(a=>`<button type="button" data-a="xlTous" data-v="${a}">Cocher ${a}</button>`).join(''):''}</div>`}
  ${F.map(f=>`<label class="carte fe"><input type="checkbox" data-fx="${h(f.xl.id)}" data-an="${f.an}"${id?' checked':''}><span><strong>${h(f.E.map(e=>e.numero).join(', '))}</strong>${h(f.xl.nom)}, ${poids(poidsXl(f.xl))}, ajouté le ${jr(f.xl.date)}</span></label>`).join('')}${pied('Enlever')}`},
  async ok(){const C=[...document.querySelectorAll('#form [data-fx]:checked')].map(x=>x.dataset.fx);oblig(C.length,'Coche au moins un fichier.');let n=0;
    for(const id of C){const f=fichiersXl().find(x=>x.xl.id===id);if(!f)continue;
      for(const e of f.E){await finiE(e.id);await modifier('essais',e.id,y=>{if(y.xl?.id===id)delete y.xl;return y})}
      await purger(f.xl);for(const k of[...XLV.keys()])if(k.startsWith(id+'/'))XLV.delete(k);n++}
    toast(`${n} fichier${n>1?'s':''} Excel enlevé${n>1?'s':''}. Les essais sont intacts.`)}},
cloture:{html:a=>{const e=D.essais.get(a.e),P=passage(e,a.pas),L=P.O.filter(x=>x.L),B=L.flatMap(x=>x.B||[]),sn=B.filter(b=>!b.num).length;
  return `<div class="fini"><span aria-hidden="true">✓</span><h2>Tous les produits sont dans les bouteilles</h2><p>${h(e.numero)}, ${h(nomStade(e,a.pas))}</p></div>
  <p class="gros"><b>${L.length}</b> objet${L.length>1?'s':''}, <b>${B.length}</b> bouteille${B.length>1?'s':''}, <b>${P.cols.length}</b> produit${P.cols.length>1?'s':''}</p>
  ${sn?`<p class="al">${sn===B.length?"Aucun numéro de bouteille n'est noté.":`${sn} bouteille${sn>1?'s':''} sans numéro.`} Tu peux encore ${sn>1?'les':'le'} noter avant de clôturer.</p>`:''}
  ${(p=>p?`<div class="moitie"><span aria-hidden="true">!</span><div><strong>Pulvériser seulement ${nf.format(p.v)} % ${p.de}</strong></div></div>`:'')(part(e,a.pas))}
  <p>Veux-tu clôturer cette préparation ? Les bouteilles, les produits et la bouillie de ce stade ne pourront plus être modifiés, sauf si tu la rouvres.</p>
  <p id="ferr" class="al" role="alert"></p><div class="pied row"><button type="button" data-a="fermer">Pas encore</button><button class="p" type="submit">Oui, clôturer</button></div>`},
  async ok(a){oblig(nom(),"Choisis d'abord ton nom en haut de l'écran.");const qui=nom();
    for(let i=0;i<40&&(file.length||envoi);i++)await new Promise(r=>setTimeout(r,200));
    oblig(!file.length,'Des prélèvements ne sont pas encore enregistrés. Attends le retour de la connexion, puis réessaie.');
    oblig(complete(passage(D.essais.get(a.e),a.pas)),"Il manque encore un produit dans une bouteille : ferme cette fenêtre et vérifie le tableau.");
    const d=new Date();await poserCloture(a,{date:auj(),heure:String(d.getHours()).padStart(2,'0')+':'+String(d.getMinutes()).padStart(2,'0'),qui});toast('Préparation clôturée')}},
notifiant:{html:()=>{const n=lsGet('notifiant',{});return `<h2>Données du notifiant</h2><p class="mut">Gardées sur cet appareil et reprises dans chaque formulaire EN048.</p>${ch('n-nom','Nom de la personne physique ou morale',n.nom)}${ch('n-adresse','Adresse',n.adresse)}<div class="g2">${ch('n-contact','Personne de contact : nom et prénom',n.contact)}${ch('n-mail','E-mail',n.mail,'type="email"')}${ch('n-tel','Téléphone',n.tel,'type="tel"')}</div>${ch('n-resp','Personne responsable : nom, prénom et fonction',n.resp)}${ch('n-lieu','Lieu de signature',n.lieu)}${pied('Enregistrer')}`},
  async ok(){lsSet('notifiant',Object.fromEntries(['nom','adresse','contact','mail','tel','resp','lieu'].map(k=>[k,val('n-'+k)])));toast('Données du notifiant enregistrées')}},
// Même fichier que dans la version de l'équipe (base.js) : il passe de l'une à l'autre
cloud:{html:()=>`<h2>État du cloud</h2><p class="nua nuag" data-nua role="status"><i></i><span></span></p><p class="mut">Vérifié à ${NUA.a?new Date(NUA.a).toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit'}):'…'}. Le cloud est l'endroit où sont gardées toutes les données.</p><p>${NUA.e==='ko'?(navigator.onLine===false?"Cet appareil n'a pas de connexion internet.":'Le cloud ne répond pas. Vérifie la connexion, puis recharge la page.')+" Rien de ce qui est déjà enregistré n'est perdu.":NUA.e==='ok'?'Ce que tu encodes est enregistré.':''}</p><div class="pied row"><button type="button" data-a="fermer">Fermer</button><button type="button" class="p" data-a="sonder">Vérifier maintenant</button></div>`},
sauvegarde:{html:()=>`<h2>Remettre une sauvegarde des données</h2><p class="mut">Les fiches du fichier remplacent celles qui portent le même code. Ce qui a été ajouté depuis reste en place. Les changements faits sur ces fiches depuis la sauvegarde seront perdus.</p><label>Fichier « CIPF_sauvegarde_donnees »<input type="file" id="sv-f" accept=".json,.txt,application/json,text/plain"></label><label class="c"><input type="checkbox" id="sv-ok">Oui, remplacer les fiches actuelles par celles du fichier</label>${pied('Remettre')}`,
  async ok(){const f=$('sv-f').files[0];oblig(f,'Choisis le fichier de sauvegarde.');oblig(!/\.html?$/i.test(f.name),"C'est une copie en lecture seule : elle ne contient pas de sauvegarde. Choisis un fichier « CIPF_sauvegarde_donnees ».");let x;try{x=JSON.parse(await f.text())}catch{}oblig(x?.application==='CIPF produits et essais'&&x.donnees,"Ce fichier n'est pas une sauvegarde de cette application.");oblig(val('sv-ok'),'Coche la case pour confirmer.');
    let n=0;for(const col of Object.keys(D))for(const[id,d]of Object.entries(x.donnees[col]||{})){await ecrire(col+'/'+id,d);n++}
    for(const[id,d]of Object.entries(x.donnees.fichiers||{}))await ecrire('fichiers/'+id,d);
    toast(`${n} fiches remises (sauvegarde du ${jr(txt(x.date).slice(0,10))})`)}},
rouvrir:{html:a=>{const e=D.essais.get(a.e),k=clos(e,a.pas);return `<h2>Rouvrir la préparation ?</h2><p>${h(e.numero)}, ${h(nomStade(e,a.pas))} : clôturée ${k?leClos(k):''}.</p><p>Tu pourras de nouveau corriger les bouteilles. Il faudra ensuite la clôturer à nouveau.</p>${pied('Rouvrir')}`},
  async ok(a){await poserCloture(a,null);toast('Préparation rouverte')}},
essaiSuppr:{html:id=>{const e=D.essais.get(id),T=new Map();for(const m of mouv())if(!m.annule&&m.essaiId===id)for(const l of m.lignes||[]){const p=D.produits.get(l.code);T.set(l.code,{p,q:r3((T.get(l.code)?.q||0)+l.qty)})}
  return `<h2>Supprimer l'essai ${h(e.numero)} ?</h2><p>${h(e.protocole)}${e.lieu?', '+h(e.lieu):''}, ${e.objets.length} objets. Le protocole, le plan, les réglages et les numéros de bouteille seront effacés définitivement.</p>
  ${T.size?`<p class="avis"><b>Essai terminé ?</b> Ferme cette fenêtre et choisis plutôt « Archiver » dans l'essai. S'il est supprimé, ses produits non agréés ne seront plus repris dans la Notification essais non-GEP.</p><p class="al">Des produits ont déjà été prélevés pour cet essai :</p><p>${[...T].map(([c,x])=>`${h(x.p?.nom||c)} (${h(c)}) <b>${q(x.q,x.p?.unite||'')}</b>`).join('<br>')}</p>
  <label class="carte fe"><input type="radio" name="sp" id="sp-g" checked><span><strong>Garder les prélèvements</strong>Les produits ont vraiment été utilisés. Les fiches de stockage ne changent pas.</span></label>
  <label class="carte fe"><input type="radio" name="sp" id="sp-r"><span><strong>Remettre les produits en stock</strong>C'était un test ou une erreur. Les lignes de cet essai sont retirées des fiches de stockage.</span></label>`:''}${pied("Supprimer l'essai")}`},
  async ok(id){const e=D.essais.get(id),rendre=$('sp-r')?.checked;
    // les V de cet essai encore en route : enregistrés s'ils sont à garder, abandonnés sinon
    if(rendre){file=file.filter(x=>x.e!==id);lsSet('file',file)}
    oblig(!envoi&&!file.some(x=>x.e===id),"Des prélèvements de cet essai sont encore en cours d'enregistrement. Réessaie dans quelques secondes.");
    if(rendre)await verrou('stock',async()=>{for(const[k,m]of await frais('mouvements'))if(m.essaiId===id){await attendre(db.doc('mouvements/'+k).delete());D.mouvements.delete(k)}});
    await attendre(db.doc('essais/'+id).delete());D.essais.delete(id);S.essai=null;await purger(e.xl);toast(`Essai ${e.numero} supprimé${rendre?', produits remis en stock':''}`)}},
feuilles:{html:L=>{const B=L.filter(x=>x.e),N=L.filter(x=>!x.e),lib=B.filter(x=>{const la=D.essais.get(idEssai(x.e.numero));return !la||ecarts(la,x.e).L.length});
  return `<h2>Quelles feuilles importer ?</h2><p>${B.length} feuille${B.length>1?'s':''} avec un protocole dans ce classeur. Coche une ou plusieurs feuilles.</p>${lib.length>2?'<div><button type="button" data-a="toutesF">Tout cocher ou décocher</button></div>':''}
  ${L.map((x,i)=>{if(!x.e)return '';const la=D.essais.get(idEssai(x.e.numero)),er=erreurEssai(x.e),df=la&&ecarts(la,x.e);
    return `<label class="carte fe"><input type="checkbox" id="fe-${i}" ${la&&!df.L.length?'disabled':''}><span><strong>${h(x.nom)}</strong>${x.e.numero&&x.e.numero!==x.nom?h(x.e.numero)+', ':''}${h(x.e.protocole)}${x.e.lieu?', '+h(x.e.lieu):''}<br><span class="mut">${x.e.objets.length} objets</span>${lignesIgn(x.ign)}${la?df.L.length?`<br><b>Déjà dans l'application, ${df.L.length} différence${df.L.length>1?'s':''}. Coche pour la mettre à jour :</b><span class="df">${df.L.slice(0,8).map(t=>`<span>${t}</span>`).join('')}${df.L.length>8?`<span>et ${df.L.length-8} autre${df.L.length>9?'s':''}</span>`:''}</span>${df.C.length?`<span class="al">Déjà prélevé : ${h(df.C.join(', '))}. Ces bouteilles gardent l'ancienne quantité tant que tu ne retires pas leur V.</span>`:''}`:' <b class="okv">✓ déjà dans l\'application, identique</b>':''}${er?`<br><span class="al">À corriger : ${h(er)}</span>`:''}</span></label>`}).join('')}
  ${N.length?`<p class="mut">Sans colonnes Traitement et Dose : ${h(N.map(x=>x.nom).join(', '))}.</p>`:''}${pied(lib.length?'Importer':'')}`},
  async ok(L){const C=L.filter((x,i)=>x.e&&$('fe-'+i)?.checked);oblig(C.length,'Coche au moins une feuille.');
    if(C.length===1){const ign=C[0].ign,id=idEssai(C[0].e.numero),la=D.essais.get(id);return()=>ouvrir('essaiEdit',la?{id,ign,e:{...propre(la),...C[0].e}}:{ign,e:C[0].e})} // une seule : on la relit avant d'enregistrer
    for(const x of C){const er=erreurEssai(x.e);oblig(!er,`Feuille « ${x.nom} » : ${er}. Décoche-la et importe-la seule pour la corriger.`)}
    const I=C.map(x=>idEssai(x.e.numero)),d=I.find((x,i)=>I.indexOf(x)!==i);oblig(!d,`Deux feuilles portent le n° ${d}.`);
    const xo=await deposer(C[0].e.xl),avx=[];for(const x of C)if(!xo)delete x.e.xl;
    const M=await frais('essais');let maj=0;for(const[i,x]of C.entries()){const a=M.get(I[i]);if(a){maj++;if(xo&&a.xl&&a.xl.id!==xo.id)avx.push(a.xl);await modifier('essais',a.id,y=>({...y,...x.e}))}else await ecrire('essais/'+I[i],{...x.e,classe:classeNeuf()})}
    for(const v of avx)await purger(v);
    S.onglet='essais';S.essai=null;if(S.cl==='herb')S.cl=null;toast([C.length-maj?`${C.length-maj} essai${C.length-maj>1?'s':''} importé${C.length-maj>1?'s':''}`:'',maj?`${maj} mis à jour`:''].filter(Boolean).join(', '))}},
fiches:{html:L=>`<h2>Fiches trouvées</h2><p>Vérifie l'unité, surtout pour les solides.</p><table class="stack"><thead><tr><th>Produit</th><th>Code</th><th>Reçu</th><th>Unité</th><th>Mouvements</th></tr></thead><tbody>${L.map((f,i)=>f.err?`<tr><td>${h(f.nom)}</td><td class="al" colspan="4">${h(f.err)}, ignoré</td></tr>`:`<tr><td>${h(f.p.nom)}</td><td>${h(f.p.code)}</td><td>${jr(f.p.date)}, ${nf.format(f.p.vol)}</td><td>${D.produits.has(f.p.code)?'<span class="mut">déjà présent, ignoré</span>':`<select id="u-${i}" aria-label="Unité de ${h(f.p.nom)}"><option ${f.p.unite==='ml'?'selected':''}>ml</option><option ${f.p.unite==='g'?'selected':''}>g</option></select>`}</td><td>${f.mv.length}</td></tr>`).join('')}</tbody></table>${pied('Importer')}`,
  async ok(L){let n=0;for(const[i,f]of L.entries()){if(f.err||!$('u-'+i))continue;
    const c=f.p.code,base=Date.parse(f.p.date);let r=f.p.vol,sortie;
    for(const[k,m]of f.mv.entries()){const v=m.type==='E'&&m.qty==null?r:m.qty;r=r3(m.type==='A'?r+v:r-v);if(m.type==='E')sortie=m;
      await ecrire(`mouvements/${c}-imp-${k}`,{seq:base+k+1,type:m.type,date:m.date||f.p.date,nom:m.nom,essai:m.essai,lignes:[{code:c,qty:v,nbObj:m.nbObj}],importe:true})}
    await ecrire('produits/'+c,{...f.p,unite:val('u-'+i),...(sortie&&r<=0?{sortie:sortie.date,sortiePar:sortie.nom}:{})});n++}
    toast(`${n} fiche${n>1?'s':''} importée${n>1?'s':''}`)}}
};
const ligneC=()=>`<div class="lc"><input aria-label="Produit" placeholder="Produit" autocomplete="off"><input aria-label="Nombre de bidons" placeholder="Nombre" inputmode="numeric" value="1"><input aria-label="Volume d'un bidon" placeholder="Volume" inputmode="decimal"><select aria-label="Unité">${unites('l')}</select><button type="button" class="r" data-a="moinsC" aria-label="Retirer le produit">×</button></div>`;
function lireC(n,nb,v,u){const N=num(nb),V=num(v);oblig(N>0&&Number.isInteger(N),`${n} : indique le nombre de bidons.`);oblig(V>0,`${n} : indique le volume d'un bidon.`);
  return{nom:n,nb:N,vol:r3(V*(u==='l'||u==='kg'?1000:1)),unite:u==='l'||u==='ml'?'ml':'g'}}
const lignesIgn=L=>L?.length?`<br><span class="mut">Lignes non reprises, sans numéro à la suite : ${h(L.slice(0,6).join(' ; '))}${L.length>6?' ; et '+(L.length-6)+' autres':''}</span>`:'';
// D-26-02 avant D-26-10 ; l'année la plus récente d'abord
function ordre(a,b){const f=n=>txt(n).match(/^(\D*?)-?(\d{2})-(\d+)/),x=f(a),y=f(b);
  return x&&y?y[2]-x[2]||x[1].localeCompare(y[1])||x[3]-y[3]||txt(a).localeCompare(txt(b)):!x-!y||txt(a).localeCompare(txt(b),'fr',{numeric:true})}
const idEssai=n=>txt(n).toUpperCase().replace(/[^A-Z0-9-]+/g,'-');
// Différences entre l'essai de l'application (a) et la feuille (b) ; C = bouteilles déjà prélevées qui ne correspondent plus
// relit l'essai dans la base juste avant, pour ne pas écraser ce qu'une autre tablette vient d'y noter
async function poserCloture(a,k){await finiE(a.e);await modifier('essais',a.e,y=>{const C={...y.clotures};if(k)C[a.pas]=k;else delete C[a.pas];return{...y,clotures:C}})}
function ecarts(a,b){
  const L=[],A=new Map(a.objets.map(o=>[o.n,o])),B=new Map(b.objets.map(o=>[o.n,o])),f=(n,l,x,y)=>cle(x).replace(/\s*\+\s*/g,'+')!==cle(y).replace(/\s*\+\s*/g,'+')&&L.push(`${n}, ${l} : <s>${h(x)||'vide'}</s> → <b>${h(y)||'vide'}</b>`);
  for(const[n,o]of B){const p=A.get(n);if(!p){L.push(`Objet ${n} ajouté : <b>${h(o.t)}</b>`);continue}f('Objet '+n,'traitement',p.t,o.t);f('Objet '+n,'dose',p.d,o.d);f('Objet '+n,'stade',p.s,o.s)}
  for(const[n,o]of A)if(!B.has(n))L.push(`Objet ${n} retiré : <s>${h(o.t)}</s>`);
  f('Essai','protocole',a.protocole,b.protocole);f('Essai','lieu',a.lieu,b.lieu);
  if(JSON.stringify((a.plan||[]).map(l=>[l.b,l.c]))!==JSON.stringify((b.plan||[]).map(l=>[l.b,l.c])))L.push('Plan des parcelles modifié');
  const b2={...b,stades:garderStades(a,b)},C=new Set(),dose=(e,o,pas,c)=>{const i=o&&etapes(e,o)[pas]?.items.find(i=>cle(i.p)===c);return i&&JSON.stringify(i.d)};
  for(const m of mouv())if(!m.annule&&m.essaiId===idEssai(a.numero))for(const x of m.prises||[]){const v=dose(b2,B.get(x.o),m.passage,m.produit);if(!v||v!==dose(a,A.get(x.o),m.passage,m.produit))C.add(`objet ${x.o} ${m.nomProduit||m.produit}`)}
  return{L,C:[...C]};
}
function erreurEssai(e){
  if(!txt(e.numero))return "pas de n° d'essai";
  if(new Set(e.objets.map(o=>o.n)).size!==e.objets.length)return 'deux objets portent le même numéro';
  for(const o of e.objets)for(const p of passages(o))if(p.err)return `objet ${o.n}, ${p.err}`;
  return '';
}
const e2=a=>a.e.plan||[];
const haut=(t,n)=>Math.max(1,Math.ceil(txt(t).length/n));
const ligneO=o=>`<div class="lo"><input aria-label="Numéro" inputmode="numeric" value="${h(o.n)}"><textarea rows="${haut(o.t,24)}" aria-label="Traitement">${h(o.t)}</textarea><textarea rows="${haut(o.d,16)}" aria-label="Dose">${h(o.d)}</textarea><textarea rows="${haut(o.s,10)}" aria-label="Stade">${h(o.s)}</textarea><button type="button" class="r" data-a="moinsO" aria-label="Retirer l'objet">×</button></div>`;
const codeN=a=>{const an=a.an||num($('f-an')?.value);return an>=2000&&an<2100?'CIPF-'+an+'-'+String(a.n).padStart(2,'0'):''};
const codeF=()=>'CIPF-'+(val('f-date')||auj()).slice(0,4)+'-'+String(num(val('f-num'))||0).padStart(2,'0');
const relier=(a,code)=>modifier('essais',a.e,x=>({...x,liens:{...x.liens,[a.pas]:{...(x.liens||{})[a.pas],[a.c]:code}}}));
function infoFlacon(a){
  const P=passage(D.essais.get(a.e),a.pas),c=P.cols.find(x=>x.c===a.c),B=[];
  for(const x of P.O)if(!x.L?.err)for(const i of x.L?.items||[])if(i.c===a.c&&!i.on&&!i.pb)B.push({k:x.o.n+'/'+i.i,n:x.o.n,b:i.b,num:x.B?.[i.b]?.num||'',q:i.q,u:i.u,dil:i.dil});
  return{nom:c.nom,code:c.code,dispo:P.dispo(c.code),B};
}
let retour=null,retEtq=false;
function ouvrir(nomD,arg,vals,id){
  retEtq=nomD==='modProduit'&&dlg?.nom==='etiq'||nomD==='planche';
  if(dlg?.nom==='fiche'&&nomD!=='fiche')retour=dlg.arg;else if(!dlg)retour=null;
  dlg={nom:nomD,arg,id:id||'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,8)};
  $('form').innerHTML=DLG[nomD].html(arg);
  if(vals)for(const[k,v]of Object.entries(vals)){const x=$(k);if(x)x.type==='checkbox'?x.checked=v:x.value=v}
  DLG[nomD].maj?.();etiq();if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0;
}
function fermer(){if(retEtq){ouvrir('etiq','');return}const r=retour,f=dlg?.nom;retour=null;dlg=null;if(r&&f!=='fiche'&&f!=='suppr'&&D.produits.has(r)){ouvrir('fiche',r);return}$('dlg').close();render()}
$('dlg').addEventListener('cancel',e=>{e.preventDefault();if(!occ)fermer()});
$('form').addEventListener('input',e=>{if(e.target.dataset.qui){const n=$(e.target.id+'-n');n.hidden=e.target.value!=='+';if(!n.hidden)n.focus()}});
$('form').addEventListener('input',e=>DLG[dlg?.nom]?.maj?.(e));
let occ=false;
$('form').addEventListener('submit',async ev=>{ev.preventDefault();if(lecture()){pasEcrire();return}const d=dlg;if(!d||!DLG[d.nom].ok||occ)return;occ=true;
  const b=$('form').querySelector('[type=submit]'),t=b.textContent;b.disabled=true;b.textContent='Enregistrement…';$('ferr').textContent='';
  const nv=[...$('form').querySelectorAll('[data-qui]')].filter(x=>x.value==='+').map(x=>val(x.id)).filter(n=>n&&!noms().includes(n));
  try{const z=await DLG[d.nom].ok(d.arg,d.id);for(const n of nv)await ecrire(idPers(n),{nom:n});occ=false;z?z():fermer()}catch(e){occ=false;b.disabled=false;b.textContent=t;$('ferr').textContent=errTxt(e);$('ferr').scrollIntoView({block:'center'});if(!e?.msg&&!e?.code)console.error(e)}});

/* ---------- Excel ---------- */
const scripts={};
const charge=u=>scripts[u]??=new Promise((ok,ko)=>{const s=document.createElement('script');s.src=u;s.onload=ok;s.onerror=()=>{delete scripts[u];ko({msg:"Le module Excel n'a pas pu être chargé. Vérifie la connexion."})};document.head.append(s)});
async function exporter(f,fn){
  try{if(!dl)throw{msg:"Le téléchargement n'est pas disponible dans cette vue. Ouvre l'application dans un navigateur."};
    toast('Préparation du fichier Excel…');await charge(window.CIPF?'exceljs.min.js':'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    await dl.save({filename:f,data:await fn()});toast('Fichier Excel prêt')}
  catch(e){toast(e?.code==='declined'?'Téléchargement annulé':e?.msg||"Le fichier n'a pas pu être enregistré. Réessaie depuis un navigateur.");if(!e?.code&&!e?.msg)console.error(e)}}
/* ---------- fichier Excel d'origine d'un essai ---------- */
// Gardé à part, en morceaux (fichiers/<id>-0, -1…), et lu seulement quand on ouvre l'onglet : l'ouverture de l'application reste rapide.
// L'essai retient e.xl = {id,n,nom,feuille,date} ; plusieurs essais d'un même classeur partagent le même fichier.
const MORCEAU=180000,MAXF=4e6;let fich=null;
function enBase(u){let t='';for(let i=0;i<u.length;i+=8190)t+=btoa(String.fromCharCode(...u.subarray(i,i+8190)));return t} // 8190 : multiple de 3, les morceaux se recollent
const deBase=t=>Uint8Array.from(atob(t),x=>x.charCodeAt(0));
function prendreFich(f,buf){const u=new Uint8Array(buf);if(u.length>MAXF){fich=null;return}
  let a=0x811c9dc5,b=5381;for(const x of u){a=Math.imul(a^x,0x01000193)>>>0;b=(Math.imul(b,33)+x)>>>0}
  const t=enBase(u);fich={o:u.length,id:'f'+a.toString(36)+b.toString(36)+u.length.toString(36),nom:f.name,t,n:Math.ceil(t.length/MORCEAU)}}
const refXl=feuille=>fich?{id:fich.id,n:fich.n,o:fich.o,nom:fich.nom,feuille,date:auj()}:undefined;
// range le fichier dans la base ; l'essai s'enregistre même si ce n'est pas possible
async function deposer(xl){if(!xl)return null;
  try{if(fich?.id!==xl.id)return(await attendre(db.doc(`fichiers/${xl.id}-0`).get())).exists?xl:null;
    for(let i=0;i<fich.n&&!fich.ok;i++)await attendre(db.doc(`fichiers/${fich.id}-${i}`).set({nom:fich.nom,t:fich.t.slice(i*MORCEAU,(i+1)*MORCEAU)}),60000);fich.ok=true;return xl}
  catch(e){setTimeout(()=>toast("La feuille Excel n'a pas pu être gardée. "+errTxt(e)),600);return null}}
async function lireFich(xl){const T=await Promise.all(Array.from({length:xl.n},(_,i)=>attendre(db.doc(`fichiers/${xl.id}-${i}`).get(),60000)));
  if(T.some(x=>!x.exists))throw{msg:"Le fichier n'est plus dans la base."};return deBase(T.map(x=>x.data().t).join(''))}
// plus aucun essai ne s'en sert : on l'enlève
async function purger(xl){if(!xl||[...D.essais.values()].some(e=>e.xl?.id===xl.id))return;try{for(let i=0;i<xl.n;i++)await attendre(db.doc(`fichiers/${xl.id}-${i}`).delete())}catch{}}
// fichiers gardés, avec les essais qui s'en servent ; le plus ancien d'abord
const fichiersXl=()=>{const M=new Map();for(const e of D.essais.values())if(e.xl){const f=M.get(e.xl.id)||{xl:e.xl,E:[]};f.E.push(e);M.set(e.xl.id,f)}
  return[...M.values()].map(f=>({...f,E:f.E.sort((a,b)=>ordre(a.numero,b.numero)),an:f.E.map(anEssai).sort().at(-1)})).sort((a,b)=>a.an.localeCompare(b.an)||ordre(a.E[0].numero,b.E[0].numero))};
const poids=o=>o>=1e6?nf.format(Math.round(o/1e5)/10)+' Mo':Math.max(1,Math.round(o/1000))+' Ko',poidsXl=x=>x.o||x.n*135000;
const XLV=new Map(),cleXl=x=>x.id+'/'+x.feuille;
function vueXl(e){const x=e.xl;
  const ferme='<div class="row" style="margin-bottom:12px"><button class="ret" data-a="xlFin">Fermer la feuille Excel</button></div>';
  if(!x)return ferme+`<div class="vide"><h2>Pas encore de feuille Excel pour cet essai</h2><p>Il a été encodé à la main, ou importé avant que l'application garde le fichier. Choisis son fichier Excel : il s'affichera ici, sans rien changer à l'essai.</p><button class="p" data-a="import" data-v="joindre">Ajouter le fichier Excel</button></div>`;
  const k=cleXl(x),v=XLV.get(k);if(!v){XLV.set(k,{att:1});feuilleHtml(x).then(t=>XLV.set(k,{t}),z=>{XLV.set(k,{err:errTxt(z)});if(!z?.msg&&!z?.code)console.error(z)}).then(render)}
  return ferme+`<section><div class="row sp"><div><h2>${h(x.feuille)}</h2><p class="mut">Fichier « ${h(x.nom)} », ajouté le ${jr(x.date)}. Ce qui a été modifié ensuite dans l'application n'y figure pas.</p></div><div class="row">${admin()?`<button class="r" data-a="xlOter" data-v="${h(x.id)}">Enlever le fichier</button>`:''}<button data-a="import" data-v="joindre">Remplacer le fichier</button><button class="p" data-a="xOrig">Télécharger l'Excel</button></div></div>
  ${v?.t?`<div class="xlv" tabindex="0" role="region" aria-label="Feuille Excel">${v.t}</div>`:v?.err?`<p class="al">${h(v.err)}</p><button data-a="xlRe">Réessayer</button>`:'<p>Ouverture de la feuille…</p>'}</section>`}
async function feuilleHtml(x){
  const u=await lireFich(x);if(!/\.xls$/i.test(x.nom)){await charge(window.CIPF?'exceljs.min.js':'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
    try{return await EXCEL.enHtml(u,x.feuille)}catch(e){console.warn(e)}}
  // ancien format .xls : le contenu, sans la mise en forme
  await charge(window.CIPF?'xlsx.full.min.js':'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
  const w=XLSX.read(u,{type:'array'}),f=w.Sheets[x.feuille]||w.Sheets[w.SheetNames[0]],R=XLSX.utils.sheet_to_json(f,{header:1,raw:false,defval:''}).slice(0,500),n=Math.min(60,Math.max(0,...R.map(r=>r.length)));
  return `<table class="simple">${R.map(r=>`<tr>${Array.from({length:n},(_,i)=>`<td>${h(r[i]??'')}</td>`).join('')}</tr>`).join('')}</table>`}
// Fichier ajouté après coup : pour l'essai ouvert, et pour les autres essais du même classeur qui n'en ont pas
async function joindre(L){const e=essai();if(!e)return;const N=L.map(x=>({nom:x.nom,id:idEssai(x.e?.numero||'')})),mien=N.find(x=>x.id===e.id)||N.find(x=>idEssai(x.nom).includes(e.id));
  if(!mien&&N.length>1)throw{msg:`Je ne trouve pas l'essai ${e.numero} dans ce classeur.`};
  if(!mien&&N[0].id&&N[0].id!==e.id)throw{msg:`Ce fichier est celui de l'essai ${L[0].e.numero}, pas de ${e.numero}.`};
  if(!fich)throw{msg:'Ce fichier dépasse 4 Mo : il est trop lourd pour être gardé.'};
  const C=new Map([[e.id,(mien||N[0]).nom]]);for(const x of N)if(x.id&&D.essais.has(x.id)&&!D.essais.get(x.id).xl&&!C.has(x.id))C.set(x.id,x.nom);
  toast('Enregistrement du fichier…');if(!await deposer(refXl('')))return;const vieux=e.xl;
  for(const[id,f]of C){await finiE(id);await modifier('essais',id,y=>({...y,xl:refXl(f)}))}
  if(vieux&&vieux.id!==fich.id)await purger(vieux);render();toast(C.size>1?`Feuille Excel ajoutée à ${C.size} essais de ce classeur`:'Feuille Excel ajoutée')}
let modeImp='';
$('fichier').addEventListener('change',async()=>{const f=$('fichier').files[0];$('fichier').value='';if(!f)return;
  try{toast('Lecture du fichier…');await charge(window.CIPF?'xlsx.full.min.js':'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    const buf=await f.arrayBuffer();prendreFich(f,buf);const w=XLSX.read(buf,{type:'array'}),F=w.SheetNames.map(n=>{const s=w.Sheets[n];if(!s['!ref'])return[];const r=XLSX.utils.decode_range(s['!ref']);r.s={r:0,c:0};r.e.c=Math.min(r.e.c,60);r.e.r=Math.min(r.e.r,400);return XLSX.utils.sheet_to_json(s,{header:1,raw:true,range:r})});
    if(modeImp!=='fiches'){const L=F.map((f,i)=>{const e=CALC.lireEssai(f),nom=w.SheetNames[i];if(e&&!e.numero)e.numero=(nom.match(/[A-Z]{1,3}-\d{2}-\d+/i)||[''])[0].toUpperCase();const ign=e?.ign||[];if(e){delete e.ign;if(modeImp==='essai')e.xl=refXl(nom)}return{nom,ign,e:e?.objets.length?e:null}}).sort((a,b)=>!a.e-!b.e||(a.e?ordre(a.e.numero,b.e.numero):0)),B=L.filter(x=>x.e),e=B[0]?.e;if(modeImp==='joindre'){await joindre(L);return}if(!e)throw{msg:"Je ne trouve pas de colonnes « Traitement » et « Dose » dans ce fichier, avec des objets numérotés 1, 2, 3… devant les traitements."};$('toast').textContent='';if(L.length>1||D.essais.has(idEssai(e.numero)))ouvrir('feuilles',L);else ouvrir('essaiEdit',{e,ign:B[0].ign})}
    else{const L=F.map(CALC.lireFiche).filter(Boolean);if(!L.length)throw{msg:'Aucune fiche CIPF/EN003 dans ce fichier.'};$('toast').textContent='';ouvrir('fiches',L)}
  }catch(e){toast(e?.msg||"Ce fichier n'a pas pu être lu.")}});

/* ---------- actions ---------- */
const A={
  onglet:v=>{if(v==='essais'){if(v===S.onglet)S.essai=null;if(!S.essai)S.cl=S.arc=null}S.onglet=v;render();scrollTo(0,0)},
  ouvrir:v=>{S.xl=false;S.lt=undefined;S.essai=v;S.pas=null;S.obj=S.prod=null;S.bOuv=S.pOuv=undefined;render();scrollTo(0,0)},retour:()=>{S.cl=classeDe(essai());S.essai=null;render();scrollTo(0,0)},
  arc:v=>{S.arc=v||null;S.cl=null;render();scrollTo(0,0)},
  // depuis la vignette (v = l'essai) on reste sur la liste ; depuis l'essai, on y revient
  archiver:v=>{const e=v?D.essais.get(v):essai();if(!e)return;majEssai(y=>({...y,archive:true}),e.id);if(!v){S.cl=classeDe(e);S.essai=S.arc=null;scrollTo(0,0)}render();toast(`Essai ${e.numero} rangé dans les archives ${anEssai(e)}`)},
  desarchiver:v=>{const e=v?D.essais.get(v):essai();if(!e)return;majEssai(y=>({...y,archive:false}),e.id);render();toast(`Essai ${e.numero} remis dans les essais en cours`)},
  classe:v=>{S.cl=v;render();scrollTo(0,0)},types:()=>{S.cl=null;S.essai=null;render();scrollTo(0,0)},
  xlOter:v=>ouvrir('xlOter',v||''),xlTous:v=>{const X=[...document.querySelectorAll('#form [data-fx]')].filter(x=>!v||x.dataset.an===v),t=!X.every(x=>x.checked);for(const x of X)x.checked=t},
  xl:()=>{S.xl=true;render()},xlFin:()=>{S.xl=false;render();scrollTo(0,0)},xlRe:()=>{XLV.delete(cleXl(essai().xl));render()},
  xOrig:async()=>{const x=essai().xl;try{if(!dl)throw{msg:"Le téléchargement n'est pas disponible dans cette vue. Ouvre l'application dans un navigateur."};toast('Préparation du fichier…');await dl.save({filename:x.nom,data:(await lireFich(x)).buffer});toast('Fichier Excel prêt')}catch(e){toast(e?.code==='declined'?'Téléchargement annulé':errTxt(e))}},
  dAuj:()=>{S.dat=null;render()},
  lt:v=>{S.lt=v==='total'?v:+v;render()},
  pas:v=>{S.xl=false;S.lt=undefined;S.pas=+v;S.prod=null;S.bOuv=S.pOuv=undefined;render()},obj:v=>{S.obj=S.obj===+v?null:+v;render()},
  plier:v=>{const b=document.querySelector(`[data-a=plier][data-v=${v}]`);S[v]=b.getAttribute('aria-expanded')!=='true';render()},
  cloturer:()=>ouvrir('cloture',{e:S.essai,pas:S.pas}),rouvrir:()=>ouvrir('rouvrir',{e:S.essai,pas:S.pas}),
  tic:v=>{if(clos(essai(),S.pas)){toast('Préparation clôturée. Touche « Rouvrir » en haut de la page pour corriger.');return}
    const[a,i]=v.split('/'),n=+a,e=essai(),P=passage(e,S.pas),it=P.O.find(x=>x.o.n===n).L.items.find(y=>y.i===i);
    if(it.c!==S.prod&&$('tab')?.classList.contains('serre')){S.prod=it.c;toast(`Produit en cours : ${it.p}. Touche à nouveau la case pour noter le prélèvement.`);render();return}
    S.prod=it.c;
    const x={e:e.id,pas:S.pas,c:it.c,o:n,b:it.b,nomP:it.p};
    if(it.on)noter({...x,op:'-'});
    else if(it.pb)toast(it.pb==='Régler la bouillie'?"Règle d'abord la bouillie.":it.pb==='Régler la prédilution'?`Indique d'abord la masse et le volume de la prédilution de ${it.p}.`:it.pb==='Produit à choisir'?`Relie d'abord ${it.p} à un produit du stock.`:it.pb);
    else if(!nom()){toast("Choisis d'abord ton nom en haut de l'écran : il est noté dans la fiche de stockage.");render();$('qui').focus();return}
    else if(pbDate(datePrep(),D.produits.get(it.code)))toast(pbDate(datePrep(),D.produits.get(it.code)));
    else if(P.dispo(it.code)<it.q){render();ouvrir('flacon',{e:e.id,pas:S.pas,c:it.c,k:v,pris:P.dispo(it.code)});return}
    else noter({...x,op:'+',q:it.q,u:it.u,code:it.code,...(it.dil!=null?{dil:it.dil}:{}),nom:nom(),date:datePrep()});
    // le bidon commencé reste choisi, même si un autre arrive entre-temps
    if(!it.on&&!it.pb&&nom()&&((e.liens||{})[S.pas]||{})[it.c]!==it.code){const pas=S.pas;majEssai(y=>({...y,liens:{...y.liens,[pas]:{...(y.liens||{})[pas],[it.c]:it.code}}}))}
    render()},
  flacon:()=>ouvrir('flacon',{e:S.essai,pas:S.pas,c:S.prod,k:'',pris:0}),
  prod:v=>{S.prod=v;render();montrer()},voirTab:()=>{montrer();$('tab').scrollIntoView({block:'start'})},
  suiv:()=>{const C=passage(essai(),S.pas).cols,k=C.findIndex(c=>c.c===S.prod),O=[...C.slice(k+1),...C.slice(0,k)];S.prod=(O.find(c=>c.fait<c.n)||O[0]).c;render();if($('tab').classList.contains('serre')){montrer();A.voirTab()}},
  decoupe:()=>{const e=essai(),R=CALC.blocs(e.plan,e.objets.map(o=>o.n),e.decoupe),w=R.choix[(R.choix.indexOf(R.w)+1)%R.choix.length];majEssai(x=>({...x,decoupe:w}));render()},
  typeNeuf:v=>ouvrir('typeE',{p:v||''}),typeMod:v=>ouvrir('typeE',{k:v}),
  typeSup:async(v,b)=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Confirmer la suppression';return}b.disabled=true;
    try{const M=await frais('essais');oblig(![...M.values()].some(e=>e?.classe===v),'Un essai vient d\'être rangé dans ce type. Il ne peut plus être supprimé.');const p=parentDe(v);await ecrireTypes(L=>{oblig(!L.some(x=>x.p===v),'Ce type contient une sous-classe.');return L.filter(x=>x.k!==v)});S.cl=p||null;fermer();toast('Type supprimé')}catch(e){b.disabled=false;$('ferr').textContent=errTxt(e)}},
  choixSuppr:()=>ouvrir('choixSuppr'),essaiSuppr:v=>ouvrir('essaiSuppr',v),
  rendre:v=>{const[o,b,...c]=v.split('/');noter({e:S.essai,pas:S.pas,c:c.join('/'),o:+o,b:+b,op:'-'});render()},
  moinsP:async(v,b)=>{const p=D.personnes.get(v);if(!p)return;b.disabled=true;try{await attendre(db.doc('personnes/'+v).delete());D.personnes.delete(v);if(lsGet('qui','')===p.nom)lsSet('qui','');toast(`${p.nom} retiré de la liste. Les fiches déjà remplies gardent son nom.`);ouvrir('personne')}catch(e){b.disabled=false;$('ferr').textContent=errTxt(e)}},
  toutesF:()=>{const C=[...$('form').querySelectorAll('[id^=fe-]:not(:disabled)')],v=C.some(x=>!x.checked);C.forEach(x=>x.checked=v)},
  commande:()=>ouvrir('commande'),fcmd:v=>{S.cmd=v;render()},cmdEdit:v=>ouvrir('cmdEdit',v),cmdSuppr:v=>ouvrir('cmdSuppr',v),
  recep:v=>{const c=D.commandes.get(v),k=c.vol>=1000?1000:1;ouvrir('reception',{cmd:v,nom:c.nom,firme:c.firme,vol:String(c.vol/k).replace('.',','),un:c.unite==='ml'?(k>1?'l':'ml'):(k>1?'kg':'g'),nb:c.nb,rang:recus(c).length+1})},
  plusC:()=>{$('lc').insertAdjacentHTML('beforeend',ligneC());$('lc').lastElementChild.querySelector('input').focus()},moinsC:(v,b)=>{if($('lc').children.length>1)b.closest('.lc').remove()},
  annuler:v=>ouvrir('annuler',v),reception:()=>ouvrir('reception'),fiche:v=>ouvrir('fiche',v),modProduit:v=>ouvrir('modProduit',v),sortie:v=>ouvrir('sortie',v),suppr:v=>ouvrir('suppr',v),
  essaiNeuf:()=>ouvrir('essaiEdit',{e:{objets:[{n:1,t:'Témoin non traité'},{n:2}],plan:[]}}),essaiEdit:()=>ouvrir('essaiEdit',{id:S.essai,e:propre(essai())}),
  plusO:()=>{const n=Math.max(0,...[...$('lo').children].map(r=>+r.querySelector('input').value||0))+1;$('lo').insertAdjacentHTML('beforeend',ligneO({n}))},
  moinsO:(v,b)=>b.closest('.lo').remove(),
  fermer:()=>{if(!occ)fermer()},tri:v=>{S.tri=v;render()},annee:v=>{S.annee=v;render()},
  import:v=>{modeImp=v;$('fichier').click()},
  xCahier:()=>exporter(`CIPF_EN002_Cahier_de_reception_${S.annee}.xlsx`,()=>EXCEL.cahier(S.annee,prods().filter(p=>p.code.slice(5,9)===S.annee).reverse())),
  per:v=>{S.per=v;render()},anp:v=>{S.anp=v;render()},
  versEssai:v=>{const i=v.lastIndexOf('/');A.ouvrir(v.slice(0,i));S.onglet='essais';S.pas=+v.slice(i+1)||0;render();scrollTo(0,0)},
  xPrep:()=>exporter(`CIPF_Synthese_des_dates_de_preparations_${S.anp}.xlsx`,()=>EXCEL.liste('Synthèse des dates de préparations '+S.anp,[['Date',12],['Essai',12],['Stade',26],['Produit',24],['Firme',14],['Code',15],['Quantité',11],['Unité',7],['Excédent éliminé',12],['Objets traités',10],['Préparé par',18]],prepAnnee().L.flatMap(g=>g.P.map(p=>[{d:g.date},g.essai,g.stade,p.nom,p.firme,/^CIPF-/.test(p.code)?p.code:'',p.q||'',p.u,p.e||'',p.nb||'',[...g.qui].join(', ')])))),
  xPer:()=>exporter(`CIPF_Releve_des_dates_de_peremptions_${auj()}.xlsx`,()=>EXCEL.liste('Relevé des dates de péremptions au '+jr(auj()),[['Péremption',12],['Produit',24],['Firme',14],['Code',15],['Bac',7],['Reste',11],['Unité',7],['Reçu le',12],['État',22]],peremptions().map(x=>[x.d?{d:x.d}:'',x.p.nom,x.p.firme||'',x.p.code,x.p.bac||'',Number.isFinite(x.r)?x.r:'',x.p.unite,x.p.date?{d:x.p.date}:'',x.etat]))),
  ans:v=>{S.ans=v;render()},ord:v=>{S.ord=v;lsSet('ordre',v);render()},
  lpv:v=>{S.lpv=v;render()},lpa:v=>{S.lpa=v;render();const l=$('lp');if(l)l.scrollTop=0},
  xProduits:()=>exporter(`CIPF_Listing_produits_${lpAn()==='tout'?'':lpAn()+'_'}${auj()}.xlsx`,()=>EXCEL.liste(`Listing produits${lpAn()==='tout'?'':' '+lpAn()} au `+jr(auj()),[['Code',15],['Produit',24],['Statut du produit',32],['Firme',14],['Bac',7],['N° lot',14],['Reçu le',12],['Quantité reçue',10],['Reste',10],['Unité',7],['Élimination',12],...LPF.map(([,l,w])=>[l,Math.round(w/7)]),["Fiche d'autorisation",12],['Fiche de sécurité',12],['Toxicité',34]],lpL().map(p=>{const r=reste(p);return[p.code,p.nom,p.statut||'',p.firme||'',p.bac||'',p.lot||'',p.date?{d:p.date}:'',p.vol??'',Number.isFinite(r)?r:'',p.unite,echeance(p)?{d:echeance(p)}:'',...LPF.map(([k])=>p[k]||''),p.autorisation?'oui':'',p.securite?'oui':'',(p.tox||[]).map(k=>TOX[k]).join(', ')]}))),
  ann:v=>{S.ann=v;render()},notifiant:()=>ouvrir('notifiant'),ouvrir2:v=>{S.onglet='essais';A.ouvrir(v)},
  xNotif:()=>exporter(`CIPF_EN048_Notification_essais_non-GEP_${S.ann}.xlsx`,async()=>{if(!window.EN048)await charge('en048.js');
    return EXCEL.notification({...lsGet('notifiant',{}),date:auj()},notif(S.ann).L.map(t=>({essai:t.e.numero,type:t.p.nature,nom:t.p.nom,matiere:t.p.matiere,culture:t.culture,debut:t.debut,iu:t.p.agreation,lieu:t.e.lieu,q:Math.round(t.q*100)/1e5,u:t.p.unite==='ml'?'l':'kg',nb:t.nb||''})))}),
  dossier:async()=>{try{const n=await window.CIPF.dossier.choisir();if(n)toast(`Dossier « ${n} » choisi`);render()}catch(e){toast(errTxt(e))}},
  dossierNon:async()=>{await window.CIPF.dossier.oublier();render()},
  consulter:async(v,b)=>{b.disabled=true;toast('Préparation de la copie…');try{
      if(window.CIPF)toast(await window.CIPF.consulter({dossier:v==='dossier',page:pageFigee}));
      else{if(!dl)throw{msg:"Le téléchargement n'est pas disponible dans cette vue. Ouvre l'application dans un navigateur."};oblig(Object.keys(D).every(k=>pret[k]),'Attends la fin du chargement des données.');
        await dl.save({filename:`CIPF_copie_lecture_seule_${auj()}.html`,data:await pageFigee(new Date(),avecTypes(Object.fromEntries(Object.keys(D).map(c=>[c,Object.fromEntries([...D[c]].map(([k,{id,...x}])=>[k,x]))]))),'modele.txt')});toast('Copie en lecture seule téléchargée')}
    }catch(e){console.warn('copie',e?.code||e);toast(e?.code==='declined'?'Téléchargement annulé':e?.code?"Claude n'a pas accepté ce fichier. Fais la copie depuis ton site GitHub.":errTxt(e))}b.disabled=false},
  remettre:()=>window.CIPF?window.CIPF.restaurer(m=>{toast(m);render()}):ouvrir('sauvegarde'),
  sauver:async(v,b)=>{if(window.CIPF){if(b)b.disabled=true;toast('Préparation de la sauvegarde…');try{const m=await window.CIPF.sauver({dossier:v==='dossier'});lsSet('sauve',auj());render();toast(m)}catch(e){toast(errTxt(e))}if(b)b.disabled=false;return}try{if(!dl)throw{msg:"Le téléchargement n'est pas disponible dans cette vue. Ouvre l'application dans un navigateur."};
      oblig(Object.keys(D).every(k=>pret[k]),'Attends la fin du chargement des données.');oblig(!file.length,'Des prélèvements ne sont pas encore enregistrés. Réessaie dans un instant.');
      toast('Préparation de la sauvegarde…');const T=avecTypes(Object.fromEntries(Object.keys(D).map(c=>[c,Object.fromEntries([...D[c]].map(([k,{id,...x}])=>[k,x]))])));
      T.fichiers=Object.fromEntries((await attendre(db.collection('fichiers').get(),120000)).docs.map(x=>[x.id,x.data()]));
      await dl.save({filename:`CIPF_sauvegarde_donnees_${auj()}_${(d=>p2(d.getHours())+'h'+p2(d.getMinutes()))(new Date())}.json`,data:JSON.stringify({lisez_moi:"Sauvegarde des données : ce fichier ne se lit pas directement. Pour l'utiliser : application Produits et essais CIPF, onglet Sauvegardes, Remettre une sauvegarde des données.",application:'CIPF produits et essais',date:new Date().toISOString(),donnees:T})});
      lsSet('sauve',auj());render();toast(`Sauvegarde faite : ${D.produits.size} produits, ${D.essais.size} essais, ${D.mouvements.size} mouvements`)}
    catch(e){const m=e?.code==='declined'?'Téléchargement annulé':errTxt(e);if($('ferr'))$('ferr').textContent=m;toast(m)}},
  cloud:()=>{ouvrir('cloud');montrerNuage()},sonder:async(v,b)=>{b.disabled=true;b.textContent='Vérification…';await sonderNuage();if(b.isConnected){ouvrir('cloud');montrerNuage()}},
  imprimer:()=>imprimer(),
  etiq:v=>ouvrir('etiq',v||''),etqN:v=>{ETQ.P={};lsSet('planche',ETIQ.PL[v]?+v:v);$('etqB').innerHTML=btPl();majEtq()},planche:v=>ouvrir('planche',v||''),plSup:async(v,b)=>{if(!b.dataset.ok){b.dataset.ok=1;b.textContent='Confirmer la suppression';return}try{await ecrirePl(L=>L.filter(x=>x.id!==v));toast('Feuille supprimée');ouvrir('etiq','')}catch(e){toast(errTxt(e))}},etqP:v=>{if(ETQ.P[v])delete ETQ.P[v];else if(ETQ.c)ETQ.P[v]=ETQ.c;else{toast("Choisis d'abord le produit.");$('e-prod').focus();return}majEtq();document.querySelector(`[data-a=etqP][data-v="${v}"]`)?.focus()},
  etqT:()=>{const U=useEtq();for(let i=0;i<nbEtq();i++)if(!ETQ.P[i]&&!U[i])ETQ.P[i]=ETQ.c;majEtq()},etqV:()=>{ETQ.P={};poserUse({});majEtq()},
  xClasseur:()=>exporter(`CIPF_EN003_Classeur_stockage_${anClas()}.xlsx`,()=>EXCEL.classeur(prods().filter(p=>anCode(p)===anClas()).reverse().map(p=>({p,reg:reg(p)})))),
  xFiche:v=>{const p=D.produits.get(v);exporter(`CIPF_EN003_${p.code}.xlsx`,()=>EXCEL.classeur([{p,reg:reg(p)}]))}
};
// Version de l'équipe ouverte sans connexion : on consulte, on n'écrit rien
const VUE=new Set('xlFin onglet ouvrir retour arc classe types xl xlRe xOrig lt pas obj plier prod voirTab suiv fiche fermer tri annee fcmd per anp ans ord lpv lpa ann ouvrir2 versEssai xCahier xPrep xPer xProduits xNotif imprimer xClasseur xFiche'.split(' '));
const pasEcrire=()=>toast(window.CIPF?.fige?'Copie en lecture seule : rien ne peut être modifié.':'Hors connexion : consultation seulement.');
// copie à consulter (fichier enregistré) : les boutons sans effet disparaissent, les V et les cases restent visibles
if(window.CIPF?.fige){for(const k of VUE)if(/^x/.test(k))VUE.delete(k);
  const trier=()=>{for(const b of document.querySelectorAll('main [data-a],dialog [data-a]'))if(!VUE.has(b.dataset.a)&&b.dataset.a!=='tic')b.style.display='none'};
  for(const x of[$('main'),$('form')])new MutationObserver(trier).observe(x,{childList:true,subtree:true})}
document.addEventListener('change',e=>{if(!lecture())return;const t=e.target;if($('main').contains(t)&&t.id!=='aller'&&!/^cherl?$/.test(t.id)||t.id==='qui'&&t.value==='+'){e.stopImmediatePropagation();if(t.id==='qui')t.value=lsGet('qui','');pasEcrire()}},true);
const geler=()=>{if(lecture())for(const x of $('main').querySelectorAll('input,select'))if(x.id!=='aller'&&!/^cherl?$/.test(x.id))x.disabled=true};
new MutationObserver(geler).observe($('main'),{childList:true,subtree:true});
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(!b||b.disabled)return;appui=false;if(lecture()&&!VUE.has(b.dataset.a)){pasEcrire();return}A[b.dataset.a]?.(b.dataset.v,b)});
document.addEventListener('input',e=>{if(e.target.id==='cher'){S.cher=e.target.value;$('lst').innerHTML=lignesStock();etiq()}if(e.target.id==='cherl'){S.chl=e.target.value;$('lpb').innerHTML=lignesLp()}});
$('qui').addEventListener('change',()=>{if($('qui').value==='+'){$('qui').value=lsGet('qui','');ouvrir('personne')}else if($('qui').value==='@'){$('qui').value=lsGet('qui','');window.CIPF?.menu()}else{lsSet('qui',$('qui').value);if(S.onglet==='accueil')render()}});
// date de sortie modifiée directement dans le cahier : enregistrée en quittant la case
$('main').addEventListener('focusout',e=>{const c=e.target.dataset?.sortie;if(!c)return;const p=D.produits.get(c),v=e.target.value;attente=true;
  if(!p||v===sortieCahier(p))return;
  if(v&&(v<'2000'||v>'2100')){toast('Date de sortie à vérifier.');return}
  const{id,...x}=p,y={...x,dateSortie:v===p.date?'':v};D.produits.set(c,{...y,id});
  modifier('produits',c,z=>({...z,dateSortie:y.dateSortie})).then(()=>toast(`Date de sortie de ${c} : ${jr(sortieCahier(y))||'vide'}${v&&p.date&&v<p.date?', avant la réception, à vérifier':''}`)).catch(z=>{D.produits.set(c,p);render();toast(errTxt(z))})});
// Réglages, bouteilles, produits choisis : affichés tout de suite, puis ajoutés à l'essai relu dans la base.
// Une autre tablette peut remplir le même essai en même temps ; sans réseau, on réessaie tant que la page est ouverte.
const attE=new Map(),occE=new Set();
function majEssai(ch,id=S.essai){if(lecture())return;D.essais.set(id,ch({...D.essais.get(id)}));attE.set(id,[...(attE.get(id)||[]),ch]);enRoute.set(id,1);attente=true;if(!occE.has(id))viderE(id)}
async function viderE(id){
  occE.add(id);await new Promise(r=>setTimeout(r,0));const jouer=(L,y)=>L.reduce((a,f)=>f({...a}),y);
  for(let essais=0;attE.get(id)?.length;){const lot=attE.get(id),n=lot.length;
    try{const z=await modifier('essais',id,y=>jouer(lot,y));essais=0;attE.set(id,attE.get(id).slice(n));D.essais.set(id,{...jouer(attE.get(id),z),id});attente=true}
    catch(e){if(e?.perdu||++essais>120){attE.delete(id);toast(errTxt(e));break}
      if(essais===1)toast("Pas encore enregistré : l'application réessaie toute seule. Garde la page ouverte.");await new Promise(r=>setTimeout(r,Math.min(1000*essais,5000)))}}
  attE.delete(id);occE.delete(id);enRoute.delete(id);attente=true;render();
}
const finiE=async id=>{for(let i=0;i<60&&occE.has(id);i++)await new Promise(r=>setTimeout(r,200));oblig(!occE.has(id),"Des réglages ne sont pas encore enregistrés. Attends le retour de la connexion, puis réessaie.")};
const enRoute=new Map();
$('main').addEventListener('change',e=>{const t=e.target,pas=S.pas;
  if(t.dataset.r){S.bOuv=true;const v=num(t.value);if(t.dataset.r==='part'&&v>100){toast('Écris un pourcentage entre 1 et 100.');return}if(t.value.trim()&&!(v>0)){toast('Écris un nombre, par exemple 200 ou 1,5');return}
    if(!/surf|part/.test(t.dataset.r)&&passage(essai(),pas).cols.some(c=>c.fait))toast('Les bouteilles déjà prélevées gardent leur quantité.');
    majEssai(x=>({...x,reglages:{...x.reglages,[pas]:{...reglage(x,pas),[t.dataset.r]:v}}}))}
  if(t.dataset.pd){S.pOuv=true;const c=t.dataset.pd,k=t.dataset.k;let v=k==='on'?t.checked:num(t.value);
    if(k!=='on'&&t.value.trim()&&!(v>0)){toast('Écris un nombre, par exemple 0,5 ou 100');return}
    majEssai(x=>({...x,predil:{...x.predil,[pas]:{...(x.predil||{})[pas],[c]:{...((x.predil||{})[pas]||{})[c],[k]:v}}}}));
    if(passage(essai(),pas).cols.find(k=>k.c===c)?.fait)noter({op:'s',e:S.essai,pas,c,nom:nom()});
    if(k==='on')t.blur();return}
  if(t.dataset.lp){changerLp(t);return}
  if(t.id==='aller'){const v=t.value;t.blur();A.ouvrir(v);return}
  if(t.dataset.essai){const k=t.dataset.essai,v=t.value.trim();majEssai(x=>({...x,[k]:v}),t.dataset.v);t.classList.toggle('manq',!v);attente=true;return}
  if(t.dataset.dprep){const v=t.value;if(v&&v<'2000')return;t.blur();if(v>auj())toast("Cette date n'est pas encore passée.");else S.dat=v&&v!==auj()?{k:S.essai+'/'+S.pas,d:v}:null;render();return}
  if(t.dataset.classe){const v=t.value;t.blur();majEssai(x=>({...x,classe:v}),t.dataset.classe);render();return}
  if(t.dataset.firme){S.pOuv=true;majEssai(x=>({...x,firme:t.value.trim()}));return}
  if(t.dataset.bout){attente=true;const v=t.value.trim();
    majEssai(x=>{const N={...(x.bouteilles||{})[pas]};if(v)N[t.dataset.bout]=v;else delete N[t.dataset.bout];return{...x,bouteilles:{...x.bouteilles,[pas]:N}}});
    const vus=new Map(),dbl=new Set();for(const x of passage(essai(),pas).O)for(const b of x.B||[]){if(b.num==='')continue;if(vus.has(b.num))dbl.add(`${b.num} (objets ${vus.get(b.num)} et ${x.o.n})`);else vus.set(b.num,x.o.n)}
    if(dbl.size)toast('Numéro de bouteille en double : '+[...dbl].slice(0,3).join(', '));return}
  if(t.dataset.code){S.pOuv=true;attente=true;if(!t.value.trim())return;
    const x=CALC.trouverCode(t.value,prods().map(p=>({code:p.code,nom:p.nom,libre:!p.sortie&&reste(p)>0})));
    if(x.inconnu){foc='';const c=passage(essai(),pas).cols.find(k=>k.c===t.dataset.code);t.blur();ouvrir('codeNeuf',{an:x.an,n:x.n,c:c.c,prot:c.nom,u:c.u==='g'?'g':'ml',e:S.essai,pas});return}
    if(x.err){toast(x.err);foc=t.id;return}
    majEssai(y=>({...y,liens:{...y.liens,[pas]:{...(y.liens||{})[pas],[t.dataset.code]:x.code}}}));
    toast(`${t.dataset.nom} : ${D.produits.get(x.code).nom} (${x.code})`);return}
  if(t.dataset.lien){S.pOuv=true;majEssai(x=>({...x,liens:{...x.liens,[pas]:{...(x.liens||{})[pas],[t.dataset.lien]:t.value}}}));t.blur()}});
$('main').addEventListener('keydown',e=>{const t=e.target;if(e.key!=='Enter')return;
  if(t.dataset.lp&&t.id){e.preventDefault();const B=[...document.querySelectorAll(`#lp [data-lp="${t.dataset.lp}"][id]`)],n=B[B.indexOf(t)+(e.shiftKey?-1:1)];if(n)n.focus();else t.blur();return}
  if(t.dataset.r||t.dataset.pd||t.dataset.sortie||t.dataset.firme)t.blur();
  if(t.dataset.bout){e.preventDefault();const B=[...document.querySelectorAll('[data-bout]')];foc=B[B.indexOf(t)+1]?.id||'';t.blur();attente=true}
  if(t.dataset.code){e.preventDefault();S.pOuv=true;foc='c-'+(+t.id.slice(2)+1);t.blur();attente=true}});
$('main').addEventListener('focusin',e=>{if(e.target.dataset.code||e.target.dataset.bout||e.target.dataset.lp&&e.target.type==='text')e.target.select()});

/* ---------- démarrage ---------- */
async function start(d){
  if(d?.S)S={...S,...d.S};
  let reprise=d?.dlg;
  const etat=(s)=>{$('etat').textContent=s;$('etat').hidden=!s};
  render();
  // Claude peut tarder ou refuser : on le dit, au lieu d'attendre sans fin (la version de l'équipe attend la connexion)
  const equipe=typeof SUPABASE_URL!=='undefined',muet=equipe?0:setTimeout(()=>etat("Claude ne donne pas accès aux données pour l'instant. Recharge toute la page (touche F5)."),8000);
  if(!equipe&&!d)bienvenue();
  try{db=await window.claude?.use?.('db')||null}catch{db=null}
  if(equipe)bienvenue(); // après l'e-mail et le mot de passe
  clearTimeout(muet);
  // l'export Excel se prépare à part : il ne bloque pas l'affichage
  Promise.resolve(window.claude?.use?.('downloads')).then(x=>{dl=x||null},()=>{});
  if(!equipe)sonderNuage();
  if(!db){etat("Base de données indisponible. Recharge l'application en étant connecté.");return}
  const cols=Object.keys(D),lent=setTimeout(()=>etat('Les données ne répondent pas encore. Vérifie la connexion.'),10000);
  const cache=new Set();
  for(const c of cols)db.collection(c).onSnapshot(s=>{
    const garde=c==='essais'?[...enRoute.keys()].map(k=>D[c].get(k)).filter(Boolean):[];D[c].clear();if(c==='essais')lireTypes(s.docs.find(x=>x.id==='_types')?.data());for(const x of s.docs){const d=x.data();if(!d||c==='produits'&&!d.code||c==='essais'&&!d.numero)continue;D[c].set(x.id,{...d,id:x.id})} // une ligne incomplète ne bloque pas l'affichage
    for(const e of garde)if(D[c].has(e.id))D[c].set(e.id,e);
    s.metadata.fromCache?cache.add(c):cache.delete(c);if(!s.metadata.fromCache)pret[c]=1;
    if(cols.every(k=>pret[k])){clearTimeout(lent);etat(cache.size?'Hors connexion : les données affichées peuvent être anciennes.':'')}
    if(reprise&&cols.every(k=>pret[k])){const r=reprise;reprise=null;try{ouvrir(r.nom,r.arg,r.vals,r.id)}catch{}}
    render();if(file.length)vider();
  },()=>{clearTimeout(lent);etat("La connexion à la base est coupée. Recharge l'application.")});
}
window.claude?.hot?.snapshot?.(()=>({S,dlg:dlg&&dlg.nom!=='essaiEdit'&&dlg.nom!=='commande'?{...dlg,vals:Object.fromEntries([...$('form').querySelectorAll('[id]')].filter(x=>/INPUT|SELECT/.test(x.tagName)).map(x=>[x.id,x.type==='checkbox'?x.checked:x.value]))}:null}));
window.claude?.hot?.ready?window.claude.hot.ready(start):start(window.claude?.hot?.data);
}
