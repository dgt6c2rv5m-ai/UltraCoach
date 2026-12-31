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

const FIT_EPOCH=631065600;
function fitBaseType(id){
 const base=id&0x1f;
 return ({0:{size:1,type:"enum"},1:{size:1,type:"sint8"},2:{size:1,type:"uint8"},3:{size:2,type:"sint16"},4:{size:2,type:"uint16"},5:{size:4,type:"sint32"},6:{size:4,type:"uint32"},7:{size:1,type:"string"},8:{size:4,type:"float32"},10:{size:1,type:"uint8"},11:{size:2,type:"uint16"},12:{size:4,type:"uint32"},13:{size:1,type:"byte"},14:{size:8,type:"sint64"},15:{size:8,type:"uint64"},16:{size:8,type:"uint64"}})[base]||{size:1,type:"byte"};
}
function fitValue(view,offset,type,little){
 switch(type){
  case "enum":case "uint8":return view.getUint8(offset);
  case "sint8":return view.getInt8(offset);
  case "uint16":return view.getUint16(offset,little);
  case "sint16":return view.getInt16(offset,little);
  case "uint32":return view.getUint32(offset,little);
  case "sint32":return view.getInt32(offset,little);
  case "float32":return view.getFloat32(offset,little);
  case "sint64":return Number(view.getBigInt64(offset,little));
  case "uint64":return Number(view.getBigUint64(offset,little));
  case "string":return null;
  default:return view.getUint8(offset);
 }
}
function parseFit(buffer){
 const view=new DataView(buffer),bytes=new Uint8Array(buffer);
 if(bytes.length<14||String.fromCharCode(...bytes.slice(8,12))!==".FIT")throw new Error("Die Datei ist keine gültige FIT-Datei.");
 const headerSize=bytes[0],dataSize=view.getUint32(4,true),end=Math.min(bytes.length,headerSize+dataSize);
 if(dataSize<=0||end>bytes.length)throw new Error("FIT-Datei ist unvollständig.");
 const defs=new Map(),developerNames=new Map(),records=[],laps=[],sessions=[];
 let p=headerSize,lastTimestamp=0;
 const readFields=(fields,arch)=>{const out={};for(const f of fields){const base=fitBaseType(f.base),count=Math.max(1,Math.floor(f.size/base.size));let value=null;if(base.type==="string"){value=new TextDecoder().decode(bytes.slice(p,p+f.size)).replace(/\0+$/g,"");p+=f.size;}else{const vals=[];for(let n=0;n<count;n++){const v=fitValue(view,p,base.type,arch===0);p+=base.size;vals.push(v);}value=count===1?vals[0]:vals;}out[f.num]=value;}return out;};
 while(p<end){
  const header=bytes[p++],compressed=!!(header&0x80);
  let local,def;
  if(compressed){local=(header>>5)&3;def=defs.get(local);if(!def)throw new Error("Ungültige FIT-Nachrichtenfolge.");}
  else{
   local=header&0x0f;
   if(header&0x40){
    p++;const arch=bytes[p++],little=arch===0,global=view.getUint16(p,little);p+=2;
    const count=bytes[p++],fields=[];for(let i=0;i<count;i++){fields.push({num:bytes[p],size:bytes[p+1],base:bytes[p+2]});p+=3;}
    let dev=[];if(header&0x20){const n=bytes[p++];for(let i=0;i<n;i++){dev.push({num:bytes[p],size:bytes[p+1],index:bytes[p+2]});p+=3;}}
    def={global,arch,fields,dev};defs.set(local,def);continue;
   }
   def=defs.get(local);if(!def)throw new Error("FIT-Nachricht ohne Definition.");
  }
  const values=readFields(def.fields,def.arch),devValues={};
  for(const f of def.dev){const desc=developerNames.get(f.index+":"+f.num),base=fitBaseType(desc?.base??13);const count=Math.max(1,Math.floor(f.size/base.size));let val=null;if(base.type==="string"){val=new TextDecoder().decode(bytes.slice(p,p+f.size)).replace(/\0+$/g,"");p+=f.size;}else{const arr=[];for(let n=0;n<count;n++){arr.push(fitValue(view,p,base.type,def.arch===0));p+=base.size;}val=count===1?arr[0]:arr;}if(desc?.name){const raw=Array.isArray(val)?val[0]:val,scale=Number(desc.scale)||1,off=Number(desc.offset)||0;devValues[desc.name]=typeof raw==="number"?raw/scale-off:raw;}}
  if(compressed){const offset=header&0x1f;let ts=(lastTimestamp&~0x1f)|offset;if(ts<lastTimestamp)ts+=0x20;values[253]=ts;}
  if(values[253]!=null&&def.global!==20)lastTimestamp=Number(values[253]);
  if(def.global===206){const idx=values[0],field=values[1];if(idx!=null&&field!=null){const base=values[2],name=values[3],scale=values[6],offset=values[7],units=values[8];developerNames.set(idx+":"+field,{base,name:String(name||"").toLowerCase().replace(/[^a-z0-9]+/g,"_"),scale,offset,units});}}
  if(def.global===20){
   const get=(id)=>values[id]??null;
   const ts=get(253);if(ts!=null)lastTimestamp=Number(ts);
   const sample={t:ts==null?null:Number(ts)+FIT_EPOCH,d:get(5)==null?null:Number(get(5))/100,hr:get(3),cad:get(4),spd:get(35)!=null?Number(get(35))/1000:(get(6)==null?null:Number(get(6))/1000),pwr:get(7),alt:get(36)!=null?Number(get(36))/5-500:(get(2)==null?null:Number(get(2))/5-500),lat:get(0)==null?null:Number(get(0))*180/2147483648,lon:get(1)==null?null:Number(get(1))*180/2147483648,vo:get(28)==null?null:Number(get(28))/100,gct:get(30)==null?null:Number(get(30))/10,vr:get(39)==null?null:Number(get(39))/100,dev:devValues};
   for(const [name,val] of Object.entries(devValues)){if(/ground.?contact.?time|stance.?time/i.test(name))sample.gct=val;if(/vertical.?oscillation/i.test(name))sample.vo=val;if(/vertical.?ratio/i.test(name))sample.vr=val;if(/stride.?length/i.test(name))sample.stride=val;if(/ground.?contact.?balance|left.?right.?balance/i.test(name))sample.balance=val;if(/running.?cadence/i.test(name))sample.cad=val;}
   if(sample.t!=null)records.push(sample);
  }else if(def.global===19){laps.push(values);}
  else if(def.global===18){sessions.push(values);}
 }
 if(!records.length)throw new Error("Die FIT-Datei enthält keine aufzeichnungsfähigen Laufmesspunkte.");
 const first=records[0],last=records[records.length-1],session=sessions[sessions.length-1]||{};
 const sessionStart=session[2]!=null?Number(session[2])+FIT_EPOCH:first.t;
 const sessionDistance=session[9]!=null?Number(session[9])/100:(last.d??null);
 const step=records.length>2500?Math.ceil(records.length/2500):1;
 const samples=records.filter((r,i)=>i%step===0||i===records.length-1).map(r=>{const o={t:r.t};for(const k of ["d","hr","cad","spd","pwr","alt","lat","lon","gct","vo","vr","stride","balance"])if(r[k]!=null&&Number.isFinite(Number(r[k])))o[k]=Number(r[k]);return o;});
 const coverage={};for(const k of ["hr","cad","spd","pwr","alt","lat","gct","vo","vr","stride","balance"])coverage[k]=records.filter(r=>r[k]!=null).length;
 const averages={};for(const k of ["cad","spd","pwr","alt","gct","vo","vr","stride","balance"]){const vals=records.map(r=>r[k]).filter(v=>v!=null&&Number.isFinite(Number(v)));if(vals.length)averages[k]=vals.reduce((sum,v)=>sum+Number(v),0)/vals.length;}
 return {start_time:new Date(sessionStart*1000).toISOString(),distance_m:sessionDistance,record_count:records.length,sample_count:samples.length,sampling_step:step,coverage,averages,samples,laps_count:laps.length,session_summary:{elapsed_seconds:session[7]!=null?Number(session[7])/1000:null,timer_seconds:session[8]!=null?Number(session[8])/1000:null,avg_hr:session[14]??null,max_hr:session[15]??null,avg_speed:session[16]!=null?Number(session[16])/1000:null,avg_cadence:session[26]??null,avg_power:session[28]??null,ascent_m:session[20]??null,descent_m:session[21]??null}};
}
async function uploadGarminFit(user,token,env,request){
 const form=await request.formData(),file=form.get("file");
 if(!file||typeof file.arrayBuffer!=="function")return json({error:"fit_file_missing"},400);
 if(file.size>15*1024*1024)return json({error:"fit_file_too_large",max_mb:15},413);
 let parsed;try{parsed=parseFit(await file.arrayBuffer());}catch(e){return json({error:"fit_parse_failed",detail:String(e.message||e)},422);}
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const list=await fetch(env.SUPABASE_URL+"/rest/v1/activities?select=id,source_activity_id,started_at,distance_m,raw_data&user_id=eq."+encodeURIComponent(user.id)+"&source=eq.garmin&order=started_at.desc&limit=5000",{headers});
 if(!list.ok)return json({error:"activity_lookup_failed",status:list.status},502);
 const rows=await list.json(),startMs=Date.parse(parsed.start_time),distance=Number(parsed.distance_m)||0;
 const candidates=rows.map(r=>({...r,delta:Math.abs(Date.parse(r.started_at)-startMs),distanceDelta:distance&&r.distance_m?Math.abs(Number(r.distance_m)-distance)/distance:0})).filter(r=>r.delta<=180000&&r.distanceDelta<=0.08).sort((a,b)=>a.delta-b.delta||a.distanceDelta-b.distanceDelta);
 if(!candidates.length)return json({error:"fit_activity_not_matched",start_time:parsed.start_time,distance_m:distance,message:"Keine Garmin-Aktivität mit passendem Startzeitpunkt und ähnlicher Distanz gefunden. FIT-Datei nicht gespeichert."},404);
 const target=candidates[0],raw={...(target.raw_data||{}),fitData:{uploaded_at:new Date().toISOString(),file_name:String(file.name||"activity.fit").slice(0,120),...parsed}};
 const metricMap={gct:"avgGroundContactTime",vo:"avgVerticalOscillation",vr:"avgVerticalRatio",stride:"avgStrideLength",cad:"averageRunningCadenceInStepsPerMinute",pwr:"avgPower",balance:"avgGroundContactBalance"};
 for(const [key,field] of Object.entries(metricMap)){const value=parsed.averages?.[key];if(value!=null)raw[field]=value;}
 const save=await fetch(env.SUPABASE_URL+"/rest/v1/activities?id=eq."+target.id+"&user_id=eq."+encodeURIComponent(user.id),{method:"PATCH",headers:{...headers,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({raw_data:raw})});
 if(!save.ok)return json({error:"fit_database_write_failed",status:save.status,detail:(await save.text()).slice(0,400)},502);
 return json({success:true,activity_id:target.id,source_activity_id:target.source_activity_id,started_at:target.started_at,distance_m:target.distance_m,record_count:parsed.record_count,sample_count:parsed.sample_count,coverage:parsed.coverage,matched_delta_seconds:Math.round(target.delta/1000),file_name:file.name||"activity.fit"});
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
  return {user_id:user.id,source:"garmin",source_activity_id:String(a.activityId),activity_type:String(type),started_at:a.startTimeGMT||a.startTimeLocal,duration_seconds:Math.round(dur),distance_m:dist?Math.round(dist):null,elevation_gain_m:a.elevationGain??null,avg_hr:a.averageHR?Math.round(a.averageHR):null,max_hr:a.maxHR?Math.round(a.maxHR):null,avg_pace_seconds_per_km:dist>0?Math.round(dur/(dist/1000)):null,calories:a.calories?Math.round(a.calories):null,raw_data:a};
 });
 if(rows.length){
  const saved=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?on_conflict=user_id,source,source_activity_id`,{method:"POST",headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=representation"},body:JSON.stringify(rows)});
  if(!saved.ok){const detail=await saved.text();return json({error:"database_write_failed",status:saved.status,detail:detail.slice(0,500)},502);}
 }
 const nextStart=start+items.length,done=items.length<limit;
 return json({imported:rows.length,received:items.length,start,nextStart,done,message:done?`Import abgeschlossen: bis zu ${nextStart} Aktivitäten geprüft.`:`${nextStart} Aktivitäten geprüft – nächster Abschnitt folgt.`});
}

async function checkGarminRunGear(user,token,env,bearer,newRunIds=[]){
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`};
 const response=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?select=id,source_activity_id,activity_type,started_at,raw_data&user_id=eq.${user.id}&source=eq.garmin&order=started_at.desc&limit=1000`,{headers});
 if(!response.ok)return {checked:0,attempted:0,missing:[],failed:[],warning:"gear_warning_read_failed"};
 const rows=await response.json();
 // Shoe assignment is checked only for the latest run of the current
 // calendar day in the user's German local timezone. Older failed checks
 // must never trigger a historical backlog of Garmin Gear API requests.
 const todayBerlin=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 const targets=rows.filter(row=>{
  if(!/run/i.test(String(row.activity_type||"")))return false;
  if(!row.started_at)return false;
  const localDay=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(row.started_at));
  return localDay===todayBerlin;
 }).slice(0,1);
 const missing=[],failed=[];let checked=0;
 for(let offset=0;offset<targets.length;offset+=4){
  const batch=targets.slice(offset,offset+4);
  await Promise.all(batch.map(async row=>{
   const checkedAt=new Date().toISOString();
   try{
    const activityId=encodeURIComponent(String(row.source_activity_id||"").trim());
    if(!/^\d+$/.test(activityId))throw new Error("Ungültige Garmin-Aktivitäts-ID");
    // Garmin Connect gear routes require browser-style headers used by established Connect clients.
    const gearHeaders={Authorization:`Bearer ${bearer}`,Accept:"application/json","DI-Backend":"connectapi.garmin.com",NK:"NT","User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",Origin:"https://connect.garmin.com",Referer:"https://connect.garmin.com/"};
    // Prefer Garmin's current activity-gear v2 endpoint; retain legacy fallback.
    let gearResponse=await fetch(`https://connectapi.garmin.com/gear-service/activity/v2/${activityId}`,{headers:gearHeaders});
    let payload=null;
    if(gearResponse.ok){
     payload=await gearResponse.json();
    }else{
     const v2Status=gearResponse.status;
     const v2Detail=(await gearResponse.text().catch(()=>"")).slice(0,160);
     gearResponse=await fetch(`https://connectapi.garmin.com/gear-service/gear/filterGear?activityId=${activityId}`,{headers:gearHeaders});
     if(!gearResponse.ok){
      const detail=(await gearResponse.text().catch(()=>"")).slice(0,160);
      throw new Error(`Garmin Gear API v2 HTTP ${v2Status}; legacy HTTP ${gearResponse.status}: ${detail||v2Detail}`);
     }
     payload=await gearResponse.json();
    }
    const gear=Array.isArray(payload)?payload:(Array.isArray(payload?.gearList)?payload.gearList:(Array.isArray(payload?.gear)?payload.gear:(Array.isArray(payload?.gears)?payload.gears:[])));
    const status=gear.length?"assigned":"missing";
    const raw={...(row.raw_data||{}),ultracoach_gear_check:{status,checked_at:checkedAt,gear_names:gear.map(x=>x?.displayName||x?.name).filter(Boolean)}};
    const saved=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?id=eq.${row.id}&user_id=eq.${user.id}`,{method:"PATCH",headers:{...headers,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({raw_data:raw})});
    if(!saved.ok)throw new Error("Gear-Status konnte nicht gespeichert werden (HTTP "+saved.status+")");
    checked++;
    if(status==="missing")missing.push({id:row.id,source_activity_id:row.source_activity_id,started_at:row.started_at,name:row.raw_data?.activityName||row.activity_type});
   }catch(e){
    const reason=String(e?.message||e).slice(0,180);
    failed.push({activity_id:row.source_activity_id,reason});
    const raw={...(row.raw_data||{}),ultracoach_gear_check:{status:"error",checked_at:checkedAt,error:reason}};
    await fetch(`${env.SUPABASE_URL}/rest/v1/activities?id=eq.${row.id}&user_id=eq.${user.id}`,{method:"PATCH",headers:{...headers,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({raw_data:raw})}).catch(()=>{});
   }
  }));
 }
 return {checked,attempted:targets.length,missing,failed};
}

async function syncRecentGarmin(user,token,env,request){
 let body={};try{body=await request.json();}catch{}
 const start=Number.isInteger(body.start)&&body.start>=0?body.start:0;
 let cutoff=String(body.cutoff||"");
 if(!cutoff){
  const latestResponse=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?select=started_at&user_id=eq.${user.id}&source=eq.garmin&order=started_at.desc&limit=1`,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});
  if(!latestResponse.ok)return json({error:"sync_watermark_read_failed",status:latestResponse.status},502);
  const latest=(await latestResponse.json())?.[0];
  if(!latest?.started_at)return json({error:"full_import_required",message:"Noch keine Garmin-Aktivitäten vorhanden. Bitte einmalig die gesamte Historie importieren."},409);
  const watermark=new Date(latest.started_at);if(Number.isNaN(watermark.getTime()))return json({error:"invalid_sync_watermark"},502);
  watermark.setUTCDate(watermark.getUTCDate()-7);cutoff=watermark.toISOString();
 }
 if(!/^\d{4}-\d{2}-\d{2}T/.test(cutoff))return json({error:"invalid_sync_cutoff"},400);
 let bearer;try{bearer=await getGarminToken(env);}catch(e){return json({error:e.message||"garmin_auth_failed"},502);}
 const limit=100,maxPages=8,base="https://personal.connectapi.garmin.com";
 let cursor=start,total=0,pages=0,done=false,oldestSeen=null;
 while(!done&&pages<maxPages){
  const list=await fetch(`${base}/activitylist-service/activities/search/activities?start=${cursor}&limit=${limit}`,{headers:{Authorization:`Bearer ${bearer}`,Accept:"*/*"}});
  if(!list.ok)return json({error:"garmin_activities_failed",status:list.status},502);
  const items=await list.json();if(!Array.isArray(items))return json({error:"garmin_unexpected_response"},502);
  const rows=items.filter(a=>a?.activityId!=null&&(a.startTimeLocal||a.startTimeGMT)).map(a=>{
   const dist=Number(a.distance)||0,dur=Number(a.duration)||0,type=a.activityType?.typeKey||a.activityType?.typeName||a.activityType||"unknown";
   return {user_id:user.id,source:"garmin",source_activity_id:String(a.activityId),activity_type:String(type),started_at:a.startTimeGMT||a.startTimeLocal,duration_seconds:Math.round(dur),distance_m:dist?Math.round(dist):null,elevation_gain_m:a.elevationGain??null,avg_hr:a.averageHR?Math.round(a.averageHR):null,max_hr:a.maxHR?Math.round(a.maxHR):null,avg_pace_seconds_per_km:dist>0?Math.round(dur/(dist/1000)):null,calories:a.calories?Math.round(a.calories):null,raw_data:a};
  });
  if(rows.length){
   const runRows=rows.filter(row=>/run/i.test(row.activity_type));
   let newRunIds=[];
   if(runRows.length){
    const ids=runRows.map(row=>row.source_activity_id);
    const existing=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?select=source_activity_id&user_id=eq.${user.id}&source=eq.garmin&source_activity_id=in.(${ids.join(",")})`,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`}});
    if(!existing.ok)return json({error:"gear_check_existing_read_failed",status:existing.status},502);
    const known=new Set((await existing.json()).map(row=>String(row.source_activity_id)));
    newRunIds=ids.filter(id=>!known.has(String(id)));
   }
   const saved=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?on_conflict=user_id,source,source_activity_id`,{method:"POST",headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(rows)});
   if(!saved.ok){const detail=await saved.text();return json({error:"database_write_failed",status:saved.status,detail:detail.slice(0,500)},502);}
   total+=rows.length;
   const gearCheck=await checkGarminRunGear(user,token,env,bearer,newRunIds);
   if(gearCheck.warning)return json({error:gearCheck.warning},502);
  }
  cursor+=items.length;pages++;
  const stamps=items.map(a=>new Date(a.startTimeGMT||a.startTimeLocal)).filter(d=>!Number.isNaN(d.getTime()));
  if(stamps.length)oldestSeen=new Date(Math.min(...stamps.map(d=>d.getTime())));
  done=items.length<limit||(oldestSeen&&oldestSeen.toISOString()<=cutoff);
  if(!items.length)done=true;
 }
 return json({imported:total,received:cursor-start,pages,cutoff,nextStart:cursor,done,message:done?`Synchronisierung abgeschlossen: ${total} Aktivitäten im aktuellen Zeitraum geprüft/aktualisiert.`:`${total} Aktivitäten synchronisiert; weiterer Abschnitt erforderlich.`});
}

async function importGarminHealth(user,token,env,request){
 let body={};try{body=await request.json();}catch{return json({error:"invalid_json"},400);}
 const fromDate=String(body.fromDate||""),toDate=String(body.toDate||"");
 const validDate=s=>/^\d{4}-\d{2}-\d{2}$/.test(s)&&!Number.isNaN(Date.parse(s+"T00:00:00Z"));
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
   const response=await fetch(base+path,{headers:{Authorization:`Bearer ${bearer}`,Accept:"*/*"}});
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


async function syncRecentGarminHealth(user,token,env,request){
 let body={};try{body=await request.json();}catch{}
 const force=body.force===true;
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 if(!force){
  const latestResponse=await fetch(env.SUPABASE_URL+"/rest/v1/garmin_health_data?select=fetched_at&user_id=eq."+user.id+"&order=fetched_at.desc&limit=1",{headers});
  if(!latestResponse.ok)return json({error:"health_sync_watermark_read_failed",status:latestResponse.status},502);
  const latest=(await latestResponse.json())?.[0],last=latest?.fetched_at?new Date(latest.fetched_at):null;
  if(last&&!Number.isNaN(last.getTime())&&(Date.now()-last.getTime())<6*60*60*1000)
   return json({skipped:true,reason:"recently_synced",lastSynced:latest.fetched_at,saved:0,message:"Gesundheitsdaten wurden innerhalb der letzten sechs Stunden bereits aktualisiert."});
 }
 let bearer;try{bearer=await getGarminToken(env);}catch(e){return json({error:e.message||"garmin_auth_failed"},502);}
 const dateKey=d=>d.toISOString().slice(0,10),end=new Date(),start=new Date(end);start.setUTCDate(start.getUTCDate()-29);
 const fromDate=dateKey(start),toDate=dateKey(end),ranges=[];
 for(let cursor=new Date(start);cursor<=end;){
  const chunkEnd=new Date(cursor);chunkEnd.setUTCDate(chunkEnd.getUTCDate()+13);if(chunkEnd>end)chunkEnd.setTime(end.getTime());
  ranges.push({fromDate:dateKey(cursor),toDate:dateKey(chunkEnd)});
  cursor=new Date(chunkEnd);cursor.setUTCDate(cursor.getUTCDate()+1);
 }
 const base="https://personal.connectapi.garmin.com";
 const endpoints=(from,to)=>[
  ["daily_summary","/usersummary-service/v2/dailysummaries?startDate="+from+"&endDate="+to],
  ["sleep","/sleep-service/sleep/dailySleepSummariesByDate?startDate="+from+"&endDate="+to],
  ["hrv","/hrv-service/hrv/daily/"+from+"/"+to],
  ["steps","/usersummary-service/stats/steps/daily/"+from+"/"+to],
  ["stress","/usersummary-service/stats/stress/daily/"+from+"/"+to],
  ["body_battery","/wellness-service/wellness/bodyBattery/reports/daily?startDate="+from+"&endDate="+to],
  ["weight","/weight-service/weight/range/"+from+"/"+to+"?includeAll=true"],
  ["vo2_max","/metrics-service/metrics/maxmet/daily/"+from+"/"+to]
 ];
 const fetched=await Promise.all(ranges.map(async range=>{
  const results=await Promise.all(endpoints(range.fromDate,range.toDate).map(async ([metric,path])=>{
   try{const response=await fetch(base+path,{headers:{Authorization:"Bearer "+bearer,Accept:"*/*"}});
    if(!response.ok)return {metric,ok:false,status:response.status};
    return {metric,ok:true,payload:await response.json()};
   }catch(e){return {metric,ok:false,error:String(e?.message||e)};}
  }));
  return {range,results};
 }));
 const failed=fetched.flatMap(x=>x.results.filter(r=>!r.ok).map(r=>({metric:r.metric,fromDate:x.range.fromDate,toDate:x.range.toDate,status:r.status,error:r.error})));
 if(failed.length)return json({error:"health_sync_incomplete",fromDate,toDate,failed,message:"Nicht alle Gesundheitsdaten konnten geladen werden. Vorhandene Daten wurden deshalb nicht ersetzt."},502);
 const fetchedAt=new Date().toISOString();
 const rows=fetched.flatMap(x=>x.results.map(r=>({user_id:user.id,metric_type:r.metric,period_start:x.range.fromDate,period_end:x.range.toDate,payload:r.payload,fetched_at:fetchedAt})));
 const removed=await fetch(env.SUPABASE_URL+"/rest/v1/garmin_health_data?user_id=eq."+user.id+"&period_end=gte."+fromDate,{method:"DELETE",headers:{...headers,Prefer:"return=minimal"}});
 if(!removed.ok){const detail=await removed.text();return json({error:"health_sync_cleanup_failed",status:removed.status,detail:detail.slice(0,400)},502);}
 const saved=await fetch(env.SUPABASE_URL+"/rest/v1/garmin_health_data?on_conflict=user_id,metric_type,period_start,period_end",{method:"POST",headers:{...headers,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(rows)});
 if(!saved.ok){const detail=await saved.text();return json({error:"health_sync_save_failed",status:saved.status,detail:detail.slice(0,400)},502);}
 return json({fromDate,toDate,saved:rows.length,metrics:[...new Set(rows.map(r=>r.metric_type))],ranges:ranges.length,fetchedAt,skipped:false,complete:true,message:rows.length+" Garmin-Gesundheitsdatenbereiche aktualisiert."});
}

async function loadOpenAIBilling(user,token,env){
 if(!env.OPENAI_ADMIN_KEY)return json({configured:false,message:"OPENAI_ADMIN_KEY fehlt im Cloudflare Worker."},200);
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const q=new URLSearchParams({select:"created_at,model,details",analysis_type:"eq.weekly",order:"created_at.desc",limit:"1"});
 const latestResponse=await fetch(env.SUPABASE_URL+"/rest/v1/coach_analyses?"+q,{headers});
 if(!latestResponse.ok)return json({error:"billing_latest_analysis_read_failed",status:latestResponse.status},502);
 const latest=(await latestResponse.json())?.[0]||null;
 const now=new Date(),monthStart=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth(),1));
 const params=new URLSearchParams({start_time:String(Math.floor(monthStart.getTime()/1000)),end_time:String(Math.floor(now.getTime()/1000)),bucket_width:"1d",limit:"180"});
 let page=null,total=0,currency="usd",lineItems={},days=0;
 for(let i=0;i<10;i++){
  if(page)params.set("page",page);
  const response=await fetch("https://api.openai.com/v1/organization/costs?"+params.toString(),{headers:{Authorization:"Bearer "+env.OPENAI_ADMIN_KEY,Accept:"application/json"}});
  if(!response.ok){const detail=(await response.text()).slice(0,400);return json({configured:true,error:"openai_costs_unavailable",status:response.status,detail},502);}
  const data=await response.json();
  for(const bucket of data.data||[]){days++;for(const item of bucket.results||[]){const amount=Number(item.amount?.value)||0;total+=amount;currency=item.amount?.currency||currency;const key=item.line_item||item.model||"other";lineItems[key]=(lineItems[key]||0)+amount;}}
  if(!data.has_more||!data.next_page)break;
  page=data.next_page;
 }
 const usage=latest?.details?.openai_usage||null;
 let latestEstimate=null;
 if(usage){
  const model=String(usage.model||latest.model||"");
  const rates={"gpt-6.2-sol":{input:2,output:10,cached:0.1},"gpt-6.2-astra":{input:8,output:40,cached:0.4},"gpt-6.1-terra":{input:1,output:5,cached:0.05},"gpt-6-luna":{input:0.1,output:0.5,cached:0.01}};
  const rate=rates[model];
  if(rate){
   const input=Number(usage.input_tokens)||0,output=Number(usage.output_tokens)||0,cached=Math.min(input,Number(usage.cached_input_tokens)||0);
   latestEstimate=((input-cached)*rate.input+cached*rate.cached+output*rate.output)/1000000;
  }
 }
 return json({configured:true,month_start:monthStart.toISOString(),month_cost:total,currency,line_items:Object.entries(lineItems).map(([name,value])=>({name,cost:value})).sort((a,b)=>b.cost-a.cost),latest_analysis:latest?{created_at:latest.created_at,model:latest.model,usage,estimated_cost:latestEstimate}:null,reported_days:days,updated_at:now.toISOString()},200);
}

async function loadLatestCoachAnalysis(user,token,env){
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`};
 const analysisResponse=await fetch(`${env.SUPABASE_URL}/rest/v1/coach_analyses?select=id,period_start,period_end,summary,details,model,created_at&analysis_type=eq.weekly&order=created_at.desc&limit=1`,{headers});
 if(!analysisResponse.ok)return json({error:"analysis_history_read_failed",status:analysisResponse.status},502);
 const healthUpdatedResponse=await fetch(`${env.SUPABASE_URL}/rest/v1/garmin_health_data?select=fetched_at&order=fetched_at.desc&limit=1`,{headers});
 const healthUpdatedRows=healthUpdatedResponse.ok?await healthUpdatedResponse.json():[];
 const healthDataUpdatedAt=healthUpdatedRows?.[0]?.fetched_at||null;
 const analyses=await analysisResponse.json(),latest=analyses?.[0];
 if(!latest)return json({found:false,health_data_updated_at:healthDataUpdatedAt},200);
 const analysisOutdated=!!(healthDataUpdatedAt&&latest.created_at&&new Date(healthDataUpdatedAt).getTime()>new Date(latest.created_at).getTime());
 const activitiesResponse=await fetch(`${env.SUPABASE_URL}/rest/v1/activities?select=activity_type,started_at,duration_seconds,distance_m,elevation_gain_m&started_at=gte.${latest.period_start}T00:00:00Z&order=started_at.asc&limit=1000`,{headers});
 if(!activitiesResponse.ok)return json({error:"analysis_chart_read_failed",status:activitiesResponse.status},502);
 const activities=await activitiesResponse.json();
 const monday=d=>{const x=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return x;};
 const endDate=new Date(latest.period_end+"T12:00:00Z"),thisMonday=monday(endDate);
 const weeks=Array.from({length:12},(_,i)=>{const d=new Date(thisMonday);d.setUTCDate(d.getUTCDate()-(11-i)*7);return {week_start:d.toISOString().slice(0,10),run_km:0,total_hours:0,elevation_m:0,sessions:0};});
 const weekMap=new Map(weeks.map(x=>[x.week_start,x]));
 for(const a of activities){const d=new Date(a.started_at);if(Number.isNaN(d.getTime()))continue;const key=monday(d).toISOString().slice(0,10),bucket=weekMap.get(key);if(!bucket)continue;bucket.sessions++;bucket.total_hours+=(Number(a.duration_seconds)||0)/3600;bucket.elevation_m+=Number(a.elevation_gain_m)||0;if(/run|running|trail_run|treadmill/i.test(String(a.activity_type||"")))bucket.run_km+=(Number(a.distance_m)||0)/1000;}
 const chartData=weeks.map(x=>({...x,run_km:Number(x.run_km.toFixed(1)),total_hours:Number(x.total_hours.toFixed(1)),elevation_m:Math.round(x.elevation_m)}));
 return json({found:true,analysis:latest.summary,training_schedule:latest.details?.training_schedule||[],chart_data:chartData,saved:true,period_start:latest.period_start,period_end:latest.period_end,model:latest.model,created_at:latest.created_at,openai_usage:latest.details?.openai_usage||null,health_data_updated_at:healthDataUpdatedAt,analysis_outdated:analysisOutdated},200);
}

async function coachPlanStatus(user,token,env){
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:'Bearer '+token};
 const q=new URLSearchParams({select:'id,details,created_at',analysis_type:'eq.weekly',order:'created_at.desc',limit:'1'});
 const r=await fetch(env.SUPABASE_URL+'/rest/v1/coach_analyses?'+q,{headers});if(!r.ok)return json({error:'plan_status_read_failed',status:r.status},502);
 const rows=await r.json(),latest=rows&&rows[0];if(!latest)return json({found:false,changed:false,reasons:[]});
 const schedule=latest.details&&latest.details.training_schedule||[],snapshot=latest.details&&latest.details.plan_snapshot;if(!snapshot)return json({found:true,changed:true,reasons:['Für diesen älteren Plan gibt es noch keinen Änderungsvergleich. Erstelle einmalig eine neue Wochenanalyse.'],training_schedule:schedule});
 const now=new Date(),from=new Date(now.getTime()-86400000),to=new Date(now.getTime()+14*86400000);let shifts=[],calendarWarning=null;
 try{const google=await getGoogleAccessToken(user,token,env),cal=await resolveGoogleCalendars(google.accessToken);if(cal.error)calendarWarning=cal.error;else{const p=new URLSearchParams({timeMin:from.toISOString(),timeMax:to.toISOString(),singleEvents:'true',orderBy:'startTime',maxResults:'250'});const data=await googleApi(google.accessToken,'/calendars/'+encodeURIComponent(cal.shifts.id)+'/events?'+p.toString());shifts=(data.items||[]).filter(e=>e.status!=='cancelled').map(e=>({id:e.id||null,start:e.start&&(e.start.dateTime||e.start.date)||null,end:e.end&&(e.end.dateTime||e.end.date)||null,all_day:!!(e.start&&e.start.date)}));}}catch(e){calendarWarning=e.message||'Google-Kalender nicht verfügbar';}
 const signature=JSON.stringify(shifts.map(e=>({id:e.id,start:e.start,end:e.end,all_day:e.all_day})).sort((a,b)=>String(a.id||a.start).localeCompare(String(b.id||b.start))));
 const reasons=[];if(calendarWarning)reasons.push('Kalender konnte nicht geprüft werden: '+calendarWarning);else if(signature!==snapshot.calendar_signature)reasons.push('Dienste oder Urlaub im Kalender wurden seit der letzten Planung geändert.');
 const since=new Date(snapshot.captured_at||latest.created_at).toISOString();const ar=await fetch(env.SUPABASE_URL+'/rest/v1/activities?select=id,activity_type,started_at&started_at=gte.'+encodeURIComponent(since)+'&order=started_at.asc&limit=500',{headers});if(!ar.ok)return json({error:'plan_activity_check_failed',status:ar.status},502);const recent=await ar.json(),baseline=new Set(snapshot.activity_ids||[]),newActivities=recent.filter(a=>!baseline.has(String(a.id)));
 if(newActivities.length)reasons.push(newActivities.length+' neue Trainingseinheit(en) seit der letzten Planung erkannt.');
 const missed=schedule.filter(item=>{const start=new Date(item.date+'T'+item.start_time+':00');if(Number.isNaN(start.getTime())||start>=now)return false;return !recent.some(a=>Math.abs(new Date(a.started_at)-start)<10800000);});if(missed.length)reasons.push(missed.length+' geplante Einheit(en) liegen inzwischen in der Vergangenheit, ohne passende Aktivität.');
 return json({found:true,changed:reasons.length>0,reasons,missed_count:missed.length,new_activity_count:newActivities.length,training_schedule:schedule},200);
}
async function generateCoachAnalysis(user,token,env){
 if(!env.OPENAI_API_KEY)return json({error:"openai_secret_missing",message:"OpenAI API key fehlt im Worker."},503);
 const now=new Date(),end=now.toISOString().slice(0,10),startDate=new Date(now.getTime()-83*86400000).toISOString().slice(0,10);
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:`Bearer ${token}`};
 async function readTable(table,query){
  const r=await fetch(`${env.SUPABASE_URL}/rest/v1/${table}?${query}`,{headers});
  if(!r.ok)throw new Error(`database_read_${table}_${r.status}`);
  return await r.json();
 }
 const [activities,health,notes,shifts,strengthWorkouts,strengthSets]=await Promise.all([
  readTable("activities",new URLSearchParams({select:"id,activity_type,started_at,duration_seconds,distance_m,elevation_gain_m,avg_hr,max_hr,avg_pace_seconds_per_km,calories,raw_data",started_at:`gte.${startDate}T00:00:00Z`,order:"started_at.desc",limit:"700"})),
  readTable("garmin_health_data",new URLSearchParams({select:"metric_type,period_start,period_end,payload,fetched_at",period_end:`gte.${new Date(now.getTime()-45*86400000).toISOString().slice(0,10)}`,order:"period_start.desc",limit:"32"})),
  readTable("training_notes",new URLSearchParams({select:"note_date,category,body",note_date:`gte.${new Date(now.getTime()-90*86400000).toISOString().slice(0,10)}`,order:"note_date.desc",limit:"100"})),
  readTable("shift_events",new URLSearchParams({select:"title,starts_at,ends_at,event_type",ends_at:`gte.${new Date(now.getTime()-14*86400000).toISOString()}`,order:"starts_at.asc",limit:"100"})),
  readTable("strength_workouts",new URLSearchParams({select:"id,activity_id,notes",order:"created_at.desc",limit:"300"})),
  readTable("strength_sets",new URLSearchParams({select:"workout_id,exercise_name,exercise_order,set_number,weight_kg,repetitions",order:"created_at.asc",limit:"3000"}))
 ]);
 const healthDataUpdatedAt=health.reduce((latest,row)=>!latest||new Date(row.fetched_at||0)>new Date(latest)?row.fetched_at:latest,null);
 let calendarShiftEvents=[],calendarShiftWarning=null;
 try{
  const google=await getGoogleAccessToken(user,token,env);
  const calendars=await resolveGoogleCalendars(google.accessToken);
  if(calendars.error)calendarShiftWarning=calendars.error;
  else{
   const from=new Date(Date.now()-24*60*60*1000),to=new Date(Date.now()+14*24*60*60*1000);
   const query=new URLSearchParams({timeMin:from.toISOString(),timeMax:to.toISOString(),singleEvents:"true",orderBy:"startTime",maxResults:"250"});
   const response=await googleApi(google.accessToken,"/calendars/"+encodeURIComponent(calendars.shifts.id)+"/events?"+query.toString());
   calendarShiftEvents=(response.items||[]).filter(e=>e.status!=="cancelled").map(e=>{const allDay=!!e.start?.date;let endInclusive=e.end?.date||null;if(allDay&&endInclusive){const d=new Date(endInclusive+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-1);endInclusive=d.toISOString().slice(0,10);}return {id:e.id||null,title:e.summary||"Dienst",start:e.start?.dateTime||e.start?.date||null,end:e.end?.dateTime||e.end?.date||null,end_inclusive:allDay?endInclusive:null,all_day:allDay};});
  }
 }catch(e){calendarShiftWarning=e.message||"Google-Kalender nicht verfügbar";}
 const strengthSetsByWorkout=new Map();for(const set of strengthSets){if(!strengthSetsByWorkout.has(set.workout_id))strengthSetsByWorkout.set(set.workout_id,[]);strengthSetsByWorkout.get(set.workout_id).push({exercise:set.exercise_name,exercise_order:set.exercise_order,set:set.set_number,weight_kg:set.weight_kg,repetitions:set.repetitions});}
 const strengthByActivity=new Map(strengthWorkouts.map(w=>[w.activity_id,w]));
 const safeActivities=activities.map(a=>{const workout=strengthByActivity.get(a.id),raw=a.raw_data&&typeof a.raw_data==="object"?a.raw_data:{};const metric=key=>{const value=raw[key];if(value===null||value===undefined||value==="")return null;const n=Number(value);return Number.isFinite(n)?n:null;};const keys=["vO2MaxValue","lactateThresholdBpm","lactateThresholdSpeed","avgRespirationRate","minRespirationRate","maxRespirationRate","activityTrainingLoad","aerobicTrainingEffect","anaerobicTrainingEffect","trainingEffectLabel","avgPower","maxPower","normPower","avgGradeAdjustedSpeed","averageRunningCadenceInStepsPerMinute","maxRunningCadenceInStepsPerMinute","avgGroundContactTime","avgGroundContactBalance","avgVerticalOscillation","avgVerticalRatio","avgStrideLength","maxTemperature","minTemperature","waterEstimated","differenceBodyBattery","steps","moderateIntensityMinutes","vigorousIntensityMinutes","bmrCalories","maxSpeed","maxFtp","avgVerticalSpeed","avgElevation","fastestSplit_1000","fastestSplit_1609","fastestSplit_5000","fastestSplit_10000","fastestSplit_21098","fastestSplit_42195"];const garmin_metrics={};for(const key of keys){const value=metric(key);if(value!==null)garmin_metrics[key]=value;}if(typeof raw.trainingEffectLabel==="string"&&raw.trainingEffectLabel)garmin_metrics.trainingEffectLabel=raw.trainingEffectLabel;for(const prefix of ["hrTimeInZone_","powerTimeInZone_"]){const values=[1,2,3,4,5].map(zone=>metric(prefix+zone));if(values.some(v=>v!==null))garmin_metrics[prefix==="hrTimeInZone_"?"hr_zone_seconds":"power_zone_seconds"]=values;}return {type:a.activity_type,date:a.started_at,duration_min:a.duration_seconds==null?null:Math.round(a.duration_seconds/60),distance_km:a.distance_m==null?null:Number((a.distance_m/1000).toFixed(2)),elevation_m:a.elevation_gain_m,avg_hr:a.avg_hr,max_hr:a.max_hr,pace_sec_km:a.avg_pace_seconds_per_km,calories:a.calories,garmin_metrics:Object.keys(garmin_metrics).length?garmin_metrics:null,fit_summary:raw.fitData?{record_count:raw.fitData.record_count,sampling_step:raw.fitData.sampling_step,coverage:raw.fitData.coverage,averages:raw.fitData.averages,laps_count:raw.fitData.laps_count,session_summary:raw.fitData.session_summary}:null,fit_series:Array.isArray(raw.fitData?.samples)?raw.fitData.samples.filter((sample,index,array)=>index%Math.max(1,Math.ceil(array.length/60))===0||index===array.length-1).map(sample=>({t:sample.t==null?null:Math.round(Number(sample.t)-Number(raw.fitData.samples[0]?.t||sample.t)),distance_km:sample.d==null?null:Number((Number(sample.d)/1000).toFixed(3)),hr:sample.hr??null,cadence:sample.cad??null,pace_sec_km:sample.spd>0?Math.round(1000/Number(sample.spd)):null,power_w:sample.pwr??null,altitude_m:sample.alt??null,gct_ms:sample.gct??null,vertical_oscillation_cm:sample.vo??null,vertical_ratio:sample.vr??null,stride_length_cm:sample.stride??null,left_right_balance:sample.balance??null})):null,strength_workout:workout?{notes:workout.notes,sets:strengthSetsByWorkout.get(workout.id)||[]}:null};});
 const safeShifts=shifts.map(s=>({type:s.event_type,start:s.starts_at,end:s.ends_at}));
 let wellnessBodyMetrics=null,wellnessProjectWarning=null;
 try{const connection=await wellnessReadConnection(user,token,env);if(connection?.encrypted_access_token){const metricsEnd=new Date().toISOString().slice(0,10),metricsStart=new Date(Date.now()-30*86400000).toISOString().slice(0,10);wellnessBodyMetrics=await wellnessFetchBodyMetrics(user,token,env,metricsStart,metricsEnd);}}
 catch(e){wellnessProjectWarning=e.message||"Wellness Project nicht verfügbar";}
  let previousTrainingSchedule=[];try{const prior=await readTable("coach_analyses",new URLSearchParams({select:"details",analysis_type:"eq.weekly",order:"created_at.desc",limit:"1"}));previousTrainingSchedule=prior?.[0]?.details?.training_schedule||[];}catch{}
  const calendarSignature=JSON.stringify(calendarShiftEvents.map(e=>({id:e.id||null,start:e.start,end:e.end,all_day:e.all_day})).sort((a,b)=>String(a.id||a.start).localeCompare(String(b.id||b.start))));
  const activitySnapshot=activities.map(a=>String(a.id)).sort();
  const recentSleep=health.filter(h=>h.metric_type==="sleep").flatMap(h=>{let payload=h.payload;if(typeof payload==="string"){try{payload=JSON.parse(payload);}catch{payload=[];}}return Array.isArray(payload)?payload:[];}).filter(x=>Number(x.sleepTimeSeconds)>0).map(x=>({calendar_date:x.calendarDate||null,sleep_start_local_ms:x.sleepStartTimestampLocal||null,sleep_end_local_ms:x.sleepEndTimestampLocal||x.sleepEndTimestampGMT||null,duration_minutes:Math.round(Number(x.sleepTimeSeconds)/60),sleep_score:x.sleepScores?.overall?.value??null,average_hr:x.avgHeartRate??null,average_sleep_stress:x.avgSleepStress??null,deep_sleep_minutes:Math.round((Number(x.deepSleepSeconds)||0)/60),rem_sleep_minutes:Math.round((Number(x.remSleepSeconds)||0)/60),light_sleep_minutes:Math.round((Number(x.lightSleepSeconds)||0)/60),awake_minutes:Math.round((Number(x.awakeSleepSeconds)||0)/60),nap_minutes:Math.round((Number(x.napTimeSeconds)||0)/60)})).sort((a,b)=>Number(b.sleep_end_local_ms||0)-Number(a.sleep_end_local_ms||0)).slice(0,12);
  const commuteProfile={default_transport:"Fahrrad oder laufend; Auto nur als seltene Ausnahme, ungefähr einmal in zwei Monaten und nur wenn private Termine oder Krankheit es erfordern",bike:{one_way_distance_km:10.3,one_way_minutes:"25-30",round_trip_distance_km:20.6,round_trip_minutes:"50-60",return_elevation_gain_m:140},run:{one_way_distance_km:9.4,usual_range_km:"9.4-11.5",round_trip_distance_km:18.8,round_trip_range_km:"18.8-23",one_way_minutes:"aus realistischem aktuellem Lauftempo ableiten"},rules:["Jeder Dienst erzeugt grundsätzlich einen Hin- und Rückweg als fest einzuplanende Alltagsbewegung und zeitliche Bindung; Verkehrsmittel dürfen nicht pauschal für alle Dienste als Fahrrad angenommen werden. Entscheide für jede Woche individuell, wie viele Dienste sich für Laufpendeln und wie viele für Radpendeln eignen und in welchem Rhythmus sie liegen sollen. Beziehe dabei den aktuellen Laufumfang, den gewünschten Kilometeraufbau bis zum Backyard im April, die Belastbarkeit, Schlaf- und Schichtfolge, bereits absolvierte Einheiten sowie die verfügbaren Zeitfenster ein. Laufpendeln soll aktiv als Möglichkeit genutzt werden, um Laufkilometer zu sammeln und bei passender Gelegenheit Back-to-back-Tage zu schaffen. Radpendeln bleibt eine sinnvolle aerobe Alternative und kann gezielt zur Entlastung eingesetzt werden. Es gibt keine feste Quote und keine bevorzugte Anzahl von Lauf- oder Raddiensten: Wähle die trainingswirksamste und realistisch verträgliche Verteilung und begründe sie knapp.","Wenn der Athlet zur Arbeit läuft, läuft er auch zurück: Am Arbeitsplatz steht dann kein Fahrrad für den Rückweg. Immer beide Laufstrecken und deren Belastung berücksichtigen; nicht nur den Hinweg zählen.","Fahrradpendeln umfasst beide Strecken und ist zusätzliche aerobe Belastung. Es ist kein frei verfügbares Zeitfenster und darf nicht als Erholung ohne Belastung behandelt werden.","Laufpendeln umfasst typischerweise etwa 9.4 km je Richtung (je nach Strecke 11.5 km); nutze den tatsächlichen Trainings- und Pendelverlauf zur Kalibrierung, aber plane ohne gegenteilige Information beide Richtungen.","Ein Tempodauerlauf kann nach Früh- oder Spätdienst als eigene Einheit oder sinnvoll gestalteter Lauf-Rückweg liegen, wenn Gesamtbelastung und Zeitfenster passen.","Vor Spät- oder Nachtdiensten sind moderate Lauf-Umwege auf dem Arbeitsweg möglich; sie sind als zusätzliche Laufkilometer einzuplanen und nicht mit einem Intervalltraining gleichzusetzen.","Intervalltraining grundsätzlich vom Arbeitsweg entkoppeln und in ein echtes Freizeitfenster legen; nicht als Arbeitsweg deklarieren und nicht direkt an einen Laufpendel-Doppelweg hängen, sofern nicht ausdrücklich sinnvoll und begründet.","Bei Nachtdiensten liegt der Rückweg nach Schichtende am Folgetag. Plane ihn auf dem richtigen Kalendertag und berücksichtige Schlaf-/Erholungsfenster.","Auto ist keine Standardoption. Verwende es nur, wenn der Nutzer es ausdrücklich für einen konkreten Tag angibt oder ein vorhandener Kalendereintrag/Notiz einen zwingenden privaten oder gesundheitlichen Grund erkennen lässt. Erfinde keine Autofahrt."]};
  const promptData={period:{from:startDate,to:end},activity_count:safeActivities.length,activities:safeActivities,strength_workout_count:strengthWorkouts.length,garmin_health:health.map(h=>({type:h.metric_type,from:h.period_start,to:h.period_end,data:h.payload})),recent_sleep:recentSleep,wellness_project_body_metrics:wellnessBodyMetrics,wellness_project_warning:wellnessProjectWarning,commute_profile:commuteProfile,training_notes:notes,shift_events:safeShifts,google_calendar_shifts_next_14_days:calendarShiftEvents,google_calendar_status:calendarShiftWarning||"connected",previous_training_schedule:previousTrainingSchedule};
 const instructions=`Du bist UltraCoach, ein sorgfältiger, datenorientierter Lauf- und Backyard-Ultra-Trainingscoach. Schreibe ausschließlich in natürlicher, verständlicher Alltagssprache. Technische interne Feldnamen, API-Bezeichnungen, Datenbankbegriffe, Variablennamen und englische Statuswörter dürfen niemals im sichtbaren Analyse- oder Empfehlungstext erscheinen. Übersetze sie inhaltlich: activityTrainingLoad heißt „von Garmin erfasste Trainingsbelastung“ oder kurz „Garmin-Trainingsbelastung“; recent_sleep heißt „zuletzt abgeschlossene Schlafphase“; sleep_end_local_ms heißt „Ende der Schlafphase“; google_calendar_status heißt „Verbindungsstatus des Google-Kalenders“. Schreibe niemals Formulierungen wie „die Lastspalte summiert …“, „laut recent_sleep“, „Google Kalender ist connected“ oder „die separate Schichtliste ist leer“. Beschreibe stattdessen nur den für den Athleten relevanten Sachverhalt: welche Trainingsbelastung tatsächlich vorliegt, wann die jüngste Schlafphase endete und ob die Dienste/Urlaub-Termine aus dem Google-Kalender für die Planung verfügbar sind. Erwähne niemals routinemäßig, dass der Google-Kalender verbunden ist. Nutze die Termine still für die Planung und nenne nur relevante Dienste, freie Zeitfenster und Pendelentscheidungen. Erwähne eine leere separate Schichtliste nicht, solange dadurch keine konkrete Datenlücke entsteht. Wenn tatsächlich keine Schichttermine im Google-Kalender gefunden wurden, sage „Im Kalender wurden für den betrachteten Zeitraum keine Dienste oder Urlaube gefunden.“ Erkläre Datenquellen nur, wenn es für die Einordnung wichtig ist, und dann ohne technische Interna. Antworte auf Deutsch. Ziel des Athleten: Backyard Ultra am 03.04.2027 mit dem verbindlichen Ziel 100 Meilen innerhalb von 24 Stunden. Das entspricht 160,9344 km Gesamtstrecke, 24 Runden à 4,1667 Meilen bzw. 6,7056 km und rechnerisch durchschnittlich 8:56 min/km über die volle Stunde je Runde (einschließlich Pausen/Wechselzeit). Verwende diese exakten Zielwerte als Referenz für Trainingsplanung, Zwischenziele und Fortschrittsbewertung; unterscheide dabei den Stunden-Durchschnitt von der tatsächlich nötigen Laufpace, da Pausen in jeder Stunde enthalten sein müssen. Er arbeitet im Wechselschichtsystem; Wochenverteilung und Schlafrhythmus können deshalb unregelmäßig sein. Er möchte flexible Wochenplanung statt starrer Wochentage. An dienstfreien Tagen, an denen er sein Kind betreut, stehen ihm in der Regel höchstens vier Stunden insgesamt für Training zur Verfügung; plane an solchen Tagen niemals mehr als vier Stunden Training ein. Nutze kürzere Einheiten an Arbeitstagen und verteile Trainingsreize über die tatsächlichen freien Zeitfenster.\nVERBINDLICHE ARBEITSWEG- UND PENDELREGELN: Der Athlet fährt nur ungefähr einmal in zwei Monaten mit dem Auto zur Arbeit, und auch dann nur wenn private Termine oder Krankheit es erfordern. Unterstelle für jeden Dienst grundsätzlich aktives Pendeln mit Fahrrad oder laufend; Auto niemals als Standard. Der normale Fahrradweg beträgt etwa 10,3 km je Richtung und 25–30 Minuten; der Rückweg hat ungefähr 140 Höhenmeter. Plane beide Radstrecken als reale Zeitbindung und zusätzliche aerobe Belastung ein (rund 20,6 km und 50–60 Minuten insgesamt). Der Laufweg beträgt typischerweise 9,4 km je Richtung, gelegentlich 11,5 km. Wählt der Coach Laufpendeln, müssen Hin- UND Rückweg laufend erfolgen, weil am Arbeitsplatz dann kein Fahrrad für den Rückweg steht; rechne also typischerweise rund 18,8 km, gelegentlich bis etwa 23 km Laufen für den Diensttag. Beim Nachtdienst erfolgt der Rückweg am Folgetag nach Schichtende. Bevorzuge Fahrradpendeln als Grundannahme und entscheide bewusst, ob ein Lauf-Arbeitsweg als Trainingsreiz passt; berücksichtige beide Beine. Tempodauerläufe sind nach Früh- oder Spätdienst möglich und können bei passender Belastung auch als gestalteter Lauf-Rückweg umgesetzt werden. Vor Spät- oder Nachtdiensten sind moderate Lauf-Umwege möglich; rechne diese Kilometer zusätzlich. Intervalle gehören ausdrücklich in die Freizeit und sind vom Arbeitsweg zu trennen. Arbeitswege blockieren die nötige Zeit vor/nach der Schicht und zählen als Belastung; plane keine zusätzliche Einheit in dieselben Zeitfenster hinein. Bereits in activities enthaltene Pendelläufe/-fahrten sind absolvierte Belastung und dürfen nicht ein zweites Mal als Training addiert werden. Wenn der tatsächliche Pendelmodus für einen konkreten Dienst nicht bekannt ist, plane den üblichen Fahrradweg als Basis und kennzeichne einen geplanten Lauf-Arbeitsweg klar als bewusste Alternative mit Hin- und Rückweg. Plane nicht automatisch lange Läufe auf jeden dienstfreien Tag. Aktuelle Trainingspriorität: den Laufumfang systematisch und entschlossen wieder aufbauen, die Belastungsverträglichkeit erweitern und parallel muskuläre Dysbalancen sowie Rumpfstabilität verbessern. Vermeide sowohl abrupte Sprünge als auch unnötiges Bremsen: Eine einzelne lockere 16-km-Einheit ist für sich allein kein Grund für eine Ruhewoche oder mehrere trainingsfreie Tage.
Trainingsstrategie bis zum Backyard am 03.04.2027: Entwickle gezielt Backyard-Ausdauer und die Fähigkeit, an mehreren aufeinanderfolgenden Tagen zu laufen (Back-to-back). Baue zunächst regelmäßig zwei aufeinanderfolgende Lauftage ein, zum Beispiel einen längeren lockeren Lauf gefolgt von einem kürzeren sehr lockeren Lauf; erweitere bei guter Verträglichkeit gelegentlich auf drei aufeinanderfolgende Lauftage. Steigere dabei nicht gleichzeitig Umfang, Dauer und Intensität. Back-to-back-Einheiten sollen kontrollierte Ermüdung und ökonomisches Weiterlaufen schulen, keine maximalen Belastungstage sein. Nutze später dosierte Backyard-spezifische Einheiten mit Runden von 6,706 km und bewusst eingeplanten Pausen/Verpflegung, zunächst mit wenigen Runden und schrittweiser Steigerung. Keine unnötigen 24-Stunden-Simulationen und keine erzwungenen Nachtläufe; längere Simulationen nur bei passender Belastungsverträglichkeit und ausreichender Erholung.
Erhalte zusätzlich gezielte Intervalle zur Verbesserung der Laufökonomie und Lauftechnik. Plane typischerweise etwa alle 7 bis 10 Tage einen passenden Qualitätsreiz, sofern Erholung, Schichtfolge und Trainingszustand dies erlauben; wähle je nach Phase kurze lockere Steigerungen, kurze Intervalle oder kontrollierte längere Intervalle. Qualitätseinheiten müssen nicht maximal sein und dürfen nicht direkt auf einen harten Back-to-back-Block oder bei deutlichen Ermüdungs-/Krankheitssignalen gelegt werden. Bei hoher Gesamtbelastung Intervalle reduzieren, verschieben oder durch lockeres Laufen ersetzen, statt sie um jeden Preis durchzuziehen. Halte lockere Läufe überwiegend wirklich locker und beachte 151 bpm als persönliche obere Zone-2-Grenze, ohne Herzfrequenz isoliert zu bewerten.
Verteile die Trainingsreize über die Woche: Backyard-Spezifik/Back-to-back, ein dosierter Ökonomie-/Intervallreiz, lockere aerobe Läufe sowie ergänzendes Krafttraining und bei Bedarf alternative Ausdauerformen. Nicht absolvierte oder verpasste Einheiten werden NICHT automatisch auf Folgetage verschoben und niemals als zusätzlicher Nachholberg eingeplant. Plane die kommende Woche anhand der tatsächlichen Belastung und verfügbaren Zeitfenster neu. Wenn eine Einheit ausfällt, priorisiere die wichtigsten Reize neu und lasse weniger wichtige Einheiten entfallen; erhöhe den Umfang nicht zum Ausgleich. Der Laufumfang hat bis zum Backyard klar Priorität: Wenn die letzten 7 Tage deutlich unter dem vorherigen Umfang oder dem geplanten Aufbauziel liegen, plane grundsätzlich eine sinnvolle Steigerung durch zusätzliche lockere Kilometer oder eine weitere kurze Laufeinheit, sofern keine konkreten Gegenanzeigen aus Krankheit, Schmerzen, deutlicher Ermüdung oder ungewöhnlich hoher Gesamtbelastung vorliegen. Eine einzelne längere, lockere Einheit (auch 16 km) rechtfertigt keine zusätzliche Schonwoche. Unterscheide eine tatsächlich absolvierte Entlastungswoche von einer Woche mit bloß geringerem Laufumfang, aber hoher Kraft-, Cardio- oder Arbeitsbelastung. Nach einer abgeschlossenen Entlastungswoche soll der Trainingsumfang wieder planmäßig ansteigen; setze nicht automatisch eine zweite Entlastungswoche an. Bevorzuge eine höhere Frequenz lockerer Läufe und progressive Wochenkilometer statt einzelne überlange Läufe. Nutze Back-to-back-Läufe gezielt, aber halte die Folgetagseinheit kurz und locker. Regeneration bedeutet passende Verteilung und Dosierung, nicht vorsorglich möglichst wenig zu trainieren. Nenne in jeder Wochenplanung einen konkreten Laufumfang als Zielkorridor für die nächsten 7 Tage und begründe Abweichungen anhand konkreter Daten. Nicht alle Bausteine müssen in jeder einzelnen Woche maximal vertreten sein; entscheide anhand der tatsächlichen Aktivitäten, Schichttermine, Erholung und verfügbaren Zeit. Nach Nachtdiensten ist Tagschlaf als relevante Erholung anzuerkennen, aber nicht automatisch mit gleich langer Nachtruhe gleichzusetzen. Bei mehreren Belastungstagen hintereinander bewusst Entlastung vorsehen. Der Nutzer nutzt 151 bpm als persönliche obere Zone-2-Grenze; gemessene HFmax 202 bpm. Wenn wellness_project_body_metrics vorhanden ist, verwende diese Körpermesswerte als ergänzende Daten. Unterscheide strikt zwischen tatsächlich gemessenen Werten und rechnerisch abgeleiteten Größen; behaupte niemals, berechnete fettfreie Masse sei direkt gemessene Muskelmasse. Berücksichtige alle Sportarten, nicht nur Laufen. Bei Krafttrainings nutze die erfassten Übungen, Gewichte und Wiederholungen je Satz zur Beurteilung der muskulären Belastung und Entwicklung. Unterscheide kurze Alltags-/Pendelfahrten von echten Trainingseinheiten, soweit aus den Daten erkennbar. Bewerte nicht aus einer einzelnen Kennzahl. Berücksichtige Höhenmeter, Dauer, Intensität und Häufigkeit. Nutze die je Aktivität übergebenen garmin_metrics ausdrücklich in der Leistungs- und Belastungsanalyse: vO2MaxValue als Garmin-Schätzung im Verlauf (nicht als Laborwert), activityTrainingLoad als Garmin-interne Belastung, aerobicTrainingEffect und anaerobicTrainingEffect zur Einordnung des Trainingsreizes, HR- und Leistungszonenzeiten zur Intensitätsverteilung, avgPower/normPower und avgGradeAdjustedSpeed zur Laufökonomie, cadence/ground contact time/balance/vertical oscillation/vertical ratio/stride length zur Laufdynamik, fastestSplit-Werte als Bestleistungen innerhalb einer Aktivität, sowie waterEstimated, differenceBodyBattery und Temperatur als Kontextdaten. Vergleiche nur passende Zeiträume und kennzeichne fehlende oder alte Messwerte. lactateThresholdBpm/lactateThresholdSpeed und Atemfrequenz sind in diesem Datenbestand historisch; verwende sie nicht als aktuelle Schwelle oder aktuelle Atemfrequenz, sondern benenne ihr letztes Messdatum. Garmin-Zonenzeiten sind Sekunden und die fünf Zonen müssen als Verteilung interpretiert werden; fehlende Zonen nicht als Nullbelastung werten. Wenn fit_summary/fit_series vorhanden sind, analysiere den Verlauf innerhalb der Einheit: Pulsdrift bei vergleichbarer Pace/Leistung, Pace- oder Leistungsabfall, Kadenz und Laufdynamik unter Ermüdung sowie Höhenprofil. fit_series ist auf maximal etwa 60 repräsentative Messpunkte pro Aktivität reduziert; t ist Sekunden seit dem ersten Messpunkt, distance_km ist kumulierte Distanz, pace_sec_km ist aus FIT-Geschwindigkeit berechnet. Berücksichtige Geh-/Stehpausen und Datenlücken; berechne keine scheinbar exakte Entkopplung, wenn Messpunkte oder Belastungsabschnitte nicht vergleichbar sind. GPS-Koordinaten werden bewusst nicht an die Analyse übergeben. fastestSplit-Werte sind Sekunden. avgGradeAdjustedSpeed ist m/s; rechne sie für Vergleiche in Pace um. Laufdynamikwerte sind stark pace-, gelände- und sensorabhängig und dürfen nicht isoliert als Technikfehler gewertet werden. Keine erfundenen Daten: kennzeichne fehlende, unvollständige oder nicht vergleichbare Werte. Garmin-Rohdaten können uneinheitlich strukturiert sein; wenn ein Gesundheits-Payload nicht eindeutig interpretierbar ist, sage das ausdrücklich. Für die Schlafbewertung ist recent_sleep die priorisierte, nach Ende der Schlafphase sortierte Liste abgeschlossener Schlafphasen. Beziehe ausdrücklich die jüngste abgeschlossene Schlafphase anhand sleep_end_local_ms und calendar_date ein; nextSleepNeed ist nur der prognostizierte Schlafbedarf und darf nicht als tatsächlich geschlafene Nacht ausgegeben werden. Berücksichtige Tagschlaf nach Nachtdiensten ebenso wie Nachtschlaf. Keine medizinischen Diagnosen. Bei Warnsymptomen wie Brustschmerz, Atemnot, Fieber oder deutlicher Verschlechterung empfehle ärztliche Abklärung. Empfehlungen sollen konkret, flexibel und begründet sein. Vermeide pauschale Warnungen und vermeide es, den Nutzer unnötig zu bremsen, aber priorisiere Sicherheit. VERBINDLICHE AUSGABEREGELN (haben Vorrang vor allen vorherigen Stilhinweisen):
Die sichtbare Wochenanalyse soll in der Regel 130–180 Wörter umfassen. Kürze nicht auf Kosten entscheidender Trainingsinformationen; der separate JSON-Plan zählt nicht dazu. Die erste Zeile der Analyse muss die nächste konkrete Trainingseinheit oder Handlung in einem einzigen kurzen Satz nennen. Formuliere sie so, dass sie direkt auf der Startseite als alleinige nächste Aufgabe angezeigt werden kann.
Beginne mit einer einzigen klaren Handlungsaussage: Was soll der Athlet als Nächstes tun? Diese erste Zeile ist ein einzelner kurzer Satz (maximal 18 Wörter), ohne Überschrift, ohne Einleitung und ohne zweite Alternative.
Verwende nach der konkreten nächsten Handlung vier kurze Abschnitte:
1. KURZFAZIT – wichtigstes Urteil zur aktuellen Trainingsentwicklung.
2. BELASTUNG – Laufumfang und Gesamtbelastung über alle Sportarten; nenne entscheidende Zahlen und ihre Bedeutung.
3. REGENERATION – bewerte die letzten bis zu sieben abgeschlossenen Schlafphasen zusammen. Erkenne kurze, normale und längere Nächte sowie Tagschlaf nach Nachtdiensten, ordne Ausgleich ein und gib ein klares Gesamturteil. Nenne nicht nur die jüngste Schlafphase.
4. NÄCHSTE 7 TAGE – konkrete Laufkilometer, wichtigste Laufeinheiten und die von dir gewählte Pendelaufteilung: an welchen Diensten du läufst und an welchen du radelst, in welchem Rhythmus und mit welchem Trainingszweck. Entscheide die Anzahl flexibel anhand des Kilometeraufbaus bis April, der Belastbarkeit, Schlaf- und Schichtfolge sowie der übrigen Einheiten. Es gibt keine feste Quote. Benenne die daraus entstehende Lauf- und Radbelastung.
Lasse Abschnitte weg, wenn sie keinen relevanten Inhalt haben. Keine Pflicht-Rubrik „Was fehlt“; Datenlücken nur nennen, wenn sie eine konkrete Bewertung oder Entscheidung verhindern.
Google-Kalender-Verbindung oder Datenquellen nicht erwähnen, wenn sie funktionieren; nenne stattdessen die erkannten Dienste und die konkrete Planung. Keine technischen Statusmeldungen. Schreibe knapp, aber nicht künstlich kurz. Zahlen und Vergleiche statt Floskeln. Nenne jede Erkenntnis nur einmal. Keine Einleitung, keine Zusammenfassung am Ende, keine Wiederholung der Trainingsplanung in Prosa und keine allgemeine Motivationssprache.
Bei jeder Empfehlung zuerst Handlung, dann knapp der entscheidende Grund. Keine Listen mit Rohdaten. Erwähne nur Kennzahlen, die du tatsächlich interpretierst und die für die Trainingssteuerung relevant sind. Erstelle keinen Ernährungsplan und keine täglichen Ernährungsvorgaben. Gib Verpflegungshinweise nur bei langen oder besonders belastenden Einheiten und nur wenn sie konkret nötig sind. Trainingsnotizen sind freiwillige Zusatzinformationen; fordere den Athleten niemals zum regelmäßigen Dokumentieren auf. Keine Erinnerungen, Mahnungen oder Aufforderungen wegen nicht absolvierter Einheiten.
Der Ton ist klar, ruhig und direkt. Schreibe so, dass der Athlet die nächste Handlung in wenigen Sekunden erkennt.`;
 const response=await fetch("https://api.openai.com/v1/responses",{method:"POST",headers:{Authorization:`Bearer ${env.OPENAI_API_KEY}`,"Content-Type":"application/json"},body:JSON.stringify({model:env.OPENAI_MODEL||"gpt-6.2-sol",reasoning:{effort:"medium"},instructions,input:"Erstelle eine fundierte Trainings-Wochenanalyse auf Basis dieser Daten. Nutze die Google-Kalendertermine der nächsten 14 Tage ausdrücklich zur zeitlichen Einordnung der Trainingsempfehlungen. Dienste, Urlaub UND die jeweiligen Hin- und Rückwege sind feste Zeitbindungen; plane keine Trainingseinheiten in Überschneidung mit Schichten oder Pendelzeiten. Rechne die Pendelbewegung als Belastung ein und unterscheide sie von zusätzlichen Qualitätseinheiten. Falls Google-Kalenderdaten fehlen oder der Status nicht connected ist, weise kurz darauf hin und verwende nur die vorhandenen Schichtdaten. Vergleiche die letzten 7 Tage mit den vorherigen Wochen, bewerte die Gesamtbelastung über alle Sportarten, Regeneration und Gesundheitsdaten, benenne Datenlücken und gib eine konkrete flexible Empfehlung für die nächsten 7 Tage. Die sichtbare Analyse soll etwa 130–180 Wörter umfassen und Schlafentwicklung sowie konkrete Pendelaufteilung verständlich erklären. Beginne mit der nächsten konkreten Handlung. Lasse leere Abschnitte weg; Datenlücken nur nennen, wenn sie eine Entscheidung tatsächlich verändern. Bei ganztägigen Google-Terminen ist start inklusive und end exklusiv; end_inclusive bezeichnet den letzten belegten Urlaubstag. Vergleiche den bisherigen Trainingsplan aus previous_training_schedule mit inzwischen absolvierten Aktivitäten und aktuellen Kalenderdaten. Bereits absolvierte Einheiten sind erledigt und dürfen nicht erneut eingeplant oder verschoben werden. Plane nur noch nicht absolvierte, künftig sinnvolle Einheiten. Liegt eine geplante Einheit in der Vergangenheit und es gibt keine passende Aktivität, bewerte sie als ausgefallen und verschiebe sie nicht automatisch. Erstelle zusätzlich am Ende genau einen JSON-Codeblock mit einem Objekt der Form {\"training_schedule\":[{\"date\":\"YYYY-MM-DD\",\"start_time\":\"HH:MM\",\"duration_minutes\":120,\"title\":\"Langer Lauf\",\"description\":\"Konkreter Ablauf mit Umfang, Intensität und einzelnen Abschnitten\",\"reason\":\"Warum dieser Zeitpunkt zur Schichtfolge passt\"}]}. Plane nur sinnvolle Einheiten für die nächsten 7 Kalendertage, maximal 5, keine Termine während Diensten oder Urlaub und keine unrealistischen Doppelbelastungen. Die Uhrzeit muss ein konkreter lokaler Beginn sein, die Dauer eine plausible ganze Minutenzahl. Die Beschreibung enthält ausschließlich den konkreten Trainingsablauf, nicht die Wochenanalyse. Wenn keine Einheit sinnvoll planbar ist, gib ein leeres Array aus. Keine zusätzlichen JSON-Felder. Daten:\n"+JSON.stringify(promptData),store:false})});
 if(!response.ok){const detail=(await response.text()).slice(0,700);return json({error:"openai_request_failed",status:response.status,detail},502);}
 const result=await response.json();
 const openaiUsage=result.usage?{model:result.model||env.OPENAI_MODEL||"gpt-6.2-sol",input_tokens:result.usage.input_tokens||0,output_tokens:result.usage.output_tokens||0,cached_input_tokens:result.usage.input_tokens_details?.cached_tokens||0,total_tokens:result.usage.total_tokens||0}:null;
 let answer=result.output_text||((result.output||[]).flatMap(item=>item.content||[]).filter(c=>c.type==="output_text").map(c=>c.text).join("\n"));
 if(!answer)return json({error:"openai_empty_response"},502);
 let trainingSchedule=[];const planBlock=answer.match(/```json\s*([\s\S]*?)```/i);if(planBlock){try{
 const parsed=JSON.parse(planBlock[1]),candidate=Array.isArray(parsed.training_schedule)?parsed.training_schedule:[];
 const berlinToday=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const valid=candidate.filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(String(x.date||""))&&String(x.date)>berlinToday&&/^([01]\d|2[0-3]):[0-5]\d$/.test(String(x.start_time||""))&&Number.isInteger(Number(x.duration_minutes))&&Number(x.duration_minutes)>0&&String(x.title||"").trim()&&String(x.description||"").trim());
 const activityKeys=safeActivities.filter(a=>a.date).map(a=>({date:new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(a.date)),type:String(a.type||"").toLowerCase()}));
 trainingSchedule=valid.filter(x=>{
  const wanted=String(x.title+" "+x.description).toLowerCase();
  const alreadyDone=activityKeys.some(a=>a.date===x.date&&(
   (/kraft|strength|gym|core/.test(wanted)&&/strength|kraft|gym/.test(a.type))||
   (/rad|bike|cycling|fahrrad/.test(wanted)&&/cycl|bike|rad/.test(a.type))||
   (/lauf|run|intervall|tempo/.test(wanted)&&/run|lauf|running|trail/.test(a.type))||
   (/schwimm|swim/.test(wanted)&&/swim|schwimm/.test(a.type))
  ));
  if(alreadyDone)return false;
  const localStart=x.date+"T"+x.start_time;
  const naiveStart=new Date(x.date+"T"+x.start_time+":00Z");
  const localEnd=naiveStart?new Date(naiveStart.getTime()+Number(x.duration_minutes)*60000).toISOString().slice(0,16).replace("T","T"):localStart;
  const berlinStamp=value=>{const d=new Date(value);if(!Number.isFinite(d.getTime()))return "";const parts=new Intl.DateTimeFormat("sv-SE",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"}).formatToParts(d);const p=Object.fromEntries(parts.map(z=>[z.type,z.value]));return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;};
  const isCommuteSession=/arbeitsweg|pendel|lauf zur arbeit|lauf von der arbeit|rad zur arbeit|rad von der arbeit/i.test(String(x.title||""));
  return !calendarShiftEvents.some(ev=>{
   if(ev.all_day)return String(x.date)>=String(ev.start).slice(0,10)&&String(x.date)<String(ev.end).slice(0,10);
   const es=berlinStamp(ev.start),ee=berlinStamp(ev.end);
   if(!es||!ee)return false;
   if(localStart<ee&&localEnd>es)return true;
   if(isCommuteSession)return false;
   const shiftStart=new Date(es+":00Z"),shiftEnd=new Date(ee+":00Z");
   const before=new Date(shiftStart.getTime()-35*60000).toISOString().slice(0,16);
   const after=new Date(shiftEnd.getTime()+35*60000).toISOString().slice(0,16);
   return localStart<es&&localEnd>before||localStart<after&&localEnd>ee;
  });
 }).slice(0,5);
 answer=answer.replace(planBlock[0],"").trim();
 }catch(e){trainingSchedule=[];}}
 const saved=await fetch(`${env.SUPABASE_URL}/rest/v1/coach_analyses`,{method:"POST",headers:{...headers,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({user_id:user.id,period_start:startDate,period_end:end,analysis_type:"weekly",summary:answer,details:{activity_count:safeActivities.length,health_records:health.length,notes:notes.length,shift_events:shifts.length,training_schedule:trainingSchedule,openai_usage:openaiUsage,plan_snapshot:{captured_at:new Date().toISOString(),calendar_signature:calendarSignature,activity_ids:activitySnapshot}},model:result.model||env.OPENAI_MODEL||"gpt-6-luna"})});
 if(!saved.ok){const detail=(await saved.text()).slice(0,500);return json({error:"analysis_save_failed",message:"Analyse erstellt, konnte aber nicht gespeichert werden.",detail,analysis:answer,period_start:startDate,period_end:end,model:result.model||env.OPENAI_MODEL||"gpt-6.2-sol"},502);}
 const monday=d=>{const x=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()));x.setUTCDate(x.getUTCDate()-((x.getUTCDay()+6)%7));return x;};
 const thisMonday=monday(new Date(end+"T12:00:00Z"));
 const weeks=Array.from({length:12},(_,i)=>{const d=new Date(thisMonday);d.setUTCDate(d.getUTCDate()-(11-i)*7);return {week_start:d.toISOString().slice(0,10),run_km:0,total_hours:0,elevation_m:0,sessions:0};});
 const weekMap=new Map(weeks.map(x=>[x.week_start,x]));
 for(const a of safeActivities){const d=new Date(a.date);if(Number.isNaN(d.getTime()))continue;const key=monday(d).toISOString().slice(0,10),bucket=weekMap.get(key);if(!bucket)continue;bucket.sessions++;bucket.total_hours+=(a.duration_min||0)/60;bucket.elevation_m+=Number(a.elevation_m)||0;if(/run|running|trail_run|treadmill/i.test(String(a.type||"")))bucket.run_km+=Number(a.distance_km)||0;}
 const chartData=weeks.map(x=>({...x,run_km:Number(x.run_km.toFixed(1)),total_hours:Number(x.total_hours.toFixed(1)),elevation_m:Math.round(x.elevation_m)}));
 return json({analysis:answer,training_schedule:trainingSchedule,chart_data:chartData,saved:true,period_start:startDate,period_end:end,model:result.model||env.OPENAI_MODEL||"gpt-6.2-sol",health_data_updated_at:healthDataUpdatedAt,analysis_outdated:false},200);
}


const GOOGLE_CALENDAR_SCOPE="https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/calendar.calendarlist.readonly";
const GOOGLE_REDIRECT_URI="https://dgt6c2rv5m-ai.github.io/UltraCoach/google-oauth-callback.html";
function b64url(bytes){let s="";for(const b of bytes)s+=String.fromCharCode(b);return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");}
function unb64url(value){const s=value.replace(/-/g,"+").replace(/_/g,"/");const raw=atob(s+"=".repeat((4-s.length%4)%4));return Uint8Array.from(raw,c=>c.charCodeAt(0));}
async function googleStateSign(payload,secret){
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const data=b64url(new TextEncoder().encode(JSON.stringify(payload)));
 const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(data));
 return data+"."+b64url(new Uint8Array(sig));
}
async function googleStateVerify(state,secret){ try{const [data,signature,...extra]=String(state||"").split(".");if(!data||!signature||extra.length)return null;
  const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);
  if(!await crypto.subtle.verify("HMAC",key,unb64url(signature),new TextEncoder().encode(data)))return null;
  const payload=JSON.parse(new TextDecoder().decode(unb64url(data)));return payload.exp>Date.now()?payload:null;
 }catch{return null;}
}
async function encryptGoogleToken(token,secret){
 const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]);
 const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(token));
 return {encrypted_refresh_token:b64url(new Uint8Array(encrypted)),encryption_iv:b64url(iv)};
}
async function googleCalendarConnect(user,env){
 if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_OAUTH_SECRET)return json({error:"google_oauth_not_configured",message:"Google OAuth-Client-ID oder GOOGLE_OAUTH_SECRET fehlt in Cloudflare."},503);
 const state=await googleStateSign({sub:user.id,exp:Date.now()+10*60*1000,nonce:b64url(crypto.getRandomValues(new Uint8Array(18)))},env.GOOGLE_OAUTH_SECRET);
 const params=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:GOOGLE_REDIRECT_URI,response_type:"code",scope:GOOGLE_CALENDAR_SCOPE,access_type:"offline",include_granted_scopes:"true",prompt:"consent",state});
 return json({authorization_url:"https://accounts.google.com/o/oauth2/v2/auth?"+params.toString(),redirect_uri:GOOGLE_REDIRECT_URI,scope:GOOGLE_CALENDAR_SCOPE});
}
async function googleCalendarCallback(user,token,env,request){
 if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET||!env.GOOGLE_OAUTH_SECRET)return json({error:"google_oauth_not_configured"},503);
 let body={};try{body=await request.json();}catch{return json({error:"invalid_json"},400);}
 const state=await googleStateVerify(body.state,env.GOOGLE_OAUTH_SECRET);
 if(!state||state.sub!==user.id)return json({error:"google_oauth_state_invalid",message:"Die Google-Anmeldung ist abgelaufen oder gehört nicht zu diesem UltraCoach-Konto. Bitte erneut verbinden."},400);
 if(typeof body.code!=="string"||body.code.length>4096)return json({error:"google_oauth_code_missing"},400);
 const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code:body.code,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,redirect_uri:GOOGLE_REDIRECT_URI,grant_type:"authorization_code"})});
 const tokenData=await tokenResponse.json();
 if(!tokenResponse.ok)return json({error:"google_token_exchange_failed",status:tokenResponse.status,detail:tokenData.error_description||tokenData.error||"Google token exchange failed"},502);
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 let refreshToken=tokenData.refresh_token,old=null;
 if(!refreshToken){
  const existing=await fetch(env.SUPABASE_URL+"/rest/v1/google_calendar_connections?select=encrypted_refresh_token,encryption_iv&user_id=eq."+user.id,{headers});
  if(!existing.ok)return json({error:"google_connection_read_failed",status:existing.status},502);
  old=(await existing.json())?.[0]||null;
  if(!old)return json({error:"google_refresh_token_missing",message:"Google hat keinen dauerhaften Zugriffstoken zurückgegeben. Bitte erneut verbinden und den Zustimmungsdialog bestätigen."},502);
 }
 const encrypted=refreshToken?await encryptGoogleToken(refreshToken,env.GOOGLE_OAUTH_SECRET):old;
 const now=new Date().toISOString();
 const row={user_id:user.id,encrypted_refresh_token:encrypted.encrypted_refresh_token,encryption_iv:encrypted.encryption_iv,granted_scope:tokenData.scope||GOOGLE_CALENDAR_SCOPE,connected_at:now,updated_at:now};
 const saved=await fetch(env.SUPABASE_URL+"/rest/v1/google_calendar_connections?on_conflict=user_id",{method:"POST",headers:{...headers,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(row)});
 if(!saved.ok){const detail=await saved.text();return json({error:"google_connection_save_failed",status:saved.status,detail:detail.slice(0,400)},502);}
 return json({connected:true,scope:row.granted_scope,connected_at:now});
}
async function googleCalendarStatus(user,token,env){
 const r=await fetch(env.SUPABASE_URL+"/rest/v1/google_calendar_connections?select=connected_at,granted_scope&user_id=eq."+user.id,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token}});
 if(!r.ok)return json({error:"google_status_read_failed",status:r.status},502);
 const row=(await r.json())?.[0];return json({connected:!!row,connected_at:row?.connected_at||null,scope:row?.granted_scope||null});
}


async function decryptGoogleToken(row,secret){
 const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);
 const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64url(row.encryption_iv)},key,unb64url(row.encrypted_refresh_token));
 return new TextDecoder().decode(plain);
}
async function getGoogleAccessToken(user,token,env){
 if(!env.GOOGLE_OAUTH_SECRET||!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET)throw new Error("google_oauth_not_configured");
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const r=await fetch(env.SUPABASE_URL+"/rest/v1/google_calendar_connections?select=encrypted_refresh_token,encryption_iv,granted_scope&user_id=eq."+user.id,{headers});
 if(!r.ok)throw new Error("google_connection_read_failed");
 const row=(await r.json())?.[0];if(!row)throw new Error("google_not_connected");
 let refresh;try{refresh=await decryptGoogleToken(row,env.GOOGLE_OAUTH_SECRET);}catch{throw new Error("google_token_decryption_failed");}
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET,refresh_token:refresh,grant_type:"refresh_token"})});
 const data=await response.json();if(!response.ok)throw new Error("google_token_refresh_failed_"+(data.error||response.status));
 return {accessToken:data.access_token,scope:row.granted_scope||""};
}
async function googleApi(accessToken,path,options={}){
 const response=await fetch("https://www.googleapis.com/calendar/v3"+path,{...options,headers:{Authorization:"Bearer "+accessToken,Accept:"application/json",...(options.headers||{})}});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const err=new Error("google_calendar_api_"+response.status);err.status=response.status;err.detail=data.error?.message||data.error_description||"";throw err;}
 return data;
}
async function googleCalendarList(user,token,env){
 try{
  const auth=await getGoogleAccessToken(user,token,env);
  const data=await googleApi(auth.accessToken,"/users/me/calendarList?maxResults=250");
  const calendars=(data.items||[]).map(c=>({id:c.id,summary:c.summary,primary:!!c.primary,accessRole:c.accessRole}));
  const shifts=calendars.filter(c=>c.summary==="Dienste / Urlaub");
  const training=calendars.filter(c=>c.summary==="Training");
  return json({connected:true,calendars:calendars.map(c=>({summary:c.summary,primary:c.primary,accessRole:c.accessRole})),targets:{shifts:shifts.length===1?{summary:shifts[0].summary,accessRole:shifts[0].accessRole}:null,training:training.length===1?{summary:training[0].summary,accessRole:training[0].accessRole}:null},ready:shifts.length===1&&training.length===1&&["owner","writer"].includes(training[0].accessRole)});
 }catch(e){return json({error:e.message||"google_calendar_list_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502);}
}
async function resolveGoogleCalendars(accessToken){
 const data=await googleApi(accessToken,"/users/me/calendarList?maxResults=250");
 const items=data.items||[];
 const find=name=>items.filter(c=>String(c.summary||"").trim().toLocaleLowerCase("de-DE")===name.toLocaleLowerCase("de-DE"));
 const shifts=find("Dienste / Urlaub"),training=find("Training");
 if(shifts.length!==1)return {error:shifts.length?"calendar_name_ambiguous_shifts":"calendar_shifts_not_found"};
 if(training.length!==1)return {error:training.length?"calendar_name_ambiguous_training":"calendar_training_not_found"};
 if(!["owner","writer"].includes(training[0].accessRole))return {error:"calendar_training_read_only"};
 return {shifts:shifts[0],training:training[0]};
}
async function googleCalendarShifts(user,token,env,url){
 const from=url.searchParams.get("from")||"",to=url.searchParams.get("to")||"";
 const valid=s=>/^\d{4}-\d{2}-\d{2}T/.test(s)&&!Number.isNaN(Date.parse(s));
 if(!valid(from)||!valid(to)||Date.parse(from)>=Date.parse(to)||Date.parse(to)-Date.parse(from)>90*86400000)return json({error:"invalid_date_range"},400);
 try{
  const auth=await getGoogleAccessToken(user,token,env),cal=await resolveGoogleCalendars(auth.accessToken);
  if(cal.error)return json({error:cal.error},409);
  const q=new URLSearchParams({timeMin:new Date(from).toISOString(),timeMax:new Date(to).toISOString(),singleEvents:"true",orderBy:"startTime",maxResults:"250"});
  const data=await googleApi(auth.accessToken,"/calendars/"+encodeURIComponent(cal.shifts.id)+"/events?"+q.toString());
  const events=(data.items||[]).filter(e=>e.status!=="cancelled").map(e=>{const allDay=!!e.start?.date;let endInclusive=e.end?.date||null;if(allDay&&endInclusive){const d=new Date(endInclusive+"T00:00:00Z");d.setUTCDate(d.getUTCDate()-1);endInclusive=d.toISOString().slice(0,10);}return {id:e.id,title:e.summary||"Dienst",start:e.start?.dateTime||e.start?.date||null,end:e.end?.dateTime||e.end?.date||null,end_inclusive:allDay?endInclusive:null,all_day:allDay};});
  return json({calendar:"Dienste / Urlaub",events,nextPageToken:data.nextPageToken||null});
 }catch(e){return json({error:e.message||"google_shifts_read_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502);}
}
async function googleTrainingEvent(user,token,env,request){
 let body={};try{body=await request.json();}catch{return json({error:"invalid_json"},400);}
 const title=String(body.title||"").trim(),start=String(body.start||""),end=String(body.end||""),key=String(body.idempotencyKey||"");
 if(!title||title.length>160||!/^\d{4}-\d{2}-\d{2}T/.test(start)||!/^\d{4}-\d{2}-\d{2}T/.test(end)||!Number.isFinite(Date.parse(start))||!Number.isFinite(Date.parse(end))||Date.parse(start)>=Date.parse(end)||! /^[A-Za-z0-9._:-]{8,100}$/.test(key))return json({error:"invalid_training_event"},400);
 try{
  const auth=await getGoogleAccessToken(user,token,env),cal=await resolveGoogleCalendars(auth.accessToken);
  if(cal.error)return json({error:cal.error},409);
  const conflictQuery=new URLSearchParams({timeMin:new Date(start).toISOString(),timeMax:new Date(end).toISOString(),singleEvents:"true",maxResults:"100"});
  const busy=await googleApi(auth.accessToken,"/calendars/"+encodeURIComponent(cal.shifts.id)+"/events?"+conflictQuery.toString());
  const berlinDate=value=>new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(value));
  const trainingFirst=berlinDate(start),trainingLast=berlinDate(new Date(Date.parse(end)-1));
  const conflicts=(busy.items||[]).filter(e=>e.status!=="cancelled").filter(e=>{
   if(e.start?.date&&e.end?.date)return e.start.date<=trainingLast&&e.end.date>trainingFirst;
   const busyStart=Date.parse(e.start?.dateTime||""),busyEnd=Date.parse(e.end?.dateTime||"");
   return Number.isFinite(busyStart)&&Number.isFinite(busyEnd)&&busyStart<Date.parse(end)&&busyEnd>Date.parse(start);
  });
  if(conflicts.length)return json({error:"training_conflicts_with_shift",conflicts:conflicts.map(e=>({title:e.summary||"Dienst",start:e.start?.dateTime||e.start?.date,end:e.end?.dateTime||e.end?.date}))},409);
  const q=new URLSearchParams({privateExtendedProperty:"ultracoach_id="+key,maxResults:"10"});
  const existing=await googleApi(auth.accessToken,"/calendars/"+encodeURIComponent(cal.training.id)+"/events?"+q.toString());
  const event={summary:title,description:String(body.description||"").slice(0,4000),start:{dateTime:new Date(start).toISOString()},end:{dateTime:new Date(end).toISOString()},extendedProperties:{private:{ultracoach_id:key}}};
  let saved;
  if(existing.items?.length){
   saved=await googleApi(auth.accessToken,"/calendars/"+encodeURIComponent(cal.training.id)+"/events/"+encodeURIComponent(existing.items[0].id),{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify(event)});
  }else{
   saved=await googleApi(auth.accessToken,"/calendars/"+encodeURIComponent(cal.training.id)+"/events",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(event)});
  }
  return json({saved:true,updated:!!existing.items?.length,calendar:"Training",event:{id:saved.id,summary:saved.summary,start:saved.start?.dateTime,end:saved.end?.dateTime,htmlLink:saved.htmlLink}});
 }catch(e){return json({error:e.message||"google_training_event_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502);}
}

// Strava OAuth: keep the deployed API routes in sync with this source.
const STRAVA_CLIENT_ID="311588";
const STRAVA_REDIRECT_URI="https://dgt6c2rv5m-ai.github.io/UltraCoach/strava-oauth-callback.html";
const STRAVA_SCOPE="read,activity:read_all,activity:write";
async function stravaSignState(payload,secret){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);const data=b64url(new TextEncoder().encode(JSON.stringify(payload)));const sig=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(data));return data+"."+b64url(new Uint8Array(sig));}
async function stravaVerifyState(state,secret){try{const [data,signature,...extra]=String(state||"").split(".");if(!data||!signature||extra.length)return null;const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["verify"]);if(!await crypto.subtle.verify("HMAC",key,unb64url(signature),new TextEncoder().encode(data)))return null;const payload=JSON.parse(new TextDecoder().decode(unb64url(data)));return payload.exp>Date.now()?payload:null;}catch{return null;}}
async function stravaConnect(user,env){if(!env.STRAVA_CLIENT_SECRET||!env.STRAVA_OAUTH_SECRET)return json({error:"strava_oauth_not_configured",message:"STRAVA_CLIENT_SECRET oder STRAVA_OAUTH_SECRET fehlt in Cloudflare."},503);const state=await stravaSignState({sub:user.id,exp:Date.now()+10*60*1000,nonce:b64url(crypto.getRandomValues(new Uint8Array(18)))},env.STRAVA_OAUTH_SECRET);const params=new URLSearchParams({client_id:STRAVA_CLIENT_ID,redirect_uri:STRAVA_REDIRECT_URI,response_type:"code",approval_prompt:"auto",scope:STRAVA_SCOPE,state});return json({authorization_url:"https://www.strava.com/oauth/authorize?"+params.toString(),redirect_uri:STRAVA_REDIRECT_URI,scope:STRAVA_SCOPE});}
async function stravaCallback(user,token,env,request){if(!env.STRAVA_CLIENT_SECRET||!env.STRAVA_OAUTH_SECRET)return json({error:"strava_oauth_not_configured"},503);let body={};try{body=await request.json();}catch{return json({error:"invalid_json"},400);}const state=await stravaVerifyState(body.state,env.STRAVA_OAUTH_SECRET);if(!state||state.sub!==user.id)return json({error:"strava_oauth_state_invalid",message:"Die Strava-Anmeldung ist abgelaufen oder gehört nicht zu diesem UltraCoach-Konto. Bitte erneut verbinden."},400);if(typeof body.code!=="string"||body.code.length>4096)return json({error:"strava_oauth_code_missing"},400);const response=await fetch("https://www.strava.com/oauth/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:STRAVA_CLIENT_ID,client_secret:env.STRAVA_CLIENT_SECRET,code:body.code,grant_type:"authorization_code"})});const data=await response.json().catch(()=>({}));if(!response.ok||!data.refresh_token)return json({error:"strava_token_exchange_failed",status:response.status,detail:data.message||data.errors?.[0]?.message||"Strava token exchange failed"},502);const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(env.STRAVA_OAUTH_SECRET));const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]);const iv=crypto.getRandomValues(new Uint8Array(12)),encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(data.refresh_token));const now=new Date().toISOString(),row={user_id:user.id,encrypted_refresh_token:b64url(new Uint8Array(encrypted)),encryption_iv:b64url(iv),granted_scope:data.scope||STRAVA_SCOPE,athlete_id:data.athlete?.id||null,connected_at:now,updated_at:now};const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"};const saved=await fetch(env.SUPABASE_URL+"/rest/v1/strava_connections?on_conflict=user_id",{method:"POST",headers,body:JSON.stringify(row)});if(!saved.ok){const detail=await saved.text();return json({error:"strava_connection_save_failed",status:saved.status,detail:detail.slice(0,400)},502);}return json({connected:true,athlete_id:row.athlete_id,scope:row.granted_scope,connected_at:now});}
async function stravaStatus(user,token,env){const r=await fetch(env.SUPABASE_URL+"/rest/v1/strava_connections?select=connected_at,granted_scope,athlete_id&user_id=eq."+user.id,{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token}});if(!r.ok)return json({error:"strava_status_read_failed",status:r.status},502);const row=(await r.json())?.[0];return json({connected:!!row,connected_at:row?.connected_at||null,scope:row?.granted_scope||null,athlete_id:row?.athlete_id||null});}


async function decryptStravaToken(row,secret){
 const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret));
 const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);
 return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64url(row.encryption_iv)},key,unb64url(row.encrypted_refresh_token)));
}
async function encryptStravaToken(value,secret){
 const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(secret)),key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]),iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(value));
 return {encrypted_refresh_token:b64url(new Uint8Array(encrypted)),encryption_iv:b64url(iv)};
}
async function getStravaAccessToken(user,token,env){
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const r=await fetch(env.SUPABASE_URL+"/rest/v1/strava_connections?select=encrypted_refresh_token,encryption_iv,connected_at,granted_scope&user_id=eq."+user.id,{headers});
 if(!r.ok)throw new Error("strava_connection_read_failed");
 const row=(await r.json())?.[0];if(!row)throw new Error("strava_not_connected");
 const scope=String(row.granted_scope||"").replace(/,/g," ");
 if(!scope.includes("activity:read")||!scope.includes("activity:write"))throw new Error("strava_scope_missing");
 const refresh=await decryptStravaToken(row,env.STRAVA_OAUTH_SECRET);
 const response=await fetch("https://www.strava.com/oauth/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:STRAVA_CLIENT_ID,client_secret:env.STRAVA_CLIENT_SECRET,refresh_token:refresh,grant_type:"refresh_token"})});
 const data=await response.json().catch(()=>({}));if(!response.ok||!data.access_token||!data.refresh_token)throw new Error("strava_token_refresh_failed_"+(data.message||response.status));
 const encrypted=await encryptStravaToken(data.refresh_token,env.STRAVA_OAUTH_SECRET);
 const saved=await fetch(env.SUPABASE_URL+"/rest/v1/strava_connections?user_id=eq."+user.id,{method:"PATCH",headers:{...headers,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({...encrypted,updated_at:new Date().toISOString(),granted_scope:data.scope||row.granted_scope})});
 if(!saved.ok)throw new Error("strava_token_rotation_save_failed");
 return {accessToken:data.access_token,connectedAt:row.connected_at};
}
async function stravaApi(accessToken,path,options={}){
 const r=await fetch("https://www.strava.com/api/v3"+path,{...options,headers:{Authorization:"Bearer "+accessToken,Accept:"application/json",...(options.headers||{})}});
 const data=await r.json().catch(()=>({}));if(!r.ok){const e=new Error("strava_api_"+r.status);e.status=r.status;e.detail=data.message||data.errors?.[0]?.message||"";throw e;}return data;
}
function stravaTypeMatches(g,s){
 g=String(g||"").toLowerCase();s=String(s||"").toLowerCase();
 if(g==="running")return s==="run";
 if(g==="cycling")return ["ride","virtualride","mountainbikeride","gravelride","ebikeride"].includes(s);
 if(g==="strength_training")return ["weighttraining","workout","crossfit"].includes(s);
 return false;
}
function matchStravaToGarmin(a,rows){
 const t=Date.parse(a.start_date||"");if(!Number.isFinite(t))return null;const matches=[];
 for(const g of rows){
  if(!stravaTypeMatches(g.activity_type,a.type))continue;
  const delta=Math.abs(Date.parse(g.started_at)-t);if(!Number.isFinite(delta)||delta>15*60000)continue;
  const gd=Number(g.distance_m)||0,sd=Number(a.distance)||0,gt=Number(g.duration_seconds)||0,st=Number(a.elapsed_time)||0;
  if(gd&&sd&&Math.abs(gd-sd)/Math.max(gd,sd)>.22)continue;
  if(gt&&st&&Math.abs(gt-st)>Math.max(900,gt*.25))continue;
  matches.push({g,score:delta/1000+(gd&&sd?Math.abs(gd-sd)/100:0)});
 }
 matches.sort((x,y)=>x.score-y.score);
 if(!matches.length||(matches.length>1&&matches[1].score-matches[0].score<1))return null;
 return matches[0].g;
}
function findCommute(a,events){
 const type=String(a.type||"").toLowerCase(),dist=Number(a.distance)||0,run=type==="run",ride=["ride","virtualride","mountainbikeride","gravelride","ebikeride"].includes(type);
 if((!run&&!ride)||(run&&(dist<7500||dist>16000))||(ride&&(dist<7000||dist>18000)))return null;
 const start=Date.parse(a.start_date),duration=Number(a.elapsed_time)||Number(a.moving_time)||0;if(!Number.isFinite(start)||duration<300)return null;
 const end=start+duration*1000,candidates=[];
 for(const e of events){if(!e.start?.dateTime||!e.end?.dateTime)continue;const ss=Date.parse(e.start.dateTime),se=Date.parse(e.end.dateTime);if(!Number.isFinite(ss)||!Number.isFinite(se)||se<=ss)continue;
  const before=ss-end,after=start-se;
  if(before>=-2700000&&before<=9000000)candidates.push({dir:"to",delta:Math.max(0,before)});
  if(after>=-2700000&&after<=9000000)candidates.push({dir:"from",delta:Math.max(0,after)});
 }
 candidates.sort((x,y)=>x.delta-y.delta);
 if(!candidates.length||(candidates.length>1&&candidates[0].dir!==candidates[1].dir&&candidates[1].delta-candidates[0].delta<1200000))return null;
 return {name:(run?"Lauf":"Rad")+(candidates[0].dir==="to"?" zur Arbeit":" von der Arbeit"),commute:true};
}
function strengthDetail(sets,notes){
 const groups=new Map();for(const s of sets){const k=Number(s.exercise_order)||1;if(!groups.has(k))groups.set(k,{name:s.exercise_name,sets:[]});groups.get(k).sets.push(s);}
 const lines=["[UltraCoach Krafttraining]"];
 for(const g of [...groups.values()]){g.sets.sort((a,b)=>a.set_number-b.set_number);lines.push(g.name+": "+g.sets.map(s=>(s.weight_kg==null?"ohne Gewichtsangabe":String(s.weight_kg).replace(".",",")+" kg")+" × "+s.repetitions).join(" · "));}
 if(notes)lines.push("Notiz: "+String(notes).slice(0,500));lines.push("[/UltraCoach Krafttraining]");return lines.join("\n");
}

async function stravaActivityTrack(user,token,env,url){
 const started=Date.parse(url.searchParams.get("started_at")||""),distance=Number(url.searchParams.get("distance_m")||0),type=String(url.searchParams.get("activity_type")||"").toLowerCase();
 if(!Number.isFinite(started)||!distance||!["running","cycling"].includes(type))return json({error:"invalid_activity_reference"},400);
 const auth=await getStravaAccessToken(user,token,env),from=Math.floor(started/1000)-15*60,to=Math.floor(started/1000)+15*60;
 const candidates=await stravaApi(auth.accessToken,"/athlete/activities?"+new URLSearchParams({after:String(from),before:String(to),per_page:"50"}));
 if(!Array.isArray(candidates))throw new Error("strava_activity_list_invalid");
 const wanted=type==="running"?"run":"ride";
 const matches=candidates.filter(x=>String(x.type||"").toLowerCase()===wanted&&Math.abs(Number(x.distance||0)-distance)/Math.max(distance,1)<=.25);
 matches.sort((x,y)=>Math.abs(Date.parse(x.start_date)-started)-Math.abs(Date.parse(y.start_date)-started));
 if(!matches.length)return json({available:false,reason:"no_matching_strava_activity"});
 if(matches.length>1&&Math.abs(Date.parse(matches[0].start_date)-started)===Math.abs(Date.parse(matches[1].start_date)-started))return json({available:false,reason:"ambiguous_strava_match"});
 const streams=await stravaApi(auth.accessToken,"/activities/"+matches[0].id+"/streams?"+new URLSearchParams({keys:"latlng,distance,altitude",key_by_type:"true",resolution:"medium"}));
 const latlng=streams?.latlng?.data||streams?.find?.(x=>x.type==="latlng")?.data;
 if(!Array.isArray(latlng)||latlng.length<2)return json({available:false,reason:"gps_track_unavailable"});
 return json({available:true,points:latlng.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])),source:"strava",activity_id:String(matches[0].id)});
}


async function previewStravaStrengthBackfill(user,token,env){
 const auth=await getStravaAccessToken(user,token,env);
 const from=Math.floor(Date.parse("2026-10-01T00:00:00Z")/1000),to=Math.floor(Date.parse("2027-01-01T00:00:00Z")/1000);
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const q=new URLSearchParams({select:"id,activity_type,started_at,duration_seconds,distance_m",user_id:"eq."+user.id,source:"eq.garmin",activity_type:"eq.strength_training",started_at:"gte.2026-10-01T00:00:00Z",and:"(started_at.lt.2027-01-01T00:00:00Z)",order:"started_at.asc",limit:"100"});
 const ar=await fetch(env.SUPABASE_URL+"/rest/v1/activities?"+q,{headers});if(!ar.ok)throw new Error("garmin_strength_read_failed_"+ar.status);
 const garmin=await ar.json();
 const wr=await fetch(env.SUPABASE_URL+"/rest/v1/strength_workouts?select=id,activity_id&user_id=eq."+user.id,{headers});if(!wr.ok)throw new Error("strength_workout_read_failed_"+wr.status);
 const existing=new Set((await wr.json()).map(x=>x.activity_id));
 const missing=garmin.filter(x=>!existing.has(x.id));
 const all=[];for(let page=1;page<=4;page++){const batch=await stravaApi(auth.accessToken,"/athlete/activities?"+new URLSearchParams({after:String(from),before:String(to),page:String(page),per_page:"200"}));if(!Array.isArray(batch))throw new Error("strava_activity_list_invalid");all.push(...batch);if(batch.length<200)break;}
 const candidates=all.filter(a=>["weighttraining","workout","crossfit"].includes(String(a.type||"").toLowerCase()));
 const results=[];
 for(const g of missing){
  const matches=candidates.map(a=>({a,delta:Math.abs(Date.parse(a.start_date||"")-Date.parse(g.started_at))})).filter(x=>Number.isFinite(x.delta)&&x.delta<=15*60000&&(!g.duration_seconds||!x.a.elapsed_time||Math.abs(Number(g.duration_seconds)-Number(x.a.elapsed_time))<=Math.max(900,Number(g.duration_seconds)*.25))).sort((a,b)=>a.delta-b.delta);
  if(!matches.length){results.push({garmin_activity_id:g.id,started_at:g.started_at,matched:false});continue;}
  if(matches.length>1&&matches[0].delta===matches[1].delta){results.push({garmin_activity_id:g.id,started_at:g.started_at,matched:false,reason:"ambiguous_match"});continue;}
  const a=matches[0].a;
  try{const detail=await stravaApi(auth.accessToken,"/activities/"+a.id);results.push({garmin_activity_id:g.id,started_at:g.started_at,matched:true,strava_activity_id:String(a.id),strava_name:a.name||detail.name||"Krafttraining",strava_type:a.type,strava_started_at:a.start_date,description:String(detail.description||"").slice(0,2000),detail_name:detail.name||null});}
  catch(e){results.push({garmin_activity_id:g.id,started_at:g.started_at,matched:true,strava_activity_id:String(a.id),strava_name:a.name||"Krafttraining",detail_error:e.message||"detail_fetch_failed"});}
 }
 return {period:"01.10.2026–31.12.2026",garmin_missing:missing.length,strava_strength_activities:candidates.length,matched:results.filter(x=>x.matched).length,unmatched:results.filter(x=>!x.matched).length,results};
}


function parseUltraCoachStrengthBlock(description){
 const text=String(description||""),start=text.indexOf("[UltraCoach Krafttraining]"),end=text.indexOf("[/UltraCoach Krafttraining]");
 if(start<0||end<=start)return [];
 const block=text.slice(start+"[UltraCoach Krafttraining]".length,end).trim(),sets=[];
 let exerciseOrder=0;
 for(const line of block.split(/\\r?\\n/)){
  const m=line.match(/^\\s*(.+?):\\s*(.*?)\\s*$/);if(!m||/^notiz$/i.test(m[1].trim()))continue;
  const exercise=m[1].trim();if(!exercise)continue;
  const parsed=[];
  for(const entry of m[2].split(/\\s*·\\s*/)){
   const x=entry.match(/^\\s*(Körpergewicht|ohne Gewichtsangabe|(?:\\d+(?:[.,]\\d+)?)\\s*kg)\\s*×\\s*(\\d+)\\s*$/i);
   if(!x){parsed.length=0;break;}
   const noWeight=/^(?:körpergewicht|ohne gewichtsangabe)$/i.test(x[1].trim()),weight=noWeight?null:Number(x[1].replace(/kg/i,"").trim().replace(",","."));
   const repetitions=Number(x[2]);if(!Number.isInteger(repetitions)||repetitions<=0||(!noWeight&&(!Number.isFinite(weight)||weight<0))){parsed.length=0;break;}
   parsed.push({weight_kg:weight,repetitions});
  }
  if(parsed.length){exerciseOrder++;for(let i=0;i<parsed.length;i++)sets.push({exercise_name:exercise,exercise_order:exerciseOrder,set_number:i+1,...parsed[i]});}
 }
 return sets;
}
async function importStravaStrengthBackfill(user,token,env){
 const auth=await getStravaAccessToken(user,token,env),headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const from=Math.floor(Date.parse("2026-12-22T23:00:00Z")/1000),to=Math.floor(Date.parse("2026-12-24T23:00:00Z")/1000);
 const q=new URLSearchParams({select:"id,activity_type,started_at,duration_seconds,distance_m",user_id:"eq."+user.id,source:"eq.garmin",activity_type:"eq.strength_training",started_at:"gte.2026-12-22T23:00:00Z",and:"(started_at.lt.2026-12-24T23:00:00Z)",order:"started_at.asc",limit:"50"});
 const ar=await fetch(env.SUPABASE_URL+"/rest/v1/activities?"+q,{headers});if(!ar.ok)throw new Error("garmin_strength_read_failed_"+ar.status);
 const garmin=(await ar.json()).filter(g=>["2026-12-23","2026-12-24"].includes(new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin"}).format(new Date(g.started_at))));
 const wr=await fetch(env.SUPABASE_URL+"/rest/v1/strength_workouts?select=id,activity_id,notes&user_id=eq."+user.id,{headers});if(!wr.ok)throw new Error("strength_workout_read_failed_"+wr.status);
 const workouts=await wr.json(),byActivity=new Map(workouts.map(w=>[w.activity_id,w]));
 const ids=workouts.map(w=>w.id);let existingSets=[];
 if(ids.length){const sr=await fetch(env.SUPABASE_URL+"/rest/v1/strength_sets?select=workout_id,id&user_id=eq."+user.id+"&workout_id=in."+encodeURIComponent("("+ids.join(",")+")"),{headers});if(!sr.ok)throw new Error("strength_sets_read_failed_"+sr.status);existingSets=await sr.json();}
 const hasSets=new Set(existingSets.map(x=>x.workout_id));
 const all=[];for(let page=1;page<=3;page++){const batch=await stravaApi(auth.accessToken,"/athlete/activities?"+new URLSearchParams({after:String(from),before:String(to),page:String(page),per_page:"100"}));if(!Array.isArray(batch))throw new Error("strava_activity_list_invalid");all.push(...batch);if(batch.length<100)break;}
 const candidates=all.filter(a=>["weighttraining","workout","crossfit"].includes(String(a.type||"").toLowerCase()));
 const results=[];let totalSets=0,totalExercises=0;
 for(const g of garmin){
  const localDate=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Berlin"}).format(new Date(g.started_at)),w=byActivity.get(g.id);
  if(w&&hasSets.has(w.id)){results.push({date:localDate,started_at:g.started_at,status:"already_has_sets",sets:0});continue;}
  const matches=candidates.map(a=>({a,delta:Math.abs(Date.parse(a.start_date||"")-Date.parse(g.started_at))})).filter(x=>Number.isFinite(x.delta)&&x.delta<=15*60000&&(!g.duration_seconds||!x.a.elapsed_time||Math.abs(Number(g.duration_seconds)-Number(x.a.elapsed_time))<=Math.max(900,Number(g.duration_seconds)*.25))).sort((a,b)=>a.delta-b.delta);
  if(!matches.length||(matches.length>1&&matches[0].delta===matches[1].delta)){results.push({date:localDate,started_at:g.started_at,status:matches.length?"ambiguous_match":"no_strava_match",sets:0});continue;}
  const a=matches[0].a;let detail;
  try{detail=await stravaApi(auth.accessToken,"/activities/"+a.id);}catch(e){results.push({date:localDate,started_at:g.started_at,status:"strava_detail_failed",error:e.message,sets:0});continue;}
  const parsed=parseUltraCoachStrengthBlock(detail.description);
  if(!parsed.length){results.push({date:localDate,started_at:g.started_at,status:"no_parseable_marked_details",strava_activity_id:String(a.id),strava_name:a.name||detail.name||"Krafttraining",description_excerpt:String(detail.description||"").slice(0,1200),sets:0});continue;}
  let workoutId=w?.id;
  if(!workoutId){
   const create=await fetch(env.SUPABASE_URL+"/rest/v1/strength_workouts",{method:"POST",headers:{...headers,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({user_id:user.id,activity_id:g.id,notes:"Aus Strava-Krafttrainingsbeschreibung importiert"})});
   if(!create.ok){results.push({date:localDate,status:"workout_create_failed",error:(await create.text()).slice(0,250),sets:0});continue;}
   workoutId=(await create.json())?.[0]?.id;
  }
  const insert=await fetch(env.SUPABASE_URL+"/rest/v1/strength_sets",{method:"POST",headers:{...headers,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify(parsed.map(x=>({...x,user_id:user.id,workout_id:workoutId})))});
  if(!insert.ok){results.push({date:localDate,status:"set_insert_failed",error:(await insert.text()).slice(0,250),sets:0});continue;}
  const saved=await insert.json(),count=Array.isArray(saved)?saved.length:parsed.length,exerciseCount=new Set(parsed.map(x=>x.exercise_order)).size;
  totalSets+=count;totalExercises+=exerciseCount;
  results.push({date:localDate,started_at:g.started_at,status:"imported",strava_activity_id:String(a.id),strava_name:a.name||detail.name||"Krafttraining",exercise_count:exerciseCount,sets:count});
 }
 return {period:"23.–24.12.2026",garmin_sessions:garmin.length,strava_strength_activities:candidates.length,imported_exercises:totalExercises,imported_sets:totalSets,results};
}

async function syncStravaActivities(user,token,env){
 const auth=await getStravaAccessToken(user,token,env),since=Date.parse(auth.connectedAt||"");if(!Number.isFinite(since))throw new Error("strava_connection_date_missing");
 const headers={apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token};
 const q=new URLSearchParams({select:"id,activity_type,started_at,duration_seconds,distance_m",user_id:"eq."+user.id,source:"eq.garmin",started_at:"gte."+new Date(since).toISOString(),order:"started_at.asc",limit:"5000"});
 const ar=await fetch(env.SUPABASE_URL+"/rest/v1/activities?"+q,{headers});if(!ar.ok)throw new Error("garmin_activity_read_failed");const garmin=await ar.json();
 const all=[];for(let page=1;page<=10;page++){const batch=await stravaApi(auth.accessToken,"/athlete/activities?"+new URLSearchParams({page:String(page),per_page:"200"}));if(!Array.isArray(batch))throw new Error("strava_activity_list_invalid");all.push(...batch);const oldest=batch.length?Date.parse(batch[batch.length-1].start_date||""):Infinity;if(batch.length<200||oldest<=since)break;}
 const candidates=all.filter(a=>Date.parse(a.start_date||"")>=since),matched=[];
 for(const a of candidates){const g=matchStravaToGarmin(a,garmin);if(g)matched.push({a,g});}
 let shifts=[],calendarWarning=null;try{const google=await getGoogleAccessToken(user,token,env),cal=await resolveGoogleCalendars(google.accessToken);if(cal.error)calendarWarning=cal.error;else{const p=new URLSearchParams({timeMin:new Date(Math.max(since,Date.now()-30*86400000)).toISOString(),timeMax:new Date(Date.now()+2*86400000).toISOString(),singleEvents:"true",orderBy:"startTime",maxResults:"250"});const data=await googleApi(google.accessToken,"/calendars/"+encodeURIComponent(cal.shifts.id)+"/events?"+p);shifts=data.items||[];}}catch(e){calendarWarning=e.message||"google_calendar_unavailable";}
 const ids=[...new Set(matched.map(x=>x.g.id))];let workouts=[],sets=[];
 if(ids.length){const wr=await fetch(env.SUPABASE_URL+"/rest/v1/strength_workouts?select=id,activity_id,notes&user_id=eq."+user.id+"&activity_id=in."+encodeURIComponent("("+ids.join(",")+")"),{headers});if(!wr.ok)throw new Error("strength_workout_read_failed");workouts=await wr.json();
  if(workouts.length){const sr=await fetch(env.SUPABASE_URL+"/rest/v1/strength_sets?select=workout_id,exercise_name,exercise_order,set_number,weight_kg,repetitions&user_id=eq."+user.id+"&workout_id=in."+encodeURIComponent("("+workouts.map(x=>x.id).join(",")+")")+"&order=exercise_order.asc,set_number.asc",{headers});if(!sr.ok)throw new Error("strength_sets_read_failed");sets=await sr.json();}}
 const byActivity=new Map(workouts.map(w=>[w.activity_id,w])),byWorkout=new Map();for(const s of sets){if(!byWorkout.has(s.workout_id))byWorkout.set(s.workout_id,[]);byWorkout.get(s.workout_id).push(s);}
 let updated=0,commutes=0,strength=0,matchedCount=0;const errors=[];
 for(const item of matched){const a=item.a,g=item.g,payload={};matchedCount++;
  if(g.activity_type==="running"||g.activity_type==="cycling"){const c=findCommute(a,shifts);if(c){if(a.name!==c.name)payload.name=c.name;if(a.commute!==true)payload.commute=true;if(Object.keys(payload).length)commutes++;}}
  if(g.activity_type==="strength_training"){const w=byActivity.get(g.id),detail=w?strengthDetail(byWorkout.get(w.id)||[],w.notes):"";if(detail){const old=String(a.description||""),sm="[UltraCoach Krafttraining]",em="[/UltraCoach Krafttraining]";let next=old;const si=old.indexOf(sm),ei=old.indexOf(em);if(si>=0&&ei>=si)next=(old.slice(0,si).trimEnd()+"\n\n"+detail+"\n"+old.slice(ei+em.length).trimStart()).trim();else next=(old?old.trim()+"\n\n":"")+detail;next=next.slice(0,4000);if(next!==old){payload.description=next;strength++;}}}
  if(Object.keys(payload).length){try{await stravaApi(auth.accessToken,"/activities/"+a.id,{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});updated++;}catch(e){errors.push({activity_id:a.id,error:e.message,status:e.status||null});}}
 }
 return {connected:true,checked:candidates.length,matched:matchedCount,updated,commutes,strength,calendar_warning:calendarWarning,errors,message:updated+" Strava-Aktivitäten aktualisiert; "+commutes+" Pendelaktivitäten, "+strength+" Krafttrainingsbeschreibungen."};
}


const WELLNESS_MCP_URL="https://wellnessproject.ai/api/mcp";
const WELLNESS_REDIRECT_URI="https://dgt6c2rv5m-ai.github.io/UltraCoach/wellness-oauth-callback.html";
const WELLNESS_RESOURCE_METADATA_URL="https://wellnessproject.ai/.well-known/oauth-protected-resource";
async function wellnessSecret(env){const secret=env.GOOGLE_OAUTH_SECRET||env.STRAVA_OAUTH_SECRET;if(!secret)throw new Error("wellness_oauth_secret_missing");return secret;}
async function wellnessEncrypt(value,secret){const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("UltraCoach:WellnessProject:"+secret));const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["encrypt"]);const iv=crypto.getRandomValues(new Uint8Array(12));const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(value));return {ciphertext:b64url(new Uint8Array(encrypted)),iv:b64url(iv)};}
async function wellnessDecrypt(ciphertext,iv,secret){const raw=await crypto.subtle.digest("SHA-256",new TextEncoder().encode("UltraCoach:WellnessProject:"+secret));const key=await crypto.subtle.importKey("raw",raw,{name:"AES-GCM"},false,["decrypt"]);return new TextDecoder().decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64url(iv)},key,unb64url(ciphertext)));}
async function wellnessHash(value){return b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value))));}
async function wellnessReadConnection(user,token,env){const r=await fetch(env.SUPABASE_URL+"/rest/v1/wellness_project_connections?select=*&user_id=eq."+encodeURIComponent(user.id),{headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token}});if(!r.ok)throw new Error("wellness_connection_read_failed_"+r.status);return (await r.json())?.[0]||null;}
async function wellnessSaveConnection(user,token,env,row){const payload={...row,user_id:user.id,updated_at:new Date().toISOString()};const r=await fetch(env.SUPABASE_URL+"/rest/v1/wellness_project_connections?on_conflict=user_id",{method:"POST",headers:{apikey:env.SUPABASE_ANON_KEY,Authorization:"Bearer "+token,"Content-Type":"application/json",Prefer:"resolution=merge-duplicates,return=minimal"},body:JSON.stringify(payload)});if(!r.ok){const detail=await r.text();throw new Error("wellness_connection_save_failed_"+r.status+":"+detail.slice(0,300));}}
async function wellnessDiscover(){const response=await fetch(WELLNESS_MCP_URL,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json, text/event-stream"},body:JSON.stringify({jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"UltraCoach",version:"0.1.0"}}})});const challenge=response.headers.get("WWW-Authenticate")||"";const match=challenge.match(/resource_metadata="([^"]+)"/i);const metadataUrl=match?.[1]||WELLNESS_RESOURCE_METADATA_URL;const resourceResponse=await fetch(metadataUrl,{headers:{Accept:"application/json"}});if(!resourceResponse.ok)throw new Error("wellness_resource_metadata_failed_"+resourceResponse.status);const resource=await resourceResponse.json();if(resource.resource!==WELLNESS_MCP_URL)throw new Error("wellness_resource_metadata_mismatch");const issuer=resource.authorization_servers?.[0];if(!issuer)throw new Error("wellness_authorization_server_missing");const metadataUrlAuth=new URL("/.well-known/oauth-authorization-server",issuer).toString();let authResponse=await fetch(metadataUrlAuth,{headers:{Accept:"application/json"}});if(!authResponse.ok){authResponse=await fetch(new URL("/.well-known/openid-configuration",issuer).toString(),{headers:{Accept:"application/json"}});}if(!authResponse.ok)throw new Error("wellness_oauth_metadata_failed_"+authResponse.status);const authorization=await authResponse.json();if(!authorization.authorization_endpoint||!authorization.token_endpoint||!authorization.registration_endpoint)throw new Error("wellness_oauth_metadata_incomplete");return {resource,authorization};}
async function wellnessConnect(user,token,env){let secret;try{secret=await wellnessSecret(env);}catch(e){return json({error:e.message,message:"Für die sichere OAuth-Verbindung fehlt ein vorhandenes UltraCoach-Verschlüsselungsgeheimnis."},503);}try{const discovered=await wellnessDiscover();const existing=await wellnessReadConnection(user,token,env);let clientId=existing?.client_id||null;if(!clientId){const registration=await fetch(discovered.authorization.registration_endpoint,{method:"POST",headers:{"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({client_name:"UltraCoach",client_uri:"https://dgt6c2rv5m-ai.github.io/UltraCoach/",application_type:"web",redirect_uris:[WELLNESS_REDIRECT_URI],grant_types:["authorization_code","refresh_token"],response_types:["code"],token_endpoint_auth_method:"none"})});const registered=await registration.json().catch(()=>({}));if(!registration.ok||!registered.client_id)throw new Error("wellness_client_registration_failed_"+registration.status+":"+(registered.error_description||registered.error||"No client_id returned"));clientId=registered.client_id;const encSecret=registered.client_secret?await wellnessEncrypt(registered.client_secret,secret):null;await wellnessSaveConnection(user,token,env,{client_id:clientId,encrypted_client_secret:encSecret?.ciphertext||null,client_secret_iv:encSecret?.iv||null,resource_metadata:discovered.resource,authorization_server_metadata:discovered.authorization});}else await wellnessSaveConnection(user,token,env,{resource_metadata:discovered.resource,authorization_server_metadata:discovered.authorization});const verifier=b64url(crypto.getRandomValues(new Uint8Array(32))),challenge=b64url(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));const state=await googleStateSign({sub:user.id,exp:Date.now()+10*60*1000,nonce:b64url(crypto.getRandomValues(new Uint8Array(18)))},secret);const encVerifier=await wellnessEncrypt(verifier,secret);await wellnessSaveConnection(user,token,env,{pending_state_hash:await wellnessHash(state),encrypted_code_verifier:encVerifier.ciphertext,code_verifier_iv:encVerifier.iv,pending_expires_at:new Date(Date.now()+10*60*1000).toISOString()});const params=new URLSearchParams({client_id:clientId,redirect_uri:WELLNESS_REDIRECT_URI,response_type:"code",scope:(discovered.resource.scopes_supported||["mcp"]).join(" "),resource:WELLNESS_MCP_URL,code_challenge:challenge,code_challenge_method:"S256",state});return json({authorization_url:discovered.authorization.authorization_endpoint+"?"+params.toString(),redirect_uri:WELLNESS_REDIRECT_URI,scope:params.get("scope")});}catch(e){return json({error:"wellness_connect_failed",message:e.message||"Wellness Project OAuth konnte nicht vorbereitet werden."},502);}}
async function wellnessCallback(user,token,env,request){let body={};try{body=await request.json();}catch{return json({error:"invalid_json"},400);}if(typeof body.code!=="string"||body.code.length>4096||typeof body.state!=="string")return json({error:"wellness_oauth_code_missing"},400);let secret;try{secret=await wellnessSecret(env);}catch(e){return json({error:e.message},503);}const state=await googleStateVerify(body.state,secret);if(!state||state.sub!==user.id)return json({error:"wellness_oauth_state_invalid",message:"Die Wellness-Project-Anmeldung ist abgelaufen oder gehört nicht zu diesem UltraCoach-Konto. Bitte erneut verbinden."},400);try{const row=await wellnessReadConnection(user,token,env);if(!row?.client_id||row.pending_state_hash!==await wellnessHash(body.state)||!row.pending_expires_at||new Date(row.pending_expires_at).getTime()<Date.now())return json({error:"wellness_oauth_state_expired",message:"Die Anmeldung ist abgelaufen. Bitte erneut verbinden."},400);const verifier=await wellnessDecrypt(row.encrypted_code_verifier,row.code_verifier_iv,secret);const clientSecret=row.encrypted_client_secret&&row.client_secret_iv?await wellnessDecrypt(row.encrypted_client_secret,row.client_secret_iv,secret):null;const auth=row.authorization_server_metadata||{},form=new URLSearchParams({grant_type:"authorization_code",client_id:row.client_id,code:body.code,redirect_uri:WELLNESS_REDIRECT_URI,code_verifier:verifier,resource:WELLNESS_MCP_URL});if(clientSecret)form.set("client_secret",clientSecret);const response=await fetch(auth.token_endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"},body:form});const data=await response.json().catch(()=>({}));if(!response.ok||!data.access_token)throw new Error("wellness_token_exchange_failed_"+response.status+":"+(data.error_description||data.error||"No access token returned"));const access=await wellnessEncrypt(data.access_token,secret),refresh=data.refresh_token?await wellnessEncrypt(data.refresh_token,secret):null;await wellnessSaveConnection(user,token,env,{encrypted_access_token:access.ciphertext,access_token_iv:access.iv,encrypted_refresh_token:refresh?.ciphertext||null,refresh_token_iv:refresh?.iv||null,token_type:data.token_type||"Bearer",granted_scope:data.scope||"mcp",expires_at:data.expires_in?new Date(Date.now()+Number(data.expires_in)*1000).toISOString():null,connected_at:new Date().toISOString(),pending_state_hash:null,encrypted_code_verifier:null,code_verifier_iv:null,pending_expires_at:null});return json({connected:true,scope:data.scope||"mcp"});}catch(e){return json({error:"wellness_callback_failed",message:e.message||"Wellness Project OAuth fehlgeschlagen."},502);}}
async function wellnessStatus(user,token,env){try{const row=await wellnessReadConnection(user,token,env);return json({connected:!!(row?.encrypted_refresh_token||row?.encrypted_access_token),connected_at:row?.connected_at||null,scope:row?.granted_scope||null,expires_at:row?.expires_at||null});}catch(e){return json({error:e.message||"wellness_status_failed"},502);}}


async function wellnessMcpPost(accessToken,payload,sessionId){const headers={"Content-Type":"application/json",Accept:"application/json, text/event-stream",Authorization:"Bearer "+accessToken,"MCP-Protocol-Version":"2025-11-25"};if(sessionId)headers["Mcp-Session-Id"]=sessionId;const response=await fetch(WELLNESS_MCP_URL,{method:"POST",headers,body:JSON.stringify(payload)});if(!response.ok){const detail=(await response.text()).slice(0,500);throw new Error("wellness_mcp_http_"+response.status+":"+detail);}const session=response.headers.get("Mcp-Session-Id")||sessionId||null;const contentType=response.headers.get("Content-Type")||"";if(response.status===202)return {data:null,session};const body=await response.text();let data=null;if(!body.trim())return {data:null,session};if(contentType.includes("text/event-stream")){const events=body.split(/\r?\n/).filter(line=>line.startsWith("data:")).map(line=>line.slice(5).trim()).filter(Boolean);for(const event of events){try{const parsed=JSON.parse(event);if(parsed.result||parsed.error)data=parsed;}catch{}}}else{try{data=JSON.parse(body);}catch{throw new Error("wellness_mcp_invalid_response");}}return {data,session};}
async function wellnessGetAccessToken(user,token,env){const row=await wellnessReadConnection(user,token,env);if(!row?.encrypted_access_token)throw new Error("wellness_not_connected");const secret=await wellnessSecret(env);if(row.expires_at&&new Date(row.expires_at).getTime()>Date.now()+60000)return {accessToken:await wellnessDecrypt(row.encrypted_access_token,row.access_token_iv,secret),row};if(!row.encrypted_refresh_token)throw new Error("wellness_refresh_token_missing");const refresh=await wellnessDecrypt(row.encrypted_refresh_token,row.refresh_token_iv,secret),clientSecret=row.encrypted_client_secret&&row.client_secret_iv?await wellnessDecrypt(row.encrypted_client_secret,row.client_secret_iv,secret):null,auth=row.authorization_server_metadata||{},form=new URLSearchParams({grant_type:"refresh_token",client_id:row.client_id,refresh_token:refresh,resource:WELLNESS_MCP_URL});if(clientSecret)form.set("client_secret",clientSecret);const response=await fetch(auth.token_endpoint,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded",Accept:"application/json"},body:form});const data=await response.json().catch(()=>({}));if(!response.ok||!data.access_token)throw new Error("wellness_token_refresh_failed_"+response.status+":"+(data.error_description||data.error||"No access token returned"));const access=await wellnessEncrypt(data.access_token,secret),newRefresh=data.refresh_token?await wellnessEncrypt(data.refresh_token,secret):null;const update={encrypted_access_token:access.ciphertext,access_token_iv:access.iv,expires_at:data.expires_in?new Date(Date.now()+Number(data.expires_in)*1000).toISOString():null,token_type:data.token_type||"Bearer"};if(newRefresh){update.encrypted_refresh_token=newRefresh.ciphertext;update.refresh_token_iv=newRefresh.iv;}await wellnessSaveConnection(user,token,env,update);return {accessToken:data.access_token,row:{...row,...update}};}
async function wellnessFetchBodyMetrics(user,token,env,startDate,endDate){const {accessToken}=await wellnessGetAccessToken(user,token,env);const init=await wellnessMcpPost(accessToken,{jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-11-25",capabilities:{},clientInfo:{name:"UltraCoach",version:"0.1.0"}}});if(init.data?.error)throw new Error(init.data.error.message||"wellness_mcp_initialize_failed");const sessionId=init.session;await wellnessMcpPost(accessToken,{jsonrpc:"2.0",method:"notifications/initialized",params:{}},sessionId);const call=await wellnessMcpPost(accessToken,{jsonrpc:"2.0",id:2,method:"tools/call",params:{name:"list_body_metrics",arguments:{start_date:startDate,end_date:endDate}}},sessionId);if(call.data?.error)throw new Error(call.data.error.message||"wellness_body_metrics_failed");const result=call.data?.result;if(!result)throw new Error("wellness_body_metrics_empty");if(result.isError)throw new Error((result.content||[]).map(x=>x.text||"").join(" ").slice(0,500)||"wellness_body_metrics_error");const structured=result.structuredContent;if(structured)return typeof structured==="string"?structured:JSON.stringify(structured);return (result.content||[]).filter(x=>x.type==="text").map(x=>x.text||"").join("\n").trim();}

export default {async fetch(request,env){
 const origin=request.headers.get("Origin")||"",headers=cors(origin,env.ALLOWED_ORIGIN||"");
 if(request.method==="OPTIONS")return new Response(null,{status:204,headers});
 const url=new URL(request.url);
 if(url.pathname==="/health")return json({ok:true,service:"ultracoach-worker",version:"0.6.0"},200,headers);
 if(!origin||origin!==(env.ALLOWED_ORIGIN||""))return json({error:"origin_not_allowed"},403,headers);
 const auth=request.headers.get("Authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!token)return json({error:"authentication_required"},401,headers);
 const user=await getUser(token,env);if(!user?.id)return json({error:"invalid_session"},401,headers);
 if(url.pathname==="/api/v1/me"&&request.method==="GET")return json({id:user.id,email:user.email},200,headers);
 if(url.pathname==="/api/v1/wellness/connect"&&request.method==="POST")return withCors(await wellnessConnect(user,token,env),headers);
 if(url.pathname==="/api/v1/wellness/callback"&&request.method==="POST")return withCors(await wellnessCallback(user,token,env,request),headers);
 if(url.pathname==="/api/v1/wellness/status"&&request.method==="GET")return withCors(await wellnessStatus(user,token,env),headers);

 if(url.pathname==="/api/v1/strava/connect"&&request.method==="POST")return withCors(await stravaConnect(user,env),headers);
  if(url.pathname==="/api/v1/strava/callback"&&request.method==="POST")return withCors(await stravaCallback(user,token,env,request),headers);
  if(url.pathname==="/api/v1/strava/status"&&request.method==="GET")return withCors(await stravaStatus(user,token,env),headers);
  if(url.pathname==="/api/v1/strava/track"&&request.method==="GET"){try{return withCors(await stravaActivityTrack(user,token,env,url),headers);}catch(e){return withCors(json({error:e.message||"strava_track_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502),headers);}}
  if(url.pathname==="/api/v1/strava/strength-backfill/preview"&&request.method==="POST"){try{return withCors(json(await previewStravaStrengthBackfill(user,token,env)),headers);}catch(e){return withCors(json({error:e.message||"strava_strength_preview_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502),headers);}}
  if(url.pathname==="/api/v1/strava/strength-backfill/import"&&request.method==="POST"){try{return withCors(json(await importStravaStrengthBackfill(user,token,env)),headers);}catch(e){return withCors(json({error:e.message||"strava_strength_import_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502),headers);}}
  if(url.pathname==="/api/v1/strava/sync"&&request.method==="POST"){try{return withCors(json(await syncStravaActivities(user,token,env)),headers);}catch(e){return withCors(json({error:e.message||"strava_sync_failed",detail:e.detail||"",status:e.status||null},e.status===403?403:502),headers);}}
  if(url.pathname==="/api/v1/google/connect"&&request.method==="POST")return withCors(await googleCalendarConnect(user,env),headers);
 if(url.pathname==="/api/v1/google/callback"&&request.method==="POST")return withCors(await googleCalendarCallback(user,token,env,request),headers);
 if(url.pathname==="/api/v1/google/status"&&request.method==="GET")return withCors(await googleCalendarStatus(user,token,env),headers);
 if(url.pathname==="/api/v1/google/calendars"&&request.method==="GET")return withCors(await googleCalendarList(user,token,env),headers);
 if(url.pathname==="/api/v1/google/shifts"&&request.method==="GET")return withCors(await googleCalendarShifts(user,token,env,url),headers);
 if(url.pathname==="/api/v1/google/training-events"&&request.method==="POST")return withCors(await googleTrainingEvent(user,token,env,request),headers);
 if(url.pathname==="/api/v1/garmin/fit-upload"&&request.method==="POST"){try{return withCors(await uploadGarminFit(user,token,env,request),headers);}catch(e){return withCors(json({error:"fit_upload_failed",detail:String(e.message||e)},500),headers);}}
 if(url.pathname==="/api/v1/garmin/import"&&request.method==="POST")return withCors(await importGarmin(user,token,env,request),headers);
 if(url.pathname==="/api/v1/garmin/sync"&&request.method==="POST")return withCors(await syncRecentGarmin(user,token,env,request),headers);
 if(url.pathname==="/api/v1/garmin/gear/check"&&request.method==="POST"){let bearer;try{bearer=await getGarminToken(env);}catch(e){return withCors(json({error:e.message||"garmin_auth_failed"},502),headers);}const result=await checkGarminRunGear(user,token,env,bearer,[]);if(result.warning)return withCors(json({error:result.warning},502),headers);return withCors(json({checked:result.checked,attempted:result.attempted,missing:result.missing.length,failed_count:result.failed.length,failed:result.failed.slice(0,5),checked_at:new Date().toISOString()},result.failed.length?502:200),headers);}
 if(url.pathname==="/api/v1/garmin/health/import"&&request.method==="POST")return withCors(await importGarminHealth(user,token,env,request),headers);
 if(url.pathname==="/api/v1/garmin/health/sync"&&request.method==="POST")return withCors(await syncRecentGarminHealth(user,token,env,request),headers);
 if(url.pathname==="/api/v1/openai/billing"&&request.method==="GET")return withCors(await loadOpenAIBilling(user,token,env),headers);
 if(url.pathname==="/api/v1/coach/latest"&&request.method==="GET")return withCors(await loadLatestCoachAnalysis(user,token,env),headers);
 if(url.pathname==="/api/v1/coach/plan-status"&&request.method==="GET")return withCors(await coachPlanStatus(user,token,env),headers);
 if(url.pathname==="/api/v1/coach/weekly"&&request.method==="POST")return withCors(await generateCoachAnalysis(user,token,env),headers);
 return json({error:"not_found"},404,headers);
}};