import {getHexNeighbors,hexDistance,type CombatPosition as Hex} from "@shared/combatAI";
import {charmedBy,key,playerSlowed,type Battle,type Command} from "@shared/rulesEngine/battle";
import {coverBetween} from "@shared/rulesEngine/cover";

type Choice={action:string;destination:string;command:Command};

// Cast within range of the caster. Subsequent movement instead uses the
// server's reachable destinations from the weapon, even beyond cast range.
export function weaponChoices(b:Battle,tier?:number):Choice[]{
  if(b.rules.edition!=="2014")return [];
  const choices:Choice[]=[];
  const name=(id:string)=>{
    const a=b.frame.enemies.find(e=>e.id===id);
    const label=b.monsters.find(m=>m.id===id)?.name??id;
    return a?label+" ("+key(a.position)+")":label;
  };
  if(!tier){
    const menu=b.features?.find(o=>o.id==="command-weapon");
    for(const id of menu?.weaponChoices??[]){
      const match=/^spiritual:(-?\d+),(-?\d+)(?::(.+))?$/.exec(id);
      if(match)choices.push({action:match[3]?name(match[3]):"Move only",destination:match[1]+","+match[2],
        command:{kind:"feature",id}});
    }
    return choices;
  }
  const distance=b.effects?.["arcane:metamagic"]===2?24:12;
  const open=(p:Hex)=>{
    const tile=b.sight?.rows[p.r-b.sight.r]?.[p.q-b.sight.q];
    return (!b.sight||!!tile&&tile!=="#")&&hexDistance(b.position,p)<=distance&&coverBetween(b,b.position,p)!=="total";
  };
  const add=(center:Hex,target="ground")=>choices.push({action:target==="ground"?"Place without attacking":name(target),
    destination:key(center),command:{kind:"cast",spell:"Spiritual Weapon",tier,target,center}});
  for(const a of b.frame.enemies){
    if(a.currentHp<=0||charmedBy(b,b.frame,a.id)||playerSlowed(b)&&b.attacked)continue;
    for(const p of [a.position,...getHexNeighbors(a.position.q,a.position.r)])
      if(open(p)&&coverBetween(b,p,a.position)!=="total")add(p,a.id);
  }
  // Nearest first, so placing on your own hex needs no scrolling.
  const spaces:Hex[]=[];
  for(let q=-distance;q<=distance;q++)for(let r=-distance;r<=distance;r++){
    const p={q:b.position.q+q,r:b.position.r+r};
    if(open(p))spaces.push(p);
  }
  spaces.sort((x,y)=>hexDistance(b.position,x)-hexDistance(b.position,y)).forEach(p=>add(p));
  return choices;
}

export async function pickWeapon(b:Battle,tier?:number):Promise<Command|undefined>{
  const choices=weaponChoices(b,tier);
  if(!choices.length||typeof document==="undefined")throw Error("No available Spiritual Weapon destination");
  const dialog=document.createElement("dialog");
  dialog.className="m-auto w-[min(26rem,92vw)] max-h-[85vh] overflow-y-auto rounded-xl border border-amber-700 bg-stone-950 p-5 text-amber-50 backdrop:bg-black/70";
  dialog.setAttribute("aria-label","Spiritual Weapon");
  const heading=document.createElement("h2"),note=document.createElement("p");
  heading.className="text-xl font-serif";
  heading.textContent="Spiritual Weapon · "+(tier?"Level "+tier:"Move up to 20 ft");
  note.className="mt-2 text-sm text-amber-200";
  note.textContent="You ("+key(b.position)+")"+(b.spiritualWeapon?
    " · Weapon ("+key(b.spiritualWeapon.position)+") · "+(tier?"Replaces current weapon":b.spiritualWeapon.rounds+" rounds remaining"):"");
  dialog.append(heading,note);
  function select(label:string){
    const caption=document.createElement("label"),list=document.createElement("select");
    caption.className="block mt-3";caption.append(label,list);
    list.className="block w-full mt-1 bg-stone-900 text-amber-50 p-2";
    dialog.append(caption);
    return list;
  }
  const action=select("Target"),position=select("Weapon hex (q, r)");
  for(const text of new Set(choices.map(c=>c.action)))action.add(new Option(text,text));
  function refresh(){
    position.replaceChildren();
    choices.forEach((c,i)=>{if(c.action===action.value)position.add(new Option(c.destination,String(i)))});
  }
  action.onchange=refresh;
  refresh();
  const cancel=document.createElement("button"),confirm=document.createElement("button");
  cancel.textContent="Cancel";confirm.textContent=tier?"Cast":"Command";
  cancel.className="mt-4 mr-3 border border-stone-600 rounded px-3 py-2";
  confirm.className="mt-4 bg-amber-800 rounded px-3 py-2";
  dialog.append(cancel,confirm);
  return new Promise(resolve=>{
    cancel.onclick=()=>dialog.close();
    confirm.onclick=()=>dialog.close("confirm");
    dialog.onclose=()=>{
      dialog.remove();
      resolve(dialog.returnValue==="confirm"?choices[Number(position.value)].command:undefined);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
