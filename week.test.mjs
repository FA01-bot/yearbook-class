import { ClassBook } from "./worker.mjs";
import { settle, init } from "./engine.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { DatabaseSync } from "node:sqlite";
test("extend existing deadline, restart, auto close and late votes", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 11, 30, 23, 30) });
  const db = new DatabaseSync(":memory:");
  let alarm;
  const ctx = {
    storage: {
      sql: {
        exec: (q, ...args) => ({ toArray: wrap(db.prepare(q).all(...args)) }),
      },
      transactionSync: (f) => f(),
      setAlarm: async (n) => {
        alarm = n;
      },
    },
  };
  function wrap(x) {
    return () => x;
  }
  let book = new ClassBook(ctx);
  const home = async () =>
    (await book.fetch(new Request("https://test/api/home"))).json();
  const end = Date.UTC(2027, 0, 6, 23, 30);
  const existing = init();
  existing.rounds[0].endsAt = 1799243898754;
  book.put("meta", existing);
  assert.equal((await home()).endsAt, end);
  assert.equal(alarm, end);
  const post = async (seat, type, rev, data) =>
    book.fetch(
      new Request("https://test/api/action", {
        method: "POST",
        body: JSON.stringify({
          seat,
          type,
          rev,
          id: crypto.randomUUID(),
          round: 1,
          epoch: 1,
          ...data,
        }),
      }),
    );
  for (const seat of ["1", "2", "3", "4"]) {
    for (let i = 0; i < (seat === "4" ? 214 : 215); i++)
      assert.equal(
        (
          await post(seat, "vote", i, {
            i,
            value:
              seat === "3" && i === 214
                ? "later"
                : i < 3 || (seat === "2" && i === 3)
                  ? "yes"
                  : "no",
          })
        ).status,
        200,
      );
  }
  const code = { receipt: "123456abcdef" };
  assert.equal((await post("1", "lock", 215, code)).status, 200);
  t.mock.timers.tick(604799999);
  book = new ClassBook(ctx);
  assert.equal((await home()).closed, false);
  assert.equal(alarm, end);
  t.mock.timers.tick(1);
  assert.equal((await post("2", "lock", 215, code)).status, 409);
  await book.alarm();
  const h = await home();
  assert.deepEqual(h.locked, ["1", "2"]);
  assert.equal(h.history[0].autoCount, 1);
  assert.equal(h.history[0].tally[0], 2);
  assert.equal(book.get("1-3").votes["3"][214], "later");
  assert.equal(h.closed, true);
  assert.deepEqual(h.history[0].best, [0, 1, 2]);
  assert.equal(h.history[0].tally[3], 1);
  db.close();
});
test("ties and low turnout", () => {
  for (const n of [0, 1, 2, 3, 4]) {
    const b = init(),
      r = b.rounds[0];
    r.endsAt = 100;
    for (let i = 0; i < n; i++) r.tally[i] = i < 2 ? 2 : 1;
    assert.equal(settle(b, 99), false);
    assert.equal(settle(b, 100), true);
    assert.equal(settle(b, 101), false);
    if (n === 4)
      assert.deepEqual(r.draw, { safe: [0, 1], tied: [2, 3], need: 1 });
    else if (n) assert.equal(r.best.length, n);
    else assert(r.empty);
  }
});

test("alarm first: old complete votes including all-no, no duplicate, no test seat", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2027, 0, 7) });
  const b = init(),
    r = b.rounds[0];
  r.endsAt = Date.now();
  const mock = Object.create(ClassBook.prototype);
  const data = new Map([["meta", b]]);
  let inside = false;
  mock.ctx = {
    storage: {
      transactionSync: (f) => {
        inside = true;
        try {
          return f();
        } finally {
          inside = false;
        }
      },
    },
  };
  mock.get = (k) => {
    assert(inside);
    return structuredClone(data.get(k));
  };
  mock.put = (k, v) => {
    assert(inside);
    data.set(k, structuredClone(v));
  };
  for (const s of ["1", "2", "3", "33", "test"]) {
    const votes = Object.fromEntries(
      r.pool.map((i) => [i, s === "1" || i > 2 ? "no" : "yes"]),
    );
    if (s === "3") votes[0] = "invalid";
    data.set("1-" + s, { votes: { [s]: votes } });
  }
  await mock.alarm();
  await mock.alarm();
  const result = data.get("meta").rounds[0];
  assert.deepEqual(result.lockedSeats, ["1", "2"]);
  assert.equal(result.autoCount, 2);
  assert.equal(result.tally[0], 1);
  assert.deepEqual(result.best, [0, 1, 2]);
});
