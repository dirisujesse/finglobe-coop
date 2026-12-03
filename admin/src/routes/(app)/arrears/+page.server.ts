import { getDb, today } from '#lib/server/db/index.ts';
import { can, requireRole } from '#lib/server/auth/guard.ts';
import { action } from '#lib/server/backoffice/forms.ts';
import { savingsArrears, sendReminder } from '#lib/server/backoffice/arrears.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ locals }) => {
	requireRole(locals, 'viewer');
	const d = today();
	const { rows, start } = await savingsArrears(await getDb(), d);
	return { rows, start, today: d, canRemind: can(locals.staff, 'officer'), canSettings: can(locals.staff, 'admin') };
};

export const actions: Actions = {
	/** Emails reminders to up to 10 members (the page calls this repeatedly). */
	remind: (event) =>
		action(event, 'officer', 'savings.reminders', async ({ db, form }) => {
			const d = today();
			const ids = form.all('member').map(Number).filter(Number.isInteger).slice(0, 10);
			const failed: string[] = [];
			let sent = 0;
			for (const id of ids) {
				try {
					await sendReminder(db, id, d);
					sent++;
				} catch (err) {
					const why = err instanceof Error ? err.message : '';
					if (why !== 'Up to date' && why !== 'Not tracked') console.error('[reminder] failed', id, err);
					failed.push(`Member #${id}: ${why === 'No email address on file' ? 'no email address' : why === 'Up to date' ? 'now up to date' : 'could not be sent'}`);
				}
			}
			return { sent, failed };
		}, (r) => `${r.sent} savings reminders`)
};
