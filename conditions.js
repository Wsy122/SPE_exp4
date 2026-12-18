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
 * 每个 block 结束显示该组正确率与平均反应时。选择任务用 6/7 交叉平衡（每格 13 遍）；
 * 匹配任务 4 格各 13/块。第 1 天先匹配再 3 选择 = 416 trial（匹配 2 组），
 * 第 2 天仅匹配 3 组 = 156、第 3-4 天 4 组 = 208、第 5 天 6 组 = 312 trial
 *（见 blockCounts / buildTrainingPlan）。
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

  /**
   * 匹配任务条件（实验3的 perceptual matching task，沿用当前混合点阵插件）：
   *   多数特征归属(2: self/other) × 下方单一文字标签(2: 我/他) = 4 格。
   * 判断「多数特征是否与标签匹配」：self+我 / other+他 → 匹配(F)；其余 → 不匹配(J)。
   * 多数比例取 MATCH_SHAPE_PROP/MATCH_COLOR_PROP（当前与选择任务统一为 0.65/0.55）；
   * 无关维度固定多数色/形，不产生额外格子。
   * 标签先用占位「他」，运行时由 index.html 的 condForSex 按自报性别换成「她」。
   */
  function buildMatchConditions(group, shapeProp, colorProp) {
    var conds = [];
    var isShape = group.assoc_dim === 'shape';
    [['self', group.self_feat], ['other', group.other_feat]].forEach(function (pair) {
      var assoc = pair[0], feat = pair[1];
      ['我', '他'].forEach(function (label) {
        var isMatch = (assoc === 'self' && label === '我')
          || (assoc === 'other' && label === '他');
        conds.push({
          task: 'match',
          association: assoc,
          target_value: feat,
          label_side: 'single',
          correct_key: isMatch ? 'f' : 'j',
          left_label: label,          // 单一标签放在 left_label，右侧留空
          right_label: '',
          single_label: label,
          is_match: isMatch,
          match_mode: true,
          majority_shape: isShape ? feat : 'circle',
          shape_prop: shapeProp,
          majority_color: isShape ? 'red' : feat,
          color_prop: colorProp,
        });
      });
    });
    return conds;
  }

  /** py: stim_code = 100 + 8*task + 4*assoc + 2*target + side */
  function stimCode(task, association, targetValue, side) {
    return 100 + 8 * TASK_IDX[task]
      + 4 * (association === 'self' ? 0 : 1)
      + 2 * TARGET_BIT[targetValue]
      + (side === 'left' ? 0 : 1);
  }

  /** 匹配任务刺激码：200 + 4*assoc + 2*label（我=0 / 他=1），共 200/202/204/206 */
  function matchStimCode(association, label) {
    return Config.MATCH_STIM_CODE_BASE
      + 4 * (association === 'self' ? 0 : 1)
      + 2 * (label === '我' ? 0 : 1);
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
   * 匹配任务组数：第 1 天 2 组、第 2 天 3 组、第 3-4 天 4 组、第 5 天 6 组
   *（选择任务始终 TRAIN_BLOCKS = 2）。
   */
  function matchBlocksFor(day) {
    if (day === 2) { return Config.MATCH_BLOCKS_DAY2; }
    if (day === 5) { return Config.MATCH_BLOCKS_DAY5; }
    if (day >= 3 && day <= 4) { return Config.MATCH_BLOCKS_DAY3_4; }
    return Config.MATCH_BLOCKS;
  }

  /**
   * 每个 block 里各格各自出现的次数（长度 = conds.length 的数组）。
   *
   * 2 个 block（选择任务 / 第 1 天匹配）：沿用原有 6/7 交叉平衡——
   * 每格总共 reps 遍，拆成 base=floor(reps/2) 与 plus=reps-base；
   * conds 中索引 i%4 ∈ {0,3} 的 4 个格子在 block1 拿 plus、block2 拿 base，
   * 其余反过来。于是每块恰 52 trial，每格合计仍是 reps。
   *
   * nBlocks ≠ 2（第 2-5 天匹配的 4 组）：把每格 reps 遍尽量均分到各块，
   * 余数按格子索引轮换分配到不同块，保证各块 trial 数仍是 4×13 = 52。
   */
  function blockCounts(conds, blockIdx, reps, nBlocks) {
    reps = reps === undefined ? Config.TRAIN_REPS : reps;
    nBlocks = nBlocks === undefined ? Config.TRAIN_BLOCKS : nBlocks;
    if (nBlocks === 2) {
      var base2 = Math.floor(reps / 2);      // 选择任务 6；匹配任务 13
      var plus = reps - base2;               // 选择任务 7；匹配任务 13
      return conds.map(function (c, i) {
        var extraOnFirst = (i % 4 === 0 || i % 4 === 3);
        var hasExtra = blockIdx === 0 ? extraOnFirst : !extraOnFirst;
        return hasExtra ? plus : base2;
      });
    }
    var base = Math.floor(reps / nBlocks);
    var rem = reps - base * nBlocks;
    return conds.map(function (c, i) {
      var extra = 0;
      for (var k = 0; k < rem; k++) {
        if ((blockIdx - (i + k) % nBlocks + nBlocks) % nBlocks === 0) { extra += 1; }
      }
      return base + extra;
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
   * 生成一整天的完整试次计划。
   *   第 1 天：匹配任务(2 组) → 3 个选择任务(各 2 组)，4×2×52 = 416 trial。
   *   第 2 天：只做匹配任务，3 组 × 52 = 156 trial。
   *   第 3-4 天：只做匹配任务，4 组 × 52 = 208 trial。
   *   第 5 天：只做匹配任务，6 组 × 52 = 312 trial。
   * 每格每块 13 遍（选择任务 6/7 交叉平衡、两块合计 13）；
   * 其它字段（ITI/注视点抖动、seed、stim_code 公式）保持不变。
   */
  function buildTrainingPlan(id, day, sex) {
    if (Config.TRAIN_BLOCKS !== 2) {
      throw new Error('blockCounts 的交叉平衡只支持 2 个 block');
    }
    var matchBlocks = matchBlocksFor(day);
    var group = groupInfo(id, sex);
    // 第 1 天先匹配、再做 3 个选择任务；其余天只有匹配。
    var tasks = (day === 1)
      ? ['match'].concat(taskOrderFor(id, day))
      : ['match'];
    var seed = id * 100 + day;             // py: seed = subject_id * 100 + day
    var rng = makeRng(seed);
    var trials = [];
    var trialGlobal = 0;

    tasks.forEach(function (task, taskIdx) {
      var isMatch = task === 'match';
      var conds = isMatch
        ? buildMatchConditions(
            group, Config.MATCH_SHAPE_PROP, Config.MATCH_COLOR_PROP)
        : buildTaskConditions(
            task, group, Config.TRAIN_SHAPE_PROP, Config.TRAIN_COLOR_PROP);
      var nBlocks = isMatch ? matchBlocks : Config.TRAIN_BLOCKS;
      var reps = isMatch
        ? Config.MATCH_REPS_PER_BLOCK * nBlocks : Config.TRAIN_REPS;
      for (var b = 0; b < nBlocks; b++) {
        var seq = buildBlockSeq(conds, blockCounts(conds, b, reps, nBlocks), rng);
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
            stim_code: isMatch
              ? matchStimCode(cond.association, cond.single_label)
              : stimCode(task, cond.association,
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

    return { group: group, tasks: tasks, seed: seed,
             match_blocks: matchBlocks, trials: trials };
  }

  Object.assign(SPE, {
    matchBlocksFor: matchBlocksFor,
    TASK_ORDERS: TASK_ORDERS,
    DIM_VALUES: DIM_VALUES,
    groupInfo: groupInfo,
    taskOrderFor: taskOrderFor,
    buildTaskConditions: buildTaskConditions,
    buildMatchConditions: buildMatchConditions,
    blockCounts: blockCounts,
    buildBlockSeq: buildBlockSeq,
    buildTrainingPlan: buildTrainingPlan,
    stimCode: stimCode,
    matchStimCode: matchStimCode,
    makeRng: makeRng,
    shuffledReps: shuffledReps,
    randInt: randInt,
  });
})(typeof window !== 'undefined' ? window : globalThis);
