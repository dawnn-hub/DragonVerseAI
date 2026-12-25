import type {Battle} from "@shared/rulesEngine/battle";
import type {TravelWeapon} from "@shared/expedition";
import type {Trace} from "@shared/rulesEngine/resolution";

// A floating weapon is neither a creature nor a concentration zone.
// Its map position and lifetime are independent of both.
const round=6000;
function valid(w:TravelWeapon,now:number){
  const duration=w.until-w.savedAt;
  return Number.isFinite(now)&&w.savedAt<=now&&now<w.until&&duration<=20*round&&duration%round===0&&
    Number.isInteger(w.tier)&&w.tier>=2&&w.tier<=9&&typeof w.source==="string"&&/^[a-z]{1,32}$/i.test(w.source)&&
    Number.isSafeInteger(w.position?.q)&&Number.isSafeInteger(w.position?.r);
}

export function leaveWeapon(b:Battle,now:number):TravelWeapon|undefined{
  const w=b.spiritualWeapon;
  if(!w||b.rules.edition!=="2014"||!b.origin)return;
  const elapsed=w.elapsedMs??0;
  if(!Number.isInteger(elapsed)||elapsed<0||elapsed>=round)return;
  const savedAt=now-elapsed;
  const record={quest:b.quest,zone:b.zone,salt:b.salt,levels:[...b.levels],tier:w.tier,source:w.source,
    savedAt,until:savedAt+w.rounds*round,position:{q:w.position.q+b.origin.q,r:w.position.r+b.origin.r}};
  return valid(record,now)?record:undefined;
}

export function enterWeapon(b:Battle,w:TravelWeapon,now:number,events:Trace){
  if(b.rules.edition!=="2014"||b.spiritualWeapon||!valid(w,now))return;
  if(w.quest!==b.quest||w.zone!==b.zone||w.salt!==b.salt||JSON.stringify(w.levels)!==JSON.stringify(b.levels)){
    events.push({kind:"effect",message:"Spiritual Weapon left behind on the previous map"});
    return;
  }
  const position={q:w.position.q-b.origin.q,r:w.position.r-b.origin.r};
  const tile=b.sight?.rows[position.r-b.sight.r]?.[position.q-b.sight.q];
  if(b.sight&&(!tile||tile==="#"))return;
  const rounds=Math.ceil((w.until-now)/round);
  b.spiritualWeapon={position,tier:w.tier,source:w.source,rounds,elapsedMs:rounds*round-(w.until-now)};
  events.push({kind:"effect",message:"Spiritual Weapon continues · "+rounds+" rounds remaining"});
}
