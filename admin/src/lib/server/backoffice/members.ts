import type { DB } from '../db/index.ts';
import { InputError, type Form } from './forms.ts';
import { MEMBER_FIELDS, type MemberInput } from './applications.ts';
import { BANKS, NOK_RELATIONSHIPS } from '@finglobe/shared/registration.ts';

export interface MemberRow extends MemberInput {
	id: number;
	member_no: string;
	status: 'active' | 'suspended' | 'exited';
	created_at: string;
}

export const getMember = (db: DB, id: number) => db.prepare('SELECT * FROM members WHERE id = ?').bind(id).first<MemberRow>();

export async function cashAccounts(db: DB) {
	const { results } = await db.prepare('SELECT code, name FROM accounts WHERE is_cash = 1 AND active = 1 ORDER BY code').all<{ code: string; name: string }>();
	return results;
}

export async function incomeAccounts(db: DB) {
	const { results } = await db.prepare("SELECT code, name FROM accounts WHERE type = 'income' AND active = 1 ORDER BY code").all<{ code: string; name: string }>();
	return results;
}

/** Reads and validates the member form (add / edit). */
export function readMemberForm(f: Form): MemberInput {
	const category = f.str('category');
	if (category !== 'Investor' && category !== 'Cooperator') throw new InputError('Choose Investor or Cooperator.');
	const email = f.str('email', 254).toLowerCase();
	if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('The email address doesn’t look right.');
	const accountNumber = f.str('account_number', 10);
	if (accountNumber && !/^\d{10}$/.test(accountNumber)) throw new InputError('Account number must be 10 digits.');
	const relationship = f.str('nok_relationship', 40);
	return {
		category,
		surname: f.required('surname', 'Surname', 100),
		first_name: f.required('first_name', 'First name', 100),
		other_names: f.str('other_names', 150),
		email,
		phone: f.required('phone', 'Phone / WhatsApp', 30),
		other_phone: f.str('other_phone', 100),
		address: f.str('address', 300),
		bank_name: f.str('bank_name', 60),
		account_number: accountNumber,
		account_name: f.str('account_name', 150),
		nok_name: f.str('nok_name', 150),
		nok_relationship: (NOK_RELATIONSHIPS as readonly string[]).includes(relationship) ? relationship : '',
		nok_phone: f.str('nok_phone', 100),
		nok_address: f.str('nok_address', 300),
		nok_email: f.str('nok_email', 254),
		monthly_savings: f.moneyOrZero('monthly_savings', 'Monthly savings'),
		joined_on: f.date('joined_on', 'Joining date'),
		notes: f.str('notes', 2000)
	};
}

export async function updateMember(db: DB, id: number, m: MemberInput) {
	await db
		.prepare(`UPDATE members SET ${MEMBER_FIELDS.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`)
		.bind(...MEMBER_FIELDS.map((k) => m[k]), id)
		.run();
}

export const memberFormOptions = { banks: BANKS, relationships: NOK_RELATIONSHIPS };
