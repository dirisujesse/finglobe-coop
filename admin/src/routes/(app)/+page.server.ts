import { syncApplications } from '#lib/server/backoffice/applications.ts';
import { getDb, today } from '#lib/server/db/index.ts';
import { dashboard } from '#lib/server/books/reports.ts';
import { getSettings } from '#lib/server/settings.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const db = await getDb();
	await syncApplications(db);
	const d = today();
	const { results: recent } = await db
		.prepare(
			`SELECT a.ref, a.created_at, a.category, a.full_name, a.status FROM applications a ORDER BY a.created_at DESC LIMIT 5`
		)
		.all<{ ref: string; created_at: string; category: string; full_name: string; status: string }>();
	const settings = await getSettings(db);
	return { today: d, stats: await dashboard(db, d), recent, chargeBp: settings.early_liquidation_charge_bp };
};
