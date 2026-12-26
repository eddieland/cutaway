import './style.css'
import { Picture } from './picture.ts'
import { BURN_S, CASTS_S, END_S, MAX_PULLS, MOVES, OPPOSITE, Raid, WARNING_S } from './raid.ts'
import type { Move, Phase } from './raid.ts'
import { Sound } from './sound.ts'

const NAMES: Record<Move, string> = { pyre: 'Pyre', crown: 'Crown', fault: 'Fault', pinch: 'Pinch' }
const STEP_S = 1 / 30

function element(id: string): HTMLElement {
    const node = document.querySelector<HTMLElement>(`#${id}`)
    if (!node) {
        throw new Error(`Missing #${id}`)
    }
    return node
}

const canvas = element('arena')
if (!(canvas instanceof HTMLCanvasElement)) {
    throw new TypeError('Expected a game canvas')
}

const query = new URLSearchParams(location.search)
const supplied = Number(query.get('seed') ?? 7)
const seed = Number.isSafeInteger(supplied) ? supplied : 7
const picture = new Picture(canvas, seed)
const sound = new Sound()
const hpText = element('hp')
const health = element('health')
const pull = element('pull')
const alive = element('alive')
const clock = element('clock')
const rhythmLabel = element('rhythm-label')
const deskTitle = element('desk-title')
const moves = element('moves')
const hint = element('hint')
const advance = element('continue')
const advanceText = element('continue-text')
const soundButton = element('sound')
const restart = element('restart')
const signal = element('signal')
const signalIcon = element('signal-icon')
const signalName = element('signal-name')
const signalFill = element('signal-fill')
const verdict = element('verdict')
const verdictCount = element('verdict-count')
const verdictDetail = element('verdict-detail')
const stage = element('stage')
const announce = element('announce')
const history = element('history')
const beats = element('beats')
const moveButtons = [...moves.querySelectorAll('button')]

const beatMarks = CASTS_S.map(() => {
    const beat = document.createElement('span')
    const glyph = document.createElement('i')
    beat.className = 'beat'
    glyph.className = 'glyph'
    beat.append(glyph)
    beats.append(beat)
    return { beat, glyph }
})
const logMarks = Array.from({ length: MAX_PULLS }, () => {
    const mark = document.createElement('i')
    history.append(mark)
    return mark
})

let raid = new Raid(seed)
let preview: Move | null = null
let previousPlays: Move[] = []
let ambientS = 0
let lastFrameMs = 0
let carryS = 0
let freezeS = 0
let dirty = true

function describe() {
    const council = raid.phase === 'council'
    const fallen = raid.phase === 'fallen'
    const active = raid.phase === 'raid'
    const upcoming = raid.plays.length
    const guess = active && upcoming < CASTS_S.length ? raid.forecast(upcoming) : null
    const councilReads = council && CASTS_S.some((_, index) => raid.forecast(index) !== null)
    deskTitle.textContent = council
        ? 'Between pulls'
        : fallen
          ? 'The guild wins'
          : active
            ? 'Queue a spell'
            : 'Choose a spell'
    moves.hidden = council || fallen
    hint.hidden = moves.hidden
    advance.hidden = !moves.hidden
    verdict.hidden = !fallen
    stage.dataset['phase'] = raid.phase
    advanceText.textContent = fallen ? 'Fight again' : 'Next pull'
    if (fallen) {
        verdictCount.textContent = `You lasted ${raid.pull} ${raid.pull === 1 ? 'pull' : 'pulls'}`
        verdictDetail.textContent = `${raid.alive} standing · ${raid.traps} caught out across the fight`
    }
    const nextPull = Math.max(1, raid.pull)
    pull.textContent = String(nextPull).padStart(2, '0')
    rhythmLabel.textContent = council
        ? councilReads
            ? 'They expect'
            : 'Last cast'
        : fallen
          ? 'Last pull'
          : active && guess
            ? 'They expect'
            : 'Next spell'
    for (const [index, button] of moveButtons.entries()) {
        const move = MOVES[index]
        button.setAttribute('aria-pressed', String(active && upcoming < CASTS_S.length && raid.queued === move))
        button.toggleAttribute('data-counter', guess !== null && OPPOSITE[guess] === move)
    }
    for (const [index, { beat, glyph }] of beatMarks.entries()) {
        const cast = raid.plays[index]
        const prediction = raid.forecast(index)
        const caught = raid.journal[index]?.trapped ?? 0
        const waiting = active && index === upcoming
        const mark = council ? (prediction ?? cast) : (cast ?? (waiting ? raid.queued : prediction))
        if (mark) {
            glyph.dataset['move'] = mark
        } else {
            delete glyph.dataset['move']
        }
        const state =
            council && prediction
                ? 'expect'
                : caught > 0
                  ? 'trap'
                  : raid.cast?.slot === index || waiting
                    ? 'next'
                    : cast
                      ? 'done'
                      : prediction
                        ? 'expect'
                        : 'blank'
        beat.dataset['state'] = state
        beat.toggleAttribute('data-read', waiting && prediction !== null)
        beat.title = prediction && council ? `They expect ${NAMES[prediction]}` : cast ? NAMES[cast] : 'Open spell'
    }
    for (const [index, mark] of logMarks.entries()) {
        const result = raid.attempts[index]
        mark.toggleAttribute('data-wipe', result !== undefined && result.hp > 0)
        mark.toggleAttribute('data-fallen', result?.hp === 0)
        mark.toggleAttribute('data-current', index + 1 === nextPull && result === undefined)
        if (result) {
            const left = Math.round(result.hp)
            mark.style.setProperty('--left', `${Math.max(19, left * 0.82)}%`)
            mark.title = `Pull ${index + 1} · ${left}% core · ${result.trapped} caught out`
        } else {
            mark.removeAttribute('title')
        }
    }
    history.setAttribute('aria-label', `Pull history, ${raid.attempts.length} pulls completed`)
}

function begin(move: Move | null) {
    sound.open()
    previousPlays = [...raid.plays]
    raid.start(move ?? previousPlays[0] ?? raid.queued)
    freezeS = 0
    preview = null
    picture.inspected = undefined
    announce.textContent = `Pull ${raid.pull}`
    dirty = true
    describe()
}

function choose(move: Move) {
    if (raid.phase === 'raid') {
        if (raid.plays.length >= CASTS_S.length) {
            return
        }
        raid.queued = move
        announce.textContent = `${NAMES[move]} queued`
        describe()
    } else {
        begin(move)
    }
}

function reset() {
    raid = new Raid(seed)
    previousPlays = []
    picture.inspected = undefined
    carryS = 0
    freezeS = 0
    preview = null
    announce.textContent = 'Fight reset'
    dirty = true
    describe()
}

function bindMove(button: HTMLButtonElement, move: Move | undefined) {
    if (move === undefined) {
        return
    }
    button.addEventListener('click', () => choose(move))
    button.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'touch') {
            preview = move
        }
    })
    button.addEventListener('pointerleave', () => {
        preview = null
    })
}
for (const [index, button] of moveButtons.entries()) {
    bindMove(button, MOVES[index])
}
advance.addEventListener('click', () => {
    if (raid.phase === 'fallen') {
        reset()
    } else {
        begin(null)
    }
})
restart.addEventListener('click', reset)
soundButton.addEventListener('click', () => {
    sound.toggle()
    soundButton.setAttribute('aria-pressed', String(sound.enabled))
})
canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType !== 'touch') {
        picture.inspect(event, raid)
    }
})
canvas.addEventListener('pointerdown', (event) => picture.inspect(event, raid))
canvas.addEventListener('pointerleave', (event) => {
    if (event.pointerType !== 'touch') {
        picture.inspected = undefined
    }
})
document.addEventListener('keydown', (event) => {
    if (event.repeat || event.metaKey || event.altKey || event.ctrlKey) {
        return
    }
    const move = MOVES[Number(event.key) - 1]
    if (move && raid.phase !== 'fallen') {
        event.preventDefault()
        choose(move)
    } else if (event.key.toLowerCase() === 'r') {
        reset()
    } else if (event.code === 'Space' && event.target === document.body && raid.phase !== 'raid') {
        event.preventDefault()
        if (raid.phase === 'fallen') {
            reset()
        } else {
            begin(null)
        }
    }
})

function readout() {
    const left = Math.ceil(raid.hp)
    const hp = `${left}%`
    if (hpText.textContent !== hp) {
        hpText.textContent = hp
        health.style.transform = `scaleX(${raid.hp / 100})`
        health.parentElement?.setAttribute('aria-valuenow', String(left))
    }
    const remaining = String(raid.alive)
    if (alive.textContent !== remaining) {
        alive.textContent = remaining
    }
    const seconds = Math.max(0, Math.ceil(END_S - raid.timeS))
    const time = `0:${String(seconds).padStart(2, '0')}`
    if (clock.textContent !== time) {
        clock.textContent = time
    }

    if (raid.cast) {
        signal.dataset['kind'] = 'warn'
        signalIcon.dataset['move'] = raid.cast.move
        signalName.textContent = NAMES[raid.cast.move]
        signalFill.style.transform = `scaleX(${(raid.cast.impactS - raid.timeS) / WARNING_S[raid.cast.move]})`
    } else if (
        raid.phase === 'raid' &&
        raid.plays.length < CASTS_S.length &&
        raid.guild.some((raider) => raider.read !== null)
    ) {
        const read = raid.forecast(raid.plays.length)
        if (read) {
            signal.dataset['kind'] = 'burn'
            signalIcon.dataset['move'] = read
            signalName.textContent = `They call ${NAMES[read]}`
            signalFill.style.transform = 'scaleX(0)'
        }
    } else if (raid.phase === 'raid' && raid.lastImpact && raid.timeS - raid.lastImpact.atS < 1.72) {
        const { move, trapped, hits, dodges } = raid.lastImpact
        const caught = trapped > 0
        signal.dataset['kind'] = caught ? 'trap' : 'impact'
        signalIcon.dataset['move'] = move
        signalName.textContent = caught ? `${trapped} fooled` : `${hits} hit · ${dodges} dodged`
        signalFill.style.transform = 'scaleX(0)'
    } else if (raid.phase === 'raid' && raid.timeS >= BURN_S) {
        signal.dataset['kind'] = 'burn'
        delete signalIcon.dataset['move']
        signalName.textContent = raid.alive === 0 ? 'Raid wiped' : 'Raid strikes the core'
        signalFill.style.transform = 'scaleX(0)'
    } else {
        delete signal.dataset['kind']
    }
}

function frame(nowMs: number) {
    const elapsedS = lastFrameMs === 0 ? 0 : Math.min(0.07, (nowMs - lastFrameMs) / 1000)
    lastFrameMs = nowMs
    if (freezeS <= 0) {
        ambientS += elapsedS
    }
    if (raid.phase === 'raid') {
        freezeS = Math.max(0, freezeS - elapsedS)
        if (freezeS === 0) {
            carryS += elapsedS
        }
        let phase: Phase = raid.phase
        while (carryS >= STEP_S && phase === 'raid') {
            carryS -= STEP_S
            const oldCast = raid.cast
            const oldImpact = raid.lastImpact
            const oldTime = raid.timeS
            phase = raid.step(STEP_S)
            if (raid.cast && raid.cast !== oldCast) {
                sound.warn(raid.cast.move)
                raid.queued = previousPlays[raid.plays.length] ?? raid.queued
                describe()
            }
            if (raid.lastImpact && raid.lastImpact !== oldImpact) {
                sound.slam(raid.lastImpact.move, raid.lastImpact.hits)
                freezeS = 0.085
                describe()
                break
            }
            if (oldTime < BURN_S && raid.timeS >= BURN_S && raid.alive > 0) {
                sound.rally()
            }
        }
        if (phase !== 'raid') {
            if (phase === 'fallen') {
                sound.end()
            }
            announce.textContent = phase === 'fallen' ? `Core broken in ${raid.pull} pulls` : 'The guild regroups'
            carryS = 0
            describe()
            dirty = true
        }
    }
    if (dirty || raid.phase !== 'council') {
        readout()
        picture.draw(raid, ambientS, raid.phase === 'ready' ? preview : null)
        dirty = false
    }
    requestAnimationFrame(frame)
}

new ResizeObserver(() => {
    dirty = true
}).observe(canvas)
describe()
requestAnimationFrame(frame)
