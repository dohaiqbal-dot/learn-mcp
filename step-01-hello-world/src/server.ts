import { McpServer } from "@modelcontextprotocol/server";
import { z } from "zod";

// This is a factory: the handler calls it for every request and gets a brand
// new McpServer. Nothing here survives between requests, so two people
// calling greet at the same time can never see each other's name.
// (One isolate serves many concurrent requests: anything created at module
// scope would be shared by all of them.)
export function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-01",
		version: "0.1.0",
	});

	server.registerTool(
		"greet",
		{
			title: "Greet someone",
			// Tool descriptions are read by the model when it chooses a tool,
			// so treat them as prompts: say what the tool does AND when to use it.
			description:
				"Return a short, friendly greeting for one person by name. Use this when the user asks you to say hello, greet somebody, or introduce yourself to a named person. Do not use it for any question about the date or time; use get_time for those.",
			inputSchema: z.object({
				name: z.string().min(1).max(200).describe("The name of the person to greet"),
			}),
			outputSchema: z.object({
				greeting: z.string().describe("The greeting to show the user"),
			}),
			// Annotations tell the client what kind of tool this is.
			// greet only reads its input and returns text: nothing is changed.
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ name }) => {
			const greeting = `Hello, ${name}! 👋 Welcome to Stockroom's sales assistant.`;
			// MCP tools return a short text summary for the model plus
			// structuredContent that a client (or a test) can check precisely.
			return {
				content: [{ type: "text", text: greeting }],
				structuredContent: { greeting },
			};
		},
	);

	server.registerTool(
		"get_time",
		{
			title: "Get the current time",
			description:
				"Return the current date and time in a given IANA time zone, for example Asia/Karachi or Europe/London. Use this whenever the user asks what time it is, what today's date is, or the time in a city or country. Defaults to UTC when no time zone is given.",
			inputSchema: z.object({
				timezone: z
					.string()
					.min(1)
					.max(64)
					.optional()
					.describe('IANA time zone name, e.g. "Asia/Karachi"; omit for UTC'),
			}),
			outputSchema: z.object({
				timezone: z.string(),
				iso: z.string(),
				human: z.string(),
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: false, // the answer changes every second
			},
		},
		async ({ timezone }) => {
			const zone = timezone ?? "UTC";
			try {
				const now = new Date();
				// Intl throws RangeError for a time zone that isn't IANA,
				// so a bad input becomes a clear error, not a crash.
				const human = new Intl.DateTimeFormat("en-GB", {
					dateStyle: "full",
					timeStyle: "long",
					timeZone: zone,
				}).format(now);
				const result = { timezone: zone, iso: now.toISOString(), human };
				return {
					content: [{ type: "text", text: human }],
					structuredContent: result,
				};
			} catch {
				return {
					content: [
						{
							type: "text",
							text: `"${zone}" is not a valid IANA time zone. Try a name like "Asia/Karachi" or "Europe/London".`,
						},
					],
					isError: true,
				};
			}
		},
	);

	return server;
}
