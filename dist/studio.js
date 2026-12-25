"use strict";
(()=>{
const url="https://jzskkyxhcdubiodlxmwb.supabase.co";
const key="sb_publishable_6UJpEz2k0kfTSVMb5S2fAA_-gYJWTcM";
const auth=window.supabase.createClient(url,key).auth;
let owner=null, info=null, signup=false, revision=0;
const faces=new Map();
const dbReady=openDb().then(db=>fontDb=db).catch(()=>null);
const fontId=async data=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),b=>b.toString(16).padStart(2,"0")).join("");
const note=msg=>$("loginNote").textContent=msg;
const show=id=>{if(!$(id).open)$(id).showModal()};
for(const btn of document.querySelectorAll("[data-close]"))btn.onclick=()=>btn.closest("dialog").close();
function openAccount(register=false){
 if(!owner&&signup!==register)$("switchMode").click();
 $("haveInvite").hidden=!!owner||!signup;
 show("member");
}
$("account").onclick=$("homeLogin").onclick=()=>openAccount();
$("homeRegister").onclick=$("joinBeta").onclick=()=>openAccount(true);
const inviteStatus=text=>$("inviteMessage").textContent=text;
function clearInvite(){
 $("inviteURL").value="";
 $("inviteResult").hidden=true;
 inviteStatus("");
}
$("inviteEmail").oninput=clearInvite;
$("member").addEventListener("close",()=>{
 clearInvite();$("inviteEmail").value="";$("password").value="";
});
$("invitePanel").onsubmit=async e=>{
 e.preventDefault();
 const email=$("inviteEmail").value.trim();
 clearInvite();
 $("inviteEmail").disabled=$("issueInvite").disabled=true;
 try{
  const {link}=await service("invite",email,"team");
  if(!$("member").open||email!==$("inviteEmail").value.trim())return;
  $("inviteURL").value=link;
  $("inviteResult").hidden=false;
  inviteStatus("Ready for "+email+". Copy before closing.");
 }catch(err){inviteStatus(err.message)}
 finally{$("inviteEmail").disabled=$("issueInvite").disabled=false}
};
$("copyInvite").onclick=async()=>{
 try{await navigator.clipboard.writeText($("inviteURL").value);inviteStatus("Copied. Share only with "+$("inviteEmail").value+".")}
 catch{$("inviteURL").select();inviteStatus("Press Ctrl+C to copy the selected link.")}
};
let claimedId=null;
const pendingInvite=new URLSearchParams(location.hash.slice(1)).get("invite");
if(pendingInvite)history.replaceState(null,"",location.pathname);
function teamRegister(token){
 $("member").close();
 $("linkLabel").hidden=$("teamLink").hidden=!!token;
 $("teamLink").value=token?"https://watsons-lyric-studio.vercel.app/#invite="+encodeURIComponent(token):"";
 $("acceptNote").textContent="";
 show("acceptTeam");
}
$("haveInvite").onclick=()=>teamRegister();
$("acceptTeam").onclose=()=>{$("teamPassword").value="";$("teamLink").value=""};
$("acceptForm").onsubmit=async e=>{
 e.preventDefault();
 const button=$("acceptButton"),message=$("acceptNote");
 button.disabled=true;
 message.textContent="Checking your invitation…";
 try{
  const password=$("teamPassword").value;
  const session=(await auth.getSession()).data.session;
  if(session&&session.user.id!==claimedId)throw Error("You are already signed in. Open this invite in a private window to register another account.");
  if(!claimedId){
   let link;
   try{link=new URL($("teamLink").value.trim())}catch{}
   const token=link&&new URLSearchParams(link.hash.slice(1)).get("invite");
   if(!token||link.origin!=="https://watsons-lyric-studio.vercel.app")throw Error("Paste the complete team invitation link.");
   const {data,error}=await auth.verifyOtp({token_hash:token,type:"invite"});
   if(error||!data.session)throw Error("This invitation is invalid or expired. Ask the owner for a fresh link.");
   claimedId=data.session.user.id;
   $("teamLink").required=false;
   $("teamLink").hidden=$("linkLabel").hidden=true;
  }
  if((await auth.getSession()).data.session?.user.id!==claimedId)throw Error("Session changed. Please sign in again.");
  const {error}=await auth.updateUser({password});
  if(error)throw error;
  claimedId=null;
  $("acceptTeam").close();
  location.hash="editor";
  status("Welcome to the team. You can now use custom fonts and audio transcription.");
 }catch(err){message.textContent=err.message}
 finally{button.disabled=false}
};
if(pendingInvite)teamRegister(pendingInvite);
$("switchMode").onclick=()=>{
 signup=!signup;
 $("haveInvite").hidden=!signup;
 $("who").textContent=signup?"Team testers can use a private invitation below. Email signup requires a confirmation email.":"Sign in to use custom fonts and audio transcription.";
 $("memberTitle").textContent=$("submitLogin").textContent=signup?"Create account":"Sign in";
 $("switchMode").textContent=signup?"Sign in instead":"Create account";
 $("password").autocomplete=signup?"new-password":"current-password";
 note("");
};
$("login").onsubmit=async e=>{
 e.preventDefault();
 $("submitLogin").disabled=$("switchMode").disabled=true;
 note("Connecting…");
 try{
  const credentials={email:$("email").value.trim(),password:$("password").value};
  const {data,error}=signup?await auth.signUp({...credentials,options:{emailRedirectTo:location.origin+"/"}}):await auth.signInWithPassword(credentials);
  if(error)throw error;
  $("password").value="";
  if(!data.session){
   if(signup)$("switchMode").disabled=false;
   if(signup)$("switchMode").click();
   note("Check your email to confirm your address, then sign in here.");
  }else{note("");$("member").close();location.hash="editor"}
 }catch(err){note(err.message)}
 finally{$("submitLogin").disabled=$("switchMode").disabled=false}
};
$("logout").onclick=async()=>{
 const {error}=await auth.signOut({scope:"local"});
 if(error)note(error.message);
};
async function service(route,body,endpoint="studio"){
 const current=revision;
 const {data:{session}}=await auth.getSession();
 if(!session||session.user.id!==owner||current!==revision)throw Error("Sign in again.");
 const res=await fetch(url+"/functions/v1/"+endpoint+"?action="+route,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+session.access_token},body});
 const data=await res.json();
 if(!res.ok||data.error)throw Error(data.error||"Studio unavailable.");
 if(current!==revision)throw Error("Account changed.");
 return data;
}
function resetFonts(){
 for(const [family,face] of faces){document.fonts.delete(face);faces.delete(family)}
 for(const opt of [...$("font").options])if(opt.value.startsWith("Custom-"))opt.remove();
 if(style.font.startsWith("Custom-"))style.font=base.font;
 updateControls();
}
function displayUsage(result){
 info=result;
 $("usage").textContent=result.used+(result.used===1?" transcript · ":" transcripts · ")+result.fonts.length+" custom fonts · "+Math.max(0,2-result.used)+(result.used===1?" free transcript left":" free transcripts left");
}
async function install(entry,rev){
 if(rev!==revision||!owner||entry.owner!==owner)return;
 const hash=await fontId(entry.data);
 if(!info?.fonts.includes(hash)||entry.family!=="Custom-"+hash||faces.has(entry.family))return;
 const face=await new FontFace(entry.family,entry.data).load();
 if(rev!==revision||faces.has(entry.family))return;
 faces.set(entry.family,face);
 document.fonts.add(face);
 $("font").add(new Option(entry.name,entry.family));
}
async function refresh(session){
 const rev=++revision;
 owner=session?.user.id||null;
 $("homeLogin").textContent=owner?"Account":"Sign in";
 $("homeRegister").hidden=!!owner;
 $("joinBeta").textContent=owner?"Your account →":"Register for access →";
 $("invitePanel").hidden=true;
 $("haveInvite").hidden=!!owner||!signup;
 clearInvite();
 info=null;
 resetFonts();
 $("usage").textContent="";
 $("account").textContent=owner?"Account":"Sign in";
 $("login").hidden=!!owner;
 $("logout").hidden=!owner;
 $("memberTitle").textContent=owner?"Your account":signup?"Create account":"Sign in";
 $("who").textContent=session?.user.email||"Use a verified email to import custom fonts or generate lyrics.";
 note("");
 if(!owner){$("audioDialog").close();return}
 try{
  displayUsage(await service("account"));
  service("role",undefined,"team").then(({manager})=>{
    if(rev===revision)$("invitePanel").hidden=!manager;
  }).catch(()=>{if(rev===revision)note("Unable to check team permissions. Refresh to retry.")});
  if(await dbReady){
   const entries=await dbRequest("readonly",s=>s.getAll());
   for(const entry of entries)await install(entry,rev).catch(()=>{});
   const preferred=storageGet("wlk-style-v1",{}).font;
   if(rev===revision&&faces.has(preferred)){style.font=preferred;updateControls()}
  }
 }catch(e){if(rev===revision){note(e.message);status(e.message)}}
}
auth.onAuthStateChange((event,session)=>{
 if(event==="INITIAL_SESSION"||event==="SIGNED_OUT"||session?.user.id!==owner)setTimeout(()=>refresh(session),0);
});
$("fontFile").closest("label").addEventListener("click",e=>{
 if(!owner){e.preventDefault();show("member")}
});
$("fontFile").onchange=async e=>{
 const file=e.target.files[0],rev=revision;
 e.target.value="";
 if(!owner)return show("member");
 if(!file)return;
 try{
  if(!/\.(otf|ttf)$/i.test(file.name)||file.size>20*1024*1024)throw Error("Choose a TTF or OTF up to 20 MB.");
  const data=await file.arrayBuffer(),hash=await fontId(data);
  await new FontFace("Validate",data).load();
  if(rev!==revision)return;
  displayUsage(await service("font&hash="+hash));
  const entry={family:"Custom-"+hash,name:file.name.slice(0,-4),owner,data};
  await install(entry,rev);
  if(rev!==revision||!faces.has(entry.family))throw Error("Font access denied.");
  remember();style.font=entry.family;style.bold=style.italic=false;changed();
  const saved=await dbReady&&await dbRequest("readwrite",s=>s.put(entry)).then(()=>true,()=>false);
  status("Imported "+entry.name+(saved?" · saved on this device":" · session only"));
 }catch(err){status("Font import failed: "+err.message)}
};
let busy=false;
$("track").onchange=()=>$("audioFile").hidden=$("track").value!=="file";
$("transcribe").onclick=async()=>{
 if(!owner)return show("member");
 if(busy)return;
 pauseProject();
 const sources=$("track");
 while(sources.options.length>2)sources.remove(2);
 sources.options[0].disabled=!ready||!movie.parts.length;
 sources.options[0].textContent="Current video"+(movie.parts.length?" · "+fmt(movie.parts[0].start):"");
 music.forEach((item,i)=>sources.add(new Option("Audio "+(i+1)+" · "+item.name+" · "+fmt(item.parts[0].start),"music-"+i)));
 sources.value=ready&&movie.parts.length?"video":music.length?"music-0":"file";
 $("track").onchange();
 show("audioDialog");
 $("generate").disabled=true;
 $("audioNote").textContent="Checking access…";
 try{
  displayUsage(await service("account"));
  $("generate").disabled=!info.configured;
  $("audioNote").textContent=info.configured?"Up to 5 attempts per day per tester, subject to shared limits.":"Transcription is pending setup. The studio owner needs to add the Groq API key.";
 }catch(e){$("audioNote").textContent=e.message}
};
async function mono(file){
 if(!file)throw Error("Select a file.");
 if(file.size>200*1024*1024)throw Error("For large videos, choose a separate audio file under 200 MB.");
 const decoder=new OfflineAudioContext(1,1,16000);
 const audio=await decoder.decodeAudioData(await file.arrayBuffer()).catch(()=>{throw Error("Could not read audio. Try a separate MP3 or WAV.")});
 if(audio.duration>300||audio.duration<0.1)throw Error("Choose up to five minutes of audio.");
 const samples=new Float32Array(audio.length);
 for(let c=0;c<audio.numberOfChannels;c++){
  const ch=audio.getChannelData(c);
  for(let i=0;i<samples.length;i++)samples[i]+=ch[i]/audio.numberOfChannels;
 }
 return Int16Array.from(samples,v=>Math.round(C.clamp(v,-1,1)*32767));
}
$("audioDialog").oncancel=e=>{if(busy)e.preventDefault()};
$("generate").onclick=async()=>{
 if(busy||!owner||!info?.configured)return;
 const source=$("track").value;
 const track=source.startsWith("music-")?music[Number(source.slice(6))]:null;
 const file=source==="video"?videoFile:track?track.file:$("audioFile").files[0],rev=revision;
 const parts=source==="video"?movie.parts:track?.parts;
 busy=true;
 const controls=$("audioDialog").querySelectorAll("button,input,select");
 controls.forEach(el=>el.disabled=true);
 try{
  $("audioNote").textContent="Preparing audio locally…";
  const pcm=await mono(file);
  if(rev!==revision)return;
  $("audioNote").textContent="Generating timed lyrics…";
  const result=await service("transcribe",pcm);
  if(!result.cues?.length)throw Error("No lyrics detected.");
  const lines=parts?C.projectCues(result.cues,parts):result.cues;
  if(!lines.length)throw Error("No lyrics in the retained sections of this source.");
  await loadSrt(new File([C.toSrt(lines,0)],file.name.replace(/\.[^.]+$/,"")+".srt"),true);
  $("audioDialog").close();
  $("audioFile").value="";
  status("Draft ready · review each line before saving SRT or TXT.");
  displayUsage(await service("account"));
 }catch(err){$("audioNote").textContent=err.message}
 finally{busy=false;controls.forEach(el=>el.disabled=false)}
};
})();

