import { exports } from "cloudflare:workers";
import { describe, expect, it } from "vite-plus/test";
import { z } from "zod";

const MCP_URL = "https://example.com/mcp";

// Shapes of the structuredContent our tools return.
const NoteSchema = z.object({
	id: z.string(),
	title: z.string(),
	content: z.string(),
	createdAt: z.string(),
	updatedAt: z.string(),
});
type Note = z.infer<typeof NoteSchema>;

const ListNotesSchema = z.object({
	count: z.number(),
	notes: z.array(
		z.object({
			id: z.string(),
			title: z.string(),
			preview: z.string(),
			updatedAt: z.string(),
		}),
	),
});
type ListNotes = z.infer<typeof ListNotesSchema>;

const ErrorStructuredSchema = z.object({
	error: z.string(),
	noteId: z.string(),
});

// Shapes for resources and prompts.
const ResourceSchema = z.object({
	uri: z.string(),
	name: z.string(),
	description: z.string().optional(),
	mimeType: z.string().optional(),
});

// A single content block from `resources/read`: { uri, text, mimeType? }.
const ReadResourceContentSchema = z.object({
	uri: z.string(),
	text: z.string().optional(),
	blob: z.string().optional(),
	mimeType: z.string().optional(),
});
type ReadResourceContent = z.infer<typeof ReadResourceContentSchema>;

const ListResourcesSchema = z.object({
	resources: z.array(ResourceSchema),
});
type ListResources = z.infer<typeof ListResourcesSchema>;

const PromptSchema = z.object({
	name: z.string(),
	title: z.string().optional(),
	description: z.string().optional(),
});

const ListPromptsSchema = z.object({
	prompts: z.array(PromptSchema),
});
type ListPrompts = z.infer<typeof ListPromptsSchema>;

// A prompt message: { role, content: { type, text } }.
const PromptMessageSchema = z.object({
	role: z.string(),
	content: z.object({
		type: z.string(),
		text: z.string(),
	}),
});

// One MCP reply envelope, validated at runtime with Zod (no `as` casts).
// Different MCP methods return different result shapes, all listed here:
// tools/call: content + structuredContent; resources/list: resources;
// resources/read: contents; prompts/list: prompts; prompts/get: messages.
const ReplySchema = z.object({
	jsonrpc: z.literal("2.0"),
	id: z.number(),
	result: z.object({
		isError: z.boolean().optional(),
		content: z.array(z.object({ type: z.string(), text: z.string() })).optional(),
		structuredContent: z.unknown().optional(),
		resources: z.array(ResourceSchema).optional(),
		prompts: z.array(PromptSchema).optional(),
		messages: z.array(PromptMessageSchema).optional(),
		contents: z.array(ReadResourceContentSchema).optional(),
	}),
	error: z.object({ code: z.number(), message: z.string() }).optional(),
});

type ParsedReply = z.infer<typeof ReplySchema>;
function parseSseMessage(body: string): ParsedReply {
	const data = body
		.split("\n")
		.filter((line) => line.startsWith("data:"))
		.map((line) => line.slice("data:".length).trim())
		.join("\n");
	if (data === "") {
		throw new Error(`No SSE data line in response: ${body}`);
	}
	return ReplySchema.parse(JSON.parse(data));
}

async function mcpCall(requestId: number, method: string, params: unknown): Promise<ParsedReply> {
	const response = await exports.default.fetch(MCP_URL, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			accept: "application/json, text/event-stream",
		},
		body: JSON.stringify({ jsonrpc: "2.0", id: requestId, method, params }),
	});
	expect(response.status).toBe(200);
	return parseSseMessage(await response.text());
}

async function createNote(requestId: number, title: string, content: string): Promise<ParsedReply> {
	return mcpCall(requestId, "tools/call", {
		name: "create_note",
		arguments: { title, content },
	});
}

async function getNote(requestId: number, noteId: string): Promise<ParsedReply> {
	return mcpCall(requestId, "tools/call", {
		name: "get_note",
		arguments: { noteId },
	});
}

async function listNotes(requestId: number): Promise<ParsedReply> {
	return mcpCall(requestId, "tools/call", {
		name: "list_notes",
		arguments: {},
	});
}

function noteOf(reply: ParsedReply): Note {
	return NoteSchema.parse(reply.result?.structuredContent);
}

function notesListOf(reply: ParsedReply): ListNotes {
	return ListNotesSchema.parse(reply.result?.structuredContent);
}

function errorStructuredOf(reply: ParsedReply): { error: string; noteId: string } {
	return ErrorStructuredSchema.parse(reply.result?.structuredContent);
}

function resourcesListOf(reply: ParsedReply): ListResources {
	return { resources: reply.result?.resources ?? [] };
}

function resourceContentsOf(reply: ParsedReply): Array<ReadResourceContent> {
	return reply.result?.contents ?? [];
}

function promptsListOf(reply: ParsedReply): ListPrompts {
	return { prompts: reply.result?.prompts ?? [] };
}

async function listResources(requestId: number): Promise<ParsedReply> {
	return mcpCall(requestId, "resources/list", {});
}

async function readResource(requestId: number, uri: string): Promise<ParsedReply> {
	return mcpCall(requestId, "resources/read", { uri });
}

async function listPrompts(requestId: number): Promise<ParsedReply> {
	return mcpCall(requestId, "prompts/list", {});
}

async function getPrompt(requestId: number, name: string, args?: unknown): Promise<ParsedReply> {
	return mcpCall(requestId, "prompts/get", args ? { name, arguments: args } : { name });
}

describe("notes", () => {
	it("creates a note and reads it back by ID", async () => {
		const created = await createNote(
			1,
			"Café visit",
			"Karachi Foods wants a price list on Friday.",
		);
		expect(created.error).toBeUndefined();
		const note = noteOf(created);
		expect(note.id).toMatch(/^note-/);
		expect(note.title).toBe("Café visit");

		const read = await getNote(2, note.id);
		expect(read.error).toBeUndefined();
		const readNote = noteOf(read);
		expect(readNote.title).toBe("Café visit");
		expect(readNote.content).toBe("Karachi Foods wants a price list on Friday.");
	});

	it("lists created notes", async () => {
		await createNote(3, "First note", "Alpha content");
		await createNote(4, "Second note", "Beta content");
		const third = await createNote(5, "Third note", "Gamma content");
		const thirdId = noteOf(third).id;

		const listed = await listNotes(6);
		expect(listed.error).toBeUndefined();
		const ids = notesListOf(listed).notes.map((n) => n.id);
		expect(ids.length).toBeGreaterThanOrEqual(3);
		expect(ids).toContain(thirdId);
	});

	it("returns a clear error for a missing note", async () => {
		const missing = await getNote(7, "note-does-not-exist");
		expect(missing.result?.isError).toBe(true);
		const err = errorStructuredOf(missing);
		expect(err.error).toBe("not_found");
		expect(err.noteId).toBe("note-does-not-exist");
	});

	it("answers 20 concurrent creators without mixing up their notes", async () => {
		const titles = Array.from({ length: 20 }, (_, i) => `Note ${i + 1}`);
		const created = await Promise.all(
			titles.map((title, i) => createNote(i + 1, title, `body for ${title}`)),
		);
		const ids = created.map((reply, i) => {
			expect(reply.error).toBeUndefined();
			expect(noteOf(reply).title).toBe(titles[i]);
			return noteOf(reply).id;
		});

		// Read each note back by its own ID: none may contain another creator's body.
		const reads = await Promise.all(ids.map((id, i) => getNote(i + 21, id)));
		reads.forEach((reply, i) => {
			expect(reply.error).toBeUndefined();
			expect(noteOf(reply).content).toBe(`body for ${titles[i]}`);
		});
	}, 30_000);
});

describe("resources", () => {
	it("lists note resources via resources/list", async () => {
		await createNote(31, "Resource test note", "Read me as a resource.");

		const listed = await listResources(32);
		expect(listed.error).toBeUndefined();
		const resources = resourcesListOf(listed).resources;
		const noteUris = resources.map((r) => r.uri);
		// Every note should be addressable as note://{id}
		expect(noteUris.some((u) => u.startsWith("note://"))).toBe(true);
	});

	it("reads a note resource via resources/read", async () => {
		const created = await createNote(33, "Readable resource", "This text comes from a resource.");
		const id = noteOf(created).id;

		const read = await readResource(34, `note://${id}`);
		expect(read.error).toBeUndefined();
		const contents = resourceContentsOf(read);
		expect(contents.some((c) => c.text === "This text comes from a resource.")).toBe(true);
	});

	it("returns an error for a missing note resource", async () => {
		const read = await readResource(35, "note://note-does-not-exist");
		expect(read.result?.isError).toBe(true);
	});
});

describe("prompts", () => {
	it("lists summarize_notes prompt via prompts/list", async () => {
		const listed = await listPrompts(36);
		expect(listed.error).toBeUndefined();
		const names = promptsListOf(listed).prompts.map((p) => p.name);
		expect(names).toContain("summarize_notes");
	});

	it("gets summarize_notes prompt messages via prompts/get", async () => {
		const got = await getPrompt(37, "summarize_notes");
		expect(got.error).toBeUndefined();
		const messages = got.result?.messages ?? [];
		expect(messages.length).toBeGreaterThan(0);
		const text = messages.map((m) => m.content.text).join(" ");
		expect(text).toContain("list_notes");
		expect(text).toContain("get_note");
	});

	it("gets summarize_notes with a tag argument", async () => {
		const got = await getPrompt(38, "summarize_notes", { tag: "urgent" });
		expect(got.error).toBeUndefined();
		const messages = got.result?.messages ?? [];
		const text = messages.map((m) => m.content.text).join(" ");
		expect(text).toContain("urgent");
	});
});
