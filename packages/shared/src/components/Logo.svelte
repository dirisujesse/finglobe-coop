<script lang="ts">
	/**
	 * The cooperative's logo: the owner's own artwork (finglobe-logo.png), cropped exactly as in
	 * the Word file he shared. `size` keeps its old meaning of roughly "how tall the mark is";
	 * the picture is drawn a little taller so its COOPERATIVE line stays readable.
	 */
	import src from './finglobe-logo.png';

	let { size = 34 }: { size?: number } = $props();
	const height = $derived(Math.round(size * 1.6));
</script>

<img class="logo" {src} alt="FinGlobe Cooperative" width={Math.round((height * 311) / 140)} {height} />

<style>
	.logo {
		display: block;
		flex: none;
		/* The picture has a white background: blend it into light pages instead of showing a box. */
		mix-blend-mode: multiply;
	}
</style>
