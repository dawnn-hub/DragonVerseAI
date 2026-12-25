import {hexDistance} from "@shared/combatAI";
import type {InnVitals,TravelGuardian} from "@shared/expedition";
import {key,type Battle,type Setup} from "@shared/rulesEngine/battle";
import type {Trace} from "@shared/rulesEngine/resolution";

type Terrain=Record<string,number>;
type Guardians=NonNullable<Battle["guardians"]>;
type Site=Pick<Setup,"quest"|"zone"|"salt"|"levels"|"origin"|"rules">;
const round=6000;
function valid(g:TravelGuardian,now:number){
  if(!g||!Number.isSafeInteger(now)||!Number.isSafeInteger(g.savedAt)||!Number.isSafeInteger(g.until)||
    g.savedAt>now||now>=g.until||(g.until-g.savedAt)%round!==0||g.until-g.savedAt>9600*round||
    typeof g.id!=="string"||!/^guardian-.{1,200}-\d+$/.test(g.id)||
    !Number.isInteger(g.tier)||g.tier<4||g.tier>9||!Number.isSafeInteger(g.dc)||g.dc<1||
    !Number.isInteger(g.dealt)||g.dealt<0||g.dealt>=60||!Array.isArray(g.cells)||g.cells.length!==3)return false;
  return g.cells.every((cell,i)=>Number.isSafeInteger(cell?.q)&&Number.isSafeInteger(cell?.r)&&
    g.cells.slice(0,i).every(other=>hexDistance(cell,other)===1));
}

// A guardian occupies spaces without changing the underlying terrain,
// map revision, light or sight lines. Rebuild after expiry or dispelling.
export function guardianTerrain(b:Pick<Battle,"guardians"|"rules">,terrain:Terrain){
  if(b.rules.edition!=="2014"||!b.guardians?.length)return terrain;
  const ground={...terrain};
  for(const g of b.guardians)if(g.dealt<60&&g.rounds>0){
    for(const cell of g.cells)delete ground[key(cell)];
  }
  return ground;
}

export function leaveGuardians(b:Battle,now:number):TravelGuardian[]|undefined{
  if(b.rules.edition!=="2014"||!b.guardians?.length||!b.origin)return;
  const saved:TravelGuardian[]=[];
  for(const g of b.guardians){
    const elapsed=g.elapsedMs??0;
    if(!Number.isInteger(elapsed)||elapsed<0||elapsed>=round)continue;
    const savedAt=now-elapsed;
    const record={quest:b.quest,zone:b.zone,salt:b.salt,levels:[...b.levels],id:g.id,tier:g.tier,dc:g.dc,
      savedAt,until:savedAt+g.rounds*round,dealt:g.dealt,cells:g.cells.map(p=>({q:p.q+b.origin.q,r:p.r+b.origin.r}))};
    if(valid(record,now))saved.push(record);
  }
  return saved.length?saved:undefined;
}

export function carryGuardians(v:InnVitals,prior:InnVitals|null|undefined,now:number){
  const guardians=prior?.guardianEffects?.filter(g=>valid(g,now));
  if(guardians?.length)v.guardianEffects=guardians;
  else delete v.guardianEffects;
}

// Restore fixed world positions before placing any actors. If returning
// from an occupied origin or trapped pocket, never relocate the effect or
// create an encounter whose participants cannot reach each other.
export function enterGuardians(site:Site,saved:TravelGuardian[]|undefined,now:number,terrain:Terrain,
  minCells:number,component:(costs:Terrain)=>Terrain,events:Trace){
  const guardians:Guardians=[];
  let ground=terrain,available=terrain;
  if(site.rules.edition==="2014"&&Array.isArray(saved))for(const g of saved){
    if(!valid(g,now)||saved.filter(other=>other?.id===g.id).length!==1)continue;
    if(g.quest!==site.quest||g.zone!==site.zone||g.salt!==site.salt||JSON.stringify(g.levels)!==JSON.stringify(site.levels)){
      events.push({kind:"effect",message:"Guardian of Faith left behind on the previous map"});
      continue;
    }
    const cells=g.cells.map(p=>({q:p.q-site.origin.q,r:p.r-site.origin.r}));
    const candidate={...available};
    for(const p of cells)delete candidate[key(p)];
    const open=candidate["0,0"]&&cells.every(p=>available[key(p)])?component(candidate):undefined;
    if(!open||Object.keys(open).length<minCells){
      events.push({kind:"effect",message:"Guardian of Faith ends · no room at its original position"});
      continue;
    }
    const rounds=Math.ceil((g.until-now)/round),elapsedMs=rounds*round-(g.until-now);
    guardians.push({id:g.id,tier:g.tier,dc:g.dc,cells,dealt:g.dealt,rounds,elapsedMs});
    available=candidate;
    ground=open;
    events.push({kind:"effect",message:"Guardian of Faith continues at "+key(cells[0])+" · "+g.dealt+"/60 damage dealt"});
  }
  return {guardians,ground};
}
