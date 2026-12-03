/**
 * Minimal server-side Firebase client for Cloudflare Workers.
 *
 * `firebase-admin` depends on Node APIs that Workers don't provide, so this talks to the
 * Firestore and Cloud Storage REST APIs directly. It authenticates as a service account:
 * a JWT signed with WebCrypto is exchanged for a short-lived OAuth access token.
 *
 * Credentials never reach the browser: this module lives under `server/`, which SvelteKit
 * refuses to bundle into client code.
 */
import {
	FIREBASE_CLIENT_EMAIL,
	FIREBASE_PRIVATE_KEY,
	FIREBASE_PROJECT_ID,
	FIREBASE_STORAGE_BUCKET
} from '$app/env/private';

const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPES = [
	'https://www.googleapis.com/auth/datastore',
	'https://www.googleapis.com/auth/devstorage.read_write'
].join(' ');

export class FirebaseConfigError extends Error {}

/** Thrown when Firestore refuses to create a document because the ID is already taken. */
export class DocumentExistsError extends Error {}

/** A Google API call failed. `hint` says what to check in the Firebase / Google Cloud console. */
export class GoogleApiError extends Error {
	readonly status: number;
	readonly hint: string;

	constructor(operation: 'token' | 'firestore' | 'storage', status: number, body: string, hint: string) {
		super(`${operation} request failed (${status}): ${hint}\nGoogle said: ${body.slice(0, 800)}`);
		this.name = 'GoogleApiError';
		this.status = status;
		this.hint = hint;
	}
}

interface Config {
	projectId: string;
	clientEmail: string;
	privateKey: string;
	storageBucket: string | undefined;
}

/** Undoes common copy/paste damage: surrounding quotes, a trailing comma, stray whitespace. */
function clean(value: string | undefined) {
	return value
		?.trim()
		.replace(/,$/, '')
		.replace(/^(["'])([\s\S]*)\1$/, '$2')
		.trim();
}

function config(): Config {
	const projectId = clean(FIREBASE_PROJECT_ID);
	const clientEmail = clean(FIREBASE_CLIENT_EMAIL);
	const privateKey = clean(FIREBASE_PRIVATE_KEY);
	if (!projectId || !clientEmail || !privateKey) {
		throw new FirebaseConfigError(
			'Firebase is not configured: set FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY.'
		);
	}
	return {
		projectId,
		clientEmail,
		// Keys pasted from the JSON file usually carry literal "\n" escapes.
		privateKey: privateKey.replace(/\\n/g, '\n'),
		storageBucket: clean(FIREBASE_STORAGE_BUCKET)?.replace(/^gs:\/\//, '').replace(/\/$/, '')
	};
}

export const isStorageConfigured = () => Boolean(FIREBASE_STORAGE_BUCKET);

// ---------------------------------------------------------------------------
// Access tokens

const base64url = (bytes: Uint8Array) =>
	btoa(String.fromCharCode(...bytes))
		.replace(/\+/g, '-')
		.replace(/\//g, '_')
		.replace(/=+$/, '');

const encodeJson = (value: unknown) => base64url(new TextEncoder().encode(JSON.stringify(value)));

async function importPrivateKey(pem: string): Promise<CryptoKey> {
	const body = pem
		.replace(/-----BEGIN PRIVATE KEY-----/, '')
		.replace(/-----END PRIVATE KEY-----/, '')
		.replace(/\s+/g, '');
	const der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
	return crypto.subtle.importKey(
		'pkcs8',
		der,
		{ name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
		false,
		['sign']
	);
}

/** Cached per Worker isolate; tokens last an hour and are refreshed a few minutes early. */
let cachedToken: { value: string; expiresAt: number } | undefined;

async function accessToken(cfg: Config): Promise<string> {
	const now = Math.floor(Date.now() / 1000);
	if (cachedToken && cachedToken.expiresAt - 300 > now) return cachedToken.value;

	const unsigned =
		encodeJson({ alg: 'RS256', typ: 'JWT' }) +
		'.' +
		encodeJson({ iss: cfg.clientEmail, scope: SCOPES, aud: TOKEN_URL, iat: now, exp: now + 3600 });

	let key: CryptoKey;
	try {
		key = await importPrivateKey(cfg.privateKey);
	} catch {
		throw new FirebaseConfigError('FIREBASE_PRIVATE_KEY is not a valid PKCS#8 private key.');
	}
	const signature = new Uint8Array(
		await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned))
	);

	const res = await fetch(TOKEN_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
			assertion: `${unsigned}.${base64url(signature)}`
		})
	});
	if (!res.ok) {
		const body = await res.text();
		throw new GoogleApiError(
			'token',
			res.status,
			body,
			body.includes('invalid_grant')
				? 'FIREBASE_CLIENT_EMAIL and FIREBASE_PRIVATE_KEY must come from the same, still active, service account key.'
				: 'Google rejected the service account sign-in.'
		);
	}
	const data = (await res.json()) as { access_token: string; expires_in: number };
	cachedToken = { value: data.access_token, expiresAt: now + data.expires_in };
	return data.access_token;
}

// ---------------------------------------------------------------------------
// Firestore

type FirestoreValue =
	| { nullValue: null }
	| { booleanValue: boolean }
	| { integerValue: string }
	| { doubleValue: number }
	| { stringValue: string }
	| { timestampValue: string }
	| { arrayValue: { values: FirestoreValue[] } }
	| { mapValue: { fields: Record<string, FirestoreValue> } };

/** Converts plain JS data to Firestore's typed REST representation. `undefined` fields are dropped. */
function toValue(v: unknown): FirestoreValue {
	if (v === null || v === undefined) return { nullValue: null };
	if (typeof v === 'boolean') return { booleanValue: v };
	if (typeof v === 'number')
		return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
	if (typeof v === 'string') return { stringValue: v };
	if (v instanceof Date) return { timestampValue: v.toISOString() };
	if (Array.isArray(v)) return { arrayValue: { values: v.map(toValue) } };
	if (typeof v === 'object') return { mapValue: { fields: toFields(v as Record<string, unknown>) } };
	throw new TypeError(`Unsupported Firestore value: ${typeof v}`);
}

function toFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
	const fields: Record<string, FirestoreValue> = {};
	for (const [k, v] of Object.entries(obj)) {
		if (v !== undefined) fields[k] = toValue(v);
	}
	return fields;
}

/**
 * Creates `collection/documentId`. Fails with DocumentExistsError rather than overwriting
 * an existing document.
 */
export async function createDocument(
	collection: string,
	documentId: string,
	data: Record<string, unknown>
): Promise<void> {
	const cfg = config();
	const token = await accessToken(cfg);
	const url =
		`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}` +
		`/databases/(default)/documents/${encodeURIComponent(collection)}` +
		`?documentId=${encodeURIComponent(documentId)}`;

	const res = await fetch(url, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ fields: toFields(data) })
	});
	if (res.status === 409) throw new DocumentExistsError(`${collection}/${documentId} exists`);
	if (!res.ok) {
		const body = await res.text();
		throw new GoogleApiError('firestore', res.status, body, firestoreHint(res.status, body, cfg.projectId));
	}
}

function firestoreHint(status: number, body: string, projectId: string) {
	if (body.includes('SERVICE_DISABLED') || body.includes('has not been used'))
		return `Enable the Cloud Firestore API for project "${projectId}".`;
	if (body.includes('does not exist') || status === 404)
		return `No Firestore database found in project "${projectId}". Check FIREBASE_PROJECT_ID (the project ID, not its name) and create the database under Build → Firestore Database.`;
	if (body.includes('Datastore Mode'))
		return 'The database is in Datastore mode; it must be a Firestore (Native mode) database.';
	if (status === 403)
		return 'The service account lacks permission. Grant it the "Cloud Datastore User" role in Google Cloud IAM.';
	return 'Firestore rejected the write.';
}

/** Converts Firestore's typed REST values back to plain JS (timestamps become ISO strings). */
export function fromValue(v: FirestoreValue | Record<string, unknown>): unknown {
	const x = v as Record<string, unknown>;
	if ('nullValue' in x) return null;
	if ('booleanValue' in x) return x.booleanValue;
	if ('integerValue' in x) return Number(x.integerValue);
	if ('doubleValue' in x) return x.doubleValue;
	if ('stringValue' in x) return x.stringValue;
	if ('timestampValue' in x) return x.timestampValue;
	if ('arrayValue' in x) return ((x.arrayValue as { values?: FirestoreValue[] }).values ?? []).map(fromValue);
	if ('mapValue' in x) return fromFields((x.mapValue as { fields?: Record<string, FirestoreValue> }).fields ?? {});
	return null;
}

const fromFields = (fields: Record<string, FirestoreValue>) =>
	Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, fromValue(v)]));

/** Lists every document in a collection (paged). Each item is the plain document plus its id. */
export async function listDocuments(collection: string): Promise<{ id: string; data: Record<string, unknown> }[]> {
	const cfg = config();
	const token = await accessToken(cfg);
	const out: { id: string; data: Record<string, unknown> }[] = [];
	let pageToken = '';
	do {
		const url =
			`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}` +
			`/databases/(default)/documents/${encodeURIComponent(collection)}?pageSize=300` +
			(pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '');
		const res = await fetch(url, { headers: { authorization: `Bearer ${token}` } });
		if (!res.ok) {
			const body = await res.text();
			throw new GoogleApiError('firestore', res.status, body, firestoreHint(res.status, body, cfg.projectId));
		}
		const json = (await res.json()) as {
			documents?: { name: string; fields?: Record<string, FirestoreValue> }[];
			nextPageToken?: string;
		};
		for (const d of json.documents ?? []) {
			out.push({ id: d.name.split('/').pop()!, data: fromFields(d.fields ?? {}) });
		}
		pageToken = json.nextPageToken ?? '';
	} while (pageToken);
	return out;
}

/** Updates some fields of a document, leaving the rest untouched. */
export async function patchDocument(collection: string, documentId: string, data: Record<string, unknown>) {
	const cfg = config();
	const token = await accessToken(cfg);
	const mask = Object.keys(data)
		.map((k) => `updateMask.fieldPaths=${encodeURIComponent(k)}`)
		.join('&');
	const url =
		`https://firestore.googleapis.com/v1/projects/${encodeURIComponent(cfg.projectId)}` +
		`/databases/(default)/documents/${encodeURIComponent(collection)}/${encodeURIComponent(documentId)}?${mask}&currentDocument.exists=true`;
	const res = await fetch(url, {
		method: 'PATCH',
		headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify({ fields: toFields(data) })
	});
	if (!res.ok) {
		const body = await res.text();
		throw new GoogleApiError('firestore', res.status, body, firestoreHint(res.status, body, cfg.projectId));
	}
}

// ---------------------------------------------------------------------------
// Cloud Storage (Firebase Storage)

/** Downloads a stored file (e.g. a passport photo) for display to signed-in staff. */
export async function downloadFile(path: string): Promise<Response> {
	const cfg = config();
	if (!cfg.storageBucket) throw new FirebaseConfigError('FIREBASE_STORAGE_BUCKET is not set.');
	const token = await accessToken(cfg);
	return fetch(
		`https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(cfg.storageBucket)}/o/${encodeURIComponent(path)}?alt=media`,
		{ headers: { authorization: `Bearer ${token}` } }
	);
}

/** Uploads a file to the configured bucket and returns its `gs://` URI. */
export async function uploadFile(path: string, body: ArrayBuffer, contentType: string) {
	const cfg = config();
	if (!cfg.storageBucket) throw new FirebaseConfigError('FIREBASE_STORAGE_BUCKET is not set.');
	const token = await accessToken(cfg);
	const url =
		`https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(cfg.storageBucket)}/o` +
		`?uploadType=media&name=${encodeURIComponent(path)}`;

	const res = await fetch(url, {
		method: 'POST',
		headers: { authorization: `Bearer ${token}`, 'content-type': contentType },
		body
	});
	if (!res.ok) {
		const body = await res.text();
		throw new GoogleApiError(
			'storage',
			res.status,
			body,
			res.status === 404
				? `Bucket "${cfg.storageBucket}" not found. Check FIREBASE_STORAGE_BUCKET (Build → Storage shows the name).`
				: res.status === 403
					? 'The service account cannot write to the bucket. Grant it "Storage Object Creator".'
					: 'Cloud Storage rejected the upload.'
		);
	}
	return `gs://${cfg.storageBucket}/${path}`;
}
