import type {Battle,Command} from "@shared/rulesEngine/battle";

type Feature=Extract<Command,{kind:"feature"}>;

// The server sends the pool and half-HP ceilings, then verifies every
// allocation again against the locked battle before spending the action.
export async function divideLife(b:Battle,c:Feature):Promise<Feature|undefined>{
  const choice=b.features?.find(o=>o.id===c.id&&!o.reason)?.preserveLife;
  if(!choice||c.allocation||typeof document==="undefined")return c;
  const {pool,recipients}=choice;
  const dialog=document.createElement("dialog");
  dialog.className="m-auto w-[min(26rem,92vw)] max-h-[85vh] overflow-y-auto rounded-xl border border-amber-700 bg-stone-950 p-5 text-amber-50 backdrop:bg-black/70";
  dialog.setAttribute("aria-label","Preserve Life");
  const title=document.createElement("h2"),note=document.createElement("p");
  title.textContent="Preserve Life";
  title.className="text-xl font-serif";
  note.textContent="Divide up to "+pool+" HP within 30 ft. Each ally can reach half their maximum HP. Uses one action and one Channel Divinity.";
  note.className="my-3 text-sm text-amber-200";
  dialog.append(title,note);
  const inputs=recipients.map(({id,name,hp,cap})=>{
    const row=document.createElement("label"),input=document.createElement("input");
    row.className="flex items-center justify-between gap-2 py-2 border-b border-stone-700";
    input.type="number";
    input.inputMode="numeric";
    input.min="0";
    input.max=String(Math.min(pool,cap));
    input.placeholder="0";
    input.className="w-20 bg-stone-900 rounded border border-stone-500 p-2";
    row.append(name+" · "+hp+" HP · up to +"+input.max,input);
    dialog.append(row);
    return {id,input};
  });
  const status=document.createElement("p"),cancel=document.createElement("button"),confirm=document.createElement("button");
  status.className="mt-3";
  status.setAttribute("role","status");
  cancel.className="mt-4 mr-3 border border-stone-600 rounded px-3 py-2";
  cancel.textContent="Cancel";
  confirm.className="mt-4 bg-amber-800 rounded px-3 py-2 disabled:opacity-50";
  confirm.textContent="Restore HP";
  dialog.append(status,cancel,confirm);
  function update(){
    const allocation=inputs.filter(({input})=>input.valueAsNumber>0)
      .map(({id,input})=>({target:id,amount:input.valueAsNumber}));
    const remaining=pool-allocation.reduce((total,a)=>total+a.amount,0);
    const invalid=inputs.some(({input})=>!input.validity.valid);
    status.textContent=invalid?"Use whole HP within each limit.":remaining<0?"Reduce by "+(-remaining)+" HP.":remaining+" HP unassigned";
    confirm.disabled=invalid||remaining<0||!allocation.length;
    return allocation;
  }
  dialog.oninput=update;
  update();
  return new Promise(resolve=>{
    cancel.onclick=()=>dialog.close();
    confirm.onclick=()=>dialog.close("heal");
    dialog.onclose=()=>{
      const allocation=update();
      dialog.remove();
      resolve(dialog.returnValue==="heal"&&!confirm.disabled?{...c,allocation}:undefined);
    };
    document.body.append(dialog);
    dialog.showModal();
  });
}
