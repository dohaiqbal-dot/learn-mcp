https://learn-mcp-step-02.doha-iqbal-jahangir.workers.dev/mcp

# Step 02: Designing Good Tools — notes

## What I built and the choices I made

I refactored the step 1 server into a notes toolset — `list_notes`, `get_note`, `create_note`, `delete_note` — stored in Cloudflare Workers KV (`env.NOTES`) instead of the Worker's memory. The split into four tools is the key design choice: each tool has its own schema and annotations, so a read-only list can run without asking the user while a delete still needs a confirmation. Every tool returns `structuredContent` plus a short text summary, tight Zod input schemas (required fields, length limits), model-facing descriptions, correct `readOnlyHint`/`destructiveHint`/`idempotentHint` annotations, and recoverable errors (for example, `get_note` returns `isError` with a `not_found` code instead of throwing). A deliberately bad tool (`do_stuff`: vague name, no description, `z.any()` schema) is kept in `src/bad-design.ts` with the comparison in `BAD-DESIGN.md`.

## How to run, test and deploy

### Run locally

```bash
npm install
npm run dev
```

The MCP endpoint is at `http://localhost:5173/mcp`. Inspect it with the MCP Inspector:

```bash
npx --yes @modelcontextprotocol/inspector --cli http://localhost:5173/mcp --transport http --method tools/list
```

### Test

```bash
npm test
```

`test/notes.test.ts` creates notes, reads them back by ID, lists them, checks the missing-note error, and sends 20 concurrent `create_note` calls to prove each note keeps its own title and body (no shared state).

### Typecheck and lint

```bash
npm run typecheck
npm run check
```

### Deploy

The KV namespace must exist first (created once):

```bash
npx cf kv namespaces create --title learn-mcp-step-02-notes
# id: c22951e6340f4df2aa6fba851b6ae88d  (already bound as env.NOTES in cloudflare.config.ts)

npx cf auth login
npm run deploy
```

The public MCP endpoint is:

```
https://learn-mcp-step-02.doha-iqbal-jahangir.workers.dev/mcp
```

## Practice answers

Practice: <your own line, e.g. `Practice: 1 C, 2 C, 3 A, …` — answer the fifteen questions yourself first, then check against the answers in `README.md`>

## Reflection

- What I learned: how to design MCP tools the model actually picks correctly — names in the user's words, descriptions that say when to use each tool, tight Zod schemas, structured output, and annotations that tell Claude and ChatGPT which tools are safe or destructive.
- What was hard and how I got past it: Workers KV isn't exposed as `worker.kv_namespaces` in `cf/config`; the binding must go under `worker.env` as `{ type: "kv", id }`, and `cf workers types` generated the `env.NOTES` type so `tsc` could check it.
- What I will learn next on my own: how resources and prompts work as the other two MCP primitives, in step 03.
