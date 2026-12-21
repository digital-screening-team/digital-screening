PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  recovery TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS measurements (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  request_id TEXT NOT NULL,
  level INTEGER NOT NULL CHECK(level BETWEEN 0 AND 10),
  created_at TEXT NOT NULL,
  PRIMARY KEY(account_id, request_id)
);

CREATE TABLE IF NOT EXISTS game (
  id TEXT PRIMARY KEY, name TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS membership (
  account INTEGER NOT NULL REFERENCES accounts(id),
  game_id TEXT NOT NULL REFERENCES game(id),
  role TEXT NOT NULL CHECK(role IN ('participant','organizer')),
  PRIMARY KEY(account,game_id,role)
);
CREATE TABLE IF NOT EXISTS administrators (
  account INTEGER PRIMARY KEY REFERENCES accounts(id)
);
