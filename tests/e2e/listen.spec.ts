import { test, expect } from "@playwright/test";
test("seeks to a chapter and switches browser recordings at the same time", async ({ page }) => {
  await page.goto("/listen/index.html");
  const audio = page.locator("audio");
  const play = async (name: string, t: number, duration: number) => {
    await page.getByRole("button", { name, exact: true }).click();
    await page.waitForFunction(
      ([sec, length]) => {
        const el = document.querySelector("audio")!;
        return (
          el.readyState >= 2 && !el.paused && el.currentTime > sec && Math.abs(el.duration - length) < 1
        );
      },
      [t, duration],
    );
  };
  await play("打音と強弱あり", 0, 16.875);
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 12;
  });
  await play("打音と強弱なし", 12, 16.875);
  await play("中盤・低密度", 0, 45);
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 18;
  });
  await play("中盤・高密度", 18, 45);
  await play("ボス・高密度", 0, 79);
  await play("新しいハイハット", 0, 15);
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 7.5;
  });
  await play("以前のクリック", 7.5, 15);
  await play("ハイハットだけ", 7.5, 15);
  await play("無操作", 0, 15);
  await play("1体ずつ", 0, 15);
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 4;
  });
  await play("なぞり弾き", 4, 15);
  await play("演奏だけ", 4, 15);
  await play("ゲートの演奏", 0, 16.5);
  await expect(page.getByRole("link", { name: /1回の長押しで開く/ })).toHaveAttribute(
    "href",
    "../gate-lock.mp4",
  );
  await expect(page.getByRole("link", { name: "冒頭から通過までを動画で見る" })).toHaveAttribute(
    "href",
    "../flight.mp4",
  );
  await expect(page.getByRole("link", { name: /全区間のプレイ映像/ })).toHaveAttribute(
    "href",
    "../reel.mp4",
  );
  await expect(page.getByRole("link", { name: /2つのゲートを音付きで見る/ })).toHaveAttribute(
    "href",
    "../crossings.mp4",
  );
  await play("Synchronize", 135, 330);
  await play("Low", 0, 45);
  await audio.evaluate((el: HTMLAudioElement) => {
    el.currentTime = 12;
  });
  await play("High", 12, 45);
  await expect(page.locator("#source")).toHaveText("PLAY-HIGH");
  await play("PHASE ARRAY", 0, 79);
  await play("Resonance", 300, 330);
});
