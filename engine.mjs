import {
  seats,
  ids,
  check,
  mark,
  count,
  order,
  ranking,
} from "./public/model.mjs";
export const init = () => ({
  version: 0,
  epoch: 1,
  rounds: [make(ids, "pick", 0)],
});
function make(pool, mode, need, fixed = []) {
  return {
    pool,
    mode,
    need,
    fixed,
    lockedSeats: [],
    tally: Object.fromEntries(pool.map((i) => [i, 0])),
    closed: false,
  };
}
export function blank(s) {
  return {
    votes: { [s]: {} },
    trail: { [s]: [] },
    resume: {},
    rev: { [s]: 0 },
    selected: [],
    recent: [],
  };
}
export function advance(b) {
  const r = b.rounds.at(-1);
  check(!r.closed && r.lockedSeats.length > 0);
  r.closed = true;
  const { list } = ranking(r);
  if (["pick", "short"].includes(r.mode)) {
    const n = r.mode === "pick" ? 30 : 10;
    const cut = list[Math.min(n, list.length) - 1].n;
    const pool = list.filter((x) => x.n >= cut).map((x) => x.i);
    b.rounds.push(make(pool, n === 30 ? "short" : "final", n === 30 ? 10 : 3));
  } else {
    const cut = list[r.need - 1].n;
    const safe = r.fixed.concat(list.filter((x) => x.n > cut).map((x) => x.i));
    const tied = list.filter((x) => x.n === cut).map((x) => x.i);
    const need = 3 - safe.length;
    if (tied.length === need) r.best = safe.concat(tied);
    else if (r.mode === "runoff" && tied.length === r.pool.length)
      r.draw = { safe, tied, need };
    else b.rounds.push(make(tied, "runoff", need, safe));
  }
}
export function act(b, row, a) {
  const r = b.rounds.at(-1),
    s = a.seat;
  check(
    seats.includes(s) &&
      a.round === b.rounds.length &&
      a.epoch === b.epoch &&
      !r.closed &&
      !row.receipt &&
      a.rev === row.rev[s],
  );
  if (a.type === "vote") mark({ ...row, pool: r.pool, mode: r.mode }, a);
  else if (a.type === "select") {
    check(r.mode !== "pick" && r.pool.includes(a.i));
    if (row.selected.includes(a.i))
      row.selected = row.selected.filter((i) => i !== a.i);
    else {
      check(row.selected.length < r.need);
      row.selected.push(a.i);
    }
  } else {
    check(
      a.type === "lock" &&
        typeof a.receipt === "string" &&
        /^[a-f0-9]{12}$/.test(a.receipt),
    );
    if (r.mode === "pick") {
      check(count({ ...row, pool: r.pool }, s) === r.pool.length);
      row.selected = r.pool.filter((i) => row.votes[s][i] === "yes");
    } else check(row.selected.length === r.need);
    row.receipt = a.receipt;
    r.lockedSeats.push(s);
    for (const i of row.selected) r.tally[i]++;
    if (!r.endsAt && r.lockedSeats.length === seats.length) advance(b);
  }
  row.rev[s]++;
  b.version++;
  row.recent = [...row.recent.slice(-24), a.id];
}
export function project(b, s, row, receipt) {
  const last = b.rounds.at(-1);
  if (last.closed && last.lockedSeats.includes(s) && !row.receipt)
    return { blocked: true, closed: true, round: b.rounds.length };
  const locked = !!row.receipt;
  if (locked && receipt !== row.receipt)
    return { blocked: true, round: b.rounds.length };
  const rounds = b.rounds.map((r, i) => {
    const { lockedSeats, tally, ...other } = r;
    const data = { ...other, finished: lockedSeats.length };
    if (r.closed || locked) data.tally = tally;
    if (i === b.rounds.length - 1)
      Object.assign(data, {
        pool: order(r.pool, s, i + 1),
        locked,
        rev: row.rev,
        votes: row.votes,
        trail: row.trail,
        resume: row.resume,
        selected: row.selected,
      });
    return data;
  });
  return { rounds, version: b.version, epoch: b.epoch };
}

export function settle(b, now, readSeat) {
  const r = b.rounds.at(-1);
  if (r.closed || !r.endsAt || now < r.endsAt) return false;
  // Only read saved ballots inside the same transaction that closes the poll.
  if (readSeat && r.mode === "pick") {
    r.autoCount = 0;
    for (const seat of seats) {
      if (r.lockedSeats.includes(seat)) continue;
      const votes = readSeat(seat)?.votes?.[seat];
      if (
        !votes ||
        !r.pool.every((i) => votes[i] === "yes" || votes[i] === "no")
      )
        continue;
      for (const i of r.pool) if (votes[i] === "yes") r.tally[i]++;
      r.lockedSeats.push(seat);
      r.autoCount++;
    }
  }
  const positive = ranking(r).list.filter((x) => x.n > 0);
  const cut = positive[2]?.n ?? 0;
  const safe = positive.filter((x) => x.n > cut).map((x) => x.i);
  const tied = positive.filter((x) => x.n === cut).map((x) => x.i);
  if (safe.length + tied.length > 3)
    r.draw = { safe, tied, need: 3 - safe.length };
  else if (positive.length) r.best = safe.concat(tied);
  else r.empty = true;
  r.closed = true;
  b.version++;
  return true;
}
