"use strict";
const movie={parts:[],volume:1,silent:false},music=[],selection=new Set();
let position=0,playing=false,clockBase=0,monitor,muted=false;
function hasMedia(){return ready||music.length>0||cues.length>0}
function sourceDuration(m){return m===movie?video.duration:m.buffer.duration}
function projectLength(){
 let end=.001;
 for(const track of [movie,...music])for(const p of track.parts)end=Math.max(end,p.start+p.length);
 for(const c of cues)end=Math.max(end,c.end+offset);
 return end;
}
function inMovie(t){return ready&&movieTime(t)!==null}
function clockTime(){return monitor?monitor.currentTime:performance.now()/1000}
function syncPicture(force=false){
 if(!ready)return;
 const local=movieTime(position);
 if(local===null){video.pause();return}
 if(!playing)video.pause();
 if(force||(!video.seeking&&Math.abs(local-video.currentTime)>.09))video.currentTime=local;
 if(playing&&video.paused&&!video.ended){
   video.play().catch(err=>{if(playing&&err.name!=="AbortError"){pauseProject();status(err.message)}});
 }
}
function syncSound(){
 for(const m of music){
   for(const node of m.nodes||[]){node.stop();node.disconnect()}
   m.nodes=[];m.gain?.disconnect();m.gain=null;
   if(!playing)continue;
   m.gain=monitor.createGain();
   m.gain.gain.value=muted?0:level(m);
   m.gain.connect(monitor.destination);
   const now=monitor.currentTime;
   for(const p of m.parts){
    const elapsed=Math.max(0,position-p.start);
    if(elapsed>=p.length)continue;
    const node=monitor.createBufferSource();node.buffer=m.buffer;
    node.connect(m.gain);
    node.start(now+Math.max(0,p.start-position),p.source+elapsed,p.length-elapsed);
    m.nodes.push(node);
   }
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
function mediaGeometry(item,p){
 const el=p.el;
 el.style.left=100*p.start/timelineDuration+"%";
 el.style.width=100*p.length/timelineDuration+"%";
 el.classList.toggle("quiet",!level(item));
 el.title=(item===movie?filename:item.name)+" · "+fmt(p.start)+" – "+fmt(p.start+p.length);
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
   remember();
   const item={name:file.name,file,buffer,wave:makeWave(buffer),volume:1,silent:false,parts:[fullPart(buffer.duration)]};
   music.push(item);if(!ready)setCanvas();timeline();updateButtons();render();
   status("Added "+file.name+" · drag the waveform to sync.");
  }catch{status("Could not decode "+file.name+". Try an MP3 or WAV file.")}
 }
}
function partElement(item,part,index){
 const el=document.createElement("div");
 el.className="clip cut-piece"+(item===movie?"":" music-clip");
 part.el=el;
 if(item!==movie){
  const wave=document.createElement("canvas");
  wave.width=Math.max(32,Math.round(2600*part.length/item.buffer.duration));wave.height=64;
  wave.getContext("2d").drawImage(item.wave,2600*part.source/item.buffer.duration,0,2600*part.length/item.buffer.duration,64,0,0,wave.width,64);
  el.append(wave);
 }
 const label=document.createElement("span");
 label.textContent=(item.parts.length>1?(index+1)+" · ":"")+(item===movie?filename:item.name);
 el.append(label);
 for(const mode of ["start","end"]){
  const handle=document.createElement("i");handle.dataset.edge=mode;handle.title="Trim "+mode;
  el.append(handle);
 }
 el.onpointerdown=e=>{
  if(e.button!==0||clipDrag||exporting)return;
  selection.clear();selectedCue=-1;picked={item,part};
  paintSelection();
  if(item.field)item.field.value=+part.start.toFixed(3);
  beginDrag(e,el,{item,part,index,mode:e.target.dataset.edge||"move",initial:partData(part)});
 };
 mediaGeometry(item,part);
 return el;
}
function renderMedia(){
 const labels=$("musicLabels"),tracks=$("musicTracks"),mix=$("mixControls");
 labels.replaceChildren();tracks.replaceChildren();mix.replaceChildren();$("videoTrack").replaceChildren();
 $("mixerTitle").hidden=!movie.parts.length&&!music.length;
 const videoLabel=document.querySelector(".track-labels .track-name");
 videoLabel.textContent="Video";
 for(const item of [...(ready&&movie.parts.length?[movie]:[]),...music]){
   const isVideo=item===movie,num=music.indexOf(item)+1;
   const name=isVideo?"Video":"Audio "+num+" · "+item.name;
   let label=videoLabel,lane=$("videoTrack");
   if(!isVideo){
    label=document.createElement("div");lane=document.createElement("div");
    label.className="track-name";label.textContent="Audio "+num;
    lane.className="track-content";
    labels.append(label);tracks.append(lane);
   }
   lane.onclick=e=>{if(e.target===lane){selectCue(-1);seekTo(timeAt(e.clientX))}};
   item.parts.forEach((part,index)=>lane.append(partElement(item,part,index)));
   const row=document.createElement("div");row.className="mix-row";
   row.innerHTML='<strong></strong><label>Start (s) <input type="number" min="0" step=".001"></label><label>Volume <input type="range" min="0" max="100"></label><output></output><button class="secondary">Mute</button>';
   row.querySelector("strong").textContent=name;
   row.querySelector("strong").title=name;
   const [start,volume]=row.querySelectorAll("input"),mute=row.querySelector("button");
   const current=()=>picked?.item===item?picked.part:item.parts[0];
   item.field=start;start.value=+current().start.toFixed(3);
   start.title="Start time of the selected piece, or the first piece";
   start.setAttribute("aria-label",name+" start in seconds");volume.setAttribute("aria-label",name+" volume");
   start.onchange=()=>{
     pauseProject();remember();
     const p=current(),delta=C.clamp(+start.value||0,0,86400)-p.start;
     Object.assign(p,C.editPart(item.parts,item.parts.indexOf(p),p,"move",delta,sourceDuration(item)));
     timeline();seekTo(position);
   };
   const toggle=document.createElement("button");
   toggle.className="lane-mute";label.append(toggle);
   function applyVolume(){
     volume.value=Math.round(item.volume*100);row.querySelector("output").textContent=volume.value+"%";
     mute.textContent=item.silent?"Unmute":"Mute";
     toggle.textContent=item.silent?"×♪":"♪";
     toggle.title=mute.textContent+" "+name;toggle.setAttribute("aria-label",toggle.title);
     for(const b of [mute,toggle])b.setAttribute("aria-pressed",String(!!item.silent));
     if(isVideo)video.volume=level(item);
     if(item.gain)item.gain.gain.value=muted?0:level(item);
     for(const p of item.parts)p.el.classList.toggle("quiet",!level(item));
   }
   applyVolume();
   let changing=false;
   volume.oninput=()=>{if(!changing)remember();changing=true;item.volume=+volume.value/100;applyVolume()};
   volume.onchange=()=>{changing=false};
   mute.onclick=toggle.onclick=()=>{remember();item.silent=!item.silent;applyVolume()};
   if(!isVideo){
    const remove=document.createElement("button");remove.className="text-btn";remove.textContent="Remove";
    remove.onclick=()=>{pauseProject();remember();if(picked?.item===item)picked=null;music.splice(music.indexOf(item),1);redrawEdits()};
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
 bindCutTools();
 $("allLyrics").onclick=selectAllLyrics;
 $("clearLyrics").onclick=()=>selectCue(-1);
 $("lyricTrack").onpointerdown=e=>{
   if(e.target===$("lyricTrack")||e.shiftKey&&e.altKey)startBand(e);
 };
 document.addEventListener("keydown",e=>{
   if(document.querySelector("dialog[open]")||document.body.classList.contains("landing"))return;
   if(e.target.closest("textarea,[contenteditable],input[type=text],input[type=email],input[type=password]"))return;
   if((e.ctrlKey||e.metaKey)&&["z","y"].includes(e.key.toLowerCase()))return editKeys(e);
   if(e.target.closest("input,select"))return;
   editKeys(e);
   if(e.key==="Escape"){if(clipDrag)cancelClipDrag();else selectCue(-1)}
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="a"&&cues.length&&!clipDrag){e.preventDefault();selectAllLyrics()}
 });
}

function paintSelection(){
 editButtons();
 for(const m of [movie,...music]){
  for(const p of m.parts)p.el?.classList.toggle("picked",p===picked?.part);
  if(m.field&&picked?.item!==m&&m.parts.length)m.field.value=+m.parts[0].start.toFixed(3);
 }
 document.querySelectorAll("[data-cue]").forEach(el=>{
  const picked=selection.has(+el.dataset.cue);
  el.classList.toggle("selected",picked);
  if(el.tagName==="BUTTON")el.setAttribute("aria-pressed",picked);
 });
 $("lyricTrack").classList.toggle("group",selection.size>1);
 $("chosenCount").textContent=picked?fmt(picked.part.length)+" clip":selection.size?selection.size+" selected":"";
 $("clearLyrics").disabled=!selection.size&&!picked;$("allLyrics").disabled=!cues.length;
}
function selectAllLyrics(){
 picked=null;
 selection.clear();cues.forEach((_,i)=>selection.add(i));selectedCue=0;paintSelection();
}
function startBand(e){
 picked=null;
 const band=document.createElement("div");band.className="band";
 const el=$("lyricTrack");
 if(beginDrag(e,el,{band,initial:timeAt(e.clientX),previous:new Set(selection),add:e.ctrlKey||e.metaKey}))el.append(band);
}
function startClipDrag(e,el,index){
 if(clipDrag||exporting||e.button!==0)return;
 picked=null;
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
 clipDrag={before:snapshotTimeline(),...details,el,originX:e.clientX,originScroll:viewport.scrollLeft,lastX:e.clientX,moved:false,pointerId:e.pointerId};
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
   Object.assign(d.part,C.editPart(d.item.parts,d.index,d.initial,d.mode,delta,sourceDuration(d.item)));
   d.item.field.value=+d.part.start.toFixed(3);mediaGeometry(d.item,d.part);
   $("chosenCount").textContent=fmt(d.part.start)+" – "+fmt(d.part.start+d.part.length);syncPicture();render();return;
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
   if(cancel)Object.assign(d.part,d.initial);
 }else if(cancel){
   for(const old of d.originals){Object.assign(cues[old.i],{start:old.start,end:old.end});updateCueFields(old.i)}
 }else if(!d.moved)selectCue(d.index);
 if(!cancel&&d.moved&&!d.band)remember(d.before);
 timeline();
 if(!cancel&&!d.band&&!d.item)seekTo(d.moved?cues[d.index].start+offset:timeAt(d.lastX));
 else if(d.item)seekTo(d.moved?position:timeAt(d.lastX));
 if(d.moved&&!cancel)status(d.band?selection.size+" selected · drag a selected clip to move the group.":"Timeline updated.");
 render();
}
