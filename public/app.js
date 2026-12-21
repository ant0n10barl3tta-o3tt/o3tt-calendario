const $=id=>document.getElementById(id), read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, store=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const groups={categories:['MC','CU','ES','RA','YA','YB','JU','U23','Da verificare'],region:['Abruzzo','Basilicata','Calabria','Campania','Emilia-Romagna','Friuli-Venezia Giulia','Lazio','Liguria','Lombardia','Marche','Molise','Piemonte','Puglia','Sardegna','Sicilia','Toscana','Trentino-Alto Adige','Umbria','Valle d’Aosta','Veneto','Da verificare'],discipline:['Triathlon','Duathlon','Aquathlon','Altro','Da verificare'],types:['Promozionale','Campionato Italiano','Campionato Regionale','Interregionale macroarea Puglia','Coppa Italia','Trofeo Sviluppo','Trofeo CONI','Circuito U23','Gare giovanili territoriali','Agonistica','Da verificare'],month:Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('it',{month:'long'}).format(new Date(2027,i,1))),registration:['Aperte','In scadenza','Chiuse','Da definire'],formula:['Individuale','Staffetta','Mixed relay','Da verificare'],status:['Confermata','Modificata','Annullata','Da verificare']};
const names={categories:'Categorie (MC, CU, ES, RA, YA, YB, JU, U23)',region:'Regioni',discipline:'Disciplina',types:'Tipologia / circuito',month:'Mese',registration:'Iscrizioni',formula:'Formula',status:'Stato gara'};let data=read('dataset',{events:[]}), filters=read('filters',{}), profiles=read('profiles',{}), favorites=read('favorites',[]),mode='all';const now=new Date(), season=now.getMonth()===11?now.getFullYear()+1:now.getFullYear();let year=read('yearV4',season), future=read('futureV4',true); const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date());
function el(tag,text,parent){let n=document.createElement(tag);if(text!=null)n.textContent=text;if(parent)parent.append(n);return n}function days(s){return Math.ceil((new Date(s.length===10?s+'T23:59:59':s)-new Date())/86400000)}function reg(e){if(!e.deadline)return 'Da definire';if(days(e.deadline)<=0&&new Date(e.deadline+(e.deadline.length===10?'T23:59:59':''))<new Date())return 'Chiuse';if(e.registrationOpen===false)return 'Da definire';return days(e.deadline)<=7?'In scadenza':e.registrationOpen===true?'Aperte':'Da definire'}
function drawFilters(){ $('filters').replaceChildren();for(const [k,values] of Object.entries(groups)){let f=el('fieldset',null,$('filters'));el('legend',names[k],f);let controls=el('div',null,f);for(const [label,all] of [['Tutte',true],['Nessuna',false]]){let b=el('button',label,controls);b.type='button';b.onclick=()=>{filters[k]=all?[...values]:[];store('filters',filters);drawFilters();render()}};for(const v of values){let l=el('label',null,f),c=el('input',null,l);c.type='checkbox';c.checked=(filters[k]||[]).includes(v);l.append(document.createTextNode(v));c.onchange=()=>{filters[k]=Array.from(f.querySelectorAll('input:checked')).map(x=>x.parentNode.textContent);store('filters',filters);render()}}}}
function values(e,k){if(k==='month')return [groups.month[Number(e.date.slice(5,7))-1]];if(k==='registration')return [reg(e)];let v=e[k];if(k==='types' && e.sourceFlags?.giovanile===true && !e.missingFromSource && (v||[]).every(t=>['Da verificare','Promozionale','Campionato Regionale','Interregionale macroarea Puglia','Agonistica'].includes(t)))v=[...(v||[]),'Gare giovanili territoriali'];return Array.isArray(v)&&v.length?v:v?[v]:['Da verificare']}
const unique=xs=>[...new Set(xs.filter(Boolean))];
const eventKey=e=>e.eventId&&e.eventId!=='undefined'&&e.eventId!=='null'?'event:'+e.eventId:'race:'+e.id;
const distinct=xs=>[...new Map(xs.map(e=>[String(e.id),e])).values()];
const categoryLabels={MC:'Minicuccioli',CU:'Cuccioli',ES:'Esordienti',RA:'Ragazzi',YA:'Youth A',YB:'Youth B',JU:'Junior',U23:'Under 23'};
const prettyCats=cs=>cs.map(c=>categoryLabels[c]?c+' – '+categoryLabels[c]:c).join(', ');
const itDate=s=>s?s.slice(0,10).split('-').reverse().join('/'):'Da definire';
function deadlineLabel(e){
 if(!e.deadline)return 'Da definire';
 let raw=String(e.deadlineOriginal||'');
 let t=raw.match(/(?:T|\s)(\d{2}:\d{2})/);
 if(t&&/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)&&!Number.isNaN(Date.parse(raw)))return new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'}).format(new Date(raw));
 return itDate(e.deadline)+(t?' ore '+t[1]:'');
}
function linkTo(parent,label,url){
 try{let u=new URL(url);if(u.protocol!=='https:'||!/(^|\.)(fitri|myfitri)\.it$/.test(u.hostname))return;let a=el('a',label,parent);a.href=u.href;a.target='_blank';a.rel='noopener'}catch{}
}
function deadlineDays(e){
 if(!e.deadline)return null;
 return Math.round((Date.parse(e.deadline+'T00:00:00Z')-Date.parse(today()+'T00:00:00Z'))/86400000);
}
function deadlineLine(e){
 let d=deadlineDays(e), txt=deadlineLabel(e);
 if(d!==null&&d>=0&&d<=15)txt+=' · '+(d===0?'scade oggi':d===1?'scade domani':'tra '+d+' giorni');
 return txt;
}
let includeUnknown=read('includeUnknownV41',false);
const expanded=new Set();
function render(){
 let list=$('list');list.replaceChildren();
 let events=distinct(data.events).filter(e=>e.date?.startsWith(String(year))&&(!future||e.date>=today())&&Object.entries(filters).every(([k,v])=>!v.length||values(e,k).some(x=>v.includes(x))||(k==='categories'&&includeUnknown&&values(e,k).includes('Da verificare')))&&(mode!=='fav'||favorites.includes(e.id))&&(mode!=='due'||e.deadline&&deadlineDays(e)>=0&&e.status!=='Annullata'&&!e.missingFromSource));
 let grouped=new Map();
 for(const e of events){let k=eventKey(e);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(e)}
 let dateKey=e=>mode==='due'?e.deadline:e.date;
 let rows=[...grouped].map(([key,races])=>({key,races:races.sort((a,b)=>dateKey(a).localeCompare(dateKey(b))),sortDate:races.map(dateKey).sort()[0]})).sort((a,b)=>a.sortDate.localeCompare(b.sortDate));
 $('count').textContent=rows.length+(rows.length===1?' manifestazione visualizzata':' manifestazioni visualizzate');
 if(!rows.length)el('p',data.events.length?'Nessuna manifestazione corrisponde ai filtri.':'Nessun dato ufficiale acquisito. Consulta la fonte o importa il calendario.',list);
 let last='';
 for(const {key,races,sortDate} of rows){
  let month=sortDate.slice(0,7);if(month!==last){el('h2',new Intl.DateTimeFormat('it',{month:'long',year:'numeric'}).format(new Date(month+'-15T12:00:00')),list);last=month}
  let a=el('article',null,list), e=races[0];
  const dates=unique(races.flatMap(r=>[r.date,r.endDate])).sort();
  el('small',itDate(dates[0])+(dates.length>1?' – '+itDate(dates.at(-1)):''),a);
  el('h3',e.eventTitle||e.title,a);el('div',unique(races.map(r=>[r.place,r.region].filter(Boolean).join(' · '))).join(' / ')||'Luogo da verificare',a);
  el('p',unique(races.flatMap(r=>[...values(r,'discipline'),...values(r,'types')])).join(' · '),a);
  let cats=unique(races.flatMap(r=>values(r,'categories')));
  el('div','Categorie: '+prettyCats(cats),a);
  if(races.some(r=>r.circuitCategoryScope))el('small','Il regolamento del circuito indica le categorie generali; verificare quelle della singola prova.',a);
  let ds=unique(races.map(deadlineLine));el('p','Iscrizioni: '+ds.join(' / '),a).className=races.some(r=>deadlineDays(r)!==null&&deadlineDays(r)>=0&&deadlineDays(r)<=7&&r.status!=='Annullata')?'warn':'';
  if(races.some(r=>r.circuitOnly))el('p','Prevista nel regolamento FITri; associazione myFITri e svolgimento da verificare.',a).className='warn';
  if(races.some(r=>r.missingFromSource))el('p','Uno o più record non presenti nell’ultima acquisizione: verificare.',a).className='warn';
  if(races.some(r=>r.status==='Annullata'))el('p',races.every(r=>r.status==='Annullata')?'MANIFESTAZIONE ANNULLATA':'Una competizione risulta annullata: verifica il dettaglio.',a).className='warn';
  let row=el('div',null,a);row.className='row';
  let ids=races.map(r=>r.id), allFav=ids.every(id=>favorites.includes(id));let fav=el('button',allFav?'★ Preferita':'☆ Preferita',row);fav.onclick=()=>{favorites=allFav?favorites.filter(id=>!ids.includes(id)):unique([...favorites,...ids]);store('favorites',favorites);render()};
  linkTo(row,'Fonte FITri','https://www.myfitri.it/calendario');
  for(const url of unique(races.map(r=>r.technicalGuide)))linkTo(row,'Guida tecnica',url);
  for(const url of unique(races.map(r=>r.circuitSource)))linkTo(row,'Regolamento circuito',url);
  let det=el('details',null,a);det.open=expanded.has(key);det.ontoggle=()=>{if(det.open)expanded.add(key);else expanded.delete(key)};el('summary','Dettaglio competizioni',det);
  for(const r of races){
    let box=el('div',null,det);box.className='competition';el('strong',r.title,box);el('div',itDate(r.date)+' · '+prettyCats(values(r,'categories')),box);el('small','Iscrizioni: '+deadlineLine(r)+' · '+(r.status||'Da verificare'),box);
    if(!r.circuitOnly)el('small',' · ID gara '+r.id,box);
    if(r.deadline&&r.status!=='Annullata'&&!r.missingFromSource&&deadlineDays(r)>=0){let rb=el('button','Promemoria calendario',box);rb.onclick=()=>ics(r)}
  }
 }
 if(Array.isArray(data.changes)&&data.changes.length){let matching=new Set(events.map(e=>e.id));let changes=data.changes.filter(c=>matching.has(c.id));if(changes.length){let panel=el('details',null,list);el('summary','Variazioni dell’ultima sincronizzazione',panel);for(let c of changes)el('p',c.kind+' · '+c.title+' · '+itDate(c.date),panel)}}
 let age=data.updatedAt?(Date.now()-Date.parse(data.updatedAt))/3600000:Infinity;
 $('status').textContent='Ultima acquisizione valida: '+(data.updatedAt?new Date(data.updatedAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'mai')+(data.partial?' · dati parziali':'')+(age>36?' · ATTENZIONE: dati non aggiornati da oltre 36 ore':'');
}
function ics(e){let esc=s=>String(s).replace(/[\\;,]/g,'\\$&').replace(/\n/g,'\\n'),d=e.deadline.slice(0,10).replaceAll('-',''),s=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//O3TT//Gare//IT','BEGIN:VEVENT','UID:'+esc(e.id)+'-deadline@o3tt','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),'DTSTART;VALUE=DATE:'+d,'SUMMARY:'+esc('Scadenza iscrizioni: '+e.title),'DESCRIPTION:'+esc('Verificare orario sulla fonte FITri '+(e.url||''))];for(let n of [15,7,3,1])s.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Scadenza iscrizioni','TRIGGER:-P'+n+'D','END:VALARM');s.push('END:VEVENT','END:VCALENDAR');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s.join('\r\n')+'\r\n'],{type:'text/calendar'}));a.download='scadenza.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function validate(d){if(!Array.isArray(d.events)||!d.events.every(e=>typeof e.id==='string'&&typeof e.title==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)))throw Error('Formato non valido');return d}async function refresh(){try{let r=await fetch('calendar.json',{cache:'no-store'});if(!r.ok)throw Error();let d=validate(await r.json());if(d.updatedAt&&(!data.updatedAt||Date.parse(d.updatedAt)>=Date.parse(data.updatedAt))){data=d;store('dataset',data)}render()}catch{render();$('status').append(' · aggiornamento non riuscito; dati locali conservati')}}function profileList(){let p=$('profiles');p.replaceChildren();el('option','Profili salvati',p).value='';for(let k of Object.keys(profiles))el('option',k,p).value=k}for(let y=season-2;y<=season+2;y++)el('option',y,$('year')).value=y;$('year').value=year;$('year').onchange=()=>{year=Number($('year').value);store('yearV4',year);render()};$('clear').onclick=()=>{filters={};store('filters',filters);drawFilters();render()};$('save').onclick=()=>{let n=$('profileName').value.trim();if(n){profiles[n]=JSON.parse(JSON.stringify(filters));store('profiles',profiles);profileList()}};$('profiles').onchange=()=>{if($('profiles').value){filters=JSON.parse(JSON.stringify(profiles[$('profiles').value]));store('filters',filters);drawFilters();render()}};$('delete').onclick=()=>{delete profiles[$('profiles').value];store('profiles',profiles);profileList()};for(let k of ['all','due','fav'])$(k).onclick=()=>{mode=k;for(let j of ['all','due','fav'])$(j).classList.toggle('active',j===k);render()};$('refresh').onclick=refresh;$('import').onchange=async e=>{try{data=validate(JSON.parse(await e.target.files[0].text()));store('dataset',data);render()}catch{alert('File non valido')}};document.querySelector('main > details').open=false;el('small','Versione 4.1',document.querySelector('main'));let fl=el('label',null,$('year').parentNode.parentNode),fc=el('input',null,fl);fc.type='checkbox';fc.checked=future;fl.append(document.createTextNode('Solo gare future'));fc.onchange=()=>{future=fc.checked;store('futureV4',future);render()};let ul=el('label',null,$('filters').parentNode),uc=el('input',null,ul);uc.type='checkbox';uc.checked=includeUnknown;ul.append(document.createTextNode('Includi categorie da verificare'));uc.onchange=()=>{includeUnknown=uc.checked;store('includeUnknownV41',includeUnknown);render()};const css=el('style',null,document.head);css.textContent='article .competition{border-top:1px solid #444;margin-top:12px;padding-top:12px} .competition button{display:block;margin-top:8px} article h3{overflow-wrap:anywhere} article .row{align-items:center} @media(max-width:500px){main{padding:12px}h1{font-size:21px}article{padding:12px}fieldset{min-width:0}button{min-height:44px}}';drawFilters();profileList();render();refresh();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});
