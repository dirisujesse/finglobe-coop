/**
 * Access to Cloudflare bindings (wrangler.jsonc). With this adapter they come from the
 * `cloudflare:workers` module rather than `event.platform`.
 */
import { env, waitUntil } from 'cloudflare:workers';
import type { D1Database, SendEmail } from '@cloudflare/workers-types/index.ts';

export interface Bindings {
	DB?: D1Database;
	EMAIL?: SendEmail;
	NOTIFY_EMAIL?: string;
}

export const bindings = () => env as unknown as Bindings;

/** Keeps work going after the response is sent (no-op wrapper outside Workers). */
export function background(task: Promise<unknown>) {
	try {
		waitUntil(task);
	} catch {
		// Not running inside a request (or in dev): the promise still runs.
	}
}
