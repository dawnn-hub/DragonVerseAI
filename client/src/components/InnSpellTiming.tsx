import {attackTriggers,attackTriggerText,type AttackTrigger,isAttackTrigger} from "@shared/rulesEngine/readyAttack";
import {inArea} from "@shared/rulesEngine/area";
import {useState} from "react";
import {Dialog,DialogContent,DialogTitle,DialogDescription} from "@/components/ui/dialog";
import {Button} from "@/components/ui/button";
import {hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {litOrInRange,forceCells,obscuredArea,obscureRadius,spread,traceCover,crossesWall} from "@shared/rulesEngine/cover";
import {beasts,summonLabel,summonForm,summonTraits,type Beast} from "@shared/rulesEngine/conjure";
import type {Battle,Command,ForceWall} from "@shared/rulesEngine/battle";

type Ready=NonNullable<Battle["readyOptions"]>[number];
export function ReadyMenu({options,busy,submit,focus}:{options:Ready[];busy:boolean;focus?:string;
  submit:(c:Extract<Command,{kind:"readySpell"}>)=>void}){
  const [index,pick]=useState(0);
  const [range,setRange]=useState(10);
  const [response,arm]=useState<"entry"|AttackTrigger|"afterMove"|"afterCast">("entry");
  const [healing,chooseHealing]=useState<"allyEntry"|"allyHit"|"allySpell"|"allySpellDown"|"auto">("allyEntry");
  const [open,toggle]=useState(false);
  const option=options[index]??options[0];
  if(!option)return null;
  const cure=option.spell==="cure wounds";
  const trigger=cure?(option.hitOnly?"allyHit":healing==="auto"?undefined:healing):response==="entry"?undefined:response;
  const distance=Math.min(option.range,range);
  return <>
    <Button size="sm" variant="outline" disabled={busy} onClick={()=>toggle(true)}>Ready spell · Action</Button>
    <Dialog open={open} onOpenChange={toggle}><DialogContent>
      <DialogTitle>Ready a spell</DialogTitle>
      <DialogDescription>{cure?(!trigger?"Automatically heal the first visible wounded companion entering reach.":
        trigger==="allySpellDown"?"Choose one living companion within reach who dropped to 0 HP from a visible enemy spell.":
        trigger==="allySpell"?"Choose one companion within reach who lost HP to a visible enemy spell. Passing keeps your reaction.":
        trigger==="allyHit"?"Choose whether to heal a companion or mount within reach after a visible enemy's weapon attack costs them HP on its turn.":
        "Choose whether to heal a visible wounded companion entering reach. Passing keeps your spell and reaction."):trigger==="afterMove"?"React after a visible enemy takes a step in range, even if already inside.":trigger==="afterCast"?"React after a visible enemy finishes casting a one-action spell in range. The enemy spell resolves first.":isAttackTrigger(trigger)?"React after a visible enemy in range "+attackTriggerText[trigger]+" on its turn.":"Cast now and use your reaction when a visible enemy enters the chosen range."}
        The spell expires at the start of your next turn. Losing concentration wastes the spell and its slot.</DialogDescription>
      {focus&&<p className="text-amber-500">This ends concentration on {focus}.</p>}
      <label>Spell and slot
        <select className="block bg-background border rounded w-full p-2 capitalize" value={index} onChange={e=>pick(Number(e.target.value))}>
          {options.map((s,i)=><option key={i} value={i}>{s.spell} · {s.tier?"Level "+s.tier:"Cantrip"}</option>)}
        </select>
      </label>
      {cure?<label>Healing trigger
        <select className="block bg-background border rounded w-full p-2" value={trigger??"auto"} onChange={e=>chooseHealing(e.target.value as typeof healing)}>
          {!option.hitOnly&&<option value="allyEntry">Ask when an ally enters reach</option>}
          <option value="allyHit">Ask when an ally loses HP to an attack</option>
          {!option.hitOnly&&<option value="allySpell">Ask when a companion loses HP to a spell</option>}
          {!option.hitOnly&&<option value="allySpellDown">Ask when a spell drops a companion to 0 HP</option>}
          {!option.hitOnly&&<option value="auto">Auto-heal on entry</option>}
        </select>
      </label>:<label>Trigger
        <select className="block bg-background border rounded w-full p-2" value={response} onChange={e=>arm(e.target.value as typeof response)}>
          <option value="entry">Enemy enters range</option>
          {attackTriggers.map(t=><option key={t} value={t}>Enemy {attackTriggerText[t]}</option>)}
          <option value="afterMove">After each enemy step in range</option>
          <option value="afterCast">After enemy casts a one-action spell</option>
        </select>
      </label>}
      <label>Trigger distance in feet
        <input className="block bg-background border p-2 rounded" type="number" min={5} max={option.range} step={5}
          value={distance} onChange={e=>setRange(Number(e.target.value))}/>
      </label>
      <Button disabled={busy||distance<5||distance%5!==0} onClick={()=>{
        toggle(false);submit({kind:"readySpell",spell:option.spell,tier:option.tier,range:distance,...(trigger?{trigger}:{})});
      }}>{cure?(!trigger?"Ready automatic healing":"Ready Cure Wounds"):"Ready "+option.spell}</Button>
    </DialogContent></Dialog>
  </>;
}

type Token={id?:string;name:string;position:Hex;friendly:boolean};
export function ZoneAim({origin,initial,tokens,spell,moving,close,submit,busy,focus,sight,tier=3,activeZone,distant}:{
  origin:Hex;initial:Hex;tokens:Token[];spell:string;moving:boolean;close:()=>void;tier?:number;submit:(to:Hex,beast?:Beast,wall?:ForceWall,flameBonus?:"fire"|"radiant",targets?:string[])=>void;
  busy:boolean;focus?:string;sight?:Battle["sight"];activeZone?:Battle["spellZone"];distant?:boolean}){
  const [beast,chooseBeast]=useState<Beast>("dire_wolf");
  const [shape,setShape]=useState<ForceWall>({shape:"sphere",radius:10});
  const wall=spell.toLowerCase()==="wall of force",summon=spell.toLowerCase()==="conjure animals";
  const square=["entangle","web"].includes(spell.toLowerCase());
  const name=spell.toLowerCase(),hail=name==="ice storm",flame=name==="flame strike";
  const slow=name==="slow";
  const [selected,pick]=useState<string[]>([]);
  const [bonus,chooseBonus]=useState<"fire"|"radiant">("fire");
  const blast=hail||flame||name==="shatter"||name==="fireball";
  const wide=["spike growth","hunger of hadar"].includes(spell.toLowerCase());
  const bolt=spell.toLowerCase()==="call lightning";
  const moon=spell.toLowerCase()==="moonbeam";
  const sphere=spell.toLowerCase()==="flaming sphere";
  const baseRange=slow?24:hail?60:name==="fireball"?30:wall||spell.toLowerCase()==="fog cloud"?24:spell.toLowerCase()==="entangle"?18:wide?30:sphere&&moving?6:moon&&!moving?24:12;
  const range=distant&&!moving?baseRange*2:baseRange;
  const [center,choose]=useState(hexDistance(origin,initial)<=range?initial:origin);
  const [view,pan]=useState(center);
  const cells=wall?forceCells(center,shape):[];
  const radius=obscureRadius(spell.toLowerCase(),tier);
  const obscured=obscuredArea(sight,center,spell.toLowerCase(),tier);
  const barrier=activeZone?.name==="wall of force"?activeZone:undefined;
  const open=(from:Hex,to:Hex)=>traceCover(sight,from,to)!=="total"&&(!barrier||!crossesWall(barrier,from,to));
  const splash=name==="fireball"?spread(sight,center,20,barrier?{spellZone:barrier,frame:{focus:{spellName:barrier.name}}}:undefined):undefined;
  const includesHex=(p:Hex)=>slow?inArea(origin,center,p,{type:"cube",size:40})&&open(center,p):blast?hexDistance(p,center)<=(flame||name==="shatter"?2:4)&&
    (open(center,p)||!!splash?.(p)):radius?obscured(p):wall?cells.some(h=>!hexDistance(h,p)):square?inArea(origin,center,p,{type:"square",size:20}):
    hexDistance(p,center)<=(wide?4:moon||sphere||bolt?1:0);
  const near=tokens.filter(t=>includesHex(t.position));
  const eligible=near.filter((t):t is Token&{id:string}=>!t.friendly&&!!t.id);
  const choices=eligible.filter(t=>selected.includes(t.id)).map(t=>t.id);
  const tile=sight?.rows[center.r-sight.r]?.[center.q-sight.q];
  // The server checks the entire pack at cast time. Screen the anchor here
  // against the same carried light, sight range and obstruction snapshots.
  const profile=summon?summonForm(beast):undefined;
  const summonAnchor=(p:Hex)=>open(origin,p)&&litOrInRange(sight,origin,p);
  const legal=hexDistance(origin,center)<=range&&(!(blast||slow||summon)||(!sight||!!tile&&tile!=="#")&&
    (summon?summonAnchor(center)&&near.length===0:open(origin,center)));
  return <Dialog open onOpenChange={open=>{if(!open)close()}}><DialogContent className="max-h-[95vh] overflow-y-auto">
    <DialogTitle className="capitalize">{bolt?"Aim ":moving?"Move ":"Place "}{spell}</DialogTitle>
    <DialogDescription>Choose a hex within {range*5} ft of {moving?bolt?"the storm center":sphere?"the sphere":"the beam":"you"}. {summon?"Choose an empty hex. The pack appears in visible free spaces nearby.":radius?"Obscures sight within "+radius*5+" ft and spreads around corners.":wall?"The invisible wall blocks attacks and movement. Panels run along the right edge of highlighted hexes in the selected direction.":"Amber hexes show the affected area."}
      {hail?" Dexterity save for half of "+(tier-2)+"d8 bludgeoning and 4d6 cold. Difficult terrain lasts through the end of your next turn. No concentration.":flame?" Dexterity save for half of "+(4+(bonus==="fire"?tier-5:0))+"d6 fire and "+(4+(bonus==="radiant"?tier-5:0))+"d6 radiant.":blast?" No concentration.":moving?bolt?" Calling a bolt takes an action.":sphere?" Choose a creature to ram or an empty hex to move. Costs a bonus action.":" Moving the beam takes an action.":focus?" Replaces "+focus+".":" Requires concentration."}</DialogDescription>
    {slow&&<fieldset><legend>Choose up to six enemies in the 40 ft cube ({choices.length}/6)</legend>
      {eligible.map(t=><label key={t.id} className="block">
        <input type="checkbox" checked={choices.includes(t.id)} disabled={choices.length>=6&&!choices.includes(t.id)}
          onChange={e=>pick(e.target.checked?[...choices,t.id]:choices.filter(id=>id!==t.id))}/>
        {" "+t.name+" ("+t.position.q+", "+t.position.r+")"}</label>)}
      {!eligible.length&&<p>Choose a center near an enemy.</p>}
    </fieldset>}
    {flame&&tier>5&&<label>Extra damage dice
      <select aria-label="Extra damage dice" value={bonus} onChange={e=>chooseBonus(e.target.value==="radiant"?"radiant":"fire")}>
        <option value="fire">Fire</option><option value="radiant">Radiant</option>
      </select></label>}
    {summon&&<fieldset className="flex flex-wrap gap-2"><legend>Choose a pack</legend>
      {beasts.map(id=><Button key={id} type="button" disabled={busy}
        variant={beast===id?"default":"outline"} aria-pressed={beast===id} onClick={()=>chooseBeast(id)}>
        {summonLabel(id,tier)}
      </Button>)}
    </fieldset>}
    {profile&&<p aria-live="polite" className="text-sm text-muted-foreground">
      {profile.name} · AC {profile.armorClass} · {profile.hitPoints} base HP · {profile.speed.walk} ft · {summonTraits(profile).join(" · ")}
      {profile.pounce&&<span className="block">After a straight 20 ft approach, a claw hit can knock the foe prone (DC {profile.pounce.dc} Strength) for a bonus bite.</span>}
    </p>}
    {wall&&<fieldset disabled={busy} className="flex gap-3 flex-wrap items-center text-sm"><legend>Wall shape</legend>
      {(["sphere","dome","panels"] as const).map(form=><Button size="sm" key={form}
        aria-pressed={form===shape.shape} variant={form===shape.shape?"default":"outline"}
        onClick={()=>setShape(form==="panels"?{shape:form,count:1,direction:0}:{shape:form,radius:10})}>{form}</Button>)}
      {shape.shape==="panels"?<>
        <label>Direction <select className="bg-background" value={shape.direction} onChange={e=>setShape({...shape,direction:Number(e.target.value)})}>
          {["E","SE","SW","W","NW","NE"].map((label,i)=><option key={label} value={i}>{label}</option>)}
        </select></label>
        <label>Panels <select className="bg-background" value={shape.count} onChange={e=>setShape({...shape,count:Number(e.target.value)})}>
          {Array.from({length:10},(_,i)=><option key={i} value={i+1}>{i+1} · {(i+1)*10} ft</option>)}
        </select></label>
        <Button size="sm" variant="outline" onClick={()=>pan(cells[cells.length-1])}>View far end</Button>
      </>:<label>Radius <select className="bg-background" value={shape.radius} onChange={e=>setShape({...shape,radius:e.target.value==="5"?5:10})}>
        <option value={5}>5 ft</option><option value={10}>10 ft</option>
      </select></label>}
    </fieldset>}
    <div className="relative w-[min(75vw,42vh,380px)] aspect-square mx-auto">
      {Array.from({length:121},(_,i)=>{
        const q=i%11-5,r=Math.floor(i/11)-5,to={q:view.q+q,r:view.r+r};
        if(Math.abs(q+r)>5)return null;
        const token=tokens.find(t=>hexDistance(t.position,to)===0);
        const affected=includesHex(to);
        const label=token?.name??(moving&&!hexDistance(origin,to)?bolt?"Storm":sphere?"Orb":"Beam":"");
        const tile=sight?.rows[to.r-sight.r]?.[to.q-sight.q];
        const disabled=hexDistance(origin,to)>range||tile==="#"||!!sight&&!tile||summon&&(!!token||!summonAnchor(to));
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
    {summon&&!legal&&<p role="alert">Choose a visible, unoccupied hex in range.</p>}
    {(blast||slow)&&!legal&&<p role="alert">Choose a center in range with a clear path.</p>}
    <p className="text-sm">{hexDistance(origin,center)*5} ft · {near.map(t=>t.name).join(", ")||"Empty area"}</p>
    {!summon&&(!wall||shape.shape!=="panels")&&!slow&&near.some(t=>t.friendly)&&<p className="text-amber-500">Your party is inside the area.</p>}
    <Button disabled={busy||!legal||slow&&!choices.length} onClick={()=>submit(center,summon?beast:undefined,wall?shape:undefined,flame&&tier>5?bonus:undefined,slow?choices:undefined)}>{moving?bolt?"Call another bolt":sphere?"Move or ram":"Move beam":"Cast "+spell}</Button>
  </DialogContent></Dialog>;
}
