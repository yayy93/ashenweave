import type { FollowCamera } from "./camera";

// The crossing between ages: a cheap, skippable arrival. The screen starts
// flooded with thread-light, which drains away as the camera draws back
// from the traveller; on the first crossing into an age, its name appears.
// Repeat crossings get a short flash only. Any key or click skips it.
//
// Sound hooks: the game has no audio yet, so each moment is announced as a
// window event ("ashenweave:cue", detail { cue }) for an audio layer to
// play: "crossing-depart" (the loading screen), "crossing-arrive",
// "crossing-title", "crossing-end".
export function cue(name: string): void {
  window.dispatchEvent(new CustomEvent("ashenweave:cue", { detail: { cue: name } }));
}

export type CrossingOptions = { title: string; subtitle?: string; first: boolean; camera: FollowCamera };

export function playCrossing(root: HTMLElement, options: CrossingOptions): Promise<void> {
  const veil = document.createElement("div");
  veil.className = "crossing-veil";
  root.appendChild(veil);
  let caption: HTMLElement | undefined;
  if (options.first) {
    caption = document.createElement("div");
    caption.className = "crossing-caption";
    caption.innerHTML = `<div class="crossing-title"></div><div class="crossing-subtitle"></div><div class="crossing-skip">Press any key to continue</div>`;
    caption.querySelector(".crossing-title")!.textContent = options.title;
    caption.querySelector(".crossing-subtitle")!.textContent = options.subtitle ?? "";
    root.appendChild(caption);
    // The title stands in for the arrival notices; they stay out of its way.
    root.classList.add("crossing-titled");
  }
  // The camera starts close on the traveller and draws back (it eases to
  // its usual distance on its own).
  options.camera.camera.radius = options.first ? 3.2 : 6;
  cue("crossing-arrive");

  return new Promise((resolve) => {
    const timers: number[] = [];
    let done = false;
    const finish = (fast: boolean) => {
      if (done) return;
      done = true;
      for (const t of timers) clearTimeout(t);
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
      veil.style.transitionDuration = fast ? "0.25s" : "";
      veil.classList.add("gone");
      caption?.classList.add("gone");
      root.classList.remove("crossing-titled");
      cue("crossing-end");
      setTimeout(() => {
        veil.remove();
        caption?.remove();
        resolve();
      }, fast ? 300 : 1600);
    };
    // Skipping swallows the key, so it doesn't also move or attack.
    const skip = (e: Event) => {
      e.stopPropagation();
      finish(true);
    };
    // A beat before skipping is allowed (the key that walked through the
    // seam may still be held).
    timers.push(window.setTimeout(() => {
      window.addEventListener("keydown", skip, true);
      window.addEventListener("pointerdown", skip, true);
    }, 400));
    requestAnimationFrame(() => veil.classList.add("draining"));
    if (options.first) {
      timers.push(window.setTimeout(() => { caption?.classList.add("shown"); cue("crossing-title"); }, 700));
      timers.push(window.setTimeout(() => finish(false), 5200));
    } else {
      timers.push(window.setTimeout(() => finish(false), 700));
    }
  });
}
