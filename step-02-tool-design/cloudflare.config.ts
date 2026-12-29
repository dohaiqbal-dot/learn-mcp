import { defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		// Every step deploys as its own Worker, so earlier steps stay live while graded.
		name: "learn-mcp-step-02",
		// Cloudflare reads this date in UTC: a local date ahead of UTC is rejected at deploy.
		compatibilityDate: "2026-12-29",
		entrypoint,
		// Notes are stored in Workers KV so every copy of the Worker can read them.
		// Namespace created with `cf kv namespaces create --title learn-mcp-step-02-notes`.
		env: {
			NOTES: { type: "kv", id: "c22951e6340f4df2aa6fba851b6ae88d" },
		},
		// Logs only for now; traces and issue tracking are turned on in step 17
		// (observability), so this step keeps the free tier small.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
