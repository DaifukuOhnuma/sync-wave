import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";
export default defineConfig({
  testDir: "tests/e2e",
  expect: { timeout: 12000 },
  timeout: 90000,
  workers: 1,
  use: {
    baseURL: "http://127.0.0.1:4173",
    trace: "retain-on-failure",
    launchOptions: {
      executablePath:
        !process.env.CI && existsSync("/usr/bin/chromium") ? "/usr/bin/chromium" : undefined,
      args: ["--enable-unsafe-swiftshader", "--disable-dev-shm-usage"],
    },
  },
  webServer: {
    command: "npm run preview -- --host 127.0.0.1 --strictPort --bypass-lock",
    port: 4173,
    reuseExistingServer: !process.env.CI,
  },
});
