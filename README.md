# Next Prompt for DeepSeek Harness

**English** · [简体中文](./README.zh-CN.md)

Next Prompt is a plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) **Desktop and Web**. After the assistant finishes a reply, a suggestion for your next message can appear in the empty composer. Press **Tab** or **→** to accept it, edit the draft, then press **Enter** to send. Press **Esc** to dismiss the suggestion.

![The assistant offers to add a test. Tab accepts “Add a regression test for empty names.” The user adds “Cover whitespace too.” and presses Enter. Esc dismisses the next suggestion.](./assets/demo.gif)

*Recorded in Harness Web with scripted replies. The Send button stays disabled until Tab turns the gray suggestion into a draft.*

**Smart is on by default.** Each eligible turn can make one additional billable prediction request. A suggestion never sends a message or runs a tool. Review the entire draft before sending, especially if the preview was truncated.

## Install from GitHub

Choose the profile you use. Desktop and Web have separate plugin lists. Install in both if you use both. The repository includes the compiled host and client, so a normal install needs no local archive, build step or script approval.

### Desktop

1. Open DeepSeek Harness Desktop once. In the application menu, choose **Manage dsh Command…** and install or repair the command.
2. Fully quit Desktop, including its tray or menu bar process. Open a new terminal and run the command below using [Desktop’s bundled CLI](https://github.com/deepseek-ai/deepseek-harness/blob/dsh-v0.3.0-rc.4/apps/desktop/README.md#bundled-command-runtime).

```sh
dsh plugin --profile desktop add github:tzzs/dsh-next-prompt
```

3. Reopen Desktop and type `/predict` in a workspace. The standalone npm CLI cannot manage the reserved `desktop` profile.

### Web

Stop the running Web instance first. Either the standalone CLI or the Desktop command can manage this profile.

```sh
dsh plugin --profile web add github:tzzs/dsh-next-prompt
dsh web
```

If you use `npx`, substitute `npx @deepseek-ai/dsh` for `dsh` in both **Web** commands.

### Versions and updates

- To pin this version, use `"github:tzzs/dsh-next-prompt#v0.2.0"` as the package argument. To upgrade from a local archive or change versions, repeat the appropriate `add` command with the desired source and restart the client.
- **No Git installed?** Replace the GitHub shorthand in either command with `https://github.com/tzzs/dsh-next-prompt/archive/refs/tags/v0.2.0.tar.gz`. Harness downloads this version directly over HTTPS.
- To install a local package, replace the GitHub argument with the absolute path to `dsh-next-prompt-0.2.0.tgz`. Keep the file there while the profile refers to it.
- The declared Harness versions are `0.3.0-rc.4`, `0.3.0-rc.5` and `0.4.0-alpha.1`. Desktop supplies its runtime. The standalone CLI uses Node.js `^24.22.3 || >=26.13.1`. Harness provides Cordis, LLM, Typert and Zod, so pnpm may warn about missing peers in the profile.
- The command line installs the plugin. Suggestions appear in the chat composer in Desktop and Web. For the Pi terminal, see [Pi Next Prompt](https://github.com/tzzs/pi-next-prompt).

## Try it

1. Open a workspace and type `/predict`. Choose **Test shortcuts** to see a local example without a model request.
2. Press **Tab** or **→**. The suggestion becomes editable. Press **Esc** while the hint is gray to dismiss it. **Enter** alone cannot send a hint.
3. Choose **Smart**, send a normal request and leave the composer empty. The assistant's main prompt and answer stay unchanged. Typing, pasting, using an IME, switching sessions or leaving the tab cancels pending work. Clearing a draft cannot bring back the old suggestion.
4. Choose **Off** to stop automatic requests in this client. Desktop and Web save this preference independently when storage is available. Tabs on the same origin follow the change.

The plugin checks for a transition from running to idle. Opening an existing conversation, queueing another message, aborting a turn or attaching a file does not request a suggestion. Suggestions use the built-in empty-composer placeholder. The plugin leaves the editor's usual keys alone when no hint is visible.

## Model and cost

By default, the host uses the current chat model. Set these variables in the host process environment **before starting DSH**. For Desktop, the app itself must inherit them at launch. Setting them only during `dsh plugin add` has no effect on later launches. Harness reserves the `DSH_` prefix, so keep these settings out of `.env` files.

| Variable | Default | Meaning |
| --- | --- | --- |
| `DSH_NEXT_PROMPT_MODEL` | `current` | A configured `provider/model` identifier. Nested model IDs are supported. |
| `DSH_NEXT_PROMPT_TIMEOUT_MS` | `15000` | Request deadline in milliseconds, from 1000 to 120000. Increase for slow local models. |
| `DSH_NEXT_PROMPT_MODE` | `smart` | Set to `off` to disable model predictions for every tab connected to this host. The local example remains available. |

```sh
DSH_NEXT_PROMPT_MODEL=local/fast-model DSH_NEXT_PROMPT_TIMEOUT_MS=45000 dsh web
```

Replace `local/fast-model` with a provider and model already configured in Harness. A missing route does not fall back to a different provider. The plugin asks for at most 192 output tokens and the lowest advertised reasoning effort. It makes one attempt per eligible live turn across tabs. Provider retries, cancellation, caching and billing depend on the model adapter.

### What the predictor sees

The client passes the session ID to the host. The host reads up to four recent exchanges on the active conversation surface. Each is capped at 600 UTF-16 units of user text and 1,200 of final assistant text. The plugin excludes tool results, reasoning blocks, attachments, system messages, synthetic context messages and unsent drafts. It checks for common credential patterns before clipping text. **Other private information can still appear in visible conversation text.** An alternate provider will receive those excerpts. Turn predictions off when that would be inappropriate.

The model classifies the final exchange and drafts the human's next request in one pass. It is asked to preserve conditions in routine offers and to abstain for decisions, consent and completed conversations. The request quotes each speaker separately and uses Chinese or English examples. The model writes in your language. A local check withholds some offers to push, publish or deploy based on common English and Chinese terms. It never rewrites the speaker. The model can still miss a condition or write from the wrong perspective. Review the draft before sending. The plugin discards unsupported results and never appends a prediction to the conversation.

## Troubleshooting

- **The CLI says Desktop is managed by Electron** — Use **Manage dsh Command…** in the app and open a new terminal. If a different `dsh` takes priority, check `command -v dsh` on macOS/Linux or `Get-Command dsh` in PowerShell.
- **No `/predict`** — With the corresponding app stopped, run `dsh plugin --profile desktop list` or `dsh plugin --profile web list`. Check for `dsh-next-prompt` in the correct profile. Reopen the app. On Web, `dsh web --dump-config` should include the plugin.
- **The preview works but no automatic hint appears** — Check the status under Smart in `/predict` after a reply. Keep the tab visible and the composer empty. A skipped turn, an incomplete or malformed response, and an uncertain next step may all leave the input empty.
- **Timeout or unavailable** — Check the selected model's configuration. Try a fast instruction-following model or increase the host deadline. A model must be able to return a short structured reply.

## Remove

Fully quit the relevant app. Run only the command for the profile you want to change, then reopen it.

```sh
# Desktop
dsh plugin --profile desktop remove dsh-next-prompt

# Web
dsh plugin --profile web remove dsh-next-prompt
```

## Develop and test

```sh
npm ci
npm run check
npm test
npm run pack:plugin
```

Desktop embeds the same conversation UI as Web. Its module loader uses `dsh.client.platform = "web"` for both. The host is registered through `cordis.patch.yml`. Commit the rebuilt `lib/` files with source changes. There are no install-time build hooks.

The optional CLI tests use temporary homes. Web also starts a loopback server. The Desktop test needs the app's CLI and a temporary profile fixture with the standard Desktop bundles. The last argument can be omitted to test a local archive instead of the published version.

```sh
npm run test:install -- /absolute/path/to/dsh web "github:tzzs/dsh-next-prompt#v0.2.0"
npm run test:install -- /absolute/path/to/desktop/dsh desktop "github:tzzs/dsh-next-prompt#v0.2.0"
```

[Issues](https://github.com/tzzs/dsh-next-prompt/issues) · [Issue labels](https://github.com/tzzs/dsh-next-prompt/labels) · [Changelog](./CHANGELOG.md) · [MIT License](./LICENSE)

Related GitHub topics · [deepseek-harness](https://github.com/topics/deepseek-harness) · [dsh-plugin](https://github.com/topics/dsh-plugin) · [prompt-suggestions](https://github.com/topics/prompt-suggestions) · [ghost-text](https://github.com/topics/ghost-text)
