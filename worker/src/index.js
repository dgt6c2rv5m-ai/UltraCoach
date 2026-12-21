const cors=(origin,allowed)=>({"Access-Control-Allow-Origin":origin===allowed?origin:"null","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Authorization,Content-Type","Vary":"Origin"});
function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8",...headers}})}
async function withCors(response,headers){const out=new Headers(response.headers);for(const [k,v] of Object.entries(headers))out.set(k,v);return new Response(response.body,{status:response.status,statusText:response.statusText,headers:out});}
async function getUser(token,env){const r=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY,authorization:`Bearer ${token}`}});if(!r.ok)return null;return await r.json();}
async function getGarminToken(env){
 if(!env.GARMIN_PERSONAL_API_KEY)throw new Error("garmin_secret_missing");
 const auth=await fetch("https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token",{method:"POST",headers:{Authorization:`ApiKey ${env.GARMIN_PERSONAL_API_KEY}`,Accept:"*/*"}});
 if(!auth.ok)throw new Error(auth.status===401?"garmin_key_invalid":`garmin_auth_failed_${auth.status}`);
 const bearer=(await auth.text()).trim();if(!bearer)throw new Error("garmin_token_empty");return bearer;
}
async function importGarmin(user,token,env,request){
 let start=0;try{const body=await request.json();if(Number.isInteger(body?.start)&&body.start>=0)start=body.start;}catch{}
 const bearer=await getGarminToken(env),limit=100;
 const list=await fetch(`https://personal.connectapi.garmin.com/activitylist-service/activities/search/activities?start=${start}&limit=${limit}`,{headers:{Authorization:`Bearer ${bearer}`,Accept:"*/*"}});
 if(!list.ok)return json({error:"garmin_activities_failed",status:list.status},502);
 const items=await list.json();if(!Array.isArray(items))return json({error:"garmin_unexpected_response"},502);
 const rows=items.filter(a=>a?.activityId!=null&&(a.startTimeLocal||a.startTimeGMT)).map(a=>{
  const dist=Number(a.distance)||0,dur=Number(a.duration)||0;
  const type=a.activityType?.typeKey||a.activityType?.typeName||a.activityType||"unknown";
  return {user_id:user.id,source:"garmin",source_activity_id:String(a.activityId),activity_type:String(type),started_at:a.startTimeLocal||a.startTimeGMT,duration_seconds:Math.round(dur),distance_m:dist?Math.round(dist):null,elevation_gain_m:a.elevationGain??null,avg_hr:a.averageHR?Math.round(a.averageHR):null,max_hr:a.maxHR?Math.round(a.maxHR):null,avg_pace_seconds_per_km:dist>0?Math.round(dur/(dist/1000)):null,calories:a.calories?Math.round(a.calories):null,raw_data:a};
 });
 if(rows.length){
  const saved=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?on_conflict=user_id,source,source_activity_id`,{method:"POST",headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(rows)});
  if(!saved.ok){const detail=await saved.text();return json({error:"database_write_failed",status:saved.status,detail:detail.slice(0,500)},502);}
 }
 const nextStart=start+items.length,done=items.length<limit;
 return json({imported:rows.length,received:items.length,start,nextStart,done,message:done?`Import abgeschlossen: bis zu ${nextStart} Aktivitäten geprüft.`:`${nextStart} Aktivitäten geprüft – nächster Abschnitt folgt.`});
}
async function importGarminHealth(user,token,env,request){
 let body={};try{body=await request.json();}catch{return json({error:"invalid_json"},400);}
 const fromDate=String(body.fromDate||""),toDate=String(body.toDate||"");
 const validDate=s=>/^\\d{4}-\\d{2}-\\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T00:00:00Z"));
 if(!validDate(fromDate)||!validDate(toDate)||fromDate>toDate)return json({error:"invalid_date_range"},400);
 const span=(Date.parse(toDate+"T00:00:00Z")-Date.parse(fromDate+"T00:00:00Z"))/86400000;
 if(span>13)return json({error:"date_range_too_large",maxDays:14},400);
 let bearer;try{bearer=await getGarminToken(env);}catch(e){return json({error:e.message||"garmin_auth_failed"},502);}
 const base="https://personal.connectapi.garmin.com";
 const endpoints=[
  ["daily_summary",`/usersummary-service/v2/dailysummaries?startDate=${fromDate}&endDate=${toDate}`],
  ["sleep",`/sleep-service/sleep/dailySleepSummariesByDate?startDate=${fromDate}&endDate=${toDate}`],
  ["hrv",`/hrv-service/hrv/daily/${fromDate}/${toDate}`],
  ["steps",`/usersummary-service/stats/steps/daily/${fromDate}/${toDate}`],
  ["stress",`/usersummary-service/stats/stress/daily/${fromDate}/${toDate}`],
  ["body_battery",`/wellness-service/wellness/bodyBattery/reports/daily?startDate=${fromDate}&endDate=${toDate}`],
  ["weight",`/weight-service/weight/range/${fromDate}/${toDate}?includeAll=true`],
  ["vo2_max",`/metrics-service/metrics/maxmet/daily/${fromDate}/${toDate}`]
 ];
 const results=await Promise.all(endpoints.map(async ([metric,path])=>{
  try{
   const response=await fetch(base+path,{headers:{Authorization:`Bearer ${bearer}`,Accept:"application/json"}});
   if(!response.ok)return {metric,ok:false,status:response.status};
   const payload=await response.json();
   return {metric,ok:true,payload};
  }catch(e){return {metric,ok:false,error:String(e?.message||e)};}
 }));
 const good=results.filter(x=>x.ok);
 if(good.length){
  const rows=good.map(x=>({user_id:user.id,metric_type:x.metric,period_start:fromDate,period_end:toDate,payload:x.payload,fetched_at:new Date().toISOString()}));
  const saved=await fetch(`${env.SUPABASE_URL}/rest/v1/garmin_health_data?on_conflict=user_id,metric_type,period_start,period_end`,{method:"POST",headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(rows)});
  if(!saved.ok){const detail=await saved.text();return json({error:"health_database_write_failed",status:saved.status,detail:detail.slice(0,500)},502);}
 }
 const failed=results.filter(x=>!x.ok).map(({metric,status,error})=>({metric,status,error}));
 return json({fromDate,toDate,saved:good.length,failed,metrics:good.map(x=>x.metric),complete:failed.length===0},good.length?200:502);
}
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",headers=cors(origin,env.ALLOWED_ORIGIN||"");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 const url=new URL(request.url);
 if(url.pathname==="/health")return json({ok:true,service:"ultracoach-worker",version:"0.4.0"},200,headers);
 if(!origin||origin!==(env.ALLOWED_ORIGIN||""))return json({error:"origin_not_allowed"},403,headers);
 const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"authentication_required"},401,headers);
 const user=await getUser(token,env);if(!user?.id)return json({error:"invalid_session"},401,headers);
 if(url.pathname==="/api/v1/me"&&request.method==="GET")return json({id:user.id,email:user.email},200,headers);
 if(url.pathname==="/api/v1/garmin/import"&&request.method==="POST")return withCors(await importGarmin(user,token,env,request),headers);
 if(url.pathname==="/api/v1/garmin/health/import"&&request.method==="POST")return withCors(await importGarminHealth(user,token,env,request),headers);
 return json({error:"not_found"},404,headers);
}};