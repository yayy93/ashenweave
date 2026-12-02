// Keyboard: WASD / arrows to move, Space to attack, E to interact, Esc to close.
export class Keyboard {
  private readonly down = new Set<string>();
  private pressed = new Set<string>();

  private readonly onDown = (e: KeyboardEvent) => {
    if (e.repeat) return;
    // Typing in a text field (e.g. a future chat box) isn't game input.
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    this.down.add(e.code);
    this.pressed.add(e.code);
    if (e.code === "Space") e.preventDefault();
  };
  private readonly onUp = (e: KeyboardEvent) => this.down.delete(e.code);
  private readonly onBlur = () => this.down.clear();

  constructor() {
    window.addEventListener("keydown", this.onDown);
    window.addEventListener("keyup", this.onUp);
    window.addEventListener("blur", this.onBlur);
  }

  dispose(): void {
    window.removeEventListener("keydown", this.onDown);
    window.removeEventListener("keyup", this.onUp);
    window.removeEventListener("blur", this.onBlur);
  }

  // Held direction on the ground plane: dx east, dy south; each -1, 0 or 1.
  direction(): { dx: number; dy: number } {
    const k = (...codes: string[]) => codes.some((c) => this.down.has(c));
    return {
      dx: (k("KeyD", "ArrowRight") ? 1 : 0) - (k("KeyA", "ArrowLeft") ? 1 : 0),
      dy: (k("KeyS", "ArrowDown") ? 1 : 0) - (k("KeyW", "ArrowUp") ? 1 : 0),
    };
  }

  // Whether any of these keys is held down now.
  held(...codes: string[]): boolean {
    return codes.some((c) => this.down.has(c));
  }

  // Whether the key was pressed since the last call.
  consume(code: string): boolean {
    const had = this.pressed.has(code);
    this.pressed.delete(code);
    return had;
  }

  endFrame(): void {
    this.pressed = new Set();
  }
}
