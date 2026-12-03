<script lang="ts">
	import { page } from '$app/state';
	import Logo from '#lib/components/Logo.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	type Role = 'viewer' | 'officer' | 'admin';
	const rank: Record<Role, number> = { viewer: 0, officer: 1, admin: 2 };
	const nav: { href: string; label: string; role: Role; badge?: () => number }[] = [
		{ href: '/admin', label: 'Dashboard', role: 'viewer' },
		{ href: '/admin/applications', label: 'Applications', role: 'viewer', badge: () => data.pending },
		{ href: '/admin/members', label: 'Members', role: 'viewer' },
		{ href: '/admin/loans', label: 'Loans', role: 'viewer' },
		{ href: '/admin/investments', label: 'Investments', role: 'viewer' },
		{ href: '/admin/books', label: 'Books', role: 'viewer' },
		{ href: '/admin/reports', label: 'Reports', role: 'viewer' },
		{ href: '/admin/accounts', label: 'Chart of accounts', role: 'viewer' },
		{ href: '/admin/staff', label: 'Staff', role: 'admin' },
		{ href: '/admin/audit', label: 'Audit log', role: 'admin' },
		{ href: '/admin/settings', label: 'Settings', role: 'admin' }
	];
	const items = $derived(nav.filter((n) => rank[data.staff.role as Role] >= rank[n.role]));
	const active = (href: string) =>
		href === '/admin' ? page.url.pathname === '/admin' : page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	let menuOpen = $state(false);
	$effect(() => {
		page.url.pathname;
		menuOpen = false;
	});
</script>

<div class="shell">
	<aside class="side no-print" class:open={menuOpen}>
		<div class="side-top">
			<a href="/admin" class="brand"><Logo size={28} /></a>
			<button class="menu-btn" aria-expanded={menuOpen} aria-controls="bo-nav" onclick={() => (menuOpen = !menuOpen)}>Menu</button>
		</div>
		<nav id="bo-nav" aria-label="Back office">
			{#each items as item (item.href)}
				<a href={item.href} class:on={active(item.href)} aria-current={active(item.href) ? 'page' : undefined}>
					<span>{item.label}</span>
					{#if item.badge && item.badge()}<span class="count">{item.badge()}</span>{/if}
				</a>
			{/each}
		</nav>
		<div class="me">
			<a href="/admin/account" class:on={active('/admin/account')}>
				<span class="who">{data.staff.name || data.staff.email}</span>
				<span class="role">{data.staff.role}{data.staff.totpEnabled ? ' · 2FA on' : ''}</span>
			</a>
			<form method="POST" action="/admin/logout"><button class="linkish">Sign out</button></form>
		</div>
	</aside>
	<main class="content">
		{@render children()}
	</main>
</div>

<style>
	.shell {
		min-height: 100vh;
		display: grid;
		grid-template-columns: 236px minmax(0, 1fr);
		background: var(--bo-bg);
	}
	.side {
		background: var(--navy);
		color: #fff;
		display: flex;
		flex-direction: column;
		position: sticky;
		top: 0;
		height: 100vh;
		padding: 18px 12px;
		gap: 18px;
	}
	.side-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 8px;
	}
	.brand {
		background: #fff;
		border-radius: var(--radius-md);
		padding: 6px 10px;
	}
	.menu-btn {
		display: none;
	}
	nav {
		display: flex;
		flex-direction: column;
		gap: 2px;
		overflow-y: auto;
		flex: 1;
	}
	nav a,
	.me a {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 9px 12px;
		border-radius: var(--radius-sm);
		color: #c9d1e6;
		font-weight: 500;
	}
	nav a:hover,
	.me a:hover {
		background: rgba(255, 255, 255, 0.07);
		color: #fff;
	}
	nav a.on,
	.me a.on {
		background: rgba(255, 255, 255, 0.12);
		color: #fff;
		box-shadow: inset 3px 0 0 var(--red);
	}
	.count {
		background: var(--red);
		color: #fff;
		font-size: 11.5px;
		font-weight: 700;
		padding: 1px 7px;
		border-radius: var(--radius-xs);
	}
	.me {
		border-top: 1px solid rgba(255, 255, 255, 0.12);
		padding-top: 12px;
		display: flex;
		flex-direction: column;
		gap: 6px;
	}
	.me a {
		flex-direction: column;
		align-items: flex-start;
		gap: 2px;
	}
	.who {
		font-size: 13.5px;
		color: #fff;
		overflow-wrap: anywhere;
	}
	.role {
		font-size: 12px;
		color: #9aa6c6;
		text-transform: capitalize;
	}
	.me form {
		padding: 0 12px;
	}
	.me :global(.linkish) {
		color: #ff8a8f;
		font-size: 13.5px;
	}
	.content {
		padding: 28px clamp(16px, 3vw, 36px) 60px;
		min-width: 0;
		max-width: 1280px;
	}
	@media (max-width: 900px) {
		.shell {
			grid-template-columns: 1fr;
		}
		.side {
			position: sticky;
			height: auto;
			z-index: 20;
			padding: 10px 12px;
			gap: 0;
		}
		.menu-btn {
			display: inline-flex;
			background: transparent;
			color: #fff;
			border: 1px solid rgba(255, 255, 255, 0.3);
			border-radius: var(--radius-sm);
			padding: 6px 12px;
			font: 600 14px var(--sans);
			cursor: pointer;
		}
		nav,
		.me {
			display: none;
		}
		.side.open nav,
		.side.open .me {
			display: flex;
			margin-top: 12px;
		}
		.content {
			padding-top: 20px;
		}
	}
	@media print {
		.shell {
			display: block;
			background: #fff;
		}
	}
</style>
