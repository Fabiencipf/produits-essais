// Export Excel dans la mise en page des formulaires EN002 et EN003
const EXCEL=(()=>{
const TNR=(size=12,bold=false,color)=>({name:'Times New Roman',size,bold,...(color?{color:{argb:color}}:{})});
const AR=(size=10,bold=false)=>({name:'Arial',size,bold});
const th={style:'thin'},cadre={left:th,right:th,top:th,bottom:th};
const gris={type:'pattern',pattern:'solid',fgColor:{argb:'FFC0C0C0'}};
const mid={horizontal:'center',vertical:'middle',wrapText:true};
const jour=s=>{const[a,m,j]=s.split('-').map(Number);return new Date(Date.UTC(a,m-1,j))};
const ROUGE='FFC00000',PAR=28,PARC=12;
const PICTO=k=>/^GHS0[1-9]$/.test(k)&&window.IMG?.[k];

function fiche(wb,p,reg,img){
  const pages=Math.max(1,Math.ceil(reg.length/PAR)),base=p.code.replace(/^CIPF-/,'');
  for(let pg=0;pg<pages;pg++){
    const ws=wb.addWorksheet(pg?base+' p'+(pg+1):base,{pageSetup:{paperSize:9,orientation:'portrait',fitToPage:true,fitToWidth:1,fitToHeight:1,margins:{left:.12,right:.04,top:.67,bottom:.04,header:.16,footer:.3}},
      headerFooter:{oddHeader:'&CIndice version : a&RPage '+(pg+1)+' sur '+pages}});
    [13,23.4,7.1,17.6,17.9,16,11.7,22.6].forEach((w,i)=>ws.getColumn(i+1).width=w);
    [18.75,19.5,19.5,19.5,19.5,19.5,19.5,23.25,23.25,23.25,23.25,23.25,16.5,48.75].forEach((h,i)=>ws.getRow(i+1).height=h);
    const set=(a,v,al)=>{const c=ws.getCell(a);c.value=v;c.font=TNR();c.alignment={vertical:'middle',...al};return c};
    ws.mergeCells('A1:H1');
    const t=set('A1','CIPF/EN003 feuille classeur de stockage',{horizontal:'center'});t.font=TNR(14,true);t.border=cadre;
    set('A2','N° Page :');set('B2',pg+1,{horizontal:'left'});set('F2','N° Lot : ');set('G2',p.lot||'',{horizontal:'left'});
    ws.mergeCells('A3:C3');set('A3','Code de réception : '+p.code);set('F3',"N° I/U  ou d'agréation : "+(p.agreation||''));
    set('A4','Produits : '+p.nom);set('F4','Nature : '+(p.nature||''));
    set('A5','Matière active: (Nom et concentation) : '+(p.matiere||''));
    const tox=p.tox||[],sans=tox.filter(x=>!PICTO(x));
    set('A6','Formulation : '+(p.formulation||''));set('F6','Toxicité : '+sans.join(', '));
    set('A7','Usage sur culture : '+(p.usage||''));set('A8',"Mode d'action : "+(p.mode||''));set('A9',"Doses d'emploi : "+(p.doses||''));
    set('A10','Délais : '+(p.delais||''));set('A11','Recommandation : '+(p.recommandation||''));
    set('A12',"Date de destruction ou d'élimination :");
    const fin=p.elim||CALC.plusAns(p.date,2),c12=set('D12',!fin?'':pg||p.elim?jour(fin):{formula:'EDATE(A15,24)',result:jour(fin)},{horizontal:'left'});c12.numFmt='dd/mm/yyyy';
    set('A13','N° bac :');set('B13',p.bac||'',{horizontal:'center'});
    ws.mergeCells('D13:H13');const u=set('D13',"En cas d'utilisation",{horizontal:'center'});u.font=TNR(14,true);u.fill=gris;u.border=cadre;
    ['Date','Nom de la personne impliquée','A, U, E','Vol. ou masse initial. ('+p.unite+')','Vol. ou masse utilisé ('+p.unite+')','Vol. ou masse final. ('+p.unite+')','Nbr objets traités',"N° de l'essai"].forEach((v,i)=>{
      const c=ws.getCell(14,i+1);c.value=v;c.font=TNR(13,true,i===2?ROUGE:undefined);c.fill=gris;c.border=cadre;c.alignment=mid});
    for(let k=0;k<PAR;k++){
      const n=15+k,r=reg[pg*PAR+k];ws.getRow(n).height=24.95;
      for(let c=1;c<=8;c++){const x=ws.getCell(n,c);x.font=TNR();x.border=cadre;x.alignment=mid}
      if(!r)continue;
      const f=(c,v,nf)=>{const x=ws.getCell(n,c);x.value=v;if(nf)x.numFmt=nf};
      if(r.date)f(1,jour(r.date),'dd/mm/yyyy');f(2,r.nom||'');f(3,r.type);
      // quantité de départ inconnue : on n'écrit que l'utilisé
      if(!Number.isFinite(r.ini)){if(k||pg)f(5,r.qty,'0.###');if(r.nbObj)f(7,r.nbObj);f(8,r.essai||'');continue}
      if(pg===0&&k===0){f(4,r.ini,'0.###');f(6,{formula:'D15',result:r.fin},'0.###');continue}
      f(4,k?{formula:'F'+(n-1),result:r.ini}:r.ini,'0.###');f(5,r.qty,'0.###');
      f(6,{formula:'D'+n+(r.type==='A'?'+':'-')+'E'+n,result:r.fin},'0.###');
      if(r.nbObj)f(7,r.nbObj);f(8,r.essai||'');
    }
    [['A43','A',' = arrivée'],['D43','U',' = utilisation'],['F43','E',' = élimination']].forEach(([a,l,s])=>{
      ws.getCell(a).value={richText:[{font:TNR(12,false,ROUGE),text:l},{font:TNR(),text:s}]}});
    if(img){
      ws.addImage(img.logo,{tl:{col:3.7,row:1.1},ext:{width:125,height:69}});
      // jusqu'à 3 logos en grand, sinon deux rangées de 5 ; décalage en pixels depuis le bord de la colonne F
      const T=tox.filter(x=>PICTO(x)).sort(),gr=T.length<=3,cote=gr?78:54,LC=[117,87,163];
      T.forEach((k,i)=>{let px=gr?94+i*93:76+(i%5)*57,c=0;while(c<2&&px>=LC[c]){px-=LC[c];c++}
        ws.addImage(img[k],{tl:{nativeCol:5+c,nativeColOff:px*9525,nativeRow:gr||i<5?5:7,nativeRowOff:gr||i<5?20000:190000},ext:{width:cote,height:cote}})});
    }
    ws.pageSetup.printArea='A1:H43';
  }
}
function cahier(wb,annee,L,img){
  const pages=Math.max(1,Math.ceil(L.length/PARC));
  for(let pg=0;pg<pages;pg++){
    const ws=wb.addWorksheet('Cahier de réception'+(pg?' p'+(pg+1):''),{pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:1,margins:{left:.2,right:.2,top:.67,bottom:.24,header:.16,footer:.2}},
      headerFooter:{oddHeader:'&CIndice version : a&RPage '+(pg+1)+' sur '+pages}});
    [2,14.6,14.7,17.6,19.1,10.7,9.3,20,6,6.3,11.6,11.6,11.6].forEach((w,i)=>ws.getColumn(i+1).width=w);
    [40.5,12.75,15.75,14.25,13.5,74.25].forEach((h,i)=>ws.getRow(i+1).height=h);
    const set=(a,v,f,al,b)=>{const c=ws.getCell(a);c.value=v;c.font=f;c.alignment=al||{};if(b)c.border=cadre;return c};
    ws.mergeCells('C1:K1');ws.mergeCells('L1:M1');ws.mergeCells('B2:K3');ws.mergeCells('L2:M3');ws.mergeCells('F6:G6');
    ws.getCell('B1').border=cadre;
    set('C1',"FORMULAIRE D'ENREGISTREMENTS ",AR(20,true),mid,1);
    set('B2','CIPF EN002 Cahier de réception',TNR(18),mid,1).fill=gris;
    set('L1','Année: '+annee,AR(12,true),{vertical:'bottom'},1);set('L2','Page: '+(pg+1),AR(12,true),{vertical:'bottom'},1);
    const H=[['B','Date de réception '],['C','Nom de la personne '],['D','Code de réception : CIPF/xxxx-yy'],['E','Nom du produit'],['F','Firme'],['H','Volume du bidon (l.) ou masse de produits solides (g)'],['I',"Fiche d'autorisation"],['J','Fiche de sécurité'],['K','Signature'],['L','Date de sortie'],['M','Initiales et signature ']];
    for(const[c,v]of H)set(c+6,v,TNR(c>'K'?10:11,true),c==='I'||c==='J'?{...mid,textRotation:-90}:mid,1);
    for(let k=0;k<PARC;k++){
      const n=7+k,p=L[pg*PARC+k];ws.getRow(n).height=30;ws.mergeCells('F'+n+':G'+n);
      const v=p?[p.date?jour(p.date):'',p.nomRecep,p.code,p.nom,p.firme||'',p.vol==null?'':p.unite==='ml'?p.vol/1000:p.vol,p.autorisation?'OK':'',p.securite?'OK':'','',(p.dateSortie||p.date)?jour(p.dateSortie||p.date):'','']:Array(11).fill(null);
      H.forEach(([c],i)=>{const x=set(c+n,v[i]===''?null:v[i],AR(),mid,1);
        if(v[i] instanceof Date)x.numFmt='dd/mm/yyyy';
        if(c==='H'&&p)x.numFmt=p.unite==='ml'?'0.### "l"':'0.### "g"'});
    }
    ['Code de réception : CIPF/xxxx-yy: où xxxx = année et yy = numéro à 2 digits incrémentés','Fiche de sécurité : OK si présente',"Fiche d'autorisation : OK si présente"].forEach((s,i)=>set('B'+(19+i),s,AR()));
    if(img)ws.addImage(img.logo,{tl:{col:1.15,row:.1},ext:{width:84,height:46}});
    ws.pageSetup.printArea='B1:M21';
  }
}
function nouveau(){const wb=new ExcelJS.Workbook();const img={};
  if(window.IMG)for(const k in IMG)img[k]=wb.addImage({base64:IMG[k],extension:'png'});
  return{wb,img}}
// Listing simple : titre, colonnes [nom, largeur], lignes ({d:'2026-12-28'} = date)
function liste(titre,cols,L){
  const{wb}=nouveau(),ws=wb.addWorksheet(titre.replace(/^(Synthèse|Relevé) des dates/,'Dates').replace(/ au \d.*$/,'').replace(/[\\/?*[\]:]/g,'-').slice(0,31),{views:[{state:'frozen',ySplit:3}],pageSetup:{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'3:3'}});
  ws.getCell('A1').value=titre;ws.getCell('A1').font=TNR(16,true);
  cols.forEach(([n,w],i)=>{ws.getColumn(i+1).width=w;const c=ws.getCell(3,i+1);c.value=n;c.font=TNR(12,true);c.fill=gris;c.border=cadre;c.alignment=mid});
  L.forEach((l,k)=>l.forEach((v,i)=>{const c=ws.getCell(4+k,i+1);if(v&&v.d){c.value=jour(v.d);c.numFmt='dd/mm/yyyy'}else if(v!=='')c.value=v;c.font=TNR(11);c.border=cadre;c.alignment={vertical:'middle',horizontal:typeof v==='number'?'right':'left',wrapText:true}}));
  if(L.length)ws.autoFilter={from:{row:3,column:1},to:{row:3+L.length,column:cols.length}};
  return wb.xlsx.writeBuffer();
}
// Formulaire EN048 : le modèle du CIPF est rempli tel quel ; une feuille par tranche de 22 lignes, pour rester lisible à l’impression
const NOTP=22;
async function notification(n,L){
  const pages=Math.max(1,Math.ceil(L.length/NOTP)),wb=new ExcelJS.Workbook(),oct=Uint8Array.from(atob(window.EN048),c=>c.charCodeAt(0));
  await wb.xlsx.load(oct.buffer);const m=wb.worksheets[0],modele=pages>1?structuredClone(m.model):null;
  for(let pg=1;pg<pages;pg++){const x=wb.addWorksheet('p'+(pg+1));x.model={...structuredClone(modele),id:x.id,name:'notification non-GEP p'+(pg+1),mergeCells:undefined};for(const g of modele.merges||[])try{x.mergeCells(g)}catch{}}
  wb.worksheets.forEach((ws,pg)=>{
    Object.assign(ws.pageSetup,{paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:1,scale:undefined,printArea:'A1:Q50'});
    ws.headerFooter={oddHeader:'&CIndice version : a&RPage '+(pg+1)+' sur '+pages};
    // les cases du modèle partagent leur style : on le copie avant de le changer
    const set=(a,v,o={})=>{const c=ws.getCell(a);c.style=JSON.parse(JSON.stringify(c.style||{}));c.font=AR();c.value=v===''||v==null?null:v;c.alignment={...c.alignment,vertical:'middle',wrapText:true,...o.al};c.numFmt=o.nf||'General';return c};
    [['G4',n.nom],['G5',n.adresse],['G8',n.contact],['G9',n.mail],['G10',n.tel],['G11',n.resp],['B48',n.lieu],['H48',n.date?jour(n.date):'']].forEach(([a,v])=>set(a,v,{al:{horizontal:'left'},...(a==='H48'?{nf:'dd/mm/yyyy'}:{})}));
    L.slice(pg*NOTP,pg*NOTP+NOTP).forEach((l,k)=>{const r=15+k,mil={al:{horizontal:'center'}};
      set('A'+r,l.essai);set('C'+r,l.type);set('D'+r,l.nom);set('E'+r,l.matiere);set('H'+r,l.culture);set('I'+r,l.debut?jour(l.debut):'',{nf:'dd/mm/yyyy',...mil});set('J'+r,l.iu,mil);set('K'+r,l.lieu);
      set('N'+r,l.q,{nf:'0.0#### "'+l.u+'"',...mil});set('Q'+r,l.nb,mil);
      // hauteur selon le texte le plus long, pour que rien ne soit coupé
      const li=(t,w)=>String(t||'').split(/\s+/).reduce(([n,x],m)=>x&&x+1+m.length>w?[n+Math.ceil(m.length/w),m.length%w]:[n+(x?0:Math.ceil(m.length/w)-1),x+(x?1:0)+m.length],[1,0])[0];
      ws.getRow(r).height=Math.max(1,li(l.essai,19),li(l.type,12),li(l.nom,10),li(l.matiere,30),li(l.culture,19),li(l.iu,10),li(l.lieu,28))*13+3})});
  return wb.xlsx.writeBuffer();
}
return{notification,
  liste,
  classeur(L){const{wb,img}=nouveau();L.forEach(x=>fiche(wb,x.p,x.reg,img));return wb.xlsx.writeBuffer()},
  cahier(a,L){const{wb,img}=nouveau();cahier(wb,a,L,img);return wb.xlsx.writeBuffer()}
};
})();
