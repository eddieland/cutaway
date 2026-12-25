/** The few pieces every room is built of. */
import ledger from '../data/ledger.json' with { type: 'json' }

export interface Try {
    readonly tool: string
    /** In lines, since no line in the repository is longer than 120: join them with a space. */
    readonly words: readonly string[]
    readonly seconds: number
    readonly generations: number
    readonly failed?: readonly string[]
}

export const LEDGER: Readonly<Record<string, Try>> = ledger

export function make<Name extends keyof HTMLElementTagNameMap>(
    kind: Name,
    name = '',
    text = '',
): HTMLElementTagNameMap[Name] {
    const it = document.createElement(kind)
    if (name) {
        it.className = name
    }
    if (text) {
        it.textContent = text
    }
    return it
}

export interface Room {
    readonly id: string
    /** Said on the ledge at the bottom. */
    readonly short: string
    readonly title: string
    readonly build: (host: HTMLElement) => void
}

export function say(host: HTMLElement, text: string, name = ''): HTMLParagraphElement {
    const it = make('p', name, text)
    host.append(it)
    return it
}

export interface Choice<Value> {
    readonly name: string
    readonly value: Value
}

/** A row of buttons of which one is down. */
export function choose<Value>(
    host: HTMLElement,
    label: string,
    choices: readonly Choice<Value>[],
    onPick: (value: Value) => void,
): (value: Value) => void {
    const row = make('div', 'choices')
    row.setAttribute('role', 'group')
    row.setAttribute('aria-label', label)
    const buttons = choices.map(({ name, value }) => {
        const button = make('button', '', name)
        button.type = 'button'
        button.addEventListener('click', () => pick(value))
        return { button, value }
    })
    const show = (value: Value): void => {
        for (const it of buttons) {
            it.button.setAttribute('aria-pressed', String(it.value === value))
        }
    }
    const pick = (value: Value): void => {
        show(value)
        onPick(value)
    }
    row.append(...buttons.map((it) => it.button))
    host.append(row)
    const [first] = choices
    if (first !== undefined) {
        show(first.value)
    }
    return pick
}

export function press(host: HTMLElement, name: string, onPress: () => void): HTMLButtonElement {
    const button = make('button', '', name)
    button.type = 'button'
    button.addEventListener('click', onPress)
    host.append(button)
    return button
}

export function many(count: number, one: string, more = `${one}s`): string {
    return `${count} ${count === 1 ? one : more}`
}

export function wordsOf(id: string): string {
    return (LEDGER[id]?.words ?? []).join(' ')
}

export function toolName(tool: string): string {
    return tool.replace(/^\//u, '')
}

/** What the tries behind something cost: the tool, how many, how long the last took, and generations of the plan. */
export function costOf(ids: readonly string[]): string {
    const tries = ids.flatMap((id) => LEDGER[id] ?? [])
    const spent = tries.reduce((sum, it) => sum + it.generations, 0)
    const tools = [...new Set(tries.map((it) => toolName(it.tool)))].join(', ')
    const last = tries.at(-1)
    return last === undefined
        ? ''
        : `${tools} · ${many(tries.length, 'take')} · ${Math.round(last.seconds)} s · ${many(
              Math.round(spent * 100) / 100,
              'generation',
          )}`
}
