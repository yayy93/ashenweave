import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { backup, DatabaseSync } from "node:sqlite";
import { MIGRATIONS } from "./migrations.js";
import { SqliteStorage } from "./sqliteStorage.js";

export type StorageOptions = {
  // Folder for the database and its backups.
  dataDir: string;
  // Routine backups kept; older routine ones are deleted. Backups taken
  // before a migration are never deleted.
  keepBackups?: number;
  // A routine backup on start only if the newest is older than this (a
  // development server restarts on every code change; backing up and
  // pruning each time would soon rotate every older backup away).
  routineIntervalMs?: number;
};

const SIX_HOURS = 6 * 60 * 60 * 1000;

export const DATABASE_FILE = "ashenweave.sqlite";
// ashenweave-<UTC time to the millisecond>-<sequence>.sqlite: sorting the
// names sorts the backups oldest first.
const BACKUP_PATTERN = /^ashenweave-\d{8}T\d{9}Z-\d{3}\.sqlite$/;

let lastStamp = "";
let sequence = 0;
// `tag`: a suffix outside the routine pattern (e.g. "premigration-v4"), so
// pruning never touches it.
function backupName(tag?: string): string {
  const stamp = new Date().toISOString().replace(/[-:.]/g, "");
  sequence = stamp === lastStamp ? sequence + 1 : 0;
  lastStamp = stamp;
  return `ashenweave-${stamp}-${String(sequence).padStart(3, "0")}${tag ? `-${tag}` : ""}.sqlite`;
}

// When the newest routine backup was taken (from its name), if any.
function newestRoutine(folder: string): number | undefined {
  if (!existsSync(folder)) return undefined;
  const newest = readdirSync(folder).filter((name) => BACKUP_PATTERN.test(name)).sort().at(-1);
  const m = newest?.match(/^ashenweave-(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(\d{3})Z/);
  return m ? Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6], +m[7]) : undefined;
}

function schemaVersion(db: DatabaseSync): number {
  try {
    return Number((db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number | null }).v ?? 0);
  } catch {
    return 0;
  }
}

export type OpenedStorage = {
  storage: SqliteStorage;
  // Writes a backup of the live database; returns its path.
  backupNow(): Promise<string>;
};

// Opens the development database. An existing database is backed up before
// any migration touches it (kept for good), so a failed or unwanted
// migration can be undone by restoring that backup (stop the server, copy
// it over ashenweave.sqlite). Otherwise a routine backup is taken at most
// every few hours, and only the newest routine backups are kept.
export async function openStorage(options: StorageOptions): Promise<OpenedStorage> {
  const path = join(options.dataDir, DATABASE_FILE);
  const folder = join(options.dataDir, "backups");
  const keep = options.keepBackups ?? 10;

  const backupTo = async (db: DatabaseSync | SqliteStorage, tag?: string): Promise<string> => {
    mkdirSync(folder, { recursive: true });
    const target = join(folder, backupName(tag));
    if (db instanceof SqliteStorage) await db.backup(target);
    else await backup(db, target);
    prune(folder, keep);
    return target;
  };

  if (existsSync(path)) {
    const raw = new DatabaseSync(path);
    try {
      const latest = MIGRATIONS.at(-1)?.version ?? 0;
      const version = schemaVersion(raw);
      const last = newestRoutine(folder);
      if (version < latest) await backupTo(raw, `premigration-v${version}`);
      else if (last === undefined || Date.now() - last >= (options.routineIntervalMs ?? SIX_HOURS)) await backupTo(raw);
    } finally {
      raw.close();
    }
  }
  const storage = new SqliteStorage(path);
  return { storage, backupNow: () => backupTo(storage) };
}

function prune(folder: string, keep: number): void {
  const files = readdirSync(folder).filter((name) => BACKUP_PATTERN.test(name)).sort();
  for (const old of files.slice(0, Math.max(0, files.length - keep))) rmSync(join(folder, old));
}
