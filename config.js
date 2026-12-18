/* -*- coding: utf-8 -*-
 * SPE 线上训练（jsPsych）——实验参数
 *
 * 本文件逐项镜像 exp_EEG/spe_logic.py 的 Config 与 spe_common.py 的字号/时序常量。
 * 改参数时两边要同步；verify_training.js 会自动比对 Python 源文件里的数值。
 *
 * 单位说明（关键）：
 *   PsychoPy 版用 units="pix"、SCREEN_SIZE=(1920,1080) 全屏，所以 400 px 就是
 *   1920×1080 屏幕上的 400 个物理像素。浏览器版以「1920×1080 参考屏上的 CSS px」
 *   为同一基准；当 scale=1 时两者逐像素相等。其它分辨率下按比例缩放（见
 *   computeScale / README「刺激尺寸一致性」）。
 */
(function (root) {
  'use strict';

  var Config = {
    // ---------- 参考屏幕（py: Config.SCREEN_SIZE） ----------
    REFERENCE_SCREEN: [1920, 1080],
    BACKGROUND_COLOR: '#000000',

    // ---------- RDK 刺激（py: APERTURE_PX / N_DOTS / DOT_* / MOVE_STEP_PX） ----------
    APERTURE_PX: 400,                 // 圆形孔径直径
    N_DOTS: 100,
    DOT_DIAMETER_PX: 10.0,           // 圆点直径（RDK 插件里是半径 = 5）
    DOT_SQUARE_SIDE_PX: 8.86,        // 方点边长（与圆等面积）
    MOVE_STEP_PX: 2.2,               // 每帧步长 @60 Hz
    FRAME_RATE: 60.0,
    SHAPE_MODE: 'exact',             // 恰好 round(prop*N) 个多数形状
    LABEL_GAP_PX: 110,               // 标签中心与孔径下缘的垂直间距
    LABEL_X_RATIO: 0.2,              // py: pos = ±0.2*W（W=1920 → ±384 px）

    // py 的 hsl(0,50%,50%) / hsl(225,50%,50%) 转 RGB
    COLOR_RED: 'rgb(191,64,64)',
    COLOR_BLUE: 'rgb(64,96,191)',
    COLOR_FEEDBACK_GREEN: 'rgb(64,191,96)',
    COLOR_FEEDBACK_RED: '#ff0000',
    COLOR_FEEDBACK_YELLOW: '#ffff00',

    // ---------- 字号（py: Config.FONT_HEIGHT_*，px） ----------
    FONT_INSTRUCTION: 32,
    FONT_FEEDBACK: 72,
    FONT_FIXATION: 48,
    FONT_TRIAL_LABEL: 48,
    FONT_END: 46,
    FONT_BLOCK_FEEDBACK: 46,          // py: FONT_HEIGHT_BLOCK_FEEDBACK（块反馈）
    FONT_QUESTION_TITLE: 42,
    FONT_QUESTION_PROMPT: 32,
    FONT_BUTTON: 26,
    TEXT_PAGE_WIDTH_MARGIN: 0.9,     // py: TEXT_PAGE_WIDTH_MARGIN
    TEXT_PAGE_MIN_HEIGHT_PX: 26,     // py: TEXT_PAGE_MIN_HEIGHT_PX

    // ---------- 单 trial 时序 ----------
    FIXATION_MS: [400, 600],         // 闭区间抖动
    ITI_MS: [800, 1000],
    KEYS_QUIET_MS: 200,
    KEYS_QUIET_TIMEOUT_MS: 2000,     // py: KEYS_QUIET_TIMEOUT_S = 2.0
    TOO_FAST_MS: 250,
    TOO_SLOW_MS: 3000,               // py: TOO_SLOW_MS；RT 超过 3 s 反馈「太慢！（回答正确/错误）」（不限时）
    FEEDBACK_MS: 500,                // py: FEEDBACK_MS = 0.5 (秒)
    END_MS: 5000,                    // 结束屏：空格或 5 秒
    RESPONSE_DEADLINE_MS: null,      // py: RESPONSE_DEADLINE_S = None（不限时）

    // ---------- 训练结构（py: 3 任务 × 8 格 × 13） ----------
    TRAIN_SHAPE_PROP: 0.65,
    TRAIN_COLOR_PROP: 0.55,
    TRAIN_REPS: 13,
    // 线上训练新增：每任务拆成 2 个 block，各 52 trial。
    // 选择任务 8 格 × 6/7 交叉平衡 = 每格 13 遍；匹配任务 4 格 × 13/13 = 每格 26 遍。
    // 第 1 天：匹配(2组) + 3 选择各 2 组 = 416 trial；第 2 天仅匹配 3 组 = 156；
    // 第 3-4 天仅匹配 4 组 = 208；第 5 天（最后一天）仅匹配 6 组 = 312。
    // py 训练脚本仍是单 block；正式 EEG 阶段本身是每任务 2 block。
    TRAIN_BLOCKS: 2,
    N_TASKS: 3,
    // 匹配任务：4 格（association self/other × 标签 我/他），每格每块 13 遍
    // = 52 trial/组。第 1 天先做匹配再做 3 个选择任务；第 2-5 天只做匹配。
    // 第 1 天 2 组（与 3 个选择任务一起）；第 2 天 3 组（156）；
    // 第 3-4 天 4 组（208）；第 5 天 6 组（312）。
    MATCH_REPS: 26,                // 第 1 天 2 组时每格总遍数（= MATCH_REPS_PER_BLOCK × 2）
    MATCH_REPS_PER_BLOCK: 13,      // 4 格 × 13 = 52 trial/组
    MATCH_BLOCKS: 2,               // 第 1 天匹配任务的组数
    MATCH_BLOCKS_DAY2: 3,          // 第 2 天匹配任务完成 3 组
    MATCH_BLOCKS_DAY3_4: 4,        // 第 3-4 天匹配任务完成 4 组
    MATCH_BLOCKS_DAY5: 6,          // 第 5 天（最后一天）匹配任务完成 6 组
    MATCH_STIM_CODE_BASE: 200,   // 匹配任务刺激码 200/202/204/206，与 100-123 的选择任务区分
    // 匹配任务多数比例：与 3 个选择任务统一为形状 0.65 / 颜色 0.55（全程固定，无自适应）。
    // 拆分常量是为了日后可单独调整两类任务；当前取值与 TRAIN_* 相同。
    MATCH_SHAPE_PROP: 0.65,
    MATCH_COLOR_PROP: 0.55,
    SHAPE_GROUP_ID_MAX: 40,
    ID_MIN: 1, ID_MAX: 80,
    DAY_MIN: 1, DAY_MAX: 5,
    TRAIN_ORDER_ROTATE_BY_DAY: true,

    // ---------- 尺寸缩放策略 ----------
    SCALE_MODE: 'auto',              // auto | none | manual | deg
    MANUAL_SCALE: 1,
    REF_PX_PER_DEG: 37.5,            // 行为版注释里 300px ≈ 8° 的换算率
    DEG_PX_PER_DEG: null,            // deg 模式必填：当前屏幕每视角像素数
  };

  /**
   * 计算缩放系数。
   *  auto   : min(屏宽/1920, 屏高/1080)，在 1920×1080 上恰好 = 1；
   *           其余屏幕保持「相对屏幕比例」与 py 一致，不会出屏。
   *  none   : 固定 1，即任何屏幕上都用与 py 完全相同的 CSS 像素值。
   *  manual : 使用 ?scale=<数字> 指定的系数。
   *  deg    : scale = 当前屏幕 px/° ÷ 参考屏 px/°；有了校准数据即可按视角严格一致。
   */
  function computeScale(winW, winH, opts) {
    opts = opts || {};
    var mode = opts.mode || Config.SCALE_MODE;
    if (mode === 'none') { return 1; }
    if (mode === 'manual') { return Number(opts.manual || Config.MANUAL_SCALE); }
    if (mode === 'deg') {
      var ppd = Number(opts.pxPerDeg || Config.DEG_PX_PER_DEG);
      var ref = Number(opts.refPxPerDeg || Config.REF_PX_PER_DEG);
      if (!(ppd > 0) || !(ref > 0)) {
        throw new Error('deg 模式需要提供正的 pxPerDeg 与 refPxPerDeg');
      }
      return ppd / ref;
    }
    return Math.min(winW / Config.REFERENCE_SCREEN[0],
                    winH / Config.REFERENCE_SCREEN[1]);
  }

  /** 把参考像素换算成本次会话实际使用的绘制尺寸 */
  function resolveSizes(scale) {
    var s = scale;
    return {
      scale: s,
      aperture: Config.APERTURE_PX * s,
      dotRadius: Config.DOT_DIAMETER_PX / 2 * s,
      dotDiameter: Config.DOT_DIAMETER_PX * s,
      dotSquare: Config.DOT_SQUARE_SIDE_PX * s,
      step: Config.MOVE_STEP_PX * s,
      labelGap: Config.LABEL_GAP_PX * s,
      labelX: Config.LABEL_X_RATIO * Config.REFERENCE_SCREEN[0] * s,
      labelY: (Config.APERTURE_PX / 2 + Config.LABEL_GAP_PX) * s,
      fontInstruction: Config.FONT_INSTRUCTION * s,
      fontFeedback: Config.FONT_FEEDBACK * s,
      fontFixation: Config.FONT_FIXATION * s,
      fontLabel: Config.FONT_TRIAL_LABEL * s,
      fontEnd: Config.FONT_END * s,
      fontBlockFeedback: Config.FONT_BLOCK_FEEDBACK * s,
      fontQuestionTitle: Config.FONT_QUESTION_TITLE * s,
      fontQuestionPrompt: Config.FONT_QUESTION_PROMPT * s,
      fontButton: Config.FONT_BUTTON * s,
    };
  }

  root.SPE = root.SPE || {};
  root.SPE.Config = Config;
  root.SPE.computeScale = computeScale;
  root.SPE.resolveSizes = resolveSizes;
})(typeof window !== 'undefined' ? window : globalThis);
