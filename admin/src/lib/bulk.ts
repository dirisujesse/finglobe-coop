/** Calls a page's form action from code (used to send emails in small batches with a progress bar). */
import { deserialize } from '$app/forms';

export async function postAction(action: string, fields: Record<string, string | string[]>) {
	const body = new FormData();
	for (const [k, v] of Object.entries(fields)) for (const x of [v].flat()) body.append(k, x);
	const res = await fetch(action, { method: 'POST', body, headers: { 'x-sveltekit-action': 'true' } });
	return deserialize(await res.text());
}

/** Runs `send` over `items` in chunks, reporting progress. Returns the failures. */
export async function inChunks<T>(items: T[], size: number, send: (chunk: T[]) => Promise<{ failed: string[] }>, progress: (done: number) => void) {
	const failed: string[] = [];
	for (let i = 0; i < items.length; i += size) {
		const chunk = items.slice(i, i + size);
		try {
			failed.push(...(await send(chunk)).failed);
		} catch {
			failed.push(`${chunk.length} could not be sent (connection problem).`);
		}
		progress(Math.min(items.length, i + size));
	}
	return failed;
}
