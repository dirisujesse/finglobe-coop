<script lang="ts">
	import { enhance } from '$app/forms';
	import { badge, fmtDateTime } from '#lib/backoffice.ts';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const codes = $derived(form && 'recoveryCodes' in form ? (form.recoveryCodes as string[]) : null);
	const keep = () => async ({ update }: { update: (o?: { reset?: boolean }) => Promise<void> }) => update({ reset: true });
</script>

<svelte:head><title>My account | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head"><div><h1>My account</h1><p class="muted">{data.email} · <span class={badge(data.role)}>{data.role}</span></p></div></div>
	{#if data.forced && !data.totpEnabled}<div class="alert info">The cooperative requires two-factor authentication. Set it up below to continue using the back office.</div>{/if}
	{#if form?.message}<div class="alert" role="alert">{form.message}</div>{/if}

	{#if codes}
		<section class="card" style="border-color: var(--blue)">
			<h2>Save your recovery codes</h2>
			<p class="small">Each code signs you in once if you lose your phone. Store them somewhere safe (a password manager or printed). <b>They won’t be shown again.</b></p>
			<ul class="mono" style="columns: 2; font-size: 16px; line-height: 1.9; margin: 0; padding-left: 20px">
				{#each codes as c (c)}<li>{c}</li>{/each}
			</ul>
			<div><button class="btn" onclick={() => navigator.clipboard?.writeText(codes.join('\n'))}>Copy codes</button></div>
		</section>
	{/if}

	<div class="cols">
		<section class="card">
			<h2>Two-factor authentication</h2>
			{#if data.totpEnabled}
				<p><span class="badge green">On</span> Signing in needs your email code and a code from your authenticator app.</p>
				<p class="muted small">{data.recoveryLeft} recovery code{data.recoveryLeft === 1 ? '' : 's'} left.</p>
				<form method="POST" action="?/regenerate" class="form" use:enhance={keep}>
					<label class="field"><span>Current authenticator code</span><input name="code" autocomplete="one-time-code" maxlength="12" required class="mono" /></label>
					<div style="display: flex; gap: 8px; flex-wrap: wrap">
						<button class="btn">New recovery codes</button>
						{#if !data.required}<button class="btn danger" formaction="?/disable">Turn off 2FA</button>{/if}
					</div>
				</form>
			{:else if data.setup}
				<ol class="small" style="margin: 0; padding-left: 18px; line-height: 1.7">
					<li>Open an authenticator app (Google Authenticator, Microsoft Authenticator, 1Password…).</li>
					<li>Scan this code, or enter the key by hand.</li>
					<li>Type the 6-digit code it shows.</li>
				</ol>
				<div style="display: flex; gap: 16px; align-items: center; flex-wrap: wrap">
					<div style="width: 168px; height: 168px; background: #fff; border: 1px solid var(--line); border-radius: var(--radius-sm); padding: 6px">{@html data.setup.qr}</div>
					<div class="small"><div class="muted">Setup key</div><div class="mono" style="font-size: 14px; word-break: break-all">{data.setup.secret}</div></div>
				</div>
				<form method="POST" action="?/confirm" class="form" use:enhance={keep}>
					<label class="field"><span>Code from the app</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required class="mono" style="font-size: 18px; letter-spacing: 0.2em" /></label>
					<div style="display: flex; gap: 8px"><button class="btn primary">Turn on 2FA</button><button class="btn" formaction="?/cancel" formnovalidate>Cancel</button></div>
				</form>
			{:else}
				<p><span class="badge">Off</span> Add a second step to signing in: a code from an app on your phone. Strongly recommended for anyone handling money.</p>
				<form method="POST" action="?/start" use:enhance><button class="btn primary">Set up two-factor authentication</button></form>
			{/if}
		</section>

		<section class="card">
			<h2>Profile</h2>
			<form method="POST" action="?/name" class="form" use:enhance={() => async ({ update }) => update({ reset: false })}>
				<label class="field"><span>Your name</span><input name="name" value={data.name} maxlength="100" /></label>
				<div><button class="btn">Save</button></div>
			</form>
		</section>

		<section class="card">
			<div class="card-head"><h2>Signed-in devices</h2>
				{#if data.sessions.length > 1}<form method="POST" action="?/signout_others" use:enhance><button class="btn small">Sign out others</button></form>{/if}
			</div>
			<ul style="margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 10px">
				{#each data.sessions as s (s.since + s.ip)}
					<li class="small"><b>{s.current ? 'This device' : s.ip || 'Unknown'}</b> · active {fmtDateTime(s.seen)}<div class="muted">{s.device}</div></li>
				{/each}
			</ul>
		</section>
	</div>
</div>
