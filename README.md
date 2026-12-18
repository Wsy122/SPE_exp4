# SPE 线上训练（jsPsych 版）

第 1–5 天线上训练的浏览器版本，用来替换 `../exp_EEG/SPE_training.py`（PsychoPy）。
**每 trial 时序、刺激尺寸与指导语保持不变**，刺激尺寸与 py 版按像素逐一对应；
流程差异见「流程与 trial 数量」：第 1 天改为匹配任务 + 3 个选择任务，
第 1 天 2 组匹配、第 2 天 3 组匹配、第 3-4 天 4 组匹配、第 5 天 6 组匹配，每任务拆 block 且每块结束显示该组正确率与平均反应时，
RT > 3 s 反馈「太慢！（回答正确/错误）」。参考了 `../exp1/`、`../exp2/` 的 jsPsych 7 组织方式
（本地库、`index.html` 三段式脚本、URL 传参、数据本地下载），但刺激插件是重新实现的
（原因见下文）。

> **性别：两个阶段各自填写、各自保存。** 训练阶段由被试在本页的人口学表单里
> 自报一次，写入本浏览器 `localStorage` 与导出的 CSV/JSON，并决定本阶段「他/她」
> 标签；正式 EEG 阶段由被试在 `../exp_EEG/SPE_EEG.py` 的问卷里再填一次，写入
> `data/formal/demographics/`。两边**互不读取、互不核对**，也没有 id+sex 固定配对；
> 链接和 GUI 都不再预置性别。

## 目录

```
exp_training_jspsych/
├── index.html                      主页面：参数、timeline、数据导出
├── config.js                       参数镜像 exp_EEG/spe_logic.py 的 Config
├── conditions.js                   分组 / 拉丁方顺序 / 匹配 4 格 + 选择 8 格 / 2 block / 按天试次序列
├── instructions.js                 指导语文案（逐字取自 spe_tasks.py）+ 块反馈文案（取自 spe_common.py）
├── plugin-spe-rdk.js               自定义 RDK 插件：点阵 + ITI/注视/反应/反馈
├── plugin-spe-demographics.js      自定义人口学表单插件
├── verify_training.js              node 静态验证（参数、trial 数、尺寸）
├── jspsych-7.0/                    从 exp2 复制的 jsPsych 7.3.4 核心与必需插件
└── README.md
```

## 运行

**不要用 `file://` 直接双击**（部分浏览器会限制下载 / localStorage）。放到任意静态服务器：

```
cd exp_training_jspsych
python -m http.server 8000
# 浏览器打开 http://localhost:8000/index.html?id=12&day=1
```

线上部署时把整个目录丢到静态托管即可，无后端依赖。被试链接形如：
`https://your.site/spe/?id=12&day=1`（`day` 每天换成 1–5；**不需要带性别**）。

### URL 参数

| 参数 | 必填 | 默认 | 说明 |
|---|---|---|---|
| `id` | 是 | — | 被试编号 1–80（决定分组与任务顺序） |
| `day` | 是 | — | 训练天数 1–5（决定任务顺序轮换与 seed） |
| `scale` | 否 | `auto` | 尺寸模式：`auto` / `none` / `数字` / `deg`，见下节 |
| `pxperdeg` | 否 | — | `scale=deg` 时必填：当前屏幕每视角像素数 |
| `refpxperdeg` | 否 | `37.5` | 参考屏换算率（行为版注释 300px≈8°） |
| `fullscreen` | 否 | `1` | **默认**在最前面加一屏「点击进入全屏」（与 py 默认全屏一致）；显式传 `fullscreen=0` 才关闭。进入全屏后会按全屏视口重算 `scale` 与全部刺激尺寸 |
| `endpoint` | 否 | — | 可选：结束时把 `{session, trials}` 以 **JSON** POST 到该 URL（不是 CSV 文件本身；需服务端允许 CORS） |
| `recover` | 否 | — | `1` 时不跑实验，改把本机 `localStorage` 缓存的 trial 数据导出成一份 CSV（中途关页后的补救） |

性别**不是 URL 参数**：被试在首次进入时的人口学表单里自报，存浏览器
`localStorage`（key `spe_demo_sub-<ID>`），决定本阶段身份任务的「他/她」标签。
旧链接里残留的性别参数会被忽略；想在同一浏览器重新填一次，清掉该 key 即可。
正式 EEG 阶段会再问一次性别，两次结果互不影响。

`recover=1` 也要带 `id`、`day`，例如 `index.html?recover=1&id=12&day=1`；
导出的 CSV 里仍带该次训练自报的 `sex` / `sex_cn`，文件名含 `RECOVERED`。
缓存 key 是 `spe_training_sub-<ID>_day-<N>_trials`，必须**同浏览器、同站点、同 ID/天**
才能取到；实验结束不会自动清空，同 ID/天重跑会累加记录，恢复前请核对导出的条数。
`recover` 只导出 CSV，不生成 `session_*.json`（因此也没有 `block_summaries`），
也不触发 `endpoint` 上报；隐私模式或 localStorage 配额满时缓存写入会静默失败，
此时会提示「没有找到本机缓存的训练数据」。

## 流程与 trial 数量（与 py 版逐项对照）

| 环节 | py (`SPE_training.py` + `run_training_session`) | 本版 |
|---|---|---|
| 启动参数 | 旧 py 训练脚本 GUI：ID / Sex / Day / Debug / Windowed | URL：`id` / `day`（无 Debug 缩减模式，始终跑完整 trial；性别不由链接预置） |
| 全屏 | 默认全屏，无额外交互 | **默认先显示一屏「点击进入全屏」**（浏览器全屏需用户手势，`fullscreen=0` 可关）；进入后按全屏视口重算 `scale`，保证 1920×1080 上仍逐像素相等 |
| 人口学表单 | 旧 py 脚本第 1 次运行时填：性别 / 年龄 / 利手 / 色觉，写 `data/demographics/` | 本机无存档时由被试填同样 4 题，写浏览器 `localStorage` + 本次导出文件；之后跳过。**性别是本阶段唯一真源**，决定「他/她」标签 |
| 欢迎屏 | `欢迎参加本次训练（第 N 天）…按空格键开始` | 同文案 |
| 任务顺序 | `(ID-1 + day-1) % 6` 拉丁方，3 个任务 | 同公式 |
| 每任务指导语 | `task_instruction_text(..., training=True)` | 同文案（未因分块修改，块反馈屏自带说明） |
| 每任务 trial | 8 格条件 × 13 遍（每遍独立洗牌）= **104** | **104，完全一样**，但拆成 2 个 block 各 52 |
| 任务内分块 | 单 block（`ctx.block = 1`），104 trial 连续跑完 | **2 个 block 各 52 trial**：8 格按 6/7 交叉平衡（第一块拿 7 次的 4 格，第二块补到 7 次），每格仍 13 遍、每块 self/other 各 26 |
| 块反馈 | 无（只有每个 trial 的对错反馈） | **每个 block 结束显示「本组测试，正确率 X%，平均反应时 Y 毫秒」+ 已完成 1/2 或 2/2，必须按空格继续**；正确率 = 该块 52 条 `correct` 的均值取整，平均 RT = `rt_ms` 均值取整（排除无反应），口径同 py 的 `_summarize` |
| 每 trial | ITI 800–1000 ms → 注视点 400–600 ms + 200 ms 按键静默 → 刺激（F/J，不限时）→ 500 ms 反馈 | 完全一样（都在 `plugin-spe-rdk.js` 一个 trial 内完成）；**RT > 3000 ms 反馈「太慢！（回答正确）」或「太慢！（回答错误）」**（不限时，仍记录完整 RT 与对错） |
| 难度 | 固定 形状多数 0.65 / 颜色多数 0.55，无自适应 | **完全一样：匹配与 3 个选择任务统一 0.65 / 0.55**，全程固定、无自适应 |
| 任务间 | 前两个任务后自定节奏休息屏（按空格继续） | 一样（排在该任务第 2 个 block 的反馈屏之后） |
| 结束屏 | 白底黑字，空格或 5 秒自动退出 | 文案改为「今天的训练结束，请下载完数据后关闭页面」；**进入该屏即导出 CSV/JSON**，屏幕停留 5 s 或按空格结束 |
| **总 trial 数** | **312 / 天**（3×104），5 天共 1560 | **第 1 天 416**（匹配 2 组 104 + 3 选择各 104）；**第 2 天 156**（匹配 3 组）；**第 3-4 天 208**（匹配 4 组）；**第 5 天 312**（匹配 6 组） |

### 本版相对 py / 旧版训练的流程改动（本次）

按实验要求，训练呈现改为与实验 3（`SPE_RDM_TaskGoal/1_Procedure/JsPsych`）一致的任务结构，
但刺激与数据口径仍沿用本目录的 `plugin-spe-rdk.js`（混合圆/方点阵，与正式 EEG 一致）：

- **第 1 天**：先做**匹配任务**，再做原来的 3 个选择任务（identity / relevant / irrelevant，
  顺序仍按 `(ID-1 + day-1) % 6` 拉丁方轮换）。共 4 任务 × 2 block × 52 = **416 trial**。
- **第 2 天**：**只做匹配任务，完成 3 组**，3 × 52 = **156 trial**
  （`MATCH_BLOCKS_DAY2`；块反馈屏显示「已完成第 X/3 组」，欢迎屏注明「共三组」）。
- **第 3-4 天**：**只做匹配任务，完成 4 组**，4 × 52 = **208 trial / 天**
  （`MATCH_BLOCKS_DAY3_4`；块反馈屏显示「已完成第 X/4 组」，欢迎屏注明「共四组」）。
- **第 5 天（最后一天）**：**只做匹配任务，完成 6 组**，6 × 52 = **312 trial**
  （`MATCH_BLOCKS_DAY5`；块反馈屏显示「已完成第 X/6 组」，欢迎屏注明「共六组」）。
- **匹配任务**：实验 3 的学习阶段——看散点图多数特征（关联维度）与下方单一文字标签
  「我 / 他(她)」是否匹配，**F = 匹配、J = 不匹配**；标签居中显示一个，不分左右侧。
  每个 trial 后有对错反馈，每个 block 后有正确率+平均反应时反馈屏；**没有 90% 准确率门槛**
  （实验 3 的达标循环被去掉）。
- **匹配条件 4 格** = 多数特征归属（self / other）× 标签（我 / 他），每格每块 13 遍 = 52 / 组；
  无关维度多数固定，不额外产生格子。刺激码用 **200/202/204/206**，与选择任务的 100-123 区分。
  多数比例与选择任务统一为**形状 0.65 / 颜色 0.55**（`MATCH_SHAPE_PROP` /
  `MATCH_COLOR_PROP`，当前与 `TRAIN_SHAPE_PROP` / `TRAIN_COLOR_PROP` 取值相同）；
  全程固定、不做个体化阈值校准。
- 3 个选择任务保持原样：8 格 × 13 遍 = 104 / 任务，2 block 各 52（6/7 交叉平衡）。
| ESC | 随时中止，已产生数据落盘 | 随时中止，照样导出已产生数据 |

`verify_training.js` 会对 6 个 ID × 2 性别 × 5 天共 60 组计划逐一验证：
第 1 天 416 trial（匹配 2 组+3 选择）、第 2 天 156（匹配 3 组）、第 3-4 天 208（匹配 4 组）、第 5 天 312（匹配 6 组），匹配排第一；
每块 52、选择每格 13 / 匹配每格 13×组数、每块 self/other 各 26、`trial_in_block` 1–52 连续；
匹配 4 格的 F/J 与 match 规则、单一标签、刺激码 200–206、无准确率门槛；
选择任务刺激码 100–123、身份任务整体自我/他人各 52、ITI/注视点抖动落在区间内；
另外验证块反馈屏的统计口径、文案来源、交互方式与 CSV `block` 列的取值来源。

## 刺激尺寸一致性（重点）

py 版 `visual.Window(size=(1920,1080), units="pix")`，所以下面这些数值就是
**1920×1080 屏幕上的物理像素**。本版把「1920×1080 参考屏的 CSS px」当作同一基准；
`scale=1` 时逐像素相等，所有尺寸都从 `config.js` 一处派生，数据里也记录实际值。

| 项目 | py `spe_logic.Config` | 旧 jsPsych exp1/exp2 | 本版（scale=1） |
|---|---|---|---|
| 圆形孔径直径 | `APERTURE_PX = 400` | `aperture_width/height = 300` | **400 px** |
| 点数 | `N_DOTS = 100` | 100 | 100 |
| 圆点直径 | `DOT_DIAMETER_PX = 10.0` | `dot_radius=3`（直径 6） | **10 px**（半径 5） |
| 方点边长 | `DOT_SQUARE_SIDE_PX = 8.86` | 单一 `dot_shape`，无混合 | **8.86 px** |
| 每帧步长 | `MOVE_STEP_PX = 2.2` @60 Hz | `move_distance = 2` | **2.2 px/帧**（按 dt 归一化，高刷屏等效 132 px/s 不变） |
| 标签位置 | `±0.2*W = ±384 px`，`y = -(200+110) = -310 px` | 图片标签 `bottom:32%` | **±384 px / +310 px**，48 px 粗体文字 |
| 注视点 / 反馈 / 指导语字号 | 48 / 72 / 32 px | 48 / 约 20 / 22 px | **48 / 72 / 32 px** |
| 颜色 | RGB(191,64,64) 红 / (64,96,191) 蓝 | 同（HSL 写法） | 同 |

> **为什么没有直接复用 exp1/exp2 的 `plugin-rdk.js`**：那套是运动一致性（coherence）
> 范式，整个 trial 只有一种 `dot_shape`，无法表达「同一屏里 70% 圆 + 30% 方」和
> 固定的红/蓝比例；py 的训练刺激是形状/颜色多数判断 + 每点随机方向直线运动。
> 因此按 `spe_rdk.py` 的 `RDKStim` 逻辑写了 `plugin-spe-rdk.js`，参数与旧插件
> 一一对应（`aperture_width/height` ↔ `APERTURE_PX`，`dot_radius` ↔ 半径 5，
> `dot_side_length` ↔ 8.86，`move_distance` ↔ 2.2）。

### 跨屏幕怎么保证「最终呈现一致」

浏览器拿不到屏幕物理宽度和视距，py 版同样没有记录这两项，因此**唯一能严格保证的是
同一 1920×1080 屏幕上逐像素相等**（这也是 `verify_training.js` 检查的）。线上被试屏幕
五花八门时，用 `scale` 参数选择换算策略：

| `scale` | 含义 | 适用 |
|---|---|---|
| `auto`（默认） | `min(屏宽/1920, 屏高/1080)`，1920×1080 上恰好 = 1；其它屏幕等比缩放，相对屏幕比例与 py 一致且不会出屏 | 一般线上训练 |
| `none` | 固定 1，任何屏幕上都用与 py 相同的 CSS 像素值 | 所有被试使用同型号 1920×1080 显示器 |
| `1.25` 等数字 | 手动指定系数 | 已知屏幕缩放需求 |
| `deg` + `pxperdeg` | 按视角换算：`scale = 当前px/° ÷ 参考px/°`，把 py 的像素先换算成视角再按当前屏幕还原 | 做过视角/视距校准（如 virtual chinrest）后 |

> **默认全屏与尺寸重测**：`fullscreen=1` 时，被试在第一个屏点击「进入全屏」后浏览器
> 工具栏消失、视口变大，代码会在这一刻重测一次 `innerWidth/innerHeight`，按全屏后的
> 真实视口重算 `scale` / `sizes` 并同步会话快照。因此 1920×1080 显示器全屏后 `scale`
> 恰好 = 1，与 py 逐像素相等；若不重测，按窗口态（高度约 970）会算成 0.898，刺激小 11%。
> 尺寸只在进入全屏时固定一次，之后不随被试中途 ESC 退出全屏而跳变。传 `fullscreen=0`
> 则不做重测，按窗口态视口计算。

`devicePixelRatio` 只影响清晰度，不改变 CSS 像素坐标。每个 trial 的数据行都带
`stim_scale`、`aperture_px`、`dot_diameter_px`、`dot_square_px`、`move_step_px`、
`screen_w/h`、`device_pixel_ratio`，会话 JSON 里也有完整 `sizes` 快照，可事后核对。

## 数据

结束时自动下载两个文件（Chrome 若提示「允许多个下载」请点允许）：

- `sub-012_day-1_trials_<时间戳>.csv`：前 42 列与 `exp_EEG/spe_common.py` 的
  `TRIAL_FIELDS` **完全一致**（`rt_ms`、`correct`、`association`、`task`、条件字段、
  `stim_code`、帧统计等），后面追加 10 列核查列（8 列尺寸 + **`sex`（M/F）与
  `sex_cn`（男/女）**，即本次训练自报的性别）；UTF-8 BOM，Excel 可直接打开。
  `block` 在选择任务与第 1 天匹配中取 **1 / 2**，第 2 天匹配取 **1 / 2 / 3**，
  第 3-4 天匹配取 **1 / 2 / 3 / 4**、第 5 天匹配取 **1 / 2 / 3 / 4 / 5 / 6**
  （每块 52 trial，`trial_in_block` 各 1–52）；列名和顺序完全没变，
  仍可与 py 版 `data/training/sub-XXX_day-N_trials_*.csv` 合并，但合并分析时要按
  `phase` / `block` 语义区分（py 训练数据的 `block` 恒为 1）。
- `sub-012_day-1_session_<时间戳>.json`：会话快照（分组、任务顺序、seed、scale、
  屏幕、完整 config、人口学、`sex` / `sex_cn` / `sex_source: self_report_training`、
  status、jsPsych 原始轨迹），另新增 `blocks_per_task: 2`、
  `match_blocks_today`（第 1 天为 2、第 2 天为 3、第 3-4 天为 4、第 5 天为 6）与
  **`block_summaries`**：已显示的组成绩 `{task, block, n_trials, n_correct,
  acc_pct, rt_mean_ms}`（第 1 天 8 条、第 2 天 3 条、第 3-4 天 4 条、第 5 天 6 条）；每条反馈屏在 jsPsych 原始轨迹里也带
  `spe_block_summary`（`part: 'block_feedback'`）。

另外：每个 trial 完成时都会增量写入 `localStorage`（每行都带自报性别），中途关页
也不至于全丢；用 `?recover=1&id=..&day=..` 可导出。需要服务端留痕时传
`endpoint=`，结束时会 POST `{session, trials}`（JSON）。

**与正式 EEG 阶段的关系**：py 正式脚本每次让被试重新填一次人口学，写到
`exp_EEG/data/formal/demographics/sub-XXX.csv` 与 `session_*.json`，不读取本页的
任何数据；本页也不读取正式阶段的数据。两份性别各自独立保存，事后需要比对时
由研究者自行按 `subject_id` 关联。

**列名差异说明**：`stim_marker_send_abs`、`deadline_s`、`n_dropped`、
`psychopy_version` 保留但为空（线上没有并口 marker / 不限时 / 不用 PsychoPy）；
`marker_backend` 写 `jsPsych/browser`，`note` 记 jsPsych 版本与 scale。

## 验证

```
cd exp_training_jspsych
node verify_training.js
```

会检查：所有 JS（含 `index.html` 内联脚本）语法、HTML 引用的文件存在、
`config.js` 与 py 常量逐项相等（含 `TOO_SLOW_MS`）、60 组被试计划的 trial 数与条件配比
（含 2×52 分块、第 2 天 3 组、第 3-4 天 4 组、第 5 天 6 组）、**RT > 3 s 的「太慢！（回答正确/错误）」反馈口径与 EEG 正式实验一致**、
**每任务块反馈屏的统计口径 / 文案 / 按空格继续 / CSV `block` 列来源**、
**默认进入全屏（`fullscreen=0` 才关）与全屏后重测 `scale` / `sizes`**、
指导语文案取自 py、尺寸换算（1920×1080 上 scale=1、auto/none/manual/deg 四种模式），
以及**两阶段性别各自填写 / 各自保存**（链接不再预置性别、自报值决定「他/她」标签、
CSV/JSON 各自落盘、py 正式阶段不再读取训练期文件）。共 **96 项**，任一项不一致返回
退出码 1。改了 `spe_logic.py` 或 `config.js` 后请重跑。

浏览器里建议再用 `?id=1&day=1` 手动走一遍开头（**先确认第一屏「进入全屏」能点、
点完确实全屏**，再看指导语无裁切、圆点外无方框、
F/J 能反应、反馈一行、跑完 52 个试次后出现块反馈屏且数字合理、按空格才继续、第 2 块
同样有反馈、ESC 能中止并下载数据），然后核对 `session_*.json` 里的
`n_recorded` 是否为 416（第 1 天）/ 156（第 2 天）/ 208（第 3-4 天）/ 312（第 5 天）、
`block_summaries` 是否为 8 / 3 / 4 / 6 条、`sex` 是否与表单一致。
**直接双击/预览 `index.html` 不带参数时，页面会显示参数缺失提示，这是预期行为**，
必须带 `id` / `day` 两个参数。

本次 2-block 改动后用 headless Chrome 跑过运行时冒烟（虚拟时钟加速 timeline、
自动投喂空格 / F 键）：`id=12&day=1` 生成 4 任务 × 2 block × 52 = 416 trial，
**8 个块反馈屏按 1/2 → 2/2 的顺序依次出现**，文案格式与统计数字均正确、
按空格才继续，控制台无 JS 异常。加速时钟下 RT 只有几毫秒，是测试产物而非真实反应时。

默认全屏改动后又跑过一次 headless Chrome 冒烟：`id=12&day=1` 第一屏为
「本实验将进入全屏模式 / 进入全屏」，点击后 `document.fullscreenElement` 生效、
视口由 1898×872 变为 1920×1080，`scale` 从 0.8074 重测为 1、流程继续到人口学表单；
`fullscreen=0` 时不出现该屏，两种情况控制台均无 JS 异常。
此前也验证过：不带性别参数的链接能正常启动、人口学表单自报「女」后，
身份任务标签实时变成「她」、指导语同步用「她」、每条 trial 行都带
`sex=F` / `sex_cn=女`，点阵数量、`stim_code`、`rt_ms`、尺寸核查列均正确，
控制台无 JS 异常。

## 与 py 版已知差异（trial 总数不变）

1. **训练分块与块反馈（本版新增流程）**：py 训练脚本 `run_training_session` 每任务仍是
   单个 104 trial 的 block（`ctx.block = 1`），也不给块反馈；本版用 6/7 交叉平衡拆成
   **2 个 52 trial 的 block**，每块结束显示该组正确率与平均反应时、按空格继续。
   因此 CSV 的 `block` 列为 1/2（第 2 天匹配为 1/2/3、第 3-4 天匹配为 1/2/3/4、
   第 5 天匹配为 1/2/3/4/5/6）、`trial_in_block` 为 1–52，
   与 py 训练数据合并时要按
   `phase` / `block` 语义区分。正式 EEG 阶段本来就是每任务 2 block（各 64 trial），
   但那是另一套流程，不要与训练分块混为一谈。
2. **随机数实现**：py 用 `random.Random(seed)` / `numpy.default_rng(seed)`，本版用
   `mulberry32(seed)`。分组、格子数、每格重复数、任务顺序完全一致，但具体随机序列不同；
   `seed = ID*100 + day` 保持一致，本版自身可完全复现。
3. **点阵边缘**：py 的圆点用带 1.5 px 软边的 numpy 掩码，canvas 用 `arc()` 硬边圆；
   直径相同，边缘观感略有差别。方点、颜色、位置采样（`sqrt(U)*R`）、出界中心镜像一致。
4. **字体**：py 在 Windows 字体文件里挑雅黑/黑体/等线，浏览器走 CSS fallback；
   在实验室机器上先用 `?id=1&day=1` 确认中文不出现方块。
5. **无 EEG marker**：训练本来就不记录 EEG，`stim_code` 仍按同一公式写入 CSV 便于对齐。
6. **无 Debug 缩减模式**：py 的 `Debug=Y` 会把每任务缩到 8 trial；线上版始终跑完整
   416（第 1 天）/ 156（第 2 天）/ 208（第 3-4 天）/ 312（第 5 天）trial（被试版本不应缩短训练）。
7. **指导语换行**：py 用 `fit_page_height` 缩字号防止中文长句裁切，浏览器用
   `max-width:90%` + `white-space:pre-wrap` 自动折行，并保留同款缩字号估算；
   块反馈屏同样走这套缩字号估算，46 px 起、下限 26×scale。
8. **全屏**：py 默认全屏且无交互屏；浏览器全屏必须由用户手势触发，所以本版默认
   在最前面加一屏「点击进入全屏」（`fullscreen=0` 可关），进入后按全屏视口重算
   `scale`，1920×1080 上仍逐像素相等。Safari 不允许全屏下使用键盘，jsPsych 插件
   会自动跳过该屏直接继续（此时不重测尺寸，按窗口态计算）。
