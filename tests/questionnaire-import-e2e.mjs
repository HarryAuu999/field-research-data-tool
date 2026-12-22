import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch({ executablePath: process.env.AUNOTE_CHROME_PATH });
try {
  const context = await browser.newContext({ locale: "zh-CN", viewport: { width: 402, height: 874 } });
  const page = await context.newPage();
  const row = (key) => page.locator(`[data-template-row="${key}"]`);
  const action = (name) => page.locator(`[data-action="${name}"]`);
  const choice = (key) => row(key).locator(".template-row-choice");
  const activeKey = () => page.evaluate(async () =>
    (await import("./js/db.js")).getSetting("currentTemplateKey")
  );
  const current = "ear-anthropometry-survey@1.4";
  const pending = "ear-hook-annotation-acceptance@1.1";
  const template = {
    schemaVersion: 1,
    id: "import-selection-regression",
    title: "ZZZ 导入测试",
    version: "1.0",
    importedAt: "2000-01-01T00:00:00.000Z",
    fields: [{ id: "note", label: "备注", type: "shortText" }]
  };

  async function importVersion(version) {
    await page.locator("#template-file-input").setInputFiles({
      name: "import-selection.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ ...template, version }))
    });
    await row(`${template.id}@${version}`).waitFor();
  }

  let navigations = 0;
  page.on("framenavigated", frame => { if (frame === page.mainFrame()) navigations++; });
  await page.goto(process.env.AUNOTE_TEST_URL || "http://127.0.0.1:4173/");
  await page.locator(".home-screen").waitFor();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await page.evaluate(async (fixture) => {
    const { putTemplate } = await import("./js/db.js");
    const { validateTemplate } = await import("./js/questionnaire-schema.js");
    for (let index = 0; index < 16; index += 1) {
      await putTemplate(validateTemplate({ ...fixture, id: `import-fixture-${index}` }));
    }
  }, template);
  assert.equal(navigations, 1, "首次离线接管不应刷新页面");
  await page.reload();
  await action("templates").first().click();
  await choice(pending).click();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => window.scrollY > 0);
  await importVersion("1.0");
  await page.waitForFunction(() => window.scrollY === 0);
  const firstImport = `${template.id}@1.0`;
  assert.deepEqual({
    current: await activeKey(),
    selected: await page.locator("[data-template-row].is-selected").getAttribute("data-template-row"),
    first: await page.locator("[data-template-row]").first().getAttribute("data-template-row")
  }, { current, selected: pending, first: firstImport });
  await choice(firstImport).click();
  assert.equal(await activeKey(), current);
  await action("select-template").click();
  await page.locator(".home-screen").waitFor();
  assert.equal(await activeKey(), firstImport);

  await action("templates").first().click();
  await importVersion("1.1");
  const secondImport = `${template.id}@1.1`;
  assert.equal(await activeKey(), firstImport);
  assert.equal(await page.locator("[data-template-row]").first().getAttribute("data-template-row"), secondImport);
  assert.equal(await page.locator(`[data-template-id="${template.id}"]`).count(), 1);
  assert.equal(await row(secondImport).locator(".template-current-status").textContent(), "当前 V1.0");
  assert.equal(await choice(secondImport).getAttribute("aria-pressed"), "true");
  assert.equal(await action("select-template").getAttribute("data-key"), firstImport);
  assert.equal(await action("select-template").isDisabled(), true);
  await choice(secondImport).click();
  assert.equal(await activeKey(), firstImport);
  await action("select-template").click();
  await page.locator(".home-screen").waitFor();
  assert.equal(await activeKey(), secondImport);

  await action("templates").first().click();
  await choice(current).click();
  const revisedPending = "ear-anthropometry-survey@99.0";
  await page.locator("#template-file-input").setInputFiles({
    name: "import-selection-pending.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ ...template, id: "ear-anthropometry-survey", version: "99.0" }))
  });
  await row(revisedPending).waitFor();
  assert.equal(await choice(revisedPending).getAttribute("aria-pressed"), "true");
  assert.equal(await row(revisedPending).locator("[data-template-selection-version]").textContent(), "已选 V1.4");
  assert.equal(await action("select-template").getAttribute("data-key"), current);
  assert.equal(await activeKey(), secondImport);

  await page.evaluate(async () => (await import("./js/db.js")).setSetting("currentTemplateKey", null));
  await page.reload();
  await page.getByText("尚未选择问卷", { exact: true }).waitFor();
  await action("templates").first().click();
  await importVersion("1.2");
  assert.equal(await activeKey(), null);
  assert.equal(await page.locator("[data-template-row].is-selected").count(), 0);
  assert.equal(await action("select-template").isDisabled(), true);
  console.log("通过：新导入问卷置顶，原有当前问卷和临时选择保持，确认后才切换。");
} finally {
  await browser.close();
}
