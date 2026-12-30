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
for (let round = 1; round <= 1; round++) {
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
      const pool = r.pool;
      let rev = 0;
      for (const i of pool) {
        const a = action("vote", rev++, {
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
  assert.equal(h.history.length, 0);
  assert.equal(h.locked.length, 32);
  assert.equal(h.closed, false);
  assert.equal(h.round, 1);
  assert(h.endsAt > Date.now());
  console.log("PASS 32 sealed ballots, no early close");
}
