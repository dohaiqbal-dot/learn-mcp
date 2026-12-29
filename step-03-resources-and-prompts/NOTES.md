https://learn-mcp-step-03.doha-iqbal-jahangir.workers.dev/mcp

# Step 03: Resources and Prompts — notes

## What I built and the choices I made

I extended the step 2 notes server with the other two MCP primitives: **resources** and **prompts**. Every note is now addressable as `note://{id}` (a resource template), listed with `resources/list`, and readable with `resources/read`. One prompt, `summarize_notes`, takes an optional `tag` argument and returns messages that tell the model to use `list_notes` and `get_note` to build a summary. The four tools (`list_notes`, `get_note`, `create_note`, `delete_note`) all still work, so the same data is reachable three ways.

Key choices:
- **Resources instead of read-only tools for notes**: A note is reference data with a fixed address (`note://{id}`) that the user or app chooses to attach, not something the model decides to call. The model still picks tools; the app/user picks resources.
- **Resource template `note://{id}`**: Covers every note with one pattern, instead of registering each note individually.
- **`create_note`/`delete_note` send `sendResourceListChanged()`**: Tells clients the resource list changed when a note is added or removed. This only reaches clients with an open `subscriptions/listen` stream on the same handler isolate — fine for this step because Cloudflare may run many copies and each client connects to one isolate.
- **Prompt, not a tool, for summarizing**: A prompt is a message template the person picks (from a slash menu); skills (step 10) are the modern choice for reusable procedures, but prompts still work for simple cases.
- Notes stay in Workers KV (`env.NOTES`), never in Worker memory, so the server stays stateless across copies.

## How to run, test and deploy

### Run locally

```bash
npm install
npm run dev
```

The MCP endpoint is at `http://localhost:5173/mcp`. Inspect it with the MCP Inspector:

```bash
npx --yes @modelcontextprotocol/inspector --cli http://localhost:5173/mcp --transport http --method tools/list
npx --yes @modelcontextprotocol/inspector --cli http://localhost:5173/mcp --transport http --method resources/list
npx --yes @modelcontextprotocol/inspector --cli http://localhost:5173/mcp --transport http --method prompts/list
```

To watch a list-changed notification: open `subscriptions/listen` with one curl, create a note with another, and watch the notification arrive on the first stream.

### Test

```bash
npm test
```

`test/notes.test.ts` has 10 tests: 4 for tools (create/read/list/delete + 20-concurrent-creator statelessness), 2 for resources (list + read), and 4 for prompts (list + get with/without tag).

### Typecheck and lint

```bash
npm run typecheck
npm run check
```

### Deploy

The KV namespace must exist first (created once):

```bash
npx cf kv namespaces create --title learn-mcp-step-03-notes
# id: d39c84a4ed6c4614be77cbfe6fb4ba16  (already bound as env.NOTES in cloudflare.config.ts)

npx cf auth login
npm run deploy
```

The public MCP endpoint is:

```
https://learn-mcp-step-03.doha-iqbal-jahangir.workers.dev/mcp
```

## Practice answers

Practice: <your own line, e.g. `Practice: 1 C, 2 C, 3 D, …` — answer the fifteen questions yourself first, then check against the answers in `README.md`>

## Reflection

- What I learned: how the three MCP primitives differ and who controls each — the model picks tools, the app/user picks resources to attach, and the user picks prompts from a menu. I also learned that prompts are rarely used today; skills (step 10) are the modern way to ship reusable procedures.
- What was hard and how I got past it: Zod `.passthrough()` in the test reply schema caused strict-lint failures with `Record<string, unknown>`. Fixed by declaring every possible result field (`resources`, `prompts`, `messages`, `contents`) in the schema so no casts are needed.
- What I will learn next on my own: how to decide whether a feature should be a tool, a resource or a prompt, and how clients (Claude, ChatGPT) actually show resources and prompts today.
