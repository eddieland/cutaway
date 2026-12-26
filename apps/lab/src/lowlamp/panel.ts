/** Everything on the page that is not the picture: the lamp and the bag, the shop, the buttons, the words. */
import { canvasOf, drawSprite } from './art.ts'
import type { Art } from './art.ts'
import type { Mark } from './mark.ts'
import { LINES, SHOP, nextTier } from './shop.ts'
import type { Line } from './shop.ts'
import { bagSize, lampFull, leastOf, pieceLayer } from './sim.ts'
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
    shed: () => void
    balloon: () => void
    map: () => void
    stick: () => void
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

/**
 * For what is pressed while the other thumb holds the stick: a browser makes no click of a second finger, so the button
 * acts as soon as it is touched. A click without a finger comes from the keyboard.
 */
function atOnce(button: HTMLButtonElement, press: () => void): void {
    button.addEventListener('pointerdown', press)
    button.addEventListener('click', (event) => {
        if (event.detail === 0) {
            press()
        }
    })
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

const ORE_ART = ['ore-1', 'ore-2', 'ore-3', 'ore-4', 'ore-5'] as const

export class Panel {
    /** CSS pixels from the bottom of the page that the open shop covers. */
    covered = 0
    /** The same from the right, on a wide page. */
    coveredRight = 0
    readonly #root: HTMLElement
    readonly #lamp: HTMLElement
    readonly #lampFill: HTMLElement
    readonly #owed: HTMLElement
    readonly #notch: HTMLElement
    readonly #shed: HTMLButtonElement
    readonly #shedPicture: CanvasRenderingContext2D
    readonly #shedText: HTMLElement
    #shedPiece = -1
    #bagCount = 0
    readonly #balloon: HTMLButtonElement
    readonly #balloonText: HTMLElement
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
        // The part of the lamp that the way home has already spoken for.
        this.#owed = make('i', 'owed', lampTrack)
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
        const stick = make('button', 'small stick-button', corner, 'Stick')
        stick.addEventListener('click', presses.stick)
        const quiet = make('button', 'small', corner, 'Sound')
        quiet.addEventListener('click', () => {
            quiet.classList.toggle('off', presses.quiet())
        })
        this.quietButton = quiet

        // In the corner of the other thumb. It shows the piece that would go.
        this.#shed = make('button', 'act shed', root)
        const [shedCanvas, shedPicture] = canvasOf(16, 16)
        shedCanvas.className = 'icon'
        this.#shed.append(shedCanvas)
        this.#shedPicture = shedPicture
        this.#shedText = make('span', '', this.#shed)
        atOnce(this.#shed, presses.shed)

        const acts = make('div', 'acts', root)
        this.#balloon = make('button', 'act', acts)
        const [balloonCanvas, balloonPicture] = canvasOf(16, 16)
        // Its paper only: the upper half of the picture.
        drawSprite(balloonPicture, art, 'balloon', 0, 0, 0)
        balloonCanvas.className = 'icon'
        this.#balloon.append(balloonCanvas)
        this.#balloonText = make('span', '', this.#balloon)
        atOnce(this.#balloon, presses.balloon)
        this.#bomb = make('button', 'act', acts)
        this.#bomb.append(this.#icon('icon-bomb'))
        this.#bombText = make('span', '', this.#bomb)
        atOnce(this.#bomb, presses.bomb)
        this.#home = make('button', 'act', acts)
        this.#home.append(this.#icon('icon-way'))
        this.#homeText = make('span', '', this.#home, 'Home')
        atOnce(this.#home, presses.home)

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

    update(game: Game, mark: Mark, shopOpen: boolean, dt: number, keys: boolean): void {
        if (this.#sayLeft > 0) {
            this.#sayLeft -= dt
            if (this.#sayLeft <= 0) {
                this.#say.classList.remove('on')
            }
        }
        const full = lampFull(game)
        const share = Math.max(0, game.lampS / full)
        this.#lampFill.style.transform = `scaleX(${share})`
        const owed = Math.min(1, mark.costS / full)
        this.#notch.style.left = `${owed * 100}%`
        // What is spoken for is dark, and what is left of the lamp beyond it is yours to dig with.
        this.#owed.style.transform = `scaleX(${Math.min(owed, share)})`
        this.#notch.classList.toggle('off', game.y === 0)
        this.#lamp.classList.toggle('late', mark.over)
        if (game.bag.count !== this.#bagCount) {
            if (game.y > 0) {
                this.#notch.animate([{ transform: 'scale(2.6, 1.7)' }, { transform: 'none' }], 320)
            }
            this.#bagCount = game.bag.count
        }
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
        const outside = game.y > 0 && (game.mode === 'free' || game.mode === 'ride')
        this.#shed.hidden = !(outside && game.bag.count > 0)
        this.#shed.classList.toggle('urge', mark.over)
        setText(this.#shedText, keys ? 'Drop (X)' : 'Drop')
        const piece = game.bag.pieces[leastOf(game.bag)] ?? -1
        if (piece !== this.#shedPiece && piece >= 0) {
            this.#shedPiece = piece
            this.#shedPicture.clearRect(0, 0, 16, 16)
            drawSprite(this.#shedPicture, this.#art, ORE_ART[pieceLayer(piece)] ?? 'ore-1', 2, 0, 0)
        }
        this.#balloon.hidden = !(outside && game.levels.bag >= 4)
        this.#balloon.disabled = game.balloons === 0 || game.bag.count === 0
        setText(this.#balloonText, `Fly ${game.balloons}${keys ? ' (F)' : ''}`)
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
