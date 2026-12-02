# Characters and persistence (Stage 5)

**Status:** working in development. Guest sign-in only; **not safe for public
play** until real accounts exist (see "Before public play").

## What exists

| Feature | Where |
|---|---|
| Main menu, character selection and character creation over a lit 3D preview (turn by dragging, zoom to the face, Stand / Walk / Strike / Speak) | `apps/client-babylon/src/frontend/` |
| Naming rules: 3 to 16 letters from any script, single spaces, apostrophes or hyphens between words; reserved names (the village's NPCs, staff words); unique regardless of case | `shared/characterRecords.ts` |
| Appearance options shown only where artwork exists; the option list is data (`OPTION_TABS`) | `apps/client-babylon/src/frontend/appearanceOptions.ts`, `shared/appearance.ts` |
| Guest identity: a random token kept in the browser; the server stores only its SHA-256 | `apps/server/src/characters/characterService.ts` |
| Character API (HTTP on the game server's port) | `apps/server/src/characters/characterApi.ts` |
| Saved characters joining the world: ownership checked, one session per character, spawn at the saved position | `apps/server/src/rooms/AshenweaveRoom.ts` |
| Position saving: on leaving, every 15 s, and at the destination when travelling between maps | same |
| Discovered regions and locations, saved per character and announced in game | same, and `shared/regions.ts` |
| Appearance synchronised to every player (`Player.appearance`, JSON validated on both sides) | `apps/server/src/schema.ts`, `src/net/GameConnection.ts` |
| Storage interface, SQLite implementation, migrations, backups | `apps/server/src/persistence/` |

The Phaser client and preset characters (`?character=`) still work: a join
without a saved character plays an unsaved preset, as before.

## Data model

Authentication is kept apart from character identity:

```
accounts (id, kind, created_at)
  └─ auth_tokens (token_hash → account)         how someone signs in
  └─ characters (id, name, name_key UNIQUE, appearance JSON, map_id, x, y, facing, …)
       └─ discoveries (kind: region | location, place_id, discovered_at)
```

Replacing guest sign-in with real accounts adds credential tables beside
`auth_tokens`; characters don't change.

## Character API

| Request | Result |
|---|---|
| `POST /api/guest` | `{ token, accountId }`, a new development identity |
| `GET /api/characters` | The account's characters, with discoveries |
| `POST /api/characters` `{ name, appearance }` | The new character (400 bad name or appearance, 409 name taken or limit of 6 reached) |
| `DELETE /api/characters/:id` | 204, or 404 if it isn't the account's |

Everything except `/api/guest` needs `Authorization: Bearer <token>`. To play,
the client joins the map's room with `{ authToken, characterRecordId }`.

## Storage

- **Interface:** `GameStorage` (`persistence/storage.ts`). It is async throughout, so a PostgreSQL implementation can replace SQLite without changing callers.
- **Development database:** `apps/server/data/ashenweave.sqlite`. It uses Node's built-in `node:sqlite` in WAL mode, is git-ignored, and `DATA_DIR` moves it.
- **Migrations:** `persistence/migrations.ts`, an ordered list applied at startup.
  - Each migration runs in a transaction and is recorded in `schema_migrations`.
  - A failed migration rolls back completely.
  - A database newer than the server is refused.
  - Never edit a shipped migration; add a new one.
- **Backups:**
  - The existing database is copied to `data/backups/` before migrations run, and again every six hours while the server runs.
  - The newest 10 are kept.
  - To restore: stop the server, then copy a backup over `ashenweave.sqlite`.
- **Stored appearances** are re-validated when read. A removed option falls back to the default, and options added later get their default value.

## Node 24

`node:sqlite` needs Node 22.5 or newer; the project requires **Node 24**.

- **Checks run:** with Node 24.13.0 and SQLite 3.50.4, opening, WAL mode, transactions, `backup()`, unique constraints and cascading deletes all work.
- **Experimental warning:** Node still prints an `ExperimentalWarning` for SQLite. It is harmless for development, and it is one reason production should use PostgreSQL.
- **Older Node:** the server stops at startup with a clear message on older Node, and the tests need Node 24 too.

On this Mac, Homebrew's `node@20` comes first on `PATH`, while Node 24 is
installed at `/usr/local/bin/node`. Either change the order (for example
`brew unlink node@20`, or put `/usr/local/bin` first in `~/.zshrc`), or run
commands as `PATH=/usr/local/bin:$PATH npm run dev`.

## Tests

- `tests/unit/persistence.test.ts` covers:
  - name rules;
  - migrations: order, idempotency, rollback, refusing a newer database;
  - storage: accounts, characters, positions, discoveries, cascading deletes;
  - appearance fallback;
  - restart survival, backups and pruning;
  - service rules: validation, ownership, limits.
- `tests/integration/persistence.test.ts` runs against a real server:
  - the HTTP API;
  - joining as a saved character, and others seeing its name and appearance;
  - discoveries;
  - one session per character;
  - saving on leave and restoring on rejoin;
  - falling back when the saved spot is now blocked;
  - saving across map travel.

## Before public play

- **Real accounts:** passwords with a slow hash, or OAuth, plus email verification. Guest tokens are a development convenience: anyone holding the token is the account.
- **HTTPS and WSS.** Restrict CORS to the game's own origin.
- **Rate limits:** on creating guests and characters, and on joins.
- **Name moderation:** a word filter and a reporting path.
- **PostgreSQL:** a second `GameStorage` implementation, with backups run by the hosting.
- **More than one server process:** shared presence and travel tickets (for example Redis).
