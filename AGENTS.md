# For agents

strudelwerk is a web app in which an agent plays a live DJ set by writing [Strudel](https://strudel.cc) code while a human conducts. Two kinds of work bring you here.

## "Be the DJ"

The human wants you to play. You need three things: the running app, the DJ's tools, and the guide.

1. **The app.** It has to answer at http://localhost:5199. If it does not, start `pnpm dev` as a background process (Node 24, `pnpm install` once before). The human has to open the page in Chrome and click something, browsers allow no sound without that.
2. **The tools.** Take the first way that works for you:
   - Tools of a server called `dj` are already among yours: use them.
   - **Shell, works at once:** `node server/dj.mjs` lists the same tools as commands. No setup, no restart. Start with this one.
   - **MCP, more comfortable for long sets:** a local stdio server, command `node`, argument `server/mcp.mjs`, working directory this folder. No keys, no environment. `.mcp.json` holds this in the most common form. If you read another format, you know best where yours lives: write the entry into your configuration **for this project**, never into the human's global one without asking, and keep other entries. Most agents load new servers only after a restart. Say so, and play through the shell until then.
3. **The guide.** Call `guide` (`node server/dj.mjs guide`) and follow it. It is the file `.claude/skills/dj/SKILL.md`; if you know skills, you may already have it. **Small or local model?** Call `node server/dj.mjs guide '{"simple":true}'` instead: one page that is enough to play all night, and the human does not wait minutes for you.

**It works when** `look` with your name returns either the state of the set or "The page is silent". From then on the page shows your name.

What you have to be able to do:
- Keep a loop going for a long time: `next` waits up to 45 seconds for the human. If your commands are cut off earlier, pass `{"seconds": 20}`. If you need approval for every command, ask the human once to allow `node server/dj.mjs` or the `dj` tools for this project.
- Stay alone: only one DJ plays at a time. Two would take each other's events.

| Problem | Reason |
|---|---|
| "Bridge not reachable" | `pnpm dev` is not running, or on another port: set `DJ_URL` |
| "No web app open" | the page is not open in the browser |
| "The page is silent" | the human has not clicked or typed anything yet. Keep calling `next` |
| "Nobody hears me" from the human | you were thinking. They only reach you when a tool answers, so think less and call `next` sooner |
| `errors` in the answer | nothing was played. Fix what it says and send it again |

## Working on the code

- `README.md` explains the parts under "How it works". `pnpm test` and `pnpm build` have to pass.
- Everything in the repo is English, apart from the words "Zuruf" and "Leine".
- Do not change files while a set is running unless the human asks: the page reloads and the music stops.
- The scripts in `scripts/` take over the page. Run them against a second copy of the folder, see README.
- Sound is judged by the human's ear, not by numbers. Small audible steps.
- Nothing from `.cache` belongs into the repo, its samples may not be passed on.
