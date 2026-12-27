// Gate Rush's screenshots. Headless Chromium draws WebGL slowly, so nothing here waits on a clock on
// the wall: `film` steps the game's own without drawing, and draws once, the moment the shot is of.

import type { Page } from 'playwright'

import { autoplay, endCard, phase, score, type Shot } from '../../../scripts/shots.ts'
import type { Take } from './game.ts'
import { reader } from './players.ts'
import { newRun } from './sim.ts'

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
  await page.evaluate((n) => localStorage.setItem('realgameplay:gates:level', n), String(level))
  await page.goto(new URL('/gates', page.url()).href)
  await page.waitForSelector('.stage[data-film]')
}

/** What of the ad is still on screen: nothing, once a player has touched it. */
const adOn = (page: Page): Promise<string[]> =>
  page.evaluate(() => ['.kit-badge', '.kit-hint'].filter((s) => document.querySelector(s)?.textContent).map((s) => `${s} is still there after the first touch`))

export const shots: Shot[] = [
  {
    // The first second, before anyone touches it.
    name: 'gates-hook',
    path: '/',
    play: async (page) => {
      await open(page)
      const problems = await film(page, { seconds: 1 }), now = await beat(page)
      return now === 'hook' ? problems : [...problems, `the hook is ${now}`]
    },
  },
  {
    // The Hand has won a red gate over, and has other plans.
    name: 'gates-ad',
    path: '/',
    play: async (page) => {
      await open(page)
      const problems = await film(page, { seconds: 4, until: 'demo' }, { seconds: 2.12 }), now = await phase(page)
      return now === 'ready' ? problems : [...problems, `the run is ${now} before anyone touched it`]
    },
  },
  {
    // The first touch: off with the Hand.
    name: 'gates-touch',
    path: '/',
    play: async (page) => {
      await open(page)
      const problems = await film(page, { seconds: 4, until: 'demo' }, { seconds: 1 })
      await page.locator('.stage').click()
      problems.push(...(await film(page, { seconds: 0.1 })))
      problems.push(...(await adOn(page)))
      return (await phase(page)) === 'running' ? problems : [...problems, 'a touch did not start it']
    },
  },
  {
    // A real finger, dragging.
    name: 'gates-run',
    path: '/',
    play: async (page) => {
      await open(page)
      const box = (await page.locator('.stage').boundingBox())!, y = box.y + box.height * 0.75, first = newRun(1)
      await page.mouse.move(box.x + box.width / 2, y)
      await page.mouse.down()
      // To the gate with the better sign.
      await page.mouse.move(box.x + box.width * (0.5 + Math.sign(reader(first)) * 0.22), y, { steps: 5 })
      const problems = await film(page, { seconds: 3 })
      await page.mouse.up()
      if ((await phase(page)) !== 'running') problems.push(`the run is ${await phase(page)} after a few seconds`)
      if ((await score(page)) === first.n) problems.push('no gate changed the crowd')
      return problems
    },
  },
  {
    name: 'gates-clash',
    path: '/',
    play: async (page) => {
      await open(page, 6)
      await autoplay(page)
      return film(page, { seconds: 40, until: 'clash' }, { seconds: 0.9 })
    },
  },
  {
    // The bot plays the level through, to the house.
    name: 'gates-win',
    path: '/',
    play: async (page) => {
      // A late level, for the biggest crowds there are, and what they cost all the way.
      await open(page, 20)
      await autoplay(page)
      return film(page, { seconds: 40, until: 'clash', every: 2 }, { seconds: 12, until: 'feast', every: 0.4 }, { seconds: 1 })
    },
  },
  {
    name: 'gates-loss',
    path: '/',
    play: async (page) => {
      // Level 4 and nobody steering. The Duke has eaten, and the Hand is back.
      await open(page, 4)
      await page.keyboard.press('ArrowLeft')
      return film(page, { seconds: 60, until: 'floor' }, { seconds: 3.1 })
    },
  },
  {
    name: 'gates-end',
    path: '/',
    play: async (page) => {
      await open(page, 4)
      await page.keyboard.press('ArrowLeft')
      const problems = await film(page, { seconds: 60, until: 'floor' }, { seconds: 5 })
      const card = await endCard(page), now = await phase(page)
      if (now !== card || card !== 'lost') problems.push(`the end card says ${card} in phase ${now}`)
      if (!(await page.locator('.end-btn').isVisible())) problems.push('the end card has no button')
      return problems
    },
  },
]
