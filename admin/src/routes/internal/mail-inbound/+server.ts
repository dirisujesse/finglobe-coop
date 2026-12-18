import { error, json } from '@sveltejs/kit';
import { getDb } from '#lib/server/db/index.ts';
import { safeEqual } from '#lib/server/auth/crypto.ts';
import { receive } from '#lib/server/mail/inbound.ts';
import type { RequestHandler } from './$types';

/**
 * Incoming mail, handed over by the Worker's email() handler (worker/mail-entry.js). Not reachable
 * from outside: the Worker refuses /internal/ paths, and the key exists only inside the running Worker.
 */
export const POST: RequestHandler = async ({ request }) => {
	const key = (globalThis as { __FINGLOBE_MAIL_KEY__?: string }).__FINGLOBE_MAIL_KEY__;
	if (!key || !safeEqual(request.headers.get('x-mail-key') ?? '', key)) error(404, 'Not found');
	const db = await getDb();
	const raw = await request.arrayBuffer();
	const envelope = { from: request.headers.get('x-mail-from') ?? '', to: request.headers.get('x-mail-to') ?? '' };
	try {
		const result = await receive(db, raw, envelope);
		console.info('[mail] received', JSON.stringify({ to: envelope.to, size: raw.byteLength, ...result }));
		return json(result);
	} catch (err) {
		console.error('[mail] could not store incoming mail for', envelope.to, err);
		return json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
	}
};
