import { t, english, language } from "./i18n.js?v=1.5.7";
import {
  completeDraft,
  countRecords,
  deleteSetting,
  deleteDraft,
  deleteRecord,
  deleteTemplateCascade,
  exportDatabaseState,
  getDraft,
  getRecord,
  getRecords,
  getSetting,
  getTemplate,
  getTemplates,
  openDatabase,
  putDraft,
  putRecord,
  putTemplate,
  saveEditedQuestionnaire,
  startDraft,
  replaceDatabaseState,
  setSetting
} from "./db.js?v=1.5.7";
import { ANALYSIS_PRESETS, DEFAULT_TEMPLATE } from "./default-template.js?v=1.5.7";
import {
  EDITABLE_FIELD_TYPES,
  changeQuestionType,
  duplicateTemplate,
  fieldTypeName,
  makeQuestion,
  newOptionId,
  nextQuestionnaireVersion,
  questionUsesAnalysis,
  reorderFields
} from "./questionnaire-editor.js?v=1.5.7";
import { bindLongPressReorder } from "./question-reorder.js?v=1.5.7";
import { appendStrokePoint, blankImageRangeAnswer, imageRangeStrokes, pointOnImage, simplifyStrokePoints, strokePath } from "./image-range.js?v=1.5.7";
import { countImageRangeParticipants, heatmapScaleGradient, paintHeatmap } from "./image-range-heatmap.js?v=1.5.7";
import { comparisonOrderLabel, fieldValidation, formatAnswer, repeatedStats, validRepeatedValues } from "./answers.js?v=1.5.7";
import { responseSheets } from "./response-export.js?v=1.5.7";
import { createXlsxBlob } from "./xlsx-export.js?v=1.5.7";
import { angleDistribution, bindAngleAnalysis, bindImageAngle, imageAngleAnalysisHtml, imageAngleControlHtml } from "./image-angle.js?v=1.5.7";
import { comparisonPageVariant, groupQuestionnairePages, minimumEntries, normalizeStoredOptions, normalizeTemplateImport, validateTemplate } from "./questionnaire-schema.js?v=1.5.7";
import { bindTimedTask, timedTaskDuration, timedTaskResultLabel } from "./timed-task.js?v=1.5.7";
import {
  DESCRIPTIVE_STATISTICS,
  descriptiveStatistics,
  fieldDistribution,
  categoricalFrequencies,
  pairedTTest,
  formatStatistic,
  histogramBins,
  quantile,
  scoreSummary,
  sampleStandardDeviation
} from "./statistics.js?v=1.5.7";

document.documentElement.lang = language;
for (const element of document.querySelectorAll("[data-i18n]")) element.textContent = t(element.textContent);
const metaDescription = document.querySelector('meta[name="description"]');
if (metaDescription) metaDescription.content = t(metaDescription.content);

const APP_VERSION = "1.5.7";
const TIMED_TASK_INSTRUCTIONS_INDEX = -1;
const TIMED_TASK_INSTRUCTIONS_ID = "timedTaskInstructions";
const TIMED_TASK_INSTRUCTIONS = t("请让用户执行任务，计时，并判断结果");
const UPDATE_CHECK_TIMEOUT_MS = 8000;
const IMAGE_RANGE_BRUSH_SETTING = "imageRangeBrushSize";
const BACKUP_FORMAT = "research-notebook-backup";
const BACKUP_VERSION = 1;
const ICON_CHEVRON_RIGHT = "./assets/chevron-right.svg";
const ICON_TRASH = "./assets/trash.svg";
const ICON_COPY = "./assets/copy.svg";
const isAndroid = /\bAndroid\b/i.test(navigator.userAgent);
document.documentElement.toggleAttribute("data-android", isAndroid);

const ANALYSIS_THEMES = {
  blue: { base: "#3674d9", fill: "rgba(54, 116, 217, 0.22)" },
  orange: { base: "#c66a2b", fill: "rgba(198, 106, 43, 0.22)" }
};
const app = document.querySelector("#app");
const toast = document.querySelector("#toast");
const templateFileInput = document.querySelector("#template-file-input");
const backupFileInput = document.querySelector("#backup-file-input");
const updateDialog = document.querySelector("#update-dialog");
const updateTitle = document.querySelector("#update-title");
const updateSummary = document.querySelector("#update-summary");
const updateButton = document.querySelector("#update-button");
const updateSkip = document.querySelector("#update-skip");
const updateLater = document.querySelector("#update-later");
const confirmOverlay = document.querySelector("#confirm-overlay");
const confirmTitle = document.querySelector("#confirm-title");
const confirmMessage = document.querySelector("#confirm-message");
const confirmCancel = document.querySelector("#confirm-cancel");
const confirmSubmit = document.querySelector("#confirm-submit");

let confirmResolver = null;

const state = {
  view: "home",
  previewImages: null,
  templates: [],
  currentTemplate: null,
  records: [],
  draft: null,
  imageRangeBrushSize: null,
  selectedRecord: null,
  selectedTemplate: null,
  templateSelectionKey: null,
  selectedTemplateDraft: null,
  editorTemplate: null,
  editorSourceKey: null,
  editorQuestionIndex: null,
  editorQuestionOriginal: null,
  editorQuestionWasNew: false,
  editorDirtyBeforeQuestion: false,
  editorDirty: false,
  editorOverviewScrollY: null,
  questionTypePickerOpen: false,
  questionTypePickerMode: null,
  editorReorderCleanup: null,
  formIndex: 0,
  timedTask: null,
  templateCounts: {},
  waitingWorker: null,
  serviceWorkerRegistration: null,
  waitingWorkerInfo: null,
  dismissedUpdateVersion: null,
  deferredUpdate: null,
  toastTimer: null,
  actionBusy: false,
  updateCheckInProgress: false,
  analysisResizeObserver: null,
  analysisSampleIndex: null
};

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function nowIso() {
  return new Date().toISOString();
}

function formatDateTime(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return new Intl.DateTimeFormat(language, {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date).replaceAll("/", "-");
}

function compactDate(value = new Date()) {
  const year = value.getFullYear();
  const month = String(value.getMonth() + 1).padStart(2, "0");
  const day = String(value.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function showToast(message, duration = 2600, placement = "default") {
  clearTimeout(state.toastTimer);
  toast.textContent = message;
  toast.classList.toggle("toast-above-overview-footer", placement === "aboveOverviewFooter");
  toast.hidden = false;
  state.toastTimer = setTimeout(() => {
    toast.hidden = true;
    toast.classList.remove("toast-above-overview-footer");
  }, duration);
}

function closeConfirm(result) {
  if (!confirmResolver) return;
  const resolve = confirmResolver;
  confirmResolver = null;
  confirmOverlay.hidden = true;
  document.body.classList.remove("dialog-open");
  resolve(result);
}

function showConfirm({ title, message, confirmLabel = "确认", cancelLabel = "取消" }) {
  if (confirmResolver) closeConfirm(false);
  confirmTitle.textContent = title;
  confirmMessage.textContent = message;
  confirmCancel.textContent = cancelLabel;
  confirmSubmit.textContent = confirmLabel;
  confirmOverlay.hidden = false;
  document.body.classList.add("dialog-open");
  requestAnimationFrame(() => confirmCancel.focus());
  return new Promise((resolve) => {
    confirmResolver = resolve;
  });
}

function fatalError(error) {
  console.error(error);
  app.innerHTML = `
    <section class="fatal-error">
      <h1>${t("工具暂时无法打开")}</h1>
      <p>${escapeHtml(error?.message || t("发生未知错误"))}</p>
      <button class="primary-button" type="button" onclick="location.reload()">${t("重新打开")}</button>
    </section>`;
}

function analysisConfig(template) {
  if (!template || template.analyses?.length) return null;
  return template.analysis || ANALYSIS_PRESETS[template.key] || null;
}

function analysisConfigs(template) {
  if (!template) return [];
  if (Array.isArray(template.analyses) && template.analyses.length) {
    // The original shipped demo only configured its timing analyses. Its saved
    // templates and responses stay in place when displaying the missing scores.
    if (template.key === "headphone-usability-timer-demo@1.0"
      && template.analyses.length === 1 && template.analyses[0].type === "timedTaskSummary") {
      const scoreIds = ["memorability", "convenience", "feedback", "satisfaction"];
      const fields = scoreIds.filter((id) => template.fields.some((field) => field.id === id && field.type === "rating"));
      if (fields.length === scoreIds.length) {
        return [...template.analyses, { type: "scoreSummary", fields: fields.map((id) => ({ id })) }];
      }
    }
    return template.analyses;
  }
  const legacy = analysisConfig(template);
  return legacy ? [legacy] : [];
}

// Keep original templates in storage. Translate only exact, unmodified built-ins.
let annotationExample;
function displayTemplate(stored) {
  const template = normalizeStoredOptions(stored);
  if (!english || !template) return template;
  const original = template.id === DEFAULT_TEMPLATE.id ? DEFAULT_TEMPLATE : annotationExample;
  if (!original || original.id !== template.id || original.version !== template.version) return template;
  const { importedAt, key, title, description, ...definition } = template;
  const { title: originalTitle, description: originalDescription, ...reference } = original;
  if (JSON.stringify(definition) !== JSON.stringify(reference)) return template;
  const labels = new Set(["title", "description", "label", "unit", "placeholder", "anonymousLabel", "alt"]);
  const translated = JSON.parse(JSON.stringify(original, (name, value) =>
    labels.has(name) && typeof value === "string" ? t(value) : value));
  if (title !== originalTitle) translated.title = title;
  if (description !== originalDescription) translated.description = description;
  return { ...translated, importedAt, key };
}

async function seedDefaultTemplate() {
  const wasSeeded = await getSetting("defaultTemplateSeeded", false);
  const seedRevision = await getSetting("builtInTemplateSeedRevision", wasSeeded ? 1 : 0);
  // Only a fresh, empty installation receives the revised ear-thickness sample.
  // Existing questionnaire versions, drafts, records, and selection stay intact.
  if (!wasSeeded && seedRevision === 0 && !(await getTemplates()).length) {
    const template = validateTemplate(DEFAULT_TEMPLATE);
    await putTemplate(template);
    if (!(await getSetting("currentTemplateKey", null))) await setSetting("currentTemplateKey", template.key);
  }

  let completedSeedRevision = seedRevision;
  if (seedRevision < 7 || (english && await getTemplate("ear-hook-annotation-acceptance@1.1"))) {
    try {
      const response = await fetch("./examples/ear-image-range-test.json");
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      annotationExample = await response.json();
      if (seedRevision < 7) {
        const template = validateTemplate(annotationExample);
        if (!(await getTemplate(template.key))) await putTemplate(template);
        completedSeedRevision = 7;
      }
    } catch (error) {
      console.warn(t("图片标注示例问卷暂未载入；下次启动会重试"), error);
    }
  }

  await setSetting("defaultTemplateSeeded", true);
  await setSetting("builtInTemplateSeedRevision", completedSeedRevision);
}

async function refreshContext() {
  state.templates = (await getTemplates()).map(displayTemplate);
  const currentKey = await getSetting("currentTemplateKey", "");
  let current = state.templates.find((entry) => entry.key === currentKey) || null;

  if (!current && currentKey !== null) {
    current = state.templates[0] || null;
    await setSetting("currentTemplateKey", current?.key ?? null);
  }

  state.currentTemplate = current || null;
  if (state.currentTemplate) {
    const [records, draft] = await Promise.all([getRecords(current.key), getDraft(current.key)]);
    state.records = records;
    state.draft = draft || null;
  } else {
    state.records = [];
    state.draft = null;
  }
}

async function loadTemplateCounts() {
  const pairs = await Promise.all(state.templates.map(async (template) => [template.key, await countRecords(template.key)]));
  state.templateCounts = Object.fromEntries(pairs);
}

function backArrowHtml() {
  return '<svg width="24" height="24" viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="M10 4.166L4.166 10L10 15.834M4.166 10H15.834" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
}

function pageHeader(title, backAction = "home") {
  return `
    <header class="nav-top-bar">
      <button class="back-button" type="button" data-action="${escapeHtml(backAction)}" aria-label="${t("返回")}">
        ${backArrowHtml()}
      </button>
      <h1>${escapeHtml(title)}</h1>
      <span class="nav-side" aria-hidden="true"></span>
    </header>`;
}

let renderedView = null;
let activePageTransition = null;
let awaitingPageRender = false;
let pendingScrollTop = null;

function pageTransitionDirection(nextView) {
  const parent = {
    templates: "home",
    records: "home",
    templateOverview: "templates",
    templateMetaEditor: "templateOverview",
    questionEditor: "templateOverview",
    recordDetail: "records"
  };
  if (parent[nextView] === renderedView) return "forward";
  if (parent[renderedView] === nextView) return "back";
  if (renderedView === "recordDetail" && nextView === "form" && state.draft?.mode === "edit") return "forward";
  if (renderedView === "form" && nextView === "recordDetail") return "back";
  return null;
}

function render() {
  const direction = pageTransitionDirection(state.view);
  const canAnimate = direction && document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  activePageTransition?.skipTransition();
  if (!canAnimate) {
    renderNow();
    return;
  }
  document.documentElement.dataset.pageTransition = direction;
  awaitingPageRender = true;
  const transition = document.startViewTransition(() => renderNow());
  activePageTransition = transition;
  transition.finished.catch(() => {}).finally(() => {
    if (activePageTransition !== transition) return;
    activePageTransition = null;
    delete document.documentElement.dataset.pageTransition;
  });
}

function renderNow() {
  state.timedTask?.cleanup();
  state.timedTask = null;
  document.documentElement.classList.remove("annotation-page");
  state.analysisResizeObserver?.disconnect();
  state.analysisResizeObserver = null;
  state.editorReorderCleanup?.();
  state.editorReorderCleanup = null;
  switch (state.view) {
    case "templates": renderTemplates(); break;
    case "templateOverview": renderTemplateOverview(); break;
    case "templateMetaEditor": renderTemplateMetaEditor(); break;
    case "questionEditor": renderQuestionEditor(); break;
    case "records": renderRecords(); break;
    case "recordDetail": renderRecordDetail(); break;
    case "analysis": renderAnalysis(); break;
    case "form": renderForm(); break;
    case "backup": renderBackup(); break;
    default: renderHome();
  }
  renderedView = state.view;
  awaitingPageRender = false;
  if (Number.isFinite(pendingScrollTop)) {
    window.scrollTo({ top: pendingScrollTop, left: 0, behavior: "auto" });
    pendingScrollTop = null;
  }
}

function restoreWindowScroll(top) {
  if (!Number.isFinite(top)) return;
  if (awaitingPageRender) {
    pendingScrollTop = top;
    return;
  }
  requestAnimationFrame(() => window.scrollTo({ top, left: 0, behavior: "auto" }));
}

function templateTitleHtml(template) {
  if (template.comparisonOrder !== "alternate") return escapeHtml(template.title);
  const name = template.title.replace(/\s*（(?:A\/B|AB 随机)）$/, "");
  return `${escapeHtml(name)}<span class="template-comparison-label">${english ? " (" : "（"}<strong class="question-variant" data-variant="A">A</strong><strong class="question-variant" data-variant="B">B</strong> ${t("随机）")}</span>`;
}

function renderHome() {
  if (!state.currentTemplate) {
    const hasQuestionnaires = state.templates.length > 0;
    app.innerHTML = `
      <section class="screen home-screen">
        <header class="app-header">
          <strong class="app-brand">AuNote</strong>
          <span class="app-version">V${APP_VERSION}</span>
        </header>
        <div class="home-content">
          <button class="hero" type="button" data-action="templates">
            <span class="hero-heading"><span class="eyebrow">${t("当前问卷 / CURRENT")}</span><img src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" /></span>
            <span class="hero-title">${hasQuestionnaires ? t("尚未选择问卷") : t("尚未导入问卷")}</span>
            <span class="hero-version">${t("点击进入问卷管理")}</span>
          </button>
          <div class="empty-state card"><p>${hasQuestionnaires ? t("请先在问卷管理选择一份问卷。") : t("请先导入一份问卷 JSON，才能开始记录。")}</p></div>
          <button class="secondary-button" type="button" data-action="templates">${t("进入问卷管理")}</button>
        </div>
        <footer class="home-footer">
          <button class="text-button" data-action="backup" type="button">${t("数据备份/恢复")}</button>
          <button class="text-button" data-action="check-update" type="button">${t("检查更新")}</button>
        </footer>
      </section>`;
    return;
  }

  const draftButtons = state.draft
    ? `<div class="draft-actions">
         <button class="danger-button" type="button" data-action="discard-draft">${t("废弃草稿")}</button>
         <button class="primary-button" type="button" data-action="continue-draft">${state.draft.mode === "edit" ? t("继续修改") : t("继续填写")}</button>
       </div>`
    : `<button class="primary-button" type="button" data-action="start-form">${t("开始填写")}</button>`;

  const description = String(state.currentTemplate.description ?? "").trim();
  const heroDescription = description
    ? `<span class="hero-version hero-description">${escapeHtml(description)}</span>`
    : "";
  const draftProgress = state.draft?.comparisonOrder || state.draft?.currentIndex === TIMED_TASK_INSTRUCTIONS_INDEX
    ? t("{0} 页", currentFormPage(undefined, savedDraftQuestionIndex()).pageIndex + 1)
    : t("{0} 项", Number(state.draft?.currentIndex || 0) + 1);
  const heroDraftDetail = state.draft
    ? `<span class="hero-draft-detail">${t("上次编辑：{0} · 已填写至第 {1}", escapeHtml(formatDateTime(state.draft.updatedAt)), draftProgress)}</span>`
    : "";
  const currentAnalysis = analysisConfigs(state.currentTemplate).length > 0;
  const multipleVersions = state.templates.some(({ id, key }) => id === state.currentTemplate.id && key !== state.currentTemplate.key);

  app.innerHTML = `
    <section class="screen home-screen">
      <header class="app-header">
        <strong class="app-brand">AuNote</strong>
        <span class="app-version">V${APP_VERSION}</span>
      </header>
      <div class="home-content has-summary">
        <div class="home-current-group">
          <h2 class="home-section-title">${t("当前问卷")}</h2>
          <div class="home-summary ${state.draft ? "has-draft" : ""}">
            <button class="hero ${state.draft ? "has-draft" : ""}" type="button" data-action="templates">
              <span class="hero-heading"><span class="hero-title">${templateTitleHtml(state.currentTemplate)}</span><img src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" /></span>
              ${state.draft ? `<span class="draft-label"><span class="draft-dot"></span>${t("未完成草稿")}</span>` : ""}
              ${heroDescription}
              ${heroDraftDetail}
            </button>
            <div class="home-list">
              <button class="count-link" type="button" data-action="records">
                <span>${t("已记录样本{0}", multipleVersions ? ` · V${escapeHtml(state.currentTemplate.version)}` : "")}</span>
                <span class="count-value">${t("{0} 份", state.records.length)}</span>
                <img src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" />
              </button>
            </div>
          </div>
        </div>
        <div class="home-actions">
          <div class="home-utility-actions">
            ${currentAnalysis ? `<button class="secondary-button" type="button" data-action="analysis" ${state.records.length ? "" : "disabled"}><span class="home-action-tile home-action-tile-analysis" aria-hidden="true"><svg class="home-action-icon" viewBox="0 0 24 24"><path d="M4 19V5M4 19h16M8 15l4-5 3 2 5-6"/></svg></span><span class="home-action-label">${t("简易分析")}</span><img class="row-chevron" src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" /></button>` : ""}
            <button class="secondary-button" type="button" data-action="export-xlsx" ${state.records.length ? "" : "disabled"}><span class="home-action-tile home-action-tile-export" aria-hidden="true"><svg class="home-action-icon" viewBox="0 0 24 24"><path d="M12 3v13m0 0 5-5m-5 5-5-5M4 16v4h16v-4"/></svg></span><span class="home-action-label">${t("导出数据")}</span><img class="row-chevron" src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" /></button>
          </div>
          ${draftButtons}
        </div>
      </div>
      <footer class="home-footer">
        <button class="text-button" data-action="backup" type="button">${t("数据备份/恢复")}</button>
        <button class="text-button" data-action="check-update" type="button">${t("检查更新")}</button>
      </footer>
    </section>`;
  if (state.deferredUpdate) queueMicrotask(() => showUpdate(state.deferredUpdate.worker, { info: state.deferredUpdate.info }));
}

function newestTemplateFirst(a, b) {
  return String(b.importedAt || "").localeCompare(String(a.importedAt || ""))
    || b.version.localeCompare(a.version, language, { numeric: true });
}

function questionnaireGroups() {
  const groups = new Map();
  for (const template of state.templates) {
    if (!groups.has(template.id)) groups.set(template.id, []);
    groups.get(template.id).push(template);
  }
  return [...groups.values()].map((versions) => {
    versions.sort(newestTemplateFirst);
    return { template: versions[0], versions };
  }).sort((a, b) => newestTemplateFirst(a.template, b.template)
    || a.template.title.localeCompare(b.template.title, language, { numeric: true }));
}

function highlightTemplate(key) {
  state.templateSelectionKey = key;
  const selection = state.templates.find((template) => template.key === key);
  app.querySelectorAll("[data-template-row]").forEach((row) => {
    const selected = row.dataset.templateId === selection?.id;
    row.classList.toggle("is-selected", selected);
    row.querySelector(".template-row-choice").setAttribute("aria-pressed", String(selected));
    const version = row.querySelector("[data-template-selection-version]");
    version.hidden = !selected || key === row.dataset.templateRow || key === state.currentTemplate?.key;
    version.textContent = version.hidden ? "" : t("已选 V{0}", selection.version);
  });
  const apply = app.querySelector(".template-footer [data-action='select-template']");
  apply.dataset.key = key || "";
  apply.disabled = !key || key === state.currentTemplate?.key;
}

function renderTemplates() {
  const groups = questionnaireGroups();
  const selection = state.templates.some(({ key }) => key === state.templateSelectionKey)
    ? state.templateSelectionKey
    : state.currentTemplate?.key || null;
  const items = groups.map(({ template, versions }) => {
    const currentVersion = versions.find(({ key }) => key === state.currentTemplate?.key);
    const isCurrent = Boolean(currentVersion);
    const currentLabel = !currentVersion || currentVersion.key === template.key ? t("当前") : t("当前 V{0}", currentVersion.version);
    const count = versions.reduce((total, version) => total + (state.templateCounts[version.key] ?? 0), 0);
    return `
      <div class="swipe-row${isCurrent ? " is-current" : ""}" data-template-row="${escapeHtml(template.key)}" data-template-id="${escapeHtml(template.id)}">
        <div class="swipe-actions" aria-label="${t("问卷操作")}">
          <button class="swipe-action swipe-copy" type="button" data-action="duplicate-template" data-key="${escapeHtml(template.key)}" aria-label="${t("复制{0} V{1}", escapeHtml(template.title), escapeHtml(template.version))}"><img src="${ICON_COPY}" alt="" width="20" height="20" /></button>
          <button class="swipe-action swipe-delete" type="button" data-action="delete-template" data-key="${escapeHtml(template.key)}" aria-label="${t("删除{0} V{1}", escapeHtml(template.title), escapeHtml(template.version))}"><img src="${ICON_TRASH}" alt="" width="20" height="20" /></button>
        </div>
        <div class="swipe-content template-card">
          <button class="template-row-choice" type="button" data-action="highlight-template" data-key="${escapeHtml(template.key)}" ${isCurrent ? 'aria-current="true"' : ""}>
            <span class="template-copy">
              <span class="template-name">${templateTitleHtml(template)} <small>V${escapeHtml(template.version)}</small></span>
              <span class="template-meta"><span>${t("{0}{1}份记录", versions.length > 1 ? t("各版本共 ") : "", count)}</span><span data-template-selection-version hidden></span></span>
            </span>
            ${isCurrent ? `<span class="template-current-status">${escapeHtml(currentLabel)}</span>` : ""}
          </button>
          <button class="template-info-button" type="button" data-action="open-template" data-key="${escapeHtml(template.key)}" aria-label="${t("查看{0}的问卷详情", escapeHtml(template.title))}">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="1.65"/>
              <path d="M12 10.75v5.25" stroke="currentColor" stroke-width="1.65" stroke-linecap="round"/>
              <circle cx="12" cy="8" r="1" fill="currentColor"/>
            </svg>
          </button>
        </div>
      </div>`;
  }).join("");

  app.innerHTML = `
    <section class="screen template-screen">
      ${pageHeader(t("问卷管理"))}
      <div class="page-content template-content">
        <div class="template-list">${items || `<div class="empty-state card">${t("还没有问卷模板")}</div>`}</div>
        ${items ? `<p class="swipe-hint">${t("提示：向左滑动问卷条目可复制或删除")}</p>` : ""}
      </div>
      <footer class="template-footer">
        <button class="primary-button" type="button" data-action="select-template">${t("选择此问卷")}</button>
        <button class="secondary-button" type="button" data-action="import-template">${t("导入问卷 JSON")}</button>
      </footer>
    </section>`;
  highlightTemplate(selection);
  bindSwipeRows();
}

function questionTypePickerHtml(mode) {
  const action = mode === "change" ? "change-editor-question-type" : "create-editor-question";
  return EDITABLE_FIELD_TYPES.map((item) => `<button type="button" data-action="${action}" data-type="${item.value}"><strong>${escapeHtml(item.label)}</strong><span>${item.value === "section" ? t("只显示标题或说明，不采集答案") : t("按这种格式填写和保存答案")}</span></button>`).join("");
}

function questionLabelHtml(field) {
  if (!["A", "B"].includes(field.variant)) return escapeHtml(field.label);
  return field.label.split(/(\b[AB]\b)/g).map((part) => part === field.variant
    ? `<strong class="question-variant" data-variant="${field.variant}">${part}</strong>`
    : escapeHtml(part)).join("");
}

function renderTemplateOverview() {
  const sourceTemplate = state.selectedTemplate;
  if (!sourceTemplate) {
    state.view = "templates";
    renderTemplates();
    return;
  }
  const editing = state.editorSourceKey === sourceTemplate.key && state.editorTemplate;
  const template = editing ? state.editorTemplate : sourceTemplate;
  const isCurrent = sourceTemplate.key === state.currentTemplate?.key;
  const count = state.templateCounts[sourceTemplate.key] ?? 0;
  const versions = state.templates.filter(({ id }) => id === template.id).sort(newestTemplateFirst);
  const versionPicker = versions.length > 1 ? `
    <label class="analysis-sample-picker">${t("问卷版本")}
      <select data-template-version>${versions.map((entry) =>
        `<option value="${escapeHtml(entry.key)}" ${entry.key === sourceTemplate.key ? "selected" : ""}>${t("V{0}（{1} 份记录）", escapeHtml(entry.version), state.templateCounts[entry.key] ?? 0)}</option>`).join("")}</select>
    </label>` : "";
  const config = analysisConfigs(template).length > 0;
  let questionNumber = 0;
  const questions = template.fields.map((field, fieldIndex) => {
    const action = editing ? "open-editor-question" : "edit-template-question";
    const editable = editing && EDITABLE_FIELD_TYPES.some((item) => item.value === field.type);
    const chevron = editable ? `<img class="row-chevron" src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" />` : "";
    const rowStart = `<div class="swipe-row overview-question-row" data-swipe-row data-swipe-offset="64" data-action="${action}" data-key="${escapeHtml(sourceTemplate.key)}" data-index="${fieldIndex}" data-editor-field-id="${escapeHtml(field.id)}">
      <div class="swipe-actions" aria-label="${t("问题操作")}"><button class="swipe-action swipe-delete" type="button" data-action="delete-overview-question" data-key="${escapeHtml(sourceTemplate.key)}" data-index="${fieldIndex}" aria-label="${t("删除{0}", escapeHtml(field.label))}"><img src="${ICON_TRASH}" alt="" width="20" height="20" /></button></div>`;
    if (field.type === "section") {
      return `${rowStart}<button class="swipe-content overview-section overview-edit-target" type="button" aria-label="${t("打开{0}进行编辑，长按可以调整顺序", escapeHtml(field.label))}"><h3 class="overview-question-heading"><span>${questionLabelHtml(field)}</span>${chevron}</h3>${field.description ? `<p>${escapeHtml(field.description)}</p>` : ""}</button></div>`;
    }
    questionNumber += 1;
    const options = ["singleChoice", "multiChoice"].includes(field.type)
      ? `<p class="overview-options">${field.options.map((option) => escapeHtml(option.label)).join(" · ")}</p>`
      : "";
    const repeat = field.type === "repeatedNumber" ? t(" · 可填写{0}至{1}次", minimumEntries(field), field.repeatCount) : "";
    return `${rowStart}
      <button class="swipe-content overview-question overview-edit-target" type="button" aria-label="${editable ? t("编辑") : t("查看")}${escapeHtml(field.label)}${field.required ? t("，必填") : ""}${editing ? t("，长按可以调整顺序") : ""}">
        <div class="overview-question-heading"><span>Q${field.questionNumber || questionNumber}. ${questionLabelHtml(field)}${field.required ? ' <span class="overview-required" aria-hidden="true">*</span>' : ""}</span>${chevron}</div>
        <p class="overview-question-type">${escapeHtml(fieldTypeName(field.type))}${escapeHtml(repeat)}${field.unit ? ` · ${escapeHtml(field.unit)}` : ""}</p>
        ${field.description ? `<p>${escapeHtml(field.description)}</p>` : ""}
        ${options}
      </button></div>`;
  }).join("");
  const typePicker = state.questionTypePickerOpen && state.questionTypePickerMode === "add" ? `
    <div class="question-type-overlay" role="presentation">
      <section class="question-type-dialog" role="dialog" aria-modal="true" aria-labelledby="question-type-title">
        <div class="question-type-dialog-heading">
          <h2 id="question-type-title">${t("选择问题类型")}</h2>
        </div>
        <div class="question-type-list">
          ${questionTypePickerHtml("add")}
        </div>
      </section>
    </div>` : "";

  app.innerHTML = `
    <section class="screen template-overview-screen">
      ${pageHeader(t("问卷概览&编辑"), "leave-template-overview")}
      <div class="page-content template-overview-content">
        ${versionPicker}
        <div class="overview-summary">
          <button class="overview-summary-edit overview-edit-target" type="button" data-action="${editing ? "open-editor-meta" : "edit-template-meta"}" data-key="${escapeHtml(sourceTemplate.key)}" aria-label="${t("打开问卷标题和背景信息进行编辑")}">
            <div class="overview-title-row"><h2>${templateTitleHtml(template)}</h2><span>V${escapeHtml(template.version)}</span></div>
            <p>${escapeHtml(template.description || t("暂无背景信息"))}</p>
          </button>
          <div class="overview-meta"><span>${t("{0}份记录", count)}</span>${isCurrent ? `<span class="current-chip">${t("当前问卷")}</span>` : ""}${config ? `<span class="analysis-chip">${t("支持简易分析")}</span>` : ""}</div>
        </div>
        <div class="overview-question-list">${questions}</div>
        <button class="overview-add-question" type="button" data-action="open-question-type-picker" data-key="${escapeHtml(sourceTemplate.key)}" aria-label="${t("增加问题")}"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg></button>
        ${state.editorDirty ? `<button class="editor-discard-link" type="button" data-action="discard-template-editor">${t("放弃本次修改")}</button>` : ""}
        <button class="overview-delete-link" type="button" data-action="delete-template" data-key="${escapeHtml(sourceTemplate.key)}">${t("删除此问卷")}</button>
      </div>
      <footer class="overview-footer ${state.editorDirty ? "overview-footer-actions" : ""}">
        ${state.editorDirty
          ? `<button class="primary-button" type="button" data-action="save-template-editor">${t("保存问卷")}</button><button class="secondary-button" type="button" data-action="save-template-editor-copy">${t("另存为副本")}</button>`
          : `<button class="primary-button" type="button" data-action="select-template" data-key="${escapeHtml(sourceTemplate.key)}">${t("选择此问卷")}</button>`}
      </footer>
    </section>
    ${typePicker}`;
  const list = app.querySelector(".overview-question-list");
  if (editing && list) {
    state.editorReorderCleanup = bindLongPressReorder(list, {
      onReorder: async (orderedIds) => {
        const scrollTop = window.scrollY;
        state.editorTemplate.fields = reorderFields(state.editorTemplate.fields, orderedIds);
        state.editorDirty = true;
        render();
        restoreWindowScroll(scrollTop);
        await persistTemplateEditorDraft();
        showToast(t("问题顺序已调整"));
      }
    });
  }
  bindSwipeRows();
}

function editorDraftSettingKey(key) {
  return `templateEditorDraft:${key}`;
}

async function persistTemplateEditorDraft() {
  if (!state.editorTemplate || !state.editorSourceKey) return;
  await setSetting(editorDraftSettingKey(state.editorSourceKey), {
    sourceKey: state.editorSourceKey,
    template: deepClone(state.editorTemplate),
    updatedAt: nowIso()
  });
}

function clearTemplateEditorState() {
  state.editorTemplate = null;
  state.editorSourceKey = null;
  state.editorQuestionIndex = null;
  state.editorQuestionOriginal = null;
  state.editorQuestionWasNew = false;
  state.editorDirtyBeforeQuestion = false;
  state.editorDirty = false;
  state.editorOverviewScrollY = null;
  state.questionTypePickerOpen = false;
  state.questionTypePickerMode = null;
}

async function beginTemplateEditor(key, destination = "templateOverview", questionIndex = null) {
  const template = displayTemplate(await getTemplate(key));
  if (!template) return;
  if (await getDraft(template.key)) {
    showToast(t("这份问卷还有未完成草稿，请先完成或废弃草稿"));
    return;
  }
  const saved = await getSetting(editorDraftSettingKey(key), null);
  const working = saved?.sourceKey === key && saved?.template ? deepClone(saved.template) : deepClone(template);
  const effectiveAnalysis = analysisConfig(template);
  if (!working.analysis && effectiveAnalysis) working.analysis = deepClone(effectiveAnalysis);
  state.editorTemplate = working;
  state.editorSourceKey = key;
  state.editorQuestionIndex = questionIndex;
  state.editorDirty = Boolean(saved);
  state.view = destination;
  render();
}

async function duplicateQuestionnaire(key) {
  const source = displayTemplate(await getTemplate(key));
  if (!source) return;
  const copy = validateTemplate(duplicateTemplate(source, analysisConfig(source)));
  await putTemplate(copy);
  await refreshContext();
  await loadTemplateCounts();
  state.view = "templates";
  renderTemplates();
  showToast(t("已建立问卷副本，不包含记录和填写草稿"));
}

function renderTemplateMetaEditor() {
  const template = state.editorTemplate;
  if (!template) return beginTemplateEditor(state.editorSourceKey || "");
  app.innerHTML = `
    <section class="screen editor-form-screen">
      ${pageHeader(t("问卷信息"), "editor-overview")}
      <div class="page-content editor-form-content" data-editor-meta-form>
        <label class="editor-field"><span>${t("问卷标题")}</span><input type="text" data-editor-template-title value="${escapeHtml(template.title)}" autocomplete="off" /></label>
        <label class="editor-field"><span>${t("背景信息")}</span><textarea data-editor-template-description rows="7" placeholder="${t("说明研究背景、对象或测试产品")}">${escapeHtml(template.description || "")}</textarea></label>
        <p class="editor-help">${t("背景信息会显示在首页，内容过长时首页只显示前几行，问卷概览会显示完整内容。")}</p>
      </div>
      <footer class="editor-form-footer"><button class="primary-button" type="button" data-action="editor-overview">${t("完成")}</button></footer>
    </section>`;
}

function optionEditorHtml(field) {
  return (field.options || []).map((option, index) => `
    <div class="editor-option-card" data-editor-option="${index}">
      <div class="editor-option-heading">
        <label class="editor-field compact"><span>${t("选项{0}", index + 1)}</span><input type="text" data-option-label value="${escapeHtml(option.label)}" /></label>
        <button type="button" class="editor-remove-option" data-action="remove-editor-option" data-index="${index}" aria-label="${t("删除选项{0}", index + 1)}">${t("删除")}</button>
      </div>
      <label class="editor-check"><input type="checkbox" data-option-text-input ${option.textInput ? "checked" : ""} />${t("选择后允许补充文字")}</label>
      <div class="editor-option-text-config ${option.textInput ? "" : "is-disabled"}">
        <label class="editor-field compact"><span>${t("补充文字标题")}</span><input type="text" data-option-text-label value="${escapeHtml(option.textInput?.label || t("请说明"))}" ${option.textInput ? "" : "disabled"} /></label>
        <label class="editor-field compact"><span>${t("输入提示")}</span><input type="text" data-option-text-placeholder value="${escapeHtml(option.textInput?.placeholder || t("请输入具体情况"))}" ${option.textInput ? "" : "disabled"} /></label>
        <label class="editor-check"><input type="checkbox" data-option-text-required ${option.textInput?.required !== false ? "checked" : ""} ${option.textInput ? "" : "disabled"} />${t("选择后必须填写补充文字")}</label>
      </div>
      ${field.type === "multiChoice" ? `<label class="editor-check"><input type="checkbox" data-option-exclusive ${option.exclusive ? "checked" : ""} />${t("与其他选项互斥")}</label>` : ""}
    </div>`).join("");
}

function ratingLabelsHtml(field) {
  const min = Number.isInteger(field.min) ? field.min : 1;
  const max = Number.isInteger(field.max) ? field.max : 5;
  return Array.from({ length: Math.max(0, Math.min(10, max - min + 1)) }, (_, offset) => {
    const value = min + offset;
    const item = field.labels?.[String(value)] || {};
    return `<div class="editor-rating-row"><strong>${t("{0}分", value)}</strong><input type="text" data-rating-short="${value}" value="${escapeHtml(item.short || "")}" placeholder="${t("简短名称")}" /><textarea rows="2" data-rating-help="${value}" placeholder="${t("帮助理解的说明")}">${escapeHtml(item.help || "")}</textarea></div>`;
  }).join("");
}

function questionSpecificEditorHtml(field) {
  if (field.type === "timedTask") {
    return `
      <label class="editor-field"><span>${t("阶段（选填）")}</span><input type="text" data-task-stage value="${escapeHtml(field.stage || "")}" placeholder="${t("例如直觉操作")}" /></label>
      <label class="editor-field"><span>${t("快捷记录（选填，每行一项）")}</span><textarea rows="3" data-task-event-labels placeholder="${t("例如误触")}">${escapeHtml(field.eventLabels?.join("\n") || "")}</textarea></label>`;
  }
  if (["shortText", "longText"].includes(field.type)) {
    return `
      <label class="editor-field"><span>${t("输入提示")}</span><input type="text" data-field-placeholder value="${escapeHtml(field.placeholder || "")}" /></label>
      ${field.type === "shortText" ? `<label class="editor-check"><input type="checkbox" data-field-anonymous ${field.allowAnonymous ? "checked" : ""} />${t("允许匿名记录")}</label>` : ""}`;
  }
  if (field.type === "number") {
    return `
      <div class="editor-two-columns">
        <label class="editor-field"><span>${t("单位")}</span><input type="text" data-field-unit value="${escapeHtml(field.unit || "")}" /></label>
        <label class="editor-field"><span>${t("输入提示")}</span><input type="text" data-field-placeholder value="${escapeHtml(field.placeholder || "")}" /></label>
      </div>
      <label class="editor-check"><input type="checkbox" data-field-integer ${field.integer ? "checked" : ""} />${t("只允许整数")}</label>`;
  }
  if (field.type === "repeatedNumber") {
    return `
      <div class="editor-two-columns">
        <label class="editor-field"><span>${t("最多填写次数")}</span><input type="number" min="2" max="10" inputmode="numeric" data-field-repeat-count value="${field.repeatCount || 3}" /></label>
        <label class="editor-field"><span>${t("最少填写数量")}</span><input type="number" min="${field.required ? 1 : 0}" max="${field.repeatCount}" inputmode="numeric" data-field-min-entries value="${minimumEntries(field)}" /></label>
      </div>
      <div class="editor-two-columns">
        <label class="editor-field"><span>${t("单位")}</span><input type="text" data-field-unit value="${escapeHtml(field.unit || "")}" /></label>
        <label class="editor-field"><span>${t("输入提示")}</span><input type="text" data-field-placeholder value="${escapeHtml(field.placeholder || "")}" /></label>
      </div>`;
  }
  if (["singleChoice", "multiChoice"].includes(field.type)) {
    return `<div class="editor-options"><h3>${t("选项")}</h3>${optionEditorHtml(field)}<button class="secondary-button editor-add-option" type="button" data-action="add-editor-option">${t("增加选项")}</button></div>`;
  }
  if (field.type === "rating") {
    return `
      <div class="editor-two-columns">
        <label class="editor-field"><span>${t("最低分")}</span><input type="number" min="0" max="9" inputmode="numeric" data-field-rating-min value="${field.min ?? 1}" /></label>
        <label class="editor-field"><span>${t("最高分")}</span><input type="number" min="1" max="10" inputmode="numeric" data-field-rating-max value="${field.max ?? 5}" /></label>
      </div>
      <label class="editor-check"><input type="checkbox" data-field-rating-unknown ${field.unknownOption ? "checked" : ""} />${t("提供“无法判断”选项")}</label>
      <label class="editor-field"><span>${t("无法判断选项名称")}</span><input type="text" data-field-rating-unknown-label value="${escapeHtml(field.unknownOption?.label || t("无法判断"))}" /></label>
      <div class="editor-rating-labels"><h3>${t("每档说明")}</h3>${ratingLabelsHtml(field)}</div>`;
  }
  if (field.type === "section") return "";
  const settings = field.type === "imageAngle"
    ? t("角度范围 {0}° ～ {1}° · 步长 {2}°", field.angle.min, field.angle.max, field.angle.step)
    : field.levels?.map((level) => level.label).join(" · ") || "";
  return `<div class="editor-readonly-preview" aria-label="${t("问题内容（只读）")}">
    <h2>${escapeHtml(field.label)}${field.required ? `<span class="required-mark" aria-label="${t("必填")}">*</span>` : ""}</h2>
    ${field.description ? `<p class="editor-preview-description">${escapeHtml(field.description)}</p>` : ""}
    ${field.image?.src ? `<img class="editor-preview-image" src="${escapeHtml(field.image.src)}" alt="${escapeHtml(field.image.alt || field.label)}" />` : ""}
    ${settings ? `<p class="editor-help">${escapeHtml(settings)}</p>` : ""}
    <p class="editor-help">${t("此专用题型仅供预览，内容由问卷 JSON 配置。")}</p>
  </div>`;
}

function renderQuestionEditor() {
  const field = state.editorTemplate?.fields?.[state.editorQuestionIndex];
  if (!field) {
    state.view = "templateOverview";
    render();
    return;
  }
  const editable = EDITABLE_FIELD_TYPES.some((item) => item.value === field.type);
  const typePicker = state.questionTypePickerOpen && state.questionTypePickerMode === "change" ? `
    <div class="editor-type-popover" role="dialog" aria-label="${t("选择问题类型")}">
      <div class="editor-type-popover-heading"><strong>${t("选择问题类型")}</strong></div>
      <div class="question-type-list">${questionTypePickerHtml("change")}</div>
    </div>` : "";
  app.innerHTML = `
    <section class="screen editor-form-screen">
      ${pageHeader(t("编辑问题"), "leave-question-editor")}
      <div class="page-content editor-form-content" data-editor-question-form>
        <div class="editor-type-anchor">
          <button class="editor-type-label" type="button" data-action="open-question-type-picker" data-mode="change" ${editable ? "" : "disabled"}>
            <span>${t("题型")}</span>
            <strong>
              <span>${escapeHtml(fieldTypeName(field.type))}</span>
              <img class="row-chevron" src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" />
            </strong>
          </button>
          ${typePicker}
        </div>
        ${editable ? `
          <label class="editor-field"><span>${field.type === "section" ? t("标题") : t("问题")}</span><input type="text" data-field-label value="${escapeHtml(field.label)}" /></label>
          <label class="editor-field"><span>${field.type === "section" ? t("备注") : t("补充说明")}</span><textarea rows="4" data-field-description>${escapeHtml(field.description || "")}</textarea></label>
          ${field.type === "section" ? "" : `<label class="editor-check"><input type="checkbox" data-field-required ${field.required ? "checked" : ""} />${t("必填问题")}</label>`}
          ${questionSpecificEditorHtml(field)}
          ${field.image?.src ? `<p class="editor-help">${t("这道题包含现有图片。图片会被保留，当前编辑器暂不支持替换图片。")}</p>` : ""}
        ` : questionSpecificEditorHtml(field)}
        <button class="editor-delete-question" type="button" data-action="delete-editor-question">${t("删除该问题")}</button>
      </div>
      <footer class="editor-form-footer"><button class="primary-button" type="button" data-action="editor-overview">${t("完成")}</button></footer>
    </section>`;
}

function captureTemplateMetaEditor() {
  if (!state.editorTemplate || state.view !== "templateMetaEditor") return;
  state.editorTemplate.title = app.querySelector("[data-editor-template-title]")?.value || "";
  state.editorTemplate.description = app.querySelector("[data-editor-template-description]")?.value || "";
  state.editorDirty = true;
}

function captureQuestionEditor() {
  const field = state.editorTemplate?.fields?.[state.editorQuestionIndex];
  if (!field || state.view !== "questionEditor") return;
  const value = (selector) => app.querySelector(selector)?.value ?? "";
  const checked = (selector) => Boolean(app.querySelector(selector)?.checked);
  if (app.querySelector("[data-field-label]")) field.label = value("[data-field-label]");
  if (app.querySelector("[data-field-description]")) field.description = value("[data-field-description]");
  if (field.type !== "section" && app.querySelector("[data-field-required]")) field.required = checked("[data-field-required]");
  if (app.querySelector("[data-field-placeholder]")) field.placeholder = value("[data-field-placeholder]");
  if (app.querySelector("[data-field-unit]")) field.unit = value("[data-field-unit]");
  if (field.type === "shortText") field.allowAnonymous = checked("[data-field-anonymous]");
  if (field.type === "timedTask") {
    const stage = value("[data-task-stage]").trim();
    const eventLabels = value("[data-task-event-labels]").split(/\r?\n/).map((label) => label.trim()).filter(Boolean);
    if (stage) field.stage = stage;
    else delete field.stage;
    if (eventLabels.length) field.eventLabels = eventLabels;
    else delete field.eventLabels;
  }
  if (field.type === "number") field.integer = checked("[data-field-integer]");
  if (field.type === "repeatedNumber") {
    field.repeatCount = Number(value("[data-field-repeat-count]"));
    field.minEntries = Number(value("[data-field-min-entries]"));
    if (field.required && field.minEntries === 0) field.minEntries = 1;
  }
  if (["singleChoice", "multiChoice"].includes(field.type)) {
    field.options = [...app.querySelectorAll("[data-editor-option]")].map((element, index) => {
      const previous = field.options[index] || { id: newOptionId(field) };
      const option = { ...previous, label: element.querySelector("[data-option-label]")?.value || "" };
      if (element.querySelector("[data-option-text-input]")?.checked) {
        option.textInput = {
          ...(option.textInput || {}),
          label: element.querySelector("[data-option-text-label]")?.value || t("请说明"),
          placeholder: element.querySelector("[data-option-text-placeholder]")?.value || t("请输入具体情况"),
          required: Boolean(element.querySelector("[data-option-text-required]")?.checked)
        };
      } else delete option.textInput;
      if (field.type === "multiChoice" && element.querySelector("[data-option-exclusive]")?.checked) option.exclusive = true;
      else delete option.exclusive;
      return option;
    });
  }
  if (field.type === "rating") {
    field.min = Number(value("[data-field-rating-min]"));
    field.max = Number(value("[data-field-rating-max]"));
    if (checked("[data-field-rating-unknown]")) {
      field.unknownOption = field.unknownOption || { id: "unknown", label: t("无法判断") };
      field.unknownOption.label = value("[data-field-rating-unknown-label]") || t("无法判断");
    } else delete field.unknownOption;
    field.labels = field.labels || {};
    app.querySelectorAll("[data-rating-short]").forEach((input) => {
      const score = input.dataset.ratingShort;
      field.labels[score] = field.labels[score] || {};
      field.labels[score].short = input.value;
    });
    app.querySelectorAll("[data-rating-help]").forEach((input) => {
      const score = input.dataset.ratingHelp;
      field.labels[score] = field.labels[score] || {};
      field.labels[score].help = input.value;
    });
  }
  state.editorDirty = true;
}

async function editorOverview() {
  let overviewScrollY = null;
  if (state.view === "questionEditor") {
    overviewScrollY = state.editorOverviewScrollY;
    captureQuestionEditor();
    const changed = state.editorQuestionWasNew || JSON.stringify(state.editorTemplate.fields[state.editorQuestionIndex]) !== JSON.stringify(state.editorQuestionOriginal);
    state.editorDirty = state.editorDirtyBeforeQuestion || changed;
    if (changed) await persistTemplateEditorDraft();
    resetQuestionEditSession();
  } else {
    captureTemplateMetaEditor();
    await persistTemplateEditorDraft();
  }
  state.view = "templateOverview";
  render();
  state.editorOverviewScrollY = null;
  restoreWindowScroll(overviewScrollY);
}

function resetQuestionEditSession() {
  state.editorQuestionIndex = null;
  state.editorQuestionOriginal = null;
  state.editorQuestionWasNew = false;
  state.editorDirtyBeforeQuestion = false;
  state.questionTypePickerOpen = false;
  state.questionTypePickerMode = null;
}

async function saveTemplateEditor() {
  if (!state.editorTemplate || !state.editorSourceKey) return;
  const stored = await getTemplate(state.editorSourceKey);
  const source = displayTemplate(deepClone(stored));
  if (!source) throw new Error(t("原问卷已经不存在"));
  const changesFields = JSON.stringify(source.fields) !== JSON.stringify(state.editorTemplate.fields);
  let version = source.version;
  if (changesFields && await countRecords(source.key)) {
    version = nextQuestionnaireVersion(version);
    while (await getTemplate(`${source.id}@${version}`)) {
      const next = nextQuestionnaireVersion(version);
      version = next === version ? `${version}.1` : next;
    }
    if (!(await showConfirm({
      title: t("保存为新版本？"),
      message: t("原样本保留在 V{0}，新版本 V{1} 从零开始采集。可在问卷概览中切换版本。", source.version, version),
      confirmLabel: t("保存新版本")
    }))) return;
  }
  const candidate = validateTemplate({
    ...deepClone(state.editorTemplate),
    id: source.id,
    version,
    importedAt: nowIso()
  });
  // Display-only translations must not overwrite saved questions or analysis labels.
  if (!changesFields && english) {
    candidate.fields = stored.fields;
    if (candidate.title === source.title) candidate.title = stored.title;
    if (candidate.description === source.description) candidate.description = stored.description;
    if (stored.analysis) candidate.analysis = stored.analysis;
    if (stored.analyses) candidate.analyses = stored.analyses;
  }
  await saveEditedQuestionnaire(candidate, editorDraftSettingKey(source.key), source.key);
  clearTemplateEditorState();
  await refreshContext();
  await loadTemplateCounts();
  state.templateSelectionKey = candidate.key;
  await openTemplateOverview(candidate.key);
  showToast(t("问卷已保存"), 2600, "aboveOverviewFooter");
}

async function saveTemplateEditorCopy() {
  if (!state.editorTemplate || !state.editorSourceKey) return;
  const source = displayTemplate(await getTemplate(state.editorSourceKey));
  if (!source) throw new Error(t("原问卷已经不存在"));
  const candidate = validateTemplate({
    ...duplicateTemplate(state.editorTemplate, analysisConfig(state.editorTemplate)),
    importedAt: nowIso()
  });
  await putTemplate(candidate);
  await setSetting("currentTemplateKey", candidate.key);
  await deleteSetting(editorDraftSettingKey(source.key));
  clearTemplateEditorState();
  await refreshContext();
  await loadTemplateCounts();
  state.templateSelectionKey = candidate.key;
  await openTemplateOverview(candidate.key);
  showToast(t("问卷已另存为副本，并设为当前问卷"), 2600, "aboveOverviewFooter");
}

async function discardTemplateEditor() {
  if (!state.editorSourceKey) return;
  const confirmed = await showConfirm({ title: t("放弃问卷修改？"), message: t("尚未保存为正式版本的问卷修改将被删除。"), confirmLabel: t("放弃修改") });
  if (!confirmed) return;
  const sourceKey = state.editorSourceKey;
  await deleteSetting(editorDraftSettingKey(sourceKey));
  clearTemplateEditorState();
  await openTemplateOverview(sourceKey);
}

async function leaveTemplateEditor() {
  captureTemplateMetaEditor();
  captureQuestionEditor();
  await persistTemplateEditorDraft();
  const sourceKey = state.editorSourceKey;
  clearTemplateEditorState();
  await openTemplateOverview(sourceKey);
  showToast(t("问卷修改草稿已保存"));
}

async function leaveTemplateOverview() {
  if (!state.editorDirty) {
    clearTemplateEditorState();
    state.view = "templates";
    render();
    return;
  }
  const confirmed = await showConfirm({
    title: t("问卷修改尚未保存"),
    message: t("返回问卷管理将放弃这次对问卷的全部修改。"),
    confirmLabel: t("放弃更改"),
    cancelLabel: t("继续编辑")
  });
  if (!confirmed) return;
  await deleteSetting(editorDraftSettingKey(state.editorSourceKey));
  clearTemplateEditorState();
  state.view = "templates";
  render();
}

async function leaveQuestionEditor() {
  const index = state.editorQuestionIndex;
  if (!state.editorTemplate?.fields?.[index]) return;
  captureQuestionEditor();
  const changed = state.editorQuestionWasNew || JSON.stringify(state.editorTemplate.fields[index]) !== JSON.stringify(state.editorQuestionOriginal);
  if (changed) {
    const confirmed = await showConfirm({
      title: t("问题编辑尚未保存"),
      message: t("返回问卷概览将放弃这次对该问题的修改。"),
      confirmLabel: t("放弃更改"),
      cancelLabel: t("继续编辑")
    });
    if (!confirmed) return;
    if (state.editorQuestionWasNew) state.editorTemplate.fields.splice(index, 1);
    else state.editorTemplate.fields[index] = deepClone(state.editorQuestionOriginal);
    state.editorDirty = state.editorDirtyBeforeQuestion;
    if (state.editorDirty) await persistTemplateEditorDraft();
    else await deleteSetting(editorDraftSettingKey(state.editorSourceKey));
  } else {
    state.editorDirty = state.editorDirtyBeforeQuestion;
  }
  const overviewScrollY = state.editorOverviewScrollY;
  resetQuestionEditSession();
  state.view = "templateOverview";
  render();
  state.editorOverviewScrollY = null;
  restoreWindowScroll(overviewScrollY);
}

async function openEditorQuestion(index, isNew = false) {
  const numericIndex = Number(index);
  if (!state.editorTemplate?.fields?.[numericIndex]) return;
  if (state.view === "templateOverview") state.editorOverviewScrollY = window.scrollY;
  state.editorQuestionIndex = numericIndex;
  state.editorQuestionOriginal = isNew ? null : deepClone(state.editorTemplate.fields[numericIndex]);
  state.editorQuestionWasNew = isNew;
  state.editorDirtyBeforeQuestion = state.editorDirty;
  state.questionTypePickerOpen = false;
  state.questionTypePickerMode = null;
  state.view = "questionEditor";
  render();
  requestAnimationFrame(() => window.scrollTo({ top: 0, left: 0, behavior: "auto" }));
}

async function openQuestionTypePicker(key = null, mode = "add") {
  if (!state.editorTemplate && key) await beginTemplateEditor(key);
  if (!state.editorTemplate) return;
  state.questionTypePickerOpen = true;
  state.questionTypePickerMode = mode;
  state.view = mode === "change" ? "questionEditor" : "templateOverview";
  render();
}

function closeQuestionTypePicker() {
  state.questionTypePickerOpen = false;
  state.questionTypePickerMode = null;
  app.querySelector(".question-type-overlay, .editor-type-popover")?.remove();
}

async function createEditorQuestion(type) {
  if (!state.editorTemplate || !EDITABLE_FIELD_TYPES.some((item) => item.value === type)) return;
  state.questionTypePickerOpen = false;
  state.questionTypePickerMode = null;
  const field = makeQuestion(type, state.editorTemplate.fields);
  state.editorTemplate.fields.push(field);
  await openEditorQuestion(state.editorTemplate.fields.length - 1, true);
}

async function changeEditorQuestionType(type) {
  const index = state.editorQuestionIndex;
  const field = state.editorTemplate?.fields?.[index];
  if (!field || !EDITABLE_FIELD_TYPES.some((item) => item.value === type)) return;
  if (field.type === type) {
    state.questionTypePickerOpen = false;
    state.questionTypePickerMode = null;
    renderQuestionEditor();
    return;
  }
  if (questionUsesAnalysis(state.editorTemplate, field.id)) {
    showToast(t("这个问题用于简易分析，不能更换题型"));
    return;
  }
  const confirmed = await showConfirm({
    title: t("更换问题类型？"),
    message: t("将“{0}”改为“{1}”后，原题型的选项、单位或评分设置会被重置。问题名称和说明会保留。", fieldTypeName(field.type), fieldTypeName(type)),
    confirmLabel: t("更换题型")
  });
  if (!confirmed) return;
  captureQuestionEditor();
  state.editorTemplate.fields[index] = changeQuestionType(field, type, state.editorTemplate.fields);
  if (type === "section" && state.editorTemplate.recordLabelField === field.id) delete state.editorTemplate.recordLabelField;
  state.questionTypePickerOpen = false;
  state.questionTypePickerMode = null;
  render();
  showToast(t("已改为{0}", fieldTypeName(type)));
}

async function addEditorOption() {
  captureQuestionEditor();
  const field = state.editorTemplate?.fields?.[state.editorQuestionIndex];
  if (!field || !["singleChoice", "multiChoice"].includes(field.type)) return;
  field.options.push({ id: newOptionId(field), label: t("选项{0}", field.options.length + 1) });
  renderQuestionEditor();
}

async function removeEditorOption(index) {
  captureQuestionEditor();
  const field = state.editorTemplate?.fields?.[state.editorQuestionIndex];
  if (!field || !Array.isArray(field.options)) return;
  if (field.options.length <= 1) {
    showToast(t("选择题至少需要保留一个选项"));
    return;
  }
  field.options.splice(Number(index), 1);
  renderQuestionEditor();
}

async function deleteOverviewQuestion(key, index) {
  const scrollTop = window.scrollY;
  if (state.editorSourceKey !== key || !state.editorTemplate) await beginTemplateEditor(key);
  if (state.editorSourceKey !== key || !state.editorTemplate) return;
  const fieldIndex = Number(index);
  const field = state.editorTemplate.fields[fieldIndex];
  if (!field) return;
  if (state.editorTemplate.fields.length <= 1) {
    showToast(t("问卷至少需要保留一个问题或说明"));
    return;
  }
  if (questionUsesAnalysis(state.editorTemplate, field.id)) {
    showToast(t("这个问题用于简易分析，当前版本不能删除"));
    return;
  }
  const confirmed = await showConfirm({
    title: t("删除该问题？"),
    message: t("将从修改稿移除“{0}”。如有已保存的样本，原问卷及样本会保留。", field.label),
    confirmLabel: t("删除问题")
  });
  if (!confirmed) return;
  if (state.editorTemplate.recordLabelField === field.id) delete state.editorTemplate.recordLabelField;
  state.editorTemplate.fields.splice(fieldIndex, 1);
  state.editorDirty = true;
  await persistTemplateEditorDraft();
  state.view = "templateOverview";
  render();
  restoreWindowScroll(scrollTop);
  showToast(t("问题已从修改稿中删除"));
}

async function deleteEditorQuestion() {
  const field = state.editorTemplate?.fields?.[state.editorQuestionIndex];
  if (!field) return;
  if (state.editorTemplate.fields.length <= 1) {
    showToast(t("问卷至少需要保留一个问题或说明"));
    return;
  }
  if (questionUsesAnalysis(state.editorTemplate, field.id)) {
    showToast(t("这个问题用于简易分析，当前版本不能删除"));
    return;
  }
  const confirmed = await showConfirm({
    title: t("删除该问题？"),
    message: t("将从修改稿移除“{0}”。如有已保存的样本，原问卷及样本会保留。", field.label),
    confirmLabel: t("删除问题")
  });
  if (!confirmed) return;
  if (state.editorTemplate.recordLabelField === field.id) delete state.editorTemplate.recordLabelField;
  state.editorTemplate.fields.splice(state.editorQuestionIndex, 1);
  state.editorDirty = true;
  await persistTemplateEditorDraft();
  resetQuestionEditSession();
  state.view = "templateOverview";
  render();
  showToast(t("问题已从修改稿中删除"));
}

function recordName(record) {
  const fields = state.currentTemplate?.fields || [];
  const configuredId = state.currentTemplate?.recordLabelField;
  const field = fields.find((item) => item.id === configuredId)
    || fields.find((item) => item.id === "name")
    || fields.find((item) => item.type === "shortText" && /姓名|name/i.test(`${item.id} ${item.label}`))
    || fields.find((item) => item.type === "shortText");
  const value = field ? formatAnswer(field, record.answers[field.id], { forList: true }) : "";
  return value || t("未填写姓名");
}

function simpleAnswer(record, fieldId) {
  const field = state.currentTemplate?.fields.find((item) => item.id === fieldId);
  return field ? formatAnswer(field, record.answers[fieldId], { forList: true }) : "";
}

function renderRecords() {
  const records = state.records.map((record) => `
    <div class="swipe-row record-swipe-row" data-swipe-row data-record-row="${escapeHtml(record.id)}" data-swipe-offset="64">
      <div class="swipe-actions" aria-label="${t("样本操作")}">
        <button class="swipe-action swipe-delete" type="button" data-action="delete-record-by-id" data-id="${escapeHtml(record.id)}" aria-label="${t("删除{0}", escapeHtml(recordName(record)))}"><img src="${ICON_TRASH}" alt="" width="20" height="20" /></button>
      </div>
      <button class="swipe-content record-card" type="button" data-action="open-record" data-id="${escapeHtml(record.id)}">
        <span class="record-copy">
          <span class="record-card-main">
            <span class="record-name">${escapeHtml(recordName(record))}</span>
            <span class="record-demographics">${escapeHtml([simpleAnswer(record, "gender"), simpleAnswer(record, "age") ? t("{0}岁", simpleAnswer(record, "age")) : ""].filter(Boolean).join(" / "))}</span>
          </span>
          <span class="record-times">
            <span>${t("首次保存 {0}", escapeHtml(formatDateTime(record.createdAt)))}</span>
            <span class="record-updated">${t("最后修改 {0}", escapeHtml(formatDateTime(record.updatedAt)))}</span>
          </span>
        </span>
        <img class="row-chevron" src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" />
      </button>
    </div>`).join("");

  app.innerHTML = `
    <section class="screen">
      ${pageHeader(t("已记录样本"))}
      <div class="page-content records-content">
        <p class="section-title records-heading">${t("共 {0} 份记录", state.records.length)}</p>
        <div class="record-list ${records ? "has-records" : ""}">${records || `<div class="empty-state card">${t("还没有已记录样本")}</div>`}</div>
        ${records ? `<p class="swipe-hint">${t("向左滑动记录可删除")}</p>` : ""}
      </div>
    </section>`;
  bindSwipeRows();
}

function renderRecordDetail() {
  const record = state.selectedRecord;
  if (!record || record.templateKey !== state.currentTemplate?.key) {
    state.view = "records";
    renderRecords();
    return;
  }

  let displayIndex = 0;
  const rows = state.currentTemplate.fields.map((field, fieldIndex) => {
    if (field.type === "section") return "";
    displayIndex += 1;
    return `
      <button class="detail-row" type="button" data-action="edit-record-at" data-field-index="${fieldIndex}" aria-label="${t("编辑{0}", escapeHtml(field.label))}">
        <span class="detail-row-copy">
          <span class="detail-label">${field.questionNumber || displayIndex}. ${questionLabelHtml(field)}</span>
          <span class="detail-value">${escapeHtml(formatAnswer(field, record.answers[field.id]) || t("未填写"))}</span>
        </span>
        <img class="row-chevron" src="${ICON_CHEVRON_RIGHT}" alt="" width="16" height="16" />
      </button>`;
  }).join("");

  app.innerHTML = `
    <section class="screen">
      ${pageHeader(t("记录详情"), "records")}
      <div class="page-content detail-content">
        <div class="record-meta">
          <span>${t("记录 {0}", escapeHtml(record.recordNumber))}</span>
          ${record.comparisonOrder ? `<span>${t("测试顺序 {0}", comparisonOrderLabel(record.comparisonOrder))}</span>` : ""}
          <span>${t("首次保存 {0}", escapeHtml(formatDateTime(record.createdAt)))}</span>
          <span>${t("最后修改 {0}", escapeHtml(formatDateTime(record.updatedAt)))}</span>
        </div>
        <div class="card detail-grid">${rows}</div>
      </div>
      <div class="detail-actions">
        <button class="danger-button" type="button" data-action="delete-record">${t("删除记录")}</button>
      </div>
    </section>`;
}

function getFieldAnswer(field) {
  return state.draft?.answers?.[field.id];
}

function renderTextField(field, answer, long = false, fieldIndex = state.formIndex) {
  const data = field.allowAnonymous && typeof answer === "object" ? answer : { value: answer ?? "", anonymous: false };
  const input = long
    ? `<textarea class="textarea-input" data-field-input autocomplete="off" placeholder="${escapeHtml(field.placeholder || "")}">${escapeHtml(data.value || "")}</textarea>`
    : `<input class="text-input" data-field-input type="text" inputmode="text" autocomplete="off" value="${escapeHtml(data.value || "")}" placeholder="${escapeHtml(field.placeholder || "")}" ${data.anonymous ? "disabled" : ""} />`;
  const anonymous = field.allowAnonymous
    ? `<label class="anonymous-row"><input type="checkbox" data-anonymous data-field-index="${fieldIndex}" ${data.anonymous ? "checked" : ""} /><span>${escapeHtml(field.anonymousLabel || t("匿名"))}</span></label>`
    : "";
  return `<div class="field-wrap">${input}${anonymous}</div>`;
}

function renderNumberField(field, answer) {
  return `
    <div class="input-with-unit">
      <input class="number-input" data-field-input type="text" inputmode="${field.integer ? "numeric" : "decimal"}" autocomplete="off" value="${escapeHtml(answer ?? "")}" placeholder="${escapeHtml(field.placeholder || "")}" />
      ${field.unit ? `<span class="unit-label">${escapeHtml(field.unit)}</span>` : ""}
    </div>`;
}

function repeatedSummaryHtml(field, answer) {
  const stats = repeatedStats(answer);
  if (!stats.count) return "";
  const unit = field.unit ? ` ${escapeHtml(field.unit)}` : "";
  const parts = [t("平均值：{0}{1}", escapeHtml(stats.mean), unit)];
  if (stats.range) parts.push(t("最大差值：{0}{1}", escapeHtml(stats.range), unit));
  return parts.map((part) => `<span>${part}</span>`).join("");
}

function nearestUsefulStep(value) {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const candidates = [1, 1.25, 1.5, 2, 2.5, 3, 4, 5, 7.5, 10];
  const nearest = candidates.reduce((best, candidate) => (
    Math.abs(candidate - normalized) < Math.abs(best - normalized) ? candidate : best
  ), candidates[0]);
  return nearest * magnitude;
}

function automaticBinWidth(values) {
  const minimum = values[0];
  const maximum = values[values.length - 1];
  const range = maximum - minimum;
  if (!Number.isFinite(range) || range <= 0) return nearestUsefulStep(Math.max(Math.abs(minimum) * 0.1, 1));

  const iqr = quantile(values, 75) - quantile(values, 25);
  const fdWidth = iqr > 0 ? 2 * iqr / Math.cbrt(values.length) : 0;
  const fallbackBins = Math.ceil(Math.log2(values.length) + 1);
  return nearestUsefulStep(fdWidth > 0 ? fdWidth : range / Math.max(1, fallbackBins));
}

function kdeBandwidth(values, binWidth) {
  if (values.length < 2) return binWidth;
  const standardDeviation = sampleStandardDeviation(values);
  const iqr = quantile(values, 75) - quantile(values, 25);
  const robustScale = Math.min(...[standardDeviation, iqr / 1.34].filter((value) => value > 0));
  const scale = Number.isFinite(robustScale) ? robustScale : standardDeviation || binWidth;
  return Math.max(scale * 0.9 * (values.length ** -0.2), binWidth * 0.18);
}

function niceCeiling(value) {
  const raw = Math.max(2, value);
  if (raw <= 2) return 2;
  const step = Math.max(1, Math.ceil(raw / 4));
  return step * 4;
}

function distributionModel(values, configuredBinWidth) {
  const automatic = !Number.isFinite(configuredBinWidth);
  const binWidth = automatic ? automaticBinWidth(values) : configuredBinWidth;
  const { start, end, bins } = histogramBins(values, binWidth, !automatic);

  const bandwidth = kdeBandwidth(values, binWidth);
  const curve = values.length > 1 ? Array.from({ length: 181 }, (_, index) => {
    const x = start + (end - start) * (index / 180);
    const density = values.reduce((sum, value) => {
      const z = (x - value) / bandwidth;
      return sum + Math.exp(-0.5 * z * z) / Math.sqrt(2 * Math.PI);
    }, 0) / (values.length * bandwidth);
    return { x, y: density * values.length * binWidth };
  }) : [];
  const standardDeviation = sampleStandardDeviation(values);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const normalCurve = values.length > 1 && standardDeviation > 0 ? Array.from({ length: 181 }, (_, index) => {
    const x = start + (end - start) * (index / 180);
    const z = (x - mean) / standardDeviation;
    const density = Math.exp(-0.5 * z * z) / (standardDeviation * Math.sqrt(2 * Math.PI));
    return { x, y: density * values.length * binWidth };
  }) : [];
  return { values, start, end, bins, curve, normalCurve, bandwidth, binWidth, automatic };
}

function drawDistributionChart(svg, values, config, field, theme) {
  const bounds = svg.getBoundingClientRect();
  const width = Math.max(280, Math.round(bounds.width));
  const height = Math.max(250, Math.round(bounds.height));
  const margin = { top: 42, right: 18, bottom: 42, left: 42 };
  const plot = { left: margin.left, top: margin.top, right: width - margin.right, bottom: height - margin.bottom };
  const model = distributionModel(values, config.binWidth);
  const peak = Math.max(...model.bins.map((bin) => bin.count), ...model.curve.map((point) => point.y), ...model.normalCurve.map((point) => point.y), 1);
  const yMax = niceCeiling(peak * 1.12);
  const xScale = (value) => plot.left + ((value - model.start) / (model.end - model.start)) * (plot.right - plot.left);
  const yScale = (value) => plot.bottom - (value / yMax) * (plot.bottom - plot.top);
  const elements = [];
  const textStyle = "font-family:-apple-system,BlinkMacSystemFont,'PingFang SC',sans-serif";

  for (let index = 0; index <= 4; index += 1) {
    const value = yMax * index / 4;
    const y = yScale(value);
    elements.push(`<line x1="${plot.left}" y1="${y}" x2="${plot.right}" y2="${y}" stroke="${index === 0 ? "#9ca3af" : "#e5e7eb"}" stroke-width="1" />`);
    elements.push(`<text x="${plot.left - 7}" y="${y}" fill="#6b7280" font-size="11" text-anchor="end" dominant-baseline="middle" style="${textStyle}">${Number.isInteger(value) ? String(value) : value.toFixed(1)}</text>`);
  }

  model.bins.forEach((bin) => {
    const x = xScale(bin.start) + 1;
    const barWidth = Math.max(1, xScale(bin.end) - xScale(bin.start) - 2);
    const y = yScale(bin.count);
    elements.push(`<rect x="${x}" y="${y}" width="${barWidth}" height="${plot.bottom - y}" fill="${theme.fill}" stroke="${theme.base}" stroke-width="1" />`);
    if (bin.count) {
      const labelY = Math.max(plot.top + 8, y - 9);
      elements.push(`<text x="${x + barWidth / 2}" y="${labelY}" fill="#1f2937" font-size="11" text-anchor="middle" dominant-baseline="middle" style="${textStyle}">${t("{0}人", bin.count)}</text>`);
      if (barWidth >= 44) {
        const percentage = bin.count / values.length * 100;
        elements.push(`<text x="${x + barWidth / 2}" y="${labelY + 12}" fill="#6b7280" font-size="9" text-anchor="middle" dominant-baseline="middle" style="${textStyle}">${percentage.toFixed(percentage >= 10 ? 0 : 1)}%</text>`);
      }
    }
  });

  if (model.normalCurve.length) {
    const path = model.normalCurve.map((point, index) => `${index ? "L" : "M"}${xScale(point.x).toFixed(2)} ${yScale(point.y).toFixed(2)}`).join(" ");
    elements.push(`<path data-chart-series="normal-reference" d="${path}" fill="none" stroke="#4b5563" stroke-width="2" stroke-dasharray="7 5" stroke-linecap="round" stroke-linejoin="round" />`);
  }

  if (model.curve.length) {
    const path = model.curve.map((point, index) => `${index ? "L" : "M"}${xScale(point.x).toFixed(2)} ${yScale(point.y).toFixed(2)}`).join(" ");
    elements.push(`<path data-chart-series="kde" d="${path}" fill="none" stroke="${theme.base}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />`);
  }

  const chartPercentiles = [...new Set([...(config.percentiles || []), 50])].sort((a, b) => a - b);
  const percentileGroups = chartPercentiles.map((percentile) => {
    const value = quantile(values, percentile);
    return { percentiles: [percentile], value, x: xScale(value) };
  }).reduce((groups, point) => {
    const previous = groups.at(-1);
    if (previous && Math.abs(previous.value - point.value) < 0.005) {
      previous.percentiles.push(...point.percentiles);
      previous.value = (previous.value + point.value) / 2;
      previous.x = (previous.x + point.x) / 2;
    } else {
      groups.push(point);
    }
    return groups;
  }, []);
  percentileGroups.forEach((group, index) => {
    const x = group.x;
    elements.push(`<line x1="${x}" y1="${plot.top}" x2="${x}" y2="${plot.bottom}" stroke="${theme.base}" stroke-width="1" stroke-dasharray="4 4" />`);
    const labels = group.percentiles.map((value) => value === 50 ? t("P50/中位数") : `P${value}`);
    elements.push(`<text x="${x}" y="${13 + (index % 2) * 14}" fill="${theme.base}" font-size="10" font-weight="600" text-anchor="middle" dominant-baseline="middle" style="${textStyle}">${labels.join("/")} ${formatStatistic(group.value, values)}</text>`);
  });

  for (let index = 0; index <= 4; index += 1) {
    const value = model.start + (model.end - model.start) * index / 4;
    elements.push(`<text x="${xScale(value)}" y="${plot.bottom + 18}" fill="#6b7280" font-size="11" text-anchor="middle" dominant-baseline="middle" style="${textStyle}">${value.toFixed(1)}</text>`);
  }
  elements.push(`<text x="12" y="${(plot.top + plot.bottom) / 2}" fill="#6b7280" font-size="11" text-anchor="middle" dominant-baseline="middle" transform="rotate(-90 12 ${(plot.top + plot.bottom) / 2})" style="${textStyle}">${t("人数")}</text>`);
  const axisLabel = field.unit ? `${field.label}（${field.unit}）` : field.label;
  elements.push(`<text x="${(plot.left + plot.right) / 2}" y="${height - 9}" fill="#6b7280" font-size="11" text-anchor="middle" dominant-baseline="middle" style="${textStyle}">${escapeHtml(axisLabel)}</text>`);

  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.dataset.binWidth = String(model.binWidth);
  svg.dataset.binMode = model.automatic ? "automatic" : "fixed";
  svg.innerHTML = `<title>${t("{0}分布图", escapeHtml(field.label))}</title>${elements.join("")}`;

  return { ...model, plot, width, height, xScale, unit: field.unit || "" };
}

function updateChartCursor(chart, clientX) {
  const model = chart._distributionModel;
  if (!model) return;
  const rect = chart.getBoundingClientRect();
  const chartX = (clientX - rect.left) * (model.width / rect.width);
  const localX = Math.max(model.plot.left, Math.min(model.plot.right, chartX));
  const value = model.start + ((localX - model.plot.left) / (model.plot.right - model.plot.left)) * (model.end - model.start);
  const percentile = model.values.filter((item) => item <= value).length / model.values.length * 100;
  const bin = model.bins.find((item, index) => value >= item.start && (value < item.end || index === model.bins.length - 1));
  const stage = chart.closest(".chart-stage");
  const cursor = stage.querySelector(".chart-cursor");
  const tooltip = stage.querySelector(".chart-tooltip");
  const left = localX / model.width * 100;
  cursor.style.left = `${left}%`;
  cursor.hidden = false;
  tooltip.style.left = `${Math.max(20, Math.min(80, left))}%`;
  tooltip.textContent = t("P{0} · {1}{2} · 本区间{3}人", percentile.toFixed(0), value.toFixed(2), model.unit ? ` ${model.unit}` : "", bin?.count || 0);
  tooltip.hidden = false;
}

function bindChartCursor(chart) {
  const update = (event) => {
    if (event.isPrimary === false) return;
    updateChartCursor(chart, event.clientX);
  };
  chart.addEventListener("pointerdown", update);
  chart.addEventListener("pointermove", update);
  chart.addEventListener("pointerleave", (event) => {
    if (event.pointerType !== "mouse") return;
    const stage = chart.closest(".chart-stage");
    stage.querySelector(".chart-cursor").hidden = true;
    stage.querySelector(".chart-tooltip").hidden = true;
  });
}

function initializeAnalysisCharts(configs, records = state.records) {
  const configurations = Array.isArray(configs) ? configs : [configs];
  const redrawers = [];
  app.querySelectorAll("[data-analysis-chart]").forEach((chart) => {
    const config = configurations[Number(chart.dataset.analysisModule || 0)];
    const item = config.fields[Number(chart.dataset.analysisChart)];
    const field = state.currentTemplate.fields.find((candidate) => candidate.id === item.id);
    const values = fieldDistribution(state.currentTemplate, records, item.id, config.aggregation);
    const theme = ANALYSIS_THEMES[item.theme] || ANALYSIS_THEMES.blue;
    const redraw = () => {
      if (!chart.isConnected || !values.length) return;
      chart._distributionModel = drawDistributionChart(chart, values, config, field, theme);
      const note = chart.closest(".analysis-chart-card")?.querySelector("[data-bin-width-note]");
      if (note) {
        const model = chart._distributionModel;
        note.textContent = t("{0}分箱：每格 {1} {2}", model.automatic ? t("自动") : t("固定"), model.binWidth.toLocaleString(language, { maximumFractionDigits: 4 }), field.unit || "");
      }
    };
    redrawers.push(redraw);
    bindChartCursor(chart);
    redraw();
  });
  state.analysisResizeObserver = new ResizeObserver(() => redrawers.forEach((redraw) => redraw()));
  app.querySelectorAll(".chart-stage").forEach((stage) => state.analysisResizeObserver.observe(stage));
}

const STATISTIC_LABELS = {
  count: t("样本数"),
  mean: t("平均数"),
  median: t("中位数"),
  mode: t("众数"),
  min: t("最小值"),
  max: t("最大值"),
  sd: t("标准差"),
  q1: "Q1",
  q3: "Q3"
};

function statisticValueHtml(key, stats, values, unit) {
  if (key === "count") return String(stats.count);
  if (key === "mode") {
    if (!stats.mode.length) return t("无明显众数");
    return `${stats.mode.map((value) => formatStatistic(value, values)).join(" / ")}${unit}`;
  }
  return `${formatStatistic(stats[key], values)}${stats[key] === null ? "" : unit}`;
}

function statisticGridHtml(keys, stats, values, field, className) {
  if (!keys.length) return "";
  const unit = field.unit ? ` ${escapeHtml(field.unit)}` : "";
  return `<div class="${className}">${keys.map((key) => `
    <div class="analysis-stat"><span>${STATISTIC_LABELS[key]}</span><strong>${statisticValueHtml(key, stats, values, unit)}</strong></div>`).join("")}</div>`;
}

function analysisStatisticsHtml(config, values, field) {
  const requested = config.statistics || DESCRIPTIVE_STATISTICS;
  const stats = descriptiveStatistics(values);
  const primaryKeys = ["count", "mean", "median", "mode"].filter((key) => requested.includes(key));
  const detailKeys = ["sd", "min", "max", "q1", "q3"].filter((key) => requested.includes(key));
  return `
    ${statisticGridHtml(primaryKeys, stats, values, field, "analysis-primary-stats")}
    ${detailKeys.length ? `<details class="analysis-more"><summary>${t("更多统计")}</summary>${statisticGridHtml(detailKeys, stats, values, field, "analysis-detail-stats")}</details>` : ""}`;
}

function imageRangeAnalysisCard(config, records = state.records) {
  const fields = config.fields.map((item) => ({
    item,
    field: state.currentTemplate.fields.find((candidate) => candidate.id === item.id)
  }));
  const scaleMaximum = Math.max(0, ...fields.map(({ field }) => records.filter((record) => imageRangeStrokes(record.answers?.[field.id]).length).length));
  const scaleTicks = scaleMaximum === 0 ? [0] : Array.from(new Set(Array.from({ length: Math.min(6, scaleMaximum + 1) }, (_, index) => Math.round(index * scaleMaximum / Math.min(5, scaleMaximum)))));
  return `
        <section class="analysis-chart-card heatmap-card">
          <label class="heatmap-picker-label">${t("查看图片")}
            <select data-heatmap-field>${fields.map(({ item, field }) => `<option value="${escapeHtml(field.id)}">${escapeHtml(item.label || field.label)}</option>`).join("")}</select>
          </label>
          <div class="heatmap-levels" data-heatmap-levels></div>
          <p class="heatmap-sample-count" data-heatmap-count></p>
          <div class="heatmap-image-wrap"><img data-heatmap-image alt="" /><canvas data-heatmap-overlay aria-hidden="true"></canvas></div>
          <div class="heatmap-scale" role="img" aria-label="${t("热力图色标，0至{0}人", scaleMaximum)}"><div class="heatmap-scale-bar" style="background: ${heatmapScaleGradient(scaleMaximum)}"></div><div class="heatmap-scale-ticks">${scaleTicks.map((count) => `<span>${count}</span>`).join("")}</div></div>
          <p class="heatmap-scale-note">${t("色标：同一区域的标注人数（0–{0} 人）", scaleMaximum)}</p>
        </section>
      `;
}

function initializeImageRangeAnalysis(config, mount, records = state.records) {
  const fields = config.fields.map((item) => ({
    item,
    field: state.currentTemplate.fields.find((candidate) => candidate.id === item.id)
  }));
  const scaleMaximum = Math.max(0, ...fields.map(({ field }) => records.filter((record) => imageRangeStrokes(record.answers?.[field.id]).length).length));
  const picker = mount.querySelector("[data-heatmap-field]");
  const levels = mount.querySelector("[data-heatmap-levels]");
  const count = mount.querySelector("[data-heatmap-count]");
  const image = mount.querySelector("[data-heatmap-image]");
  const overlay = mount.querySelector("[data-heatmap-overlay]");
  let activeLevel = 1;
  const draw = () => {
    if (!overlay.isConnected) return;
    const { field } = fields.find(({ field: candidate }) => candidate.id === picker.value);
    image.src = field.image.src;
    image.alt = field.image.alt || field.label;
    levels.innerHTML = field.levels.length > 1 ? field.levels.map((level) => `<button type="button" data-heatmap-level="${level.id}" aria-pressed="${level.id === activeLevel}">${escapeHtml(level.label)}</button>`).join("") : "";
    const result = countImageRangeParticipants(field, records, activeLevel);
    count.textContent = t("这张图有 {0} 份已标注样本；其中 {1} 份标注了{2}。最高重合 {3} 人。", result.participantCount, result.levelCount, field.levels[activeLevel - 1].label, result.maxCount);
    paintHeatmap(overlay, result, scaleMaximum);
  };
  picker.addEventListener("change", () => { activeLevel = 1; draw(); });
  levels.addEventListener("click", (event) => {
    const button = event.target.closest("[data-heatmap-level]");
    if (!button) return;
    activeLevel = Number(button.dataset.heatmapLevel);
    draw();
  });
  requestAnimationFrame(draw);
}

function renderImageRangeAnalysis(config) {
  app.innerHTML = `
    <section class="screen analysis-screen">
      ${pageHeader(t("简易分析"))}
      <div class="page-content analysis-content">
        <p class="analysis-help">${t("每位参与者在同一位置最多计 1 人；颜色边缘仅为显示柔化，人数累计不被改变。")}</p>
        ${imageRangeAnalysisCard(config)}
      </div>
    </section>`;
  initializeImageRangeAnalysis(config, app);
}

function distributionAnalysisCards(config, moduleIndex = 0, records = state.records) {
  const charts = config.fields.map((item, index) => {
    const field = state.currentTemplate.fields.find((candidate) => candidate.id === item.id);
    const values = fieldDistribution(state.currentTemplate, records, item.id, config.aggregation);
    const themeName = ANALYSIS_THEMES[item.theme] ? item.theme : "blue";
    const theme = ANALYSIS_THEMES[themeName];
    if (!field || !values.length) {
      return `<section class="analysis-chart-card"><h2>${escapeHtml(item.label || field?.label || item.id)}</h2><div class="analysis-empty">${t("还没有可用于分析的数据")}</div></section>`;
    }
    const percentileText = (config.percentiles || []).map((percentile) => `P${percentile} ${formatStatistic(quantile(values, percentile), values)} ${field.unit || ""}`.trim()).join(" · ");
    const aggregationText = field.type === "repeatedNumber"
      ? t("每名参与者先取有效重复测量的平均值，再只计入一次")
      : t("每份记录中的有效数值计为一个样本");
    return `
      <section class="analysis-chart-card" data-chart-theme="${themeName}" style="--chart-color:${theme.base};--chart-fill:${theme.fill}">
        <div class="analysis-chart-heading"><h2>${escapeHtml(item.label || field.label)}</h2><p>${t("{0}；柱形为实际人数{1}。", aggregationText, values.length > 1 ? t("，曲线用于观察分布形状") : t("；记录较少时暂不绘制分布曲线"))}<span data-bin-width-note></span></p></div>
        ${analysisStatisticsHtml(config, values, field)}
        <div class="chart-legend"><span class="legend-bar">${t("实际人数")}</span>${values.length > 1 ? `<span class="legend-line">${t("KDE 分布曲线")}</span><span class="legend-normal">${t("正态分布参考")}</span>` : ""}</div>
        <div class="chart-stage">
          <svg xmlns="http://www.w3.org/2000/svg" data-analysis-module="${moduleIndex}" data-analysis-chart="${index}" role="img" aria-label="${t("{0}，样本数{1}{2}，含人数直方图{3}", escapeHtml(item.label || field.label), values.length, percentileText ? `，${escapeHtml(percentileText)}` : "", values.length > 1 ? t("、KDE和正态分布参考") : "")}" preserveAspectRatio="none"></svg>
          <span class="chart-cursor" hidden></span><span class="chart-tooltip" hidden></span>
        </div>
        ${percentileText ? `<p class="percentile-summary">${escapeHtml(percentileText)}</p>` : ""}
      </section>`;
  }).join("");
  return charts;
}

function categoricalAnalysisCards(config, records = state.records) {
  return config.fields.map((item) => {
    const field = state.currentTemplate.fields.find((candidate) => candidate.id === item.id);
    const result = categoricalFrequencies(field, records);
    const rows = result.options.map((option) => {
      const ratio = Number(option.percentage.toFixed(1));
      return `
        <div class="frequency-row">
          <div class="frequency-label"><span>${escapeHtml(option.label)}</span><strong>${t("{0} 人 · {1}%", option.count, ratio)}</strong></div>
          <div class="frequency-track" role="img" aria-label="${t("{0}，{1}人，占有效答题人数{2}%", escapeHtml(option.label), option.count, ratio)}">
            <span class="frequency-fill" style="width:${ratio}%"></span>
          </div>
        </div>`;
    }).join("");
    const note = result.multiple
      ? t("多选题：每个选项按选择它的参与者计数，因此比例相加可能超过 100%。")
      : t("比例以这道题的有效作答人数为分母。");
    return `
      <section class="analysis-chart-card">
        <div class="analysis-chart-heading"><h2>${escapeHtml(item.label || field.label)}</h2>
          <p>${t("有效作答 {0} 人。 {1}", result.respondentCount, note)}</p></div>
        ${result.respondentCount ? `<div class="frequency-results">${rows}</div>` : `<div class="analysis-empty">${t("还没有可用于分析的数据")}</div>`}
      </section>`;
  }).join("");
}

function imageAngleAnalysisCards(config, records = state.records) {
  const items = config.fields.map((item) => {
    const field = state.currentTemplate.fields.find((candidate) => candidate.id === item.id);
    return { item, field, result: angleDistribution(field, records, config.binWidth) };
  });
  const maximum = Math.max(0, ...items.map(({ result }) => result.maximum));
  return items.map(({ item, field, result }) => imageAngleAnalysisHtml(field, result, maximum, item.label || field.label)).join("");
}

function pairedTTestCard(config, records = state.records) {
  const fields = config.fields.map(({ id }) => state.currentTemplate.fields.find((field) => field.id === id));
  const [a, b] = fields;
  const [labelA, labelB] = config.fields.map((item, index) => escapeHtml(item.label || fields[index].label));
  const result = pairedTTest(a, b, records);
  const unit = a.type === "rating" ? t(" 分") : a.unit ? ` ${escapeHtml(a.unit)}` : "";
  const format = (value) => {
    if (!Number.isFinite(value)) return "—";
    if (value !== 0 && Math.abs(value) < 0.01) return value.toPrecision(3);
    return Number(value.toFixed(2)).toString();
  };
  const stat = (label, value) => `<div class="analysis-stat"><span>${label}</span><strong>${value}</strong></div>`;
  let interpretation;
  let inference = "";
  if (result.status === "ok") {
    const significant = result.p < 0.05;
    const roundedP = Number(result.p.toPrecision(4));
    const p = result.p < 0.0001 ? "< 0.0001" : significant && roundedP >= 0.05 ? "< 0.05" : `= ${roundedP}`;
    inference = stat(t("95% 置信区间"), `${result.interval.map(format).join(" ～ ")}${unit}`)
      + stat(t("双侧 p 值"), escapeHtml(p));
    interpretation = significant ? t("达到统计显著性（α = 0.05）") : t("差异证据不足（α = 0.05）");
  } else {
    interpretation = {
      insufficient: t("有效配对少于 2 组，无法计算检验。"),
      constant: t("配对差值没有可估计的变异，无法计算检验。"),
      unavailable: t("当前数据无法稳定计算检验。")
    }[result.status];
  }
  const difference = result.mean === null ? "—" : `${format(result.mean)}${unit}`;
  return `<section class="analysis-chart-card" data-paired-t-test>
    <h3>${labelB} − ${labelA}</h3>
    <div class="analysis-primary-stats">${stat(t("平均差（B−A）"), difference)}${stat(t("有效配对数"), result.count)}${inference}</div>
    <p class="analysis-help" style="margin-top: 10px">${interpretation}${result.excluded ? t(" · 排除 {0} 份不完整或无效记录", result.excluded) : ""}</p>
  </section>`;
}

function timedTaskSummaryCards(config, records = state.records) {
  return config.fields.map((item) => {
    const field = state.currentTemplate.fields.find((candidate) => candidate.id === item.id);
    const answers = records.map((record) => record.answers?.[field.id]);
    const valid = answers.filter((answer) => !answer?.interrupted && timedTaskDuration(answer) !== null && timedTaskResultLabel(answer));
    const times = valid.filter((answer) => answer.result === "success").map((answer) => answer.durationMs).sort((a, b) => a - b);
    const rate = valid.length ? `${Number((times.length / valid.length * 100).toFixed(1))}%` : "—";
    const median = times.length ? t("{0} 秒", Number((quantile(times, 50) / 1000).toFixed(2))) : "—";
    const title = item.label || [field.stage, field.label].filter(Boolean).join(" · ");
    return `<section class="analysis-chart-card" data-task-summary>
      <h3>${questionLabelHtml({ label: title, variant: field.variant })}</h3>
      <div class="analysis-primary-stats">
        <div class="analysis-stat"><span>${t("成功率")}</span><strong>${rate}</strong></div>
        <div class="analysis-stat"><span>${t("成功用时中位数")}</span><strong>${median}</strong></div>
      </div>
      <p class="analysis-help">${t("成功 {0} / 有效任务记录 {1}{2}", times.length, valid.length, valid.length < answers.length ? t(" · 缺失或不完整 {0} 条", answers.length - valid.length) : "")}</p>
    </section>`;
  }).join("");
}

function scoreSummaryCard(config, records = state.records) {
  const format = (value) => Number.isFinite(value) ? String(Number(value.toFixed(2))) : "—";
  const rows = config.fields.map((item) => {
    const field = state.currentTemplate.fields.find(({ id }) => id === item.id);
    const { count, mean, median } = scoreSummary(field, records);
    return `<tr>
      <th scope="row">${questionLabelHtml({ label: item.label || field.label, variant: field.variant })}</th>
      <td>${format(mean)}</td><td>${format(median)}</td><td>${count}</td>
    </tr>`;
  }).join("");
  return `<section class="analysis-chart-card" data-score-summary>
    <table class="score-summary-table" aria-label="${t("评分汇总")}">
      <thead><tr><th scope="col">${t("项目")}</th><th scope="col">${t("平均分")}</th><th scope="col">${t("中位数")}</th><th scope="col">${t("有效人数")}</th></tr></thead>
      <tbody>${rows}</tbody>
    </table>
    <p class="analysis-help">${t("每项按有效分数单独计算，空白、无法判断和无效分数不计入。")}</p>
  </section>`;
}

function renderCombinedAnalysis(configs, records = state.records, sampleControls = "") {
  const help = configs.some((config) => config.type === "pairedTTest")
    ? t("结果基于当前有效样本。配对检验使用同一份记录内的两次作答。")
    : t("以下展示当前已采集样本的描述性结果，不代表研究结论。不同题目按照各自的有效样本数统计。");
  const contents = configs.map((config, index) => {
    const title = config.type === "imageRangeHeatmap" ? t("图片区域热力图")
      : config.type === "categoricalFrequency" ? t("评分与选项分布")
      : config.type === "angleDistribution" ? t("角度分布")
      : config.type === "pairedTTest" ? t("配对 t 检验")
      : config.type === "timedTaskSummary" ? t("计时任务汇总")
      : config.type === "scoreSummary" ? t("评分汇总")
      : t("数值统计与分布");
    const cards = config.type === "imageRangeHeatmap" ? imageRangeAnalysisCard(config, records)
      : config.type === "categoricalFrequency" ? categoricalAnalysisCards(config, records)
      : config.type === "angleDistribution" ? imageAngleAnalysisCards(config, records)
      : config.type === "pairedTTest" ? pairedTTestCard(config, records)
      : config.type === "timedTaskSummary" ? timedTaskSummaryCards(config, records)
      : config.type === "scoreSummary" ? scoreSummaryCard(config, records)
      : distributionAnalysisCards(config, index, records);
    return `
      <section class="analysis-module" data-analysis-module-section="${index}">
        <h2 class="analysis-module-title">${title}</h2>
        ${cards}
      </section>`;
  }).join("");
  app.innerHTML = `
    <section class="screen analysis-screen">
      ${pageHeader(t("简易分析"))}
      <div class="page-content analysis-content">
        ${sampleControls}
        <p class="analysis-help">${help}</p>
        ${contents}
      </div>
    </section>`;
  configs.forEach((config, index) => {
    if (config.type === "imageRangeHeatmap") {
      initializeImageRangeAnalysis(config, app.querySelector(`[data-analysis-module-section="${index}"]`), records);
    }
  });
  bindAngleAnalysis(app);
  if (configs.some((config) => ["distribution", "descriptiveDistribution"].includes(config.type))) {
    const content = app.querySelector(".analysis-content");
    requestAnimationFrame(() => {
      if (content.isConnected) initializeAnalysisCharts(configs, records);
    });
  }
}

function renderSampleGroupAnalysis(configs, field) {
  const groups = field.options.map(({ id, label }) => ({ id, label, records: [] }));
  const byId = new Map(groups.map((group) => [group.id, group]));
  const unassigned = { label: t("未分组"), records: [] };
  for (const record of state.records) {
    const group = byId.get(record.answers?.[field.id]?.value) || unassigned;
    group.records.push(record);
  }
  if (unassigned.records.length) groups.push(unassigned);
  const firstAvailable = Math.max(0, groups.findIndex(({ records }) => records.length));
  const index = groups[state.analysisSampleIndex] && state.analysisSampleIndex !== null
    ? state.analysisSampleIndex
    : firstAvailable;
  const group = groups[index];
  const controls = `
    <label class="analysis-sample-picker">${t("查看样品")}
      <select data-analysis-sample>${groups.map(({ label, records }, groupIndex) =>
        `<option value="${groupIndex}" ${groupIndex === index ? "selected" : ""}>${t("{0}（{1} 份）", escapeHtml(label), records.length)}</option>`).join("")}</select>
    </label>`;
  renderCombinedAnalysis(configs, group.records, controls);
}

function renderAnalysis() {
  const configs = analysisConfigs(state.currentTemplate);
  if (!configs.length) {
    state.view = "home";
    renderHome();
    showToast(t("当前问卷没有配置简易分析"));
    return;
  }
  const groupField = state.currentTemplate.fields.find(({ id }) => id === state.currentTemplate.sampleGroupField);
  if (groupField) {
    renderSampleGroupAnalysis(configs, groupField);
    return;
  }
  if (configs.length > 1 || ["categoricalFrequency", "angleDistribution", "pairedTTest", "timedTaskSummary", "scoreSummary"].includes(configs[0].type)) {
    renderCombinedAnalysis(configs);
    return;
  }
  const config = configs[0];
  if (config.type === "imageRangeHeatmap") {
    renderImageRangeAnalysis(config);
    return;
  }
  const charts = distributionAnalysisCards(config);
  app.innerHTML = `
    <section class="screen analysis-screen">
      ${pageHeader(t("简易分析"))}
      <div class="page-content analysis-content">
        <p class="analysis-help">${t("在图表上左右移动可查看对应数值、P值和区间人数；中位数以竖向虚线标出。页面上下滚动仍由系统处理，横屏时图表会自动放大。")}</p>
        ${charts}
      </div>
    </section>`;
  requestAnimationFrame(() => initializeAnalysisCharts(config));
}

function renderRepeatedNumberField(field, answer) {
  const values = Array.from({ length: field.repeatCount }, (_, index) => Array.isArray(answer) ? answer[index] ?? "" : "");
  return `
    <div class="repeated-number-field">
      ${values.map((value, index) => `
        <label class="repeated-input-row">
          <span class="repeated-input-label">${t("第{0}次{1}", index + 1, field.required && index < minimumEntries(field) ? "" : t("（选填）"))}</span>
          <span class="input-with-unit">
            <input class="number-input" data-repeat-input="${index}" type="text" inputmode="${field.integer ? "numeric" : "decimal"}" autocomplete="off" value="${escapeHtml(value)}" placeholder="${escapeHtml(field.placeholder || "")}" />
            ${field.unit ? `<span class="unit-label">${escapeHtml(field.unit)}</span>` : ""}
          </span>
        </label>`).join("")}
      <div class="repeated-summary" data-repeated-summary ${validRepeatedValues(values).length ? "" : "hidden"}>${repeatedSummaryHtml(field, values)}</div>
    </div>`;
}

function renderSingleChoice(field, answer, fieldIndex = state.formIndex) {
  const current = answer && typeof answer === "object" ? answer : { value: "", otherText: "" };
  return `<div class="choice-list">${field.options.map((option) => {
    const selected = current.value === option.id;
    return `
      <button class="choice-button ${selected ? "selected" : ""}" type="button" data-action="select-single" data-field-index="${fieldIndex}" data-option="${escapeHtml(option.id)}">${escapeHtml(option.label)}</button>
      ${selected && option.textInput ? `<input class="other-input" data-other-input type="text" inputmode="text" autocomplete="off" value="${escapeHtml(current.otherText || "")}" placeholder="${escapeHtml(option.textInput.placeholder || "")}" aria-label="${escapeHtml(option.textInput.label || t("其他说明"))}" />` : ""}`;
  }).join("")}</div>`;
}

function renderMultiChoice(field, answer, fieldIndex = state.formIndex) {
  const current = answer && typeof answer === "object" ? answer : { values: [], otherTextById: {} };
  const selectedValues = Array.isArray(current.values) ? current.values : [];
  return `<div class="choice-list ${field.image?.src ? "choice-grid" : ""}">${field.options.map((option) => {
    const selected = selectedValues.includes(option.id);
    return `
      <button class="choice-button multi ${option.exclusive ? "choice-exclusive" : ""} ${selected ? "selected" : ""}" type="button" data-action="toggle-multi" data-field-index="${fieldIndex}" data-option="${escapeHtml(option.id)}">${escapeHtml(option.label)}</button>
      ${selected && option.textInput ? `<input class="other-input" data-other-input data-option="${escapeHtml(option.id)}" type="text" inputmode="text" autocomplete="off" value="${escapeHtml(current.otherTextById?.[option.id] || "")}" placeholder="${escapeHtml(option.textInput.placeholder || "")}" />` : ""}`;
  }).join("")}</div>`;
}

function renderRating(field, answer, fieldIndex = state.formIndex) {
  const values = [];
  for (let value = field.min; value <= field.max; value += 1) values.push(value);
  return `
    <div class="rating-grid">
      ${values.map((value) => `<button class="rating-button ${answer === value ? "selected" : ""}" type="button" data-action="select-rating" data-field-index="${fieldIndex}" data-value="${value}"><strong>${value}</strong></button>`).join("")}
    </div>
    ${field.unknownOption ? `<button class="choice-button unknown-button ${answer === field.unknownOption.id ? "selected" : ""}" type="button" data-action="select-rating" data-unknown-rating data-field-index="${fieldIndex}" data-value="${escapeHtml(field.unknownOption.id)}">${escapeHtml(field.unknownOption.label)}</button>` : ""}`;
}

function questionDescriptionHtml(field, answer) {
  const lines = [field.description];
  if (field.type === "rating") {
    const anchors = [];
    for (let value = field.min; value <= field.max; value += 1) {
      const label = field.labels?.[value]?.short;
      if (label) anchors.push(t("{0} 分表示{1}", value, label));
    }
    if (anchors.length) lines.push(`${anchors.join("，")}。`);
    if (typeof answer === "number") lines.push(field.labels?.[answer]?.help);
  }
  const description = lines.filter(Boolean).map(escapeHtml).join("<br />");
  return description ? `<p class="question-description">${description}</p>` : "";
}

function formImageSource(field) {
  const src = field.image?.src;
  return state.previewImages?.[src] ?? src;
}

function renderFieldControl(field, answer, fieldIndex = state.formIndex) {
  switch (field.type) {
    case "shortText": return renderTextField(field, answer, false, fieldIndex);
    case "longText": return renderTextField(field, answer, true, fieldIndex);
    case "number": return renderNumberField(field, answer);
    case "repeatedNumber": return renderRepeatedNumberField(field, answer);
    case "singleChoice": return renderSingleChoice(field, answer, fieldIndex);
    case "multiChoice": return renderMultiChoice(field, answer, fieldIndex);
    case "rating": return renderRating(field, answer, fieldIndex);
    case "imageRange": return renderImageRange(field, answer, fieldIndex);
    case "imageAngle": return imageAngleControlHtml(field, answer, formImageSource(field));
    case "section": return `<div class="card">${escapeHtml(field.description || "")}</div>`;
    default: return "";
  }
}

function addTimedTaskInstructions(pages) {
  const firstTask = pages.findIndex(({ items }) => items[0].field.type === "timedTask");
  const precedingItems = pages[firstTask - 1]?.items;
  const precedingField = precedingItems?.[0].field;
  const hasInstructions = precedingItems?.length === 1 && precedingField.type === "section"
    && precedingField.id === TIMED_TASK_INSTRUCTIONS_ID;
  if (firstTask >= 0 && !hasInstructions) {
    pages.splice(firstTask, 0, {
      items: [{
        fieldIndex: TIMED_TASK_INSTRUCTIONS_INDEX,
        field: { type: "section", label: TIMED_TASK_INSTRUCTIONS }
      }]
    });
  }
  return pages;
}

function formPages(fields, order = null) {
  const pages = groupQuestionnairePages(fields);
  if (!order) return addTimedTaskInstructions(pages);
  const orderedPages = [];
  for (let start = 0; start < pages.length;) {
    const first = pages[start].items[0].field;
    if (!comparisonPageVariant(pages[start])) {
      orderedPages.push(pages[start++]);
      continue;
    }
    let end = start + 1;
    while (end < pages.length) {
      const next = pages[end].items[0].field;
      if (!comparisonPageVariant(pages[end]) || next.comparisonBlock !== first.comparisonBlock) break;
      end += 1;
    }
    const block = pages.slice(start, end);
    for (const variant of order) {
      orderedPages.push(...block.filter((page) => comparisonPageVariant(page) === variant));
    }
    start = end;
  }
  let questionNumber = 0;
  for (const page of orderedPages) {
    for (const item of page.items) {
      if (item.field.type !== "section") item.questionNumber = ++questionNumber;
    }
  }
  return addTimedTaskInstructions(orderedPages);
}

function currentFormPage(fields = state.currentTemplate?.fields || [], fieldIndex = state.formIndex) {
  const order = state.currentTemplate?.comparisonOrder === "alternate"
    ? (state.draft?.comparisonOrder === "BA" ? "BA" : "AB")
    : null;
  const pages = formPages(fields, order);
  const pageIndex = Math.max(0, pages.findIndex((page) => page.items.some((item) => item.fieldIndex === fieldIndex)));
  return { pages, pageIndex, page: pages[pageIndex] };
}

function renderImageRange(field, answer, fieldIndex) {
  const width = field.image.width;
  const height = field.image.height;
  // Tighten the two bundled side views without changing the image coordinates
  // used for strokes, export, and restored annotations.
  const closeFrame = ["./assets/ear-side.png", "./assets/ear-side-section.png"].includes(field.image.src);
  const viewBox = closeFrame
    ? `${width * 0.14} ${height * 0.07} ${width * 0.73} ${height * 0.78}`
    : `0 0 ${width} ${height}`;
  const brushMin = Math.min(0.01, field.brushSize);
  const brushMax = Math.max(0.06, field.brushSize);
  const preferredBrush = Number(state.imageRangeBrushSize);
  const brushSize = Number.isFinite(preferredBrush) && preferredBrush > 0
    ? Math.max(brushMin, Math.min(brushMax, preferredBrush)) : field.brushSize;
  const strokes = imageRangeStrokes(answer);
  const masks = field.levels.map((level) => {
    const levelPaths = strokes.filter((stroke) => stroke.level === level.id).map((stroke) =>
      `<path d="${strokePath(stroke, width, height)}" fill="none" stroke="white" stroke-width="${stroke.brushSize * width}" stroke-linecap="round" stroke-linejoin="round" />`).join("");
    const higherLevelCutout = level.id === 1 ? strokes.filter((stroke) => stroke.level === 2).map((stroke) =>
      `<path d="${strokePath(stroke, width, height)}" fill="none" stroke="black" stroke-width="${stroke.brushSize * width}" stroke-linecap="round" stroke-linejoin="round" />`).join("") : "";
    const paths = levelPaths + higherLevelCutout;
    return `<mask id="annotation-mask-${fieldIndex}-${level.id}" maskUnits="userSpaceOnUse" x="0" y="0" width="${width}" height="${height}">${paths}</mask>`;
  }).join("");
  const overlays = field.levels.map((level, index) => `<rect width="${width}" height="${height}" fill="${index ? "#d34b50" : "#188d9d"}" opacity="0.48" mask="url(#annotation-mask-${fieldIndex}-${level.id})" pointer-events="none" />`).join("");
  return `<div class="annotation-workspace" data-annotation-index="${fieldIndex}">
    <svg class="annotation-canvas" viewBox="${viewBox}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${t("{0}；在图上滑动可涂画范围", escapeHtml(field.image.alt || field.label))}">
      <image href="${escapeHtml(formImageSource(field))}" width="${width}" height="${height}" />
      <defs>${masks}</defs>${overlays}
      <rect class="annotation-hit-area" width="${width}" height="${height}" fill="transparent" />
    </svg>
    <div class="annotation-tools">
      ${field.levels.length === 2 ? `<div class="annotation-segment" data-active-level="1" role="group" aria-label="${t("疼痛等级")}">${field.levels.map((level) => `<button type="button" data-annotation-level="${level.id}" aria-pressed="${level.id === 1}">${escapeHtml(level.label)}</button>`).join("")}</div>` : `<span class="annotation-level-name">${escapeHtml(field.levels[0].label)}</span>`}
      <label class="annotation-brush">${t("画笔")} <input type="range" data-annotation-brush min="${brushMin}" max="${brushMax}" step="any" value="${brushSize}" aria-label="${t("画笔大小")}" /><span data-annotation-brush-value></span></label>
      <div class="annotation-edit-tools"><button type="button" data-annotation-undo>${t("撤销上一笔")}</button><button type="button" data-annotation-clear>${t("清除所有标记")}</button></div>
    </div>
  </div>`;
}

function bindImageRange(field, fieldIndex) {
  const workspace = app.querySelector(`[data-annotation-index="${fieldIndex}"]`);
  if (!workspace) return;
  const svg = workspace.querySelector(".annotation-canvas");
  const hit = workspace.querySelector(".annotation-hit-area");
  const answer = state.draft.answers[field.id] && Array.isArray(state.draft.answers[field.id].strokes)
    ? state.draft.answers[field.id] : blankImageRangeAnswer();
  state.draft.answers[field.id] = answer;
  let level = 1;
  let active = null;
  const brushInput = workspace.querySelector("[data-annotation-brush]");
  const brushValue = workspace.querySelector("[data-annotation-brush-value]");
  const updateBrushLabel = () => {
    brushValue.textContent = `${(Number(brushInput.value) * 100).toFixed(1)}%`;
    const range = Number(brushInput.max) - Number(brushInput.min);
    const progress = range ? (Number(brushInput.value) - Number(brushInput.min)) / range : 0;
    brushInput.style.setProperty("--brush-progress", `${Math.max(0, Math.min(100, progress * 100))}%`);
  };
  brushInput.addEventListener("input", () => {
    state.imageRangeBrushSize = Number(brushInput.value);
    updateBrushLabel();
  });
  brushInput.addEventListener("change", () => {
    if (state.draft.mode !== "preview") setSetting(IMAGE_RANGE_BRUSH_SETTING, state.imageRangeBrushSize).catch(console.error);
  });
  updateBrushLabel();
  const updateMasks = () => field.levels.forEach((item) => {
    const mask = svg.querySelector(`#annotation-mask-${fieldIndex}-${item.id}`);
    const maskStrokes = [
      ...answer.strokes.filter((stroke) => stroke.level === item.id).map((stroke) => [stroke, "white"]),
      ...(item.id === 1 ? answer.strokes.filter((stroke) => stroke.level === 2).map((stroke) => [stroke, "black"]) : [])
    ];
    mask.replaceChildren(...maskStrokes.map(([stroke, color]) => {
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
      path.setAttribute("d", strokePath(stroke, field.image.width, field.image.height));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", color);
      path.setAttribute("stroke-width", String(stroke.brushSize * field.image.width));
      path.setAttribute("stroke-linecap", "round");
      path.setAttribute("stroke-linejoin", "round");
      return path;
    }));
  });
  const chooseLevel = (selected) => {
    level = selected;
    if (segment) segment.dataset.activeLevel = String(level);
    workspace.querySelectorAll("[data-annotation-level]").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.annotationLevel) === level)));
  };
  workspace.querySelectorAll("[data-annotation-level]").forEach((button) => button.addEventListener("click", () => chooseLevel(Number(button.dataset.annotationLevel))));
  const segment = workspace.querySelector(".annotation-segment");
  segment?.addEventListener("pointerdown", (event) => segment.setPointerCapture(event.pointerId));
  segment?.addEventListener("pointerup", (event) => {
    const rect = segment.getBoundingClientRect();
    chooseLevel(event.clientX < rect.left + rect.width / 2 ? 1 : 2);
  });
  hit.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    event.preventDefault();
    const point = pointOnImage(svg, event, field.image.width, field.image.height);
    if (!point) return;
    const stroke = { id: crypto.randomUUID(), annotationType: field.annotationType, level, brushSize: Number(brushInput.value), points: [point] };
    answer.strokes.push(stroke);
    hit.setPointerCapture(event.pointerId);
    updateMasks();
    const ownMask = svg.querySelector(`#annotation-mask-${fieldIndex}-${level}`);
    const livePaths = [Array.from(ownMask.querySelectorAll("path[stroke='white']")).at(-1)];
    if (level === 2) livePaths.push(Array.from(svg.querySelector(`#annotation-mask-${fieldIndex}-1`).querySelectorAll("path[stroke='black']")).at(-1));
    active = { pointerId: event.pointerId, stroke, livePaths };
  });
  hit.addEventListener("pointermove", (event) => {
    if (!active || event.pointerId !== active.pointerId) return;
    event.preventDefault();
    const point = pointOnImage(svg, event, field.image.width, field.image.height);
    if (point && appendStrokePoint(active.stroke, point)) {
      const path = strokePath(active.stroke, field.image.width, field.image.height);
      active.livePaths.forEach((element) => element?.setAttribute("d", path));
    }
  });
  const endStroke = (event) => {
    if (!active || event.pointerId !== active.pointerId) return;
    active.stroke.points = simplifyStrokePoints(active.stroke.points, field.image.width, field.image.height);
    active = null;
    if (hit.hasPointerCapture(event.pointerId)) hit.releasePointerCapture(event.pointerId);
    updateMasks();
    persistDraft().catch(reportDraftError);
  };
  hit.addEventListener("pointerup", endStroke);
  hit.addEventListener("pointercancel", endStroke);
  workspace.querySelector("[data-annotation-undo]").addEventListener("click", () => { answer.strokes.pop(); updateMasks(); persistDraft().catch(reportDraftError); });
  workspace.querySelector("[data-annotation-clear]").addEventListener("click", async () => {
    if (!answer.strokes.length) return;
    const confirmed = await showConfirm({ title: t("清除本页标记？"), message: t("这张图片的所有标记（包括两个疼痛等级）都会清除，其他图片不受影响。"), confirmLabel: t("全部清除") });
    if (!confirmed) return;
    answer.strokes = [];
    updateMasks();
    persistDraft().catch(reportDraftError);
  });
}

function requirementChipHtml(required) {
  return `<span class="requirement-chip${required ? " is-required" : ""}">${required ? t("必填") : t("选填")}</span>`;
}

function renderTimedTask(field, fieldIndex, questionNumber) {
  return `<section class="form-page-question timed-task" data-question-index="${fieldIndex}" aria-labelledby="task-title-${fieldIndex}">
    <div class="question-meta">
      <span class="question-number">Q${escapeHtml(questionNumber)}.</span>
      ${requirementChipHtml(field.required)}
    </div>
    <section aria-label="${t("任务")}">
      <div class="timed-task-caption">
        <span class="timed-task-label">${t("任务")}</span>
        ${field.stage ? `<span class="timed-task-stage" data-task-stage="${escapeHtml(field.stage.trim())}">${escapeHtml(field.stage)}</span>` : ""}
      </div>
      <div class="timed-task-card">
        <h2 class="question-title" id="task-title-${fieldIndex}">${questionLabelHtml(field)}</h2>
        ${field.description ? `<p class="timed-task-description">${escapeHtml(field.description)}</p>` : ""}
        ${field.image?.src ? `<img class="question-image" src="${escapeHtml(formImageSource(field))}" alt="${escapeHtml(field.image.alt || field.label)}" />` : ""}
      </div>
    </section>
    <section aria-label="${t("计时器")}">
      <div class="timed-task-timer-heading">
        <span>${t("计时器")}</span>
        <span class="timed-task-status" role="status" data-task-status hidden></span>
      </div>
      <div class="timed-task-card">
        <div class="timed-task-clock" role="timer" aria-label="${t("任务用时")}" data-task-clock>00:00<small>.00</small></div>
        <div class="timed-task-buttons">
          <button class="primary-button" type="button" data-task-toggle>${t("启动")}</button>
          <button class="secondary-button" type="button" data-task-reset>${t("复位")}</button>
        </div>
      </div>
    </section>
    <fieldset class="timed-task-results">
      <legend>${t("操作结果")}</legend>
      <div class="timed-task-buttons">
        <label><input type="radio" name="task-result-${fieldIndex}" value="success" data-task-result />${t("成功")}</label>
        <label><input type="radio" name="task-result-${fieldIndex}" value="failure" data-task-result />${t("失败")}</label>
      </div>
    </fieldset>
    <div class="timed-task-notes">
      <label for="task-notes-${fieldIndex}">${t("特殊记录{0}", requirementChipHtml(false))}</label>
      ${field.eventLabels?.length ? `<div class="timed-task-events">${field.eventLabels.map((label) => `<button class="secondary-button" type="button" data-task-event="${escapeHtml(label.trim())}"><span aria-hidden="true"></span>${escapeHtml(label.trim())}</button>`).join("")}</div>` : ""}
      <textarea class="textarea-input" id="task-notes-${fieldIndex}" data-task-notes placeholder="${t("记录操作中的特殊行为…")}"></textarea>
    </div>
    <div class="validation-message" data-validation-for="${fieldIndex}"></div>
  </section>`;
}

function renderFormQuestion({ field, fieldIndex, questionNumber = field.questionNumber || fieldIndex + 1 }) {
  if (field.type === "timedTask") return renderTimedTask(field, fieldIndex, questionNumber);
  if (field.type === "section") {
    return `<section class="form-page-section" data-question-index="${fieldIndex}"><h2 class="question-title">${questionLabelHtml(field)}</h2>${questionDescriptionHtml(field)}</section>`;
  }
  const answer = getFieldAnswer(field);
  return `<section class="form-page-question" data-question-index="${fieldIndex}">
    <div class="question-meta"><span class="question-number">Q${questionNumber}.</span>${requirementChipHtml(field.required)}</div>
    <h2 class="question-title">${questionLabelHtml(field)}</h2>
    ${questionDescriptionHtml(field, answer)}
    ${field.image?.src && !["imageRange", "imageAngle"].includes(field.type) ? `<img class="question-image" src="${escapeHtml(formImageSource(field))}" alt="${escapeHtml(field.image.alt || field.label)}" />` : ""}
    ${renderFieldControl(field, answer, fieldIndex)}
    <div class="validation-message" data-validation-for="${fieldIndex}"></div>
  </section>`;
}

function renderForm() {
  if (!state.currentTemplate || !state.draft) {
    state.view = "home";
    renderHome();
    return;
  }

  const fields = state.currentTemplate.fields;
  if (state.formIndex !== TIMED_TASK_INSTRUCTIONS_INDEX) {
    state.formIndex = Math.max(0, Math.min(state.formIndex, fields.length - 1));
  }
  const { pages, pageIndex, page } = currentFormPage(fields);
  state.formIndex = page.items[0].fieldIndex;
  const progress = ((pageIndex + 1) / pages.length) * 100;
  const isLast = pageIndex === pages.length - 1;
  const isPreview = state.draft.mode === "preview";
  const isEdit = state.draft.mode === "edit";
  const previousLabel = isPreview ? t("上一页") : t("上一题");
  const nextLabel = isLast
    ? (isPreview ? t("预览结束") : isEdit ? t("保存修改") : t("保存记录"))
    : (isPreview ? t("下一页") : t("下一题"));
  const standaloneSection = page.items.length === 1 && page.items[0].field.type === "section";
  const annotationItem = page.items.length === 1 && ["imageRange", "imageAngle"].includes(page.items[0].field.type) ? page.items[0] : null;
  const taskItem = page.items.find(({ field }) => field.type === "timedTask");
  document.documentElement.classList.toggle("annotation-page", Boolean(annotationItem));

  const header = `
    <header class="nav-top-bar form-top-bar">
      <button class="back-button" type="button" data-action="leave-form" aria-label="${isPreview ? t("返回第一页") : isEdit ? t("返回记录详情") : t("返回首页")}">${backArrowHtml()}</button>
      <h1>${isPreview ? t("问卷预览模式") : isEdit ? t("修改记录") : t("填写问卷")}</h1>
      <span class="form-counter">${pageIndex + 1}/${pages.length}</span>
    </header>
    <div class="progress-block">
      <div class="progress-track"><div class="progress-fill" style="width:${progress}%"></div></div>
    </div>`;

  app.innerHTML = `
    <section class="screen form-screen ${annotationItem ? "annotation-screen" : ""}">
      ${isAndroid ? `<div class="form-header">${header}</div>` : header}
      <article class="question-card ${taskItem ? "timed-task-page" : ""} ${page.items.length > 1 ? "multi-question-page" : ""} ${standaloneSection ? "standalone-section-page" : ""}">
        ${page.items.map(renderFormQuestion).join("")}
      </article>
      <div class="form-navigation">
        <button class="secondary-button" type="button" data-action="previous-question" ${pageIndex === 0 ? "disabled" : ""}>${previousLabel}</button>
        <button class="primary-button" type="button" data-action="next-question" ${isPreview && isLast ? "disabled" : ""}>${nextLabel}</button>
      </div>
    </section>`;
  if (annotationItem?.field.type === "imageRange") bindImageRange(annotationItem.field, annotationItem.fieldIndex);
  if (annotationItem?.field.type === "imageAngle") {
    const field = annotationItem.field;
    bindImageAngle(app, field, (value) => {
      state.draft.answers[field.id] = value;
      persistDraft().catch(reportDraftError);
    });
  }
  if (taskItem) {
    const { field } = taskItem;
    state.timedTask = bindTimedTask(app.querySelector(".timed-task"), getFieldAnswer(field), {
      save(answer) {
        state.draft.answers[field.id] = answer;
        persistDraft().catch(reportDraftError);
      },
      confirmReset: () => showConfirm({
        title: t("复位计时？"),
        message: t("本次用时和操作结果将清除，特殊记录会保留。"),
        confirmLabel: t("复位")
      })
    });
  }
}

function renderBackup() {
  app.innerHTML = `
    <section class="screen">
      ${pageHeader(t("完整备份与恢复"))}
      <div class="page-content"><div class="card backup-panel">
        <p>${t("完整JSON包含所有问卷模板、已保存记录和草稿。更换测试手机或考虑数据可能丢失时使用。")}</p>
        <div class="backup-actions">
          <button class="secondary-button" type="button" data-action="export-backup">${t("导出完整 JSON 备份")}</button>
          <button class="danger-button" type="button" data-action="import-backup">${t("从 JSON 恢复整个工具")}</button>
        </div>
      </div></div>
    </section>`;
}

function blankAnswer(field) {
  if (field.type === "imageRange") return blankImageRangeAnswer();
  if (field.allowAnonymous) return { value: "", anonymous: false };
  if (field.type === "singleChoice") return { value: "", otherText: "" };
  if (field.type === "multiChoice") return { values: [], otherTextById: {} };
  if (field.type === "repeatedNumber") return Array.from({ length: field.repeatCount }, () => "");
  return "";
}

function createAnswers(template) {
  return Object.fromEntries(template.fields.filter((field) => field.type !== "section").map((field) => [field.id, blankAnswer(field)]));
}

async function startNewForm() {
  const timestamp = nowIso();
  const template = state.currentTemplate;
  const draft = {
    templateKey: template.key,
    mode: "new",
    recordId: null,
    currentIndex: formPages(template.fields)[0].items[0].fieldIndex,
    answers: createAnswers(template),
    createdAt: timestamp,
    updatedAt: timestamp
  };
  const firstFieldIndexes = template.comparisonOrder === "alternate"
    ? Object.fromEntries(["AB", "BA"].map((order) => [order, formPages(template.fields, order)[0].items[0].fieldIndex]))
    : null;
  try {
    state.draft = await startDraft(template, draft, firstFieldIndexes);
  } catch (error) {
    await refreshContext();
    render();
    throw error;
  }
  state.formIndex = state.draft.currentIndex;
  state.view = "form";
  render();
}

function reportDraftError(error) {
  console.error(error);
  showToast(error?.message || t("无法保存草稿"), 4500);
}

async function persistDraft() {
  if (!state.draft || state.draft.mode === "preview") return;
  state.draft.currentIndex = state.formIndex;
  state.draft.currentFieldId = state.currentTemplate.fields[state.formIndex]?.id || null;
  state.draft.updatedAt = nowIso();
  if (state.draft.mode !== "edit") await putDraft(state.draft);
}

function savedDraftQuestionIndex() {
  const draft = state.draft;
  const previous = state.templates.find(({ key }) => key === draft.templateKey);
  const fieldId = draft.currentFieldId || previous?.fields[draft.currentIndex]?.id;
  const index = state.currentTemplate.fields.findIndex(({ id }) => id === fieldId);
  return index >= 0 ? index : draft.currentIndex || 0;
}

async function saveEditedRecord({ validateAll = false } = {}) {
  if (state.draft?.mode !== "edit") return false;
  captureCurrentPage();
  const fields = validateAll ? state.currentTemplate.fields : currentFormPage().page.items.map((item) => item.field);
  for (const field of fields) {
    const message = fieldValidation(field, state.draft.answers[field.id]);
    if (message) {
      const fieldIndex = state.currentTemplate.fields.indexOf(field);
      if (validateAll) state.formIndex = fieldIndex;
      render();
      showValidation(message, fieldIndex);
      return false;
    }
  }
  const existing = await getRecord(state.draft.recordId);
  if (!existing) throw new Error(t("需要修改的原记录不存在"));
  const updated = { ...existing, answers: deepClone(state.draft.answers), updatedAt: nowIso() };
  await putRecord(updated);
  state.selectedRecord = updated;
  state.draft = null;
  await refreshContext();
  state.view = "recordDetail";
  render();
  showToast(t("修改已保存"));
  return true;
}

function captureFieldAt(fieldIndex) {
  if (!state.draft || !state.currentTemplate) return;
  const field = state.currentTemplate.fields[fieldIndex];
  if (!field || field.type === "section") return;
  const container = app.querySelector(`[data-question-index="${fieldIndex}"]`);
  if (!container) return;

  if (["shortText", "longText", "number"].includes(field.type)) {
    const input = container.querySelector("[data-field-input]");
    const value = input?.value ?? "";
    if (field.allowAnonymous) {
      state.draft.answers[field.id] = {
        value,
        anonymous: Boolean(container.querySelector("[data-anonymous]")?.checked)
      };
    } else {
      state.draft.answers[field.id] = value;
    }
  }

  if (field.type === "repeatedNumber") {
    state.draft.answers[field.id] = Array.from(container.querySelectorAll("[data-repeat-input]"), (input) => input.value);
  }

  if (field.type === "singleChoice") {
    const answer = state.draft.answers[field.id] || { value: "", otherText: "" };
    const other = container.querySelector("[data-other-input]");
    if (other) answer.otherText = other.value;
    state.draft.answers[field.id] = answer;
  }

  if (field.type === "multiChoice") {
    const answer = state.draft.answers[field.id] || { values: [], otherTextById: {} };
    container.querySelectorAll("[data-other-input][data-option]").forEach((input) => {
      answer.otherTextById[input.dataset.option] = input.value;
    });
    state.draft.answers[field.id] = answer;
  }
}

function captureCurrentPage() {
  currentFormPage().page?.items.forEach((item) => captureFieldAt(item.fieldIndex));
}

function captureCurrentField() {
  captureFieldAt(state.formIndex);
}

function showValidation(message, fieldIndex = state.formIndex) {
  const element = document.querySelector(`[data-validation-for="${fieldIndex}"]`);
  if (element) element.textContent = message;
  if (message) showToast(message);
}

async function moveQuestion(direction) {
  captureCurrentPage();
  const fields = state.currentTemplate.fields;
  const { pages, pageIndex, page } = currentFormPage(fields);

  const isPreview = state.draft.mode === "preview";
  if (direction > 0 && !isPreview) {
    for (const { field, fieldIndex } of page.items) {
      const message = fieldValidation(field, state.draft.answers[field.id]);
      if (message) {
        showValidation(message, fieldIndex);
        return;
      }
    }
  }

  await persistDraft();
  if (direction < 0) {
    state.formIndex = pages[Math.max(0, pageIndex - 1)].items[0].fieldIndex;
    await persistDraft();
    render();
    return;
  }

  if (pageIndex < pages.length - 1) {
    state.formIndex = pages[pageIndex + 1].items[0].fieldIndex;
    await persistDraft();
    render();
    return;
  }

  if (!isPreview) await completeRecord();
}

async function completeRecord() {
  if (state.draft?.mode === "edit") {
    await saveEditedRecord({ validateAll: true });
    return;
  }
  captureCurrentPage();
  const fields = state.currentTemplate.fields;
  for (let index = 0; index < fields.length; index += 1) {
    const field = fields[index];
    const message = fieldValidation(field, state.draft.answers[field.id]);
    if (message) {
      state.formIndex = index;
      await persistDraft();
      render();
      showValidation(message, index);
      return;
    }
  }

  const timestamp = nowIso();
  const id = crypto.randomUUID();
  await completeDraft({
    id,
    recordNumber: makeRecordNumber(id),
    templateKey: state.currentTemplate.key,
    answers: deepClone(state.draft.answers),
    ...(state.draft.comparisonOrder ? { comparisonOrder: state.draft.comparisonOrder } : {}),
    createdAt: timestamp,
    updatedAt: timestamp
  }, state.draft);
  showToast(t("记录已保存"));

  state.draft = null;
  state.view = "home";
  await refreshContext();
  render();
}

function makeRecordNumber(id) {
  const date = compactDate().replaceAll("-", "");
  return `R-${date}-${id.slice(0, 8).toUpperCase()}`;
}

async function exportXlsx() {
  if (!state.currentTemplate || !state.records.length) return;
  const sheets = responseSheets(state.currentTemplate, state.records, formatDateTime);
  const blob = createXlsxBlob(sheets);
  const filename = sanitizeFilename(t("{0}_V{1}_{2}_共{3}份.xlsx", state.currentTemplate.title, state.currentTemplate.version, compactDate(), state.records.length));
  const file = new File([blob], filename, { type: blob.type });
  await shareOrDownload(file);
}

function sanitizeFilename(name) {
  return name.replace(/[\\/:*?"<>|]/g, "-");
}

async function shareOrDownload(file) {
  if (navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: file.name });
      return true;
    } catch (error) {
      if (error?.name === "AbortError") return false;
      console.warn(t("系统分享失败，改用下载"), error);
    }
  }
  const url = URL.createObjectURL(file);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = file.name;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  showToast(t("文件已生成，请查看系统下载内容"));
  return true;
}

async function makeBackupFile(prefix = t("AuNote_完整备份")) {
  const data = await exportDatabaseState();
  const payload = {
    format: BACKUP_FORMAT,
    backupVersion: BACKUP_VERSION,
    appVersion: APP_VERSION,
    exportedAt: nowIso(),
    data
  };
  const filename = sanitizeFilename(`${prefix}_${compactDate()}.json`);
  return new File([JSON.stringify(payload, null, 2)], filename, { type: "application/json" });
}

async function exportBackup() {
  await shareOrDownload(await makeBackupFile());
}

function validateBackup(payload) {
  if (!payload || payload.format !== BACKUP_FORMAT || payload.backupVersion !== BACKUP_VERSION) throw new Error(t("这不是当前工具支持的完整备份文件"));
  const data = payload.data;
  for (const key of ["templates", "records", "drafts", "settings"]) {
    if (!Array.isArray(data?.[key])) throw new Error(t("备份中缺少 {0}", key));
  }
  const templates = data.templates.map((entry, index) => {
    const template = validateTemplate(entry, { legacy: true });
    if (entry.key !== undefined && entry.key !== template.key) throw new Error(t("备份中第 ") + (index + 1) + t(" 份问卷的版本标识不一致"));
    return template;
  });
  const templateKeys = new Set(templates.map((template) => template.key));
  const isText = (value) => typeof value === "string" && value.trim() !== "";
  const isObject = (value) => value && typeof value === "object" && !Array.isArray(value);
  for (const [name, rows, key] of [
    [t("问卷"), templates, "key"],
    [t("记录"), data.records, "id"],
    [t("草稿"), data.drafts, "templateKey"],
    [t("设置"), data.settings, "key"]
  ]) {
    const seen = new Set();
    for (const [index, row] of rows.entries()) {
      const error = t("备份中第 ") + (index + 1) + t(" 条") + name;
      if (!isObject(row) || !isText(row[key]) || seen.has(row[key])) throw new Error(error + t("的标识缺失或重复"));
      if ((rows === data.records || rows === data.drafts) && (!templateKeys.has(row.templateKey) || !isObject(row.answers))) {
        throw new Error(error + t("缺少对应问卷或答案"));
      }
      if (rows === data.records && !isText(row.createdAt)) throw new Error(error + t("缺少有效的创建时间"));
      seen.add(row[key]);
    }
  }
  return { ...data, templates };
}

async function importTemplateFile(file) {
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch (error) {
    throw new Error(t("文件“{0}”不是有效JSON：{1}", file.name, error.message));
  }
  const input = normalizeTemplateImport(parsed);
  const template = validateTemplate({ ...input, importedAt: nowIso() });
  if (await getTemplate(template.key)) throw new Error(t("相同问卷和版本已经存在；本工具不会覆盖已有问卷"));
  await putTemplate(template);
  await refreshContext();
  await loadTemplateCounts();
  state.view = "templates";
  render();
  restoreWindowScroll(0);
  showToast(t("问卷已导入"));
}

async function restoreBackupFile(file) {
  const payload = JSON.parse(await file.text());
  const data = validateBackup(payload);
  const confirmed = await showConfirm({
    title: t("恢复完整备份？"),
    message: t("备份内容将替换当前工具中的全部问卷、记录和草稿。继续前会自动导出一份当前完整备份。"),
    confirmLabel: t("继续恢复")
  });
  if (!confirmed) return;

  const safetyFile = await makeBackupFile(t("恢复前自动备份"));
  if (!(await shareOrDownload(safetyFile))) {
    showToast(t("已取消恢复，现有数据未更改"));
    return;
  }
  // A download request or resolved share does not prove a recoverable file exists.
  const safetySaved = await showConfirm({
    title: t("确认安全备份已保存？"),
    message: t("请确认已保存“恢复前自动备份”文件，再替换当前数据。尚未保存或不确定时，请取消恢复。"),
    confirmLabel: t("已保存，继续恢复"),
    cancelLabel: t("取消恢复")
  });
  if (!safetySaved) {
    showToast(t("已取消恢复，现有数据未更改"));
    return;
  }
  await replaceDatabaseState(data);
  window.alert(t("恢复完成，工具将重新打开。"));
  location.reload();
}

async function selectTemplate(key) {
  await setSetting("currentTemplateKey", key);
  clearTemplateEditorState();
  await refreshContext();
  state.view = "home";
  render();
}

async function openTemplateOverview(key) {
  const template = displayTemplate(await getTemplate(key));
  if (!template) return;
  state.selectedTemplate = template;
  state.selectedTemplateDraft = await getDraft(template.key) || null;
  if (!state.selectedTemplateDraft) {
    await beginTemplateEditor(key, "templateOverview");
    return;
  }
  if (state.editorSourceKey === key) clearTemplateEditorState();
  state.view = "templateOverview";
  render();
}

async function removeTemplate(key) {
  const template = displayTemplate(await getTemplate(key));
  if (!template) return;
  const [count, draft] = await Promise.all([countRecords(key), getDraft(key)]);
  const confirmed = await showConfirm({
    title: t("删除问卷？"),
    message: t("将永久删除“{0}” V{1} 及其 {2} 条已保存记录{3}。此操作不可撤销，请先确认已经导出需要的数据。", template.title, template.version, count, draft ? t("和 1 份草稿") : ""),
    confirmLabel: t("删除问卷")
  });
  if (!confirmed) return;

  const hasOtherVersion = state.templates.some((entry) => entry.id === template.id && entry.key !== key);
  await deleteTemplateCascade([key], hasOtherVersion ? null : template.id);
  const remaining = await getTemplates();
  if (key === state.currentTemplate?.key) await setSetting("currentTemplateKey", remaining[0]?.key || null);
  await refreshContext();
  await loadTemplateCounts();
  state.selectedTemplate = null;
  state.selectedTemplateDraft = null;
  state.view = "templates";
  render();
  showToast(t("问卷及其本地数据已删除"));
}

async function openRecord(id) {
  state.selectedRecord = await getRecord(id);
  state.view = "recordDetail";
  render();
}

async function editSelectedRecord(startIndex = 0) {
  if (!state.selectedRecord || state.selectedRecord.templateKey !== state.currentTemplate?.key) return;
  const existingDraft = await getDraft(state.currentTemplate.key);
  if (existingDraft) {
    showToast(t("当前问卷已有草稿，请先继续或废弃草稿"));
    return;
  }
  const timestamp = nowIso();
  state.draft = {
    templateKey: state.currentTemplate.key,
    mode: "edit",
    recordId: state.selectedRecord.id,
    comparisonOrder: state.selectedRecord.comparisonOrder,
    currentIndex: startIndex,
    answers: deepClone(state.selectedRecord.answers),
    createdAt: timestamp,
    updatedAt: timestamp
  };
  state.formIndex = startIndex;
  state.view = "form";
  render();
}

async function removeRecord(id) {
  const record = await getRecord(id);
  if (!record) return;
  const label = recordName(record);
  const confirmed = await showConfirm({
    title: t("删除样本？"),
    message: t("将永久删除“{0}”的样本数据，此操作不可撤销。", label),
    confirmLabel: t("删除样本")
  });
  if (!confirmed) return;
  await deleteRecord(record.id);
  if (state.selectedRecord?.id === record.id) state.selectedRecord = null;
  await refreshContext();
  state.view = "records";
  render();
  showToast(t("样本已删除"));
}

async function removeSelectedRecord() {
  if (!state.selectedRecord) return;
  await removeRecord(state.selectedRecord.id);
}

function closeSwipeRows(current = null) {
  app.querySelectorAll("[data-swipe-row], [data-template-row]").forEach((row) => {
    if (row === current) return;
    row.classList.remove("revealed", "dragging");
    row.querySelector(".swipe-content")?.style.removeProperty("transform");
  });
}

function bindSwipeRows() {
  const rows = Array.from(app.querySelectorAll("[data-swipe-row], [data-template-row]"));

  rows.forEach((row) => {
    const openOffset = -Math.max(48, Number(row.dataset.swipeOffset) || 116);
    const content = row.querySelector(".swipe-content");
    let pointerId = null;
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let baseOffset = 0;
    let currentOffset = 0;
    let axis = null;

    const settle = (open) => {
      row.classList.remove("dragging");
      row.classList.toggle("revealed", open);
      content.style.removeProperty("transform");
      currentOffset = open ? openOffset : 0;
    };

    content.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      closeSwipeRows(row);
      pointerId = event.pointerId;
      startX = event.clientX;
      startY = event.clientY;
      startTime = performance.now();
      baseOffset = row.classList.contains("revealed") ? openOffset : 0;
      currentOffset = baseOffset;
      axis = null;
      try {
        (event.target.closest("button") || content).setPointerCapture?.(pointerId);
      } catch {
        // Synthetic pointer events used by automated tests do not own a real pointer.
      }
    });

    content.addEventListener("pointermove", (event) => {
      if (pointerId !== event.pointerId) return;
      const deltaX = event.clientX - startX;
      const deltaY = event.clientY - startY;
      if (!axis && Math.max(Math.abs(deltaX), Math.abs(deltaY)) > 6) axis = Math.abs(deltaX) > Math.abs(deltaY) * 1.15 ? "x" : "y";
      if (axis !== "x") return;
      event.preventDefault();
      row.classList.add("dragging");
      currentOffset = Math.max(openOffset, Math.min(0, baseOffset + deltaX));
      content.style.transform = `translateX(${currentOffset}px)`;
      if (Math.abs(deltaX) > 8) row.dataset.suppressClick = "true";
    });

    const finish = (event) => {
      if (pointerId !== event.pointerId) return;
      const elapsed = Math.max(1, performance.now() - startTime);
      const velocity = (event.clientX - startX) / elapsed;
      const open = axis === "x" ? (velocity < -0.45 || (velocity <= 0.45 && currentOffset < openOffset / 2)) : row.classList.contains("revealed");
      settle(open);
      pointerId = null;
      setTimeout(() => { delete row.dataset.suppressClick; }, 0);
    };
    content.addEventListener("pointerup", finish);
    content.addEventListener("pointercancel", (event) => {
      if (pointerId !== event.pointerId) return;
      settle(baseOffset < 0);
      pointerId = null;
      delete row.dataset.suppressClick;
    });
  });

  app.querySelector(".template-content, .records-content, .template-overview-content")?.addEventListener("scroll", () => closeSwipeRows(), { passive: true });
}

async function handleAction(action, element) {
  if (state.draft?.mode !== "preview" && state.timedTask?.isRunning() && ["previous-question", "next-question", "leave-form"].includes(action)) {
    showValidation(t("请先结束计时，再离开本题。"));
    return;
  }
  switch (action) {
    case "home":
      await refreshContext(); state.view = "home"; render(); break;
    case "templates":
      await loadTemplateCounts();
      state.templateSelectionKey = state.currentTemplate?.key || null;
      state.view = "templates";
      render();
      break;
    case "highlight-template":
      closeSwipeRows();
      highlightTemplate(element.dataset.key);
      break;
    case "leave-template-overview": await leaveTemplateOverview(); break;
    case "open-template": await openTemplateOverview(element.dataset.key); break;
    case "duplicate-template": await duplicateQuestionnaire(element.dataset.key); break;
    case "edit-template-meta": await beginTemplateEditor(element.dataset.key, "templateMetaEditor"); break;
    case "edit-template-question": await beginTemplateEditor(element.dataset.key, "questionEditor", Number(element.dataset.index)); break;
    case "open-editor-meta": state.view = "templateMetaEditor"; render(); break;
    case "open-editor-question": await openEditorQuestion(element.dataset.index); break;
    case "editor-overview": await editorOverview(); break;
    case "leave-question-editor": await leaveQuestionEditor(); break;
    case "open-question-type-picker": await openQuestionTypePicker(element.dataset.key || null, element.dataset.mode || "add"); break;
    case "close-question-type-picker": closeQuestionTypePicker(); break;
    case "create-editor-question": await createEditorQuestion(element.dataset.type); break;
    case "change-editor-question-type": await changeEditorQuestionType(element.dataset.type); break;
    case "add-editor-option": await addEditorOption(); break;
    case "remove-editor-option": await removeEditorOption(element.dataset.index); break;
    case "delete-overview-question": await deleteOverviewQuestion(element.dataset.key, element.dataset.index); break;
    case "delete-editor-question": await deleteEditorQuestion(); break;
    case "save-template-editor": await saveTemplateEditor(); break;
    case "save-template-editor-copy": await saveTemplateEditorCopy(); break;
    case "discard-template-editor": await discardTemplateEditor(); break;
    case "leave-template-editor": await leaveTemplateEditor(); break;
    case "records":
      await refreshContext(); state.view = "records"; render(); break;
    case "analysis":
      await refreshContext();
      state.analysisSampleIndex = null;
      state.view = "analysis";
      render();
      break;
    case "backup": state.view = "backup"; render(); break;
    case "import-template": templateFileInput.click(); break;
    case "select-template": await selectTemplate(element.dataset.key); break;
    case "delete-template": await removeTemplate(element.dataset.key); break;
    case "start-form": await startNewForm(); break;
    case "continue-draft":
      if (state.draft) { state.formIndex = savedDraftQuestionIndex(); state.view = "form"; render(); }
      break;
    case "discard-draft":
      if (await showConfirm({ title: t("废弃草稿？"), message: t("当前草稿数据将被永久删除，此操作不可撤销。"), confirmLabel: t("废弃草稿") })) {
        if (state.draft) await deleteDraft(state.draft);
        await refreshContext(); render(); showToast(t("草稿已废弃"));
      }
      break;
    case "leave-form":
      if (state.draft?.mode === "preview") {
        captureCurrentPage();
        state.formIndex = currentFormPage().pages[0].items[0].fieldIndex;
        render();
      } else if (state.draft?.mode === "edit") await saveEditedRecord();
      else { captureCurrentPage(); await persistDraft(); await refreshContext(); state.view = "home"; render(); showToast(t("草稿已保存")); }
      break;
    case "previous-question": await moveQuestion(-1); break;
    case "next-question": await moveQuestion(1); break;
    case "open-record": await openRecord(element.dataset.id); break;
    case "edit-record": await editSelectedRecord(); break;
    case "edit-record-at": await editSelectedRecord(Number(element.dataset.fieldIndex) || 0); break;
    case "delete-record": await removeSelectedRecord(); break;
    case "delete-record-by-id": await removeRecord(element.dataset.id); break;
    case "export-xlsx": await exportXlsx(); break;
    case "export-backup": await exportBackup(); break;
    case "import-backup": backupFileInput.click(); break;
    case "select-single": await selectSingle(element.dataset.option, Number(element.dataset.fieldIndex)); break;
    case "toggle-multi": await toggleMulti(element.dataset.option, Number(element.dataset.fieldIndex)); break;
    case "select-rating": await selectRating(element, Number(element.dataset.fieldIndex)); break;
  }
}

async function selectSingle(optionId, fieldIndex = state.formIndex) {
  captureCurrentPage();
  const field = state.currentTemplate.fields[fieldIndex];
  const previous = state.draft.answers[field.id];
  state.draft.answers[field.id] = { value: optionId, otherText: previous?.value === optionId ? previous.otherText || "" : "" };
  await persistDraft();
  render();
  if (field.options.find((item) => item.id === optionId)?.textInput) requestAnimationFrame(() => app.querySelector(`[data-question-index="${fieldIndex}"] [data-other-input]`)?.focus());
}

async function toggleMulti(optionId, fieldIndex = state.formIndex) {
  captureCurrentPage();
  const field = state.currentTemplate.fields[fieldIndex];
  const answer = state.draft.answers[field.id] || { values: [], otherTextById: {} };
  const option = field.options.find((item) => item.id === optionId);
  let values = Array.isArray(answer.values) ? [...answer.values] : [];
  if (values.includes(optionId)) {
    values = values.filter((value) => value !== optionId);
  } else if (option?.exclusive) {
    values = [optionId];
  } else {
    const exclusiveIds = new Set(field.options.filter((item) => item.exclusive).map((item) => item.id));
    values = values.filter((value) => !exclusiveIds.has(value));
    values.push(optionId);
  }
  state.draft.answers[field.id] = { values, otherTextById: answer.otherTextById || {} };
  await persistDraft();
  render();
}

async function selectRating(element, fieldIndex = state.formIndex) {
  captureCurrentPage();
  const field = state.currentTemplate.fields[fieldIndex];
  state.draft.answers[field.id] = element.hasAttribute("data-unknown-rating")
    ? field.unknownOption.id : Number(element.dataset.value);
  await persistDraft();
  render();
}

confirmCancel.addEventListener("click", () => closeConfirm(false));
confirmSubmit.addEventListener("click", () => closeConfirm(true));
confirmOverlay.addEventListener("click", (event) => {
  if (event.target === confirmOverlay) closeConfirm(false);
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  if (!confirmOverlay.hidden) closeConfirm(false);
  else if (state.questionTypePickerOpen) closeQuestionTypePicker();
});

app.addEventListener("click", async (event) => {
  if (!event.target.closest(".swipe-action, .swipe-row.revealed")) closeSwipeRows();
  if (state.questionTypePickerOpen && !event.target.closest(".question-type-dialog, .editor-type-popover")) {
    event.preventDefault();
    closeQuestionTypePicker();
    return;
  }
  const element = event.target.closest("[data-action]");
  if (!element || element.disabled || state.actionBusy) return;
  if (element.closest("[data-swipe-row], [data-template-row]")?.dataset.suppressClick === "true") {
    event.preventDefault();
    return;
  }
  if (element.closest("[data-editor-field-id]")?.dataset.suppressClick === "true") {
    event.preventDefault();
    return;
  }
  if (element.dataset.action === "check-update") {
    if (state.updateCheckInProgress) return;
    state.updateCheckInProgress = true;
    element.disabled = true;
    void checkForUpdates().catch((error) => {
      console.error(error);
      showToast(t("无法检查更新，请稍后重试"));
    }).finally(() => {
      state.updateCheckInProgress = false;
      if (element.isConnected) element.disabled = false;
    });
    return;
  }
  state.actionBusy = true;
  try {
    await handleAction(element.dataset.action, element);
  } catch (error) {
    console.error(error);
    showToast(error?.message || t("操作失败"));
  } finally {
    state.actionBusy = false;
  }
});

app.addEventListener("input", (event) => {
  if (event.target.matches("[data-annotation-brush], [data-angle-slider], [data-task-result], [data-task-notes]")) return;
  if (state.view === "templateMetaEditor") {
    captureTemplateMetaEditor();
    persistTemplateEditorDraft().catch(console.error);
    return;
  }
  if (state.view === "questionEditor") {
    captureQuestionEditor();
    return;
  }
  if (state.view !== "form") return;
  captureCurrentPage();
  const repeatedContainer = event?.target?.closest?.("[data-question-index]");
  const fieldIndex = Number(repeatedContainer?.dataset.questionIndex ?? state.formIndex);
  const field = state.currentTemplate.fields[fieldIndex];
  if (field?.type === "repeatedNumber") {
    const summary = repeatedContainer?.querySelector("[data-repeated-summary]");
    const answer = state.draft.answers[field.id];
    if (summary) {
      summary.innerHTML = repeatedSummaryHtml(field, answer);
      summary.hidden = validRepeatedValues(answer).length === 0;
    }
  }
  persistDraft().catch(reportDraftError);
});

app.addEventListener("change", async (event) => {
  if (state.view === "templateOverview" && event.target.matches("[data-template-version]")) {
    const picker = event.target;
    if (state.actionBusy) { picker.value = state.selectedTemplate.key; return; }
    state.actionBusy = true;
    picker.disabled = true;
    try {
      if (state.editorDirty) await persistTemplateEditorDraft();
      clearTemplateEditorState();
      await openTemplateOverview(picker.value);
    } catch (error) { showToast(error.message); }
    finally { state.actionBusy = false; picker.disabled = false; }
    return;
  }
  if (state.view === "analysis" && event.target.matches("[data-analysis-sample]")) {
    const refocus = document.activeElement === event.target;
    state.analysisSampleIndex = Number(event.target.value);
    render();
    if (refocus) app.querySelector("[data-analysis-sample]")?.focus({ preventScroll: true });
    return;
  }
  if (state.view === "questionEditor" && event.target.matches("[data-option-text-input], [data-field-rating-min], [data-field-rating-max]")) {
    captureQuestionEditor();
    renderQuestionEditor();
    return;
  }
  if (state.view === "questionEditor" && event.target.matches("[data-field-required], [data-field-repeat-count]")) {
    const minimum = app.querySelector("[data-field-min-entries]");
    if (minimum) {
      minimum.min = app.querySelector("[data-field-required]").checked ? "1" : "0";
      minimum.max = app.querySelector("[data-field-repeat-count]").value;
      if (Number(minimum.value) < Number(minimum.min)) minimum.value = minimum.min;
    }
  }
  if (state.view !== "form" || !event.target.matches("[data-anonymous]")) return;
  const fieldIndex = Number(event.target.dataset.fieldIndex ?? state.formIndex);
  captureFieldAt(fieldIndex);
  const field = state.currentTemplate.fields[fieldIndex];
  if (event.target.checked) state.draft.answers[field.id].value = "";
  try { await persistDraft(); render(); } catch (error) { reportDraftError(error); }
});

templateFileInput.addEventListener("change", async () => {
  const [file] = templateFileInput.files;
  templateFileInput.value = "";
  if (!file) return;
  try {
    await importTemplateFile(file);
  } catch (error) {
    console.error(error);
    window.alert(t("问卷导入失败：{0}", error.message));
  }
});

backupFileInput.addEventListener("change", async () => {
  const [file] = backupFileInput.files;
  backupFileInput.value = "";
  if (!file) return;
  try {
    await restoreBackupFile(file);
  } catch (error) {
    console.error(error);
    window.alert(t("恢复失败：{0}", error.message));
  }
});

function askWorkerInfo(worker) {
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve({ version: t("新版"), summary: t("本次更新包含功能改进和问题修复。") }), 1000);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve({
        version: event.data?.version || t("新版"),
        summary: event.data?.summary || t("本次更新包含功能改进和问题修复。")
      });
    };
    worker.postMessage({ type: "GET_VERSION_INFO", language }, [channel.port2]);
  });
}

function closeUpdateDialog() {
  updateDialog.hidden = true;
  document.body.classList.remove("dialog-open");
}

async function showUpdate(worker, { manual = false, info = null } = {}) {
  const workerInfo = info || await askWorkerInfo(worker);
  const skippedVersion = await getSetting("skippedAppVersion", null);
  if (!manual && (skippedVersion === workerInfo.version || state.dismissedUpdateVersion === workerInfo.version)) return;
  if (state.view === "form") {
    state.deferredUpdate = { worker, info: workerInfo };
    return;
  }
  state.deferredUpdate = null;
  state.waitingWorker = worker;
  state.waitingWorkerInfo = workerInfo;
  updateTitle.textContent = t("新版本已就绪 V{0}", workerInfo.version);
  updateSummary.textContent = t("{0} 可立即刷新页面。关闭提示后，下次打开仍可能自动使用新版。", workerInfo.summary);
  updateDialog.hidden = false;
  document.body.classList.add("dialog-open");
}

async function checkForUpdates() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) {
    showToast(t("当前环境不支持程序更新检查"));
    return;
  }
  if (!navigator.onLine) {
    showToast(t("当前处于离线状态，请联网后再检查更新"));
    return;
  }

  showToast(t("正在检查更新…"), UPDATE_CHECK_TIMEOUT_MS);
  let timeoutId;
  try {
    const registration = await Promise.race([
      (async () => {
        const current = state.serviceWorkerRegistration
          || await navigator.serviceWorker.getRegistration("./")
          || await navigator.serviceWorker.register("./sw.js");
        state.serviceWorkerRegistration = current;
        await current.update();
        return current;
      })(),
      new Promise((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error("UPDATE_CHECK_TIMEOUT")), UPDATE_CHECK_TIMEOUT_MS);
      })
    ]);

    if (registration.waiting) {
      await showUpdate(registration.waiting, { manual: true });
      return;
    }
    if (registration.installing) {
      showToast(t("正在准备新版本，完成后会显示更新提示"));
      return;
    }
    showToast(t("当前已是最新版本 V{0}", APP_VERSION));
  } catch (error) {
    console.error(error);
    showToast(error.message === "UPDATE_CHECK_TIMEOUT"
      ? t("检查更新超时，仍可继续使用；请稍后重试")
      : t("无法检查更新，请确认网络连接后重试"));
  } finally {
    clearTimeout(timeoutId);
  }
}

async function registerServiceWorker() {
  if (!("serviceWorker" in navigator) || !window.isSecureContext) return;
  const registration = await navigator.serviceWorker.register("./sw.js");
  state.serviceWorkerRegistration = registration;
  if (registration.waiting) await showUpdate(registration.waiting);

  registration.addEventListener("updatefound", () => {
    const worker = registration.installing;
    worker?.addEventListener("statechange", () => {
      if (worker.state === "installed" && navigator.serviceWorker.controller) showUpdate(worker).catch(console.error);
    });
  });

  let controller = navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    const previous = controller;
    controller = navigator.serviceWorker.controller;
    if (previous && controller && controller !== previous) location.reload();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") registration.update().catch(console.error);
  });
}

updateLater.addEventListener("click", () => {
  state.dismissedUpdateVersion = state.waitingWorkerInfo?.version || null;
  closeUpdateDialog();
});

updateSkip.addEventListener("click", async () => {
  const version = state.waitingWorkerInfo?.version;
  if (version) await setSetting("skippedAppVersion", version);
  closeUpdateDialog();
  showToast(version ? t("不再提醒 V{0}", version) : t("不再提醒此版本"));
});

updateButton.addEventListener("click", () => {
  if (state.view === "form") {
    showToast(t("请先返回首页，草稿保存后再更新"));
    return;
  }
  closeUpdateDialog();
  state.waitingWorker?.postMessage({ type: "SKIP_WAITING" });
});

async function initialize() {
  await openDatabase();
  state.imageRangeBrushSize = await getSetting(IMAGE_RANGE_BRUSH_SETTING, null);
  await seedDefaultTemplate();
  await refreshContext();
  render();
  registerServiceWorker().catch(console.error);
  navigator.storage?.persist?.().catch(() => false);
}

export function openQuestionnairePreview(template, { images = {} } = {}) {
  state.currentTemplate = template;
  state.previewImages = images;
  state.draft = { mode: "preview", answers: createAnswers(template) };
  state.formIndex = currentFormPage().pages[0].items[0].fieldIndex;
  state.view = "form";
  render();
}

if (!document.documentElement.hasAttribute("data-questionnaire-preview")) initialize().catch(fatalError);
