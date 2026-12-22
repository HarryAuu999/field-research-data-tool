# 问卷 JSON 模板说明

工具可以导入 `schemaVersion: 1` 的 JSON 问卷。导入以 `id + version` 检查重复，管理、样本和导出以问卷 ID 为单位。

## 最外层字段

```json
{
  "schemaVersion": 1,
  "id": "study-id",
  "version": "1.0",
  "title": "问卷名称",
  "description": "问卷说明",
  "recordLabelField": "participantName",
  "fields": []
}
```

- `id`：同一研究使用相同英文编号；
- `version`：不同版本使用不同版本号；
- `title`：手机首页显示的中文名称；
- `description`：问卷背景信息；首页显示前几行，问卷概览显示完整内容；
- `fields`：按填写顺序排列的问题。
- `recordLabelField`：可选；指定已记录样本列表中显示的姓名、编号或其他样本标识字段。

### 最外层字段参考

| 字段 | 必填 | 合法值与默认行为 | Excel Responses行为 |
| --- | --- | --- | --- |
| `schemaVersion` | 是 | 固定为整数 `1` | 不导出 |
| `id` | 是 | 非空字符串；同一研究的不同版本保持相同ID | 不导出 |
| `version` | 是 | 非空字符串；与`id`共同构成独立版本键 | 不导出 |
| `title` | 是 | 非空字符串 | 不导出 |
| `description` | 否 | 字符串，省略时不显示问卷背景 | 不导出 |
| `recordLabelField` | 否 | 必须引用一个非`section`题目的ID；优先用该答案作为样本名称。省略时依次查找ID为`name`、姓名类短文字、第一道短文字题 | 不改变Excel Responses |
| `fields` | 是 | 至少一项；默认按数组顺序显示和导出 | 决定答案列顺序 |
| `comparisonOrder` | 否 | `"alternate"`，按参与者交替显示 A 和 B 方案 | Responses 末列记录测试顺序 |
| `sampleGroupField` | 否 | 独立样本的分组题 ID，指向独立第一页的必填单选题 | Responses 包含该题的样品列 |
| `analysis` | 否 | 单个简易分析配置 | 不改变Excel Responses |

应用保存问卷后会添加`key`和`importedAt`内部元数据。创建导入JSON时不要自行填写它们。

## 手机内编辑与版本

- 问卷概览同时是编辑入口：轻点标题或问题进行修改；点击加号后从弹窗选择题型；也可以删除和长按排序问题；
- 基础问题可以在编辑页切换题型；问题名称、说明和必填状态会保留，原题型的选项、单位或评分设置会在确认后重置；用于简易分析的字段和专用交互题不能切换题型；
- 单个问题只有点击「完成」才写入问卷修改稿。未保存问卷时，离开问卷概览会提醒；
- 「保存问卷」在没有样本时直接保存。已有样本时，修改题目后须确认保存新版本。只改问卷标题或背景仍可原版保存。「另存为副本」使用独立 ID。
- 同一 ID 在问卷管理中显示一行，汇总各版本的记录数。点击信息按钮进入概览，切换版本后点「选择此问卷」。每版单独显示样本、草稿、简易分析和 Excel。删除只影响确认框注明的版本。
- 存在未完成的填写草稿时，先处理草稿再保存问卷修改；
- 图片和专用交互题会被保留，但当前通用编辑器不修改其内部结构。

## 支持的题型

- `shortText`：短文字；
- `longText`：长文字；
- `number`：数字，`integer: true` 时只接受整数；
- `repeatedNumber`：同一道题填写多次数字，可设置最多次数和最少填写数量；
- `singleChoice`：单选；
- `multiChoice`：多选；
- `rating`：评分；
- `timedTask`：每页一个计时任务，记录用时、成功／失败和特殊行为；
- `imageRange`：在图片上自由涂画范围；仅由 JSON 配置，手机内编辑器不配置内部参数；
- `imageAngle`：在固定图片上调节方向线并记录角度；JSON配置、独占一页，手机内编辑器只读预览；
- `section`：只显示标题或说明，不导出答案。

所有问题均使用唯一的 `id`，并可设置 `required: true` 或 `false`。

## 问题通用字段

| 字段 | 必填 | 适用题型 | 默认行为与合法值 | Excel Responses行为 |
| --- | --- | --- | --- | --- |
| `id` | 是 | 全部 | 问卷内唯一的非空字符串；发布后不要复用或随意更名 | 用于对应答案，不直接作为表头 |
| `type` | 是 | 全部 | 上述题型之一 | 决定导出格式 |
| `label` | 是 | 全部 | 非空字符串；问题文字或分节标题 | 非`section`题型作为列标题 |
| `description` | 否 | 全部 | 补充说明；省略时不显示 | 不导出 |
| `required` | 否 | 除`section`外 | 布尔值，省略等同`false` | 不改变格式；只影响保存前校验 |
| `page` | 否 | 除`imageRange`、`imageAngle`、`timedTask`外 | 非空字符串；连续相邻题目使用相同值时显示在同一页，省略时该题独占一页 | 不改变Excel Responses |
| `placeholder` | 否 | `shortText`、`longText`、`number`、`repeatedNumber` | 输入框内的短提示；省略为空 | 不导出 |
| `unit` | 否 | `number`、`repeatedNumber` | 如`mm`、`岁`；省略时不显示单位 | 进入Excel Responses列标题，不重复写入每个单元格 |
| `integer` | 否 | `number`、`repeatedNumber` | 布尔值；`true`只接受非负整数，省略/`false`接受非负整数或小数 | 数值原样导出 |
| `image` | `imageRange`、`imageAngle`必填，其余可选 | 全部 | 普通图片`{src, alt}`；两种专用图片题还必须有原图`width`、`height` | 图片本身不导出；范围坐标进入Annotations，角度几何配置进入AngleFields |
| `angle` | `imageAngle`必填 | `imageAngle` | 圆心、基准方向、旋转方向、范围、步长及半径，见图片角度一节 | 配置进入AngleFields，答案在Responses为数值度数 |

AuNote当前数字输入接受非负十进制数，不接受负号、指数记法或千位分隔符。

## 样本名称与多题同页

样本列表不是按题目文字猜姓名。推荐显式设置`recordLabelField`：

```json
{
  "recordLabelField": "participantName",
  "fields": [
    { "id": "participantName", "type": "shortText", "label": "姓名" }
  ]
}
```

需要把相邻题目放在同一页时，为它们设置同一个`page`。没有`page`的题仍保持一页一题：

```json
[
  { "id": "participantName", "type": "shortText", "label": "姓名", "page": "participantInfo" },
  { "id": "age", "type": "number", "label": "年龄", "integer": true, "page": "participantInfo" },
  { "id": "comments", "type": "longText", "label": "其他反馈" }
]
```

`page`只控制手机填写布局，不合并答案、不改变字段ID、保存结构或Excel Responses列。当前手机问卷编辑器不提供该配置入口；需要在问卷JSON中由人工或AI生成。

## 当前能力边界

AI转换问卷时必须同时检查题目内容和布局、交互、校验、分析要求。JSON通过Schema只代表结构合法，不代表原问卷所有研究要求都已实现。

| 原始要求 | 当前支持状态 | 说明 |
| --- | --- | --- |
| 默认逐题显示 | 支持 | 未配置`page`时每题独占一页 |
| 两道或多道题同页 | 支持 | 连续相邻题目设置相同`page` |
| 自定义分页 | 支持基础分页 | `page`可组织连续题目的页面；没有复杂页面条件或动态分页 |
| 标题、说明和视觉分组 | 支持 | 使用`section`；与相邻题设置相同`page`时可同页显示 |
| 矩阵题 | 不支持 | 经用户确认后可拆成多道题，但交互不再是矩阵 |
| 条件跳题、题目联动 | 不支持 | 字段默认按固定顺序显示 |
| A/B 方案顺序平衡 | 支持 | 显式配置 `comparisonOrder: "alternate"`，按参与者交替整组方案 |
| 排序题 | 不支持 | 问卷编辑器的题目排序不等于参与者作答排序题 |
| 日期、文件上传、签名 | 不支持 | 当前没有对应题型 |
| 静态图片 | 支持 | 使用内嵌data URI；内置资源可用`./assets/` |
| 图片上自由涂画范围 | 支持 | 使用`imageRange`，记录归一化笔画；底图必须内嵌或随应用缓存；可按明确配置显示人数热力图，但尚无路径约束 |
| 图片上的二维角度与分布 | 支持 | `imageAngle`，限定跨度≤180°；`angleDistribution`统计，不支持360°环绕或3D姿态 |
| 图片点选、沿指定曲线吸附 | 不支持 | `imageRange`不是点选或路径吸附，不能自动限制在红色轮廓上 |
| 非负整数或小数输入 | 支持 | `number`及`integer`控制整数/小数；不接受负数和科学计数法 |
| 数字最小值、最大值 | 不支持强制校验 | 可在`description`保留口径，但不能阻止越界输入 |
| 小数位数、固定步长 | 不支持强制校验 | 可提示用户，但JSON没有精度或步长配置 |
| 连续整数评分按钮 | 支持 | 使用`rating`的整数`min`至`max` |
| 重复测量 | 支持 | `repeatedNumber`支持2至10次及`minEntries` |
| 描述性统计和数字分布 | 支持 | `number`和`repeatedNumber`可用`analysis`或新版`analyses`配置 |
| 评分/选择题频数 | 支持 | `rating`、`singleChoice`、`multiChoice`可配置`categoricalFrequency`，显示每个选项人数与比例 |
| 同问卷混合分析 | 支持 | 使用`analyses`数组组合数字、类别和图片分析；旧`analysis`仍兼容 |
| A/B 差异比较 | 支持配对设计 | 问卷明确配置 `pairedTTest` 时，比较同一份样本记录中的 A、B 评分或数值 |
| 可用性任务用时与成败 | 支持计时任务 | 使用 `timedTask` 单独占页。可配置 `timedTaskSummary` 汇总各题成功率与成功用时 |

遇到部分支持或不支持的要求时，应在生成JSON之前向用户说明降级方式。不得用未定义的`warnings`、`unsupportedRequirements`、`conversionNotes`、`group`、`samePage`或`displayTogether`等字段保存提醒。

## 各题型字段与Excel Responses

### 独立样本分组

每位参与者只测试一种样品时，可在同一份问卷采集共用任务或题目。把 `sampleGroupField` 设为第一道题的 ID，例如 `"sample"`。该题须是独占第一页的必填 `singleChoice`，各选项用稳定的 ID 及样品名，可配置两款或更多。填写者先选样品，再继续答题。选择按普通答案存入草稿与记录，Excel Responses 中以题名作为样品列标题。

简易分析提供「查看样品」选择器。切换后按该样品的记录计算已配置的指标，并显示该组记录数。无法匹配现有样品的旧记录显示在「未分组」中。示例见[风扇遥控器独立样本测试](../examples/fan-remote-independent-usability.json)。

### A/B 交替顺序

需要两款方案轮换测试顺序时，在顶层设置 `comparisonOrder: "alternate"`，并给归属方案的题目设置 `variant: "A"` 或 `"B"`。相邻的单方案页构成一个交替阶段。用公共题、A/B 同页或不同的 `comparisonBlock` 值分隔阶段。每个交替阶段都包含 A 和 B，方案内部顺序沿用字段数组。

配对可用性测试默认先完成两款的直觉操作，再安排公共的统一学习说明页，随后做两款的学习后操作。例如先配置 `comparisonBlock: "first"`，接着放统一学习说明，再配置 `comparisonBlock: "learned"`。每位参与者在各阶段沿用同一分配顺序。「AB 随机」出现在主页、问卷管理和概览，表示已配置交替分配。题名与标记中的 A 用橙黄色粗体，B 用紫色粗体。

要把同一指标的 A、B 评分放在同一页，将两题连续排列并使用相同的 `page`，分别设置 `variant: "A"` 和 `variant: "B"`，两题均省略 `comparisonBlock`。该页的位置和页内题目顺序沿用字段数组。见 [A/B 遥控器可用性测试示例](../examples/fan-remote-ab-usability.json)。

同一设备上，新建填写时依次分配 A→B、B→A。草稿保留分配结果，继续填写沿用原顺序。已开始的填写会占用一次分配，废弃草稿后下一份继续轮换。Excel 仍按固定字段 ID 对应列，末列「测试顺序」记录该份样本的实际顺序。

### 计时任务（timedTask）

每道计时任务独占一页，省略 `page`。用 `label`填写任务名称，`description`可补充任务描述。选填的 `stage`用于标出测试阶段，`eventLabels`用于配置快捷行为，每个标签须为独立、不重复的单行文字。点击标签后，行为会追加到可编辑的特殊记录框，并标为已记录。计时中添加的行为同时记录时间点。从记录框移除该条记录后，可以再次选用该标签。

```json
{
  "id": "play-first",
  "type": "timedTask",
  "label": "播放音乐",
  "stage": "直觉操作",
  "eventLabels": ["误触", "犹豫", "求助"],
  "required": true
}
```

结束计时后选择成功或失败。再次点击启动时，从已记录的用时继续累加，停止期间不计时。可跳过的题可以留空，已开始填写的任务需完成计时和结果。刷新或重开页面会中断正在计时的这一段，已结束的各段用时仍可继续累加。复位清除用时和结果，保留文字记录。Excel 的 Responses 将每个任务拆成用时（秒，数值列）、操作结果和特殊记录三列。

需要简易分析时，在 `analysis` 或 `analyses` 中配置 `{ "type": "timedTaskSummary", "fields": [{ "id": "play-first" }] }`。成功率以该任务具有有效用时及结果的记录为分母，耗时中位数只取成功完成的记录。不同阶段配置为不同题，可分别查看。可导入[风扇遥控器 A/B 可用性测试示例](../examples/fan-remote-ab-usability.json)体验完整流程。

有主观打分时，可以再配置 `{ "type": "scoreSummary", "fields": [{ "id": "satisfaction" }] }`。每题单独显示平均分、中位数和有效人数。整数评分用 `rating`，允许输入小数的评分可用 `number`。空白、「无法判断」及无效数值不计入。

| 题型 | 专用字段 | 默认行为与合法值 | Excel Responses行为 |
| --- | --- | --- | --- |
| `shortText` | `allowAnonymous`、`anonymousLabel` | `allowAnonymous`省略为`false`；开启后可勾选匿名，`anonymousLabel`省略显示“匿名” | 一列；匿名答案导出“匿名” |
| `longText` | `allowAnonymous`、`anonymousLabel` | 多行文字；导入JSON可开启匿名（手机内编辑器当前只为短文字显示匿名开关） | 一列；匿名答案导出“匿名”，否则保留文本内容 |
| `number` | `unit`、`integer`、`placeholder` | 单个数字 | 一列；表头可含单位，答案保留原输入 |
| `repeatedNumber` | `repeatCount`、`minEntries`、`unit`、`integer`、`placeholder` | `repeatCount`必填且为2～10；`minEntries`省略时，必填题为1、非必填题为0 | 每次测量各一列，另加平均值和最大差值列 |
| `singleChoice` | `options` | 至少一个选项 | 一列，导出选项`label`；补充文字格式为“选项：文字” |
| `multiChoice` | `options` | 至少一个选项 | 一列；多个选项用中文分号`；`连接 |
| `rating` | `min`、`max`、`unknownOption`、`labels` | `min`与`max`必须为整数且`min < max`；只能选择整数档位 | 一列，导出整数分值或未知选项文字 |
| `imageRange` | `image`、`view`、`annotationType`、`brushSize`、`levels`、`questionNumber` | 每题独占一页；底图宽高为原图像素；笔刷相对图片宽度，`0 < brushSize ≤ 0.2`；`levels`为1或2档连续ID；可选正整数`questionNumber`让多个视图共用研究问题编号 | Responses列显示已标注笔数；原始笔画坐标进入Annotations |
| `section` | 无 | 仅组织标题与说明，忽略`required` | 不生成Excel Responses列 |

### 选项对象

`singleChoice`和`multiChoice`的每个`options`成员都必须包含题内唯一的非空字符串`id`和非空`label`。请使用 `"1"` 或 `"a"` 等字符串。

- `exclusive`：仅用于`multiChoice`，布尔值，省略为`false`；选中`true`的选项会取消其他选择，选择其他项也会取消它；
- `textInput`：单选或多选均可用，选择该项后出现补充文字输入框；
- `textInput.label`：可选，补充输入的可访问名称/校验提示；
- `textInput.placeholder`：可选，补充输入框提示；
- `textInput.required`：可选布尔值，省略为`false`；只在该选项被选中时生效。

## 重复数字

```json
{
  "id": "thickness",
  "type": "repeatedNumber",
  "label": "厚度",
  "required": true,
  "repeatCount": 3,
  "minEntries": 1,
  "unit": "mm",
  "placeholder": "输入读数"
}
```

- `repeatCount`：页面显示的输入框数量，目前允许2至10个；
- `minEntries`：必填题至少为 1，不能超过 repeatCount。选填题可整题留空，开始填写后才检查最少次数。本例允许只填1次、2次或完整填写3次；
- `integer`：可选；`true`时每次只接受整数，省略时允许小数；
- 必须从第1次开始按顺序填写，不能跳过中间一次；
- Excel Responses会分别导出每次原始值、平均值和最大差值；只有1个数据时，最大差值留空。

## 单选与“其他”文字

```json
{
  "id": "habit",
  "type": "singleChoice",
  "label": "佩戴习惯",
  "required": false,
  "options": [
    { "id": "a", "label": "水平" },
    {
      "id": "other",
      "label": "其他",
      "textInput": {
        "label": "请说明",
        "placeholder": "输入其他情况",
        "required": true
      }
    }
  ]
}
```

Excel Responses中会导出为一个答案，例如：`其他：接近垂直佩戴`。

## 多选

```json
{
  "id": "locations",
  "type": "multiChoice",
  "label": "不适位置",
  "required": false,
  "options": [
    { "id": "p1", "label": "点位1" },
    { "id": "p2", "label": "点位2" },
    { "id": "none", "label": "无", "exclusive": true }
  ]
}
```

带有 `exclusive: true` 的选项会与其他选项互斥。多个选择在Excel Responses中使用中文分号连接。

## 评分

```json
{
  "id": "score",
  "type": "rating",
  "label": "评分",
  "required": false,
  "min": 1,
  "max": 5,
  "unknownOption": { "id": "unknown", "label": "无法判断" },
  "labels": {
    "1": { "short": "很低", "help": "1分的解释" },
    "5": { "short": "很高", "help": "5分的解释" }
  }
}
```

Excel Responses的同一列中保存 `1`～`5` 或文字“无法判断”。

- `unknownOption`可选，必须使用非数字字符串`id`（如 `"unknown"`）和非空`label`；
- `labels`可选，以分值字符串为键。每档的`short`在题干下方说明分值含义，`help`在选中该档后显示在同一说明区。分数按钮只显示数字。
- `rating`只生成从`min`到`max`的整数按钮，不支持3.2、3.5等连续小数评分。此类题应使用`number`。

## 图片

使用已随PWA发布并离线缓存的默认底图时，直接引用准确的`./assets/...`路径，不重复内嵌；自定义底图使用`data:image/...;base64,...`内嵌，保证离线可用且不上传公共项目。例如：

```json
{
  "image": {
    "src": "data:image/png;base64,这里是图片内容",
    "alt": "图片说明"
  }
}
```

`image.src`必填；`image.alt`建议填写，无障碍文本省略时回退为题目标题。所有问卷均可引用随应用发布并缓存的`./assets/...`文件，不仅限于出厂问卷；仓库里存在但未部署缓存的文件不可直接引用。外部网页图片地址会被拒绝，避免现场离线后无法显示。普通图片只在题目页显示，不进入Excel Responses。

### 图片范围标注 `imageRange`

Excel的`Annotations.imageSrc`对内置图片保留路径，对内嵌图片仅写“嵌入图片（见问卷JSON）”，不逐点复制图片编码。分析时按`questionId`从原始问卷JSON的`fields[].image`取得同一底图；坐标、尺寸、画笔大小和等级仍正常导出。

参见 [耳挂耳机接触与疼痛范围记录](../examples/ear-image-range-test.json)。此题型用于直接在底图上自由涂画范围，点按也可记录很小的范围；鼠标或手指笔画以相对原图宽高的归一化坐标（0～1）记录，重绘不提高同等级颜色强度。它必须独占一页，不能设置`page`。可撤销本页最后一笔；确认“清除所有标记”后会清除本页全部等级，且不能用撤销恢复。

`view`和`annotationType`是研究者提供的稳定字符串（如`side`、`contact`）；`brushSize`是相对原图宽度的正数，不超过0.2；`levels`必须为1或2个对象，ID从1连续编号，标签由研究者提供。`image`必须包含`src`、原图`width`、原图`height`，并建议提供`alt`。普通导入问卷若引用图片应使用内嵌`data:image/...`；只有资源已随AuNote一起缓存时才能使用`./assets/...`。本地测试问卷使用已内置的三张耳图。

答案保存在原有`answers[fieldId]`下：

```json
{ "version": 1, "strokes": [{ "id": "uuid", "annotationType": "pain", "level": 2, "brushSize": 0.027, "points": [[0.5, 0.4], [0.51, 0.42]] }] }
```

Excel只导出一个XLSX文件。`Responses`保持原有记录编号、时间和每题答案列；`Annotations`逐点导出`sampleId`、`recordNumber`、`questionId`、`view`、`annotationType`、`level`、`strokeId`、`pointOrder`、`normalizedX`、`normalizedY`、`brushSize`、`imageSrc`、`imageWidth`、`imageHeight`。未标注的题没有坐标行。可按相同`sampleId + questionId + strokeId`和`pointOrder`重建原始笔画，并按所需分辨率重新栅格化；同等级各笔画应做集合并集，不把同一参与者反复划过的区域当作更高疼痛等级。

填写页按上一题／下一题切换，每张底图独占一页。画笔滑块设定之后新笔画的宽度，宽度随每笔保存；正式版 V1.4.3 在笔画结束时按图片宽度的0.15%固定容差简化坐标，界面不提供容差设置。撤销只移除当前页的最后一笔；“清除所有标记”经确认后清除当前页全部等级，不影响其他图片页。已有未简化笔画无需迁移，仍可显示和分析。

### 图片角度 `imageAngle` / `angleDistribution`

字段必须包含 `image: {src, width, height}` 与 `angle: {center, zeroDegrees, rotation, min, max, step, radius}`。配置、默认行为和复现公式见[图片角度指南](image-angle-preview.md)，完整示例见[单题问卷](../examples/ear-image-angle-test.json)。所有几何参数必填，无隐式耳朵默认值；`required`省略为false，未选择为空，0°不能当缺失值。专用题独占一页，不允许`page`。

`angleDistribution`配置为 `{"type":"angleDistribution","binWidth":10,"fields":[{"id":"wearAngle","label":"角度分布"}]}`，只引用`imageAngle`题；`label`可省略。组距必填、正数、须等分角度范围，最多180组。基础统计与Min、Max、P5/P10/P25/P75/P90/P95由模块内置，不支持为此类型配置`aggregation`、`statistics`或`percentiles`。它可与其他分析共存于`analyses`数组，旧单对象`analysis`也兼容。

Excel的Responses保留每份样本的数值角度，表头注明度；AngleFields另存每题底图与几何参数，Annotations仍保存范围标注。普通数字题依然只接收非负数；角度题可按明确配置接收负值。

## 可选的简易分析

### 双侧配对 t 检验

仅在问卷明确配置 `pairedTTest` 时显示。适用于同一位参与者分别回答 A、B，并将两道题存入同一份记录。每组比较使用一个分析对象，可与其他模块并列。

```json
{
  "type": "pairedTTest",
  "fields": [{ "id": "comfortA" }, { "id": "comfortB" }]
}
```

按 A、B 顺序配置两道不同的 `rating` 或两道不同的 `number` 题。评分须使用相同量表，数字须使用相同单位。可在每项中填写 `label` 来覆盖显示名称。计算 B−A 的平均差、95% 置信区间、有效配对数和双侧 p 值，按 `p < 0.05` 显示统计显著性。任一题缺答或无法判断则排除该对，0 是有效数值。配对不足 2 组或差值无可估计变异时无法计算检验。统计显著性不能单独说明实际效果或因果关系。独立样本、单样本和多重比较校正目前不支持。参见 [A/B 舒适度示例](../examples/paired-t-test.json)。

### 分析配置与组合

新版问卷建议使用 **`analyses` 数组**，把一个或多个分析模块并列配置；历史问卷继续使用的单对象 `analysis` 完全兼容。两者互斥，不能同时写在同一份问卷中。

例如将耳厚、舒适度和接触区域放在同一份问卷里（仅展示分析配置，字段 ID 必须在 `fields` 中实际存在）：

```json
{
  "analyses": [
    { "type": "descriptiveDistribution", "aggregation": "participantMean", "fields": [{ "id": "earThickness" }] },
    { "type": "categoricalFrequency", "fields": [{ "id": "comfort" }, { "id": "preference" }] },
    { "type": "imageRangeHeatmap", "fields": [{ "id": "contactSide" }] }
  ]
}
```

`categoricalFrequency` 接受 `rating`、`singleChoice` 和 `multiChoice`：按题统计每个选项的人数与百分比，分母为该题有效作答人数。多选题每人对同一选项最多计一次、各选项比例之和可以大于 100%。按含义筛选研究指标，不要将编号和姓名强行放进图表。


简易分析是某一份问卷的可选能力。**AI 转换问卷时，应主动提出与研究目标匹配的分析建议，取得用户同意后配置**，并说明收到数据后的电脑端分析安排。用户已有明确要求时沿用授权。判断规则见 [AI 问卷转换指南](questionnaire-ai-guide.md)和[完整分析工作流](statistical-analysis-guide.md#从研究目的到电脑端分析的工作流)。数字分析引用`number`或`repeatedNumber`题。旧版`distribution`配置继续有效：

```json
{
  "analysis": {
    "type": "distribution",
    "aggregation": "participantMean",
    "percentiles": [20, 50, 80],
    "fields": [
      { "id": "horizontalThickness", "label": "水平位置耳厚分布", "theme": "blue" },
      { "id": "tiltedThickness", "label": "倾斜位置耳厚分布", "theme": "orange" }
    ]
  }
}
```

- `participantMean`：同一参与者的重复测量先计算平均值，然后该参与者只计入一次；
- `binWidth`：可选。默认不填写，AuNote会按每个字段的实际数据自动计算直方图区间宽度；只有研究负责人明确要求固定间距时，才填写一个大于0的数字（例如`0.5`）。这项设置不会显示为调查员操作开关；
- `percentiles`：需要显示的百分位，数值必须在0至100之间；
- `fields`：只能引用当前问卷内的`number`或`repeatedNumber`字段；
- `theme`：目前可使用`blue`或`orange`。

新问卷建议使用更明确的`descriptiveDistribution`，可按需指定统计项：

```json
{
  "analysis": {
    "type": "descriptiveDistribution",
    "aggregation": "participantMean",
    "statistics": ["count", "mean", "median", "mode", "min", "max", "sd", "q1", "q3"],
    "percentiles": [20, 50, 80],
    "binWidth": 0.5,
    "fields": [
      { "id": "exampleScore", "label": "示例评分", "theme": "blue" }
    ]
  }
}
```

- `type`：必填；数字分析可用旧版`distribution`或新版`descriptiveDistribution`；图片分析可用`imageRangeHeatmap`；
- `aggregation`：必填；当前唯一合法值为`participantMean`。`repeatedNumber`会先计算每名参与者的有效重复值平均数，`number`每条有效记录直接计为一个样本；
- `statistics`：`descriptiveDistribution`可选；省略时显示全部9项。合法值为`count`、`mean`、`median`、`mode`、`min`、`max`、`sd`、`q1`、`q3`，不得重复；旧配置省略它也会显示全部描述性统计；
- `percentiles`：`distribution`必填，`descriptiveDistribution`可选；每项必须大于0且小于100；
- `binWidth`：可选正数；省略时按字段数据自动分箱；
- `fields`：必填非空数组。每项必须有`id`；`label`可覆盖题目标题；`theme`可为`blue`或`orange`；
- 样本标准差在只有一个有效样本时显示为“—”；所有值都只出现一次时显示“无明显众数”，并列众数会全部显示。
- `SD`使用样本标准差（分母为`N - 1`）；Q1、Q3及其他百分位采用基于排序位置`(N - 1) × p`的线性插值。

分布图会同时显示实际人数柱形、KDE数据平滑曲线和深灰虚线正态分布参考。自动分箱只根据该字段的数据计算，不会因为手机屏幕大小而减少柱子数量。

图片热力图也应由 AI 在理解研究目标、确认底图和标注题后**主动建议，取得同意后配置**。以下示例用于底图、视角和分析方案均已明确的问卷。

```json
{
  "analysis": {
    "type": "imageRangeHeatmap",
    "fields": [
      { "id": "contactSide", "label": "接触范围 · 侧面" },
      { "id": "painSide", "label": "疼痛区域 · 侧面" }
    ]
  }
}
```

`fields`只能引用当前问卷内的`imageRange`题，`label`可选。每张图及每个等级分别计算；每位参与者的同级笔画先合成一个二值范围，同一区域最多贡献1人，两级重叠时高等级优先。再按像素累计真实人数；仅显示层做柔化，原始笔画、计数和导出的坐标都不被改变。各图片使用统一的0至最多已标注人数色标，显示整数人数而非“少/多”。不同底图、视角和问卷版本不能直接混算。旧式单对象`analysis`一次只能表示一种分析类型；新版`analyses`数组可以同时显示数值分布、选择题频数、图片热力图与角度分布。所有分析均只基于有效样本，不改变导出的原始记录。

### AI 建议与配置的边界

- **值得主动建议**：研究中的数值指标，如耳厚、夹持力、有效的重复测量；以及需要汇总多人位置分布的图片范围标注。用户同意后配置对应模块。
- **无需默认分析**：姓名、样本编号、电话号码等标识字段；只在与抽样或研究目标有关时分析年龄等背景变量。
- **已支持类别频数**：`rating`、单选、多选题可加入`categoricalFrequency`，显示每档/每选项人数和比例；AI 无需更改原题型。
- **混合分析**：使用`analyses`把数值分布、选项频数、图片热力图和角度分布放在一起。旧`analysis`仍按原样可用，不必迁移；同一份问卷不能同时包含两个字段。
- **默认数字分析**：`descriptiveDistribution`结合`participantMean`和简洁的基础统计。没有研究者要求时，不自造百分位、固定组距、显著性判断或研究结论。
- **原题目保持克制**：题目说明只放真正必需的测量和作答口径；AI 的分析建议与限制放在交付说明中，而非写进题干、`description`或`placeholder`。

本规则仅改变**AI 生成 JSON 的建议行为**，没有改变 AuNote 当前程序支持的 schema 或统计计算能力。用户明确表示不需要简易分析、研究内容没有合适指标，或分析配置无法确认时，可以不写`analysis`。
