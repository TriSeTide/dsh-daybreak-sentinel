/**
 * Deterministic fake-clock helpers for timer-window tests.
 *
 * The plugins schedule their quiet windows, absence quiet periods, and time
 * engine ticks through global timers and `Date.now`. Install these helpers
 * before the first timer is armed, then drive time explicitly with `advance`.
 * Vitest's fake timers replace the global timer/Date surface; real I/O still
 * needs a few event-loop turns to settle, which `settleIo` provides without
 * moving the fake clock.
 */
import { vi } from 'vitest'

const realSetImmediate = globalThis.setImmediate
const realSetTimeout = globalThis.setTimeout
const realNow = Date.now.bind(Date)

/** Install deterministic fake timers for the current test. */
export function useFakeClock(): void {
  vi.useFakeTimers()
}

/** Restore real timers; safe to call from an `afterEach` hook. */
export function useRealClock(): void {
  vi.useRealTimers()
}

/** Let already-started real filesystem work settle without advancing fake time. */
export async function settleIo(rounds = 8): Promise<void> {
  for (let index = 0; index < rounds; index += 1) {
    await new Promise<void>((resolve) => { realSetImmediate(resolve) })
  }
}

/**
 * Advance the fake clock by `ms`, run every timer that becomes due, and settle
 * any state-document writes those callbacks started.
 * @param ms - fake milliseconds to advance.
 */
export async function advance(ms: number): Promise<void> {
  await vi.advanceTimersByTimeAsync(ms)
  await settleIo()
}

/**
 * Wait on the real event loop until an asynchronous consequence of an advanced
 * timer becomes observable (for example a state-document write finishing). The
 * fake clock stays frozen while this waits.
 * @param predicate - condition to poll.
 * @param timeoutMs - real wall-clock budget for filesystem work.
 */
export async function waitFor(predicate: () => boolean, timeoutMs = 2_000): Promise<void> {
  const deadline = realNow() + timeoutMs
  while (!predicate()) {
    if (realNow() > deadline) throw new Error(`timed out after ${String(timeoutMs)}ms waiting for async condition`)
    await new Promise<void>((resolve) => { realSetTimeout(resolve, 2) })
  }
}

/**
 * Wait on the real event loop for an async predicate (for example, reading a
 * refreshed snapshot). The fake clock stays frozen while this waits.
 * @param predicate - async condition to poll.
 * @param timeoutMs - real wall-clock budget for filesystem work.
 */
export async function waitForAsync(predicate: () => Promise<boolean>, timeoutMs = 2_000): Promise<void> {
  const deadline = realNow() + timeoutMs
  while (!(await predicate())) {
    if (realNow() > deadline) throw new Error(`timed out after ${String(timeoutMs)}ms waiting for async condition`)
    await new Promise<void>((resolve) => { realSetTimeout(resolve, 2) })
  }
}

/**
 * Advance the clock to an absolute fake offset from the test's origin.
 * @param origin - value returned by `Date.now()` when the clock was installed.
 * @param offset - fake milliseconds since `origin`.
 */
export async function advanceTo(origin: number, offset: number): Promise<void> {
  await advance(Math.max(0, origin + offset - Date.now()))
}
