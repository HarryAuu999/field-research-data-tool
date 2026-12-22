import { minimumEntries } from "./questionnaire-schema.js?v=1.5.6";
import { imageRangeStrokes } from "./image-range.js?v=1.5.6";
import { imageAngleValidation, isImageAngleValue } from "./image-angle.js?v=1.5.6";
import { formatTaskClock, timedTaskDuration, timedTaskResultLabel, timedTaskValidation } from "./timed-task.js?v=1.5.6";

export function validRepeatedValues(answer) {
  return (Array.isArray(answer) ? answer : [])
    .map((value) => String(value ?? "").trim())
    .filter((value) => /^(?:\d+|\d*\.\d+)$/.test(value));
}

function parseDecimal(value) {
  const [whole, fraction = ""] = String(value).split(".");
  return { integer: BigInt(`${whole || "0"}${fraction}`), scale: fraction.length };
}

function formatScaledInteger(integer, scale) {
  const negative = integer < 0n;
  let digits = String(negative ? -integer : integer).padStart(scale + 1, "0");
  if (scale) {
    digits = `${digits.slice(0, -scale)}.${digits.slice(-scale)}`.replace(/0+$/, "").replace(/\.$/, "");
  }
  if (!digits) digits = "0";
  return `${negative ? "-" : ""}${digits}`;
}

export function repeatedStats(answer) {
  const values = validRepeatedValues(answer);
  if (!values.length) return { count: 0, mean: "", range: "" };
  const parsed = values.map(parseDecimal);
  const scale = Math.max(...parsed.map((value) => value.scale));
  const scaled = parsed.map((value) => value.integer * (10n ** BigInt(scale - value.scale)));
  const sum = scaled.reduce((total, value) => total + value, 0n);

  let mean;
  if (values.length === 1) {
    mean = formatScaledInteger(sum, scale);
  } else {
    const extraScale = 4;
    const divisor = BigInt(values.length);
    const scaledSum = sum * (10n ** BigInt(extraScale));
    let quotient = scaledSum / divisor;
    const remainder = scaledSum % divisor;
    if (remainder * 2n >= divisor) quotient += 1n;
    mean = formatScaledInteger(quotient, scale + extraScale);
  }

  const range = values.length > 1
    ? formatScaledInteger(scaled.reduce((max, value) => value > max ? value : max) - scaled.reduce((min, value) => value < min ? value : min), scale)
    : "";
  return { count: values.length, mean, range };
}

export function fieldValidation(field, answer) {
  if (field.type === "section") return "";
  if (field.type === "imageAngle") return imageAngleValidation(field, answer);
  if (field.type === "timedTask") return timedTaskValidation(field, answer);
  const isBlankString = (value) => typeof value !== "string" || !value.trim();
  if (field.type === "imageRange" && field.required && imageRangeStrokes(answer).length === 0) return `请标注“${field.label}”`;

  if (["shortText", "longText"].includes(field.type)) {
    if (field.allowAnonymous && answer?.anonymous) return "";
    if (field.required && isBlankString(field.allowAnonymous ? answer?.value : answer)) return `请填写“${field.label}”`;
  }

  if (field.type === "number") {
    const value = String(answer ?? "").trim();
    if (!value && field.required) return `请填写“${field.label}”`;
    if (value) {
      const pattern = field.integer ? /^\d+$/ : /^(?:\d+|\d*\.\d+)$/;
      if (!pattern.test(value)) return field.integer ? "请输入有效的整数" : "请输入有效数字，可以包含小数点";
    }
  }


  if (field.type === "repeatedNumber") {
    const values = Array.from({ length: field.repeatCount }, (_, index) => String(Array.isArray(answer) ? answer[index] ?? "" : "").trim());
    const entered = values.filter(Boolean);
    const minEntries = minimumEntries(field);
    if (!field.required && !entered.length) return "";
    if (entered.length < minEntries) return `请至少填写${minEntries}次“${field.label}”`;
    for (const value of entered) {
      const pattern = field.integer ? /^\d+$/ : /^(?:\d+|\d*\.\d+)$/;
      if (!pattern.test(value)) return field.integer ? "请输入有效的整数" : "请输入有效数字，可以包含小数点";
    }
    const lastEnteredIndex = values.reduce((last, value, index) => value ? index : last, -1);
    if (values.slice(0, lastEnteredIndex + 1).some((value) => !value)) return "请按顺序填写测量数据，不要跳过中间一次";
  }

  if (field.type === "singleChoice") {
    if (field.required && !answer?.value) return `请选择“${field.label}”`;
    if (answer?.value) {
      const option = field.options.find((item) => item.id === answer.value);
      if (!option) return `请重新选择“${field.label}”`;
      if (option?.textInput?.required && !String(answer.otherText || "").trim()) return option.textInput.label || "请填写其他说明";
    }
  }

  if (field.type === "multiChoice") {
    const values = Array.isArray(answer?.values) ? answer.values : [];
    if (field.required && values.length === 0) return `请至少选择一项“${field.label}”`;
    for (const value of values) {
      const option = field.options.find((item) => item.id === value);
      if (!option) return `请重新选择“${field.label}”`;
      if (option?.textInput?.required && !String(answer?.otherTextById?.[value] || "").trim()) return option.textInput.label || "请填写其他说明";
    }
  }

  if (field.type === "rating" && field.required && (answer === "" || answer === null || answer === undefined)) {
    return `请选择“${field.label}”`;
  }
  return "";
}

export function formatAnswer(field, answer, options = {}) {
  if (field.type === "timedTask") {
    const duration = timedTaskDuration(answer);
    return [duration === null ? "" : formatTaskClock(duration), timedTaskResultLabel(answer), answer?.notes].filter(Boolean).join(" · ");
  }
  if (answer === null || answer === undefined || answer === "") return "";
  if (field.type === "imageAngle") return isImageAngleValue(field, answer) ? `${answer}${options.forExport ? "" : "°"}` : "";
  if (field.type === "imageRange") return imageRangeStrokes(answer).length ? `已标注（${imageRangeStrokes(answer).length}笔）` : "";
  if (["shortText", "longText"].includes(field.type)) {
    if (field.allowAnonymous && typeof answer === "object") return answer.anonymous ? "匿名" : String(answer.value || "");
    return String(answer);
  }
  if (field.type === "number") return String(answer);
  if (field.type === "repeatedNumber") {
    const values = (Array.isArray(answer) ? answer : []).map((value) => String(value ?? "").trim()).filter(Boolean);
    if (!values.length) return "";
    const stats = repeatedStats(values);
    const unit = field.unit ? ` ${field.unit}` : "";
    const parts = values.map((value, index) => `第${index + 1}次：${value}${unit}`);
    parts.push(`平均值：${stats.mean}${unit}`);
    if (stats.range) parts.push(`最大差值：${stats.range}${unit}`);
    return parts.join("；");
  }
  if (field.type === "singleChoice") {
    const selected = field.options.find((item) => item.id === answer?.value);
    if (!selected) return "";
    return answer.otherText ? `${selected.label}：${answer.otherText}` : selected.label;
  }
  if (field.type === "multiChoice") {
    const values = Array.isArray(answer?.values) ? answer.values : [];
    return values.map((value) => {
      const selected = field.options.find((item) => item.id === value);
      if (!selected) return "";
      const other = answer?.otherTextById?.[value];
      return other ? `${selected.label}：${other}` : selected.label;
    }).filter(Boolean).join("；");
  }
  if (field.type === "rating") {
    if (field.unknownOption && answer === field.unknownOption.id) return field.unknownOption.label;
    if (typeof answer !== "number") return "";
    if (options.forExport || options.forList) return String(answer);
    const short = field.labels?.[String(answer)]?.short;
    return short ? `${answer}－${short}` : String(answer);
  }
  return String(answer || "");
}

export function comparisonOrderLabel(order) {
  return order === "AB" ? "A→B" : order === "BA" ? "B→A" : "";
}
