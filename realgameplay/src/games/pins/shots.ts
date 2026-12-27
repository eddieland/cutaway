// Pin Panic's screenshots. Headless Chromium draws WebGL slowly, so nothing here waits on a clock on
// the wall: `film` steps the game's own without drawing, and draws once, the moment the shot is of.

import type { Page } from 'playwright'

import { autoplay, endCard, phase, score, type Shot } from '../../../scripts/shots.ts'
import type { Take } from './game.ts'

/** The art kit's budget (docs/art-kit.md). */
const TRIANGLES = 300_000, DRAWS = 100

/** Play these takes and draw where they end. Says which beats never came, and what went over the
 *  budget: the picture, and everything a take with `every` looked at. */
async function film(page: Page, ...takes: Take[]): Promise<string[]> {
  const [missed, json] = await page.evaluate((detail) => {
    const stage = document.querySelector<HTMLElement>('.stage')!
    stage.dispatchEvent(new CustomEvent('film', { detail }))
    return [stage.dataset.film ?? '', stage.dataset.cost ?? '{}']
  }, takes)
  const { triangles, calls } = JSON.parse(json) as { triangles: number; calls: number }
  return [
    ...(missed ? [`never got to "${missed}"`] : []),
    ...(triangles <= TRIANGLES && calls <= DRAWS ? [] : [`over the budget: ${triangles} triangles, ${calls} draws`]),
  ]
}
const beat = (page: Page): Promise<string | null> => page.locator('.stage').getAttribute('data-beat')

/** From the launcher (a shot's `path`: a game opened twice is drawn twice) into a level, and hold the
 *  clock before its first frame, from inside the page: a slow machine could be past the hook by the
 *  time a call from here arrives. */
async function open(page: Page, level = 1): Promise<void> {
  await page.addInitScript(() => {
    new MutationObserver((_, watch) => {
      const stage = document.querySelector<HTMLElement>('.stage[data-beat]')
      stage?.dispatchEvent(new CustomEvent('film', { detail: [] }))
      if (stage?.dataset.film !== undefined) watch.disconnect()
    }).observe(document, { subtree: true, childList: true, attributeFilter: ['data-beat'] })
  })
  await page.evaluate((n) => localStorage.setItem('realgameplay:pins:level', n), String(level))
  await page.goto(new URL('/pins', page.url()).href)
  await page.waitForSelector('.stage[data-film]')
}

/** What of the ad is still on screen: nothing, once a player has touched it. */
const adOn = (page: Page): Promise<string[]> =>
  page.evaluate(() => ['.kit-badge', '.kit-hint'].filter((s) => document.querySelector(s)?.textContent).map((s) => `${s} is still there after the first touch`))

/** Straight to the lava on level 2: a first touch, which only says who plays now, and then the pin. */
async function lava(page: Page): Promise<void> {
  await open(page, 2)
  await page.keyboard.press('1')
  await film(page, { seconds: 0.5 })
  await page.keyboard.press('1')
}

export const shots: Shot[] = [
  {
    // The first second, before anyone touches it.
    name: 'pins-hook',
    path: '/',
    play: async (page) => {
      await open(page)
      const problems = await film(page, { seconds: 1.1 }), now = await beat(page)
      return now === 'hook' ? problems : [...problems, `the hook is ${now}`]
    },
  },
  {
    // The Hand has pulled the lava. Always the lava.
    name: 'pins-ad',
    path: '/',
    play: async (page) => {
      await open(page)
      const problems = await film(page, { seconds: 4, until: 'demo' }, { seconds: 2.5 }), now = await phase(page)
      return now === 'ready' ? problems : [...problems, `the run is ${now} before anyone touched it`]
    },
  },
  {
    // A finger on the first level: off with the Hand, then a pin.
    name: 'pins-play',
    path: '/',
    play: async (page) => {
      await open(page)
      const problems = await film(page, { seconds: 4, until: 'demo' }, { seconds: 1 })
      const box = (await page.locator('.stage').boundingBox())!, tap = (x: number, y: number) => page.mouse.click(box.x + box.width * x, box.y + box.height * y)
      await tap(0.5, 0.5)
      problems.push(...(await film(page, { seconds: 2 })), ...(await adOn(page)))
      if ((await phase(page)) !== 'running') problems.push('a touch did not start it')
      // The top ring, and then, once dinner has landed, the lower one.
      await tap(0.92, 0.43)
      problems.push(...(await film(page, { seconds: 2.4 })))
      await tap(0.08, 0.605)
      problems.push(...(await film(page, { seconds: 1.5 })))
      if (!(await score(page))) problems.push('two taps on two pins brought him no dinner')
      return problems
    },
  },
  {
    // Everything at once: the last level, and what it costs all the way through.
    name: 'pins-busy',
    path: '/',
    play: async (page) => {
      await open(page, 15)
      await autoplay(page)
      return film(page, { seconds: 4.4, every: 0.4 })
    },
  },
  {
    name: 'pins-win',
    path: '/',
    play: async (page) => {
      await open(page, 5)
      await autoplay(page)
      return film(page, { seconds: 40, until: 'feast', every: 0.5 }, { seconds: 0.9 })
    },
  },
  {
    name: 'pins-loss',
    path: '/',
    play: async (page) => {
      await lava(page)
      return film(page, { seconds: 40, until: 'floor' }, { seconds: 0.8 })
    },
  },
  {
    // Lava three times, and then somebody just looks at it: Milo says which pin.
    name: 'pins-hint',
    path: '/',
    play: async (page) => {
      await lava(page)
      for (let i = 0; i < 3; i++) {
        await film(page, { seconds: 40, until: 'floor' }, { seconds: 2.7 })
        await page.locator('.endcard button').first().click()
        if (i < 2) await page.keyboard.press('1')
      }
      const problems = await film(page, { seconds: 4 }), said = await page.locator('.kit-bubble').textContent()
      return said?.includes('that one') ? problems : [...problems, `after four tries he says "${said}"`]
    },
  },
  {
    name: 'pins-end',
    path: '/',
    play: async (page) => {
      await lava(page)
      const problems = await film(page, { seconds: 40, until: 'floor' }, { seconds: 2.5 })
      const card = await endCard(page), now = await phase(page)
      if (now !== card || card !== 'lost') problems.push(`the end card says ${card} in phase ${now}`)
      return problems
    },
  },
]
