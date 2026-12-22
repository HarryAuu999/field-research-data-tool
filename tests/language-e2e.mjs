import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import JSZip from "jszip";
import { languageFor } from "../js/i18n.js";

for (const locale of ["zh", "zh-TW", "zh-Hans-CN"]) assert.equal(languageFor(locale), "zh-CN");
for (const locale of ["en-US", "en-GB", "de-DE"]) assert.equal(languageFor(locale), "en");

const url = process.env.AUNOTE_TEST_URL || "http://127.0.0.1:4173/";
assert.ok(["127.0.0.1", "localhost"].includes(new URL(url).hostname));
const browser = await chromium.launch({ executablePath: process.env.AUNOTE_CHROME_PATH });
try {
  const context = await browser.newContext({ locale: "en-GB", viewport: { width: 320, height: 650 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  const action = name => page.locator('[data-action="' + name + '"]').first().click();
  const check = async () => {
    const text = await page.locator("body").innerText();
    assert.doesNotMatch(text, /[一-鿿]|\{\d+\}/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth));
  };
  await page.goto(url);
  await page.getByText("Ear thickness and fit", { exact: true }).waitFor();
  assert.equal(await page.locator("html").getAttribute("lang"), "en");
  assert.match(await page.locator('[rel="manifest"]').getAttribute("href"), /manifest\.en\./);
  await check();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await action("templates");
  await page.getByText("Ear contact and pain mapping", { exact: false }).waitFor();
  await check();
  await page.locator('[data-action="open-template"][data-key="ear-anthropometry-survey@1.4"]').click();
  await page.getByText("Survey overview", { exact: true }).waitFor();
  await check();
  await action("select-template");
  await action("start-form");
  await action("next-question");
  await page.locator(".validation-message").filter({ hasText: "Name" }).waitFor();
  await check();
  await page.locator("[data-field-input]").fill("Demo");
  await action("next-question");
  await action("select-single");
  await action("next-question");
  await page.locator("[data-field-input]").fill("33");
  await action("next-question");
  for (const value of ["4.5", "5.2"]) {
    await page.locator("[data-repeat-input]").first().fill(value);
    await action("next-question");
  }
  await page.locator("[data-angle-slider]").press("ArrowRight");
  await check();
  for (let i = 0; i < 4; i++) await action("next-question");
  await action("analysis");
  await page.locator(".image-angle-chart").waitFor();
  await check();
  await action("home");
  const [download] = await Promise.all([page.waitForEvent("download"), action("export-xlsx")]);
  const zip = await JSZip.loadAsync(await fs.readFile(await download.path()));
  const sheet = await zip.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(sheet, /Response ID/);
  assert.match(sheet, /Reading 1/);
  assert.doesNotMatch(sheet, /[一-鿿]/);
  await action("templates");
  await page.locator("#template-file-input").setInputFiles("examples/headphone-fit.en.json");
  await page.locator('[data-template-row="headphone-fit-example-en@1.0"] .template-row-choice').click();
  await action("select-template");
  await action("start-form");
  for (let i = 0; i < 3; i++) {
    await page.locator('[data-action="select-rating"][data-value="4"]').click();
    await action("next-question");
  }
  await page.locator(".annotation-hit-area").click();
  await check();
  await action("next-question");
  await page.locator("[data-field-input]").fill("当前问卷");
  await action("next-question");
  await action("analysis");
  await page.locator("[data-heatmap-overlay]").waitFor();
  await page.getByText("Score summary", { exact: true }).first().waitFor();
  await check();
  const snapshot = async () => page.evaluate(async () => (await import(document.querySelector('script[type=module][src]').src.replace("app.js", "db.js"))).exportDatabaseState());
  const original = await snapshot();
  assert.ok(original.records.some(record => record.answers.comments === "当前问卷"));
  await page.addInitScript(() => Object.defineProperty(navigator, "language", { get: () => "zh-TW" }));
  await page.reload();
  await page.getByText("当前问卷", { exact: true }).waitFor();
  await page.getByText("Headphone fit and comfort", { exact: true }).waitFor();
  const after = await snapshot();
  for (const key of ["templates", "drafts", "records"]) assert.deepEqual(original[key], after[key]);
  assert.deepEqual(errors, []);
  console.log("English & Chinese, offline, survey entry, analysis, Excel and stored content passed.");
} finally {
  await browser.close();
}
