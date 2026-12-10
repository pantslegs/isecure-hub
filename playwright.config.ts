import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "./tests/browser",
  workers: 1,
  timeout: 900000,
  use: {
    baseURL: "http://127.0.0.1:3180",
    viewport: { width: 1440, height: 1000 },
    launchOptions: {
      executablePath: process.env.BROWSER_EXECUTABLE || undefined,
    },
  },
  webServer: process.env.PW_EXTERNAL_SERVER
    ? undefined
    : {
        command: "node tests/browser-server.mjs",
        url: "http://127.0.0.1:3180/health/ready",
        timeout: 90000,
        reuseExistingServer: false,
      },
  reporter: "list",
});
