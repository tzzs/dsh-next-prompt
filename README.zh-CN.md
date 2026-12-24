# DeepSeek Harness 下一句预测

[English](./README.md) · **简体中文**

Next Prompt 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **桌面端和 Web 端**的输入框插件。助手完成回复后，空输入框会以浅色显示一条你可能想发的消息。按 **Tab** 或 **→** 填入草稿，修改后按 **Enter** 发送。按 **Esc** 即可忽略建议。

![Harness 英文演示。用户按 Tab 接受“为空姓名添加回归测试”的建议，补充“也要覆盖只含空格的情况”，按 Enter 发送，再按 Esc 忽略下一条建议。](./assets/demo.gif)

*Harness Web 实录，回复由本地脚本模拟。按 Tab 将浅色建议填入草稿后，发送按钮才会亮起。*

**默认开启 Smart。** 每轮符合条件的回复最多触发一次额外的预测调用，可能产生费用。插件不会自动发送消息或执行工具。建议较长时，界面可能显示省略号，接受后请先看完整草稿。

## 从 GitHub 安装

桌面端和 Web 端的插件列表相互独立。按实际使用的客户端选择命令，两端都用就分别安装。仓库已经包含编译好的宿主和客户端模块，安装时无需下载本地压缩包、运行构建脚本或修改 pnpm 的构建权限。

### 桌面端

1. 先打开一次 DeepSeek Harness 桌面应用，让它初始化配置。在应用菜单中选择**管理 dsh 命令…**，安装或修复命令。
2. 完全退出应用，包括托盘或菜单栏中的后台进程。打开新终端，使用[桌面端自带的命令](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.zh.md#bundled-command-runtime)安装。

```sh
dsh plugin --profile desktop add github:tzzs/dsh-next-prompt
```

3. 重新打开桌面应用，在工作区输入 `/predict`。通过 npm 安装的独立版 CLI 无法管理 `desktop` 配置。

### Web 端

先停止正在运行的 Web 服务。独立版和桌面端自带的 `dsh` 都可以管理 `web` 配置。

```sh
dsh plugin --profile web add github:tzzs/dsh-next-prompt
dsh web
```

如果平时使用 `npx`，可以将以上两条 **Web 端**命令开头的 `dsh` 换成 `npx @deepseek-ai/dsh`。

### 版本与更新

- 固定版本时，将安装命令末尾的包名换成 `"github:tzzs/dsh-next-prompt#v0.2.0"`。从本地安装包升级或切换版本时，用目标来源重新运行相应的 `add` 命令，然后重启客户端。
- **没有安装 Git** 时，将任一安装命令中的 `github:tzzs/dsh-next-prompt` 换成 `https://github.com/tzzs/dsh-next-prompt/archive/refs/tags/v0.2.0.tar.gz`。Harness 会通过 HTTPS 直接下载这个版本。
- 本地安装时，将包名替换为 `dsh-next-prompt-0.2.0.tgz` 的绝对路径。只要配置仍引用该路径，就需要保留原文件。
- 适用 Harness 版本为 `0.3.0-rc.4`、`0.3.0-rc.5`、`0.4.0-alpha.1`。桌面端自带运行环境，独立 CLI 的 Node.js 版本要求为 `^24.22.3 || >=26.13.1`。Cordis、LLM、Typert 和 Zod 由宿主提供，pnpm 可能会提示配置目录缺少这些同级依赖。
- 命令行负责安装插件，建议显示在桌面端和 Web 端的聊天输入框。Pi 终端用户可使用 [Pi Next Prompt](https://github.com/tzzs/pi-next-prompt)。

## 使用

1. 进入工作区，输入 `/predict`，选“预览快捷键”（Test shortcuts）。本地示例不调用模型。
2. **Tab** 或 **→** 把浅色提示填进草稿。**Esc** 取消建议。直接按 **Enter** 不会发送浅色文字。
3. 选“智能预测”（Smart），发一条正常消息，等待本轮完成。预测不会改动主对话的提示词或回答。打字、粘贴、启动输入法、切换会话或离开标签页都会取消待处理的预测。删空草稿后，旧建议不会重新出现。
4. 选“关闭预测”（Off）停止当前客户端的自动预测。桌面端与 Web 端分别保存开关偏好。同一来源的标签页会同步该选择。如果本地存储不可用，设置仅对当前窗口有效。

插件通过会话从运行到空闲的状态变化判断回复结束。只打开历史对话、中止回答、已有排队消息或输入框中有附件时都不会发起预测。没有可见建议时，按键保留原有行为。

## 模型与费用

默认沿用当前会话的模型。在启动宿主前设置以下进程环境变量。桌面端需要让应用本身在启动时继承这些变量。只给安装命令设置变量不会影响之后启动的应用。Harness 保留了 `DSH_` 前缀，请勿将这些变量写入 `.env` 文件。

| 环境变量 | 默认值 | 用途 |
| --- | --- | --- |
| `DSH_NEXT_PROMPT_MODEL` | `current` | 改用已经在 Harness 中配置好的 `provider/model`，模型名中可以包含斜杠。 |
| `DSH_NEXT_PROMPT_TIMEOUT_MS` | `15000` | 超时时间，单位毫秒，有效范围为 1000 至 120000。较慢的本地模型可以调高。 |
| `DSH_NEXT_PROMPT_MODE` | `smart` | 设为 `off` 后，宿主对所有标签页关闭模型预测，本地预览仍可使用。 |

```sh
DSH_NEXT_PROMPT_MODEL=local/fast-model DSH_NEXT_PROMPT_TIMEOUT_MS=45000 dsh web
```

将 `local/fast-model` 换成自己的供应商和模型标识。指定的模型不可用时，插件不会暗中切换到其他供应商。每次预测最多请求 192 个输出 token，优先使用模型公开支持的最低推理档位。同一轮在多个标签页间去重。服务端重试、取消后的计费和缓存行为取决于模型适配器及供应商。

## 隐私与预测方式

客户端只向插件宿主传递会话 ID。宿主从当前会话中读取最近最多四轮问答，每轮最多截取 600 个 UTF-16 代码单元的用户消息和 1200 个代码单元的最终回复。不会读取未发送的草稿作为预测输入，也不会把工具结果、推理块、附件、主系统提示词或自动插入的环境消息发给预测模型。

插件会在截取前检查常见的密钥格式。**可见问答中仍可能含有其他隐私信息。** 如果你指定了其他供应商，问答摘录也会发往该供应商。涉及敏感工作时可提前关闭预测。

模型在一次预测中判断对话状态并起草用户下一句。对于普通的工作提议，要求模型保留动作、时间和条件，改写成用户给助手的指令。遇到授权、决策或对话已结束的情况，要求模型留空。请求单独标明每条消息的说话人，并提供中文或英文示例。插件会拦截部分包含常见中英文推送、发布和部署用语的提议，不用本地规则替换人称。模型仍可能弄错说话人或遗漏条件，发送前请核对草稿。未发送的预测不会进入对话记录。

## 排查

- **提示 desktop 由 Electron 管理**。在桌面应用中打开“管理 dsh 命令…”，安装或修复后重新打开终端。macOS 和 Linux 可用 `command -v dsh` 检查当前命令路径，PowerShell 可用 `Get-Command dsh`。
- **没有 `/predict` 命令**。完全退出对应应用后，运行 `dsh plugin --profile desktop list` 或 `dsh plugin --profile web list`，确认正确的配置里有 `dsh-next-prompt`，然后重新打开应用。Web 端还可以用 `dsh web --dump-config` 检查插件是否加载。
- **预览正常，但回复后没有建议**。查看 `/predict` 菜单中 Smart 的状态。保持页面可见、输入框为空。没有明确下一步、模型格式错误、回答被中止等情况都会留空。
- **提示超时或模型不可用**。检查模型配置，尝试能稳定返回结构化结果的小模型，或者调高超时时间。

## 卸载

完全退出对应应用后，只执行需要卸载的那一端的命令，再重新启动应用。

```sh
# 桌面端
dsh plugin --profile desktop remove dsh-next-prompt

# Web 端
dsh plugin --profile web remove dsh-next-prompt
```

## 开发与验证

```sh
npm ci
npm run check
npm test
npm run pack:plugin
```

桌面端内嵌了与 Web 端相同的会话界面。两端的模块加载器都使用 `dsh.client.platform = "web"`，宿主通过 `cordis.patch.yml` 注册。更新源码后请一并提交重新生成的 `lib/` 文件。安装插件时不会触发构建脚本。

可选的 CLI 安装测试使用隔离的临时目录。Web 测试会在本机启动服务。桌面端测试要求使用应用自带的命令，并在临时目录中模拟首次启动后的标准配置。省略最后的 GitHub 参数可改为验证本地安装包。

```sh
npm run test:install -- /absolute/path/to/dsh web "github:tzzs/dsh-next-prompt#v0.2.0"
npm run test:install -- /absolute/path/to/desktop/dsh desktop "github:tzzs/dsh-next-prompt#v0.2.0"
```

[问题反馈](https://github.com/tzzs/dsh-next-prompt/issues) · [问题标签](https://github.com/tzzs/dsh-next-prompt/labels) · [更新记录](./CHANGELOG.md) · [MIT 许可证](./LICENSE)

GitHub 相关话题 · [deepseek-harness](https://github.com/topics/deepseek-harness) · [dsh-plugin](https://github.com/topics/dsh-plugin) · [prompt-suggestions](https://github.com/topics/prompt-suggestions) · [ghost-text](https://github.com/topics/ghost-text)
