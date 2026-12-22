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
  const ratingURL = generate("full-feature-questionnaire");
  browser = await chromium.launch({
    executablePath: process.env.AUNOTE_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
  });
  const context = await browser.newContext({ locale: "zh-CN", offline: true, viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const frame = page.frameLocator("iframe");
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => { if (message.type() === "error") errors.push(message.text()); });
  const action = (name) => frame.locator(`[data-action="${name}"]`);
  const headings = frame.locator(".question-title");
  const counter = frame.locator(".form-counter");
  const next = action("next-question");
  const viewport = () => frame.locator("html").evaluate(() => [innerWidth, innerHeight]);
  const fontSize = (locator) => locator.evaluate((element) => getComputedStyle(element).fontSize);
  async function checkSectionPosition() {
    const section = frame.locator(".standalone-section-page .form-page-section");
    const [content, iframe, progress, navigation] = await Promise.all([
      section.boundingBox(),
      page.locator("iframe").boundingBox(),
      frame.locator(".progress-block").boundingBox(),
      frame.locator(".form-navigation").boundingBox()
    ]);
    const availableCenter = (progress.y + progress.height + navigation.y) / 2;
    assert.ok(Math.abs(content.y + content.height / 2 - availableCenter) < 1);
    assert.ok(Math.abs(content.x + content.width / 2 - iframe.x - iframe.width / 2) < 1);
    assert.equal(await headings.evaluate((element) => getComputedStyle(element).textAlign), "center");
    assert.equal(await fontSize(headings), "18px");
  }

  async function checkStagePosition() {
    const stage = frame.locator(".timed-task-caption [data-task-stage]");
    await stage.waitFor();
    const stageBox = await stage.boundingBox();
    const card = frame.getByRole("region", { name: "任务", exact: true }).locator(".timed-task-card");
    const cardBox = await card.boundingBox();
    assert.ok(stageBox.y + stageBox.height < cardBox.y);
    assert.ok(Math.abs(stageBox.x + stageBox.width - cardBox.x - cardBox.width) < 1);
  }

  await page.goto(comparisonURL);
  await frame.getByRole("heading", { name: "问卷预览模式" }).waitFor();
  assert.deepEqual(await viewport(), [402, 874]);
  assert.equal(await counter.textContent(), "1/18");
  assert.equal(await headings.textContent(), "请让用户执行任务，计时，并判断结果");
  await checkSectionPosition();
  assert.equal(await frame.locator("[data-task-toggle]").count(), 0);
  assert.equal(await action("previous-question").isDisabled(), true);
  assert.equal(await action("previous-question").textContent(), "上一页");
  assert.equal(await next.textContent(), "下一页");
  await next.click();
  assert.equal(await counter.textContent(), "2/18");
  assert.equal(await headings.textContent(), "使用 A 遥控器打开风扇");
  assert.equal(await frame.locator(".progress-block + .question-card").count(), 1);
  assert.equal(await headings.locator(".question-variant").evaluate((element) => getComputedStyle(element).color), "rgb(182, 83, 0)");
  await checkStagePosition();
  await page.setViewportSize({ width: 1440, height: 620 });
  assert.deepEqual(await viewport(), [402, 596]);
  assert.equal(await page.evaluate(() => document.documentElement.scrollHeight), 620);
  const iframeBox = await page.locator("iframe").boundingBox();
  const nextBox = await next.boundingBox();
  assert.ok(nextBox.y + nextBox.height <= iframeBox.y + iframeBox.height);
  await page.setViewportSize({ width: 390, height: 844 });
  assert.deepEqual(await viewport(), [390, 844]);
  await page.setViewportSize({ width: 1440, height: 900 });
  await frame.locator("[data-task-toggle]").click();
  await next.click();
  assert.equal(await counter.textContent(), "3/18", "预览应可跳过正在计时的必填任务");
  await action("previous-question").click();
  assert.equal(await counter.textContent(), "2/18");

  await next.click();
  await next.click();
  await checkStagePosition();
  await page.setViewportSize({ width: 320, height: 720 });
  await checkStagePosition();
  await page.setViewportSize({ width: 1440, height: 900 });
  await action("previous-question").click();
  await action("previous-question").click();

  for (let step = 0; step < 6; step += 1) await next.click();
  assert.equal(await headings.textContent(), "统一学习");
  await page.setViewportSize({ width: 320, height: 620 });
  await checkSectionPosition();
  await page.setViewportSize({ width: 1440, height: 900 });
  for (let step = 0; step < 7; step += 1) await next.click();
  for (const metric of ["操作有多容易记住？", "操作有多便捷？", "按键反馈有多清楚？", "你对整体操作有多满意？"]) {
    assert.deepEqual(await headings.allTextContents(), [`A 遥控器：${metric}`, `B 遥控器：${metric}`]);
    assert.equal(await frame.getByText("支持到小数点后一位", { exact: false }).count(), 2);
    if (!(await next.isDisabled())) await next.click();
  }
  assert.equal(await counter.textContent(), "18/18");
  assert.equal(await next.textContent(), "预览结束");
  assert.equal(await next.isDisabled(), true);

  await page.goto(annotationURL);
  await frame.getByRole("heading", { name: "问卷预览模式" }).waitFor();
  assert.equal(await action("previous-question").textContent(), "上一页");
  assert.equal(await next.textContent(), "下一页");
  await next.click();
  const annotation = frame.locator(".annotation-canvas");
  await annotation.waitFor();
  assert.equal(await fontSize(headings), "18px");
  assert.match(await annotation.locator("image").getAttribute("href"), /^data:image\/png;base64,/);
  assert.notEqual(await annotation.getAttribute("viewBox"), "0 0 1149 1368", "预览须保留侧面底图裁切");
  await frame.locator("[data-annotation-brush]").fill("0.04");
  assert.deepEqual(await frame.locator("html").evaluate(() => indexedDB.databases()), [], "预览不能创建采集数据库");

  await page.goto(ratingURL);
  await frame.getByRole("heading", { name: "问卷预览模式" }).waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(await frame.locator(".standalone-section-page").count(), 0);
  assert.equal(await fontSize(headings.first()), "18px");
  assert.equal(await fontSize(headings.last()), "18px");
  for (let step = 1; step < 8; step += 1) await next.click();
  assert.equal(await headings.textContent(), "满意度");
  assert.equal(await fontSize(headings), "18px");
  const guidance = frame.locator(".question-title + .question-description");
  const ratings = frame.locator(".question-description + .rating-grid .rating-button");
  assert.equal(await guidance.textContent(), "1 分表示很不满意，3 分表示一般，5 分表示很满意。");
  assert.deepEqual(await ratings.allTextContents(), ["1", "2", "3", "4", "5"]);
  await ratings.nth(2).click();
  assert.match(await guidance.textContent(), /体验基本符合预期。$/);
  await frame.getByRole("button", { name: "无法判断", exact: true }).click();
  assert.equal(await guidance.textContent(), "1 分表示很不满意，3 分表示一般，5 分表示很满意。");
  assert.deepEqual(errors, []);
  console.log("通过：预览随窗口调整高度、阶段标签固定、题干统一 18 px、评分说明在按钮上方、HTML 离线打开、标注底图及无本地采集数据。");
} finally {
  await browser?.close();
  await fs.rm(directory, { recursive: true, force: true });
}
