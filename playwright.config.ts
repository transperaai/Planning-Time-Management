import { defineConfig, devices } from "@playwright/test";

const PORT = 3200;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "off",
  },
  // Tall enough that a whole day of the week grid fits on screen while dragging.
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 1000 } } }],
  webServer: {
    // A production build against a throwaway embedded database, with dummy Google
    // credentials so the sign-in button is live (tests never complete a Google sign-in).
    command: `rm -rf .data/e2e && npx next build && npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      PGLITE_DIR: ".data/e2e",
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-e2e",
      GOOGLE_CLIENT_ID: "e2e-client-id.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "e2e-client-secret",
    },
  },
});
