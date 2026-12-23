# Next Prompt for DeepSeek Harness

**English** · [简体中文](./README.zh-CN.md)

A Web composer plugin for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness). After a reply finishes, it suggests a short message in your voice. Press **Tab** or **→** to put it into the draft, edit it, and press **Enter** when you are ready to send.

![The assistant offers to add a regression test. A gray user request appears in the empty composer. After accepting, the user adds a condition.](./assets/demo.gif)

*Captured in Harness Web with scripted replies in a local test workspace. The Send button stays disabled until the suggestion becomes a draft.*

**Smart is on by default.** Each eligible turn can make one additional billable prediction request. A suggestion never sends a message or runs a tool. Review the entire draft before sending, especially if the preview was truncated.

## Install

Use the official `dsh web` profile. Stop that instance before changing the profile. In the directory containing the downloaded package, run these commands with a POSIX shell.

```sh
dsh plugin --profile web add "$PWD/dsh-next-prompt-0.1.0.tgz"
dsh web
```

Keep the archive in a stable location. The profile records its path as a local file dependency. Harness adds the bundle to the profile automatically. The package uses the host's Cordis, LLM, Typert and Zod libraries. The package manager may print a peer dependency warning for these host-provided packages.

The first release targets Web on DSH `0.3.0-rc.4`, `0.3.0-rc.5` and `0.4.0-alpha.1` with the official Node.js range (`^24.22.3 || >=26.13.1`). It has no terminal, headless or standalone browser integration. For the Pi terminal, use [Pi Next Prompt](https://github.com/tzzs/pi-next-prompt).

## Try it

1. Open a workspace and type `/predict`. Choose **Test shortcuts** to see a local example without a model request.
2. Press **Tab** or **→**. The suggestion becomes editable. Press **Esc** while the hint is gray to dismiss it. **Enter** alone cannot send a hint.
3. Choose **Smart**, send a normal request and leave the composer empty. The assistant's main prompt and answer stay unchanged. Typing, pasting, using an IME, switching sessions or leaving the tab cancels pending work. Clearing a draft cannot bring back the old suggestion.
4. Choose **Off** to stop new requests in this browser. The browser stores only this preference for the plugin. Other tabs on the same origin follow the change.

The plugin checks for a transition from running to idle. Opening an existing conversation, queueing another message, aborting a turn or attaching a file does not request a suggestion. Suggestions use the built-in empty-composer placeholder. The plugin leaves the editor's usual keys alone when no hint is visible.

## Model and cost

By default, the host uses the current chat model. Set these environment variables **before starting DSH** to choose a different route or change the host's limits.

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

The browser passes the session ID to the host. The host reads up to four recent exchanges on the active conversation surface. Each is capped at 600 UTF-16 units of user text and 1,200 of final assistant text. The plugin excludes tool results, reasoning blocks, attachments, system messages, synthetic context messages and unsent drafts. It checks for common credential patterns before clipping text. **Other private information can still appear in visible conversation text.** An alternate provider will receive those excerpts. Turn predictions off when that would be inappropriate.

The model classifies the final exchange and drafts the human's next request in one pass. It is asked to preserve conditions in routine offers and to abstain for decisions, consent and completed conversations. The request quotes each speaker separately and uses Chinese or English examples. The model writes in your language. A local check withholds some offers to push, publish or deploy based on common English and Chinese terms. It never rewrites the speaker. The model can still miss a condition or write from the wrong perspective. Review the draft before sending. The plugin discards unsupported results and never appends a prediction to the conversation.

## Troubleshooting

- **No `/predict`** — Check that the running profile is `web` and that `dsh web --dump-config` includes `dsh-next-prompt`. Restart the host and reload the page.
- **The preview works but no automatic hint appears** — Check the status under Smart in `/predict` after a reply. Keep the tab visible and the composer empty. A skipped turn, an incomplete or malformed response, and an uncertain next step may all leave the input empty.
- **Timeout or unavailable** — Check the selected model's configuration. Try a fast instruction-following model or increase the host deadline. A model must be able to return a short structured reply.

## Remove

Stop the Web host, then run the following.

```sh
dsh plugin --profile web remove dsh-next-prompt
dsh web
```

## Develop

```sh
npm ci
npm run check
npm test
npm pack
npm run test:install -- /absolute/path/to/dsh
```

`npm test` builds the host, Web module and Typert descriptors and runs the offline suite. The optional install test creates a temporary profile, packs the plugin, checks automatic registration, boots the real Web server on loopback, removes the package and verifies the profile. It requires the DSH CLI and its package manager. Prebuilt JavaScript in `lib/` is included for direct installation.

[MIT License](./LICENSE)
