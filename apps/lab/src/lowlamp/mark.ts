/** The mark on the lamp's bar: what the way home costs from here with this bag, and the moment it is passed. */
import { Flood } from './paths.ts'
import { floodHome, homeCostIn } from './sim.ts'
import type { Game } from './sim.ts'
import { cell } from './world.ts'

const FLOOD_EVERY_S = 0.25
/** So much lamp above the mark before it counts as safe again: the two must not flutter on the way up. */
const SAFE_S = 0.4

export class Mark {
    /** Seconds of lamp. */
    costS = 0
    /** True while the lamp no longer reaches. */
    over = false
    readonly #flood = new Flood()
    #age = 0
    #count = -1
    #at = -1

    /** Call once a frame. Says when the mark is passed, and when it is safe again. */
    update(game: Game, dt: number): 'over' | 'safe' | null {
        if (game.y === 0 || game.mode === 'out' || game.mode === 'end') {
            this.costS = 0
            this.over = false
            this.#age = 0
            return null
        }
        this.#age -= dt
        // The bag changes the price of every tile, so a piece more or less is seen in the same frame. And a tile dug a
        // moment ago is not in the old flood, which must not look like a way that closed.
        const at = cell(game.x, game.y)
        const strange = at !== this.#at && !Number.isFinite(this.#flood.timeTo(game.x, game.y))
        this.#at = at
        if (this.#age <= 0 || this.#count !== game.bag.count || strange) {
            this.#age = FLOOD_EVERY_S
            this.#count = game.bag.count
            floodHome(game, this.#flood)
        }
        this.costS = homeCostIn(game, this.#flood)
        if (!this.over && game.lampS < this.costS) {
            this.over = true
            return 'over'
        }
        if (this.over && game.lampS > this.costS + SAFE_S) {
            this.over = false
            return 'safe'
        }
        return null
    }
}
