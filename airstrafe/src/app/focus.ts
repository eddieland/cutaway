/** Moving through the menu without pointing at it: for a controller, and for the arrow keys. */

const CAN_FOCUS = 'button:not(:disabled), input, summary, [tabindex="0"]'

/** What takes the presses now: the dialog on top, or the screen under it. */
export const layerNow = (screens: readonly HTMLElement[]): HTMLElement[] => {
    const dialog = [...document.querySelectorAll<HTMLDialogElement>('dialog[open]')].at(-1)
    return dialog === undefined ? screens.filter(({ hidden }) => !hidden) : [dialog]
}

const reachable = (layer: readonly HTMLElement[]): HTMLElement[] =>
    layer.flatMap((root) =>
        [...root.querySelectorAll<HTMLElement>(CAN_FOCUS)].filter((one) => one.getClientRects().length > 0),
    )

export const focused = (layer: readonly HTMLElement[]): HTMLElement | null =>
    reachable(layer).find((one) => one === document.activeElement) ?? null

export const moveFocus = (layer: readonly HTMLElement[], by: 1 | -1): void => {
    const all = reachable(layer)
    const at = all.findIndex((one) => one === document.activeElement)
    const next = at === -1 ? (by === 1 ? 0 : all.length - 1) : Math.min(all.length - 1, Math.max(0, at + by))
    all[next]?.focus()
    all[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
}

/** A push on a stick moves a slider by a twentieth of its length: it does not repeat while held. */
const NOTCHES = 20
/** Whether it was a slider, and moved. */
export const slide = (element: HTMLElement | null, by: 1 | -1): boolean => {
    if (!(element instanceof HTMLInputElement) || element.type !== 'range') {
        return false
    }
    const [low, high, step] = [Number(element.min), Number(element.max), Number(element.step)]
    const notch = Math.max(1, Math.round((high - low) / NOTCHES / step)) * step
    element.value = String(Number(element.value) + by * notch)
    element.dispatchEvent(new Event('input'))
    return true
}
