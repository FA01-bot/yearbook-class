import { chromium } from "playwright";
import assert from "node:assert/strict";
import path from "node:path";
import { init, blank, project, act } from "./engine.mjs";
import { ids } from "./public/model.mjs";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
});
const errors = [];
let slow = false,
  fail = false;
try {
  const base = "http://127.0.0.1:28009";
  const b = init(),
    r = b.rounds[0],
    s = "19",
    row = blank(s);
  r.endsAt = Date.UTC(2027, 0, 6, 23, 30);
  let writes = 0;
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce",
  });
  await ctx.route("**/*", async (route) => {
    const req = route.request(),
      u = new URL(req.url());
    assert.equal(u.origin, base);
    if (u.pathname === "/api/home")
      return route.fulfill({
        json: {
          round: 1,
          mode: "pick",
          locked: r.lockedSeats,
          history: [],
          closed: false,
          endsAt: r.endsAt,
        },
      });
    if (u.pathname === "/api/action") {
      writes++;
      act(b, row, req.postDataJSON());
    }
    if (u.pathname.startsWith("/api/"))
      return route.fulfill({
        json: project(b, s, row, req.headers()["x-view"]),
      });
    if (u.pathname.endsWith(".mp3")) {
      if (fail) return route.abort();
      if (slow) await new Promise((res) => setTimeout(res, 500));
    }
    const file = u.pathname === "/" ? "index.html" : u.pathname.slice(1);
    // Only local fixture files are used, even when testing 430 successive votes.
    return route.fulfill({
      path: path.resolve("public", file),
      ...(file.endsWith(".mjs") ? { contentType: "text/javascript" } : {}),
    });
  });
  const key = (p, k) => p.click('[data-key="' + k + '"]');
  const ready = (p) =>
    p
      .locator("#stage img")
      .last()
      .evaluate((i) => i.decode());
  const val = (p) => p.locator("progress").evaluate((i) => i.value);
  const page = async () => {
    const p = await ctx.newPage();
    p.setDefaultTimeout(9000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    await p.addInitScript(() => {
      window.starts = 0;
      const start = AudioBufferSourceNode.prototype.start;
      AudioBufferSourceNode.prototype.start = function () {
        window.starts++;
        window.source = this;
        return start.call(this, 0, this.buffer.duration - 0.25);
      };
    });
    await p.goto(base);
    await p.waitForSelector(".try");
    return p;
  };
  const a = await page(),
    d = await page();
  await d.setViewportSize({ width: 1220, height: 880 });
  const photo = (p) => p.locator("#stage img").last().getAttribute("src");
  const snap = async (p, name) => {
    if (process.env.SCREENSHOTS)
      await p.screenshot({
        path: ".wrangler/" + name + ".png",
        fullPage: true,
      });
  };
  await snap(a, "home");
  await key(a, "seat:19");
  await ready(a);
  assert.equal(
    await a.evaluate(() =>
      performance
        .getEntriesByType("resource")
        .some((e) => e.name.endsWith(".mp3")),
    ),
    false,
  );
  await snap(a, "voting");
  await key(a, "yes");
  await a.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("已儲存"),
  );
  const resume = await photo(a);
  await key(a, "album");
  await key(a, "tab:yes");
  assert.equal(await a.locator(".tile").count(), 1);
  await a.locator(".tile img").first().click();
  assert.equal(writes, 1);
  await key(a, "change:no");
  await a.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("已儲存"),
  );
  assert.equal(await a.locator(".tile").count(), 0);
  await key(a, "undo");
  await key(a, "leave");
  await a.waitForFunction(() =>
    document.querySelector("#status").textContent.includes("已儲存"),
  );
  assert.equal(await photo(a), resume);
  assert.equal(writes, 3);
  await key(a, "reload");
  await a.waitForSelector(".try");
  const original = await a.evaluate(() =>
    localStorage.getItem("class1:19:cache"),
  );
  for (const p of [a, d]) {
    await key(p, "demo");
    await ready(p);
    assert.equal(await val(p), 0);
    await key(p, "music");
    await p.waitForFunction(
      () => window.starts === 1 && window.source.context.currentTime > 0.6,
    );
    assert(
      await p.evaluate(
        () =>
          source.loop &&
          Math.abs(source.loopEnd - 75.001875) < 0.01 &&
          source.context.state === "running",
      ),
    );
    await key(p, "yes");
    await ready(p);
    await key(p, "album");
    await key(p, "tab:yes");
    await p.locator(".tile").first().click();
    await key(p, "change:later");
    await key(p, "tab:later");
    assert.equal(await p.locator(".tile").count(), 1);
    await key(p, "leave");
    assert.equal(await val(p), 0);
    assert.equal(await p.evaluate(() => starts), 1);
    await key(p, "music");
    await p.waitForFunction(() => source.context.state === "suspended");
    await key(p, "demo");
    await ready(p);
    await snap(p, p === a ? "practice" : "desktop");
  }
  const run = async (p, n) =>
    p.evaluate(async (n) => {
      for (let i = 0; i < n; i++) {
        await document.querySelector("#stage img").decode();
        document
          .querySelector('[data-key="' + (i % 2 ? "yes" : "no") + '"]')
          .click();
      }
    }, n);
  await run(a, 60);
  assert.equal(await val(d), 0);
  await key(a, "album");
  await key(a, "tab:yes");
  await a.waitForTimeout(350);
  await snap(a, "album");
  await a.locator(".tile").nth(16).click();
  const y = await a.locator("#album").evaluate((x) => x.scrollTop);
  await snap(a, "editor");
  await key(a, "change:no");
  assert.equal(await a.locator(".tile").count(), 29);
  assert(
    Math.abs((await a.locator("#album").evaluate((x) => x.scrollTop)) - y) < 5,
  );
  await key(a, "leave");
  for (const n of [155, 215]) {
    await run(a, n);
    assert.match(await a.locator("#app").innerText(), /測試完成/);
    await ready(a);
    assert.equal(await val(a), 0);
  }
  assert.equal(writes, 3);
  assert.equal(
    await a.evaluate(() => localStorage.getItem("class1:19:cache")),
    original,
  );
  assert.equal(
    await a.evaluate(() => localStorage.getItem("class-music")),
    "off",
  );
  await key(a, "reload");
  await key(a, "seat:19");
  await ready(a);
  assert.equal(await photo(a), resume);
  assert.equal(await val(a), 1);
  assert.equal(await a.evaluate(() => starts), 0);
  await d.reload();
  for (const i of ids)
    if (!row.votes[s][i])
      act(b, row, {
        type: "vote",
        seat: s,
        rev: row.rev[s],
        epoch: 1,
        round: 1,
        i,
        value: i < 30 ? "yes" : "no",
        id: crypto.randomUUID(),
      });
  await key(d, "seat:19");
  await d.waitForSelector(".complete");
  await key(d, "review");
  await key(d, "tab:yes");
  await d.locator(".tile").first().click();
  await key(d, "change:no");
  await key(d, "leave");
  await d.waitForSelector("[data-key=lock]:enabled");
  await key(d, "lock");
  await d.waitForSelector(".receipt");
  assert.equal(await d.locator("[data-key=review]").count(), 0);
  assert.equal(r.lockedSeats.length, 1);
  await d.reload();
  slow = true;
  await key(d, "demo");
  await ready(d);
  await key(d, "music");
  await d.waitForSelector("#music[aria-pressed=true]");
  await key(d, "music");
  await d.waitForTimeout(800);
  assert.equal(await d.evaluate(() => starts), 0);
  assert.equal(
    await d.evaluate(() => localStorage.getItem("class-music")),
    "off",
  );
  await d.reload();
  fail = true;
  await key(d, "demo");
  await ready(d);
  await key(d, "music");
  await d.waitForFunction(() =>
    document.querySelector("#music").innerText.includes("重試"),
  );
  await key(d, "yes");
  assert.equal(await val(d), 1);
  fail = false;
  await key(d, "music");
  await d.waitForFunction(() => starts === 1);
  await d.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      value: true,
      configurable: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await d.waitForFunction(() => source.context.state === "suspended");
  await d.evaluate(() => {
    delete document.hidden;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await d.waitForFunction(() => source.context.state === "running");
  assert.equal(await d.evaluate(() => starts), 1);
  assert.deepEqual(errors, []);
  console.log(
    "PASS mobile and desktop, private trial x2, no official trial writes, resume, album, undo, ready edits, audio loop, mute and lock",
  );
} finally {
  await browser.close();
}
