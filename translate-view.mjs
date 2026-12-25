import * as mt from "./translate.mjs";
import {exactEntry,phraseMatches} from "./dictionary.mjs";

// This view shares the phrasebook's direction, speaker and speed preferences.
// Sentences and results only exist while this page is open.
export function createTranslator({$,el,icon,button,speaker,stop,notify,names,readable,prefs,entries,speedSetting,row}) {
  const pane=$("#translator"), field=$("#sentence"), run=$("#run"), result=$("#result");
  const output=$("#translated"), status=$("#mt-status");
  let sourceLang=prefs.target==="hr"?"en":"hr";
  let draft="", answer="", note="", guide="", origin="", exact=null, job=null, copyTimer;
  let progressText="", ready=false;
  const prep=mt.checkStorage().then(()=>{ready=true;refresh();});
  const choices=$("#meanings");
  let alternatives=[];
  function hideChoices() {
    choices.hidden=true;
    choices.replaceChildren();
  }

  function say(message) {
    status.textContent=message;
    status.hidden=!message;
  }
  function cancel() {
    if(!job)return;
    const controller=job;
    job=null;
    controller.abort();
    progressText="";
    say("");
    refresh();
  }
  function speech(text,lang) {
    const data={freeText:true,[lang]:text};
    const play=speaker(data,lang);
    play.setAttribute("aria-label","Play "+readable[lang]+" · "+text.slice(0,100));
    return play;
  }
  function drawAnswer() {
    result.hidden=!answer;
    output.textContent=answer;
    if(!answer)return;
    const target=prefs.target;
    $("#out-lang").textContent=names[target];
    $("#out-lang").lang=target;
    $("#out-kind").textContent=origin;
    output.lang=target;
    const hint=$("#translated-guide");
    hint.textContent=guide;
    hint.hidden=!guide;
    hint.classList.toggle("ipa",target==="en");
    const usage=$("#word-note");
    usage.textContent=note;
    usage.hidden=!note;
    $("#read-result").replaceChildren(speech(answer,target));
    $("#translation-speed").replaceChildren(speedSetting());
    clearTimeout(copyTimer);
    $("#copy-result").replaceChildren(icon("copy"));
  }
  function sizeField() {
    field.style.height="auto";
    field.style.height=Math.max(82,Math.min(field.scrollHeight+3,220))+"px";
  }
  function refresh(){
    const text=field.value.trim(), size=mt.bytesLeft([prefs.target]);
    const active=Boolean(job);
    const needs=ready && !exact && !alternatives.length && !active && size && mt.supported;
    run.disabled=active || !text || !ready || (!mt.supported && !exact && !alternatives.length);
    if(active) run.replaceChildren(progressText||"Preparing…");
    else if(needs) run.replaceChildren("Translate",icon("download"),el("span","pack-size",mt.mb(size)));
    else run.replaceChildren("Translate",icon("forward"));
    run.title=needs?"Download this language once and translate on this device":"Translate on this device";
    $("#erase").hidden=!field.value;
    $("#length").hidden=field.value.length<800;
    $("#length").textContent=field.value.length+"/1000";
    document.querySelectorAll(".pack-control").forEach(drawPackControl);
  }
  function syncText() {
    stop();
    draft=field.value;
    exact=exactEntry(entries(),draft.trim(),sourceLang);
    alternatives=exact?[]:phraseMatches(entries(),draft.trim(),sourceLang);
    sizeField();
    const sample=$("#read-source");
    sample.replaceChildren();
    if(draft.trim()) sample.append(speech(draft.trim(),sourceLang));
    refresh();
  }
  function edit() {
    hideChoices();
    if(job?.task==="sentence")cancel();
    answer=""; guide=""; note="";
    drawAnswer();
    if(!job)say("");
    syncText();
  }
  function direction(initial="") {
    const from=prefs.target==="hr"?"en":"hr";
    if(from!==sourceLang) {
      hideChoices();
      if(job?.task==="sentence") cancel();
      sourceLang=from;
      if(answer && answer.length<=field.maxLength) {
        const old=draft;
        field.value=answer;
        answer=old;
        if(!exact) origin=origin==="Original"?"Machine translation":"Original";
        guide=exact?(prefs.target==="hr"?exact.sound:"/"+exact.ipa+"/"):"";
      } else if(answer) {
        answer="";note="";guide="";
      }
      say("");
    }
    if(initial && field.value!==initial) {
      hideChoices();
      answer="";guide="";note="";
      field.value=initial;
      say("");
    }
    $("#type-label").textContent=names[from];
    $("#type-label").lang=from;
    field.lang=from;
    field.placeholder=from==="hr"?"Upišite rečenicu…":"Type a sentence…";
    drawAnswer();
    syncText();
  }
  function drawPackControl(box){
    box.replaceChildren();
    const bytes=mt.bytesLeft();
    if(!ready){box.append(el("span","","Checking…"));return;}
    if(!mt.supported) {
      box.append(el("span","unsupported","This browser supports phrase lookup only. Try an updated browser for sentences."));
      return;
    }
    if(job) {
      const line=el("div","transfer");
      line.append(el("span","",progressText||"Preparing…"),button("cancel-load","Cancel",cancel));
      box.append(line);
      return;
    }
    const label=box.dataset.location==="settings"?"Translator":"Offline translation";
    const row=el("div","transfer");
    row.append(el("span","",label));
    if(bytes) {
      const action=button("get-packs","",()=>begin("all"));
      action.setAttribute("aria-label","Download both translation directions · "+mt.mb(bytes));
      action.append(icon("download"),(bytes===mt.bytesLeft(["hr"])||bytes===mt.bytesLeft(["en"])?"Finish · ":"Both · ")+mt.mb(bytes));
      row.append(action);
    } else {
      const done=el("span","installed");
      done.append(icon("check"),mt.isPersistent()?"Ready":"This tab only");
      row.append(done);
    }
    box.append(row);
    if(box.dataset.location==="settings" && mt.hasAnyFiles()) {
      const remove=button("remove-packs","Remove language downloads",async()=>{
        try { await mt.clearPacks();refresh();notify("Language downloads removed."); }
        catch {notify("Unable to remove downloads.");}
      });
      box.append(remove);
    }
  }
  function packs(where) {
    const node=el("div","pack-control");
    node.dataset.location=where;
    drawPackControl(node);
    return node;
  }
  function errorMessage(error) {
    if(error.message==="offline" || !navigator.onLine && mt.bytesLeft([prefs.target]))
      return "Go online once to download the language files.";
    if(error.message==="worker" || error.message==="unsupported")
      return "Translation couldn’t start. Try a shorter sentence or an updated browser.";
    if(error.message==="empty")return "Try a different sentence.";
    if(["integrity","damaged","size","missing"].includes(error.message))return "A language file is missing or damaged. Tap again to repair it.";
    return "Download interrupted. Reconnect and tap again to resume.";
  }
  async function begin(task) {
    stop();
    if(job)return;
    const text=field.value.trim(), target=prefs.target;
    if(task==="sentence" && !text) return;
    field.blur();
    say("");
    if(task==="sentence" && alternatives.length) {
      choices.replaceChildren(...alternatives.map(entry=>row({...entry,localOnly:true})));
      choices.hidden=false;
      return;
    }
    if(task==="sentence" && exact) {
      answer=exact[target]; note=exact.note; origin="Phrasebook";
      guide=target==="hr"?exact.sound:"/"+exact.ipa+"/";
      drawAnswer();
      return;
    }
    const controller=job=new AbortController();
    controller.task=task;
    const {signal}=controller;
    let timer;
    function update(message) {
      if(job!==controller)return;
      progressText=message;
      clearTimeout(timer);
      timer=setTimeout(()=>{
        if(job!==controller)return;
        cancel();
        messageFailure("Timed out. Tap again to resume.");
      },90000);
      refresh();
    }
    function messageFailure(message) {
      if($("#sheet").open || pane.hidden)notify(message);
      else say(message);
    }
    try {
      await prep;
      if(signal.aborted)return;
      const langs=task==="all"?["hr","en"]:[target];
      update("Preparing…");
      await mt.install(langs,pct=>update("Downloading "+pct+"%"),signal);
      if(signal.aborted)return;
      if(task==="sentence") {
        update("Translating…");
        const textOut=await mt.translate(text,target,signal);
        if(signal.aborted)return;
        answer=textOut; origin="Machine translation";
        guide="";note="";
        drawAnswer();
      }
      if(!mt.isPersistent()) messageFailure("Storage is limited. Keep this tab open to use the downloaded files.");
    } catch(error) {
      if(!signal.aborted) {
        controller.abort();
        messageFailure(errorMessage(error));
      }
    } finally {
      clearTimeout(timer);
      if(job===controller) {
        job=null;
        progressText="";
        refresh();
      }
    }
  }
  $("#mt-controls").append(packs("panel"));
  $("#copy-result").onclick=async()=>{
    try {
      await navigator.clipboard.writeText(answer);
      $("#copy-result").replaceChildren(icon("check"));
      clearTimeout(copyTimer);
      copyTimer=setTimeout(()=>$("#copy-result").replaceChildren(icon("copy")),1500);
    } catch {
      window.getSelection().selectAllChildren(output);
      notify("Select Copy on your device.");
    }
  };
  $("#erase").onclick=()=>{field.value="";edit();field.focus();};
  run.onclick=()=>begin("sentence");
  field.oninput=edit;
  field.onkeydown=event=>{
    if(event.key==="Enter" && !event.shiftKey && !event.isComposing){
      event.preventDefault();
      if(!run.disabled) begin("sentence");
    }
  };
  window.addEventListener("resize",()=>{if(!pane.hidden)sizeField();});
  return {
    direction,packs,
    show(initial){pane.hidden=false;direction(initial);},
    hide(){pane.hidden=true;},
    sync(){if(!pane.hidden){drawAnswer();refresh();}}
  };
}
