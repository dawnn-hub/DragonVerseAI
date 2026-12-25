import type {Battle,Command} from "@shared/rulesEngine/battle";
import {hexDistance} from "@shared/combatAI";
import {coverBetween} from "@shared/rulesEngine/cover";

type Cast=Extract<Command,{kind:"cast"}>;

// The client only offers choices. The server rechecks each before payment.
export function recipientOptions(b:Battle,c:Cast){
  if(b.rules.edition!=="2014"||c.targets||!b.frame.party.length)return;
  const name=c.spell.toLowerCase().trim();
  const max=name==="bless"?c.tier+2:name==="invisibility"?c.tier-1:0;
  if(max<2)return;
  const distant=b.effects?.["arcane:metamagic"]===2;
  const range=name==="bless"?(distant?60:30):(distant?30:5);
  const recipients=[{id:"player",label:"You",reason:""},...b.frame.party.map(a=>{
    const feet=hexDistance(b.position,a.position)*5;
    const label=b.initiative.combatants.find(t=>t.id===a.id)?.name??a.id;
    const reason=b.deathSaves?.[a.id]?.dead?"Dead":b.summons?.ids.includes(a.id)?"Summon will disappear":
      feet>range?"Out of range":coverBetween(b,b.position,a.position)==="total"?"Total cover":"";
    return {id:a.id,label:label+" · "+feet+" ft",reason};
  })];
  return {max,range,recipients};
}

// Run inside the Inn command queue. Cancellation sends no request and
// retries reuse the confirmed IDs even if the roster is subsequently sorted.
export async function chooseRecipients(b:Battle,c:Cast):Promise<Cast|undefined>{
  const options=recipientOptions(b,c);
  if(!options||typeof document==="undefined")return c;
  const {max,range,recipients}=options;
  const dialog=document.createElement("dialog");
  dialog.className="m-auto w-[min(26rem,92vw)] max-h-[85vh] overflow-y-auto rounded-xl border border-amber-700 bg-stone-950 p-5 text-amber-50 backdrop:bg-black/70";
  dialog.setAttribute("aria-label",c.spell+" targets");
  const title=document.createElement("h2");
  title.textContent=c.spell+" · Level "+c.tier;
  title.className="text-xl font-serif";
  const note=document.createElement("p");
  note.className="my-3 text-sm text-amber-200";
  note.textContent="Choose up to "+max+" within "+range+" ft."+
    (b.frame.focus?" This ends "+b.frame.focus.spellName+".":"");
  dialog.append(title,note);
  const boxes=recipients.map(({id,label,reason})=>{
    const row=document.createElement("label");
    row.className="flex gap-3 items-center py-2 border-b border-stone-700";
    const box=document.createElement("input");
    box.type="checkbox";
    box.value=id;
    box.checked=id===c.target&&!reason;
    row.append(box,label+(reason?" · "+reason:""));
    dialog.append(row);
    return box;
  });
  const cancel=document.createElement("button"),cast=document.createElement("button");
  cancel.className="mt-4 mr-3 border border-stone-600 rounded px-3 py-2";
  cancel.textContent="Cancel";
  cast.className="mt-4 bg-amber-800 rounded px-3 py-2 disabled:opacity-50";
  dialog.append(cancel,cast);
  const selection=()=>boxes.filter(box=>box.checked).map(box=>box.value);
  const refresh=()=>{
    const count=selection().length;
    boxes.forEach((box,i)=>box.disabled=!!recipients[i].reason||!box.checked&&count>=max);
    cast.disabled=!count;
    cast.textContent="Cast · "+count+" selected";
  };
  dialog.onchange=refresh;
  refresh();
  return new Promise(resolve=>{
    cancel.onclick=()=>dialog.close();
    cast.onclick=()=>dialog.close("cast");
    dialog.onclose=()=>{
      dialog.remove();
      const targets=selection();
      resolve(dialog.returnValue==="cast"&&targets.length?{...c,target:targets[0],targets}:undefined);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
