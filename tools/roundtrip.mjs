import { chromium } from "playwright";
import { existsSync, writeFileSync, statSync } from "node:fs";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const url = (process.argv[2] ?? "http://localhost:4173") + "/?qa";
const create = async () => {
  const p = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  p.on("pageerror", (e) => console.log("Page error", e.message));
  await p.goto(url);
  await p.getByRole("button", { name: "Studio", exact: true }).click();
  await p.waitForSelector(".music .cue");
  return p;
};
const p = await create();
await p.screenshot({ path: "docs/qa/m1/screens/studio.png" });
const results = [];
for (const [name, command] of [
  ["Relay", "sample"],
  ["Carrier", "area"],
]) {
  await p.locator("[data-act=" + command + "]").click();
  const downloaded = p.waitForEvent("download", { timeout: 90000 });
  await p.locator("[data-act=export]").click();
  const file = "work/" + name + ".syncstage";
  await (await downloaded).saveAs(file);
  const second = await create();
  await second.route("**/audio/**", (r) => r.abort());
  await second.locator("#package").setInputFiles(file);
  await second
    .waitForFunction(
      () =>
        window.qa().game.stage.assets[0] &&
        document.querySelector("[data-prop=seed]") &&
        document.querySelector("#inspector h3:nth-of-type(2)")?.textContent.includes("section"),
      null,
      { timeout: 15000 },
    )
    .catch(() => {});
  if (name === "Carrier") {
    await second.locator("#seek").fill("129");
    await second.locator("#seek").press("Tab");
  }
  await second.locator("[data-act=play]").click();
  await second.waitForFunction(() => window.qa().score?.mixer.peak("Music") > 0.001);
  const record = await second.evaluate(() => {
    const { game, score } = window.qa();
    return {
      stage: game.stage.name,
      assets: game.stage.assets.length,
      local: score.bank.files.size,
      hats: ["HatTip", "HatFoot", "HatOpen"].filter((id) => score.bank.buffers.has(id)),
      hull: [38, 45, 52, 59].filter((root) => score.bank.buffers.has("Hull" + root)),
      tracks: game.stage.tracks.length,
      cues: game.stage.events.length,
      cameras: game.camera.length,
      gestures: ["Return", "Crescent", "Relay"].map((path) =>
        game.stage.events.filter((e) => e.kind === "spawn" && e.path === path).length,
      ),
      gateHits: game.section.map((s) => s.gateHits),
      at: game.tick,
      master: score.mixer.peak("Master"),
    };
  });
  if (record.assets !== record.local) throw Error("Local audio round trip failed");
  if (record.hats.length !== 3) throw Error("Missing lock instrument in portable stage");
  if (record.hull.length !== 4) throw Error("Missing lower percussion in portable stage");
  if (name === "Carrier" && (record.gestures.includes(0) || record.cameras < 60))
    throw Error("Missing gesture or flight key in portable stage");
  results.push({ ...record, bytes: statSync(file).size });
  console.log(record);
  await second.close();
}
writeFileSync("docs/qa/m1/studio.json", JSON.stringify(results, null, 2) + "\n");
await browser.close();
