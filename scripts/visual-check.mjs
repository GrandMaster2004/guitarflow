/**
 * Visual verification: register a user through the real UI, walk every page,
 * capture full-page screenshots and console/page errors.
 * Run: node scripts/visual-check.mjs [outDir]
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const OUT = process.argv[2] ?? "screens";
mkdirSync(OUT, { recursive: true });

const ROUTES = [
  ["dashboard", "/"],
  ["chords", "/chords"],
  ["chord-detail", "/chords/C-major"],
  ["practice", "/practice"],
  ["tuner", "/tuner"],
  ["metronome", "/metronome"],
  ["scales", "/scales"],
  ["fretboard", "/fretboard"],
  ["ear-training", "/ear-training"],
  ["songs", "/songs"],
  ["song-detail", "/songs/house-of-the-rising-sun"],
  ["analytics", "/analytics"],
  ["achievements", "/achievements"],
  ["youtube-sync", "/ai/youtube-sync"],
  ["chord-detection", "/ai/chord-detection"],
  ["coach", "/ai/coach"],
  ["settings", "/settings"],
];

const errors = [];
const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
});
const page = await ctx.newPage();
page.on("console", (m) => {
  if (m.type() === "error") errors.push({ page: page.url(), text: m.text().slice(0, 400) });
});
page.on("pageerror", (e) => errors.push({ page: page.url(), text: `PAGEERROR ${String(e).slice(0, 400)}` }));

async function shoot(name, waitMs = 900) {
  await page.waitForTimeout(waitMs);
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  console.log(`shot ${name}`);
}

// -- Auth pages (signed out) --------------------------------------------------
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await shoot("login");
await page.goto(`${BASE}/register`, { waitUntil: "networkidle" });
await shoot("register");

// -- Register through the real form -------------------------------------------
const email = `visual-${Date.now()}@test.local`;
await page.fill('input[name="name"]', "Riley Visual");
await page.fill('input[name="email"]', email);
await page.fill('input[name="password"]', "playwright-pass1");
await page.fill('input[name="confirm"]', "playwright-pass1");
await shoot("register-filled", 300);
await Promise.all([page.waitForURL(`${BASE}/`), page.click('button[type="submit"]')]);
console.log("registered + redirected to dashboard");

// -- Walk every app route ------------------------------------------------------
for (const [name, route] of ROUTES) {
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  await shoot(name);
}

// -- Mobile spot-checks ----------------------------------------------------------
const mob = await ctx.newPage();
await mob.setViewportSize({ width: 390, height: 844 });
mob.on("pageerror", (e) => errors.push({ page: mob.url(), text: `PAGEERROR ${String(e).slice(0, 400)}` }));
for (const [name, route] of [
  ["m-dashboard", "/"],
  ["m-practice", "/practice"],
  ["m-song", "/songs/amazing-grace"],
  ["m-login", "/login"],
]) {
  await mob.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  await mob.waitForTimeout(700);
  await mob.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
  console.log(`shot ${name}`);
}

writeFileSync(path.join(OUT, "errors.json"), JSON.stringify(errors, null, 2));
console.log(`\nconsole/page errors: ${errors.length}`);
for (const e of errors.slice(0, 12)) console.log(` - [${e.page}] ${e.text}`);

await browser.close();
