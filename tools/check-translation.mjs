// Run with Node 22+ from the repository root. No network or extra packages.
import {readFile} from "node:fs/promises";
import {Worker} from "node:worker_threads";
import {createHash} from "node:crypto";
import {gunzipSync} from "node:zlib";
import assert from "node:assert/strict";
import {files} from "../mt/files.mjs";
import {travelTerms} from "../travel-terms.mjs";

let verified=new Set();
async function unpack(parts) {
  const chunks=[];
  for(const [path,size,digest] of parts) {
    const bytes=await readFile(path);
    assert.equal(bytes.length,size,path);
    assert.equal(createHash("sha256").update(bytes).digest("hex"),digest,path);
    verified.add(path);
    chunks.push(bytes);
  }
  const data=gunzipSync(Buffer.concat(chunks));
  return data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength);
}
async function check(from,to,examples) {
  const worker=new Worker(new URL("../mt/translator-worker.js",import.meta.url));
  let id=0;
  const ask=(name,...args)=>new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error("Timeout in "+name)),24000);
    function done(){clearTimeout(timer);worker.off("error",fail);}
    function fail(e){done();reject(e);}
    worker.once("error",fail);
    worker.once("message",m=>{done();if(m.error) reject(Error(m.error.message));else resolve(m.result);});
    worker.postMessage({name,id:++id,args});
  });
  try{
    await ask("initialize",{binary:await unpack([files.engine])});
    const data=files[to];
    const config={"beam-size":2,"skip-cost":false};
    await ask("loadTranslationModel",{from,to},{model:await unpack(data.model),
      shortlist:await unpack(data.lexicalShortlist),vocabs:[await unpack(data.vocab)],config});
    for(const [text,patterns] of examples){
      const [raw]=await ask("translate",{models:[{from,to}],texts:[{text,html:false,qualityScores:false}]});
      const cleaned=to==="hr"?travelTerms(text,raw.target.text):raw.target.text;
      console.log(cleaned);
      for(const expected of patterns) assert.match(cleaned,expected);
    }
  }finally{
    await worker.terminate();
  }
}
assert.equal(travelTerms("I'm on the bus.","U autobusu sam."),"U autobusu sam.");
assert.equal(travelTerms("He is on the bus at the bus stop.","Na autobusu je na stanici."),"Na autobusu je na stanici.");
assert.equal(travelTerms("At the bus stop.","Na autobusu."),"Na autobusnom stajalištu.");
assert.equal(travelTerms("At the bus station.","Na autobusu."),"Na autobusnom kolodvoru.");
await check("en","hr",[
  ["My brother will meet us at the bus station after lunch.",[/brat/i,/nas/i,/autobusnom kolodvoru/i,/ručk/i]],
  ["My wife and I are looking for a quiet place to have lunch.",[/žena|supruga/i,/mirn/i,/ruč/i]],
  ["Can we pay by card, or do we need cash?",[/kartic/i,/gotovin/i]],
  ["Please wait for us at the bus stop.",[/nas/i,/stajalištu|stanici/i]],
  ["Could you help us find the nearest pharmacy?",[/ljekarn/i]]
]);
await check("hr","en",[
  ["Možete li nam preporučiti neki dobar restoran u blizini starog grada?",[/recommend/i,/restaurant/i,/old town/i]],
  ["Sutra idemo na izlet s prijateljima.",[/tomorrow/i,/friends/i]],
  ["Moja je sestra izgubila putovnicu u restoranu.",[/sister/i,/lost/i,/passport/i]],
  ["Mogu li dobiti račun za ovu sobu?",[/bill|receipt|invoice/i,/room/i]]
]);
console.log(verified.size,"verified files. Both translation directions passed.");
