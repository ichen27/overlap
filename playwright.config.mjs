// The browser tests: the app in a real browser against the local preview (scripts/dev-server.mjs),
// which starts here with a database that is kept nowhere.
//
// Chromium only: the test that paints with a finger sends real touch input through the Chrome
// DevTools Protocol, which the other browsers do not speak.
import { defineConfig } from "@playwright/test";

const PORT = 4177;

export default defineConfig({
  testDir: "tests/browser",
  // The tests share one database and build on each other, so they run one at a time, in order.
  workers: 1,
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  reporter: "list",
  use: { baseURL: `http://127.0.0.1:${PORT}`, browserName: "chromium" },
  webServer: {
    command: `node scripts/dev-server.mjs --port ${PORT} --database :memory:`,
    url: `http://127.0.0.1:${PORT}/__slice/me`,
    reuseExistingServer: false,
  },
});
