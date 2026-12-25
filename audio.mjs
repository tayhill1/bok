import { spoken } from "./dictionary.mjs";

let context,engine,active,deviceUtterance;
const synth=window.speechSynthesis;
const WebAudio=window.AudioContext||window.webkitAudioContext;
try { synth?.getVoices(); } catch {}

function deviceVoice(language,localOnly) {
  try {
    const matches=synth.getVoices().filter(v=>{
      const lang=v.lang.toLowerCase().split(/[-_]/)[0];
      return lang===language && (v.localService || (!localOnly && navigator.onLine));
    });
    // Prefer a downloaded voice. Never substitute an English voice for Croatian.
    const rank=v=>(v.localService?2:0)+Number(v.lang.toLowerCase().replace("_","-")===(language==="hr"?"hr-hr":"en-us"));
    return matches.sort((a,b)=>rank(b)-rank(a))[0];
  } catch {return null;}
}
async function loadEngine() {
  if(!engine) {
    engine=import("./voice/espeak-ng.mjs").then(async({default:init})=>{
      const mod=await init();
      return new mod.eSpeakNGWorker();
    }).catch(err=>{engine=null;throw err;});
  }
  return engine;
}
function wakeAudio() {
  try {
    if(!context || context.state==="closed") context=new WebAudio();
    if(context.state!=="running") context.resume().catch(()=>{});
    // Prime the context during the user gesture, before any async work.
    const silent=context.createBufferSource();
    silent.buffer=context.createBuffer(1,1,context.sampleRate);
    silent.connect(context.destination);
    silent.start(0);
  } catch {}
}
export function stop() {
  const job=active;
  if(!job) return;
  active=null;
  clearTimeout(job.timeout);
  if(job.node) { try {job.node.stop();} catch {} }
  if(job.native) {
    job.native=false;
    deviceUtterance=null;
    try {synth.cancel();} catch {}
  }
  job.update(false);
}
async function offline(job) {
  if(active!==job || job.offline) return;
  job.offline=true;
  clearTimeout(job.timeout);
  if(job.native) {
    job.native=false;
    deviceUtterance=null;
    try {synth.cancel();} catch {}
  }
  job.timeout=setTimeout(()=>fail(job),15000);
  try {
    if(!context) throw Error("Audio context unavailable");
    const reader=await loadEngine();
    if(active!==job) return;
    if(context.state!=="running") await context.resume();
    if(active!==job) return;
    reader.set_voice(job.lang==="hr"?"hr+f3":"en-us");
    reader.set_rate(job.slow ? 103 : (job.lang==="hr" ? 135 : 148));
    const parts=[];
    let count=0;
    reader.synthesize(job.text,samples=>{
      if(!samples?.length) return;
      parts.push(samples.slice());
      count+=samples.length;
    });
    if(!count) throw Error("Empty audio");
    const buffer=context.createBuffer(1,count,reader.get_samplerate());
    const samples=buffer.getChannelData(0);
    let i=0;
    for(const part of parts) for(const sample of part) samples[i++]=sample/32768;
    const node=job.node=context.createBufferSource();
    node.buffer=buffer;
    node.connect(context.destination);
    node.onended=()=>{ if(active===job) stop(); };
    clearTimeout(job.timeout);
    node.start(0);
  } catch {fail(job);}
}
function fail(job) {
  if(active!==job) return;
  stop();
  job.error();
}
export function play(item,lang,slow,mode,key,update,error) {
  const wasPlaying=active?.key===key;
  stop();
  if(wasPlaying) return;
  const text=spoken(item,lang);
  const job=active={key,lang,text,slow,update,error};
  update(true);
  wakeAudio();
  const voice=mode==="auto" && deviceVoice(lang,item.freeText || item.localOnly);
  if(!voice || !window.SpeechSynthesisUtterance) return offline(job);
  try {
    const utterance=deviceUtterance=new SpeechSynthesisUtterance(text);
    job.native=true;
    utterance.voice=voice;
    utterance.lang=voice.lang;
    utterance.rate=slow ? 0.65 : 0.9;
    let startedAt=performance.now();
    utterance.onstart=()=>{
      if(active!==job || !job.native) return;
      startedAt=performance.now();
      clearTimeout(job.timeout);
      job.timeout=setTimeout(()=>{ if(active===job) stop(); },Math.max(30000,job.text.length*250));
    };
    utterance.onend=()=>{
      if(active!==job || !job.native) return;
      // Some installed voices signal success immediately without producing audio.
      // Allow very fast speech but recover if even that is implausible.
      const letters=text.replace(/[^\p{L}\p{N}]/gu,"").length;
      const minimumMs=Math.min(2500,Math.max(95,letters*18));
      if(performance.now()-startedAt<minimumMs) offline(job);
      else stop();
    };
    utterance.onerror=()=>{if(active===job && job.native) offline(job);};
    job.timeout=setTimeout(()=>offline(job),2600);
    synth.speak(utterance);
  } catch { offline(job); }
}
document.addEventListener("visibilitychange",()=>{ if(document.hidden) stop(); });
