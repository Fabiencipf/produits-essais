// Lecture des protocoles et calculs de doses (sans interface)
const CALC=(()=>{
const txt=v=>v==null?'':String(v).trim();
const cle=s=>txt(s).toLowerCase().replace(/\s+/g,' ');
const num=s=>{const v=txt(s).replace(/\s/g,'').replace(',','.');return /^\d+(\.\d+)?$/.test(v)?parseFloat(v):null};
const r3=x=>!Number.isFinite(x)?x:Math.round((x+Number.EPSILON)*1000)/1000;

// "0,8 l", "15 gr", "0,2 kg", "0,2%"
function dose(s){
  const m=txt(s).match(/^(\d+(?:[.,]\d+)?)\s*(l|litres?|ml|cc|kg|g|gr|%)(?:\s*\/\s*ha)?\.?$/i);
  if(!m)return null;
  let u=m[2].toLowerCase();
  if(u[0]==='l')u='l'; if(u==='cc')u='ml'; if(u==='gr')u='g';
  return {v:parseFloat(m[1].replace(',','.')),u};
}
const puis=s=>txt(s).split(/\s+puis(?:\s+puis)*\s+/i).map(x=>x.trim());
const plus=s=>txt(s).split(/\s*\+\s*/).map(x=>x.trim()).filter(Boolean);

// Témoin : sans produit, donc sans dose. L'objet 1 sans dose l'est toujours, quel que soit son nom
const sansDose=d=>/^(?:[-–—/.]|0(?:\s*(?:l|ml|kg|gr?|%)(?:\s*\/\s*ha)?)?|n\/?a|aucune?|none|nihil)?$/i.test(txt(d));
const temoin=o=>sansDose(o.d)&&(+o.n===1||/t[ée]moin|non[ -]trait|untreated/i.test(o.t)||/^(control|check|contr[ôo]le|utc)$/i.test(txt(o.t)));
// Un objet {n,t,d,s} devient une liste de passages [{stade,items:[{p,d}],err}]
function passages(o){
  if(!txt(o.t)||temoin(o))return [];
  const T=puis(o.t),D=puis(o.d),S=puis(txt(o.s).replace(/\s*\(\s*puis\s+/gi,' puis ')).map(x=>x.includes('(')?x:x.replace(/\)$/,'').trim());
  return T.map((t,i)=>{
    const p=plus(t),d=plus(D[i]);
    const items=p.map((x,k)=>({p:x,brut:d[k]||'',d:dose(d[k])}));
    let err='';
    if(T.length!==D.length)err='Nombre de stades différent entre traitement et dose';
    else if(p.length!==d.length)err=p.length+' produit(s) mais '+d.length+' dose(s)';
    else if(items.some(x=>!x.d))err='Dose illisible : '+items.filter(x=>!x.d).map(x=>x.brut||'vide').join(', ');
    return {stade:S[i]||(S.length===1?S[0]:''),items,err};
  });
}
// Quantité à prélever en ml ou g : dose/ha × volume préparé ÷ volume appliqué par ha
function quantite(d,reg){
  if(!d||!reg||!(reg.vol>0))return null;
  if(d.u==='%')return {q:r3(reg.vol*1000*d.v/100),u:'%'};
  if(!(reg.lha>0))return null;
  const k=d.u==='l'||d.u==='kg'?1000:1;
  return {q:r3(d.v*k*reg.vol/reg.lha),u:d.u==='l'||d.u==='ml'?'ml':'g'};
}
const compatible=(uQ,uStock)=>uQ==='%'||uQ===uStock;

// Plan placé au-dessus, en dessous ou à gauche du tableau des traitements : on cherche une grille de numéros d'objets,
// sans les numéros de rangée ou de colonne écrits au bord (1 2 3 4 5 6)
function planAilleurs(L,objets,hr,fin){
  const O=new Set(objets);let der=hr;while(der+1<L.length&&txt((L[der+1]||[]).slice(0,fin+1).join('')))der++; // fin du tableau : première ligne vide
  let R=[];
  L.forEach((r,i)=>{if(!r)return;const cells=[];r.forEach((x,c)=>{if(i>=hr&&i<=der&&c<=fin)return;const v=num(x);if(v!=null&&O.has(v))cells.push([c,v])});
    if(cells.length)R.push({i,cells,r})});
  // colonnes de la grille : celles qui portent souvent un numéro
  const nb=new Map();for(const l of R)if(l.cells.length>=3)for(const[c]of l.cells)nb.set(c,(nb.get(c)||0)+1);
  const mx=Math.max(0,...nb.values()),K=[...nb].filter(([,n])=>n>=Math.max(2,mx/3)).map(([c])=>c).sort((a,b)=>a-b);
  if(K.length<2)return[];
  R=R.map(l=>({...l,cells:l.cells.filter(([c])=>K.includes(c))})).filter(l=>l.cells.length>=Math.min(3,K.length));
  const suite=V=>V.length>1&&(V.every((v,i)=>v===i+1)||V.every((v,i)=>v===V.length-i));
  const egal=(R,K)=>{const n=new Map(objets.map(o=>[o,0]));for(const l of R)for(const[c,v]of l.cells)if(K.includes(c))n.set(v,n.get(v)+1);const V=[...n.values()];return V[0]>0&&V.every(x=>x===V[0])};
  // chaque objet doit revenir le même nombre de fois : on retire au bord ce qui l'empêche
  let choix=null;
  for(const m of [0,1,2,4,8,3,5,6,9,10,12,7,11,13,14,15]){let r=R,k=K;
    if(m&1){if(!r.length||!suite(r.at(-1).cells.map(x=>x[1])))continue;r=r.slice(0,-1)}
    if(m&2){if(!r.length||!suite(r[0].cells.map(x=>x[1])))continue;r=r.slice(1)}
    const col=c=>r.flatMap(l=>l.cells.filter(x=>x[0]===c).map(x=>x[1]));
    if(m&4){if(!suite(col(k[0])))continue;k=k.slice(1)}
    if(m&8){if(!suite(col(k.at(-1))))continue;k=k.slice(0,-1)}
    if(r.length&&k.length&&egal(r,k)){choix=[r,k];break}}
  if(!choix)return[];
  const[r,k]=choix,m0=k[0],m1=k.at(-1);
  // lettres au bord : gardées seulement si chacune désigne des rangées qui se suivent
  let b='';const B=r.map(l=>b=l.r.map(txt).find(x=>/^[A-H]$/.test(x))||b),nette=B.every((x,i)=>B.indexOf(x)===i||B[i-1]===x);
  // rangées numérotées de bas en haut (100 en bas, 800 en haut) : les blocs se comptent dans le même sens
  const axe=r.map(l=>{for(let c=m0-1;c>=0;c--){const v=num(l.r[c]);if(v!=null)return v}return null}),bas=axe.length>1&&axe.every((v,i)=>v!=null&&(!i||v<axe[i-1]));
  return r.map((l,i)=>({b:nette?B[i]:'',...(bas?{bas:true}:{}),cells:k.map((c,j)=>[j,l.cells.find(x=>x[0]===c)?.[1]||0])}));
}

// Feuille (tableau de lignes) vers essai
function lireEssai(L){
  let hr=-1,ct,cd,cs;
  L.forEach((r,i)=>{if(hr>=0||!r)return;
    const f=re=>r.findIndex(c=>re.test(txt(c)));
    const a=f(/^traitements?$/i),b=f(/^doses?$/i);
    if(a>=0&&b>=0){hr=i;ct=a;cd=b;cs=f(/^stades?$/i)}});
  if(hr<0)return null;
  const e={numero:'',protocole:'',lieu:'',objets:[],plan:[]};
  for(const r of L.slice(0,hr))for(const c of r||[]){
    const s=txt(c);let m;
    if(!e.numero&&(m=s.match(/N°\s*:?\s*([A-Z]{1,3}-\d{2}-\d+)/i)))e.numero=m[1].toUpperCase();
    if(!e.lieu&&(m=s.match(/^Localisation\s*:\s*(.+)/i)))e.lieu=m[1];
    if(!e.protocole&&/^Protocole/i.test(s))e.protocole=s;
  }
  // seules les lignes numérotées à la suite (1, 2, 3…) devant le traitement sont des objets ; ign = les autres lignes écrites
  const nums=r=>{for(let c=ct-1;c>=0;c--){const m=txt(r[c]).match(/^(\d{1,3})\s*[.):]?$/);if(m)return +m[1]}return null};
  const lire=depart=>{const O=[],ign=[];let att=depart;
    for(let i=hr+1;i<L.length;i++){const r=L[i]||[],n=nums(r),t=txt(r[ct]),d=txt(r[cd]);
      if(n!=null&&(n===att||(!O.length&&att===1&&n===0))){att=n+1;if(t)O.push({n,t,d,s:cs>=0?txt(r[cs]):''});else ign.push(`ligne ${n} sans traitement`)}
      else if(t)ign.push((n!=null?n+' ':'')+t+(d?' ('+d+')':''))}
    return{O,ign}};
  let lu=lire(1);
  if(!lu.O.length){const p=L.slice(hr+1).map(r=>r&&txt(r[ct])?nums(r):null).find(n=>n!=null);if(p!=null)lu=lire(p)}
  e.objets=lu.O;e.ign=lu.ign;
  const max=Math.max(0,...e.objets.map(o=>o.n)),fin=Math.max(cd,cs);
  let b='';
  for(const r of L){if(!r)continue;
    const cells=[];
    for(let c=fin+1;c<r.length;c++){const s=txt(r[c]);
      if(/^[A-H]$/.test(s))b=s;
      const v=num(s);if(v!=null&&Number.isInteger(v)&&v>=1&&v<=max)cells.push([c,v])}
    if(cells.length>=3)e.plan.push({b,cells});
  }
  if(!e.plan.length)e.plan=planAilleurs(L,e.objets.map(o=>o.n),hr,fin);
  if(!e.plan.length)return e;
  const m0=Math.min(...e.plan.flatMap(p=>p.cells.map(c=>c[0])));
  e.plan=e.plan.map(p=>{const a=[];p.cells.forEach(([c,v])=>{a[c-m0]=v});return{b:p.b,...(p.bas?{bas:true}:{}),c:Array.from(a,x=>x??0)}});
  return e;
}
const serie=v=>{if(typeof v!=='number')return '';const d=new Date(Date.UTC(1899,11,30)+Math.round(v)*864e5);return d.toISOString().slice(0,10)};

// Feuille EN003 vers produit + mouvements
function lireFiche(L){
  const all=L.flatMap(r=>(r||[]).map(txt)).filter(Boolean);
  if(!all.some(s=>/EN003/i.test(s)))return null;
  const g=re=>{for(const s of all){const m=s.match(re);if(m)return m[1].trim()}return ''};
  const suiv=re=>{for(const r of L){const i=(r||[]).findIndex(c=>re.test(txt(c)));if(i>=0)return txt(r[i+1])}return ''};
  const p={code:g(/^Code de réception\s*:\s*(.+)/i).replace(/\//g,'-').replace(/\s/g,''),nom:g(/^Produits?\s*:\s*(.+)/i),lot:suiv(/^N° Lot/i),
    agreation:g(/^N° I\/U.*?:\s*(.+)/i),nature:g(/^Nature\s*:\s*(.+)/i),matiere:g(/^Matière active.*\)\s*:\s*(.+)/i),
    formulation:g(/^Formulation\s*:\s*(.+)/i),usage:g(/^Usage sur culture\s*:\s*(.+)/i),mode:g(/^Mode d'action\s*:\s*(.+)/i),
    doses:g(/^Doses d'emploi\s*:\s*(.+)/i),delais:g(/^Délais\s*:\s*(.+)/i),recommandation:g(/^Recommandation\s*:\s*(.+)/i),bac:suiv(/^N° bac/i)};
  const h=L.findIndex(r=>/^Date$/i.test(txt(r&&r[0])));
  const mv=[];
  if(h>=0)for(const r of L.slice(h+1)){
    const t=txt(r&&r[2]).toUpperCase();
    if(!/^[AUE]$/.test(t))continue;
    mv.push({date:serie(r[0]),nom:txt(r[1]),type:t,qty:t==='A'?+r[3]||0:t==='E'&&!(+r[4])?null:+r[4]||0,nbObj:+r[6]||0,essai:txt(r[7])});
  }
  const a=mv.find(m=>m.type==='A');
  if(!/^CIPF-\d{4}-\d+$/.test(p.code)||!a||!(a.qty>0))return {err:'Code ou arrivée illisible',nom:p.nom||p.code||'?'};
  p.date=a.date;p.nomRecep=a.nom;p.vol=a.qty;
  p.unite=/\/\s*kg/i.test(p.matiere)||/^(WG|WP|SG|SP|GR|DF)/i.test(p.formulation)?'g':'ml';
  return {p,mv:mv.filter(m=>m!==a)};
}
// Registre d'un produit : lignes avec volume initial et final
function registre(p,mouv){
  let s=p.vol??Infinity; // quantité pas encore encodée
  const L=[{type:'A',date:p.date,nom:p.nomRecep,ini:s,qty:0,fin:s}];
  // une utilisation notée après coup prend sa place à sa date ; le même jour, dans l'ordre d'encodage
  const M=mouv.filter(m=>!m.annule&&(m.lignes||[]).some(l=>l.code===p.code));
  // produit repris d'une fiche papier : ce qui était déjà consommé avant l'encodage
  if(p.reprise)M.push({seq:0,type:'U',date:p.reprise.date,nom:p.reprise.nom,essai:'Reprise fiche papier',lignes:[{code:p.code,qty:p.reprise.qty}]});
  M.sort((a,b)=>(a.date||'').localeCompare(b.date||'')||a.seq-b.seq);
  for(const m of M)for(const l of m.lignes||[])if(l.code===p.code){
    const f=r3(m.type==='A'?s+l.qty:s-l.qty);
    L.push({type:l.type||m.type,date:m.date,nom:m.nom,ini:s,qty:l.qty,fin:f,nbObj:l.nbObj,essai:[m.essai,l.note].filter(Boolean).join(', '),id:m.id,essaiId:m.essaiId});s=f}
  return L;
}
// "CIPF-2025-41", "2025-41", "25-41", "2025 41", "202541" ou "41" ; L = [{code,nom,libre}]
function trouverCode(saisie,L){
  const v=txt(saisie).toUpperCase().replace(/^CIPF/,'').replace(/[^0-9]+/g,' ').trim();
  let m,an=null,n;
  if(m=v.match(/^(\d{4}|\d{2}) (\d+)$/)){an=+m[1]<100?2000+ +m[1]:+m[1];n=+m[2]}
  else if(m=v.match(/^(20\d{2})(\d{2,3})$/)){an=+m[1];n=+m[2]}
  else if(/^\d{1,4}$/.test(v))n=+v;
  else return{err:`Code illisible : ${txt(saisie)}. Écris par exemple 2025-41.`};
  const T=L.filter(p=>{const[,a,b]=p.code.split('-');return +b===n&&(an==null||+a===an)});
  const nomme=p=>`${p.code} (${p.nom})`;
  if(!T.length)return{inconnu:true,an,n,err:`Aucun produit avec le code ${an?an+'-':''}${String(n).padStart(2,'0')}.`};
  const D=T.filter(p=>p.libre);
  if(!D.length)return{err:`${T.map(nomme).join(', ')} : vide ou sorti du stock.`};
  if(D.length>1)return{err:`Plusieurs produits portent ce numéro : ${D.map(nomme).join(', ')}. Précise l'année.`};
  return{code:D[0].code};
}
// 7 l en bouteilles de 3 l : [3,3,1]
function partager(vol,cap){const n=Math.max(1,Math.ceil(r3(vol/cap)-1e-9));return Array.from({length:n},(_,i)=>i<n-1?cap:r3(vol-cap*(n-1)))}
// "2026-02-28" + 2 ans ; le 29 février devient le 28
function plusAns(s,n){if(!s)return '';const[a,m,j]=s.split('-').map(Number),f=new Date(Date.UTC(a+n,m,0)).getUTCDate();return [a+n,String(m).padStart(2,'0'),String(Math.min(j,f)).padStart(2,'0')].join('-')}
// Blocs du plan : chaque bloc contient chaque objet une fois. On essaie des blocs sur toute la largeur, l'un sous l'autre,
// puis des bandes côte à côte (blocs de 2 parcelles de large sur 10 de long, par exemple).
function blocs(plan,objets,voulu){
  const n=objets.length,H=plan.length,W=Math.max(0,...plan.map(l=>l.c.length)),val=(r,c)=>plan[r]?.c[c]||0;
  const L=[...new Set(plan.map(l=>l.b).filter(Boolean))];
  // suite = rangées de cases dans l'ordre de lecture ; une rangée partagée se lit de gauche à droite ou l'inverse
  function essai(suite){
    const G=plan.map(()=>Array(W).fill(-1));
    const remplir=(k0,b,vus)=>{
      if(k0===suite.length)return vus.size===0||vus.size===n?b+(vus.size?1:0):0;
      for(const dir of [1,-1]){let k=b,v=new Set(vus),ok=true;const ix=suite[k0].filter(([r,c])=>val(r,c));if(dir<0)ix.reverse();
        for(const[r,c]of ix){const o=val(r,c);if(v.size===n){k++;v=new Set()}if(v.has(o)||!objets.includes(o)){ok=false;break}v.add(o);G[r][c]=k}
        if(ok){const f=remplir(k0+1,k,v);if(f)return f}}
      return 0};
    const nb=remplir(0,0,new Set());return nb&&{G,nb};
  }
  // tous les découpages valables ; sans choix de l'utilisateur, celui qui coupe le moins de suites de numéros (5-6, 6-7…)
  const T=[];
  for(let w=W;n&&w>=1;w--){const S=[];
    for(let d=0;d<W;d+=w)for(let r=0;r<H;r++)S.push(Array.from({length:Math.min(w,W-d)},(_,i)=>[r,d+i]));
    const x=essai(S);if(!x)continue;let bord=0,coupe=0;
    for(let r=0;r<H;r++)for(let c=0;c<W;c++)for(const[a,b]of[[r+1,c],[r,c+1]])if(val(r,c)&&val(a,b)&&x.G[r][c]!==x.G[a][b]){bord++;if(Math.abs(val(r,c)-val(a,b))===1)coupe++}
    x.w=w;x.note=bord?coupe/bord:0;const cl=JSON.stringify(x.G);if(!T.some(y=>JSON.stringify(y.G)===cl))T.push(x)}
  const R=T.find(x=>x.w===voulu)||[...T].sort((a,b)=>a.note-b.note||b.w-a.w)[0];
  if(!R)return{g:plan.map(l=>l.c.map(v=>v?L.indexOf(l.b):-1)),noms:L,choix:[]}; // disposition non reconnue : les lettres du fichier, ligne par ligne
  // parcelle vide entourée d'autres parcelles : elle fait partie du bloc qui l'englobe
  const G=R.G,boite=Array.from({length:R.nb},(_,b)=>{const P=[];G.forEach((l,r)=>l.forEach((x,c)=>x===b&&P.push([r,c])));const a=P.map(p=>p[0]),z=P.map(p=>p[1]);return[Math.min(...a),Math.max(...a),Math.min(...z),Math.max(...z)]});
  const vide=[];
  for(let r=0;r<H;r++)for(let c=0;c<W;c++)if(!val(r,c)&&(val(r,c-1)&&val(r,c+1)||val(r-1,c)&&val(r+1,c)))vide.push([r,c]);
  // rectangle qui ne contient qu'un seul bloc : ses trous sont des parcelles vides, même dans un coin (une ou deux au plus)
  boite.forEach((x,b)=>{if((x[1]-x[0]+1)*(x[3]-x[2]+1)-n>2)return;for(let pur=1,t=0;t<2;t++)for(let r=x[0];r<=x[1];r++)for(let c=x[2];c<=x[3];c++){if(!t){if(G[r][c]>=0&&G[r][c]!==b)pur=0}else if(pur&&G[r][c]<0)vide.push([r,c])}});
  for(const[r,c]of vide){const B=boite.map((x,b)=>r>=x[0]&&r<=x[1]&&c>=x[2]&&c<=x[3]?b:-1).filter(b=>b>=0);if(B.length===1)G[r][c]=B[0]}
  return{w:R.w,choix:T.map(x=>x.w),g:G,noms:L.length===R.nb?L:Array.from({length:R.nb},(_,i)=>String(R.w===W&&plan.some(l=>l.bas)?R.nb-i:i+1))};
}
return {blocs,plusAns,partager,trouverCode,txt,cle,num,r3,dose,passages,quantite,compatible,lireEssai,lireFiche,registre};
})();
// Téléphone ou tablette. Une tablette Android demande souvent la « version ordinateur » et se présente alors comme un PC Linux :
// on la reconnaît à son écran tactile. Un PC Windows à écran tactile reste un ordinateur.
const MOBILE=typeof window!=='undefined'&&(/Android|iPhone|iPad|Mobi/i.test(navigator.userAgent)||navigator.userAgentData?.platform==='Android'||navigator.maxTouchPoints>0&&/^Linux/.test(navigator.platform||'')||navigator.maxTouchPoints>1&&/^Mac/.test(navigator.platform||''));
if(typeof module!=='undefined')module.exports=CALC;
