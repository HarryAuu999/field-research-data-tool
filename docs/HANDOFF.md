# AuNote 交接说明

更新日期：2026-12-22。本文是开发交接入口。问卷字段细节以 docs/questionnaire-template.md 和 js/questionnaire-schema.js 为准，协作规则以根目录 AGENTS.md 为准。

## V1.5.7 中英文界面

浏览器首选语言为中文时显示简体中文，其他语言使用英文。重开后生效，离线也可用。未修改的内置问卷按语言显示，用户问卷保留原文。切换语言不写回问卷、样本和草稿。工作簿的界面列名跟随语言，Annotations 和 AngleFields 元数据字段保持兼容。英文示例仅供手动导入。

[English README](../README.en.md) · [English quick start](quick-start.en.md) · [English sample](../examples/headphone-fit.en.json)

## V1.5.6 样本与版本隔离

从问卷管理的信息按钮进入概览，选择版本后点「选择此问卷」。每个版本独立采集、分析、导出。已有样本时编辑题目需确认另存新版本，旧记录的 templateKey 保持不变。此前已被旧版本重写的题目或样本关联无法自动还原，请按原始备份核对。无需升级数据库或批量迁移。

草稿保存、提交和废弃均在事务中检查修订标记。其他页面已修改时，先保留尚未保存的输入，再刷新查看。首次安装离线组件不再刷新。旧问卷数字选项 ID 在读取时兼容，新问卷使用字符串 ID。新增回归 `node tests/answer-integrity.mjs`，并更新数据安全、导入和编辑测试。

## V1.5.3 填写导航文案

正式填写与修改记录统一使用「上一题／下一题」。HTML 预览使用「上一页／下一页」，同页题目一起翻阅。

## V1.5.2 填写界面与计时说明

题干统一使用 18 px。独立说明页居中，计时总说明在首个计时任务前显示一次。阶段标签固定在任务卡上方，评分说明放在题干下方，分数按钮只显示数字。电脑问卷预览会随窗口高度调整。版式见[问卷界面设计规则](design-rules.md)。

## V1.5.1 A/B 测试、样品分组与问卷预览

在 [A/B 遥控器示例](../examples/fan-remote-ab-usability.json)中，计时任务按参与者交替执行，事后评分按指标把两款放在同一页。[独立样本示例](../examples/fan-remote-independent-usability.json)在第一页选样品，分析按样品汇总。使用 [HTML 预览工具](questionnaire-ai-guide.md#14-电脑上预览问卷)在手机导入前核对问卷。首次使用可手动导入可用性测试示例。

## V1.5 可用性测试与问卷管理

可用性测试支持任务计时、操作结果、特殊记录和按任务或阶段的简易分析。问卷管理区分当前问卷与点选项，可在列表中确认切换，或通过信息按钮打开「问卷概览&编辑」。具体交互见[问卷界面设计规则](design-rules.md#问卷管理)。

## V1.4.17 可用性任务与问卷保存

新增可独立组合的计时任务，包括累计用时、操作结果和特殊记录。简易分析按配置显示任务成功率、成功用时中位数及评分摘要。编辑保存直接更新原问卷，历史样本继续归属同一问卷。字段与分析配置见[问卷规范](questionnaire-template.md)。

## V1.4.16 离线与数据修复

正式版由当前 Service Worker 提供与其版本一致的离线入口。恢复完整备份前校验数据结构，恢复写入失败时回滚。配对 t 检验支持量表范围内的负评分，数值直方图修正小数边界，Excel 的测量值和评分支持直接参与计算。仍使用原 IndexedDB 与备份格式。

## V1.4.15 默认耳厚问卷补充说明

全新安装使用「佩戴耳厚数据采集」V1.4。第 7 题按左耳耳长说明小耳 < 60 mm、中耳 60–67 mm（含两端）、大耳 > 67 mm。第 6 题继续使用图片角度模块。已保存的问卷版本按原样保留。

## V1.4.14 配色、内置耳厚问卷与配对检验

重点色改为 `#3674D9`，返回箭头跟随重点色。全新安装的「佩戴耳厚数据采集」V1.3 用图片角度题记录 C 桥佩戴角度，简易分析同时显示耳厚统计与极坐标角度分布。已有安装继续读取原问卷版本、记录和草稿。双侧配对 t 检验仅在问卷明确配置 `pairedTTest` 后显示，示例见 [A/B 舒适度问卷](../examples/paired-t-test.json)。README 的角度分布与热力图均使用模拟数据。实际部署状态以 GitHub Pages 为准。

## V1.4.13 配色与B1图标

已确认重点色`#0055D1`、页面底色`#F6F7F8`，关联选中背景为`#E8F0FB`。B1图标背景与三条文字横线同为`#173B78`，笔记本`#F7F3EB`，笔与夹子`#EBA765`；SVG和180/192/512px PNG一起更新。不修改独立热力图色阶，不加入待确认的展示问卷和虚拟样本。基于正式V1.4.12发布，保留其恢复确认、样本原子保存及V1.4.11导出修复。实际部署状态须核对线上版本。

## V1.4.12 数据安全修复

恢复前取消系统分享会中止恢复；系统分享完成或触发下载后，还须确认“安全备份已保存”才替换数据库。网页无法自行确认文件最终落盘，未保存或不确定时应取消恢复。新样本使用 `js/db.js` 的 `completeDraft`，在同一个 IndexedDB 事务中保存正式记录并删除对应草稿；中断或失败时一起回滚。数据库名、版本及问卷/答案格式不变，不迁移已有数据。

数据安全专项：`node tests/data-safety-e2e.mjs`。仅用合成夹具与非持久化 Chrome context，覆盖取消分享、下载后取消确认、分享成功及失败回退下载后的恢复、保存中断回滚及重试。此前19组回归最终通过；版本资源更新后再检查版本、数据安全、完整填写与离线流程。上线状态仍须核对 GitHub Pages 实际部署。

## V1.4.11 导出修复

本次发布范围为内嵌图片范围标注Excel导出修复及底图引用规则。`Annotations.imageSrc`对内置图片保留路径，对内嵌图片写“嵌入图片（见问卷JSON）”，按questionId从原始问卷找图；角度元数据复用同一处理。避免逐点复制图片编码导致文件膨胀和导出失败，不迁移或改写用户问卷、样本、草稿及图片。转换时优先引用已发布缓存的默认底图，自定义图片内嵌。专项回归为tests/embedded-image-export-e2e.mjs，仅使用合成夹具。

双展示问卷、虚拟样本和统计摘要显示调整仍在其他本地工作树待确认，不属于本次发布。线上状态须核对站点版本，不能把本地提交当成已上线。

## V1.4.10 角度模块整合

新增 `imageAngle` 与 `angleDistribution`：固定底图、归一化圆心与明确角度参考，保存每题一个数值；范围跨度≤180°，不是360°环绕或3D。沿用schemaVersion 1、原IndexedDB与备份，不迁移数据。出厂问卷未替换，`examples/ear-image-angle-test.json`仅供用户手动导入；`preview/image-angle.html`仅为localhost辅助入口，正式应用不调用它。

角度模块可与数值、频数、区域热力图一起配置到`analyses`。AI遇到佩戴倾角或产品方向等需求，应主动提出此能力，先确认图片、圆心、零度、正负、范围、步长、组距，详见[图片角度指南](image-angle-preview.md)。Responses保留数值，AngleFields保存题目几何参数。针对测试为image-angle单元/浏览器和multi-analysis四模块共存；无需为改文案反复跑全套。

V1.4.8–V1.4.9的UI及更新提示已保留：主页“当前问卷”24px、卡片标题19px、重点色恢复`#2B6EA8`，更新对话框说明下次打开仍可能自动使用新版。角度滑块保持跑道圆，较原32×20px增大10%为35.2×22px；只将滑轨两端圆化，不推广到其他滑块。当前整合目标为V1.4.10，部署状态须核对站点版本，不能把本地提交当成已上线。

## 先分清三种状态

| 对象 | 当前状态 | 证据与限制 |
| --- | --- | --- |
| 正式版 | V1.5.3，可用性测试计时、评分分析、配对与独立样本流程、电脑 HTML 问卷预览。 | https://harryauu999.github.io/field-research-data-tool/，源码为本仓库 `main`。独立热力图 HTML 模板在 `tools/heatmap-report-template.html`，AI 用法在 `docs/heatmap-ai-guide.md`。 |
| Beta 源码 | 独立分支 `codex/aunote-beta-1.4.2`，V1.4.2-beta.5 | https://github.com/HarryAuu999/field-research-data-tool/tree/codex/aunote-beta-1.4.2；正式版仅合入本次所需功能，不用此分支覆盖 `main` 的问卷初始化逻辑。 |
| Beta 网页 | 独立公开 GitHub Pages | https://harryauu999.github.io/aunote-beta/；发布仓库 https://github.com/HarryAuu999/aunote-beta。源码分支更新后，还需单独更新发布仓库。 |

正式版和 Beta 同属 `harryauu999.github.io`，但使用不同路径、PWA 安装入口、Service Worker 作用域和 IndexedDB 名称；浏览器数据不共享。发布 Beta 副本时必须保留 `research-notebook-beta-github` 数据库名，正式版保持 `research-notebook`。Safari 网页和“添加到主屏幕”的 PWA 也可能出现不同本地存储空间；收集数据时始终从同一图标进入。Beta 黄色图标和“AuNote Beta”名称用于避免误开正式版。切勿把正式研究数据放入测试版。

## 项目目标与工作边界

AuNote 是面向现场用户研究的轻量、离线优先 PWA，主要在 iPhone 上逐题记录本地样本，并导出 XLSX 或完整 JSON 备份。原生 HTML、CSS、ES modules；没有构建步骤或大型框架。用户重视简洁、速度、低维护成本；不要为小功能引入重型工程体系。

程序更新不得清空或静默覆盖问卷、草稿、记录。导入时使用 id + version 去重，问卷管理与样本按 id 归属。未经用户明确要求，不推送或发布 GitHub；先按任务范围修改并让用户验证。删除、重命名或清理文件前先征得明确确认。不得提交研究表格、完整备份或参与者信息，也不得混入独立项目 earclip-force-curve-tool。工作区的 analysis/、demo/、design-qa.md 是未跟踪的既有材料；未经确认不要加入提交、移动或删除。

## 用户操作与状态流

- 首页展示当前问卷、背景、该问卷的已记录样本数。无草稿时“开始填写”，有草稿时“继续填写／废弃草稿”。“简易分析”只在问卷配置了 `analysis` 或 `analyses` 时出现；“导出数据”仍生成 XLSX，按当前问卷导出，不是整个数据库。完整 JSON 备份在“数据备份/恢复”。
- 问卷管理可导入 JSON、切换问卷；左滑问卷出现复制和删除。打开问卷进入概览。未修改时底部为“选择此问卷”；有修改时为蓝色“保存问卷”和白色“另存为副本”。问题可左滑删除、长按跟手排序。点击问题编辑后只有“完成”才把改动写入问卷修改稿；返回会提示放弃或继续，并恢复概览滚动位置。问卷修改稿保存在 settings，而不是填写草稿。已有填写草稿时不允许编辑该问卷。
- “保存问卷”更新原问卷，设为当前，并保留同 ID 的所有样本。“另存为副本”创建独立的空白问卷。具体规则见[手机内编辑与版本](questionnaire-template.md#手机内编辑与版本)。保存成功提示出现在底部按钮上方。删除问卷会级联删除对应记录和草稿，必须经确认。
- 填写时默认每题一页。相邻题设置相同 page 才会同页；section 保留为说明页；imageRange 必须独占一页。前进会校验本页，结束时校验全部字段并保存一条记录。新填写的草稿按当前问卷写入 IndexedDB；返回首页保留草稿，完成后删除草稿。
- “已记录样本”列表左滑只提供删除；点击样本进入记录详情，再点击问题直接修改。编辑模式使用内存中的现有答案，不创建新样本或问卷填写草稿；返回或保存后应先回记录详情，再回样本列表，不可跳到首页并提示废弃草稿。样本标题优先取 recordLabelField，旧问卷有姓名字段的兼容兜底见 js/app.js 的 recordName。
- 横向滑动确认后应由对应手势接管，避免页面随手指上下滑动；点击展开行之外的页面区域应收起操作。不要重新引入大外框、内嵌垃圾桶或 iOS 长按放大镜。

## 问卷 JSON 与 AI 转换

规范维持 schemaVersion 数字 1。普通问卷转换首先读 docs/questionnaire-ai-guide.md，再按需读 docs/questionnaire-template.md、docs/questionnaire.schema.json 和 examples/；不要为了普通转换重读整个 135 KB 的 js/app.js。运行 node tools/validate-questionnaire.mjs 问卷.json 做与 PWA 一致的校验。导入兼容字符串 "1" 和单层 questionnaire/template 包装，但规范输出仍应是顶层数字 1 的单个 JSON 对象。

AI 必须先报告原问卷中 AuNote 部分支持、不支持或信息不足的要求，不得静默降级、猜必填、发明字段或研究统计方法。1–5 分允许小数时用 number 而非整数 rating。recordLabelField 指向样本名称字段；page 仅在明确要求同页时配置。旧 `analysis` 单对象继续兼容；新版非空 `analyses` 数组可组合 `descriptiveDistribution`、`categoricalFrequency`、`imageRangeHeatmap`、`angleDistribution` 模块，两字段不可同时配置。混合示例见 `examples/ear-mixed-analysis-test.json`。

## 图片范围标注：真实实现

内置问卷“耳挂耳机接触与疼痛范围验收 V1.1”（`examples/ear-image-range-test.json`）有 3 个研究问题、7 个页面：姓名；接触范围的侧面／截面／背面；疼痛区域的侧面／截面／背面。三张底图在 `assets/`。正式版 V1.4.2 会以同一 id 的新问卷版本加入现有用户的问卷库，不覆盖 V1.0 问卷、草稿和记录，也不改变当前选择。全新安装另外获得九题的“佩戴耳厚数据采集 V1.2”；旧版 V1.1 保留原有 Q10、Q11，不做迁移。

imageRange 答案仍放在 record.answers[字段ID]，结构为 { version: 1, strokes: [...] }；每笔包含 id、annotationType、level、brushSize、points，其中 points 是相对于原图宽高的 [x,y] 归一化坐标。原图文件没有被裁切；内置侧面和截面耳图采用紧凑 SVG 视框放大显示，归一化坐标不变。Pointer Events、pointer capture 和 touch-action: none 确保手指画线时页面不滚动。默认新笔在结束时以原图宽度 0.15% 的容差简化并做平滑路径显示；画笔大小可调，保存到每笔。支持撤销上一笔，以及确认后清除当前图片的全部等级。切换疼痛等级不会删除已有笔画，Level 2 在重叠处优先显示。

图片热力图由问卷 `analysis` 或 `analyses` 中的 `imageRangeHeatmap` 配置驱动；js/image-range-heatmap.js 将每名参与者的同级笔画栅格化为二值 mask，每个位置每人最多计 1 次，再累计真实人数。Level 2 区域从同人 Level 1 中扣除。连续人数色阶与图宽0.7%半径的双次 box blur（B收紧羽化）只柔化显示边缘，不改变原始人数；同模块内图片共用0至最多已标注样本数的尺度。截面底图 `assets/ear-side-section.png` 已换成同尺寸黑线版本，旧归一化坐标不迁移。导出XLSX后给其他AI分析的最短路径见 `docs/image-range-heatmap-analysis.md`，可直接运行 `tools/render-image-range-heatmaps.py`。PWA内仍未实现高级报告或热力图导出。

## 数据、导出与恢复

IndexedDB 名称 research-notebook，版本 1；js/db.js 中四个 store 为 templates、records、drafts、settings。记录保留 templateKey、answers、首次保存与最后修改时间。新增 imageRange 是旧答案对象中的增量字段，旧问卷和旧记录不需要迁移。

“导出数据”生成单个 XLSX：Responses 为一条样本一行；重复数字题另有每次原值、均值和最大差值列；图片题在 Responses 给出笔数摘要。Annotations 为逐点长表，包含 sampleId、recordNumber、questionId、view、annotationType、level、strokeId、pointOrder、normalizedX/Y、brushSize、imageSrc、imageWidth/Height。不是 mask 展开表；后续电脑分析可从原始笔画重新栅格化。没有 CSV 导出入口。

完整 JSON 备份涵盖全部 templates、records、drafts、settings；恢复会替换本入口的整个数据库，必须确认，且程序先生成“恢复前自动备份”。不要把“导出数据”误当作完整备份。任何公开提交之前检查 assets/*.csv、outputs/ 与其他参与者数据未被加入。Beta 部署包只包含应用运行文件；本机 .beta-site/ 是被忽略的独立发布暂存目录，不是 GitHub 项目源码的一部分，里面也不应加入个人数据。

## 代码地图与最小测试

| 功能 | 主要文件 | 优先测试 |
| --- | --- | --- |
| 页面、导航、记录、问卷编辑、导出 | js/app.js、styles.css | tests/ui-smoke.mjs、tests/editor-e2e.mjs、tests/e2e.mjs |
| IndexedDB、备份 | js/db.js、js/app.js | tests/e2e.mjs；发布前全套 |
| 问卷规范与预检 | js/questionnaire-schema.js、docs/questionnaire.schema.json、tools/validate-questionnaire.mjs | tests/questionnaire-schema.mjs |
| 统计与热力图 | js/statistics.js、js/image-range-heatmap.js | tests/statistics.mjs、tests/image-range.mjs、tests/image-range-e2e.mjs |
| 笔画、触控、画笔 UI | js/image-range.js、js/app.js、styles.css | tests/image-range.mjs、tests/image-range-e2e.mjs |
| 离线、版本、Android 图标 | sw.js、manifest.webmanifest、index.html、assets/ | tests/version-consistency.mjs、tests/android-smoke.mjs、tests/e2e.mjs |

本地在项目根目录运行 python -m http.server 4173，再打开 http://127.0.0.1:4173/ 。浏览器测试需要本机 Chrome。混合分析优先跑 `tests/statistics.mjs`、`tests/questionnaire-schema.mjs`、`tests/questionnaire-editor.mjs`、`tests/multi-analysis-e2e.mjs`；正式发布还须跑完整回归。浏览器测试使用独立 context，不读取或清空用户设备中的真实数据。DB、备份恢复、Service Worker运行逻辑、离线逻辑或跨模块状态变更仍跑完整回归。测试通过不等于真实 iPhone 已验收。

## 接手时先做

1. 先读 AGENTS.md、本文件、README.md，并检查当前分支与远端差异。正式版从 `main` 开始；Beta 迭代从 `codex/aunote-beta-1.4.2` 开始。不要把两个发布仓库或本地数据库混用。
2. 明确本次用户要求的是本地验证、更新独立 Beta，还是正式版 GitHub 发布；不要上传真实样本来换取跨设备数据同步。
3. 只改用户提出的行为，保留旧 schemaVersion 1、问卷版本、IndexedDB 和备份兼容；针对性测试后再按风险跑回归。
4. 汇报时分开写：本地实现、测试通过、本地 Git 提交、GitHub 推送、Beta 部署成功、真实设备验证。尤其不要把独立 Beta 网页部署误称为 GitHub 正式版升级。

## 待验证与保留现场

- 待验证：真实 iPhone Safari／主屏幕安装、手指连续绘制、离线重开与热力图可读性。
- GitHub 的独立 Beta 分支包含源码和本交接文档；但本机未跟踪材料、浏览器 IndexedDB 样本、Codex Sites 账号权限和未公开的真实研究数据不会随 Git 同步。另一设备开发无需重做功能，现场样本如需迁移须经用户主动使用完整 JSON 备份／恢复。
- 不处理：analysis/、demo/、design-qa.md、已有 outputs/ 和研究文件。它们仍留在原位；没有收到删除或归档确认。
- 不适用：没有获准写入的平台长期记忆；本交接文档就是应共享的知识入口，不另造记忆副本。
