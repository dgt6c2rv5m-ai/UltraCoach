import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
const cfg=window.ULTRACOACH_CONFIG||{};const $=s=>document.querySelector(s);
let supabase=null,session=null;
const configured=cfg.supabaseUrl&&cfg.supabaseAnonKey;
if(configured){supabase=createClient(cfg.supabaseUrl,cfg.supabaseAnonKey);const {data}=await supabase.auth.getSession();session=data.session;supabase.auth.onAuthStateChange((_e,s)=>{session=s;render()});}
function render(){const ok=!!session;$('#auth').hidden=ok;$('#app').hidden=!ok;$('#connection').textContent=ok?'Angemeldet':'Nicht verbunden';}
async function auth(mode){if(!supabase){$('#auth-message').textContent='Die Supabase-Konfiguration fehlt noch.';return;}const email=$('#email').value,password=$('#password').value;const res=mode==='signup'?await supabase.auth.signUp({email,password}):await supabase.auth.signInWithPassword({email,password});$('#auth-message').textContent=res.error?res.error.message:(mode==='signup'?'Konto erstellt. Prüfe ggf. deine E-Mails zur Bestätigung.':'Angemeldet.');if(!res.error){session=res.data.session;render();}}
$('#auth-form').addEventListener('submit',e=>{e.preventDefault();auth('login')});$('#signup').addEventListener('click',()=>auth('signup'));
$('#logout').addEventListener('click',async()=>{await supabase?.auth.signOut();session=null;render()});
document.querySelectorAll('.tab').forEach(b=>b.addEventListener('click',()=>{document.querySelectorAll('.tab').forEach(x=>x.classList.toggle('active',x===b));document.querySelectorAll('.tabview').forEach(x=>x.hidden=x.id!==b.dataset.tab)}));
$('#check-api').addEventListener('click',async()=>{const el=$('#api-status');el.textContent='Prüfe Anmeldung …';if(!cfg.apiBaseUrl){el.textContent='Worker-URL fehlt';return;}if(!session?.access_token){el.textContent='Bitte erneut anmelden';return;}try{
 const api=await fetch(cfg.apiBaseUrl+'/api/v1/me',{headers:{Authorization:'Bearer '+session.access_token}});
 if(!api.ok){el.textContent='API-Anmeldung fehlgeschlagen ('+api.status+')';return;}
 const identity=await api.json();
 const {error}=await supabase.from('profiles').upsert({id:session.user.id,display_name:session.user.email?.split('@')[0]||null}).select('id').single();
 if(error){el.textContent='API erreichbar; Datenbankfehler: '+error.message;return;}
 el.textContent='API + Datenbank verbunden · '+(identity.email||'Konto bestätigt');
 }catch(e){el.textContent='Verbindung fehlgeschlagen: '+(e.message||'Netzwerkfehler');}});
if(!configured)$('#auth-message').textContent='Noch nicht eingerichtet: Supabase-Projekt und öffentliche Client-Konfiguration fehlen.';
render();

async function loadActivities(){
 if(!supabase||!session)return;
 const box=$('#activity-list');if(!box)return;
 const {data,error}=await supabase.from('activities').select('activity_type,started_at,distance_m,duration_seconds,avg_hr').order('started_at',{ascending:false}).limit(30);
 if(error){box.textContent='Aktivitäten konnten nicht geladen werden: '+error.message;return;}
 if(!data?.length){box.textContent='Noch keine Aktivitäten importiert.';return;}
 box.innerHTML=data.map(a=>{
  const date=new Date(a.started_at).toLocaleString('de-DE',{dateStyle:'medium',timeStyle:'short'});
  const km=a.distance_m!=null?(a.distance_m/1000).toFixed(2).replace('.',',')+' km':'';
  const mins=a.duration_seconds!=null?Math.round(a.duration_seconds/60)+' min':'';
  return '<article class="activity-row"><strong>'+String(a.activity_type).replace(/[<>]/g,'')+'</strong><span>'+date+' · '+[km,mins,a.avg_hr?'Ø '+a.avg_hr+' bpm':''].filter(Boolean).join(' · ')+'</span></article>';
 }).join('');
}
$('#garmin-import')?.addEventListener('click',async()=>{
 const button=$('#garmin-import'),status=$('#garmin-status'),message=$('#garmin-message');
 if(!session?.access_token){message.textContent='Bitte melde dich erneut an.';return;}
 if(!cfg.apiBaseUrl){message.textContent='Worker-URL fehlt.';return;}
 button.disabled=true;button.textContent='Import läuft …';status.textContent='Verbinde …';message.textContent='Garmin wird kontaktiert. Das kann einen Moment dauern.';
 try{
  const response=await fetch(cfg.apiBaseUrl+'/api/v1/garmin/import',{method:'POST',headers:{Authorization:'Bearer '+session.access_token}});
  const result=await response.json();
  if(!response.ok){status.textContent='Import fehlgeschlagen';message.textContent='Fehler: '+(result.error||response.status)+(result.status?' ('+result.status+')':'')+(result.detail?' – '+result.detail:'');return;}
  status.textContent='Verbunden';message.textContent=result.message||((result.imported||0)+' Aktivitäten importiert.');
  await loadActivities();
 }catch(e){status.textContent='Verbindungsfehler';message.textContent=e.message||'Unbekannter Fehler';}
 finally{button.disabled=false;button.textContent='Garmin-Aktivitäten importieren';}
});
loadActivities();
