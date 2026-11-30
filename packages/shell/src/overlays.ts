import type { ScreenLabel, ViewRect } from '@cutaway/core'

import { el, setText } from './dom.ts'

export interface Overlays {
    /** Draw the first `count` labels of `labels`; hide the rest. */
    labels: (labels: readonly ScreenLabel[], count: number) => void
    /** The Lens outline. `mode` is "off", "circle", "wipe" or "full". */
    lens: (mode: string, xCss: number, yCss: number, radiusCss: number) => void
    /** The frame around the second view, or null to hide it. */
    inset: (rect: ViewRect | null, caption: string) => void
    dispose: () => void
}

/** Everything drawn over the canvas that follows the scene: labels, Lens ring, view frame. */
export function createOverlays(root: HTMLElement): Overlays {
    const layer = el('div', 'cw-overlays')
    const ring = el('div', 'cw-lens-ring')
    const wipe = el('div', 'cw-lens-wipe')
    wipe.append(el('div', 'cw-lens-wipe-handle'))
    const frame = el('div', 'cw-inset')
    const frameCaption = el('div', 'cw-inset-caption')
    frame.append(frameCaption)
    ring.hidden = wipe.hidden = frame.hidden = true
    layer.append(frame, ring, wipe)
    root.append(layer)
    const pool: HTMLElement[] = []
    let shown = 0

    return {
        labels(labels, count) {
            let used = 0
            for (let i = 0; i < count; i++) {
                const label = labels[i]
                if (label === undefined || !label.visible) {
                    continue
                }
                let node = pool[used]
                if (node === undefined) {
                    node = el('div', 'cw-label')
                    pool.push(node)
                    layer.append(node)
                }
                setText(node, label.text)
                node.style.transform = `translate(${label.xPx.toFixed(1)}px, ${label.yPx.toFixed(1)}px)`
                node.style.color = label.color
                node.hidden = false
                used += 1
            }
            for (let i = used; i < shown; i++) {
                const node = pool[i]
                if (node !== undefined) {
                    node.hidden = true
                }
            }
            shown = used
        },
        lens(mode, xCss, yCss, radiusCss) {
            ring.hidden = mode !== 'circle'
            wipe.hidden = mode !== 'wipe'
            if (mode === 'circle') {
                ring.style.width = ring.style.height = `${radiusCss * 2}px`
                ring.style.transform = `translate(${xCss - radiusCss}px, ${yCss - radiusCss}px)`
            } else if (mode === 'wipe') {
                wipe.style.transform = `translateX(${xCss}px)`
            }
        },
        inset(rect, caption) {
            frame.hidden = rect === null
            if (rect === null) {
                return
            }
            frame.style.transform = `translate(${rect.x}px, ${rect.y}px)`
            frame.style.width = `${rect.width}px`
            frame.style.height = `${rect.height}px`
            setText(frameCaption, caption)
        },
        dispose() {
            layer.remove()
        },
    }
}
