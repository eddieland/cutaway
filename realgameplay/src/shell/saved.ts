// The browser's storage, for settings and per-game saves. Storage can be full, blocked or gone
// (private windows, embedded views): every read falls back and every write may quietly fail.

import type { GameStore } from './types.ts'

const PREFIX = 'realgameplay:'

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(PREFIX + key)
    return raw === null ? fallback : (JSON.parse(raw) as T)
  } catch {
    return fallback
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify(value))
  } catch {
    // Not saved; the game goes on.
  }
}

export function gameStore(slug: string): GameStore {
  return {
    get: (key, fallback) => read(`${slug}:${key}`, fallback),
    set: (key, value) => write(`${slug}:${key}`, value),
  }
}

/** What a game has saved under the keys every game shares (`src/games/progress.ts`): the level
 *  reached and the best score. Anything missing or mangled reads as a fresh start. */
export function savedProgress(slug: string): { level: number; best: number } {
  const whole = (v: unknown, least: number) => (typeof v === 'number' && Number.isFinite(v) && v >= least ? Math.floor(v) : least)
  return { level: whole(read<unknown>(`${slug}:level`, 1), 1), best: whole(read<unknown>(`${slug}:best`, 0), 0) }
}

/** When the newest change was made that the visitor has been shown (`src/changelog/door.ts`); '' before a first visit. */
export const news = {
  get seen(): string {
    return String(read<unknown>('news', ''))
  },
  set seen(value: string) {
    write('news', value)
  },
}

/** Sound is one switch for every game, kept between visits. */
export const sound = {
  get muted(): boolean {
    return read('muted', false)
  },
  set muted(value: boolean) {
    write('muted', value)
  },
}
