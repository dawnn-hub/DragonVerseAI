import {currentSpeed, dragCost, key, mobileDash, reachable, stillFighting, type Battle} from "@shared/rulesEngine/battle";
import {crossesForce} from "@shared/rulesEngine/cover";
import {active, cannotAct} from "@shared/rulesEngine/resolution";
import {approachesFear, observer} from "./battleVision";
import {dead} from "./firstAid";
import {spikeTerrain} from "./spellZones";

type Hex = Battle["position"];

// The 2014 Inn uses separate 5-foot hexes. A walker may cross its
// allies' spaces, but it cannot choose one as the destination.
function friendlySpaces(battle: Battle): Set<string> {
  const squares = battle.frame.party.filter(ally => !dead(battle, ally.id) &&
    (ally.currentHp > 0 || !battle.summons?.ids.includes(ally.id))).map(ally => key(ally.position));
  const mount = battle.mount;
  if (mount && (mount.hp > 0 || mount.stable)) squares.push(key(mount.position));
  return new Set(squares);
}

export function allyTransit(battle: Battle): Set<string> {
  if (battle.rules.edition !== "2014" || battle.mount?.riding || battle.grip) return new Set();
  return friendlySpaces(battle);
}

export function returnFromSharedHex(battle: Battle) {
  const entry = battle.walkEntry;
  delete battle.walkEntry;
  if (!entry || !friendlySpaces(battle).has(key(battle.position))) return;
  battle.position = entry;
  return entry;
}

export function occupiedMovementCost(ground: number, occupied: boolean) {
  return ground && occupied ? Math.max(10, ground) : ground;
}

export function playerRoutes(battle: Battle, terrain: Record<string, number>, heroId: string) {
  const ids = active(battle.frame.conditions);
  const extra = (ids.has("prone") ? 5 : 0) + dragCost(battle);
  const mobile = mobileDash(battle);
  const transit = allyTransit(battle);
  const ground = spikeTerrain(battle, terrain);
  const costs = extra || mobile || transit.size
    ? Object.fromEntries(Object.entries(ground).map(([hex, cost]) => [
        hex, cost ? (mobile ? 5 : occupiedMovementCost(cost, transit.has(hex))) + extra : 0,
      ]))
    : ground;
  const occupied = [
    ...battle.frame.enemies.filter(enemy => stillFighting(battle, enemy)),
    ...battle.frame.party.filter(ally => ally.currentHp > 0 && !transit.has(key(ally.position))),
  ].map(actor => actor.position);
  if ((battle.mount?.hp || battle.mount?.stable) && !battle.mount.riding && !transit.has(key(battle.mount.position)))
    occupied.push(battle.mount.position);

  const walker = observer(battle);
  const afraid = battle.rules.edition === "2014" && ids.has("frightened");
  const blockedByFear = (from: Hex, to: Hex) => afraid && approachesFear(battle, walker, from, to, heroId);
  const blockedEdge = (from: Hex, to: Hex) => crossesForce(battle, from, to) || blockedByFear(from, to);
  return {
    cells: reachable(battle.position, costs, occupied, currentSpeed(battle) - battle.movement, blockedEdge, transit),
    blockedByFear,
  };
}

/** Keep the Inn's highlight and command on the same weighted paths.
 * Only return destination costs. Interrupted movement is still adjudicated per edge. */
export function playerMoveOptions(battle: Battle, terrain: Record<string, number>, heroId: string) {
  const ids = active(battle.frame.conditions);
  if (battle.phase !== "player" || !battle.frame.hp || battle.smite || cannotAct(ids) ||
      ["restrained", "grappled", "petrified", "surprised"].some(id => ids.has(id)) ||
      battle.mount?.riding && battle.mount.stable) return {};
  const {cells, blockedByFear} = playerRoutes(battle, terrain, heroId);
  const choices: Record<string, number> = {};
  for (const cell of cells) if (!blockedByFear(battle.position, cell.pos)) choices[key(cell.pos)] = cell.cost;
  return choices;
}
