import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";

const directory = await fs.mkdtemp(path.join(os.tmpdir(), "aunote-preview-"));
let browser;
try {
  function generate(name) {
    const output = path.join(directory, `${name}-预览.html`);
    execFileSync(process.execPath, ["tools/preview-questionnaire.mjs", `examples/${name}.json`, output]);
    return pathToFileURL(output).href;
  }
  const comparisonURL = generate("fan-remote-ab-usability");
  const annotationURL = generate("ear-image-range-test");
  browser = await chromium.launch({
    executablePath: process.env.AUNOTE_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
  });
  const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const frame = page.frameLocator("iframe");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  const action = (name) => frame.locator(`[data-action="${name}"]`);
  const headings = frame.locator(".question-title");
  const counter = frame.locator(".form-counter");
  const next = action("next-question");

  await page.goto(comparisonURL);
  await frame.getByRole("heading", { name: "问卷预览模式" }).waitFor();
  assert.deepEqual(await frame.locator("html").evaluate(() => [innerWidth, innerHeight]), [402, 874]);
  assert.equal(await counter.textContent(), "1/17");
  assert.equal(await headings.textContent(), "使用 A 遥控器打开风扇");
  assert.equal(await frame.locator(".progress-block + .question-card").count(), 1);
  assert.equal(await headings.locator(".question-variant").evaluate((element) => getComputedStyle(element).color), "rgb(182, 83, 0)");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await frame.locator("html").evaluate(() => [innerWidth, innerHeight]), [390, 844]);
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.equal(await action("previous-question").isDisabled(), true);
  await frame.locator("[data-task-toggle]").click();
  await next.click();
  assert.equal(await counter.textContent(), "2/17", "预览应可跳过正在计时的必填任务");
  await action("previous-question").click();
  assert.equal(await counter.textContent(), "1/17");

  for (let step = 0; step < 13; step += 1) await next.click();
  for (const metric of ["操作有多容易记住？", "操作有多便捷？", "按键反馈有多清楚？", "你对整体操作有多满意？"]) {
    assert.deepEqual(await headings.allTextContents(), [`A 遥控器：${metric}`, `B 遥控器：${metric}`]);
    assert.equal(await frame.getByText("支持到小数点后一位", { exact: false }).count(), 2);
    if (!(await next.isDisabled())) await next.click();
  }
  assert.equal(await counter.textContent(), "17/17");
  assert.equal(await next.textContent(), "预览结束");
  assert.equal(await next.isDisabled(), true);

  await page.goto(annotationURL);
  await frame.getByRole("heading", { name: "问卷预览模式" }).waitFor();
  await next.click();
  const annotation = frame.locator(".annotation-canvas");
  await annotation.waitFor();
  assert.match(await annotation.locator("image").getAttribute("href"), /^data:image\/png;base64,/);
  assert.notEqual(await annotation.getAttribute("viewBox"), "0 0 1149 1368", "预览须保留侧面底图裁切");
  await frame.locator("[data-annotation-brush]").fill("0.04");
  assert.deepEqual(await frame.locator("html").evaluate(() => indexedDB.databases()), [], "预览不能创建采集数据库");
  assert.deepEqual(errors, []);
  console.log("通过：402×874 预览尺寸、独立 HTML 离线打开、进度条下直接展示题目、评分同页、跳过必填和活动计时、标注底图及无本地采集数据。");
} finally {
  await browser?.close();
  await fs.rm(directory, { recursive: true, force: true });
}
