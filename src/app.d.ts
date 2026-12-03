// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
import type { StaffSession } from '#lib/server/auth/session.ts';

declare global {
	namespace App {
		// interface Error {}
		interface Locals {
			/** Signed-in back-office user, set by hooks.server.ts for /admin routes. */
			staff: StaffSession | null;
		}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
