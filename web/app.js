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
$('#check-api').addEventListener('click',async()=>{const el=$('#api-status');if(!cfg.apiBaseUrl){el.textContent='Worker-URL fehlt';return;}try{const r=await fetch(cfg.apiBaseUrl+'/health');el.textContent=r.ok?'Erreichbar':'Fehler';}catch{el.textContent='Nicht erreichbar';}});
if(!configured)$('#auth-message').textContent='Noch nicht eingerichtet: Supabase-Projekt und öffentliche Client-Konfiguration fehlen.';
render();
