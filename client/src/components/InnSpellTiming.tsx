import {inArea} from "@shared/rulesEngine/area";
import {useState} from "react";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import type {Battle,Command} from "@shared/rulesEngine/battle";

type Ready=NonNullable<Battle["readyOptions"]>[number];
export function ReadyMenu({options,busy,submit,focus}:{options:Ready[];busy:boolean;focus?:string;
  submit:(c:Extract<Command,{kind:"readySpell"}>)=>void}){
  const [index,pick]=useState(0);
  const [range,setRange]=useState(10);
  const [open,toggle]=useState(false);
  const option=options[index]??options[0];
  if(!option)return null;
  const distance=Math.min(option.range,range);
  return <>
    <Button size="sm" variant="outline" disabled={busy} onClick={()=>toggle(true)}>Ready spell · Action</Button>
    <Dialog open={open} onOpenChange={toggle}><DialogContent>
      <DialogTitle>Ready a spell</DialogTitle>
      <DialogDescription>{option.spell==="cure wounds"?"Automatically spend your reaction on the first wounded ally entering reach.":"Cast now and use your reaction when a visible enemy enters the chosen range."}
        The spell expires at the start of your next turn. Losing concentration wastes the spell and its slot.</DialogDescription>
      {focus&&<p className="text-amber-500">This ends concentration on {focus}.</p>}
      <label>Spell and slot
        <select className="block bg-background border rounded w-full p-2 capitalize" value={index} onChange={e=>pick(Number(e.target.value))}>
          {options.map((s,i)=><option key={i} value={i}>{s.spell} · {s.tier?"Level "+s.tier:"Cantrip"}</option>)}
        </select>
      </label>
      <label>Trigger distance in feet
        <input className="block bg-background border p-2 rounded" type="number" min={5} max={option.range} step={5}
          value={distance} onChange={e=>setRange(Number(e.target.value))}/>
      </label>
      <Button disabled={busy||distance<5||distance%5!==0} onClick={()=>{
        toggle(false);submit({kind:"readySpell",spell:option.spell,tier:option.tier,range:distance});
      }}>{option.spell==="cure wounds"?"Ready automatic healing":"Ready "+option.spell}</Button>
    </DialogContent></Dialog>
  </>;
}

type Token={name:string;position:Hex;friendly:boolean};
export function ZoneAim({origin,initial,tokens,spell,moving,close,submit,busy,focus,sight,tier=3}:{
  origin:Hex;initial:Hex;tokens:Token[];spell:string;moving:boolean;close:()=>void;tier?:number;submit:(to:Hex,beast?:"dire_wolf"|"wolf")=>void;
  busy:boolean;focus?:string;sight?:Battle["sight"]}){
  const [beast,chooseBeast]=useState<"dire_wolf"|"wolf">("dire_wolf");
  const groups=Math.floor((tier-1)/2);
  const wall=spell.toLowerCase()==="wall of force",summon=spell.toLowerCase()==="conjure animals";
  const square=["entangle","web"].includes(spell.toLowerCase());
  const wide=["spike growth","hunger of hadar"].includes(spell.toLowerCase());
  const bolt=spell.toLowerCase()==="call lightning";
  const moon=spell.toLowerCase()==="moonbeam";
  const sphere=spell.toLowerCase()==="flaming sphere";
  const range=wall?24:spell.toLowerCase()==="entangle"?18:wide?30:sphere&&moving?6:moon&&!moving?24:12;
  const [center,choose]=useState(hexDistance(origin,initial)<=range?initial:origin);
  const [view,pan]=useState(center);
  const includesHex=(p:Hex)=>square?inArea(origin,center,p,{type:"square",size:20}):
    hexDistance(p,center)<=(wall?2:wide?4:moon||sphere||bolt?1:0);
  const near=tokens.filter(t=>includesHex(t.position));
  const legal=hexDistance(origin,center)<=range;
  return <Dialog open onOpenChange={open=>{if(!open)close()}}><DialogContent className="max-h-[95vh] overflow-y-auto">
    <DialogTitle className="capitalize">{bolt?"Aim ":moving?"Move ":"Place "}{spell}</DialogTitle>
    <DialogDescription>Choose a hex within {range*5} ft of {moving?bolt?"the storm center":sphere?"the sphere":"the beam":"you"}. {summon?"Choose an empty hex. The pack appears in visible free spaces nearby.":wall?"The transparent sphere blocks attacks and movement across its edge.":"Amber hexes show the affected area."}
      {moving?bolt?" Calling a bolt takes an action.":sphere?" Choose a creature to ram or an empty hex to move. Costs a bonus action.":" Moving the beam takes an action.":focus?" Replaces "+focus+".":" Requires concentration."}</DialogDescription>
    {summon&&<fieldset className="flex flex-wrap gap-2"><legend>Choose a pack</legend>
      {(["dire_wolf","wolf"] as const).map(id=><Button key={id} type="button" disabled={busy}
        variant={beast===id?"default":"outline"} aria-pressed={beast===id} onClick={()=>chooseBeast(id)}>
        {id==="wolf"?groups*8+" wolves · CR ¼":groups*2+" dire wolves · CR 1"}
      </Button>)}
    </fieldset>}
    <div className="relative w-[min(75vw,42vh,380px)] aspect-square mx-auto">
      {Array.from({length:121},(_,i)=>{
        const q=i%11-5,r=Math.floor(i/11)-5,to={q:view.q+q,r:view.r+r};
        if(Math.abs(q+r)>5)return null;
        const token=tokens.find(t=>hexDistance(t.position,to)===0);
        const affected=includesHex(to);
        const label=token?.name??(moving&&!hexDistance(origin,to)?bolt?"Storm":sphere?"Orb":"Beam":"");
        const tile=sight?.rows[to.r-sight.r]?.[to.q-sight.q];
        const disabled=hexDistance(origin,to)>range||tile==="#"||!!sight&&!tile;
        return <button key={i} disabled={disabled||busy} type="button" aria-label={label+" hex "+to.q+", "+to.r}
          title={label+" · "+hexDistance(origin,to)*5+" ft"} aria-pressed={!hexDistance(to,center)}
          onClick={()=>choose(to)} className={"absolute text-[10px] w-[8.7%] h-[9.8%] disabled:opacity-25 hover:brightness-150 "+
          (affected?"bg-amber-500 text-black":token?.friendly?"bg-emerald-800 text-white":token?"bg-red-900 text-white":"bg-slate-700 text-white")}
          style={{left:(45.6+(q+r/2)*9)+"%",top:(45+r*7.8)+"%",clipPath:"polygon(50% 0,100% 25%,100% 75%,50% 100%,0 75%,0 25%)"}}>
          {label.slice(0,4)||(!hexDistance(to,center)?"●":"")}
        </button>;
      })}
    </div>
    <div className="flex flex-wrap gap-2 justify-center">
      <Button variant="outline" size="sm" onClick={()=>pan(center)}>Center on selection</Button>
      <Button variant="outline" size="sm" onClick={()=>{pan(origin);choose(origin)}}>Reset view</Button>
    </div>
    <p className="text-sm">{hexDistance(origin,center)*5} ft · {near.map(t=>t.name).join(", ")||"Empty area"}</p>
    {near.some(t=>t.friendly)&&<p className="text-amber-500">Your party is inside the area.</p>}
    <Button disabled={busy||!legal||summon&&near.length>0} onClick={()=>submit(center,summon?beast:undefined)}>{moving?bolt?"Call another bolt":sphere?"Move or ram":"Move beam":"Cast "+spell}</Button>
  </DialogContent></Dialog>;
}
