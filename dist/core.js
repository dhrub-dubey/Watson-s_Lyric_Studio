(function(root){
"use strict";
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function timecode(s){const ms=Math.max(0,Math.round(s*1000));return [Math.floor(ms/3600000),Math.floor(ms/60000)%60,Math.floor(ms/1000)%60].map(n=>String(n).padStart(2,"0")).join(":")+","+String(ms%1000).padStart(3,"0")}
function parseTime(s){const m=s.trim().match(/^(?:(\d+):)?(\d{1,2}):(\d{2})[,.](\d{1,3})$/);if(!m)return NaN;return (+m[1]||0)*3600+ +m[2]*60+ +m[3]+Number(m[4].padEnd(3,"0"))/1000}
function parseSrt(raw){const lines=raw.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n").split("\n");const cues=[];const timing=/^\s*((?:\d+:)?\d{1,2}:\d{2}[,.]\d{1,3})\s*-->\s*((?:\d+:)?\d{1,2}:\d{2}[,.]\d{1,3})/;for(let i=0;i<lines.length;i++){const m=lines[i].match(timing);if(!m)continue;const start=parseTime(m[1]),end=parseTime(m[2]);let words=[];for(i++;i<lines.length;i++){if(timing.test(lines[i])||( /^\s*\d+\s*$/.test(lines[i])&&timing.test(lines[i+1]||""))){i--;break}if(!lines[i].trim())break;words.push(lines[i])}const text=words.join("\n").replace(/<\/?(?:i|b|u|font)(?:\s[^>]*)?>/gi,"").replace(/\{\\[^}]*\}/g,"");if(Number.isFinite(start)&&end>start&&text.trim())cues.push({start,end,text})}return cues.sort((a,b)=>a.start-b.start)}
function toSrt(cues,offset=0){return [...cues].sort((a,b)=>a.start-b.start).filter(c=>c.end+offset>0).map((c,i)=>i+1+"\n"+timecode(c.start+offset)+" --> "+timecode(c.end+offset)+"\n"+c.text).join("\n\n")+"\n"}
function activeCues(cues,t,offset=0){return cues.filter(c=>t>=c.start+offset&&t<c.end+offset).sort((a,b)=>a.start-b.start)}
// Caption boxes display the effective project time, including the global offset.
function editTime(value) {
  const text=String(value).trim();
  const sign=text.startsWith("-")?-1:1;
  const unsigned=text.replace(/^[+-]/,"");
  if (/^\d+(?:[.,]\d{1,3})?$/.test(unsigned)) return sign*Number(unsigned.replace(",","."));
  const match=unsigned.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})(?:[.,](\d{1,3}))?$/);
  if (!match || Number(match[3])>=60 || (match[1]!==undefined && Number(match[2])>=60)) return NaN;
  return sign*((Number(match[1])||0)*3600+Number(match[2])*60+Number(match[3])+Number((match[4]||"").padEnd(3,"0"))/1000);
}
const roundMs=n=>Math.round(n*1000)/1000;
function changeCueRange(cue,start,end,offset=0) {
  if (!Number.isFinite(start)||!Number.isFinite(end)||roundMs(end)-roundMs(start)<.000999) return false;
  cue.start=roundMs(start-offset);
  cue.end=roundMs(end-offset);
  return true;
}
function dragCueRange(start,end,delta,mode,duration) {
  const min=.001;
  if(mode==="start") return [roundMs(clamp(start+delta,Math.min(0,start),end-min)),end];
  if(mode==="end") return [start,roundMs(clamp(end+delta,start+min,Math.max(duration,end)))];
  const shift=clamp(delta,Math.min(0,start)-start,Math.max(duration,end)-end);
  return [roundMs(start+shift),roundMs(end+shift)];
}
function outputDimensions(width,height,quality) {
  const scale=quality==="original"?1:Number(quality)/Math.min(width,height);
  return {width:Math.max(2,Math.round(width*scale/2)*2),height:Math.max(2,Math.round(height*scale/2)*2)};
}
function recommendedBitrate(width,height,fps) {
  return clamp(Math.round(8*width*height/(1920*1080)*Math.pow(fps/30,.7)),2,80)*1000000;
}
function wrap(ctx,text,max,measure=s=>ctx.measureText(s).width) {
  const result=[];
  for(const line of text.split("\n")){
    let current="";
    for(const word of line.split(/\s+/)){
      if(!word)continue;
      const candidate=current?current+" "+word:word;
      if(current&&measure(candidate)>max){result.push(current);current=word;}
      else current=candidate;
      if(measure(current)>max){
        let piece="";
        for(const char of current){
          if(piece&&measure(piece+char)>max){result.push(piece);piece=char;}
          else piece+=char;
        }
        current=piece;
      }
    }
    result.push(current);
  }
  return result;
}
function drawLyrics(ctx,text,style,w,h,sample=false,measureOnly=false) {
  if(!text)return;
  const scale=h/1080;
  const size=sample?Math.min(44,style.size*.71):style.size*scale;
  const unit=sample?.7:scale;
  const letterSpacing=(style.letterSpacing||0)*unit;
  const wordSpacing=(style.wordSpacing||0)*unit;
  const align=sample?"center":style.align;
  ctx.save();
  ctx.globalAlpha=style.opacity/100;
  ctx.font=(style.italic?"italic ":"")+(style.bold?"bold ":"")+size+'px "'+style.font.replace(/["\\]/g,"")+'"';
  ctx.textAlign=align;
  ctx.textBaseline="middle";
  ctx.lineJoin="round";
  ctx.miterLimit=2;
  // Use native canvas spacing when available, preserving shaping and kerning.
  const nativeSpacing=("letterSpacing" in ctx || !letterSpacing)&&("wordSpacing" in ctx || !wordSpacing);
  if("letterSpacing" in ctx)ctx.letterSpacing=nativeSpacing?letterSpacing+"px":"0px";
  if("wordSpacing" in ctx)ctx.wordSpacing=nativeSpacing?wordSpacing+"px":"0px";
  const parts=value=>typeof Intl.Segmenter==="function"?Array.from(new Intl.Segmenter(undefined,{granularity:"grapheme"}).segment(value),x=>x.segment):Array.from(value);
  function measure(value){
    if(nativeSpacing)return ctx.measureText(value).width;
    const chars=parts(value);
    return chars.reduce((total,char,i)=>total+ctx.measureText(char).width+(i<chars.length-1?letterSpacing:0)+(char===" "?wordSpacing:0),0);
  }
  function startX(value,x){const width=measure(value);return align==="center"?x-width/2:align==="right"?x-width:x;}
  function paint(method,value,x,y){
    if(nativeSpacing){ctx[method](value,x,y);return;}
    const chars=parts(value);
    let position=startX(value,x);
    ctx.textAlign="left";
    for(const char of chars){ctx[method](char,position,y);position+=ctx.measureText(char).width+letterSpacing+(char===" "?wordSpacing:0);}
    ctx.textAlign=align;
  }
  const x=sample?w/2:w*style.x/100;
  const y=sample?h/2:h*style.y/100;
  let available=sample?w*.92:align==="center"?Math.min(x,w-x)*2-w*.04:align==="left"?w-x-w*.02:x-w*.02;
  available=Math.max(24,available);
  const lines=wrap(ctx,text,available,measure);
  const lineHeight=size*(style.lineHeight??122)/100;
  const top=clamp(y-(lines.length-1)*lineHeight/2,size*.6,Math.max(size*.6,h-size*.6-(lines.length-1)*lineHeight));
  if(measureOnly){
    const width=lines.reduce((widest,line)=>Math.max(widest,measure(line)),0);
    const left=align==="center"?x-width/2:align==="right"?x-width:x;
    const height=(lines.length-1)*lineHeight+size;
    ctx.restore();
    return {left,top:top-size/2,width,height,cx:left+width/2,cy:top+(lines.length-1)*lineHeight/2};
  }
  ctx.fillStyle=style.color;
  ctx.strokeStyle=style.strokeColor;
  ctx.lineWidth=style.stroke*unit*2;
  for(let j=0;j<lines.length;j++){
    const line=lines[j],py=top+j*lineHeight;
    if(style.shadow>0||style.shadowOffset>0){
      ctx.shadowColor=style.shadowColor;
      ctx.shadowBlur=style.shadow*unit;
      ctx.shadowOffsetX=style.shadowOffset*unit;
      ctx.shadowOffsetY=style.shadowOffset*unit;
      paint(style.stroke>0?"strokeText":"fillText",line,x,py);
      ctx.shadowColor="transparent";
    }
    if(style.stroke>0)paint("strokeText",line,x,py);
    paint("fillText",line,x,py);
    if(style.underline&&line){
      const left=startX(line,x),width=measure(line),thickness=Math.max(1,size*.055);
      if(style.stroke>0){ctx.fillStyle=style.strokeColor;ctx.fillRect(left-style.stroke*unit,py+size*.48-style.stroke*unit,width+2*style.stroke*unit,thickness+2*style.stroke*unit);}
      ctx.fillStyle=style.color;ctx.fillRect(left,py+size*.48,width,thickness);
    }
  }
  ctx.restore();
}
// Distances are measured in preview CSS pixels, independent of video resolution.
function snapAxis(anchor,blockCenter,displaySize,wasLocked,enabled=true){
  const distance=(blockCenter-50)*displaySize/100;
  const locked=enabled && Math.abs(distance)<=(wasLocked?15:8);
  return {position:clamp(locked?anchor+50-blockCenter:anchor,3,97),locked};
}
function groupShift(items,delta,offset=0){
  const earliest=Math.min(...items.map(c=>c.start+offset));
  return Math.max(-Math.max(0,earliest),Math.round(delta*1000)/1000)||0;
}
// Timeline positions and source offsets are in seconds. A cut never changes the source.
function clipAt(parts,time){
 return parts.find(p=>time>=p.start&&time<p.start+p.length);
}
function splitPart(p,time){
 const length=roundMs(time-p.start);
 if(length<.01||p.length-length<.009999)return null;
 return [{start:p.start,source:p.source,length},
  {start:roundMs(p.start+length),source:roundMs(p.source+length),length:p.length-length}];
}
function editPart(parts,index,original,mode,delta,duration){
 const left=index?parts[index-1].start+parts[index-1].length:0;
 const right=index+1<parts.length?parts[index+1].start:Infinity;
 const {start,source,length}=original,end=start+length,min=Math.min(.01,length);
 if(mode==="start"){
  const shift=clamp(roundMs(delta),Math.max(left-start,-source),length-min);
  return {start:start+shift,source:source+shift,length:length-shift};
 }
 if(mode==="end")return {start,source,length:clamp(length+roundMs(delta),min,Math.min(right-start,duration-source))};
 return {start:clamp(roundMs(start+delta),left,Math.max(left,right-length)),source,length};
}
function projectCues(lines,parts){
 return parts.flatMap(p=>lines.filter(c=>c.start<p.source+p.length&&c.end>p.source).map(c=>({
   text:c.text,start:roundMs(p.start+Math.max(0,c.start-p.source)),
   end:roundMs(p.start+Math.min(p.length,c.end-p.source))
 })));
}
const api={clipAt,splitPart,editPart,projectCues,groupShift,snapAxis,clamp,timecode,parseTime,parseSrt,toSrt,activeCues,editTime,changeCueRange,dragCueRange,outputDimensions,recommendedBitrate,wrap,drawLyrics};if(typeof module!=="undefined")module.exports=api;else root.LyricCore=api;
})(typeof globalThis!=="undefined"?globalThis:this);
