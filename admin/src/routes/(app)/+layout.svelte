<script lang="ts">
	import { page } from '$app/state';
	import Logo from '@finglobe/shared/components/Logo.svelte';
	import Icon, { type IconName } from '#lib/components/Icon.svelte';
	import Search from './Search.svelte';
	import type { LayoutProps } from './$types';

	let { data, children }: LayoutProps = $props();

	type Role = 'viewer' | 'officer' | 'admin';
	const rank: Record<Role, number> = { viewer: 0, officer: 1, admin: 2 };
	interface Item {
		href: string;
		label: string;
		icon: IconName;
		role: Role;
		badge?: () => number;
	}
	const groups: { title: string; items: Item[] }[] = [
		{
			title: '',
			items: [
				{ href: '/', label: 'Dashboard', icon: 'dashboard', role: 'viewer' },
				{ href: '/mail', label: 'Mail', icon: 'mail', role: 'viewer', badge: () => data.mail }
			]
		},
		{
			title: 'Members',
			items: [
				{ href: '/applications', label: 'Applications', icon: 'inbox', role: 'viewer', badge: () => data.pending },
				{ href: '/members', label: 'Members', icon: 'users', role: 'viewer' },
				{ href: '/statements', label: 'Statements', icon: 'receipt', role: 'officer' }
			]
		},
		{
			title: 'Money',
			items: [
				{ href: '/contributions', label: 'Monthly contributions', icon: 'coins', role: 'officer' },
				{ href: '/arrears', label: 'Savings arrears', icon: 'alert', role: 'viewer' },
				{ href: '/loan-requests', label: 'Loan requests', icon: 'request', role: 'viewer', badge: () => data.loanRequests },
				{ href: '/loans', label: 'Loans', icon: 'loan', role: 'viewer' },
				{ href: '/investments', label: 'Investments', icon: 'growth', role: 'viewer' },
				{ href: '/dividends', label: 'Dividends', icon: 'gift', role: 'admin' },
				{ href: '/books', label: 'Books', icon: 'book', role: 'viewer' },
				{ href: '/reports', label: 'Reports', icon: 'chart', role: 'viewer' },
				{ href: '/accounts', label: 'Chart of accounts', icon: 'list', role: 'viewer' }
			]
		},
		{
			title: 'Administration',
			items: [
				{ href: '/import', label: 'Import data', icon: 'upload', role: 'admin' },
				{ href: '/staff', label: 'Staff', icon: 'shield', role: 'admin' },
				{ href: '/audit', label: 'Audit log', icon: 'clock', role: 'admin' },
				{ href: '/settings', label: 'Settings', icon: 'settings', role: 'admin' }
			]
		}
	];
	const myRank = $derived(rank[data.staff.role as Role]);
	const visible = $derived(
		groups.map((g) => ({ ...g, items: g.items.filter((i) => myRank >= rank[i.role]) })).filter((g) => g.items.length)
	);
	const active = (href: string) =>
		href === '/' ? page.url.pathname === '/' : page.url.pathname === href || page.url.pathname.startsWith(href + '/');
	let menuOpen = $state(false);
	$effect(() => {
		page.url.pathname;
		menuOpen = false;
	});
	/** Initials from the name, or the first letter of the email when no name is set. */
	const initials = $derived(
		data.staff.name
			? data.staff.name
					.split(/\s+/)
					.filter(Boolean)
					.slice(0, 2)
					.map((w) => w[0].toUpperCase())
					.join('')
			: data.staff.email[0].toUpperCase()
	);
</script>

<div class="shell">
	<aside class="side no-print" class:open={menuOpen}>
		<div class="side-top">
			<a href="/" class="brand" aria-label="Dashboard"><Logo size={28} /></a>
			<button class="menu-btn" aria-expanded={menuOpen} aria-controls="bo-nav" onclick={() => (menuOpen = !menuOpen)}>Menu</button>
		</div>
		<nav id="bo-nav" aria-label="Back office">
			{#each visible as group (group.title)}
				<div class="group">
					{#if group.title}<span class="group-title">{group.title}</span>{/if}
					{#each group.items as item (item.href)}
						<a href={item.href} class:on={active(item.href)} aria-current={active(item.href) ? 'page' : undefined}>
							<Icon name={item.icon} />
							<span class="label">{item.label}</span>
							{#if item.badge && item.badge()}<span class="count" aria-label="{item.badge()} waiting">{item.badge()}</span>{/if}
						</a>
					{/each}
				</div>
			{/each}
		</nav>
	</aside>

	<div class="main">
		<header class="topbar no-print">
			<Search />
			<div class="me">
				<a href="/account" class="me-link" class:on={active('/account')} title="My account">
					<span class="avatar" aria-hidden="true">{initials}</span>
					<span class="who">
						<span class="name">{data.staff.name || data.staff.email}</span>
						<span class="role">{data.staff.role}{data.staff.totpEnabled ? ' · 2FA on' : ''}</span>
					</span>
				</a>
				<form method="POST" action="/logout"><button class="btn small">Sign out</button></form>
			</div>
		</header>
		<main class="content">
			{@render children()}
		</main>
	</div>
</div>

<style>
	.shell {
		min-height: 100vh;
		display: grid;
		grid-template-columns: 240px minmax(0, 1fr);
		/* the navy runs the full height of the sidebar column, however long the page */
		background: linear-gradient(to right, var(--navy) 240px, var(--bo-bg) 240px);
	}
	.side {
		background: var(--navy);
		color: #fff;
		display: flex;
		flex-direction: column;
		position: sticky;
		top: 0;
		height: 100vh;
		padding: 16px 12px;
		gap: 18px;
		overflow-y: auto;
	}
	.side-top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 0 4px;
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
		gap: 16px;
	}
	.group {
		display: flex;
		flex-direction: column;
		gap: 2px;
	}
	.group-title {
		font: 600 11px var(--mono);
		letter-spacing: 0.14em;
		text-transform: uppercase;
		color: #7f8bad;
		padding: 0 12px 4px;
	}
	nav a {
		display: flex;
		align-items: center;
		gap: 10px;
		padding: 8px 12px;
		border-radius: var(--radius-sm);
		color: #c9d1e6;
		font-weight: 500;
		font-size: 14px;
	}
	nav a .label {
		flex: 1;
	}
	nav a:hover {
		background: rgba(255, 255, 255, 0.07);
		color: #fff;
	}
	nav a.on {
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

	.main {
		min-width: 0;
		display: flex;
		flex-direction: column;
	}
	.topbar {
		position: sticky;
		top: 0;
		z-index: 15;
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 10px clamp(16px, 3vw, 36px);
		background: rgba(244, 245, 247, 0.92);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
		border-bottom: 1px solid var(--line);
	}
	.me {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	.me-link {
		display: flex;
		align-items: center;
		gap: 10px;
		color: var(--navy);
		padding: 4px 8px 4px 4px;
		border-radius: var(--radius-sm);
	}
	.me-link:hover,
	.me-link.on {
		background: #fff;
		color: var(--navy);
	}
	.avatar {
		width: 32px;
		height: 32px;
		border-radius: 50%;
		background: var(--blue);
		color: #fff;
		display: grid;
		place-items: center;
		font: 700 12.5px var(--sans);
		flex: none;
	}
	.who {
		display: flex;
		flex-direction: column;
		line-height: 1.25;
	}
	.name {
		font-size: 13.5px;
		font-weight: 600;
		max-width: 220px;
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.role {
		font-size: 12px;
		color: var(--muted);
		text-transform: capitalize;
	}
	.content {
		padding: 24px clamp(16px, 3vw, 36px) 64px;
		width: 100%;
		max-width: 1480px;
		margin: 0 auto;
	}
	@media (max-width: 900px) {
		.shell {
			grid-template-columns: 1fr;
			background: var(--bo-bg);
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
		nav {
			display: none;
		}
		.side.open nav {
			display: flex;
			margin-top: 14px;
		}
		.topbar {
			position: static;
		}
		.who {
			display: none;
		}
	}
	@media print {
		.shell {
			display: block;
			background: #fff;
		}
	}
</style>
