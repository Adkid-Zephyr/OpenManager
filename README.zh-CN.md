# OpenManager

[English README](./README.md)

<p align="center">
  <img src="./docs/assets/openmanager-wordmark.svg" alt="OpenManager" width="100%">
</p>

<p align="center">
  <img alt="release" src="https://img.shields.io/github/v/release/Adkid-Zephyr/OpenManager?display_name=tag&style=flat-square">
  <img alt="license" src="https://img.shields.io/github/license/Adkid-Zephyr/OpenManager?style=flat-square">
  <img alt="node" src="https://img.shields.io/badge/node-20%2B-1F7A5A?style=flat-square">
  <img alt="local first" src="https://img.shields.io/badge/local--first-yes-1B2F78?style=flat-square">
  <img alt="agent harnesses" src="https://img.shields.io/badge/harness-DSH%20%7C%20Hermes%20%7C%20OpenClaw%20%7C%20Codex-2347D3?style=flat-square">
</p>

<p align="center">
  不随 Agent 执行器切换而丢失的项目连续性与可控记忆。
</p>

OpenManager 只解决一个昂贵的问题：隔几天回到 AI Agent 项目时，不知道现在什么最重要。

它把四件事放在一起：

- 这阶段真正要达成的结果
- 推动结果的唯一下一步
- 最近工作线程与项目行动
- 只有经你确认才会写入的长期记忆

DeepSeek Harness（DSH）、Hermes、OpenClaw 和 Codex 都可以负责执行；OpenManager 是它们上面稳定的“项目连续性”。OpenManager 同时提供原生 DSH Cordis 组合包，让 DSH Agent 能读取项目脉冲，并在用户确认后提交任务、焦点和记忆候选。

<p align="center">
  <img src="./docs/screenshots/overview.png" alt="OpenManager 项目焦点与记忆收件箱" width="100%">
</p>

## 它解决什么痛点

聊天记录不是项目系统。工作持续几天后，常见问题是：

- 重返成本高：真正开工前要重读很长的对话
- 项目串线：另一个项目的决定或约束混入当前上下文
- 不信任记忆：不知道系统记住了什么、为什么记住
- 有很多活动但没有方向：任务不少，却没有明确的唯一下一步

OpenManager 把使用方式收敛为三步：

1. 打开项目，10 秒读完当前焦点。
2. 审核 Agent 想长期记住的内容。
3. 点击“继续推进”，带着正确上下文继续。

## 产品边界

OpenManager 只负责：

- 项目创建、切换、重命名与可恢复归档
- 选择已有代码文件夹，或使用 OpenManager 管理的安全工作区
- 项目焦点：阶段结果、唯一下一步、当前阻碍
- 轻量项目行动
- 可续接的工作线程
- 本地分层会话记忆
- 事实进入长期记忆前的人工审核

OpenManager 的主界面不重复执行器已经负责的工具、凭据、插件和运行时管理，只允许选择注册过的适配器。OpenClaw 旧工作流仍可通过 `/classic.html` 使用，便于平滑迁移。

## 一分钟启动

前置要求：

- Node.js 20+
- 至少一个受支持 CLI：[DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)、[Hermes Agent](https://github.com/NousResearch/hermes-agent)、[OpenClaw](https://docs.openclaw.ai/install) 或 Codex

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm start
```

打开 [http://127.0.0.1:3456/](http://127.0.0.1:3456/)。第一次使用只需：项目名称、想做成什么；已有代码就点“选择文件夹”，从零开始则留空。DeepSeek Harness 已安装时，新项目会优先使用 DSH，模型与 Provider 设置收在高级选项里。

OpenManager 启动后会检查已注册的本地执行器，为新项目推荐已安装的运行时，也允许逐项目覆盖。当前真实验证基线包括 DeepSeek Harness `0.1.0-rc.6`、Hermes Agent `0.20.0` 和 OpenClaw `2026.7.1-2`。

## DeepSeek Harness 插件

在源码目录中执行：

```bash
npm install -g @deepseek-ai/dsh@latest
npm install
node cli.js dsh install
node cli.js dsh doctor
```

分别启动两个界面：

```bash
npm start   # 轻量项目连续性工作台：http://127.0.0.1:3456
dsh web     # 完整 DSH Agent UI：http://127.0.0.1:3080
```

组合包会装入 `web` 和 `headless` 两个 profile。DSH Web 中的读取可直接执行，持久写入会请求用户确认；headless 没有交互式确认入口，所以写入会安全拒绝。详见 [DSH 集成指南](./docs/deepseek-harness.zh-CN.md)。

工作台左下角的“连接设置”会同时检查 DSH CLI、两个 profile、Cordis 插件与 DSH Web，不需要靠猜测判断连接是否完整。缺少插件时可以直接在连接中心安装或修复。

## 迁移、备份与撤销

- **迁移记忆**：先比较两个项目，只把不重复的目标与已确认记忆加入目标项目的记忆收件箱；确认前可一键撤销。
- **项目备份**：导出有版本的 `.openmanager.json`，包含焦点、任务、会话和记忆，不包含 API key 或代码目录本身。会话原文仍可能含敏感内容，请像对待聊天记录一样保管。
- **恢复备份**：先预览数量与项目名，再创建一个独立项目；从不覆盖已有同名项目。
- **归档项目**：项目会移到本机归档区，而不是立即永久删除。既可当场撤销，也可之后从“迁移与备份 → 最近归档”恢复。

## 可控记忆如何工作

```mermaid
flowchart LR
  A["项目对话"] --> B["会话事实"]
  B --> C["记忆收件箱"]
  C -->|"确认"| D["项目长期记忆"]
  C -->|"忽略"| E["丢弃候选"]
  D --> F["下一次 Agent 执行"]
  G["项目焦点"] --> F
```

原始消息、当前工作集、结构化事实和阶段摘要会保存在不同的本地文件中。模型提取出的事实不会自动变成长期记忆；确认动作明确、可追踪、可重复执行而不会重复写入。

## 项目数据

运行数据不写进仓库，而是放在 OpenManager 本地工作区：

```text
projects/<project>/
├── .project.json             # 项目焦点和当前线程
├── memory/
│   ├── shared.md             # 用户确认过的长期记忆
│   ├── .review.json          # 记忆审核记录
│   ├── session-*.meta.json
│   ├── session-*.jsonl       # 原始事件流
│   ├── session-*.hot.json
│   ├── session-*.facts.json
│   └── session-*.summary.md
└── tasks/
    └── tasks.json
```

旧版 `session-*.md` 会在读取时自动迁移；旧版完整界面仍保留为 Classic。

## 环境变量

- `PORT`：默认 `3456`
- `HOST`：默认 `127.0.0.1`
- `OPENMANAGER_WORKSPACE_DIR`：明确指定运行数据目录
- `OPENMANAGER_HOME`：默认 `~/.openmanager`
- `OPENCLAW_WORKSPACE_DIR`：兼容旧配置的工作区覆盖
- `OPENCLAW_HOME`：OpenClaw 主目录
- `OPENMANAGER_ALLOWED_ORIGINS`：允许访问本地 API 的额外浏览器 Origin
- `OPENMANAGER_DSH_BIN`：覆盖 DSH 可执行文件的绝对路径
- `OPENMANAGER_URL`：DSH 插件访问的本机 OpenManager 地址，默认 `http://127.0.0.1:3456`

未指定时，新安装使用 `~/.openmanager/workspace`。如果旧 OpenClaw 工作区里已有受管项目，OpenManager 会继续复用，升级不会让旧数据“消失”。

## 隐私与安全

- 运行数据默认只保存在本地。
- 服务默认只监听本机回环地址。
- 浏览器 API 有 Origin 限制。
- 项目名不能包含路径或 URL 分隔字符。
- 删除和重命名只能作用于受管项目目录。
- 记忆候选在确认前会由服务端重新验证。
- 项目设置只接受已注册执行器，并拒绝把疑似 API key 写进 model/provider 字段。
- 自定义代码目录必须是已存在的绝对文件夹路径；删除项目不会删除外部代码目录。
- 项目导入先写临时目录，校验完成后再原子落盘；坏文件与同名项目不会覆盖现有数据。

OpenManager 是单用户本地工具，没有多用户鉴权。除非理解并接受网络风险，不要使用 `HOST=0.0.0.0` 暴露服务。

## 开发与验证

```bash
npm run dev
npm run typecheck
npm test
```

`npm test` 包含单测、生产构建、smoke 和浏览器核心闭环回归。

## 文档

- [使用指南](./USER_GUIDE.md)
- [执行器适配与 DeepSeek 配置](./docs/harness-adapters.md)
- [DeepSeek Harness 插件与架构](./docs/deepseek-harness.zh-CN.md)
- [核心产品边界](./docs/core-features.md)
- [项目地图](./docs/project-map.md)
- [回归清单](./docs/regression-checklist.md)
- [参与贡献](./CONTRIBUTING.md)

## License

MIT
