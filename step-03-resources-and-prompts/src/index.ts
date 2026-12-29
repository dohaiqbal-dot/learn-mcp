import { createMcpHandler } from "agents/mcp/server";
import { createServer } from "./server.ts";

// The handler is created once, when the Worker starts. It holds no request
// data, so building it at module level is safe and saves work per request.
// The 2026-07-28 spec has no sessions: every request is answered on its own,
// and any copy of this Worker can answer it.
const handler = createMcpHandler(createServer);

export default {
	fetch(request, env, ctx) {
		return handler(request, env, ctx);
	},
} satisfies ExportedHandler;
