<script lang="ts">
	let { size = 34 }: { size?: number } = $props();
</script>

<span class="logo">
	<svg width={size} height={size} viewBox="0 0 36 36" aria-hidden="true">
		<circle cx="18" cy="18" r="14" fill="#1B3A8C" />
		<ellipse cx="18" cy="18" rx="6" ry="14" fill="none" stroke="#fff" stroke-width="1.5" />
		<line x1="4" y1="18" x2="32" y2="18" stroke="#fff" stroke-width="1.5" />
		<path
			d="M3.5 12.5 A16 16 0 0 1 24 2.6"
			fill="none"
			stroke="#C62B32"
			stroke-width="3"
			stroke-linecap="round"
		/>
	</svg>
	<span class="wordmark">
		<span class="name" style:font-size="{size * 0.62}px"><span class="fin">fin</span><span class="globe">Globe</span></span>
		<span class="tag">COOPERATIVE</span>
	</span>
</span>

<style>
	.logo {
		display: flex;
		align-items: center;
		gap: 10px;
	}
	svg {
		flex: none;
	}
	.wordmark {
		display: flex;
		flex-direction: column;
		line-height: 1;
	}
	.name {
		letter-spacing: -0.02em;
		color: var(--blue);
	}
	.fin {
		font-weight: 500;
	}
	.globe {
		font-weight: 800;
	}
	.tag {
		font: 500 8.5px var(--mono);
		letter-spacing: 0.28em;
		color: var(--muted);
		margin-top: 3px;
	}
</style>
