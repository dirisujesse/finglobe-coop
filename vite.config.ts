import adapter from '@sveltejs/adapter-cloudflare';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	// Wrangler's local state (D1 database, simulated emails) must not trigger page reloads.
	server: { watch: { ignored: ['**/.wrangler/**'] } },
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			// Builds a Cloudflare Worker with static assets. Deployment settings live in wrangler.jsonc.
			adapter: adapter()
		})
	]
});
