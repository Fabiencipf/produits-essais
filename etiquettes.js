// Étiquettes « Produit expérimental » du CIPF, sur planches A4 de 4, 6 ou 8
const ETIQ=(()=>{
// Planches courantes, en mm : papier W × H, bords non collants (ha, ba, ga, dr), c × r étiquettes, espaces ex et ey
const PL={4:{W:210,H:297,ha:9.5,ba:9.5,ga:4.65,dr:4.65,c:2,r:2,ex:2.4,ey:0},6:{W:210,H:297,ha:8.85,ba:8.85,ga:4.65,dr:4.65,c:2,r:3,ex:2.4,ey:0},8:{W:210,H:297,ha:13.1,ba:13.1,ga:4.65,dr:4.65,c:2,r:4,ex:2.4,ey:0}};
// ajoute la taille d'une étiquette (l × h), le coin de la première (x, y), les pas (px, py) et les lettres en points
function forme(F){const l=(F.W-F.ga-F.dr-(F.c-1)*F.ex)/F.c,h=(F.H-F.ha-F.ba-(F.r-1)*F.ey)/F.r,s=Math.max(4.7,Math.min(16,8*Math.min(l/99.1,h<100?.65+.35*h/139:h/139)));
  return{...F,l,h,x:F.ga,y:F.ha,px:l+F.ex,py:h+F.ey,s,n:s*1.47,g:s*1.07,t:s*1.13,pic:s*1.55}}
const ADR='CIPF asbl, Chemin du Cyclotron, 2 bte L7.05.11, 1348 Louvain-la-Neuve';
const net=s=>String(s??'').replace(/[\u202f\u00a0]/g,' ').replace(/[’‘]/g,"'").replace(/[“”]/g,'"').replace(/[–—]/g,'-').replace(/œ/g,'oe').replace(/≤/g,'<=').replace(/≥/g,'>=').replace(/\s+/g,' ');
const MM=.3528,IL=1.16; // point en mm, interligne
// texte de styles mêlés, coupé à la largeur : [[texte, gras, taille]…] ; '\n' force un retour. Rend les lignes.
function lignes(d,S,l,s0){
  const L=[];let c={M:[],w:0,t:0};const neuf=()=>{L.push(c);c={M:[],w:0,t:0}};
  const large=(t,g,s)=>{d.setFont('helvetica',g?'bold':'italic');d.setFontSize(s);return d.getTextWidth(t)};
  for(const[t,g,s=s0]of S){if(t==='\n'){neuf();continue}
    for(let m of net(t).split(/(?<= )(?!:)|(?<=\/)(?=[A-Za-z]{4})/)){let w=large(m,g,s);
      if(c.w+large(m.trimEnd(),g,s)>l&&c.w)neuf();
      // un mot plus long que la colonne est coupé
      while(w>l){let k=m.length;while(k>1&&large(m.slice(0,k),g,s)>l)k--;c.M.push([m.slice(0,k),g,s,0]);c.t=Math.max(c.t,s);neuf();m=m.slice(k);w=large(m,g,s)}
      c.M.push([m,g,s,c.w]);c.w+=w;c.t=Math.max(c.t,s)}}
  if(c.M.length)L.push(c);return L}
const haut=(L,s0)=>L.reduce((a,l)=>a+(l.t||s0)*MM*IL,0);
function ecrire(d,L,x,y,s0){for(const l of L){y+=(l.t||s0)*MM*IL;for(const[t,g,s,dx]of l.M){d.setFont('helvetica',g?'bold':'italic');d.setFontSize(s);d.text(t,x+dx,y-(l.t||s0)*MM*.22)}}}
// une étiquette ; f réduit les lettres ; sans « pose », mesure seulement et rend la hauteur
function etiquette(d,P,p,f,pose){
  const s=P.s*f,n=P.n*f,g=P.g*f,mx=4,my=3.2,ec=4,l1=(P.l-2*mx-ec)*.5,l2=l1,x1=mx,x2=mx+l1+ec,gap=.9*f*(P.s/7);
  const R=(a,b)=>[lignes(d,a,l1,s),lignes(d,b||[],l2,s)];
  const T=lignes(d,[['PRODUIT EXPERIMENTAL - EXPERIMENTEEL PRODUCT',1,P.t*f]],P.l-2*mx,P.t*f);
  const H=[R([['Code CIPF : ',0],[p.code,1]],[[p.dateLab+' : ',0],[p.date,1]]),
    R([['Naam formulering/nom formulation : ',0],['\n'],[p.nom,1,n]],[['Werkzame stof(fen) en concentratie(s)/Substance(s) active(s) et concentration(s) : ',0],['\n'],[p.matiere,1]]),
    R([["Aard en werkingswijze/nature et mode d'action : ",0],[p.nature,1]],[["Machtigingsnummer/n° d'autorisation : ",0],[p.agreation,1]]),
    R([['Formuleringstype/type de formulation : ',0],[p.formulation,1]],[['Quantité : ',0],[p.quantite,1]]),
    R([['N° Lot : ',0],[p.lot,1]],[['Bestemming oogst/destination récolte : ',0],[p.recolte,1]]),
    R([['Teelt/culture : ',0],[p.culture,1]])];
  const G=["Produit destiné à un usage expérimental dont la spécification","est incomplète. À manipuler avec une extrême prudence","Product bestemd voor experimenteel gebruik,","niet volledig gekarakteriseerd, hanteren met uiterste zorg"];
  const nb=p.tox.length,parL=Math.max(1,Math.min(nb,nb>4?3:nb)),pic=nb?Math.min(P.pic*Math.min(1,f*1.05),(l1-(parL-1))/parL):0,hp=nb?Math.ceil(nb/parL)*(pic+.6):0;
  const D=lignes(d,[['Gevaarsymbool/symbole de danger :',0]],l1,s),W=lignes(d,[['Waarschuwingszinnen of veiligheidsaanbevelingen/phrases de risque ou conseils de prudence : ',0],['\n'],[p.risque,1]],l1,s);
  const A=lignes(d,[["Naam en adres van de houder van de machtiging/nom et adresse du détenteur de l'autorisation : ",0],[ADR,1]],l2,s),
    B=lignes(d,[["Naam en het adres van de persoon verantwoordelijk voor de eindverpakking en eindetikettering/le nom et l'adresse de la personne responsable de l'emballage et de l'étiquetage finals : ",0],[p.firme,1]],l2,s);
  const hG=G.length*g*MM*IL,hR=H.map(([a,b])=>Math.max(haut(a,s),haut(b,s))),b1=haut(D,s)+hp+gap+haut(W,s),b2=haut(A,s)+gap+haut(B,s);
  const tot=2*my+haut(T,s)+hR.reduce((a,x)=>a+x,0)+hG+Math.max(b1,b2)+gap*(H.length+4);
  if(!pose)return tot;
  // la place qui reste est répartie entre les lignes, sans trop les écarter
  const e=gap+Math.max(0,Math.min(2.6,(P.h-tot)/(H.length+4))),[X,Y]=pose;let y=Y+my;d.setTextColor('#000000');
  ecrire(d,T.map(l=>({...l,M:l.M.map(m=>[m[0],m[1],m[2],m[3]+(P.l-2*mx-l.w)/2])})),X+mx,y,s);y+=haut(T,s)+e;
  H.forEach(([a,b],i)=>{ecrire(d,a,X+x1,y,s);ecrire(d,b,X+x2,y,s);y+=hR[i]+e});
  y+=e/2;d.setFont('helvetica','bold');d.setFontSize(g);G.forEach((t,i)=>d.text(t,X+P.l/2,y+(i+1)*g*MM*IL-g*MM*.25,{align:'center'}));y+=hG+e*1.5;
  ecrire(d,D,X+x1,y,s);let z=y+haut(D,s)+.3;p.tox.forEach((k,i)=>window.IMG?.[k]&&d.addImage(IMG[k],'PNG',X+x1+(i%parL)*(pic+1),z+Math.floor(i/parL)*(pic+.6),pic,pic,k));z+=hp+gap;ecrire(d,W,X+x1,z,s);
  ecrire(d,A,X+x2,y,s);ecrire(d,B,X+x2,y+haut(A,s)+gap+(e-gap)/2,s);
  return tot}
const MINI=4.6; // lettres jamais plus petites, en points
function taille(d,P,p){let f=1;while(etiquette(d,P,p,f)>P.h&&P.s*f>MINI)f*=.97;return{f,ok:etiquette(d,P,p,f)<=P.h+.5}}
// L = [place, étiquette]… (place 0 = en haut à gauche, puis à droite) ; dx, dy = réglage de l'imprimante
function planche(L,P,dx=0,dy=0){
  const d=new window.jspdf.jsPDF({format:[P.W,P.H],orientation:P.W>P.H?'landscape':'portrait'}),trop=[];
  for(const[i,p]of L){const{f,ok}=taille(d,P,p);if(!ok)trop.push(p.code);etiquette(d,P,p,f,[P.x+(i%P.c)*P.px+dx,P.y+Math.floor(i/P.c)*P.py+dy])}
  return{d,trop}}
// un produit ordinaire tient-il sur cette étiquette ?
const tient=P=>!window.jspdf||taille(new window.jspdf.jsPDF({format:'a4'}),P,{code:'CIPF-2026-00',nom:'Produit',dateLab:'Date',date:'01/01/2026',matiere:'mesotrione 30 g/l + pyridate 95 g/l',nature:'Herbicide',formulation:'OD',agreation:'G17/14',lot:'S359',quantite:'1 l',culture:'Maïs',recolte:'4',risque:'H315, H317, H318, H411',firme:'Belchim Crop Protection',tox:['GHS05','GHS07','GHS09']}).ok;
return{planche,PL,forme,tient}
})();
