# DeepSeek Harness × OpenManager

[English](./deepseek-harness.md)

OpenManager 在保留原版工作台界面的前提下，从三个方向接入 DeepSeek Harness：

- OpenManager 会把 DSH 项目的会话直接交给 DSH Web 原生对话界面。
- OpenManager 会通过 DSH 的 `conversation.session.header.actions` 原生 Slot，给已映射会话增加一个轻量项目面板。
- DSH 可以加载原生 Cordis 组合包，通过仅限本机的 API 读取项目状态并提出受控变更。
- OpenManager 仍负责项目、任务、精选记忆和跨会话迁移，避免复制 DSH 的 Chat、Trajectory 与子 Agent UI。

## 产品边界

| OpenManager | DeepSeek Harness |
| --- | --- |
| 项目、任务、焦点、精选记忆 | 对话、流式输出、工具与确认 |
| 跨会话迁移、导入导出 | 模型、Agent Preset、Trajectory |
| 通过原生 Slot 投影轻量项目状态 | 恢复、分叉、回放与子 Agent |

每个 OpenManager 会话只保存一个稳定的 DSH Session 映射，不复制 DSH 的消息事件流。

## 从源码安装

```bash
npm install
npm install -g @deepseek-ai/dsh@latest
node cli.js dsh setup
```

`setup` 只补齐缺失的 profile，然后立即输出诊断结果。安装器使用 DSH 自己的插件命令写入 `web` 与 `headless` profile。也可以只处理一个 profile：

```bash
node cli.js dsh install web
node cli.js dsh install headless
```

## 运行

```bash
npm start
```

然后打开 OpenManager，点击页头的 `DSH` 状态入口。它会分别显示 CLI、插件和 Web 是否就绪；可以在这里安装插件、启动或打开 DSH Web，也可以复制诊断命令。进入 DSH 项目会话时，如果 Web 尚未运行，OpenManager 也会自动启动它。

需要独立观察 DSH 输出时，可以手动运行第二个进程：

```bash
node cli.js dsh web
```

如果 OpenManager 使用其他端口：

```bash
OPENMANAGER_URL=http://127.0.0.1:3462 node cli.js dsh web
```

插件只接受不包含内嵌凭据的本机回环地址。

## 从工作台打开 DSH 会话

1. 创建项目时选择 `DeepSeek Harness`，或在右侧 `项目设置` 中切换执行器。
2. 创建一个工作会话，例如“接口联调”。
3. 点击该会话右侧的 `在 DSH 中继续 ↗`。
4. OpenManager 会复用或创建对应的 DSH Workspace 与 Session，并在 DSH Web 中打开。

进入后，只对该映射会话可见的 `OM` 项目入口会直接显示当前目标、下一步、阻塞、未完成任务和待审记忆；状态每 30 秒及窗口重新聚焦时自动刷新，也可以一键返回 OpenManager 的项目、任务或记忆页。未完成任务可以在面板内明确点击“完成”，待审记忆可以点击“保留”或“忽略”；这些都是用户直接触发的本机操作。DSH 的空白 Session 会隐藏标题栏，所以入口首次显示在输入工具栏；产生第一轮对话后，它会无重复地移到 Session Header。这个入口是 Cordis UI Slot 插件，不是 iframe，也没有复制 DSH 的聊天实现。

## 项目连续性如何进入 DSH

OpenManager 会在项目的 `AGENTS.md` 中维护一个带有明确起止标记的“项目连续性胶囊”，内容只有：

- 当前目标、下一步与阻塞；
- 最多 12 条未完成任务；
- 最多 12 条用户已经确认的记忆。

创建或打开 DSH 会话，以及在 OpenManager 中修改焦点、任务、共享记忆和记忆审核结果时，这个区块会自动同步。标记区块之外的用户内容保持原样；待审和已忽略记忆不会注入。DSH 随后通过它自己的 `AGENTS.md` Context Injection 在每轮需要时读取这份胶囊，因此 OpenManager 不需要拼接第二份系统提示词，也不需要复制会话记录。

面板底部的 `✓ 已注入 DSH 上下文` 表示胶囊与当前项目状态一致。用户当前消息始终高于胶囊中的历史状态。

首次打开后，映射写入会话的 `.meta.json`。同一会话再次打开、刷新或重启时仍会回到相同的 DSH Session。默认工作目录是当前 OpenManager 项目目录；选择自定义文件作用域时则使用对应路径。

接力参数放在 URL fragment 中，只在浏览器本地处理，不会发送给 DSH HTTP 服务。DSH 客户端插件完成接力后会立即清理该 fragment，并在浏览器 `localStorage` 中保留最多 100 条 DSH Session → OpenManager 项目的本地映射，以便刷新后继续显示项目入口。映射只包含本机地址、项目名、会话名与工作目录，不包含消息或凭据。

如果自动启动失败，页头状态入口会保留具体错误。先复制并运行诊断命令：

```bash
node cli.js dsh doctor
```

非 DSH 项目仍然使用原来的 OpenManager 对话窗口，方便现有项目渐进迁移。

## Cordis 工具

| 工具 | 作用 |
| --- | --- |
| `openmanager_read_pulse` | 读取项目焦点、任务、会话、待审记忆和上下文同步状态 |
| `openmanager_create_task` | 使用幂等键创建任务 |
| `openmanager_complete_task` | 幂等地完成任务 |
| `openmanager_update_focus` | 更新阶段结果、下一步与阻碍 |
| `openmanager_propose_memory` | 添加待审候选；不会直接写入长期记忆 |

读取可以直接执行。持久写入会在 DSH Web 中请求确认；没有交互式确认入口时会安全拒绝。

当前实际验证的预览版基线为 DSH `0.1.0-rc.6`。状态入口会把完全一致的版本标为“已验证”；更新或更旧的预览版本不会被硬性阻止，但会显示兼容性提示。升级预览版后请重新运行 `node cli.js dsh setup`。

## 反馈

如果遇到会话接力、OM 面板、上下文胶囊或版本兼容问题，请使用 [DSH 集成反馈模板](https://github.com/Adkid-Zephyr/OpenManager/issues/new?template=deepseek-harness.yml)。附上脱敏后的 `openmanager dsh doctor` 输出即可，不要提交凭据、私有路径或对话内容。
