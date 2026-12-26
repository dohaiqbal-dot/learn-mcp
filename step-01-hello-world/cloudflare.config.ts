import { defineConfig } from "cf/config";
import * as entrypoint from "./src/index.ts" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		// Every step deploys as its own Worker, so earlier steps stay live while graded.
		name: "learn-mcp-step-01",
		// Cloudflare reads this date in UTC: a local date ahead of UTC is rejected at deploy.
		compatibilityDate: "2026-12-26",
		entrypoint,
		// Logs only for now; traces and issue tracking are turned on in step 17
		// (observability), so this step keeps the free tier small.
		observability: {
			enabled: true,
			logs: { enabled: true },
		},
	},
});
