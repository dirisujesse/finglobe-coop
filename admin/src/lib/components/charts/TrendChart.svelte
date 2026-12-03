<script lang="ts">
	import { naira } from '@finglobe/shared/money.ts';
	import { compactNaira, monthLabel, niceScale } from './scale.ts';

	let { data, label, emptyText }: { data: { month: string; value: number }[]; label: string; emptyText: string } = $props();

	const COLOR = '#2f5bd0';
	let width = $state(480);
	const height = 200;
	const m = { top: 12, right: 12, bottom: 26, left: 58 };
	const plotW = $derived(Math.max(100, width - m.left - m.right));
	const plotH = height - m.top - m.bottom;
	const scale = $derived(niceScale(Math.max(...data.map((d) => d.value), 0)));
	const ticks = $derived(Array.from({ length: Math.round(scale.max / scale.step) + 1 }, (_, i) => i * scale.step));
	const x = (i: number) => m.left + (data.length === 1 ? plotW / 2 : (i / (data.length - 1)) * plotW);
	const y = (v: number) => m.top + plotH - (Math.max(0, v) / scale.max) * plotH;
	const line = $derived(data.map((d, i) => `${i ? 'L' : 'M'}${x(i)},${y(d.value)}`).join(''));
	const area = $derived(`${line}L${x(data.length - 1)},${y(0)}L${x(0)},${y(0)}Z`);
	const empty = $derived(data.every((d) => !d.value));
	let hover = $state<number | null>(null);

	function move(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const px = e.clientX - r.left - m.left;
		hover = Math.max(0, Math.min(data.length - 1, Math.round((px / plotW) * (data.length - 1))));
	}
</script>

<div class="viz">
	{#if empty}
		<p class="empty-chart">{emptyText}</p>
	{:else}
		<div class="plot" bind:clientWidth={width}>
			<svg {width} {height} role="img" aria-label={label} onpointermove={move} onpointerleave={() => (hover = null)}>
				<defs>
					<linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
						<stop offset="0" stop-color={COLOR} stop-opacity="0.16" />
						<stop offset="1" stop-color={COLOR} stop-opacity="0.02" />
					</linearGradient>
				</defs>
				{#each ticks as t (t)}
					<line x1={m.left} x2={m.left + plotW} y1={y(t)} y2={y(t)} class="grid" />
					<text x={m.left - 8} y={y(t)} class="tick" text-anchor="end" dominant-baseline="middle">{compactNaira(t)}</text>
				{/each}
				{#each data as d, i (d.month)}
					{#if i % 2 === (data.length - 1) % 2}<text x={x(i)} y={height - 6} class="tick" text-anchor="middle">{monthLabel(d.month)}</text>{/if}
				{/each}
				<path d={area} fill="url(#trend-fill)" />
				<path d={line} fill="none" stroke={COLOR} stroke-width="2" stroke-linejoin="round" stroke-linecap="round" />
				{#if hover !== null}
					<line x1={x(hover)} x2={x(hover)} y1={m.top} y2={m.top + plotH} class="cross" />
					<circle cx={x(hover)} cy={y(data[hover].value)} r="5" fill={COLOR} stroke="#fff" stroke-width="2" />
				{/if}
				<rect x={m.left} y={m.top} width={plotW} height={plotH} fill="transparent" />
			</svg>
			{#if hover !== null}
				<div class="tip" style:left="{Math.min(Math.max(x(hover), 70), width - 70)}px">
					<b>{monthLabel(data[hover].month, true)}</b>
					<span>{naira(data[hover].value)}</span>
				</div>
			{/if}
		</div>
	{/if}
	<details class="as-table">
		<summary>Show as table</summary>
		<table class="data">
			<thead><tr><th>Month end</th><th class="num">{label}</th></tr></thead>
			<tbody>{#each data as d (d.month)}<tr><td>{monthLabel(d.month, true)}</td><td class="num">{naira(d.value)}</td></tr>{/each}</tbody>
		</table>
	</details>
</div>

<style>
	.viz {
		display: flex;
		flex-direction: column;
		gap: 10px;
	}
	.plot {
		position: relative;
	}
	svg {
		display: block;
		overflow: visible;
		touch-action: pan-y;
	}
	.grid {
		stroke: #eef0f3;
	}
	.cross {
		stroke: #b8bdc9;
		stroke-dasharray: 3 3;
	}
	.tick {
		font: 11.5px var(--sans);
		fill: var(--muted);
	}
	.tip {
		position: absolute;
		top: 0;
		transform: translateX(-50%);
		background: #fff;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		box-shadow: 0 10px 24px -10px rgba(14, 27, 61, 0.3);
		padding: 6px 10px;
		display: flex;
		flex-direction: column;
		font-size: 12.5px;
		pointer-events: none;
		white-space: nowrap;
	}
	.tip span {
		font-weight: 600;
		font-variant-numeric: tabular-nums;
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
