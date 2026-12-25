import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{headers,status});
const fail=(error:string,status=400)=>reply({error},status);
function wav(pcm:Uint8Array){
  const file=new Uint8Array(44+pcm.length),v=new DataView(file.buffer);
  for(const [offset,label] of [[0,"RIFF"],[8,"WAVEfmt "],[36,"data"]] as const)
    file.set(new TextEncoder().encode(label),offset);
  for(const [offset,value] of [[4,36+pcm.length],[16,16],[24,16000],[28,32000],[40,pcm.length]])
    v.setUint32(offset,value,true);
  for(const [offset,value] of [[20,1],[22,1],[32,2],[34,16]]) v.setUint16(offset,value,true);
  file.set(pcm,44);
  return new Blob([file],{type:"audio/wav"});
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{headers});
 if(req.method!=="POST")return fail("POST required",405);
 try{
  const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if(!token)return fail("Sign in first.",401);
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error}=await db.auth.getUser(token);
  if(error||!user?.email_confirmed_at||user.is_anonymous)return fail("Sign in with a verified email.",401);
  // Read the session identifier only after Auth validates the bearer token.
  const session=JSON.parse(atob(token.split(".")[1].replaceAll("-","+").replaceAll("_","/"))).session_id;
  if(!session)return fail("Session required.",401);
  async function access(action:string,fingerprint:string|null=null){
    const {data,error}=await db.rpc("studio_access",{uid:user!.id,action,fingerprint,job:session});
    if(error)throw Error("Access check failed");
    return data;
  }
  const route=new URL(req.url).searchParams.get("action");
  const key=Deno.env.get("GROQ_API_KEY");
  if(route==="account"||route==="font"){
    const hash=new URL(req.url).searchParams.get("hash");
    if(route==="font"&&!/^[a-f0-9]{64}$/.test(hash||""))return fail("Invalid font ID.");
    const info=await access(route,hash);
    return info.error?fail(info.error,403):reply({...info,configured:Boolean(key)});
  }
  if(route!=="transcribe")return fail("Unknown request.");
  if(!key)return fail("The studio owner needs to configure Groq before transcription.",503);
  const size=Number(req.headers.get("content-length"));
  if(!size||size>9600000||size<3200||size%2)return fail("Choose audio up to five minutes long.");
  const pcm=new Uint8Array(await req.arrayBuffer());
  if(pcm.length!==size)return fail("Incomplete audio.");
  const reservation=await access("reserve");
  if(reservation.error)return fail(reservation.error,429);
  const form=new FormData();
  form.append("file",wav(pcm),"track.wav");
  form.append("model","whisper-large-v3");
  form.append("response_format","verbose_json");
  form.append("timestamp_granularities[]","segment");
  const result=await fetch("https://api.groq.com/openai/v1/audio/transcriptions",{method:"POST",headers:{Authorization:"Bearer "+key},body:form,signal:AbortSignal.timeout(90000)});
  if(!result.ok)return fail(result.status===429?"Provider limit reached. Try again later.":"Audio processing failed.",502);
  const {segments}=await result.json();
  const cues=(segments||[]).filter((s:any)=>s.text?.trim()&&s.start>=0&&s.end>s.start).map(({start,end,text}:any)=>({start,end,text:text.trim()}));
  if(!cues.length)return fail("No lyrics detected.",422);
  const done=await access("finish",reservation.ticket);
  if(done.error)return fail(done.error,403);
  return reply({cues});
 }catch{return fail("Studio service unavailable. Please try again.",503)}
});
