import { test, expect } from "@playwright/test";
import type { Runner } from "../../src/game/runner";
declare global {
  interface Window {
    read: () => Runner;
  }
}
test.use({ viewport: { width: 800, height: 450 }, hasTouch: true });
test("pointer capture, cancel, blur, touch, mobile HUD", async ({ page }) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  const count = () => page.evaluate(() => window.read().volleys);
  await page.mouse.move(170, 225);
  await page.mouse.down();
  await page.mouse.move(630, 225);
  await page.evaluate(() => window.dispatchEvent(new Event("blur")));
  await page.mouse.up();
  expect(await count()).toBe(0);
  await page.getByRole("button", { name: "Resume", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  const c = await page.context().newCDPSession(page);
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: 110, y: 225 }] });
  await c.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: 690, y: 225 }] });
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  expect(await count()).toBe(1);
  expect(await page.evaluate(() => window.read().maxLocks)).toBe(8);
});
test("standard controller drives live UI and trigger, disconnect safe", async ({ page }) => {
  await page.addInitScript(() => {
    Object.assign(window, { pad: [...Array(16).fill(0)] });
    Object.defineProperty(navigator, "getGamepads", {
      value: () => [
        {
          mapping: "standard",
          index: 0,
          axes: [Reflect.get(window, "pad")[7] * (Reflect.get(window, "reverse") ? -1 : 1), 0],
          buttons: Reflect.get(window, "pad").map((value: number) => ({ value })),
        },
      ],
    });
  });
  await page.goto("/?qa");
  const push = async (i: number, v: number) => {
    await page.evaluate(
      ([i, v]) => {
        Reflect.get(window, "pad")[i] = v;
      },
      [i, v],
    );
    await page.evaluate(
      () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r()))),
    );
  };
  await push(0, 0);
  await push(0, 1);
  await push(0, 0);
  await expect(page.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  await push(7, 1);
  await page.evaluate(() => {
    Reflect.set(window, "reverse", true);
    window.dispatchEvent(new Event("gamepaddisconnected"));
  });
  await push(7, 0);
  expect(await page.evaluate(() => window.read().volleys)).toBe(0);
  await push(7, 1);
  await push(7, 0);
  expect(await page.evaluate(() => window.read().volleys)).toBe(1);
});
test("touch cancel, multi-pointer and orientation never commit a volley", async ({ page }) => {
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).tap();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  const c = await page.context().newCDPSession(page);
  const finger = { id: 1, x: 170, y: 225 },
    other = { id: 2, x: 560, y: 225 };
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger, other] });
  await c.send("Input.dispatchTouchEvent", {
    type: "touchMove",
    touchPoints: [finger, { ...other, x: 410 }],
  });
  expect(await page.evaluate(() => window.read().aim.pos.x)).toBeLessThan(-0.4);
  await c.send("Input.dispatchTouchEvent", { type: "touchCancel", touchPoints: [] });
  expect(await page.evaluate(() => [window.read().aim.owner, window.read().volleys])).toEqual(["", 0]);
  await c.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [finger] });
  await page.evaluate(() => window.dispatchEvent(new Event("orientationchange")));
  await c.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.getByText("Resume")).toBeVisible();
  expect(await page.evaluate(() => window.read().volleys)).toBe(0);
});
test("captured mouse can leave the canvas; lost capture and hidden page are safe", async ({ page }) => {
  await page.setViewportSize({ width: 960, height: 450 });
  await page.goto("/?qa");
  await page.getByRole("button", { name: "Start", exact: true }).click();
  await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  await page.mouse.move(200, 225);
  await page.mouse.down();
  await page.mouse.move(940, 225);
  await page.mouse.up();
  expect(await page.evaluate(() => window.read().volleys)).toBe(1);
  await page.mouse.move(200, 225);
  await page.mouse.down();
  await page.evaluate(() => {
    const el = document.getElementById("scene")!;
    const id = Number(window.read().aim.owner.slice(1));
    el.dispatchEvent(new PointerEvent("lostpointercapture", { pointerId: id }));
  });
  await page.mouse.up();
  await page.evaluate(() => {
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByText("Resume")).toBeVisible();
  expect(await page.evaluate(() => [window.read().aim.owner, window.read().volleys])).toEqual(["", 1]);
});
