"use strict";
const $=id=>document.getElementById(id),C=LyricCore,video=$("video"),canvas=$("canvas"),ctx=canvas.getContext("2d",{alpha:false}),sample=$("sample"),sctx=sample.getContext("2d",{alpha:false});
const base={font:"Georgia",size:54,color:"#ffcc80",bold:true,italic:true,strokeColor:"#000000",stroke:5,shadowColor:"#000000",shadow:5,shadowOffset:3,x:50,y:86,opacity:100,align:"center",letterSpacing:0,wordSpacing:0,lineHeight:122,underline:false};
const builtins={watson:base,clean:{...base,font:"Arial",size:48,color:"#ffffff",italic:false,bold:true,stroke:3,shadow:2,shadowOffset:2}};
let zoomLevel=0,timelineDuration=1,selectedCue=-1,clipDrag=null;
let style={...base},cues=[],filename="",videoFile=null,videoURL="",srtName="",offset=0,ready=false,exporting=false,stopExport=null,lastActive="",customPresets={},fontDb=null;
function status(message){$("status").textContent=message}
function storageGet(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function storageSet(key,value){try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}}
let placementDrag=null;
const snapControl=$("snapCenter"),guideControl=$("keepGuides");
const placementPrefs=storageGet("wlk-placement-prefs",{});
snapControl.checked=placementPrefs.snap!==false;
guideControl.checked=placementPrefs.guides===true;
for(const control of [snapControl,guideControl]){
  control.addEventListener("change",()=>{
    storageSet("wlk-placement-prefs",{snap:snapControl.checked,guides:guideControl.checked});
    render();
  });
}
customPresets=storageGet("wlk-presets-v1",{});
const saved=storageGet("wlk-style-v1",null);if(saved)style={...base,...saved};
const controls=["font","size","color","bold","italic","strokeColor","stroke","shadowColor","shadow","shadowOffset","x","y","opacity","letterSpacing","wordSpacing","lineHeight","underline"];
function updateControls(){for(const id of controls){const el=$(id);if(el.type==="checkbox")el.checked=style[id];else el.value=style[id];const out=$(id+"Val");if(out)out.textContent=el.type==="color"?style[id]:style[id]+(["x","y","opacity","lineHeight"].includes(id)?"%":" px")}document.querySelectorAll("[data-align]").forEach(b=>b.classList.toggle("selected",b.dataset.align===style.align));drawSample();render()}
function changed(){storageSet("wlk-style-v1",style);$("preset").value="custom";$("deletePreset").classList.add("hidden");updateControls()}
for(const id of controls){
 const el=$(id);let editing=false;
 el.addEventListener("input",()=>{
  if(!editing)remember();editing=true;
  style[id]=el.type==="checkbox"?el.checked:el.type==="range"?Number(el.value):el.value;changed();
 });
 for(const name of ["change","blur","pointerup"])el.addEventListener(name,()=>editing=false);
}
document.querySelectorAll("[data-align]").forEach(b=>b.onclick=()=>{remember();style.align=b.dataset.align;changed()});
function drawSample(){sctx.fillStyle="#111216";sctx.fillRect(0,0,sample.width,sample.height);C.drawLyrics(sctx,"Your lyrics\nappear here",style,sample.width,sample.height,true)}
function setCanvas(){
  renderedRatio=$("ratio").value;
  const w=video.videoWidth||1280,h=video.videoHeight||720;
  const [a,b]=$("ratio").value.split(":").map(Number);
  const unit=b?Math.max(2,2*Math.round(Math.max(w,h)/(2*Math.max(a,b)))):0;
  canvas.width=b?a*unit:w;
  canvas.height=b?b*unit:h;
  $("stage").style.aspectRatio=canvas.width+"/"+canvas.height;
  $("resolution").textContent=video.videoWidth?canvas.width+" × "+canvas.height: b?a+":"+b:"Source";
  render();
}
let renderedRatio=$("ratio").value;
$("ratio").onchange=()=>{remember({...snapshotTimeline(),ratio:renderedRatio});setCanvas()};
function syncAxes(){$("axes").setAttribute("aria-pressed",String(guideControl.checked))}
guideControl.addEventListener("change",syncAxes);
syncAxes();
$("axes").onclick=()=>guideControl.click();
for(const button of document.querySelectorAll("[data-center]"))button.onclick=()=>{
  remember();const axes=button.dataset.center;
  const text=C.activeCues(cues,position||0,offset).map(c=>c.text).join("\n")||"Sample";
  if(axes.includes("x")){style.align="center";style.x=50}
  if(axes.includes("y")){
    const bounds=placementBounds(text,style.x,50);
    style.y=C.clamp(100-100*bounds.cy/canvas.height,3,97);
  }
  if(!guideControl.checked)guideControl.click();
  changed();
};
$("saveTxt").onclick=()=>download(new Blob([[...cues].sort((a,b)=>a.start-b.start).map(c=>c.text).join("\n")],{type:"text/plain;charset=utf-8"}),(srtName||"lyrics").replace(/\.srt$/i,"")+".txt");
function drawFrame(context,source,w,h,t,sty=style,data=cues,off=offset){context.fillStyle="#0a0b0d";context.fillRect(0,0,w,h);if(source?.readyState>=2){try{const k=Math.min(w/source.videoWidth,h/source.videoHeight),sw=k*source.videoWidth,sh=k*source.videoHeight;context.drawImage(source,(w-sw)/2,(h-sh)/2,sw,sh)}catch{}}const text=C.activeCues(data,t,off).map(c=>c.text).join("\n");C.drawLyrics(context,text,sty,w,h)}
function fmt(t){return C.timecode(t).replace(",",".").replace(/^00:/,"")}
function render(){if(!hasMedia()){$("seek").value=0;$("time").textContent="00:00.000 / 00:00.000";updatePlayhead();return;}drawFrame(ctx,inMovie(position)?video:null,canvas.width,canvas.height,position);drawCentreGuides();$("seek").value=position;$("time").textContent=fmt(position)+" / "+fmt(projectLength());updatePlayhead();const active=C.activeCues(cues,position,offset).map(c=>cues.indexOf(c));const key=active.join(",");if(key!==lastActive){lastActive=key;document.querySelectorAll("[data-cue]").forEach(el=>el.classList.toggle("active",active.includes(Number(el.dataset.cue))))}}
function updateButtons(){
 $("emptyStage").hidden=hasMedia();
 for(const id of ["play","back","forward","mute","seek"])$(id).disabled=!hasMedia()||exporting;
 $("fullscreen").disabled=$("export").disabled=!ready||exporting;
 $("saveTxt").disabled=$("saveSrt").disabled=!cues.length;
}
$("play").onclick=toggleProject;
requestAnimationFrame(tick);
["seeked","loadeddata","timeupdate","ended"].forEach(name=>video.addEventListener(name,render));
$("back").onclick=()=>seekTo(position-5);$("forward").onclick=()=>seekTo(position+5);$("seek").oninput=()=>seekTo(Number($("seek").value));
$("mute").onclick=()=>{muted=!muted;video.muted=muted;for(const item of music)if(item.gain)item.gain.gain.value=muted?0:level(item);$("mute").textContent=video.muted?"×♪":"♪";$("mute").title=video.muted?"Unmute preview":"Mute preview"};
$("fullscreen").onclick=()=>{if(document.fullscreenElement)document.exitFullscreen();else $("stage").requestFullscreen?.().catch(e=>status(e.message))};
$("startImport").onclick=()=>$("videoFile").click();
async function loadVideo(file){if(!file||exporting||clipDrag)return;pauseProject();remember();picked=null;restoringVideo=false;position=0;movie.parts=[];ready=false;updateButtons();$("emptyStage").hidden=false;if(videoURL)URL.revokeObjectURL(videoURL);videoURL=URL.createObjectURL(file);filename=file.name;videoFile=file;video.src=videoURL;video.load();status("Loading "+filename+"…");}
video.addEventListener("loadedmetadata",()=>{if(!video.videoWidth||!Number.isFinite(video.duration)||video.duration<=0){status("This video could not be decoded.");return}setCanvas();$("seek").max=video.duration;$("videoInfo").hidden=false;$("videoInfo").textContent=filename+" · "+fmt(video.duration);$("emptyStage").hidden=true;if(!restoringVideo)movie.parts=[fullPart(video.duration)];restoringVideo=false;ready=true;updateButtons();timeline();seekTo(position);render();status("Video ready · "+filename)});
video.addEventListener("error",()=>{ready=false;updateButtons();status("Could not open this video. Use a browser-supported MP4 (H.264/AAC).")});
async function loadSrt(file,resetOffset=false){if(!file||exporting)return;try{const buffer=await file.arrayBuffer();const bytes=new Uint8Array(buffer);const encoding=bytes[0]===255&&bytes[1]===254?"utf-16le":bytes[0]===254&&bytes[1]===255?"utf-16be":"utf-8";const result=C.parseSrt(new TextDecoder(encoding).decode(buffer));if(!result.length)throw Error("No valid SRT cues found.");pauseProject();remember();if(resetOffset){offset=0;$("offset").value=0}picked=null;selection.clear();cues=result;selectedCue=-1;srtName=file.name;$("srtInfo").hidden=false;$("srtInfo").textContent=srtName+" · "+cues.length+" lines";buildCues();timeline();updateButtons();render();status("Imported "+cues.length+" timed lyric lines.")}catch(e){status("SRT import failed: "+e.message)}}
function wireUpload(input,drop,loader){$(input).onchange=e=>{loader(e.target.files[0]);e.target.value=""};const el=$(drop);el.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();$(input).click()}});["dragover","dragenter"].forEach(n=>el.addEventListener(n,e=>{e.preventDefault();el.classList.add("drag")}));el.addEventListener("dragleave",()=>el.classList.remove("drag"));el.addEventListener("drop",e=>{e.preventDefault();el.classList.remove("drag");loader(e.dataTransfer.files[0])})}
wireUpload("videoFile","videoDrop",loadVideo);wireUpload("srtFile","srtDrop",loadSrt);
function displayCueTime(time) {
  return (time<0?"−":"")+fmt(Math.abs(time));
}
function selectCue(index,seek=false){
  picked=null;selectedCue=index;
  selection.clear();if(cues[index])selection.add(index);
  paintSelection();
  if(seek&&cues[index])seekTo(cues[index].start+offset);
}
function updateCueFields(index) {
  const cue=cues[index],row=$("cueList").querySelector('[data-cue="'+index+'"]');
  if(!row)return;
  row.querySelector('[data-time="start"]').value=displayCueTime(cue.start+offset);
  row.querySelector('[data-time="end"]').value=displayCueTime(cue.end+offset);
}
function buildCues(){
  const list=$("cueList");
  const previousScroll=list.scrollTop;
  list.replaceChildren();
  if(srtName)$("srtInfo").textContent=srtName+" · "+cues.length+" lines";
  $("cueCount").textContent=cues.length+" lines";
  if(!cues.length){const empty=document.createElement("div");empty.className="empty-list";empty.textContent="Import an SRT to see and edit each lyric here.";list.append(empty);}
  cues.forEach((cue,i)=>{
    const row=document.createElement("div");
    row.className="cue";
    row.dataset.cue=i;
    const times=document.createElement("div");
    times.className="cue-timing";
    const error=document.createElement("div");
    error.className="cue-time-error";
    error.hidden=true;
    for(const edge of ["start","end"]){
      const label=document.createElement("label");
      label.textContent=edge==="start"?"Start":"End";
      const input=document.createElement("input");
      input.type="text";
      input.inputMode="decimal";
      input.dataset.time=edge;
      input.value=displayCueTime(cue[edge]+offset);
      input.setAttribute("aria-label","Caption "+(i+1)+" "+edge+" time");
      input.title="Enter MM:SS.mmm, HH:MM:SS.mmm or seconds";
      input.addEventListener("focus",()=>{selectCue(i);input.select();});
      input.addEventListener("input",()=>{input.removeAttribute("aria-invalid");error.hidden=true;});
      input.addEventListener("change",()=>{
        const value=C.editTime(input.value.replace("−","-"));
        const start=edge==="start"?value:cue.start+offset;
        const end=edge==="end"?value:cue.end+offset;
        const before=snapshotTimeline();
        if(!C.changeCueRange(cue,start,end,offset)){
          input.setAttribute("aria-invalid","true");
          error.textContent="Enter a valid time; end must follow start.";
          error.hidden=false;
          status("Caption "+(i+1)+": invalid timing.");
          return;
        }
        input.removeAttribute("aria-invalid");error.hidden=true;
        remember(before);updateCueFields(i);timeline();selectCue(i);render();
        status("Caption "+(i+1)+" timing updated.");
      });
      input.addEventListener("keydown",e=>{
        if(e.key==="Enter"){e.preventDefault();input.blur();}
        if(e.key==="Escape"){updateCueFields(i);input.removeAttribute("aria-invalid");error.hidden=true;input.blur();}
      });
      label.append(input);times.append(label);
    }
    const text=document.createElement("textarea");
    text.rows=2;
    text.value=cue.text;
    text.setAttribute("aria-label","Lyric "+(i+1));
    text.addEventListener("focus",()=>selectCue(i));
    let typing=false;
    text.addEventListener("blur",()=>{typing=false});
    text.addEventListener("input",()=>{if(!typing)remember();typing=true;cue.text=text.value;timeline();render();});
    row.addEventListener("click",e=>{if(!e.target.closest("input,textarea,label"))selectCue(i,true);});
    const align=document.createElement("button");
    align.className="text-btn";align.type="button";align.textContent="Set start at playhead";
    align.title="Change only this line’s start. Keep the ending and other lyrics in place.";
    align.onclick=e=>{
      e.stopPropagation();
      const start=Math.round(position*1000)/1000,end=cue.end+offset;
      if(start>=end){
        error.textContent="Move the playhead before this line’s end.";
        error.hidden=false;return;
      }
      pauseProject();
      const before=snapshotTimeline();
      if(Math.abs(start-cue.start-offset)>.0005&&C.changeCueRange(cue,start,end,offset))remember(before);
      error.hidden=true;
      times.querySelectorAll("input").forEach(el=>el.removeAttribute("aria-invalid"));
      selectCue(i);updateCueFields(i);timeline();render();
      status("Line "+(i+1)+" starts at "+fmt(start)+". Other lines are unchanged.");
    };
    row.append(times,error,text,align);list.append(row);
  });
  list.scrollTop=previousScroll;
  lastActive="!";paintSelection();
}
const viewport=$("timelineViewport"),timelineContent=$("timelineContent");
function updatePlayhead(){
  $("playhead").hidden=!hasMedia();
  if(!hasMedia())return;
  const left=C.clamp(position/timelineDuration,0,1)*100;
  $("playhead").style.left=left+"%";
  if(playing&&!clipDrag){
    const pixel=timelineContent.clientWidth*left/100;
    if(pixel>viewport.scrollLeft+viewport.clientWidth-16||pixel<viewport.scrollLeft)viewport.scrollLeft=Math.max(0,pixel-viewport.clientWidth*.15);
  }
}
function layoutRuler(){
  const ruler=$("ruler");ruler.replaceChildren();
  const width=timelineContent.clientWidth||viewport.clientWidth||300;
  const desired=timelineDuration*92/width;
  const magnitude=10**Math.floor(Math.log10(Math.max(.001,desired)));
  const step=[1,2,5,10].map(x=>x*magnitude).find(x=>x>=desired)||magnitude*10;
  const ticks=Math.min(1500,Math.floor(timelineDuration/step)+1);
  for(let i=0;i<ticks;i++){
    const t=i*step,mark=document.createElement("div"),label=document.createElement("span");
    mark.className="tick-mark";mark.style.left=100*t/timelineDuration+"%";
    label.textContent=step<1?fmt(t).replace(/0+$/,"").replace(/\.$/,""):fmt(t).split(".")[0];
    mark.append(label);ruler.append(mark);
  }
}
function setClipGeometry(el,cue){
  const start=C.clamp(cue.start+offset,0,timelineDuration);
  const end=C.clamp(cue.end+offset,0,timelineDuration);
  el.style.left=100*start/timelineDuration+"%";
  el.style.width="max(12px, "+100*Math.max(.001,end-start)/timelineDuration+"%)";
  el.title=cue.text+" · "+displayCueTime(cue.start+offset)+" – "+displayCueTime(cue.end+offset);
}
function timeline(){
  if(clipDrag)return;
  const length=projectLength();
  timelineDuration=Math.max(length,1);
  position=Math.min(position,length);
  $("seek").max=length;
  $("timelineLabel").textContent=hasMedia()||cues.length?fmt(length):"No video";
  timelineContent.style.width=(100*2**zoomLevel)+"%";
  $("zoomRange").value=zoomLevel;
  $("zoomValue").textContent=Number((2**zoomLevel).toFixed(1))+"×";
  $("zoomRange").setAttribute("aria-valuetext",$("zoomValue").textContent);
  $("zoomOut").disabled=zoomLevel<=0;$("zoomIn").disabled=zoomLevel>=7;
  layoutRuler();
  renderMedia();
  const track=$("lyricTrack");track.replaceChildren();
  // Give overlapping cues separate lanes, while ordinary lyrics stay on one.
  const laneEnds=[];
  const sorted=cues.map((cue,i)=>({cue,i})).sort((a,b)=>a.cue.start-b.cue.start);
  for(const {cue,i} of sorted){
    if(cue.end+offset<=0)continue;
    const start=Math.max(0,cue.start+offset),end=cue.end+offset;
    let lane=laneEnds.findIndex(t=>t<=start+.000001);
    if(lane<0)lane=laneEnds.length;
    laneEnds[lane]=end;
    const el=document.createElement("button");
    el.className="lyric-segment";el.dataset.cue=i;el.type="button";
    el.style.top=(15+lane*36)+"px";
    el.setAttribute("aria-label","Caption "+(i+1)+": "+cue.text);
    const left=document.createElement("span"),label=document.createElement("span"),right=document.createElement("span");
    left.className="clip-handle";left.dataset.edge="start";left.title="Drag to change start";
    right.className="clip-handle";right.dataset.edge="end";right.title="Drag to change end";
    label.className="segment-label";label.textContent=cue.text;
    el.append(left,label,right);setClipGeometry(el,cue);track.append(el);
    el.addEventListener("pointerdown",e=>startClipDrag(e,el,i));
    el.addEventListener("click",e=>{if(e.detail===0)selectCue(i,true);});
  }
  const laneHeight=Math.max(40,laneEnds.length*36+16);
  track.style.height=laneHeight+"px";$("lyricTrackLabel").style.height=laneHeight+"px";
  lastActive="!";paintSelection();updatePlayhead();
}
function zoomTimeline(level,anchor){
  if(clipDrag)return;
  const rect=viewport.getBoundingClientRect();
  const local=anchor===undefined?viewport.clientWidth/2:C.clamp(anchor-rect.left,0,viewport.clientWidth);
  const position=(viewport.scrollLeft+local)/(timelineContent.clientWidth||1);
  zoomLevel=C.clamp(level,0,7);
  timeline();
  viewport.scrollLeft=position*timelineContent.clientWidth-local;
  updatePlayhead();
}
$("zoomIn").onclick=()=>zoomTimeline(zoomLevel+.5);
$("zoomOut").onclick=()=>zoomTimeline(zoomLevel-.5);
$("zoomFit").onclick=()=>{zoomTimeline(0);viewport.scrollLeft=0;};
$("zoomRange").oninput=()=>zoomTimeline(Number($("zoomRange").value));
viewport.addEventListener("wheel",e=>{
  if(e.ctrlKey||e.metaKey){e.preventDefault();zoomTimeline(zoomLevel-e.deltaY*.009,e.clientX);}
  else if(e.shiftKey&&e.deltaY){e.preventDefault();viewport.scrollLeft+=e.deltaY;}
},{passive:false});
viewport.addEventListener("keydown",e=>{
  if(e.target!==viewport)return;
  if(e.key==="+"||e.key==="="){e.preventDefault();zoomTimeline(zoomLevel+.5);}
  if(e.key==="-"){e.preventDefault();zoomTimeline(zoomLevel-.5);}
});
function timeAt(clientX){return C.clamp((clientX-timelineContent.getBoundingClientRect().left)/timelineContent.clientWidth,0,1)*timelineDuration;}
function moveClipDrag(e){if(clipDrag&&e.pointerId===clipDrag.pointerId)updateClipDrag(e.clientX);}
function autoScrollClip(){
  const d=clipDrag;if(!d)return;
  const rect=viewport.getBoundingClientRect();
  const edge=30;
  let shift=0;
  if(d.moved&&d.lastX<rect.left+edge)shift=-Math.min(22,(rect.left+edge-d.lastX)*.45);
  else if(d.moved&&d.lastX>rect.right-edge)shift=Math.min(22,(d.lastX-rect.right+edge)*.45);
  if(shift){const before=viewport.scrollLeft;viewport.scrollLeft+=shift;if(viewport.scrollLeft!==before)updateClipDrag(d.lastX);}
  d.raf=requestAnimationFrame(autoScrollClip);
}
function finishClipDrag(e){if(clipDrag&&e.pointerId===clipDrag.pointerId){e.stopPropagation();updateClipDrag(e.clientX);clearClipDrag(false);}}
function cancelClipDrag(){clearClipDrag(true);}
if(typeof ResizeObserver!=="undefined")new ResizeObserver(()=>{if(!clipDrag)layoutRuler();}).observe(viewport);
$("offset").oninput=()=>{remember();offset=Number($("offset").value)||0;buildCues();timeline();render()};
function download(blob,name){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
$("saveSrt").onclick=()=>download(new Blob([C.toSrt(cues,offset)],{type:"text/plain;charset=utf-8"}),(srtName||"lyrics").replace(/\.srt$/i,"")+"-edited.srt");
function drawCentreGuides(){
  if(!placementDrag&&!guideControl.checked)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  ctx.save();
  ctx.scale(canvas.width/rect.width,canvas.height/rect.height);
  for(const axis of ["x","y"]){
    const locked=placementDrag?.[axis+"Locked"]===true;
    ctx.beginPath();
    if(axis==="x"){ctx.moveTo(rect.width/2,0);ctx.lineTo(rect.width/2,rect.height);}
    else{ctx.moveTo(0,rect.height/2);ctx.lineTo(rect.width,rect.height/2);}
    ctx.setLineDash(locked?[]:[5,4]);
    ctx.strokeStyle="rgba(0,0,0,.65)";ctx.lineWidth=locked?3:2.5;ctx.stroke();
    ctx.strokeStyle=locked?"#ffd28c":"rgba(255,255,255,.85)";
    ctx.lineWidth=locked?1.7:1;ctx.stroke();
  }
  ctx.restore();
}
function placementBounds(text,x,y){
  return C.drawLyrics(ctx,text,{...style,x,y},canvas.width,canvas.height,false,true)
    || {left:canvas.width*x/100,top:canvas.height*y/100,width:0,height:0,cx:canvas.width*x/100,cy:canvas.height*y/100};
}
function moveCaption(e){
  const drag=placementDrag;
  if(!drag||e.pointerId!==drag.id)return;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const x=C.clamp((e.clientX-rect.left)*100/rect.width+drag.offsetX,3,97);
  const y=C.clamp((e.clientY-rect.top)*100/rect.height+drag.offsetY,3,97);
  const raw=placementBounds(drag.text,x,y);
  const enabled=snapControl.checked&&!e.altKey;
  const sx=C.snapAxis(x,raw.cx*100/canvas.width,rect.width,drag.xLocked,enabled);
  // Horizontal movement can rewrap a long caption; measure its final line block.
  const afterX=sx.position===x?raw:placementBounds(drag.text,sx.position,y);
  const sy=C.snapAxis(y,afterX.cy*100/canvas.height,rect.height,drag.yLocked,enabled);
  style.x=Math.round(sx.position*1000)/1000;
  style.y=Math.round(sy.position*1000)/1000;
  drag.xLocked=sx.locked;drag.yLocked=sy.locked;
  const hint=$("guideStatus");
  const message=sx.locked&&sy.locked?"Centred on both axes":sx.locked?"Centred horizontally":sy.locked?"Centred vertically":"";
  if(hint.textContent!==message)hint.textContent=message;
  hint.hidden=!message;
  $("preset").value="custom";$("deletePreset").classList.add("hidden");
  updateControls();
}
canvas.addEventListener("pointerdown",e=>{
  if(!hasMedia()||exporting||placementDrag||e.button!==0)return;
  e.preventDefault();pauseProject();
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return;
  const px=(e.clientX-rect.left)/rect.width,py=(e.clientY-rect.top)/rect.height;
  const text=C.activeCues(cues,position,offset).map(c=>c.text).join("\n");
  const bounds=placementBounds(text,style.x,style.y);
  const padX=8*canvas.width/rect.width,padY=8*canvas.height/rect.height;
  const hit=text&&px*canvas.width>=bounds.left-padX&&px*canvas.width<=bounds.left+bounds.width+padX
    &&py*canvas.height>=bounds.top-padY&&py*canvas.height<=bounds.top+bounds.height+padY;
  placementDrag={before:snapshotTimeline(),id:e.pointerId,text,startX:style.x,startY:style.y,
    offsetX:style.x-100*(hit?px:bounds.cx/canvas.width),
    offsetY:style.y-100*(hit?py:bounds.cy/canvas.height),
    xLocked:false,yLocked:false};
  canvas.setPointerCapture(e.pointerId);
  canvas.classList.add("placing");
  moveCaption(e);
});
canvas.addEventListener("pointermove",moveCaption);
function endPlacement(e,cancelled){
  const drag=placementDrag;
  if(!drag||e.pointerId!==drag.id)return;
  if(!cancelled&&(drag.startX!==style.x||drag.startY!==style.y))remember(drag.before);
  if(cancelled){style.x=drag.startX;style.y=drag.startY;}
  else moveCaption(e);
  placementDrag=null;
  if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  canvas.classList.remove("placing");
  $("guideStatus").hidden=true;
  storageSet("wlk-style-v1",style);updateControls();
}
canvas.addEventListener("pointerup",e=>endPlacement(e,false));
canvas.addEventListener("pointercancel",e=>endPlacement(e,true));
canvas.addEventListener("lostpointercapture",e=>endPlacement(e,true));
function openDb(){return new Promise((resolve,reject)=>{const r=indexedDB.open("wlk-lyric-fonts",1);r.onupgradeneeded=()=>r.result.createObjectStore("fonts",{keyPath:"family"});r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
function dbRequest(mode,action){return new Promise((resolve,reject)=>{const tx=fontDb.transaction("fonts",mode);const req=action(tx.objectStore("fonts"));tx.oncomplete=()=>resolve(req.result);tx.onerror=()=>reject(tx.error);tx.onabort=()=>reject(tx.error)})}
function fillPresets(){const select=$("preset");select.replaceChildren(new Option("Watson's gold","watson"),new Option("Clean white","clean"),new Option("Custom","custom"));for(const [id,p] of Object.entries(customPresets))select.add(new Option(p.name,id));select.value="custom"}
fillPresets();$("preset").onchange=()=>{const p=$("preset").value;const chosen=builtins[p]||customPresets[p]?.style;if(chosen){remember();style={...base,...chosen};if(!Array.from($("font").options).some(o=>o.value===style.font)){style.font=base.font;status("This preset’s custom font is not installed. Import it again.")}storageSet("wlk-style-v1",style);updateControls()}$("deletePreset").classList.toggle("hidden",!customPresets[p])};
$("reset").onclick=()=>{remember();style={...base};changed();$("preset").value="watson"};
$("savePreset").onclick=()=>{$("presetName").value="";$("presetDialog").showModal()};$("cancelPreset").onclick=()=>$("presetDialog").close();
$("presetForm").onsubmit=e=>{e.preventDefault();const name=$("presetName").value.trim();if(!name)return;const id="p"+Date.now();customPresets[id]={name,style:{...style}};if(!storageSet("wlk-presets-v1",customPresets)){status("Could not persist preset (browser storage full).");return}fillPresets();$("preset").value=id;$("deletePreset").classList.remove("hidden");$("presetDialog").close();status("Saved preset: "+name)};
$("deletePreset").onclick=()=>{const id=$("preset").value;if(!customPresets[id])return;delete customPresets[id];storageSet("wlk-presets-v1",customPresets);fillPresets();$("deletePreset").classList.add("hidden");status("Preset deleted.")};
function supportedMime(format,codec="auto"){
  if(!window.MediaRecorder)return "";
  const mp4={
    h264:["video/mp4;codecs=avc1,mp4a.40.2","video/mp4;codecs=avc1.640033,mp4a.40.2","video/mp4;codecs=avc1.4d0033,mp4a.40.2"],
    hevc:["video/mp4;codecs=hvc1,mp4a.40.2","video/mp4;codecs=hev1,mp4a.40.2"],
    vp9:["video/mp4;codecs=vp09,opus","video/mp4;codecs=vp9,opus"]
  };
  const webm={vp9:["video/webm;codecs=vp9,opus"],vp8:["video/webm;codecs=vp8,opus"]};
  const codecs=format==="mp4"?mp4:webm;
  const auto=format==="mp4"?[...mp4.h264,"video/mp4"]:[...webm.vp9,...webm.vp8,"video/webm"];
  const candidates=codec==="auto"?auto:(codecs[codec]||[]);
  return candidates.find(type=>MediaRecorder.isTypeSupported(type))||"";
}
function exportOptions(){
  const dimensions=ready?C.outputDimensions(canvas.width,canvas.height,$("quality").value):{width:0,height:0};
  const fps=Number($("fps").value);
  const recommended=C.recommendedBitrate(dimensions.width,dimensions.height,fps);
  const quality=$("bitrate").value;
  const videoBitrate=quality==="custom"?Math.round(C.clamp(Number($("customBitrate").value)||24,1,100)*1000000):Math.round(recommended*(quality==="lower"?.65:quality==="higher"?1.5:1));
  const preserveAudio=$("audioBitrate").value==="original";
  return {...dimensions,fps,videoBitrate,preserveAudio,audioBitrate:preserveAudio?256000:Number($("audioBitrate").value)};
}
function checkFormat(){
  const format=$("format").value,accurate=$("exportMode").value==="accurate";
  const codec=$("codec");
  codec.options[0].textContent=format==="mp4"?"Auto (H.264 preferred)":"Auto (VP9 preferred)";
  for(const opt of codec.options)if(opt.value!=="auto"){
    const allowed=format==="mp4"?["h264","hevc","vp9"].includes(opt.value):["vp9","vp8"].includes(opt.value);
    opt.disabled=!allowed||(!accurate&&!supportedMime(format,opt.value));
  }
  if(codec.selectedOptions[0]?.disabled)codec.value="auto";
  const mime=supportedMime(format,codec.value);
  const audioSelect=$("audioBitrate");
  audioSelect.options[0].disabled=!accurate||useMix();
  if(useMix()&&audioSelect.value==="original")audioSelect.value="256000";
  if(!accurate&&audioSelect.value==="original")audioSelect.value="256000";
  const options=exportOptions();
  $("customBitrateRow").hidden=$("bitrate").value!=="custom";
  $("exportDimensions").textContent=options.width+" × "+options.height+" · "+options.fps+" fps";
  const bits=options.videoBitrate+options.audioBitrate;
  const mb=ready?bits*projectLength()/8000000:0;
  $("exportEstimate").textContent=(options.videoBitrate/1000000).toFixed(1)+" Mbps video · estimated "+(mb>=1000?(mb/1000).toFixed(2)+" GB":mb.toFixed(1)+" MB");
  const description=mime.includes("avc1")?"H.264 / AAC":mime.includes("hvc1")||mime.includes("hev1")?"HEVC / AAC":mime.includes("vp9")||mime.includes("vp09")?"VP9 / Opus":mime.includes("vp8")?"VP8 / Opus":"browser-selected codec";
  const accurateSupported=!!window.VideoEncoder&&!!window.VideoDecoder;
  $("compat").textContent=accurate?(accurateSupported?"Frame-accurate encoding · codec and source compatibility checked when export starts.":"WebCodecs is unavailable in this browser. Choose real-time compatibility mode."):(mime?"Real-time encoding available: "+format.toUpperCase()+" · "+description+".":"This browser cannot record the selected format and codec.");
  $("exportHelp").textContent=accurate?"Frame-accurate rendering encodes each output frame locally. It may take longer than the video. Lower-frame-rate sources repeat frames to reach the selected frame rate.":"Real-time export requires this tab to remain visible and the computer awake. Frame rate may drop under load. Resolution preserves the source aspect ratio, including upscaling.";
  $("doExport").disabled=exporting||!(accurate?accurateSupported:mime);
}
const exportControls=["exportMode","format","codec","quality","fps","bitrate","audioBitrate","customBitrate"];
for(const id of exportControls)$(id).addEventListener("input",checkFormat);
$("export").onclick=()=>{pauseProject();$("progressArea").hidden=true;$("exportDialog").showModal();checkFormat()};
function closeExport(){if(exporting)stopExport?.();else $("exportDialog").close()}
$("closeExport").onclick=closeExport;$("cancelExport").onclick=closeExport;$("exportDialog").addEventListener("cancel",e=>{if(exporting){e.preventDefault();stopExport?.()}});
function waitMedia(v,event,check){return new Promise((resolve,reject)=>{if(check?.())return resolve();const timeout=setTimeout(()=>finish(Error("Video loading timed out.")),20000);function finish(error){clearTimeout(timeout);v.removeEventListener(event,ok);v.removeEventListener("error",fail);error?reject(error):resolve()}function ok(){finish()}function fail(){finish(Error("Video decoder could not load the source."))}v.addEventListener(event,ok,{once:true});v.addEventListener("error",fail,{once:true})})}
async function frameAccurateExport(){
  const settings=exportOptions();
  const selectedCodec=$("codec").value,format=$("format").value;
  const snapshot={...style},data=cues.map(c=>({...c})),syncOffset=offset;
  let cancelled=false,conversion,input;
  exporting=true;updateButtons();$("doExport").disabled=true;
  $("cancelExport").textContent="Cancel export";$("progressArea").hidden=false;
  $("progress").value=0;$("progressText").textContent="Preparing frame-accurate encoder…";
  for(const id of exportControls)$(id).disabled=true;
  stopExport=()=>{cancelled=true;if(conversion)conversion.cancel().catch(()=>{});$("progressText").textContent="Cancelling…";};
  try{
    const M=await import("./vendor/mediabunny.min.js");
    if(cancelled)throw Error("Export cancelled.");
    input=new M.Input({source:new M.BlobSource(videoFile),formats:M.ALL_FORMATS});
    const videoTrack=await input.getPrimaryVideoTrack(),audioTrack=await input.getPrimaryAudioTrack();
    if(!videoTrack||!await videoTrack.canDecode())throw Error("This browser cannot decode the source video with WebCodecs. Try real-time mode.");
    const target=new M.BufferTarget();
    const outputFormat=format==="mp4"?new M.Mp4OutputFormat({fastStart:"in-memory"}):new M.WebMOutputFormat();
    const supported=outputFormat.getSupportedCodecs();
    const candidates=selectedCodec==="auto"?(format==="mp4"?["avc","vp9","hevc"]:["vp9","vp8"]):[({h264:"avc",hevc:"hevc",vp9:"vp9",vp8:"vp8"})[selectedCodec]];
    let videoCodec;
    for(const candidate of candidates){
      if(supported.includes(candidate)&&await M.canEncodeVideo(candidate,{width:settings.width,height:settings.height,bitrate:settings.videoBitrate,frameRate:settings.fps})){videoCodec=candidate;break;}
    }
    if(!videoCodec)throw Error("The selected video codec cannot encode this resolution and frame rate on this browser. Choose Auto, another codec or a different resolution.");
    let audioCodec,copyAudio=false;
    if(audioTrack){
      const sampleRate=await audioTrack.getSampleRate(),numberOfChannels=await audioTrack.getNumberOfChannels();
      const audioCandidates=selectedCodec==="h264"||selectedCodec==="hevc"?["aac"]:selectedCodec==="vp9"||selectedCodec==="vp8"?["opus"]:format==="mp4"?["aac","opus"]:["opus"];
      const originalCodec=await audioTrack.getCodec();
      if(settings.preserveAudio&&audioCandidates.includes(originalCodec)&&supported.includes(originalCodec)){audioCodec=originalCodec;copyAudio=true;}
      for(const candidate of audioCandidates){
        if(audioCodec)break;
        if(supported.includes(candidate)&&await M.canEncodeAudio(candidate,{sampleRate,numberOfChannels,bitrate:settings.audioBitrate})){audioCodec=candidate;break;}
      }
      if(!audioCodec)throw Error("The selected audio codec cannot encode your source audio. Choose Auto or another codec.");
      if(!copyAudio&&!await audioTrack.canDecode())throw Error("This browser cannot decode the source audio with WebCodecs. Try real-time mode.");
    }
    if(cancelled)throw Error("Export cancelled.");
    const output=new M.Output({format:outputFormat,target});
    const frame=document.createElement("canvas");frame.width=settings.width;frame.height=settings.height;
    const frameCtx=frame.getContext("2d",{alpha:false});
    const overlay=document.createElement("canvas");overlay.width=frame.width;overlay.height=frame.height;
    const overlayCtx=overlay.getContext("2d");
    let lastText=null;
    conversion=await M.Conversion.init({
      input,output,tracks:"primary",
      trim:{start:0,end:video.duration},
      video:{width:settings.width,height:settings.height,fit:"contain",frameRate:settings.fps,codec:videoCodec,bitrate:settings.videoBitrate,forceTranscode:true,allowTransformationMetadata:false,
        process(sample){
          const text=C.activeCues(data,sample.timestamp,syncOffset).map(c=>c.text).join("\n");
          if(text!==lastText){overlayCtx.clearRect(0,0,overlay.width,overlay.height);C.drawLyrics(overlayCtx,text,snapshot,overlay.width,overlay.height);lastText=text;}
          sample.drawWithFit(frameCtx,{fit:"contain"});
          if(text)frameCtx.drawImage(overlay,0,0);
          return frame;
        }
      },
      audio:audioTrack?(copyAudio?{codec:audioCodec}:{codec:audioCodec,bitrate:settings.audioBitrate,forceTranscode:true}):undefined,
      showWarnings:false
    });
    if(cancelled){await conversion.cancel();throw Error("Export cancelled.");}
    if(!conversion.isValid||!conversion.utilizedTracks.includes(videoTrack)||(audioTrack&&!conversion.utilizedTracks.includes(audioTrack)))throw Error("Unable to encode all source media tracks. Try another codec or real-time mode.");
    const codecLabel=videoCodec==="avc"?"H.264":videoCodec==="hevc"?"HEVC":videoCodec.toUpperCase();
    $("progressText").textContent="Rendering "+codecLabel+" · "+settings.fps+" fps";
    conversion.onProgress=(fraction,processedTime)=>{
      $("progress").value=fraction;
      $("progressText").textContent=Math.round(fraction*100)+"% · "+fmt(Math.min(processedTime,video.duration))+" / "+fmt(video.duration)+" · "+codecLabel;
    };
    await conversion.execute();
    if(cancelled)throw Error("Export cancelled.");
    const blob=new Blob([target.buffer],{type:format==="mp4"?"video/mp4":"video/webm"});
    if(!blob.size)throw Error("Encoder returned an empty file.");
    download(blob,filename.replace(/\.[^.]+$/,"")+"-lyrics."+format);
    $("progress").value=1;
    status("Exported "+settings.width+" × "+settings.height+" · "+settings.fps+" fps · "+codecLabel+(audioCodec?" / "+audioCodec.toUpperCase():"")+" · "+(blob.size/1048576).toFixed(1)+" MB.");
    $("exportDialog").close();
  }catch(e){
    const message=cancelled?"Export cancelled.":e.message;
    $("progressText").textContent=message;
    status(cancelled?message:"Export failed: "+message);
  }finally{
    if(conversion&&conversion.state!=="done"&&conversion.state!=="canceled")await conversion.cancel().catch(()=>{});
    input?.dispose();exporting=false;stopExport=null;updateButtons();$("cancelExport").textContent="Cancel";
    for(const id of exportControls)$(id).disabled=false;checkFormat();
  }
}
$("doExport").onclick=async()=>{
if(!ready||exporting)return;
if(useMix()&&$("exportMode").value==="accurate"){await exportMix();return;}
if($("exportMode").value==="accurate"){await frameAccurateExport();return;}const format=$("format").value,mime=supportedMime(format,$("codec").value),settings=exportOptions();if(!mime){checkFormat();return}
let audioCtx,stream,rec,source,renderId,exportVideo,stopped=false,aborted=false,visibilityLost=false;const chunks=[];const snapshot={...style},lyricSnapshot=cues.map(c=>({...c})),syncOffset=offset;let rejectTask;
exporting=true;updateButtons();$("doExport").disabled=true;$("cancelExport").textContent="Cancel export";$("progressArea").hidden=false;$("progress").value=0;$("progressText").textContent="Preparing encoder…";for(const id of exportControls)$(id).disabled=true;
const stop=()=>{if(aborted)return;aborted=true;exportVideo?.pause();if(rec&&rec.state!=="inactive")rec.stop();rejectTask?.(Error("Export cancelled."))};stopExport=stop;
const visibility=()=>{if(document.hidden){visibilityLost=true;$("progressText").textContent="Keep this tab visible for best timing."}};document.addEventListener("visibilitychange",visibility);
try{
if(!HTMLCanvasElement.prototype.captureStream)throw Error("Canvas capture is not available in this browser.");
audioCtx=new (window.AudioContext||window.webkitAudioContext)();await audioCtx.resume();if(aborted)throw Error("Export cancelled.");
exportVideo=document.createElement("video");exportVideo.playsInline=true;exportVideo.preload="auto";exportVideo.src=videoURL;await waitMedia(exportVideo,"loadeddata",()=>exportVideo.readyState>=2);if(aborted)throw Error("Export cancelled.");
const out=document.createElement("canvas");out.width=settings.width;out.height=settings.height;
const outCtx=out.getContext("2d",{alpha:false});drawFrame(outCtx,inMovie(0)?exportVideo:null,out.width,out.height,0,snapshot,lyricSnapshot,syncOffset);
const dest=audioCtx.createMediaStreamDestination(),gain=audioCtx.createGain();
gain.gain.value=level(movie);
let soundtrack=null;
if(useMix()&&level(movie)&&movie.parts.length){
 try{soundtrack=await audioCtx.decodeAudioData(await videoFile.arrayBuffer())}catch{/* Fall back to native media playback for unsupported tracks. */}
}
if(aborted)throw Error("Export cancelled.");
if(soundtrack)exportVideo.muted=true;
else {source=audioCtx.createMediaElementSource(exportVideo);source.connect(gain).connect(dest);}
stream=out.captureStream(settings.fps);for(const track of dest.stream.getAudioTracks())stream.addTrack(track);
rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:settings.videoBitrate,audioBitsPerSecond:settings.audioBitrate});
const done=new Promise((resolve,reject)=>{rejectTask=reject;rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};rec.onerror=e=>reject(e.error||Error("Encoder error."));rec.onstop=()=>aborted?reject(Error("Export cancelled.")):resolve()});done.catch(()=>{});
const complete=()=>{if(stopped)return;stopped=true;if(rec.state!=="inactive")rec.stop()};exportVideo.onerror=()=>rejectTask(Error("Video playback failed during export."));
const duration=projectLength();
let showing=null;
rec.start(1000);
const origin=audioCtx.currentTime;
connectMusic(audioCtx,dest,origin);
if(soundtrack)scheduleTrack(audioCtx,dest,origin,movie,soundtrack);
const endTimer=setTimeout(complete,Math.ceil(duration*1000));
function renderExport(){
 if(aborted||stopped)return;
 const time=audioCtx.currentTime-origin;
 if(time>=duration){complete();return}
 const part=C.clipAt(movie.parts,time),local=movieTime(time);
 if(!part)exportVideo.pause();
 else{
   if(part!==showing||!exportVideo.seeking&&Math.abs(exportVideo.currentTime-local)>.1){
    if(Math.abs(exportVideo.currentTime-local)>.025)exportVideo.currentTime=local;
   }
   if(exportVideo.paused&&!exportVideo.ended)exportVideo.play().catch(rejectTask);
 }
 showing=part;
 drawFrame(outCtx,part?exportVideo:null,out.width,out.height,time,snapshot,lyricSnapshot,syncOffset);
 $("progress").value=time/duration;$("progressText").textContent=fmt(time)+" / "+fmt(duration);
 renderId=setTimeout(renderExport,1000/settings.fps);
}
renderExport();try{await done}finally{clearTimeout(endTimer);clearTimeout(renderId)}if(aborted)throw Error("Export cancelled.");
const actual=rec.mimeType||mime;const extension=actual.includes("mp4")?"mp4":"webm";const blob=new Blob(chunks,{type:extension==="mp4"?"video/mp4":"video/webm"});if(!blob.size)throw Error("Encoder returned an empty video.");download(blob,filename.replace(/\.[^.]+$/,"")+"-lyrics."+extension);$("progress").value=1;$("progressText").textContent="Export complete — download started.";status("Exported "+extension.toUpperCase()+" · "+(blob.size/1048576).toFixed(1)+" MB"+(visibilityLost?" · check sync because the tab was hidden.":"."));$("exportDialog").close();
}catch(e){$("progressText").textContent=e.message;status(e.message==="Export cancelled."?"Export cancelled.":"Export failed: "+e.message+(format==="mp4"?" Try WebM or another current Chrome/Edge installation.":""))}finally{aborted=true;clearTimeout(renderId);document.removeEventListener("visibilitychange",visibility);if(rec&&rec.state!=="inactive")try{rec.stop()}catch{}if(exportVideo){exportVideo.pause();exportVideo.removeAttribute("src");exportVideo.load()}stream?.getTracks().forEach(t=>t.stop());source?.disconnect();if(audioCtx&&audioCtx.state!=="closed")audioCtx.close().catch(()=>{});exporting=false;stopExport=null;updateButtons();$("cancelExport").textContent="Cancel";for(const id of exportControls)$(id).disabled=false;checkFormat()}
};
initTimeline();updateControls();updateButtons();timeline();
