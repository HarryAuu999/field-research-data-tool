import { english, t } from "./i18n.js?v=1.5.7";
import { formatAnswer, repeatedStats, comparisonOrderLabel } from "./answers.js?v=1.5.7";
import { numericValue, ratingValue } from "./statistics.js?v=1.5.7";
import { timedTaskDuration, timedTaskResultLabel } from "./timed-task.js?v=1.5.7";
import { isImageAngleValue } from "./image-angle.js?v=1.5.7";
import { imageRangeStrokes } from "./image-range.js?v=1.5.7";

function unitSuffix(unit) {
  if (!unit) return "";
  return english ? ` (${unit})` : `（${unit}）`;
}

function exportHeader(field) {
  return field.label + unitSuffix(field.type === "imageAngle" ? "°" : field.unit);
}

function numericExportValue(answer) {
  const text = String(answer ?? "");
  const value = numericValue(answer);
  // Keep measurements that exceed Excel's decimal precision as their original text.
  const significantDigits = text.trim().replace(".", "").replace(/^0+|0+$/g, "").length;
  return value === null || significantDigits > 15 || (value === 0 && significantDigits > 0) ? text : value;
}

function exportColumns(field) {
  if (field.type === "timedTask") {
    const title = [field.stage, field.label].filter(Boolean).join(" · ");
    return [
      { header: t("{0}－用时（秒）", title), value: (answer) => {
        const duration = timedTaskDuration(answer);
        return duration === null ? "" : duration / 1000;
      } },
      { header: t("{0}－操作结果", title), value: timedTaskResultLabel },
      { header: t("{0}－特殊记录", title), value: (answer) => answer?.notes || "" }
    ];
  }
  if (field.type === "imageAngle") return [{ header: exportHeader(field), value: (answer) => isImageAngleValue(field, answer) ? answer : "" }];
  if (field.type === "number") return [{ header: exportHeader(field), value: numericExportValue }];
  if (field.type === "rating") {
    return [{ header: exportHeader(field), value: (answer) => ratingValue(field, answer) ?? formatAnswer(field, answer, { forExport: true }) }];
  }
  if (field.type !== "repeatedNumber") {
    return [{ header: exportHeader(field), value: (answer) => formatAnswer(field, answer, { forExport: true }) }];
  }
  const unit = unitSuffix(field.unit);
  const columns = Array.from({ length: field.repeatCount }, (_, index) => ({
    header: t("{0}－第{1}次{2}", field.label, index + 1, unit),
    value: (answer) => numericExportValue(Array.isArray(answer) ? answer[index] : "")
  }));
  columns.push({
    header: t("{0}－平均值{1}", field.label, unit),
    value: (answer) => numericExportValue(repeatedStats(answer).mean)
  });
  columns.push({
    header: t("{0}－最大差值{1}", field.label, unit),
    value: (answer) => numericExportValue(repeatedStats(answer).range)
  });
  return columns;
}

function exportImageSource(field) {
  const src = field.image?.src || "";
  return src.startsWith("data:") ? t("嵌入图片（见问卷JSON）") : src;
}

export function responseSheets(template, records, formatDateTime) {
  const fields = template.fields.filter((field) => field.type !== "section");
  if (records.some((record) => record.templateKey !== template.key)) throw new Error(t("样本与问卷版本不一致"));
  const columns = fields.flatMap((field) => exportColumns(field).map((column) => ({ ...column, id: field.id })));
  const headers = [t("记录编号"), t("首次保存时间"), t("最后修改时间"), ...columns.map((column) => column.header)];
  const rows = records.map((record) => [
    record.recordNumber,
    formatDateTime(record.createdAt),
    formatDateTime(record.updatedAt),
    ...columns.map((column) => column.value(record.answers[column.id]))
  ]);
  if (template.comparisonOrder === "alternate" || records.some((record) => record.comparisonOrder)) {
    headers.push(t("测试顺序"));
    rows.forEach((row, index) => row.push(comparisonOrderLabel(records[index].comparisonOrder)));
  }
  const annotationRows = [["sampleId", "recordNumber", "questionId", "view", "annotationType", "level", "strokeId", "pointOrder", "normalizedX", "normalizedY", "brushSize", "imageSrc", "imageWidth", "imageHeight"]];
  for (const record of records) {
    for (const field of fields.filter((item) => item.type === "imageRange")) {
      for (const stroke of imageRangeStrokes(record.answers?.[field.id])) {
        (stroke.points || []).forEach(([x, y], index) => annotationRows.push([
          record.id, record.recordNumber, field.id, field.view, stroke.annotationType || field.annotationType,
          stroke.level, stroke.id, index, x, y, stroke.brushSize, exportImageSource(field), field.image.width, field.image.height
        ]));
      }
    }
  }
  const sheets = [{ name: "Responses", rows: [headers, ...rows] }, { name: "Annotations", rows: annotationRows }];
  const angleFields = fields.filter((field) => field.type === "imageAngle");
  if (angleFields.length) {
    const metadata = [["questionId", "questionLabel", "responseColumn", "imageSrc", "imageWidth", "imageHeight", "centerX", "centerY", "zeroDegrees", "rotation", "min", "max", "step", "radius"]];
    for (const field of angleFields) {
      const offset = fields.slice(0, fields.indexOf(field)).reduce((total, item) => total + exportColumns(item).length, 0);
      metadata.push([field.id, field.label, offset + 4, exportImageSource(field),
        field.image.width, field.image.height, ...field.angle.center, field.angle.zeroDegrees, field.angle.rotation, field.angle.min, field.angle.max, field.angle.step, field.angle.radius]);
    }
    sheets.push({ name: "AngleFields", rows: metadata });
  }
  return sheets;
}
