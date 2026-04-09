# DQPP - Deep Question Paper Pilot

AI 驱动的自动答题油猴脚本，支持判断题、单选题、多选题、填空题，兼容 DeepSeek / MiMo / OpenAI API 格式。

## 功能

- 自动识别题型（判断/单选/多选/填空）并调用 AI 作答
- 支持 DeepSeek、小米 MiMo、OpenAI 及自定义 API 服务商
- 多选题自动提交完整答案，填空题自动填入文本
- 答题完成后自动交卷并确认弹窗
- 可配置延迟、重试次数
- 玻璃拟态半透明 UI，支持拖拽、折叠

## 安装

1. 安装 [Tampermonkey](https://www.tampermonkey.net/) 浏览器扩展
2. 新建脚本，将 `DQPP.user.js` 全部内容粘贴进去
3. 在脚本头部修改 `@match` 为你需要的目标网站
4. 保存

## 使用

1. 打开考试页面，会出现 DQPP 面板
2. 点击 ⚙ 展开设置，选择 API 服务商，填写 API Key
3. 点击 **Start** 开始自动答题
4. 可随时 **暂停** / **停止**，答题完毕自动交卷

### 按钮说明

| 按钮 | 功能 |
|------|------|
| Start | 开始自动答题 |
| ⏸ | 暂停 / 继续 |
| ⏹ | 停止运行 |
| ■ | 快照当前题目状态 |
| × | 清空日志 |

### 快捷键

- `Alt+X` — 暂停 / 继续

## 配置

| 选项 | 说明 |
|------|------|
| Provider | API 服务商（DeepSeek / MiMo / OpenAI / 自定义） |
| Endpoint | API Base URL |
| API Key | 密钥，按服务商分别存储 |
| Model | 模型名称 |
| Delay | 每题之间的延迟（毫秒） |

配置自动持久化到 Tampermonkey 存储。

## 兼容 API

脚本使用 OpenAI 兼容格式 (`POST /chat/completions`)，任何兼容此格式的 API 均可使用。

## 更新日志

详见 [DQPP.changelog.md](./DQPP.changelog.md)。
