import assert from "node:assert/strict";
import { validateTemplate, normalizeStoredOptions } from "../js/questionnaire-schema.js";
import { fieldValidation, formatAnswer } from "../js/answers.js";
import { responseSheets } from "../js/response-export.js";
import { categoricalFrequencies, scoreSummary } from "../js/statistics.js";

const template = (field, version = "1") => ({
  schemaVersion: 1, id: "check", title: "测试", version, fields: [{ id: "q", label: "问题", ...field }]
});
const choice = template({ type: "singleChoice", options: [{ id: 1, label: "样品 A" }] });
assert.throws(() => validateTemplate(choice), /选项ID/);
const old = normalizeStoredOptions(validateTemplate(choice, { legacy: true }));
assert.equal(formatAnswer(old.fields[0], { value: "1" }), "样品 A");
assert.match(fieldValidation(old.fields[0], { value: "2" }), /重新选择/);
const score = template({ type: "rating", min: 1, max: 5, unknownOption: { id: "01", label: "无法判断" } });
assert.throws(() => validateTemplate(score), /无法判断/);
const legacyScore = validateTemplate(score, { legacy: true }).fields[0];
assert.equal(scoreSummary(legacyScore, [{ answers: { q: "01" } }]).count, 0);
assert.equal(formatAnswer(legacyScore, "01"), "无法判断");
legacyScore.unknownOption.id = "1";
const frequencies = categoricalFrequencies(legacyScore, [1, "1", 1].map(q => ({ answers: { q } })));
assert.deepEqual(frequencies.options.map(o => o.count), [2, 0, 0, 0, 0, 1]);

const repeated = template({ type: "repeatedNumber", required: true, repeatCount: 3, minEntries: 0 });
assert.throws(() => validateTemplate(repeated), /最少填写数量/);
const field = validateTemplate(repeated, { legacy: true }).fields[0];
assert.match(fieldValidation(field, []), /至少填写1次/);
field.minEntries = 3;
assert.match(fieldValidation(field, ["1", "2"]), /至少填写3次/);
assert.equal(fieldValidation(field, ["1", "2", "9"]), "");
assert.equal(fieldValidation({ ...field, required: false }, []), "");
const v1 = validateTemplate(template({ ...field, unit: "mm" }));
const v2 = validateTemplate(template({ ...field, repeatCount: 2, minEntries: 1, unit: "cm" }, "2"));
const record = { templateKey: v1.key, answers: { q: ["1", "2", "9"] } };
assert.throws(() => responseSheets(v2, [record], String), /版本不一致/);
assert.deepEqual(responseSheets(v1, [record], String)[0].rows[1].slice(3), [1, 2, 9, 4, 8]);
console.log("通过：版本隔离、重复测量、历史选项和评分");
