"use strict";
const movie={start:0,volume:1},music=[],selection=new Set();
let position=0,playing=false,clockBase=0,monitor,muted=false;
function hasMedia(){return ready||music.length>0}
function projectLength(){
 return Math.max(.001,ready?movie.start+video.duration:0,...music.map(m=>m.start+m.buffer.duration),...cues.map(c=>c.end+offset));
}
function inMovie(t){return ready&&t>=movie.start&&t<movie.start+video.duration}
function clockTime(){return monitor?monitor.currentTime:performance.now()/1000}
function syncPicture(force=false){
 if(!ready)return;
 const local=C.clamp(position-movie.start,0,video.duration);
 if(!playing||!inMovie(position))video.pause();
 if(force||(!video.seeking&&Math.abs(local-video.currentTime)>.09))video.currentTime=local;
 if(playing&&inMovie(position)&&video.paused&&!video.ended){
   video.play().catch(err=>{if(playing&&err.name!=="AbortError"){pauseProject();status(err.message)}});
 }
}
function syncSound(){
 for(const m of music){
   if(m.node){m.node.stop();m.node.disconnect();m.gain.disconnect();m.node=null}
   const delta=m.start-position;
   if(!playing||delta<=-m.buffer.duration)continue;
   m.node=monitor.createBufferSource();
   m.node.buffer=m.buffer;
   m.gain=monitor.createGain();
   m.gain.gain.value=muted?0:m.volume;
   m.node.connect(m.gain).connect(monitor.destination);
   m.node.start(monitor.currentTime+Math.max(0,delta),Math.max(0,-delta));
 }
}
function pauseProject(){
 playing=false;video.pause();syncSound();
 $("play").textContent="▶";$("play").setAttribute("aria-label","Play");
}
function seekTo(t){
 if(!hasMedia()||exporting)return;
 position=C.clamp(t,0,projectLength());clockBase=clockTime()-position;
 syncPicture(true);syncSound();render();
}
async function toggleProject(){
 if(playing){pauseProject();return}
 try{
  if(music.length){monitor??=new AudioContext();await monitor.resume()}
  if(position>=projectLength()-.001)position=0;
  playing=true;clockBase=clockTime()-position;
  $("play").textContent="❚❚";$("play").setAttribute("aria-label","Pause");
  syncPicture(true);syncSound();
 }catch(err){pauseProject();status(err.message)}
}
function tick(){
 if(playing){
  const duration=projectLength();
  position=Math.min(duration,clockTime()-clockBase);
  if(position>=duration)pauseProject();
  syncPicture();render();
 }
 requestAnimationFrame(tick);
}
function mediaGeometry(item){
 item.el.style.left=100*item.start/timelineDuration+"%";
 item.el.style.width=100*(item===movie?video.duration:item.buffer.duration)/timelineDuration+"%";
 item.el.classList.toggle("quiet",!item.volume);
 item.el.title=(item===movie?filename:item.name)+" · starts at "+fmt(item.start);
}
function makeWave(buffer){
 const wave=document.createElement("canvas"),g=wave.getContext("2d");
 wave.width=2600;wave.height=64;
 const pcm=buffer.getChannelData(0),stride=pcm.length/wave.width;
 g.fillStyle="#60c6b9";
 for(let i=0;i<wave.width;i++){
  let peak=0;
  for(let j=Math.floor(i*stride);j<Math.min(pcm.length,(i+1)*stride);j+=Math.max(1,Math.floor(stride/100)))peak=Math.max(peak,Math.abs(pcm[j]));
  const size=Math.max(1,Math.sqrt(peak)*30);
  g.fillRect(i,32-size,1,size*2);
 }
 return wave;
}
async function importMusic(files){
 if(exporting||!files.length)return;
 pauseProject();
 for(const file of files){
  status("Reading "+file.name+"…");
  try{
   const buffer=await new OfflineAudioContext(2,1,48000).decodeAudioData(await file.arrayBuffer());
   if(exporting||clipDrag){status("Finish editing or exporting before adding music.");return}
   pauseProject();
   const el=document.createElement("div"),name=document.createElement("span");
   name.textContent=file.name;el.className="clip music-clip";el.append(makeWave(buffer),name);
   const item={name:file.name,file,buffer,el,volume:1,start:0};
   el.onpointerdown=e=>beginDrag(e,el,{item,initial:item.start});
   music.push(item);if(!ready)setCanvas();timeline();updateButtons();render();
   status("Added "+file.name+" · drag the waveform to sync.");
  }catch{status("Could not decode "+file.name+". Try an MP3 or WAV file.")}
 }
}
function renderMedia(){
 movie.el=$("videoClip");movie.el.hidden=!ready;movie.el.textContent=filename;
 movie.el.onpointerdown=e=>beginDrag(e,movie.el,{item:movie,initial:movie.start});
 const labels=$("musicLabels"),tracks=$("musicTracks"),mix=$("mixControls");
 labels.replaceChildren();tracks.replaceChildren();mix.replaceChildren();
 for(const [index,item] of music.entries()){
   const label=document.createElement("div"),row=document.createElement("div");
   label.className="track-name";label.textContent="Audio "+(index+1);
   row.className="track-content";row.append(item.el);
   row.onclick=e=>{if(e.target===row)seekTo(timeAt(e.clientX))};
   labels.append(label);tracks.append(row);
 }
 for(const item of [...(ready?[movie]:[]),...music]){
   mediaGeometry(item);
   const row=document.createElement("div");row.className="mix-row";
   row.innerHTML='<strong></strong><label>Start (s) <input type="number" min="0" step=".001"></label><label>Volume <input type="range" min="0" max="100"></label><output></output><button class="text-btn">Mute</button>';
   const name=item===movie?"Video":"Audio "+(music.indexOf(item)+1)+" · "+item.name;
   row.querySelector("strong").textContent=name;
   row.querySelector("strong").title=name;
   const [start,volume]=row.querySelectorAll("input"),mute=row.querySelector("button");
   item.field=start;start.value=item.start;
   start.setAttribute("aria-label",name+" start in seconds");volume.setAttribute("aria-label",name+" volume");
   start.onchange=()=>{
     pauseProject();item.start=C.clamp(+start.value||0,0,86400);timeline();seekTo(position);
   };
   function setVolume(v){
     item.volume=v;volume.value=Math.round(v*100);row.querySelector("output").textContent=volume.value+"%";
     mute.textContent=v?"Mute":"Unmute";
     if(item===movie)video.volume=v;
     if(item.node)item.gain.gain.value=muted?0:v;
     item.el.classList.toggle("quiet",!v);
   }
   setVolume(item.volume);
   volume.oninput=()=>setVolume(+volume.value/100);
   mute.onclick=()=>{if(item.volume){item.previous=item.volume;setVolume(0)}else setVolume(item.previous||1)};
   if(item!==movie){
    const remove=document.createElement("button");remove.className="text-btn";remove.textContent="Remove";
    remove.onclick=()=>{pauseProject();music.splice(music.indexOf(item),1);timeline();updateButtons();seekTo(position);render()};
    row.append(remove);
   }
   mix.append(row);
 }
}
function initTimeline(){
 $("addMusic").onclick=()=>$("musicFiles").click();
 $("musicFiles").onchange=e=>{importMusic([...e.target.files]);e.target.value=""};
 const panel=document.querySelector(".timeline");
 panel.ondragover=e=>{e.preventDefault();panel.classList.add("drag")};
 panel.ondragleave=()=>panel.classList.remove("drag");
 panel.ondrop=e=>{
  e.preventDefault();panel.classList.remove("drag");
  const files=[...e.dataTransfer.files];
  const movieFile=files.find(f=>f.type.startsWith("video/"));
  if(movieFile)loadVideo(movieFile);
  importMusic(files.filter(f=>f.type.startsWith("audio/")||/\.(mp3|wav|m4a|ogg|flac)$/i.test(f.name)));
 };
 $("videoTrack").onclick=e=>{if(e.target===$("videoTrack"))seekTo(timeAt(e.clientX))};
 $("ruler").onclick=e=>seekTo(timeAt(e.clientX));
 $("allLyrics").onclick=selectAllLyrics;
 $("clearLyrics").onclick=()=>selectCue(-1);
 $("lyricTrack").onpointerdown=e=>{
   if(e.target===$("lyricTrack")||e.shiftKey&&e.altKey)startBand(e);
 };
 document.addEventListener("keydown",e=>{
   if(e.target.closest("input,textarea,select,[contenteditable],dialog")||document.querySelector("dialog[open]")||document.body.classList.contains("landing"))return;
   if(e.key==="Escape"){if(clipDrag)cancelClipDrag();else selectCue(-1)}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="a"&&cues.length&&!clipDrag){e.preventDefault();selectAllLyrics()}
 });
}

function paintSelection(){
 document.querySelectorAll("[data-cue]").forEach(el=>{
  const picked=selection.has(+el.dataset.cue);
  el.classList.toggle("selected",picked);
  if(el.tagName==="BUTTON")el.setAttribute("aria-pressed",picked);
 });
 $("lyricTrack").classList.toggle("group",selection.size>1);
 $("chosenCount").textContent=selection.size?selection.size+" selected":"";
 $("clearLyrics").disabled=!selection.size;$("allLyrics").disabled=!cues.length;
}
function selectAllLyrics(){
 selection.clear();cues.forEach((_,i)=>selection.add(i));selectedCue=0;paintSelection();
}
function startBand(e){
 const band=document.createElement("div");band.className="band";
 const el=$("lyricTrack");
 if(beginDrag(e,el,{band,initial:timeAt(e.clientX),previous:new Set(selection),add:e.ctrlKey||e.metaKey}))el.append(band);
}
function startClipDrag(e,el,index){
 if(clipDrag||exporting||e.button!==0)return;
 if(e.altKey)return startBand(e);
 if(e.ctrlKey||e.metaKey){
   e.preventDefault();selection.has(index)?selection.delete(index):selection.add(index);
   selectedCue=selection.has(index)?index:[...selection][0]??-1;paintSelection();return;
 }
 if(e.shiftKey&&selectedCue>=0){
   e.preventDefault();
   const order=cues.map((_,i)=>i).sort((a,b)=>cues[a].start-cues[b].start);
   const a=order.indexOf(selectedCue),b=order.indexOf(index);
   selection.clear();order.slice(Math.min(a,b),Math.max(a,b)+1).forEach(i=>selection.add(i));paintSelection();return;
 }
 if(!selection.has(index))selectCue(index);
 const mode=selection.size>1?"move":e.target.dataset.edge||"move";
 const originals=[...selection].map(i=>({i,start:cues[i].start,end:cues[i].end,el:$("lyricTrack").querySelector('[data-cue="'+i+'"]')}));
 beginDrag(e,el,{index,mode,originals});
}
function beginDrag(e,el,details){
 if(e.button!==0||exporting||clipDrag)return false;
 e.preventDefault();e.stopPropagation();pauseProject();
 viewport.focus({preventScroll:true});
 clipDrag={...details,el,originX:e.clientX,originScroll:viewport.scrollLeft,lastX:e.clientX,moved:false,pointerId:e.pointerId};
 el.setPointerCapture(e.pointerId);
 el.onpointermove=moveClipDrag;el.onpointerup=finishClipDrag;
 el.onpointercancel=el.onlostpointercapture=cancelClipDrag;
 clipDrag.raf=requestAnimationFrame(autoScrollClip);
 return true;
}
function updateClipDrag(x){
 const d=clipDrag;if(!d)return;
 d.lastX=x;
 const pixels=x-d.originX+viewport.scrollLeft-d.originScroll;
 if(!d.moved&&Math.abs(pixels)<3)return;
 d.moved=true;
 const delta=pixels/timelineContent.clientWidth*timelineDuration;
 if(d.band){
   const t=timeAt(x),a=Math.min(t,d.initial),b=Math.max(t,d.initial);
   d.band.style.left=100*a/timelineDuration+"%";d.band.style.width=100*(b-a)/timelineDuration+"%";
   selection.clear();if(d.add)d.previous.forEach(i=>selection.add(i));
   cues.forEach((cue,i)=>{if(cue.end+offset>a&&cue.start+offset<b)selection.add(i)});
   paintSelection();return;
 }
 d.el.classList.add("dragging");
 if(d.item){
   d.item.start=Math.max(0,Math.round((d.initial+delta)*1000)/1000);
   d.item.field.value=d.item.start;mediaGeometry(d.item);
   $("chosenCount").textContent="Start "+fmt(d.item.start);syncPicture();render();return;
 }
 const shift=C.groupShift(d.originals,delta,offset);
 for(const old of d.originals){
   const cue=cues[old.i];
   if(d.mode==="move"){cue.start=old.start+shift;cue.end=old.end+shift}
   else{
     const range=C.dragCueRange(old.start+offset,old.end+offset,delta,d.mode,timelineDuration);
     C.changeCueRange(cue,...range,offset);
   }
   if(old.el)setClipGeometry(old.el,cue);
   updateCueFields(old.i);
 }
 render();
}
function clearClipDrag(cancel){
 const d=clipDrag;if(!d)return;
 clipDrag=null;cancelAnimationFrame(d.raf);
 d.el.onpointermove=d.el.onpointerup=d.el.onpointercancel=d.el.onlostpointercapture=null;
 if(d.el.hasPointerCapture(d.pointerId))d.el.releasePointerCapture(d.pointerId);
 d.el.classList.remove("dragging");
 if(d.band){
  d.band.remove();
  if(cancel){selection.clear();d.previous.forEach(i=>selection.add(i))}
  else if(!d.moved){selectCue(-1);seekTo(d.initial)}
  selectedCue=[...selection][0]??-1;
 }else if(d.item){
   if(cancel)d.item.start=d.initial;
 }else if(cancel){
   for(const old of d.originals){Object.assign(cues[old.i],{start:old.start,end:old.end});updateCueFields(old.i)}
 }else if(!d.moved)selectCue(d.index);
 timeline();
 if(!cancel&&!d.band&&!d.item)seekTo(cues[d.index].start+offset);
 else if(d.item)seekTo(d.moved?position:timeAt(d.lastX));
 if(d.moved&&!cancel)status(d.band?selection.size+" selected · drag a selected clip to move the group.":"Timeline updated.");
 render();
}
