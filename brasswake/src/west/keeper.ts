import type { Game } from '../life.ts'
import type { Icon } from '../menus/index.ts'
import { braid, coins, fibre, fish, itemNames, logs, wick } from './cargo.ts'
import { basket, evening, nextCut, supplied, supper } from './lodge.ts'

type Option = (action: string, label: string, icon?: Icon) => void

export function keeperTalk(game: Game, option: Option) {
    const { state, west } = game
    const { bag, pack } = state
    const { data } = west
    const { inn } = data
    const lodge = () => option('lodge', 'Back to Mira', 'map')
    const river = () => option('cast', 'Fish · South bridge', 'fishing')
    const roof = () => option('climb', inn.stage === 0 ? 'Braid wick · Roof' : 'Roof', 'ladder')
    const bar = () => option('hew', 'Shape bar at jig', 'wood')
    function chest() {
        const taking = west.drawer === 'take'
        const pile = taking ? inn.chest : bag
        for (let i = logs; i < pile.length; i++) {
            if (pile[i]) option('move-' + i, (taking ? 'Take ' : 'Stow ') + itemNames[i] + ' × ' + pile[i])
        }
        const empty = !inn.chest.some(Boolean)
        const toolsOnly = pack.places() === 4
        if (taking && !toolsOnly) option('put', 'From bag')
        if (!taking && !empty) option('take', 'From chest')
        option('shut', 'Close')
        const line = taking ? empty ? 'The chest is empty.' : 'Take what fits.' :
            toolsOnly ? (empty ? 'Empty chest. ' : '') + 'Keep your tools with you.' : 'Leave your goods here. I’ll mind them.'
        return ['Mira’s chest  ·  Bag ' + pack.places() + '/12', line]
    }
    function welcome() {
        if (west.drawer) return chest()
        const name = 'Mira  ·  Lodge keeper'
        if (inn.stage === 0) {
            const wood = supplied('stack', inn, pack)
            const peat = supplied('peat', inn, pack)
            if (wood) option('stack', 'Bank five logs', 'wood')
            if (peat) option('peat', 'Light peat · Give braid', 'sheaf')
            if (!wood && !peat) option('coppice', 'Cut five logs', 'axe')
            roof()
            return [name, wood || peat ? 'That’ll burn all night. Shall we light the stove?' :
                'Your lamp’s lit! I can open tonight. Five logs for the stove, or a wick to light my peat?']
        }
        if (inn.stage === 1) {
            const pot = supplied('chowder', inn, pack)
            const loaves = supplied('bread', inn, pack)
            if (pot) option('chowder', 'Cook four bream', 'fish')
            if (loaves) option('bread', 'Give two rolls', 'roll')
            if (!pot && !loaves) {
                river()
                option('baker', 'Pell’s rolls · ' + basket + 'c', 'roll')
            }
            roof()
            return [name, pot || loaves ? 'Set supper out. I’ll light the window so they know.' :
                'Carters will follow the smoke. Four bream for my pot, or two rolls from Pell?']
        }
        if (inn.stage === 2) {
            const bell = !data.ground && supplied('balance', inn, pack)
            if (pack.shoulder) {
                option('hang', 'Fit oak bar', 'wood')
                option('drop', 'Set down', 'drop')
                return [name, 'Here, I’ll take this end. Bolt it across the door.']
            }
            if (bell) option('balance', 'Hang Salt bell', 'bell')
            if (data.ground) option('load', 'Fetch oak bar', 'wood')
            else if (west.canHew()) bar()
            else option('boards', 'Cut timber', 'axe')
            if (!bell && !data.ground) option('hunt', 'Fight for bell', 'bell')
            roof()
            return [name, bell ? 'That bell would pull the door shut. Can you part with it?' :
                'Wind takes the door. A bar from the jig, or Brinehand’s Salt bell to pull it shut?']
        }
        const hungry = evening(state.time + state.shift) && !inn.served
        option('chest', 'Chest', 'bag')
        option('sleep', inn.bed ? 'Give up bed' : 'Bed · Start here', 'moon')
        option('meal', 'Buy roll · ' + supper + 'c', 'roll')
        if (hungry && (bag[fish] ?? 0) >= 2) option('serve', 'Sell two bream · 8c', 'fish')
        else if (nextCut('cast', bag, inn) !== undefined) river()
        roof()
        return [name, hungry ? 'We’re open! A roll will quicken your step. I’ll buy two bream for eight coins.' :
            inn.served ? 'Supper’s on. One pair a night is plenty. Come back tomorrow at dusk.' :
            'We’re open! A roll will quicken your step. I buy bream after dusk, eight coins a pair.']
    }
    // A single invitation while out on the road. Leave Nell and Pell's own offers intact.
    function road(): string[] | undefined {
        const money = bag[coins] ?? 0
        if (pack.shoulder) {
            option('lodge', 'Carry bar to Mira', 'wood')
            option('drop', 'Set down', 'drop')
            return ['Oak bar on shoulder', 'The bow and two-handed work will have to wait.']
        }
        if (data.ground) {
            option('load', 'Fetch oak bar', 'wood')
            return ['Oak bar on the ground']
        }
        if (inn.stage === 1 && west.buyer === 2 && west.market()) {
            if (money >= basket) option('order', 'Buy two rolls · ' + basket + 'c', 'roll')
            else if (!data.filled[0]) option('talk', 'Talk to Nell', 'talk')
            river()
            lodge()
            return ['Pell  ·  You have ' + money + 'c', money >= basket ? 'Nine for the pair. Tell Mira they’re still warm.' :
                data.filled[0] ? 'Nine for the pair. There’s good fishing south of the square.' :
                'Nine for the pair. Nell pays that for a wick. Or fish south of the square.']
        }
        if (inn.stage === 2 && west.canHew()) {
            bar()
            lodge()
            return ['Four logs and bark fibre']
        }
        if (west.market() && west.buyer >= 0) return
        if (supplied('stack', inn, pack) || supplied('peat', inn, pack) || supplied('chowder', inn, pack) ||
            supplied('bread', inn, pack) || supplied('balance', inn, pack)) {
            lodge()
            if (west.market() && !data.filled[0] && (bag[wick] || bag[braid])) option('talk', 'Talk to Nell', 'talk')
            if (bag[braid] && inn.stage === 0) return ['Braided wick for Mira']
            if (inn.stage === 0) return ['Five logs for Mira']
            if (inn.stage === 1) return [supplied('bread', inn, pack) ? 'Two rolls for Mira' : bag[fish] + ' bream for Mira']
            return ['Salt bell for the door']
        }
        if (west.near(-26, -11) && inn.stage === 0) {
            option('coppice', 'Cut more logs', 'axe')
            lodge()
            return [(bag[logs] ?? 0) + ' of five logs']
        }
        if (west.near(-5, 22)) {
            if (nextCut('cast', bag, inn) !== undefined) river()
            lodge()
            return [(bag[fish] ?? 0) + ' bream']
        }
        if (west.near(-5, 5) && inn.stage === 2 && nextCut('boards', bag, inn) !== undefined) {
            option('boards', 'Cut timber', 'axe')
            lodge()
            return [bag[logs] + ' logs · ' + bag[fibre] + ' bark fibre']
        }
        if (west.market()) {
            const ask = data.filled.findIndex((v) => !v)
            if (inn.stage === 1 && money >= basket) option('baker', 'Pell’s rolls · ' + basket + 'c', 'roll')
            if (ask >= 0) option('talk', 'Talk to ' + (ask ? 'Pell' : 'Nell'), 'talk')
            if (inn.stage === 1) river()
            lodge()
            return []
        }
        if ((state.hero.x < -6 && Math.abs(state.hero.z) < 14) || inn.stage === 2) {
            lodge()
            option('home', 'Bellwick')
            return []
        }
        return undefined
    }
    return { welcome, road }
}
