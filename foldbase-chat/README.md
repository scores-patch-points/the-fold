# foldbase-chat: the one home of the chat

Only what is specific to chatting. Plain ES modules for a browser page and for node. `npm test`.

| In here | Files |
| --- | --- |
| conversations and messages as log entries | `chats.mjs`, `forget.mjs` |
| what a reply says and how each part stands | `answer.mjs`, `account.mjs` |
| the chat's screen | `view.mjs` |
| asking the reader, and serving a page beside it | `reader-client.mjs`, `serve-reader.mjs` |
| text layout shared by the above | `text.mjs` |
| **to be retired** when the reader answers well enough: matching by shared words | `ground.mjs`, `extract.mjs` |

Not here: reading itself (parsing, roles, priors: Zenodotus, janus), and a page's own data.

Still elsewhere, to come: the turn-taking chat (`Zenodotus native/chat`, waiting on open pull requests there); the source panel, `ask()` routing and the Talking and Reading controls (in the Foldbase app's `index.html`).
