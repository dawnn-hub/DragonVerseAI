import {currentSpeed, dragCost, freedomMoving, key, mobileDash, playerMoveActor, reachable, stillFighting, type Battle} from "@shared/rulesEngine/battle";
import {crossesForce} from "@shared/rulesEngine/cover";
import {active, cannotAct} from "@shared/rulesEngine/resolution";
import {getHexNeighbors} from "@shared/combatAI";
import {MONSTER_REGISTRY} from "@shared/innMonsters";
import type {Character} from "@shared/schema";
import {approachesFear, observer} from "./battleVision";
import {dead} from "./firstAid";
import {spikeTerrain} from "./spellZones";

type Hex = Battle["position"];
type Walker = Pick<Character,"id"|"race">;
const sizeRank = {Tiny: 0, Small: 1, Medium: 2, Large: 3, Huge: 4, Gargantuan: 5};
const halflings = new Set(["halfling", "lightfoot-halfling", "stout-halfling", "ghostwise-halfling",
  "mark-of-healing-halfling", "mark-of-hospitality-halfling"]);
const smallAncestries = new Set(["gnome", "forest-gnome", "rock-gnome", "deep-gnome", "svirfneblin",
  "goblin", "kobold", "grung", "fairy", "autognome"]);
const ancestryKey = (name?: string | null) => name?.trim().toLowerCase().replace(/[ _]+/g,"-") ?? "";

// The 2014 Inn uses separate 5-foot hexes. A walker may cross its
// allies' spaces, but it cannot choose one as the destination.
function friendlySpaces(battle: Battle, ignoreMount = false): Set<string> {
  const squares = battle.frame.party.filter(ally => !dead(battle, ally.id) &&
    (ally.currentHp > 0 || !battle.summons?.ids.includes(ally.id))).map(ally => key(ally.position));
  const mount = battle.mount;
  if (!ignoreMount && mount && !mount.riding && (mount.hp > 0 || mount.stable)) squares.push(key(mount.position));
  return new Set(squares);
}

export function movementOccupancy(battle: Battle, hero: Walker) {
  const mount = battle.mount?.riding ? battle.mount : undefined;
  const canCross = battle.rules.edition === "2014" && !battle.grip;
  const transit = canCross ? friendlySpaces(battle) : new Set<string>();
  const foes = battle.frame.enemies.filter(enemy => stillFighting(battle, enemy));
  const race = ancestryKey(hero.race);
  const halfling = halflings.has(race);
  const wild = battle.wild?.form && MONSTER_REGISTRY[battle.wild.form];
  const riderSize = wild ? sizeRank[wild.size] : halfling || smallAncestries.has(race)
    ? sizeRank.Small : sizeRank.Medium;
  const size = mount ? (mount.large ? sizeRank.Large : sizeRank.Medium) : riderSize;
  const blocked = new Set<string>();
  for (const enemy of foes) {
    const definition = battle.monsters.find(monster => monster.id === enemy.id);
    const form = definition && MONSTER_REGISTRY[definition.template];
    const difference = form ? sizeRank[form.size] - size : 0;
    const square = key(enemy.position);
    // The controlled mount moves under its own size and speed. It cannot
    // borrow its rider's Nimbleness or Mobile.
    if (canCross && (Math.abs(difference) >= 2 || (!mount && !wild && halfling && difference > 0))) {
      transit.add(square);
    } else blocked.add(square);
  }
  for (const square of blocked) transit.delete(square);
  return {transit, blocked};
}

export function returnFromSharedHex(battle: Battle, terrain: Record<string,number>) {
  const entry = battle.walkEntry;
  const mount = battle.mount?.id === battle.walkMountId ? battle.mount : undefined;
  delete battle.walkEntry;
  delete battle.walkMountId;
  if (!entry) return;
  const from = battle.position;
  const paired = !!mount && key(mount.position) === key(from);
  // A mount that fell mid-crossing used the same hex as its rider.
  // Both return together when another creature occupies that hex.
  const occupied = friendlySpaces(battle, paired);
  for (const enemy of battle.frame.enemies) if (stillFighting(battle, enemy)) occupied.add(key(enemy.position));
  if (!occupied.has(key(from))) return;
  const landing = [entry, ...getHexNeighbors(from.q,from.r)].find(pos =>
    terrain[key(pos)] && !occupied.has(key(pos)) && !crossesForce(battle,from,pos));
  if (landing) {
    battle.position = landing;
    if (paired) mount.position = {...landing};
  }
  return landing;
}

export function occupiedMovementCost(ground: number, occupied: boolean) {
  return ground && occupied ? Math.max(10, ground) : ground;
}

export function playerRoutes(battle: Battle, terrain: Record<string, number>, hero: Walker) {
  const ids = active(battle.frame.conditions);
  const extra = (ids.has("prone") ? 5 : 0) + dragCost(battle);
  const mover = playerMoveActor(battle);
  const mobile = mobileDash(battle) || freedomMoving(battle,mover);
  const {transit, blocked} = movementOccupancy(battle,hero);
  const ground = spikeTerrain(battle, terrain, mover);
  const costs = extra || mobile || transit.size
    ? Object.fromEntries(Object.entries(ground).map(([hex, cost]) => [
        hex, cost ? (mobile ? 5 : occupiedMovementCost(cost, transit.has(hex))) + extra : 0,
      ]))
    : ground;
  const occupied = [
    ...battle.frame.enemies.filter(enemy => blocked.has(key(enemy.position))),
    ...battle.frame.party.filter(ally => ally.currentHp > 0 && !transit.has(key(ally.position))),
  ].map(actor => actor.position);
  if ((battle.mount?.hp || battle.mount?.stable) && !battle.mount.riding && !transit.has(key(battle.mount.position)))
    occupied.push(battle.mount.position);

  const walker = observer(battle);
  const afraid = battle.rules.edition === "2014" && ids.has("frightened");
  const blockedByFear = (from: Hex, to: Hex) => afraid && approachesFear(battle, walker, from, to, hero.id);
  const blockedEdge = (from: Hex, to: Hex) => crossesForce(battle, from, to) || blockedByFear(from, to);
  return {
    cells: reachable(battle.position, costs, occupied, currentSpeed(battle) - battle.movement, blockedEdge, transit),
    blockedByFear,
  };
}

/** Keep the Inn's highlight and command on the same weighted paths.
 * Only return destination costs. Interrupted movement is still adjudicated per edge. */
export function playerMoveOptions(battle: Battle, terrain: Record<string, number>, hero: Walker) {
  const ids = active(battle.frame.conditions);
  if (battle.phase !== "player" || !battle.frame.hp || battle.smite || cannotAct(ids) ||
      ["restrained", "grappled", "petrified", "surprised"].some(id => ids.has(id)) ||
      battle.mount?.riding && (battle.mount.stable || battle.mount.prone || currentSpeed(battle)<=0)) return {};
  const {cells, blockedByFear} = playerRoutes(battle, terrain, hero);
  const choices: Record<string, number> = {};
  for (const cell of cells) if (!blockedByFear(battle.position, cell.pos)) choices[key(cell.pos)] = cell.cost;
  return choices;
}
