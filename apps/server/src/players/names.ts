// Display names until accounts and characters exist. Process-wide, so no two
// players anywhere on this server share a name, and a name is never reused;
// travelling between maps keeps it.
let nextPlayerNumber = 1;

export function nextWandererName(): string {
  return `Wanderer ${nextPlayerNumber++}`;
}
