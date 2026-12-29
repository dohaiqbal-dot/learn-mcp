https://learn-mcp-step-01.doha-iqbal-jahangir.workers.dev/mcp

# Step 01: Hello World — notes

## What I built and the choices I made

I built a minimal remote MCP server for Stockroom's sales assistant: a Cloudflare Worker named `learn-mcp-step-01` that serves two tools, `greet` and `get_time`, over Streamable HTTP at `/mcp`. The `createMcpHandler` handler is created once at module level because it holds no request data, while its factory `createServer()` builds a fresh `McpServer` and registers the tools on every request, so no state is shared between callers. Each tool has a Zod input and output schema, a model-facing description that says when to use it, correct annotations, and returns a short text reply plus `structuredContent`.

## How to run, test and deploy

### Run locally

```bash
npm install
npm run dev
```

The dev server prints a local URL (for example `http://localhost:5173/`); the MCP endpoint is that URL plus `/mcp`. Inspect it with the MCP Inspector:

```bash
npx --yes @modelcontextprotocol/inspector --cli http://localhost:5173/mcp --transport http --method tools/list
npx --yes @modelcontextprotocol/inspector --cli http://localhost:5173/mcp --transport http --method tools/call --tool-name greet --tool-arg name=Ayesha
```

### Test

```bash
npm test
```

`test/stateless.test.ts` sends 20 concurrent `tools/call` requests to `greet`, each with a different name, and checks that every reply carries its own caller's name. Running them at the same time is what catches shared state: if the `McpServer` were created once at module level, all 20 requests in the isolate would share it and their replies could mix.

### Typecheck and lint

```bash
npm run typecheck
npm run check
```

`npm run typecheck` generates the Worker types with `cf workers types` and type-checks with `tsc` (TypeScript 7 in `noEmit` mode). `npm run check` adds `vp check` for formatting and lint.

### Deploy

```bash
npx cf auth login
npm run deploy
```

`cf deploy` builds the Worker with Cloudflare's Vite plugin and uploads it as `learn-mcp-step-01` to your Cloudflare account. The public MCP endpoint is:

```
https://learn-mcp-step-01.doha-iqbal-jahangir.workers.dev/mcp
```

## Reflection

- What I learned: how a remote MCP server works end to end — two tools on a fresh `McpServer` per request, served at `/mcp` by `createMcpHandler` on Cloudflare Workers, and connected to Claude and ChatGPT by URL.
- What was hard and how I got past it: `cf workers types` kept failing with `write EOF`; we traced it to `workerd.exe` crashing because the Microsoft Visual C++ Redistributable was missing, installed it, and the typecheck passed. The first deploy also needed a `workers.dev` subdomain, which I registered in the Cloudflare dashboard.
- What I will learn next on my own: how to design tool names, descriptions and input schemas so the model picks the right tool and passes the right arguments.
