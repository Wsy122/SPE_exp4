/* -*- coding: utf-8 -*-
 * jsPsych 插件：spe-rdk
 *
 * 用 canvas 精确复现 exp_EEG/spe_rdk.py 的 RDKStim + run_trial：
 *   - 100 个点，圆形孔径 400 px（参考屏），红/蓝 × 圆/方混合；
 *   - 形状 exact 模式（恰好 round(prop*N) 个多数形状），颜色按索引前 n 个/奇偶各半；
 *   - 每点一个固定随机方向，按 60 Hz 等效速度直线运动，出界先退回再中心镜像；
 *   - 一个插件 trial 内跑完 ITI → 注视点(+静默窗口) → 刺激(F/J, 不限时) → 反馈；
 *   - 数据行列名与 exp_EEG/spe_common.py 的 TRIAL_FIELDS 完全一致（末尾追加尺寸核查列）。
 *
 * 注意：这个插件不是 exp1/exp2 里的 plugin-rdk.js。那套是运动一致性(coherence)范式，
 * 只支持单一 dot_shape，无法表现「同一屏里 70% 圆 + 30% 方」和固定颜色比例，
 * 所以按 py 的点阵逻辑单独实现；尺寸参数仍与旧的 RDK 插件一一对应
 * （aperture_width/height ↔ APERTURE_PX，dot_radius ↔ DOT_DIAMETER_PX/2，
 *   dot_side_length ↔ DOT_SQUARE_SIDE_PX，move_distance ↔ MOVE_STEP_PX）。
 */
var jsPsychSpeRdk = (function (jspsych) {
  'use strict';

  var info = {
    name: 'spe-rdk',
    parameters: {
      cond: { type: jspsych.ParameterType.OBJECT, pretty_name: 'Condition', default: null },
      sizes: { type: jspsych.ParameterType.OBJECT, pretty_name: 'Scaled sizes', default: null },
      meta: { type: jspsych.ParameterType.OBJECT, pretty_name: 'Trial meta', default: {} },
      iti_ms: { type: jspsych.ParameterType.INT, pretty_name: 'ITI', default: 800 },
      fix_ms: { type: jspsych.ParameterType.INT, pretty_name: 'Fixation', default: 500 },
      feedback: { type: jspsych.ParameterType.BOOL, pretty_name: 'Feedback', default: true },
    },
  };

  var FONT_FAMILY = '"Microsoft YaHei","PingFang SC","Heiti SC","SimHei",sans-serif';

  function shuffleArray(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  }

  class SpeRdkPlugin {
    constructor(jsPsych) { this.jsPsych = jsPsych; }

    trial(display_element, trial) {
      var jsPsych = this.jsPsych;
      var SPE = window.SPE;
      var Config = SPE.Config;
      var sizes = trial.sizes;
      var cond = trial.cond;
      var meta = trial.meta || {};

      // ---------- 全屏 canvas（挂在 body 上，脱离 jsPsych 容器的尺寸限制） ----------
      var old = document.getElementById('spe-rdk-canvas');
      if (old && old.parentNode) { old.parentNode.removeChild(old); }
      var canvas = document.createElement('canvas');
      canvas.id = 'spe-rdk-canvas';
      canvas.style.cssText = 'position:fixed;left:0;top:0;z-index:9999;display:block;';
      var W = window.innerWidth, H = window.innerHeight;
      var dpr = window.devicePixelRatio || 1;
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      canvas.style.width = W + 'px';
      canvas.style.height = H + 'px';
      document.body.appendChild(canvas);
      var ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var cx = W / 2, cy = H / 2;
      var R = sizes.aperture / 2;
      // py: label_y = -min(APERTURE/2 + LABEL_GAP, H/2 - 40)，屏幕坐标向下为正
      var labelY = Math.min(sizes.labelY, H / 2 - 40 * sizes.scale);

      function setFont(px, bold) {
        ctx.font = (bold ? 'bold ' : '') + Math.max(1, Math.round(px)) + 'px ' + FONT_FAMILY;
      }
      function clear() {
        ctx.fillStyle = Config.BACKGROUND_COLOR;
        ctx.fillRect(0, 0, W, H);
      }
      function drawFixation() {
        clear();
        setFont(sizes.fontFixation, false);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText('+', cx, cy);
      }
      function drawLabels() {
        setFont(sizes.fontLabel, true);
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        if (cond.match_mode) {
          // 匹配任务：只在孔径下方居中显示一个「我 / 他」标签；
          // F = 匹配、J = 不匹配（correct_key 已在条件里按此规则写好）。
          ctx.fillText(cond.single_label, cx, cy + labelY);
        } else {
          ctx.fillText(cond.left_label, cx - sizes.labelX, cy + labelY);
          ctx.fillText(cond.right_label, cx + sizes.labelX, cy + labelY);
        }
      }
      function drawStimulus(dots) {
        clear();
        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, R, 0, Math.PI * 2);
        ctx.clip();                       // 与 py 的圆孔径一致（点不会跑到圈外）
        for (var i = 0; i < dots.length; i++) {
          var d = dots[i];
          ctx.fillStyle = d.color;
          if (d.circle) {
            ctx.beginPath();
            ctx.arc(cx + d.x, cy + d.y, sizes.dotRadius, 0, Math.PI * 2);
            ctx.fill();
          } else {
            var h = sizes.dotSquare / 2;
            ctx.fillRect(cx + d.x - h, cy + d.y - h, sizes.dotSquare, sizes.dotSquare);
          }
        }
        ctx.restore();
        drawLabels();
      }
      function feedbackText(type, answered, correct) {
        var base = FEEDBACK_META[type][0];
        // py: 太慢反馈同时告知该回答的对错（无回答时不追加）。
        if (type !== 'tooslow' || !answered) { return base; }
        return base + '（回答' + (correct ? '正确' : '错误') + '）';
      }
      function drawFeedback(type, answered, correct) {
        var m = FEEDBACK_META[type];
        clear();
        setFont(sizes.fontFeedback, false);   // py: 反馈不加粗
        ctx.fillStyle = m[1];
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(feedbackText(type, answered, correct), cx, cy);
      }

      // ---------- 点阵（移植 RDKStim.__init__） ----------
      var rng = SPE.makeRng(meta.point_seed || (meta.seed || 1) * 100000 + (meta.trial_global || 1));
      var n = Config.N_DOTS;
      var nPrimary = Math.round(cond.shape_prop * n);
      var isPrimary = new Array(n).fill(false);
      var idx = [];
      for (var i = 0; i < n; i++) { idx.push(i); }
      shuffleArray(idx, rng);               // py: rng.choice(n, n_primary, replace=False)
      for (i = 0; i < nPrimary; i++) { isPrimary[idx[i]] = true; }
      var majCircle = cond.majority_shape === 'circle';
      var isCircle = isPrimary.map(function (p) { return majCircle ? p : !p; });

      var nMajorityColor = Math.round(cond.color_prop * n);
      var isMajority = new Array(n).fill(false);
      if (Math.abs(cond.color_prop - 0.5) < 1e-9) {
        for (i = 0; i < n; i += 2) { isMajority[i] = true; }
        nMajorityColor = Math.ceil(n / 2);
      } else {
        for (i = 0; i < nMajorityColor; i++) { isMajority[i] = true; }
      }
      var majColor = cond.majority_color === 'red' ? Config.COLOR_RED : Config.COLOR_BLUE;
      var othColor = cond.majority_color === 'red' ? Config.COLOR_BLUE : Config.COLOR_RED;

      // py 的随机流顺序：先全部 rho，再全部 phi，再全部 theta
      var rhos = [], phis = [], thetas = [];
      for (i = 0; i < n; i++) { rhos.push(rng()); }
      for (i = 0; i < n; i++) { phis.push(rng() * 2 * Math.PI - Math.PI); }
      for (i = 0; i < n; i++) { thetas.push(rng() * 2 * Math.PI - Math.PI); }
      var dots = [];
      var nCircle = 0;
      for (i = 0; i < n; i++) {
        var rho = Math.sqrt(rhos[i]);        // 圆内按面积均匀：sqrt(U)*R
        var x = rho * R * Math.cos(phis[i]);
        var y = rho * R * Math.sin(phis[i]);
        if (isCircle[i]) { nCircle += 1; }
        dots.push({
          x: x, y: y,
          vx: sizes.step * Math.cos(thetas[i]),
          vy: sizes.step * Math.sin(thetas[i]),
          circle: isCircle[i],
          color: isMajority[i] ? majColor : othColor,
        });
      }

      // py: step_frame —— 直线一步，出界先退回再中心镜像
      function stepDots(k) {
        var R2 = R * R;
        for (var j = 0; j < dots.length; j++) {
          var d = dots[j], dx = d.vx * k, dy = d.vy * k;
          d.x += dx; d.y += dy;
          if (d.x * d.x + d.y * d.y > R2) {
            d.x = -(d.x - dx);
            d.y = -(d.y - dy);
          }
        }
      }

      // ---------- 状态机 ----------
      var FEEDBACK_META = {
        correct: ['正确!', Config.COLOR_FEEDBACK_GREEN],
        wrong: ['错误!', Config.COLOR_FEEDBACK_RED],
        toofast: ['太快!', Config.COLOR_FEEDBACK_YELLOW],
        tooslow: ['太慢！', Config.COLOR_FEEDBACK_YELLOW],
      };

      var phase = 'iti';
      var tStart = performance.now();
      var itiDur = trial.iti_ms, fixDur = trial.fix_ms;
      var fixStart = null, quietSince = null;
      var stimOnset = null, respKey = null, respAbs = null;
      var frameDts = [], lastFrame = null;
      var rafId = null, finished = false;
      var deadline = Config.RESPONSE_DEADLINE_MS;

      function onKeyDown(e) {
        if (e.repeat) { return; }
        var k = (e.key || '').toLowerCase();
        if (k !== 'f' && k !== 'j') { return; }
        if (phase === 'fixation' || phase === 'quiet') {
          quietSince = null;                   // py: 有按键就重新计静默窗口
          return;
        }
        if (phase === 'stimulus' && respKey === null) {
          e.preventDefault();
          respKey = k;
          respAbs = performance.now();
        }
      }
      document.addEventListener('keydown', onKeyDown);

      function cleanup() {
        finished = true;
        if (rafId) { cancelAnimationFrame(rafId); }
        document.removeEventListener('keydown', onKeyDown);
        if (canvas.parentNode) { canvas.parentNode.removeChild(canvas); }
        window.SPE_CLEANUP_RDK = null;
      }
      // ESC 提前结束实验时由 index.html 调用，避免残留 canvas / 键盘监听
      window.SPE_CLEANUP_RDK = cleanup;

      function tick(now) {
        if (finished) { return; }
        if (phase === 'iti') {
          if (now - tStart < itiDur) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          clear();
          phase = 'fixation';
          fixStart = now;
          quietSince = null;
          drawFixation();
          rafId = requestAnimationFrame(tick);
          return;
        }
        if (phase === 'fixation') {
          if (now - fixStart < fixDur) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          // 注视点结束后才进入静默窗口（画面仍显示注视点）
          phase = 'quiet';
          quietSince = now;
          rafId = requestAnimationFrame(tick);
          return;
        }
        if (phase === 'quiet') {
          // py: 注视点后再等 200 ms 无 f/j 才呈现刺激；持续按键最多等 2 s
          if (quietSince === null) { quietSince = now; }
          var quietDone = now - quietSince >= Config.KEYS_QUIET_MS;
          var quietTimeout = now - fixStart >= fixDur + Config.KEYS_QUIET_TIMEOUT_MS;
          if (!quietDone && !quietTimeout) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          phase = 'stimulus';
          stimOnset = performance.now();
          lastFrame = stimOnset;
          drawStimulus(dots);
          rafId = requestAnimationFrame(tick);
          return;
        }
        if (phase === 'stimulus') {
          var dt = now - lastFrame;
          lastFrame = now;
          frameDts.push(dt);
          // 60 Hz 归一化：高刷屏上等效速度仍是 MOVE_STEP_PX × 60 px/s
          var k = dt / (1000 / Config.FRAME_RATE);
          stepDots(k);
          drawStimulus(dots);
          if (respKey !== null || (deadline !== null && now - stimOnset >= deadline)) {
            respAbs = respAbs === null ? performance.now() : respAbs;
            if (!trial.feedback) { finishTrial(); return; }
            phase = 'feedback';
            feedbackStart = performance.now();
            drawFeedback(currentFbType(), respKey !== null,
                         respKey !== null && respKey === cond.correct_key);
            rafId = requestAnimationFrame(tick);
            return;
          }
          rafId = requestAnimationFrame(tick);
          return;
        }
        if (phase === 'feedback') {
          if (trial.feedback && now - feedbackStart < Config.FEEDBACK_MS) {
            rafId = requestAnimationFrame(tick);
            return;
          }
          finishTrial();
        }
      }

      var feedbackStart = null;
      function currentFbType() {
        var timedOut = respKey === null;
        var rt = respKey === null ? null : respAbs - stimOnset;
        // 不限时；超时或 RT 超过 3 s 一律反馈「太慢！（回答正确/错误）」（优先于对错/太快）。
        if (timedOut || rt > Config.TOO_SLOW_MS) { return 'tooslow'; }
        if (rt < Config.TOO_FAST_MS) { return 'toofast'; }
        if (respKey === cond.correct_key) { return 'correct'; }
        return 'wrong';
      }

      function finishTrial() {
        if (finished) { return; }
        cleanup();

        var timedOut = respKey === null;
        var rtMs = timedOut ? null : Math.round((respAbs - stimOnset) * 10) / 10;
        var tooFast = !timedOut && rtMs < Config.TOO_FAST_MS;
        var correct = !timedOut && respKey === cond.correct_key;
        var fbType = currentFbType();
        var dts = frameDts.length > 1 ? frameDts.slice(1) : [];
        var frameMean = dts.length
          ? dts.reduce(function (a, b) { return a + b; }, 0) / dts.length : 0;
        var frameMax = dts.length ? Math.max.apply(null, dts) : 0;
        var nRed = cond.majority_color === 'red' ? nMajorityColor : n - nMajorityColor;
        var version = (typeof jsPsych.version === 'function') ? jsPsych.version() : '7.3.4';

        var row = {
          subject_id: meta.subject_id,
          day: meta.day,
          phase: 'training',
          task: meta.task,
          block: meta.block,                 // 训练每任务 2 个 block，由 timeline 传入
          trial_in_block: meta.trial_in_block,
          trial_global: meta.trial_global,
          association: cond.association,
          target_value: cond.target_value,
          label_side: cond.label_side,
          correct_key: cond.correct_key,
          left_label: cond.left_label,
          right_label: cond.right_label,
          majority_shape: cond.majority_shape,
          shape_prop: cond.shape_prop,
          n_circle: nCircle,
          n_square: n - nCircle,
          majority_color: cond.majority_color,
          color_prop: cond.color_prop,
          n_red: nRed,
          n_blue: n - nRed,
          stim_code: meta.stim_code,
          stim_onset_abs: (stimOnset / 1000).toFixed(6),
          stim_marker_send_abs: '',          // 线上版没有并口 marker
          fix_dur_ms: Math.round((stimOnset - fixStart) * 10) / 10,
          iti_dur_ms: Math.round((fixStart - tStart) * 10) / 10,
          deadline_s: deadline === null ? '' : deadline / 1000,
          response_key: respKey || '',
          response_abs: (respAbs / 1000).toFixed(6),
          rt_ms: rtMs === null ? '' : rtMs,
          correct: correct ? 1 : 0,
          timed_out: timedOut ? 1 : 0,
          too_fast: tooFast ? 1 : 0,
          feedback_type: trial.feedback ? fbType : '',
          frame_mean_ms: Math.round(frameMean * 1000) / 1000,
          frame_max_ms: Math.round(frameMax * 1000) / 1000,
          n_frames: frameDts.length,
          n_dropped: '',
          seed: meta.seed,
          psychopy_version: '',              // 保留列名；线上版不用 PsychoPy
          marker_backend: 'jsPsych/browser',
          note: 'jsPsych ' + version + '; scale=' + Number(sizes.scale).toFixed(4),
          // ---- 附加列：用于事后核对「与 py 的刺激尺寸一致」 ----
          stim_scale: sizes.scale,
          aperture_px: sizes.aperture,
          dot_diameter_px: sizes.dotDiameter,
          dot_square_px: sizes.dotSquare,
          move_step_px: sizes.step,
          screen_w: W,
          screen_h: H,
          device_pixel_ratio: dpr,
        };

        jsPsych.finishTrial({
          spe_row: row,
          rt: rtMs,
          response: respKey,
          correct: correct,
          trial_phase: 'training',
        });
      }

      clear();
      rafId = requestAnimationFrame(tick);
    }
  }

  SpeRdkPlugin.info = info;
  return SpeRdkPlugin;
})(jsPsychModule);
