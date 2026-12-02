import type { IncomingMessage, ServerResponse } from "node:http";
import { API, type ApiError } from "../../../../shared/characterRecords.js";
import { CharacterRequestError, type CharacterService } from "./characterService.js";

const MAX_BODY_BYTES = 8 * 1024;

// The character API over plain Node HTTP, mounted beside Colyseus's own
// routes (see gameServer.ts):
//   POST   /api/guest            -> GuestResponse (development sign-in)
//   GET    /api/characters       -> CharacterSummary[]
//   POST   /api/characters       CreateCharacterRequest -> CharacterSummary
//   DELETE /api/characters/:id   -> 204
// Returns false for requests that aren't for this API.
export async function handleCharacterApi(service: CharacterService, req: IncomingMessage, res: ServerResponse): Promise<boolean> {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== API.guest && !url.pathname.startsWith(API.characters)) return false;

  // The game client is served from another origin (Vite) in development.
  // Credentials travel in a header, not cookies, so any origin is safe.
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  if (req.method === "OPTIONS") {
    res.writeHead(204).end();
    return true;
  }

  try {
    if (url.pathname === API.guest && req.method === "POST") {
      const { token, account } = await service.createGuest();
      send(res, 201, { token, accountId: account.id });
      return true;
    }

    const account = await service.authenticate(bearer(req));
    const id = url.pathname.slice(API.characters.length + 1);

    if (url.pathname === API.characters && req.method === "GET") {
      send(res, 200, await service.list(account));
    } else if (url.pathname === API.characters && req.method === "POST") {
      const body = await readJson(req);
      send(res, 201, await service.create(account, body?.name, body?.appearance));
    } else if (id && !id.includes("/") && req.method === "DELETE") {
      await service.delete(account, decodeURIComponent(id));
      res.writeHead(204).end();
    } else {
      send(res, 404, { error: "Not found." });
    }
  } catch (error) {
    if (error instanceof CharacterRequestError) {
      send(res, error.status, { error: error.message } satisfies ApiError);
    } else {
      console.error("Character API error:", error);
      send(res, 500, { error: "Something went wrong on the server." } satisfies ApiError);
    }
  }
  return true;
}

function bearer(req: IncomingMessage): string | undefined {
  const header = req.headers.authorization;
  return header?.startsWith("Bearer ") ? header.slice(7) : undefined;
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": "application/json" }).end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<Record<string, unknown> | undefined> {
  // Something upstream (e.g. Express's parser) may have read it already.
  const parsed = (req as { body?: unknown }).body;
  if (parsed && typeof parsed === "object") return parsed as Record<string, unknown>;

  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new CharacterRequestError(400, "Request too large.");
    chunks.push(chunk as Buffer);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    return value && typeof value === "object" ? value : undefined;
  } catch {
    throw new CharacterRequestError(400, "Request body isn't valid JSON.");
  }
}
