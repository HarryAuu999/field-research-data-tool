import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chromium } from "playwright";
import JSZip from "jszip";

const browser = await chromium.launch({
  executablePath: process.env.AUNOTE_CHROME_PATH || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
});
try {
  const page = await browser.newPage({ locale: "zh-CN", viewport: { width: 402, height: 874 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  const action = (name) => page.locator(`[data-action="${name}"]`);
  const next = action("next-question");
  const sampleChoice = (id) => page.locator(`[data-action="select-single"][data-option="${id}"]`);
  const sampleHeading = page.getByRole("heading", { name: "本次测试样品", exact: true });
  const toggle = page.locator("[data-task-toggle]");

  await page.goto(process.env.AUNOTE_TEST_URL || "http://127.0.0.1:4173/", { waitUntil: "networkidle" });
  await action("templates").first().click();
  await page.locator("#template-file-input").setInputFiles("examples/fan-remote-independent-usability.json");
  await page.getByText("问卷已导入", { exact: true }).waitFor();
  await page.locator('[data-template-id="fan-remote-independent-usability"] .template-row-choice').click();
  await action("select-template").click();

  for (const [id, success, score] of [["a", true, "4.5"], ["b", false, "2.5"], ["c", true, "3.5"]]) {
    await action("start-form").click();
    await sampleHeading.waitFor();
    if (id === "a") {
      await next.click();
      await page.locator(".validation-message").filter({ hasText: "请选择" }).waitFor();
    }
    await sampleChoice(id).click();
    await page.waitForFunction((code) =>
      document.querySelector(`[data-action="select-single"][data-option="${code}"]`)?.classList.contains("selected"), id);
    if (id === "a") {
      await action("leave-form").click();
      await page.reload({ waitUntil: "networkidle" });
      await action("continue-draft").click();
      await sampleHeading.waitFor();
      assert.match(await sampleChoice(id).getAttribute("class"), /\bselected\b/);
    }
    await next.click();
    await page.getByRole("heading", { name: "请让用户执行任务，计时，并判断结果", exact: true }).waitFor();
    await next.click();

    for (const stage of ["直觉操作", "学习后操作"]) {
      if (stage === "学习后操作") {
        await page.getByRole("heading", { name: "统一学习", exact: true }).waitFor();
        await next.click();
      }
      for (const label of ["打开风扇", "把风速从一档调到二档", "设定 1 小时后关机"]) {
        await page.getByRole("heading", { name: label, exact: true }).waitFor();
        const tag = page.locator("[data-task-stage]");
        assert.equal(await tag.textContent(), stage);
        if (id === "a" && label === "打开风扇") {
          const metrics = await page.locator(".timed-task > .question-meta").evaluate((meta) => ({
            gap: document.querySelector(".timed-task-label").getBoundingClientRect().top - meta.getBoundingClientRect().bottom,
            tagColor: getComputedStyle(document.querySelector("[data-task-stage]")).backgroundColor
          }));
          assert.equal(metrics.gap, 18);
          assert.equal(metrics.tagColor, stage === "直觉操作" ? "rgb(236, 238, 240)" : "rgb(232, 240, 251)");
        }
        await toggle.click();
        await toggle.click();
        const result = success || stage === "学习后操作" ? "success" : "failure";
        await page.locator(`[data-task-result][value="${result}"]`).check();
        await next.click();
      }
    }
    await page.getByRole("heading", { name: "操作有多便捷？" }).waitFor();
    await page.locator("[data-field-input]").fill(score);
    await next.click();
    await page.getByRole("heading", { name: "按键反馈有多清楚？" }).waitFor();
    await next.click();
    await page.locator(".home-screen").waitFor();
  }

  await action("analysis").click();
  const picker = page.getByLabel("查看样品");
  await picker.waitFor();
  assert.deepEqual(await picker.locator("option").allTextContents(),
    ["A 款遥控器（1 份）", "B 款遥控器（1 份）", "C 款遥控器（1 份）"]);
  const taskCards = page.locator("[data-task-summary]");
  assert.equal(await taskCards.count(), 6);
  const firstTask = taskCards.filter({ has: page.getByRole("heading", { name: "直觉操作 · 打开风扇", exact: true }) });
  const learnedTask = taskCards.filter({ has: page.getByRole("heading", { name: "学习后操作 · 打开风扇", exact: true }) });
  const firstScore = page.locator("[data-score-summary] tbody tr").first();
  for (const [index, rate, score] of [["0", "100%", "4.5"], ["1", "0%", "2.5"], ["2", "100%", "3.5"]]) {
    await picker.selectOption(index);
    await firstTask.getByText(rate, { exact: true }).waitFor();
    await learnedTask.getByText("100%", { exact: true }).waitFor();
    assert.deepEqual(await firstScore.locator("td").allTextContents(), [score, score, "1"]);
  }
  await page.locator(".nav-top-bar .back-button").click();

  const [exported] = await Promise.all([page.waitForEvent("download"), action("export-xlsx").click()]);
  const xlsx = await JSZip.loadAsync(await fs.readFile(await exported.path()));
  const responses = await xlsx.file("xl/worksheets/sheet1.xml").async("string");
  assert.match(responses, /<c r="D1"[^]*?本次测试样品/);
  for (const [row, variant] of [[2, "A"], [3, "B"], [4, "C"]]) {
    assert.match(responses, new RegExp(`<c r="D${row}"[^<]*><is><t[^>]*>${variant} 款遥控器</t>`));
  }
  console.log("通过：首次必填选组、草稿续填、3 款样品的独立汇总、Excel 样品列、计时说明页及阶段标签样式。");
} finally {
  await browser.close();
}
