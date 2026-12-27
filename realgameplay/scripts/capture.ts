// `pnpm capture [name]`: after `pnpm build`, serve dist/, open each shot in headless Chromium,
// write screenshots to .captures/, and fail on a console error, an exception, or a page that
// did not draw what it should. `name` is a shot, or a prefix of some (`pnpm capture gates`).
// `pnpm capture site` takes only the site's own.
// `pnpm capture kit [scene]` shoots the art kit's gallery instead (kit.ts).
// The site's own shots are here; a game's are in `src/games/<slug>/shots.ts`.

import { existsSync, mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

import { chromium, type Page } from 'playwright'

import { captureKit } from './kit.ts'
import { serve } from './serve.ts'
import type { Shot } from './shots.ts'

const ROOT = join(import.meta.dirname, '..')
const DIST = join(ROOT, 'dist')
const OUT = join(ROOT, '.captures')
const GAMES = join(ROOT, 'src', 'games')

const SITE: Shot[] = [
  {
    name: 'home',
    path: '/',
    full: true,
    play: async (page) => {
      const cards = await page.locator('.card').count()
      const games = await page.evaluate(() => window.realgameplay!.games().length)
      return cards === games ? [] : [`${cards} cards for ${games} games`]
    },
  },
  {
    name: 'game-soon',
    path: '/',
    play: async (page) => {
      // The page of a game that is not built yet, while there is one.
      const slug = await page.evaluate(() => window.realgameplay!.catalog().find((g) => !g.ready)?.slug)
      if (!slug) return
      await page.click(`.card[href="/${slug}"]`)
      await page.waitForSelector('.soon-stage .stamp')
      const problems: string[] = []
      if (!(await page.locator('.gamebar .pill.soon').isVisible())) problems.push('no Soon pill in the header')
      return problems
    },
  },
  {
    name: 'help',
    path: '/',
    play: async (page) => {
      await openStill(page)
      await page.click('[data-act="help"]')
      await page.waitForTimeout(150)
      if (!(await page.locator('.sheet').isVisible())) return ['the help sheet did not open']
    },
  },
  {
    name: 'back-to-home',
    path: '/',
    play: async (page) => {
      await openStill(page)
      await page.click('.gamebar .back')
      await page.waitForTimeout(200)
      const route = await page.evaluate(() => window.realgameplay!.route().page)
      return route === 'home' ? [] : [`back went to ${route}`]
    },
  },
  {
    name: 'home-best',
    path: '/',
    play: async (page) => {
      // A card shows what you have done in its game, once you have done something.
      await page.evaluate(() => {
        localStorage.setItem('realgameplay:loadout:best', '12340')
        localStorage.setItem('realgameplay:loadout:level', '4')
      })
      await page.reload()
      await page.waitForFunction(() => window.realgameplay !== undefined)
      const line = await page.locator('.card[href="/loadout"] .card-best').textContent()
      return line === 'Best 12,340 · Level 4' ? [] : [`the card says ${line}`]
    },
  },
  {
    // What changed, for someone who last looked a while ago.
    name: 'updates',
    path: '/',
    play: async (page) => {
      const problems: string[] = []
      const door = page.locator('.news')
      if (await page.locator('.news-dot').isVisible()) problems.push('a first visit is told there is something new')
      const longAgo = () => page.evaluate(() => localStorage.setItem('realgameplay:news', '"2026-12-20T00:00:00.000Z"'))
      await longAgo()
      await page.reload()
      await page.locator('.news-dot').waitFor()
      if (await page.evaluate(() => performance.getEntriesByType('resource').some((r) => /changelog\.json|updates/.test(r.name)))) problems.push('what changed was loaded before it was opened')
      await door.focus()
      await page.keyboard.press('Enter')
      await page.locator('.updates-list li').first().waitFor()
      const hash = (await page.locator('.updates').innerText()).match(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b|#\d+/)
      if (hash) problems.push(`what changed says ${hash[0]}`)
      await page.keyboard.press('Escape')
      await page.locator('.updates').waitFor({ state: 'detached' })
      if (!(await door.evaluate((el) => el === document.activeElement))) problems.push('closing did not give the starburst the focus back')
      if (await page.locator('.news-dot').isVisible()) problems.push('the dot stayed after a look')
      // Again for the picture, with something new in it.
      await longAgo()
      await page.reload()
      await door.click()
      await page.locator('.updates-list li').first().waitFor()
      return problems
    },
  },
  {
    name: 'missing',
    path: '/no-such-game',
    play: async (page) => {
      const route = await page.evaluate(() => window.realgameplay!.route().page)
      return route === 'missing' ? [] : [`an unknown path is ${route}`]
    },
  },
]

/** Loadout Lane with its clock held, for a shot of what is around a game. A click waits for the page
 *  to draw, and without a graphics card a running 3D game can keep it waiting for half a minute. */
async function openStill(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const timer = setInterval(() => {
      const stage = document.querySelector<HTMLElement>('.stage[data-beat]')
      stage?.dispatchEvent(new CustomEvent('film', { detail: { seconds: 0 } }))
      if (stage?.dataset.cost) clearInterval(timer)
    }, 8)
  })
  await page.goto(new URL('/loadout', page.url()).href)
  await page.waitForSelector('.stage[data-cost]')
}

const VIEWPORTS = [
  { label: 'desktop', width: 1440, height: 900, deviceScaleFactor: 2 },
  { label: 'phone', width: 390, height: 844, deviceScaleFactor: 3 },
]

/** Every game's own shots, in the order of their folders. */
async function gameShots(): Promise<Shot[]> {
  const out: Shot[] = []
  for (const slug of readdirSync(GAMES).sort()) {
    const file = join(GAMES, slug, 'shots.ts')
    if (!existsSync(file)) continue
    const mod = (await import(pathToFileURL(file).href)) as { shots?: Shot[] }
    if (!Array.isArray(mod.shots)) throw new Error(`${file} must export \`shots\``)
    for (const shot of mod.shots) {
      if (!shot.name.startsWith(`${slug}-`) && shot.name !== slug) throw new Error(`${file}: shot "${shot.name}" must start with "${slug}-"`)
      out.push(shot)
    }
  }
  return out
}

async function main(): Promise<void> {
  if (process.argv[2] === 'kit') return report(await captureKit(ROOT, OUT, process.argv[3]))
  if (!existsSync(join(DIST, 'index.html'))) throw new Error('Run `pnpm build` first.')
  mkdirSync(OUT, { recursive: true })
  const only = process.argv[2]
  const all = [...SITE, ...(await gameShots())]
  const names = new Set<string>()
  for (const shot of all) {
    if (names.has(shot.name)) throw new Error(`two shots are called ${shot.name}`)
    names.add(shot.name)
  }
  const chosen = only === 'site' ? SITE : all.filter((s) => !only || s.name === only || s.name.startsWith(`${only}-`))
  if (chosen.length === 0) throw new Error(`no shot is called ${only}`)
  const { url, close } = await serve(DIST)
  const browser = await chromium.launch()
  const failures: string[] = []
  try {
    for (const vp of VIEWPORTS) {
      for (const shot of chosen) {
        const name = `${shot.name}-${vp.label}`
        const context = await browser.newContext({
          viewport: { width: vp.width, height: vp.height },
          deviceScaleFactor: vp.deviceScaleFactor,
          isMobile: vp.label === 'phone',
          hasTouch: vp.label === 'phone',
        })
        const page = await context.newPage()
        const problems: string[] = []
        page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`))
        page.on('pageerror', (e) => problems.push(`exception: ${e.message}`))
        await page.goto(url + shot.path)
        await page.waitForFunction(() => window.realgameplay !== undefined, null, { timeout: 15000 })
        await page.evaluate(() => document.fonts.ready)
        await page.waitForTimeout(300)
        problems.push(...((await shot.play?.(page)) ?? []))
        await page.screenshot({ path: join(OUT, `${name}.png`), fullPage: shot.full ?? false, animations: 'disabled' })
        await context.close()
        console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name}`)
        for (const p of problems) failures.push(`${name}: ${p}`)
      }
    }
  } finally {
    await browser.close()
    close()
  }
  report(failures)
}

function report(failures: string[]): void {
  if (failures.length === 0) return
  console.error(failures.join('\n'))
  process.exit(1)
}

await main()
