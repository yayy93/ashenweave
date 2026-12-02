import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { after, test } from "node:test";
import { CharacterRequestError, CharacterService } from "../../apps/server/src/characters/characterService.ts";
import { OnlineCharacters } from "../../apps/server/src/characters/onlineCharacters.ts";
import { MIGRATIONS, type Migration } from "../../apps/server/src/persistence/migrations.ts";
import { openStorage } from "../../apps/server/src/persistence/openStorage.ts";
import { migrate, SqliteStorage } from "../../apps/server/src/persistence/sqliteStorage.ts";
import { NameTakenError, type SavedPosition } from "../../apps/server/src/persistence/storage.ts";
import { APPEARANCE_PRESETS, DEFAULT_APPEARANCE } from "../../shared/appearance.ts";
import { characterNameProblem, MAX_CHARACTERS_PER_ACCOUNT, nameKey } from "../../shared/characterRecords.ts";

const START: SavedPosition = { mapId: "highland-village-3d", x: 40, y: 51, facing: "down" };
const folders: string[] = [];
const tempFolder = () => {
  const folder = mkdtempSync(join(tmpdir(), "ashenweave-test-"));
  folders.push(folder);
  return folder;
};
after(() => {
  for (const folder of folders) rmSync(folder, { recursive: true, force: true });
});

test("character names: letters from any script, sensible joins, no reserved names", () => {
  for (const ok of ["Makeda", "Tewodros", "Ama Kebede", "Na'od", "Ewostatewos", "ተዋበች", "Ébène-Lune"]) {
    assert.equal(characterNameProblem(ok), undefined, ok);
  }
  for (const bad of [undefined, 7, "", "Al", "A".repeat(17), "x1x", "Two  Spaces".replace("  ", " -"), "-Lead", "Trail-", "<b>Hi</b>",
    "Akilu", "Elder Akilu", "ADMIN", "Wanderer"]) {
    assert.notEqual(characterNameProblem(bad), undefined, String(bad));
  }
  assert.equal(nameKey("  Ama   KEBEDE "), "ama kebede");
});

test("migrations run once, in order, and refuse a newer database", () => {
  const db = new DatabaseSync(":memory:");
  assert.deepEqual(migrate(db, MIGRATIONS), MIGRATIONS.map((m) => m.version));
  assert.deepEqual(migrate(db, MIGRATIONS), [], "already up to date");

  const extra: Migration[] = [...MIGRATIONS, { version: 99, name: "test", sql: "CREATE TABLE extra (id INTEGER)" }];
  assert.deepEqual(migrate(db, extra), [99]);
  assert.throws(() => migrate(db, MIGRATIONS), /newer than this server/);
});

test("a failing migration is rolled back completely", () => {
  const db = new DatabaseSync(":memory:");
  migrate(db, MIGRATIONS);
  const next = MIGRATIONS.at(-1)!.version + 1;
  const broken: Migration[] = [...MIGRATIONS, { version: next, name: "broken", sql: "CREATE TABLE half (id INTEGER); SELECT * FROM missing_table;" }];
  assert.throws(() => migrate(db, broken), new RegExp(`Migration ${next} \\(broken\\) failed`));
  assert.equal(db.prepare("SELECT name FROM sqlite_master WHERE name = 'half'").get(), undefined);
  assert.equal((db.prepare("SELECT MAX(version) v FROM schema_migrations").get() as { v: number }).v, MIGRATIONS.at(-1)!.version);
});

test("storage: accounts, characters, positions and discoveries", async () => {
  const storage = new SqliteStorage(":memory:");
  const account = await storage.createGuestAccount("hash-a");
  assert.equal((await storage.accountForToken("hash-a"))?.id, account.id);
  assert.equal(await storage.accountForToken("hash-b"), undefined);

  const created = await storage.createCharacter({ accountId: account.id, name: "Makeda", appearance: DEFAULT_APPEARANCE, position: START });
  await assert.rejects(storage.createCharacter({ accountId: account.id, name: "MAKEDA", appearance: DEFAULT_APPEARANCE, position: START }), NameTakenError);

  await storage.savePosition(created.id, { mapId: "travel-test-east", x: 3.5, y: 7.25, facing: "left" });
  const loaded = await storage.getCharacter(created.id);
  assert.deepEqual([loaded?.mapId, loaded?.x, loaded?.y, loaded?.facing], ["travel-test-east", 3.5, 7.25, "left"]);
  assert.deepEqual(loaded?.appearance, DEFAULT_APPEARANCE);

  assert.equal(await storage.addDiscovery(created.id, "region", "watchtower-highlands"), true);
  assert.equal(await storage.addDiscovery(created.id, "region", "watchtower-highlands"), false, "only once");
  assert.equal((await storage.listDiscoveries(created.id)).length, 1);

  // Another account can't delete it; its owner can, along with its progress.
  const other = await storage.createGuestAccount("hash-c");
  assert.equal(await storage.deleteCharacter(other.id, created.id), false);
  assert.equal(await storage.deleteCharacter(account.id, created.id), true);
  assert.equal(await storage.getCharacter(created.id), undefined);
  assert.equal((await storage.listDiscoveries(created.id)).length, 0);
  await storage.close();
});

test("stored appearances that no longer validate fall back field by field", async () => {
  const folder = tempFolder();
  const path = join(folder, "a.sqlite");
  const storage = new SqliteStorage(path);
  const account = await storage.createGuestAccount("h");
  const created = await storage.createCharacter({ accountId: account.id, name: "Ayana", appearance: APPEARANCE_PRESETS.trader, position: START });
  await storage.close();

  const raw = new DatabaseSync(path);
  // As if an option were removed, and a field added later were missing.
  raw.prepare("UPDATE characters SET appearance = ? WHERE id = ?").run(JSON.stringify({ ...APPEARANCE_PRESETS.trader, hair: "removed-style", offHand: undefined }), created.id);
  raw.close();

  const reopened = new SqliteStorage(path);
  assert.deepEqual((await reopened.getCharacter(created.id))?.appearance, DEFAULT_APPEARANCE);
  await reopened.close();
});

test("data survives a restart, and the existing database is backed up before migrating", async () => {
  const dataDir = tempFolder();
  const first = await openStorage({ dataDir, keepBackups: 3 });
  const account = await first.storage.createGuestAccount("h");
  await first.storage.createCharacter({ accountId: account.id, name: "Dawit", appearance: DEFAULT_APPEARANCE, position: START });
  assert.equal(existsSync(join(dataDir, "backups")), false, "nothing to back up the first time");
  await first.storage.close();

  for (let i = 0; i < 5; i++) {
    const again = await openStorage({ dataDir, keepBackups: 3, routineIntervalMs: 0 });
    assert.equal((await again.storage.listCharacters(account.id))[0]?.name, "Dawit");
    await again.storage.close();
  }
  const backups = readdirSync(join(dataDir, "backups"));
  assert.equal(backups.length, 3, `kept ${backups.join(", ")}`);

  // A backup is a complete, openable database.
  const copy = new SqliteStorage(join(dataDir, "backups", backups.at(-1)!));
  assert.equal((await copy.listCharacters(account.id))[0]?.name, "Dawit");
  await copy.close();

  // Restarts within the routine interval take no backup and delete none
  // (a development server restarts on every code change).
  const quiet = await openStorage({ dataDir, keepBackups: 3 });
  await quiet.storage.close();
  assert.deepEqual(readdirSync(join(dataDir, "backups")).sort(), [...backups].sort());

  // Unrelated files in the folder are left alone.
  writeFileSync(join(dataDir, "backups", "notes.txt"), "keep me");
  const last = await openStorage({ dataDir, keepBackups: 3 });
  await last.backupNow();
  assert.ok(readdirSync(join(dataDir, "backups")).includes("notes.txt"));
  await last.storage.close();
});

test("a database that needs migrating is backed up first, and that backup is never pruned", async () => {
  const dataDir = tempFolder();
  mkdirSync(dataDir, { recursive: true });
  // An old database: only the first migration applied.
  const old = new SqliteStorage(join(dataDir, "ashenweave.sqlite"), MIGRATIONS.slice(0, 1));
  await old.close();
  const opened = await openStorage({ dataDir, keepBackups: 1, routineIntervalMs: 0 });
  for (let i = 0; i < 3; i++) await opened.backupNow();
  const names = readdirSync(join(dataDir, "backups"));
  assert.ok(names.some((n) => n.endsWith("-premigration-v1.sqlite")), names.join(", "));
  assert.equal(names.filter((n) => !n.includes("premigration")).length, 1, "routine backups pruned to the limit");
  await opened.storage.close();
});

test("character service: validation, ownership, limits and guest sign-in", async () => {
  const storage = new SqliteStorage(":memory:");
  const service = new CharacterService(storage, START);
  const { token, account } = await service.createGuest();
  assert.equal((await service.authenticate(token)).id, account.id);
  await assert.rejects(service.authenticate("not-a-real-token-at-all"), (e: unknown) => e instanceof CharacterRequestError && e.status === 401);

  const rejects = (promise: Promise<unknown>, status: number) =>
    assert.rejects(promise, (e: unknown) => e instanceof CharacterRequestError && e.status === status);
  await rejects(service.create(account, "Akilu", DEFAULT_APPEARANCE), 400);
  await rejects(service.create(account, "Selam", { ...DEFAULT_APPEARANCE, outfit: "plate-armour" }), 400);

  const selam = await service.create(account, "  Selam ", { ...DEFAULT_APPEARANCE, hairColor: "#AABBCC", extra: "ignored" } as never);
  assert.equal(selam.name, "Selam");
  assert.equal(selam.appearance.hairColor, "#aabbcc");
  assert.equal("extra" in selam.appearance, false);
  assert.deepEqual([selam.mapId, selam.x, selam.y], [START.mapId, START.x, START.y]);

  const other = await service.createGuest();
  await rejects(service.create(other.account, "selam", DEFAULT_APPEARANCE), 409);
  await rejects(service.characterForPlay(other.token, selam.id), 403);
  await rejects(service.delete(other.account, selam.id), 404);
  assert.equal((await service.characterForPlay(token, selam.id)).name, "Selam");

  for (let i = 1; i < MAX_CHARACTERS_PER_ACCOUNT; i++) await service.create(account, `Hero ${"abcdefgh"[i]}`, DEFAULT_APPEARANCE);
  await rejects(service.create(account, "One Too Many", DEFAULT_APPEARANCE), 409);
  assert.equal((await service.list(account)).length, MAX_CHARACTERS_PER_ACCOUNT);
  await storage.close();
});

test("a saved character can be online once at a time, travellers counted per room", () => {
  const online = new OnlineCharacters();
  online.enter("c");
  online.enter("c"); // arrives at the destination before leaving the origin
  online.leave("c");
  assert.equal(online.isOnline("c"), true);
  online.leave("c");
  assert.equal(online.isOnline("c"), false);
});
