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
    transaction.onabort = () => reject(transaction.error || new Error("数据库操作已取消"));
    transaction.onerror = () => reject(transaction.error || new Error("数据库操作失败"));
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
    request.onblocked = () => reject(new Error("数据库正在被其他页面使用，请关闭其他页面后重试"));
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

export async function saveEditedQuestionnaire(template, editorDraftKey) {
  const db = await openDatabase();
  const transaction = db.transaction([STORES.templates, STORES.records, STORES.drafts, STORES.settings], "readwrite");
  const done = transactionDone(transaction);
  const templates = transaction.objectStore(STORES.templates);
  const existing = templates.getAll();
  let failure;
  function abort(message) {
    failure = new Error(message);
    transaction.abort();
  }
  existing.onsuccess = () => {
    const keys = new Set(existing.result.filter(({ id }) => id === template.id).map(({ key }) => key));
    if (!keys.has(template.key)) {
      abort("原问卷已经不存在");
      return;
    }
    const draftKeys = transaction.objectStore(STORES.drafts).getAllKeys();
    draftKeys.onsuccess = () => {
      if (draftKeys.result.some((key) => keys.has(key))) {
        abort("这份问卷有未完成草稿，请先处理草稿后再保存修改");
        return;
      }
      templates.put(template);
      const settings = transaction.objectStore(STORES.settings);
      settings.put({ key: "currentTemplateKey", value: template.key });
      settings.delete(editorDraftKey);
      const index = transaction.objectStore(STORES.records).index("templateKey");
      for (const key of keys) {
        if (key === template.key) continue;
        const request = index.openCursor(IDBKeyRange.only(key));
        request.onsuccess = () => {
          const cursor = request.result;
          if (!cursor) return;
          cursor.update({ ...cursor.value, templateKey: template.key });
          cursor.continue();
        };
      }
    };
  };
  try {
    await done;
  } catch (error) {
    throw failure || error;
  }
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

// Completing a new response must not leave a saved record and its old draft.
export async function completeDraft(record, draftKey = record.templateKey) {
  const db = await openDatabase();
  const transaction = db.transaction([STORES.records, STORES.drafts], "readwrite");
  const done = transactionDone(transaction);
  try {
    transaction.objectStore(STORES.records).put(record);
    transaction.objectStore(STORES.drafts).delete(draftKey);
  } catch (error) {
    transaction.abort();
    await done.catch(() => {});
    throw error;
  }
  await done;
  return record;
}
export const getDraft = (templateKey) => getOne(STORES.drafts, templateKey);
export const putDraft = (draft) => putOne(STORES.drafts, draft);
export const deleteDraft = (templateKey) => deleteOne(STORES.drafts, templateKey);

const comparisonOrderKey = (templateId) => `comparisonNextOrder:${templateId}`;

export async function startComparisonDraft(templateId, draft, firstFieldIndexes) {
  const db = await openDatabase();
  const transaction = db.transaction([STORES.drafts, STORES.settings], "readwrite");
  const done = transactionDone(transaction);
  const drafts = transaction.objectStore(STORES.drafts);
  const settings = transaction.objectStore(STORES.settings);
  const key = comparisonOrderKey(templateId);
  const existing = drafts.get(draft.templateKey);
  let savedDraft;
  existing.onsuccess = () => {
    savedDraft = existing.result;
    if (savedDraft) return;
    const next = settings.get(key);
    next.onsuccess = () => {
      const comparisonOrder = next.result?.value === "BA" ? "BA" : "AB";
      savedDraft = { ...draft, comparisonOrder, currentIndex: firstFieldIndexes[comparisonOrder] };
      drafts.put(savedDraft);
      settings.put({ key, value: comparisonOrder === "AB" ? "BA" : "AB" });
    };
  };
  await done;
  return savedDraft;
}

export async function deleteTemplateCascade(templateKeys, templateId) {
  const db = await openDatabase();
  const transaction = db.transaction([STORES.templates, STORES.records, STORES.drafts, STORES.settings], "readwrite");
  const index = transaction.objectStore(STORES.records).index("templateKey");
  transaction.objectStore(STORES.settings).delete(comparisonOrderKey(templateId));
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
