// A listener can benefit once, when it actually spends a Hit Die.
export function songDie(bard:number,edition:"2014"|"2024"){
  return edition!=="2014"||bard<2?0:bard>=17?12:bard>=13?10:bard>=9?8:6;
}
export function sing<T extends {spent:number;currentHp:number;maxHp:number}>(before:number,after:T,sides:number,die:(sides:number)=>number){
  if(!sides||after.spent<=before||after.currentHp<=0)return after;
  return {...after,currentHp:Math.min(after.maxHp,after.currentHp+die(sides))};
}
