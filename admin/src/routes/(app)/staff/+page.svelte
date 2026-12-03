<script lang="ts">
	import { enhance } from '$app/forms';
	import { badge, fmtDateTime } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<svelte:head><title>Staff | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head"><div><h1>Staff</h1><p class="muted small">Staff sign in with a one-time code sent to their @{data.domain} address.</p></div></div>
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	<section class="card flush">
		<ul class="people">
			{#each data.staff as s (s.id)}
				<li class:inactive={!s.active}>
					<form method="POST" action="?/update" use:enhance={() => async ({ update }) => update({ reset: false })}>
						<input type="hidden" name="id" value={s.id} />
						<span class="avatar" aria-hidden="true">{s.name ? s.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('') : s.email[0].toUpperCase()}</span>
						<div class="who">
							<div class="email">{s.email}{#if s.id === data.me}<span class="badge blue">You</span>{/if}{#if !s.active}<span class="badge">Deactivated</span>{/if}</div>
							<input name="name" value={s.name} placeholder="Name" aria-label="Name for {s.email}" />
						</div>
						<label class="field role"><span class="sr-only">Role</span>
							<select name="role" aria-label="Role for {s.email}">{#each ['admin', 'officer', 'viewer'] as r (r)}<option value={r} selected={s.role === r}>{r[0].toUpperCase() + r.slice(1)}</option>{/each}</select>
						</label>
						<div class="meta small">
							<span class={s.totp_enabled ? 'badge green' : 'badge'}>2FA {s.totp_enabled ? 'on' : 'off'}</span>
							<span class="muted">{s.last_login_at ? `Signed in ${fmtDateTime(s.last_login_at)}` : 'Never signed in'}</span>
						</div>
						<div class="row-actions">
							{#if s.id !== data.me}<label class="check small"><input type="checkbox" name="active" checked={Boolean(s.active)} /> Active</label>{:else}<input type="hidden" name="active" value="on" />{/if}
							<button class="btn small">Save</button>
							{#if s.totp_enabled && s.id !== data.me}<button class="btn small danger" formaction="?/reset2fa" title="Use when someone loses their phone and recovery codes">Reset 2FA</button>{/if}
						</div>
					</form>
				</li>
			{/each}
		</ul>
	</section>

	<div class="cols">
		<section class="card">
			<h2>Add a staff member</h2>
			<form method="POST" action="?/add" class="form" use:enhance>
				<div class="form-grid">
					<label class="field"><span>Email</span><input name="email" type="email" required placeholder={`name@${data.domain}`} /></label>
					<label class="field"><span>Name</span><input name="name" maxlength="100" /></label>
					<label class="field"><span>Role</span><select name="role"><option value="officer">Officer</option><option value="viewer">Viewer</option><option value="admin">Admin</option></select></label>
				</div>
				<div><button class="btn primary">Add staff member</button></div>
			</form>
		</section>
		<section class="card">
			<h2>Roles</h2>
			<dl class="kv">
				<dt><span class={badge('viewer')}>viewer</span></dt><dd style="font-weight: 400">Sees everything; changes nothing. For auditors and committee members.</dd>
				<dt><span class={badge('officer')}>officer</span></dt><dd style="font-weight: 400">Reviews applications, manages members and records transactions.</dd>
				<dt><span class={badge('admin')}>admin</span></dt><dd style="font-weight: 400">Everything, plus reversals, manual journals, staff, accounts and settings.</dd>
			</dl>
		</section>
	</div>
</div>

<style>
	.people {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.people li {
		border-bottom: 1px solid var(--line-soft);
	}
	.people li:last-child {
		border-bottom: 0;
	}
	.people li.inactive {
		opacity: 0.6;
	}
	.people form {
		display: grid;
		grid-template-columns: 40px minmax(220px, 2fr) 140px minmax(170px, 1fr) auto;
		gap: 12px 16px;
		align-items: center;
		padding: 14px 20px;
	}
	@media (max-width: 1000px) {
		.people form {
			grid-template-columns: 40px 1fr;
		}
		.people form > :nth-child(n + 4) {
			grid-column: 2;
		}
	}
	.avatar {
		width: 36px;
		height: 36px;
		border-radius: 50%;
		background: #e8eefb;
		color: var(--blue);
		display: grid;
		place-items: center;
		font: 700 12.5px var(--sans);
	}
	.who {
		display: flex;
		flex-direction: column;
		gap: 6px;
		min-width: 0;
	}
	.email {
		font-weight: 600;
		display: flex;
		gap: 8px;
		align-items: center;
		flex-wrap: wrap;
		overflow-wrap: anywhere;
	}
	.who input {
		height: 32px !important;
	}
	.meta {
		display: flex;
		flex-direction: column;
		gap: 4px;
		align-items: flex-start;
	}
	.row-actions {
		display: flex;
		gap: 8px;
		align-items: center;
		justify-content: flex-end;
		flex-wrap: wrap;
	}
</style>
