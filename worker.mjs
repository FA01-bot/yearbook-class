const deadline = Date.parse("2027-01-07T07:30:00+08:00");
import { seats, check } from "./public/model.mjs";
import { init, blank, act, project, settle } from "./engine.mjs";
const reply = (body, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
export default {
  async fetch(req, env) {
    const url = new URL(req.url),
      path = url.pathname;
    if (
      !["/api/home", "/api/state", "/api/action", "/api/manage"].includes(path)
    )
      return reply({}, 404);
    if (
      path === "/api/manage" &&
      (!env.MANAGER ||
        req.headers.get("Authorization") !== "Bearer " + env.MANAGER)
    )
      return reply({}, 403);
    if (path === "/api/action" || path === "/api/manage") {
      if (
        req.method !== "POST" ||
        req.headers.get("Origin") !== url.origin ||
        req.headers.get("Content-Type") !== "application/json" ||
        Number(req.headers.get("Content-Length")) > 2048
      )
        return reply({}, 403);
    } else if (req.method !== "GET") return reply({}, 405);
    return env.BOOK.get(env.BOOK.idFromName("class-32-v1")).fetch(req);
  },
};
export class ClassBook {
  constructor(ctx) {
    this.ctx = ctx;
    this.sql = ctx.storage.sql;
    this.sql.exec(
      "CREATE TABLE IF NOT EXISTS data (k TEXT PRIMARY KEY, body TEXT NOT NULL)",
    );
  }
  get(k) {
    return JSON.parse(
      this.sql.exec("SELECT body FROM data WHERE k=?", k).toArray()[0]?.body ||
        "null",
    );
  }
  put(k, v) {
    this.sql.exec(
      "INSERT OR REPLACE INTO data VALUES(?,?)",
      k,
      JSON.stringify(v),
    );
  }
  async alarm() {
    const b = this.get("meta");
    if (b && settle(b, Date.now())) this.put("meta", b);
  }
  async fetch(req) {
    const url = new URL(req.url),
      path = url.pathname;
    const a = req.method === "POST" ? await req.json().catch(() => null) : null;
    const s = url.searchParams.get("seat") || a?.seat;
    const code = req.headers.get("X-View") || "";
    const storage = this.ctx.storage;
    if (!this.scheduled) {
      const b = this.get("meta") || init(),
        r = b.rounds.at(-1);
      if (!r.closed && r.endsAt !== deadline) {
        r.endsAt = deadline;
        if (b.version) b.version++;
        this.put("meta", b);
      }
      if (!r.closed && r.endsAt > Date.now()) await storage.setAlarm(r.endsAt);
      this.scheduled = true;
    }
    return this.ctx.storage.transactionSync(() => {
      const b = this.get("meta") || init(),
        n = b.rounds.length,
        r = b.rounds.at(-1);
      if (settle(b, Date.now())) this.put("meta", b);
      const home = () => ({
        endsAt: r.endsAt,
        round: n,
        mode: r.mode,
        locked: r.lockedSeats,
        closed: r.closed,
        history: b.rounds.filter((t) => t.closed),
      });
      if (path === "/api/home") return reply(home());
      const k = n + "-" + s,
        row = this.get(k) || blank(s);
      if (path === "/api/manage") {
        if (a?.type === "backup")
          return reply(this.sql.exec("SELECT * FROM data").toArray());
        if (!a || a.round !== n || a.version !== b.version)
          return reply({ version: b.version, round: n }, 409);
        if (
          a.type === "unlock" &&
          !r.closed &&
          seats.includes(s) &&
          row.receipt
        ) {
          r.lockedSeats = r.lockedSeats.filter((x) => x !== s);
          for (const i of row.selected) r.tally[i]--;
          delete row.receipt;
          row.rev[s]++;
          row.recent = [];
          this.put(k, row);
        } else if (
          a.type === "resolve" &&
          r.draw &&
          Array.isArray(a.items) &&
          a.items.length === r.draw.need &&
          new Set(a.items).size === a.items.length &&
          a.items.every((i) => r.draw.tied.includes(i))
        ) {
          r.best = r.draw.safe.concat(a.items);
          delete r.draw;
        } else return reply({}, 409);
        b.version++;
        this.put("meta", b);
        return reply(home());
      }
      if (!seats.includes(s)) return reply({}, 400);
      const snapshot = () => project(b, s, row, code);
      if (path === "/api/state") return reply(snapshot());
      if (
        !a ||
        s !== a.seat ||
        typeof a.id !== "string" ||
        !/^[a-f0-9-]{36}$/.test(a.id)
      )
        return reply({}, 400);
      if (row.recent.includes(a.id)) return reply(snapshot());
      const original = snapshot();
      try {
        act(b, row, a);
      } catch {
        return reply(original, 409);
      }
      this.put(k, row);
      this.put("meta", b);
      return reply(
        b.rounds.length === n ? snapshot() : project(b, s, blank(s), code),
      );
    });
  }
}
