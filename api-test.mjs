import assert from "node:assert/strict";
import { order, ids, seats } from "./public/model.mjs";
const base = "http://127.0.0.1:" + (process.env.TEST_PORT || 28803);
const read = async (path) => (await fetch(base + "/api/" + path)).json();
const post = async (a) =>
  fetch(base + "/api/action", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: base,
      "X-View": a.receipt || "",
    },
    body: JSON.stringify(a),
  });
const send = async (a) => {
  const res = await post(a);
  assert.equal(res.status, 200);
  return res.json();
};
assert.equal((await read("state?seat=1")).version, 0);
for (let round = 1; round <= 3; round++) {
  await Promise.all(
    seats.map(async (seat) => {
      const initial = await read("state?seat=" + seat);
      const r = initial.rounds.at(-1);
      assert.equal(initial.rounds.length, round);
      assert(!r.tally);
      const action = (type, rev, data) => ({
        type,
        rev,
        seat,
        id: crypto.randomUUID(),
        round,
        epoch: 1,
        ...data,
      });
      const pool = round === 1 ? r.pool : ids.slice(0, round === 2 ? 10 : 3);
      let rev = 0;
      for (const i of pool) {
        const a = action(round === 1 ? "vote" : "select", rev++, {
          i,
          value: i < 30 ? "yes" : "no",
        });
        const reply = await send(a);
        if (rev === 1) {
          await send(a);
          assert.equal(reply.rounds.at(-1).rev[seat], 1);
          const bad = await post({ ...a, id: crypto.randomUUID() });
          assert.equal(bad.status, 409);
          await bad.text();
        }
      }
      const locked = await send(
        action("lock", rev, {
          receipt: crypto.randomUUID().replaceAll("-", "").slice(0, 12),
        }),
      );
      if (locked.rounds.length === round) assert(locked.rounds.at(-1).tally);
    }),
  );
  const h = await read("home");
  assert.equal(h.history.length, round);
  if (round < 3) assert.equal(h.locked.length, 0);
  else assert.deepEqual(h.history.at(-1).best, [0, 1, 2]);
  console.log("PASS class round", round);
}
