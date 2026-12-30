(()=>{try{
const createClient=window.supabase?.createClient;
const cfg=window.ULTRACOACH_CONFIG||{};const $=s=>document.querySelector(s);
let supabaseClient=null,session=null,autoSyncUser=null,syncPromise=null,allSyncPromise=null;
const configured=cfg.supabaseUrl&&cfg.supabaseAnonKey;
if(configured&&createClient){supabaseClient=createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);supabaseClient.auth.onAuthStateChange((_e,s)=>{session=s;render()});}else if(!createClient){const message=document.querySelector('#auth-message');if(message)message.textContent='Supabase-Bibliothek konnte nicht geladen werden. Bitte Internetverbindung prüfen und Seite neu laden.';}

function svgAxisMarkup({width,height,left,right,top,bottom,yMin,yMax,yTicks=5,yFormat=x=>String(Math.round(x)),xTicks=[],xTitle='Monat',yTitle=''}) {
 const plotH=height-top-bottom,plotW=width-left-right;
 const grid=Array.from({length:yTicks},(_,i)=>{const ratio=i/(yTicks-1),y=top+ratio*plotH,value=yMax-ratio*(yMax-yMin);return '<line x1="'+left+'" y1="'+y.toFixed(1)+'" x2="'+(width-right)+'" y2="'+y.toFixed(1)+'" stroke="#344657" stroke-width="1"/><text x="'+(left-9)+'" y="'+(y+4).toFixed(1)+'" text-anchor="end" fill="#a8b7c5" font-size="11">'+yFormat(value)+'</text>';}).join('');
 const x= xTicks.map(t=>'<line x1="'+t.x.toFixed(1)+'" y1="'+(height-bottom)+'" x2="'+t.x.toFixed(1)+'" y2="'+(height-bottom+4)+'" stroke="#8fa2b4"/><text x="'+t.x.toFixed(1)+'" y="'+(height-bottom+18)+'" text-anchor="middle" fill="#a8b7c5" font-size="11">'+t.label+'</text>').join('');
 const yMid=top+plotH/2;
 return grid+'<line x1="'+left+'" y1="'+top+'" x2="'+left+'" y2="'+(height-bottom)+'" stroke="#8fa2b4"/><line x1="'+left+'" y1="'+(height-bottom)+'" x2="'+(width-right)+'" y2="'+(height-bottom)+'" stroke="#8fa2b4"/>'+x+'<text x="'+(left+plotW/2)+'" y="'+(height-3)+'" text-anchor="middle" fill="#c0ccd6" font-size="11">'+xTitle+'</text>'+(yTitle?'<text transform="translate(13 '+yMid+') rotate(-90)" text-anchor="middle" fill="#c0ccd6" font-size="11">'+yTitle+'</text>':'');
}
function chartMonthLabel(value){const m=String(value||'').match(/^([0-9]{4})-([0-9]{2})/);return m?m[2]+'.'+m[1].slice(2):String(value||'');}
function chartDateTicks(points,xFor){if(!points.length)return[];const count=Math.min(5,points.length),indices=[...new Set(Array.from({length:count},(_,i)=>Math.round(i*(points.length-1)/(count-1||1))))];return indices.map(i=>({x:xFor(i),label:chartMonthLabel(points[i].date||points[i].month||points[i].r?.dateLabel)}));}

function bindChartInspection(root){if(!root)return;const svg=root.querySelector('svg');if(!svg)return;let tip=root.querySelector('.chart-inspection-tooltip');if(!tip){tip=document.createElement('div');tip.className='chart-inspection-tooltip';tip.setAttribute('role','status');tip.hidden=true;root.appendChild(tip);}const points=[...svg.querySelectorAll('circle')].filter(p=>p.querySelector('title'));if(!points.length)return;const show=(point,x,y)=>{tip.textContent=point.querySelector('title').textContent;tip.hidden=false;const rect=root.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(rect.width-190,x-rect.left+12))+'px';tip.style.top=Math.max(8,y-rect.top-42)+'px';};points.forEach(point=>{if(point.dataset.inspectBound)return;point.dataset.inspectBound='1';point.setAttribute('tabindex','0');point.setAttribute('role','img');point.setAttribute('aria-label',point.querySelector('title').textContent);point.addEventListener('pointerenter',e=>show(point,e.clientX,e.clientY));point.addEventListener('pointermove',e=>show(point,e.clientX,e.clientY));point.addEventListener('pointerleave',()=>{tip.hidden=true;});point.addEventListener('focus',()=>{const r=point.getBoundingClientRect();show(point,r.left+r.width/2,r.top);});point.addEventListener('blur',()=>{tip.hidden=true;});});}
function updateRaceCountdown(){const el=$("#race-countdown-days");if(!el)return;const target=new Date(2027,3,3);const today=new Date();today.setHours(0,0,0,0);el.textContent=String(Math.max(0,Math.ceil((target-today)/86400000)));}
function render(){const ok=!!session;$('#auth').hidden=ok;$('#app').hidden=!ok;$('#connection').textContent=ok?'Angemeldet':'Nicht verbunden';if(ok){updateRaceCountdown();loadCoachPlanStatus();loadDashboard();loadPerformanceDevelopment();loadGarminMetricsDevelopment();loadRunningDynamicsDevelopment();loadFitnessDevelopment();loadLoadRecovery();loadActivities();loadStrengthWorkouts();loadStrengthProgress();loadStrengthActivityMatches();loadMuscleMap();loadLatestCoachAnalysis();loadGoogleCalendarStatus();loadStravaStatus();loadWellnessProjectStatus();loadOpenAIBilling();if(autoSyncUser!==session.user.id){autoSyncUser=session.user.id;syncAllGarmin({silent:true});}}else{autoSyncUser=null;}}
async function auth(mode){const message=$('#auth-message'),form=$('#auth-form'),submit=form?.querySelector('button[type="submit"]'),signup=$('#signup');if(!supabaseClient){message.textContent='Die Supabase-Konfiguration fehlt. Bitte Seite neu laden oder Support kontaktieren.';return;}const email=$('#email').value.trim(),password=$('#password').value;if(!email||!password){message.textContent='Bitte E-Mail-Adresse und Passwort eingeben.';return;}if(submit)submit.disabled=true;if(signup)signup.disabled=true;message.textContent=mode==='signup'?'Konto wird erstellt …':'Anmeldung läuft …';try{const result=mode==='signup'?await supabaseClient.auth.signUp({email,password}):await supabaseClient.auth.signInWithPassword({email,password});if(result.error)throw result.error;session=result.data?.session||null;if(session){message.textContent='Anmeldung erfolgreich.';render();}else if(mode==='signup'){message.textContent='Konto wurde angelegt. Bitte bestätige deine E-Mail-Adresse und melde dich danach an.';}else{message.textContent='Anmeldung wurde angenommen, aber es wurde keine Sitzung zurückgegeben. Prüfe die E-Mail-Bestätigung deines Kontos und versuche es erneut.';}}catch(error){console.error('UltraCoach Auth:',error);message.textContent=error?.message||'Anmeldung fehlgeschlagen. Bitte erneut versuchen.';}finally{if(submit)submit.disabled=false;if(signup)signup.disabled=false;}}
$('#auth-form').addEventListener('submit',e=>{e.preventDefault();auth('login')});$('#signup').addEventListener('click',()=>auth('signup'));window.ULTRACOACH_BOOT_STATUS='Login-Handler aktiv';
$('#logout').addEventListener('click',async()=>{await supabaseClient?.auth.signOut();session=null;render()});
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.tabview').forEach(x=>x.hidden=x.id!==b.dataset.tab);if(b.dataset.tab==='runningmattes'){populateRunningMattesActivities();renderRunningMattesFeed();}}));
const OPENAI_BUDGET_KEY='ultracoach_openai_monthly_budget_usd';
function moneyUsd(value){return new Intl.NumberFormat('de-DE',{style:'currency',currency:'USD',minimumFractionDigits:4,maximumFractionDigits:4}).format(Number(value)||0);}
let openAIBillingPromise=null,openAIBillingLastFetch=0;
async function loadOpenAIBilling(force=false){
 const status=$('#openai-billing-status'),message=$('#openai-billing-message'),last=$('#openai-last-cost'),month=$('#openai-month-cost'),left=$('#openai-budget-left'),usage=$('#openai-last-usage'),period=$('#openai-month-period'),budgetInput=$('#openai-monthly-budget');
 if(!status||!session?.access_token||!cfg.apiBaseUrl)return;
 const budget=Number(localStorage.getItem(OPENAI_BUDGET_KEY)||0);if(budgetInput&&document.activeElement!==budgetInput)budgetInput.value=budget||'';
 const cacheKey='ultracoach_openai_billing_cache_v1';
 const cached=(()=>{try{return JSON.parse(localStorage.getItem(cacheKey)||'null')}catch{return null}})();
 const paint=data=>{
  status.textContent='Abrechnung verbunden';status.classList.add('green');
  month.textContent=moneyUsd(data.month_cost);period.textContent='Seit '+new Date(data.month_start).toLocaleDateString('de-DE')+' · '+data.reported_days+' Tageswerte';
  const latest=data.latest_analysis;
  if(latest?.estimated_cost!=null){last.textContent=moneyUsd(latest.estimated_cost);usage.textContent=(latest.model||'Modell')+' · '+(latest.usage?.input_tokens||0).toLocaleString('de-DE')+' Input / '+(latest.usage?.output_tokens||0).toLocaleString('de-DE')+' Output-Tokens';}
  else{last.textContent='–';usage.textContent='Für die letzte Analyse liegen noch keine Tokenwerte vor.';}
  if(budget>0){const remaining=budget-Number(data.month_cost||0);left.textContent=moneyUsd(remaining);left.style.color=remaining<0?'#ff9b9b':'';$('#openai-budget-caption').textContent=remaining<0?'Monatsbudget überschritten':'von '+moneyUsd(budget)+' Monatsbudget';}
  else{left.textContent='Nicht gesetzt';$('#openai-budget-caption').textContent='Eigenes Monatsbudget festlegen';}
  message.textContent='Monatskosten: offizielle OpenAI-Abrechnung. Die letzte Analyse wird anhand ihrer Tokenzahlen geschätzt. Abrechnungsdaten können zeitversetzt eintreffen.';
 };
 if(!force&&cached?.saved_at&&Date.now()-cached.saved_at<300000){paint(cached.data);return;}
 if(Date.now()-openAIBillingLastFetch<60000){if(cached?.data)paint(cached.data);message.textContent='Kostenabfrage wird zum Schutz vor API-Rate-Limits höchstens einmal pro Minute ausgeführt.';return;}
 if(openAIBillingPromise)return openAIBillingPromise;
 openAIBillingLastFetch=Date.now();
 openAIBillingPromise=(async()=>{
  status.textContent='Lade Kosten …';status.classList.remove('green');
  try{
   const r=await fetch(cfg.apiBaseUrl+'/api/v1/openai/billing',{headers:{Authorization:'Bearer '+session.access_token}});
   const data=await r.json();if(!r.ok)throw new Error(data.detail||data.message||data.error||('HTTP '+r.status));
   if(!data.configured){status.textContent='Admin-Key fehlt';last.textContent='–';month.textContent='–';left.textContent=budget?moneyUsd(budget)+' Budget':'–';message.textContent='Bitte OPENAI_ADMIN_KEY als Secret im Cloudflare Worker hinterlegen.';return;}
   if(data.error)throw new Error(data.detail||data.error);
   try{localStorage.setItem(cacheKey,JSON.stringify({saved_at:Date.now(),data}));}catch{}
   paint(data);
  }catch(e){
   status.textContent='Vorübergehend nicht abrufbar';
   if(cached?.data){paint(cached.data);status.textContent='Zwischengespeichert';message.textContent='Die letzte erfolgreiche Kostenabfrage wird angezeigt. OpenAI meldet aktuell: '+(e.message||'Rate Limit')+'. Erneuter automatischer Abruf frühestens in 5 Minuten.';}
   else message.textContent='OpenAI-Kosten konnten nicht geladen werden: '+(e.message||'Fehler')+'. Bitte in einigen Minuten erneut versuchen.';
  }finally{openAIBillingPromise=null;}
 })();
 return openAIBillingPromise;
}
$('#openai-budget-save')?.addEventListener('click',()=>{const value=Math.max(0,Number($('#openai-monthly-budget')?.value)||0);localStorage.setItem(OPENAI_BUDGET_KEY,String(value));loadOpenAIBilling();});
$('#openai-billing-refresh')?.addEventListener('click',()=>loadOpenAIBilling(true));
$('#check-api').addEventListener('click',async()=>{const el=$('#api-status');el.textContent='Prüfe Anmeldung …';if(!cfg.apiBaseUrl){el.textContent='Worker-URL fehlt';return;}if(!session?.access_token){el.textContent='Bitte erneut anmelden';return;}try{
 const api=await fetch(cfg.apiBaseUrl+'/api/v1/me',{headers:{Authorization:'Bearer '+session.access_token}});
 if(!api.ok){el.textContent='API-Anmeldung fehlgeschlagen ('+api.status+')';return;}
 const identity=await api.json();
 const {error}=await supabaseClient.from('profiles').upsert({id:session.user.id,display_name:session.user.email?.split('@')[0]||null}).select('id').single();
 if(error){el.textContent='API erreichbar; Datenbankfehler: '+error.message;return;}
 el.textContent='API + Datenbank verbunden · '+(identity.email||'Konto bestätigt');
 }catch(e){el.textContent='Verbindung fehlgeschlagen: '+(e.message||'Netzwerkfehler');}});


async function loadStravaStatus(){const status=$('#strava-status'),button=$('#strava-connect'),message=$('#strava-message');if(!status||!session?.access_token||!cfg.apiBaseUrl)return;try{const r=await fetch(cfg.apiBaseUrl+'/api/v1/strava/status',{headers:{Authorization:'Bearer '+session.access_token}});const data=await r.json();if(!r.ok)throw new Error(data.error||('HTTP '+r.status));status.textContent=data.connected?'Verbunden':'Noch nicht verbunden';status.classList.toggle('green',!!data.connected);if(button)button.textContent=data.connected?'Strava-Verbindung erneuern':'Strava verbinden';const syncButton=$('#strava-sync');if(syncButton)syncButton.hidden=!data.connected;const backfillButton=$('#strava-strength-preview');if(backfillButton)backfillButton.hidden=!data.connected;const importButton=$('#strava-strength-import');if(importButton)importButton.hidden=!data.connected;if(message)message.textContent=data.connected?'Strava ist mit UltraCoach verbunden. Künftige erkannte Arbeitswege und Krafttrainingsdetails können synchronisiert werden.':'Zugriff für Aktivitätsnamen, Pendelkennzeichen und Krafttrainingsbeschreibungen.';}catch(e){status.textContent='Status nicht abrufbar';if(message)message.textContent=e.message||'Unbekannter Fehler';}}

$('#strava-strength-preview')?.addEventListener('click',async()=>{
 const button=$('#strava-strength-preview'),output=$('#strava-strength-preview-result');
 if(!session?.access_token||!cfg.apiBaseUrl){if(output){output.hidden=false;output.textContent='Bitte melde dich erneut an.';}return;}
 button.disabled=true;button.textContent='Historische Krafttrainings werden geprüft …';
 if(output){output.hidden=false;output.textContent='Lese Strava-Aktivitäten vom 01.10. bis 31.12.2026 und gleiche sie mit Garmin ab. Es werden noch keine Daten in die Datenbank geschrieben.';}
 try{
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/strava/strength-backfill/preview',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});
  const data=await response.json();
  if(!response.ok)throw new Error([data.error,data.detail].filter(Boolean).join(' · ')||('HTTP '+response.status));
  const lines=['Historische Prüfung · '+(data.period||'Okt–Dez 2026'),'Garmin-Krafttrainings ohne vorhandenen Datensatz: '+data.garmin_missing,'Strava-Krafttrainings gefunden: '+data.strava_strength_activities,'Eindeutige Zuordnungen: '+data.matched,'Ohne eindeutige Zuordnung: '+data.unmatched,'',...(data.results||[]).map(x=>{const date=x.started_at?new Date(x.started_at).toLocaleString('de-DE'):'Datum unbekannt';return date+' — '+(x.matched?(x.strava_name||'Strava-Krafttraining')+(x.description?'\n  '+x.description:'')+(x.detail_error?'\n  Detailfehler: '+x.detail_error:''):'keine Zuordnung'+(x.reason?' ('+x.reason+')':''));}),'','Vorschau: Es wurden keine Daten in UltraCoach geändert.'];
  if(output)output.textContent=lines.join('\n');
 }catch(error){if(output)output.textContent='Historische Prüfung fehlgeschlagen: '+(error.message||'Unbekannter Fehler');}
 finally{button.disabled=false;button.textContent='Historische Krafttrainings prüfen · Okt–Dez 2026';}
});


$('#strava-strength-import')?.addEventListener('click',async()=>{
 const button=$('#strava-strength-import'),output=$('#strava-strength-preview-result');
 if(!session?.access_token||!cfg.apiBaseUrl){if(output){output.hidden=false;output.textContent='Bitte melde dich erneut an.';}return;}
 button.disabled=true;button.textContent='Strava-Details werden importiert …';
 if(output){output.hidden=false;output.textContent='Lese die Krafttrainings vom 23. und 24.12. aus Strava. Bereits vorhandene Sätze werden nicht überschrieben.';}
 try{
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/strava/strength-backfill/import',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});
  const data=await response.json();if(!response.ok)throw new Error([data.error,data.detail].filter(Boolean).join(' · ')||('HTTP '+response.status));
  const lines=['Strava-Krafttraining · '+data.period,'Garmin-Einheiten: '+data.garmin_sessions,'Strava-Krafttrainings: '+data.strava_strength_activities,'Importierte Übungen: '+data.imported_exercises,'Importierte Sätze: '+data.imported_sets,'',...(data.results||[]).map(x=>x.date+' — '+x.status+(x.exercise_count?' · '+x.exercise_count+' Übungen':'')+(x.sets?' · '+x.sets+' Sätze':'')+(x.strava_name?' · '+x.strava_name:'')+(x.description_excerpt?'\n  '+x.description_excerpt:'')+(x.error?'\n  '+x.error:''))];
  if(output)output.textContent=lines.join('\n');
  await Promise.all([loadStrengthWorkouts(),loadStrengthProgress(),loadActivities(),loadPerformanceDevelopment()]);
 }catch(error){if(output)output.textContent='Import fehlgeschlagen: '+(error.message||'Unbekannter Fehler');}
 finally{button.disabled=false;button.textContent='Strava-Übungen importieren · 23.–24.12.2026';}
});

$('#strava-connect')?.addEventListener('click',async()=>{const button=$('#strava-connect'),message=$('#strava-message');if(!session?.access_token){message.textContent='Bitte melde dich erneut an.';return;}button.disabled=true;message.textContent='Strava-Verbindung wird vorbereitet …';try{const r=await fetch(cfg.apiBaseUrl+'/api/v1/strava/connect',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});const data=await r.json();if(!r.ok)throw new Error(data.message||data.error||('HTTP '+r.status));location.assign(data.authorization_url);}catch(e){message.textContent='Verbindung konnte nicht gestartet werden: '+(e.message||'Unbekannter Fehler');button.disabled=false;}});


async function loadWellnessProjectStatus(){const status=$('#wellness-project-status'),button=$('#wellness-project-connect'),message=$('#wellness-project-message');if(!status||!session?.access_token||!cfg.apiBaseUrl)return;try{const r=await fetch(cfg.apiBaseUrl+'/api/v1/wellness/status',{headers:{Authorization:'Bearer '+session.access_token}});const data=await r.json();if(!r.ok)throw new Error(data.message||data.error||('HTTP '+r.status));status.textContent=data.connected?'Verbunden':'Noch nicht verbunden';status.classList.toggle('green',!!data.connected);if(button)button.textContent=data.connected?'Wellness-Project-Verbindung erneuern':'Wellness Project verbinden';if(message)message.textContent=data.connected?'Wellness Project ist verbunden. UltraCoach kann die dort gespeicherten Körpermesswerte künftig in die Wochenanalyse übernehmen.':'UltraCoach verwendet nur die lesende Messwert-Abfrage. Die allgemeine MCP-Freigabe kann weitere Funktionen umfassen und ist bei Wellness Project widerrufbar.';}catch(e){status.textContent='Status nicht abrufbar';if(message)message.textContent=e.message||'Unbekannter Fehler';}}
$('#wellness-project-connect')?.addEventListener('click',async()=>{const button=$('#wellness-project-connect'),message=$('#wellness-project-message');if(!session?.access_token){message.textContent='Bitte melde dich erneut an.';return;}button.disabled=true;message.textContent='Wellness-Project-Verbindung wird vorbereitet …';try{const r=await fetch(cfg.apiBaseUrl+'/api/v1/wellness/connect',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});const data=await r.json();if(!r.ok)throw new Error(data.message||data.error||('HTTP '+r.status));location.assign(data.authorization_url);}catch(e){message.textContent='Verbindung konnte nicht gestartet werden: '+(e.message||'Unbekannter Fehler');button.disabled=false;}});
async function syncStravaActivities({silent=true}={}){
 const button=$('#strava-sync'),message=$('#strava-message');
 if(!session?.access_token||!cfg.apiBaseUrl)return {ok:false,error:'Anmeldung oder API-Verbindung fehlt.'};
 if(!silent&&button){button.disabled=true;button.textContent='Synchronisiere …';}
 if(!silent&&message)message.textContent='Garmin-Aktivitäten werden mit Strava abgeglichen …';
 try{
  const r=await fetch(cfg.apiBaseUrl+'/api/v1/strava/sync',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});
  const data=await r.json();if(!r.ok)throw new Error(data.detail||data.error||('HTTP '+r.status));
  if(message&&(data.updated||!silent))message.textContent=data.message+(data.calendar_warning?' · Pendelerkennung eingeschränkt: '+data.calendar_warning:'');
  return {ok:true,...data};
 }catch(e){if(message&&!silent)message.textContent='Strava-Synchronisierung fehlgeschlagen: '+(e.message||'Unbekannter Fehler');return {ok:false,error:e.message||'Unbekannter Fehler'};}
 finally{if(button){button.disabled=false;button.textContent='Strava jetzt synchronisieren';}}
}
$('#strava-sync')?.addEventListener('click',async()=>{
 const message=$('#strava-message'),button=$('#strava-sync');
 button.disabled=true;button.textContent='Garmin wird aktualisiert …';
 try{
  const g=await syncRecentGarmin({silent:true,skipStrava:true});
  if(!g?.ok)throw new Error(g?.error||'Garmin-Synchronisierung fehlgeschlagen.');
  await syncStravaActivities({silent:false});
 }catch(e){message.textContent='Synchronisierung fehlgeschlagen: '+(e.message||'Unbekannter Fehler');}
 finally{button.disabled=false;button.textContent='Strava jetzt synchronisieren';}
});

async function loadGoogleCalendarStatus(){
 const status=$('#google-calendar-status'),button=$('#google-calendar-connect'),message=$('#google-calendar-message');
 if(!status||!session?.access_token||!cfg.apiBaseUrl)return;
 try{
  const r=await fetch(cfg.apiBaseUrl+'/api/v1/google/status',{headers:{Authorization:'Bearer '+session.access_token}});
  const data=await r.json();
  if(!r.ok)throw new Error(data.message||data.error||('HTTP '+r.status));
  if(!data.connected){status.textContent='Noch nicht verbunden';status.classList.remove('green');if(button)button.textContent='Google-Kalender verbinden';return;}
  const calendarsResponse=await fetch(cfg.apiBaseUrl+'/api/v1/google/calendars',{headers:{Authorization:'Bearer '+session.access_token}});
  const calendars=await calendarsResponse.json();
  if(!calendarsResponse.ok){
   const needsPermission=String(calendars.error||'').includes('403')||String(calendars.error||'').includes('scope');
   status.textContent='Verbunden · Kalenderfreigabe erweitern';
   status.classList.remove('green');
   if(message)message.textContent='Bitte Google-Kalender erneut verbinden und die zusätzliche Berechtigung zum Anzeigen deiner Kalender bestätigen.';
   if(button)button.textContent='Kalenderfreigabe erweitern';
   return;
  }
  const shifts=calendars.targets?.shifts,training=calendars.targets?.training;
  status.textContent=calendars.ready?'Verbunden · Dienste werden gelesen, Training wird beschrieben':'Verbunden · Kalenderzuordnung prüfen';
  status.classList.toggle('green',!!calendars.ready);
  if(message)message.textContent=(shifts?'Lesen: '+shifts.summary:'Kalender „Dienste / Urlaub“ nicht eindeutig gefunden')+' · '+(training?'Schreiben: '+training.summary:'Kalender „Training“ nicht eindeutig gefunden');
  if(button)button.textContent='Google-Kalender erneut verbinden';
  if(calendars.ready)loadCalendarPlanningPanel();
 }catch(e){status.textContent='Status nicht abrufbar';if(message)message.textContent=e.message||'Unbekannter Fehler';}
}
$('#google-calendar-connect')?.addEventListener('click',async()=>{
 const button=$('#google-calendar-connect'),status=$('#google-calendar-message');
 if(!session?.access_token){status.textContent='Bitte melde dich erneut an.';return;}
 button.disabled=true;status.textContent='Google-Verbindung wird vorbereitet …';
 try{
  const r=await fetch(cfg.apiBaseUrl+'/api/v1/google/connect',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});
  const data=await r.json();if(!r.ok)throw new Error(data.message||data.error||('HTTP '+r.status));
  location.assign(data.authorization_url);
 }catch(e){status.textContent='Verbindung konnte nicht gestartet werden: '+(e.message||'Unbekannter Fehler');button.disabled=false;}
});

if(!configured)$('#auth-message').textContent='Noch nicht eingerichtet: Supabase-Projekt und öffentliche Client-Konfiguration fehlen.';
render();


let dashboardMode='week';
async function loadGearWarnings(){
 const box=$('#gear-warning'),list=$('#gear-warning-list');if(!box||!list||!supabaseClient||!session)return;
 try{
  // Check recent Garmin runs even when they were imported before the gear-warning feature existed.
  const check=await fetch(cfg.apiBaseUrl+'/api/v1/garmin/gear/check',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}});
  const checkResult=await check.json();
  const {data,error}=await supabaseClient.from('activities').select('activity_type,started_at,raw_data,source_activity_id').eq('source','garmin').order('started_at',{ascending:false}).limit(1000);
  if(error)throw error;
  const missing=(data||[]).filter(row=>/run/i.test(String(row.activity_type||''))&&row.raw_data?.ultracoach_gear_check?.status==='missing');
  const failed=Number(checkResult.failed_count)||0;
  if(!check.ok&&failed===0)throw new Error(checkResult.message||checkResult.error||('HTTP '+check.status));
  list.innerHTML=missing.map(row=>{
   const date=new Date(row.started_at).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'});
   const name=row.raw_data?.activityName||'Laufeinheit';
   return '<li><strong>'+escapeHtml(name)+'</strong> · '+escapeHtml(date)+'</li>';
  }).join('');
  if(failed){
   const message=box.querySelector('p');if(message)message.textContent='Garmin-Schuhprüfung fehlgeschlagen: '+failed+' Aktivität(en) konnten nicht abgefragt werden. '+(checkResult.failed?.[0]?.reason||'Bitte später erneut synchronisieren.');
   box.hidden=false;return;
  }
  if(!missing.length){box.hidden=true;list.innerHTML='';return;}
  box.hidden=false;
 }catch(e){
  console.warn('Garmin gear warnings could not be loaded',e);
  const message=box.querySelector('p');if(message)message.textContent='Die Schuhzuordnung konnte gerade nicht geprüft werden. Bitte synchronisiere Garmin erneut.';
  box.hidden=false;
 }
}


let fitnessRange='all';
async function loadFitnessDevelopment(){
 const root=$('#fitness-development');if(!root||!supabaseClient||!session)return;
 const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 try{
  let rows=[],offset=0;
  while(true){
   const {data,error}=await supabaseClient.from('activities').select('started_at,duration_seconds,avg_hr,activity_type,raw_data,source').order('started_at',{ascending:true}).range(offset,offset+999);
   if(error)throw error;
   rows.push(...(data||[]));if(!data||data.length<1000)break;offset+=1000;if(offset>10000)break;
  }
  // Activities are Garmin-only in the current dataset; guard against accidental duplicate imports.
  const seen=new Set(),unique=rows.filter(a=>{
   const key=[a.started_at,a.activity_type,a.duration_seconds].join('|');
   if(seen.has(key))return false;seen.add(key);return true;
  });
  const berlinDay=value=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));
  const dayLoads=new Map();
  let hrCount=0,estimatedCount=0;
  for(const a of unique){
   const duration=Number(a.duration_seconds||0);if(!(duration>0)||!a.started_at)continue;
   const type=String(a.activity_type||'').toLowerCase();
   let sportFactor=1;
   if(/cycl|bik|ride|rowing/.test(type))sportFactor=.85;
   else if(/swim/.test(type))sportFactor=.8;
   else if(/hiking|walking|casual_walk/.test(type))sportFactor=.68;
   else if(/strength|weight|fitness_equipment|hiit|indoor_cardio/.test(type))sportFactor=.68;
   else if(/yoga|pilates|stretch/.test(type))sportFactor=.38;
   else if(/run|running|treadmill|ultra_run/.test(type))sportFactor=1;
   else sportFactor=.55;
   const hr=Number(a.avg_hr||0);
   let intensity=.88;
   if(hr>35&&hr<202){const ratio=Math.max(.35,Math.min(.98,hr/202));intensity=.5+1.5*Math.pow(ratio,2.5);hrCount++;}
   else estimatedCount++;
   const points=(duration/60)*intensity*sportFactor;
   const key=berlinDay(a.started_at);dayLoads.set(key,(dayLoads.get(key)||0)+points);
  }
  if(!dayLoads.size)throw new Error('Keine verwertbaren Trainingszeiten gefunden.');
  const first=new Date(Math.min(...[...dayLoads.keys()].map(x=>Date.parse(x+'T12:00:00Z'))));
  const todayKey=berlinDay(new Date()),last=new Date(todayKey+'T12:00:00Z');
  const days=Math.max(1,Math.round((last-first)/86400000)+1);
  let ctl=0,atl=0,series=[];
  for(let i=0;i<days;i++){
   const d=new Date(first.getTime()+i*86400000),key=d.toISOString().slice(0,10),load=dayLoads.get(key)||0;
   ctl+=(load-ctl)*(1-Math.exp(-1/42));
   atl+=(load-atl)*(1-Math.exp(-1/7));
   if(i%7===0||i===days-1)series.push({date:key,fitness:ctl,fatigue:atl,form:ctl-atl});
  }
  const current=series[series.length-1];
  set('#fitness-score',current.fitness.toFixed(1).replace('.',','));
  set('#fitness-fatigue',current.fatigue.toFixed(1).replace('.',','));
  set('#fitness-form',(current.form>=0?'+':'')+current.form.toFixed(1).replace('.',','));
  fitnessStatusMetrics.fitness=current.fitness;fitnessStatusMetrics.fatigue=current.fatigue;refreshFitnessStatus();
  set('#fitness-score-sub','42-Tage-Mittel · '+unique.length.toLocaleString('de-DE')+' Aktivitäten seit '+first.toLocaleDateString('de-DE',{month:'2-digit',year:'numeric',timeZone:'UTC'}));
  set('#fitness-coverage',first.toLocaleDateString('de-DE',{month:'short',year:'numeric',timeZone:'UTC'})+' – heute');
  const chart=$('#fitness-history-chart');
  const renderChart=()=>{
   const years=fitnessRange==='all'?null:Number(fitnessRange),cutoff=years?Date.now()-years*365.25*86400000:0;
   const points=series.filter(p=>Date.parse(p.date+'T12:00:00Z')>=cutoff);
   if(points.length<2){chart.innerHTML='<p class="muted">Für diesen Zeitraum liegen zu wenige Datenpunkte vor.</p>';return;}
   const w=760,h=250,L=62,R=20,T=22,B=52,rawMin=Math.min(...points.map(p=>p.fitness)),rawMax=Math.max(...points.map(p=>p.fitness)),span=Math.max(2,rawMax-rawMin),yMin=Math.max(0,Math.floor((rawMin-span*.12)/5)*5),yMax=Math.ceil((rawMax+span*.12)/5)*5;
   const xFor=i=>L+i/(points.length-1)*(w-L-R),yFor=v=>h-B-(v-yMin)/(yMax-yMin)*(h-T-B);
   const coords=points.map((p,i)=>({x:xFor(i),y:yFor(p.fitness)}));
   const line=coords.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
   const area='M '+coords[0].x+' '+(h-B)+' L '+coords.map(p=>p.x+' '+p.y).join(' L ')+' L '+coords[coords.length-1].x+' '+(h-B)+' Z';
   const ticks=chartDateTicks(points,xFor);
   chart.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="Fitness-Verlauf mit Monats- und Fitnessachsen">'+svgAxisMarkup({width:w,height:h,left:L,right:R,top:T,bottom:B,yMin,yMax,yTicks:5,yFormat:v=>v.toFixed(0),xTicks:ticks,xTitle:"Monat",yTitle:"Fitness-Punkte"})+'<defs><linearGradient id="fitnessFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#a9dfc2" stop-opacity=".3"/><stop offset="1" stop-color="#a9dfc2" stop-opacity="0"/></linearGradient></defs><path d="'+area+'" fill="url(#fitnessFill)"/><polyline points="'+line+'" fill="none" stroke="#a9dfc2" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>'+coords.map((p,i)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="5" fill="#d9f4e5" stroke="#173b32" stroke-width="2"><title>'+points[i].date+': Fitness '+points[i].fitness.toFixed(1)+'</title></circle>').join('')+'</svg>';bindChartInspection(chart);
  };
  root.querySelectorAll('[data-fitness-range]').forEach(b=>b.classList.toggle('active',b.dataset.fitnessRange===fitnessRange));
  root.querySelectorAll('[data-fitness-range]').forEach(b=>{if(!b.dataset.bound){b.dataset.bound='1';b.addEventListener('click',()=>{fitnessRange=b.dataset.fitnessRange;root.querySelectorAll('[data-fitness-range]').forEach(x=>x.classList.toggle('active',x===b));renderChart();});}});
  renderChart();
  set('#fitness-history-note','Wöchentliche Messpunkte · tägliche Belastung wird mit 42 Tagen geglättet. '+hrCount.toLocaleString('de-DE')+' Einheiten mit Puls, '+estimatedCount.toLocaleString('de-DE')+' ohne Puls (geschätzt).');
  // Parse Garmin payloads, which may be stored as JSON objects or serialized JSON.
  const healthResult=await supabaseClient.from('garmin_health_data').select('metric_type,period_start,payload').order('period_start',{ascending:false}).limit(80);
  if(healthResult.error)throw healthResult.error;
  const unpack=value=>{if(typeof value==='string'){try{return JSON.parse(value)}catch{return null}}return value;};
  const items=(healthResult.data||[]).flatMap(row=>{const p=unpack(row.payload);if(Array.isArray(p))return p;if(p?.data&&Array.isArray(p.data))return p.data;if(p?.hrvSummaries&&Array.isArray(p.hrvSummaries))return p.hrvSummaries;return p?[p]:[];}).filter(Boolean);
  const sleep=items.filter(x=>x.sleepTimeSeconds>0).sort((a,b)=>Number(b.sleepEndTimestampGMT||b.id||0)-Number(a.sleepEndTimestampGMT||a.id||0))[0];
  const sleepScore=Number(sleep?.sleepScores?.overall?.value);
  const sleepHours=Number(sleep?.sleepTimeSeconds)/3600;
  const hrvItems=items.filter(x=>x.lastNightAvg!=null||x.weeklyAvg!=null).sort((a,b)=>String(b.calendarDate||'').localeCompare(String(a.calendarDate||'')));
  const hrv=hrvItems.length?Number(hrvItems[0].lastNightAvg??hrvItems[0].weeklyAvg):null;
  const hrvBase=hrvItems.length?Number(hrvItems[0].weeklyAvg??hrvItems[0].lastNightAvg):null;
  const daily=items.filter(x=>x.heartRate?.restingValue!=null).sort((a,b)=>String(b.calendarDate||'').localeCompare(String(a.calendarDate||'')));
  const rhr=daily.length?Number(daily[0].heartRate.restingValue):null;
  const batteryItems=items.filter(x=>x.bodyBatteryValuesArray||x.latestValue!=null);
  const battery=batteryItems.flatMap(x=>x.bodyBatteryValuesArray||[]).sort((a,b)=>Number(b[0])-Number(a[0]))[0];
  const bb=battery?Number(battery[1]):(daily[0]?.bodyBattery?.latestValue!=null?Number(daily[0].bodyBattery.latestValue):null);
  set('#fitness-sleep',Number.isFinite(sleepHours)?sleepHours.toFixed(1).replace('.',',')+' h'+(Number.isFinite(sleepScore)?' · '+sleepScore+'/100':''):'–');
  set('#fitness-hrv',Number.isFinite(hrv)?Math.round(hrv)+' ms':'–');
  set('#fitness-rhr',Number.isFinite(rhr)?Math.round(rhr)+' bpm':'–');
  set('#fitness-bb',Number.isFinite(bb)?Math.round(bb)+'/100':'–');
  const readinessParts=[];
  if(Number.isFinite(sleepScore))readinessParts.push({value:sleepScore,weight:.4});
  if(Number.isFinite(bb))readinessParts.push({value:bb,weight:.3});
  if(Number.isFinite(hrv)&&Number.isFinite(hrvBase)&&hrvBase>0)readinessParts.push({value:Math.max(0,Math.min(100,100- Math.abs(hrv-hrvBase)/hrvBase*100)),weight:.15});
  if(Number.isFinite(rhr)&&daily.length>1){const base=daily.slice(1,Math.min(8,daily.length)).map(x=>Number(x.heartRate.restingValue)).filter(Number.isFinite);if(base.length){const mean=base.reduce((a,b)=>a+b,0)/base.length;readinessParts.push({value:Math.max(0,Math.min(100,100-Math.max(0,rhr-mean)*4)),weight:.15});}}
  if(readinessParts.length>=2){const score=readinessParts.reduce((s,x)=>s+x.value*x.weight,0)/readinessParts.reduce((s,x)=>s+x.weight,0);fitnessStatusMetrics.readiness=score;set('#fitness-readiness-score',Math.round(score)+'/100');refreshFitnessStatus();}
  else {fitnessStatusMetrics.readiness=null;set('#fitness-readiness-score','–');refreshFitnessStatus();}
  const healthDates=(healthResult.data||[]).map(x=>x.period_start).sort();
  const firstHealth=healthDates[0],lastHealth=healthDates[healthDates.length-1];
  set('#fitness-readiness-note',healthDates.length?'Garmin-Gesundheitsdaten vorhanden: '+firstHealth+' bis '+lastHealth+'. Die Erholungsdaten reichen derzeit deutlich weniger weit zurück als die Trainingshistorie; Schlaffenster werden unabhängig von der Uhrzeit gewertet.':'Noch keine Garmin-Gesundheitsdaten vorhanden.');
 }catch(e){
  console.warn('UltraCoach Fitness konnte nicht geladen werden',e);
  set('#fitness-coverage','Fehler bei der Auswertung');
  $('#fitness-history-chart').innerHTML='<p class="muted">Fitness-Verlauf nicht verfügbar: '+escapeHtml(e.message||'Fehler')+'</p>';
 }
}

async function loadPerformanceDevelopment(){
 const paceEl=$('#perf-z2-pace'),hrEl=$('#perf-z2-hr'),volEl=$('#perf-volume'),chart=$('#perf-z2-chart'),volChart=$('#perf-volume-chart'),note=$('#perf-note');
 if(!paceEl||!supabaseClient||!session)return;
 try{
  const since=new Date(Date.now()-183*86400000).toISOString();let rows=[],offset=0;
  while(true){const {data,error}=await supabaseClient.from('activities').select('started_at,duration_seconds,distance_m,avg_hr,avg_pace_seconds_per_km,elevation_gain_m,activity_type,raw_data').gte('started_at',since).order('started_at',{ascending:true}).range(offset,offset+999);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<1000)break;offset+=1000;if(offset>10000)break;}
  const runs=rows.filter(a=>/run|running|trail_run|treadmill/i.test(String(a.activity_type||''))&&Number(a.distance_m)>1000&&Number(a.duration_seconds)>300&&Number(a.avg_hr)>0);
  const z2=runs.filter(a=>Number(a.avg_hr)<=151&&Number(a.avg_pace_seconds_per_km)>0);
  const fmtP=s=>{if(!Number.isFinite(s)||s<=0)return'–';const n=Math.round(s),m=Math.floor(n/60),sec=n%60;return m+':'+String(sec).padStart(2,'0')+' min/km';};
  const avg=arr=>{const valid=arr.filter(a=>Number(a.distance_m)>0&&Number(a.duration_seconds)>0);const distance=valid.reduce((n,a)=>n+Number(a.distance_m),0),duration=valid.reduce((n,a)=>n+Number(a.duration_seconds),0);return distance>0?duration/(distance/1000):null;};
  const avgHr=arr=>{const valid=arr.filter(a=>Number(a.duration_seconds)>0);const duration=valid.reduce((n,a)=>n+Number(a.duration_seconds),0);return duration>0?valid.reduce((n,a)=>n+Number(a.avg_hr)*Number(a.duration_seconds),0)/duration:null;};
  const latest=z2.filter(a=>Date.parse(a.started_at)>=Date.now()-28*86400000),latestP=avg(latest),latestH=avgHr(latest);
  paceEl.textContent=fmtP(latestP);hrEl.textContent=latestH?Math.round(latestH)+' bpm':'–';
  const recent=runs.filter(a=>Date.parse(a.started_at)>=Date.now()-28*86400000),prior=runs.filter(a=>Date.parse(a.started_at)>=Date.now()-56*86400000&&Date.parse(a.started_at)<Date.now()-28*86400000);
  const recentKm=recent.reduce((n,a)=>n+Number(a.distance_m||0),0)/1000,priorKm=prior.reduce((n,a)=>n+Number(a.distance_m||0),0)/1000;
  volEl.textContent=recentKm.toFixed(1).replace('.',',')+' km';$('#perf-volume-sub').textContent='Vorperiode: '+priorKm.toFixed(1).replace('.',',')+' km'+(priorKm?' · '+(recentKm>=priorKm?'+':'')+((recentKm-priorKm)/priorKm*100).toFixed(0)+' %':'');
  const coord=(a,k)=>{const v=Number(a.raw_data?.[k]);return Number.isFinite(v)?v:null;};
  const distance=(lat1,lon1,lat2,lon2)=>{const rad=x=>x*Math.PI/180,R=6371000,dLat=rad(lat2-lat1),dLon=rad(lon2-lon1),h=Math.sin(dLat/2)**2+Math.cos(rad(lat1))*Math.cos(rad(lat2))*Math.sin(dLon/2)**2;return 2*R*Math.asin(Math.sqrt(h));};
  const routeData=runs.map(a=>({...a,slat:coord(a,'startLatitude'),slon:coord(a,'startLongitude'),elat:coord(a,'endLatitude'),elon:coord(a,'endLongitude'),pace:Number(a.duration_seconds)/(Number(a.distance_m)/1000),elev:Number(a.elevation_gain_m)})).filter(a=>[a.slat,a.slon,a.elat,a.elon,a.pace,a.elev].every(Number.isFinite)&&a.pace>0);
  const sameRoute=(x,y)=>{
   const start=distance(x.slat,x.slon,y.slat,y.slon),end=distance(x.elat,x.elon,y.elat,y.elon);
   const distDiff=Math.abs(x.distance_m-y.distance_m)/Math.max(x.distance_m,y.distance_m);
   const elevDiff=Math.abs(x.elev-y.elev),elevLimit=Math.max(35,Math.max(x.elev,y.elev)*.3);
   return start<=350&&end<=350&&distDiff<=.15&&elevDiff<=elevLimit;
  };
  const comparisons=[];
  for(const current of routeData){
   const priorMatches=routeData.filter(old=>Date.parse(old.started_at)<Date.parse(current.started_at)&&Math.abs(Number(old.avg_hr)-Number(current.avg_hr))<=5&&sameRoute(current,old));
   if(!priorMatches.length)continue;
   priorMatches.sort((x,y)=>{
    const hrX=Math.abs(Number(x.avg_hr)-Number(current.avg_hr)),hrY=Math.abs(Number(y.avg_hr)-Number(current.avg_hr));
    if(hrX!==hrY)return hrX-hrY;
    return Date.parse(y.started_at)-Date.parse(x.started_at);
   });
   const previous=priorMatches[0],delta=current.pace-previous.pace;
   comparisons.push({current,previous,delta,hrDelta:Number(current.avg_hr)-Number(previous.avg_hr)});
  }
  comparisons.sort((x,y)=>Date.parse(x.current.started_at)-Date.parse(y.current.started_at));
  const recentComparisons=comparisons.slice(-12).reverse();
  if(!recentComparisons.length){
   chart.innerHTML='<p class="muted">Noch keine zwei Läufe auf vergleichbarer Strecke mit nahezu gleichem Durchschnittspuls (±5 bpm). Sobald sich eine Strecke wiederholt, erscheint hier der direkte Vergleich.</p>';
  }else{
   chart.innerHTML=recentComparisons.map(c=>{
    const date=new Date(c.current.started_at).toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'2-digit'});
    const route=(c.current.raw_data?.locationName||'gleiche Start-/Zielpunkte')+' · '+(Number(c.current.distance_m)/1000).toFixed(1).replace('.',',')+' km';
    const faster=c.delta< -1,slower=c.delta>1,deltaText=(faster?'−':slower?'+':'±')+fmtP(Math.abs(c.delta)).replace(' min/km','');
    const status=faster?'schneller':slower?'langsamer':'praktisch gleich';
    return '<div class="perf-route-row"><div><strong>'+escapeHtml(date)+' · '+escapeHtml(route)+'</strong><small>Ø HF '+c.current.avg_hr+' vs. '+c.previous.avg_hr+' bpm · vorher '+fmtP(c.previous.pace)+'</small></div><b class="'+(faster?'good':slower?'warn':'')+'">'+deltaText+'<small>'+status+'</small></b></div>';
   }).join('');
  }
  const volumeMonths=new Map();for(const a of runs){const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit'}).format(new Date(a.started_at));volumeMonths.set(key,(volumeMonths.get(key)||0)+Number(a.distance_m||0)/1000);}
  const vm=[...volumeMonths.entries()].sort((a,b)=>a[0].localeCompare(b[0])).slice(-6);
  const volumeMax=Math.max(1,...vm.map(x=>x[1]));volChart.innerHTML=vm.length?vm.map(([m,km])=>'<div class="perf-volume-row"><span>'+chartMonthLabel(m)+'</span><div><i style="width:'+Math.max(2,Math.min(100,km/volumeMax*100))+'%"></i></div><strong>'+km.toFixed(0)+' km</strong></div>').join('')+'<div class="recovery-scale perf-volume-scale"><span>0 km</span>'+[.25,.5,.75,1].map(p=>'<span>'+Math.round(volumeMax*p)+' km</span>').join('')+'</div><p class="chart-axis-caption">X-Achse: Laufkilometer pro Monat</p>':'<p class="muted">Keine Laufdaten im Zeitraum.</p>';
  note.textContent='Vergleichsregeln: Start und Ziel jeweils höchstens 350 m entfernt, Distanz maximal 15 % Unterschied, Höhenmeter maximal 30 % bzw. mindestens 35 m Unterschied und Durchschnittspuls ±5 bpm. Pace aus Gesamtzeit / Distanz. '+comparisons.length+' passende Wiederholungsvergleiche aus '+routeData.length+' Läufen; gleiche Richtung wird vorausgesetzt. Wetter, Untergrund und Schichtmüdigkeit sind nicht normalisiert.';
 }catch(e){chart.innerHTML='<p class="muted">Leistungsentwicklung nicht verfügbar: '+escapeHtml(e.message||'Fehler')+'</p>';}
}


async function loadGarminMetricsDevelopment(){
 const root=$('#garmin-metrics-development');if(!root||!supabaseClient||!session)return;
 const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 const fmt=(n,d=1)=>Number.isFinite(n)?n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d}):'–';
 const median=arr=>{const v=arr.filter(Number.isFinite).sort((a,b)=>a-b);if(!v.length)return null;const m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2;};
 const val=(a,k)=>{const raw=a.raw_data?.[k];if(raw==null||raw==='')return null;const n=Number(raw);return Number.isFinite(n)?n:null;};
 const dateKey=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit'}).format(new Date(d));
 const pace=s=>{if(!Number.isFinite(s)||s<=0)return'–';const n=Math.round(1000/s*60);return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')+' min/km';};
 try{
  let rows=[],offset=0;
  while(true){const {data,error}=await supabaseClient.from('activities').select('started_at,duration_seconds,distance_m,avg_hr,avg_pace_seconds_per_km,elevation_gain_m,activity_type,raw_data').eq('source','garmin').order('started_at',{ascending:true}).range(offset,offset+999);if(error)throw error;rows.push(...(data||[]));if(!data||data.length<1000)break;offset+=1000;if(offset>=10000)break;}
  const runs=rows.filter(a=>/run|running|trail_run|treadmill|ultra_run/i.test(String(a.activity_type||''))&&Number(a.distance_m)>1000);
  const recent=runs.filter(a=>Date.parse(a.started_at)>=Date.now()-90*86400000);
  const latest=key=>[...runs].reverse().find(a=>val(a,key)!=null);
  const latestV=latest('vO2MaxValue'),latestLT=latest('lactateThresholdBpm'),latestResp=latest('avgRespirationRate');
  set('#gm-vo2',latestV?fmt(val(latestV,'vO2MaxValue'),1):'–');set('#gm-vo2-sub',latestV?new Date(latestV.started_at).toLocaleDateString('de-DE')+' · '+runs.filter(a=>val(a,'vO2MaxValue')!=null).length+' Läufe':'Keine Werte importiert');
  set('#gm-lt',latestLT?Math.round(val(latestLT,'lactateThresholdBpm'))+' bpm':'–');set('#gm-lt-sub',latestLT?pace(val(latestLT,'lactateThresholdSpeed'))+' · '+new Date(latestLT.started_at).toLocaleDateString('de-DE'):'Nur historische Schwellenwerte');
  set('#gm-resp',latestResp?fmt(val(latestResp,'avgRespirationRate'),1)+' /min':'–');set('#gm-resp-sub',latestResp?new Date(latestResp.started_at).toLocaleDateString('de-DE')+' · zuletzt verfügbar':'Keine aktuellen Werte');
  const loadRows=recent.filter(a=>val(a,'activityTrainingLoad')!=null),loadSum=loadRows.reduce((n,a)=>n+val(a,'activityTrainingLoad'),0);
  set('#gm-load',loadRows.length?fmt(loadSum,0):'–');set('#gm-load-sub',loadRows.length+' Läufe mit Garmin-Trainingsbelastung · 90 Tage');
  const monthMap=new Map();
  for(const a of runs){const k=dateKey(a.started_at);if(!monthMap.has(k))monthMap.set(k,{vo2:[],load:[],n:0});const m=monthMap.get(k);m.n++;for(const [field,key] of [['vo2','vO2MaxValue'],['load','activityTrainingLoad']]){const n=val(a,key);if(n!=null)m[field].push(n);}}
  const months=[...monthMap.entries()].sort((x,y)=>x[0].localeCompare(y[0])).slice(-18);
  const renderTrend=(id,field,label,unit,digits)=>{const pts=months.map(([month,m])=>({month,value:median(m[field]),n:m[field].length})).filter(p=>p.value!=null);const el=$(id);if(!el)return;if(pts.length<2){el.innerHTML='<p class="muted">Noch nicht genügend Monatswerte für einen Verlauf.</p>';return;}const W=720,H=245,L=68,R=20,T=22,B=52,vs=pts.map(p=>p.value),lo=Math.min(...vs),hi=Math.max(...vs),span=Math.max(hi-lo,.5),min=Math.max(0,lo-span*.15),max=hi+span*.15,xFor=i=>L+i*(W-L-R)/(pts.length-1),yFor=v=>H-B-(v-min)/(max-min)*(H-T-B),xy=pts.map((p,i)=>({x:xFor(i),y:yFor(p.value)})),ticks=chartDateTicks(pts.map(p=>({month:p.month})),xFor);el.innerHTML='<svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="'+label+' Monatsverlauf mit beschrifteten Achsen">'+svgAxisMarkup({width:W,height:H,left:L,right:R,top:T,bottom:B,yMin:min,yMax:max,yTicks:5,yFormat:v=>fmt(v,digits),xTicks:ticks,xTitle:"Monat",yTitle:label+(unit?' ('+unit+')':'')})+'<polyline points="'+xy.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ')+'" fill="none" stroke="#f47721" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+xy.map((p,i)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="4" fill="#f2f0eb"><title>'+pts[i].month+': '+fmt(pts[i].value,digits)+' '+unit+' · '+pts[i].n+' Läufe</title></circle>').join('')+'</svg>';bindChartInspection(el);};
  renderTrend('#gm-vo2-chart','vo2','VO₂max','ml/kg/min',1);renderTrend('#gm-load-chart','load','Garmin Trainingsbelastung','',0);
  const zoneTotals=z=>z.map(i=>recent.reduce((n,a)=>n+(val(a,'hrTimeInZone_'+i)||0),0));
  const zoneHtml=(target,totals)=>{const el=$(target);if(!el)return;const total=totals.reduce((x,y)=>x+y,0);el.innerHTML=total?totals.map((v,i)=>'<div class="gm-zone-row"><span>Z'+(i+1)+'</span><div><i style="width:'+Math.max(0,v/total*100)+'%"></i></div><b>'+Math.round(v/total*100)+'%</b><small>'+Math.round(v/60)+' min</small></div>').join(''):'<p class="muted">Keine Zonenwerte importiert.</p>';};
  zoneHtml('#gm-hr-zones',zoneTotals([1,2,3,4,5]));zoneHtml('#gm-power-zones',[1,2,3,4,5].map(i=>recent.reduce((n,a)=>n+(val(a,'powerTimeInZone_'+i)||0),0)));
  const effects=recent.map(a=>val(a,'aerobicTrainingEffect')).filter(Number.isFinite),ana=recent.map(a=>val(a,'anaerobicTrainingEffect')).filter(Number.isFinite);
  set('#gm-effect-summary',effects.length?'Aerob Ø '+fmt(effects.reduce((x,y)=>x+y,0)/effects.length,1)+' · anaerob Ø '+(ana.length?fmt(ana.reduce((x,y)=>x+y,0)/ana.length,1):'–')+' · '+effects.length+' Läufe':'Keine Training-Effect-Werte');
  const splits=[['5 km','fastestSplit_5000'],['10 km','fastestSplit_10000'],['Halbmarathon','fastestSplit_21098'],['Marathon','fastestSplit_42195']];
  const splitEl=$('#gm-best-splits');if(splitEl)splitEl.innerHTML=splits.map(([label,key])=>{const found=runs.filter(a=>val(a,key)!=null).sort((x,y)=>val(x,key)-val(y,key))[0];return '<div class="gm-split-row"><span>'+label+'</span><strong>'+(found?fmt(val(found,key)/60,1)+' min':'–')+'</strong><small>'+(found?new Date(found.started_at).toLocaleDateString('de-DE'):'keine Daten')+'</small></div>';}).join('');
  const counts=[['VO₂max','vO2MaxValue'],['Schwellenpuls','lactateThresholdBpm'],['Schwellentempo','lactateThresholdSpeed'],['Atemfrequenz','avgRespirationRate'],['Trainingsbelastung','activityTrainingLoad'],['Herzfrequenzzonen','hrTimeInZone_1'],['Leistungszonen','powerTimeInZone_1'],['Temperatur','maxTemperature'],['Flüssigkeitsschätzung','waterEstimated'],['Body-Battery-Veränderung','differenceBodyBattery']];
  const cov=$('#gm-coverage');if(cov)cov.innerHTML=counts.map(([label,key])=>{const n=runs.filter(a=>val(a,key)!=null).length,last=latest(key);return '<div class="gm-coverage-row"><span>'+label+'</span><b>'+n.toLocaleString('de-DE')+'/'+runs.length.toLocaleString('de-DE')+'</b><small>'+(last?new Date(last.started_at).toLocaleDateString('de-DE'):'–')+'</small></div>';}).join('');
  const env=recent.filter(a=>val(a,'maxTemperature')!=null),water=recent.filter(a=>val(a,'waterEstimated')!=null),battery=recent.filter(a=>Number.isFinite(Number(a.raw_data?.differenceBodyBattery)));
  set('#gm-context','Umwelt & Ermüdung · letzte 90 Tage: '+(env.length?'Temperaturdaten '+env.length+' Läufe':'keine Temperaturdaten')+' · '+(water.length?'Flüssigkeitsschätzung '+water.length+' Läufe':'keine Flüssigkeitsschätzung')+' · '+(battery.length?'Body-Battery-Veränderung '+battery.length+' Läufe':'keine Body-Battery-Daten')+'.');
  set('#gm-note','Auswertung aus '+runs.length.toLocaleString('de-DE')+' Garmin-Läufen. Monatswerte sind Mediane; Trainingsbelastung wird zusätzlich als Summe der einzelnen Laufwerte gezeigt. Schwellen- und Atemdaten sind in deinem Bestand historisch und werden nicht als aktuelle Leistungsdiagnostik ausgegeben. Zonen zeigen nur die von Garmin gelieferten Zonenzeiten.');
 }catch(e){set('#gm-note','Garmin-Leistungsdaten konnten nicht geladen werden: '+(e.message||'Fehler'));}
}


let runningDynamicsRange='all',runningDynamicsMetric='gct';
async function loadRunningDynamicsDevelopment(){
 const root=$('#running-dynamics-development');if(!root||!supabaseClient||!session)return;
 const note=$('#rd-note'),chart=$('#rd-chart');
 const set=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 const definitions={
  gct:{key:'avgGroundContactTime',label:'Bodenkontaktzeit',unit:'ms',digits:0,better:'lower'},
  balance:{key:'avgGroundContactBalance',label:'Bodenkontaktbalance',unit:'% links',digits:1,better:'center'},
  vo:{key:'avgVerticalOscillation',label:'Vertikale Bewegung',unit:'cm',digits:1,better:'context'},
  vr:{key:'avgVerticalRatio',label:'Vertical Ratio',unit:'%',digits:2,better:'context'},
  stride:{key:'avgStrideLength',label:'Schrittlänge',unit:'cm',digits:1,better:'context'},
  cadence:{key:'averageRunningCadenceInStepsPerMinute',label:'Schrittfrequenz',unit:'spm',digits:0,better:'context'},
  power:{key:'avgPower',label:'Laufleistung',unit:'W',digits:0,better:'context'}
 };
 try{
  let rows=[],offset=0;
  while(true){
   const {data,error}=await supabaseClient.from('activities').select('started_at,duration_seconds,distance_m,avg_hr,avg_pace_seconds_per_km,elevation_gain_m,activity_type,raw_data').eq('source','garmin').order('started_at',{ascending:true}).range(offset,offset+999);
   if(error)throw error;
   rows.push(...(data||[]));if(!data||data.length<1000)break;offset+=1000;if(offset>=10000)break;
  }
  const runs=rows.filter(a=>/run|running|trail_run|treadmill|ultra_run/i.test(String(a.activity_type||''))&&Number(a.distance_m)>1000);
  const number=(a,key)=>{const n=Number(a.raw_data?.[key]);return Number.isFinite(n)&&n>0?n:null;};
  const all={};for(const [id,d] of Object.entries(definitions))all[id]=runs.filter(a=>number(a,d.key)!=null);
  const median=values=>{const v=values.filter(Number.isFinite).sort((a,b)=>a-b);if(!v.length)return null;const m=Math.floor(v.length/2);return v.length%2?v[m]:(v[m-1]+v[m])/2;};
 const count=id=>all[id].length;
  set('#rd-coverage',runs.length.toLocaleString('de-DE')+' Läufe · '+runs.filter(a=>count('gct')&&number(a,definitions.gct.key)!=null).length.toLocaleString('de-DE')+' mit Laufdynamik');
  set('#rd-gct',count('gct')?median(all.gct.map(a=>number(a,definitions.gct.key))).toFixed(0)+' ms':'–');
  set('#rd-balance',count('balance')?median(all.balance.map(a=>number(a,definitions.balance.key))).toFixed(1).replace('.',',')+' %':'–');
  set('#rd-vo',count('vo')?median(all.vo.map(a=>number(a,definitions.vo.key))).toFixed(1).replace('.',',')+' cm':'–');
  set('#rd-stride',count('stride')?median(all.stride.map(a=>number(a,definitions.stride.key))).toFixed(1).replace('.',',')+' cm':'–');
  const metric=()=>definitions[runningDynamicsMetric]||definitions.gct;
   const percentile=(values,p)=>{const v=values.filter(Number.isFinite).sort((a,b)=>a-b);if(!v.length)return null;return v[Math.min(v.length-1,Math.floor((v.length-1)*p))];};
  const fmt=(n,d)=>n==null?'–':n.toLocaleString('de-DE',{minimumFractionDigits:d,maximumFractionDigits:d});
  const render=()=>{
   const def=metric(),values=all[runningDynamicsMetric]||[];
   const cutoff=runningDynamicsRange==='all'?0:Date.now()-Number(runningDynamicsRange)*365.25*86400000;
   const selected=values.filter(a=>Date.parse(a.started_at)>=cutoff);
   const monthly=new Map();
   selected.forEach(a=>{const key=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit'}).format(new Date(a.started_at));if(!monthly.has(key))monthly.set(key,[]);monthly.get(key).push(number(a,def.key));});
   const points=[...monthly.entries()].sort((a,b)=>a[0].localeCompare(b[0])).map(([month,v])=>({month,value:median(v),n:v.length}));
   if(points.length<2){chart.innerHTML='<p class="muted">Für diese Kennzahl liegen im gewählten Zeitraum noch zu wenige Monatswerte vor.</p>';}
   else{
    const w=760,h=250,L=70,R=20,T=22,B=52,vals=points.map(p=>p.value),lo=Math.min(...vals),hi=Math.max(...vals),span=Math.max(hi-lo,def.digits?0.2:2),min=Math.max(0,lo-span*.15),max=hi+span*.15,xFor=i=>L+i/(points.length-1)*(w-L-R),yFor=v=>h-B-(v-min)/(max-min)*(h-T-B),coords=points.map((p,i)=>({x:xFor(i),y:yFor(p.value)})),ticks=chartDateTicks(points,xFor),line=coords.map(p=>p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
    chart.innerHTML='<svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+def.label+' Monatsmedian mit beschrifteten Achsen">'+svgAxisMarkup({width:w,height:h,left:L,right:R,top:T,bottom:B,yMin:min,yMax:max,yTicks:5,yFormat:v=>fmt(v,def.digits),xTicks:ticks,xTitle:"Monat",yTitle:def.label+' ('+def.unit+')'})+'<polyline points="'+line+'" fill="none" stroke="#f47721" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+coords.map((p,i)=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="4" fill="#f2f0eb"><title>'+points[i].month+': '+fmt(points[i].value,def.digits)+' '+def.unit+' · '+points[i].n+' Läufe</title></circle>').join('')+'</svg>';bindChartInspection(chart);
   }
   const nums=selected.map(a=>number(a,def.key)).filter(Number.isFinite);
   set('#rd-range-count',selected.length.toLocaleString('de-DE')+' Läufe mit Messwert');
   set('#rd-p10',fmt(percentile(nums,.1),def.digits));
   set('#rd-median',fmt(median(nums),def.digits));
   set('#rd-p90',fmt(percentile(nums,.9),def.digits));
      const balanceLatest=all.balance.length?new Date(all.balance[all.balance.length-1].started_at):null;
   set('#rd-balance-coverage',count('balance').toLocaleString('de-DE')+' von '+runs.length.toLocaleString('de-DE')+' Läufen'+(balanceLatest?' · zuletzt '+balanceLatest.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}):''));
   note.textContent='Monatliche Mediane statt einzelner Spitzenwerte. Gesamtbestand: '+count(runningDynamicsMetric).toLocaleString('de-DE')+' von '+runs.length.toLocaleString('de-DE')+' Läufen mit diesem Messwert. Die Links-rechts-Balance ist nur für ältere Läufe bis '+(balanceLatest?balanceLatest.toLocaleDateString('de-DE'):'nicht verfügbar')+' vorhanden. Pace, Gelände, Steigung, Schuh und Sensorbedingungen werden noch nicht normalisiert.';
  };
  root.querySelectorAll('[data-rd-metric]').forEach(b=>{b.classList.toggle('active',b.dataset.rdMetric===runningDynamicsMetric);if(!b.dataset.bound){b.dataset.bound='1';b.addEventListener('click',()=>{runningDynamicsMetric=b.dataset.rdMetric;root.querySelectorAll('[data-rd-metric]').forEach(x=>x.classList.toggle('active',x===b));render();});}});
  root.querySelectorAll('[data-rd-range]').forEach(b=>{b.classList.toggle('active',b.dataset.rdRange===runningDynamicsRange);if(!b.dataset.bound){b.dataset.bound='1';b.addEventListener('click',()=>{runningDynamicsRange=b.dataset.rdRange;root.querySelectorAll('[data-rd-range]').forEach(x=>x.classList.toggle('active',x===b));render();});}});
  render();
 }catch(e){chart.innerHTML='<p class="muted">Laufdynamik konnte nicht geladen werden: '+escapeHtml(e.message||'Fehler')+'</p>';set('#rd-coverage','Auswertung fehlgeschlagen');}
}

async function loadDashboard(mode=dashboardMode){
 dashboardMode=mode;
 if(!supabaseClient||!session)return;
 const note=$('#dashboard-note');
 const toggle=(id,active)=>{const b=$(id);if(b){b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));}};
 toggle('#stats-week',mode==='week');toggle('#stats-year',mode==='year');
 const weekly=$('#weekly-stats'),annual=$('#annual-stats');
 if(weekly)weekly.hidden=mode!=='week';
 if(annual)annual.hidden=mode!=='year';
 if(note)note.textContent=mode==='week'?'Lade deine Trainingswoche …':'Lade deine Jahresstatistik …';
 const berlinDate=value=>{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(value));
  const get=t=>parts.find(p=>p.type===t)?.value||'';
  return get('year')+'-'+get('month')+'-'+get('day');
 };
 const today=berlinDate(new Date());
 const year=Number(today.slice(0,4));
 const sum=(arr,key)=>arr.reduce((v,a)=>v+(Number(a[key])||0),0);
 const km=n=>(n/1000).toFixed(1).replace('.',',');
 const hours=n=>(n/3600).toFixed(1).replace('.',',')+' h';
 if(mode==='year'){
  const yearStart=year+'-01-01',nextYear=(year+1)+'-01-01';
  let data=[],offset=0;
  while(true){
   const {data:page,error}=await supabaseClient.from('activities').select('activity_type,started_at,duration_seconds,distance_m').gte('started_at',yearStart).lt('started_at',nextYear).order('started_at',{ascending:true}).range(offset,offset+999);
   if(error){if(note)note.textContent='Jahreswerte konnten nicht geladen werden: '+error.message;return;}
   data=data.concat(page||[]);
   if(!page||page.length<1000)break;
   offset+=1000;
   if(offset>=20000)break;
  }
  const isRun=a=>/run|running|trail_run|treadmill/i.test(String(a.activity_type||''));
  const isBike=a=>/cycl|bik|virtual_ride/i.test(String(a.activity_type||''));
  const isSwim=a=>/swim/i.test(String(a.activity_type||''));
  const isStrength=a=>/strength|weight_training|weightlifting|gym|fitness_equipment|cardio/i.test(String(a.activity_type||''));
  const runs=data.filter(isRun),bikes=data.filter(isBike),swims=data.filter(isSwim),strength=data.filter(isStrength);
  $('#year-run-km').textContent=km(sum(runs,'distance_m'));
  $('#year-bike-km').textContent=km(sum(bikes,'distance_m'));
  $('#year-swim-km').textContent=km(sum(swims,'distance_m'));
  $('#year-strength-hours').textContent=hours(sum(strength,'duration_seconds'));
  $('#year-run-sub').textContent=runs.length+' Laufeinheiten';
  $('#year-bike-sub').textContent=bikes.length+' Radeinheiten';
  $('#year-swim-sub').textContent=swims.length+' Schwimmeinheiten';
  $('#year-strength-sub').textContent=strength.length+' Krafttrainings';
  if(note)note.textContent='Kalenderjahr '+year+' · Stand '+today.split('-').reverse().join('.')+' · '+data.length+' Aktivitäten ausgewertet.';
  return;
 }
 const {data,error}=await supabaseClient.from('activities').select('activity_type,started_at,duration_seconds,distance_m,elevation_gain_m').order('started_at',{ascending:false}).limit(1000);
 if(error){if(note)note.textContent='Wochenwerte konnten nicht geladen werden: '+error.message;return;}
 const date=new Date(today+'T12:00:00Z');
 const day=(date.getUTCDay()+6)%7;
 date.setUTCDate(date.getUTCDate()-day);
 const start=date.toISOString().slice(0,10);
 date.setUTCDate(date.getUTCDate()+7);
 const end=date.toISOString().slice(0,10);
 const week=(data||[]).filter(a=>{const d=berlinDate(a.started_at);return d>=start&&d<end;});
 const isRun=a=>/run|running|trail_run|treadmill/i.test(String(a.activity_type||''));
 const isBike=a=>/cycl|bik|virtual_ride/i.test(String(a.activity_type||''));
 const run=week.filter(isRun),bike=week.filter(isBike),other=week.filter(a=>!isRun(a)&&!isBike(a));
 $('#week-run-km').textContent=km(sum(run,'distance_m'));
 $('#week-run-sub').textContent=run.length+' Lauf'+(run.length===1?'':'einheiten');
 $('#week-hours').textContent=hours(sum(week,'duration_seconds'));
 $('#week-time-sub').textContent='Alle '+week.length+' Sporteinheiten';
 $('#week-count').textContent=String(week.length);
 $('#week-count-sub').textContent=start.slice(8,10)+'.'+start.slice(5,7)+'. – '+end.slice(8,10)+'.'+end.slice(5,7)+'.';
 $('#week-bike-km').textContent=km(sum(bike,'distance_m'));
 $('#week-elevation').textContent=Math.round(sum(week,'elevation_gain_m')).toLocaleString('de-DE')+' m';
 $('#week-other-count').textContent=String(other.length);
 if(note)note.textContent=week.length?('Aktuelle Woche · '+start.split('-').reverse().join('.')+' bis '+end.split('-').reverse().join('.')+' · '+run.length+' Läufe, '+bike.length+' Radeinheiten und '+other.length+' weitere Einheiten.'):'Für diese Woche sind noch keine Aktivitäten vorhanden. Deine '+(data||[]).length+' zuletzt importierten Aktivitäten bleiben in der Historie sichtbar.';
}
$('#stats-week')?.addEventListener('click',()=>loadDashboard('week'));
$('#stats-year')?.addEventListener('click',()=>loadDashboard('year'));

let recoveryRange=12;
function recoveryObj(value){if(value==null)return null;if(typeof value==='string'){try{return JSON.parse(value)}catch{return null}}return value;}
function recoveryArr(value){const x=recoveryObj(value);return Array.isArray(x)?x:[];}
function recoveryNum(value){const n=Number(value);return Number.isFinite(n)?n:0;}
function recoveryType(type){
 const t=String(type||'').toLowerCase();
 if(/run|running|trail_run|treadmill|walk|hike/.test(t))return 'Laufen';
 if(/cycl|bik|ride/.test(t))return 'Radfahren';
 if(/swim/.test(t))return 'Schwimmen';
 if(/strength|weight|gym|fitness|cardio/.test(t))return 'Kraft';
 if(/yoga|pilates|mobility|stretch/.test(t))return 'Beweglichkeit';
 return 'Sonstiges';
}
function recoveryDate(value){return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));}
function recoveryText(id,value){const el=$(id);if(el)el.textContent=value;}
function renderRecoveryChart(weeks){
 const box=$('#recovery-load-chart');if(!box)return;
 if(!weeks.length){box.innerHTML='<p class="muted">Keine Aktivitäten im gewählten Zeitraum.</p>';return;}
 const max=Math.max(1,...weeks.map(w=>w.hours));
 const keys=['Laufen','Radfahren','Schwimmen','Kraft','Beweglichkeit','Sonstiges'];
 const colors={Laufen:'#a9dfc2',Radfahren:'#83b9d1',Schwimmen:'#7298d2',Kraft:'#d5b17b',Beweglichkeit:'#ba9bd8',Sonstiges:'#82909e'};
 box.innerHTML=weeks.map(w=>'<div class="recovery-week"><div class="recovery-week-label">'+escapeHtml(w.label)+'</div><div class="recovery-week-track">'+keys.map(k=>w.types[k]>0?'<i style="width:'+(w.types[k]/max*100)+'%;background:'+colors[k]+'"></i>':'').join('')+'</div><strong>'+w.hours.toLocaleString('de-DE',{maximumFractionDigits:1})+' h</strong><small>'+w.sessions+' Einh.</small></div>').join('')+'<div class="recovery-scale"><span>0 h</span>'+[.25,.5,.75,1].map(p=>'<span>'+Math.round(max*p*10)/10+' h</span>').join('')+'</div><div class="recovery-legend">'+keys.map(k=>'<span><i style="background:'+colors[k]+'"></i>'+k+'</span>').join('')+'</div><p class="chart-axis-caption">X-Achse: Trainingsstunden pro Woche · Balken gestapelt nach Sportart</p>';
}
let fitnessStatusMetrics={fitness:null,fatigue:null,readiness:null};
function refreshFitnessStatus(){
 const put=(id,value)=>{const el=$(id);if(el)el.textContent=value;};
 put('#status-fitness-value',fitnessStatusMetrics.fitness==null?'–':fitnessStatusMetrics.fitness.toLocaleString('de-DE',{maximumFractionDigits:1}));
 put('#status-readiness-value',fitnessStatusMetrics.readiness==null?'–':Math.round(fitnessStatusMetrics.readiness)+'/100');
 put('#status-fatigue-value',fitnessStatusMetrics.fatigue==null?'–':fitnessStatusMetrics.fatigue.toLocaleString('de-DE',{maximumFractionDigits:1}));
 const signals=$('#training-status-signals'),card=$('#training-status-card'),badge=$('#training-status-badge');
 if(signals){signals.querySelectorAll('[data-fitness-signal]').forEach(x=>x.remove());if(fitnessStatusMetrics.readiness!=null){const span=document.createElement('span');span.dataset.fitnessSignal='1';span.textContent=fitnessStatusMetrics.readiness<40?'Readiness niedrig':fitnessStatusMetrics.readiness>=75?'Readiness günstig':'Readiness mittel';signals.appendChild(span);}}
 if(fitnessStatusMetrics.readiness!=null&&fitnessStatusMetrics.readiness<40){card?.classList.remove('status-stable','status-neutral');card?.classList.add('status-watch');if(badge)badge.textContent='Readiness beobachten';}
}
function renderTrainingStatus({hrv,hrvAvg,hrvPrevAvg,rhrAvg,rhrPrevAvg,sleepSeconds,recentHours,previousHours,hrvFresh,rhrFresh,sleepFresh}){
 const card=$('#training-status-card');if(!card)return;
 const signals=[],concerns=[];
 if(fitnessStatusMetrics.readiness!=null){if(fitnessStatusMetrics.readiness<40)concerns.push('Readiness niedrig ('+Math.round(fitnessStatusMetrics.readiness)+'/100)');else if(fitnessStatusMetrics.readiness>=75)signals.push('Readiness günstig ('+Math.round(fitnessStatusMetrics.readiness)+'/100)');}
 if(fitnessStatusMetrics.fitness!=null)signals.push('Fitness langfristig: '+fitnessStatusMetrics.fitness.toLocaleString('de-DE',{maximumFractionDigits:1}));
 const hrvLow=hrvFresh&&(hrv?.status==='LOW'||(hrv?.lastNightAvg!=null&&hrv?.baseline?.lowUpper!=null&&Number(hrv.lastNightAvg)<Number(hrv.baseline.lowUpper)));
 if(hrvLow)concerns.push('HRV unter Garmin-Basisbereich');
 else if(hrvFresh&&hrvAvg!=null&&hrvPrevAvg!=null&&hrvAvg<hrvPrevAvg*.9)concerns.push('HRV deutlich unter Vorperiode');
 else if(hrvFresh&&hrv?.status==='BALANCED')signals.push('HRV im Garmin-Basisbereich');
 if(rhrFresh&&rhrAvg!=null&&rhrPrevAvg!=null){if(rhrAvg>=rhrPrevAvg+5)concerns.push('Ruhepuls erhöht');else if(rhrAvg<=rhrPrevAvg+2)signals.push('Ruhepuls stabil');}
 let sleepLabel='';
 if(sleepFresh&&sleepSeconds>0){
  const sleepH=Math.floor(sleepSeconds/3600),sleepM=Math.round((sleepSeconds%3600)/60);
  sleepLabel=sleepH+' h '+String(sleepM).padStart(2,'0')+' min';
  if(sleepSeconds<5.5*3600)concerns.push('Schlaf: '+sleepLabel+' (kurz)');
  else signals.push('Schlaf: '+sleepLabel);
 }
 if(recentHours!=null&&previousHours!=null&&previousHours>0&&recentHours>previousHours*1.4)signals.push('Trainingszeit deutlich gestiegen');
 let title='Deine Erholung ist noch nicht eindeutig einzuordnen.',badge='Datenlage offen',summary='Es liegen noch nicht genügend übereinstimmende Signale für eine klare Trainingsfreigabe oder Warnung vor. Orientiere dich zusätzlich an deinem Befinden und dem geplanten Wiedereinstieg.';
 let tone='status-neutral';
 if(concerns.length>=2||(concerns.length>=1&&signals.includes('Trainingszeit deutlich gestiegen'))){title='Heute lieber aufmerksam bleiben.';badge='Erholung beobachten';summary='Mehrere Erholungssignale sind auffällig. Plane keine zusätzliche Härte ein und bewerte Schlaf, Schichtdienst und dein subjektives Befinden mit.';tone='status-watch';}
 else if(concerns.length===1){title='Deine Erholung verdient etwas Aufmerksamkeit.';badge='Im Blick behalten';summary='Ein Erholungssignal ist auffällig. Halte die heutige Einheit etwas ruhiger und beobachte, ob sich weitere Auffälligkeiten zeigen.';tone='status-watch';}
 else if(hrvFresh&&sleepFresh&&hrv?.status==='BALANCED'&&sleepSeconds>=5.5*3600&&(!rhrFresh||rhrAvg==null||rhrPrevAvg==null||rhrAvg<rhrPrevAvg+5)){title='Deine Erholung wirkt insgesamt stabil.';badge='Überwiegend günstige Signale';summary='Deine HRV liegt im Garmin-Basisbereich und der Ruhepuls zeigt keinen deutlichen Anstieg. Die zuletzt erfasste Schlafphase dauerte '+sleepLabel+'. Heute ist eine reguläre Trainingseinheit drin. Du musst das Training nicht vorsorglich entschärfen.';tone='status-stable';}
 if(sleepLabel&&!summary.includes(sleepLabel))summary+=' Die letzte abgeschlossene Schlafphase dauerte '+sleepLabel+'.';
 const tags=[...signals,...concerns];if(!tags.length)tags.push('Erholungsdaten noch unvollständig');if(recentHours!=null)tags.push('Trainingszeit 7 Tage: '+recentHours.toLocaleString('de-DE',{maximumFractionDigits:1})+' h');
 $('#training-status-title').textContent=title;$('#training-status-badge').textContent=badge;$('#training-status-summary').textContent=summary;$('#training-status-signals').innerHTML=tags.map(x=>'<span>'+escapeHtml(x)+'</span>').join('');
 card.classList.remove('status-stable','status-watch','status-neutral');card.classList.add(tone);
 refreshFitnessStatus();
}
async function loadLoadRecovery(range=recoveryRange){
 recoveryRange=range;
 const root=$('#load-recovery');if(!root||!supabaseClient||!session)return;
 root.querySelectorAll('[data-recovery-range]').forEach(b=>b.classList.toggle('active',Number(b.dataset.recoveryRange)===range));
 recoveryText('#recovery-data-status','Lade Daten …');
 try{
  const now=new Date(),start=new Date(now.getTime()-range*7*86400000),startIso=start.toISOString();
  let activities=[],offset=0;
  while(true){
   const {data,error}=await supabaseClient.from('activities').select('activity_type,started_at,duration_seconds,distance_m,elevation_gain_m,avg_hr,raw_data').gte('started_at',startIso).order('started_at',{ascending:true}).range(offset,offset+999);
   if(error)throw error;
   activities=activities.concat(data||[]);if(!data||data.length<1000||offset>=10000)break;offset+=1000;
  }
  const [healthResult,sleepResult]=await Promise.all([
   supabaseClient.from('garmin_health_data').select('metric_type,period_start,payload').order('period_start',{ascending:false}).limit(64),
   supabaseClient.from('garmin_health_data').select('payload,fetched_at,period_start').eq('metric_type','sleep').order('fetched_at',{ascending:false}).limit(8)
  ]);
  if(healthResult.error)throw healthResult.error;
  if(sleepResult.error)throw sleepResult.error;
  const health=healthResult.data||[];
  const sleepRows=sleepResult.data||[];
  const byType=type=>health.filter(x=>x.metric_type===type).flatMap(x=>{const p=recoveryObj(x.payload);return Array.isArray(p)?p:(p?.data&&Array.isArray(p.data)?p.data:[p]);}).filter(Boolean);
  const recent=activities.filter(x=>new Date(x.started_at)>=new Date(now.getTime()-7*86400000));
  const sum=(arr,key)=>arr.reduce((v,x)=>v+recoveryNum(x[key]),0);
  const runs=recent.filter(x=>recoveryType(x.activity_type)==='Laufen');
  recoveryText('#recovery-hours',(sum(recent,'duration_seconds')/3600).toLocaleString('de-DE',{maximumFractionDigits:1})+' h');
  recoveryText('#recovery-run-km',(sum(runs,'distance_m')/1000).toLocaleString('de-DE',{maximumFractionDigits:1})+' km');
  const loads=recent.map(x=>recoveryNum(recoveryObj(x.raw_data)?.activityTrainingLoad)).filter(x=>x>0);
  recoveryText('#recovery-load',loads.length?loads.reduce((a,b)=>a+b,0).toLocaleString('de-DE',{maximumFractionDigits:0}):'–');
  recoveryText('#recovery-load-sub',loads.length?loads.length+' von '+recent.length+' Einheiten mit Garmin-Last':'Garmin-Last nicht ausreichend verfügbar');
  const weekMap=new Map();
  for(let i=0;i<range;i++){const d=new Date(now.getTime()-(range-1-i)*7*86400000);const monday=new Date(d);monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));const key=monday.toISOString().slice(0,10);if(!weekMap.has(key))weekMap.set(key,{key,label:key.slice(8,10)+'.'+key.slice(5,7)+'.',hours:0,sessions:0,types:{'Laufen':0,'Radfahren':0,'Schwimmen':0,'Kraft':0,'Beweglichkeit':0,'Sonstiges':0}});}
  activities.forEach(x=>{const d=new Date(x.started_at),monday=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));monday.setUTCDate(monday.getUTCDate()-((monday.getUTCDay()+6)%7));const w=weekMap.get(monday.toISOString().slice(0,10));if(w){const h=recoveryNum(x.duration_seconds)/3600;w.hours+=h;w.sessions++;const type=recoveryType(x.activity_type);w.types[type]=(w.types[type]||0)+h;}});
  renderRecoveryChart([...weekMap.values()]);
  const zoneTotals=[0,0,0,0,0];
  activities.forEach(x=>{const raw=recoveryObj(x.raw_data)||{};for(let i=1;i<=5;i++)zoneTotals[i-1]+=recoveryNum(raw['hrTimeInZone_'+i]);});
  const zoneMax=Math.max(1,...zoneTotals);
  const zoneBox=$('#recovery-zones');
  zoneBox.innerHTML=zoneTotals.map((v,i)=>'<div class="recovery-zone"><span>Zone '+(i+1)+(i===1?' · bis 151 bpm':'')+'</span><div><i style="width:'+(v/zoneMax*100)+'%"></i></div><strong>'+(v/3600).toLocaleString('de-DE',{maximumFractionDigits:1})+' h</strong></div>').join('')+'<div class="recovery-scale"><span>0 h</span>'+[.25,.5,.75,1].map(p=>'<span>'+(zoneMax*p/3600).toLocaleString('de-DE',{maximumFractionDigits:1})+' h</span>').join('')+'</div><p class="chart-axis-caption">X-Achse: aufsummierte Trainingszeit je Herzfrequenzzone</p>';
  
  const fmtDate=value=>{if(!value)return '';const d=new Date(value);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Berlin'}).format(d);};
  const fmtDateTime=value=>{if(!value)return '';const d=new Date(value);return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'}).format(d)+' Uhr';};
  const daily=byType('daily_summary').sort((a,b)=>String(b.calendarDate||'').localeCompare(String(a.calendarDate||'')));
  const dailyWithRhr=daily.filter(x=>x.heartRate?.restingValue!=null);
  const latest=dailyWithRhr[0]||{};
  const hrvDays=byType('hrv').flatMap(x=>x.hrvSummaries||[]).filter(x=>x.lastNightAvg!=null||x.weeklyAvg!=null).sort((a,b)=>String(b.calendarDate||'').localeCompare(String(a.calendarDate||'')));
  const hrv=hrvDays[0]||{};
  const batteries=byType('body_battery').flatMap(x=>Array.isArray(x)?x:[x]).filter(Boolean).sort((a,b)=>String(b.endTimestampLocal||b.date||'').localeCompare(String(a.endTimestampLocal||a.date||'')));
  const battery=batteries[0]||{};
  const batteryValues=battery.bodyBatteryValuesArray||[];
  const lastBattery=batteryValues.length?batteryValues[batteryValues.length-1]:null;
  const bb=lastBattery?.[1]??(battery.date===latest.calendarDate?latest.bodyBattery?.latestValue:null);
  const bbTime=lastBattery?.[0]?fmtDateTime(lastBattery[0]):(battery.endTimestampLocal?fmtDateTime(battery.endTimestampLocal):'');
  recoveryText('#recovery-bb',bb!=null?String(bb):'–');
  recoveryText('#recovery-bb-sub',(bbTime||fmtDate(battery.date)||'keine Messung')+(battery.date?' · '+fmtDate(battery.date):''));
  // Read sleep independently from the general health-data window. Choose the most
  // recently completed sleep by its actual GMT end time, not the Garmin calendar label.
  const sleeps=sleepRows.flatMap(row=>{const p=recoveryObj(row.payload);return Array.isArray(p)?p:(p?.data&&Array.isArray(p.data)?p.data:[p]);})
   .filter(x=>x&&recoveryNum(x.sleepTimeSeconds)>0)
   .filter(x=>{const end=recoveryNum(x.sleepEndTimestampGMT??x.sleepEndTimestampLocal??x.id);return end>0&&end<=now.getTime()+5*60*1000;})
   .sort((a,b)=>recoveryNum(b.sleepEndTimestampGMT??b.sleepEndTimestampLocal??b.id)-recoveryNum(a.sleepEndTimestampGMT??a.sleepEndTimestampLocal??a.id));
  const sleep=sleeps[0]||{};
  const sleepSeconds=recoveryNum(sleep.sleepTimeSeconds);
  // Garmin's Local timestamps are epoch values shifted by the UTC offset.
  // Format those as UTC wall-clock values; GMT timestamps are real instants
  // and must be formatted in Europe/Berlin.
  const fmtSleepTime=(gmt,local,fallback)=>{
    if(gmt!=null)return fmtDateTime(gmt);
    const value=local??fallback;
    if(value==null||value==='')return '';
    const d=new Date(value);
    return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'UTC'}).format(d)+' Uhr';
  };
  const sleepStart=sleep.sleepStartTimestampGMT??sleep.sleepStartTimestampLocal??sleep.id;
  const sleepEnd=sleep.sleepEndTimestampGMT??sleep.sleepEndTimestampLocal;
  recoveryText('#recovery-sleep',sleepSeconds?Math.floor(sleepSeconds/3600)+' h '+Math.round((sleepSeconds%3600)/60)+' min':'–');
  recoveryText('#recovery-sleep-sub',sleepStart?fmtSleepTime(sleep.sleepStartTimestampGMT,sleep.sleepStartTimestampLocal,sleep.id)+' – '+fmtSleepTime(sleep.sleepEndTimestampGMT,sleep.sleepEndTimestampLocal):'keine auswertbare Schlafdauer');
  const hrvValue=hrv.lastNightAvg??hrv.weeklyAvg;
  const hrvSamples=hrvDays.slice(0,7).map(x=>recoveryNum(x.lastNightAvg??x.weeklyAvg)).filter(x=>x>0);
  const hrvPrev=hrvDays.slice(7,14).map(x=>recoveryNum(x.lastNightAvg??x.weeklyAvg)).filter(x=>x>0);
  const average=values=>values.length?values.reduce((sum,v)=>sum+v,0)/values.length:null;
  const hrvAvg=average(hrvSamples),hrvPrevAvg=average(hrvPrev);
   const previousRecent=activities.filter(x=>new Date(x.started_at)>=new Date(now.getTime()-14*86400000)&&new Date(x.started_at)<new Date(now.getTime()-7*86400000));
   const recentHours=sum(recent,'duration_seconds')/3600,previousHours=sum(previousRecent,'duration_seconds')/3600;
  const trend=(current,previous,lowerIsBetter=false)=>{if(current==null||previous==null)return 'Vergleich noch nicht möglich';const delta=current-previous;const pct=Math.abs(delta)/Math.max(1,previous)*100;if(pct<2)return 'stabil gegenüber Vorwoche';return (delta>0?'↑ ':'↓ ')+Math.abs(delta).toFixed(1).replace('.',',')+(lowerIsBetter?' bpm':' ms')+' gegenüber Vorwoche';};
  recoveryText('#recovery-hrv',hrvValue!=null?Math.round(recoveryNum(hrvValue)):'–');
  recoveryText('#recovery-hrv-sub',(hrv.lastNightAvg!=null?'letzte Nacht':'Garmin-Wochenmittel')+' · '+(hrvAvg!=null?'7-Tage-Mittel '+Math.round(hrvAvg)+' ms':'kein Mittel')+' · '+trend(hrvAvg,hrvPrevAvg));
  const rhrValues=dailyWithRhr.slice(0,7).map(x=>recoveryNum(x.heartRate.restingValue)).filter(x=>x>0);
  const rhrPrevValues=dailyWithRhr.slice(7,14).map(x=>recoveryNum(x.heartRate.restingValue)).filter(x=>x>0);
  const rhrAvg=average(rhrValues),rhrPrevAvg=average(rhrPrevValues);
  recoveryText('#recovery-rhr',latest.heartRate?.restingValue!=null?String(latest.heartRate.restingValue):'–');
  recoveryText('#recovery-rhr-sub',(latest.calendarDate?fmtDate(latest.calendarDate)+' · ':'')+(rhrAvg!=null?'7-Tage-Mittel '+Math.round(rhrAvg)+' bpm':'kein Mittel')+' · '+trend(rhrAvg,rhrPrevAvg,true));
  const days=[latest.calendarDate,hrv.calendarDate,battery.date].filter(Boolean);
  const coverage=health.length?('Gesundheitsdaten: '+[...new Set(health.map(x=>x.period_start))].length+' gespeicherte Tage im aktuellen Abruf; älteste verfügbare Daten '+fmtDate(health.map(x=>x.period_start).sort()[0])+'.'): 'Noch keine Garmin-Gesundheitsdaten gespeichert.';
  recoveryText('#recovery-data-status',activities.length+' Aktivitäten');
  recoveryText('#recovery-footnote',coverage+' · Die 12-/26-Wochen-Ansicht zeigt Trainingsdaten; Erholungstrends sind erst nach längerer Datensammlung belastbar.');
  let interpretation='Die Erholung wird noch nicht bewertet: Es fehlen ausreichend aktuelle Schlaf-, HRV- oder Ruhepulswerte. Die Trainingsbelastung bleibt sichtbar, aber daraus allein folgt keine Freigabe für harte Einheiten.';
  if(hrv.status==='LOW'||(hrvValue!=null&&hrv.baseline?.lowUpper!=null&&hrvValue<hrv.baseline.lowUpper))interpretation='HRV liegt unter deinem Garmin-Basisbereich. Das ist ein Hinweis, zusammen mit Ruhepuls, Schlaf, subjektivem Gefühl und Schichtdienst zu prüfen – kein alleiniger Grund für eine Trainingsentscheidung.';
  else if(hrv.status==='BALANCED'&&hrvValue!=null&&latest.heartRate?.restingValue!=null)interpretation='Die zuletzt verfügbaren HRV-Werte liegen im Garmin-Basisbereich. Das ist ein positives Signal, ersetzt aber nicht die gemeinsame Betrachtung von Schlaf, Ruhepuls, Trainingslast und deinem Befinden.';
recoveryText('#recovery-interpretation',interpretation);
  const recentMetricDate=value=>{if(!value)return false;if(typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)){const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin'}).format(new Date());const age=(Date.parse(today+'T12:00:00Z')-Date.parse(value+'T12:00:00Z'))/86400000;return age>=-1&&age<=4;}const raw=typeof value==='number'&&value<1e12?value*1000:value;const stamp=new Date(raw).getTime();return Number.isFinite(stamp)&&Date.now()-stamp<4*86400000&&stamp<=Date.now()+3600000;};
  renderTrainingStatus({hrv,hrvAvg,hrvPrevAvg,rhrAvg,rhrPrevAvg,sleepSeconds,recentHours,previousHours,hrvFresh:recentMetricDate(hrv.calendarDate),rhrFresh:recentMetricDate(latest.calendarDate),sleepFresh:recentMetricDate(sleep.calendarDate||sleepEnd||sleepStart)});
 }catch(e){recoveryText('#recovery-data-status','Daten nicht geladen');recoveryText('#recovery-footnote','Dashboard konnte nicht geladen werden: '+(e.message||'Unbekannter Fehler'));const card=$('#training-status-card');if(card){card.classList.remove('status-stable','status-watch');card.classList.add('status-neutral');recoveryText('#training-status-title','Trainingsstatus aktuell nicht verfügbar.');recoveryText('#training-status-badge','Datenfehler');recoveryText('#training-status-summary','Die aktuelle Datenauswertung ist fehlgeschlagen. Bitte aktualisiere die Garmin-Daten und lade die Übersicht erneut.');}}
}
document.querySelectorAll('[data-recovery-range]').forEach(b=>b.addEventListener('click',()=>loadLoadRecovery(Number(b.dataset.recoveryRange))));


let activityData=[];
function activityCategory(type){
 const t=String(type||'').toLowerCase();
 if(/run|running|trail|treadmill|walk|hike/.test(t))return 'run';
 if(/cycl|bik|ride/.test(t))return 'bike';
 return 'other';
}
function activityName(type){
 const t=String(type||'').toLowerCase();
 const names=[[/trail_run|trailrun/,'Trailrunning'],[/treadmill_running|treadmill/,'Laufband'],[/running|run/,'Laufen'],[/cycling|bike|biking|ride/,'Radfahren'],[/strength_training|strength/,'Krafttraining'],[/yoga/,'Yoga'],[/pilates/,'Pilates'],[/swimming|swim/,'Schwimmen'],[/hiking|hike/,'Wandern'],[/walking|walk/,'Gehen'],[/rowing/,'Rudern']];
 return names.find(([re])=>re.test(t))?.[1]||String(type||'Sport').replace(/[_-]+/g,' ').replace(/\b\w/g,c=>c.toUpperCase());
}
function renderActivities(){
 const box=$('#activity-list');if(!box)return;
 const filter=$('#activity-filter')?.value||'all';
 const rows=activityData.filter(a=>filter==='all'||activityCategory(a.activity_type)===filter).slice(0,100);
 if(!rows.length){box.innerHTML='<div class="activity-empty">Für diesen Filter sind keine Aktivitäten vorhanden.</div>';return;}
 box.innerHTML=rows.map(a=>{
  const type=activityName(a.activity_type),date=new Date(a.started_at);
  const day=date.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'});
  const time=date.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const seconds=Number(a.duration_seconds)||0,meters=Number(a.distance_m)||0,km=meters/1000;
  const duration=seconds>=3600?Math.floor(seconds/3600)+' h '+Math.round((seconds%3600)/60)+' min':Math.round(seconds/60)+' min';
  const isRun=activityCategory(a.activity_type)==='run'&&km>0&&seconds>0;
  const pace=isRun?Math.floor(seconds/km/60)+':'+String(Math.round(seconds/km)%60).padStart(2,'0')+' min/km':'';
  const metrics=[];
  if(km>0)metrics.push('<div><small>Distanz</small><strong>'+(km).toFixed(km>=10?1:2).replace('.',',')+' km</strong></div>');
  if(seconds>0)metrics.push('<div><small>Dauer</small><strong>'+duration+'</strong></div>');
  if(pace)metrics.push('<div><small>Ø Pace</small><strong>'+pace+'</strong></div>');
  if(a.avg_hr)metrics.push('<div><small>Ø Puls</small><strong>'+Math.round(a.avg_hr)+' bpm</strong></div>');
  if(a.elevation_gain_m)metrics.push('<div><small>Höhenmeter</small><strong>'+Math.round(a.elevation_gain_m).toLocaleString('de-DE')+' m</strong></div>');
  const icon=activityCategory(a.activity_type)==='run'?'🏃':activityCategory(a.activity_type)==='bike'?'🚴':'🏋️';
  return '<article class="activity-card"><div class="activity-card-top"><span class="activity-kind"><span class="activity-icon">'+icon+'</span><strong>'+escapeHtml(type)+'</strong></span><span class="activity-time">'+day+' · '+time+'</span></div><div class="activity-metrics">'+metrics.join('')+'</div></article>';
 }).join('');
}
async function loadActivities(){
 if(!supabaseClient||!session)return;
 const box=$('#activity-list');if(!box)return;
 box.innerHTML='<div class="activity-empty">Aktivitäten werden geladen …</div>';
 const {data,error}=await supabaseClient.from('activities').select('id,activity_type,started_at,distance_m,duration_seconds,avg_hr,elevation_gain_m').order('started_at',{ascending:false}).limit(1000);
 if(error){box.textContent='Aktivitäten konnten nicht geladen werden: '+error.message;return;}
 activityData=data||[];
 renderActivities();
 populateRunningMattesActivities();
}
$('#activity-filter')?.addEventListener('change',renderActivities);
function localDateTimeParts(){
 const now=new Date(),pad=n=>String(n).padStart(2,'0');
 return {date:now.getFullYear()+'-'+pad(now.getMonth()+1)+'-'+pad(now.getDate()),time:pad(now.getHours())+':'+pad(now.getMinutes())};
}
let strengthExerciseIndex=0;
function strengthExerciseMarkup(name=''){
 const index=++strengthExerciseIndex;
 return '<article class="strength-exercise" data-exercise><div class="strength-exercise-head"><label>Übung<input data-exercise-name maxlength="100" required placeholder="z. B. Brustpresse" value="'+escapeHtml(name)+'"></label><button type="button" class="text-button" data-remove-exercise>Entfernen</button></div><div class="strength-set-head"><span>Satz</span><span>Gewicht (kg)</span><span>Wiederholungen</span><span></span></div><div class="strength-set-rows"><div class="strength-set-row" data-set-row><strong>1</strong><input data-weight type="number" min="0" max="1000" step="0.5" inputmode="decimal" placeholder="kg"><input data-reps type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="Wdh."><button type="button" class="text-button" data-remove-set aria-label="Satz entfernen">×</button></div></div><button type="button" class="add-set-button" data-add-set>+ Satz</button></article>';
}
function addStrengthExercise(name=''){const host=$('#strength-exercises');if(host)host.insertAdjacentHTML('beforeend',strengthExerciseMarkup(name));}
function renumberStrengthSets(exercise){exercise.querySelectorAll('[data-set-row]').forEach((row,i)=>row.querySelector('strong').textContent=String(i+1));}
function initStrengthForm(){
 const date=$('#strength-date'),time=$('#strength-time'),parts=localDateTimeParts();
 if(date&&!date.value)date.value=parts.date;if(time&&!time.value)time.value=parts.time;
 if($('#strength-exercises')&&!$('#strength-exercises').children.length)addStrengthExercise();
}
async function loadStrengthActivityMatches(){
 const date=$('#strength-date')?.value,select=$('#strength-activity-match');
 if(!date||!select||!supabaseClient||!session)return;
 const start=new Date(date+'T00:00:00').toISOString(),endDate=new Date(date+'T00:00:00');endDate.setDate(endDate.getDate()+1);
 const {data,error}=await supabaseClient.from('activities').select('id,activity_type,started_at,duration_seconds,avg_hr,source').gte('started_at',start).lt('started_at',endDate.toISOString()).order('started_at');
 if(error){select.innerHTML='<option value="">Neue UltraCoach-Einheit anlegen</option>';return;}
 const matches=(data||[]).filter(a=>/strength|weight_training|weightlifting|fitness_equipment|gym/i.test(String(a.activity_type||'')));
 select.innerHTML='<option value="">Neue UltraCoach-Einheit anlegen</option>'+matches.map(a=>{
  const d=new Date(a.started_at),time=d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}),duration=a.duration_seconds?Math.round(a.duration_seconds/60)+' min':'Dauer offen',hr=a.avg_hr?' · Ø '+a.avg_hr+' bpm':'';
  return '<option value="'+a.id+'">'+time+' · '+escapeHtml(activityName(a.activity_type))+' · '+duration+hr+' ('+escapeHtml(a.source||'Garmin')+')</option>';
 }).join('');
 if(matches.length===1)select.value=matches[0].id;
}
async function loadMuscleMap(){
 const box=$('#muscle-map-content');if(!box||!supabaseClient||!session)return;
 try{
  const since=new Date(Date.now()-28*86400000).toISOString();
  const {data:workouts,error}=await supabaseClient.from('strength_workouts').select('id,created_at').gte('created_at',since).order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  const ids=(workouts||[]).map(x=>x.id);
  if(!ids.length){box.innerHTML='<p class="muted">In den letzten 28 Tagen sind noch keine strukturierten Krafttrainingssätze erfasst.</p>';$('#muscle-map-total').textContent='0 Sätze';return;}
  const {data:sets,error:setError}=await supabaseClient.from('strength_sets').select('workout_id,exercise_name,set_number').in('workout_id',ids);
  if(setError)throw setError;
  const groups={Brust:0,Rücken:0,Schultern:0,Bizeps:0,Trizeps:0,Rumpf:0,Quadrizeps:0,Gesäß:0,Beinbeuger:0};
  const classify=name=>{const n=String(name||'').toLowerCase(),out=[];
   if(/brust|chest|bench|bankdrück|flieg/.test(n))out.push('Brust');
   if(/lat|rudern|row|rücken|hyperextension|kreuzheben/.test(n))out.push('Rücken');
   if(/schulter|shoulder|lateral raise|seitheben|overhead/.test(n))out.push('Schultern');
   if(/curl|bizeps|biceps/.test(n))out.push('Bizeps');
   if(/trizeps|triceps|pushdown/.test(n))out.push('Trizeps');
   if(/pallof|dead bug|bauch|core|plank|abdominal|russian twist/.test(n))out.push('Rumpf');
   if(/beinpresse|squat|kniebeuge|leg extension|ausfallschritt|bulgarian/.test(n))out.push('Quadrizeps');
   if(/hip thrust|glute|gesäß|bridge|bulgarian|ausfallschritt/.test(n))out.push('Gesäß');
   if(/rumänisch|romanian|leg curl|beinbeuger|hamstring|hyperextension|kreuzheben/.test(n))out.push('Beinbeuger');
   return [...new Set(out)];};
  (sets||[]).forEach(s=>classify(s.exercise_name).forEach(k=>groups[k]++));
  const total=(sets||[]).length,active=Object.values(groups).filter(v=>v>0).length,max=Math.max(1,...Object.values(groups));
  $('#muscle-map-total').textContent=total+' Sätze · '+active+'/9 Gruppen';
  const fill=k=>groups[k]===0?'#34495b':groups[k]>=6?'#f0a36d':groups[k]>=3?'#a9dfc2':'#82b9d8';
  const opacity=k=>groups[k]?Math.min(.98,.48+groups[k]*.065):.16;
  const ellipse=(cx,cy,rx,ry,k)=>'<ellipse class="muscle-hotspot" data-muscle="'+k+'" tabindex="0" cx="'+cx+'" cy="'+cy+'" rx="'+rx+'" ry="'+ry+'" fill="'+fill(k)+'" opacity="'+opacity(k)+'" stroke="'+(groups[k]?'#e4f6ed':'#91a7b9')+'" stroke-opacity="'+(groups[k]?.85:.22)+'" stroke-width="1.2"><title>'+k+': '+groups[k]+' erfasste Sätze in 28 Tagen</title></ellipse>';
  const svg='<svg class="muscle-silhouettes" viewBox="0 0 320 250" role="img" aria-label="Muskelkarte mit Vorder- und Rückansicht; Farbintensität entspricht der Zahl erfasster Sätze in 28 Tagen"><defs><linearGradient id="bodyGlass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#6e879b"/><stop offset="1" stop-color="#263b50"/></linearGradient></defs><g fill="url(#bodyGlass)" stroke="#a6bdcf" stroke-opacity=".65" stroke-width="1.5"><circle cx="82" cy="24" r="13"/><path d="M66 43 Q52 48 48 69 L38 119 Q36 128 44 130 Q51 132 54 122 L64 82 L65 132 L58 207 Q58 218 67 219 Q75 220 77 209 L82 151 L87 209 Q89 220 97 219 Q106 218 105 207 L99 132 L100 82 L110 122 Q113 132 121 130 Q128 128 125 119 L116 69 Q112 48 98 43Z"/><circle cx="238" cy="24" r="13"/><path d="M222 43 Q208 48 204 69 L194 119 Q192 128 200 130 Q207 132 210 122 L220 82 L221 132 L214 207 Q214 218 223 219 Q231 220 233 209 L238 151 L243 209 Q245 220 253 219 Q262 218 261 207 L255 132 L256 82 L266 122 Q269 132 277 130 Q284 128 281 119 L272 69 Q268 48 254 43Z"/></g><g>'+ellipse(72,62,13,9,'Schultern')+ellipse(92,62,13,9,'Schultern')+ellipse(82,77,16,10,'Brust')+ellipse(82,105,12,22,'Rumpf')+ellipse(67,94,6,16,'Bizeps')+ellipse(97,94,6,16,'Bizeps')+ellipse(61,116,6,15,'Trizeps')+ellipse(103,116,6,15,'Trizeps')+ellipse(72,158,9,25,'Quadrizeps')+ellipse(92,158,9,25,'Quadrizeps')+ellipse(72,193,7,17,'Beinbeuger')+ellipse(92,193,7,17,'Beinbeuger')+ellipse(228,63,12,10,'Schultern')+ellipse(248,63,12,10,'Schultern')+ellipse(238,82,17,23,'Rücken')+ellipse(238,111,12,17,'Rücken')+ellipse(238,133,14,10,'Gesäß')+ellipse(223,160,9,25,'Beinbeuger')+ellipse(253,160,9,25,'Beinbeuger')+ellipse(223,194,7,16,'Quadrizeps')+ellipse(253,194,7,16,'Quadrizeps')+'</g><g fill="#a9bdce" font-size="10" text-anchor="middle" letter-spacing=".8"><text x="82" y="239">VORDERSEITE</text><text x="238" y="239">RÜCKSEITE</text></g></svg>';
  const legend=Object.entries(groups).sort((a,b)=>b[1]-a[1]).map(([k,v])=>'<div class="muscle-legend-item"><span><i class="'+(v?'active':'')+'" style="background:'+fill(k)+'"></i>'+k+'</span><div class="muscle-legend-meter"><i style="width:'+(v/max*100)+'%;background:'+fill(k)+'"></i></div><strong>'+v+'</strong></div>').join('');
  box.innerHTML='<div class="muscle-visual">'+svg+'</div><div class="muscle-legend">'+legend+'</div>';
 }catch(e){box.innerHTML='<p class="muted">Muskelkarte konnte nicht geladen werden: '+escapeHtml(e.message||'Unbekannter Fehler')+'</p>';}
}
async function loadStrengthWorkouts(){
 const box=$('#strength-workout-list');if(!box||!supabaseClient||!session)return;
 const {data:workouts,error}=await supabaseClient.from('strength_workouts').select('id,activity_id,notes,created_at').order('created_at',{ascending:false}).limit(30);
 if(error){box.textContent='Krafttrainings konnten nicht geladen werden: '+error.message;return;}
 if(!workouts?.length){box.innerHTML='<div class="activity-empty">Noch keine Krafttrainings erfasst.</div>';return;}
 const ids=workouts.map(w=>w.id),activityIds=workouts.map(w=>w.activity_id);
 const [{data:sets,error:setError},{data:activities,error:activityError}]=await Promise.all([
  supabaseClient.from('strength_sets').select('workout_id,exercise_name,exercise_order,set_number,weight_kg,repetitions').in('workout_id',ids).order('exercise_order').order('set_number'),
  supabaseClient.from('activities').select('id,started_at,duration_seconds,avg_hr,source').in('id',activityIds)
 ]);
 if(setError||activityError){box.textContent='Krafttrainingsdetails konnten nicht geladen werden: '+(setError||activityError).message;return;}
 const activityMap=new Map((activities||[]).map(a=>[a.id,a])),setsByWorkout=new Map();
 for(const set of sets||[]){if(!setsByWorkout.has(set.workout_id))setsByWorkout.set(set.workout_id,[]);setsByWorkout.get(set.workout_id).push(set);}
 box.innerHTML=workouts.map(w=>{
  const a=activityMap.get(w.activity_id),d=a?new Date(a.started_at):new Date(w.created_at),day=d.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit',year:'numeric'}),time=d.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'});
  const sets=setsByWorkout.get(w.id)||[],groups=new Map();
  for(const s of sets){if(!groups.has(s.exercise_order))groups.set(s.exercise_order,{name:s.exercise_name,sets:[]});groups.get(s.exercise_order).sets.push(s);}
  const detail=[...groups.values()].map(g=>'<li><strong>'+escapeHtml(g.name)+'</strong>: '+g.sets.map(s=>(s.weight_kg==null?'Körpergewicht':String(s.weight_kg).replace('.',',')+' kg')+' × '+s.repetitions).join(' · ')+'</li>').join('');
  const metrics=[a?.duration_seconds?Math.round(a.duration_seconds/60)+' min':'',a?.avg_hr?'Ø '+a.avg_hr+' bpm':'',a?.source==='garmin'?'Garmin-Daten verknüpft':'UltraCoach-Eintrag'].filter(Boolean).join(' · ');
  return '<article class="strength-history-card"><div class="strength-history-top"><strong>'+day+' · '+time+'</strong><span>'+escapeHtml(metrics)+'</span></div><ul>'+detail+'</ul>'+(w.notes?'<p>'+escapeHtml(w.notes)+'</p>':'')+'</article>';
 }).join('');
}

let strengthProgressRows=[];
function renderStrengthProgress(){
 const select=$('#strength-progress-exercise'),summary=$('#strength-progress-summary'),chart=$('#strength-progress-chart'),history=$('#strength-progress-history');if(!select||!summary||!chart||!history)return;
 const names=[...new Set(strengthProgressRows.map(r=>r.exercise_name))].sort((a,b)=>a.localeCompare(b,'de')),previous=select.value;
 select.innerHTML=names.length?names.map(n=>'<option value="'+escapeHtml(n)+'">'+escapeHtml(n)+'</option>').join(''):'<option value="">Noch keine Übungen vorhanden</option>';if(names.includes(previous))select.value=previous;
 const name=select.value,rows=strengthProgressRows.filter(r=>r.exercise_name===name).sort((a,b)=>a.date-b.date);
 if(!rows.length){summary.innerHTML='<p class="muted">Sobald du Krafttrainings mit Übungen und Sätzen gespeichert hast, erscheint hier dein Fortschritt.</p>';chart.innerHTML='';history.innerHTML='';return;}
 const weighted=rows.some(r=>r.weighted),metric=weighted?'e1rm':'reps',valid=rows.filter(r=>metric==='e1rm'?r.e1rm>0:r.reps>0),last=valid.at(-1),prior=valid.length>1?valid.at(-2):null,fmt=n=>Number(n).toLocaleString('de-DE',{maximumFractionDigits:1});
 let delta=prior?'<strong class="strength-progress-change">'+(last[metric]-prior[metric]>=0?'+':'')+fmt(last[metric]-prior[metric])+(metric==='e1rm'?' kg':' Wdh.')+' ('+(last[metric]-prior[metric]>=0?'+':'')+fmt((last[metric]-prior[metric])/prior[metric]*100)+' %)</strong><span class="muted">gegenüber der vorherigen Einheit</span>':'<span class="muted">Für einen Vergleich ist eine weitere Einheit nötig.</span>';
 summary.innerHTML='<div class="strength-progress-kpis"><article><small>'+(weighted?'Geschätztes 1RM':'Wiederholungen')+' · zuletzt</small><strong>'+fmt(last[metric])+(metric==='e1rm'?' kg':'')+'</strong><span>'+last.dateLabel+'</span></article><article><small>Trainingsvolumen · zuletzt</small><strong>'+fmt(last.volume)+(last.weighted?' kg':' Wdh.')+'</strong><span>'+last.setCount+' Arbeitssätze</span></article></div><div class="strength-progress-delta">'+delta+'</div>';
 if(valid.length<2)chart.innerHTML='<p class="muted">Für eine Verlaufskurve werden mindestens zwei vergleichbare Einheiten benötigt.</p>';
 else{const vals=valid.slice(-12),rawMin=Math.min(...vals.map(r=>r[metric])),rawMax=Math.max(...vals.map(r=>r[metric])),span=Math.max(1,rawMax-rawMin),W=680,H=260,L=64,R=18,T=22,B=56,min=Math.max(0,Math.floor((rawMin-span*.12)/5)*5),max=Math.ceil((rawMax+span*.12)/5)*5,xFor=i=>L+i*(W-L-R)/Math.max(1,vals.length-1),yFor=v=>H-B-(v-min)/(max-min)*(H-T-B),pts=vals.map((r,i)=>({x:xFor(i),y:yFor(r[metric]),r})),poly=pts.map(p=>p.x+','+p.y).join(' '),dots=pts.map(p=>'<circle cx="'+p.x+'" cy="'+p.y+'" r="5" fill="#f47721"><title>'+p.r.dateLabel+': '+fmt(p.r[metric])+(metric==='e1rm'?' kg':' Wdh.')+'</title></circle>').join(''),tickPoints=chartDateTicks(vals.map(r=>({date:r.dateLabel})),xFor).map(t=>({...t,label:vals.find(r=>Math.abs(xFor(vals.indexOf(r))-t.x)<.1)?.shortDate||t.label}));
 chart.innerHTML='<h4>'+(weighted?'Geschätztes 1RM · kg':'Wiederholungen je Einheit')+'</h4><svg viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Fortschrittsverlauf für '+escapeHtml(name)+' mit beschrifteten Achsen">'+svgAxisMarkup({width:W,height:H,left:L,right:R,top:T,bottom:B,yMin:min,yMax:max,yTicks:5,yFormat:v=>fmt(v),xTicks:tickPoints,xTitle:"Trainingseinheit",yTitle:weighted?"Geschätztes 1RM (kg)":"Wiederholungen"})+'<polyline points="'+poly+'" fill="none" stroke="#f47721" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>'+dots+'</svg><p class="muted">Letzte '+vals.length+' Einheiten · '+(weighted?'Epley-Schätzwert aus Sätzen mit höchstens 12 Wiederholungen.':'Gesamtwiederholungen je Einheit.')+'</p>';}
 history.innerHTML='<h4>Letzte Einheiten</h4>'+rows.slice(-8).reverse().map(r=>'<div class="strength-progress-row"><span>'+r.dateLabel+'</span><strong>'+(r.e1rm?fmt(r.e1rm)+' kg e1RM':fmt(r.reps)+' Wdh.')+'</strong><small>'+fmt(r.volume)+(r.weighted?' kg':' Wdh.')+' · '+r.setCount+' Sätze</small></div>').join('');
}
async function loadStrengthProgress(){
 const summary=$('#strength-progress-summary');if(!summary||!supabaseClient||!session)return;summary.innerHTML='<p class="muted">Kraftfortschritt wird geladen …</p>';
 try{const {data:workouts,error}=await supabaseClient.from('strength_workouts').select('id,activity_id,created_at').order('created_at',{ascending:true}).limit(500);if(error)throw error;
 if(!workouts?.length){strengthProgressRows=[];renderStrengthProgress();return;}
 const ids=workouts.map(w=>w.id),activityIds=workouts.map(w=>w.activity_id).filter(Boolean);
 const [{data:sets,error:setError},{data:activities,error:activityError}]=await Promise.all([supabaseClient.from('strength_sets').select('workout_id,exercise_name,weight_kg,repetitions').in('workout_id',ids),supabaseClient.from('activities').select('id,started_at').in('id',activityIds)]);
 if(setError||activityError)throw setError||activityError;const activityMap=new Map((activities||[]).map(a=>[a.id,a])),dates=new Map(workouts.map(w=>[w.id,new Date(activityMap.get(w.activity_id)?.started_at||w.created_at)])),groups=new Map();
 for(const s of sets||[]){const key=s.workout_id+'|'+String(s.exercise_name||'').trim();if(!groups.has(key))groups.set(key,{workout_id:s.workout_id,exercise_name:String(s.exercise_name||'').trim(),sets:[]});groups.get(key).sets.push(s);}
 strengthProgressRows=[];for(const g of groups.values()){if(!g.exercise_name)continue;const date=dates.get(g.workout_id)||new Date(),weightedSets=g.sets.filter(s=>s.weight_kg!==null&&Number(s.weight_kg)>0&&Number(s.repetitions)>0),reps=g.sets.reduce((n,s)=>n+(Number(s.repetitions)||0),0),volume=weightedSets.length?weightedSets.reduce((n,s)=>n+Number(s.weight_kg)*Number(s.repetitions||0),0):reps,e1rm=weightedSets.filter(s=>Number(s.repetitions)<=12).reduce((m,s)=>Math.max(m,Number(s.weight_kg)*(1+Number(s.repetitions)/30)),0);
 strengthProgressRows.push({workout_id:g.workout_id,exercise_name:g.exercise_name,date,dateLabel:date.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric'}),shortDate:date.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'}),weighted:weightedSets.length>0,e1rm,reps,volume,setCount:g.sets.length});}
 strengthProgressRows.sort((a,b)=>a.date-b.date);renderStrengthProgress();
 }catch(e){summary.innerHTML='<p class="muted">Kraftfortschritt konnte nicht geladen werden: '+escapeHtml(e.message||'Unbekannter Fehler')+'</p>';}
}
$('#strength-progress-exercise')?.addEventListener('change',renderStrengthProgress);

function bindStrengthEntry(){
 const form=$('#strength-workout-form'),host=$('#strength-exercises');
 if(!form||!host)return;
 const parts=localDateTimeParts();
 if(!$('#strength-date').value)$('#strength-date').value=parts.date;
 if(!$('#strength-time').value)$('#strength-time').value=parts.time;
 if(!host.querySelector('[data-exercise]'))addStrengthExercise();
 loadStrengthActivityMatches();
 if(document.documentElement.dataset.strengthEntryBound==='yes')return;
 document.documentElement.dataset.strengthEntryBound='yes';
 document.addEventListener('click',event=>{
  const add=event.target.closest('#strength-add-exercise');
  if(add){event.preventDefault();addStrengthExercise();$('#strength-status').textContent='Weitere Übung hinzugefügt.';return;}
  const button=event.target.closest('#strength-exercises button');
  if(!button)return;
  event.preventDefault();
  const exercise=button.closest('[data-exercise]');
  if(button.hasAttribute('data-add-set')&&exercise){
   const rows=exercise.querySelector('.strength-set-rows'),n=rows.querySelectorAll('[data-set-row]').length+1;
   rows.insertAdjacentHTML('beforeend','<div class="strength-set-row" data-set-row><strong>'+n+'</strong><input data-weight type="number" min="0" max="1000" step="0.5" inputmode="decimal" placeholder="kg"><input data-reps type="number" min="1" max="1000" step="1" inputmode="numeric" placeholder="Wdh."><button type="button" class="text-button" data-remove-set aria-label="Satz entfernen">×</button></div>');
  }else if(button.hasAttribute('data-remove-set')&&exercise){
   const rows=exercise.querySelectorAll('[data-set-row]');
   if(rows.length===1){rows[0].querySelector('[data-weight]').value='';rows[0].querySelector('[data-reps]').value='';}
   else button.closest('[data-set-row]')?.remove();
   renumberStrengthSets(exercise);
  }else if(button.hasAttribute('data-remove-exercise')&&exercise){
   if(host.querySelectorAll('[data-exercise]').length>1)exercise.remove();
   else{exercise.querySelector('[data-exercise-name]').value='';exercise.querySelector('.strength-set-rows').innerHTML='';}
  }
 });
 document.addEventListener('change',event=>{if(event.target.id==='strength-date')loadStrengthActivityMatches();});
 document.addEventListener('submit',async event=>{
  if(event.target.id!=='strength-workout-form')return;
  event.preventDefault();event.stopPropagation();
  const button=$('#strength-save'),status=$('#strength-status');
  if(button.disabled)return;
  if(!session?.user?.id){status.textContent='Bitte melde dich erneut an.';return;}
  const date=$('#strength-date').value,time=$('#strength-time').value,durationRaw=$('#strength-duration').value,notes=$('#strength-notes').value.trim();
  const exerciseRows=[...host.querySelectorAll('[data-exercise]')],sets=[];
  if(!exerciseRows.length){status.textContent='Bitte füge mindestens eine Übung hinzu.';return;}
  for(let i=0;i<exerciseRows.length;i++){
   const exercise=exerciseRows[i],name=exercise.querySelector('[data-exercise-name]').value.trim();
   if(!name){status.textContent='Bitte gib jeder Übung einen Namen.';exercise.querySelector('[data-exercise-name]').focus();return;}
   const rows=[...exercise.querySelectorAll('[data-set-row]')];if(!rows.length){status.textContent='Jede Übung braucht mindestens einen Satz.';return;}
   for(let j=0;j<rows.length;j++){
    const weight=rows[j].querySelector('[data-weight]').value,reps=Number(rows[j].querySelector('[data-reps]').value);
    if(!Number.isInteger(reps)||reps<1){status.textContent='Bitte trage für jeden Satz gültige Wiederholungen ein.';rows[j].querySelector('[data-reps]').focus();return;}
    const kg=weight===''?null:Number(weight);
    if(kg!==null&&(!Number.isFinite(kg)||kg<0||kg>1000)){status.textContent='Bitte prüfe die Gewichtsangabe.';return;}
    sets.push({exercise_name:name,exercise_order:i+1,set_number:j+1,weight_kg:kg,repetitions:reps});
   }
  }
  if(!date||!time){status.textContent='Bitte Datum und Beginn angeben.';return;}
  if(durationRaw&&(!Number.isInteger(Number(durationRaw))||Number(durationRaw)<1||Number(durationRaw)>600)){status.textContent='Bitte prüfe die Dauer.';return;}
  button.disabled=true;button.textContent='Speichere …';status.textContent='Krafttraining wird gespeichert …';
  let activityId=$('#strength-activity-match').value,newActivity=false,workoutId=null,createdWorkout=false,backupSets=[];
  try{
   if(activityId){
    const {data,error}=await supabaseClient.from('activities').select('id,user_id').eq('id',activityId).single();
    if(error||data?.user_id!==session.user.id)throw new Error('Die ausgewählte Garmin-Einheit konnte nicht sicher zugeordnet werden.');
   }else{
    const startedAt=new Date(date+'T'+time);
    if(Number.isNaN(startedAt.getTime()))throw new Error('Datum oder Uhrzeit ist ungültig.');
    const row={user_id:session.user.id,source:'ultracoach',source_activity_id:'strength-'+crypto.randomUUID(),activity_type:'strength_training',started_at:startedAt.toISOString(),duration_seconds:durationRaw?Number(durationRaw)*60:null,distance_m:null,raw_data:{manual_strength_entry:true}};
    const {data,error}=await supabaseClient.from('activities').insert(row).select('id').single();
    if(error)throw error;activityId=data.id;newActivity=true;
   }
   const {data:existing,error:existingError}=await supabaseClient.from('strength_workouts').select('id').eq('activity_id',activityId).maybeSingle();
   if(existingError)throw existingError;
   if(existing){
    workoutId=existing.id;
    const {data:oldSets,error:backupError}=await supabaseClient.from('strength_sets').select('exercise_name,exercise_order,set_number,weight_kg,repetitions').eq('workout_id',workoutId);
    if(backupError)throw backupError;backupSets=oldSets||[];
    const {error}=await supabaseClient.from('strength_workouts').update({notes}).eq('id',workoutId);if(error)throw error;
    const {error:deleteError}=await supabaseClient.from('strength_sets').delete().eq('workout_id',workoutId);if(deleteError)throw deleteError;
   }else{
    const {data,error}=await supabaseClient.from('strength_workouts').insert({user_id:session.user.id,activity_id:activityId,notes}).select('id').single();
    if(error)throw error;workoutId=data.id;createdWorkout=true;
   }
   const {error:setsError}=await supabaseClient.from('strength_sets').insert(sets.map(s=>({...s,user_id:session.user.id,workout_id:workoutId})));
   if(setsError)throw setsError;
   status.textContent='Gespeichert: '+exerciseRows.length+' Übungen, '+sets.length+' Sätze.';
   $('#strength-notes').value='';$('#strength-duration').value='';host.innerHTML='';strengthExerciseIndex=0;addStrengthExercise();
   await Promise.all([loadStrengthWorkouts(),loadStrengthProgress(),loadActivities(),loadDashboard(),loadPerformanceDevelopment()]);
    await syncStravaActivities({silent:true});
  }catch(error){
   if(workoutId){
    await supabaseClient.from('strength_sets').delete().eq('workout_id',workoutId);
    if(createdWorkout)await supabaseClient.from('strength_workouts').delete().eq('id',workoutId);
    else if(backupSets.length)await supabaseClient.from('strength_sets').insert(backupSets.map(s=>({...s,user_id:session.user.id,workout_id:workoutId})));
   }
   if(newActivity&&activityId)await supabaseClient.from('activities').delete().eq('id',activityId);
   status.textContent='Speichern fehlgeschlagen: '+(error.message||'Unbekannter Fehler')+'. Die Eingaben wurden beibehalten.';
  }finally{button.disabled=false;button.textContent='Krafttraining speichern';}
 },true);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindStrengthEntry,{once:true});else bindStrengthEntry();

async function syncRecentGarmin({silent=false,skipStrava=false}={}){
 if(syncPromise)return syncPromise;
 if(!session?.access_token||!cfg.apiBaseUrl)return;
 const status=$('#garmin-status'),message=$('#garmin-message'),button=$('#garmin-sync');
 if(!silent&&button){button.disabled=true;button.textContent='Synchronisiere …';}
 if(!silent&&status)status.textContent='Synchronisierung läuft';
 if(message)message.textContent=silent?'Prüfe neue Garmin-Aktivitäten …':'Suche nach neuen Garmin-Aktivitäten (mit 7 Tagen Überlappung) …';
 syncPromise=(async()=>{
  try{
   let start=0,cutoff=null,total=0,done=false,passes=0;
   while(!done&&passes<20){
    const body={start};if(cutoff)body.cutoff=cutoff;
    const response=await fetch(cfg.apiBaseUrl+'/api/v1/garmin/sync',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify(body)});
    const result=await response.json();if(!response.ok)throw new Error(result.message||result.error||('HTTP '+response.status));
    cutoff=result.cutoff;start=result.nextStart;done=!!result.done;total+=result.imported||0;passes++;
    if(!silent&&message)message.textContent='Neue Aktivitäten werden geprüft … '+total+' aktualisiert';
   }
   if(!done)throw new Error('Synchronisierung benötigt weitere Abschnitte. Bitte erneut versuchen.');
   if(status)status.textContent='Synchronisiert';
   if(message)message.textContent=total?total+' Garmin-Aktivitäten im Überlappungszeitraum geprüft/aktualisiert.':'Keine neuen Garmin-Aktivitäten gefunden.';
   await Promise.all([loadActivities(),loadDashboard(),loadLoadRecovery(),loadGearWarnings()]);
   const strava=skipStrava?null:await syncStravaActivities({silent:true});
   return {ok:true,total,strava};
  }catch(e){if(status)status.textContent='Synchronisierung fehlgeschlagen';if(message)message.textContent=e.message||'Unbekannter Fehler';if(!silent)throw e;return {ok:false,error:e.message||'Unbekannter Fehler'};}
  finally{if(button){button.disabled=false;button.textContent='Neue Aktivitäten synchronisieren';}syncPromise=null;}
 })();
 return syncPromise;
}

async function syncRecentGarminHealth({force=false,silent=false}={}){
 if(!session?.access_token||!cfg.apiBaseUrl)return {ok:false,error:"Garmin-Verbindung fehlt."};
 const status=$('#garmin-health-status'),message=$('#garmin-health-message');
 if(!silent&&status)status.textContent='Synchronisierung läuft';
 if(!silent&&message)message.textContent='Garmin-Gesundheitsdaten der letzten 30 Tage werden aktualisiert …';
 try{
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/garmin/health/sync',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({force})});
  const result=await response.json();
  if(!response.ok)throw new Error(result.message||result.error||('HTTP '+response.status));
  if(status)status.textContent=result.skipped?'Aktuell':'Synchronisiert';
  if(message)message.textContent=result.skipped?'Zuletzt aktualisiert: '+new Date(result.lastSynced).toLocaleString('de-DE'):(result.saved+' Gesundheitsdatenbereiche aktualisiert · '+result.fromDate+' bis '+result.toDate+'.');
  await loadLoadRecovery();
  return {ok:true,...result};
 }catch(e){
  if(status)status.textContent='Synchronisierung fehlgeschlagen';
  if(message)message.textContent=e.message||'Unbekannter Fehler';
  return {ok:false,error:e.message||'Unbekannter Fehler'};
 }
}
async function syncAllGarmin({silent=false,forceHealth=false}={}){
 if(allSyncPromise)return allSyncPromise;
 const button=$('#sync-all-garmin'),status=$('#sync-all-status');
 if(button){button.disabled=true;button.textContent='Daten werden aktualisiert …';}
 if(status)status.textContent='Aktivitäten und Gesundheitsdaten werden synchronisiert …';
 allSyncPromise=(async()=>{
  try{
   const activities=await syncRecentGarmin({silent});
   if(!activities?.ok)throw new Error('Aktivitäten: '+(activities?.error||'Synchronisierung fehlgeschlagen'));
   const health=await syncRecentGarminHealth({force:forceHealth,silent});
   if(!health?.ok)throw new Error('Gesundheitsdaten: '+(health?.error||'Synchronisierung fehlgeschlagen'));
   if(status)status.textContent='Alle Garmin-Daten sind aktuell. '+(health.skipped?'Gesundheitsdaten waren bereits aktuell.':health.saved+' Gesundheitsdatenbereiche aktualisiert.');
   await Promise.all([loadDashboard(),loadActivities(),loadLoadRecovery()]);
   await loadGearWarnings();
   await loadCoachPlanStatus();
   return {ok:true,activities,health};
  }catch(e){
   if(status)status.textContent='Aktualisierung unvollständig: '+(e.message||'Unbekannter Fehler');
   return {ok:false,error:e.message||'Unbekannter Fehler'};
  }finally{
   if(button){button.disabled=false;button.textContent='Alle Garmin-Daten aktualisieren';}
   allSyncPromise=null;
  }
 })();
 return allSyncPromise;
}
$('#sync-all-garmin')?.addEventListener('click',async()=>{await syncAllGarmin({silent:false,forceHealth:true});});

$('#garmin-sync')?.addEventListener('click',async()=>{try{await syncRecentGarmin();await loadGearWarnings();}catch{}});
$('#garmin-import')?.addEventListener('click',async()=>{
 const button=$('#garmin-import'),status=$('#garmin-status'),message=$('#garmin-message');
 if(!session?.access_token){message.textContent='Bitte melde dich erneut an.';return;}
 if(!cfg.apiBaseUrl){message.textContent='Worker-URL fehlt.';return;}
 button.disabled=true;button.textContent='Import läuft …';status.textContent='Verbunden';message.textContent='Garmin-Historie wird seitenweise importiert. Bitte die App geöffnet lassen.';
 try{
  let start=0,total=0,pages=0,done=false;
  while(!done&&pages<100){
   const response=await fetch(cfg.apiBaseUrl+'/api/v1/garmin/import',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({start})});
   const result=await response.json();
   if(!response.ok)throw new Error((result.error||response.status)+(result.status?' ('+result.status+')':'')+(result.detail?' – '+result.detail:''));
   total+=result.imported||0;start=result.nextStart;done=!!result.done;pages++;
   message.textContent=done?`Import abgeschlossen. ${total} Aktivitäten in ${pages} Abschnitten synchronisiert.`:`${start} Garmin-Aktivitäten geprüft, ${total} gespeichert/aktualisiert …`;
  }
  status.textContent=done?'Import abgeschlossen':'Import pausiert';
  if(!done)message.textContent+=' Tippe erneut auf Importieren, um fortzufahren.';
  await Promise.all([loadActivities(),loadDashboard()]);
  await loadGearWarnings();
 }catch(e){status.textContent='Import fehlgeschlagen';message.textContent=e.message||'Unbekannter Fehler';}
 finally{button.disabled=false;button.textContent='Gesamte Garmin-Historie importieren';}
});
loadActivities();



$('#garmin-fit-upload-form')?.addEventListener('submit',async e=>{
 e.preventDefault();const input=$('#garmin-fit-file'),button=$('#garmin-fit-upload'),status=$('#garmin-fit-status'),file=input?.files?.[0];
 if(!file)return; if(!session?.access_token||!cfg.apiBaseUrl){status.textContent='Bitte anmelden und die API-Verbindung prüfen.';return;}
 if(!file.name.toLowerCase().endsWith('.fit')){status.textContent='Bitte eine originale .FIT-Datei auswählen.';return;}
 button.disabled=true;button.textContent='FIT-Datei wird verarbeitet …';status.textContent='Datei wird geprüft, dekodiert und einer Garmin-Aktivität zugeordnet.';
 try{const body=new FormData();body.append('file',file,file.name);const response=await fetch(cfg.apiBaseUrl+'/api/v1/garmin/fit-upload',{method:'POST',headers:{Authorization:'Bearer '+session.access_token},body});const result=await response.json();if(!response.ok)throw new Error((result.message||result.error||'Upload fehlgeschlagen')+(result.detail?' · '+result.detail:''));const c=result.coverage||{};status.textContent='Erfolgreich zugeordnet: '+new Date(result.started_at).toLocaleString('de-DE')+' · '+result.record_count+' Messpunkte ('+result.sample_count+' gespeichert). Herzfrequenz '+(c.hr||0)+', Tempo '+(c.spd||0)+', Bodenkontaktzeit '+(c.gct||0)+', vertikale Bewegung '+(c.vo||0)+', Balance '+(c.balance||0)+' Messungen.';await Promise.all([loadRunningDynamicsDevelopment(),loadPerformanceDevelopment(),loadGarminMetricsDevelopment()]);}
 catch(err){status.textContent=err.message||'FIT-Upload fehlgeschlagen.';}
 finally{button.disabled=false;button.textContent='FIT-Datei hochladen und auswerten';}
});

$('#garmin-health-import')?.addEventListener('click',async()=>{
 const button=$('#garmin-health-import');
 button.disabled=true;button.textContent='Gesundheitsdaten werden aktualisiert …';
 try{await syncRecentGarminHealth({force:true,silent:false});}
 finally{button.disabled=false;button.textContent='Gesundheitsdaten erneut laden';}
});



function formatCoachDates(value){
 return String(value??'').replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g,(_,y,m,d)=>d+'.'+m+'.'+y);
}
function formatCoachDateTime(value){
 if(!value)return '';
 const date=new Date(value);
 return Number.isNaN(date.getTime())?formatCoachDates(value):date.toLocaleString('de-DE',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'});
}

function escapeHtml(value){return String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function inlineMarkdown(value){
 let s=escapeHtml(value);
 s=s.replace(/\x60([^\x60]+)\x60/g,'<code>$1</code>');
 s=s.replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>');
 s=s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g,'$1<em>$2</em>');
 return s;
}
function markdownToHtml(markdown){
 const lines=formatCoachDates(markdown||'').replace(/\r/g,'').split('\n'),out=[];let paragraph=[],listType=null,listItems=[];
 const flushParagraph=()=>{if(paragraph.length){out.push('<p>'+paragraph.map(inlineMarkdown).join('<br>')+'</p>');paragraph=[];}};
 const flushList=()=>{if(listType){out.push('<'+listType+'>'+listItems.map(x=>'<li>'+inlineMarkdown(x)+'</li>').join('')+'</'+listType+'>');listType=null;listItems=[];}};
 const isTableLine=s=>s.trim().startsWith('|')&&s.trim().endsWith('|');
 for(let i=0;i<lines.length;i++){
  const line=lines[i],trim=line.trim();
  if(!trim){flushParagraph();flushList();continue;}
  if(isTableLine(trim)&&i+1<lines.length&&/^\|?[\s:|-]+\|?$/.test(lines[i+1].trim())){
   flushParagraph();flushList();const cells=x=>x.trim().replace(/^\||\|$/g,'').split('|').map(c=>c.trim());
   const head=cells(trim);i+=2;let rows=[];
   while(i<lines.length&&isTableLine(lines[i].trim())){rows.push(cells(lines[i]));i++;}
   i--;
   if(head[0]?.toLowerCase().includes('baustein')&&head[1]?.toLowerCase().includes('umsetzung')){
    out.push('<div class="recommendation-grid">'+rows.map(r=>'<article class="recommendation-card"><h4>'+inlineMarkdown(r[0]||'Empfehlung')+'</h4><div>'+inlineMarkdown(r[1]||'')+'</div></article>').join('')+'</div>');
   }else{
    out.push('<div class="recommendation-grid">'+rows.map(r=>'<article class="recommendation-card"><h4>'+inlineMarkdown(r[0]||'Empfehlung')+'</h4><div>'+head.slice(1).map((label,n)=>'<p class="recommendation-detail"><strong>'+inlineMarkdown(label)+':</strong> '+inlineMarkdown(r[n+1]||'–')+'</p>').join('')+'</div></article>').join('')+'</div>');
   }
   continue;
  }
  const h=trim.match(/^(#{1,3})\s+(.+)$/);
  if(h){flushParagraph();flushList();const level=h[1].length;out.push('<h'+(level+1)+'>'+inlineMarkdown(h[2])+'</h'+(level+1)+'>');continue;}
  const bullet=trim.match(/^[-•]\s+(.+)$/),ordered=trim.match(/^\d+[.)]\s+(.+)$/);
  if(bullet||ordered){flushParagraph();const type=bullet?'ul':'ol';if(listType&&listType!==type)flushList();listType=type;listItems.push((bullet||ordered)[1]);continue;}
  flushList();paragraph.push(trim);
 }
 flushParagraph();flushList();return out.join('');
}
function formatChartDate(value){const match=String(value||'').match(/^(\d{4})-(\d{2})-(\d{2})/);return match?match[3]+'.'+match[2]:formatCoachDates(value||'');}
function coachChart(title,field,rows,unit){
 const max=Math.max(1,...rows.map(x=>Number(x[field])||0));
 return '<section class="chart-card"><h4>'+title+'</h4><div class="chart-bars">'+rows.map(x=>{
  const v=Number(x[field])||0,pct=v>0?Math.max(3,Math.round(v/max*100)):0,label=formatChartDate(x.week_start||'');
  return '<div class="chart-column"><span class="chart-value">'+v.toLocaleString('de-DE',{maximumFractionDigits:1})+'</span><div class="chart-track"><div class="chart-bar" style="height:'+pct+'%"></div></div><span class="chart-label">'+label+'</span></div>';
 }).join('')+'</div><p class="chart-unit">'+unit+' · jeweils Montag bis Sonntag · Balkenhöhe relativ zum Höchstwert</p></section>';
}
async function loadCoachPlanStatus(){
 const status=$('#plan-change-status');if(!status||!session?.access_token||!cfg.apiBaseUrl)return;
 status.textContent='Trainingsplan und aktuelle Daten werden abgeglichen …';
 try{const r=await fetch(cfg.apiBaseUrl+'/api/v1/coach/plan-status',{headers:{Authorization:'Bearer '+session.access_token}});const data=await r.json();if(!r.ok)throw new Error(data.message||data.error||('HTTP '+r.status));
 if(!data.found){status.textContent='Noch kein gespeicherter Trainingsplan zum Vergleichen vorhanden.';return;}
 if(data.changed){status.textContent='Änderung erkannt: '+(data.reasons||[]).join(' ');status.classList.add('notice-warning');$('#run-coach-analysis')?.classList.add('plan-update-needed');}
 else{status.textContent='Dein Trainingsplan ist aktuell. Keine relevanten Änderungen erkannt.';status.classList.remove('notice-warning');$('#run-coach-analysis')?.classList.remove('plan-update-needed');}
 }catch(e){status.textContent='Planänderungen konnten nicht geprüft werden: '+(e.message||'Fehler');}
}
async function loadLatestCoachAnalysis(){
 const status=$('#coach-status'),output=$('#coach-output');
 if(!supabaseClient||!session?.access_token||!cfg.apiBaseUrl||!output)return;
 status.textContent='Suche deine letzte gespeicherte Analyse …';
 try{
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/coach/latest',{headers:{Authorization:'Bearer '+session.access_token}});
  const result=await response.json();
  if(!response.ok)throw new Error(result.message||result.error||('HTTP '+response.status));
  if(!result.found){renderOverviewRecommendation('');status.textContent='Noch keine gespeicherte Analyse vorhanden. Du kannst eine neue Wochenanalyse erstellen.';return;}
  renderCoachReport(output,result);loadOpenAIBilling(true);
  renderOverviewRecommendation(result.analysis||'',result);
  renderCalendarTrainingSchedule(result.training_schedule||[]);
  const created=formatCoachDateTime(result.created_at),healthUpdated=formatCoachDateTime(result.health_data_updated_at);
  status.textContent='Letzte Analyse geladen · '+formatCoachDates(result.period_start)+' bis '+formatCoachDates(result.period_end)+(created?' · erstellt '+created:'')+' · gespeichert'+(result.analysis_outdated?' · neue Gesundheitsdaten seit '+healthUpdated+' – bitte neu berechnen':'');
 }catch(e){status.textContent='Gespeicherte Analyse konnte nicht geladen werden: '+(e.message||'Unbekannter Fehler');}
}
let currentTrainingSchedule=[];
function trainingSportMeta(item){
 const source=[item.title,item.description].filter(Boolean).join(' ').toLowerCase();
 if(/kraft|strength|gym|core|rumpf/.test(source))return {icon:'🏋️',label:'Kraft',kind:'strength'};
 if(/rad|bike|cycling|fahrrad/.test(source))return {icon:'🚴',label:'Rad',kind:'bike'};
 if(/schwimm|swim/.test(source))return {icon:'🏊',label:'Schwimmen',kind:'swim'};
 if(/wandern|hike/.test(source))return {icon:'🥾',label:'Wandern',kind:'hike'};
 if(/pause|regeneration|ruhe|rest/.test(source))return {icon:'🌿',label:'Regeneration',kind:'recovery'};
 return {icon:'🏃',label:'Laufen',kind:'run'};
}
function renderTrainingSessionVisual(item){
 const description=String(item.description||'').trim(),reason=String(item.reason||'').trim();
 if(!description&&!reason)return '';
 const chips=[];
 const paces=[...new Set(description.match(/\b\d{1,2}:\d{2}(?:\s*[-–]\s*\d{1,2}:\d{2})?\s*(?:min\s*\/\s*km|\/\s*km)\b/gi)||[])];
 paces.forEach(x=>chips.push({label:'Zieltempo',value:x}));
 const zones=[...new Set(description.match(/\b(?:HF[- ]?)?(?:Zone|Z)\s*[1-5](?:\s*(?:bis|[-–])\s*[1-5])?\b/gi)||[])];
 zones.forEach(x=>chips.push({label:'Intensität',value:x}));
 const reps=[...new Set(description.match(/\b\d{1,2}\s*[×x]\s*\d+(?:[.,]\d+)?\s*(?:min(?:uten)?|sek(?:unden)?|m(?:eter)?|km)?\b/gi)||[])];
 reps.forEach(x=>chips.push({label:'Intervalle',value:x}));
 const lines=description.split(/\n|[•;]/).map(x=>x.trim()).filter(x=>x.length>5),phases=[];
 lines.forEach(line=>{const low=line.toLowerCase();let phase='';
  if(/einlaufen|warm.?up|aufwärm/.test(low))phase='Warm-up';
  else if(/intervall|hauptteil|tempoabschnitt|wiederhol/.test(low))phase='Hauptteil';
  else if(/trabpause|gehpause|pause|erholung|locker dazwischen/.test(low))phase='Pause';
  else if(/auslaufen|cool.?down|abwärm/.test(low))phase='Cool-down';
  if(phase&&!phases.some(x=>x.phase===phase&&x.text===line)){
   const repeated=[...line.matchAll(/(\d+)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(min(?:uten)?|sek(?:unden)?)\b/gi)];
   let explicitMinutes=repeated.reduce((sum,m)=>sum+Number(m[1])*Number(m[2].replace(',','.'))*(m[3].toLowerCase().startsWith('sek')?1/60:1),0);
   const remainder=line.replace(/(\d+)\s*[×x]\s*(\d+(?:[.,]\d+)?)\s*(min(?:uten)?|sek(?:unden)?)\b/gi,' ');
   explicitMinutes+=[...remainder.matchAll(/(\d+(?:[.,]\d+)?)\s*(min(?:uten)?|sek(?:unden)?)\b/gi)].reduce((sum,m)=>sum+Number(m[1].replace(',','.'))*(m[2].toLowerCase().startsWith('sek')?1/60:1),0);
   phases.push({phase,text:line,minutes:explicitMinutes});
  }
 });
 const phaseIcon={'Warm-up':'↗','Hauptteil':'⚡','Pause':'Ⅱ','Cool-down':'↘'};
 const phaseClass={'Warm-up':'warmup','Hauptteil':'work','Pause':'rest','Cool-down':'cooldown'};
 const allTimed=phases.length>1&&phases.every(x=>x.minutes>0),totalPhaseMinutes=phases.reduce((sum,x)=>sum+x.minutes,0);
 const profile=phases.length>1?'<div class="session-load-profile"><div class="session-profile-heading"><strong>Belastungsverlauf</strong><small>'+(allTimed?'Zeitanteile aus Beschreibung':'Ablauf · schematisch')+'</small></div><div class="session-profile-bar" role="img" aria-label="Chronologischer Belastungsverlauf">'+phases.map(x=>'<span class="session-profile-segment '+phaseClass[x.phase]+'" style="flex-basis:'+(allTimed?(x.minutes/totalPhaseMinutes*100).toFixed(1):100/phases.length)+'%" title="'+escapeHtml(x.phase+': '+x.text)+'"></span>').join('')+'</div><div class="session-profile-legend">'+phases.map(x=>'<span><i class="'+phaseClass[x.phase]+'"></i>'+x.phase+(allTimed?' · '+(Math.round(x.minutes*10)/10)+' min':'')+'</span>').join('')+'</div></div>':'';
 const phaseMarkup=phases.length?'<div class="session-phase-track">'+phases.map(x=>'<div class="session-phase"><span>'+phaseIcon[x.phase]+'</span><div><small>'+x.phase+'</small><p>'+escapeHtml(x.text)+'</p></div></div>').join('')+'</div>':'';
 const chipMarkup=chips.length?'<div class="session-target-chips">'+chips.map(x=>'<span class="session-target-chip"><small>'+x.label+'</small><strong>'+escapeHtml(x.value)+'</strong></span>').join('')+'</div>':'';
 const focus=reason?'<div class="session-focus"><span>◎</span><div><small>Trainingsziel</small><strong>'+escapeHtml(reason)+'</strong></div></div>':'';
 if(!profile&&!phaseMarkup&&!chipMarkup&&!focus)return '';
 return '<div class="session-visual">'+focus+chipMarkup+profile+phaseMarkup+'</div>';
}

function renderCalendarTrainingSchedule(schedule){
 currentTrainingSchedule=Array.isArray(schedule)?schedule:[];
 const box=$('#calendar-training-schedule');if(!box)return;
 if(!currentTrainingSchedule.length){box.innerHTML='<p class="calendar-empty">Noch kein konkreter Trainingsplan vorhanden. Erstelle eine neue Wochenanalyse; UltraCoach plant dann einzelne Einheiten passend zu deinen Diensten und Urlaubstagen.</p>';return;}
 const sorted=currentTrainingSchedule.map((item,index)=>({...item,_index:index})).sort((a,b)=>(a.date||'').localeCompare(b.date||'')||(a.start_time||'').localeCompare(b.start_time||''));
 const groups=new Map();
 sorted.forEach(item=>{const key=item.date||'ohne-datum';if(!groups.has(key))groups.set(key,[]);groups.get(key).push(item);});
 const sportTotals={};
 sorted.forEach(item=>{const meta=trainingSportMeta(item),key=meta.kind;if(!sportTotals[key])sportTotals[key]={...meta,minutes:0,count:0};sportTotals[key].minutes+=Number(item.duration_minutes)||0;sportTotals[key].count++;});
 const sports=Object.values(sportTotals).sort((a,b)=>b.minutes-a.minutes||b.count-a.count);
 const totalMinutes=sorted.reduce((sum,item)=>sum+(Number(item.duration_minutes)||0),0);
 const totalHours=Math.floor(totalMinutes/60),remaining=totalMinutes%60;
 const dayData=[...groups.entries()].map(([date,items])=>({date,items,minutes:items.reduce((sum,x)=>sum+(Number(x.duration_minutes)||0),0)}));
 const maxDay=Math.max(1,...dayData.map(d=>d.minutes||d.items.length));
 const loadMarkup='<section class="week-load-panel"><div class="week-load-heading"><div><span class="eyebrow">BELASTUNGSVERTEILUNG</span><h4>Deine Trainingswoche</h4></div><div class="week-load-total">'+(totalMinutes?'<strong>'+totalHours+' h '+String(remaining).padStart(2,'0')+' min</strong><span>geplante Trainingszeit</span>':'<strong>'+sorted.length+' Einheiten</strong><span>keine Zeitangaben vorhanden</span>')+'</div></div><div class="week-load-controls"><span>Verteilung anzeigen</span><div class="week-load-switch"><button type="button" class="active" data-week-load-mode="time">Trainingszeit</button><button type="button" data-week-load-mode="count">Einheiten</button></div></div><div class="week-sport-load" id="week-sport-load">'+sports.map(s=>'<div class="week-sport-row" data-minutes="'+s.minutes+'" data-count="'+s.count+'"><span class="week-sport-name">'+s.icon+' '+s.label+'</span><div class="week-load-track"><i style="width:'+((totalMinutes?s.minutes/Math.max(1,...sports.map(x=>x.minutes)):s.count/Math.max(1,...sports.map(x=>x.count)))*100).toFixed(1)+'%"></i></div><strong class="week-sport-value">'+(totalMinutes?s.minutes+' min':s.count+'×')+'</strong></div>').join('')+'</div><div class="week-day-load">'+dayData.map(d=>{const date=d.date==='ohne-datum'?null:new Date(d.date+'T12:00:00');const day=date?date.toLocaleDateString('de-DE',{weekday:'short'}):'Offen';return '<div class="week-day-load-item" data-minutes="'+d.minutes+'" data-count="'+d.items.length+'" title="'+escapeHtml(date?date.toLocaleDateString('de-DE'):day)+'"><span>'+escapeHtml(day)+'</span><div class="week-load-track"><i style="width:'+((totalMinutes?d.minutes:d.items.length)/maxDay*100).toFixed(1)+'%"></i></div><strong>'+ (totalMinutes?d.minutes+'′':d.items.length+'×')+'</strong></div>';}).join('')+'</div></section>';
 const days=dayData.map(({date,items,minutes})=>{
  const d=date==='ohne-datum'?null:new Date(date+'T12:00:00');
  const label=d?d.toLocaleDateString('de-DE',{weekday:'short'}):'Termin';
  const dateLabel=d?d.toLocaleDateString('de-DE',{day:'2-digit',month:'2-digit'}):'Datum offen';
  return '<article class="week-plan-day"><div class="week-plan-day-head"><span class="week-plan-weekday">'+escapeHtml(label)+'</span><strong>'+escapeHtml(dateLabel)+'</strong><span class="week-plan-day-total">'+(minutes?minutes+' min':items.length+' Einh.')+'</span></div><div class="week-plan-session-stack">'+items.map(item=>{
   const meta=trainingSportMeta(item),duration=Number(item.duration_minutes)||0,description=String(item.description||'').trim(),sessionVisual=renderTrainingSessionVisual(item);
   return '<div class="week-plan-session '+meta.kind+'"><div class="week-plan-sport-icon" aria-hidden="true">'+meta.icon+'</div><div class="week-plan-session-copy"><div class="week-plan-session-meta"><span>'+meta.label+'</span><span>'+(item.start_time?escapeHtml(item.start_time)+' · ':'')+(duration?duration+' min':'Dauer offen')+'</span></div><h4>'+escapeHtml(item.title||'Training')+'</h4>'+sessionVisual+(description?'<details class="week-session-details"><summary>Vollständige Beschreibung</summary><p>'+escapeHtml(description)+'</p></details>':'')+(item.reason?'<small>'+escapeHtml(item.reason)+'</small>':'')+'<button type="button" class="secondary calendar-schedule-save" data-calendar-schedule="'+item._index+'">In „Training“ übernehmen</button><p class="calendar-schedule-status" id="calendar-schedule-status-'+item._index+'" role="status"></p></div></div>';
  }).join('')+'</div></article>';
 }).join('');
 box.innerHTML='<div class="week-plan-toolbar"><div><strong>'+groups.size+' Trainingstage</strong><span>'+currentTrainingSchedule.length+' geplante Einheiten</span></div><span class="week-plan-draft">Vorschlag · noch nicht im Kalender</span></div>'+loadMarkup+'<div class="week-plan-grid">'+days+'</div><div class="calendar-schedule-approval"><p>Einheiten bleiben Vorschläge, bis du sie bestätigst. Du kannst einzelne Termine übernehmen oder den gesamten Plan auf einmal speichern.</p><button type="button" id="calendar-approve-all">Alle Einheiten in „Training“ übernehmen</button><p id="calendar-approve-status" class="calendar-schedule-status" role="status"></p></div>';
}
async function saveSuggestedTraining(item,status){
 if(!session?.access_token)throw new Error('Bitte melde dich erneut an.');
 const start=new Date(item.date+'T'+item.start_time+':00');
 if(Number.isNaN(start.getTime()))throw new Error('Datum oder Uhrzeit ist ungültig.');
 const end=new Date(start.getTime()+Number(item.duration_minutes)*60000);
 const startIso=start.toISOString(),endIso=end.toISOString();
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode([item.title,startIso,endIso].join('|')));
 const key='uc-'+Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
 status.textContent='Wird im Kalender „Training“ gespeichert …';
 const response=await fetch(cfg.apiBaseUrl+'/api/v1/google/training-events',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({title:item.title,start:startIso,end:endIso,description:item.description,idempotencyKey:key})});
 const result=await response.json();if(!response.ok)throw new Error(result.detail||result.error||('HTTP '+response.status));
 status.textContent=(result.updated?'Termin aktualisiert: ':'Termin eingetragen: ')+formatCoachDateTime(result.event?.start);
}
$('#calendar-training-schedule')?.addEventListener('click',async e=>{
 const loadMode=e.target.closest('[data-week-load-mode]');
 if(loadMode){const mode=loadMode.dataset.weekLoadMode;document.querySelectorAll('[data-week-load-mode]').forEach(b=>b.classList.toggle('active',b===loadMode));document.querySelectorAll('#week-sport-load .week-sport-row').forEach(row=>{const value=Number(row.dataset[mode==='time'?'minutes':'count'])||0;const max=Math.max(1,...[...document.querySelectorAll('#week-sport-load .week-sport-row')].map(x=>Number(x.dataset[mode==='time'?'minutes':'count'])||0));row.querySelector('.week-load-track i').style.width=(value/max*100)+'%';row.querySelector('.week-sport-value').textContent=mode==='time'?(value?value+' min':'0 min'):value+'×';});document.querySelectorAll('.week-day-load-item').forEach(row=>{const val=Number(row.dataset[mode==='time'?'minutes':'count'])||0;const max=Math.max(1,...[...document.querySelectorAll('.week-day-load-item')].map(x=>Number(x.dataset[mode==='time'?'minutes':'count'])||0));row.querySelector('.week-load-track i').style.width=(val/max*100)+'%';row.querySelector('strong').textContent=mode==='time'?(val?val+'′':'0′'):val+'×';});return;}
 const approve=e.target.closest('#calendar-approve-all');
 if(approve){
  const status=$('#calendar-approve-status');approve.disabled=true;approve.textContent='Termine werden übernommen …';
  let saved=0,failed=0;
  for(let i=0;i<currentTrainingSchedule.length;i++){
   const item=currentTrainingSchedule[i],cardStatus=$('#calendar-schedule-status-'+i),cardButton=document.querySelector('[data-calendar-schedule="'+i+'"]');
   try{if(cardButton)cardButton.disabled=true;await saveSuggestedTraining(item,cardStatus);saved++;if(cardButton)cardButton.textContent='Im Kalender eingetragen';}
   catch(err){failed++;if(cardStatus)cardStatus.textContent='Eintragen fehlgeschlagen: '+(err.message||'Fehler');if(cardButton){cardButton.disabled=false;cardButton.textContent='Erneut versuchen';}}
  }
  status.textContent=saved+' von '+currentTrainingSchedule.length+' Terminen übernommen'+(failed?' · '+failed+' fehlgeschlagen':'')+'.';
  approve.textContent=failed?'Fehlgeschlagene Termine einzeln erneut versuchen':'Alle Termine übernommen';approve.disabled=failed===0;
  return;
 }
 const button=e.target.closest('[data-calendar-schedule]');if(!button)return;
 const index=Number(button.dataset.calendarSchedule),item=currentTrainingSchedule[index],status=$('#calendar-schedule-status-'+index);if(!item)return;
 button.disabled=true;button.textContent='Wird gespeichert …';
 try{await saveSuggestedTraining(item,status);button.textContent='Im Kalender eingetragen';}catch(err){status.textContent='Eintragen fehlgeschlagen: '+(err.message||'Fehler');button.disabled=false;button.textContent='Diesen Termin in „Training“ übernehmen';}
});
function localDateValue(date){const d=new Date(date.getTime()-date.getTimezoneOffset()*60000);return d.toISOString().slice(0,10);}
function loadCalendarPlanningPanel(){
 const panel=$('#calendar-planner'),list=$('#calendar-shift-list');
 if(!panel||!session?.access_token||!cfg.apiBaseUrl)return;
 const from=new Date(),to=new Date(Date.now()+14*86400000);
 fetch(cfg.apiBaseUrl+'/api/v1/google/shifts?from='+encodeURIComponent(from.toISOString())+'&to='+encodeURIComponent(to.toISOString()),{headers:{Authorization:'Bearer '+session.access_token}})
 .then(async r=>{const data=await r.json();if(!r.ok)throw new Error(data.detail||data.error||('HTTP '+r.status));return data;})
 .then(data=>{
  const events=Array.isArray(data.events)?data.events:[];
  list.innerHTML=events.length?'<p class="muted">Deine eingetragenen Dienste und Urlaubstermine:</p><div class="calendar-shift-items">'+events.map(e=>{
   const start=e.start?new Date(e.all_day?e.start+'T12:00:00':e.start):null,end=e.end?new Date(e.all_day?(e.end_inclusive||e.end)+'T12:00:00':e.end):null;
   const fmt=d=>d&&!Number.isNaN(d.getTime())?d.toLocaleDateString('de-DE',{weekday:'short',day:'2-digit',month:'2-digit'}):'';
   const date=e.all_day&&end&&fmt(start)!==fmt(end)?fmt(start)+' – '+fmt(end):fmt(start)||escapeHtml(e.start||'');
   const time=e.all_day?'Ganztägig':start?start.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'})+(end?' – '+end.toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit'}):''):'';
   return '<div class="calendar-shift-item"><strong>'+escapeHtml(e.title)+'</strong><span>'+escapeHtml(date)+' · '+escapeHtml(time)+'</span></div>';
  }).join('')+'</div>':'<p class="calendar-empty">In den nächsten 14 Tagen sind im Kalender „Dienste / Urlaub“ keine Termine eingetragen.</p>';
  const dateInput=$('#calendar-training-date');if(dateInput&&!dateInput.value){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);dateInput.value=localDateValue(tomorrow);}
 })
 .catch(e=>{list.innerHTML='<p class="notice">Kalendertermine konnten nicht geladen werden: '+escapeHtml(e.message||'Fehler')+'</p>';});
}
$('#calendar-planner')?.addEventListener('submit',async e=>{
 if(e.target.id!=='calendar-training-form')return;
 e.preventDefault();
 const button=$('#calendar-training-submit'),status=$('#calendar-training-status');
 if(!session?.access_token){status.textContent='Bitte melde dich erneut an.';return;}
 const title=$('#calendar-training-title').value.trim(),date=$('#calendar-training-date').value,time=$('#calendar-training-time').value,duration=Number($('#calendar-training-duration').value),description=$('#calendar-training-description').value.trim();
 if(!title||!date||!time||!Number.isFinite(duration)||duration<1){status.textContent='Bitte Titel, Datum, Beginn und Dauer prüfen.';return;}
 const start=new Date(date+'T'+time+':00');if(Number.isNaN(start.getTime())){status.textContent='Datum oder Uhrzeit ist ungültig.';return;}
 const end=new Date(start.getTime()+duration*60000),startIso=start.toISOString(),endIso=end.toISOString();
 const keySource=[title.toLocaleLowerCase('de-DE'),startIso,endIso].join('|');
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(keySource));
 const key='uc-'+Array.from(new Uint8Array(digest)).map(x=>x.toString(16).padStart(2,'0')).join('');
 button.disabled=true;button.textContent='Wird gespeichert …';status.textContent='Trainingseinheit wird im Kalender „Training“ gespeichert.';
 try{
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/google/training-events',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({title,start:startIso,end:endIso,description,idempotencyKey:key})});
  const result=await response.json();if(!response.ok)throw new Error(result.detail||result.error||('HTTP '+response.status));
  status.textContent=(result.updated?'Trainingstermin aktualisiert: ':'Trainingstermin eingetragen: ')+formatCoachDateTime(result.event?.start)+' · Kalender „Training“.';
 }catch(err){status.textContent='Eintragen fehlgeschlagen: '+(err.message||'Unbekannter Fehler');}
 finally{button.disabled=false;button.textContent='Im Kalender „Training“ speichern';}
});
function extractRecommendationSection(markdown){
 const lines=String(markdown||'').replace(/\r/g,'').split('\n');
 let start=-1,end=lines.length;
 for(let i=0;i<lines.length;i++){
  const line=lines[i].trim();
  if(start<0&&/^(?:#{1,4}\s*)?(?:\*\*)?4[.)]\s*(?:konkrete|nächste|naechste)/i.test(line)){start=i+1;continue;}
  if(start>=0&&/^(?:#{1,4}\s*)?(?:\*\*)?5[.)]\s*/i.test(line)){end=i;break;}
 }
 if(start<0)return '';
 return lines.slice(start,end).join('\n').trim();
}
function renderOverviewRecommendation(markdown,freshness=null){
 const card=$('#next-recommendation');
 if(!card)return;
 const stale=freshness?.analysis_outdated&&freshness?.health_data_updated_at;
 const freshnessNote=stale?'<p class="notice notice-warning">Neue Garmin-Gesundheitsdaten seit '+escapeHtml(formatCoachDateTime(freshness.health_data_updated_at))+'. Diese Empfehlung stammt noch aus einer älteren Analyse. Bitte „Trainingsplan neu berechnen“ ausführen.</p>':'';
 const section=extractRecommendationSection(markdown);
 if(!section){
  card.innerHTML=freshnessNote+'<p class="muted">In der letzten Analyse wurde kein eigener Abschnitt mit konkreten Empfehlungen gefunden. Erstelle eine neue Wochenanalyse.</p>';
  return;
 }
 const source=section.toLowerCase();const sport=/kraft|stärke|gym|core|rumpf/.test(source)?["🏋️","KRAFT"]:/rad|bike|cycling/.test(source)?["🚴","RAD"]:/intervall|lauf|kilometer|longrun|long run|tempo/.test(source)?["🏃","LAUF"]:["🧭","TRAINING"];card.innerHTML=freshnessNote+'<div class="recommendation-hero"><span class="recommendation-sport-icon" aria-hidden="true">'+sport[0]+'</span><span><small>NÄCHSTE EINHEIT</small><strong>'+sport[1]+'</strong></span></div><div class="next-recommendation-body">'+markdownToHtml(section)+'</div><p class="calendar-readiness"><span class="pill">Kalender verbunden</span> Deine Schichten werden in der 14-Tage-Vorschau berücksichtigt. Eine passende Trainingseinheit kannst du unten in „Training“ übernehmen.</p>';
 }
function renderCoachReport(output,result){
 const rows=Array.isArray(result.chart_data)?result.chart_data:[];
 let html='';
 if(rows.length){
  html+='<div class="report-summary"><div><span>Zeitraum</span><strong>12 Wochen</strong></div><div><span>Laufumfang zuletzt</span><strong>'+Number(rows.at(-1).run_km||0).toLocaleString('de-DE')+' km</strong></div><div><span>Trainingszeit zuletzt</span><strong>'+Number(rows.at(-1).total_hours||0).toLocaleString('de-DE')+' h</strong></div></div>';
  html+='<div class="report-charts">'+coachChart('Laufkilometer pro Woche','run_km',rows,'Kilometer')+coachChart('Trainingsstunden pro Woche','total_hours',rows,'Stunden')+'</div>';
  html+='<h3 class="report-section-title">Wochenübersicht</h3><div class="report-table-wrap"><table class="report-table"><thead><tr><th>Woche ab</th><th>Laufen</th><th>Gesamt</th><th>Einheiten</th><th>HM</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+escapeHtml(formatCoachDates(x.week_start))+'</td><td>'+Number(x.run_km||0).toLocaleString('de-DE')+' km</td><td>'+Number(x.total_hours||0).toLocaleString('de-DE')+' h</td><td>'+Number(x.sessions||0)+'</td><td>'+Number(x.elevation_m||0).toLocaleString('de-DE')+'</td></tr>').join('')+'</tbody></table></div><div class="report-week-cards">'+rows.slice().reverse().map((x,i)=>'<details class="report-week-card report-week-accordion"'+(i===0?' open':'')+'><summary><strong>Woche ab '+escapeHtml(formatCoachDates(x.week_start))+'</strong><span class="report-week-preview">'+Number(x.run_km||0).toLocaleString('de-DE')+' km Laufen · '+Number(x.total_hours||0).toLocaleString('de-DE')+' h gesamt</span></summary><div class="report-week-details"><div><span>Laufen</span><b>'+Number(x.run_km||0).toLocaleString('de-DE')+' km</b></div><div><span>Trainingszeit</span><b>'+Number(x.total_hours||0).toLocaleString('de-DE')+' h</b></div><div><span>Einheiten</span><b>'+Number(x.sessions||0)+'</b></div><div><span>Höhenmeter</span><b>'+Number(x.elevation_m||0).toLocaleString('de-DE')+' m</b></div></div></details>').join('')+'</div>';
 }
 html+='<div class="report-text">'+markdownToHtml(result.analysis||'Keine Analyse erhalten.')+'</div>';
 output.innerHTML=html;
}

$('#run-coach-analysis')?.addEventListener('click',async()=>{
 const button=$('#run-coach-analysis'),status=$('#coach-status'),output=$('#coach-output');
 if(!session?.access_token){status.textContent='Bitte melde dich erneut an.';return;}
 if(!cfg.apiBaseUrl){status.textContent='Worker-URL fehlt.';return;}
 button.disabled=true;button.textContent='Analyse läuft …';status.textContent='Garmin wird synchronisiert; danach werden deine Trainings- und Gesundheitsdaten ausgewertet.';output.textContent='';
 try{
  const sync=await syncAllGarmin({silent:false,forceHealth:true});if(!sync?.ok)throw new Error(sync?.error||'Garmin-Synchronisierung fehlgeschlagen.');
  status.textContent='Synchronisierung abgeschlossen. Trainings- und Gesundheitsdaten werden ausgewertet.';
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/coach/weekly',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:'{}'});
  const result=await response.json();
  if(!response.ok)throw new Error(result.message||result.error||('HTTP '+response.status)+(result.detail?' – '+result.detail:''));
  renderCoachReport(output,result);
  renderOverviewRecommendation(result.analysis||'');
  renderCalendarTrainingSchedule(result.training_schedule||[]);
  status.textContent='Analyse erstellt · '+formatCoachDates(result.period_start)+' bis '+formatCoachDates(result.period_end)+(result.saved?' · gespeichert':' · nicht gespeichert');
 }catch(e){status.textContent='Analyse nicht möglich: '+(e.message||'Unbekannter Fehler');}
 finally{button.disabled=false;button.textContent='Trainingsplan neu berechnen';await loadCoachPlanStatus();}
});

const RM_STORAGE_KEY='ultracoach_runningmattes_posts_v1';let rmPhotoData='',rmLastImage='';
function rmReadPosts(){try{const p=JSON.parse(localStorage.getItem(RM_STORAGE_KEY)||'[]');return Array.isArray(p)?p:[]}catch{return [];}}
function rmWritePosts(p){try{localStorage.setItem(RM_STORAGE_KEY,JSON.stringify(p.slice(0,9)));return true}catch{return false;}}
function rmDistance(a){const n=Number(a?.distance_m||0)/1000;return n?n.toLocaleString('de-DE',{maximumFractionDigits:2})+' km':'';}
function rmDuration(s){s=Number(s||0);const h=Math.floor(s/3600),m=Math.round(s%3600/60);return s?(h?h+' h ':'')+m+' min':'';}
function rmLocalDay(value){const d=new Date(value);return new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit'}).format(d);}
function rmToday(){return rmLocalDay(Date.now());}
function rmDateLabel(day){const [y,m,d]=day.split('-').map(Number);return new Date(Date.UTC(y,m-1,d,12)).toLocaleDateString('de-DE',{day:'2-digit',month:'long',year:'numeric',timeZone:'UTC'});}

async function rmFetchStravaTrack(activity){
 if(!session?.access_token||!cfg.apiBaseUrl)return null;
 if(!activity||!activity.started_at)return null;
 try{const params=new URLSearchParams({started_at:activity.started_at,distance_m:String(activity.distance_m||0),activity_type:String(activity.activity_type||"")});
  const response=await fetch(cfg.apiBaseUrl+"/api/v1/strava/track?"+params,{headers:{Authorization:"Bearer "+session.access_token}});
  if(!response.ok)return null;const data=await response.json();return data.available?data:null;
 }catch(e){console.warn("RunningMattes: Strava-GPS-Track nicht verfügbar",e);return null;}
}

function populateRunningMattesActivities(){const el=$('#rm-activity');if(!el)return;const old=el.value;el.innerHTML=activityData.length?activityData.map((a,i)=>'<option value="'+i+'">'+escapeHtml(new Date(a.started_at).toLocaleDateString('de-DE')+' · '+activityName(a.activity_type)+(a.distance_m?' · '+rmDistance(a):''))+'</option>').join(''):'<option value="">Noch keine Aktivitäten verfügbar</option>';if(old&&Number(old)<activityData.length)el.value=old;rmUpdateMode();}
function rmSelected(){const i=Number($('#rm-activity')?.value);return Number.isInteger(i)?activityData[i]||null:null;}
function rmActivitiesForDay(){const day=$('#rm-date')?.value||rmToday();return activityData.filter(a=>a.started_at&&rmLocalDay(a.started_at)===day).sort((a,b)=>new Date(a.started_at)-new Date(b.started_at));}
function rmUpdateMode(){const dayMode=$('#rm-mode')?.value==='day';$('#rm-single-wrap').hidden=dayMode;$('#rm-day-wrap').hidden=!dayMode;const track=$('#rm-show-track'),selected=rmSelected(),supported=!dayMode&&selected&&/running|cycling/i.test(String(selected.activity_type||''));if(track){track.disabled=!supported;if(!supported)track.checked=false;}rmUpdateDaySummary();}
function rmUpdateDaySummary(){const el=$('#rm-day-summary');if(!el)return;const list=rmActivitiesForDay();const km=list.reduce((n,a)=>n+Number(a.distance_m||0),0)/1000;el.textContent=list.length?list.length+' Aktivitäten · '+(km?km.toLocaleString('de-DE',{maximumFractionDigits:2})+' km · ':'')+list.map(a=>activityName(a.activity_type)).join(' · '):'Für diesen Tag sind keine Aktivitäten in UltraCoach vorhanden.';}
function rmFeed(){const el=$('#rm-feed-grid'),posts=rmReadPosts();if(!el)return;$('#rm-post-count').textContent=posts.length+' Beiträge';$('#rm-clear-feed').hidden=!posts.length;if(!posts.length){el.innerHTML='<div class="rm-feed-empty">Dein Feed füllt sich, sobald du Beiträge erstellst.</div>';return;}el.innerHTML=posts.map((p,i)=>'<button type="button" class="rm-feed-tile" data-rm-post="'+i+'"><img src="'+p.data+'" alt=""><span>'+escapeHtml(p.title)+'</span></button>').join('');el.querySelectorAll('[data-rm-post]').forEach(b=>b.addEventListener('click',()=>{const p=posts[Number(b.dataset.rmPost)];rmLastImage=p.data;$('#rm-preview').src=p.data;$('#rm-preview').hidden=false;$('#rm-preview-placeholder').hidden=true;$('#rm-download').disabled=false;$('#rm-status').textContent='Gespeicherter Beitrag ausgewählt.';}));}
function rmCover(ctx,img,w,h,mono){const scale=Math.max(w/img.width,h/img.height),sw=w/scale,sh=h/scale,sx=(img.width-sw)/2,sy=(img.height-sh)/2;ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();if(mono)ctx.filter='grayscale(1)';ctx.drawImage(img,sx,sy,sw,sh,0,0,w,h);ctx.filter='none';ctx.restore();}
function rmDrawStats(ctx,stats,top,accent,off,gray){
 const cols=stats.length>2?2:1,w=(928-(cols-1)*24)/cols;
 ctx.save();ctx.shadowColor='rgba(0,0,0,.72)';ctx.shadowBlur=12;ctx.shadowOffsetY=2;
 stats.forEach((s,i)=>{
  const px=76+(i%cols)*(w+24),py=top+Math.floor(i/cols)*104;
  ctx.fillStyle=off;ctx.font='800 43px Arial';ctx.fillText(s[0],px,py+43);
  ctx.fillStyle=accent;ctx.font='800 17px Arial';ctx.fillText(s[1],px,py+70);
 });
 ctx.restore();
}
function rmStrengthFocus(exercises){
 const groups=new Set(),names=exercises.map(x=>String(x||'').toLowerCase());
 for(const n of names){
  if(/brust|chest|bench|bankdrück|flieg|push.?up|liegestütz/.test(n))groups.add('Brust');
  if(/lat|rudern|row|rücken|hyperextension|kreuzheben|pull.?up|klimmzug/.test(n))groups.add('Rücken');
  if(/schulter|shoulder|lateral raise|seitheben|overhead/.test(n))groups.add('Schultern');
  if(/curl|bizeps|biceps/.test(n))groups.add('Bizeps');
  if(/trizeps|triceps|pushdown/.test(n))groups.add('Trizeps');
  if(/pallof|dead bug|bauch|core|plank|abdominal|russian twist/.test(n))groups.add('Rumpf');
  if(/beinpresse|squat|kniebeuge|leg extension|ausfallschritt|bulgarian/.test(n))groups.add('Quadrizeps');
  if(/hip thrust|glute|gesäß|bridge|bulgarian|ausfallschritt/.test(n))groups.add('Gesäß');
  if(/rumänisch|romanian|leg curl|beinbeuger|hamstring/.test(n))groups.add('Beinbeuger');
 }
 const lower=['Quadrizeps','Gesäß','Beinbeuger'].some(x=>groups.has(x));
 const upper=['Brust','Rücken','Schultern','Bizeps','Trizeps'].some(x=>groups.has(x));
 if(lower&&upper)return 'Ganzkörper';
 if(lower)return 'Unterkörper';
 if(upper)return 'Oberkörper';
 if(groups.has('Rumpf'))return 'Rumpf';
 return '';
}
async function rmLoadStrengthDetails(activities){
 const ids=activities.map(a=>a.id).filter(Boolean),result=new Map();
 if(!ids.length||!supabaseClient)return result;
 const {data:workouts,error}=await supabaseClient.from('strength_workouts').select('id,activity_id').in('activity_id',ids);
 if(error){console.warn('RunningMattes: Kraftdetails konnten nicht geladen werden',error);return result;}
 const workoutIds=(workouts||[]).map(w=>w.id);
 if(!workoutIds.length)return result;
 const {data:sets,error:setError}=await supabaseClient.from('strength_sets').select('workout_id,exercise_name,set_number,repetitions').in('workout_id',workoutIds).order('set_number');
 if(setError){console.warn('RunningMattes: Kraftsätze konnten nicht geladen werden',setError);return result;}
 const workoutActivity=new Map((workouts||[]).map(w=>[w.id,w.activity_id]));
 const grouped=new Map();
 for(const set of sets||[]){
  const activityId=workoutActivity.get(set.workout_id);
  if(!activityId)continue;
  if(!grouped.has(activityId))grouped.set(activityId,{exercises:new Set(),setCount:0,repetitions:0,hasRepetitions:false});
  const item=grouped.get(activityId);item.exercises.add(set.exercise_name);
  item.setCount++;
  const reps=Number(set.repetitions);
  if(Number.isFinite(reps)&&reps>0){item.repetitions+=reps;item.hasRepetitions=true;}
 }
 for(const [id,item] of grouped){
  const exercises=[...item.exercises];
  result.set(id,{exerciseCount:exercises.length,setCount:item.setCount,repetitions:item.hasRepetitions?item.repetitions:null,focus:rmStrengthFocus(exercises)});
 }
 return result;
}
async function rmArtwork(){
 const dayMode=$('#rm-mode').value==='day',activities=dayMode?rmActivitiesForDay():[rmSelected()].filter(Boolean);
 if(!activities.length)throw Error(dayMode?'Für den ausgewählten Tag gibt es keine Aktivitäten.':'Bitte wähle zuerst eine Aktivität aus.');
 const a=activities[0],trackEnabled=$('#rm-show-track').checked,trackData=trackEnabled&&!dayMode?await rmFetchStravaTrack(a):null,strengthDetails=await rmLoadStrengthDetails(activities),isStrengthPost=!dayMode&&strengthDetails.has(a.id),template=$('#rm-template').value,mono=template==='mono',title=$('#rm-title').value.trim()||(dayMode?'Mein Trainingstag':activityName(a.activity_type)),caption=$('#rm-caption').value.trim(),tag=$('#rm-tagline').value.trim();
 const c=document.createElement('canvas');c.width=1080;c.height=1350;const x=c.getContext('2d'),dark='#25282B',orange=mono?'#d7d7d7':'#F47721',off='#F2F0EB',gray='#3B3E41';
 x.fillStyle=dark;x.fillRect(0,0,1080,1350);
 let img=null;if(rmPhotoData)img=await new Promise((ok,no)=>{const i=new Image();i.onload=()=>ok(i);i.onerror=()=>no(Error('Foto konnte nicht geladen werden.'));i.src=rmPhotoData;});
 if(img){
  // Use the entire photo as the canvas background; only a soft lower fade supports readable stats.
  rmCover(x,img,1080,1350,mono);
  const g=x.createLinearGradient(0,500,0,1350);
  g.addColorStop(0,'rgba(37,40,43,0)');
  g.addColorStop(.28,'rgba(37,40,43,.18)');
  g.addColorStop(.68,'rgba(37,40,43,.68)');
  g.addColorStop(1,'rgba(37,40,43,.88)');
  x.fillStyle=g;x.fillRect(0,500,1080,850);
 }else{
  const bg=x.createLinearGradient(0,0,1080,1350);bg.addColorStop(0,'#3B3E41');bg.addColorStop(.55,'#25282B');bg.addColorStop(1,'#111315');x.fillStyle=bg;x.fillRect(0,0,1080,1350);
  x.save();x.strokeStyle=orange;x.lineWidth=7;x.globalAlpha=.58;for(let i=0;i<5;i++){x.beginPath();x.ellipse(780,330,430-i*34,185-i*22,-.38,.2,5.4);x.stroke();}x.restore();
 }

 if(trackData?.points?.length){
  const pts=trackData.points,lat=pts.map(p=>p[0]),lon=pts.map(p=>p[1]),minLat=Math.min(...lat),maxLat=Math.max(...lat),minLon=Math.min(...lon),maxLon=Math.max(...lon);
  const area={x:170,y:245,w:740,h:500},pad=54;
  const cos=Math.cos(((minLat+maxLat)/2)*Math.PI/180);
  const spanX=Math.max((maxLon-minLon)*cos,1e-7),spanY=Math.max(maxLat-minLat,1e-7);
  const scale=Math.min((area.w-pad*2)/spanX,(area.h-pad*2)/spanY);
  const usedW=spanX*scale,usedH=spanY*scale,cx=area.x+area.w/2,cy=area.y+area.h/2;
  const project=p=>({x:cx+(((p[1]-(minLon+maxLon)/2)*cos)*scale),y:cy-((p[0]-(minLat+maxLat)/2)*scale)});
  x.save();x.lineCap='round';x.lineJoin='round';
  // A soft anthracite halo replaces the former white outline and card background.
  x.beginPath();pts.forEach((p,i)=>{const q=project(p);i?x.lineTo(q.x,q.y):x.moveTo(q.x,q.y);});
  x.strokeStyle='rgba(37,40,43,.88)';x.lineWidth=30;x.shadowColor='rgba(37,40,43,.95)';x.shadowBlur=34;x.shadowOffsetY=5;x.stroke();
  x.shadowBlur=0;x.shadowOffsetY=0;
  const edge=x.createLinearGradient(area.x,area.y,area.x+area.w,area.y+area.h);
  edge.addColorStop(0,'rgba(37,40,43,.98)');edge.addColorStop(.5,'rgba(59,62,65,.82)');edge.addColorStop(1,'rgba(37,40,43,.98)');
  x.beginPath();pts.forEach((p,i)=>{const q=project(p);i?x.lineTo(q.x,q.y):x.moveTo(q.x,q.y);});x.strokeStyle=edge;x.lineWidth=20;x.stroke();
  x.beginPath();pts.forEach((p,i)=>{const q=project(p);i?x.lineTo(q.x,q.y):x.moveTo(q.x,q.y);});x.strokeStyle=orange;x.lineWidth=10;x.stroke();
  const first=project(pts[0]),last=project(pts[pts.length-1]);
  for(const [q,color] of [[first,off],[last,orange]]){x.beginPath();x.arc(q.x,q.y,10,0,Math.PI*2);x.fillStyle=color;x.shadowColor='rgba(37,40,43,.95)';x.shadowBlur=18;x.fill();}
  x.restore();
 }else if(trackEnabled&&!dayMode){
  x.save();x.fillStyle='rgba(37,40,43,.78)';x.font='600 17px Arial';x.fillText('GPS-Track nicht verfügbar',78,760);x.restore();
 }

 const base=690;
 // Draw the complete shared SVG master lockup (symbol, wordmark and claim).
 if($("#rm-show-logo").checked){
  const logoPath=mono?'./assets/runningmattes-logo-mono.svg':'./assets/runningmattes-logo.svg';
  const logoUrl=new URL(logoPath+'?v=20261227-vector-master',import.meta.url).href;
  const logoImage=new Image();
  logoImage.decoding='sync';
  logoImage.src=logoUrl;
  try{await logoImage.decode();}catch{throw new Error('Das originale RunningMattes-SVG konnte nicht geladen werden: '+logoPath);}
  x.save();x.shadowColor='rgba(0,0,0,.48)';x.shadowBlur=22;x.shadowOffsetY=3;
  x.drawImage(logoImage,70,42,850,228);
  x.restore();
 }
 x.font='italic 800 65px Arial';x.fillStyle=off;x.shadowColor='rgba(0,0,0,.55)';x.shadowBlur=12;const titleLines=title.match(/.{1,25}(?:\s|$)/g)||[title];let y=base+150;titleLines.slice(0,2).forEach(t=>{x.fillText(t.trim(),76,y);y+=72;});
 const day=rmLocalDay(a.started_at),dateText=dayMode?rmDateLabel($('#rm-date').value||rmToday()):new Date(a.started_at).toLocaleDateString('de-DE',{day:'2-digit',month:'long',year:'numeric'});
 x.font='500 24px Arial';x.fillStyle='#b9c1c6';x.fillText(dateText+(dayMode?' · '+activities.length+' Einheiten':' · '+activityName(a.activity_type)),78,y+2);
 let stats=[];
 if(dayMode){
  const distance=activities.reduce((n,v)=>n+Number(v.distance_m||0),0);
  const duration=activities.reduce((n,v)=>n+Number(v.duration_seconds||0),0);
  const elevation=activities.reduce((n,v)=>n+Number(v.elevation_gain_m||0),0);
  const hrs=activities.filter(v=>Number(v.avg_hr)>0),hrWeight=hrs.reduce((n,v)=>n+Number(v.duration_seconds||1),0);
  const avgHr=hrWeight?Math.round(hrs.reduce((n,v)=>n+Number(v.avg_hr)*Number(v.duration_seconds||1),0)/hrWeight):0;
  if(distance)stats.push([rmDistance({distance_m:distance}),'GESAMTDISTANZ']);if(duration)stats.push([rmDuration(duration),'GESAMTDAUER']);if(avgHr)stats.push([avgHr+' bpm','Ø PULS']);if(elevation)stats.push([Math.round(elevation)+' m','HÖHENMETER']);
 }else{if(a.distance_m>0)stats.push([rmDistance(a),'DISTANZ']);if(a.duration_seconds>0)stats.push([rmDuration(a.duration_seconds),'DAUER']);if(a.avg_hr>0)stats.push([Math.round(a.avg_hr)+' bpm','Ø PULS']);if(a.elevation_gain_m>0)stats.push([Math.round(a.elevation_gain_m)+' m','HÖHENMETER']);const strength=strengthDetails.get(a.id);if(strength){if(strength.focus)stats.push([strength.focus.toUpperCase(),'SCHWERPUNKT']);stats.push([String(strength.setCount),'SÄTZE']);if(strength.repetitions!=null)stats.push([String(strength.repetitions),'WIEDERHOLUNGEN']);stats.push([String(strength.exerciseCount),'ÜBUNGEN']);}}
 const top=y+48;rmDrawStats(x,stats,top,orange,off,gray);
 let lower=top+(stats.length>2?212:stats.length?105:10);
 if(dayMode){
  x.fillStyle=orange;x.font='700 19px Arial';x.fillText('DEINE EINHEITEN',78,lower+22);lower+=52;
  const maxRows=Math.min(activities.length,5),rowH=activities.length>4?55:64;
  activities.slice(0,maxRows).forEach((v,i)=>{const time=new Date(v.started_at).toLocaleTimeString('de-DE',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Berlin'}),yRow=lower+i*rowH;const detail=[rmDistance(v),rmDuration(v.duration_seconds)].filter(Boolean).join(' · ');const strength=strengthDetails.get(v.id);x.fillStyle=off;x.font='600 22px Arial';x.fillText(time+'  '+activityName(v.activity_type),80,yRow);x.fillStyle='#aeb7bc';x.font='400 18px Arial';if(detail)x.fillText(detail,600,yRow);if(strength){const summary=[strength.focus,strength.exerciseCount+' Übungen',strength.setCount+' Sätze',strength.repetitions==null?'':strength.repetitions+' Wdh.'].filter(Boolean).join(' · ');x.fillStyle=orange;x.font='600 17px Arial';x.fillText(summary,80,yRow+21);}});
  if(activities.length>maxRows){x.fillStyle='#aeb7bc';x.font='400 17px Arial';x.fillText('+ '+(activities.length-maxRows)+' weitere Einheiten',80,lower+maxRows*rowH);}
  lower+=Math.min(activities.length,5)*rowH+30;
 }
 if(caption){x.fillStyle=off;x.font='400 20px Arial';const words=caption.split(/\s+/);let line='',yy=Math.min(lower+8,1160),lines=0;for(const word of words){const test=line?line+' '+word:word;if(x.measureText(test).width>900){if(line&&yy<=1210&&lines<3){x.fillText(line,78,yy);yy+=28;lines++;}line=word;}else line=test;}if(line&&yy<=1210&&lines<3)x.fillText(line,78,yy);}
 if(tag){x.save();x.shadowColor='rgba(0,0,0,.75)';x.shadowBlur=10;x.fillStyle=orange;x.font='800 29px Arial';x.fillText(tag,78,1290);x.restore();}
 return {data:c.toDataURL('image/jpeg',.82),title,createdAt:new Date().toISOString(),mode:dayMode?'day':'single',activityIds:activities.map(v=>v.id),activityCount:activities.length,day:dayMode?($('#rm-date').value||rmToday()):day};
}
$('#rm-mode')?.addEventListener('change',rmUpdateMode);
$('#rm-date')?.addEventListener('change',rmUpdateDaySummary);
if($('#rm-date'))$('#rm-date').value=rmToday();
rmUpdateMode();
$('#rm-photo')?.addEventListener('change',e=>{const f=e.target.files?.[0];if(!f){rmPhotoData='';return;}if(!f.type.startsWith('image/')||f.size>12*1024*1024){$('#rm-status').textContent='Bitte ein Bild unter 12 MB auswählen.';e.target.value='';return;}const r=new FileReader();r.onload=()=>{rmPhotoData=String(r.result||'');$('#rm-status').textContent='Foto geladen.';};r.readAsDataURL(f);});
$('#rm-generate')?.addEventListener('click',async()=>{const b=$('#rm-generate'),s=$('#rm-status');b.disabled=true;b.textContent='Erstelle …';try{const p=await rmArtwork();rmLastImage=p.data;$('#rm-preview').src=p.data;$('#rm-preview').hidden=false;$('#rm-preview-placeholder').hidden=true;$('#rm-download').disabled=false;const saved=rmWritePosts([p,...rmReadPosts()].slice(0,9));rmFeed();s.textContent=saved?'Beitrag erstellt und im lokalen Feed gespeichert.':'Beitrag erstellt; lokaler Speicher voll – bitte direkt herunterladen.';}catch(e){s.textContent=e.message||'Fehler beim Erstellen.';}finally{b.disabled=false;b.textContent='Beitrag erstellen';}});
$('#rm-download')?.addEventListener('click',()=>{if(!rmLastImage)return;const a=document.createElement('a');a.href=rmLastImage;a.download='runningmattes-'+new Date().toISOString().slice(0,10)+'.jpg';a.click();});
$('#rm-reset')?.addEventListener('click',()=>{['#rm-title','#rm-caption','#rm-tagline'].forEach(id=>$(id).value='');$('#rm-photo').value='';rmPhotoData='';$('#rm-preview').hidden=true;$('#rm-preview-placeholder').hidden=false;$('#rm-download').disabled=true;rmLastImage='';$('#rm-status').textContent='Gestaltung zurückgesetzt.';});
$('#rm-clear-feed')?.addEventListener('click',()=>{if(confirm('Alle lokal gespeicherten RunningMattes-Beiträge auf diesem Gerät löschen?')){localStorage.removeItem(RM_STORAGE_KEY);rmFeed();}});
}catch(error){
  console.error('UltraCoach Startfehler:',error);
  const message=document.querySelector('#auth-message');
  if(message)message.textContent='UltraCoach-Startfehler: '+(error?.stack||error?.message||String(error));
  window.ULTRACOACH_BOOT_STATUS='Startfehler: '+(error?.message||String(error));
}})();
