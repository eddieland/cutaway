// `pnpm capture kit [scene]`: the art kit's gallery (kit.html), built apart from the site into a
// scratch folder and shot at phone size, each scene at its own moment. It holds the kit to its
// budget, and says what each scene cost. `game` is not a scene but the docs' example in the shell.

import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { chromium, type Browser, type Page } from 'playwright'
import { build } from 'vite'

import { serve } from './serve.ts'

/** Shadow pass included. */
export const BUDGET = { triangles: 300_000, calls: 100 }

export async function captureKit(root: string, out: string, only?: string): Promise<string[]> {
  const dist = join(root, 'node_modules', '.cache', 'kit-gallery')
  await build({ root, logLevel: 'warn', build: { outDir: dist, emptyOutDir: true, sourcemap: false, rolldownOptions: { input: join(root, 'kit.html') } } })
  mkdirSync(out, { recursive: true })
  const { url, close } = await serve(dist)
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--js-flags=--expose-gc'] })
  const failures: string[] = []
  try {
    let scenes = only === 'game' ? [] : only ? [only] : ['run']
    for (let i = 0; i < scenes.length; i++) {
      const scene = scenes[i]!, name = `kit-${scene}-phone`, problems: string[] = []
      const page = await browser.newPage({ viewport: { width: 390, height: 780 }, deviceScaleFactor: 2 })
      page.on('console', (m) => m.type() === 'error' && problems.push(`console: ${m.text()}`))
      page.on('pageerror', (e) => problems.push(`exception: ${e.message}`))
      await page.goto(`${url}/kit.html?still&quality=0&scene=${scene}`)
      await page.waitForFunction(() => window.kit !== undefined, null, { timeout: 60000 })
      const size = await page.evaluate(() => window.kit!.size)
      if (size) await page.setViewportSize({ width: size[0], height: size[1] })
      const cost = await page.evaluate(() => ({ ...window.kit!.moment(), loaded: window.kit!.loaded, opened: window.kit!.opened, sheet: window.kit!.sheet, scenes: window.kit!.scenes }))
      if (!only && i === 0) scenes = [scene, ...cost.scenes.filter((s) => s !== scene)]
      if (!cost.sheet && (cost.triangles > BUDGET.triangles || cost.calls > BUDGET.calls)) problems.push('over the budget')
      problems.push(...cost.wrong)
      const png = await page.screenshot({ path: join(out, `${name}.png`), animations: 'disabled' })
      // The launcher's picture, small enough for it.
      if (scene === 'poster') writeFileSync(join(out, 'poster.webp'), Buffer.from(await page.evaluate(async (data) => {
        const i = new Image()
        i.src = `data:image/png;base64,${data}`
        await i.decode()
        const c = document.createElement('canvas')
        Object.assign(c, { width: i.width, height: i.height }).getContext('2d')!.drawImage(i, 0, 0)
        return c.toDataURL('image/webp', 0.86).split(',')[1]!
      }, png.toString('base64')), 'base64'))
      if (scene === 'cast') {
        const shot = () => page.screenshot({ animations: 'disabled' })
        const before = await shot()
        const [drew, drawn] = await page.evaluate(() => window.kit!.blink())
        if (drew !== drawn) problems.push(`the stage draws something else once the WebGL context is back: ${await differs(page, drew, drawn)}`)
        // The picture must come back, and exactly. A slow machine may take a moment to show it.
        const from = Date.now()
        let after = await shot()
        const first = before.equals(after) ? '' : await differs(page, before.toString('base64'), after.toString('base64'))
        while (!before.equals(after) && Date.now() - from < 5000) {
          await page.waitForTimeout(200)
          after = await shot()
        }
        if (!before.equals(after)) {
          problems.push(`the page still looks different ${Date.now() - from} ms after the WebGL context was lost and came back: ${await differs(page, before.toString('base64'), after.toString('base64'))}`)
          await page.screenshot({ path: join(out, 'kit-cast-restored-phone.png'), animations: 'disabled' })
        } else if (first) console.log(`     ${name}: right again ${Date.now() - from} ms after the WebGL context came back (at first: ${first})`)
      }
      const left = await page.evaluate(() => window.kit!.close())
      if (left) problems.push('something was left on the stage after it closed')
      await page.close()
      console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name}  ${Math.round(cost.triangles / 1000)}k triangles, ${cost.calls} draws, loaded in ${Math.round(cost.loaded)} ms, first picture at ${Math.round(cost.opened)} ms`)
      failures.push(...problems.map((p) => `${name}: ${p}`))
    }
    if (!only || only === 'game') failures.push(...(await captureGame(browser, url, out)))
  } finally {
    await browser.close()
    close()
  }
  return failures
}

/** How two PNGs (in base64) differ, in words. */
function differs(page: Page, a: string, b: string): Promise<string> {
  return page.evaluate(async (pngs) => {
    const [x, y] = await Promise.all(pngs.map(async (png) => {
      const i = new Image()
      i.src = `data:image/png;base64,${png}`
      await i.decode()
      const c = new OffscreenCanvas(i.width, i.height).getContext('2d')!
      c.drawImage(i, 0, 0)
      return c.getImageData(0, 0, i.width, i.height)
    })) as [ImageData, ImageData]
    let n = 0, most = 0, left = x.width, right = 0, top = x.height, bottom = 0
    for (let i = 0; i < x.data.length; i += 4) {
      const d = Math.max(...[0, 1, 2].map((k) => Math.abs(x.data[i + k]! - y.data[i + k]!)))
      if (!d) continue
      const px = (i / 4) % x.width, py = Math.floor(i / 4 / x.width)
      n++
      most = Math.max(most, d)
      left = Math.min(left, px)
      right = Math.max(right, px)
      top = Math.min(top, py)
      bottom = Math.max(bottom, py)
    }
    return n ? `${n} of ${x.width * x.height} pixels, by up to ${most} of 255, within ${left},${top} to ${right},${bottom}` : 'no pixel differs'
  }, [a, b])
}

declare const gc: () => void

/** The example game, through the shell: what goes wrong between the two. */
async function captureGame(browser: Browser, url: string, out: string): Promise<string[]> {
  const problems: string[] = []
  const open = async (before: string) => {
    const page = await browser.newPage({ viewport: { width: 390, height: 780 } })
    page.on('pageerror', (e) => problems.push(`exception: ${e.message}`))
    await page.addInitScript(before)
    return page
  }

  // One shape fails to download, once.
  const page = await open(`
    window.drew = []
    const get = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind, o) {
      if (kind.startsWith('webgl')) window.drew.push(new WeakRef(this))
      return get.call(this, kind, o)
    }`)
  await page.route('**/kit-milo*', (r) => r.abort(), { times: 1 })
  await page.goto(`${url}/kit.html?game`)
  await page.click('[data-retry]')
  // Help opens before the first frame: there is a picture behind it all the same.
  await page.click('[data-act="help"]')
  // (`waitForSelector` would keep hold of the canvas, and count as a leak below.)
  const works = await page.locator('.kit canvas').waitFor({ timeout: 30000 }).then(() => true, () => false)
  await page.screenshot({ path: join(out, 'kit-game-phone.png') })
  if (!works) problems.push('Try again did not start the game after a download failed')
  else {
    await page.click('[data-close]')
    for (let i = 0; i < 5; i++) {
      await page.waitForTimeout(600)
      await page.click('[data-act="restart"]')
    }
    await page.waitForTimeout(600)
    await page.evaluate(() => window.leave!())
    const alive = await page.evaluate(async () => {
      for (let i = 0; i < 5; i++) {
        await new Promise((done) => setTimeout(done, 100))
        gc()
      }
      return (window as unknown as { drew: WeakRef<object>[] }).drew.filter((x) => x.deref()).length
    })
    if (alive) problems.push(`${alive} of 6 renderers were still in memory after the game was left`)
  }
  await page.close()

  const bare = await open('HTMLCanvasElement.prototype.getContext = () => null')
  await bare.goto(`${url}/kit.html?game`)
  const said = await bare.waitForSelector('[data-retry]', { timeout: 30000 }).then(() => bare.locator('.stage').textContent(), () => null)
  await bare.screenshot({ path: join(out, 'kit-game-no-webgl-phone.png') })
  if (!said?.includes('WebGL')) problems.push(`without WebGL the stage says ${said}`)
  await bare.close()

  console.log(`${problems.length ? 'FAIL' : 'ok  '} kit-game-phone`)
  return problems.map((p) => `kit-game-phone: ${p}`)
}
