import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

import { browser } from './bundle.ts'

const names = ['Breaker', 'Three + kit', 'Babylon.js', 'Ferrowind + kit']
const client = await browser()
async function sheet(suffix: string, name: string) {
    const shots = await Promise.all(['a', 'b', 'c', 'd'].map((id) => readFile(`dist/${id}${suffix}.png`)))
    const [a, b, c, d] = shots
    assert.ok(a && b && c && d)
    assert.ok(a.equals(b) && a.equals(d), 'All three Three frames must match pixel for pixel')
    assert.ok(!a.equals(c))
    const page = await client.newPage({ viewport: { width: 1590, height: 912 } })
    const panels = shots
        .map(
            (shot, i) => `<section>
        <header><b>${String.fromCodePoint(65 + i)}</b>${names[i]}</header>
        <img alt="${names[i]}" src="data:image/png;base64,${shot.toString('base64')}">
        </section>`,
        )
        .join('')
    try {
        await page.setContent(`<!doctype html><html lang="en"><style>
        body { margin:0; background:#091525; display:flex; gap:10px; color:#fff9ee; font:600 23px system-ui }
        header { display:flex; align-items:center; gap:16px; height:68px; padding-left:23px }
        b { color:#ffcf87; font-size:18px; line-height:1; border-right:1px solid #5e6c7d; padding-right:16px }
        img { display:block; width:390px; height:844px }
        </style><body>${panels}</body></html>`)
        await page.screenshot({ path: `dist/${name}.jpg`, type: 'jpeg', quality: 95 })
    } finally {
        await page.close()
    }
}
try {
    await sheet('', 'four')
    await sheet('-burst', 'pulse')
} finally {
    await client.close()
}
