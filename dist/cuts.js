"use strict";
let picked=null;
const pastEdits=[],futureEdits=[];
function fullPart(length){return {start:0,source:0,length}}
function partData({start,source,length}){return {start,source,length}}
function movieTime(t){
 const part=C.clipAt(movie.parts,t);
 return part?part.source+(t-part.start):null;
}
function level(item){return item.silent?0:item.volume}
function snapshotTimeline(){
 const track=m=>({volume:m.volume,silent:m.silent,parts:m.parts.map(partData)});
 const tracks=[movie,...music];
 return {style:{...style},ratio:$("ratio").value,srtName,videoFile,
  selected:[...selection],anchor:selectedCue,
  picked:picked?[tracks.indexOf(picked.item),picked.item.parts.indexOf(picked.part)]:null,
  movie:track(movie),music:music.map(m=>({...track(m),file:m.file,name:m.name,buffer:m.buffer,wave:m.wave})),
  cues:cues.map(c=>({...c})),offset,position};
}

function remember(before=snapshotTimeline()){
 pastEdits.push(before);if(pastEdits.length>40)pastEdits.shift();
 futureEdits.length=0;editButtons();
}
function editButtons(){
 $("undoCut").disabled=!pastEdits.length;
 $("redoCut").disabled=!futureEdits.length;
 $("deleteClip").disabled=!selection.size&&!picked;
 $("cutClip").disabled=!cues.length&&!movie.parts.length&&!music.length;
 $("cutClip").textContent=picked||selection.size?"✂ Split":"✂ Split all";
}
function redrawEdits(){
 buildCues();timeline();updateButtons();
 seekTo(position);render();
}
let restoringVideo=false;
function historyStep(redo){
 const from=redo?futureEdits:pastEdits,to=redo?pastEdits:futureEdits;
 if(!from.length||clipDrag||exporting||placementDrag)return;
 pauseProject();to.push(snapshotTimeline());
 const state=from.pop();
 Object.assign(movie,state.movie);music.splice(0,music.length,...state.music);
 cues=state.cues;offset=state.offset;$("offset").value=offset;position=state.position;
 selection.clear();state.selected.forEach(i=>selection.add(i));selectedCue=state.anchor;picked=null;
 if(state.picked){
   const item=[movie,...music][state.picked[0]];
   if(item?.parts[state.picked[1]])picked={item,part:item.parts[state.picked[1]]};
 }
 srtName=state.srtName;
 $("srtInfo").hidden=!srtName;
 $("srtInfo").textContent=srtName+" · "+cues.length+" lines";
 style=state.style;
 if(![...$("font").options].some(o=>o.value===style.font))style.font=base.font;
 $("ratio").value=state.ratio;
 if(state.videoFile!==videoFile){
   ready=false;videoFile=state.videoFile;
   if(videoURL)URL.revokeObjectURL(videoURL);
   videoURL="";filename=videoFile?.name||"";
   $("videoInfo").hidden=true;restoringVideo=!!videoFile;
   if(videoFile){videoURL=URL.createObjectURL(videoFile);video.src=videoURL}
   else video.removeAttribute("src");
   video.load();
 }
 setCanvas();changed();redrawEdits();status(redo?"Edit restored.":"Edit undone.");
}
function splitSelection(){
 if(exporting||clipDrag)return;
 pauseProject();
 const time=Math.round(position*1000)/1000,before=snapshotTimeline();
 const all=!picked&&!selection.size;
 let count=0,next=null;
 for(const track of [movie,...music]){
   const p=C.clipAt(track.parts,time);
   if(!p||(!all&&p!==picked?.part))continue;
   const halves=C.splitPart(p,time);if(!halves)continue;
   track.parts.splice(track.parts.indexOf(p),1,...halves);count++;
   if(!all)next={item:track,part:halves[1]};
 }
 const chosen=new Set(),result=[];
 cues.forEach((cue,i)=>{
   const cut=time-offset;
   if((all||selection.has(i))&&cut-cue.start>=.01&&cue.end-cut>=.01){
     result.push({...cue,end:cut},{...cue,start:cut});count++;
     if(!all)chosen.add(result.length-1);
   }else result.push(cue);
 });
 if(!count){status("Place the playhead inside the selected clip, away from its edges.");return}
 remember(before);cues=result;picked=next;selection.clear();chosen.forEach(i=>selection.add(i));
 selectedCue=[...selection][0]??-1;redrawEdits();
 status("Split "+count+" clip"+(count===1?"":"s")+" at "+fmt(time)+".");
}
function deleteSelection(){
 if(exporting||clipDrag||(!picked&&!selection.size))return;
 pauseProject();remember();
 if(picked){
  const {item,part}=picked;
  item.parts.splice(item.parts.indexOf(part),1);
  if(item!==movie&&!item.parts.length)music.splice(music.indexOf(item),1);
 }else cues=cues.filter((_,i)=>!selection.has(i));
 picked=null;selection.clear();selectedCue=-1;redrawEdits();
 status("Deleted selection. Other clips kept their positions. Ctrl+Z to undo.");
}
function bindCutTools(){
 $("cutClip").onclick=splitSelection;
 $("deleteClip").onclick=deleteSelection;
 $("undoCut").onclick=()=>historyStep(false);
 $("redoCut").onclick=()=>historyStep(true);
 const ruler=$("ruler");
 ruler.onpointerdown=e=>{
  if(e.button!==0||clipDrag||exporting)return;
  e.preventDefault();pauseProject();viewport.focus({preventScroll:true});
  ruler.setPointerCapture(e.pointerId);seekTo(timeAt(e.clientX));
 };
 ruler.onpointermove=e=>{if(ruler.hasPointerCapture(e.pointerId))seekTo(timeAt(e.clientX))};
}
function editKeys(e){
 const mod=e.ctrlKey||e.metaKey,k=e.key.toLowerCase();
 if(e.altKey||exporting||clipDrag||e.repeat)return;
 if(mod&&["z","y"].includes(k)){e.preventDefault();historyStep(k==="y"||e.shiftKey)}
 else if((mod&&k==="b")||(!mod&&k==="s")){e.preventDefault();splitSelection()}
 else if(["delete","backspace"].includes(k)&&(picked||selection.size)){e.preventDefault();deleteSelection()}
 else if(!mod&&(k==="arrowleft"||k==="arrowright")){
  e.preventDefault();pauseProject();seekTo(position+(k==="arrowleft"?-1:1)*(e.shiftKey?1:1/Number($("fps").value)));
 }
}
