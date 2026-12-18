/**
 * Worker entry point: SvelteKit's request handler plus an `email()` handler, so that Cloudflare
 * Email Routing can deliver mail for info@, success@ … to this Worker ("Send to a Worker").
 *
 * The SvelteKit adapter has no hook for email, so scripts/worker-entry.mjs copies this file next to
 * the generated index.js after `vite build` and makes it the Worker's `main`.
 *
 * Incoming mail is handed to the app as an internal request to /internal/mail-inbound. That path can't be
 * reached from the internet (fetch() below refuses it) and the request carries a key that only
 * exists inside this running Worker.
 */
import app from './index.js';

const INTERNAL = '/internal/';
/** Made on first use (Workers allow no random values at start-up). */
const key = () => (globalThis.__FINGLOBE_MAIL_KEY__ ??= crypto.randomUUID());

export default {
	...app,

	fetch(request, env, ctx) {
		if (new URL(request.url).pathname.startsWith(INTERNAL)) return new Response('Not found', { status: 404 });
		return app.fetch(request, env, ctx);
	},

	/** @param {import('@cloudflare/workers-types').ForwardableEmailMessage} message */
	async email(message, env, ctx) {
		const raw = await new Response(message.raw).arrayBuffer();
		const response = await app.fetch(
			new Request('https://admin.finglobecoop.com/internal/mail-inbound', {
				method: 'POST',
				body: raw,
				headers: {
					'content-type': 'message/rfc822',
					'x-mail-key': key(),
					'x-mail-from': message.from,
					'x-mail-to': message.to
				}
			}),
			env,
			ctx
		);
		/** @type {{ reject?: string, forward?: string[], error?: string }} */
		let result = {};
		try {
			result = await response.json();
		} catch {
			// not JSON: handled below
		}
		if (result.reject) {
			message.setReject(result.reject);
			return;
		}
		// Copies to personal inboxes (must be verified destination addresses in Email Routing).
		for (const to of result.forward ?? []) {
			if (!message.canBeForwarded) break;
			try {
				await message.forward(to);
			} catch (err) {
				console.error('[mail] could not forward a copy to', to, err);
			}
		}
		if (!response.ok) {
			// Throwing makes Email Routing report a temporary failure, so the sender's server retries.
			throw new Error(`[mail] inbound processing failed (${response.status}): ${result.error ?? ''}`);
		}
	}
};
