// See https://svelte.dev/docs/kit/types#app.d.ts
import type { StaffSession } from '#lib/server/auth/session.ts';

declare global {
	namespace App {
		interface Locals {
			/** Signed-in staff member, set by hooks.server.ts. */
			staff: StaffSession | null;
		}
	}
}

export {};
