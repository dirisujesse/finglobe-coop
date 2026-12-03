import { fail } from '@sveltejs/kit';
import { errorMessage, validateAll } from '#lib/registration.ts';
import { FirebaseConfigError } from '#lib/server/firebase.ts';
import {
	amountsInRange,
	checkPhoto,
	parseForm,
	saveRegistration
} from '#lib/server/registrations.ts';
import { applicationAlert, applicationReceipt, sendMail } from '#lib/server/email.ts';
import { getDb } from '#lib/server/db/index.ts';
import { background, bindings } from '#lib/server/cf.ts';
import { recordApplication } from '#lib/server/backoffice/applications.ts';
import type { Actions } from './$types';

export const actions: Actions = {
	/**
	 * Receives the completed application from the multi-step form.
	 * Body (multipart): `payload` = form JSON, optional `photo` file, `website` = honeypot.
	 */
	submit: async ({ request }) => {
		const data = await request.formData();

		// Bots fill every field; people never see this one. Pretend it worked.
		if (String(data.get('website') ?? '').trim()) {
			return { ref: 'FG-RECEIVED' };
		}

		let raw: unknown;
		try {
			raw = JSON.parse(String(data.get('payload') ?? ''));
		} catch {
			return fail(400, { message: 'We could not read your application. Please try again.' });
		}

		const form = parseForm(raw);
		if (!form) {
			return fail(400, { message: 'We could not read your application. Please try again.' });
		}

		const invalid = validateAll(form);
		if (invalid) {
			return fail(400, {
				step: invalid.step,
				errors: invalid.errors,
				message: errorMessage(invalid.errors)
			});
		}
		if (!amountsInRange(form)) {
			return fail(400, { step: 3, message: 'One of the amounts is too large. Please check your plan.' });
		}

		const photoEntry = data.get('photo');
		const photo = photoEntry instanceof File && photoEntry.size > 0 ? photoEntry : null;
		const photoProblem = photo && checkPhoto(photo);
		if (photoProblem) {
			return fail(400, { step: 5, message: photoProblem });
		}

		try {
			const saved = await saveRegistration(form, photo);
			const { ref } = saved;

			// Follow-up work runs after the response is sent; each step is independent and
			// failures are logged, never shown to the applicant (their application is safe).
			const followUp = async () => {
				const tasks: [string, Promise<unknown>][] = [
					['back office copy', getDb().then((db) => recordApplication(db, saved.document, saved.photoPath))],
					['owner alert', sendMail({ ...applicationAlert(form, ref, Boolean(saved.photoPath)), to: bindings().NOTIFY_EMAIL || 'info@finglobecoop.com' })],
					['applicant receipt', sendMail(applicationReceipt(form, ref))]
				];
				const results = await Promise.allSettled(tasks.map(([, t]) => t));
				results.forEach((r, i) => {
					if (r.status === 'rejected') console.error(`[register] ${ref}: ${tasks[i][0]} failed:`, r.reason instanceof Error ? r.reason.message : r.reason);
				});
			};
			background(followUp());

			return { ref };
		} catch (err) {
			// The message includes Google's response and a hint; see Workers → Logs in the Cloudflare dashboard.
			console.error('[register] failed to save application:', err instanceof Error ? err.message : err);
			const message =
				err instanceof FirebaseConfigError
					? 'Online applications are not available right now. Please contact us on WhatsApp 0703 057 9640.'
					: 'Something went wrong while sending your application. Please try again in a moment.';
			return fail(500, { message });
		}
	}
};
