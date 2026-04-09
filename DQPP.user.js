// ==UserScript==
// @name         DQPP - Deep Question Paper Pilot
// @namespace    http://tampermonkey.net/
// @version      3.0
// @description  AI 自动答题：支持判断题/单选题/多选题/填空题，DeepSeek / MiMo / OpenAI 兼容格式
// @match        http://*/*
// @grant        GM_xmlhttpRequest
// @grant        GM_setValue
// @grant        GM_getValue
// @connect      *
// ==/UserScript==

(function () {
  'use strict';

  /* ==================== 持久化配置 ==================== */
  const CFG = {
    provider: GM_getValue('dqpp_provider', 'deepseek'),
    apiBase:  GM_getValue('dqpp_apiBase', ''),
    model:    GM_getValue('dqpp_model', ''),
    delay:    GM_getValue('dqpp_delay', 800),
    retries:  GM_getValue('dqpp_retries', 2),
    keys:     GM_getValue('dqpp_keys', {}),
  };

  CFG.apiKey = CFG.keys[CFG.provider] || GM_getValue('dqpp_apiKey', '');

  /* ==================== 服务商预设 ==================== */
  const PRESETS = {
    deepseek: { url: 'https://api.deepseek.com',        model: 'deepseek-chat' },
    mimo:     { url: 'https://api.xiaomimimo.com/v1',   model: 'mimo-v2-pro' },
    openai:   { url: 'https://api.openai.com/v1',       model: 'gpt-3.5-turbo' },
    custom:   { url: '', model: '' },
  };

  if (!CFG.apiBase && PRESETS[CFG.provider]) {
    CFG.apiBase = PRESETS[CFG.provider].url;
    CFG.model   = PRESETS[CFG.provider].model;
  }

  let running = false;
  let paused  = false;

  /* ==================== UI 面板 ==================== */
  const panel = document.createElement('div');
  panel.id = 'dqpp-panel';
  panel.innerHTML = `
    <style>
      @keyframes dqpp-shimmer {
        0% { background-position: -200% 0; }
        100% { background-position: 200% 0; }
      }
      @keyframes dqpp-breathe {
        0%, 100% { opacity: 0.6; }
        50% { opacity: 1; }
      }
      @keyframes dqpp-blink {
        0%, 100% { opacity: 1; }
        50% { opacity: 0; }
      }
      @keyframes dqpp-ripple {
        0% { transform: scale(0); opacity: 0.6; }
        100% { transform: scale(4); opacity: 0; }
      }
      @keyframes dqpp-spin {
        from { transform: rotate(0deg); }
        to { transform: rotate(360deg); }
      }
      @keyframes dqpp-float {
        0%, 100% { transform: translateY(0); }
        50% { transform: translateY(-2px); }
      }
      #dqpp-panel {
        position: fixed; top: 12px; right: 12px; z-index: 99999;
        background: rgba(10, 14, 26, 0.85);
        backdrop-filter: blur(20px) saturate(1.4);
        -webkit-backdrop-filter: blur(20px) saturate(1.4);
        border: 1px solid rgba(110, 140, 255, 0.15);
        border-radius: 16px;
        padding: 0; width: 280px;
        box-shadow:
          0 8px 32px rgba(0, 0, 0, 0.4),
          0 0 0 1px rgba(255, 255, 255, 0.04) inset,
          0 1px 0 rgba(255, 255, 255, 0.06) inset;
        font-family: 'SF Pro Text', -apple-system, 'Segoe UI', 'Cascadia Code', sans-serif;
        font-size: 12px; color: #e0e6ff;
        overflow: hidden;
      }
      #dqpp-panel::before {
        content: ''; position: absolute; top: 0; left: 0; right: 0; bottom: 0;
        background: linear-gradient(
          135deg,
          rgba(100, 120, 255, 0.06) 0%,
          transparent 40%,
          transparent 60%,
          rgba(180, 100, 255, 0.04) 100%
        );
        pointer-events: none; z-index: 0;
      }
      #dqpp-header {
        padding: 10px 14px;
        background: rgba(255, 255, 255, 0.03);
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        display: flex; align-items: center; justify-content: space-between;
        cursor: move; user-select: none; position: relative; z-index: 1;
      }
      #dqpp-header h3 {
        margin: 0; font-size: 13px; font-weight: 700;
        background: linear-gradient(135deg, #7b8cff, #b48aff, #ff8aec);
        background-size: 200% 200%;
        animation: dqpp-shimmer 4s ease-in-out infinite;
        -webkit-background-clip: text; -webkit-text-fill-color: transparent;
        background-clip: text;
      }
      #dqpp-header .dqpp-toggle {
        width: 28px; height: 28px; border-radius: 8px;
        background: rgba(255, 255, 255, 0.05);
        border: 1px solid rgba(255, 255, 255, 0.08);
        display: flex; align-items: center; justify-content: center;
        cursor: pointer; font-size: 13px; color: rgba(200, 210, 255, 0.5);
        transition: all .25s; position: relative; overflow: hidden;
      }
      #dqpp-header .dqpp-toggle:hover {
        background: rgba(110, 140, 255, 0.15);
        border-color: rgba(110, 140, 255, 0.3);
        color: #a0b0ff;
        transform: rotate(90deg);
      }
      #dqpp-header .dqpp-toggle:active {
        transform: rotate(90deg) scale(0.9);
      }
      #dqpp-settings {
        padding: 10px 14px;
        border-bottom: 1px solid rgba(255, 255, 255, 0.06);
        display: none; position: relative; z-index: 1;
      }
      #dqpp-settings.open { display: block; }
      #dqpp-panel label.field {
        display: block; margin-bottom: 4px;
        color: rgba(160, 180, 255, 0.5); font-size: 10px; font-weight: 600;
        text-transform: uppercase; letter-spacing: 1px;
      }
      #dqpp-panel input[type="text"],
      #dqpp-panel input[type="password"],
      #dqpp-panel input[type="number"],
      #dqpp-panel select {
        width: 100%; padding: 7px 10px; margin-bottom: 8px;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        box-sizing: border-box; font-size: 12px;
        background: rgba(255, 255, 255, 0.04);
        color: #e0e6ff; font-family: inherit;
        transition: all .25s; outline: none;
      }
      #dqpp-panel input:focus, #dqpp-panel select:focus {
        border-color: rgba(110, 140, 255, 0.4);
        background: rgba(110, 140, 255, 0.08);
        box-shadow: 0 0 0 3px rgba(110, 140, 255, 0.1);
      }
      #dqpp-panel select option { background: #0a0e1a; color: #e0e6ff; }
      #dqpp-panel .row { display: flex; gap: 8px; margin-bottom: 0; }
      #dqpp-panel .row > div { flex: 1; }
      #dqpp-body {
        padding: 10px 14px; position: relative; z-index: 1;
      }
      #dqpp-panel .btn-row { display: flex; gap: 6px; margin-top: 8px; }
      #dqpp-panel button {
        flex: 1; padding: 7px 0;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 10px;
        cursor: pointer; font-size: 11px; font-weight: 600;
        transition: all .2s; letter-spacing: 0.3px;
        font-family: inherit;
        background: rgba(255, 255, 255, 0.04);
        color: rgba(200, 210, 255, 0.7);
        position: relative; overflow: hidden;
      }
      #dqpp-panel button:hover:not(:disabled) {
        background: rgba(110, 140, 255, 0.12);
        border-color: rgba(110, 140, 255, 0.25);
        color: #c0d0ff;
        transform: translateY(-1px);
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.2);
      }
      #dqpp-panel button:active:not(:disabled) {
        transform: translateY(0) scale(0.96);
        transition: all .08s;
      }
      #dqpp-panel button:disabled {
        opacity: 0.3; cursor: default;
      }
      #dqpp-panel button .ripple {
        position: absolute; border-radius: 50%;
        background: rgba(255, 255, 255, 0.15);
        animation: dqpp-ripple .5s ease-out forwards;
        pointer-events: none;
      }
      #dqpp-go {
        background: linear-gradient(135deg, rgba(100, 130, 255, 0.2), rgba(160, 100, 255, 0.2));
        border-color: rgba(110, 140, 255, 0.2);
        color: #a0b8ff;
      }
      #dqpp-go:hover:not(:disabled) {
        background: linear-gradient(135deg, rgba(100, 130, 255, 0.3), rgba(160, 100, 255, 0.3));
        color: #c0d0ff;
        box-shadow: 0 4px 16px rgba(100, 130, 255, 0.15);
      }
      #dqpp-pause { color: #ffc87c; }
      #dqpp-pause:hover:not(:disabled) {
        background: rgba(255, 200, 120, 0.1);
        border-color: rgba(255, 200, 120, 0.25);
      }
      #dqpp-stop { color: #ff8a9e; }
      #dqpp-stop:hover:not(:disabled) {
        background: rgba(255, 100, 130, 0.1);
        border-color: rgba(255, 100, 130, 0.25);
      }
      #dqpp-snap { color: #7ce0ff; }
      #dqpp-snap:hover:not(:disabled) {
        background: rgba(100, 220, 255, 0.1);
        border-color: rgba(100, 220, 255, 0.25);
      }
      #dqpp-clear { color: rgba(160, 180, 255, 0.35); }
      #dqpp-status {
        margin-top: 8px; padding: 7px 10px;
        background: rgba(255, 255, 255, 0.03);
        border: 1px solid rgba(255, 255, 255, 0.06);
        border-radius: 10px; min-height: 16px;
        color: rgba(160, 180, 255, 0.7);
        font-size: 11px; letter-spacing: 0.3px;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      #dqpp-status::before {
        content: ''; display: inline-block; width: 6px; height: 6px;
        border-radius: 50%; background: #6e8cff;
        margin-right: 6px; vertical-align: middle;
        animation: dqpp-breathe 2s ease-in-out infinite;
        box-shadow: 0 0 6px rgba(110, 140, 255, 0.5);
      }
      #dqpp-log {
        margin-top: 8px; padding: 8px 10px;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid rgba(255, 255, 255, 0.04);
        border-radius: 10px; max-height: 160px; overflow-y: auto;
        font-family: 'Cascadia Code', 'Fira Code', 'Consolas', monospace;
        font-size: 10px; line-height: 1.6;
        white-space: pre-wrap; word-break: break-all;
        color: rgba(160, 180, 255, 0.5);
      }
      #dqpp-log::-webkit-scrollbar { width: 3px; }
      #dqpp-log::-webkit-scrollbar-track { background: transparent; }
      #dqpp-log::-webkit-scrollbar-thumb { background: rgba(110, 140, 255, 0.2); border-radius: 3px; }
      #dqpp-log .I { color: rgba(200, 210, 255, 0.6); }
      #dqpp-log .W { color: #ffc87c; }
      #dqpp-log .E { color: #ff8a9e; }
      #dqpp-log .D { color: rgba(120, 200, 255, 0.6); }
      #dqpp-log .O { color: #b48aff; font-weight: 600; }
      #dqpp-footer {
        padding: 6px 14px;
        border-top: 1px solid rgba(255, 255, 255, 0.04);
        display: flex; justify-content: space-between;
        color: rgba(160, 180, 255, 0.2); font-size: 9px; letter-spacing: 0.5px;
        position: relative; z-index: 1;
      }
    </style>
    <div id="dqpp-header">
      <h3>DQPP</h3>
      <div class="dqpp-toggle" id="dqpp-cog">\u2699</div>
    </div>
    <div id="dqpp-settings">
      <label class="field">Provider</label>
      <select id="dqpp-provider">
        <option value="deepseek">DeepSeek</option>
        <option value="mimo">小米 MiMo</option>
        <option value="openai">OpenAI</option>
        <option value="custom">自定义</option>
      </select>

      <label class="field">Endpoint</label>
      <input type="text" id="dqpp-apiBase" placeholder="https://api.deepseek.com" value="${CFG.apiBase}">

      <label class="field">API Key</label>
      <input type="password" id="dqpp-apiKey" placeholder="sk-..." value="${CFG.apiKey}">

      <div class="row">
        <div>
          <label class="field">Model</label>
          <input type="text" id="dqpp-model" placeholder="deepseek-chat" value="${CFG.model}">
        </div>
        <div>
          <label class="field">Delay</label>
          <input type="number" id="dqpp-delay" min="0" max="10000" step="100" value="${CFG.delay}">
        </div>
      </div>
    </div>
    <div id="dqpp-body">
      <div id="dqpp-status">Standby</div>
      <div id="dqpp-log"></div>
      <div class="btn-row">
        <button id="dqpp-go">\u25B6 Start</button>
        <button id="dqpp-pause" disabled>\u23F8</button>
        <button id="dqpp-stop" disabled>\u23F9</button>
        <button id="dqpp-snap">\u25A0</button>
        <button id="dqpp-clear">\u00D7</button>
      </div>
    </div>
    <div id="dqpp-footer">
      <span>ready</span>
      <span>Alt+X</span>
    </div>
  `;
  document.body.appendChild(panel);

  /* ==================== Ripple 效果 ==================== */
  panel.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn || btn.disabled) return;
    const rect = btn.getBoundingClientRect();
    const ripple = document.createElement('span');
    ripple.className = 'ripple';
    const size = Math.max(rect.width, rect.height);
    ripple.style.width = ripple.style.height = size + 'px';
    ripple.style.left = (e.clientX - rect.left - size / 2) + 'px';
    ripple.style.top = (e.clientY - rect.top - size / 2) + 'px';
    btn.appendChild(ripple);
    setTimeout(() => ripple.remove(), 500);
  });

  /* ==================== DOM 引用 ==================== */
  const $ = (id) => document.getElementById(id);
  const $provider = $('dqpp-provider');
  const $apiBase  = $('dqpp-apiBase');
  const $settings = $('dqpp-settings');
  const $cog      = $('dqpp-cog');

  // 齿轮折叠设置
  $cog.addEventListener('click', () => {
    $settings.classList.toggle('open');
  });

  // 拖拽
  const header = $('dqpp-header');
  let dragX, dragY, dragOff = false;
  header.addEventListener('mousedown', (e) => {
    if (e.target === $cog) return;
    dragOff = true;
    dragX = e.clientX - panel.offsetLeft;
    dragY = e.clientY - panel.offsetTop;
    e.preventDefault();
  });
  document.addEventListener('mousemove', (e) => {
    if (!dragOff) return;
    panel.style.left = (e.clientX - dragX) + 'px';
    panel.style.top = (e.clientY - dragY) + 'px';
    panel.style.right = 'auto';
  });
  document.addEventListener('mouseup', () => { dragOff = false; });
  const $apiKey   = $('dqpp-apiKey');
  const $model    = $('dqpp-model');
  const $delay    = $('dqpp-delay');
  const $go       = $('dqpp-go');
  const $pause    = $('dqpp-pause');
  const $stop     = $('dqpp-stop');
  const $snap     = $('dqpp-snap');
  const $clear    = $('dqpp-clear');
  const $status   = $('dqpp-status');
  const $log      = $('dqpp-log');

  // 初始化服务商下拉
  $provider.value = CFG.provider;
  $provider.addEventListener('change', () => {
    saveKeyForProvider($provider.dataset.prev || CFG.provider);
    $provider.dataset.prev = $provider.value;

    const p = PRESETS[$provider.value];
    if (p && p.url) { $apiBase.value = p.url; $model.value = p.model; }

    const keys = GM_getValue('dqpp_keys', {});
    $apiKey.value = keys[$provider.value] || '';
  });
  $provider.dataset.prev = CFG.provider;

  function saveKeyForProvider(provider) {
    const keys = GM_getValue('dqpp_keys', {});
    keys[provider] = $apiKey.value;
    GM_setValue('dqpp_keys', keys);
  }

  /* ==================== 日志 ==================== */
  function ts() { return new Date().toLocaleTimeString(); }

  function log(msg, lv = 'I') {
    const div = document.createElement('div');
    div.className = lv;
    div.textContent = `[${ts()}] ${msg}`;
    $log.appendChild(div);
    $log.scrollTop = $log.scrollHeight;
  }

  function setStatus(msg) { $status.textContent = msg.toUpperCase(); }

  /* ==================== 页面解析 ==================== */
  function getPageContext() {
    const selectors = [
      '.lesson_title', '.course_title', '.chapter_title',
      '.exam_title', '.e_title', 'h1', 'h2',
      '.breadcrumb', '.nav_title', '.title',
    ];
    const texts = [];
    for (const sel of selectors) {
      document.querySelectorAll(sel).forEach(el => {
        const t = el.textContent.trim();
        if (t && t.length > 2 && t.length < 100 && !texts.includes(t)) texts.push(t);
      });
    }
    const urlMatch = location.search.match(/lesson_id=(\d+)/);
    if (urlMatch) texts.push(`lesson_id=${urlMatch[1]}`);
    return texts.join(' | ');
  }

  function getQuestionType() {
    const t = document.querySelector('.e_cont_title span');
    const s = t ? t.textContent.trim() : '';
    if (s.includes('多选')) return 'multiple';
    if (s.includes('判断')) return 'judge';
    if (s.includes('填空')) return 'fill';
    return 'single';
  }

  function getQuestion() {
    const h2 = document.querySelector('.exam_h2');
    if (!h2) return null;

    const text = h2.textContent.trim();
    const type = getQuestionType();

    // 填空题：没有选项列表，只有文本输入框
    if (type === 'fill') {
      const inp = document.querySelector('input.summary_question');
      const prog = document.querySelector('.exam_pages span');
      return {
        text, type, opts: [],
        fillInput: inp || null,
        qid: inp ? inp.getAttribute('qid') : null,
        qindex: inp ? inp.getAttribute('qindex') : null,
        progress: prog ? prog.textContent.trim() : '',
        context: getPageContext(),
      };
    }

    let lis = document.querySelectorAll('.answer_list_box ul li, .answer_list ul li');
    if (!lis.length) lis = document.querySelectorAll('.exam_list li.answer, .exam_list li.answer_mul');

    const opts = [];
    lis.forEach((li, i) => {
      const inp = li.querySelector('input[type="checkbox"], input[type="radio"]');
      const lab = li.querySelector('label');
      if (inp && lab) {
        opts.push({
          letter: String.fromCharCode(65 + i),
          text: lab.textContent.trim(),
          value: inp.value,
          el: inp,
          li: li,
        });
      }
    });

    const prog = document.querySelector('.exam_pages span');
    return { text, type, opts, progress: prog ? prog.textContent.trim() : '', context: getPageContext() };
  }

  /* ==================== AI 调用 ==================== */
  function callAI(q) {
    return new Promise((resolve, reject) => {
      const typeDesc = { judge: '判断题（A=正确 B=错误）', single: '单选题', multiple: '多选题（多选）', fill: '填空题' }[q.type];
      let formatHint;
      if (q.type === 'multiple') {
        formatHint = '返回所有正确选项字母，逗号分隔（如 A,C）';
      } else if (q.type === 'judge') {
        formatHint = '仅返回 A 或 B';
      } else if (q.type === 'fill') {
        formatHint = '直接返回填空答案的关键词或短语，不要多余的解释';
      } else {
        formatHint = '仅返回一个字母（A/B/C/D）';
      }

      const contextHint = q.context ? `\n页面信息：${q.context}` : '';

      let optionsBlock = '';
      if (q.type === 'fill') {
        optionsBlock = '';
      } else {
        optionsBlock = `选项：\n${q.opts.map(o => `${o.letter}. ${o.text}`).join('\n')}`;
      }

      const systemPrompt = `你是一位中国大学思政课考试专家，精通以下课程：
- 毛泽东思想和中国特色社会主义理论体系概论（毛概）
- 中国近现代史纲要（史纲）
- 马克思主义基本原理（马原）
- 思想道德与法治（思修）
- 习近平新时代中国特色社会主义思想
- 形势与政策

你需要准确回答每道题目。答题规则：
1. 判断题：仔细辨析，注意绝对化表述（"一定""必然""所有"等）通常是错误的
2. 单选题：排除明显错误项，对比剩余选项的细微差别
3. 多选题：宁多勿少，但明显错误的不能选
4. 填空题：根据上下文填入最准确的关键词
5. 涉及历史事件、会议、时间、人物，必须准确
6. "左"倾和"右"倾要区分：王明是"左"倾教条主义，陈独秀是右倾投降主义
7. 党的会议、决议、文献名称要用原文表述
8. 数字类题目（几个、第几届、几年）要精确`;

      let userPrompt;
      if (q.type === 'fill') {
        userPrompt = `题型：${typeDesc}
题目：${q.text}
${contextHint}

${formatHint}。不要多余的解释。`;
      } else {
        userPrompt = `题型：${typeDesc}
题目：${q.text}
选项：
${q.opts.map(o => `${o.letter}. ${o.text}`).join('\n')}
${contextHint}

${formatHint}。直接给出答案字母，不要解释。`;
      }

      const url = $apiBase.value.replace(/\/+$/, '') + '/chat/completions';
      log(`→ ${url}`, 'D');

      const isMiMo = $model.value.toLowerCase().includes('mimo');
      const timeoutMs = isMiMo ? 60000 : 20000;

      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; log(`API 超时 ${timeoutMs / 1000}s`, 'W'); reject(new Error('timeout')); }
      }, timeoutMs);

      GM_xmlhttpRequest({
        method: 'POST',
        url,
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + $apiKey.value },
        data: JSON.stringify({
          model: $model.value,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
        }),
        onload(resp) {
          if (settled) return; settled = true; clearTimeout(timer);
          log(`← HTTP ${resp.status}`, resp.status >= 300 ? 'E' : 'D');
          if (resp.status < 200 || resp.status >= 300) {
            log(resp.responseText.slice(0, 200), 'E');
            return reject(new Error('HTTP ' + resp.status));
          }
          try {
            const j = JSON.parse(resp.responseText);
            const choice = j.choices && j.choices[0];
            if (!choice || !choice.message || choice.message.content == null) {
              return reject(new Error('API 返回内容为空'));
            }
            const raw = choice.message.content.trim();
            log(`AI: "${raw}"`, 'O');
            if (q.type === 'fill') {
              // 填空题：直接返回文本
              raw.length ? resolve(raw) : reject(new Error('填空答案为空'));
            } else {
              // 选择题：提取字母
              const upper = raw.toUpperCase();
              const letters = [...new Set((upper.match(/[A-Z]/g) || []).filter(l => {
                const idx = l.charCodeAt(0) - 65;
                return idx >= 0 && idx < q.opts.length;
              }))];
              letters.length ? resolve(letters) : reject(new Error('无法解析: ' + raw));
            }
          } catch (e) { reject(e); }
        },
        onerror() {
          if (settled) return; settled = true; clearTimeout(timer);
          log('网络错误', 'E'); reject(new Error('network'));
        },
      });
    });
  }

  /* ==================== 页面操作 ==================== */

  async function select(letters, questionText) {
    // 等页面渲染完成
    await sleep(500);
    // 每次都从 DOM 重新获取，避免引用已移除的旧元素
    const lis = document.querySelectorAll('.answer_list_box ul li, .answer_list ul li');
    if (!lis.length) { log('未找到选项列表', 'W'); return false; }
    const isMultiple = document.querySelector('.answer_mul input') !== null;
    const ul = lis[0].parentElement;
    const questionId = ul.getAttribute('qid');
    const curIndex = ul.getAttribute('qindex');
    const picked = [];
    const answerValues = [];

    lis.forEach((li, i) => {
      const letter = String.fromCharCode(65 + i);
      if (!letters.includes(letter)) return;
      const inp = li.querySelector('input');
      if (!inp) return;
      const lab = li.querySelector('label');
      if (isMultiple) {
        if (lab) lab.classList.add('checked');
        li.classList.add('active', 'result_cut');
      } else {
        if (lab) lab.classList.add('checked');
        li.classList.add('active', 'result_cut');
      }
      inp.checked = true;
      answerValues.push(inp.value);
      picked.push(letter);
    });

    // 直接调用 answerQuestion 提交答案，绕过 click 的 toggle 逻辑
    if (typeof answerQuestion === 'function' && questionId && curIndex) {
      const answerStr = isMultiple ? answerValues.join('|') : answerValues[0];
      log(`提交: qid=${questionId} answer=${answerStr}`, 'D');
      const result = answerQuestion(curIndex, questionId, answerStr);
      // 标记题目已完成，消除"未完成"提示
      if (result) {
        const doneEl = document.getElementById(questionId);
        if (doneEl) doneEl.classList.add('done');
      }
    } else {
      // 降级：单选题用 click
      if (!isMultiple && picked.length) {
        const idx = picked[0].charCodeAt(0) - 65;
        const inp = lis[idx].querySelector('input');
        if (inp) inp.click();
      }
    }

    if (picked.length) log(`✓ 选择: ${picked.join(', ')}`, 'O');
    return picked.length > 0;
  }

  function clickNext() {
    const btn = $('next_question');
    if (!btn || btn.classList.contains('disabled') || btn.style.display === 'none') return false;
    btn.click();
    return true;
  }

  function isLast() {
    const btn = $('next_question');
    if (!btn) return true;
    if (btn.classList.contains('disabled') || btn.style.display === 'none') return true;
    const s = document.querySelector('.exam_pages span');
    if (s) { const m = s.textContent.match(/(\d+)\s*\/\s*(\d+)/); if (m && m[1] === m[2]) return true; }
    return false;
  }

  async function waitNew(oldSig, ms = 5000) {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) {
      const d = getQuestion();
      const sig = d ? d.progress + '|' + d.text : '';
      if (sig && sig !== oldSig) return d;
      await sleep(300);
    }
    return getQuestion();
  }

  function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }
  function jitter(base) { return sleep(base + Math.random() * base * 0.5); }

  /* ==================== 快照 ==================== */
  function snapshot() {
    const d = getQuestion();
    if (!d) return log('无题目', 'W');
    const chosen = d.opts.filter(o => o.el.checked).map(o => o.letter).join(',') || '无';
    log(`快照 [${d.progress}] type=${d.type} opts=${d.opts.length} chosen=${chosen}`, 'D');
  }

  /* ==================== 主循环 ==================== */
  async function run() {
    const baseDelay = Math.max(0, parseInt($delay.value) || 800);
    const maxRetry  = Math.max(0, CFG.retries);

    log('=== DQPP ONLINE ===', 'O');
    log(`provider=${$provider.value} model=${$model.value} delay=${baseDelay}`, 'D');

    const isMiMo = $model.value.toLowerCase().includes('mimo');
    let count = 0;

    while (running) {
      while (paused && running) { setStatus('已暂停'); await sleep(300); }
      if (!running) break;

      const data = getQuestion();
      if (!data) { setStatus('AWAITING INPUT...'); await sleep(500); continue; }
      // 选择题需要有选项，填空题需要有 fillInput
      if (data.type !== 'fill' && !data.opts.length) { setStatus('AWAITING INPUT...'); await sleep(500); continue; }
      if (data.type === 'fill' && !data.fillInput) { setStatus('AWAITING INPUT...'); await sleep(500); continue; }

      count++;
      const tl = { judge: '判断', single: '单选', multiple: '多选', fill: '填空' }[data.type];
      const short = data.text.replace(/^\d+\.\s*/, '').slice(0, 35);
      setStatus(`[${tl}] ${data.progress} // ${short}`);
      log(`--- #${count} [${tl}] ${data.progress} ---`, 'I');
      log(`题目: ${short}...`, 'I');

      // 调用 AI（带重试）
      let result = null;
      for (let attempt = 0; attempt <= maxRetry; attempt++) {
        if (!running) break;
        try {
          if (attempt > 0) { log(`重试 ${attempt}/${maxRetry}...`, 'W'); await sleep(isMiMo ? 5000 : 2000); }
          result = await callAI(data);
          break;
        } catch (e) {
          log(`失败: ${e.message}`, 'E');
          if (attempt >= maxRetry) {
            paused = true;
            $pause.textContent = '▶ 继续';
            setStatus('API 出错，已暂停 — 检查日志后继续');
            log('已自动暂停', 'W');
          }
        }
      }
      if (!running || paused) continue;
      if (!result) continue;

      if (data.type === 'fill') {
        // 填空题：填入文本并提交
        data.fillInput.value = result;
        log(`✓ 填入: "${result}"`, 'O');
        if (typeof answerQuestion === 'function' && data.qid && data.qindex) {
          const ok = answerQuestion(data.qindex, data.qid, result);
          if (ok) {
            const doneEl = document.getElementById(data.qid);
            if (doneEl) doneEl.classList.add('done');
          }
        }
      } else {
        await select(result, data.text);
      }
      await jitter(baseDelay);
      if (!running) break;

      if (isLast()) { log('FINAL QUESTION REACHED', 'O'); setStatus('ALL COMPLETE'); break; }

      const sig = data.progress + '|' + data.text;
      clickNext();
      await sleep(300);
      await waitNew(sig);
      await jitter(baseDelay);
    }

    log(`=== MISSION COMPLETE: ${count} QUESTIONS ===`, 'O');
    setStatus('AUTO SUBMITTING...');

    // 自动交卷
    const submitBtn = document.getElementById('submit_exam');
    if (submitBtn) {
      await sleep(1000);
      log('SUBMITTING EXAM...', 'O');
      submitBtn.click();
      // 确认弹窗可能有 layer.confirm，尝试自动确认
      await sleep(500);
      const confirmBtn = document.querySelector('.layui-layer-btn0, .layer-btn0, .public_submit');
      if (confirmBtn) {
        log('CONFIRMING...', 'D');
        confirmBtn.click();
      }
    } else {
      log('SUBMIT BUTTON NOT FOUND', 'W');
    }
    running = false;
    $go.disabled = false;
    $pause.disabled = true;
    $stop.disabled = true;
    $pause.textContent = '⏸ 暂停';
  }

  /* ==================== 事件 ==================== */
  function saveCfg() {
    GM_setValue('dqpp_provider', $provider.value);
    GM_setValue('dqpp_apiBase', $apiBase.value);
    GM_setValue('dqpp_model', $model.value);
    GM_setValue('dqpp_delay', parseInt($delay.value) || 800);
    saveKeyForProvider($provider.value);
  }

  $go.addEventListener('click', () => {
    if (!$apiBase.value.trim() || !$apiKey.value.trim()) {
      log('请填写 API Base URL 和 Key', 'E');
      return;
    }
    saveCfg();
    running = true; paused = false;
    $go.disabled = true; $pause.disabled = false; $stop.disabled = false;
    $log.innerHTML = '';
    setStatus('运行中...');
    run().catch(err => {
      log(`异常: ${err.message}`, 'E');
      setStatus('异常退出');
      running = false; $go.disabled = false; $pause.disabled = true; $stop.disabled = true;
    });
  });

  $pause.addEventListener('click', () => {
    if (!running) return;
    paused = !paused;
    $pause.textContent = paused ? '▶ 继续' : '⏸ 暂停';
    log(paused ? '已暂停' : '已继续', 'O');
  });

  $stop.addEventListener('click', () => {
    running = false; paused = false;
    log('手动停止', 'W');
    setStatus('已停止');
    $go.disabled = false; $pause.disabled = true; $stop.disabled = true;
    $pause.textContent = '⏸ 暂停';
  });

  $snap.addEventListener('click', () => snapshot());
  $clear.addEventListener('click', () => { $log.innerHTML = ''; log('日志已清空', 'O'); });

  // --- 快捷键 Alt+X 暂停 ---
  document.addEventListener('keydown', (e) => {
    if (e.altKey && (e.key === 'x' || e.key === 'X')) {
      e.preventDefault();
      if (running) {
        paused = !paused;
        $pause.textContent = paused ? '▶ 继续' : '⏸ 暂停';
        log(paused ? '已暂停' : '已继续', 'O');
      }
    }
  });
})();
