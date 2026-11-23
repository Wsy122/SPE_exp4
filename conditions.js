/* -*- coding: utf-8 -*-
 * SPE 线上训练（jsPsych）——分组、任务顺序、条件与试次序列
 *
 * 逐行移植 exp_EEG/spe_logic.py 第 3-5 节：
 *   get_group_info / task_order_for / build_task_conditions / stim_code
 * 以及 spe_tasks.py 的 _shuffled_reps（每遍独立洗牌）。
 *
 * 唯一不同：Python 用 random.Random(seed) / numpy.default_rng(seed)，
 * 浏览器用 mulberry32(seed)（可复现、跨浏览器一致）。随机序列的具体数值
 * 与 py 不同，但分组规则、条件格数、每格重复数、任务顺序与 trial 总数完全一致。
 *
 * 线上训练另有一处流程差异：每任务拆成 TRAIN_BLOCKS = 2 个 block（各 52 trial），
 * 每个 block 结束显示该组正确率与平均反应时。拆分采用 6/7 交叉平衡，
 * 因此每格仍是 13 遍、每任务 104 trial、每天 312 trial 均不变（见 blockCounts）。
 */
(function (root) {
  'use strict';

  var SPE = root.SPE = root.SPE || {};
  var Config = SPE.Config;

  var TASK_IDX = { identity: 0, relevant: 1, irrelevant: 2 };
  var TARGET_BIT = { self: 0, other: 1, circle: 0, square: 1, red: 0, blue: 1 };
  var DIM_VALUES = { shape: ['circle', 'square'], color: ['red', 'blue'] };
  var SHAPE_LABELS = { circle: ['圆', '方'], square: ['方', '圆'] };
  var COLOR_LABELS = { red: ['红', '蓝'], blue: ['蓝', '红'] };
  var TASK_ORDERS = [
    ['shape', 'color', 'identity'],
    ['shape', 'identity', 'color'],
    ['color', 'shape', 'identity'],
    ['color', 'identity', 'shape'],
    ['identity', 'shape', 'color'],
    ['identity', 'color', 'shape'],
  ];

  function otherDim(dim) { return dim === 'shape' ? 'color' : 'shape'; }

  function otherFeat(feat) {
    if (feat === 'circle') { return 'square'; }
    if (feat === 'square') { return 'circle'; }
    return feat === 'red' ? 'blue' : 'red';
  }

  /** py: get_group_info(subject_id, sex) */
  function groupInfo(id, sex) {
    var assocDim = id <= Config.SHAPE_GROUP_ID_MAX ? 'shape' : 'color';
    var selfFeat = assocDim === 'shape'
      ? (id % 2 === 0 ? 'circle' : 'square')
      : (id % 2 === 0 ? 'red' : 'blue');
    return {
      assoc_dim: assocDim,
      self_feat: selfFeat,
      other_feat: otherFeat(selfFeat),
      pronoun: sex === 'M' ? '他' : '她',
    };
  }

  /** py: task_order_for(subject_id, day, rotate_by_day=True) */
  function taskOrderFor(id, day) {
    var idx = (id - 1) % 6;
    if (Config.TRAIN_ORDER_ROTATE_BY_DAY && day !== null && day !== undefined) {
      idx = (idx + day - 1) % 6;
    }
    var assocDim = groupInfo(id, 'M').assoc_dim;
    return TASK_ORDERS[idx].map(function (tok) {
      if (tok === 'identity') { return 'identity'; }
      return tok === assocDim ? 'relevant' : 'irrelevant';
    });
  }

  /** py: _make_cond */
  function makeCond(task, association, targetValue, side, labels,
                    shapeMajority, colorMajority, shapeProp, colorProp) {
    var left = side === 'left' ? labels[0] : labels[1];
    var right = side === 'left' ? labels[1] : labels[0];
    return {
      task: task,
      association: association,
      target_value: targetValue,
      label_side: side,
      correct_key: side === 'left' ? 'f' : 'j',
      left_label: left,
      right_label: right,
      majority_shape: shapeMajority,
      shape_prop: shapeProp,
      majority_color: colorMajority,
      color_prop: colorProp,
    };
  }

  /** py: _build_identity_conditions —— 关联(2) × 无关维度多数(2) × 标签侧(2) = 8 格 */
  function buildIdentityConditions(group, shapeProp, colorProp) {
    var conds = [];
    var assocDim = group.assoc_dim;
    var other = otherDim(assocDim);
    var pairs = [['self', group.self_feat], ['other', group.other_feat]];
    pairs.forEach(function (pair) {
      var assoc = pair[0], assocMajority = pair[1];
      DIM_VALUES[other].forEach(function (otherMajority) {
        ['left', 'right'].forEach(function (side) {
          var labels = assoc === 'self'
            ? ['我', group.pronoun] : [group.pronoun, '我'];
          conds.push(makeCond(
            'identity', assoc, assoc, side, labels,
            assocDim === 'shape' ? assocMajority : otherMajority,
            assocDim === 'color' ? assocMajority : otherMajority,
            shapeProp, colorProp));
        });
      });
    });
    return conds;
  }

  /** py: _build_discrimination_conditions —— 判断维度(2) × 另一维度(2) × 侧(2) = 8 格 */
  function buildDiscriminationConditions(task, judgedDim, group,
                                         shapeProp, colorProp) {
    var conds = [];
    var assocDim = group.assoc_dim;
    var other = otherDim(judgedDim);
    var labelsFn = judgedDim === 'shape' ? SHAPE_LABELS : COLOR_LABELS;
    DIM_VALUES[judgedDim].forEach(function (judgedMajority) {
      DIM_VALUES[other].forEach(function (otherMajority) {
        var assocMajority = judgedDim === assocDim ? judgedMajority : otherMajority;
        var association = assocMajority === group.self_feat ? 'self' : 'other';
        ['left', 'right'].forEach(function (side) {
          conds.push(makeCond(
            task, association, judgedMajority, side, labelsFn[judgedMajority],
            judgedDim === 'shape' ? judgedMajority : otherMajority,
            judgedDim === 'color' ? judgedMajority : otherMajority,
            shapeProp, colorProp));
        });
      });
    });
    return conds;
  }

  /** py: build_task_conditions(task, group, shape_prop, color_prop) */
  function buildTaskConditions(task, group, shapeProp, colorProp) {
    if (task === 'identity') {
      return buildIdentityConditions(group, shapeProp, colorProp);
    }
    var judged = task === 'relevant'
      ? group.assoc_dim : otherDim(group.assoc_dim);
    return buildDiscriminationConditions(task, judged, group,
                                         shapeProp, colorProp);
  }

  /** py: stim_code = 100 + 8*task + 4*assoc + 2*target + side */
  function stimCode(task, association, targetValue, side) {
    return 100 + 8 * TASK_IDX[task]
      + 4 * (association === 'self' ? 0 : 1)
      + 2 * TARGET_BIT[targetValue]
      + (side === 'left' ? 0 : 1);
  }

  // ---------- 可复现随机数（mulberry32） ----------
  function makeRng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function shuffle(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i]; arr[i] = arr[j]; arr[j] = tmp;
    }
    return arr;
  }

  /** py: _shuffled_reps —— 条件集 × reps，每遍独立洗牌 */
  function shuffledReps(conds, reps, rng) {
    var out = [];
    for (var r = 0; r < reps; r++) {
      var rep = conds.slice();
      shuffle(rep, rng);
      out = out.concat(rep);
    }
    return out;
  }

  /** py: random.Random.randint(min, max)，闭区间 */
  function randInt(rng, lo, hi) {
    return Math.floor(rng() * (hi - lo + 1)) + lo;
  }

  /**
   * 每个 block 里 8 格各自出现的次数（长度 8 的数组）。
   *
   * 每格总共 TRAIN_REPS = 13 遍，拆到 2 个 block 只能是 6 + 7。
   * conds 中索引 i%4 ∈ {0,3} 的 4 个格子在 block1 拿 7 次、block2 拿 6 次，
   * 其余 4 个格子反过来。conds 的构造顺序保证这 4 个格子里 self / other 各 2 个，
   * 于是每个 block 内 self / other 各 26 trial，两个 block 合计各 52；
   * 两个 block 各 4×7 + 4×6 = 52 trial，每格合计仍是 13。
   */
  function blockCounts(conds, blockIdx) {
    var base = Math.floor(Config.TRAIN_REPS / 2);        // 6
    var plus = Config.TRAIN_REPS - base;                 // 7
    return conds.map(function (c, i) {
      var extraOnFirst = (i % 4 === 0 || i % 4 === 3);
      var hasExtra = blockIdx === 0 ? extraOnFirst : !extraOnFirst;
      return hasExtra ? plus : base;
    });
  }

  /**
   * 按 counts 生成一个 block 的条件序列：
   * 先排 min(counts) 遍完整 8 格（每遍独立洗牌，与 py 的 _shuffled_reps 同款），
   * 再把多出来的格子随机插入到序列各处，避免它们集中在 block 末尾。
   */
  function buildBlockSeq(conds, counts, rng) {
    var base = Math.min.apply(null, counts);
    var out = [];
    for (var r = 0; r < base; r++) {
      var rep = conds.slice();
      shuffle(rep, rng);
      out = out.concat(rep);
    }
    var extra = [];
    counts.forEach(function (c, i) {
      for (var k = base; k < c; k++) { extra.push(conds[i]); }
    });
    shuffle(extra, rng);
    extra.forEach(function (c) {
      var pos = Math.floor(rng() * (out.length + 1));
      out.splice(pos, 0, c);
    });
    return out;
  }

  /**
   * 生成一整天（3 任务 × 2 block × 52 trial = 312）的完整试次计划。
   * 与 py 的顺序一致：任务 1 → 该任务各 trial 依次取 ITI/注视点抖动
   * → 任务 2 → ……（共用同一随机流）；py 的单 block 在这里按 6/7 拆成两块。
   */
  function buildTrainingPlan(id, day, sex) {
    if (Config.TRAIN_BLOCKS !== 2) {
      throw new Error('blockCounts 的交叉平衡只支持 2 个 block');
    }
    var group = groupInfo(id, sex);
    var tasks = taskOrderFor(id, day);
    var seed = id * 100 + day;             // py: seed = subject_id * 100 + day
    var rng = makeRng(seed);
    var trials = [];
    var trialGlobal = 0;

    tasks.forEach(function (task, taskIdx) {
      var conds = buildTaskConditions(
        task, group, Config.TRAIN_SHAPE_PROP, Config.TRAIN_COLOR_PROP);
      for (var b = 0; b < Config.TRAIN_BLOCKS; b++) {
        var seq = buildBlockSeq(conds, blockCounts(conds, b), rng);
        seq.forEach(function (cond, k) {
          var iti = randInt(rng, Config.ITI_MS[0], Config.ITI_MS[1]);
          var fix = randInt(rng, Config.FIXATION_MS[0], Config.FIXATION_MS[1]);
          trialGlobal += 1;
          trials.push({
            subject_id: id,
            day: day,
            phase: 'training',
            task: task,
            task_index: taskIdx + 1,
            block: b + 1,
            trial_in_block: k + 1,
            trial_global: trialGlobal,
            cond: cond,
            stim_code: stimCode(task, cond.association,
                                cond.target_value, cond.label_side),
            iti_ms: iti,
            fix_ms: fix,
            seed: seed,
            // 点阵用独立随机流，避免与 trial 序列互相影响
            point_seed: seed * 100000 + trialGlobal,
          });
        });
      }
    });

    return { group: group, tasks: tasks, seed: seed, trials: trials };
  }

  Object.assign(SPE, {
    TASK_ORDERS: TASK_ORDERS,
    DIM_VALUES: DIM_VALUES,
    groupInfo: groupInfo,
    taskOrderFor: taskOrderFor,
    buildTaskConditions: buildTaskConditions,
    blockCounts: blockCounts,
    buildBlockSeq: buildBlockSeq,
    buildTrainingPlan: buildTrainingPlan,
    stimCode: stimCode,
    makeRng: makeRng,
    shuffledReps: shuffledReps,
    randInt: randInt,
  });
})(typeof window !== 'undefined' ? window : globalThis);
