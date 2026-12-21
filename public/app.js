const $=id=>document.getElementById(id), read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch{return d}}, store=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
const groups={categories:['MC','CU','ES','RA','YA','YB','JU','U23','Da verificare'],region:['Abruzzo','Basilicata','Calabria','Campania','Emilia-Romagna','Friuli-Venezia Giulia','Lazio','Liguria','Lombardia','Marche','Molise','Piemonte','Puglia','Sardegna','Sicilia','Toscana','Trentino-Alto Adige','Umbria','Valle d’Aosta','Veneto','Da verificare'],discipline:['Triathlon','Duathlon','Aquathlon','Winter Triathlon','Winter Duathlon','Winter Aquathlon','Cross Triathlon','Cross Duathlon','Cross Aquathlon','Altro','Da verificare'],types:['Promozionale','Campionato Italiano','Campionato Regionale','Interregionale macroarea Puglia','Coppa Italia','Trofeo Sviluppo','Trofeo CONI','Circuito U23','Gare giovanili territoriali','Agonistica','Da verificare'],month:Array.from({length:12},(_,i)=>new Intl.DateTimeFormat('it',{month:'long'}).format(new Date(2027,i,1))),registration:['Aperte','In scadenza','Chiuse','Da definire'],formula:['Individuale','Staffetta','Mixed relay','Da verificare'],status:['Confermata','Modificata','Annullata','Da verificare']};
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
 if(d!==null)txt+=' · '+(d<0?'scaduta':d===0?'scade oggi':d===1?'scade domani':'tra '+d+' giorni');
 return txt;
}
let includeUnknown=read('includeUnknownV41',false), includeGuide=read('includeGuideV42',false);
const expanded=new Set();
let historyPanel;
const fieldLabels={title:'Nome gara',eventTitle:'Manifestazione',date:'Data',place:'Luogo',region:'Regione',discipline:'Disciplina',deadline:'Scadenza iscrizioni',deadlineOriginal:'Orario iscrizioni',categories:'Categorie',guideCategories:'Categorie guida',types:'Circuito',status:'Stato',technicalGuide:'Guida tecnica',formula:'Formula'};
function historyValue(e,k){
 const x=e?.[k];
 if(k==='deadline'||k==='deadlineOriginal')return e?.deadline?deadlineLabel(e):'Da definire';
 if(k==='date')return itDate(x);
 if(k==='categories'||k==='guideCategories')return Array.isArray(x)&&x.length?prettyCats(x):'Da verificare';
 if(k==='technicalGuide')return x?'Presente':'Non disponibile';
 return Array.isArray(x)?x.join(', '):x||'Da definire';
}
function matchesFilters(e){
 return !!e?.date&&Object.entries(filters).every(([k,v])=>!v.length||values(e,k).some(x=>v.includes(x))||(k==='categories'&&values(e,k).includes('Da verificare')&&(includeUnknown||(includeGuide&&(e.guideCategories||[]).some(c=>v.includes(c))))));
}
function drawHistory(){
 const open=historyPanel?.open||false;
 if(!historyPanel){historyPanel=el('details');historyPanel.id='history';$('count').parentNode.insertBefore(historyPanel,$('count'))}
 historyPanel.replaceChildren();historyPanel.open=open;historyPanel.hidden=mode==='fav';
 const records=(Array.isArray(data.changeHistory)?data.changeHistory:[]).filter(c=>[c.current,c.previous].some(e=>e?.date?.startsWith(String(year))&&matchesFilters(e))).sort((a,b)=>b.recordedAt.localeCompare(a.recordedAt));
 const grouped=new Map();
 for(const c of records){
   const e=c.current||c.previous,k=c.recordedAt+'|'+eventKey(e);
   if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(c);
 }
 el('summary','Storico variazioni · '+grouped.size,historyPanel);
 el('small','Ultimi 90 giorni, in base alla stagione e ai filtri. Include anche gare passate o non più presenti nella fonte.',historyPanel);
 if(!grouped.size)el('p','Nessuna variazione registrata con questi filtri.',historyPanel);
 for(const batch of grouped.values()){
   const first=batch[0], e=first.current||first.previous, box=el('article',null,historyPanel);
   el('small',new Date(first.recordedAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}),box);
   el('h3',e.eventTitle||first.title,box);
   for(const c of batch){
     el('p',c.kind+' · '+c.title+' · '+itDate(c.date),box);
     if(c.previous&&c.current){
       for(const k of (c.fields||[])){
         if(k==='deadlineOriginal'&&(c.fields||[]).includes('deadline'))continue;
         const before=historyValue(c.previous,k),after=historyValue(c.current,k);
         if(k==='technicalGuide'&&before===after){el('small','Guida tecnica: collegamento aggiornato',box);continue}
         if(before!==after)el('div',(fieldLabels[k]||k)+': '+before+' → '+after,box);
       }
     }
   }
 }
}

// Personal season plan: reuse the existing favourite IDs, never touch the push setup.
let searchText='', searchInput, planTools, planInfo, shareArea, shareStatus, searchRow;
const normalizeSearch=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function matchesSearch(e){
 const q=normalizeSearch(searchText);if(!q)return true;
 const hay=normalizeSearch([e.title,e.eventTitle,e.place,e.commune,e.region].filter(Boolean).join(' '));
 return q.split(/\s+/).every(word=>hay.includes(word));
}
function selected(e){return favorites.includes(e.id)}
function toggleSelected(ids,add){
 favorites=add?unique([...favorites,...ids]):favorites.filter(id=>!ids.includes(id));
 store('favorites',favorites);render();
}
function groupRaces(events,dateKey=e=>e.date){
 const grouped=new Map();
 for(const e of distinct(events)){const k=eventKey(e);if(!grouped.has(k))grouped.set(k,[]);grouped.get(k).push(e)}
 return [...grouped].map(([key,races])=>({key,races:races.sort((a,b)=>dateKey(a).localeCompare(dateKey(b))),sortDate:races.map(dateKey).sort()[0]})).sort((a,b)=>a.sortDate.localeCompare(b.sortDate));
}
function planRows(){return groupRaces(data.events.filter(e=>e.date?.startsWith(String(year))&&selected(e)))}
const excluded=e=>e.status==='Annullata'||e.missingFromSource;
function provisional(e){return e.circuitOnly||e.status!=='Confermata'}
function eventSpan(races){
 const dates=unique(races.flatMap(e=>[e.date,e.endDate]).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x))).sort();
 return itDate(dates[0])+(dates.length>1?' – '+itDate(dates.at(-1)):'');
}
function placeLabel(races){return unique(races.map(r=>[r.place,r.region].filter(Boolean).join(' · '))).join(' / ')||'Luogo da verificare'}
function planText(rows,seasonYear){
 let lines=['O3TT – PROGRAMMA GARE '+seasonYear,'Programma indicativo • verificare sempre myFITri.',''];
 let last='';
 for(const {races,sortDate} of rows){
   const month=sortDate.slice(0,7);
   if(month!==last){lines.push(new Intl.DateTimeFormat('it',{month:'long',year:'numeric'}).format(new Date(month+'-15T12:00:00')).toUpperCase());last=month}
   lines.push('• '+eventSpan(races)+' | '+(races[0].eventTitle||races[0].title), '  '+placeLabel(races));
   lines.push('  '+unique(races.flatMap(r=>values(r,'discipline'))).join(' / ')+' · '+prettyCats(unique(races.flatMap(r=>values(r,'categories')))));
   const dates=unique(races.map(deadlineLabel));lines.push('  Iscrizioni: '+dates.join(' / '));
   if(races.some(r=>r.status==='Annullata'))lines.push('  ATTENZIONE: '+(races.every(r=>r.status==='Annullata')?'annullata':'alcune competizioni annullate'));
   if(races.some(r=>r.missingFromSource))lines.push('  ATTENZIONE: record non presente in myFITri, da verificare');
   if(races.some(r=>provisional(r)&&!excluded(r)))lines.push('  Stato da verificare sulla fonte ufficiale');
   lines.push('');
 }
 lines.push('Fonte: https://www.myfitri.it/calendario');
 return lines.join('\n');
}
function countdown(date){
 const n=Math.round((Date.parse(date+'T00:00:00Z')-Date.parse(today()+'T00:00:00Z'))/86400000);
 return n===0?'Oggi':n===1?'Domani':n>1?'Tra '+n+' giorni':n===-1?'Ieri':(-n)+' giorni fa';
}
const icsEscape=s=>String(s??'').replace(/\\/g,'\\\\').replace(/\r\n|\n|\r/g,'\\n').replace(/[;,]/g,'\\$&');
function icsFold(line){
 const enc=new TextEncoder();let out=[],row='',len=0;
 for(const ch of line){let n=enc.encode(ch).length;if(len+n>75){out.push(row);row=' ';len=1}row+=ch;len+=n}
 out.push(row);return out.join('\r\n');
}
const nextISO=d=>new Date(Date.parse(d+'T00:00:00Z')+86400000).toISOString().slice(0,10);
const compactDate=d=>d.replaceAll('-','');
function programICS(rows){
 const stamp=new Date().toISOString().replace(/[-:]|\.\d{3}/g,'');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//O3TT//Programma gare//IT','CALSCALE:GREGORIAN','METHOD:PUBLISH','X-WR-CALNAME:O3TT Gare'];
 let n=0;
 for(const {key,races} of rows){
   const active=races.filter(r=>!excluded(r));if(!active.length)continue;
   // One all-day event per actual selected day/range, merging overlapping or contiguous dates.
   const days=active.map(r=>({start:r.date,end:r.endDate&&/^\d{4}-\d{2}-\d{2}$/.test(r.endDate)&&r.endDate>=r.date?r.endDate:r.date,races:[r]})).sort((a,b)=>a.start.localeCompare(b.start));
   const ranges=[];
   for(const d of days){const prev=ranges.at(-1);if(prev&&d.start<=nextISO(prev.end)){if(d.end>prev.end)prev.end=d.end;prev.races.push(...d.races)}else ranges.push({...d})}
   for(const range of ranges){
      const rs=range.races, name=rs[0].eventTitle||rs[0].title, tentative=rs.some(provisional);
      const desc=['Programma O3TT – verificare informazioni e orari su myFITri.',...rs.map(r=>r.title+' | '+prettyCats(values(r,'categories'))+' | Iscrizioni '+deadlineLabel(r)),...(tentative?['Stato da verificare.']:[]),'https://www.myfitri.it/calendario'].join('\n');
      lines.push('BEGIN:VEVENT','UID:'+encodeURIComponent(key)+'-'+range.start+'@o3tt','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+compactDate(range.start),'DTEND;VALUE=DATE:'+compactDate(nextISO(range.end)),'SUMMARY:'+icsEscape((tentative?'[Da verificare] ':'')+name),'LOCATION:'+icsEscape(placeLabel(rs)),'DESCRIPTION:'+icsEscape(desc),'STATUS:'+(tentative?'TENTATIVE':'CONFIRMED'),'URL:https://www.myfitri.it/calendario','END:VEVENT');n++;
   }
 }
 lines.push('END:VCALENDAR');return {text:lines.map(icsFold).join('\r\n')+'\r\n',count:n};
}
function showPlanText(message='Testo pronto: copialo oppure utilizza Condividi.'){
 shareArea.value=planText(planRows(),year);shareArea.hidden=false;shareArea.focus();shareArea.select();
 shareStatus.textContent=message;
}
async function copyPlan(){
 const text=planText(planRows(),year);
 try{await navigator.clipboard.writeText(text);shareStatus.textContent='Programma copiato. Puoi incollarlo in WhatsApp.'}
 catch{showPlanText()}
}
async function sharePlan(){
 const text=planText(planRows(),year);
 if(navigator.share){try{await navigator.share({text});shareStatus.textContent='Condivisione completata.';return}catch(e){if(e.name==='AbortError')return}}
 showPlanText();
}
function whatsappPlan(){
 const text=planText(planRows(),year);
 const url='https://wa.me/?text='+encodeURIComponent(text);
 if(url.length>6000){showPlanText('Programma lungo: usa Condividi o Copia testo e incollalo in WhatsApp.');return}
 window.open(url,'_blank','noopener,noreferrer');
}
async function exportProgram(){
 const result=programICS(planRows());
 if(!result.count){shareStatus.textContent='Nessuna gara esportabile: le gare annullate o non più presenti vengono escluse.';return}
 const name='O3TT_Gare_'+year+'.ics';
 const blob=new Blob([result.text],{type:'text/calendar;charset=utf-8'});
 if(typeof File==='function'&&navigator.canShare&&navigator.share){
   const file=new File([blob],name,{type:'text/calendar'});
   if(navigator.canShare({files:[file]})){try{await navigator.share({files:[file],title:'Programma gare O3TT'});shareStatus.textContent='File calendario condiviso.';return}catch(e){if(e.name==='AbortError')return}}
 }
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 shareStatus.textContent='File ICS scaricato. Aprilo/importalo nel calendario del dispositivo.';
}
// Public shared subscription: only authorised coaches publish via GitHub Actions.
// No GitHub token, secret or private data is stored or transmitted by this page.
const TEAM_URL='https://ant0n10barl3tta-o3tt.github.io/o3tt-calendario/o3tt-gare.ics';
const TEAM_WORKFLOW='https://github.com/ant0n10barl3tta-o3tt/o3tt-calendario/actions/workflows/calendar.yml';
let teamInfo=null,teamStatus,teamFeedback,teamCodeArea,teamFeedbackKind;
function teamIDs(){return unique(data.events.filter(e=>e.date?.startsWith(String(year))&&selected(e)).map(e=>e.id)).sort()}
function teamCode(){return JSON.stringify({year,ids:teamIDs()})}
function drawTeamStatus(){
 if(!teamStatus)return;
 if(teamFeedbackKind==='code')teamCodeArea.value=teamCode();
 const published=teamInfo?.seasons?.[String(year)],ids=teamIDs();
 if(!teamInfo){teamStatus.textContent='Stato del calendario condiviso non disponibile. Riprova dopo la pubblicazione su GitHub.';return}
 if(!published){teamStatus.textContent='Stagione '+year+' non ancora pubblicata.';return}
 const same=JSON.stringify([...published.ids].sort())===JSON.stringify(ids);
 const date=published.updatedAt?new Date(published.updatedAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'data non disponibile';
 teamStatus.textContent=(same?'✓ Il programma locale coincide con quello pubblicato.':'Le selezioni locali sono diverse dal programma pubblicato.')+' Ultima pubblicazione '+year+': '+date+' · '+published.ids.length+' competizioni.';
}
async function refreshTeam(){
 try{
   const r=await fetch('team-calendar.json',{cache:'no-store'});if(!r.ok)throw Error();
   const x=await r.json();if(x.version!==1||!x.seasons||typeof x.seasons!=='object'||!Object.values(x.seasons).every(s=>Array.isArray(s.ids)))throw Error();
   teamInfo=x;
 }catch{teamInfo=null}
 drawTeamStatus();
}
function teamFallback(text,message,kind){
 teamFeedbackKind=kind;teamCodeArea.value=text;teamCodeArea.hidden=false;teamCodeArea.focus();teamCodeArea.select();teamFeedback.textContent=message;
}
async function copyTeamCode(){
 const code=teamCode(),empty=!teamIDs().length;
 const message=empty?'Codice vuoto copiato: pubblicandolo rimuoverai tutte le gare di questa stagione dal calendario condiviso.':'Codice copiato. Apri GitHub, premi Run workflow e incollalo nel campo team_plan.';
 try{await navigator.clipboard.writeText(code);teamFeedback.textContent=message;teamCodeArea.hidden=true;teamFeedbackKind=null}
 catch{teamFallback(code,(empty?'Per svuotare la stagione pubblica questo codice. ':'')+'Copia il codice e incollalo nel campo team_plan di GitHub.', 'code')}
}
const teamMessage=()=> 'O3TT – Calendario gare della squadra. Sottoscrivi il calendario una volta per ricevere gli aggiornamenti.\n'+TEAM_URL+'\nSu iPhone: Calendario > Calendari > Aggiungi calendario > Aggiungi calendario con iscrizione. In Google Calendar da computer: Altri calendari > Da URL.';
async function copyTeamLink(){
 try{await navigator.clipboard.writeText(TEAM_URL);teamFeedback.textContent='Link copiato. Condividilo con i genitori.';teamCodeArea.hidden=true;teamFeedbackKind=null}
 catch{teamFallback(TEAM_URL,'Copia questo link e condividilo con i genitori.','link')}
}
async function shareTeamLink(){
 const text=teamMessage();
 if(navigator.share){try{await navigator.share({text});return}catch(e){if(e.name==='AbortError')return}}
 teamFallback(text,'Copia questo messaggio e invialo ai genitori.','link');
}
// Restricted, personal publisher. The token exists only in this page's closure.
// It is NEVER persisted, logged, copied, included in a URL or sent to myFITri.
const GITHUB_API='https://api.github.com/repos/ant0n10barl3tta-o3tt/o3tt-calendario';
const GITHUB_RUNS='https://github.com/ant0n10barl3tta-o3tt/o3tt-calendario/actions/runs/';
const TOKEN_PAGE='https://github.com/settings/personal-access-tokens/new';
const apiHeaders=()=>({'Accept':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'});
const equalIDs=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const publishedMatches=(info,request)=>equalIDs(info?.seasons?.[String(request.year)]?.ids,request.ids);
async function apiRequest(url,options={},fetcher=fetch){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
 try{return await fetcher(url,{...options,signal:controller.signal})}finally{clearTimeout(timer)}
}
async function submitTeamPlan(token,request,fetcher=fetch){
 const h={...apiHeaders(),'Authorization':'Bearer '+token,'Content-Type':'application/json'};
 const r=await apiRequest(GITHUB_API+'/actions/workflows/calendar.yml/dispatches',{
   method:'POST',headers:h,body:JSON.stringify({ref:'main',inputs:{team_plan:JSON.stringify(request),test_push:false},return_run_details:true}),
   cache:'no-store',credentials:'omit',redirect:'error'
 },fetcher);
 if(r.status===204)return {id:null};
 if(r.status===200){
   let body={};try{body=await r.json()}catch{}
   const id=String(body.workflow_run_id??'');return {id:/^\d{1,20}$/.test(id)?id:null};
 }
 const messages={401:'Autorizzazione scaduta o token non valido. Sblocca nuovamente la pubblicazione.',403:'Token non autorizzato o limite GitHub raggiunto. Controlla il permesso Actions: Read and write.',404:'Repository o workflow non accessibile con questo token.',422:'GitHub ha rifiutato il programma. Verifica stagione e selezioni.'};
 const err=Error(messages[r.status]||'GitHub ha restituito HTTP '+r.status+'. Controlla l’esecuzione prima di riprovare.');err.httpStatus=r.status;throw err;
}
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function initPublisher(section){
 // Lexical scope limits accidental exposure; page reload, sign-out or timer clear the credential.
 let token='',expires=0,expiryTimer=null,busy=false;
 const top=el('div',null,section);top.className='row o3-publish';
 const publish=el('button','Pubblica calendario squadra',top);publish.className='primary-publish';
 const lock=el('button','Blocca pubblicazione',top);lock.hidden=true;
 const state=el('p','Pubblicazione protetta. Sblocca per iniziare.',section);state.setAttribute('role','status');
 const job=el('a','Apri esecuzione GitHub',section);job.target='_blank';job.rel='noopener';job.hidden=true;
 const panel=el('details',null,section);el('summary','Accesso tecnico',panel);
 el('small','Usa un token GitHub fine-grained, limitato a questo repository e al permesso Actions in lettura/scrittura. Rimane in memoria per 30 minuti al massimo; non viene salvato nell’app.',panel);
 const create=el('a','Crea token su GitHub',panel);create.href=TOKEN_PAGE;create.target='_blank';create.rel='noopener';
 const label=el('label',null,panel);label.className='o3-token';el('span','Token personale GitHub',label);
 const input=el('input',null,label);input.type='password';input.autocomplete='off';input.spellcheck=false;input.autocapitalize='none';input.placeholder='github_pat_…';input.setAttribute('aria-label','Token personale GitHub');
 const enable=el('button','Sblocca pubblicazione',panel);
 const authStatus=el('p',null,panel);authStatus.setAttribute('role','status');
 function clear(reason){
   token='';expires=0;input.value='';if(expiryTimer!==null){clearTimeout(expiryTimer);expiryTimer=null}
   lock.hidden=true;enable.disabled=false;authStatus.textContent=reason||'Pubblicazione bloccata.';
   if(!busy)state.textContent='Pubblicazione protetta. Sblocca per iniziare.';
 }
 function unlocked(){if(token&&Date.now()<expires)return true;if(token)clear('Sessione scaduta.');return false}
 function authorize(){
   const value=input.value.trim();input.value='';
   if(!/^github_pat_[A-Za-z0-9_]{20,}$/.test(value)){authStatus.textContent='Inserisci un token fine-grained GitHub valido, non un token classico.';return}
   token=value;expires=Date.now()+30*60*1000;
   if(expiryTimer!==null)clearTimeout(expiryTimer);
   expiryTimer=setTimeout(()=>clear('Sessione scaduta. Sblocca nuovamente per pubblicare.'),30*60*1000);
   lock.hidden=false;enable.disabled=true;authStatus.textContent='Token caricato per questa sessione.';
   panel.open=false;state.textContent='Pubblicazione sbloccata. Premi Pubblica calendario squadra.';
 }
 enable.onclick=authorize;lock.onclick=()=>clear('Pubblicazione bloccata.');
 if(typeof window.addEventListener==='function')window.addEventListener('pagehide',()=>clear('Sessione terminata.'));
 function finish(text){state.textContent=text;busy=false;publish.disabled=false;}
 async function monitor(request,id){
   let runOK=false;
   for(let i=0;i<24;i++){
     if(id&&!runOK){
       try{
         const r=await apiRequest(GITHUB_API+'/actions/runs/'+id,{headers:apiHeaders(),cache:'no-store',credentials:'omit',redirect:'error'});
         if(r.ok){let x=await r.json();if(x.status==='completed'){
           if(x.conclusion!=='success'){await refreshTeam();finish(publishedMatches(teamInfo,request)?'Programma presente sul calendario pubblico; il workflow segnala però un errore. Controlla l’esecuzione.':'Pubblicazione non riuscita. Il programma precedente resta disponibile. Controlla l’esecuzione GitHub.');return}
           runOK=true;
         }}
       }catch{}
     }
     await refreshTeam();
     if(publishedMatches(teamInfo,request)){
       finish('✓ Programma '+request.year+' pubblicato ('+request.ids.length+' competizioni). I genitori riceveranno gli aggiornamenti secondo i tempi del loro calendario.');return
     }
     state.textContent=runOK?'Workflow completato. Attendo la pubblicazione su GitHub Pages…':'Pubblicazione in corso…';
     await pause(8000);
   }
   finish('Pubblicazione non ancora verificata. Aggiorna l’app e controlla lo stato prima di inviare nuovamente il programma.');
 }
 publish.onclick=async()=>{
   if(busy)return;
   if(!unlocked()){panel.open=true;input.focus();authStatus.textContent='Inserisci il token personale e premi Sblocca pubblicazione.';return}
   const request={year,ids:teamIDs()};
   if(publishedMatches(teamInfo,request)){state.textContent='Il programma selezionato risulta già pubblicato.';return}
   if(!confirm(request.ids.length?'Pubblicare '+request.ids.length+' competizioni della stagione '+request.year+' nel calendario pubblico della squadra?':'Svuotare il calendario condiviso per la stagione '+request.year+'? Le altre stagioni restano invariate.'))return;
   busy=true;publish.disabled=true;job.hidden=true;
   state.textContent='Invio del programma a GitHub…';
   try{
     const result=await submitTeamPlan(token,request);
     if(result.id){job.href=GITHUB_RUNS+result.id;job.hidden=false}
     state.textContent='Richiesta accettata da GitHub. Attendo il calendario pubblico…';
     await monitor(request,result.id);
   }catch(e){
     if(e.httpStatus===401||e.httpStatus===403||e.httpStatus===404)clear('Controlla token e permessi.');
     finish(e.httpStatus?e.message:'Connessione interrotta o risposta non verificabile. Controlla lo stato del programma o GitHub prima di riprovare.');
   }
 };
}
function initTeamCalendar(parent){
 const section=el('section',null,parent);section.className='o3-team';
 el('h3','Calendario condiviso della squadra',section);
 teamStatus=el('p','Verifica del programma pubblicato…',section);teamStatus.setAttribute('role','status');
 el('small','Il link mostra soltanto le gare pubblicate, è accessibile a chiunque lo conosca e si aggiorna durante le sincronizzazioni FITri. Le selezioni personali non vengono pubblicate automaticamente.',section);
 initPublisher(section);
 const manual=el('details',null,section);el('summary','Pubblicazione manuale di riserva',manual);
 let row=el('div',null,manual);row.className='row';
 const code=el('button','Copia programma da pubblicare',row);code.onclick=copyTeamCode;
 const git=el('a','Apri GitHub per pubblicare',row);git.href=TEAM_WORKFLOW;git.target='_blank';git.rel='noopener';
 el('small','Su GitHub: Run workflow → incolla il codice in team_plan → Run workflow. Per rimuovere tutte le gare di una stagione, pubblica la selezione vuota.',manual);
 row=el('div',null,section);row.className='row';
 for(const [text,fn] of [['Copia link calendario',copyTeamLink],['Condividi link ai genitori',shareTeamLink]]){
  const b=el('button',text,row);b.onclick=fn;
 }
 const wa=el('button','WhatsApp · link',row);wa.onclick=()=>window.open('https://wa.me/?text='+encodeURIComponent(teamMessage()),'_blank','noopener,noreferrer');
 const apple=el('a','Sottoscrivi su iPhone',row);apple.href=TEAM_URL.replace(/^https:/,'webcal:');
 teamFeedback=el('p',null,section);teamFeedback.setAttribute('role','status');
 teamCodeArea=el('textarea',null,section);teamCodeArea.readOnly=true;teamCodeArea.rows=5;teamCodeArea.hidden=true;teamCodeArea.setAttribute('aria-label','Codice o link da copiare');
}
function initPlanning(){
 const main=document.querySelector('main');
 $('fav').textContent='Le mie gare';
 searchRow=el('div');searchRow.className='row o3-search';
 $('filters').parentNode.parentNode.insertBefore(searchRow,$('filters').parentNode);
 const label=el('label',null,searchRow);el('span','Cerca',label);
 searchInput=el('input',null,label);searchInput.type='search';searchInput.placeholder='Gara o località';searchInput.setAttribute('aria-label','Cerca gara o località');searchInput.oninput=()=>{searchText=searchInput.value;render()};
 const reset=el('button','Cancella ricerca',searchRow);reset.onclick=()=>{searchText='';searchInput.value='';render()};
 planTools=el('section');planTools.className='o3-plan';main.insertBefore(planTools,$('count'));
 el('h2','Programma gare O3TT',planTools);planInfo=el('p',null,planTools);
 const actions=el('div',null,planTools);actions.className='row';
 for(const [text,fn] of [['Esporta calendario (.ics)',exportProgram],['Condividi',sharePlan],['WhatsApp',whatsappPlan],['Copia testo',copyPlan]]){
   const b=el('button',text,actions);b.onclick=fn;b.dataset.planAction='1';
 }
 shareStatus=el('p',null,planTools);shareStatus.setAttribute('role','status');
 shareArea=el('textarea',null,planTools);shareArea.readOnly=true;shareArea.hidden=true;shareArea.rows=10;shareArea.setAttribute('aria-label','Testo del programma gare');
 initTeamCalendar(planTools);
}
function renderPlanTools(){
 const rows=planRows(),n=rows.length;
 $('fav').textContent='Le mie gare'+(n?' ('+n+')':'');
 planTools.hidden=mode!=='fav';shareArea.hidden=true;shareStatus.textContent='';drawTeamStatus();
 if(mode==='fav'){
   const omitted=rows.flatMap(r=>r.races).filter(excluded).length;
   planInfo.textContent=n+' '+(n===1?'manifestazione salvata':'manifestazioni salvate')+' per '+year+'. Il programma comprende tutta la stagione, indipendentemente da filtri e ricerca. '+(omitted?'Le '+omitted+' competizioni annullate o non più presenti saranno escluse dal file ICS. ':'')+'L’esportazione è una copia, non si aggiorna automaticamente nel Calendario esterno.';
   for(const b of planTools.querySelectorAll('[data-plan-action]'))b.disabled=!n;
 }
}
function render(){
 let list=$('list');list.replaceChildren();
 const all=distinct(data.events).filter(e=>e.date?.startsWith(String(year)));
 const events=all.filter(e=>matchesSearch(e)&&(mode==='fav'?selected(e):(!future||e.date>=today())&&matchesFilters(e)&&(mode!=='due'||e.deadline&&deadlineDays(e)>=0&&e.status!=='Annullata'&&!e.missingFromSource)));
 const rows=groupRaces(events,e=>mode==='due'?e.deadline:e.date);
 renderPlanTools();
 $('count').textContent=rows.length+(rows.length===1?' manifestazione visualizzata':' manifestazioni visualizzate');
 if(!rows.length)el('p',mode==='fav'?'Nessuna gara nel programma con questa ricerca. Aggiungi le gare dalla vista Calendario.':data.events.length?'Nessuna manifestazione corrisponde ai filtri o alla ricerca.':'Nessun dato ufficiale acquisito. Consulta la fonte o importa il calendario.',list);
 let last='';
 for(const {key,races,sortDate} of rows){
  let month=sortDate.slice(0,7);if(month!==last){el('h2',new Intl.DateTimeFormat('it',{month:'long',year:'numeric'}).format(new Date(month+'-15T12:00:00')),list);last=month}
  let a=el('article',null,list), e=races[0];
  const dates=unique(races.flatMap(r=>[r.date,r.endDate])).sort();
  el('small',itDate(dates[0])+(dates.length>1?' – '+itDate(dates.at(-1)):'')+' · '+countdown(dates[0]),a);
  el('h3',e.eventTitle||e.title,a);el('div',unique(races.map(r=>[r.place,r.region].filter(Boolean).join(' · '))).join(' / ')||'Luogo da verificare',a);
  el('p',unique(races.flatMap(r=>[...values(r,'discipline'),...values(r,'types')])).join(' · '),a);
  let cats=unique(races.flatMap(r=>values(r,'categories')));
  el('div','Categorie: '+prettyCats(cats),a);
  let guideCats=unique(races.flatMap(r=>r.guideCategories||[]));if(guideCats.length)el('p','Categorie indicate nella guida della manifestazione (da verificare per singola gara): '+prettyCats(guideCats),a);
  if(races.some(r=>r.circuitCategoryScope))el('small','Il regolamento del circuito indica le categorie generali; verificare quelle della singola prova.',a);
  let ds=unique(races.map(deadlineLine));el('p','Iscrizioni: '+ds.join(' / '),a).className=races.some(r=>deadlineDays(r)!==null&&deadlineDays(r)>=0&&deadlineDays(r)<=7&&r.status!=='Annullata')?'warn':'';
  if(races.some(r=>r.circuitOnly))el('p','Prevista nel regolamento FITri; associazione myFITri e svolgimento da verificare.',a).className='warn';
  if(races.some(r=>r.missingFromSource))el('p','Uno o più record non presenti nell’ultima acquisizione: verificare.',a).className='warn';
  if(races.some(r=>r.status==='Annullata'))el('p',races.every(r=>r.status==='Annullata')?'MANIFESTAZIONE ANNULLATA':'Una competizione risulta annullata: verifica il dettaglio.',a).className='warn';
  let row=el('div',null,a);row.className='row';
  let ids=races.map(r=>r.id), allFav=ids.every(id=>favorites.includes(id));let fav=el('button',allFav?'✓ Nel programma – Rimuovi':'＋ Aggiungi al programma',row);fav.className=allFav?'selected-plan':'';fav.onclick=()=>toggleSelected(ids,!allFav);
  linkTo(row,'Fonte FITri','https://www.myfitri.it/calendario');
  for(const url of unique(races.map(r=>r.technicalGuide)))linkTo(row,'Guida tecnica',url);
  for(const url of unique(races.map(r=>r.circuitSource)))linkTo(row,'Regolamento circuito',url);
  let det=el('details',null,a);det.open=expanded.has(key);det.ontoggle=()=>{if(det.open)expanded.add(key);else expanded.delete(key)};el('summary','Dettaglio competizioni',det);
  for(const r of races){
    let box=el('div',null,det);box.className='competition';el('strong',r.title,box);el('div',itDate(r.date)+' · '+prettyCats(values(r,'categories')),box);el('small','Iscrizioni: '+deadlineLine(r)+' · '+(r.status||'Da verificare'),box);
    if(!r.circuitOnly)el('small',' · ID gara '+r.id,box);
    const choose=el('button',selected(r)?'✓ Nel programma – Rimuovi prova':'＋ Aggiungi prova',box);choose.onclick=()=>toggleSelected([r.id],!selected(r));
    if(r.deadline&&r.status!=='Annullata'&&!r.missingFromSource&&deadlineDays(r)>=0){let rb=el('button','Promemoria calendario',box);rb.onclick=()=>ics(r)}
  }
 }
 drawHistory();
 let age=data.updatedAt?(Date.now()-Date.parse(data.updatedAt))/3600000:Infinity;
 $('status').textContent='Ultima acquisizione valida: '+(data.updatedAt?new Date(data.updatedAt).toLocaleString('it-IT',{timeZone:'Europe/Rome'}):'mai')+(data.partial?' · dati parziali':'')+(age>36?' · ATTENZIONE: dati non aggiornati da oltre 36 ore':'');
}
function ics(e){let esc=s=>String(s).replace(/[\\;,]/g,'\\$&').replace(/\n/g,'\\n'),d=e.deadline.slice(0,10).replaceAll('-',''),s=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//O3TT//Gare//IT','BEGIN:VEVENT','UID:'+esc(e.id)+'-deadline@o3tt','DTSTAMP:'+new Date().toISOString().replace(/[-:]|\.\d{3}/g,''),'DTSTART;VALUE=DATE:'+d,'SUMMARY:'+esc('Scadenza iscrizioni: '+e.title),'DESCRIPTION:'+esc('Verificare orario sulla fonte FITri '+(e.url||''))];for(let n of [15,7,3,1])s.push('BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Scadenza iscrizioni','TRIGGER:-P'+n+'D','END:VALARM');s.push('END:VEVENT','END:VCALENDAR');let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([s.join('\r\n')+'\r\n'],{type:'text/calendar'}));a.download='scadenza.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
function validate(d){if(!Array.isArray(d.events)||!d.events.every(e=>typeof e.id==='string'&&typeof e.title==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(e.date)))throw Error('Formato non valido');return d}async function refresh(){try{let r=await fetch('calendar.json',{cache:'no-store'});if(!r.ok)throw Error();let d=validate(await r.json());if(d.updatedAt&&(!data.updatedAt||Date.parse(d.updatedAt)>=Date.parse(data.updatedAt))){data=d;store('dataset',data)}render()}catch{render();$('status').append(' · aggiornamento non riuscito; dati locali conservati')}}function profileList(){let p=$('profiles');p.replaceChildren();el('option','Profili salvati',p).value='';for(let k of Object.keys(profiles))el('option',k,p).value=k}for(let y=season-2;y<=season+2;y++)el('option',y,$('year')).value=y;$('year').value=year;$('year').onchange=()=>{year=Number($('year').value);store('yearV4',year);render()};$('clear').onclick=()=>{filters={};searchText='';if(searchInput)searchInput.value='';store('filters',filters);drawFilters();render()};$('save').onclick=()=>{let n=$('profileName').value.trim();if(n){profiles[n]=JSON.parse(JSON.stringify(filters));store('profiles',profiles);profileList()}};$('profiles').onchange=()=>{if($('profiles').value){filters=JSON.parse(JSON.stringify(profiles[$('profiles').value]));store('filters',filters);drawFilters();render()}};$('delete').onclick=()=>{delete profiles[$('profiles').value];store('profiles',profiles);profileList()};for(let k of ['all','due','fav'])$(k).onclick=()=>{mode=k;for(let j of ['all','due','fav'])$(j).classList.toggle('active',j===k);render()};$('refresh').onclick=()=>{refresh();refreshTeam()};$('import').onchange=async e=>{try{data=validate(JSON.parse(await e.target.files[0].text()));store('dataset',data);render()}catch{alert('File non valido')}};document.querySelector('main > details').open=false;el('small','Versione 4.6',document.querySelector('main'));let fl=el('label',null,$('year').parentNode.parentNode),fc=el('input',null,fl);fc.type='checkbox';fc.checked=future;fl.append(document.createTextNode('Solo gare future'));fc.onchange=()=>{future=fc.checked;store('futureV4',future);render()};let ul=el('label',null,$('filters').parentNode),uc=el('input',null,ul);uc.type='checkbox';uc.checked=includeUnknown;ul.append(document.createTextNode('Includi categorie da verificare'));uc.onchange=()=>{includeUnknown=uc.checked;store('includeUnknownV41',includeUnknown);render()};let gl=el('label',null,$('filters').parentNode),gc=el('input',null,gl);gc.type='checkbox';gc.checked=includeGuide;gl.append(document.createTextNode('Includi categorie indicate solo nella guida tecnica'));gc.onchange=()=>{includeGuide=gc.checked;store('includeGuideV42',includeGuide);render()};const css=el('style',null,document.head);css.textContent='article .competition{border-top:1px solid #444;margin-top:12px;padding-top:12px} .competition button{display:block;margin-top:8px} article h3{overflow-wrap:anywhere} article .row{align-items:center} .o3-search{margin:12px 0}.o3-search label{flex:1;min-width:180px}.o3-search input{flex:1;min-width:0;width:100%}.o3-plan{background:#222;border:1px solid #444;border-radius:8px;padding:12px;margin:12px 0}.o3-plan h2{margin:0 0 8px}.o3-plan p{margin:8px 0}.o3-plan textarea{width:100%;margin-top:8px;background:#141414;color:#eee;border:1px solid #555;padding:8px;font:inherit}.o3-team{border-top:1px solid #444;margin-top:16px;padding-top:12px}.o3-team .row{margin:10px 0;align-items:center}.o3-team .row a{padding:10px 0}.o3-publish{margin:12px 0}.primary-publish{background:#fbd400!important;color:#111!important;border-color:#fbd400!important;font-weight:700}.o3-token{display:flex;flex-direction:column;align-items:stretch;width:100%;margin:12px 0}.o3-token input{width:100%;min-width:0}.o3-team details a{display:inline-block;margin:8px 0}.selected-plan{border-color:#fbd400;color:#fbd400}button:disabled{opacity:.5;cursor:default}[hidden]{display:none!important}@media(max-width:500px){main{padding:12px}h1{font-size:21px}article{padding:12px}fieldset{min-width:0}button{min-height:44px}}';initPlanning();drawFilters();profileList();render();refresh();refreshTeam();if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js',{updateViaCache:'none'}).catch(()=>{});initPushPanel();

// Personal single-device notifications: public site never receives or stores secrets.
async function initPushPanel(){
 const main=document.querySelector('main'), panel=el('details',null,main);el('summary','Notifiche automatiche (configurazione)',panel);
 for(const p of main.querySelectorAll('details > p'))if(p.textContent.includes('Le notifiche push non sono attive'))p.textContent='I promemoria Calendario funzionano senza push. Per le notifiche automatiche apri il pannello Notifiche.';
 el('p','Scegli i filtri di interesse prima di configurare le notifiche. Senza filtri riceverai gli avvisi di tutte le gare. La configurazione è personale e va aggiornata se cambi i filtri; nessun dato è inviato a GitHub dall’app.',panel);
 const warning=el('p','Su iPhone apri l’app dalla schermata Home (iOS 16.4 o successivo).',panel);
 const status=el('p','Verifica compatibilità…',panel);status.setAttribute('role','status');
 if(!('serviceWorker'in navigator)||!('PushManager'in window)||!('Notification'in window)||!crypto.subtle){status.textContent='Push non disponibile in questo browser. Usa i promemoria Calendario.';return}
 const options=el('div',null,panel);const daysInputs=[15,7,3,1].map(n=>{let l=el('label',null,options),i=el('input',null,l);i.type='checkbox';i.checked=true;l.append(document.createTextNode(n+' giorni'));return [n,i]});
 const toggle=(label)=>{let l=el('label',null,options),i=el('input',null,l);i.type='checkbox';i.checked=true;l.append(document.createTextNode(label));return i};
 const ne=toggle('Nuove manifestazioni'),ch=toggle('Variazioni e annullamenti');
 const subscribe=el('button','Prepara dispositivo',panel),reset=el('button','Disattiva sottoscrizione locale',panel),copy=el('button','Copia configurazione privata',panel);subscribe.disabled=true;reset.disabled=true;copy.disabled=true;
 const secretLink=el('a','Apri GitHub Secrets',panel);secretLink.href='https://github.com/ant0n10barl3tta-o3tt/o3tt-calendario/settings/secrets/actions/new';secretLink.target='_blank';secretLink.rel='noopener';
 el('p','Copia la configurazione solo nel repository secret O3TT_PUSH_CONFIG. Non incollarla in chat, in un file pubblico o nei commenti. Dopo il salvataggio, esegui il workflow con test_push. Le impostazioni rimangono valide fino a una nuova configurazione.',panel);
 let pair,reg,sub,existing=false;
 const b64=bytes=>btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 async function prepare(){
   try{
    reg=await navigator.serviceWorker.ready;
    sub=await reg.pushManager.getSubscription();existing=!!sub;
    if(existing){status.textContent='Sottoscrizione già presente. Per modificarla, disattivala e prepara un nuovo dispositivo, quindi sostituisci il secret.';reset.disabled=false;subscribe.disabled=true;return}
    const k=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},true,['sign','verify']);
    const raw=await crypto.subtle.exportKey('raw',k.publicKey),jwk=await crypto.subtle.exportKey('jwk',k.privateKey);
    pair={raw,publicKey:b64(raw),privateKey:jwk.d};subscribe.disabled=false;reset.disabled=true;status.textContent='Pronto. Premi Prepara dispositivo per autorizzare il push.';
   }catch{status.textContent='Servizio push non disponibile. Riapri l’app installata.'}
 }
 subscribe.onclick=async()=>{if(!pair||!reg)return;subscribe.disabled=true;try{sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:new Uint8Array(pair.raw)});copy.disabled=false;reset.disabled=false;status.textContent='Dispositivo sottoscritto. Copia la configurazione privata e salvala in GitHub Secrets.'}catch{status.textContent='Autorizzazione non concessa o sottoscrizione non riuscita.';subscribe.disabled=false}};
 copy.onclick=async()=>{if(!sub||!pair)return;const cfg={subscription:sub.toJSON(),publicKey:pair.publicKey,privateKey:pair.privateKey,settings:{filters:JSON.parse(JSON.stringify(filters)),includeUnknown,includeGuide,days:daysInputs.filter(([,i])=>i.checked).map(([n])=>n),newEvents:ne.checked,changes:ch.checked}};try{await navigator.clipboard.writeText(JSON.stringify(cfg));status.textContent='Configurazione copiata. Incollala esclusivamente in GitHub Secrets: O3TT_PUSH_CONFIG.'}catch{status.textContent='Copia non consentita dal browser. Riprova dalla schermata Home.'}};
 reset.onclick=async()=>{if(!confirm('Disattivare questa sottoscrizione? Il secret GitHub dovrà essere sostituito o eliminato.'))return;try{await sub?.unsubscribe();sub=null;copy.disabled=true;pair=null;await prepare()}catch{status.textContent='Disattivazione non riuscita.'}};
 prepare();
}
