import assert from "node:assert/strict";
let cookie = "";
async function request(path, body, expected = 200, method = body ? "POST" : "GET") {
  const res = await fetch("http://127.0.0.1:5123/api/" + path, {
    method,
    headers: {cookie, "Content-Type": "application/json"},
    body: typeof body === "string" ? body : JSON.stringify(body)
  });
  cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
  const data = await res.json();
  console.log(path, res.status);
  assert.equal(res.status, expected, JSON.stringify(data).slice(0,200));
  return data;
}
await request("auth/register", "{", 400);
await request("auth/register", {email: `smoke-${Date.now()}@example.org`, password: "temporary123"});
await request("auth/user");
const hero = await request("characters", {name: "Test", race: "Human", class: "Fighter", level: 3, spells: { known: ["Light"] }});
const patched = await request("characters/" + hero.id, {spells: {prepared: []}}, 200, "PATCH");
assert.deepEqual(patched.spells.known, ["Light"]);
const {session,map} = await request("solo-sessions", {characterId: hero.id});
assert.ok(map.layout.length);
const path = "solo-sessions/" + session.id;
await request(path);
await request(path + "/party", {npcClass:"Cleric", name:"Clara"});
const short = await request(path + "/short-rest", {hitDiceToSpend:1});
const long = await request(path + "/long-rest", {});
for (const rest of [short, long]) {
  if (rest.interrupted) {
    console.log("Rest interrupted by an encounter");
    assert.ok(rest.message);
  } else {
    assert.equal(rest.success, true);
    assert.equal(rest.classResources.secondWind.current, 1);
    assert.equal(rest.classResources.actionSurge.current, 1);
  }
}
const saved = await request(path);
assert.equal(saved.currentMap.id, map.id);
assert.equal(saved.session.classResources.secondWind.current, 1);
if (!long.interrupted) assert.equal(saved.session.currentHp, saved.session.maxHp);
const party = await request(path + "/party");
assert.equal(party.length, 1);
assert.equal(party[0].npcClass.toLowerCase(), "cleric");
const zone = await request("trade/characters/" + hero.id + "/zone-state");
assert.equal(zone.zone_id, "bunny-berry-hills");
await request("trade/characters/" + hero.id + "/hexes");

const inn = "threshold/" + hero.id;
const before = await request(inn);
await request("characters/"+hero.id+"/quests/accept", {
  questId:"silk", name:"Spinner", objectives:[{id:"silk",type:"collect",target:"Spider Silk",count:2}]
});
const claim = {claimId:crypto.randomUUID(),questId:"silk",xp:15,gold:7,combat:false,
  items:[1,2].map(n=>({id:"test-"+n,name:"Spider Silk",type:"quest",quantity:1}))};
const results = await Promise.all([request(inn+"/rewards",claim),request(inn+"/rewards",claim)]);
assert.equal(results.filter(r=>r.alreadyClaimed).length,1);
const after = await request(inn);
assert.equal(after.character.experience,before.character.experience+15);
assert.equal(after.session.gold,before.session.gold+7);
assert.equal(after.character.activeQuests[0].objectives[0].current,2);
assert.equal(after.character.inventory.filter(i=>i.name==="Spider Silk").length,2);
