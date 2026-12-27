import { clonePreset, steppingOf } from '../core/settings.ts'
import type { Difficulty, Faults } from '../core/settings.ts'
import { isHills, isTuned, settingsOf } from './choices.ts'
import type { Choices } from './choices.ts'
import { make, makeOption } from './dom.ts'
import { PHYSICS } from './lists.ts'
import { createSheet } from './sheet.ts'
import { helpFor } from './words.ts'
import type { Hand } from './words.ts'

export interface SettingsActions {
    hand: () => Hand
    /** A run stands still under the sheet. Its physics cannot change any more. */
    inRun: () => boolean
    /** Anything but the buttons on the screen changed. */
    chose: () => void
    /** A touch setting moved: keep it, and let the player see the buttons. */
    touchChanged: () => void
}

export interface SettingsSheet {
    root: HTMLElement
    open: () => void
    /** Draws it again, if it is open, for another hand. */
    refresh: () => void
}

const SLIDERS: [Exclude<keyof Difficulty, 'checkpoints'>, string, number, number, number][] = [
    ['airAccelerate', 'Air acceleration', 5, 1000, 5],
    ['gravity', 'Gravity', 400, 1200, 10],
    ['rampWidth', 'Ramp width', 0.6, 2, 0.05],
    ['rampSteepnessDeg', 'Ramp steepness', -6, 8, 1],
    ['tickHz', 'Tick rate', 30, 200, 1],
    ['strafeAssist', 'Strafe assist', 0, 1, 0.05],
]
const THUMBS: [boolean, string, string][] = [
    [true, 'One thumb', 'You look, the game strafes. Start here.'],
    [false, 'Two thumbs', 'One strafes, one looks.'],
]
type TouchSlider = 'dragSpeed' | 'size' | 'opacity'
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

/** Set once and remembered: what is in the hands, and how the game moves. */
export const createSettingsSheet = (choices: Choices, actions: SettingsActions): SettingsSheet => {
    const sheet = createSheet('Settings', 'settings')
    let fineOpen = false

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
            sheet.root.querySelector('.moving')?.classList.remove('moving')
            row.classList.add('moving')
            write(Number(input.value))
            value.textContent = input.value
            changed()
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
            changed()
        })
        row.append(input, make('span', label))
        return row
    }

    const drawControls = (): HTMLElement => {
        const section = make('section')
        section.append(make('h3', 'Controls'))
        const { touch } = choices
        const hand = actions.hand()
        const byTouch = hand === 'touch' || hand === 'thumb'
        if (byTouch) {
            const thumbs = make('div', '', 'options pair')
            for (const [oneThumb, name, about] of THUMBS) {
                thumbs.append(
                    makeOption(name, about, touch.oneThumb === oneThumb, () => {
                        touch.oneThumb = oneThumb
                        actions.touchChanged()
                        draw()
                    }),
                )
            }
            section.append(thumbs)
        }
        section.append(make('p', helpFor(hand, isHills(choices.course)), 'help'))
        const touchSlider = (label: string, range: [number, number, number], key: TouchSlider): HTMLElement =>
            slider(
                label,
                range,
                () => touch[key],
                (value) => {
                    touch[key] = value
                    actions.touchChanged()
                },
            )
        section.append(
            ...(byTouch
                ? [
                      touchSlider('Drag speed', [0.4, 2.5, 0.05], 'dragSpeed'),
                      touchSlider('Button size', [0.7, 1.5, 0.05], 'size'),
                      touchSlider('Button opacity', [0.2, 1, 0.05], 'opacity'),
                  ]
                : [
                      slider(
                          hand === 'gamepad' ? 'Look speed' : 'Mouse sensitivity',
                          [0.2, 8, 0.1],
                          () => choices.sensitivity,
                          (value) => {
                              choices.sensitivity = value
                          },
                      ),
                  ]),
            slider(
                'Field of view',
                [75, 120, 1],
                () => choices.fovDeg,
                (value) => {
                    choices.fovDeg = value
                },
            ),
        )
        return section
    }

    const note = make('p', '', 'help')
    const tuned = make('p', 'Changed below. Choose one again to undo it.', 'help tuned')
    const explain = (): void => {
        const settings = settingsOf(choices)
        const { wallMs, stepMs } = steppingOf(settings)
        const slow = stepMs < wallMs - 1e-6 ? `, in ${Math.round((1 - stepMs / wallMs) * 100)}% slow motion` : ''
        note.textContent = `The physics steps ${(1000 / wallMs).toFixed(0)} times a second${slow}. A best time counts only for the exact physics it was made with.`
        tuned.hidden = !isTuned(settings)
    }
    const changed = (): void => {
        explain()
        actions.chose()
    }

    const drawPhysics = (): HTMLElement => {
        const settings = settingsOf(choices)
        const section = make('section')
        section.append(make('h3', 'How it moves'))
        const options = make('div', '', 'options')
        if (isHills(choices.course)) {
            options.append(
                makeOption('Skis', 'The hills have a physics of their own.', true, () => {
                    choices.ski = clonePreset('ski')
                    draw()
                    actions.chose()
                }),
            )
        } else {
            for (const { id, name, about } of PHYSICS) {
                options.append(
                    makeOption(name, about, settings.preset === id, () => {
                        choices.surf = clonePreset(id)
                        draw()
                        actions.chose()
                    }),
                )
            }
        }
        section.append(options, tuned)
        return section
    }

    const drawFine = (): HTMLElement => {
        const settings = settingsOf(choices)
        const { ski, difficulty } = settings
        const more = make('details')
        more.append(make('summary', 'Fine tuning'))
        for (const [key, label, low, high, by] of SLIDERS) {
            if (ski === null || key === 'gravity' || key === 'tickHz') {
                more.append(
                    slider(
                        label,
                        [low, high, by],
                        () => difficulty[key],
                        (value) => {
                            difficulty[key] = value
                        },
                    ),
                )
            }
        }
        if (ski !== null) {
            for (const [key, label, low, high, by] of [
                ['jetLift', 'Jet lift', 600, 1800, 20],
                ['rechargePerS', 'Jet recharge', 5, 80, 1],
                ['carveDegPerS', 'Carving', 0, 200, 5],
            ] as const) {
                more.append(
                    slider(
                        label,
                        [low, high, by],
                        () => ski[key],
                        (value) => {
                            ski[key] = value
                        },
                    ),
                )
            }
        }
        more.append(
            toggle(
                'Checkpoints',
                () => difficulty.checkpoints,
                (on) => {
                    difficulty.checkpoints = on
                },
            ),
        )
        if (ski === null) {
            more.append(make('h4', 'Quirks of the old engines'))
            for (const [key, label] of FAULTS) {
                more.append(
                    toggle(
                        label,
                        () => settings.faults[key],
                        (on) => {
                            settings.faults[key] = on
                        },
                    ),
                )
            }
            more.append(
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
        more.append(note)
        more.open = fineOpen
        more.addEventListener('toggle', () => {
            fineOpen = more.open
        })
        return more
    }

    const draw = (): void => {
        const at = sheet.body.scrollTop
        const parts = [drawControls()]
        if (!actions.inRun()) {
            parts.push(drawPhysics(), drawFine())
        } else {
            parts.push(make('p', 'How the game moves can change once you have left this run.', 'help'))
        }
        const { activeElement } = document
        const held = activeElement?.closest('.sheet-body') ? activeElement.querySelector('strong')?.textContent : null
        sheet.body.replaceChildren(...parts)
        sheet.body.scrollTop = at
        if (held !== null && held !== undefined) {
            const again = [...sheet.body.querySelectorAll('button')].find(
                (button) => button.querySelector('strong')?.textContent === held,
            )
            again?.focus({ preventScroll: true })
        }
        explain()
    }

    return {
        root: sheet.root,
        open() {
            sheet.open()
            draw()
        },
        refresh() {
            if (sheet.root.open) {
                draw()
            }
        },
    }
}
