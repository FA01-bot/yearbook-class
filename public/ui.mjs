import { apply, seats, count, phase, ranking } from "./model.mjs";
const $ = (id) => document.getElementById(id),
  app = $("app"),
  msg = (t) => ($("error").textContent = t);
let s,
  b,
  r,
  at,
  review = false,
  pin = null,
  filter = 4,
  chosen = new Set(),
  busy = false,
  queue = [],
  historyIndex = -1,
  scope = "all",
  last = "",
  names;
const url = (i, t = "p") => "media/" + t + i + ".jpg";
const escape = (x) =>
  x.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const btn = (key, title, c = "", off = false) =>
  '<button data-key="' +
  key +
  '" class="' +
  c +
  '" ' +
  (off ? "disabled" : "") +
  ">" +
  title +
  "</button>";
const img = (i, t = "t") =>
  "<img " +
  (t === "t" ? 'loading="lazy"' : "") +
  ' data-key="zoom:' +
  i +
  '" src="' +
  url(i, t) +
  '" alt="' +
  escape(names[i]) +
  '">';
const label = { yes: "喜歡", no: "淘汰", later: "稍後再看" };
const key = () => "class1:" + s;
const current = () => b.rounds.at(-1);
function status(t) {
  $("status").textContent = t + (last ? " · " + last : "");
}
let lobby,
  homeBusy = false,
  access = "",
  previous = "",
  historyOnly = false;
const title = {
  pick: "全班票選",
  short: "複選",
  final: "決選",
  runoff: "同票加選",
};
const receiptKey = (number, seat) => "receipt:" + number + ":" + seat;
function deadline(t) {
  if (!t.endsAt) return "";
  const date = new Intl.DateTimeFormat("zh-TW", {
    timeZone: "Asia/Taipei",
    month: "numeric",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(t.endsAt);
  return (
    "<p><b>" +
    date +
    "（台灣時間）" +
    (t.closed ? "已截止" : "截止") +
    "</b><br>" +
    (t.closed
      ? "只計入截止前已固定的選票。"
      : "只投一輪，按喜歡票數取前三名。第三名同票並列討論。<br>選完請按「固定選票」，逾時未固定視同棄權。") +
    "</p>"
  );
}
function home() {
  const lastSeat = localStorage.getItem("class-last");
  const available = seats.filter(
    (x) => !lobby.locked.includes(x) && !lobby.closed,
  );
  const mine = lobby.locked.filter((x) =>
    localStorage.getItem(receiptKey(lobby.round, x)),
  );
  app.innerHTML =
    '<section class="hero"><div class="banner"><div class="scenery"></div><svg class="plane" viewBox="0 0 160 90" aria-hidden="true"><path fill="none" stroke="#317565" stroke-dasharray="5 5" stroke-width="2" d="M0 78Q88 100 61 56C40 35 30 94 103 36"/><path fill="#fffaf0" stroke="#235c52" stroke-width="2" stroke-linejoin="round" d="M88 28L154 6l-25 53-15-20-10 9 2-14z"/><path fill="#448a76" d="M105 34l47-27-38 32-10 9z"/></svg><small>畢業紀念冊　／　第 ' +
    lobby.round +
    " 輪 · " +
    title[lobby.mode] +
    "</small><h1>" +
    (lobby.closed ? "投票已截止" : "選擇你的座號") +
    "</h1><p>已固定選票　<b>" +
    lobby.locked.length +
    " / 32</b> 人</p></div>" +
    deadline(lobby) +
    (lobby.closed
      ? ""
      : mine
          .map((x) => btn("saved:" + x, "查看 " + x + " 號的結果", "primary"))
          .join("") +
        '<div class="seats">' +
        available
          .map((n) =>
            btn(
              "seat:" + n,
              "<b>" + n + "</b><span> 號</span>",
              n === lastSeat ? "on" : "",
            ),
          )
          .join("") +
        "</div><small>點座號開始或接續投票。固定選票後，座號會自動隱藏。</small>" +
        (lobby.locked.length
          ? '<details id="lookup"><summary>用查閱碼看本輪結果</summary><div class="row"><input id="code" aria-label="查閱碼" placeholder="座號－查閱碼" autocomplete="off" maxlength="25">' +
            btn("lookup", "查看結果") +
            "</div></details>"
          : "")) +
    lobby.history
      .map((t, i) =>
        btn(
          "history:" + i,
          "第 " + (i + 1) + " 輪 · " + title[t.mode] + "結果",
          t.best ? "primary" : "",
        ),
      )
      .join("") +
    "</section>";
}
async function refreshHome() {
  if (s || historyOnly || homeBusy) return;
  homeBusy = true;
  try {
    const res = await fetch("/api/home", {
      cache: "no-store",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw Error();
    const info = await res.json();
    if (s || historyOnly) return;
    if (
      JSON.stringify(info) !== JSON.stringify(lobby) &&
      (info.closed || !$("lookup")?.open)
    ) {
      lobby = info;
      localStorage.setItem("lobby", JSON.stringify(info));
      home();
    }
    status("");
  } catch {
    if (!s && !historyOnly) {
      status("離線 · 稍後重試");
      if (!lobby) app.innerHTML = btn("reload", "重試連線");
    }
  } finally {
    homeBusy = false;
  }
}
function enter(seat, code = "") {
  if (!seats.includes(seat) || s) return;
  if (!code && !confirm("確認是 " + seat + " 號嗎？請只使用自己的座號。"))
    return;
  s = seat;
  access = code;
  msg("");
  localStorage.setItem("class-last", s);
  app.textContent = "正在讀取進度…";
  try {
    const cached = JSON.parse(localStorage.getItem(cacheKey()));
    if (
      cached &&
      (cached.pending.length || !navigator.onLine) &&
      cached.snapshot.rounds.length === lobby.round &&
      !cached.snapshot.rounds.at(-1).locked
    ) {
      b = cached.snapshot;
      queue = cached.pending;
      names = cached.names;
      access = queue.find((x) => x.receipt)?.receipt || access;
      render();
    }
  } catch {}
  sync();
}

$("home").onclick = () => {
  if (!queue.length && !busy) location.reload();
  else msg("請等待同步後再切換。");
};
$("close").onclick = () => document.querySelector("dialog").close();
function zoom(ids) {
  $("large").innerHTML = ids
    .map((i) => "<div>" + img(i, "o") + escape(names[i]) + "</div>")
    .join("");
  document.querySelector("dialog").showModal();
}
$("large").onclick = (e) => {
  if (e.target.tagName === "IMG") e.target.classList.toggle("big");
};
function download(data, name) {
  const href = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data]),
  );
  Object.assign(document.createElement("a"), { href, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
function reset() {
  view = "";
  at = null;
  review = false;
  pin = null;
  filter = 4;
  historyIndex = -1;
  scope = "all";
  chosen = new Set();
}

if ("serviceWorker" in navigator)
  navigator.serviceWorker
    .register("/sw.js")
    .catch(() => msg("目前無法離線重開。"));

const cacheKey = () => key() + ":cache";
function persist(snapshot, pending) {
  const stored = JSON.parse(localStorage.getItem(cacheKey()) || "null");
  if (stored?.pending?.length && stored.pending.at(-1).id !== queue.at(-1)?.id)
    throw Error("other tab");
  localStorage.setItem(
    cacheKey(),
    JSON.stringify({ snapshot, pending, names }),
  );
}
async function sync() {
  let drain = false;
  if (!s || busy) return;
  busy = true;
  const action = queue[0];
  if (action) status("同步中");
  try {
    if (!names) {
      const m = await fetch("media/names.json", {
        signal: AbortSignal.timeout(10000),
      });
      names = await m.json();
      if (names.length !== 215) {
        names = null;
        throw Error();
      }
    }
    const res = await fetch(
      action ? "/api/action" : "/api/state?seat=" + s,
      action
        ? {
            method: "POST",
            headers: { "Content-Type": "application/json", "X-View": access },
            body: JSON.stringify(action),
            signal: AbortSignal.timeout(10000),
          }
        : {
            headers: { "X-View": access },
            cache: "no-store",
            signal: AbortSignal.timeout(10000),
          },
    );
    if (!res.ok && res.status !== 409) throw Error();
    const next = await res.json();
    if (
      !next.blocked &&
      (next.rounds.length !== lobby.round ||
        (next.rounds.at(-1).closed && !lobby.closed))
    ) {
      localStorage.removeItem(cacheKey());
      location.reload();
      return;
    }
    if (next.blocked) {
      queue = [];
      localStorage.removeItem(cacheKey());
      historyOnly = true;
      s = null;
      b = null;
      r = null;
      status("");
      app.innerHTML =
        "<section><h2>這個座號已固定選票</h2><p>請回首頁使用正確的查閱碼查看結果。</p>" +
        btn("reload", "回首頁") +
        "</section>";
      return;
    }
    if (next.rounds.at(-1).locked && access)
      localStorage.setItem(receiptKey(next.rounds.length, s), access);
    if (access && !next.rounds.at(-1).locked && !queue.length && !b) {
      historyOnly = true;
      s = null;
      app.innerHTML =
        "<section>本輪尚無這份固定選票。" +
        btn("reload", "回首頁") +
        "</section>";
      return;
    }
    if (!next.rounds.at(-1).locked && !queue.some((x) => x.receipt))
      access = "";
    if (!action && queue.length) {
      drain = true;
      return;
    }
    if (action) {
      const pending = res.ok ? queue.slice(1) : [];
      if (!res.ok)
        try {
          localStorage.setItem(key() + ":conflict", JSON.stringify(queue));
        } catch {}
      try {
        persist(pending.length ? b : next, pending);
      } catch {
        msg("另一分頁有待送出的進度，請在原分頁繼續。");
      }
      queue = pending;
      if (pending.length) {
        drain = true;
        return;
      }
    } else {
      try {
        persist(next, []);
      } catch {}
    }

    if (
      !action &&
      b &&
      historyIndex < 0 &&
      b.rounds.at(-1).rev[s] !== next.rounds.at(-1).rev[s]
    ) {
      at = null;
      review = false;
      pin = null;
    }
    const changed = !b || b.version !== next.version;
    if (
      b &&
      (b.rounds.length !== next.rounds.length || b.epoch !== next.epoch)
    ) {
      reset();
      document.querySelector("dialog").close();
    }
    if (res.status === 409) {
      view = "";
      msg("進度已在別處變更，未同步選票未套用。請核對後重投。");
      reset();
    } else if (action) {
      msg("");
    }
    b = next;
    last = new Date().toLocaleTimeString("zh-TW", { hour12: false });
    status(res.status === 409 ? "同步失敗" : action ? "已儲存" : "已同步");
    // Other seats can update while the current image is decoding or a swipe is active.
    if (
      res.ok &&
      historyIndex < 0 &&
      $("stage") &&
      view === b.rounds.length + phase(current(), s) &&
      r.rev[s] === current().rev[s] &&
      current().mode === "pick"
    ) {
      r = current();
      $("classCount").textContent = "全班已固定 " + r.finished + " / 32";
    } else if (
      changed ||
      res.status === 409 ||
      !r ||
      (action && (action.type !== "vote" || !$("stage")))
    )
      render();
    else if (historyIndex < 0) r = current();
    if (action && action.type !== "vote") scrollTo(0, 0);
  } catch (e) {
    status(
      navigator.onLine ? "同步失敗" : queue.length ? "離線待同步" : "離線",
    );
    if (!b)
      app.innerHTML =
        "<section>連線中斷，將自動重試。" +
        btn("retry", "重新連線") +
        "</section>";
  } finally {
    busy = false;
    if (drain || (!action && queue.length)) sync();
  }
}
function send(type, args) {
  if (
    (queue.length && (type !== "vote" || queue[0].type !== "vote")) ||
    historyIndex >= 0
  )
    return;
  const a = {
    type,
    seat: s,
    version: b.version,
    round: b.rounds.length,
    epoch: b.epoch,
    rev: r.rev[s],
    id: crypto.randomUUID(),
    ...args,
  };
  const projected = type === "vote" ? apply(structuredClone(b), a) : b;
  const pending = [...queue, a];
  try {
    persist(projected, pending);
  } catch {
    return msg("無法暫存，請檢查可用空間或其他分頁的待同步選票。");
  }
  queue = pending;
  if (type === "vote") {
    b = projected;
    review = false;
    at = a.value === "back" ? a.i : null;
    scope = "all";
    render();
  }
  status(navigator.onLine ? "同步中" : "離線待同步");
  sync();
}
function retryImages() {
  for (const image of document.images)
    if (image.complete && !image.naturalWidth) image.src = image.src;
}
addEventListener("online", () => {
  retryImages();
  sync();
});
document.addEventListener(
  "error",
  (e) => {
    if (e.target.parentElement?.id === "stage") {
      $("error").textContent = "圖片載入失敗，請檢查連線。";
      const retry = document.createElement("button");
      retry.textContent = "重新載圖";
      retry.onclick = () => {
        msg("");
        retryImages();
      };
      $("error").append(retry);
    }
  },
  true,
);
addEventListener("offline", () => status(queue.length ? "離線待同步" : "離線"));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) s ? sync() : refreshHome();
});
setInterval(() => {
  if (!document.hidden) s ? sync() : refreshHome();
}, 8000);
function candidate() {
  const row = r.votes[s];
  if (at != null && r.pool.includes(at)) return at;
  return (
    r.resume?.[s] ??
    r.pool.find((i) => !row[i]) ??
    r.pool.find((i) => row[i] === "later") ??
    r.pool[0]
  );
}
function card(i, details, select = true) {
  return (
    "<article>" +
    img(i) +
    "<div>" +
    escape(names[i]) +
    "</div><small>" +
    details +
    "</small>" +
    (select
      ? btn(
          "toggle:" + i,
          chosen.has(i) ? "✓ 已選" : "選取",
          chosen.has(i) ? "on" : "",
        )
      : "") +
    "</article>"
  );
}
function gallery() {
  const row = r.votes[s],
    list = r.pool.filter(
      (i) => scope === "all" || (row[i] || "none") === scope,
    );
  return (
    '<details id="finder" ' +
    (scope !== "all" || $("finder")?.open ? "open" : "") +
    '><summary>找圖與改票</summary><small>先選分類，再選版型。重新投票才會改變原本的選擇。</small><div class="row"><select id="scope" aria-label="我的投票分類">' +
    Object.entries({ all: "全部", none: "未投票", ...label })
      .map(
        ([k, l]) =>
          '<option value="' +
          k +
          '" ' +
          (scope === k ? "selected" : "") +
          ">" +
          l +
          "</option>",
      )
      .join("") +
    '</select><select id="jump" aria-label="選擇版型" ' +
    (list.length ? "" : "disabled") +
    '><option value="">' +
    (list.length ? "選擇版型 · " : "此分類目前有 ") +
    list.length +
    " 張</option>" +
    list
      .map((i) => '<option value="' + i + '">' + escape(names[i]) + "</option>")
      .join("") +
    "</select></div></details>"
  );
}
const icon = (d) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + d + '"/></svg>';
function viewer() {
  at = candidate();
  const row = r.votes[s],
    later = r.pool.filter((i) => row[i] === "later"),
    blank = r.pool.filter((i) => !row[i]);
  for (const next of [...blank, ...later].filter((i) => i !== at).slice(0, 5))
    new Image().src = url(next);
  return (
    '<section class="viewer">' +
    gallery() +
    '<div id="stage">' +
    (pin !== null && pin !== at ? img(pin, "p") : "") +
    img(at, "p") +
    '</div><div class="caption">' +
    (pin !== null && at !== pin
      ? "<span>參考圖 " + escape(names[pin]) + "</span>"
      : "") +
    "<b>" +
    escape(names[at]) +
    '</b><span class="state">' +
    (label[row[at]] || "待選") +
    '</span></div><div id="choices" class="trio">' +
    btn("no", icon("M6 6l12 12M18 6 6 18") + "淘汰") +
    btn(
      "later",
      icon("M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2") + "稍後再看",
    ) +
    btn(
      "yes",
      icon("M12 21 3.5 12.5C-2 6.5 6 0 12 6c6-6 14 0 8.5 6.5Z") + "喜歡",
      "primary",
    ) +
    '</div><div class="row">' +
    btn(
      "back",
      icon("M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12") + "回上張",
      "",
      !r.trail[s].length,
    ) +
    btn(
      "pin",
      icon("M7 3h10l-1 8 4 4H4l4-4ZM12 15v7") +
        (pin === null ? "固定比較" : "解除固定"),
      pin === null ? "" : "on",
    ) +
    (review ? btn("return", "結束檢查") : "") +
    "</div><small>" +
    (pin !== null
      ? "固定比較中，請投新圖。點圖放大"
      : "左滑淘汰　·　右滑喜歡　·　點圖放大") +
    "</small>" +
    (later.length === 1 && !blank.length
      ? "<p>只剩這一張，請選喜歡或淘汰才能完成。</p>"
      : "") +
    "</section>"
  );
}
let view = "";
function results(t) {
  if (t.empty)
    return (
      "<section><h2>沒有入選版型</h2><p>已固定 " +
      (t.finished ?? t.lockedSeats.length) +
      " 份選票，沒有版型獲得喜歡票。</p></section>"
    );
  const { list, best } = ranking(t);
  const ranks = new Map();
  list.forEach(({ n }, i) => {
    if (!ranks.has(n)) ranks.set(n, i + 1);
  });
  return (
    '<section class="results"><h2>' +
    (best
      ? "最後入選的 " + best.length + " 張"
      : t.closed
        ? title[t.mode] + "結果"
        : "目前統計 · 尚未定案") +
    "</h2><p>已計入 " +
    (t.finished ?? t.lockedSeats.length) +
    " 份固定選票。" +
    (t.draw
      ? "入選名額遇到同票，並列顯示，由班上討論決定。"
      : t.closed
        ? ""
        : "其他人固定後，排名會自動更新。") +
    "</p>" +
    (best
      ? '<div class="grid winners">' +
        best
          .map((i) => {
            const n = t.tally[i];
            const score =
              n == null
                ? "前輪已入選"
                : (t.mode === "runoff"
                    ? "加選"
                    : "第 " + ranks.get(n) + " 名") +
                  " · " +
                  n +
                  " 票";
            return (
              "<article>" +
              img(i, "p") +
              "<div>" +
              escape(names[i]) +
              "</div><small>" +
              score +
              "</small></article>"
            );
          })
          .join("") +
        "</div>" +
        btn("export", "下載原圖與結果 ZIP", "primary")
      : "") +
    "<h3>" +
    title[t.mode] +
    '排名</h3><div class="grid ranked">' +
    list
      .map(({ i, n }) =>
        card(
          i,
          '<span class="rank">第 ' + ranks.get(n) + " 名</span> " + n + " 票",
          false,
        ),
      )
      .join("") +
    "</div></section>"
  );
}
function render() {
  r = historyIndex < 0 ? current() : b.rounds[historyIndex];
  const p = phase(r, s),
    index = historyIndex < 0 ? b.rounds.length : historyIndex + 1;
  if (view !== index + p) {
    view = index + p;
    review = false;
    at = null;
    scope = "all";
    pin = null;
  }
  chosen = new Set(r.selected);
  const pick = r.mode === "pick",
    n = pick ? count(r, s) : chosen.size,
    total = pick ? r.pool.length : r.need;
  const header =
    '<div class="row round"><h2>第 ' +
    index +
    " 輪 · " +
    title[r.mode] +
    "</h2>" +
    btn("reload", "回首頁") +
    "</div>";
  const progress =
    '<div class="row counts"><b>' +
    s +
    " 號　" +
    n +
    " / " +
    total +
    '</b><span id="classCount">全班已固定 ' +
    r.finished +
    ' / 32</span></div><progress value="' +
    n +
    '" max="' +
    total +
    '"></progress>';
  let body;
  if (r.closed || r.locked) {
    body =
      (r.locked && !r.closed
        ? '<section><h2>已固定選票</h2><p>換裝置查看本輪結果，請保存查閱碼</p><strong class="receipt">' +
          s +
          "-" +
          access +
          "</strong><p>請勿分享。新一輪開始後，請回首頁重新選座號。</p><button data-key=forget>共用裝置 · 清除此機查閱紀錄</button></section>"
        : "") + results(r);
  } else if (review || p === "voting" || p === "later") body = viewer();
  else if (p === "ready") {
    const likes = r.pool.filter((i) => r.votes[s][i] === "yes");
    body =
      "<section><h2>已選完，請確認選票</h2><p>喜歡 " +
      likes.length +
      " 張，淘汰 " +
      (total - likes.length) +
      ' 張。固定後不能自行修改，才會計入全班統計。</p><div class="row">' +
      btn("review", "檢查與改票") +
      btn(
        "lock",
        queue.length ? "等待同步" : "固定選票",
        "primary",
        !!queue.length,
      ) +
      '</div><div class="grid">' +
      likes.map((i) => card(i, "喜歡", false)).join("") +
      "</div></section>";
  } else {
    body =
      "<section><h2>選出最喜歡的 " +
      total +
      ' 張</h2><p>點圖放大，點「已選」取消。固定後無法自行改票。</p><div class="grid">' +
      r.pool.map((i) => card(i, "")).join("") +
      "</div><nav><b>已選 " +
      n +
      " / " +
      total +
      "</b>" +
      btn("compare", "並排比較", "", n < 2 || n > 3) +
      btn("lock", "固定選票", "primary", n !== total || !!queue.length) +
      "</nav></section>";
  }
  app.innerHTML =
    header +
    progress +
    deadline(r) +
    body +
    b.rounds
      .slice(0, -1)
      .map((_, i) => btn("archive:" + i, "第 " + (i + 1) + " 輪結果"))
      .join("") +
    (historyIndex >= 0 ? btn("live", "返回投票") : "");
}

function vote(value, offset = null) {
  if (!r || !$("stage") || historyIndex >= 0 || drag) return;
  const preview = $("stage").lastElementChild;
  if (value !== "back" && !preview.naturalWidth)
    return msg("圖片尚未載入，請稍後再投票。");
  msg("");
  const i = value === "back" ? r.trail[s].at(-1) : at;
  if (i == null) return;
  if (value === "later" && r.votes[s][i] === "later") {
    const other = r.pool.find(
      (k) => k !== i && (!r.votes[s][k] || r.votes[s][k] === "later"),
    );
    if (other != null) {
      const slide = launch(value, preview, null);
      at = other;
      render();
      slide?.();
    } else msg("請選喜歡或淘汰，才能完成。");
    return;
  }
  const animate = launch(value, preview, offset);
  send("vote", { i, value });
  animate?.();
}
app.onclick = async (e) => {
  const action = e.target.closest("[data-key]")?.dataset.key;
  if (!action) return;
  const [k, v] = action.split(":"),
    i = Number(v);

  if (k === "forget") {
    if (confirm("已保存查閱碼？此裝置將移除這個座號的查閱紀錄。")) {
      localStorage.removeItem(receiptKey(b.rounds.length, s));
      localStorage.removeItem(cacheKey());
      localStorage.removeItem("class-last");
      location.reload();
    }
    return;
  }
  if (k === "reload") {
    if (queue.length) return msg("請等選票同步完成再離開。");
    location.reload();
    return;
  }
  if (k === "history") {
    historyOnly = true;
    r = lobby.history[i];
    app.textContent = "讀取結果中…";
    try {
      names = await (await fetch("media/names.json")).json();
      app.innerHTML = btn("reload", "回首頁") + results(r);
    } catch {
      app.innerHTML = btn("reload", "重新連線");
    }
    return;
  }
  if (k === "lookup") {
    const code = $("code")
      .value.toLowerCase()
      .replaceAll("－", "-")
      .replace(/\s/g, "");
    const m = code.match(/^(\d{1,2})-([a-f0-9]{12})$/);
    if (!m || !lobby.locked.includes(m[1]))
      return msg("請輸入完整的座號與查閱碼。");
    return enter(m[1], m[2]);
  }
  if (k === "saved")
    return enter(v, localStorage.getItem(receiptKey(lobby.round, v)));
  if (k === "seat") return enter(v);

  if (k === "retry") return sync();
  if (k === "zoom") return zoom([i]);
  if (k === "compare") return zoom([...chosen]);

  if (k === "export") {
    const zip = new JSZip(),
      { best, list } = ranking(r);
    try {
      e.target.disabled = true;
      for (const id of best) {
        let res = await fetch(url(id, "o"));
        if (!res.ok) throw Error();
        zip.file(names[id], await res.blob());
      }
      zip.file(
        "結果.csv",
        "\uFEFF排名,檔名,票數,入選\r\n" +
          list
            .map((x) =>
              [
                1 + list.findIndex((y) => y.n === x.n),
                '"' + names[x.i].replaceAll('"', '""') + '"',
                x.n,

                best.includes(x.i) ? "是" : "否",
              ].join(","),
            )
            .join("\r\n"),
      );
      download(await zip.generateAsync({ type: "blob" }), "拾頁決選.zip");
    } catch {
      msg("下載失敗，請重試");
    } finally {
      e.target.disabled = false;
    }
    return;
  }

  msg("");
  if (["no", "later", "yes", "back"].includes(k)) return vote(k);
  if (queue.length) return msg("正在同步上一筆，請稍候。");
  if (k === "pin") pin = pin === null ? at : null;
  if (k === "review") {
    review = true;
    at = r.trail[s].at(-1);
  }
  if (k === "return") {
    review = false;
    pin = null;
  }

  if (k === "toggle") {
    if (!chosen.has(i) && chosen.size >= r.need)
      return msg("請先取消一張再替換。");
    return send("select", { i });
  }
  if (k === "lock") {
    const likes = Object.values(r.votes[s]).filter((x) => x === "yes").length;
    const warn =
      r.mode === "pick" && (likes === 0 || likes === r.pool.length)
        ? "所有圖片都選了同一答案。"
        : "";
    if (
      confirm(
        warn +
          "確定固定 " +
          s +
          " 號的選票嗎？固定後不能自行修改，座號會從首頁移除。",
      )
    ) {
      access = crypto.randomUUID().replaceAll("-", "").slice(0, 12);
      send("lock", { receipt: access });
    }
    return;
  }

  if (k === "archive" || k === "live") {
    reset();
    view = "";
    historyIndex = k === "live" ? -1 : i;
    scrollTo(0, 0);
  }
  render();
};
app.onchange = (e) => {
  if (!b || e.target.id === "code") return;
  if (e.target.id === "scope") scope = e.target.value;
  if (e.target.id === "jump" && e.target.value !== "") {
    at = Number(e.target.value);
    scope = "all";
    $("finder").open = false;
  }
  render();
};
document.onkeydown = (e) => {
  if (
    e.repeat ||
    e.target.matches("select,input") ||
    document.querySelector("dialog").open ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey
  )
    return;
  const value = {
    ArrowLeft: "no",
    ArrowRight: "yes",
    ArrowUp: "later",
    ArrowDown: "back",
  }[e.key];
  if (value && $("stage")) {
    e.preventDefault();
    vote(value);
  }
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
const threshold = 65;
let flight, arrival, drag;
const tilt = (x, y = 0, a = 0, k = 1) =>
  "translateX(" +
  x +
  "px) translateY(" +
  y +
  "px) rotate(" +
  a +
  "deg) scale(" +
  k +
  ")";
const tint = { yes: "#097757", no: "#bc493a", later: "#996219" };
const signOf = (v) => (v === "no" ? -1 : v === "yes" ? 1 : 0);
function stamp(value) {
  const b = document.createElement("b");
  b.className = "stamp";
  b.setAttribute("aria-hidden", "true");
  b.style.color = tint[value];
  b.style.setProperty("--angle", value === "no" ? "9deg" : "-9deg");
  b.style[value === "no" ? "right" : "left"] = "7%";
  b.textContent = label[value];
  return b;
}
function play(el, frames, duration, easing = "linear", delay = 0) {
  return el.animate(frames, { duration, easing, delay, fill: "backwards" });
}
function bounce(next, start) {
  arrival?.cancel();
  arrival = play(
    next,
    [
      { transform: start },
      { transform: tilt(0, -2, 0, 1.005), offset: 0.72 },
      { transform: tilt(0) },
    ],
    365,
    "cubic-bezier(.2,.78,.27,1)",
  );
}
function celebrate(button) {
  const box = button.getBoundingClientRect();
  const sparks = document.createElement("div");
  sparks.className = "sparks";
  sparks.setAttribute("aria-hidden", "true");
  sparks.style.left = box.left + box.width * 0.5 + "px";
  sparks.style.top = box.top + 6 + "px";
  document.body.append(sparks);
  for (let j = 0; j < 7; j++) {
    const star = document.createElement("i");
    star.textContent = j % 2 ? "♥" : "✦";
    star.style.color = ["#ffc44c", "#48bd92", "#f4a54d", "#149f78"][j % 4];
    sparks.append(star);
    const dx = (j - 3) * 16,
      dy = -86 + 4 * (j - 3) ** 2 - (j % 2) * 10;
    play(
      star,
      [
        { transform: tilt(0, 0, 0, 0.25), opacity: 0 },
        { opacity: 1, offset: 0.18 },
        {
          transform: tilt(dx * 0.8, dy * 0.83, dx * 0.6, 1),
          offset: 0.65,
          opacity: 0.94,
        },
        { transform: tilt(dx, dy, dx, 0.55), opacity: 0 },
      ],
      500,
      "ease-out",
      (j % 3) * 26,
    );
  }
  setTimeout(() => sparks.remove(), 600);
}
function launch(value, image, gesture) {
  if (!image || reduced.matches || !image.animate) return;
  if (!gesture) arrival?.cancel();
  const rect = image.getBoundingClientRect();
  const dir = signOf(value);
  const previous = r.votes[s][r.trail[s].at(-1)];
  const from = gesture || { x: 0, y: 0, a: 0, speed: 0 };
  const start = tilt(from.x, from.y, from.a);
  return () => {
    if (image.isConnected) return;
    const next = $("stage")?.lastElementChild;
    flight?.remove();
    const el = document.createElement("div");
    flight = el;
    el.className = "flight";
    el.setAttribute("aria-hidden", "true");
    Object.assign(el.style, {
      left: rect.left + "px",
      top: rect.top + "px",
      width: rect.width + "px",
      height: rect.height + "px",
    });
    image.style.cssText = "width:100%;height:100%;transform:none";
    el.append(image);
    document.body.append(el);
    const w = rect.width,
      h = rect.height;
    const button = document.querySelector('[data-key="' + value + '"]');
    if (button) {
      play(
        button,
        [
          { scale: "1" },
          { scale: ".93", offset: 0.27 },
          { scale: "1.035", offset: 0.64 },
          { scale: "1" },
        ],
        280,
        "ease-out",
      );
      if (value === "yes") celebrate(button);
    }
    if (value !== "back") {
      const badge = stamp(value);
      el.append(badge);
      if (!gesture)
        play(
          badge,
          [
            { scale: "1.48", opacity: 0 },
            { scale: ".92", opacity: 1, offset: 0.57 },
            { scale: "1" },
          ],
          155,
          "ease-out",
        );
    }
    let anim;
    if (dir) {
      // A button toss winds up first. A drag continues from the hand's release point.
      const travel = dir * (w * 0.85 + Math.min(165, innerWidth * 0.18));
      const delay = gesture ? 0 : 90;
      const duration = gesture ? Math.max(255, 415 - from.speed * 78) : 435;
      const x0 = gesture ? from.x : -dir * Math.min(9, w * 0.018);
      const y0 = gesture ? from.y : -6;
      const a0 = gesture ? from.a : -dir * 1.8;
      const lift = Math.min(50, h * 0.13);
      const frames = [];
      if (delay)
        frames.push({
          transform: start,
          opacity: 1,
          offset: 0,
          easing: "ease-out",
        });
      for (let i = 0; i <= 24; i++) {
        const t = i / 24;
        const v = gesture ? Math.min(1.6, 0.85 + from.speed * 0.32) : 0.38;
        const x = x0 + (travel - x0) * t * (v + (1 - v) * t);
        const y =
          y0 -
          lift * t +
          (dir < 0
            ? Math.max(170, h * 0.86) * t * t
            : -Math.min(185, h * 0.48) * t * (2 - t));
        const a = a0 + dir * (dir < 0 ? 34 : 22) * t * (0.64 + 0.36 * t);
        frames.push({
          transform: tilt(x, y, a, 1 - 0.09 * t * t),
          opacity: Math.min(1, (1 - t) * 2.5),
          offset: (delay + duration * t) / (delay + duration),
        });
      }
      anim = play(el, frames, delay + duration);
    } else if (value === "later") {
      anim = play(
        el,
        [
          { transform: start, opacity: 1 },
          { transform: tilt(0, 6, 1, 0.99), offset: 0.15, opacity: 1 },
          {
            transform: tilt(0, -h * 0.21, -3, 0.91),
            offset: 0.6,
            opacity: 0.98,
          },
          { transform: tilt(0, -h * 0.12, -2, 0.78), opacity: 0 },
        ],
        435,
        "ease-in-out",
      );
    } else {
      anim = play(
        el,
        [
          { transform: start, opacity: 1 },
          { transform: tilt(0, 18, 0, 0.91), opacity: 0 },
        ],
        260,
        "ease-out",
      );
    }
    anim.onfinish = () => {
      el.remove();
      if (flight === el) flight = null;
    };
    if (!next) return;
    if (value === "back") {
      const side = signOf(previous);
      const stage = $("stage");
      const parent = stage.getBoundingClientRect();
      Object.assign(el.style, {
        position: "absolute",
        left: rect.left - parent.left + "px",
        top: rect.top - parent.top + "px",
        zIndex: "-1",
      });
      image.remove();
      el.style.background =
        'var(--pale) center/contain no-repeat url("' + image.src + '")';
      stage.prepend(el);
      arrival = play(
        next,
        [
          {
            transform: tilt(
              side * w * 0.83,
              side < 0 ? h * 0.44 : -h * 0.28,
              side * 17,
              0.9,
            ),
            opacity: 0,
          },
          { opacity: 1, offset: 0.28 },
          { transform: tilt(-side * 7, 0, -side, 1.006), offset: 0.75 },
          { transform: tilt(0) },
        ],
        420,
        "cubic-bezier(.15,.76,.31,1)",
      );
    } else bounce(next, from.peek || tilt(0, 13, 0, 0.948));
  };
}
function endDrag(cancelled) {
  const d = drag;
  if (!d) return;
  drag = null;
  const { image, dx, dy } = d;
  const commit =
    !cancelled && Math.abs(dx) > threshold && Math.abs(dx) > 2 * Math.abs(dy);
  d.under?.remove();
  d.badge?.remove();
  image.style.transform = "";
  image.classList.remove("lifted");
  if (!image.isConnected) return;
  if (d.moved) {
    const suppress = (e) => {
      if (e.target === image) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    };
    app.addEventListener("click", suppress, true);
    setTimeout(() => app.removeEventListener("click", suppress, true), 240);
  }
  if (commit) vote(dx > 0 ? "yes" : "no", d);
  if (image.isConnected && d.moved && !reduced.matches)
    bounce(image, tilt(d.x, d.y, d.a));
}
app.addEventListener("dragstart", (e) => {
  if (e.target.closest("#stage")) e.preventDefault();
});
app.onpointerdown = (e) => {
  if (!e.isPrimary) {
    endDrag(true);
    return;
  }
  if (
    e.button !== 0 ||
    e.target !== $("stage")?.lastElementChild ||
    !e.target.naturalWidth
  )
    return;
  const image = e.target;
  if (drag) endDrag(true);
  drag = {
    id: e.pointerId,
    image,
    sx: e.clientX,
    sy: e.clientY,
    dx: 0,
    dy: 0,
    speed: 0,
    time: e.timeStamp,
  };
  image.setPointerCapture(e.pointerId);
};
app.onpointermove = (e) => {
  if (!drag || drag.id !== e.pointerId) return;
  const d = drag,
    dx = e.clientX - d.sx,
    dy = e.clientY - d.sy;
  if (!d.moved && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 9)
    return endDrag(true);
  d.speed = Math.min(
    3,
    Math.abs(dx - d.dx) / Math.max(8, e.timeStamp - d.time),
  );
  Object.assign(d, { dx, dy, time: e.timeStamp });
  if (!d.moved && Math.abs(dx) < 7) return;
  d.moved = true;
  if (reduced.matches) return;
  const image = d.image;
  if (!d.under) {
    arrival?.cancel();
    const next =
      r.pool.find((i) => i !== at && !r.votes[s][i]) ??
      r.pool.find((i) => i !== at && r.votes[s][i] === "later");
    const under = document.createElement("div");
    d.under = under;
    under.className = "under";
    under.setAttribute("aria-hidden", "true");
    if (next != null) under.style.backgroundImage = "url(" + url(next) + ")";
    Object.assign(under.style, {
      width: image.offsetWidth + "px",
      height: image.offsetHeight + "px",
      left: image.offsetLeft + "px",
      top: image.offsetTop + "px",
    });
    image.parentNode.prepend(under);
    image.classList.add("lifted");
  }
  const amount = Math.min(1, Math.abs(dx) / threshold);
  d.x = dx * 0.9;
  d.y = Math.max(-32, Math.min(32, dy * 0.32)) - amount * 4;
  d.a = Math.max(-13, Math.min(13, dx * 0.047));
  image.style.transform = tilt(d.x, d.y, d.a);
  d.peek = tilt(0, 12 - amount * 6, 0, 0.93 + 0.046 * amount);
  d.under.style.transform = d.peek;
  const value = dx > 0 ? "yes" : "no";
  if (d.value !== value) {
    d.badge?.remove();
    d.badge = stamp(value);
    d.value = value;
    d.badge.classList.add("dragStamp");
    image.parentNode.prepend(d.badge);
  }
  Object.assign(d.badge.style, {
    left: image.offsetLeft + (dx > 0 ? 0.07 : 0.93) * image.offsetWidth + "px",
    right: "auto",
    top: image.offsetTop + image.offsetHeight * 0.12 + "px",
    opacity: amount,
    transform:
      tilt(d.x, d.y, d.a) +
      " translateX(" +
      (dx > 0 ? 0 : -100) +
      "%) rotate(var(--angle)) scale(" +
      (0.72 + 0.28 * amount) +
      ")",
  });
};
app.onpointerup = (e) => {
  if (drag?.id === e.pointerId) endDrag(false);
};
app.onpointercancel = app.onlostpointercapture = (e) => {
  if (drag?.id === e.pointerId) endDrag(true);
};
window.addEventListener("blur", () => endDrag(true));

app.addEventListener(
  "error",
  (e) => {
    if (e.target.tagName === "IMG" && e.target.parentElement?.id !== "stage")
      msg("圖片載入失敗，請確認網路後重新整理。");
  },
  true,
);
app.innerHTML = "<section>正在讀取可用座號…</section>";
if (!navigator.onLine) {
  lobby = JSON.parse(localStorage.getItem("lobby") || "null");
  if (lobby) home();
}
refreshHome();
