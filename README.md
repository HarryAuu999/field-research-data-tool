# AuNote

**简体中文** · [English](README.en.md)

**从研究想法到数据洞察，让用户研究更简单。**

AuNote 是一款面向用户研究的轻量级 PWA 工具。你可以用自然语言或现有研究文档与 AI 协作设计问卷，再用 AuNote 在现场采集数据、随时查看简易分析，并导出 Excel 开展后续研究。

无需编程基础或自建服务器。支持添加到手机主屏幕，离线记录。**研究数据保存在本地设备。**

**[开始使用 AuNote ↗](https://harryauu999.github.io/field-research-data-tool/)** · [AI 问卷协作指南](docs/questionnaire-ai-guide.md) · [图片标注研究指南](docs/image-annotation-ai-guide.md)

应用跟随浏览器首选语言。中文环境显示简体中文，其他语言环境显示英文。更改语言后重新打开即可。自己导入的问卷和填写内容保留原文。

## 从想法到分析

<img src="assets/aunote-workflow.svg" width="560" alt="AuNote 工作流：让 AI 协助设计研究、预览并导入问卷、边采集边看简易分析、导出 Excel 深入分析">

1. **让 AI 协助设计研究。** 把下方提示词发给你常用的 AI。用自然语言描述研究目标和想解决的问题，或上传已有的 Word、TXT、可提取文字的 PDF 等研究文档。
2. **生成、预览并导入问卷。** AI 会协助生成 AuNote 可导入的 JSON 问卷和配套 HTML。先在电脑打开 HTML 核对题目和流程，确认后导入 JSON 开始采集。问卷可组合任务计时、人体接触范围标注、角度记录、选择、填空和主观评分等题型。
3. **在采集过程中看数据。** 问卷配置了简易分析时，从 AuNote 主页点「简易分析」，随采集进度查看成功率、评分、分布或接触范围热力图。
4. **导出 Excel，交给 AI 深入分析。** 把 Excel 和你想回答的问题一起发给 AI，例如比较两款遥控器的完成时间，或找出最容易失败的任务。

**复制给你的 AI**

```text
请先阅读 AuNote 项目的 README 和 AI 问卷转换指南。
https://github.com/HarryAuu999/field-research-data-tool

我会描述研究目标或上传研究文档。请和我确认该问什么、怎么记录、需要哪些简易分析。
确认后，请交付 AuNote 可导入的 JSON 问卷和对应的 HTML 预览，供我在电脑上先检查。
```

## 核心功能

### 灵活问卷：从自然语言开始

你不需要先学习 AuNote 的 JSON 格式。只需向 AI 说明研究目的，或提供已有问卷文档，就可以共同推敲研究问题、作答方式与适合的简易分析，再生成可导入问卷。

AuNote 支持导入、编辑与复用问卷。**AI 负责协作设计与生成文件；研究人员负责确认研究口径。** 并非所有特殊交互都已支持，AI 应先检查[当前能力边界](docs/questionnaire-template.md#当前能力边界)。

### 为现场采集设计

采用面向手机的逐题填写流程，支持离线使用、草稿保存、问卷编辑，以及历史样本查看与修改。已有样本时，编辑题目可确认保存为新版本。点击问卷管理中的信息按钮，在概览里选择版本并点击「选择此问卷」，即可分别查看、分析和导出各版样本。

### 可用性测试

每个操作任务可以单独设为一道计时题。例如，请参与者用 A 遥控器设定 1 小时后关机。点「启动」开始计时，操作结束后点「结束」，再记录成功或失败。再次启动会累加用时，点「复位」可重新计时。误触、犹豫和求助可以用快捷标签记录，也可以补充文字。

可以分开记录直觉操作和学习后操作。简易分析可查看各任务的成功率、成功用时中位数和主观评分。配对测试可交替分配 A→B、B→A 的任务顺序。独立样本可在第一页选择样品，再按样品查看汇总。

<img src="docs/images/timed-task-example.png" width="360" alt="计时任务页面：用 A 遥控器设定 1 小时后关机，记录用时、结果和特殊行为">

### 图片点位、范围与热力图

在自定义底图上点选或涂画位置，记录接触范围、疼痛区域、主观压力感分布等空间信息；支持连续补画和可选的双等级标注。

AuNote 可以把不同参与者在相同底图上的标注叠加为**人数热力图**，展示哪些区域被更多人标记，而不是把同一个人重复画的笔数算作多个人。

没有合适的底图？可以提供已有图片，也可以与外部 AI 协作设计、生成适合标注的底图。可参考[AI 图片标注研究指南](docs/image-annotation-ai-guide.md)和项目内置的[产品与耳部接触与疼痛范围研究示例](examples/ear-image-range-test.json)。

**简易分析示例 · 耳部接触范围热力图。** 这张图汇总了 9 份模拟侧面标注，仅供演示，色标表示同一区域的标注人数，最高重合 9 人。

<img src="docs/images/contact-heatmap-example.jpg" width="360" alt="耳部接触范围人数热力图，9 份标注，色标 0–9 人，最高重合 9 人">

### 研究过程中随时查看分析

不必等收集完全部样本：可以随时打开已配置的简易分析，在同一份问卷中查看数值分布、描述性统计、评分与选择题比例，以及图片标注人数热力图，辅助观察研究进展。

Excel 导出保留结构化原始标注数据；可用[离线热力图分析工具](docs/image-range-heatmap-analysis.md)重新生成可视化，并按需要进一步调整分析与出图。

### 图片角度采集与分布

在固定底图上调整方向线，记录佩戴倾角或产品方向；用极坐标直方图和描述性统计观察多人角度分布。可与数值统计、选项频数和图片热力图在同一份问卷中并存。AI遇到适合的研究需求应主动建议，先确认底图、圆心与角度定义；见[图片角度配置与分析指南](docs/image-angle-preview.md)。[单题测试问卷](examples/ear-image-angle-test.json)仅供手动导入，不随更新自动加入问卷库。

**简易分析图示：C 桥佩戴角度分布。** 使用通用耳侧底图和 14 个为展示编制的模拟角度值。数据并非真实研究结果，仅供参考。

<img src="docs/images/demo-angle-analysis.png" width="480" alt="模拟数据示例：C 桥佩戴角度极坐标直方图，附样本数、平均数、中位数与标准差">

### 本地优先，数据由你掌控

AuNote 无需账户。问卷、草稿、样本和简易分析在设备本地处理。可以导出单份问卷的 Excel 数据或完整 JSON 备份。

**重要提醒：** 不同设备不会自动同步；Safari 页面与安装到主屏幕后的 PWA 可能有独立的存储空间。请始终从同一个入口记录，并定期导出备份。通过外部 AI 处理问卷资料时，仍应遵守相应服务的隐私要求。

## 快速开始

1. 在手机打开 **[AuNote](https://harryauu999.github.io/field-research-data-tool/)**。首次使用请联网加载；建议添加到主屏幕。
2. 使用内置示例问卷，或者请 AI 生成 JSON 和 HTML 预览。先在电脑上核对题目和流程，确认后再将 JSON 导入手机上的 AuNote。见[AI 问卷转换指南](docs/questionnaire-ai-guide.md#14-电脑上预览问卷)。
3. 开始采集，按需保存草稿、检查样本及查看简易分析。
4. 导出 Excel 进行后续分析；定期导出完整 JSON 用于备份与恢复。

## 指南与示例

[英文入门指南](docs/quick-start.en.md) · [英文示例问卷](examples/headphone-fit.en.json)

| 我想做什么 | 从这里开始 |
| --- | --- |
| 向 AI 描述研究目标，生成 AuNote 问卷 | [AI 问卷转换指南](docs/questionnaire-ai-guide.md) |
| 试用任务计时、成功率和主观评分 | [A/B 风扇遥控器问卷](examples/fan-remote-ab-usability.json) · [独立样本问卷](examples/fan-remote-independent-usability.json) |
| 确认问卷分析方案，并在导出数据后执行统计分析 | [人因研究统计分析指南](docs/statistical-analysis-guide.md) |
| 研究接触、疼痛、压力感等区域，需要底图或图片标注 | [AI 图片标注研究指南](docs/image-annotation-ai-guide.md) |
| 查找或贡献耳、手、足、人体通用底图 | [底图库目录](assets/base-images/README.md) · [贡献流程](CONTRIBUTING.md) |
| 生成冷静、清晰、适合标注的灰度底图 | [底图设计规范与生成 Prompt](prompts/annotation-base-image.md) |
| 了解题型、JSON 字段和当前限制 | [问卷格式说明](docs/questionnaire-template.md) |
| 采集角度、查看角度分布或从Excel复现 | [图片角度指南](docs/image-angle-preview.md) · [单题JSON](examples/ear-image-angle-test.json) |
| 参考产品与耳部接触与疼痛范围研究 | [示例问卷](examples/ear-image-range-test.json) |
| 使用导出 Excel 重现或进一步处理人数热力图 | [离线热力图分析指南](docs/image-range-heatmap-analysis.md) |
| 在本机开发、测试或继续维护项目 | [开发交接说明](docs/HANDOFF.md) · [协作规则](AGENTS.md) |

---

*AuNote · Field Research Data Tool*
