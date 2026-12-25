// Shared text processing for the browser and the preflight checks.
export function fold(value) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"")
    .replace(/đ/g,"d").replace(/[’'ʼ]/g,"").replace(/wi[\s-]?fi/g,"wifi")
    .replace(/check[\s-]?(in|out)\b/g,"check$1").replace(/e[\s-]mail/g,"email")
    .replace(/[^a-z0-9€]+/g," ").trim();
}
export function spoken(phrase, language) {
  // Avoid reading out grammatical notes.
  const text=phrase[language].replace(/\s*\([^)]*\)/g,"").replace(/…/g,"").trim();
  if (language==="hr") return text.replace(/Wi-Fi/gi,"vaj faj").replace("SIM kartice","sim kartice").replace("e-poruku","e poruku");
  return text.replace(/[’]/g,"'").replace(/ATM/g,"A T M").replace(/SIM cards/g,"sim cards");
}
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
    const [en,hr,sound,extra=""]=line.split("|");
    const id=fold(en).replaceAll(" ","-");
    const fields=[fold(en),fold(hr)];
    const alt=fold(hr.replace(/đ/gi,"dj"));
    if (!fields.includes(alt)) fields.push(alt);
    const aliases=fold(extra);
    const all=fields.join(" ")+" "+aliases;
    entries.push({id,category:category.id,en,hr,sound,ipa:guide[id]||"",fields,aliases,all});
  }
  return {topics,entries};
}
export function lookup(entries, raw, category, saved) {
  const query=fold(raw), words=query.split(" ");
  const hits=[];
  for (const item of entries) {
    if (category==="saved" ? !saved.has(item.id) : category!=="all" && category!==item.category) continue;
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
  return hits.map(h=>h.item);
}
