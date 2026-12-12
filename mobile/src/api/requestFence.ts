/**
 * Profile-switch fence: abort in-flight HTTP and ignore late responses.
 * Bump before publishing a new auth identity so old-user work cannot land.
 */

let generation = 0;
let controller = new AbortController();

export function getRequestFenceGeneration(): number {
  return generation;
}

export function getRequestFenceSignal(): AbortSignal {
  return controller.signal;
}

/** Abort the previous generation and open a fresh one. Returns the new generation. */
export function bumpRequestFence(): number {
  generation += 1;
  try {
    controller.abort();
  } catch {
    /* ignore */
  }
  controller = new AbortController();
  return generation;
}

/** True when a response still belongs to the generation that started the request. */
export function isFenceCurrent(startedAt: number): boolean {
  return startedAt === generation;
}

/** Test helper. */
export function __resetRequestFenceForTests(): void {
  generation = 0;
  try {
    controller.abort();
  } catch {
    /* ignore */
  }
  controller = new AbortController();
}
