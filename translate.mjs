// Local machine translation. The network is used only for static model files.
// A cache entry is added only after its length and checksum have been verified.
import {travelTerms} from "./travel-terms.mjs";
import {files} from "./mt/files.mjs";

const cacheName="bok-language-packs-1";
const both=["hr","en"];
const stored=new Set(), volatile=new Map();
const allFiles=assets(both);
let cache,readyPromise,worker,currentPair,requestId=0,expiry;
const jobs=new Map();

export const supported=typeof WebAssembly!=="undefined" &&
  typeof WebAssembly.instantiateStreaming==="function" && typeof Worker!=="undefined" &&
  typeof DecompressionStream==="function" && !!globalThis.crypto?.subtle;
export const isPersistent=()=>Boolean(cache && !volatile.size);
function assets(langs) {
  return [files.engine,...langs.flatMap(lang=>Object.values(files[lang]).flat())];
}
function path(file) {
  return new URL(file[0]+"?v="+file[2].slice(0,12),import.meta.url).href;
}
export function checkStorage() {
  return readyPromise??=(async()=>{
    try {
      cache=await caches.open(cacheName);
      const keys=new Set((await cache.keys()).map(k=>k.url));
      for(const file of allFiles) if(keys.has(path(file))) stored.add(path(file));
    } catch { cache=null; }
  })();
}
export function bytesLeft(langs=both) {
  return assets(langs).reduce((n,file)=>n+(stored.has(path(file))?0:file[1]),0);
}
export const mb=bytes=>Math.max(1,Math.ceil(bytes/1e6))+" MB";
export function hasAnyFiles(){return stored.size>0;}
async function cached(file) {
  const url=path(file);
  if(volatile.has(url)) return volatile.get(url);
  const response=cache && await cache.match(url);
  if(!response) {stored.delete(url); return null;}
  return response.blob();
}

export async function clearPacks(){
  release();
  if(cache) await caches.delete(cacheName);
  stored.clear();
  volatile.clear();
  readyPromise=null;
  await checkStorage();
}

async function verify(bytes,file) {
  if(bytes.byteLength!==file[1]) throw Error("size");
  const digest=await crypto.subtle.digest("SHA-256",bytes);
  const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,"0")).join("");
  if(hex!==file[2]) throw Error("integrity");
}
async function download(file,progress,signal) {
  const url=path(file);
  const resp=await fetch(url,{signal,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer"});
  if(!resp.ok) throw Error("download");
  let buffer;
  if(resp.body?.getReader) {
    const reader=resp.body.getReader();
    buffer=new Uint8Array(file[1]);
    let pos=0;
    while(true) {
      const {value,done}=await reader.read();
      if(done)break;
      if(pos+value.length>buffer.length)throw Error("size");
      buffer.set(value,pos); pos+=value.length;
      progress(value.byteLength);
    }
    if(pos!==buffer.length) throw Error("size");
  } else {
    buffer=new Uint8Array(await resp.arrayBuffer());
    progress(buffer.byteLength);
  }
  await verify(buffer,file);
  if(signal.aborted) throw Error("aborted");
  const data=new Blob([buffer]);
  try {
    if(!cache)throw Error("storage");
    await cache.put(url,new Response(data));
  } catch {
    // Still usable in a private tab or if persistent storage is unavailable.
    volatile.set(url,data);
  }
  stored.add(url);
}
export async function install(langs,report,signal) {
  await checkStorage();
  const missing=assets(langs).filter(file=>!stored.has(path(file)));
  if(!missing.length)return;
  if(!navigator.onLine) throw Error("offline");
  const total=missing.reduce((s,file)=>s+file[1],0);
  let done=0,last=-1;
  const progress=n=>{
    done+=n;
    const percent=Math.min(99,Math.floor(100*done/total));
    if(last!==percent){last=percent;report(percent);}
  };
  progress(0);
  // Small independent parts let an interrupted download resume on the next tap.
  async function lane() {
    while(!signal.aborted && missing.length) await download(missing.shift(),progress,signal);
  }
  await Promise.all([lane(),lane()]);
  if(signal.aborted)throw Error("aborted");
  report(100);
}

async function expand(parts) {
  const blobs=[];
  for(const part of parts) {
    const blob=await cached(part);
    if(!blob) throw Error("missing");
    blobs.push(blob);
  }
  try {
    const decompressed=new Blob(blobs).stream().pipeThrough(new DecompressionStream("gzip"));
    return await new Response(decompressed).arrayBuffer();
  } catch {
    for(const part of parts) {
      stored.delete(path(part)); volatile.delete(path(part));
      if(cache)await cache.delete(path(part));
    }
    throw Error("damaged");
  }
}
export function release() {
  clearTimeout(expiry);
  if(worker) worker.terminate();
  worker=null;
  currentPair=null;
  for(const job of jobs.values()) {
    clearTimeout(job.timer);
    job.reject(Error("worker"));
  }
  jobs.clear();
}
function ask(name,args,transfer=[]) {
  return new Promise((resolve,reject)=>{
    const id=++requestId;
    const timer=setTimeout(release,30000);
    jobs.set(id,{resolve,reject,timer});
    worker.postMessage({id,name,args},transfer);
  });
}
function ensureActive(signal,instance) {
  if(signal.aborted || worker!==instance) throw Error("aborted");
}
async function prepare(pair,signal) {
  clearTimeout(expiry);
  if(worker && currentPair===pair.to)return worker;
  release();
  const instance=worker=new Worker(new URL("./mt/translator-worker.js",import.meta.url));
  instance.onmessage=({data})=>{
    const job=jobs.get(data.id);
    if(!job)return;
    clearTimeout(job.timer);
    jobs.delete(data.id);
    if(data.error)job.reject(Error("worker"));
    else job.resolve(data.result);
  };
  instance.onerror=()=>{if(worker===instance) release();};
  const binary=await expand([files.engine]);
  ensureActive(signal,instance);
  await ask("initialize",[{binary}],[binary]);
  const resources=files[pair.to];
  const model=await expand(resources.model);
  ensureActive(signal,instance);
  const shortlist=await expand(resources.lexicalShortlist);
  const vocab=await expand(resources.vocab);
  ensureActive(signal,instance);
  // A two-candidate beam preserved pronouns better than greedy decoding in testing.
  const config={"beam-size":2,"skip-cost":false};
  await ask("loadTranslationModel",[pair,{model,shortlist,vocabs:[vocab],config}],[model,shortlist,vocab]);
  ensureActive(signal,instance);
  currentPair=pair.to;
  return instance;
}
export async function translate(text,to,signal) {
  if(!supported)throw Error("unsupported");
  const pair={from:to==="hr"?"en":"hr",to};
  const halt=()=>release();
  if(signal.aborted)throw Error("aborted");
  signal.addEventListener("abort",halt,{once:true});
  try {
    const instance=await prepare(pair,signal);
    const results=[];
    for(const line of text.trim().split(/\r?\n/)){
      if(!line.trim()){results.push("");continue;}
      ensureActive(signal,instance);
      const [result]=await ask("translate",[{models:[pair],texts:[{text:line,html:false,qualityScores:false}]}]);
      const output=result.target.text.trim();
      if(!output)throw Error("empty");
      results.push(to==="hr"?travelTerms(line,output):output);
    }
    expiry=setTimeout(release,120000);
    return results.join("\n");
  } catch(error) {
    if(!signal.aborted)release();
    throw error;
  } finally {
    signal.removeEventListener("abort",halt);
  }
}
