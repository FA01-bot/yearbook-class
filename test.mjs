import { seats, order, ids } from "./public/model.mjs";
import { init, act, project, blank } from "./engine.mjs";
import assert from "node:assert/strict";
import test from "node:test";
const make = (b, s, row, type, data) => ({
  round: b.rounds.length,
  epoch: 1,
  id: crypto.randomUUID(),
  rev: row.rev[s],
  seat: s,
  type,
  ...data,
});
const receipt = "123456789abc";
test("32 reproducible permutations", () => {
  const list = seats.map((s) => order(ids, s, 1));
  assert.equal(new Set(list.map((a) => a.join())).size, 32);
  for (const [j, a] of list.entries()) {
    assert.deepEqual(a, order(ids, seats[j], 1));
    assert.deepEqual(
      [...a].sort((a, b) => a - b),
      ids,
    );
  }
});
test("6880 choices, private tallies, locks, shortlist, final and tie", () => {
  const b = init();
  for (const s of seats) {
    const row = blank(s);
    const doIt = (type, args) => act(b, row, make(b, s, row, type, args));
    for (const i of order(ids, s, 1))
      doIt("vote", { i, value: i === 0 ? "later" : i < 30 ? "yes" : "no" });
    assert.throws(() => doIt("lock", { receipt }));
    doIt("vote", { i: 0, value: "yes" });
    assert(!project(b, s, row, "").rounds.at(-1).tally);
    doIt("lock", { receipt });
    assert.throws(() => doIt("vote", { i: 5, value: "no" }));
    if (s !== "32") {
      assert(project(b, s, row, "").blocked);
      assert.equal(project(b, s, row, receipt).rounds[0].tally[0], +s);
    }
  }
  assert.equal(b.rounds[1].pool.length, 30);
  for (let j = 0; j < 3; j++)
    for (const s of seats) {
      const row = blank(s);
      const picks =
        j === 0 ? ids.slice(0, 10) : j === 1 ? [0, 1, +s % 2 ? 2 : 3] : [2];
      for (const i of picks) act(b, row, make(b, s, row, "select", { i }));
      act(b, row, make(b, s, row, "lock", { receipt }));
    }
  assert.deepEqual(b.rounds.at(-1).best, [0, 1, 2]);
});
