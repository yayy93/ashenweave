import assert from "node:assert/strict";
import { test } from "node:test";
import { loadMap } from "../../apps/server/src/maps/mapRepository.ts";
import { Player } from "../../apps/server/src/schema.ts";
import { MovementSystem, type InputSource } from "../../apps/server/src/systems/movement.ts";
import { TravelSystem } from "../../apps/server/src/systems/travel.ts";
import { TravelTickets, type Arrival } from "../../apps/server/src/travel/travelTickets.ts";

const ARRIVAL: Arrival = { toMap: "travel-test-east", toSpawn: "west", name: "Wanderer 7", characterId: "royal-guard", appearance: "{}", facing: "right" };

test("a travel ticket grants its arrival once, on its own map, before it expires", () => {
  const tickets = new TravelTickets(1000);
  const ticket = tickets.issue(ARRIVAL, 0);
  assert.deepEqual(tickets.redeem(ticket, "travel-test-east", 500), ARRIVAL);
  assert.equal(tickets.redeem(ticket, "travel-test-east", 600), undefined, "reused");

  const late = tickets.issue(ARRIVAL, 0);
  assert.equal(tickets.redeem(late, "travel-test-east", 1001), undefined, "expired");

  const elsewhere = tickets.issue(ARRIVAL, 0);
  assert.equal(tickets.redeem(elsewhere, "travel-test-west", 10), undefined, "other map");
  assert.equal(tickets.redeem(elsewhere, "travel-test-east", 20), undefined, "spent by the failed attempt");

  for (const bogus of [undefined, 42, {}, "not-a-ticket"]) assert.equal(tickets.redeem(bogus, "travel-test-east", 0), undefined);
});

test("expired tickets are cleared out as new ones are issued", () => {
  const tickets = new TravelTickets(1000);
  tickets.issue(ARRIVAL, 0);
  tickets.issue(ARRIVAL, 0);
  tickets.issue(ARRIVAL, 5000);
  assert.equal(tickets.size, 1);
});

test("players standing in an open exit depart, once each; closed exits do nothing", () => {
  const west = loadMap("travel-test-west").world;
  const travel = new TravelSystem(west);
  const players = new Map([["a", { x: 2, y: 3 }], ["b", { x: 11.5, y: 3 }]]);
  assert.deepEqual(travel.step(players).map((d) => [d.sessionId, d.exit.name]), [["b", "to-east"]]);
  assert.deepEqual(travel.step(players), [], "b already departing");
  assert.equal(travel.isDeparting("b"), true);

  players.get("a")!.x = 11;  // the exit's edge counts
  assert.deepEqual(travel.step(players).map((d) => d.sessionId), ["a"]);

  travel.removePlayer("b");
  assert.equal(travel.isDeparting("b"), false);

  const outskirts = loadMap("watchtower-outskirts").world;
  const closed = outskirts.exits.find((e) => e.name === "eastern-road")!;
  const atClosed = new Map([["c", { x: closed.x + closed.width / 2, y: closed.y + closed.height / 2 }]]);
  assert.deepEqual(new TravelSystem(outskirts).step(atClosed), []);
});

test("a frozen player ignores input and stops moving", () => {
  const { world } = loadMap("travel-test-west");
  const system = new MovementSystem(world.collision);
  const items = Array.from({ length: 10 }, () => ({ dx: 1, dy: 0 }));
  const source: InputSource = { get size() { return items.length; }, take: (n) => items.splice(0, n) };
  const player = new Player({ x: 2, y: 3, name: "p", isMoving: true, facing: "right", characterId: "royal-guard", appearance: "{}", heading: 0, hp: 100, maxHp: 100, dead: false, stamina: 100, guarding: false });
  const players = new Map([["p", player]]);
  system.addPlayer("p");
  system.freeze("p");
  system.step(players, () => source, 0.05);
  assert.deepEqual({ x: player.x, y: player.y, isMoving: player.isMoving, queued: items.length }, { x: 2, y: 3, isMoving: false, queued: 0 });
});
