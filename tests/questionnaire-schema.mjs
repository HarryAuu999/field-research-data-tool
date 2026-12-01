import assert from "node:assert/strict";
import fs from "node:fs";
import { normalizeTemplateImport, validateTemplate } from "../js/questionnaire-schema.js";

const fixedTime = "2026-09-14T00:00:00.000Z";
const baseTemplate = {
  schemaVersion: 1,
  id: "test-questionnaire",
  version: "1.0",
  title: "测试问卷",
  fields: [{ id: "name", type: "shortText", label: "姓名" }]
};

function expectInvalid(change, messagePattern) {
  const candidate = structuredClone(baseTemplate);
  change(candidate);
  assert.throws(() => validateTemplate(candidate, { importedAt: fixedTime }), messagePattern);
}

const validated = validateTemplate(baseTemplate, { importedAt: fixedTime });
const pairedExample = JSON.parse(fs.readFileSync(new URL("../examples/paired-t-test.json", import.meta.url), "utf8"));
assert.equal(validateTemplate(pairedExample).analyses[0].type, "pairedTTest");
const mismatchedPair = structuredClone(pairedExample);
mismatchedPair.fields[1].max = 7;
assert.throws(() => validateTemplate(mismatchedPair), /相同量表/);
const duplicatePair = structuredClone(pairedExample);
duplicatePair.analyses[0].fields[1].id = "comfortA";
assert.throws(() => validateTemplate(duplicatePair), /两道不同/);
assert.equal(validated.key, "test-questionnaire@1.0");
assert.equal(validated.importedAt, fixedTime);
assert.notEqual(validated, baseTemplate, "校验结果应为副本，避免修改导入来源");
assert.equal(normalizeTemplateImport({ ...baseTemplate, schemaVersion: "1" }).schemaVersion, 1, "导入未兼容字符串版本1");
assert.equal(normalizeTemplateImport({ questionnaire: baseTemplate }), baseTemplate, "导入未兼容questionnaire单层包装");
assert.equal(normalizeTemplateImport({ template: baseTemplate }), baseTemplate, "导入未兼容template单层包装");

const comparison = {
  ...baseTemplate,
  comparisonOrder: "alternate",
  fields: [
    ...baseTemplate.fields,
    { id: "taskA", type: "timedTask", label: "使用 A 开机", variant: "A" },
    { id: "taskB", type: "timedTask", label: "使用 B 开机", variant: "B" }
  ]
};
assert.equal(validateTemplate(comparison).comparisonOrder, "alternate");
assert.throws(() => validateTemplate({ ...comparison, comparisonOrder: "random" }), /仅支持 alternate/);
assert.throws(() => validateTemplate({ ...comparison, fields: comparison.fields.slice(0, 2) }), /A 和 B/);
assert.throws(() => validateTemplate({ ...comparison, fields: [comparison.fields[1], ...baseTemplate.fields, comparison.fields[2]] }), /每个测试阶段/);
assert.doesNotThrow(() => validateTemplate({
  ...comparison,
  fields: [...comparison.fields.slice(1), ...baseTemplate.fields, ...comparison.fields.slice(1).map((field) =>
    ({ ...field, id: field.id + "-learned", comparisonBlock: "learned" }))]
}));
assert.throws(() => validateTemplate({
  ...comparison,
  fields: comparison.fields.map((field) => ({ ...field, comparisonBlock: "first" }))
}), /需要指定方案/);
const pairedScores = comparison.fields.slice(1).map((field) => ({
  ...field, id: field.id + "-score", type: "number", page: "paired-score"
}));
assert.doesNotThrow(() => validateTemplate({ ...comparison, fields: [...comparison.fields, ...pairedScores] }));
assert.throws(() => validateTemplate({
  ...comparison, fields: [...comparison.fields, ...pairedScores.map((field) => ({ ...field, comparisonBlock: "scores" }))]
}), /同一页/);
assert.throws(() => validateTemplate({
  ...comparison, fields: [...comparison.fields, pairedScores[0], { ...pairedScores[1], variant: undefined }]
}), /同一页/);
assert.throws(() => validateTemplate({
  ...comparison, fields: [...comparison.fields.slice(0, 2), ...pairedScores, comparison.fields[2]]
}), /每个测试阶段/);

const independent = JSON.parse(fs.readFileSync(new URL("../examples/fan-remote-independent-usability.json", import.meta.url), "utf8"));
assert.equal(validateTemplate(independent).sampleGroupField, "sample");
assert.equal(validateTemplate(independent).fields[0].options.length, 3);
const misplacedGroup = structuredClone(independent);
misplacedGroup.fields.unshift({ id: "profile", type: "section", label: "开始测试" });
assert.throws(() => validateTemplate(misplacedGroup), /第一道必填单选题/);
const optionalGroup = structuredClone(independent);
optionalGroup.fields[0].required = false;
assert.throws(() => validateTemplate(optionalGroup), /第一道必填单选题/);
const sharedGroupPage = structuredClone(independent);
const [sampleField, ...otherFields] = sharedGroupPage.fields;
sampleField.page = "profile";
sharedGroupPage.fields = [sampleField, { id: "profile", type: "shortText", label: "编号", page: "profile" }, ...otherFields];
assert.throws(() => validateTemplate(sharedGroupPage), /独立的第一页/);

const layoutTemplate = structuredClone(baseTemplate);
layoutTemplate.recordLabelField = "name";
layoutTemplate.fields.push({ id: "age", type: "number", label: "年龄", page: "profile" });
layoutTemplate.fields[0].page = "profile";
assert.equal(validateTemplate(layoutTemplate, { importedAt: fixedTime }).fields[1].page, "profile");
const imageRangeTemplate = JSON.parse(fs.readFileSync(new URL("../examples/ear-image-range-test.json", import.meta.url), "utf8"));
assert.equal(validateTemplate(imageRangeTemplate, { importedAt: fixedTime }).fields.length, 7, "图片标注测试问卷无效");
assert.equal(validateTemplate(imageRangeTemplate, { importedAt: fixedTime }).analysis.type, "imageRangeHeatmap");
assert.equal(imageRangeTemplate.recordLabelField, "name", "验收问卷未用姓名命名样本");
expectInvalid((template) => {
  template.fields = [{ id: "area", type: "imageRange", label: "区域", image: { src: "./assets/ear-side.png" }, view: "side", annotationType: "pain", brushSize: 0.03, levels: [{ id: 1, label: "疼痛" }] }];
}, /正数宽高/);
expectInvalid((template) => {
  template.fields = [{ id: "area", type: "imageRange", label: "区域", image: { src: "./assets/ear-side.png", width: 1149, height: 1368 }, view: "side", annotationType: "pain", brushSize: 0.03, levels: [{ id: 2, label: "疼痛" }] }];
}, /连续等级/);
expectInvalid((template) => {
  template.fields = [{ id: "area", type: "imageRange", label: "区域", questionNumber: 0, image: { src: "./assets/ear-side.png", width: 1149, height: 1368 }, view: "side", annotationType: "pain", brushSize: 0.03, levels: [{ id: 1, label: "疼痛" }] }];
}, /questionNumber/);
expectInvalid((template) => {
  template.fields = [imageRangeTemplate.fields[1]];
  template.analysis = { type: "imageRangeHeatmap", fields: [{ id: "name" }] };
}, /热力图字段无效/);

expectInvalid((template) => { template.schemaVersion = 2; }, /schemaVersion/);
expectInvalid((template) => { template.fields.push({ ...template.fields[0] }); }, /题目ID重复/);
expectInvalid((template) => { template.fields[0].type = "unknown"; }, /不支持的题型/);
expectInvalid((template) => {
  template.fields = [{ id: "choice", type: "singleChoice", label: "选择", options: [] }];
}, /缺少选项/);
expectInvalid((template) => {
  template.fields = [{ id: "score", type: "rating", label: "评分", min: 5, max: 1 }];
}, /分值范围无效/);
expectInvalid((template) => {
  template.fields = [{ id: "measure", type: "repeatedNumber", label: "测量", repeatCount: 1 }];
}, /填写次数必须是2至10/);
expectInvalid((template) => {
  template.fields[0].image = { src: "https://example.com/image.png" };
}, /不能依赖外部网址/);
expectInvalid((template) => { template.recordLabelField = "missing"; }, /recordLabelField/);

const analyzed = structuredClone(baseTemplate);
analyzed.fields = [{ id: "score", type: "number", label: "分数" }];
analyzed.analysis = {
  type: "descriptiveDistribution",
  aggregation: "participantMean",
  statistics: ["count", "mean", "median"],
  binWidth: 0.5,
  percentiles: [25, 50, 75],
  fields: [{ id: "score", label: "分数", theme: "blue" }]
};
assert.equal(validateTemplate(analyzed, { importedAt: fixedTime }).analysis.type, "descriptiveDistribution");

expectInvalid((template) => {
  template.analysis = { type: "distribution", aggregation: "participantMean", fields: [{ id: "name" }] };
}, /至少需要一个百分位/);
expectInvalid((template) => {
  template.analysis = { type: "descriptiveDistribution", aggregation: "raw", fields: [{ id: "name" }] };
}, /参与者平均值/);
expectInvalid((template) => {
  template.analysis = { type: "descriptiveDistribution", aggregation: "participantMean", fields: [{ id: "name" }] };
}, /简易分析字段无效/);
expectInvalid((template) => {
  template.fields = [{ id: "score", type: "number", label: "分数" }];
  template.analysis = { type: "descriptiveDistribution", aggregation: "participantMean", fields: [{ id: "score", theme: "green" }] };
}, /主题色无效/);


const mixed = structuredClone(imageRangeTemplate);
mixed.fields.push(
  { id: "earThickness", type: "number", label: "耳厚", unit: "mm" },
  { id: "comfort", type: "rating", label: "舒适度", min: 1, max: 5 },
  { id: "choice", type: "singleChoice", label: "偏好", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] },
  { id: "reasons", type: "multiChoice", label: "原因", options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }
);
delete mixed.analysis;
mixed.analyses = [
  { type: "descriptiveDistribution", aggregation: "participantMean", fields: [{ id: "earThickness" }] },
  { type: "categoricalFrequency", fields: [{ id: "comfort" }, { id: "choice" }, { id: "reasons" }] },
  { type: "imageRangeHeatmap", fields: [{ id: "contactSide" }, { id: "painSide" }] }
];
const validatedMixed = validateTemplate(mixed, { importedAt: fixedTime });
assert.equal(validatedMixed.analyses.length, 3, "one questionnaire should support combined analysis types");
assert.equal(validatedMixed.analysis, undefined, "plural analysis should not invent legacy field");
assert.equal(validateTemplate(imageRangeTemplate, { importedAt: fixedTime }).analysis.type, "imageRangeHeatmap", "legacy analysis must remain valid");
assert.throws(() => validateTemplate({ ...mixed, analysis: analyzed.analysis }), /不能同时配置/);
assert.throws(() => validateTemplate({ ...mixed, analyses: [] }), /非空分析配置数组/);
assert.throws(() => validateTemplate({ ...mixed, analyses: [{ type: "categoricalFrequency", fields: [{ id: "earThickness" }] }] }), /选项频数分析字段无效/);
assert.throws(() => validateTemplate({ ...mixed, analyses: [{ type: "categoricalFrequency", fields: [{ id: "comfort" }, { id: "comfort" }] }] }), /无效或重复/);

console.log(JSON.stringify({ passed: true, scenarios: 28 }, null, 2));
