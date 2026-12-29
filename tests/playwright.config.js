// @ts-check
const { defineConfig, devices } = require("@playwright/test");

module.exports = defineConfig({
  testDir: "./e2e",
  timeout: 120000,
  expect: { timeout: 15000 },
  fullyParallel: false,
  workers: 1,
  retries: 1,
  reporter: [["list"], ["html", { open: "never" }]],
  use: {
    baseURL: process.env.BASE_URL || "https://iteratecoaching.com",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["iPhone 13"],
    browserName: "chromium"
  }
});
