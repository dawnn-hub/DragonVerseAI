import {useState} from "react";
import type {Character,ClassFeatures} from "@shared/schema";
import {classLevels} from "@shared/rulesEngine/character";
import {useQueryClient} from "@tanstack/react-query";

const cantrips=["Fire Bolt","Ray of Frost","Sacred Flame","Poison Spray","Chill Touch","Vicious Mockery","Acid Splash","Eldritch Blast"];
const arcanum=["Circle of Death","Finger of Death","Power Word Stun","Power Word Kill"];
const types=["aberration","beast","celestial","construct","dragon","elemental","fey","fiend","giant","humanoid","monstrosity","ooze","plant","undead"];
const terrains=["forest","coast","grassland","mountain","swamp","underdark"];

export function InnFeatureChoices({hero,locked}:{hero:Character;locked:boolean}){
  const {ranger=0,sorcerer=0,warlock=0}=classLevels(hero);
  const query=useQueryClient();
  const [draft,setDraft]=useState<ClassFeatures|null>(null);
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  if(!ranger&&sorcerer<3&&warlock<2)return null;
  const data=draft??(hero.classFeatures as ClassFeatures|null)??{};
  const picks=data.selectedOptions??{};
  function select(name:string,label:string,values:string[],group?:string){
    const pact=name==="pactBoon";
    const current=pact?data.pactBoon:picks[name];
    return <label key={name} className="grid gap-1">{label}
      <select className="rounded bg-stone-900 p-2" value={current??""} onChange={e=>{
        const value=e.currentTarget.value;
        setDraft(pact?{...data,pactBoon:value}:{...data,selectedOptions:{...picks,[name]:value}});
        setMessage("");
      }}>
        <option value="">Unselected</option>
        {current&&!values.includes(current)&&<option>{current}</option>}
        {values.map(v=><option key={v} disabled={!!group&&v!==current&&Object.entries(picks).some(([k,s])=>k.startsWith(group)&&s===v)}>{v}</option>)}
      </select></label>;
  }
  function multiple(key:"metamagic"|"invocations",title:string,values:string[],limit:number){
    const selected=data[key]??[];
    return <fieldset className="grid gap-1"><legend>{title} · choose up to {limit}</legend>
      {[...new Set([...values,...selected])].map(v=><label key={v}>
        <input type="checkbox" checked={selected.includes(v)} disabled={!selected.includes(v)&&selected.length>=limit}
          onChange={e=>{setDraft({...data,[key]:e.target.checked?[...selected,v]:selected.filter(s=>s!==v)});setMessage("")}}/> {v}
      </label>)}</fieldset>;
  }
  async function save(){
    if(!draft||busy||locked)return;
    setBusy(true);
    try{
      const response=await fetch("/api/characters/"+hero.id+"/class-features",{method:"PATCH",
        headers:{"Content-Type":"application/json"},body:JSON.stringify({classFeatures:draft})});
      if(!response.ok)throw Error();
      await Promise.all(["threshold-session","/api/characters"].map(key=>query.invalidateQueries({queryKey:[key,hero.id]})));
      setDraft(null);setMessage("Character sheet saved.");
    }catch{setMessage("Unable to save. Try again.")}
    finally{setBusy(false)}
  }
  return <details className="mx-4 my-2 rounded border border-amber-800 p-3 text-sm text-amber-100">
    <summary className="cursor-pointer">Class choices · 2014 combat</summary>
    <fieldset disabled={busy||locked} className="mt-3 grid gap-3 sm:grid-cols-2">
      {ranger>0&&[1,6,14].map((n,i)=>ranger>=n&&select("favoredEnemy"+(i||""),"Favored Enemy "+(i+1),types,"favoredEnemy"))}
      {ranger>0&&[1,6,10].map((n,i)=>ranger>=n&&select("favoredTerrain"+(i||""),"Natural Explorer "+(i+1),terrains,"favoredTerrain"))}
      {sorcerer>=3&&multiple("metamagic","Metamagic",["Distant Spell","Quickened Spell","Subtle Spell","Extended Spell"],2+Number(sorcerer>=10)+Number(sorcerer>=17))}
      {warlock>=2&&multiple("invocations","Eldritch Invocations",["Agonizing Blast","Eldritch Spear","Armor of Shadows","Devil's Sight","Fiendish Vigor"],2+[5,7,9,12,15,18].filter(n=>warlock>=n).length)}
      {warlock>=3&&select("pactBoon","Pact Boon",["Pact of the Tome"])}
      {warlock>=3&&/tome/i.test(data.pactBoon??"")&&[1,2,3].map(i=>select("tome"+i,"Tome cantrip "+i,cantrips,"tome"))}
      {arcanum.map((spell,i)=>warlock>=11+2*i&&select("mysticArcanum"+(6+i),"Mystic Arcanum · level "+(6+i),[spell]))}
      <button type="button" className="rounded bg-amber-900 p-2 disabled:opacity-50" onClick={save} disabled={!draft}>Save to character sheet</button>
    </fieldset>
    <span role="status">{locked?"Finish your encounter to edit choices.":message}</span>
  </details>;
}
