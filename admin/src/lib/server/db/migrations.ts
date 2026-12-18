/**
 * Back-office schema. Migrations run automatically (once per Worker isolate) the first time
 * the database is used, so deploys need no manual migration step. Never edit a migration that
 * has shipped; add a new one at the end.
 *
 * Conventions: money is INTEGER kobo; rates are INTEGER basis points (1000 = 10%);
 * dates are 'YYYY-MM-DD' TEXT; timestamps are ISO TEXT or epoch-ms INTEGER where noted.
 */
export const MIGRATIONS: string[] = [
	/* 1: initial schema */ `
CREATE TABLE staff (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	email TEXT NOT NULL UNIQUE COLLATE NOCASE,
	name TEXT NOT NULL DEFAULT '',
	role TEXT NOT NULL CHECK (role IN ('admin', 'officer', 'viewer')),
	active INTEGER NOT NULL DEFAULT 1,
	totp_secret TEXT,             -- AES-GCM encrypted with AUTH_SECRET
	totp_enabled INTEGER NOT NULL DEFAULT 0,
	totp_last_step INTEGER,       -- blocks reuse of a code within its 30s window
	recovery_codes TEXT,          -- JSON array of SHA-256 hashes
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	last_login_at TEXT
);

CREATE TABLE login_codes (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	email TEXT NOT NULL COLLATE NOCASE,
	code_hash TEXT NOT NULL,
	ip TEXT,
	attempts INTEGER NOT NULL DEFAULT 0,
	used INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL,  -- epoch ms
	expires_at INTEGER NOT NULL   -- epoch ms
);
CREATE INDEX login_codes_email ON login_codes (email, created_at);
CREATE INDEX login_codes_ip ON login_codes (ip, created_at);

CREATE TABLE sessions (
	id TEXT PRIMARY KEY,          -- SHA-256 of the cookie token; the token itself is never stored
	staff_id INTEGER NOT NULL REFERENCES staff (id),
	mfa_ok INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL,
	last_seen_at INTEGER NOT NULL,
	expires_at INTEGER NOT NULL,
	ip TEXT,
	user_agent TEXT
);
CREATE INDEX sessions_staff ON sessions (staff_id);

CREATE TABLE audit_log (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	staff_id INTEGER,
	action TEXT NOT NULL,
	target TEXT,
	details TEXT,
	ip TEXT
);
CREATE INDEX audit_log_at ON audit_log (at);

CREATE TABLE settings (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);

CREATE TABLE applications (
	ref TEXT PRIMARY KEY,
	created_at TEXT NOT NULL,
	status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
	category TEXT NOT NULL,
	full_name TEXT NOT NULL,
	email TEXT,
	phone TEXT,
	data TEXT NOT NULL,           -- the stored application document (same shape as in Firestore)
	photo_path TEXT,
	reviewed_by INTEGER REFERENCES staff (id),
	reviewed_at TEXT,
	review_note TEXT,
	member_id INTEGER
);
CREATE INDEX applications_status ON applications (status, created_at);

CREATE TABLE members (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	member_no TEXT NOT NULL UNIQUE,
	category TEXT NOT NULL CHECK (category IN ('Investor', 'Cooperator')),
	surname TEXT NOT NULL,
	first_name TEXT NOT NULL,
	other_names TEXT NOT NULL DEFAULT '',
	email TEXT NOT NULL DEFAULT '',
	phone TEXT NOT NULL DEFAULT '',
	other_phone TEXT NOT NULL DEFAULT '',
	address TEXT NOT NULL DEFAULT '',
	bank_name TEXT NOT NULL DEFAULT '',
	account_number TEXT NOT NULL DEFAULT '',
	account_name TEXT NOT NULL DEFAULT '',
	nok_name TEXT NOT NULL DEFAULT '',
	nok_relationship TEXT NOT NULL DEFAULT '',
	nok_phone TEXT NOT NULL DEFAULT '',
	nok_address TEXT NOT NULL DEFAULT '',
	nok_email TEXT NOT NULL DEFAULT '',
	monthly_savings INTEGER NOT NULL DEFAULT 0,   -- agreed monthly contribution, kobo
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'suspended', 'exited')),
	application_ref TEXT,
	joined_on TEXT NOT NULL,
	notes TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX members_name ON members (surname, first_name);

CREATE TABLE accounts (
	code TEXT PRIMARY KEY,
	name TEXT NOT NULL,
	type TEXT NOT NULL CHECK (type IN ('asset', 'liability', 'equity', 'income', 'expense')),
	is_cash INTEGER NOT NULL DEFAULT 0,   -- money can be received/paid through it (cash, bank)
	system INTEGER NOT NULL DEFAULT 0,    -- used by the app's own postings; cannot be retired
	active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE investments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	uid TEXT NOT NULL UNIQUE,
	member_id INTEGER NOT NULL REFERENCES members (id),
	principal INTEGER NOT NULL CHECK (principal > 0),
	rate_bp INTEGER NOT NULL,
	tenure_months INTEGER NOT NULL,
	start_date TEXT NOT NULL,
	maturity_date TEXT NOT NULL,
	liquidation_preference TEXT NOT NULL DEFAULT 'At maturity',
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'liquidated', 'rolled_over', 'cancelled')),
	closed_on TEXT,
	interest_paid INTEGER NOT NULL DEFAULT 0,
	rolled_into INTEGER,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX investments_member ON investments (member_id);
CREATE INDEX investments_maturity ON investments (status, maturity_date);

CREATE TABLE loans (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	uid TEXT NOT NULL UNIQUE,
	member_id INTEGER NOT NULL REFERENCES members (id),
	principal INTEGER NOT NULL CHECK (principal > 0),
	rate_bp INTEGER NOT NULL,              -- flat annual rate
	tenure_months INTEGER NOT NULL CHECK (tenure_months > 0),
	total_interest INTEGER NOT NULL,
	disbursed_on TEXT NOT NULL,
	purpose TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'repaid', 'cancelled')),
	closed_on TEXT,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX loans_member ON loans (member_id);

CREATE TABLE journal_entries (
	id INTEGER PRIMARY KEY AUTOINCREMENT,  -- voucher number
	uid TEXT NOT NULL UNIQUE,
	entry_date TEXT NOT NULL,
	type TEXT NOT NULL,
	memo TEXT NOT NULL DEFAULT '',
	reference TEXT NOT NULL DEFAULT '',    -- e.g. bank teller / transfer reference
	member_id INTEGER REFERENCES members (id),
	reverses INTEGER REFERENCES journal_entries (id),
	reversed_by INTEGER REFERENCES journal_entries (id),
	created_by INTEGER NOT NULL REFERENCES staff (id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX journal_entries_date ON journal_entries (entry_date);
CREATE INDEX journal_entries_member ON journal_entries (member_id, entry_date);

CREATE TABLE journal_lines (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	entry_id INTEGER NOT NULL REFERENCES journal_entries (id),
	account TEXT NOT NULL REFERENCES accounts (code),
	member_id INTEGER REFERENCES members (id),
	loan_id INTEGER REFERENCES loans (id),
	investment_id INTEGER REFERENCES investments (id),
	debit INTEGER NOT NULL DEFAULT 0,
	credit INTEGER NOT NULL DEFAULT 0,
	CHECK (debit >= 0 AND credit >= 0 AND (debit = 0 OR credit = 0) AND debit + credit > 0)
);
CREATE INDEX journal_lines_entry ON journal_lines (entry_id);
CREATE INDEX journal_lines_account ON journal_lines (account, member_id);
CREATE INDEX journal_lines_loan ON journal_lines (loan_id);
CREATE INDEX journal_lines_investment ON journal_lines (investment_id);

-- Chart of accounts used by the app's postings.
INSERT INTO accounts (code, name, type, is_cash, system) VALUES
	('1000', 'Cash on hand', 'asset', 1, 1),
	('1010', 'Bank account', 'asset', 1, 1),
	('1100', 'Loans to members', 'asset', 0, 1),
	('2000', 'Member savings', 'liability', 0, 1),
	('2100', 'Member investments', 'liability', 0, 1),
	('3000', 'Share capital', 'equity', 0, 1),
	('3100', 'Retained surplus', 'equity', 0, 1),
	('4000', 'Loan interest income', 'income', 0, 1),
	('4100', 'Registration fees', 'income', 0, 1),
	('4200', 'Other income', 'income', 0, 1),
	('5000', 'Interest paid to investors', 'expense', 0, 1),
	('5100', 'Operating expenses', 'expense', 0, 1),
	('5200', 'Bank charges', 'expense', 0, 0);

INSERT INTO settings (key, value) VALUES
	('investment_rate_bp', '1000'),
	('early_liquidation_charge_bp', '1500'),
	('loan_rate_bp', '1000'),
	('loan_limit_percent', '100'),
	('registration_fee', '500000'),
	('min_monthly_savings', '2000000'),
	('min_shareholding', '300000000'),
	('require_2fa', '0');
`,
	/* 2: importing existing data */ `
INSERT INTO accounts (code, name, type, is_cash, system) VALUES ('3200', 'Opening balances', 'equity', 0, 1);
-- Interest a member had already paid on a loan before it was brought into the back office.
ALTER TABLE loans ADD COLUMN opening_interest_paid INTEGER NOT NULL DEFAULT 0;
CREATE TABLE imports (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	kind TEXT NOT NULL,
	filename TEXT NOT NULL DEFAULT '',
	rows INTEGER NOT NULL,
	as_of TEXT NOT NULL,
	created_by INTEGER NOT NULL REFERENCES staff (id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
`,
	/* 3: cooperative workflows */ `
-- Loan requests go through an approval queue before money is paid out.
CREATE TABLE loan_requests (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	member_id INTEGER NOT NULL REFERENCES members (id),
	amount INTEGER NOT NULL CHECK (amount > 0),
	tenure_months INTEGER NOT NULL CHECK (tenure_months > 0),
	rate_bp INTEGER NOT NULL,
	purpose TEXT NOT NULL DEFAULT '',
	status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'disbursed', 'cancelled')),
	requested_by INTEGER NOT NULL REFERENCES staff (id),
	requested_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	decided_by INTEGER REFERENCES staff (id),
	decided_at TEXT,
	decision_note TEXT NOT NULL DEFAULT '',
	loan_id INTEGER REFERENCES loans (id)
);
CREATE INDEX loan_requests_status ON loan_requests (status, requested_at);
CREATE INDEX loan_requests_member ON loan_requests (member_id);

-- Dividends (profit share) declared at the AGM, and tax withheld from them.
INSERT INTO accounts (code, name, type, is_cash, system) VALUES
	('2200', 'Withholding tax payable', 'liability', 0, 1),
	('3300', 'Dividends declared', 'equity', 0, 1);
CREATE TABLE dividend_runs (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	label TEXT NOT NULL UNIQUE,            -- e.g. "2026 financial year"
	as_of TEXT NOT NULL,                   -- shareholdings are taken at this date
	paid_on TEXT NOT NULL,
	basis TEXT NOT NULL CHECK (basis IN ('rate', 'pool')),
	rate_bp INTEGER,
	pool INTEGER,
	wht_bp INTEGER NOT NULL DEFAULT 0,
	paid_via TEXT NOT NULL,                -- '2000' = credited to savings, or a cash/bank account
	members INTEGER NOT NULL,
	gross INTEGER NOT NULL,
	wht INTEGER NOT NULL,
	created_by INTEGER NOT NULL REFERENCES staff (id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO settings (key, value) VALUES ('require_loan_approval', '1'), ('savings_tracking_from', '');
`,
	/* 4: shared mailboxes (info@, success@ …), conversations, staff access */ `
-- An address the cooperative sends from and (if receives = 1) receives at through Email Routing.
CREATE TABLE mailboxes (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	address TEXT NOT NULL UNIQUE COLLATE NOCASE,   -- what people write to, e.g. info@finglobecoop.com
	name TEXT NOT NULL,                            -- display name on outgoing mail
	purpose TEXT NOT NULL DEFAULT '',
	receives INTEGER NOT NULL DEFAULT 1,           -- 0 = send-only (incoming mail is refused)
	send_from TEXT NOT NULL,                       -- must be on a domain onboarded for Email Sending
	signature TEXT NOT NULL DEFAULT '',
	forward_to TEXT NOT NULL DEFAULT '',           -- optional copy of incoming mail (verified address)
	default_assignee INTEGER REFERENCES staff (id),
	active INTEGER NOT NULL DEFAULT 1,
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

-- Which staff may work in which mailbox (administrators see every mailbox).
CREATE TABLE mailbox_staff (
	mailbox_id INTEGER NOT NULL REFERENCES mailboxes (id),
	staff_id INTEGER NOT NULL REFERENCES staff (id),
	notify INTEGER NOT NULL DEFAULT 1,             -- email them when a new conversation arrives
	PRIMARY KEY (mailbox_id, staff_id)
);

CREATE TABLE mail_threads (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	mailbox_id INTEGER NOT NULL REFERENCES mailboxes (id),
	token TEXT NOT NULL UNIQUE,                    -- put in References so replies find their way back
	subject TEXT NOT NULL DEFAULT '',
	contact_email TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
	contact_name TEXT NOT NULL DEFAULT '',
	member_id INTEGER REFERENCES members (id),
	status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'pending', 'closed', 'spam')),
	assigned_to INTEGER REFERENCES staff (id),
	unread INTEGER NOT NULL DEFAULT 1,
	message_count INTEGER NOT NULL DEFAULT 0,
	last_message_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
	last_direction TEXT NOT NULL DEFAULT 'in',
	snippet TEXT NOT NULL DEFAULT '',
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX mail_threads_box ON mail_threads (mailbox_id, status, last_message_at);
CREATE INDEX mail_threads_assignee ON mail_threads (assigned_to, status);
CREATE INDEX mail_threads_contact ON mail_threads (contact_email);
CREATE INDEX mail_threads_member ON mail_threads (member_id);

-- Incoming and outgoing emails, and internal notes, in a conversation.
CREATE TABLE mail_messages (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	thread_id INTEGER NOT NULL REFERENCES mail_threads (id),
	direction TEXT NOT NULL CHECK (direction IN ('in', 'out', 'note')),
	message_id TEXT NOT NULL DEFAULT '',
	in_reply_to TEXT NOT NULL DEFAULT '',
	refs TEXT NOT NULL DEFAULT '',
	from_email TEXT NOT NULL DEFAULT '',
	from_name TEXT NOT NULL DEFAULT '',
	reply_to TEXT NOT NULL DEFAULT '',
	to_list TEXT NOT NULL DEFAULT '[]',            -- JSON [{name, address}]
	cc_list TEXT NOT NULL DEFAULT '[]',
	subject TEXT NOT NULL DEFAULT '',
	body_text TEXT NOT NULL DEFAULT '',
	body_html TEXT NOT NULL DEFAULT '',
	staff_id INTEGER REFERENCES staff (id),        -- who wrote it (outgoing and notes)
	status TEXT NOT NULL DEFAULT 'received' CHECK (status IN ('received', 'sent', 'failed')),
	error TEXT NOT NULL DEFAULT '',
	auth TEXT NOT NULL DEFAULT '',                 -- the receiving server's SPF/DKIM/DMARC verdict
	size INTEGER NOT NULL DEFAULT 0,
	sent_at TEXT,                                  -- Date header of incoming mail
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);
CREATE INDEX mail_messages_thread ON mail_messages (thread_id, id);
CREATE INDEX mail_messages_mid ON mail_messages (message_id);

CREATE TABLE mail_attachments (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	message_id INTEGER NOT NULL REFERENCES mail_messages (id),
	filename TEXT NOT NULL DEFAULT '',
	content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
	size INTEGER NOT NULL DEFAULT 0,
	content_id TEXT NOT NULL DEFAULT '',
	inline INTEGER NOT NULL DEFAULT 0,
	stored INTEGER NOT NULL DEFAULT 1              -- 0 = too large to keep, only listed
);
CREATE INDEX mail_attachments_message ON mail_attachments (message_id);

-- Attachment bytes, in chunks under D1's row size limit.
CREATE TABLE mail_blobs (
	attachment_id INTEGER NOT NULL REFERENCES mail_attachments (id),
	seq INTEGER NOT NULL,
	data BLOB NOT NULL,
	PRIMARY KEY (attachment_id, seq)
);

-- Senders whose mail goes straight to Spam.
CREATE TABLE mail_blocked (
	email TEXT PRIMARY KEY COLLATE NOCASE,
	created_by INTEGER REFERENCES staff (id),
	created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

INSERT INTO mailboxes (address, name, purpose, receives, send_from) VALUES
	('info@finglobecoop.com', 'FinGlobe Cooperative', 'General enquiries from the public and members', 1, 'info@mail.finglobecoop.com'),
	('success@finglobecoop.com', 'FinGlobe Member Success', 'Help for members: accounts, statements, loans and investments', 1, 'success@mail.finglobecoop.com'),
	('no-reply@finglobecoop.com', 'FinGlobe Cooperative', 'Send-only: announcements and notices that need no reply', 0, 'no-reply@mail.finglobecoop.com');
`,
	/* 5: friendlier sender names, shown as the sender in inboxes ("Success from FinGlobe Cooperative") */ `
-- Only where the name is still the one first set up, so names changed by an administrator stay.
UPDATE mailboxes SET name = 'Info from FinGlobe Cooperative' WHERE address = 'info@finglobecoop.com' AND name = 'FinGlobe Cooperative';
UPDATE mailboxes SET name = 'Success from FinGlobe Cooperative' WHERE address = 'success@finglobecoop.com' AND name = 'FinGlobe Member Success';
UPDATE mailboxes SET name = 'Notices from FinGlobe Cooperative' WHERE address = 'no-reply@finglobecoop.com' AND name = 'FinGlobe Cooperative';
`
];
