import {useState} from "react";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import type {Choice} from "@shared/rulesEngine/abilities";
import type {Command} from "@shared/rulesEngine/battle";

export function InnLayOnHands({choice,close,submit}:{choice:Choice;close:()=>void;
  submit:(request:Extract<Command,{kind:"lay"}>)=>void}){
  const {targets,modern}=choice.lay!;
  const left=choice.remaining??0;
  const [id,select]=useState(targets[0]?.id);
  const target=targets.find(t=>t.id===id);
  const [amount,heal]=useState(0);
  const [remedies,cure]=useState<number[]>([]);
  const cost=amount+remedies.length*5;
  const limit=Math.min(target?.missing??0,left-remedies.length*5);
  return <Dialog open onOpenChange={open=>{if(!open)close()}}>
    <DialogContent>
      <DialogTitle>Lay on Hands</DialogTitle>
      <DialogDescription>{choice.cost} · {left} points available. Each cure costs 5 points.
        {!modern&&" Choose healing or cures for this action."}</DialogDescription>
      <label>Touch <select className="bg-background" value={id} onChange={e=>{
        select(e.target.value);heal(0);cure([]);
      }}>{targets.map(t=><option key={t.id} value={t.id}>{t.name} · missing {t.missing} HP</option>)}</select></label>
      {target&&<>
        <label>HP to restore <input className="bg-background border w-20" type="number" min={0} max={limit}
          disabled={!target.missing||(!modern&&!!remedies.length)} value={amount}
          onChange={e=>heal(Number(e.target.value))}/></label>
        {target.remedies.map(({name,index,source})=><label key={index}>
          <input type="checkbox" checked={remedies.includes(index)}
            disabled={!remedies.includes(index)&&(cost+5>left||(!modern&&amount>0))}
            onChange={e=>cure(e.target.checked?[...remedies,index]:remedies.filter(i=>i!==index))}/>
          {" "}Remove {name} · {source}</label>)}
        <button className="border rounded p-2 disabled:opacity-50" disabled={!!choice.reason||!Number.isInteger(amount)||amount<0||amount>limit||!cost}
          onClick={()=>{close();submit({kind:"lay",target:id,amount,remedies})}}>Spend {cost} points</button>
      </>}
    </DialogContent>
  </Dialog>;
}
