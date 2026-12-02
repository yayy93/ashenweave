// Which saved characters are in the world, across every room of this server
// process, so a character can't be played twice at once (e.g. from two
// browser tabs). A traveller is briefly in two rooms: it joins the
// destination before leaving the origin, so presence is counted per room.
// (Several server processes would need a shared store instead.)
export class OnlineCharacters {
  private readonly rooms = new Map<string, number>();

  isOnline(characterId: string): boolean {
    return (this.rooms.get(characterId) ?? 0) > 0;
  }

  enter(characterId: string): void {
    this.rooms.set(characterId, (this.rooms.get(characterId) ?? 0) + 1);
  }

  leave(characterId: string): void {
    const count = (this.rooms.get(characterId) ?? 0) - 1;
    if (count > 0) this.rooms.set(characterId, count);
    else this.rooms.delete(characterId);
  }
}
