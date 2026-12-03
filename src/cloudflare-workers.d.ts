// Minimal typing for the Workers runtime module (provided by the Cloudflare adapter in dev and build).
declare module 'cloudflare:workers' {
	export const env: Record<string, unknown>;
	export function waitUntil(promise: Promise<unknown>): void;
}
