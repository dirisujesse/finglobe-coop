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

			// Routes are looked up on the server, so the browser never receives the list of all
			// routes (which would reveal the back office's pages to anyone reading the site's JS).
			router: { resolution: 'server' },

			// Builds a Cloudflare Worker with static assets. Deployment settings live in wrangler.jsonc.
			adapter: adapter()
		})
	]
});
