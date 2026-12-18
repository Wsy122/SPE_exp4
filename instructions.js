/* -*- coding: utf-8 -*-
 * SPE 线上训练（jsPsych）——指导语文案
 *
 * 逐字移植 exp_EEG/spe_tasks.py 里训练流程用到的文案。请勿随意改字，
 * 否则线上训练与实验室/py 版的被试说明会不一致。
 * 训练阶段的性别由被试在人口学表单里自报，指导语中的「他/她」按该值生成；
 * 不做任何跨阶段或预置参数的性别核对。
 * 例外：线上训练每任务 2 个 block 并显示块成绩反馈，该屏文案取自
 * spe_common.py 的 block_feedback_text，另加进度与「按空格继续」提示。
 */
(function (root) {
  'use strict';

  var SPE = root.SPE = root.SPE || {};

  function featNames(group) {
    if (group.assoc_dim === 'shape') {
      return group.self_feat === 'circle'
        ? ['圆形', '正方形'] : ['正方形', '圆形'];
    }
    return group.self_feat === 'red'
      ? ['红色', '蓝色'] : ['蓝色', '红色'];
  }

  function judgedDimension(task, group) {
    if (task === 'identity' || task === 'relevant') { return group.assoc_dim; }
    return group.assoc_dim === 'shape' ? 'color' : 'shape';
  }

  function taskTitle(task, group) {
    if (task === 'identity') { return '身份判断任务'; }
    return judgedDimension(task, group) === 'shape'
      ? '形状判断任务' : '整体颜色判断任务';
  }

  var TRAIN_END_LINE = '每个试次结束后都会显示判断正确与否\n请按下空格键开始';

  function identityText(group, endLine) {
    var names = featNames(group);
    var line1 = group.assoc_dim === 'shape'
      ? ('大多数点为' + names[0] + '代表您自己，为' + names[1] + '代表他人。')
      : ('整体颜色为' + names[0] + '代表您自己，为' + names[1] + '代表他人。');
    var p = group.pronoun;
    return '屏幕上会呈现运动的彩色圆点，\n'
      + line1 + '\n'
      + '您需要判断散点图代表的是您自己还是他人\n'
      + '散点图下方会显示"我"和"' + p + '"的文字标签，\n'
      + '- 若代表"我"，请按文字标签所在侧的对应键\n'
      + '- 若代表"' + p + '"，请按文字标签所在侧的对应键\n'
      + endLine;
  }

  function shapeTaskText(endLine) {
    return '屏幕上会呈现一些彩色圆点，其中一定比例的点为圆形，其余为正方形，\n'
      + '您需要判断散点图中哪种形状的数量更多\n'
      + '散点图下方会显示"圆"和"方"的文字标签，\n'
      + '- 若大多数为圆形，请按对应文字标签所在侧的键（左侧按F，右侧按J）\n'
      + '- 若大多数为正方形，请按对应文字标签所在侧的键（左侧按F，右侧按J）\n'
      + endLine;
  }

  function colorTaskText(endLine) {
    return '屏幕上会呈现一些运动的圆点，其中一定比例的点为红色，其余为蓝色，\n'
      + '您需要判断散点图的整体颜色（即大多数点的颜色）是红色还是蓝色\n'
      + '散点图下方会显示"红"和"蓝"的文字标签，\n'
      + '- 若整体为红色，请按对应文字标签所在侧的键（左侧按F，右侧按J）\n'
      + '- 若整体为蓝色，请按对应文字标签所在侧的键（左侧按F，右侧按J）\n'
      + endLine;
  }

  /**
   * 匹配任务指导语（实验3 的学习阶段，沿用当前点阵插件）。
   * 判断「散点图的多数特征与下方文字标签是否匹配」：匹配按 F，不匹配按 J。
   * 「他/她」按本次自报性别动态生成，与身份任务同一口径。
   */
  /** 自我特征的单字简写，用于指导语括号里的具体例子（圆/方/蓝/红）。 */
  var FEAT_SHORT = { circle: '圆', square: '方', blue: '蓝', red: '红' };

  function matchInstructionText(group) {
    var p = group.pronoun;
    var names = featNames(group);       // [自我特征全称, 他人特征全称]
    var selfShort = FEAT_SHORT[group.self_feat];
    var line1 = '其中大多数为' + names[0] + '代表您自己，为' + names[1] + '代表他人。';
    var dim = group.assoc_dim === 'shape' ? '形状' : '颜色';
    return '接下来是：匹配任务\n'
      + '屏幕上会呈现运动的彩色点，其中一部分颜色为蓝色，一部分为红色；一部分形状为圆形，一部分为方形。\n'
      + line1 + '\n'
      + '散点图下方会显示"我"或"' + p + '"的文字标签。\n'
      + '您需要判断散点图的主要' + dim + '与文字标签是否匹配\n'
      + '- 若匹配（如多数为' + selfShort + '且标签为"我"），请按 F 键\n'
      + '- 若不匹配，请按 J 键\n'
      + '请尽可能又快又准地做出反应\n'
      + '每个试次结束后都会显示判断正确与否\n'
      + '请按下空格键开始';
  }

  /** py: task_instruction_text(..., training=True) */
  function taskInstructionText(group, task) {
    var body;
    if (task === 'identity') {
      body = identityText(group, TRAIN_END_LINE);
    } else if (group.assoc_dim === 'shape') {
      body = (task === 'relevant' ? shapeTaskText : colorTaskText)(TRAIN_END_LINE);
    } else {
      body = (task === 'relevant' ? colorTaskText : shapeTaskText)(TRAIN_END_LINE);
    }
    return '接下来是：' + taskTitle(task, group) + '\n' + body;
  }

  /** 欢迎屏里的组数文案，取自 matchBlocksFor，避免与实际分块数脱节。 */
  function matchGroupLabel(day) {
    var n = (typeof SPE.matchBlocksFor === 'function')
      ? SPE.matchBlocksFor(day) : 4;
    var cn = { 2: '两', 3: '三', 4: '四', 6: '六' };
    return '共' + (cn[n] || n) + '组';
  }

  function trainWelcome(day) {
    var scope = day === 1
      ? '今天的训练先完成匹配任务，再完成三项选择任务，每项任务结束后都可以休息。'
      : (day >= 2 && day <= 5
        ? '今天的训练只包含匹配任务，' + matchGroupLabel(day) + '，完成后即可结束。'
        : '今天的训练只包含匹配任务，完成后即可结束。');
    return '欢迎参加本次训练（第 ' + day + ' 天）\n'
      + scope + '\n'
      + '请认真完成每一个判断，每个试次结束后都会显示判断正确与否。\n'
      + '请按空格键开始';
  }

  /**
   * py: spe_common.block_feedback_text —— 「本组测试，正确率 X%，平均反应时 Y 毫秒」
   * 一字不改地作为第一行；第二行是线上训练 2-block 流程的进度与继续提示。
   */
  function blockFeedbackText(accPct, rtMeanMs, block, nBlocks) {
    return '本组测试，正确率 ' + accPct + '%，平均反应时 ' + rtMeanMs + ' 毫秒\n'
      + '已完成第 ' + block + '/' + nBlocks + ' 组，按空格键继续';
  }

  var TEXT_DEMO_INTRO = '实验开始前，请先填写基本信息\n\n请按空格键开始填写';
  var TEXT_TRAIN_BREAK = '本任务已完成！\n'
    + '请稍作休息，准备好后按空格键继续下一项任务';
  // 线上训练结束屏：数据已在进入本屏时导出，故提示下载完数据后关闭页面。
  var TEXT_END_TRAINING = '今天的训练结束，请下载完数据后关闭页面';

  Object.assign(SPE, {
    featNames: featNames,
    judgedDimension: judgedDimension,
    taskTitle: taskTitle,
    matchInstructionText: matchInstructionText,
    taskInstructionText: taskInstructionText,
    trainWelcome: trainWelcome,
    blockFeedbackText: blockFeedbackText,
    TEXT_DEMO_INTRO: TEXT_DEMO_INTRO,
    TEXT_TRAIN_BREAK: TEXT_TRAIN_BREAK,
    TEXT_END_TRAINING: TEXT_END_TRAINING,
  });
})(typeof window !== 'undefined' ? window : globalThis);
