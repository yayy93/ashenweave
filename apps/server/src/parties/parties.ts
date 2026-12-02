import { randomUUID } from "node:crypto";
import { meets, type Requirement, type StoryState } from "../../../../shared/requirements.js";

export const MAX_PARTY_SIZE = 4;
const INVITE_TTL_MS = 60_000;

// A party member as the room they're in sees them.
export type MemberLink = {
  name: string;
  // Delivers a message to this member's client, wherever they are.
  send(type: string, message: unknown): void;
  story(): StoryState;
  mapId: string;
};

export type PartyView = { id: string; leader: string; members: { identity: string; name: string; mapId: string }[] };

// Parties, process-wide, so they last across map travel. Members are
// identities (a saved character ID, or "guest:<name>" for an unsaved
// player). Rooms register each member's link while they're in that room.
// Everything is decided here, server-side: clients only ask to invite,
// accept or leave.
export class Parties {
  private readonly parties = new Map<string, { id: string; leader: string; members: string[] }>();
  private readonly partyOf = new Map<string, string>();
  private readonly links = new Map<string, MemberLink>();
  private readonly invites = new Map<string, { from: string; at: number }>();

  connect(identity: string, link: MemberLink): void {
    this.links.set(identity, link);
    this.broadcast(this.partyOf.get(identity));
  }

  // The member left this room (travel or quitting). `quit`: gone from the
  // game, so they leave their party too.
  disconnect(identity: string, link: MemberLink, quit: boolean): void {
    if (this.links.get(identity) === link) this.links.delete(identity);
    if (quit) this.leave(identity);
    else this.broadcast(this.partyOf.get(identity));
  }

  invite(from: string, to: string, now: number): string | undefined {
    if (from === to) return "You can't invite yourself.";
    const party = this.view(from);
    if (party && party.members.length >= MAX_PARTY_SIZE) return "Your party is full.";
    if (this.partyOf.has(to)) return "They are already in a party.";
    const target = this.links.get(to);
    if (!target) return "They are no longer here.";
    this.invites.set(to, { from, at: now });
    target.send("party-invite", { from, name: this.links.get(from)?.name ?? "Someone" });
    return undefined;
  }

  accept(identity: string, from: unknown, now: number): string | undefined {
    const invite = this.invites.get(identity);
    if (!invite || invite.from !== from || now - invite.at > INVITE_TTL_MS) return "That invitation has expired.";
    this.invites.delete(identity);
    if (this.partyOf.has(identity)) return "You are already in a party.";
    let partyId = this.partyOf.get(invite.from);
    if (!partyId) {
      partyId = randomUUID();
      this.parties.set(partyId, { id: partyId, leader: invite.from, members: [invite.from] });
      this.partyOf.set(invite.from, partyId);
    }
    const party = this.parties.get(partyId)!;
    if (party.members.length >= MAX_PARTY_SIZE) return "That party is full.";
    party.members.push(identity);
    this.partyOf.set(identity, partyId);
    this.broadcast(partyId);
    return undefined;
  }

  leave(identity: string): void {
    const partyId = this.partyOf.get(identity);
    this.partyOf.delete(identity);
    this.invites.delete(identity);
    if (!partyId) return;
    const party = this.parties.get(partyId)!;
    party.members = party.members.filter((m) => m !== identity);
    this.links.get(identity)?.send("party", null);
    if (party.members.length <= 1) {
      for (const m of party.members) {
        this.partyOf.delete(m);
        this.links.get(m)?.send("party", null);
      }
      this.parties.delete(partyId);
      return;
    }
    if (party.leader === identity) party.leader = party.members[0];
    this.broadcast(partyId);
  }

  view(identity: string): PartyView | undefined {
    const party = this.parties.get(this.partyOf.get(identity) ?? "");
    if (!party) return undefined;
    return {
      id: party.id,
      leader: party.leader,
      members: party.members.map((m) => ({ identity: m, name: this.links.get(m)?.name ?? "(away)", mapId: this.links.get(m)?.mapId ?? "" })),
    };
  }

  // The private instance a member enters through a gateway: their party's,
  // or their own. Chosen here, never by a client.
  instanceKey(identity: string): string {
    const partyId = this.partyOf.get(identity);
    return partyId ? `party:${partyId}` : `solo:${identity}`;
  }

  // Whether some other member of this identity's party, currently online,
  // meets a requirement (letting helpers through a story gate).
  partyMeets(identity: string, requirement: Requirement): boolean {
    const party = this.parties.get(this.partyOf.get(identity) ?? "");
    if (!party) return false;
    return party.members.some((m) => m !== identity && this.links.has(m) && meets(requirement, this.links.get(m)!.story()));
  }

  private broadcast(partyId: string | undefined): void {
    if (!partyId) return;
    const party = this.parties.get(partyId);
    if (!party) return;
    for (const m of party.members) this.links.get(m)?.send("party", this.view(m));
  }
}

// One per server process (like travel tickets).
export const parties = new Parties();
