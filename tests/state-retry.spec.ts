/**
 * State document replacement on Windows: a concurrent reader can make the
 * atomic rename fail with EPERM, so the store retries transient codes briefly
 * instead of dropping a mutation such as a timer delivery.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DaybreakSentinelStore } from '../src/state.ts'

const control = vi.hoisted(() => ({
  failures: 0,
  code: 'EPERM',
  attempts: 0,
}))

vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>()
  return {
    ...actual,
    rename: async (from: string, to: string): Promise<void> => {
      control.attempts += 1
      if (control.failures > 0) {
        control.failures -= 1
        const error = new Error(`${control.code}: simulated rename rejection`) as NodeJS.ErrnoException
        error.code = control.code
        throw error
      }
      await actual.rename(from, to)
    },
  }
})

const dirs: string[] = []

async function makeDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'daybreak-sentinel-retry-'))
  dirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })))
  control.failures = 0
  control.code = 'EPERM'
  control.attempts = 0
})

describe('state document replacement', () => {
  it('retries a transient rename rejection and commits the mutation', async () => {
    const dir = await makeDir()
    const store = await DaybreakSentinelStore.open(dir)
    control.failures = 2
    await store.update(document => ({ ...document }))
    expect(control.attempts).toBe(3)
    const persisted = await DaybreakSentinelStore.open(dir)
    expect(persisted.settings()).toEqual(store.settings())
  })

  it('does not retry a non-transient rename failure', async () => {
    const dir = await makeDir()
    const store = await DaybreakSentinelStore.open(dir)
    control.failures = 1
    control.code = 'EINVAL'
    await expect(store.update(document => ({ ...document }))).rejects.toMatchObject({
      code: 'STATE_WRITE_FAILED',
    })
    expect(control.attempts).toBe(1)
    control.failures = 0
    await store.update(document => ({ ...document }))
    expect((await DaybreakSentinelStore.open(dir)).settings()).toEqual(store.settings())
  })
})
