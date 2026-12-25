// node tools/check.mjs --generate  updates the US English IPA file after edits.
// node tools/check.mjs             checks the data and plays each entry to memory.
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import { readFile,writeFile } from "node:fs/promises";
import { parse,lookup,fold,spoken,exactEntry,phraseMatches } from "../dictionary.mjs";
import init from "../voice/espeak-ng.mjs";

const raw=await readFile("phrases.txt","utf8");
const {topics,entries}=parse(raw);
const module=await init();
const engine=new module.eSpeakNGWorker();
const sounds={};
const ids=new Set();
for(const e of entries) {
  assert(!ids.has(e.id),"Duplicate ID "+e.id);
  assert(e.id && e.sound && e.hr && e.en && e.category,e.id);
  assert(!e.sound.includes("undefined"),e.id);
  ids.add(e.id);
  engine.set_voice("en-us");
  const english=spoken(e,"en");
  const ipa=engine.synthesize_ipa(english).ipa.replaceAll("_","").trim().replace(/\s+/g," ");
  assert(ipa && !ipa.includes("(en)"),"Invalid English IPA "+english);
  sounds[e.id]=ipa;
}
assert.equal(new Set(topics.map(t=>t.id)).size,topics.length);
assert.equal(entries.filter(e=>e.category==="banter").length,20);
assert.equal(entries.filter(e=>e.category==="little").length,100);
for(const row of entries.filter(e=>e.category==="banter")) {
  assert.equal(exactEntry(entries,row.en.replaceAll("’","'"),"en")?.hr,row.hr,row.en);
  assert.equal(exactEntry(entries,row.hr,"hr")?.en,row.en,row.hr);
}
for(const name of ["translate.mjs","translate-view.mjs","app.mjs","audio.mjs","sw.js"]) {
  execFileSync(process.execPath,["--check",name]);
}
assert.equal(exactEntry(entries,"Have you heard the legend of Darth Plaguis the Wise?","en")?.hr,"Jesi li čuo legendu o Darthu Plagueisu Mudrom?");
assert.equal(exactEntry(entries,"u","hr"),null);
assert.deepEqual(phraseMatches(entries,"U","hr").map(e=>e.en),["In","Into","To (a city)","At (a time)"]);
assert.deepEqual(phraseMatches(entries,"from","en").map(e=>e.hr),["Iz","Od"]);
assert.deepEqual(phraseMatches(entries,"I'm tired.","en").map(e=>e.hr),["Umoran sam.","Umorna sam."]);
assert.deepEqual(phraseMatches(entries,"to","en").map(e=>e.hr),["Do","U"]);
assert.deepEqual(phraseMatches(entries,"to the city","en"),[]);
assert.equal(exactEntry(entries,"Where in the WORLD is the bathroom, I am literally about to poop myself","en")?.category,"banter");
assert.equal(exactEntry(entries,"zracna luka","hr")?.en,"Airport");
assert.equal(exactEntry(entries,"Hello, where is Zagreb?","en"),null);
assert.equal(exactEntry(entries,"I'm so confused","en"),null);
assert.equal(spoken({freeText:true,en:"This is (still) English."},"en"),"This is (still) English.");
assert(lookup(entries,"with","little",new Set()).some(m=>m.id==="with"));
for (const [term,expected] of Object.entries({
  "hvala":"thank-you","sup":"sup","majmune":"monkey","votka":"vodka","izmedu":"between","gdje je zahod":"where-is-the-restroom",
  "zracna luka":"airport","voz":"train","Wi-Fi":"whats-the-wifi-password",
  "2":"two","nonexistentphrase":"", "cetrdeset":"forty", "dovidjenja":"goodbye",
  "trebinje":"trebinje","hitnu pomoc":"call-an-ambulance",
  "the bill":"the-bill-please","ŠEĆER":"sugar","bankomat":"atm",
  "Gdje je šalter":"where-is-the-rental-car-desk","taksi":"taxi"
})) {
  assert.equal(lookup(entries,term,"all",new Set())[0]?.id||"",expected,term);
}
assert.equal(lookup(entries,"","saved",new Set(["hello"]))[0].id,"hello");
assert.equal(lookup(entries,"","saved",new Set()).length,0);
for (const e of entries) {
  assert(lookup(entries,e.en,e.category,new Set()).some(m=>m.id===e.id),e.id);
  assert(lookup(entries,fold(e.hr),e.category,new Set()).some(m=>m.id===e.id),e.hr);
}
if (process.argv.includes("--generate")) {
  await writeFile("english.json",JSON.stringify(sounds,null,1)+"\n");
} else {
  assert.deepEqual(sounds,JSON.parse(await readFile("english.json","utf8")));
}
let total=0;
for (const lang of ["hr","en"]) {
  assert.equal(engine.set_voice(lang==="hr"?"hr+f3":"en-us"),0);
  engine.set_rate(lang==="hr"?135:148);
  for (const e of entries) {
    let length=0, voiced=false;
    engine.synthesize(spoken(e,lang),s=>{
      if (!s) return;
      length+=s.length;
      if (s.some(v=>Math.abs(v)>240)) voiced=true;
    });
    assert(voiced && length>700,"No audio for "+e.id+" "+lang);
    total++;
  }
}
console.log(entries.length,"entries,",topics.length,"topics,",total,"audible renders. Search checks passed.");


// Exercise a device voice that emits an immediate end event. The offline engine
// must take over, and explicitly stopping must never start a second voice.
let native,finish;
const delivered=new Promise(resolve=>{finish=resolve;});
class AudioSink {
  state="running";
  sampleRate=22050;
  createBuffer(_,count) {
    const samples=new Float32Array(count);
    return {samples,getChannelData:()=>samples};
  }
  createBufferSource() {
    return {connect(){},stop(){},start(){
      if(this.buffer.samples.length>1)finish(this.buffer.samples);
    }};
  }
}
globalThis.document={addEventListener(){}};
globalThis.SpeechSynthesisUtterance=class {};
globalThis.window={AudioContext:AudioSink,SpeechSynthesisUtterance,
  speechSynthesis:{getVoices:()=>[{lang:"en-US",localService:true}],
    speak(u){native=u;u.onstart();},cancel(){}}};
const {play,stop}=await import("../audio.mjs");
const events=[];
const fire=()=>play({freeText:true,en:"How do I get to the station?"},"en",false,"auto",{},
  on=>events.push(on),()=>assert.fail("Failed to play audio"));
fire();
stop();
native.onend();
assert.deepEqual(events,[true,false]);
fire();
native.onend();
// Restore the Node environment before the dynamic import loads the voice data.
delete globalThis.window;
delete globalThis.document;
delete globalThis.SpeechSynthesisUtterance;
const samples=await delivered;
assert(samples.some(s=>Math.abs(s)>.02));
assert.deepEqual(events,[true,false,true]);
stop();
assert.deepEqual(events,[true,false,true,false]);
console.log("Silent device voice recovery and playback cancellation passed.");
