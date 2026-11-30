import type { ParamStore } from '@cutaway/core'

import { el } from './dom.ts'

/** A live value bound to one URL parameter. Read `.value` whenever you need it. */
export interface Control<T> {
    readonly id: string
    value: T
    onChange: (listener: (value: T) => void) => void
}

interface Placement {
    /** Primary controls sit in the action bar, in thumb reach, always visible. */
    readonly primary?: boolean
}

export interface SliderOptions extends Placement {
    readonly id: string
    readonly label: string
    readonly min: number
    readonly max: number
    readonly step: number
    readonly value: number
    readonly unit?: string
    /** How to show the value, when it is not simply the number and its unit. */
    readonly format?: (value: number) => string
}

export interface ToggleOptions extends Placement {
    readonly id: string
    readonly label: string
    readonly value: boolean
    /**
     * Marks the break-it switch: on is the healthy state, and off is drawn as a warning
     * because the technique being taught is now disabled.
     */
    readonly breakIt?: boolean
}

export interface ChoiceOptions extends Placement {
    readonly id: string
    readonly label: string
    readonly value: string
    readonly options: readonly { readonly value: string; readonly label: string }[]
}

export interface Panel {
    slider: (options: SliderOptions) => Control<number>
    toggle: (options: ToggleOptions) => Control<boolean>
    choice: (options: ChoiceOptions) => Control<string>
    /**
     * A plain action that is not state, such as "single step". If `onPress` resolves to text,
     * the button shows it for a moment ("Link copied").
     */
    button: (label: string, onPress: () => void | Promise<string>, placement?: Placement) => void
    /** A small heading inside the sheet. */
    section: (title: string) => void
    dispose: () => void
}

/**
 * The control panel. On a phone it is an action bar plus a bottom sheet; on a wide screen
 * the sheet becomes a card docked at the side. Every control is bound to URL state.
 */
export function createPanel(root: HTMLElement, store: ParamStore): Panel {
    const actions = el('div', 'cw-actions')
    const sheet = el('div', 'cw-sheet')
    const grip = el('button', 'cw-sheet-grip')
    grip.type = 'button'
    grip.setAttribute('aria-label', 'Close controls')
    const rows = el('div', 'cw-sheet-rows')
    sheet.append(grip, rows)
    const more = el('button', 'cw-pill cw-more', 'Controls')
    more.type = 'button'
    more.setAttribute('aria-expanded', 'false')
    actions.append(more)
    root.append(sheet, actions)

    const setOpen = (open: boolean): void => {
        sheet.classList.toggle('is-open', open)
        more.setAttribute('aria-expanded', String(open))
        more.classList.toggle('is-on', open)
    }
    more.addEventListener('click', () => setOpen(!sheet.classList.contains('is-open')))
    grip.addEventListener('click', () => setOpen(false))

    const refreshers = new Map<string, () => void>()
    const listeners = new Map<string, (() => void)[]>()
    const unsubscribe = store.changed.on((id) => {
        refreshers.get(id)?.()
        for (const listener of listeners.get(id) ?? []) {
            listener()
        }
    })
    const addListener = (id: string, listener: () => void): void => {
        const list = listeners.get(id) ?? []
        list.push(listener)
        listeners.set(id, list)
    }

    const row = (label: string): { row: HTMLElement; value: HTMLElement } => {
        const node = el('label', 'cw-row')
        const head = el('div', 'cw-row-head')
        const value = el('span', 'cw-row-value')
        head.append(el('span', 'cw-row-label', label), value)
        node.append(head)
        rows.append(node)
        return { row: node, value }
    }

    return {
        slider(options) {
            // A slider may take over a parameter that already exists, which is how an exhibit puts the seed
            // in its panel. The parameter keeps its own range; the slider shows the part it covers.
            if (!store.has(options.id)) {
                store.register({
                    kind: 'number',
                    id: options.id,
                    value: options.value,
                    min: options.min,
                    max: options.max,
                    step: options.step,
                })
            }
            const { row: node, value } = row(options.label)
            const input = el('input', 'cw-range')
            input.type = 'range'
            input.min = String(options.min)
            input.max = String(options.max)
            input.step = String(options.step)
            node.append(input)
            const refresh = (): void => {
                const v = store.number(options.id)
                input.value = String(v)
                value.textContent = options.format?.(v) ?? `${v}${options.unit ?? ''}`
                const t = Math.min(1, Math.max(0, (v - options.min) / (options.max - options.min)))
                input.style.setProperty('--fill', `${(t * 100).toFixed(1)}%`)
            }
            input.addEventListener('input', () => store.set(options.id, Number(input.value)))
            refreshers.set(options.id, refresh)
            refresh()
            return {
                id: options.id,
                get value() {
                    return store.number(options.id)
                },
                set value(next) {
                    store.set(options.id, next)
                },
                onChange(listener) {
                    addListener(options.id, () => listener(store.number(options.id)))
                },
            }
        },

        toggle(options) {
            store.register({ kind: 'bool', id: options.id, value: options.value })
            const button = el('button', options.primary === true ? 'cw-pill' : 'cw-switch')
            button.type = 'button'
            const state = el('span', 'cw-pill-state')
            button.append(el('span', 'cw-pill-label', options.label), state)
            if (options.breakIt === true) {
                button.classList.add('is-breakit')
            }
            if (options.primary === true) {
                more.before(button)
            } else {
                rows.append(button)
            }
            const refresh = (): void => {
                const on = store.bool(options.id)
                button.setAttribute('aria-pressed', String(on))
                button.classList.toggle('is-on', on)
                state.textContent = on ? 'on' : 'off'
            }
            button.addEventListener('click', () => store.set(options.id, !store.bool(options.id)))
            refreshers.set(options.id, refresh)
            refresh()
            return {
                id: options.id,
                get value() {
                    return store.bool(options.id)
                },
                set value(next) {
                    store.set(options.id, next)
                },
                onChange(listener) {
                    addListener(options.id, () => listener(store.bool(options.id)))
                },
            }
        },

        choice(options) {
            const values = options.options.map((option) => option.value)
            store.register({ kind: 'choice', id: options.id, value: options.value, options: values })
            const labelOf = (value: string): string =>
                options.options.find((option) => option.value === value)?.label ?? value
            let refresh: () => void
            if (options.primary === true) {
                // In the action bar a choice is one pill that cycles: no room for a segmented row.
                const button = el('button', 'cw-pill is-cycle')
                button.type = 'button'
                const state = el('span', 'cw-pill-state')
                button.append(el('span', 'cw-pill-label', options.label), state)
                more.before(button)
                button.addEventListener('click', () => {
                    const at = values.indexOf(store.text(options.id))
                    store.set(options.id, values[(at + 1) % values.length] ?? options.value)
                })
                refresh = () => {
                    const current = store.text(options.id)
                    state.textContent = labelOf(current)
                    button.classList.toggle('is-on', current !== values[0])
                }
            } else {
                const { row: node } = row(options.label)
                const segments = el('div', 'cw-segments')
                const buttons = options.options.map((option) => {
                    const button = el('button', 'cw-segment', option.label)
                    button.type = 'button'
                    button.addEventListener('click', () => store.set(options.id, option.value))
                    segments.append(button)
                    return button
                })
                node.append(segments)
                refresh = () => {
                    const current = store.text(options.id)
                    buttons.forEach((button, i) => {
                        const on = values[i] === current
                        button.classList.toggle('is-on', on)
                        button.setAttribute('aria-pressed', String(on))
                    })
                }
            }
            refreshers.set(options.id, refresh)
            refresh()
            return {
                id: options.id,
                get value() {
                    return store.text(options.id)
                },
                set value(next) {
                    store.set(options.id, next)
                },
                onChange(listener) {
                    addListener(options.id, () => listener(store.text(options.id)))
                },
            }
        },

        button(label, onPress, placement = {}) {
            const button = el('button', placement.primary === true ? 'cw-pill' : 'cw-button', label)
            button.type = 'button'
            const press = async (): Promise<void> => {
                const status = await onPress()
                if (status === undefined) {
                    return
                }
                button.textContent = status
                button.classList.add('is-flash')
                setTimeout(() => {
                    button.textContent = label
                    button.classList.remove('is-flash')
                }, 1800)
            }
            button.addEventListener('click', () => void press())
            if (placement.primary === true) {
                more.before(button)
            } else {
                rows.append(button)
            }
        },

        section(title) {
            rows.append(el('div', 'cw-section', title))
        },

        dispose() {
            unsubscribe()
            actions.remove()
            sheet.remove()
        },
    }
}
