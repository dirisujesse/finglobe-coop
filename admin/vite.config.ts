import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

// FinGlobe back office: its own SvelteKit app and Cloudflare Worker (admin.finglobecoop.com).
export default defineConfig({
	// Wrangler's local state (D1 database, simulated emails) must not trigger page reloads.
	server: { watch: { ignored: ['**/.wrangler/**'] } },
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
			adapter: adapter()
		})
	]
});
