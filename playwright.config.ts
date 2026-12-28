import { defineConfig, devices } from "@playwright/test";

const url = "http://localhost:3000";

export default defineConfig({
  testDir: "./tests",
  // GitHub 서버에는 그래픽 카드가 없어 3D를 그리는 데 오래 걸립니다.
  timeout: 180_000,
  expect: { timeout: 60_000 },
  use: { baseURL: url },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"], deviceScaleFactor: 1 } },
  ],
  webServer: { command: "npm run start", url, reuseExistingServer: !process.env.CI },
});
