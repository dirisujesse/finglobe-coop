// After `vite build`: install worker/mail-entry.js as the Worker's entry point (adds email()).
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, '.svelte-kit/cloudflare/worker');
const config = join(out, 'wrangler.json');
if (!existsSync(join(out, 'index.js')) || !existsSync(config)) {
	console.error('worker-entry: build output not found in', out);
	process.exit(1);
}
copyFileSync(join(root, 'worker/mail-entry.js'), join(out, 'mail-entry.js'));
const json = JSON.parse(readFileSync(config, 'utf8'));
json.main = 'mail-entry.js';
writeFileSync(config, JSON.stringify(json, null, 2));
console.log('worker-entry: main → mail-entry.js (fetch + email handlers)');
