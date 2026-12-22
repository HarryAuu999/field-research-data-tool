import { t } from "./i18n.js?v=1.5.7";
const DB_NAME = "research-notebook";
const DB_VERSION = 1;

const STORES = {
  templates: "templates",
  records: "records",
  drafts: "drafts",
  settings: "settings"
};

let databasePromise;

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error || new Error(t("数据库操作已取消")));
    transaction.onerror = () => reject(transaction.error || new Error(t("数据库操作失败")));
  });
}

export function openDatabase() {
  if (databasePromise) return databasePromise;

  databasePromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORES.templates)) {
        db.createObjectStore(STORES.templates, { keyPath: "key" });
      }
      if (!db.objectStoreNames.contains(STORES.records)) {
        const store = db.createObjectStore(STORES.records, { keyPath: "id" });
        store.createIndex("templateKey", "templateKey", { unique: false });
      }
      if (!db.objectStoreNames.contains(STORES.drafts)) {
        db.createObjectStore(STORES.drafts, { keyPath: "templateKey" });
      }
      if (!db.objectStoreNames.contains(STORES.settings)) {
        db.createObjectStore(STORES.settings, { keyPath: "key" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error(t("数据库正在被其他页面使用，请关闭其他页面后重试")));
  });

  return databasePromise;
}

async function readAll(storeName) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).getAll());
}

async function getOne(storeName, key) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readonly");
  return requestToPromise(transaction.objectStore(storeName).get(key));
}

async function putOne(storeName, value) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).put(value);
  await transactionDone(transaction);
  return value;
}

async function deleteOne(storeName, key) {
  const db = await openDatabase();
  const transaction = db.transaction(storeName, "readwrite");
  transaction.objectStore(storeName).delete(key);
  await transactionDone(transaction);
}

export async function getTemplates() {
  const templates = await readAll(STORES.templates);
  const collator = new Intl.Collator("zh-CN", { numeric: true, sensitivity: "base" });
  return templates.sort((a, b) => collator.compare(a.title, b.title) || collator.compare(a.version, b.version));
}

export const getTemplate = (key) => getOne(STORES.templates, key);
export const putTemplate = (template) => putOne(STORES.templates, template);

export async function getSetting(key, fallback = null) {
  const row = await getOne(STORES.settings, key);
  return row ? row.value : fallback;
}

export const setSetting = (key, value) => putOne(STORES.settings, { key, value });
export const deleteSetting = (key) => deleteOne(STORES.settings, key);

export async function countRecords(templateKey) {
  const db = await openDatabase();
  const index = db.transaction(STORES.records).objectStore(STORES.records).index("templateKey");
  return requestToPromise(index.count(templateKey));
}

// A response always belongs to the definition that was used to collect it.
export async function saveEditedQuestionnaire(template, editorDraftKey, sourceKey = template.key) {
  const db = await openDatabase();
  const tx = db.transaction(Object.values(STORES), "readwrite");
  const templates = tx.objectStore(STORES.templates);
  const source = templates.get(sourceKey);
  const draft = tx.objectStore(STORES.drafts).getKey(sourceKey);
  const count = tx.objectStore(STORES.records).index("templateKey").count(sourceKey);
  let failure;
  count.onsuccess = () => {
    const original = source.result;
    if (!original || original.id !== template.id) failure = t("原问卷已经不存在");
    else if (draft.result) failure = t("这份问卷有未完成草稿，请先处理草稿后再保存修改");
    else if (sourceKey === template.key && count.result && JSON.stringify(original.fields) !== JSON.stringify(template.fields)) {
      failure = t("已有样本，请重新保存为新版本");
    }
    if (failure) return tx.abort();
    if (sourceKey === template.key) templates.put(template);
    else templates.add(template);
    const settings = tx.objectStore(STORES.settings);
    settings.put({ key: "currentTemplateKey", value: template.key });
    settings.delete(editorDraftKey);
  };
  await transactionDone(tx).catch((error) => { throw failure ? new Error(failure) : error; });
  return template;
}

export async function getRecords(templateKey) {
  const db = await openDatabase();
  const transaction = db.transaction(STORES.records, "readonly");
  const records = await requestToPromise(transaction.objectStore(STORES.records).index("templateKey").getAll(templateKey));
  return records.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export const getRecord = (id) => getOne(STORES.records, id);
export const putRecord = (record) => putOne(STORES.records, record);
export const deleteRecord = (id) => deleteOne(STORES.records, id);

export const getDraft = (templateKey) => getOne(STORES.drafts, templateKey);
const comparisonOrderKey = (templateId) => `comparisonNextOrder:${templateId}`;
const conflict = t("草稿已在其他页面更改，请保留当前输入并刷新后查看");

// Reserve a draft and (for A/B studies) its order in one transaction.
export async function startDraft(template, draft, firstFieldIndexes) {
  const db = await openDatabase();
  const tx = db.transaction([STORES.drafts, STORES.settings, STORES.templates], "readwrite");
  const drafts = tx.objectStore(STORES.drafts);
  const settings = tx.objectStore(STORES.settings);
  const key = comparisonOrderKey(template.id);
  const source = tx.objectStore(STORES.templates).get(template.key);
  const next = firstFieldIndexes && settings.get(key);
  const existing = drafts.getKey(template.key);
  const saved = { ...draft, revision: crypto.randomUUID() };
  let failure;
  existing.onsuccess = () => {
    if (existing.result) failure = t("此问卷已有草稿，请继续填写");
    else if (!source.result || source.result.importedAt !== template.importedAt) failure = t("问卷已更改，请刷新后重试");
    if (failure) return tx.abort();
    if (next) {
      const order = next.result?.value === "BA" ? "BA" : "AB";
      saved.comparisonOrder = order;
      saved.currentIndex = firstFieldIndexes[order];
      settings.put({ key, value: order === "AB" ? "BA" : "AB" });
    }
    drafts.add(saved);
  };
  await transactionDone(tx).catch((error) => { throw failure ? new Error(failure) : error; });
  return saved;
}

// Compare the exact revision read by the page, including on submit and discard.
// Legacy drafts acquire their first revision on the next successful write.
async function changeDraft(draft, operation, record) {
  const db = await openDatabase();
  const stores = record ? [STORES.records, STORES.drafts] : [STORES.drafts];
  const tx = db.transaction(stores, "readwrite");
  const drafts = tx.objectStore(STORES.drafts);
  const current = drafts.get(draft.templateKey);
  const revision = crypto.randomUUID();
  let failure;
  current.onsuccess = () => {
    const saved = current.result;
    if (!saved || saved.revision !== draft.revision || saved.createdAt !== draft.createdAt) {
      failure = new Error(conflict);
      return tx.abort();
    }
    try {
      if (operation === "save") drafts.put({ ...draft, revision });
      else {
        if (record) tx.objectStore(STORES.records).add(record);
        drafts.delete(draft.templateKey);
      }
    } catch (error) {
      failure = error;
      tx.abort();
    }
  };
  await transactionDone(tx).catch((error) => { throw failure || error; });
  if (operation === "save") draft.revision = revision;
}

// Consecutive input events from one page must see its last committed revision.
const pendingWrites = new WeakMap();
function enqueueDraft(draft, operation, record) {
  const previous = pendingWrites.get(draft) || Promise.resolve();
  const next = previous.catch(() => {}).then(() => changeDraft(draft, operation, record));
  pendingWrites.set(draft, next);
  return next;
}

export const putDraft = (draft) => enqueueDraft(draft, "save");
export const deleteDraft = (draft) => enqueueDraft(draft, "discard");
export function completeDraft(record, draft) {
  if (record.templateKey !== draft.templateKey) throw new Error(t("草稿与问卷版本不一致"));
  return enqueueDraft(draft, "complete", record);
}

export async function deleteTemplateCascade(templateKeys, templateId) {
  const db = await openDatabase();
  const transaction = db.transaction([STORES.templates, STORES.records, STORES.drafts, STORES.settings], "readwrite");
  const index = transaction.objectStore(STORES.records).index("templateKey");
  if (templateId) transaction.objectStore(STORES.settings).delete(comparisonOrderKey(templateId));
  for (const key of templateKeys) {
    transaction.objectStore(STORES.templates).delete(key);
    transaction.objectStore(STORES.drafts).delete(key);
    transaction.objectStore(STORES.settings).delete(`templateEditorDraft:${key}`);
    const request = index.openCursor(IDBKeyRange.only(key));
    request.onsuccess = () => {
      const cursor = request.result;
      if (!cursor) return;
      cursor.delete();
      cursor.continue();
    };
  }
  await transactionDone(transaction);
}

export async function exportDatabaseState() {
  const [templates, records, drafts, settings] = await Promise.all([
    readAll(STORES.templates),
    readAll(STORES.records),
    readAll(STORES.drafts),
    readAll(STORES.settings)
  ]);
  return { templates, records, drafts, settings };
}

export async function replaceDatabaseState(state) {
  const db = await openDatabase();
  const storeNames = Object.values(STORES);
  const transaction = db.transaction(storeNames, "readwrite");
  const done = transactionDone(transaction);

  try {
    for (const name of storeNames) {
      const store = transaction.objectStore(name);
      store.clear();
      for (const entry of state[name]) store.put(entry);
    }
  } catch (error) {
    transaction.abort();
    await done.catch(() => {});
    throw error;
  }
  await done;
}
