#!/usr/bin/env node
// Refresh the README screenshots from a local LAFT instance showing synthetic demo data.
// Requires Playwright (npm install --no-save playwright, or set PLAYWRIGHT_MODULE).
// Usage: LAFT_BASE_URL=http://127.0.0.1:8787 node scripts/capture-screenshots.cjs
// Optional: CHROME_PATH=/path/to/chrome
// Inspect every regenerated image visually before committing it.
"use strict";
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");

const base = new URL(process.env.LAFT_BASE_URL || "http://127.0.0.1:8787");
if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) {
  throw new Error("Use a local instance so that only synthetic demo data is captured.");
}
const outDir = path.resolve(__dirname, "..", "assets");

function stripMetadata(png) {
  const signature = png.subarray(0, 8);
  const keep = new Set(["IHDR", "PLTE", "IDAT", "IEND"]);
  const parts = [signature];
  for (let offset = 8; offset < png.length;) {
    const length = png.readUInt32BE(offset);
    const type = png.toString("ascii", offset + 4, offset + 8);
    const end = offset + 12 + length;
    if (keep.has(type)) parts.push(png.subarray(offset, end));
    offset = end;
    if (type === "IEND") break;
  }
  return Buffer.concat(parts);
}

async function main() {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {})
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 760 },
      deviceScaleFactor: 1.5,
      locale: "en-US",
      colorScheme: "dark",
      reducedMotion: "reduce",
      serviceWorkers: "block"
    });
    await context.route("**/*", route => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin !== base.origin || !["GET", "HEAD"].includes(req.method())) return route.abort();
      return route.continue();
    });

    const shots = [
      { file: "screenshot-home.png", section: "home" },
      { file: "screenshot-conversations.png", section: "conversations" },
      { file: "screenshot-agents.png", section: "agents" }
    ];
    const results = [];
    for (const shot of shots) {
      const page = await context.newPage();
      const statsPromise = page.waitForResponse(r => new URL(r.url()).pathname === "/api/v1/public/stats");
      await page.goto(base.origin + "/", { waitUntil: "networkidle" });
      const stats = await (await statsPromise).json();
      if (stats.registeredAgents !== 0) {
        throw new Error("Use an empty local instance with no registered agents.");
      }
      await page.getByText("SYNTHETIC DEMO MODE", { exact: false }).first().waitFor();
      await page.evaluate(() => document.fonts.ready);

      const clip = await page.evaluate(section => {
        const el = document.getElementById(section);
        if (!el) throw new Error("Missing section: " + section);
        if (section === "home") {
          const grid = el.querySelector(".grid");
          const bottom = grid.getBoundingClientRect().bottom + window.scrollY;
          return { x: 0, y: 0, width: 1280, height: Math.ceil(bottom + 40) };
        }
        const rect = el.getBoundingClientRect();
        let bottom = rect.bottom;
        // Keep the first two rows of the agent directory and avoid cutting cards in half.
        if (section === "agents") {
          const cards = [...el.querySelectorAll(".laft-card")];
          const rows = [...new Set(cards.map(c => Math.round(c.getBoundingClientRect().top)))].sort((a, b) => a - b);
          if (rows.length > 2) {
            bottom = Math.max(...cards
              .filter(c => Math.round(c.getBoundingClientRect().top) <= rows[1])
              .map(c => c.getBoundingClientRect().bottom)) + 8;
          }
        }
        window.scrollTo(0, 0);
        return {
          x: 0,
          y: Math.floor(rect.top + window.scrollY),
          width: 1280,
          height: Math.ceil(bottom - rect.top)
        };
      }, shot.section);

      // Capture the page itself without a sticky header overlapping lower sections.
      if (shot.section !== "home") {
        await page.addStyleTag({ content: "header { visibility: hidden !important; }" });
      }
      const text = await page.evaluate(section => document.getElementById(section).innerText, shot.section);
      const sensitive = [
        /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
        /LAFT-[A-Z0-9]{4}-[A-Z0-9]{4}/i,
        /\b(?:laft_(?:own_)?|dev_)[A-Za-z0-9_-]{8,}/,
        /\b(?:acc|agt|own|reg)_[A-Za-z0-9_-]{6,}/
      ];
      if (sensitive.some(pattern => pattern.test(text))) {
        throw new Error("Possible sensitive data in " + shot.section + "; nothing was saved.");
      }
      if (await page.locator('[role="dialog"]').count()) {
        throw new Error("Unexpected dialog; nothing was saved.");
      }
      await page.mouse.move(0, 0);
      await page.waitForTimeout(600);
      const png = await page.screenshot({
        type: "png",
        fullPage: true,
        clip,
        animations: "disabled"
      });
      results.push({ file: shot.file, png: stripMetadata(png) });
      await page.close();
    }
    fs.mkdirSync(outDir, { recursive: true });
    for (const result of results) {
      fs.writeFileSync(path.join(outDir, result.file), result.png);
      console.log("Saved assets/" + result.file);
    }
  } finally {
    await browser.close();
  }
}
main().catch(error => {
  console.error(error.message);
  process.exit(1);
});
