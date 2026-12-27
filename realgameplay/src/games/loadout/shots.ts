// Loadout Lane's screenshots. Headless Chromium draws WebGL slowly, so nothing here waits on a
// clock on the wall: `film` steps the game's own, and each shot is a moment of the story.

import type { Page } from 'playwright'

import { atLevel, autoplay, endCard, phase, score, type Shot } from '../../../scripts/shots.ts'

/** Shadows, the reaction shot and all: the art kit's budget (docs/art-kit.md). */
const TRIANGLES = 300_000, DRAWS = 100

/** Move the story on by this many seconds, or up to a beat of it, and draw. Says which beat it is
 *  at (`data-beat`). */
const film = (page: Page, seconds: number, until?: string): Promise<string> =>
  page.evaluate((detail) => {
    const stage = document.querySelector<HTMLElement>('.stage')!
    stage.dispatchEvent(new CustomEvent('film', { detail }))
    return stage.dataset.beat ?? ''
  }, { seconds, until })

/** Film until a beat of the story, at most `seconds` from now. */
const until = async (page: Page, beat: string, seconds: number): Promise<string[]> =>
  (await film(page, seconds, beat)) === beat ? [] : [`never got to "${beat}" in ${seconds} seconds of play`]

async function open(page: Page, level = 1): Promise<void> {
  // Take the clock on the game's first frame, from inside the page: a slow machine could be past the
  // hook by the time a call from here arrives.
  // (No named function in here: tsx would wrap it in a helper the page does not have.)
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      const stage = document.querySelector<HTMLElement>('.stage[data-beat]')
      stage?.dispatchEvent(new CustomEvent('film', { detail: { seconds: 0 } }))
      if (stage?.dataset.cost) clearInterval(timer)
    }, 8)
  })
  await atLevel(page, 'loadout', level)
  await page.waitForSelector('.stage[data-cost]')
}

async function budget(page: Page): Promise<string[]> {
  const cost = JSON.parse((await page.locator('.stage').getAttribute('data-cost')) ?? '{}') as { triangles: number; calls: number }
  return cost.triangles <= TRIANGLES && cost.calls <= DRAWS ? [] : [`over the budget: ${cost.triangles} triangles, ${cost.calls} draws`]
}

/** Press in the middle and drag to a lane: 0.6 is the right one, at 0.42 of the stage's width a unit. */
async function dragTo(page: Page, x: number): Promise<void> {
  const box = (await page.locator('.stage').boundingBox())!, y = box.y + box.height * 0.75
  await page.mouse.move(box.x + box.width / 2, y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * (0.5 + x * 0.42), y, { steps: 6 })
}

/** What of the ad is still on screen: nothing, once a player has touched it. */
const adOn = (page: Page): Promise<string[]> =>
  page.evaluate(() => ['.kit-badge', '.kit-hint'].filter((s) => document.querySelector(s)?.textContent).map((s) => `${s} is still there after the first touch`))

export const shots: Shot[] = [
  {
    // The first second, before anyone touches it.
    name: 'loadout-hook',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      const beat = await film(page, 0.9)
      return [...(beat === 'hook' ? [] : [`the hook is ${beat}`]), ...(await budget(page))]
    },
  },
  {
    // The Hand, showing how.
    name: 'loadout-ready',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      const problems = await until(page, 'demo', 4)
      await film(page, 2.35)
      const now = await phase(page)
      if (now !== 'ready') problems.push(`the run is ${now} before anyone touched it`)
      return [...problems, ...(await budget(page))]
    },
  },
  {
    // What the Hand was showing.
    name: 'loadout-fail',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      const problems = await until(page, 'demo', 4)
      await film(page, 3.25)
      const ad = await page.locator('.kit-caption').textContent()
      if (ad !== 'FAIL!') problems.push(`the Hand has not failed: the ad says ${ad}`)
      return [...problems, ...(await budget(page))]
    },
  },
  {
    // The first touch: off with the Hand.
    name: 'loadout-touch',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      const problems = await until(page, 'demo', 4)
      await film(page, 1.4)
      await page.locator('.stage').click()
      await film(page, 0.1)
      if ((await phase(page)) !== 'running') problems.push('a touch did not start it')
      return [...problems, ...(await adOn(page)), ...(await budget(page))]
    },
  },
  {
    name: 'loadout-run',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      // The right lane is the open one on level 1, with a gun in it.
      await dragTo(page, 0.6)
      for (let t = 0; t < 8 && (await score(page)) === 0; t += 0.5) await film(page, 0.5)
      await film(page, 0.3)
      const problems = (await phase(page)) === 'running' ? [] : [`the run is ${await phase(page)} after a few seconds`]
      if ((await score(page)) === 0) problems.push('nothing scored in a few seconds')
      await page.mouse.up()
      return [...problems, ...(await budget(page))]
    },
  },
  {
    name: 'loadout-upgrade',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      await dragTo(page, 0.6)
      const problems = await until(page, 'upgrade', 6)
      await film(page, 0.45)
      return [...problems, ...(await budget(page))]
    },
  },
  {
    // The bot plays the level through: the walls, the Duke, the dog.
    name: 'loadout-win',
    path: '/loadout',
    play: async (page) => {
      await open(page)
      await autoplay(page)
      const problems = [...(await until(page, 'ladder', 40)), ...(await budget(page)), ...(await until(page, 'reunion', 30))]
      await film(page, 0.9)
      return [...problems, ...(await budget(page))]
    },
  },
  {
    // Flat on his face, and the Hand is back.
    name: 'loadout-loss',
    path: '/loadout',
    play: async (page) => {
      await open(page, 4)
      await dragTo(page, 0)
      const problems = await until(page, 'floor', 40)
      await film(page, 3.1)
      return [...problems, ...(await budget(page))]
    },
  },
  {
    name: 'loadout-end',
    path: '/loadout',
    play: async (page) => {
      // Level 4 standing still in the middle runs into a block after about 12 seconds.
      await open(page, 4)
      await dragTo(page, 0)
      const problems = await until(page, 'floor', 40)
      await film(page, 5)
      const card = await endCard(page)
      const now = await phase(page)
      if (now !== card || card !== 'lost') problems.push(`the end card says ${card} in phase ${now}`)
      if (!(await page.locator('.end-btn').isVisible())) problems.push('the end card has no button')
      return problems
    },
  },
]
