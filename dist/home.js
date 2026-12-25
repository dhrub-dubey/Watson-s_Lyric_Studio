"use strict";
(()=>{
 const lines=["Where the daylight meets the sea","I left a little light for you","And the tide brought it back to me"];
 const seek=$("demoSeek"),play=$("demoPlay"),bars=$("bars");
 for(let i=0;i<96;i++){
   const bar=document.createElement("i");
   bar.style.height=(10+Math.abs(Math.sin(i*.16)*Math.cos(i*.82)+.33*Math.sin(i*3.5))*66)+"%";
   bars.append(bar);
 }
 let start=0,frame=0;
 function paint(){
   const time=Number(seek.value);
   $("demoTime").textContent="0:"+String(Math.floor(time)).padStart(2,"0");
   $("sampleLine").textContent=lines[Math.min(2,Math.floor(time/4))];
   [...bars.children].forEach((b,i)=>b.classList.toggle("on",i<=time*8));
 }
 function pause(){
   cancelAnimationFrame(frame);frame=0;play.textContent="▶";
   play.setAttribute("aria-label","Play silent caption preview");
 }
 function tick(now){
   seek.value=Math.min(12,(now-start)/1000);paint();
   if(+seek.value>=12)pause();else frame=requestAnimationFrame(tick);
 }
 seek.oninput=()=>{start=performance.now()-1000*seek.value;paint()};
 play.onclick=()=>{
   if(frame)return pause();
   if(+seek.value>=12)seek.value=0;
   start=performance.now()-1000*seek.value;play.textContent="Ⅱ";
   play.setAttribute("aria-label","Pause caption preview");
   frame=requestAnimationFrame(tick);
 };
 for(const b of document.querySelectorAll("[data-look]"))b.onclick=()=>{
   $("sampleLine").className=b.dataset.look;
   for(const item of document.querySelectorAll("[data-look]"))item.setAttribute("aria-pressed",String(item===b));
 };
 $("learn").onclick=()=>$("how").scrollIntoView({behavior:"smooth"});
 function navigate(){
   const editing=location.hash==="#editor";
   document.body.classList.toggle("landing",!editing);
   if(editing){pause();timeline();render()}else if(!exporting)pauseProject();
   scrollTo(0,0);
 }
 addEventListener("hashchange",navigate);
 navigate();paint();
})();
