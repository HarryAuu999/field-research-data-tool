import { SUPPORTED_FIELD_TYPES } from "./questionnaire-editor.js?v=1.5.6";
import { DESCRIPTIVE_STATISTICS } from "./statistics.js?v=1.5.6";
import { angleDistribution, validateImageAngleField } from "./image-angle.js?v=1.5.6";

const ANALYSIS_TYPES = new Set(["distribution", "descriptiveDistribution", "imageRangeHeatmap", "categoricalFrequency", "angleDistribution", "pairedTTest", "timedTaskSummary", "scoreSummary"]);
const ANALYSIS_THEMES = new Set(["blue", "orange"]);

export function groupQuestionnairePages(fields) {
  const pages = [];
  fields.forEach((field, fieldIndex) => {
    const pageId = field.page?.trim() || null;
    const previous = pages.at(-1);
    const item = { field, fieldIndex };
    if (pageId && previous?.pageId === pageId) previous.items.push(item);
    else pages.push({ pageId, items: [item] });
  });
  return pages;
}

export function comparisonPageVariant({ items }) {
  const variant = items[0].field.variant;
  return variant && items.every(({ field }) => field.variant === variant) ? variant : null;
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function normalizeTemplateImport(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return input;
  let candidate = input;
  if (candidate.schemaVersion === undefined) {
    const wrapped = ["questionnaire", "template"]
      .map((key) => candidate[key])
      .filter((value) => value && typeof value === "object" && !Array.isArray(value));
    if (wrapped.length === 1) candidate = wrapped[0];
  }
  if (candidate.schemaVersion === "1") candidate = { ...candidate, schemaVersion: 1 };
  return candidate;
}

function validateAnalysisConfig(config, fields) {
  if (!config || typeof config !== "object" || Array.isArray(config)) throw new Error("简易分析配置必须是一个对象");
  if (!ANALYSIS_TYPES.has(config.type)) throw new Error("不支持的简易分析类型");
  if (config.type === "pairedTTest") {
    if (Object.keys(config).some((key) => !["type", "fields"].includes(key))) throw new Error("配对 t 检验只接受 type 和 fields");
    if (!Array.isArray(config.fields) || config.fields.length !== 2) throw new Error("配对 t 检验需要按 A、B 顺序配置两道题");
    const pair = config.fields.map((item) => {
      const field = fields.find((candidate) => candidate.id === item?.id);
      if (!field || !["number", "rating"].includes(field.type)) throw new Error("配对 t 检验只支持数字题或评分题");
      if (Object.keys(item).some((key) => !["id", "label"].includes(key))) throw new Error("配对 t 检验的题目配置只接受 id 和 label");
      if (item.label !== undefined && (typeof item.label !== "string" || !item.label.trim())) throw new Error("配对 t 检验的题目标题无效");
      return field;
    });
    const [a, b] = pair;
    if (a.id === b.id || a.type !== b.type) throw new Error("配对 t 检验需要两道不同的同类型题目");
    if (a.type === "rating" && (a.min !== b.min || a.max !== b.max)) throw new Error("配对 t 检验的两道评分题必须使用相同量表范围");
    if (a.type === "number" && String(a.unit ?? "").trim() !== String(b.unit ?? "").trim()) throw new Error("配对 t 检验的两道数字题必须使用相同单位");
    return;
  }
  if (config.type === "angleDistribution") {
    if (!Number.isFinite(config.binWidth) || config.binWidth <= 0) throw new Error("角度分布需要正数 binWidth");
    if (!Array.isArray(config.fields) || !config.fields.length) throw new Error("角度分布至少需要一道图片角度题");
    const seen = new Set();
    for (const item of config.fields) {
      const field = fields.find((candidate) => candidate.id === item?.id);
      if (!field || field.type !== "imageAngle" || seen.has(item.id)) throw new Error(`角度分布字段无效或重复：${item?.id || "未命名"}`);
      if (item.label !== undefined && (typeof item.label !== "string" || !item.label.trim())) throw new Error(`角度分布字段 ${item.id} 的标题无效`);
      angleDistribution(field, [], config.binWidth);
      seen.add(item.id);
    }
    return;
  }
  if (config.type === "timedTaskSummary" || config.type === "scoreSummary") {
    const isScore = config.type === "scoreSummary";
    const label = isScore ? "评分汇总" : "计时任务汇总";
    const validTypes = isScore ? ["rating", "number"] : ["timedTask"];
    if (Object.keys(config).some((key) => !["type", "fields"].includes(key))) throw new Error(`${label}只接受 type 和 fields`);
    if (!Array.isArray(config.fields) || !config.fields.length) throw new Error(`${label}至少需要一道${isScore ? "评分或数字题" : "计时任务"}`);
    const seen = new Set();
    for (const item of config.fields) {
      const field = fields.find((candidate) => candidate.id === item?.id);
      if (!validTypes.includes(field?.type) || seen.has(item.id)) throw new Error(`${label}的字段无效或重复：${item?.id || "未命名"}`);
      if (Object.keys(item).some((key) => !["id", "label"].includes(key))) throw new Error(`${label}的题目配置只接受 id 和 label`);
      if (item.label !== undefined && (typeof item.label !== "string" || !item.label.trim())) throw new Error(`${label}的题目标题无效`);
      seen.add(item.id);
    }
    return;
  }
  if (config.type === "categoricalFrequency") {
    if (!Array.isArray(config.fields) || !config.fields.length) throw new Error("选项频数分析至少需要一道评分或选择题");
    const map = new Map(fields.map((field) => [field.id, field]));
    const seen = new Set();
    for (const item of config.fields) {
      const field = map.get(item?.id);
      if (!field || !["rating", "singleChoice", "multiChoice"].includes(field.type) || seen.has(item.id)) {
        throw new Error(`选项频数分析字段无效或重复：${item?.id || "未命名"}`);
      }
      if (item.label !== undefined && (typeof item.label !== "string" || !item.label.trim())) {
        throw new Error(`选项频数分析字段 ${item.id} 的标题无效`);
      }
      seen.add(item.id);
    }
    return;
  }
  if (config.type === "imageRangeHeatmap") {
    if (!Array.isArray(config.fields) || !config.fields.length) throw new Error("图片热力图至少需要一道图片标注题");
    const fieldMap = new Map(fields.map((field) => [field.id, field]));
    const seen = new Set();
    for (const item of config.fields) {
      const field = fieldMap.get(item?.id);
      if (!field || field.type !== "imageRange" || seen.has(item.id)) throw new Error(`热力图字段无效或重复：${item?.id || "未命名"}`);
      if (item.label !== undefined && (typeof item.label !== "string" || !item.label.trim())) throw new Error(`热力图字段 ${item.id} 的标题无效`);
      seen.add(item.id);
    }
    return;
  }
  if (config.aggregation !== "participantMean") throw new Error("分布分析必须按参与者平均值汇总");
  if (config.binWidth !== undefined && (!Number.isFinite(config.binWidth) || config.binWidth <= 0)) {
    throw new Error("分布分析的固定区间宽度必须大于0；不填写时将自动分箱");
  }
  if (config.type === "distribution" && (!Array.isArray(config.percentiles) || !config.percentiles.length)) {
    throw new Error("distribution 分布分析至少需要一个百分位");
  }
  if (config.percentiles !== undefined && (!Array.isArray(config.percentiles) || !config.percentiles.length || config.percentiles.some((value) => !Number.isFinite(value) || value <= 0 || value >= 100))) {
    throw new Error("分布分析的百分位设置无效");
  }
  if (config.statistics !== undefined && (!Array.isArray(config.statistics) || !config.statistics.length || new Set(config.statistics).size !== config.statistics.length || config.statistics.some((value) => !DESCRIPTIVE_STATISTICS.includes(value)))) {
    throw new Error("描述性统计项目设置无效");
  }
  if (!Array.isArray(config.fields) || !config.fields.length) throw new Error("分布分析至少需要一个数字题");
  const fieldMap = new Map(fields.map((field) => [field.id, field]));
  for (const item of config.fields) {
    const field = fieldMap.get(item?.id);
    if (!field || !["number", "repeatedNumber"].includes(field.type)) throw new Error(`简易分析字段无效：${item?.id || "未命名"}`);
    if (item.label !== undefined && (typeof item.label !== "string" || !item.label.trim())) throw new Error(`简易分析字段 ${item.id} 的标题无效`);
    if (item.theme !== undefined && !ANALYSIS_THEMES.has(item.theme)) throw new Error(`简易分析字段 ${item.id} 的主题色无效`);
  }
}

// Normalize legacy numeric IDs only in the in-memory copy read from IndexedDB.
export function normalizeStoredOptions(template) {
  for (const field of template?.fields || []) {
    if (field.type === "singleChoice" || field.type === "multiChoice") {
      for (const option of field.options) if (typeof option.id === "number") option.id = String(option.id);
    }
  }
  return template;
}

export function minimumEntries(field) {
  return Math.max(field.required ? 1 : 0, field.minEntries ?? 0);
}

export function validateTemplate(input, { importedAt = new Date().toISOString(), legacy = false } = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("问卷JSON的最外层必须是一个对象");
  if (input.schemaVersion !== 1) {
    const hasVersion = Object.prototype.hasOwnProperty.call(input, "schemaVersion");
    const received = hasVersion ? `${JSON.stringify(input.schemaVersion)}（${typeof input.schemaVersion}）` : "未找到";
    const keys = Object.keys(input).slice(0, 8).join("、") || "无";
    throw new Error(`目前只支持 schemaVersion 为数字1的问卷模板；实际读取：${received}；顶层字段：${keys}`);
  }
  for (const key of ["id", "version", "title"]) {
    if (typeof input[key] !== "string" || !input[key].trim()) throw new Error(`问卷缺少有效的 ${key}`);
  }
  if (!Array.isArray(input.fields) || input.fields.length === 0) throw new Error("问卷至少需要一道题目");

  if (input.comparisonOrder !== undefined && input.comparisonOrder !== "alternate") {
    throw new Error("comparisonOrder 仅支持 alternate");
  }
  const ids = new Set();
  input.fields.forEach((field, index) => {
    if (!field || typeof field !== "object") throw new Error(`第${index + 1}项不是有效题目`);
    if (typeof field.id !== "string" || !field.id.trim()) throw new Error(`第${index + 1}项缺少题目ID`);
    if (ids.has(field.id)) throw new Error(`题目ID重复：${field.id}`);
    ids.add(field.id);
    if (!SUPPORTED_FIELD_TYPES.has(field.type)) throw new Error(`不支持的题型：${field.type}`);
    if (typeof field.label !== "string" || !field.label.trim()) throw new Error(`题目 ${field.id} 缺少标题`);
    if (field.page !== undefined && (typeof field.page !== "string" || !field.page.trim())) {
      throw new Error(`题目 ${field.id} 的 page 必须是非空字符串`);
    }
    if (field.variant !== undefined && !["A", "B"].includes(field.variant)) {
      throw new Error(`题目 ${field.label} 的方案必须是 A 或 B`);
    }
    if (field.comparisonBlock !== undefined && (!field.variant || typeof field.comparisonBlock !== "string" || !field.comparisonBlock.trim())) {
      throw new Error(`题目 ${field.label} 的 comparisonBlock 必须是非空文字，且需要指定方案`);
    }
    const previous = input.fields[index - 1];
    if (field.page && previous?.page?.trim() === field.page.trim()) {
      const mixesVariants = previous.variant !== field.variant;
      if (previous.comparisonBlock !== field.comparisonBlock
        || (mixesVariants && (!previous.variant || !field.variant || field.comparisonBlock !== undefined))) {
        throw new Error("同一页须属于同一测试阶段；A、B 同页时各题均须标注方案，且不设置 comparisonBlock");
      }
    }
    if (["singleChoice", "multiChoice"].includes(field.type)) {
      if (!Array.isArray(field.options) || field.options.length === 0) throw new Error(`题目 ${field.label} 缺少选项`);
      const optionIds = new Set();
      for (const option of field.options) {
        if (!legacy && (typeof option?.id !== "string" || !option.id.trim())) throw new Error(`题目 ${field.label} 的选项ID必须是非空字符串`);
        if (!option?.id || !option.label) throw new Error(`题目 ${field.label} 存在无效选项`);
        if (optionIds.has(String(option.id))) throw new Error(`题目 ${field.label} 的选项ID重复`);
        optionIds.add(String(option.id));
      }
    }

    if (field.type === "rating" && (!Number.isInteger(field.min) || !Number.isInteger(field.max) || field.min >= field.max)) {
      throw new Error(`评分题 ${field.label} 的分值范围无效`);
    }

    if (!legacy && field.type === "rating" && field.unknownOption !== undefined) {
      const { id, label } = field.unknownOption || {};
      if (typeof id !== "string" || !id.trim() || Number.isFinite(Number(id)) || typeof label !== "string" || !label.trim()) {
        throw new Error(`评分题 ${field.label} 的无法判断选项需要非数字字符串ID和名称`);
      }
    }

    if (field.type === "repeatedNumber") {
      if (!Number.isInteger(field.repeatCount) || field.repeatCount < 2 || field.repeatCount > 10) {
        throw new Error(`重复数字题 ${field.label} 的填写次数必须是2至10`);
      }
      if (!legacy && field.required && field.minEntries === 0) throw new Error(`必填题 ${field.label} 最少填写数量不能为0`);
      const minEntries = field.minEntries ?? minimumEntries(field);
      if (!Number.isInteger(minEntries) || minEntries < 0 || minEntries > field.repeatCount) {
        throw new Error(`重复数字题 ${field.label} 的最少填写数量无效`);
      }
    }

    if (field.type === "imageAngle") validateImageAngleField(field);

    if (field.type === "timedTask") {
      if (field.page !== undefined) throw new Error(`计时任务 ${field.label} 必须独占一页`);
      if (field.stage !== undefined && (typeof field.stage !== "string" || !field.stage.trim())) {
        throw new Error(`计时任务 ${field.label} 的阶段必须是非空文字`);
      }
      if (field.eventLabels !== undefined && (
        !Array.isArray(field.eventLabels)
        || field.eventLabels.some((label) => typeof label !== "string" || !label.trim() || /[\r\n]/.test(label))
        || new Set(field.eventLabels.map((label) => label.trim())).size !== field.eventLabels.length
      )) throw new Error(`计时任务 ${field.label} 的快捷记录必须是不重复的单行文字`);
    }

    if (field.type === "imageRange") {
      if (field.questionNumber !== undefined && (!Number.isInteger(field.questionNumber) || field.questionNumber < 1)) {
        throw new Error(`图片范围标注题 ${field.label} 的 questionNumber 必须是正整数`);
      }
      if (!field.image?.src || !Number.isFinite(field.image.width) || field.image.width <= 0 || !Number.isFinite(field.image.height) || field.image.height <= 0) {
        throw new Error(`图片范围标注题 ${field.label} 需要图片及正数宽高`);
      }
      if (typeof field.view !== "string" || !field.view.trim() || typeof field.annotationType !== "string" || !field.annotationType.trim()) {
        throw new Error(`图片范围标注题 ${field.label} 需要 view 和 annotationType`);
      }
      if (!Number.isFinite(field.brushSize) || field.brushSize <= 0 || field.brushSize > 0.2) {
        throw new Error(`图片范围标注题 ${field.label} 的 brushSize 必须大于0且不超过0.2`);
      }
      if (!Array.isArray(field.levels) || field.levels.length < 1 || field.levels.length > 2 || field.levels.some((level, i) => level?.id !== i + 1 || typeof level.label !== "string" || !level.label.trim())) {
        throw new Error(`图片范围标注题 ${field.label} 需要1至2个连续等级`);
      }
      if (field.page !== undefined) throw new Error(`图片范围标注题 ${field.label} 必须独占一页`);
    }

    if (field.image?.src) {
      const src = String(field.image.src);
      if (!src.startsWith("data:image/") && !src.startsWith("./assets/")) {
        throw new Error(`题目 ${field.label} 的图片必须嵌入JSON，不能依赖外部网址`);
      }
    }
  });

  if (input.comparisonOrder === "alternate") {
    const blocks = [];
    let block = null;
    for (const page of groupQuestionnairePages(input.fields)) {
      const variant = comparisonPageVariant(page);
      if (!variant) {
        block = null;
        continue;
      }
      const blockId = page.items[0].field.comparisonBlock;
      if (!block || block.id !== blockId) {
        block = { id: blockId, variants: new Set() };
        blocks.push(block);
      }
      block.variants.add(variant);
    }
    if (!blocks.length || blocks.some(({ variants }) => variants.size !== 2)) {
      throw new Error("A/B 交替顺序的每个测试阶段都需要 A 和 B 方案的题目");
    }
  }

  if (input.sampleGroupField !== undefined) {
    const [field, next] = input.fields;
    if (field.id !== input.sampleGroupField || field.type !== "singleChoice" || field.required !== true) {
      throw new Error("sampleGroupField 必须引用第一道必填单选题");
    }
    if (field.options.length < 2) throw new Error("样品分组至少需要两个选项");
    if (field.page && field.page.trim() === next?.page?.trim()) throw new Error("样品选择须放在独立的第一页");
    if (field.variant) throw new Error("样品选择属于公共题，需放在方案题目之前");
  }

  if (input.recordLabelField !== undefined) {
    if (typeof input.recordLabelField !== "string" || !ids.has(input.recordLabelField)) {
      throw new Error("recordLabelField 必须引用一个现有题目ID");
    }
    if (input.fields.find((field) => field.id === input.recordLabelField)?.type === "section") {
      throw new Error("recordLabelField 不能引用 section");
    }
  }

  if (input.analysis !== undefined && input.analyses !== undefined) {
    throw new Error("analysis 与 analyses 不能同时配置，请保留其中一种");
  }
  if (input.analysis !== undefined) validateAnalysisConfig(input.analysis, input.fields);
  if (input.analyses !== undefined) {
    if (!Array.isArray(input.analyses) || !input.analyses.length) throw new Error("analyses 必须是非空分析配置数组");
    for (const config of input.analyses) validateAnalysisConfig(config, input.fields);
  }

  const template = deepClone(input);
  template.key = `${template.id}@${template.version}`;
  template.importedAt = template.importedAt || importedAt;
  return template;
}
