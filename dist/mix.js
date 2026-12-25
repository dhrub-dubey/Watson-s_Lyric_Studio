"use strict";
function useMix(){
 return ready&&(music.length>0||movie.parts.length!==1||movie.parts[0].start!==0||movie.parts[0].length!==video.duration||level(movie)!==1||projectLength()>video.duration+.001);
}
function scheduleTrack(context,destination,origin,item,buffer){
 if(!level(item))return;
 const gain=context.createGain();gain.gain.value=level(item);gain.connect(destination);
 for(const part of item.parts){
  const sound=context.createBufferSource();sound.buffer=buffer;
  sound.connect(gain);sound.start(origin+part.start,part.source,part.length);
 }
}
function connectMusic(context,destination,start){
 for(const item of music)scheduleTrack(context,destination,start,item,item.buffer);
}
async function mixedAudio(hasOriginal,length){
 const context=new OfflineAudioContext(2,Math.ceil(length*48000),48000);
 connectMusic(context,context.destination,0);
 if(hasOriginal){
  let audio;
  try{audio=await context.decodeAudioData(await videoFile.arrayBuffer())}
  catch{throw Error("Could not mix the video soundtrack. Try real-time export or mute the video track.")}
  scheduleTrack(context,context.destination,0,movie,audio);
 }
 return context.startRendering();
}
async function exportMix(){
 const settings=exportOptions(),length=projectLength(),format=$("format").value;
 const selected=$("codec").value;
 let cancelled=false,input,output,finished=false;
 exporting=true;updateButtons();$("doExport").disabled=true;
 $("cancelExport").textContent="Cancel export";$("progressArea").hidden=false;
 $("progress").value=0;$("progressText").textContent="Mixing timeline audio…";
 for(const id of exportControls)$(id).disabled=true;
 stopExport=()=>{cancelled=true;$("progressText").textContent="Cancelling…"};
 function check(){if(cancelled)throw Error("Export cancelled.")}
 try{
  const M=await import("./vendor/mediabunny.min.js");
  input=new M.Input({source:new M.BlobSource(videoFile),formats:M.ALL_FORMATS});
  const track=await input.getPrimaryVideoTrack();
  if(!track||!await track.canDecode())throw Error("Try real-time mode to decode this video.");
  const target=new M.BufferTarget();
  const mux=format==="mp4"?new M.Mp4OutputFormat({fastStart:"in-memory"}):new M.WebMOutputFormat();
  const codecs=mux.getSupportedCodecs();
  const choices=selected==="auto"?(format==="mp4"?["avc","vp9","hevc"]:["vp9","vp8"]):[selected==="h264"?"avc":selected];
  let vc,ac;
  for(const codec of choices)if(codecs.includes(codec)&&await M.canEncodeVideo(codec,{width:settings.width,height:settings.height,bitrate:settings.videoBitrate,frameRate:settings.fps})){vc=codec;break}
  if(!vc)throw Error("Video encoder unavailable. Choose Auto or another resolution.");
  const original=movie.parts.length&&level(movie)>0&&!!await input.getPrimaryAudioTrack();
  const audible=original||music.some(m=>level(m)>0);
  if(audible){
   for(const codec of format==="mp4"?["aac","opus"]:["opus"]){
    if(codecs.includes(codec)&&await M.canEncodeAudio(codec,{sampleRate:48000,numberOfChannels:2,bitrate:settings.audioBitrate})){ac=codec;break}
   }
   if(!ac)throw Error("Audio encoder unavailable. Try WebM or real-time mode.");
  }
  check();
  const mix=audible?await mixedAudio(original,length):null;
  check();
  const frame=document.createElement("canvas");frame.width=settings.width;frame.height=settings.height;
  const context=frame.getContext("2d",{alpha:false});
  const picture=new M.CanvasSource(frame,{codec:vc,bitrate:settings.videoBitrate});
  output=new M.Output({format:mux,target});output.addVideoTrack(picture,{frameRate:settings.fps});
  const sound=mix?new M.AudioBufferSource({codec:ac,bitrate:settings.audioBitrate}):null;
  if(sound)output.addAudioTrack(sound);
  await output.start();
  const fps=settings.fps,count=Math.ceil(length*fps),sink=new M.VideoSampleSink(track);
  function* times(){for(let i=0;i<count;i++)if(inMovie(i/fps))yield movieTime(i/fps)}
  const iterator=sink.samplesAtTimestamps(times());
  let cursor=0;
  try{
   for(let i=0;i<count;i++){
    check();
    const t=i/fps,duration=Math.min(1/fps,length-t);
    context.fillStyle="#0a0b0d";context.fillRect(0,0,frame.width,frame.height);
    if(inMovie(t)){
     const {value:sample}=await iterator.next();
     if(sample){try{sample.drawWithFit(context,{fit:"contain"})}finally{sample.close()}}
    }
    const text=C.activeCues(cues,t,offset).map(c=>c.text).join("\n");
    C.drawLyrics(context,text,style,frame.width,frame.height);
    while(sound&&cursor<mix.length&&(i===count-1||cursor<Math.round((t+duration)*48000))){
     const size=Math.min(12000,mix.length-cursor);
     const chunk=new AudioBuffer({length:size,numberOfChannels:2,sampleRate:48000});
     for(let ch=0;ch<2;ch++)chunk.copyToChannel(mix.getChannelData(ch).subarray(cursor,cursor+size),ch);
     await sound.add(chunk);cursor+=size;
    }
    await picture.add(t,duration);
    $("progress").value=(i+1)/count;
    $("progressText").textContent="Rendering timeline · "+Math.floor((i+1)/count*100)+"%";
   }
  }finally{await iterator.return?.()}
  check();await output.finalize();finished=true;check();
  const blob=new Blob([target.buffer],{type:"video/"+format});
  download(blob,filename.replace(/\.[^.]+$/,"")+"-lyrics."+format);
  $("exportDialog").close();status("Exported timeline · "+fmt(length)+" · "+(blob.size/1048576).toFixed(1)+" MB.");
 }catch(err){
  $("progressText").textContent=err.message;status(err.message);
 }finally{
  if(output&&!finished)await output.cancel().catch(()=>{});
  input?.dispose();exporting=false;stopExport=null;updateButtons();$("cancelExport").textContent="Cancel";
  for(const id of exportControls)$(id).disabled=false;
  checkFormat();
 }
}
