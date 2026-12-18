/* -*- coding: utf-8 -*-
 * 静态验证：node verify_training.js
 *
 * 检查三件事：
 *   1. 所有 JS（含 index.html 内联脚本）语法可编译、HTML 引用的文件都存在；
 *   2. config.js 的数值与 py 的 spe_logic.py / spe_common.py 逐项一致；
 *   3. 流程与 trial 数量不变：3 任务 × 2 block × 52 = 312，每格 13，
 *      身份任务自我/他人各 52，任务顺序按 (ID-1+day-1)%6 拉丁方；
 *      另检查每任务 2 个 block 的成绩反馈屏（正确率 + 平均反应时，按空格继续）；
 *   4. 刺激尺寸换算：1920×1080 上 scale=1，与 py 逐像素相等。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
const EEG = path.join(ROOT, '..', 'exp_EEG');
let PASS = 0, FAIL = 0;

function check(name, cond, detail) {
  if (cond) { PASS++; console.log('  [PASS] ' + name); }
  else { FAIL++; console.log('  [FAIL] ' + name + (detail ? '  → ' + detail : '')); }
}
function read(p) { return fs.readFileSync(p, 'utf8'); }
function near(a, b, eps) { return Math.abs(a - b) < (eps || 1e-9); }

// ---------------------------------------------------------------- 1. 语法 / 引用
console.log('== 语法与文件引用 ==');
const JS_FILES = [
  'config.js', 'conditions.js', 'instructions.js',
  'plugin-spe-rdk.js', 'plugin-spe-demographics.js',
  'jspsych-7.0/plugins/jspsych.js',
  'jspsych-7.0/plugins/plugin-html-keyboard-response.js',
  'jspsych-7.0/plugins/plugin-fullscreen.js',
];
JS_FILES.forEach(function (f) {
  let ok = true, why = '';
  try { new vm.Script(read(path.join(ROOT, f)), { filename: f }); }
  catch (e) { ok = false; why = e.message; }
  check('语法编译 ' + f, ok, why);
});
const html = read(path.join(ROOT, 'index.html'));
const inlineScripts = [];
const scriptRe = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g;
let m;
while ((m = scriptRe.exec(html)) !== null) { if (m[1].trim()) { inlineScripts.push(m[1]); } }
check('index.html 有且仅有一段内联业务脚本', inlineScripts.length === 1,
      String(inlineScripts.length));
if (inlineScripts.length) {
  let ok = true, why = '';
  try { new vm.Script(inlineScripts[0], { filename: 'index.html:inline' }); }
  catch (e) { ok = false; why = e.message; }
  check('index.html 内联脚本语法编译', ok, why);
}
const refs = [];
const srcRe = /<script[^>]+src="([^"]+)"/g;
const hrefRe = /<link[^>]+href="([^"]+)"/g;
while ((m = srcRe.exec(html)) !== null) { refs.push(m[1]); }
while ((m = hrefRe.exec(html)) !== null) { refs.push(m[1]); }
check('HTML 引用数量 >= 9', refs.length >= 9, String(refs.length));
refs.forEach(function (r) {
  check('文件存在 ' + r, fs.existsSync(path.join(ROOT, r)));
});

// ---------------------------------------------------------------- 2. 载入业务代码
const sandbox = { console: console, Math: Math, Date: Date, JSON: JSON,
                  Object: Object, Array: Array, String: String, Number: Number,
                  RegExp: RegExp, Error: Error, isNaN: isNaN, parseInt: parseInt,
                  parseFloat: parseFloat };
sandbox.window = sandbox;
sandbox.globalThis = sandbox;
vm.createContext(sandbox);
['config.js', 'conditions.js', 'instructions.js'].forEach(function (f) {
  vm.runInContext(read(path.join(ROOT, f)), sandbox, { filename: f });
});
const SPE = sandbox.SPE;
const Config = SPE.Config;

// ---------------------------------------------------------------- 3. py ↔ js 数值
console.log('== 参数与 py 版一致性 ==');
const pyLogic = read(path.join(EEG, 'spe_logic.py'));
const pyCommon = read(path.join(EEG, 'spe_common.py'));
const pyTasks = read(path.join(EEG, 'spe_tasks.py'));
function pyNum(src, name) {
  const re = new RegExp('^\\s*' + name + '\\s*=\\s*([0-9.]+)', 'm');
  const mm = src.match(re);
  return mm ? parseFloat(mm[1]) : NaN;
}
const pairs = [
  ['APERTURE_PX', 'APERTURE_PX'], ['N_DOTS', 'N_DOTS'],
  ['DOT_DIAMETER_PX', 'DOT_DIAMETER_PX'],
  ['DOT_SQUARE_SIDE_PX', 'DOT_SQUARE_SIDE_PX'],
  ['MOVE_STEP_PX', 'MOVE_STEP_PX'], ['LABEL_GAP_PX', 'LABEL_GAP_PX'],
  ['TRAIN_SHAPE_PROP', 'TRAIN_SHAPE_PROP'],
  ['TRAIN_COLOR_PROP', 'TRAIN_COLOR_PROP'],
  ['TRAIN_REPS', 'TRAIN_REPS'],
  ['FONT_HEIGHT_INSTRUCTION', 'FONT_INSTRUCTION'],
  ['FONT_HEIGHT_FEEDBACK', 'FONT_FEEDBACK'],
  ['FONT_HEIGHT_FIXATION', 'FONT_FIXATION'],
  ['FONT_HEIGHT_TRIAL_LABEL', 'FONT_TRIAL_LABEL'],
  ['FONT_HEIGHT_END', 'FONT_END'],
  ['FONT_HEIGHT_BLOCK_FEEDBACK', 'FONT_BLOCK_FEEDBACK'],
  ['KEYS_QUIET_MS', 'KEYS_QUIET_MS'],
  ['TOO_FAST_MS', 'TOO_FAST_MS'],
  ['TOO_SLOW_MS', 'TOO_SLOW_MS'],
  ['SHAPE_GROUP_ID_MAX', 'SHAPE_GROUP_ID_MAX'],
];
pairs.forEach(function (p) {
  const py = pyNum(pyLogic, p[0]);
  const js = Config[p[1]];
  check(p[0] + ' = ' + py + '（js: ' + js + '）', near(py, js));
});
check('FEEDBACK_MS 0.5 s → 500 ms',
      near(pyNum(pyLogic, 'FEEDBACK_MS') * 1000, Config.FEEDBACK_MS));
check('KEYS_QUIET_TIMEOUT_S 2.0 → 2000 ms',
      near(pyNum(pyLogic, 'KEYS_QUIET_TIMEOUT_S') * 1000,
           Config.KEYS_QUIET_TIMEOUT_MS));
check('FIXATION_MS 区间一致',
      /FIXATION_MS = \(400, 600\)/.test(pyLogic)
      && Config.FIXATION_MS[0] === 400 && Config.FIXATION_MS[1] === 600);
check('ITI_MS 区间一致',
      /ITI_MS = \(800, 1000\)/.test(pyLogic)
      && Config.ITI_MS[0] === 800 && Config.ITI_MS[1] === 1000);
check('SCREEN_SIZE 参考屏 1920×1080',
      /SCREEN_SIZE = \(1920, 1080\)/.test(pyLogic)
      && Config.REFERENCE_SCREEN[0] === 1920
      && Config.REFERENCE_SCREEN[1] === 1080);
check('TEXT_PAGE_WIDTH_MARGIN 一致',
      near(pyNum(pyCommon, 'TEXT_PAGE_WIDTH_MARGIN'), Config.TEXT_PAGE_WIDTH_MARGIN));
check('TRIAL_FIELDS 42 列与 index.html 常量一致',
      (pyCommon.match(/TRIAL_FIELDS = \[([\s\S]*?)\]/) || [])[1]
        .match(/"[a-z_]+"/g).length === 42
      && inlineScripts[0].indexOf("'marker_backend', 'note'") !== -1);
check('训练文案：欢迎屏按天区分范围与组数（第1天匹配+3选择；第2天共三组；第3-4天共四组；第5天共六组）',
      SPE.trainWelcome(1).indexOf('先完成匹配任务，再完成三项选择任务') !== -1
      && SPE.trainWelcome(2).indexOf('只包含匹配任务，共三组') !== -1
      && [3, 4].every(function (d) {
        return SPE.trainWelcome(d).indexOf('只包含匹配任务，共四组') !== -1
          && SPE.trainWelcome(d).indexOf('三项选择任务') === -1;
      })
      && SPE.trainWelcome(5).indexOf('只包含匹配任务，共六组') !== -1
      && SPE.trainWelcome(1).indexOf('共三组') === -1
      && SPE.trainWelcome(1).indexOf('共四组') === -1
      && SPE.trainWelcome(1).indexOf('共六组') === -1
      && pyTasks.indexOf('您已完成今天的训练，按下空格或 5 秒后自动退出') !== -1);
check('训练结束屏：提示下载完数据后关闭页面，且进入该屏即导出数据',
      SPE.TEXT_END_TRAINING === '今天的训练结束，请下载完数据后关闭页面'
      && inlineScripts[0].indexOf("on_start: function () { exportAll(); }") !== -1
      && inlineScripts[0].indexOf('if (opts.on_start) { opts.on_start(); }') !== -1);
check('匹配任务指导语：F=匹配 / J=不匹配，代词按「他/她」口径',
      SPE.matchInstructionText(SPE.groupInfo(12, 'M')).indexOf('请按 F 键') !== -1
      && SPE.matchInstructionText(SPE.groupInfo(12, 'M')).indexOf('请按 J 键') !== -1
      && SPE.matchInstructionText(SPE.groupInfo(12, 'M')).indexOf('"我"或"他"') !== -1
      && SPE.matchInstructionText(SPE.groupInfo(12, 'F')).indexOf('"我"或"她"') !== -1);
check('匹配指导语：点阵颜色+形状都写明，括号例子按自我特征写具体（圆/方/蓝/红）',
      (function () {
        const intro = '其中一部分颜色为蓝色，一部分为红色；一部分形状为圆形，一部分为方形';
        // 12 号=形状组且偶数=圆代表自己；41 号=颜色组且奇数=蓝代表自己。
        const shape = SPE.matchInstructionText(SPE.groupInfo(12, 'M'));
        const color = SPE.matchInstructionText(SPE.groupInfo(41, 'F'));
        return shape.indexOf(intro) !== -1
          && color.indexOf(intro) !== -1
          && shape.indexOf('大多数为圆形代表您自己，为正方形代表他人') !== -1
          && shape.indexOf('如多数为圆且标签为"我"') !== -1
          && color.indexOf('大多数为蓝色代表您自己，为红色代表他人') !== -1
          && color.indexOf('如多数为蓝且标签为"我"') !== -1
          && shape.indexOf('多数为自我特征') === -1;
      })());
check('线上训练每任务 2 个 block（py 训练脚本仍是单 block）',
      Config.TRAIN_BLOCKS === 2
      && /ctx\.block\s*=\s*1\b/.test(pyTasks));
check('resolveSizes 提供随 scale 缩放的块反馈字号',
      SPE.resolveSizes(1).fontBlockFeedback === Config.FONT_BLOCK_FEEDBACK
      && SPE.resolveSizes(1.25).fontBlockFeedback === Config.FONT_BLOCK_FEEDBACK * 1.25);

// ---------------------------------------------------------------- 4. 流程 / trial 数
console.log('== 流程与 trial 数量 ==');
let allOk = true, why = '';
function cellKey(c) {
  return [c.association, c.target_value, c.label_side,
          c.majority_shape, c.majority_color, c.single_label || ''].join('|');
}
[1, 2, 12, 40, 41, 80].forEach(function (id) {
  ['M', 'F'].forEach(function (sex) {
    for (let day = 1; day <= 5; day++) {
      const isDay1 = day === 1;
      const plan = SPE.buildTrainingPlan(id, day, sex);
      const T = plan.trials;
      const matchBlocks = SPE.matchBlocksFor(day);       // 第1天2组、第2天3组、第3-4天4组、第5天6组
      const wantN = isDay1 ? 416 : 52 * matchBlocks;    // 第2天156 / 第3-4天208 / 第5天312
      const wantTasks = isDay1 ? 4 : 1;
      if (T.length !== wantN) { allOk = false; why += ' id=' + id + ' day=' + day + ' n=' + T.length; }
      if (plan.tasks.length !== wantTasks ||
          new Set(plan.tasks).size !== wantTasks) { allOk = false; why += ' task count'; }
      if (plan.tasks[0] !== 'match') { allOk = false; why += ' match not first'; }
      if (isDay1) {
        const tail = plan.tasks.slice(1).slice().sort();
        const wantTail = SPE.taskOrderFor(id, day).slice().sort();
        if (tail.join() !== wantTail.join()) { allOk = false; why += ' choice task order'; }
      }
      // 选择任务 2 组 × 52；匹配任务第1天2组、第2天3组、第3-4天4组、第5天6组，每组 52。
      for (let ti = 1; ti <= wantTasks; ti++) {
        const taskTrials = T.filter(function (t) { return t.task_index === ti; });
        const task = taskTrials[0].task;
        const isMatch = task === 'match';
        const nBlocks = isMatch ? matchBlocks : Config.TRAIN_BLOCKS;
        if (taskTrials.length !== 52 * nBlocks) {
          allOk = false; why += ' task' + ti + '=' + taskTrials.length;
        }
        const nCellWant = isMatch ? 4 : 8;
        const perCellWant = isMatch ? 13 * nBlocks : 13;
        const cells = {};
        taskTrials.forEach(function (t) { const k = cellKey(t.cond); cells[k] = (cells[k] || 0) + 1; });
        if (Object.keys(cells).length !== nCellWant ||
            Object.keys(cells).some(function (k) { return cells[k] !== perCellWant; })) {
          allOk = false; why += ' cells(task' + ti + ')';
        }
        for (let b = 1; b <= nBlocks; b++) {
          const bt = taskTrials.filter(function (t) { return t.block === b; });
          if (bt.length !== 52) { allOk = false; why += ' t' + ti + 'b' + b + '=' + bt.length; }
          if (bt.some(function (t, i) { return t.trial_in_block !== i + 1; })) {
            allOk = false; why += ' t' + ti + 'b' + b + ' trib';
          }
          const bCells = {};
          bt.forEach(function (t) { const k = cellKey(t.cond); bCells[k] = (bCells[k] || 0) + 1; });
          if (Object.keys(bCells).length !== nCellWant ||
              Object.keys(bCells).some(function (k) {
                return isMatch ? bCells[k] !== 13 : (bCells[k] !== 6 && bCells[k] !== 7);
              })) { allOk = false; why += ' t' + ti + 'b' + b + ' cells'; }
          const nSelf = bt.filter(function (t) { return t.cond.association === 'self'; }).length;
          if (nSelf !== 26) { allOk = false; why += ' t' + ti + 'b' + b + ' self=' + nSelf; }
        }
      }
      // 匹配任务：4 格 × 13/组；F=匹配 / J=不匹配；单一标签
      const mt = T.filter(function (t) { return t.task === 'match'; });
      if (mt.length !== 52 * matchBlocks) { allOk = false; why += ' match n'; }
      mt.forEach(function (t) {
        const c = t.cond;
        const shouldMatch = (c.association === 'self' && c.single_label === '我')
          || (c.association === 'other' && (c.single_label === '他' || c.single_label === '她'));
        if (!c.match_mode || c.label_side !== 'single' || c.right_label !== ''
            || c.correct_key !== (shouldMatch ? 'f' : 'j')) {
          allOk = false; why += ' match logic';
        }
        if (t.stim_code < 200 || t.stim_code > 206) { allOk = false; why += ' match code'; }
      });
      const mSelf = mt.filter(function (t) { return t.cond.association === 'self'; }).length;
      if (mSelf !== mt.length / 2) { allOk = false; why += ' match self=' + mSelf; }
      // 第 1 天的身份任务 self/other 各 52
      if (isDay1) {
        const ident = T.filter(function (t) { return t.task === 'identity'; });
        if (ident.filter(function (t) { return t.cond.association === 'self'; }).length !== 52 ||
            ident.filter(function (t) { return t.cond.association === 'other'; }).length !== 52) {
          allOk = false; why += ' self/other';
        }
      }
      T.forEach(function (t, i) {
        if (t.trial_global !== i + 1) { allOk = false; why += ' global'; }
        const codeOk = t.task === 'match'
          ? (t.stim_code >= 200 && t.stim_code <= 206)
          : (t.stim_code >= 100 && t.stim_code <= 123);
        if (!codeOk) { allOk = false; why += ' code'; }
        if (t.iti_ms < 800 || t.iti_ms > 1000 ||
            t.fix_ms < 400 || t.fix_ms > 600) { allOk = false; why += ' jitter'; }
      });
    }
  });
});
check('60 组 (ID×性别×天)：第1天 416（匹配2组+3选择各2组）、第2天 156（匹配3组）、第3-4天 208（匹配4组）、第5天 312（匹配6组）；每块 52，匹配每格 13/块、选择每格 6或7/块',
      allOk, why.trim());
check('匹配任务无准确率门槛（不像实验3有 90% 达标循环）',
      SPE.buildTrainingPlan(12, 1, 'M').trials.every(function (t) {
        return t.task !== 'match' || t.cond.loop_function === undefined;
      })
      && 'buildTrainingPlan' in SPE && !('matchPassRate' in Config));
check('任务顺序按天轮换：同一 ID 的 day1 与 day2 顺序不同',
      SPE.taskOrderFor(12, 1).join() !== SPE.taskOrderFor(12, 2).join());
check('分组规则：ID<=40 形状组 / >40 颜色组；偶 ID 圆/红=自我',
      SPE.groupInfo(12, 'M').assoc_dim === 'shape'
      && SPE.groupInfo(12, 'M').self_feat === 'circle'
      && SPE.groupInfo(41, 'F').assoc_dim === 'color'
      && SPE.groupInfo(41, 'F').self_feat === 'blue'
      && SPE.groupInfo(12, 'F').pronoun === '她');
check('刺激码公式与 py 一致（100 + 8*task + 4*assoc + 2*target + side）',
      SPE.stimCode('identity', 'self', 'self', 'left') === 100
      && SPE.stimCode('irrelevant', 'other', 'blue', 'right') === 123);

// ---------------------------------------------------------------- 4b. 性别来源
console.log('== 两阶段性别：各自填写、各自保存 ==');
const htmlSrc = inlineScripts[0];
const instructions = read(path.join(ROOT, 'instructions.js'));
const eegSrc = read(path.join(EEG, 'SPE_EEG.py'));
check('训练链接不再要求 URL sex 参数',
      htmlSrc.indexOf("params.get('sex')") === -1
      && htmlSrc.indexOf('缺少或错误参数 sex') === -1
      && htmlSrc.indexOf('&sex=') === -1);
check('训练性别只来自被试表单自报（currentSex / refreshSex）',
      htmlSrc.indexOf('function currentSex()') !== -1
      && htmlSrc.indexOf('function refreshSex()') !== -1
      && htmlSrc.indexOf('refreshSex();') !== -1
      && /on_finish: function \(data\)[\s\S]{0,240}refreshSex\(\)/.test(htmlSrc));
check('不再有跨阶段 / 预置性别的一致性提示屏',
      htmlSrc.indexOf('sex_mismatch') === -1
      && htmlSrc.indexOf('sexMismatch') === -1
      && instructions.indexOf('sexMismatchText') === -1
      && instructions.indexOf('sexCn') === -1);
check('自报性别决定身份任务「他/她」标签（函数型 cond 参数）',
      htmlSrc.indexOf('function condForSex(t)') !== -1
      && htmlSrc.indexOf('return condForSex(t0)') !== -1
      && htmlSrc.indexOf('SPE.groupInfo(id, currentSex() || SEX_PLACEHOLDER)') !== -1);
const identM = SPE.buildTrainingPlan(12, 1, 'M').trials
  .filter(function (t) { return t.task === 'identity'; });
const identF = SPE.buildTrainingPlan(12, 1, 'F').trials
  .filter(function (t) { return t.task === 'identity'; });
check('plan 按性别生成代词：M→他 / F→她',
      identM.some(function (t) {
        return t.cond.left_label === '他' || t.cond.right_label === '他';
      })
      && !identM.some(function (t) {
        return t.cond.left_label === '她' || t.cond.right_label === '她';
      })
      && identF.some(function (t) {
        return t.cond.left_label === '她' || t.cond.right_label === '她';
      })
      && !identF.some(function (t) {
        return t.cond.left_label === '他' || t.cond.right_label === '他';
      }));
check('训练数据各自保存性别（CSV 追加列 + session 快照 + 每行 trial）',
      ["'sex'", "'sex_cn'"].every(function (k) {
        return htmlSrc.indexOf(k) !== -1;
      })
      && htmlSrc.indexOf("sex_source: 'self_report_training'") !== -1
      && htmlSrc.indexOf('data.spe_row.sex = session.sex') !== -1);
check('py 正式阶段同样只信本次自报，且不再读取训练期文件',
      eegSrc.indexOf('load_demographics') === -1
      && eegSrc.indexOf('check_sex_consistency') === -1
      && eegSrc.indexOf('run_demographics_form(ctx)') !== -1
      && eegSrc.indexOf('self_report_formal') !== -1);
check('两侧来源标记互不混用（互不读取、互不核对）',
      htmlSrc.indexOf('self_report_formal') === -1
      && eegSrc.indexOf('self_report_training') === -1);

// ---------------------------------------------------------------- 4c. 2-block + 成绩反馈
console.log('== 每任务 2 个 block 与块成绩反馈 ==');
const rdkSrc = read(path.join(ROOT, 'plugin-spe-rdk.js'));
const instrSrc = read(path.join(ROOT, 'instructions.js'));
const fbPageSrc = htmlSrc.slice(htmlSrc.indexOf('function blockFeedbackPage'),
                                htmlSrc.indexOf('// 点击进入全屏'));
check('RDK 数据行的 block 取自 meta（不再硬编码为 1）',
      rdkSrc.indexOf('block: meta.block') !== -1
      && !/block:\s*1\s*,/.test(rdkSrc));
check('timeline 按任务分组（第2天3组、第3-4天4组、第5天6组），每个 block 后插一个反馈屏',
      htmlSrc.indexOf("var nBlocks = task === 'match' ? plan.match_blocks : Config.TRAIN_BLOCKS;") !== -1
      && htmlSrc.indexOf('for (var b = 1; b <= nBlocks; b++)') !== -1
      && htmlSrc.indexOf('return t.block === blockNo') !== -1
      && htmlSrc.indexOf('timeline.push(blockFeedbackPage(task, blockNo, nBlocks))') !== -1
      && htmlSrc.indexOf('block: t.block, trial_in_block: t.trial_in_block') !== -1
      && SPE.matchBlocksFor(1) === 2
      && SPE.matchBlocksFor(2) === 3
      && SPE.matchBlocksFor(3) === 4
      && SPE.matchBlocksFor(4) === 4
      && SPE.matchBlocksFor(5) === 6);
check('反馈屏不限时、必须按空格继续',
      fbPageSrc.indexOf('duration') === -1
      && htmlSrc.indexOf("choices: [' ']") !== -1
      && htmlSrc.indexOf('response_ends_trial: true') !== -1);
check('反馈屏统计该 block 的正确率与平均反应时（排除无反应 trial）',
      htmlSrc.indexOf('function summarizeBlock') !== -1
      && htmlSrc.indexOf('acc_pct:') !== -1
      && htmlSrc.indexOf('rt_mean_ms:') !== -1
      && htmlSrc.indexOf('isFinite(Number(v))') !== -1
      && htmlSrc.indexOf('recordedRows.push(data.spe_row)') !== -1
      && htmlSrc.indexOf('return r.task === task && r.block === block') !== -1);
check('块反馈文案逐字取自 py 的 block_feedback_text',
      pyCommon.indexOf('正确率 {acc_pct}%，平均反应时 {rt_mean_ms} 毫秒') !== -1
      && SPE.blockFeedbackText(88, 612, 1, 2)
           .indexOf('本组测试，正确率 88%，平均反应时 612 毫秒') === 0
      && instrSrc.indexOf('按空格键继续') !== -1);
check('块成绩写入 jsPsych 数据与会话快照',
      htmlSrc.indexOf('session.block_summaries = blockSummaries') !== -1
      && htmlSrc.indexOf('data.spe_block_summary = get()') !== -1
      && htmlSrc.indexOf('blocks_per_task: Config.TRAIN_BLOCKS') !== -1);
check('CSV 列名仍是 42 + 10，块成绩只进 JSON',
      (htmlSrc.match(/var PY_TRIAL_FIELDS = \[([\s\S]*?)\];/) || [])[1]
        .match(/'[a-z_]+'/g).length === 42
      && (htmlSrc.match(/var EXTRA_FIELDS = \[([\s\S]*?)\];/) || [])[1]
        .match(/'[a-z_]+'/g).length === 10);
check('blockCounts 交叉平衡：4 格 7 次 / 4 格 6 次，两块互补且各 52',
      ['identity', 'relevant', 'irrelevant'].every(function (task) {
        const conds = SPE.buildTaskConditions(
          task, SPE.groupInfo(12, 'M'), Config.TRAIN_SHAPE_PROP, Config.TRAIN_COLOR_PROP);
        const c1 = SPE.blockCounts(conds, 0), c2 = SPE.blockCounts(conds, 1);
        return c1.length === 8
          && c1.filter(function (n) { return n === 7; }).length === 4
          && c2.filter(function (n) { return n === 7; }).length === 4
          && c1.every(function (n, i) { return n + c2[i] === Config.TRAIN_REPS; })
          && c1.reduce(function (a, b) { return a + b; }, 0) === 52
          && c2.reduce(function (a, b) { return a + b; }, 0) === 52;
      }));
check('blockCounts 匹配任务：4 格每块各 13、两块合计 26',
      (function () {
        const conds = SPE.buildMatchConditions(
          SPE.groupInfo(12, 'M'), Config.MATCH_SHAPE_PROP, Config.MATCH_COLOR_PROP);
        const c1 = SPE.blockCounts(conds, 0, Config.MATCH_REPS);
        const c2 = SPE.blockCounts(conds, 1, Config.MATCH_REPS);
        return conds.length === 4
          && c1.length === 4 && c1.every(function (n) { return n === 13; })
          && c2.every(function (n) { return n === 13; })
          && c1.every(function (n, i) { return n + c2[i] === Config.MATCH_REPS; })
          && c1.reduce(function (a, b) { return a + b; }, 0) === 52;
      })());
check('匹配分块按天：第1天2组、第2天3组(156)、第3-4天4组(208)、第5天6组(312)；每组52、每格每块13',
      (function () {
        const conds = SPE.buildMatchConditions(
          SPE.groupInfo(12, 'M'), Config.MATCH_SHAPE_PROP, Config.MATCH_COLOR_PROP);
        // 对给定组数核对：每块每格 13、每块 52、每格合计 reps。
        function blocksOk(nBlocks) {
          const reps = Config.MATCH_REPS_PER_BLOCK * nBlocks;
          const cs = [];
          for (var b = 0; b < nBlocks; b++) {
            cs.push(SPE.blockCounts(conds, b, reps, nBlocks));
          }
          return cs.every(function (c) {
            return c.length === 4 && c.every(function (n) { return n === 13; })
              && c.reduce(function (a, b) { return a + b; }, 0) === 52;
          }) && conds.every(function (c, i) {
            return cs.reduce(function (a, c2) { return a + c2[i]; }, 0) === reps;
          });
        }
        return Config.MATCH_BLOCKS === 2
          && Config.MATCH_BLOCKS_DAY2 === 3
          && Config.MATCH_BLOCKS_DAY3_4 === 4
          && Config.MATCH_BLOCKS_DAY5 === 6
          && SPE.matchBlocksFor(1) === 2
          && SPE.matchBlocksFor(2) === 3
          && [3, 4].every(function (d) { return SPE.matchBlocksFor(d) === 4; })
          && SPE.matchBlocksFor(5) === 6
          && SPE.buildTrainingPlan(12, 1, 'M').trials.length === 416
          && SPE.buildTrainingPlan(12, 2, 'M').trials.length === 156
          && SPE.buildTrainingPlan(12, 2, 'M').match_blocks === 3
          && [3, 4].every(function (d) {
            return SPE.buildTrainingPlan(12, d, 'M').trials.length === 208
              && SPE.buildTrainingPlan(12, d, 'M').match_blocks === 4;
          })
          && SPE.buildTrainingPlan(12, 5, 'M').trials.length === 312
          && SPE.buildTrainingPlan(12, 5, 'M').match_blocks === 6
          && blocksOk(3) && blocksOk(4) && blocksOk(6);
      })());
check('匹配任务条件：4 格 = association × 标签，F/J 与 match 一致',
      (function () {
        const c = SPE.buildMatchConditions(
          SPE.groupInfo(12, 'M'), Config.MATCH_SHAPE_PROP, Config.MATCH_COLOR_PROP);
        return c.length === 4 && c.every(function (x) {
          const sm = (x.association === 'self' && x.single_label === '我')
            || (x.association === 'other' && x.single_label === '他');
          return x.match_mode === true && x.label_side === 'single'
            && x.is_match === sm && x.correct_key === (sm ? 'f' : 'j');
        });
      })());
check('匹配与选择任务多数比例统一为形状 0.65 / 颜色 0.55',
      (function () {
        if (Config.MATCH_SHAPE_PROP !== 0.65 || Config.MATCH_COLOR_PROP !== 0.55
            || Config.TRAIN_SHAPE_PROP !== 0.65 || Config.TRAIN_COLOR_PROP !== 0.55) {
          return false;
        }
        const plan = SPE.buildTrainingPlan(12, 1, 'M');
        const m = plan.trials.filter(function (t) { return t.task === 'match'; });
        const ch = plan.trials.filter(function (t) { return t.task !== 'match'; });
        return m.length > 0 && ch.length > 0
          && m.every(function (t) {
            return t.cond.shape_prop === 0.65 && t.cond.color_prop === 0.55;
          })
          && ch.every(function (t) {
            return t.cond.shape_prop === 0.65 && t.cond.color_prop === 0.55;
          });
      })());
check('RT > 3 s 反馈「太慢！（回答正确/错误）」：训练插件与 EEG 正式实验口径一致',
      (function () {
        const plugin = read(path.join(ROOT, 'plugin-spe-rdk.js'));
        const pyRdk = read(path.join(EEG, 'spe_rdk.py'));
        const pyTasks2 = pyTasks;
        return Config.TOO_SLOW_MS === 3000
          && plugin.indexOf('if (timedOut || rt > Config.TOO_SLOW_MS)') !== -1
          && plugin.indexOf("tooslow: ['太慢！'") !== -1
          && plugin.indexOf("'（回答' + (correct ? '正确' : '错误') + '）'") !== -1
          && plugin.indexOf('drawFeedback(currentFbType(), respKey !== null,') !== -1
          && pyCommon.indexOf('"tooslow": ("太慢！"') !== -1
          && pyCommon.indexOf('（回答正确）') !== -1
          && pyCommon.indexOf('def show_feedback(ctx, fb_type, duration_s=None, correct=None)') !== -1
          && pyRdk.indexOf('correct=(None if timed_out else correct)') !== -1
          && pyRdk.indexOf('or (feedback == "tooslow_only" and fb_type == "tooslow")') !== -1
          && pyRdk.indexOf('too_slow = (not timed_out) and rt_ms > cfg.TOO_SLOW_MS') !== -1
          && pyTasks2.indexOf('feedback="tooslow_only"') !== -1
          && pyNum(pyLogic, 'TOO_SLOW_MS') === 3000;
      })());
check('buildBlockSeq 严格按 counts 生成 52 个 trial',
      (function () {
        const conds = SPE.buildTaskConditions(
          'identity', SPE.groupInfo(12, 'M'), Config.TRAIN_SHAPE_PROP, Config.TRAIN_COLOR_PROP);
        const rng = SPE.makeRng(20261121);
        const seqs = [0, 1].map(function (b) {
          return SPE.buildBlockSeq(conds, SPE.blockCounts(conds, b), rng);
        });
        return seqs.every(function (seq, b) {
          const counts = conds.map(function (c) {
            return seq.filter(function (x) { return x === c; }).length;
          });
          return seq.length === 52
            && counts.every(function (n, i) { return n === SPE.blockCounts(conds, b)[i]; });
        });
      })());

// ---------------------------------------------------------------- 4d. 默认全屏与尺寸重测
console.log('== 默认进入全屏 ==');
check('fullscreen 默认开启，只有显式 fullscreen=0 才关闭',
      htmlSrc.indexOf("params.get('fullscreen') !== '0'") !== -1
      && htmlSrc.indexOf("params.get('fullscreen') === '1'") === -1
      && htmlSrc.indexOf('type: jsPsychFullscreen') !== -1
      && htmlSrc.indexOf("button_label: '进入全屏'") !== -1);
check('全屏屏排在 timeline 最前（人口学表单之前）',
      htmlSrc.indexOf("params.get('fullscreen') !== '0'")
        < htmlSrc.indexOf('// 训练阶段自己填一次人口学'));
check('进入全屏后按新视口重算 scale / sizes / session 快照',
      htmlSrc.indexOf('function remeasureScreen') !== -1
      && htmlSrc.indexOf('Object.assign(sizes, SPE.resolveSizes(scale))') !== -1
      && htmlSrc.indexOf('on_finish: function () { remeasureScreen(); }') !== -1
      && htmlSrc.indexOf('session.screen_size = [W, H]') !== -1
      && near(SPE.computeScale(1920, 970, { mode: 'auto' }), 970 / 1080)
      && SPE.computeScale(1920, 1080, { mode: 'auto' }) === 1);
check('文字屏与反馈屏字号延迟求值，跟随重测后的 sizes',
      htmlSrc.indexOf("typeof opts.font === 'function'") !== -1
      && htmlSrc.indexOf('var stimulus = function () {') !== -1
      && htmlSrc.indexOf('font: function () { return sizes.fontBlockFeedback; }') !== -1
      && htmlSrc.indexOf('font: function () { return sizes.fontEnd; }') !== -1);

// ---------------------------------------------------------------- 5. 尺寸换算
console.log('== 刺激尺寸一致性 ==');
const s1 = SPE.resolveSizes(1);
check('scale=1 时孔径 400 px', s1.aperture === 400);
check('scale=1 时圆点直径 10 px（半径 5）',
      s1.dotDiameter === 10 && s1.dotRadius === 5);
check('scale=1 时方点边长 8.86 px', near(s1.dotSquare, 8.86));
check('scale=1 时每帧步长 2.2 px', near(s1.step, 2.2));
check('scale=1 时标签 x=±384 px、y=310 px',
      s1.labelX === 384 && s1.labelY === 310);
check('1920×1080 上 auto 缩放系数恰为 1',
      SPE.computeScale(1920, 1080, { mode: 'auto' }) === 1);
check('1366×768 上 auto 按 min(W/1920,H/1080) 等比缩放',
      near(SPE.computeScale(1366, 768, { mode: 'auto' }),
           Math.min(1366 / 1920, 768 / 1080)));
check('none 模式固定 1（任何屏幕上都用 py 的原始 CSS 像素）',
      SPE.computeScale(1366, 768, { mode: 'none' }) === 1);
check('manual 模式使用指定系数',
      SPE.computeScale(1920, 1080, { mode: 'manual', manual: 1.25 }) === 1.25);
check('deg 模式按 px/° 换算：40/37.5',
      near(SPE.computeScale(1920, 1080, { mode: 'deg', pxPerDeg: 40, refPxPerDeg: 37.5 }),
           40 / 37.5));
check('deg 模式下孔径 = 400 × pxPerDeg / 37.5',
      near(SPE.resolveSizes(40 / 37.5).aperture, 400 * 40 / 37.5));
const rdk = read(path.join(ROOT, 'plugin-spe-rdk.js'));
const rdkCode = rdk.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '');
check('RDK 插件不硬编码尺寸（全部取自 sizes/Config）',
      !/(?:400|8\.86|2\.2|10\.0)/.test(rdkCode)
      && rdkCode.indexOf('sizes.aperture') !== -1
      && rdkCode.indexOf('sizes.dotRadius') !== -1
      && rdkCode.indexOf('sizes.dotSquare') !== -1
      && rdkCode.indexOf('sizes.step') !== -1);
check('RDK 插件按 60 Hz 归一化运动（高刷屏等效速度不变）',
      rdk.indexOf('1000 / Config.FRAME_RATE') !== -1);
check('CSV 列名包含尺寸核查列',
      ['stim_scale', 'aperture_px', 'dot_diameter_px', 'dot_square_px',
       'move_step_px'].every(function (k) { return html.indexOf("'" + k + "'") !== -1; }));

// ---------------------------------------------------------------- 汇总
console.log('\n结果: ' + PASS + ' 通过, ' + FAIL + ' 失败');
process.exit(FAIL ? 1 : 0);
