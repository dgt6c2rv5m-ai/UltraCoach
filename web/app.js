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
