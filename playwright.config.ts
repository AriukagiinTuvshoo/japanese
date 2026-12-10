import { defineConfig, devices } from "@playwright/test";

/**
 * Interaction smoke — build хийсэн `dist/`-ийг `vite preview`-ээр үйлчилж,
 * бодит browser дээр 5 үндсэн урсгалыг шалгана.
 *
 * `npm run build`-ийн дараа ажиллана (`dist/` шаардна). Тест бүр шинэ
 * browser context авдаг тул localStorage/IndexedDB тусгаарлагдана.
 */
export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  /* 16 цөмт машин дээр Playwright-ийн default (цөм/2 = 8) worker нь нэг
     `vite preview` процесс дээр бөөгнөрч, 30с timeout-ууд гаргадаг байв.
     3 worker тогтвортой (26 тест ~1.1м). CI дээр 2. */
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [["github"], ["list"]] : [["list"]],
  use: {
    baseURL: "http://127.0.0.1:4174",
    viewport: { width: 390, height: 844 },
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 } } }],
  webServer: {
    command: "npx vite preview --host 127.0.0.1 --port 4174 --strictPort",
    url: "http://127.0.0.1:4174",
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
