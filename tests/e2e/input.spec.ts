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
