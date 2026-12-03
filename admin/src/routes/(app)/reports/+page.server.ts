import { getDb, today } from '#lib/server/db/index.ts';
import { accountTotals, normalBalance } from '#lib/server/books/reports.ts';
import { isDate } from '#lib/server/books/dates.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ url }) => {
	const db = await getDb();
	const to = isDate(url.searchParams.get('to')) ? url.searchParams.get('to')! : today();
	const from = isDate(url.searchParams.get('from')) ? url.searchParams.get('from')! : `${to.slice(0, 4)}-01-01`;
	const report = ['trial', 'income', 'balance'].includes(url.searchParams.get('report') ?? '') ? url.searchParams.get('report')! : 'trial';

	const asAt = (await accountTotals(db, { to })).filter((a) => a.debit || a.credit);
	const period = await accountTotals(db, { from, to });

	const trial = asAt.map((a) => {
		const net = a.debit - a.credit;
		return { ...a, dr: net > 0 ? net : 0, cr: net < 0 ? -net : 0 };
	});

	const pick = (rows: typeof period, type: string) =>
		rows.filter((a) => a.type === type && (a.debit || a.credit)).map((a) => ({ code: a.code, name: a.name, amount: normalBalance(a) }));
	const income = pick(period, 'income');
	const expenses = pick(period, 'expense');

	// Balance sheet: income and expense to date roll into equity as the accumulated surplus.
	const surplusToDate = asAt.filter((a) => a.type === 'income').reduce((s, a) => s + normalBalance(a), 0) - asAt.filter((a) => a.type === 'expense').reduce((s, a) => s + normalBalance(a), 0);
	const balance = {
		assets: pick(asAt, 'asset'),
		liabilities: pick(asAt, 'liability'),
		equity: [...pick(asAt, 'equity'), { code: '', name: 'Surplus / (deficit) to date', amount: surplusToDate }]
	};
	return { from, to, report, trial, income, expenses, balance };
};
