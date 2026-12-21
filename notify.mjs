import {readFile,writeFile,rename} from 'node:fs/promises';
const localDay=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Rome'}).format(new Date());
const STATE='notification-state.json';
const localHour=()=>new Intl.DateTimeFormat('en-GB',{hour:'2-digit',hourCycle:'h23',timeZone:'Europe/Rome'}).format(new Date());
const distance=(a,b)=>Math.round((Date.parse(a+'T00:00:00Z')-Date.parse(b+'T00:00:00Z'))/86400000);
function matches(e,settings){
 const f=settings.filters||{}, v=k=>{
  if(k==='month')return [new Intl.DateTimeFormat('it',{month:'long',timeZone:'Europe/Rome'}).format(new Date(e.date+'T12:00:00Z'))];
  if(k==='types'){
   const t=e.types||[];
   return e.sourceFlags?.giovanile===true&&!e.missingFromSource&&t.every(x=>['Da verificare','Promozionale','Campionato Regionale','Interregionale macroarea Puglia','Agonistica'].includes(x))?[...t,'Gare giovanili territoriali']:t;
  }
  if(k==='registration'){
   if(!e.deadline)return ['Da definire'];const d=distance(e.deadline,localDay());return [d<0?'Chiuse':d<=7?'In scadenza':e.registrationOpen===true?'Aperte':'Da definire'];
  }
  let x=e[k];return Array.isArray(x)&&x.length?x:x?[x]:['Da verificare'];
 };
 return Object.entries(f).every(([k,x])=>!Array.isArray(x)||!x.length||v(k).some(y=>x.includes(y))||(k==='categories'&&v(k).includes('Da verificare')&&(settings.includeUnknown||(settings.includeGuide&&(e.guideCategories||[]).some(c=>x.includes(c))))));
}
function build(data,settings,{today=localDay(),reminders=true,changes=true}={}){
 let map=new Map(), byId=new Map(data.events.map(e=>[e.id,e]));
 function add(e,msg){const k=e.eventId||e.id;let g=map.get(k)||{title:e.eventTitle||e.title,notes:new Set()};g.notes.add(msg);map.set(k,g)}
 if(reminders)for(const e of data.events){
   if(!e.deadline||e.date<today||e.circuitOnly||e.missingFromSource||e.status==='Annullata'||!matches(e,settings))continue;
   const d=distance(e.deadline,today);if((settings.days||[15,7,3,1]).includes(d))add(e,'Iscrizioni tra '+d+(d===1?' giorno':' giorni'));
 }
 if(changes)for(const c of data.changes||[]){
   const e=byId.get(c.id)||c.current||c.previous;if(!e||e.date<today||e.circuitOnly||!([e,c.current,c.previous].filter(Boolean).some(x=>matches(x,settings))))continue;
   if(c.kind==='Nuova gara'&&settings.newEvents===false||c.kind!=='Nuova gara'&&settings.changes===false)continue;
   add(e,c.kind==='Nuova gara'?'Nuova manifestazione':c.kind);
 }
 return [...map.values()].map(g=>g.title+' — '+[...g.notes].join('; '));
}
// The cursor contains only dates, never subscription data, keys or interests.
async function readState(){
 try{return JSON.parse(await readFile(STATE,'utf8'))}catch(e){if(e.code==='ENOENT')return {};throw Error('Stato notifiche non leggibile')}
}
function pending(data,state){
 return (data.changeHistory||[]).filter(c=>c.recordedAt&&(!state.lastChangeAt||c.recordedAt>state.lastChangeAt));
}
async function advance(data,state,reminders,today){
 const next={lastChangeAt:data.updatedAt||state.lastChangeAt||null,lastReminderDate:reminders?today:state.lastReminderDate||null};
 await writeFile(STATE+'.tmp',JSON.stringify(next,null,2)+'\n');await rename(STATE+'.tmp',STATE);
}
async function main(){
 if(!process.env.O3TT_PUSH_CONFIG){console.log('Push non configurato');return}
 let config;
 try{config=JSON.parse(process.env.O3TT_PUSH_CONFIG)}catch{throw Error('Configurazione push non valida')}
 const {subscription,publicKey,privateKey,settings={}}=config;
 if(!subscription?.endpoint||!subscription.keys?.auth||!subscription.keys?.p256dh||!publicKey||!privateKey)throw Error('Configurazione push incompleta');
 const endpoint=new URL(subscription.endpoint);
 if(endpoint.protocol!=='https:'||!/(^|\.)(push\.apple\.com|push\.services\.mozilla\.com|fcm\.googleapis\.com|notify\.windows\.com)$/.test(endpoint.hostname))throw Error('Provider push non riconosciuto');
 const mode=process.env.O3TT_PUSH_MODE||'scheduled';
 const data=JSON.parse(await readFile('public/calendar.json','utf8'));
 const state=mode==='scheduled'?await readState():{},today=localDay();
 const reminders=mode==='scheduled'&&process.env.O3TT_REMINDERS==='true'&&state.lastReminderDate!==today;
 let lines=mode==='test'?['Notifica di prova: il servizio O3TT è collegato.']:mode==='error'?['Sincronizzazione FITri non riuscita. Consulta l’ultima acquisizione nell’app.']:build({...data,changes:pending(data,state)},settings,{today,reminders,changes:true});
 if(!lines.length){console.log('Nessuna notifica da inviare');if(mode==='scheduled')await advance(data,state,reminders,today);return}
 const {default:webpush}=await import('web-push');
 const body=(lines.slice(0,3).join('\n')+(lines.length>3?'\n+'+(lines.length-3)+' altre manifestazioni':'')).slice(0,800);
 try{
 await webpush.sendNotification(subscription,JSON.stringify({title:mode==='test'?'O3TT – Test notifiche':'O3TT – Calendario gare',body,tag:'o3tt-'+mode+'-'+localDay()+'-'+localHour()}),{vapidDetails:{subject:'https://ant0n10barl3tta-o3tt.github.io/o3tt-calendario/',publicKey,privateKey},TTL:43200,timeout:15000});
 console.log('Notifica inviata al servizio push');
 }catch(e){if([404,410].includes(e.statusCode))throw Error('Iscrizione push scaduta: configurarla nuovamente');throw Error('Invio push non riuscito (codice '+(Number(e.statusCode)||'non disponibile')+')')}
 if(mode==='scheduled')await advance(data,state,reminders,today);
}
if(process.argv.includes('--test')){
 const assert=(await import('node:assert/strict')).default;
 const e={id:'1',eventId:'a',title:'Gara A',date:'2027-02-01',deadline:'2027-01-16',categories:['RA'],types:['Promozionale'],region:'Puglia'};
 const events=[e,{...e,id:'2'},{...e,id:'3',eventId:'b',region:'Lazio'}];const d={events,changes:[{id:'2',kind:'Nuova gara'}]};
 assert.equal(build(d,{filters:{region:['Puglia'],categories:['RA']}},{today:'2027-01-01'}).length,1);
 assert.ok(build(d,{filters:{region:['Puglia']}},{today:'2027-01-01'})[0].includes('15 giorni'));
 assert.equal(build({events:[{...e,status:'Annullata'}],changes:[]},{},{today:'2027-01-01'}).length,0);
 assert.equal(pending({changeHistory:[{recordedAt:'2026-12-20'},{recordedAt:'2026-12-21'}]},{lastChangeAt:'2026-12-20'}).length,1);
 assert.equal(pending({changeHistory:[{recordedAt:'2026-12-20'}]},{}).length,1);
 assert.equal(build({...d,changes:[{id:'1',kind:'Modifica',previous:{...e,region:'Lazio'}}]},{filters:{region:['Lazio']}},{today:'2027-01-01',reminders:false})[0],'Gara A — Modifica');
 console.log('Test notifiche superati');
}else main().catch(e=>{console.error(e.message);process.exitCode=1});
