import {useState,useEffect} from "react";
import {describe} from "@shared/rulesEngine/resolution";
import type {StrikeResult} from "@shared/rulesEngine/strike";

type Entry=Pick<StrikeResult,"round"|"slot"|"hp"|"events">;
async function post(path:string,body:object){
  const response=await fetch("/api/"+path,{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body),signal:AbortSignal.timeout(10000)});
  const data=await response.json();
  if(!response.ok) throw new Error(data.message||"Unable to load rolls");
  return data;
}

export function RollSharing({characterId}:{characterId:string}){
  const [open,setOpen]=useState(false);
  const [code,setCode]=useState("");
  const [draft,setDraft]=useState("");
  const [watch,setWatch]=useState("");
  const [entries,setEntries]=useState<Entry[]>([]);
  const [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false);
  async function invite(action:string){
    setBusy(true);
    setNotice("");
    try{
      const result=await post("threshold/"+characterId+"/roll-invite",{action});
      setCode(result.code??"");
    }catch{setNotice("Could not check sharing. Reopen to try again.")}
    finally{setBusy(false)}
  }
  useEffect(()=>{
    if(!open||!watch) return;
    let stopped=false,timer:number;
    async function refresh(){
      try{
        const data=await post("watch-strikes",{code:watch});
        if(stopped) return;
        setEntries(data);
        timer=window.setTimeout(refresh,2000);
      }catch(e){
        if(stopped) return;
        setWatch("");
        setEntries([]);
        setNotice(e instanceof Error?e.message:"Unable to load rolls");
      }
    }
    refresh();
    return ()=>{stopped=true;clearTimeout(timer)};
  },[open,watch]);
  const button="rounded border border-amber-700 px-3 py-1 hover:bg-amber-900 disabled:opacity-50";
  return <details className="mx-4 mt-2 rounded-lg border border-amber-700/60 bg-stone-950/90 text-amber-100 px-4 py-2 text-sm"
    onToggle={e=>{setOpen(e.currentTarget.open);if(e.currentTarget.open) void invite("status")}}>
    <summary className="cursor-pointer font-semibold">Share or watch weapon rolls</summary>
    <p className="text-stone-300 my-2">Signed-in friends with your code can see your next weapon rolls and target HP for four hours, even after you leave the inn. Stop sharing here at any time.</p>
    <div className="flex gap-3 items-center flex-wrap">
      {code&&<code className="select-all text-amber-300">{code}</code>}
      <button className={button} disabled={busy} onClick={()=>invite(code?"stop":"start")}>{code?"Stop sharing":"Create watch code"}</button>
    </div>
    <form className="flex gap-2 my-3 flex-wrap" onSubmit={e=>{
      e.preventDefault();setEntries([]);setNotice("");setWatch(watch?"":draft.trim().toLowerCase());
    }}>
      <input className="rounded bg-stone-800 px-2 py-1 w-64" aria-label="Friend’s watch code" placeholder="Friend’s watch code"
        disabled={!!watch} value={draft} onChange={e=>setDraft(e.target.value)}/>
      <button className={button} disabled={!draft.trim()}>{watch?"Stop watching":"Watch rolls"}</button>
    </form>
    {notice&&<p role="status">{notice}</p>}
    {watch&&!entries.length&&<p>Waiting for the first weapon roll…</p>}
    <div className="max-h-80 overflow-auto" aria-live="polite">
      {entries.map((entry,i)=><article key={i} className="border-t border-amber-900 py-2">
        <strong>Round {entry.round} · Attack {entry.slot+1} · Target {entry.hp} HP</strong>
        {entry.events.map((event,j)=><p className={event.kind==="roll"?"text-amber-300":"text-stone-200"} key={j}>{describe(event)}</p>)}
      </article>)}
    </div>
  </details>;
}
