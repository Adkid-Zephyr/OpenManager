# OpenManager 使用指南

## 开始使用

```bash
npm install
npm start
```

打开 `http://127.0.0.1:3456/`。左下角会显示已安装的 DeepSeek Harness、Hermes、OpenClaw 或 Codex 执行器。

## 最短使用路径

### 1. 建立项目

创建项目时先填名称和“想做成什么”。已有代码就选择文件夹；从零开始可留空，让 OpenManager 创建受管工作区。DSH 已安装时会优先用于新项目。执行器、provider 和 model 收在“执行方式”中，API key 始终留在执行器自身配置。

## 与 DeepSeek Harness 一起使用

OpenManager 有两种 DSH 用法：

1. 在 OpenManager 项目里选择 `DeepSeek Harness`，点击“继续推进”，由 DSH headless 执行当前下一步。
2. 把 OpenManager 安装成 DSH Cordis 插件，在 DSH Web 对话里读取或更新 OpenManager 项目。

源码安装：

```bash
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh install
node cli.js dsh doctor
```

然后分别运行 `npm start` 与 `dsh web`。插件的持久写入都会要求确认；记忆只会进入待审核收件箱，不会直接变成长期记忆。完整说明见 [`docs/deepseek-harness.zh-CN.md`](./docs/deepseek-harness.zh-CN.md)。

### 2. 写清项目焦点

- **本阶段要达成**：可验证的结果，不是笼统愿望
- **下一步行动**：只写当前最重要的一件事
- **当前阻碍**：没有则留空

点击“继续推进”时，焦点会先保存，再和已确认的项目记忆一起交给当前执行器。

### 3. 处理记忆收件箱

会话中的决策、约束、待办和偏好会变成候选：

- “确认记住”会将它写入项目 `shared.md`
- “忽略”会保留审核决定，但不会写入长期记忆
- “编辑完整记忆”可直接查看和修订所有项目级记忆

不要把暂时信息或普通聊天确认成长期记忆。

### 4. 继续工作

- “继续推进”在当前会话中直接调用所选执行器
- “新会话”用结果命名一条独立工作记录并进入 Classic 对话
- “最近工作”打开已有会话；项目和会话会通过 URL 深链恢复

## 迁移与恢复

### 在项目之间迁移记忆

打开“迁移记忆”，选择来源项目。OpenManager 会先列出可迁移内容和重复项；提交后内容只进入记忆收件箱，不会直接成为长期记忆。底部出现“撤销迁移”时，可移除尚未确认的候选。已经确认的长期记忆不会被撤销按钮偷偷删除。

### 备份与恢复项目

“项目设置 → 迁移与备份”可下载 `.openmanager.json`。它包含焦点、任务、会话原文和记忆，但不打包代码文件夹，也不保存模型凭据。由于会话原文可能有敏感信息，请妥善保管。

恢复时会先显示会话、消息、任务和记忆数量；同名项目必须改名。整个导入先写临时目录，成功校验后才进入项目列表。

### 归档而不是永久删除

“归档项目”只移动 OpenManager 管理的项目状态，不删除你选择的外部代码文件夹。刚归档可在底部立即撤销；之后可从“项目备份 → 最近归档”恢复。

## 连接中心

左下角“连接设置”分别显示 DSH CLI、Web profile、headless profile、Cordis 插件和 DSH Web 状态。DSH CLI 已安装但插件缺失时，可点“安装 / 修复插件”。连接中心还会展示插件开放的 5 项能力，所有持久写操作仍需在 DSH Web 确认。

## 数据结构

```text
projects/<project>/
├── .project.json
├── memory/
│   ├── shared.md
│   ├── .review.json
│   ├── session-<id>.meta.json
│   ├── session-<id>.jsonl
│   ├── session-<id>.hot.json
│   ├── session-<id>.facts.json
│   └── session-<id>.summary.md
└── tasks/tasks.json
```

`.project.json` 的核心字段：

```json
{
  "schemaVersion": 3,
  "name": "OpenManager",
  "currentSession": "session-xxx",
  "harness": {
    "id": "hermes",
    "provider": "deepseek",
    "model": "deepseek-v4-pro",
    "transport": "local"
  },
  "focus": {
    "outcome": "交付可验证的产品连续性闭环",
    "nextAction": "完成真实用户试用",
    "blocker": "缺少新界面反馈",
    "updatedAt": "2026-08-13T00:00:00.000Z"
  }
}
```

## 记忆层次

- `jsonl`：完整原始事件，可追溯
- `hot.json`：当前目标、最近状态、阻碍和下一步
- `facts.json`：从近期工作中提取的决策、约束、待办和偏好
- `summary.md`：阶段压缩摘要
- `shared.md`：用户明确确认的项目长期记忆

原则是：原始信息尽量完整保存，真正注入执行器的上下文保持短而相关。

## Classic 兼容界面

访问 `http://127.0.0.1:3456/classic.html` 可以使用旧版完整界面，包括上传、日志、Skills、Cron、Agent 和 runtime 配置。它用于兼容已有工作方式，不代表新主界面的产品方向。

## 运行目录

新安装默认使用 `~/.openmanager/workspace`；如果旧 OpenClaw 工作区已经有 OpenManager 项目，会自动继续使用旧目录。可用下列变量覆盖：

- `OPENMANAGER_WORKSPACE_DIR`
- `OPENMANAGER_HOME`
- `OPENCLAW_WORKSPACE_DIR`
- `OPENCLAW_HOME`

## 常见问题

### 显示“没有可用执行器”

在启动 OpenManager 的同一 shell 中运行：

```bash
dsh --version
hermes --version
openclaw --version
codex --version
```

OpenManager 本身仍可管理本地项目，但“继续推进”至少需要一个已注册 CLI 可用。

### 代码文件夹提示不存在

OpenManager 只接受已存在的绝对文件夹路径。建议点击“选择…”调用系统文件夹选择器；手动填写时请使用完整路径。

### 备份文件无法恢复

只接受 OpenManager 版本化 JSON 备份，单文件上限 8 MB。坏 JSON、未知格式、危险会话 ID 或同名项目都会在写入前拒绝，不会影响现有项目。

### 旧项目没有项目焦点

这是兼容状态。打开项目后填写三项焦点并保存即可，不需要手工迁移文件。

### 我应该把服务开放到局域网吗

不建议。该工具没有多用户鉴权；默认 `127.0.0.1` 是更安全的日常使用方式。
