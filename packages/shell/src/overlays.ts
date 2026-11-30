import type { ScreenLabel, ViewRect } from '@cutaway/core'

import { el, setText } from './dom.ts'
import { LabelLayout, labelWidthPx } from './label-layout.ts'

export interface Overlays {
    /**
     * Draw the first `count` labels of `labels`, earliest first, moving any that would overlap
     * another or leave a screen `widthCss` wide, and leaving out those with nowhere to go.
     */
    labels: (labels: readonly ScreenLabel[], count: number, widthCss: number) => void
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
    const layout = new LabelLayout()
    let shown = 0

    return {
        labels(labels, count, widthCss) {
            let used = 0
            layout.begin(widthCss)
            for (let i = 0; i < count; i++) {
                const label = labels[i]
                if (label === undefined || !label.visible) {
                    continue
                }
                const placed = layout.add(label.xPx, label.yPx, labelWidthPx(label.text))
                const left = layout.position[placed * 2] ?? Number.NaN
                const top = layout.position[placed * 2 + 1] ?? Number.NaN
                if (Number.isNaN(left)) {
                    continue
                }
                let node = pool[used]
                if (node === undefined) {
                    node = el('div', 'cw-label')
                    pool.push(node)
                    layer.append(node)
                }
                setText(node, label.text)
                node.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`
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
