import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import JSZip from "jszip";

const url = process.env.AUNOTE_TEST_URL || "http://127.0.0.1:4173/";
const browser = await chromium.launch({ executablePath: process.env.AUNOTE_CHROME_PATH });
try {
  const context = await browser.newContext({ locale: "zh-CN",
    viewport: { width: 402, height: 874 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    reducedMotion: "reduce"
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const action = (name) => page.locator(`[data-action="${name}"]`);
  const toggle = page.locator("[data-task-toggle]");
  const reset = page.locator("[data-task-reset]");
  const clock = page.locator("[data-task-clock]");
  const notes = page.locator("[data-task-notes]");
  const status = page.locator("[data-task-status]");
  const result = (value) => page.locator(`[data-task-result][value="${value}"]`);
  const waitForTaskFlowPage = (number) => page.locator(".form-counter").filter({ hasText: new RegExp(`^${number + 1}/10$`) }).waitFor();

  await page.goto(url);
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await action("templates").first().click();
  await page.locator("#template-file-input").setInputFiles("tests/fixture-timed-task.json");
  await page.getByText("问卷已导入", { exact: true }).waitFor();
  await page.locator('[data-template-id="headphone-usability-timer-demo"] .template-row-choice').click();
  await action("select-template").click();
  await action("start-form").click();
  const instructions = page.getByRole("heading", { name: "请让用户执行任务，计时，并判断结果", exact: true });
  await instructions.waitFor();
  await action("leave-form").click();
  await action("continue-draft").click();
  await instructions.waitFor();
  await action("next-question").click();
  await page.getByRole("heading", { name: "打开风扇" }).waitFor();
  assert.equal(await instructions.count(), 0);
  const task = page.getByRole("region", { name: "打开风扇", exact: true });
  assert.equal(await task.locator(".question-number").textContent(), "Q1.");
  assert.equal(await task.getByText("必填", { exact: true }).isVisible(), true);
  const timer = task.getByRole("region", { name: "计时器" });
  assert.equal(await timer.getByText("计时器", { exact: true }).evaluate((label) => label.closest(".timed-task-card")), null);
  assert.equal(await result("success").isChecked(), false);
  assert.equal(await result("failure").isChecked(), false);
  assert.equal(await result("success").isEnabled(), false);
  const [startBox, resetBox] = await Promise.all([toggle.boundingBox(), reset.boundingBox()]);
  assert.ok(Math.abs(startBox.width - resetBox.width) < 1 && Math.abs(startBox.height - resetBox.height) < 1);
  assert.equal(await toggle.evaluate((el) => getComputedStyle(el).backgroundColor), "rgb(193, 232, 204)");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), 402);
  assert.equal(await status.isHidden(), true);
  const hesitation = page.locator('[data-task-event="犹豫"]');
  await hesitation.dblclick();
  assert.equal(await notes.inputValue(), "犹豫");
  assert.equal(await hesitation.isDisabled(), true);
  const stage = page.locator("[data-task-stage]");
  const firstStageColor = await stage.evaluate((el) => getComputedStyle(el).backgroundColor);

  await toggle.click();
  assert.equal(await toggle.textContent(), "结束");
  assert.equal(await status.isHidden(), true);
  await page.waitForFunction(() => getComputedStyle(document.querySelector("[data-task-toggle]")).backgroundColor === "rgb(239, 148, 148)");
  await action("next-question").click();
  await page.locator(".validation-message").filter({ hasText: "请先结束计时" }).waitFor();
  await page.locator('[data-task-event="误触"]').click();
  assert.match(await notes.inputValue(), /\[\d\d:\d\d\.\d\d\] 误触/);
  await page.waitForFunction(async () => {
    const { getDraft } = await import("./js/db.js");
    const draft = await getDraft("headphone-usability-timer-demo@1.1");
    return draft?.answers["play-first"]?.notes?.includes("误触");
  });
  await page.reload();
  await action("continue-draft").click();
  assert.equal(await status.textContent(), "计时中断");
  assert.equal(await clock.textContent(), "00:00.00");
  assert.match(await notes.inputValue(), /误触/);
  assert.equal(await hesitation.isDisabled(), true);

  await toggle.click();
  await page.waitForFunction(() => document.querySelector("[data-task-clock]").textContent !== "00:00.00");
  await toggle.click();
  assert.equal(await toggle.textContent(), "启动");
  assert.equal(await toggle.isEnabled(), true);
  assert.equal(await status.isHidden(), true);
  const stoppedClock = await clock.textContent();
  await page.locator('[data-task-event="求助"]').click();
  assert.match(await notes.inputValue(), /\n求助$/);
  for (const [value, color] of [["success", "rgb(73, 137, 95)"], ["failure", "rgb(217, 130, 130)"]]) {
    await result(value).check();
    await page.waitForFunction((expected) => {
      const checkedInput = document.querySelector("[data-task-result]:checked");
      return checkedInput && getComputedStyle(checkedInput).borderTopColor === expected;
    }, color);
    const appearance = await result(value).evaluate((input) => {
      const ring = getComputedStyle(input);
      const card = getComputedStyle(input.closest("label"));
      return { width: ring.width, ring: ring.borderTopColor, dot: ring.backgroundColor, card: card.backgroundColor };
    });
    assert.deepEqual(appearance, { width: "20px", ring: color, dot: color, card: "rgb(255, 255, 255)" });
  }
  assert.equal(await clock.textContent(), stoppedClock);
  await toggle.click();
  assert.equal(await toggle.textContent(), "结束");
  assert.ok(await clock.textContent() >= stoppedClock, "再次启动应从累计用时继续");
  assert.equal(await result("failure").isChecked(), true);
  await page.waitForFunction((previous) => document.querySelector("[data-task-clock]").textContent > previous, stoppedClock);
  await toggle.click();
  const accumulatedClock = await clock.textContent();
  assert.ok(accumulatedClock > stoppedClock);
  await action("next-question").click();
  await page.getByRole("heading", { name: "提高风速" }).waitFor();
  await action("previous-question").click();
  await waitForTaskFlowPage(1);
  assert.equal(await clock.textContent(), accumulatedClock);
  assert.equal(await result("failure").isChecked(), true);
  await reset.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "取消" }).click();
  assert.equal(await clock.textContent(), accumulatedClock);
  await reset.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "复位" }).click();
  await page.waitForFunction(() => document.querySelector("[data-task-clock]").textContent === "00:00.00");
  assert.equal(await result("failure").isChecked(), false);
  assert.match(await notes.inputValue(), /误触/);

  for (const [number, expected] of [[1, "failure"], [2, "success"], [4, "success"], [5, "success"]]) {
    if (number === 4) {
      await waitForTaskFlowPage(3);
      await action("next-question").click();
    }
    await waitForTaskFlowPage(number);
    if (number === 4) assert.notEqual(await stage.evaluate((el) => getComputedStyle(el).backgroundColor), firstStageColor);
    await toggle.click();
    await toggle.click();
    await result(expected).check();
    await action("next-question").click();
  }
  for (const [index, score] of [4, 5, null, 4].entries()) {
    await waitForTaskFlowPage(index + 6);
    if (score !== null) {
      const option = page.locator(`[data-action="select-rating"][data-value="${score}"]`);
      await option.click();
      await page.locator(`[data-action="select-rating"][data-value="${score}"].selected`).waitFor();
    }
    await action("next-question").click();
  }
  await page.locator(".home-screen").waitFor();
  await action("analysis").click();
  const summaries = page.locator("[data-task-summary]");
  await summaries.first().waitFor();
  assert.equal(await summaries.count(), 4);
  assert.match(await summaries.first().textContent(), /成功率0%[^]*成功用时中位数—/);
  assert.match(await summaries.nth(1).textContent(), /成功率100%[^]*成功用时中位数[\d.]+ 秒/);
  const scoreRows = page.locator("[data-score-summary] tbody tr");
  assert.equal(await scoreRows.count(), 4);
  assert.deepEqual(await scoreRows.first().locator("td").allTextContents(), ["4", "4", "1"]);
  assert.deepEqual(await scoreRows.nth(2).locator("td").allTextContents(), ["—", "—", "0"]);
  await page.locator(".nav-top-bar .back-button").click();

  const [download] = await Promise.all([page.waitForEvent("download"), action("export-xlsx").click()]);
  const workbook = await JSZip.loadAsync(await fs.readFile(await download.path()));
  const responses = await workbook.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(responses, /直觉操作 · 打开风扇－用时（秒）/);
  assert.match(responses, /<c r="D2"><v>\d+(?:\.\d+)?<\/v><\/c>/);
  assert.match(responses, /<c r="E2" t="inlineStr"><is><t xml:space="preserve">失败<\/t>/);
  assert.match(responses, /误触/);

  const legacyHasNoScoreConfig = await page.evaluate(async () => {
    const { getRecords, getTemplate, putTemplate, putRecord, setSetting } = await import("./js/db.js");
    const latestKey = "headphone-usability-timer-demo@1.1";
    const legacyKey = "headphone-usability-timer-demo@1.0";
    const template = await getTemplate(latestKey);
    await putTemplate({ ...template, key: legacyKey, version: "1.0", analyses: template.analyses.filter(({ type }) => type !== "scoreSummary") });
    for (const record of await getRecords(latestKey)) {
      await putRecord({ ...record, templateKey: legacyKey });
    }
    await setSetting("currentTemplateKey", legacyKey);
    return !(await getTemplate(legacyKey)).analyses.some(({ type }) => type === "scoreSummary");
  });
  assert.equal(legacyHasNoScoreConfig, true);
  await page.reload();
  await action("analysis").click();
  await scoreRows.first().waitFor();
  assert.deepEqual(await scoreRows.first().locator("td").allTextContents(), ["4", "4", "1"]);
  await page.locator(".nav-top-bar .back-button").click();

  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await context.setOffline(true);
  await page.reload();
  await action("start-form").click();
  await instructions.waitFor();
  await action("next-question").click();
  await toggle.click();
  await toggle.click();
  assert.equal(await result("success").isEnabled(), true);
  assert.deepEqual(errors, []);
  console.log("通过：计时操作和颜色、复位、草稿中断恢复、翻页、简易分析、Excel 数值导出及离线计时。");
} finally {
  await browser.close();
}
