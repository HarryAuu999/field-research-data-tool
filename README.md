# AuNote

**从研究想法到数据洞察，让用户研究更简单。**

AuNote 是一款面向用户研究的轻量级 PWA 工具。你可以用自然语言或现有研究文档与 AI 协作设计问卷，再用 AuNote 在现场采集数据、随时查看简易分析，并导出 Excel 开展后续研究。

无需编程基础或自己部署服务器；支持添加到手机主屏幕，离线记录。**研究数据保存在本地设备，不通过 AuNote 的后端服务器上传。**

**[开始使用 AuNote ↗](https://harryauu999.github.io/field-research-data-tool/)** · [AI 问卷协作指南](docs/questionnaire-ai-guide.md) · [图片标注研究指南](docs/image-annotation-ai-guide.md)

## 从想法到分析

![AuNote 工作流程：AI 协作设计研究 → 现场数据采集 → 研究过程可视化 → 导出与深入分析](assets/aunote-workflow.svg)

先通过自然语言或文档与 AI 完善研究设计，再导入问卷进行现场采集；在研究过程中随时观察已收集数据的统计结果，最后导出 Excel 进行深入分析。

## 核心功能

### 灵活问卷：从自然语言开始

你不需要先学习 AuNote 的 JSON 格式。只需向 AI 说明研究目的，或提供已有问卷文档，就可以共同推敲研究问题、作答方式与适合的简易分析，再生成可导入问卷。

AuNote 支持导入、编辑与复用问卷。**AI 负责协作设计与生成文件；研究人员负责确认研究口径。** 并非所有特殊交互都已支持，AI 应先检查[当前能力边界](docs/questionnaire-template.md#当前能力边界)。

### 为现场采集设计

采用面向手机的逐题填写流程，支持离线使用、草稿保存、问卷编辑，以及历史样本查看与修改。编辑保存后，已有样本继续归属原问卷。

### 可用性测试

按任务记录用时、操作成功或失败，以及误触、犹豫等现场观察。简易分析可汇总任务成功率、成功用时中位数和主观评分。配对测试可交替分配 A→B、B→A 顺序，独立样本问卷可在第一页选择样品，并按样品查看汇总。

### 图片点位、范围与热力图

在自定义底图上点选或涂画位置，记录接触范围、疼痛区域、主观压力感分布等空间信息；支持连续补画和可选的双等级标注。

AuNote 可以把不同参与者在相同底图上的标注叠加为**人数热力图**，展示哪些区域被更多人标记，而不是把同一个人重复画的笔数算作多个人。

没有合适的底图？可以提供已有图片，也可以与外部 AI 协作设计、生成适合标注的底图。可参考[AI 图片标注研究指南](docs/image-annotation-ai-guide.md)和项目内置的[产品与耳部接触与疼痛范围研究示例](examples/ear-image-range-test.json)。

**简易分析图示：耳部接触范围热力图。** 使用通用耳侧底图和 24 份程序生成的模拟标注。数据并非真实研究结果，仅供参考。

<img src="docs/images/demo-contact-heatmap.png" width="480" alt="模拟数据示例：耳部接触范围热力图，连续色标为 0 至 24 人，最高重合 23 人">

### 研究过程中随时查看分析

不必等收集完全部样本：可以随时打开已配置的简易分析，在同一份问卷中查看数值分布、描述性统计、评分与选择题比例，以及图片标注人数热力图，辅助观察研究进展。

Excel 导出保留结构化原始标注数据；可用[离线热力图分析工具](docs/image-range-heatmap-analysis.md)重新生成可视化，并按需要进一步调整分析与出图。

### 图片角度采集与分布

在固定底图上调整方向线，记录佩戴倾角或产品方向；用极坐标直方图和描述性统计观察多人角度分布。可与数值统计、选项频数和图片热力图在同一份问卷中并存。AI遇到适合的研究需求应主动建议，先确认底图、圆心与角度定义；见[图片角度配置与分析指南](docs/image-angle-preview.md)。[单题测试问卷](examples/ear-image-angle-test.json)仅供手动导入，不随更新自动加入问卷库。

**简易分析图示：C 桥佩戴角度分布。** 使用通用耳侧底图和 14 个为展示编制的模拟角度值。数据并非真实研究结果，仅供参考。

<img src="docs/images/demo-angle-analysis.png" width="480" alt="模拟数据示例：C 桥佩戴角度极坐标直方图，附样本数、平均数、中位数与标准差">

### 本地优先，数据由你掌控

AuNote 不要求账户，也不依赖后端业务服务器保存问卷数据。问卷、草稿、样本和简易分析在设备本地处理；支持导出单个 Excel 文件与完整 JSON 备份。

**重要提醒：** 不同设备不会自动同步；Safari 页面与安装到主屏幕后的 PWA 可能有独立的存储空间。请始终从同一个入口记录，并定期导出备份。通过外部 AI 处理问卷资料时，仍应遵守相应服务的隐私要求。

## 快速开始

1. 在手机打开 **[AuNote](https://harryauu999.github.io/field-research-data-tool/)**。首次使用请联网加载；建议添加到主屏幕。
2. 使用内置示例问卷，或者请 AI 生成 JSON 和 HTML 预览。先在电脑上核对题目和流程，确认后再将 JSON 导入手机上的 AuNote。见[AI 问卷转换指南](docs/questionnaire-ai-guide.md#14-电脑上预览问卷)。
3. 开始采集，按需保存草稿、检查样本及查看简易分析。
4. 导出 Excel 进行后续分析；定期导出完整 JSON 用于备份与恢复。

## 指南与示例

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
