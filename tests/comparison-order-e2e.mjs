import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import JSZip from "jszip";

const variants = ["A", "B"];
const firstTasks = variants.map((variant) => ({
  id: `task-${variant}-first`, label: `使用 ${variant} 遥控器打开风扇`, variant,
  type: "timedTask", required: true, stage: "直觉操作", comparisonBlock: "first"
}));
const learnedTasks = firstTasks.map((field) => ({
  ...field, id: `task-${field.variant}-learned`, stage: "学习后操作", comparisonBlock: "learned"
}));
const scores = variants.map((variant) => ({
  id: `score-${variant}`, label: `${variant} 操作评分`, variant, type: "number",
  integer: false, required: true, page: "operation-score"
}));
const instructions = {
  id: "timedTaskInstructions",
  type: "section",
  label: "计时前确认设备就绪",
  description: "请将测试设备恢复到初始状态。"
};
const template = {
  schemaVersion: 1,
  id: "comparison-order-regression",
  version: "1.0",
  title: "遥控器测试（AB 随机）",
  comparisonOrder: "alternate",
  fields: [instructions, ...firstTasks, { id: "learning", label: "统一学习", type: "section" }, ...learnedTasks, ...scores],
  analyses: [
    { type: "timedTaskSummary", fields: [...firstTasks, ...learnedTasks].map(({ id }) => ({ id })) },
    { type: "scoreSummary", fields: scores.map(({ id }) => ({ id })) }
  ]
};
const browser = await chromium.launch({
  executablePath: process.env.AUNOTE_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
});
try {
  const context = await browser.newContext({ locale: "zh-CN", viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  const page = await context.newPage();
  const action = (name) => page.locator(`[data-action="${name}"]`);
  const toggle = page.locator("[data-task-toggle]");
  const variantBadge = page.locator(".question-title .question-variant");

  async function checkTask(variant, questionNumber, stage = "直觉操作") {
    await variantBadge.filter({ hasText: variant }).waitFor();
    assert.equal(await variantBadge.getAttribute("data-variant"), variant);
    assert.equal(await page.locator(".question-number").textContent(), `Q${questionNumber}.`);
    assert.equal(await page.locator("[data-task-stage]").textContent(), stage);
    const appearance = await variantBadge.evaluate((element) => {
      const { color, fontWeight } = getComputedStyle(element);
      return { color, fontWeight };
    });
    const color = variant === "A" ? "rgb(182, 83, 0)" : "rgb(117, 65, 166)";
    assert.deepEqual(appearance, { color, fontWeight: "600" });
  }

  async function finishTask() {
    await toggle.click();
    await toggle.click();
    await page.locator('[data-task-result][value="success"]').check();
    await action("next-question").click();
  }

  async function startSample() {
    await action("start-form").click();
    await page.getByRole("heading", { name: instructions.label, exact: true }).waitFor();
    assert.equal(await page.locator(".question-description").textContent(), instructions.description);
    assert.equal(await page.locator(".form-counter").textContent(), "1/7");
    await action("next-question").click();
  }

  async function completeSample(first, second, reload) {
    await startSample();
    await checkTask(first, 1);
    if (reload) {
      await page.reload({ waitUntil: "networkidle" });
      await action("continue-draft").click();
      await checkTask(first, 1);
    }
    await finishTask();
    await checkTask(second, 2);
    await finishTask();
    await page.getByRole("heading", { name: "统一学习" }).waitFor();
    await action("previous-question").click();
    await checkTask(second, 2);
    await action("next-question").click();
    await page.getByRole("heading", { name: "统一学习" }).waitFor();
    await action("next-question").click();
    await checkTask(first, 3, "学习后操作");
    await finishTask();
    await checkTask(second, 4, "学习后操作");
    await finishTask();
    await page.getByRole("heading", { name: "A 操作评分" }).waitFor();
    assert.deepEqual(await page.locator(".question-title").allTextContents(), ["A 操作评分", "B 操作评分"]);
    assert.deepEqual(await page.locator(".question-number").allTextContents(), ["Q5.", "Q6."]);
    const inputs = page.locator("[data-field-input]");
    for (const [index, variant] of variants.entries()) {
      const input = inputs.nth(index);
      assert.equal(await input.getAttribute("inputmode"), "decimal");
      await input.fill(variant === first ? "4.5" : "3.5");
    }
    await action("next-question").click();
    await page.locator(".home-screen").waitFor();
  }

  await page.goto(process.env.AUNOTE_TEST_URL || "http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await action("templates").first().click();
  await page.locator("#template-file-input").setInputFiles({
    name: "comparison-test.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(template))
  });
  await page.getByText("问卷已导入", { exact: true }).waitFor();
  const listTitle = page.locator('[data-template-id="comparison-order-regression"] .template-name');
  assert.equal(await listTitle.locator(".template-comparison-label").textContent(), "（AB 随机）");
  await page.locator('[data-template-id="comparison-order-regression"] .template-row-choice').click();
  await action("select-template").click();
  const homeBadge = page.locator(".hero-title .template-comparison-label");
  await homeBadge.waitFor();
  assert.equal(await homeBadge.textContent(), "（AB 随机）");
  assert.deepEqual(await homeBadge.locator(".question-variant").evaluateAll((labels) =>
    labels.map((el) => [el.textContent, getComputedStyle(el).color])), [["A", "rgb(182, 83, 0)"], ["B", "rgb(117, 65, 166)"]]);

  await completeSample("A", "B", false);
  await completeSample("B", "A", true);

  await action("analysis").click();
  const summaries = page.locator("[data-task-summary]");
  await summaries.last().waitFor();
  assert.deepEqual(await summaries.locator("h3").allTextContents(), [
    "直觉操作 · 使用 A 遥控器打开风扇", "直觉操作 · 使用 B 遥控器打开风扇",
    "学习后操作 · 使用 A 遥控器打开风扇", "学习后操作 · 使用 B 遥控器打开风扇"
  ]);
  assert.equal(await summaries.getByText("100%", { exact: true }).count(), 4);
  const scoreRows = page.locator("[data-score-summary] tbody tr");
  assert.deepEqual(await scoreRows.first().locator("td").allTextContents(), ["4", "4", "2"]);
  assert.deepEqual(await scoreRows.last().locator("td").allTextContents(), ["4", "4", "2"]);
  await page.locator(".nav-top-bar .back-button").click();

  const [download] = await Promise.all([page.waitForEvent("download"), action("export-xlsx").click()]);
  const workbook = await JSZip.loadAsync(await fs.readFile(await download.path()));
  const responses = await workbook.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(responses, /测试顺序/);
  assert.match(responses, /<row r="2">[^]*A→B<\/t><\/is><\/c><\/row>/);
  assert.match(responses, /<row r="3">[^]*B→A<\/t><\/is><\/c><\/row>/);

  await startSample();
  await checkTask("A", 1);
  console.log("通过：A→B、B→A 各阶段交替、统一学习、A/B 评分同页、标题配色、草稿恢复和 Excel 顺序。");
} finally {
  await browser.close();
}
