import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:" + (process.env.TEST_PORT || 28801);
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
});
const click = (p, k) => p.click('[data-key="' + k + '"]');
const ready = (p) => p.locator("#stage img").evaluate((i) => i.decode());
const page = async (width) => {
  const p = await browser.newPage({
    viewport: { width, height: 860 },
    isMobile: width < 500,
    hasTouch: width < 500,
  });
  p.on("dialog", (d) => d.accept());
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(25000);
  await p.goto(base);
  await p.waitForSelector(".seats");
  return p;
};
const errors = [];
try {
  const a = await page(390);
  assert.equal(await a.locator(".seats button").count(), 32);
  await click(a, "seat:19");
  await ready(a);
  await click(a, "yes");
  await a.waitForFunction(() =>
    document.querySelector("#status").innerText.includes("已儲存"),
  );
  const d = await page(1280);
  await click(d, "seat:19");
  await ready(d);
  assert.equal(
    await d.locator("#stage img").getAttribute("src"),
    await a.locator("#stage img").getAttribute("src"),
  );
  await d.close();
  console.log("same seat resume OK");
  await a.evaluate(async () => {
    for (let i = 1; i < 215; i++) {
      const img = document.querySelector("#stage img");
      await img.decode();
      document
        .querySelector('[data-key="' + (i % 3 ? "no" : "yes") + '"]')
        .click();
    }
  });
  await a.waitForSelector('[data-key="lock"]:enabled', { timeout: 90000 });
  await click(a, "lock");
  const receipt = await a.locator(".receipt").innerText();
  await a.reload();
  await a.waitForSelector(".seats");
  assert.equal(await a.locator(".seats button").count(), 31);
  assert.equal(await a.locator('[data-key="seat:19"]').count(), 0);
  await click(a, "saved:19");
  await a.waitForSelector(".receipt");
  const b = await page(1280);
  await b.click("#lookup summary");
  await b.fill("#code", receipt);
  await click(b, "lookup");
  await b.waitForSelector(".receipt");
  const get = async (seat) =>
    (await fetch(base + "/api/state?seat=" + seat)).json();
  assert((await get("19")).blocked);
  assert(!(await get("18")).rounds[0].tally);
  assert.equal((await get("18")).rounds[0].finished, 1);
  assert.deepEqual(errors, []);
  console.log(
    "PASS 215, lock, hidden seat, private live results, cross-device code",
  );
} finally {
  await browser.close();
}
