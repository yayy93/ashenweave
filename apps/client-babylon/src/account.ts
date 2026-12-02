import { isAppearance } from "../../../shared/appearance";
import { API, type ApiError, type CharacterSummary, type CreateCharacterRequest, type GuestResponse } from "../../../shared/characterRecords";
import { SERVER_PORT } from "../../../shared/protocol";
import { LOCATIONS, placeName, regionOfMap, type LocationDefinition } from "../../../shared/regions";

const portParam = new URLSearchParams(window.location.search).get("serverPort");
const SERVER = `http://${window.location.hostname || "localhost"}:${portParam && /^\d{2,5}$/.test(portParam) ? portParam : SERVER_PORT}`;
const TOKEN_KEY = "ashenweave.guestToken";

// A request the server refused, with its explanation for the player.
export class AccountError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

// The player's development sign-in and their characters, through the
// server's character API. The guest token lives in this browser only;
// clearing site data loses access to its characters (real accounts will
// replace this before public play).
export class Account {
  private constructor(readonly token: string) {}

  static async signIn(): Promise<Account> {
    let token: string | null = null;
    try {
      token = localStorage.getItem(TOKEN_KEY);
    } catch {
      // Storage blocked: a fresh guest each visit.
    }
    if (token) {
      const account = new Account(token);
      try {
        await account.characters();
        return account;
      } catch (error) {
        // A token the server no longer knows (e.g. a reset database).
        if (!(error instanceof AccountError) || error.status !== 401) throw error;
      }
    }
    const guest = await request<GuestResponse>("POST", API.guest);
    try {
      localStorage.setItem(TOKEN_KEY, guest.token);
    } catch {
      // As above.
    }
    return new Account(guest.token);
  }

  async characters(): Promise<CharacterSummary[]> {
    const list = await request<CharacterSummary[]>("GET", API.characters, this.token);
    // Network input: drop anything that doesn't look like a character.
    return list.filter((c) => typeof c.id === "string" && typeof c.name === "string" && isAppearance(c.appearance));
  }

  create(character: CreateCharacterRequest): Promise<CharacterSummary> {
    return request<CharacterSummary>("POST", API.characters, this.token, character);
  }

  async delete(id: string): Promise<void> {
    await request<void>("DELETE", `${API.characters}/${encodeURIComponent(id)}`, this.token);
  }
}

async function request<T>(method: string, path: string, token?: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(SERVER + path, {
      method,
      headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body ? { "content-type": "application/json" } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new AccountError(0, "The realm can't be reached. Is the game server running?");
  }
  const text = await response.text();
  const data = text ? JSON.parse(text) : undefined;
  if (!response.ok) throw new AccountError(response.status, (data as ApiError | undefined)?.error ?? `Request failed (${response.status})`);
  return data as T;
}

// Where a character was last seen, in words.
export function whereabouts(character: CharacterSummary): string {
  const whole = (Object.values(LOCATIONS) as LocationDefinition[]).find((l) => l.mapId === character.mapId && !l.area);
  if (whole) return whole.displayName;
  const latest = [...character.discoveries].reverse().find((d) => d.kind === "location");
  return (latest && placeName("location", latest.id)) ?? regionOfMap(character.mapId)?.displayName ?? "Unknown lands";
}
