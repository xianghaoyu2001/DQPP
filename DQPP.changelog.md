# DQPP 更新日志

## v3.5.0 (2026-04-09)

### 新功能

- **自动交卷**：所有题目答完后自动点击"交卷"按钮，并自动确认弹窗（`layui-btn0` / `public_submit`）

## v3.4.1 (2026-04-08)

### Bug 修复

- **多选题/填空题提示"未完成"**：绕过 click 直接调用 `answerQuestion` 后未执行页面内部的 `done` class 标记逻辑。修复：`answerQuestion` 返回成功时，手动给 `#questionId` 元素添加 `done` class

## v3.4.0 (2026-04-08)

### UI 重构 — 玻璃拟态风格

- **半透明毛玻璃面板**：`backdrop-filter: blur(20px)` + 深色半透明背景，融入网页底层
- **渐变色标题**：紫蓝粉渐变 shimmer 动画，无 monospace 强制
- **圆角卡片化**：border-radius 16px / 10px，所有元素圆润
- **按钮触碰反馈**：hover 上浮 + 阴影扩散，active 缩放，点击 ripple 水波纹动画
- **状态指示灯**：呼吸灯动画的蓝色圆点替代闪烁 `>` 光标
- **齿轮按钮**：hover 旋转 90deg + 缩放，active 缩小反馈
- **柔和配色**：主色蓝紫 `#7b8cff` / `#b48aff`，日志色青橙紫，告别高饱和荧光绿
- **毛玻璃输入框**：focus 时蓝紫光晕边框 + 外发光
- **标签小写首字母**：`Provider` / `Endpoint` / `Model` 替代全大写

## v3.3.0 (2026-04-08)

### UI 优化

- **面板精简**：宽度从 380px 缩小到 260px，配置项（Provider/API Key/Model/Delay）默认收起，点击标题栏齿轮 ⚙ 展开/收起
- **可拖拽**：按住标题栏可拖动面板位置
- **按钮紧凑**：控制按钮移至日志下方单行排列，文字精简为 `RUN` / `⏸` / `⏹` / `■` / `×`
- **日志区缩小**：max-height 从 220px 缩至 160px，字号和行高微调

## v3.2.0 (2026-04-08)

### 新功能

- **填空题支持**：新增 `fill` 题型识别（`.e_cont_title span` 含"填空"），通过 `input.summary_question` 获取题目 ID，AI 返回文本答案后填入输入框并直接调用 `answerQuestion` 提交

## v3.1.1 (2026-04-08)

### Bug 修复

- **多选题漏选（根因）**：多选题 click handler 会 toggle 被点击项的 `label.checked`（先移除再收集），导致 `answerQuestion` 执行时收集到的答案缺少被点击的那个选项。修复方案：绕过 click，直接调用全局 `answerQuestion(curIndex, questionId, answerValues.join('|'))` 提交完整答案，单选题保持 `inp.click()` 降级方案

### 变更

- **新增考试结算页面适配**：`@match` 增加考试结算页路径，脚本在结算页面也可加载

## v3.1.0 (2026-04-08)

### UI 重构

- **黑客终端风格**：整体重写为 CRT 终端美学
  - 纯黑背景 + 绿色荧光 (#0f0) 主色调
  - 扫描线动画、CRT 网格纹理、按钮扫光效果
  - 状态栏闪烁光标 `>` 提示符
  - 标签全部大写 + 等宽字距 (`LETTER SPACING`)
  - 按钮文案改为 `EXEC` / `PAUSE` / `ABORT` / `SNAPSHOT` / `CLEAR`
  - 日志区 Catppuccin 配色替换为矩阵绿/红/黄/青
  - 底部 footer 显示 `SYS:READY` + 快捷键提示
  - 焦点输入框发光效果，hover 按钮荧光边框 + 文字辉光

## v3.0.8 (2026-04-08)

### Bug 修复

- **多选题结算全部变为只选 A（根因定位）**：通过抓取页面 JS 源码，发现多选题 click handler（`.answer_mul input`）不读 `input.checked`，而是遍历 `label.checked` class 收集答案。直接 `inp.click()` 会 toggle label 的 checked class，导致答案收集错误。修复方案：多选题先给所有目标 label 加 `checked` class，再触发一次 click 让 `answerQuestion` 正确收集 `|` 分隔的答案值；单选题保持 `inp.click()` 不变

## v3.0.7 (2026-04-08)

### Bug 修复

- **回退 `inp.click()` 方案**：`checked = true` 虽然能让 checkbox 状态变为 true，但页面结算系统依赖 click 事件记录选中值，而非读取 checked 属性。改为 radio 直接 `inp.click()`（不 toggle），checkbox 先 `checked = false` 再 `click()` 确保 toggle 后为 true

## v3.0.6 (2026-04-08)

### Bug 修复

- **选中逻辑彻底简化**：经浏览器控制台实测，`inp.checked = true` 不触发任何事件时，checkbox 状态能正确保持且结算识别。所有 click/trigger/dispatchEvent 方案都是画蛇添足。`select()` 改为最简实现：`inp.checked = true` + `li.classList.add('active')`

## v3.0.5 (2026-04-08)

### Bug 修复

- **多选题 jQuery `trigger('change')` 触发自动跳题**：无论是 radio 还是 checkbox，jQuery `trigger('change')` 均会触发页面自动翻页逻辑。改为统一模拟用户点击 `<label>`（`lab.click()`），这是旧脚本单选题有效的方案。多选题 checkbox 的 click toggle 问题需要进一步验证

## v3.0.4 (2026-04-08)

### Bug 修复

- **`select()` 对 radio 使用 jQuery `trigger('change')` 触发了页面自动跳题**：页面的 `change` 事件 handler 包含自动翻页逻辑，导致选中后立即跳到下一题，选中状态未被结算系统读取。改为对 radio 直接用 `inp.click()`（不 toggle，旧脚本已验证可行），仅对 checkbox 使用 jQuery `trigger('change')`

## v3.0.3 (2026-04-08)

### Bug 修复

- **`select()` 操作了已移除的 DOM 元素**：页面在 AJAX 加载新题时会销毁旧的选项列表，`getQuestion()` 缓存的 `o.el` 引用已从 DOM 树中 detached，`checked = true` 和 jQuery `trigger` 对其无效。`select()` 改为每次从 DOM 重新查询当前选项，不再使用缓存引用

## v3.0.2 (2026-04-08)

### Bug 修复

- **jQuery 引用被脚本自身 `$` 覆盖**：脚本顶部定义了 `const $ = (id) => document.getElementById(id)`，导致 `select()` 中 `typeof $` 判断为 true 但实际是 `getElementById` 而非 jQuery，调用 `.trigger()` 报 `Cannot read properties of null`。改为模块顶部通过 `window.jQuery || window.$` 获取真正的 jQuery 引用

## v3.0.1 (2026-04-08)

### Bug 修复

- **多选题结算仍只选 A**：经浏览器控制台实测确认，目标页面使用 jQuery 绑定事件，原生 `click()` / `dispatchEvent` / `MouseEvent` 均无法被 jQuery 事件系统捕获。最终方案：`o.el.checked = true` 后通过 `$(o.el).trigger('change')` 触发，已在实际页面验证 `checked` 状态正确保持且结算正常

## v3.0 (2026-04-08)

### Bug 修复

- **多选题选中失效（根本原因）**：目标页面使用 jQuery 绑定事件，原生 `click()` / `dispatchEvent` 均无法触发页面内部状态同步。改为通过 jQuery `$(inp).trigger('change')` 触发，经实际页面验证 `checked` 状态正确保持
- **`maxRetry` 歧义写法**：`parseInt(0) || CFG.retries` 虽然碰巧正确但容易误导，改为直接读取 `CFG.retries`
- **API 响应空指针**：当模型返回 `choices` 为空或 `content` 为 `null`（如安全过滤）时会崩溃，增加了防御性检查

### 删除

- **移除题库功能**：删除 `bank`、`bankKey`、`bankLookup`、`bankSave`、`markWrong` 及相关 UI（标记答错按钮）
- **移除手动选择记录**：删除 `click` 事件监听（原用于记录用户手动选择到题库）

### 变更

- **Alt+X 快捷键**：原为"标记答错"，改为"暂停/继续"

### UI 优化

- 面板加渐变背景、柔和阴影、圆角提升
- 标题加装饰图标和底部分割线
- 输入框 focus 时加发光边框
- 按钮加渐变色、hover 浮起效果
- 按钮增加 emoji 图标（▶ ⏸ ⏹ 📸 🗑）提升可辨识度
- 状态栏用主题色半透明背景
- 日志区改用 Catppuccin Mocha 配色
- 整体排版间距微调，提升可读性
