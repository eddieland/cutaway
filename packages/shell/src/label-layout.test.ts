import assert from 'node:assert/strict'
import { test } from 'node:test'

import { LABEL_HEIGHT_PX, LabelLayout, labelWidthPx } from './label-layout.ts'

function overlapping(layout: LabelLayout, widths: readonly number[]): number {
    let count = 0
    for (let a = 0; a < widths.length; a++) {
        for (let b = a + 1; b < widths.length; b++) {
            const ax = layout.position[a * 2] ?? Number.NaN
            const ay = layout.position[a * 2 + 1] ?? Number.NaN
            const bx = layout.position[b * 2] ?? Number.NaN
            const by = layout.position[b * 2 + 1] ?? Number.NaN
            if (Number.isNaN(ax) || Number.isNaN(bx)) {
                continue
            }
            const apart =
                ax + (widths[a] ?? 0) <= bx ||
                bx + (widths[b] ?? 0) <= ax ||
                ay + LABEL_HEIGHT_PX <= by ||
                by + LABEL_HEIGHT_PX <= ay
            count += apart ? 0 : 1
        }
    }
    return count
}

test('a label alone sits up and to the right of its anchor', () => {
    const layout = new LabelLayout()
    layout.begin(390)
    layout.add(100, 200, 80)
    assert.equal(layout.position[0], 106)
    assert.equal(layout.position[1], 200 - 6 - LABEL_HEIGHT_PX)
})

test('a label that would run off the right edge flips to the left of its anchor', () => {
    const layout = new LabelLayout()
    layout.begin(390)
    layout.add(340, 200, 150)
    assert.equal(layout.position[0], 340 - 6 - 150)
})

test('E1.1 in portrait: seven labels crowded on a 390 px screen neither overlap nor leave it', () => {
    // The anchors of the phone capture that showed the fault, in CSS pixels.
    const labels: readonly (readonly [string, number, number])[] = [
        ['building_E · 950 tris', 107, 343],
        ['building_A · 435 tris', 182, 345],
        ['building_H · 1333 tris', 224, 337],
        ['building_C · 666 tris', 287, 337],
        ['car_sedan · 1222 tris', 275, 385],
        ['car_sedan · 1222 tris', 89, 396],
        ['car_taxi · 1256 tris', 192, 418],
    ]
    const layout = new LabelLayout()
    layout.begin(390)
    const widths = labels.map(([text]) => labelWidthPx(text))
    labels.forEach(([, x, y], i) => {
        layout.add(x, y, widths[i] ?? 0)
    })
    assert.equal(overlapping(layout, widths), 0)
    let shown = 0
    labels.forEach((_label, i) => {
        const left = layout.position[i * 2] ?? Number.NaN
        if (!Number.isNaN(left)) {
            shown += 1
            assert.ok(left >= 0 && left + (widths[i] ?? 0) <= 390, `label ${i} spans ${left}..`)
        }
    })
    assert.ok(shown >= 5, `${shown} of 7 found a place`)
})

test('a crowd keeps the first labels and drops the ones with nowhere to go', () => {
    const layout = new LabelLayout()
    layout.begin(300)
    const widths = Array.from({ length: 60 }, () => 120)
    for (const width of widths) {
        layout.add(150, 300, width)
    }
    assert.equal(overlapping(layout, widths), 0)
    assert.ok(!Number.isNaN(layout.position[0] ?? Number.NaN))
    assert.ok(Number.isNaN(layout.position[59 * 2] ?? 0))
})
