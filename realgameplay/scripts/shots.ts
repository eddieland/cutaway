// What a shot is, and what a game's shots can do to the page. A game keeps its own shots in
// `src/games/<slug>/shots.ts` (`export const shots: Shot[]`); `capture.ts` finds them there, so
// adding a game touches no shared file.

import type { Page } from 'playwright'

export interface Shot {
  name: string
  path: string
  /** The whole page, not only the window. */
  full?: boolean
  /** Do something in the page first; return anything that went wrong. */
  play?: (page: Page) => Promise<string[] | void>
}

/** Start a game at a level, as if it had been reached: its save is set and the page loaded again. */
export async function atLevel(page: Page, slug: string, level: number): Promise<void> {
  await page.evaluate(([key, n]) => localStorage.setItem(key!, n!), [`realgameplay:${slug}:level`, String(level)])
  await page.reload()
  await page.waitForFunction(() => window.realgameplay !== undefined)
  await page.waitForSelector('.stage[data-phase]')
}

/** The flow's phase, from the stage: ready, running, won or lost. */
export const phase = (page: Page): Promise<string | null> => page.locator('.stage').getAttribute('data-phase')

/** Wait until the stage is in one of these phases; the phase it reached. */
export async function untilPhase(page: Page, phases: string[], timeout = 30000): Promise<string | null> {
  await page.waitForFunction((want) => want.includes(document.querySelector<HTMLElement>('.stage')?.dataset.phase ?? ''), phases, { timeout })
  return phase(page)
}

/** Hand the game to its own bot (`FlowOptions.autoplay`), or take it back. */
export async function autoplay(page: Page, on = true): Promise<void> {
  await page.evaluate((detail) => document.querySelector('.stage')!.dispatchEvent(new CustomEvent('autoplay', { detail })), on)
}

/** The header's score as a number (0 if it shows none). */
export async function score(page: Page): Promise<number> {
  const text = (await page.locator('.gamebar .score').textContent()) ?? ''
  return Number(text.replace(/[^0-9.-]/g, '')) || 0
}

/** Wait for the end card, and say which it is. */
export async function endCard(page: Page, timeout = 30000): Promise<'won' | 'lost'> {
  await page.waitForSelector('.endcard:not([hidden]) .end-card', { timeout })
  return (await page.locator('.endcard').getAttribute('data-won')) === 'true' ? 'won' : 'lost'
}
