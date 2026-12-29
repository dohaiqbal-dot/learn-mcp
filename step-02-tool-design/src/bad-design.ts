// Deliberately BAD tool design — do NOT use this in the real server.
// It demonstrates the mistakes this step teaches you to avoid.
import type { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

export function registerBadTool(server: McpServer): void {
	server.registerTool(
		// Vague name: the model can't tell what it does from the name alone,
		// and clients that search tools by the user's words won't match it.
		"do_stuff",
		{
			// No description: the model has no guidance on when to pick it
			// or what arguments it expects.
			inputSchema: z.object({
				// Loose schema: `action` is a free string with no allowed
				// values, and `payload` is `z.any()`, so nothing is validated.
				action: z.string(),
				payload: z.any(),
			}),
			// No outputSchema: the client can't shape or check the result.
			// No annotations: the host can't tell if this changes data.
		},
		async ({ action, payload }) => {
			// Opaque error: throwing instead of returning a recoverable error.
			if (!action) {
				throw new Error("bad input");
			}
			return {
				content: [{ type: "text", text: `Did ${action} with ${JSON.stringify(payload)}` }],
				// No structuredContent: programs can't read the result reliably.
			};
		},
	);
}
