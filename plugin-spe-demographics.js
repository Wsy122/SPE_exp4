/* -*- coding: utf-8 -*-
 * jsPsych 插件：spe-demographics
 *
 * 等价复现 exp_EEG/spe_common.py 的 run_demographics_form（人口学自报问卷）：
 * 一屏四题：性别 / 年龄 / 利手 / 色觉，全部必填后提交。
 * 这里的性别是训练阶段唯一真源：被试自报后写入 localStorage，并决定
 * 「他/她」代词；正式 EEG 阶段另有自己的一次自报，两者互不读取、互不核对。
 * 用纯 HTML 实现，不依赖 SurveyJS（比 exp1/exp2 的 plugin-survey1.js 更轻、
 * 更适合线上部署），字段名与 py 版一致，便于数据合并。
 */
var jsPsychSpeDemographics = (function (jspsych) {
  'use strict';

  var info = {
    name: 'spe-demographics',
    parameters: {
      sizes: { type: jspsych.ParameterType.OBJECT, pretty_name: 'Scaled sizes', default: null },
    },
  };

  var FONT_FAMILY = '"Microsoft YaHei","PingFang SC","Heiti SC","SimHei",sans-serif';

  function radioGroup(name, values, fontPx) {
    return values.map(function (v) {
      return '<label style="font-size:' + fontPx + 'px;margin-right:28px;cursor:pointer;">'
        + '<input type="radio" name="' + name + '" value="' + v + '" '
        + 'style="transform:scale(1.4);margin-right:8px;">' + v + '</label>';
    }).join('');
  }

  class SpeDemographicsPlugin {
    constructor(jsPsych) { this.jsPsych = jsPsych; }

    trial(display_element, trial) {
      var s = trial.sizes;
      var start = performance.now();
      var fTitle = Math.round(s.fontQuestionTitle);
      var fPrompt = Math.round(s.fontQuestionPrompt);
      var fBtn = Math.round(s.fontButton);

      display_element.innerHTML =
        '<div id="spe-demo" style="max-width:900px;margin:0 auto;color:#fff;'
        + 'text-align:left;font-family:' + FONT_FAMILY + ';">'
        + '<h2 style="font-size:' + fTitle + 'px;text-align:center;margin-bottom:24px;">'
        + '请填写基本信息</h2>'
        + '<div style="font-size:' + fPrompt + 'px;margin:18px 0;">性别<br>'
        + radioGroup('sex', ['男', '女'], fBtn) + '</div>'
        + '<div style="font-size:' + fPrompt + 'px;margin:18px 0;">'
        + '年龄（请用数字键盘输入）<br>'
        + '<input type="number" name="age" min="0" max="100" '
        + 'style="font-size:' + fBtn + 'px;padding:4px 10px;width:120px;"></div>'
        + '<div style="font-size:' + fPrompt + 'px;margin:18px 0;">利手或惯用手<br>'
        + radioGroup('handedness', ['左', '右'], fBtn) + '</div>'
        + '<div style="font-size:' + fPrompt + 'px;margin:18px 0;">是否为色盲或色弱<br>'
        + radioGroup('color_vision', ['色盲', '色弱', '都不是', '不确定'], fBtn)
        + '</div>'
        + '<div style="text-align:center;margin-top:28px;">'
        + '<button id="spe-demo-submit" class="jspsych-btn" '
        + 'style="font-size:' + fBtn + 'px;padding:8px 28px;">提交</button></div>'
        + '<div id="spe-demo-hint" style="color:#ff5555;font-size:' + fBtn
        + 'px;text-align:center;margin-top:12px;height:1.4em;"></div>'
        + '</div>';

      var root = display_element.querySelector('#spe-demo');
      var hint = display_element.querySelector('#spe-demo-hint');
      var self = this;
      display_element.querySelector('#spe-demo-submit').addEventListener('click', function () {
        function val(name) {
          var el = root.querySelector('input[name="' + name + '"]:checked');
          if (el) { return el.value; }
          var input = root.querySelector('input[name="' + name + '"]');
          return input && input.value !== '' ? input.value : '';
        }
        var response = {
          sex: val('sex'),
          age: val('age'),
          handedness: val('handedness'),
          color_vision: val('color_vision'),
        };
        var complete = Object.keys(response).every(function (k) {
          return response[k] !== '' && response[k] !== undefined;
        });
        if (!complete) {
          hint.textContent = '请完成所有题目后再提交';
          return;
        }
        self.jsPsych.finishTrial({
          response: response,
          rt: Math.round(performance.now() - start),
        });
      });
    }
  }

  SpeDemographicsPlugin.info = info;
  return SpeDemographicsPlugin;
})(jsPsychModule);
