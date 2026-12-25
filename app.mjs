import {parse,lookup} from "./dictionary.mjs";
import {createTranslator} from "./translate-view.mjs";
import {play,stop} from "./audio.mjs";

const $=s=>document.querySelector(s);
const search=$("#search"), list=$("#list"), tabs=$("#topics"), empty=$("#empty");
const sheet=$("#sheet"), content=$("#content"), tools=$("#sheet-tools"), note=$(".notice");
const names={hr:"Hrvatski",en:"English"};
const readable={hr:"Croatian",en:"English"};
let category="all",topics=[],entries=[],matches=[],displayed=0,installPrompt;
let noticeTimer,status="Preparing…",isReady=false;

function read(key,fallback) {
  try {return JSON.parse(localStorage.getItem("bok:"+key))??fallback;} catch {return fallback;}
}
function write(key,value) {
  try {localStorage.setItem("bok:"+key,JSON.stringify(value));}
  catch { notify("Your browser can’t save changes on this device."); }
}
const saved=new Set(read("saved",[]));
const prefs={target:"hr",speed:"normal",voice:"auto",...read("prefs",{})};
const source=()=>prefs.target==="hr"?"en":"hr";
const translator=createTranslator({$,el,icon,button,speaker,stop,notify,names,readable,prefs,entries:()=>entries,speedSetting,row});
function el(tag,className="",text="") {
  const node=document.createElement(tag);
  if(className) node.className=className;
  if(text) node.textContent=text;
  return node;
}
function icon(name) {
  const ns="http://www.w3.org/2000/svg", svg=document.createElementNS(ns,"svg");
  const use=document.createElementNS(ns,"use");
  svg.setAttribute("class","icon");
  svg.setAttribute("aria-hidden","true");
  use.setAttribute("href","#i-"+name);
  svg.append(use);
  return svg;
}
function button(cls,label,action,symbol) {
  const b=el("button",cls);
  b.type="button";
  if(symbol) { b.append(icon(symbol)); b.setAttribute("aria-label",label); b.title=label; }
  else b.textContent=label;
  b.addEventListener("click",action);
  return b;
}
function notify(message) {
  (sheet.open?sheet:document.body).append(note);
  note.hidden=false; note.textContent=message;
  clearTimeout(noticeTimer);
  noticeTimer=setTimeout(()=>note.hidden=true,2800);
}

function showDirection() {
  const a=$("#from"),b=$("#to");
  a.lang=source(); b.lang=prefs.target;
  a.textContent=names[source()]; b.textContent=names[prefs.target];
  $("#swap").setAttribute("aria-label","Swap languages. "+readable[source()]+" to "+readable[prefs.target]);
}
function bookmark(item) {
  const b=button("round save","",()=>{
    if(saved.has(item.id)) saved.delete(item.id); else saved.add(item.id);
    write("saved",[...saved]);
    document.querySelectorAll('[data-save="'+item.id+'"]').forEach(sync);
    if(category==="saved") render(false);
  },"bookmark");
  function sync(node) {
    const on=saved.has(item.id), label=(on?"Unsave ":"Save ")+item.en;
    node.setAttribute("aria-pressed",String(on));
    node.setAttribute("aria-label",label);
    node.title=on?"Unsave":"Save";
  }
  b.dataset.save=item.id;
  sync(b);
  return b;
}
function speaker(item,lang) {
  const label="Play "+readable[lang]+" · "+item[lang].slice(0,100);
  const b=button("speak",label,()=>{
    play(item,lang,prefs.speed==="slow",prefs.voice,b,playing=>{
      b.classList.toggle("playing",playing);
      b.replaceChildren(icon(playing?"stop":"play"));
      b.setAttribute("aria-label",playing?"Stop audio":label);
      b.title=playing?"Stop audio":label;
    },()=>notify("Audio unavailable. Reopen online to download the voice."));
  },"play");
  return b;
}
function translation(item,lang) {
  const box=el("span","translation"),target=el("span","target",item[lang]);
  target.lang=lang;
  const guide=el("span",lang==="hr"?"sound":"sound ipa",lang==="hr"?item.sound:"/"+item.ipa+"/");
  guide.setAttribute("aria-hidden","true");
  box.append(target,guide);
  return box;
}
function row(item) {
  const line=el("div","row"),s=source(),t=prefs.target;
  const word=button("word","",()=>detail(item));
  word.setAttribute("aria-haspopup","dialog");
  const top=el("span","source",item[s]);
  top.lang=s;
  word.append(top,translation(item,t));
  const actions=el("div","actions");
  actions.append(speaker(item,t),bookmark(item));
  line.append(word,actions);
  return line;
}
function more() {
  const part=document.createDocumentFragment();
  const limit=window.IntersectionObserver?Math.min(displayed+50,matches.length):matches.length;
  for(;displayed<limit;displayed++) part.append(row(matches[displayed]));
  list.append(part);
}
if(window.IntersectionObserver) {
  const observer=new IntersectionObserver(visible=>{
    if(visible.some(e=>e.isIntersecting)) more();
  },{rootMargin:"750px"});
  observer.observe($("#next"));
}
function render(reset=true) {
  stop();
  const typing=category==="translate";
  $("#search-form").hidden=typing;
  list.hidden=typing;
  $("#next").hidden=typing;
  if(typing) {
    $("#count").textContent="";
    empty.hidden=true;
    translator.show();
    if(reset) window.scrollTo(0,0);
    return;
  }
  translator.hide();
  matches=lookup(entries,search.value,category,saved);
  displayed=0;
  list.replaceChildren();
  more();
  $("#clear").hidden=!search.value;
  $("#count").textContent=matches.length+" "+(matches.length===1?"phrase":"phrases");
  empty.hidden=matches.length>0;
  if(!matches.length) {
    const noSaved=category==="saved" && !saved.size;
    empty.replaceChildren(icon(noSaved?"bookmark":"search"),
      el("p","",noSaved?"Use the bookmark beside a phrase to save it here.":"No matching phrases."));
    if(category!=="all") empty.append(button("","Search all phrases",()=>setTopic("all")));
    else if(search.value) {
      empty.append(button("","Translate this sentence",()=>openTranslation(search.value)));
      empty.append(button("","Clear search",clearSearch));
    }
  }
  if(reset) window.scrollTo(0,0);
}
function topicButtons(container) {
  const buttons=topics.map(t=>{
    const b=button("",t.en,()=>{
      if(sheet.open) sheet.close();
      setTopic(t.id);
    });
    if(t.id==="saved") b.prepend(icon("bookmark"));
    if(t.id==="translate") b.prepend(icon("translate"));
    b.dataset.topic=t.id;
    b.setAttribute("aria-pressed",String(category===t.id));
    return b;
  });
  container.replaceChildren(...buttons);
}
function openTranslation(text){
  search.value="";
  setTopic("translate");
  translator.show(text);
}
function route() {
  const requested=location.hash.slice(1);
  const topic=topics.find(t=>t.id===requested)?.id??"all";
  search.value="";
  setTopic(topic);
}
function setTopic(id) {
  if(id==="translate" && search.value.trim()) return openTranslation(search.value.trim());
  category=id;
  const hash=id==="all"?"":"#"+id;
  if(location.hash!==hash) history.replaceState(null,"",location.pathname+location.search+hash);
  for(const b of tabs.children) {
    const selected=b.dataset.topic===id;
    b.setAttribute("aria-pressed",String(selected));
    if(selected) {
      const start=b.offsetLeft-tabs.offsetLeft;
      const end=start+b.offsetWidth;
      if(end<=tabs.clientWidth-12) tabs.scrollLeft=0;
      else if(start<tabs.scrollLeft+16||end>tabs.scrollLeft+tabs.clientWidth-18)
        tabs.scrollLeft=start-(tabs.clientWidth-b.offsetWidth)/2;
    }
  }
  render();
}
tabs.addEventListener("scroll",()=>tabs.classList.toggle("scrolled",tabs.scrollLeft>5),{passive:true});
function clearSearch() {
  search.value="";
  render();
  search.focus({preventScroll:true});
}
function openSheet(title) {
  stop();
  $("#sheet-title").textContent=title;
  content.replaceChildren();
  tools.replaceChildren();
  sheet.showModal();
  sheet.scrollTop=0;
}
function speedSetting() {
  return setting("Speed","speed",[["normal","Normal"],["slow","Slow"]]);
}
function setting(label,name,options) {
  const s=el("div","setting"), segment=el("div","segment");
  segment.setAttribute("role","group");
  segment.setAttribute("aria-label",label);
  for(const [id,text] of options) {
    const b=button("",text,()=>{
      stop();
      prefs[name]=id;
      write("prefs",prefs);
      for(const option of segment.children) option.setAttribute("aria-pressed",String(option===b));
    });
    b.setAttribute("aria-pressed",String(id===prefs[name]));
    segment.append(b);
  }
  s.append(el("span","",label),segment);
  return s;
}
function detail(item) {
  openSheet(topics.find(t=>t.id===item.category).en);
  tools.append(bookmark(item));
  for(const lang of [prefs.target,source()]) {
    const block=el("div","detail");
    const copy=button("copy","Copy "+readable[lang],async()=>{
      try {
        await navigator.clipboard.writeText(item[lang]);
        copy.replaceChildren(icon("check"),"Copied");
        setTimeout(()=>copy.replaceChildren(icon("copy"),"Copy"),1700);
      } catch {
        const selection=window.getSelection();
        selection.removeAllRanges();
        selection.selectAllChildren(block.querySelector(".target"));
        notify("Select Copy on your device.");
      }
    },"copy");
    copy.append("Copy");
    block.append(translation(item,lang),speaker(item,lang),copy);
    content.append(block);
  }
  if(item.note)content.append(el("p","usage",item.note));
  content.append(speedSetting());
}
function info(title,paragraphs) {
  const section=el("details"),summary=el("summary","",title);
  summary.append(icon("down"));
  section.append(summary,...paragraphs.map(str=>el("p","",str)));
  return section;
}
function showOfflineStatus() {
  const target=$("#offline-status");
  if(!target) return;
  target.classList.toggle("ready",isReady);
  target.replaceChildren(icon(isReady?"check":"download"),status);
}
function settings() {
  openSheet("Settings");
  const offline=el("div","setting"), message=el("span","inline");
  message.id="offline-status";
  offline.append(el("span","","Offline phrasebook"),message);
  const install=info("Add to home screen",[
    "iPhone or iPad · Open in Safari, tap Share, then Add to Home Screen.",
    "Android · Open in Chrome, tap the menu, then Install app or Add to Home screen.",
    "Open the installed app online once. Check that Offline phrasebook says Ready. For new sentences, download both directions under Translator."
  ]);
  if(installPrompt) install.append(button("","Install Bok",async()=>{
    await installPrompt.prompt(); installPrompt=null; sheet.close();
  }));
  const help=info("Pronunciation",[
    "Croatian · Capital letters mark the approximate stress. Read ah as in father, eh as in bed, ee as in see, oh as in go and oo as in moon.",
    "C sounds like ts, č and ć are close to ch, š is sh and ž is the s in vision. J sounds like y, đ and dž are close to English j. Lj and nj blend like the middle of million and canyon. Roll or tap r, which can form a syllable on its own.",
    "English · Slashes enclose a phonetic guide generated for US English. Tap play to hear it.",
    "Auto uses a matching device voice when possible. Offline uses a built-in synthetic voice. Both guides and speech are approximate."
  ]);
  const tips=info("Using Bok",[
    entries.length+" entries · Search either language, with or without accents. Switch the two languages to change what the play button reads.",
    "Tap a phrase to enlarge it or play either side. Bookmarks and settings stay in this browser."
  ]);
  const how=info("Translating sentences",[
    "The arrows swap English and Croatian. Type in the first language, then tap Translate. The first use downloads the files for that direction. Download both here before going offline.",
    "Translation runs on your device. Typed sentences aren’t saved or sent to a translation service. For custom text, audio uses a local device voice or the built-in voice.",
    "Whole phrasebook matches use the written translations. Other sentences use machine translation, which can miss details. Double-check anything important."
  ]);
  content.append(speedSetting(),setting("Voice","voice",[["auto","Auto"],["offline","Offline"]]),offline,translator.packs("settings"),install,how,help,tips);
  showOfflineStatus();
}
$("#preferences").onclick=settings;
$("#choose").onclick=()=>{
  openSheet("Topics");
  const grid=el("div"); grid.id="choose-list";
  topicButtons(grid);
  content.append(grid);
};
$("#close").onclick=()=>sheet.close();
sheet.addEventListener("click",e=>{if(e.target===sheet)sheet.close();});
let swipe;
sheet.addEventListener("touchstart",event=>{
  const p=event.touches[0];
  swipe=(event.touches.length===1 && !sheet.scrollTop && p.clientY-sheet.getBoundingClientRect().top<75)?p:null;
},{passive:true});
sheet.addEventListener("touchend",event=>{
  if(!swipe) return;
  const p=event.changedTouches[0];
  if(p.clientY-swipe.clientY>65 && Math.abs(p.clientX-swipe.clientX)<55) sheet.close();
  swipe=null;
},{passive:true});
sheet.addEventListener("close",()=>{
  stop(); note.hidden=true; translator.sync();
  if(note.parentElement===sheet) document.body.append(note);
});
$("#home").onclick=()=>{search.value="";setTopic("all");};
$("#swap").onclick=()=>{
  const b=$("#swap");
  b.classList.remove("pulse"); void b.offsetWidth; b.classList.add("pulse");
  prefs.target=source();
  write("prefs",prefs);
  showDirection();
  if(category==="translate"){stop();translator.direction();return;}
  const threshold=$("#top").getBoundingClientRect().bottom;
  const old=[...list.children].findIndex(n=>n.getBoundingClientRect().bottom>threshold);
  const previous=displayed;
  render(false);
  while(displayed<previous && displayed<matches.length) more();
  if(old>0 && list.children[old]) window.scrollBy(0,list.children[old].getBoundingClientRect().top-$("#top").getBoundingClientRect().bottom);
};
search.addEventListener("input",()=>render());
$("#clear").onclick=clearSearch;
$("#search-form").onsubmit=e=>{ e.preventDefault();search.blur(); };
document.addEventListener("keydown",e=>{
  if(sheet.open || e.ctrlKey || e.altKey || e.metaKey) return;
  if(category==="translate") {
    if(e.key==="Escape") {stop();$("#sentence").blur();}
    return;
  }
  if(e.key==="/" && document.activeElement!==search) { e.preventDefault(); search.focus();search.select(); }
  if(e.key==="Escape") {
    stop();
    if(search.value) { e.preventDefault();clearSearch(); }
    else search.blur();
  }
});
const back=$("#top-button");
window.addEventListener("scroll",()=>{back.hidden=window.scrollY<900;},{passive:true});
back.onclick=()=>window.scrollTo(0,0);
window.addEventListener("beforeinstallprompt",event=>{event.preventDefault();installPrompt=event;});

async function offlineFiles() {
  try {
    if(!("serviceWorker" in navigator)) throw Error();
    const registration=await navigator.serviceWorker.register("./sw.js");
    const pending=registration.installing;
    if(pending) pending.addEventListener("statechange",()=>{
      if(pending.state==="redundant" && !registration.active) {
        status="Retry online";showOfflineStatus();
      }
    });
    await navigator.serviceWorker.ready;
    // A ready worker only activates after every offline file has been cached.
    status="Ready"; isReady=true; showOfflineStatus();
  } catch { status="Unavailable";showOfflineStatus(); }
}
async function start() {
  showDirection();
  try {
    const [phrases,guide]=await Promise.all(["phrases.txt","english.json"].map(async path=>{
      const response=await fetch(path);
      if(!response.ok) throw Error(path);
      return path.endsWith(".json")?response.json():response.text();
    }));
    const data=parse(phrases,guide);
    entries=data.entries;
    const getTopic=id=>data.topics.find(topic=>topic.id===id);
    topics=[{id:"all",en:"All"},{id:"translate",en:"Translate"},getTopic("banter"),
      {id:"saved",en:"Saved"},getTopic("little"),...data.topics.filter(t=>!["banter","little"].includes(t.id))];
    topicButtons(tabs);
    route();
    window.addEventListener("hashchange",route);
    offlineFiles();
  } catch {
    empty.hidden=false;
    empty.replaceChildren(el("p","","Open online once to load the phrasebook."),button("","Try again",()=>location.reload()));
    status="Unavailable";
  }
}
start();
