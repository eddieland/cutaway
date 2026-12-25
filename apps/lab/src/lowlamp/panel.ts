/** Everything on the page that is not the picture: the lamp and the bag, the shop, the buttons, the words. */
import { canvasOf, drawSprite } from './art.ts'
import type { Art } from './art.ts'
import { LINES, SHOP, nextTier } from './shop.ts'
import type { Line } from './shop.ts'
import { bagSize, homeTime, lampFull } from './sim.ts'
import type { Game } from './sim.ts'
import { SPRITES } from './sprites.ts'
import type { SpriteName } from './sprites.ts'
import { LAYER_ROWS } from './world.ts'

export const LAYERS = [
    { name: 'The loam', rule: 'Sand has nothing to stand on once you dig below it.' },
    { name: 'The blue clay', rule: 'Water runs down your shaft. In water the lamp burns twice as fast.' },
    { name: 'The slate', rule: 'Green is gas. Crack it, then run: the blast digs for you.' },
    { name: 'The hot rock', rule: 'Do not stand still. The heat eats your lamp.' },
    { name: 'The old halls', rule: 'Somebody built this. Wake the lamps, and they fill yours.' },
] as const

export interface Presses {
    buy: (line: Line) => void
    down: () => void
    home: () => void
    bomb: () => void
    map: () => void
    quiet: () => boolean
    over: () => void
}

function make<K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className: string,
    parent: HTMLElement,
    text = '',
): HTMLElementTagNameMap[K] {
    const element = document.createElement(tag)
    element.className = className
    element.textContent = text
    parent.append(element)
    return element
}

function setText(element: HTMLElement, text: string): void {
    if (element.textContent !== text) {
        element.textContent = text
    }
}

export const clockText = (s: number): string => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`

interface Card {
    button: HTMLButtonElement
    name: HTMLElement
    does: HTMLElement
    price: HTMLElement
    fill: HTMLElement
}

export class Panel {
    /** CSS pixels from the bottom of the page that the open shop covers. */
    covered = 0
    /** The same from the right, on a wide page. */
    coveredRight = 0
    readonly #root: HTMLElement
    readonly #lamp: HTMLElement
    readonly #lampFill: HTMLElement
    readonly #notch: HTMLElement
    readonly #bag: HTMLElement
    readonly #bagFill: HTMLElement
    readonly #coins: HTMLElement
    readonly #depth: HTMLElement
    readonly #home: HTMLButtonElement
    readonly #homeText: HTMLElement
    readonly #bomb: HTMLButtonElement
    readonly #bombText: HTMLElement
    readonly #shop: HTMLElement
    readonly #cards = new Map<Line, Card>()
    readonly #say: HTMLElement
    readonly #sayTitle: HTMLElement
    readonly #sayText: HTMLElement
    readonly #lift: HTMLButtonElement
    readonly #whole: HTMLElement
    readonly #labels: HTMLElement
    #sayLeft = 0
    #homeAge = 0
    #homeS = 0
    #shownCoins = 0
    readonly #art: Art

    constructor(root: HTMLElement, art: Art, presses: Presses) {
        this.#root = root
        this.#art = art
        const top = make('div', 'top', root)
        const bars = make('div', 'bars', top)
        this.#lamp = make('div', 'bar lamp', bars)
        this.#lamp.append(this.#icon('icon-lamp'))
        const lampTrack = make('div', 'track', this.#lamp)
        this.#lampFill = make('i', 'fill', lampTrack)
        this.#notch = make('b', 'notch', lampTrack)
        this.#notch.title = 'What the way home takes'
        const bagRow = make('div', 'bar bag', bars)
        bagRow.append(this.#icon('icon-bag'))
        const bagTrack = make('div', 'track', bagRow)
        this.#bagFill = make('i', 'fill', bagTrack)
        this.#bag = make('span', 'count', bagRow)
        const purse = make('div', 'purse', top)
        const coins = make('div', 'coins', purse)
        coins.append(this.#icon('icon-coin'))
        this.#coins = make('span', '', coins, '0')
        this.#depth = make('div', 'depth', purse)

        const corner = make('div', 'corner', root)
        const map = make('button', 'small', corner, 'Map')
        map.addEventListener('click', presses.map)
        const quiet = make('button', 'small', corner, 'Sound')
        quiet.addEventListener('click', () => {
            quiet.classList.toggle('off', presses.quiet())
        })
        this.quietButton = quiet

        const acts = make('div', 'acts', root)
        this.#bomb = make('button', 'act', acts)
        this.#bomb.append(this.#icon('icon-bomb'))
        this.#bombText = make('span', '', this.#bomb)
        this.#bomb.addEventListener('click', presses.bomb)
        this.#home = make('button', 'act', acts)
        this.#home.append(this.#icon('icon-way'))
        this.#homeText = make('span', '', this.#home, 'Home')
        this.#home.addEventListener('click', presses.home)

        this.#say = make('div', 'say', root)
        this.#say.setAttribute('role', 'status')
        this.#sayTitle = make('strong', '', this.#say)
        this.#sayText = make('span', '', this.#say)

        this.#shop = make('section', 'shop', root)
        const cards = make('div', 'cards', this.#shop)
        for (const line of LINES) {
            const button = make('button', 'card', cards)
            button.append(this.#icon(`icon-${line}`))
            const words = make('span', 'words', button)
            const name = make('strong', '', words)
            const does = make('span', 'does', words)
            const price = make('span', 'price', button)
            const track = make('span', 'saved', button)
            const fill = make('i', '', track)
            button.addEventListener('click', () => {
                presses.buy(line)
            })
            this.#cards.set(line, { button, name, does, price, fill })
        }
        const go = make('div', 'go', this.#shop)
        const down = make('button', 'down', go, 'Dig')
        down.addEventListener('click', presses.down)
        this.#lift = make('button', 'down', go, 'Take the lift')
        this.#lift.addEventListener('click', presses.home)

        this.#whole = make('div', 'whole', root)
        this.#labels = make('div', 'labels', root)
        this.#presses = presses
    }

    readonly quietButton: HTMLButtonElement
    readonly #presses: Presses

    #icon(name: SpriteName): HTMLCanvasElement {
        const { w, h } = SPRITES[name]
        const [canvas, ctx] = canvasOf(w, h)
        drawSprite(ctx, this.#art, name, 0, 0, 0)
        canvas.className = 'icon'
        return canvas
    }

    say(title: string, text: string, lastS = 5): void {
        setText(this.#sayTitle, title)
        setText(this.#sayText, text)
        this.#say.classList.add('on')
        this.#sayLeft = lastS
    }

    hush(): void {
        this.#sayLeft = 0
        this.#say.classList.remove('on')
    }

    update(game: Game, shopOpen: boolean, dt: number): void {
        if (this.#sayLeft > 0) {
            this.#sayLeft -= dt
            if (this.#sayLeft <= 0) {
                this.#say.classList.remove('on')
            }
        }
        const full = lampFull(game)
        const share = Math.max(0, game.lampS / full)
        this.#lampFill.style.transform = `scaleX(${share})`
        // The way home is flooded a few times a second, not each frame.
        this.#homeAge -= dt
        if (this.#homeAge <= 0) {
            this.#homeAge = 0.25
            this.#homeS = homeTime(game)
        }
        const home = Number.isFinite(this.#homeS) ? this.#homeS : full
        this.#notch.style.left = `${Math.min(100, (home / full) * 100)}%`
        this.#notch.classList.toggle('off', game.y === 0)
        const late = game.y > 0 && game.lampS < home + 4
        this.#lamp.classList.toggle('late', late)
        const size = bagSize(game)
        this.#bagFill.style.transform = `scaleX(${game.bag.count / size})`
        setText(this.#bag, `${game.bag.count}/${size}`)
        this.#bag.classList.toggle('full', game.bag.count >= size)
        // Coins count up, so that a sale can be watched.
        const gap = game.coins - this.#shownCoins
        this.#shownCoins = Math.abs(gap) < 1 ? game.coins : this.#shownCoins + gap * Math.min(1, dt * 7)
        setText(this.#coins, String(Math.round(this.#shownCoins)))
        setText(this.#depth, game.y === 0 ? 'camp' : `${game.y} m`)
        const below = game.y > 0 && game.mode === 'free'
        this.#home.hidden = !(below && game.levels.way >= 2)
        this.#bomb.hidden = !(below && game.levels.bomb >= 1)
        this.#bomb.disabled = game.bombs === 0
        setText(this.#bombText, `Bomb ${game.bombs}`)
        setText(this.#homeText, 'Home')
        this.#shop.classList.toggle('open', shopOpen)
        this.#shop.inert = !shopOpen
        this.covered = shopOpen && innerHeight > innerWidth ? this.#shop.offsetHeight : 0
        this.coveredRight = shopOpen && innerHeight <= innerWidth ? this.#shop.offsetWidth : 0
        if (shopOpen) {
            this.#lift.hidden = game.levels.way < 3 || game.landing < 0
            this.#fillCards(game)
        }
    }

    #fillCards(game: Game): void {
        for (const [line, card] of this.#cards) {
            const tier = nextTier(game.levels, line)
            if (tier === undefined) {
                setText(card.name, SHOP[line].at(-1)?.name ?? '')
                setText(card.does, 'Nothing better is made.')
                setText(card.price, 'yours')
                card.button.disabled = true
                card.button.classList.add('done')
                continue
            }
            const enough = game.coins >= tier.price
            setText(card.name, tier.name)
            setText(card.does, tier.does)
            setText(card.price, String(tier.price))
            card.button.disabled = !enough
            card.button.classList.toggle('enough', enough)
            card.fill.style.transform = `scaleX(${Math.min(1, game.coins / tier.price)})`
        }
    }

    /** The page while the camera is pulled out. */
    showWhole(why: 'map' | 'end', game: Game, rowOnPage: (row: number) => { x: number; y: number }): void {
        const { over, map } = this.#presses
        const whole = this.#whole
        whole.replaceChildren()
        whole.classList.add('on')
        whole.classList.toggle('end', why === 'end')
        if (why === 'end') {
            make('h1', '', whole, 'It was never lost. It was waiting for a way out.')
            const dug = game.dug.toLocaleString('en-US')
            make(
                'p',
                '',
                whole,
                `You dug it one: ${dug} tiles in ${game.trip} trips and ${Math.round(game.foundS / 60)} minutes.`,
            )
        }
        if (why === 'end') {
            make('small', '', whole, 'Tap the picture to see it alone.')
        }
        const row = make('div', 'row', whole)
        const back = make('button', 'down', row, why === 'end' ? 'Keep digging' : 'Back')
        back.addEventListener('click', map)
        const again = make('button', 'small', row, 'New ground')
        again.addEventListener('click', () => {
            // Two taps, since it takes the whole shaft away.
            if (again.classList.contains('sure')) {
                over()
            } else {
                again.classList.add('sure')
                setText(again, 'Leave this shaft for good?')
            }
        })
        this.#labels.replaceChildren()
        for (const [n, layer] of LAYERS.entries()) {
            if (n < game.layersMet) {
                const at = rowOnPage(2 + n * LAYER_ROWS)
                const label = make('span', '', this.#labels, layer.name)
                label.style.top = `${at.y}px`
                label.style.left = `${Math.max(8, at.x - 132)}px`
            }
        }
    }

    /** Only the picture. */
    clear(): void {
        this.hush()
        this.#root.classList.add('pulled')
    }

    toggleWhole(): void {
        this.#whole.classList.toggle('on')
    }

    hideWhole(): void {
        this.#root.classList.remove('pulled')
        this.#whole.classList.remove('on')
        this.#labels.replaceChildren()
    }
}
