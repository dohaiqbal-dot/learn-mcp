https://learn-mcp-step-01.doha-iqbal-jahangir.workers.dev/mcp

# Step 01: Hello World — notes

> ✍️ **Replace this line in your own words:** two or three sentences on what you built and the choices you made (for example: why `createMcpHandler` is created once, why `createServer()` builds a fresh `McpServer` per request, why the tools' descriptions are written as prompts).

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

## Practice answers

Practice:

## Reflection

- What I learned: <your own words>
- What was hard and how I got past it: <your own words>
- What I will learn next on my own: <your own words>
