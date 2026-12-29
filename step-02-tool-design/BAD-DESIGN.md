# Good vs bad tool design

This step compares the notes toolset in `src/server.ts` with the deliberately
bad tool in `src/bad-design.ts`. The comparison shows what to avoid and why the
good version gets called correctly more often.

## The bad tool: `do_stuff`

| Rule                         | `do_stuff` does                                | Why it fails                                                                                                                                                                                            |
| ---------------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Names are search keys**    | Named `do_stuff`, a vague verb with no noun    | Clients that search tools by the user's words (claude.ai loads connectors on demand) can never match it to "add a note", "delete a note", etc. The model sees `do_stuff` and doesn't know what it does. |
| **Descriptions are prompts** | No description at all                          | The model only chooses a tool from its name, description and schema. With no description it has no idea when to call it or what arguments to pass.                                                      |
| **Schemas are guardrails**   | `action` is any string, `payload` is `z.any()` | Nothing is validated. A typo in `action` (`deleate_note`) silently produces a wrong call. No required fields, no enums, no length limits.                                                               |
| **Structured output**        | No `outputSchema`, no `structuredContent`      | Programs and widgets can't read the result reliably. Text-only output forces every consumer to parse free text.                                                                                         |
| **Annotations**              | None                                           | The host can't tell whether this tool changes data, so it can't show a confirmation before writing or a "read-only" badge before reading.                                                               |
| **Errors**                   | Throws `new Error("bad input")`                | Opaque failure that crashes the tool call. The model gets no hint about what to do next.                                                                                                                |

## The good tools: `list_notes`, `get_note`, `create_note`, `delete_note`

| Rule                         | Good version                                                                                                                                                                           | Benefit                                                                                                                    |
| ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| **Names are search keys**    | `create_note`, `get_note`, `list_notes`, `delete_note`                                                                                                                                 | Names use the user's own words ("note", "create", "get", "delete"), so clients searching by the user's request match them. |
| **Descriptions are prompts** | Each description says what the tool does **and** when to use it ("Use this when the user wants to remember something", "Use this only when the user explicitly asks to remove a note") | The model can pick the right tool without guessing.                                                                        |
| **Schemas are guardrails**   | Required fields, string length limits (title ≤ 200, content ≤ 5000, noteId ≤ 128), exact type `string`                                                                                 | Invalid calls fail early with a clear message instead of silently doing the wrong thing.                                   |
| **Structured output**        | Every tool returns `structuredContent` alongside a short text summary                                                                                                                  | Programs can read IDs, timestamps and counts precisely; text-only apps still get a human-readable answer.                  |
| **Annotations**              | `readOnlyHint` on `list_notes`/`get_note`, `destructiveHint` on `delete_note`, correct `idempotentHint`                                                                                | The host knows which tools are safe to run without asking and which need a confirmation prompt.                            |
| **Errors**                   | `get_note` returns `isError: true` with `structuredContent: { error: "not_found", noteId }`                                                                                            | The model can tell exactly what went wrong and recover (e.g. call `list_notes` to find a real ID).                         |

## Granularity lesson

A single `manage_notes` tool with an `action` field (list/get/create/delete) forces the host to ask before **every** call — even to show a read-only list — because annotations belong to a whole tool. Splitting into four tools, each with its own schema and annotations, lets a list pass without asking while still confirming before a delete. That is the main design choice of this step.

## The stateless rule behind storage

Notes are stored in Workers KV (`env.NOTES`), not in the Worker's memory. Cloudflare may run many copies of the Worker, and anything kept in module scope would be shared by all concurrent requests in one isolate — exactly the bug Step 1's 20-concurrent-call test guards against. KV is eventually consistent (a write can take up to a minute to reach other regions), which is fine for notes. Real business data moves to Neon/Postgres from Step 5 on.
