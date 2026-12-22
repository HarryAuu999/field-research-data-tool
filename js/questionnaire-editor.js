import { t } from "./i18n.js?v=1.5.7";
const TYPE_LABELS = {
  shortText: t("短文字"),
  longText: t("长文字"),
  number: t("数字"),
  repeatedNumber: t("重复数字"),
  singleChoice: t("单选"),
  multiChoice: t("多选"),
  rating: t("评分"),
  timedTask: t("计时任务"),
  imageRange: t("图片范围标注"),
  imageAngle: t("图片角度"),
  section: t("标题与备注")
};

export const EDITABLE_FIELD_TYPES = Object.entries(TYPE_LABELS).filter(([value]) => !["imageRange", "imageAngle"].includes(value)).map(([value, label]) => ({ value, label }));
export const SUPPORTED_FIELD_TYPES = new Set(Object.keys(TYPE_LABELS));

export function fieldTypeName(type) {
  return TYPE_LABELS[type] || t("专用题型");
}

export function nextQuestionnaireVersion(version) {
  const match = String(version || "").trim().match(/^(\d+)(?:\.(\d+))?$/);
  if (!match) return `${String(version || "1.0").trim()}.1`;
  const major = Number(match[1]);
  const minor = Number(match[2] || 0) + 1;
  return `${major}.${minor}`;
}

function uniqueToken(prefix) {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function newQuestionnaireId(sourceId = "questionnaire") {
  return uniqueToken(`${sourceId}-copy`);
}

export function newFieldId(type, fields = []) {
  const prefix = type === "section" ? "section" : "question";
  const used = new Set(fields.map((field) => field.id));
  let id = uniqueToken(prefix);
  while (used.has(id)) id = uniqueToken(prefix);
  return id;
}

export function newOptionId(field) {
  const used = new Set((field.options || []).map((option) => option.id));
  let id = uniqueToken("option");
  while (used.has(id)) id = uniqueToken("option");
  return id;
}

export function makeQuestion(type, fields = []) {
  const common = {
    id: newFieldId(type, fields),
    type,
    label: type === "section" ? t("新标题") : t("新问题"),
    description: "",
    required: false
  };
  if (["shortText", "longText"].includes(type)) return { ...common, placeholder: "" };
  if (type === "number") return { ...common, placeholder: "", unit: "", integer: false };
  if (type === "repeatedNumber") return { ...common, repeatCount: 3, minEntries: 1, unit: "", placeholder: "" };
  if (type === "timedTask") return { ...common, label: t("新任务"), required: true };
  if (["singleChoice", "multiChoice"].includes(type)) {
    const field = { ...common, options: [] };
    field.options = [
      { id: newOptionId(field), label: t("选项1") },
      { id: newOptionId({ ...field, options: [{ id: field.options?.[0]?.id }] }), label: t("选项2") }
    ];
    return field;
  }
  if (type === "rating") {
    return {
      ...common,
      min: 1,
      max: 5,
      labels: {
        "1": { short: t("最低"), help: "" },
        "3": { short: t("中间"), help: "" },
        "5": { short: t("最高"), help: "" }
      }
    };
  }
  if (type === "section") return { id: common.id, type, label: common.label, description: "" };
  return common;
}

export function changeQuestionType(field, type, fields = []) {
  if (!SUPPORTED_FIELD_TYPES.has(type)) throw new Error(t("不支持的题型：{0}", type));
  const changed = makeQuestion(type, fields.filter((item) => item.id !== field.id));
  changed.id = field.id;
  changed.label = field.label;
  changed.description = field.description || "";
  if (field.page && type !== "timedTask") changed.page = field.page;
  if (field.variant) changed.variant = field.variant;
  if (field.comparisonBlock) changed.comparisonBlock = field.comparisonBlock;
  if (type !== "section") changed.required = Boolean(field.required);
  if (field.image) changed.image = JSON.parse(JSON.stringify(field.image));
  return changed;
}

export function duplicateTemplate(source, analysis) {
  const copy = JSON.parse(JSON.stringify(source));
  delete copy.key;
  delete copy.importedAt;
  copy.id = newQuestionnaireId(source.id);
  copy.version = "1.0";
  copy.title = t("{0}（副本）", source.title);
  if (analysis && !copy.analysis) copy.analysis = JSON.parse(JSON.stringify(analysis));
  return copy;
}

export function reorderFields(fields, orderedIds) {
  const byId = new Map(fields.map((field) => [field.id, field]));
  const reordered = orderedIds.map((id) => byId.get(id)).filter(Boolean);
  for (const field of fields) if (!orderedIds.includes(field.id)) reordered.push(field);
  return reordered;
}

export function questionUsesAnalysis(template, fieldId) {
  const configs = Array.isArray(template.analyses) ? template.analyses : (template.analysis ? [template.analysis] : []);
  return configs.some((config) => config.fields?.some((item) => item.id === fieldId));
}
