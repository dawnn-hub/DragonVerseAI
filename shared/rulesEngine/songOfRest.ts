// A listener can benefit once, when spending a Hit Die actually heals it.
export function songDie(bard:number,edition:"2014"|"2024"){
  return edition!=="2014"||bard<2?0:bard>=17?12:bard>=13?10:bard>=9?8:6;
}
export function sing<T extends {spent:number;currentHp:number;maxHp:number}>(before:number,after:T,sides:number,die:(sides:number)=>number,hpBefore=0){
  if(!sides||after.spent<=before||after.currentHp<=hpBefore)return after;
  return {...after,currentHp:Math.min(after.maxHp,after.currentHp+die(sides))};
}
