// Correct narrowly defined travel terms where the Croatian model sometimes
// loses "station" or "stop". Avoid rewriting multi-bus instructions.
export function travelTerms(source,translation) {
  let out=translation;
  const singleBus=(source.match(/\b(?:bus(?:es)?|coach(?:es)?)\b/gi)??[]).length===1;
  const place=source.match(/\bat (?:the |a |our |this |that )?(?:main )?(?:bus|coach) (station|terminal|stop)\b/i);
  if(singleBus && place && !/\b(?:our|this|that|main) (?:bus|coach)\b/i.test(place[0])){
    const destination=place[1].toLowerCase()==="stop"?"autobusnom stajalištu":"autobusnom kolodvoru";
    out=out.replace(/\b([Nn]a|[Uu]) (?:autobusu|autobusnoj luci|autobusni kolodvor|autobusnom stalištu|autobusnom stajališta)\b/u,
      (_,prep)=>(prep[0]===prep[0].toUpperCase()?"Na ":"na ")+destination);
  }
  if(singleBus && /\b(?:bus|coach) (?:station|terminal|stop)\b/i.test(source)) {
    out=out.replace(/\bnajbliži autobusna stanica\b/u,"najbliža autobusna stanica")
      .replace(/\bna glavnom autobusnim kolodvoru\b/u,"na glavnom autobusnom kolodvoru")
      .replace(/\bautobusnom sta(?:ja)?lišt(?:a|u)\b/u,"autobusnom stajalištu");
  }
  if(/\b(?:pharmacy|drugstore)\b/i.test(source) && !/\b(?:doctors?|physicians?|pharmacies|drugstores)\b/i.test(source)) {
    out=out.replace(/\bnajbližu ljekaru\b/u,"najbližu ljekarnu");
    if(/\b(?:to|into) (?:the |a )?(?:pharmacy|drugstore)\b/i.test(source))
      out=out.replace(/\bu ljekarne\b/u,"u ljekarnu");
  }
  return out;
}
