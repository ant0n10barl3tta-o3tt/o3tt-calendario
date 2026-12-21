import {readFile,writeFile,rename,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const PLAN='team-plan.json', ICS='public/o3tt-gare.ics', INFO='public/team-calendar.json';
const unique=xs=>[...new Set(xs.filter(Boolean))];
const validDate=d=>typeof d==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d+'T00:00:00Z'));
const compact=d=>d.replaceAll('-','');
const next=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const stamp=d=>d.replace(/[-:]|\.\d{3}/g,'');
const itDate=d=>validDate(d)?d.split('-').reverse().join('/'):'Da definire';
const esc=s=>String(s??'').replace(/\\/g,'\\\\').replace(/\r\n|\n|\r/g,'\\n').replace(/[;,]/g,'\\$&');
function fold(line){
 let out=[],row='',size=0;
 for(const ch of line){const n=Buffer.byteLength(ch);if(size+n>75){out.push(row);row=' ';size=1}row+=ch;size+=n}
 out.push(row);return out.join('\r\n');
}
const eventKey=e=>e.eventId&&!['undefined','null'].includes(e.eventId)?'event:'+e.eventId:'race:'+e.id;
const yearRE=/^20\d{2}$/;
const idRE=/^[a-zA-Z0-9_-]{1,100}$/;
function parseInput(raw,events){
 let x;try{x=JSON.parse(raw)}catch{throw Error('Programma non valido: incollare il codice JSON copiato dall’app O3TT.')}
 if(!x||!yearRE.test(String(x.year))||!Array.isArray(x.ids)||x.ids.length>3000||x.ids.some(id=>typeof id!=='string'||!idRE.test(id)))throw Error('Formato programma O3TT non valido');
 const year=String(x.year),ids=unique(x.ids).sort();
 const byID=new Map(events.map(e=>[e.id,e]));
 if(ids.some(id=>!byID.has(id)||!byID.get(id).date.startsWith(year+'-')))throw Error('Una o più gare non corrispondono alla stagione o non sono presenti nel calendario acquisito. Aggiornare l’app e ricopiare il programma.');
 return {year,ids};
}
function deadline(e){
 if(!e.deadline)return 'Da definire';
 const raw=String(e.deadlineOriginal||'');
 if(/T\d{2}:\d{2}/.test(raw)&&/(?:Z|[+-]\d{2}:?\d{2})$/.test(raw)&&!Number.isNaN(Date.parse(raw)))return new Intl.DateTimeFormat('it-IT',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Rome'}).format(new Date(raw));
 const t=raw.match(/(?:T|\s)(\d{2}:\d{2})/);
 return itDate(e.deadline)+(t?' ore '+t[1]:'');
}
function ranges(races){
 const days=races.filter(e=>validDate(e.date)).map(e=>({start:e.date,end:validDate(e.endDate)&&e.endDate>=e.date?e.endDate:e.date,races:[e]})).sort((a,b)=>a.start.localeCompare(b.start)||a.end.localeCompare(b.end));
 const out=[];
 for(const d of days){const last=out.at(-1);if(last&&d.start<=next(last.end)){if(d.end>last.end)last.end=d.end;last.races.push(...d.races)}else out.push({...d})}
 return out;
}
function buildFeed(events,plan,now){
 const chosen=new Set(Object.values(plan.seasons).flatMap(s=>s.ids)),grouped=new Map(),seen=new Set();
 for(const e of events){if(!chosen.has(e.id)||seen.has(e.id))continue;seen.add(e.id);const k=eventKey(e);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(e)}
 let revisions={...plan.revisions},descriptors=[];
 for(const [key,races] of [...grouped].sort((a,b)=>a[0].localeCompare(b[0]))){
   ranges(races).forEach(({start,end,races:rs},i)=>{
     const sorted=[...rs].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
     const cancelled=sorted.every(r=>r.status==='Annullata');
     const missing=sorted.some(r=>r.missingFromSource);
     const partialCancel=!cancelled&&sorted.some(r=>r.status==='Annullata');
     const tentative=!cancelled&&sorted.some(r=>r.missingFromSource||r.circuitOnly||r.status!=='Confermata');
     const status=cancelled?'CANCELLED':tentative?'TENTATIVE':'CONFIRMED';
     const name=(cancelled?'[ANNULLATA] ':missing?'[DA VERIFICARE - assente da myFITri] ':partialCancel?'[PROVE ANNULLATE - verificare] ':tentative?'[DA VERIFICARE] ':'')+(sorted[0].eventTitle||sorted[0].title);
     const description=['Programma gare O3TT – informazioni e orari da verificare sulla fonte ufficiale.',
        ...sorted.map(r=>[itDate(r.date),r.title,(r.categories||[]).join(', ')||'Categorie da verificare','Iscrizioni: '+deadline(r),r.status==='Annullata'?'ANNULLATA':r.missingFromSource?'Non presente nell’ultima acquisizione myFITri':r.status||'Stato da verificare'].join(' | ')),
        'Fonte: https://www.myfitri.it/calendario'].join('\n');
     const location=unique(sorted.map(r=>[r.place,r.region].filter(Boolean).join(' · '))).join(' / ')||'Luogo da verificare';
     const uid=encodeURIComponent(key)+'-'+String(i+1)+'@o3tt-calendario';
     const payload={uid,start,end,name,location,description,status};
     const hash=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
     const old=revisions[uid];
     const rev=old?.hash===hash?old:{hash,sequence:old?old.sequence+1:0,modified:now};
     revisions[uid]=rev;
     descriptors.push({...payload,rev});
   });
 }
 descriptors.sort((a,b)=>a.start.localeCompare(b.start)||a.uid.localeCompare(b.uid));
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//O3TT//Calendario squadra//IT','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:O3TT – Gare squadra','X-WR-TIMEZONE:Europe/Rome','REFRESH-INTERVAL;VALUE=DURATION:PT6H','X-PUBLISHED-TTL:PT6H'];
 for(const d of descriptors){
  lines.push('BEGIN:VEVENT','UID:'+d.uid,'DTSTAMP:'+stamp(d.rev.modified),'LAST-MODIFIED:'+stamp(d.rev.modified),'SEQUENCE:'+d.rev.sequence,'DTSTART;VALUE=DATE:'+compact(d.start),'DTEND;VALUE=DATE:'+compact(next(d.end)),'SUMMARY:'+esc(d.name),'LOCATION:'+esc(d.location),'DESCRIPTION:'+esc(d.description),'STATUS:'+d.status,'URL:https://www.myfitri.it/calendario','END:VEVENT');
 }
 lines.push('END:VCALENDAR');
 return {text:lines.map(fold).join('\r\n')+'\r\n',revisions,manifestations:grouped.size,entries:descriptors.length,unresolved:[...chosen].filter(id=>!seen.has(id))};
}
async function loadPlan(){
 try{const x=JSON.parse(await readFile(PLAN,'utf8'));if(x.version!==1||!x.seasons||typeof x.seasons!=='object'||!x.revisions||typeof x.revisions!=='object')throw Error('Formato del programma squadra non valido');for(const [y,s] of Object.entries(x.seasons)){if(!yearRE.test(y)||!Array.isArray(s.ids)||s.ids.some(id=>typeof id!=='string'||!idRE.test(id)))throw Error('Stagione salvata non valida')}return x}
 catch(e){if(e.code==='ENOENT')return {version:1,seasons:{},revisions:{}};throw e}
}
async function main(){
 const data=JSON.parse(await readFile('public/calendar.json','utf8'));
 if(!Array.isArray(data.events)||!data.updatedAt)throw Error('Calendario FITri non valido');
 const plan=await loadPlan(),now=new Date().toISOString(),raw=(process.env.TEAM_PLAN_INPUT||'').trim();
 if(raw){
  const {year,ids}=parseInput(raw,data.events);
  const old=plan.seasons[year];if(!old||JSON.stringify(old.ids)!==JSON.stringify(ids))plan.seasons[year]={ids,updatedAt:now};
 }
 const feed=buildFeed(data.events,plan,now);plan.revisions=feed.revisions;
 const info={version:1,sourceUpdatedAt:data.updatedAt,seasons:plan.seasons,manifestations:feed.manifestations,entries:feed.entries,unresolvedCount:feed.unresolved.length};
 const files=[[PLAN,JSON.stringify(plan,null,2)+'\n'],[ICS,feed.text],[INFO,JSON.stringify(info,null,2)+'\n']];
 try{for(const [file,body] of files)await writeFile(file+'.tmp',body);for(const [file] of files)await rename(file+'.tmp',file)}
 finally{for(const [file] of files)await rm(file+'.tmp',{force:true})}
 console.log('Calendario squadra: '+feed.manifestations+' manifestazioni, '+feed.entries+' appuntamenti, '+feed.unresolved.length+' ID non presenti.');
 if(feed.unresolved.length)console.log('::warning::Alcuni ID non sono più presenti nel dataset; controllare il programma squadra.');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error(e.message);process.exitCode=1});
export {buildFeed,parseInput};
