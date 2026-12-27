import type { Bout, Order } from '../combat/bout.ts'
import { forecast } from '../combat/forecast.ts'
import type { Input } from '../input.ts'
import type { Road } from '../beasts/field.ts'
import { keeperTalk } from './keeper.ts'
import { isRun, orderFor } from './lodge.ts'
import { button } from '../menus/index.ts'
import type { Icon } from '../menus/index.ts'
import { braid, bush, fibre, logs, truffle, wick } from './cargo.ts'
import { foot } from './places.ts'
import { needs, offer } from './residents.ts'

const jobs = {
    coppice: 'Cutting firewood', cast: 'Fishing the south bank', boards: 'Cutting bar timber', hew: 'Shaping the oak bar',
    stack: 'Banking the stove', peat: 'Lighting the peat', chowder: 'Simmering the chowder', bread: 'Setting out supper',
    hang: 'Fitting the bar', balance: 'Hanging the bell',
    cut: 'Cutting the oak', bind: 'Lashing the rungs', raise: 'Raising the ladder',
    climb: 'Up the rungs', down: 'Down the rungs', gather: 'Cutting blue wick',
    listen: 'Two bells · Low, then high', ride: 'On the cart rope',
}
const walks = {
    coppice: 'Blasted oak', cast: 'South bridge', boards: 'Crook oak', hew: 'Binding jig', baker: 'Pell’s oven',
    tree: 'Crook oak', jig: 'Binding jig', fork: 'West road', trail: 'Long trail', echo: 'Under the caps',
    lodge: 'West lodge', market: 'Walking to the market', home: 'Bellwick', load: 'Back to the ladder',
}
const orders: Order[] = ['answer', 'back', 'eat', 'flare', 'close']

export function westPanel(game: Road, ui: Input, unlock: () => void) {
    const { state, west } = game
    const { data } = west
    const { pack, bag } = state
    const card = document.createElement('section')
    card.id = 'west'
    card.className = 'weave'
    card.setAttribute('aria-label', 'West road')
    const title = document.createElement('strong')
    const detail = document.createElement('p')
    const keys = document.createElement('div')
    const bar = document.createElement('progress')
    const speech = document.createElement('header')
    speech.append(title, detail)
    card.append(speech, bar, keys)
    document.body.append(card)
    const buttons: HTMLButtonElement[] = []
    let used = 0
    let hidden = false
    let first = !data.met && state.hero.x === 0
    let lastFight: Bout | undefined
    let lastTick = -1
    let lastOrder: Order = 'wait'
    let warning = ''
    function option(action: string, label: string, icon?: Icon) {
        let key = buttons[used]
        if (!key) {
            key = button('')
            buttons.push(key)
            keys.append(key)
            const target = key
            let pressedOrder = false
            key.onpointerdown = (event) => {
                const move = orders.find((o) => o === target.value)
                pressedOrder = Boolean(move && event.isPrimary && event.button === 0 && !target.disabled && !document.hidden)
                if (move && pressedOrder) {
                    unlock()
                    west.turn(move)
                }
            }
            key.onkeydown = (event) => {
                if (event.repeat && (event.key === 'Enter' || event.key === ' ')) event.preventDefault()
            }
            key.onclick = (event) => {
                const id = target.value
                if (id === 'sleep' && event.detail > 1) return
                const move = orders.find((o) => o === id)
                if (document.hidden || (event.detail > 0 && (pressedOrder || move))) return
                unlock()
                if (move) west.turn(move)
                else if (id === 'resume') hidden = false
                else {
                    if (id === 'hunt' && game.actors[0]) {
                        if (pack.full()) game.tell('Make room for the bell before you go.')
                        else game.use(game.actors[0].body)
                    } else west.act(id)
                    // Retire the old choices before another tap can land on a reused key.
                    card.hidden = true
                }
            }
        }
        const name = action + label
        if (key.dataset['name'] !== name) {
            key.dataset['name'] = name
            key.value = action
            key.disabled = false
            key.replaceChildren(...button(label, icon).childNodes)
            key.setAttribute('aria-label', label)
        }
        key.hidden = false
        key.classList.toggle('bw-primary', used === 0 && !west.fight && !west.way && (action !== 'talk' || !first))
        if (west.fight) {
            const pressed = String(west.order === action)
            if (key.getAttribute('aria-pressed') !== pressed) key.setAttribute('aria-pressed', pressed)
        } else if (key.hasAttribute('aria-pressed')) key.removeAttribute('aria-pressed')
        used++
        if (!key.dataset['key']) key.dataset['key'] = String(used)
    }
    globalThis.addEventListener('keydown', (e) => {
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.target instanceof HTMLInputElement) return
        if (state.flight && (e.key === 'Enter' || e.key === ' ')) {
            unlock()
            state.flight = false
            e.preventDefault()
            return
        }
        if (ui.menu || ui.open >= 0) return
        if (e.key === 'Escape' && !card.hidden && !west.fight) hidden = !hidden
        if (e.key.toLowerCase() === 'w') hidden = false
        if (card.hidden) return
        const n = Number(e.key) - 1
        if (n >= 0 && n < used) buttons[n]?.click()
    })
    const mira = keeperTalk(game, option)
    function content() {
        const { way, fight, work, buyer } = west
        const { shoulder } = pack
        const load = () => option('drop', 'Set down', 'drop')
        if (hidden) {
            option('resume', data.roof ? 'Roof' : 'West road')
            return []
        }
        if (fight) {
            const { left, right, tick } = fight
            if (!left.hp) return ['You fell · Bellwick', data.ground ? 'The ladder is still by the road.' : 'Loose finds and shoulder freight lost.']
            if (!right.hp) return ['The shell gives way', 'The road is clear.']
            if (fight !== lastFight || tick !== lastTick || west.order !== lastOrder) {
                lastFight = fight
                lastTick = tick
                lastOrder = west.order
                warning = forecast(fight.preview(lastOrder, 'wait'), tick).warning
            }
            option('answer', 'Answer ' + left.bells)
            option('back', 'Back')
            option('eat', 'Eat ' + left.food)
            option('flare', 'Flare ' + left.charge)
            option('close', 'Close')
            option('leave', 'Leave')
            return ['You ' + left.hp + '  ·  Fen latch ' + right.hp, warning + '  ·  ' +
                (west.order === 'wait' ? right.weapon === 'Crush' ? 'Back on the blow' : 'Answer the small claw' : west.order + ' queued')]
        }
        if (way) {
            if (shoulder) load()
            option('stop', 'Stop')
            if (way === 'market') return [data.filled[0] ? 'Walking to Pell' : 'Walking to Nell']
            if (way === 'load' && data.open) return ['Back to the bar']
            return [walks[way] + (shoulder ? data.open ? '  ·  Bar on shoulder' : '  ·  Ladder on shoulder' : '')]
        }
        if (work) {
            if (isRun(work)) {
                const { item, count } = orderFor(work, data.inn)
                if (work === 'cast' && !west.twisted) {
                    option('haul', west.taut() ? 'Pull now · Extra fish' : 'Wait for the tug', 'fishing')
                    const key = buttons[0]
                    if (key) key.disabled = !west.taut()
                }
                option('stop', 'Stop')
                const caught = work === 'cast' ? ' bream' : ' logs'
                const note = work === 'boards' && bag[logs] === count ? ' · Stripping bark' : ''
                return [jobs[work], bag[item] + ' / ' + count + caught + note]
            }
            if (work === 'cut' || work === 'bind' || work === 'hew') option('stop', 'Stop')
            if (work === 'gather' && !west.twisted && west.step < 5) {
                const ready = west.step >= 3
                option('twist', ready ? 'Twist now' : 'Wait for two rings', 'echo')
                const key = buttons[0]
                if (key) key.disabled = !ready
            }
            const note = work === 'gather' ? west.twisted ? 'Braided tight' : west.step >= 5 ? 'Blue wick' : data.inn.stage === 0 ? 'Twist for Mira’s peat.' : 'Twist for a longer burn. Nell pays more.' :
                work === 'raise' ? ['Set the feet', 'Lift', 'Push', 'Brace', 'Tie off', 'Strike the flint'][west.step] :
                work === 'cut' ? (bag[logs] === 1 ? '1 log' : (bag[logs] ?? 0) + ' logs') + ' · ' + bag[fibre] + ' bark fibre' : ''
            return [jobs[work], note]
        }
        if (state.walking) {
            first = false
            if (shoulder) {
                load()
                option('stop', 'Stop')
            }
            return []
        }
        if (west.market() && bag[bush] && data.well === 'carried') {
            option('pulley', 'Give the rigger the axle bush', 'echo')
        }
        if (west.market() && bag[truffle] && !data.baked) {
            option('truffle', 'Give Pell the cap truffle · Get a roll', 'roll')
        }
        if (data.roof) {
            const cut = bag[wick] || bag[braid]
            const fuel = data.inn.stage === 0
            if (fuel && bag[braid]) option('down', 'Take braid to Mira')
            if (cut && !fuel) option('ride', 'Slide home', 'back')
            option('gather', 'Cut blue wick', 'sheaf')
            if (!cut || fuel) option('ride', 'Slide home', 'back')
            option('rest', data.resting ? 'Stand up' : 'By the stove')
            if (!fuel || !bag[braid]) option('down', 'Climb down')
            if (fuel && !data.resting) {
                if (bag[braid]) return ['Braided wick', data.filled[0] ? 'Ready for Mira’s peat.' : 'Mira can burn it. Nell pays fourteen coins for it.']
                if (bag[wick]) return ['A plain wick', 'Too loose for Mira’s peat. Twist the next while both rings are lit.']
                return ['Wick for Mira', data.filled[0] ? 'Twist on the double ring.' : 'Twist on the double ring. Nell will buy a plain wick.']
            }
            if (fuel) return ['By the stove', 'Cold bricks. An empty grate.']
            if (data.resting) return ['By the stove', data.filled[1] ? 'Pell’s left two warm loaves for the watch.' : 'Hot bricks. Dry boots. A place out of the rain.']
            if (cut) {
                const goods = bag[braid] ? 'Braided wick' : 'Blue wick'
                return [goods + ' in your bag', data.filled[0] ? 'The night carts have enough.' : 'Nell needs wick for the night carts.']
            }
            return ['West lodge  ·  Roof', 'Beyond the old arch, the road cuts through the ridge.']
        }
        if (west.outside()) return mira.welcome()
        if (data.open) {
            const invitation = mira.road()
            if (invitation) return invitation
        }
        if (west.near(foot, 0) && shoulder) {
            option('raise', 'Raise the ladder', 'ladder')
            load()
            return ['West lodge', 'The worn sockets fit the feet.']
        }
        if (west.atFork()) {
            option('long', 'Go around', 'map')
            if (west.bells === 2) option('listen', 'Follow echoes', 'echo')
            option('fight', 'Fight · ' + data.style)
            const pastLatch = west.loadBeyondLatch()
            if (shoulder) load()
            else if (data.ground && !pastLatch) option('load', 'Pick up')
            option('style', 'Change weapon')
            option('build', data.build + ' · ' + west.bells + ' bells')
            if (pastLatch) return ['Fen latch', 'Your ladder is beyond the latch. Choose a way around.']
            const bells = west.bells === 2 ? 'Two bells lead you under the caps. ' : ''
            return ['Fen latch', shoulder ? bells + 'Fall and lose the ladder.' : 'The shell opens on a small claw. Back away from the big one.']
        }
        if (data.ground) {
            option('load', west.near(...data.ground) ? 'Shoulder ladder' : 'Return to ladder', 'ladder')
            return [data.fell ? 'You fell. Your ladder is where you left it.' : 'Ladder on the ground']
        }
        if (shoulder) {
            option('lodge', state.hero.x > -22 ? 'Take the west road' : 'Walk to lodge', 'ladder')
            load()
            return ['Ladder on shoulder', 'The bow and two-handed work will have to wait.']
        }
        if (!west.market() && (state.hero.x > -6 || Math.abs(state.hero.z) > 14)) return []
        if (data.open && west.market() && buyer < 2) {
            const ask = data.filled.findIndex((v) => !v)
            if (buyer < 0 && ask >= 0) {
                option('talk', 'Talk to ' + needs[ask]?.name, 'talk')
            } else if (buyer >= 0 && !data.filled[buyer]) {
                const bid = offer(buyer, bag)
                if (bid) option('sell', 'Give ' + bid.label + ' · ' + bid.price + 'c')
                else if (buyer === 1) option('tree', 'Cut logs', 'axe')
                else option('lodge', 'West lodge', 'ladder')
                if (data.inn.stage === 1 && buyer === 1) option('baker', 'Buy rolls', 'roll')
                if (bid || buyer === 1) option('lodge', 'Back to Mira', 'map')
                if (!data.filled[1 - buyer]) option('next', buyer ? 'Talk to Nell' : 'Talk to Pell')
                return [needs[buyer]?.name + '  ·  ' + data.purses[buyer] + ' coins left', needs[buyer]?.line]
            }
            option('lodge', 'West lodge', 'ladder')
            return []
        }
        if (data.open) {
            option('lodge', 'West lodge', 'ladder')
            option('home', 'Walk home')
            return []
        }
        if (!data.met || !west.market() && state.hero.x > -8) {
            option('talk', west.market() ? 'Talk to Nell · West road' : 'Nell at the market', 'talk')
            if (first && !data.met) return ['', 'Red cape’s yours. Tap someone to talk.']
            return []
        }
        if (buyer === 1 && !data.open) {
            option('talk', 'Talk to Nell', 'talk')
            return ['Pell', 'Nell’s lad is still out west. She could use a hand.']
        }
        if (west.ready()) option('jig', 'Bind at the jig', 'ladder')
        else option('tree', 'Cut a load · Hatchet', 'axe')
        if (data.fell) return ['Back in Bellwick', 'The latch took your loose load. Your tools are safe.']
        if (buyer === 0) return ['Nell', 'My lad drives the last cart west, and he can’t see the bend after dark. Get a ladder up to the lodge lamp for me?']
        return [west.ready() ? 'Two logs and bark fibre' : 'Two logs and bark fibre for the jig']
    }
    let previous = ''
    return (busy: boolean) => {
        if (busy || ui.menu || ui.open >= 0 || state.flight) {
            card.hidden = true
            return
        }
        const signature = [west.work, west.way, west.buyer, data.open, data.roof, pack.shoulder, west.atFork(), !!west.fight].join()
        if (previous !== signature) hidden = false
        previous = signature
        used = 0
        const [heading = '', line = ''] = content()
        card.hidden = !heading && !used
        if (card.hidden) return
        for (let i = used; i < buttons.length; i++) {
            const b = buttons[i]
            if (b) b.hidden = true
        }
        if (title.textContent !== heading) title.textContent = heading
        if (detail.textContent !== line) detail.textContent = line
        bar.hidden = !west.work
        if (west.work) bar.value = west.progress
        card.classList.toggle('compact', !heading || !!west.way)
        card.classList.toggle('fighting', Boolean(west.fight))
        card.classList.toggle('speaking', heading.startsWith('Mira  ·'))
        card.classList.toggle('storing', !!west.drawer)
    }
}
