import {createClient} from "npm:@supabase/supabase-js@2.121.0";
const headers={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Cache-Control":"no-store"};
const reply=(body:unknown,status=200)=>Response.json(body,{headers,status});
const fail=(error:string,status=400)=>reply({error},status);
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
  const account=await access("account");
  if(account.error)return fail(account.error,403);
  const {data:manager,error:lookupError}=await db.from("studio_invite_managers").select("user_id").eq("user_id",user.id).maybeSingle();
  if(lookupError)return fail("Cannot check invite access.",503);
  const action=new URL(req.url).searchParams.get("action");
  if(action==="role")return reply({manager:!!manager});
  if(!manager||action!=="invite")return fail("Invite manager access required.",403);
  if(Number(req.headers.get("content-length"))>512)return fail("Invalid email.");
  const email=(await req.text()).trim().toLowerCase();
  if(email.length>254||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email))return fail("Enter a valid email.");
  const {data,error:issueError}=await db.auth.admin.generateLink({type:"invite",email});
  if(issueError||!data.properties?.hashed_token||data.properties.verification_type!=="invite"||data.user.email_confirmed_at)
    return fail("Could not create an invite. Check the address. Existing members can sign in.",409);
  return reply({link:"https://watsons-lyric-studio.vercel.app/#invite="+encodeURIComponent(data.properties.hashed_token)});
 }catch{return fail("Team registration is unavailable. Please retry.",503)}
});
