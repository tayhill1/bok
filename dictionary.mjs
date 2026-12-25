// Shared text processing for the browser and the preflight checks.
export function fold(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"")
    .replace(/đ/g,"d").replace(/[’'ʼ]/g,"").replace(/wi[\s-]?fi/g,"wifi")
    .replace(/check[\s-]?(in|out)\b/g,"check$1").replace(/e[\s-]mail/g,"email")
    .replace(/[^a-z0-9€]+/g," ").trim();
}
export function spoken(phrase, language) {
  // Avoid reading out grammatical notes.
  const raw=phrase[language];
  const text=phrase.freeText?raw:raw.replace(/\s*\([^)]*\)/g,"").replace(/…/g,"").trim();
  if (language==="hr") return text.replace(/Wi-Fi/gi,"vaj faj").replace("SIM kartice","sim kartice").replace("e-poruku","e poruku")
    .replace("Darthu Plagueisu","Dartu Plejgisu").replace(/Minecraft/gi,"Majnkraft").replace(/^S \/ sa$/,"sa");
  return text.replace(/[’]/g,"'").replace(/\bATM\b/g,"A T M").replace(/SIM cards/g,"sim cards")
    .replace(/Darth Plagu(?:e)?is/gi,"Darth Play-gus");
}
// Cross-list existing prepositions and connectors without duplicating bookmarks.
const shortWords=new Set(["with","without","and","or","near","behind","in-front-of","next-to","before","after","here","there","i","you-informal","you-formal-or-plural","we","they-mixed-group","this","that","who","what","where","when","why","how","how-much"]);
export function parse(source,guide={}) {
  const topics=[], entries=[];
  let category;
  for (const line of source.trim().split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (line.startsWith("@")) {
      const [id,en,hr]=line.slice(1).split("|");
      topics.push(category={id,en,hr});
      continue;
    }
    const [en,hr,sound,extra="",note=""]=line.split("|");
    const id=fold(en).replaceAll(" ","-");
    const fields=[fold(en),fold(hr)];
    const alt=fold(hr.replace(/đ/gi,"dj"));
    if (!fields.includes(alt)) fields.push(alt);
    const aliases=fold(extra);
    const all=fields.join(" ")+" "+aliases;
    entries.push({id,category:category.id,en,hr,sound,note,ipa:guide[id]||"",fields,aliases,all});
  }
  return {topics,entries};
}
export function lookup(entries, raw, category, saved) {
  const query=fold(raw), words=query.split(" ");
  const hits=[];
  for (const item of entries) {
    if (category==="saved" ? !saved.has(item.id) : category!=="all" && category!==item.category && !(category==="little" && shortWords.has(item.id))) continue;
    if (query && !words.every(w=>item.all.includes(w))) continue;
    let rank=0;
    if (query) {
      const whole=(s,w)=>(" "+s+" ").includes(" "+w+" ");
      if (item.fields.includes(query)) rank=0;
      else if (item.fields.some(s=>s.startsWith(query+" "))) rank=1;
      else if (item.fields.some(s=>whole(s,query))) rank=2;
      else if (whole(item.aliases,query)) rank=3;
      else if (item.fields.some(s=>s.startsWith(query))) rank=4;
      else if (item.fields.some(s=>s.includes(query))) rank=5;
      else if (words.every(w=>whole(item.all,w))) rank=6;
      else rank=7;
    }
    hits.push({item,rank});
  }
  if(query)hits.sort((a,b)=>a.rank-b.rank);
  else if(category==="little") hits.sort((a,b)=>Number(a.item.category!=="little")-Number(b.item.category!=="little"));
  return hits.map(h=>h.item);
}
// Index complete phrases once per language. Keep short, ambiguous entries
// separate so "u" can show both "in" and "into", with usage examples.
function key(text) {
  return text.normalize("NFC").toLowerCase().trim().replace(/[’‘]/g,"'")
    .replace(/\s+/g," ").replace(/[.?!…]+$/u,"").trim().replace(/\bplaguis\b/g,"plagueis");
}
const dictionaries=new WeakMap();
function index(entries,lang) {
  if(!dictionaries.has(entries)) dictionaries.set(entries,{});
  const byLang=dictionaries.get(entries);
  if(byLang[lang])return byLang[lang];
  const exact=new Map(), loose=new Map(), qualified=new Map();
  function add(table,term,entry) {
    if(!term)return;
    if(!table.has(term)) table.set(term,[]);
    const matches=table.get(term);
    if(!matches.includes(entry))matches.push(entry);
  }
  for(const entry of entries) {
    const field=entry[lang];
    add(exact,key(field),entry);
    add(loose,fold(field),entry);
    if(lang==="hr")add(loose,fold(field.replace(/đ/gi,"dj")),entry);
    if(lang==="en")add(qualified,key(field.replace(/\s+\([^)]+\)$/,"")),entry);
  }
  return byLang[lang]={exact,loose,qualified};
}
export function phraseMatches(entries,raw,lang) {
  const wanted=key(raw);
  if(!wanted)return [];
  const {exact,loose,qualified}=index(entries,lang);
  const meanings=qualified.get(wanted);
  if(meanings?.length>1)return meanings;
  if(exact.has(wanted))return exact.get(wanted);
  if(!/^[a-zA-ZčćšđžČĆŠĐŽ'.,’?!\s-]+$/u.test(raw) || wanted.length<3)return [];
  return loose.get(fold(wanted))||[];
}
export function exactEntry(entries,raw,lang) {
  const matches=phraseMatches(entries,raw,lang);
  const target=lang==="en"?"hr":"en";
  return matches.length && matches.every(e=>e[target]===matches[0][target])?matches[0]:null;
}
