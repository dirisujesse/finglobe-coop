import { defineEnvVars } from '@sveltejs/kit/env';

/** Treats an unset or blank variable as missing, so the app still starts without Firebase configured. */
const optional = (value: string | undefined) => (value?.trim() ? value.trim() : undefined);

/**
 * Server-only settings, read from Worker secrets/vars in production and `.dev.vars` locally.
 * All are optional at startup; the registration action reports a clear error if Firebase is not configured.
 */
export const variables = defineEnvVars({
	FIREBASE_PROJECT_ID: {
		schema: optional,
		description: 'Firebase / Google Cloud project ID that holds the Firestore database.'
	},
	FIREBASE_CLIENT_EMAIL: {
		schema: optional,
		description: 'Service account email (client_email in the service account JSON key).'
	},
	FIREBASE_PRIVATE_KEY: {
		schema: optional,
		description: 'Service account private key (private_key in the JSON key). Literal \\n escapes are allowed.'
	},
	AUTH_SECRET: {
		schema: optional,
		description:
			'Back office: random secret (32+ characters) used to protect sign-in codes and 2FA secrets. Generate with `openssl rand -base64 32`.'
	},
	ADMIN_EMAILS: {
		schema: optional,
		description:
			'Back office: comma-separated @finglobecoop.com addresses that are always allowed in as administrators (used to bootstrap the first admin).'
	},
	FIREBASE_STORAGE_BUCKET: {
		schema: optional,
		description: 'Optional Cloud Storage bucket for passport photos, e.g. my-project.firebasestorage.app.'
	}
});
