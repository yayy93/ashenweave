import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { DEFAULT_APPEARANCE, isAppearance, type Appearance } from "../../../../shared/appearance.js";
import { nameKey } from "../../../../shared/characterRecords.js";
import { FACINGS, type Facing } from "../../../../shared/facing.js";
import type { QuestState } from "../../../../shared/quests.js";
import { MIGRATIONS, type Migration } from "./migrations.js";
import {
  NameTakenError,
  type Account,
  type CharacterRecord,
  type Discovery,
  type GameStorage,
  type NewCharacter,
  type SavedPosition,
} from "./storage.js";

type Row = Record<string, string | number | null>;

const now = () => new Date().toISOString();

// Stored appearances are re-checked on the way out: an option removed from
// shared/appearance.ts falls back to the default rather than breaking the
// character, and options added later get their default value.
function readAppearance(json: string): Appearance {
  try {
    const merged = { ...DEFAULT_APPEARANCE, ...JSON.parse(json) };
    if (isAppearance(merged)) return merged;
  } catch {
    // fall through
  }
  return { ...DEFAULT_APPEARANCE };
}

function readStringList(value: unknown): string[] {
  try {
    const list = JSON.parse(String(value ?? "[]"));
    return Array.isArray(list) ? list.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function readFacing(value: unknown): Facing {
  return FACINGS.includes(value as Facing) ? (value as Facing) : "down";
}

function toCharacter(row: Row): CharacterRecord {
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    name: String(row.name),
    appearance: readAppearance(String(row.appearance)),
    mapId: String(row.map_id),
    x: Number(row.x),
    y: Number(row.y),
    facing: readFacing(row.facing),
    coins: Number(row.coins ?? 0),
    xp: Number(row.xp ?? 0),
    createdAt: String(row.created_at),
    lastPlayedAt: row.last_played_at === null ? null : String(row.last_played_at),
  };
}

// Local-development storage on Node's built-in SQLite (Node 24+). One file,
// opened in WAL mode so backups and reads don't block the game loop for
// long. Queries are synchronous underneath; the async interface is what a
// networked database will need.
export class SqliteStorage implements GameStorage {
  private readonly db: DatabaseSync;

  // `path` is a file, or ":memory:" for tests.
  constructor(path: string, migrations: readonly Migration[] = MIGRATIONS) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000;");
    if (path !== ":memory:") this.db.exec("PRAGMA journal_mode = WAL;");
    migrate(this.db, migrations);
  }

  get schemaVersion(): number {
    return currentVersion(this.db);
  }

  async createGuestAccount(tokenHash: string): Promise<Account> {
    const account: Account = { id: randomUUID(), kind: "guest", createdAt: now() };
    this.transaction(() => {
      this.db.prepare("INSERT INTO accounts (id, kind, created_at) VALUES (?, ?, ?)").run(account.id, account.kind, account.createdAt);
      this.db.prepare("INSERT INTO auth_tokens (token_hash, account_id, created_at) VALUES (?, ?, ?)").run(tokenHash, account.id, account.createdAt);
    });
    return account;
  }

  async accountForToken(tokenHash: string): Promise<Account | undefined> {
    const row = this.db.prepare(
      "SELECT a.id, a.kind, a.created_at FROM auth_tokens t JOIN accounts a ON a.id = t.account_id WHERE t.token_hash = ?",
    ).get(tokenHash) as Row | undefined;
    if (!row) return undefined;
    this.db.prepare("UPDATE auth_tokens SET last_used_at = ? WHERE token_hash = ?").run(now(), tokenHash);
    return { id: String(row.id), kind: "guest", createdAt: String(row.created_at) };
  }

  async listCharacters(accountId: string): Promise<CharacterRecord[]> {
    const rows = this.db.prepare("SELECT * FROM characters WHERE account_id = ? ORDER BY created_at").all(accountId) as Row[];
    return rows.map(toCharacter);
  }

  async countCharacters(accountId: string): Promise<number> {
    const row = this.db.prepare("SELECT COUNT(*) AS n FROM characters WHERE account_id = ?").get(accountId) as Row;
    return Number(row.n);
  }

  async getCharacter(characterId: string): Promise<CharacterRecord | undefined> {
    const row = this.db.prepare("SELECT * FROM characters WHERE id = ?").get(characterId) as Row | undefined;
    return row ? toCharacter(row) : undefined;
  }

  async createCharacter(character: NewCharacter): Promise<CharacterRecord> {
    const record: CharacterRecord = {
      id: randomUUID(),
      accountId: character.accountId,
      name: character.name,
      appearance: character.appearance,
      ...character.position,
      coins: 0,
      xp: 0,
      createdAt: now(),
      lastPlayedAt: null,
    };
    try {
      this.db.prepare(`
        INSERT INTO characters (id, account_id, name, name_key, appearance, map_id, x, y, facing, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(record.id, record.accountId, record.name, nameKey(record.name), JSON.stringify(record.appearance),
        record.mapId, record.x, record.y, record.facing, record.createdAt);
    } catch (error) {
      if (String(error).includes("UNIQUE constraint failed: characters.name_key")) throw new NameTakenError(record.name);
      throw error;
    }
    return record;
  }

  async deleteCharacter(accountId: string, characterId: string): Promise<boolean> {
    const result = this.db.prepare("DELETE FROM characters WHERE id = ? AND account_id = ?").run(characterId, accountId);
    return Number(result.changes) > 0;
  }

  async savePosition(characterId: string, position: SavedPosition): Promise<void> {
    this.db.prepare("UPDATE characters SET map_id = ?, x = ?, y = ?, facing = ? WHERE id = ?")
      .run(position.mapId, position.x, position.y, position.facing, characterId);
  }

  async markPlayed(characterId: string): Promise<void> {
    this.db.prepare("UPDATE characters SET last_played_at = ? WHERE id = ?").run(now(), characterId);
  }

  async addDiscovery(characterId: string, kind: Discovery["kind"], placeId: string): Promise<boolean> {
    const result = this.db.prepare(
      "INSERT OR IGNORE INTO discoveries (character_id, kind, place_id, discovered_at) VALUES (?, ?, ?, ?)",
    ).run(characterId, kind, placeId, now());
    return Number(result.changes) > 0;
  }

  async listDiscoveries(characterId: string): Promise<Discovery[]> {
    const rows = this.db.prepare(
      "SELECT kind, place_id, discovered_at FROM discoveries WHERE character_id = ? ORDER BY discovered_at, place_id",
    ).all(characterId) as Row[];
    return rows.map((row) => ({ kind: row.kind === "region" ? "region" : "location", placeId: String(row.place_id), discoveredAt: String(row.discovered_at) }));
  }

  async listQuests(characterId: string): Promise<QuestState[]> {
    const rows = this.db.prepare("SELECT quest_id, status, step_id, count, found FROM quest_progress WHERE character_id = ? ORDER BY updated_at").all(characterId) as Row[];
    return rows.map((row) => ({
      questId: String(row.quest_id), status: row.status === "completed" ? "completed" : "active", stepId: String(row.step_id), count: Number(row.count),
      found: readStringList(row.found),
    }));
  }

  async saveQuest(characterId: string, state: QuestState): Promise<void> {
    this.db.prepare(`
      INSERT INTO quest_progress (character_id, quest_id, status, step_id, count, found, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (character_id, quest_id) DO UPDATE SET status = excluded.status, step_id = excluded.step_id, count = excluded.count, found = excluded.found, updated_at = excluded.updated_at
    `).run(characterId, state.questId, state.status, state.stepId, state.count, JSON.stringify(state.found ?? []), now());
  }

  async listUnlocks(characterId: string): Promise<{ kind: string; id: string }[]> {
    const rows = this.db.prepare("SELECT kind, unlock_id FROM unlocks WHERE character_id = ? ORDER BY unlocked_at").all(characterId) as Row[];
    return rows.map((row) => ({ kind: String(row.kind), id: String(row.unlock_id) }));
  }

  async addUnlock(characterId: string, kind: string, id: string): Promise<boolean> {
    const result = this.db.prepare("INSERT OR IGNORE INTO unlocks (character_id, kind, unlock_id, unlocked_at) VALUES (?, ?, ?, ?)").run(characterId, kind, id, now());
    return Number(result.changes) > 0;
  }

  async addRewards(characterId: string, coins: number, xp: number): Promise<{ coins: number; xp: number }> {
    this.db.prepare("UPDATE characters SET coins = coins + ?, xp = xp + ? WHERE id = ?").run(Math.max(0, Math.floor(coins)), Math.max(0, Math.floor(xp)), characterId);
    const row = this.db.prepare("SELECT coins, xp FROM characters WHERE id = ?").get(characterId) as Row | undefined;
    return { coins: Number(row?.coins ?? 0), xp: Number(row?.xp ?? 0) };
  }

  async listItems(characterId: string): Promise<Record<string, number>> {
    const rows = this.db.prepare("SELECT item_id, count FROM inventory WHERE character_id = ? ORDER BY item_id").all(characterId) as Row[];
    return Object.fromEntries(rows.map((row) => [String(row.item_id), Number(row.count)]));
  }

  async changeItems(characterId: string, items: Record<string, number>, coins = 0): Promise<boolean> {
    let ok = true;
    this.transaction(() => {
      const have = this.db.prepare("SELECT count FROM inventory WHERE character_id = ? AND item_id = ?");
      for (const [item, delta] of Object.entries(items)) {
        const now = Number((have.get(characterId, item) as Row | undefined)?.count ?? 0) + Math.trunc(delta);
        if (now < 0) { ok = false; return; }
        if (now === 0) this.db.prepare("DELETE FROM inventory WHERE character_id = ? AND item_id = ?").run(characterId, item);
        else this.db.prepare("INSERT INTO inventory (character_id, item_id, count) VALUES (?, ?, ?) ON CONFLICT (character_id, item_id) DO UPDATE SET count = excluded.count").run(characterId, item, now);
      }
      if (coins) {
        const row = this.db.prepare("SELECT coins FROM characters WHERE id = ?").get(characterId) as Row | undefined;
        const after = Number(row?.coins ?? 0) + Math.trunc(coins);
        if (after < 0) { ok = false; return; }
        this.db.prepare("UPDATE characters SET coins = ? WHERE id = ?").run(after, characterId);
      }
    }, () => !ok);
    return ok;
  }

  async listEquipment(characterId: string): Promise<Record<string, string>> {
    const rows = this.db.prepare("SELECT slot, item_id FROM equipment WHERE character_id = ?").all(characterId) as Row[];
    return Object.fromEntries(rows.map((row) => [String(row.slot), String(row.item_id)]));
  }

  async setEquipment(characterId: string, slot: string, itemId: string | null): Promise<void> {
    if (itemId === null) this.db.prepare("DELETE FROM equipment WHERE character_id = ? AND slot = ?").run(characterId, slot);
    else this.db.prepare("INSERT INTO equipment (character_id, slot, item_id) VALUES (?, ?, ?) ON CONFLICT (character_id, slot) DO UPDATE SET item_id = excluded.item_id").run(characterId, slot, itemId);
  }

  async backup(path: string): Promise<void> {
    mkdirSync(dirname(path), { recursive: true });
    await backup(this.db, path);
  }

  async close(): Promise<void> {
    if (this.db.isOpen) this.db.close();
  }

  // `abandon`: checked after the work; true rolls it back instead.
  private transaction(work: () => void, abandon: () => boolean = () => false): void {
    this.db.exec("BEGIN");
    try {
      work();
      this.db.exec(abandon() ? "ROLLBACK" : "COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }
}

function currentVersion(db: DatabaseSync): number {
  const row = db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as Row;
  return Number(row.v ?? 0);
}

// Applies every migration newer than the database, each in its own
// transaction. A database from a newer build is refused rather than
// guessed at.
export function migrate(db: DatabaseSync, migrations: readonly Migration[]): number[] {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, name TEXT NOT NULL, applied_at TEXT NOT NULL)");
  const from = currentVersion(db);
  const latest = migrations.at(-1)?.version ?? 0;
  if (from > latest) throw new Error(`The database is at schema version ${from}, newer than this server (${latest}). Update the server.`);

  const applied: number[] = [];
  for (const migration of migrations) {
    if (migration.version <= from) continue;
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)").run(migration.version, migration.name, now());
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      throw new Error(`Migration ${migration.version} (${migration.name}) failed: ${error instanceof Error ? error.message : error}`);
    }
    applied.push(migration.version);
  }
  return applied;
}
