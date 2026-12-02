import "@babylonjs/loaders/glTF";
import { readDevOptions } from "./devOptions";
import { createEngine } from "./engine";
import { Frontend, type Selection } from "./frontend/frontend";
import { Game, startingMap, type StartOptions } from "./game";
import type { TravelOrder } from "../../../shared/protocol";
import { ERAS, isEraId, PRESENT } from "../../../shared/eras";
import { isSceneMapId, SCENE_MAPS, sceneMap } from "../../../shared/regions";
import { cue } from "./crossing";
import { SCENES } from "../../../shared/scenes";

const canvas = document.getElementById("game") as HTMLCanvasElement;
const loading = document.getElementById("loading")!;
const loadingText = loading.querySelector(".loading-text")!;
const hud = document.getElementById("hud")!;
const menu = document.getElementById("menu")!;

// Main menu, character selection and creation, then the world. Developer
// URLs (?character=..., ?offline=1) go straight into the world with an
// unsaved preset character, as the prototype did.
async function start(): Promise<void> {
  const options = readDevOptions();
  const engine = await createEngine(canvas, options.engine, options.renderScale);
  const direct = options.characterId !== undefined || options.offline;

  let selection: Selection | undefined;
  if (!direct) {
    loadingText.textContent = "Preparing the realm…";
    selection = await Frontend.run(engine.engine, canvas, menu, () => loading.classList.add("done"));
    loadingText.textContent = "Travelling to the Highland Village…";
    loading.classList.remove("done");
  }
  const enter = async (extra: Partial<StartOptions> = {}): Promise<void> => {
    const game: Game = await Game.start({
      canvas, hudRoot: hud, engine, selection, onReady: () => loading.classList.add("done"),
      // Walking into an exit: leave this map and join the next with the
      // server's ticket (single-use, valid for 30 s).
      onTravel: (order: TravelOrder) => {
        const toMap = order.toMap;
        if (!isSceneMapId(toMap)) return;
        // Into another age (or back): the crossing. The full version the
        // first time into an age; a short one after.
        const fromEra = sceneMap(game.mapId)?.era ?? PRESENT;
        const toEra = sceneMap(toMap)?.era ?? PRESENT;
        const crossing = fromEra === toEra ? undefined : {
          title: isEraId(toEra) ? ERAS[toEra].name : toEra,
          subtitle: toEra === PRESENT ? "Back to your own time" : "The Watchtower, whole",
          first: toEra !== PRESENT && !game.story.unlocks.has(`era:${toEra}`),
        };
        loading.classList.toggle("crossing", !!crossing);
        loadingText.textContent = crossing
          ? (toEra === PRESENT ? "The seam lets you go…" : "The thread draws taut, and pulls…")
          : `Travelling to ${SCENES[SCENE_MAPS[toMap].scene].displayName}…`;
        if (crossing) cue("crossing-depart");
        loading.classList.remove("done");
        // Let the loading screen appear before the heavy work starts.
        setTimeout(() => {
          game.dispose();
          enter({ mapId: toMap, arrival: { ticket: order.ticket, toSpawn: order.toSpawn, instanceKey: order.instanceKey }, crossing })
            .then(() => setTimeout(() => loading.classList.remove("crossing"), 700))
            .catch(fail);
        }, 50);
      },
      // Reconnection failed: rejoin where the server last saved the
      // character (a private instance saves its way out, so this is always
      // a shared map).
      onLost: () => {
        loadingText.textContent = "Returning to the realm…";
        loading.classList.remove("done");
        setTimeout(async () => {
          game.dispose();
          try {
            const saved = selection && "character" in selection ? selection : undefined;
            if (saved) {
              const fresh = (await saved.account.characters()).find((c) => c.id === saved.character.id);
              if (fresh) selection = { account: saved.account, character: fresh };
            }
          } catch {
            // Server unreachable: the next join attempt will say so.
          }
          enter({ mapId: startingMap(selection) }).catch(fail);
        }, 50);
      },
      ...extra,
    });
  };
  await enter(direct && isSceneMapId(options.map) ? { mapId: options.map } : {});
}

function fail(error: unknown): void {
  console.error(error);
  loading.classList.remove("done");
  loadingText.textContent = `Could not start: ${error instanceof Error ? error.message : error}`;
}

start().catch(fail);
