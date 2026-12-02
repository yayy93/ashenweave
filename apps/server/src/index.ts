import { dirname, join, resolve } from "node:path";
import { SERVER_PORT } from "../../../shared/protocol.js";
import { createGameServer } from "./gameServer.js";

// Characters are saved with Node's built-in SQLite, which needs Node 24.
const [major] = process.versions.node.split(".").map(Number);
if (major < 24) {
  console.error(`Ashenweave's server needs Node 24 or newer (this is ${process.version}), for its built-in SQLite.`);
  console.error("Check with `node --version`; see docs/PERSISTENCE.md.");
  process.exit(1);
}

async function main(): Promise<void> {
  const { openStorage } = await import("./persistence/openStorage.js");

  // Development database: apps/server/data/ (not committed). DATA_DIR moves it.
  const dataDir = resolve(process.env.DATA_DIR ?? join(dirname(__filename), "../data"));
  const { storage, backupNow } = await openStorage({ dataDir });
  console.log(`Characters saved in ${join(dataDir, "ashenweave.sqlite")} (schema v${storage.schemaVersion})`);

  // Development only: e.g. SIMULATE_LATENCY_MS=150 npm run dev
  const gameServer = createGameServer({
    simulatedLatencyMs: Number(process.env.SIMULATE_LATENCY_MS ?? 0),
    storage,
  });

  // A backup every six hours while running, on top of the one at startup.
  const backups = setInterval(() => {
    backupNow().then((path) => console.log(`Backed up to ${path}`), (error) => console.error("Backup failed:", error));
  }, 6 * 60 * 60 * 1000);
  backups.unref();

  gameServer.onShutdown(async () => {
    clearInterval(backups);
    await storage.close();
  });

  // Development: PORT=2571 runs a second server beside the usual one.
  const port = Number(process.env.PORT ?? SERVER_PORT);
  await gameServer.listen(port);
  console.log(`Ashenweave server listening on http://localhost:${port}`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
