import type { CourseId } from '../core/play.ts'
import { clonePreset, steppingOf } from '../core/settings.ts'
import type { Difficulty, Faults, PresetId, Settings } from '../core/settings.ts'

export interface Choices {
    course: CourseId
    settings: Settings
    sensitivity: number
    fovDeg: number
    showGhost: boolean
}

export interface Menu {
    show: (on: boolean) => void
}

const COURSES: [CourseId, string, string][] = [
    ['first-light', 'First Light', 'Learn to surf. Four ramps.'],
    ['long-water', 'Long Water', 'The real course. Eleven ramps.'],
    ['open-hills', 'Open Hills', 'Skis and a jetpack instead.'],
]
const PRESET_BUTTONS: [PresetId, string][] = [
    ['easy', 'Easy'],
    ['source', 'Source'],
    ['cs16', '1.6'],
]
const SLIDERS: [Exclude<keyof Difficulty, 'checkpoints'>, string, number, number, number][] = [
    ['airAccelerate', 'Air acceleration', 5, 1000, 5],
    ['gravity', 'Gravity', 300, 1200, 20],
    ['rampWidth', 'Ramp width', 0.6, 2, 0.05],
    ['rampSteepnessDeg', 'Ramp steepness', -6, 8, 1],
    ['tickHz', 'Tick rate', 30, 200, 1],
    ['strafeAssist', 'Strafe assist', 0, 1, 0.05],
]
const FAULTS: [keyof Faults, string][] = [
    ['frameRatePhysics', 'Physics at the frame rate'],
    ['wholeMilliseconds', 'Whole-millisecond steps'],
    ['landingLuck', 'Landing luck'],
    ['edgeBug', 'Edge bug'],
    ['rampBug', 'Ramp bug'],
    ['quarterPush', 'Quarter push while rising'],
    ['hopSpeedCut', 'Hop speed cut'],
    ['jumpFatigue', 'Jump fatigue'],
]

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, text = '', className = ''): HTMLElementTagNameMap[K] => {
    const element = document.createElement(tag)
    element.textContent = text
    element.className = className
    return element
}

export const createMenu = (root: HTMLElement, choices: Choices, play: (bot: boolean) => void): Menu => {
    const slider = (
        label: string,
        [low, high, by]: [number, number, number],
        read: () => number,
        write: (value: number) => void,
    ): HTMLElement => {
        const row = make('label', '', 'slider')
        const value = make('output', String(Math.round(read() * 100) / 100))
        const input = make('input')
        Object.assign(input, { type: 'range', min: String(low), max: String(high), step: String(by) })
        input.value = String(read())
        input.addEventListener('input', () => {
            write(Number(input.value))
            value.textContent = input.value
            refreshNote()
        })
        row.append(make('span', label), input, value)
        return row
    }
    const toggle = (label: string, read: () => boolean, write: (on: boolean) => void): HTMLElement => {
        const row = make('label', '', 'toggle')
        const input = make('input')
        input.type = 'checkbox'
        input.checked = read()
        input.addEventListener('change', () => {
            write(input.checked)
            refreshNote()
        })
        row.append(input, make('span', label))
        return row
    }
    const note = make('p', '', 'note')
    const refreshNote = (): void => {
        const { wallMs, stepMs } = steppingOf(choices.settings)
        const slow = stepMs < wallMs - 1e-6 ? `, in ${Math.round((1 - stepMs / wallMs) * 100)}% slow motion` : ''
        note.textContent = `The physics steps ${(1000 / wallMs).toFixed(0)} times a second${slow}.`
    }

    const draw = (): void => {
        const { settings } = choices
        const skiing = settings.ski !== null
        const panel = make('div', '', 'panel')

        const courses = make('div', '', 'courses')
        for (const [id, title, about] of COURSES) {
            const button = make('button', '', id === choices.course ? 'on' : '')
            button.append(make('strong', title), make('span', about))
            button.addEventListener('click', () => {
                choices.course = id
                if ((id === 'open-hills') !== (choices.settings.ski !== null)) {
                    choices.settings = clonePreset(id === 'open-hills' ? 'ski' : 'easy')
                }
                draw()
            })
            courses.append(button)
        }

        const start = make('div', '', 'start')
        const go = make('button', 'Play', 'go')
        go.addEventListener('click', () => play(false))
        const watch = make('button', 'Watch the bot')
        watch.addEventListener('click', () => play(true))
        start.append(go, watch)

        const presets = make('div', '', 'presets')
        for (const [id, label] of skiing ? [] : PRESET_BUTTONS) {
            const button = make('button', label, settings.preset === id ? 'on' : '')
            button.addEventListener('click', () => {
                choices.settings = clonePreset(id)
                draw()
            })
            presets.append(button)
        }

        const difficulty = make('div', '', 'group')
        for (const [key, label, low, high, by] of SLIDERS) {
            const read = (): number => settings.difficulty[key]
            const write = (value: number): void => {
                settings.difficulty[key] = value
            }
            if (!skiing || key === 'gravity' || key === 'tickHz') {
                difficulty.append(slider(label, [low, high, by], read, write))
            }
        }
        const { ski } = settings
        if (ski !== null) {
            difficulty.append(
                slider(
                    'Jet lift',
                    [600, 1800, 20],
                    () => ski.jetLift,
                    (value) => {
                        ski.jetLift = value
                    },
                ),
                slider(
                    'Jet recharge',
                    [5, 80, 1],
                    () => ski.rechargePerS,
                    (value) => {
                        ski.rechargePerS = value
                    },
                ),
                slider(
                    'Carving',
                    [0, 200, 5],
                    () => ski.carveDegPerS,
                    (value) => {
                        ski.carveDegPerS = value
                    },
                ),
            )
        }
        difficulty.append(
            toggle(
                'Checkpoints',
                () => settings.difficulty.checkpoints,
                (on) => {
                    settings.difficulty.checkpoints = on
                },
            ),
        )

        const faults = make('div', '', 'group')
        if (!skiing) {
            for (const [key, label] of FAULTS) {
                faults.append(
                    toggle(
                        label,
                        () => settings.faults[key],
                        (on) => {
                            settings.faults[key] = on
                        },
                    ),
                )
            }
            faults.append(
                slider(
                    'Frame rate, for the first two',
                    [30, 300, 1],
                    () => settings.clientFps,
                    (value) => {
                        settings.clientFps = value
                    },
                ),
            )
        }

        const mouse = make('div', '', 'group')
        mouse.append(
            slider(
                'Mouse sensitivity',
                [0.2, 8, 0.1],
                () => choices.sensitivity,
                (value) => {
                    choices.sensitivity = value
                },
            ),
            slider(
                'Field of view',
                [75, 120, 1],
                () => choices.fovDeg,
                (value) => {
                    choices.fovDeg = value
                },
            ),
            toggle(
                'Ghost',
                () => choices.showGhost,
                (on) => {
                    choices.showGhost = on
                },
            ),
        )

        const more = make('details')
        more.append(make('summary', 'Settings'))
        const columns = make('div', '', 'columns')
        columns.append(difficulty)
        if (!skiing) {
            columns.append(faults)
        }
        columns.append(mouse)
        more.append(note, columns)
        more.open = wasOpen
        more.addEventListener('toggle', () => {
            wasOpen = more.open
        })

        const help = skiing
            ? 'Mouse to steer, Space to ski, Shift or right button to jet. R restarts, T goes back to the gate, M mutes.'
            : 'Mouse and A / D to surf. R restarts, T goes back to the checkpoint, Space hops, M mutes, Esc for this menu.'
        panel.append(courses, start, presets, make('p', help, 'help'), more)
        root.replaceChildren(panel)
        refreshNote()
    }
    let wasOpen = false
    draw()
    return {
        show(on) {
            root.hidden = !on
        },
    }
}
