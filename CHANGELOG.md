# Changelog

## 0.1.0 – 2026-12-23

- Added Smart next-message suggestions to the built-in DeepSeek Harness Web composer. Prediction uses one independent model request after an eligible reply.
- Added **Tab** and **→** to accept an editable draft and **Esc** to dismiss. Typing, paste, input composition, session changes and new turns withdraw pending suggestions.
- Added the `/predict` menu with a local preview, a browser preference and status diagnostics in English and Chinese.
- Added host-side model selection, a deadline, per-turn deduplication across tabs and an owner-only prediction endpoint. Prompt construction excludes synthetic user records, tools, reasoning blocks and unsent drafts.
- Included a prebuilt plugin bundle, an installation test for isolated Web profiles, and a reproducible offline test suite.
