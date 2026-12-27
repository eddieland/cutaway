// `pnpm frames <slug> [level=1] [seconds=12] [every=500] [mode=bot|idle]`: after `pnpm build`,
// open a game at phone size, start it, and write a screenshot every `every` milliseconds to
// .captures/frames/<slug>/, with the phase and the score of each in index.txt. `bot` hands the
// game to its own bot; `idle` starts the level and then does nothing. For looking at how a game
// moves, frame by frame, without holding a phone.

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium } from 'playwright'

import { SLUG } from '../src/router.ts'
import { serve } from './serve.ts'
import { atLevel, autoplay, phase, score } from './shots.ts'

const ROOT = join(import.meta.dirname, '..')
const DIST = join(ROOT, 'dist')

const args = Object.fromEntries(process.argv.slice(3).map((a) => a.split('=') as [string, string]))
const slug = process.argv[2]
const level = Number(args.level ?? 1)
const seconds = Number(args.seconds ?? 12)
const every = Number(args.every ?? 500)
const mode = args.mode ?? 'bot'

// It names a folder that is emptied below, so nothing but a slug will do.
if (!slug || !SLUG.test(slug)) throw new Error('Which game? `pnpm frames gates level=3 seconds=10`')
if (!existsSync(join(DIST, 'index.html'))) throw new Error('Run `pnpm build` first.')

const out = join(ROOT, '.captures', 'frames', slug)
rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })

const { url, close } = await serve(DIST)
const browser = await chromium.launch()
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  const lines: string[] = []
  page.on('console', (m) => m.type() === 'error' && lines.push(`console: ${m.text()}`))
  page.on('pageerror', (e) => lines.push(`exception: ${e.message}`))
  await page.goto(`${url}/${slug}`)
  await page.waitForFunction(() => window.realgameplay !== undefined)
  await page.evaluate(() => document.fonts.ready)
  await atLevel(page, slug, level)
  await page.waitForTimeout(400)
  const shoot = async (i: number, t: number) => {
    const name = `${String(i).padStart(3, '0')}.png`
    await page.screenshot({ path: join(out, name) })
    lines.push(`${name}  t=${(t / 1000).toFixed(1)}s  phase=${await phase(page)}  score=${await score(page)}`)
  }
  await shoot(0, 0)
  if (mode === 'bot') await autoplay(page)
  else {
    const box = (await page.locator('.stage').boundingBox())!
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.6)
  }
  const t0 = Date.now()
  for (let i = 1; Date.now() - t0 < seconds * 1000; i++) {
    await page.waitForTimeout(Math.max(0, i * every - (Date.now() - t0)))
    await shoot(i, Date.now() - t0)
  }
  writeFileSync(join(out, 'index.txt'), lines.join('\n') + '\n')
  console.log(lines.join('\n'))
  console.log(`\n${out}`)
} finally {
  await browser.close()
  close()
}
