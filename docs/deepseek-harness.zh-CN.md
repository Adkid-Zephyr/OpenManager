# DeepSeek Harness × OpenManager

[English](./deepseek-harness.md)

OpenManager 同时是 DeepSeek Harness 的执行器适配层与原生 DSH Cordis 插件组合包。

- **OpenManager → DSH**：在项目中选择 `DeepSeek Harness`。轻量工作台通过 `dsh --profile headless` 交付当前请求和受长度约束的项目上下文。
- **DSH → OpenManager**：把 OpenManager 组合包装入 DSH。DSH Web 会获得项目脉冲、任务、焦点和记忆收件箱工具。

这不是替代 DSH Web。DSH 本身已经负责 Agent 循环、模型设置、凭据、工具、技能、沙箱、审批、会话、Trajectory 和完整 Agent 界面。OpenManager 增加的是一个更小的产品面：跨执行器的项目焦点、唯一下一步、轻量任务、可续接工作记录，以及由用户筛选的长期记忆。

## 从源码安装

前置要求：Node.js 20+、`PATH` 中可用的 pnpm，以及官方 DSH 预览版 CLI。

```bash
git clone https://github.com/Adkid-Zephyr/OpenManager.git
cd OpenManager
npm install
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh install
node cli.js dsh doctor
```

`dsh install` 会通过 DSH 官方 `plugin` 命令，把当前源码目录安装到 `web` 与 `headless` profile。也可只安装一个 profile：

```bash
node cli.js dsh install web
node cli.js dsh install headless
```

如果 OpenManager 已通过 npm 安装，把命令中的 `node cli.js` 换成 `openmanager`。

## 运行

使用两个终端：

```bash
# 终端 1
npm start

# 终端 2
dsh web
```

OpenManager 位于 `http://127.0.0.1:3456`，DSH Web 位于 `http://127.0.0.1:3080`。

如果 OpenManager 使用其他本机端口，在启动 DSH 时传入同一地址：

```bash
OPENMANAGER_URL=http://127.0.0.1:4567 dsh web
```

插件拒绝非回环地址和 URL 内嵌凭据；OpenManager 集成 API 也只在服务自身绑定回环地址时，接受来自本机的无 Origin 插件调用。

## 工具与写入边界

| 工具 | 作用 | 是否确认 |
| --- | --- | --- |
| `openmanager_read_pulse` | 读取焦点、任务、工作记录和待审记忆 | 无持久写入 |
| `openmanager_create_task` | 用幂等键新建一项任务 | 需要 |
| `openmanager_complete_task` | 幂等地完成一项任务 | 需要 |
| `openmanager_update_focus` | 更新阶段结果、下一步和阻碍 | 需要 |
| `openmanager_propose_memory` | 向记忆收件箱提交候选 | 需要 |

`openmanager_propose_memory` 永远不会直接写入共享长期记忆。用户仍需在 OpenManager 中审核候选。写操作可幂等重试，DSH 会在自己的仅追加会话事件流中记录审批决定和工具结果。

DSH Web 有交互式审批入口；一次性的 headless profile 没有，所以其中的 OpenManager 写操作会安全拒绝，读取仍可正常使用。

## 为什么这样设计

实现遵循 [Cordis 论文](https://github.com/cordiverse/paper) 的边界：

1. `provider.js` 是 **Service Provider**，提供由 Cordis 管理生命周期的 `ctx.openManager`。
2. `tools.js` 是 **Service Consumer**，用声明式 `inject` 表达依赖，不依赖碰巧正确的加载顺序。
3. 工具注册和事件监听都是 Cordis effects，卸载组合包会完整移除运行期能力。
4. OpenManager 的文件和 HTTP 提交处在 Cordis 运行期之外。插件卸载无法撤销已经完成的外部写入，因此这里使用显式确认、幂等、校验与“候选—审核”流程，而不声称自动回滚。

简而言之：Cordis 负责 DSH 内部的时间与空间可组合性；OpenManager 为 DSH 外部的持久项目状态提供清楚的事务边界。

## 插件目录

```text
integrations/deepseek-harness/
├── cordis.patch.yml   # DSH 组合层
├── provider.js        # ctx.openManager Service Provider
├── service.js         # 仅回环 HTTP 客户端
└── tools.js           # Service Consumer 与审批策略
```

## 故障排查

```bash
node cli.js dsh doctor
```

- **找不到 DSH CLI**：安装 `@deepseek-ai/dsh`，或把 `OPENMANAGER_DSH_BIN` 指向可执行文件。
- **profile 没有插件**：重新运行 `node cli.js dsh install web`。
- **OpenManager API 未运行**：先启动 OpenManager，并保持地址只绑定本机。
- **headless 写入被拒绝**：这是预期行为；请在 DSH Web 中交互确认，或直接在 OpenManager 中修改。
- **预览版接口变化**：当前真实验证基线为 DSH `0.1.0-rc.6`；升级时重新运行测试与隔离启动验证。
