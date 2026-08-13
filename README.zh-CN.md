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
  <img alt="openclaw" src="https://img.shields.io/badge/OpenClaw-2026.7.1--2-2347D3?style=flat-square">
</p>

<p align="center">
  OpenClaw 的项目连续性与可控记忆工作台。
</p>

OpenManager 只解决一个昂贵的问题：隔几天回到 OpenClaw 项目时，不知道现在什么最重要。

它把四件事放在一起：

- 这阶段真正要达成的结果
- 推动结果的唯一下一步
- 最近工作线程与项目行动
- 只有经你确认才会写入的长期记忆

OpenClaw 仍然负责执行；OpenManager 是它上面那层很薄的“项目连续性”。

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
2. 审核 OpenClaw 想长期记住的内容。
3. 点击“开始推进”，带着正确上下文继续。

## 产品边界

OpenManager 只负责：

- 项目创建、切换、重命名和删除
- 项目焦点：阶段结果、唯一下一步、当前阻碍
- 轻量项目行动
- 可续接的工作线程
- 本地分层会话记忆
- 事实进入长期记忆前的人工审核

OpenManager 的主界面不再重复 OpenClaw 已经负责的 Skills、Cron、模型、Agent、插件和运行时管理。旧工作流仍可通过 `/classic.html` 使用，便于平滑迁移。

## 一分钟启动

前置要求：

- Node.js 20+
- OpenClaw 已安装，并能在同一个 shell 中正常运行

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm start
```

打开 [http://127.0.0.1:3456/](http://127.0.0.1:3456/)。

OpenManager 启动后会检查本地 OpenClaw CLI，并显示记忆和原生会话是否可用。当前同步基线是 OpenClaw `2026.7.1-2`。

## 可控记忆如何工作

```mermaid
flowchart LR
  A["项目对话"] --> B["会话事实"]
  B --> C["记忆收件箱"]
  C -->|"确认"| D["项目长期记忆"]
  C -->|"忽略"| E["丢弃候选"]
  D --> F["下一次 OpenClaw 执行"]
  G["项目焦点"] --> F
```

原始消息、当前工作集、结构化事实和阶段摘要会保存在不同的本地文件中。模型提取出的事实不会自动变成长期记忆；确认动作明确、可追踪、可重复执行而不会重复写入。

## 项目数据

运行数据不写进仓库，而是放在 OpenClaw 工作区：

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
- `OPENCLAW_WORKSPACE_DIR`：兼容旧配置的工作区覆盖
- `OPENCLAW_HOME`：OpenClaw 主目录
- `OPENMANAGER_ALLOWED_ORIGINS`：允许访问本地 API 的额外浏览器 Origin

未指定时，OpenManager 优先跟随 OpenClaw 配置的工作区，最后回退到 `~/.openclaw/workspace`。

## 隐私与安全

- 运行数据默认只保存在本地。
- 服务默认只监听本机回环地址。
- 浏览器 API 有 Origin 限制。
- 项目名不能包含路径或 URL 分隔字符。
- 删除和重命名只能作用于受管项目目录。
- 记忆候选在确认前会由服务端重新验证。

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
- [核心产品边界](./docs/core-features.md)
- [项目地图](./docs/project-map.md)
- [回归清单](./docs/regression-checklist.md)
- [参与贡献](./CONTRIBUTING.md)

## License

MIT
