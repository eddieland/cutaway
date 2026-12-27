import type { Page } from 'playwright'

/**
 * Finishes runs for a test, in the player's place: from here on the page's own bot steers and holds the keys, and the
 * game takes it for the player. Nobody can do that with made-up touches on a machine that draws a few frames a second.
 *
 * A run that was taken over goes on with an expert: from some places in the middle of Long Water a beginner never gets
 * home, but rocks to and fro on a ramp until the test gives up.
 */
export const finishAs = async (page: Page, skill: 'beginner' | 'regular' | 'expert' = 'expert', seed = 3): Promise<void> => {
    await page.route('**/src/app/main.ts*', async (route) => {
        // The server hangs up on a quiet connection, sometimes just as this asks on it.
        const response = await route.fetch({ maxRetries: 3 })
        const text = await response.text()
        const asked = 'session.bot?.(run) ?? {'
        if (!text.includes(asked)) {
            throw new Error('main.ts reads the hands in another way now: tools/pilot.ts has to follow')
        }
        const body = `${text.replace(asked, 'session.bot?.(run) ?? pilot(run) ?? {')}
let pilotBot = null
let piloted = null
function pilot(run) {
    if (piloted !== run) {
        piloted = run
        pilotBot = makeBot(session.settings, run.tick === 0 ? '${skill}' : 'expert', ${seed})
    }
    return pilotBot(run)
}`
        await route.fulfill({ response, body })
    })
}

/**
 * A run of forty seconds in a few: while `globalThis.hurries` is true, every frame is a ninth of a second to the game.
 * It counts at most that much for one frame anyway, on a slow machine. Nothing is drawn meanwhile, because nobody looks
 * and because a software renderer takes most of its time for it.
 */
export const hurry = (page: Page): Promise<unknown> =>
    page.addInitScript(() => {
        const hurries = (): boolean => Reflect.get(globalThis, 'hurries') === true
        for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced'] as const) {
            const draw = WebGL2RenderingContext.prototype[name] as (...all: unknown[]) => void
            Object.assign(WebGL2RenderingContext.prototype, {
                [name](...all: unknown[]) {
                    if (!hurries()) {
                        draw.apply(this, all)
                    }
                },
            })
        }
        let ahead = 0
        const now = performance.now.bind(performance)
        const real = requestAnimationFrame.bind(globalThis)
        performance.now = () => now() + ahead
        globalThis.requestAnimationFrame = (callback) =>
            real(() => {
                if (hurries()) {
                    ahead += 100
                }
                callback(performance.now())
            })
    })
