/** Display helpers shared by back-office pages (browser-safe). */
export { naira, nairaPlain, percent } from '@finglobe/shared/money.ts';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** '2026-12-03' or an ISO timestamp → '3 Dec 2026'. */
export function fmtDate(d: string | null | undefined) {
	if (!d) return '—';
	const [y, m, day] = d.slice(0, 10).split('-').map(Number);
	return `${day} ${MONTHS[m - 1]} ${y}`;
}

const LONG_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** '2026-12-03' or '2026-12' → 'December 2026'. */
export const monthName = (date: string) => `${LONG_MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;

/** ISO timestamp → '3 Dec 2026, 14:05' in Nigerian time. */
export function fmtDateTime(iso: string | null | undefined) {
	if (!iso) return '—';
	const d = new Date(new Date(iso).getTime() + 60 * 60 * 1000);
	return `${fmtDate(d.toISOString())}, ${d.toISOString().slice(11, 16)}`;
}

const COLORS: Record<string, string> = {
	active: 'green',
	approved: 'green',
	repaid: 'blue',
	liquidated: 'blue',
	rolled_over: 'blue',
	pending: 'amber',
	suspended: 'amber',
	rejected: 'red',
	cancelled: 'red',
	exited: '',
	admin: 'blue',
	officer: 'green',
	viewer: ''
};
export const badge = (status: string) => `badge ${COLORS[status] ?? ''}`;
export const label = (s: string) => s.replace(/_/g, ' ');

export const fullName = (m: { first_name: string; other_names?: string; surname: string }) =>
	[m.first_name, m.other_names, m.surname].filter(Boolean).join(' ');

/** Human names for journal entry types. */
export const ENTRY_LABELS: Record<string, string> = {
	savings_deposit: 'Savings deposit',
	savings_withdrawal: 'Savings withdrawal',
	share_purchase: 'Share purchase',
	share_redemption: 'Share redemption',
	fee: 'Fee received',
	investment_open: 'Investment placed',
	investment_liquidation: 'Investment liquidated',
	investment_rollover: 'Investment rolled over',
	loan_disbursement: 'Loan disbursed',
	loan_repayment: 'Loan repayment',
	income: 'Other income',
	expense: 'Expense',
	journal: 'Journal entry',
	reversal: 'Reversal',
	opening_balance: 'Opening balance',
	dividend: 'Dividend'
};
