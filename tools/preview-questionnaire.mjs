import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateTemplate } from "../js/questionnaire-schema.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const assetRoot = await fs.realpath(path.join(root, "assets"));
const mimeTypes = {
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".svg": "image/svg+xml",
  ".webp": "image/webp"
};

function dataUrl(mimeType, data) {
  return `data:${mimeType};base64,${Buffer.from(data).toString("base64")}`;
}

async function embedImage(src) {
  const filename = await fs.realpath(path.resolve(root, src));
  const mimeType = mimeTypes[path.extname(filename).toLowerCase()];
  if (!filename.startsWith(assetRoot + path.sep) || !mimeType) {
    throw new Error(`无法嵌入图片：${src}`);
  }
  return dataUrl(mimeType, await fs.readFile(filename));
}

async function collectModules(entry) {
  const imports = {};
  async function add(modulePath) {
    const name = `aunote/${modulePath}`;
    if (Object.hasOwn(imports, name)) return;
    const dependencies = new Set();
    const source = (await fs.readFile(path.join(root, "js", modulePath), "utf8"))
      .replace(/(\b(?:from|import)\s+)(["'])(\.\/[^"']+)\2/g, (_, prefix, quote, specifier) => {
        const dependency = path.posix.join(path.posix.dirname(modulePath), specifier.split("?")[0]);
        dependencies.add(dependency);
        return `${prefix}${quote}aunote/${dependency}${quote}`;
      });
    imports[name] = dataUrl("text/javascript;charset=utf-8", source);
    for (const dependency of dependencies) await add(dependency);
  }
  await add(entry);
  return { imports };
}

function inlineJson(value) {
  return JSON.stringify(value).replaceAll("<", "\\u003c");
}

function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

function phonePreview(content, title) {
  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>问卷预览 · ${escapeHtml(title)}</title>
  <style>
    html { background: #eceef0; }
    body { box-sizing: border-box; min-height: 100dvh; margin: 0; padding: 12px; display: grid; place-items: center; }
    iframe { display: block; width: min(100%, 402px); height: min(874px, calc(100dvh - 24px)); border: 0; border-radius: 12px; background: #f6f7f8; box-shadow: 0 2px 20px rgb(25 33 42 / 12%); }
    @media (max-width: 426px) {
      body { padding: 0; }
      iframe { height: 100dvh; border-radius: 0; box-shadow: none; }
    }
  </style>
</head>
<body>
  <iframe title="问卷预览" srcdoc="${escapeHtml(content)}"></iframe>
  <script>
    if (!/^zh(?:[-_]|$)/i.test(navigator.language)) {
      document.documentElement.lang = "en";
      document.title = document.title.replace("问卷预览", "Survey preview");
      document.querySelector("iframe").title = "Survey preview";
    }
  </script>
</body>
</html>`;
}

const [inputFile, requestedOutput] = process.argv.slice(2);
if (!inputFile) {
  console.error('用法：node tools/preview-questionnaire.mjs "问卷.json" ["问卷预览.html"]');
  process.exit(2);
}

try {
  const output = requestedOutput || path.join(path.dirname(inputFile), `${path.parse(inputFile).name}-预览.html`);
  if (path.extname(output).toLowerCase() !== ".html") throw new Error("预览文件须使用 .html 扩展名");
  if (path.resolve(output) === path.resolve(inputFile)) throw new Error("预览文件与输入文件须使用不同路径");
  const questionnaire = validateTemplate(JSON.parse(await fs.readFile(inputFile, "utf8")));
  const [entry, stylesheet, importMap] = await Promise.all([
    fs.readFile(path.join(root, "index.html"), "utf8"),
    fs.readFile(path.join(root, "styles.css"), "utf8"),
    collectModules("app.js")
  ]);
  const assets = new Map();
  for (const [, src] of stylesheet.matchAll(/url\(["'](\.\/assets\/[^"']+)["']\)/g)) {
    if (!assets.has(src)) assets.set(src, await embedImage(src));
  }
  const images = {};
  for (const field of questionnaire.fields) {
    const src = field.image?.src;
    if (typeof src !== "string" || !src.startsWith("./assets/")) continue;
    if (!assets.has(src)) assets.set(src, await embedImage(src));
    images[src] = assets.get(src);
  }
  const css = stylesheet.replace(/url\(["'](\.\/assets\/[^"']+)["']\)/g, (_, src) => `url("${assets.get(src)}")`);
  const boot = `<script type="importmap">${inlineJson(importMap)}</script>
    <script type="application/json" id="questionnaire-preview-data">${inlineJson({ template: questionnaire, images })}</script>
    <script type="module">
      try {
        const { openQuestionnairePreview } = await import("aunote/app.js");
        const { template, images } = JSON.parse(document.querySelector("#questionnaire-preview-data").textContent);
        document.title = (document.documentElement.lang === "en" ? "Survey preview" : "问卷预览") + " · " + template.title;
        openQuestionnairePreview(template, { images });
      } catch (error) {
        document.querySelector("#app").textContent = (/^zh/i.test(navigator.language) ? "无法打开问卷预览：" : "Unable to open preview. ") + error.message;
        console.error(error);
      }
    </script>`;
  const html = entry
    .replace('<html lang="zh-CN">', '<html lang="zh-CN" data-questionnaire-preview>')
    .replace(/^.*<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\r?\n/gm, "")
    .replace(/<link rel="stylesheet" href="\.\/styles\.css[^"]*"\s*\/>/, () => `<style>\n${css}\n</style>`)
    .replace(/<script type="module" src="\.\/js\/app\.js[^"]*"><\/script>/, () => boot);
  await fs.writeFile(output, phonePreview(html, questionnaire.title));
  console.log(path.resolve(output));
} catch (error) {
  console.error(`预览生成失败：${error.message}`);
  process.exit(1);
}
