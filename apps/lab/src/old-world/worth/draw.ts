import { writeFile } from 'node:fs/promises'

import { chromium } from 'playwright'

import { evenings } from './evenings.ts'
import { circle, cream, cuts, hand, ink, path, place, vista } from './press.ts'
import type { Life } from './press.ts'

const lives: Life[] = ['Blade', 'Bow', 'Spark', 'Maker', 'Round']
const colors = { Blade: '#e64a2c', Bow: '#227569', Spark: '#764783', Maker: '#c05829', Round: '#315996' }
const titles = {
    Blade: 'The cook’s passenger',
    Bow: 'Two pennants',
    Spark: 'The answering window',
    Maker: 'Supper above the snow',
    Round: 'The road meets itself',
}
function witness(life: Life, hour: number) {
    const cook = hand('Maker', '#913f2f')
    const rival = hand('Bow', '#485ab0')
    const hook: Record<string, string> = {
        Blade18: place(cuts.rook, 244, 5, 0.46),
        Blade20: place(cuts.rook, 206, 38, 0.43),
        Blade24: place(cuts.ram, 239, 75, 0.59) + place(cook, 153, 62, 0.62),
        Blade40: place(cook, 150, 39, 0.8),
        Bow8: place(rival, 193, 25, 0.6) + path('M228 49L291 10L282 21L283 17Z', cream),
        Bow20: place(rival, 216, 4, 0.64),
        Bow40: place(cuts.flag, 155, 56, 0.65),
        Spark16: place(cuts.jar, 226, 72, 0.34),
        Spark34: place(hand('Round', '#425b80'), 227, 35, 0.59),
        Maker26:
            place(cuts.roll, 196, 31, 0.31) +
            place(cuts.roll, 240, 31, 0.31) +
            path('M169 56H181V85H202V93H179V122H169ZM293 56H282V85H262V93H282V122H293Z'),
        Maker40: place(cook, 130, 39, 0.82) + place(rival, 241, 35, 0.79),
        Round2: place(cook, 241, 15, 0.49),
        Round10: place(cook, 234, 60, 0.7),
        Round14: place(cook, 206, 6, 0.54),
        Round40: place(cook, 235, 15, 0.6) + place(rival, 162, 36, 0.53),
    }
    return hook[life + hour] ?? ''
}
function print(life: Life) {
    const color = colors[life]
    const panels = evenings[life]
        .map(([site, first, last, a, b], i) => {
            const hour = i * 2 + 1
            const actor = place(hand(life, color), 69, 35, 0.9)
            const thing = place(cuts[first], 7, 52, 0.67)
            const end = place(cuts[last], 184, 24, 0.98)
            const setting = place(vista(site), 0, 0)
            const figures =
                i % 3 === 1 ? place(hand(life, color), 17, 25, 1) + place(cuts[first], 94, 55, 0.62) : thing + actor
            const band = path('M0 136H300V202H0Z', cream)
            const label = (h: number, caption: string, y: number) => `
            <text x="10" y="${y}" fill="${color}" font-size="15" font-weight="bold">${String(h).padStart(2, '0')}</text>
            <text x="40" y="${y}" fill="${ink}" font-size="17" font-weight="${y === 186 ? 700 : 400}">${caption}</text>`
            return place(
                `${setting}${circle(235, 68, 46, '#fff0c666')}${figures}${end}${witness(life, hour + 1)}${band}
            ${label(hour, a, 158)}${label(hour + 1, b, 186)}`,
                22 + (i % 4) * 312,
                101 + Math.floor(i / 4) * 215,
            )
        })
        .join('')
    return `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="1184" font-family="Liberation Sans,sans-serif">
        <rect width="1280" height="1184" fill="${ink}"/>
        ${place(hand(life, color), 18, 7, 0.85)}
        <text x="122" y="36" font-size="16" letter-spacing="2" fill="#ffbc39">BRASSWAKE / ${life.toUpperCase()}</text>
        <text x="120" y="78" font-weight="700" font-family="serif" font-size="42" fill="${cream}">${titles[life]}</text>
        <text x="1255" text-anchor="end" y="64" font-size="19" fill="${cream}">20 evenings   ·   hours 01 — 40</text>
        ${panels}</svg>`
}
const browser = await chromium.launch()
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 1184 } })
    for (const life of lives) {
        // One sheet per life. Stop on a caption that would run into its neighbor.
        // oxlint-disable-next-line no-await-in-loop -- reuse one page for all five plates
        await page.setContent(`<body style="margin:0">${print(life)}</body>`)
        // oxlint-disable-next-line no-await-in-loop -- measure each sheet in the browser
        const crowded = await page
            .locator('g text[x="40"]')
            .evaluateAll((nodes) =>
                nodes.filter((n) => n.getBoundingClientRect().width > 254).map((n) => n.textContent),
            )
        if (crowded.length > 0) {
            throw new Error(crowded.join(', '))
        }
        // oxlint-disable-next-line no-await-in-loop -- capture before resetting the page
        const shot = await page.screenshot()
        // oxlint-disable-next-line no-await-in-loop -- save before resetting the page
        await writeFile(new URL(`./${life.toLowerCase()}.png`, import.meta.url), shot)
    }
} finally {
    await browser.close()
}
