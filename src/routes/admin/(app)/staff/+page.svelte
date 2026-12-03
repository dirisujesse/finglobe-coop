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
		<div class="table-wrap">
			<table class="data">
				<thead><tr><th>Staff member</th><th>Role</th><th>2FA</th><th>Last sign-in</th><th></th></tr></thead>
				<tbody>
					{#each data.staff as s (s.id)}
						<tr class:struck={!s.active}>
							<td colspan="5" style="padding: 0">
								<form method="POST" action="?/update" use:enhance style="display: grid; grid-template-columns: minmax(200px, 2fr) 130px 90px 160px auto; gap: 10px; align-items: center; padding: 10px 12px">
									<input type="hidden" name="id" value={s.id} />
									<div><b>{s.email}</b><input name="name" value={s.name} placeholder="Name" style="height: 30px; margin-top: 4px" /></div>
									<select name="role">{#each ['admin', 'officer', 'viewer'] as r (r)}<option value={r} selected={s.role === r}>{r}</option>{/each}</select>
									<span class={s.totp_enabled ? 'badge green' : 'badge'}>{s.totp_enabled ? 'On' : 'Off'}</span>
									<span class="small muted">{fmtDateTime(s.last_login_at)}</span>
									<div style="display: flex; gap: 8px; align-items: center; justify-content: flex-end; flex-wrap: wrap">
										<label class="check small"><input type="checkbox" name="active" checked={Boolean(s.active)} /> Active</label>
										<button class="btn small">Save</button>
										{#if s.totp_enabled}<button class="btn small danger" formaction="?/reset2fa" title="Use when someone loses their phone and recovery codes">Reset 2FA</button>{/if}
									</div>
								</form>
							</td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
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
