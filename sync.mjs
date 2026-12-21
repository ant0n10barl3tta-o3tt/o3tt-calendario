import {readFile,writeFile,rename,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
const exec=promisify(execFile);
const API='https://cms.myfitri.it/api/eventi', FILE='public/calendar.json';
const clean=x=>String(x??'').trim(), norm=x=>clean(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const date=x=>{let s=clean(x),m=s.match(/^(\d{2})\/(\d{2})\/(\d{4})/);return m?`${m[3]}-${m[2]}-${m[1]}`:/^\d{4}-\d{2}-\d{2}/.test(s)?s.slice(0,10):null};
const cats=x=>Object.entries({MC:/\bmc\b|minicucciol/i,CU:/\bcu\b|\bcucciol/i,ES:/\bes\b|esordient/i,RA:/\bra\b|ragazz/i,YA:/\bya\b|youth\s*a\b/i,YB:/\byb\b|youth\s*b\b/i,JU:/\bju\b|junior/i,U23:/\bu\s*23\b|under\s*23/i}).filter(([,r])=>r.test(x)).map(([k])=>k);

function regionName(x){
 const s=norm(x).replace(/[’']/g,' ').replace(/[-/]/g,' ');
 if(/valle\s+d\s*aosta|vallee\s+d\s*aoste/.test(s))return 'Valle d’Aosta';
 if(/trentino\s+alto\s+adige|sudtirol/.test(s))return 'Trentino-Alto Adige';
 if(/friuli\s+venezia\s+giulia/.test(s))return 'Friuli-Venezia Giulia';
 if(/emilia\s+romagna/.test(s))return 'Emilia-Romagna';
 const names=['Abruzzo','Basilicata','Calabria','Campania','Lazio','Liguria','Lombardia','Marche','Molise','Piemonte','Puglia','Sardegna','Sicilia','Toscana','Umbria','Veneto'];
 return names.find(r=>norm(r)===s.trim())||clean(x)||'Da verificare';
}
function disciplines(r,e){
 const s=(norm(r.tipoevento)||norm(e.tipoevento)).replace(/(winter|cross)[_-]?(triathlon|duathlon|aquathlon)/g,'$1 $2');
 const match=s.match(/\b(triathlon|duathlon|aquathlon)\b/);
 if(match){const base=match[1][0].toUpperCase()+match[1].slice(1);return /\bwinter\b/.test(s)?[base,'Winter '+base]:/\bcross\b/.test(s)?[base,'Cross '+base]:[base]}
 return ['Altro'];
}
// Only explicit hierarchy signals: no inheritance of all parent titles.
function guideCats(text){
 const result=new Set();
 for(const line of String(text).split(/\r?\n/)){
   if(!/^\s*(?:categorie\s+(?:ammesse|partecipanti|previste)|riservat[oa]\s+(?:alle\s+)?categorie)\s*[:–-]\s*/i.test(line))continue;
   const content=line.replace(/^.*?[:–-]\s*/,'');
   for(const c of cats(content))result.add(c);
 }
 return [...result];
}
function officialUrl(s){
 try{const u=new URL(s);return u.protocol==='https:'&&/(^|\.)(fitri|myfitri)\.it$/.test(u.hostname)?u:null}catch{return null}
}
async function inspectGuides(events,previous,today){
 const cache=new Map(), limit=25;let attempted=0;
 for(const e of events){
   if(e.date<today||e.circuitOnly||!e.categories.includes('Da verificare'))continue;
   const url=officialUrl(e.technicalGuide);if(!url)continue;
   const k=url.origin+url.pathname+'?file='+String(url.searchParams.get('file')||'');
   let c=cache.get(k);
   if(!c){
     const old=previous.get(e.id);
     if(old?.guideKey===k&&Array.isArray(old.guideCategories)&&old.guideCategories.length&&Date.now()-Date.parse(old.guideCheckedAt)<86400000*7){c=old.guideCategories}
     else if(attempted<limit){
       attempted++; let dir;
       try{
         let r=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(12000)});
         // Only official-host redirects, maximum 3.
         for(let i=0;i<3&&r.status>=300&&r.status<400;i++){
           const dest=officialUrl(new URL(r.headers.get('location')||'',url).href);if(!dest)throw Error('redirect non federale');
           r=await fetch(dest,{redirect:'manual',signal:AbortSignal.timeout(12000)});
         }
         if(!r.ok||Number(r.headers.get('content-length'))>8000000||!r.body)throw Error('PDF non disponibile');
         const chunks=[];let total=0;for await(const chunk of r.body){total+=chunk.length;if(total>8000000)throw Error('PDF troppo grande');chunks.push(Buffer.from(chunk))}
         const pdf=Buffer.concat(chunks);if(pdf.subarray(0,5).toString()!=='%PDF-')throw Error('non PDF');
         dir=await mkdtemp(join(tmpdir(),'o3tt-guide-'));const f=join(dir,'guide.pdf');await writeFile(f,pdf);
         const {stdout}=await exec('pdftotext',['-f','1','-l','15','-layout',f,'-'],{timeout:10000,maxBuffer:1000000});c=guideCats(stdout);
       }catch{c=[]}finally{if(dir)await rm(dir,{recursive:true,force:true})}
     }else continue;
     cache.set(k,c||[]);
   }
   if(c?.length){e.guideCategories=c;e.guideKey=k;const prior=previous.get(e.id);e.guideCheckedAt=prior?.guideKey===k&&JSON.stringify(prior.guideCategories)===JSON.stringify(c)&&Date.now()-Date.parse(prior.guideCheckedAt)<86400000*7?prior.guideCheckedAt:new Date().toISOString()}
 }
 console.log('Guide PDF consultate:',attempted,'; categorie esplicite trovate:',events.filter(e=>e.guideCategories?.length).length);
}

const circuitSource='https://www.fitri.it/documenti/giovani/stagione-2026/circuiti-interregionali-2026/1975-circuito-interregionale-sud-2026/file.html';
const stages=[['2026-06-14','giovinazzo','triathlon'],['2026-06-27','napoli','aquathlon'],['2026-07-26','paola','aquathlon']];
const stageMatch=(e,r)=>stages.some(([d,c,t])=>date(r.data_gara||e.dataInizio)===d&&norm(e.comune)===c&&norm(r.tipoevento)===t&&r.giovanile===true);
function classify(e,r){
 const title=norm(r.denominazione), circuit=norm([r.circuito,r.altricircuiti,r.TAGMYFITRI].join(' ')), text=title+' '+circuit, parent=norm(e.denominazione), t=[];
 const coni=/trofeo\s+coni/.test(title)||/trofeo\s+coni/.test(parent);
 const sviluppo=/trofeo\s+sviluppo/.test(title)||(!/campionat|\bc\s*\.\s*i\s*\.|coppa\s+italia/.test(title)&&/trofeo\s+sviluppo/.test(circuit)&&! /cucciol/.test(title));
 const u23=/circuito\s+(?:under\s*23|u\s*23)|next\s+generation/.test(text);
 const italian=/campionat[oi]\s+italian|\bc\s*\.\s*i\s*\./.test(title)||r.campionato===true&&!r.regionale||(e.Gare?.length===1&&/campionat[oi]\s+italian/.test(parent));
 const regional=/campionat[oi]\s+regional/.test(title)||r.campionato===true&&r.regionale===true;
 const inter=/interregional|macroarea/.test(text), explicitSouth=/(?:interregional\w*|macroarea|circuito)\W+(?:del\s+)?sud\b|\bsud\b.{0,30}interregional/.test(text), other=/nord|centro|sicilia|sardegna/.test(text);
 if(coni)t.push('Trofeo CONI');
 else {if(italian)t.push('Campionato Italiano');if(regional)t.push('Campionato Regionale');if(sviluppo)t.push('Trofeo Sviluppo');if(u23)t.push('Circuito U23');if(explicitSouth||stageMatch(e,r))t.push('Interregionale macroarea Puglia');if(/coppa\s+italia/.test(title)||(!sviluppo&&!u23&&!inter&&!/cucciol|esordient|ragazz/.test(title)&&/coppa\s+italia/.test(circuit)))t.push('Coppa Italia');if(!t.length&&(r.regionale_prom===true||/promozional/.test(title))&&(!/campionat[oi]\s+italian|coppa\s+italia/.test(parent)||/promozional/.test(title)))t.push('Promozionale');}
 return t.length?t:['Da verificare'];
}
async function acquire(y){let all=[],start=0;while(true){let p=new URLSearchParams({populate:'Gare','filters[$and][0][dataInizio][$gte]':`${y}-01-01`,'filters[$and][1][dataInizio][$lte]':`${y}-12-31`,'sort[0]':'dataInizio','sort[1]':'id','pagination[start]':String(start),'pagination[limit]':'100'});let res=await fetch(`${API}?${p}`,{headers:{Accept:'application/json'},signal:AbortSignal.timeout(60000)});if(!res.ok)throw Error(`HTTP ${res.status}`);let j=await res.json(),total=j.meta?.pagination?.total;if(!Array.isArray(j.data)||!Number.isInteger(total))throw Error('Risposta non valida');all.push(...j.data);console.log(`${y}: ${all.length}/${total}`);if(all.length>=total)return all;if(!j.data.length)throw Error('Paginazione incompleta');start+=j.data.length;}}
// Keep federal changes for 90 days, including those found by manual runs.
function retainHistory(prior,changes,at){
 const limit=Date.parse(at)-90*86400000;
 return [...(Array.isArray(prior)?prior:[]).filter(c=>Date.parse(c.recordedAt)>=limit),...changes.map(c=>({...c,recordedAt:at}))].sort((a,b)=>a.recordedAt.localeCompare(b.recordedAt));
}
async function main(){let old=JSON.parse(await readFile(FILE,'utf8')),year=Number(new Intl.DateTimeFormat('en',{year:'numeric',timeZone:'Europe/Rome'}).format(new Date())), events=[],seen=new Set();for(let y of [year,year+1])for(let e of await acquire(y)){if(!Array.isArray(e.Gare))throw Error('Gare non valide');for(let r of e.Gare){let title=clean(r.denominazione||e.denominazione),text=[title,r.specializzazione].join(' '),c=cats(text),types=classify(e,r);if(!r.giovanile&&!c.length&&!/kids|youth|junior|giovan|under\s*23|trofeo\s+coni|super\s*sprint/i.test(text)&&!types.some(t=>['Coppa Italia','Trofeo Sviluppo','Interregionale macroarea Puglia','Trofeo CONI','Circuito U23'].includes(t)))continue;let id=String(r.id_gara||r.id||''),d=date(r.data_gara||e.dataInizio);if(!id||!d||seen.has(id))continue;seen.add(id);let state=norm(e.statoEvento),disc=norm(r.tipoevento),region=regionName(e.regione);events.push({id,eventId:String(e.id_evento||e.id),title,eventTitle:clean(e.denominazione),date:d,commune:clean(e.comune),circuitSource:stageMatch(e,r)?circuitSource:null,place:[...new Map([e.comune,e.provincia,e.luogo].map(clean).filter(Boolean).map(v=>[norm(v),v])).values()].join(' - '),region:region||'Da verificare',discipline:disciplines(r,e),disciplineOfficial:r.tipoevento,categories:c.length?c:['Da verificare'],types,deadline:date(r.scadenza_iscrizioni),deadlineOriginal:r.scadenza_iscrizioni,formula:[/mixed\s*relay/i.test(text)?'Mixed relay':r.staffetta===true||/staffetta/i.test(text)?'Staffetta':/individual/i.test(text)?'Individuale':'Da verificare'],status:/annullat|cancellat/.test(state)?'Annullata':state==='approvato'?'Confermata':'Da verificare',technicalGuide:r.link_guida_tecnica,information:r.link_informazioni,circuit:r.circuito,sourceFlags:{giovanile:r.giovanile,regionale_prom:r.regionale_prom,campionato:r.campionato,regionale:r.regionale},url:'https://www.myfitri.it/calendario'});}}
if(!events.length)throw Error('Nessuna gara acquisita');
const allCircuitCats=['MC','CU','ES','RA','YA','YB','JU'];
// Supplement only the official 2026 programme. A missing match is not proof that the race took place.
for(const [d,c,t] of stages){
 if(![year,year+1].includes(Number(d.slice(0,4))))continue;
 if(events.some(e=>e.date===d&&norm(e.commune)===c&&e.discipline.some(x=>norm(x)===t)&&e.types.includes('Interregionale macroarea Puglia')))continue;
 const localities={giovinazzo:['Giovinazzo (BA)','Puglia'],napoli:['Napoli','Campania'],paola:['Paola (CS)','Calabria']};
 const [place,region]=localities[c], discipline=t[0].toUpperCase()+t.slice(1), id='regolamento-sud-'+d;
 events.push({id,eventId:id,title:discipline+' – '+place,eventTitle:'Circuito Interregionale Sud – '+place,date:d,place,region,discipline:[discipline],categories:allCircuitCats,types:['Interregionale macroarea Puglia'],deadline:null,status:'Da verificare',circuitSource,circuitOnly:true,circuitCategoryScope:true,url:circuitSource});seen.add(id);
}
await inspectGuides(events,new Map((old.events||[]).map(e=>[e.id,e])),new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date()));
let merged=new Map((old.events||[]).filter(e=>!seen.has(e.id)&&(!e.circuitOnly||Number(e.date.slice(0,4))<year)).map(e=>[e.id,{...e,types:['Da verificare'],status:'Da verificare',missingFromSource:true}]));for(let e of events)merged.set(e.id,e);const previous=new Map((old.events||[]).map(e=>[e.id,e]));
const fields=['title','eventTitle','date','place','region','discipline','deadline','deadlineOriginal','categories','guideCategories','types','status','technicalGuide','formula'];
const snapshot=e=>Object.fromEntries(['id','eventId','title','eventTitle','date','place','region','discipline','categories','guideCategories','types','formula','status','deadline','deadlineOriginal','sourceFlags','missingFromSource','technicalGuide','circuitOnly'].filter(k=>e[k]!==undefined).map(k=>[k,e[k]]));
const changes=events.filter(e=>!e.circuitOnly).flatMap(e=>{
 let before=previous.get(e.id),base={id:e.id,title:e.title,date:e.date,current:snapshot(e)};
 if(!before)return [{...base,kind:'Nuova gara'}];
 let modified=fields.filter(k=>JSON.stringify(before[k])!==JSON.stringify(e[k]));
 if(before.missingFromSource)return [{...base,kind:'Nuovamente presente in myFITri',fields:modified,previous:snapshot(before)}];
 return modified.length?[{...base,kind:e.status==='Annullata'&&before.status!=='Annullata'?'Annullamento':'Modifica',fields:modified,previous:snapshot(before)}]:[];
});
for(const e of old.events||[]){
 if(!seen.has(e.id)&&!e.missingFromSource&&!e.circuitOnly&&[year,year+1].includes(Number(e.date.slice(0,4))))changes.push({id:e.id,title:e.title,date:e.date,kind:'Non più presente in myFITri — da verificare',previous:snapshot(e),current:snapshot(merged.get(e.id))});
}
const updatedAt=new Date().toISOString();
let output={changes,changeHistory:retainHistory(old.changeHistory,changes,updatedAt),updatedAt,partial:true,source:API,events:[...merged.values()].sort((a,b)=>a.date.localeCompare(b.date))};await writeFile(FILE+'.tmp',JSON.stringify(output,null,2));await rename(FILE+'.tmp',FILE);console.log(`Gare acquisite: ${events.length}`);console.log('Tipologie:',Object.fromEntries([...new Set(events.flatMap(e=>e.types))].map(t=>[t,events.filter(e=>e.types.includes(t)).length])));console.log('Puglia:',events.filter(e=>e.region==='Puglia').map(e=>({title:e.title,types:e.types,circuit:e.circuit,flags:e.sourceFlags})));}
if(process.argv.includes('--test')){const assert=(await import('node:assert/strict')).default;assert.deepEqual(classify({denominazione:'Trofeo CONI'},{regionale_prom:true}),['Trofeo CONI']);assert.deepEqual(classify({denominazione:'Coppa Italia Campionati Italiani'},{denominazione:'Triathlon Cuccioli',circuito:'NESSUNO'}),['Da verificare']);assert.deepEqual(classify({},{denominazione:'C.I. Giovani Individuale Junior'}),['Campionato Italiano']);assert.ok(classify({regione:'Lazio'},{denominazione:'COPPA ITALIA - TAPPA CIRCUITI INTERREGIONALI - SUD'}).includes('Interregionale macroarea Puglia')||classify({regione:'Lazio'},{denominazione:'Circuito Interregionale Sud'}).includes('Interregionale macroarea Puglia'));assert.ok(stageMatch({comune:'Giovinazzo',dataInizio:'2026-06-14'},{tipoevento:'Triathlon',giovanile:true}));assert.ok(!stageMatch({comune:'Giovinazzo',dataInizio:'2026-08-30'},{tipoevento:'Aquathlon',giovanile:true}));assert.equal(regionName("Valle d’Aosta/Vallée d'Aoste"),'Valle d’Aosta');assert.equal(regionName('Trentino-Alto Adige/Südtirol'),'Trentino-Alto Adige');assert.deepEqual(disciplines({tipoevento:'Winter Triathlon'},{}),['Triathlon','Winter Triathlon']);assert.deepEqual(guideCats('Categorie ammesse: Ragazzi, Youth A, Junior\nGiudici: Esordienti'),['RA','YA','JU']);assert.deepEqual(guideCats('Giudici categorie Ragazzi'),[]);assert.deepEqual(classify({denominazione:'Campionati Italiani a squadre',Gare:[{}]},{denominazione:'Winter Triathlon',regionale_prom:true}),['Campionato Italiano']);assert.equal(retainHistory([{recordedAt:'2026-01-01'},{recordedAt:'2026-12-01'}],[{id:'a'}],'2026-12-21T12:00:00Z').length,2);assert.equal(retainHistory([],[{id:'a'}],'2026-12-21T12:00:00Z')[0].recordedAt,'2026-12-21T12:00:00Z');console.log('Test locali OK');}else main().catch(e=>{console.error(e);process.exitCode=1});
