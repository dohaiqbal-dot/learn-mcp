import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const MCP_URL = "https://example.com/mcp";

// One schema gives the TypeScript type and checks the reply at runtime, so
// the test doesn't need an unsafe cast on JSON.parse's `any`.
const ToolCallReplySchema = z.object({
	jsonrpc: z.literal("2.0"),
	id: z.number(),
	result: z
		.object({
			content: z.array(z.object({ type: z.string(), text: z.string() })),
			structuredContent: z.object({ greeting: z.string().optional() }).optional(),
		})
		.optional(),
	error: z.object({ code: z.number(), message: z.string() }).optional(),
});

type ToolCallReply = z.infer<typeof ToolCallReplySchema>;

// Streamable HTTP may answer a single request as an SSE stream, so the
// JSON-RPC message arrives on the `data:` line.
function parseSseMessage(body: string): ToolCallReply {
	const data = body
		.split("\n")
		.filter((line) => line.startsWith("data:"))
		.map((line) => line.slice("data:".length).trim())
		.join("\n");
	if (data === "") {
		throw new Error(`No SSE data line in response: ${body}`);
	}
	return ToolCallReplySchema.parse(JSON.parse(data));
}

async function callGreet(requestId: number, name: string): Promise<ToolCallReply> {
	const response = await exports.default.fetch(MCP_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({
			jsonrpc: "2.0",
			id: requestId,
			method: "tools/call",
			params: { name: "greet", arguments: { name } },
		}),
	});
	expect(response.status).toBe(200);
	return parseSseMessage(await response.text());
}

describe("greet", () => {
	// If any state (like the server's tool registry) were created once at
	// module level, concurrent requests in one isolate could see each other.
	// This test, with its own name in every call, catches that.
	it("answers 20 concurrent callers without mixing up their names", async () => {
		const names = Array.from({ length: 20 }, (_, i) => `Caller ${i + 1}`);
		const replies = await Promise.all(names.map((name, i) => callGreet(i + 1, name)));

		replies.forEach((reply, i) => {
			const name = names[i];
			expect(reply.error).toBeUndefined();
			expect(reply.id).toBe(i + 1);
			// Exact match: the reply contains this caller's name and no other.
			expect(reply.result?.structuredContent?.greeting).toBe(
				`Hello, ${name}! 👋 Welcome to Stockroom's sales assistant.`,
			);
		});
	}, 30_000);
});
