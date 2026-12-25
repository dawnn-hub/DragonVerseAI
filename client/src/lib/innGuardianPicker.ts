import {getHexNeighbors,hexDistance} from "@shared/combatAI";
import {key,type Battle,type Command} from "@shared/rulesEngine/battle";

type Cast=Extract<Command,{kind:"cast"}>;

// The server supplies legal orientations for the current revision. Decode
// them locally so changing the selection never spends a slot or rolls dice.
export function guardianChoices(b:Battle,tier:number){
  if(b.rules.edition!=="2014"||!b.features?.some(o=>o.id==="ward:guardian:"+tier&&!o.reason))return [];
  const sites=b.features.find(o=>o.guardianChoices)?.guardianChoices??[];
  return sites.map(([q,r,mask])=>{
    const center={q,r};
    const adjacent=getHexNeighbors(q,r);
    const directions=adjacent.flatMap((p,d)=>{
      if(!(mask&(1<<d)))return [];
      const command:Cast={kind:"cast",spell:"Guardian of Faith",tier,target:"ground",center,guardianDirection:d};
      return [{label:key(p)+" and "+key(adjacent[(d+1)%6]),command}];
    });
    return {center,distance:5*hexDistance(b.position,center),directions};
  }).filter(s=>s.directions.length).sort((a,b)=>a.distance-b.distance);
}

export async function pickGuardian(b:Battle,tier:number):Promise<Cast|undefined>{
  const sites=guardianChoices(b,tier);
  if(!sites.length||typeof document==="undefined")throw Error("No available Guardian of Faith placement");
  const dialog=document.createElement("dialog");
  dialog.className="m-auto w-[min(26rem,92vw)] max-h-[85vh] overflow-y-auto rounded-xl border border-amber-700 bg-stone-950 p-5 text-amber-50 backdrop:bg-black/70";
  dialog.setAttribute("aria-label","Guardian of Faith");
  const heading=document.createElement("h2"),note=document.createElement("p");
  heading.className="text-xl font-serif";
  heading.textContent="Guardian of Faith · Level "+tier;
  note.className="mt-2 text-sm text-amber-200";
  note.textContent="You ("+key(b.position)+") · Choose three open hexes. The guardian stays in place and guards within 10 ft.";
  dialog.append(heading,note);
  function select(label:string){
    const caption=document.createElement("label"),list=document.createElement("select");
    caption.className="block mt-3";caption.append(label,list);
    list.className="block w-full mt-1 bg-stone-900 text-amber-50 p-2";
    dialog.append(caption);
    return list;
  }
  const anchor=select("Anchor hex (q, r)"),orientation=select("Other occupied hexes");
  sites.forEach((s,i)=>anchor.add(new Option(key(s.center)+" · "+s.distance+" ft",String(i))));
  function refresh(){
    orientation.replaceChildren();
    sites[Number(anchor.value)].directions.forEach((d,i)=>orientation.add(new Option(d.label,String(i))));
  }
  anchor.onchange=refresh;
  refresh();
  const cancel=document.createElement("button"),confirm=document.createElement("button");
  cancel.textContent="Cancel";confirm.textContent="Cast";
  cancel.className="mt-4 mr-3 border border-stone-600 rounded px-3 py-2";
  confirm.className="mt-4 bg-amber-800 rounded px-3 py-2";
  dialog.append(cancel,confirm);
  return new Promise(resolve=>{
    cancel.onclick=()=>dialog.close();
    confirm.onclick=()=>dialog.close("confirm");
    dialog.onclose=()=>{
      dialog.remove();
      resolve(dialog.returnValue==="confirm"?
        sites[Number(anchor.value)].directions[Number(orientation.value)].command:undefined);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
