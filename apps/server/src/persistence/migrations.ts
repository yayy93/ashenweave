// The database schema, as an ordered list of changes. Each runs once, in a
// transaction, and is recorded in schema_migrations, so any older database
// is brought up to date at startup. Never edit or reorder a migration that
// has shipped: add a new one. (A PostgreSQL storage would carry its own
// dialect of the same list.)

export type Migration = { version: number; name: string; sql: string };

export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    name: "accounts and characters",
    sql: `
      CREATE TABLE accounts (
        id TEXT PRIMARY KEY,
        kind TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      -- Sign-in credentials, kept apart from accounts so other kinds
      -- (passwords, OAuth) can be added without changing characters.
      CREATE TABLE auth_tokens (
        token_hash TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        created_at TEXT NOT NULL,
        last_used_at TEXT
      );
      CREATE INDEX auth_tokens_account ON auth_tokens(account_id);

      CREATE TABLE characters (
        id TEXT PRIMARY KEY,
        account_id TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        name TEXT NOT NULL,
        -- Lower-cased name: keeps names unique regardless of case.
        name_key TEXT NOT NULL UNIQUE,
        -- JSON (shared/appearance.ts), validated before it is written.
        appearance TEXT NOT NULL,
        map_id TEXT NOT NULL,
        x REAL NOT NULL,
        y REAL NOT NULL,
        facing TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_played_at TEXT
      );
      CREATE INDEX characters_account ON characters(account_id);

      CREATE TABLE discoveries (
        character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        place_id TEXT NOT NULL,
        discovered_at TEXT NOT NULL,
        PRIMARY KEY (character_id, kind, place_id)
      );
    `,
  },
  {
    version: 2,
    name: "quests and rewards",
    sql: `
      ALTER TABLE characters ADD COLUMN coins INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE characters ADD COLUMN xp INTEGER NOT NULL DEFAULT 0;

      CREATE TABLE quest_progress (
        character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        quest_id TEXT NOT NULL,
        status TEXT NOT NULL,
        step_id TEXT NOT NULL,
        count INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (character_id, quest_id)
      );
    `,
  },
  {
    version: 3,
    name: "unlocks and inspected clues",
    sql: `
      -- Persistent story unlocks (eras, gateways, rings, abilities), per
      -- character: what they may use, as opposed to where they have been.
      CREATE TABLE unlocks (
        character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        kind TEXT NOT NULL,
        unlock_id TEXT NOT NULL,
        unlocked_at TEXT NOT NULL,
        PRIMARY KEY (character_id, kind, unlock_id)
      );
      -- Clues examined within the current quest step (JSON array).
      ALTER TABLE quest_progress ADD COLUMN found TEXT NOT NULL DEFAULT '[]';
    `,
  },
  {
    version: 4,
    name: "inventory and equipment",
    sql: `
      -- What a character carries (shared/items.ts), and what they wear.
      CREATE TABLE inventory (
        character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        item_id TEXT NOT NULL,
        count INTEGER NOT NULL CHECK (count > 0),
        PRIMARY KEY (character_id, item_id)
      );
      CREATE TABLE equipment (
        character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        slot TEXT NOT NULL,
        item_id TEXT NOT NULL,
        PRIMARY KEY (character_id, slot)
      );
    `,
  },
];
