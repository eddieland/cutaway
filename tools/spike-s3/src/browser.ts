/**
 * Spike S3 in headless Chromium: serves the lab, opens /spike-s3.html and prints what the
 * worker measured. `node tools/spike-s3/src/browser.ts` (after `npm run bake`).
 */
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const server = await createServer({
  root: `${root}apps/lab`,
  configFile: `${root}apps/lab/vite.config.ts`,
  server: { port: 5198, strictPort: true, host: "127.0.0.1" },
  logLevel: "warn",
});
await server.listen();
const browser = await chromium.launch();
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(String(error)));
await page.goto("http://127.0.0.1:5198/spike-s3.html");
await page.waitForSelector("body[data-done]", { timeout: 120_000 });
console.log(await page.locator("textarea").inputValue());
await browser.close();
await server.close();
