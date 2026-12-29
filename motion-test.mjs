import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROME || undefined,
});
try {
  const p = await browser.newPage({
    isMobile: true,
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.goto("http://127.0.0.1:" + (process.env.TEST_PORT || 28822));
  await p.click('[data-key="seat:24"]');
  const ready = () => p.locator("#stage img").evaluate((i) => i.decode());
  const client = await p.context().newCDPSession(p);
  const swipe = async (dx) => {
    await ready();
    const b = await p.locator("#stage img").boundingBox();
    for (const [type, m] of [
      ["touchStart", 0],
      ["touchMove", 0.5],
      ["touchMove", 1],
      ["touchEnd", 1],
    ]) {
      await client.send("Input.dispatchTouchEvent", {
        type,
        touchPoints:
          type === "touchEnd"
            ? []
            : [{ x: b.x + b.width / 2 + dx * m, y: b.y + b.height / 2 }],
      });
      if (m === 1 && type === "touchMove")
        assert.match(
          await p.locator("#stage img").evaluate((e) => e.style.transform),
          /translateX/,
        );
    }
  };
  const value = () => p.locator("progress").evaluate((e) => e.value);
  await ready();
  assert.equal(await value(), 0);
  await swipe(40);
  await p.waitForTimeout(230);
  assert.equal(await value(), 0);
  await swipe(-115);
  assert.equal(await value(), 1);
  assert.equal(await p.locator(".flight b").innerText(), "淘汰");
  await swipe(105);
  assert.equal(await value(), 2);
  assert.equal(await p.locator(".flight b").innerText(), "喜歡");
  await ready();
  await p.keyboard.press("ArrowUp");
  assert.equal(await p.locator(".flight b").innerText(), "稍後再看");
  await p.waitForTimeout(550);
  assert.equal(await p.locator(".flight").count(), 0);
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.keyboard.press("ArrowDown");
  assert.equal(await p.locator(".flight").count(), 0);
  assert.equal(await value(), 2);
  await p.emulateMedia({ reducedMotion: "no-preference" });
  await ready();
  await p.click('[data-key="pin"]');
  await ready();
  await p.click('[data-key="no"]');
  await p.waitForTimeout(580);
  assert.equal(await p.locator("#stage > img").count(), 2);
  await p.click('[data-key="back"]');
  await p.waitForTimeout(520);
  assert.equal(await p.locator(".flight,.under,.sparks,.dragStamp").count(), 0);
  assert.equal(await value(), 2);
  assert.deepEqual(errors, []);
  console.log(
    "PASS threshold, drag, both swipes, keyboard, cleanup and reduced motion",
  );
} finally {
  await browser.close();
}
