import type { InputHandle, Room } from "@colyseus/sdk";
import type { Predict } from "@colyseus/sdk/predict";
import { applyMoveInput, type MoveInput } from "../../shared/movement";
import type { CollisionMap } from "../../shared/maps/WorldMap";
import type { PlayerSnapshot } from "../../shared/protocol";

// Client-side prediction for the player this client controls.
//
// Each fixed step the held direction is sent to the server as one input and
// immediately applied locally with the same movement step the server runs, so
// movement responds without waiting for the network. When the server's
// position for an input arrives, the SDK's Reconciler rewinds to it and
// replays the inputs the server hasn't processed yet. The server's position
// is always the restore point, so the client never decides where it ends up.
export class LocalPlayerPrediction {
  private readonly predict: Predict;
  private readonly player: PlayerSnapshot;
  private readonly input: InputHandle<MoveInput>;

  // `map` must be the same collision data the server uses for this room
  // (checked with the map fingerprint), or predictions will be corrected.
  constructor(room: Room, predict: Predict, player: PlayerSnapshot, map: CollisionMap) {
    this.predict = predict;
    this.player = player;
    this.input = room.input<MoveInput>({ mode: "reliable" });

    predict.reconciler(player, {
      input: this.input,
      fields: ["x", "y"],
      step: (ctx, state, command) => {
        applyMoveInput(state, command, ctx.dt, map);
      },
    });
  }

  // Sends one input per due fixed step (`Predict.tick()` says how many).
  // Dash steps still to send (a dodge just asked for).
  private dashSteps = 0;

  // The next `steps` inputs are a dodge's dash steps.
  startDash(steps: number): void {
    this.dashSteps = steps;
  }

  get dashing(): boolean {
    return this.dashSteps > 0;
  }

  sendInputs(steps: number, dx: number, dy: number): void {
    for (let i = 0; i < steps; i++) {
      this.input.data.dx = dx;
      this.input.data.dy = dy;
      this.input.data.dash = this.dashSteps > 0 ? 1 : 0;
      if (this.dashSteps > 0) this.dashSteps--;
      this.input.send();
    }
  }

  // Predicted position for drawing, in grid units.
  get x(): number {
    return this.predict.value(this.player, "x");
  }

  get y(): number {
    return this.predict.value(this.player, "y");
  }
}
