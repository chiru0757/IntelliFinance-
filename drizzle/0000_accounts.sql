CREATE TABLE accounts (name TEXT PRIMARY KEY, salt TEXT NOT NULL, digest TEXT NOT NULL, recovery TEXT NOT NULL, otp TEXT, customer TEXT, owner TEXT NOT NULL, failures INTEGER DEFAULT 0, retry INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE books (owner TEXT PRIMARY KEY, data TEXT, previous TEXT, version INTEGER DEFAULT 0);
--> statement-breakpoint
CREATE TABLE sessions (token TEXT PRIMARY KEY, name TEXT NOT NULL, device TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, pending TEXT);
--> statement-breakpoint
CREATE INDEX sessions_name ON sessions(name);
