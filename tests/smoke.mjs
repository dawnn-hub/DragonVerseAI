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
