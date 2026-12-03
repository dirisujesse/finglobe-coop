import { renderSVG } from 'uqr';
import { getDb } from '#lib/server/db/index.ts';
import { InputError, action } from '#lib/server/backoffice/forms.ts';
import { requireRole } from '#lib/server/auth/guard.ts';
import { decrypt, encrypt } from '#lib/server/auth/crypto.ts';
import { newTotpSecret, totpUri, verifyTotp } from '#lib/server/auth/totp.ts';
import { checkSecondFactor, hashRecovery, newRecoveryCodes } from '#lib/server/auth/twofactor.ts';
import { getSettings } from '#lib/server/settings.ts';
import type { StaffRow } from '#lib/server/auth/login.ts';
import type { DB } from '#lib/server/db/index.ts';
import type { Actions, PageServerLoad } from './$types';

const me = (db: DB, id: number) => db.prepare('SELECT * FROM staff WHERE id = ?').bind(id).first<StaffRow>();

export const load: PageServerLoad = async ({ locals, url }) => {
	const s = requireRole(locals, 'viewer');
	const db = await getDb();
	const staff = (await me(db, s.staffId))!;
	let setup: { secret: string; qr: string } | null = null;
	if (staff.totp_secret && !staff.totp_enabled) {
		const secret = await decrypt(staff.totp_secret);
		setup = { secret: secret.match(/.{1,4}/g)!.join(' '), qr: renderSVG(totpUri(secret, staff.email), { border: 1 }) };
	}
	const { results: sessions } = await db
		.prepare('SELECT id, created_at, last_seen_at, ip, user_agent FROM sessions WHERE staff_id = ? AND mfa_ok = 1 AND expires_at > ? ORDER BY last_seen_at DESC')
		.bind(staff.id, Date.now())
		.all<{ id: string; created_at: number; last_seen_at: number; ip: string; user_agent: string }>();
	return {
		email: staff.email,
		name: staff.name,
		role: staff.role,
		totpEnabled: Boolean(staff.totp_enabled),
		recoveryLeft: JSON.parse(staff.recovery_codes ?? '[]').length as number,
		setup,
		required: (await getSettings(db)).require_2fa,
		forced: url.searchParams.has('required'),
		sessions: sessions.map((x) => ({ current: x.id === s.sessionId, since: new Date(x.created_at).toISOString(), seen: new Date(x.last_seen_at).toISOString(), ip: x.ip, device: x.user_agent.slice(0, 90) }))
	};
};

async function freshRecoveryCodes(db: DB, staffId: number) {
	const codes = newRecoveryCodes();
	const hashes = await Promise.all(codes.map((c) => hashRecovery(staffId, c)));
	await db.prepare('UPDATE staff SET recovery_codes = ? WHERE id = ?').bind(JSON.stringify(hashes), staffId).run();
	return codes;
}

export const actions: Actions = {
	name: (event) =>
		action(event, 'viewer', 'account.name', async ({ db, form, staff }) => {
			await db.prepare('UPDATE staff SET name = ? WHERE id = ?').bind(form.str('name', 100), staff.staffId).run();
		}),
	start: (event) =>
		action(event, 'viewer', 'account.2fa_start', async ({ db, staff }) => {
			const row = (await me(db, staff.staffId))!;
			if (row.totp_enabled) throw new InputError('Two-factor authentication is already on.');
			await db.prepare('UPDATE staff SET totp_secret = ? WHERE id = ?').bind(await encrypt(newTotpSecret()), staff.staffId).run();
		}),
	confirm: (event) =>
		action(event, 'viewer', 'account.2fa_enable', async ({ db, form, staff }) => {
			const row = (await me(db, staff.staffId))!;
			if (row.totp_enabled || !row.totp_secret) throw new InputError('Start the setup again.');
			const step = await verifyTotp(await decrypt(row.totp_secret), form.str('code', 10).replace(/\s/g, ''), null);
			if (step === null) throw new InputError('That code didn’t match. Check the time on your phone is set automatically, then try the current code.');
			await db.prepare('UPDATE staff SET totp_enabled = 1, totp_last_step = ? WHERE id = ?').bind(step, staff.staffId).run();
			return { recoveryCodes: await freshRecoveryCodes(db, staff.staffId) };
		}),
	cancel: (event) =>
		action(event, 'viewer', 'account.2fa_cancel', async ({ db, staff }) => {
			await db.prepare('UPDATE staff SET totp_secret = NULL WHERE id = ? AND totp_enabled = 0').bind(staff.staffId).run();
		}),
	regenerate: (event) =>
		action(event, 'viewer', 'account.recovery_regenerate', async ({ db, form, staff }) => {
			const row = (await me(db, staff.staffId))!;
			if (!(await checkSecondFactor(db, row, form.str('code', 12)))) throw new InputError('Enter a current authenticator code to confirm.');
			return { recoveryCodes: await freshRecoveryCodes(db, staff.staffId) };
		}),
	disable: (event) =>
		action(event, 'viewer', 'account.2fa_disable', async ({ db, form, staff }) => {
			if ((await getSettings(db)).require_2fa) throw new InputError('The cooperative requires two-factor authentication, so it can’t be turned off.');
			const row = (await me(db, staff.staffId))!;
			if (!(await checkSecondFactor(db, row, form.str('code', 12)))) throw new InputError('Enter a current authenticator code (or a recovery code) to confirm.');
			await db.prepare('UPDATE staff SET totp_enabled = 0, totp_secret = NULL, totp_last_step = NULL, recovery_codes = NULL WHERE id = ?').bind(staff.staffId).run();
		}),
	signout_others: (event) =>
		action(event, 'viewer', 'account.signout_others', async ({ db, staff }) => {
			await db.prepare('DELETE FROM sessions WHERE staff_id = ? AND id != ?').bind(staff.staffId, staff.sessionId).run();
		})
};
