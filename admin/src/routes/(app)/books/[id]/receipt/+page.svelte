<script lang="ts">
	import { enhance } from '$app/forms';
	import { ENTRY_LABELS, fmtDate, naira } from '#lib/backoffice.ts';
	import { SITE } from '@finglobe/shared/site.ts';
	import Logo from '@finglobe/shared/components/Logo.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const r = $derived(data.receipt);
	const received = $derived(r.kind === 'receipt');
	let sending = $state(false);
</script>

<svelte:head><title>{r.title} #{r.voucher} | FinGlobe back office</title></svelte:head>

<div class="stack">
	<div class="page-head no-print">
		<div>
			<div class="crumbs"><a href="/books">Books</a> / <a href="/books/{r.voucher}">Voucher #{r.voucher}</a></div>
			<h1>{r.title}</h1>
		</div>
		<div class="actions">
			<button class="btn" onclick={() => print()}>Print / save PDF</button>
			{#if data.canEmail && r.member.email}
				<form
					method="POST"
					action="?/email"
					use:enhance={() => {
						sending = true;
						return async ({ update }) => {
							await update();
							sending = false;
						};
					}}
				>
					<button class="btn primary" disabled={sending}>{sending ? 'Sending…' : `Email to ${r.member.email}`}</button>
				</form>
			{/if}
		</div>
	</div>
	{#if form?.message}<div class="alert no-print" role="alert">{form.message}</div>{/if}
	{#if form && 'emailedTo' in form}<div class="alert ok no-print" role="status">{r.title} emailed to {form.emailedTo}.</div>{/if}
	{#if !r.member.email}<p class="muted small no-print">{r.member.name} has no email address on file, so this can only be printed.</p>{/if}

	<article class="card receipt">
		<header>
			<div class="org">
				<Logo size={30} />
				<div class="muted small">
					{SITE.legalName} · Reg. No. {SITE.registrationNumber}<br />
					{SITE.address.streetAddress}, {SITE.address.addressLocality}, {SITE.address.addressRegion} · {SITE.email}
				</div>
			</div>
			<div class="doc">
				<b>{r.title.toUpperCase()}</b>
				<span class="mono">No. {String(r.voucher).padStart(6, '0')}</span>
				<span>{fmtDate(r.date)}</span>
			</div>
		</header>
		{#if r.reversed}<p class="void">VOID: this voucher was reversed</p>{/if}

		<dl class="kv">
			<dt>{received ? 'Received from' : 'Paid to'}</dt><dd><b>{r.member.name}</b> <span class="mono muted">{r.member.member_no}</span></dd>
			<dt>Transaction</dt><dd>{ENTRY_LABELS[r.type] ?? r.type}{r.memo ? ` · ${r.memo}` : ''}</dd>
			<dt>{received ? 'Paid into' : 'Paid from'}</dt><dd>{r.via}</dd>
			{#if r.reference}<dt>Reference</dt><dd>{r.reference}</dd>{/if}
		</dl>

		<table class="data">
			<thead><tr><th>Being</th><th class="num">Amount</th></tr></thead>
			<tbody>{#each r.items as i, n (n)}<tr><td>{i.label}</td><td class="num">{naira(i.amount)}</td></tr>{/each}</tbody>
			<tfoot><tr><td>Total {received ? 'received' : 'paid'}</td><td class="num">{naira(r.amount)}</td></tr></tfoot>
		</table>
		<p class="words"><span class="muted small">Amount in words</span><br />{r.words}</p>

		<footer>
			<div class="sign"><span></span>For FinGlobe Cooperative</div>
			<p class="muted small">Computer-generated {received ? 'receipt' : 'payment advice'}. Please keep it for your records and report any discrepancy to {SITE.email}.</p>
		</footer>
	</article>
</div>

<style>
	.actions {
		display: flex;
		gap: 8px;
		flex-wrap: wrap;
	}
	.receipt {
		max-width: 760px;
		display: flex;
		flex-direction: column;
		gap: 18px;
		padding: 28px;
	}
	header {
		display: flex;
		justify-content: space-between;
		gap: 20px;
		flex-wrap: wrap;
		padding-bottom: 16px;
		border-bottom: 3px solid var(--red);
	}
	.org {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}
	.doc {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		gap: 2px;
		color: var(--navy);
	}
	.doc b {
		letter-spacing: 0.12em;
		font-size: 15px;
	}
	.void {
		color: var(--red);
		font-weight: 700;
		letter-spacing: 0.08em;
		border: 2px solid var(--red);
		padding: 6px 10px;
		align-self: flex-start;
	}
	.words {
		margin: 0;
		font-weight: 600;
		color: var(--navy);
	}
	footer {
		display: flex;
		flex-direction: column;
		gap: 14px;
		margin-top: 18px;
	}
	.sign {
		align-self: flex-end;
		display: flex;
		flex-direction: column;
		gap: 6px;
		font-size: 13px;
		color: var(--muted);
		width: 220px;
	}
	.sign span {
		border-bottom: 1px solid var(--ink, #0e1b3d);
		height: 40px;
	}
	@media print {
		.receipt {
			border: 0;
			box-shadow: none;
			padding: 0;
		}
	}
</style>
