import {isHeroism,willingHeroism} from "@shared/rulesEngine/innHeroism";
import {isDarkvision} from "@shared/rulesEngine/innDarkvision";
import {isFreedomOfMovement} from "@shared/rulesEngine/innFreedom";
import type {Battle,Command} from "@shared/rulesEngine/battle";
import {hexDistance} from "@shared/combatAI";
import {coverBetween} from "@shared/rulesEngine/cover";

type Cast=Extract<Command,{kind:"cast"}>;

// The client only offers choices. The server rechecks each before payment.
export function recipientOptions(b:Battle,c:Cast){
  if(b.rules.edition!=="2014"||c.targets)return;
  const name=c.spell.toLowerCase().trim();
  const protection=name==="protection from poison",heroic=isHeroism(name);
  const darkvision=isDarkvision(name),freedom=isFreedomOfMovement(name),consent=heroic||darkvision||freedom;
  const ward=name==="death ward"||protection,beacon=name==="beacon of hope";
  const cure=name==="cure wounds"||name==="healing word";
  const mount=(b.mount?.hp||b.mount?.stable)&&(ward||beacon||darkvision||cure&&b.mount.hp<b.mount.maxHp)?b.mount:undefined;
  if(!mount&&!protection&&!consent&&(cure||!b.frame.party.length))return;
  const single=ward||cure||darkvision||freedom||heroic&&c.tier===1;
  const max=single?1:beacon?1+Number(!!mount)+b.frame.party.filter(a=>!b.summons?.ids.includes(a.id)).length:heroic?c.tier:name==="bless"?c.tier+2:name==="invisibility"?c.tier-1:0;
  if(max<2&&!single&&!beacon)return;
  const distant=b.effects?.["arcane:metamagic"]===2;
  const range=name==="healing word"?(distant?120:60):beacon||name==="bless"?(distant?60:30):(distant?30:5);
  const allies=[...b.frame.party,...(mount?[{id:"inn-mount",position:mount.position,currentHp:mount.hp,conditions:[]}]:[])];
  const recipients=[{id:"player",label:"You",reason:""},...allies.map(a=>{
    const feet=hexDistance(b.position,a.position)*5;
    const label=a.id==="inn-mount"?mount!.name+(mount!.stable?" · stable at 0 HP":mount!.venom?" · paralyzed":""):b.initiative.combatants.find(t=>t.id===a.id)?.name??a.id;
    const reason=b.deathSaves?.[a.id]?.dead?"Dead":freedom&&b.summons?.ids.includes(a.id)?"Choose a recruit":
      (!single||heroic)&&b.summons?.ids.includes(a.id)?"Summon will disappear":
      consent&&!willingHeroism(a)?"Cannot consent":
      feet>range?"Out of range":coverBetween(b,b.position,a.position)==="total"?"Total cover":"";
    return {id:a.id,label:label+" · "+feet+" ft",reason};
  })];
  return {max,range,recipients,single};
}

// Send a stable condition identity. A delayed spell must not remove a
// different poison just because the target's conditions changed order.
export function activePoisons(b:Battle,target:string){
  const holder=target==="player"?b.frame:b.frame.party.find(a=>a.id===target);
  return (holder?.conditions??[]).filter(c=>c.id==="poisoned"&&c.duration!==0)
    .map(({id,name,source})=>({id,name,source}));
}

// Run inside the Inn command queue. Cancellation sends no request and
// retries reuse the confirmed IDs even if the roster is subsequently sorted.
export async function chooseRecipients(b:Battle,c:Cast):Promise<Cast|undefined>{
  const spell=c.spell.toLowerCase().trim().replace(/[-_]/g," ");
  if(typeof document!=="undefined"&&b.rules.edition==="2014"&&b.frame.temp>0&&c.keepTemp===undefined&&
    (spell==="armor of agathys"||spell==="false life"))
    return chooseTemporaryHP(b.frame.temp,c,spell);
  const options=recipientOptions(b,c);
  if(!options||typeof document==="undefined")return c;
  const {max,range,recipients,single}=options;
  const dialog=document.createElement("dialog");
  dialog.className="m-auto w-[min(26rem,92vw)] max-h-[85vh] overflow-y-auto rounded-xl border border-amber-700 bg-stone-950 p-5 text-amber-50 backdrop:bg-black/70";
  dialog.setAttribute("aria-label",c.spell+" targets");
  const title=document.createElement("h2");
  title.textContent=c.spell+" · Level "+c.tier;
  title.className="text-xl font-serif";
  const note=document.createElement("p");
  note.className="my-3 text-sm text-amber-200";
  note.textContent="Choose up to "+max+" within "+range+" ft."+
    ((!single||isHeroism(spell))&&b.frame.focus?" This ends "+b.frame.focus.spellName+".":"");
  if(isHeroism(spell))note.textContent+=" Recruits accept this spell while conscious. Temporary HP refresh at the start of each recipient’s turn.";
  if(isDarkvision(spell)||isFreedomOfMovement(spell))note.textContent="Choose one willing, conscious creature within "+range+" ft.";
  dialog.append(title,note);
  const boxes=recipients.map(({id,label,reason})=>{
    const row=document.createElement("label");
    row.className="flex gap-3 items-center py-2 border-b border-stone-700";
    const box=document.createElement("input");
    box.type=single?"radio":"checkbox";
    if(single)box.name="inn-spell-recipient";
    box.value=id;
    box.checked=id===c.target&&!reason;
    row.append(box,label+(reason?" · "+reason:""));
    dialog.append(row);
    return box;
  });
  const protection=c.spell.trim().toLowerCase()==="protection from poison";
  const poison=document.createElement("select");
  poison.setAttribute("aria-label","Poison to neutralize");
  poison.className="w-full p-2 bg-stone-900 text-amber-50 rounded";
  if(protection){
    note.textContent="Choose one creature within "+range+" ft. Neutralize one poison and protect the target for an hour.";
    dialog.append(poison);
  }
  let previousTarget:string|undefined;
  let choices:ReturnType<typeof activePoisons>=[];
  const cancel=document.createElement("button"),cast=document.createElement("button");
  cancel.className="mt-4 mr-3 border border-stone-600 rounded px-3 py-2";
  cancel.textContent="Cancel";
  cast.className="mt-4 bg-amber-800 rounded px-3 py-2 disabled:opacity-50";
  dialog.append(cancel,cast);
  const selection=()=>boxes.filter(box=>box.checked).map(box=>box.value);
  const refresh=()=>{
    const targets=selection(),count=targets.length;
    if(protection&&previousTarget!==targets[0]){
      previousTarget=targets[0];
      choices=previousTarget?activePoisons(b,previousTarget):[];
      poison.hidden=choices.length<2;
      poison.replaceChildren(new Option("Neutralize one at random",""));
      choices.forEach((effect,i)=>{
        const label=effect.source==="inn-spider-venom"?"Giant Spider venom and paralysis":
          effect.name+" · "+effect.source;
        poison.add(new Option(label,String(i)));
      });
    }
    boxes.forEach((box,i)=>box.disabled=!!recipients[i].reason||!single&&!box.checked&&count>=max);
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
      const restore=protection&&poison.value!==""?choices[Number(poison.value)]:undefined;
      resolve(dialog.returnValue==="cast"&&targets.length?
        {...c,target:targets[0],...(single?{}:{targets}),...(restore?{restore}:{})}:undefined);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}

// Accepting a new pool replaces its predecessor. Keeping the previous
// points still spends the cast, so provide a separate no-cost exit.
function chooseTemporaryHP(current:number,c:Cast,spell:"armor of agathys"|"false life"):Promise<Cast|undefined>{
  const dialog=document.createElement("dialog");
  dialog.className="m-auto w-[min(25rem,92vw)] rounded-xl border border-amber-700 bg-stone-950 p-5 text-amber-50 backdrop:bg-black/70";
  const frost=spell==="armor of agathys";
  dialog.setAttribute("aria-label",frost?"Armor of Agathys":"False Life");
  const text=document.createElement("p");
  const bonus=4+5*(c.tier-1);
  text.textContent="You have "+current+" temporary HP. "+(frost?"Only the new "+5*c.tier+
    " points grant this cast’s cold damage.":"False Life rolls 1d4 + "+bonus+".")+
    " Both casting options spend a spell slot.";
  dialog.append(text);
  for(const [value,label] of [["replace","Cast and replace"],["keep","Cast and keep existing HP"],["cancel","Cancel"]]){
    const button=document.createElement("button");
    button.className="mt-3 block w-full rounded border border-amber-700 p-2";
    button.textContent=label;
    button.onclick=()=>dialog.close(value);
    dialog.append(button);
  }
  return new Promise(resolve=>{
    dialog.onclose=()=>{
      dialog.remove();
      const choice=dialog.returnValue;
      resolve(choice==="keep"||choice==="replace"?{...c,keepTemp:choice==="keep"}:undefined);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
