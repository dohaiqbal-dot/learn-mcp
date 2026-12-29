import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { z } from "zod";
import { env } from "cloudflare:workers";

// Notes live in Workers KV so every copy of this Worker can read them.
// Nothing is kept in the Worker's memory between requests: Cloudflare may
// run many copies, and anything in module scope would be shared by all of
// them (see Step 1's statelessness rule).
const NOTE_KEY_PREFIX = "note:";

// One note stored as JSON: { id, title, content, createdAt, updatedAt }.
// This schema validates notes read back from KV at runtime.
const NoteSchema = z.object({
	id: z.string(),
	title: z.string(),
	content: z.string(),
	createdAt: z.string(),
	updatedAt: z.string(),
});

type Note = z.infer<typeof NoteSchema>;

function noteKey(id: string): string {
	return `${NOTE_KEY_PREFIX}${id}`;
}

function parseNote(value: string | null): Note | null {
	if (value === null) {
		return null;
	}
	try {
		return NoteSchema.parse(JSON.parse(value));
	} catch {
		return null;
	}
}

export function createServer(): McpServer {
	const server = new McpServer({
		name: "learn-mcp-step-03",
		version: "0.1.0",
	});

	server.registerTool(
		"list_notes",
		{
			title: "List notes",
			description:
				"List your saved notes, newest first. Each result shows the note ID, title and a short preview of the content. Use this when the user wants to see their notes, or to find a note's ID before reading it with get_note. Returns at most 100 notes.",
			inputSchema: z.object({
				limit: z
					.number()
					.int()
					.min(1)
					.max(100)
					.optional()
					.describe("Maximum number of notes to return (default 20)"),
			}),
			outputSchema: z.object({
				count: z.number(),
				notes: z.array(
					z.object({
						id: z.string(),
						title: z.string(),
						preview: z.string(),
						updatedAt: z.string(),
					}),
				),
			}),
			// list_notes only reads: it never changes or deletes anything.
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ limit = 20 }) => {
			const listed = await env.NOTES.list({
				prefix: NOTE_KEY_PREFIX,
				limit,
			});

			const notes: Array<{ id: string; title: string; preview: string; updatedAt: string }> = [];
			for (const key of listed.keys) {
				const value = await env.NOTES.get(key.name);
				const note = parseNote(value);
				if (note === null) {
					continue;
				}
				notes.push({
					id: note.id,
					title: note.title,
					preview: note.content.slice(0, 120),
					updatedAt: note.updatedAt,
				});
			}

			notes.sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1));
			const page = notes.slice(0, limit);

			const result = {
				count: page.length,
				notes: page,
			};
			return {
				content: [
					{
						type: "text",
						text:
							page.length === 0
								? "You have no saved notes yet. Use create_note to add one."
								: `Found ${page.length} note${page.length === 1 ? "" : "s"}. Use get_note with a note ID to read one in full.`,
					},
				],
				structuredContent: result,
			};
		},
	);

	server.registerTool(
		"get_note",
		{
			title: "Read a note",
			description:
				"Read the full text of one saved note by its ID. Use this when the user asks about a specific note. Returns an error if no note with that ID exists.",
			inputSchema: z.object({
				noteId: z.string().min(1).max(128).describe("The ID of the note to read"),
			}),
			outputSchema: z.object({
				id: z.string(),
				title: z.string(),
				content: z.string(),
				createdAt: z.string(),
				updatedAt: z.string(),
			}),
			annotations: {
				readOnlyHint: true,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ noteId }) => {
			const note = parseNote(await env.NOTES.get(noteKey(noteId)));
			if (note === null) {
				return {
					content: [
						{
							type: "text",
							text: `No note found with ID "${noteId}". Use list_notes to see your saved notes and their IDs.`,
						},
					],
					isError: true,
					structuredContent: { error: "not_found", noteId },
				};
			}
			return {
				content: [
					{
						type: "text",
						text: `**${note.title}**\n\n${note.content}`,
					},
				],
				structuredContent: note,
			};
		},
	);

	server.registerTool(
		"create_note",
		{
			title: "Create a note",
			description:
				"Save a new note with a title and content. Use this when the user wants to remember something. Give the note a clear title so it is easy to find later. Returns the note's ID so you can read it again with get_note.",
			inputSchema: z.object({
				title: z.string().min(1).max(200).describe("A short title for the note"),
				content: z.string().min(1).max(5000).describe("The note's text, up to 5000 characters"),
				noteId: z
					.string()
					.min(1)
					.max(128)
					.optional()
					.describe("An optional fixed ID; a new one is generated if omitted"),
			}),
			outputSchema: z.object({
				id: z.string(),
				title: z.string(),
				createdAt: z.string(),
				updatedAt: z.string(),
			}),
			// create_note writes data, so it is not read-only. It is not
			// destructive (it only adds), and calling it twice with the same
			// noteId overwrites the same note, so a repeat is harmless.
			annotations: {
				readOnlyHint: false,
				destructiveHint: false,
				idempotentHint: true,
			},
		},
		async ({ title, content, noteId }) => {
			const id = noteId ?? `note-${crypto.randomUUID()}`;
			const now = new Date().toISOString();
			const note: Note = { id, title, content, createdAt: now, updatedAt: now };
			await env.NOTES.put(noteKey(id), JSON.stringify(note));
			// Tell clients the resource list changed: a new note://{id}
			// resource now exists. Isolate-local only — see NOTES.md.
			server.sendResourceListChanged();
			return {
				content: [
					{
						type: "text",
						text: `Saved "${title}" with ID ${id}.`,
					},
				],
				structuredContent: { id, title, content, createdAt: now, updatedAt: now },
			};
		},
	);

	server.registerTool(
		"delete_note",
		{
			title: "Delete a note",
			description:
				"Permanently delete a saved note by its ID. Use this only when the user explicitly asks to remove a note. The note is gone after this and cannot be recovered.",
			inputSchema: z.object({
				noteId: z.string().min(1).max(128).describe("The ID of the note to delete"),
			}),
			outputSchema: z.object({
				id: z.string(),
				deleted: z.boolean(),
			}),
			// delete_note destroys data, so hosts should ask before running it.
			annotations: {
				readOnlyHint: false,
				destructiveHint: true,
				idempotentHint: true, // deleting an already-deleted note is harmless
			},
		},
		async ({ noteId }) => {
			const existed = (await env.NOTES.get(noteKey(noteId))) !== null;
			await env.NOTES.delete(noteKey(noteId));
			// Tell clients the resource list changed: note://{noteId} no
			// longer exists. Isolate-local only — see NOTES.md.
			server.sendResourceListChanged();
			return {
				content: [
					{
						type: "text",
						text: existed
							? `Deleted note ${noteId}.`
							: `No note with ID "${noteId}" was found, so nothing was deleted.`,
					},
				],
				structuredContent: { id: noteId, deleted: existed },
			};
		},
	);

	// ---- Resources: each note is addressable at note://{id} ----

	server.registerResource(
		"notes",
		new ResourceTemplate("note://{id}", {
			list: async () => {
				const listed = await env.NOTES.list({
					prefix: NOTE_KEY_PREFIX,
				});

				const resources: Array<{
					uri: string;
					name: string;
					description?: string;
					mimeType?: string;
				}> = [];
				for (const key of listed.keys) {
					const value = await env.NOTES.get(key.name);
					const note = parseNote(value);
					if (note === null) {
						continue;
					}
					resources.push({
						uri: `note://${note.id}`,
						name: note.title,
						description: `Saved ${new Date(note.createdAt).toLocaleDateString()}`,
						mimeType: "text/plain",
					});
				}
				return { resources };
			},
		}),
		{
			title: "Saved notes",
			description: "Every note you have saved, addressable as note://{id}",
			mimeType: "text/plain",
		},
		// Read one note by its note://{id} URI. The id lives in the URI's
		// hostname: note://note-abc123 -> hostname "note-abc123".
		async (uri) => {
			const id = uri.hostname;
			const note = parseNote(await env.NOTES.get(noteKey(id)));
			if (note === null) {
				return {
					contents: [
						{
							uri: uri.href,
							text: `No note found with ID "${id}".`,
							mimeType: "text/plain",
						},
					],
					isError: true,
				};
			}
			return {
				contents: [
					{
						uri: uri.href,
						text: note.content,
						mimeType: "text/plain",
					},
				],
			};
		},
	);

	// ---- Prompt: summarize_notes ----

	server.registerPrompt(
		"summarize_notes",
		{
			title: "Summarize my notes",
			description:
				"Summarize your saved notes. Optionally give a tag to summarize only notes with that tag.",
			argsSchema: z.object({
				tag: z.string().min(1).max(100).optional().describe("Only summarize notes with this tag"),
			}),
		},
		async ({ tag }) => {
			const messages = [
				{
					role: "user" as const,
					content: {
						type: "text" as const,
						text: tag
							? `Please summarize my notes tagged "${tag}". Use list_notes to find the matching notes, then get_note to read each one in full, and write a short summary.`
							: `Please summarize all my saved notes. Use list_notes to find them, then get_note to read each one in full, and write a short summary.`,
					},
				},
			];
			return { messages };
		},
	);

	return server;
}
