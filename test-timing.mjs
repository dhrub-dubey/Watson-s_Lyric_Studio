import assert from "node:assert/strict";
import {timedLyrics} from "./supabase/functions/studio/timing.mjs";
import core from "./dist/core.js";
const segments=[
 {start:0,end:11.6,text:"Morning, light!"},
 {start:13.82,end:17,text:"Morning, light!"},
 {start:17,end:23,text:"Blue sky"}
];
const words=[
 {word:" morning",start:8.42,end:9.3},{word:"light",start:9.4,end:11.5},
 {word:"Morning",start:13.82,end:14.2},{word:"light",start:14.3,end:16.9},
 {word:"Blue",start:20,end:21},{word:"sky",start:21,end:22.6}
];
const result=timedLyrics({segments,words});
assert.deepEqual(result,[{...segments[0],start:8.42},segments[1],{...segments[2],start:20}]);
assert.deepEqual(timedLyrics({segments}),segments);
assert.deepEqual(timedLyrics({segments,words:[words[0]]}),segments);
assert.deepEqual(timedLyrics({segments,words:[...words.slice(0,1),{word:"wrong",start:10,end:11}]}),segments);
assert.deepEqual(timedLyrics({segments,words:[{...words[0],start:0},words[1]]}),segments);
assert.equal(core.projectCues(result,[{start:4,source:2,length:20}])[0].start,10.42);
assert.deepEqual(core.parseSrt(core.toSrt(result,0)).map(c=>c.start),[8.42,13.82,20]);
console.log("Intro gaps, repeated phrases, missing word data, timeline placement and SRT timing passed.");
