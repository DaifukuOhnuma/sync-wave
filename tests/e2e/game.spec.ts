import { test, expect } from "@playwright/test";
test("boots", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Sync-wave/);
  await expect(page.locator("main")).not.toBeEmpty();
});
