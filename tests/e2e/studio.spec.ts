import { test, expect, type Page } from "@playwright/test";
const act = (p: Page, key: string) =>
  p
    .locator('[data-act="' + key + '"]')
    .first()
    .click();
const edit = async (p: Page, k: string, v: string) => {
  const el = p.locator('[data-prop="' + k + '"]').first();
  await el.fill(v);
  await el.press("Tab");
};
const open = async (p: Page) => {
  await p.goto("/?qa");
  await p.getByRole("button", { name: "Studio", exact: true }).click();
  await expect(p.locator("#bbt")).toBeVisible();
};
test("authors a new project, trims, undoes a move, saves and opens the portable stage in a fresh context", async ({
  page: p,
  browser,
}, info) => {
  test.setTimeout(120000);
  await open(p);
  await act(p, "new");
  await edit(p, "name", "Polar");
  await p.locator("#wav").setInputFiles(["public/audio/Workshop.wav", "public/audio/roll.wav"]);
  await expect(p.locator(".music .cue")).toHaveCount(2);
  await act(p, "add:spawn");
  await p.locator("[data-prop=family]").selectOption("Echo");
  await p.locator("#seek").fill("4");
  await p.locator("#seek").press("Enter");
  await act(p, "add:spawn");
  await act(p, "add:camera");
  await edit(p, "fov", "74");
  await act(p, "add:visual");
  await p.locator("[data-prop=scene]").selectOption("Sync");
  await expect(p.locator(".spawn .cue")).toHaveCount(2);
  const clip = p.locator(".music .cue").first();
  const rect = (await clip.boundingBox())!;
  await p.mouse.move(rect.x + 16, rect.y + 8);
  await p.mouse.down();
  await p.mouse.move(rect.x + 93, rect.y + 8);
  await p.mouse.up();
  await expect(p.locator("[data-prop=tick]")).toHaveValue("3840");
  await act(p, "undo");
  await expect(p.locator("[data-prop=tick]")).toHaveValue("0");
  await act(p, "redo");
  await edit(p, "length", "3840");
  await act(p, "duplicate");
  await expect(p.locator(".music .cue")).toHaveCount(3);
  await act(p, "remove");
  await expect(p.locator(".music .cue")).toHaveCount(2);
  await act(p, "save");
  await expect(p.locator("#dirty")).toHaveText("Saved");
  await p.reload();
  await p.getByRole("button", { name: "Studio", exact: true }).click();
  await act(p, "load");
  await p.getByRole("button", { name: "Polar", exact: true }).click();
  await expect(p.locator("#summary")).toContainText("Polar");
  const path = info.outputPath("Polar.syncstage");
  const downloaded = p.waitForEvent("download");
  await act(p, "export");
  await (await downloaded).saveAs(path);
  const second = await browser.newPage();
  try {
    await open(second);
    await second.route("**/audio/**", (route) => route.abort());
    await second.locator("#package").setInputFiles(path);
    await expect(second.locator("#summary")).toContainText("Polar");
    await expect(second.locator(".music .cue")).toHaveCount(2);
    await act(second, "play");
    await second.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Music") > 0.0001);
    await act(second, "mix");
    await second.locator("[data-mix=mute]").first().check();
    await expect(second.locator("[data-mix=mute]").first()).toBeChecked();
    await act(second, "mix");
    await act(second, "stop");
    await act(second, "test");
    await expect(second.getByRole("button", { name: "Pause" })).toBeVisible();
    expect(await second.evaluate(() => window.read().actors[0].family)).toBe("Echo");
    await second.keyboard.press("Escape");
    await second.getByText("Return to Studio").click();
    await expect(second.locator("#summary")).toContainText("Polar");
  } finally {
    await second.close();
  }
});
test("loads exported audio from Stage Select, resumes and re-enters Studio", async ({ page: p }) => {
  await p.goto("/?qa");
  await p.getByText("Stage Select", { exact: true }).click();
  const choose = p.waitForEvent("filechooser");
  await p.locator('[data-do="open-stage"]').click();
  await (await choose).setFiles("docs/qa/m1/Relay.syncstage");
  await expect(p.getByText("Relay • 45 s")).toBeVisible();
  await p.locator('[data-do="start"]').click();
  await p.waitForFunction(() => Reflect.get(window, "qa")().score?.mixer.peak("Music") > 0.001);
  expect(await p.evaluate(() => window.read().stage.durationTicks)).toBe(24 * 3840);
  await p.keyboard.press("Escape");
  await p.locator('[data-do="home"]').click();
  await p.locator('[data-do="studio"]').click();
  await act(p, "sample");
  await p.locator("#until").fill("2");
  await p.locator("#looping").check();
  await act(p, "play");
  await p.waitForFunction(() => window.read().tick > 1920);
  await p.waitForFunction(() => window.read().tick < 1920);
  await act(p, "stop");
  await expect(p.locator("#bbt")).toHaveText("1:1:0");
});
