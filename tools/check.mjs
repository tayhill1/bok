// node tools/check.mjs --generate  updates the US English IPA file after edits.
// node tools/check.mjs             checks the data and plays each entry to memory.
import assert from "node:assert/strict";
import { readFile,writeFile } from "node:fs/promises";
import { parse,lookup,fold,spoken } from "../dictionary.mjs";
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
for (const [term,expected] of Object.entries({
  "hvala":"thank-you","gdje je zahod":"where-is-the-restroom",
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
