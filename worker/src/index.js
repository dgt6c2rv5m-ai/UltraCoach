const cors=(origin,allowed)=>({"Access-Control-Allow-Origin":origin===allowed?origin:"null","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Access-Control-Allow-Headers":"Authorization,Content-Type","Vary":"Origin"});
function json(data,status=200,headers={}){return new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8",...headers}})}
async function getUser(token,env){const r=await fetch(`${env.SUPABASE_URL}/auth/v1/user`,{headers:{apikey:env.SUPABASE_ANON_KEY,authorization:`Bearer ${token}`}});if(!r.ok)return null;return await r.json();}
async function importGarmin(user,token,env,request){
 if(!env.GARMIN_PERSONAL_API_KEY)return json({error:"garmin_secret_missing"},503);
 let start=0;try{const body=await request.json();if(Number.isInteger(body?.start)&&body.start>=0)start=body.start;}catch{}
 const limit=100;
 const auth=await fetch("https://personal.connectapi.garmin.com/personalapitoken-service/personal-api/personal-api-key/token",{method:"POST",headers:{Authorization:`ApiKey ${env.GARMIN_PERSONAL_API_KEY}`,Accept:"*/*"}});
 if(!auth.ok)return json({error:auth.status===401?"garmin_key_invalid":"garmin_auth_failed",status:auth.status},502);
 const bearer=(await auth.text()).trim();if(!bearer)return json({error:"garmin_token_empty"},502);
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
export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",headers=cors(origin,env.ALLOWED_ORIGIN||"");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 const url=new URL(request.url);
 if(url.pathname==="/health")return json({ok:true,service:"ultracoach-worker",version:"0.3.0"},200,headers);
 if(!origin||origin!==(env.ALLOWED_ORIGIN||""))return json({error:"origin_not_allowed"},403,headers);
 const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"authentication_required"},401,headers);
 const user=await getUser(token,env);if(!user?.id)return json({error:"invalid_session"},401,headers);
 if(url.pathname==="/api/v1/me"&&request.method==="GET")return json({id:user.id,email:user.email},200,headers);
 if(url.pathname==="/api/v1/garmin/import"&&request.method==="POST")return importGarmin(user,token,env,request);
 return json({error:"not_found"},404,headers);
}};