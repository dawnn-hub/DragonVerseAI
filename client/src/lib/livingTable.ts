// Keep visual variation independent of encounter rolls and map traversal order.
export function treeModel(kind:string,q:number,r:number){
  let n=Math.imul(q+71,0x9e3779b1)^Math.imul(r-47,0x85ebca6b);
  n=Math.imul(n^(n>>>16),0x7feb352d);
  n=(n^(n>>>15))>>>0;
  const frame=kind==="tree_dead"?2:kind==="tree_pine"?1:n%4===0?3:0;
  return {frame,flip:!!(n&16),height:(frame===1?86:72)+((n>>>8)%24),
    tint:[0xffffff,0xe8f3ed,0xffedd3,0xe5e3cb][(n>>>6)%4]};
}

type Point={x:number;y:number};
// Only a foreground silhouette that meets the projected miniature needs clearing.
export function modelOpacity(x:number,y:number,width:number,height:number,party:Point[]){
  let opacity=1;
  for(const p of party){
    const rise=y-p.y+16;
    if(y<=p.y||rise>=height+10)continue;
    const span=width*(rise<height*.25 ? .18 : .46);
    const overlap=Math.min((span+10-Math.abs(x-p.x))/16,(height+10-rise)/20);
    opacity=Math.min(opacity,1-.62*Math.max(0,Math.min(1,overlap)));
  }
  return opacity;
}
