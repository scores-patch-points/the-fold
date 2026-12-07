# foldbase-chat

The Ask chat of the Foldbase app, as plain ES modules that run in a browser page and under node. `ground.mjs` finds the passages of the folded space that bear on a question; `answer.mjs` says what they say and cites them (with an optional model that sees only those passages); `chats.mjs` folds conversations from `chat+`, `chatmsg+` and `chat=` entries; `view.mjs` is the markup. The app vendors these files at a pinned commit.

`npm test`
