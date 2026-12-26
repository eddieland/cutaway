/** Run after npm run build. Each command waits the stated number of game seconds, then taps a visible target. */
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

import { chromium } from 'playwright'
import { preview } from 'vite'

const root = fileURLToPath(new URL('../../../', import.meta.url))
const out = `${root}.lab/island`
await mkdir(out, { recursive: true })
const server = await preview({ root: `${root}apps/lab`, preview: { host: '127.0.0.1', port: 4195, strictPort: true } })
const browser = await chromium.launch({
    args:
        process.env['EGL_PLATFORM'] === 'surfaceless'
            ? ['--use-gl=angle', '--use-angle=gl-egl', '--ignore-gpu-blocklist']
            : ['--enable-unsafe-swiftshader'],
})

// Asterisk takes a frame. An at-sign walks by map. Question mark checks a visible consequence.
const routes = {
    ranger: `
0:*beach 4:*depart 7:*gap 8:*routes 0.4:pin-wheel 5.8:*wheel 1:to-prize 5.6:*terms 0.5:wager
2.73:answer 8:?Won 1:*prize 0.7:victory 5.1:fit 1.7:*return 0.2:to-boat 4:*pier 1:sail 9.4:?Ranger 0:*home`,
    miller: `
0.1:pin-stem 3.3:work-stem 56:to-bench 5:to-cart 5:load 1:to-bench 4:*terms 1:share
2.2:*pole 1:to-wheel 5:fit 1.7:to-boat 4:*pier 1:sail 9.4:?Miller 0:*home`,
    veteran: `
0:*arrival 1.4:pin-wheel 4.8:to-prize 4.1:*prize 1:engage
1.8:*rail 0.7:*lift 0.23:answer 0.34:*answer
7:?Won 0.7:victory 5.1:fit 1.7:to-boat 4:sail 5:*wake 4.3:*across 0:?Enter`,
    impatient: `
0:*arrival 0.8:pin-rook 2.5:*rook 0.5:engage 1.5:*peck 9.2:done 1:@ram 1:engage 7:?Fell 0.8:*fall
0.5:done 0.8:@prize 1:engage 11:?mudPie 0.7:*lost 1:retry 6.9:?Fell 0.8:retry
2.8:answer 7:?Won 0.7:victory 5:fit 1:to-boat 4.1:sail 9.2:?Enter`,
    silent: `
0:*arrival 2.3:pin-stem 3.3:sound 1.5:*tap 1.1:to-cap 4:*roost
1.8:high 1.5:*cut 1:*ripe 0.1:catch 1.9:low 3.2:catch 1.9:high 2.4:catch
2:high 2.8:catch 1.9:low 2.3:catch 1.9:low 3.3:catch 2:?Wax
2:to-bench 5.4:*recipe 2.6:to-cart 3:load 1.6:bag 2.5:*full
1.7:bag 2:to-nell 4:*sale 3:sell-wood 2:@bench 2:work-wax 5:*shoulder
1.4:to-wheel 4:*gap 2:fit 2:*flag 3:to-boat 4.3:*boat 2.5:sail 4.3:*sea 5:*across 0:?Enter`,
    new: `
0:*arrival 5:ground 4:map 2:*chart 5:pin-wheel 4:*wheel 3:to-bench 6:to-cart 4:*cart 2:load 4:bag
5:bag 3:to-nell 7:sell-wood 4:sell-shafts 5:@field 4:work-reap 49:to-oven
5:work-bake 3:?need 3:bag 5:sheaf 3:drop 2:drop 2:drop 3:bag
4:@bench 4:work-bind 31:@oven 4:work-bake 32:to-nell 5:sell-roll
5:@rook 4:borrow 2:*kit 2:Half 3:Bow 3:wear 4:engage 1.55:answer 1.9:eat
14:done 4:@ram 4:engage 16:done 4:kit 4:Pure 3:Blade 4:wear
5:@ram 5:engage 2.5:*rise 0.18:back 0.56:*short 1.87:flare 1.31:back 3.56:back 2.42:flare 1.2:answer 0.63:eat 5:done
5:@latch 4:engage 7:done 4:@latch 4:engage 2.07:answer 1.2:back 0.61:flare 1.83:answer 4:done
4:@nell 4:buy-roll 4:@latch 4:engage 2.11:answer 1.15:back 0.68:flare 1.76:answer 0.63:eat 4:done
4:@nell 4:sell-scale 4:@stem 4:work-stem 16:*draw 23:bag 5:bag 11:to-bench 6:to-cart 5:load 4:to-bench
4:work-wax 6:to-wheel 6:fit 4:to-boat 4:*crew 3:bag 4:bag 3:sail 4:*sea 5.5:*across 0:?Enter`,
}

async function play(name: keyof typeof routes) {
    const touch = name === 'silent' || name === 'impatient' || name === 'ranger' || name === 'miller'
    const viewport = touch ? { width: 390, height: 844 } : { width: 1440, height: 900 }
    const page = await browser.newPage({ viewport, hasTouch: touch, isMobile: touch })
    const errors: string[] = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
        if (m.type() === 'error') {
            errors.push(m.text())
        }
    })
    // The browser runs the unmodified game. Between sampled frames skip triangle submission on software GL.
    // Keep the animation clock, projection, inputs, pose, combat, audio, work and DOM updates running.
    await page.addInitScript(() => {
        const calls: FrameRequestCallback[] = []
        let clock = 1000
        let show = false
        const gl = WebGL2RenderingContext.prototype
        // oxlint-disable-next-line typescript/unbound-method -- applied below with the original rendering context
        const submit = gl.drawElementsInstanced
        // oxlint-disable-next-line typescript/unbound-method -- same receiver as the draw above
        const clear = gl.clear
        gl.clear = function (mask) {
            if (show) {
                clear.call(this, mask)
            }
        }
        gl.drawElementsInstanced = function (...args) {
            if (show) {
                submit.apply(this, args)
            }
        }
        globalThis.requestAnimationFrame = (callback) => calls.push(callback)
        document.addEventListener('island-frame', (e) => {
            if (!(e instanceof CustomEvent)) {
                return
            }
            const ms = Number(e.detail)
            show = ms === 0
            clock += ms
            const fn = calls.shift()
            if (!fn) {
                throw new Error('Missing animation frame')
            }
            fn(clock)
        })
    })
    await page.goto(`http://127.0.0.1:4195/island.html`)
    let elapsed = 0
    let castOff = 0
    let peak = 0
    let clicks = 0
    let first = -1
    const log: string[] = []
    async function advance(seconds: number) {
        elapsed += seconds
        await page.evaluate(
            (ms) => {
                let left = ms
                do {
                    const dt = Math.min(left, 160)
                    document.dispatchEvent(new CustomEvent('island-frame', { detail: dt }))
                    left -= dt
                } while (left > 0)
            },
            Math.round(seconds * 1000),
        )
    }
    async function shot(key: string) {
        await advance(0)
        await page.screenshot({ path: `${out}/${name}-${key}.png` })
    }
    async function tap(id: string) {
        if (first < 0) {
            first = elapsed
        }
        const selector = id === 'sheaf' ? '[aria-label="Sheaf"]' : `#${id}`
        const where =
            id === 'ground'
                ? { x: viewport.width * 0.43, y: viewport.height * 0.67 }
                : await page
                      .locator(selector)
                      .first()
                      .evaluate(
                          (el) => {
                              const r = el.getBoundingClientRect()
                              const x = r.x + r.width / 2,
                                  y = r.y + r.height / 2
                              if (
                                  !r.width ||
                                  !el.contains(document.elementFromPoint(x, y)) ||
                                  el.matches(':disabled')
                              ) {
                                  throw new Error(`Blocked ${el.id} at ${x},${y}. ${document.body.textContent}`)
                              }
                              return { x, y }
                          },
                          undefined,
                          { timeout: 1800 },
                      )
        if (touch) {
            await page.touchscreen.tap(where.x, where.y)
        } else {
            await page.mouse.click(where.x, where.y)
        }
        clicks++
    }
    // oxlint-disable-next-line unicorn/prefer-dom-node-text-content -- exclude hidden pins from word count
    const read = () => page.locator('body').innerText()
    async function command(input: string) {
        const [dt, key = ''] = input.split(':')
        // Let a newly docked panel resize the camera before recording the last second of the shot.
        if (key.startsWith('*') && Number(dt) > 1) {
            await advance(Number(dt) - 1)
            await page.evaluate(() => document.body.offsetHeight)
            await advance(1)
        } else {
            await advance(Number(dt))
        }
        const before = await read()
        peak = Math.max(peak, before.trim().split(/\s+/u).length)
        if (key === 'sail') {
            castOff = elapsed
        }
        log.push(`${elapsed.toFixed(2)} ${key} · ${before.replaceAll(/\s+/gu, ' ')}`)
        if (key.startsWith('*')) {
            await shot(key.slice(1))
        } else if (key.startsWith('?')) {
            assert.ok(before.includes(key.slice(1)), before)
        } else if (key.startsWith('@')) {
            await tap('map')
            await advance(touch ? 1.6 : 3.7)
            await tap(`pin-${key.slice(1)}`)
            let count = 0
            // oxlint-disable-next-line no-await-in-loop -- test arrival after each leg
            while (count++ < 60 && !(await page.locator('section').isVisible())) {
                // oxlint-disable-next-line no-await-in-loop -- stop walking at the first visible interaction
                await advance(0.24)
            }
            await advance(0.88)
        } else {
            await tap(key)
        }
    }
    try {
        await page.evaluate(() => document.fonts.ready)
        await advance(0)
        const words = (await read()).trim().split(/\s+/u).length
        for (const id of ['pin-stem', 'pin-rook']) {
            // oxlint-disable-next-line no-await-in-loop -- inspect each opening alternative before acting
            assert.ok(await page.locator(`#${id}`).isVisible())
        }
        for (const input of routes[name].trim().split(/\s+/u)) {
            // oxlint-disable-next-line no-await-in-loop -- every tap depends on the previous one
            await command(input)
        }
        assert.ok((await read()).includes('Mail delivered'))
        await tap('enter')
        await page.waitForURL(/\/old-world\.html\?skip$/u)
        await page.evaluate(() => document.fonts.ready)
        await shot('town')
        assert.ok(await page.locator('#town #tool-0').isVisible(), 'Town satchel')
        assert.deepEqual(errors, [])
        process.stdout.write(
            `${name} · ${words} opening · ${peak} peak · 0 forced · ${first}s · ${clicks} taps · ` +
                `${castOff.toFixed(2)}s off · ${elapsed.toFixed(2)}s checked\n`,
        )
    } catch (error) {
        process.stderr.write(`${name}\n${log.slice(-4).join('\n')}\n${errors.join('\n')}\n`)
        throw error
    } finally {
        await writeFile(`${out}/${name}.log`, log.join('\n'))
        await page.close()
    }
}
try {
    for (const name of ['ranger', 'miller', 'veteran', 'impatient', 'silent', 'new'] as const) {
        if (process.argv.length === 2 || process.argv.includes(name)) {
            // oxlint-disable-next-line no-await-in-loop -- share one software GPU
            await play(name)
        }
    }
} finally {
    await browser.close()
    await server.close()
}
