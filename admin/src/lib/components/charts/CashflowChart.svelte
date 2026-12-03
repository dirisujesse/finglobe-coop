<script lang="ts">
	import { naira } from '@finglobe/shared/money.ts';
	import { barPath, compactNaira, monthLabel, niceScale } from './scale.ts';

	interface Point {
		month: string;
		in: number;
		out: number;
	}
	let { data }: { data: Point[] } = $props();

	// Colours validated with the dataviz palette checker (lightness, colour-blind separation, contrast).
	const IN = '#2f5bd0';
	const OUT = '#c62b32';

	let width = $state(640);
	const height = 240;
	const m = { top: 12, right: 8, bottom: 26, left: 58 };
	const plotW = $derived(Math.max(100, width - m.left - m.right));
	const plotH = height - m.top - m.bottom;
	const scale = $derived(niceScale(Math.max(...data.map((d) => Math.max(d.in, d.out)), 0)));
	const ticks = $derived(Array.from({ length: Math.round(scale.max / scale.step) + 1 }, (_, i) => i * scale.step));
	const y = (v: number) => m.top + plotH - (v / scale.max) * plotH;
	const groupW = $derived(plotW / data.length);
	const barW = $derived(Math.max(3, Math.min(16, (groupW - 10) / 2)));
	const everyOther = $derived(groupW < 34);
	const empty = $derived(data.every((d) => !d.in && !d.out));
	let hover = $state<number | null>(null);
</script>

<div class="viz">
	<div class="legend" aria-hidden={empty}>
		<span><i style:background={IN}></i>Money in</span>
		<span><i style:background={OUT}></i>Money out</span>
	</div>
	{#if empty}
		<p class="empty-chart">No money has moved yet. Monthly totals appear here once deposits, payments and expenses are recorded.</p>
	{:else}
		<div class="plot" bind:clientWidth={width}>
			<svg {width} {height} role="img" aria-label="Money in and out of cash and bank accounts, by month, for the last 12 months">
				{#each ticks as t (t)}
					<line x1={m.left} x2={m.left + plotW} y1={y(t)} y2={y(t)} class="grid" />
					<text x={m.left - 8} y={y(t)} class="tick" text-anchor="end" dominant-baseline="middle">{compactNaira(t)}</text>
				{/each}
				{#each data as d, i (d.month)}
					{@const gx = m.left + i * groupW + groupW / 2}
					<g class:dim={hover !== null && hover !== i}>
						<path d={barPath(gx - barW - 1, y(d.in), barW, m.top + plotH - y(d.in))} fill={IN} />
						<path d={barPath(gx + 1, y(d.out), barW, m.top + plotH - y(d.out))} fill={OUT} />
					</g>
					{#if !everyOther || (data.length - 1 - i) % 2 === 0}
						<text x={gx} y={height - 6} class="tick" text-anchor="middle">{monthLabel(d.month)}</text>
					{/if}
					<rect
						x={m.left + i * groupW}
						y={m.top}
						width={groupW}
						height={plotH}
						fill="transparent"
						role="presentation"
						onmouseenter={() => (hover = i)}
						onmouseleave={() => (hover = null)}
					/>
				{/each}
				<line x1={m.left} x2={m.left + plotW} y1={y(0)} y2={y(0)} class="axis" />
			</svg>
			{#if hover !== null}
				{@const d = data[hover]}
				{@const left = m.left + hover * groupW + groupW / 2}
				<div class="tip" style:left="{Math.min(Math.max(left, 90), width - 90)}px">
					<b>{monthLabel(d.month, true)}</b>
					<span><i style:background={IN}></i>In <em>{naira(d.in)}</em></span>
					<span><i style:background={OUT}></i>Out <em>{naira(d.out)}</em></span>
					<span class="net">Net <em>{naira(d.in - d.out, { sign: true })}</em></span>
				</div>
			{/if}
		</div>
	{/if}
	<details class="as-table">
		<summary>Show as table</summary>
		<table class="data">
			<thead><tr><th>Month</th><th class="num">Money in</th><th class="num">Money out</th><th class="num">Net</th></tr></thead>
			<tbody>
				{#each data as d (d.month)}<tr><td>{monthLabel(d.month, true)}</td><td class="num">{naira(d.in)}</td><td class="num">{naira(d.out)}</td><td class="num">{naira(d.in - d.out)}</td></tr>{/each}
			</tbody>
		</table>
	</details>
</div>

<style>
	.viz {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.legend {
		display: flex;
		gap: 16px;
		font-size: 13px;
		color: var(--text-2);
	}
	.legend span,
	.tip span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	i {
		width: 10px;
		height: 10px;
		border-radius: 2px;
		display: inline-block;
	}
	.plot {
		position: relative;
	}
	svg {
		display: block;
		overflow: visible;
	}
	.grid {
		stroke: #eef0f3;
	}
	.axis {
		stroke: #c9ced8;
	}
	.tick {
		font: 11.5px var(--sans);
		fill: var(--muted);
	}
	g {
		transition: opacity 0.12s;
	}
	g.dim {
		opacity: 0.35;
	}
	.tip {
		position: absolute;
		top: 0;
		transform: translateX(-50%);
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		box-shadow: 0 10px 24px -10px rgba(14, 27, 61, 0.3);
		padding: 8px 10px;
		display: flex;
		flex-direction: column;
		gap: 3px;
		font-size: 12.5px;
		pointer-events: none;
		min-width: 170px;
	}
	.tip em {
		font-style: normal;
		font-weight: 600;
		margin-left: auto;
		padding-left: 12px;
		font-variant-numeric: tabular-nums;
	}
	.tip .net {
		border-top: 1px solid var(--line-soft);
		padding-top: 3px;
		color: var(--muted);
	}
	.empty-chart {
		padding: 40px 12px;
		text-align: center;
		color: var(--muted);
		font-size: 14px;
	}
	.as-table summary {
		font-size: 12.5px;
		color: var(--blue);
		cursor: pointer;
		width: max-content;
	}
	.as-table table {
		margin-top: 8px;
	}
</style>
