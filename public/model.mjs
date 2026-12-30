export const seats = Array.from({ length: 32 }, (_, i) => String(i + 1));
export const ids = Array.from({ length: 215 }, (_, i) => i);
export function order(pool, s, round) {
  let seed = (Number(s) * 0x9e3779b1 + round * 0x85ebca6b + 0x316ae4) >>> 0;
  const a = pool.slice();
  for (let i = a.length - 1; i > 0; i--) {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    const j = Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export const count = (r, s) =>
  r.pool.filter((i) => ["yes", "no"].includes(r.votes[s][i])).length;
export function phase(r, s) {
  if (r.closed) return r.best ? "done" : "archive";
  if (r.locked) return "waiting";
  if (r.mode !== "pick") return "select";
  if (count(r, s) === r.pool.length) return "ready";
  return r.pool.every((i) => r.votes[s][i]) ? "later" : "voting";
}
export function check(ok) {
  if (!ok) throw Error("操作無效");
}
export function mark(r, a) {
  const { seat: s, i, value } = a;
  check(
    r.mode === "pick" &&
      r.pool.includes(i) &&
      ["yes", "no", "back", "later"].includes(value),
  );
  const q = r.trail[s];
  if (value === "back") {
    check(q.at(-1) === i);
    delete r.votes[s][i];
    q.pop();
    r.resume[s] = i;
  } else {
    r.votes[s][i] = value;
    r.trail[s] = q.filter((j) => j !== i).concat(i);
    if (!a.edit || r.resume[s] === i) delete r.resume[s];
  }
}
export function apply(b, a) {
  const r = b.rounds.at(-1);
  check(!r.locked && !r.closed && a.type === "vote" && a.rev === r.rev[a.seat]);
  mark(r, a);
  r.rev[a.seat]++;
  b.version++;
  return b;
}
export function ranking(r) {
  return {
    best: r.best,
    list: r.pool
      .map((i) => ({ i, n: r.tally[i] }))
      .sort((a, b) => b.n - a.n || a.i - b.i),
  };
}
